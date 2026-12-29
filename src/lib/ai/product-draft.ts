import { z } from 'zod';

export const aiOptionItemSchema = z.object({
  name: z.string().trim().min(1).max(80),
  priceCents: z.number().int().min(0).default(0),
});

export const aiOptionGroupSchema = z.object({
  name: z.string().trim().min(1).max(80),
  minSelect: z.number().int().min(0).default(0),
  maxSelect: z.number().int().min(1).max(50).default(5),
  required: z.boolean().default(false),
  items: z.array(aiOptionItemSchema).min(1),
});

export const aiProductDraftSchema = z.object({
  categoryName: z.string().trim().min(2).max(80),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).nullable().optional(),
  priceCents: z.number().int().min(0),
  promoPriceCents: z.number().int().min(0).nullable().optional(),
  badge: z.string().trim().max(30).nullable().optional(),
  optionGroups: z.array(aiOptionGroupSchema).default([]),
});

export type AiProductDraft = z.infer<typeof aiProductDraftSchema>;

const START_TAG = '<<<PRODUCT_DRAFT_JSON>>>';
const END_TAG = '<<<END_PRODUCT_DRAFT_JSON>>>';

export function extractProductDraftFromReply(rawReply: string): {
  cleanReply: string;
  productDraft: AiProductDraft | null;
} {
  const startIdx = rawReply.indexOf(START_TAG);
  const endIdx = rawReply.indexOf(END_TAG);
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    return { cleanReply: rawReply.trim(), productDraft: null };
  }

  const jsonText = rawReply
    .slice(startIdx + START_TAG.length, endIdx)
    .trim()
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/i, '')
    .trim();

  const before = rawReply.slice(0, startIdx).trim();
  const after = rawReply.slice(endIdx + END_TAG.length).trim();
  const cleanReply = [before, after].filter(Boolean).join('\n\n').trim();

  try {
    const parsedJson = JSON.parse(jsonText);
    const validated = aiProductDraftSchema.safeParse(parsedJson);
    if (!validated.success) {
      return { cleanReply: cleanReply || rawReply.replace(START_TAG, '').replace(END_TAG, '').trim(), productDraft: null };
    }
    return { cleanReply, productDraft: validated.data };
  } catch {
    return { cleanReply: cleanReply || rawReply.replace(START_TAG, '').replace(END_TAG, '').trim(), productDraft: null };
  }
}
