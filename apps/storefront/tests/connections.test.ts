import { readFileSync } from "node:fs"
import { PGlite } from "@electric-sql/pglite"
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest"
import { POST } from "@/app/api/admin/add-ons/connections/route"
import { readConnection } from "@/lib/services/connections.service"
import { sendTransactionalEmail } from "@/lib/services/email.service"
import { isMollieConfigured } from "@/lib/services/payments/mollie.service"

const db = new PGlite()
const sendMail = vi.fn()
const authorize = vi.fn()
vi.mock("@/lib/services/company.service", () => ({ getCompanySettings: async () => ({ publicUrl: "https://example.org" }) }))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/db", () => ({ tenantId: async () => "unit-shop", query: (sql: string, args: unknown[]) => db.query(sql, args) }))
vi.mock("@/lib/auth-guard", () => ({ requireScope: (scope: string) => authorize(scope) }))
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }))
vi.mock("node:dns/promises", () => ({ lookup: async () => ({ address: "203.0.113.1" }) }))
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail }) } }))

beforeAll(async () => {
  vi.stubEnv("DATA_ENCRYPTION_KEY", "a".repeat(32))
  await db.exec(readFileSync("db/schema.sql", "utf8").replace("CREATE EXTENSION IF NOT EXISTS pgcrypto;", ""))
})
beforeEach(async () => {
  vi.stubEnv("PLATFORM_DATABASE_READ_URL", "")
  vi.stubEnv("MOLLIE_API_KEY", "")
  vi.stubEnv("SMTP_HOST", "")
  sendMail.mockClear()
  authorize.mockReturnValue({ user: { email: "admin@example.org" }, error: null })
  await db.exec("DELETE FROM integration_settings")
})
afterAll(async () => { vi.unstubAllEnvs(); await db.close() })

function request(data: object) {
  return POST(new Request("https://example.org/api/admin/add-ons/connections", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data),
  }))
}

const mollie = { action: "save", provider: "mollie", enabled: true, mode: "test", testKey: "test_abc", liveKey: "" }
const smtp = { action: "save", provider: "smtp", enabled: false, host: "smtp.example.org", port: 587,
  secure: false, user: "sender", pass: "secret123", fromName: "Shop", fromAddress: "shop@example.org" }

it("requires add-on write access", async () => {
  authorize.mockReturnValueOnce({ error: new Response(null, { status: 403 }) })
  expect((await request(mollie)).status).toBe(403)
  expect(authorize).toHaveBeenCalledWith("addons.write")
  expect(await readConnection("mollie")).toBeNull()
})

it("encrypts keys, retains blank fields, and rejects an unconfigured mode", async () => {
  expect(await isMollieConfigured()).toBe(false)
  const result = await request(mollie)
  expect(await result.json()).toEqual({ config: { provider: "mollie", mode: "test", hasTest: true, hasLive: false, enabled: true } })
  expect(JSON.stringify((await db.query("SELECT config FROM integration_settings")).rows)).not.toContain("test_abc")
  expect(await isMollieConfigured()).toBe(true)
  expect((await request({ ...mollie, mode: "live" })).status).toBe(400)
  expect((await request({ ...mollie, mode: "live", liveKey: "live_xyz", testKey: "" })).ok).toBe(true)
  expect(await readConnection("mollie")).toMatchObject({ mode: "live", liveKey: "live_xyz", testKey: "test_abc" })
  await request({ provider: "mollie", action: "delete" })
  expect(await isMollieConfigured()).toBe(false)
})

it("blocks password reuse on a different host and limits test mail to the current account", async () => {
  const result = await request(smtp)
  expect(result.ok).toBe(true)
  expect(await result.text()).not.toContain(smtp.pass)
  expect((await request({ ...smtp, host: "other.example.org", pass: "" })).status).toBe(400)
  const payload = { toEmail: "customer@example.org", subject: "Test", body: "Test" }
  expect(await sendTransactionalEmail(payload)).toEqual({ sent: false })
  expect(sendMail).not.toHaveBeenCalled()
  expect((await request({ provider: "smtp", action: "test", to: payload.toEmail })).ok).toBe(true)
  expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: "admin@example.org" }))
  expect((await request({ ...smtp, pass: "", enabled: true })).ok).toBe(true)
  expect(await sendTransactionalEmail(payload)).toEqual({ sent: true })
})

it("restores the live environment key only after removing the database override", async () => {
  vi.stubEnv("MOLLIE_API_KEY", "live_fallback")
  expect(await readConnection("mollie")).toMatchObject({ mode: "live", fromEnv: true })
  const saved = await request({ ...mollie, enabled: false })
  expect((await saved.json()).config).toMatchObject({ hasFallback: true, hasLive: false })
  expect(await isMollieConfigured()).toBe(false)
  const removed = await request({ action: "delete", provider: "mollie" })
  const response = await removed.json()
  expect(response.config).toMatchObject({ fromEnv: true, mode: "live", enabled: true })
  expect(JSON.stringify(response)).not.toContain("live_fallback")
  expect(await isMollieConfigured()).toBe(true)
})

it("uses complete SMTP environment settings until explicitly disabled", async () => {
  vi.stubEnv("SMTP_HOST", smtp.host)
  vi.stubEnv("SMTP_PORT", "465")
  vi.stubEnv("SMTP_USER", smtp.user)
  vi.stubEnv("EMAIL_FROM_ADDRESS", smtp.fromAddress)
  vi.stubEnv("SMTP_PASS", "")
  expect(await readConnection("smtp")).toBeNull()
  vi.stubEnv("SMTP_PASS", "mailsecret")
  expect(await readConnection("smtp")).toMatchObject({ secure: true, fromEnv: true })
  const payload = { toEmail: "customer@example.org", subject: "Test", body: "Test" }
  expect(await sendTransactionalEmail(payload)).toEqual({ sent: true })
  expect((await request({ ...smtp, port: 465, secure: true, pass: "" })).ok).toBe(true)
  expect(await sendTransactionalEmail(payload)).toEqual({ sent: false })
  expect(sendMail).toHaveBeenCalledTimes(1)
})

it("never inherits a payment key across platform shops", async () => {
  vi.stubEnv("PLATFORM_DATABASE_READ_URL", "local-test")
  vi.stubEnv("MOLLIE_API_KEY", "live_fallback")
  expect(await readConnection("mollie")).toBeNull()
})
