import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { z } from "zod"
import { signSessionToken, setSessionCookie } from "@/lib/auth"
import { getShopSetupStatus } from "@/lib/services/shop-setup.service"
import { getUserForLogin } from "@/lib/services/users.service"
import { verifyTotpCode } from "@/lib/totp"
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit"

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  totpCode: z.string().optional(),
})

export async function POST(request: Request) {
  try {
    const body = schema.parse(await request.json())
    const email = body.email.toLowerCase().trim()
    const rateLimit = await checkRateLimit({ namespace: "login", identifier: `${getClientIp(request)}:${email}`, limit: 10, windowSeconds: 900 })
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfter)
    const user = await getUserForLogin(email)
    if (!user || (request.headers.get("x-shop-access") === "setup" && user.role !== "admin")) {
      return NextResponse.json({ code: "INVALID_CREDENTIALS" }, { status: 401 })
    }

    const valid = await bcrypt.compare(body.password, user.password_hash)
    if (!valid) {
      return NextResponse.json({ code: "INVALID_CREDENTIALS" }, { status: 401 })
    }

    if (!user.email_verified) {
      return NextResponse.json({ code: "EMAIL_NOT_VERIFIED" }, { status: 403 })
    }

    if (user.two_factor_enabled) {
      if (!body.totpCode) {
        return NextResponse.json({ code: "TOTP_REQUIRED", requiresTwoFactor: true }, { status: 401 })
      }
      if (!user.two_factor_secret || !verifyTotpCode(user.two_factor_secret, body.totpCode)) {
        return NextResponse.json({ code: "INVALID_TOTP", requiresTwoFactor: true }, { status: 401 })
      }
    }

    const token = await signSessionToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      scopes: user.scopes,
      sessionVersion: user.session_version,
    })

    const setupStatus = user.role === "admin" ? await getShopSetupStatus() : null
    const redirectTo =
      user.role === "admin"
        ? setupStatus?.wizardCompleted
          ? request.headers.get("x-shop-access")==="setup"?"/admin/publish":"/admin/overview"
          : "/admin/setup"
        : user.role === "employee"
          ? (await import("@/lib/permissions")).firstAllowedAdminPath(user) ?? "/account"
          : undefined

    const response = NextResponse.json({
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
      redirectTo,
    })

    setSessionCookie(response, token, request)
    return response
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ code: "INVALID_REQUEST", details: error.flatten() }, { status: 400 })
    }

    return NextResponse.json({ code: "LOGIN_FAILED" }, { status: 500 })
  }
}
