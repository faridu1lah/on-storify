# On-Storify — fase 1

## Eerste start

Gebruik Node 24, npm en een lokale Docker-engine met Compose v2. De lokale controle liep op Node 26.15.1. Voer deze commando’s uit in de hoofdmap van on-storify, zonder productievariabelen in de shell.

```sh
npm ci
npm run db:seed
npm run dev
```

De setup start PostgreSQL 17 op 127.0.0.1:55432 en wacht op de healthcheck. Kies desgewenst vooraf een andere LOCAL_PG_PORT in .env.local in de hoofdmap. De setup maakt .env.docker.local en afzonderlijke apps/*/.env.local aan met willekeurige lokale geheimen. Bestaande bestanden worden behouden. Pas bij latere poortwijziging ook de lokale URL’s aan. De configuratiebestanden horen niet in Git of Vercel.

- http://admin.localhost:3001 toont de [platformlogin met tweede factor](FASE-5.md).
- Sinds [fase 3](FASE-3.md) tonen http://nangarwear.localhost:3000 en http://testshop.localhost:3000 ieder hun eigen lokale database.
- Bij ontbrekende lokale DNS-resolutie kunnen alle drie namen naar 127.0.0.1 verwijzen.

Gebruik npm run dev:platform of dev:storefront om één app te starten. npm run db:down bewaart het volume en npm run db:up start de server opnieuw. Herhaal db:seed voor ontbrekende migraties. Alleen voor het wissen en opnieuw vullen van alle drie lokale testdatabases bestaat npm run db:reset -- --confirm-local-reset. Dit commando gebruikt alleen de vaste Compose-service en vaste databasenamen. De aparte herstelcontainer van fase 0 blijft buiten deze workflow.

## Database en builds

Prisma beheert het platform en alle winkels. Alleen db:seed en de bevestigde lokale reset vullen lege demowinkels met voorbeeldgegevens.

npm run build:platform en npm run build:storefront genereren de betreffende client. De site en metadata worden per verzoek gerenderd zodat de build geen winkeldata nodig heeft. Er zijn geen automatische schemawijzigingen bij dev, build of start. Voor runtimeverzoeken heeft de shop wel een database nodig.

## Controle

- Lege checkout zonder lokale configuratie nagebootst met npm ci en een build met VERCEL_ENV=preview. Beide apps bouwen zonder database.
- Na db:down en opnieuw db:seed bleven bedrijfs-ID’s en aantallen gelijk. Per testshop 6 producten, 2 gebruikers en 4 migraties. De rol van A heeft geen CONNECT op B.
- npm test gaf dezelfde 38 geslaagde tests als fase 0. npm run typecheck en npm run lint controleren beide apps.
- Beide apps lokaal gestart. De drie hoofdpagina’s, /api/company, /cart en /login gaven HTTP 200. Geen echte betalingen, klantdata of externe e-mail gebruikt.

## Vercel — platform en storefront bereikbaar, previews nog controleren

Koppel dezelfde repository aan twee Next.js-projecten met root directories apps/platform en apps/storefront. Laat bestanden buiten de root directory toe voor scripts, database en de gezamenlijke lockfile. Controleer bij [monorepo-instellingen](https://vercel.com/docs/monorepos) dat wijzigingen in gedeelde bestanden beide builds activeren. Laat bij twijfel beide bouwen.

Stel productiegeheimen uitsluitend op Production in. Geef de storefront geen Neon- of Vercel-beheertokens. De previewcontrole blokkeert bekende externe credentials. Voor functionele shoppreviews moet later een afgeschermde testdatabase worden toegestaan en de controle daarop worden toegespitst. Verifieer beide echte preview-URL’s vóór afvinken.

De oorspronkelijke README bevatte een mogelijke toegangssleutel. De werkversie is opgeschoond. De oude Git-historie is niet herschreven. Controleer en roteer een nog actieve sleutel vóór publicatie.
