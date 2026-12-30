import Link from "next/link"
import { AlertCircle, Mail } from "lucide-react"
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav"
import { ProductCard } from "@/components/product-card"
import { Button } from "@/components/ui/button"
import { getSessionUser } from "@/lib/auth"
import { syncMolliePaymentForOrder } from "@/lib/services/orders.service"
import { getSuggestedProducts } from "@/lib/services/products.service"
import { getTranslations } from "next-intl/server"

interface CheckoutCancelledPageProps {
  searchParams: Promise<{
    order?: string
    provider?: string
  }>
}

export default async function CheckoutCancelledPage({ searchParams }: CheckoutCancelledPageProps) {
  const t = await getTranslations("checkout")
  const cartT = await getTranslations("cart")
  const params = await searchParams
  const orderNumber = params.order?.trim() || null
  const provider = params.provider?.trim() || null
  const mollieOrder = provider === "mollie" && orderNumber ? await syncMolliePaymentForOrder(orderNumber) : null
  const suggestedProducts = await getSuggestedProducts(4).catch(() => [])
  const user = await getSessionUser()

  return (
    <main className="min-h-[70vh] pt-18">
      <div className="mx-auto max-w-7xl px-5 pt-8 sm:px-6 lg:px-8 lg:pt-10">
        <BreadcrumbNav items={[{ label: t("home"), href: "/" }, { label: t("checkout"), href: "/checkout" }, { label: t("paymentCancelled") }]} />
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-foreground">{t("paymentFailedTitle")}</h1>
      </div>

      <section className="mx-auto max-w-7xl px-5 py-8 sm:px-6 lg:px-8 lg:py-10">
        <div>
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-6 w-6 text-destructive" />
            <div>
              <p className="text-lg font-semibold text-foreground">{t("paymentCancelledIntro")}</p>
              {orderNumber ? (
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("orderNumber")}: <span className="font-semibold text-foreground">{orderNumber}</span>
                </p>
              ) : null}
            </div>
          </div>

          <div className="mt-6 space-y-3 rounded-xl border border-border p-4">
            <p className="text-sm font-semibold text-foreground">{t("whatHappensNext")}</p>
            <div className="flex items-start gap-2 text-sm text-muted-foreground">
              <Mail className="mt-0.5 h-4 w-4 text-primary" />
              <p>
                {mollieOrder?.retryEmailSent
                  ? t("retryEmailSent")
                  : t("retryPreparing")}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/shop">{t("continueShopping")}</Link>
            </Button>
            {user ? (
              <Button asChild variant="outline">
                <Link href="/account/orders">{t("viewOrders")}</Link>
              </Button>
            ) : null}
          </div>
        </div>

        {suggestedProducts.length > 0 ? (
          <section className="mt-14">
            <h2 className="mb-6 text-xl font-semibold text-foreground">{cartT("youMayAlsoLike")}</h2>
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
              {suggestedProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </section>
        ) : null}
      </section>
    </main>
  )
}
