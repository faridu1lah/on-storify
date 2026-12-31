import { randomUUID, createHash } from "node:crypto"
import { readFileSync, readdirSync } from "node:fs"
import { version, checksum } from "../apps/platform/lib/release.mjs"
import { neonDatabase, target, requireSafe, withTarget } from "./install/provider.mjs"
import { migrate } from "./install/migrate.mjs"
import { localConfig } from "./platform-local.mjs"

export async function destination(db, c, id) {
  const t = target(c, id)
  const {
    rows: [r],
  } = await db.query(
    `SELECT d.*,t.slug FROM tenant_databases d JOIN tenants t ON t.id=d.tenant_id
 WHERE d.tenant_id=$1 AND d.status='active' AND t.status IN ('active','setup','suspended')`,
    [id],
  )
  requireSafe(
    ["docker", "neon"].includes(c.provider) &&
      r?.provider === c.provider &&
      r.project_id === c.project &&
      r.branch_id === c.branch,
  )
  const demo = new Map([
    ["nangarwear", "tenant_a_dev"],
    ["testshop", "tenant_b_dev"],
  ]).get(r.slug)
  if (c.provider === "docker" && demo === r.database_name && c.project === "on-storify-dev") {
    const { url } = localConfig()
    Object.assign(t, { name: demo, role: demo + "_app", direct: url(demo, "postgres"), app: url(demo) })
  }
  requireSafe(t.name === r.database_name && t.role === r.database_role)
  if (c.provider === "neon") await neonDatabase(c, t.name, false, fetch, false)
  await withTarget(t, async (client) => {
    const { rows } = await client.query("SELECT id FROM company")
    requireSafe(rows.length === 1 && (t.name === demo || rows[0].id === id))
  })
  return t
}

export async function history(t) {
  const root = "database/tenant/migrations/"
  const names = readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort()
  const hash = (name) =>
    createHash("sha256")
      .update(readFileSync(root + name + "/migration.sql"))
      .digest("hex")
  requireSafe(names.at(-1).startsWith(version + "_") && hash(names.at(-1)) === checksum)
  return withTarget(t, async (client) => {
    const { rows } = await client.query(
      "SELECT migration_name,checksum,finished_at FROM _prisma_migrations WHERE rolled_back_at IS NULL ORDER BY migration_name",
    )
    requireSafe(
      rows.length > 0 &&
        rows.every((r, i) => r.finished_at && r.migration_name === names[i] && r.checksum === hash(names[i])),
    )
    return rows.at(-1).migration_name.split("_")[0]
  })
}

export async function enqueue(db, c, ids) {
  requireSafe(ids.length > 0 && new Set(ids).size === ids.length)
  requireSafe(
    !(
      await db.query(
        "SELECT FROM migration_runs WHERE tenant_id=ANY($1::uuid[]) AND version=$2 AND status='failed'",
        [ids, version],
      )
    ).rowCount,
  )
  for (const id of ids) await destination(db, c, id)
  const batch = randomUUID()
  await db.query(
    `INSERT INTO migration_runs(tenant_id,batch_id,position,status,version,checksum)
 SELECT id,$2,n,'pending',$3,$4 FROM unnest($1::uuid[]) WITH ORDINALITY AS targets(id,n)`,
    [ids, batch, version, checksum],
  )
  return batch
}

export async function resume(db, id) {
  const r = await db.query(
    `UPDATE migration_runs SET status='pending',due_at=now(),finished_at=NULL,safe_error=NULL,attempts=0
 WHERE id=$1 AND status='failed' AND version=$2 AND checksum=$3 RETURNING batch_id`,
    [id, version, checksum],
  )
  requireSafe(r.rowCount === 1)
  return r.rows[0].batch_id
}

export async function runBatch(db, c, batch) {
  const jobs = (await db.query("SELECT * FROM migration_runs WHERE batch_id=$1 ORDER BY position", [batch]))
    .rows
  requireSafe(jobs.length)
  for (const job of jobs) {
    const id = job.tenant_id
    if (job.status === "succeeded") continue
    if (!(await db.query("SELECT pg_try_advisory_lock(hashtextextended($1,6)) ok", [id])).rows[0].ok) break
    try {
      const claim = (
        await db.query(
          `UPDATE migration_runs SET status='running',attempts=attempts+1,safe_error=NULL
 WHERE id=$1 AND status IN ('pending','running') AND due_at<=now() RETURNING attempts`,
          [job.id],
        )
      ).rows[0]
      if (!claim) break
      let step = "Doel"
      const checkpoint = async (name) => {
        step = name
        await db.query("UPDATE migration_runs SET checkpoint=$2 WHERE id=$1", [job.id, name])
      }
      try {
        requireSafe(job.version === version && job.checksum === checksum && claim.attempts <= 3)
        const t = await destination(db, c, id)
        await checkpoint("Historie")
        const current = await history(t)
        await db.query(
          "UPDATE tenant_databases SET schema_version=$2 WHERE tenant_id=$1 AND status='active'",
          [id, current],
        )
        if (current !== version) {
          await checkpoint("Deploy")
          await migrate(t)
        }
        await checkpoint("Controle")
        requireSafe((await history(t)) === version)
        await withTarget(t, (client) => client.query("SELECT payment_provider_id FROM orders LIMIT 0"), true)
        const finished = await db.query(
          `WITH updated AS (UPDATE tenant_databases SET schema_version=$2,last_migrated_at=now()
 WHERE tenant_id=$1 AND status='active' RETURNING tenant_id)
 UPDATE migration_runs SET status='succeeded',checkpoint='Gereed',finished_at=now() WHERE id=$3 AND tenant_id IN (SELECT tenant_id FROM updated)`,
          [id, version, job.id],
        )
        requireSafe(finished.rowCount === 1)
      } catch (error) {
        const retry =
          claim.attempts < 3 &&
          ["ETIMEDOUT", "ECONNRESET", "ECONNREFUSED", "55P03", "57P03", "40001"].includes(error.code)
        await db.query(
          `UPDATE migration_runs SET status=$2, safe_error=$3,
 due_at=now()+power(2,attempts)*interval '15 seconds',finished_at=CASE WHEN NOT $4 THEN now() END WHERE id=$1`,
          [
            job.id,
            retry ? "pending" : "failed",
            step + " mislukt. Controleer doel en migratiehistorie.",
            retry,
          ],
        )
        break
      }
    } finally {
      await db.query("SELECT pg_advisory_unlock(hashtextextended($1,6))", [id])
    }
  }
  return (
    await db.query(
      "SELECT id,tenant_id,version,status,attempts,checkpoint,safe_error FROM migration_runs WHERE batch_id=$1 ORDER BY position",
      [batch],
    )
  ).rows
}
