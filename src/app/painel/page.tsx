import { redirect } from 'next/navigation';
import { getAuthContext } from '@/lib/auth';
import { MerchantPanelClient } from '@/components/MerchantPanelClient';

export const dynamic = 'force-dynamic';

export default async function PainelPage() {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.activeStore) {
    redirect('/entrar');
  }

  return (
    <MerchantPanelClient
      initialStore={ctx.activeStore}
      initialSubscription={
        ctx.subscription
          ? {
              status: ctx.subscription.status,
              planName: ctx.subscription.planName,
              currentPeriodEnd: ctx.subscription.currentPeriodEnd.toISOString(),
            }
          : null
      }
      isSubscriptionExpired={ctx.isSubscriptionExpired}
      isSuperAdmin={ctx.user.isSuperAdmin}
      userName={ctx.user.name}
    />
  );
}
