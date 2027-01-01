import { createHmac } from "node:crypto"
import { request as http } from "node:http"
import { request as https } from "node:https"
import { requireSafe } from "./install/provider.mjs"

export function mailHeaders(key, id, stamp = String(Date.now())) {
  requireSafe(key?.length >= 32)
  return {
    "x-worker-time": stamp,
    "x-worker-signature": createHmac("sha256", key)
      .update("mail-v1/" + id + "/" + stamp)
      .digest("hex"),
  }
}

export async function shopMail(c, id, slug) {
  requireSafe(/^[a-z0-9][a-z0-9-]{0,62}$/.test(slug))
  const local = c.provider === "docker"
  requireSafe(local ? c.domain === "localhost" : c.provider === "neon")
  const host = slug + "." + c.domain
  const authority = local ? host + ":" + c.port : host
  const headers = {
    host: authority,
    origin: (local ? "http://" : "https://") + authority,
    ...mailHeaders(c.secret, id),
  }
  await new Promise((resolve, reject) => {
    const req = (local ? http : https)(
      {
        hostname: local ? "127.0.0.1" : host,
        port: local ? c.port : 443,
        method: "POST",
        path: "/api/internal/mail",
        headers,
        signal: AbortSignal.timeout(55000),
      },
      (res) => {
        res.resume()
        res.on("error", reject)
        res.on("end", () =>
          res.statusCode === 200 && res.headers["content-type"]?.includes("application/json")
            ? resolve()
            : reject(Error("Mailroute niet beschikbaar")),
        )
      },
    )
    req.on("error", reject)
    req.end()
  })
}
