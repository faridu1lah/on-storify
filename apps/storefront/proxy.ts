import {trustedOrigin} from "./lib/shop-origin"
import { NextResponse, type NextRequest } from "next/server"
import { callbackShop, lookupShop, runtime, type Route } from "@/lib/db/runtime"
import { sessionClaims, sessionSql, type SessionUser } from "@/lib/auth"
import { shopHost, UnknownShop } from "@/lib/shop-host"

async function getSession(request: NextRequest, route: Route) {
  const token = request.cookies.get("store_session")?.value
  if (!token) return null
  const claims = await sessionClaims(token,route.tenant_id)
  if (!claims) return null
  const lease = await runtime().shops.acquire(route)
  try {
    return (await lease.pg.query<SessionUser>(sessionSql,[claims.jti,claims.sub,claims.role,claims.ver])).rows[0] ?? null
  } finally { lease.release() }
}

function unavailable(path: string, status: number, message: string) {
  const headers = { "Cache-Control":"private, no-store", "X-Robots-Tag":"noindex" }
  if (path.startsWith("/api/")) return NextResponse.json({error:message},{status,headers})
  return new NextResponse(`<!doctype html><html lang="nl"><meta charset="utf-8"><title>${message}</title><main><h1>${message}</h1></main></html>`,
    {status,headers:{...headers,"Content-Type":"text/html; charset=utf-8"}})
}

export async function proxy(request: NextRequest) {
  try { return await guard(request) }
  catch (error) {
    return error instanceof UnknownShop
      ? unavailable(request.nextUrl.pathname,404,"Winkel niet gevonden")
      : unavailable(request.nextUrl.pathname,503,"Winkel tijdelijk niet bereikbaar")
  }
}

async function guard(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const {hostname,origin} = shopHost(request.headers.get("host"))
  const callback = pathname === "/api/mollie/webhook" && request.method === "POST"
  const root=process.env.PLATFORM_DOMAIN||"localhost"
  const hooks=hostname==="hooks."+root
  const reserved=["admin","api","www","mail","support","platform"].some(label=>hostname===label+"."+root)
  if(hostname===root||reserved||(hooks&&!callback))throw new UnknownShop()
  const route=hooks?await callbackShop(request.nextUrl.searchParams.get("tenant")||""):await lookupShop(hostname)
  if(route.status==="active"&&hostname!==route.primary_hostname&&["GET","HEAD"].includes(request.method)&&
    !/^\/(api|admin|_next|\.well-known|verify-email)(\/|$)/.test(pathname)){
    const target=new URL(trustedOrigin(route.primary_hostname))
    target.pathname=pathname
    target.search=search
    const response=NextResponse.redirect(target,307)
    response.headers.set("Cache-Control","private, no-store")
    return response
  }
  const isAccountPath = /^\/(api\/)?account(\/|$)/.test(pathname)
  const isAdminPath = /^\/(api\/)?admin(\/|$)/.test(pathname)
  const guest = ["/api/account/checkout","/api/account/shipping-quote"].includes(pathname)
  if (route.status === "suspended" && !callback)
    return unavailable(pathname,503,"Deze winkel is tijdelijk in onderhoud")
  const preview=route.status==="setup" && request.method==="GET" && ((pathname==="/" && request.nextUrl.searchParams.get("preview")==="1")||pathname.startsWith("/api/uploads/")) && (await getSession(request,route))?.role==="admin"
  if (route.status === "setup" && !preview && !isAdminPath &&
      !["/activate","/api/auth/activate","/login","/api/auth/login","/api/auth/logout","/api/auth/me","/api/favicon"].includes(pathname))
    return unavailable(pathname,503,"Deze winkel wordt ingericht")
  if (!["GET","HEAD","OPTIONS"].includes(request.method) && !callback && request.headers.get("origin") !== origin)
    return NextResponse.json({error:"Invalid request origin"},{status:403})

  const headers = new Headers(request.headers)
  for (const key of [...headers.keys()]) {
    if (/^(x-tenant|x-shop-|x-internal-|x-forwarded-|forwarded$)/i.test(key)) headers.delete(key)
  }
  if(hooks)headers.set("x-shop-callback",route.tenant_id)
  if (callback) headers.set("x-shop-access","callback")
  else if (route.status === "setup") headers.set("x-shop-access","setup")
  const next = () => {
    const response = NextResponse.next({request:{headers}})
    response.headers.set("Cache-Control","private, no-store")
    if(route.status==="setup")response.headers.set("X-Robots-Tag","noindex, nofollow")
    return response
  }
  if (guest || (!isAccountPath && !isAdminPath)) return next()
  const session = await getSession(request,route)
  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const loginUrl = new URL("/login", origin)
    loginUrl.searchParams.set("next", `${pathname}${search}`)
    return NextResponse.redirect(loginUrl)
  }

  if (isAdminPath && !["admin", "employee"].includes(session.role || "")) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    return NextResponse.redirect(new URL("/account", origin))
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
    const scopes: readonly string[] = session.scopes ?? []
    if ((!required || !scopes.includes(required)) && !uploadAlternatives.some((scope) => scopes.includes(scope))) {
      if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
      return NextResponse.redirect(new URL("/admin", origin))
    }
  }

  return next()
}

export const config = {
  matcher: ["/((?!_next/static/|_next/webpack-hmr|_next/turbopack).*)"],
}
