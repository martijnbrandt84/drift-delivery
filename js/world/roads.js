import * as THREE from 'three';
import { TOWN_ELEV, TOWN_BOUNDS, TOWN_STREETS, TOWN_JUNCTIONS, STREET_X, STREET_Z } from './town-plan.js';
import {
  ISLAND_CENTER, getNaturalGroundBase, getIslandPolar, getCoastRadius, getCoastDist
} from './landscape.js';

// =========================================================
// WEGENNET & SUPERSNELLE O(1) SPATIAL GRID LOOKUP!
// =========================================================
// rijgrens: halve maat van het vierkant rond WORLD_CENTER (landscape.js) waar je binnen blijft (20 m binnen het terrein)
export const WORLD_LIMIT = 510;
export const MAIN_HALF_WIDTH = 4.8;
export const STREET_HALF_WIDTH = 4.1;
export { TOWN_ELEV, TOWN_BOUNDS };
export const WATER_LEVEL = -0.20;
export const MAX_WADING_TERRAIN_Y = -0.88;

const lakeLoopWaypoints = [
  new THREE.Vector3(0, 0, -88),
  new THREE.Vector3(48, 0, -80),
  new THREE.Vector3(86, 0, -48),
  new THREE.Vector3(96, 0, -2),
  new THREE.Vector3(82, 0, 44),
  new THREE.Vector3(56, 0, 74),
  new THREE.Vector3(34, 0, 80),
  new THREE.Vector3(0, 0, 80),
  new THREE.Vector3(-34, 0, 80),
  new THREE.Vector3(-56, 0, 74),
  new THREE.Vector3(-80, 0, 46),
  new THREE.Vector3(-96, 0, 4),
  new THREE.Vector3(-88, 0, -40),
  new THREE.Vector3(-50, 0, -78)
];

export const lakeCurve = new THREE.CatmullRomCurve3(lakeLoopWaypoints, true, 'centripetal', 0.45);
export const U_JUNCTION_EAST = 0.315;
export const U_JUNCTION_WEST = 0.765;

function cyclicDiff(u, target) {
  let d = u - target;
  while (d > 0.5) d -= 1.0;
  while (d < -0.5) d += 1.0;
  return d;
}

// Bruggen overspannen het water plus BRIDGE_BANK meter aan elke kant (gemeten langs de weg): de pijlers staan in het
// water, de landhoofden op de oever. Bewaakt door tools/tests/river.test.mjs
export const BRIDGE_BANK = 2.5;
// Hangbruggen (de rode brug): torens op de oever, zijoverspanningen 0,3 x de hoofdoverspanning
export const SUSPENSION_TOWER_BANK = 2.5;
export const SUSPENSION_SIDE = 0.3;
// torenhoogte boven het dek: kabel die in het midden 1/SUSPENSION_SAG van de hoofdoverspanning doorhangt, plus 1,35 m
// waar de kabel in het midden het dek nadert. Bewust hoog (echt 1/8-1/11): de rode brug is een landmark. Gekozen na
// vergelijking in het spel (10 / 13,5 / 15 / 17 / 20 m): 15 m boven het dek bij de huidige brug.
export const SUSPENSION_SAG = 3.575;

export const LAKE_BRIDGES = [
  { name: 'Pine Creek Bridge', uCenter: 0.0, uHalfSpan: 0.028, archHeight: 1.55 },
  { name: 'Bear River Bridge', uCenter: 0.688, uHalfSpan: 0.027, archHeight: 1.50 }
];

function getRawLakeLoopElev(u) {
  const eastRidge = Math.exp(-((cyclicDiff(u, 0.185) / 0.088) ** 2)) * 6.8;
  const westBluff = Math.exp(-((cyclicDiff(u, 0.865) / 0.078) ** 2)) * 4.8;
  const rolling = Math.sin(u * Math.PI * 4 - 0.4) * 1.15 + Math.cos(u * Math.PI * 6 + 0.3) * 0.55;

  let h = 1.9 + eastRidge + westBluff + rolling * 0.55;

  for (const b of LAKE_BRIDGES) {
    const d = Math.abs(cyclicDiff(u, b.uCenter));
    if (d < b.uHalfSpan * 2.5) {
      h = THREE.MathUtils.lerp(1.40, h, THREE.MathUtils.smoothstep(d, b.uHalfSpan, b.uHalfSpan * 2.5));
    }
  }

  const dJEast = Math.abs(cyclicDiff(u, U_JUNCTION_EAST));
  if (dJEast < 0.05) h = THREE.MathUtils.lerp(4.0, h, THREE.MathUtils.smoothstep(dJEast, 0.018, 0.05));

  const dJWest = Math.abs(cyclicDiff(u, U_JUNCTION_WEST));
  if (dJWest < 0.05) h = THREE.MathUtils.lerp(2.4, h, THREE.MathUtils.smoothstep(dJWest, 0.018, 0.05));

  const dTown = Math.abs(cyclicDiff(u, 0.50));
  if (dTown < 0.14) h = THREE.MathUtils.lerp(TOWN_ELEV, h, THREE.MathUtils.smoothstep(dTown, 0.085, 0.14));

  return h;
}

// Extra T-splitsing aan de noordoostkant van de meerweg: verbindingsweg naar de kustweg
export const U_LAKE_NORTH_JUNCTION = 0.142;
export const U_LAKE_EAST_JUNCTION = 0.232;
export const U_LAKE_PINE_JUNCTION = 0.928;
// lui: pas uitrekenen als de bruglengtes bekend zijn (die volgen uit de rivieren, zie fitBridgeToRiver)
let lakeJunctionFlats = null;

export function getLakeLoopBaseElev(u) {
  if (!lakeJunctionFlats) lakeJunctionFlats = [U_LAKE_NORTH_JUNCTION, U_LAKE_EAST_JUNCTION, U_LAKE_PINE_JUNCTION].map((uj) => ({ uj, y: getRawLakeLoopElev(uj) }));
  let h = getRawLakeLoopElev(u);
  for (const f of lakeJunctionFlats) {
    const d = Math.abs(cyclicDiff(u, f.uj));
    if (d < 0.04) h = THREE.MathUtils.lerp(f.y, h, THREE.MathUtils.smoothstep(d, 0.014, 0.04));
  }
  return h;
}

export function getLakeBridgeAtU(u) {
  for (let i = 0; i < LAKE_BRIDGES.length; i++) {
    const b = LAKE_BRIDGES[i];
    const diff = cyclicDiff(u, b.uCenter);
    if (Math.abs(diff) <= b.uHalfSpan) {
      const norm = diff / b.uHalfSpan;
      const archY = 0.5 * (1 + Math.cos(norm * Math.PI)) * b.archHeight;
      return { onBridge: true, bridgeId: `lake_${i}`, norm, archY };
    }
  }
  return { onBridge: false, bridgeId: null, norm: 0, archY: 0 };
}

const jEastPt = lakeCurve.getPointAt(U_JUNCTION_EAST);
const jEastTan = lakeCurve.getTangentAt(U_JUNCTION_EAST);
const jEastOutNormal = new THREE.Vector3(jEastTan.z, 0, -jEastTan.x).normalize();
if (jEastOutNormal.x * jEastPt.x + jEastOutNormal.z * jEastPt.z < 0) jEastOutNormal.negate();

const jWestPt = lakeCurve.getPointAt(U_JUNCTION_WEST);
const jWestTan = lakeCurve.getTangentAt(U_JUNCTION_WEST);
const jWestOutNormal = new THREE.Vector3(jWestTan.z, 0, -jWestTan.x).normalize();
if (jWestOutNormal.x * jWestPt.x + jWestOutNormal.z * jWestPt.z < 0) jWestOutNormal.negate();


const valleyWaypoints = [
  new THREE.Vector3(jEastPt.x - jEastOutNormal.x * 1.2, 0, jEastPt.z - jEastOutNormal.z * 1.2),
  new THREE.Vector3(jEastPt.x + jEastOutNormal.x * 16, 0, jEastPt.z + jEastOutNormal.z * 16),
  new THREE.Vector3(114, 0, 96),
  new THREE.Vector3(86, 0, 148),
  new THREE.Vector3(36, 0, 168),
  new THREE.Vector3(0, 0, 164),
  new THREE.Vector3(-44, 0, 174),
  new THREE.Vector3(-98, 0, 150),
  new THREE.Vector3(-128, 0, 96),
  new THREE.Vector3(-122, 0, 44),
  new THREE.Vector3(jWestPt.x + jWestOutNormal.x * 16, 0, jWestPt.z + jWestOutNormal.z * 16),
  new THREE.Vector3(jWestPt.x - jWestOutNormal.x * 1.2, 0, jWestPt.z - jWestOutNormal.z * 1.2)
];

export const valleyCurve = new THREE.CatmullRomCurve3(valleyWaypoints, false, 'centripetal', 0.5);
export const VALLEY_BRIDGE = { name: 'Meadow Brook Bridge', uCenter: 0.60, uHalfSpan: 0.030, archHeight: 1.40 };
// Houten brug over Bear Creek (vervangt de oude rode hangbrug bij de boerderij)
// (midden precies boven de rivier, die de weg bij u=0,868 kruist; overspant water plus de afgegraven oevers)
export const VALLEY_CREEK_BRIDGE = { name: 'Bear Creek Bridge', uCenter: 0.868, uHalfSpan: 0.034, archHeight: 1.5, deckY: 2.4 };
export const VALLEY_BRIDGES = [VALLEY_BRIDGE, VALLEY_CREEK_BRIDGE];

// =========================================================
// RIVIEREN (nu doorgetrokken tot aan de oceaan)
// =========================================================
function createRiverFromBridgeSample(centerS, halfWidth, flowsIntoLake = true, bendSign = 1, widenTo = null) {
  const dotToCenter = (-centerS.x) * centerS.nx + (-centerS.z) * centerS.nz;
  const inSign = dotToCenter >= 0 ? 1 : -1;
  const inX = centerS.nx * inSign;
  const inZ = centerS.nz * inSign;
  const outX = -inX;
  const outZ = -inZ;
  const sideX = centerS.tx;
  const sideZ = centerS.tz;

  const pts = flowsIntoLake
    ? [
        new THREE.Vector3(centerS.x + inX * 48, 0, centerS.z + inZ * 48),
        new THREE.Vector3(centerS.x + inX * 24 + sideX * 5 * bendSign, 0, centerS.z + inZ * 24 + sideZ * 5 * bendSign),
        new THREE.Vector3(centerS.x + inX * 11, 0, centerS.z + inZ * 11),
        new THREE.Vector3(centerS.x, 0, centerS.z),
        new THREE.Vector3(centerS.x + outX * 11, 0, centerS.z + outZ * 11),
        new THREE.Vector3(centerS.x + outX * 44 - sideX * 12 * bendSign, 0, centerS.z + outZ * 44 - sideZ * 12 * bendSign),
        new THREE.Vector3(centerS.x + outX * 95 + sideX * 16 * bendSign, 0, centerS.z + outZ * 95 + sideZ * 16 * bendSign),
        new THREE.Vector3(centerS.x + outX * 155, 0, centerS.z + outZ * 155)
      ]
    : [
        new THREE.Vector3(centerS.x + inX * 36 + sideX * 8, 0, centerS.z + inZ * 36 + sideZ * 8),
        new THREE.Vector3(centerS.x + inX * 18, 0, centerS.z + inZ * 18),
        new THREE.Vector3(centerS.x + inX * 10, 0, centerS.z + inZ * 10),
        new THREE.Vector3(centerS.x, 0, centerS.z),
        new THREE.Vector3(centerS.x + outX * 10, 0, centerS.z + outZ * 10),
        new THREE.Vector3(centerS.x + outX * 38 - sideX * 10, 0, centerS.z + outZ * 38 - sideZ * 10),
        new THREE.Vector3(centerS.x + outX * 85 + sideX * 12, 0, centerS.z + outZ * 85 + sideZ * 12)
      ];

  // Doortrekken naar zee: in de laatste stroomrichting verder meanderen tot net voorbij de kustlijn, bijgestuurd naar
  // de dichtstbijzijnde zee (de richting waarin de afstand tot de kust daalt), zodat de rivier in een baai niet langs
  // de kust blijft lopen
  for (let k = 0; k < 12; k++) {
    const last = pts[pts.length - 1];
    if (getCoastDist(last.x, last.z) < -20) break;
    const prev = pts[pts.length - 2];
    const dir = new THREE.Vector3(last.x - prev.x, 0, last.z - prev.z).normalize();
    const gx = getCoastDist(last.x - 2, last.z) - getCoastDist(last.x + 2, last.z);
    const gz = getCoastDist(last.x, last.z - 2) - getCoastDist(last.x, last.z + 2);
    const seaward = new THREE.Vector3(gx, 0, gz).normalize();
    // ver van de kust zoals altijd (zacht weg van het eilandmidden, zodat de loop en de bruggen onderweg niet
    // verschuiven); binnen ~80 m van de kust naar de dichtstbijzijnde zee
    const radial = new THREE.Vector3(last.x - ISLAND_CENTER.x, 0, last.z - ISLAND_CENTER.z).normalize();
    const near = THREE.MathUtils.smoothstep(80 - getCoastDist(last.x, last.z), 0, 40);
    dir.lerp(radial.lerp(seaward, near), THREE.MathUtils.lerp(0.35, 0.75, near)).normalize();
    const wiggle = (k % 2 === 0 ? 1 : -1) * 9 * bendSign;
    const step = getCoastDist(last.x, last.z) < 40 ? 30 : 55;
    pts.push(new THREE.Vector3(last.x + dir.x * step - dir.z * wiggle * (step / 55), 0, last.z + dir.z * step + dir.x * wiggle * (step / 55)));
  }
  // de vaste ontwerppunten kunnen al ver op zee liggen: niet verder dan ~20 m de zee in
  while (pts.length > 4 && getCoastDist(pts[pts.length - 2].x, pts[pts.length - 2].z) < -20) pts.pop();

  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
  const count = Math.max(70, Math.round(curve.getLength() / 3.2));
  const sampled = [];
  for (let k = 0; k <= count; k++) {
    const t = k / count;
    const p = curve.getPointAt(t);
    // Optioneel: de rivier wordt richting zee steeds breder (brede monding)
    const hw = widenTo ? THREE.MathUtils.lerp(halfWidth, widenTo, THREE.MathUtils.smoothstep(t, 0.3, 0.88)) : halfWidth;
    sampled.push({ x: p.x, z: p.z, hw });
  }
  return { sampled, halfWidth, maxHalfWidth: widenTo ?? halfWidth, pondCenter: flowsIntoLake ? null : pts[0] };
}

// Brugpunt op de weglijn (positie en richting; de rivieren worden vanaf hier getekend, vóór de bruglengte bekend is)
function roadFrameAt(curve, u) {
  const pt = curve.getPointAt(u);
  const tan = curve.getTangentAt(u);
  const l = Math.hypot(tan.x, tan.z) || 1;
  const tx = tan.x / l;
  const tz = tan.z / l;
  return { x: pt.x, z: pt.z, tx, tz, nx: -tz, nz: tx };
}
// zelfde u als het weg-sample waar de rivier vroeger vanaf getekend werd (760 punten rond de meerweg, 560 langs de
// valleiweg), zodat de rivieren precies blijven liggen
const lakeBridge0Sample = roadFrameAt(lakeCurve, 0);
const lakeBridge1Sample = roadFrameAt(lakeCurve, Math.round(LAKE_BRIDGES[1].uCenter * 760) / 760);
const valleyBridgeSample = roadFrameAt(valleyCurve, Math.round(VALLEY_BRIDGE.uCenter * 559) / 559);
const valleyCreekSample = roadFrameAt(valleyCurve, Math.round(VALLEY_CREEK_BRIDGE.uCenter * 559) / 559);

export const riverCurves = [
  // Pine River: vanuit het meer naar de noordkust, steeds breder — hier ligt de grote rode brug
  createRiverFromBridgeSample(lakeBridge0Sample, 7.4, true, 1, 32),
  createRiverFromBridgeSample(lakeBridge1Sample, 7.2, true, -1),
  createRiverFromBridgeSample(valleyBridgeSample, 6.2, false, 1)
];

// Pond Creek: vanaf het doodlopende eind van de zuidelijke beek (de vijver) naar het noorden,
// tussen de meerweg en de valleiweg door, tot in de westelijke rivier
{
  const pond = riverCurves[2].pondCenter;
  const creekPts = [[pond.x, pond.z], [-77, 110], [-87, 94], [-95, 77], [-99, 60], [-102, 50], [-108, 43.5], [-115, 39]];
  const curve = new THREE.CatmullRomCurve3(creekPts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal', 0.5);
  const count = Math.round(curve.getLength() / 3.2);
  const sampled = [];
  for (let k = 0; k <= count; k++) {
    const p = curve.getPointAt(k / count);
    // Bredere monding waar de beek in de Bear River uitkomt
    sampled.push({ x: p.x, z: p.z, hw: 6.2 }); // overal even breed, zo breed als de zuidelijke beek
  }
  riverCurves.push({ sampled, halfWidth: 6.2, maxHalfWidth: 6.2, pondCenter: null, name: 'Pond Creek' });
}

// Natuurlijke variatie: elke rivier wordt rustig iets breder en smaller (±15%, golven van 60-150 m) en ligt hier
// en daar een paar meter anders (lange, flauwe bochten, geen slingers). Vast patroon per rivier (geen toeval), zodat
// het spel en de tests elke keer dezelfde rivier zien. Bij de vaste bruggen, de uiteinden (meer, zee, samenvloeiing)
// en langs het dorp verschuift de loop niet; de bruggen passen zich aan de breedte aan (zie bridgeHalfSpan).
function naturalizeRiver(riv, seed, { shift = 2.5, keepNear = [], eastLimit = null, estuary = 0 } = {}) {
  const pts = riv.sampled;
  const n = pts.length;
  const s = [0];
  for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  const total = s[n - 1];
  // waar de rivier de zee in gaat (langs de rivier gemeten); de monding waaiert alleen over de laatste ~70 m daarvoor uit
  let sEntry = total;
  for (let i = 0; i < n; i++) if (getCoastDist(pts[i].x, pts[i].z) < 0) { sEntry = s[i]; break; }
  const moved = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 2)];
    const b = pts[Math.min(n - 1, i + 2)];
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = -(b.z - a.z) / l;
    const nz = (b.x - a.x) / l;
    let taper = THREE.MathUtils.smoothstep(s[i], 0, 40) * THREE.MathUtils.smoothstep(total - s[i], 0, 40);
    for (const k of keepNear) taper *= THREE.MathUtils.smoothstep(Math.hypot(p.x - k.x, p.z - k.z), 12, 40);
    const off = shift * taper * (0.7 * Math.sin((2 * Math.PI * s[i]) / 170 + seed) + 0.3 * Math.sin((2 * Math.PI * s[i]) / 95 + seed * 2.3));
    let x = p.x + nx * off;
    const z = p.z + nz * off;
    if (eastLimit) {
      const lim = eastLimit(z);
      if (lim !== null) x = Math.min(x, Math.max(p.x, lim));
    }
    const wv = 1 + 0.10 * Math.sin((2 * Math.PI * s[i]) / 150 + seed * 1.7) + 0.05 * Math.sin((2 * Math.PI * s[i]) / 61 + seed * 3.1);
    // monding als een trompet: de laatste ~70 m voor de kust eerst geleidelijk, op het strand sterk uitwaaierend
    const mf = THREE.MathUtils.smoothstep(70 - (sEntry - s[i]), 0, 80);
    const mouth = estuary * mf * mf;
    return { x, z, hw: p.hw * wv * (1 + mouth) };
  });
  riv.sampled = moved;
  riv.maxHalfWidth = Math.max(...moved.map((p) => p.hw));
}
{
  const fixed = [lakeBridge0Sample, lakeBridge1Sample, valleyBridgeSample, valleyCreekSample];
  const townEdge = (z) => (z > 76 && z < 152 ? -72 : null); // langs het dorp niet dichter bij de stad
  // de zuidelijke rivier heeft al een brede monding (widenTo); de Bear River en Meadow Brook waaieren bij zee uit
  const estuary = [0, 1.1, 1.4, 0];
  riverCurves.forEach((riv, i) => naturalizeRiver(riv, 0.9 + i * 1.37, { keepNear: fixed, eastLimit: townEdge, estuary: estuary[i] }));
}

// Vroegere vijver aan het begin van de zuidelijke beek (alleen nog als referentiepunt)
export const VALLEY_POND = { x: riverCurves[2].pondCenter.x, z: riverCurves[2].pondCenter.z, r: 0 };

// De vaste bruggen (meerweg, valleiweg) krijgen hun lengte uit de rivier die ze overspannen: de plaatselijke breedte
// van het water langs de weg (schuine kruising = langer) plus BRIDGE_BANK oever aan elke kant, gecentreerd op het
// water. Zelfde regel als de bruggen van de andere wegen (buildRoadProfile).
function fitBridgeToRiver(curve, closed, b) {
  const L = curve.getLength();
  const N = 1600;
  let best = null;
  for (let i = -160; i < 160; i++) {
    const u0 = b.uCenter + i / N;
    const u1 = u0 + 1 / N;
    if (!closed && (u0 < 0 || u1 > 1)) continue;
    const wrapU = (u) => ((u % 1) + 1) % 1;
    const p0 = curve.getPointAt(closed ? wrapU(u0) : u0);
    const p1 = curve.getPointAt(closed ? wrapU(u1) : u1);
    for (const riv of riverCurves) {
      for (let k = 0; k < riv.sampled.length - 1; k++) {
        const r0 = riv.sampled[k];
        const r1 = riv.sampled[k + 1];
        const t = segIntersectT(p0.x, p0.z, p1.x, p1.z, r0.x, r0.z, r1.x, r1.z);
        if (t < 0) continue;
        const u = u0 + t / N;
        if (best && Math.abs(u - b.uCenter) >= Math.abs(best.u - b.uCenter)) continue;
        const ax = p1.x - p0.x, az = p1.z - p0.z, bx = r1.x - r0.x, bz = r1.z - r0.z;
        const sinA = Math.max(0.45, Math.abs(ax * bz - az * bx) / ((Math.hypot(ax, az) * Math.hypot(bx, bz)) || 1));
        const hw = r0.hw + (r1.hw - r0.hw) * 0.5;
        best = { u, halfM: hw / sinA + BRIDGE_BANK };
      }
    }
  }
  if (!best) return;
  b.uCenter = closed ? ((best.u % 1) + 1) % 1 : best.u;
  b.uHalfSpan = best.halfM / L;
}
LAKE_BRIDGES.forEach((b) => fitBridgeToRiver(lakeCurve, true, b));
VALLEY_BRIDGES.forEach((b) => fitBridgeToRiver(valleyCurve, false, b));

// Westelijk deel van de valleiweg (voorbij het dorp, langs boerderij en rivier) volgt het natuurlijke land,
// gladgestreken, in plaats van een vast golfprofiel: dan hoeft het land er niet omheen opgehoogd te worden.
const VALLEY_NAT_N = 700;
const valleyNatural = (() => {
  const raw = new Float64Array(VALLEY_NAT_N + 1);
  for (let i = 0; i <= VALLEY_NAT_N; i++) {
    const p = valleyCurve.getPointAt(i / VALLEY_NAT_N);
    raw[i] = getNaturalGroundBase(p.x, p.z);
  }
  const L = valleyCurve.getLength();
  const radius = Math.max(1, Math.round(28 / (L / VALLEY_NAT_N)));
  let cur = raw;
  for (let pass = 0; pass < 3; pass++) {
    const next = new Float64Array(VALLEY_NAT_N + 1);
    for (let i = 0; i <= VALLEY_NAT_N; i++) {
      let sum = 0;
      let n = 0;
      for (let k = -radius; k <= radius; k++) {
        const j = i + k;
        if (j < 0 || j > VALLEY_NAT_N) continue;
        sum += cur[j];
        n++;
      }
      next[i] = sum / n;
    }
    cur = next;
  }
  for (let i = 0; i <= VALLEY_NAT_N; i++) cur[i] = Math.max(cur[i] + 0.6, 1.8);
  return cur;
})();
function valleyNaturalAt(u) {
  const f = THREE.MathUtils.clamp(u, 0, 1) * VALLEY_NAT_N;
  const i = Math.floor(f);
  const t = f - i;
  return valleyNatural[i] + (valleyNatural[Math.min(VALLEY_NAT_N, i + 1)] - valleyNatural[i]) * t;
}

let jEastYc = null;
let jWestYc = null;
const jEastYFn = () => (jEastYc ??= getLakeLoopBaseElev(U_JUNCTION_EAST));
const jWestYFn = () => (jWestYc ??= getLakeLoopBaseElev(U_JUNCTION_WEST));

function getRawValleyElev(u) {
  const seMountainPass = Math.exp(-(((u - 0.19) / 0.105) ** 2)) * 7.8;
  const swPineSummit = Math.exp(-(((u - 0.78) / 0.09) ** 2)) * 4.6;
  const waves = Math.sin(u * Math.PI * 5) * 0.95;

  let midWave = 2.2 + seMountainPass + swPineSummit + waves;
  // Vanaf voorbij het dorp: het natuurlijke land volgen (geen kunstmatige golven en heuveltop meer)
  midWave = THREE.MathUtils.lerp(midWave, valleyNaturalAt(u), THREE.MathUtils.smoothstep(u, 0.63, 0.71));

  const dSouthLink = Math.abs(u - 0.445);
  if (dSouthLink < 0.09) midWave = THREE.MathUtils.lerp(3.0, midWave, THREE.MathUtils.smoothstep(dSouthLink, 0.03, 0.09));

  const dBridge = Math.abs(u - VALLEY_BRIDGE.uCenter);
  if (dBridge < VALLEY_BRIDGE.uHalfSpan * 2.3) {
    midWave = THREE.MathUtils.lerp(1.35, midWave, THREE.MathUtils.smoothstep(dBridge, VALLEY_BRIDGE.uHalfSpan, VALLEY_BRIDGE.uHalfSpan * 2.3));
  }

  const dCreek = Math.abs(u - VALLEY_CREEK_BRIDGE.uCenter);
  const creekBlend = VALLEY_CREEK_BRIDGE.uHalfSpan * 4.2;
  if (dCreek < creekBlend) {
    midWave = THREE.MathUtils.lerp(VALLEY_CREEK_BRIDGE.deckY, midWave, THREE.MathUtils.smoothstep(dCreek, VALLEY_CREEK_BRIDGE.uHalfSpan, creekBlend));
  }

  const startBlend = THREE.MathUtils.smoothstep(u, 0.0, 0.09);
  const endBlend = THREE.MathUtils.smoothstep(1.0 - u, 0.0, 0.09);
  let h = THREE.MathUtils.lerp(jEastYFn(), midWave, startBlend);
  h = THREE.MathUtils.lerp(jWestYFn(), h, endBlend);
  return h;
}

// Twee extra T-splitsingen op de valleiweg: naar de zuidkust en naar de westkust
export const U_VALLEY_SOUTH_JUNCTION = 0.31;
export const U_VALLEY_WEST_JUNCTION = 0.795;

// Waar de dorpsstraten (Lake Avenue en Cedar Street) op de valleiweg uitkomen: de u waar de weg die x kruist
// (alleen het stuk ten zuiden van het dorp)
function valleyUAtX(targetX, u0, u1) {
  let best = u0;
  let bestD = Infinity;
  for (let k = 0; k <= 800; k++) {
    const u = u0 + ((u1 - u0) * k) / 800;
    const p = valleyCurve.getPointAt(u);
    if (p.z < 130) continue;
    const d = Math.abs(p.x - targetX);
    if (d < bestD) { bestD = d; best = u; }
  }
  return best;
}
export const U_VALLEY_LAKE_AVE = valleyUAtX(STREET_X.lake, 0.2, 0.7);
export const U_VALLEY_CEDAR = valleyUAtX(STREET_X.cedar, 0.2, 0.7);
const valleyJunctionFlats = [U_VALLEY_SOUTH_JUNCTION, U_VALLEY_WEST_JUNCTION, U_VALLEY_LAKE_AVE, U_VALLEY_CEDAR].map((uj) => ({ uj, y: getRawValleyElev(uj) }));

export function getValleyBaseElev(u) {
  let h = getRawValleyElev(u);
  for (const f of valleyJunctionFlats) {
    const d = Math.abs(u - f.uj);
    if (d < 0.05) h = THREE.MathUtils.lerp(f.y, h, THREE.MathUtils.smoothstep(d, 0.016, 0.05));
  }
  return h;
}

export function getValleyBridgeAtU(u) {
  for (let i = 0; i < VALLEY_BRIDGES.length; i++) {
    const b = VALLEY_BRIDGES[i];
    const diff = u - b.uCenter;
    if (Math.abs(diff) <= b.uHalfSpan) {
      const norm = diff / b.uHalfSpan;
      const archY = 0.5 * (1 + Math.cos(norm * Math.PI)) * b.archHeight;
      return { onBridge: true, bridgeId: `valley_${i}`, norm, archY };
    }
  }
  return { onBridge: false, bridgeId: null, norm: 0, archY: 0 };
}

// =========================================================
// DORPSSTRATEN (Downtown Pinewood, zie town-plan.js): rechte straten op dorpshoogte. Straten die op de meerweg
// of de valleiweg uitkomen beginnen of eindigen op die weg en lopen daar vloeiend naar de hoogte van die weg.
// =========================================================
function nearestOnCurve(curve, x, z, u0, u1, filter) {
  let best = { u: u0, d: Infinity };
  for (let k = 0; k <= 1200; k++) {
    const u = u0 + ((u1 - u0) * k) / 1200;
    const p = curve.getPointAt(u);
    if (filter && !filter(p)) continue;
    const d = Math.abs(p.x - x);
    if (d < best.d) best = { u, d, p };
  }
  return best;
}
function makeTownStreet(st) {
  const ext = (id) => TOWN_STREETS.find((s) => s.id === id).hw;
  let a;
  let b;
  let endY = null;
  let startY = null;
  if (st.axis === 'z') {
    if (st.from === 'lake') {
      const hit = nearestOnCurve(lakeCurve, st.x, 0, 0.35, 0.65, (p) => p.z > 40);
      a = new THREE.Vector3(st.x, 0, hit.p.z);
      startY = getLakeLoopBaseElev(hit.u);
    } else {
      a = new THREE.Vector3(st.x, 0, st.from);
    }
    if (st.to === 'valley') {
      const u = st.id === 'lake_ave' ? U_VALLEY_LAKE_AVE : U_VALLEY_CEDAR;
      const vp = valleyCurve.getPointAt(u);
      b = new THREE.Vector3(st.x, 0, vp.z);
      endY = getValleyBaseElev(u);
    } else {
      b = new THREE.Vector3(st.x, 0, st.to);
    }
  } else {
    a = new THREE.Vector3(st.from, 0, st.z);
    b = new THREE.Vector3(st.to, 0, st.z);
  }
  // hoeken (L-kruispunten): de straat loopt door tot de buitenrand van de dwarsstraat, zodat de hoek dicht is
  if (st.id === 'main_st') b.x += ext('cedar_st');
  if (st.id === 'elm_st') a.x -= ext('oak_st');
  if (st.id === 'oak_st') b.z += ext('elm_st');
  if (st.id === 'cedar_st') a.z -= ext('main_st');
  const L = a.distanceTo(b);
  const along = (u) => u * L;
  const elevFn = (u) => {
    let h = TOWN_ELEV;
    if (startY !== null) h = THREE.MathUtils.lerp(startY, h, THREE.MathUtils.smoothstep(along(u), 4, 16));
    if (endY !== null) {
      const zNow = a.z + (b.z - a.z) * u;
      h = THREE.MathUtils.lerp(TOWN_ELEV, endY, THREE.MathUtils.smoothstep(zNow, STREET_Z.elm + 6, b.z - 2));
    }
    return h;
  };
  return {
    id: st.id,
    name: st.name,
    town: true,
    curve: new THREE.LineCurve3(a, b),
    halfWidth: st.hw,
    samplesCount: Math.max(12, Math.round(L / 0.8)),
    elevFn,
    dashedCenter: false
  };
}
export const townStreetDefs = TOWN_STREETS.map(makeTownStreet);

export function sampleRoadCurve(id, curve, count, isClosed, halfWidth, elevFn, bridgeFn) {
  const arr = [];
  const maxIdx = isClosed ? count : count - 1;
  for (let i = 0; i < count; i++) {
    const u = i / maxIdx;
    const pt = curve.getPointAt(u);
    const tan = curve.getTangentAt(u);
    const len2D = Math.hypot(tan.x, tan.z) || 1;
    const tx = tan.x / len2D;
    const tz = tan.z / len2D;
    const nx = -tz;
    const nz = tx;
    const bInfo = bridgeFn ? bridgeFn(u) : { onBridge: false, bridgeId: null, norm: 0, archY: 0 };
    const baseElev = elevFn(u);

    arr.push({
      roadId: id,
      u,
      x: pt.x,
      y: baseElev + bInfo.archY,
      z: pt.z,
      baseElev,
      halfWidth,
      tx,
      tz,
      nx,
      nz,
      onBridge: bInfo.onBridge,
      bridgeId: bInfo.bridgeId,
      bridgeNorm: bInfo.norm
    });
  }
  return arr;
}

export const lakeSamples = sampleRoadCurve('lake_loop', lakeCurve, 760, true, MAIN_HALF_WIDTH, getLakeLoopBaseElev, getLakeBridgeAtU);
export const valleySamples = sampleRoadCurve('valley_road', valleyCurve, 560, false, MAIN_HALF_WIDTH, getValleyBaseElev, getValleyBridgeAtU);
export const streetSampleSets = townStreetDefs.map((def) => ({
  def,
  samples: sampleRoadCurve(def.id, def.curve, def.samplesCount, false, def.halfWidth, def.elevFn, null)
}));


riverCurves.forEach((riv) => {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  riv.sampled.forEach((p) => {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
  });
  riv.bbox = { minX, maxX, minZ, maxZ };
});

// Ruimtelijk raster met rivierpunten: alleen punten tot ~30m buiten de oever worden opgezocht (ruim genoeg voor de
// ronde mondingen in terrain.js).
// Verder weg geeft getDistToRivers een grote waarde terug (alle gebruikers kijken alleen dichtbij).
const RIVER_CELL = 16;
const RIVER_REACH = 30;
const riverGrid = new Map();
const riverKey = (cx, cz) => (cx + 2048) * 4096 + (cz + 2048);
const riverPts = [];
const riverPtInfo = []; // per punt: welke rivier en het volgende punt (voor afstand tot het lijnstuk)
riverCurves.forEach((riv, ri) => {
  riv.sampled.forEach((p, k) => {
    const idx = riverPts.length;
    riverPts.push(p);
    riverPtInfo.push({ ri, next: k < riv.sampled.length - 1 ? idx + 1 : -1 });
    const reach = p.hw + RIVER_REACH;
    const c0x = Math.floor((p.x - reach) / RIVER_CELL);
    const c1x = Math.floor((p.x + reach) / RIVER_CELL);
    const c0z = Math.floor((p.z - reach) / RIVER_CELL);
    const c1z = Math.floor((p.z + reach) / RIVER_CELL);
    for (let cx = c0x; cx <= c1x; cx++) {
      for (let cz = c0z; cz <= c1z; cz++) {
        const key = riverKey(cx, cz);
        let bucket = riverGrid.get(key);
        if (!bucket) { bucket = []; riverGrid.set(key, bucket); }
        bucket.push(idx);
      }
    }
  });
});

export function getDistToRivers(x, z) {
  let minEffective = 999;
  const bucket = riverGrid.get(riverKey(Math.floor(x / RIVER_CELL), Math.floor(z / RIVER_CELL)));
  if (bucket) {
    for (let i = 0; i < bucket.length; i++) {
      const p = riverPts[bucket[i]];
      const d = Math.hypot(x - p.x, z - p.z) - p.hw;
      if (d < minEffective) minEffective = d;
    }
  }
  // Geen ronde vijverkom meer: de beek loopt nu door (Pond Creek sluit aan op de zuidelijke beek)
  return minEffective;
}

// Rivieren met een vast dwarsprofiel (zie terrain.js): alle rivieren (de zuidelijke rivier, de Bear River, Meadow Brook
// en Pond Creek), elk met hun eigen breedte
export const PROFILED_RIVERS = [0, 1, 2, 3];
const RIVER_EDGE = { d: 999, ri: -1, other: 999, hw: 0 };
// Exacte afstand tot de oever (lijnstukken tussen de punten, breedte geïnterpoleerd) zodat de oeverlijn glad loopt
// in plaats van golfjes per meetpunt; d < 0 is water. `ri` = de dichtstbijzijnde rivier, `other` = afstand tot
// de oever van een rivier zonder vast profiel (bijv. de Bear River bij de samenvloeiing).
export function getRiverEdge(x, z) {
  RIVER_EDGE.d = 999;
  RIVER_EDGE.ri = -1;
  RIVER_EDGE.other = 999;
  const bucket = riverGrid.get(riverKey(Math.floor(x / RIVER_CELL), Math.floor(z / RIVER_CELL)));
  if (!bucket) return RIVER_EDGE;
  for (let i = 0; i < bucket.length; i++) {
    const ia = bucket[i];
    const a = riverPts[ia];
    const info = riverPtInfo[ia];
    let d = Math.hypot(x - a.x, z - a.z) - a.hw;
    let hwHere = a.hw;
    if (info.next >= 0) {
      const b = riverPts[info.next];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
      const ds = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t)) - (a.hw + (b.hw - a.hw) * t);
      if (ds < d) { d = ds; hwHere = a.hw + (b.hw - a.hw) * t; }
    }
    if (PROFILED_RIVERS.includes(info.ri)) {
      if (d < RIVER_EDGE.d) { RIVER_EDGE.d = d; RIVER_EDGE.ri = info.ri; RIVER_EDGE.hw = hwHere; }
    } else if (d < RIVER_EDGE.other) RIVER_EDGE.other = d;
  }
  return RIVER_EDGE;
}

// =========================================================
// HOOGTEPROFIELEN VOOR NIEUWE WEGEN: volgen de natuurlijke grond (gladgestreken),
// met automatische bruggen over rivieren en zee-inhammen en vlakke T-splitsingen.
// =========================================================
function segIntersectT(ax, az, bx, bz, cx, cz, dx, dz) {
  const rX = bx - ax, rZ = bz - az, sX = dx - cx, sZ = dz - cz;
  const denom = rX * sZ - rZ * sX;
  if (Math.abs(denom) < 1e-9) return -1;
  const t = ((cx - ax) * sZ - (cz - az) * sX) / denom;
  const v = ((cx - ax) * rZ - (cz - az) * rX) / denom;
  return t >= 0 && t <= 1 && v >= 0 && v <= 1 ? t : -1;
}

function buildRoadProfile(curve, closed, opts = {}) {
  const L = curve.getLength();
  const N = Math.max(64, Math.round(L / 1.5));
  const step = L / N;
  const count = closed ? N : N + 1;
  const pts = [];
  const raw = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const p = curve.getPointAt(i / N);
    pts.push(p);
    raw[i] = getNaturalGroundBase(p.x, p.z);
  }
  const wrap = (i) => (closed ? ((i % count) + count) % count : THREE.MathUtils.clamp(i, 0, count - 1));

  // 1. Zee/meer onder de weg: markeren en lineair overbruggen
  const isWater = Array.from(raw, (h) => h < 0.15);
  const waterRuns = [];
  {
    const startScan = closed ? Math.max(0, isWater.findIndex((w) => !w)) : 0;
    const visited = new Uint8Array(count);
    for (let k = 0; k < count; k++) {
      const i = wrap(startScan + k);
      if (!isWater[i] || visited[i]) continue;
      let len = 0;
      while (len < count && isWater[wrap(i + len)] && !(closed === false && i + len >= count)) {
        visited[wrap(i + len)] = 1;
        len++;
      }
      waterRuns.push({ a: i, len });
    }
    waterRuns.forEach(({ a, len }) => {
      const hA = raw[wrap(a - 1)];
      const hB = raw[wrap(a + len)];
      for (let k = 0; k < len; k++) raw[wrap(a + k)] = THREE.MathUtils.lerp(hA, hB, (k + 1) / (len + 1));
    });
  }

  // 2. Gladstrijken (3x box blur)
  const radius = Math.max(1, Math.round((opts.smoothM ?? 50) / step));
  let cur = raw;
  for (let pass = 0; pass < 3; pass++) {
    const next = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) sum += cur[wrap(i + k)];
      next[i] = sum / (radius * 2 + 1);
    }
    cur = next;
  }
  const minY = opts.minY ?? 1.8;
  for (let i = 0; i < count; i++) cur[i] = Math.max(cur[i], minY);

  const uDist = (u, c) => {
    let d = u - c;
    if (closed) { while (d > 0.5) d -= 1; while (d < -0.5) d += 1; }
    return Math.abs(d);
  };
  const applyFlat = (uc, y, flatM, blendM) => {
    for (let i = 0; i < count; i++) {
      const dm = uDist(i / N, uc) * L;
      if (dm < blendM) cur[i] = THREE.MathUtils.lerp(y, cur[i], THREE.MathUtils.smoothstep(dm, flatM, blendM));
    }
  };

  // 3. Bruggen: zee-inhammen (hangbrug) en rivierkruisingen (houten brug)
  const bridges = [];
  waterRuns.forEach(({ a, len }) => {
    let realWater = false;
    for (let k = 0; k < len && !realWater; k++) {
      const p = pts[wrap(a + k)];
      if (getCoastDist(p.x, p.z) < 30 || getDistToRivers(p.x, p.z) < 2) realWater = true;
    }
    if (!realWater) return; // landinwaartse laagte: wordt land, de weg loopt er gewoon overheen
    const uCenter = ((a + (len - 1) * 0.5) / N) % 1;
    const halfM = len * step * 0.5 + 9;
    const isLong = halfM > 26;
    const deckY = Math.max(isLong ? 5.0 : 1.6, cur[wrap(a + Math.round(len * 0.5))]);
    applyFlat(uCenter, deckY, halfM, halfM * 2.2);
    bridges.push({ uCenter, uHalfSpan: halfM / L, archHeight: isLong ? 2.6 : 1.4, type: isLong ? 'suspension' : 'wood' });
  });

  for (const riv of riverCurves) {
    for (let i = 0; i < count - (closed ? 0 : 1); i++) {
      const p0 = pts[i];
      const p1 = pts[wrap(i + 1)];
      for (let k = 0; k < riv.sampled.length - 1; k++) {
        const r0 = riv.sampled[k];
        const r1 = riv.sampled[k + 1];
        const t = segIntersectT(p0.x, p0.z, p1.x, p1.z, r0.x, r0.z, r1.x, r1.z);
        if (t < 0) continue;
        const uCenter = ((i + t) / N) % 1;
        if (bridges.some((b) => uDist(uCenter, b.uCenter) * L < 30)) continue;
        const hw = r0.hw + (r1.hw - r0.hw) * t;
        // de brug overspant het water langs de weg (schuine kruising = langer) plus de oever aan elke kant
        const ax = p1.x - p0.x, az = p1.z - p0.z, bx = r1.x - r0.x, bz = r1.z - r0.z;
        const sinA = Math.max(0.45, Math.abs(ax * bz - az * bx) / ((Math.hypot(ax, az) * Math.hypot(bx, bz)) || 1));
        const waterHalf = hw / sinA;
        if (hw > 16) {
          // Brede rivier: de iconische rode hangbrug, hoog boven het water
          // hangbrug (landmark): de torens staan op de oever, SUSPENSION_TOWER_BANK voorbij de waterlijn, zodat al
          // het water onder de hoofdoverspanning ligt; aan elke kant een zijoverspanning van SUSPENSION_SIDE x de
          // hoofdoverspanning over het land naar het landhoofd (gangbare verhouding 0,25-0,5)
          const mainHalf = waterHalf + SUSPENSION_TOWER_BANK;
          const halfM = mainHalf * (1 + 2 * SUSPENSION_SIDE);
          const deckY = Math.max(5.2, cur[wrap(Math.round(uCenter * N))]);
          applyFlat(uCenter, deckY, halfM, halfM * 2.2);
          bridges.push({ uCenter, uHalfSpan: halfM / L, archHeight: 2.6, type: 'suspension', towerFrac: (halfM - mainHalf) / (2 * halfM), towerHeight: 1.35 + (2 * mainHalf) / SUSPENSION_SAG });
        } else {
          const halfM = waterHalf + BRIDGE_BANK;
          // Dek iets boven de oever houden (max 4.2m) met een lange, rustige aanloop i.p.v. een steile duik
          const deckY = THREE.MathUtils.clamp(cur[wrap(Math.round(uCenter * N))], 1.45, 4.2);
          applyFlat(uCenter, deckY, halfM, halfM + 48);
          bridges.push({ uCenter, uHalfSpan: halfM / L, archHeight: 1.5, type: 'wood' });
        }
      }
    }
  }

  // Optioneel: gelijkmatige klim (spiraalweg) van begin- naar eindhoogte
  if (opts.linearRamp) {
    const y0 = opts.flats && opts.flats[0] && opts.flats[0].u === 0 && opts.flats[0].y != null ? opts.flats[0].y : cur[0];
    const y1 = cur[count - 1];
    for (let i = 0; i < count; i++) cur[i] = THREE.MathUtils.lerp(y0, y1, i / (count - 1));
  }

  // 4. Vlakke T-splitsingen (aansluitingen op andere wegen)
  (opts.flats || []).forEach((f) => {
    const y = f.y ?? cur[wrap(Math.round(f.u * N))];
    f.resolvedY = y;
    applyFlat(f.u, y, f.flatM ?? 9, f.blendM ?? 38);
  });

  const elevFn = (u) => {
    const fi = (closed ? ((u % 1) + 1) % 1 : THREE.MathUtils.clamp(u, 0, 1)) * N;
    const i0 = Math.floor(fi);
    const f = fi - i0;
    return THREE.MathUtils.lerp(cur[wrap(i0)], cur[wrap(i0 + 1)], f);
  };
  const bridgeFn = (u) => {
    for (let i = 0; i < bridges.length; i++) {
      const b = bridges[i];
      let diff = u - b.uCenter;
      if (closed) { while (diff > 0.5) diff -= 1; while (diff < -0.5) diff += 1; }
      if (Math.abs(diff) <= b.uHalfSpan) {
        const norm = diff / b.uHalfSpan;
        const archY = 0.5 * (1 + Math.cos(norm * Math.PI)) * b.archHeight;
        return { onBridge: true, bridgeId: `${opts.id}_${i}`, norm, archY };
      }
    }
    return { onBridge: false, bridgeId: null, norm: 0, archY: 0 };
  };
  return { elevFn, bridgeFn, bridges, length: L };
}

function closestUOnCurve(curve, x, z, closed, steps = 2000) {
  let best = 0;
  let bestD = Infinity;
  for (let k = 0; k <= steps; k++) {
    const u = k / steps;
    const p = curve.getPointAt(closed ? u % 1 : u);
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < bestD) { bestD = d; best = u % 1; }
  }
  return best;
}

function frameAt(curve, u) {
  const pt = curve.getPointAt(u);
  const tan = curve.getTangentAt(u);
  const len = Math.hypot(tan.x, tan.z) || 1;
  const tx = tan.x / len;
  const tz = tan.z / len;
  return { pt, tx, tz, nx: -tz, nz: tx };
}

// =========================================================
// KUSTWEG (COAST HWY): onregelmatige route rond het eiland —
// strandboulevard in het zuiden, kliffen in het oosten, hangbrug over de fjord,
// en een slingerend stuk langs de bosrijke noordwestkust.
// =========================================================
const COAST_HWY_POINTS = [
  [-284, 52], [-266, 8], [-255, -25], [-262, -85], [-250, -150], [-215, -200], [-162, -246], [-100, -270],
  [-40, -276], [12, -268], [62, -252], [112, -222], [150, -178], [185, -137], [220, -98],
  [258, -52], [296, 2], [304, 54], [278, 100], [254, 140], [250, 184], [222, 222], [176, 252], [128, 288],
  [62, 318], [-15, 324], [-92, 315], [-160, 290], [-210, 252], [-248, 200], [-276, 150], [-296, 104]
];
export const ringCurve = new THREE.CatmullRomCurve3(
  COAST_HWY_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)),
  true,
  'centripetal',
  0.5
);

// Aansluitpunten op de kustweg (wereldpunten; u wordt opgezocht)
const RING_JUNCTION_POINTS = {
  north: [112, -222],
  south: [80, 315],
  west: [-268, 14],
  east: [228, -89],
  prairie: [152, 270],
  trailWest: [-257, -45],
  trailNorth: [-64, -276],
  // uitbreiding van het eiland (plan A): South Shore Drive, Cape Road en de lus over de noordoostkaap
  shoreWest: [-113, 309],
  cape: [-292, 77],
  neCapeA: [169, -156],
  neCapeB: [269, -38]
};
export const RING_JUNCTIONS = {};
Object.entries(RING_JUNCTION_POINTS).forEach(([key, [x, z]]) => {
  RING_JUNCTIONS[key] = { u: closestUOnCurve(ringCurve, x, z, true) };
});

const ringProfile = buildRoadProfile(ringCurve, true, {
  id: 'coast_hwy',
  smoothM: 38,
  minY: 2.0,
  flats: Object.values(RING_JUNCTIONS).map((j) => {
    const f = { u: j.u };
    j.flat = f;
    return f;
  })
});
export const getRingBaseElev = ringProfile.elevFn;
export const getRingBridgeAtU = ringProfile.bridgeFn;
export const RING_BRIDGES = ringProfile.bridges;
Object.values(RING_JUNCTIONS).forEach((j) => {
  const fr = frameAt(ringCurve, j.u);
  // normaal richting eilandcentrum
  let inX = fr.nx, inZ = fr.nz;
  if (inX * (ISLAND_CENTER.x - fr.pt.x) + inZ * (ISLAND_CENTER.z - fr.pt.z) < 0) { inX = -inX; inZ = -inZ; }
  j.x = fr.pt.x; j.z = fr.pt.z; j.y = j.flat.resolvedY; j.inX = inX; j.inZ = inZ;
});

// =========================================================
// VERBINDINGSWEGEN: binnenland -> kustweg
// =========================================================
function hostJunction(curve, u, elevFn) {
  const fr = frameAt(curve, u);
  let outX = fr.nx, outZ = fr.nz;
  if (outX * (fr.pt.x - ISLAND_CENTER.x) + outZ * (fr.pt.z - ISLAND_CENTER.z) < 0) { outX = -outX; outZ = -outZ; }
  return { x: fr.pt.x, z: fr.pt.z, y: elevFn(u), outX, outZ };
}

function ringEndpoint(ringJ, fromInside = true) {
  // Benadering vanaf de binnenkant van de kustweg (richting eilandcentrum)
  const s = fromInside ? 1 : -1;
  return { x: ringJ.x, z: ringJ.z, y: ringJ.y, outX: ringJ.inX * s, outZ: ringJ.inZ * s };
}

function makeLinkRoad(id, a, b, midPoints, smoothM = 40, teePoints = []) {
  // a en b: { x, z, y, outX, outZ } met out = richting waarin de nieuwe weg vertrekt; b = { x, z, dead: true } is een
  // doodlopend eind (geen aansluiting, de hoogte volgt het land)
  const wps = [
    new THREE.Vector3(a.x - a.outX * 1.2, 0, a.z - a.outZ * 1.2),
    new THREE.Vector3(a.x + a.outX * 16, 0, a.z + a.outZ * 16),
    ...midPoints.map((p) => new THREE.Vector3(p[0], 0, p[1])),
    ...(b.dead
      ? [new THREE.Vector3(b.x, 0, b.z)]
      : [new THREE.Vector3(b.x + b.outX * 16, 0, b.z + b.outZ * 16), new THREE.Vector3(b.x - b.outX * 1.2, 0, b.z - b.outZ * 1.2)])
  ];
  const curve = new THREE.CatmullRomCurve3(wps, false, 'centripetal', 0.5);
  const teeFlats = teePoints.map(([tx, tz]) => ({ u: closestUOnCurve(curve, tx, tz, false), flatM: 6, blendM: 30 }));
  const prof = buildRoadProfile(curve, false, {
    id,
    smoothM,
    minY: 1.8,
    flats: [
      { u: 0, y: a.y, flatM: 6, blendM: 34 },
      // doodlopend: vlak over de keerlus (de hoogte van het land daar)
      // (een vaste hoogte y waar de weg een terrein op loopt, zoals het ziekenhuis op de heuvel)
      b.dead ? { u: 1, ...(b.y != null ? { y: b.y } : {}), flatM: b.padR + 2, blendM: b.padR + 36 } : { u: 1, y: b.y, flatM: 6, blendM: 34 },
      ...teeFlats
    ]
  });
  return { id, curve, elevFn: prof.elevFn, bridgeFn: prof.bridgeFn, bridges: prof.bridges, host: a, ringJ: b, tees: teeFlats };
}

// T-splitsing halverwege een verbindingsweg; 'out' wijst naar de kant waar de nieuwe weg vertrekt
function teeJunction(road, teeIdx, towardX, towardZ) {
  const t = road.tees[teeIdx];
  const fr = frameAt(road.curve, t.u);
  let outX = fr.nx, outZ = fr.nz;
  if (outX * (towardX - fr.pt.x) + outZ * (towardZ - fr.pt.z) < 0) { outX = -outX; outZ = -outZ; }
  return { x: fr.pt.x, z: fr.pt.z, y: t.resolvedY, outX, outZ };
}

const hostNorth = hostJunction(lakeCurve, U_LAKE_NORTH_JUNCTION, getLakeLoopBaseElev);
const hostSouth = hostJunction(valleyCurve, U_VALLEY_SOUTH_JUNCTION, getValleyBaseElev);
const hostWest = hostJunction(valleyCurve, U_VALLEY_WEST_JUNCTION, getValleyBaseElev);
const hostEast = hostJunction(lakeCurve, U_LAKE_EAST_JUNCTION, getLakeLoopBaseElev);

export const connectorRoads = [
  makeLinkRoad('north_link', hostNorth, ringEndpoint(RING_JUNCTIONS.north), [[92, -130], [112, -178]]),
  makeLinkRoad('south_link', hostSouth, ringEndpoint(RING_JUNCTIONS.south), [[78, 215], [92, 262]]),
  makeLinkRoad('west_link', hostWest, ringEndpoint(RING_JUNCTIONS.west), [[-176, 52], [-222, 30]]),
  // Fox Lake Road: van de meerweg langs de zuidoever van Fox Lake naar de oostelijke kustweg
  makeLinkRoad('fox_lake_road', hostEast, ringEndpoint(RING_JUNCTIONS.east), [[132, -24], [168, -34], [198, -48], [212, -70]], 32, [[176, -37]])
];

// Timber Trail: smal kronkelend bospad door de heuvels met een haarspeldbocht,
// tussen de westkust en de noordkust (alternatieve route door het bos)
export const timberTrail = makeLinkRoad(
  'timber_trail',
  ringEndpoint(RING_JUNCTIONS.trailWest),
  ringEndpoint(RING_JUNCTIONS.trailNorth),
  [
    [-200, -52], [-178, -82], [-186, -112], [-212, -124], [-222, -146], [-196, -166],
    [-160, -150], [-128, -132], [-104, -158], [-110, -192], [-82, -214], [-48, -222]
  ],
  22,
  [[-50, -224]]
);

// =========================================================
// NIEUWE ZIJTAKKEN
// - Pine River Road: van de meerweg langs de westoever van Pine River naar het Timber Trail
// - Prairie Road: van Fox Lake Road dwars door het open oosten, langs Moose Lake, naar de kustweg
// =========================================================
const hostPine = hostJunction(lakeCurve, U_LAKE_PINE_JUNCTION, getLakeLoopBaseElev);
const foxRoad = connectorRoads.find((c) => c.id === 'fox_lake_road');
export const branchRoads = [
  makeLinkRoad(
    'pine_river_road',
    hostPine,
    teeJunction(timberTrail, 0, -26, -212),
    [[-30, -112], [-37, -136], [-25, -162], [-15, -187], [-24, -210]],
    26
  ),
  makeLinkRoad(
    'prairie_road',
    teeJunction(foxRoad, 0, 177, 0),
    ringEndpoint(RING_JUNCTIONS.prairie),
    [[177, -6], [179, 15], [192, 48], [190, 90], [176, 122], [164, 160], [151, 204], [146, 240]],
    30
  )
];

// =========================================================
// WEGEN VAN DE UITBREIDING (plan A)
// - South Shore Drive: vanaf de Prairie Road (kruising met de kustweg) langs de zuidkust naar de kustweg in het westen
// - South Link: doorgetrokken over de kustweg tot een T op South Shore Drive bij de inham
// - Hospital Drive: doodlopend vanaf South Shore Drive, met een keerlus aan het eind
// - Cape Road: doodlopend over de westkaap naar een uitkijkpunt
// - Cape Loop: over de noordoostkaap (de kustweg buigt hier om, het oude stuk blijft); Fox Lake Road loopt door tot
//   de lus
// =========================================================
const deadEnd = (x, z, padR, y = null) => ({ x, z, dead: true, padR, y });
const southShore = makeLinkRoad(
  'south_shore_drive',
  ringEndpoint(RING_JUNCTIONS.prairie, false),
  ringEndpoint(RING_JUNCTIONS.shoreWest, false),
  [[169, 304], [149, 348], [133, 392], [123, 436], [104, 479], [63, 496], [21, 514], [-22, 521], [-57, 491], [-86, 455], [-100, 412], [-107, 364]],
  36,
  [[133, 392], [-100, 410]]
);
const neCape = makeLinkRoad(
  'cape_loop',
  ringEndpoint(RING_JUNCTIONS.neCapeA, false),
  ringEndpoint(RING_JUNCTIONS.neCapeB, false),
  [[204, -167], [238, -176], [273, -175], [292, -145], [300, -110], [297, -75]],
  34,
  [[299, -100]]
);
export const coastRoads = [
  southShore,
  makeLinkRoad('south_link_ext', ringEndpoint(RING_JUNCTIONS.south, false), teeJunction(southShore, 0, 80, 315), [[94, 341], [104, 370]], 30),
  // Hospital Drive loopt zonder keerlus het terrein van het ziekenhuis op: over de flauwe zuidkant van de heuvel en op
  // het eind recht naar het noorden, op de ingang af (places/hospital.js); vaste hoogte op het eind (de heuveltop)
  makeLinkRoad('hospital_drive', teeJunction(southShore, 1, 5, 395), deadEnd(5, 386.5, 0, 12.6), [[-77, 406], [-52, 412], [-28, 415], [-8, 413], [3, 404]], 30),
  makeLinkRoad('cape_road', ringEndpoint(RING_JUNCTIONS.cape, false), deadEnd(-432, -20, 9), [[-322, 74], [-353, 72], [-382, 62], [-408, 45], [-424, 19]], 30),
  neCape,
  makeLinkRoad('fox_lake_ext', ringEndpoint(RING_JUNCTIONS.east, false), teeJunction(neCape, 0, 228, -89), [[252, -98], [277, -101]], 26)
];
// Keerlus aan een doodlopend eind: een ronde asfaltplaat (straal r) waar je omkeert (padR 0: geen lus, de weg loopt
// een terrein op)
export const ROAD_PADS = [];

export const outerRoadDefs = [
  { id: 'coast_hwy', curve: ringCurve, elevFn: getRingBaseElev, bridgeFn: getRingBridgeAtU, bridges: RING_BRIDGES, isClosed: true },
  ...connectorRoads.map((c) => ({ ...c, isClosed: false })),
  { ...timberTrail, isClosed: false },
  ...branchRoads.map((c) => ({ ...c, isClosed: false })),
  ...coastRoads.map((c) => ({ ...c, isClosed: false }))
];
outerRoadDefs.forEach((def) => {
  const count = Math.max(80, Math.round(def.curve.getLength() / 0.85));
  def.samples = sampleRoadCurve(def.id, def.curve, count, def.isClosed, MAIN_HALF_WIDTH, def.elevFn, def.bridgeFn);
});
export const ringSamples = outerRoadDefs[0].samples;
coastRoads.filter((c) => c.ringJ.dead && c.ringJ.padR > 0).forEach((c) => {
  const def = outerRoadDefs.find((d) => d.id === c.id);
  const e = def.samples[def.samples.length - 1];
  ROAD_PADS.push({ x: e.x, z: e.z, y: e.y, r: c.ringJ.padR, id: c.id });
});

export const allRoadNetworks = [
  { id: 'lake_loop', samples: lakeSamples, halfWidth: MAIN_HALF_WIDTH, isClosed: true },
  { id: 'valley_road', samples: valleySamples, halfWidth: MAIN_HALF_WIDTH, isClosed: false },
  ...streetSampleSets.map((s) => ({ id: s.def.id, samples: s.samples, halfWidth: s.def.halfWidth, isClosed: false })),
  ...outerRoadDefs.map((d) => ({ id: d.id, samples: d.samples, halfWidth: MAIN_HALF_WIDTH, isClosed: d.isClosed }))
];

// PERFORMANCE FIX: Spatial Hash Grid voor alle wegpunten zodat `getClosestNetworkRoad` 20x sneller is!
const ROAD_HASH_CELL = 16;
const roadSpatialMap = new Map();
// Numerieke sleutel i.p.v. een string: geen garbage per opvraging (terrein-bake én elk frame)
const roadHashKey = (cx, cz) => (cx + 2048) * 4096 + (cz + 2048);
const allFlatRoadSamples = [];

allRoadNetworks.forEach((net) => {
  net.samples.forEach((s) => {
    const globalIdx = allFlatRoadSamples.length;
    allFlatRoadSamples.push(s);
    const cx = Math.floor(s.x / ROAD_HASH_CELL);
    const cz = Math.floor(s.z / ROAD_HASH_CELL);
    // Registreer in 5x5 buurcellen: elke weg wordt tot minstens 32 m afstand gevonden
    // (nodig voor de brede, flauwe taluds langs wegen; anders ontstaat een richel aan de rand van het zoekbereik)
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const key = roadHashKey(cx + dx, cz + dz);
        let bucket = roadSpatialMap.get(key);
        if (!bucket) {
          bucket = [];
          roadSpatialMap.set(key, bucket);
        }
        bucket.push(globalIdx);
      }
    }
  });
});

// keerlussen tellen mee als weg (een punt met de straal van de lus als halve breedte): er komt niets op te staan, het
// land eronder ligt vlak en je rijdt erop over asfalt
ROAD_PADS.forEach((pad) => {
  const def = outerRoadDefs.find((d) => d.id === pad.id);
  const e = def.samples[def.samples.length - 1];
  const s = { ...e, x: pad.x, z: pad.z, y: pad.y, halfWidth: pad.r, pad: true };
  const globalIdx = allFlatRoadSamples.length;
  allFlatRoadSamples.push(s);
  const cx = Math.floor(s.x / ROAD_HASH_CELL);
  const cz = Math.floor(s.z / ROAD_HASH_CELL);
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      const key = roadHashKey(cx + dx, cz + dz);
      if (!roadSpatialMap.has(key)) roadSpatialMap.set(key, []);
      roadSpatialMap.get(key).push(globalIdx);
    }
  }
});

export function getClosestNetworkRoad(x, z) {
  const cx = Math.floor(x / ROAD_HASH_CELL);
  const cz = Math.floor(z / ROAD_HASH_CELL);
  const bucket = roadSpatialMap.get(roadHashKey(cx, cz));

  if (!bucket) {
    return { sample: null, dist: 999, marginDist: 999 };
  }

  let bestSample = null;
  let bestMarginDist = Infinity;
  let bestRawDist = Infinity;

  for (let i = 0; i < bucket.length; i++) {
    const s = allFlatRoadSamples[bucket[i]];
    const rawDist = Math.hypot(x - s.x, z - s.z);
    const marginDist = rawDist - s.halfWidth;
    if (marginDist < bestMarginDist) {
      bestMarginDist = marginDist;
      bestRawDist = rawDist;
      bestSample = s;
    }
  }

  return { sample: bestSample, dist: bestRawDist, marginDist: bestMarginDist };
}

// Voor resetten van grote afstand (buiten 24m van een weg) eenmalige fallback:
export function findNearestRoadAnywhere(x, z) {
  let best = allFlatRoadSamples[0];
  let bestSq = Infinity;
  for (let i = 0; i < allFlatRoadSamples.length; i += 3) {
    const s = allFlatRoadSamples[i];
    const dSq = (x - s.x) ** 2 + (z - s.z) ** 2;
    if (dSq < bestSq) {
      bestSq = dSq;
      best = s;
    }
  }
  return best;
}

export const INTERSECTIONS = [
  { x: jEastPt.x, z: jEastPt.z, y: jEastYFn(), r: 7.8 },
  { x: jWestPt.x, z: jWestPt.z, y: jWestYFn(), r: 7.8 },
  // Dorpsstraten: aansluitingen op de meerweg en de valleiweg
  ...townStreetDefs.filter((d) => d.elevFn(0) !== TOWN_ELEV || d.curve.v1.z < 90).map((d) => ({ x: d.curve.v1.x, z: d.curve.v1.z, y: d.elevFn(0), r: 7.0 })),
  ...townStreetDefs.filter((d) => Math.abs(d.elevFn(1) - TOWN_ELEV) > 0.01).map((d) => ({ x: d.curve.v2.x, z: d.curve.v2.z, y: d.elevFn(1), r: 7.0 })),
  // Kruispunten in het dorp zelf (eigen bestrating: geen asfaltschijf, zie road-meshes.js)
  ...TOWN_JUNCTIONS.map((j) => ({ x: j.x, z: j.z, y: TOWN_ELEV, r: 5.2, town: true })),
  // Nieuwe T-splitsingen van de verbindingswegen en de spiraalweg
  ...connectorRoads.flatMap((c) => [
    { x: c.host.x, z: c.host.z, y: c.host.y, r: 7.8 },
    { x: c.ringJ.x, z: c.ringJ.z, y: c.ringJ.y, r: 7.8 }
  ]),
  { x: timberTrail.host.x, z: timberTrail.host.z, y: timberTrail.host.y, r: 7.8 },
  { x: timberTrail.ringJ.x, z: timberTrail.ringJ.z, y: timberTrail.ringJ.y, r: 7.8 },
  ...branchRoads.flatMap((c) => [
    { x: c.host.x, z: c.host.z, y: c.host.y, r: 7.8 },
    { x: c.ringJ.x, z: c.ringJ.z, y: c.ringJ.y, r: 7.8 }
  ]),
  ...coastRoads.flatMap((c) => [
    { x: c.host.x, z: c.host.z, y: c.host.y, r: 7.8 },
    ...(c.ringJ.dead ? [] : [{ x: c.ringJ.x, z: c.ringJ.z, y: c.ringJ.y, r: 7.8 }])
  ]),
  // keerlussen (asfaltplaat met de straal van de lus; r / 0,78 omdat road-meshes de plaat op 0,78 x r tekent)
  ...ROAD_PADS.map((p) => ({ x: p.x, z: p.z, y: p.y, r: p.r / 0.78, pad: true }))
];
// een kustwegaansluiting met wegen aan beide kanten (kruising) maar één keer
for (let i = INTERSECTIONS.length - 1; i > 0; i--) {
  if (INTERSECTIONS.slice(0, i).some((o) => Math.hypot(o.x - INTERSECTIONS[i].x, o.z - INTERSECTIONS[i].z) < 1)) INTERSECTIONS.splice(i, 1);
}

export function isInsideIntersection(x, z, extraR = 0) {
  for (const inter of INTERSECTIONS) {
    if (Math.hypot(x - inter.x, z - inter.z) < inter.r + extraR) return true;
  }
  return false;
}
