import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { stores, coupons } from '@/db/schema';

const schema = z.object({
  code: z.string().trim().min(1),
  subtotalCents: z.number().int().min(0),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Informe um cupom válido.' }, { status: 400 });
  }

  const db = await getDb();
  const [store] = await db
    .select({ id: stores.id })
    .from(stores)
    .where(eq(stores.slug, slug.toLowerCase()))
    .limit(1);
  if (!store) {
    return NextResponse.json({ error: 'Loja não encontrada.' }, { status: 404 });
  }

  const code = parsed.data.code.toUpperCase();
  const [coupon] = await db
    .select()
    .from(coupons)
    .where(
      and(
        eq(coupons.storeId, store.id),
        eq(coupons.code, code),
        eq(coupons.active, true)
      )
    )
    .limit(1);

  if (!coupon) {
    return NextResponse.json({ error: 'Cupom não encontrado ou inativo.' }, { status: 404 });
  }
  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) {
    return NextResponse.json({ error: 'Este cupom já expirou.' }, { status: 400 });
  }
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
    return NextResponse.json({ error: 'Este cupom atingiu o limite de usos.' }, { status: 400 });
  }
  if (parsed.data.subtotalCents < coupon.minOrderCents) {
    return NextResponse.json(
      {
        error: `Pedido mínimo de R$ ${(coupon.minOrderCents / 100)
          .toFixed(2)
          .replace('.', ',')} para este cupom.`,
      },
      { status: 400 }
    );
  }

  const discountCents =
    coupon.discountType === 'percent'
      ? Math.round((parsed.data.subtotalCents * coupon.discountValue) / 100)
      : Math.min(parsed.data.subtotalCents, Math.round(coupon.discountValue * 100));

  return NextResponse.json({
    ok: true,
    code: coupon.code,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    discountCents,
  });
}
