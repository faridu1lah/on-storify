import { NextResponse } from "next/server"
import { getPopupDiscount } from "@/lib/services/discounts.service"

export async function GET() {
  return NextResponse.json({ discount: await getPopupDiscount() })
}
