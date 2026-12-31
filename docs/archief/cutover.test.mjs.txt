import { randomBytes, randomUUID } from "node:crypto"
import { it, vi, expect } from "vitest"
import { TOTP } from "otpauth"
import bcrypt from "bcryptjs"
import pg from "pg"
import { isolate, prepare, compare, oldSettings, legacy, unlock } from "../../../scripts/offline-copy.mjs"
import { POST as login } from "@/app/api/auth/login/route"
import { POST as reset } from "@/app/api/auth/reset-password/route"
import { setResetToken } from "@/lib/services/users.service"
import { encryptSecret, decryptSecret } from "@/lib/secrets"
import { readConnection, connectionSchema } from "@/lib/services/connections.service"

let tenant, query
vi.mock("server-only", () => ({}))
vi.mock("@/lib/db", () => ({ tenantId: async () => tenant, query: (...args) => query(...args) }))
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true }),
  getClientIp: () => "local",
}))

// The SQL bridge only receives parameterized queries from the test and local services.
// stdin keeps parameters out of process arguments. No database URL is used.
function bridge(sql) {
  return async (text, args = []) => {
    const statement = text.replace(/\$(\d+)/g, (_, n) => pg.escapeLiteral(String(args[Number(n) - 1])))
    const result = /^\s*SELECT/i.test(statement) || /RETURNING/i.test(statement)
    const raw = sql(
      "probe",
      "SET ROLE shop_reader; " +
        (result
          ? "WITH payload AS (" + statement + ") SELECT coalesce(json_agg(payload),'[]') FROM payload"
          : statement),
    )
    return { rows: result ? JSON.parse(raw) : [] }
  }
}
function post(route, body) {
  return route(
    new Request("http://proef.localhost:3000/", {
      method: "POST",
      headers: { host: "proef.localhost:3000", "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  )
}
async function exercise(sql) {
  const id = (tenant = prepare(sql))
  const env = oldSettings()
  const old = env.DATA_ENCRYPTION_KEY?.trim() || env.JWT_SECRET?.trim()
  expect(Boolean(old && old.length >= 32)).toBe(true)
  const key = env.MOLLIE_API_KEY?.trim() || ""
  const live = key.startsWith("live_")
  const configs = [
    {
      provider: "mollie",
      enabled: false,
      mode: live ? "live" : "test",
      testKey: live ? "" : key,
      liveKey: live ? key : "",
    },
    {
      provider: "smtp",
      enabled: false,
      host: env.SMTP_HOST,
      port: Number(env.SMTP_PORT || 587),
      secure: env.SMTP_SECURE === "true" || env.SMTP_PORT === "465",
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
      fromName: env.EMAIL_FROM_NAME || "Storefront",
      fromAddress: env.EMAIL_FROM_ADDRESS,
    },
  ]
  for (const c of configs) {
    const valid = connectionSchema.safeParse(c).success
    console.log(c.provider, valid ? "configuratie past" : "configuratie vereist controle")
    expect(valid).toBe(true)
    expect(Boolean(c.provider === "mollie" ? key : c.pass)).toBe(true)
  }
  sql("postgres", "CREATE DATABASE probe TEMPLATE candidate;")
  sql("registry", "UPDATE tenant_databases SET database_name='probe' WHERE status='active'")
  expect(sql("registry", "SELECT count(*) FROM storefront_routes WHERE status='active'")).toBe("1")
  query = bridge(sql)
  const otp = new TOTP(),
    uid = randomUUID(),
    email = "fixture-" + uid + "@example.test",
    password = randomUUID()
  const before = legacy(old, otp.secret.base32)
  await query(
    "INSERT INTO users(id,email,name,password_hash,email_verified,two_factor_enabled,two_factor_secret) VALUES($1,$2,'Proef',$3,true,true,$4)",
    [uid, email, await bcrypt.hash(password, 10), before],
  )
  for (const config of configs) {
    // The historical archive has environment settings, no integration rows.
    // Keep the copied credentials disabled and use a temporary v1 envelope to test both versions.
    const v1 = legacy(old, JSON.stringify(config))
    await query("INSERT INTO integration_settings(provider,enabled,config) VALUES($1,false,$2::jsonb)", [
      config.provider,
      JSON.stringify({ secret: v1 }),
    ])
  }
  sql("postgres", "CREATE DATABASE rollback_copy TEMPLATE probe;")
  const user = (await query("SELECT two_factor_secret FROM users WHERE id=$1", [uid])).rows[0]
  const encrypted = await encryptSecret(unlock(old, user.two_factor_secret))
  await query("UPDATE users SET two_factor_secret=$1 WHERE id=$2", [encrypted, uid])
  for (const { provider, config } of (await query("SELECT provider,config FROM integration_settings")).rows) {
    const value = unlock(old, config.secret)
    await query("UPDATE integration_settings SET config=$1::jsonb WHERE provider=$2", [
      JSON.stringify({ secret: await encryptSecret(value) }),
      provider,
    ])
    const result = await readConnection(provider)
    expect(Boolean(result && !result.enabled)).toBe(true)
    expect(
      JSON.stringify({ ...result, fromEnv: undefined }) ===
        JSON.stringify(connectionSchema.parse(JSON.parse(value))),
    ).toBe(true)
  }
  tenant = randomUUID()
  await expect(decryptSecret(encrypted)).rejects.toThrow()
  tenant = id
  const request = (pass) => post(login, { email, password: pass, totpCode: otp.generate() })
  expect((await post(login, { email, password })).status).toBe(401)
  expect((await request(password)).status).toBe(200)
  const token = randomUUID(),
    next = randomUUID()
  await setResetToken(uid, token, new Date(Date.now() + 300000))
  tenant = randomUUID()
  expect((await post(reset, { token, password: next })).status).toBe(400)
  tenant = id
  expect((await post(reset, { token, password: next })).status).toBe(200)
  expect((await post(reset, { token, password: next })).status).toBe(400)
  expect((await request(next)).status).toBe(200)
  // Simulate a write after opening the new shop. Never revert to a stale DB snapshot.
  expect(
    sql(
      "probe",
      "SELECT has_table_privilege('previous_writer','orders','INSERT'),has_table_privilege('shop_reader','orders','INSERT')",
    ),
  ).toBe("f|t")
  await query(
    "INSERT INTO orders(order_number,user_id,status,total,payment_method,shipping_address) VALUES($1,$2,'processing',12,'cod','Test')",
    ["OFFLINE-TEST", uid],
  )
  sql(
    "registry",
    "UPDATE tenants SET status='suspended'; UPDATE tenant_domains SET is_primary=false,status='disabled';",
  )
  expect(sql("registry", "SELECT count(*) FROM storefront_routes")).toBe("0")
  sql(
    "probe",
    `BEGIN;
    REVOKE INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public FROM shop_reader;
    GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO previous_writer;
    REVOKE ALL ON schema_migrations FROM previous_writer;
    COMMIT;`,
  )
  expect(
    sql(
      "probe",
      "SELECT has_table_privilege('previous_writer','orders','INSERT'),has_table_privilege('shop_reader','orders','INSERT')",
    ),
  ).toBe("t|f")
  expect(
    sql(
      "probe",
      "SET ROLE previous_writer; SELECT count(*),sum(total),count(payment_provider_id) FROM orders",
    ),
  ).toBe("5|1487.00|2")
  const restored = sql("rollback_copy", "SELECT two_factor_secret FROM users WHERE id='" + uid + "'")
  expect(unlock(old, restored) === otp.secret.base32).toBe(true)
  for (const line of sql("rollback_copy", "SELECT config->>'secret' FROM integration_settings").split("\n")) {
    expect(connectionSchema.safeParse(JSON.parse(unlock(old, line))).success).toBe(true)
  }
  expect(sql("probe", "SELECT count(*) FROM shop_sessions")).toBe("2")
  compare(sql)
}
it.skipIf(process.env.OFFLINE_CUTOVER !== "1")(
  "rehearses the offline transition and rollback",
  async () => {
    vi.stubEnv("STOREFRONT_JWT_SECRET", randomBytes(32).toString("hex"))
    vi.stubEnv("DATA_ENCRYPTION_KEY", randomBytes(32).toString("hex"))
    vi.stubEnv("PLATFORM_DATABASE_READ_URL", "offline")
    vi.stubGlobal("fetch", async () => {
      throw Error("Offline")
    })
    try {
      await isolate(exercise)
    } finally {
      vi.unstubAllEnvs()
      vi.unstubAllGlobals()
    }
  },
  120000,
)
