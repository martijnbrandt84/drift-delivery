import * as THREE from 'three';
import { COAST_OUTLINES } from './coast-data.js';

// =========================================================
// EILANDVORM, KUST, FJORD, BERGEN & MOOSE LAKE
// Pure functies (alleen THREE-math) zodat wegen én terrein dezelfde "natuurlijke" grond kennen.
// =========================================================
export const ISLAND_CENTER = { x: 0, z: 30 };
// De wereld (terrein, rijgrens, vlieggrens, kaart): een vierkant van 2 x WORLD_HALF rond WORLD_CENTER. Het nieuwe land
// van de uitbreiding (plan A) loopt tot z ~590 en x ~-470; daarom ligt het midden ~110 m zuidelijker dan het oude
// terrein (±440 rond 0) en is het vierkant 1060 m.
export const WORLD_CENTER = { x: 0, z: 110 };
export const WORLD_HALF = 530;
export const OCEAN_FLOOR = -7.0;

function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function bump(theta, center, sigma) {
  return Math.exp(-((angDiff(theta, center) / sigma) ** 2));
}

export function getIslandPolar(x, z) {
  const dx = x - ISLAND_CENTER.x;
  const dz = z - ISLAND_CENTER.z;
  return { r: Math.hypot(dx, dz), theta: Math.atan2(dz, dx) };
}

// ---------------------------------------------------------
// KUST: de getekende kustlijn (coast-data.js) als afstandsveld
// ---------------------------------------------------------
// getCoastDist(x, z): afstand tot de kustlijn in meters, positief op het land, negatief op zee. Een raster van 2 m over
// de hele wereld; dicht bij de kust exact (afstand tot de lijnstukken), verder weg via het dichtstbijzijnde kustpunt
// (doorgegeven over het raster). Tussen de rasterpunten lineair, dus glad.
const COAST_CELL = 2;
const COAST_N = Math.round((WORLD_HALF * 2) / COAST_CELL) + 1;
const COAST_X0 = WORLD_CENTER.x - WORLD_HALF;
const COAST_Z0 = WORLD_CENTER.z - WORLD_HALF;
const coastField = new Float32Array(COAST_N * COAST_N);
(function buildCoastField() {
  const N = COAST_N;
  const inside = new Uint8Array(N * N);
  // 1. binnen of buiten (scanlijn, even-oneven over alle lijnen: een eilandje is een eigen lijn)
  const xs = [];
  for (let iz = 0; iz < N; iz++) {
    const z = COAST_Z0 + iz * COAST_CELL;
    xs.length = 0;
    for (const o of COAST_OUTLINES) {
      const n = o.length / 2;
      for (let k = 0; k < n; k++) {
        const ax = o[2 * k], az = o[2 * k + 1];
        const bx = o[(2 * k + 2) % o.length], bz = o[(2 * k + 3) % o.length];
        if ((az <= z) !== (bz <= z)) xs.push(ax + ((z - az) / (bz - az)) * (bx - ax));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] - COAST_X0) / COAST_CELL));
      const i1 = Math.min(N - 1, Math.floor((xs[k + 1] - COAST_X0) / COAST_CELL));
      for (let ix = i0; ix <= i1; ix++) inside[iz * N + ix] = 1;
    }
  }
  // 2. dichtstbijzijnde kustpunt: exact binnen een band rond elk lijnstuk
  const px = new Float32Array(N * N).fill(NaN);
  const pz = new Float32Array(N * N);
  const best = new Float32Array(N * N).fill(Infinity);
  const BAND = 6;
  for (const o of COAST_OUTLINES) {
    const n = o.length / 2;
    for (let k = 0; k < n; k++) {
      const ax = o[2 * k], az = o[2 * k + 1];
      const bx = o[(2 * k + 2) % o.length], bz = o[(2 * k + 3) % o.length];
      const dx = bx - ax, dz = bz - az;
      const L2 = dx * dx + dz * dz || 1e-9;
      const gx0 = Math.max(0, Math.floor((Math.min(ax, bx) - BAND - COAST_X0) / COAST_CELL));
      const gx1 = Math.min(N - 1, Math.ceil((Math.max(ax, bx) + BAND - COAST_X0) / COAST_CELL));
      const gz0 = Math.max(0, Math.floor((Math.min(az, bz) - BAND - COAST_Z0) / COAST_CELL));
      const gz1 = Math.min(N - 1, Math.ceil((Math.max(az, bz) + BAND - COAST_Z0) / COAST_CELL));
      for (let iz = gz0; iz <= gz1; iz++) {
        const z = COAST_Z0 + iz * COAST_CELL;
        for (let ix = gx0; ix <= gx1; ix++) {
          const x = COAST_X0 + ix * COAST_CELL;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
          const qx = ax + dx * t, qz = az + dz * t;
          const d2 = (x - qx) ** 2 + (z - qz) ** 2;
          const i = iz * N + ix;
          if (d2 < best[i]) { best[i] = d2; px[i] = qx; pz[i] = qz; }
        }
      }
    }
  }
  // 3. verder weg: het kustpunt van de buren doorgeven (twee keer heen en terug over het raster)
  const relax = (i, j, x, z) => {
    if (Number.isNaN(px[j])) return;
    const d2 = (x - px[j]) ** 2 + (z - pz[j]) ** 2;
    if (d2 < best[i]) { best[i] = d2; px[i] = px[j]; pz[i] = pz[j]; }
  };
  for (let pass = 0; pass < 2; pass++) {
    for (let iz = 0; iz < N; iz++) {
      const z = COAST_Z0 + iz * COAST_CELL;
      for (let ix = 0; ix < N; ix++) {
        const x = COAST_X0 + ix * COAST_CELL;
        const i = iz * N + ix;
        if (ix > 0) relax(i, i - 1, x, z);
        if (iz > 0) { relax(i, i - N, x, z); if (ix > 0) relax(i, i - N - 1, x, z); if (ix < N - 1) relax(i, i - N + 1, x, z); }
      }
      for (let ix = N - 1; ix >= 0; ix--) { const x = COAST_X0 + ix * COAST_CELL; if (ix < N - 1) relax(iz * N + ix, iz * N + ix + 1, x, z); }
    }
    for (let iz = N - 1; iz >= 0; iz--) {
      const z = COAST_Z0 + iz * COAST_CELL;
      for (let ix = N - 1; ix >= 0; ix--) {
        const x = COAST_X0 + ix * COAST_CELL;
        const i = iz * N + ix;
        if (ix < N - 1) relax(i, i + 1, x, z);
        if (iz < N - 1) { relax(i, i + N, x, z); if (ix < N - 1) relax(i, i + N + 1, x, z); if (ix > 0) relax(i, i + N - 1, x, z); }
      }
      for (let ix = 0; ix < N; ix++) { const x = COAST_X0 + ix * COAST_CELL; if (ix > 0) relax(iz * N + ix, iz * N + ix - 1, x, z); }
    }
  }
  for (let i = 0; i < N * N; i++) {
    const d = Math.sqrt(best[i]);
    coastField[i] = inside[i] ? d : -d;
  }
})();

export function getCoastDist(x, z) {
  const fx = (x - COAST_X0) / COAST_CELL;
  const fz = (z - COAST_Z0) / COAST_CELL;
  if (fx < 0 || fz < 0 || fx >= COAST_N - 1 || fz >= COAST_N - 1) return -200; // buiten de wereld: open zee
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const tz = fz - iz;
  const i = iz * COAST_N + ix;
  const a = coastField[i] + (coastField[i + 1] - coastField[i]) * tx;
  const b = coastField[i + COAST_N] + (coastField[i + COAST_N + 1] - coastField[i + COAST_N]) * tx;
  return a + (b - a) * tz;
}

// Kustlijn-straal rondom het eilandcentrum: het verste punt van het hoofdeiland langs de straal (de eilandjes tellen
// niet mee). Voor wat langs de buitenkust gaat (orka's, helmgras, uitkijkplekken); of iets op het land ligt, zegt
// getCoastDist.
const RADIUS_BINS = 2048;
let radiusTable = null;
export function getCoastRadius(theta) {
  if (!radiusTable) {
    radiusTable = new Float32Array(RADIUS_BINS);
    const main = COAST_OUTLINES[0];
    const n = main.length / 2;
    for (let b = 0; b < RADIUS_BINS; b++) {
      const th = -Math.PI + ((b + 0.5) / RADIUS_BINS) * Math.PI * 2;
      const ux = Math.cos(th), uz = Math.sin(th);
      let rMax = 0;
      for (let k = 0; k < n; k++) {
        const ax = main[2 * k] - ISLAND_CENTER.x, az = main[2 * k + 1] - ISLAND_CENTER.z;
        const bx = main[(2 * k + 2) % main.length] - ISLAND_CENTER.x, bz = main[(2 * k + 3) % main.length] - ISLAND_CENTER.z;
        // snijpunt van de straal (t * u) met het lijnstuk a + s (b - a)
        const ex = bx - ax, ez = bz - az;
        const den = ux * ez - uz * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = (ax * ez - az * ex) / den;
        const sl = (ax * uz - az * ux) / den;
        if (t > 0 && sl >= 0 && sl <= 1) rMax = Math.max(rMax, t);
      }
      radiusTable[b] = rMax;
    }
  }
  const f = ((theta + Math.PI) / (Math.PI * 2)) * RADIUS_BINS - 0.5;
  const i0 = ((Math.floor(f) % RADIUS_BINS) + RADIUS_BINS) % RADIUS_BINS;
  const i1 = (i0 + 1) % RADIUS_BINS;
  const k = f - Math.floor(f);
  return radiusTable[i0] * (1 - k) + radiusTable[i1] * k;
}

// 0 = zandstrand, 1 = steile rotskliffen (de oude kust, per richting vanuit het eilandmidden)
export function getCliffiness(theta) {
  const n = Math.sin(theta * 2 + 1.2) * 0.8 + Math.sin(theta * 5 - 0.4) * 0.4 + bump(theta, -2.15, 0.6) * 0.5;
  return THREE.MathUtils.smoothstep(n, -0.1, 0.45);
}

// De oude, ronde kustlijn (voor de uitbreiding): alleen nog om te weten waar de kust hetzelfde bleef
export function oldCoastRadius(theta) {
  return 335 + Math.sin(theta * 3 + 0.7) * 18 + Math.cos(theta * 5 - 0.3) * 10 + Math.sin(theta * 11 + 1.3) * 5 + bump(theta, -2.15, 0.5) * 35;
}

// Hoeveel land ligt er rond (x, z) (vierkant van ~120 m): ~0,5 langs een rechte kust, meer in een baai, minder op een
// kaappunt. Raster van 4 m uit het afstandsveld.
const FRAC_CELL = 4;
const FRAC_N = Math.round((WORLD_HALF * 2) / FRAC_CELL) + 1;
let fracSum = null;
function landFraction(x, z) {
  const N = FRAC_N;
  if (!fracSum) {
    fracSum = new Float64Array((N + 1) * (N + 1));
    for (let iz = 0; iz < N; iz++) {
      let row = 0;
      for (let ix = 0; ix < N; ix++) {
        row += getCoastDist(COAST_X0 + ix * FRAC_CELL, COAST_Z0 + iz * FRAC_CELL) > 0 ? 1 : 0;
        fracSum[(iz + 1) * (N + 1) + ix + 1] = fracSum[iz * (N + 1) + ix + 1] + row;
      }
    }
  }
  const R = 15; // cellen (60 m) naar elke kant
  const cx = Math.round((x - COAST_X0) / FRAC_CELL);
  const cz = Math.round((z - COAST_Z0) / FRAC_CELL);
  const x0 = Math.max(0, cx - R), x1 = Math.min(N, cx + R + 1), z0 = Math.max(0, cz - R), z1 = Math.min(N, cz + R + 1);
  const W = N + 1;
  const sum = fracSum[z1 * W + x1] - fracSum[z0 * W + x1] - fracSum[z1 * W + x0] + fracSum[z0 * W + x0];
  return sum / ((2 * R + 1) * (2 * R + 1));
}

// Strand of klif op een plek aan de kust (0 = zandstrand, 1 = rotskliffen). Waar de kust bij de uitbreiding hetzelfde
// bleef, blijft het zoals het was (de stranden van North Beach, de strandwachttorens); langs nieuwe kust volgt het de
// vorm: rots op smalle kaappunten die in zee steken, strand langs rechte stukken, in baaien en in de inham.
export function getCliffinessAt(x, z) {
  const pol = getIslandPolar(x, z);
  // per richting: ligt de kust nog (bijna) waar hij vroeger lag?
  const changed = THREE.MathUtils.smoothstep(Math.abs(getCoastRadius(pol.theta) - oldCoastRadius(pol.theta)), 6, 25);
  const old = getCliffiness(pol.theta);
  if (changed < 0.001) return old;
  const geo = THREE.MathUtils.smoothstep(0.42 - landFraction(x, z), 0, 0.14);
  return THREE.MathUtils.lerp(old, geo, changed);
}

// Willow Pond: meertje in het zuidelijke land, tussen Hospital Drive en de kustweg (ovaal met een natuurlijke rand)
export const WILLOW_POND = { x: 2, z: 462, rx: 38, rz: 21, ang: (-12 * Math.PI) / 180, seed: 1.3, r: Math.sqrt(38 * 21) };

// Beboste heuvels (geen bergen meer): glooiend bos in het noordwesten en wat heuvels in het oosten
export const FOREST_HILLS = [
  { x: -195, z: -95, h: 8.5, s: 34 },
  { x: -135, z: -160, h: 10.5, s: 40 },
  { x: -230, z: -175, h: 9.0, s: 42 },
  { x: -70, z: -228, h: 7.5, s: 34 },
  { x: -170, z: -235, h: 8.0, s: 36 },
  { x: 45, z: -205, h: 6.0, s: 30 },
  { x: 255, z: -55, h: 6.5, s: 38 },
  { x: -225, z: 15, h: 5.5, s: 30 }
];
// Uitkijktoren op de hoogste bosheuvel
export const LOOKOUT_HILL = FOREST_HILLS[1];

// Moose Lake: groter bosmeer in het zuidoosten met lodge
export const MOOSE_LAKE = { x: 212, z: 172, r: 31 };
// Fox Lake: tweede meertje aan de oostkant (waar vroeger het fjord lag)
export const FOX_LAKE = { x: 168, z: -66, r: 23 };
const INLAND_LAKES = [MOOSE_LAKE, FOX_LAKE, WILLOW_POND];
// afstand tot het midden van een meer, geschaald naar zijn straal r (een ovaal meer met een golvende rand telt zo als
// een rond meer van straal r)
export function lakeDist(lake, x, z) {
  if (!lake.rx) return Math.hypot(x - lake.x, z - lake.z);
  const dx = x - lake.x, dz = z - lake.z;
  const u = dx * Math.cos(lake.ang) + dz * Math.sin(lake.ang);
  const v = -dx * Math.sin(lake.ang) + dz * Math.cos(lake.ang);
  const t = Math.atan2(v / lake.rz, u / lake.rx);
  const wob = 1 + 0.13 * Math.sin(3 * t + lake.seed) + 0.08 * Math.sin(5 * t + 2 * lake.seed) + 0.05 * Math.cos(7 * t + lake.seed);
  return (Math.hypot(u / lake.rx, v / lake.rz) / wob) * lake.r;
}

export function getNaturalGroundBase(x, z) {
  // Snelle uitweg voor open zee (ruim de helft van het terreinraster)
  const inland = getCoastDist(x, z);
  if (inland < -32) return OCEAN_FLOOR;

  const r = Math.hypot(x, z - 25);
  const theta = Math.atan2(z - 25, x);

  const broadHills =
    Math.sin(x * 0.021 + 0.5) * Math.cos(z * 0.019 - 0.2) * 5.4 +
    Math.sin((x - z) * 0.016 + 1.1) * 3.5 +
    Math.cos(x * 0.038 + z * 0.035) * 1.25;

  const hillEast = Math.exp(-(((x - 54) ** 2 + (z - 124) ** 2) / (33 ** 2))) * 8.8;
  const hillWest = Math.exp(-(((x + 56) ** 2 + (z - 118) ** 2) / (35 ** 2))) * 8.2;

  // Glooiende hooglanden rondom de oude vallei (vervangt de oude bergmuur rond r=156)
  const uplandBlend = THREE.MathUtils.smoothstep(r, 135, 190);
  const uplands = uplandBlend * (2.6 + Math.sin(theta * 5 + 0.4) * 1.8 + Math.cos(theta * 8 - 0.6) * 1.2);

  let h = 3.5 + broadHills + hillEast + hillWest + uplands;
  h += uplandBlend * (Math.sin(x * 0.045 + 0.7) * Math.cos(z * 0.05 - 1.1) * 1.6);

  // Buitengebied nooit onder water laten zakken (geen toevallige plassen op het land)
  const minOuter = THREE.MathUtils.lerp(-99, 1.3, THREE.MathUtils.smoothstep(r, 92, 125));
  h = Math.max(h, minOuter);

  // Bosheuvels + fijne golving in het buitengebied (leuk op-en-neer rijden)
  for (const m of FOREST_HILLS) {
    const g = Math.exp(-((x - m.x) ** 2 + (z - m.z) ** 2) / (m.s * m.s));
    if (g > 0.003) h += m.h * g;
  }

  // Kust: strand of klif, daarna de oceaan
  const pol = getIslandPolar(x, z);

  // Lage kustvlakte in het zuiden: de strandboulevard ligt hier vlak boven het strand
  const southPlain = bump(pol.theta, 1.5, 0.62) * (1 - THREE.MathUtils.smoothstep(inland, 45, 120));
  if (southPlain > 0.001) h = THREE.MathUtils.lerp(h, 2.0 + Math.sin(x * 0.03) * 0.4, southPlain * 0.9);

  // Moose Lake, Fox Lake en Willow Pond (komvormig; na de kustvlakte, die het land in het zuiden vlak legt)
  for (const lake of INLAND_LAKES) {
    const dLake = lakeDist(lake, x, z);
    if (dLake >= lake.r + 16) continue;
    if (dLake > lake.r - 6) {
      const t = THREE.MathUtils.smoothstep(dLake, lake.r - 6, lake.r + 16);
      h = Math.min(h, THREE.MathUtils.lerp(-0.74, h, t));
    } else {
      const t = THREE.MathUtils.smoothstep(dLake, lake.r - 14, lake.r - 6);
      h = Math.min(h, THREE.MathUtils.lerp(-2.6, -0.74, t));
    }
  }

  if (inland < 45) {
    const cliff = getCliffinessAt(x, z);
    let beachH;
    if (inland >= 0) beachH = THREE.MathUtils.lerp(0.34, h, THREE.MathUtils.smoothstep(inland, 9, 38));
    else beachH = THREE.MathUtils.lerp(0.34, OCEAN_FLOOR, THREE.MathUtils.smoothstep(-inland, 0, 28));

    let cliffH;
    const cliffTop = Math.max(h, 6.5 + Math.sin(pol.theta * 13) * 1.6);
    if (inland >= 0) cliffH = THREE.MathUtils.lerp(cliffTop, h, THREE.MathUtils.smoothstep(inland, 6, 40));
    else cliffH = THREE.MathUtils.lerp(cliffTop, OCEAN_FLOOR, THREE.MathUtils.smoothstep(-inland, 0, 6));

    h = THREE.MathUtils.lerp(beachH, cliffH, cliff);
  }


  return h;
}
