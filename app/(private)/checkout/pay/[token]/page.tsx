import Link from "next/link"
import { redirect } from "next/navigation"
import { AlertCircle } from "lucide-react"
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav"
import { ProductCard } from "@/components/product-card"
import { Button } from "@/components/ui/button"
import { getSessionUser } from "@/lib/auth"
import { restartMolliePaymentByToken } from "@/lib/services/orders.service"
import { getSuggestedProducts } from "@/lib/services/products.service"
import { getTranslations } from "next-intl/server"

interface RetryPaymentPageProps {
  params: Promise<{ token: string }>
}

export default async function RetryPaymentPage({ params }: RetryPaymentPageProps) {
  const t = await getTranslations("checkout")
  const cartT = await getTranslations("cart")
  const { token } = await params
  let result: Awaited<ReturnType<typeof restartMolliePaymentByToken>>

  try {
    result = await restartMolliePaymentByToken(token)
  } catch {
    const message = t("paymentLinkExpired")
    const [suggestedProducts, user] = await Promise.all([
      getSuggestedProducts(4).catch(() => []),
      getSessionUser(),
    ])

    return (
      <main className="min-h-[70vh] pt-18">
        <div className="mx-auto max-w-7xl px-5 pt-8 sm:px-6 lg:px-8 lg:pt-10">
          <BreadcrumbNav items={[{ label: t("home"), href: "/" }, { label: t("checkout"), href: "/checkout" }, { label: t("paymentLinkUnavailable") }]} />
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-foreground">{t("paymentLinkUnavailable")}</h1>
        </div>

        <section className="mx-auto max-w-7xl px-5 py-8 sm:px-6 lg:px-8 lg:py-10">
          <div>
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-6 w-6 text-destructive" />
              <div>
                <p className="text-lg font-semibold text-foreground">{t("paymentLinkUnavailable")}</p>
                <p className="mt-1 text-sm text-muted-foreground">{message}</p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/checkout">{t("backToCheckout")}</Link>
              </Button>
              <Button asChild variant="outline">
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

  if (result.kind === "paid") {
    redirect(`/checkout/confirmation?order=${encodeURIComponent(result.orderNumber)}&provider=mollie`)
  }

  redirect(result.checkoutUrl)
}
