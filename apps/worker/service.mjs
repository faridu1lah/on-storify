import { setTimeout as sleep } from "node:timers/promises"
import { local, neon, requireSafe } from "../../scripts/install/provider.mjs"
import { neonTarget } from "../../scripts/platform-provision.mjs"
import { poll } from "./queue.mjs"

export function settings(env, args) {
  const interval = Number(env.WORKER_INTERVAL_MS ?? 5000)
  requireSafe(Number.isInteger(interval) && interval >= 1000 && interval <= 60000)
  requireSafe(
    env.VERCEL_ENV !== "preview" &&
      !env.RAILWAY_PULL_REQUEST_ID &&
      !/^(preview|pr-)/i.test(env.RAILWAY_ENVIRONMENT_NAME ?? ""),
  )
  if (args.length === 1 && args[0] === "--local") {
    requireSafe(
      !env.NEON_ADMIN_DIRECT_URL && !env.PLATFORM_DIRECT_URL && !env.NEON_API_KEY && !env.WORKER_PROVIDER,
    )
    const config = local()
    requireSafe(config.secret?.length >= 32 && /^[a-f0-9]{64}$/.test(config.key))
    return { config, interval }
  }
  requireSafe(!args.length && env.WORKER_PROVIDER === "neon")
  const config = neon(env)
  requireSafe(!config.domain.endsWith(".localhost") && !env.LOCAL_PG_PASSWORD)
  for (const raw of [config.admin, config.platform]) {
    const url = neonTarget(raw)
    requireSafe(url.searchParams.getAll("sslmode").length === 1)
  }
  requireSafe(/^[a-f0-9]{64}$/.test(config.key) && env.DOMAIN_API_SECRET?.length >= 32)
  return { config, interval }
}

export async function serve({ config, interval, signal, log, check = poll, wait = sleep }) {
  let errors = 0,
    idle = 0,
    next = 0
  log("started", { provider: config.provider, interval })
  while (!signal.aborted) {
    let delay
    try {
      const counts = await check(config, { log, signal })
      if (errors) log("reconnected", {})
      errors = 0
      idle = counts.ready ? 0 : Math.min(idle + 1, 4)
      delay = Math.min(60000, interval * 2 ** Math.max(0, idle - 1))
      if (Date.now() >= next || counts.ready) {
        log("heartbeat", { ...counts, nextPollMs: delay })
        next = Date.now() + 60000
      }
    } catch {
      errors++
      delay = Math.min(60000, interval * 2 ** Math.min(errors - 1, 6))
      log("poll_error", { errors, nextPollMs: delay })
    }
    if (!signal.aborted)
      await wait(delay, undefined, { signal }).catch((error) => {
        if (error.name !== "AbortError") throw error
      })
  }
  log("stopped", {})
}
