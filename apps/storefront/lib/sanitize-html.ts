const ALLOWED_TAGS = new Set([
  "a",
  "b",
  "blockquote",
  "br",
  "caption",
  "code",
  "col",
  "colgroup",
  "div",
  "em",
  "figcaption",
  "figure",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "i",
  "img",
  "li",
  "ol",
  "p",
  "pre",
  "section",
  "span",
  "strong",
  "sub",
  "sup",
  "table",
  "tbody",
  "td",
  "th",
  "thead",
  "tr",
  "u",
  "ul",
])

const GLOBAL_ALLOWED_ATTRS = new Set([
  "class",
  "data-page-block",
  "data-page-block-values",
  "style",
])

const ALLOWED_ATTRS_BY_TAG: Record<string, Set<string>> = {
  a: new Set(["href", "target", "rel"]),
  img: new Set(["src", "alt", "width", "height"]),
  table: new Set(["border", "cellpadding", "cellspacing", "width", "height"]),
  col: new Set(["span", "width"]),
  colgroup: new Set(["span", "width"]),
  td: new Set(["colspan", "rowspan", "width", "height"]),
  th: new Set(["colspan", "rowspan", "scope", "width", "height"]),
}

const ALLOWED_STYLE_PROPERTIES = new Set([
  "background-color",
  "border",
  "border-bottom",
  "border-color",
  "border-left",
  "border-right",
  "border-style",
  "border-top",
  "border-width",
  "border-collapse",
  "border-spacing",
  "color",
  "font-family",
  "font-size",
  "font-style",
  "font-weight",
  "height",
  "letter-spacing",
  "line-height",
  "list-style-type",
  "margin",
  "margin-bottom",
  "margin-left",
  "margin-right",
  "margin-top",
  "max-height",
  "max-width",
  "min-height",
  "min-width",
  "overflow",
  "overflow-x",
  "overflow-y",
  "padding",
  "padding-bottom",
  "padding-left",
  "padding-right",
  "padding-top",
  "text-align",
  "text-decoration",
  "text-indent",
  "text-transform",
  "vertical-align",
  "white-space",
  "width",
])

const DANGEROUS_BLOCKS = /<\s*(script|style|iframe|object|embed|form|input|button|textarea|select|meta|base|link)\b[\s\S]*?<\s*\/\s*\1\s*>/gi
const SELF_CLOSING_DANGEROUS_BLOCKS = /<\s*(script|style|iframe|object|embed|form|input|button|textarea|select|meta|base|link)\b[^>]*\/?\s*>/gi
const HTML_COMMENT = /<!--[\s\S]*?-->/g
const TAG_REGEX = /<\/?([a-zA-Z0-9-]+)([^>]*)>/g
const ATTR_REGEX = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

function normalizeAttrValue(rawValue: string) {
  return rawValue.trim().replace(/\s+/g, " ")
}

function isSafeClassName(value: string) {
  return /^[a-zA-Z0-9_\-:\s/%.()[\]#]+$/.test(value)
}

function isSafeUrl(value: string, { allowDataImage = false }: { allowDataImage?: boolean } = {}) {
  const normalized = value.trim()
  if (!normalized) return false

  const lower = normalized.toLowerCase()
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("data:text/html") ||
    lower.startsWith("file:")
  ) {
    return false
  }

  if (allowDataImage && lower.startsWith("data:image/")) {
    return true
  }

  return (
    lower.startsWith("http://") ||
    lower.startsWith("https://") ||
    lower.startsWith("mailto:") ||
    lower.startsWith("tel:") ||
    lower.startsWith("/") ||
    lower.startsWith("./") ||
    lower.startsWith("../") ||
    lower.startsWith("#")
  )
}

function sanitizeStyleValue(rawValue: string) {
  const declarations = rawValue
    .split(";")
    .map((entry) => entry.trim())
    .filter(Boolean)

  const sanitized: string[] = []

  for (const declaration of declarations) {
    const colonIndex = declaration.indexOf(":")
    if (colonIndex <= 0) continue

    const property = declaration.slice(0, colonIndex).trim().toLowerCase()
    const value = declaration.slice(colonIndex + 1).trim()
    const normalizedValue = value.toLowerCase()

    if (!ALLOWED_STYLE_PROPERTIES.has(property)) continue
    if (/url\s*\(|expression\s*\(|javascript:|@import|behavior\s*:|-moz-binding/i.test(normalizedValue)) continue

    sanitized.push(`${property}: ${value}`)
  }

  return sanitized.join("; ")
}

function sanitizeAttrs(tagName: string, rawAttrs: string) {
  const allowedAttrs = ALLOWED_ATTRS_BY_TAG[tagName] ?? new Set<string>()
  const sanitized: string[] = []

  for (const match of rawAttrs.matchAll(ATTR_REGEX)) {
    const attrName = match[1].toLowerCase()
    const rawValue = match[3] ?? match[4] ?? match[5] ?? ""

    if (attrName.startsWith("on")) continue
    if (!GLOBAL_ALLOWED_ATTRS.has(attrName) && !allowedAttrs.has(attrName)) continue

    const value = normalizeAttrValue(rawValue)
    if (!value) continue

    if (attrName === "href" && !isSafeUrl(value)) continue
    if (attrName === "src" && !isSafeUrl(value, { allowDataImage: true })) continue

    if (attrName === "target") {
      if (value !== "_blank" && value !== "_self") continue
      sanitized.push(`${attrName}="${escapeHtml(value)}"`)
      continue
    }

    if (attrName === "rel") {
      continue
    }

    if (attrName === "class" && !isSafeClassName(value)) continue
    if (attrName === "style") {
      const safeStyle = sanitizeStyleValue(value)
      if (!safeStyle) continue
      sanitized.push(`${attrName}="${escapeHtml(safeStyle)}"`)
      continue
    }

    sanitized.push(`${attrName}="${escapeHtml(value)}"`)
  }

  const hasBlankTarget = sanitized.some((attr) => attr === 'target="_blank"')
  if (tagName === "a" && hasBlankTarget) {
    sanitized.push('rel="noopener noreferrer nofollow"')
  }

  if (tagName === "img" && !sanitized.some((attr) => attr.startsWith('alt="'))) {
    sanitized.push('alt="Content image"')
  }

  return sanitized.length > 0 ? ` ${sanitized.join(" ")}` : ""
}

export function sanitizeHtml(html: string) {
  const cleaned = html
    .replaceAll("\u0000", "")
    .replace(HTML_COMMENT, "")
    .replace(DANGEROUS_BLOCKS, "")
    .replace(SELF_CLOSING_DANGEROUS_BLOCKS, "")

  return cleaned.replace(TAG_REGEX, (fullMatch, rawTagName: string, rawAttrs: string) => {
    const tagName = rawTagName.toLowerCase()
    if (!ALLOWED_TAGS.has(tagName)) {
      return ""
    }

    const isClosingTag = fullMatch.startsWith("</")
    if (isClosingTag) {
      return `</${tagName}>`
    }

    const isSelfClosing = /\/\s*>$/.test(fullMatch) || tagName === "br" || tagName === "hr" || tagName === "img"
    const attrs = sanitizeAttrs(tagName, rawAttrs)
    return isSelfClosing ? `<${tagName}${attrs} />` : `<${tagName}${attrs}>`
  })
}
