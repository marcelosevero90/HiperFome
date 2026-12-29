import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { products, optionGroups, optionItems } from '@/db/schema';
import { getAuthContext, requireActiveSubscription } from '@/lib/auth';
import { newId } from '@/lib/crypto';

const optionGroupSchema = z.object({
  name: z.string().trim().min(1).max(80),
  minSelect: z.number().int().min(0).default(0),
  maxSelect: z.number().int().min(1).max(50).default(5),
  required: z.boolean().default(false),
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(80),
        priceCents: z.number().int().min(0).default(0),
        available: z.boolean().default(true),
      })
    )
    .default([]),
});

const updateSchema = z.object({
  categoryId: z.string().min(1).optional(),
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  priceCents: z.number().int().min(0).optional(),
  promoPriceCents: z.number().int().min(0).optional().nullable(),
  imageUrl: z.string().trim().max(500).optional().nullable(),
  featured: z.boolean().optional(),
  badge: z.string().trim().max(30).optional().nullable(),
  available: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
  optionGroups: z.array(optionGroupSchema).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.activeStore) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }
  const blocked = requireActiveSubscription(ctx);
  if (blocked) return blocked;

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 400 }
    );
  }

  const db = await getDb();
  const [existing] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, id), eq(products.storeId, ctx.activeStore.id)))
    .limit(1);
  if (!existing) {
    return NextResponse.json({ error: 'Produto não encontrado.' }, { status: 404 });
  }

  const { optionGroups: nextGroups, ...fields } = parsed.data;
  const [updated] = await db
    .update(products)
    .set({ ...fields, updatedAt: new Date() })
    .where(eq(products.id, id))
    .returning();

  if (nextGroups !== undefined) {
    await db
      .delete(optionGroups)
      .where(
        and(eq(optionGroups.productId, id), eq(optionGroups.storeId, ctx.activeStore.id))
      );

    for (let gi = 0; gi < nextGroups.length; gi++) {
      const grp = nextGroups[gi];
      const groupId = newId('grp');
      await db.insert(optionGroups).values({
        id: groupId,
        productId: id,
        storeId: ctx.activeStore.id,
        name: grp.name,
        minSelect: grp.minSelect,
        maxSelect: grp.maxSelect,
        required: grp.required,
        sortOrder: gi + 1,
      });
      for (let oi = 0; oi < grp.items.length; oi++) {
        const it = grp.items[oi];
        await db.insert(optionItems).values({
          id: newId('opt'),
          groupId,
          storeId: ctx.activeStore.id,
          name: it.name,
          priceCents: it.priceCents,
          available: it.available,
          sortOrder: oi + 1,
        });
      }
    }
  }

  return NextResponse.json({ ok: true, product: updated });
}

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
    .delete(products)
    .where(and(eq(products.id, id), eq(products.storeId, ctx.activeStore.id)));
  return NextResponse.json({ ok: true });
}
