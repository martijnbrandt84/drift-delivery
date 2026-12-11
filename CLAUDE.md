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
- **Nieuw ontwerp of herziening van een gebouw of plek: eerst drie voorstellen pitchen** (tekeningen op schaal, zie
  Schaal), de eigenaar kiest, dan pas bouwen. Ontwerpen zijn **realistisch en herkenbaar naar functie**: zoals zo'n
  plek er in het echt uitziet (wat hoort erbij: bij een sheriff's office embleem, vlaggen, cellenvleugel, radiomast),
  niet ingedeeld naar bouwstijl en geen speelse overdrijving.
- Feedback komt in rondes (checklijstjes). Werk elk punt af, test, laat beelden zien en meld per punt kort wat er
  gedaan is en waarom.
- **Testen**: tijdens een ronde alleen de tests die bij de wijziging horen (`node run-all.mjs <naam>` in `tools/`,
  zie ARCHITECTURE.md) plus gerichte metingen; de volledige suite (`npm test`) één keer vóór "commit en push". Visuele wijzigingen laten zien met een voor/na-beeld.
- **Alleen committen en pushen als de eigenaar daarom vraagt** ("commit en push"); een akkoord geldt alleen voor
  wat op dat moment klaarstaat. Branch `main`. Regeleinden van bestaande bestanden behouden.
- De dev-server (127.0.0.1:8765) niet zelf (her)starten.
- **Beelden maken met de studio**, nooit met een render van het hele eiland (de computer loopt daarop vast):
  `node studio.mjs <plek>` in `tools/` geeft vier beelden van één plek (zie ARCHITECTURE.md, Studio). De eigenaar
  kan zelf kijken op `index.html?studio=<plek>` (rondkijken met de muis, cijfertoetsen voor vaste beelden). Voor
  ontwerpen eerst tekenen (pitch); per ronde zo weinig mogelijk beelden.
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

## Schaal

Eén maatstaf voor alle gebouwen en voorwerpen op het eiland: `js/core/scale.js`. Bewaakt door
`tools/tests/scale.test.mjs`; meten met `tools/audits/proportions.mjs` (deur, raam, verdieping per gebouw).

- **Uitgangspunt**: gebouwen en voorwerpen op ware grootte (een Noord-Amerikaans stadje) met royale deuren.
  **Bewuste uitzonderingen**: voertuigen zijn ~1,25x zo groot (cartoon, goed zichtbaar en bestuurbaar), dieren hebben
  hun eigen maat per soort (zie Dieren). Bouw nooit "naar de auto"; de auto telt alleen mee waar hij doorheen of
  onder moet (garagedeur 2,7 x 3,0 m, overkapping 4,5 m, parkeervak 3,0 x 6,0 m, brug 4,8 m vrij).
- **Maatstaf** (de norm komt uit echte Noord-Amerikaanse gebouwen, niet uit wat er al staat): één bewuste keuze voor
  ons eiland: royale deuren (~10% groter dan echt, passend naast de auto's van 1,25x). Per maat een standaard om mee te
  bouwen en een band van ~±8% waarbinnen het goed is. We onderscheiden **alleen naar functie, nooit naar plek** (een
  appartement in Downtown is wonen, net als een huis; een verhoogde stenen voet of souterrain telt niet als laag).

  | Functie | Deur hoog | Begane grond | Verdieping | Ramen hoog |
  |---|---|---|---|---|
  | **wonen** (woonhuis, villa, boerderij, appartement, brownstone, motel, lodge) | 2,2 (2,1-2,4) | 3,0 (2,8-3,2) | 3,0 (2,8-3,2) | 1,3 (1,1-1,5) |
  | **werken en publiek** (winkel, kantoor, café, supermarkt, stadhuis, school, politie, hotel, bioscoop) | 2,5 (2,3-2,7) | 4,0 (3,8-4,4) | 3,4 (3,2-3,6) | 1,6 (1,4-1,9); etalage 2,2-2,7 |
  | **hal** (schuur, loods, hangar, zagerij) | poort 4,0 (3,6-4,8) | één laag 5,5 (4,5-7,0) | - | 1,2-3,6 |
  | **klein** (kiosk, kraam, tuinhuis, kantoortje) | 2,1 (2,0-2,3) | één laag 2,8 (2,6-3,2) | - | 0,8-1,6 (loket) |

  Deurbreedte 0,9-2,4 m (enkel tot dubbel); een schuifdeur bij een winkel tot 3,6 m. Bron (echt): woonverdieping
  2,7-3,0 m, woondeur 2,03 m, woonramen 1,2-1,5 m; winkel/kantoor begane grond 3,7-4,6 m, verdieping 3,3-3,8 m, deur
  2,13-2,44 m, ramen 1,5-1,8 m, etalage 2,2-2,7 m.
- **Afwijken** van de norm alleen als benoemde uitzondering, met de eigenaar afgesproken
  (`declareScale(g, { ..., exception: { window: 'loftramen' } })`); de test toont ze en laat geen nieuwe toe.

  Voorwerpen: straatlantaarn 4,3, parkeerlamp 4,9, padlampje 3,4, bank 0,99 (zitting 0,46), zonder leuning 0,53,
  tafel 0,75, prullenbak 0,9, brievenbus 1,2, brandkraan 0,8, hek 1,2, leuning 1,0, traptrede 0,2. Maatfiguur 1,8 m.
- **Werkwijze bij elk nieuw gebouw of project**:
  1. *Pitch*: tekeningen op schaal (10 px per meter) met een maatfiguur, de auto en een gewoon eilandhuis ernaast,
     en de hoogte erbij; maten uit de maatstaf.
  2. *Bouwen*: maten uit `core/scale.js` (`doorSize`, `windowSize`, `floorHeights`, `windowCenterY`), geen losse
     getallen; elk gebouw meldt zich aan met `declareScale(g, { kind, floors, door, doorW, window, ground, floor })`.
  3. *Controleren*: `node run-all.mjs scale` en `node audits/proportions.mjs`; een beeld naast een bestaand gebouw
     van dezelfde soort en de auto.
  4. *Afwijken*: eerst de functie kiezen die echt past (een lodge met hotelkamers is wonen); daarna alleen een
     benoemde uitzondering na afspraak. Een nieuw gebouw krijgt nooit een `legacy`-markering.
- **Herstelronde schaal** (bestaande gebouwen; per stap: meten, aanpassen, test, voor/na-beeld met auto en
  referentiehuis; de uitzonderingen in de test gaan omlaag tot nul):
  1. *Fundament* (klaar): maatstaf, test en meting; alle Downtown-panden aangemeld.
  2. *Woonhuizen* (klaar): opnieuw ontworpen in de kwaliteitsronde (zie Woonhuizen), op woonhuismaat: verdieping
     3,0 m, deur 2,2 x 1,05 m, ramen 1,35 m. Het oude vrijstaande huis, het oude boerderijhuis en het blokhutje op de
     kavels zijn vervangen (het A-framehuis staat op geen enkele kavel).
  3. *Motel en kleine gebouwen* (klaar): motelkamers ramen 0,9 -> 1,3 m (woonhuismaat), blokhutje deur 1,9 -> 2,1 m.
  4. *Publieke en grote gebouwen* (klaar): alle aangemeld en getoetst aan de norm per functie. Aangepast:
     supermarkt etalage 2,1 -> 2,3 m, winkelvleugel mall begane grond 3,6 -> 4,0 m, appartement Elm Court deur
     2,6 -> 2,4 m, brownstones ramen 1,6 -> 1,5 m, politie ramen 1,3 -> 1,5 m, schuifdeur bouwmarkt 2,9 -> 2,6 m.
     **Afgesproken uitzonderingen**: villa (statige voordeur 2,6 m), loft (loftramen 2,0 m, fabrieksvloer 4,5 m),
     kantoor nieuwbouw (grote ramen 2,0 m, ontwerp 16). De lodge is wonen (hotelkamers, 3,0 m per laag; de hoogte
     zit in de lobby onder de A-gevel); niet als publiek gebouw ophogen (geprobeerd, oogde uit verhouding).
  5. *Voorwerpen* (klaar, behalve parkeervakken): prullenbak 0,67 -> 0,9 m (kermis 1,01 -> 0,9), brievenbus
     1,44 -> 1,2 m, brandkraan 0,98 -> 0,84 m. **Parkeervakken** (2,6 x 4,6 tegen de maat 3,0 x 6,0) blijven voorlopig
     zoals ze zijn: te ingrijpend voor de indeling van de parkeerterreinen (besluit eigenaar).
  6. *Opruimen* (klaar): ongebruikte bouwfuncties uit `town-center.js` (winkelpand, rijtjeshuis, oud stadhuis,
     appartementen, pleintje) en `town-kit.js` (blokvoet, hoeklantaarns, oude brandkraan, bank, prullenbak, boom met
     rooster) verwijderd.
  7. *Afsluiten* (na de woonhuizen): ook woonhuizen, boerderij, hangar, toren en kassen melden zich aan; de test eist
     dan dat elk gebouw met een kaartsoort is aangemeld. Uitzonderingen staan al op nul (`LEGACY_MAX`, `OBJECT_LEGACY`).

## Stijl

- Eigen cartoonstijl: ronde toonvormen, harde toonvlakken, warme inktlijn (#2a1810), crème (0xf7ead9) voor lichte
  vlakken. Geen totaal andere vormtaal; oude onderdelen mogen beter, maar binnen de stijl.
- **Omlijning overal gelijk naar maat** (huisregel en werkwijze in ARCHITECTURE.md). Losse voorwerpen waarvan je
  de rand tegen de achtergrond ziet, krijgen altijd een lijn; ook lampjes, glas (donkere rand) en vlaggen.
- **Kleine losse dingen zijn omver te rijden**: alles wat los op de grond staat en kleiner is dan een auto (bankjes,
  tafels, prullenbakken, lantaarns, kraampjes-spullen, hooibalen, pompoenen, borden, ballonnen, bloembakken) rijd je
  omver (`registerDestructible`, gewicht in `OBJECT_MASS`). Vast (botsrand in `hardColliders`) zijn alleen gebouwen,
  attracties, muren, grote palen en bomen.
- **Bankjes staan op een logische plek**: recht en op de grond (op een helling worden de poten langer, hooguit
  30 cm; steiler: een vlakkere plek in de buurt, of geen bankje), met het gezicht naar iets om naar te kijken (water,
  veld, plein) en niets vlak voor de zitting; nooit tegen of in iets anders, nooit met de neus naar parkeervakken.
  Eén model (`createBenchAt`), ook bij de school. Bewaakt door de bankjestest.
- **Terrasmeubels staan op de vloer**: stoelen hebben poten tot op de grond, tafels staan op het terras (niet
  zwevend, niet erin weggezakt). Bewaakt door de bankjestest (`tableFlags`).
- **Bij elk nieuw ontwerp** (gebouw, plek, attractie, voorwerp) vóór het klaar is nalopen: alles omlijnd volgens de
  huisregel, kleine losse dingen omver te rijden, maten volgens de maatstaf (Schaal), Engelse teksten.
- **Lantaarns op het eiland** (ronde 5, gekozen A; eenvoudig en sfeervol, de sfeer komt van het warme licht): één
  model (`buildLampPost` in `places/town-kit.js`): effen zwarte paal op een vierkante voet, ronde glazen kop met warm
  licht, plat kegelkapje met een knopje. Straten, pleinen, parken en het bioscoopplein 4,3 m, parkeerterreinen 4,9 m
  (zelfde kop, hogere paal); ook op pleinen het enkele model (de dubbele kop oogde anders, afgewezen). Geen krullen, manden,
  banieren, eikels of hangende kappen (afgewezen). Eigen lampen alleen waar de plek een eigen karakter heeft: kermis,
  lodge (houten palen), Lobster Shack (paallantaarntjes), villa en bruggen (pijlerlantaarns), wandlampjes aan gebouwen.
- **Brandkranen** (rood, het model `createHydrant`): alleen waar een waterleiding ligt. In Downtown twee per blok op
  tegenover elkaar liggende hoeken (3,4 m van de hoeklantaarn); daarbuiten één bij de inrit van de grotere publieke
  plekken (mall twee, school, Sheriff's Office, bioscoop, motel, Pine Burger, tuincentrum, vliegveld, lodge, tankstation), in de berm
  op ~2 m van het asfalt (`places/site-hydrants.js`). Niet langs landwegen, bij boerderijen, woonhuizen, de zagerij of
  de Lobster Shack. Omver te rijden. Bewaakt door de Downtown- en de wereldtest.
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
- **Pinewood Fair** (`buildFair` in `places/attractions.js`, gekozen bosfair na zes rondes): een kermis in het bos,
  rustig en niet druk, niet bedoeld voor auto's (je kunt er wel door). Rechthoekig terrein (52 m breed, 55 m lang;
  de lange kant loopt van de ingang naar achteren; niet groter dan nodig; elke open plek blijft binnen het hek) vol
  dennen en loofbomen, met lage struiken waar het open moet blijven (niet overal hoge beplanting); buiten het hek
  dunt het bos over ~16 m geleidelijk uit naar het open land (geen losse bosvlek).
  Een houten poort met PINEWOOD FAIR aan de weg en een laag houten hek **rondom** het terrein; één smal middenpad (3,2 m, zoals in het park)
  met lantaarns naar de **circustent** aan het eind; vier **eetkraampjes** bij de ingang (hot dogs, popcorn, cotton
  candy, candy apples); zijpaadjes naar de **draaimolen** (rechts, eigen open plek), het **reuzenrad** (rechtsvoor,
  goed te zien vanaf de weg, het wiel evenwijdig aan de lange kant, op een A-bok waarvan de poten bij de as uitkomen) en het station van de **houten achtbaan Timberline** (wit vakwerk, rode rails, rode
  trein van drie wagentjes) die langs de linkerkant en de achterkant loopt: optakelen tot ~15,5 m (zo hoog als het
  reuzenrad), daarna heuvels heen en terug tussen de bomen; de baan ligt net binnen het hek. Geen botsauto's, geen
  spelletjeskraam. **Lampjes het hele jaar** (ook in de winter): een snoer op het hek rondom, lichtslingers boven het
  middenpad tussen de lantaarns (ze hangen aan de lantaarns en vallen mee om), een ring lampjes om de tent en de draaimolen, en op de poort. **Attracties**
  (`places/fair-rides.js`): draaimolen met plankenplatform, middenzuil met spiegels, gestreept dak met rode rand,
  gouden lijsten, schulpjes, lampjes en een licht plafond, tien paardjes in galop (zadel, manen) en twee koetsjes;
  reuzenrad met dubbele velg en vakwerk, naaf met ster, lampjes langs de spaken, open bakjes met een dakje boven een
  instapvlonder, A-bokken met schoren; circustent met doorhangend dak, schulprand, ingang met luifel en opgebonden
  flappen, scheerlijnen en vlaggetjes; eetkraampjes met plat dak, loket met toonbank (1,05 m), gestreepte luifel met
  schulpjes en lampjes en een naambord op de dakrand (geen product op het dak: oogde vreemd). **Voorlopig geen poppetjes**: de achtbaan rijdt
  leeg, ook in de attracties zitten geen mensen. Picknicktafels, prullenbakken, hooibalen met pompoenen; alles los omver te rijden.
- **Boerderijen** (`places/farm.js`, gekozen na de pitch: Pinewood Farm P3, Sunny Acres S1): elk een eigen karakter.
  **Pinewood Farm** is de akkerbouwer (rood): vooraan rechts een groot maisveld, links een pompoenveld en een even
  grote appelboomgaard (geen moestuin; helemaal vol met rijen bomen die je omver rijdt, appelkisten en een ladder),
  een kraam aan de weg, de windmolen tussen het pad en de tarwe met het kippenhok ernaast (geen hekjes, de kippen
  scharrelen vrij); geen melkbussen en geen pompoenkar; achter links groeit het bos van het tuincentrum door tot de boerderij. **Sunny Acres** is de melkveehouder (crème met groen): een lange melkstal (22 m) midden tussen de
  weiden met twee blauwe silo's, het hooiland met een hooischuur achter de stal, snijmais, een vijvertje in een natuurlijke vorm (modderige oever, donkere waterlijn, dieper midden, waterlelies met
  een paar roze bloemen, een gewone hoeveelheid riet met lisdoddes langs achter en opzij, een paar keien; geen boom,
  vlonder of bankje erbij) tussen de stal en de voorste wei, het
  huis ruim achter de weiden (geen hek ervoor), en links achter (de oude wei) weer bos,
  koeien vooraan langs de oprit. **Gebouwen verspreid** (geen groot vlak plein): in groepjes op een eigen erfje van
  grind, verbonden door vloeiende paden (geen knikken); een zijpad loopt eerst een stuk mee met het hoofdpad en
  buigt er dan geleidelijk vanaf (geen rondje op een splitsing); een pad loopt door tot op het erf; het pad loopt tot aan de
  voordeur; de oprit van de weg stopt vlak na de weg en gaat over in het eigen pad; het hoofdpad tot bij de schuren is even breed als de oprit (5,0 m, woonhuismaat), zodat ze naadloos aansluiten; aftakkingen zijn smaller (geen brede rechthoek bij de weg; een pad dat onderweg smaller wordt is afgewezen). Het woonhuis apart. **Het land glooit** zoals het van nature doet (iets
  afgezwakt), akkers volgen het terrein; alleen de erfjes zijn vlak. Voorin loopt het land op naar de weg ernaast, op de hoogte van de weg op die plek (geen steile berm met zaagtanden).
  Alles past binnen het terrein van de boerderij. Paden, erven en akkers liggen altijd
  zichtbaar op het terrein (`getTerrainCoverHeight`, punten om de meter).
  Geen bomenrijen langs de zijkanten. **Oogst-minigame** (Pinewood Farm): de tractor staat bij de loods; alle mais-
  en tarweakkers tellen mee (geen hek of boom ervoor), pompoenen en boomgaard niet. Zolang je in de tractor zit hebben de percelen die
  nog gemaaid moeten worden een gele streepjesrand met donkere lijn (een klaar perceel niet meer); wat je maait
  verdwijnt helemaal (geen stoppels), de laatste 3% van een perceel gaat vanzelf mee.
  **Sproeien** (`vehicles/crop-dusting.js`, spuitvliegtuig van AG AIR, pijl boven het toestel): laag (< 10 m) over de
  akkers van beide boerderijen vliegen en Space (DRIFT op touch) ingedrukt houden; nog te sproeien akkers hebben de
  gele streepjesrand, nevel onder de vleugels. De tank is na ~20 s sproeien leeg: stilstaan bij de loods van AG AIR
  vult hem bij. $150 per akker, alle akkers samen $1000 bonus; de tijd loopt mee.
- **Woonhuizen** (`places/homes.js`, kwaliteitsronde, gekozen A en C per type na vier pitchrondes): knus, maar in
  de stijl die het eiland al heeft (geen regiostijl en geen nieuwe vormtaal: geen bolle daken, boogdeuren, ronde
  raampjes, gordijntjes of rookwolkjes in de tekening; afgewezen). Rechte zadeldaken met een crème lijst, hout en
  steen, veranda of portiek met lantaarntje, luiken en bloembakken. Blokhutten om en om **A** (knusse blokhut:
  anderhalve laag, punt naar voren, veranda met boomstampalen en schommelstoelen, stenen schoorsteen) en **C**
  (lang en laag met een open houtschuur vol blokken en een afdakje boven de deur). Vrijstaande huizen **A**
  (verandahuis: twee lagen, puntgevel met erker naar voren) en twee keer **C** (huis met rond torentje op de hoek);
  de gevelkleur volgt het kavel (rood, blauw, geel). Boerderijhuizen: Pinewood Farm **A** (wit, groene luiken, rood
  dak, veranda over de hele voorkant, windvaan), Sunny Acres **C** (rood met witte lijsten, portiek, lage zomerkeuken
  met eigen schoorsteen). **Elk huis uniek** door een vast getal per kavel: spiegeling (zonder negatieve schaal),
  dakkleur, deur- en luikkleur, luiken en bloembakken aan of uit, en **geen losse spullen op het erf** (geen
  bankjes, houtstapels, bloemenvaten, kano's, melkbussen, etensbel, waslijn of schommel).
  Rond elk woonhuis 13 m geen bos (`nearHomeLot`).
- **Villa aan Moose Lake** (`places/villa.js`, de huidige villa verfijnd): crème romp van twee lagen met lage
  vleugels op een stenen sokkel, leien schilddak **met nok** (geen piramide), geen hoekblokken (te veel), groene luiken met crème
  kopstuk, sluitsteen en vensterbank, voordeur 2,6 m tussen pilasters onder een halfrond bovenlicht, zuilenportiek met
  een balkon (balustrade met balusters en hoekpijlers) en een openslaande balkondeur. Dakkapellen staan op het voorvlak
  van het dak, met een eigen zadeldakje, en lopen achter het dak in. De losse garage en het garageplein liggen op de
  hoogte van het grind (geen losse verhoging); het plein loopt met ronde hoeken over in de rand van de oprijlaan. Op het hele villaterrein geen bos (`nearHomeLot`).
- **Torens in het landschap** (gekozen V1, U2, S1): de **vuurtoren** op het zandeiland (`world/scenery.js`) is een
  Great Lakes-vuurtoren op ware grootte: witte stenen kegeltoren (~17 m) op een stenen voet met raampjes langs de trap,
  een zwarte omloop met reling, glazen lichthuis met zwarte koepel en windvaan, en een wit wachtershuis met rood
  zadeldak (puntgevel naar het dorp) dat met een gangetje aan de toren vastzit. De **uitkijktoren** op de bosheuvel
  (`world/island-scenery.js`) is een houten brandwachttoren: vier zware poten met X-schoren, een zigzagtrap met
  bordessen, omloop met reling, cabine met ramen rondom en opgeklapte groene luiken, groen schilddak. De
  **strandwachttorens** zijn Californisch: blauw hutje op witte palen met ramen rondom, dekje met reling naar zee,
  loopplank naar het strand, geel dak, rode vlag en een reddingsboei.
- **Waterlelies** (`world/lilies.js`): groepjes langs de oevers van het meer bij het dorp, Moose Lake, Fox Lake en de
  vijver in de vallei, in het ondiepe water (niet bij de steiger, het eilandje of een weg). Bladeren 0,5-0,8 m doorsnee
  (iets groter dan echt, niet groter), 12-20 per groepje, met een inktrand als lijn.
- **Lobster Shack** (`places/north-pier.js`, gekozen ontwerp VA; vervangt het viskraampje): een plek om naartoe te
  gaan, een visje te halen en uit te waaien. Aan de kustweg een grindplein met zes parkeervakken en een rode shack
  (planken met latten, puntgevel naar de weg met het bord LOBSTER SHACK, loket met blauw-witte luifel en vis op ijs,
  keukenschoorsteen, boeien en een reddingsboei; het bord laag in de punt, goed leesbaar), ervoor een terras met twee
  picknicktafels met parasols onder lichtslingers. Achter het plein loopt een pad met lantaarntjes over de kaap (~6 m)
  naar het strand; geen picknickplek op de kaap (dubbelde met het terras). Alles los omver te rijden.
- **North Beach Motel** (`buildMotel` in `places/attractions.js`, gekozen MA, indeling M1, logo L2): klassieke motor
  court en **één gebouw met één looproute**: een L van kamers (8 achter, 5 in de linkervleugel) onder een plat dak met
  rode boeirand en een galerij op rode palen; per kamer een mintgroene deur, lampje en raam met airco (geen stoeltjes);
  ijs- en frisdrankautomaat in de hoek. Rechts **één lijn van achter naar voren: wasserij, zwembad, kantoor**, even
  breed. De wasserij zit vast aan de achterste rij (deur aan het eind van de galerij, lichtblauwe kopgevel met LAUNDRY
  op de dakrand naar het zwembad); een open pad (zonder dak) loopt van de galerij langs het zwembad (poortje in het hek) en
  gaat over in de stoep langs het kantoor vooraan (etalage, schuin rood dak, gestreepte luifel, OFFICE, logo naar de inrit, stoep voor de deur). Twee rijen van zes vakken aan één rijbaan van 7,3 m; de inrit ligt
  rechts ernaast en loopt recht door tot vlak bij de weg (eigen asfalt, de oprit maakt alleen de monding). Geen grasveld of picknickplek (oogde als loze campingplek): voorin beplanting met bomen in groepjes,
  struiken langs de stoeprand en het bord. Het bord is het logo (schuin blauw paneel met ster, NORTH BEACH MOTEL) met
  VACANCY eronder, **dwars op de weg en dubbelzijdig**. De raceauto staat in vak 3 van de achterste rij.
- **Pine Burger en Pine Coffee** (`places/diner.js`, kwaliteitsronde naar moderne ketens; Pine Coffee A1, Pine Burger N1):
  elk merk in zijn eigen kleur (Pine Burger rood, Pine Coffee groen) en met het bestaande logo. **Pine Burger** (N1,
  moderne fast-casual zoals Shake Shack, gekozen na twee rondes): een dichte keuken van donkere baksteen (5,2 m) met
  het grote logo en het drive-thru-loket in de zijgevel, naast een glazen eetzaal in zwart staal (12 m breed, begane grond 4,0 m; het terras ernaast niet groter dan de eetzaal);
  één dun stalen dak met een rode rand (donker dakvlak) loopt van de eetzaal (luifel boven de deur) door over het hele
  terras op stalen staanders (ook onder elke dakhoek), met lichtslingers en lange houten picknicktafels; PINE BURGER in losse rode letters op
  de dakrand. Drive-thru om het gebouw heen. Geen pergola met klimplanten, geen zaagtanddak, geen reuzenburger op het dak. **Pine Coffee** is een drive-thru van zwart gebrand hout met een glazen hoek, onder een plat dak met
  een dikke groene rand dat ver over het loket steekt (vrije hoogte 4,5 m), de naam op de dakrand en het ronde logo
  op de gevel; geen pijlen op de drive-thru-baan; links een houten terras met groene parasols en plantenbakken over de volle breedte, inbouwspots onder het overstek (donkere ring; 's avonds een lichtbundel die zo breed begint als de lamp en een lichtvlek op de baan); raam en deur even hoog met een stuk gevel ertussen.
  Er zijn **twee Pine Coffees**: de eerste aan de Prairie Road bij Moose Lake (zwart gebrand hout), de tweede aan de Pine
  River Road op weg naar het motel, aan de bosrand tegenover de rivier: dezelfde kiosk in de huisstijl (zwart hout,
  groene rand), maar een eigen indeling (variant `river`): vanaf de inrit een open plein voor de kiosk, links een
  rijstrook naar drie vakken langs de linkerrand (neus naar het bos), en linksvoor aan de weg een terras met
  plantenbakken langs de weg en de rijstrook. Vakken staan nooit tegen het terras aan (afgewezen), en de route naar de
  vakken loopt niet tussen kiosk en terras door (afgewezen).
  Beide hebben een menubord bij de drive-thru in hun eigen kleur met getekende plaatjes van eten (geen tekst), Pine
  Burger ook posters achter het glas. Borden aan de weg op de oude hoogte (goed zichtbaar), rand minstens 1,5 m van
  het asfalt: Pine Burger een rood logobord van 4,6 x 2,3 m (niet breder) op één donkere stalen paal, Pine Coffee het
  ronde logo op een paal van donker hout. Logo en naam staan direct op het bord of de dakrand (geen eigen
  achtergrondkleur). Plantenbakken met alleen siergras (een fontein van gebogen sprieten in twee groenen met lichte pluimen; geen haag); bij het burgerterras sluiten ze de achterkant en
  de zijkant langs de drive-thru over de hele lengte af; het terras loopt door tot de voorkant van de parkeervakken. Twee rijen voor het restaurant (rij A, 4 vakken, voor de pui; rij B, 8 vakken, langs de voorkant) met ertussen de rijbaan in één richting (pijlen) van de drive-thru naar de inrit; rechts van de inrit geen vakken (aanloop naar de drive-thru).
- **Moose Lake Lodge** (`places/lodge.js`, gekozen ontwerp A1): klein hotel (~14 kamers, twee lagen), niet groter,
  zodat het niet misstaat. Veldsteen onderin, blokhout bovenin, groene schilddaken, in het midden een hoge A-gevel
  met glazen pui (lobby tot in de nok) en oprijdak met de naam en een elandgewei op de gevel; tegen de linker
  kopgevel een kanorek met drie kano's ondersteboven. Het voorplein is geen rechthoek: vier
  parkeervakken per kant direct langs de gevel (neus naar het gebouw, geen lege strook ertussen), een brede
  rijstrook ervoor, en een rond deel met de vuurplaats waar je helemaal omheen rijdt (eenrichting, één strook van 4,8 m), zodat
  je zonder steken een vak in draait; de rijstrook voor de vakken is 7,3 m (de inrit komt erop uit). Een inrit van ~8 m naar de weg. Aan de weg
  een eigen bord met logo op twee palen (geen wegwijzer). Het meer ligt aan de overkant van de weg en speelt geen
  rol. Geen gekruiste dakspanten op de nok (oogden als losse puntjes); balkkoppen steken hooguit 0,2 m uit.
- **Zagerij Pinewood Timber** (`buildSawmill` in `places/attractions.js`, kwaliteitsslag Z-A: doorontwikkeld, geen
  nieuw concept): open houtplaats in het bos, de indeling blijft (hal achterin, stammen rechts, planken links,
  zaagselberg, kantoortje met PINEWOOD TIMBER aan de weg). De zaaghal is 5,5 m (hal) met een rood zadeldak, crème
  windveren, een ventilatiekap op de nok, kopgevels van planken met latten en palen met schoren aan de open voorkant.
  Het werk is zichtbaar: een stammenbrug met kettingen voert van de stammen naar de opening in de rechter kopgevel,
  de stam schuift over de zaagtafel naar de draaiende zaag, links komen de planken over een rollenbaan naar buiten,
  een afzuigbuis op een paal loopt door het dak naar de zaagselberg. De stam schuift van de stammenbrug (rechts) over
  de hele tafel naar de zaag aan de linkerkant, bij de rollenbaan waar de planken de hal uit gaan. Het grind heeft een natuurlijke rand en
  wielsporen; het kantoortje een veranda met afdakje, lantaarn en bankje en een kachelpijp die rookt.
- **Pinewood Cinema** (`places/cinema.js`, kwaliteitsslag B-A met B-B): de rode art-deco doos blijft. Alle kanten
  af: pilasters met gouden kop rondom, gouden randen op de getrapte kroon met een gouden zonnewaaier, op de zijgevels
  posterkasten en een nooduitgang met gouden afdakje en lampje, achterop een dienstdeur en airco-kasten op het dak (geen toneelhuis: voegde niets toe).
  Het gele CINEMA-bord is 9 m (ruim boven de kroon) met lopende lampjes langs de rand, net als de luifel (ook op de
  kopse kanten). De indeling van het parkeerterrein blijft (twee rijen met de neus naar de bioscoop; een opzet met
  één rijbaan en boomeilanden is afgewezen). Het asfalt van het parkeerterrein begint precies waar het plein ophoudt
  (geen stoep over het parkeerterrein). Het plein loopt alleen aan de kant van Downtown door tot de rand van het
  kavel (zijplein) en gaat over de hele lengte over in het **plantsoen**: zijplein, de strook ernaast en
  de hoek van Business boven de bank zijn **één vloer** van terrazzo op stoephoogte (crème met spikkels, zonder rode band langs de
  randen: afgewezen); alleen de stoep langs Cedar Street en het eind van Main Street blijft stoeptegels. Voor de
  deuren een halve zon in rood en goud, op het zijplein een art-deco ster met een gouden lijn. **Bomenplein** (gekozen T1,
  ronde 6; `cinemaGreen` en `businessPlaza` in `downtown.js`; vervangt het gazon P2 en eerder het uitgaansplein met
  masten): een terrazzo plein met **bomen in grasvakken** (2,4 m, lage stenen rand) op **één raster van 4 m** in lijn
  met Main Street, twee rijen aan weerskanten van de as van Main Street; het raster loopt door op het **pleintje naast
  het hotel**, zodat de twee pleintjes als één plein lezen. Bankjes tussen de bomen (geen kiosk op het plein: afgewezen), een gewone lantaarn (het eilandmodel)
  aan het eind van de as bij de bioscoop, een strook gras onder de filmposters op de zijgevel en het terras van
  Starlight Cafe (bistrotafels met groene parasols) voor de bank. Alles los. **De stoep heeft
  overal dezelfde breedte (3 m stoeptegels)**, ook rond het hotelblok en langs Cedar Street; het plein begint pas
  daarachter. Afgewezen: één gazon met een pad erdoor of eromheen (smalle paadjes en stroken). Op het zijplein geen
  eigen bomen, bakken of ster: de bomen staan alleen in het raster, zodat het één rustig geheel is. Geen straatmeubels langs de rand naar de bioscoop (geen straat); de smalle kant blijft rustig
  (alleen een lantaarn bij het kassahokje; meer oogde te aangekleed).
- **Sheriff's Office** (`vehicles/police.js`, gekozen P1, "zulke gebouwen wil ik"): moderne county-sheriff tussen het
  dorp en het vliegveld (op de oude plek van de school). Kantoorvleugel van twee lagen (natuursteen onder, donkere baksteen
  boven, bronzen kozijnen), in het midden een hoog stenen entreepaviljoen met glazen pui, bronzen luifel met SHERIFF'S
  OFFICE en het embleem (gouden ster in een ring); links de dichte cellenvleugel met spleetramen, rechts de
  arrestantengarage (sally port) met roldeur en daarnaast de dienstparkeerplaats met de vier politieauto's (hek langs
  achter- en buitenkant, voorkant open naar het plein). Bezoekersvakken voor de gevel, drie vlaggen (VS, staat, county) op het gras voor de
  cellenvleugel, radiomast achter de cellen, bos rondom.
- **Pinewood School** (`places/school.js`, gekozen S1): klassieke bakstenen school van twee lagen (jaren 20) aan de South
  Link, met een entreepartij van natuursteen (boogdeur, bordes, naam in de steen), een gymzaal erachter en een naambord
  aan de weg. Voorrit zoals in Amerika: stoep langs de gevel, busvak aan de stoep naast de entree (de deur blijft vanaf de
  weg zichtbaar), rijbaan en één rij parkeervakken langs de wegkant. Het basketbalveld hoort bij de school: zijdeur met een
  pad ernaartoe (de ramen beneden schuiven op voor de deur; het pad houdt op bij het groene veld om de baan, niet
  eroverheen); geen hek eromheen (open veld oogt mooier). Deur, boog en raam liggen óp de stenen entreepartij (niet
  erin, anders vallen ze vanuit een hoek weg). Bos rondom.
- **Pinewood Community Hospital** (`places/hospital.js`, gekozen H2, modern streekziekenhuis): aan het eind van
  Hospital Drive op de heuvel boven Willow Pond. **Geen keerlus**: Hospital Drive klimt over de flauwe zuidkant van de
  heuvel en buigt op het eind recht naar de ingang, als een T op de rijbaan langs de gevel (daar keer je, onder de
  overkapping zet je af); zo ligt het gebouw verder van de weg erachter. **Compact** (gevel 48 m; de eerste opzet
  van 74 m was te groot) en **recht op de weg erachter**, met daartussen een strook dicht bos van ~25-35 m. Laag:
  stenen voet, houten planken, bronzen kozijnen. In het midden een glazen hal van twee lagen onder een diep plat dak,
  ervoor een overkapping (4,5 m vrij) met PINEWOOD COMMUNITY HOSPITAL op de dakrand; links de poliklinieken (1 laag),
  achter de hal de beddenvleugel (2 lagen, lichte steen), rechts de SEH met een ambulancegarage (twee roldeuren) en
  een rood ambulancedak met EMERGENCY. Rijbaan langs de gevel (7,3 m) met vier vakken links (twee blauwe) en acht
  rechts; drie vlaggen op het gras rechts van de inrit, helikopterplatform met windzak naast de SEH; de voorkant naar
  Willow Pond blijft open. Het kavel ligt aan de oostkant van de heuveltop (het land zakt naar het westen weg), zodat
  er nauwelijks opgehoogd hoeft te worden; flauw talud (26 m), niet te dicht bij de lagere wegen eromheen. Blauwe wegwijzer HOSPITAL bij het begin van
  Hospital Drive.
- **Tankstation NORTH STAR** (`places/gas-station.js`, M3 zonder wasstraat, compact; één station op het eiland): aan
  de North Link recht tegenover Pinewood Mall (oostkant van de weg), in de stijl van de oostkant van de mall (Pinewood
  Outfitters en de winkeltjes onder de galerij), want daar kijkt het op uit. Een winkel van 14 x 10 m met een voet van
  natuursteen, donkere baksteen en een bronzen pui die om de hoek loopt, een glazen schuifdeur (2,5 x 2,4 m),
  NORTH STAR in lichte letters met de gouden ster op de baksteen, en een galerij op cederpalen met een stenen voet en
  een groen plat dak langs de pui. Een luifel (18 x 11 m, 4,8 m vrij) met een donkergroene rand, NORTH STAR en de ster,
  een witte lichtband en lampen in het plafond, op twee zware cederpalen met een stenen voet midden op de
  pompeilanden (de rijstroken blijven vrij); twee eilandjes met elk twee pompen (acht plekken), gele aanrijpaaltjes en
  een ruitenwisserstandaard, een betonnen plaat eronder. Vier vakken voor de winkel met een rijbaan van 7,3 m die
  ophoudt bij een verhoogd plantvak met een haag; twee inritten (6,8 m). Het hele terrein ~43 x 31 m (de eerste
  opzet van ~54 x 36 m was te groot naast de mall). De prijspaal (stenen voet, cederpaal, groen paneel met de ster en
  plaatjes van benzine en diesel, geen cijfers) staat dwars op de weg naast de rechter inrit; geen wegwijzer (de
  prijspaal is het naambord). Ijsbak, propaankooi, luchtpaal, prullenbakken, containers en ruitenwisserstandaards zijn
  omver te rijden; luifel, pompen, paaltjes en winkel vast.
- **Sunset Point** (`places/sunset-point.js`, gekozen U2, picknickplek): aan het eind van Cape Road op de westkaap,
  een kleine dagrecreatieplek zoals in een staatspark. De keerlus blijft leeg; ernaast een parkeerhofje van grind
  (twee rijen van vier vakken, neuzen naar buiten, rijbaan 7,3 m) dat direct op de weg aansluit. Aan de westkant (de
  ondergaande zon) een open paviljoen van ceder op veldstenen voeten met een groen zadeldak (7 x 11 m, nok 5,2 m) en
  vier picknicktafels, een gemetselde barbecue en een toiletgebouwtje van veldsteen en planken (deuren naar de weg).
  Geen losse tafels of bankjes op het gras (besluit eigenaar); een grindpad naar de punt met een **uitkijkpad** zoals in een Amerikaans park: een pad (2,4 m) langs de rand dat het land volgt, aan de zeekant een laag muurtje van veldsteen (~0,75 m) als één doorlopende vorm met een ronde crème deksteen die vloeiend meeloopt en aan de uiteinden zacht wegzakt (geen pijlers of torentjes, geen terras: afgewezen), en een uitlegbordje (schuin paneel op twee paaltjes, getekend beeld van zon, eilandjes, zeehond en meeuwen, geen tekst; omver te rijden); voor de kaap drie hoge rotseilandjes met een paar dennen en een loofboom (lage eilandjes afgewezen), een infobord met een
  getekend kaartje (geen tekst) en een bruin parkbord SUNSET POINT op een veldstenen voet aan de weg (geen
  wegwijzer). Geen lantaarns (natuur). Verder open met windgebogen dennen aan de randen. Prullenbakken en het
  infobord zijn omver te rijden.
- **Pinewood Airfield** (`vehicles/flight.js`, gekozen D2): geen verkeerstoren (te groot voor zo'n veld). Wit
  stationsgebouwtje uit de jaren 40 met afgeronde kop, blauwe banden en een bescheiden uitkijkterras; een halfronde
  golfplaathangar PINEWOOD AIR; links de landbouwvlieger PINEWOOD AG AIR (stalen loods met blauw lessenaarsdak, twee
  tanks, geel spuitvliegtuig); draaiend groen-wit baken op een vakwerkmast. Geen loket voor rondvluchten (afgewezen).
  **Beide vliegtuigen zijn bestuurbaar** (zelfde besturing; `CRAFTS` in `vehicles/flight.js`, er vliegt er één
  tegelijk, een stilstaand toestel is een obstakel). Het spuitvliegtuig is een echte sproeivlieger: laagdekker met
  staartwiel (staat met de staart omlaag), lange motorkap met uitlaten, sproeitank voor een hoge glazen cabine met
  draadsnijder, vleugel met V-stelling en sproeiboom met sproeiers, windmolenpompje, grote banden, drieblads propeller,
  geel met de blauwe bies van AG AIR; het staat voor de loods met de neus langs de baan.
- **Pinewood Garden Center** (`places/garden-center.js`, gekozen U1): een echt tuincentrum, dichter bij de weg. Een
  venlo-kas (rij glazen zadeldakjes, aluminium stijlen, open luchtramen) op een veldstenen voet, in het midden een
  entreepaviljoen van ceder op veldsteen met een donkere luifel met spots en PINEWOOD GARDEN CENTER op de gevel;
  rechts café THE POTTING SHED als glazen kop (zonder dakruiter; binnen een houten vloer, toonbank met
  espressomachine en vitrine, schappenwand, tafeltjes, groene hanglampen en veel planten) met ervoor een terras met parasols en bakken siergras;
  links een schaduwhal (palen met donker schaduwdoek) boven de buitenplantjes. Geen lichtslinger (afgewezen). De
  parkeerrijen, de boomkwekerij TREE NURSERY, het seizoensplein (pompoenen, kerstmarkt), de wegwijzer en het bos naar
  Pinewood Farm blijven. Kwekerij, parkeerplaats en seizoensplein vullen samen de rechthoek van het terrein (één
  voorrand; het seizoensplein houdt rechts op in lijn met het caféterras); geen bloembakken aan de weg; het bord aan de weg staat op een veldstenen voet; het bos komt tot dicht
  op de randen.
- **Pinewood Mall** (`places/mall.js`, gekozen X3 met de indeling uit de laatste pitch): van links naar rechts de
  supermarkt PINEWOOD MARKET (19 m), de overdekte mall (22 m, stenen entreepaviljoen met glazen pui, bronzen luifel met
  PINEWOOD MALL, lichtstraat; blijft zoals hij is), twee winkeltjes BAKERY en DINER onder een galerij op cederpalen
  (14 m) en PINEWOOD OUTFITTERS (13 m, veldsteen en ceder, groene puntgevel met wit naambord). Natuursteen onder,
  donkere baksteen boven, bronzen kozijnen (zoals het sheriff's office). **Niet alle panden even diep** (supermarkt en
  mall diep, winkeltjes ondiep). Een stoep langs de hele gevel. **Parkeren zoals in Amerika**: vier dubbele blokken (rug aan rug, 38 vakken)
  symmetrisch voor de gevelrij; de rijpaden tussen de blokken en langs de linker- en rechterhaag zijn eenrichting,
  één strook (4,8 m); de rijbaan langs de winkels en de achterste rijbaan waar de inrit (8,8 m, in het verlengde van het
  middelste rijpad) op uitkomt zijn tweerichting (7,3 m). Eilanden met bomen aan de uiteinden van elk blok,
  karrenstallingen in een vak. **Geen** pijlen, zebrapaden, groene middenstrook, weg achter of naast de winkels, of rij
  bomen langs de weg. Rondom het parkeerterrein een lage haag (open bij de inrit en langs de stoep) op de rand van het
  asfalt; het asfalt houdt aan beide kanten ~2,9 m binnen de gevelrij op, daarbuiten gras. Naar de weg gras met de
  stenen zuil links naast de inrit en losse bomen en struiken in groepjes (geen rij), de zuil blijft vrij. Ruim afstand tot de rivier (~8 m) en de
  zijweg (~4 m). Parkeerlampen alleen langs de randen, **in** de haag; op de eilanden bomen. Karrenstallingen staan in
  de lengte van het vak. Op de stoep niets in elkaar: geen lantaarn in een paal van de galerij, bankjes naast de
  plantenbakken (niet erin). De zuil is ~11 m hoog met een groot paneel in drie regels: logo, PINEWOOD, MALL (de naam
  over de volle breedte, goed leesbaar vanaf de weg), daaronder de winkels. Achterkant: een stoep achter alle panden
  (loopt over in die van de buren, langs de zijgevel waar een pand dieper is), **geen** stoep langs de zijkanten naar
  voren; roldeuren voor de bevoorrading, dienstdeuren met lampje en afvalcontainers (omver te duwen). Geen weg achter
  de winkels.
- **Logo's van bedrijven** (`core/logos.js`, logorondes december 2026): eenvoudige vlakke vormen met een **dikke
  inktlijn** (ook om de vlakken binnen het logo), een tikje modern, en per merk **een eigen lettertype dat past bij
  het beeld en de functie** (vrije Google Fonts; in het logo omgezet naar vormen). Geen schaduwtinten of boogtekst.
  De naam staat altijd helemaal op één ondergrond: niet half over de rand van een vlak, niet buiten het logo en niet
  achter een vorm. Lichte tekst op een kleurvlak krijgt een inktrand; donkere tekst op een lichte ondergrond niet.
  Een bord met het beeldmerk en de naam ernaast zet de naam in de letters van het merk. Gekozen:
  North Beach Motel (gestapeld schuin paneel met ster, Righteous), Pine Burger (op één regel, Luckiest Guy), Pine
  Coffee (beker met den, Urbanist), Pinewood Mall (de tas, naam eronder, Righteous), Pinewood Timber (zaagblad, Bebas
  Neue), Piney's (ijsje zonder lijnen in het hoorntje, Fredoka), Moose Lake Lodge (eland bij zonsondergang, Zilla
  Slab), Pinewood Air (opstijgend vliegtuig boven de dennen, Racing Sans One), Pinewood Garden Center (ovaal
  woordmerk met blad, Grandstander), Lobster Shack (script boven een golf, Damion met Teko), Pinewood Fair (houten
  achtbaan tussen de dennen, Bungee), Pinewood Cinema (de zaal van bovenaf: doek en drie rijen, Urbanist), Pinewood
  Outfitters (donker vlak met berg, Patua One), Pinewood Market (mand met fruit, liggend, Fredoka), Pinewood Farm
  (rode schuur met naam in een balk, Arvo), Sunny Acres (zon boven de wei, Chewy), The Potting Shed (donker vlak met
  bloempot, Pangolin), Starlight Cafe (S4: script in een groen veld met een vallende ster, Yellowtail; op de gevel
  boven de luifel alleen het veld, zonder CAFE), Lakeside Bank (B3b: zegel met den, zon en meer in een ronde schijf,
  Domine; met de naam in goud in de donkere steenband boven de ingang), Northwoods (N11: noordster boven de boomgrens
  in een rond embleem, Staatliches; het embleem als rond uithangbord, beeldmerk en naam op de naamband), Pinewood
  Hotel (H56, hoger segment, na elf rondes: Pinewood in Bodoni Moda met een gouden dennentakje liggend en gecentreerd
  erboven, HOTEL in Tenor Sans tussen gouden lijntjes; alles op één as, een takje opzij oogde scheef; in het spel de
  takje vóór de naam in Bodoni-goud op zwart op de luifel, HOTEL in dezelfde letters op het verticale bord; geen rond
  bord of los takje erboven (oogde gek, viel weg tegen
  de baksteen). Bij een logo aan de gevel telt zichtbaarheid: een massieve vorm die van ver leest, fijne lijnen
  alleen als detail van dichtbij.
  **Waar de nieuwe logo's hangen**: tuincentrum op de gevel (logo met naam) en op het bord aan de weg (het hele
  logo), The Potting Shed op de pui van het café, Lobster Shack in de punt van de gevel, Pinewood Fair op de poort,
  Pinewood Market en Pinewood Outfitters op hun gevel en op de zuil (net als PINEWOOD MALL op de luifel), Sunny
  Acres op beide kopgevels van de melkstal. **Niet** op de bioscoop (posterkasten of zijgevel: oogde gek; het gele
  CINEMA-bord is het naambord) en niet boven de kraam van Pinewood Farm (oogde gek; de wegwijzer blijft). Die twee
  logo's staan wel in `logos.js`.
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
  natuurlijk (wild bos en struiken, geen pad langs het water). Op de westrand loopt Main Street door tot de rivier
  (zie Panden, westkant): Mill Plaza in het verlengde van Main Street en zo breed als Main Street (het raster blijft
  symmetrisch), met een fontein op de as, links en rechts twee bomen in een rij, bankjes, een terras met parasols voor
  de koffiezaak en een bloembak aan de rivierkant; geen lichtslingers. Panden in een blok sluiten op elkaar aan (geen
  kieren). Elm park is natuurlijk: bomen en struiken in onregelmatige groepjes, één slingerend pad dat haaks op de
  stoep aansluit, ruim van een stoephoek (nooit langs of over een stoep). Daarachter Elm park tot de valleiweg, met één pad van de
  Knitting Mill naar Lake Avenue en het elandbeeld op een rond pleintje ten zuidwesten van het pad.
- **Straten even breed als op de rest van het eiland** (9,6 m, 2 x 4,8 m) met dezelfde markering (witte kantlijn,
  gestreepte gele middenlijn); het voelt als één wegennet. **De stoep is overal even breed** (3 m).
- **Stoepen lopen overal door**: elk blok loopt van stoeprand tot stoeprand met stoep rondom; geen gras- of
  asfaltstrook tussen blok en straat. **Nergens gras door de stoep**: ligt het land of de valleiweg achter een blok
  hoger, dan staat er een keermuur (veldsteen met crème deklijst, grastalud erboven) op de rand van de stoep; ligt de weg vlak achter de muur
  (zoals de valleiweg achter de rijtjeshuizen aan Elm Street), dan ligt het gras gelijk met de weg (een getrapt
  grastalud is afgewezen). Is er
  achter de panden ruimte genoeg, dan liever geen muur: het blok houdt 3 m achter de panden op (een stoep) en het
  land loopt als grastalud op (achter de bank en CEDAR & PINE; de keermuur stond daar te ver). Geen parkeerstroken langs de straten; kantoren en het hotel parkeren ondergronds (inrit met garagedeur in de gevel), geen parkeerterreinen.
- **Panden (herziening december 2026, gekozen indeling A: klassieke Main Street)**: alle panden volgens de
  kwaliteitsslag, het stratenplan bleef. **Laag**: gewoon 2 lagen (~8 m); een paar panden hoger, hooguit 4 lagen, en
  dan nooit op een hoek maar midden in een blok (in bochten zwaait de camera over de hoekpanden). Staat een hoger pand
  toch in de zwaai van de camera (de rijen aan Elm Street hebben overal een zijstraat tegenover zich), dan ligt de
  bovenste laag terug met een dakterras ervoor. Bewaakt door de camera-test (`tools/audits/camera-occlusion.mjs`:
  de auto hooguit 0,5% van de rijtijd verstopt, geen route boven 5%). **Niet uniform per blok**: panden verschillen
  in breedte, hoogte en kop; buren verschillen altijd in kleur en kop (variatieregel, downtown-test). Panden in een
  blok sluiten op elkaar aan (geen kieren). Midden in het middenblok een steeg met achteringangen.
  **Winkelpanden** (gekozen MC, gemengd met MA en MB; `downtown-shops.js`): vooral gerestaureerde oude baksteen (rood,
  geel, bruin) met strakke zwarte stalen puien (grote ruiten, bovenlicht, de naam op een band erboven, zwarte of effen
  luifels) en uithangborden haaks op de gevel (in een rij nooit twee naast elkaar); kroonlijsten met consoles,
  borstweringen en boogramen. **Weinig nieuw**: hooguit één nieuw pand per gevelrij (natuursteen, donkere baksteen,
  brons, zoals het sheriff's office). **Niet alles baksteen**: hooguit 60% van de gevels; de rest houten planken
  (clapboard, geverfd), pleister of steen. Hoekpanden zijn meestal recht of hebben de etalage om de hoek;
  **afgeschuind alleen als uitzondering** (hooguit één per blok, niet op elke hoek). Boven de naamband
  zwanenhalslampjes. Main Street: zes panden van 2 lagen, PINEWOOD BOOKS (3 lagen) midden in de rij.
  **Wonen aan Elm Street** (gekozen WC2; `downtown-homes.js`): oude bakstenen rijtjeshuizen van 2 lagen (woonmaat),
  **geen stoeptrapjes**: alle voordeuren aan de stoep. Elk huis verschilt van zijn buren in de kop (puntgevel,
  kroonlijst, borstwering, mansarde), de entree (stenen portiek met lantaarn, twee treden met afdakje, gedeelde diepe
  portiek bij een twee-onder-een-kap) en de ramen (erker, breed raam, zwarte of crème kozijnen). Midden in de
  zuidelijke rij ELM COURT (3 lagen: natuursteen, donkere baksteen, brons, inspringende balkons; de bovenste laag
  teruggelegd met een dakterras). Ook aan de Elm-kant van het Business-middenblok rijtjeshuizen.
  **Business** (gekozen BC2, oud en nieuw; niet lomp: slanke staande ramen, lichte lijsten, massa opgeknipt;
  `downtown-business.js`): PINEWOOD HOTEL aan Main Street als hoofdpand van 4 lagen (10 m, luifel met de naam,
  verticaal HOTEL-bord met lampjes) met erachter aan de meerweg een vleugel van 3 lagen met de inrit van de
  ondergrondse garage (roldeur, P-bord), zodat het als twee panden oogt; aan Cedar Street LAKESIDE BANK (lichte steen,
  pilasters, 2 hoge lagen ~9 m; per vak een diepe stenen omlijsting met sluitsteen en bronzen kozijnen: beneden een
  hoog raam met middenstijl en bovenlicht, een bronzen borstwering op de verdiepingsvloer, boven een raam; in het
  midden een stenen portaal met bronzen dubbele deur en trede; één glasplaat over twee lagen oogde niet als bank) met **Starlight Cafe** op de begane grond aan het plantsoen
  (glazen pui, groene luifel, naam op de gevel), daarnaast het nieuwe kantoor CEDAR & PINE (natuursteen, donkere
  baksteen, brons; de derde laag teruggelegd met dakterras en pergola) en op de hoek een winkel. Hoeken 2 lagen
  (winkelpanden). Het blok naast de bioscoop houdt 3 m stoep achter de panden; daarachter een grastalud naar de valleiweg (geen keermuur).
  **Westkant** (gekozen MP1: Main Street loopt door tot de rivier; `downtown-west.js`): geen aparte fabriekswijk.
  Mill Plaza voelt als het laatste stuk van Main Street: aan beide kanten en langs Oak Street winkelpanden zoals aan
  Main Street (geen oude winkels met trap- of puntgevels: pasten niet; geen apart kantoor). In de rij aan de zuidkant
  staat **THE KNITTING MILL** (gekozen G1, ronde 5; de brouwerij was te groot en lomp en las als een winkelpand): een
  oude breifabriek van 2 lagen (werkmaat), nu kantoren (geen terras: hoort niet bij een kantoorpand);
  beneden per travee een stalen pui, boven gelijke loftramen onder segmentbogen, een gemetselde kroonlijst, plat dak
  met een houten watertoren als herkenningspunt (~13 m). Geen schoorsteen, geen hal erachter. MILL LOFTS aan de meerweg (fabrieksbaksteen, stalen
  loftramen onder segmentbogen): de uiteinden 2 lagen, het midden 3.
  **Stadhuis en Town Hall Square** (gekozen combinatie 3; `downtown-hall.js`, plein in `downtown-parks.js`): een
  county courthouse van lichte steen **midden op het gazon**, de voorkant naar het meer (altijd), en aan Main Street
  een gelijke tweede gevel (met een hellingbaan), zodat er geen achterkant is. Twee vleugels van 2 lagen op een
  stenen sokkel, middenpaviljoen met vier zuilen, PINEWOOD TOWN HALL in het hoofdgestel, fronton met klok, een
  koperen koepel op een trommel met lantaarn (~16 m). Eén recht pad van het zebrapad bij de pier tot Main Street
  (zebrapaden aan beide kanten), dwarspaden naar Oak en Maple Street, vlaggen bij de trap aan de meerkant (ze waaien
  naar buiten, niet voor de zuilen), een monument (obelisk) en bankjes; bomen aan de randen, niet op de hoeken
  (camera).
  **Geen hoektoren**: de herkenningspunten zijn de koepel van het stadhuis en de watertoren van de Knitting Mill.
  **Namen**: bedrijfsnamen direct op het gebouw (een band boven de pui of letters in de steen), niet op een los wit
  bord.
- **Straten aangekleed** (`downtown-street.js`): langs elke straatkant op de stoeprandlijn tussen de lantaarns een
  boom in een rooster en op de kwarten om en om een bankje (gezicht naar de straat; naar de gevel op 2 m oogde gek), plantenbak, fietsenrek (soms
  met fiets) of krantenbakken; per blok één blauwe brievenbus. Alles los omver te rijden; de looproute langs de
  gevels blijft vrij.
- **Hotelgarage**: open roldeur met de helling omlaag, asfalt over de stoep en de berm tot de meerweg (trechter
  4,4 -> 6,8 m).
- **Bestrating in de parken volgt de helling** (kerstboom, elandbeeld): geen verhoogde schijf of plateau.
- **Daken** (gekozen C, rijk aangekleed; `places/roof-kit.js`, `dressRoof`): op elk plat dak staat wat er in het echt
  staat, per soort pand: oude baksteen een schoorsteen achterin, airco-kasten, ontluchtingspijpjes, een dakluik en soms een
  kanaal of antenne; houten panden zonnepanelen of een schotel; nieuwe panden en kantoren airco met kanaal en
  zonnepanelen; het hotel een liftopbouw met drie grote airco-kasten; de bank grote airco-kasten; rijtjeshuizen
  schoorstenen op de scheidsmuren (puntgevel en mansarde alleen een schoorsteen); PINEWOOD BOOKS een dakterras met
  plantenbakken en een parasol. Voorin 1,5 m vrij; elk pand een eigen indeling (vast getal per pand). Niet op The
  Knitting Mill (de watertoren blijft het herkenningspunt) en niet op het stadhuis.
  **Ook buiten Downtown** staat op elk plat dak wat er hoort, naar functie: supermarkt een rij grote airco-units en
  een koelinstallatie; de mall airco naast de lichtstraat (die blijft vrij); de diner een afzuigkap; het Sheriff's Office
  airco op de kantoorvleugel, schotel en antennes (radio), ontluchting op de cellen, een afzuiger op de sally port; de
  school een schoorsteen van de stookkelder en airco, de gymzaal grote afzuigkappen; Pine Burger alleen op de keuken
  (afzuigkap, luchttoevoer; het stalen dak blijft leeg); Pine Coffee een kleine airco; het motel ontluchting per paar
  kamers en schotels, de wasserij een drogerafvoer en boilerpijp; de bioscoop een afzuigkap tussen de airco-kasten.
  Schuine daken, glas (kas) en het terras van het vliegveld blijven leeg.
- **Geen dode achterkanten**: een pand waarvan je de achterkant ziet (geen buurpand erachter) krijgt ramen per
  verdieping, een achterdeur met lampje en vuilnisbakken (`backFacade`); rug aan rug blijft dicht.
- **Lantaarns** (het eilandmodel, zie Stijl): op elke hoek van elk blok en
  halverwege zijden langer dan 24 m (hooguit 16 m uit elkaar); twee brandkranen per blok op tegenover elkaar
  liggende hoeken.
- **Wijken**: Town Hall Square, Main Street, de westkant, Business (volgt de schuine rand van de bioscoop), Elm
  Street (aan beide kanten rijtjeshuizen tot aan de stoep, geen voortuinen), Lake Park (pier met roeiboten,
  het wandelpad langs de oever, kerstboom naast de as, muziekkapel B met koperen koepel, ijskiosk A van Piney's), Elm park.
- **Lake Park**: de kerstboom op een ronde bestrating die de helling volgt (geen verhoogd plateau); de muziekkapel
  met het trapje naar het middenpad en een recht pad ernaartoe (geen bankjes ervoor); geen lantaarns op de pier; het
  ijskiosk landwaarts van het pad met de tafeltjes ertussen. **De oever** (gekozen O1, ronde 6; de Lakewalk, een
  plankier met leuning op de waterlijn, is weg: hij zette een hek voor het meer): gras tot het water met de zandrand,
  riet en waterlelies, en **één grindpad (2,4 m) alleen in Lake Park** (`places/lake-trail.js`, ronde 7; een pad rond
  het hele meer met voetbruggetjes is afgewezen) op ~6,5 m van het water, tussen het water en de meerweg; het volgt het
  land en houdt aan beide einden van het park op met een rond eind in het gras (niet aansluiten op de weg: afgewezen). Bankjes aan de waterkant van het pad met
  het gezicht naar het meer, lantaarns (het eilandmodel) aan de landkant. Buiten het park een natuurlijke oever zonder pad. **Elm park**: het pad blijft overal ~4 m van de stoepen en uit de
  aanloop naar de valleiweg (geen hobbels), twee bankjes langs het rechte stuk aan de buitenkant van de bocht,
  evenwijdig aan het pad en ernaar toe gedraaid, bloemperken aan weerszijden van de ingang.
- **Maten**: de maatstaf van het eiland (zie Schaal; werken: begane grond 4,0 m, verdieping 3,4 m, deur 2,5 m;
  wonen: verdieping 3,0 m, deur 2,2 m). Panden niet verkleinen om ze lager te maken: minder lagen. Lantaarns 4,3 m.
  Meten: `tools/audits/proportions.mjs` (deur, raam en verdieping per gebouw), `tools/audits/camera-occlusion.mjs`.

## Straatbeeld

- **Gekozen C** (ronde 7A; `world/street-furniture.js`). **Verkeerslichten** op vier kruisingen in Downtown: Main
  Street met Oak en Maple Street (Main Street heeft er maar twee; de bocht bij Cedar is geen kruising) en Elm Street
  met Lake Avenue en Cedar Street (waar het verkeer van de valleiweg binnenkomt). **Twee masten per kruising** op
  schuin tegenover elkaar liggende hoeken (zwart staal, 7 m, de kleur van de lantaarns), **op de hoek zelf** (de plek
  van de hoeklantaarn: de mast draagt de lantaarnkop van het eiland op een korte beugel, zodat er één paal op de hoek
  staat), elk met twee rechte armen even hoog (6,4 m), zonder schoorstang: een korte over de eigen rijstrook en een
  lange over de hele dwarsstraat; **één licht per aanrijrichting** boven de rijstrook (twee lichten per rijstrook en
  een mast per richting was te veel voor smalle straten met één rijstrook; masten die langs de stoep opschoven naast
  de lantaarn oogden gek). Onder elke arm een groen straatnaambord en op de mast voetgangerslichten (oranje hand, wit poppetje); een witte
  stopstreep op het asfalt (geen zebrapaden erbij: die blijven op de as van het plein). Vaste cyclus: 11 s groen,
  3 s oranje, 1,5 s alles rood, dan de andere richting; alle kruisingen lopen in de pas. Twee auto's rijden door
  Downtown en wachten voor rood; de speler mag erdoor.
- **Elektriciteitsnet** (december 2026; `world/power-grid.js`): **één verbonden net** vanuit het **onderstation** aan het
  Timber Trail bij de zagerij (`places/substation.js`, gekozen O2 compact, 14 x 10 m: houten H-portaal, transformator,
  schakelkast, gaashek met prikkeldraad, waarschuwingsbordje als beeld; in het bos, bij de industrie, uit het zicht;
  eerst West Link (open boerenland) en Prairie Road afgewezen). **Alleen draad waar de stroom naartoe gaat**: de route
  is een boom over het wegennet naar elke afnemer (huizen, boerderijen, bedrijven, Downtown); wegen zonder afnemers
  (Cape Road, delen van de kust) hebben geen palen. Hoofdlijn (10,5 m, dwarsarm, 3 draden) waar hij veel afnemers
  voedt, zijlijn (9 m, 2 draden) naar de rest; om de ~40 m aan één kant, op een kruising een aftakking schuin over de
  weg. Een rivier steekt de lijn over tussen twee hogere palen naast de brug (nooit op de brug). **Nooit bij de rode
  hangbrug** (geen paal of draad binnen 25 m; besluit eigenaar). Eindpalen met tuidraad (gele koker). Elke afnemer
  langs de lijn: een aansluitpaaltje met meterkast naast de inrit en een draad vanaf een paal met transformator;
  in de dorpszone (Downtown, de meerweg) een kabel onder de grond vanaf een paal met stijgbuis. **Niet in Downtown**
  of Lake Park, niet in het water, op kavels of opritten. Vast; de draden vallen niet om. Bewaakt door de
  straatbeeldtest (alles verbonden, geen gat, tuidraden, elke afnemer aangesloten).
- **Verkeersborden** op ware grootte (STOP 0,76 m, onderkant 2,1 m) op een gegalvaniseerd paaltje, 1,5 m van het
  asfalt: STOP waar een landweg buiten het dorp op een andere weg uitkomt (YIELD bij een schuine aansluiting),
  SPEED LIMIT 25 bij de vier ingangen van Downtown en 45 op de landwegen (ook de meerweg buiten het dorp). In
  Downtown STOP op de kruisingen zonder verkeerslicht: in alle richtingen waar twee dorpsstraten elkaar raken, alleen
  voor de dorpsstraat waar hij op de meerweg of de valleiweg uitkomt. **Alle borden op ware grootte**: geen onderbord
  ALL WAY (te klein voor leesbare tekst, groter oogde anders; besluit eigenaar). Waarschuwingen als beeld (geel, ruit 0,76 m):
  bochtbord vóór scherpe bochten, herten in het dichtste bos, DEAD END aan het begin van Hospital Drive en Cape Road;
  geelgroen: SCHOOL (vijfhoek) vóór de school, voetgangers bij de twee zebrapaden. Omver te rijden.
- **Reclameborden** (7,3 x 3,7 m, onderkant 3,5 m) op een stalen paal met een loopbrug en drie lampen, langs de
  kustweg in open land, schuin naar het naderende verkeer: Pine Burger en Moose Lake Lodge (het logo met de naam).
  Omver te rijden. Geen parkeermeters (geen parkeerstroken) en geen stoom uit putten (hoort bij een grote stad).

## Lucht

- **Wolken getekend zoals in een tekenfilm** (ronde 6, voorbeeld van de eigenaar): platte, effen vlekken met een
  scherpe, bobbelige ronde rand, zonder lijn, half doorzichtig, in twee tinten (licht met een donkerdere onderrand),
  verspreid over de lucht en kleiner naar de horizon. Afgewezen: bolle wolken met een inktlijn, en zachte wazige
  vlakken. Kleur per tijd: overdag wit, bij zonsondergang roze-paars, 's nachts lavendel op diep blauw. Per weer:
  zonnig een flink aantal vlekken, regen veel en donkergrijs, sneeuw veel en licht, mist geen.
- Zon, maan en sterren gaan achter de wolken langs. Aan de horizon blijft de lucht de mistkleur (perzik overdag),
  naar boven een eigen tint. Zelden (een op de zes heldere nachten) noorderlicht: zachte groene gordijnen.

## Dieren

- **Aantallen naar voorkomen**: eekhoorn 24, eend 12, hert 12, kalkoen 12 (3 groepjes van 4), meeuwen ~44 in
  6 kolonies langs de kust, kip 8 (Pinewood Farm), wasbeer 5, vos 4, bever 3 (aan het water), zwaan 2 (een paar),
  arend 2 (een paar), beer 2 en eland 2 (zeldzaam), koeien op Sunny Acres (geen reigers meer), zeehond 12 (drie
  groepjes op het eilandje en de twee rotsjes). Niet op percelen waar ze niet horen.
- **Zeehonden** (`wildlife/seals.js`, gewone zeehond ~1,75 m): blauwgrijze rug met een paar vlekken, lichte buik,
  ronde kop met lichte snuit en ronde donkere neus. Ze liggen op de stenen net boven het water (bij een steil
  rotsje op platte rotsplateaus aan de voet), tillen af en toe kop en achterflippers op (de banaan), kijken op als
  je nadert, glijden het water in als je te dichtbij komt (ook bij een laag overvliegend vliegtuig), zwemmen met
  alleen de kop boven water en kruipen na een tijdje rust terug op hun plek.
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
  vleugelpunten (ook niet bij de arend); vleugels nooit spiegelen met negatieve schaal. Maten: kalkoen
  ~1,3 m, kip ~0,7, zwaan ~1,5 m, zeearend spanwijdte ~3,4 m; eenden en
  zwanen half in het water.
- Elk dier van drie kanten bekijken (opzij, schuin van voren, close-up) en naast de andere dieren op echte maat.

## Bos en landschap

- **Eilandvorm** (plan A, december 2026; `world/coast-data.js`): een getekende, natuurlijke kustlijn met kapen en
  baaien (westkaap, noordoostkaap), zuidelijk land met een inham, een eilandje en twee rotsjes. De kust wordt
  getekend (lijnen in `coast-data.js`), niet uit een formule. Rivieren lopen door tot in zee: ze buigen pas in de
  laatste ~80 m naar de dichtstbijzijnde zee en waaieren alleen over de laatste ~70 m uit (niet langs de kust; een
  brede strook ondiep water langs de westkaap was te breed). **Strand of klif**: waar de kust bij de uitbreiding
  hetzelfde bleef zoals het was (North Beach, de strandwachttorens); langs nieuwe kust rots op smalle kaappunten en
  strand langs rechte stukken, in baaien en in de inham. **Willow Pond** (~76 x 42 m, ovaal met een golvende rand)
  ligt in het zuidelijke land tussen Hospital Drive en South Shore Drive. **Nieuwe wegen** (`coastRoads` in
  `world/roads.js`): South Shore Drive (vanaf de kruising met de Prairie Road langs de zuidkust terug naar de
  kustweg), de South Link doorgetrokken tot een T op South Shore Drive bij de inham, Hospital Drive (doodlopend, zonder
  keerlus: de weg loopt het terrein van het ziekenhuis op), Cape Road over de westkaap (doodlopend, keerlus van 9 m bij het uitzichtpunt) en de
  Cape Loop over de noordoostkaap (het oude stuk kustweg blijft), waar Fox Lake Road op uitkomt. Een keerlus is een
  ronde asfaltplaat zonder markering; er staat niets op (geen boom, paal of bord). Wegen, kavels en losse
  dingen liggen altijd op het land (kusttest). Strand en gras gaan geleidelijk in elkaar over (geen trede of zaagrand: het opvullen van lage
  plekken loopt 12-40 m van de zee uit, `terrain.js`). Het nieuwe land wordt in stappen ingevuld: wegen, dan terrein, bos en
  Willow Pond, dan per gebouw een eigen pitch.

- **Bos natuurlijk en per gebied verschillend**: het noordwesten (berg, Timber Trail, zagerij) dicht bos, oost en
  zuid open boerenland/kust, rond het dorp open, rond het tuincentrum mag het dicht. Dichtheid per gebied in
  `FOREST_CHARACTER` (`world/island-scenery.js`); op het nieuwe land: de noordoostkaap dicht bos, de westkaap wat
  minder, het zuiden open boerenland met groepjes bomen, het strand en Willow Pond vrij (`collectNewLandForest`).
  Plant met `plantForestPatch`, nooit rijen of ringen langs
  perceelgrenzen; bosrand langs een perceel grillig met `edgeWobble`. Heggen altijd via `createHedgeRun`
  (plat te rijden).
- **Bomen**: zuinig met driehoeken vanwege de aantallen. Herfstkleuren behouden. (De boomvernieuwing staat op
  pauze; eerdere richtingen zijn afgewezen.)

## Kavels op hellend land

- **Talud nooit steiler dan 1 op 3** (december 2026, na het ziekenhuis op de heuvel): een kavel ligt vlak op de hoogte
  van de weg; daarbuiten blijft het land natuurlijk, maar het wijkt hooguit 0,3 x de afstand tot de rand af van de
  kavelhoogte (een talud van 1 op 3,3, met afgeronde knikken, alleen waar het nodig is). Eerst liep het land met een
  vaste overgang van 9-16 m terug, wat bij 4-9 m hoogteverschil wanden gaf (tot 200%, samen ~12.000 m2 steile rand).
  Ook een weg die later het land bijwerkt maakt het talud niet steiler; alleen het wegdek en opritten gaan voor.
- **Bij een nieuw kavel op een helling**: kies de plek zo dat er weinig verzet hoeft te worden (een vlak stuk, niet
  over een heuveltop heen of half op een flank), houd het compact, en leg het niet vlak naast een weg die veel hoger
  of lager ligt (dan blijft een steile berm over, zoals bij de kermis). Meten met `node audits/lot-grading.mjs`
  (afgraven, ophogen en steile rand per kavel).

## Inritten

- **Vaste breedtes, geen uitzonderingen** (`drivewayHalfWidth` in `world/water-lots.js`): 5,0 m woonhuizen,
  blokhutten, de villa en boerderijen (ook een woonhuis); 6,8 m alle publieke bestemmingen; 8,8 m alleen mall en zagerij.
- **Vrij van objecten**: de inrit komt uit op het plein/erf zonder iets te raken; verschuif zo nodig met
  `drivewayLX` en verplaats spullen.
- **Naadloos**: monding tussen berm en asfalt, nooit gras erdoor, symmetrische trechter; grindopritten in de kleur
  van het erf (`DRIVEWAY_COLOR`).

## Voertuigen en spel

- Geparkeerde auto's horen in parkeervakken, nooit op de rijbaan (de test controleert dat).
- **Volgcamera** (gekozen rij2, ronde 6; `CHASE_CAM` in `player/camera.js`): 10 m hoog en 17 m achter de auto, en
  hij kijkt 10-16 m (meer bij hogere snelheid) vóór de auto uit in plaats van op de auto: zo staat de horizon in beeld
  en zie je waar je naartoe rijdt. Eerst keek hij op de auto (26 graden omlaag) en zag je nooit de horizon. Lager
  hangen laat de hoekpanden in Downtown de auto vaker verstoppen (camera-test).
- **Rijbaan op parkeerterreinen** (besluit eigenaar): waar in één richting wordt gereden (bijna overal: de rijbanen
  tussen de vakken; auto's wachten maar op elkaar) is de rijbaan één rijstrook breed, 4,8 m (`PARK_AISLE_ONE`, de helft
  van een weg). Alleen waar verkeer in twee richtingen loopt (de baan waar de inrit op uitkomt, de baan langs de
  winkels) 7,3 m (`PARK_AISLE`, Amerikaanse norm 24 ft). Geen tussenmaten: gemeten van de achterkant van een vak tot het
  volgende vak, de stoep, een haag, een gebouw of de rand van de verharding (bewaakt door
  `tools/tests/parking.test.mjs`). Eerst gold overal 7,3 m; dat was te streng (kostte vakken en ruimte).
- Elk voertuig heeft werkende ruitenwissers (bij regen en sneeuw), koplampbundels vanuit de koplampen, en een
  achteruitsnelheid van hooguit 40% van zijn topsnelheid. Het verkeer geeft richting aan vóór elke afslag (oranje
  knipperlichten voor en achter, aan de goede kant).
- **Botsingen voel je** (ronde 4): de camera schudt kort, de telefoon trilt, en bij een harde klap komt er een kleine
  deuk in je auto op de plek van de klap (hooguit 16 cm). Geen stripeffecten (sterretjes, BAM); wie minder beweging
  wil (`prefers-reduced-motion`) krijgt geen schudden.
- Lading past in de laadbak (een ladder mag achter uitsteken).
- **Minigames** zijn herkenbaar aan een zwevende lichtgroene 3D-pijl boven het voertuig waarin je overstapt, die rustig op en neer
  beweegt ("hier staat iets", niet draaien; `vehicles/minigame-markers.js`): de raceauto bij het motel, de tractor op Pinewood Farm, de bezorgscooter bij
  Pine Burger, de dienstwagen bij het Sheriff's Office en de ambulance bij het ziekenhuis. **Race** (Pinewood Loop): raceauto in een vak bij het North Beach Motel, start en finish op de kustweg
  bij het motel, 40 m vóór de inrit en ruim van een kruising (~90 m). **Bezorgen** (`vehicles/delivery.js`, scooter met een bezorger erop in `vehicles/scooter.js`: eenvoudig speelgoedpoppetje, alles rond en vloeiend, rond hoofd met cartoonogen zoals de dieren en een pet; de bezorger ben jij: hij zit er alleen op als je zelf op de scooter rijdt): drie adressen op de stoep,
  verspreid over Downtown (minstens 55 m uit elkaar); de tijd is de kortste route over het wegennet (beste
  volgorde) op normaal tempo (afremmen voor bochten, even stoppen per adres) plus 10% marge. De route naar het
  volgende adres ligt als lichtgroene pijlenstrook op de weg (opnieuw berekend als je ervan af rijdt); elk adres
  heeft een gouden lichtzuil met nummer en een cirkel waarin je stopt. Bewaakt door `tools/tests/minigames.test.mjs`.
  **Politieachtervolging** (`vehicles/pursuit.js`, Bank Robbery): de dienstwagen (Sheriff Cruiser, groene pijl) staat
  in het rechter bezoekersvak van het Sheriff's Office. Instappen kost geen gezocht-sterren (jij bent de sheriff; zolang
  je erin rijdt geven botsingen alleen punten). Bij Lakeside Bank staat een vluchtauto; groene pijlen op de weg wijzen
  erheen. Op 70 m zien de rovers je en vluchten ze over het wegennet (rechts rijden, afremmen voor bochten, niet
  keren). Ram de vluchtauto tot de schadebalk vol is (een klap vanaf 4 m/s naderingssnelheid telt) of zet hem klem
  (2 s stil met de dienstwagen ertegen): BUSTED en $700 plus tijdbonus. Kwijt (verder dan 240 m, 5 s) of de tijd
  (2:30) op: mislukt. Opnieuw: stilstaan op het vak bij het bureau. Een rood lichtbaken boven de vluchtauto.
  **Ambulance** (`vehicles/ambulance.js`, Pinewood EMS): een witte Amerikaanse ambulance (cabine met hoge opbouw,
  rode band, AMBULANCE en de Star of Life op de flanken, rood-witte zwaailichten, sirene aan bij de start) staat voor de
  linker roldeur van de ambulancegarage. Een dienst is drie meldingen bij een huis, boerderij of bestemming verspreid
  over het eiland (niet bij het ziekenhuis): pijlen op de weg naar een rode lichtzuil met de ster, stoppen in de cirkel,
  3 s stilstaan om de patiënt in te laden, dan naar de SEH onder het rode ambulancedak (blauwe zuil met H). Tijd per
  rit: de kortste route op ambulancetempo plus 30%. $250 per patiënt plus de resterende tijd, $300 bonus voor de hele
  dienst; te laat is mislukt. Opnieuw: stilstaan op de plek voor de garage.
- **Mobiel (aanraakscherm)**: één vaste indeling zonder overlap (zie `styles.css`, blok MOBIEL): linksboven de
  Settings-knop en de minikaart (tik = grote kaart), midden boven meldingen, rechtsboven sterren en snelheid,
  linksonder claxon en sturen, rechtsonder (vliegen) drift, rem en gas. Alle instellingen staan in het
  Settings-paneel, niet als losse knoppen op het scherm. Alle aanraakknoppen hebben één stijl (`.tc-btn`: afgerond
  vierkant, inktrand, crème) in twee maten (`--tc-big`, `--tc-small`); alleen de pedalen hebben een kleur.
  **Geen emoji of tekens die een telefoon als emoji toont** (⚙, ◀, ▶, ▲, ▼, ⛶): iconen zijn getekend (SVG met
  inktlijn en crème, `ICONS` in `core/touch-controls.js`). **Volledig scherm**: op Android met de knop in Settings
  (wordt "Exit fullscreen" als het aan staat); een iPhone kan dat vanuit de browser niet, daar legt de knop uit hoe je
  het spel op het beginscherm zet; vanaf het beginscherm opent het altijd volledig scherm en liggend
  (`manifest.webmanifest`, app-icoon in `icons/`).
- **Verkeer rijdt soepel en volgens de regels**: rechts rijden; afslaan en keren altijd via een vloeiende bocht
  (nooit een sprong of een draai in één beeld); vóór een bocht op tijd afremmen (ook voor scherpe stukken weg);
  niet afslaan als er iets op het kruispunt staat. Bewaakt door `tools/tests/traffic-motion.test.mjs`.
- **Doorduwen (cascade)**: wat geduwd wordt, duwt op zijn beurt wat het raakt. Een geduwde of wegglijdende auto
  duwt de volgende mee en geeft zijn vaart door (naar gewicht); auto's eindigen nooit in elkaar. Een wegvliegend
  los object gooit andere losse objecten om. Auto's botsen met hun echte, langwerpige vorm (auto's in
  naastgelegen vakken raken elkaar niet). Bewaakt door `tools/tests/cascade.test.mjs`.
