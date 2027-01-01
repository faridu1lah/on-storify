import { setTimeout as sleep } from "node:timers/promises"
import { connect } from "../../scripts/platform-local.mjs"
import { tick } from "../../scripts/maintenance.mjs"

export async function cycle(config, opts) {
  const db = await connect(config.platform)
  db.on("error", () => {})
  try {
    const ready = await tick(db, config, undefined, opts)
    if (!opts.signal?.aborted) {
      await db.query(
        `INSERT INTO platform_settings(key,value) VALUES ('worker:maintenance',jsonb_build_object('ready',$1::int))
         ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=now()`,
        [ready],
      )
    }
    return ready
  } finally {
    await db.end()
  }
}

export async function maintain({ config, signal, log, run = cycle, wait = sleep }) {
  let lastSuccess = null
  while (!signal.aborted) {
    const start = Date.now()
    const watchdog = setTimeout(() => log("maintenance_stalled_error", { lastSuccess }), 300000)
    try {
      const ready = await run(config, { signal, log })
      lastSuccess = new Date().toISOString()
      log("maintenance_heartbeat", { ready, lastSuccess, elapsedMs: Date.now() - start })
    } catch {
      log("maintenance_error", { lastSuccess })
    } finally {
      clearTimeout(watchdog)
    }
    if (!signal.aborted)
      await wait(30000, undefined, { signal }).catch((error) => {
        if (error.name !== "AbortError") throw error
      })
  }
}
