import "server-only"

import { randomUUID } from "node:crypto"
import { Client } from "mollie-api-typescript"
import type { PaymentStatus } from "@/lib/types"
import { readConnection } from "@/lib/services/connections.service"
import { getPublicAppUrl,paymentCallback } from "@/lib/public-url"
import { getCompanySettings } from "@/lib/services/company.service"

export async function isMollieConfigured() {
  const config = await readConnection("mollie")
  return Boolean(config?.enabled && (await getCompanySettings()).publicUrl)
}

async function getMollieClient(allowDisabled = false, originalMode?: string | null) {
  const config = await readConnection("mollie")
  if (!config || (!allowDisabled && !config.enabled)) throw new Error("Mollie unavailable")
  const mode = originalMode ?? config.mode
  const apiKey = mode === "test" ? config.testKey : config.liveKey
  if (!apiKey || !["test", "live"].includes(mode)) throw new Error("Missing Mollie credentials")
  return { client: new Client({ security: { apiKey }, timeoutMs: 15_000 }), mode }
}

export async function testMollieConnection() {
  const { client } = await getMollieClient(true)
  await client.methods.list()
}

function formatMollieAmount(amount: number) {
  return amount.toFixed(2)
}

export async function createMollieHostedPayment(params: {
  orderId: string
  orderNumber: string
  total: number
  currency: "EUR" | "USD"
  customerName: string
  customerEmail: string
  shippingAddress: string
}) {
  const { client, mode } = await getMollieClient()
  const baseUrl = await getPublicAppUrl()
  const payment = await client.payments.create({
    idempotencyKey: randomUUID(),
    paymentRequest: {
      amount: { currency: params.currency, value: formatMollieAmount(params.total) },
      description: `Order ${params.orderNumber}`,
      redirectUrl: `${baseUrl}/checkout/confirmation?order=${encodeURIComponent(params.orderNumber)}&provider=mollie`,
      cancelUrl: `${baseUrl}/checkout/cancelled?order=${encodeURIComponent(params.orderNumber)}&provider=mollie`,
      webhookUrl: await paymentCallback(baseUrl),
      metadata: {
        ...(process.env.PLATFORM_DATABASE_READ_URL ? { tenantId: await (await import("@/lib/db")).tenantId() } : {}),
        orderId: params.orderId,
        orderNumber: params.orderNumber,
        paymentMethod: "mollie",
      },
      locale: "en_US",
      billingAddress: { email: params.customerEmail },
    },
  })

  const checkoutUrl = payment.links.checkout?.href
  if (!checkoutUrl) {
    throw new Error("Mollie did not return a checkout URL")
  }

  return {
    paymentId: payment.id, currency: params.currency, mode,
    checkoutUrl,
    status: payment.status,
  }
}

export async function getMolliePayment(paymentId: string, originalMode?: string | null) {
  // Keep processing callbacks for existing payments after checkout is disabled.
  const { client, mode } = await getMollieClient(true, originalMode)
  const payment = await client.payments.get({ paymentId })
  if (payment.mode !== mode) throw new Error("Unexpected payment mode")
  return { id: payment.id, amount: payment.amount, metadata: payment.metadata, mode, status: payment.status, checkoutUrl: payment.links.checkout?.href }
}

export function mapMollieStatus(status: string): PaymentStatus {
  switch (status) {
    case "paid":
    case "failed":
    case "canceled":
    case "expired":
      return status
    default:
      return "pending"
  }
}
