# On-Storify — implementatieplan voor meerdere webshops

**Stand 1 januari 2027 · Codex** — Twee nieuwe winkels zijn actief. De eerste is via de CLI ingericht, de tweede automatisch met Railway. De worker en fase 12C zijn lokaal getest. De resterende controles van fase 12B staan nog open. De externe resultaten tellen mee voor fase 13. De volledige acceptatie en herstelproef staan nog open. Import en de overstap van Nangarwear vallen buiten scope.

**Controle** · [Opzet en uitvoering](OPZET.md) · [Neon en Railway](FASE-6.md#externe-controle) · [Onboarding](FASE-8.md). De controle combineert de Railway-logs, de bevestiging van de gebruiker en alleen-lezen controles op beide Neon-databases. De twee workertests zijn opnieuw geslaagd. De eerdere lokale suite omvatte 53 tests, beide builds, typecheck en lint.

ShopPilot moet vanuit één beheeromgeving zelfstandige webshops kunnen aanmaken en onderhouden. Nieuwe webshops starten met een lege database. De eerdere plannen voor winkelimport en de overstap van Nangarwear zijn bewaard als naslag en vallen buiten de huidige scope. Iedere winkel heeft een eigen database, domeinen, beheeromgeving, medewerkers, klanten, catalogus, bestellingen, huisstijl, content, e-mail en betaalinstellingen. Alle winkels draaien op dezelfde storefrontcode.

Dit plan vervangt voor dit traject de uitsluiting van multi-tenancy in de [bestaande SaaS-roadmap](SHOPPILOT-SAAS-ROADMAP.md). De overige verbeterpunten uit die roadmap blijven apart bestaan. Alle domeinen met `shoppilot.nl` zijn voorbeelden.

## Gebruik en planning

Werk van boven naar beneden. Vink een taak pas af na uitvoering en controle. Noteer bij elke fase de datum, verantwoordelijke en een link naar het testresultaat of de wijziging. Ga verder zodra het afrondingscriterium is gehaald. Gebruik fictieve gegevens voor ontwikkeling, CI en externe tests. Houd de bestaande archieven uitsluitend binnen de expliciete, afgeschermde lokale herstelproef. Vink externe controles af zodra het resultaat is bevestigd. Houd aanvullende acceptatiecriteria afzonderlijk open.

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
| 12 | Afgeschermde proef met de bestaande winkel | Uitgevoerd |
| 12A | Bestaande webshops importeren | Buiten scope |
| 12B | Achtergrondtaken en configuratie per omgeving | Te ramen |
| 12C | Lokale e-mail en betaalstromen | Te ramen |
| 12D | Superadmin, monitoring en herstel | Te ramen |
| 12E | Beveiliging, belasting en browseracceptatie | Te ramen |
| 12F | Git, reproduceerbare installatie en CI | Te ramen |
| 13 | Afzonderlijke externe testomgeving | Te ramen |
| 14 | Gecontroleerde productieovergang Nangarwear | Buiten scope |

De oorspronkelijke raming van 35–56 werkdagen gold voor het eerdere plan, inclusief 1–2 dagen voor de productieovergang. Herijk de resterende planning per nieuwe fase en noteer externe wachttijd apart.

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
- [x] Richt aparte Vercel-projecten in voor het platform en de storefront in dezelfde repository. Controleer de superadminlogin en de winkellogin.
- [ ] Controleer in [Vercel](https://vercel.com/docs/monorepos) de exacte root directories en bewijs dat wijzigingen in gedeelde bestanden beide builds starten.
- [x] Scheid de lokale configuraties en controleer de blokkade van productieverbindingen bij previewbuilds.
- [ ] Controleer de variabelen per project en omgeving in Vercel. Sluit productiedatabases en live beheer-API's uit van previews.
- [x] Voorzie lokale adressen `admin.localhost:3001`, `nangarwear.localhost:3000` en `testshop.localhost:3000`.
- [x] Voorzie npm-scripts voor dev, dev:platform, dev:storefront, test, typecheck, lint en build. db:setup, db:tenant:create en db:tenant:migrate volgen in fases 2, 6 en 10.
- [x] Controleer afzonderlijke builds en lokale starts. Vergelijk de storefront met de referentie uit fase 0.
- [ ] Controleer beide externe preview-deployments en hun isolatie.

### Lokale PostgreSQL-server en Prisma

- [x] Plan [Docker Compose met PostgreSQL](https://docs.docker.com/guides/postgresql/) met dezelfde hoofdversie als productie, een persistent volume, healthcheck via pg_isready en een configureerbare poort op 127.0.0.1. Documenteer lokale waarden in .env.example zonder echte geheimen.
- [x] Voorzie npm-scripts db:up, db:down, db:seed en db:reset. Laat setup wachten op de healthcheck en herhaalbaar databases, beperkte rollen, migraties en testdata inrichten. Laat down het volume behouden. Beperk reset tot bevestigde lokale testdatabases.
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

- [x] Voeg het npm-script `db:setup` toe en test de expliciete doelverbinding.
- [x] Maak platformschema, versiebeheer, indexen en relaties. Scheid persoonlijke klantgegevens en orderdata van de centrale administratie.
- [x] Borg unieke slugs en genormaliseerde hostnames, maximaal één primair domein en één actieve databaseconfiguratie per tenant.
- [x] Definieer tenantstatussen `pending → provisioning → setup → active`. Ondersteun ook `failed`, `suspended` en `archived` met gecontroleerd hervatten en heractiveren.
- [x] Beperk storefronttoegang tot de minimaal vereiste velden en acties. Scheid platformbeheer, migraties en normale webshopqueries.
- [x] Behoud per shop de bestaande tabellen voor gebruikers, bedrijf, producten, collecties, varianten, orders, winkelwagens, kortingen, integraties, afbeeldingen, pagina's, menu's, verzending en setup.
- [x] Behoud lokale unieke sleutels voor onder meer e-mail, slug, kortingscode en ordernummer. Voeg geen algemene tenant_id toe aan alle webshoptabellen.
- [x] Maak vóór de eerste Prisma-installatie in fase 6 een gecontroleerde [basismigratie](https://www.prisma.io/docs/orm/prisma-migrate/workflows/baselining) voor het bestaande winkelschema. Test op een lege database en een herstelde kopie. Bewaar de oude SQL-historie.
- [x] Gebruik lokaal en voor Neon uitsluitend Prisma Migrate voor schemawijzigingen. Controleer lokaal de installatie, het herstel en de ongewijzigde migratiehistorie.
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

[Installatie, herstel en testresultaten](FASE-6.md) · 30 december 2026 · Codex

De installatie werkt lokaal en op Neon. Zie de [externe controle](FASE-6.md#externe-controle) voor het herstel en de automatische installatie.

Gebruik de [Neon API voor databases](https://neon.com/docs/reference/api/branches/create-project-branch-database). Controleer de [rechten van Neon-rollen](https://neon.com/docs/reference/compatibility) en maak beperkte applicatierollen expliciet via SQL. Splits providerbeheer, installatie, migraties en gezondheidscontroles in afzonderlijke services.

### Installatievolgorde per tenant

- [x] Voeg het npm-script `db:tenant:create` toe en test de expliciete doelverbinding.
- [x] Valideer de aanvraag opnieuw op de server. Registreer tenant, subdomein en unieke installatieopdracht atomair.
- [x] Start een duurzame taak met status `provisioning`. Toon per stap voortgang, tijdstip en veilige foutmelding in de superadmin.
- [x] Maak via Neon een database met een stabiele interne naam op basis van de tenant-ID. Controleer bestaande resources bij een herhaling.
- [x] Maak de beperkte databasegebruiker aan, stel rechten in, versleutel de verbinding en test de isolatie.
- [x] Laat de lokale beheerlaag via PostgreSQL een testdatabase en rollen aanmaken zonder Neon-aanroepen. Test dezelfde installatieflow lokaal en op een aparte Neon-testomgeving.
- [x] Vervang voor nieuwe databases de schemastappen van `scripts/apply-sql.mjs` en `scripts/migrate.mjs` door `prisma migrate deploy` met expliciete configuratie en directe verbinding naar de geselecteerde database. Voer de seed afzonderlijk uit. Houd per database één migratiesysteem actief.
- [x] Installeer neutrale standaardgegevens, menu's, pagina's, bedrijfsnaam, taal en valuta. Voeg uitsluitend op verzoek voorbeeldproducten toe. Kopieer geen Nangarwear-gegevens.
- [x] Activeer het subdomein en controleer database, bereikbaarheid en juiste shopidentiteit.
- [x] Zet de tenant op `setup`. Koppel vanaf fase 7 de optionele domeintaak en vanaf fase 8 de uitnodiging. Houd beide afzonderlijk herhaalbaar.
- [x] Hervat na tijdelijke fouten bij de eerstvolgende onvoltooide stap. Voorkom dubbele databases, rollen, seeds en uitnodigingen, ook na een timeout bij de provider.
- [x] Markeer blijvende installatiefouten als `failed`. Toon ongebruikte resources voor gecontroleerde opruiming. Laat een mislukte mail of DNS-controle een werkende installatie intact.

**Afgerond wanneer** één aanvraag een bruikbare lege testshop oplevert en een onderbroken installatie zonder duplicaten kan worden hervat.

## Fase 7 — Domeinbeheer via Vercel

[Lokale handleiding en testresultaten](FASE-7.md) · 30 december 2026 · Codex

Beide beheeromgevingen, gereserveerde hosts, subdomeinen, redirects en callbacks zijn lokaal getest. Verificatie, DNS, certificaten en Vercel-aanroepen zijn gesimuleerd. De eigen klantdomeinen en DNS-delegatie vereisen nog externe controle.

- [x] Bevestig bereikbaarheid van de beheeromgeving en twee winkels via hun standaard subdomeinen.

| Domein | Bestemming |
|---|---|
| admin.shoppilot.nl | Superadmin |
| *.shoppilot.nl | Automatische webshopsubdomeinen |
| hooks.shoppilot.nl | Vaste betaalcallbacks op de storefront |
| nangarwear.nl en www.nangarwear.nl | Voorbeelden van gekoppelde klantdomeinen |
| shoppilot.nl | Later te reserveren voor de platformwebsite |

- [ ] Configureer de wildcard volgens [Vercel-domeinbeheer](https://vercel.com/docs/platforms/multi-tenant-platforms/configuring-domains) met Vercel-nameservers of externe DNS-delegatie voor certificaatvalidatie. Controleer bestaande mail- en DNS-records vóór elke wijziging.
- [x] Controleer dat gereserveerde hosts bij de juiste applicatie aankomen en dat nieuwe subdomeinen zonder deployment werken.
- [x] Bouw domeinbeheer in zowel superadmin als shopadmin onder Instellingen → Domeinen. Controleer eigenaarsrechten server-side via de interne platform-API.
- [x] Normaliseer en reserveer iedere hostname uniek. Behandel hoofddomein en www afzonderlijk. Voorkom overname van bestaande koppelingen.
- [ ] Meld het domein via de Vercel API aan bij het storefrontproject. Toon de exacte DNS- en eventuele TXT-instructies van Vercel. De eigenaar past externe DNS aan tenzij wij die beheren.
- [x] Controleer eigendomsbewijs voor deze tenant, DNS-routering en HTTPS apart. Verifieer ook bij hergebruik van een oud domein opnieuw de bevoegdheid van de aanvrager.
- [x] Ondersteun `pending`, `verification_required`, `dns_required`, `ssl_pending`, `active`, `error` en `disabled`. Voorzie automatische controle en een handmatige knop.
- [x] Houd het subdomein beschikbaar tijdens verificatie. Sta alleen een actief domein als primair toe. Kies bij verwijdering eerst een actief vervangend domein.
- [x] Stuur publieke aliassen door naar het primaire domein met behoud van pad en query. Voorkom redirectlussen en uitzonder betaalcallbacks en verificatieverzoeken.
- [x] Pas `lib/public-url.ts`, `lib/shop-origin.ts`, `lib/seo.ts` en `lib/sitemaps.ts` aan voor canonical URL's, metadata, sitemap, facturen, e-mails, wachtwoordherstel en checkoutretouren. Gebruik alleen vertrouwde domeinen.
- [ ] Test ontkoppeling, cacheverversing, verwijdering uit Vercel en herregistratie. Houd bestaande betaalcallbacks bereikbaar tijdens domeinwissels.

**Afgerond wanneer** een beheerder en een bevoegde eigenaar elk een testdomein kunnen koppelen, verifiëren, primair maken en veilig verwijderen.

## Fase 8 — Uitnodigingen en onboarding

[Lokale handleiding en testresultaten](FASE-8.md) · 30 december 2026 · Codex

- [x] Controleer extern dat beide eigenaarsuitnodigingen zijn verzonden en gebruikt, dat per winkel één beheerder bestaat en dat de winkel na inrichting actief is.

- [x] Genereer een tijdelijk, eenmalig activatietoken gekoppeld aan tenant en eigenaar. Bewaar alleen de hash en trek eerdere tokens in bij opnieuw versturen.
- [x] Verstuur vanuit platformmail een uitnodiging met de juiste shopnaam en een werkend activatieadres. Ondersteun opnieuw versturen en handmatig uitnodigen.
- [x] Maak het eigenaarsaccount in de juiste webshopdatabase aan na verificatie. Beveilig de eerste beheerdersregistratie tegen openbare overname.
- [x] Hergebruik `lib/services/shop-setup.service.ts` en de bestaande wizard. Bewaar tussentijdse voortgang per webshop.
- [x] Laat de eigenaar achtereenvolgens account en wachtwoord, bedrijfsgegevens, logo en huisstijl, taal en valuta, verzendlanden en tarieven, betaalmethodes, e-mail en optioneel een eigen domein instellen.
- [x] Toon een afgeschermde preview en publicatiecontrole. Laat bezoekers tijdens setup alleen een tijdelijke pagina zien.
- [x] Laat de eigenaar publiceren op een geverifieerd domein of het standaard subdomein. Zet de status op `active` en ververs de juiste caches.
- [x] Test verlopen, ingetrokken, hergebruikte en bij de verkeerde shop aangeboden links. Test onderbreken en hervatten.

**Afgerond wanneer** een nieuwe eigenaar vanuit één uitnodiging zelfstandig een webshop kan inrichten en publiceren.

## Fase 9 — Betalingen, e-mail en bestanden

[Lokale handleiding en testbereik](FASE-9.md) · 30 december 2026 · Codex

Twee winkels lokaal getest met gesimuleerde Mollie- en SMTP-antwoorden. De externe uitnodigingen zijn bevestigd in fase 8. Transactionele winkelmail blijft open.

- [x] Bewaar Mollie-sleutels en test- of liveconfiguratie per webshop. Controleer ook bestaande alternatieve betaalmethodes.
- [x] Voorzie een stabiele webhook zoals `https://hooks.shoppilot.nl/mollie/{tenant-public-id}`. Gebruik de publieke ID alleen voor routering.
- [x] Pas `app/api/mollie/webhook/` en de orderservice aan. Haal de betaling met de eigen Mollie-credentials op en controleer betaling, order, bedrag, valuta en status voordat de bestelling wijzigt.
- [x] Verwerk herhaalde en vertraagde meldingen zonder dubbele effecten. Behoud de oude callbackroute voor openstaande betalingen en test na domeinwissel en blokkering.
- [x] Scheid platformmail voor uitnodigingen en beheer van shopmail voor orders, verzending, verificatie, herstel en nieuwsbrieven. Test eigen SMTP, afzender, outbox, retries en links per shop.
- [x] Behoud voorlopig `uploaded_images` per webshopdatabase. Controleer toegangsrechten en cachekeys voor afbeeldingen. Scherm facturen en exports afzonderlijk af.
- [x] Documenteer voor latere objectopslag een indeling als `tenants/{id}/products/`, `branding/` en `pages/` met expliciete toegangscontrole.

**Afgerond wanneer** twee shops onafhankelijk testbetalingen, orderverwerking, mails en bestanden verwerken zonder dat een verkeerde tenant gegevens ontvangt.

## Fase 10 — Migratiebeheer en achtergrondtaken

[Lokale handleiding en herstelproef](FASE-10.md) · 30 december 2026 · Codex

Platform 0004 en tenant 0011. PostgreSQL bewaart de wachtrij. De dagelijkse lokale back-upcontrole leest een nieuw testarchief volledig door. Bewaring en externe back-ups volgen later.

- [x] Voeg het npm-script `db:tenant:migrate` toe en test de expliciete doelverbinding.
- [x] Kies de definitieve duurzame taakverwerking en bouw voort op de installatieopdrachten uit fase 6. Leg taak-ID, tenant, status, pogingen, tijdstippen, fout en hervatpunt vast.
- [x] Voorkom dubbele verwerking met unieke opdrachten en vergrendeling per doel. Implementeer begrensde retries met oplopende wachttijd en handmatige hervatting.
- [x] Plan installaties en uitnodigingen direct, open DNS- en SSL-controles periodiek, migraties per release of op aanvraag, gezondheid periodiek en uitnodigingsopruiming en back-upcontrole dagelijks.
- [x] Maak platform- en tenantmigraties afzonderlijk versieerbaar. Gebruik per database Prisma’s `_prisma_migrations` als bron en centraal `migration_runs` voor voortgang en rapportage.
- [x] Gebruik `prisma migrate dev` uitsluitend lokaal met een afzonderlijke tijdelijke shadow database. Controleer gegenereerde SQL en leg migraties vast in Git. Gebruik in test en productie alleen beoordeelde migraties via `prisma migrate deploy`.
- [x] Toon per webshop huidige en beschikbare versie, resultaat, fout en herstartactie in de superadmin.
- [x] Test elke wijziging op een losse database, controleer herstel, migreer één interne tenant en rol daarna gefaseerd uit. Stop verdere uitrol bij ernstige fouten.
- [x] Houd de applicatie tijdens de uitrol compatibel met oude en nieuwe schema's. Verwijder verouderde velden pas nadat alle tenants zijn bijgewerkt.
- [x] Registreer fouten per webshop, hervat alleen ontbrekende stappen en genereer een eindrapport. Controleer dat nieuwe shops direct de actuele versie krijgen.
- [x] Test een afgebroken taak, een geblokkeerde migratie en een gedeeltelijke uitrol inclusief herstel.

**Afgerond wanneer** een release controleerbaar over meerdere databases kan worden uitgerold en één mislukte migratie afzonderlijk kan worden hervat.

## Fase 11 — Acceptatietests, beveiliging en herstel

[Lokaal testrapport en herstelprocedure](FASE-11.md) · 31 december 2026 · Codex

De lokale acceptatieproeven zijn geslaagd. De aanvullende externe resultaten staan bij fase 13. Vercel-previews, eigen klantdomeinen, winkelmail en Neon-herstel blijven open.

Voer deze controles met minimaal twee onafhankelijke testtenants uit. Bewaar testresultaten zonder persoonsgegevens of geheimen.

### Isolatie en toegang

- [ ] Herhaal de isolatietests op Docker en Neon. Controleer schema-overeenkomst, rolrechten, poolgedrag en migraties vanuit zowel een lege database als een kopie van Nangarwear.
- [x] Test dezelfde e-mail, productslug, kortingscode en ordernummer bij A en B. Controleer iedere lees- en schrijfactie met de verkeerde tenant, inclusief directe API-verzoeken.
- [x] Controleer dat sessies, resetlinks, uitnodigingen, bestandslinks en databasegebruikers van A geen toegang geven tot B.
- [x] Controleer parallelle verzoeken, cacheverversing, warme en koude starts en beperkte poolcapaciteit. Meet foutpercentages, responstijden en verbindingsgebruik.
- [x] Test ontbrekende context, vervalste headers, ongeldige origins, rolbeperkingen, rate limiting, 2FA, auditlogs en sleutelrotatie.
- [x] Controleer dat builds, logs, previews en browserbundels geen beheercredentials of productiegegevens blootleggen.

### Domeinen en webshop

- [x] Test wildcard, hoofddomein, www, verificatie, SSL, onbekende hosts, dubbele claims, primaire redirects, ontkoppeling en domeinwissels.
- [x] Test registratie, login, account, winkelwagen, gastcheckout, verzendregels, kortingen, Mollie-testbetaling, order, voorraad, factuur en e-mail.
- [x] Controleer beheer van producten, medewerkers, page builder, menu's, uploads, branding, talen, SEO, sitemap en canonical URL's per shop.

### Platform en herstel

- [x] Doorloop installatie, hervatten, uitnodigen, setup, publiceren, blokkeren, heractiveren, archiveren en gecontroleerde verwijdering met wegwerpgegevens.
- [x] Test provideruitval, dubbele taken, falende migraties, oude en nieuwe callbacks en herstel na storingen. Controleer auditregistratie en meldingen.
- [x] Richt onafhankelijke platformback-ups, webshop-exports en passende bestandsback-ups in. Leg bewaartermijn, toegang en periodieke hersteltests vast.
- [x] Herstel één tenant eerst naar een tijdelijke database. Gebruik bij herstel op branchniveau een tijdelijke branch en haal alleen de getroffen database terug.
- [x] Controleer aantallen, ordertotalen, bestanden en integraties na herstel. Bewijs dat de andere tenant ongewijzigd bleef en meet de hersteltijd.
- [x] Voer lint, typecheck, automatische tests, builds en acceptatietests van beide apps uit. Documenteer resterende risico's en los kritieke fouten op.

**Afgerond wanneer** de isolatie, herstelbaarheid en kritieke klantflows aantoonbaar werken en de afgesproken hersteltijden haalbaar zijn.

## Fase 12 — Lokale voorbereiding van Nangarwear

Voorkeur is de bestaande database rechtstreeks te koppelen als infrastructuur, rechten en schema dat toelaten. Oefen eerst met een afgeschermde kopie. Voer geen nieuwe winkelinstallatie of voorbeeldseed uit op de bestaande shop.

### Voorbereiding

[Lokale proef en draaiboek](FASE-12.md) · 31 december 2026 · Alleen de afgeschermde kopie is getest. De 2FA-proef gebruikt een fictieve gebruiker. De oude SMTP- en Mollie-configuratie is uitsluitend offline verwerkt.

- [x] Test op de afgeschermde kopie de omzetting van bestaande 2FA- en integratiegeheimen naar enc:v2 per winkel. Controleer login, nieuwe links en herstel met de oude sleutel vóór omschakeling.
- [x] Controleer op de kopie de schemahistorie, bestaande setup, beheerders, integratieconfiguratie en betaalreferenties. Controleer dat de registratie geen beheerders of uitnodigingen toevoegt.
- [x] Vergelijk accounts en wachtwoordhashes, producten en varianten, orders en betaalreferenties, afbeeldingen, instellingen, pagina's, menu's, kortingen en SEO-URL's met de nulmeting.
- [x] Oefen de omschakeling en terugval lokaal met één schrijver en behoud van een nieuwe proefbestelling.

**Afgerond wanneer** de lokale vergelijking en terugvalproef zijn vastgelegd. De productiehandelingen zijn verplaatst naar fase 14.

## Fase 12A — Bestaande webshops importeren (buiten scope)

**Doel** · Oefen de volledige import met twee lokale winkels. Gebruik de [proef uit fase 12](FASE-12.md) als referentie. De bron blijft alleen-lezen.

### Inventarisatie en proefimport

- [ ] Scheid de actie **Bestaande winkel koppelen** van de installatie van een nieuwe winkel. Beperk de actie tot bevoegde superadmins en registreer wie de import start.
- [ ] Laat de beheerder bron, doel, tenant-ID, eigenaar en gewenste host bevestigen. Weiger een verkeerde omgeving, een al gekoppelde database, dubbele host of onduidelijke identiteit.
- [ ] Ondersteun bestaande databasenamen en rollen zonder de naamconventie voor nieuwe winkels af te dwingen. Controleer de relatie met `company.id`.
- [ ] Genereer zonder schrijfacties een rapport met schemaversie, migratiechecksums, extensies, bijzondere indexen, rechten, setupstatus en ontbrekende instellingen.
- [ ] Vergelijk het schema met de Prisma-baseline. Stop bij afwijkingen en markeer alleen aantoonbaar aanwezige migraties als toegepast.
- [ ] Leg per proef vast wanneer rechtstreeks koppelen mogelijk is en wanneer een kopie met schrijfpauze en eindsynchronisatie nodig is.

### Uitvoering op wegwerpdatabases

- [ ] Registreer een afgeschermde tenant met beperkte applicatierol. Blokkeer publieke routes, uitgaande mail, betaalverzoeken en achtergrondtaken tijdens de import.
- [ ] Pas uitsluitend ontbrekende migraties toe. Sla installatie, voorbeelddata, nieuwe beheerders en uitnodigingen over.
- [ ] Neem de bevestigde eigenaar, bestaande accounts en setupstatus over. Test meerdere beheerders, ontbrekende eigenaar en een onvoltooide setup.
- [ ] Zet oude geheimen per winkel om, controleer ontsleuteling en behandel verlopen sessies en oude links. Stop bij onleesbare gegevens.
- [ ] Vergelijk de gegevens uit de nulmeting, inclusief bestanden, voorraad, ordertotalen, betaalreferenties, redirects en publieke URL’s. Bewaar alleen een rapport zonder persoonsgegevens.
- [ ] Test afbreken, hervatten en opnieuw aanbieden van dezelfde import. Controleer dat de bron en tweede winkel ongewijzigd blijven.
- [ ] Oefen terugval na een nieuwe bestelling en een vertraagde callback. Bewijs dat één applicatie mag schrijven en geen betaling verloren gaat.

**Afgerond wanneer** beide importvarianten lokaal herhaalbaar zijn, afwijkingen de import stoppen en het vergelijkingsrapport geen onverklaarde verschillen bevat.

## Fase 12B — Achtergrondtaken en configuratie per omgeving

**Doel** · Maak de uitvoering onafhankelijk van de lokale Docker-inrichting. Gebruik lokaal uitsluitend testadapters.

**Installatieworker · 1 januari 2027 · Codex** · [Configuratie en controle](OPZET.md#5-worker-voor-automatische-installaties)

- [x] Registreer de worker als derde npm-workspace en leg de [Railway-configuratie](../apps/worker/railway.ts) vast. Controleer de SDK en het startcommando lokaal.
- [x] Documenteer de Vercel- en Railway-variabelen met herkomst en veilige voorbeelden.
- [x] Gebruik dezelfde installatiestappen voor Docker en Neon. Controleer lokaal de expliciete keuze voor Neon en de gescheiden databasedoelen.
- [x] Test lokaal twee gelijktijdige workers, hervatten na een onderbreking en maximaal drie pogingen met oplopende wachttijd. Stop direct bij een ongeldige aanvraag.
- [x] Verwerk uitnodigingen afzonderlijk. Test lokaal dat een mailfout de installatie intact laat en een hervatting geen dubbele uitnodiging verstuurt.
- [x] Controleer de Railway-heartbeat, taakduur en het resultaat van een uitgestelde en daarna geslaagde installatie.

**Overige taken en controles** · [Taken, instellingen en lokale tests](FASE-12B.md)

- [x] Inventariseer installatie, uitnodigingen, DNS, SSL, migraties, mail, opruiming, gezondheidscontroles en back-ups. Noteer eigenaar, frequentie, looptijd en herstelactie per taak.
- [x] Leg per app en worker vast welke instellingen en rechten nodig zijn voor lokaal gebruik, preview, externe test en productie. Werk de voorbeelden zonder geheime waarden bij.
- [x] Weiger bij het opstarten ontbrekende of tegenstrijdige omgevingsinstellingen.
- [ ] Test dat lokale opdrachten en previews nooit een productiedoel selecteren.
- [x] Scheid Docker-specifieke opdrachten van de gemeenschappelijke taakverwerking. Laat migraties en herstartacties in de superadmin dezelfde doelcontrole gebruiken als de CLI.
- [x] Kies en documenteer de toekomstige externe planner en uitvoerder. Test de aanroep lokaal met authenticatie, beperkte rechten en bescherming tegen dubbele uitvoering.
- [x] Verplaats herhaalpogingen voor orderbevestigingen en shopmail uit de storefronttimer naar de duurzame wachtrij. Voorkom dat twee wachtrijen dezelfde mail versturen.
- [x] Geef iedere taak een unieke opdracht, doel, status en hervatpunt. Test twee workers, een verlopen vergrendeling en een processtop tijdens uitvoering.
- [ ] Begrens de totale looptijd per taak. Er zijn al time-outs per bewerking en een waarschuwing bij stilstand.
- [x] Onderscheid tijdelijke en blijvende fouten. Begrens pogingen, vergroot wachttijden en bied gecontroleerd hervatten na herstel.
- [x] Bepaal per tenantstatus welke taken toegestaan blijven.
- [x] Test blokkering tijdens een open betaling en controleer de oude en vaste callbackroute. Zie fase 12C.
- [ ] Test onderhoud en archivering met open betalingen.
- [x] Test eerlijke verwerking over meerdere winkels, begrens gelijktijdige verbindingen en voorkom dat één trage winkel andere taken ophoudt.
- [x] Registreer wachttijd, duur, laatste succes en veilige foutmelding. Test waarschuwingen bij een stilgevallen worker of oplopende wachtrij.

**Afgerond wanneer** de planning lokaal zonder geopende storefront doorloopt, taken na een herstart hervatten en dubbele verwerking uitblijft.

## Fase 12C — Lokale e-mail en betaalstromen

**Lokaal afgerond** · [Handleiding en testopzet](FASE-12C.md). Beide winkels zijn via HTTP getest met Mailpit en een gesimuleerde betaalprovider. Er zijn geen externe transacties uitgevoerd.

### Mailpit en bezorging

- [x] Voeg Mailpit aan de lokale Docker-omgeving toe. Bind de interface aan loopback, schakel doorsturen uit en documenteer starten, bekijken en opruimen.
- [x] Maak een expliciete lokale mailconfiguratie voor platform en winkels. Sta alleen de vaste testbestemming toe en behoud de bestaande SMTP-controles in andere omgevingen.
- [x] Controleer afzender, antwoordadres, ontvanger, taal, huisstijl, links en bijlagen bij twee winkels met dezelfde klant.
- [x] Test uitnodigen, opnieuw uitnodigen, verificatie, wachtwoordherstel, gastactivatie, orderbevestiging, verzending en nieuwsbrief.
- [x] Simuleer een mislukte eerste uitnodiging. Controleer dat een ingetrokken record de volgende bezorgpoging niet blokkeert en dat alleen de juiste link werkt.
- [x] Test time-outs, uitval, herstel, maximale pogingen en handmatig opnieuw verzenden. Voorkom dat oude testmail later bij echte ontvangers terechtkomt.

### Betalingen

- [x] Laat een lokale betaalprovider de volledige browserflow ondersteunen, inclusief doorsturen, terugkeer, annulering en callbacks. Blokkeer echte betaalverzoeken.
- [x] Test betaling bij levering en gesimuleerde Mollie-betalingen als gast en klant met korting, verzendkosten en voorraadcontrole.
- [x] Test open, betaald, mislukt, verlopen en geannuleerd. Controleer orderstatus, voorraad, factuur, klantmail en nieuwe betaalpogingen.
- [x] Test dubbele, vertraagde en verkeerd geadresseerde callbacks, een afwijkend bedrag of valuta en een vervangen betaalreferentie.
- [x] Wissel het primaire domein en blokkeer de winkel tijdens een open betaling. Test de oude en de vaste callbackroute.
- [x] Vergelijk de lokale betaalregistratie met de orders. Toon afwijkingen voor handmatige controle zonder automatisch opnieuw te incasseren.

**Afgerond wanneer** twee winkels de volledige klantflow lokaal doorlopen, alle mail in Mailpit blijft en herhaling geen dubbele zakelijke gevolgen heeft.

## Fase 12D — Superadmin, monitoring en herstel

- [x] Toon installatiestappen, status, pogingen, tijdstippen en veilige meldingen onder Achtergrondtaken.
- [ ] Vernieuw de installatiestatus automatisch tijdens de installatie en controleer de overgang naar Inrichting en Actief.
- [ ] Toon per webshop bereikbaarheid, laatste controle, schemaversie, databasegrootte en verbindingsgebruik met meettijdstip.
- [ ] Toon de laatste geslaagde back-up, ouderdom, omvang, laatste herstelproef en eventuele fout. Maak ontbrekende of verouderde metingen herkenbaar.
- [ ] Voeg filters toe voor winkel, taaktype, periode en status. Toon pogingen, volgende uitvoering, laatste fout en hervatpunt.
- [ ] Laat een bevoegde beheerder mislukte taken veilig hervatten. Controleer de doelwinkel opnieuw en registreer de actie.
- [ ] Toon mailstatus en bezorgpogingen met gemaskeerde adressen. Beperk opnieuw verzenden tot geldige berichten en bevoegde gebruikers.
- [ ] Toon per winkel betaalmodus, configuratiestatus, laatste callback en onopgeloste afwijkingen zonder sleutels of volledige betaalgegevens.
- [ ] Voeg een onderhoudsmodus per winkel toe. Beperk schrijfacties, houd noodzakelijke callbacks bereikbaar en test terugkeer naar de eerdere status.
- [ ] Maak auditlogs doorzoekbaar op actor, tenant, actie, resultaat en tijdstip. Controleer dat gevoelige inhoud ontbreekt.
- [ ] Definieer waarschuwingsgrenzen voor fouten, uitval, capaciteit, wachtrijen en gemiste back-ups. Test melding, ontdubbeling en herstelbericht.
- [ ] Laat een beheerder lokaal een versleutelde export en een herstelproef naar een nieuwe tijdelijke database starten. Toon het vergelijkingsrapport en blokkeer overschrijven van de bron.
- [ ] Vervang de bufferlimiet van 256 MiB door verwerking in delen. Test een groter archief, onvoldoende schijfruimte, een afgebroken export en een beschadigd bestand.
- [ ] Oefen gescheiden toegang tot sleutels en archieven, sleutelrotatie, bewaartermijnen en opruiming. Behoud de laatst bruikbare back-up bij mislukking.
- [ ] Test directe API-aanroepen zonder bevoegdheid en met een andere tenant. Controleer dat ook geweigerde beheeracties traceerbaar zijn.

**Afgerond wanneer** een beheerder een storing kan herkennen, onderzoeken, herstellen en controleren vanuit de superadmin zonder toegang tot databasegeheimen.

## Fase 12E — Beveiliging, belasting en browseracceptatie

### Beveiliging en continuïteit

- [ ] Werk de rechtenmatrix bij voor bezoeker, klant, medewerker, eigenaar, superadmin en worker. Test toegestane en geweigerde handelingen via de interface en directe API-aanroepen.
- [ ] Herhaal de isolatieproeven met ontbrekende tenantcontext, vervalste headers, ongeldige origins, verlopen sessies en dezelfde identifiers bij verschillende winkels.
- [ ] Controleer 2FA, sessie-intrekking, eenmalige links, rate limiting, sleutelrotatie en auditregistratie. Oefen herstel met fictieve oude sleutels.
- [ ] Inventariseer lokaal de mogelijke blootstelling uit fase 0 zonder waarden te tonen. Leg vast welke sleutels extern moeten worden vervangen en wie dit verifieert.
- [ ] Controleer browserbundels, logs, foutmeldingen, testartefacten, exports en previews op gevoelige gegevens. Test de afscherming met herkenbare fictieve waarden.
- [ ] Definieer vooraf meetbare grenzen voor responstijd, foutpercentage, verbindingsgebruik, geheugengebruik en wachttijd. Noteer de lokale testcapaciteit.
- [ ] Test stapsgewijs met 10, 25 en 50 fictieve winkels, koude en warme starts, gelijktijdige checkouts en langdurige belasting. Rapporteer p95 en p99 per scenario.
- [ ] Simuleer een trage of uitgevallen database, volle pool, netwerkonderbreking en herstart. Bewijs dat andere winkels bereikbaar blijven en dat geen gegevens tussen winkels wisselen.
- [ ] Herstel een representatief grote winkel naast een actieve tweede winkel. Meet tijd en gegevensverlies tegen de doelen van twee uur herstel en maximaal vijftien minuten verlies. Noteer wat alleen extern bewezen kan worden.

### Browseracceptatie

- [ ] Richt Playwright in met geïsoleerde testdata en aparte browsercontexten voor de twee winkels en de superadmin.
- [ ] Test installatie, uitnodiging, inrichting, preview, publicatie, domeinwissel, onderhoud en hervatten op desktop en mobiel.
- [ ] Test registratie, 2FA, herstel, winkelwagen, gastcheckout, betaling, orderhistorie en factuur. Controleer uitloggen en wisselen tussen twee hosts.
- [ ] Test productbeheer, medewerkersrechten, pagina’s, menu’s, uploads, branding, talen en SEO. Controleer toetsenbordbediening, foutmeldingen en kleine schermen.
- [ ] Leg bevindingen vast met ernst, eigenaar en herhaalbare test. Los blokkerende fouten op en voer de betrokken regressietests opnieuw uit.

**Afgerond wanneer** de afgesproken lokale grenzen zijn gehaald, de kritieke browserflows slagen en er geen openstaande blokkades voor een externe test zijn.

## Fase 12F — Git, reproduceerbare installatie en CI

- [x] Inventariseer gewijzigde, klaargezette, verwijderde en nieuwe bestanden. Controleer conflicterende routes en behoud bestaand werk van anderen. Controle op 1 januari 2027 · `apps/platform/app/page.tsx` staat in de index en ontbreekt in de werkmap. De optionele catch-all `[[...path]]/page.tsx` bedient ook de hoofdroute.
- [ ] Los dit verschil in de Git-index op vóór de volgende release en controleer de hoofdroute vanuit de definitieve commit.
- [ ] Controleer welke bronbestanden, migraties, tests en handleidingen in Git horen. Sluit geheimen, lokale post, databasekopieën, klantdata en gegenereerde uitvoer uit.
- [ ] Leg ondersteunde Node-, npm-, Prisma- en PostgreSQL-versies vast. Controleer de lockfile en documenteer alle benodigde variabelen met fictieve voorbeelden.
- [ ] Verdeel afgerond werk in controleerbare commits. Controleer de uiteindelijke Git-inhoud en noteer de exacte revisie die wordt getest.
- [ ] Installeer vanuit een schone checkout in een afzonderlijke omgeving zonder bestaande volumes of configuratie. Test installatie, clientgeneratie, migraties en herhaald opstarten.
- [ ] Start beide apps en de workers volgens de README. Maak een eerste beheerder en twee winkels aan zonder handmatige databasewijzigingen.
- [ ] Richt CI in voor lint, typecheck, unit- en integratietests, builds van beide apps, migratiecontrole, browseracceptatie en controle van browserbundels.
- [ ] Gebruik per CI-run tijdelijke databases en fictieve sleutels. Test opruiming bij succes en mislukking. Houd de echte fase 12-archieven en de optionele overstapproef buiten CI.
- [ ] Controleer wijzigingen aan gedeelde code en beide Prisma-schema’s. Bewijs met een opzettelijk falende test dat de controles de vrijgave blokkeren.
- [ ] Documenteer de werkwijze voor release, terugval, herstel en storingen. Controleer de instructies met een tweede schone installatie.
- [ ] Maak een rapport voor de kandidaatversie met testresultaten, bekende beperkingen en de nog vereiste externe controles. Houd automatisch publiceren uitgeschakeld.

**Afgerond wanneer** dezelfde revisie vanuit een lege omgeving reproduceerbaar werkt en alle lokale en geautomatiseerde controles met fictieve gegevens slagen.

## Fase 13 — Afzonderlijke externe testomgeving

**Tussenstand** · De afzonderlijke externe controles hieronder zijn al uitgevoerd. Voor formele acceptatie blijven afronding van 12B–12F, goedkeuring van de testomgeving, kosten en testdomeinen vereist. Gebruik voor verdere proeven geïsoleerde testgegevens en testsleutels.

### Infrastructuur en isolatie

- [ ] Bevestig het testbudget, de verantwoordelijken, regio, limieten en waarschuwingen voor verbruik. Rond de toepasselijke inventarisatie en credentialcontrole uit fase 0 af.
- [x] Gebruik aparte Neon-projecten voor platform en winkels. Controleer de eigenaar en dat de winkelrollen geen CONNECT-recht op andere niet-systeemdatabases hebben.
- [ ] Controleer het herstelvenster en het verbindingsbudget van beide projecten.
- [ ] Richt de twee Vercel-testprojecten uit fase 1 in met eigen roots, gedeelde wijzigingsdetectie en afzonderlijke instellingen voor test en preview.
- [ ] Controleer dat storefront, superadmin, migraties en workers uitsluitend de vereiste testrechten krijgen. Bewijs dat previews geen productiebronnen kunnen gebruiken.
- [ ] Publiceer uitsluitend de geteste kandidaatversie op de testhosts. Controleer onafhankelijke builds, routing, logs en terugkeer naar de vorige testversie.

### Volledige keten

- [x] Installeer twee winkels op Neon. Hervat de eerste na herstel van de rechten en controleer de automatische herpoging bij de tweede. Controleer de database, rol, eigenaar en één gebruikte uitnodiging per winkel.
- [ ] Onderbreek de externe worker gecontroleerd tijdens een installatie en controleer na hervatten op dubbele resources en uitnodigingen.
- [x] Activeer de Railway-worker en bevestig dat een nieuwe aanvraag zonder handmatig terminalcommando wordt verwerkt.
- [ ] Test extern de workerherstart, dubbele uitvoering, definitief mislukte taken, meldingen en een gefaseerde migratie met een geblokkeerde tweede winkel.
- [ ] Doorloop fase 7 op een apart testdomein. Test wildcard, hoofddomein, www, TXT-bewijs, SSL, primaire redirects, ontkoppeling en herregistratie. Bewaar bestaande mailrecords.
- [x] Controleer externe platformuitnodigingen en de succesvolle nieuwe verzending na een eerdere mailfout.
- [ ] Test externe winkelmail en controleer voor beide mailstromen afzenders, domeinauthenticatie, links, bijlagen, bezorgfouten en opnieuw versturen.
- [ ] Voer Mollie-testbetalingen uit met aparte testsleutels. Controleer de opnieuw bij Mollie opgehaalde betaalgegevens volgens fase 9, beide callbackroutes, domeinwissel en blokkering.
- [ ] Herhaal de kritieke Playwright-scenario’s en de isolatie- en belastingtests uit fase 11 en 12E. Vergelijk met de lokale resultaten en bevestig dat een nieuwe winkel geen deployment vereist.
- Buiten scope · Test de import van een bestaande fictieve winkel met afwijkende databasenaam, bestaande beheerders en open orders. Vergelijk de gegevens en oefen terugval.

### Herstel en besluit

- [ ] Richt onafhankelijke externe back-ups en gescheiden sleutelbewaring in. Test toegangsrechten, uitval, waarschuwingen en de afgesproken bewaartermijn.
- [ ] Herstel op een tijdelijke Neon-branch naar een gekozen tijdstip. Haal alleen de getroffen database terug en vergelijk orders, betalingen, bestanden en integraties met de nulmeting.
- [ ] Bewijs dat de tweede winkel ongewijzigd bleef. Meet het hele hersteltraject inclusief detectie, controle en heropening tegen de afgesproken doelen. Ruim tijdelijke testbronnen op.
- [ ] Sluit de bewezen externe punten in de eerdere fases. Leg resterende afwijkingen, kosten, testresultaten en verantwoordelijken vast. Bevestig afzonderlijk of fase 14 mag worden voorbereid.

**Afgerond wanneer** de externe keten aantoonbaar werkt, de hersteldoelen zijn gehaald en alle blokkerende bevindingen zijn opgelost. Dit geeft nog geen toestemming voor livegang.

## Fase 14 — Gecontroleerde productieovergang Nangarwear (historisch scenario, buiten scope)

**Startvoorwaarde** · Fase 13 is aantoonbaar afgerond. Gebruik het [draaiboek](FASE-12.md) en de geaccepteerde revisie. De oorspronkelijke open productiestappen van fase 12 staan hieronder. Stop bij ontbrekende goedkeuring, onverklaarde verschillen of een onbewezen terugvalroute.

### Besluit en voorbereiding

- [ ] Leg de beoogde revisie, het onderhoudsvenster, de observatieperiode, de beslisser en de uitvoerders voor database, domeinen, betalingen en communicatie vast.
- [ ] Bevestig dat de eerdere open punten zijn afgehandeld, inclusief vervangen blootgestelde sleutels, capaciteitsgrenzen en toegang tot de back-ups.
- [ ] Herhaal de nulmeting en maak een actuele, geteste back-up. Leg de bestaande deployment, configuratie, domeinkoppelingen en terugvalroute vast.
- [ ] Bevestig de productie-eigenaar, actuele schemaversie en setup, domeinen, e-mail, Mollie en oude callbacks vóór omschakeling. Voorkom dubbele beheerders en uitnodigingen.
- [ ] Kies rechtstreeks koppelen of gecontroleerd kopiëren op basis van het importverslag. Maak vooraf een plan voor open betalingen, achterstallige e-mail en inkomende callbacks.
- [ ] Leg vooraf de grenswaarden en stopcriteria vast. Laat de eigenaar het go/no-go-besluit voor de productieovergang expliciet bevestigen.
- [ ] Communiceer de eventuele noodzaak om opnieuw in te loggen bij de geplande productieomschakeling. Concept staat in het draaiboek.

### Schrijfpauze en omschakeling

- [ ] Bevestig het omschakelmoment en de verantwoordelijke. Voorkom gelijktijdige schrijfacties naar twee databases en dubbele achtergrondtaken.
- [ ] Pauzeer schrijvers en workers, laat lopende transacties afronden en borg de latere verwerking van binnenkomende betaalmeldingen. Noteer de laatste verwerkte order en betaling.
- [ ] Maak de definitieve herstelkopie. Voer bij een aparte doeldatabase de eindsynchronisatie uit. Vergelijk tellingen, ordertotalen, voorraad, bestanden en betaalreferenties voordat verkeer wordt toegelaten.
- [ ] Registreer Nangarwear als eerste productietenant. Koppel de bestaande database met beperkte rechten of plan een gecontroleerde kopie met schrijfpauze en eindsynchronisatie.
- [ ] Controleer de Prisma-historie en voer alleen ontbrekende, beoordeelde migraties uit. Gebruik de importprocedure uit 12A. Voorkom seeddata en dubbele registraties.
- [ ] Zet de vereiste geheimen om. Verifieer toegang, 2FA, bestaande beheerders en betaalconfiguratie. Bewaar de vorige sleutels afgeschermd voor herstel.
- [ ] Bevestig dat de nieuwe omgeving als enige mag schrijven. Test de nieuwe route afgeschermd en controleer de isolatie van een tweede winkel.
- [ ] Zet het bestaande domein gecontroleerd over naar de nieuwe storefront. Controleer DNS, HTTPS, redirects, shopidentiteit en bereikbaarheid.
- [ ] Hervat precies één set workers en verwerk opgevangen gebeurtenissen gecontroleerd. Controleer oude en nieuwe callback-URL’s op dubbele effecten.
- [ ] Controleer direct login, shopadmin, checkout, orderregistratie, betaalcallbacks, e-mail, afbeeldingen en SEO. Vergelijk totalen opnieuw.

### Bewaking, terugval en overdracht

- [ ] Monitor fouten, verbindingen, prestaties, betalingen en uitgaande e-mail gedurende de afgesproken observatieperiode.
- [ ] Controleer bij elk beslismoment of de stopcriteria zijn bereikt. Noteer bij een stabiele overgang dat terugval niet van toepassing was.
- [ ] Bij verkeerde tenantdata, dataverlies of uitval van kritieke flows onmiddellijk de uitrol stoppen. Isoleer getroffen routes, behoud nieuwe orders en betalingen, herstel de compatibele vorige deployment en domeinconfiguratie en verifieer de gegevens vóór heropening.
- [ ] Controleer na eventuele terugval het behoud van alle transacties sinds de schrijfpauze, de compatibiliteit van geheimen en de actieve schrijver. Laat de eigenaar heropening bevestigen.
- [ ] Controleer de eerste geplande back-up en herstelproef na de overgang. Bevestig dat een nieuwe winkel zonder codewijziging of deployment kan worden aangesloten.
- [ ] Leg vast of terugval nodig was. Reconcilieer openstaande betalingen en orders. Ruim oude configuratie pas op na een geslaagde observatieperiode en werk de beheerhandleiding bij.
- [ ] Laat de eigenaar de overdracht accepteren. Bewaar het eindrapport met revisie, meetresultaten, incidenten en eventuele vervolgacties zonder klantgegevens of sleutels.

**Afgerond wanneer** Nangarwear stabiel in productie draait, alle gegevens zijn gecontroleerd en een tweede webshop zonder codewijziging of deployment kan worden aangesloten.

## Afbakening na V1

De winkelimport en de overstap van Nangarwear vallen buiten V1. Onderstaande uitbreidingen vallen buiten de raming en blokkeren de eerste oplevering niet.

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
