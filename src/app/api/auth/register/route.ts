import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { users, stores, subscriptions, categories } from '@/db/schema';
import {
  createSessionCookie,
  getAdminEmailList,
  hashPassword,
  logAudit,
} from '@/lib/auth';
import { newId } from '@/lib/crypto';
import { normalizeBrWhatsapp, onlyDigits, slugify } from '@/lib/validators';
import {
  DEFAULT_HOURS_JSON,
  DEFAULT_PAYMENT_METHODS_JSON,
} from '@/lib/store-hours';
import { buildWelcomeEmailHtml, sendEmail } from '@/lib/notifications/email';

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Informe seu nome.').max(120),
  email: z.string().trim().email('E-mail inválido.'),
  password: z.string().min(6, 'A senha deve ter pelo menos 6 caracteres.'),
  storeName: z.string().trim().min(2, 'Informe o nome da sua loja.').max(120),
  whatsapp: z.string().trim().min(10, 'Informe o WhatsApp da loja com DDD.'),
  city: z.string().trim().optional(),
  state: z.string().trim().max(2).optional(),
  cnpjCpf: z.string().trim().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' },
        { status: 400 }
      );
    }

    const db = await getDb();
    const email = parsed.data.email.toLowerCase();
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (existing) {
      return NextResponse.json(
        { error: 'Este e-mail já está cadastrado. Faça login.' },
        { status: 409 }
      );
    }

    const baseSlug = slugify(parsed.data.storeName) || 'minha-loja';
    let slug = baseSlug;
    let attempt = 1;
    while (true) {
      const [found] = await db
        .select({ id: stores.id })
        .from(stores)
        .where(eq(stores.slug, slug))
        .limit(1);
      if (!found) break;
      attempt += 1;
      slug = `${baseSlug}-${attempt}`;
    }

    const userId = newId('usr');
    const storeId = newId('str');
    const now = new Date();
    const trialEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const isSuperAdmin = getAdminEmailList().includes(email);

    await db.insert(users).values({
      id: userId,
      name: parsed.data.name,
      email,
      passwordHash: hashPassword(parsed.data.password),
      emailVerifiedAt: now,
      isSuperAdmin,
    });

    await db.insert(stores).values({
      id: storeId,
      ownerId: userId,
      slug,
      name: parsed.data.storeName,
      whatsapp: normalizeBrWhatsapp(parsed.data.whatsapp),
      phone: onlyDigits(parsed.data.whatsapp),
      email,
      city: parsed.data.city || null,
      state: parsed.data.state?.toUpperCase() || null,
      cnpjCpf: onlyDigits(parsed.data.cnpjCpf) || null,
      hoursJson: DEFAULT_HOURS_JSON,
      paymentMethodsJson: DEFAULT_PAYMENT_METHODS_JSON,
      isOpenOverride: 'auto',
      publishedInMarketplace: true,
    });

    await db.insert(subscriptions).values({
      id: newId('sub'),
      storeId,
      planId: 'mensal',
      status: 'trial',
      provider: 'sandbox',
      currentPeriodStart: now,
      currentPeriodEnd: trialEnd,
    });

    await db.insert(categories).values({
      id: newId('cat'),
      storeId,
      name: 'Mais Pedidos',
      sortOrder: 1,
      active: true,
    });

    await createSessionCookie({ userId, activeStoreId: storeId, email });
    await logAudit({
      storeId,
      userId,
      action: 'REGISTER_STORE_TRIAL',
      entity: 'store',
      entityId: storeId,
      metadata: { slug },
    });

    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, '') ||
      req.headers.get('origin')?.replace(/\/$/, '') ||
      'http://localhost:3020';

    sendEmail({
      to: email,
      subject: `Bem-vindo ao Hiper Fome — ${parsed.data.storeName}`,
      html: buildWelcomeEmailHtml(
        parsed.data.name,
        parsed.data.storeName,
        `${baseUrl}/loja/${slug}`,
        `${baseUrl}/painel`
      ),
    }).catch(() => {});

    return NextResponse.json({
      ok: true,
      storeSlug: slug,
      redirectUrl: '/painel',
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao criar conta.' },
      { status: 500 }
    );
  }
}
