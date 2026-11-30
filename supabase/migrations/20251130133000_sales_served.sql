ALTER TABLE sales
  ADD COLUMN IF NOT EXISTS served_at timestamptz,
  ADD COLUMN IF NOT EXISTS served_by text;

CREATE INDEX IF NOT EXISTS idx_sales_store_served_at
  ON sales (store_id, served_at DESC NULLS LAST);