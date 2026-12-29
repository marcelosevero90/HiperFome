import { NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { categories } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';
import { getDeepseekConfig } from '@/lib/ai/deepseek';
import { buildHiperFomeSystemPrompt } from '@/lib/ai/hiperfome-assistant';
import { extractProductDraftFromReply } from '@/lib/ai/product-draft';
import { SUPPORT_WHATSAPP_DISPLAY } from '@/lib/support';

export const dynamic = 'force-dynamic';

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 25;
const rateBuckets = new Map<string, number[]>();

function checkRateLimit(userId: string): boolean {
  const now = Date.now();
  const prev = (rateBuckets.get(userId) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (prev.length >= RATE_MAX_REQUESTS) {
    rateBuckets.set(userId, prev);
    return false;
  }
  prev.push(now);
  rateBuckets.set(userId, prev);
  return true;
}

const bodySchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(1200),
      })
    )
    .min(1)
    .max(14),
  mode: z.enum(['help', 'create_product']).default('help'),
});

export async function POST(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.activeStore) {
    return NextResponse.json({ error: 'Sessão expirada. Entre novamente.' }, { status: 401 });
  }

  if (!checkRateLimit(ctx.user.id)) {
    return NextResponse.json(
      {
        error: `Muitas perguntas em sequência. Aguarde alguns minutos ou chame no WhatsApp ${SUPPORT_WHATSAPP_DISPLAY}.`,
      },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Mensagem inválida.' },
      { status: 400 }
    );
  }

  const aiCfg = await getDeepseekConfig();
  if (!aiCfg.enabled || !aiCfg.apiKey) {
    return NextResponse.json(
      {
        error:
          'O assistente IA ainda não está ativado ou falta configurar a chave DeepSeek no painel /admin.',
      },
      { status: 503 }
    );
  }

  const db = await getDb();
  const cats = await db
    .select({ name: categories.name })
    .from(categories)
    .where(eq(categories.storeId, ctx.activeStore.id))
    .orderBy(asc(categories.sortOrder), asc(categories.name));

  const systemPrompt = buildHiperFomeSystemPrompt({
    storeName: ctx.activeStore.name,
    storeSlug: ctx.activeStore.slug,
    existingCategories: cats.map((c) => c.name),
    isReadOnly: ctx.isReadOnly,
    mode: parsed.data.mode,
  });

  try {
    const res = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${aiCfg.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: aiCfg.model,
        messages: [
          { role: 'system', content: systemPrompt },
          ...parsed.data.messages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        ],
        temperature: 0.2,
        max_tokens: 1000,
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!res.ok) {
      if (res.status === 401) {
        return NextResponse.json(
          { error: 'Chave API DeepSeek inválida. Atualize no painel /admin.' },
          { status: 502 }
        );
      }
      if (res.status === 402) {
        return NextResponse.json(
          { error: 'Saldo insuficiente na conta DeepSeek configurada no /admin.' },
          { status: 402 }
        );
      }
      if (res.status === 429) {
        return NextResponse.json(
          { error: 'A IA está temporariamente sobrecarregada. Tente em instantes.' },
          { status: 429 }
        );
      }
      return NextResponse.json(
        { error: `Não foi possível consultar a IA agora (HTTP ${res.status}).` },
        { status: 502 }
      );
    }

    const data = await res.json();
    const rawReply = String(data?.choices?.[0]?.message?.content ?? '').trim();
    if (!rawReply) {
      return NextResponse.json(
        { error: 'A IA não retornou resposta. Tente reformular sua mensagem.' },
        { status: 502 }
      );
    }

    const { cleanReply, productDraft } = extractProductDraftFromReply(rawReply);

    return NextResponse.json({
      ok: true,
      reply: cleanReply,
      productDraft,
    });
  } catch {
    return NextResponse.json(
      { error: 'Tempo esgotado ao consultar o assistente IA. Tente novamente.' },
      { status: 504 }
    );
  }
}
