# Fase 11 — Lokale acceptatie en herstel

31 december 2026 · on-storify · Docker PostgreSQL 17 · testgegevens zonder klantdata

## Herhalen

Start Docker, installeer bij een nieuwe checkout de afhankelijkheden met `npm ci` en voer vanuit de projectmap uit.

```sh
npm run test:local
npm run typecheck
npm run lint
```

De suite werkt de lokale demo’s bij en bouwt beide apps. Ze start tijdelijke servers, maakt wegwerpwinkels aan en verwijdert de tijdelijke databases, rollen, lokale testmails en proefarchieven na afloop. De lokale apps en workers hoeven voor deze proef niet te draaien. Draai de suite één keer tegelijk. Gebruik na de eerste installatie `npm run test:isolation` voor de winkel- en herstelproef en `npm run test:exposure` voor controle van de gebouwde browserbestanden.

Beide builds, de lokale testsuite, typecheck en lint zijn geslaagd. De controles omvatten 47 algemene tests en 7 afzonderlijk uitgevoerde databasetests. De bundelcontrole onderzocht 13 platformbestanden en 74 storefrontbestanden.

## Gemeten met twee winkels

| Controle | Resultaat |
| --- | --- |
| Winkelinstellingen na opwarming | 72 verzoeken in zes groepen van twaalf, 0 fouten, p95 14 ms |
| PostgreSQL-verbindingen | Maximaal vier waargenomen appverbindingen per winkel na een groep |
| Verkeerde beheersessie | 80 geweigerde verzoeken per winkel, 160 keer HTTP 401 |
| Herstel van één winkel | 222 ms inclusief ontsleuteling, tijdelijke database, vergelijking en opruiming, exclusief maken van de export |
| Vergelijking | Alle publieke tabellen, aantallen, ordertotaal, beeldbytes en testconfiguratie gelijk. De tweede database bleef gelijk |
| Beschadigd archief | Geweigerd vóór herstel |

De API-proef leest de methodes van de beheer- en accountroutes en stuurt een sessie van de andere winkel mee. Gastcheckout en verzendoffertes zijn openbare routes en hebben aparte tests. Naast de toegangscontrole gebruiken de tests geldige aanvragen met dezelfde e-mail, productslug, kortingscode en hetzelfde ordernummer. Afbeeldingen met dezelfde ID hebben verschillende inhoud. Een nieuw geüpload bestand van A geeft in B een 404.

De suite test registratie, winkelwagen, gastbestelling bij levering, voorraad, winkelbeheer, factuur, export, activatie, sessies, uitnodigingen en domeinwissels. Mollie en SMTP gebruiken lokale simulaties. De controle van herstel vergelijkt opgeslagen integratiegegevens met fictieve waarden. Ze maakt geen externe verbinding. Een ontbrekende productafbeelding veroorzaakte een databasefout bij checkout. De order bewaart nu een lege afbeeldingswaarde en de API schermt interne foutdetails af.

De test controleert de serverlogs op bekende testwaarden en de browserbestanden van beide apps op lokale geheimen, verbindingsstrings en een testadres. De previewcontrole weigert onder andere platformmail, domeingeheimen en directe databaseverbindingen. Dit is een gerichte controle op bekende waarden. Een externe preview blijft afzonderlijk te testen.

## Dagelijkse archieven

Start `npm run dev:jobs` naast `npm run dev` volgens [fase 10](FASE-10.md). De worker maakt per dag een aparte export van platform_dev en elke actieve lokale winkeldatabase in inrichting of gebruik. Controleer de resultaten in [Achtergrondtaken](http://admin.localhost:3001/taken). Bij stilstand worden geen archieven gemaakt.

De winkelbestanden staan in uploaded_images en zitten in dezelfde consistente database-export. De platformexport bevat de registraties. Configuratiebestanden, externe objectopslag, lokale testpost en sleutels vallen buiten deze database-exports. Bewaar configuratie en sleutels apart voor herstel op een andere machine.

- De lokale map is `~/.on-storify-local/exports/`. De sleutel staat in `~/.on-storify-local/keys/backup.key`. Alleen het lokale gebruikersaccount heeft toegang via mappen met modus 0700 en bestanden met modus 0600.
- De worker leest elk nieuw archief terug, controleert de authenticatie en voert een herstelproef uit. Bij een volgende gevalideerde export verwijdert hij archieven van dezelfde database ouder dan 30 dagen. Controleer archieven van uitgefaseerde winkels apart.
- Herstel gebruikt een willekeurige tijdelijke database met ingetrokken publieke toegang. De controle draait in een alleen-lezen transactie. Daarna wordt uitsluitend die tijdelijke database verwijderd. Er is geen automatische overschrijving of omzetting van verkeer.
- Controleer bij een incident eerst de juiste winkel, het herstelmoment en de sleutels. Herstel geïsoleerd, vergelijk orders, betalingen, gebruikers, voorraad, bestanden en integraties met de laatste betrouwbare tellingen. Houd uitgaande mail en callbacks uit tot de gegevens zijn afgestemd. Houd de oorspronkelijke database beschikbaar voor terugval.

## Open voor productie

De kleine testdatabase bleef ruim binnen twee uur. De meting omvat geen incidentdetectie, menselijke controle of verkeersomzetting. De lokale export gebruikt geheugen met een limiet van 256 MiB voor de gecomprimeerde dump. Test grotere databases apart. Archieven en sleutel staan op dezelfde machine. Dagelijkse exports alleen halen het doel van maximaal 15 minuten gegevensverlies niet.

Een representatieve actuele kopie van Nangarwear, externe opslag met gescheiden sleutelbeheer, herstel tot een tijdstip en de volledige productiehersteltijd zijn nog niet gevalideerd. Voor Neon moet een tijdelijke herstelbranch worden gebruikt waaruit alleen de betreffende winkel wordt overgenomen. Live mailbezorging, Mollie, Vercel, DNS en certificaten zijn buiten deze proef gehouden.
