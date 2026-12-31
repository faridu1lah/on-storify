import { setTimeout as wait } from "node:timers/promises"
import { local } from "./install/provider.mjs"
import { connect } from "./platform-local.mjs"
import { tick } from "./maintenance.mjs"
const watch = process.argv.includes("--watch")
do {
  let db
  try {
    const c = local()
    db = await connect(c.platform)
    await tick(db, c)
  } catch {
    console.error("Controleer de lokale wachtrij en Docker-verbinding.")
    if (!watch) process.exitCode = 1
  } finally {
    await db?.end()
  }
  if (watch) await wait(5000)
} while (watch)
