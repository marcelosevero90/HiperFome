import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { orders } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';
import { buildOrderStatusWhatsappUrl } from '@/lib/whatsapp-messages';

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

  return NextResponse.json({
    ok: true,
    order: { ...updated, items: JSON.parse(updated.itemsJson) },
    whatsappCustomerUrl,
  });
}
