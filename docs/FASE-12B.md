# Fase 12B — Achtergrondtaken

De Railway-worker en `npm run worker:local` gebruiken dezelfde planner. Installaties en periodiek onderhoud draaien naast elkaar. Een onderhoudsronde start 30 seconden na afloop van de vorige. De ronde selecteert maximaal 100 beschikbare onderhoudstaken en gebruikt twee aparte PostgreSQL-sessies. Per winkel wordt het bestaande sessieslot gedeeld met installatie en migratie. Bij een verbroken verbinding geeft PostgreSQL het slot vrij.

## Taken en herstel

| Taak | Eigenaar en moment | Uitvoering en herstel |
|---|---|---|
| Installatie | Worker, iedere 5–40 s bij standaardinstellingen | Database, Prisma, rechten, startgegevens en HTTPS. Neon API 15 s per verzoek, Prisma 180 s, logincontrole 15 s. Afgeronde stappen blijven bewaard. Zie [herstel](OPZET.md#als-een-stap-mislukt). |
| Uitnodiging | Worker na installatie, platform bezorgt | Eén opdracht bij gekozen uitnodiging, platform-API 20 s. Controleer bij een mailfout de afzender en verstuur vanuit Uitnodigingen opnieuw. |
| DNS en SSL | Worker elke 5 min bij open klantdomeinen | De platform-API controleert DNS en certificaat, maximaal 90 s per aanroep. Controleer TXT en doelrecords bij fouten. |
| Migraties | Superadmin of CLI op aanvraag | De worker controleert provider, project, branch, rol, winkel, historie en checksum vóór toepassing. Eén batch op volgorde, Prisma maximaal 180 s per database. Controleer de mislukte stap en hervat via Migraties. |
| Winkelmail | Worker elke 5 min per actieve shop | Ondertekende POST naar het vaste winkelsubdomein, maximaal 55 s aan de aanroepende kant. Maximaal tien orderbevestigingen en tien outboxregels per ronde. De eerste verzendpoging blijft direct. |
| Gezondheid | Worker elke 15 min | Schemahistorie en leestoegang met de winkelrol. Controleer de database-identiteit, bereikbaarheid en versie. Verbinding opzetten maximaal 5 s. |
| Opruimen | Worker dagelijks | Verlopen uitnodigingen intrekken, verlopen platformsessies en loginlimieten ouder dan een dag verwijderen. Afgeronde en geannuleerde onderhoudstaken na 30 dagen opruimen. |
| Back-up en herstelcontrole | Alleen Docker, dagelijks | Versleutelde archieven van platform en winkels met tijdelijke herstelproef. Docker-opdrachten maximaal 180 s per stap. Controleer lokale schijf en sleutelbeheer. Externe back-ups en Neon-herstel blijven fase 13. |

De time-outs gelden per bewerking. Een totale tijdslimiet per taak is nog open. Bij beëindiging stopt de worker met nieuwe taken en laat hij lopend werk afronden. Een herstart pakt achtergebleven taken op. Er is geen browser nodig. Mail en DNS vereisen wel bereikbare serverroutes.

### Uitvoeringsrechten

| Winkelstatus | Toegestane taken |
|---|---|
| Aangevraagd, installeren | Installeren of hervatten na onderbreking |
| Inrichting | Uitnodiging, DNS, gezondheid, lokale back-up en aangevraagde migratie |
| Actief | DNS, gezondheid, lokale back-up, winkelmail en aangevraagde migratie |
| Geblokkeerd | Alleen een expliciet aangevraagde migratie en de bestaande betaalcallback. Regulier winkelonderhoud wordt overgeslagen. |
| Gearchiveerd | Geen nieuwe winkeltaken. Een achtergebleven onderhoudstaak wordt geannuleerd. |
| Mislukt | Na herstel van de oorzaak handmatig hervatten |

De installer registreert uitnodigingen in provisioning_steps. De onderhoudsplanner maakt geen tweede uitnodigingstaak. Orderbevestigingen gebruiken uitsluitend de reservering op orders, met maximaal tien pogingen. Andere winkelmail gebruikt email_outbox met maximaal vijf pogingen. Een geslaagde onderhoudstaak bevestigt dat de controle heeft gedraaid. De afzonderlijke mailstatus bepaalt of een bericht is bezorgd. Een SMTP-onderbreking na acceptatie en vóór registratie kan nog tot dubbele bezorging leiden.

## Omgevingen en bevoegdheden

- **Lokaal** · `npm run db:seed` maakt de lokale rollen en appbestanden. Start `npm run dev` en daarnaast één keer `npm run worker:local`. De worker leest Docker-instellingen en de lokale platformconfiguratie. Gebruik fictieve winkels en laat externe SMTP en Mollie uit. Test met `npm run test:local`. De aliassen dev:jobs en dev:install starten dezelfde worker.
- **Preview** · Geef de webapps geen externe geheimen. Start geen worker bij een PR. De worker weigert Vercel-preview, Railway-PR-markeringen en omgevingsnamen die met preview of pr- beginnen. Variabelen en databases per omgeving apart houden blijft noodzakelijk.
- **Externe test** · Volg de [becommentarieerde blokken](OPZET.md) met aparte testprojecten, sleutels en domein. Platform gebruikt platform_app, storefront platform_reader en de versleutelde winkelrol. De worker gebruikt een directe platform_app-verbinding en uitsluitend voor het winkelproject een Neon-beheerverbinding en projecttoken. Houd Vercel-tokens en uitnodigings-SMTP op het platform. De worker heeft geen SMTP-wachtwoorden van winkels nodig.
- **Productie** · Zelfde namen, eigen waarden en uitsluitend productiehosts. De twee apps en worker delen DOMAIN_API_SECRET en TENANT_CREDENTIALS_KEY binnen één omgeving. Gebruik op het platform PLATFORM_DOMAIN voor de keuze van Neon in Superadmin. De online worker controleert CONFIRM_NEON_TARGET. Verwijder verouderde losse timers of planners voordat je de nieuwe worker inschakelt.

## Monitoring

Open **Superadmin → Achtergrondtaken**. De laatste voltooide ronde komt uit platform_settings. Bij meer dan vijf minuten zonder nieuwe ronde na een eerste succes of meer dan tien minuten achterstand toont de pagina bij verversen een waarschuwing. Een ontbrekende eerste ronde wordt apart vermeld. Controleer in de workerlogs maintenance_heartbeat, maintenance_error, maintenance_stalled_error en backlog_error. De logs bevatten taak-ID, wachttijd en duur in milliseconden. Er is geen externe alarmbezorging.

Na een onderhoudsfout volgen herpogingen na 30 en 60 seconden. Controleer na de derde fout de oorzaak en kies **Hervatten**. De actie wordt gelogd, opnieuw gecontroleerd door de worker en is alleen beschikbaar voor mislukte taken. Controleer vóór hervatting of een recentere ronde het probleem al heeft opgelost.

## Lokale controle

De Docker-proef gebruikt tijdelijke winkels, een gesimuleerde Neon-API en lokaal draaiende apps. De tests controleren gelijktijdige workers, het vrijgeven van een sessieslot, hervatten, isolatie van winkelmail, fouten en waarschuwingen. Deze tests bewijzen geen externe beschikbaarheid, SMTP-bezorging of Neon-herstel.

Geslaagd met Docker via `npm run test:local` en de aanvullende proef met `node scripts/test-isolation.mjs`. Na een harde processtop nam een tweede worker de taak over. Ook het opruimen van verlopen gegevens, gecontroleerd hervatten via de superadmin, de builds, typecontrole en lint zijn lokaal geslaagd.
