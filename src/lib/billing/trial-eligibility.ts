import { eq, or } from 'drizzle-orm';
import { getDb } from '@/db';
import { stores, subscriptions } from '@/db/schema';
import { onlyDigits } from '../validators';

export async function checkTrialEligibility(input: {
  userId: string;
  cnpjCpf?: string | null;
}): Promise<{ eligible: boolean; message: string }> {
  const db = await getDb();
  const docDigits = onlyDigits(input.cnpjCpf);

  const relatedStores = docDigits
    ? await db
        .select({ id: stores.id })
        .from(stores)
        .where(or(eq(stores.ownerId, input.userId), eq(stores.cnpjCpf, docDigits)))
    : await db.select({ id: stores.id }).from(stores).where(eq(stores.ownerId, input.userId));

  for (const s of relatedStores) {
    const [sub] = await db
      .select({ id: subscriptions.id })
      .from(subscriptions)
      .where(eq(subscriptions.storeId, s.id))
      .limit(1);
    if (sub) {
      return {
        eligible: false,
        message: 'Os 7 dias grátis já foram utilizados para esta conta/empresa.',
      };
    }
  }

  return { eligible: true, message: '' };
}
