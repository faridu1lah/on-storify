ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS confirmation_due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS confirmation_attempts INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS orders_confirmation_due ON orders(confirmation_due_at)
  WHERE confirmation_due_at IS NOT NULL AND order_confirmation_sent_at IS NULL;
