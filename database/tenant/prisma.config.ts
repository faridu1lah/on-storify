import { defineConfig } from "prisma/config"

export default defineConfig({
  schema: "schema.prisma",
  migrations: { path: "migrations" },
  datasource: { shadowDatabaseUrl: process.env.TENANT_SHADOW_URL, url: process.env.TENANT_DIRECT_URL },
})
