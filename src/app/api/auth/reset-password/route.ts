import { NextResponse } from 'next/server';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { users, authTokens } from '@/db/schema';
import { sha256Hex } from '@/lib/crypto';
import { hashPassword } from '@/lib/auth';

const schema = z.object({
  token: z.string().min(10),
  password: z.string().min(6, 'A nova senha deve ter pelo menos 6 caracteres.'),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 400 }
    );
  }

  const db = await getDb();
  const [tok] = await db
    .select()
    .from(authTokens)
    .where(
      and(
        eq(authTokens.tokenHash, sha256Hex(parsed.data.token)),
        eq(authTokens.type, 'password_reset'),
        isNull(authTokens.usedAt)
      )
    )
    .limit(1);

  if (!tok || new Date(tok.expiresAt).getTime() < Date.now()) {
    return NextResponse.json(
      { error: 'Link inválido ou expirado. Solicite uma nova recuperação.' },
      { status: 400 }
    );
  }

  await db
    .update(users)
    .set({ passwordHash: hashPassword(parsed.data.password), updatedAt: new Date() })
    .where(eq(users.id, tok.userId));

  await db
    .update(authTokens)
    .set({ usedAt: new Date() })
    .where(eq(authTokens.id, tok.id));

  return NextResponse.json({ ok: true });
}
