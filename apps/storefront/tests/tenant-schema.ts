import { readFileSync, readdirSync } from "node:fs"

// PGlite runs in memory and has no Postgres endpoint for the Prisma CLI.
const root = "../../database/tenant/migrations"
export const tenantSchema = readdirSync(root, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && /^\d+_/.test(entry.name))
  .map(entry => entry.name)
  .sort()
  .map(name => readFileSync(root + "/" + name + "/migration.sql", "utf8"))
  .join("\n")
  .replace("CREATE EXTENSION IF NOT EXISTS pgcrypto;", "")
