import { connect } from "./platform-local.mjs"
import { local, neon, requireSafe } from "./install/provider.mjs"
import { enqueue, resume, runBatch } from "./rollout.mjs"
let db
try {
  const args = process.argv.slice(2)
  const remote = args[0] === "--neon"
  if (remote) args.shift()
  const c = remote ? neon(process.env) : local()
  db = await connect(c.platform)
  requireSafe(
    args.length === 1 ||
      (args[0] === "--release" && args.length > 2) ||
      (args[0] === "--retry" && args.length === 2),
  )
  const batch =
    args[0] === "--retry"
      ? await resume(db, args[1])
      : await enqueue(db, c, args[0] === "--release" ? args.slice(1) : args)
  const report = await runBatch(db, c, batch)
  console.table(report)
  if (report.some((r) => r.status !== "succeeded")) process.exitCode = 1
} catch {
  console.error("Controleer de tenant-ID, doelregistratie en openstaande opdrachten.")
  process.exitCode = 1
} finally {
  await db?.end()
}
