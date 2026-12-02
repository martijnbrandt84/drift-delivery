// MAATSTAF VAN PINEWOOD ISLAND: de vaste maten voor gebouwen en voorwerpen (in meters, 1 eenheid = 1 m).
//
// Uitgangspunt: gebouwen en voorwerpen op ware grootte (een Noord-Amerikaans stadje), met royale deuren. Voertuigen
// zijn bewust ~1,25x zo groot (cartoon, beter zichtbaar en bestuurbaar) en dieren hebben hun eigen maat per soort;
// dat zijn de enige uitzonderingen. Bouw nooit "naar de auto"; alleen waar een auto doorheen of onder moet, telt
// de auto mee (garagedeur, overkapping, brug, poort): zie CLEARANCE.
//
// Gebruik: neem maten uit deze module (doorSize, windowSize, floorHeights) in plaats van losse getallen, en meld
// elk gebouw aan met declareScale(g, {...}). tools/tests/scale.test.mjs controleert de opgegeven en de gemeten
// maten tegen de banden van deze tabel. Zie CLAUDE.md, "Schaal".

// De norm komt uit echte Noord-Amerikaanse gebouwen, met één bewuste keuze voor ons eiland: royale deuren (~10%
// groter dan echt, zodat ze naast de auto's van 1,25x goed ogen). De band is de standaard plus/min ~8%. We
// onderscheiden alleen naar functie, nooit naar plek (een appartement in Downtown is wonen, net als een huis).
//   echt: woonverdieping 2,7-3,0 m, woondeur 2,03 m, woonramen 1,2-1,5 m; winkel/kantoor begane grond 3,7-4,6 m,
//   verdieping 3,3-3,8 m, deur 2,13-2,44 m, ramen 1,5-1,8 m, etalage 2,2-2,7 m
// std = de maat om mee te bouwen; [min, max] = de band.
export const DOOR_W = [0.9, 2.4]; // enkel tot dubbel
export const BUILDING_KINDS = {
  // wonen: woonhuis, villa, boerderijhuis, appartement, brownstone, motel, lodge (een verhoogde stenen voet of
  // souterrain telt niet als laag)
  home: {
    door: [2.2, 1.0], doorH: [2.1, 2.4], doorW: DOOR_W,
    ground: 3.0, groundH: [2.8, 3.2], floor: 3.0, floorH: [2.8, 3.2],
    window: [1.3, 1.0], windowH: [1.1, 1.5], sill: 0.9
  },
  // werken en publiek: winkel, kantoor, café, supermarkt, stadhuis, school, politie, hotel, bioscoop
  work: {
    door: [2.5, 1.1], doorH: [2.3, 2.7], doorW: [0.9, 3.6], // brede schuifdeur bij een winkel
    ground: 4.0, groundH: [3.8, 4.4], floor: 3.4, floorH: [3.2, 3.6],
    window: [1.6, 1.1], windowH: [1.4, 1.9], etalageH: [2.2, 2.7], sill: 0.9
  },
  // hal: schuur, loods, hangar, zagerij, brouwerij (een poort, één hoge ruimte, grote ramen)
  hall: {
    door: [4.0, 3.6], doorH: [3.6, 4.8], doorW: [2.5, 5.0],
    ground: 5.5, groundH: [4.5, 7.0], floor: 5.5, floorH: [4.5, 7.0],
    window: [3.0, 1.6], windowH: [1.2, 3.6], sill: 1.3
  },
  // klein: kiosk, kraam, tuinhuis, kantoortje (een loket mag groter dan een raam)
  small: {
    door: [2.1, 0.9], doorH: [2.0, 2.3], doorW: [0.8, 1.2],
    ground: 2.8, groundH: [2.6, 3.2], floor: 2.8, floorH: [2.6, 3.2],
    window: [1.0, 1.0], windowH: [0.8, 1.6], sill: 1.0
  }
};

// Doorgang voor voertuigen (de auto's zijn ~2,3 m hoog en ~2,6 m breed)
export const CLEARANCE = {
  garageDoor: [2.7, 3.0], // hoogte, breedte
  canopy: 4.5, // overkapping tankstation, oprijdak
  bridge: 4.8, // vrije hoogte onder een brug over een weg
  parkingStall: [3.0, 6.0], // breedte, lengte
  barnDoor: [4.0, 4.0]
};

// Voorwerpen buiten (hoogte, m; marge TOLERANCE)
export const TOLERANCE = 0.12;
export const OBJECTS = {
  person: 1.8, // maatfiguur (alleen in tekeningen)
  step: 0.2, // optrede van een traptrede
  railing: 1.0,
  fence: 1.2,
  benchSeat: 0.46,
  table: 0.75,
  streetLamp: 4.3, // lantaarn langs straat en stoep
  parkingLamp: 4.9, // lamp op een parkeerterrein
  pathLamp: 3.4, // lampje langs een pad (lodge, park)
  bench: 0.99, // bank met rugleuning (zitting 0,46)
  benchNoBack: 0.53, // bank zonder rugleuning
  mailbox: 1.2,
  hydrant: 0.8,
  trashBin: 0.9
};

// Maten van een deur en een raam voor een soort gebouw: [hoogte, breedte]
export const doorSize = (kind) => BUILDING_KINDS[kind].door;
export const windowSize = (kind) => BUILDING_KINDS[kind].window;

// Vloerhoogtes (boven de voet) van elke laag: [0, begane grond, +verdieping, ...] en de gevelhoogte
export function floorHeights(kind, floors) {
  const k = BUILDING_KINDS[kind];
  const ys = [0];
  for (let f = 1; f < floors; f++) ys.push(k.ground + (f - 1) * k.floor);
  return { ys, top: k.ground + (floors - 1) * k.floor };
}
// Midden van een raam op laag f (0 = begane grond)
export function windowCenterY(kind, floors, f) {
  const k = BUILDING_KINDS[kind];
  return floorHeights(kind, floors).ys[f] + k.sill + k.window[0] / 2;
}

// Meld een gebouw aan bij de maatstaf: functie (kind), aantal lagen en de gebruikte maten: door (hoogte), doorW
// (breedte), window (hoogte van de gewone ramen), etalage (hoogte van de etalage, alleen werken), ground, floor.
// exception: { maat: 'reden' } voor een bewuste, met de eigenaar afgesproken afwijking (bijv. { window: 'loftramen' }).
// legacy: reden als een bestaand gebouw (nog) afwijkt en er nog een besluit of herstel volgt.
export function declareScale(g, { kind, floors = 1, door = null, doorW = null, window = null, etalage = null, ground = null, floor = null, exception = null, legacy = null }) {
  const k = BUILDING_KINDS[kind];
  g.userData.scale = {
    kind, floors,
    door: door ?? k.door[0], doorW: doorW ?? k.door[1], window: window ?? k.window[0], etalage, ground: ground ?? k.ground, floor: floor ?? k.floor,
    exception, legacy
  };
  return g;
}

// Afwijkingen van een opgave t.o.v. de banden van de functie (leeg = in orde). Maten met een afgesproken uitzondering
// (exception) tellen niet mee.
export function scaleDeviations(s) {
  const k = BUILDING_KINDS[s.kind];
  if (!k) return [`onbekende functie ${s.kind}`];
  const out = [];
  const ex = s.exception || {};
  const check = (key, v, band, what) => {
    if (ex[key] || v == null || !band) return;
    if (v < band[0] - 1e-6 || v > band[1] + 1e-6) out.push(`${what} ${v.toFixed(2)} m (norm ${band[0]}-${band[1]})`);
  };
  check('door', s.door, k.doorH, 'deurhoogte');
  check('doorW', s.doorW, k.doorW, 'deurbreedte');
  check('window', s.window, k.windowH, 'raamhoogte');
  check('etalage', s.etalage, k.etalageH, 'etalage');
  if (s.floors > 1) check('ground', s.ground, k.groundH, 'begane grond');
  if (s.floors > 2) check('floor', s.floor, k.floorH, 'verdieping');
  return out;
}
