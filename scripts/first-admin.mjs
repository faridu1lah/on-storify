import { randomBytes } from "node:crypto"
import bcrypt from "bcryptjs"
import { z } from "zod"
import { enroll, verify } from "../apps/platform/lib/otp.mjs"
import { inspect, SetupError } from "./platform-provision.mjs"

async function checkEmpty(db, email) {
  const existing = await db.query(
    "SELECT FROM public.platform_users WHERE role='superadmin' OR email=$1 LIMIT 1",
    [email],
  )
  if (existing.rowCount) throw new SetupError("Superadmin of e-mailadres bestaat al. Geen wijzigingen.")
}

export async function firstAdmin(db, url, master, email, confirm) {
  if (!z.email().safeParse(email).success || email !== email.toLowerCase())
    throw new SetupError("Ongeldig e-mailadres.")
  if (!master || master.length < 32 || master.trim() !== master)
    throw new SetupError("Gebruik dezelfde PLATFORM_JWT_SECRET als in Vercel, minimaal 32 tekens.")
  await inspect(db, url, true)
  await checkEmpty(db, email)
  const password = randomBytes(24).toString("base64url")
  const { otp, encrypted } = enroll(master, email)
  const code = await confirm(otp.toString(), password)
  const step = verify(master, email, encrypted, code)
  if (step === null) throw new SetupError("Ongeldige 2FA-code. Verwijder de nieuwe QR-inschrijving en probeer opnieuw.")
  const hash = await bcrypt.hash(password, 12)
  await db.query("BEGIN")
  try {
    await db.query("SET LOCAL lock_timeout = '5s'")
    await db.query("LOCK TABLE public.platform_users IN SHARE ROW EXCLUSIVE MODE")
    await checkEmpty(db, email)
    const result = await db.query(
      "INSERT INTO public.platform_users(email,password_hash,role,encrypted_totp_secret,last_totp_step) VALUES($1,$2,'superadmin',$3,$4) RETURNING id",
      [email, hash, encrypted, step],
    )
    await db.query(
      "INSERT INTO public.audit_logs(actor_id,action,target,result) VALUES($1,'Beheerder aangemaakt','Neon-terminal','Geslaagd')",
      [result.rows[0].id],
    )
    await db.query("COMMIT")
  } catch (error) {
    await db.query("ROLLBACK")
    throw error
  }
}
