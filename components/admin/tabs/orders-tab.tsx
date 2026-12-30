"use client"

import { useMemo, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { AdminPagination, useAdminPagination } from "@/components/admin/admin-pagination"
import { AdminActionsMenu } from "@/components/admin/admin-actions-menu"
import { Button } from "@/components/ui/button"
import { OrderStatusControl } from "@/components/admin/order-status-control"
import { useStoreSettings } from "@/lib/store-settings-context"
import { formatPrice } from "@/lib/money"
import { useFormatter, useTranslations } from "next-intl"
import { ArrowLeft } from "lucide-react"
import { Input } from "@/components/ui/input"

type AdminOrderItem = {
  productId: string | null
  name: string
  image: string
  variantLabel: string
  quantity: number
  price: number
}

type AdminOrder = {
  id: string
  orderNumber: string
  createdAt: string
  status: "processing" | "shipped" | "delivered" | "cancelled"
  paymentMethod: "cod" | "mollie"
  paymentStatus: "pending" | "paid" | "failed" | "canceled" | "expired"
  subtotal: number
  shippingCost: number
  discountCode: string | null
  discountAmount: number
  total: number
  shippingAddress: string
  trackingNumber: string | null
  userEmail: string
  userName: string
  items: AdminOrderItem[]
}

type Props = {
  orders: AdminOrder[]
  selectedOrder: AdminOrder | null
  onSelectOrder: (orderId: string | null) => void
}

function isTrackingUrl(value: string | null): value is string {
  if (!value) return false
  try {
    const url = new URL(value)
    return url.protocol === "http:" || url.protocol === "https:"
  } catch {
    return false
  }
}

export function AdminOrdersTab({ orders, selectedOrder, onSelectOrder }: Props) {
  const { currency, language } = useStoreSettings()
  const ta = useTranslations("admin")
  const format = useFormatter()
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState("all")
  const [payment, setPayment] = useState("all")
  const filteredOrders = useMemo(() => {
    const term = search.trim().toLowerCase()
    return orders.filter((order) => {
      const matchesSearch = !term || [order.orderNumber, order.userName, order.userEmail].some((value) => value.toLowerCase().includes(term))
      const matchesStatus = status === "all" || order.status === status
      const matchesPayment = payment === "all" || order.paymentStatus === payment || order.paymentMethod === payment
      return matchesSearch && matchesStatus && matchesPayment
    })
  }, [orders, payment, search, status])
  const { currentPage, paginatedItems, pageSize, showPagination, setCurrentPage } = useAdminPagination(filteredOrders, 12)

  return (
    <div className="-m-4 flex h-[calc(100%+2rem)] flex-col bg-card p-3 sm:-m-6 sm:h-[calc(100%+3rem)] sm:p-4 lg:-m-8 lg:h-[calc(100%+4rem)] lg:p-5">
      {!selectedOrder ? (
        <>
          <div className="mb-4 grid gap-2 sm:grid-cols-[minmax(220px,1fr)_180px_180px]">
            <Input value={search} onChange={(event) => { setSearch(event.target.value); setCurrentPage(1) }} placeholder={ta("searchOrders")} />
            <select value={status} onChange={(event) => { setStatus(event.target.value); setCurrentPage(1) }} className="h-9 rounded-md border bg-background px-3 text-sm">
              <option value="all">{ta("allStatuses")}</option><option value="processing">{ta("processing")}</option><option value="shipped">{ta("shipped")}</option><option value="delivered">{ta("delivered")}</option><option value="cancelled">{ta("cancelled")}</option>
            </select>
            <select value={payment} onChange={(event) => { setPayment(event.target.value); setCurrentPage(1) }} className="h-9 rounded-md border bg-background px-3 text-sm">
              <option value="all">{ta("allPayments")}</option><option value="paid">{ta("paid")}</option><option value="pending">{ta("pending")}</option><option value="failed">{ta("failed")}</option><option value="cod">COD</option><option value="mollie">Mollie</option>
            </select>
          </div>
          <div className="min-h-0 flex-1 overflow-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <table className="w-full min-w-max text-sm [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap">
              <thead>
                <tr className="text-left text-muted-foreground">
                  {(['order','date','customer','status','payment','total','action'] as const).map(label => <th key={label} className={`pb-2 pr-4 ${label === "action" ? "text-right" : ""}`}>{ta(label)}</th>)}
                </tr>
              </thead>
              <tbody>
                {paginatedItems.map((order) => (
                  <tr key={order.id} className="border-t border-border">
                    <td className="py-2 pr-4">
                      <button type="button" className="font-medium text-foreground hover:text-primary" onClick={() => onSelectOrder(order.id)}>
                        {order.orderNumber}
                      </button>
                    </td>
                    <td className="py-2 pr-4">{format.dateTime(new Date(order.createdAt), { year: "numeric", month: "numeric", day: "numeric" })}</td>
                    <td className="py-2 pr-4">{order.userName}</td>
                    <td className="py-2 pr-4 capitalize">{order.status}</td>
                    <td className="py-2 pr-4 capitalize">{order.paymentMethod} / {order.paymentStatus}</td>
                    <td className="py-2 pr-4">{formatPrice(order.total, currency, language)}</td>
                    <td className="py-2 pr-4 text-right">
                      <div className="hidden justify-end gap-2 sm:flex">
                        <Button size="sm" variant="outline" asChild>
                          <Link href={`/admin/orders/${order.id}/invoice`}>{ta("print")}</Link>
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => onSelectOrder(order.id)}>
                          {ta("open")}
                        </Button>
                      </div>
                      <div className="flex justify-end sm:hidden"><AdminActionsMenu label={`Actions for order ${order.orderNumber}`} actions={[{ label: "Print", href: `/admin/orders/${order.id}/invoice` }, { label: "Open", onSelect: () => onSelectOrder(order.id) }]} /></div>
                    </td>
                  </tr>
                ))}
                {filteredOrders.length === 0 ? (
                  <tr className="border-t border-border">
                    <td colSpan={7} className="py-10 text-center text-sm text-muted-foreground">{ta("noMatchingOrders")}</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          {showPagination ? (
            <AdminPagination currentPage={currentPage} totalItems={filteredOrders.length} pageSize={pageSize} onPageChange={setCurrentPage} />
          ) : null}
        </>
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <Button type="button" variant="outline" size="icon-sm" className="mt-0.5 shrink-0" onClick={() => onSelectOrder(null)} aria-label={ta("backToOrders")} title={ta("backToOrders")}>
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <div className="min-w-0">
                <h3 className="break-words text-xl font-semibold text-foreground sm:break-normal">Order {selectedOrder.orderNumber}</h3>
                <p className="text-sm text-muted-foreground">{ta("placed")} {format.dateTime(new Date(selectedOrder.createdAt), { dateStyle: "medium", timeStyle: "short" })}</p>
              </div>
            </div>
            <div className="no-print grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
              <Button className="w-full sm:w-auto" asChild>
                <Link href={`/admin/orders/${selectedOrder.id}/invoice?from=order`}>{ta("printInvoice")}</Link>
              </Button>
              <Button className="w-full sm:w-auto" variant="outline" onClick={() => onSelectOrder(null)}>
                Back to Orders
              </Button>
            </div>
          </div>

          <div className="grid gap-4 rounded-xl border border-border p-4 text-sm md:grid-cols-2">
            <div>
              <p className="text-xs uppercase text-muted-foreground">{ta("customer")}</p>
              <p className="font-medium">{selectedOrder.userName}</p>
              <p className="text-muted-foreground">{selectedOrder.userEmail}</p>
            </div>
            <div>
              <OrderStatusControl orderId={selectedOrder.id} initialStatus={selectedOrder.status} initialTrackingLink={selectedOrder.trackingNumber || ""} />
            </div>
            <div>
              <p className="text-xs uppercase text-muted-foreground">{ta("payment")}</p>
              <p className="font-medium capitalize">{selectedOrder.paymentMethod} / {selectedOrder.paymentStatus}</p>
            </div>
            <div>
              <p className="text-xs uppercase text-muted-foreground">{ta("shippingAddress")}</p>
              <p>{selectedOrder.shippingAddress}</p>
            </div>
            <div>
              <p className="text-xs uppercase text-muted-foreground">{ta("tracking")}</p>
              {isTrackingUrl(selectedOrder.trackingNumber) ? (
                <a href={selectedOrder.trackingNumber} target="_blank" rel="noopener noreferrer" className="break-all font-medium text-primary underline underline-offset-4">
                  {selectedOrder.trackingNumber}
                </a>
              ) : <p>{selectedOrder.trackingNumber || "Not assigned"}</p>}
            </div>
          </div>

          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-max text-sm [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap">
              <thead>
                <tr className="text-left text-muted-foreground">
                  {(['item','variant','qty','unitPrice','lineTotal'] as const).map(label => <th key={label} className="pb-2 pr-4">{ta(label)}</th>)}
                </tr>
              </thead>
              <tbody>
                {selectedOrder.items.map((item, idx) => (
                  <tr key={`${item.productId}-${idx}`} className="border-t border-border">
                    <td className="py-2 pr-4">
                      <div className="flex items-center gap-2">
                        <div className="relative h-10 w-10 overflow-hidden rounded-md bg-secondary">
                          <Image src={item.image} alt={item.name} fill className="object-cover" sizes="40px" />
                        </div>
                        <span>{item.name}</span>
                      </div>
                    </td>
                    <td className="py-2 pr-4">
                      {item.variantLabel || "—"}
                    </td>
                    <td className="py-2 pr-4">{item.quantity}</td>
                    <td className="py-2 pr-4">{formatPrice(item.price, currency, language)}</td>
                    <td className="py-2 pr-4">{formatPrice(item.price * item.quantity, currency, language)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 ml-auto max-w-sm space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">{ta("subtotal")}</span>
              <span>{formatPrice(selectedOrder.subtotal, currency, language)}</span>
            </div>
            {selectedOrder.discountAmount > 0 ? (
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  Discount{selectedOrder.discountCode ? ` (${selectedOrder.discountCode})` : ""}
                </span>
                <span className="text-emerald-700">-{formatPrice(selectedOrder.discountAmount, currency, language)}</span>
              </div>
            ) : null}
            <div className="flex justify-between">
              <span className="text-muted-foreground">{ta("shipping")}</span>
              <span>{formatPrice(selectedOrder.shippingCost, currency, language)}</span>
            </div>
            <div className="flex justify-between border-t border-border pt-2 text-base font-semibold">
              <span>{ta("orderTotal")}</span>
              <span>{formatPrice(selectedOrder.total, currency, language)}</span>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
