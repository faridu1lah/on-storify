# Fase 12C — Mail en betalingen lokaal testen

## Starten

Voer dit uit in de hoofdmap van on-storify na de [lokale installatie](FASE-1.md).

```bash
npm run db:up
npm run dev
```

Start voor installaties en herhaalpogingen in een tweede terminal `npm run worker:local`. De gecombineerde dev-opdracht zet `LOCAL_SANDBOX=1` voor beide apps en start de simulator. Bij losse start gebruik je `npm run dev:platform`, `npm run dev:storefront` en `npm run dev:payments`. De standaardpoort voor de winkel is 3000. Geef bij een afwijkende poort dezelfde LOCAL_STOREFRONT_PORT mee aan de simulator en beide apps.

Gebruik alleen fictieve gegevens. Laat LOCAL_SANDBOX weg op Vercel en Railway. De testmodus vereist een lokale platformdatabase zonder PLATFORM_DOMAIN. Bij een conflicterende configuratie stopt de verzending. De storefront weigert externe SMTP en Mollie met een lokale platformdatabase, ook als je de testmodus vergeet.

## Mailpit

Open [de testinbox](http://127.0.0.1:18025). Platform en winkels gebruiken uitsluitend SMTP op 127.0.0.1:11025. Er zijn geen relay- of doorstuurinstellingen. De ontvanger blijft zichtbaar. Winkelmail gebruikt de winkelnaam en het eerste deel van de hostnaam met @example.test. Een uitnodiging komt van platform@example.test. Kies in de superadmin **Opnieuw versturen** voor een nieuwe link. De vorige vervalt.

Iedere lokale gebruiker met toegang tot de inbox kan de links lezen. Verwijder eigen berichten via de prullenbak. Mailpit heeft geen permanent volume. Bij `npm run db:down` verdwijnt de volledige inbox, terwijl PostgreSQL zijn volume behoudt. Openstaande mail in de lokale databases kan na een herstart alsnog in Mailpit verschijnen. Houd deze databases, back-ups en wachtrijen gescheiden van externe omgevingen.

## Betalen

1. Open bijvoorbeeld [testshop](http://testshop.localhost:3000). Activeer bij de betaalmethodes betaling bij levering en Mollie. De simulatie vereist geen API-sleutel.
2. Bestel als gast of ingelogde klant. Kies Mollie. De betaalpagina op 127.0.0.1:18026 biedt open, paid, failed, expired en canceled. De simulator stuurt een callback naar hooks.localhost en verwijst terug naar de winkel. Open laat de betaling in behandeling. Bewaar de betaallink om later een eindstatus te kiezen.
3. Controleer voorraad, order, factuur en klantmail. Vergelijk tijdens dezelfde sessie met `node scripts/check-payments.mjs testshop`. Vervang testshop door de lokale winkelslug. De opdracht toont verschillen en geeft bij afwijkingen exitcode 1. Ze wijzigt geen orders en start geen betaling.
4. Stop met Ctrl+C. De simulator bewaart betalingen in het geheugen. Na een herstart blijven orders bestaan, maar ontbreken eerdere referenties in de simulator. Rond open betalingen daarom eerst af.

## Automatische controle

Stop de dev-processen om poort 18026 en de buildmappen vrij te geven. Draai `npm run test:local` of na `npm run db:up` alleen `npm run test:isolation`. De isolatieproef bouwt beide apps en gebruikt tijdelijke databases voor twee winkels. De test doorloopt de betaalpagina en terugkeer via HTTP, zonder browserautomatisering. De tijdstippen van eerdere testorders worden verschoven om afzonderlijke aankopen binnen de bescherming tegen dubbel bestellen te testen.

De proef leest de berichten via de Mailpit-API, controleert Nederlandse en Engelse ordermail, logo, ontvangers en links en test de activering. Een ongeldig testdomein simuleert een mislukte eerste uitnodiging. De superadmintest controleert handmatig opnieuw versturen met een tijdelijk bestandspostvak. Unit-tests simuleren SMTP-uitval en time-outs en toetsen de limieten van vijf pogingen voor winkelmail en tien voor orderbevestigingen.

De betaalproef controleert ook een fout bedrag, een verkeerde valuta, een andere winkel, dubbele en late callbacks, een nieuwe betaalreferentie, een domeinwissel en een geblokkeerde winkel. Externe bezorging en echte betalingen vallen buiten deze proef.
