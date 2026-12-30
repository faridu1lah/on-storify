ALTER TABLE migration_runs
  ADD COLUMN batch_id uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN position integer NOT NULL DEFAULT 0,
  ADD COLUMN attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN checkpoint text NOT NULL DEFAULT 'Doel',
  ADD COLUMN due_at timestamptz NOT NULL DEFAULT now();
CREATE UNIQUE INDEX migration_active ON migration_runs(tenant_id) WHERE status IN ('pending','running');
CREATE INDEX migration_batch ON migration_runs(batch_id,position);

CREATE TABLE maintenance_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES tenants,
  kind text NOT NULL,
  slot timestamptz NOT NULL,
  due_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0,
  status job_status NOT NULL DEFAULT 'pending',
  started_at timestamptz,
  finished_at timestamptz,
  safe_error text,
  UNIQUE NULLS NOT DISTINCT (tenant_id,kind,slot)
);
CREATE INDEX maintenance_due ON maintenance_jobs(status,due_at);
