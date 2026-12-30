import { NextResponse } from "next/server"
import { requireRole } from "@/lib/auth-guard"
import { runDdl } from "@/lib/db/ddl"

export const runtime = "nodejs"

export async function POST() {
  const { error } = await requireRole("admin")
  if (error) return error

  if (process.env.ENABLE_DDL_API !== "true") {
    return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 })
  }

  try {
    const result = await runDdl()
    return NextResponse.json({
      ok: true,
      files: result.files,
      statementCount: result.statementCount,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to run DDL."
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
