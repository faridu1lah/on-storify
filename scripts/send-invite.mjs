import { parseEnv } from "node:util"
import { readFileSync } from "node:fs"
export async function sendInvite(id, remote = false) {
  const env = remote ? process.env : parseEnv(readFileSync("apps/platform/.env.local", "utf8"))
  const base = remote ? "https://admin." + env.PLATFORM_DOMAIN : "http://127.0.0.1:3001"
  if (!env.DOMAIN_API_SECRET || (remote && !/^[a-z0-9.-]+\.[a-z]+$/.test(env.PLATFORM_DOMAIN || "")))
    throw Error()
  const response = await fetch(base + "/api/internal/onboarding", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: {
      origin: base,
      authorization: "Bearer " + env.DOMAIN_API_SECRET,
      "content-type": "application/json",
    },
    body: JSON.stringify({ id, operation: "invite" }),
  })
  if (!response.ok) throw Error()
}
