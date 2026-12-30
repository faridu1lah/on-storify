import { NextResponse } from "next/server"
import { getShopDeliveryCountries, normalizeCountryCode } from "@/lib/services/delivery-countries.service"
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit"

type GeoapifyResult = {
  formatted?: string
  address_line1?: string
  street?: string
  housenumber?: string
  city?: string
  town?: string
  village?: string
  municipality?: string
  state?: string
  postcode?: string
  country_code?: string
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const text = searchParams.get("text")?.trim() ?? ""
  const requestedCountries = (searchParams.get("countries") ?? "")
    .split(",")
    .map(normalizeCountryCode)
    .filter(Boolean)
  const apiKey = process.env.GEOAPIFY_API_KEY?.trim()

  if (text.length < 3) return NextResponse.json({ suggestions: [] })
  if (text.length > 200) return NextResponse.json({ error: "Search text is too long" }, { status: 400 })
  if (!apiKey) return NextResponse.json({ error: "Address search is not configured" }, { status: 503 })

  const rateLimit = await checkRateLimit({ namespace: "address-autocomplete", identifier: getClientIp(request), limit: 60, windowSeconds: 60 })
  if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfter)

  const allowedCountries = await getShopDeliveryCountries()
  const countries = [...new Set(requestedCountries)]
  if (countries.length === 0 || countries.some((country) => !allowedCountries.includes(country))) {
    return NextResponse.json({ error: "Country is not available for delivery" }, { status: 400 })
  }

  const params = new URLSearchParams({
    text,
    format: "json",
    limit: "6",
    filter: `countrycode:${countries.map((country) => country.toLowerCase()).join(",")}`,
    apiKey,
  })

  const response = await fetch(`https://api.geoapify.com/v1/geocode/autocomplete?${params}`, {
    signal: AbortSignal.timeout(5000),
    next: { revalidate: 300 },
  }).catch(() => null)

  if (!response?.ok) return NextResponse.json({ error: "Address search unavailable" }, { status: 502 })

  const data = (await response.json().catch(() => null)) as { results?: GeoapifyResult[] } | null
  const suggestions = (data?.results ?? []).map((result) => ({
    formatted: result.formatted ?? result.address_line1 ?? "",
    street: result.address_line1 ?? [result.street, result.housenumber].filter(Boolean).join(" "),
    city: result.city ?? result.town ?? result.village ?? result.municipality ?? "",
    state: result.state ?? "",
    zip: result.postcode ?? "",
    country: result.country_code?.toUpperCase() ?? countries[0],
  })).filter((result) => result.formatted && result.street)

  return NextResponse.json({ suggestions })
}
