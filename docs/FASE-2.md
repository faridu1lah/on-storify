# Fase 2 — Platformdatabase en lokale tests

30 december 2026 · Codex · [Implementatieplan](SHOPPILOT-MULTI-TENANT-PLAN.md)

## Zelf testen

Gebruik Node, npm en een lokale Docker-engine met Compose. Voer vanuit de hoofdmap van on-storify uit zonder productievariabelen in je shell.

```sh
npm ci
npm run test:local
npm run dev
```

De eerste installatie heeft de npm-pakketten en PostgreSQL 17-image nodig. De tests gebruiken geen Neon, Vercel, betaalprovider of mailserver. Het volledige testcommando start de lokale omgeving, past ontbrekende migraties toe, registreert de testwinkels en draait de bestaande tests, de platformtests en de baselineproef. Bestaande testdatabases worden niet gewist.

| Opdracht | Doel |
|---|---|
| npm run db:local:setup | Alle drie de lokale databases, rollen, migraties en testshops inrichten. |
| npm run db:platform:setup | Alleen platform_dev en de platformrechten inrichten. Geen winkels registreren. |
| npm run test:platform | Na setup beide winkels, versleutelde verbindingen, rechten, domeinen en statusovergangen controleren. Testwijzigingen worden teruggedraaid. |
| npm run test:baseline | Na setup twee tijdelijke lokale databases maken, schema’s vergelijken en alleen deze tijdelijke databases opruimen. |
| npm run db:down | De lokale service stoppen met behoud van het volume. |
| npm run db:up | De service weer starten. |

Sinds [fase 3](FASE-3.md) tonen http://nangarwear.localhost:3000 en http://testshop.localhost:3000 ieder hun eigen lokale database.

## Wat wordt gecontroleerd?

- platform_dev bevat 12 tabellen en de alleen-lezen view storefront_routes. De storefrontrol krijgt alleen SELECT op de view. De beheerrol beheert platformgegevens zonder DDL- of migratierechten. Alleen de aparte migratierol voert de platformmigratie uit. De lokale beheerscripts zijn gebonden aan de lokale Compose-poort. De testomgeving gebruikt geen aangeleverde DATABASE_URL als migratiedoel.
- De domeintrigger verwijdert spaties en een afsluitende punt en maakt de host lowercase. De database accepteert alleen geldige ASCII-labels. Internationale namen vereisen later omzetting naar Punycode. Een host is wereldwijd uniek. Een winkel kan meerdere aliassen en historische databaseconfiguraties hebben, met maximaal één primair domein en één actieve database.
- De normale statusvolgorde is pending → provisioning → setup → active. Na een fout kan de installatie via provisioning hervatten. Een geschorste shop kan weer actief worden. Archiveren is een eindstatus.
- De lokale testwinkels Nangarwear demo en Testshop demo gebruiken tenant_a_dev en tenant_b_dev met verschillende rollen. De voorbeeldproducten, e-mails en ordernummers overlappen. Verbindingsgegevens worden versleuteld met AES-256-GCM, een willekeurige IV en de tenant-ID als aanvullende geauthenticeerde gegevens. De lokale sleutel hoort uitsluitend in de genegeerde appconfiguraties.
- De bestaande SQL-bestanden en migraties 0005–0008 blijven leidend voor de huidige testwinkels. De Prisma-baseline bevat de SQL tot en met 0008 inclusief de oude migratietabel. De proef vergelijkt een lege installatie met een herstel van alleen het schema van de lokale testwinkel. Pas na gelijkheid wordt 0000_baseline via resolve gemarkeerd op de tijdelijke kopie, gevolgd door een tweede deploy. De echte winkels en de fase 0-herstelcontainer worden niet gemarkeerd of gewijzigd.
- De vergelijking met de bewaarde schema-export van fase 0 liet alleen kolomvolgordeverschillen zien bij company.public_url en products.sku. Controleer bij een latere overstap iedere daadwerkelijke doeldatabase opnieuw. Prisma-introspectie kan de gedeeltelijk unieke relaties ten onrechte als enkelvoudig weergeven. Behoud de twee lijstrelaties en de SQL-constraints.

## Resultaat

Herhaalde setup en platformmigratie geslaagd. Alle 38 bestaande tests, de lokale rechten- en levenscyclustests, de baselineproef, beide builds, typecheck en lint geslaagd. Geen Vercel-projecten gewijzigd.
