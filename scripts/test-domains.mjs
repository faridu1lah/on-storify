import assert from "node:assert/strict"
import { vercel } from "../apps/platform/lib/domain-provider.mjs"

export async function testDomains({ sim, platform, call, login, a, b, port, internal }) {
  const q = (sql, args) => platform.db.query(sql, args)
  await q("GRANT DELETE ON tenant_domains TO platform_dev_app")
  for (const s of [a, b])
    await s.db.query(
      "UPDATE users SET role='admin',email_verified=true; INSERT INTO shop_setup(id,completed_at) VALUES(1,now())",
    )
  const owner = await login("alpha"),
    other = await login("beta")
  for (const [shop,session] of [[a,owner],[b,other]]) {
    const {rows}=await shop.db.query(`INSERT INTO orders(order_number,user_id,status,total,payment_method,shipping_address)
      SELECT $1,id,'processing',12,'cod','private' FROM users LIMIT 1 RETURNING id`,[shop.host])
    const result=await call(shop.host,"/api/admin/orders/export",session)
    assert.equal(result.code,200)
    assert.match(result.headers["cache-control"],/no-store/)
    assert.deepEqual(result.json().map(row=>row.order_number),[shop.host])
    assert.ok(!result.text.includes("private"))
    const invoice="/admin/orders/"+rows[0].id+"/invoice"
    assert.equal((await call(shop.host,invoice,session)).code,200)
    assert.equal((await call(shop===a?"beta":"alpha",invoice,shop===a?other:owner)).code,404)
  }
  const {accept}=await import("./acceptance.mjs")
  await accept(call,[[a,owner],[b,other]])
  const {commerce}=await import("./test-commerce.mjs")
  const finish=await commerce(call,[[a,owner],[b,other]],sim,port)
  const post = async (operation, fields = {}, second = false) =>
    (
      await call(second ? "beta" : "alpha", "/api/admin/domains", {
        headers: { ...(second ? other : owner).headers, "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ operation, ...fields }).toString(),
      })
    ).code
  const host = "shop.demo.localhost"
  const row = async () => (await q("SELECT * FROM tenant_domains WHERE hostname=$1", [host])).rows[0]
  assert.equal((await internal({ operation: "poll" }, false)).status, 403)
  assert.equal((await internal({ operation: "poll" })).status, 200)
  assert.equal(
    (await internal({ operation: "list", id: a.id, owner: "fake@example.test", user: a.id })).status,
    403,
  )
  assert.equal((await call("admin", "/")).code, 404)
  assert.equal((await call("hooks", "/")).code, 404)
  assert.equal((await call("alpha", "/admin/settings/domains", owner)).code, 200)
  await q("UPDATE tenants SET owner_email='other@example.test' WHERE id=$1", [a.id])
  assert.equal(await post("add", { hostname: host }), 403)
  await q("UPDATE tenants SET owner_email='shared@example.test' WHERE id=$1", [a.id])
  assert.equal(await post("add", { hostname: "admin.localhost" }), 403)
  assert.equal(await post("add", { hostname: "SHOP.DEMO.LOCALHOST." }), 303)
  assert.equal(await post("add", { hostname: "www." + host }), 303)
  assert.equal(await post("add", { hostname: host }, true), 403)
  assert.equal((await internal({ operation: "poll" })).status, 200)
  const {
    id: domainId,
    verification_data: { token, checked },
  } = await row()
  assert.ok(checked)
  assert.equal(await post("primary", { domainId }), 403)
  assert.equal(await post("remove", { domainId }, true), 403)
  assert.equal(await post("txt", { domainId, value: "wrong" }), 303)
  assert.equal((await row()).status, "verification_required")
  assert.equal((await call("alpha", "/")).code, 200)
  for (const [operation, status] of [
    ["txt", "dns_required"],
    ["dns", "ssl_pending"],
    ["ssl", "active"],
  ]) {
    assert.equal(await post(operation, { domainId, value: token }), 303)
    assert.equal((await row()).status, status)
  }
  assert.equal(await post("primary", { domainId }), 303)
  await finish()
  const alias = await call("alpha", "/shop/shirt?ref=a%20b&x=1")
  assert.equal(alias.code, 307)
  const redirected = new URL(alias.headers.location)
  assert.equal(redirected.origin + redirected.pathname, "http://" + host + ":" + port + "/shop/shirt")
  assert.deepEqual(
    [...redirected.searchParams],
    [
      ["ref", "a b"],
      ["x", "1"],
    ],
  )
  const home = await call("shop.demo", "/")
  assert.equal(home.code, 200)
  assert.ok(home.text.includes(host))
  assert.ok(
    (await call("shop.demo", "/shop/shirt")).text.includes("http://" + host + ":" + port + "/shop/shirt"),
  )
  assert.ok((await call("shop.demo", "/sitemap.xml")).text.includes(host))
  assert.ok((await call("alpha", "/api/company")).text.includes(host))
  assert.notEqual((await call("alpha", "/.well-known/acme-challenge/demo")).code, 307)
  const callback = () =>
    call("hooks", "/api/mollie/webhook?tenant=" + a.id, {
      body: "id=local_nonexistent",
      headers: { "content-type": "application/x-www-form-urlencoded", origin: "" },
    })
  assert.equal((await callback()).code, 200)
  assert.equal(await post("remove", { domainId }), 303)
  assert.equal((await row()).status, "disabled")
  assert.equal((await call("shop.demo", "/")).code, 404)
  assert.equal((await callback()).code, 200)
  assert.ok((await call("alpha", "/sitemap.xml")).text.includes("alpha.localhost"))
  assert.equal(await post("add", { hostname: host }, true), 303)
  const again = await row()
  assert.notEqual(again.verification_data.token, token)
  assert.equal(await post("txt", { domainId: again.id, value: token }, true), 303)
  assert.equal((await row()).status, "verification_required")
  console.log("OK · eigenaar, isolatie, domeinwissel, callback en nieuwe verificatie")
}

export async function mockVercel() {
  let entry = null,
    removed = false,
    proof = false,
    verified = false,
    dns = false,
    https = false
  const host = "shop.example.test"
  const service = vercel(
    { VERCEL_TEAM_ID: "team", VERCEL_TOKEN: "local", VERCEL_STOREFRONT_PROJECT_ID: "prj_test" },
    async (url, opt) => {
      assert.equal(url.hostname, "api.vercel.com")
      if (opt.method === "DELETE") {
        removed = true
        entry = null
        return new Response(null, { status: 204 })
      }
      if (url.pathname.endsWith("/config"))
        return Response.json({
          misconfigured: !dns,
          recommendedIPv4: [{ rank: 1, value: ["192.0.2.1"] }],
          recommendedCNAME: [{ rank: 1, value: "target.example.test" }],
        })
      if (url.pathname.endsWith("/verify")) return Response.json({ ...entry, verified })
      if (opt.method === "POST")
        entry = {
          name: host,
          apexName: "example.test",
          projectId: "prj_test",
          verified: false,
          verification: [{ type: "TXT", domain: "_vercel.example.test", value: "test-proof" }],
        }
      return Response.json(entry, { status: entry ? 200 : 404 })
    },
    async () => proof,
    async () => https,
  )
  const data = {}
  assert.equal(await service.check(host, data), "verification_required")
  proof = true
  assert.equal(await service.check(host, data), "verification_required")
  assert.equal(data.verification[0].value, "test-proof")
  verified = true
  assert.equal(await service.check(host, data), "dns_required")
  assert.equal(data.records[0].value, "target.example.test")
  dns = true
  assert.equal(await service.check(host, data), "ssl_pending")
  https = true
  assert.equal(await service.check(host, data), "active")
  await service.remove(host, data)
  assert.ok(removed)
  console.log("OK · Vercel-simulatie, TXT, DNS, HTTPS en ontkoppeling")
}
