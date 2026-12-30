import "server-only"

import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { SignJWT, jwtVerify } from "jose"
import { getUserById } from "@/lib/services/users.service"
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

interface SessionToken extends SessionUser {
  sub: string
  exp: number
}

const SESSION_COOKIE = "store_session"
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7

function isLocalHost(hostname: string) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1"
}

function shouldUseSecureCookies(request?: Request) {
  if (!request) {
    return process.env.NODE_ENV === "production"
  }

  try {
    const forwardedProto = request.headers.get("x-forwarded-proto")
    if (forwardedProto) {
      const proto = forwardedProto.split(",")[0]?.trim()
      if (proto === "https") return true
      if (proto === "http") return false
    }

    const url = new URL(request.url)
    if (isLocalHost(url.hostname)) return false
    return url.protocol === "https:"
  } catch {
    return process.env.NODE_ENV === "production"
  }
}

function getJwtSecret() {
  const secret = process.env.JWT_SECRET
  if (!secret) {
    throw new Error("JWT_SECRET is not set")
  }
  return new TextEncoder().encode(secret)
}

export async function signSessionToken(user: SessionUser) {
  return new SignJWT({
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    scopes: user.scopes,
    ver: user.sessionVersion,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(getJwtSecret())
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), {
      algorithms: ["HS256"],
    })

    const session = payload as unknown as SessionToken
    if (!session.sub || !session.email || !session.role || !session.name || !Number.isInteger(payload.ver)) {
      return null
    }

    return {
      id: session.sub,
      email: session.email,
      name: session.name,
      role: session.role,
      scopes: Array.isArray(payload.scopes) ? payload.scopes as EmployeeScope[] : [],
      sessionVersion: Number(payload.ver),
    }
  } catch {
    return null
  }
}

export async function getSessionUser() {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value
  if (!token) return null

  const sessionUser = await verifySessionToken(token)
  if (!sessionUser) return null

  const user = await getUserById(sessionUser.id)
  if (!user || user.session_version !== sessionUser.sessionVersion) return null

  const result = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    scopes: user.scopes,
    sessionVersion: user.session_version,
  }
  return result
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
