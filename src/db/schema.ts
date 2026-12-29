import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  doublePrecision,
  index,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
  isSuperAdmin: boolean('is_super_admin').default(false).notNull(),
  blockedAt: timestamp('blocked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const authTokens = pgTable(
  'auth_tokens',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(), // 'email_verify' | 'password_reset'
    tokenHash: text('token_hash').notNull(),
    code: text('code'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('auth_tokens_user_idx').on(table.userId)]
);

export const plans = pgTable('plans', {
  id: text('id').primaryKey(), // 'mensal' | 'teste_1_real'
  name: text('name').notNull(),
  tagline: text('tagline').notNull(),
  priceCents: integer('price_cents').notNull(),
  featuresJson: text('features_json').notNull(),
  recommended: boolean('recommended').default(false).notNull(),
  active: boolean('active').default(true).notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
});

export const stores = pgTable(
  'stores',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    segment: text('segment').notNull().default('Lanches e Hambúrgueres'),
    description: text('description'),
    cnpjCpf: text('cnpj_cpf'),
    whatsapp: text('whatsapp').notNull(),
    phone: text('phone'),
    email: text('email'),
    instagram: text('instagram'),
    cep: text('cep'),
    street: text('street'),
    number: text('number'),
    complement: text('complement'),
    neighborhood: text('neighborhood'),
    city: text('city'),
    state: text('state'),
    logoUrl: text('logo_url'),
    bannerUrl: text('banner_url'),
    primaryColor: text('primary_color').notNull().default('#D93829'),
    isOpenOverride: text('is_open_override').notNull().default('auto'), // 'auto' | 'open' | 'closed'
    deliveryTimeMin: integer('delivery_time_min').notNull().default(30),
    deliveryTimeMax: integer('delivery_time_max').notNull().default(50),
    pickupTimeMin: integer('pickup_time_min').notNull().default(20),
    minOrderCents: integer('min_order_cents').notNull().default(0),
    acceptsDelivery: boolean('accepts_delivery').notNull().default(true),
    acceptsPickup: boolean('accepts_pickup').notNull().default(true),
    acceptsScheduling: boolean('accepts_scheduling').notNull().default(false),
    hoursJson: text('hours_json').notNull(),
    paymentMethodsJson: text('payment_methods_json').notNull(),
    pixKeyType: text('pix_key_type'),
    pixKey: text('pix_key'),
    pixHolder: text('pix_holder'),
    publishedInMarketplace: boolean('published_in_marketplace').notNull().default(true),
    statusNotifyMode: text('status_notify_mode').notNull().default('merchant_manual'), // 'merchant_manual' | 'hiperfome_auto'
    blockedAt: timestamp('blocked_at', { withTimezone: true }),
    nextOrderSeq: integer('next_order_seq').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('stores_owner_idx').on(table.ownerId),
    index('stores_slug_idx').on(table.slug),
  ]
);

export const deliveryZones = pgTable(
  'delivery_zones',
  {
    id: text('id').primaryKey(),
    storeId: text('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    neighborhood: text('neighborhood').notNull(),
    feeCents: integer('fee_cents').notNull().default(0),
    etaMin: integer('eta_min'),
    active: boolean('active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (table) => [index('delivery_zones_store_idx').on(table.storeId)]
);

export const categories = pgTable(
  'categories',
  {
    id: text('id').primaryKey(),
    storeId: text('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    sortOrder: integer('sort_order').notNull().default(0),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('categories_store_idx').on(table.storeId)]
);

export const products = pgTable(
  'products',
  {
    id: text('id').primaryKey(),
    storeId: text('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    priceCents: integer('price_cents').notNull(),
    promoPriceCents: integer('promo_price_cents'),
    imageUrl: text('image_url'),
    featured: boolean('featured').notNull().default(false),
    badge: text('badge'),
    available: boolean('available').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('products_store_idx').on(table.storeId),
    index('products_cat_idx').on(table.categoryId),
  ]
);

export const optionGroups = pgTable(
  'option_groups',
  {
    id: text('id').primaryKey(),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    storeId: text('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    minSelect: integer('min_select').notNull().default(0),
    maxSelect: integer('max_select').notNull().default(1),
    required: boolean('required').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (table) => [index('option_groups_product_idx').on(table.productId)]
);

export const optionItems = pgTable(
  'option_items',
  {
    id: text('id').primaryKey(),
    groupId: text('group_id')
      .notNull()
      .references(() => optionGroups.id, { onDelete: 'cascade' }),
    storeId: text('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    priceCents: integer('price_cents').notNull().default(0),
    available: boolean('available').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (table) => [index('option_items_group_idx').on(table.groupId)]
);

export const coupons = pgTable(
  'coupons',
  {
    id: text('id').primaryKey(),
    storeId: text('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    discountType: text('discount_type').notNull().default('percent'), // 'percent' | 'fixed'
    discountValue: doublePrecision('discount_value').notNull(),
    minOrderCents: integer('min_order_cents').notNull().default(0),
    maxUses: integer('max_uses'),
    usedCount: integer('used_count').notNull().default(0),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('coupons_store_idx').on(table.storeId)]
);

export const orders = pgTable(
  'orders',
  {
    id: text('id').primaryKey(),
    storeId: text('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    orderNumber: integer('order_number').notNull(),
    publicToken: text('public_token').notNull().unique(),
    status: text('status').notNull().default('pending'), // pending | accepted | preparing | out_for_delivery | delivered | cancelled
    deliveryType: text('delivery_type').notNull().default('delivery'), // delivery | pickup
    scheduledFor: text('scheduled_for'),
    customerName: text('customer_name').notNull(),
    customerWhatsapp: text('customer_whatsapp').notNull(),
    customerDocument: text('customer_document'),
    customerEmail: text('customer_email'),
    addressStreet: text('address_street'),
    addressNumber: text('address_number'),
    addressComplement: text('address_complement'),
    addressNeighborhood: text('address_neighborhood'),
    addressReference: text('address_reference'),
    paymentMethod: text('payment_method').notNull(), // cash | card | pix
    paymentDetail: text('payment_detail'), // ex: Crédito - Visa / Débito - Mastercard
    changeForCents: integer('change_for_cents'),
    itemsJson: text('items_json').notNull(),
    notes: text('notes'),
    couponCode: text('coupon_code'),
    subtotalCents: integer('subtotal_cents').notNull(),
    discountCents: integer('discount_cents').notNull().default(0),
    deliveryFeeCents: integer('delivery_fee_cents').notNull().default(0),
    totalCents: integer('total_cents').notNull(),
    cancelReason: text('cancel_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('orders_store_idx').on(table.storeId),
    index('orders_token_idx').on(table.publicToken),
    index('orders_whatsapp_idx').on(table.customerWhatsapp),
  ]
);

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: text('id').primaryKey(),
    storeId: text('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    planId: text('plan_id')
      .notNull()
      .references(() => plans.id),
    status: text('status').notNull().default('pending'), // trial | pending | active | past_due | cancelled
    provider: text('provider').notNull().default('sandbox'), // mercadopago | sandbox | manual
    externalId: text('external_id'),
    initPointUrl: text('init_point_url'),
    currentPeriodStart: timestamp('current_period_start', { withTimezone: true }).notNull(),
    currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('subscriptions_store_idx').on(table.storeId)]
);

export const payments = pgTable(
  'payments',
  {
    id: text('id').primaryKey(),
    storeId: text('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    subscriptionId: text('subscription_id').references(() => subscriptions.id, {
      onDelete: 'set null',
    }),
    planId: text('plan_id')
      .notNull()
      .references(() => plans.id),
    amountCents: integer('amount_cents').notNull(),
    status: text('status').notNull().default('pending'), // paid | pending | overdue | refunded
    provider: text('provider').notNull().default('sandbox'),
    externalId: text('external_id'),
    dueDate: timestamp('due_date', { withTimezone: true }),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('payments_store_idx').on(table.storeId)]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    storeId: text('store_id'),
    userId: text('user_id'),
    action: text('action').notNull(),
    entity: text('entity').notNull(),
    entityId: text('entity_id'),
    metadataJson: text('metadata_json'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('audit_logs_store_idx').on(table.storeId)]
);

export const platformSettings = pgTable('platform_settings', {
  id: text('id').primaryKey(),
  aiHelpEnabled: boolean('ai_help_enabled').default(true).notNull(),
  deepseekApiKeyEnc: text('deepseek_api_key_enc'),
  deepseekModel: text('deepseek_model').default('deepseek-chat').notNull(),
  notifyWhatsappNumber: text('notify_whatsapp_number'),
  whatsappConnected: boolean('whatsapp_connected').default(false).notNull(),
  whatsappConnectedAt: timestamp('whatsapp_connected_at', { withTimezone: true }),
  whatsappQueueTokenEnc: text('whatsapp_queue_token_enc'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const whatsappDispatchLogs = pgTable(
  'whatsapp_dispatch_logs',
  {
    jobKey: text('job_key').primaryKey(),
    storeId: text('store_id'),
    orderId: text('order_id'),
    kind: text('kind').notNull(),
    recipientPhone: text('recipient_phone'),
    sentAt: timestamp('sent_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('whatsapp_dispatch_logs_store_idx').on(table.storeId)]
);

export const orderStatusNotifications = pgTable(
  'order_status_notifications',
  {
    id: text('id').primaryKey(),
    jobKey: text('job_key').notNull().unique(),
    storeId: text('store_id')
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    orderId: text('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    status: text('status').notNull(),
    recipientName: text('recipient_name').notNull(),
    recipientPhone: text('recipient_phone').notNull(),
    message: text('message').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    sentAt: timestamp('sent_at', { withTimezone: true }),
  },
  (table) => [
    index('order_status_notifications_store_sent_idx').on(
      table.storeId,
      table.sentAt
    ),
  ]
);

export const customers = pgTable('customers', {
  phone: text('phone').primaryKey(),
  name: text('name').notNull(),
  document: text('document'),
  email: text('email'),
  addressStreet: text('address_street'),
  addressNumber: text('address_number'),
  addressComplement: text('address_complement'),
  addressNeighborhood: text('address_neighborhood'),
  addressReference: text('address_reference'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});
