import { connect } from "./platform-local.mjs"
import { local, requireSafe } from "./install/provider.mjs"
import { enqueue, resume, runBatch } from "./rollout.mjs"
let db
try {
  const c = local()
  db = await connect(c.platform)
  const args = process.argv.slice(2)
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
  console.error("Controleer de lokale tenant-ID, doelregistratie en openstaande opdrachten.")
  process.exitCode = 1
} finally {
  await db?.end()
}
