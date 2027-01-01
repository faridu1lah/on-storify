import { createServer, request } from "node:http"
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import { pathToFileURL } from "node:url"

const states = ["open", "paid", "failed", "expired", "canceled"]
export async function simulator(port) {
  const payments = new Map()
  const origin = "http://127.0.0.1:18026"
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store")
    res.setHeader("Referrer-Policy", "same-origin")
    res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'")
    const end = (code, body = "") => res.writeHead(code).end(body)
    try {
      if (req.headers.host !== "127.0.0.1:18026" || (req.headers.origin && req.headers.origin !== origin))
        return end(403)
      let body = ""
      for await (const part of req) {
        body += part
        if (body.length > 4096) return end(413)
      }
      if (
        req.url === "/create" &&
        req.method === "POST" &&
        req.headers["content-type"] === "application/json"
      ) {
        const { metadata, amount, redirectUrl, cancelUrl, webhookUrl } = JSON.parse(body)
        for (const target of [redirectUrl, cancelUrl, webhookUrl]) {
          const u = new URL(target)
          if (
            u.protocol !== "http:" ||
            !u.hostname.endsWith(".localhost") ||
            u.port !== String(port) ||
            u.username ||
            u.password
          )
            return end(400)
        }
        const hook = new URL(webhookUrl)
        if (
          hook.hostname !== "hooks.localhost" ||
          hook.pathname !== "/api/mollie/webhook" ||
          hook.searchParams.get("tenant") !== metadata.tenantId
        )
          return end(400)
        const id = "local_" + randomUUID()
        const payment = {
          id,
          amount,
          metadata,
          status: "open",
          mode: "test",
          links: { checkout: { href: origin + "/pay/" + id } },
        }
        payments.set(id, { payment, redirectUrl, cancelUrl, hook })
        return end(201, JSON.stringify(payment))
      }
      const [, action, id] = req.url.split("/")
      if (action === "ledger" && req.method === "GET" && /^[a-f0-9-]{36}$/.test(id)) {
        res.setHeader("Content-Type", "application/json")
        return end(
          200,
          JSON.stringify(
            [...payments.values()].map((item) => item.payment).filter((p) => p.metadata.tenantId === id),
          ),
        )
      }
      const item = payments.get(id)
      if (!item) return end(404)
      const { payment, hook } = item
      if (action === "read" && req.method === "GET") return end(200, JSON.stringify(payment))
      if (action !== "pay") return end(404)
      if (req.method === "GET") {
        res.setHeader("Content-Type", "text/html; charset=utf-8")
        return end(
          200,
          '<!doctype html><title>Testbetaling</title><h1>Lokale testbetaling</h1><form method="post">' +
            states.map((s) => '<button name="status" value="' + s + '">' + s + "</button>").join(" ") +
            "</form>",
        )
      }
      const status = new URLSearchParams(body).get("status")
      if (req.method !== "POST" || req.headers.origin !== origin || !states.includes(status)) return end(400)
      if (payment.status !== "open" && status !== payment.status) return end(409)
      payment.status = status
      const ok = await new Promise((resolve) => {
        const call = request(
          {
            hostname: "127.0.0.1",
            port,
            path: hook.pathname + hook.search,
            method: "POST",
            headers: { host: hook.host, "content-type": "application/x-www-form-urlencoded" },
          },
          (response) => {
            response.resume()
            resolve(response.statusCode === 200)
          },
        )
        call.on("error", () => resolve(false))
        call.setTimeout(15000, () => call.destroy())
        call.end("id=" + id)
      })
      if (!ok) return end(503, "Callback mislukt. Probeer dezelfde status opnieuw.")
      res.setHeader("Location", ["paid", "open"].includes(status) ? item.redirectUrl : item.cancelUrl)
      end(303)
    } catch {
      end(400)
    }
  })
  server.listen(18026, "127.0.0.1")
  await once(server, "listening")
  return { server, payments }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await simulator(process.env.LOCAL_STOREFRONT_PORT || 3000)
  console.log("Lokale betaalprovider actief op 127.0.0.1:18026")
}
