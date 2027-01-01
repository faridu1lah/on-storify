import { backupAndCheck } from "./recovery.mjs"
import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { destination } from "./rollout.mjs"
import { requireSafe } from "./install/provider.mjs"
const exec = promisify(execFile)

export async function localBackup(db, c, job) {
  requireSafe(c.provider === "docker")
  const id = job.tenant_id
  switch (job.kind) {
    case "Platformback-up":
      requireSafe(c.project === "on-storify-dev")
      return backupAndCheck("platform_dev")
    case "Back-upcontrole": {
      const t = await destination(db, c, id)
      if (c.project === "on-storify-dev") return backupAndCheck(t.name)
      // Verify every block of a fresh local archive without persisting customer data.
      return exec(
        "docker",
        [
          "exec",
          "on-storify-dev-db-1",
          "sh",
          "-ec",
          'set -o pipefail; pg_dump -U postgres -Fc "$1" | pg_restore -f /dev/null',
          "verify",
          t.name,
        ],
        { timeout: 180000 },
      )
    }
    default:
      throw Error("Onbekende lokale taak")
  }
}
