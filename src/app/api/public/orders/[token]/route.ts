import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { orders, stores } from '@/db/schema';
import { buildWhatsappUrl } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const db = await getDb();
  const [order] = await db
    .select()
    .from(orders)
    .where(eq(orders.publicToken, token))
    .limit(1);

  if (!order) {
    return NextResponse.json({ error: 'Pedido não encontrado.' }, { status: 404 });
  }

  const [store] = await db
    .select({
      slug: stores.slug,
      name: stores.name,
      whatsapp: stores.whatsapp,
      phone: stores.phone,
      logoUrl: stores.logoUrl,
      street: stores.street,
      number: stores.number,
      neighborhood: stores.neighborhood,
      city: stores.city,
      state: stores.state,
      pixKey: stores.pixKey,
      pixHolder: stores.pixHolder,
      pixKeyType: stores.pixKeyType,
    })
    .from(stores)
    .where(eq(stores.id, order.storeId))
    .limit(1);

  return NextResponse.json({
    ok: true,
    order: {
      ...order,
      items: JSON.parse(order.itemsJson),
    },
    store: store ?? null,
    whatsappStoreUrl: store
      ? buildWhatsappUrl(
          store.whatsapp,
          `Olá, ${store.name}! Gostaria de falar sobre o meu pedido #${order.orderNumber}.`
        )
      : null,
  });
}
