import { z } from "zod"
import type { AdminShippingRule } from "@/lib/services/shipping-rules.service"

const amount = z.number().min(0).max(99999999.99).multipleOf(0.01)
export const setupRateSchema = z.object({
  country: z.string().regex(/^[A-Z]{2}$/),
  cost: amount,
  maxTotal: amount.nullable(),
})
export type SetupRate = z.infer<typeof setupRateSchema>

export function setupDestination(rules: AdminShippingRule[], country: string) {
  const active = rules.filter(rule => rule.isActive && !rule.stateCode)
  const local = active.filter(rule => rule.countryCode === country)
  const fallback = active.some(rule => !rule.countryCode && !rule.minTotal)
  const basic = local.length === 1 && !local[0].minTotal ? local[0] : null
  return {
    basic,
    advanced: local.length > 0 && !basic,
    covered: fallback || local.some(rule => !rule.minTotal),
  }
}
