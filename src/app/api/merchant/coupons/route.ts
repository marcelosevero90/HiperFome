import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { coupons } from '@/db/schema';
import { getAuthContext, requireActiveSubscription } from '@/lib/auth';
import { newId } from '@/lib/crypto';

export const dynamic = 'force-dynamic';

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.activeStore) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }
  const db = await getDb();
  const rows = await db
    .select()
    .from(coupons)
    .where(eq(coupons.storeId, ctx.activeStore.id))
    .orderBy(desc(coupons.createdAt));
  return NextResponse.json({ ok: true, coupons: rows });
}

const schema = z.object({
  code: z.string().trim().min(2).max(30),
  discountType: z.enum(['percent', 'fixed']),
  discountValue: z.number().positive(),
  minOrderCents: z.number().int().min(0).default(0),
  maxUses: z.number().int().positive().optional().nullable(),
  active: z.boolean().optional(),
});

export async function POST(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.activeStore) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }
  const blocked = requireActiveSubscription(ctx);
  if (blocked) return blocked;

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400 });
  }

  const db = await getDb();
  const [created] = await db
    .insert(coupons)
    .values({
      id: newId('cpn'),
      storeId: ctx.activeStore.id,
      code: parsed.data.code.toUpperCase(),
      discountType: parsed.data.discountType,
      discountValue: parsed.data.discountValue,
      minOrderCents: parsed.data.minOrderCents,
      maxUses: parsed.data.maxUses ?? null,
      active: parsed.data.active ?? true,
    })
    .returning();
  return NextResponse.json({ ok: true, coupon: created });
}
