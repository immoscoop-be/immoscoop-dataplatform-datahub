---
number: K5.9
status: reviewed
minutes: 4
added: 2026-11-14
changed: 2026-12-09
gain: Je houdt de cijfers van een Lens actueel in Excel, en je weet wat te doen als zijn key stopt.
translatedFrom: 1f2e2a35dcce
---

# Why now

> Mijn Excel haalt sinds vanochtend niets nieuws meer op. Heeft iemand de data verwijderd?
> — Een collega van finance, bij de maandafsluiting

Hun werkmap haalt het resultaat van een Lens op met een Excel key, en die key stopte na zijn jaar. De data staat nog in Data Hub; Excel kan zich alleen niet meer aanmelden om ze op te halen.

Promise: hoe Excel het resultaat van een Lens ophaalt, en wat te doen als zijn key stopt.

# Core idea

Excel haalt het resultaat van een Lens op met je **Excel key**, een persoonlijke key die een jaar geldt: haalt Excel niets nieuws meer op, kijk dan eerst naar de key voor je aan de data twijfelt.

## Bij Immoscoop

Een Excel key is voor één Lens en één werkmap, en Excel meldt zich aan met Basis: je e-mailadres als gebruikersnaam en de key als wachtwoord. Het finance-team ververst de Lens Leads per source, week by week in zijn maandelijkse werkmap, via Power Query. Eén keer per maand krijgt zijn User het bericht "Je Excel key eindigt binnenkort", dat elke key opsomt die de maand erna eindigt. Die maakt op de pagina van de Lens een nieuwe key, met Open in Excel, geeft hem de naam van de werkmap, kopieert hem de enige keer dat Data Hub hem toont, en zet in de werkmap het adres van de bron op het adres van de nieuwe key en het wachtwoord op de nieuwe key; de volgende verversing werkt zoals voorheen. Excel krijgt de data van de Lens met zijn Parameters op hun standaardwaarden, bij elke verversing opnieuw berekend: nooit een afbeelding, nooit een Resource en nooit een query.

# Check your understanding

## Je werkmap ververst, maar haalt sinds vandaag niets nieuws meer op. Waar kijk je eerst?

- [ ] Of de Resource erachter verwijderd is
- [ ] Of je een nieuwe kopie van de werkmap nodig hebt
- [x] Of je Excel key gestopt is of ingetrokken: My page toont je keys, met wanneer elk het laatst gebruikt is en wanneer hij eindigt

Why: de key is hoe Excel zich aanmeldt, in jouw naam; stopt hij, dan haalt Excel niets meer op, terwijl de data in Data Hub niet veranderd is.

## Een collega vraagt je Excel key, zodat ook hun kopie van de werkmap werkt. Wat doe je?

- [ ] Hem in een privébericht sturen
- [ ] Hem in de gedeelde werkmap zetten, zodat iedereen hem kan gebruiken
- [x] Je collega op de pagina van de Lens een eigen key laten maken

Why: een Excel key meldt aan in de naam van zijn User, met wat die User mag zien en doen; een eigen key geeft je collega wat die mag zien, en stopt als die niet meer kan aanmelden.

## Kan je een hele Resource in Excel krijgen?

- [ ] Ja: met een Excel key kan je elke Resource laden
- [ ] Alleen door ze te exporteren uit Query
- [x] Nee: Excel krijgt het resultaat van een Lens, met zijn Parameters op hun standaardwaarden

Why: Data Hub kent geen exports; een Lens beantwoordt een vraag die terugkomt, en dat antwoord is wat Excel ververst.

# You can now

een Lens actueel houden in Excel met een eigen key, en vragen "is mijn key nog geldig?" voor je aan de data twijfelt.

## Where to next

- Next to it: K5.8
- Next to it: K5.10
- Apply: [Open je Excel keys](/me/keys) Bekijk je keys, wanneer elk het laatst gebruikt is en wanneer hij eindigt.
