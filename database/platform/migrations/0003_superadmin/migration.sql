BEGIN;
ALTER TABLE tenants ADD COLUMN owner_name text NOT NULL DEFAULT '';
ALTER TABLE provisioning_jobs ADD COLUMN send_invitation boolean NOT NULL DEFAULT false,
  ADD COLUMN sample_products boolean NOT NULL DEFAULT false;
ALTER TABLE platform_users ADD COLUMN last_totp_step bigint NOT NULL DEFAULT -1;
CREATE TABLE platform_login_limits (
  bucket text PRIMARY KEY,
  attempts integer NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX platform_login_expiry ON platform_login_limits(started_at);
CREATE INDEX platform_audit_time ON audit_logs(created_at);
COMMIT;
