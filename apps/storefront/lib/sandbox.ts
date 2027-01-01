import "server-only"

export function sandbox() {
  const flag = process.env.LOCAL_SANDBOX
  const database = process.env.PLATFORM_DATABASE_READ_URL
  const local =
    database?.startsWith("postgres") &&
    ["127.0.0.1", "localhost", "[::1]"].includes(new URL(database).hostname)
  if (!flag) {
    if (local) throw Error("Enable LOCAL_SANDBOX for local delivery")
    return false
  }
  if (
    flag !== "1" ||
    !local ||
    process.env.PLATFORM_DOMAIN ||
    process.env.VERCEL ||
    process.env.RAILWAY_ENVIRONMENT_ID
  )
    throw Error("Invalid sandbox configuration")
  return true
}
