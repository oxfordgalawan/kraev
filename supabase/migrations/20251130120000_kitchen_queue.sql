CREATE TABLE IF NOT EXISTS kitchen_queue (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  store_id text NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  open_order_id text REFERENCES open_orders(id) ON DELETE SET NULL,
  sale_id text REFERENCES sales(id) ON DELETE SET NULL,
  order_number integer,
  pickup_number integer,
  service_type text,
  cashier_name text,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  note text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready')),
  queued_at timestamptz NOT NULL DEFAULT now(),
  ready_at timestamptz,
  CONSTRAINT kitchen_queue_one_source CHECK (
    (open_order_id IS NOT NULL AND sale_id IS NULL)
    OR (sale_id IS NOT NULL AND open_order_id IS NULL)
    OR (open_order_id IS NULL AND sale_id IS NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS kitchen_queue_store_open_order_pending
  ON kitchen_queue (store_id, open_order_id)
  WHERE open_order_id IS NOT NULL AND status = 'pending';

CREATE UNIQUE INDEX IF NOT EXISTS kitchen_queue_store_sale_pending
  ON kitchen_queue (store_id, sale_id)
  WHERE sale_id IS NOT NULL AND status = 'pending';

CREATE INDEX IF NOT EXISTS idx_kitchen_queue_store_status_queued
  ON kitchen_queue (store_id, status, queued_at DESC);

ALTER TABLE kitchen_queue ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pos_anon_all" ON kitchen_queue FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "pos_authenticated_all" ON kitchen_queue FOR ALL TO authenticated USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.kitchen_queue TO anon, authenticated;