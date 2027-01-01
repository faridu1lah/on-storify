import { tenantSchema } from "./tenant-schema"
import { PGlite } from "@electric-sql/pglite"
import { it, expect, vi } from "vitest"
import { retryOrderConfirmations, syncMolliePaymentForOrder } from "@/lib/services/orders.service"
import { addOutboxEmail, retryOutbox } from "@/lib/services/email-outbox.service"
import { getPublicAppUrl } from "@/lib/public-url"

let shop = "alpha"
const databases: Record<string, PGlite> = {}
const mail = vi.fn()
vi.mock("server-only", () => ({}))
vi.mock("@/lib/db", () => {
  const query = (sql: string, args: unknown[]) => databases[shop].query(sql, args)
  return { tenantId: async () => shop, query, getPool: () => ({ connect: () => ({ query, release() {} }) }) }
})
vi.mock("@/lib/services/company.service", () => ({
  getCompanySettings: async () => ({ currency: "EUR", publicUrl: "https://" + shop + ".example" }),
}))
vi.mock("@/lib/services/connections.service", () => ({
  readConnection: async (provider: string) =>
    provider === "smtp"
      ? {
          enabled: true,
          host: shop + ".example",
          fromAddress: shop + "@example.org",
          fromName: shop,
          user: shop,
        }
      : { enabled: true, mode: "live", testKey: "test_" + shop, liveKey: "live_unused" },
}))
vi.mock("node:dns/promises", () => ({ lookup: async () => ({ address: "203.0.113.1" }) }))
vi.mock("nodemailer", () => ({
  default: {
    createTransport: (config: { auth: { user: string } }) => ({
      sendMail: (message: unknown) => mail(config.auth.user, message),
    }),
  },
}))
vi.mock("@/lib/services/users.service", () => ({ getUserById: async () => null }))
vi.mock("@/lib/services/email-templates.service", () => ({
  buildOrderConfirmationEmail: async () => ({ subject: "Order", text: await getPublicAppUrl() }),
}))

it("isolates identical payments, senders, messages and retry leases across shops", async () => {
  vi.stubEnv("PLATFORM_DATABASE_READ_URL", "local")
  const orderId = "00000000-0000-4000-8000-000000000001"
  let owner = "alpha"
  const link = { href: "https://example.org", type: "text/html" }
  vi.stubGlobal("fetch", async (request: Request) => {
    expect(request.headers.get("authorization")).toBe("Bearer test_" + shop)
    return Response.json(
      {
        resource: "payment",
        id: "tr_example",
        mode: "test",
        description: "Order A",
        amount: { currency: "EUR", value: "12.50" },
        sequenceType: "oneoff",
        profileId: "pfl_example",
        status: "paid",
        createdAt: new Date().toISOString(),
        metadata: { tenantId: owner, orderId, orderNumber: "A", paymentMethod: "mollie" },
        _links: { self: link, dashboard: link },
      },
      { headers: { "content-type": "application/hal+json" } },
    )
  })
  try {
    for (shop of ["alpha", "beta"]) {
      const db = (databases[shop] = new PGlite())
      await db.exec(tenantSchema)
      await db.query("INSERT INTO users(name,email,password_hash) VALUES ('Test',$1,'x')", [
        shop + "@example.org",
      ])
      await db.query(
        `INSERT INTO orders(id,order_number,user_id,status,total,payment_method,payment_status,payment_provider,payment_provider_id,payment_currency,payment_mode,shipping_address)
    SELECT $1,'A',id,'processing',12.50,'mollie','pending','mollie','tr_example','EUR','test','local' FROM users`,
        [orderId],
      )
      if (shop === "beta") {
        await expect(syncMolliePaymentForOrder("A")).rejects.toThrow("mismatch")
        expect((await db.query("SELECT * FROM email_outbox")).rows).toHaveLength(0)
      }
      owner = shop
      mail.mockClear()
      await syncMolliePaymentForOrder("A")
      await syncMolliePaymentForOrder("A")
      expect(mail).toHaveBeenCalledTimes(1)
      expect(mail).toHaveBeenCalledWith(
        shop,
        expect.objectContaining({
          to: shop + "@example.org",
          from: { name: shop, address: shop + "@example.org" },
          text: "https://" + shop + ".example",
        }),
      )
      mail.mockRejectedValueOnce(Error("offline"))
      expect(
        await addOutboxEmail({
          toEmail: "test@example.org",
          subject: "Shop",
          body: shop,
          html: shop,
          attachments: [{ filename: "image", content: Buffer.from(shop), contentType: "image/png" }],
        }),
      ).toBe(false)
      await db.exec("UPDATE email_outbox SET next_attempt_at=NOW() WHERE sent_at IS NULL")
    }
    for (shop of ["beta", "alpha"]) {
      mail.mockClear()
      await Promise.all([retryOutbox(), retryOutbox()])
      expect(mail).toHaveBeenCalledTimes(1)
      expect(mail).toHaveBeenCalledWith(
        shop,
        expect.objectContaining({
          html: shop,
          attachments: [expect.objectContaining({ content: Buffer.from(shop) })],
        }),
      )
    }
    mail.mockClear()
    mail.mockRejectedValue(Object.assign(Error("timeout"), { code: "ETIMEDOUT" }))
    const db = databases[shop]
    await addOutboxEmail({ toEmail: "limit@example.test", subject: "Limit", body: "test" })
    for (let i = 0; i < 6; i++) {
      await db.exec("UPDATE email_outbox SET next_attempt_at=NOW() WHERE delivery_payload IS NOT NULL")
      await retryOutbox()
    }
    expect(mail).toHaveBeenCalledTimes(5)
    expect(
      (
        await db.query(
          "SELECT attempts,next_attempt_at,delivery_payload FROM email_outbox WHERE subject='Limit'",
        )
      ).rows,
    ).toEqual([{ attempts: 5, next_attempt_at: null, delivery_payload: null }])
    mail.mockClear()
    await db.exec(
      "UPDATE orders SET confirmation_attempts=9,confirmation_due_at=NOW(),order_confirmation_sent_at=NULL",
    )
    await retryOrderConfirmations()
    expect((await db.query("SELECT confirmation_attempts,confirmation_due_at FROM orders")).rows).toEqual([
      { confirmation_attempts: 10, confirmation_due_at: null },
    ])
    mail.mockResolvedValue(undefined)
    await retryOutbox()
    await retryOrderConfirmations()
    expect(mail).toHaveBeenCalledTimes(1)
  } finally {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    for (const db of Object.values(databases)) await db.close()
  }
}, 30000)
