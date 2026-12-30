import { UnknownShop } from "@/lib/shop-host"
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
    if (error instanceof UnknownShop) return NextResponse.json({ error: "Shop not found" }, { status: 404 })
    return NextResponse.json({ error: "Shop unavailable" }, { status: 503 })
  }
}
