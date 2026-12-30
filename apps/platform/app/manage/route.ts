import { NextResponse } from "next/server"
import { z } from "zod"
import { session, login, cookie, ttl } from "@/lib/auth"
import { db, audit } from "@/lib/db"
import { change, Invalid } from "@/lib/shops"

export async function POST(request: Request) {
  const origin = request.headers.get("origin")
  if (!origin || new URL(origin).host !== request.headers.get("host"))
    return new Response(null, { status: 403 })
  const go = (path: string) => NextResponse.redirect(new URL(path, origin), 303)
  const form = await request.formData()
  const action = form.get("action")
  if (action === "login") {
    const token = await login(form)
    if (token === "invalid" || token === "limited") return go("/login?error=" + token)
    const response = go("/")
    response.cookies.set(cookie, token, {
      httpOnly: true,
      secure: origin.startsWith("https:"),
      sameSite: "strict",
      path: "/",
      maxAge: ttl,
    })
    return response
  }
  const current = await session()
  if (!current) return go("/login")
  const actor = current.user_id
  if (action === "logout" || action === "revoke") {
    await db().$transaction(async (tx) => {
      await tx.platform_sessions.updateMany({
        where: { user_id: actor, revoked_at: null, ...(action === "logout" ? { id: current.id } : {}) },
        data: { revoked_at: new Date() },
      })
      await audit(tx, actor, action === "logout" ? "Afgemeld" : "Alle sessies ingetrokken", "Platform")
    })
    const response = go("/login")
    response.cookies.delete(cookie)
    return response
  }
  try {
    const id = await db().$transaction((tx) => change(tx, actor, form))
    return go("/webshops/" + id + "?saved=1")
  } catch (error) {
    const code =
      error instanceof z.ZodError || error instanceof Invalid
        ? "invalid"
        : (error as { code?: string })?.code === "P2002"
          ? "duplicate"
          : "failed"
    await audit(db(), actor, "Wijziging geweigerd", code, undefined, "Geweigerd")
    const id = z.uuid().safeParse(form.get("id"))
    return go(
      (action === "create" ? "/webshops/nieuw" : id.success ? "/webshops/" + id.data : "/webshops") +
        "?error=" +
        code,
    )
  }
}
