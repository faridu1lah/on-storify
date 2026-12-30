import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { z } from "zod"
import { resetPasswordByToken } from "@/lib/services/users.service"

const schema = z.object({
  token: z.string().min(1),
  password: z.string().min(8),
})

export async function POST(request: Request) {
  try {
    const body = schema.parse(await request.json())
    const passwordHash = await bcrypt.hash(body.password, 12)
    const ok = await resetPasswordByToken(body.token, passwordHash)

    if (!ok) {
      return NextResponse.json({ error: "Invalid or expired reset token" }, { status: 400 })
    }

    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  }
}
