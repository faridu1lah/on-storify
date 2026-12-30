import { CollectionsShowcaseSection } from "@/components/sections/collections-showcase-section"
import { getCollections } from "@/lib/services/collections.service"
import { selectAndOrderBySlugs } from "@/lib/collection-order"

type CollectionsSectionProps = {
  className?: string
  eyebrow?: string
  title?: string
  description?: string
  order?: string
  style?: React.CSSProperties
}

export async function CollectionsSection({ className, eyebrow, title, description, order, style }: CollectionsSectionProps) {
  const collections = await getCollections()
  const selectedCollections = selectAndOrderBySlugs(collections, order)
  return <CollectionsShowcaseSection collections={selectedCollections} className={className} eyebrow={eyebrow} title={title} description={description} style={style} />
}
