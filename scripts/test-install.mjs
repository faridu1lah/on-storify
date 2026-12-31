import {testOnboarding} from "./test-onboarding.mjs"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { connect } from "./platform-local.mjs"
import { target, withTarget, neonDatabase } from "./install/provider.mjs"
import { install } from "./install/worker.mjs"

export async function testInstall({ mail,issue,platform, admin, url, key, port, call, dbs, roles }) {
  await admin.query("GRANT CONNECT ON DATABASE " + platform.name + " TO platform_dev_app")
  await platform.db.query(
    "GRANT SELECT, INSERT, UPDATE ON tenants, tenant_domains, tenant_databases, provisioning_jobs, provisioning_steps, migration_runs, maintenance_jobs TO platform_dev_app; GRANT SELECT, INSERT ON audit_logs TO platform_dev_app",
  )
  const c = {
    platform: url(platform.name, "platform_dev_app"),
    admin: url("postgres", "postgres"),
    domain: "localhost",
    provider: "docker",
    project: "test",
    branch: "local",
    key,
    port,
  }
  const q = (text, args) => platform.db.query(text, args)
  for (const sample of [false, true]) {
    const id = randomUUID(),
      slug = sample ? "sample" : "blank",
      t = target(c, id)
    assert.equal(
      (
        await admin.query(
          "SELECT FROM pg_database WHERE datname=$1 UNION ALL SELECT FROM pg_roles WHERE rolname=$2",
          [t.name, t.role],
        )
      ).rowCount,
      0,
    )
    roles.push(t.role)
    dbs.push(t.name)
    await q(
      "INSERT INTO tenants(id,slug,name,owner_name,owner_email,default_locale,currency) VALUES($1,$2,'Nieuwe winkel','Demo eigenaar','new@example.test','nl','USD')",
      [id, slug],
    )
    await q(
      "INSERT INTO tenant_domains(tenant_id,hostname,type) VALUES($1,$2,'subdomain'),($1,$3,'custom')",
      [id, slug + ".localhost", slug + ".example.test"],
    )
    await q(
      "INSERT INTO provisioning_jobs(tenant_id,request_key,sample_products,send_invitation) VALUES($1,$2,$3,true)",
      [id, randomUUID(), sample],
    )
    const options = {
      delay: 1,
      after: async (step) => {
        if (step === "Database" && timeouts++ === 0) {
          assert.equal(await install(c, id), "busy")
          throw Error("provider timeout")
        }
        if (step === "Startgegevens" && sample) throw Error("private test error")
      },
    }
    let timeouts = 0
    if (sample) {
      await assert.rejects(install(c, id, options), /Startgegevens/)
      const failure = (
        await q(
          "SELECT t.status,j.safe_error FROM tenants t JOIN provisioning_jobs j ON j.tenant_id=t.id WHERE t.id=$1",
          [id],
        )
      ).rows[0]
      assert.equal(failure.status, "failed")
      assert.ok(!failure.safe_error.includes("private"))
      assert.equal((await call(slug, "/login")).code, 404)
    }
    if (sample) {
      await assert.rejects(
        install(c, id, {
          retry: true,
          delay: 1,
          after: (step) => {
            if (step === "Bereikbaarheid") throw Error("timeout")
          },
        }),
        /storefront/,
      )
      assert.equal((await call(slug, "/login")).code, 404)
    }
    const result = await install(c, id, sample ? { retry: true, delay: 1 } : options)
    assert.equal(result, "succeeded")
    assert.equal(await install(c, id), "succeeded")
    assert.equal((await call(slug, "/login")).code, 200)
    assert.equal((await call(slug, "/")).code, 503)
    assert.equal(
      (await q("SELECT FROM tenant_domains WHERE tenant_id=$1 AND status='pending' AND type='custom'", [id]))
        .rowCount,
      1,
    )
    assert.equal((await q("SELECT FROM tenant_invitations WHERE tenant_id=$1", [id])).rowCount, 0)
    assert.equal(
      (
        await q(
          "SELECT FROM provisioning_steps s JOIN provisioning_jobs j ON j.id=s.job_id WHERE tenant_id=$1 AND step='Database' AND attempts=2",
          [id],
        )
      ).rowCount,
      1,
    )
    assert.equal(
      (
        await q(
          "SELECT FROM tenant_databases WHERE tenant_id=$1 AND status='active' AND encrypted_connection_url LIKE 'v1:%'",
          [id],
        )
      ).rowCount,
      1,
    )
    await withTarget(
      t,
      async (db) => {
        assert.equal(
          (
            await db.query(
              "SELECT FROM company WHERE name='Nieuwe winkel' AND currency='USD' AND default_language='nl'",
            )
          ).rowCount,
          1,
        )
        for (const [table, count] of [
          ["products", sample ? 2 : 0],
          ["users", 0],
          ["menus", 2],
          ["custom_pages", 2],
          ["orders", 0],
        ])
          assert.equal((await db.query("SELECT FROM " + table)).rowCount, count)
        await assert.rejects(db.query("CREATE TABLE forbidden(x int)"), { code: "42501" })
        await assert.rejects(db.query("SELECT * FROM _prisma_migrations"), { code: "42501" })
      },
      true,
    )
    const wrong = new URL(t.app)
    wrong.pathname = "/" + platform.name
    await assert.rejects(connect(wrong.href), { code: "42501" })
    await assert.rejects(withTarget({ ...t, direct: c.admin }, () => {}))
    await testOnboarding({id,slug,call,q,port,mail,issue,custom:sample})
  }
  const {testRollout}=await import("./test-rollout.mjs")
  await testRollout(c,platform.db)
  const invalid = randomUUID()
  await q(
    "INSERT INTO tenants(id,slug,name,owner_name,owner_email) VALUES($1,'invalid','Shop','Demo','invalid')",
    [invalid],
  )
  await q("INSERT INTO tenant_domains(tenant_id,hostname,type) VALUES($1,'invalid.localhost','subdomain')", [
    invalid,
  ])
  await q("INSERT INTO provisioning_jobs(tenant_id,request_key) VALUES($1,$2)", [invalid, randomUUID()])
  await assert.rejects(install(c, invalid), /Aanvraag/)
  assert.equal((await q("SELECT FROM tenant_databases WHERE tenant_id=$1", [invalid])).rowCount, 0)
  const fake = { project: "test", branch: "br-test", admin: "postgres://owner@ep-test.example.neon.tech/db" }
  let records = [],
    posts = 0
  async function send(path, opts) {
    if (path.endsWith("/endpoints"))
      return Response.json({ endpoints: [{ host: "ep-test.example.neon.tech", type: "read_write" }] })
    if (opts.method === "POST") {
      posts++
      records.push(JSON.parse(opts.body).database)
      throw Error("timeout")
    }
    return Response.json({ databases: records })
  }
  await assert.rejects(neonDatabase(fake, "test", false, send, false))
  assert.equal(posts, 0)
  await assert.rejects(neonDatabase(fake, "test", true, send), /timeout/)
  await neonDatabase(fake, "test", false, send)
  assert.equal(posts, 1)
  records[0].owner_name = "other"
  await assert.rejects(neonDatabase(fake, "test", false, send))
  console.log("OK · installatie, doelcontrole, isolatie, hervatten, lege shop, voorbeelden en Neon-simulatie")
}
