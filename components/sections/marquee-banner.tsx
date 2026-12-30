import { cn } from "@/lib/utils"

type MarqueeBannerProps = {
  className?: string
  items?: string[]
  style?: React.CSSProperties
}

const defaultItems = [
  "Handcrafted with Love",
  "Traditional Afghan Embroidery",
  "Free Worldwide Shipping",
  "Premium Fabrics",
  "Celebrating Heritage",
  "Made with Pride",
]

export function MarqueeBanner({ className, items = defaultItems, style }: MarqueeBannerProps) {

  return (
    <div className={cn("overflow-hidden bg-primary py-3", className)} style={style}>
      <div className="flex animate-marquee gap-8">
        {[...items, ...items, ...items].map((item, index) => (
          <span
            key={index}
            className="flex shrink-0 items-center gap-8 text-xs font-medium uppercase tracking-[0.2em] text-primary-foreground"
          >
            {item}
            <span className="text-accent" aria-hidden="true">
              &#x2726;
            </span>
          </span>
        ))}
      </div>
    </div>
  )
}
