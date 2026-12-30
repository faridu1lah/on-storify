// SQL tooling must be given an explicit migration target, never a request pool.
export function directUrl() {
  try {
    const url = new URL(process.env.TENANT_DIRECT_URL)
    if (!["postgresql:", "postgres:"].includes(url.protocol) || !url.username ||
        url.pathname.length < 2 || url.hostname.includes("-pooler.")) throw Error()
    if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
      url.searchParams.set("sslmode", "verify-full")
    return url.href
  } catch {
    throw Error("Set TENANT_DIRECT_URL to a direct PostgreSQL connection")
  }
}
