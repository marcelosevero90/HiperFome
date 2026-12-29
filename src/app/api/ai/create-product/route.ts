import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { categories, products, optionGroups, optionItems } from '@/db/schema';
import { getAuthContext, logAudit, requireActiveSubscription } from '@/lib/auth';
import { newId } from '@/lib/crypto';
import { aiProductDraftSchema } from '@/lib/ai/product-draft';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.activeStore) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }
  const blocked = requireActiveSubscription(ctx);
  if (blocked) return blocked;

  const body = await req.json().catch(() => null);
  const parsed = aiProductDraftSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Dados do produto inválidos.' },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = await getDb();

  const existingCats = await db
    .select()
    .from(categories)
    .where(eq(categories.storeId, ctx.activeStore.id));

  const targetCatName = d.categoryName.trim().toLowerCase();
  let matchedCat = existingCats.find(
    (c) => c.name.trim().toLowerCase() === targetCatName
  );
  let categoryCreated = false;

  if (!matchedCat) {
    const [createdCat] = await db
      .insert(categories)
      .values({
        id: newId('cat'),
        storeId: ctx.activeStore.id,
        name: d.categoryName.trim(),
        sortOrder: existingCats.length + 1,
        active: true,
      })
      .returning();
    matchedCat = createdCat;
    categoryCreated = true;
  }

  const productId = newId('prd');
  const [createdProduct] = await db
    .insert(products)
    .values({
      id: productId,
      storeId: ctx.activeStore.id,
      categoryId: matchedCat.id,
      name: d.name,
      description: d.description || null,
      priceCents: d.priceCents,
      promoPriceCents: d.promoPriceCents || null,
      badge: d.badge || null,
      available: true,
      sortOrder: 10,
    })
    .returning();

  for (let gi = 0; gi < d.optionGroups.length; gi++) {
    const grp = d.optionGroups[gi];
    const groupId = newId('grp');
    await db.insert(optionGroups).values({
      id: groupId,
      productId,
      storeId: ctx.activeStore.id,
      name: grp.name,
      minSelect: grp.minSelect,
      maxSelect: Math.max(grp.maxSelect, grp.minSelect, 1),
      required: grp.required || grp.minSelect > 0,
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
        available: true,
        sortOrder: oi + 1,
      });
    }
  }

  await logAudit({
    storeId: ctx.activeStore.id,
    userId: ctx.user.id,
    action: 'AI_CREATE_PRODUCT',
    entity: 'product',
    entityId: productId,
    metadata: {
      name: d.name,
      categoryName: matchedCat.name,
      categoryCreated,
      optionGroupsCount: d.optionGroups.length,
    },
  });

  return NextResponse.json({
    ok: true,
    categoryCreated,
    categoryName: matchedCat.name,
    product: createdProduct,
  });
}
