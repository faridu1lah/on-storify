import "server-only"
import { z } from "zod"
import { onboarding } from "@/lib/onboarding"
import { getShopSetupStatus } from "./shop-setup.service"
import { getCompanySettings } from "./company.service"
import { getAdminShippingRules } from "./shipping-rules.service"
import { setupDestination } from "@/lib/setup-shipping"
import { isMollieConfigured } from "./payments/mollie.service"

export async function publication() {
  const { draft } = await onboarding("read")
  const [status, shop, rules] = await Promise.all([
    getShopSetupStatus(),
    getCompanySettings({ fresh: true }),
    getAdminShippingRules({ fresh: true }),
  ])
  const ready =
    shop.paymentMethods.includes("cod") ||
    (shop.paymentMethods.includes("mollie") && (await isMollieConfigured()))
  const checks = [
    ["Inrichting afgerond en wijzigingen verwerkt", status.wizardCompleted && draft?.completed === true],
    ["Bedrijfsgegevens en huisstijl", status.tasks.some((t) => t.id === "shop-details" && t.completed)],
    [
      "Homepage en navigatie",
      status.tasks.filter((t) => ["active-homepage", "store-menus"].includes(t.id)).every((t) => t.completed),
    ],
    [
      "Verzendtarief voor elk land",
      shop.deliveryCountries.length > 0 &&
        shop.deliveryCountries.every((c) => setupDestination(rules, c).covered),
    ],
    ["Betaalmethode beschikbaar", ready],
    [
      "Contactadres en bestelmeldingen",
      [shop.contactEmail, shop.orderNotificationEmail].every((s) => z.email().safeParse(s).success),
    ],
    ["Actief winkeladres", Boolean(shop.publicUrl)],
  ] as const
  return { checks, ready: checks.every(([, ok]) => ok), origin: shop.publicUrl }
}
