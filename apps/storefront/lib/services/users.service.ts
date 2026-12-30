import "server-only"

import bcrypt from "bcryptjs"
import { randomUUID } from "node:crypto"
import { decryptSecret, encryptSecret, hashSecret } from "@/lib/secrets"
import { getProfileCacheTtlMs } from "@/lib/cache-config"
import { query } from "@/lib/db"
import { getServerCachedValue, invalidateServerCache, setServerCachedValue } from "@/lib/server-cache"
import type { UserProfile } from "@/lib/types"
import type { EmployeeScope } from "@/lib/permissions"

interface UserRow {
  id: string
  name: string
  email: string
  phone: string | null
  role: "customer" | "employee" | "admin"
  scopes: EmployeeScope[]
  session_version: number
  email_verified: boolean
  newsletter_subscribed?: boolean
}

type AuthUserRow = UserRow & {
  password_hash: string
  email_verify_token: string | null
  email_verify_expires: string | null
  reset_token: string | null
  reset_expires: string | null
  two_factor_enabled?: boolean
  two_factor_secret?: string | null
}

export async function getUserById(userId: string) {
  const result = await query<UserRow>(
    `SELECT id, name, email, phone, role, scopes, session_version, email_verified
     FROM users
     WHERE id = $1
     LIMIT 1`,
    [userId]
  )

  return result.rows[0] ?? null
}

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

export type AdminCustomer = {
  id: string
  name: string
  email: string
  phone: string | null
  emailVerified: boolean
  newsletterSubscribed: boolean
  createdAt: string
  ordersCount: number
  totalSpent: number
  lastOrderAt: string | null
}

export type AdminEmployee = {
  id: string
  name: string
  email: string
  scopes: EmployeeScope[]
  role: "employee" | "admin"
  createdAt: string
}

export async function getAdminEmployees(): Promise<AdminEmployee[]> {
  const result = await query<{ id: string; name: string; email: string; scopes: EmployeeScope[]; role: "employee" | "admin"; created_at: string }>(
    `SELECT id, name, email, scopes, role, created_at FROM users WHERE role IN ('employee', 'admin') ORDER BY role, created_at DESC`
  )
  return result.rows.map((row) => ({ id: row.id, name: row.name, email: row.email, scopes: row.scopes, role: row.role, createdAt: row.created_at }))
}

export async function createEmployee(input: { name: string; email: string; role: "employee" | "admin"; scopes: EmployeeScope[] }) {
  const passwordHash = await bcrypt.hash(randomUUID(), 10)
  const result = await query<{ id: string }>(
    `INSERT INTO users (name, email, password_hash, role, scopes, email_verified)
     VALUES ($1, $2, $3, $4, $5, true) RETURNING id`,
    [input.name.trim(), input.email.toLowerCase().trim(), passwordHash, input.role, input.role === "employee" ? input.scopes : []]
  )
  return result.rows[0]
}

export async function updateEmployee(input: { id: string; name: string; email: string; role: "employee" | "admin"; scopes: EmployeeScope[]; actorId: string }) {
  if (input.id === input.actorId && input.role !== "admin") throw new Error("You cannot change your own admin role")
  if (input.role === "employee") {
    const current = await query<{ role: string }>(`SELECT role FROM users WHERE id = $1`, [input.id])
    if (current.rows[0]?.role === "admin") {
      const admins = await query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM users WHERE role = 'admin'`)
      if (Number(admins.rows[0]?.count) <= 1) throw new Error("The final administrator cannot be demoted")
    }
  }
  const result = await query<{ id: string }>(
    `UPDATE users SET name = $2, email = $3, role = $4, scopes = $5,
       session_version = session_version + 1, updated_at = NOW()
     WHERE id = $1 AND role IN ('employee', 'admin') RETURNING id`,
    [input.id, input.name.trim(), input.email.toLowerCase().trim(), input.role, input.role === "employee" ? input.scopes : []]
  )
  return result.rows[0] ?? null
}

export async function deleteEmployee(id: string, actorId: string) {
  if (id === actorId) throw new Error("You cannot delete your own account")
  const target = await query<{ role: string }>(`SELECT role FROM users WHERE id = $1`, [id])
  if (target.rows[0]?.role === "admin") {
    const admins = await query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM users WHERE role = 'admin'`)
    if (Number(admins.rows[0]?.count) <= 1) throw new Error("The final administrator cannot be deleted")
  }
  const result = await query<{ id: string }>(`DELETE FROM users WHERE id = $1 AND role IN ('employee', 'admin') RETURNING id`, [id])
  return Boolean(result.rows[0])
}

const PROFILE_CACHE_TTL_MS = getProfileCacheTtlMs()

export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  const cacheKey = `user-profile:${userId}`
  const cached = await getServerCachedValue<UserProfile | null>(cacheKey)
  if (cached !== undefined) return cached

  const userResult = await query<UserRow>(
    `SELECT id, name, email, phone, role, email_verified, newsletter_subscribed
     FROM users
     WHERE id = $1
     LIMIT 1`,
    [userId]
  )

  const user = userResult.rows[0]
  if (!user) {
    await setServerCachedValue(cacheKey, null, PROFILE_CACHE_TTL_MS)
    return null
  }

  const [addressResult, wishlistResult] = await Promise.all([
    query<AddressRow>(
      `SELECT id, label, name, street, city, state, zip, country, phone, is_default
       FROM addresses
       WHERE user_id = $1
       ORDER BY is_default DESC, created_at DESC`,
      [userId]
    ),
    query<{ product_id: string }>(`SELECT product_id FROM wishlists WHERE user_id = $1`, [userId]),
  ])

  const profile = {
    name: user.name,
    email: user.email,
    phone: user.phone ?? "",
    newsletterSubscribed: Boolean(user.newsletter_subscribed),
    addresses: addressResult.rows.map((a) => ({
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
    })),
    wishlistIds: wishlistResult.rows.map((w) => w.product_id),
  }
  await setServerCachedValue(cacheKey, profile, PROFILE_CACHE_TTL_MS)
  return profile
}

export async function updateUserProfile(
  userId: string,
  patch: { name: string; phone: string; newsletterSubscribed: boolean }
): Promise<{ name: string; email: string; phone: string; newsletterSubscribed: boolean }> {
  const params = [userId, patch.name.trim(), patch.phone || null, patch.newsletterSubscribed]
  let result

  try {
    result = await query<{ name: string; email: string; phone: string | null; newsletter_subscribed: boolean }>(
      `UPDATE users
       SET name = $2,
           phone = $3,
           newsletter_subscribed = $4,
           updated_at = NOW()
       WHERE id = $1
       RETURNING name, email, phone, newsletter_subscribed`,
      params
    )
  } catch (error: unknown) {
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "42703") {
      result = await query<{ name: string; email: string; phone: string | null; newsletter_subscribed: boolean }>(
        `UPDATE users
         SET name = $2,
             phone = $3,
             newsletter_subscribed = $4
         WHERE id = $1
         RETURNING name, email, phone, newsletter_subscribed`,
        params
      )
    } else {
      throw error
    }
  }

  const row = result.rows[0]
  if (!row) {
    throw new Error("Profile not found")
  }

  await invalidateServerCache(`user-profile:${userId}`)

  return {
    name: row.name,
    email: row.email,
    phone: row.phone ?? "",
    newsletterSubscribed: Boolean(row.newsletter_subscribed),
  }
}

export async function requestUserEmailChange(userId: string, email: string, token: string, expiresAt: Date) {
  const normalizedEmail = email.toLowerCase().trim()
  const conflict = await query<{ id: string }>(`SELECT id FROM users WHERE email = $1 AND id <> $2 LIMIT 1`, [normalizedEmail, userId])
  if (conflict.rows[0]) throw Object.assign(new Error("Email is already in use"), { code: "23505" })
  await query(
    `UPDATE users SET pending_email = $2, pending_email_token = $3, pending_email_expires = $4, updated_at = NOW() WHERE id = $1`,
    [userId, normalizedEmail, await hashSecret(token), expiresAt.toISOString()]
  )
}

export async function getUserByEmail(email: string) {
  const result = await query<AuthUserRow>(
    `SELECT id, name, email, phone, role, scopes, session_version, email_verified, password_hash,
            email_verify_token, email_verify_expires, reset_token, reset_expires
     FROM users
     WHERE email = $1
     LIMIT 1`,
    [email.toLowerCase().trim()]
  )

  return result.rows[0] ?? null
}

export async function getUserForLogin(email: string) {
  const result = await query<AuthUserRow>(
    `SELECT id, name, email, phone, role, scopes, session_version, email_verified, password_hash,
            email_verify_token, email_verify_expires, reset_token, reset_expires,
            two_factor_enabled, two_factor_secret
     FROM users
     WHERE email = $1
     LIMIT 1`,
    [email.toLowerCase().trim()]
  )

  const user = result.rows[0]
  if (user?.two_factor_secret) user.two_factor_secret = await decryptSecret(user.two_factor_secret)
  return user ?? null
}

export async function createCustomerUser(input: { name: string; email: string; passwordHash: string }) {
  const inserted = await query<{ id: string; email: string; name: string; role: "customer" }>(
    `INSERT INTO users (email, password_hash, name, role, email_verified)
     VALUES ($1, $2, $3, 'customer', false)
     RETURNING id, email, name, role`,
    [input.email.toLowerCase().trim(), input.passwordHash, input.name.trim()]
  )

  return inserted.rows[0]
}

export async function getUserTwoFactorState(userId: string) {
  const result = await query<{ email: string; two_factor_enabled: boolean; two_factor_secret: string | null }>(
    `SELECT email, two_factor_enabled, two_factor_secret
     FROM users
     WHERE id = $1
     LIMIT 1`,
    [userId]
  )

  const row = result.rows[0]
  if (row?.two_factor_secret) row.two_factor_secret = await decryptSecret(row.two_factor_secret)
  return row ?? null
}

export async function setUserTwoFactorSecret(userId: string, secret: string) {
  await query(
    `UPDATE users
     SET two_factor_secret = $2,
         two_factor_enabled = false
     WHERE id = $1`,
    [userId, await encryptSecret(secret)]
  )
}

export async function enableUserTwoFactor(userId: string) {
  await query(
    `UPDATE users
     SET two_factor_enabled = true
     WHERE id = $1`,
    [userId]
  )
}

export async function disableUserTwoFactor(userId: string) {
  await query(
    `UPDATE users
     SET two_factor_enabled = false,
         two_factor_secret = NULL
     WHERE id = $1`,
    [userId]
  )
}

export async function getOrCreatePendingCustomerByEmail(email: string, name?: string) {
  const normalizedEmail = email.toLowerCase().trim()
  const safeName = name?.trim() || "Customer"

  const existing = await query<UserRow>(
    `SELECT id, name, email, phone, role, email_verified
     FROM users
     WHERE email = $1
     LIMIT 1`,
    [normalizedEmail]
  )

  if (existing.rows[0]) {
    return {
      id: existing.rows[0].id,
      email: existing.rows[0].email,
      name: existing.rows[0].name,
      emailVerified: existing.rows[0].email_verified,
      created: false,
    }
  }

  const temporaryPasswordHash = await bcrypt.hash(randomUUID(), 10)

  try {
    const inserted = await query<{ id: string; email: string; name: string; email_verified: boolean }>(
      `INSERT INTO users (email, password_hash, name, role, email_verified)
       VALUES ($1, $2, $3, 'customer', false)
       RETURNING id, email, name, email_verified`,
      [normalizedEmail, temporaryPasswordHash, safeName]
    )

    return {
      id: inserted.rows[0].id,
      email: inserted.rows[0].email,
      name: inserted.rows[0].name,
      emailVerified: inserted.rows[0].email_verified,
      created: true,
    }
  } catch (error: unknown) {
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "23505") {
      const retry = await query<UserRow>(
        `SELECT id, name, email, phone, role, email_verified
         FROM users
         WHERE email = $1
         LIMIT 1`,
        [normalizedEmail]
      )

      if (retry.rows[0]) {
        return {
          id: retry.rows[0].id,
          email: retry.rows[0].email,
          name: retry.rows[0].name,
          emailVerified: retry.rows[0].email_verified,
          created: false,
        }
      }
    }

    throw error
  }
}

export async function subscribeEmailToNewsletter(email: string) {
  const normalizedEmail = email.toLowerCase().trim()
  const existing = await getUserByEmail(normalizedEmail)

  if (existing) {
    await query(
      `UPDATE users
       SET newsletter_subscribed = true,
           updated_at = NOW()
       WHERE id = $1`,
      [existing.id]
    )

    return {
      id: existing.id,
      email: existing.email,
      name: existing.name,
      created: false,
    }
  }

  const temporaryPasswordHash = await bcrypt.hash(randomUUID(), 10)
  const inserted = await query<{ id: string; email: string; name: string }>(
    `INSERT INTO users (email, password_hash, name, role, email_verified, newsletter_subscribed)
     VALUES ($1, $2, $3, 'customer', false, true)
     RETURNING id, email, name`,
    [normalizedEmail, temporaryPasswordHash, "Newsletter Subscriber"]
  )

  return {
    id: inserted.rows[0].id,
    email: inserted.rows[0].email,
    name: inserted.rows[0].name,
    created: true,
  }
}

export async function setVerificationToken(userId: string, token: string, expiresAt: Date) {
  await query(
    `UPDATE users
     SET email_verify_token = $2,
         email_verify_expires = $3,
         updated_at = NOW()
     WHERE id = $1`,
    [userId, await hashSecret(token), expiresAt.toISOString()]
  )
}

export async function verifyEmailByToken(token: string) {
  const emailChange = await query<{ id: string }>(
    `UPDATE users SET email = pending_email, email_verified = true, session_version = session_version + 1,
       pending_email = NULL, pending_email_token = NULL, pending_email_expires = NULL, updated_at = NOW()
     WHERE pending_email_token = $1 AND pending_email_expires > NOW() AND pending_email IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM users other WHERE other.email = users.pending_email AND other.id <> users.id)
     RETURNING id`,
    [await hashSecret(token)]
  )
  if (emailChange.rows[0]) return true

  const result = await query<{ id: string }>(
    `UPDATE users
     SET email_verified = true,
         email_verify_token = NULL,
         email_verify_expires = NULL,
         updated_at = NOW()
     WHERE email_verify_token = $1
       AND email_verify_expires IS NOT NULL
       AND email_verify_expires > NOW()
     RETURNING id`,
    [await hashSecret(token)]
  )

  return Boolean(result.rows[0])
}

export async function setResetToken(userId: string, token: string, expiresAt: Date) {
  await query(
    `UPDATE users
     SET reset_token = $2,
         reset_expires = $3,
         updated_at = NOW()
     WHERE id = $1`,
    [userId, await hashSecret(token), expiresAt.toISOString()]
  )
}

export async function clearResetToken(userId: string) {
  await query(
    `UPDATE users
     SET reset_token = NULL,
         reset_expires = NULL,
         updated_at = NOW()
     WHERE id = $1`,
    [userId]
  )
}

export async function resetPasswordByToken(token: string, passwordHash: string) {
  const result = await query<{ id: string }>(
    `UPDATE users
     SET password_hash = $2,
         email_verified = true,
         session_version = session_version + 1,
         reset_token = NULL,
         reset_expires = NULL,
         updated_at = NOW()
     WHERE reset_token = $1
       AND reset_expires IS NOT NULL
       AND reset_expires > NOW()
     RETURNING id`,
    [await hashSecret(token), passwordHash]
  )

  return Boolean(result.rows[0])
}

export async function getAdminCustomers(): Promise<AdminCustomer[]> {
  const result = await query<{
    id: string
    name: string
    email: string
    phone: string | null
    email_verified: boolean
    newsletter_subscribed: boolean
    created_at: string
    orders_count: string
    total_spent: string
    last_order_at: string | null
  }>(
    `SELECT
       u.id,
       u.name,
       u.email,
       u.phone,
       u.email_verified,
       u.newsletter_subscribed,
       u.created_at,
       COUNT(o.id)::text AS orders_count,
       COALESCE(SUM(o.total), 0)::text AS total_spent,
       MAX(o.created_at) AS last_order_at
     FROM users u
     LEFT JOIN orders o ON o.user_id = u.id
     WHERE u.role = 'customer'
     GROUP BY u.id, u.name, u.email, u.phone, u.email_verified, u.newsletter_subscribed, u.created_at
     ORDER BY u.created_at DESC`
  )

  return result.rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    emailVerified: row.email_verified,
    newsletterSubscribed: row.newsletter_subscribed,
    createdAt: row.created_at,
    ordersCount: Number(row.orders_count || 0),
    totalSpent: Number(row.total_spent || 0),
    lastOrderAt: row.last_order_at,
  }))
}

export async function deleteCustomer(userId: string) {
  const result = await query<{ id: string }>(
    `DELETE FROM users
     WHERE id = $1 AND role = 'customer'
       AND NOT EXISTS (SELECT 1 FROM orders WHERE orders.user_id = users.id)
     RETURNING id`,
    [userId]
  )
  return Boolean(result.rows[0])
}

export async function createInvitedCustomer(input: { name: string; email: string }) {
  const passwordHash = await bcrypt.hash(randomUUID(), 10)
  const result = await query<{ id: string; name: string; email: string }>(
    `INSERT INTO users (name, email, password_hash, role, email_verified)
     VALUES ($1, $2, $3, 'customer', true) RETURNING id, name, email`,
    [input.name.trim(), input.email.toLowerCase().trim(), passwordHash]
  )
  return result.rows[0]
}
