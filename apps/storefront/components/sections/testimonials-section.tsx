import { Star } from "lucide-react"
import { cn } from "@/lib/utils"
import { useTranslations } from "next-intl"

const testimonials = [
  {
    name: "Farida Ahmadi",
    location: "The Hague, Netherlands",
    text: "The craftsmanship is absolutely breathtaking. I wore the dress to a wedding and received countless compliments. It made me feel deeply connected to my roots.",
    rating: 5,
  },
  {
    name: "Ahmad Karimi",
    location: "Antwerp, Belgium",
    text: "Finally, a brand that understands how to blend our traditions with modern style. The shalwar kameez fits perfectly and the quality is outstanding.",
    rating: 5,
  },
  {
    name: "Mariam Noori",
    location: "Amsterdam, Netherlands",
    text: "My bridal outfit was the highlight of my wedding. The intricate embroidery and attention to detail exceeded every expectation.",
    rating: 5,
  },
]

type TestimonialsSectionProps = {
  className?: string
  eyebrow?: string
  title?: string
  testimonialOneName?: string
  testimonialOneLocation?: string
  testimonialOneText?: string
  testimonialTwoName?: string
  testimonialTwoLocation?: string
  testimonialTwoText?: string
  testimonialThreeName?: string
  testimonialThreeLocation?: string
  testimonialThreeText?: string
  showGoogleBadge?: boolean
  googleRating?: string
  googleReviewCount?: string
  googleBusinessUrl?: string
  style?: React.CSSProperties
}

export function TestimonialsSection({
  className,
  eyebrow = "Testimonials",
  title = "Worn with Pride",
  testimonialOneName = testimonials[0].name,
  testimonialOneLocation = testimonials[0].location,
  testimonialOneText = testimonials[0].text,
  testimonialTwoName = testimonials[1].name,
  testimonialTwoLocation = testimonials[1].location,
  testimonialTwoText = testimonials[1].text,
  testimonialThreeName = testimonials[2].name,
  testimonialThreeLocation = testimonials[2].location,
  testimonialThreeText = testimonials[2].text,
  showGoogleBadge = false,
  googleRating = "4.9",
  googleReviewCount = "100",
  googleBusinessUrl = "",
  style,
}: TestimonialsSectionProps) {
  const t = useTranslations("sections")
  const numericGoogleRating = Math.max(0, Math.min(5, Number.parseFloat(googleRating) || 0))
  const resolvedTestimonials = [
    { name: testimonialOneName, location: testimonialOneLocation, text: testimonialOneText, rating: 5 },
    { name: testimonialTwoName, location: testimonialTwoLocation, text: testimonialTwoText, rating: 5 },
    { name: testimonialThreeName, location: testimonialThreeLocation, text: testimonialThreeText, rating: 5 },
  ].filter((testimonial) => testimonial.name || testimonial.text)

  return (
    <section className={cn("bg-secondary py-24 lg:py-32", className)} style={style}>
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        {/* Section heading */}
        <div className="mb-16 text-center">
          <p className="mb-3 text-xs font-medium uppercase tracking-[0.3em] text-accent">
            {eyebrow}
          </p>
          <h2 className="font-serif text-4xl font-bold text-foreground md:text-5xl text-balance">
            {title}
          </h2>
        </div>

        {/* Testimonials grid */}
        <div className="grid gap-8 md:grid-cols-3">
          {resolvedTestimonials.map((testimonial) => (
            <div
              key={testimonial.name}
              className="flex flex-col justify-between border border-border bg-card p-8"
            >
              <div>
                <div className="mb-4 flex gap-1">
                  {Array.from({ length: testimonial.rating }).map((_, i) => (
                    <Star
                      key={i}
                      className={cn("h-4 w-4", showGoogleBadge ? "fill-[#fbbc04] text-[#fbbc04]" : "fill-accent text-accent")}
                    />
                  ))}
                </div>
                <p className="text-base leading-relaxed text-muted-foreground italic">
                  &ldquo;{testimonial.text}&rdquo;
                </p>
              </div>
              <div className="mt-6 border-t border-border pt-6">
                <p className="text-sm font-semibold text-foreground">
                  {testimonial.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {testimonial.location}
                </p>
              </div>
            </div>
          ))}
        </div>

        {showGoogleBadge ? (
          <a
            href={googleBusinessUrl || undefined}
            target={googleBusinessUrl ? "_blank" : undefined}
            rel={googleBusinessUrl ? "noreferrer" : undefined}
            aria-label={t("viewGoogleReviews")}
            className={cn("mt-10 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-base text-muted-foreground", googleBusinessUrl && "hover:text-foreground")}
          >
            <strong className="text-foreground">{t("stars", { rating: googleRating })}</strong>
            <span className="flex gap-1" aria-label={t("outOfFiveStars", { rating: googleRating })}>
              {Array.from({ length: 5 }).map((_, index) => {
                const fill = Math.max(0, Math.min(1, numericGoogleRating - index)) * 100
                return (
                  <span key={index} className="relative block h-5 w-5">
                    <Star className="absolute inset-0 h-5 w-5 text-[#dadce0]" />
                    <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${fill}%` }}>
                      <Star className="h-5 w-5 min-w-5 fill-[#fbbc04] text-[#fbbc04]" />
                    </span>
                  </span>
                )
              })}
            </span>
            <strong className="text-foreground underline underline-offset-4">{googleReviewCount}</strong>
            <span>{t("reviewsOn")}</span>
            <span className="font-semibold tracking-tight" aria-label="Google"><span className="text-[#4285f4]">G</span><span className="text-[#ea4335]">o</span><span className="text-[#fbbc05]">o</span><span className="text-[#4285f4]">g</span><span className="text-[#34a853]">l</span><span className="text-[#ea4335]">e</span></span>
          </a>
        ) : null}
      </div>
    </section>
  )
}
