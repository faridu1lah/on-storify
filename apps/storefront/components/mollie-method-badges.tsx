import Image from "next/image"
import { cn } from "@/lib/utils"

const mollieMethods = [
  { src: "/mollie/iDeal-Wero.svg", alt: "iDEAL and Wero" },
  { src: "/mollie/Bancontact.svg", alt: "Bancontact" },
  { src: "/mollie/ApplePay.svg", alt: "Apple Pay" },
  { src: "/mollie/GPay.svg", alt: "Google Pay" },
  { src: "/mollie/PayPal.svg", alt: "PayPal" },
  { src: "/mollie/Visa.svg", alt: "Visa" },
  { src: "/mollie/Mastercard.svg", alt: "Mastercard" },
  // { src: "/mollie/Maestro.svg", alt: "Maestro" },
] as const

export function MollieMethodBadges({
  className,
}: {
  className?: string
}) {
  return (
    <div className="mt-6 flex flex-col gap-2">
      <p className="text-center text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">
        Secure Payments
      </p>
      <div className={cn("flex flex-nowrap items-center justify-center gap-1 overflow-hidden", className)}>
        {mollieMethods.map((method) => (
          <div key={method.src} className="flex items-center justify-center">
            <Image
              src={method.src}
              alt={method.alt}
              width={98}
              height={40}
              className="h-auto w-auto max-w-10 sm:max-w-11"
            />
          </div>
        ))}
      </div>
    </div>
  )
}
