import { getCompanySettings } from "@/lib/services/company.service"
import { notFound } from "next/navigation"
import { requireScope } from "@/lib/auth-guard"
import { hasScope } from "@/lib/permissions"
import { readConnection, publicConnection } from "@/lib/services/connections.service"
import { AdminAddOnsScreen } from "@/components/admin/add-ons-screen"
import { getFooterScriptSettings, getGoogleAnalyticsSettings } from "@/lib/services/integrations.service"

export const dynamic = "force-dynamic"

export default async function AdminAddOnsPage() {
  const { user, error } = await requireScope("addons.read")
  if (error || !user) notFound()
  const writable = hasScope(user, "addons.write")
  const { publicUrl: base } = await getCompanySettings()
  const [googleAnalytics, footerScript, mollie, smtp] = await Promise.all([
    getGoogleAnalyticsSettings({ fresh: true }),
    getFooterScriptSettings({ fresh: true }),
    readConnection("mollie"), readConnection("smtp"),
  ])
  return <AdminAddOnsScreen
    initialGoogleAnalytics={googleAnalytics} initialFooterScript={footerScript}
    connections={{ mollie: mollie && publicConnection(mollie), smtp: smtp && publicConnection(smtp) }}
    writable={writable} webhook={base ? `${base}/api/mollie/webhook` : ""}
  />
}
