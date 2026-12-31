import { setTimeout as wait } from "node:timers/promises"
import { connect, encrypt } from "../platform-local.mjs"
import { registrationFor } from "../../apps/platform/lib/registration.mjs"
import { target, requireSafe, createDatabase, permissions } from "./provider.mjs"
import { migrate } from "./migrate.mjs"
import { seed } from "./seed.mjs"
import { identity, reachable } from "./health.mjs"

async function transaction(db, fn) {
  await db.query("BEGIN")
  try {
    await fn()
    await db.query("COMMIT")
  } catch (error) {
    await db.query("ROLLBACK")
    throw error
  }
}
function matchTarget(rows, c, t) {
  const [r] = rows
  requireSafe(
    rows.length === 1 &&
      r.provider === c.provider &&
      r.project_id === c.project &&
      r.branch_id === c.branch &&
      r.database_name === t.name &&
      r.database_role === t.role &&
      r.status !== "disabled",
  )
}
async function reserve(db, c, t, s) {
  const existing = await db.query("SELECT * FROM tenant_databases WHERE tenant_id=$1", [s.id])
  if (existing.rowCount) {
    matchTarget(existing.rows, c, t)
    return false
  }
  const admin = await connect(c.admin)
  try {
    requireSafe(
      !(
        await admin.query(
          "SELECT FROM pg_database WHERE datname=$1 UNION ALL SELECT FROM pg_roles WHERE rolname=$2",
          [t.name, t.role],
        )
      ).rowCount,
    )
  } finally {
    await admin.end()
  }
  await db.query(
    "INSERT INTO tenant_databases(tenant_id,provider,project_id,branch_id,database_name,database_role,encrypted_connection_url,schema_version,status) VALUES($1,$2,$3,$4,$5,$6,$7,'—','pending')",
    [s.id, c.provider, c.project, c.branch, t.name, t.role, encrypt(t.app, c.key, s.id, "v1")],
  )
  return true
}

export const coolingDown = `s.status='failed'
  AND s.finished_at + CASE WHEN s.attempts=1 THEN interval '15 seconds' ELSE interval '60 seconds' END > now()`

export async function install(
  c,
  id,
  { scheduled = false, retry = false, after = () => {}, delay = 1500 } = {},
) {
  const t = target(c, id)
  const db = await connect(c.platform)
  // An idle lock connection can disappear during Prisma or an external request.
  // Stop before the next step so another worker can resume from the database.
  let lost = false
  db.on("error", () => {
    lost = true
  })
  const query = (sql, args) => db.query(sql, args)
  const audit = (result) =>
    query("INSERT INTO audit_logs(tenant_id,action,target,result) VALUES($1,'Installatie',$2,$3)", [
      id,
      t.name,
      result,
    ])
  try {
    if (!(await query("SELECT pg_try_advisory_lock(hashtextextended($1,6)) AS locked", [id])).rows[0].locked)
      return "busy"
    if (
      scheduled &&
      (
        await query(
          `SELECT FROM provisioning_steps s JOIN provisioning_jobs j ON j.id=s.job_id
       WHERE j.tenant_id=$1 AND j.status='running' AND ${coolingDown}`,
          [id],
        )
      ).rowCount
    )
      return "deferred"
    let s
    await transaction(db, async () => {
      const rows = (
        await query(
          "SELECT t.*,j.id AS job,j.request_key,j.status AS state,j.sample_products,j.send_invitation FROM tenants t JOIN provisioning_jobs j ON j.tenant_id=t.id WHERE t.id=$1 AND j.status!='cancelled' FOR UPDATE OF t,j",
          [id],
        )
      ).rows
      requireSafe(rows.length === 1)
      s = rows[0]
      if (s.state === "succeeded") return
      requireSafe(
        (s.status === "pending" && s.state === "pending") ||
          (s.state === "running" && ["provisioning", "setup"].includes(s.status)) ||
          (retry && s.status === "failed" && s.state === "failed"),
      )
      const resources = await query("SELECT * FROM tenant_databases WHERE tenant_id=$1 FOR UPDATE", [id])
      if (resources.rowCount) matchTarget(resources.rows, c, t)
      else
        requireSafe(
          !(
            await query(
              "SELECT FROM provisioning_steps WHERE job_id=$1 AND step='Database' AND status='succeeded'",
              [s.job],
            )
          ).rowCount,
        )
      if (s.status !== "setup") await query("UPDATE tenants SET status='provisioning' WHERE id=$1", [id])
      await query(
        "UPDATE provisioning_jobs SET status='running',started_at=coalesce(started_at,now()),finished_at=null,safe_error=null WHERE id=$1",
        [s.job],
      )
      await audit("Gestart")
    })
    if (s.state === "succeeded") return "succeeded"
    s.host = s.slug + "." + c.domain
    s.origin = c.provider === "docker" ? "http://" + s.host + ":" + c.port : "https://" + s.host
    const steps = [
      [
        "Aanvraag",
        async () => {
          const { rows } = await query("SELECT hostname,type FROM tenant_domains WHERE tenant_id=$1", [id])
          const custom = rows.filter((d) => d.type === "custom")
          requireSafe(
            rows.length === 1 + custom.length &&
              custom.length <= 1 &&
              rows.some((d) => d.type === "subdomain" && d.hostname === s.host),
          )
          const data = registrationFor(c.domain).parse({ ...s, hostname: custom[0]?.hostname || "" })
          requireSafe(data.slug === s.slug && data.hostname === (custom[0]?.hostname || ""))
        },
      ],
      [
        "Database",
        async () => {
          const first = await reserve(db, c, t, s)
          await createDatabase(c, t, first)
        },
      ],
      [
        "Prisma",
        async () => {
          await migrate(t)
          await query(
            "UPDATE tenant_databases SET schema_version='0011',last_migrated_at=now() WHERE tenant_id=$1",
            [id],
          )
        },
      ],
      ["Rechten", () => permissions(t)],
      ["Startgegevens", () => seed(t, s)],
      ["Identiteit", () => identity(t, s)],
      [
        "Bereikbaarheid",
        async () => {
          await identity(t, s)
          await transaction(db, async () => {
            await query("UPDATE tenant_databases SET status='active' WHERE tenant_id=$1", [id])
            await query(
              "UPDATE tenant_domains SET is_primary=true,status='active',verified_at=now() WHERE tenant_id=$1 AND type='subdomain' AND hostname=$2",
              [id, s.host],
            )
            await query("UPDATE tenants SET status='setup' WHERE id=$1", [id])
          })
          await reachable(db, s)
        },
      ],
    ]
    for (const [step, work] of steps) {
      requireSafe(!lost)
      const params = [s.job, step]
      const done = (
        await query(
          "SELECT FROM provisioning_steps WHERE job_id=$1 AND step=$2 AND status='succeeded'",
          params,
        )
      ).rowCount
      if (done) continue
      for (let attempt = 1; attempt <= 3; attempt++) {
        const recorded = await query(
          "INSERT INTO provisioning_steps(job_id,step,status,started_at,attempts) VALUES($1,$2,'running',now(),1) ON CONFLICT(job_id,step) DO UPDATE SET status='running',attempts=provisioning_steps.attempts+1,started_at=now(),finished_at=null,safe_error=null RETURNING attempts",
          params,
        )
        try {
          await work()
          await after(step)
          await query(
            "UPDATE provisioning_steps SET status='succeeded',finished_at=now() WHERE job_id=$1 AND step=$2",
            params,
          )
          break
        } catch (error) {
          const exhausted =
            step === "Aanvraag" || (scheduled ? recorded.rows[0].attempts >= 3 : attempt === 3)
          const message =
            step === "Bereikbaarheid"
              ? "Controleer de storefront en het subdomein."
              : step + " mislukt. Controleer configuratie en rechten."
          await transaction(db, async () => {
            await query(
              "UPDATE provisioning_steps SET status='failed',finished_at=now(),safe_error=$3 WHERE job_id=$1 AND step=$2",
              [...params, message],
            )
            if (exhausted) {
              await query(
                "UPDATE provisioning_jobs SET status='failed',finished_at=now(),safe_error=$2 WHERE id=$1",
                [s.job, message],
              )
              await query("UPDATE tenants SET status='failed' WHERE id=$1", [id])
              await query("UPDATE tenant_databases SET status='failed' WHERE tenant_id=$1", [id])
              await query(
                "UPDATE tenant_domains SET status='pending',is_primary=false,verified_at=null WHERE tenant_id=$1 AND type='subdomain'",
                [id],
              )
              await audit(message)
            }
          })
          if (exhausted) throw new Error(message, { cause: error })
          if (scheduled) return "deferred"
          await wait(attempt * delay)
        }
      }
    }
    await transaction(db, async () => {
      await query("UPDATE provisioning_jobs SET status='succeeded',finished_at=now() WHERE id=$1", [s.job])
      if (scheduled && s.send_invitation) {
        await query(
          "INSERT INTO provisioning_steps(job_id,step,status) VALUES($1,'Uitnodiging','pending') ON CONFLICT DO NOTHING",
          [s.job],
        )
      }
      await audit("Geslaagd")
    })
    return "succeeded"
  } finally {
    await db.end()
  }
}
