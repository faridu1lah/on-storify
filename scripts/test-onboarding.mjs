import assert from "node:assert/strict"
import { randomUUID, createHash } from "node:crypto"
import { messages } from "./test-commerce.mjs"

export async function testOnboarding({ id, slug, call, q, port, mail, issue, custom }) {
  await q("GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_invitations,platform_settings TO platform_dev_app")
  if (custom) {
    const change = (hostname) =>
      q("UPDATE tenant_domains SET hostname=$2 WHERE tenant_id=$1 AND type='subdomain'", [id, hostname])
    await change(slug + ".invalid")
    await issue(id, 403)
    assert.equal(
      (await q("SELECT FROM tenant_invitations WHERE tenant_id=$1 AND revoked_at IS NOT NULL", [id]))
        .rowCount,
      1,
    )
    await change(slug + ".localhost")
  }
  await issue(id)
  await issue(id)
  const rows = (await q("SELECT * FROM tenant_invitations WHERE tenant_id=$1 AND revoked_at IS NULL", [id]))
    .rows
  assert.equal(rows.length, 1)
  const row = rows[0]
  const findMail = async () =>
    (await messages("platform")).find((m) => m.Text.includes(slug + ".localhost:" + port + "/activate#"))
  const message = (await findMail()).Text
  assert.ok(
    message.includes("Nieuwe winkel") &&
      message.includes("http://" + slug + ".localhost:" + port + "/activate#"),
  )
  const token = message.split("/activate#")[1].slice(0, 43)
  assert.ok(createHash("sha256").update(token).digest("hex") === row.token_hash)
  const password = randomUUID()
  const activate = (host = slug) => call(host, "/api/auth/activate", { body: { password, token } })
  assert.equal((await call(slug, "/activate")).code, 200)
  assert.equal(
    (await call(slug, "/api/auth/register", { body: { email: row.email, password, name: "Stranger" } })).code,
    503,
  )
  assert.equal((await activate("alpha")).code, 400)
  await q(
    "UPDATE tenant_invitations SET created_at=now()-interval '2 days',expires_at=now()-interval '1 day' WHERE id=$1",
    [row.id],
  )
  assert.equal((await activate()).code, 400)
  await q("UPDATE tenant_invitations SET expires_at=now()+interval '1 day',revoked_at=now() WHERE id=$1", [
    row.id,
  ])
  assert.equal((await activate()).code, 400)
  await issue(id)
  await issue(id)
  const fresh = (await findMail()).Text.split("/activate#")[1].slice(0, 43)
  assert.notEqual(fresh, token)
  assert.equal((await activate()).code, 400)
  const activated = await call(slug, "/api/auth/activate", { body: { password, token: fresh } })
  assert.equal(activated.code, 200, "activation")
  assert.equal((await call(slug, "/api/auth/activate", { body: { password, token: fresh } })).code, 400)
  assert.equal((await activate()).code, 400)
  const auth = (r) => ({ cookie: r.headers["set-cookie"][0].split(";")[0] })
  let headers = auth(activated)
  const request = (path, body, method) => call(slug, path, { headers, body, method })
  let primary = slug
  const publish = () =>
    call(slug, "/api/admin/publish", {
      headers: { ...headers, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ origin: "http://" + primary + ".localhost:" + port }).toString(),
    })
  assert.equal((await publish()).code, 409)
  const setup = await request("/api/admin/setup")
  assert.equal(setup.code, 200, "wizard")
  const data = setup.json()
  const form = {
    name: "Atelier",
    description: "Een testwinkel",
    defaultLanguage: "nl",
    currency: "EUR",
    cartBehavior: "drawer",
    deliveryCountries: ["NL"],
    paymentMethods: ["cod"],
    logoImageId: null,
    logoUrl: null,
    faviconImageId: null,
    faviconUrl: null,
    primaryColor: "#114455",
    accentColor: "#009999",
    backgroundColor: "#ffffff",
    contactEmail: row.email,
    orderNotificationEmail: row.email,
    homePageId: data.homePages[0].id,
    headerMenuItems: data.headerMenuItems,
    footerSections: [
      { id: "section", label: "Links", href: "", links: [{ label: "Shop", id: "shop", href: "/shop" }] },
    ],
  }
  const draft = { form, step: 2, rates: { NL: { cost: "4", max: "" } } }
  assert.equal((await request("/api/admin/setup/draft", draft)).code, 200, "save draft")
  await request("/api/auth/logout", {})
  const login = await call(slug, "/api/auth/login", { body: { email: row.email, password } })
  assert.equal(login.code, 200, "resume login")
  headers = auth(login)
  assert.deepEqual((await request("/api/admin/setup")).json().draft, draft)
  const resumed = await request("/admin/setup")
  assert.ok(resumed.code === 200 && resumed.text.includes("Atelier") && !resumed.text.includes("data-dgst="))
  const complete = await request(
    "/api/admin/setup",
    {
      ...form,
      publicUrl: "http://" + slug + ".localhost:" + port,
      shippingRates: [{ country: "NL", cost: 4, maxTotal: null }],
    },
    "PATCH",
  )
  assert.equal(complete.code, 200, "complete wizard")
  assert.equal((await call(slug, "/?preview=1")).code, 503)
  assert.equal((await request("/?preview=1")).code, 200)
  assert.ok((await request("/admin/publish")).text.includes("Webshop publiceren"))
  const wrongOrigin = await call(slug, "/api/admin/publish", {
    headers: { ...headers, "content-type": "application/x-www-form-urlencoded" },
    body: "origin=https%3A%2F%2Fother.example",
  })
  assert.equal(wrongOrigin.code, 409)
  if (custom) {
    const domain = async (operation, fields = {}) => {
      const response = await call(slug, "/api/admin/domains", {
        headers: { ...headers, "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ operation, ...fields }).toString(),
      })
      assert.equal(response.code, 303, operation)
    }
    const hostname = "atelier.demo.localhost"
    await domain("add", { hostname })
    const [{ id: domainId, verification_data }] = (
      await q("SELECT id,verification_data FROM tenant_domains WHERE hostname=$1", [hostname])
    ).rows
    for (const action of ["txt", "dns", "ssl", "primary"])
      await domain(action, { domainId, value: verification_data.token })
    assert.equal((await publish()).code, 409)
    primary = "atelier.demo"
  }
  const published = await publish()
  assert.equal(published.code, 303, "publish")
  assert.equal(published.headers.location, "http://" + primary + ".localhost:" + port + "/")
  assert.equal((await call(primary, "/")).code, 200)
  assert.equal((await call(slug, "/api/company")).json().settings.name, "Atelier")
  assert.equal((await q("SELECT FROM platform_settings WHERE key=$1", ["setup:" + id])).rowCount, 0)
  console.log(
    "OK · uitnodiging, verloop, intrekking, tenantbinding, eenmaligheid, hervatten, preview en publicatie",
  )
}
