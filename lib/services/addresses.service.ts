import "server-only"

import { query } from "@/lib/db"
import { getServerCachedValue, invalidateServerCache, setServerCachedValue } from "@/lib/server-cache"
import type { Address } from "@/lib/types"

interface AddressRow {
  id: string
  label: string
  name: string
  street: string
  city: string
  state: string
  zip: string
  country: string
  phone: string
  is_default: boolean
}

export async function getUserAddresses(userId: string): Promise<Address[]> {
  const cacheKey = `user-addresses:${userId}`
  const cached = getServerCachedValue<Address[]>(cacheKey)
  if (cached) return cached

  const result = await query<AddressRow>(
    `SELECT id, label, name, street, city, state, zip, country, phone, is_default
     FROM addresses
     WHERE user_id = $1
     ORDER BY is_default DESC, created_at DESC`,
    [userId]
  )

  const addresses = result.rows.map((a) => ({
    id: a.id,
    label: a.label,
    name: a.name,
    street: a.street,
    city: a.city,
    state: a.state,
    zip: a.zip,
    country: a.country,
    phone: a.phone,
    isDefault: a.is_default,
  }))

  setServerCachedValue(cacheKey, addresses, 60_000)
  return addresses
}

export async function addUserAddress(userId: string, address: Omit<Address, "id">): Promise<void> {
  if (address.isDefault) {
    await query(`UPDATE addresses SET is_default = false WHERE user_id = $1`, [userId])
  }

  await query(
    `INSERT INTO addresses (user_id, label, name, street, city, state, zip, country, phone, is_default)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      userId,
      address.label,
      address.name,
      address.street,
      address.city,
      address.state,
      address.zip,
      address.country,
      address.phone,
      address.isDefault,
    ]
  )
  invalidateServerCache(`user-addresses:${userId}`)
  invalidateServerCache(`user-profile:${userId}`)
}

export async function updateUserAddress(userId: string, address: Address): Promise<void> {
  await query(
    `UPDATE addresses
     SET label = $3,
         name = $4,
         street = $5,
         city = $6,
         state = $7,
         zip = $8,
         country = $9,
         phone = $10,
         is_default = $11,
         updated_at = NOW()
     WHERE id = $1 AND user_id = $2`,
    [
      address.id,
      userId,
      address.label,
      address.name,
      address.street,
      address.city,
      address.state,
      address.zip,
      address.country,
      address.phone,
      address.isDefault,
    ]
  )

  if (address.isDefault) {
    await query(`UPDATE addresses SET is_default = false WHERE user_id = $1 AND id != $2`, [userId, address.id])
  }
  invalidateServerCache(`user-addresses:${userId}`)
  invalidateServerCache(`user-profile:${userId}`)
}

export async function deleteUserAddress(userId: string, addressId: string): Promise<void> {
  await query(`DELETE FROM addresses WHERE id = $1 AND user_id = $2`, [addressId, userId])
  invalidateServerCache(`user-addresses:${userId}`)
  invalidateServerCache(`user-profile:${userId}`)
}
