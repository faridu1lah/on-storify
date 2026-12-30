function parseCacheTtlMs(value: string | undefined, fallbackMs: number) {
  if (!value) return fallbackMs

  const parsed = Number.parseInt(value, 10)
  if (!Number.isFinite(parsed) || parsed <= 0) return fallbackMs
  return parsed
}

export function getCompanyCacheTtlMs() {
  return parseCacheTtlMs(process.env.COMPANY_CACHE_TTL_MS, 15 * 60 * 1000)
}

export function getProfileCacheTtlMs() {
  return parseCacheTtlMs(process.env.PROFILE_CACHE_TTL_MS, 5 * 60 * 1000)
}

export function getSessionCacheTtlMs() {
  return parseCacheTtlMs(process.env.SESSION_CACHE_TTL_MS, 5 * 60 * 1000)
}

export function getMenuCacheTtlMs() {
  return parseCacheTtlMs(process.env.MENU_CACHE_TTL_MS, 15 * 60 * 1000)
}

export function tenantKey(id: string, key: string) {
  if (!id) throw Error("Missing tenant cache context")
  return `tenant:${id}:${key}`
}
