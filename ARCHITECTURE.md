# Pinewood Island — architectuur

Een Three.js-spel zonder build-stap: `index.html` laadt `js/main.js` als ES-module, `three` komt via de importmap
(three@0.160.0 van unpkg). Alle code en commentaar zijn in het Nederlands; teksten in het spel zelf zijn Engels.

## Mappen

```
index.html, styles.css     pagina, HUD, menu en laadscherm
js/
  main.js                  opstart + gameloop (dun: roept de onderdelen hieronder aan)
  core/                    basis: scène en materialen, lijnen, vastzetten, geluid, effecten, UI, HUD, minimap
  world/                   terrein, landschap, wegen, rijoppervlak, water en percelen, vegetatie, props, sfeer
  places/                  plekken: dorp (town-*.js), mall, diner, cinema, villa, kavels, boerderij, tuincentrum,
                           school, pier, Moose Lake Lodge (lodge.js), kermis/zagerij/uitkijktoren
                           (attractions.js), dorpsdetails
  seasons/                 herfst (pompoenen, bladhopen) en winter (sneeuw, ijs, kerst)
  vehicles/                voertuigen (vehicle-kit, cars, trucks), verkeer, parkeren, politie, achtervolging,
                           race, oogst, bezorgen, politieachtervolging (pursuit), vliegtuig
  wildlife/                gedeelde sets (animal-kit, bird-kit), dieren, vogels, orka's, aanrijden van dieren
  physics/                 botsranden en sloop (demolition), aanrijden (impacts), stammenstapels
  player/                  spelstatus (state), rijden, vliegen, besturing, camera, gezocht-niveau, terugzetten
tools/                     headless tests en audits (Node), zie onderaan
```

Grote bestanden zijn verzamelmodules die hun delen doorgeven: `places/town.js` (town-kit, town-center, mall,
diner, cinema, villa, rural-homes) en `vehicles/vehicles.js` (vehicle-kit, cars, trucks). Andere modules
importeren gewoon uit `town.js` of `vehicles.js`.

## Opstart

1. **Wereld opbouwen bij import.** `main.js` importeert de modules in een vaste volgorde; veel modules bouwen hun
   deel van de wereld op zodra ze geladen worden. **De volgorde telt**: latere onderdelen maken ruimte vrij in
   eerder geplaatste begroeiing, en het dorp, de mall en de kavels worden in die volgorde neergezet. Nieuwe
   modules met opbouw voeg je toe op de plek waar ze logisch horen, niet zomaar bovenaan.
2. **Speler en spel neerzetten** (`main.js`, na de imports): bebouwde zones vrijmaken, de Woody neerzetten,
   politie, kampvuur, parkeervakken vullen, verkeersroutes, lichten, knoppen en toetsen, camera.
3. **Samenvoegen en vastzetten**: vaste carrosseriedelen per voertuig samenvoegen (`mergeVehicleBody`), alles wat
   stilstaat vastzetten (`core/static.js`), de kaart bakken en daarna de stilstaande onderdelen per vak
   samenvoegen (`core/merge-static.js`). Zie Prestaties.
4. **Gameloop** (`animate` in `main.js`), per beeld in deze volgorde: rijden of vliegen → hint onderin → dieren →
   verkeer → sfeer bij voertuigen → politiepatrouille → achtervolging → dashboard en geluid → botsreacties →
   omgereden objecten → sfeer (weer, deeltjes, water) → toeterringen → camera → kaart → tekenen.

## Gedeelde status

`player/state.js` heeft `game` (het voertuig van de speler, score, gezocht-niveau, politie aan/uit),
`carState` (snelheid, richting, gas) en `keys` (ingedrukte toetsen). Andere modules lezen en schrijven via deze
objecten, nooit via losse globale variabelen. Het voertuig van de speler is altijd `game.playerVeh` (het wisselt
bij overstappen).

## Afspraken voor code

- **Geen importkringen.** Een module die iets opbouwt mag niet afhangen van een module die later wordt geladen.
  Gedeelde bouwstenen staan in een `*-kit.js` (town-kit, vehicle-kit, animal-kit, bird-kit).
- **Opbouw vs. bijwerken.** Opbouw gebeurt bij import of in een `init…()`-functie; per beeld bijwerken in een
  `update…(dt, …)`-functie die `main.js` aanroept.
- **Botsen.** Vaste dingen (gebouwen, muren, palen) als cirkel in `hardColliders` (`physics/demolition.js`).
  Omver te rijden dingen via `registerDestructible` (gewicht in `OBJECT_MASS`). Aanrijden voor iedereen (speler,
  verkeer, politie, vliegtuig) loopt via `physics/impacts.js`. Iets dat wegglijdt of wegvliegt mag niet door een
  gebouw: `blockByColliders`. Doorduwen gebeurt op één plek in `physics/impacts.js`: `resolveVehicleContacts`
  (auto's als capsule: geduwd of glijdend duwt de volgende mee en geeft vaart door, elk beeld na
  `updateVehicleBumps`) en `knockOnFromObject` (een wegvliegend object raakt andere objecten en geparkeerde
  auto's). Nieuwe soorten bewegende dingen sluiten daarop aan in plaats van een eigen botsing te schrijven.
- **Downtown** (`world/town-plan.js`, `places/downtown*.js`). Eén bron voor het stratenplan: straten (hartlijn,
  halve breedte), blokken (veelhoek van stoeprand tot stoeprand), plateau, parkzones. `roads.js` maakt er de
  straten van, `terrain.js` het vlakke plateau, `drive-surface.js` de stoephoogte (`townBlockAt` → `PAVE_Y`, vóór de
  weg), `props.js` houdt er wild bos uit (`TOWN_BOUNDS`, `TOWN_PARK_ZONES`). Gebouwen staan op de kavel
  (`insetPoly(blok, WALK)`), voorgevel naar +z, oorsprong midden onder de voorgevel (`downtown-kit.js`); botsranden
  via `rectColliders`. Straatmeubilair altijd via `placeStreetFurniture`. Dorpskruispunten staan in `INTERSECTIONS`
  met `town: true` (geen ronde asfaltschijf). `tools/tests/downtown.test.mjs` bewaakt de regels.
  **Panden (herziening december 2026)**, per soort een eigen bestand met gedeelde onderdelen: `downtown-shops.js`
  (winkelpand `buildStreetShop`: stalen pui `shopFront`, effen luifel `flatAwning`, uithangbord `bladeSign`, kop
  kroonlijst/borstwering/boogramen, hoekpand `corner: { side, type: 'square' | 'chamfer' | 'wrap' }`, gevel `wall: 'brick' | 'siding' | 'stucco'`,
  nieuw pand `kind: 'new'`; de downtown-test eist hooguit 60% baksteen en één afgeschuinde hoek per blok),
  `downtown-street.js` (straatbomen, bankjes, fietsenrekken, krantenbakken, brievenbus, plantenbakken: `dressBlock`),
  `downtown-homes.js` (rijtjeshuis `buildRowHouse`, ELM COURT, de rij `elmRow`), `downtown-business.js` (hotel in
  twee delen, CEDAR & PINE, LAKESIDE BANK), `downtown-west.js` (Mill Lofts, The Knitting Mill `buildKnittingMill`) en
  `downtown-hall.js` (het stadhuis `buildCourthouse`, met de klok). `downtown.js` zet ze per blok neer
  (`mainStreetRow`, `elmStreetRow`, de Business- en westblokken) en vult `facadeRows` voor de variatieregel.
  **Camera**: hoge panden (3-4 lagen) alleen midden in een blok; staat zo'n pand toch in de zwaai van de camera in een
  bocht (de rijen aan Elm Street hebben overal een zijstraat tegenover zich), dan ligt de bovenste laag terug met een
  dakterras ervoor (ELM COURT, CEDAR & PINE). Meten: `node audits/camera-occlusion.mjs` (de volgcamera van
  `player/camera.js`, dezelfde maten via `CHASE_CAM`, over elke straat in beide richtingen en door elke bocht; per route het deel van de rijtijd dat
  de auto verstopt zit en door welk pand; proeven met `--cap`, `--corner`, `--camy`, `--camb`), bewaakt door
  `tools/tests/camera.test.mjs` (hooguit 0,5% van de rijtijd, geen route boven 5%; ~90 s).
  **Grond onder de blokken**: binnen een blok en in een strook van `TOWN_WALL_STRIP` (3,2 m, iets meer dan de
  diagonaal van een terreinvak van 2,15 m) erachter komt het terrein nooit boven de stoep (`townGroundIsLow`, gebruikt
  in `getRawTerrainHeight`); onder een straat op dorpshoogte blijft het terrein ongemoeid, onder een hoger liggende weg
  (de valleiweg) gaat het in de strook mee omlaag en vervalt daar de berm. Waar het land of de weg achter de strook
  hoger ligt dan de stoep, bouwt `townRetainingWalls` (`downtown.js`) een keermuur op de rand van het blok: stenen
  muur, crème deklijst en een grastalud tot het terrein of de weg, in stukken van 1 m. Ligt er binnen 9 m een weg,
  dan ligt het gras van de muur tot de weg op de hoogte van de weg (geen grasvlakken op wisselende hoogte) en is het
  berijdbaar (`walkways`, per stuk met dezelfde hoogte en breedte). Een blok met `slope: true`
  (`TOWN_BLOCKS`, nu Business zuidoost) krijgt geen muur maar alleen een grastalud: een schuin vlak van de rand van de
  stoep tot waar het land de stoephoogte haalt. Meten:
  `node audits/ground-sink.mjs` (bestrating en losse voorwerpen tegen het terrein; bij een haag telt de bovenkant
  `topY`, want een haag met een strakke bovenkant loopt bewust onder de grond door, zoals de voorhaag van de villa).
  Alle panden gaan via `place()` (grondvlak in `footprints`): daarna krijgen vrije achterkanten een achtergevel
  (`finishBacks`, `userData.addBack` in de bouwfuncties).
- **Rivieroevers** (`world/terrain.js`, `getRiverEdge` in `world/roads.js`): alle rivieren (`PROFILED_RIVERS`: de zuidelijke rivier, de Bear River, Meadow Brook en Pond Creek, elk met hun eigen breedte)
  krijgen één vast dwarsprofiel op de exacte afstand tot de oever (lijnstukken, geen losse punten): de waterlijn ligt
  precies op de rand, een vaste bodem, een smalle flauwe strook langs het water met daarachter een oever die in 7 m vloeiend overgaat in het land (in hoog land steiler, zonder trede), en droog land ernaast (in laag land een lage oeverwal tot 1,2 m, zodat de zandstrook overal even smal is) behalve waar ander
  water begint (zee, meer); onder bruggen blijft het terrein onder het brugdek. Zo is de rivier zo breed als bedoeld, wat het land of het dorp er ook omheen doet. De bedoelde breedte en
  ligging variëren rustig (`naturalizeRiver` in `roads.js`, vast patroon, niet bij de vaste bruggen en uiteinden).
  Bruggen: water plus `BRIDGE_BANK` (2,5 m) per kant langs de weg, ook bij schuine kruisingen, voor
  alle bruggen uit de plaatselijke rivierbreedte: de bruggen van de meerweg en de valleiweg via `fitBridgeToRiver`
  (daarom worden de rivieren in `roads.js` vóór de weghoogtes gemaakt, vanaf het brugpunt op de weglijn), de andere
  wegen in `buildRoadProfile`. Hangbruggen: `SUSPENSION_TOWER_BANK`, `SUSPENSION_SIDE` en `SUSPENSION_SAG`
  (torenhoogte), torenplek `towerFrac` (`node audits/bridges.mjs --suspension`). Bogen zichtbaar: `node audits/bridges.mjs --arches` (zichtbaar deel per boog,
  test ≥ 85%). Monding: `estuary` in `naturalizeRiver`; ronde hoeken in `terrain.js` met een zachte
  minimum van de afstand tot de oever en tot de echte waterlijn van de zee (`getShoreOffset`), straal naar de
  rivierbreedte. Meten: `node audits/bridges.mjs`.
  Maatvoering van gebouwen meten: `node audits/proportions.mjs`. Rivieren meten: `node audits/river.mjs`; bewaakt door `tools/tests/river.test.mjs` (breedte 92-112% van de bedoelde breedte, gelijk aan beide
  kanten, bruggen met 1,5-5 m per kant, bogen zichtbaar).
- **Verkeer** (`vehicles/traffic.js`): elke afslag en elke keerbeweging is een bocht (`startTurnPath`, een
  Bézier-kromme met snelheid naar de scherpste plek, `MAX_YAW_RATE`); het verkeer kijkt vooruit (`tv.plan`) en
  remt af voor kruispunten, het eind van de weg en scherpe stukken. Nooit `dir` of de rijbaan in één beeld
  omdraaien.
- **Minigames over het wegennet**: het wegennet als graaf staat op één plek (`world/road-graph.js`: knopen om de
  ~3 m, `nearestNode`, `shortestFrom` (Dijkstra), `pathTo`), de lichtgroene pijlenstrook op de weg ook
  (`vehicles/route-guide.js`, `createRouteGuide()`). Bezorgen (`delivery.js`) en de politieachtervolging
  (`pursuit.js`) gebruiken ze allebei. De vluchtauto rijdt over een afgeronde lijn door de graaf met een
  snelheidsprofiel (bochten, afremmen), plant vooruit zonder te keren en staat tijdelijk in `extraVehicles`
  (`traffic.js`) zodat het verkeer ervoor stopt. Bewaakt door `tests/minigames.test.mjs`.
- **Omlijning op hoeken.** De lijn is een opgeblazen kopie van de vorm (`buildInflatedOutlineGeo`). Hoekpunten
  op dezelfde plek schuiven samen langs het gemiddelde van hun vlakrichtingen, zo lang dat elk vlak de volle dikte
  opschuift (verstek); zo valt de lijn op blokhoeken en cilinderranden niet open. Scherpe punten (vlakken meer dan
  60 graden uit het gemiddelde: kegeltop, grasspriet, vleugel) schuiven langs hun eigen normaal. Meten met
  `node audits/outline-corners.mjs`, bewaakt door `tests/outline-corners.test.mjs`. Waar twee losse vormen in elkaar
  steken komt geen lijn: dat hoort bij deze aanpak.
- **Omlijning (lijndikte).** Huisregel: dikte ≈ 0,03 × maat^0,45 m (`outlineFor(maat)` in `core/scene-setup.js`),
  minimaal 0,006, hooguit ~0,055; dieren schalen mee via `outlineK`, ogen hebben bewust een dunne lijn.
  Een vorm eerst op maat maken (`geo.scale(...)`) en dán omlijnen (`createOutlinedMesh`), anders rekt de lijn
  mee; na een ongelijke `mesh.scale.set` gebruik je `bakeOutlineScale`. Losse onderdelen die met
  `new THREE.Mesh` gemaakt zijn krijgen een lijn met `addOutline(mesh, dikte)`. Ook lampjes en lichtgevende
  delen krijgen een lijn. Platte vlakken kunnen geen gewone lijn krijgen: glas en ramen krijgen een donkere rand
  met `addFrameOutline(mesh)`, vlaggen krijgen een kleine dikte (± 2-3 cm) en dan een lijn. Een bewuste uitzondering krijgt
  een commentaar `// lijn-audit: <reden>` op de regel.
- **Tekst op borden** (`core/sign-text.js`). Alle tekst op een canvas gaat via `fitText` (één regel) of
  `fitLines` (meerdere regels); nooit zelf `ctx.fillText` met een vaste lettergrootte. Regels:
  1. Elke tekst krijgt een vak en wordt zo groot mogelijk binnen dat vak gezet, met een vrije rand; te lang
     betekent kleiner, nooit samengeperst (geen `maxWidth`).
  2. Het canvas heeft dezelfde verhouding als het bord in de wereld (`signCanvas(breedte, hoogte)`, of de maten
     meegeven aan de bordfunctie), anders rekt de tekst uit.
  3. Leesbaar vanaf de camera: hoofdletters van een naam minstens 0,14 m hoog, een tweede regel 0,10 m, een
     opschrift op een voertuig 0,10 m. Past een naam dan niet, verdeel hem over meer regels (`wrapWords`; zo doen
     de wegwijzers, die een vaste maat hebben), maak het bord groter of kort de tekst in; anders weglaten.
  4. Het vak is het zichtbare deel van het bord: niets ervoor (palen naast het bord, niet erachter bij een
     dubbelzijdig bord; geen boom, toren of dak ervoor). Rond wegwijzers groeit geen wild bos (`clearPaths`).
  5. Wegwijzers: `createRoadSign` geeft alleen de gewenste plek op; `placeRoadSigns()` (main.js, als de wereld er
     staat) zet ze op vaste afstand van de weg (`ROAD_SIGN_GAP`) en schuift ze langs de weg tot de plek vrij is.
  6. Wegwijzers (`createRoadSign(..., lines, soort)`) hebben altijd een soort: `route` (groen), `attraction`
     (bruin) of `service` (blauw); de indeling staat in CLAUDE.md.
  7. Logo's van bedrijven staan als SVG in `core/logos.js`; `logoSignTexture(sleutel, { lines, worldW, worldH })`
     zet het logo links en de naam (alle regels even groot, via dezelfde bordregels) rechts, of alleen het logo.
     Tekst in de logo's is al omgezet naar paden (een SVG als plaatje laadt geen webfonts); de inktlijn komt uit één
     stijlblok (`SVG_STYLE`, class `n` = zonder lijn). Een merk met `font` (letters als paden met hun voortgang en
     hoofdletterhoogte) zet de naam op een bord in die letters: `fitText(..., { glyphs })` schaalt ze naar dezelfde
     hoofdletterhoogte als het gewone bordlettertype, zodat de maatregels en de audit gelijk blijven. Een teken dat
     ontbreekt, of geen `Path2D` (headless tests): dan het gewone lettertype.
  `tools/tests/signs.test.mjs` bewaakt dit; `node audits/sign-text.mjs --alles` toont elke tekst met maat, rek en
  wat ervoor staat.
- **Kaart.** Gebouwen krijgen hun soort voor de kaart mee met `tagMap(obj, 'home' | 'shop' | ...)`.
- **Seizoenen.** Herfst-only dingen in `deciduousFoliageObjects`, winter-only in `pineSnowCapObjects`/
  `christmasGroup`, kleurwissels via `registerSeasonalMat`.

## Prestaties

- **Vastzetten (`core/static.js`).** three.js rekent elk beeld de positie van alle objecten uit. Na de opstart zet
  `freezeStatic` alles vast wat niet beweegt; three.js slaat dat daarna over (ruim 60% minder rekenwerk).
  - **Alles wat beweegt of draait markeer je bij het maken met `markDynamic(obj)`**: dieren, deeltjes, lichten
    die de speler volgen, draaiende onderdelen (reuzenrad, zaagblad, klokwijzers, windzak, vuurtorenstraal).
    Voertuigen komen uit hun lijsten (verkeer, politie, speler, vliegtuig).
  - Wat stilstaat tot er iets gebeurt (bomen, struiken, losse objecten, geparkeerde auto's) blijft vastgezet en
    wordt losgemaakt met `thaw(obj)` op het moment dat het geraakt, weggeduwd of bestuurd wordt; `refreeze` zet
    het weer vast.
  - Dieren ver weg (buiten het bereik van hun eigen lus) slapen: hun lus zet `root.matrixWorldAutoUpdate` uit.
  - `tools/tests/static.test.mjs` faalt als iets beweegt terwijl het vaststaat.
- **Samenvoegen (`core/merge-static.js`).** Elk zichtbaar mesh is een tekenopdracht. Na het vastzetten worden
  alle vaste meshes per vak van 48 m samengevoegd tot één mesh per materiaal (lijnen delen één materiaal en
  worden zo per vak één object); van ~10.000 naar ~3.000 tekenopdrachten per beeld.
  - Niet samengevoegd: wat beweegt of verandert (`markDynamic`, ook als alleen de zichtbaarheid verandert), de
    seizoens- en nachtlijsten (ramen, lampen, sneeuw, kerst), doorzichtige materialen en hele grote vlakken.
  - Omver te rijden objecten en geparkeerde auto's worden wél samengevoegd: `thaw` haalt ze er weer uit (eigen
    meshes terug, hun stuk in het samengevoegde mesh wordt ingeklapt) en `refreeze` voegt ze weer samen.
  - **Afspraak**: een object dat de code later nog aanpast (zichtbaarheid, materiaal, plek) moet `markDynamic`
    krijgen of in een uitsluitlijst staan; anders gaat de aanpassing stil verloren.
  - Alleen een kleur laten wisselen kan zonder `markDynamic`: het samengevoegde mesh houdt hetzelfde materiaal-
    object. Zo lopen de lampjes van de bioscoop (twee materialen om en om, `updateCinema` in `places/cinema.js`).
    `tools/tests/merge.test.mjs` controleert dit.
  - Per voertuig: vaste carrosseriedelen per materiaal samengevoegd (`mergeVehicleBody` in `vehicle-kit.js`);
    wissers, lampen, zwaailichten, stopbord en seizoensdelen blijven los.
- **Gedeelde materialen.** `makeToonMat` geeft bij dezelfde kleur en instellingen hetzelfde materiaal terug.
  **Afspraak**: een gedeeld materiaal nooit achteraf aanpassen. Moet het tijdens het spel veranderen (seizoen,
  nacht), vraag dan `{ unique: true }`; dubbelzijdig meteen met `{ side: THREE.DoubleSide }`. Seizoensmaterialen
  (`registerSeasonalMat`) zijn altijd eigen exemplaren. De merge-test controleert dat geen gedeeld materiaal
  verandert.
- **Dieren ver weg** worden niet getekend (vanaf 220 m, meeuwen 240 m) en slapen buiten het bereik van hun lus.
- **Niet elk beeld alles doorlopen.** Zoek in de buurt met een raster (`destructiblesNear` in
  `physics/demolition.js`) in plaats van elk beeld alle duizenden objecten te bekijken.
- **Instanced meshes** voor grote aantallen gelijke dingen (bomen, struiken, gras, pompoenen):
  `createMergedToonProp` + `InstancedMesh`.
- Meten: `node tools/audits/frame-time.mjs` (rekentijd per beeld), `node tools/audits/draw-calls.mjs`
  (tekenopdrachten per beeld) en `node tools/audits/cost.mjs` (objecten, lijnen, driehoeken per bestand).
  In de browser: `renderer.info.render.calls` (import `js/core/scene-setup.js` in de console).

## Iets nieuws toevoegen

**Een plek** (`places/`): bouw in de lokale coördinaten van het perceel (`lotFrame`/`toWorld`), botsranden in
`hardColliders`, losse spullen omver te rijden met `registerDestructible`, de inrit volgens de inritafspraken
(CLAUDE.md), `tagMap` voor de kaart, draaiende onderdelen `markDynamic`. Importeer de module in `main.js` op de
plek in de opbouwvolgorde waar hij hoort.

**Een gebouw**: maten uit `core/scale.js` (`doorSize`, `windowSize`, `floorHeights`, `windowCenterY`) en aanmelden
met `declareScale(g, { kind, floors, door, doorW, window, ground, floor })` (deur, verdiepingen en ramen elk binnen
een bandbreedte per functie `home`/`work`/`hall`/`small`; afgesproken uitzonderingen met `exception`);
`tools/tests/scale.test.mjs` controleert de opgave tegen de maatstaf, `tools/audits/proportions.mjs` meet deuren, ramen en verdiepingen in
het model. Zie CLAUDE.md, "Schaal" (ook de herstelronde voor bestaande gebouwen).

**Parkeerterreinen**: vakken `PARK_BAY_W` x `PARK_BAY_D` en de rijbanen `PARK_AISLE_ONE` (4,8 m, één richting) en `PARK_AISLE` (7,3 m, twee richtingen) staan in `places/town-kit.js`;
bouw rijen en verharding vanuit die maten (geen losse getallen) en meld elk vak aan met `markBay` of `bayMarkers`.
`tools/tests/parking.test.mjs` meet achter elk vak de vrije rijbaan (tot het volgende vak, een botsrand, een haag of
het eind van de verharding) en eist 4,8 of 7,3 m (±0,35), niets ertussenin.

**Bankjes**: één model, `createBenchAt(x, y, z, rotY, lift)` in `places/town-kit.js`. Op een vlakke vloer (stoep, plein,
terras) geef je de hoogte van die vloer mee; op het gras `y = null`: het bankje staat dan op het hoogste punt onder de
poten en de lagere poten worden langer (`lift` voor een pad dat het terrein een paar cm volgt). Langs een oever of
helling kies je de plek met `flattestBenchSpot(kandidaten)` (vlakste plek; `null` als geen plek binnen
`BENCH_MAX_SLOPE` (0,3 m) valt, dan geen bankje). `tools/audits/benches.mjs` meet alle bankjes (zweven, wegzakken, te
steil, weg of water, in een gebouw/boom/lantaarn, tegen een los voorwerp, iets vast vlak voor de zitting, dubbel;
gedeelde meting in `audits/bench-check.mjs`), `tools/tests/benches.test.mjs` eist nul problemen.
Terrasmeubels (alles met *table* in het label) meet `tableFlags()` in dezelfde module: de onderkant staat op de
hoogste vloer onder en rond de tafel (raycast op vaste meshes, losse objecten en geparkeerde auto's tellen niet).
Staat een tafel op een verhoging (terras van planken), geef dan de hoogte mee (`lift`).

**Een woonhuis** (`places/homes.js`): bouwfuncties per ontwerp (`createCabinA/C`, `createHouseA/C(palet, seed)`,
`createFarmhouseA/C`) met gedeelde bouwstenen in hetzelfde bestand (dak als dikke V met lijst `gableRoof`, kopgevel
`gablePrism`, naden `seams`, blokhoeken `logCorners`, `windowAt`, `doorAt`, `porch`, `chimney`). Spiegelen via een
factor op de x-maten, nooit met een negatieve schaal. Elke functie geeft `userData.footprint` (botsrand),
`lightSpecs` (lampjes in de winter, met `xOff`), `smokeTops` en `yard` (losse spullen) mee; `placeHome` zet het
huis neer en regelt botsranden, erf (`registerDestructible`), rook en lampjes. Kavels in `rural-homes.js`, de
boerderijen in `farm.js`. Bos blijft weg via `nearHomeLot` (`world/island-scenery.js`, ook in `plantForestPatch`).

**Een boerderij** (`places/farm.js`): de indeling staat in `FARM_LAYOUTS` (akkers, weiden, erfjes van grind als
veelhoek `drapePolygon`, paden als lijn `drapeLane`, gebouwen, boomgaard, moestuin, hooiland, vijvers). Het terrein
(`world/terrain.js`): binnen het terrein van de boerderij glooit het land zoals het van nature doet, afgezwakt met
`FARM_RELIEF` en voorin geleidelijk naar de weg (`farmTarget`); alleen onder de gebouwen een vlak erfje
(`lot.farmPads` in `water-lots.js`: [lx, lz, halve breedte, halve diepte], overgang 6 m). Een gebouw zet je op
`getTerrainHeight` midden op zijn erfje. De tractor en de kippen staan op `lot.farmSpots`.
Paden en erven maak je met `drapeLane` en `drapePolygon` uit `world/ground-layers.js` (gedeeld door de boerderijen en
de lobster shack). Lagen over het terrein (paden, erven, akkers, moestuinen) liggen op `getTerrainCoverHeight` (nooit onder het
getekende terrein, ook niet tussen de rasterpunten) met punten om de meter; anders steekt het gras erdoorheen.
Paden (`drapeLane`) lopen als vloeiende lijn (Catmull-Rom) door de punten; een zijpad begint met twee punten op de
hartlijn van het hoofdpad en buigt dan af; de oprit van `water-lots.js` stopt bij een boerderij vlak na de weg (`drivewayStopShort`, eindhoogte de
weg). Voorin volgt `farmTarget` de hoogte van de dichtstbijzijnde weg op die plek (`getClosestNetworkRoad`), niet één
vaste weghoogte. Een bewust dicht bosje in open land: `plantForestPatch({ ..., minCharacter })`.

**Losse dingen vrij neerzetten** (`buildObstacleIndex` in `world/scenery.js`): een index van alles wat boven de grond
uitsteekt, met `hits(x, y, z)` (staat het punt in iets?) en `onRoadOrDriveway(x, z, gap, pad)`. Gebruikt door
`placeRoadSigns` (wegwijzers) en `placeSiteHydrants` (`places/site-hydrants.js`, brandkranen naast de inrit van de
publieke plekken); beide draaien vanuit main.js nadat de wereld is opgebouwd.

**Daken in Downtown** (`places/roof-kit.js`): `dressRoof(g, { x0, x1, z0, z1, y, kind, seed, wallHex })` zet
dakvoorwerpen in het vrije dakvlak van een pand (lokale coördinaten, gevel naar +z, z1 < z0), zonder overlap en met
1,5 m vrij aan de voorkant; `kind` is old, wood, new, hotel, bank, home, mansard, gable of terrace. `roofSeed(...)` maakt
uit de kenmerken van een pand een vast getal, zodat een dak bij elke run gelijk is. Aangeroepen aan het eind van
`buildStreetShop`, `buildRowHouse`, `buildElmCourt`, `buildHotelMain`/`Wing`, `buildCedarPine`, `buildLakesideBank` en
`buildMillLofts`; buiten Downtown door de mall, het Sheriff's Office, de school, Pine Burger, Pine Coffee, het
motel en de bioscoop (soorten per functie, zie de kop van roof-kit.js; `frontGap` voor de vrije voorrand). Een nieuw
gebouw met een plat dak roept hem ook aan.

**Het wandelpad in Lake Park** (`places/lake-trail.js`): de lijn langs de oever wordt bij het laden per graad bepaald
langs een straal vanuit het midden van het meer (0, 0): de laatste waterlijn vóór de meerweg plus `OFF`, nooit dichter
dan 3,5 m bij de weg (`LAKE_TRAIL`, de hele ronde). Alleen het stuk in Lake Park (`inLakePark`) wordt gebouwd
(`PARK_TRAIL`): aan beide einden een rond eind in het gras (`trailCap`), om de ~0,8 m een punt zodat het grindpad
(`trailRibbon`) ook over een bolling de grond volgt. Wilde bomen, struiken en keien op het pad ruimt `clearing.js` op
via `clearPaths`. `LAKE_TRAIL` en `TRAIL_W` gebruikt `downtown-parks.js` voor de lantaarns, bankjes en prullenbakken.

**Een achtbaan** (`places/coaster.js`): `buildWoodenCoaster(groep, toWorld, { pts, lift, station })` met een gesloten
lus van controlepunten `[x, z, hoogte]` in de lokale coördinaten van het perceel; baan, vakwerk en dwarsliggers
zijn elk één samengevoegde geometrie met lijn, de wagentjes zijn `markDynamic` en rijden via `updateCoasters(dt)`
(aangeroepen uit `updateAttractions`): stilstand in het station, vaste snelheid op de optakeling, daarna vaart uit
het hoogteverschil en remmen voor het station.

**Kermisattracties** (`places/fair-rides.js`): draaimolen, reuzenrad, circustent en eetkraampjes; bewegen via
`updateFairRides(elapsed)`. Bewegende groepen worden niet door de wereld samengevoegd; `compact(groep, keep)` voegt hun
eigen onderdelen per materiaal samen (behalve de bewegende kinderen in `keep`), zodat een draaimolen of wiel maar een
paar tekenbeurten kost. Doe dat bij elk nieuw bewegend model met veel onderdelen.

**Een voertuig** (`vehicles/cars.js` of `trucks.js`): bouw met de bouwstenen uit `vehicle-kit.js`
(`buildSteerableWheels`, `attachHeadlightBulbs` + `attachHeadlightBeams`, `attachTailLights`, `pwWipers`, ...),
geef `stats` (snelheid, gewicht) en `radius` mee, twee ruitenwissers (test controleert dat).

**Een dier** (`wildlife/`): met `animal-kit.js` of `bird-kit.js`, ogen met `addEyes` (`name` en `headW`/`onto`),
`markDynamic(root)` bij `scene.add`, gewicht in `ANIMAL_MASS`, een eigen reactie in `KNOCK_STYLE`, en de
dierenafspraken in CLAUDE.md.

## Tests en audits (`tools/`)

Eenmalig `npm install` in `tools/` (three 0.160.0). Daarna in `tools/`:

| Commando | Wat |
|---|---|
| `npm test` | alle tests (elk in een verse wereld) |
| `node run-all.mjs <deel van de naam>` | één of enkele tests |
| `npm run audit` | kosten per bestand, lijndikte, ontbrekende lijnen |
| `node audits/frame-time.mjs` | rekentijd per beeld |
| `node audits/draw-calls.mjs` | tekenopdrachten per beeld vanaf een paar plekken |
| `node audits/movers.mjs` | welke objecten bewegen (bij het zoeken naar `markDynamic`-plekken) |
| `node audits/sign-text.mjs [--alles]` | tekst op borden: past, uitgerekt, letterhoogte, iets ervoor |
| `node audits/proportions.mjs` | deur, raam en verdieping per gebouw (maatstaf, zie CLAUDE.md "Schaal") |
| `node audits/camera-occlusion.mjs [--detail]` | verstopt een pand in Downtown de auto voor de volgcamera (per route en per pand) |
| `node audits/downtown-ground.mjs [--alles] [--dump f.json]` | zichtbare vloer van Downtown (om de 0,5 m) tegen de stoephoogte en de rijhoogte: hobbels, plateaus, zweven |
| `node audits/river.mjs`, `node audits/bridges.mjs [--arches\|--suspension]` | rivierbreedte en oevers; bruggen, bogen, hangbrug |

Tests: `game-loop` (wereld, gameloop, seizoenen), `world` (wegen, kruispunten, percelen, bruggen, parkeren),
`collisions` (dieren, gebouwen, stammenstapels), `vehicles` (wissers, landen, vliegtuig en auto's), `gameplay`
(toetsenbord: rijden, toeteren, overstappen, politie, vliegtuig, sfeer), `static` (vastgezette objecten),
`merge` (samengevoegde onderdelen, losmaken en herstellen, gedeelde materialen), `signs` (tekst op borden), `downtown` (stratenplan: blokken op de stoeprand, stoephoogte, gebouwen op hun kavel, lantaarns, variatie, hooguit 4 lagen), `camera` (de auto blijft in Downtown in beeld),
`river` (rivierbreedte, oevers, bruggen), `scale` (gebouwen en straatmeubilair volgens de maatstaf), `coaster`
(de achtbaan rijdt rond, stopt in het station, rustig de optakeling op, afremmen voor het station).

De lijn-audits zetten het samenvoegen uit (`__PINEWOOD_NO_MERGE__`), omdat ze de losse onderdelen moeten zien.

`tools/headless.mjs` laadt het echte spel zonder browser (nep-DOM, nep-renderer via
`globalThis.__PINEWOOD_HEADLESS__`) en geeft `loadGame`, `step(n)`, `key(code)`, `mod('naam')` en `check`.

## Studio (één plek los bekijken)

`js/core/studio.js` met `index.html?studio=<plek>`: de wereld wordt opgebouwd zoals altijd (dus alles klopt), maar
zonder gameloop en zonder samenvoegen; alles buiten de plek wordt verborgen (`prune`: een object waarvan de omvang de
plek niet raakt; grote groepen worden per onderdeel bekeken). `<plek>` is een kaveltype (`motel`, `coffee/river`,
`villa`, `store`, ...), een stukje van een kavel (`motel@12,8,14`: lot-lokaal midden en straal) of `x,z,straal[,graden]`
(bijvoorbeeld in Downtown, `-12,136,13`; het vierde getal draait de kijkrichting, 180 = vanaf het noorden; de camera staat dan op de hoogte van het terrein, ook op een heuvel). Logo's laden asynchroon; de studio wacht daarom 2,5 s (`&wait=`) voor het tekenen. Met `&shot=1` tekent de studio vaste beelden
(`&views=voor,schuin,boven,dichtbij,achter`) in één raster en zet het resultaat als afbeelding neer; zonder `shot`
kun je rondkijken (OrbitControls; alleen tekenen als de camera beweegt).

`tools/studio.mjs <plek> [--views=...] [--size=1200x800] [--out=pad.png]` maakt daar een png van: eigen kleine
webserver op de repo (three uit `tools/node_modules`, geen internet), één headless Chrome met software-rendering, en
ruimt Chrome en het profiel altijd op (ook bij time-out). Het beeld komt in de tijdelijke map `pinewood-studio`. Duur:
ruim een minuut (vooral het opbouwen), tegen meerdere minuten met volle processor voor een render van het hele eiland.
