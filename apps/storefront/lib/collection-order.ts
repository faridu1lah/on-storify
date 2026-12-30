export function orderBySlugs<T extends { slug: string }>(items: T[], value?: string) {
  const positions = new Map(
    (value || "").split(",").filter(Boolean).map((slug, index) => [slug, index])
  )

  if (positions.size === 0) return items

  return [...items].sort((a, b) =>
    (positions.get(a.slug) ?? Number.MAX_SAFE_INTEGER) -
    (positions.get(b.slug) ?? Number.MAX_SAFE_INTEGER)
  )
}

export function selectAndOrderBySlugs<T extends { slug: string }>(items: T[], value?: string) {
  if (value === undefined) return items
  const selected = new Set(value.split(",").filter(Boolean))
  return orderBySlugs(items.filter((item) => selected.has(item.slug)), value)
}
