import bcrypt from "bcryptjs"
import { z } from "zod"
import { NextResponse } from "next/server"
import { onboarding, inSetup } from "@/lib/onboarding"
import { query } from "@/lib/db"
import { setSessionCookie, signSessionToken, type SessionUser } from "@/lib/auth"
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit"

export async function POST(request: Request) {
  try {
    if (!(await inSetup())) return new Response(null, { status: 404 })
    const { token, password } = z
      .object({
        token: z.string().regex(/^[\w-]{43}$/),
        password: z
          .string()
          .min(12)
          .refine((p) => Buffer.byteLength(p) <= 72),
      })
      .parse(await request.json())
    const limit = await checkRateLimit({
      namespace: "activation",
      identifier: getClientIp(request),
      limit: 12,
      windowSeconds: 600,
    })
    if (!limit.allowed) return rateLimitResponse(limit.retryAfter)
    const result = await onboarding("activate", { token, passwordHash: await bcrypt.hash(password, 12) })
    const user = (
      await query<SessionUser>(
        "SELECT id,name,email,role,scopes,session_version AS \"sessionVersion\" FROM users WHERE email=$1 AND role='admin' AND email_verified",
        [result.email],
      )
    ).rows[0]
    const response = NextResponse.json({ ok: true })
    setSessionCookie(response, await signSessionToken(user), request)
    return response
  } catch {
    return new Response(null, { status: 400 })
  }
}
