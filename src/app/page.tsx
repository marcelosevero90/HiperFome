import { eq, isNull, desc } from 'drizzle-orm';
import { getDb } from '@/db';
import { stores, subscriptions, deliveryZones } from '@/db/schema';
import { isStoreOpenNow } from '@/lib/store-hours';
import {
  MarketplaceClient,
  type MarketplaceStoreItem,
} from '@/components/MarketplaceClient';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const db = await getDb();
  const [allStores, allSubs, allZones] = await Promise.all([
    db.select().from(stores).where(isNull(stores.blockedAt)),
    db.select().from(subscriptions).orderBy(desc(subscriptions.createdAt)),
    db.select().from(deliveryZones).where(eq(deliveryZones.active, true)),
  ]);

  const nowMs = Date.now();
  const activeStoreIds = new Set<string>();
  for (const s of allSubs) {
    if (
      (s.status === 'active' || s.status === 'trial') &&
      new Date(s.currentPeriodEnd).getTime() > nowMs
    ) {
      activeStoreIds.add(s.storeId);
    }
  }

  const minFeeMap = new Map<string, number>();
  for (const z of allZones) {
    const prev = minFeeMap.get(z.storeId);
    if (prev === undefined || z.feeCents < prev) minFeeMap.set(z.storeId, z.feeCents);
  }

  const initialStores: MarketplaceStoreItem[] = allStores
    .filter((s) => s.publishedInMarketplace && activeStoreIds.has(s.id))
    .map((s) => {
      const status = isStoreOpenNow({
        isOpenOverride: s.isOpenOverride,
        hoursJson: s.hoursJson,
      });
      return {
        id: s.id,
        slug: s.slug,
        name: s.name,
        segment: s.segment,
        description: s.description,
        city: s.city,
        state: s.state,
        logoUrl: s.logoUrl,
        bannerUrl: s.bannerUrl,
        deliveryTimeMin: s.deliveryTimeMin,
        deliveryTimeMax: s.deliveryTimeMax,
        pickupTimeMin: s.pickupTimeMin,
        minOrderCents: s.minOrderCents,
        minDeliveryFeeCents: minFeeMap.get(s.id) ?? null,
        acceptsDelivery: s.acceptsDelivery,
        acceptsPickup: s.acceptsPickup,
        isOpen: status.open,
        statusLabel: status.label,
        statusDetail: status.detail,
      };
    })
    .sort((a, b) => Number(b.isOpen) - Number(a.isOpen) || a.name.localeCompare(b.name));

  return <MarketplaceClient initialStores={initialStores} />;
}
