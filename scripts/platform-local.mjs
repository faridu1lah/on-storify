import { createCipheriv, createHash, randomBytes } from "node:crypto"
import { execFileSync } from "node:child_process"
import { appendFileSync, existsSync, readFileSync } from "node:fs"
import { parseEnv } from "node:util"
import pg from "pg"

export function localConfig() {
  const { LOCAL_PG_PASSWORD: password } = parseEnv(readFileSync(".env.docker.local","utf8"))
  const host = "127.0.0.1"
  const port = Number((existsSync('.env.local') && parseEnv(readFileSync('.env.local','utf8')).LOCAL_PG_PORT) || 55432)
  const endpoint = execFileSync("docker", ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"], {encoding:"utf8"}).trim()
  if (!endpoint.startsWith("unix://")) throw Error("Lokale Docker-context vereist")
  const mapped = execFileSync("docker", ["port","on-storify-dev-db-1","5432/tcp"], { encoding: "utf8" }).trim()
  if (mapped !== host+":"+port || process.env.DOCKER_HOST) throw Error("Onverwachte Docker-poort of host")
  const url = (db, role = db+"_app") => {
    const key = role === "postgres" ? password : createHash("sha256").update(password+role).digest("hex")
    return "postgresql://"+role+":"+key+"@"+host+":"+port+"/"+db
  }
  return { url }
}
export async function connect(url) {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5000 })
  await client.connect()
  return client
}
export function prisma(args, target, url) {
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", ...args, "--config", "database/"+target+"/prisma.config.ts"], {
    stdio: "inherit", env: { HOME: process.env.HOME, PATH: process.env.PATH, CHECKPOINT_DISABLE: "1",
      [target.toUpperCase()+"_DIRECT_URL"]: url }
  })
}
function addSetting(file,key,value) {
  const old = parseEnv(readFileSync(file,"utf8"))[key]
  if (old) return old
  appendFileSync(file, "\n"+key+"="+value+"\n")
  return value
}
export function encrypt(url,key,tenant,version) {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(key,"hex"), iv)
  cipher.setAAD(Buffer.from(tenant))
  const bytes = Buffer.concat([iv,cipher.update(url,"utf8"),cipher.final(),cipher.getAuthTag()])
  return version+":"+bytes.toString("base64")
}
export async function setupPlatform(sql, registerShops) {
  const {url} = localConfig()
  const db = "platform_dev"
  const reader = "platform_dev_reader"
  const migrator = "platform_dev_migrator"
  for (const role of [reader,migrator]) {
    const password = new URL(url(db,role)).password
    if (!sql("postgres", "SELECT 1 FROM pg_roles WHERE rolname='"+role+"';"))
      sql("postgres","CREATE ROLE "+role+" LOGIN PASSWORD '"+password+"';")
    sql("postgres","GRANT CONNECT ON DATABASE platform_dev TO "+role+";")
  }
  sql(db,"GRANT USAGE, CREATE ON SCHEMA public TO platform_dev_migrator;")
  prisma(["migrate","deploy"],"platform",url(db,migrator))
  sql(db,`
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM platform_dev_reader, platform_dev_app;
    GRANT SELECT ON storefront_routes TO platform_dev_reader;
    GRANT SELECT, INSERT, UPDATE, DELETE ON platform_users, platform_sessions, tenants, tenant_domains,
      tenant_databases, tenant_features, tenant_invitations, provisioning_jobs, provisioning_steps,
      migration_runs, maintenance_jobs, platform_settings, platform_login_limits TO platform_dev_app;
    GRANT SELECT, INSERT ON audit_logs TO platform_dev_app;
    REVOKE DELETE ON tenants FROM platform_dev_app;
  `)
  if (!registerShops) return
  const version = process.env.LOCAL_CREDENTIAL_VERSION || "v1"
  if (!/^v[1-9]\d*$/.test(version)) throw Error("Ongeldige sleutelversie")
  const setting = version === "v1" ? "TENANT_CREDENTIALS_KEY" : "TENANT_CREDENTIALS_KEY_"+version.toUpperCase()
  const key = addSetting("apps/platform/.env.local",setting,randomBytes(32).toString("hex"))
  const store = "apps/storefront/.env.local"
  const domainKey=addSetting("apps/platform/.env.local","DOMAIN_API_SECRET",randomBytes(32).toString("hex"))
  if(addSetting(store,"DOMAIN_API_SECRET",domainKey)!==domainKey)throw Error("Lokale domeinsleutels verschillen")
  if (addSetting(store,setting,key)!==key ||
      addSetting(store,"PLATFORM_DATABASE_READ_URL",url(db,reader))!==url(db,reader))
    throw Error("Lokale platforminstellingen verschillen")
  const c = await connect(url(db))
  try {
    await c.query("BEGIN")
    for (const [slug,shop,name] of [["nangarwear","tenant_a_dev","Nangarwear demo"],["testshop","tenant_b_dev","Testshop demo"]]) {
      const row = await c.query("INSERT INTO tenants(name,slug,owner_email) VALUES ($1,$2,$3) ON CONFLICT(slug) DO NOTHING RETURNING id",[name,slug,slug+"@example.test"])
      if (!row.rowCount) {
        await c.query("UPDATE tenant_databases SET schema_version='0011' WHERE provider='docker' AND project_id='on-storify-dev' AND database_name=$1 AND schema_version IN ('0008','0009','0010')",[shop])
        continue
      }
      const id = row.rows[0].id
      await c.query("UPDATE tenants SET status='provisioning' WHERE id=$1",[id])
      await c.query("INSERT INTO tenant_domains(tenant_id,hostname,type,is_primary,status,verified_at) VALUES ($1,$2,'subdomain',true,'active',now())",[id,slug+".localhost"])
      await c.query(`INSERT INTO tenant_databases(tenant_id,provider,project_id,branch_id,database_name,database_role,encrypted_connection_url,schema_version,status)
        VALUES ($1,'docker','on-storify-dev','local',$2,$3,$4,'0011','active')`,[id,shop,shop+"_app",encrypt(url(shop),key,id,version)])
      await c.query("UPDATE tenants SET status='setup' WHERE id=$1",[id])
      await c.query("UPDATE tenants SET status='active' WHERE id=$1",[id])
    }
    await c.query("COMMIT")
  } finally { await c.end() }
}
