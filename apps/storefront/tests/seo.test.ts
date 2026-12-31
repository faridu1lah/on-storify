import { legacyShopOrigin, normalizeShopOrigin } from "@/lib/shop-origin"
import { expect, it } from "vitest"
import { createSeo, serializeJsonLd } from "@/lib/seo"

const { absoluteUrl, buildMetadata } = createSeo("https://store.example")

it("keeps a branded title and shares the canonical URL", () => {
  const metadata = buildMetadata({ title: "Home | Shop", siteName: "Shop", path: "/home", canonicalPath: "/" })
  expect(metadata.title).toEqual({ absolute: "Home | Shop" })
  expect(metadata.alternates?.canonical).toBe("https://store.example/")
  expect(()=>buildMetadata({canonicalPath:"//other.example/path"})).toThrow()
  expect(metadata.openGraph?.url).toBe(absoluteUrl("/"))
  expect(buildMetadata({ title: "Home", siteName: "Shop" }).title).toBe("Home")
})

it("keeps embedded structured data inside its script element", () => {
  const data = { name: "</script><p>test</p>" }
  const json = serializeJsonLd(data)
  expect(json).not.toContain("<")
  expect(JSON.parse(json)).toEqual(data)
})

it("accepts HTTPS origins and local development, rejecting paths and credentials", () => {
  expect(normalizeShopOrigin(" https://Shop.Example:443/ ")).toBe("https://shop.example")
  expect(normalizeShopOrigin("http://localhost:3010")).toBe("http://localhost:3010")
  for (const url of ["https://user@shop.example", "https://shop.example/abc", "https://shop.example?test", "http://shop.example", "javascript:alert(1)", "//example.org"]) {
    expect(normalizeShopOrigin(url)).toBe("")
  }
  expect(legacyShopOrigin({ NEXT_PUBLIC_APP_URL: "https://example.org/" })).toBe("https://example.org")
})
