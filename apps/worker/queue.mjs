import { connect } from "../../scripts/platform-local.mjs"
import { install, coolingDown } from "../../scripts/install/worker.mjs"
import { sendInvite } from "../../scripts/send-invite.mjs"

// Failed steps remain on a running job until the installer exhausts its retry budget.
const due = `
 SELECT j.id,j.tenant_id,j.status,j.created_at
 FROM provisioning_jobs j JOIN tenants t ON t.id=j.tenant_id
 WHERE (j.status='pending' AND t.status='pending'
   OR j.status='running' AND t.status IN ('provisioning','setup')
   OR j.status='succeeded' AND t.status='setup' AND j.send_invitation AND EXISTS (
     SELECT FROM provisioning_steps WHERE job_id=j.id AND step='Uitnodiging' AND status IN ('pending','running')))
 AND NOT EXISTS (
   SELECT FROM provisioning_steps s WHERE s.job_id=j.id AND ${coolingDown})
 ORDER BY j.created_at,j.id`

async function invitation(db, job, send) {
  const tenant = job.tenant_id
  if (
    !(await db.query("SELECT pg_try_advisory_lock(hashtextextended($1,6)) AS locked", [tenant])).rows[0]
      .locked
  )
    return "busy"
  try {
    const claimed = await db.query(
      `UPDATE provisioning_steps SET status='running',started_at=now(),attempts=attempts+1
       WHERE job_id=$1 AND step='Uitnodiging' AND status IN ('pending','running') RETURNING attempts`,
      [job.id],
    )
    if (!claimed.rowCount) return "busy"
    // The onboarding API deduplicates automatic requests. Never re-send a revoked invite.
    let ok = false
    try {
      const prior = await db.query(
        "SELECT revoked_at FROM tenant_invitations WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT 1",
        [tenant],
      )
      if (prior.rowCount && !prior.rows[0].revoked_at) ok = true
      else if (claimed.rows[0].attempts <= 3) {
        await send(tenant)
        ok = true
      }
    } catch {
      // Delivery is separate from installation. Manual resend avoids duplicate e-mails.
    }
    await db.query(
      `UPDATE provisioning_steps SET status=$2,finished_at=now(),safe_error=$3
      WHERE job_id=$1 AND step='Uitnodiging'`,
      [
        job.id,
        ok ? "succeeded" : "failed",
        ok ? null : "Controleer de mailinstellingen en verstuur opnieuw via Uitnodigingen.",
      ],
    )
    return ok ? "invite_processed" : "invite_failed"
  } finally {
    await db.query("SELECT pg_advisory_unlock(hashtextextended($1,6))", [tenant])
  }
}

export async function poll(
  c,
  { log, signal, run = install, send = (id) => sendInvite(id, c.provider === "neon") },
) {
  const db = await connect(c.platform)
  let disconnected = false
  db.on("error", () => {
    disconnected = true
  })
  try {
    const jobs = (await db.query(due)).rows
    let processed = 0
    for (const job of jobs) {
      if (signal?.aborted || disconnected) break
      const tenant = job.tenant_id
      const started = Date.now()
      let result
      try {
        log("processing", { tenant, job: job.id, phase: job.status === "succeeded" ? "invite" : "install" })
        result =
          job.status === "succeeded"
            ? await invitation(db, job, send)
            : await run(c, tenant, { scheduled: true })
      } catch {
        result = "job_error"
      }
      log(result, { tenant, job: job.id, elapsedMs: Date.now() - started })
      if (result !== "busy") processed++
    }
    return { ready: jobs.length, processed }
  } finally {
    await db.end()
  }
}
