# Fase 8 — Uitnodigingen en onboarding

## Lokaal van aanvraag naar publicatie

Start Docker. Voer bij een nieuwe checkout eerst `npm ci` uit vanuit de hoofdmap van on-storify. Gebruik voor het eerste beheerdersaccount de instructies uit [fase 5](FASE-5.md).

```sh
npm run db:seed
npm run dev
```

Start in een tweede terminal `npm run dev:install`. Herstart een al draaiende installatieworker om de nieuwe uitnodigingsstap te laden.

1. Open [Superadmin](http://admin.localhost:3001/webshops/nieuw). Maak een nieuwe testwinkel met een unieke slug en een testadres zoals eigenaar@example.test. Kies **Uitnodiging na installatie**.
2. Open [Uitnodigingen](http://admin.localhost:3001/uitnodigingen) nadat de winkel de status Inrichting heeft. Kies **Testmail openen** en daarna **Webshop activeren**. Zonder automatische uitnodiging kies je eerst **Uitnodigen**. Met **Opnieuw versturen** vervallen eerdere links.
3. Kies een wachtwoord van minimaal twaalf tekens. De eigenaar wordt aangemeld op het winkelsubdomein. De activatie werkt één keer en verloopt na 24 uur. Alleen de hash staat in de platformdatabase.
4. Vul bedrijfsnaam, beschrijving, logo en kleuren in. Kies de taal, valuta, verzendlanden en een tarief per land. Kies voor een volledig lokale proef betaling bij levering. Geef contactadres en adres voor bestelmeldingen op. Kies vervolgens een homepage en controleer de navigatie.
5. Met **Tussentijds opslaan** of de volgende stap bewaar je het concept per tenant. Na uitloggen log je weer in op het winkelsubdomein met het uitgenodigde adres en je eigen wachtwoord. Voor de slug atelier is dat [atelier.localhost:3000/login](http://atelier.localhost:3000/login).
6. Kies **Naar publicatiecontrole**. Bekijk de homepage via **Privévoorbeeld openen**. Bezoekers krijgen tijdens de inrichting een tijdelijke pagina en kunnen nog geen bestelling plaatsen.
7. Publiceer op het standaard subdomein of stel eerst een [geverifieerd klantdomein](FASE-7.md) in. Controleer het getoonde adres. Bij een wijziging in een ander venster moet je de controle vernieuwen. **Webshop publiceren** opent het primaire adres. Bij een andere host is voor de beheeromgeving een nieuwe login nodig.

## Afhandeling

- De installatie en de uitnodiging zijn aparte acties. Een mailfout laat de winkel in Inrichting. Controleer de activiteiten, herstel de oorzaak en verstuur de uitnodiging opnieuw.
- Het platform controleert de status, de eigenaar, de geldigheid van het token en de identiteit van de geselecteerde database. Het maakt uitsluitend de eerste beheerder aan. Een publiek registratieverzoek kan deze rol niet verkrijgen.
- Concepten staan in platform_settings onder een tenantgebonden sleutel. De definitieve instellingen komen via de bestaande wizard in de eigen winkeldatabase. Bij publicatie verwijdert het platform het concept, schrijft een auditregel en vernieuwt de storefront de winkelcache.
- Het lokale testpostvak staat in apps/platform/.local-mail. De afgeschermde weergave is alleen beschikbaar voor een lokale superadmin met een geldige uitnodiging. De bestanden bevatten de testlinks en zijn uitgesloten van Git. Deel ze niet.
- Voor latere externe verzending gebruikt alleen de platformapp PLATFORM_SMTP_URL met smtps en PLATFORM_MAIL_FROM. Beide apps gebruiken dezelfde interne DOMAIN_API_SECRET en PLATFORM_DOMAIN. De installatieworker heeft voor de externe platformaanroep ook deze laatste twee waarden nodig. De externe platformuitnodigingen zijn op 1 januari 2027 gecontroleerd. Beide winkels hebben een gebruikte uitnodiging, één beheerder en status actief. Zie [de controle in fase 6](FASE-6.md#externe-controle). Winkelmail blijft apart te testen.

## Controle

Stop de ontwikkelservers voor productiebuilds. Draai `npm run test:onboarding` na de lokale database-setup of `npm run test:local` voor de volledige reeks.

De [onboardingtest](../scripts/test-onboarding.mjs) gebruikt tijdelijke Docker-databases en beide lokale apps. De test controleert de link, afwijzing bij de verkeerde winkel, verlopen en ingetrokken tokens, eenmalig gebruik, hervatten na opnieuw aanmelden en de privépreview. Publicatie op het subdomein en op een lokaal gesimuleerd klantdomein zijn geslaagd. De test weigert publicatie bij een achterhaald adres. De [superadmintest](../scripts/test-admin.mjs) controleert handmatig uitnodigen, opnieuw versturen en het lokale postvak. De tijdelijke testmail en testdatabases worden na afloop opgeruimd.
