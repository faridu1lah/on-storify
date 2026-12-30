"use client"

import ShopImage from "next/image"
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav"
import { CustomPagePreviewContent } from "@/components/pages/custom-page-preview-content"

type CustomPagePreviewViewProps = {
  title: string
  slug: string
  heroImage: string
  heroDescription: string
  content: string
  isFullWidth?: boolean
  showHero?: boolean
}

export function CustomPagePreviewView({
  title,
  slug,
  heroImage,
  heroDescription,
  content,
  isFullWidth = false,
  showHero = true,
}: CustomPagePreviewViewProps) {
  return (
    <main className="min-h-[70vh] bg-background pt-16">
      {showHero ? (
        <section className="relative min-h-[360px] overflow-hidden">
          {heroImage ? <ShopImage unoptimized={!heroImage.startsWith("/api/uploads/") && !heroImage.startsWith("/images/")} fill sizes="100vw" loading="eager" src={heroImage} alt={title} className="absolute inset-0 h-full w-full object-cover" /> : null}
          <div className="absolute inset-0 bg-black/35" />
          <div className="absolute inset-0 flex flex-col justify-end">
            <div className="mx-auto w-full max-w-7xl px-6 pb-12 text-white lg:px-8 lg:pb-16">
              <BreadcrumbNav
                tone="inverse"
                items={[
                  { label: "Home", href: "/" },
                  { label: "Pages" },
                  { label: title },
                ]}
              />
              <h1 className="font-serif text-4xl font-bold md:text-6xl">{title}</h1>
              {heroDescription ? <p className="mt-4 text-base text-white/90 md:text-2xl">{heroDescription}</p> : null}
            </div>
          </div>
        </section>
      ) : null}

      <section className={isFullWidth ? "w-full px-0 py-12" : "mx-auto max-w-4xl px-6 py-12 lg:px-8"}>
        <article className="custom-page-content prose prose-stone max-w-none">
          <CustomPagePreviewContent content={content} />
        </article>
      </section>
    </main>
  )
}
