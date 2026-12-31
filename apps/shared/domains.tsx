import "./domains.css"
type Row = {
  id: string
  hostname: string
  primary: boolean
  custom: boolean
  status: string
  token?: string
  checked?: string
  removing?: boolean
  records: { domain: string; type: string; value: string }[]
}
const labels: Record<string, string> = {
  pending: "In wachtrij",
  verification_required: "Bewijs vereist",
  dns_required: "DNS instellen",
  ssl_pending: "Wacht op HTTPS",
  active: "Actief",
  disabled: "Uitgeschakeld",
  error: "Controle mislukt",
}
export function DomainPanel({ rows, id, local }: { rows: Row[]; id?: string; local: boolean }) {
  const action = id ? "/manage" : "/api/admin/domains"
  const fields = id ? (
    <>
      <input type="hidden" name="action" value="domain" />
      <input type="hidden" name="id" value={id} />
    </>
  ) : null
  return (
    <section className="domain-panel">
      <article>
        <h2>Domeinen</h2>
        <p>
          {local
            ? "Lokale simulatie · gebruik een naam die eindigt op .demo.localhost. Er wijzigt niets bij Vercel."
            : "Voeg het hoofddomein en www apart toe. Plaats de getoonde records bij je DNS-beheerder."}
        </p>
        <form method="post" action={action}>
          {fields}
          <input
            aria-label="Nieuw domein"
            name="hostname"
            required
            maxLength={254}
            placeholder={local ? "winkel.demo.localhost" : "winkel.nl"}
          />
          <button name="operation" value="add">
            Domein toevoegen
          </button>
        </form>
      </article>
      {rows.map((d) => (
        <article key={d.id}>
          <h3>
            {d.hostname} {d.primary && <span>Primair</span>}
          </h3>
          <p>
            {labels[d.status]}
            {d.checked &&
              " · " + new Date(d.checked).toLocaleString("nl-NL", { timeZone: "Europe/Amsterdam" })}
          </p>
          {d.status === "error" && (
            <p role="alert">Controleer de domeinnaam en de providerinstellingen en probeer opnieuw.</p>
          )}
          {d.token && d.status !== "disabled" && (
            <>
              <p>Bewijs dat je dit domein beheert. Bewaar dit TXT-record tijdens de verificatie.</p>
              <code>
                TXT _on-storify.{d.hostname} {d.token}
              </code>
              {d.records.map((r, i) => (
                <code key={i}>
                  {r.type} {r.domain} {r.value}
                </code>
              ))}
            </>
          )}
          <form method="post" action={action}>
            {fields}
            <input type="hidden" name="domainId" value={d.id} />
            {!d.primary && d.status === "active" && (
              <button name="operation" value="primary">
                Primair maken
              </button>
            )}
            {d.custom && !["disabled", "active"].includes(d.status) && (
              <>
                {local && d.status === "verification_required" && (
                  <>
                    <input aria-label="TXT-waarde" name="value" placeholder="Plak de TXT-waarde" />
                    <button name="operation" value="txt">
                      TXT simuleren
                    </button>
                  </>
                )}
                {local && d.status === "dns_required" && (
                  <button name="operation" value="dns">
                    DNS simuleren
                  </button>
                )}
                {local && d.status === "ssl_pending" && (
                  <button name="operation" value="ssl">
                    HTTPS simuleren
                  </button>
                )}
                <button name="operation" value="check">
                  Opnieuw controleren
                </button>
              </>
            )}
          </form>
          {d.custom && (d.status !== "disabled" || d.removing) && (
            <details>
              <summary>{d.removing ? "Ontkoppeling hervatten" : "Domein verwijderen"}</summary>
              <form method="post" action={action}>
                {fields}
                <input type="hidden" name="domainId" value={d.id} />
                <p>
                  {d.primary ? "Het actieve winkelsubdomein wordt eerst primair. " : ""}De koppeling wordt
                  verwijderd.
                </p>
                <button className="remove" name="operation" value="remove">
                  Ontkoppelen
                </button>
              </form>
            </details>
          )}
        </article>
      ))}
    </section>
  )
}
