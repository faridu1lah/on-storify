import "server-only"

import { createHash } from "node:crypto"
import { NextResponse } from "next/server"
import { query, tenantId } from "@/lib/db"

interface RateLimitOptions {
  namespace: string
  identifier: string
  limit: number
  windowSeconds: number
}

function hash(value: string) {
  return createHash("sha256").update(value).digest("hex")
}

export function getClientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  return forwarded || request.headers.get("x-real-ip")?.trim() || "unknown"
}

export async function checkRateLimit(options: RateLimitOptions) {
  const bucket = `tenant:${await tenantId()}:${options.namespace}:${hash(options.identifier.toLowerCase())}`
  const result = await query<{ request_count: number; window_start: Date }>(
    `INSERT INTO rate_limits (bucket, window_start, request_count)
     VALUES ($1, NOW(), 1)
     ON CONFLICT (bucket) DO UPDATE
     SET window_start = CASE
           WHEN rate_limits.window_start <= NOW() - ($2 * INTERVAL '1 second') THEN NOW()
           ELSE rate_limits.window_start
         END,
         request_count = CASE
           WHEN rate_limits.window_start <= NOW() - ($2 * INTERVAL '1 second') THEN 1
           ELSE rate_limits.request_count + 1
         END
     RETURNING request_count, window_start`,
    [bucket, options.windowSeconds]
  )
  const row = result.rows[0]
  const retryAfter = Math.max(1, options.windowSeconds - Math.floor((Date.now() - row.window_start.getTime()) / 1000))
  return { allowed: row.request_count <= options.limit, retryAfter }
}

export function rateLimitResponse(retryAfter: number) {
  return NextResponse.json(
    { error: "Too many requests. Please try again later." },
    { status: 429, headers: { "Retry-After": String(retryAfter), "Cache-Control": "no-store" } }
  )
}
