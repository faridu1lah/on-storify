const uploadPathPattern = /^\/api\/uploads\/([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})(?:\?.*)?$/i
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function extractImageId(value: string): string | null {
  const trimmed = value.trim()
  if (uuidPattern.test(trimmed)) return trimmed
  const match = trimmed.match(uploadPathPattern)
  return match?.[1] ?? null
}

export function toStoredImageRef(value: string): string {
  const imageId = extractImageId(value)
  return imageId ?? value
}

export function toPublicImageUrl(value: string): string {
  const imageId = extractImageId(value)
  return imageId ? `/api/uploads/${imageId}` : value
}

export function toVersionedPublicImageUrl(value: string, version?: string) {
  const imageId = extractImageId(value)
  if (!imageId || !version) return toPublicImageUrl(value)
  const url = new URL(value.startsWith("/api/uploads/") ? value : `/api/uploads/${imageId}`, "http://local")
  url.searchParams.set("v", version)
  return `${url.pathname}${url.search}`
}

export function versionImageReferences(value: string, versions: Map<string, string>) {
  const plain = value.replace(/\/api\/uploads\/([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})(?:\?[^\s"'<>)]*)?/gi, (match, id: string) =>
    toVersionedPublicImageUrl(match, versions.get(id.toLowerCase()))
  )
  return plain.replace(/%2fapi%2fuploads%2f([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})(?:%3f(?:(?!%22).)*)?/gi, (_match, id: string) =>
    encodeURIComponent(toVersionedPublicImageUrl(`/api/uploads/${id}`, versions.get(id.toLowerCase())))
  )
}
