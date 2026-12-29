import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import {
  plans,
  users,
  stores,
  deliveryZones,
  categories,
  products,
  optionGroups,
  optionItems,
  coupons,
  subscriptions,
} from './schema';
import type { AppDatabase } from './index';
import { DEFAULT_HOURS_JSON, DEFAULT_PAYMENT_METHODS_JSON } from '@/lib/store-hours';

function hashDemoPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export const SEED_PLANS = [
  {
    id: 'mensal',
    name: 'Plano Completo',
    tagline: 'Tudo incluído para vender pelo celular e computador, sem comissão por pedido.',
    priceCents: 4990,
    recommended: true,
    active: true,
    sortOrder: 1,
    featuresJson: JSON.stringify([
      'Pedidos ilimitados — 0% de comissão',
      'Link exclusivo da sua loja (sem concorrentes)',
      'Presença gratuita no marketplace Hiper Fome',
      'App instalável no celular (PWA Android e iPhone)',
      'Adicionais, combos, cupons e taxas por bairro',
      'Envio rápido no WhatsApp na compra e mudança de status',
      'Painel de pedidos em tempo real com impressão de comanda',
    ]),
  },
  {
    id: 'teste_1_real',
    name: 'Teste MP (R$ 1)',
    tagline: 'Plano exclusivo de validação real do Mercado Pago.',
    priceCents: 100,
    recommended: false,
    active: false,
    sortOrder: 99,
    featuresJson: JSON.stringify([
      'Visível somente para a conta administradora de teste',
      'Valor real de R$ 1,00 para validar Pix, Cartão e Webhook',
      'Ativa a assinatura por 30 dias após aprovação',
    ]),
  },
];

export async function runSeed(db: AppDatabase) {
  for (const plan of SEED_PLANS) {
    await db
      .insert(plans)
      .values(plan)
      .onConflictDoUpdate({
        target: plans.id,
        set: {
          name: plan.name,
          tagline: plan.tagline,
          priceCents: plan.priceCents,
          featuresJson: plan.featuresJson,
          recommended: plan.recommended,
          active: plan.active,
          sortOrder: plan.sortOrder,
        },
      });
  }

  const demoEmail = 'marcelo.antonio.severo@gmail.com';
  const [existingUser] = await db
    .select()
    .from(users)
    .where(eq(users.email, demoEmail))
    .limit(1);

  const now = new Date();
  let demoUserId = existingUser?.id;

  if (!demoUserId) {
    demoUserId = 'usr_demo_marcelo';
    await db
      .insert(users)
      .values({
        id: demoUserId,
        name: 'Marcelo Severo',
        email: demoEmail,
        passwordHash: hashDemoPassword('HiperFome@2026'),
        emailVerifiedAt: now,
        isSuperAdmin: true,
      })
      .onConflictDoNothing({ target: users.email });
  }

  const [existingStore] = await db
    .select()
    .from(stores)
    .where(eq(stores.slug, 'hiper-burguer'))
    .limit(1);

  if (existingStore) {
    await seedDemoPizza(db, existingStore.id);
    return;
  }

  const storeId = 'str_demo_hiper_burguer';
  await db
    .insert(stores)
    .values({
      id: storeId,
      ownerId: demoUserId,
      slug: 'hiper-burguer',
      name: 'Hiper Burguer & Lanches',
      segment: 'Lanches e Hambúrgueres',
      description:
        'Hambúrgueres artesanais suculentos, combos completos, porções crocantes e bebidas geladas. Pra hora que a fome te ataca!',
      cnpjCpf: '',
      whatsapp: '5549998388190',
      phone: '49998388190',
      email: 'contato@fmssistemas.com.br',
      instagram: '@hiperfome',
      cep: '89801-000',
      street: 'Av. Getúlio Vargas',
      number: '1250',
      complement: 'Sala 2',
      neighborhood: 'Centro',
      city: 'Chapecó',
      state: 'SC',
      logoUrl: '/demo/logo-hiper-burguer.svg',
      bannerUrl: '/demo/banner-hiper-burguer.svg',
      primaryColor: '#D93829',
      isOpenOverride: 'open',
      deliveryTimeMin: 30,
      deliveryTimeMax: 50,
      pickupTimeMin: 20,
      minOrderCents: 1500,
      acceptsDelivery: true,
      acceptsPickup: true,
      acceptsScheduling: true,
      hoursJson: DEFAULT_HOURS_JSON,
      paymentMethodsJson: DEFAULT_PAYMENT_METHODS_JSON,
      pixKeyType: 'telefone',
      pixKey: '49998388190',
      pixHolder: 'Hiper Burguer & Lanches',
      publishedInMarketplace: true,
      nextOrderSeq: 101,
    })
    .onConflictDoNothing({ target: stores.slug });

  const oneYearLater = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
  await db
    .insert(subscriptions)
    .values({
      id: 'sub_demo_hiper_burguer',
      storeId,
      planId: 'mensal',
      status: 'active',
      provider: 'manual',
      currentPeriodStart: now,
      currentPeriodEnd: oneYearLater,
    })
    .onConflictDoNothing({ target: subscriptions.id });

  const zonesData = [
    { id: 'zn_demo_1', neighborhood: 'Centro', feeCents: 500, etaMin: 25, sortOrder: 1 },
    { id: 'zn_demo_2', neighborhood: 'Boa Vista', feeCents: 700, etaMin: 35, sortOrder: 2 },
    { id: 'zn_demo_3', neighborhood: 'São Cristóvão', feeCents: 800, etaMin: 40, sortOrder: 3 },
    { id: 'zn_demo_4', neighborhood: 'Efapi', feeCents: 1000, etaMin: 50, sortOrder: 4 },
  ];
  for (const z of zonesData) {
    await db
      .insert(deliveryZones)
      .values({ ...z, storeId, active: true })
      .onConflictDoNothing({ target: deliveryZones.id });
  }

  const catsData = [
    { id: 'cat_demo_lanches', name: 'Lanches Artesanais', description: 'Blend 160g grelhado na brasa', sortOrder: 1 },
    { id: 'cat_demo_combos', name: 'Combos', description: 'Lanche + Fritas + Refrigerante', sortOrder: 2 },
    { id: 'cat_demo_porcoes', name: 'Porções', description: 'Para dividir com a galera', sortOrder: 3 },
    { id: 'cat_demo_bebidas', name: 'Bebidas', description: 'Bem geladas', sortOrder: 4 },
  ];
  for (const c of catsData) {
    await db
      .insert(categories)
      .values({ ...c, storeId, active: true })
      .onConflictDoNothing({ target: categories.id });
  }

  const prodsData = [
    {
      id: 'prd_demo_1',
      categoryId: 'cat_demo_lanches',
      name: 'Hiper Bacon Artesanal',
      description: 'Pão brioche, hambúrguer 160g, cheddar cremoso, bacon crocante, alface, tomate e maionese da casa.',
      priceCents: 3490,
      promoPriceCents: 2990,
      imageUrl: '/demo/burger-bacon.svg',
      featured: true,
      badge: 'Mais vendido',
      sortOrder: 1,
      hasExtras: true,
    },
    {
      id: 'prd_demo_2',
      categoryId: 'cat_demo_lanches',
      name: 'Duplo Cheddar Melt',
      description: 'Dois blends de 150g, dobro de cheddar derretido, cebola caramelizada e pão australiano.',
      priceCents: 3990,
      promoPriceCents: null,
      imageUrl: '/demo/burger-cheddar.svg',
      featured: true,
      badge: 'Novo',
      sortOrder: 2,
      hasExtras: true,
    },
    {
      id: 'prd_demo_3',
      categoryId: 'cat_demo_lanches',
      name: 'Classic Salad Burguer',
      description: 'Pão com gergelim, hambúrguer 150g, queijo prato, alface americana, tomate e molho especial.',
      priceCents: 2590,
      promoPriceCents: null,
      imageUrl: '/demo/burger-classic.svg',
      featured: false,
      badge: null,
      sortOrder: 3,
      hasExtras: true,
    },
    {
      id: 'prd_demo_4',
      categoryId: 'cat_demo_combos',
      name: 'Combo Hiper Bacon + Fritas + Refri',
      description: 'Hiper Bacon Artesanal + batata frita média crocante + refrigerante lata 350ml.',
      priceCents: 5290,
      promoPriceCents: 4490,
      imageUrl: '/demo/combo-bacon.svg',
      featured: true,
      badge: 'Promoção',
      sortOrder: 1,
      hasExtras: true,
    },
    {
      id: 'prd_demo_5',
      categoryId: 'cat_demo_combos',
      name: 'Combo Casal (2 Lanches + Fritas G)',
      description: '2 Classic Salad Burguer + porção grande de batata frita com cheddar e bacon.',
      priceCents: 7490,
      promoPriceCents: 6490,
      imageUrl: '/demo/combo-casal.svg',
      featured: false,
      badge: 'Economia',
      sortOrder: 2,
      hasExtras: true,
    },
    {
      id: 'prd_demo_6',
      categoryId: 'cat_demo_porcoes',
      name: 'Batata Frita com Cheddar e Bacon',
      description: 'Porção generosa de 450g de batatas sequinhas cobertas com cheddar cremoso e cubos de bacon.',
      priceCents: 2990,
      promoPriceCents: null,
      imageUrl: '/demo/fritas.svg',
      featured: false,
      badge: null,
      sortOrder: 1,
      hasExtras: false,
    },
    {
      id: 'prd_demo_7',
      categoryId: 'cat_demo_bebidas',
      name: 'Refrigerante Lata 350ml',
      description: 'Coca-Cola, Guaraná Antarctica ou Fanta Laranja — bem gelado.',
      priceCents: 690,
      promoPriceCents: null,
      imageUrl: '/demo/refri.svg',
      featured: false,
      badge: null,
      sortOrder: 1,
      hasExtras: false,
    },
    {
      id: 'prd_demo_8',
      categoryId: 'cat_demo_bebidas',
      name: 'Suco Natural de Laranja 500ml',
      description: 'Espremido na hora, sem conservantes.',
      priceCents: 1190,
      promoPriceCents: null,
      imageUrl: '/demo/suco.svg',
      featured: false,
      badge: null,
      sortOrder: 2,
      hasExtras: false,
    },
  ];

  const extraItems = [
    { name: 'Bacon extra crocante', priceCents: 600 },
    { name: 'Hambúrguer extra 160g', priceCents: 900 },
    { name: 'Cheddar cremoso extra', priceCents: 500 },
    { name: 'Ovo na chapa', priceCents: 350 },
    { name: 'Maionese defumada (pote)', priceCents: 400 },
  ];

  for (const p of prodsData) {
    const { hasExtras, ...prodRow } = p;
    await db
      .insert(products)
      .values({ ...prodRow, storeId, available: true })
      .onConflictDoNothing({ target: products.id });

    if (hasExtras) {
      const groupId = `grp_demo_${p.id}`;
      await db
        .insert(optionGroups)
        .values({
          id: groupId,
          productId: p.id,
          storeId,
          name: 'Turbine seu Lanche',
          minSelect: 0,
          maxSelect: 5,
          required: false,
          sortOrder: 1,
        })
        .onConflictDoNothing({ target: optionGroups.id });

      for (let i = 0; i < extraItems.length; i++) {
        await db
          .insert(optionItems)
          .values({
            id: `opt_demo_${p.id}_${i + 1}`,
            groupId,
            storeId,
            name: extraItems[i].name,
            priceCents: extraItems[i].priceCents,
            available: true,
            sortOrder: i + 1,
          })
          .onConflictDoNothing({ target: optionItems.id });
      }
    }
  }

  await db
    .insert(coupons)
    .values({
      id: 'cpn_demo_hiper10',
      storeId,
      code: 'HIPER10',
      discountType: 'percent',
      discountValue: 10,
      minOrderCents: 2000,
      maxUses: 100,
      usedCount: 0,
      active: true,
    })
    .onConflictDoNothing({ target: coupons.id });

  await seedDemoPizza(db, storeId);
}

async function seedDemoPizza(db: AppDatabase, storeId: string) {
  await db
    .insert(categories)
    .values({
      id: 'cat_demo_pizzas',
      storeId,
      name: 'Pizzas',
      description: 'Massa artesanal assada na pedra • Monte sua pizza',
      sortOrder: 0,
      active: true,
    })
    .onConflictDoNothing({ target: categories.id });

  await db
    .insert(products)
    .values({
      id: 'prd_demo_pizza_1',
      storeId,
      categoryId: 'cat_demo_pizzas',
      name: 'Pizza Grande Artesanal (8 fatias)',
      description:
        'Escolha a borda, até 2 sabores deliciosos e turbine com adicionais extras.',
      priceCents: 5990,
      promoPriceCents: 5490,
      imageUrl: '/demo/pizza.svg',
      featured: true,
      badge: 'Destaque',
      available: true,
      sortOrder: 1,
    })
    .onConflictDoNothing({ target: products.id });

  const groups = [
    {
      id: 'grp_demo_pizza_borda',
      name: 'Escolha a Borda',
      minSelect: 1,
      maxSelect: 1,
      required: true,
      sortOrder: 1,
      items: [
        { id: 'opt_demo_pb_1', name: 'Sem borda recheada', priceCents: 0 },
        { id: 'opt_demo_pb_2', name: 'Borda de Catupiry', priceCents: 800 },
        { id: 'opt_demo_pb_3', name: 'Borda de Cheddar', priceCents: 800 },
        { id: 'opt_demo_pb_4', name: 'Borda de Chocolate', priceCents: 1000 },
      ],
    },
    {
      id: 'grp_demo_pizza_sabores',
      name: 'Sabores (até 2 sabores)',
      minSelect: 1,
      maxSelect: 2,
      required: true,
      sortOrder: 2,
      items: [
        { id: 'opt_demo_ps_1', name: 'Calabresa Acebolada', priceCents: 0 },
        { id: 'opt_demo_ps_2', name: 'Mussarela Especial', priceCents: 0 },
        { id: 'opt_demo_ps_3', name: 'Frango com Catupiry', priceCents: 0 },
        { id: 'opt_demo_ps_4', name: 'Portuguesa', priceCents: 0 },
        { id: 'opt_demo_ps_5', name: 'Quatro Queijos', priceCents: 400 },
        { id: 'opt_demo_ps_6', name: 'Filé com Cheddar', priceCents: 700 },
      ],
    },
    {
      id: 'grp_demo_pizza_extras',
      name: 'Adicionais Extras',
      minSelect: 0,
      maxSelect: 5,
      required: false,
      sortOrder: 3,
      items: [
        { id: 'opt_demo_pe_1', name: 'Bacon crocante', priceCents: 600 },
        { id: 'opt_demo_pe_2', name: 'Azeitona preta', priceCents: 300 },
        { id: 'opt_demo_pe_3', name: 'Milho verde', priceCents: 300 },
        { id: 'opt_demo_pe_4', name: 'Cebola roxa', priceCents: 250 },
        { id: 'opt_demo_pe_5', name: 'Orégano extra', priceCents: 0 },
      ],
    },
  ];

  for (const grp of groups) {
    await db
      .insert(optionGroups)
      .values({
        id: grp.id,
        productId: 'prd_demo_pizza_1',
        storeId,
        name: grp.name,
        minSelect: grp.minSelect,
        maxSelect: grp.maxSelect,
        required: grp.required,
        sortOrder: grp.sortOrder,
      })
      .onConflictDoNothing({ target: optionGroups.id });

    for (let i = 0; i < grp.items.length; i++) {
      const it = grp.items[i];
      await db
        .insert(optionItems)
        .values({
          id: it.id,
          groupId: grp.id,
          storeId,
          name: it.name,
          priceCents: it.priceCents,
          available: true,
          sortOrder: i + 1,
        })
        .onConflictDoNothing({ target: optionItems.id });
    }
  }
}
