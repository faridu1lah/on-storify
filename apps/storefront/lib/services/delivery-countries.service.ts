import "server-only"

import { query } from "@/lib/db"

export const DEFAULT_DELIVERY_COUNTRIES = ["BE", "NL"] as const

const COUNTRY_ALIAS_MAP: Record<string, string> = {
  BE: "BE",
  BELGIUM: "BE",
  BELGIE: "BE",
  BELGIQUE: "BE",
  NL: "NL",
  NETHERLANDS: "NL",
  NEDERLAND: "NL",
  "THE NETHERLANDS": "NL",
}

const COUNTRY_LABELS: Record<string, string> = {
  BE: "Belgium",
  NL: "Netherlands",
}

export function normalizeCountryCode(input: string): string {
  const normalized = input.trim().toUpperCase()
  if (!normalized) return ""
  return COUNTRY_ALIAS_MAP[normalized] ?? normalized
}

export function getCountryLabel(input: string): string {
  const code = normalizeCountryCode(input)
  return COUNTRY_LABELS[code] ?? code
}

function sanitizeDeliveryCountries(values: string[] | null | undefined): string[] {
  const source = Array.isArray(values) ? values : []
  const normalized = source
    .map((value) => normalizeCountryCode(value))
    .filter((value) => /^[A-Z]{2}$/.test(value))

  const unique = Array.from(new Set(normalized))
  return unique.length > 0 ? unique : [...DEFAULT_DELIVERY_COUNTRIES]
}

export async function getShopDeliveryCountries(): Promise<string[]> {
  try {
    const result = await query<{ delivery_countries: string[] | null }>(
      `SELECT delivery_countries
       FROM company
       ORDER BY updated_at DESC
       LIMIT 1`
    )

    return sanitizeDeliveryCountries(result.rows[0]?.delivery_countries)
  } catch {
    return [...DEFAULT_DELIVERY_COUNTRIES]
  }
}

export function isCountryDeliverable(input: string, allowedCountries: string[]) {
  const normalized = normalizeCountryCode(input)
  if (!normalized || !/^[A-Z]{2}$/.test(normalized)) return false
  return allowedCountries.includes(normalized)
}
