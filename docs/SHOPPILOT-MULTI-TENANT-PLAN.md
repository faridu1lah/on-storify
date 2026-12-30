# ShopPilot — implementatieplan voor meerdere webshops

**Status** · Fase 5 lokaal afgerond. De openstaande controles uit fase 0 en de Vercel-punten uit fase 1 blijven staan.

ShopPilot moet vanuit één beheeromgeving zelfstandige webshops kunnen aanmaken en onderhouden. Nangarwear wordt de eerste bestaande webshop. Iedere winkel heeft een eigen database, domeinen, beheeromgeving, medewerkers, klanten, catalogus, bestellingen, huisstijl, content, e-mail en betaalinstellingen. Alle winkels draaien op dezelfde storefrontcode.

Dit plan vervangt voor dit traject de uitsluiting van multi-tenancy in de [bestaande SaaS-roadmap](SHOPPILOT-SAAS-ROADMAP.md). De overige verbeterpunten uit die roadmap blijven apart bestaan. Alle domeinen met `shoppilot.nl` zijn voorbeelden.

## Gebruik en planning

Werk van boven naar beneden. Vink een taak pas af na uitvoering en controle. Noteer bij elke fase de datum, verantwoordelijke en een link naar het testresultaat of de wijziging. Ga verder zodra het afrondingscriterium is gehaald. Gebruik uitsluitend testgegevens tot de gecontroleerde productieovergang.

| Fase | Resultaat | Werkdagen |
|---|---|---:|
| 0 | Inventarisatie en herstelbare uitgangssituatie | 1–2 |
| 1 | Monorepo en twee Vercel-projecten | 2–3 |
| 2 | Platformdatabase en tenantmodel | 2–3 |
| 3 | Dynamische databaseverbindingen | 3–5 |
| 4 | Domeinherkenning, sessies en caches | 4–6 |
| 5 | Superadmin en tenantbeheer | 4–6 |
| 6 | Automatische installatie via Neon | 3–5 |
| 7 | Domeinbeheer via Vercel | 3–4 |
| 8 | Uitnodigingen en onboarding | 2–3 |
| 9 | Betalingen, e-mail en bestanden | 2–4 |
| 10 | Migraties en achtergrondtaken | 3–5 |
| 11 | Isolatietests, beveiliging en herstel | 5–8 |
| 12 | Productieovergang Nangarwear | 1–2 |
| | **Voorlopige raming voor één ontwikkelaar** | **35–56** |

De raming omvat nog geen aparte inschatting voor de Prisma-overgang en lokale Docker-inrichting en is exclusief wachttijd bij externe diensten. Herijk na fase 0 en na de eerste installatie in fase 6.

## Doelarchitectuur

```text
Eén Git-repository met npm workspaces
├── apps/platform   → Vercel shoppilot-platform   → admin.shoppilot.nl
│   ├── platformdatabase en installatieopdrachten
│   └── afgeschermde taken voor Neon en Vercel
└── apps/storefront → Vercel shoppilot-storefront → *.shoppilot.nl en klantdomeinen
    ├── beperkte toegang tot domeinen en tenantconfiguratie
    ├── interne platform-API voor beheeropdrachten
    └── geselecteerde webshopdatabase per verzoek
```

Beide applicaties gebruiken Next.js 16 en TypeScript. De bestaande shopadmin blijft bij de storefront. De superadmin heeft eigen authenticatie en een onafhankelijke deployment. Een wijziging in een gedeeld package kan beide applicaties raken. Een nieuwe tenant vereist geen deployment.

De platformdatabase krijgt bij voorkeur een eigen Neon-project. De webshopdatabases kunnen aanvankelijk één ander Neon-project en dezelfde compute delen. Dat beperkt de kosten maar deelt capaciteit en een deel van het storingsrisico. Een drukke webshop kan later verhuizen door de databaseconfiguratie te wijzigen. Een aparte database per shop beschermt op zichzelf niet tegen een gecompromitteerde storefront die meerdere verbindingen kan ophalen.

### PostgreSQL, Prisma en lokale ontwikkeling

Gebruik Prisma Client met de PostgreSQL-adapter `@prisma/adapter-pg` voor de applicatie en Prisma Migrate voor toekomstige schemawijzigingen. Genereer twee clients, één voor het platform en één voor het gedeelde webshopmodel. Iedere webshop gebruikt dezelfde gegenereerde code met een eigen databaseverbinding. Behoud de Neon API voor productiebeheer.

Lokaal draait één PostgreSQL-server via Docker Compose met drie gescheiden databases (`platform_dev`, `tenant_a_dev` en `tenant_b_dev`). De Next.js-apps draaien op de host. Zo zijn de dagelijkse ontwikkeling en isolatietests onafhankelijk van Neon en Vercel.

## Fase 0 — Inventarisatie en herstelbare uitgangssituatie

[Voortgang en testresultaten van fase 0](FASE-0.md) · 30 december 2026 · Codex

- [ ] Leg de huidige versies, hosting, databaseprovider, DNS-beheerder, domeinen, integraties en verantwoordelijken vast.
- [ ] Controleer Neon-limieten voor databases, rollen, verbindingen, compute en herstel. Controleer Vercel-limieten voor domeinen, API-verzoeken, taken en kosten.
- [x] Leg het voorlopige platformdomein, de testomgeving, de regio en het budgetdoel vast. Bevestig eigendom en DNS bij de infrastructuurcontrole hierboven.
- [x] Controleer Node.js- en Prisma-compatibiliteit, PostgreSQL-hoofdversie en extensies. Vergelijk het actuele schema op een herstelde kopie via Prisma-introspectie met de bestaande SQL en migratiehistorie. Inventariseer onder meer partiële en expressie-indexen en NULLS NOT DISTINCT. Behoud waar nodig aangepaste migratie-SQL.
- [x] Inventariseer gebruik van DATABASE_URL, directe SQL, globale toestand, caches, cookies, statische pagina's, uploads, webhooks en achtergrondtaken.
- [ ] Controleer het aandachtspunt over eerder blootgestelde credentials uit de roadmap. Vervang nog geldige blootgestelde sleutels en documenteer de afhandeling zonder geheimen op te nemen.
- [x] Leg referentieaantallen en totalen vast voor gebruikers, producten, varianten, orders, betalingen, afbeeldingen en content.
- [x] Leg bestaande URL's en kritieke klantflows vast.
- [x] Maak een beveiligde back-up van bestanden en configuratie en test herstel.
- [x] Maak een versleutelde databaseback-up en test herstel in een afgeschermde omgeving zonder live e-mail of betalingen.
- [x] Spreek maximaal gegevensverlies, hersteltijd, terugvalcriteria en verantwoordelijke voor de productieovergang af.
- [x] Lees vóór codewijzigingen de relevante gidsen van de geïnstalleerde Next.js-versie in `node_modules/next/dist/docs/`.

**Afgerond wanneer** de bestaande shop reproduceerbaar is, de hersteltest slaagt en de infrastructuurkeuzes zijn vastgelegd.

## Fase 1 — Monorepo en Vercel

[Installatie en testresultaten](FASE-1.md) · 30 december 2026 · Codex

Beoogde indeling:

```text
apps/
  storefront/       huidige app, shopadmin, API, componenten, hooks, lib, i18n, public, proxy
  platform/         superadmin, interne API, services en jobs
packages/
  ui/               gedeelde shadcn/ui-componenten
  types/            gedeelde TypeScript-definities
  validation/       gedeelde validatieschema's
  tenant-db/        webshopverbindingen
  platform-db/      platformqueries met gescheiden rechten
  tenant-resolver/  domeinherkenning en tenantcontext
database/
  platform/         schema.prisma, prisma.config.ts en migrations/
  tenant/           schema.prisma, prisma.config.ts, migrations/ en seed
compose.yaml        lokale PostgreSQL-server
scripts/
tests/
docs/
package.json
package-lock.json
```

- [x] Configureer npm workspaces met één lockfile. Verplaats de huidige shop zonder functionele wijzigingen naar `apps/storefront`.
- [x] Maak `apps/platform` aan. Geef beide apps eigen configuratie, dependencies, proxy en buildcommando's. Deel alleen daadwerkelijk gedeelde code.
- [x] Pas imports, TypeScript-paden, styles, assets, vertalingen, scripts en tests aan. Behoud de migratiehistorie.
- [x] Ontkoppel automatische databasewijzigingen via `predev`, `prebuild` en `prestart` van gewone builds en starts. Maak database-installatie expliciet.
- [ ] Configureer [twee Vercel-projecten in dezelfde repository](https://vercel.com/docs/monorepos) met de juiste root directories en detectie van gedeelde wijzigingen.
- [x] Scheid de lokale configuraties en controleer de blokkade van productieverbindingen bij previewbuilds.
- [ ] Controleer de variabelen per project en omgeving in Vercel. Sluit productiedatabases en live beheer-API's uit van previews.
- [x] Voorzie lokale adressen `admin.localhost:3001`, `nangarwear.localhost:3000` en `testshop.localhost:3000`.
- [x] Voorzie npm-scripts voor dev, dev:platform, dev:storefront, test, typecheck, lint en build. db:platform:setup, db:tenant:create en db:tenant:migrate volgen in fases 2, 6 en 10.
- [x] Controleer afzonderlijke builds en lokale starts. Vergelijk de storefront met de referentie uit fase 0.
- [ ] Controleer beide externe preview-deployments en hun isolatie.

### Lokale PostgreSQL-server en Prisma

- [x] Plan [Docker Compose met PostgreSQL](https://docs.docker.com/guides/postgresql/) met dezelfde hoofdversie als productie, een persistent volume, healthcheck via pg_isready en een configureerbare poort op 127.0.0.1. Documenteer lokale waarden in .env.example zonder echte geheimen.
- [x] Voorzie npm-scripts db:up, db:down, db:local:setup en db:local:reset. Laat setup wachten op de healthcheck en herhaalbaar databases, beperkte rollen, migraties en testdata inrichten. Laat down het volume behouden. Beperk reset tot bevestigde lokale testdatabases.
- [x] Configureer per Prisma-schema een eigen clientuitvoer, migratiemap en expliciete doelverbinding. Genereer beide clients tijdens de build zonder een database te wijzigen. Gebruik dezelfde Prisma-versie voor CLI, clients en adapter.
- [x] Documenteer de opstartvolgorde vanaf een lege checkout. Test ook herstart met bestaand volume en een tweede setup zonder dubbele gegevens.

### Voorgestelde configuratie

| Omgeving | Variabelen |
|---|---|
| Platform | PLATFORM_DATABASE_URL, PLATFORM_JWT_SECRET, PLATFORM_DOMAIN |
| Afgeschermde beheertaken | NEON_API_KEY, NEON_PROJECT_ID, NEON_BRANCH_ID, VERCEL_TOKEN, VERCEL_TEAM_ID, VERCEL_STOREFRONT_PROJECT_ID, ENCRYPTION_KEY, JOB_SECRET |
| Platformmail | SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD |
| Storefront | PLATFORM_DATABASE_READ_URL, PLATFORM_DOMAIN, STOREFRONT_JWT_SECRET, TENANT_CREDENTIALS_KEY |
| Interne API | PLATFORM_INTERNAL_API_URL, PLATFORM_INTERNAL_API_SECRET of gelijkwaardige dienstauthenticatie |

Dit zijn voorgestelde namen. Leg vast hoe de storefront uitsluitend de benodigde verbindingsgegevens ontsleutelt en hoe sleutelversies worden geroteerd. Deel nooit Neon- of Vercel-beheertokens met de storefront. Bewaar geen echte waarden in Git.

**Afgerond wanneer** beide apps onafhankelijk bouwen en deployen zonder productiegegevens te wijzigen.

## Fase 2 — Platformdatabase en tenantmodel

[Lokale tests en resultaten](FASE-2.md) · 30 december 2026 · Codex. Baseline alleen op tijdelijke testdatabases gemarkeerd.

| Tabel | Belangrijkste gegevens |
|---|---|
| platform_users, platform_sessions | Beheerders, rollen, tweede factor, sessieverval en intrekking |
| tenants | id (UUID), name, slug, owner_email, status, default_locale, currency, created_at, updated_at, suspended_at, archived_at |
| tenant_domains | id, tenant_id, hostname, type, is_primary, status, verification_data, verified_at, created_at |
| tenant_databases | id, tenant_id, provider, project_id, branch_id, database_name, database_role, encrypted_connection_url, schema_version, status, last_migrated_at |
| tenant_features | Functies en uitzonderingen per webshop |
| tenant_invitations | Ontvanger, tokenhash, vervaldatum, gebruik en intrekking |
| provisioning_jobs, provisioning_steps | Unieke opdracht, tenant, stappen, voortgang, pogingen, tijdstippen en veilige foutmelding |
| migration_runs | Tenant, versie, checksum, start, einde en resultaat |
| audit_logs | Actor, actie, doel, tijdstip en resultaat |
| platform_settings | Platformbrede standaardwaarden |

- [x] Voeg het npm-script `db:platform:setup` toe en test de expliciete doelverbinding.
- [x] Maak platformschema, versiebeheer, indexen en relaties. Scheid persoonlijke klantgegevens en orderdata van de centrale administratie.
- [x] Borg unieke slugs en genormaliseerde hostnames, maximaal één primair domein en één actieve databaseconfiguratie per tenant.
- [x] Definieer tenantstatussen `pending → provisioning → setup → active`. Ondersteun ook `failed`, `suspended` en `archived` met gecontroleerd hervatten en heractiveren.
- [x] Beperk storefronttoegang tot de minimaal vereiste velden en acties. Scheid platformbeheer, migraties en normale webshopqueries.
- [x] Behoud per shop de bestaande tabellen voor gebruikers, bedrijf, producten, collecties, varianten, orders, winkelwagens, kortingen, integraties, afbeeldingen, pagina's, menu's, verzending en setup.
- [x] Behoud lokale unieke sleutels voor onder meer e-mail, slug, kortingscode en ordernummer. Voeg geen algemene tenant_id toe aan alle webshoptabellen.
- [x] Maak vóór de eerste Prisma-installatie in fase 6 een gecontroleerde [basismigratie](https://www.prisma.io/docs/orm/prisma-migrate/workflows/baselining) voor het bestaande winkelschema. Test op een lege database en een herstelde kopie. Markeer de baseline op bestaande databases pas na schemavergelijking als toegepast via `prisma migrate resolve --applied`. Bewaar de oude SQL-historie.
- [x] Registreer twee aparte testshops met verschillende gegevens en overlappende slugs en e-mailadressen.

**Afgerond wanneer** beide testshops onafhankelijk geregistreerd zijn en dubbele domeinclaims en ongeldige statusovergangen worden afgewezen.

## Fase 3 — Dynamische databaseverbindingen met Prisma

[Lokale testhandleiding en resultaten](FASE-3.md) · 30 december 2026 · Codex

- [x] Maak één herbruikbare platformclient per proces en een begrensde verzameling webshopclients per serverinstance. Selecteer de adapterverbinding op basis van vertrouwde tenant-ID en configuratieversie. Wijzig nooit een globale DATABASE_URL per request.
- [x] Stel [poollimieten en time-outs](https://www.prisma.io/docs/orm/prisma-client/setup-and-configuration/databases-connections/connection-pool) in op de driver. Tel bestaande pg-pools tijdens de overgang mee. Sluit alleen ongebruikte clients na afloop van lopende transacties.
- [x] Start de stapsgewijze Prisma-migratie met de adressenservice. De overige pg-services delen de tenantpool. Gebruik geparametriseerde raw SQL waar nodig. Vergelijk bedragen, datums, nullwaarden en transacties met de bestaande resultaten. Meng geen losse pg-queries en Prisma-bewerkingen binnen één atomaire transactie.

- [x] Vervang de globale pool in `lib/db.ts` door een verbindingslaag die een vertrouwde tenantcontext ontvangt. Behoud bestaande queryhelpers waar mogelijk.
- [x] Controleer alle services, transacties, scripts en taken op directe databaseverbindingen. Houd een transactie op dezelfde verbinding.
- [x] Gebruik gepoolde verbindingen voor normale verzoeken en directe verbindingen voor installatie en migraties.
- [x] Begrens het aantal pools en verbindingen per serverinstance. Open ze pas bij gebruik, sluit inactieve pools en vernieuw ze na sleutelrotatie of verhuizing.
- [x] Versleutel verbindingsgegevens, versieer sleutels en houd credentials buiten foutmeldingen, clientbundels en logs.
- [x] Gebruik per shop een beperkte SQL-rol. Beperk CONNECT-, schema-, tabel- en standaardrechten, inclusief impliciete PUBLIC-rechten. Houd migratierechten apart.
- [x] Test met de rol van A dat verbinding met B mislukt. Test gelijktijdige queries, transacties, pooluitputting en een onbereikbare database.
- [x] Laat ontbrekende context of een verbindingsfout veilig stoppen zonder terugval naar Nangarwear of een andere shop.

**Afgerond wanneer** twee testdatabases gelijktijdig correct functioneren en een fout bij A nooit gegevens uit B oplevert.

## Fase 4 — Tenantselectie, authenticatie en caches

[Lokale controles en migratieaandachtspunten](FASE-4.md) · 30 december 2026 · Codex

Verzoekpad: hostname → geverifieerd domein → tenantstatus → verzoekgebonden context → webshopdatabase → antwoord.

- [x] Normaliseer de hostname in `proxy.ts` en de serverlaag. Accepteer alleen vertrouwde hostinformatie. Negeer door de client aangeleverde tenant-ID's en interne headers.
- [x] Dek storefront, shopadmin, API's, gastcheckout, uploads, metadata en serveracties af. Geef achtergrondtaken expliciet een gecontroleerde tenantcontext.
- [x] Geef onbekende domeinen een foutpagina. Scherm setup af, toon onderhoud bij blokkering en weiger toegang tot gearchiveerde winkels. Houd noodzakelijke betaalcallbacks apart bereikbaar.
- [x] Vermijd globale variabelen voor de huidige tenant. Test parallelle requests en hergebruikte serverinstances.
- [x] Bind in `lib/auth.ts` en `lib/auth-guard.ts` gebruiker, tenant, rol, sessie-ID en vervaltijd aan iedere sessie. Controleer deze bij elk beveiligd verzoek.
- [x] Scheid platform- en shopsleutels. Gebruik hostgebonden cookies, origincontroles, intrekbare sessies en tenantgebonden reset- en verificatietokens.
- [x] Pas `lib/server-cache.ts`, `lib/cache-config.ts` en `lib/revalidate-storefront.ts` aan. Gebruik bijvoorbeeld `tenant:{id}:admin-shipping-rules` en ververs alleen de betrokken shop.
- [x] Controleer Next.js- en CDN-caches, afbeeldingen, menu's, homepage, metadata, sitemap en browseropslag. Render dynamisch zolang cache-isolatie niet is bewezen.
- [x] Pas `lib/rate-limit.ts`, `lib/secrets.ts`, `app/layout.tsx` en relevante services aan. Controleer statische merkverwijzingen en instellingen per shop.
- [x] Test dezelfde URL op twee hosts met verschillende prijzen, branding, verzendregels en accounts, ook na wijzigingen en bij warme caches.

**Afgerond wanneer** dezelfde applicatie twee volledig gescheiden shops bedient, inclusief login, API en cache.

## Fase 5 — Superadmin en tenantbeheer

[Lokale toegang, tests en verwijderprocedure](FASE-5.md) · 30 december 2026 · Codex

- [x] Bouw afzonderlijke platformlogin met verplichte tweede factor, sessiebeheer, autorisatie, rate limiting en auditlog. Start alleen met Superadmin. Reserveer Support, Developer en Finance voor later.
- [x] Maak een dashboard met aantallen per status, openstaande domeincontroles, mislukte installaties, beschikbare migraties en recente acties.
- [x] Bouw navigatie voor webshops, uitnodigingen, domeinen, verificaties, databases, migraties, achtergrondtaken, systeemstatus, platformgebruikers, activiteiten en instellingen.
- [x] Bouw een doorzoekbare en gepagineerde webshoplijst met filters, sortering, domein, schemaversie en status.
- [x] Maak de detailpagina met overzicht, domeinen, database, instellingen, activiteiten, uitnodigingen en functies. Open shopadmin via normale authenticatie.
- [x] Maak een formulier met bedrijfsnaam, eigenaar, e-mail, subdomein, optioneel klantdomein, taal, valuta, uitnodigingskeuze en optionele voorbeeldproducten.
- [x] Valideer e-mail, taal, valuta, unieke slug, hostname en dubbele aanvragen. Reserveer minimaal admin, api, www, mail, support, platform en hooks.
- [x] Ondersteun wijzigen, blokkeren, heractiveren en archiveren. Stop bij blokkering nieuwe orders en behoud bestaande transactieverwerking.
- [x] Definieer gecontroleerde verwijdering na archivering, export, controle van bewaarplichten en open processen, dubbele bevestiging, ontkoppeling van domeinen, intrekken van rollen en opruimen van database en bestanden. Registreer het resultaat.

**Afgerond wanneer** een bevoegde beheerder testshops kan beheren en iedere gevoelige actie controleerbaar is. Installatie, domeinen en migraties worden in de volgende fasen aangesloten.

## Fase 6 — Automatische installatie via Neon

Gebruik de [Neon API voor databases](https://neon.com/docs/reference/api/branches/create-project-branch-database). Controleer de [rechten van Neon-rollen](https://neon.com/docs/reference/compatibility) en maak beperkte applicatierollen expliciet via SQL. Splits providerbeheer, installatie, migraties en gezondheidscontroles in afzonderlijke services.

### Installatievolgorde per tenant

- [ ] Voeg het npm-script `db:tenant:create` toe en test de expliciete doelverbinding.
- [ ] Valideer de aanvraag opnieuw op de server. Registreer tenant, subdomein en unieke installatieopdracht atomair.
- [ ] Start een duurzame taak met status `provisioning`. Toon per stap voortgang, tijdstip en veilige foutmelding in de superadmin.
- [ ] Maak via Neon een database met een stabiele interne naam op basis van de tenant-ID. Controleer bestaande resources bij een herhaling.
- [ ] Maak de beperkte databasegebruiker aan, stel rechten in, versleutel de verbinding en test de isolatie.
- [ ] Laat de lokale beheerlaag via PostgreSQL een testdatabase en rollen aanmaken zonder Neon-aanroepen. Test dezelfde installatieflow lokaal en op een aparte Neon-testomgeving.
- [ ] Vervang voor nieuwe databases de schemastappen van `scripts/apply-sql.mjs` en `scripts/migrate.mjs` door `prisma migrate deploy` met expliciete configuratie en directe verbinding naar de geselecteerde database. Voer de seed afzonderlijk uit. Houd per database één migratiesysteem actief.
- [ ] Installeer neutrale standaardgegevens, menu's, pagina's, bedrijfsnaam, taal en valuta. Voeg uitsluitend op verzoek voorbeeldproducten toe. Kopieer geen Nangarwear-gegevens.
- [ ] Activeer het subdomein en controleer database, bereikbaarheid en juiste shopidentiteit.
- [ ] Zet de tenant op `setup`. Koppel vanaf fase 7 de optionele domeintaak en vanaf fase 8 de uitnodiging. Houd beide afzonderlijk herhaalbaar.
- [ ] Hervat na tijdelijke fouten bij de eerstvolgende onvoltooide stap. Voorkom dubbele databases, rollen, seeds en uitnodigingen, ook na een timeout bij de provider.
- [ ] Markeer blijvende installatiefouten als `failed`. Toon ongebruikte resources voor gecontroleerde opruiming. Laat een mislukte mail of DNS-controle een werkende installatie intact.

**Afgerond wanneer** één aanvraag een bruikbare lege testshop oplevert en een onderbroken installatie zonder duplicaten kan worden hervat.

## Fase 7 — Domeinbeheer via Vercel

| Domein | Bestemming |
|---|---|
| admin.shoppilot.nl | Superadmin |
| *.shoppilot.nl | Automatische webshopsubdomeinen |
| hooks.shoppilot.nl | Vaste betaalcallbacks op de storefront |
| nangarwear.nl en www.nangarwear.nl | Voorbeelden van gekoppelde klantdomeinen |
| shoppilot.nl | Later te reserveren voor de platformwebsite |

- [ ] Configureer de wildcard volgens [Vercel-domeinbeheer](https://vercel.com/docs/platforms/multi-tenant-platforms/configuring-domains) met Vercel-nameservers of externe DNS-delegatie voor certificaatvalidatie. Controleer bestaande mail- en DNS-records vóór elke wijziging.
- [ ] Controleer dat gereserveerde hosts bij de juiste applicatie aankomen en dat nieuwe subdomeinen zonder deployment werken.
- [ ] Bouw domeinbeheer in zowel superadmin als shopadmin onder Instellingen → Domeinen. Controleer eigenaarsrechten server-side via de interne platform-API.
- [ ] Normaliseer en reserveer iedere hostname uniek. Behandel hoofddomein en www afzonderlijk. Voorkom overname van bestaande koppelingen.
- [ ] Meld het domein via de Vercel API aan bij het storefrontproject. Toon de exacte DNS- en eventuele TXT-instructies van Vercel. De eigenaar past externe DNS aan tenzij wij die beheren.
- [ ] Controleer eigendomsbewijs voor deze tenant, DNS-routering en HTTPS apart. Verifieer ook bij hergebruik van een oud domein opnieuw de bevoegdheid van de aanvrager.
- [ ] Ondersteun `pending`, `verification_required`, `dns_required`, `ssl_pending`, `active`, `error` en `disabled`. Voorzie automatische controle en een handmatige knop.
- [ ] Houd het subdomein beschikbaar tijdens verificatie. Sta alleen een actief domein als primair toe. Kies bij verwijdering eerst een actief vervangend domein.
- [ ] Stuur publieke aliassen door naar het primaire domein met behoud van pad en query. Voorkom redirectlussen en uitzonder betaalcallbacks en verificatieverzoeken.
- [ ] Pas `lib/public-url.ts`, `lib/shop-origin.ts`, `lib/seo.ts` en `lib/sitemaps.ts` aan voor canonical URL's, metadata, sitemap, facturen, e-mails, wachtwoordherstel en checkoutretouren. Gebruik alleen vertrouwde domeinen.
- [ ] Test ontkoppeling, cacheverversing, verwijdering uit Vercel en herregistratie. Houd bestaande betaalcallbacks bereikbaar tijdens domeinwissels.

**Afgerond wanneer** een beheerder en een bevoegde eigenaar elk een testdomein kunnen koppelen, verifiëren, primair maken en veilig verwijderen.

## Fase 8 — Uitnodigingen en onboarding

- [ ] Genereer een tijdelijk, eenmalig activatietoken gekoppeld aan tenant en eigenaar. Bewaar alleen de hash en trek eerdere tokens in bij opnieuw versturen.
- [ ] Verstuur vanuit platformmail een uitnodiging met de juiste shopnaam en een werkend activatieadres. Ondersteun opnieuw versturen en handmatig uitnodigen.
- [ ] Maak het eigenaarsaccount in de juiste webshopdatabase aan na verificatie. Beveilig de eerste beheerdersregistratie tegen openbare overname.
- [ ] Hergebruik `lib/services/shop-setup.service.ts` en de bestaande wizard. Bewaar tussentijdse voortgang per webshop.
- [ ] Laat de eigenaar achtereenvolgens account en wachtwoord, bedrijfsgegevens, logo en huisstijl, taal en valuta, verzendlanden en tarieven, betaalmethodes, e-mail en optioneel een eigen domein instellen.
- [ ] Toon een afgeschermde preview en publicatiecontrole. Laat bezoekers tijdens setup alleen een tijdelijke pagina zien.
- [ ] Laat de eigenaar publiceren op een geverifieerd domein of het standaard subdomein. Zet de status op `active` en ververs de juiste caches.
- [ ] Test verlopen, ingetrokken, hergebruikte en bij de verkeerde shop aangeboden links. Test onderbreken en hervatten.

**Afgerond wanneer** een nieuwe eigenaar vanuit één uitnodiging zelfstandig een webshop kan inrichten en publiceren.

## Fase 9 — Betalingen, e-mail en bestanden

- [ ] Bewaar Mollie-sleutels en test- of liveconfiguratie per webshop. Controleer ook bestaande alternatieve betaalmethodes.
- [ ] Voorzie een stabiele webhook zoals `https://hooks.shoppilot.nl/mollie/{tenant-public-id}`. Gebruik de publieke ID alleen voor routering.
- [ ] Pas `app/api/mollie/webhook/` en de orderservice aan. Haal de betaling met de eigen Mollie-credentials op en controleer betaling, order, bedrag, valuta en status voordat de bestelling wijzigt.
- [ ] Verwerk herhaalde en vertraagde meldingen zonder dubbele effecten. Behoud de oude callbackroute voor openstaande betalingen en test na domeinwissel en blokkering.
- [ ] Scheid platformmail voor uitnodigingen en beheer van shopmail voor orders, verzending, verificatie, herstel en nieuwsbrieven. Test eigen SMTP, afzender, outbox, retries en links per shop.
- [ ] Behoud voorlopig `uploaded_images` per webshopdatabase. Controleer toegangsrechten en cachekeys voor afbeeldingen. Scherm facturen en exports afzonderlijk af.
- [ ] Documenteer voor latere objectopslag een indeling als `tenants/{id}/products/`, `branding/` en `pages/` met expliciete toegangscontrole.

**Afgerond wanneer** twee shops onafhankelijk testbetalingen, orderverwerking, mails en bestanden verwerken zonder dat een verkeerde tenant gegevens ontvangt.

## Fase 10 — Migratiebeheer en achtergrondtaken

- [ ] Voeg het npm-script `db:tenant:migrate` toe en test de expliciete doelverbinding.
- [ ] Kies de definitieve duurzame taakverwerking en bouw voort op de installatieopdrachten uit fase 6. Leg taak-ID, tenant, status, pogingen, tijdstippen, fout en hervatpunt vast.
- [ ] Voorkom dubbele verwerking met unieke opdrachten en vergrendeling per doel. Implementeer begrensde retries met oplopende wachttijd en handmatige hervatting.
- [ ] Plan installaties en uitnodigingen direct, open DNS- en SSL-controles periodiek, migraties per release of op aanvraag, gezondheid periodiek en uitnodigingsopruiming en back-upcontrole dagelijks.
- [ ] Maak platform- en tenantmigraties afzonderlijk versieerbaar. Gebruik per database Prisma’s `_prisma_migrations` als bron en centraal `migration_runs` voor voortgang en rapportage.
- [ ] Gebruik `prisma migrate dev` uitsluitend lokaal met een afzonderlijke tijdelijke shadow database. Controleer gegenereerde SQL en leg migraties vast in Git. Gebruik in test en productie alleen beoordeelde migraties via `prisma migrate deploy`.
- [ ] Toon per webshop huidige en beschikbare versie, resultaat, fout en herstartactie in de superadmin.
- [ ] Test elke wijziging op een losse database, controleer herstel, migreer één interne tenant en rol daarna gefaseerd uit. Stop verdere uitrol bij ernstige fouten.
- [ ] Houd de applicatie tijdens de uitrol compatibel met oude en nieuwe schema's. Verwijder verouderde velden pas nadat alle tenants zijn bijgewerkt.
- [ ] Registreer fouten per webshop, hervat alleen ontbrekende stappen en genereer een eindrapport. Controleer dat nieuwe shops direct de actuele versie krijgen.
- [ ] Test een afgebroken taak, een geblokkeerde migratie en een gedeeltelijke uitrol inclusief herstel.

**Afgerond wanneer** een release controleerbaar over meerdere databases kan worden uitgerold en één mislukte migratie afzonderlijk kan worden hervat.

## Fase 11 — Acceptatietests, beveiliging en herstel

Voer deze controles met minimaal twee onafhankelijke testtenants uit. Bewaar testresultaten zonder persoonsgegevens of geheimen.

### Isolatie en toegang

- [ ] Herhaal de isolatietests op Docker en Neon. Controleer schema-overeenkomst, rolrechten, poolgedrag en migraties vanuit zowel een lege database als een kopie van Nangarwear.
- [ ] Test dezelfde e-mail, productslug, kortingscode en ordernummer bij A en B. Controleer iedere lees- en schrijfactie met de verkeerde tenant, inclusief directe API-verzoeken.
- [ ] Controleer dat sessies, resetlinks, uitnodigingen, bestandslinks en databasegebruikers van A geen toegang geven tot B.
- [ ] Controleer parallelle verzoeken, cacheverversing, warme en koude starts en beperkte poolcapaciteit. Meet foutpercentages, responstijden en verbindingsgebruik.
- [ ] Test ontbrekende context, vervalste headers, ongeldige origins, rolbeperkingen, rate limiting, 2FA, auditlogs en sleutelrotatie.
- [ ] Controleer dat builds, logs, previews en browserbundels geen beheercredentials of productiegegevens blootleggen.

### Domeinen en webshop

- [ ] Test wildcard, hoofddomein, www, verificatie, SSL, onbekende hosts, dubbele claims, primaire redirects, ontkoppeling en domeinwissels.
- [ ] Test registratie, login, account, winkelwagen, gastcheckout, verzendregels, kortingen, Mollie-testbetaling, order, voorraad, factuur en e-mail.
- [ ] Controleer beheer van producten, medewerkers, page builder, menu's, uploads, branding, talen, SEO, sitemap en canonical URL's per shop.

### Platform en herstel

- [ ] Doorloop installatie, hervatten, uitnodigen, setup, publiceren, blokkeren, heractiveren, archiveren en gecontroleerde verwijdering met wegwerpgegevens.
- [ ] Test provideruitval, dubbele taken, falende migraties, oude en nieuwe callbacks en herstel na storingen. Controleer auditregistratie en meldingen.
- [ ] Richt onafhankelijke platformback-ups, webshop-exports en passende bestandsback-ups in. Leg bewaartermijn, toegang en periodieke hersteltests vast.
- [ ] Herstel één tenant eerst naar een tijdelijke database. Gebruik bij herstel op branchniveau een tijdelijke branch en haal alleen de getroffen database terug.
- [ ] Controleer aantallen, ordertotalen, bestanden en integraties na herstel. Bewijs dat de andere tenant ongewijzigd bleef en meet de hersteltijd.
- [ ] Voer lint, typecheck, automatische tests, builds en acceptatietests van beide apps uit. Documenteer resterende risico's en los kritieke fouten op.

**Afgerond wanneer** de isolatie, herstelbaarheid en kritieke klantflows aantoonbaar werken en de afgesproken hersteltijden haalbaar zijn.

## Fase 12 — Nangarwear naar productie

Voorkeur is de bestaande database rechtstreeks te koppelen als infrastructuur, rechten en schema dat toelaten. Oefen eerst met een afgeschermde kopie. Voer geen nieuwe winkelinstallatie of voorbeeldseed uit op de bestaande shop.

### Voorbereiding

- [ ] Test op de afgeschermde kopie de omzetting van bestaande 2FA- en integratiegeheimen naar enc:v2 per winkel. Controleer login, nieuwe links en herstel met de oude sleutel vóór omschakeling.
- [ ] Herhaal de nulmeting en maak een actuele, geteste back-up. Leg de bestaande deployment, configuratie, domeinkoppelingen en terugvalroute vast.
- [ ] Registreer Nangarwear als eerste productietenant. Koppel de bestaande database met beperkte rechten of plan een gecontroleerde kopie met schrijfpauze en eindsynchronisatie.
- [ ] Controleer schemaversie, bestaande setupstatus, eigenaar, domeinen, e-mail, Mollie en oude callbacks. Voorkom dubbele beheerders en uitnodigingen.
- [ ] Vergelijk accounts en wachtwoordhashes, producten en varianten, orders en betaalreferenties, afbeeldingen, instellingen, pagina's, menu's, kortingen en SEO-URL's met de nulmeting.
- [ ] Oefen de omschakeling en terugval. Communiceer de eventuele noodzaak om opnieuw in te loggen.

### Omschakeling en nazorg

- [ ] Bevestig het omschakelmoment en de verantwoordelijke. Voorkom gelijktijdige schrijfacties naar twee databases en dubbele achtergrondtaken.
- [ ] Zet het bestaande domein gecontroleerd over naar de nieuwe storefront. Controleer DNS, HTTPS, redirects, shopidentiteit en bereikbaarheid.
- [ ] Controleer direct login, shopadmin, checkout, orderregistratie, betaalcallbacks, e-mail, afbeeldingen en SEO. Vergelijk totalen opnieuw.
- [ ] Monitor fouten, verbindingen, prestaties, betalingen en uitgaande e-mail gedurende de afgesproken observatieperiode.
- [ ] Bij verkeerde tenantdata, dataverlies of uitval van kritieke flows onmiddellijk de uitrol stoppen. Isoleer getroffen routes, behoud nieuwe orders en betalingen, herstel de compatibele vorige deployment en domeinconfiguratie en verifieer de gegevens vóór heropening.
- [ ] Leg vast of terugval nodig was. Reconcilieer openstaande betalingen en orders. Ruim oude configuratie pas op na een geslaagde observatieperiode en werk de beheerhandleiding bij.

**Afgerond wanneer** Nangarwear stabiel in productie draait, alle gegevens zijn gecontroleerd en een tweede webshop zonder codewijziging of deployment kan worden aangesloten.

## Afbakening na V1

Fases 0–12 vormen V1. Onderstaande uitbreidingen vallen buiten de raming en blokkeren de eerste oplevering niet.

### V2 — Commercieel platform

- [ ] Zelfregistratie en proefperiodes.
- [ ] Abonnementen, automatische verlenging, betalingen en facturen.
- [ ] Functies per pakket, opslag- en productlimieten en gebruiksstatistieken.
- [ ] Aanvullende platformrollen en passende rechten voor support en finance.

### V3 — Uitbreidingen

- [ ] Templates, thema-editor en webshops dupliceren.
- [ ] Productimport en -export.
- [ ] Verificatie van eigen e-maildomeinen.
- [ ] Ondersteuningsportaal en centrale rapportages.
- [ ] Afzonderlijke databaseservers voor grotere klanten.
- [ ] Meerdere webshops per eigenaar.
