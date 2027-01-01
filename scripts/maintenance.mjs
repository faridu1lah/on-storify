import { connect } from "./platform-local.mjs"
import { destination, history, runBatch } from "./rollout.mjs"
import { withTarget, requireSafe } from "./install/provider.mjs"
import { shopMail } from "./shop-mail.mjs"

const localKinds = ["Back-upcontrole", "Platformback-up"]
const globalKinds = ["Uitnodigingen opruimen", "DNS en SSL"]

export async function schedule(db, c) {
  requireSafe(["docker", "neon"].includes(c.provider))
  await db.query(
    `INSERT INTO maintenance_jobs(tenant_id,kind,slot)
 SELECT d.tenant_id,kind,date_bin(period,now(),'2000-01-01'::timestamptz)
 FROM tenant_databases d JOIN tenants t ON t.id=d.tenant_id
 CROSS JOIN (VALUES ('Gezondheid',interval '15 minutes'),('Back-upcontrole',interval '1 day'),
   ('Winkelmail',interval '5 minutes')) AS tasks(kind,period)
 WHERE t.status IN ('active','setup') AND d.status='active'
 AND d.provider=$1 AND d.project_id=$2 AND d.branch_id=$3
 AND (kind!='Back-upcontrole' OR $1='docker')
 AND (kind!='Winkelmail' OR t.status='active')
 UNION ALL SELECT NULL,'Platformback-up',date_trunc('day',now()) WHERE $1='docker'
 UNION ALL SELECT NULL,'Uitnodigingen opruimen',date_trunc('day',now())
 UNION ALL SELECT NULL,'DNS en SSL',date_bin(interval '5 minutes',now(),'2000-01-01'::timestamptz)
 WHERE EXISTS(SELECT FROM tenant_domains d JOIN tenants t ON t.id=d.tenant_id
   WHERE d.type='custom' AND d.status NOT IN ('active','disabled') AND t.status IN ('setup','active'))
 ON CONFLICT DO NOTHING`,
    [c.provider, c.project, c.branch],
  )
}

// Repeat scope and lifecycle checks under the same advisory lock as the installer.
async function eligible(db, c, job) {
  if (!job.tenant_id)
    return globalKinds.includes(job.kind) || (job.kind === "Platformback-up" && c.provider === "docker")
  if (!["Gezondheid", "Winkelmail", "Back-upcontrole"].includes(job.kind)) return false
  if (localKinds.includes(job.kind) && c.provider !== "docker") return false
  return (
    (
      await db.query(
        `SELECT FROM tenant_databases d JOIN tenants t ON t.id=d.tenant_id
    WHERE d.tenant_id=$1 AND d.provider=$2 AND d.project_id=$3 AND d.branch_id=$4 AND d.status='active'
    AND (t.status='active' OR (t.status='setup' AND $5!='Winkelmail'))`,
        [job.tenant_id, c.provider, c.project, c.branch, job.kind],
      )
    ).rowCount === 1
  )
}

export async function perform(db, c, job) {
  const id = job.tenant_id
  switch (job.kind) {
    case "DNS en SSL": {
      const base =
        c.provider === "neon" ? "https://admin." + c.domain : "http://127.0.0.1:" + (c.platformPort ?? 3001)
      requireSafe(c.secret?.length >= 32)
      const res = await fetch(base + "/api/internal/domains", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(90000),
        headers: { authorization: "Bearer " + c.secret, origin: base, "content-type": "application/json" },
        body: JSON.stringify({ operation: "poll" }),
      })
      requireSafe(res.ok && (await res.json()).errors === 0)
      return
    }
    case "Uitnodigingen opruimen":
      await db.query(
        "UPDATE tenant_invitations SET revoked_at=now() WHERE expires_at<=now() AND revoked_at IS NULL AND used_at IS NULL",
      )
      await db.query("DELETE FROM platform_sessions WHERE expires_at<=now()")
      await db.query("DELETE FROM platform_login_limits WHERE started_at<now()-interval '1 day'")
      return db.query(
        "DELETE FROM maintenance_jobs WHERE status IN ('succeeded','cancelled') AND finished_at<now()-interval '30 days'",
      )
    case "Winkelmail": {
      const {
        rows: [shop],
      } = await db.query(
        `SELECT t.slug FROM tenants t JOIN tenant_domains d ON d.tenant_id=t.id
        WHERE t.id=$1 AND t.status='active' AND d.type='subdomain' AND d.status='active'
        AND d.hostname=t.slug||'.'||$2`,
        [id, c.domain],
      )
      requireSafe(shop)
      return shopMail(c, id, shop.slug)
    }
    case "Gezondheid": {
      const t = await destination(db, c, id)
      const current = await history(t)
      await withTarget(t, (client) => client.query("SELECT id FROM company LIMIT 1"), true)
      return db.query(
        "UPDATE tenant_databases SET schema_version=$2 WHERE tenant_id=$1 AND status='active'",
        [id, current],
      )
    }
    default:
      requireSafe(c.provider === "docker" && localKinds.includes(job.kind))
      return (await import("./local-backup.mjs")).localBackup(db, c, job)
  }
}

async function execute(db, c, job, work, log) {
  const key = job.tenant_id || job.kind
  if (!(await db.query("SELECT pg_try_advisory_lock(hashtextextended($1,6)) ok", [key])).rows[0].ok) return
  const started = Date.now()
  try {
    const {
      rows: [claim],
    } = await db.query(
      `UPDATE maintenance_jobs SET attempts=attempts+1,status='running',started_at=now()
      WHERE id=$1 AND status IN ('pending','running') AND due_at<=now()
      RETURNING *,extract(epoch FROM now()-due_at)*1000 AS wait_ms`,
      [job.id],
    )
    if (!claim) return
    let status
    try {
      if (!(await eligible(db, c, claim))) status = "cancelled"
      else {
        requireSafe(claim.attempts <= 3)
        await work(db, c, claim)
        status = "succeeded"
      }
      await db.query("UPDATE maintenance_jobs SET status=$2,finished_at=now(),safe_error=NULL WHERE id=$1", [
        job.id,
        status,
      ])
    } catch {
      status = claim.attempts >= 3 ? "failed" : "pending"
      await db.query(
        `UPDATE maintenance_jobs SET status=$2::job_status,
        due_at=now()+power(2,attempts)*interval '15 seconds',finished_at=CASE WHEN $2::job_status='failed' THEN now() END,
        safe_error='Controle mislukt. Controleer configuratie en bereikbaarheid.' WHERE id=$1`,
        [job.id, status],
      )
    }
    log("maintenance_" + status, {
      job: job.id,
      tenant: job.tenant_id,
      kind: job.kind,
      attempt: claim.attempts,
      waitMs: Math.round(claim.wait_ms),
      elapsedMs: Date.now() - started,
    })
  } finally {
    await db.query("SELECT pg_advisory_unlock(hashtextextended($1,6))", [key])
  }
}

export async function tick(db, c, work = perform, { signal, log = () => {} } = {}) {
  await schedule(db, c)
  const { rows: batches } =
    await db.query(`SELECT DISTINCT batch_id FROM migration_runs r WHERE status IN ('pending','running') AND due_at<=now()
    AND NOT EXISTS(SELECT FROM migration_runs p WHERE p.batch_id=r.batch_id AND p.position<r.position AND p.status!='succeeded')`)
  const { rows } =
    await db.query(`SELECT id,tenant_id,kind,extract(epoch FROM now()-due_at) age FROM maintenance_jobs
    WHERE status IN ('pending','running') AND due_at<=now()
    ORDER BY row_number() OVER (PARTITION BY coalesce(tenant_id::text,kind) ORDER BY due_at,id),due_at,id LIMIT 100`)
  if (rows.length === 100 || rows.some((j) => Number(j.age) > 600))
    log("backlog_error", { ready: rows.length })
  // Dedicated connections: PostgreSQL session locks are reentrant on a shared client.
  const second = rows.length > 1 ? await connect(c.platform) : null
  second?.on("error", () => {})
  const groups = new Map()
  for (const row of rows) {
    const key = row.tenant_id || row.kind
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(row)
  }
  const pending = [...groups.values()]
  async function lane(client) {
    while (!signal?.aborted && pending.length) {
      for (const row of pending.shift()) {
        if (signal?.aborted) break
        await execute(client, c, row, work, log)
      }
    }
  }
  try {
    const failures = await Promise.allSettled([lane(db), second && lane(second)])
    for (const result of failures) if (result.status === "rejected") throw result.reason
  } finally {
    await second?.end()
  }
  for (const row of batches) {
    if (signal?.aborted) break
    for (const r of await runBatch(db, c, row.batch_id))
      log("migration_" + r.status, { job: r.id, tenant: r.tenant_id, step: r.checkpoint })
  }
  return rows.length + batches.length
}
