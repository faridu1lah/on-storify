import { Pool, type QueryResultRow } from "pg"

const connectionString = process.env.DATABASE_URL

export const isDbConfigured = Boolean(connectionString)

let pool: Pool | null = null

function isLocalHost(hostname: string) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1"
}

function normalizeDatabaseUrl(raw: string) {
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

export function getPool() {
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set")
  }

  if (!pool) {
    pool = new Pool({
      connectionString: normalizeDatabaseUrl(connectionString),
      max: 10,
    })
  }

  return pool
}

export async function query<T extends QueryResultRow>(text: string, params: unknown[] = []) {
  const db = getPool()
  const result = await db.query<T>(text, params)
  return result
}
