import { NextResponse } from 'next/server';
import { and, asc, eq, gte, isNull, ne } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import {
  orders,
  orderStatusNotifications,
  platformSettings,
  stores,
  whatsappDispatchLogs,
} from '@/db/schema';
import { requireSuperAdmin } from '@/lib/auth';
import { normalizeBrWhatsapp } from '@/lib/validators';
import {
  buildStoreNewOrderRobotMessage,
  getBrDateKey,
  verifyQueueBearerToken,
} from '@/lib/whatsapp-queue';
import type { OrderItemSnapshot } from '@/lib/whatsapp-messages';

export const dynamic = 'force-dynamic';

async function authorizeQueueRequest(req: Request): Promise<boolean> {
  const bearerOk = await verifyQueueBearerToken(
    req.headers.get('authorization')
  ).catch(() => false);
  if (bearerOk) return true;
  const admin = await requireSuperAdmin().catch(() => null);
  return Boolean(admin);
}

export interface WhatsappQueueItem {
  jobKey: string;
  kind: 'new_order_store' | 'order_status_customer';
  companyId: string;
  companyName: string;
  referenceId: string;
  recipientName: string;
  phone: string;
  message: string;
  scheduledFor: string;
}

export async function GET(req: Request) {
  if (!(await authorizeQueueRequest(req))) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const db = await getDb();
  const now = new Date();
  const todayKey = getBrDateKey(now);
  const cutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const [recentOrders, pendingStatusNotes, allStores, sentLogs] = await Promise.all([
    db
      .select()
      .from(orders)
      .where(gte(orders.createdAt, cutoff))
      .orderBy(asc(orders.createdAt)),
    db
      .select()
      .from(orderStatusNotifications)
      .where(
        and(
          isNull(orderStatusNotifications.sentAt),
          gte(orderStatusNotifications.createdAt, cutoff)
        )
      )
      .orderBy(asc(orderStatusNotifications.createdAt)),
    db.select().from(stores),
    db
      .select({ jobKey: whatsappDispatchLogs.jobKey })
      .from(whatsappDispatchLogs),
  ]);

  const sentSet = new Set(sentLogs.map((l) => l.jobKey));
  const storeMap = new Map(allStores.map((s) => [s.id, s]));

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, '') ||
    'https://hiperfome.fmssistemas.com.br';

  const items: WhatsappQueueItem[] = [];

  for (const ord of recentOrders) {
    if (ord.status === 'cancelled') continue;
    const jobKey = `new_order_store:${ord.id}`;
    if (sentSet.has(jobKey)) continue;

    const store = storeMap.get(ord.storeId);
    if (!store || store.blockedAt) continue;

    const phone = normalizeBrWhatsapp(store.whatsapp);
    if (!phone || phone.length < 12) continue;

    let parsedItems: OrderItemSnapshot[] = [];
    try {
      parsedItems = JSON.parse(ord.itemsJson) as OrderItemSnapshot[];
    } catch {
      parsedItems = [];
    }

    const message = buildStoreNewOrderRobotMessage({
      storeName: store.name,
      orderNumber: ord.orderNumber,
      deliveryType: ord.deliveryType,
      scheduledFor: ord.scheduledFor,
      customerName: ord.customerName,
      customerWhatsapp: ord.customerWhatsapp,
      addressStreet: ord.addressStreet,
      addressNumber: ord.addressNumber,
      addressComplement: ord.addressComplement,
      addressNeighborhood: ord.addressNeighborhood,
      addressReference: ord.addressReference,
      paymentMethod: ord.paymentMethod,
      paymentDetail: ord.paymentDetail,
      changeForCents: ord.changeForCents,
      items: parsedItems,
      notes: ord.notes,
      couponCode: ord.couponCode,
      subtotalCents: ord.subtotalCents,
      discountCents: ord.discountCents,
      deliveryFeeCents: ord.deliveryFeeCents,
      totalCents: ord.totalCents,
      panelUrl: `${baseUrl}/painel`,
      trackingUrl: `${baseUrl}/pedido/${ord.publicToken}`,
    });

    items.push({
      jobKey,
      kind: 'new_order_store',
      companyId: store.id,
      companyName: store.name,
      referenceId: ord.id,
      recipientName: `${store.name} (Loja)`,
      phone,
      message,
      scheduledFor: ord.createdAt.toISOString(),
    });
  }

  for (const n of pendingStatusNotes) {
    if (sentSet.has(n.jobKey)) continue;
    const store = storeMap.get(n.storeId);
    if (!store || store.blockedAt) continue;

    const phone = normalizeBrWhatsapp(n.recipientPhone);
    if (!phone || phone.length < 12) continue;

    items.push({
      jobKey: n.jobKey,
      kind: 'order_status_customer',
      companyId: n.storeId,
      companyName: store.name,
      referenceId: n.orderId,
      recipientName: `${n.recipientName} (Cliente)`,
      phone,
      message: n.message,
      scheduledFor: n.createdAt.toISOString(),
    });
  }

  items.sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor));

  // evita lint unused ne
  void ne;

  return NextResponse.json({
    ok: true,
    todayKey,
    generatedAt: now.toISOString(),
    count: items.length,
    items,
  });
}

const postSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('ack'),
    jobKey: z.string().min(1).max(200),
    kind: z.string().min(1).max(80).default('new_order_store'),
    companyId: z.string().optional().nullable(),
    referenceId: z.string().optional().nullable(),
    recipientPhone: z.string().optional().nullable(),
  }),
  z.object({
    action: z.literal('heartbeat'),
    connected: z.boolean(),
    phoneNumber: z.string().optional().nullable(),
  }),
]);

export async function POST(req: Request) {
  if (!(await authorizeQueueRequest(req))) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Payload inválido.' },
      { status: 400 }
    );
  }

  const db = await getDb();
  const now = new Date();

  if (parsed.data.action === 'ack') {
    const d = parsed.data;
    await db
      .insert(whatsappDispatchLogs)
      .values({
        jobKey: d.jobKey,
        storeId: d.companyId || null,
        orderId: d.referenceId || null,
        kind: d.kind,
        recipientPhone: d.recipientPhone || null,
        sentAt: now,
      })
      .onConflictDoNothing({ target: whatsappDispatchLogs.jobKey });

    if (d.jobKey.startsWith('order_status:')) {
      await db
        .update(orderStatusNotifications)
        .set({ sentAt: now })
        .where(eq(orderStatusNotifications.jobKey, d.jobKey));
    }

    return NextResponse.json({ ok: true, ack: d.jobKey });
  }

  // heartbeat
  const [existing] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.id, 'default'))
    .limit(1);

  const nextPhone =
    parsed.data.phoneNumber?.trim() || existing?.notifyWhatsappNumber || null;

  await db
    .insert(platformSettings)
    .values({
      id: 'default',
      notifyWhatsappNumber: nextPhone,
      whatsappConnected: parsed.data.connected,
      whatsappConnectedAt: parsed.data.connected ? now : null,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: platformSettings.id,
      set: {
        notifyWhatsappNumber: nextPhone,
        whatsappConnected: parsed.data.connected,
        whatsappConnectedAt: parsed.data.connected ? now : null,
        updatedAt: now,
      },
    });

  return NextResponse.json({ ok: true, connected: parsed.data.connected });
}
