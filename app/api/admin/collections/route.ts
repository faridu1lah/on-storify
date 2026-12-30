import { NextResponse } from "next/server"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { requireScope } from "@/lib/auth-guard"
import { revalidateStorefront } from "@/lib/revalidate-storefront"
import { createCollection, deleteCollection, getAdminCollectionById, getAdminCollections, updateCollection } from "@/lib/services/collections.service"

const schema = z.object({
  id: z.string().uuid().optional(),
  slug: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  description: z.string().min(1),
  image: z.string().min(1),
  isActive: z.boolean().optional().default(true),
})

const deleteSchema = z.object({ collectionId: z.string().uuid() })

export async function GET() {
  const { error } = await requireScope("collections.read")
  if (error) return error

  const collections = await getAdminCollections()
  return NextResponse.json({ collections })
}

export async function POST(request: Request) {
  const { error } = await requireScope("collections.write")
  if (error) return error

  try {
    const payload = schema.parse(await request.json())
    await createCollection(payload)
    revalidateStorefront({ paths: [`/collections/${payload.slug}`] })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  }
}

export async function PATCH(request: Request) {
  const { error } = await requireScope("collections.write")
  if (error) return error

  try {
    const payload = schema.extend({ id: z.string().uuid() }).parse(await request.json())
    const existing = await getAdminCollectionById(payload.id)
    const updatedProducts = await updateCollection({ ...payload, count: 0 })
    if (updatedProducts > 0) revalidatePath("/shop/[slug]", "page")
    revalidateStorefront({
      paths: [
        `/collections/${payload.slug}`,
        existing ? `/collections/${existing.slug}` : null,
      ],
    })
    return NextResponse.json({ ok: true, updatedProducts })
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  }
}

export async function DELETE(request: Request) {
  const { error } = await requireScope("collections.write")
  if (error) return error

  try {
    const payload = deleteSchema.parse(await request.json())
    const existing = await getAdminCollectionById(payload.collectionId)
    await deleteCollection(payload.collectionId)
    revalidateStorefront({
      paths: [existing ? `/collections/${existing.slug}` : null],
    })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  }
}
