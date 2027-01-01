# On-Storify opzetten met Neon, Vercel en Railway

Van een schone checkout tot de eerste gepubliceerde webshop. Vervang overal `voorbeeld.nl` en de voorbeeldwaarden. Bewaar echte sleutels in een wachtwoordmanager. Eén Railway-service verwerkt aanvragen uit de bestaande platformdatabase. Je kunt dezelfde worker lokaal testen met Docker.

Voor [lokale mail en gesimuleerde betalingen](FASE-12C.md) gebruik je Mailpit en de lokale betaalprovider. Laat LOCAL_SANDBOX weg bij externe deployments.

## 1. Repository en sleutels

Gebruik een actuele Node.js 24 LTS met npm, Git en OpenSSL. Clone de private repository en voer alle opdrachten vanuit de hoofdmap uit.

```bash
cd /Volumes/Dev/Private/on-storify
npm ci
touch .env.neon.local .env.worker.local
chmod 600 .env.neon.local .env.worker.local
git check-ignore .env.neon.local .env.worker.local
```

Controleer dat Git beide bestandsnamen toont voordat je geheimen invult. Genereer voor een **nieuwe omgeving** eenmaal vijf afzonderlijke sleutels in een privéterminal.

```bash
for key in PLATFORM_JWT_SECRET STOREFRONT_JWT_SECRET TENANT_CREDENTIALS_KEY DOMAIN_API_SECRET DATA_ENCRYPTION_KEY
do
  echo "$key=$(openssl rand -hex 32)"
done
```

Bewaar de uitvoer. Gebruik voor dezelfde naam altijd dezelfde waarde. Bij herinstallatie heb je de oorspronkelijke sleutels nodig voor onder meer 2FA en versleutelde winkelverbindingen.

## 2. Twee Neon-projecten

Maak in [Neon](https://console.neon.tech/) twee aparte projecten aan, bijvoorbeeld PostgreSQL 17 in Frankfurt. Gebruik per project de gekozen branch en database `neondb`. Kopieer via **Connect** de eigenaar-URL met **Connection pooling uit**. Controleer dat de host geen `-pooler` bevat. Vervang in beide URL’s `sslmode=require` door `sslmode=verify-full`. Bewaar bestaande URL-codering van wachtwoorden.

| Neon-project | Gebruik |
| --- | --- |
| on-storify-platform | Superadmin, winkelregister en taken |
| on-storify-storefront | Beheerverbinding en één database per webshop |

### Platform inrichten

Vul lokaal `.env.neon.local` in. Een eerder geëxporteerde PLATFORM_DIRECT_URL heeft voorrang en zorgt dat het script de volledige configuratie uit de shell leest.

```bash
# Neon → on-storify-platform → Connect → neondb_owner, direct
PLATFORM_DIRECT_URL="postgresql://neondb_owner:WACHTWOORD@ep-PLATFORM.eu-central-1.aws.neon.tech/neondb?sslmode=verify-full"
# Stap 1, exact dezelfde waarde als straks in Vercel Platform
PLATFORM_JWT_SECRET="PLATFORM_SLEUTEL"
```

```bash
unset PLATFORM_DIRECT_URL
npm run db:setup -- --neon
```

Vergelijk de getoonde host en database met **on-storify-platform**. Voer daarna de volledige afgedrukte opdracht met `--apply` uit. Prisma maakt de tabellen aan. Het script maakt de rollen en controleert hun rechten. Gebruik pas na succes de twee gepoolde URL’s uit het getoonde bestand `~/.on-storify-neon/<host>/<database>/vercel.env`. Zie [herstel bij bestaande rollen](NEON-PLATFORM.md).

### Winkelproject voorbereiden

Open **SQL Editor** in de lege, uitsluitend voor winkels bestemde branch van **on-storify-storefront**. Controleer in de Neon-projectkiezer het project en kies `neondb` met de eigenaar. Beide projecten kunnen dezelfde databasenaam hebben.

```sql
SELECT current_database(), current_user;
```

Voer alleen op die nieuwe winkelbranch onderstaande opdracht uit. Zo krijgt een winkelrol via PUBLIC geen toegang tot de standaarddatabase. Dit voorkomt dat de worker stopt bij **Rechten**. Controleer bij een bestaande omgeving eerst welke andere gebruikers hiervan afhankelijk zijn.

```sql
REVOKE CONNECT ON DATABASE neondb FROM PUBLIC;
```

Maak geen winkeltabellen of winkelrollen handmatig aan.

## 3. Twee Vercel-projecten uit dezelfde Git-repository

Importeer de repository tweemaal in [Vercel](https://vercel.com/new). Kies Next.js en activeer bij beide projecten **Include files outside the Root Directory** voor gedeelde scripts en Prisma. Gebruik `npm ci --include=dev` als installatieopdracht en `npm run build` als buildopdracht. Laat de outputinstelling standaard. [Monorepo-instellingen](https://vercel.com/docs/monorepos)

| Vercel-project | Root Directory | Domains |
| --- | --- | --- |
| on-storify-platform | apps/platform | admin.voorbeeld.nl |
| on-storify-storefront | apps/storefront | *.voorbeeld.nl en hooks.voorbeeld.nl |

Volg de DNS-instructies onder **Settings → Domains**. Controleer HTTPS voor admin en het winkelsubdomein. Zonder wildcard kun je voor deze proef `testshop.voorbeeld.nl` expliciet aan de storefront koppelen. Behoud bestaande mail- en DNS-records bij een nameserverwijziging.

Vul per project **Settings → Environment Variables → Production** in. Houd productiegeheimen buiten Preview. Neem bij handmatige invoer alleen de waarde zonder omringende aanhalingstekens over. Gebruik nooit NEXT_PUBLIC_ voor geheimen.

### Platform

```bash
# Eigen hoofddomein zonder https, admin of afsluitende slash
PLATFORM_DOMAIN="voorbeeld.nl"
# Stap 2 → vercel.env → gepoolde URL van platform_app
PLATFORM_DATABASE_URL="PLAK_PLATFORM_DATABASE_URL"
# Stap 1 → dezelfde sleutel als in .env.neon.local voor superadmin-2FA
PLATFORM_JWT_SECRET="PLATFORM_SLEUTEL"
# Stap 1 → deel beide waarden met storefront en worker
TENANT_CREDENTIALS_KEY="GEDEELDE_64_HEXTEKENS"
DOMAIN_API_SECRET="GEDEELDE_API_SLEUTEL"

# Klantdomeinen → Vercel als provider
DOMAIN_PROVIDER="vercel"
# Vercel Account Settings → Tokens → scope on-storify-storefront
VERCEL_TOKEN="STOREFRONT_PROJECTTOKEN"
# Vercel Team Settings → General → Team ID
VERCEL_TEAM_ID="team_VERVANG"
# Vercel on-storify-storefront → Settings → General → Project ID
VERCEL_STOREFRONT_PROJECT_ID="prj_VERVANG"

# Uitnodigingen → SMTP-provider. Voorbeeld Zoho EU, SMTPS op 465.
# Gebruik een nieuw appwachtwoord. URL-codeer gebruikersnaam en wachtwoord apart.
PLATFORM_SMTP_URL="smtps://info%40voorbeeld.nl:APPWACHTWOORD@smtp.zoho.eu:465"
# Geverifieerde afzender van hetzelfde mailaccount
PLATFORM_MAIL_FROM="On Storify <info@voorbeeld.nl>"
```

Controleer de [Vercel-tokenscope](https://vercel.com/account/tokens) bij de eerste klantdomeintest. De platformapp accepteert voor uitnodigingen alleen `smtps://`. Gebruik de SMTP-host die je provider voor jouw account opgeeft.

### Storefront

```bash
# Hetzelfde hoofddomein als bij Platform
PLATFORM_DOMAIN="voorbeeld.nl"
# Stap 2 → vercel.env → gepoolde URL van platform_reader
PLATFORM_DATABASE_READ_URL="PLAK_PLATFORM_DATABASE_READ_URL"
# Stap 1 → eigen sleutels voor winkelsessies en versleutelde integraties
STOREFRONT_JWT_SECRET="STOREFRONT_SLEUTEL"
DATA_ENCRYPTION_KEY="INTEGRATIE_SLEUTEL"
# Stap 1 → exact dezelfde waarden als bij Platform en worker
TENANT_CREDENTIALS_KEY="GEDEELDE_64_HEXTEKENS"
DOMAIN_API_SECRET="GEDEELDE_API_SLEUTEL"
```

Stel winkelmail en Mollie per webshop in via het winkelbeheer. Deploy beide projecten opnieuw na wijzigingen aan de variabelen. Controleer **Ready** en open `https://admin.voorbeeld.nl/login`. De standaard vercel.app-host kan een 404 geven door de domeincontrole.

## 4. Eerste superadmin

```bash
npm run admin:create -- --neon beheer@voorbeeld.nl
```

Bevestig de getoonde platformhost/databasenaam. Bewaar het eenmalig getoonde wachtwoord, scan de QR-code en voer de zescijferige code in. Log in met de volgende code. Sla deze stap over als er al een superadmin bestaat.

## 5. Worker voor automatische installaties

Gebruik het volgende blok voor de Railway-service. Bewaar voor handmatig herstel desgewenst ook een privéversie in `.env.worker.local` op je Mac. Houd de directe beheerverbindingen en de Neon API-sleutel buiten beide Vercel-projecten. De projectnaam en de technische project-ID zijn verschillende waarden.

```bash
# Railway → Node-versie voor Railpack, alleen nodig bij de Railway-service
RAILPACK_NODE_VERSION=24

# Railway → expliciet Neon inschakelen. Zonder deze instelling start de externe worker niet.
WORKER_PROVIDER="neon"
# Optioneel, basisinterval in milliseconden, toegestaan van 1000 tot 60000
WORKER_INTERVAL_MS="5000"

# Zelfde hoofddomein als in Vercel
PLATFORM_DOMAIN="voorbeeld.nl"
# Stap 2 → kopieer de directe URL uit .env.neon.local
PLATFORM_DIRECT_URL="postgresql://neondb_owner:WACHTWOORD@ep-PLATFORM.eu-central-1.aws.neon.tech/neondb?sslmode=verify-full"

# Neon → on-storify-storefront → Project Settings → Project ID
NEON_PROJECT_ID="vervang-project-id"
# Neon → Branches → gekozen winkelbranch → Branch ID
NEON_BRANCH_ID="br-vervang-branch-id"
# Neon → Organization Settings → API keys → projectscope on-storify-storefront
NEON_API_KEY="NEON_PROJECTSLEUTEL"
# Stap 2 → on-storify-storefront → Connect → eigenaar van neondb, direct
NEON_ADMIN_DIRECT_URL="postgresql://neondb_owner:WACHTWOORD@ep-WINKELS.eu-central-1.aws.neon.tech/neondb?sslmode=verify-full"
# Combineer de twee echte ID’s hierboven letterlijk met één slash
CONFIRM_NEON_TARGET="vervang-project-id/br-vervang-branch-id"

# Stap 1 → identiek aan beide Vercel-projecten, eerste waarde 64 kleine hextekens
TENANT_CREDENTIALS_KEY="GEDEELDE_64_HEXTEKENS"
DOMAIN_API_SECRET="GEDEELDE_API_SLEUTEL"
```

Controleer dat beide hosts verschillen en dat de winkelhost bij de opgegeven branch hoort. Maak de [Neon API-sleutel](https://neon.com/docs/manage/api-keys) als organisatiebeheerder aan.

### Eerst lokaal testen zonder Neon

Start Docker Desktop. Gebruik vanuit de hoofdmap één terminal voor `npm run db:seed` gevolgd door `npm run dev` en een tweede voor `npm run worker:local`. Deze opdracht kiest de lokale Docker-configuratie. Laat geen andere installatieworker meelopen. Gebruik `npm run admin:local` als je nog geen lokale beheerder hebt.

Vraag op http://admin.localhost:3001/webshops/nieuw een testwinkel aan. Controleer **Achtergrondtaken** en **Uitnodigingen → Testmail openen**. Stop met Ctrl+C. Voor de geautomatiseerde tests gebruik je `npm run test:worker` voor de planningslogica en `npm run test:local` voor de volledige suite inclusief Docker, installatie en onboarding. De lokale suite vereist ook de lokale PostgreSQL 17-image uit de [Neon-handleiding](NEON-PLATFORM.md).

### Railway aansluiten bij de eerste externe test

**Het starten van de service verwerkt direct bestaande openstaande en onderbroken aanvragen.** Controleer vooraf de wachtrij, het Neon-doel en de gekozen Git-revisie. Gebruik eerst een aparte testomgeving. De worker heeft geen nieuw databaseschema nodig.

Bij een [nieuwe GitHub-import](https://docs.railway.com/deployments/monorepo) kan Railway de drie npm-workspaces herkennen. Kies alleen `@on-storify/worker`. Laat de twee webapps op Vercel. Controleer of de gekozen commit `apps/worker/package.json` bevat. Bij een bestaande service of ontbrekende detectie kun je dezelfde worker handmatig koppelen.

1. Maak in Railway een lege service `on-storify-worker`. Selecteer de juiste omgeving en voeg het volledige blok van stap 5 toe bij **Variables**. Gebruik voor PLATFORM_DIRECT_URL bij voorkeur een directe platformverbinding met de beperkte rol `platform_app` uit vercel.env. Verwijder hiervoor alleen `-pooler` uit de host en behoud `sslmode=verify-full`. NEON_ADMIN_DIRECT_URL vereist de eigenaar van het winkelproject.
2. Koppel via **Settings → Source → Connect Repo** de private repository `on-storify` en kies de bedoelde branch (standaard hier `master`). Laat **Root Directory** leeg of op `/`. In die hoofdmap staan `package.json` en `package-lock.json`. [Railpack](https://railpack.com/languages/node/) herkent daar Node.js en installeert de npm-pakketten automatisch. Voor deze deployment is geen eigen Dockerfile nodig.
3. Verwijder `RAILWAY_DOCKERFILE_PATH` voor Railpack. Gebruik de [workerconfiguratie](../apps/worker/railway.ts) met [Railway Infrastructure as Code](https://docs.railway.com/infrastructure-as-code). Alleen pushen past deze configuratie niet toe. Gebruik vanuit de hoofdmap een actuele Railway CLI en installeer de SDK via `npm ci --include=dev`.

```bash
railway login
railway link
railway config plan --file apps/worker/railway.ts
```

4. Controleer het gekoppelde project en de omgeving. De configuratie verwacht één service `on-storify-worker` uit `faridu1lah/on-storify` op `master`. Controleer de servicenaam vóór toepassing om een tweede worker te voorkomen. De negen bestaande omgevingswaarden blijven via `preserve()` op Railway. Vul ze vooraf in bij **Variables**. De configuratie stelt Node 24, de Neon-provider en een basisinterval van 5000 ms in. De benoemde partial beheert uitsluitend de worker. Stop als het plan onverwacht services aanmaakt, verwijdert of variabelen wist.
5. Pas de configuratie alleen bij de beoogde livegang toe. De worker gaat dan openstaande taken verwerken.

```bash
railway config apply --file apps/worker/railway.ts
```

Railpack gebruikt de repositoryroot, bouwt met `npm run build -w apps/worker` en start met `npm run worker:start`. Eén replica blijft actief met maximaal vijf herstarts bij fouten. Controleer de buildlogs op Node en npm en de deploylogs op `started` en `heartbeat`. Bij ontbrekende commando’s controleer je de gedeployde commit, repositoryroot en het toegepaste plan.

**Optionele fallback.** Voor een latere Docker-build moet `apps/worker/Dockerfile` in Git staan. Vervang dan het build-object in de workerconfiguratie door `build: { builder: "DOCKERFILE", dockerfilePath: "apps/worker/Dockerfile" }` en controleer het plan opnieuw.

### Onderhoud vanaf fase 12B

Dezelfde worker voert ook periodiek onderhoud en aangevraagde migraties uit. Zie [taken, bevoegdheden en herstel](FASE-12B.md). Er zijn geen nieuwe sleutels of Prisma-migraties nodig. Gebruik de bestaande DOMAIN_API_SECRET op platform, storefront en worker. Bij een latere uitrol eerst beide webapps bijwerken en daarna de worker. Controleer dat de oude storefronttimer en losse onderhoudsplanners niet meer draaien. Laat de worker geen tweede keer als cron starten.

Controleer in **Achtergrondtaken** de laatste onderhoudsronde en in de logs `maintenance_heartbeat`. Een geslaagde installatie alleen bewijst geen werkende mail- en DNS-controles. Een actieve worker controleert elke 30 seconden op onderhoud en kan daardoor de slaapstand van Neon verhinderen.

### Monitoring en hervatten

- Open **Superadmin → Achtergrondtaken** voor stappen, pogingen, tijdstippen en meldingen. Zoek in Railway op de tenant- of taak-UUID. De JSON-logs vermelden `processing`, `succeeded`, `busy` bij een bezet slot en `deferred` bij uitstel. De uitnodiging volgt in een aparte ronde.
- De worker werkt één taak tegelijk af. Bij een lege wachtrij loopt de standaardpauze op van 5 tot 40 seconden. Dit kan de Neon-compute actief houden. De heartbeat bevat het aantal beschikbare en verwerkte taken en de volgende pauze. Tijdens langdurige installaties kan de heartbeat later komen.
- Bij `poll_error` controleer je de platformverbinding. De worker wacht oplopend tot 60 seconden en meldt `reconnected` na herstel. Bij `worker_error` controleer je de variabelen. Bij `job_error` bekijk je de betreffende taak in Superadmin.
- Een onderbroken taak hervat vanaf de eerste onafgeronde stap. Na een stapfout volgt een nieuwe poging na minimaal 15 en daarna 60 seconden. Na drie mislukte pogingen stopt de installatie. Ongeldige aanvragen stoppen direct. Definitief mislukte taken vereisen handmatig herstel.
- `invite_processed` betekent dat het verzoek is verwerkt of dat er al een uitnodiging was. Controleer de ontvangst apart. Bij `invite_failed` blijft de winkel ingericht en kun je de mail handmatig opnieuw versturen.

## 6. Eerste webshop installeren en publiceren

1. Kies in Superadmin **Webshops → Nieuwe webshop**. Gebruik slug `testshop`, een bereikbaar eigenaarsadres en **Uitnodiging na installatie**. Laat het klantdomein eerst leeg.
2. Bewaar de tenant-UUID uit de webshopdetails. De actieve Railway-worker pakt de aanvraag vanzelf op. Start geen tweede installatie op je Mac.
3. Controleer **Achtergrondtaken** op succes en in Neon de database `shop_<uuid-zonder-streepjes>` met eigen rol en Prisma-historie. De status **Wordt ingericht** is normaal. De winkel-login hoort bereikbaar te zijn op `https://testshop.voorbeeld.nl/login`.
4. Open de uitnodigingsmail en kies **Webshop activeren**. Stel een wachtwoord in van minimaal twaalf tekens. De superadmin en winkeleigenaar hebben aparte accounts.
5. Vul bedrijfsgegevens, vormgeving, taal, valuta, verzending, betaling, contactgegevens en homepage in. Controleer het privévoorbeeld en kies **Webshop publiceren**. Test de homepage in een privévenster.
6. Optioneel kun je in winkelbeheer een eigen domein toevoegen. Plaats de getoonde TXT- en A- of CNAME-records, controleer DNS en HTTPS en maak het geverifieerde domein primair.

Herhaal voor elke volgende webshop stap 6 met een eigen slug en UUID. De worker verwerkt ook volgende aanvragen automatisch.

## Als een stap mislukt

| Signaal | Actie |
| --- | --- |
| Configuratiefout vóór de installatie | Controleer beide directe URL’s, verify-full, ID’s, sleutel en bestandsnaam. Herstart de worker na correctie. |
| Taak mislukt | Bekijk de stap in Achtergrondtaken. Controleer bij Rechten de PUBLIC-toegang uit stap 2 en bij Bereikbaarheid het winkelsubdomein, HTTPS en /login. Herstel de oorzaak en hervat dezelfde UUID met de opdracht hieronder. |
| Installatie geslaagd, geen mail | Controleer de platform-SMTP-waarden, deploy het platform opnieuw en kies **Uitnodigingen → Opnieuw versturen**. Gebruik de nieuwste link binnen 24 uur. |

```bash
# Alleen voor een definitief mislukte installatie, na herstel van de oorzaak
TENANT_UUID="VERVANG_DOOR_TENANT_UUID"
node --env-file=.env.worker.local scripts/create-tenant.mjs "$TENANT_UUID" --neon --retry
```


Zonder actieve Railway-worker kun je een nieuwe aanvraag eenmalig vanaf je Mac verwerken met dezelfde opdracht zonder `--retry`. Beide opdrachten gebruiken echte Neon-resources. Voor een lokale Docker-test gebruik je uitsluitend `npm run worker:local`.
