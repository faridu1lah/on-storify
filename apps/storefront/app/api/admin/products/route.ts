import { NextResponse } from "next/server"
import { z } from "zod"
import { requireScope } from "@/lib/auth-guard"
import { revalidateStorefront } from "@/lib/revalidate-storefront"
import { sanitizeHtml } from "@/lib/sanitize-html"
import { createProduct, deleteProduct, getAllProducts, getProductById, updateProduct } from "@/lib/services/products.service"

const detailSchema = z.object({ label: z.string().min(1), content: z.string().min(1) })
const variantSchema = z.object({id:z.string().default(""),optionValues:z.record(z.string(),z.string().min(1)),sku:z.string().default(""),price:z.number().min(0),stock:z.number().int().min(0)})

const productSchema = z.object({
  id: z.string().min(1).optional(),
  slug: z.string().min(1),
  name: z.string().min(1),
  sku: z.string().trim().max(100).optional().default(""),
  price: z.number().min(0),
  stock: z.number().int().min(0),
  originalPrice: z.number().min(0).nullable().optional(),
  collectionSlug: z.string().min(1),
  images: z.array(z.string().min(1)).min(1),
  imageAlts: z.array(z.string().min(1)).optional().default([]),
  tags: z.array(z.string().min(1)).default([]),
  variants: z.array(variantSchema).default([]),
  description: z.string().min(1),
  seoTitle: z.string().optional().default(""),
  seoDescription: z.string().optional().default(""),
  details: z.array(detailSchema).default([]),
  isFeatured: z.boolean(),
  isNew: z.boolean(),
  isBestseller: z.boolean(),
})

const deleteSchema = z.object({ productId: z.string().min(1) })

function normalizeProductPayload<T extends { description: string }>(payload: T): T {
  return {
    ...payload,
    description: sanitizeHtml(payload.description),
  }
}

export async function GET() {
  const { error } = await requireScope("products.read")
  if (error) return error

  const products = await getAllProducts()
  return NextResponse.json({ products })
}

export async function POST(request: Request) {
  const { error } = await requireScope("products.write")
  if (error) return error

  try {
    const payload = normalizeProductPayload(productSchema.parse(await request.json()))
    const id = await createProduct({ ...payload, originalPrice: payload.originalPrice ?? undefined })
    await revalidateStorefront({
      paths: [`/shop/${payload.slug}`, `/collections/${payload.collectionSlug}`],
    })
    return NextResponse.json({ ok: true, id })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message || "Invalid request payload" }, { status: 400 })
    }
    return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid request" }, { status: 400 })
  }
}

export async function PATCH(request: Request) {
  const { error } = await requireScope("products.write")
  if (error) return error

  try {
    const payload = normalizeProductPayload(productSchema.extend({ id: z.string().min(1) }).parse(await request.json()))
    const existing = await getProductById(payload.id)
    await updateProduct({ ...payload, originalPrice: payload.originalPrice ?? undefined })
    await revalidateStorefront({
      paths: [
        `/shop/${payload.slug}`,
        `/collections/${payload.collectionSlug}`,
        existing ? `/shop/${existing.slug}` : null,
        existing ? `/collections/${existing.collectionSlug}` : null,
      ],
    })
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message || "Invalid request payload" }, { status: 400 })
    }
    return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid request" }, { status: 400 })
  }
}

export async function DELETE(request: Request) {
  const { error } = await requireScope("products.write")
  if (error) return error

  try {
    const payload = deleteSchema.parse(await request.json())
    const existing = await getProductById(payload.productId)
    await deleteProduct(payload.productId)
    await revalidateStorefront({
      paths: [
        existing ? `/shop/${existing.slug}` : null,
        existing ? `/collections/${existing.collectionSlug}` : null,
      ],
    })
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message || "Invalid request payload" }, { status: 400 })
    }
    return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid request" }, { status: 400 })
  }
}
