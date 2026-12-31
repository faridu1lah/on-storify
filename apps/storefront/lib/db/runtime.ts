import "server-only"
import { shopHost, UnknownShop } from "../shop-host"
import { createDecipheriv, createHash } from "node:crypto"
import { Pool } from "pg"
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient as Platform } from "../../../../database/platform/generated/client"
import { PrismaClient as Shop } from "../../../../database/tenant/generated/client"

export type Route = {
  primary_hostname: string
  tenant_id: string
  database_id: string
  encrypted_connection_url: string
}

function pool(raw: string, max: number, timeout: number) {
  const url = new URL(raw)
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.username || !url.password || url.pathname.length < 2)
    throw Error("Invalid database configuration")
  if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname))
    url.searchParams.set("sslmode", "verify-full")
  const db = new Pool({
    connectionString: url.href, max, connectionTimeoutMillis: timeout,
    idleTimeoutMillis: 15_000, statement_timeout: 20_000, idle_in_transaction_session_timeout: 30_000,
  })
  db.on("error", () => console.error("Idle database connection failed"))
  return db
}

function connection(route: Route) {
  try {
    const [version, payload] = route.encrypted_connection_url.split(":")
    if (!/^v[1-9]\d*$/.test(version)) throw Error()
    const key = process.env["TENANT_CREDENTIALS_KEY_" + version.toUpperCase()]
      ?? (version === "v1" ? process.env.TENANT_CREDENTIALS_KEY : undefined)
    if (!key || !/^[0-9a-f]{64}$/i.test(key)) throw Error()
    const data = Buffer.from(payload, "base64")
    const cipher = createDecipheriv("aes-256-gcm", Buffer.from(key, "hex"), data.subarray(0, 12))
    cipher.setAAD(Buffer.from(route.tenant_id))
    cipher.setAuthTag(data.subarray(-16))
    return Buffer.concat([cipher.update(data.subarray(12, -16)), cipher.final()]).toString()
  } catch {
    throw Error("Tenant credentials unavailable")
  }
}

function shop(route: Route, max: number, timeout: number) {
  try {
    const pg = pool(connection(route), max, timeout)
    const prisma = new Shop({ adapter: new PrismaPg(pg), errorFormat: "minimal" })
    return { pg, prisma, users: 0, lastUsed: Date.now(), obsolete: false }
  } catch {
    throw Error("Invalid tenant database configuration")
  }
}

type Entry = ReturnType<typeof shop>

// A lease covers a complete operation, including time queued for a connection.
export class ShopPools {
  private entries = new Map<string, Entry>()
  private closing = 0
  constructor(
    private limit = 6, private connections = 4,
    private timeout = 3000, private idle = 60_000,
  ) {}

  private async close(key: string, entry: Entry) {
    if (entry.users || this.entries.get(key) !== entry) return
    this.entries.delete(key)
    this.closing++
    try {
      try { await entry.prisma.$disconnect() } finally { await entry.pg.end() }
    } finally { this.closing-- }
  }

  async sweep(now = Date.now()) {
    for (const [key, entry] of this.entries)
      if (entry.obsolete || now - entry.lastUsed >= this.idle) await this.close(key, entry)
  }

  async acquire(route: Route) {
    if (!route?.tenant_id || !route.database_id) throw Error("Tenant context required")
    const prefix = route.tenant_id + ":"
    const key = prefix + route.database_id + ":" + createHash("sha256").update(route.encrypted_connection_url).digest("hex")
    for (const [id, old] of this.entries) {
      if (id.startsWith(prefix) && id !== key) {
        old.obsolete = true
        if (!old.users) await this.close(id, old)
      }
    }
    if (!this.entries.has(key) && this.entries.size + this.closing >= this.limit) {
      const oldest = [...this.entries].filter(([, e]) => !e.users).sort((a,b) => a[1].lastUsed - b[1].lastUsed)[0]
      if (oldest) await this.close(...oldest)
    }
    let entry = this.entries.get(key)
    if (!entry) {
      if (this.entries.size + this.closing >= this.limit) throw Error("Tenant pool capacity reached")
      entry = shop(route, this.connections, this.timeout)
      this.entries.set(key, entry)
    }
    entry.users++
    let released = false
    return { pg: entry.pg, prisma: entry.prisma, release: () => {
      if (released) return
      released = true
      entry.users--
      entry.lastUsed = Date.now()
      if (entry.obsolete && !entry.users)
        void this.close(key, entry).catch(() => console.error("Database disposal failed"))
    }}
  }
}

function createRuntime() {
  const url = process.env.PLATFORM_DATABASE_READ_URL
  if (!url) throw Error("Platform connection missing")
  try {
    const platform = new Platform({adapter: new PrismaPg(pool(url, 4, 3000), {disposeExternalPool:true}), errorFormat:"minimal"})
    const shops = new ShopPools()
    const timer = setInterval(() => {
      void shops.sweep().catch(() => console.error("Database disposal failed"))
    }, 15_000)
    timer.unref()
    return { platform, shops, timer }
  } catch {
    throw Error("Platform connection invalid")
  }
}

const shared = globalThis as typeof globalThis & { onStorifyDb?: ReturnType<typeof createRuntime> }
export function runtime() {
  return shared.onStorifyDb ??= createRuntime()
}



export async function lookupShop(host: string) {
  const { hostname } = shopHost(host)
  const rows = await runtime().platform.$queryRaw<(Route & { status: string })[]>`
    SELECT tenant_id, database_id, primary_hostname, encrypted_connection_url, status::text AS status FROM storefront_routes
    WHERE hostname = ${hostname}`
    .catch(() => { throw Error("Platform unavailable") })
  if (rows.length !== 1) throw new UnknownShop("Unknown or inactive shop")
  return rows[0]
}

export async function resolveHost(host: string, access?: string | null) {
  const route = await lookupShop(host)
  if (route.status === "active" || (route.status === "setup" && access === "setup")
      || (route.status === "suspended" && access === "callback")) return route
  throw new UnknownShop("Unknown or inactive shop")
}

export async function callbackShop(id:string){
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))throw new UnknownShop()
  const rows=await runtime().platform.$queryRaw<(Route & {status:string})[]>`
    SELECT tenant_id,database_id,primary_hostname,encrypted_connection_url,status::text AS status FROM storefront_routes
    WHERE tenant_id=${id}::uuid AND hostname=primary_hostname AND status IN ('active','suspended')`
  if(rows.length!==1)throw new UnknownShop()
  return rows[0]
}
