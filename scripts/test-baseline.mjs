import { randomBytes } from "node:crypto"
import { execFileSync } from "node:child_process"
import assert from "node:assert/strict"
import { connect, localConfig, prisma } from "./platform-local.mjs"

const { url } = localConfig()
const admin = await connect(url("postgres", "postgres"))
const created = []
const suffix = randomBytes(6).toString("hex")
const empty = "empty_"+suffix
const restored = "restored_"+suffix
const docker = (...args) => execFileSync("docker", ["exec","on-storify-dev-db-1", ...args], {encoding:"utf8"})
// Compare objects independently of column order, including expression/partial indexes.
function schema(db) {
  const dump = docker("pg_dump","-U","postgres","-s","-O","-x","--exclude-table=public._prisma_migrations",db)
  return dump.replace(/CREATE TABLE [^;]+;/g, block => {
    const lines = block.split("\n")
    return [lines[0], ...lines.slice(1,-1).map(l => l.replace(/,$/,"")).sort(), lines.at(-1)].join("\n")
  }).split("\n").filter(line=>line && !line.startsWith("--") && !line.startsWith("\\"))
    .map(line=>line.trim())
}
try {
  for (const name of [empty,restored]) {
    await admin.query("CREATE DATABASE "+name)
    created.push(name)
  }
  prisma(["migrate","deploy"],"tenant",url(empty,"postgres"))
  // Restore only DDL from the local shop. Never copy customer data.
  const snapshot = docker("pg_dump","-U","postgres","-s","-O","-x","tenant_a_dev")
  execFileSync("docker", ["exec","-i","on-storify-dev-db-1","psql","-Xq","-U","postgres","-v","ON_ERROR_STOP=1","-d",restored], {input:snapshot})
  assert.deepEqual(schema(empty),schema(restored))
  prisma(["migrate","resolve","--applied","0000_baseline"],"tenant",url(restored,"postgres"))
  prisma(["migrate","resolve","--applied","0009_shop_sessions"],"tenant",url(restored,"postgres"))
  prisma(["migrate","resolve","--applied","0010_shop_delivery"],"tenant",url(restored,"postgres"))
  prisma(["migrate","resolve","--applied","0011_order_payment_lookup"],"tenant",url(restored,"postgres"))
  prisma(["migrate","deploy"],"tenant",url(restored,"postgres"))
  assert.deepEqual(schema(empty),schema(restored))
  console.log("Baseline verified against local SQL history")
} finally {
  for (const name of created) await admin.query("DROP DATABASE "+name)
  await admin.end()
}
