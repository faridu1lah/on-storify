import "server-only"

import { randomUUID } from "node:crypto"
import { shopHost } from "./shop-host"
import { query, tenantId } from "@/lib/db"
import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { SignJWT, jwtVerify } from "jose"

import type { EmployeeScope } from "@/lib/permissions"

export type AppRole = "customer" | "employee" | "admin"

export interface SessionUser {
  id: string
  email: string
  name: string
  role: AppRole
  scopes: EmployeeScope[]
  sessionVersion: number
}

const SESSION_COOKIE = "store_session"
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7

function shouldUseSecureCookies(request?: Request) {
  return request ? !shopHost(request.headers.get("host")).local : true
}

function getJwtSecret() {
  const secret = process.env.STOREFRONT_JWT_SECRET || process.env.JWT_SECRET
  if (!secret || secret.length < 32 || secret === process.env.PLATFORM_JWT_SECRET)
    throw Error("Invalid storefront signing key")
  return new TextEncoder().encode(secret)
}

export async function signSessionToken(user: SessionUser) {
  const sid = randomUUID()
  const exp = Math.floor(Date.now()/1000) + SESSION_TTL_SECONDS
  const token = await new SignJWT({ tenant: await tenantId(), role: user.role, ver: user.sessionVersion })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(user.id).setJti(sid).setIssuedAt().setExpirationTime(exp)
    .setAudience("storefront").sign(getJwtSecret())
  await query("DELETE FROM shop_sessions WHERE expires_at <= now()")
  await query("INSERT INTO shop_sessions(id,user_id,expires_at) VALUES($1,$2,to_timestamp($3))",[sid,user.id,exp])
  return token
}

export async function sessionClaims(token: string, tenant: string) {
  try {
    const {payload} = await jwtVerify(token,getJwtSecret(),{
      algorithms:["HS256"], audience:"storefront", requiredClaims:["jti","sub","exp","iat","tenant","role","ver"],
    })
    if (payload.tenant !== tenant || !payload.jti || !payload.sub || !Number.isInteger(payload.ver)) return null
    return payload
  } catch { return null }
}

export const sessionSql = `SELECT u.id,u.email,u.name,u.role,u.scopes,u.session_version AS "sessionVersion"
  FROM shop_sessions s JOIN users u ON u.id=s.user_id
  WHERE s.id=$1 AND s.user_id=$2 AND s.expires_at>now() AND u.role=$3 AND u.session_version=$4`

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  const claims = await sessionClaims(token,await tenantId())
  if (!claims) return null
  return (await query<SessionUser>(sessionSql,[claims.jti,claims.sub,claims.role,claims.ver])).rows[0] ?? null
}

export async function getSessionUser() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  return token ? verifySessionToken(token) : null
}

export async function revokeSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  if (!token) return
  const claims = await sessionClaims(token,await tenantId())
  if (claims) await query("DELETE FROM shop_sessions WHERE id=$1 AND user_id=$2",[claims.jti,claims.sub])
}

export function setSessionCookie(response: NextResponse, token: string, request?: Request) {
  response.cookies.set({
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookies(request),
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  })
}

export function clearSessionCookie(response: NextResponse, request?: Request) {
  response.cookies.set({
    name: SESSION_COOKIE,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookies(request),
    path: "/",
    maxAge: 0,
  })
}

export function canAccessRole(required: AppRole, actual: AppRole) {
  return required === actual
}
