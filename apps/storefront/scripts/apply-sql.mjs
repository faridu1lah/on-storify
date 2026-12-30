import { directUrl } from "./direct-url.mjs"
import fs from "node:fs/promises"
import path from "node:path"
import process from "node:process"
import { Pool } from "pg"


async function main() {
  const fileArg = process.argv[2]
  if (!fileArg) {
    throw new Error("Usage: node scripts/apply-sql.mjs <sql-file>")
  }

  const databaseUrl = directUrl()

  const sqlPath = path.resolve(process.cwd(), fileArg)
  const sql = await fs.readFile(sqlPath, "utf8")
  const onlyIfCompanyEmpty = process.argv.includes("--if-company-empty")

  const pool = new Pool({
    connectionString: databaseUrl,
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
