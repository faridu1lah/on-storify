import { serve, settings } from "./service.mjs"

const controller = new AbortController()
function log(event, data = {}) {
  const line = JSON.stringify({ time: new Date().toISOString(), event, ...data })
  if (event.endsWith("_error") || event.endsWith("_failed")) console.error(line)
  else console.log(line)
}
for (const name of ["SIGTERM", "SIGINT"])
  process.once(name, () => {
    log("stopping")
    controller.abort()
  })
try {
  const options = settings(process.env, process.argv.slice(2))
  await serve({ ...options, log, signal: controller.signal })
} catch {
  log("worker_error", { message: "Controleer de workerinstellingen en het gekozen doel." })
  process.exitCode = 1
}
