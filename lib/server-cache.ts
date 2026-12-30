type ServerCacheEntry<T> = {
  value: T
  expiresAt: number
}

const serverCache = new Map<string, ServerCacheEntry<unknown>>()

export function getServerCachedValue<T>(key: string): T | undefined {
  const entry = serverCache.get(key) as ServerCacheEntry<T> | undefined
  if (!entry) return undefined
  if (entry.expiresAt <= Date.now()) {
    serverCache.delete(key)
    return undefined
  }
  return entry.value
}

export function setServerCachedValue<T>(key: string, value: T, ttlMs: number) {
  serverCache.set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
  })
}

export function invalidateServerCache(key: string) {
  serverCache.delete(key)
}

export function invalidateServerCacheByPrefix(prefix: string) {
  for (const key of serverCache.keys()) {
    if (key.startsWith(prefix)) {
      serverCache.delete(key)
    }
  }
}
