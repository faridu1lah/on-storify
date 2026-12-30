"use client"

import { useEffect, useMemo, useState } from "react"
import { AdminPagination, useAdminPagination } from "@/components/admin/admin-pagination"
import { useStoreSettings } from "@/lib/store-settings-context"
import { formatPrice } from "@/lib/money"
import { useFormatter, useTranslations } from "next-intl"
import { BadgeCheck, KeyRound, Mail, Trash2 } from "lucide-react"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { useSession } from "@/lib/session-context"
import { hasScope } from "@/lib/permissions"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

type AdminCustomer = {
  id: string
  name: string
  email: string
  phone: string | null
  emailVerified: boolean
  newsletterSubscribed: boolean
  createdAt: string
  ordersCount: number
  totalSpent: number
  lastOrderAt: string | null
}

type Props = {
  customers: AdminCustomer[]
  currency: "EUR" | "USD"
}

export function AdminCustomersTab({ customers, currency }: Props) {
  const { language } = useStoreSettings()
  const ta = useTranslations("admin")
  const format = useFormatter()
  const { user } = useSession()
  const canWrite = Boolean(user && hasScope({ role: user.role, scopes: user.scopes }, "customers.write"))
  const [customerItems, setCustomerItems] = useState(customers)
  const [createOpen, setCreateOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [newCustomer, setNewCustomer] = useState({ name: "", email: "" })
  const [search, setSearch] = useState("")
  const [verification, setVerification] = useState("all")
  const [newsletter, setNewsletter] = useState("all")
  const filteredCustomers = useMemo(() => {
    const term = search.trim().toLowerCase()
    return customerItems.filter((customer) => {
      const matchesSearch = !term || [customer.name, customer.email, customer.phone || ""].some((value) => value.toLowerCase().includes(term))
      const matchesVerification = verification === "all" || (verification === "verified" ? customer.emailVerified : !customer.emailVerified)
      const matchesNewsletter = newsletter === "all" || (newsletter === "subscribed" ? customer.newsletterSubscribed : !customer.newsletterSubscribed)
      return matchesSearch && matchesVerification && matchesNewsletter
    })
  }, [customerItems, newsletter, search, verification])
  const { currentPage, paginatedItems, pageSize, showPagination, setCurrentPage } = useAdminPagination(filteredCustomers, 12)

  useEffect(() => {
    function handleCreate(event: Event) {
      if ((event as CustomEvent<string>).detail === "customers") setCreateOpen(true)
    }
    window.addEventListener("admin:create", handleCreate)
    return () => window.removeEventListener("admin:create", handleCreate)
  }, [])

  async function createCustomer(event: React.FormEvent) {
    event.preventDefault(); setCreating(true)
    const response = await fetch("/api/admin/customers", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(newCustomer) })
    const data = await response.json().catch(() => ({})); setCreating(false)
    if (!response.ok) return toast.error(data.error || ta("couldNotCreateCustomer"))
    const refreshed = await fetch("/api/admin/customers", { cache: "no-store" })
    if (refreshed.ok) setCustomerItems((await refreshed.json()).customers)
    setCreateOpen(false); setNewCustomer({ name: "", email: "" }); toast.success(ta("customerInvitationSent"))
  }

  async function sendPasswordReset(customer: AdminCustomer) {
    const response = await fetch("/api/admin/customers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: customer.id }) })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) return toast.error(data.error || ta("couldNotSendPasswordResetLink"))
    toast.success(ta("passwordResetLinkSent"))
  }

  async function removeCustomer(customer: AdminCustomer) {
    if (!window.confirm(`${ta("deleteCustomer")} ${customer.name}?`)) return
    const response = await fetch("/api/admin/customers", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: customer.id }) })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) return toast.error(data.error || ta("couldNotDeleteCustomer"))
    setCustomerItems((items) => items.filter((item) => item.id !== customer.id))
    toast.success(ta("customerDeleted"))
  }

  return (
    <div className="-m-4 flex h-[calc(100%+2rem)] flex-col bg-card p-3 sm:-m-6 sm:h-[calc(100%+3rem)] sm:p-4 lg:-m-8 lg:h-[calc(100%+4rem)] lg:p-5">
      <div className="mb-4 grid gap-2 sm:grid-cols-[minmax(220px,1fr)_180px_180px]">
        <Input value={search} onChange={(event) => { setSearch(event.target.value); setCurrentPage(1) }} placeholder={ta("searchCustomers")} />
        <select value={verification} onChange={(event) => { setVerification(event.target.value); setCurrentPage(1) }} className="h-9 rounded-md border bg-background px-3 text-sm"><option value="all">{ta("allVerificationStatuses")}</option><option value="verified">{ta("verified")}</option><option value="pending">{ta("pending")}</option></select>
        <select value={newsletter} onChange={(event) => { setNewsletter(event.target.value); setCurrentPage(1) }} className="h-9 rounded-md border bg-background px-3 text-sm"><option value="all">{ta("allNewsletterStatuses")}</option><option value="subscribed">{ta("subscribed")}</option><option value="not-subscribed">{ta("notSubscribed")}</option></select>
      </div>
      <div className="min-h-0 flex-1 overflow-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <table className="w-full min-w-max text-sm [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap">
          <thead>
            <tr className="text-left text-muted-foreground">
              {(['name','email','phone','orders','spent','lastOrder'] as const).map((label) => <th key={label} className="pb-2 pr-6">{ta(label)}</th>)}
              <th className="pb-2 pr-6">
                <Tooltip><TooltipTrigger asChild><span className="inline-flex cursor-help"><BadgeCheck className="h-4 w-4" /><span className="sr-only">{ta("status")}</span></span></TooltipTrigger><TooltipContent>{ta("status")}</TooltipContent></Tooltip>
              </th>
              <th className="pb-2 pr-6">
                <Tooltip><TooltipTrigger asChild><span className="inline-flex cursor-help"><Mail className="h-4 w-4" /><span className="sr-only">{ta("newsletter")}</span></span></TooltipTrigger><TooltipContent>{ta("newsletter")}</TooltipContent></Tooltip>
              </th>
              <th className="pb-2 pr-6">{ta("joined")}</th>{canWrite ? <th className="pb-2 text-right">{ta("actions")}</th> : null}
            </tr>
          </thead>
          <tbody>
            {paginatedItems.map((customer) => (
              <tr key={customer.id} className="border-t border-border">
                <td className="py-2 pr-4 font-medium">{customer.name}</td>
                <td className="py-2 pr-4">{customer.email}</td>
                <td className="py-2 pr-4">{customer.phone || "-"}</td>
                <td className="py-2 pr-4">{customer.ordersCount}</td>
                <td className="py-2 pr-4">{formatPrice(customer.totalSpent, currency, language)}</td>
                <td className="py-2 pr-4">
                  {customer.lastOrderAt ? format.dateTime(new Date(customer.lastOrderAt), { year: "numeric", month: "numeric", day: "numeric" }) : "-"}
                </td>
                <td className="py-2 pr-4">
                  <span className={`rounded-full px-2 py-0.5 text-xs ${customer.emailVerified ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                    {customer.emailVerified ? ta("verified") : ta("pending")}
                  </span>
                </td>
                <td className="py-2 pr-4">
                  <span className={`rounded-full px-2 py-0.5 text-xs ${customer.newsletterSubscribed ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
                    {customer.newsletterSubscribed ? ta("subscribed") : ta("no")}
                  </span>
                </td>
                <td className="py-2 pr-4">{format.dateTime(new Date(customer.createdAt), { year: "numeric", month: "numeric", day: "numeric" })}</td>
                {canWrite ? <td className="py-2"><div className="flex justify-end gap-2"><Button variant="outline" size="icon-sm" onClick={() => void sendPasswordReset(customer)} title={ta("sendPasswordResetLink")} aria-label={ta("sendPasswordResetLink")}><KeyRound className="h-4 w-4" /></Button><Button variant="outline" size="icon-sm" disabled={customer.ordersCount > 0} onClick={() => void removeCustomer(customer)} title={customer.ordersCount > 0 ? ta("customersWithOrdersCannotBeDeleted") : ta("deleteCustomer")} aria-label={ta("deleteCustomer")}><Trash2 className="h-4 w-4" /></Button></div></td> : null}
              </tr>
            ))}
            {filteredCustomers.length === 0 ? (
              <tr>
                <td className="py-6 text-center text-muted-foreground" colSpan={canWrite ? 10 : 9}>
                  {ta("noMatchingCustomers")}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {showPagination ? (
        <AdminPagination currentPage={currentPage} totalItems={filteredCustomers.length} pageSize={pageSize} onPageChange={setCurrentPage} />
      ) : null}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}><DialogContent><form onSubmit={createCustomer} className="space-y-5"><DialogHeader><DialogTitle>{ta("addCustomer")}</DialogTitle></DialogHeader><div className="space-y-3"><Input required placeholder={ta("name")} value={newCustomer.name} onChange={(event) => setNewCustomer((value) => ({ ...value, name: event.target.value }))} /><Input required type="email" placeholder={ta("email")} value={newCustomer.email} onChange={(event) => setNewCustomer((value) => ({ ...value, email: event.target.value }))} /></div><DialogFooter><Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>{ta("cancel")}</Button><Button disabled={creating}>{creating ? ta("saving") : ta("addCustomer")}</Button></DialogFooter></form></DialogContent></Dialog>
    </div>
  )
}
