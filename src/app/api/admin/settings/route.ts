import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { platformSettings } from '@/db/schema';
import { requireSuperAdmin } from '@/lib/auth';
import { encryptSecret } from '@/lib/crypto';
import { getDeepseekConfig, maskApiKey } from '@/lib/ai/deepseek';

export const dynamic = 'force-dynamic';

const schema = z.object({
  aiHelpEnabled: z.boolean().optional(),
  deepseekApiKey: z.string().trim().max(300).optional().nullable(),
  clearDeepseekApiKey: z.boolean().optional(),
  deepseekModel: z.enum(['deepseek-chat', 'deepseek-reasoner']).optional(),
});

async function buildSafeSettings() {
  const cfg = await getDeepseekConfig();
  return {
    aiHelpEnabled: cfg.enabled,
    hasDeepseekApiKey: Boolean(cfg.apiKey),
    keySource: cfg.source,
    maskedKey: maskApiKey(cfg.apiKey),
    deepseekModel: cfg.model,
  };
}

export async function GET() {
  const ctx = await requireSuperAdmin();
  if (!ctx) {
    return NextResponse.json({ error: 'Acesso restrito ao administrador.' }, { status: 403 });
  }
  return NextResponse.json({ ok: true, settings: await buildSafeSettings() });
}

export async function PATCH(req: Request) {
  const ctx = await requireSuperAdmin();
  if (!ctx) {
    return NextResponse.json({ error: 'Acesso restrito ao administrador.' }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = await getDb();
  const [existing] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.id, 'default'))
    .limit(1);

  const now = new Date();
  const nextEnabled =
    d.aiHelpEnabled !== undefined ? d.aiHelpEnabled : existing?.aiHelpEnabled ?? true;
  const nextModel =
    d.deepseekModel ?? existing?.deepseekModel ?? 'deepseek-chat';
  const nextKeyEnc = d.clearDeepseekApiKey
    ? null
    : d.deepseekApiKey
    ? encryptSecret(d.deepseekApiKey)
    : existing?.deepseekApiKeyEnc ?? null;

  await db
    .insert(platformSettings)
    .values({
      id: 'default',
      aiHelpEnabled: nextEnabled,
      deepseekApiKeyEnc: nextKeyEnc,
      deepseekModel: nextModel,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: platformSettings.id,
      set: {
        aiHelpEnabled: nextEnabled,
        deepseekApiKeyEnc: nextKeyEnc,
        deepseekModel: nextModel,
        updatedAt: now,
      },
    });

  return NextResponse.json({ ok: true, settings: await buildSafeSettings() });
}
