# Fase 6 — Automatische winkelinstallatie

## Lokaal gebruiken

Start Docker. Voer vanuit de hoofdmap van on-storify bij een nieuwe checkout eerst `npm ci` uit. Volg voor het eerste beheerdersaccount [fase 5](FASE-5.md).

```sh
npm run db:seed
npm run dev
```

Wacht totdat de storefront op poort 3000 en de platformapp op 3001 klaar zijn. Start in een tweede terminal de lokale verwerking van alle openstaande en onderbroken aanvragen.

```sh
npm run dev:install
```

1. Vraag in [Superadmin](http://admin.localhost:3001/webshops/nieuw) een testwinkel aan, bijvoorbeeld met subdomein `atelier`. Gebruik een unieke slug. Laat voorbeeldproducten uit voor een lege catalogus.
2. Vernieuw [Achtergrondtaken](http://admin.localhost:3001/taken) of de webshopdetails om voortgang, pogingen, tijdstippen en eventuele fouten te zien. De worker controleert standaard na vijf seconden en bij een lege wachtrij na maximaal veertig seconden. Zie [Railway en monitoring](OPZET.md#5-worker-voor-automatische-installaties).
3. Bij status **Inrichting** opent [de winkellogin](http://atelier.localhost:3000/login). De storefront en checkout geven tijdens de inrichting opzettelijk HTTP 503. Er is nog geen winkelbeheerder. Het eigen klantdomein kan nu apart worden geverifieerd via [fase 7](FASE-7.md). Na installatie verwerkt de worker de [uitnodigingskeuze](FASE-8.md).
4. Stop de verwerking met Ctrl+C. Een handmatig aangevraagde winkel en de bijbehorende database blijven bestaan. Archiveer alleen testaanvragen. Archiveren wist geen database.

Voor één specifieke aanvraag kun je in plaats van de wachtrij de tenant-ID uit de webshopdetails gebruiken. Vervang TENANT_UUID door die UUID.

```sh
npm run db:tenant:create -- TENANT_UUID
npm run db:tenant:create -- TENANT_UUID --retry
```

De tweede opdracht is bedoeld voor een mislukte installatie na herstel van de oorzaak. Een al geslaagde installatie blijft ongewijzigd. De opdrachten zonder `--neon` controleren de lokale Docker-poort, de container en de platformverbinding. Ze gebruiken geen Neon-sleutels.

## Werking en herstel

De [worker](../scripts/install/worker.mjs) neemt een PostgreSQL-sessieslot per tenant. De installatieopdracht en de stappen staan in de platformdatabase. Bij een processtop vervalt het slot. Herstart de worker om de eerste onvoltooide stap opnieuw uit te voeren.

- De aanvraag wordt opnieuw gevalideerd. Tijdens de installatie zijn wijzigingen geblokkeerd.
- De database heet `shop_` gevolgd door de UUID zonder streepjes. De winkelrol krijgt de toevoeging `_app`. Het platform reserveert de namen en bewaart de versleutelde applicatieverbinding. De beheerverbinding blijft in de worker. Bewaar de sleutel tijdens installatie en herstel.
- De [migratieservice](../scripts/install/migrate.mjs) controleert database en gebruiker en geeft alleen de gekozen directe verbinding aan Prisma Migrate. Nieuwe winkels gebruiken uitsluitend de Prisma-migraties. De lege legacytabel uit de baseline wordt niet gebruikt.
- De applicatierol heeft geen schemabeheer of toegang tot de migratiehistorie. De [seed](../scripts/install/seed.mjs) gebruikt één transactie voor de bedrijfsgegevens, taal, valuta, menu's, pagina's en eventueel twee voorbeeldproducten. De bedrijfs-ID is gelijk aan de tenant-ID en voorkomt dubbel vullen.
- De [gezondheidscontrole](../scripts/install/health.mjs) controleert de identiteit via de beperkte rol en daarna de primaire route, HTTP-status en hostname op de loginpagina. De status wordt voor deze controle op setup gezet. Bij blijvende uitval wordt de route uitgeschakeld.
- Ongeldige aanvragen stoppen direct. Andere stapfouten krijgen maximaal drie pogingen per uitvoering. Bij een blijvende fout tonen Achtergrondtaken en Databases de mislukte stap en gereserveerde namen. Controleer vóór opruiming of de database en rol werkelijk bestaan, bij de tenant horen en ongebruikt zijn. Volg [de verwijderprocedure](FASE-5.md). Er is geen automatische verwijdering.

## Lokale controles

Stop de ontwikkelservers voor de productiebuilds. Gebruik `npm run test:install` na de lokale database-setup of `npm run test:local` voor de volledige reeks. De [installatietest](../scripts/test-install.mjs) draait binnen de isolatietest met tijdelijke databases, rollen, sleutels en een storefront op loopback. De test controleert ook een foutieve doelverbinding, parallel starten, een timeout na databaseaanmaak, herstel na het vullen, een afgebroken bereikbaarheidscontrole en de isolatie tussen databases. De test ruimt eigen resources op. De [superadmintest](../scripts/test-admin.mjs) controleert de weergave van een stapfout.

## Externe controle

1 januari 2027 · Codex · [Opzet](OPZET.md). Gecontroleerd via alleen-lezen queries, Railway-logs en bevestiging door de gebruiker. De app en worker gebruiken afzonderlijke Neon-projecten voor platform en winkels.

| Controle | Eerste winkel via CLI | Tweede winkel via Railway |
| --- | --- | --- |
| Installatie | Geslaagd na herstel van rechten | Geslaagd na automatische herpoging |
| Geslaagde stappen | 7 | 8 inclusief uitnodiging |
| Prisma | 4 migraties, versie 0011 | 4 migraties, versie 0011 |
| Verwachte database, rol en eigenaar | Ja | Ja |
| Andere niet-systeemdatabases met CONNECT | 0 | 0 |
| Verzonden en gebruikte uitnodigingen | 1 verzonden, 1 gebruikt | 1 verzonden, 1 gebruikt |
| Beheerders en status | 1, actief | 1, actief |

De Railway-logs tonen `deferred`, daarna `succeeded` en `invite_processed`. Een volledige procesonderbreking tijdens een externe installatie is nog niet beproefd. De registratie van de service bewijst op zichzelf niet dat de IaC-configuratie is toegepast.

## Neon-test herhalen

De [provider](../scripts/install/provider.mjs) gebruikt de Neon API voor [branch-endpoints](https://neon.com/docs/reference/api/branches/list-project-branch-endpoints) en [databaseaanmaak](https://neon.com/docs/reference/api/branches/create-project-branch-database). De lokale simulatie en twee externe installaties zijn geslaagd. Gebruik voor de live proef een leeg testproject, een afzonderlijke testplatformdatabase en een testdomein met een bereikbare wildcard-storefront. Gebruik geen bestaande winkel of productiesleutels.

Geef alleen aan het afgeschermde workerproces de volgende instellingen mee.

| Instelling | Waarde |
| --- | --- |
| NEON_PROJECT_ID, NEON_BRANCH_ID, NEON_API_KEY | Testproject, testbranch en bijbehorende API-sleutel |
| CONFIRM_NEON_TARGET | Exact de project-ID en branch-ID gescheiden door een slash |
| NEON_ADMIN_DIRECT_URL | Directe beheerverbinding naar het schrijfendpoint van de testbranch met sslmode=verify-full |
| PLATFORM_DIRECT_URL | Directe verbinding met de aparte testplatformdatabase met sslmode=verify-full en rechten op de installatie- en audittabellen |
| PLATFORM_DOMAIN | Basisdomein van het testplatform |
| TENANT_CREDENTIALS_KEY | Dezelfde v1-sleutel als in de teststorefront, 64 hextekens |

Controleer eerst de [Neon-rolrechten](https://neon.com/docs/reference/compatibility). De controle weigert toegang van de applicatierol tot andere niet-systeemdatabases. Controleer ook de standaarddatabase neondb en de CONNECT-rechten van PUBLIC binnen het lege testproject.

Registreer één aanvraag in de test-superadmin. Laat Railway de aanvraag oppakken of gebruik bij een uitgeschakelde worker de handmatige opdracht uit [de handleiding](OPZET.md). Controleer database-eigenaar, beperkte rol, migraties, winkelidentiteit en bereikbaarheid. Herhaal met dezelfde ID en controleer dat precies één database en rol bestaan. Test daarna herstel met een onderbroken tweede aanvraag. Leg het resultaat vast voordat de live controle wordt afgevinkt.
