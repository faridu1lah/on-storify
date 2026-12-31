import { randomUUID } from "node:crypto"
import Link from "next/link"
import { notFound } from "next/navigation"
import { z } from "zod"
import { db } from "./db"
import { domain, features } from "./shops"
import { Actions, Badge, Header, Panel, Table, date } from "./ui"
import { Resources } from "./resources"

type Shop = {
  id: string
  name: string
  owner_name: string
  owner_email: string
  default_locale: string
  currency: string
}
export function ShopForm({ shop }: { shop?: Shop }) {
  return (
    <form className="panel pad stack" action="/manage" method="post">
      <input type="hidden" name="action" value={shop ? "edit" : "create"} />
      {shop ? (
        <input type="hidden" name="id" value={shop.id} />
      ) : (
        <input type="hidden" name="request_key" value={randomUUID()} />
      )}
      <h2>Bedrijfsgegevens</h2>
      <label>
        Bedrijfsnaam
        <input required name="name" minLength={2} maxLength={100} defaultValue={shop?.name} />
      </label>
      <div className="pair">
        <label>
          Naam eigenaar
          <input required name="owner_name" minLength={2} maxLength={100} defaultValue={shop?.owner_name} />
        </label>
        <label>
          E-mailadres eigenaar
          <input required name="owner_email" type="email" defaultValue={shop?.owner_email} />
        </label>
      </div>
      {!shop && (
        <div className="pair">
          <label>
            Subdomein
            <div className="suffix">
              <input name="slug" required maxLength={63} placeholder="mijnwinkel" />
              <span>.{domain}</span>
            </div>
          </label>
          <label>
            Eigen domein (optioneel)
            <input name="hostname" placeholder="mijnwinkel.nl" />
          </label>
        </div>
      )}
      <div className="pair">
        <label>
          Standaardtaal
          <select name="default_locale" defaultValue={shop?.default_locale}>
            <option value="nl">Nederlands</option>
            <option value="en">Engels</option>
          </select>
        </label>
        <label>
          Valuta
          <select name="currency" defaultValue={shop?.currency}>
            <option>EUR</option>
            <option>USD</option>
          </select>
        </label>
      </div>
      {!shop && (
        <>
          <label className="check">
            <input type="checkbox" name="invite" defaultChecked />
            Uitnodiging na installatie
          </label>
          <label className="check">
            <input type="checkbox" name="samples" />
            Voorbeeldproducten toevoegen
          </label>
          <p>
            De aanvraag komt in de wachtrij. De installatietaak richt de winkel in. Klantdomein en e-mail
            volgen later.
          </p>
        </>
      )}
      {shop && (
        <p>
          Deze gegevens gelden voor de platformregistratie. Het winkelaccount en de winkelinhoud blijven
          ongewijzigd.
        </p>
      )}
      <div className="row">
        <button>{shop ? "Opslaan" : "Webshop aanvragen"}</button>
        <Link href="/webshops">Annuleren</Link>
      </div>
    </form>
  )
}

const tabs = {
  overzicht: "Overzicht",
  domeinen: "Domeinen",
  databases: "Database",
  instellingen: "Instellingen",
  activiteiten: "Activiteiten",
  uitnodigingen: "Uitnodigingen",
  functies: "Functies",
}
export async function Detail({ id, tab = "overzicht" }: { id: string; tab?: string }) {
  if (!z.uuid().safeParse(id).success || !Object.hasOwn(tabs, tab)) notFound()
  const shop = await db().tenants.findUnique({
    where: { id },
    include: {
      tenant_domains: { where: { is_primary: true, status: "active" }, select: { hostname: true } },
      tenant_features: true,
      provisioning_jobs: {
        take: 1,
        orderBy: { created_at: "desc" },
        select: { sample_products: true, send_invitation: true, status: true },
      },
    },
  })
  if (!shop) notFound()
  const host = shop.tenant_domains[0]?.hostname
  const url = host?.endsWith(".localhost") ? "http://" + host + ":3000" : "https://" + host
  const job = shop.provisioning_jobs[0]
  const archived = shop.status === "archived"
  return (
    <>
      <Link href="/webshops">← Webshops</Link>
      <Header title={shop.name}>
        {host && ["active", "setup"].includes(shop.status) && (
          <a className="button" href={url + "/admin"} target="_blank" rel="noreferrer">
            Shopadmin ↗
          </a>
        )}
      </Header>
      <div className="tabs">
        {Object.entries(tabs).map(([key, label]) => (
          <Link
            key={key}
            aria-current={key === tab ? "page" : undefined}
            href={"/webshops/" + id + "/" + key}
          >
            {label}
          </Link>
        ))}
      </div>
      {tab === "overzicht" && (
        <>
          <Panel title="Registratie">
            <Table
              cols={["Eigenschap", "Waarde"]}
              rows={[
                ["Tenant-ID", id],
                ["Status", <Badge key="status" value={shop.status} />],
                ["Eigenaar", shop.owner_name || "—"],
                ["E-mail", shop.owner_email],
                ["Subdomein", shop.slug + "." + domain],
                ["Taal en valuta", shop.default_locale.toUpperCase() + " · " + shop.currency],
                ["Aangemaakt", date(shop.created_at)],
                ...(job
                  ? [
                      ["Installatie", <Badge key="job" value={job.status} />],
                      ["Uitnodiging", job.send_invitation ? "Aangevraagd" : "Nee"],
                      ["Voorbeeldproducten", job.sample_products ? "Ja" : "Nee"],
                    ]
                  : []),
              ]}
            />
          </Panel>
          {job && <Resources page="taken" id={id} />}
          {["active", "suspended"].includes(shop.status) && (
            <form action="/manage" method="post" className="panel pad row">
              <input type="hidden" name="id" value={id} />
              <button name="action" value={shop.status === "active" ? "suspended" : "active"}>
                {shop.status === "active" ? "Blokkeren" : "Heractiveren"}
              </button>
              <span>Bij blokkering stoppen nieuwe bestellingen. Betaalmeldingen blijven bereikbaar.</span>
            </form>
          )}
          {!archived && shop.status !== "provisioning" && (
            <details className="panel pad">
              <summary>Webshop archiveren</summary>
              <form className="stack" action="/manage" method="post">
                <input type="hidden" name="id" value={id} />
                <p>
                  Archiveren is definitief. De gegevens blijven bewaard. Controleer eerst open orders en
                  betalingen.
                </p>
                <label>
                  Typ {shop.slug} ter bevestiging
                  <input required name="confirm" />
                </label>
                <label className="check">
                  <input required type="checkbox" name="archive" />
                  Ik heb de gevolgen gecontroleerd.
                </label>
                <button name="action" value="archived" className="danger">
                  Definitief archiveren
                </button>
              </form>
            </details>
          )}
        </>
      )}
      {tab === "instellingen" &&
        (archived ? (
          <p>Gearchiveerde webshop</p>
        ) : (
          <>
            <Link href={"/webshops/" + id + "/domeinen"}>Domeinen beheren →</Link>
            <ShopForm shop={shop} />
          </>
        ))}
      {tab === "functies" && (
        <form className="panel pad stack" method="post" action="/manage">
          <input type="hidden" name="id" value={id} />
          <h2>Functies</h2>
          <p>Platformvoorkeuren. De storefront past deze instellingen nog niet toe.</p>
          {Object.entries(features).map(([key, label]) => (
            <label key={key} className="check">
              <input
                name={key}
                type="checkbox"
                disabled={archived}
                defaultChecked={shop.tenant_features.some((f) => f.feature === key && f.enabled)}
              />
              {label}
            </label>
          ))}
          {!archived && (
            <button name="action" value="features">
              Voorkeuren opslaan
            </button>
          )}
        </form>
      )}
      {tab === "activiteiten" && (
        <Panel title="Activiteiten">
          <Actions id={id} />
        </Panel>
      )}
      {["domeinen", "databases", "uitnodigingen"].includes(tab) && <Resources page={tab} id={id} />}
    </>
  )
}
