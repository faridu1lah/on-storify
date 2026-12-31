import { sendInvite } from "./send-invite.mjs"
import { setTimeout as wait } from "node:timers/promises"
import { connect } from "./platform-local.mjs"
import { local, neon, requireSafe } from "./install/provider.mjs"
import { install } from "./install/worker.mjs"

try {
  const args = process.argv.slice(2)
  const remote = args.includes("--neon")
  const config = remote ? neon(process.env) : local()
  const watch = args.includes("--watch")
  const ids = args.filter((v) => !v.startsWith("--"))
  requireSafe(args.every((v) => !v.startsWith("--") || ["--neon", "--watch", "--retry"].includes(v)))
  requireSafe(watch ? !remote && !ids.length && !args.includes("--retry") : ids.length === 1)
  do {
    let queue = ids
    if (watch) {
      const db = await connect(config.platform)
      try {
        queue = (
          await db.query(
            "SELECT j.tenant_id FROM provisioning_jobs j JOIN tenants t ON t.id=j.tenant_id WHERE j.status IN ('pending','running') ORDER BY j.created_at",
          )
        ).rows.map((r) => r.tenant_id)
      } finally {
        await db.end()
      }
    }
    for (const id of queue) {
      try {
        const result = await install(config, id, { retry: args.includes("--retry") })
        console.log(id, result)
        if (result === "succeeded")
          await sendInvite(id, remote).catch(() =>
            console.warn("Controleer de uitnodiging in Superadmin. De installatie is voltooid."),
          )
      } catch {
        console.error("Installatie niet voltooid. Controleer de doelconfiguratie en Achtergrondtaken.")
        if (!watch) process.exitCode = 1
      }
    }
    if (watch) await wait(3000)
  } while (watch)
} catch {
  console.error("Controleer de configuratie. Gebruik een tenant-UUID of --watch voor de lokale wachtrij.")
  process.exitCode = 1
}
