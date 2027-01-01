import { spawn } from "node:child_process"
import { once as onEvent } from "node:events"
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
      ["succeeded", "succeeded", "succeeded"],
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
    await testMaintenance(c, db, ids)
    console.log("OK · 0010 → 0011, doelcontrole, vergrendeling, onderbreking en selectief hervatten")
  } finally {
    await db.end()
  }
}

async function testMaintenance(c, db, ids) {
  const other = await connect(c.platform)
  const claim = async (id) =>
    (
      await db.query(
        "INSERT INTO maintenance_jobs(tenant_id,kind,slot,due_at) VALUES($1,'Gezondheid',clock_timestamp()-interval '2 hours',now()-interval '20 minutes') RETURNING id",
        [id],
      )
    ).rows[0].id
  const first = await claim(ids[0]),
    second = await claim(ids[1])
  const tracked = new Set([first, second])
  const seen = new Set(),
    logs = []
  let release
  const barrier = new Promise((resolve) => {
    release = resolve
  })
  let slow = false
  const work = async (client, config, job) => {
    if (!tracked.has(job.id)) return
    if (seen.has(job.id)) throw Error("duplicate")
    seen.add(job.id)
    if (job.id === second) release()
    else {
      let timer
      await Promise.race([
        barrier,
        new Promise((resolve) => {
          timer = setTimeout(() => {
            slow = true
            resolve()
          }, 3000)
        }),
      ])
      clearTimeout(timer)
    }
  }
  try {
    await tick(db, c, work, { log: (event, data) => logs.push({ event, data }) })
    assert.equal(slow, false)
    assert.equal(seen.size, 2)
    assert.ok(logs.some((x) => x.event === "backlog_error"))
    assert.ok(logs.some((x) => x.event === "maintenance_succeeded" && x.data.waitMs > 600000))
    const third = await claim(ids[0])
    let executions = 0
    const once = async (client, config, job) => {
      if (job.id === third) executions++
    }
    await Promise.all([tick(db, c, once), tick(other, c, once)])
    assert.equal(executions, 1)
    // An abandoned session holds the lock until its connection closes.
    const orphan = await claim(ids[1])
    const child = spawn(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
      import { connect } from "./scripts/platform-local.mjs"
      import { tick } from "./scripts/maintenance.mjs"
      process.once("message",async ({config,orphan})=>{
        const db=await connect(config.platform)
        await tick(db,config,async (_db,_c,job)=>{
          if(job.id===orphan){
            process.send("locked")
            await new Promise(()=>{})
          }
        })
      })
    `,
      ],
      {
        env: { PATH: process.env.PATH, HOME: process.env.HOME },
        stdio: ["ignore", "ignore", "ignore", "ipc"],
      },
    )
    const exited = onEvent(child, "exit")
    try {
      const locked = onEvent(child, "message", { signal: AbortSignal.timeout(10000) })
      child.send({
        config: { platform: c.platform, provider: c.provider, project: c.project, branch: c.branch },
        orphan,
      })
      assert.equal((await locked)[0], "locked")
      await tick(db, c, once)
      assert.equal(
        (await db.query("SELECT status FROM maintenance_jobs WHERE id=$1", [orphan])).rows[0].status,
        "running",
      )
    } finally {
      child.kill("SIGKILL")
      await exited
    }
    await tick(db, c, once)
    assert.deepEqual(
      (await db.query("SELECT status,attempts FROM maintenance_jobs WHERE id=$1", [orphan])).rows[0],
      { status: "succeeded", attempts: 2 },
    )
    const blocked = await claim(ids[1])
    await db.query("UPDATE tenants SET status='suspended' WHERE id=$1", [ids[1]])
    await tick(db, c, once)
    assert.equal(
      (await db.query("SELECT status FROM maintenance_jobs WHERE id=$1", [blocked])).rows[0].status,
      "cancelled",
    )
    await db.query("UPDATE tenants SET status='active' WHERE id=$1", [ids[1]])
    await perform(db, c, { kind: "Uitnodigingen opruimen" })
    await assert.rejects(perform(db, { ...c, provider: "neon" }, { kind: "Platformback-up" }))
    const { cycle } = await import("../apps/worker/maintenance.mjs")
    await cycle(c, { log: () => {} })
    assert.equal((await db.query("SELECT FROM platform_settings WHERE key='worker:maintenance'")).rowCount, 1)
    console.log(
      "OK · parallel onderhoud, twee workers, vrijgegeven sessieslot, hervatten, blokkering en achterstand",
    )
  } finally {
    await other.end()
  }
}
