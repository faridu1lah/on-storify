import { createHmac, randomBytes } from "node:crypto"

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"

function base32Encode(buffer: Buffer) {
  let bits = 0
  let value = 0
  let output = ""

  for (const byte of buffer) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31]
  }

  return output
}

function base32Decode(input: string) {
  const clean = input.toUpperCase().replace(/=+$/g, "").replace(/[^A-Z2-7]/g, "")
  let bits = 0
  let value = 0
  const bytes: number[] = []

  for (const char of clean) {
    const index = BASE32_ALPHABET.indexOf(char)
    if (index === -1) continue
    value = (value << 5) | index
    bits += 5
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }

  return Buffer.from(bytes)
}

function leftPad(value: string, targetLength: number, char = "0") {
  if (value.length >= targetLength) return value
  return char.repeat(targetLength - value.length) + value
}

function hotp(secret: string, counter: number, digits = 6) {
  const key = base32Decode(secret)
  const buffer = Buffer.alloc(8)
  const high = Math.floor(counter / 0x100000000)
  const low = counter % 0x100000000
  buffer.writeUInt32BE(high >>> 0, 0)
  buffer.writeUInt32BE(low >>> 0, 4)

  const hmac = createHmac("sha1", key).update(buffer).digest()
  const offset = hmac[hmac.length - 1] & 0x0f
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff)

  return leftPad(String(code % 10 ** digits), digits)
}

export function generateTotpSecret() {
  return base32Encode(randomBytes(20))
}

export function buildOtpAuthUrl(secret: string, accountLabel: string, issuer: string) {
  const label = encodeURIComponent(`${issuer}:${accountLabel}`)
  const query = new URLSearchParams({
    secret,
    issuer,
    algorithm: "SHA1",
    digits: "6",
    period: "30",
  })
  return `otpauth://totp/${label}?${query.toString()}`
}

export function normalizeTotpCode(code: string) {
  return code.replace(/\s+/g, "").trim()
}

export function verifyTotpCode(secret: string, code: string, window = 1, periodSeconds = 30) {
  const normalized = normalizeTotpCode(code)
  if (!/^\d{6}$/.test(normalized)) return false

  const nowCounter = Math.floor(Date.now() / 1000 / periodSeconds)
  for (let offset = -window; offset <= window; offset += 1) {
    if (hotp(secret, nowCounter + offset, 6) === normalized) {
      return true
    }
  }

  return false
}
