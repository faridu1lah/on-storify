import "server-only"
import { cookies } from "next/headers"
import { createHash, randomBytes } from "node:crypto"
import bcrypt from "bcryptjs"
import { z } from "zod"
import { db, audit } from "./db"
import { verify } from "./otp.mjs"

export const cookie = "on_storify_platform"
const digest = (s: string) => createHash("sha256").update(s).digest("hex")
const dummy = bcrypt.hashSync(randomBytes(24).toString("hex"), 12)
export const ttl = 8 * 3600
export async function session() {
  const token = (await cookies()).get(cookie)?.value
  if (!token) return null
  return db().platform_sessions.findFirst({
    where: {
      token_hash: digest(token),
      revoked_at: null,
      expires_at: { gt: new Date() },
      platform_users: { role: "superadmin", disabled_at: null, encrypted_totp_secret: { not: null } },
    },
    select: { id: true, user_id: true, platform_users: { select: { email: true } } },
  })
}

export async function login(form: FormData) {
  const email = String(form.get("email") ?? "")
    .trim()
    .toLowerCase()
  const password = String(form.get("password") ?? "")
  const code = String(form.get("code") ?? "").trim()
  const bucket = digest(email)
  const target = "Login " + bucket.slice(0, 12)
  const [limit] = await db().$queryRaw<{ attempts: number }[]>`
    INSERT INTO platform_login_limits(bucket,attempts) VALUES (${bucket},1)
    ON CONFLICT (bucket) DO UPDATE SET
      attempts=CASE WHEN platform_login_limits.started_at < now()-interval '10 minutes' THEN 1 ELSE platform_login_limits.attempts+1 END,
      started_at=CASE WHEN platform_login_limits.started_at < now()-interval '10 minutes' THEN now() ELSE platform_login_limits.started_at END
    RETURNING attempts`
  if (limit.attempts > 6) {
    await audit(db(), null, "Aanmeldlimiet", target, undefined, "Geweigerd")
    return "limited"
  }
  const user = z.email().safeParse(email).success
    ? await db().platform_users.findUnique({ where: { email } })
    : null
  const valid =
    Buffer.byteLength(password) <= 72 && (await bcrypt.compare(password, user?.password_hash ?? dummy))
  let step: bigint | null = null
  if (valid && user && !user.disabled_at && user.role === "superadmin") {
    step = verify(process.env.PLATFORM_JWT_SECRET, email, user.encrypted_totp_secret, code)
  }
  return db().$transaction(async (tx) => {
    if (user && step !== null) {
      const updated = await tx.platform_users.updateMany({
        where: {
          id: user.id,
          role: "superadmin",
          disabled_at: null,
          last_totp_step: { lt: step },
          password_hash: user.password_hash,
          encrypted_totp_secret: user.encrypted_totp_secret,
        },
        data: { last_totp_step: step },
      })
      if (updated.count) {
        const token = randomBytes(32).toString("base64url")
        await tx.platform_sessions.create({
          data: {
            user_id: user.id,
            token_hash: digest(token),
            expires_at: new Date(Date.now() + ttl * 1000),
          },
        })
        await tx.platform_login_limits.deleteMany({ where: { bucket } })
        await audit(tx, user.id, "Aangemeld", "Platform")
        return token
      }
    }
    await audit(tx, null, "Aanmeldpoging", target, undefined, "Geweigerd")
    return "invalid"
  })
}
