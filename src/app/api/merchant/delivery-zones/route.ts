import { NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { deliveryZones } from '@/db/schema';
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
    .from(deliveryZones)
    .where(eq(deliveryZones.storeId, ctx.activeStore.id))
    .orderBy(asc(deliveryZones.sortOrder), asc(deliveryZones.neighborhood));
  return NextResponse.json({ ok: true, zones: rows });
}

const schema = z.object({
  neighborhood: z.string().trim().min(2).max(120),
  feeCents: z.number().int().min(0),
  etaMin: z.number().int().min(1).max(240).optional().nullable(),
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
    .insert(deliveryZones)
    .values({
      id: newId('zn'),
      storeId: ctx.activeStore.id,
      neighborhood: parsed.data.neighborhood,
      feeCents: parsed.data.feeCents,
      etaMin: parsed.data.etaMin ?? null,
      active: parsed.data.active ?? true,
      sortOrder: 10,
    })
    .returning();
  return NextResponse.json({ ok: true, zone: created });
}
