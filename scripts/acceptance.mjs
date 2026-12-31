import { readdirSync, readFileSync } from "node:fs"
import sharp from "sharp"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
export async function measure(call, shops, admin) {
  const times = []
  let errors = 0,
    peak = 0
  for (let round = 0; round < 6; round++) {
    await Promise.all(
      Array.from({ length: 12 }, async (_, i) => {
        const s = shops[i % 2],
          start = performance.now()
        const res = await call(s.host, "/api/company")
        times.push(performance.now() - start)
        if (res.code !== 200 || res.json().settings.primaryColor !== s.color) errors++
      }),
    )
    const counts = await admin.query(
      "SELECT count(*)::int n FROM pg_stat_activity WHERE datname=ANY($1) AND usename!='postgres' GROUP BY datname",
      [shops.map((s) => s.name)],
    )
    peak = Math.max(peak, ...counts.rows.map((r) => r.n))
  }
  times.sort((a, b) => a - b)
  console.log(
    "Acceptatie",
    JSON.stringify({
      requests: times.length,
      errors,
      p95ms: Math.ceil(times[Math.ceil(times.length * 0.95) - 1]),
      connectionsPerShop: peak,
    }),
  )
  assert.equal(errors, 0)
  assert.ok(peak > 0 && peak <= 4)
}

export async function accept(call, shops) {
  for (const [s, auth] of shops) {
    const [other, wrong] = shops.find(([x]) => x !== s)
    const host = s.host,
      tag = "fixture-" + host
    const api = async (path, body, method = body ? "POST" : "GET", session = auth) => {
      const r = await call(host, "/api/" + path, { ...session, body, method })
      assert.ok([200, 201].includes(r.code), path + " " + r.code)
      return r
    }
    const id = (await s.db.query("SELECT id FROM products WHERE slug='shirt'")).rows[0].id
    let denied = 0
    for (const area of ["admin", "account"]) {
      const base = "apps/storefront/app/api/" + area
      for (const file of readdirSync(base, { recursive: true }).filter((f) => f.endsWith("/route.ts"))) {
        const route = "/api/" + area + "/" + file.slice(0, -9).replace("[id]", id)
        if (["/api/account/checkout", "/api/account/shipping-quote"].includes(route)) continue
        const src = readFileSync(base + "/" + file, "utf8")
        for (const [, method] of src.matchAll(/export async function (GET|PUT|POST|DELETE|PATCH)\(/g)) {
          const result = await call(host, route, {
            ...wrong,
            method,
            body: method === "GET" ? undefined : {},
          })
          assert.equal(result.code, 401, method + " " + route)
          denied++
        }
      }
    }
    assert.ok(denied > 40)
    console.log("OK · geweigerde API-verzoeken met sessie van andere winkel", denied)
    const line = { productId: id, quantity: 1 }
    await api("account/cart", line, "PUT")
    assert.ok((await api("account/cart")).text.includes(id))
    for (const [path, method, body] of [
      ["account/cart", "PUT", { ...line, quantity: 8 }],
      ["account/orders", "GET"],
      ["admin/orders/export", "GET"],
      ["admin/products", "DELETE", { productId: id }],
      ["admin/discounts", "POST", { code: "OTHER", type: "fixed", value: 2 }],
    ]) {
      const res = await call(host, "/api/" + path, { ...wrong, method, body })
      assert.ok([401, 403].includes(res.code), path + " " + res.code)
    }
    assert.equal((await s.db.query("SELECT quantity FROM cart_items")).rows[0].quantity, 1)
    await api("admin/discounts", { code: "SAME", type: "fixed", value: host === "alpha" ? 2 : 3 })
    await api("admin/pages", { slug: "shared", title: tag, content: "<p>" + tag + "</p>", isPublished: true })
    await api(
      "admin/menus",
      {
        menus: [
          { name: tag, placement: "header", items: [{ label: tag, linkType: "custom", href: "/shared" }] },
        ],
      },
      "PATCH",
    )
    await api("admin/employees", {
      name: tag,
      role: "employee",
      email: "worker@example.test",
      scopes: ["orders.read"],
    })
    await api("admin/products", {
      slug: "shared",
      name: tag,
      price: 12,
      stock: 1,
      collectionSlug: "summer",
      images: ["/demo.png"],
      description: tag,
      isFeatured: false,
      isNew: false,
      isBestseller: false,
    })
    const data = new FormData()
    const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: s.color } })
      .png()
      .toBuffer()
    data.append("file", new Blob([png], { type: "image/png" }), tag + ".png")
    const upload = new Response(data)
    const result = await call(host, "/api/admin/uploads", {
      headers: { ...auth.headers, "content-type": upload.headers.get("content-type") },
      body: Buffer.from(await upload.arrayBuffer()),
    })
    assert.equal(result.code, 200)
    assert.equal((await call(host, result.json().url)).code, 200)
    assert.equal((await call(other.host, result.json().url)).code, 404)
    for (const part of ["menus", "pages", "employees", "products", "uploads"]) {
      const r = await api("admin/" + part)
      assert.ok(r.text.includes(tag) && !r.text.includes("fixture-" + other.host), part)
    }
    await api(
      "auth/register",
      { name: tag, email: "registered@example.test", password: randomUUID() },
      "POST",
      {},
    )
    const checkout = {
      checkoutKey: randomUUID(),
      email: "guest@example.test",
      name: tag,
      phone: "12345",
      street: "Demo 1",
      city: "Test",
      zip: "1000AA",
      country: "NL",
      discountCode: "SAME",
      items: [line],
      expectedShippingCost: s.shipping,
    }
    const order = (await api("account/checkout", checkout, "POST", {})).json()
    assert.equal(order.total, s.price + s.shipping - (host === "alpha" ? 2 : 3))
    assert.equal((await s.db.query("SELECT stock FROM products WHERE id=$1", [id])).rows[0].stock, 9)
    await s.db.query("UPDATE orders SET order_number='SHARED' WHERE order_number=$1", [host])
    const orders = await api("admin/orders/export")
    assert.ok(orders.text.includes("SHARED") && orders.text.includes(order.orderNumber))
    assert.ok(!(await call(other.host, "/api/admin/orders/export", wrong)).text.includes(order.orderNumber))
    const lang = host === "alpha" ? "nl" : "en"
    await s.db.query("UPDATE company SET default_language=$1", [lang])
    assert.equal((await api("company")).json().settings.defaultLanguage, lang)
    assert.ok(
      (await s.db.query("SELECT FROM email_outbox WHERE to_email='registered@example.test'")).rowCount,
    )
  }
  console.log("OK · cart, registration, guest checkout, shared codes, orders, stock, CMS and staff")
}
