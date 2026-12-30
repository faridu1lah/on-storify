import "../../scripts/preview-guard.mjs"
import createNextIntlPlugin from "next-intl/plugin"

/** @type {import('next').NextConfig} */
const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value:
        "default-src 'self'; " +
        "base-uri 'self'; " +
        "object-src 'none'; " +
        "frame-ancestors 'none'; " +
        "form-action 'self'; " +
        "img-src 'self' data: blob: https:; " +
        "font-src 'self' data: https:; " +
        "style-src 'self' 'unsafe-inline' https:; " +
        "script-src 'self' 'unsafe-inline' 'unsafe-eval' https:; " +
        "script-src-elem 'self' 'unsafe-inline' https:; " +
        "connect-src 'self' data: https: wss:; " +
        "frame-src 'self' https:; " +
        "upgrade-insecure-requests",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self)" },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
    : []),
]

const nextConfig = {
  allowedDevOrigins: ["nangarwear.localhost", "testshop.localhost"],
  images: {
    unoptimized: true,
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 31536000,
    qualities: [20, 45, 75],
    localPatterns: [
      {
        pathname: "/api/uploads/**",
        search: "?w=32&q=20",
      },
      {
        pathname: "/api/uploads/**",
        search: "?w=80&q=75",
      },
      {
        pathname: "/api/uploads/**",
      },
      {
        pathname: "/images/**",
      },
      {
        pathname: "/placeholder.png",
      },
      {
        pathname: "/placeholder-product.png",
      },
      {
        pathname: "/placeholder-user.jpg",
      },
      {
        pathname: "/mollie/**",
      },
      {
        pathname: "/api/favicon",
      },
      {
        pathname: "/api/favicon",
        search: "**",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        source: "/images/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, s-maxage=31536000, stale-while-revalidate=604800",
          },
        ],
      },
      {
        source: "/mollie/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, s-maxage=31536000, stale-while-revalidate=604800",
          },
        ],
      },
    ]
  },
}

export default createNextIntlPlugin()(nextConfig)
