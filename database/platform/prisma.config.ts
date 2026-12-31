import { defineConfig } from "prisma/config"

export default defineConfig({
  schema: "schema.prisma",
  migrations: { path: "migrations" },
  datasource: { shadowDatabaseUrl: process.env.PLATFORM_SHADOW_URL, url: process.env.PLATFORM_DIRECT_URL },
})
