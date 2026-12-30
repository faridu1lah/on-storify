import { randomBytes } from "node:crypto"

export function generateToken(bytes = 32) {
  return randomBytes(bytes).toString("hex")
}

export function futureDate(minutes: number) {
  return new Date(Date.now() + minutes * 60 * 1000)
}
