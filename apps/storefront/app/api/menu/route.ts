import { NextResponse } from "next/server"
import { getHeaderMenuItems } from "@/lib/services/menus.service"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const items = await getHeaderMenuItems()
    return NextResponse.json(
      { items },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    )
  } catch {
    return NextResponse.json(
      { items: [] },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    )
  }
}
