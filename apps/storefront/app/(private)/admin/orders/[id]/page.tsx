import { OrderReturnControl } from "@/components/admin/order-return-control"
import Image from "next/image"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { OrderStatusControl } from "@/components/admin/order-status-control"
import { PaymentStatusControl } from "@/components/admin/payment-status-control"
import { Button } from "@/components/ui/button"
import { getSessionUser } from "@/lib/auth"
import { formatPrice } from "@/lib/money"
import { getAdminOrders } from "@/lib/services/orders.service"
import { getCompanySettings } from "@/lib/services/company.service"
import { hasScope } from "@/lib/permissions"
import { ArrowLeft } from "lucide-react"
import { DirectInvoicePrintButton } from "@/components/admin/direct-invoice-print-button"
import { getFormatter, getTranslations } from "next-intl/server"

export const dynamic = "force-dynamic"

function isTrackingUrl(value: string | null): value is string {
  if (!value) return false
  try {
    const url = new URL(value)
    return url.protocol === "http:" || url.protocol === "https:"
  } catch {
    return false
  }
}

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function AdminOrderDetailsPage({ params }: PageProps) {
  const format = await getFormatter()
  const ta = await getTranslations("admin")
  const user = await getSessionUser()
  if (!user) redirect("/login")
  if (!hasScope(user, "orders.read")) redirect("/admin")

  const { id } = await params
  const [orders, company] = await Promise.all([getAdminOrders({ id }), getCompanySettings()])
  const order = orders.find((entry) => entry.id === id)

  if (!order) notFound()

  return (
    <div className="-m-4 p-3 sm:-m-6 sm:p-4 lg:-m-8 lg:p-5">
      <div className="invoice-print-root rounded-2xl border bg-card p-5 shadow-sm">
      <div className="mb-8 hidden items-start justify-between border-b border-border pb-6 print:flex">
        <div>
          <p className="text-2xl font-bold">{company.name}</p>
          {company.publicUrl && <p className="text-sm">{company.publicUrl}</p>}
          {company.contactAddress ? <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{company.contactAddress}</p> : null}
          {company.contactEmail ? <p className="text-sm text-muted-foreground">{company.contactEmail}</p> : null}
          {company.contactPhone ? <p className="text-sm text-muted-foreground">{company.contactPhone}</p> : null}
        </div>
        <div className="text-right">
          <p className="text-3xl font-bold uppercase tracking-wider">{ta("invoice")}</p>
          <p className="mt-2 font-medium">{order.orderNumber}</p>
          <p className="text-sm text-muted-foreground">{format.dateTime(new Date(order.createdAt), { year: "numeric", month: "numeric", day: "numeric" })}</p>
        </div>
      </div>

      <div className="no-print mb-4 flex items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Link href="/admin/orders" aria-label={ta("backToOrders")} title={ta("backToOrders")} className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-card text-foreground shadow-sm transition hover:bg-muted">
            <ArrowLeft className="h-5 w-5 stroke-[2.5]" aria-hidden="true" />
          </Link>
          <div>
            <h1 className="text-xl font-semibold text-foreground">{ta("order")} {order.orderNumber}</h1>
            <p className="text-sm text-muted-foreground">{ta("placed")} {format.dateTime(new Date(order.createdAt), { dateStyle: "medium", timeStyle: "short" })}</p>
          </div>
        </div>
        <div className="no-print flex gap-2">
          <DirectInvoicePrintButton orderId={order.id} label={ta("printInvoice")} />
        </div>
      </div>

      <div className="grid gap-4 rounded-xl border border-border p-4 text-sm md:grid-cols-2">
        <div>
          <p className="text-xs uppercase text-muted-foreground">{ta("customer")}</p>
          <p className="font-medium">{order.userName}</p>
          <p className="text-muted-foreground">{order.userEmail}</p>
        </div>
        <div>
          <OrderStatusControl orderId={order.id} initialStatus={order.status} initialTrackingLink={order.trackingNumber || ""} />
        </div>
        <div>
          {order.paymentMethod === "cod" && (order.paymentStatus === "pending" || order.paymentStatus === "paid") ? (
            <PaymentStatusControl orderId={order.id} initialStatus={order.paymentStatus} />
          ) : (
            <>
              <p className="text-xs uppercase text-muted-foreground">{ta("payment")}</p>
              <p className="font-medium capitalize">{order.paymentMethod} / {order.paymentStatus}</p>
            </>
          )}
        </div>
        <div>
          <p className="text-xs uppercase text-muted-foreground">{ta("shippingAddress")}</p>
          <p>{order.shippingAddress}</p>
        </div>
        <div>
          <p className="text-xs uppercase text-muted-foreground">{ta("tracking")}</p>
          {isTrackingUrl(order.trackingNumber) ? (
            <a href={order.trackingNumber} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline underline-offset-4">
              {ta("openTrackingLink")}
            </a>
          ) : <p>{order.trackingNumber || ta("notAssigned")}</p>}
        </div>
      </div>

      <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-max text-sm [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th className="pb-2 pr-4">{ta("item")}</th>
              <th className="pb-2 pr-4">{ta("variant")}</th>
              <th className="pb-2 pr-4">{ta("qty")}</th>
              <th className="pb-2 pr-4">{ta("unitPrice")}</th>
              <th className="pb-2 pr-4">{ta("lineTotal")}</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item, idx) => (
              <tr key={`${item.productId}-${idx}`} className="border-t border-border">
                <td className="py-2 pr-4">
                  <div className="flex items-center gap-2">
                    <div className="relative h-10 w-10 overflow-hidden rounded-md bg-secondary">
                      <Image src={item.image} alt={item.name} fill className="object-cover" sizes="40px" />
                    </div>
                    <div>
                      <span>{item.name}</span>
                      {(order.status === "shipped" || order.status === "delivered") && (
                        <div className="no-print mt-1">
                          <OrderReturnControl key={item.id + item.returnedQuantity} orderId={order.id} item={item} canWrite={hasScope(user, "orders.write")} />
                        </div>
                      )}
                    </div>
                  </div>
                </td>
                <td className="py-2 pr-4">
                  {item.variantLabel || "—"}
                </td>
                <td className="py-2 pr-4">{item.quantity}</td>
                <td className="py-2 pr-4">{formatPrice(item.price, company.currency, company.defaultLanguage)}</td>
                <td className="py-2 pr-4">{formatPrice(item.price * item.quantity, company.currency, company.defaultLanguage)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 ml-auto max-w-sm space-y-1 text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">{ta("subtotal")}</span>
          <span>{formatPrice(order.subtotal, company.currency, company.defaultLanguage)}</span>
        </div>
        {order.discountAmount > 0 ? (
          <div className="flex justify-between">
            <span className="text-muted-foreground">
              {ta("discount")}{order.discountCode ? ` (${order.discountCode})` : ""}
            </span>
            <span className="text-emerald-700">-{formatPrice(order.discountAmount, company.currency, company.defaultLanguage)}</span>
          </div>
        ) : null}
        <div className="flex justify-between">
          <span className="text-muted-foreground">{ta("shipping")}</span>
          <span>{formatPrice(order.shippingCost, company.currency, company.defaultLanguage)}</span>
        </div>
        <div className="flex justify-between border-t border-border pt-2 text-base font-semibold">
          <span>{ta("orderTotal")}</span>
          <span>{formatPrice(order.total, company.currency, company.defaultLanguage)}</span>
        </div>
      </div>
      </div>
    </div>
  )
}
