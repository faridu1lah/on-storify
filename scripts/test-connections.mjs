import { execFileSync } from "node:child_process"
import { parseEnv } from "node:util"
import { readFileSync } from "node:fs"
import { localConfig } from "./platform-local.mjs"

const { url } = localConfig()
const local = parseEnv(readFileSync("apps/storefront/.env.local","utf8"))
execFileSync(process.execPath, ["../../node_modules/vitest/vitest.mjs","run","tests/tenant-db.test.ts"], {
  cwd: "apps/storefront", stdio: "inherit",
  env: { HOME: process.env.HOME, PATH: process.env.PATH, ON_STORIFY_LOCAL_TEST: "1",
    ...Object.fromEntries(Object.entries(local).filter(([k])=>k.startsWith("TENANT_CREDENTIALS_KEY"))),
    PLATFORM_DATABASE_READ_URL:url("platform_dev","platform_dev_reader"),
    TEST_A:url("tenant_a_dev"),TEST_B:url("tenant_b_dev") },
})
