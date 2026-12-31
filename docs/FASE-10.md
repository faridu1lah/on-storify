# Fase 10 — Migraties en achtergrondtaken

## Lokaal starten

Start Docker en voer in de hoofdmap van on-storify uit.

```sh
npm run db:seed
npm run dev
```

Start in een tweede terminal `npm run dev:jobs`. Dit start de installatieworker en de controle op openstaande taken. Stop losse instanties van dev:install en dev:domains om overbodige controles te vermijden. Herstart de ontwikkelservers na het bijwerken van Prisma. Bij een schone checkout installeer je eerst de dependencies en voer je `npm run generate:storefront` uit.

1. Open [Migraties](http://admin.localhost:3001/migraties) als superadmin. De lokale demo’s staan na setup op 0011. Kies **Controleren** of bij een oudere versie **Migreren**. Vernieuw het overzicht na enkele seconden.
2. Bekijk bij een fout de stap en de melding. Herstel eerst de oorzaak en kies **Hervatten**. Bij een onderbroken worker volstaat een herstart. Een andere worker kan een actieve taak niet tegelijkertijd claimen.
3. Bekijk [Achtergrondtaken](http://admin.localhost:3001/taken) voor onderhoud en installatie. Met `npm run jobs:once` verwerk je één keer de migratie- en onderhoudswachtrij.

## Uitrol

De lokale CLI accepteert expliciete webshop-UUID’s uit de beheer-URL. Gebruik de eerste positie voor de interne testwinkel. Vervang de hoofdletters in deze voorbeelden.

```sh
npm run db:tenant:migrate -- WINKEL_UUID
npm run db:tenant:migrate -- --release INTERNE_UUID TWEEDE_UUID DERDE_UUID
npm run db:tenant:migrate -- --retry TAAK_UUID
```

Voor Neon gebruik je `npm run db:tenant:migrate -- --neon WINKEL_UUID` met de [workerconfiguratie](FASE-6.md) en CONFIRM_NEON_TARGET. De opdracht controleert de branch en eigenaar en maakt geen ontbrekende database aan.

Lokaal controleert de CLI de Docker-context, registratie, rol en database. Bij nieuwe shops moet ook de bedrijfs-ID kloppen. De bestaande demo’s zijn gekoppeld via vaste slug en databasenaam. Er is geen vrije database-URL als invoer. De platformdatabase gebruikt een eigen Prisma-historie en migratierol. Ook de twee lokale demo’s gebruiken de volledige Prisma-historie. Bestaande geïnstalleerde winkels gaan via de wachtrij.

Elke batch loopt in volgorde, één doel tegelijk. Een fout stopt de volgende stappen in die batch. De tabel migration_runs bewaart batch, volgnummer, taak-ID, versie, checksum, status, stappen, tijdstippen en veilige melding. De CLI toont het rapport. Een PostgreSQL-sessieslot per tenant beschermt installatie, migratie en onderhoud. Bij herstel controleert de worker opnieuw de checksums in _prisma_migrations. Een geslaagde deploy wordt overgeslagen. Tijdelijke verbindingsfouten krijgen maximaal drie pogingen met 30 en 60 seconden wachttijd. Handmatig hervatten opent een nieuwe reeks pogingen.

Bij een onvoltooide SQL-migratie controleer je de daadwerkelijke wijzigingen en een herstelbare back-up. Herstel eerst de database en corrigeer de Prisma-historie alleen na verificatie. De worker verklaart geen mislukte SQL automatisch geslaagd. Verwijder geen migratieregels op bestaande winkels.

## Planning

- Installaties en uitnodigingen starten vanuit de aanvraag. De onderhoudswachtrij pakt gemiste uitnodigingen op.
- Open DNS- en certificaatcontroles lopen elke vijf minuten via de lokale domeinsimulatie. Elke vijftien minuten worden verbinding, historie en leesrechten gecontroleerd.
- Dagelijks worden verlopen ongebruikte uitnodigingen ingetrokken. Sinds [fase 11](FASE-11.md) maakt de lokale worker afzonderlijke versleutelde archieven en controleert ze via een tijdelijk herstel. Deze controle zegt niets over de beschikbaarheid van een bewaarde externe back-up.
- PostgreSQL bewaart periodieke opdrachten per tijdvak. De worker moet draaien om ze uit te voeren. Voor de volgende release blijven platform- en tenantmigraties apart.

## Wijzigingen ontwerpen en testen

Gebruik lokaal `npm run db:migration:draft -- tenant naam_wijziging` of vervang tenant door platform. De opdracht gebruikt twee tijdelijke Docker-databases voor ontwikkeling en shadow, draait Prisma migrate dev met --create-only op een kopie en schrijft een .draft.sql buiten de migratiemap. Beide databases worden na afloop verwijderd.

Controleer de SQL handmatig. Prisma kan voorstellen de historische tabel schema_migrations en twee gedeeltelijke menu-indexen te verwijderen. Behoud die objecten. Plaats uitsluitend goedgekeurde SQL onder database/tenant/migrations/NNNN_naam/migration.sql of de overeenkomstige platformmap. Leg SQL en schema vast in Git. Werk bij een tenantrelease de versie en SHA-256 in apps/platform/lib/release.mjs, de installatiestap, de demoversies en de baselinetest samen bij. Gebruik migrate deploy voor uitvoering. Voeg eerst compatibele schemawijzigingen toe. Verwijder oude kolommen pas wanneer alle winkels en actieve applicatieversies zijn bijgewerkt.

`npm run test:local` vergelijkt een lege database met een herstelde schemakopie. Twee tijdelijke nieuwe winkels starten op 0011. Alleen binnen die wegwerptest wordt 0010 gereconstrueerd. De test simuleert een bezet slot, een afgebroken taak en een foutieve doelregistratie. Na herstel blijft de eerste winkel ongemoeid en gaat alleen de tweede verder. De beheertest controleert dubbele aanvragen, foutweergave, hervatten en auditregistratie. Draai daarnaast `npm run typecheck` en `npm run lint`.
