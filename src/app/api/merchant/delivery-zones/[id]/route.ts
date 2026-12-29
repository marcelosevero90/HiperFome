import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { deliveryZones } from '@/db/schema';
import { getAuthContext, requireActiveSubscription } from '@/lib/auth';

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.activeStore) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }
  const blocked = requireActiveSubscription(ctx);
  if (blocked) return blocked;

  const { id } = await context.params;
  const db = await getDb();
  await db
    .delete(deliveryZones)
    .where(and(eq(deliveryZones.id, id), eq(deliveryZones.storeId, ctx.activeStore.id)));
  return NextResponse.json({ ok: true });
}
