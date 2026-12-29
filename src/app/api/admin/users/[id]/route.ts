import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { hashPassword, requireSuperAdmin } from '@/lib/auth';

const schema = z.object({
  action: z.enum(['block', 'unblock', 'toggle_admin', 'reset_password']),
  password: z.string().min(6).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await requireSuperAdmin();
  if (!ctx) {
    return NextResponse.json({ error: 'Acesso restrito.' }, { status: 403 });
  }

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 });
  }

  const db = await getDb();
  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!user) {
    return NextResponse.json({ error: 'Usuário não encontrado.' }, { status: 404 });
  }

  if (parsed.data.action === 'block') {
    await db.update(users).set({ blockedAt: new Date() }).where(eq(users.id, id));
  } else if (parsed.data.action === 'unblock') {
    await db.update(users).set({ blockedAt: null }).where(eq(users.id, id));
  } else if (parsed.data.action === 'toggle_admin') {
    await db
      .update(users)
      .set({ isSuperAdmin: !user.isSuperAdmin })
      .where(eq(users.id, id));
  } else if (parsed.data.action === 'reset_password' && parsed.data.password) {
    await db
      .update(users)
      .set({ passwordHash: hashPassword(parsed.data.password) })
      .where(eq(users.id, id));
  }

  return NextResponse.json({ ok: true });
}
