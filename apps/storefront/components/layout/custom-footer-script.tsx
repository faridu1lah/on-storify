"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"

function normalizeScriptMarkup(code: string) {
  return code
    .replace(/<Script\b([^>]*?)\/\s*>/gi, "<script$1></script>")
    .replace(/<Script\b/gi, "<script")
    .replace(/<\/Script\s*>/gi, "</script>")
}

function normalizeScriptBody(body: string) {
  const wrappedTemplate = body.trim().match(/^\{\s*`([\s\S]*)`\s*\}$/)
  return wrappedTemplate ? wrappedTemplate[1] : body
}

export function CustomFooterScript({ scripts }: { scripts: { id: string; code: string }[] }) {
  const pathname = usePathname()

  useEffect(() => {
    if (!scripts.length || pathname.startsWith("/admin")) return

    const browserWindow = window as Window & { __loadedCustomFooterScripts?: Set<string> }
    const loadedScripts = browserWindow.__loadedCustomFooterScripts ?? new Set<string>()
    browserWindow.__loadedCustomFooterScripts = loadedScripts

    for (const item of scripts) {
      if (loadedScripts.has(item.id)) continue
      loadedScripts.add(item.id)

      const template = document.createElement("template")
      template.innerHTML = normalizeScriptMarkup(item.code)
      for (const node of Array.from(template.content.childNodes)) {
        let mountedNode: Node
        if (node instanceof HTMLScriptElement) {
          const script = document.createElement("script")
          script.dataset.addOnId = item.id
          for (const attribute of Array.from(node.attributes)) {
            if (attribute.name !== "strategy") script.setAttribute(attribute.name, attribute.value)
          }
          script.textContent = normalizeScriptBody(node.textContent || "")
          mountedNode = script
        } else {
          mountedNode = node.cloneNode(true)
        }
        document.body.appendChild(mountedNode)
      }
    }
  }, [scripts, pathname])

  return null
}
