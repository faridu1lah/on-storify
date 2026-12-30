import { NextResponse } from "next/server"
import { getSuggestedProducts, searchProducts } from "@/lib/services/products.service"

const cacheHeaders = { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" }

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const query = searchParams.get("q")?.trim() ?? ""
  const limitParam = Number(searchParams.get("limit"))
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 20) : 8

  if (!query) {
    const suggestions = await getSuggestedProducts(limit)
    return NextResponse.json({ products: [], suggestions }, { headers: cacheHeaders })
  }

  const products = await searchProducts(query, limit)
  return NextResponse.json({ products, suggestions: [] }, { headers: cacheHeaders })
}
