ALTER TABLE order_items
  ADD COLUMN IF NOT EXISTS returned_quantity INTEGER NOT NULL DEFAULT 0
    CHECK (returned_quantity BETWEEN 0 AND quantity),
  ADD COLUMN IF NOT EXISTS restocked_quantity INTEGER NOT NULL DEFAULT 0
    CHECK (restocked_quantity BETWEEN 0 AND returned_quantity);

ALTER TABLE products ADD COLUMN IF NOT EXISTS sku TEXT;
