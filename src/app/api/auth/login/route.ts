import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { users, stores } from '@/db/schema';
import { createSessionCookie, verifyPassword } from '@/lib/auth';

const loginSchema = z.object({
  email: z.string().trim().email('E-mail inválido.'),
  password: z.string().min(1, 'Informe sua senha.'),
});

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' },
        { status: 400 }
      );
    }

    const db = await getDb();
    const email = parsed.data.email.toLowerCase();
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      return NextResponse.json(
        { error: 'E-mail ou senha incorretos.' },
        { status: 401 }
      );
    }
    if (user.blockedAt) {
      return NextResponse.json(
        { error: 'Esta conta está temporariamente bloqueada.' },
        { status: 403 }
      );
    }

    const [store] = await db
      .select({ id: stores.id })
      .from(stores)
      .where(eq(stores.ownerId, user.id))
      .limit(1);

    await createSessionCookie({
      userId: user.id,
      activeStoreId: store?.id ?? '',
      email: user.email,
    });

    return NextResponse.json({
      ok: true,
      isSuperAdmin: user.isSuperAdmin,
      redirectUrl: '/painel',
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao entrar.' },
      { status: 500 }
    );
  }
}
