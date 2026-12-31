import { z } from "zod"
const text = z.string().max(4000)
const link = z.object({ id: text, label: text, href: text })
export const draftSchema = z.object({
  step: z.number().int().min(0).max(3),
  rates: z.record(z.string().regex(/^[A-Z]{2}$/), z.object({ cost: text, max: text })),
  form: z.object({
    name: text,
    description: text,
    currency: z.enum(["EUR", "USD"]),
    defaultLanguage: z.enum(["nl", "en"]),
    cartBehavior: z.enum(["drawer", "page"]),
    paymentMethods: z.array(z.enum(["cod", "mollie"])),
    deliveryCountries: z.array(text),
    contactEmail: text,
    orderNotificationEmail: text,
    logoImageId: text.nullable(),
    logoUrl: text.nullable(),
    faviconImageId: text.nullable(),
    faviconUrl: text.nullable(),
    primaryColor: text,
    accentColor: text,
    backgroundColor: text,
    homePageId: text,
    headerMenuItems: z.array(link),
    footerSections: z.array(link.extend({ links: z.array(link) })),
  }),
})
export type SetupDraft = z.infer<typeof draftSchema>
