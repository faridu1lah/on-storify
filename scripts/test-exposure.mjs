import { spawnSync } from "node:child_process"
import { readFileSync, readdirSync, statSync } from "node:fs"
import { parseEnv } from "node:util"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
const preview = (env) =>
  spawnSync(process.execPath, ["scripts/preview-guard.mjs"], {
    env: { VERCEL_ENV: "preview", ...env },
    encoding: "utf8",
  })
assert.equal(preview({}).status, 0)
const marker = randomUUID()
for (const name of [
  "DOMAIN_API_SECRET",
  "PLATFORM_SMTP_URL",
  "TENANT_CREDENTIALS_KEY",
  "PLATFORM_JWT_SECRET",
  "NEON_ADMIN_DIRECT_URL",
  "VERCEL_TOKEN",
  "TENANT_SHADOW_URL",
  "PLATFORM_DATABASE_URL",
]) {
  const result = preview({ [name]: marker })
  assert.notEqual(result.status, 0)
  assert.ok(!result.stderr.includes(marker))
}
const apps = ["apps/platform", "apps/storefront"]
const values = apps.flatMap((app) =>
  Object.entries(parseEnv(readFileSync(app + "/.env.local", "utf8")))
    .filter(([name, value]) => /SECRET|KEY|DATABASE|PASSWORD|TOKEN|SMTP_URL/.test(name) && value.length >= 16)
    .map(([, value]) => value),
)
assert.ok(values.length)
for (const app of apps) {
  const dir = app + "/.next/static/"
  const files = readdirSync(dir, { recursive: true })
    .map((path) => dir + path)
    .filter((path) => statSync(path).isFile())
  assert.ok(files.length)
  for (const path of files) {
    const bytes = readFileSync(path)
    if (
      values.some((value) => bytes.includes(value)) ||
      bytes.includes("postgresql://") ||
      bytes.includes("shared@example.test")
    )
      throw Error("Gevoelige inhoud in browserbundel")
  }
  console.log("OK · browserbestanden", app, files.length)
}
