import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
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
import { StorefrontClient } from '@/components/StorefrontClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const db = await getDb();
  const [store] = await db
    .select({ name: stores.name, description: stores.description })
    .from(stores)
    .where(eq(stores.slug, slug.toLowerCase()))
    .limit(1);

  if (!store) return { title: 'Loja não encontrada — Hiper Fome' };

  return {
    title: `${store.name} — Peça online`,
    description: store.description || `Faça seu pedido direto em ${store.name}.`,
    manifest: `/api/stores/${encodeURIComponent(slug.toLowerCase())}/manifest`,
  };
}

export default async function LojaPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const db = await getDb();
  const [store] = await db
    .select()
    .from(stores)
    .where(eq(stores.slug, slug.toLowerCase()))
    .limit(1);

  if (!store || store.blockedAt) notFound();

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
  for (const it of items) {
    const arr = itemsByGroup.get(it.groupId) ?? [];
    arr.push(it);
    itemsByGroup.set(it.groupId, arr);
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
      id: c.id,
      name: c.name,
      description: c.description,
      products: prods
        .filter((p) => p.categoryId === c.id)
        .map((p) => ({
          id: p.id,
          categoryId: p.categoryId,
          name: p.name,
          description: p.description,
          priceCents: p.priceCents,
          promoPriceCents: p.promoPriceCents,
          imageUrl: p.imageUrl,
          featured: p.featured,
          badge: p.badge,
          optionGroups: (groupsByProduct.get(p.id) ?? []).map((g) => ({
            id: g.id,
            name: g.name,
            minSelect: g.minSelect,
            maxSelect: g.maxSelect,
            required: g.required,
            items: g.items.map((it) => ({
              id: it.id,
              name: it.name,
              priceCents: it.priceCents,
              available: it.available,
            })),
          })),
        })),
    }))
    .filter((c) => c.products.length > 0);

  const status = isStoreOpenNow({
    isOpenOverride: store.isOpenOverride,
    hoursJson: store.hoursJson,
  });

  return (
    <StorefrontClient
      store={{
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
      }}
      categories={enrichedCategories}
      deliveryZones={zones.map((z) => ({
        id: z.id,
        neighborhood: z.neighborhood,
        feeCents: z.feeCents,
        etaMin: z.etaMin,
      }))}
    />
  );
}
