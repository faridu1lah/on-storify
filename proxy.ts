import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { normalizeShopOrigin } from "@/lib/shop-origin"
import { jwtVerify } from "jose"

const PRIMARY_SESSION_COOKIE = "store_session"

async function getSession(request: NextRequest) {
  const token = request.cookies.get(PRIMARY_SESSION_COOKIE)?.value
  if (!token || !process.env.JWT_SECRET) return null

  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(process.env.JWT_SECRET))
    return payload as { role?: string; scopes?: string[] }
  } catch {
    return null
  }
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const isAccountPath = pathname.startsWith("/account") || pathname.startsWith("/api/account")
  const isAdminPath = pathname.startsWith("/admin") || pathname.startsWith("/api/admin")
  const isGuestCheckoutApi =
    pathname === "/api/account/checkout" || pathname === "/api/account/shipping-quote"

  const isUnsafeApiRequest = pathname.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(request.method)
  if (isUnsafeApiRequest && (isAccountPath || isAdminPath)) {
    const origin = request.headers.get("origin")
    // Validate the current browser origin, including during setup and domain changes.
    // The request host is never used for links in emails or payment callbacks.
    const host = request.headers.get("host") || request.nextUrl.host
    const protocol = request.nextUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https" ? "https:" : "http:"
    const expectedOrigin = normalizeShopOrigin(`${protocol}//${host}`)
    if (!origin || origin !== expectedOrigin) {
      return NextResponse.json({ error: "Invalid request origin" }, { status: 403 })
    }
  }

  if (isGuestCheckoutApi) {
    return NextResponse.next()
  }

  if (!isAccountPath && !isAdminPath) {
    return NextResponse.next()
  }

  const session = await getSession(request)
  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const loginUrl = new URL("/login", request.url)
    loginUrl.searchParams.set("next", `${pathname}${search}`)
    return NextResponse.redirect(loginUrl)
  }

  if (isAdminPath && !["admin", "employee"].includes(session.role || "")) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    return NextResponse.redirect(new URL("/account", request.url))
  }

  if (isAdminPath && session.role === "employee") {
    const section = pathname.split("/")[pathname.startsWith("/api/") ? 3 : 2] || "overview"
    const features: Record<string, string> = {
      overview: "overview", stats: "overview", collections: "collections", products: "products",
      "product-options": "products", orders: "orders", reviews: "reviews", customers: "customers",
      pages: "pages", discounts: "discounts", shipping: "shipping", menus: "menus", uploads: "media",
      media: "media", "add-ons": "addons", company: "settings", settings: "settings",
    }
    const feature = features[section]
    const pageWrite = !pathname.startsWith("/api/") && /\/(new|edit)(\/|$)/.test(pathname)
    const write = pageWrite || (pathname.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(request.method))
    const required = feature ? `${feature}.${write ? "write" : "read"}` : null
    const uploadAlternatives = section === "uploads"
      ? ["media", "products", "collections", "pages", "settings"].map((key) => `${key}.${write ? "write" : "read"}`)
      : []
    if ((!required || !session.scopes?.includes(required)) && !uploadAlternatives.some((scope) => session.scopes?.includes(scope))) {
      if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
      return NextResponse.redirect(new URL("/admin", request.url))
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/account/:path*", "/admin/:path*", "/api/account/:path*", "/api/admin/:path*"],
}
