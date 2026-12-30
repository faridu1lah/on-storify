import assert from "node:assert/strict"
import { randomBytes, randomUUID, createHash } from "node:crypto"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { request } from "node:http"
import { createServer } from "node:net"
import { readFileSync } from "node:fs"
import { setTimeout as sleep } from "node:timers/promises"
import bcrypt from "bcryptjs"
import { localConfig, connect, encrypt } from "./platform-local.mjs"

const { url } = localConfig()
const admin = await connect(url("postgres","postgres"))
const suffix = randomBytes(8).toString("hex")
const dbs = []
const connections = []
const key = randomBytes(32).toString("hex")
const password = randomBytes(16).toString("hex")
const email = "shared@example.test"
const sql = path => readFileSync(path,"utf8")
const portProbe = createServer().listen(0,"127.0.0.1")
await once(portProbe,"listening")
const port = portProbe.address().port
portProbe.close()
let app

async function temporary(label,role) {
  const name = "isolation_"+label+"_"+suffix
  await admin.query("CREATE DATABASE "+name)
  dbs.push(name)
  await admin.query("REVOKE ALL ON DATABASE "+name+" FROM PUBLIC")
  await admin.query("GRANT CONNECT ON DATABASE "+name+" TO "+role)
  const db = await connect(url(name,"postgres"))
  connections.push(db)
  return {name,db,connection:url(name,role)}
}

async function call(host,path,options={}) {
  const authority = host+".localhost:"+port
  return new Promise((resolve,reject)=>{
    const req = request({hostname:"127.0.0.1",port,path,method:options.body?"POST":"GET",
      headers:{host:authority,origin:"http://"+authority,"content-type":"application/json",...options.headers}},
      res=>{
        let text=""
        res.setEncoding("utf8")
        res.on("data",chunk=>{ text+=chunk })
        res.on("end",()=>resolve({code:res.statusCode,text,headers:res.headers,json:()=>JSON.parse(text)}))
      })
    req.setTimeout(15000,()=>req.destroy(Error("Timeout")))
    req.on("error",reject)
    req.end(typeof options.body==="string" ? options.body : options.body ? JSON.stringify(options.body):undefined)
  })
}

async function checkShop(shop) {
  const {host,price,color,shipping} = shop
  const [company,products,quote] = await Promise.all([
    call(host,"/api/company",{headers:{"x-tenant-id":"invalid","x-forwarded-host":"unknown.localhost","x-shop-access":"callback"}}),
    call(host,"/api/products?q=shirt"),
    call(host,"/api/account/shipping-quote",{body:{country:"NL",subtotal:45}}),
  ])
  for (const response of [company,products,quote]) {
    assert.equal(response.code,200,host+" "+response.text.slice(0,100))
    assert.match(response.headers["cache-control"]??"",/no-store/)
  }
  assert.equal(company.json().settings.primaryColor,color)
  assert.equal(products.json().products[0].price,price)
  assert.equal(quote.json().shipping.cost,shipping)
}

try {
  const platform = await temporary("platform","platform_dev_reader")
  for (const migration of ["0001_platform","0002_suspended_callbacks","0003_superadmin"])
    await platform.db.query(sql("database/platform/migrations/"+migration+"/migration.sql"))
  await platform.db.query("GRANT SELECT ON storefront_routes TO platform_dev_reader")
  const shops = []
  const user = randomUUID()
  const token = randomBytes(32).toString("hex")
  for (const [host,price,color,shipping] of [["alpha",12,"#224466",3],["beta",28,"#775533",8]]) {
    const role = host==="alpha" ? "tenant_a_dev_app":"tenant_b_dev_app"
    const {db,name,connection} = await temporary(host,role)
    await db.query(sql("apps/storefront/db/schema.sql"))
    await db.query("GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO "+role)
    await db.query("INSERT INTO company(name,description,primary_color,public_url) VALUES ($1,'Demo',$2,$3)",[host,color,"http://"+host+".localhost:"+port])
    await db.query("INSERT INTO uploaded_images(id,content_type,data) VALUES ($1,'image/png',$2)",[user,Buffer.from(host)])
    await db.query("INSERT INTO products(slug,name,price,collection_slug,images,stock,description,details) VALUES('shirt','Shirt',$1,'summer','{}',10,'Local','[]')",[price])
    await db.query("INSERT INTO shipping_rules(name,country_code,cost) VALUES('Post','NL',$1)",[shipping])
    await db.query("INSERT INTO users(id,name,email,password_hash,email_verified) VALUES ($1,$2,$3,$4,true)",[user,host,email,await bcrypt.hash(password,5)])
    const id = (await platform.db.query("INSERT INTO tenants(name,slug,owner_email) VALUES ($1,$1,$2) RETURNING id",[host,email])).rows[0].id
    const status = next=>platform.db.query("UPDATE tenants SET status=$1 WHERE id=$2",[next,id])
    await status("provisioning")
    await platform.db.query("INSERT INTO tenant_domains(tenant_id,hostname,type,status,is_primary,verified_at) VALUES($1,$2,'subdomain','active',true,now())",[id,host+".localhost"])
    await platform.db.query("INSERT INTO tenant_databases(tenant_id,provider,project_id,branch_id,database_name,database_role,encrypted_connection_url,schema_version,status) VALUES($1,'docker','test','local',$2,$3,$4,'0009','active')",[id,name,role,encrypt(connection,key,id,"v1")])
    await status("setup")
    shops.push({db,host,id,price,color,shipping,status})
  }
  app = spawn(process.execPath,["../../node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p",String(port)],{
    cwd:"apps/storefront",stdio:"inherit",env:{PATH:process.env.PATH,HOME:process.env.HOME,NEXT_TELEMETRY_DISABLED:"1",
      STOREFRONT_JWT_SECRET:randomBytes(32).toString("hex"),TENANT_CREDENTIALS_KEY:key,PLATFORM_DATABASE_READ_URL:platform.connection}
  })
  for(let i=0;i<60;i++) {
    if (app.exitCode!==null) throw Error("Next start failed")
    try { await call("unknown","/"); break } catch { await sleep(250) }
  }
  const [a,b] = shops
  assert.equal((await call("alpha","/")).code,503)
  assert.equal((await call("alpha","/login")).code,200)
  assert.equal((await call("alpha","/api/account/checkout",{body:{}})).code,503)
  for(const shop of shops) await shop.status("active")
  for(const path of ["/","/robots.txt","/sitemap.xml","/api/company","/api/uploads/"+user,"/admin","/api/account/checkout"]) {
    assert.equal((await call("unknown",path,{headers:{"x-forwarded-host":"alpha.localhost","x-shop-access":"setup"}})).code,404,path)
  }
  for (const shop of shops) {
    const upload=await call(shop.host,"/api/uploads/"+user+"?v=1")
    assert.equal(upload.text,shop.host)
    assert.match(upload.headers["cache-control"],/no-store/)
    for (const path of ["/robots.txt","/sitemap.xml","/"]) {
      const response=await call(shop.host,path)
      assert.equal(response.code,200,path)
      assert.ok(response.text.includes(shop.host+".localhost"),path)
      assert.ok(!response.text.includes((shop===a?"beta":"alpha")+".localhost"),path)
    }
  }
  await Promise.all([...shops,...shops].map(checkShop))
  await a.db.query("UPDATE products SET price=19; UPDATE company SET primary_color='#115599'; UPDATE shipping_rules SET cost=5")
  Object.assign(a,{price:19,color:"#115599",shipping:5})
  await Promise.all(shops.map(checkShop))
  console.log("OK · host validation, warm storefront reads, pricing, branding and shipping")
  const body={email,password}
  assert.equal((await call("alpha","/api/auth/login",{body,headers:{origin:"http://beta.localhost:"+port}})).code,403)
  const login=async host=>{
    const response=await call(host,"/api/auth/login",{body})
    assert.equal(response.code,200)
    const cookie=response.headers["set-cookie"][0]
    assert.match(cookie,/HttpOnly/i)
    assert.doesNotMatch(cookie,/Domain=/i)
    return {headers:{cookie:cookie.split(";")[0]}}
  }
  const first=await login("alpha"), second=await login("alpha"), other=await login("beta")
  const me=async (host,auth)=>(await call(host,"/api/auth/me",auth)).json().user
  assert.equal((await me("alpha",first)).name,"alpha")
  assert.equal((await me("beta",other)).name,"beta")
  assert.equal(await me("beta",first),null)
  assert.equal((await call("beta","/api/account/profile",first)).code,401)
  assert.equal((await call("alpha","/api/account/profile",first)).code,200)
  assert.equal((await call("alpha","/api/admin/company",first)).code,403)
  assert.equal((await call("alpha","/api/auth/logout",{...first,body:{}})).code,200)
  assert.equal(await me("alpha",first),null)
  assert.ok(await me("alpha",second))
  await a.db.query("UPDATE users SET session_version=session_version+1")
  assert.equal(await me("alpha",second),null)
  const digest="sha256:"+createHash("sha256").update(a.id+":"+token).digest("hex")
  for (const shop of shops) await shop.db.query("UPDATE users SET email_verify_token=$1,email_verify_expires=now()+interval '1 hour'",[digest])
  for(const [host,expected] of [["beta",400],["alpha",200],["alpha",400]])
    assert.equal((await call(host,"/api/auth/verify-email",{body:{token}})).code,expected)
  const reset = randomBytes(32).toString("hex")
  const resetHash = "sha256:"+createHash("sha256").update(a.id+":"+reset).digest("hex")
  for(const shop of shops) await shop.db.query("UPDATE users SET reset_token=$1,reset_expires=now()+interval '1 hour'",[resetHash])
  for(const [host,expected] of [["beta",400],["alpha",200],["alpha",400]])
    assert.equal((await call(host,"/api/auth/reset-password",{body:{token:reset,password}})).code,expected)
  const sessionId=(await b.db.query("SELECT id FROM shop_sessions")).rows[0].id
  await b.db.query("UPDATE shop_sessions SET expires_at=now()-interval '1 minute' WHERE id=$1",[sessionId])
  assert.equal(await me("beta",other),null)
  console.log("OK · identical user IDs, cookies, role, origin, expiry, revocation, verification and reset")
  await a.status("suspended")
  assert.equal((await call("alpha","/api/account/checkout",{body:{}})).code,503)
  assert.equal((await call("alpha","/api/company",{headers:{"x-shop-access":"callback"}})).code,503)
  assert.equal((await call("alpha","/api/mollie/webhook",{body:"id=local_nonexistent",headers:{"content-type":"application/x-www-form-urlencoded",origin:""}})).code,200)
  await checkShop(b)
  await a.status("archived")
  assert.equal((await call("alpha","/")).code,404)
  console.log("OK · setup, suspension, callback and archive")
} finally {
  if(app && app.exitCode===null){app.kill("SIGTERM"); await once(app,"exit")}
  for(const c of connections) await c.end()
  for(const name of dbs) await admin.query("DROP DATABASE "+name+" WITH (FORCE)")
  await admin.end()
}
