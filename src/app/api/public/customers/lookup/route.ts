import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { customers, orders } from '@/db/schema';
import { normalizeBrWhatsapp } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const normalized = normalizeBrWhatsapp(searchParams.get('phone'));

  if (!normalized || normalized.length < 12) {
    return NextResponse.json({ ok: true, found: false });
  }

  const db = await getDb();
  const [saved] = await db
    .select()
    .from(customers)
    .where(eq(customers.phone, normalized))
    .limit(1);

  if (saved) {
    return NextResponse.json({
      ok: true,
      found: true,
      customer: {
        phone: saved.phone,
        name: saved.name,
        document: saved.document ?? '',
        email: saved.email ?? '',
        addressStreet: saved.addressStreet ?? '',
        addressNumber: saved.addressNumber ?? '',
        addressComplement: saved.addressComplement ?? '',
        addressNeighborhood: saved.addressNeighborhood ?? '',
        addressReference: saved.addressReference ?? '',
      },
    });
  }

  // Fallback: busca o pedido mais recente para clientes antigos antes desta tabela existir
  const [lastOrder] = await db
    .select({
      customerName: orders.customerName,
      customerDocument: orders.customerDocument,
      customerEmail: orders.customerEmail,
      addressStreet: orders.addressStreet,
      addressNumber: orders.addressNumber,
      addressComplement: orders.addressComplement,
      addressNeighborhood: orders.addressNeighborhood,
      addressReference: orders.addressReference,
    })
    .from(orders)
    .where(eq(orders.customerWhatsapp, normalized))
    .orderBy(desc(orders.createdAt))
    .limit(1);

  if (!lastOrder) {
    return NextResponse.json({ ok: true, found: false });
  }

  return NextResponse.json({
    ok: true,
    found: true,
    customer: {
      phone: normalized,
      name: lastOrder.customerName,
      document: lastOrder.customerDocument ?? '',
      email: lastOrder.customerEmail ?? '',
      addressStreet: lastOrder.addressStreet ?? '',
      addressNumber: lastOrder.addressNumber ?? '',
      addressComplement: lastOrder.addressComplement ?? '',
      addressNeighborhood: lastOrder.addressNeighborhood ?? '',
      addressReference: lastOrder.addressReference ?? '',
    },
  });
}
