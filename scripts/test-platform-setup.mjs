import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { mkdtempSync, readFileSync, statSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { parseEnv } from "node:util"
import { setTimeout as wait } from "node:timers/promises"
import { connect } from "./platform-local.mjs"
import { neonTarget, provision } from "./platform-provision.mjs"

const fake = "postgresql://owner:dummy@ep-example-123.eu-central-1.aws.neon.tech/neondb?sslmode=require"
assert.equal(neonTarget(fake).searchParams.get("sslmode"), "verify-full")
for (const bad of [
  fake.replace("123.", "123-pooler."),
  fake.replace("neon.tech", "example.org"),
  fake.replace("neondb", "nangarwear"),
  fake + "&host=localhost",
  fake.replace("ep-example-123", "ep-nameless-heart-aslph7ij"),
])
  assert.throws(() => neonTarget(bad))
const docker = (...args) => execFileSync("docker", args, { encoding: "utf8", stdio: "pipe" }).trim()
assert.ok(
  !process.env.DOCKER_HOST &&
    docker("context", "inspect", "--format", "{{.Endpoints.docker.Host}}").startsWith("unix://"),
)
const dir = mkdtempSync(tmpdir() + "/platform-setup-")
const password = randomBytes(32).toString("hex")
const container = docker(
  "run",
  "--rm",
  "--pull=never",
  "-d",
  "--tmpfs",
  "/var/lib/postgresql/data:rw,size=512m",
  "-e",
  "POSTGRES_PASSWORD=" + password,
  "-p",
  "127.0.0.1::5432",
  "postgres:17-alpine",
)
let admin
try {
  const address = docker("port", container, "5432/tcp")
  assert.match(address, /^127\.0\.0\.1:\d+$/)
  const base = "postgresql://postgres:" + password + "@" + address + "/"
  for (let i = 0; i < 60 && !admin; i++) {
    try {
      admin = await connect(base + "postgres")
    } catch {
      await wait(250)
    }
  }
  assert.ok(admin)
  await admin.query("CREATE ROLE test_owner LOGIN CREATEROLE PASSWORD '" + password + "'")
  await admin.query("CREATE DATABASE neondb OWNER test_owner")
  const url = new URL(base + "neondb")
  url.username = "test_owner"
  const options = { url, dir }
  const owner = await connect(url.href)
  try {
    await owner.query("CREATE TABLE users(id int)")
    await assert.rejects(provision({ ...options, apply: true }), /niet leeg/)
    await owner.query("DROP TABLE users")
    await provision(options)
    assert.equal((await owner.query("SELECT FROM pg_roles WHERE rolname='platform_reader'")).rowCount, 0)
    await provision({ ...options, apply: true })
    const file = dir + "/vercel.env"
    const output = readFileSync(file, "utf8")
    assert.equal(statSync(file).mode & 0o777, 0o600)
    assert.ok(!output.includes(password))
    const env = parseEnv(output)
    const app = await connect(env.PLATFORM_DATABASE_URL)
    const reader = await connect(env.PLATFORM_DATABASE_READ_URL)
    try {
      await app.query("INSERT INTO tenants(name,slug,owner_email) VALUES('Demo','demo','demo@example.test')")
      await reader.query("SELECT * FROM storefront_routes")
      for (const statement of [
        "SELECT * FROM tenants",
        "SELECT * FROM platform_users",
        "UPDATE tenant_databases SET status='failed'",
        "CREATE TABLE blocked(id int)",
      ])
        await assert.rejects(reader.query(statement), { code: "42501" })
      for (const statement of [
        "DELETE FROM tenants",
        "UPDATE audit_logs SET result='changed'",
        "SELECT * FROM _prisma_migrations",
      ])
        await assert.rejects(app.query(statement), { code: "42501" })
      await provision({ ...options, apply: true })
      assert.ok(readFileSync(file, "utf8") === output)
      assert.equal((await app.query("SELECT FROM tenants")).rowCount, 1)
      const credentials = {
        platform_app: decodeURIComponent(new URL(env.PLATFORM_DATABASE_URL).password),
        platform_reader: decodeURIComponent(new URL(env.PLATFORM_DATABASE_READ_URL).password),
      }
      const reuse = { ...options, dir: dir + "/reuse", apply: true }
      await assert.rejects(provision(reuse), /huidige wachtwoord/)
      await assert.rejects(
        provision({ ...reuse, credentials: { ...credentials, platform_reader: "wrong" } }),
        { code: "28P01" },
      )
      await provision({ ...reuse, credentials })
      assert.ok(readFileSync(reuse.dir + "/vercel.env", "utf8") === output)
      await admin.query("ALTER ROLE platform_reader CREATEDB")
      await assert.rejects(provision(options), /onverwachte rechten/)
      console.log("OK · doelcontrole, beperkte rollen, vier migraties, toegang en herhaling")
    } finally {
      await app.end()
      await reader.end()
    }
  } finally {
    await owner.end()
  }
} finally {
  await admin?.end()
  docker("rm", "-f", container)
  rmSync(dir, { recursive: true, force: true })
}
