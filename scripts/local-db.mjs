import { setupPlatform, localConfig, prisma } from "./platform-local.mjs"
import { execFileSync } from "node:child_process"
import { randomBytes, createHash } from "node:crypto"
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { parseEnv } from "node:util"

const action = process.argv[2]
const databases = ["platform_dev", "tenant_a_dev", "tenant_b_dev"]
if (!["up", "down", "setup", "platform", "reset"].includes(action)) throw Error("Onbekende actie")
if (action === "reset" && process.argv[3] !== "--confirm-local-reset")
  throw Error("Alleen lokale testdatabases. Bevestig met --confirm-local-reset")
const read = path => readFileSync(path, "utf8")
const secret = () => randomBytes(32).toString("hex")
const save = (path, data) => writeFileSync(path, data, { mode: 0o600, flag: "wx" })
const settings = existsSync(".env.local") ? parseEnv(read(".env.local")) : {}
const port = settings.LOCAL_PG_PORT || "55432"
if (!/^\d{4,5}$/.test(port) || Number(port) > 65535) throw Error("Ongeldige poort")
const file = ".env.docker.local"
if (!existsSync(file)) save(file, "LOCAL_PG_PASSWORD=" + secret() + "\n")
const password = parseEnv(read(file)).LOCAL_PG_PASSWORD
if (!/^[a-f0-9]{64}$/.test(password)) throw Error("Lokale databasesleutel ontbreekt")

// Only target the local Compose service. Never consume a shell DATABASE_URL.
const endpoint = execFileSync("docker", ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"], { encoding: "utf8" }).trim()
if (process.env.DOCKER_HOST || !endpoint.startsWith("unix://")) throw Error("Lokale Docker-context vereist")
function compose(args, input) {
  return execFileSync("docker", ["compose", "-p", "on-storify-dev", "-f", "compose.yaml", ...args], {
    env: { ...process.env, LOCAL_PG_PASSWORD: password, LOCAL_PG_PORT: port },
    input, encoding: "utf8", stdio: input ? ["pipe", "pipe", "inherit"] : "inherit",
  })
}
if (action === "down") {
  compose(["down"])
  process.exit(0)
}
compose(["up", "-d", "--wait", "db"])
if (action === "up") process.exit(0)
function sql(db, text) {
  return compose(["exec", "-T", "db", "psql", "-XqAt", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-d", db],
    "SET client_min_messages = warning;\n" + text + "\n").trim()
}
const source = "apps/storefront/db/"
function installShop(db) {
  if (!sql(db, "SELECT to_regclass('public.company');")) sql(db, "BEGIN;\n" + read(source+"schema.sql") + "\nCOMMIT;")
  sql(db, "CREATE TABLE IF NOT EXISTS schema_migrations (id BIGSERIAL PRIMARY KEY, name TEXT UNIQUE NOT NULL, checksum TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT now());")
  for (const name of readdirSync(source+"migrations").filter(n => /^\d+_\w+\.sql$/.test(n)).sort()) {
    const body = read(source+"migrations/"+name)
    const hash = createHash("sha256").update(body).digest("hex")
    const old = sql(db, "SELECT checksum FROM schema_migrations WHERE name='"+name+"';")
    if (old && old !== hash) throw Error("Afwijkende migratie " + name)
    if (!old) sql(db, "BEGIN;\n"+body+"\nINSERT INTO schema_migrations(name,checksum) VALUES ('"+name+"','"+hash+"'); COMMIT;")
  }
  if (sql(db, "SELECT count(*) FROM company;") === "0") sql(db, "BEGIN;\n"+read(source+"seed.sql")+"\nCOMMIT;")
}

for (const db of databases) {
  if (action === "platform" && db !== "platform_dev") continue
  const role = db + "_app"
  const key = createHash("sha256").update(password + role).digest("hex")
  if (action === "reset") sql("postgres", "DROP DATABASE IF EXISTS "+db+" WITH (FORCE);")
  if (!sql("postgres", "SELECT 1 FROM pg_database WHERE datname='"+db+"';")) sql("postgres", "CREATE DATABASE "+db+";")
  if (!sql("postgres", "SELECT 1 FROM pg_roles WHERE rolname='"+role+"';")) sql("postgres", "CREATE ROLE "+role+" LOGIN PASSWORD '"+key+"';")
  sql("postgres", "REVOKE ALL ON DATABASE "+db+" FROM PUBLIC; GRANT CONNECT ON DATABASE "+db+" TO "+role+";")
  if (db !== "platform_dev") {
    installShop(db)
    const direct = localConfig().url(db,"postgres")
    // Only the two Docker fixtures are initialized from the historical SQL snapshot.
    for (const migration of ["0000_baseline","0009_shop_sessions","0010_shop_delivery"]) {
      if (!sql(db,"SELECT to_regclass('public._prisma_migrations')") ||
          !sql(db,"SELECT 1 FROM _prisma_migrations WHERE migration_name='"+migration+"' AND finished_at IS NOT NULL"))
        prisma(["migrate","resolve","--applied",migration],"tenant",direct)
    }
    prisma(["migrate","deploy"],"tenant",direct)
  }
  if (db !== "platform_dev") sql(db, "GRANT USAGE ON SCHEMA public TO "+role+"; GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO "+role+"; GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO "+role+";")
  if (db !== "platform_dev") sql(db, `
    REVOKE ALL ON SCHEMA public FROM PUBLIC;
    GRANT USAGE ON SCHEMA public TO ${role};
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC;
    REVOKE ALL ON _prisma_migrations,schema_migrations FROM ${role};
    REVOKE ALL ON SEQUENCE schema_migrations_id_seq FROM ${role};
    ALTER DEFAULT PRIVILEGES REVOKE ALL ON TABLES FROM PUBLIC;
    ALTER DEFAULT PRIVILEGES REVOKE ALL ON SEQUENCES FROM PUBLIC;
    ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
  `)
  if (db !== "platform_dev") {
    const label = db === "tenant_a_dev" ? "Nangarwear demo" : "Testshop demo"
    const host = db === "tenant_a_dev" ? "nangarwear.localhost" : "testshop.localhost"
    sql(db, "UPDATE company SET public_url='http://"+host+":3000' WHERE public_url IS NULL;")
    sql(db, "UPDATE company SET name='"+label+"' WHERE name='Your Store';")
  }
  const url = "postgresql://"+role+":"+key+"@127.0.0.1:"+port+"/"+db
  const path = db === "platform_dev" ? "apps/platform/.env.local" : "apps/storefront/.env.local"
  if (db !== "tenant_b_dev" && !existsSync(path)) save(path, db === "platform_dev"
    ? "PLATFORM_DATABASE_URL="+url+"\nPLATFORM_JWT_SECRET="+secret()+"\n"
    : "JWT_SECRET="+secret()+"\nDATA_ENCRYPTION_KEY="+secret()+"\n")
  console.log(db, "gereed")
}

await setupPlatform(sql, action !== "platform")
