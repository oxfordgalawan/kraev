-- KRAEV POS schema (migrated from Firestore collections). RLS mirrors legacy open dev rules (trusted LAN POS).

CREATE TABLE IF NOT EXISTS stores (
  id text PRIMARY KEY,
  name text NOT NULL,
  location text,
  floor_plan_tables jsonb NOT NULL DEFAULT '[]'::jsonb,
  printer_settings jsonb
);

CREATE TABLE IF NOT EXISTS store_daily_counters (
  store_id text NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  counter_date date NOT NULL,
  next_pickup_number integer NOT NULL DEFAULT 1,
  PRIMARY KEY (store_id, counter_date)
);

CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY,
  full_name text NOT NULL,
  username text NOT NULL UNIQUE,
  password text NOT NULL,
  role text NOT NULL,
  pin text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  permissions jsonb NOT NULL DEFAULT '[]'::jsonb,
  accessible_store_ids text[] NOT NULL DEFAULT '{}',
  default_store_id text REFERENCES stores(id)
);

CREATE TABLE IF NOT EXISTS categories (
  id text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  icon text NOT NULL DEFAULT 'ShoppingBasket'
);

CREATE TABLE IF NOT EXISTS inventory_items (
  id text PRIMARY KEY,
  name text NOT NULL,
  unit text NOT NULL,
  tracks_stock boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS store_inventory (
  id text PRIMARY KEY,
  store_id text NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  inventory_item_id text NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  stock numeric NOT NULL DEFAULT 0,
  item_name text NOT NULL,
  unit text NOT NULL,
  tracks_stock boolean NOT NULL DEFAULT true,
  UNIQUE (store_id, inventory_item_id)
);

CREATE TABLE IF NOT EXISTS base_products (
  id text PRIMARY KEY,
  name text NOT NULL,
  category text NOT NULL,
  image_url text NOT NULL DEFAULT '',
  image_path text,
  ai_hint text NOT NULL DEFAULT '',
  available_in_store_ids text[] DEFAULT '{}',
  blur_data_url text
);

CREATE TABLE IF NOT EXISTS menu_items (
  id text PRIMARY KEY,
  name text NOT NULL,
  category text NOT NULL,
  price numeric NOT NULL DEFAULT 0,
  image_url text NOT NULL DEFAULT '',
  image_path text,
  ai_hint text NOT NULL DEFAULT '',
  inventory_consumption jsonb NOT NULL DEFAULT '[]'::jsonb,
  base_product_id text REFERENCES base_products(id) ON DELETE SET NULL,
  variant_name text,
  configurable_options jsonb,
  is_pre_order boolean NOT NULL DEFAULT false,
  is_custom_price boolean NOT NULL DEFAULT false,
  available_in_store_ids text[] NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS sales (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  store_id text NOT NULL REFERENCES stores(id),
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  subtotal numeric NOT NULL,
  discount numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL,
  payment_method text NOT NULL,
  reference_number text,
  customer_name text,
  special_instructions text,
  timestamp timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  is_pre_order boolean NOT NULL DEFAULT false,
  senior_discount_details jsonb,
  phone_number text,
  pickup_date timestamptz,
  amount_paid numeric NOT NULL DEFAULT 0,
  is_paid_in_full boolean NOT NULL DEFAULT false,
  on_credit boolean NOT NULL DEFAULT false,
  regular_customer_id text,
  status text NOT NULL DEFAULT 'COMPLETED',
  voided_at timestamptz,
  voided_by text,
  table_id text,
  table_label text,
  service_type text,
  order_number integer,
  pickup_number integer
);

CREATE TABLE IF NOT EXISTS payments (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  customer_id text NOT NULL,
  store_id text NOT NULL REFERENCES stores(id),
  amount numeric NOT NULL,
  payment_date timestamptz NOT NULL,
  notes text,
  sale_id text REFERENCES sales(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS open_orders (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  store_id text NOT NULL REFERENCES stores(id),
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  manual_discount numeric NOT NULL DEFAULT 0,
  senior_discount_details jsonb,
  subtotal numeric NOT NULL,
  discount numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL,
  table_id text,
  table_label text,
  service_type text,
  note text,
  order_number integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by_user_id text,
  created_by_name text
);

CREATE TABLE IF NOT EXISTS regular_customers (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  first_name text NOT NULL,
  last_name text NOT NULL,
  store_credit jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS expense_categories (
  id text PRIMARY KEY,
  name text NOT NULL
);

CREATE TABLE IF NOT EXISTS expenses (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  store_id text NOT NULL REFERENCES stores(id),
  date timestamptz NOT NULL,
  description text NOT NULL,
  amount numeric NOT NULL,
  category_id text NOT NULL,
  category_name text NOT NULL,
  notes text
);

CREATE TABLE IF NOT EXISTS consignment_incomes (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  store_id text NOT NULL REFERENCES stores(id),
  date timestamptz NOT NULL,
  description text NOT NULL,
  amount numeric NOT NULL,
  notes text
);

CREATE TABLE IF NOT EXISTS eod_reports (
  id text PRIMARY KEY,
  store_id text NOT NULL REFERENCES stores(id),
  date timestamptz NOT NULL,
  total_sales numeric NOT NULL DEFAULT 0,
  total_discounts numeric NOT NULL DEFAULT 0,
  net_sales numeric NOT NULL DEFAULT 0,
  payment_methods jsonb NOT NULL DEFAULT '{}'::jsonb,
  total_orders integer NOT NULL DEFAULT 0,
  transactions jsonb NOT NULL DEFAULT '[]'::jsonb,
  settlement_payments jsonb NOT NULL DEFAULT '[]'::jsonb,
  expenses jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_expenses numeric NOT NULL DEFAULT 0,
  consignment_incomes jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_consignment_income numeric NOT NULL DEFAULT 0,
  generated_by_id text NOT NULL,
  generated_by_name text NOT NULL,
  generated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS inventory_logs (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  store_id text NOT NULL REFERENCES stores(id),
  inventory_item_id text NOT NULL,
  inventory_item_name text,
  adjustment numeric NOT NULL,
  type text NOT NULL,
  notes text,
  timestamp timestamptz NOT NULL DEFAULT now(),
  unit text
);

CREATE TABLE IF NOT EXISTS system_settings (
  id text PRIMARY KEY,
  eod_report_recipient text,
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sales_store_created ON sales (store_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_created ON sales (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_open_orders_store ON open_orders (store_id);
CREATE INDEX IF NOT EXISTS idx_store_inventory_store ON store_inventory (store_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_base ON menu_items (base_product_id);
CREATE INDEX IF NOT EXISTS idx_expenses_store ON expenses (store_id);
CREATE INDEX IF NOT EXISTS idx_payments_store ON payments (store_id);
CREATE INDEX IF NOT EXISTS idx_inventory_logs_store ON inventory_logs (store_id);

-- record_sale: atomic pickup counter, stock deltas, customer credit, sale insert
CREATE OR REPLACE FUNCTION record_sale(
  p_store_id text,
  p_sale jsonb,
  p_stock_adjustments jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_sale_id text;
  v_created_at timestamptz;
  v_counter_date date;
  v_pickup_number integer;
  v_on_credit boolean;
  v_customer_id text;
  v_amount_paid numeric;
  v_total numeric;
  v_credit_delta numeric;
  v_row record;
  v_adj jsonb;
BEGIN
  v_sale_id := coalesce(p_sale->>'id', gen_random_uuid()::text);
  v_created_at := coalesce((p_sale->>'created_at')::timestamptz, now());
  v_counter_date := v_created_at::date;
  v_on_credit := coalesce((p_sale->>'on_credit')::boolean, false);
  v_customer_id := p_sale->>'regular_customer_id';
  v_amount_paid := coalesce((p_sale->>'amount_paid')::numeric, 0);
  v_total := coalesce((p_sale->>'total')::numeric, 0);

  INSERT INTO store_daily_counters (store_id, counter_date, next_pickup_number)
  VALUES (p_store_id, v_counter_date, 2)
  ON CONFLICT (store_id, counter_date)
  DO UPDATE SET next_pickup_number = store_daily_counters.next_pickup_number + 1
  RETURNING next_pickup_number - 1 INTO v_pickup_number;

  IF NOT coalesce((p_sale->>'is_pre_order')::boolean, false) THEN
    FOR v_adj IN SELECT * FROM jsonb_array_elements(p_stock_adjustments)
    LOOP
      UPDATE store_inventory
      SET stock = stock + (v_adj->>'delta')::numeric
      WHERE id = v_adj->>'store_inventory_id';

      INSERT INTO inventory_logs (
        store_id, inventory_item_id, inventory_item_name, adjustment, type, notes, timestamp, unit
      ) VALUES (
        p_store_id,
        v_adj->>'inventory_item_id',
        v_adj->>'inventory_item_name',
        (v_adj->>'delta')::numeric,
        coalesce(v_adj->>'type', 'Sale'),
        coalesce(v_adj->>'notes', ''),
        now(),
        v_adj->>'unit'
      );
    END LOOP;
  END IF;

  IF v_on_credit AND v_customer_id IS NOT NULL THEN
    v_credit_delta := v_total - v_amount_paid;
    IF v_credit_delta > 0 THEN
      UPDATE regular_customers
      SET store_credit = jsonb_set(
        coalesce(store_credit, '{}'::jsonb),
        ARRAY[p_store_id],
        to_jsonb(coalesce((store_credit->>p_store_id)::numeric, 0) + v_credit_delta),
        true
      )
      WHERE id = v_customer_id;
    END IF;
  END IF;

  INSERT INTO sales (
    id, store_id, items, subtotal, discount, total, payment_method,
    reference_number, customer_name, special_instructions, timestamp, created_at,
    is_pre_order, senior_discount_details, phone_number, pickup_date, amount_paid,
    is_paid_in_full, on_credit, regular_customer_id, status, table_id, table_label,
    service_type, order_number, pickup_number
  ) VALUES (
    v_sale_id,
    p_store_id,
    coalesce(p_sale->'items', '[]'::jsonb),
    (p_sale->>'subtotal')::numeric,
    coalesce((p_sale->>'discount')::numeric, 0),
    (p_sale->>'total')::numeric,
    p_sale->>'payment_method',
    p_sale->>'reference_number',
    p_sale->>'customer_name',
    p_sale->>'special_instructions',
    coalesce((p_sale->>'timestamp')::timestamptz, v_created_at),
    v_created_at,
    coalesce((p_sale->>'is_pre_order')::boolean, false),
    p_sale->'senior_discount_details',
    p_sale->>'phone_number',
    nullif(p_sale->>'pickup_date', '')::timestamptz,
    v_amount_paid,
    coalesce((p_sale->>'is_paid_in_full')::boolean, false),
    v_on_credit,
    v_customer_id,
    coalesce(p_sale->>'status', 'COMPLETED'),
    p_sale->>'table_id',
    p_sale->>'table_label',
    p_sale->>'service_type',
    nullif(p_sale->>'order_number', '')::integer,
    coalesce(nullif(p_sale->>'pickup_number', '')::integer, v_pickup_number)
  );

  RETURN jsonb_build_object(
    'sale_id', v_sale_id,
    'pickup_number', coalesce(nullif(p_sale->>'pickup_number', '')::integer, v_pickup_number),
    'order_number', nullif(p_sale->>'order_number', '')::integer
  );
END;
$$;

-- RLS: internal POS — anon full access (same posture as legacy Firestore open rules)
DO $$
DECLARE
  t text;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'stores', 'store_daily_counters', 'users', 'categories', 'inventory_items', 'store_inventory',
    'base_products', 'menu_items', 'sales', 'payments', 'open_orders', 'regular_customers',
    'expense_categories', 'expenses', 'consignment_incomes', 'eod_reports', 'inventory_logs', 'system_settings'
  ])
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "pos_anon_all" ON %I FOR ALL TO anon USING (true) WITH CHECK (true)', t);
    EXECUTE format('CREATE POLICY "pos_authenticated_all" ON %I FOR ALL TO authenticated USING (true) WITH CHECK (true)', t);
  END LOOP;
END $$;

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT EXECUTE ON FUNCTION record_sale(text, jsonb, jsonb) TO anon, authenticated;