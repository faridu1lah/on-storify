# On-Storify — fase 0

30 december 2026 · Uitgevoerd door Codex in on-storify. [Checklist](SHOPPILOT-MULTI-TENANT-PLAN.md). Na de eerste inventarisatie is Neon uitsluitend via een TLS-verbinding met transaction_read_only=on geraadpleegd.

## Lokale uitgangssituatie

- Node 26.15.1, Next 16.5.3, React 19.3.1, TypeScript 6.0.3, pg 8.23.1. Voor Prisma 7 lokaal Node 24 voorstellen. Node 26 valt buiten de [vermelde versies](https://www.prisma.io/docs/orm/reference/system-requirements).
- Docker 29.10.1 met postgres:17-alpine beschikbaar. De gekopieerde configuratie verwijst naar Neon. Productieversie, extensies, hosting, domeinen, DNS-beheer en eigenaar nog bevestigen. Vercel is de beoogde host. Integraties omvatten Mollie, SMTP, Geoapify en TinyMCE.
- De eerdere quarantaine .git/phase0-local is niet meer aanwezig. De werkboom bevat geen .env of test.env. Zie het afzonderlijke versleutelde bestandsarchief hieronder. Beide namen worden genegeerd door Git. Geen productievariabelen uit de shell gebruiken. De meegekopieerde .next-build niet starten.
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

## Vervolgcontrole op 30 december 2026

### Voorlopige besluiten

De eigenaar is platformbeheerder en beslist over doorgaan en terugvallen. Werknaam On-Storify, beoogd domein on-storify.com met admin.on-storify.com en *.on-storify.com. Beschikbaarheid, eigendom en DNS zijn niet bevestigd. Geen domein geregistreerd. Start lokaal met Docker PostgreSQL 17. Later een aparte Neon-testomgeving en Vercel, bij voorkeur beide in Frankfurt. Budgetdoel €50 per maand, geen bestedingsmachtiging.

Streef naar maximaal 15 minuten gegevensverlies en herstel binnen twee uur. Plan dagelijkse versleutelde exports met 30 dagen bewaartermijn plus continu herstel tot een tijdstip. Een dagelijkse export alleen haalt het doel niet. Volgens de [Neon-plannen](https://neon.com/docs/introduction/plans) biedt Launch tot 7 dagen herstelhistorie en Scale tot 30 dagen. Controleer het ingestelde venster en test het doel per webshop. De huidige handmatige back-ups staan op dezelfde machine als de sleutels. Er is nog geen automatische of externe back-up ingesteld.

Stop de uitrol direct bij verkeerde klantgegevens, ontbrekende orders, uitval van checkout of foutieve betaalverwerking. Blokkeer getroffen schrijfacties, bewaar nieuwe transacties, schakel terug naar een compatibele deployment en controleer orders, voorraad en betalingen voor heropening.

### Schema en migraties

- [x] Prisma CLI 7.10.1 tijdelijk buiten de repository uitgevoerd met Node 26.15.1. Introspectie werkt hier, maar Node 24 blijft de beoogde ondersteunde runtime. Een aparte installatie van Node 24 lukte niet via het gekozen npm-pakket. Verifieer die runtime bij de inrichting.
- [x] Alleen het schema uit de lokale herstelcontainer overgezet naar een tijdelijke PostgreSQL 17-instance op localhost. Prisma db pull --print vergeleken met een tweede lege database uit db/schema.sql en alle lokale migraties. De 25 applicatiemodellen komen overeen afgezien van de veldvolgorde van company.public_url en products.sku. De herstelde database heeft als 26e model schema_migrations, aangemaakt door het bestaande migratiescript.
- [x] De vier geregistreerde SHA-256-checksums van 0005 t/m 0008 komen overeen met de lokale SQL-bestanden. Geen oudere registraties aangetroffen. De SQL-dump bevestigt de eerder genoemde bijzondere indexen en de partiële orders_confirmation_due-index. Controleer deze apart bij de Prisma-baseline. Vergelijking van modellen bewijst geen volledige SQL-equivalentie.
- [x] Geen kortingen in de kopie, nul geretourneerde en nul teruggeboekte artikelen. Lokale herstelcontainer na controle gestopt.

### Bestandsherstel

- [x] Alle 395 door Git gevolgde bestanden van f9b91ff plus twee uitsluitend gelezen configuratiebestanden uit de bronmap veiliggesteld. Archief /Volumes/Dev/Private/on-storify-backups/files-f9b91ff.tar.gz.enc en sleutel ~/.on-storify-keys/files-f9b91ff.key, hetzelfde AES-256-GCM-formaat als de database. Na ontsleuteling in geheugen alle 397 paden en bestandsinhouden byte voor byte vergeleken. Geen configuratie geactiveerd.
- Herstel alleen in een lege afgeschermde map. Controleer eerst de authenticatietag, pak daarna de gzip-tar uit. Houd quarantine/.env en quarantine/test.env buiten de actieve configuratie. Geen Git-historie, buildcache, node_modules of externe providerinstellingen in dit archief.

### Route- en flowreferentie

De herstelde company.public_url levert geen bruikbare host op. Paden uit de App Router, geen geverifieerde live domeinen.

| Flow | Paden en gewenste controle |
|---|---|
| Catalogus | / → /collections/[slug] → /shop/[slug] → /cart. Controleer varianten, voorraad, prijs en kortingscode. |
| Content en SEO | /[slug], /robots.txt, /sitemap.xml en /llms.txt. Controleer links, canonical en publieke pagina's. |
| Account | /register → /verify-email → /login → /account met /profile, /addresses, /wishlist en /orders onder /account. Wachtwoord via /forgot-password → /reset-password. |
| Bestellen | /cart → /checkout als gast en klant. Verzendtarief, voorraad en betaling controleren. /checkout/confirmation, /checkout/cancelled, /checkout/pay/[token] en /api/mollie/webhook afdekken. |
| Beheer | /admin, /admin/setup, /admin/overview, /admin/orders/[id] en /admin/orders/[id]/invoice. Controleer rollen, retouren en voorraadherstel. |

Vitest met lege omgevingsconfiguratie gaf 38 geslaagde tests in 6 bestanden. Onder meer schema-installatie, e-mailconfiguratie, checkout, betaalherhaling, voorraad, korting en gedeeltelijke retouren zijn afgedekt. Geen live mail, betalingen of end-to-end browsertest uitgevoerd.

## Openstaande controles

1. Werkelijke hosting, DNS-beheerder, productiehost en eigendom van het beoogde domein bevestigen. De naam is voorlopig.
2. Werkelijke Neon- en Vercel-abonnementen, database- en rollimieten, compute, kosten en ingestelde hersteltermijn bevestigen. Het streefbedrag is nog geen gevalideerde kostenraming.
3. Geldigheid en eerder gebruik van de voorbeeldsleutels controleren met de productiebeheerder. Geen wijziging aan Nangarwear of productiegeheimen binnen deze opdracht.
