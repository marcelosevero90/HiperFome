import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { stores, subscriptions } from '@/db/schema';
import { requireSuperAdmin } from '@/lib/auth';
import { newId } from '@/lib/crypto';

const schema = z.object({
  action: z.enum(['block', 'unblock', 'toggle_marketplace', 'extend_days']),
  days: z.number().int().min(1).max(3650).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await requireSuperAdmin();
  if (!ctx) {
    return NextResponse.json({ error: 'Acesso restrito.' }, { status: 403 });
  }

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 });
  }

  const db = await getDb();
  const [store] = await db.select().from(stores).where(eq(stores.id, id)).limit(1);
  if (!store) {
    return NextResponse.json({ error: 'Loja não encontrada.' }, { status: 404 });
  }

  if (parsed.data.action === 'block') {
    await db
      .update(stores)
      .set({ blockedAt: new Date(), updatedAt: new Date() })
      .where(eq(stores.id, id));
  } else if (parsed.data.action === 'unblock') {
    await db
      .update(stores)
      .set({ blockedAt: null, updatedAt: new Date() })
      .where(eq(stores.id, id));
  } else if (parsed.data.action === 'toggle_marketplace') {
    await db
      .update(stores)
      .set({
        publishedInMarketplace: !store.publishedInMarketplace,
        updatedAt: new Date(),
      })
      .where(eq(stores.id, id));
  } else if (parsed.data.action === 'extend_days') {
    const days = parsed.data.days ?? 30;
    const now = new Date();
    const periodEnd = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
    await db.insert(subscriptions).values({
      id: newId('sub'),
      storeId: id,
      planId: 'mensal',
      status: 'active',
      provider: 'manual',
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
    });
  }

  return NextResponse.json({ ok: true });
}
