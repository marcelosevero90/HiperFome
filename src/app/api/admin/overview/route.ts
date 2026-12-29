import { NextResponse } from 'next/server';
import { desc, sql } from 'drizzle-orm';
import { getDb, getDbMode } from '@/db';
import { stores, users, subscriptions, payments, orders, plans } from '@/db/schema';
import { requireSuperAdmin } from '@/lib/auth';
import { isMercadoPagoConfigured } from '@/lib/billing/mercadopago';
import { getEmailProvider } from '@/lib/notifications/email';
import { getDeepseekConfig } from '@/lib/ai/deepseek';

export const dynamic = 'force-dynamic';

export async function GET() {
  const ctx = await requireSuperAdmin();
  if (!ctx) {
    return NextResponse.json({ error: 'Acesso restrito ao administrador.' }, { status: 403 });
  }

  const db = await getDb();
  const [allStores, allUsers, allSubs, allPayments, allPlans, orderCounts] =
    await Promise.all([
      db.select().from(stores).orderBy(desc(stores.createdAt)),
      db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          isSuperAdmin: users.isSuperAdmin,
          blockedAt: users.blockedAt,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(desc(users.createdAt)),
      db.select().from(subscriptions).orderBy(desc(subscriptions.createdAt)),
      db.select().from(payments).orderBy(desc(payments.createdAt)).limit(100),
      db.select().from(plans),
      db
        .select({
          storeId: orders.storeId,
          count: sql<number>`count(*)::int`,
          revenue: sql<number>`coalesce(sum(${orders.totalCents}), 0)::int`,
        })
        .from(orders)
        .groupBy(orders.storeId),
    ]);

  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const planMap = new Map(allPlans.map((p) => [p.id, p]));
  const orderStats = new Map(orderCounts.map((o) => [o.storeId, o]));
  const storeNameMap = new Map(allStores.map((s) => [s.id, s.name]));
  const nowMs = Date.now();

  const storesEnriched = allStores.map((s) => {
    const sSubs = allSubs.filter((x) => x.storeId === s.id);
    const activeSub =
      sSubs.find(
        (x) =>
          (x.status === 'active' || x.status === 'trial') &&
          new Date(x.currentPeriodEnd).getTime() > nowMs
      ) ?? sSubs[0];
    const stats = orderStats.get(s.id);
    const owner = userMap.get(s.ownerId);

    return {
      id: s.id,
      name: s.name,
      slug: s.slug,
      whatsapp: s.whatsapp,
      city: s.city,
      state: s.state,
      publishedInMarketplace: s.publishedInMarketplace,
      blockedAt: s.blockedAt,
      createdAt: s.createdAt,
      ownerName: owner?.name ?? '—',
      ownerEmail: owner?.email ?? '—',
      ordersCount: stats?.count ?? 0,
      ordersVolumeCents: stats?.revenue ?? 0,
      subscription: activeSub
        ? {
            id: activeSub.id,
            planId: activeSub.planId,
            planName: planMap.get(activeSub.planId)?.name ?? activeSub.planId,
            status: activeSub.status,
            provider: activeSub.provider,
            currentPeriodEnd: activeSub.currentPeriodEnd,
            expired: new Date(activeSub.currentPeriodEnd).getTime() <= nowMs,
          }
        : null,
    };
  });

  const paidRevenueCents = allPayments
    .filter((p) => p.status === 'paid')
    .reduce((acc, p) => acc + p.amountCents, 0);

  const aiCfg = await getDeepseekConfig();

  return NextResponse.json({
    ok: true,
    infra: {
      dbMode: getDbMode(),
      blobConfigured: Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim()),
      mercadopagoConfigured: isMercadoPagoConfigured(),
      emailProvider: getEmailProvider(),
      aiConfigured: Boolean(aiCfg.enabled && aiCfg.apiKey),
      aiModel: aiCfg.model,
    },
    kpis: {
      storesTotal: allStores.length,
      storesActive: storesEnriched.filter(
        (s) => !s.blockedAt && s.subscription && !s.subscription.expired
      ).length,
      usersTotal: allUsers.length,
      ordersTotal: orderCounts.reduce((acc, o) => acc + o.count, 0),
      paidRevenueCents,
    },
    stores: storesEnriched,
    users: allUsers.map((u) => ({
      ...u,
      storesCount: allStores.filter((s) => s.ownerId === u.id).length,
    })),
    payments: allPayments.map((p) => ({
      ...p,
      storeName: storeNameMap.get(p.storeId) ?? '—',
      planName: planMap.get(p.planId)?.name ?? p.planId,
    })),
  });
}
