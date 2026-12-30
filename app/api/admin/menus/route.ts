import { NextResponse } from "next/server"
import { revalidatePath, revalidateTag } from "next/cache"
import { z } from "zod"
import { requireScope } from "@/lib/auth-guard"
import { getAdminMenus, saveMenus } from "@/lib/services/menus.service"

const linkTypeSchema = z.enum(["custom", "page", "collection"])
const menuPlacementSchema = z.enum(["header", "footer", "spotlight", "unassigned"])

const menuItemSchema = z.object({
  id: z.string().optional(),
  label: z.string().min(1),
  linkType: linkTypeSchema,
  href: z.string().optional().default(""),
  pageSlug: z.string().optional().nullable(),
  collectionSlug: z.string().optional().nullable(),
  parentId: z.string().optional().nullable(),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
})

const payloadSchema = z.object({
  menus: z.array(
    z.object({
      id: z.string().optional(),
      name: z.string().min(1),
      placement: menuPlacementSchema.default("unassigned"),
      items: z.array(menuItemSchema),
    })
  ),
})

export async function GET() {
  const { error } = await requireScope("menus.read")
  if (error) return error

  const menus = await getAdminMenus()
  return NextResponse.json({ menus })
}

export async function PATCH(request: Request) {
  const { error } = await requireScope("menus.write")
  if (error) return error

  try {
    const payload = payloadSchema.parse(await request.json())
    const result = await saveMenus(payload.menus)
    revalidateTag("site-menus", "max")
    revalidatePath("/", "layout")
    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message || "Invalid request payload" }, { status: 400 })
    }
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to save menu" }, { status: 500 })
  }
}
