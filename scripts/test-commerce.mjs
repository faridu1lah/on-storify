import { comparePayments } from "./check-payments.mjs"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"

const started = Date.now() - 2000
export async function messages(host) {
  const read = async (path) => (await fetch("http://127.0.0.1:18025/api/v1/" + path)).json()
  const list = await read("messages?limit=150")
  return Promise.all(
    list.messages
      .filter((m) => m.From.Address === host + "@example.test" && Date.parse(m.Created) >= started)
      .map((m) => read("message/" + m.ID)),
  )
}

export async function commerce(call, shops, sim, port) {
  let finish
  for (const [s, auth] of shops) {
    const { db, host } = s
    const one = async (sql, args) => (await db.query(sql, args)).rows[0]
    const api = async (path, body, session = auth, method = body ? "POST" : "GET") => {
      const r = await call(host, "/api/" + path, { ...session, body, method })
      assert.ok([200, 201].includes(r.code), path + " " + r.code + " " + r.text.slice(0, 100))
      return r.json()
    }
    await db.query(
      "UPDATE company SET payment_methods=ARRAY['cod','mollie'],contact_email='desk@example.test'",
    )
    await db.query(
      "UPDATE company SET logo_image_id=(SELECT id FROM uploaded_images WHERE length(data)>20 LIMIT 1)",
    )
    const discount = await one("UPDATE discounts SET show_in_popup=true WHERE code='SAME' RETURNING id")
    await api("newsletter", { email: "shared@example.test", discountId: discount.id }, {})
    await api(
      "contact",
      { name: "Demo", email: "shared@example.test", subject: "Delivery", message: "Question about delivery" },
      {},
    )
    await api("auth/request-password-reset", { email: "shared@example.test" }, {})
    await api("auth/request-password-reset", { email: "worker@example.test" }, {})
    const address = {
      label: "Home",
      name: "Buyer",
      phone: "12345",
      street: "Demo 1",
      city: "Test",
      zip: "1000AA",
      country: "NL",
    }
    await api("account/addresses", address)
    const addressId = (await api("account/addresses")).addresses[0].id
    const line = { productId: (await one("SELECT id FROM products WHERE slug='shirt'")).id, quantity: 1 }
    const stock = async () => (await one("SELECT stock FROM products WHERE slug='shirt'")).stock
    const order = (number) => one("SELECT * FROM orders WHERE order_number=$1", [number])
    const checkout = async (guest = false, paymentMethod = "mollie") => {
      if (!guest) await api("account/cart", line, auth, "PUT")
      const before = await stock()
      await db.query("UPDATE orders SET created_at=now()-interval '1 day'")
      const result = await api(
        "account/checkout",
        {
          ...(guest ? { ...address, email: "visitor@example.test" } : { addressId }),
          paymentMethod,
          checkoutKey: randomUUID(),
          expectedShippingCost: s.shipping,
          discountCode: "SAME",
          items: [line],
        },
        guest ? {} : auth,
      )
      const row = await order(result.orderNumber)
      assert.equal(Number(row.total), s.price + s.shipping - (host === "alpha" ? 2 : 3))
      assert.equal(await stock(), before - 1)
      if (paymentMethod === "cod") return row
      assert.equal(row.payment_status, "pending")
      assert.equal(row.order_confirmation_sent_at, null)
      assert.equal(result.redirectUrl, sim.payments.get(row.payment_provider_id).payment.links.checkout.href)
      assert.equal((await fetch(result.redirectUrl)).status, 200)
      return row
    }
    const callback = async (id, target = "hooks", tenant = s.id) =>
      (
        await call(target, "/api/mollie/webhook" + (target === "hooks" ? "?tenant=" + tenant : ""), {
          headers: { "content-type": "application/x-www-form-urlencoded", origin: "" },
          body: "id=" + id,
        })
      ).code
    const pay = async (row, status) => {
      const url = sim.payments.get(row.payment_provider_id).payment.links.checkout.href
      const r = await fetch(url, {
        method: "POST",
        body: new URLSearchParams({ status }),
        headers: { origin: new URL(url).origin },
        redirect: "manual",
      })
      assert.equal(r.status, 303, status)
      const back = new URL(r.headers.get("location"))
      assert.equal(
        back.pathname,
        ["paid", "open"].includes(status) ? "/checkout/confirmation" : "/checkout/cancelled",
      )
      assert.equal(back.searchParams.get("order"), row.order_number)
      assert.equal((await call(host, back.pathname + back.search, auth)).code, 200)
      return order(row.order_number)
    }
    await checkout(false, "cod")
    const guest = await checkout(true)
    const id = guest.payment_provider_id
    await pay(guest, "open")
    const payment = sim.payments.get(id).payment
    for (const key of ["value", "currency"]) {
      const old = payment.amount[key]
      payment.amount[key] = "INVALID"
      assert.equal(await callback(id), 503)
      assert.equal((await comparePayments(db, s.id)).length, 1)
      payment.amount[key] = old
    }
    assert.equal(await callback(id, "hooks", shops.find(([t]) => t !== s)[0].id), 200)
    assert.equal((await order(guest.order_number)).payment_status, "pending")
    const paid = await pay(guest, "paid")
    assert.equal(paid.payment_status, "paid")
    assert.ok(paid.order_confirmation_sent_at)
    assert.equal(await callback(id), 200)
    assert.equal((await order(guest.order_number)).confirmation_attempts, 1)
    assert.equal((await call(host, "/admin/orders/" + paid.id + "/invoice", auth)).code, 200)
    await api(
      "admin/orders",
      { orderId: paid.id, status: "shipped", trackingNumber: "https://tracking.example.test/demo" },
      auth,
      "PATCH",
    )
    for (const status of ["failed", "expired", "canceled"]) {
      const before = await stock()
      const row = await checkout()
      const failed = await pay(row, status)
      assert.equal(failed.payment_status, status)
      assert.equal(failed.status, "cancelled")
      assert.equal(failed.order_confirmation_sent_at, null)
      assert.equal(await stock(), before)
      if (status === "failed") {
        await api("account/orders/pay", { orderNumber: row.order_number })
        const fresh = await order(row.order_number)
        assert.notEqual(fresh.payment_provider_id, row.payment_provider_id)
        assert.equal(await callback(row.payment_provider_id), 200)
        assert.equal((await order(row.order_number)).payment_status, "pending")
        assert.equal((await pay(fresh, "paid")).payment_status, "paid")
        assert.equal(await stock(), before - 1)
      }
    }
    if (host === "alpha") {
      const row = await checkout()
      finish = async () => {
        await s.status("suspended")
        sim.payments.get(row.payment_provider_id).payment.status = "paid"
        assert.equal(await callback(row.payment_provider_id, host), 200)
        assert.equal(await callback(row.payment_provider_id), 200)
        assert.equal((await order(row.order_number)).payment_status, "paid")
        await s.status("active")
      }
    }
    assert.deepEqual(await comparePayments(db, s.id), [])
    const mail = await messages(host)
    const recipient = (m, email) => m.To[0].Address === email + "@example.test"
    const contains = (who, path) =>
      mail.find(
        (m) =>
          recipient(m, who) &&
          m.Text.includes("http://" + host + ".localhost:" + port + "/" + path + "?token="),
      )
    assert.ok(contains("registered", "verify-email"), "verification")
    assert.ok(contains("shared", "reset-password"), "reset")
    assert.ok(contains("visitor", "reset-password"), "activation")
    for (const [who, path] of [
      ["registered", "verify-email"],
      ["visitor", "reset-password"],
      ["worker", "reset-password"],
    ]) {
      const token = contains(who, path).Text.split("?token=")[1].split(/\s/)[0]
      const body={ token, password: randomUUID() }
      await api("auth/" + path, body, {})
      assert.equal((await call(host,"/api/auth/"+path,{body})).code,400)
    }
    const confirmed = mail.filter(
      (m) =>
        recipient(m, "visitor") &&
        m.Subject.includes(paid.order_number) &&
        m.Subject.startsWith(host === "alpha" ? "Bestelling bevestigd" : "Order confirmed"),
    )
    assert.equal(confirmed.length, 1)
    assert.equal(confirmed[0].From.Name, host)
    assert.ok(confirmed[0].HTML.includes("cid:shop-logo@storefront"))
    assert.equal(confirmed[0].Inline[0].FileName, host + "-logo.png")
    assert.ok(mail.some((m) => recipient(m, "desk") && m.ReplyTo[0]?.Address === "shared@example.test"))
    assert.ok(mail.some((m) => recipient(m, "shared") && m.Text.includes("SAME")))
    assert.ok(mail.some((m) => recipient(m, "visitor") && m.HTML.includes("tracking.example.test/demo")))
    console.log("OK · checkout, payment states, retry, invoice, stock", host)
  }
  return finish
}
