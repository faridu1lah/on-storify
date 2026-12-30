import { NextResponse } from "next/server"
import { requireScope } from "@/lib/auth-guard"
import { getAdminPageById } from "@/lib/services/pages.service"

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  const { error } = await requireScope("pages.read")
  if (error) return error

  const { id } = await context.params
  const page = await getAdminPageById(id)
  if (!page) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 })
  }

  return NextResponse.json({ page })
}
