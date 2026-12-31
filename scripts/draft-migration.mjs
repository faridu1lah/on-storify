import { cpSync, mkdtempSync, readdirSync, rmSync, copyFileSync, constants } from "node:fs"
import { randomBytes } from "node:crypto"
import { execFileSync } from "node:child_process"
import { connect, localConfig } from "./platform-local.mjs"
import { requireSafe } from "./install/provider.mjs"

const [scope, name] = process.argv.slice(2)
requireSafe(["platform", "tenant"].includes(scope) && /^[a-z][a-z0-9_]{1,60}$/.test(name || ""))
const { url } = localConfig()
const admin = await connect(url("postgres", "postgres"))
const suffix = randomBytes(8).toString("hex")
const dev = "draft_" + suffix,
  shadow = "shadow_" + suffix
const created = []
const root = "database/" + scope + "/"
const scratch = mkdtempSync("database/.draft-") + "/"
try {
  for (const entry of ["migrations", "prisma.config.ts", "schema.prisma"])
    cpSync(root + entry, scratch + entry, { recursive: true })
  const existing = new Set(readdirSync(scratch + "migrations"))
  for (const db of [dev, shadow]) {
    await admin.query("CREATE DATABASE " + db)
    created.push(db)
    await admin.query("REVOKE CONNECT ON DATABASE " + db + " FROM PUBLIC")
  }
  const key = scope.toUpperCase()
  execFileSync(
    process.execPath,
    [
      "node_modules/prisma/build/index.js",
      "migrate",
      "dev",
      "--create-only",
      "--name",
      name,
      "--config",
      scratch + "prisma.config.ts",
    ],
    {
      stdio: "inherit",
      env: {
        HOME: process.env.HOME,
        PATH: process.env.PATH,
        CHECKPOINT_DISABLE: "1",
        [key + "_DIRECT_URL"]: url(dev, "postgres"),
        [key + "_SHADOW_URL"]: url(shadow, "postgres"),
      },
    },
  )
  for (const folder of readdirSync(scratch + "migrations")) {
    if (existing.has(folder)) continue
    const output = root + folder + ".draft.sql"
    copyFileSync(scratch + "migrations/" + folder + "/migration.sql", output, constants.COPYFILE_EXCL)
    console.log("Controleer het SQL-concept buiten de migratiemap", output)
  }
} finally {
  rmSync(scratch, { recursive: true, force: true })
  for (const db of created.reverse()) await admin.query("DROP DATABASE " + db + " WITH (FORCE)")
  await admin.end()
}
