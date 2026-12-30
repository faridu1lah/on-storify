import { afterEach, expect, it, vi } from "vitest"
import { formatPrice } from "../lib/money"

afterEach(() => vi.unstubAllGlobals())

it("keeps Dutch prices identical when browser settings differ from the store", () => {
  const server = formatPrice(538, "EUR", "nl")
  expect(server).toBe("€\u00a0538")
  vi.stubGlobal("document", { documentElement: { lang: "en", dataset: { storeCurrency: "USD" } } })
  expect(formatPrice(538, "EUR", "nl")).toBe(server)
  expect(formatPrice("1234.50", "EUR", "nl")).toBe("€\u00a01.234,50")
  expect(formatPrice("1234.50", "USD", "en")).toBe("$1,234.50")
})
