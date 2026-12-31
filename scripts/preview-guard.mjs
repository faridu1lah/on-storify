// Previews blijven zonder externe verbindingen tot een afzonderlijke testomgeving is ingericht.
if (process.env.VERCEL_ENV === "preview") {
  const forbidden = Object.keys(process.env).filter(key =>
    /^(DOMAIN_API_SECRET|PLATFORM_SMTP_URL|NEON_ADMIN_DIRECT_URL|TENANT_SHADOW_URL|PLATFORM_SHADOW_URL|DATABASE_URL|PGPASSWORD|POSTGRES_|SMTP_PASS|GEOAPIFY_API_KEY|DATA_ENCRYPTION_KEY|JWT_SECRET|PLATFORM_JWT_SECRET|STOREFRONT_JWT_SECRET|TENANT_CREDENTIALS_KEY|ENCRYPTION_KEY|JOB_SECRET|MOLLIE_API_KEY|NEON_API_KEY|VERCEL_TOKEN|PLATFORM_INTERNAL_API_SECRET|PLATFORM_DATABASE|TENANT_DIRECT_URL|PLATFORM_DIRECT_URL|ENABLE_DDL_API)/.test(key) && process.env[key]
  )
  if (forbidden.length) throw new Error("Verwijder deze previewvariabelen: " + forbidden.join(", "))
}
