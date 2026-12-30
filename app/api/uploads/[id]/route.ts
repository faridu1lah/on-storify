import { NextResponse } from "next/server"
import sharp from "sharp"
import { z } from "zod"
import { getUploadedImageAsset } from "@/lib/services/uploads.service"

const paramsSchema = z.object({
  id: z.string().uuid(),
})

const searchSchema = z.object({
  w: z.coerce.number().int().min(16).max(2400).optional(),
  q: z.coerce.number().int().min(20).max(90).optional(),
})

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestUrl = new URL(request.url)
  const cacheControl = requestUrl.searchParams.has("v")
    ? "public, max-age=31536000, s-maxage=31536000, immutable"
    : "public, max-age=0, s-maxage=300, must-revalidate"
  const parsedParams = paramsSchema.safeParse(await context.params)
  if (!parsedParams.success) {
    return NextResponse.json({ error: "Invalid image id" }, { status: 400 })
  }

  const asset = await getUploadedImageAsset(parsedParams.data.id)
  if (!asset) {
    return NextResponse.json({ error: "Image not found" }, { status: 404 })
  }

  const parsedSearch = searchSchema.safeParse(
    Object.fromEntries(requestUrl.searchParams.entries())
  )

  if (parsedSearch.success && (parsedSearch.data.w || parsedSearch.data.q)) {
    const transformed = await sharp(asset.data)
      .resize({
        width: parsedSearch.data.w,
        withoutEnlargement: true,
      })
      .webp({ quality: parsedSearch.data.q ?? 75 })
      .toBuffer()

    return new NextResponse(transformed, {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": cacheControl,
      },
    })
  }

  return new NextResponse(new Uint8Array(asset.data), {
    headers: {
      "Content-Type": asset.contentType || "image/jpeg",
      "Cache-Control": cacheControl,
    },
  })
}
