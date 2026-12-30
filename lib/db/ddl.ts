import { readdir, readFile } from "node:fs/promises"
import path from "node:path"
import { getPool } from "@/lib/db"

function splitSqlStatements(sql: string) {
  const statements: string[] = []
  let current = ""
  let inSingleQuote = false
  let inDoubleQuote = false
  let inLineComment = false
  let inBlockComment = false

  for (let i = 0; i < sql.length; i += 1) {
    const char = sql[i]
    const next = sql[i + 1]

    if (inLineComment) {
      if (char === "\n") {
        inLineComment = false
        current += char
      }
      continue
    }

    if (inBlockComment) {
      if (char === "*" && next === "/") {
        inBlockComment = false
        i += 1
      }
      continue
    }

    if (!inSingleQuote && !inDoubleQuote) {
      if (char === "-" && next === "-") {
        inLineComment = true
        i += 1
        continue
      }

      if (char === "/" && next === "*") {
        inBlockComment = true
        i += 1
        continue
      }
    }

    if (char === "'" && !inDoubleQuote) {
      const escaped = inSingleQuote && next === "'"
      current += char
      if (escaped) {
        current += next
        i += 1
      } else {
        inSingleQuote = !inSingleQuote
      }
      continue
    }

    if (char === `"` && !inSingleQuote) {
      inDoubleQuote = !inDoubleQuote
      current += char
      continue
    }

    if (char === ";" && !inSingleQuote && !inDoubleQuote) {
      const statement = current.trim()
      if (statement) statements.push(statement)
      current = ""
      continue
    }

    current += char
  }

  const trailing = current.trim()
  if (trailing) statements.push(trailing)
  return statements
}

async function readSqlFiles() {
  const dbDir = path.join(process.cwd(), "db")
  const migrationsDir = path.join(dbDir, "migrations")
  const files = [path.join(dbDir, "schema.sql")]

  const migrationEntries = await readdir(migrationsDir)
  const migrationFiles = migrationEntries.filter((entry) => entry.endsWith(".sql")).sort()
  for (const file of migrationFiles) {
    files.push(path.join(migrationsDir, file))
  }

  return Promise.all(
    files.map(async (filePath) => ({
      name: path.relative(process.cwd(), filePath),
      sql: await readFile(filePath, "utf8"),
    }))
  )
}

export async function runDdl() {
  const files = await readSqlFiles()
  const client = await getPool().connect()

  try {
    await client.query("BEGIN")

    for (const file of files) {
      const statements = splitSqlStatements(file.sql)
      for (const statement of statements) {
        await client.query(statement)
      }
    }

    await client.query("COMMIT")

    return {
      files: files.map((file) => file.name),
      statementCount: files.reduce((total, file) => total + splitSqlStatements(file.sql).length, 0),
    }
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }
}
