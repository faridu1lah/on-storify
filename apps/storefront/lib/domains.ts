import "server-only"
import { getSessionUser } from "@/lib/auth"
import { tenantId, query } from "@/lib/db"

export async function ownerDomains(command: Record<string, unknown> = {}) {
  const user = await getSessionUser()
  if (
    !user ||
    user.role !== "admin" ||
    !(
      await query("SELECT 1 FROM users WHERE id=$1 AND role='admin' AND email_verified AND email=$2", [
        user.id,
        user.email,
      ])
    ).rowCount
  )
    throw Error("Geen toegang")
  const key = process.env.DOMAIN_API_SECRET
  const base = process.env.PLATFORM_DOMAIN
    ? "https://admin." + process.env.PLATFORM_DOMAIN
    : "http://127.0.0.1:" + (process.env.LOCAL_PLATFORM_PORT || "3001")
  if (!key || key.length < 32 || (!process.env.PLATFORM_DOMAIN && process.env.VERCEL))
    throw Error("Configuratie")
  const response = await fetch(base + "/api/internal/domains", {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    headers: { origin: base, "content-type": "application/json", authorization: "Bearer " + key },
    body: JSON.stringify({
      operation: command.operation || "list",
      domainId: command.domainId,
      hostname: command.hostname,
      value: command.value,
      id: await tenantId(),
      owner: user.email,
      user: user.id,
    }),
  })
  if (!response.ok) throw Error("Domeinbeheer niet beschikbaar")
  return response.json()
}
