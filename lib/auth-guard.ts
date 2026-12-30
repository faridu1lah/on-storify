import { NextResponse } from "next/server"
import { getSessionUser, type AppRole } from "@/lib/auth"
import { hasScope, type EmployeeScope } from "@/lib/permissions"

export async function requireUser() {
  const user = await getSessionUser()
  if (!user) {
    return { user: null, error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  }

  return { user, error: null }
}

export async function requireScope(scope: EmployeeScope) {
  const user = await getSessionUser()
  if (!user) return { user: null, error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  if (!hasScope(user, scope)) return { user: null, error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) }
  return { user, error: null }
}

export async function requireAnyScope(scopes: EmployeeScope[]) {
  const user = await getSessionUser()
  if (!user) return { user: null, error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  if (!scopes.some((scope) => hasScope(user, scope))) return { user: null, error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) }
  return { user, error: null }
}

export async function requireRole(role: AppRole) {
  const user = await getSessionUser()
  if (!user) {
    return { user: null, error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  }

  if (user.role !== role) {
    return { user: null, error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) }
  }

  return { user, error: null }
}
