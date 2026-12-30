import Link from "next/link"
import { getTranslations } from "next-intl/server"
import { ArrowLeft, Search, ShoppingBag } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getCompanySettings } from "@/lib/services/company.service"
import { getCollections } from "@/lib/services/collections.service"

export default async function NotFoundPage() {
  const [settings, collections, t] = await Promise.all([getCompanySettings(), getCollections(), getTranslations()])

  return (
    <main className="min-h-svh bg-background pt-18">
      <section className="border-b border-border bg-[linear-gradient(180deg,rgba(119,27,52,0.06),rgba(250,248,245,0.92))]">
        <div className="mx-auto max-w-7xl px-6 py-20 lg:px-8 lg:py-28">
          <p className="text-sm font-medium uppercase tracking-[0.35em] text-primary/75">404</p>
          <h1 className="mt-5 max-w-3xl font-serif text-5xl font-semibold tracking-tight text-foreground md:text-7xl">
            {t("notFound.title")}
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-7 text-muted-foreground md:text-lg">
            {t("notFound.description", { shopName: settings.name })}
          </p>

          <div className="mt-10 flex flex-col gap-4 sm:flex-row">
            <Button asChild size="lg" className="rounded-none px-8 uppercase tracking-[0.2em]">
              <Link href="/shop">
                <ShoppingBag className="mr-2 h-4 w-4" />
                {t("notFound.continueShopping")}
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="rounded-none border-border bg-transparent px-8 uppercase tracking-[0.2em]"
            >
              <Link href="/">
                <ArrowLeft className="mr-2 h-4 w-4" />
                {t("notFound.backHome")}
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-14 lg:px-8 lg:py-20">
        <div className="grid gap-6 md:grid-cols-3">
          <div className="border border-border bg-card p-6">
            <div className="mb-4 inline-flex h-10 w-10 items-center justify-center border border-border text-primary">
              <ShoppingBag className="h-4 w-4" />
            </div>
            <h2 className="text-lg font-semibold text-foreground">{t("notFound.browseShop")}</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {t("notFound.browseDescription")}
            </p>
            <Link href="/shop" className="mt-5 inline-flex text-sm font-medium text-primary hover:text-primary/80">
              {t("notFound.openShop")}
            </Link>
          </div>

          <div className="border border-border bg-card p-6">
            <div className="mb-4 inline-flex h-10 w-10 items-center justify-center border border-border text-primary">
              <Search className="h-4 w-4" />
            </div>
            <h2 className="text-lg font-semibold text-foreground">{t("notFound.tryCollection")}</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {t("notFound.collectionDescription")}
            </p>
            <div className="mt-5 flex flex-col gap-2 text-sm">
              {collections.slice(0, 3).map((collection) => (
                <Link key={collection.slug} href={`/collections/${collection.slug}`} className="text-primary hover:text-primary/80">
                  {collection.title}
                </Link>
              ))}
              {collections.length === 0 ? <Link href="/shop" className="text-primary hover:text-primary/80">{t("notFound.openShop")}</Link> : null}
            </div>
          </div>

          <div className="border border-border bg-card p-6">
            <p className="text-xs font-medium uppercase tracking-[0.3em] text-primary/75">{t("notFound.needHelp")}</p>
            <h2 className="mt-4 text-lg font-semibold text-foreground">{t("notFound.helpTitle")}</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {t("notFound.helpDescription")}
            </p>
            <div className="mt-5 flex flex-col gap-2 text-sm">
              <Link href="/contact" className="text-primary hover:text-primary/80">
                {t("notFound.contactSupport")}
              </Link>
              <Link href="/account/orders" className="text-primary hover:text-primary/80">
                {t("notFound.viewOrders")}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
