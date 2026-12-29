import { NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { orders, stores } from '@/db/schema';
import { normalizeBrWhatsapp } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const phone = normalizeBrWhatsapp(searchParams.get('phone'));
  const storeSlug = (searchParams.get('storeSlug') ?? '').trim().toLowerCase();

  if (!phone || phone.length < 10) {
    return NextResponse.json(
      { error: 'Informe um WhatsApp válido com DDD.' },
      { status: 400 }
    );
  }

  const db = await getDb();
  let filterStoreId: string | null = null;
  if (storeSlug) {
    const [s] = await db
      .select({ id: stores.id })
      .from(stores)
      .where(eq(stores.slug, storeSlug))
      .limit(1);
    if (!s) return NextResponse.json({ ok: true, orders: [] });
    filterStoreId = s.id;
  }

  const rows = await db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      publicToken: orders.publicToken,
      status: orders.status,
      deliveryType: orders.deliveryType,
      totalCents: orders.totalCents,
      createdAt: orders.createdAt,
      storeName: stores.name,
      storeSlug: stores.slug,
      storeLogo: stores.logoUrl,
    })
    .from(orders)
    .innerJoin(stores, eq(orders.storeId, stores.id))
    .where(
      filterStoreId
        ? and(eq(orders.customerWhatsapp, phone), eq(orders.storeId, filterStoreId))
        : eq(orders.customerWhatsapp, phone)
    )
    .orderBy(desc(orders.createdAt))
    .limit(30);

  return NextResponse.json({ ok: true, orders: rows });
}
