import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { orders, orderStatusNotifications } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';
import { normalizeBrWhatsapp } from '@/lib/validators';
import {
  buildOrderStatusWhatsappUrl,
  type OrderItemSnapshot,
} from '@/lib/whatsapp-messages';
import { buildHiperFomeOrderStatusRobotMessage } from '@/lib/whatsapp-queue';

const schema = z.object({
  status: z.enum([
    'pending',
    'accepted',
    'preparing',
    'out_for_delivery',
    'delivered',
    'cancelled',
  ]),
  cancelReason: z.string().trim().max(250).optional().nullable(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.activeStore) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Status inválido.' }, { status: 400 });
  }

  const db = await getDb();
  const [existing] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, id), eq(orders.storeId, ctx.activeStore.id)))
    .limit(1);

  if (!existing) {
    return NextResponse.json({ error: 'Pedido não encontrado.' }, { status: 404 });
  }

  const [updated] = await db
    .update(orders)
    .set({
      status: parsed.data.status,
      cancelReason:
        parsed.data.status === 'cancelled'
          ? parsed.data.cancelReason || null
          : existing.cancelReason,
      updatedAt: new Date(),
    })
    .where(eq(orders.id, existing.id))
    .returning();

  let parsedItems: OrderItemSnapshot[] = [];
  try {
    parsedItems = JSON.parse(updated.itemsJson) as OrderItemSnapshot[];
  } catch {
    parsedItems = [];
  }

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, '') ||
    req.headers.get('origin')?.replace(/\/$/, '') ||
    'http://localhost:3020';
  const trackingUrl = `${baseUrl}/pedido/${updated.publicToken}`;

  const whatsappCustomerUrl = buildOrderStatusWhatsappUrl({
    customerWhatsapp: updated.customerWhatsapp,
    customerName: updated.customerName,
    storeName: ctx.activeStore.name,
    orderNumber: updated.orderNumber,
    status: updated.status,
    deliveryType: updated.deliveryType,
    cancelReason: updated.cancelReason,
    trackingUrl,
  });

  const notifyMode =
    ctx.activeStore.statusNotifyMode === 'hiperfome_auto'
      ? 'hiperfome_auto'
      : 'merchant_manual';
  let queuedForRobot = false;

  if (notifyMode === 'hiperfome_auto' && updated.status !== 'pending') {
    const customerPhone = normalizeBrWhatsapp(updated.customerWhatsapp);
    if (customerPhone && customerPhone.length >= 12) {
      const jobKey = `order_status:${updated.id}:${updated.status}`;
      const message = buildHiperFomeOrderStatusRobotMessage({
        storeName: ctx.activeStore.name,
        storeWhatsapp: ctx.activeStore.whatsapp,
        orderNumber: updated.orderNumber,
        status: updated.status,
        deliveryType: updated.deliveryType,
        scheduledFor: updated.scheduledFor,
        customerName: updated.customerName,
        addressStreet: updated.addressStreet,
        addressNumber: updated.addressNumber,
        addressComplement: updated.addressComplement,
        addressNeighborhood: updated.addressNeighborhood,
        addressReference: updated.addressReference,
        paymentMethod: updated.paymentMethod,
        paymentDetail: updated.paymentDetail,
        changeForCents: updated.changeForCents,
        items: parsedItems,
        notes: updated.notes,
        couponCode: updated.couponCode,
        subtotalCents: updated.subtotalCents,
        discountCents: updated.discountCents,
        deliveryFeeCents: updated.deliveryFeeCents,
        totalCents: updated.totalCents,
        cancelReason: updated.cancelReason,
        trackingUrl,
      });

      await db
        .insert(orderStatusNotifications)
        .values({
          id: `osn_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
          jobKey,
          storeId: ctx.activeStore.id,
          orderId: updated.id,
          status: updated.status,
          recipientName: updated.customerName,
          recipientPhone: customerPhone,
          message,
          createdAt: new Date(),
        })
        .onConflictDoNothing({ target: orderStatusNotifications.jobKey });

      queuedForRobot = true;
    }
  }

  return NextResponse.json({
    ok: true,
    order: { ...updated, items: parsedItems },
    notifyMode,
    queuedForRobot,
    whatsappCustomerUrl,
  });
}
