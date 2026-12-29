import { NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { orders } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.activeStore) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const status = (searchParams.get('status') ?? '').trim();

  const db = await getDb();
  const rows = await db
    .select()
    .from(orders)
    .where(
      status && status !== 'all'
        ? and(eq(orders.storeId, ctx.activeStore.id), eq(orders.status, status))
        : eq(orders.storeId, ctx.activeStore.id)
    )
    .orderBy(desc(orders.createdAt))
    .limit(100);

  return NextResponse.json({
    ok: true,
    orders: rows.map((o) => ({
      ...o,
      items: JSON.parse(o.itemsJson),
    })),
  });
}
