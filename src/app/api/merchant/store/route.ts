import { NextResponse } from 'next/server';
import { eq, and, ne } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { stores } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';
import { normalizeBrWhatsapp, onlyDigits, slugify } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.activeStore) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }
  return NextResponse.json({
    ok: true,
    store: ctx.activeStore,
    subscription: ctx.subscription,
    trialDaysRemaining: ctx.trialDaysRemaining,
    isSubscriptionExpired: ctx.isSubscriptionExpired,
    isReadOnly: ctx.isReadOnly,
  });
}

const updateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  slug: z.string().trim().min(2).max(60).optional(),
  segment: z.string().trim().max(80).optional(),
  description: z.string().trim().max(400).optional().nullable(),
  cnpjCpf: z.string().trim().max(24).optional().nullable(),
  whatsapp: z.string().trim().min(10).optional(),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().max(120).optional().nullable(),
  instagram: z.string().trim().max(80).optional().nullable(),
  cep: z.string().trim().max(12).optional().nullable(),
  street: z.string().trim().max(180).optional().nullable(),
  number: z.string().trim().max(30).optional().nullable(),
  complement: z.string().trim().max(120).optional().nullable(),
  neighborhood: z.string().trim().max(120).optional().nullable(),
  city: z.string().trim().max(120).optional().nullable(),
  state: z.string().trim().max(2).optional().nullable(),
  logoUrl: z.string().trim().max(500).optional().nullable(),
  bannerUrl: z.string().trim().max(500).optional().nullable(),
  isOpenOverride: z.enum(['auto', 'open', 'closed']).optional(),
  deliveryTimeMin: z.number().int().min(1).max(300).optional(),
  deliveryTimeMax: z.number().int().min(1).max(300).optional(),
  pickupTimeMin: z.number().int().min(1).max(300).optional(),
  minOrderCents: z.number().int().min(0).optional(),
  acceptsDelivery: z.boolean().optional(),
  acceptsPickup: z.boolean().optional(),
  acceptsScheduling: z.boolean().optional(),
  hoursJson: z.string().optional(),
  paymentMethodsJson: z.string().optional(),
  pixKeyType: z.string().trim().max(30).optional().nullable(),
  pixKey: z.string().trim().max(160).optional().nullable(),
  pixHolder: z.string().trim().max(120).optional().nullable(),
  publishedInMarketplace: z.boolean().optional(),
  statusNotifyMode: z.enum(['merchant_manual', 'hiperfome_auto']).optional(),
});

export async function PUT(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.activeStore) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = await getDb();
  let nextSlug = ctx.activeStore.slug;

  if (d.slug) {
    const clean = slugify(d.slug);
    if (!clean) {
      return NextResponse.json({ error: 'Link da loja inválido.' }, { status: 400 });
    }
    const [conflict] = await db
      .select({ id: stores.id })
      .from(stores)
      .where(and(eq(stores.slug, clean), ne(stores.id, ctx.activeStore.id)))
      .limit(1);
    if (conflict) {
      return NextResponse.json(
        { error: 'Este link já está em uso por outra loja.' },
        { status: 409 }
      );
    }
    nextSlug = clean;
  }

  const [updated] = await db
    .update(stores)
    .set({
      ...(d.name !== undefined ? { name: d.name } : {}),
      slug: nextSlug,
      ...(d.segment !== undefined ? { segment: d.segment } : {}),
      ...(d.description !== undefined ? { description: d.description } : {}),
      ...(d.cnpjCpf !== undefined ? { cnpjCpf: onlyDigits(d.cnpjCpf) || null } : {}),
      ...(d.whatsapp !== undefined ? { whatsapp: normalizeBrWhatsapp(d.whatsapp) } : {}),
      ...(d.phone !== undefined ? { phone: d.phone } : {}),
      ...(d.email !== undefined ? { email: d.email } : {}),
      ...(d.instagram !== undefined ? { instagram: d.instagram } : {}),
      ...(d.cep !== undefined ? { cep: d.cep } : {}),
      ...(d.street !== undefined ? { street: d.street } : {}),
      ...(d.number !== undefined ? { number: d.number } : {}),
      ...(d.complement !== undefined ? { complement: d.complement } : {}),
      ...(d.neighborhood !== undefined ? { neighborhood: d.neighborhood } : {}),
      ...(d.city !== undefined ? { city: d.city } : {}),
      ...(d.state !== undefined ? { state: d.state?.toUpperCase() || null } : {}),
      ...(d.logoUrl !== undefined ? { logoUrl: d.logoUrl || null } : {}),
      ...(d.bannerUrl !== undefined ? { bannerUrl: d.bannerUrl || null } : {}),
      ...(d.isOpenOverride !== undefined ? { isOpenOverride: d.isOpenOverride } : {}),
      ...(d.deliveryTimeMin !== undefined ? { deliveryTimeMin: d.deliveryTimeMin } : {}),
      ...(d.deliveryTimeMax !== undefined ? { deliveryTimeMax: d.deliveryTimeMax } : {}),
      ...(d.pickupTimeMin !== undefined ? { pickupTimeMin: d.pickupTimeMin } : {}),
      ...(d.minOrderCents !== undefined ? { minOrderCents: d.minOrderCents } : {}),
      ...(d.acceptsDelivery !== undefined ? { acceptsDelivery: d.acceptsDelivery } : {}),
      ...(d.acceptsPickup !== undefined ? { acceptsPickup: d.acceptsPickup } : {}),
      ...(d.acceptsScheduling !== undefined ? { acceptsScheduling: d.acceptsScheduling } : {}),
      ...(d.hoursJson !== undefined ? { hoursJson: d.hoursJson } : {}),
      ...(d.paymentMethodsJson !== undefined ? { paymentMethodsJson: d.paymentMethodsJson } : {}),
      ...(d.pixKeyType !== undefined ? { pixKeyType: d.pixKeyType } : {}),
      ...(d.pixKey !== undefined ? { pixKey: d.pixKey } : {}),
      ...(d.pixHolder !== undefined ? { pixHolder: d.pixHolder } : {}),
      ...(d.publishedInMarketplace !== undefined
        ? { publishedInMarketplace: d.publishedInMarketplace }
        : {}),
      ...(d.statusNotifyMode !== undefined
        ? { statusNotifyMode: d.statusNotifyMode }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(stores.id, ctx.activeStore.id))
    .returning();

  return NextResponse.json({ ok: true, store: updated });
}
