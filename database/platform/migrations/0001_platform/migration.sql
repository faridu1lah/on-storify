BEGIN;
CREATE TYPE tenant_status AS ENUM ('pending','provisioning','setup','active','failed','suspended','archived');
CREATE TYPE domain_status AS ENUM ('pending','verification_required','dns_required','ssl_pending','active','error','disabled');
CREATE TYPE job_status AS ENUM ('pending','running','succeeded','failed','cancelled');

CREATE TABLE platform_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL CHECK (email = lower(trim(email))),
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'superadmin' CHECK (role IN ('superadmin','support','developer','finance')),
  encrypted_totp_secret text,
  disabled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE platform_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES platform_users ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL CHECK (expires_at > created_at),
  revoked_at timestamptz
);
CREATE INDEX sessions_user_expiry ON platform_sessions(user_id,expires_at);

CREATE TABLE tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$'
    AND slug NOT IN ('admin','api','www','mail','support','platform','hooks')),
  owner_email text NOT NULL,
  status tenant_status NOT NULL DEFAULT 'pending',
  default_locale text NOT NULL DEFAULT 'nl',
  currency text NOT NULL DEFAULT 'EUR' CHECK (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  suspended_at timestamptz,
  archived_at timestamptz
);
CREATE INDEX tenants_status ON tenants(status, created_at);
CREATE FUNCTION guard_tenant() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    IF NEW.status <> 'pending' THEN RAISE EXCEPTION 'Start with pending' USING ERRCODE='23514'; END IF;
  ELSIF NEW.status <> OLD.status THEN
    IF NOT (CASE OLD.status
      WHEN 'pending' THEN NEW.status IN ('provisioning','archived')
      WHEN 'provisioning' THEN NEW.status IN ('setup','failed')
      WHEN 'failed' THEN NEW.status IN ('provisioning','archived')
      WHEN 'setup' THEN NEW.status IN ('active','failed','archived')
      WHEN 'active' THEN NEW.status IN ('suspended','archived')
      WHEN 'suspended' THEN NEW.status IN ('active','archived')
      ELSE false END)
    THEN RAISE EXCEPTION 'Invalid tenant transition % -> %', OLD.status, NEW.status USING ERRCODE='23514'; END IF;
  END IF;
  NEW.updated_at := clock_timestamp();
  NEW.suspended_at := CASE WHEN NEW.status='suspended' THEN coalesce(NEW.suspended_at,NEW.updated_at) END;
  NEW.archived_at := CASE WHEN NEW.status='archived' THEN coalesce(NEW.archived_at,NEW.updated_at) END;
  RETURN NEW;
END $$;
CREATE TRIGGER tenant_lifecycle BEFORE INSERT OR UPDATE ON tenants FOR EACH ROW EXECUTE FUNCTION guard_tenant();

CREATE TABLE tenant_domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants,
  hostname text NOT NULL UNIQUE CHECK (length(hostname)<=253 AND hostname ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$'),
  type text NOT NULL CHECK (type IN ('subdomain','custom')),
  is_primary boolean NOT NULL DEFAULT false,
  status domain_status NOT NULL DEFAULT 'pending',
  verification_data jsonb,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT is_primary OR status='active'),
  CHECK (status <> 'active' OR verified_at IS NOT NULL)
);
CREATE FUNCTION normalize_hostname() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.hostname := lower(regexp_replace(trim(NEW.hostname), '\.$', ''));
  RETURN NEW;
END $$;
CREATE TRIGGER canonical_host BEFORE INSERT OR UPDATE OF hostname ON tenant_domains
  FOR EACH ROW EXECUTE FUNCTION normalize_hostname();
CREATE INDEX domains_tenant ON tenant_domains(tenant_id);
CREATE UNIQUE INDEX one_primary_domain ON tenant_domains(tenant_id) WHERE is_primary;

CREATE TABLE tenant_databases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants,
  provider text NOT NULL,
  project_id text NOT NULL,
  branch_id text NOT NULL,
  database_name text NOT NULL,
  database_role text NOT NULL,
  encrypted_connection_url text NOT NULL,
  schema_version text NOT NULL,
  status text NOT NULL CHECK (status IN ('pending','active','disabled','failed')),
  last_migrated_at timestamptz,
  UNIQUE(provider, project_id, branch_id, database_name)
);
CREATE UNIQUE INDEX one_active_database ON tenant_databases(tenant_id) WHERE status='active';
CREATE INDEX databases_tenant ON tenant_databases(tenant_id);
CREATE TABLE tenant_features (
  tenant_id uuid NOT NULL REFERENCES tenants,
  feature text NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  PRIMARY KEY (tenant_id,feature)
);
CREATE TABLE tenant_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants,
  email text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL CHECK (expires_at > created_at),
  used_at timestamptz,
  revoked_at timestamptz
);
CREATE INDEX invitations_tenant ON tenant_invitations(tenant_id,expires_at);
CREATE TABLE provisioning_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants,
  request_key text UNIQUE NOT NULL,
  status job_status NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  safe_error text
);
CREATE INDEX jobs_tenant ON provisioning_jobs(tenant_id,created_at);
CREATE INDEX jobs_queue ON provisioning_jobs(status,created_at);
CREATE TABLE provisioning_steps (
  job_id uuid NOT NULL REFERENCES provisioning_jobs ON DELETE CASCADE,
  step text NOT NULL,
  status job_status NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  started_at timestamptz,
  finished_at timestamptz,
  safe_error text,
  PRIMARY KEY(job_id,step)
);
CREATE TABLE migration_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants,
  version text NOT NULL,
  checksum text NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  status job_status NOT NULL DEFAULT 'running',
  safe_error text
);
CREATE INDEX migrations_tenant ON migration_runs(tenant_id,version);
CREATE TABLE audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES platform_users ON DELETE SET NULL,
  tenant_id uuid REFERENCES tenants,
  action text NOT NULL,
  target text NOT NULL,
  result text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_tenant ON audit_logs(tenant_id,created_at);
CREATE INDEX audit_actor ON audit_logs(actor_id,created_at);
CREATE TABLE platform_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE VIEW storefront_routes AS
SELECT d.hostname, t.id AS tenant_id, t.status, p.hostname AS primary_hostname,
       db.id AS database_id, db.encrypted_connection_url
FROM tenants t JOIN tenant_domains d ON d.tenant_id=t.id AND d.status='active'
JOIN tenant_domains p ON p.tenant_id=t.id AND p.is_primary
JOIN tenant_databases db ON db.tenant_id=t.id AND db.status='active'
WHERE t.status IN ('active','setup');
COMMIT;
