import { readFileSync, readdirSync } from "node:fs"
import { PGlite } from "@electric-sql/pglite"
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto"
import { expect, it, vi } from "vitest"
import { getCompanySettings, saveCompanySettings } from "@/lib/services/company.service"
import { getPublicAppUrl } from "@/lib/public-url"

const companyDb = new PGlite()
vi.mock("server-only", () => ({}))
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }))
vi.mock("@/lib/db", () => ({ tenantId: async () => "unit-shop", query: (sql: string, args: unknown[]) => companyDb.query(sql, args) }))
vi.mock("@/lib/services/uploads.service", () => ({ getUploadedImageVersions: async () => new Map() }))

it("uses the confirmed URL after setup, domain changes and removal of environment defaults", async () => {
  try {
    vi.stubEnv("PLATFORM_DATABASE_READ_URL", "")
    vi.stubEnv("APP_URL", "")
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "")
    await companyDb.exec(readFileSync("db/schema.sql", "utf8").replace("CREATE EXTENSION IF NOT EXISTS pgcrypto;", ""))
    await expect(getPublicAppUrl()).rejects.toThrow("shop URL")
    const settings = await getCompanySettings()
    await saveCompanySettings({ ...settings, publicUrl: undefined })
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://public.example")
    expect(await getPublicAppUrl()).toBe("https://public.example")
    vi.stubEnv("APP_URL", "https://first.example/")
    expect(await getPublicAppUrl()).toBe("https://first.example")
    expect((await companyDb.query("SELECT public_url FROM company")).rows).toEqual([{ public_url: null }])
    await saveCompanySettings(await getCompanySettings())
    vi.stubEnv("APP_URL", "")
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "")
    expect(await getPublicAppUrl()).toBe("https://first.example")
    vi.stubEnv("APP_URL", "https://legacy.example")
    await saveCompanySettings({ ...settings, publicUrl: "https://new.example" })
    expect(await getPublicAppUrl()).toBe("https://new.example")
    vi.stubEnv("APP_URL", "")
    await saveCompanySettings({ ...settings, publicUrl: undefined })
    expect(await getPublicAppUrl()).toBe("https://new.example")
  } finally {
    vi.unstubAllEnvs()
    await companyDb.close()
  }
})

it("installs the full schema on an empty database and preserves seeded data on restart", async () => {
  const db = new PGlite({ extensions: { pgcrypto } })
  const apply = (path: string) => db.exec(readFileSync("db/" + path, "utf8"))
  const columns = async () => (await db.query(`
    SELECT table_name, column_name, udt_name, is_nullable, column_default
    FROM information_schema.columns WHERE table_schema='public'
    ORDER BY table_name, column_name
  `)).rows
  const company = async () => (await db.query("SELECT id FROM company")).rows
  try {
    await apply("schema.sql")
    const snapshot = await columns()
    for (const file of readdirSync("db/migrations").filter(name => name.endsWith(".sql")).sort()) {
      await apply("migrations/" + file)
    }
    expect(await columns()).toEqual(snapshot)
    expect(await company()).toHaveLength(0)
    await apply("seed.sql")
    const seeded = await company()
    expect(seeded).toHaveLength(1)
    await apply("schema.sql")
    expect(await company()).toEqual(seeded)
    expect(await columns()).toEqual(snapshot)
  } finally {
    await db.close()
  }
}, 30000)

it("upgrades an existing company without overwriting confirmed shop URLs", async () => {
  const db = new PGlite()
  try {
    await db.exec("CREATE TABLE company (name text); INSERT INTO company VALUES ('Example')")
    const sql = readFileSync("db/migrations/0008_company_public_url.sql", "utf8")
    await db.exec(sql)
    expect((await db.query("SELECT public_url FROM company")).rows).toEqual([{ public_url: null }])
    await db.query("UPDATE company SET public_url = $1", ["https://shop.example"])
    await db.exec(sql)
    expect((await db.query("SELECT * FROM company")).rows).toEqual([{ name: "Example", public_url: "https://shop.example" }])
  } finally {
    await db.close()
  }
})
