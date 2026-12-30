import { NextResponse } from "next/server"
import { getCompanyFaviconAsset } from "@/lib/services/uploads.service"

export async function GET(request: Request) {
  try {
    const asset = await getCompanyFaviconAsset()
    if (!asset) {
      return NextResponse.redirect(new URL("/icon.svg", request.url))
    }

    return new NextResponse(new Uint8Array(asset.data), {
      headers: {
        "Content-Type": asset.contentType || "image/png",
        "Cache-Control": "public, max-age=3600",
      },
    })
  } catch {
    return NextResponse.redirect(new URL("/icon.svg", request.url))
  }
}
