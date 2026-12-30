import { NextResponse } from "next/server"
import QRCode from "qrcode"
import { z } from "zod"
import { requireUser } from "@/lib/auth-guard"
import { getCompanySettings } from "@/lib/services/company.service"
import {
  disableUserTwoFactor,
  enableUserTwoFactor,
  getUserTwoFactorState,
  setUserTwoFactorSecret,
} from "@/lib/services/users.service"
import { buildOtpAuthUrl, generateTotpSecret, verifyTotpCode } from "@/lib/totp"
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit"

const codeSchema = z.object({
  code: z.string().min(6).max(12),
})

export async function GET() {
  const { user, error } = await requireUser()
  if (error || !user) return error

  const row = await getUserTwoFactorState(user.id)
  if (!row) return NextResponse.json({ error: "User not found" }, { status: 404 })

  return NextResponse.json({
    twoFactorEnabled: row.two_factor_enabled,
    hasPendingSetup: Boolean(row.two_factor_secret && !row.two_factor_enabled),
  })
}

export async function POST() {
  const { user, error } = await requireUser()
  if (error || !user) return error

  const row = await getUserTwoFactorState(user.id)
  if (!row) return NextResponse.json({ error: "User not found" }, { status: 404 })

  const secret = generateTotpSecret()
  const settings = await getCompanySettings()
  const otpauthUrl = buildOtpAuthUrl(secret, row.email, settings.name || "Store Account")
  const qrDataUrl = await QRCode.toDataURL(otpauthUrl, { margin: 1, width: 220 })

  await setUserTwoFactorSecret(user.id, secret)

  return NextResponse.json({
    secret,
    otpauthUrl,
    qrDataUrl,
  })
}

export async function PATCH(request: Request) {
  const { user, error } = await requireUser()
  if (error || !user) return error

  try {
    const rateLimit = await checkRateLimit({ namespace: "2fa-enable", identifier: user.id, limit: 10, windowSeconds: 900 })
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfter)
    const body = codeSchema.parse(await request.json())
    const row = await getUserTwoFactorState(user.id)
    if (!row || !row.two_factor_secret) {
      return NextResponse.json({ error: "Start setup first" }, { status: 400 })
    }

    if (!verifyTotpCode(row.two_factor_secret, body.code)) {
      return NextResponse.json({ error: "Invalid authenticator code" }, { status: 400 })
    }

    await enableUserTwoFactor(user.id)

    return NextResponse.json({ ok: true, twoFactorEnabled: true })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid request", details: err.flatten() }, { status: 400 })
    }
    return NextResponse.json({ error: "Failed to verify code" }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const { user, error } = await requireUser()
  if (error || !user) return error

  try {
    const rateLimit = await checkRateLimit({ namespace: "2fa-disable", identifier: user.id, limit: 10, windowSeconds: 900 })
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfter)
    const body = codeSchema.parse(await request.json())
    const row = await getUserTwoFactorState(user.id)
    if (!row || !row.two_factor_secret || !row.two_factor_enabled) {
      return NextResponse.json({ error: "2FA is not enabled" }, { status: 400 })
    }

    if (!verifyTotpCode(row.two_factor_secret, body.code)) {
      return NextResponse.json({ error: "Invalid authenticator code" }, { status: 400 })
    }

    await disableUserTwoFactor(user.id)

    return NextResponse.json({ ok: true, twoFactorEnabled: false })
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid request", details: err.flatten() }, { status: 400 })
    }
    return NextResponse.json({ error: "Failed to disable 2FA" }, { status: 500 })
  }
}
