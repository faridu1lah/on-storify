export class UnknownShop extends Error {}

export function shopHost(raw: string | null) {
  const match = raw?.toLowerCase().match(/^([a-z0-9.-]+?)(?:\.)?(?::([1-9]\d{0,4}))?$/)
  if (!match || Number(match[2]) > 65535 || match[1].length > 253 ||
      !match[1].split(".").every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)))
    throw new UnknownShop("Missing or invalid shop host")
  const hostname = match[1]
  const local = hostname.endsWith(".localhost")
  const origin = new URL((local ? "http://" : "https://") + hostname + (match[2] ? ":" + match[2] : "")).origin
  return { hostname, origin, local }
}
