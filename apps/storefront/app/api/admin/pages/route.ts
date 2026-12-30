import { NextResponse } from "next/server"
import { z } from "zod"
import { requireScope } from "@/lib/auth-guard"
import { revalidateStorefront } from "@/lib/revalidate-storefront"
import { createCustomPage, deleteCustomPage, getAdminPageById, getAdminPages, updateCustomPage } from "@/lib/services/pages.service"
import { normalizePageInput, pageInputSchema } from "@/lib/validation/pages"

const deleteSchema = z.object({ pageId: z.string().uuid() })

async function revalidatePageRoutes(paths: Array<string | null | undefined>) {
  await revalidateStorefront({ paths })
}

export async function GET() {
  const { error } = await requireScope("pages.read")
  if (error) return error

  const pages = await getAdminPages()
  return NextResponse.json({ pages })
}

export async function POST(request: Request) {
  const { error } = await requireScope("pages.write")
  if (error) return error

  try {
    const payload = pageInputSchema.parse(normalizePageInput(await request.json()))
    const id = await createCustomPage(payload)
    await revalidatePageRoutes([payload.isHomePage ? "/" : `/${payload.slug}`])
    return NextResponse.json({ ok: true, id })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message || "Invalid request" }, { status: 400 })
    }
    if (typeof err === "object" && err !== null && "code" in err && (err as { code?: string }).code === "23505") {
      return NextResponse.json({ error: "Slug already exists" }, { status: 409 })
    }
    return NextResponse.json({ error: "Failed to create page" }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const { error } = await requireScope("pages.write")
  if (error) return error

  try {
    const payload = pageInputSchema.extend({ id: z.string().uuid() }).parse(normalizePageInput(await request.json()))
    const existing = await getAdminPageById(payload.id)
    await updateCustomPage(payload)
    await revalidatePageRoutes([
      existing?.isHomePage ? "/" : existing?.slug ? `/${existing.slug}` : null,
      payload.isHomePage ? "/" : `/${payload.slug}`,
    ])
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message || "Invalid request" }, { status: 400 })
    }
    if (typeof err === "object" && err !== null && "code" in err && (err as { code?: string }).code === "23505") {
      return NextResponse.json({ error: "Slug already exists" }, { status: 409 })
    }
    return NextResponse.json({ error: "Failed to update page" }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const { error } = await requireScope("pages.write")
  if (error) return error

  try {
    const payload = deleteSchema.parse(await request.json())
    const existing = await getAdminPageById(payload.pageId)
    await deleteCustomPage(payload.pageId)
    await revalidatePageRoutes([existing?.isHomePage ? "/" : existing?.slug ? `/${existing.slug}` : null])
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message || "Invalid request" }, { status: 400 })
    }
    return NextResponse.json({ error: "Failed to delete page" }, { status: 500 })
  }
}
