import { NextResponse } from 'next/server';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import {
  stores,
  categories,
  products,
  optionGroups,
  optionItems,
  deliveryZones,
  coupons,
  orders,
  customers,
} from '@/db/schema';
import { newId, randomToken } from '@/lib/crypto';
import {
  buildWhatsappUrl,
  normalizeBrWhatsapp,
  onlyDigits,
} from '@/lib/validators';
import {
  buildNewOrderWhatsappMessage,
  type OrderItemOption,
  type OrderItemSnapshot,
} from '@/lib/whatsapp-messages';

const orderSchema = z.object({
  storeSlug: z.string().min(1),
  deliveryType: z.enum(['delivery', 'pickup']),
  scheduledFor: z.string().trim().max(80).optional().nullable(),
  customerName: z.string().trim().min(2, 'Informe seu nome.').max(120),
  customerWhatsapp: z.string().trim().min(10, 'Informe seu WhatsApp com DDD.'),
  customerDocument: z.string().trim().max(24).optional().nullable(),
  customerEmail: z.string().trim().max(120).optional().nullable(),
  deliveryZoneId: z.string().optional().nullable(),
  addressStreet: z.string().trim().max(180).optional().nullable(),
  addressNumber: z.string().trim().max(30).optional().nullable(),
  addressComplement: z.string().trim().max(120).optional().nullable(),
  addressNeighborhood: z.string().trim().max(120).optional().nullable(),
  addressReference: z.string().trim().max(180).optional().nullable(),
  paymentMethod: z.enum(['cash', 'card', 'pix']),
  paymentDetail: z.string().trim().max(120).optional().nullable(),
  changeForCents: z.number().int().min(0).optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
  couponCode: z.string().trim().max(40).optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        qty: z.number().int().min(1).max(99),
        notes: z.string().trim().max(250).optional().nullable(),
        options: z
          .array(
            z.object({
              optionItemId: z.string().min(1),
              qty: z.number().int().min(1).max(20).default(1),
            })
          )
          .default([]),
      })
    )
    .min(1, 'Seu carrinho está vazio.'),
});

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = orderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Dados do pedido inválidos.' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const db = await getDb();
    const [store] = await db
      .select()
      .from(stores)
      .where(eq(stores.slug, d.storeSlug.toLowerCase()))
      .limit(1);

    if (!store || store.blockedAt) {
      return NextResponse.json({ error: 'Loja não encontrada.' }, { status: 404 });
    }

    if (d.deliveryType === 'delivery') {
      if (!d.addressStreet || !d.addressNumber || !d.addressNeighborhood) {
        return NextResponse.json(
          { error: 'Preencha rua, número e bairro para entrega.' },
          { status: 400 }
        );
      }
    }

    const [storeCategories, storeProducts, storeGroups, storeOptionItems] = await Promise.all([
      db.select().from(categories).where(eq(categories.storeId, store.id)),
      db.select().from(products).where(eq(products.storeId, store.id)),
      db.select().from(optionGroups).where(eq(optionGroups.storeId, store.id)),
      db.select().from(optionItems).where(eq(optionItems.storeId, store.id)),
    ]);

    const catMap = new Map(storeCategories.map((c) => [c.id, c]));
    const prodMap = new Map(storeProducts.map((p) => [p.id, p]));
    const groupMap = new Map(storeGroups.map((g) => [g.id, g]));
    const optMap = new Map(storeOptionItems.map((o) => [o.id, o]));

    // Aborta imediatamente se algum item do carrinho estiver inativo ou com categoria inativa
    const inactiveProductIds: string[] = [];
    const inactiveNames: string[] = [];
    for (const reqItem of d.items) {
      const prod = prodMap.get(reqItem.productId);
      const cat = prod ? catMap.get(prod.categoryId) : undefined;
      if (!prod || !prod.available || !cat || !cat.active) {
        if (!inactiveProductIds.includes(reqItem.productId)) {
          inactiveProductIds.push(reqItem.productId);
          inactiveNames.push(prod?.name ?? 'Item removido');
        }
      }
    }
    if (inactiveProductIds.length > 0) {
      const listTxt = inactiveNames.map((n) => `"${n}"`).join(', ');
      return NextResponse.json(
        {
          error: `Pedido abortado: o(s) item(ns) ${listTxt} estão inativos no momento. Remova-os do carrinho para continuar.`,
          code: 'INACTIVE_ITEMS',
          inactiveProductIds,
        },
        { status: 400 }
      );
    }

    const itemSnapshots: OrderItemSnapshot[] = [];
    let subtotalCents = 0;

    for (const reqItem of d.items) {
      const prod = prodMap.get(reqItem.productId)!;
      const unitPriceCents =
        prod.promoPriceCents !== null && prod.promoPriceCents > 0
          ? prod.promoPriceCents
          : prod.priceCents;

      let optionsTotal = 0;
      const optSnapshots: OrderItemOption[] = [];
      for (const reqOpt of reqItem.options) {
        const opt = optMap.get(reqOpt.optionItemId);
        if (!opt || !opt.available) {
          return NextResponse.json(
            {
              error: `Pedido abortado: o adicional "${opt?.name ?? 'selecionado'}" em "${prod.name}" está indisponível no momento.`,
              code: 'INACTIVE_OPTION',
              inactiveProductIds: [prod.id],
            },
            { status: 400 }
          );
        }
        const grp = groupMap.get(opt.groupId);
        optionsTotal += opt.priceCents * reqOpt.qty;
        optSnapshots.push({
          groupName: grp?.name ?? 'Adicional',
          itemName: opt.name,
          priceCents: opt.priceCents,
          qty: reqOpt.qty,
        });
      }

      const lineTotalCents = (unitPriceCents + optionsTotal) * reqItem.qty;
      subtotalCents += lineTotalCents;

      itemSnapshots.push({
        productId: prod.id,
        name: prod.name,
        unitPriceCents,
        qty: reqItem.qty,
        options: optSnapshots,
        notes: reqItem.notes || null,
        lineTotalCents,
      });
    }

    if (store.minOrderCents > 0 && subtotalCents < store.minOrderCents) {
      return NextResponse.json(
        {
          error: `Pedido mínimo desta loja é R$ ${(store.minOrderCents / 100)
            .toFixed(2)
            .replace('.', ',')}.`,
        },
        { status: 400 }
      );
    }

    let deliveryFeeCents = 0;
    let neighborhoodLabel = d.addressNeighborhood || null;
    if (d.deliveryType === 'delivery' && d.deliveryZoneId) {
      const [zone] = await db
        .select()
        .from(deliveryZones)
        .where(
          and(
            eq(deliveryZones.id, d.deliveryZoneId),
            eq(deliveryZones.storeId, store.id)
          )
        )
        .limit(1);
      if (zone) {
        deliveryFeeCents = zone.feeCents;
        neighborhoodLabel = zone.neighborhood;
      }
    }

    let discountCents = 0;
    let appliedCoupon: string | null = null;
    if (d.couponCode) {
      const code = d.couponCode.toUpperCase();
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
      if (
        coupon &&
        (!coupon.expiresAt || new Date(coupon.expiresAt).getTime() >= Date.now()) &&
        (coupon.maxUses === null || coupon.usedCount < coupon.maxUses) &&
        subtotalCents >= coupon.minOrderCents
      ) {
        discountCents =
          coupon.discountType === 'percent'
            ? Math.round((subtotalCents * coupon.discountValue) / 100)
            : Math.min(subtotalCents, Math.round(coupon.discountValue * 100));
        appliedCoupon = coupon.code;
        await db
          .update(coupons)
          .set({ usedCount: sql`${coupons.usedCount} + 1` })
          .where(eq(coupons.id, coupon.id));
      }
    }

    const totalCents = Math.max(0, subtotalCents - discountCents + deliveryFeeCents);
    const orderNumber = store.nextOrderSeq;
    const publicToken = randomToken(12);
    const orderId = newId('ord');

    await db
      .update(stores)
      .set({ nextOrderSeq: orderNumber + 1, updatedAt: new Date() })
      .where(eq(stores.id, store.id));

    const cleanWhatsapp = normalizeBrWhatsapp(d.customerWhatsapp);

    await db.insert(orders).values({
      id: orderId,
      storeId: store.id,
      orderNumber,
      publicToken,
      status: 'pending',
      deliveryType: d.deliveryType,
      scheduledFor: d.scheduledFor || null,
      customerName: d.customerName,
      customerWhatsapp: cleanWhatsapp,
      customerDocument: onlyDigits(d.customerDocument) || null,
      customerEmail: d.customerEmail || null,
      addressStreet: d.deliveryType === 'delivery' ? d.addressStreet || null : null,
      addressNumber: d.deliveryType === 'delivery' ? d.addressNumber || null : null,
      addressComplement:
        d.deliveryType === 'delivery' ? d.addressComplement || null : null,
      addressNeighborhood: d.deliveryType === 'delivery' ? neighborhoodLabel : null,
      addressReference:
        d.deliveryType === 'delivery' ? d.addressReference || null : null,
      paymentMethod: d.paymentMethod,
      paymentDetail: d.paymentDetail || null,
      changeForCents: d.paymentMethod === 'cash' ? d.changeForCents || null : null,
      itemsJson: JSON.stringify(itemSnapshots),
      notes: d.notes || null,
      couponCode: appliedCoupon,
      subtotalCents,
      discountCents,
      deliveryFeeCents,
      totalCents,
    });

    // Salva/atualiza automaticamente o cadastro do cliente pelo celular para autopreenchimento futuro
    if (cleanWhatsapp.length >= 12) {
      const now = new Date();
      const docClean = onlyDigits(d.customerDocument) || null;
      const isDelivery = d.deliveryType === 'delivery';
      await db
        .insert(customers)
        .values({
          phone: cleanWhatsapp,
          name: d.customerName,
          document: docClean,
          email: d.customerEmail || null,
          addressStreet: isDelivery ? d.addressStreet || null : null,
          addressNumber: isDelivery ? d.addressNumber || null : null,
          addressComplement: isDelivery ? d.addressComplement || null : null,
          addressNeighborhood: isDelivery ? neighborhoodLabel : null,
          addressReference: isDelivery ? d.addressReference || null : null,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: customers.phone,
          set: {
            name: d.customerName,
            ...(docClean ? { document: docClean } : {}),
            ...(d.customerEmail ? { email: d.customerEmail } : {}),
            ...(isDelivery
              ? {
                  addressStreet: d.addressStreet || null,
                  addressNumber: d.addressNumber || null,
                  addressComplement: d.addressComplement || null,
                  addressNeighborhood: neighborhoodLabel,
                  addressReference: d.addressReference || null,
                }
              : {}),
            updatedAt: now,
          },
        });
    }

    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, '') ||
      req.headers.get('origin')?.replace(/\/$/, '') ||
      'http://localhost:3020';
    const trackingUrl = `${baseUrl}/pedido/${publicToken}`;

    const message = buildNewOrderWhatsappMessage({
      storeName: store.name,
      orderNumber,
      deliveryType: d.deliveryType,
      scheduledFor: d.scheduledFor,
      customerName: d.customerName,
      customerWhatsapp: d.customerWhatsapp,
      customerDocument: d.customerDocument,
      addressStreet: d.addressStreet,
      addressNumber: d.addressNumber,
      addressComplement: d.addressComplement,
      addressNeighborhood: neighborhoodLabel,
      addressReference: d.addressReference,
      paymentMethod: d.paymentMethod,
      paymentDetail: d.paymentDetail,
      changeForCents: d.changeForCents,
      items: itemSnapshots,
      notes: d.notes,
      couponCode: appliedCoupon,
      subtotalCents,
      discountCents,
      deliveryFeeCents,
      totalCents,
      trackingUrl,
    });

    const whatsappUrl = buildWhatsappUrl(store.whatsapp, message);

    return NextResponse.json({
      ok: true,
      order: {
        id: orderId,
        orderNumber,
        publicToken,
        status: 'pending',
        totalCents,
        storeSlug: store.slug,
        storeName: store.name,
        trackingUrl: `/pedido/${publicToken}`,
        createdAt: new Date().toISOString(),
      },
      whatsappUrl,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao enviar pedido.' },
      { status: 500 }
    );
  }
}
