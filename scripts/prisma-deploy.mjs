import { execFile } from "node:child_process"
import { promisify } from "node:util"

export async function deploy(scope, direct) {
  if (!["platform", "tenant"].includes(scope)) throw Error("Onbekend Prisma-schema")
  try {
    await promisify(execFile)(
      process.execPath,
      [
        "node_modules/prisma/build/index.js",
        "migrate",
        "deploy",
        "--config",
        `database/${scope}/prisma.config.ts`,
      ],
      {
        timeout: 180000,
        env: {
          PATH: process.env.PATH,
          HOME: process.env.HOME,
          CHECKPOINT_DISABLE: "1",
          [scope.toUpperCase() + "_DIRECT_URL"]: direct,
        },
      },
    )
  } catch (error) {
    const code = error.stderr?.match(/\bP\d{4}\b/)?.[0] ?? "onbekend"
    throw Error(`Prisma migrate deploy mislukt voor ${scope} (${code})`)
  }
}
