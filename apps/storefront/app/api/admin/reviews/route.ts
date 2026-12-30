import { NextResponse } from "next/server"
import { z } from "zod"
import { requireScope } from "@/lib/auth-guard"
import { getAdminReviews, moderateReview } from "@/lib/services/reviews.service"

const statusSchema = z.enum(["pending", "approved", "rejected"])
export async function GET(request: Request) {
  const { error } = await requireScope("reviews.read"); if (error) return error
  const value = new URL(request.url).searchParams.get("status")
  const status = value ? statusSchema.safeParse(value) : null
  return NextResponse.json({ reviews: await getAdminReviews(status?.success ? status.data : undefined) })
}
export async function PATCH(request: Request) {
  const { error } = await requireScope("reviews.write"); if (error) return error
  const parsed = z.object({ id: z.string().uuid(), status: statusSchema }).safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  await moderateReview(parsed.data.id, parsed.data.status); return NextResponse.json({ ok: true })
}
