# Fase 7 — Domeinbeheer

## Lokale start

Gebruik de hoofdmap van on-storify. Start Docker en voer bij een nieuwe checkout eerst `npm ci` uit. Stop draaiende ontwikkelservers voordat je de lokale configuratie bijwerkt.

```sh
npm run db:seed
npm run dev
```

De setup voegt een gedeelde, willekeurige serversleutel toe aan beide lokale apps. Herstart beide apps na een wijziging. Voor een nieuw [superadminaccount](FASE-5.md) gebruik je eenmalig `npm run admin:local` in een privéterminal.

Open voor automatische controles een tweede terminal en draai `npm run dev:domains`. Dit controleert openstaande klantdomeinen iedere minuut. Met `npm run domains:check` controleer je ze eenmalig. Voor nieuwe winkels blijft de [installatieworker](FASE-6.md) apart beschikbaar.

## Zelf testen met Testshop demo

1. Open [Superadmin](http://admin.localhost:3001/webshops) en kies Testshop demo → Instellingen → Domeinen beheren. Je kunt ook het tabblad Domeinen gebruiken.
2. Voeg `winkel.demo.localhost` toe. Voeg `www.winkel.demo.localhost` alleen toe als je ook die host wilt testen. Elke naam heeft een eigen bewijs en status. Gebruik lokaal uitsluitend klantdomeinen die eindigen op `.demo.localhost`. Het gewone winkelsubdomein blijft bereikbaar.
3. Plak alleen de getoonde willekeurige TXT-waarde in het veld. Kies **TXT simuleren**, daarna **DNS simuleren** en **HTTPS simuleren**. Vernieuw de pagina om de laatste automatische controle te zien. Je browser gebruikt lokaal HTTP. De simulatie wijzigt geen DNS en verstrekt geen certificaat.
4. Maak het actieve domein primair. Open [de oude winkel-URL](http://testshop.localhost:3000/shop?ref=demo). Controleer het nieuwe adres, pad en de query. Controleer ook [de sitemap](http://winkel.demo.localhost:3000/sitemap.xml). Bij een andere host moet je opnieuw inloggen.
5. Verwijder het primaire klantdomein. De actieve subdomeinroute wordt eerst primair. Het verwijderde adres hoort nu 404 te geven. Bij opnieuw toevoegen moet de oude TXT-waarde worden geweigerd.
6. Test ook vanuit de winkel zelf. Met `npm run owner:local` in een privéterminal maak je eenmalig een geverifieerde beheerder voor uitsluitend de lokale Testshop demo in tenant_b_dev. Dit werkt zolang de geregistreerde eigenaar testshop@example.test is. Bestaande accounts worden niet overschreven. Bewaar het eenmalig getoonde wachtwoord, [log in](http://testshop.localhost:3000/login), voltooi zo nodig de winkelwizard en open [Instellingen → Domeinen](http://testshop.localhost:3000/admin/settings/domains).

## Routering en rechten

- De shopadmin controleert de sessie, rol en geverifieerde e-mail in de winkeldatabase. De server bepaalt de tenant uit de huidige host. De interne platform-API controleert de serversleutel en vergelijkt het e-mailadres met de geregistreerde eigenaar. Een medewerker met instellingsrechten krijgt hierdoor geen domeinbeheer.
- Een domein moet uniek zijn en mag geen gereserveerde platformhost zijn. De status loopt van pending via verification_required, dns_required en ssl_pending naar active. Bij error kan de controle worden herhaald. Na disabled blijft hergebruik geblokkeerd zolang ontkoppeling bij de provider niet is bevestigd. Bij een fout kies je **Ontkoppeling hervatten**.
- Publieke GET- en HEAD-verzoeken op aliassen krijgen een tijdelijke redirect zonder caching. Admin, API, verificatie en interne Next.js-paden blijven op de aangevraagde host. Het primaire domein bepaalt de winkel-URL voor metadata, canonical, sitemap, factuur, e-mail, herstel en checkout.
- Nieuwe Mollie-callbacks gebruiken de vaste hooks-host en het tenant-ID. De handler zoekt de betaling in die winkel op. Bestaande callbacks blijven werken op gekoppelde aliassen. Wacht bij oudere betalingen die nog naar een klantdomein verwijzen met ontkoppelen tot de verwerking is afgerond.

## Automatische tests

Stop de ontwikkelservers voor de builds. Draai `npm run test:domains` na de lokale database-setup of `npm run test:local` voor de complete reeks. De tests starten beide apps op loopback met tijdelijke databases, rollen en sessies. Zie [domeintests](../scripts/test-domains.mjs), [superadmintests](../scripts/test-admin.mjs) en [isolatietests](../scripts/test-isolation.mjs). De tests gebruiken een nagebootste Vercel API en voeren geen externe domeinwijzigingen uit.

## Externe controle

- [x] Controleer de superadmin en twee standaard winkelsubdomeinen via de externe installatie en onboarding.
- [x] Controleer de interne communicatie tussen de apps via de activatie en publicatie.

### Nog open voor een afzonderlijke Vercel-test

Gebruik uitsluitend testprojecten en een eigen testdomein. De lokale test bewijst geen werking van externe DNS, certificaten of Vercel-projectrechten.

- [ ] Inventariseer bestaande DNS- en mailrecords. Controleer de [wildcardconfiguratie](https://vercel.com/docs/platforms/multi-tenant-platforms/configuring-domains) en certificaatvalidatie. Koppel admin aan het platformproject en de wildcard en hooks aan het storefrontproject. Reserveer de apex voor de platformwebsite. Test de gereserveerde hosts en een extra winkelsubdomein zonder nieuwe deployment.
- [ ] Configureer op beide servers PLATFORM_DOMAIN zonder protocol en dezelfde geheime DOMAIN_API_SECRET van minimaal 32 willekeurige bytes. Stel uitsluitend op de platformserver DOMAIN_PROVIDER=vercel, VERCEL_TOKEN, VERCEL_TEAM_ID en VERCEL_STOREFRONT_PROJECT_ID in. Gebruik geen publieke omgevingsvariabelen voor sleutels.
- [ ] Test een apart apex- en www-adres. Publiceer eerst het unieke TXT-bewijs onder _on-storify per hostname. Controleer daarna de [Vercel-verificatie](https://vercel.com/docs/rest-api/projects/verify-project-domain), eventuele extra TXT-records en [projectspecifieke A- of CNAME-waarden](https://vercel.com/docs/rest-api/domains/get-a-domain-s-configuration). De eigenaar beheert de externe DNS. Controleer HTTPS apart.
- [ ] Plan de periodieke aanroep van `npm run domains:check -- --vercel` in een afgeschermde omgeving met PLATFORM_DOMAIN en DOMAIN_API_SECRET. Controleer ook de handmatige knop.
- [ ] Test de primaire wissel, betaalcallback, [verwijdering uit het project](https://vercel.com/docs/rest-api/projects/remove-a-domain-from-a-project) en herregistratie met een nieuw bewijs. Een al bestaande onbekende koppeling wordt niet overgenomen. Controleer bij een onduidelijke API-timeout eerst de projectregistratie voordat je handmatig ingrijpt.
