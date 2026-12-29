import crypto from 'node:crypto';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SignJWT, jwtVerify } from 'jose';
import { eq, desc } from 'drizzle-orm';
import { getDb } from '@/db';
import { users, stores, subscriptions, plans, auditLogs } from '@/db/schema';
import { newId } from './crypto';

export const SESSION_COOKIE_NAME = 'hiperfome_session';

function getSessionSecret(): Uint8Array {
  const secret =
    process.env.SESSION_SECRET?.trim() ||
    'hiperfome-dev-session-secret-change-in-production-2026';
  return new TextEncoder().encode(secret);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export interface SessionPayload {
  userId: string;
  activeStoreId: string;
  email: string;
}

export async function createSessionCookie(payload: SessionPayload): Promise<void> {
  const token = await new SignJWT({
    userId: payload.userId,
    activeStoreId: payload.activeStoreId,
    email: payload.email,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('14d')
    .sign(getSessionSecret());

  const cookieStore = await cookies();
  const isSecure =
    process.env.VERCEL === '1' ||
    Boolean(process.env.NEXT_PUBLIC_APP_URL?.trim().startsWith('https://'));

  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure,
    path: '/',
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getSession(): Promise<SessionPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, getSessionSecret());
    if (!payload.userId || !payload.email) return null;
    return {
      userId: String(payload.userId),
      activeStoreId: String(payload.activeStoreId ?? ''),
      email: String(payload.email),
    };
  } catch {
    return null;
  }
}

export async function logAudit(input: {
  storeId?: string | null;
  userId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  try {
    const db = await getDb();
    await db.insert(auditLogs).values({
      id: newId('aud'),
      storeId: input.storeId ?? null,
      userId: input.userId ?? null,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId ?? null,
      metadataJson: input.metadata ? JSON.stringify(input.metadata) : null,
    });
  } catch {
    // auditoria nunca quebra fluxo principal
  }
}

export function getAdminEmailList(): string[] {
  return (process.env.ADMIN_EMAILS ?? 'marcelo.antonio.severo@gmail.com')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export interface AuthContext {
  user: {
    id: string;
    name: string;
    email: string;
    emailVerifiedAt: Date | null;
    isSuperAdmin: boolean;
    blockedAt: Date | null;
  };
  stores: Array<typeof stores.$inferSelect>;
  activeStore: typeof stores.$inferSelect | null;
  subscription: (typeof subscriptions.$inferSelect & {
    planName: string;
    priceCents: number;
  }) | null;
  trialDaysRemaining: number | null;
  isSubscriptionExpired: boolean;
  isReadOnly: boolean;
  hasUsedTrial: boolean;
}

export const getAuthContext = cache(async (): Promise<AuthContext | null> => {
  const session = await getSession();
  if (!session) return null;

  const db = await getDb();
  const [[user], userStores] = await Promise.all([
    db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        emailVerifiedAt: users.emailVerifiedAt,
        isSuperAdmin: users.isSuperAdmin,
        blockedAt: users.blockedAt,
      })
      .from(users)
      .where(eq(users.id, session.userId))
      .limit(1),
    db.select().from(stores).where(eq(stores.ownerId, session.userId)),
  ]);

  if (!user || user.blockedAt) return null;

  const isSuperAdmin =
    Boolean(user.isSuperAdmin) || getAdminEmailList().includes(user.email.toLowerCase());

  const activeStore =
    userStores.find((s) => s.id === session.activeStoreId) ?? userStores[0] ?? null;

  if (!activeStore) {
    return {
      user: { ...user, isSuperAdmin },
      stores: [],
      activeStore: null,
      subscription: null,
      trialDaysRemaining: null,
      isSubscriptionExpired: true,
      isReadOnly: true,
      hasUsedTrial: false,
    };
  }

  const subRows = await db
    .select({
      sub: subscriptions,
      planName: plans.name,
      priceCents: plans.priceCents,
    })
    .from(subscriptions)
    .innerJoin(plans, eq(subscriptions.planId, plans.id))
    .where(eq(subscriptions.storeId, activeStore.id))
    .orderBy(desc(subscriptions.createdAt))
    .limit(15);

  const now = new Date();
  const hasUsedTrial = subRows.length > 0;
  const subRow =
    subRows.find(
      (r) =>
        r.sub.status === 'active' &&
        new Date(r.sub.currentPeriodEnd).getTime() > now.getTime()
    ) ??
    subRows.find(
      (r) =>
        r.sub.status === 'trial' &&
        new Date(r.sub.currentPeriodEnd).getTime() > now.getTime()
    ) ??
    subRows.find((r) => r.sub.status !== 'pending') ??
    subRows[0];

  const sub = subRow
    ? {
        ...subRow.sub,
        planName: subRow.planName,
        priceCents: subRow.priceCents,
      }
    : null;

  let trialDaysRemaining: number | null = null;
  let isSubscriptionExpired = false;
  if (!sub) {
    isSubscriptionExpired = true;
  } else if (sub.status === 'active') {
    isSubscriptionExpired = new Date(sub.currentPeriodEnd).getTime() <= now.getTime();
  } else if (sub.status === 'trial') {
    const diffMs = new Date(sub.currentPeriodEnd).getTime() - now.getTime();
    trialDaysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    isSubscriptionExpired = diffMs <= 0;
  } else if (['past_due', 'cancelled', 'pending'].includes(sub.status)) {
    isSubscriptionExpired = true;
  }

  const isReadOnly = isSubscriptionExpired || Boolean(activeStore.blockedAt);

  return {
    user: { ...user, isSuperAdmin },
    stores: userStores,
    activeStore,
    subscription: sub,
    trialDaysRemaining,
    isSubscriptionExpired,
    isReadOnly,
    hasUsedTrial,
  };
});

export function requireActiveSubscription(ctx: AuthContext): NextResponse | null {
  if (!ctx.activeStore) {
    return NextResponse.json({ error: 'Loja não encontrada.' }, { status: 404 });
  }
  if (!ctx.isReadOnly) return null;
  if (ctx.activeStore.blockedAt) {
    return NextResponse.json(
      { error: 'Sua loja está temporariamente suspensa. Fale com o suporte.' },
      { status: 403 }
    );
  }
  return NextResponse.json(
    {
      error:
        'Sua assinatura está inativa. Ative o Plano Completo (R$ 49,90/mês) em /planos para continuar gerenciando pedidos e cardápio.',
    },
    { status: 402 }
  );
}

export async function requireSuperAdmin(): Promise<AuthContext | null> {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.user.isSuperAdmin) return null;
  return ctx;
}
