import "server-only"
import { AsyncLocalStorage } from "node:async_hooks"
import { cache } from "react"
import { headers } from "next/headers"
import type { PoolClient, QueryResultRow } from "pg"
import { resolveHost, runtime, type Route } from "./db/runtime"

const jobs = new AsyncLocalStorage<Route>()
const requestRoute = cache(async () => {
  const h = await headers()
  return resolveHost(h.get("host") ?? "", h.get("x-shop-access"))
})
const context = () => jobs.getStore() ?? requestRoute()

export async function tenantId() {
  return (await context()).tenant_id
}

export async function primaryShopOrigin(saved?: string | null) {
  const { primary_hostname: host } = await context()
  if (!host.endsWith(".localhost")) return "https://" + host
  if (saved) {
    const url = new URL(saved)
    if (url.hostname === host) return url.origin
  }
  return "http://" + host + ":3000"
}

export async function forEachActiveShop(task: () => Promise<unknown>) {
  const routes = await runtime().platform.$queryRaw<Route[]>`
    SELECT tenant_id, database_id, primary_hostname, encrypted_connection_url FROM storefront_routes
    WHERE hostname = primary_hostname AND status = 'active'`
  for (const route of routes) {
    try { await jobs.run(route, task) }
    catch { console.error("Shop task failed", route.tenant_id) }
  }
}

type Lease = Awaited<ReturnType<ReturnType<typeof runtime>["shops"]["acquire"]>>
async function lease() {
  const route = await context()
  return runtime().shops.acquire(route)
}

export async function withShop<T>(work: (client: Lease["prisma"]) => Promise<T>) {
  const entry = await lease()
  try { return await work(entry.prisma) } finally { entry.release() }
}

// Existing SQL and Prisma share one driver pool. Never move an open transaction.
export async function query<T extends QueryResultRow>(text: string, params: unknown[] = []) {
  const entry = await lease()
  try { return await entry.pg.query<T>(text, params) } finally { entry.release() }
}

async function connect(): Promise<PoolClient> {
  const entry = await lease()
  try {
    const client = await entry.pg.connect()
    const release = client.release.bind(client)
    client.release = (error) => {
      try { release(error) } finally { entry.release() }
    }
    return client
  } catch {
    entry.release()
    throw Error("Shop connection unavailable")
  }
}

export function getPool() { return { connect } }
