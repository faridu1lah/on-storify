import { NextResponse } from "next/server"
import { getFooterMenuSections } from "@/lib/services/menus.service"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const sections = await getFooterMenuSections()
    return NextResponse.json(
      { sections },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    )
  } catch {
    return NextResponse.json(
      { sections: [] },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    )
  }
}
