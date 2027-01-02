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
    await seedMondaiDemoStores(db);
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
  await seedMondaiDemoStores(db);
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

async function seedMondaiDemoStores(db: AppDatabase) {
  const now = new Date();
  const oneYearLater = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
  const demoPassHash = hashDemoPassword('HiperFome@2026');

  const mondaiNeighborhoods = [
    { suffix: 'centro', name: 'Centro', feeCents: 500, etaMin: 25, sortOrder: 1 },
    { suffix: 'bela_vista', name: 'Bela Vista', feeCents: 600, etaMin: 30, sortOrder: 2 },
    { suffix: 'antas', name: 'Antas', feeCents: 700, etaMin: 35, sortOrder: 3 },
    { suffix: 'floresta', name: 'Floresta', feeCents: 700, etaMin: 35, sortOrder: 4 },
    { suffix: 'capivara', name: 'Capivara', feeCents: 900, etaMin: 40, sortOrder: 5 },
  ];

  interface MondaiStoreSeed {
    ownerId: string;
    ownerName: string;
    ownerEmail: string;
    id: string;
    slug: string;
    name: string;
    segment: string;
    description: string;
    whatsapp: string;
    phone: string;
    street: string;
    number: string;
    logoUrl: string;
    bannerUrl: string;
    primaryColor: string;
    deliveryTimeMin: number;
    deliveryTimeMax: number;
    pickupTimeMin: number;
    minOrderCents: number;
    hoursJson: string;
    categories: Array<{
      id: string;
      name: string;
      description: string;
      sortOrder: number;
    }>;
    products: Array<{
      id: string;
      categoryId: string;
      name: string;
      description: string;
      priceCents: number;
      promoPriceCents: number | null;
      imageUrl: string;
      featured: boolean;
      badge: string | null;
      sortOrder: number;
    }>;
    optionGroup?: {
      id: string;
      productIds: string[];
      name: string;
      minSelect: number;
      maxSelect: number;
      required: boolean;
      items: Array<{ name: string; priceCents: number }>;
    };
  }

  const storesSeed: MondaiStoreSeed[] = [
    {
      ownerId: 'usr_demo_mondai_1',
      ownerName: 'Forno da Serra (Demo)',
      ownerEmail: 'fornodaserra.demo@hiperfome.local',
      id: 'str_demo_forno_serra',
      slug: 'forno-da-serra-mondai',
      name: 'Pizzaria Forno da Serra',
      segment: 'Pizzas',
      description:
        'Pizzas artesanais assadas na pedra com massa leve de fermentação natural e ingredientes selecionados em Mondaí.',
      whatsapp: '5549988595465',
      phone: '49988595465',
      street: 'Av. Laju',
      number: '420',
      logoUrl: '/demo/mondai/logo-forno-serra.jpg',
      bannerUrl: '/demo/mondai/banner-forno-serra.jpg',
      primaryColor: '#B92B1E',
      deliveryTimeMin: 35,
      deliveryTimeMax: 55,
      pickupTimeMin: 25,
      minOrderCents: 2000,
      hoursJson: JSON.stringify([
        { day: 0, label: 'Domingo', open: true, start: '18:00', end: '23:30' },
        { day: 1, label: 'Segunda', open: false, start: '18:00', end: '23:30' },
        { day: 2, label: 'Terça', open: true, start: '18:00', end: '23:30' },
        { day: 3, label: 'Quarta', open: true, start: '18:00', end: '23:30' },
        { day: 4, label: 'Quinta', open: true, start: '18:00', end: '23:30' },
        { day: 5, label: 'Sexta', open: true, start: '18:00', end: '00:00' },
        { day: 6, label: 'Sábado', open: true, start: '18:00', end: '00:00' },
      ]),
      categories: [
        { id: 'cat_mnd_fs_pizzas', name: 'Pizzas Artesanais', description: 'Assadas na pedra com borda dourada', sortOrder: 1 },
        { id: 'cat_mnd_fs_bebidas', name: 'Bebidas', description: 'Geladas para acompanhar', sortOrder: 2 },
      ],
      products: [
        {
          id: 'prd_mnd_fs_1',
          categoryId: 'cat_mnd_fs_pizzas',
          name: 'Pizza Grande Calabresa',
          description: 'Molho de tomate artesanal, mussarela, calabresa fatiada, cebola e orégano (8 fatias).',
          priceCents: 5490,
          promoPriceCents: null,
          imageUrl: '/demo/mondai/prod-pizza-calabresa.jpg',
          featured: true,
          badge: 'Mais pedida',
          sortOrder: 1,
        },
        {
          id: 'prd_mnd_fs_2',
          categoryId: 'cat_mnd_fs_pizzas',
          name: 'Pizza Grande Frango c/ Catupiry',
          description: 'Frango desfiado temperado, catupiry cremoso, mussarela e milho verde (8 fatias).',
          priceCents: 5890,
          promoPriceCents: null,
          imageUrl: '/demo/mondai/prod-pizza-forno.jpg',
          featured: true,
          badge: 'Destaque',
          sortOrder: 2,
        },
        {
          id: 'prd_mnd_fs_3',
          categoryId: 'cat_mnd_fs_pizzas',
          name: 'Pizza Média Quatro Queijos',
          description: 'Mussarela, provolone, parmesão e catupiry cremoso (6 fatias).',
          priceCents: 4690,
          promoPriceCents: null,
          imageUrl: '/demo/mondai/prod-pizza-calabresa.jpg',
          featured: false,
          badge: null,
          sortOrder: 3,
        },
        {
          id: 'prd_mnd_fs_4',
          categoryId: 'cat_mnd_fs_bebidas',
          name: 'Coca-Cola 2L',
          description: 'Refrigerante garrafa 2 litros bem gelado.',
          priceCents: 1390,
          promoPriceCents: null,
          imageUrl: '/demo/refri.svg',
          featured: false,
          badge: null,
          sortOrder: 1,
        },
      ],
      optionGroup: {
        id: 'grp_mnd_fs_borda',
        productIds: ['prd_mnd_fs_1', 'prd_mnd_fs_2', 'prd_mnd_fs_3'],
        name: 'Borda Recheada (opcional)',
        minSelect: 0,
        maxSelect: 1,
        required: false,
        items: [
          { name: 'Borda de Catupiry', priceCents: 800 },
          { name: 'Borda de Cheddar', priceCents: 800 },
          { name: 'Borda de Chocolate', priceCents: 1000 },
        ],
      },
    },
    {
      ownerId: 'usr_demo_mondai_2',
      ownerName: 'Brava Burger (Demo)',
      ownerEmail: 'bravaburger.demo@hiperfome.local',
      id: 'str_demo_brava_burger',
      slug: 'brava-burger-mondai',
      name: 'Brava Burger Mondaí',
      segment: 'Lanches e Hambúrgueres',
      description:
        'Hambúrgueres artesanais feitos na brasa com pão brioche selado, queijos derretidos e porções crocantes.',
      whatsapp: '5549988632040',
      phone: '49988632040',
      street: 'Rua Porto Feliz',
      number: '185',
      logoUrl: '/demo/mondai/logo-brava-burger.jpg',
      bannerUrl: '/demo/mondai/banner-brava-burger.jpg',
      primaryColor: '#D93829',
      deliveryTimeMin: 30,
      deliveryTimeMax: 45,
      pickupTimeMin: 20,
      minOrderCents: 1800,
      hoursJson: JSON.stringify([
        { day: 0, label: 'Domingo', open: true, start: '18:30', end: '23:30' },
        { day: 1, label: 'Segunda', open: false, start: '18:30', end: '23:30' },
        { day: 2, label: 'Terça', open: false, start: '18:30', end: '23:30' },
        { day: 3, label: 'Quarta', open: true, start: '18:30', end: '23:30' },
        { day: 4, label: 'Quinta', open: true, start: '18:30', end: '23:30' },
        { day: 5, label: 'Sexta', open: true, start: '18:30', end: '00:30' },
        { day: 6, label: 'Sábado', open: true, start: '18:30', end: '00:30' },
      ]),
      categories: [
        { id: 'cat_mnd_bb_lanches', name: 'Hambúrgueres', description: 'Grelhados na brasa no pão brioche', sortOrder: 1 },
        { id: 'cat_mnd_bb_porcoes', name: 'Porções', description: 'Acompanhamentos sequinhos', sortOrder: 2 },
      ],
      products: [
        {
          id: 'prd_mnd_bb_1',
          categoryId: 'cat_mnd_bb_lanches',
          name: 'Brava Bacon Cheddar',
          description: 'Blend 160g na brasa, cheddar cremoso, bacon crocante e maionese da casa no pão brioche.',
          priceCents: 3290,
          promoPriceCents: null,
          imageUrl: '/demo/mondai/prod-burger-artesanal.jpg',
          featured: true,
          badge: 'Mais vendido',
          sortOrder: 1,
        },
        {
          id: 'prd_mnd_bb_2',
          categoryId: 'cat_mnd_bb_lanches',
          name: 'X-Salada Artesanal',
          description: 'Hambúrguer 150g, queijo prato, alface americana, tomate e molho especial.',
          priceCents: 2490,
          promoPriceCents: null,
          imageUrl: '/demo/mondai/prod-burger-artesanal.jpg',
          featured: false,
          badge: null,
          sortOrder: 2,
        },
        {
          id: 'prd_mnd_bb_3',
          categoryId: 'cat_mnd_bb_lanches',
          name: 'X-Frango Crocante',
          description: 'Sobrecoxa empanada crocante, queijo mussarela, alface, tomate e maionese de ervas.',
          priceCents: 2690,
          promoPriceCents: null,
          imageUrl: '/demo/mondai/prod-burger-artesanal.jpg',
          featured: false,
          badge: null,
          sortOrder: 3,
        },
        {
          id: 'prd_mnd_bb_4',
          categoryId: 'cat_mnd_bb_porcoes',
          name: 'Batata Frita Crocante 350g',
          description: 'Porção dourada e sequinha acompanhada de maionese artesanal de ervas.',
          priceCents: 1990,
          promoPriceCents: null,
          imageUrl: '/demo/mondai/prod-fritas.jpg',
          featured: true,
          badge: 'Novo',
          sortOrder: 1,
        },
      ],
      optionGroup: {
        id: 'grp_mnd_bb_extras',
        productIds: ['prd_mnd_bb_1', 'prd_mnd_bb_2', 'prd_mnd_bb_3'],
        name: 'Adicionais (opcional)',
        minSelect: 0,
        maxSelect: 5,
        required: false,
        items: [
          { name: 'Bacon crocante', priceCents: 600 },
          { name: 'Cheddar cremoso extra', priceCents: 500 },
          { name: 'Hambúrguer extra 160g', priceCents: 900 },
          { name: 'Maionese de ervas (pote)', priceCents: 400 },
        ],
      },
    },
    {
      ownerId: 'usr_demo_mondai_3',
      ownerName: 'Açaí da Praça (Demo)',
      ownerEmail: 'acaidapraca.demo@hiperfome.local',
      id: 'str_demo_acai_praca',
      slug: 'acai-da-praca-mondai',
      name: 'Açaí da Praça Mondaí',
      segment: 'Açaí e Sorvetes',
      description:
        'Açaí cremoso montado na hora com frutas frescas, complementos deliciosos e milkshakes gelados.',
      whatsapp: '5549988595465',
      phone: '49988595465',
      street: 'Rua da Indústria',
      number: '92',
      logoUrl: '/demo/mondai/logo-acai-praca.jpg',
      bannerUrl: '/demo/mondai/banner-acai-praca.jpg',
      primaryColor: '#6D28D9',
      deliveryTimeMin: 20,
      deliveryTimeMax: 35,
      pickupTimeMin: 15,
      minOrderCents: 1500,
      hoursJson: JSON.stringify([
        { day: 0, label: 'Domingo', open: true, start: '14:00', end: '23:00' },
        { day: 1, label: 'Segunda', open: true, start: '13:30', end: '22:30' },
        { day: 2, label: 'Terça', open: true, start: '13:30', end: '22:30' },
        { day: 3, label: 'Quarta', open: true, start: '13:30', end: '22:30' },
        { day: 4, label: 'Quinta', open: true, start: '13:30', end: '22:30' },
        { day: 5, label: 'Sexta', open: true, start: '13:30', end: '22:30' },
        { day: 6, label: 'Sábado', open: true, start: '14:00', end: '23:00' },
      ]),
      categories: [
        { id: 'cat_mnd_ap_acai', name: 'Açaí no Copo', description: 'Monte com seus complementos favoritos', sortOrder: 1 },
        { id: 'cat_mnd_ap_shakes', name: 'Tigelas de Açaí', description: 'Servidas na tigela com frutas frescas', sortOrder: 2 },
      ],
      products: [
        {
          id: 'prd_mnd_ap_1',
          categoryId: 'cat_mnd_ap_acai',
          name: 'Açaí 300ml Tradicional',
          description: 'Açaí cremoso no copo 300ml com leite condensado, granola e banana.',
          priceCents: 1690,
          promoPriceCents: null,
          imageUrl: '/demo/mondai/prod-acai-copo.jpg',
          featured: false,
          badge: null,
          sortOrder: 1,
        },
        {
          id: 'prd_mnd_ap_2',
          categoryId: 'cat_mnd_ap_acai',
          name: 'Açaí 500ml Completo',
          description: 'Copo 500ml bem caprichado com morangos frescos, banana, leite em pó e granola.',
          priceCents: 2490,
          promoPriceCents: null,
          imageUrl: '/demo/mondai/prod-acai-copo.jpg',
          featured: true,
          badge: 'Favorito',
          sortOrder: 2,
        },
        {
          id: 'prd_mnd_ap_3',
          categoryId: 'cat_mnd_ap_acai',
          name: 'Açaí 700ml Turbo',
          description: 'Para matar a vontade: 700ml de açaí cremoso com camadas extras de acompanhamentos.',
          priceCents: 3190,
          promoPriceCents: null,
          imageUrl: '/demo/mondai/prod-acai-copo.jpg',
          featured: false,
          badge: 'Grande',
          sortOrder: 3,
        },
        {
          id: 'prd_mnd_ap_4',
          categoryId: 'cat_mnd_ap_shakes',
          name: 'Tigela de Açaí c/ Morango e Granola 400ml',
          description: 'Tigela cremosa de açaí com morangos frescos, banana, granola crocante e leite condensado.',
          priceCents: 1890,
          promoPriceCents: null,
          imageUrl: '/demo/mondai/prod-acai-tigela.jpg',
          featured: true,
          badge: 'Novo',
          sortOrder: 1,
        },
      ],
      optionGroup: {
        id: 'grp_mnd_ap_comp',
        productIds: ['prd_mnd_ap_1', 'prd_mnd_ap_2', 'prd_mnd_ap_3'],
        name: 'Complementos',
        minSelect: 0,
        maxSelect: 6,
        required: false,
        items: [
          { name: 'Leite em pó', priceCents: 0 },
          { name: 'Granola', priceCents: 0 },
          { name: 'Banana', priceCents: 0 },
          { name: 'Morango', priceCents: 300 },
          { name: 'Leite condensado', priceCents: 0 },
          { name: 'Nutella', priceCents: 500 },
        ],
      },
    },
    {
      ownerId: 'usr_demo_mondai_4',
      ownerName: 'Sabor Caseiro (Demo)',
      ownerEmail: 'saborcaseiro.demo@hiperfome.local',
      id: 'str_demo_sabor_caseiro',
      slug: 'sabor-caseiro-mondai',
      name: 'Sabor Caseiro Marmitaria',
      segment: 'Marmitas e Comida Caseira',
      description:
        'Comida caseira fresquinha feita todo dia com tempero de casa, entregue quentinha no seu almoço em Mondaí.',
      whatsapp: '5549988632040',
      phone: '49988632040',
      street: 'Av. Engenheiro Annes',
      number: '310',
      logoUrl: '/demo/mondai/logo-sabor-caseiro.jpg',
      bannerUrl: '/demo/mondai/banner-sabor-caseiro.jpg',
      primaryColor: '#4D7C0F',
      deliveryTimeMin: 25,
      deliveryTimeMax: 45,
      pickupTimeMin: 15,
      minOrderCents: 1800,
      hoursJson: JSON.stringify([
        { day: 0, label: 'Domingo', open: false, start: '10:30', end: '14:00' },
        { day: 1, label: 'Segunda', open: true, start: '10:30', end: '14:00' },
        { day: 2, label: 'Terça', open: true, start: '10:30', end: '14:00' },
        { day: 3, label: 'Quarta', open: true, start: '10:30', end: '14:00' },
        { day: 4, label: 'Quinta', open: true, start: '10:30', end: '14:00' },
        { day: 5, label: 'Sexta', open: true, start: '10:30', end: '14:00' },
        { day: 6, label: 'Sábado', open: true, start: '10:30', end: '14:00' },
      ]),
      categories: [
        { id: 'cat_mnd_sc_marmitas', name: 'Marmitas do Dia', description: 'Feitas na hora para seu almoço', sortOrder: 1 },
        { id: 'cat_mnd_sc_bebidas', name: 'Bebidas', description: 'Sucos e bebidas naturais', sortOrder: 2 },
      ],
      products: [
        {
          id: 'prd_mnd_sc_1',
          categoryId: 'cat_mnd_sc_marmitas',
          name: 'Marmita Tradicional P',
          description: 'Arroz branco, feijão carioca, carne do dia, acompanhamento e salada fresca.',
          priceCents: 2000,
          promoPriceCents: null,
          imageUrl: '/demo/mondai/prod-marmita-bife.jpg',
          featured: false,
          badge: null,
          sortOrder: 1,
        },
        {
          id: 'prd_mnd_sc_2',
          categoryId: 'cat_mnd_sc_marmitas',
          name: 'Marmita Executiva M c/ Bife Acebolado',
          description: 'Arroz soltinho, feijão temperado, bife acebolado suculento, batata frita e salada.',
          priceCents: 2500,
          promoPriceCents: null,
          imageUrl: '/demo/mondai/prod-marmita-bife.jpg',
          featured: true,
          badge: 'Mais pedida',
          sortOrder: 2,
        },
        {
          id: 'prd_mnd_sc_3',
          categoryId: 'cat_mnd_sc_marmitas',
          name: 'Marmita G Completa da Casa',
          description: 'Porção grande de comida caseira completa com arroz soltinho, feijão temperado, carne acebolada, acompanhamento e salada fresca.',
          priceCents: 2800,
          promoPriceCents: null,
          imageUrl: '/demo/mondai/prod-marmita-caseira.jpg',
          featured: true,
          badge: 'Caprichada',
          sortOrder: 3,
        },
        {
          id: 'prd_mnd_sc_4',
          categoryId: 'cat_mnd_sc_bebidas',
          name: 'Suco Natural 500ml',
          description: 'Suco natural da fruta gelado feito na hora.',
          priceCents: 900,
          promoPriceCents: null,
          imageUrl: '/demo/suco.svg',
          featured: false,
          badge: null,
          sortOrder: 1,
        },
      ],
    },
  ];

  for (const s of storesSeed) {
    await db
      .insert(users)
      .values({
        id: s.ownerId,
        name: s.ownerName,
        email: s.ownerEmail,
        passwordHash: demoPassHash,
        emailVerifiedAt: now,
        isSuperAdmin: false,
      })
      .onConflictDoNothing({ target: users.email });

    await db
      .insert(stores)
      .values({
        id: s.id,
        ownerId: s.ownerId,
        slug: s.slug,
        name: s.name,
        segment: s.segment,
        description: s.description,
        cnpjCpf: '',
        whatsapp: s.whatsapp,
        phone: s.phone,
        email: 'contato@fmssistemas.com.br',
        instagram: '@hiperfome',
        cep: '89893-000',
        street: s.street,
        number: s.number,
        complement: null,
        neighborhood: 'Centro',
        city: 'Mondaí',
        state: 'SC',
        logoUrl: s.logoUrl,
        bannerUrl: s.bannerUrl,
        primaryColor: s.primaryColor,
        isOpenOverride: 'auto',
        deliveryTimeMin: s.deliveryTimeMin,
        deliveryTimeMax: s.deliveryTimeMax,
        pickupTimeMin: s.pickupTimeMin,
        minOrderCents: s.minOrderCents,
        acceptsDelivery: true,
        acceptsPickup: true,
        acceptsScheduling: true,
        hoursJson: s.hoursJson,
        paymentMethodsJson: DEFAULT_PAYMENT_METHODS_JSON,
        pixKeyType: 'telefone',
        pixKey: s.phone,
        pixHolder: s.name,
        publishedInMarketplace: true,
        nextOrderSeq: 1,
      })
      .onConflictDoNothing({ target: stores.slug });

    const [insertedStore] = await db
      .select({ id: stores.id })
      .from(stores)
      .where(eq(stores.slug, s.slug))
      .limit(1);
    const activeStoreId = insertedStore?.id ?? s.id;

    await db
      .insert(subscriptions)
      .values({
        id: `sub_${s.id}`,
        storeId: activeStoreId,
        planId: 'mensal',
        status: 'active',
        provider: 'manual',
        currentPeriodStart: now,
        currentPeriodEnd: oneYearLater,
      })
      .onConflictDoNothing({ target: subscriptions.id });

    for (const z of mondaiNeighborhoods) {
      await db
        .insert(deliveryZones)
        .values({
          id: `zn_${s.id}_${z.suffix}`,
          storeId: activeStoreId,
          neighborhood: z.name,
          feeCents: z.feeCents,
          etaMin: z.etaMin,
          active: true,
          sortOrder: z.sortOrder,
        })
        .onConflictDoNothing({ target: deliveryZones.id });
    }

    for (const c of s.categories) {
      await db
        .insert(categories)
        .values({ ...c, storeId: activeStoreId, active: true })
        .onConflictDoNothing({ target: categories.id });
    }

    for (const p of s.products) {
      await db
        .insert(products)
        .values({ ...p, storeId: activeStoreId, available: true })
        .onConflictDoNothing({ target: products.id });
    }

    if (s.optionGroup) {
      for (const productId of s.optionGroup.productIds) {
        const groupId = `${s.optionGroup.id}_${productId}`;
        await db
          .insert(optionGroups)
          .values({
            id: groupId,
            productId,
            storeId: activeStoreId,
            name: s.optionGroup.name,
            minSelect: s.optionGroup.minSelect,
            maxSelect: s.optionGroup.maxSelect,
            required: s.optionGroup.required,
            sortOrder: 1,
          })
          .onConflictDoNothing({ target: optionGroups.id });

        for (let i = 0; i < s.optionGroup.items.length; i++) {
          const it = s.optionGroup.items[i];
          await db
            .insert(optionItems)
            .values({
              id: `opt_${groupId}_${i + 1}`,
              groupId,
              storeId: activeStoreId,
              name: it.name,
              priceCents: it.priceCents,
              available: true,
              sortOrder: i + 1,
            })
            .onConflictDoNothing({ target: optionItems.id });
        }
      }
    }
  }
}
