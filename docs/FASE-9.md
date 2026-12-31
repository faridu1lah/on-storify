# Fase 9 — Betalingen, e-mail en bestanden

## Lokaal testen

Start Docker en voer vanuit de hoofdmap van on-storify uit met Node en de afhankelijkheden uit [fase 1](FASE-1.md).

```sh
npm run test:local
npm run typecheck
npm run lint
```

De suite werkt de twee lokale demo’s bij naar schema 0010 en gebruikt tijdelijke winkels voor de isolatietests. Voor alleen de simulatie met twee winkels volstaat `npm run test -w apps/storefront -- tests/shop-delivery.test.ts`. De Mollie-SDK krijgt lokale HTTP-antwoorden. De test vangt SMTP en DNS af. Er is geen externe sleutel nodig.

Voor een handmatige proef gebruik je `npm run db:local:setup` en `npm run dev`. Volg [fase 8](FASE-8.md) voor een nieuwe winkel. Kies betaling bij levering, laat SMTP uit, plaats een bestelling en bekijk de factuur in het winkelbeheer. Open als beheerder op dezelfde host en poort 3000 ook `/api/admin/orders/export`. Controleer in een andere winkel dat die bestelling ontbreekt. Gebruik fictieve e-mailadressen en houd SMTP uit tijdens deze proef. Openstaande berichten kunnen bij inschakelen alsnog vertrekken.

## Betalingen

De winkel kiest de toegestane methodes bij checkout voor gasten en klanten. Betaling bij levering gebruikt geen Mollie. Elke winkel bewaart eigen versleutelde sleutels. De order onthoudt valuta en betaalmodus. Bewaar ook de oude sleutel zolang betalingen openstaan. Bij oudere orders zonder deze velden gelden de huidige winkelinstellingen. Controleer die vóór een wissel.

De vaste lokale callback is `http://hooks.localhost:3000/api/mollie/webhook?tenant=<uuid>`. De UUID selecteert alleen de winkel. De bestaande route op een nog gekoppelde winkelhost blijft beschikbaar. De route haalt de betaling opnieuw op en controleert de gegevens onder een rijvergrendeling. Een onbekende ID krijgt 200 zonder wijziging. Een mislukte controle krijgt 503. Controleer tegenstrijdige eindstatussen handmatig voordat je een geannuleerde bestelling alsnog uitlevert.

De HTTP-tests controleren bereikbaarheid bij domeinwissel en blokkering met een onbekende ID. De betaaltests simuleren daarnaast twee winkels met dezelfde order- en betaal-ID, afwijkende metadata, herhaling, voorraadherstel en een vertraagde melding.

## Mail

Platformuitnodigingen gebruiken de aparte platformconfiguratie en lokale testmail uit fase 8. Winkelberichten gebruiken de eigen SMTP-verbinding en afzender. De lokale Node-server controleert actieve winkels elke minuut. Herstart de server na wijzigingen aan instrumentation.ts. De outbox probeert maximaal vijf keer en bewaart HTML en bijlagen tijdens retries. Bestaande historische rijen worden overgeslagen. Orderbevestigingen hebben hun eigen wachtrij met maximaal tien pogingen. Na een processtop tussen SMTP-acceptatie en registratie blijft dubbele bezorging mogelijk.

## Bestanden

Publieke winkelafbeeldingen blijven in uploaded_images per database. De route gebruikt private, no-store. Facturen vereisen orders.read. De JSON-export vereist de rol admin en bevat alleen ordernummer, aanmaakdatum, status, betaalstatus, totaal en eventuele betaalvaluta.

Bij latere objectopslag bepaalt de server de tenant uit de gevalideerde sessie en host. Gebruik tenants/{id}/products/, tenants/{id}/branding/ en tenants/{id}/pages/ met willekeurige objectnamen. Controleer bij schrijven en verwijderen de bijbehorende beheerrechten. Maak alleen gepubliceerde assets publiek. Neem tenant-ID, objectversie, formaat, breedte en kwaliteit op in de cachekey. Houd tenants/{id}/invoices/ en tenants/{id}/exports/ privé. Controleer per download tenant, object en rechten voordat je een kort geldige ondertekende URL afgeeft.

Externe mailbezorging, echte Mollie-transacties, Neon en Vercel vallen buiten de lokale proef.
