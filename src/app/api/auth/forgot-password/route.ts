import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { users, authTokens } from '@/db/schema';
import { newId, randomToken, sha256Hex } from '@/lib/crypto';
import { buildResetPasswordEmailHtml, sendEmail } from '@/lib/notifications/email';

const schema = z.object({ email: z.string().trim().email('E-mail inválido.') });

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'E-mail inválido.' }, { status: 400 });
  }

  const db = await getDb();
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, parsed.data.email.toLowerCase()))
    .limit(1);

  if (!user) {
    return NextResponse.json({
      ok: true,
      message: 'Se o e-mail estiver cadastrado, enviaremos um link de recuperação.',
    });
  }

  const rawToken = randomToken(24);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
  await db.insert(authTokens).values({
    id: newId('tok'),
    userId: user.id,
    type: 'password_reset',
    tokenHash: sha256Hex(rawToken),
    expiresAt,
  });

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, '') ||
    req.headers.get('origin')?.replace(/\/$/, '') ||
    'http://localhost:3020';
  const resetUrl = `${baseUrl}/redefinir-senha?token=${encodeURIComponent(rawToken)}`;

  const emailRes = await sendEmail({
    to: user.email,
    subject: 'Redefinir senha — Hiper Fome',
    html: buildResetPasswordEmailHtml(user.name, resetUrl),
    devHint: resetUrl,
  });

  return NextResponse.json({
    ok: true,
    message: 'Se o e-mail estiver cadastrado, enviaremos um link de recuperação.',
    devResetUrl: emailRes.provider === 'dev_log' ? resetUrl : undefined,
  });
}
