import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { payments, subscriptions } from '@/db/schema';
import { requireSuperAdmin } from '@/lib/auth';
import { newId } from '@/lib/crypto';

const schema = z.object({
  storeId: z.string().min(1),
  amountCents: z.number().int().min(100),
  days: z.number().int().min(1).max(365).default(30),
  notes: z.string().trim().max(250).optional(),
});

export async function POST(req: Request) {
  const ctx = await requireSuperAdmin();
  if (!ctx) {
    return NextResponse.json({ error: 'Acesso restrito.' }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400 });
  }

  const db = await getDb();
  const now = new Date();
  const subId = newId('sub');
  await db.insert(subscriptions).values({
    id: subId,
    storeId: parsed.data.storeId,
    planId: 'mensal',
    status: 'active',
    provider: 'manual',
    currentPeriodStart: now,
    currentPeriodEnd: new Date(now.getTime() + parsed.data.days * 24 * 60 * 60 * 1000),
  });

  await db.insert(payments).values({
    id: newId('pay'),
    storeId: parsed.data.storeId,
    subscriptionId: subId,
    planId: 'mensal',
    amountCents: parsed.data.amountCents,
    status: 'paid',
    provider: 'manual',
    dueDate: now,
    paidAt: now,
    notes: parsed.data.notes || 'Baixa manual pelo administrador',
  });

  return NextResponse.json({ ok: true });
}
