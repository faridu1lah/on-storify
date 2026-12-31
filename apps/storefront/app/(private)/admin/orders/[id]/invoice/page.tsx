import { requireScope } from "@/lib/auth-guard"
import Link from "next/link"
import { notFound } from "next/navigation"
import { PrintInvoiceButton } from "@/components/admin/print-invoice-button"
import { AutoPrintInvoice } from "@/components/admin/auto-print-invoice"
import { Button } from "@/components/ui/button"
import { formatPrice } from "@/lib/money"
import { getCompanySettings } from "@/lib/services/company.service"
import { getAdminOrders } from "@/lib/services/orders.service"
import { getFormatter, getTranslations } from "next-intl/server"

export const dynamic = "force-dynamic"

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string; embedded?: string }> }) {
  if (!(await requireScope("orders.read")).user) notFound()
  const format = await getFormatter()
  const ta = await getTranslations("admin")
  const { id } = await params
  const { from, embedded } = await searchParams
  const [orders, company] = await Promise.all([getAdminOrders({ id }), getCompanySettings()])
  const order = orders.find((entry) => entry.id === id)
  if (!order) notFound()

  return (
    <main className="invoice-print-root -m-4 min-h-[calc(100vh-4rem)] bg-white p-4 text-black sm:-m-6 sm:p-6 lg:-m-8 lg:p-8">
      {embedded !== "1" ? <AutoPrintInvoice /> : null}
      <div className="no-print mb-5 flex justify-end gap-2">
        <Button variant="outline" asChild><Link href={from === "order" ? `/admin/orders/${id}` : "/admin/orders"}>{ta("back")}</Link></Button>
        <PrintInvoiceButton />
      </div>

      <header className="invoice-header flex items-start justify-between border-b border-black/15 pb-6">
        <div>
          <h1 className="text-2xl font-bold">{company.name}</h1>
          {company.publicUrl && <p className="text-sm">{company.publicUrl}</p>}
          {company.contactAddress ? <p className="mt-2 whitespace-pre-line text-sm text-black/60">{company.contactAddress}</p> : null}
          {company.contactEmail ? <p className="text-sm text-black/60">{company.contactEmail}</p> : null}
          {company.contactPhone ? <p className="text-sm text-black/60">{company.contactPhone}</p> : null}
        </div>
        <div className="text-right">
          <p className="text-3xl font-bold uppercase tracking-wider">{ta("invoice")}</p>
          <p className="mt-2 font-semibold">{order.orderNumber}</p>
          <p className="text-sm text-black/60">{format.dateTime(new Date(order.createdAt), { year: "numeric", month: "numeric", day: "numeric" })}</p>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-6 py-6 text-sm">
        <div><p className="text-xs uppercase tracking-wider text-black/50">{ta("customer")}</p><p className="mt-1 font-semibold">{order.userName}</p><p>{order.userEmail}</p></div>
        <div><p className="text-xs uppercase tracking-wider text-black/50">{ta("shipTo")}</p><p className="mt-1 whitespace-pre-line">{order.shippingAddress}</p></div>
        <div><p className="text-xs uppercase tracking-wider text-black/50">{ta("payment")}</p><p className="mt-1 capitalize">{order.paymentMethod} / {order.paymentStatus}</p></div>
        <div><p className="text-xs uppercase tracking-wider text-black/50">{ta("orderStatus")}</p><p className="mt-1 capitalize">{order.status}</p></div>
      </section>

      <table className="w-full text-sm">
        <thead><tr className="border-b border-black/20 text-left"><th className="py-3">{ta("item")}</th><th>{ta("variant")}</th><th className="text-right">{ta("qty")}</th><th className="text-right">{ta("price")}</th><th className="text-right">{ta("total")}</th></tr></thead>
        <tbody>{order.items.map((item, index) => <tr key={`${item.productId}-${index}`} className="border-b border-black/10"><td className="py-3 font-medium">{item.name}</td><td>{item.variantLabel || "—"}</td><td className="text-right">{item.quantity}</td><td className="text-right">{formatPrice(item.price, company.currency, company.defaultLanguage)}</td><td className="text-right">{formatPrice(item.price * item.quantity, company.currency, company.defaultLanguage)}</td></tr>)}</tbody>
      </table>

      <section className="ml-auto mt-8 max-w-xs space-y-2 text-sm">
        <div className="flex justify-between"><span>{ta("subtotal")}</span><span>{formatPrice(order.subtotal, company.currency, company.defaultLanguage)}</span></div>
        {order.discountAmount > 0 ? <div className="flex justify-between"><span>Discount{order.discountCode ? ` (${order.discountCode})` : ""}</span><span>-{formatPrice(order.discountAmount, company.currency, company.defaultLanguage)}</span></div> : null}
        <div className="flex justify-between"><span>{ta("shipping")}</span><span>{formatPrice(order.shippingCost, company.currency, company.defaultLanguage)}</span></div>
        <div className="flex justify-between border-t border-black/20 pt-3 text-base font-bold"><span>{ta("total")}</span><span>{formatPrice(order.total, company.currency, company.defaultLanguage)}</span></div>
      </section>
    </main>
  )
}
