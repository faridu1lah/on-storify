# Neon-platformdatabase inrichten

Gebruik een apart Neon-testproject voor het platform met een lege database of een bestaande On-Storify-platformhistorie. PostgreSQL-rollen gelden voor de hele branch. Gebruik hiervoor geen branch met andere winkels. De database-eigenaar moet rollen mogen aanmaken.

1. Open in Neon **Connect**. Kies de testbranch, platformdatabase en eigenaar. Zet **Connection pooling** uit en kopieer de PostgreSQL-URL zonder het psql-commando.
2. Maak in de hoofdmap van on-storify een privébestand met onderstaande opdracht. Vul de URL lokaal in met je editor. Het bestand is uitgesloten van Git.

```sh
touch .env.neon.local
chmod 600 .env.neon.local
```

```dotenv
PLATFORM_DIRECT_URL="postgresql://neondb_owner:WACHTWOORD@ep-voorbeeld.eu-central-1.aws.neon.tech/neondb?sslmode=require"
```

3. Voer `npm run db:setup -- --neon` uit vanuit de hoofdmap. Bij een schone checkout is eerst `npm ci` nodig. Een al geëxporteerde PLATFORM_DIRECT_URL heeft voorrang op het bestand. De controle leest de doelidentiteit en migratiehistorie zonder te schrijven.
4. Vergelijk de volledige host en databasenaam met de bedoelde Neon-branch. Voer alleen bij een match de afgedrukte opdracht met `--apply` uit. Het script accepteert uitsluitend directe Neon-URL’s en gebruikt TLS met certificaatcontrole.
5. Bij succes staat het pad naar vercel.env in de terminal. Kopieer PLATFORM_DATABASE_URL naar het platformproject en PLATFORM_DATABASE_READ_URL naar de storefront. Gebruik alleen de bedoelde testomgeving. De twee verbindingen zijn gepoold. Geef de apps geen eigenaarverbinding.

## Wat de opdracht wijzigt

Prisma voert de platformmigraties uit met migrate deploy. Daarna maakt het script ontbrekende rollen aan en stelt de rechten in één transactie in. Het trekt CREATE op schema public in voor PUBLIC. platform_reader mag alleen de view storefront_routes lezen. platform_app kan de platformtabellen beheren, geen tenant verwijderen en geen auditregels aanpassen of verwijderen. Beide verbindingen worden getest. Het script maakt geen superadminaccount, winkel of deployment aan.

## Herhalen en herstellen

De gegenereerde wachtwoorden staan in een bestand met rechten 0600 onder ~/.on-storify-neon/ per host en database. Bewaar dit bestand in een veilige wachtwoordkluis. Dezelfde opdracht hergebruikt de verbindingen. Het bestand wordt vóór de migratie geschreven zodat hervatten mogelijk is. Gebruik de waarden pas na de succesmelding. Een mislukte rechtencontrole draait de reeds uitgevoerde Prisma-migraties niet terug.

Is een van de rollen eerder via SQL aangemaakt en ontbreekt het uitvoerbestand? Voeg voor die rol PLATFORM_APP_PASSWORD of PLATFORM_READER_PASSWORD met het bestaande wachtwoord toe aan .env.neon.local. Gebruik het ruwe wachtwoord, niet de URL-gecodeerde tekst. Bij gebruik van omgevingsvariabelen geef je alle waarden via dezelfde omgeving door. Het script wijzigt bestaande wachtwoorden niet en weigert rollen met beheerrechten of roltoewijzingen.

## Lokale controle

Met Docker en het lokale image postgres:17-alpine voert `npm run test:platform:setup` de proef uit in een tijdelijke container met een willekeurige loopbackpoort. De proef gebruikt geen externe verbindingsgegevens. De echte Neon-verbindingen en pooler worden pas bij de externe inrichting gecontroleerd.

## Eerste superadmin met 2FA

Voer dit na de platformsetup lokaal uit vanuit de hoofdmap. Gebruik een privéterminal zonder schermdeling of logopname. Voeg aan .env.neon.local naast PLATFORM_DIRECT_URL de exacte PLATFORM_JWT_SECRET van het Vercel-platformproject toe. Een afwijkende sleutel maakt de 2FA-code bij het inloggen onbruikbaar. Als PLATFORM_DIRECT_URL al is geëxporteerd, leest de opdracht beide waarden uit de shell.

```sh
npm run admin:create -- --neon beheer@voorbeeld.nl
```

1. Controleer het adres en bevestig het doel door de getoonde host/databasenaam over te nemen.
2. Bewaar het eenmalig getoonde wachtwoord en scan de QR-code met je authenticator.
3. Voer de zescijferige code in. Pas na controle worden het account en de auditregel samen opgeslagen.
4. Wacht op de volgende code en log in op https://admin.jouwdomein.nl/login. Wis daarna de terminalgeschiedenis van het scherm, inclusief scrollback.

De opdracht weigert een bestaande superadmin, ook als deze is uitgeschakeld, en overschrijft geen bestaande gebruiker. Bij een geweigerde code vervalt de nieuwe QR-inschrijving. Verwijder die uit je authenticator voordat je opnieuw begint.
