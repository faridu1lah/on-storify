# Fase 5 — Superadmin en tenantbeheer

## Lokaal starten

Start Docker en open een privéterminal in de hoofdmap van on-storify. Gebruik bij een nieuwe checkout eerst `npm ci`.

```sh
npm run db:local:setup
npm run admin:local
npm run dev
```

Voer de tweede opdracht één keer uit. Scan de QR-code met je authenticator en bewaar het getoonde wachtwoord in je wachtwoordmanager. De standaardgebruiker is `admin@example.test`. Een eigen testadres kan met `npm run admin:local -- beheer@example.test`. De opdracht weigert bestaande accounts te overschrijven en werkt alleen met de lokale Docker-database platform_dev. Deel de terminaluitvoer niet.

Open [platformbeheer](http://admin.localhost:3001/login). Gebruik bij elke aanmelding een nieuwe authenticatorcode. Na zes pogingen per e-mailadres in tien minuten wordt de toegang tijdelijk beperkt. Een succesvolle login wist de teller. Alleen Superadmin heeft toegang. Sessies verlopen na acht uur. Onder Instellingen kun je alle eigen sessies intrekken.

## Zelf controleren

1. Open Webshops en zoek Testshop demo. Open Shopadmin en controleer dat de winkel een eigen login vraagt. Blokkeer deze demo en bezoek [de winkel](http://testshop.localhost:3000). Controleer na heractivering opnieuw.
2. Vraag een nieuwe testwinkel aan met een unieke slug. De domeinen, installatiekeuzes en taak worden samen geregistreerd. Zonder de [installatieworker uit fase 6](FASE-6.md) blijft de taak wachten. Start die worker alleen als je ook een database wilt aanmaken. Functies, taal, valuta en eigenaar zijn vooralsnog platforminstellingen.
3. Wijzig de registratie en controleer Activiteiten. Archiveer alleen de zelf aangemaakte aanvraag met slug en vinkje. Archiveren is onomkeerbaar in de interface. De taak wordt geannuleerd, open uitnodigingen worden ingetrokken en de gegevens blijven bewaard. Houd een winkel met lopende betalingen geblokkeerd tot de afhandeling klaar is. Archiveren stopt ook de callbacks.

## Tests

Stop de ontwikkelserver voor de builds. Draai `npm run test:admin` na de lokale database-setup of `npm run test:local` voor de complete reeks. De [platformtest](../scripts/test-admin.mjs) start Next.js op loopback met een tijdelijke database, eigen sleutels en een tijdelijk account. Hij controleert onder meer toegangsrechten, hergebruik van codes, dubbele aanvragen, zoeken, paginering, navigatie, statuswijzigingen en auditregels. De [isolatietest](../scripts/test-isolation.mjs) controleert de blokkade van checkout en bereikbaarheid van de betaalcallback. De tijdelijke databases worden na afloop opgeruimd.

## Gecontroleerd verwijderen na archivering

Dit is een procedure voor later. De platformapp heeft geen knop of databaserecht om een tenant definitief te wissen.

1. Registreer een verzoek met dossiernummer, tenant-ID, aanvrager, bevoegdheid en reden. Controleer de archiefstatus en inventariseer alle gekoppelde bronnen op tenant-ID. Stop bij onduidelijk eigenaarschap of gedeelde bronnen.
2. Laat de verantwoordelijke bewaarplichten en eventuele geschillen vastleggen. Controleer bestellingen, betalingen, retouren, uitbetalingen, callbacks, migraties en andere taken. Blokkeer verwijdering bij een open proces of ontbrekende beoordeling.
3. Exporteer de overeengekomen gegevens versleuteld. Verifieer de export met een herstelproef en registreer ontvangst, toegang en vervaldatum. Isoleer gegevens die langer bewaard moeten worden.
4. Laat twee bevoegde personen onafhankelijk de tenant-ID, bronnenlijst en het verwijdermoment bevestigen. Controleer vlak voor uitvoering opnieuw dat er geen open processen zijn.
5. Ontkoppel alle domeinen en controleer de routering. Trek sessies, uitnodigingen, API-sleutels en databaserollen in. Verwijder uitsluitend de bevestigde tenantdatabase, bestanden, afgeleide media en caches. Registreer wanneer resterende back-ups verlopen en voorkom herstel van gewiste gegevens.
6. Verifieer elke stap en leg in het platformauditlog dossiernummer, uitvoerder, tijdstip, actie, bron-ID en resultaat vast zonder sleutels of klantinhoud. Stop bij een fout, registreer de restpunten en laat de tweede beheerder het eindresultaat controleren. Sluit het dossier pas na bevestigde afhandeling van alle restpunten.
