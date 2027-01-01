import { afterEach, expect, it, vi } from "vitest"
import { createMollieHostedPayment, getMolliePayment, mapMollieStatus } from "@/lib/services/payments/mollie.service"

vi.mock("@/lib/services/company.service", () => ({ getCompanySettings: async () => ({ publicUrl: "https://shop.example" }) }))
vi.mock("@/lib/db",()=>({tenantId:async()=>"12345678-0000-4000-8000-0123456789ab"}))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/services/connections.service", () => ({
  readConnection: async () => ({ enabled: true, mode: "test", testKey: "test_example" }),
}))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it("uses the SDK to create and retrieve hosted payments", async () => {
  vi.stubEnv("PLATFORM_DATABASE_READ_URL","")
  const requests: Request[] = []
  const link = { href: "https://example.org/pay", type: "text/html" }
  vi.stubGlobal("fetch", async (request: Request) => {
    requests.push(request.clone())
    const create = request.method === "POST"
    return Response.json({
      resource: "payment", id: "tr_example", mode: "test", description: "Order A",
      amount: { currency: "EUR", value: "12.50" }, sequenceType: "oneoff",
      profileId: "pfl_example", status: create ? "open" : "paid", createdAt: new Date().toISOString(),
      _links: { self: link, dashboard: link, checkout: create ? link : undefined },
    }, { status: create ? 201 : 200, headers: { "content-type": "application/hal+json" } })
  })
  const payment = await createMollieHostedPayment({
    orderId: "1", orderNumber: "A", total: 12.5, currency: "EUR",
    customerName: "Test", customerEmail: "test@example.org", shippingAddress: "Test",
  })
  expect(payment.checkoutUrl).toBe(link.href)
  expect(requests[0].headers.get("authorization")).toBe("Bearer test_example")
  expect(requests[0].headers.get("idempotency-key")).toBeTruthy()
  expect(await requests[0].json()).toMatchObject({
    amount: { currency: "EUR", value: "12.50" }, billingAddress: { email: "test@example.org" },
    webhookUrl: "https://shop.example/api/mollie/webhook", metadata: { orderNumber: "A" },
  })
  expect(await getMolliePayment(payment.paymentId)).toMatchObject({ status: "paid", checkoutUrl: undefined })
  expect(requests[1].url).toContain("/payments/tr_example")
  vi.stubEnv("PLATFORM_DATABASE_READ_URL","test")
  vi.stubEnv("PLATFORM_DOMAIN","platform.example")
  await createMollieHostedPayment({
    orderId:"2",orderNumber:"B",total:12.5,currency:"EUR",
    customerName:"Test",customerEmail:"test@example.org",shippingAddress:"Test",
  })
  expect(await requests[2].json()).toMatchObject({
    redirectUrl:"https://shop.example/checkout/confirmation?order=B&provider=mollie",
    webhookUrl:"https://hooks.platform.example/api/mollie/webhook?tenant=12345678-0000-4000-8000-0123456789ab"
  })
})

it("keeps open, authorized and unknown statuses pending", () => {
  for (const status of ["open", "authorized", "pending", "unknown"]) expect(mapMollieStatus(status)).toBe("pending")
  for (const status of ["paid", "canceled", "expired", "failed"]) expect(mapMollieStatus(status)).toBe(status)
})

it("blocks real requests when sandbox settings conflict or a local database lacks sandbox mode", async()=>{
  const send=vi.fn()
  vi.stubGlobal("fetch",send)
  vi.stubEnv("PLATFORM_DATABASE_READ_URL","postgresql://127.0.0.1/shop")
  vi.stubEnv("LOCAL_SANDBOX","")
  await expect(getMolliePayment("tr_example")).rejects.toThrow("LOCAL_SANDBOX")
  vi.stubEnv("LOCAL_SANDBOX","1")
  vi.stubEnv("PLATFORM_DATABASE_READ_URL","postgresql://remote.example/shop")
  await expect(getMolliePayment("tr_example")).rejects.toThrow("sandbox")
  expect(send).not.toHaveBeenCalled()
})
