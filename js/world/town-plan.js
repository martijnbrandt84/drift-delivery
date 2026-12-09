// =========================================================
// DOWNTOWN PINEWOOD (Lakeside Square): het stratenplan met vaste maten.
// Eén bron voor wegen (roads.js), terrein (terrain.js), rijhoogte (drive-surface.js) en de gebouwen
// (places/downtown*.js). Geen imports: roads.js leest dit bestand.
//
// Afspraken (zie ook ARCHITECTURE.md):
// - Straten zijn recht en lopen langs x of z, en even breed als de wegen op de rest van het eiland (9,6 m);
//   de stoep is overal even breed (WALK).
// - Elk blok loopt van stoeprand tot stoeprand (de rand van het asfalt); de stoep (WALK) ligt binnen het blok,
//   langs alle zijden. Zo lopen de stoepen rond elk blok door en sluiten ze bij elk kruispunt op elkaar aan.
// - Kavels voor gebouwen beginnen aan de binnenrand van de stoep (lotRect).
// =========================================================

export const TOWN_ELEV = 1.50;          // hoogte van de weg in het dorp
export const PAVE_Y = TOWN_ELEV + 0.16; // bovenkant van stoep, plein en kavels (stoeprand ~8 cm boven het asfalt)
export const WALK = 3.0;                // breedte van de stoep (overal gelijk)

// Straten: hartlijn, halve rijbaanbreedte, begin en eind (de uiteinden aan de meerweg en valleiweg worden in
// roads.js op de echte weg gelegd). Namen zijn Amerikaans.
// Alle straten even breed als de wegen op de rest van het eiland (2 x 4,8 m, MAIN_HALF_WIDTH in roads.js)
export const STREET_HW = 4.8;
export const STREET_X = { oak: -29, lake: 0, maple: 29, cedar: 56 };
export const STREET_Z = { main: 110, elm: 142 };
export const TOWN_STREETS = [
  { id: 'oak_st', name: 'Oak Street', axis: 'z', x: STREET_X.oak, hw: STREET_HW, from: 'lake', to: STREET_Z.elm },
  { id: 'maple_st', name: 'Maple Street', axis: 'z', x: STREET_X.maple, hw: STREET_HW, from: 'lake', to: STREET_Z.elm },
  { id: 'lake_ave', name: 'Lake Avenue', axis: 'z', x: STREET_X.lake, hw: STREET_HW, from: STREET_Z.elm, to: 'valley' },
  { id: 'cedar_st', name: 'Cedar Street', axis: 'z', x: STREET_X.cedar, hw: STREET_HW, from: STREET_Z.main, to: 'valley' },
  { id: 'main_st', name: 'Main Street', axis: 'x', z: STREET_Z.main, hw: STREET_HW, from: STREET_X.oak, to: STREET_X.cedar },
  { id: 'elm_st', name: 'Elm Street', axis: 'x', z: STREET_Z.elm, hw: STREET_HW, from: STREET_X.oak, to: STREET_X.cedar }
];
const hwOf = (id) => TOWN_STREETS.find((s) => s.id === id).hw;

// stoepranden (rand van het asfalt)
const W_OAK = STREET_X.oak - hwOf('oak_st');
const E_OAK = STREET_X.oak + hwOf('oak_st');
const W_MAPLE = STREET_X.maple - hwOf('maple_st');
const E_MAPLE = STREET_X.maple + hwOf('maple_st');
const W_CEDAR = STREET_X.cedar - hwOf('cedar_st');
const E_CEDAR = STREET_X.cedar + hwOf('cedar_st');
const N_MAIN = STREET_Z.main - hwOf('main_st');
const S_MAIN = STREET_Z.main + hwOf('main_st');
const N_ELM = STREET_Z.elm - hwOf('elm_st');
const S_ELM = STREET_Z.elm + hwOf('elm_st');
export const N_EDGE = 85.25;                          // noordrand van de blokken (stoep tegen de meerweg)
// achterrand van Business zuidoost: 3 m achter de bank en CEDAR & PINE (de diepste panden, 10 m vanaf de stoep)
const SE_BACK = STREET_X.cedar + hwOf('cedar_st') + 3 + 10 + 3;
// Westrand van de stad: daarachter de groene oever langs de rivier (geen straat langs het water)
export const WEST_EDGE = -58;
const E_LAKE = STREET_X.lake + hwOf('lake_ave');

// Schuine rand van het bioscoopperceel (Business volgt die met 4 m vrij, met een voetpad)
const CIN = { x: 81.7, z: 93.4, yaw: -2.433 };
const cinW = (lx, lz) => {
  const c = Math.cos(CIN.yaw);
  const s = Math.sin(CIN.yaw);
  return [CIN.x + lx * c + lz * s, CIN.z - lx * s + lz * c];
};
const [cA, cB] = [cinW(15, 20), cinW(15, -14)];
// x van de schuine rand bij z (4 m naast het perceel)
export function cinemaEdgeX(z) {
  const t = (z - cA[1]) / (cB[1] - cA[1]);
  const dx = cB[0] - cA[0];
  const dz = cB[1] - cA[1];
  const off = 4 / (dz / Math.hypot(dx, dz)); // horizontale verschuiving voor 4 m loodrecht
  return cA[0] + t * dx - off;
}

// Blokken (stoeprand tot stoeprand). poly: hoekpunten in volgorde (x, z); kind bepaalt de invulling.
// lot: kavel als die afwijkt van 'blok min de stoep' (alleen de huizen aan de zuidkant van Elm Street: aan de
// achterkant 1 m bestrating in plaats van een stoep, want daar ligt de valleiweg).
// kind 'plaza': helemaal bestraat plein; kind 'walk': alleen een stoep (langs het park).
const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const PLAZA_S = S_MAIN; // Mill Plaza is zo breed als Main Street: het raster loopt door
export const MILL_PLAZA = rect(WEST_EDGE, N_MAIN, W_OAK, PLAZA_S);
export const TOWN_BLOCKS = [
  { id: 'loft', kind: 'mixed', poly: rect(WEST_EDGE, N_EDGE, W_OAK, N_MAIN) },
  // het plein is één geheel (geen stoep eromheen): de bestrating loopt tot 0,6 m van de rand
  { id: 'mill_plaza', kind: 'plaza', poly: MILL_PLAZA, lot: rect(WEST_EDGE + 0.6, N_MAIN + 0.6, W_OAK - 0.6, PLAZA_S - 0.6) },
  { id: 'brewery', kind: 'mixed', poly: rect(WEST_EDGE, PLAZA_S, W_OAK, 138) },
  { id: 'square', kind: 'square', poly: rect(E_OAK, N_EDGE, W_MAPLE, N_MAIN) },
  { id: 'business_ne', kind: 'business', poly: [[E_MAPLE, N_EDGE], [cinemaEdgeX(N_EDGE), N_EDGE], [cinemaEdgeX(N_MAIN), N_MAIN], [E_MAPLE, N_MAIN]] },
  { id: 'main_mid', kind: 'shops', poly: rect(E_OAK, S_MAIN, W_MAPLE, N_ELM) },
  { id: 'business_mid', kind: 'business', poly: rect(E_MAPLE, S_MAIN, W_CEDAR, N_ELM) },
  // houdt overal minstens 6 m vrij van de valleiweg (die ligt hier tot 5 m hoger; ertussen een keermuur met talud)
  // Business zuidoost: de stoep achter de panden (3 m) is de rand; daarachter loopt het land als grastalud op naar de
  // valleiweg (slope: geen keermuur, downtown.js)
  { id: 'business_se', kind: 'business', slope: true, poly: [[E_CEDAR, N_MAIN], [cinemaEdgeX(N_MAIN), N_MAIN], [SE_BACK, zAtCinemaX(SE_BACK)], [SE_BACK, 136 + ((80 - SE_BACK) * 7) / 6], [74, 143], [E_CEDAR, 143]] },
  { id: 'elm_south', kind: 'homes', poly: rect(E_LAKE, S_ELM, W_CEDAR, 158.3), lot: rect(E_LAKE + WALK, S_ELM + WALK, W_CEDAR - WALK, 157.3) },
  // stoep langs het park: west van Oak Street (tot het blok van de brouwerij) en de zuidkant van Elm Street
  { id: 'park_walk_oak', kind: 'walk', poly: rect(W_OAK - WALK, 138, W_OAK, S_ELM) },
  { id: 'park_walk_elm', kind: 'walk', poly: rect(W_OAK - WALK, S_ELM, STREET_X.lake - hwOf('lake_ave'), S_ELM + WALK) }
];
// Grond onder en achter de blokken (terrain.js en de keermuren in downtown.js): binnen een blok of binnen
// TOWN_WALL_STRIP buiten de rand ligt het land op het plateau (onder de stoep). De strook is iets breder dan een
// diagonaal van het terreinraster (2,15 m), zodat geen enkele terreindriehoek die het blok raakt omhoog loopt.
export const TOWN_WALL_STRIP = 3.2;
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}
export function townBlockDist(poly, x, z) {
  // afstand tot de rand van het blok; 0 binnen het blok
  let inside = false;
  let d = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    d = Math.min(d, segDist(x, z, xi, zi, xj, zj));
  }
  return inside ? 0 : d;
}
const BLOCK_BOXES = () => TOWN_BLOCKS.map((b) => {
  const xs = b.poly.map((p) => p[0]);
  const zs = b.poly.map((p) => p[1]);
  return { poly: b.poly, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
});
let blockBoxes = null;
export function townGroundIsLow(x, z) {
  blockBoxes ??= BLOCK_BOXES();
  const m = TOWN_WALL_STRIP;
  for (const b of blockBoxes) {
    if (x < b.minX - m || x > b.maxX + m || z < b.minZ - m || z > b.maxZ + m) continue;
    if (townBlockDist(b.poly, x, z) < m) return true;
  }
  return false;
}
function zAtCinemaX(x) {
  // omgekeerde van cinemaEdgeX (lineair)
  const z0 = 100;
  const z1 = 120;
  const x0 = cinemaEdgeX(z0);
  const x1 = cinemaEdgeX(z1);
  return z0 + ((x - x0) / (x1 - x0)) * (z1 - z0);
}

// Elm park: van het blok van de brouwerij tot de valleiweg, tussen de rivier en Lake Avenue (downtown-parks.js)
export const ELM_PARK = { x0: WEST_EDGE, x1: STREET_X.lake - hwOf('lake_ave'), zN: 138 };

// Plateau (vlak terrein op dorpshoogte): rechthoek met per kant een eigen overgang naar het landschap.
// West: de groene oever loopt geleidelijk af naar de rivier. Zuid: tot achter de huizen van Elm Street.
export const TOWN_PLATEAU = { minX: WEST_EDGE - 2, maxX: 82, minZ: 83.5, maxZ: 158.5, blend: { w: 12, e: 20, n: 10, s: 8 } };
// Ruime omtrek voor de kaart en voor begroeiing en dieren (geen wild bos in het dorp)
export const TOWN_BOUNDS = { minX: WEST_EDGE - 1, maxX: 82, minZ: 82, maxZ: 159 };
// Ingerichte parken (Lake Park aan het meer, Elm Green langs de valleiweg): daar groeit geen wild bos, de bomen
// staan er volgens het ontwerp (downtown-parks.js)
export const TOWN_PARK_ZONES = [
  { minX: -46, maxX: 46, minZ: 40, maxZ: 76 },
  { minX: WEST_EDGE, maxX: 62, minZ: 84, maxZ: 170 } // Elm park en de huizen aan Elm Street (de oever ten westen ervan groeit natuurlijk)
];

// Kavel (bouwgrond) binnen een rechthoekig blok: blok min de stoep
export function lotRect(block) {
  const xs = block.poly.map((p) => p[0]);
  const zs = block.poly.map((p) => p[1]);
  return { x0: Math.min(...xs) + WALK, x1: Math.max(...xs) - WALK, z0: Math.min(...zs) + WALK, z1: Math.max(...zs) - WALK };
}

export function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

// Ligt (x, z) op een verhoogd blok (stoep, plein of kavel)? Dan rijd je op PAVE_Y.
export function townBlockAt(x, z) {
  if (x < TOWN_BOUNDS.minX || x > TOWN_BOUNDS.maxX || z < TOWN_BOUNDS.minZ || z > TOWN_BOUNDS.maxZ) return null;
  for (const b of TOWN_BLOCKS) if (pointInPoly(x, z, b.poly)) return b;
  return null;
}

// Kruispunten in het dorp (voor wegen, markering en verkeer)
export const TOWN_JUNCTIONS = [
  { x: STREET_X.oak, z: STREET_Z.main, kind: 't' },
  { x: STREET_X.maple, z: STREET_Z.main, kind: 'x' },
  { x: STREET_X.cedar, z: STREET_Z.main, kind: 'l' },
  { x: STREET_X.oak, z: STREET_Z.elm, kind: 'l' },
  { x: STREET_X.lake, z: STREET_Z.elm, kind: 't' },
  { x: STREET_X.maple, z: STREET_Z.elm, kind: 't' },
  { x: STREET_X.cedar, z: STREET_Z.elm, kind: 't' }
];

// ---------------------------------------------------------
// VERKEERSLICHTEN: kruisingen en de plek van de masten (world/street-furniture.js bouwt ze; Downtown zet op die
// hoeken geen eigen lantaarn, want de mast draagt de lamp)
// ---------------------------------------------------------
// Main Street loopt van Oak tot de bocht bij Cedar: twee echte kruisingen; de andere twee liggen aan Elm Street, waar
// het verkeer van de valleiweg het dorp in komt. Alle kruisingen lopen in de pas (offset 0).
export const SIGNAL_JUNCTIONS = [
  { id: 'main_oak', x: STREET_X.oak, z: STREET_Z.main, offset: 0 },
  { id: 'main_maple', x: STREET_X.maple, z: STREET_Z.main, offset: 0 },
  { id: 'elm_lake', x: STREET_X.lake, z: STREET_Z.elm, offset: 0 },
  { id: 'elm_cedar', x: STREET_X.cedar, z: STREET_Z.elm, offset: 0 }
];
// de mast staat op de plek van de hoeklantaarn: 0,7 m van beide stoepranden
export const SIGNAL_CORNER_IN = 0.7;

// aanrijrichtingen per kruispunt uit het stratenplan: een arm waar een straat > 5 m voorbij het kruispunt doorloopt
const zOfEnd = (v) => (v === 'lake' ? N_EDGE - 20 : v === 'valley' ? 200 : v);
export function signalApproaches(j) {
  const out = [];
  for (const st of TOWN_STREETS) {
    if (st.axis === 'z' && Math.abs(st.x - j.x) < 0.5) {
      const z0 = Math.min(zOfEnd(st.from), zOfEnd(st.to));
      const z1 = Math.max(zOfEnd(st.from), zOfEnd(st.to));
      if (z0 < j.z - 5 && z1 >= j.z) out.push({ fx: 0, fz: 1, axis: 'z', hw: st.hw, street: st });
      if (z1 > j.z + 5 && z0 <= j.z) out.push({ fx: 0, fz: -1, axis: 'z', hw: st.hw, street: st });
    }
    if (st.axis === 'x' && Math.abs(st.z - j.z) < 0.5) {
      if (st.from < j.x - 5 && st.to >= j.x) out.push({ fx: 1, fz: 0, axis: 'x', hw: st.hw, street: st });
      if (st.to > j.x + 5 && st.from <= j.x) out.push({ fx: -1, fz: 0, axis: 'x', hw: st.hw, street: st });
    }
  }
  out.forEach((a) => {
    const cross = TOWN_STREETS.find((s) => s.axis !== a.axis && (s.axis === 'z' ? Math.abs(s.x - j.x) < 0.5 : Math.abs(s.z - j.z) < 0.5));
    a.crossName = cross ? cross.name : '';
    a.crossHw = cross ? cross.hw : STREET_HW;
  });
  return out;
}

// Welke richtingen delen een mast? a krijgt de mast op de hoek voorbij het kruispunt rechts; b is de richting die naar
// rechts van a rijdt (voor b is dezelfde hoek de verre linkerhoek). Zoveel mogelijk paren: twee masten per kruising.
export function pairSignalApproaches(list) {
  const isB = (a, b) => Math.abs(b.fx - -a.fz) < 0.01 && Math.abs(b.fz - a.fx) < 0.01;
  let best = null;
  const search = (left, acc) => {
    if (!left.length) { if (!best || acc.length < best.length) best = acc.slice(); return; }
    const [a, ...rest] = left;
    for (const b of rest) if (isB(a, b)) search(rest.filter((q) => q !== b), [...acc, [a, b]]);
    for (const b of rest) if (isB(b, a)) search(rest.filter((q) => q !== b), [...acc, [b, a]]);
    search(rest, [...acc, [a, null]]);
  };
  search(list, []);
  return best || [];
}

// Alle masten: { j, a, b, x, z, along } (along = afstand langs a van het midden van het kruispunt tot de mast)
let mastSpots = null;
export function signalMastSpots() {
  if (mastSpots) return mastSpots;
  mastSpots = [];
  for (const j of SIGNAL_JUNCTIONS) {
    for (const [a, b] of pairSignalApproaches(signalApproaches(j))) {
      const along = a.crossHw + SIGNAL_CORNER_IN;
      const side = a.hw + SIGNAL_CORNER_IN;
      mastSpots.push({ j, a, b, along, x: j.x + a.fx * along - a.fz * side, z: j.z + a.fz * along + a.fx * side });
    }
  }
  return mastSpots;
}
