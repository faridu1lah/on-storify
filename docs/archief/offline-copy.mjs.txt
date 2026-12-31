import { randomBytes, createHash, createCipheriv } from "node:crypto"
import { spawnSync } from "node:child_process"
import { setTimeout as delay } from "node:timers/promises"
import { readFileSync } from "node:fs"
import { homedir } from "node:os"
import { createDecipheriv } from "node:crypto"

import { parseEnv } from "node:util"
function openArchive(name, extension) {
  const bytes = readFileSync("../../../on-storify-backups/" + name + extension + ".enc")
  const key = readFileSync(homedir() + "/.on-storify-keys/" + name + ".key")
  const cipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12))
  cipher.setAuthTag(bytes.subarray(-16))
  return Buffer.concat([cipher.update(bytes.subarray(12, -16)), cipher.final()])
}

function check(ok) {
  if (!ok) throw Error("Controle mislukt")
}
function docker(args, input) {
  const result = spawnSync("docker", args, { input, timeout: 60000, maxBuffer: 64 * 1024 * 1024 })
  if (result.status !== 0) throw Error("Lokale Docker-stap mislukt")
  return result.stdout.toString()
}
export async function isolate(work) {
  check(
    !process.env.DOCKER_HOST &&
      !process.env.DOCKER_CONTEXT &&
      docker(["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"]).startsWith("unix://"),
  )
  const name = "storify-dry-" + randomBytes(8).toString("hex")
  const run = (args, input) => docker(["exec", "-i", name, ...args], input)
  function sql(db, text) {
    return run(["psql", "-XqAt", "-U", "postgres", "-d", db, "-v", "ON_ERROR_STOP=1"], text).trim()
  }
  docker([
    "run",
    "--pull=never",
    "--rm",
    "-d",
    "--name",
    name,
    "--network",
    "none",
    "--log-driver",
    "none",
    "--tmpfs",
    "/var/lib/postgresql/data:rw,size=512m",
    "-e",
    "POSTGRES_HOST_AUTH_METHOD=trust",
    "postgres:17-alpine",
    "-c",
    "listen_addresses=",
  ])
  try {
    for (let i = 0; i < 60; i++) {
      if (
        run(["cat", "/proc/1/comm"]).trim() === "postgres" &&
        spawnSync("docker", ["exec", name, "pg_isready", "-U", "postgres"]).status === 0
      )
        break
      await delay(250)
    }
    sql("postgres", "CREATE DATABASE original;")
    const dump = openArchive("nangarwear-20261230", ".dump")
    const common = ["pg_restore", "-O", "-x", "--exit-on-error"]
    const pre = run([...common, "--section=pre-data", "-f", "-"], dump)
    sql(
      "original",
      pre
        .split("\n")
        .filter((l) => !/^ALTER TABLE .*ALTER COLUMN .* SET \(pg_attver=\d+\);$/.test(l))
        .join("\n"),
    )
    for (const part of ["data", "post-data"])
      run([...common, "--section=" + part, "-U", "postgres", "-d", "original"], dump)
    await work(sql)
  } finally {
    docker(["rm", "-f", name])
  }
}
export function oldSettings() {
  const files = openArchive("files-f9b91ff", ".tar.gz")
  const result = spawnSync("tar", ["-xzOf", "-", "quarantine/.env"], { input: files, encoding: "utf8" })
  check(result.status === 0)
  return parseEnv(result.stdout)
}
export function legacy(secret, plain) {
  const key = createHash("sha256").update(secret.trim()).digest()
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key, iv)
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()])
  return "enc:v1:" + Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url")
}
export function unlock(secret, value) {
  check(value.startsWith("enc:v1:"))
  const bytes = Buffer.from(value.slice(7), "base64url")
  const decipher = createDecipheriv(
    "aes-256-gcm",
    createHash("sha256").update(secret.trim()).digest(),
    bytes.subarray(0, 12),
  )
  decipher.setAuthTag(bytes.subarray(12, 28))
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8")
}
export function compare(sql) {
  const tables = sql(
    "original",
    "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
  ).split("\n")
  check(tables.length === 26)
  for (const table of tables) {
    check(/^[a-z_]+$/.test(table))
    const columns = sql(
      "original",
      `SELECT string_agg(quote_ident(column_name),',') FROM information_schema.columns WHERE table_schema='public' AND table_name='${table}'`,
    )
    check(/^[a-z_0-9",]+$/.test(columns))
    const query = `SELECT count(*),md5(string_agg(to_jsonb(r)::text,chr(10) ORDER BY to_jsonb(r)::text)) FROM (SELECT ${columns} FROM "${table}") r`
    check(sql("original", query) === sql("candidate", query))
  }
  console.log("OK · 26 tabellen inclusief wachtwoordhashes, betaalreferenties, afbeeldingen en slugs")
}
export function prepare(sql) {
  const read = (path) => readFileSync("../../database/" + path + "/migration.sql", "utf8")
  const baseline = sql(
    "original",
    `SELECT count(*),sum(total),count(payment_provider_id),count(*) FILTER(WHERE payment_status='paid') FROM orders`,
  )
  check(baseline === "4|1475.00|2|2")
  check(sql("original", "SELECT count(*) FROM users WHERE role='admin'") === "2")
  check(
    sql(
      "original",
      "SELECT count(*) FROM shop_setup s JOIN users u ON u.id=s.completed_by WHERE u.role='admin' AND u.email_verified AND s.completed_at IS NOT NULL",
    ) === "1",
  )
  check(
    sql(
      "original",
      "SELECT count(*) FROM users WHERE two_factor_enabled OR two_factor_secret IS NOT NULL",
    ) === "0",
  )
  check(sql("original", "SELECT count(*) FROM integration_settings") === "0")
  check(
    sql(
      "original",
      "SELECT count(*) FROM company WHERE public_url IS NULL AND 'mollie'=ANY(payment_methods)",
    ) === "1",
  )
  const versions = sql("original", "SELECT name,checksum FROM schema_migrations ORDER BY name").split("\n")
  check(versions.length === 4)
  for (const line of versions) {
    const [name, sum] = line.split("|")
    check(
      /^000[5-8]_\w+\.sql$/.test(name) &&
        createHash("sha256")
          .update(readFileSync("db/migrations/" + name))
          .digest("hex") === sum,
    )
  }
  sql(
    "postgres",
    "CREATE DATABASE candidate TEMPLATE original; CREATE DATABASE registry; CREATE ROLE shop_reader NOLOGIN; CREATE ROLE previous_writer NOLOGIN;",
  )
  for (const name of ["0009_shop_sessions", "0010_shop_delivery", "0011_order_payment_lookup"])
    sql("candidate", read("tenant/migrations/" + name))
  sql(
    "candidate",
    `REVOKE ALL ON SCHEMA public FROM PUBLIC;
 GRANT USAGE ON SCHEMA public TO shop_reader,previous_writer;
 GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO shop_reader;
 REVOKE ALL ON schema_migrations FROM shop_reader;`,
  )
  check(
    sql(
      "candidate",
      "SET ROLE shop_reader; SELECT has_schema_privilege('public','CREATE'),has_table_privilege('schema_migrations','UPDATE'),has_table_privilege('orders','SELECT')",
    ) === "f|f|t",
  )
  compare(sql)
  for (const name of ["0001_platform", "0002_suspended_callbacks", "0003_superadmin", "0004_queue"])
    sql("registry", read("platform/migrations/" + name))
  // Retain company.id for the installation worker's identity check.
  const id = sql("candidate", "SELECT id FROM company")
  check(/^[0-9a-f-]{36}$/.test(id))
  check(
    sql(
      "candidate",
      `SELECT count(DISTINCT payment_provider_id),count(*) FILTER(WHERE payment_status='paid'),count(*) FILTER(WHERE payment_status='expired')
   FROM orders WHERE payment_provider='mollie' AND payment_provider_id IS NOT NULL`,
    ) === "2|1|1",
  )
  check(
    sql(
      "candidate",
      "SELECT count(*) FROM orders WHERE payment_status='pending' AND payment_method='cod'",
    ) === "1",
  )
  sql(
    "registry",
    `INSERT INTO tenants(id,name,slug,owner_email) VALUES('${id}','Proef','proef','owner@example.test');
 UPDATE tenants SET status='provisioning';
 INSERT INTO tenant_domains(tenant_id,hostname,type,is_primary,status,verified_at) VALUES('${id}','proef.localhost','subdomain',true,'active',now());
 INSERT INTO tenant_databases(tenant_id,provider,project_id,branch_id,database_name,database_role,encrypted_connection_url,schema_version,status)
 VALUES('${id}','docker','offline','local','candidate','shop_reader','offline','0011','active');
 UPDATE tenants SET status='setup'; UPDATE tenants SET status='active';`,
  )
  check(
    sql(
      "registry",
      "SELECT tenant_id FROM storefront_routes WHERE hostname='proef.localhost' AND status='active'",
    ) === id,
  )
  check(
    sql(
      "registry",
      "SELECT (SELECT count(*) FROM provisioning_jobs)+(SELECT count(*) FROM tenant_invitations)",
    ) === "0",
  )
  return id
}
