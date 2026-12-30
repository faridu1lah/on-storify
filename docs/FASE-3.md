# Fase 3 — Dynamische databaseverbindingen

30 december 2026 · Codex · [Implementatieplan](SHOPPILOT-MULTI-TENANT-PLAN.md)

## Lokaal testen

Start Docker en voer in de hoofdmap van on-storify uit. Gebruik een shell zonder productievariabelen.

```sh
npm ci
npm run test:local
npm run dev
```

De setup gebruikt de lokale Compose-service met testgegevens. De afzonderlijke verbindingsproeven zijn na setup opnieuw uit te voeren met `npm run test:connections`. De zeven Docker-tests worden tijdens de gewone Vitest-run overgeslagen en in de aparte lokale stap uitgevoerd. Voor alleen een herstart volstaan `npm run db:up` en `npm run dev`.

| URL | Verwacht |
|---|---|
| http://nangarwear.localhost:3000 | Nangarwear demo uit tenant_a_dev |
| http://testshop.localhost:3000 | Testshop demo uit tenant_b_dev |
| http://admin.localhost:3001 | Platformpagina |
| http://unknown.localhost:3000/api/company | 404 zonder winkelgegevens |

Gebruik de twee winkelnamen expliciet. De kale host localhost heeft geen standaardwinkel. Als de lokale DNS-resolver geen subdomeinen ondersteunt, controleer de API in een tweede terminal via de loopbackinterface.

```sh
curl -H 'Host: nangarwear.localhost:3000' http://127.0.0.1:3000/api/company
curl -H 'Host: testshop.localhost:3000' http://127.0.0.1:3000/api/company
curl -i -H 'Host: unknown.localhost:3000' http://127.0.0.1:3000/api/company
```

## Verbindingslaag

De server zoekt de host via de beperkte platformview storefront_routes op. Alleen actieve, geregistreerde hosts leveren een tenant-ID, database-ID en versleutelde URL op. Er is geen terugval op DATABASE_URL. De bevestigingstaak gebruikt een eigen AsyncLocalStorage-context per actieve winkel. Een browser kan geen database kiezen via een tenant-ID-header.

Eén Prisma-platformclient per serverproces gebruikt maximaal vier verbindingen. Maximaal zes open winkelpools met ieder vier verbindingen geven samen met het platform een bovengrens van 28 runtimeverbindingen per proces. Vermenigvuldig bij capaciteitsplanning met het aantal processen. De pg-driver en Prisma delen per winkel dezelfde pool. Wachttijd voor een verbinding is drie seconden, statementlimiet twintig seconden en de limiet voor een inactieve transactie dertig seconden. Ongebruikte verbindingen vervallen na vijftien seconden. Na zestig seconden zonder gebruikers komt een pool in aanmerking voor opruiming, met controle om de vijftien seconden. Bij capaciteitsdruk wordt eerst de langst ongebruikte pool gesloten. Bezette pools worden niet geforceerd gesloten.

Het poolkenmerk combineert tenant-ID, database-ID en de hash van de versleutelde configuratie. Een gewijzigde configuratie gebruikt een nieuwe pool. Oude transacties mogen afronden. De versiesleutel voor v1 is TENANT_CREDENTIALS_KEY, volgende versies gebruiken bijvoorbeeld TENANT_CREDENTIALS_KEY_V2. Bewaar bij rotatie tijdelijk beide versies, versleutel configuraties opnieuw met een nieuwe IV en dezelfde tenant-ID als geauthenticeerde context en verwijder de oude sleutel pas na controle. LOCAL_CREDENTIAL_VERSION kiest de versie voor nieuw geregistreerde testwinkels. Bestaande winkels worden niet stilzwijgend opnieuw versleuteld.

## Migratiestatus

De platformlookup en adressenservice gebruiken Prisma. De overige bestaande services gebruiken geparametriseerde pg-query’s op dezelfde tenantpool. Houd bestaande transacties volledig op hun verkregen client. Geef Prisma-transacties uitsluitend hun eigen tx-client. De scripts voor SQL-installatie, migraties en afbeeldingen vereisen expliciet TENANT_DIRECT_URL en lezen geen standaardwinkel uit een .env-bestand. De lokale setup gebruikt eigen Docker-opdrachten. De bestaande DDL-route krijgt geen extra migratierechten.

Voor de lokale vergelijking tussen hosts zijn sessies aan de tenant-ID gebonden en zijn gedeelde servercaches beperkt tot de huidige rendering. Bestaande sessies zonder tenant-ID vereisen opnieuw inloggen. Volledige proxycontrole, statuspagina’s, tokens, cachebeleid en domeinvalidatie blijven onderdeel van fase 4.

## Resultaten

- 38 bestaande tests en 7 Docker-tests geslaagd, inclusief parallelle reads, achtergrondtaken, adreswijzigingen, Decimal-, datum- en nullvergelijking, rollback, geweigerde toegang tot de andere database, pooluitputting, rotatie en uitval.
- Platformtests, baseline, beide builds, typecheck en lint geslaagd.
- Beide gebouwde homepages en twaalf afwisselende API-verzoeken gaven 200 met de juiste winkelnaam. Een onbekende host gaf op de bedrijfs-API 404. Controle van de lokale browserbundels en testlogs leverde geen overeenkomsten met de gecontroleerde lokale geheimen op.
- Alle controles zijn lokaal uitgevoerd. Geen productie- of Vercel-verbinding getest.
