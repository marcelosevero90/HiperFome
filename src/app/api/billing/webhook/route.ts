import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { subscriptions, payments, plans } from '@/db/schema';
import {
  fetchMercadoPagoPayment,
  fetchMercadoPagoPreapproval,
} from '@/lib/billing/mercadopago';
import { logAudit } from '@/lib/auth';
import { newId } from '@/lib/crypto';

function parseExternalRef(ref: string): {
  subscriptionId: string | null;
  storeId: string | null;
  planId: string | null;
} {
  if (!ref) return { subscriptionId: null, storeId: null, planId: null };
  if (ref.includes('|')) {
    const [subscriptionId, storeId, planId] = ref.split('|');
    return {
      subscriptionId: subscriptionId || null,
      storeId: storeId || null,
      planId: planId || null,
    };
  }
  return { subscriptionId: null, storeId: null, planId: null };
}

export async function POST(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const body = (await req.json().catch(() => ({}))) as {
      type?: string;
      topic?: string;
      data?: { id?: string | number };
      id?: string | number;
    };

    const eventType = String(
      body.type || body.topic || searchParams.get('type') || searchParams.get('topic') || ''
    ).toLowerCase();
    const resourceId = String(
      body.data?.id || body.id || searchParams.get('data.id') || searchParams.get('id') || ''
    ).trim();

    if (!resourceId) return NextResponse.json({ received: true });

    const db = await getDb();
    const now = new Date();

    if (eventType.includes('payment')) {
      const mpPay = await fetchMercadoPagoPayment(resourceId);
      if (!mpPay) return NextResponse.json({ received: true, found: false });

      const ref = parseExternalRef(mpPay.externalReference);
      const isApproved = mpPay.status === 'approved';
      const isRejected = ['rejected', 'cancelled', 'refunded', 'charged_back'].includes(
        mpPay.status
      );

      let sub: typeof subscriptions.$inferSelect | undefined;
      if (ref.subscriptionId) {
        const [row] = await db
          .select()
          .from(subscriptions)
          .where(eq(subscriptions.id, ref.subscriptionId))
          .limit(1);
        sub = row;
      }

      if (sub) {
        await db
          .update(subscriptions)
          .set({
            status: isApproved ? 'active' : isRejected ? 'past_due' : 'pending',
            currentPeriodStart: isApproved ? now : sub.currentPeriodStart,
            currentPeriodEnd: isApproved
              ? new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
              : sub.currentPeriodEnd,
            updatedAt: now,
          })
          .where(eq(subscriptions.id, sub.id));
      }

      const existingBySub = sub
        ? await db.select().from(payments).where(eq(payments.subscriptionId, sub.id)).limit(1)
        : [];
      const existingByExt =
        existingBySub.length === 0
          ? await db.select().from(payments).where(eq(payments.externalId, mpPay.id)).limit(1)
          : [];
      const existing = existingBySub[0] ?? existingByExt[0];

      const payStatus = isApproved
        ? 'paid'
        : mpPay.status === 'refunded'
        ? 'refunded'
        : isRejected
        ? 'overdue'
        : 'pending';
      const note = `Mercado Pago #${mpPay.id}${
        mpPay.paymentMethodId ? ` (${mpPay.paymentMethodId})` : ''
      } — ${mpPay.status}`;

      if (existing) {
        await db
          .update(payments)
          .set({
            status: payStatus,
            externalId: mpPay.id,
            paidAt: isApproved ? now : existing.paidAt,
            notes: note,
          })
          .where(eq(payments.id, existing.id));
      } else if (ref.storeId && ref.planId) {
        const [plan] = await db.select().from(plans).where(eq(plans.id, ref.planId)).limit(1);
        await db.insert(payments).values({
          id: newId('pay'),
          storeId: ref.storeId,
          subscriptionId: sub?.id ?? null,
          planId: ref.planId,
          amountCents: Math.round((mpPay.transactionAmount || (plan?.priceCents ?? 0) / 100) * 100),
          status: payStatus,
          provider: 'mercadopago',
          externalId: mpPay.id,
          dueDate: now,
          paidAt: isApproved ? now : null,
          notes: note,
        });
      }

      await logAudit({
        storeId: sub?.storeId ?? ref.storeId,
        action: 'MERCADOPAGO_PAYMENT_WEBHOOK',
        entity: 'payment',
        entityId: mpPay.id,
        metadata: { status: mpPay.status, method: mpPay.paymentMethodId },
      });

      return NextResponse.json({ ok: true, type: 'payment', status: payStatus });
    }

    const mpSub = await fetchMercadoPagoPreapproval(resourceId);
    if (!mpSub) return NextResponse.json({ received: true });

    const statusMap: Record<string, string> = {
      authorized: 'active',
      pending: 'pending',
      paused: 'past_due',
      cancelled: 'cancelled',
    };
    const nextStatus = statusMap[mpSub.status] ?? 'pending';

    const [sub] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.externalId, mpSub.id))
      .limit(1);

    await db
      .update(subscriptions)
      .set({
        status: nextStatus,
        currentPeriodEnd:
          nextStatus === 'active'
            ? new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
            : undefined,
        updatedAt: now,
      })
      .where(eq(subscriptions.externalId, mpSub.id));

    if (nextStatus === 'active' && sub) {
      const existingPayments = await db
        .select()
        .from(payments)
        .where(eq(payments.externalId, mpSub.id))
        .limit(1);
      if (existingPayments.length > 0 && existingPayments[0].status !== 'paid') {
        await db
          .update(payments)
          .set({ status: 'paid', paidAt: now })
          .where(eq(payments.id, existingPayments[0].id));
      }
    }

    return NextResponse.json({ ok: true, status: nextStatus });
  } catch (err) {
    console.error('Erro em POST /api/billing/webhook:', err);
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}

export async function GET() {
  return NextResponse.json({ ok: true, service: 'Hiper Fome Mercado Pago Webhook' });
}
