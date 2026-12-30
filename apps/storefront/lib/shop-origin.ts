function isLocalShopHost(hostname: string) {
  return hostname.endsWith(".localhost") || ["localhost", "127.0.0.1", "[::1]"].includes(hostname)
}

export function normalizeShopOrigin(raw?: string | null) {
  const value = raw?.trim()
  if (!value || !/^https?:\/\/[^/?#@\\\s]+\/?$/i.test(value)) return ""
  try {
    const url = new URL(value)
    const local = isLocalShopHost(url.hostname)
    if (url.protocol !== "https:" && !local) return ""
    return url.origin
  } catch {
    return ""
  }
}

export function legacyShopOrigin(env: Record<string, string | undefined>) {
  return normalizeShopOrigin(env.APP_URL) || normalizeShopOrigin(env.NEXT_PUBLIC_APP_URL)
}
