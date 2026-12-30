export type PageBlockValues = Record<string, string>

export type PageContentChunk =
  | { type: "html"; html: string }
  | { type: "block"; id: string; values: PageBlockValues }

const BLOCK_REGEX = /<(div|section)[^>]*data-page-block="([^"]+)"[^>]*data-page-block-values="([^"]+)"[^>]*>[\s\S]*?<\/\1>/gi

function decodeHtmlEntities(value: string) {
  let decoded = value

  for (let index = 0; index < 3; index += 1) {
    const next = decoded
      .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number.parseInt(code, 10)))
      .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&apos;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&")

    if (next === decoded) {
      break
    }

    decoded = next
  }

  return decoded
}

export function decodePageBlockValues(value: string | null | undefined): PageBlockValues | null {
  if (!value) return null

  try {
    const parsed = JSON.parse(decodeURIComponent(value)) as unknown
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null
    return Object.fromEntries(
      Object.entries(parsed).map(([key, entry]) => [
        key,
        typeof entry === "string" ? decodeHtmlEntities(entry) : decodeHtmlEntities(String(entry ?? "")),
      ])
    )
  } catch {
    return null
  }
}

export function parsePageContent(content: string): PageContentChunk[] {
  const chunks: PageContentChunk[] = []
  let lastIndex = 0

  for (const match of content.matchAll(BLOCK_REGEX)) {
    const full = match[0]
    const index = match.index ?? 0
    if (index > lastIndex) {
      chunks.push({ type: "html", html: content.slice(lastIndex, index) })
    }

    const values = decodePageBlockValues(match[3])
    if (values) {
      chunks.push({ type: "block", id: match[2], values })
    } else {
      chunks.push({ type: "html", html: full })
    }

    lastIndex = index + full.length
  }

  if (lastIndex < content.length) {
    chunks.push({ type: "html", html: content.slice(lastIndex) })
  }

  return chunks
}
