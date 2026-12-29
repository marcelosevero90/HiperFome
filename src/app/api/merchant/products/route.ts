import { NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { products, optionGroups, optionItems } from '@/db/schema';
import { getAuthContext, requireActiveSubscription } from '@/lib/auth';
import { newId } from '@/lib/crypto';

export const dynamic = 'force-dynamic';

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.activeStore) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }
  const db = await getDb();
  const [prods, groups, items] = await Promise.all([
    db
      .select()
      .from(products)
      .where(eq(products.storeId, ctx.activeStore.id))
      .orderBy(asc(products.sortOrder), asc(products.name)),
    db
      .select()
      .from(optionGroups)
      .where(eq(optionGroups.storeId, ctx.activeStore.id))
      .orderBy(asc(optionGroups.sortOrder)),
    db
      .select()
      .from(optionItems)
      .where(eq(optionItems.storeId, ctx.activeStore.id))
      .orderBy(asc(optionItems.sortOrder)),
  ]);

  const itemsByGroup = new Map<string, typeof items>();
  for (const it of items) {
    const arr = itemsByGroup.get(it.groupId) ?? [];
    arr.push(it);
    itemsByGroup.set(it.groupId, arr);
  }
  const groupsByProd = new Map<
    string,
    Array<(typeof groups)[number] & { items: typeof items }>
  >();
  for (const g of groups) {
    const arr = groupsByProd.get(g.productId) ?? [];
    arr.push({ ...g, items: itemsByGroup.get(g.id) ?? [] });
    groupsByProd.set(g.productId, arr);
  }

  return NextResponse.json({
    ok: true,
    products: prods.map((p) => ({
      ...p,
      optionGroups: groupsByProd.get(p.id) ?? [],
    })),
  });
}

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

const productSchema = z.object({
  categoryId: z.string().min(1),
  name: z.string().trim().min(2, 'Informe o nome do produto.').max(120),
  description: z.string().trim().max(500).optional().nullable(),
  priceCents: z.number().int().min(0),
  promoPriceCents: z.number().int().min(0).optional().nullable(),
  imageUrl: z.string().trim().max(500).optional().nullable(),
  featured: z.boolean().optional(),
  badge: z.string().trim().max(30).optional().nullable(),
  available: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
  optionGroups: z.array(optionGroupSchema).optional(),
});

export async function POST(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.activeStore) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }
  const blocked = requireActiveSubscription(ctx);
  if (blocked) return blocked;

  const body = await req.json().catch(() => null);
  const parsed = productSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = await getDb();
  const productId = newId('prd');
  const [created] = await db
    .insert(products)
    .values({
      id: productId,
      storeId: ctx.activeStore.id,
      categoryId: d.categoryId,
      name: d.name,
      description: d.description || null,
      priceCents: d.priceCents,
      promoPriceCents: d.promoPriceCents || null,
      imageUrl: d.imageUrl || null,
      featured: d.featured ?? false,
      badge: d.badge || null,
      available: d.available ?? true,
      sortOrder: d.sortOrder ?? 10,
    })
    .returning();

  if (d.optionGroups?.length) {
    for (let gi = 0; gi < d.optionGroups.length; gi++) {
      const grp = d.optionGroups[gi];
      const groupId = newId('grp');
      await db.insert(optionGroups).values({
        id: groupId,
        productId,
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

  return NextResponse.json({ ok: true, product: created });
}
