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

export function trustedOrigin(host: string) {
  const local = host.endsWith(".localhost")
  const origin = normalizeShopOrigin(
    local ? "http://" + host + ":" + (process.env.LOCAL_STOREFRONT_PORT || "3000") : "https://" + host,
  )
  if (!origin || new URL(origin).hostname !== host) throw Error("Invalid primary hostname")
  return origin
}

export function shopUrl(origin: string, path: string) {
  const target = new URL(path, origin + "/")
  if (target.origin !== origin || target.username || target.password) throw Error("Invalid shop link")
  return target.href
}
