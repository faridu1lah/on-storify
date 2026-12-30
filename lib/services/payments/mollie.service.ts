import "server-only"

import { randomUUID } from "node:crypto"
import { Client } from "mollie-api-typescript"
import type { PaymentStatus } from "@/lib/types"
import { readConnection } from "@/lib/services/connections.service"
import { getPublicAppUrl } from "@/lib/public-url"
import { getCompanySettings } from "@/lib/services/company.service"

export async function isMollieConfigured() {
  const config = await readConnection("mollie")
  return Boolean(config?.enabled && (await getCompanySettings()).publicUrl)
}

async function getMollieClient(allowDisabled = false) {
  const config = await readConnection("mollie")
  if (!config || (!allowDisabled && !config.enabled)) throw new Error("Mollie unavailable")
  const apiKey = config.mode === "test" ? config.testKey : config.liveKey
  return new Client({ security: { apiKey }, timeoutMs: 15_000 })
}

export async function testMollieConnection() {
  const client = await getMollieClient(true)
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
  const client = await getMollieClient()
  const baseUrl = await getPublicAppUrl()
  const payment = await client.payments.create({
    idempotencyKey: randomUUID(),
    paymentRequest: {
      amount: { currency: params.currency, value: formatMollieAmount(params.total) },
      description: `Order ${params.orderNumber}`,
      redirectUrl: `${baseUrl}/checkout/confirmation?order=${encodeURIComponent(params.orderNumber)}&provider=mollie`,
      cancelUrl: `${baseUrl}/checkout/cancelled?order=${encodeURIComponent(params.orderNumber)}&provider=mollie`,
      webhookUrl: `${baseUrl}/api/mollie/webhook`,
      metadata: {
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
    paymentId: payment.id,
    checkoutUrl,
    status: payment.status,
  }
}

export async function getMolliePayment(paymentId: string) {
  // Keep processing callbacks for existing payments after checkout is disabled.
  const client = await getMollieClient(true)
  const payment = await client.payments.get({ paymentId })
  return { status: payment.status, checkoutUrl: payment.links.checkout?.href }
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
