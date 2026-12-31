import { DomainPanel } from "../../../../../../../shared/domains"
import { ownerDomains } from "@/lib/domains"
export default async function Page() {
  const rows = await ownerDomains().catch(() => null)
  if (!rows)
    return (
      <p role="alert">
        Domeinbeheer is alleen beschikbaar voor de geverifieerde winkeleigenaar. Controleer bij problemen de
        platformverbinding.
      </p>
    )
  return <DomainPanel rows={rows} local={!process.env.PLATFORM_DOMAIN} />
}
