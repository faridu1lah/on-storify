import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { clearSessionCookie, getSessionUser } from "@/lib/auth"

export async function GET(request: Request) {
  const user = await getSessionUser()
  const response = NextResponse.json({ user })

  if (!user) {
    const cookieStore = await cookies()
    if (cookieStore.get("store_session")) {
      clearSessionCookie(response, request)
    }
  }

  return response
}
