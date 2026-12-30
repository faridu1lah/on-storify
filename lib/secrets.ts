import "server-only"

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto"

const ENCRYPTED_PREFIX = "enc:v1:"
const HASH_PREFIX = "sha256:"

function encryptionKey() {
  const secret = process.env.DATA_ENCRYPTION_KEY?.trim() || process.env.JWT_SECRET?.trim()
  if (!secret || secret.length < 32) throw new Error("DATA_ENCRYPTION_KEY or JWT_SECRET must be at least 32 characters")
  return createHash("sha256").update(secret).digest()
}

export function hashSecret(value: string) {
  return HASH_PREFIX + createHash("sha256").update(value).digest("hex")
}

export function encryptSecret(value: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv)
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()
  return ENCRYPTED_PREFIX + Buffer.concat([iv, tag, ciphertext]).toString("base64url")
}

export function decryptSecret(value: string) {
  if (!value.startsWith(ENCRYPTED_PREFIX)) throw new Error("Unencrypted secret rejected")
  const payload = Buffer.from(value.slice(ENCRYPTED_PREFIX.length), "base64url")
  if (payload.length < 29) throw new Error("Invalid encrypted secret")
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), payload.subarray(0, 12))
  decipher.setAuthTag(payload.subarray(12, 28))
  return Buffer.concat([decipher.update(payload.subarray(28)), decipher.final()]).toString("utf8")
}
