import fs from "node:fs/promises"
import path from "node:path"
import process from "node:process"
import crypto from "node:crypto"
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

function checksum(content) {
  return crypto.createHash("sha256").update(content).digest("hex")
}

async function listMigrationFiles(migrationsDir) {
  const entries = await fs.readdir(migrationsDir, { withFileTypes: true }).catch(() => [])
  return entries
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".sql"))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b))
}

async function ensureMigrationsTable(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id BIGSERIAL PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      checksum TEXT NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)
}

async function main() {
  const databaseUrl = await getDatabaseUrl()
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set (and .env has no DATABASE_URL)")
  }

  const migrationsDir = path.resolve(process.cwd(), "db/migrations")
  const files = await listMigrationFiles(migrationsDir)
  if (files.length === 0) {
    console.log("No migration files found.")
    return
  }

  const pool = new Pool({
    connectionString: normalizeDatabaseUrl(databaseUrl),
  })

  try {
    await ensureMigrationsTable(pool)

    for (const file of files) {
      const fullPath = path.join(migrationsDir, file)
      const sql = await fs.readFile(fullPath, "utf8")
      const fileChecksum = checksum(sql)

      const existing = await pool.query(
        `SELECT checksum FROM schema_migrations WHERE name = $1 LIMIT 1`,
        [file]
      )

      if (existing.rows[0]) {
        if (existing.rows[0].checksum !== fileChecksum) {
          throw new Error(`Migration checksum mismatch for ${file}. Create a new migration instead of editing applied one.`)
        }
        console.log(`Skipped ${file} (already applied)`)
        continue
      }

      const client = await pool.connect()
      try {
        await client.query("BEGIN")
        await client.query(sql)
        await client.query(
          `INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)`,
          [file, fileChecksum]
        )
        await client.query("COMMIT")
        console.log(`Applied ${file}`)
      } catch (error) {
        await client.query("ROLLBACK")
        throw error
      } finally {
        client.release()
      }
    }

    console.log("Migrations complete.")
  } finally {
    await pool.end()
  }
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
