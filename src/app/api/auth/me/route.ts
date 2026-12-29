import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  return NextResponse.json({
    authenticated: true,
    user: ctx.user,
    activeStore: ctx.activeStore,
    subscription: ctx.subscription,
    trialDaysRemaining: ctx.trialDaysRemaining,
    isSubscriptionExpired: ctx.isSubscriptionExpired,
    isReadOnly: ctx.isReadOnly,
  });
}
