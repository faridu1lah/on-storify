CREATE TABLE IF NOT EXISTS shop_sessions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS shop_sessions_expiry ON shop_sessions(expires_at);
CREATE INDEX IF NOT EXISTS shop_sessions_user ON shop_sessions(user_id);
