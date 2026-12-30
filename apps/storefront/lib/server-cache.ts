import { tenantKey } from "./cache-config"
import { tenantId } from "./db"
import { cache } from "react"

type ServerCacheEntry<T> = {
  value: T
  expiresAt: number
}

// Keep memoization inside one server render. Outside React this safely misses.
const serverCache = cache(() => new Map<string, ServerCacheEntry<unknown>>())

export async function getServerCachedValue<T>(key: string): Promise<T | undefined> {
  key = tenantKey(await tenantId(), key)
  const entry = serverCache().get(key) as ServerCacheEntry<T> | undefined
  if (!entry) return undefined
  if (entry.expiresAt <= Date.now()) {
    serverCache().delete(key)
    return undefined
  }
  return entry.value
}

export async function setServerCachedValue<T>(key: string, value: T, ttlMs: number) {
  key = tenantKey(await tenantId(), key)
  serverCache().set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
  })
}

export async function invalidateServerCache(key: string) {
  key = tenantKey(await tenantId(), key)
  serverCache().delete(key)
}

export async function invalidateServerCacheByPrefix(prefix: string) {
  prefix = tenantKey(await tenantId(), prefix)
  for (const key of serverCache().keys()) {
    if (key.startsWith(prefix)) {
      serverCache().delete(key)
    }
  }
}
