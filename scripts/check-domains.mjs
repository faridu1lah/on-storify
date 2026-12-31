import { readFileSync } from "node:fs"
import { parseEnv } from "node:util"
import { setTimeout as wait } from "node:timers/promises"
import { localConfig } from "./platform-local.mjs"

const remote = process.argv.includes("--vercel")
const env = remote ? process.env : parseEnv(readFileSync("apps/platform/.env.local", "utf8"))
if (
  !remote &&
  (env.PLATFORM_DATABASE_URL !== localConfig().url("platform_dev") ||
    env.PLATFORM_DOMAIN ||
    env.DOMAIN_PROVIDER)
)
  throw Error("Geen lokaal platform")
if (remote && !/^[a-z0-9.-]+\.[a-z]+$/.test(env.PLATFORM_DOMAIN || ""))
  throw Error("Platformdomein ontbreekt")
const origin = remote ? "https://admin." + env.PLATFORM_DOMAIN : "http://127.0.0.1:3001"
const key = env.DOMAIN_API_SECRET
if (!key || key.length < 32) throw Error("Domeinsleutel ontbreekt")
const watch = process.argv.includes("--watch")
do {
  try {
    const response = await fetch(origin + "/api/internal/domains", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(90000),
      headers: { authorization: "Bearer " + key, origin, "content-type": "application/json" },
      body: JSON.stringify({ operation: "poll" }),
    })
    if (!response.ok) throw Error()
    const { count, errors } = await response.json()
    console.log("Domeincontroles", count, "· fouten", errors)
    if (!watch && errors) process.exitCode = 1
  } catch {
    console.error("Controleer of de platformapp bereikbaar is en de domeinsleutels overeenkomen.")
    if (!watch) process.exitCode = 1
  }
  if (watch) await wait(60000)
} while (watch)
