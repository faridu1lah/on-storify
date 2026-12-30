"use client"

import Image from "next/image"
import Link from "next/link"
import { useMemo, useState } from "react"
import { BarChart3, CircleDollarSign, PackageCheck, ReceiptText, ShoppingCart, Users, type LucideIcon } from "lucide-react"
import { Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { AdminPagination, useAdminPagination } from "@/components/admin/admin-pagination"
import { useStoreSettings } from "@/lib/store-settings-context"
import { formatPrice } from "@/lib/money"
import { useNow, useTimeZone, useTranslations } from "next-intl"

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
  total: number
  shippingAddress: string
  trackingNumber: string | null
  userEmail: string
  userName: string
  items: AdminOrderItem[]
}

type AdminStats = {
  users: number
  products: number
  orders: number
  collections: number
}

function MetricCard({ label, value, growth, periodLabel, icon: Icon }: { label: string; value: string; growth: number; periodLabel: string; icon: LucideIcon }) {
  return (
    <div className="min-w-0 border-r p-2.5 last:border-r-0 sm:p-4">
      <p className="flex items-center gap-1.5 truncate text-[11px] text-muted-foreground sm:gap-2 sm:text-sm"><Icon className="size-4 shrink-0 text-primary sm:size-5" aria-hidden="true" />{label}</p>
      <p className="mt-2 truncate text-lg font-bold tracking-tight text-foreground sm:mt-3 sm:text-2xl">{value}</p>
      <div className="mt-2 flex flex-col items-start gap-1 text-[10px] sm:flex-row sm:items-center sm:gap-1.5 sm:text-xs"><span className={`whitespace-nowrap rounded-md px-1.5 py-1 font-medium sm:px-2 ${growth >= 0 ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>{growth >= 0 ? "↑" : "↓"} {growth >= 0 ? "+" : "-"}{Math.abs(growth)}%</span><span className="whitespace-nowrap text-muted-foreground">/ {periodLabel}</span></div>
    </div>
  )
}

function growthPercent(current: number, previous: number) {
  if (previous === 0) return current > 0 ? 100 : 0
  return Math.round(((current - previous) / previous) * 100)
}

type Props = {
  revenue: number
  stats: AdminStats
  orders: AdminOrder[]
}

function PerformanceRing({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center text-center">
      <div className="grid h-20 w-20 place-items-center rounded-full" style={{ background: `conic-gradient(${color} ${value * 3.6}deg, #ececec 0)` }}>
        <div className="grid h-16 w-16 place-items-center rounded-full bg-card text-sm font-bold">{value}%</div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{label}</p>
    </div>
  )
}

export function AdminOverviewTab({ revenue, stats, orders }: Props) {
  const { currency, language } = useStoreSettings()
  const { currentPage, paginatedItems, setCurrentPage } = useAdminPagination(orders, 8, { adaptive: false })
  const ta = useTranslations("admin")
  const [statusFilter, setStatusFilter] = useState<"all" | AdminOrder["status"]>("all")
  const now = useNow()
  const timeZone = useTimeZone()
  const calendar = useMemo(() => new Intl.DateTimeFormat("en-GB", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }), [timeZone])
  const [, month, year] = calendar.format(now).split("/").map(Number)
  const currentMonth = year * 12 + month - 1
  const previousMonth = currentMonth - 1
  const datedOrders = useMemo(() => orders.map(order => {
    const [day, month, year] = calendar.format(new Date(order.createdAt)).split("/").map(Number)
    return { order, day, monthIndex: year * 12 + month - 1 }
  }), [calendar, orders])
  const chartData = useMemo(() => {
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
    const days = Array.from({ length: daysInMonth }, (_, index) => {
      return { label: String(index + 1).padStart(2, "0"), orders: 0, previousOrders: 0, revenue: 0, previousRevenue: 0, cumulative: 0 }
    })
    datedOrders.forEach(({ order, day: dayNumber, monthIndex }) => {
      if (statusFilter !== "all" && order.status !== statusFilter) return
      const day = days[dayNumber - 1]
      if (!day) return
      if (monthIndex === currentMonth) {
        day.orders += 1
        day.revenue += Number(order.total)
      }
      if (monthIndex === previousMonth) {
        day.previousOrders += 1
        day.previousRevenue += Number(order.total)
      }
    })
    let cumulative = 0
    return days.map((day) => ({ ...day, cumulative: (cumulative += day.revenue) }))
  }, [datedOrders, statusFilter, year, month, currentMonth, previousMonth])
  const monthFormat = new Intl.DateTimeFormat(language, { month: "long", timeZone: "UTC" })
  const currentMonthLabel = monthFormat.format(Date.UTC(year, month - 1, 1))
  const previousMonthLabel = monthFormat.format(Date.UTC(year, month - 2, 1))
  const currentMonthRevenue = chartData.reduce((sum, day) => sum + day.revenue, 0)
  const previousMonthRevenue = chartData.reduce((sum, day) => sum + day.previousRevenue, 0)
  const revenueGrowth = previousMonthRevenue > 0 ? Math.round(((currentMonthRevenue - previousMonthRevenue) / previousMonthRevenue) * 100) : null
  const monthlySummary = useMemo(() => {
    const currentOrders = datedOrders.filter(item => item.monthIndex === currentMonth).map(item => item.order)
    const previousOrders = datedOrders.filter(item => item.monthIndex === previousMonth).map(item => item.order)
    return {
      revenue: growthPercent(currentOrders.reduce((sum, order) => sum + Number(order.total), 0), previousOrders.reduce((sum, order) => sum + Number(order.total), 0)),
      orders: growthPercent(currentOrders.length, previousOrders.length),
      customers: growthPercent(new Set(currentOrders.map((order) => order.userEmail)).size, new Set(previousOrders.map((order) => order.userEmail)).size),
    }
  }, [datedOrders, currentMonth, previousMonth])
  const currentMonthOrders = chartData.reduce((sum, day) => sum + day.orders, 0)
  const previousMonthOrders = chartData.reduce((sum, day) => sum + day.previousOrders, 0)
  const monthlyGrowth = previousMonthOrders > 0 ? Math.round(((currentMonthOrders - previousMonthOrders) / previousMonthOrders) * 100) : null
  const orderCount = orders.length
  const deliveredPercent = orderCount ? Math.round((orders.filter((order) => order.status === "delivered").length / orderCount) * 100) : 0
  const activePercent = orderCount ? Math.round((orders.filter((order) => order.status === "processing" || order.status === "shipped").length / orderCount) * 100) : 0
  const cancelledPercent = orderCount ? Math.round((orders.filter((order) => order.status === "cancelled").length / orderCount) * 100) : 0

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] space-y-3 bg-card p-4 sm:-m-6 sm:min-h-[calc(100%+3rem)] sm:p-6 lg:-m-8 lg:min-h-[calc(100%+4rem)] lg:p-3">
      <div className="grid gap-3 xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)] xl:grid-rows-[auto_auto]">
        <div className="grid gap-3 xl:contents">
          <div className="grid grid-cols-3 overflow-hidden rounded-xl border bg-card shadow-xs xl:col-start-1 xl:row-start-1">
            <MetricCard label={ta("totalRevenue")} value={formatPrice(revenue, currency, language)} growth={monthlySummary.revenue} periodLabel={ta("month")} icon={CircleDollarSign} />
            <MetricCard label={ta("orders")} value={String(stats.orders || orders.length)} growth={monthlySummary.orders} periodLabel={ta("month")} icon={ShoppingCart} />
            <MetricCard label={ta("customers")} value={String(stats.users)} growth={monthlySummary.customers} periodLabel={ta("month")} icon={Users} />
          </div>

          <div className="rounded-xl border bg-card p-3 shadow-xs xl:col-start-1 xl:row-start-2">
            <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 font-semibold"><BarChart3 className="size-6 text-primary" aria-hidden="true" />{ta("orderAnalytics")}</h3><div className="flex items-center gap-2"><label className="text-xs text-muted-foreground">{ta("status")}:</label><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)} className="h-8 rounded-lg border bg-background px-2 text-xs"><option value="all">{ta("allStatuses")}</option><option value="processing">{ta("inProgress")}</option><option value="shipped">{ta("shipped")}</option><option value="delivered">{ta("delivered")}</option><option value="cancelled">{ta("cancelled")}</option></select></div></div>
            <div className="mt-2 flex items-center justify-between gap-3"><div className="flex items-center gap-2 whitespace-nowrap"><p className="text-2xl font-bold">{currentMonthOrders}</p>{monthlyGrowth === null ? <p className="text-xs text-muted-foreground">{ta("noOrdersInPreviousMonth")}</p> : <div className="flex items-center gap-1.5 text-xs"><span className={`rounded-md px-2 py-1 font-medium ${monthlyGrowth >= 0 ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>{monthlyGrowth >= 0 ? "↑" : "↓"} {Math.abs(monthlyGrowth)}%</span><span className="text-muted-foreground">/ {ta("month")}</span></div>}</div><div className="flex shrink-0 gap-3 whitespace-nowrap text-[11px] text-muted-foreground"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-primary" />{currentMonthLabel}</span><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-muted-foreground" />{previousMonthLabel}</span></div></div>
            <div className="mt-2 h-56">
              <ResponsiveContainer width="100%" height="100%"><LineChart data={chartData}><CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.35} /><XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} interval="preserveStartEnd" /><YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} fontSize={11} /><Tooltip /><Line type="monotone" dataKey="previousOrders" name={previousMonthLabel} stroke="#a3a3a3" strokeWidth={2} strokeDasharray="4 4" dot={false} /><Line type="monotone" dataKey="orders" name={currentMonthLabel} stroke="var(--primary)" strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} /></LineChart></ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="grid gap-3 xl:contents">
          <div className="rounded-xl border bg-card p-3 shadow-xs xl:col-start-2 xl:row-start-1">
            <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 font-semibold"><PackageCheck className="size-6 text-primary" aria-hidden="true" />{ta("orderPerformance")}</h3><span className="text-xs text-muted-foreground">{ta("allTime")}</span></div>
            <div className="mt-4 flex gap-2">
              <PerformanceRing label={ta("delivered")} value={deliveredPercent} color="#36b37e" />
              <PerformanceRing label={ta("inProgress")} value={activePercent} color="#f59e0b" />
              <PerformanceRing label={ta("cancelled")} value={cancelledPercent} color="#ef4444" />
            </div>
          </div>

          <div className="flex h-full flex-col rounded-xl border bg-card p-3 shadow-xs xl:col-start-2 xl:row-start-2">
            <h3 className="flex items-center gap-2 text-lg font-semibold"><CircleDollarSign className="size-6 text-primary" aria-hidden="true" />{ta("revenueProfile")}</h3>
            <div className="mt-4 flex items-center gap-2 whitespace-nowrap"><p className="text-2xl font-bold">{formatPrice(currentMonthRevenue, currency, language)}</p>{revenueGrowth !== null ? <><span className={`rounded-md px-2 py-1 text-xs font-medium ${revenueGrowth >= 0 ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>{revenueGrowth >= 0 ? "↑" : "↓"} {Math.abs(revenueGrowth)}%</span><span className="text-xs text-muted-foreground">/ {ta("month")}</span></> : null}</div>
            <div className="mt-2 h-56 flex-1">
              <ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData}><defs><linearGradient id="revenue-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="var(--primary)" stopOpacity={0.28} /><stop offset="95%" stopColor="var(--primary)" stopOpacity={0.02} /></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.35} /><XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} interval="preserveStartEnd" /><YAxis tickLine={false} axisLine={false} width={45} fontSize={11} /><Tooltip /><Area type="monotone" dataKey="cumulative" name={ta("revenue")} stroke="var(--primary)" strokeWidth={2.5} fill="url(#revenue-fill)" /></AreaChart></ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border bg-card p-3 shadow-xs">
          <div className="flex items-end justify-between gap-4">
            <div><h3 className="flex items-center gap-2 text-lg font-semibold"><ReceiptText className="size-6 text-primary" aria-hidden="true" />{ta("recentOrders")}</h3><p className="mt-1 text-sm text-muted-foreground">{ta("keepTrackOfRecentOrderActivity")}</p></div>
            <Link href="/admin/orders" className="text-sm font-medium text-primary hover:underline">{ta("viewAll")}</Link>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-max text-sm [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap">
              <thead>
                <tr className="text-left text-muted-foreground">
                  {(['order','item','customer','status','payment','total'] as const).map((label) => <th key={label} className="pb-2 pr-4">{ta(label)}</th>)}
                </tr>
              </thead>
              <tbody>
                {paginatedItems.map((order) => {
                  const firstItem = order.items[0]
                  return (
                    <tr key={order.id} className="border-t border-border">
                      <td className="py-2 pr-4">
                        <Link href={`/admin/orders/${order.id}`} className="font-medium text-foreground transition-colors hover:text-primary hover:underline">
                          {order.orderNumber}
                        </Link>
                      </td>
                      <td className="py-2 pr-4">
                        {firstItem ? (
                          <div className="flex items-center gap-2">
                            <div className="relative h-9 w-9 overflow-hidden rounded-md bg-secondary">
                              <Image src={firstItem.image} alt={firstItem.name} fill className="object-cover" sizes="36px" />
                            </div>
                            <span className="line-clamp-1">{firstItem.name}</span>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">{ta("noItems")}</span>
                        )}
                      </td>
                      <td className="py-2 pr-4">{order.userName}</td>
                      <td className="py-2 pr-4 capitalize">{order.status}</td>
                      <td className="py-2 pr-4 capitalize">{order.paymentStatus}</td>
                      <td className="py-2 pr-4">{formatPrice(order.total, currency, language)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {orders.length > 8 ? (
            <AdminPagination currentPage={currentPage} totalItems={orders.length} pageSize={8} onPageChange={setCurrentPage} />
          ) : null}
      </div>
    </div>
  )
}
