import "server-only"
import { getCompanySettings } from "@/lib/services/company.service"

export async function getPublicAppUrl() {
  const { publicUrl } = await getCompanySettings()
  if (!publicUrl) throw new Error("Set the shop URL in Admin > Settings")
  return publicUrl
}

// Keep setup pages renderable before the first administrator confirms the domain.
export function siteOrigin(settings: { publicUrl: string }) {
  return settings.publicUrl || "http://localhost:3000"
}

export async function getSiteUrl() {
  return siteOrigin(await getCompanySettings())
}
