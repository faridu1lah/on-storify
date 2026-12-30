"use client"

import { useState } from "react"
import { AdminNav } from "@/components/admin/admin-nav"
import { AdminHeader } from "@/components/admin/admin-header"

export function AdminShell({ children, shopName, logoUrl }: { children: React.ReactNode; shopName: string; logoUrl: string | null }) {
  const [navCollapsed, setNavCollapsed] = useState(false)

  return (
    <main className="h-dvh w-full overflow-hidden bg-[#f7f7f8]">
      <section className="h-full w-full">
        <div className={`grid h-full min-w-0 transition-[grid-template-columns] duration-200 ${navCollapsed ? "lg:grid-cols-[60px_minmax(0,1fr)]" : "lg:grid-cols-[280px_minmax(0,1fr)]"}`}>
          <AdminNav shopName={shopName} logoUrl={logoUrl} collapsed={navCollapsed} onToggle={() => setNavCollapsed((value) => !value)} />
          <div className="flex min-h-0 min-w-0 flex-col overflow-hidden">
            <AdminHeader shopName={shopName} logoUrl={logoUrl} />
            <div className="admin-content min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto overscroll-y-contain p-4 sm:p-6 lg:p-8">{children}</div>
          </div>
        </div>
      </section>
    </main>
  )
}
