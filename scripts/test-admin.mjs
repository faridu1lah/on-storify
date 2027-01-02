import { deploy } from "./prisma-deploy.mjs"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { once } from "node:events"
import { spawn } from "node:child_process"
import { createServer } from "node:net"
import { request } from "node:http"
import { setTimeout as wait } from "node:timers/promises"
import { URI } from "otpauth"
import { firstAdmin } from "./first-admin.mjs"
import { connect, localConfig } from "./platform-local.mjs"

const mail = mkdtempSync(tmpdir() + "/admin-mail-")
const { url } = localConfig()
const name = "admin_test_" + randomBytes(8).toString("hex")
const role = "platform_dev_app"
const admin = await connect(url("postgres", "postgres"))
let db,
  app,
  created = false
try {
  await admin.query("CREATE DATABASE " + name)
  created = true
  await admin.query(
    "REVOKE ALL ON DATABASE " + name + " FROM PUBLIC; GRANT CONNECT ON DATABASE " + name + " TO " + role,
  )
  db = await connect(url(name, "postgres"))
  await deploy("platform", url(name, "postgres"))
  await db.query(
    "GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO platform_dev_app; REVOKE ALL ON _prisma_migrations FROM platform_dev_app; REVOKE UPDATE, DELETE ON audit_logs FROM platform_dev_app; REVOKE DELETE ON tenants FROM platform_dev_app",
  )
  const master = randomBytes(32).toString("hex")
  const email = "test@example.test"
  const urlUnderTest = new URL(url(name, "postgres"))
  const create = (confirm, address = email) => firstAdmin(db, urlUnderTest, master, address, confirm)
  await assert.rejects(
    create(() => "invalid"),
    /2FA-code/,
  )
  assert.equal((await db.query("SELECT FROM platform_users")).rowCount, 0)
  let otp, password
  await create((uri, generated) => {
    otp = URI.parse(uri)
    password = generated
    return otp.generate()
  })
  const { encrypted_totp_secret: encrypted, last_totp_step } = (
    await db.query("SELECT * FROM platform_users WHERE email=$1", [email])
  ).rows[0]
  assert.ok(encrypted.startsWith("v1:") && !encrypted.includes(otp.secret.base32))
  assert.equal((await db.query("SELECT FROM audit_logs WHERE action='Beheerder aangemaakt'")).rowCount, 1)
  await assert.rejects(
    create(() => assert.fail()),
    /bestaat al/,
  )
  await assert.rejects(
    create(() => assert.fail(), "second@example.test"),
    /bestaat al/,
  )
  const server = createServer().listen(0, "127.0.0.1")
  await once(server, "listening")
  const { port } = server.address()
  server.close()
  const host = "admin.localhost:" + port
  app = spawn(
    process.execPath,
    ["../../node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
    {
      cwd: "apps/platform",
      stdio: "inherit",
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        PLATFORM_DOMAIN: "",
        DOMAIN_PROVIDER: "",
        VERCEL: "",
        NEXT_TELEMETRY_DISABLED: "1",
        LOCAL_MAIL_DIR: mail,
        PLATFORM_DATABASE_URL: url(name, role),
        PLATFORM_JWT_SECRET: master,
      },
    },
  )
  let cookie = ""
  function call(path, form, origin = "http://" + host) {
    return new Promise((resolve, reject) => {
      const req = request(
        {
          hostname: "127.0.0.1",
          port,
          path,
          method: form ? "POST" : "GET",
          headers: { host, origin, cookie, "content-type": "application/x-www-form-urlencoded" },
        },
        (res) => {
          let body = ""
          res.setEncoding("utf8")
          res.on("data", (chunk) => (body += chunk))
          res.on("end", () =>
            resolve({
              body,
              status: res.statusCode,
              location: res.headers.location?.replace("http://" + host, ""),
              token: res.headers["set-cookie"]?.[0],
            }),
          )
        },
      )
      req.on("error", reject)
      req.setTimeout(10000, () => req.destroy(Error("Timeout")))
      req.end(form ? new URLSearchParams(form).toString() : undefined)
    })
  }
  const post = async (form) => (await call("/manage", form)).location
  for (let i = 0; i < 100; i++) {
    try {
      if ((await call("/login")).status === 200) break
    } catch {}
    await wait(100)
  }
  assert.equal((await call("/")).location, "/login")
  assert.equal(await post({ action: "create" }), "/login")
  assert.equal((await call("/manage", {}, "http://other.localhost")).status, 403)
  const login = { action: "login", email, password }
  assert.equal(await post(login), "/login?error=invalid")
  for (let i = 1; i <= 7; i++)
    assert.equal(
      await post({ ...login, email: "none@example.test", password: "x".repeat(80) }),
      "/login?error=" + (i === 7 ? "limited" : "invalid"),
    )
  // The setup token is consumed. Use the next accepted time step for login.
  login.code = otp.generate({ timestamp: Math.max(Date.now(), (Number(last_totp_step) + 1) * 30000) })
  const response = await call("/manage", login)
  assert.equal(response.location, "/")
  assert.ok(response.token.includes("HttpOnly") && !response.token.includes("Domain="))
  cookie = response.token.split(";")[0]
  assert.equal(await post(login), "/login?error=invalid")
  async function check(path, needle) {
    const res = await call(path)
    assert.equal(res.status, 200, path)
    assert.ok(
      !res.body.includes("NEXT_HTTP_ERROR_FALLBACK") &&
        !res.body.includes("data-dgst=") &&
        res.body.replaceAll("<!-- -->", "").includes(needle),
      path,
    )
    assert.ok(!res.body.includes(encrypted))
  }
  await check("/", "Webshops per status")
  await check("/shops/new", "Webshop aanvragen")
  const shop = {
    action: "create",
    name: "Testwinkel",
    slug: "winkel",
    owner_name: "Test eigenaar",
    owner_email: "shop@example.test",
    hostname: "Winkel.Example.test.",
    default_locale: "nl",
    currency: "EUR",
    request_key: randomUUID(),
    invite: "on",
    samples: "on",
  }
  for (const invalid of [
    { slug: "Admin" },
    { hostname: "." },
    { hostname: "a.localhost" },
    { owner_email: "fout" },
    { default_locale: "zz" },
    { currency: "ABC" },
  ]) {
    assert.match(await post({ ...shop, ...invalid }), /error=invalid/)
  }
  const result = await post(shop)
  assert.match(result, /^\/shops\/[a-f0-9-]+\?saved=1$/)
  const path = result.split("?")[0],
    id = path.split("/")[2]
  for (const fields of [
    { slug: "andere", hostname: "" },
    { slug: "andere", request_key: randomUUID() },
    { hostname: "", request_key: randomUUID() },
  ]) {
    assert.match(await post({ ...shop, ...fields }), /error=duplicate/)
  }
  assert.equal((await db.query("SELECT * FROM tenants")).rowCount, 1)
  assert.equal(
    (await db.query("SELECT * FROM provisioning_jobs WHERE sample_products AND send_invitation")).rowCount,
    1,
  )
  await db.query(
    "INSERT INTO provisioning_steps(job_id,step,status,started_at,attempts,safe_error) SELECT id,'Bereikbaarheid','failed',now(),3,'Controleer de storefront en het subdomein.' FROM provisioning_jobs",
  )
  await check("/jobs", "Controleer de storefront en het subdomein.")
  for (const [oldPath, newPath] of [
    ["/webshops/nieuw", "/shops/new"],
    ["/webshops?status=active", "/shops?status=active"],
    ["/webshops/" + id + "/domeinen", path + "/domains"],
    ["/taken", "/jobs"],
  ]) {
    const moved = await call(oldPath)
    assert.equal(moved.status, 308)
    assert.equal(moved.location, newPath)
  }
  await check(path, "Bereikbaarheid")
  for (const page of [
    "shops",
    "domains",
    "verifications",
    "databases",
    "migrations",
    "jobs",
    "system",
    "users",
    "activity",
    "settings",
    "invitations",
  ])
    await check("/" + page, "Superadmin")
  for (const tab of [
    "overview",
    "domains",
    "databases",
    "settings",
    "activity",
    "invitations",
    "features",
  ])
    await check(path + "/" + tab, "Testwinkel")
  await db.query(
    "INSERT INTO tenants(name,slug,owner_email) SELECT 'Demo'||n,'demo'||n,'demo@example.test' FROM generate_series(1,11)n",
  )
  await check("/shops?sort=name&page=2", "pagina 2 van 2")
  await check("/shops?q=winkel.example.test&status=pending", "Testwinkel")
  await check("/shops?q=winkel&status=active", "Geen webshops gevonden")
  assert.match(await post({ id, action: "active" }), /error=invalid/)
  assert.equal(await post({ ...shop, id, action: "edit", name: "Aangepast" }), result)
  assert.equal(await post({ id, action: "features", reviews: "on" }), result)
  for (const status of ["provisioning", "setup"])
    await db.query("UPDATE tenants SET status=$1 WHERE id=$2", [status, id])
  await db.query(
    "UPDATE tenant_domains SET status='active',is_primary=true,verified_at=now() WHERE tenant_id=$1 AND type='subdomain'",
    [id],
  )
  for (let n = 0; n < 2; n++) {
    assert.equal(await post({ action: "invite", id }), path + "/invitations?saved=1")
    await check(path + "/invitations", "Opnieuw versturen")
  }
  const invites = (await db.query("SELECT * FROM tenant_invitations ORDER BY created_at")).rows
  assert.equal(invites.length, 2)
  await check(path + "/invitations", "Testmail openen")
  await check("/local-mail/" + invites[1].id, "Webshop activeren")
  assert.ok(
    invites[0].revoked_at && !invites[1].revoked_at && invites[0].token_hash !== invites[1].token_hash,
  )
  assert.ok(
    readFileSync(mail + "/" + invites[1].id + ".eml", "utf8").includes(
      "http://winkel.localhost:3000/activate#",
    ),
  )
  await db.query("UPDATE tenants SET status='active' WHERE id=$1", [id])
  await db.query(
    "INSERT INTO tenant_databases(tenant_id,provider,project_id,branch_id,database_name,database_role,encrypted_connection_url,schema_version,status) VALUES($1,'docker','test','local','testshop','testrole','fixture','0010','active')",
    [id],
  )
  assert.equal(await post({ action: "migrate", id }), "/migrations?saved=1")
  assert.match(await post({ action: "migrate", id }), /error=invalid/)
  const run = (
    await db.query(
      "UPDATE migration_runs SET status='failed',safe_error='Testfout' WHERE tenant_id=$1 RETURNING id",
      [id],
    )
  ).rows[0].id
  await check("/migrations", "Hervatten")
  await check("/migrations", "Testfout")
  assert.equal(await post({ action: "retryMigration", id, run }), "/migrations?saved=1")
  assert.equal(
    (await db.query("SELECT status FROM migration_runs WHERE id=$1", [run])).rows[0].status,
    "pending",
  )
  const maintenance = (
    await db.query(
      "INSERT INTO maintenance_jobs(tenant_id,kind,slot,status,attempts) VALUES($1,'Winkelmail',now(),'failed',3) RETURNING id",
      [id],
    )
  ).rows[0].id
  await check("/jobs", "Winkelmail")
  await check("/jobs","Wacht op de eerste onderhoudsronde")
  await db.query("INSERT INTO platform_settings(key,value,updated_at) VALUES('worker:maintenance','{}',now()-interval '6 minutes')")
  await check("/jobs","Al vijf minuten geen voltooide ronde")
  assert.equal(await post({ action: "retryMaintenance", job: maintenance }), "/jobs?saved=1")
  assert.match(await post({ action: "retryMaintenance", job: maintenance }), /error=invalid/)
  assert.equal(
    (await db.query("SELECT FROM audit_logs WHERE action='Onderhoud hervat' AND tenant_id=$1", [id]))
      .rowCount,
    1,
  )
  for (const action of ["suspended", "active"]) {
    assert.equal(await post({ id, action }), result)
    assert.equal((await db.query("SELECT status FROM tenants WHERE id=$1", [id])).rows[0].status, action)
  }
  const domainPost = async (operation, fields = {}) =>
    assert.equal(await post({ action: "domain", id, operation, ...fields }), path + "/domains?saved=1")
  await db.query(
    "UPDATE tenant_domains SET status='active',is_primary=true,verified_at=now() WHERE tenant_id=$1 AND type='subdomain'",
    [id],
  )
  await domainPost("add", { hostname: "super.demo.localhost" })
  const [{ id: domainId, verification_data }] = (
    await db.query("SELECT id,verification_data FROM tenant_domains WHERE hostname='super.demo.localhost'")
  ).rows
  await check(path + "/domains", "TXT simuleren")
  for (const operation of ["txt", "dns", "ssl", "primary", "remove"])
    await domainPost(operation, { domainId, value: verification_data.token })
  assert.equal(
    (await db.query("SELECT hostname FROM tenant_domains WHERE tenant_id=$1 AND is_primary", [id])).rows[0]
      .hostname,
    "winkel.localhost",
  )
  const archive = { id, action: "archived", confirm: "winkel" }
  assert.match(await post(archive), /error=invalid/)
  assert.equal(await post({ ...archive, archive: "on" }), result)
  assert.match(await post({ ...shop, id, action: "edit" }), /error=invalid/)
  assert.equal((await db.query("SELECT * FROM provisioning_jobs WHERE status='cancelled'")).rowCount, 1)
  assert.equal(
    (await db.query("SELECT * FROM audit_logs WHERE tenant_id=$1 AND actor_id IS NOT NULL", [id])).rowCount,
    20,
  )
  assert.deepEqual(
    (
      await db.query(
        "SELECT action FROM audit_logs WHERE tenant_id=$1 AND action LIKE 'Migratie %' ORDER BY created_at",
        [id],
      )
    ).rows.map((r) => r.action),
    ["Migratie gepland", "Migratie hervat"],
  )
  await db.query("UPDATE platform_users SET role='support'")
  assert.equal((await call("/")).location, "/login")
  await db.query("UPDATE platform_users SET role='superadmin'")
  assert.equal(await post({ action: "revoke" }), "/login")
  assert.equal((await call("/")).location, "/login")
  console.log("OK · superadmin, 2FA, autorisatie, navigatie, validatie, beheer en audit")
} finally {
  if (app?.pid && app.exitCode === null) {
    app.kill("SIGTERM")
    await once(app, "exit")
  }
  await db?.end()
  if (created) await admin.query("DROP DATABASE " + name + " WITH (FORCE)")
  rmSync(mail, { recursive: true, force: true })
  await admin.end()
}
