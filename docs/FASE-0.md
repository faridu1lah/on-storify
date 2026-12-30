# On-Storify — fase 0

30 december 2026 · Uitgevoerd door Codex in on-storify. [Checklist](SHOPPILOT-MULTI-TENANT-PLAN.md). Na de eerste inventarisatie is Neon uitsluitend via een TLS-verbinding met transaction_read_only=on geraadpleegd.

## Lokale uitgangssituatie

- Node 26.15.1, Next 16.5.3, React 19.3.1, TypeScript 6.0.3, pg 8.23.1. Voor Prisma 7 lokaal Node 24 voorstellen. Node 26 valt buiten de [vermelde versies](https://www.prisma.io/docs/orm/reference/system-requirements).
- Docker 29.10.1 met postgres:17-alpine beschikbaar. De gekopieerde configuratie verwijst naar Neon. Productieversie, extensies, hosting, domeinen, DNS-beheer en eigenaar nog bevestigen. Vercel is de beoogde host. Integraties omvatten Mollie, SMTP, Geoapify en TinyMCE.
- Alleen in deze kopie staan .env en test.env afgeschermd in .git/phase0-local met maprechten 700 en bestandsrechten 600. Dit is lokale quarantaine, geen versleutelde back-up. Beide namen worden genegeerd door Git. Geen productievariabelen uit de shell gebruiken. De meegekopieerde .next-build niet starten.
- JWT_SECRET en DATA_ENCRYPTION_KEY in de gekopieerde configuratie komen overeen met voorbeeldwaarden in README.md en .env.example. Controleer afzonderlijk of productie die waarden gebruikt. Bij gebruik sessiesleutel vervangen en sessies intrekken. Voor versleutelde gegevens eerst herstel en herencryptie met sleutelversies testen. Geen sleutels gewijzigd. De nieuwe repository heeft geen oude Git-historie om eerdere blootstelling te beoordelen.

## Inventarisatie en lokale gidsen

| Onderdeel | Bevinding |
|---|---|
| SQL en opstarten | lib/db.ts heeft één pg-pool. 23 bestanden in app en lib importeren de databasehelper. scripts/apply-sql.mjs en migrate.mjs gebruiken DATABASE_URL of .env. migrate-images-to-db.mjs gebruikt DATABASE_URL. predev, prebuild en prestart starten db:setup met schema, migraties en seed. Geen van deze commando’s uitgevoerd. |
| Schemawijzigingen | Controleer ook app/api/ddl/route.ts en lib/db/ddl.ts. De adminroute vereist ENABLE_DDL_API. Houd deze uitgeschakeld. |
| Globale toestand | lib/server-cache.ts gebruikt een procesbrede Map. Controleer met name bedrijfsgegevens, menu's, verzending en uploads. lib/revalidate-storefront.ts ververst paden zonder tenantcontext. |
| Pagina's | Revalidatie in seconden voor / en /[slug] 300, /collections/[slug] 1800, layout, sitemap.xml en llms.txt 3600, robots 86400. API's voor bedrijf en menu gebruiken force-dynamic. Controleer werkelijke rendering per host later. |
| Sessies en opslag | proxy.ts en lib/auth.ts gebruiken store_session. Winkelwagen, checkout, verlanglijst en cookiemelding gebruiken browseropslag. Controleer hostisolatie en toegang opnieuw in de serverlaag. |
| Media en taken | app/api/uploads, uploads.service.ts en uploaded_images. /api/mollie/webhook zoekt op betaal-ID. instrumentation.ts start bij ingestelde database in Node iedere minuut retryOrderConfirmations. Geen timers, mails of betalingen gestart. |
| Lokale Next-gidsen | Onder node_modules/next/dist/docs/app zijn getting-started/proxy.md, getting-started/caching.md, guides/caching-without-cache-components.md en guides/environment-variables.md geraadpleegd. Proxy alleen voor vroege controles. Houd rekening met padrevalidatie en voorrang van process.env boven dotenv. |

## Herstelproef zonder klantgegevens

Tijdelijke container zonder extern netwerk, zonder hostmount en met tijdelijke opslag. db/schema.sql en alle aanwezige migraties 0005–0008 uitgevoerd met stoppen bij SQL-fouten. pg_dump in custom formaat en pg_restore naar een tweede lege database slaagden. Voor en na herstel 25 tabellen in het huidige schema. Container verwijderd. Geen seed, applicatie of productieback-up gebruikt. Dit bewijst uitsluitend dat het lokale schema installeerbaar en herstelbaar is.

Controleer op een echte herstelde kopie de migratiehistorie vóór 0005, pgcrypto, de partiële checkout-index, unieke menu-indexen per plaatsing, LOWER(code) en NULLS NOT DISTINCT op cart_items. Vergelijk met Prisma-introspectie en behoud afwijkende SQL.

## Capaciteit en kosten

- [Neon-plannen](https://neon.com/docs/introduction/plans) en [pooling](https://neon.com/docs/connect/connection-pooling). Launch rekent USD 0,106 per CU-uur. De limiet van 10.000 poolclients is geen limiet voor gelijktijdige queries. Bevestig specifiek plan, database- en rollimiet per branch, compute, opslag en herstelvenster.
- [Vercel-limieten](https://vercel.com/docs/limits) en [prijzen](https://vercel.com/pricing). Pro heeft een zachte limiet van 100.000 domeinen per project. Domeinlijst per project 200 verzoeken per minuut per gebruiker. Functies met Fluid Compute standaard 300 seconden, Pro regulier maximaal 800. Controleer teamplan, daadwerkelijke kosten, quota per beheeractie en taakprovider vóór capaciteitskeuze.

## Herstel van de echte database · 30 december 2026

- [x] Neon PostgreSQL 17.12, pgcrypto en plpgsql vastgesteld. Logische pg_dump in custom formaat via directe verbinding. Geen rollen, eigenaarsrechten, ACL’s of replicatieconfiguratie overgenomen.
- [x] AES-256-GCM-archief buiten Git in /Volumes/Dev/Private/on-storify-backups/nangarwear-20261230.dump.enc. Sleutel apart in ~/.on-storify-keys/nangarwear-20261230.key. Formaat 12 bytes IV, ciphertext, 16 bytes authenticatietag. Bewaar sleutel en archief apart en beveiligd.
- [x] Hersteld in PostgreSQL 17, Docker-container on-storify-restore, volume on-storify-phase0-20261230, database shop. Geen netwerk of gepubliceerde poorten. Na verificatie gestopt. Het volume bevat echte klantgegevens en is geen geanonimiseerde testomgeving. De eerste container on-storify-phase0 mislukte bij initialisatie en moet uit blijven omdat die naar hetzelfde volume verwijst.
- [x] Bij herstel uitsluitend ALTER COLUMN ... SET (pg_attver=...) uit de pre-data SQL gefilterd omdat lokale PostgreSQL deze optie weigert. Data en post-data inclusief constraints vervolgens via pg_restore hersteld. Het versleutelde origineel bevat de optie nog.
- [x] 26 tabellen inclusief schema_migrations. Neon en lokale kopie vergeleken op 3 gebruikers, 6 producten, 0 varianten, 3 afbeeldingen, 11 pagina’s, 3 collecties en 4 orders met 2 betaalreferenties. EUR 1.475 totale orderwaarde, waarvan 2 betaald (538), 1 verlopen (399), 1 open (538). Geen omzetclaim of externe betaalreconciliatie.
- [ ] Nog afzonderlijk bestanden en configuratie veilig back-uppen en herstellen. De lokale kopie en sleutel op dezelfde machine bieden geen bescherming tegen verlies van de machine.
- [ ] Controleer werkelijke URL's, kritieke flows, kortingen en retouren op een geschoonde kopie. Voer Prisma-introspectie en migratievergelijking daar uit.
- [ ] Bevestig infrastructuur, budget, hersteldoelen en verantwoordelijke. Controleer productiegeheimen buiten het rapport.
