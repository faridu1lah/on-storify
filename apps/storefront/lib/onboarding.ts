import "server-only"
import { tenantId } from "./db"
import { getSessionUser } from "./auth"
import { headers } from "next/headers"

export async function inSetup() {
  return (await headers()).get("x-shop-access") === "setup"
}
export async function onboarding(
  operation: "activate" | "publish" | "save" | "read",
  input: Record<string, unknown> = {},
) {
  if (!(await inSetup())) throw Error("Setup gesloten")
  const user = operation === "activate" ? null : await getSessionUser()
  if (operation !== "activate" && user?.role !== "admin") throw Error("Geen toegang")
  const key = process.env.DOMAIN_API_SECRET
  const base = process.env.PLATFORM_DOMAIN
    ? "https://admin." + process.env.PLATFORM_DOMAIN
    : "http://127.0.0.1:" + (process.env.LOCAL_PLATFORM_PORT || "3001")
  if (!key || key.length < 32 || (!process.env.PLATFORM_DOMAIN && process.env.VERCEL))
    throw Error("Platform niet ingesteld")
  const response = await fetch(base + "/api/internal/onboarding", {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    headers: { origin: base, "content-type": "application/json", authorization: "Bearer " + key },
    body: JSON.stringify({ ...input, id: await tenantId(), operation, user: user?.id, email: user?.email }),
  })
  if (!response.ok) throw Error("Actie geweigerd")
  return response.json()
}
