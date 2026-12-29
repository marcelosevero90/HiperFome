import { NextResponse } from 'next/server';
import { eq, asc, and, desc } from 'drizzle-orm';
import { getDb } from '@/db';
import {
  stores,
  categories,
  products,
  optionGroups,
  optionItems,
  deliveryZones,
  subscriptions,
} from '@/db/schema';
import {
  isStoreOpenNow,
  parseHours,
  parsePaymentMethods,
} from '@/lib/store-hours';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const db = await getDb();
    const [store] = await db
      .select()
      .from(stores)
      .where(eq(stores.slug, slug.toLowerCase()))
      .limit(1);

    if (!store || store.blockedAt) {
      return NextResponse.json({ error: 'Loja não encontrada.' }, { status: 404 });
    }

    const [subs, cats, prods, groups, items, zones] = await Promise.all([
      db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.storeId, store.id))
        .orderBy(desc(subscriptions.createdAt))
        .limit(5),
      db
        .select()
        .from(categories)
        .where(and(eq(categories.storeId, store.id), eq(categories.active, true)))
        .orderBy(asc(categories.sortOrder), asc(categories.name)),
      db
        .select()
        .from(products)
        .where(and(eq(products.storeId, store.id), eq(products.available, true)))
        .orderBy(asc(products.sortOrder), asc(products.name)),
      db
        .select()
        .from(optionGroups)
        .where(eq(optionGroups.storeId, store.id))
        .orderBy(asc(optionGroups.sortOrder)),
      db
        .select()
        .from(optionItems)
        .where(and(eq(optionItems.storeId, store.id), eq(optionItems.available, true)))
        .orderBy(asc(optionItems.sortOrder)),
      db
        .select()
        .from(deliveryZones)
        .where(and(eq(deliveryZones.storeId, store.id), eq(deliveryZones.active, true)))
        .orderBy(asc(deliveryZones.sortOrder), asc(deliveryZones.neighborhood)),
    ]);

    const nowMs = Date.now();
    const isSubActive = subs.some(
      (s) =>
        (s.status === 'active' || s.status === 'trial') &&
        new Date(s.currentPeriodEnd).getTime() > nowMs
    );

    const itemsByGroup = new Map<string, typeof items>();
    for (const item of items) {
      const arr = itemsByGroup.get(item.groupId) ?? [];
      arr.push(item);
      itemsByGroup.set(item.groupId, arr);
    }

    const groupsByProduct = new Map<
      string,
      Array<(typeof groups)[number] & { items: typeof items }>
    >();
    for (const g of groups) {
      const arr = groupsByProduct.get(g.productId) ?? [];
      arr.push({ ...g, items: itemsByGroup.get(g.id) ?? [] });
      groupsByProduct.set(g.productId, arr);
    }

    const enrichedCategories = cats
      .map((c) => ({
        ...c,
        products: prods
          .filter((p) => p.categoryId === c.id)
          .map((p) => ({
            ...p,
            optionGroups: groupsByProduct.get(p.id) ?? [],
          })),
      }))
      .filter((c) => c.products.length > 0);

    const status = isStoreOpenNow({
      isOpenOverride: store.isOpenOverride,
      hoursJson: store.hoursJson,
    });

    return NextResponse.json({
      ok: true,
      store: {
        id: store.id,
        slug: store.slug,
        name: store.name,
        segment: store.segment,
        description: store.description,
        whatsapp: store.whatsapp,
        phone: store.phone,
        email: store.email,
        instagram: store.instagram,
        street: store.street,
        number: store.number,
        complement: store.complement,
        neighborhood: store.neighborhood,
        city: store.city,
        state: store.state,
        logoUrl: store.logoUrl,
        bannerUrl: store.bannerUrl,
        primaryColor: store.primaryColor,
        deliveryTimeMin: store.deliveryTimeMin,
        deliveryTimeMax: store.deliveryTimeMax,
        pickupTimeMin: store.pickupTimeMin,
        minOrderCents: store.minOrderCents,
        acceptsDelivery: store.acceptsDelivery,
        acceptsPickup: store.acceptsPickup,
        acceptsScheduling: store.acceptsScheduling,
        hours: parseHours(store.hoursJson),
        paymentMethods: parsePaymentMethods(store.paymentMethodsJson),
        pixKeyType: store.pixKeyType,
        pixKey: store.pixKey,
        pixHolder: store.pixHolder,
        isOpen: status.open && isSubActive,
        statusLabel: isSubActive ? status.label : 'INDISPONÍVEL',
        statusDetail: isSubActive ? status.detail : 'Loja temporariamente indisponível',
      },
      categories: enrichedCategories,
      deliveryZones: zones,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao carregar cardápio.' },
      { status: 500 }
    );
  }
}
