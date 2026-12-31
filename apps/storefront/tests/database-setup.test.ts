import { tenantSchema } from "./tenant-schema"
import { readFileSync } from "node:fs"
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
    await companyDb.exec(tenantSchema)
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

it("loads demo data into the Prisma tenant schema", async () => {
  const db = new PGlite({ extensions: { pgcrypto } })
  try {
    await db.exec(tenantSchema)
    expect((await db.query("SELECT id FROM company")).rows).toHaveLength(0)
    await db.exec(readFileSync("db/seed.sql", "utf8"))
    expect((await db.query("SELECT id FROM company")).rows).toHaveLength(1)
  } finally {
    await db.close()
  }
}, 30000)
