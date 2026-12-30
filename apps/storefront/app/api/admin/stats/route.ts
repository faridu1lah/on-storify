import { NextResponse } from "next/server"
import { requireScope } from "@/lib/auth-guard"
import { getAdminStats } from "@/lib/services/admin-stats.service"

export async function GET() {
  const { error } = await requireScope("overview.read")
  if (error) return error

  const stats = await getAdminStats()
  return NextResponse.json({ stats })
}
