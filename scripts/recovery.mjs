import { randomBytes, createCipheriv, createDecipheriv } from "node:crypto"
import {
  mkdirSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  statSync,
  unlinkSync,
  renameSync,
  existsSync,
} from "node:fs"
import { homedir } from "node:os"
import { spawnSync } from "node:child_process"
import { connect, localConfig } from "./platform-local.mjs"
import { requireSafe } from "./install/provider.mjs"

const localRoot = homedir() + "/.on-storify-local"
function docker(command, args, input) {
  const result = spawnSync(
    "docker",
    ["exec", "-i", "on-storify-dev-db-1", command, "-U", "postgres", ...args],
    { input, timeout: 180000, maxBuffer: 256 * 1024 * 1024 },
  )
  if (result.status !== 0) throw Error("Lokale archiefbewerking mislukt")
  return result.stdout
}
function storage(root) {
  for (const dir of [root, root + "/keys", root + "/exports"]) {
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    const info = statSync(dir)
    requireSafe(info.uid === process.getuid() && !(info.mode & 0o077))
  }
  const path = root + "/keys/backup.key"
  if (!existsSync(path)) {
    requireSafe(!readdirSync(root + "/exports").length)
    writeFileSync(path, randomBytes(32), { mode: 0o600, flag: "wx" })
  }
  requireSafe(!(statSync(path).mode & 0o077))
  return readFileSync(path)
}
function decode(path, key, name) {
  const bytes = readFileSync(path)
  const cipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12))
  cipher.setAAD(Buffer.from(name))
  cipher.setAuthTag(bytes.subarray(-16))
  return Buffer.concat([cipher.update(bytes.subarray(12, -16)), cipher.final()])
}
export function archive(name, root = localRoot) {
  localConfig()
  requireSafe(
    /^(platform_dev|tenant_[ab]_dev|shop_[a-f0-9]{32}|isolation_(alpha|beta|platform)_[a-f0-9]{16})$/.test(
      name,
    ),
  )
  const key = storage(root)
  const folder = root + "/exports/"
  const file = name + "-" + Date.now() + ".dump.enc"
  const raw = docker("pg_dump", ["-Fc", "-O", "-x", name])
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key, iv)
  cipher.setAAD(Buffer.from(name))
  const tmp = folder + file + ".partial"
  writeFileSync(tmp, Buffer.concat([iv, cipher.update(raw), cipher.final(), cipher.getAuthTag()]), {
    mode: 0o600,
    flag: "wx",
  })
  docker("pg_restore", ["-f", "/dev/null"], decode(tmp, key, name))
  renameSync(tmp, folder + file)
  for (const previous of readdirSync(folder)) {
    if (
      previous.startsWith(name + "-") &&
      /^\d{13}\.dump\.enc$/.test(previous.slice(name.length + 1)) &&
      statSync(folder + previous).mtimeMs < Date.now() - 30 * 86400000
    )
      unlinkSync(folder + previous)
  }
  return file
}

export async function rehearse(file, verify, root = localRoot) {
  const { url } = localConfig()
  const match = /^([a-z0-9_]+)-\d{13}\.dump\.enc$/.exec(file)
  requireSafe(match)
  const raw = decode(root + "/exports/" + file, storage(root), match[1])
  const name = "restore_" + randomBytes(10).toString("hex")
  const admin = await connect(url("postgres", "postgres"))
  let created = false,
    db
  try {
    await admin.query("CREATE DATABASE " + name + " WITH ALLOW_CONNECTIONS false")
    created = true
    await admin.query("REVOKE ALL ON DATABASE " + name + " FROM PUBLIC")
    await admin.query("ALTER DATABASE " + name + " ALLOW_CONNECTIONS true")
    docker("pg_restore", ["--exit-on-error", "--no-owner", "--no-acl", "-d", name], raw)
    db = await connect(url(name, "postgres"))
    await db.query("BEGIN READ ONLY")
    await verify(db, match[1])
  } finally {
    await db?.end()
    try {
      if (created) await admin.query("DROP DATABASE " + name + " WITH (FORCE)")
    } finally {
      await admin.end()
    }
  }
}
export async function backupAndCheck(name, root = localRoot) {
  const file = archive(name, root)
  await rehearse(
    file,
    async (db) => {
      await db.query(
        name === "platform_dev" || name.startsWith("isolation_platform_")
          ? "SELECT tenant_id FROM tenant_databases LIMIT 1"
          : "SELECT count(*) FROM orders; SELECT count(*) FROM uploaded_images; SELECT count(*) FROM integration_settings",
      )
    },
    root,
  )
  return file
}
