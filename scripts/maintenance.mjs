import { backupAndCheck } from "./recovery.mjs"
import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { destination, history, runBatch } from "./rollout.mjs"
import { withTarget, requireSafe } from "./install/provider.mjs"
import { sendInvite } from "./send-invite.mjs"
const exec = promisify(execFile)

export async function schedule(db) {
  await db.query(`INSERT INTO maintenance_jobs(tenant_id,kind,slot)
 SELECT tenant_id,kind,date_bin(period,now(),'2000-01-01'::timestamptz)
 FROM tenant_databases d JOIN tenants t ON t.id=d.tenant_id
 CROSS JOIN (VALUES ('Gezondheid',interval '15 minutes'),('Back-upcontrole',interval '1 day')) AS tasks(kind,period)
 WHERE t.status IN ('active','setup') AND d.status='active' AND d.provider='docker'
 UNION ALL SELECT NULL,'Platformback-up',date_trunc('day',now())
 UNION ALL SELECT NULL,'Uitnodigingen opruimen',date_trunc('day',now())
 UNION ALL SELECT NULL,'DNS en SSL',date_bin(interval '5 minutes',now(),'2000-01-01'::timestamptz)
 WHERE EXISTS(SELECT FROM tenant_domains WHERE type='custom' AND status NOT IN ('active','disabled'))
 UNION ALL SELECT j.tenant_id,'Uitnodigen',j.created_at FROM provisioning_jobs j JOIN tenants t ON t.id=j.tenant_id
 WHERE j.send_invitation AND j.status='succeeded' AND t.status='setup'
 AND NOT EXISTS(SELECT FROM tenant_invitations i WHERE i.tenant_id=j.tenant_id)
 ON CONFLICT DO NOTHING`)
}
export async function perform(db, c, job) {
  const id = job.tenant_id
  switch (job.kind) {
    case "DNS en SSL":
      return exec(process.execPath, ["scripts/check-domains.mjs"], { timeout: 100000 })
    case "Uitnodigingen opruimen":
      return db.query(
        "UPDATE tenant_invitations SET revoked_at=now() WHERE expires_at<=now() AND revoked_at IS NULL AND used_at IS NULL",
      )
    case "Uitnodigen":
      return sendInvite(id)
    case "Gezondheid": {
      const t = await destination(db, c, id)
      const current = await history(t)
      await withTarget(t, (client) => client.query("SELECT id FROM company LIMIT 1"), true)
      return db.query(
        "UPDATE tenant_databases SET schema_version=$2 WHERE tenant_id=$1 AND status='active'",
        [id, current],
      )
    }
    case "Platformback-up":
      requireSafe(c.project === "on-storify-dev")
      return backupAndCheck("platform_dev")
    case "Back-upcontrole": {
      const t = await destination(db, c, id)
      if (c.project === "on-storify-dev") return backupAndCheck(t.name)
      // Verify every block of a fresh local archive without persisting customer data.
      return exec(
        "docker",
        [
          "exec",
          "on-storify-dev-db-1",
          "sh",
          "-ec",
          'set -o pipefail; pg_dump -U postgres -Fc "$1" | pg_restore -f /dev/null',
          "verify",
          t.name,
        ],
        { timeout: 180000 },
      )
    }
    default:
      throw Error()
  }
}
export async function tick(db, c, work = perform) {
  requireSafe(c.provider === "docker")
  await schedule(db)
  const batches =
    await db.query(`SELECT DISTINCT batch_id FROM migration_runs r WHERE status IN ('pending','running') AND due_at<=now()
 AND NOT EXISTS(SELECT FROM migration_runs p WHERE p.batch_id=r.batch_id AND p.position<r.position AND p.status!='succeeded')`)
  for (const row of batches.rows) console.table(await runBatch(db, c, row.batch_id))
  const { rows } = await db.query(
    "SELECT * FROM maintenance_jobs WHERE status IN ('pending','running') AND due_at<=now() ORDER BY due_at LIMIT 100",
  )
  for (const job of rows) {
    const key = job.tenant_id || job.kind
    if (!(await db.query("SELECT pg_try_advisory_lock(hashtextextended($1,6)) ok", [key])).rows[0].ok)
      continue
    try {
      const claim = (
        await db.query(
          `UPDATE maintenance_jobs SET attempts=attempts+1,status='running',started_at=now()
 WHERE id=$1 AND status IN ('pending','running') AND due_at<=now() RETURNING attempts`,
          [job.id],
        )
      ).rows[0]
      if (!claim) continue
      try {
        requireSafe(claim.attempts <= 3)
        await work(db, c, job)
        await db.query(
          "UPDATE maintenance_jobs SET status='succeeded',finished_at=now(),safe_error=NULL WHERE id=$1",
          [job.id],
        )
      } catch {
        await db.query(
          `UPDATE maintenance_jobs SET status=CASE WHEN attempts>=3 THEN 'failed' ELSE 'pending' END::job_status,
 due_at=now()+power(2,attempts)*interval '15 seconds',finished_at=CASE WHEN attempts>=3 THEN now() END,
 safe_error='Controle mislukt. Controleer configuratie en bereikbaarheid.' WHERE id=$1`,
          [job.id],
        )
      }
    } finally {
      await db.query("SELECT pg_advisory_unlock(hashtextextended($1,6))", [key])
    }
  }
}
