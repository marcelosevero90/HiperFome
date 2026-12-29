import { NextResponse } from 'next/server';
import { asc } from 'drizzle-orm';
import { getDb } from '@/db';
import { plans } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';
import { isMercadoPagoConfigured } from '@/lib/billing/mercadopago';
import { canAccessTestPlan, TEST_PLAN_ID } from '@/lib/billing/test-plan';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = await getDb();
  const [allPlans, ctx] = await Promise.all([
    db.select().from(plans).orderBy(asc(plans.sortOrder)),
    getAuthContext(),
  ]);

  const showTestPlan = canAccessTestPlan(ctx?.user.email);
  const visible = allPlans
    .filter((p) => (p.id === TEST_PLAN_ID ? showTestPlan : p.active))
    .map((p) => ({
      id: p.id,
      name: p.name,
      tagline: p.tagline,
      priceCents: p.priceCents,
      recommended: p.recommended,
      isTestOnly: p.id === TEST_PLAN_ID,
      features: JSON.parse(p.featuresJson) as string[],
    }));

  return NextResponse.json({
    ok: true,
    plans: visible,
    mercadopagoConfigured: isMercadoPagoConfigured(),
    hasUsedTrial: ctx?.hasUsedTrial ?? false,
    currentSubscription: ctx?.subscription
      ? {
          planId: ctx.subscription.planId,
          planName: ctx.subscription.planName,
          status: ctx.subscription.status,
          priceCents: ctx.subscription.priceCents,
          currentPeriodEnd: ctx.subscription.currentPeriodEnd,
          isExpired: ctx.isSubscriptionExpired,
          trialDaysRemaining: ctx.trialDaysRemaining,
        }
      : null,
  });
}
