import "./globals.css"
import type { ReactNode } from "react"
export const metadata = { title: "On-Storify · Platform", robots: { index: false, follow: false } }

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="nl">
      <body>{children}</body>
    </html>
  )
}
