# Fase 4 — Tenantselectie, authenticatie en caches

30 december 2026 · Codex · [Implementatieplan](SHOPPILOT-MULTI-TENANT-PLAN.md)

## Lokaal testen

Start Docker en voer in de hoofdmap van on-storify uit. Gebruik een shell zonder productievariabelen. Stop een draaiende lokale storefront vóór de buildtest.

```sh
npm ci
npm run test:local
npm run dev
```

De volledige reeks omvat setup, unit- en databasetests, een storefrontbuild en de HTTP-isolatietest. Na de eerste installatie volstaan `npm run db:up` en `npm run test:isolation` om alleen de storefrontbuild en HTTP-test te herhalen. De HTTP-test start zelf een server op een vrije loopbackpoort. Hij maakt drie tijdelijke databases met willekeurige namen in de lokale Docker-server, gebruikt fictieve gegevens en ruimt de databases weer op. Hij wijzigt de twee vaste demoaccounts niet. De eerste installatie vereist toegang tot npm en het Docker-image.

| Adres na npm run dev | Verwacht |
|---|---|
| http://nangarwear.localhost:3000 | Nangarwear demo |
| http://testshop.localhost:3000 | Testshop demo |
| http://unknown.localhost:3000 | 404 |
| http://admin.localhost:3001 | Afzonderlijke platformapp |

De twee vaste demowinkels kunnen nog dezelfde voorbeeldproducten tonen. De HTTP-test maakt bewust verschillende prijzen en verzendtarieven voor dezelfde URL. Bij problemen met lokale DNS kun je de voorbeelden voor curl uit [fase 3](FASE-3.md) gebruiken.

## Toegangsregels

- Proxy en server halen de winkel op via de geregistreerde, actieve hostname. De proxy verwijdert aangeleverde interne tenant- en forwardingheaders. De server bepaalt de primaire URL via de platformregistratie. Onbekende en gearchiveerde shops krijgen 404. Bij een platformstoring is er geen standaardwinkel.
- Tijdens setup zijn de login en de afgeschermde beheeromgeving bereikbaar. Een gepauzeerde winkel geeft 503, met uitzondering van POST naar de bestaande Mollie-webhook. De test stuurt een fictieve, onbekende betalingsreferentie. Er vindt geen betaling plaats.
- Schrijvende verzoeken vereisen de eigen origin, behalve de webhook. De sessie bevat winkel, gebruiker, rol, versie, verloop en een unieke sessie-ID. De databasecontrole leest de actuele rechten. Uitloggen verwijdert de betreffende sessie. Een gewijzigde sessieversie trekt alle sessies van de gebruiker in.
- De lokale platform- en shopsleutels blijven gescheiden. De storefront gebruikt STOREFRONT_JWT_SECRET of de bestaande lokale JWT_SECRET. De platformapp gebruikt PLATFORM_JWT_SECRET. Verificatie, wachtwoordherstel, betaalherhaling en versleutelde integratiegegevens zijn winkelgebonden. Een shop zonder eigen configuratie neemt in platformmodus geen gedeelde SMTP- of Mollie-instellingen over.
- HTML en metadata worden dynamisch opgehaald. Memoisatie blijft binnen de render. Cache-identificatie en verversing zijn per tenant. Publieke winkeldata en uploads gebruiken geen gedeelde CDN-cache. De gedeelde Next-beeldoptimalisatie is uitgeschakeld. Statische bestanden uit de applicatie zelf blijven gedeeld. Winkelmand, verlanglijst, kortingscodes, checkout en meldingen gebruiken winkelspecifieke opslagsleutels.

## Resultaten

39 unit- en servicetests en 7 Docker-tests geslaagd. Platformtests, baseline, beide applicatiebuilds, typecheck en lint geslaagd. De HTTP-test controleert de statuspagina’s, toegang tot de betaalcallback, wisselende hosts, vervalste headers, gastverzending, prijs- en huisstijlwijzigingen, cacheheaders, dezelfde upload-ID, metadata en sitemap. De twee gebruikers hebben bewust hetzelfde e-mailadres en hetzelfde gebruikers-ID. Login, rolcontrole, origin, ingetrokken en verlopen sessies, eenmalige verificatie en wachtwoordherstel zijn getest.

De HTTP-test controleert serverantwoorden. Browseropslag is in de code gecontroleerd. De echte Vercel-CDN, browserinteracties, betalingen en uitgaande e-mail zijn niet getest.

## Overgang van oudere gegevens

De nieuwe sessietabel komt uit migratie 0009. Eerdere sessies, oude tokenlinks en ongeprefixte browseropslag worden niet overgenomen. Bestaande versleutelde 2FA- en integratiegeheimen met enc:v1 moeten vóór productieovergang op een afgeschermde kopie naar het tenantgebonden enc:v2-formaat worden omgezet of opnieuw worden ingesteld. Bewaar de oude sleutel tot herstel en werking zijn bewezen. De lokale demo-installatie converteert geen productiegegevens.
