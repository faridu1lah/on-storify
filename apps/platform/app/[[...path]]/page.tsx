import { redirect, notFound } from "next/navigation"
import { session } from "@/lib/auth"
import { Sidebar, Header, Toolbar } from "@/lib/ui"
import { Dashboard, Shops } from "@/lib/overview"
import { Resources, title } from "@/lib/resources"
import { Detail, ShopForm } from "@/lib/detail"

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ path?: string[] }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const current = await session()
  if (!current) redirect("/login")
  const { path = [] } = await params
  const [page = "", id, tab] = path
  const filters: Record<string, string> = {}
  for (const [key, value] of Object.entries(await searchParams))
    if (typeof value === "string") filters[key] = value
  if (path.length > 3 || (page !== "webshops" && id) || (id === "nieuw" && tab)) notFound()
  return (
    <div className="px-3 py-4 sm:px-6 xl:grid xl:grid-cols-[3.5rem_minmax(0,1fr)] xl:gap-6 xl:py-6">
      <Sidebar page={page} />
      <main className="flex min-w-0 flex-col gap-4">
        <Toolbar page={page} email={current.platform_users.email} />
        {filters.error && (
          <p role="alert">
            {filters.error === "invite"
              ? "Uitnodiging mislukt. Controleer het adres en de platformmail."
              : filters.error === "duplicate"
                ? "Dit subdomein, klantdomein of deze aanvraag bestaat al."
                : filters.error === "invalid"
                  ? "Controleer je invoer en de huidige webshopstatus."
                  : "Opslaan mislukt. Probeer het opnieuw."}
          </p>
        )}
        {filters.saved === "1" && <p role="status">Wijzigingen opgeslagen.</p>}
        {!page ? (
          <Dashboard />
        ) : page !== "webshops" ? (
          <>
            <Header title={title(page)} />
            <Resources page={page} />
          </>
        ) : !id ? (
          <Shops filters={filters} />
        ) : id === "nieuw" ? (
          <>
            <Header title="Nieuwe webshop" />
            <ShopForm />
          </>
        ) : (
          <Detail id={id} tab={tab} />
        )}
      </main>
    </div>
  )
}
