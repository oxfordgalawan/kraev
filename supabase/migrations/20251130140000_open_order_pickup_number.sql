ALTER TABLE open_orders
  ADD COLUMN IF NOT EXISTS pickup_number integer;

-- Daily pickup counter for held orders (same sequence as record_sale uses).
CREATE OR REPLACE FUNCTION allocate_pickup_number(p_store_id text)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_pickup_number integer;
  v_counter_date date;
BEGIN
  v_counter_date := current_date;
  INSERT INTO store_daily_counters (store_id, counter_date, next_pickup_number)
  VALUES (p_store_id, v_counter_date, 2)
  ON CONFLICT (store_id, counter_date)
  DO UPDATE SET next_pickup_number = store_daily_counters.next_pickup_number + 1
  RETURNING next_pickup_number - 1 INTO v_pickup_number;
  RETURN v_pickup_number;
END;
$$;