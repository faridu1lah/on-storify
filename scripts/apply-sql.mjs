import fs from "node:fs/promises"
import path from "node:path"
import process from "node:process"
import { Pool } from "pg"

async function getDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL

  const envPath = path.resolve(process.cwd(), ".env")
  const envRaw = await fs.readFile(envPath, "utf8").catch(() => "")
  const match = envRaw.match(/^DATABASE_URL=(.+)$/m)
  if (!match?.[1]) return ""

  const value = match[1].trim()
  return value.replace(/^['"]|['"]$/g, "")
}

function isLocalHost(hostname) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1"
}

function normalizeDatabaseUrl(raw) {
  try {
    const url = new URL(raw)
    if (isLocalHost(url.hostname)) return raw

    const current = url.searchParams.get("sslmode")
    if (!current || current === "prefer" || current === "require" || current === "verify-ca") {
      url.searchParams.set("sslmode", "verify-full")
      return url.toString()
    }

    return raw
  } catch {
    return raw
  }
}

async function main() {
  const fileArg = process.argv[2]
  if (!fileArg) {
    throw new Error("Usage: node scripts/apply-sql.mjs <sql-file>")
  }

  const databaseUrl = await getDatabaseUrl()
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set (and .env has no DATABASE_URL)")
  }

  const sqlPath = path.resolve(process.cwd(), fileArg)
  const sql = await fs.readFile(sqlPath, "utf8")
  const onlyIfCompanyEmpty = process.argv.includes("--if-company-empty")

  const pool = new Pool({
    connectionString: normalizeDatabaseUrl(databaseUrl),
  })

  try {
    if (onlyIfCompanyEmpty) {
      const client = await pool.connect()
      try {
        await client.query("BEGIN")
        await client.query("SELECT pg_advisory_xact_lock(1936613474)")
        const company = await client.query("SELECT 1 FROM company LIMIT 1")
        if (company.rowCount) {
          await client.query("COMMIT")
          console.log(`Skipped SQL file: ${fileArg} (company table is not empty)`)
          return
        }
        await client.query(sql)
        await client.query("COMMIT")
      } catch (error) {
        await client.query("ROLLBACK")
        throw error
      } finally {
        client.release()
      }
    } else {
      await pool.query(sql)
    }
    console.log(`Applied SQL file: ${fileArg}`)
  } finally {
    await pool.end()
  }
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
