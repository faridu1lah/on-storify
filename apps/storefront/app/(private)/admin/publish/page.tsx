import Link from "next/link"
import { redirect } from "next/navigation"
import { publication } from "@/lib/services/publication"
import { inSetup } from "@/lib/onboarding"
export default async function Page() {
  if (!(await inSetup())) redirect("/admin/overview")
  const result = await publication().catch(() => null)
  if (!result) return <p>Alleen de geactiveerde eigenaar kan publiceren.</p>
  return (
    <section className="max-w-3xl space-y-6 p-6">
      <h1 className="text-3xl font-semibold">Publicatiecontrole</h1>
      <p>
        Je winkel wordt zichtbaar op <strong>{result.origin}</strong>. Je kunt ook eerst een eigen domein
        instellen.
      </p>
      <ul className="divide-y rounded-xl border p-4">
        {result.checks.map(([label, ok]) => (
          <li className="py-3" key={label}>
            {ok ? "✓" : "Nog nodig · "} {label}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-5 underline">
        <Link href="/admin/setup">Inrichting aanpassen</Link>
        <Link href="/admin/settings/domains">Eigen domein instellen</Link>
        <a target="_blank" rel="noreferrer" href="/?preview=1">
          Privévoorbeeld openen ↗
        </a>
      </div>
      <form method="post" action="/api/admin/publish">
        <input type="hidden" name="origin" value={result.origin} />
        <button
          className="rounded-lg bg-black text-white px-5 py-3 disabled:opacity-40"
          disabled={!result.ready}
        >
          Webshop publiceren
        </button>
      </form>
    </section>
  )
}
