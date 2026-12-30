import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto"
import { Secret, TOTP } from "otpauth"

function key(master) {
  if (!master || master.length < 32) throw Error("Platform key missing")
  return hkdfSync("sha256", master, "on-storify", "platform-totp-v1", 32)
}

export function enroll(master, email) {
  const otp = new TOTP({ issuer: "On-Storify", label: email, secret: new Secret({ size: 20 }) })
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key(master), iv)
  cipher.setAAD(Buffer.from(email))
  const encrypted = Buffer.concat([iv, cipher.update(otp.secret.base32), cipher.final(), cipher.getAuthTag()])
  return { otp, encrypted: "v1:" + encrypted.toString("base64url") }
}

export function verify(master, email, encrypted, token) {
  if (!encrypted?.startsWith("v1:") || !/^\d{6}$/.test(token)) return null
  const b = Buffer.from(encrypted.slice(3), "base64url")
  const cipher = createDecipheriv("aes-256-gcm", key(master), b.subarray(0, 12))
  cipher.setAAD(Buffer.from(email))
  cipher.setAuthTag(b.subarray(-16))
  const secret = Buffer.concat([cipher.update(b.subarray(12, -16)), cipher.final()]).toString()
  const timestamp = Date.now()
  const delta = new TOTP({ secret }).validate({ token, timestamp, window: 1 })
  return delta === null ? null : BigInt(Math.floor(timestamp / 30000) + delta)
}
