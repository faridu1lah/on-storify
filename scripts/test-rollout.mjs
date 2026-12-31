import { tick, perform } from "./maintenance.mjs"
import assert from "node:assert/strict"
import { connect } from "./platform-local.mjs"
import { target, withTarget } from "./install/provider.mjs"
import { enqueue, history, resume, runBatch } from "./rollout.mjs"
export async function testRollout(c, admin) {
  assert.equal(c.project, "test")
  const db = await connect(c.platform)
  try {
    const ids = (
      await db.query("SELECT id FROM tenants WHERE slug IN ('blank','sample') ORDER BY slug")
    ).rows.map((r) => r.id)
    assert.equal(ids.length, 2)
    await assert.rejects(enqueue(db, { ...c, branch: "wrong" }, ids))
    for (const id of ids) {
      const t = target(c, id)
      assert.equal(await history(t), "0011")
      // Reconstruct the prior release exclusively on these disposable test installations.
      await withTarget(t, (client) =>
        client.query(
          "BEGIN; DROP INDEX orders_payment_lookup; DELETE FROM _prisma_migrations WHERE migration_name='0011_order_payment_lookup'; COMMIT",
        ),
      )
      assert.equal(await history(t), "0010")
    }
    const batch = await enqueue(db, c, ids)
    await assert.rejects(enqueue(db, c, ids), { code: "23505" })
    await admin.query("SELECT pg_advisory_lock(hashtextextended($1,6))", [ids[0]])
    try {
      assert.deepEqual(
        (await runBatch(db, c, batch)).map((r) => r.status),
        ["pending", "pending"],
      )
    } finally {
      await admin.query("SELECT pg_advisory_unlock(hashtextextended($1,6))", [ids[0]])
    }
    await db.query("UPDATE migration_runs SET status='running',attempts=1 WHERE batch_id=$1 AND position=1", [
      batch,
    ])
    await db.query("UPDATE tenant_databases SET branch_id='blocked' WHERE tenant_id=$1", [ids[1]])
    const report = await runBatch(db, c, batch)
    assert.deepEqual(
      report.map((r) => r.status),
      ["succeeded", "failed"],
    )
    assert.equal(report[0].attempts, 2)
    assert.equal(await history(target(c, ids[1])), "0010")
    await db.query("UPDATE tenant_databases SET branch_id='local' WHERE tenant_id=$1", [ids[1]])
    await resume(db, report[1].id)
    const done = await runBatch(db, c, batch)
    assert.deepEqual(
      done.map((r) => r.status),
      ["succeeded", "succeeded"],
    )
    assert.equal(done[0].attempts, 2)
    assert.equal(await history(target(c, ids[1])), "0011")
    const work = async (db, c, job) => {
      if (job.tenant_id === ids[0]) return perform(db, c, job)
      if (job.kind === "Gezondheid" && job.tenant_id === ids[1]) throw Error("offline")
    }
    await tick(db, c, work)
    const result = async (id) =>
      (await db.query("SELECT * FROM maintenance_jobs WHERE tenant_id=$1 ORDER BY kind", [id])).rows
    assert.deepEqual(
      (await result(ids[0])).map((j) => j.status),
      ["succeeded", "succeeded"],
    )
    const retry = (await result(ids[1])).find((j) => j.kind === "Gezondheid")
    assert.equal(retry.status, "pending")
    assert.ok(retry.due_at > retry.started_at)
    for (let i = 0; i < 3; i++) {
      await db.query("UPDATE maintenance_jobs SET due_at=now() WHERE id=$1", [retry.id])
      await tick(db, c, work)
    }
    const failed = (await result(ids[1])).find((j) => j.id === retry.id)
    assert.equal(failed.status, "failed")
    assert.equal(failed.attempts, 3)
    assert.ok(!failed.safe_error.includes("offline"))
    console.log("OK · 0010 → 0011, doelcontrole, vergrendeling, onderbreking en selectief hervatten")
  } finally {
    await db.end()
  }
}
