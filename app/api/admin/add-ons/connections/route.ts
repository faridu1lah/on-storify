import { requireScope } from "@/lib/auth-guard"
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit"
import { connectionSchema, publicConnection, readConnection, saveConnection, removeConnection } from "@/lib/services/connections.service"
import { sendTestEmail } from "@/lib/services/email.service"
import { testMollieConnection } from "@/lib/services/payments/mollie.service"

export async function POST(request: Request) {
  const { user, error } = await requireScope("addons.write")
  if (error || !user) return error ?? new Response(null, { status: 403 })
  if (!request.headers.get("content-type")?.startsWith("application/json")) return new Response(null, { status: 415 })
  const body = await request.json().catch(() => null)
  const provider = body?.provider
  const invalid = () => Response.json({ ok: false }, { status: 400 })
  if (provider !== "mollie" && provider !== "smtp") return invalid()
  try {
    if (body.action === "test") {
      const rate = await checkRateLimit({ namespace: "addon-test", identifier: user.email, limit: 6, windowSeconds: 300 })
      if (!rate.allowed) return rateLimitResponse(rate.retryAfter)
      if (provider === "smtp") await sendTestEmail(user.email)
      else await testMollieConnection()
      return Response.json({ ok: true })
    }
    if (body.action === "delete") {
      await removeConnection(provider)
      const fallback = await readConnection(provider)
      return Response.json({ config: fallback && publicConnection(fallback) })
    }
    if (body.action !== "save") return invalid()
    const parsed = connectionSchema.safeParse(body)
    if (!parsed.success) return invalid()
    const config = await saveConnection(parsed.data)
    return config ? Response.json({ config }) : invalid()
  } catch {
    return Response.json({ ok: false }, { status: 502 })
  }
}
