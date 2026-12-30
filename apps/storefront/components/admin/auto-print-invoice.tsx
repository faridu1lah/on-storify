"use client"

import { useEffect } from "react"

export function AutoPrintInvoice() {
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => window.print())
    return () => window.cancelAnimationFrame(frame)
  }, [])

  return null
}
