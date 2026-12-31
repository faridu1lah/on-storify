import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { requireSafe, withTarget } from "./provider.mjs"

export async function migrate(t) {
  await withTarget(t, async (db) => {
    const {
      rows: [row],
    } = await db.query(
      "SELECT to_regclass('public._prisma_migrations') AS history, count(*)::int AS tables FROM pg_tables WHERE schemaname='public'",
    )
    requireSafe(!row.tables || row.history)
  })
  await promisify(execFile)(
    process.execPath,
    [
      "node_modules/prisma/build/index.js",
      "migrate",
      "deploy",
      "--config",
      "database/tenant/prisma.config.ts",
    ],
    {
      timeout: 120000,
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        CHECKPOINT_DISABLE: "1",
        TENANT_DIRECT_URL: t.direct,
      },
    },
  )
  await withTarget(t, async (db) =>
    requireSafe(
      (
        await db.query(
          "SELECT FROM _prisma_migrations WHERE migration_name='0011_order_payment_lookup' AND finished_at IS NOT NULL",
        )
      ).rowCount === 1,
    ),
  )
}
