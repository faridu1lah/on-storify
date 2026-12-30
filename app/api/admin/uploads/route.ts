import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { revalidatePath, revalidateTag } from "next/cache"
import sharp from "sharp"
import { z } from "zod"
import { requireAnyScope, requireScope } from "@/lib/auth-guard"
import {
  createUploadedImage,
  deleteUploadedImageAndDetach,
  getUploadedImageList,
  renameUploadedImage,
  replaceUploadedImage,
} from "@/lib/services/uploads.service"

const MAX_SIZE_BYTES = 4 * 1024 * 1024
const deleteSchema = z.object({ id: z.string().uuid() })
const updateSchema = z.object({
  id: z.string().uuid(),
  name: z.preprocess(
    (value) => (typeof value === "string" && value.trim() ? value : undefined),
    z.string().trim().min(1).max(200).optional()
  ),
})

export async function GET() {
  const { error } = await requireAnyScope(["media.read", "products.read", "collections.read", "pages.read", "settings.read"])
  if (error) return error

  try {
    const items = await getUploadedImageList()
    return NextResponse.json({ items })
  } catch {
    return NextResponse.json({ error: "Failed to load images" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const { error } = await requireAnyScope(["media.write", "products.write", "collections.write", "pages.write", "settings.write"])
  if (error) return error

  try {
    const formData = await request.formData()
    const file = formData.get("file")
    const rawName = formData.get("name")

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "File is required" }, { status: 400 })
    }

    if (!file.type.startsWith("image/")) {
      return NextResponse.json({ error: "Only image uploads are allowed" }, { status: 400 })
    }

    if (file.size > MAX_SIZE_BYTES) {
      return NextResponse.json({ error: "Image too large (max 4MB)" }, { status: 400 })
    }

    const uploadName =
      typeof rawName === "string" && rawName.trim()
        ? rawName.trim()
        : file.name.replace(/\.[^/.]+$/, "") || "Product image"

    const bytes = await file.arrayBuffer()
    const inputBuffer = Buffer.from(bytes)
    const resized = await sharp(inputBuffer)
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true })

    const imageId = randomUUID()

    const image = await createUploadedImage({
      id: imageId,
      name: uploadName,
      contentType: "image/webp",
      width: resized.info.width ?? 0,
      height: resized.info.height ?? 0,
      data: resized.data,
    })

    return NextResponse.json(image)
  } catch {
    return NextResponse.json({ error: "Upload failed" }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const { error } = await requireScope("media.write")
  if (error) return error

  try {
    const formData = await request.formData()
    const rawId = formData.get("id")
    const rawName = formData.get("name")
    const file = formData.get("file")
    const parsed = updateSchema.parse({
      id: typeof rawId === "string" ? rawId : "",
      name: typeof rawName === "string" ? rawName : undefined,
    })

    if (file instanceof File) {
      if (!file.type.startsWith("image/")) {
        return NextResponse.json({ error: "Only image uploads are allowed" }, { status: 400 })
      }

      if (file.size > MAX_SIZE_BYTES) {
        return NextResponse.json({ error: "Image too large (max 4MB)" }, { status: 400 })
      }

      const bytes = await file.arrayBuffer()
      const inputBuffer = Buffer.from(bytes)
      const resized = await sharp(inputBuffer)
        .rotate()
        .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer({ resolveWithObject: true })

      const updated = await replaceUploadedImage({
        id: parsed.id,
        name: parsed.name ?? "Image",
        contentType: "image/webp",
        width: resized.info.width ?? 0,
        height: resized.info.height ?? 0,
        data: resized.data,
      })

      if (!updated) {
        return NextResponse.json({ error: "Image not found" }, { status: 404 })
      }

      revalidateTag("company-settings", "max")
      revalidatePath("/", "layout")

      return NextResponse.json(updated)
    }

    if (!parsed.name) {
      return NextResponse.json({ error: "Name or file is required" }, { status: 400 })
    }

    const renamed = await renameUploadedImage(parsed.id, parsed.name)
    if (!renamed) {
      return NextResponse.json({ error: "Image not found" }, { status: 404 })
    }

    revalidateTag("company-settings", "max")
    revalidatePath("/", "layout")

    return NextResponse.json({ ok: true, id: parsed.id })
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  }
}

export async function DELETE(request: Request) {
  const { error } = await requireScope("media.write")
  if (error) return error

  try {
    const payload = deleteSchema.parse(await request.json())
    await deleteUploadedImageAndDetach(payload.id)
    revalidateTag("company-settings", "max")
    revalidatePath("/", "layout")
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  }
}
