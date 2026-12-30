import { isMollieConfigured } from "@/lib/services/payments/mollie.service"
import { NextResponse } from "next/server"
import { getCompanySettings } from "@/lib/services/company.service"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const settings = await getCompanySettings()
    const paymentMethods = settings.paymentMethods.includes("mollie") && !(await isMollieConfigured())
      ? settings.paymentMethods.filter(method => method !== "mollie")
      : settings.paymentMethods
    return NextResponse.json(
      { settings: { ...settings, paymentMethods } },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    )
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Company settings not configured" }, { status: 500 })
  }
}
