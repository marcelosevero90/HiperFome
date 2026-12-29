export const INIT_DDL = `
CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  email_verified_at timestamptz,
  is_super_admin boolean NOT NULL DEFAULT false,
  blocked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auth_tokens (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type text NOT NULL,
  token_hash text NOT NULL,
  code text,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_tokens_user_idx ON auth_tokens(user_id);

CREATE TABLE IF NOT EXISTS plans (
  id text PRIMARY KEY,
  name text NOT NULL,
  tagline text NOT NULL,
  price_cents integer NOT NULL,
  features_json text NOT NULL,
  recommended boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS stores (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  segment text NOT NULL DEFAULT 'Lanches e Hambúrgueres',
  description text,
  cnpj_cpf text,
  whatsapp text NOT NULL,
  phone text,
  email text,
  instagram text,
  cep text,
  street text,
  number text,
  complement text,
  neighborhood text,
  city text,
  state text,
  logo_url text,
  banner_url text,
  primary_color text NOT NULL DEFAULT '#D93829',
  is_open_override text NOT NULL DEFAULT 'auto',
  delivery_time_min integer NOT NULL DEFAULT 30,
  delivery_time_max integer NOT NULL DEFAULT 50,
  pickup_time_min integer NOT NULL DEFAULT 20,
  min_order_cents integer NOT NULL DEFAULT 0,
  accepts_delivery boolean NOT NULL DEFAULT true,
  accepts_pickup boolean NOT NULL DEFAULT true,
  accepts_scheduling boolean NOT NULL DEFAULT false,
  hours_json text NOT NULL,
  payment_methods_json text NOT NULL,
  pix_key_type text,
  pix_key text,
  pix_holder text,
  published_in_marketplace boolean NOT NULL DEFAULT true,
  status_notify_mode text NOT NULL DEFAULT 'merchant_manual',
  blocked_at timestamptz,
  next_order_seq integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS stores_owner_idx ON stores(owner_id);
CREATE INDEX IF NOT EXISTS stores_slug_idx ON stores(slug);
ALTER TABLE stores ADD COLUMN IF NOT EXISTS status_notify_mode text NOT NULL DEFAULT 'merchant_manual';

CREATE TABLE IF NOT EXISTS delivery_zones (
  id text PRIMARY KEY,
  store_id text NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  neighborhood text NOT NULL,
  fee_cents integer NOT NULL DEFAULT 0,
  eta_min integer,
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS delivery_zones_store_idx ON delivery_zones(store_id);

CREATE TABLE IF NOT EXISTS categories (
  id text PRIMARY KEY,
  store_id text NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  sort_order integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS categories_store_idx ON categories(store_id);

CREATE TABLE IF NOT EXISTS products (
  id text PRIMARY KEY,
  store_id text NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  category_id text NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  price_cents integer NOT NULL,
  promo_price_cents integer,
  image_url text,
  featured boolean NOT NULL DEFAULT false,
  badge text,
  available boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS products_store_idx ON products(store_id);
CREATE INDEX IF NOT EXISTS products_cat_idx ON products(category_id);

CREATE TABLE IF NOT EXISTS option_groups (
  id text PRIMARY KEY,
  product_id text NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  store_id text NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name text NOT NULL,
  min_select integer NOT NULL DEFAULT 0,
  max_select integer NOT NULL DEFAULT 1,
  required boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS option_groups_product_idx ON option_groups(product_id);

CREATE TABLE IF NOT EXISTS option_items (
  id text PRIMARY KEY,
  group_id text NOT NULL REFERENCES option_groups(id) ON DELETE CASCADE,
  store_id text NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name text NOT NULL,
  price_cents integer NOT NULL DEFAULT 0,
  available boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS option_items_group_idx ON option_items(group_id);

CREATE TABLE IF NOT EXISTS coupons (
  id text PRIMARY KEY,
  store_id text NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  code text NOT NULL,
  discount_type text NOT NULL DEFAULT 'percent',
  discount_value double precision NOT NULL,
  min_order_cents integer NOT NULL DEFAULT 0,
  max_uses integer,
  used_count integer NOT NULL DEFAULT 0,
  expires_at timestamptz,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS coupons_store_idx ON coupons(store_id);

CREATE TABLE IF NOT EXISTS orders (
  id text PRIMARY KEY,
  store_id text NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  order_number integer NOT NULL,
  public_token text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending',
  delivery_type text NOT NULL DEFAULT 'delivery',
  scheduled_for text,
  customer_name text NOT NULL,
  customer_whatsapp text NOT NULL,
  customer_document text,
  customer_email text,
  address_street text,
  address_number text,
  address_complement text,
  address_neighborhood text,
  address_reference text,
  payment_method text NOT NULL,
  payment_detail text,
  change_for_cents integer,
  items_json text NOT NULL,
  notes text,
  coupon_code text,
  subtotal_cents integer NOT NULL,
  discount_cents integer NOT NULL DEFAULT 0,
  delivery_fee_cents integer NOT NULL DEFAULT 0,
  total_cents integer NOT NULL,
  cancel_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS orders_store_idx ON orders(store_id);
CREATE INDEX IF NOT EXISTS orders_token_idx ON orders(public_token);
CREATE INDEX IF NOT EXISTS orders_whatsapp_idx ON orders(customer_whatsapp);

CREATE TABLE IF NOT EXISTS subscriptions (
  id text PRIMARY KEY,
  store_id text NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  plan_id text NOT NULL REFERENCES plans(id),
  status text NOT NULL DEFAULT 'pending',
  provider text NOT NULL DEFAULT 'sandbox',
  external_id text,
  init_point_url text,
  current_period_start timestamptz NOT NULL,
  current_period_end timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS subscriptions_store_idx ON subscriptions(store_id);

CREATE TABLE IF NOT EXISTS payments (
  id text PRIMARY KEY,
  store_id text NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  subscription_id text REFERENCES subscriptions(id) ON DELETE SET NULL,
  plan_id text NOT NULL REFERENCES plans(id),
  amount_cents integer NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  provider text NOT NULL DEFAULT 'sandbox',
  external_id text,
  due_date timestamptz,
  paid_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payments_store_idx ON payments(store_id);

CREATE TABLE IF NOT EXISTS audit_logs (
  id text PRIMARY KEY,
  store_id text,
  user_id text,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text,
  metadata_json text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_logs_store_idx ON audit_logs(store_id);

CREATE TABLE IF NOT EXISTS platform_settings (
  id text PRIMARY KEY,
  ai_help_enabled boolean NOT NULL DEFAULT true,
  deepseek_api_key_enc text,
  deepseek_model text NOT NULL DEFAULT 'deepseek-chat',
  notify_whatsapp_number text,
  whatsapp_connected boolean NOT NULL DEFAULT false,
  whatsapp_connected_at timestamptz,
  whatsapp_queue_token_enc text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS notify_whatsapp_number text;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS whatsapp_connected boolean NOT NULL DEFAULT false;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS whatsapp_connected_at timestamptz;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS whatsapp_queue_token_enc text;

CREATE TABLE IF NOT EXISTS whatsapp_dispatch_logs (
  job_key text PRIMARY KEY,
  store_id text,
  order_id text,
  kind text NOT NULL,
  recipient_phone text,
  sent_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS whatsapp_dispatch_logs_store_idx ON whatsapp_dispatch_logs(store_id);

CREATE TABLE IF NOT EXISTS order_status_notifications (
  id text PRIMARY KEY,
  job_key text NOT NULL UNIQUE,
  store_id text NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  order_id text NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status text NOT NULL,
  recipient_name text NOT NULL,
  recipient_phone text NOT NULL,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);
CREATE INDEX IF NOT EXISTS order_status_notifications_store_sent_idx ON order_status_notifications(store_id, sent_at);

CREATE TABLE IF NOT EXISTS customers (
  phone text PRIMARY KEY,
  name text NOT NULL,
  document text,
  email text,
  address_street text,
  address_number text,
  address_complement text,
  address_neighborhood text,
  address_reference text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
`;
