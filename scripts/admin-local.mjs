import { readFileSync } from "node:fs"
import { parseEnv } from "node:util"
import { randomBytes } from "node:crypto"
import bcrypt from "bcryptjs"
import QRCode from "qrcode"
import { z } from "zod"
import { enroll } from "../apps/platform/lib/otp.mjs"
import { connect, localConfig } from "./platform-local.mjs"

if (!process.stdout.isTTY) throw Error("Gebruik een privéterminal. Aanmeldgegevens worden eenmalig getoond.")
const email = z.email().parse((process.argv[2] || "admin@example.test").trim().toLowerCase())
const { url } = localConfig()
const settings = parseEnv(readFileSync("apps/platform/.env.local", "utf8"))
if (settings.PLATFORM_DATABASE_URL !== url("platform_dev")) throw Error("Alleen platform_dev toegestaan")
const db = await connect(url("platform_dev"))
try {
  const password = randomBytes(20).toString("base64url")
  const { otp, encrypted } = enroll(settings.PLATFORM_JWT_SECRET, email)
  const qr = await QRCode.toString(otp.toString(), { type: "terminal", small: true })
  await db.query("BEGIN")
  const row = await db.query(
    "INSERT INTO platform_users(email,password_hash,encrypted_totp_secret) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id",
    [email, await bcrypt.hash(password, 12), encrypted],
  )
  if (!row.rowCount) throw Error("Account bestaat al. Bestaande gegevens blijven behouden.")
  await db.query(
    "INSERT INTO audit_logs(actor_id,action,target,result) VALUES($1,'Beheerder aangemaakt','Lokale terminal','Geslaagd')",
    [row.rows[0].id],
  )
  await db.query("COMMIT")
  console.log("Scan met je authenticator en bewaar het wachtwoord veilig.\n" + qr)
  console.log(email, "\nWachtwoord:", password, "\nhttp://admin.localhost:3001/login")
} finally {
  await db.end()
}
