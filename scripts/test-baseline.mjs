import { deploy } from "./prisma-deploy.mjs"
import { randomBytes } from "node:crypto"
import { execFileSync } from "node:child_process"
import assert from "node:assert/strict"
import { connect, localConfig } from "./platform-local.mjs"

const { url } = localConfig()
const admin = await connect(url("postgres", "postgres"))
const created = []
const suffix = randomBytes(6).toString("hex")
const empty = "empty_" + suffix
const restored = "restored_" + suffix
const docker = (...args) =>
  execFileSync("docker", ["exec", "on-storify-dev-db-1", ...args], { encoding: "utf8" })
// Compare objects independently of column order, including expression/partial indexes.
function schema(db) {
  const dump = docker(
    "pg_dump",
    "-U",
    "postgres",
    "-s",
    "-O",
    "-x",
    "--exclude-table=public._prisma_migrations",
    db,
  )
  return dump
    .replace(/CREATE TABLE [^;]+;/g, (block) => {
      const lines = block.split("\n")
      return [
        lines[0],
        ...lines
          .slice(1, -1)
          .map((l) => l.replace(/,$/, ""))
          .sort(),
        lines.at(-1),
      ].join("\n")
    })
    .split("\n")
    .filter((line) => line && !line.startsWith("--") && !line.startsWith("\\"))
    .map((line) => line.trim())
}
try {
  for (const name of [empty, restored]) {
    await admin.query("CREATE DATABASE " + name)
    created.push(name)
  }
  await deploy("tenant", url(empty, "postgres"))
  assert.deepEqual(schema(empty), schema("tenant_a_dev"))
  const history = (name) =>
    docker(
      "psql",
      "-XAt",
      "-U",
      "postgres",
      "-d",
      name,
      "-c",
      "SELECT id,migration_name,checksum,finished_at FROM _prisma_migrations ORDER BY migration_name",
    )
  const before = history(empty)
  assert.ok(before.trim())
  // Only restore the synthetic database, including Prisma's original history.
  const snapshot = docker("pg_dump", "-U", "postgres", "-O", "-x", empty)
  execFileSync(
    "docker",
    [
      "exec",
      "-i",
      "on-storify-dev-db-1",
      "psql",
      "-Xq",
      "-U",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
      "-d",
      restored,
    ],
    { input: snapshot },
  )
  await deploy("tenant", url(restored, "postgres"))
  assert.equal(history(restored), before)
  assert.deepEqual(schema(empty), schema(restored))
  console.log("Prisma baseline and restored history verified")
} finally {
  for (const name of created) await admin.query("DROP DATABASE " + name)
  await admin.end()
}
