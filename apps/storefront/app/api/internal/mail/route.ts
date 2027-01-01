import { createHmac, timingSafeEqual } from "node:crypto"
import { tenantId } from "@/lib/db"
import { retryOrderConfirmations } from "@/lib/services/orders.service"
import { retryOutbox } from "@/lib/services/email-outbox.service"

// The proxy already enforces the active tenant, Host and Origin. Bind each short-lived
// request to that tenant. Never forward the platform bearer secret to a shop host.
export async function POST(request: Request) {
  const key = process.env.DOMAIN_API_SECRET
  const stamp = request.headers.get("x-worker-time") ?? ""
  const signature = request.headers.get("x-worker-signature") ?? ""
  if (
    !key ||
    key.length < 32 ||
    !/^\d{13}$/.test(stamp) ||
    Math.abs(Date.now() - Number(stamp)) > 60000 ||
    !/^[0-9a-f]{64}$/.test(signature)
  )
    return new Response(null, { status: 403 })
  const expected = createHmac("sha256", key)
    .update("mail-v1/" + (await tenantId()) + "/" + stamp)
    .digest()
  if (!timingSafeEqual(expected, Buffer.from(signature, "hex"))) return new Response(null, { status: 403 })
  await retryOrderConfirmations()
  await retryOutbox()
  return Response.json({ ok: true })
}
