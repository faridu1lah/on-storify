import "server-only"

import { query, getPool } from "@/lib/db"
import type { PoolClient } from "pg"
import { getCountryLabel } from "@/lib/services/delivery-countries.service"
import { setupDestination, type SetupRate } from "@/lib/setup-shipping"
import { getServerCachedValue, invalidateServerCache, invalidateServerCacheByPrefix, setServerCachedValue } from "@/lib/server-cache"
import { roundCurrency } from "@/lib/services/shared/currency"

interface ShippingRuleRow {
  id: string
  name: string
  country_code: string | null
  state_code: string | null
  min_total: number | null
  max_total: number | null
  cost: number
  is_active: boolean
  sort_order: number
  created_at?: string
  updated_at?: string
}

export type AdminShippingRule = {
  id: string
  name: string
  countryCode: string | null
  stateCode: string | null
  minTotal: number | null
  maxTotal: number | null
  cost: number
  isActive: boolean
  sortOrder: number
  createdAt: string | null
  updatedAt: string | null
}

export type ShippingRuleInput = {
  id?: string
  name: string
  countryCode?: string | null
  stateCode?: string | null
  minTotal?: number | null
  maxTotal?: number | null
  cost: number
  isActive: boolean
  sortOrder: number
}

async function getAdminShippingRulesUncached(client?: PoolClient): Promise<AdminShippingRule[]> {
  const sql = `SELECT id, name, country_code, state_code, min_total, max_total, cost, is_active, sort_order, created_at, updated_at
     FROM shipping_rules
     ORDER BY sort_order ASC, created_at DESC`
  const result = client ? await client.query<ShippingRuleRow>(sql) : await query<ShippingRuleRow>(sql)

  const rules = result.rows.map((row) => ({
    id: row.id,
    name: row.name,
    countryCode: row.country_code,
    stateCode: row.state_code,
    minTotal: row.min_total == null ? null : Number(row.min_total),
    maxTotal: row.max_total == null ? null : Number(row.max_total),
    cost: Number(row.cost),
    isActive: row.is_active,
    sortOrder: row.sort_order,
    createdAt: row.created_at ?? null,
    updatedAt: row.updated_at ?? null,
  }))
  return rules
}

export async function getAdminShippingRules(options?: { fresh?: boolean }): Promise<AdminShippingRule[]> {
  if (options?.fresh) {
    return getAdminShippingRulesUncached()
  }

  const cached = await getServerCachedValue<AdminShippingRule[]>("admin-shipping-rules")
  if (cached) return cached

  const rules = await getAdminShippingRulesUncached()
  await setServerCachedValue("admin-shipping-rules", rules, 60_000)
  return rules
}

export async function createShippingRule(input: ShippingRuleInput): Promise<string> {
  const result = await query<{ id: string }>(
    `INSERT INTO shipping_rules (name, country_code, state_code, min_total, max_total, cost, is_active, sort_order)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [
      input.name.trim(),
      input.countryCode?.trim().toUpperCase() || null,
      input.stateCode?.trim().toUpperCase() || null,
      input.minTotal ?? null,
      input.maxTotal ?? null,
      input.cost,
      input.isActive,
      input.sortOrder,
    ]
  )

  await invalidateServerCache("admin-shipping-rules")
  await invalidateServerCacheByPrefix("shipping-rule-evaluation:")
  return result.rows[0].id
}

export async function updateShippingRule(input: ShippingRuleInput & { id: string }): Promise<void> {
  await query(
    `UPDATE shipping_rules
     SET name = $2,
         country_code = $3,
         state_code = $4,
         min_total = $5,
         max_total = $6,
         cost = $7,
         is_active = $8,
         sort_order = $9,
         updated_at = NOW()
     WHERE id = $1`,
    [
      input.id,
      input.name.trim(),
      input.countryCode?.trim().toUpperCase() || null,
      input.stateCode?.trim().toUpperCase() || null,
      input.minTotal ?? null,
      input.maxTotal ?? null,
      input.cost,
      input.isActive,
      input.sortOrder,
    ]
  )
  await invalidateServerCache("admin-shipping-rules")
  await invalidateServerCacheByPrefix("shipping-rule-evaluation:")
}

export async function deleteShippingRule(id: string): Promise<void> {
  await query(`DELETE FROM shipping_rules WHERE id = $1`, [id])
  await invalidateServerCache("admin-shipping-rules")
  await invalidateServerCacheByPrefix("shipping-rule-evaluation:")
}

export async function evaluateShippingCost(country: string, state: string, subtotal: number) {
  const countryCode = country.trim().toUpperCase() || null
  const stateCode = state.trim().toUpperCase() || null
  const safeSubtotal = roundCurrency(subtotal)
  const cacheKey = `shipping-rule-evaluation:${countryCode ?? "ALL"}:${stateCode ?? "ALL"}:${safeSubtotal}`
  const cached = await getServerCachedValue<{ cost: number; ruleId: string | null; ruleName: string; freeShippingAt: number | null }>(cacheKey)
  if (cached) return cached

  const result = await query<ShippingRuleRow>(
    `SELECT id, name, country_code, state_code, min_total, max_total, cost, is_active, sort_order
     FROM shipping_rules
     WHERE is_active = true
       AND (country_code IS NULL OR country_code = $1)
       AND (state_code IS NULL OR state_code = $2)
     ORDER BY
       (CASE WHEN country_code IS NULL THEN 0 ELSE 1 END) DESC,
       (CASE WHEN state_code IS NULL THEN 0 ELSE 1 END) DESC,
       sort_order ASC,
       created_at ASC`,
    [countryCode, stateCode]
  )

  // Check each destination's tiers before falling back to a broader region.
  const scopes = new Map<string, ShippingRuleRow[]>()
  for (const row of result.rows) {
    const key = JSON.stringify([row.country_code, row.state_code])
    const rules = scopes.get(key)
    if (rules) rules.push(row)
    else scopes.set(key, [row])
  }

  function rateAt(amount: number) {
    for (const rules of scopes.values()) {
      const rule = rules.find(row =>
        (row.min_total == null || Number(row.min_total) <= amount) &&
        (row.max_total == null || Number(row.max_total) >= amount)
      )
      if (rule) return { cost: roundCurrency(Number(rule.cost)), ruleId: rule.id, ruleName: rule.name }
      if (rules.every(row => row.max_total != null && Number(row.max_total) < amount)) {
        return { cost: 0, ruleId: null, ruleName: "Free shipping" }
      }
    }
    return null
  }

  const rate = rateAt(safeSubtotal)
  if (rate && Number.isFinite(rate.cost) && rate.cost >= 0) {
    // A rate can change only at a minimum or one cent after an inclusive maximum.
    const boundaries = new Set<number>()
    for (const row of result.rows) {
      if (row.min_total != null) boundaries.add(Number(row.min_total))
      if (row.max_total != null) boundaries.add(roundCurrency(Number(row.max_total) + 0.01))
    }
    const freeShippingAt = rate.cost === 0 ? 0 : [...boundaries]
      .filter(amount => amount > safeSubtotal)
      .sort((a, b) => a - b)
      .find(amount => rateAt(amount)?.cost === 0) ?? null
    const value = { ...rate, freeShippingAt }
    await setServerCachedValue(cacheKey, value, 60_000)
    return value
  }
  throw new Error("Shipping unavailable")
}

export async function saveSetupShipping(countries: string[], rates: SetupRate[]) {
  const client = await getPool().connect()
  try {
    await client.query("BEGIN")
    await client.query("LOCK TABLE shipping_rules IN SHARE ROW EXCLUSIVE MODE")
    const rules = await getAdminShippingRulesUncached(client)
    const changes = new Map(rates.map(rate => [rate.country, rate]))
    if (changes.size !== rates.length || rates.some(rate => !countries.includes(rate.country))) {
      throw new Error("Invalid shipping destinations")
    }
    for (const country of new Set(countries)) {
      const rate = changes.get(country)
      const { basic, advanced, covered } = setupDestination(rules, country)
      if (!rate) {
        if (!covered) throw new Error("Missing shipping rate")
        continue
      }
      if (advanced) throw new Error("Existing shipping tiers must be edited in Shipping")
      if (basic) {
        if (basic.cost === rate.cost && basic.maxTotal === rate.maxTotal) continue
        await client.query("UPDATE shipping_rules SET cost=$2, max_total=$3, updated_at=NOW() WHERE id=$1",
          [basic.id, rate.cost, rate.maxTotal])
      } else {
        await client.query("INSERT INTO shipping_rules (name, country_code, cost, max_total) VALUES ($1,$2,$3,$4)",
          [getCountryLabel(country), country, rate.cost, rate.maxTotal])
      }
    }
    await client.query("COMMIT")
    await invalidateServerCache("admin-shipping-rules")
    await invalidateServerCacheByPrefix("shipping-rule-evaluation:")
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }
}
