import { NextResponse } from "next/server"
import { z } from "zod"
import { requireRole } from "@/lib/auth-guard"
import { getUserById, setResetToken } from "@/lib/services/users.service"
import { addOutboxEmail } from "@/lib/services/email-outbox.service"
import { buildPasswordResetEmail } from "@/lib/services/email-templates.service"
import { futureDate, generateToken } from "@/lib/tokens"
import { getPublicAppUrl } from "@/lib/public-url"

export async function POST(request: Request) {
  const { error } = await requireRole("admin")
  if (error) return error

  try {
    const { id } = z.object({ id: z.string().uuid() }).parse(await request.json())
    const user = await getUserById(id)
    if (!user || !["employee", "admin"].includes(user.role)) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    const token = generateToken()
    await setResetToken(user.id, token, futureDate(30))
    const email = await buildPasswordResetEmail({
      name: user.name,
      resetUrl: `${await getPublicAppUrl()}/reset-password?token=${token}`,
    })
    await addOutboxEmail({
      toEmail: user.email,
      subject: email.subject,
      body: email.text,
      html: email.html,
      attachments: email.attachments,
    })

    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "Unable to send password reset link" }, { status: 400 })
  }
}
