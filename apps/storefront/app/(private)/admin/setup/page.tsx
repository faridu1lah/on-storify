import { inSetup, onboarding } from "@/lib/onboarding"
import { draftSchema } from "@/lib/setup-draft"
import { getSessionUser } from "@/lib/auth"
import { notFound } from "next/navigation"
import { SetupWizardScreen } from "@/components/admin/setup-wizard-screen"
import { getSetupWizardData } from "@/lib/services/shop-setup.service"

export const dynamic = "force-dynamic"

export default async function AdminSetupPage() {
  const user = await getSessionUser()
  if (user?.role !== "admin") notFound()
  const managed = await inSetup()
  const draft = managed ? draftSchema.safeParse((await onboarding("read")).draft).data : undefined
  const data = await getSetupWizardData()

  return (
    <SetupWizardScreen
      managed={managed}
      draft={draft}
      shippingRules={data.shippingRules}
      initialStatus={data.status}
      initialSettings={{
        publicUrl: data.settings.publicUrl,
        name: data.settings.name,
        contactEmail: data.settings.contactEmail || (managed ? user.email : ""),
        orderNotificationEmail: data.settings.orderNotificationEmail || (managed ? user.email : ""),
        description: data.settings.description,
        currency: data.settings.currency,
        defaultLanguage: data.settings.defaultLanguage,
        cartBehavior: data.settings.cartBehavior,
        paymentMethods: data.settings.paymentMethods,
        deliveryCountries: data.settings.deliveryCountries,
        logoImageId: data.settings.logoImageId,
        logoUrl: data.settings.logoUrl,
        faviconImageId: data.settings.faviconImageId,
        faviconUrl: data.settings.faviconUrl,
        primaryColor: data.settings.primaryColor,
        accentColor: data.settings.accentColor,
        backgroundColor: data.settings.backgroundColor,
      }}
      homePages={data.homePages.map((page) => ({
        id: page.id,
        title: page.title,
        slug: page.slug,
        heroImage: page.heroImage,
        isHomePage: page.isHomePage,
      }))}
      initialHeaderMenuItems={data.headerMenuItems}
      initialFooterSections={data.footerSections}
    />
  )
}
