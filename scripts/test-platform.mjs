import assert from "node:assert/strict"
import { createDecipheriv } from "node:crypto"
import { readFileSync } from "node:fs"
import { parseEnv } from "node:util"
import { connect, localConfig } from "./platform-local.mjs"

const { url } = localConfig()
const db = "platform_dev"
const admin = await connect(url(db))
const reader = await connect(url(db,"platform_dev_reader"))
const keys = parseEnv(readFileSync("apps/storefront/.env.local","utf8"))
async function denied(query,code) {
  await admin.query("SAVEPOINT negative_test")
  await assert.rejects(admin.query(query), {code})
  await admin.query("ROLLBACK TO negative_test")
}
try {
  const {rows} = await reader.query("SELECT * FROM storefront_routes WHERE hostname IN ('nangarwear.localhost','testshop.localhost') ORDER BY hostname")
  assert.equal(rows.length,2)
  assert.notEqual(rows[0].tenant_id,rows[1].tenant_id)
  for (const q of ["SELECT * FROM tenants", "SELECT * FROM tenant_databases", "UPDATE tenant_domains SET is_primary=false WHERE false"]) {
    await assert.rejects(reader.query(q),{code:"42501"})
  }
  const shopData=[]
  for (const [i,row] of rows.entries()) {
    const target = ["tenant_a_dev","tenant_b_dev"][i]
    const [version,ciphertext] = row.encrypted_connection_url.split(":")
    const key = keys[version === "v1" ? "TENANT_CREDENTIALS_KEY" : "TENANT_CREDENTIALS_KEY_"+version.toUpperCase()]
    const b = Buffer.from(ciphertext,"base64")
    const d = createDecipheriv("aes-256-gcm",Buffer.from(key,"hex"),b.subarray(0,12))
    d.setAAD(Buffer.from(row.tenant_id))
    d.setAuthTag(b.subarray(-16))
    const result = Buffer.concat([d.update(b.subarray(12,-16)),d.final()]).toString()
    assert.ok(result===url(target),"Verkeerde lokale doelverbinding")
    const shop = await connect(url(target))
    try {
      const data = await shop.query(`SELECT name,
        ARRAY(SELECT slug FROM products) AS products,
        ARRAY(SELECT email FROM users) AS emails,
        ARRAY(SELECT order_number FROM orders) AS orders FROM company`)
      shopData.push(data.rows[0])
      const rights = await shop.query("SELECT has_database_privilege(current_user,$1,'CONNECT') AS other,has_database_privilege(current_user,'platform_dev','CONNECT') AS platform", [i ? "tenant_a_dev" : "tenant_b_dev"])
      assert.deepEqual(rights.rows[0],{other:false,platform:false})
    } finally { await shop.end() }
  }
  assert.notEqual(shopData[0].name,shopData[1].name)
  for (const field of ["products","emails","orders"]) assert.ok(shopData[0][field].some(value=>shopData[1][field].includes(value)),field)
  console.log("OK · twee shops, verschillende namen, overlappende data, gescheiden toegangsrechten")
  await admin.query("BEGIN")
  await denied("SELECT * FROM _prisma_migrations","42501")
  await denied("CREATE TABLE forbidden_ddl (id int)","42501")
  await denied("INSERT INTO tenants(name,slug,owner_email) VALUES('Duplicate','testshop','example@example.test')","23505")
  const id = (await admin.query("INSERT INTO tenants(name,slug,owner_email) VALUES('Test','phase-two-check','example@example.test') RETURNING id")).rows[0].id
  const domain = host => `INSERT INTO tenant_domains(tenant_id,hostname,type,is_primary,status,verified_at) VALUES ('${id}','${host}','custom',true,'active',now())`
  await denied(domain(" TESTSHOP.LOCALHOST. "),"23505")
  await denied(domain("bad host.localhost"),"23514")
  await admin.query(domain("primary.localhost"))
  await denied(domain("alias.localhost"),"23505")
  await admin.query("INSERT INTO tenant_domains(tenant_id,hostname,type) VALUES ($1,'alias.localhost','custom')",[id])
  await admin.query("INSERT INTO tenant_databases(tenant_id,provider,project_id,branch_id,database_name,database_role,encrypted_connection_url,schema_version,status) VALUES ($1,'docker','demo','local','previous','demo','unused','0','disabled')",[rows[0].tenant_id])
  await denied(`INSERT INTO tenant_databases(tenant_id,provider,project_id,branch_id,database_name,database_role,encrypted_connection_url,schema_version,status)
    VALUES ('${rows[0].tenant_id}','docker','demo','local','duplicate','demo','unused','0','active')`,"23505")
  const change = status => "UPDATE tenants SET status='"+status+"' WHERE id='"+id+"' RETURNING *"
  await denied(change("active"),"23514")
  for (const status of ["provisioning","failed","provisioning","setup","active","suspended","active","archived"]) {
    const t = (await admin.query(change(status))).rows[0]
    assert.equal(t.status,status)
    assert.equal(Boolean(t.suspended_at),status==="suspended")
    assert.equal(Boolean(t.archived_at),status==="archived")
  }
  await denied(change("active"),"23514")
  console.log("OK · constraints, levenscyclus, beheerrechten en archivering")
} finally {
  await admin.query("ROLLBACK")
  await admin.end()
  await reader.end()
}
