import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { once } from "node:events"
import { spawn } from "node:child_process"
import { createServer } from "node:net"
import { request } from "node:http"
import { setTimeout as wait } from "node:timers/promises"
import bcrypt from "bcryptjs"
import { enroll } from "../apps/platform/lib/otp.mjs"
import { connect, localConfig } from "./platform-local.mjs"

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
  for (const migration of ["0001_platform", "0002_suspended_callbacks", "0003_superadmin"]) {
    await db.query(readFileSync("database/platform/migrations/" + migration + "/migration.sql", "utf8"))
  }
  await db.query(
    "GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO platform_dev_app; REVOKE UPDATE, DELETE ON audit_logs FROM platform_dev_app; REVOKE DELETE ON tenants FROM platform_dev_app",
  )
  const master = randomBytes(32).toString("hex")
  const email = "test@example.test",
    password = randomUUID()
  const { otp, encrypted } = enroll(master, email)
  await db.query("INSERT INTO platform_users(email,password_hash,encrypted_totp_secret) VALUES($1,$2,$3)", [
    email,
    await bcrypt.hash(password, 6),
    encrypted,
  ])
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
        NEXT_TELEMETRY_DISABLED: "1",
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
  login.code = otp.generate()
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
  await check("/webshops/nieuw", "Webshop aanvragen")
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
  assert.match(result, /^\/webshops\/[a-f0-9-]+\?saved=1$/)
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
  for (const page of [
    "webshops",
    "domeinen",
    "verificaties",
    "databases",
    "migraties",
    "taken",
    "systeem",
    "gebruikers",
    "activiteiten",
    "instellingen",
    "uitnodigingen",
  ])
    await check("/" + page, "Superadmin")
  for (const tab of [
    "overzicht",
    "domeinen",
    "databases",
    "instellingen",
    "activiteiten",
    "uitnodigingen",
    "functies",
  ])
    await check(path + "/" + tab, "Testwinkel")
  await db.query(
    "INSERT INTO tenants(name,slug,owner_email) SELECT 'Demo'||n,'demo'||n,'demo@example.test' FROM generate_series(1,11)n",
  )
  await check("/webshops?sort=name&page=2", "pagina 2 van 2")
  await check("/webshops?q=winkel.example.test&status=pending", "Testwinkel")
  await check("/webshops?q=winkel&status=active", "Geen webshops gevonden")
  assert.match(await post({ id, action: "active" }), /error=invalid/)
  assert.equal(await post({ ...shop, id, action: "edit", name: "Aangepast" }), result)
  assert.equal(await post({ id, action: "features", reviews: "on" }), result)
  for (const status of ["provisioning", "setup", "active"])
    await db.query("UPDATE tenants SET status=$1 WHERE id=$2", [status, id])
  for (const action of ["suspended", "active"]) {
    assert.equal(await post({ id, action }), result)
    assert.equal((await db.query("SELECT status FROM tenants WHERE id=$1", [id])).rows[0].status, action)
  }
  const archive = { id, action: "archived", confirm: "winkel" }
  assert.match(await post(archive), /error=invalid/)
  assert.equal(await post({ ...archive, archive: "on" }), result)
  assert.match(await post({ ...shop, id, action: "edit" }), /error=invalid/)
  assert.equal((await db.query("SELECT * FROM provisioning_jobs WHERE status='cancelled'")).rowCount, 1)
  assert.equal(
    (await db.query("SELECT * FROM audit_logs WHERE tenant_id=$1 AND actor_id IS NOT NULL", [id])).rowCount,
    6,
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
  await admin.end()
}
