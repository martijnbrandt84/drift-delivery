# Pinewood Island — afspraken

Hoe het project in elkaar zit (mappen, opstart, gameloop, code- en prestatieafspraken, tests): zie
[ARCHITECTURE.md](ARCHITECTURE.md). Hieronder de werkafspraken en de ontwerpafspraken die met de eigenaar zijn
gemaakt. Bij een nieuwe afspraak: hier bijwerken.

## Werkwijze

- Communiceer in het **Nederlands**; teksten in het spel zelf zijn Engels.
- Feedback komt in rondes (checklijstjes). Werk elk punt af, test, laat beelden zien en meld per punt kort wat er
  gedaan is en waarom.
- **Testen**: elke wijziging headless controleren met `npm test` in `tools/` (zie ARCHITECTURE.md), plus gerichte
  metingen. Visuele wijzigingen laten zien met een voor/na-beeld.
- **Alleen committen en pushen als de eigenaar daarom vraagt** ("commit en push"); een akkoord geldt alleen voor
  wat op dat moment klaarstaat. Branch `main`. Regeleinden van bestaande bestanden behouden.
- De dev-server (127.0.0.1:8765) niet zelf (her)starten.
- Na grotere wijzigingen: `npm run audit` (lijndikte, ontbrekende lijnen, kosten) en `node audits/frame-time.mjs`.

## Stijl

- Eigen cartoonstijl: ronde toonvormen, harde toonvlakken, warme inktlijn (#2a1810), crème (0xf7ead9) voor lichte
  vlakken. Geen totaal andere vormtaal; oude onderdelen mogen beter, maar binnen de stijl.
- **Omlijning overal gelijk naar maat** (huisregel en werkwijze in ARCHITECTURE.md). Losse voorwerpen waarvan je
  de rand tegen de achtergrond ziet, krijgen altijd een lijn; ook lampjes, glas (donkere rand) en vlaggen.
- **Licht komt uit de bron**: lichtbundels beginnen met de breedte van de lamp of lantaarn, nooit in een punt.
- **Stenen boogbruggen**: klassiek: stenen gevel tussen dek en boog, een ring van lichte losse boogstenen met
  sluitsteen die het dek raakt, een paar losse stenen in de gevel, donker gewelf eronder. Geen egaal massief
  blok (afgewezen). Alle bogen beginnen op dezelfde hoogte net boven het water, sluiten op de pijlers op elkaar
  aan en volgen de bocht van de brug. Pijlerpunten stoppen net boven de aanzet met een afdeksteen.
- **Licht uit de bron**: ook de echte lichtbron (spotlight) zit in de koplampen, niet erboven (anders een lichtvlek
  op de eigen motorkap).
- **Geen kleine teksten**: alleen opschriften die vanaf de normale camera leesbaar zijn (grofweg ≥ 0,3 m op een
  voertuig, zoals TAXI, SCHOOL BUS, bedrijfsnamen). Geen stickers, telefoonnummers, deurteksten of menuregels;
  vervang door een beeld of laat weg.

## Dieren

- **Aantallen naar voorkomen**: eekhoorn 24, eend 12, hert 12, kalkoen 12 (3 groepjes van 4), meeuwen ~44 in
  6 kolonies langs de kust, kip 8 (Pinewood Farm), wasbeer 5, vos 4, bever 3 (aan het water), zwaan 2 (een paar),
  arend 2 (een paar), beer 2 en eland 2 (zeldzaam), koeien op Sunny Acres, reigers langs het meer. Niet op
  percelen waar ze niet horen.
- **Elke soort reageert op eigen wijze bij aanrijden** (`KNOCK_STYLE` + gedrag): kalkoen/kip fladderen op,
  vos/wasbeer/bever/eekhoorn maken een koprol, hert valt om en springt weg, eland wordt boos en stampt, beer gaat
  op zijn achterpoten en valt aan, koe wankelt en schopt. Gewicht (`ANIMAL_MASS`) bepaalt hoe ver en hoeveel de
  auto afremt. Je rijdt nergens doorheen: zware dieren duw je voor je uit, kleine krijgen een echte stoot.
- **Huisstijl zoogdieren**: ronde lijven (ook de koe), stevige poten, tweekleurige vacht (donkere rug, lichte
  buik), lichte snuit; kopbreedte ~0,25-0,3 van de lichaamslengte. Neus naar het dier (hartvorm vos, wasbeer,
  beer, hert; rond bever en eekhoorn; eland neusgaten; koe roze snoet). Voeten zwart waar het hoort (sokken vos,
  handjes wasbeer, hoeven hert/eland/koe, voeten bever), beer bruine poten. De beer is een Amerikaanse zwarte beer.
  Koeienkop uit één langgerekte vorm, vlekken als textuur.
- **Ogen**: comic-ogen voor alle dieren — ronde witte oogbol met zwarte pupil, géén lichtpuntje. Regels in
  `EYE_RULES` (animal-kit): ogen raken elkaar nooit, niet te ver opzij, boven het midden van de kop, pupil kijkt
  in de looprichting, nooit naar binnen of omlaag. Nieuwe dieren: `addEyes` met `name` en `headW`/`onto`, daarna
  `eyeReport` nakijken. Uitzondering: de orka (de witte oogvlek is het oog; klein zwart oogje ervoor).
- **Beweging**: gewrichten buigen alleen de echte kant op; hert, eland, koe en vos hebben poten in drie delen met
  heup/schouder (`animalLeg`, stance hoof/digi); beer, wasbeer en bever eenvoudige poten in twee delen. Liggen per
  type (hert/eland/koe 'tuck', beer 'sphinx', vos 'loaf'; wasbeer en bever gaan niet liggen). Looppatronen in
  `GAITS` (stap in vier tellen; rennen per soort). Gangen controleren met een beeldreeks over een hele pas.
- **Vogels** (`bird-kit.js`): ogen altijd met `onto` op de kopvorm; staarten uit het lijf zelf; geen losse donkere
  vleugelpunten (ook niet bij arend en reiger); vleugels nooit spiegelen met negatieve schaal. Maten: kalkoen
  ~1,3 m, kip ~0,7, zwaan ~1,5 m, reiger ~1,6 (kleiner dan het hert), zeearend spanwijdte ~3,4 m; eenden en
  zwanen half in het water.
- Elk dier van drie kanten bekijken (opzij, schuin van voren, close-up) en naast de andere dieren op echte maat.

## Bos en landschap

- **Bos natuurlijk en per gebied verschillend**: het noordwesten (berg, Timber Trail, zagerij) dicht bos, oost en
  zuid open boerenland/kust, rond het dorp open, rond het tuincentrum mag het dicht. Dichtheid per gebied in
  `FOREST_CHARACTER` (`world/island-scenery.js`); plant met `plantForestPatch`, nooit rijen of ringen langs
  perceelgrenzen; bosrand langs een perceel grillig met `edgeWobble`. Heggen altijd via `createHedgeRun`
  (plat te rijden).
- **Bomen**: zuinig met driehoeken vanwege de aantallen. Herfstkleuren behouden. (De boomvernieuwing staat op
  pauze; eerdere richtingen zijn afgewezen.)

## Inritten

- **Vaste breedtes, geen uitzonderingen** (`drivewayHalfWidth` in `world/water-lots.js`): 5,0 m woonhuizen,
  blokhutten en de villa; 6,8 m alle publieke bestemmingen en boerderijen; 8,8 m alleen mall en zagerij.
- **Vrij van objecten**: de inrit komt uit op het plein/erf zonder iets te raken; verschuif zo nodig met
  `drivewayLX` en verplaats spullen.
- **Naadloos**: monding tussen berm en asfalt, nooit gras erdoor, symmetrische trechter; grindopritten in de kleur
  van het erf (`DRIVEWAY_COLOR`).

## Voertuigen en spel

- Geparkeerde auto's horen in parkeervakken, nooit op de rijbaan (de test controleert dat).
- Elk voertuig heeft werkende ruitenwissers (bij regen en sneeuw), koplampbundels vanuit de koplampen, en een
  achteruitsnelheid van hooguit 40% van zijn topsnelheid.
- Lading past in de laadbak (een ladder mag achter uitsteken).
