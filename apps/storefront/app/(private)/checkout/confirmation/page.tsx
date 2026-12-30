import Link from "next/link"
import { AlertCircle, BadgeCheck, Mail, Truck, UserCheck } from "lucide-react"
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav"
import { ProductCard } from "@/components/product-card"
import { Button } from "@/components/ui/button"
import { syncMolliePaymentForOrder } from "@/lib/services/orders.service"
import { getSuggestedProducts } from "@/lib/services/products.service"
import { getTranslations } from "next-intl/server"

interface CheckoutConfirmationPageProps {
  searchParams: Promise<{
    order?: string
    guest?: string
    email?: string
    pendingActivation?: string
    setupLink?: string
    provider?: string
  }>
}

export default async function CheckoutConfirmationPage({ searchParams }: CheckoutConfirmationPageProps) {
  const t = await getTranslations("checkout")
  const cartT = await getTranslations("cart")
  const params = await searchParams
  const orderNumber = params.order?.trim() || null
  const isGuest = params.guest === "1"
  const email = params.email?.trim() || null
  const pendingActivation = params.pendingActivation === "1"
  const setupLink = params.setupLink?.trim() || null
  const provider = params.provider?.trim() || null
  const mollieOrder = provider === "mollie" && orderNumber ? await syncMolliePaymentForOrder(orderNumber) : null
  const suggestedProducts = await getSuggestedProducts(4).catch(() => [])
  const paymentStatus = mollieOrder?.paymentStatus ?? "paid"
  const isPending = paymentStatus === "pending"
  const isFailed = paymentStatus === "failed" || paymentStatus === "canceled" || paymentStatus === "expired"
  const title = isPending ? t("paymentPending") : isFailed ? t("paymentNotCompleted") : t("orderConfirmed")
  const intro = isPending
    ? t("pendingIntro")
    : isFailed
      ? t("failedIntro")
      : t("confirmedIntro")

  return (
    <main className="min-h-[70vh] pt-18">
      <div className="mx-auto max-w-7xl px-5 pt-8 sm:px-6 lg:px-8 lg:pt-10">
        <BreadcrumbNav items={[{ label: t("home"), href: "/" }, { label: t("checkout"), href: "/checkout" }, { label: t("confirmation") }]} />
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
      </div>

      <section className="mx-auto max-w-7xl px-5 py-8 sm:px-6 lg:px-8 lg:py-10">
        <div>
          <div className="flex items-start gap-3">
            {isFailed ? <AlertCircle className="mt-0.5 h-6 w-6 text-destructive" /> : <BadgeCheck className="mt-0.5 h-6 w-6 text-primary" />}
            <div>
              <p className="text-lg font-semibold text-foreground">{intro}</p>
              {orderNumber ? (
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("orderNumber")}: <span className="font-semibold text-foreground">{orderNumber}</span>
                </p>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">{t("processingQueue")}</p>
              )}
            </div>
          </div>

          <div className="mt-6 space-y-3 rounded-xl border border-border p-4">
            <p className="text-sm font-semibold text-foreground">{t("whatHappensNext")}</p>
            {isPending ? (
              <div className="flex items-start gap-2 text-sm text-muted-foreground">
                <Mail className="mt-0.5 h-4 w-4 text-primary" />
                <p>{t("pendingNext")}</p>
              </div>
            ) : null}
            {isFailed ? (
              <div className="flex items-start gap-2 text-sm text-muted-foreground">
                <AlertCircle className="mt-0.5 h-4 w-4 text-destructive" />
                <p>{t("failedNext")}</p>
              </div>
            ) : null}
            {!isPending && !isFailed ? (
              <>
                <div className="flex items-start gap-2 text-sm text-muted-foreground">
                  <Mail className="mt-0.5 h-4 w-4 text-primary" />
                  <p>
                    {email ? t("confirmationEmailTo", { email }) : t("confirmationEmail")}
                  </p>
                </div>
                <div className="flex items-start gap-2 text-sm text-muted-foreground">
                  <Truck className="mt-0.5 h-4 w-4 text-primary" />
                  <p>{t("shippingNext")}</p>
                </div>
              </>
            ) : null}
            {isGuest && pendingActivation && !isPending && !isFailed ? (
              <div className="flex items-start gap-2 text-sm text-muted-foreground">
                <UserCheck className="mt-0.5 h-4 w-4 text-primary" />
                <p>{t("activationNext")}</p>
              </div>
            ) : null}
          </div>

          {setupLink ? (
            <div className="mt-4 rounded-md border border-border bg-secondary/50 p-3">
              <p className="text-xs text-muted-foreground">{t("devSetupLink")}</p>
              <a href={setupLink} className="text-sm text-primary underline break-all">{setupLink}</a>
            </div>
          ) : null}

          <div className="mt-6 flex flex-wrap gap-2">
            {isFailed ? (
              <Button asChild>
                <Link href="/checkout">{t("backToCheckout")}</Link>
              </Button>
            ) : (
              <Button asChild>
                <Link href="/shop">{t("continueShopping")}</Link>
              </Button>
            )}
            {!isGuest ? (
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
