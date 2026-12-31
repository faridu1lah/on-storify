ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS payment_currency TEXT,
  ADD COLUMN IF NOT EXISTS payment_mode TEXT;

ALTER TABLE email_outbox
  ADD COLUMN IF NOT EXISTS delivery_payload JSONB,
  ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS next_attempt_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sent_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS email_outbox_next_attempt_at_idx ON email_outbox(next_attempt_at);
