import { NextResponse } from "next/server"
import { getProductReviews } from "@/lib/services/reviews.service"

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return NextResponse.json(await getProductReviews(id), { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } })
}
