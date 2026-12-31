import { domainToASCII } from "node:url"
import { isIP } from "node:net"
import { z } from "zod"
const reserved = new Set(["admin", "api", "www", "mail", "support", "platform", "hooks"])
const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
export const details = z.object({
  name: z.string().trim().min(2).max(100),
  owner_name: z.string().trim().min(2).max(100),
  owner_email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  default_locale: z.enum(["nl", "en"]),
  currency: z.enum(["EUR", "USD"]),
})
export const registrationFor = (domain) =>
  details.extend({
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(label)
      .refine((s) => !reserved.has(s)),
    hostname: z
      .string()
      .trim()
      .max(254)
      .refine((s) => !/[\s:/@?#\\%]/.test(s))
      .transform((s) => (s ? domainToASCII(s.replace(/\.$/, "")).toLowerCase() : ""))
      .refine(
        (s) =>
          !s ||
          (s.length <= 253 &&
            !isIP(s) &&
            s.includes(".") &&
            s.split(".").every((l) => label.test(l)) &&
            ((domain === "localhost" && s.endsWith(".demo.localhost")) ||
              (s !== domain && !s.endsWith("." + domain) && !s.endsWith(".localhost")))),
      )
      .default(""),
    request_key: z.uuid(),
  })
