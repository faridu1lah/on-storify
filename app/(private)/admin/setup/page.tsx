import { SetupWizardScreen } from "@/components/admin/setup-wizard-screen"
import { getSetupWizardData } from "@/lib/services/shop-setup.service"

export const dynamic = "force-dynamic"

export default async function AdminSetupPage() {
  const data = await getSetupWizardData()

  return (
    <SetupWizardScreen
      shippingRules={data.shippingRules}
      initialStatus={data.status}
      initialSettings={{
        publicUrl: data.settings.publicUrl,
        name: data.settings.name,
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
