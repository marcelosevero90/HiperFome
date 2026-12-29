import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { platformSettings } from '@/db/schema';
import { decryptSecret } from '@/lib/crypto';

export interface DeepseekConfig {
  enabled: boolean;
  apiKey: string | null;
  model: 'deepseek-chat' | 'deepseek-reasoner';
  source: 'db' | 'env' | 'none';
}

export function maskApiKey(key: string | null | undefined): string {
  if (!key) return '';
  const k = key.trim();
  if (k.length <= 10) return '••••••••';
  return `${k.slice(0, 5)}••••••••${k.slice(-4)}`;
}

export async function getDeepseekConfig(): Promise<DeepseekConfig> {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.id, 'default'))
    .limit(1);

  const enabled = row?.aiHelpEnabled ?? true;
  const model: 'deepseek-chat' | 'deepseek-reasoner' =
    row?.deepseekModel === 'deepseek-reasoner'
      ? 'deepseek-reasoner'
      : 'deepseek-chat';

  if (row?.deepseekApiKeyEnc) {
    try {
      const decrypted = decryptSecret(row.deepseekApiKeyEnc).trim();
      if (decrypted) {
        return { enabled, apiKey: decrypted, model, source: 'db' };
      }
    } catch {
      // fallback para env se houver troca de ENCRYPTION_KEY
    }
  }

  const envKey = process.env.DEEPSEEK_API_KEY?.trim() || '';
  if (envKey) {
    return { enabled, apiKey: envKey, model, source: 'env' };
  }

  return { enabled, apiKey: null, model, source: 'none' };
}
