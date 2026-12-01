# Pinewood Island — afspraken

Hoe het project in elkaar zit (mappen, opstart, gameloop, code- en prestatieafspraken, tests): zie
[ARCHITECTURE.md](ARCHITECTURE.md). Hieronder de werkafspraken en de ontwerpafspraken die met de eigenaar zijn
gemaakt. Bij een nieuwe afspraak: hier bijwerken.

## Werkwijze

- Communiceer in het **Nederlands** (met de eigenaar, en in code-commentaar en docs).
- **Alles wat de speler ziet is Engels**: de website/app (titel, laadscherm, menu, Settings, knoppen, meldingen,
  kaart) en alles in de wereld (wegwijzers, winkel- en bedrijfsnamen, borden). Amerikaans waar het kan
  (Downtown, Sheriff's Office, Gas). Geen Nederlandse woorden in het spel; nieuwe teksten even nalopen.
- **Namen**: het spel en het eiland heten **Pinewood Island**; het stadje op het eiland heet **Pinewood**
  (welkomstbord, "Goodbye Pinewood"). Titel, menu en laadscherm zeggen Pinewood Island.
- Feedback komt in rondes (checklijstjes). Werk elk punt af, test, laat beelden zien en meld per punt kort wat er
  gedaan is en waarom.
- **Testen**: tijdens een ronde alleen de tests die bij de wijziging horen (`node run-all.mjs <naam>` in `tools/`,
  zie ARCHITECTURE.md) plus gerichte metingen; de volledige suite (`npm test`) één keer vóór "commit en push". Visuele wijzigingen laten zien met een voor/na-beeld.
- **Alleen committen en pushen als de eigenaar daarom vraagt** ("commit en push"); een akkoord geldt alleen voor
  wat op dat moment klaarstaat. Branch `main`. Regeleinden van bestaande bestanden behouden.
- De dev-server (127.0.0.1:8765) niet zelf (her)starten.
- **Structurele problemen** (iets klopt "niet altijd", zoals tekst die niet op borden past): niet alleen het
  genoemde geval oplossen, maar
  1. alle gevallen opsporen en meten (een audit in `tools/audits/`, waar nodig ook in de browser met echte
     weergave), en de oorzaak benoemen;
  2. de oplossing op één plek maken (een gedeelde functie) en alle bestaande gevallen daarop overzetten;
  3. de regels vastleggen in ARCHITECTURE.md (techniek) en hier (ontwerp);
  4. een test toevoegen die de regels bewaakt, zodat het niet terugkomt;
  5. met voor/na-beelden laten zien, ook van randgevallen (achterkant, van dichtbij, verstopt achter iets).
  Een audit moet bij elke run hetzelfde zeggen: willekeurig geplaatste dingen (geparkeerde auto's) niet laten
  meetellen of de plaatsing vastleggen.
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
- **Kleur van wegwijzers volgt de soort** (naar Amerikaans voorbeeld, `ROAD_SIGN_KINDS` in `world/scenery.js`):
  groen (`route`) voor wegen, plaatsen en richting (welkom, wegnamen, bruggen, de zagerij); bruin (`attraction`)
  voor recreatie en uitjes (kermis, meer en lodge, rondvluchten, boerderijen, uitkijkpunten, strand); blauw
  (`service`) voor voorzieningen (motel, politie, winkelcentrum, school; later tankstation, ziekenhuis). Elke
  wegwijzer moet een soort hebben. Witte letters en witte rand. Borden óp een bedrijf of attractie hebben hun eigen
  huisstijl en zijn geen wegwijzer.
- **Wegwijzers staan op vaste afstand van de weg** (rand van het bord 1,5 m van de rand van het asfalt) en nooit
  over een hek, in een gebouw of op een oprit: is de plek bezet, dan schuift het bord langs de weg op
  (`placeRoadSigns`, bewaakt door de bordtest).
- **Wegwijzers hebben één vaste maat** (2,0 x 1,0 m). Past de naam niet op één regel, dan gaat hij per woord over
  meer regels; pas als één woord te lang is, wordt de letter kleiner. Het bord groeit niet mee.
- **Geen dubbel naambord**: bij de ingang komt geen wegwijzer als de plek zelf al een naambord heeft dat je vanaf
  de weg leest (kermispoort, MOTEL-bord, PINEWOOD MALL-zuil, schoolbord, SHERIFF'S OFFICE op de gevel, PINEWOOD
  TIMBER op het kantoortje, MOOSE LAKE LODGE op het oprijdak). Een plek zonder eigen bord (boerderij, vliegveld) krijgt er wel een.
- **Bedrijfsnamen direct op het gebouw**, niet op een los wit bord; alleen op de kant die je vanaf de weg ziet.
- **Moose Lake Lodge** (`places/lodge.js`, gekozen ontwerp A1): klein hotel (~14 kamers, twee lagen), niet groter,
  zodat het niet misstaat. Veldsteen onderin, blokhout bovenin, groene schilddaken, in het midden een hoge A-gevel
  met glazen pui (lobby tot in de nok) en oprijdak met de naam en een elandgewei op de gevel; tegen de linker
  kopgevel een kanorek met drie kano's ondersteboven. Het voorplein is geen rechthoek: vier
  parkeervakken per kant direct langs de gevel (neus naar het gebouw, geen lege strook ertussen), een brede
  rijstrook ervoor, en een rond deel met de vuurplaats waar je helemaal omheen rijdt (rijbaan ~6,5 m breed), zodat
  je zonder steken een vak in draait. Een inrit van ~6 m naar de weg. Aan de weg
  een eigen bord met logo op twee palen (geen wegwijzer). Het meer ligt aan de overkant van de weg en speelt geen
  rol. Geen gekruiste dakspanten op de nok (oogden als losse puntjes); balkkoppen steken hooguit 0,2 m uit.
- **Logo's van bedrijven**: eenvoudige vlakke vormen met inktlijn, zoals de eerste logoronde (de verfijndere
  variant met schaduwtinten en boogtekst is afgewezen). De naam staat altijd helemaal op één ondergrond: niet half
  over de rand van een vlak, niet buiten het logo en niet achter een vorm. Lichte tekst op een kleurvlak krijgt een
  inktrand; donkere tekst op een lichte ondergrond niet. Gekozen (in `core/logos.js`): Pine Burger A (met tomaat en
  sla), Pine Coffee C, Mall B, Timber A, Air A, Piney's A, Moose Lake Lodge M2 (eland in profiel bij zonsondergang, alles binnen het rondje); Garden Center, Cinema, Motel, Fresh Fish en Fair
  hebben nog geen logo (keuze uit de nieuwe ronde D/E/F volgt).
- **Tekst op borden past altijd**: via `fitText`/`fitLines` (`core/sign-text.js`), canvas in de verhouding van het
  bord, namen minstens 0,14 m hoog, niets voor de tekst. Te lang: over meer regels, of het bord (geen wegwijzer)
  groter, of de tekst korter. Regels in
  ARCHITECTURE.md, bewaakt door de bordtest.

## Downtown Pinewood

- **Stratenplan** (`world/town-plan.js`): Main Street (z 110) en Elm Street (z 142) dwars, van Oak Street tot Cedar
  Street; Oak en Maple Street van de meerweg tot Elm Street, Lake Avenue en Cedar Street naar de valleiweg. Geen
  straat langs de rivier. Zebrapaden alleen op de as van het plein (over de meerweg naar de pier en over Main Street).
- **De westkant aan de rivier**: de rivier (Meadow Brook en Pond Creek, van de zee tot de Bear River) houdt zijn
  eigen loop (niet extra laten slingeren; afgewezen), met rustige natuurlijke variatie: ±15% in breedte en hooguit
  een paar meter in ligging, over lange stukken (geen toeval, geen rafels). Bruggen overspannen het water plus ~2,5 m
  aan elke kant (pijlers in het water, landhoofden op de oever, alle bogen zichtbaar; de oever niet afgraven om bogen
  vrij te maken, dan is de brug te lang); de lengte volgt altijd uit de plaatselijke breedte van de rivier. De rode hangbrug is een landmark en werkt
  anders: torens op de oever net voorbij de waterlijn (al het water onder de hoofdoverspanning), zijoverspanningen
  ~0,3 x de hoofdoverspanning over het land (nu ~78 m); niet inkorten tot de stenen-brugregel. De torens zijn
  bewust hoog: 15 m boven het dek (kabel die ~0,29 van de hoofdoverspanning doorhangt), gekozen na vergelijking in het
  spel; 10-11 m was minder mooi, 17-20 m te hoog. Rivieren waaieren bij zee uit als een trompet, met
  ronde hoeken waar de oever het strand raakt (geen scherpe punten). Een gladde
  waterlijn; door hoger land mag de oever steiler oplopen (een verhoogde oever is goed), maar zonder trede verder van
  het water; geen ondergelopen plekken; alleen bij de monding en de Bear River loopt hij uit. De oever is groen en groeit
  natuurlijk (wild bos en struiken, geen pad langs het water). Op de westrand een oud loftgebouw aan de meerweg en drie oude winkelpanden; Mill Plaza in het verlengde van
  Main Street en zo breed als Main Street (het raster blijft symmetrisch), tussen die winkels en de brouwerij in
  de oude fabriek: een fontein op de as, links en rechts twee bomen in een rij, bankjes, een terras met parasols voor
  de koffiezaak en een bloembak aan de rivierkant; geen lichtslingers. Achter de brouwerij een moderner kantoor
  (nieuwbouw in baksteen) aan Oak Street: oud en nieuw gemengd. Panden in een blok sluiten op elkaar aan (geen
  kieren). Elm park is natuurlijk: bomen en struiken in onregelmatige groepjes, één slingerend pad dat haaks op de
  stoep aansluit, ruim van een stoephoek (nooit langs of over een stoep). Daarachter Elm park tot de valleiweg, met één pad van de
  brouwerij naar Lake Avenue en het elandbeeld op een rond pleintje ten zuidwesten van het pad.
- **Straten even breed als op de rest van het eiland** (9,6 m, 2 x 4,8 m) met dezelfde markering (witte kantlijn,
  gestreepte gele middenlijn); het voelt als één wegennet. **De stoep is overal even breed** (3 m).
- **Stoepen lopen overal door**: elk blok loopt van stoeprand tot stoeprand met stoep rondom; geen gras- of
  asfaltstrook tussen blok en straat. Geen parkeerstroken langs de straten en geen parkeerterreinen bij kantoren.
- **Panden langs alle straatkanten, uniform per blok** (`fillLot`): ook aan de zijstraten gevels, hoekpanden met
  ramen in de zijgevel. Per rij gelijke breedtes (5-7 m), dezelfde rooilijn en dezelfde hoogte (Main Street 3 lagen,
  zijstraten 2, stadshuizen 3). Variatieregel: buren verschillen in kleur en kop (kroonlijst, borstwering, fronton,
  puntgevel); bewaakt door de downtown-test en de audit.
- **Geen dode achterkanten**: een pand waarvan je de achterkant ziet (geen buurpand erachter) krijgt ramen per
  verdieping, een achterdeur met lampje en vuilnisbakken (`backFacade`); rug aan rug blijft dicht.
- **Lantaarns** (één model: gegoten voet, slanke paal, zeskantige lantaarn met kap): op elke hoek van elk blok en
  halverwege zijden langer dan 24 m (hooguit 16 m uit elkaar); twee brandkranen per blok op tegenover elkaar
  liggende hoeken.
- **Wijken**: Town Hall Square (het stadhuis A alleen in zijn blok), Main Street (losse winkelpanden A, geen
  passage), de westkant (zie boven), Business (stadshotel A, kantoren en appartementen door elkaar; volgt de schuine
  rand van de bioscoop), Elm Street (aan beide kanten stadshuizen, winkels en appartementen tot aan de stoep, geen
  voortuinen), Lake Park (pier met roeiboten, Lakewalk, kerstboom naast de as, muziekkapel B met koperen koepel,
  ijskiosk A van Piney's), Elm park.
- **Business is één geheel**: gekozen kantoren 16 (nieuwbouw in baksteen: grote ramen met diepe neggen, glazen
  winkelpui, plat dak), 17 (oud bakstenen pand met een terugliggende glazen opbouw en daktuin) en 3 (de hoektoren,
  één keer, aan het eind van Main Street waar de straat naar Cedar Street afbuigt, zodat je de toren door heel
  Main Street ziet; de toren staat binnen de gevel). Het oostelijkste blok loopt door tot vlak bij de valleiweg. Regels: gedeelde stenen voet en kroonlijsten op
  3, 4 of 5 lagen; rode en bruine baksteen, lichte steen, crème lijsten, glas; bij Main Street lager, richting de
  bioscoop hoger (tot 6 lagen). Panden 6-12 m breed, niet diep (7-10 m).
- **Wonen**: brownstone-rijtjeshuizen (A, stoep-trapje met leuningen, erker over twee lagen, kroonlijst of
  mansardedakje) aan Elm Street; appartementen met brandtrap en watertoren (B) op de hoeken.
- **Lake Park**: de kerstboom op een ronde bestrating die de helling volgt (geen verhoogd plateau); de muziekkapel
  met het trapje naar het middenpad en een recht pad ernaartoe (geen bankjes ervoor); een opening in de leuning van de
  Lakewalk bij de pier; geen lantaarns op de pier. **Elm park**: het pad blijft overal ~4 m van de stoepen en uit de
  aanloop naar de valleiweg (geen hobbels), twee bankjes langs het rechte stuk aan de buitenkant van de bocht,
  evenwijdig aan het pad en ernaar toe gedraaid, bloemperken aan weerszijden van de ingang.
- **Town Hall Square**: het stadhuis tegen de achterrand aan Main Street, een bestraat voorplein zo breed als het
  stadhuis van het zebrapad naar de trap, aan weerszijden een gazon met een rij bomen en een bankje, lage bloembakken
  langs het voorplein, vlaggenmasten naast de trap. Geen kruisende paden.
- **Maten passen bij elkaar**: begane grond ~4 m, verdiepingen 3,2-3,4 m, deuren 2,1-2,8 m (zoals op de rest van
  het eiland); hoogte loopt op van de oude winkels (8-9 m) via Main Street (7-14 m) naar Business (14-21 m); alleen
  stadhuistoren, hoektoren en schoorsteen steken erboven uit. Panden niet verkleinen om ze lager te maken: kies
  panden die van zichzelf passen (pitch ronde 9). **Stadhuis A** (gekozen): twee lagen rode baksteen met witte
  lijsten, leien schilddak en een houten koepeltje met klok, romp 7,4 m (op de Downtown-maat: deur ~2,6 m, ramen ~1,55 m), top ~15,5 m.
  Meten: `tools/audits/proportions.mjs` (deur, raam en verdieping per gebouw op het hele eiland). Lantaarns 4,3 m. Controle: `tools/audits/scale.mjs`.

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
- **Soepel bewegen**: een dier dat ergens niet heen kan, loopt eromheen (één kant kiezen en vasthouden) of blijft
  staan; het draait nooit op de plek of trilt heen en weer. Het lijf draait zacht bij naar waar het loopt. Bewaakt
  door `tools/tests/animal-motion.test.mjs` (draaisnelheid, schokken, omslagen).
- **Dieren merken het vliegtuig**: in de lucht kijken ze naar het vliegtuig (niet naar de geparkeerde auto), laag
  overvliegen laat ze schrikken, hoog niet (`threat` in `player/state.js`).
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
- **Mobiel (aanraakscherm)**: één vaste indeling zonder overlap (zie `styles.css`, blok MOBIEL): linksboven de
  Settings-knop en de minikaart (tik = grote kaart), midden boven meldingen, rechtsboven sterren en snelheid,
  linksonder claxon en sturen, rechtsonder (vliegen) drift, rem en gas. Alle instellingen staan in het
  Settings-paneel, niet als losse knoppen op het scherm. Alle aanraakknoppen hebben één stijl (`.tc-btn`: afgerond
  vierkant, inktrand, crème) in twee maten (`--tc-big`, `--tc-small`); alleen de pedalen hebben een kleur.
- **Verkeer rijdt soepel en volgens de regels**: rechts rijden; afslaan en keren altijd via een vloeiende bocht
  (nooit een sprong of een draai in één beeld); vóór een bocht op tijd afremmen (ook voor scherpe stukken weg);
  niet afslaan als er iets op het kruispunt staat. Bewaakt door `tools/tests/traffic-motion.test.mjs`.
- **Doorduwen (cascade)**: wat geduwd wordt, duwt op zijn beurt wat het raakt. Een geduwde of wegglijdende auto
  duwt de volgende mee en geeft zijn vaart door (naar gewicht); auto's eindigen nooit in elkaar. Een wegvliegend
  los object gooit andere losse objecten om. Auto's botsen met hun echte, langwerpige vorm (auto's in
  naastgelegen vakken raken elkaar niet). Bewaakt door `tools/tests/cascade.test.mjs`.
