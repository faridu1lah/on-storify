import http from "node:http"
import https from "node:https"
import { requireSafe, withTarget } from "./provider.mjs"

export async function identity(t, shop) {
  await withTarget(
    t,
    async (db) => {
      const result = await db.query(
        "SELECT id,public_url,has_schema_privilege('public','CREATE') AS ddl,has_table_privilege('_prisma_migrations','UPDATE') AS migrate FROM company",
      )
      const [row] = result.rows
      requireSafe(
        result.rowCount === 1 &&
          row.id === shop.id &&
          row.public_url === shop.origin &&
          !row.ddl &&
          !row.migrate,
      )
    },
    true,
  )
}

export async function reachable(db, shop) {
  const route = await db.query(
    "SELECT t.id AS tenant_id FROM tenants t JOIN tenant_domains d ON d.tenant_id=t.id JOIN tenant_databases b ON b.tenant_id=t.id WHERE d.hostname=$1 AND d.is_primary AND d.status='active' AND b.status='active' AND t.status='setup'",
    [shop.host],
  )
  requireSafe(route.rowCount === 1 && route.rows[0].tenant_id === shop.id)
  const origin = new URL(shop.origin)
  const local = origin.protocol === "http:"
  await new Promise((resolve, reject) => {
    const req = (local ? http : https).get(
      {
        hostname: local ? "127.0.0.1" : origin.hostname,
        port: origin.port || 443,
        path: "/login",
        headers: { host: origin.host },
      },
      (res) => {
        let html = ""
        res.setEncoding("utf8")
        res.on("data", (chunk) => {
          if (html.length < 4000000) html += chunk
        })
        res.on("error", reject)
        res.on("end", () =>
          res.statusCode === 200 && html.includes(shop.host) && !html.includes("data-dgst=")
            ? resolve()
            : reject(Error("Login onbereikbaar")),
        )
      },
    )
    req.setTimeout(15000, () => req.destroy(Error("Timeout")))
    req.on("error", reject)
  })
}
