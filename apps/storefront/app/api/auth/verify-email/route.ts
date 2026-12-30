import { NextResponse } from "next/server"
import { z } from "zod"
import { verifyEmailByToken } from "@/lib/services/users.service"

const schema = z.object({ token: z.string().min(1) })

export async function POST(request: Request) {
  try {
    const body = schema.parse(await request.json())
    const ok = await verifyEmailByToken(body.token)

    if (!ok) {
      return NextResponse.json({ error: "Invalid or expired verification token" }, { status: 400 })
    }

    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  }
}
