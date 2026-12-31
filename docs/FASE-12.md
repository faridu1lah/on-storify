# Fase 12 — Lokale voorbereiding van de overstap

31 december 2026 · Geen toestemming voor publicatie. Geen live wijzigingen.

## Historische proef

De overstapproef is gearchiveerd. Nieuwe winkels starten leeg via Prisma. De [oude test](archief/cutover.test.mjs.txt) en [hulpfuncties](archief/offline-copy.mjs.txt) zijn uitsluitend naslag. Onderstaande resultaten horen bij de toenmalige proef.

Deze expliciete proef gebruikt de twee versleutelde [fase 0-archieven](FASE-0.md) en de bijbehorende sleutels. De gewone tests slaan de proef over. Het lokale image postgres:17-alpine moet aanwezig zijn. Er worden geen images opgehaald. Er is geen draaiende storefront, worker of externe database nodig.

De proef verifieert de archieven en leest de benodigde oude instellingen in geheugen. PostgreSQL draait tijdelijk zonder netwerk, gepubliceerde poorten, gekoppelde hostmappen of Docker-logging. De gegevens staan in tmpfs. De proef stopt de eigen container na afloop. Bij een harde processtop controleer je op een achtergebleven container met prefix storify-dry-. De bewaarde herstelcontainer uit fase 0 blijft uit.

## Resultaten van de proef

| Controle | Resultaat |
| --- | --- |
| Herstel | De databasekopie van 30 december is opnieuw hersteld. Alleen de incompatibele pg_attver-instructie is bij het inlezen gefilterd. |
| Schema | Checksums 0005 t/m 0008 kloppen. De SQL van 0009 t/m 0011 is op de kloon toegepast. De proef maakt geen Prisma-historie aan. |
| Gegevens | Alle oorspronkelijke kolommen van 26 tabellen kwamen overeen vóór en na de proef. Inclusief accounts, wachtwoordhashes, producten, varianten, beeldbytes, instellingen, pagina’s, menu’s, kortingen, slugs en betaalreferenties. |
| Eigenaarschap | Twee geverifieerde beheerders, inrichting voltooid door een beheerder. De commerciële eigenaar is nog te bevestigen. Geen installatie, voorbeeldseed of uitnodiging gestart. |
| Betalingen | Vier orders met samen € 1.475. Twee Mollie-referenties, één betaald en één verlopen. De openstaande € 538 betreft betaling bij levering. Geen reconciliatie bij de provider uitgevoerd. |
| Inloggen | Geen actieve 2FA of bestaande 2FA-geheimen gevonden. Een fictieve klant doorliep de echte loginroute met 2FA. Een nieuwe resetlink werkte eenmaal, uitsluitend bij de juiste tenant. Daarna lukte login met het nieuwe wachtwoord. De test vervangt de rate limiter en databaseverbinding. |
| Geheimen | Geen integratierijen aanwezig. De oude configuratie bevat SMTP en Mollie. Beide passen in het shopschema. Tijdelijke enc:v1-waarden met de oude sleutel zijn omgezet naar enc:v2 met een tijdelijke winkelsleutel. Verkeerde tenant geweigerd. Oude sleutel op de terugvalkopie gecontroleerd. Beide integraties bleven uit. |
| Routering | De tijdelijke platformregistratie gebruikte de bestaande company.id, een fictieve eigenaar en proef.localhost. De actieve route is na de proef afgesloten. Geen geldig primair domein af te leiden uit company.public_url. |
| Terugval | Eén schrijfrol tegelijk. Na terugschakelen kon de vorige rol de vijfde order van € 12 en alle oorspronkelijke betaalreferenties lezen. De ongewijzigde kandidaat en de oorspronkelijke kopie zijn opnieuw vergeleken. |

De proef gebruikt losse databaseklonen voor de ongewijzigde nulmeting, de kandidaat, de loginproef en het controleren van de oude sleutel. De rolwisseling simuleert toegang tot dezelfde actuele database. De oude deployment is niet gestart. De controle van slugs bewijst geen volledige overeenkomst van publieke URL’s. De lokale HTTP- en callbacktests staan in [fase 11](FASE-11.md).

## Draaiboek voor een later, afzonderlijk besluit

1. **Actualiseer de nulmeting.** Leg de actieve deploymentversie, hosts, redirects, callback-URL’s, beheerder, geplande taken en namen van configuratiesleutels vast. Bewaar waarden uitsluitend in beveiligde opslag. Maak een actuele back-up, test herstel en herhaal de vergelijking. De proef is bewust gebonden aan de historische aantallen. Onderzoek verschillen voordat je een nieuw referentiepunt vastlegt.
2. **Kies de database.** Bij voorkeur blijft de bestaande database de enige schrijfbron. Controleer eerst de providerregistratie, de beperkte applicatierol en de overeenkomst van company.id en tenant-ID. De huidige installatieworker gaat uit van een nieuwe database met een afgeleide naam. Gebruik hem niet om een bestaande shop te registreren. Controleer de importkoppeling en de afwijkende databasenaam afzonderlijk. Bevestig de baseline vóór registratie in Prisma en pas alleen ontbrekende, beoordeelde migraties toe.
3. **Alternatief bij een noodzakelijke kopie.** Pauzeer checkout, beheerwijzigingen, mailwerkers en overige schrijvers. Houd callbacks veilig beschikbaar voor herverwerking. Wacht tot transacties klaar zijn. Maak onder de schrijfpauze één definitieve consistente export en herstel in een lege afgeschermde database. Vergelijk ook nieuwe orders, betaalstatussen, voorraad, afbeeldingen en uitgaande berichten. Schakel nooit beide databases tegelijk open voor schrijven.
4. **Controleer toegang en communicatie.** Bevestig welke bestaande beheerder eigenaar wordt. Gebruik geen nieuwe uitnodiging voor die persoon. Plan nieuwe sessies en vervang verlopen verificatie-, herstel- en betaalverzoeken waar nodig. Test de echte configuratie en beide callbackroutes eerst in een geschikte testomgeving. Onbekende of onleesbare geheimen blokkeren de overstap.
5. **Besluit en nazorg.** Leg tijdstip, verantwoordelijke, observatievenster en terugvalcriteria vast. Controleer de eerdere doelen van maximaal 15 minuten gegevensverlies en twee uur herstel. Houd externe mail, Neon en Vercel open tot afzonderlijke verificatie. Monitor per winkel fouten, verbindingen, latency, uitgaande mail, betaalstatussen en dubbele taken.
6. **Terugval bij een afwijking.** Stop nieuwe schrijfacties en isoleer de getroffen winkel. Bewaar alle ontvangen orders en betaalgebeurtenissen. Schakel alleen terug naar een versie die de actuele gegevens kan lezen. Controleer vóór heropening de compatibiliteit met enc:v2 of herstel de vereiste oude configuratie gericht. Een oude momentopname terugplaatsen zou latere bestellingen kunnen verliezen. Verifieer de domeinen, toegangsrechten, ordertotalen, voorraad en de nog te verwerken callbacks. Hervat precies één set achtergrondtaken.

## Conceptbericht voor de klant

> Na het onderhoud kan het nodig zijn om opnieuw in te loggen. Je bestaande wachtwoord blijft geldig. Werkt een eerdere herstel- of verificatielink niet meer, vraag dan een nieuwe link aan.

Dit bericht is niet verzonden.
