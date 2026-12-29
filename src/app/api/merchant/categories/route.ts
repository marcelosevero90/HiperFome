import { NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { categories } from '@/db/schema';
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
    .from(categories)
    .where(eq(categories.storeId, ctx.activeStore.id))
    .orderBy(asc(categories.sortOrder), asc(categories.name));
  return NextResponse.json({ ok: true, categories: rows });
}

const createSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome da categoria.').max(80),
  description: z.string().trim().max(200).optional().nullable(),
  sortOrder: z.number().int().min(0).optional(),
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
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 400 }
    );
  }

  const db = await getDb();
  const [created] = await db
    .insert(categories)
    .values({
      id: newId('cat'),
      storeId: ctx.activeStore.id,
      name: parsed.data.name,
      description: parsed.data.description || null,
      sortOrder: parsed.data.sortOrder ?? 10,
      active: parsed.data.active ?? true,
    })
    .returning();

  return NextResponse.json({ ok: true, category: created });
}
