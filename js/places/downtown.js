// =========================================================
// DOWNTOWN PINEWOOD (Lakeside Square): de opbouw van het centrum op het stratenplan uit world/town-plan.js.
// - Blokken: verhoogde plaat van stoeprand tot stoeprand, stoep (tegels) rondom, kavel erbinnen.
// - Gebouwen per blok (downtown-shops.js, -homes.js, -business.js, -west.js, -hall.js), met botsranden.
// - Lantaarns en brandkranen volgens één regel (placeStreetFurniture): een lantaarn op elke hoek van een blok en
//   halverwege zijden langer dan 24 m (hooguit 16 m uit elkaar), brandkranen op twee hoeken.
// - Zebrapaden alleen op de as van het plein: over de meerweg (naar de pier) en over Main Street.
// - Kade langs River Street (de rivier ligt aan de westkant).
// Parken (Lake Park, Elm Green, het plein) staan in downtown-parks.js.
// =========================================================
import * as THREE from 'three';
import { walkways } from '../world/drive-surface.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat } from '../core/scene-setup.js';
import { hardColliders, registerDestructible, markLastPlanted } from '../physics/demolition.js';
import { createDeciduousTreeFast } from '../world/props.js';
import { tagMap } from '../core/map-tags.js';
import { TOWN_ELEV, PAVE_Y, WALK, TOWN_BLOCKS, STREET_X, STREET_Z, TOWN_STREETS, N_EDGE, cinemaEdgeX, signalMastSpots } from '../world/town-plan.js';
import { lakeSamples, getClosestNetworkRoad } from '../world/roads.js';
import { getTerrainHeight } from '../world/terrain.js';
import { TOWN_WALL_STRIP } from '../world/town-plan.js';
import { storeAsphaltMat, createBenchAt, createTrashBinAt, courtyardPaverMat, blockLawnMat, plazaTileMat, createFountain, terrazzoMat } from './town-kit.js';
import { buildStreetShop } from './downtown-shops.js';
import { dressBlock } from './downtown-street.js';
import { elmRow } from './downtown-homes.js';
import { buildHotelMain, buildHotelWing, buildCedarPine, buildLakesideBank } from './downtown-business.js';
import { buildMillLofts, buildKnittingMill } from './downtown-west.js';
import { buildCourthouse, HALL } from './downtown-hall.js';
import { createStreetLantern, createHydrant, box, patternMat, ironMat, stoneBaseMat } from './downtown-kit.js';

// ---------------------------------------------------------
// Bestrating
// ---------------------------------------------------------
const tileTexture = (() => {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff';
  x.fillRect(0, 0, 128, 128);
  x.fillStyle = '#cbbfb2';
  x.fillRect(0, 0, 128, 3);
  x.fillRect(0, 0, 3, 128);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / 1.25, 1 / 1.25); // tegels van 1,25 m (uv = wereldmeters)
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
export const sidewalkTileMat = registerSeasonalMat(0xe6dac8, 0xeef4fa, { map: tileTexture });
const lotMat = courtyardPaverMat;

// Platte plaat volgens een veelhoek (x, z), bovenkant op top, dikte thick
function slab(poly, top, thick, mat, line = 0.035) {
  const s = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geo = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, top - thick, 0);
  const m = createOutlinedMesh(geo, mat, line, false, true);
  scene.add(m);
  return m;
}
// Veelhoek naar binnen verschuiven (convex, tegen de klok of met de klok: richting volgt uit de oppervlakte)
export function insetPoly(poly, d) {
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[(i + 1) % poly.length];
    area += x1 * z2 - x2 * z1;
  }
  const sgn = area > 0 ? 1 : -1;
  const lines = poly.map((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const dx = q[0] - p[0];
    const dz = q[1] - p[1];
    const l = Math.hypot(dx, dz);
    const nx = (-dz / l) * sgn;
    const nz = (dx / l) * sgn;
    return { px: p[0] + nx * d, pz: p[1] + nz * d, dx, dz };
  });
  return lines.map((a, i) => {
    const b = lines[(i + lines.length - 1) % lines.length];
    // snijpunt van lijn b en lijn a
    const den = b.dx * a.dz - b.dz * a.dx;
    if (Math.abs(den) < 1e-9) return [a.px, a.pz];
    const t = ((a.px - b.px) * a.dz - (a.pz - b.pz) * a.dx) / den;
    return [b.px + b.dx * t, b.pz + b.dz * t];
  });
}

// ---------------------------------------------------------
// Gebouw neerzetten: (x, z) = midden van de voorgevel, yaw zie downtown-kit.js; botsrand langs de plattegrond
// ---------------------------------------------------------
// alle geplaatste panden (grondvlak), voor de achtergevels
const footprints = [];
function place(g, x, z, yaw, w, d) {
  g.position.set(x, PAVE_Y, z);
  g.rotation.y = yaw;
  scene.add(g);
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const cx = x - fx * (d / 2);
  const cz = z - fz * (d / 2);
  rectColliders(cx, cz, w, d, yaw);
  footprints.push({ g, cx, cz, w, d, yaw, fx, fz });
  return g;
}
const inFootprint = (f, x, z, pad = 0) => {
  const dx = x - f.cx;
  const dz = z - f.cz;
  const lx = dx * Math.cos(f.yaw) - dz * Math.sin(f.yaw); // langs de gevel
  const lz = dx * f.fx + dz * f.fz; // naar voren
  return Math.abs(lx) <= f.w / 2 + pad && Math.abs(lz) <= f.d / 2 + pad;
};
// Achtergevels: een pand waarvan de achterkant vrij ligt (geen ander pand direct erachter) krijgt ramen, een
// achterdeur en vuilnisbakken (backFacade); rug aan rug met een buurpand blijft de achterkant dicht.
function finishBacks() {
  for (const f of footprints) {
    if (!f.g.userData.addBack) continue;
    const bx = f.cx - f.fx * (f.d / 2 + 1.2);
    const bz = f.cz - f.fz * (f.d / 2 + 1.2);
    const covered = [-0.3, 0, 0.3].some((k) => {
      const ax = Math.cos(f.yaw) * f.w * k;
      const az = -Math.sin(f.yaw) * f.w * k;
      return footprints.some((o) => o !== f && inFootprint(o, bx + ax, bz + az));
    });
    if (!covered) f.g.userData.addBack();
  }
}
export function rectColliders(cx, cz, w, d, yaw) {
  const r = Math.min(w, d) / 2;
  const long = Math.max(w, d);
  const alongX = w >= d;
  const n = Math.max(1, Math.ceil((long - 2 * r) / (r * 0.9)) + 1);
  const ax = alongX ? Math.cos(yaw) : Math.sin(yaw);
  const az = alongX ? -Math.sin(yaw) : Math.cos(yaw);
  for (let k = 0; k < n; k++) {
    const t = n === 1 ? 0 : -long / 2 + r + ((long - 2 * r) * k) / (n - 1);
    hardColliders.push({ x: cx + ax * t, z: cz + az * t, r: r * 1.02 });
  }
}

// ---------------------------------------------------------
// Straatmeubilair volgens de regel (zie boven)
// ---------------------------------------------------------
const furnitureSpots = [];
const streetTaken = []; // brandkranen en prullenbakken (voor de aankleding van de straten)
function placeStreetFurniture(poly, { hydrants = true, skip = [], kind = null } = {}) {
  if (kind === 'walk') {
    // stoep langs het park: lantaarns langs de straatkant (de lange zijde die aan de straat ligt), om de 16 m
    const xs = poly.map((p) => p[0]);
    const zs = poly.map((p) => p[1]);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const alongX = x1 - x0 > z1 - z0;
    const L = alongX ? x1 - x0 : z1 - z0;
    const n = Math.max(1, Math.round(L / 16));
    for (let k = 0; k <= n; k++) {
      const x = alongX ? x0 + 0.7 + ((L - 1.4) * k) / n : x1 - 0.7;
      const z = alongX ? z0 + 0.7 : z0 + 0.7 + ((L - 1.4) * k) / n;
      if (!furnitureSpots.some(([fx, fz]) => Math.hypot(x - fx, z - fz) < 3)) { createStreetLantern(x, z); furnitureSpots.push([x, z]); }
    }
    return;
  }
  const lampRing = insetPoly(poly, 0.7);
  // overgeslagen plekken, en nooit vlak naast een lantaarn van een aangrenzend blok
  const blocked = (x, z) => skip.some(([sx, sz, r]) => Math.hypot(x - sx, z - sz) < r) || furnitureSpots.some(([fx, fz, fr]) => Math.hypot(x - fx, z - fz) < (fr ?? 3));
  const lamp = (x, z) => {
    if (blocked(x, z)) return;
    // op een hoek met een verkeerslicht draagt de mast de lamp (world/street-furniture.js)
    if (signalMastSpots().some((m) => Math.hypot(m.x - x, m.z - z) < 1.5)) { furnitureSpots.push([x, z]); return; }
    createStreetLantern(x, z);
    furnitureSpots.push([x, z]);
  };
  lampRing.forEach(([x, z]) => lamp(x, z));
  lampRing.forEach((p, i) => {
    const q = lampRing[(i + 1) % lampRing.length];
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (L <= 24) return;
    const n = Math.ceil(L / 16);
    for (let k = 1; k < n; k++) lamp(p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n);
  });
  if (hydrants) {
    // twee tegenover elkaar liggende hoeken, 3,4 m van de lantaarn langs de stoep (buiten de 3 m vrije ruimte om een
    // lantaarn; op 2,2 m werden ze altijd overgeslagen)
    [0, 2].forEach((i) => {
      const p = lampRing[i % lampRing.length];
      const q = lampRing[(i + 1) % lampRing.length];
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const x = p[0] + ((q[0] - p[0]) / L) * 3.4;
      const z = p[1] + ((q[1] - p[1]) / L) * 3.4;
      if (!blocked(x, z)) { createHydrant(x, z); streetTaken.push([x, z]); }
    });
    // een prullenbak naast de andere hoeklantaarn
    [1, 3].forEach((i) => {
      const p = lampRing[i % lampRing.length];
      const q = lampRing[(i + 1) % lampRing.length];
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const x = p[0] + ((q[0] - p[0]) / L) * 1.4;
      const z = p[1] + ((q[1] - p[1]) / L) * 1.4;
      if (!blocked(x, z)) { createTrashBinAt(x, PAVE_Y, z); streetTaken.push([x, z]); }
    });
  }
}

// ---------------------------------------------------------
// Zebrapad (Amerikaanse 'continental'-balken in de rijrichting) over een weg
// ---------------------------------------------------------
const crossMat = new THREE.MeshBasicMaterial({ color: 0xfff8eb, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
// roadAlongX: de weg loopt langs x (het pad steekt over langs z); de balken liggen in de rijrichting
function crosswalk(cx, cz, roadAlongX, roadW, y, width = 3.2) {
  const n = Math.floor(roadW / 0.9);
  for (let k = 0; k < n; k++) {
    const t = -roadW / 2 + 0.45 + (k * (roadW - 0.9)) / (n - 1);
    const m = new THREE.Mesh(roadAlongX ? new THREE.BoxGeometry(width, 0.02, 0.45) : new THREE.BoxGeometry(0.45, 0.02, width), crossMat);
    m.position.set(roadAlongX ? cx : cx + t, y, roadAlongX ? cz + t : cz);
    scene.add(m);
  }
}

// ---------------------------------------------------------
// OPBOUW
// ---------------------------------------------------------
const blockById = Object.fromEntries(TOWN_BLOCKS.map((b) => [b.id, b]));
const lotOf = (id) => blockById[id].lot ?? insetPoly(blockById[id].poly, WALK);

// ---------------------------------------------------------
// Keermuren: achter een blok waar het land hoger ligt dan de stoep (langs de valleiweg) staat een stenen muur met
// een crème deklijst op de rand van de stoep, met daarachter een grastalud tot het terrein. Het terrein onder het
// blok en in een strook erachter ligt altijd onder de stoep (townGroundIsLow in town-plan.js), zodat er nergens gras
// door de stoep komt en lantaarns niet in de grond staan. De muur volgt de hoogte van het land in stukken van 1 m.
// ---------------------------------------------------------
const wallStoneMat = makeToonMat(0x9a8b7a);
const wallCapMat = makeToonMat(0xf7ead9);
const wallBankMat = registerSeasonalMat(0x7fa64f, 0xf4f8fc);
// doos langs een rand: x langs de rand (a -> b), z naar buiten (z0..z1), onderkant yBot, bovenkant yA (bij a) tot yB
function edgeBox(geos, a, b, z0, z1, yBot, yA, yB) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const geo = new THREE.BoxGeometry(L, 1, z1 - z0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const top = pos.getY(i) > 0;
    pos.setY(i, top ? (pos.getX(i) < 0 ? yA : yB) : yBot);
    pos.setZ(i, pos.getZ(i) + (z0 + z1) * 0.5);
  }
  const dx = (b[0] - a[0]) / L;
  const dz = (b[1] - a[1]) / L;
  // rechtshandige basis: x langs de rand, y omhoog, z = x × y (naar buiten; de rand loopt zo dat dat klopt)
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(dx, 0, dz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-dz, 0, dx));
  m.setPosition((a[0] + b[0]) * 0.5, 0, (a[1] + b[1]) * 0.5);
  geo.applyMatrix4(m);
  geo.computeVertexNormals();
  geos.push(geo);
}
function townRetainingWalls() {
  const stone = [];
  const cap = [];
  const bank = [];
  const bankRuns = [];
  const roadAt = (x, z) => {
    const r = getClosestNetworkRoad(x, z);
    return r.sample && r.marginDist <= 0.3 ? r.sample : null;
  };
  for (const blk of TOWN_BLOCKS) {
    let poly = blk.poly;
    // omloop met negatieve oppervlakte (in x, z), zodat (-dz, dx) naar buiten wijst
    const area = poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]; return s + (p[0] * q[1] - q[0] * p[1]); }, 0);
    if (area > 0) poly = [...poly].reverse();
    for (let i = 0; i < poly.length; i++) {
      const A = poly[i];
      const B = poly[(i + 1) % poly.length];
      const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
      const nx = -(B[1] - A[1]) / L;
      const nz = (B[0] - A[0]) / L;
      const n = Math.max(1, Math.round(L));
      const pts = [];
      if (blk.slope) {
        // geen keermuur: een grastalud van de rand van de stoep tot waar het land de stoephoogte haalt
        const pts = [];
        for (let k = 0; k <= n; k++) {
          const t = k / n;
          const x = A[0] + (B[0] - A[0]) * t;
          const z = A[1] + (B[1] - A[1]) * t;
          let d = TOWN_WALL_STRIP + 0.5;
          for (let s = 0.5; s <= 9; s += 0.25) {
            if (roadAt(x + nx * s, z + nz * s) || getTerrainHeight(x + nx * s, z + nz * s) >= PAVE_Y) { d = s; break; }
          }
          const H = getTerrainHeight(x + nx * d, z + nz * d);
          pts.push({ p: [x, z], o: [x + nx * d, z + nz * d], H: Math.max(H, PAVE_Y - 0.3) + 0.02, need: H > PAVE_Y - 0.1 });
        }
        for (let k = 0; k < n; k++) {
          const a = pts[k];
          const b = pts[k + 1];
          if (!a.need && !b.need) continue;
          const geo = new THREE.PlaneGeometry(1, 1);
          const pos = geo.attributes.position;
          // vlakke x -> langs de rand, y -> naar binnen (normaal omhoog)
          [[a.p, PAVE_Y - 0.01], [b.p, PAVE_Y - 0.01], [a.o, a.H], [b.o, b.H]].forEach(([q, y], v) => pos.setXYZ(v, q[0], y, q[1]));
          geo.computeVertexNormals();
          bank.push(geo);
        }
        continue;
      }
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const x = A[0] + (B[0] - A[0]) * t;
        const z = A[1] + (B[1] - A[1]) * t;
        // breedte van het talud: tot een weg binnen 9 m (dan ligt het gras van de muur tot de weg op de hoogte van de
        // weg: geen losse grasvlakken op wisselende hoogte, die oogden getrapt), anders tot de strook vol is
        let w = TOWN_WALL_STRIP;
        let road = null;
        for (let d = 0.3; d <= 9.01; d += 0.25) {
          road = roadAt(x + nx * d, z + nz * d);
          if (road) { w = d - 0.25; break; }
        }
        const H = road ? road.y - 0.05 : getTerrainHeight(x + nx * (w + 0.5), z + nz * (w + 0.5));
        pts.push({ p: [x, z], w, top: Math.max(PAVE_Y + 0.25, H + 0.02), need: H > PAVE_Y + 0.1 });
      }
      for (let k = 0; k < n; k++) {
        const a = pts[k];
        const b = pts[k + 1];
        if (!a.need && !b.need) continue;
        const bot = PAVE_Y - 0.6;
        edgeBox(stone, a.p, b.p, 0.0, 0.5, bot, a.top - 0.12, b.top - 0.12);
        edgeBox(cap, a.p, b.p, -0.06, 0.6, a.top - 0.14, a.top, b.top);
        const w = Math.max(a.w, b.w);
        if (w > 0.8) {
          edgeBox(bank, a.p, b.p, 0.6, w + 0.3, bot, a.top - 0.03, b.top - 0.03);
          // berijdbaar: het gras tussen de muur en de weg (stukken met ongeveer dezelfde hoogte en breedte samen)
          // (tot net voor de weg: de weg zelf blijft de weg)
          const y = (a.top + b.top) / 2 - 0.13;
          const wr = Math.min(a.w, b.w) + 0.2;
          const run = bankRuns[bankRuns.length - 1];
          if (run && run.b === a.p && Math.abs(run.y - y) < 0.06 && Math.abs(run.w - wr) < 0.15) { run.b = b.p; run.w = Math.min(run.w, wr); }
          else bankRuns.push({ a: a.p, b: b.p, y, w: wr, nx, nz });
        }
      }
    }
  }
  if (stone.length) {
    scene.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(stone), wallStoneMat, 0.03, false, true));
    scene.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(cap), wallCapMat, 0.025, false));
  }
  bankRuns.forEach((r) => {
    const off = (0.6 + r.w) / 2;
    walkways.push({ x1: r.a[0] + r.nx * off, z1: r.a[1] + r.nz * off, x2: r.b[0] + r.nx * off, z2: r.b[1] + r.nz * off, halfWidth: (r.w - 0.6) / 2, y: r.y });
  });
  if (bank.length) {
    const m = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(bank), wallBankMat);
    m.receiveShadow = true;
    scene.add(m);
  }
}

function buildBlocks() {
  TOWN_BLOCKS.forEach((b) => {
    slab(b.poly, PAVE_Y, 0.62, sidewalkTileMat, 0.035);
    if (b.kind === 'walk') return; // alleen stoep
    slab(lotOf(b.id), PAVE_Y + 0.008, 0.1, b.kind === 'square' ? blockLawnMat : b.kind === 'plaza' ? plazaTileMat : lotMat, 0.01);
  });
}

// ---------------------------------------------------------
// facadeRows: per gevelrij de panden in volgorde (look: kleur, kop, hoogte), voor tools/audits/downtown.mjs en
// tools/tests/downtown.test.mjs (variatieregel: buren verschillen in kleur en kop).
// ---------------------------------------------------------
export const facadeRows = [];

// ---------------------------------------------------------
// Main Street (herziening december 2026, MC): een rij winkelpanden over de hele breedte van het blok, met de gevel
// naar Main Street; de hoekpanden hebben een zijgevel naar de zijstraat (afgeschuind of met de etalage om de hoek).
// Gewoon 2 lagen, één pand van 3 lagen midden in het blok, hooguit één nieuw pand per rij.
// Volgorde van west naar oost (bij een gevel naar het noorden is lokaal rechts = west).
// ---------------------------------------------------------
const MAIN_ROW = [
  { w: 7.2, brick: 0xa8432f, top: 'cornice', label: 'DRUGSTORE', blade: { text: 'DRUGS', bg: '#2f8a4e', fg: '#ffffff' }, awning: 0x2b2b2b, corner: 'chamfer', door: 'l' },
  { w: 5.6, brick: 0xa9c4d4, wall: 'siding', top: 'parapet', label: 'BAKERY', blade: { text: 'BAKERY', bg: '#7a4a2a', fg: '#fff3de' }, door: 'l' },
  { w: 6.4, brick: 0x8a5a42, top: 'arch', label: 'BARBER', blade: { text: 'BARBER', bg: '#b8243a', fg: '#ffffff' }, awning: 0x2f4f8a, door: 'r' },
  { w: 8.8, brick: 0x7a4a35, top: 'cornice', floors: 3, label: 'PINEWOOD BOOKS', blade: { text: 'BOOKS', bg: '#1d3a32', fg: '#f3e3c3' }, door: 'l' },
  { w: 6.0, kind: 'new', top: 'new', label: 'GALLERY', signBg: '#3a3330', signFg: '#e8c27a', door: 'r' },
  { w: 8.4, brick: 0xe3cfa6, wall: 'stucco', top: 'parapet', label: 'HARDWARE', blade: { text: 'TOOLS', bg: '#3a3f45', fg: '#f4b41a' }, awning: 0x2b2b2b, corner: 'wrap', door: 'r' }
];
function mainStreetRow(blockId, { alley = 0 } = {}) {
  const L = lotOf(blockId);
  const x0 = Math.min(...L.map((p) => p[0]));
  const x1 = Math.max(...L.map((p) => p[0]));
  const z0 = Math.min(...L.map((p) => p[1]));
  const z1 = Math.max(...L.map((p) => p[1]));
  const d = (z1 - z0 - alley) / 2; // alley: steeg tussen de rij aan Main Street en de rij aan Elm Street
  const total = MAIN_ROW.reduce((a, b) => a + b.w, 0);
  const k = (x1 - x0) / total; // de rij vult precies de breedte van het blok
  let x = x0;
  const looks = [];
  MAIN_ROW.forEach((p, i) => {
    const w = p.w * k;
    const first = i === 0;
    const last = i === MAIN_ROW.length - 1;
    // gevel naar het noorden (yaw PI): lokaal rechts = west, links = oost
    const corner = first ? { side: 'r', type: p.corner } : last ? { side: 'l', type: p.corner } : null;
    const g = buildStreetShop({ ...p, w, d, corner });
    place(g, x + w / 2, z0, Math.PI, w, d);
    looks.push(g.userData.look);
    x += w;
  });
  facadeRows.push({ block: blockId, looks });
}

// ---------------------------------------------------------
// Elm Street (herziening december 2026, WC2): rijtjeshuizen van 2 lagen met de voordeur aan de stoep, per huis een
// andere kop, entree en ramen (downtown-homes.js). side = welke kant van Elm Street: 'north' (het middenblok, de
// achterste helft, gevel naar het zuiden) of 'south' (gevel naar het noorden, het hele kavel diep).
// ---------------------------------------------------------
function elmStreetRow(blockId, side, { court = 0, courtAt = 0.5, alley = 0 } = {}) {
  const L = lotOf(blockId);
  const x0 = Math.min(...L.map((p) => p[0]));
  const x1 = Math.max(...L.map((p) => p[0]));
  const z0 = Math.min(...L.map((p) => p[1]));
  const z1 = Math.max(...L.map((p) => p[1]));
  const north = side === 'north';
  const d = north ? (z1 - z0 - alley) / 2 : z1 - z0;
  const items = elmRow(x1 - x0, d, { court, courtAt, start: north ? 0 : 3 });
  // gevel naar het zuiden (yaw 0): lokaal links = west; naar het noorden (yaw PI): lokaal links = oost
  let x = north ? x0 : x1;
  const looks = [];
  items.forEach((it, i) => {
    const sides = [];
    if (i === 0) sides.push('left');
    if (i === items.length - 1) sides.push('right');
    const g = it.build(sides);
    const xc = north ? x + it.w / 2 : x - it.w / 2;
    place(g, xc, north ? z1 : z0, north ? 0 : Math.PI, it.w, d);
    looks.push(g.userData.look);
    x += north ? it.w : -it.w;
  });
  facadeRows.push({ block: blockId, looks });
}

function buildBuildings() {
  // --- West (herziening december 2026, MP1: Main Street loopt door tot de rivier): Mill Lofts aan de meerweg, aan
  //     Mill Plaza drie winkelpanden zoals aan Main Street (rug aan rug met de lofts) ---
  {
    const L = lotOf('loft');
    const lx0 = Math.min(...L.map((p) => p[0]));
    const lx1 = Math.max(...L.map((p) => p[0]));
    const lz0 = Math.min(...L.map((p) => p[1]));
    const lz1 = Math.max(...L.map((p) => p[1]));
    const w = lx1 - lx0;
    const ld = 6.8;
    place(buildMillLofts({ w, d: ld, sides: ['left', 'right'] }), (lx0 + lx1) / 2, lz0, Math.PI, w, ld);
    // aan het plein (gevel naar het zuiden, lokaal links = west): de rivierkant heeft een zichtbare zijgevel, op de
    // hoek met Oak Street een afgeschuind hoekpand
    const sd = lz1 - lz0 - ld;
    const shops = [
      { w: 6.4, brick: 0xead7b0, wall: 'stucco', top: 'cornice', label: 'COFFEE', blade: { text: 'COFFEE', bg: '#3a2a20', fg: '#f3e3c3' }, awning: 0x3f5e3a, door: 'r', sides: ['left'] },
      { w: 5.4, brick: 0x7f9fb0, wall: 'siding', top: 'parapet', label: 'BAKERY', blade: { text: 'BREAD', bg: '#7a4a2a', fg: '#fff3de' }, door: 'l' },
      { w: 6.4, brick: 0x8a4a3a, top: 'arch', label: 'GENERAL STORE', blade: { text: 'STORE', bg: '#2c3e5c', fg: '#ffd36b' }, awning: 0x2b2b2b, corner: { side: 'r', type: 'square' }, door: 'l' }
    ];
    const k = w / shops.reduce((a, b) => a + b.w, 0);
    let x = lx0;
    const looks = [];
    shops.forEach((p) => {
      const sw = p.w * k;
      const g = buildStreetShop({ ...p, w: sw, d: sd });
      place(g, x + sw / 2, lz1, 0, sw, sd);
      looks.push(g.userData.look);
      x += sw;
    });
    facadeRows.push({ block: 'loft', looks });
  }
  // --- Mill Plaza (tussen de oude winkels en de Knitting Mill): een echt dorpsplein. In het midden een fontein, vier
  //     bomen in een vierkant eromheen met bankjes ertussen, een terras met parasols voor de koffiezaak en de
  //     bakker, en bloembakken aan de kant van de rivier. Aan de kant van Oak Street is het plein open.
  {
    const L = lotOf('mill_plaza');
    const lx0 = Math.min(...L.map((p) => p[0]));
    const lx1 = Math.max(...L.map((p) => p[0]));
    const lz0 = Math.min(...L.map((p) => p[1]));
    const lz1 = Math.max(...L.map((p) => p[1]));
    // symmetrisch in het raster: de fontein op de as van het plein, links en rechts twee bomen in een rij, bankjes
    // tussen de bomen met zicht op de fontein, een terras voor de koffiezaak en een bloembak aan de rivierkant
    const cx = (lx0 + lx1) / 2;
    const cz = (lz0 + lz1) / 2;
    const f = createFountain();
    f.position.set(cx, PAVE_Y, cz);
    scene.add(f);
    hardColliders.push({ x: cx, z: cz, r: 2.55 });
    [-1, 1].forEach((sd) => {
      plazaTree(cx + sd * 5.0, cz, 0.8);
      plazaTree(cx + sd * 9.6, cz, 0.8);
      createBenchAt(cx + sd * 7.3, PAVE_Y, cz + 2.4, Math.PI);
    });
    const parasols = [0x3f7a4a, 0xc8321f];
    [-1, 1].forEach((sd, i) => cafeTable(cx + sd * 7.3, lz0 + 1.5, parasols[i]));
    planter(lx0 + 0.9, cz);
    createTrashBinAt(cx + 3.0, PAVE_Y, lz1 - 0.8);
  }
  // --- The Knitting Mill (kantoren) in de rij aan de zuidkant van Mill Plaza (geen terras: een kantoorpand), langs Oak Street drie
  //     winkelpanden; op de hoek met het plein de etalage om de hoek ---
  {
    const L = lotOf('brewery');
    const lx0 = Math.min(...L.map((p) => p[0]));
    const lx1 = Math.max(...L.map((p) => p[0]));
    const lz0 = Math.min(...L.map((p) => p[1]));
    const lz1 = Math.max(...L.map((p) => p[1]));
    const sd = 7.2; // diepte van de panden aan Oak Street
    const bw = lx1 - lx0 - sd;
    const bd = lz1 - lz0;
    // het pand loopt door tot de stoep aan de rivierkant (geen lege strook); de zijgevel daar heeft puien
    place(buildKnittingMill({ w: bw, d: bd - 1.0, open: 'right' }), lx0 + bw / 2, lz0, Math.PI, bw, bd - 1.0);
    // aan Oak Street (gevel naar het oosten, yaw PI/2: lokaal rechts = noord, links = zuid)
    const oak = [
      { w: 6.2, brick: 0x8a5a42, top: 'cornice', label: 'OUTFITTERS', blade: { text: 'OUTDOOR', bg: '#3f5e3a', fg: '#f3e3c3' }, awning: 0x3f5e3a, corner: { side: 'r', type: 'wrap' }, door: 'l' },
      { w: 5.0, brick: 0xd9b25a, wall: 'siding', top: 'parapet', label: 'RECORDS', blade: { text: 'VINYL', bg: '#2a2040', fg: '#f4b41a' }, door: 'r' },
      { w: 5.6, brick: 0xa8432f, top: 'arch', label: 'BIKES', blade: { text: 'BIKES', bg: '#2f5d50', fg: '#f3e3c3' }, awning: 0x2b2b2b, corner: { side: 'l', type: 'square' }, door: 'r' }
    ];
    const k = bd / oak.reduce((a, b) => a + b.w, 0);
    let z = lz0;
    const looks = [];
    oak.forEach((p) => {
      const sw = p.w * k;
      const g = buildStreetShop({ ...p, w: sw, d: sd });
      place(g, lx1, z + sw / 2, Math.PI / 2, sw, sd);
      looks.push(g.userData.look);
      z += sw;
    });
    facadeRows.push({ block: 'brewery', looks });
  }
  // --- Het middenblok: winkels aan Main Street, rijtjeshuizen aan Elm Street ---
  // midden in het blok een steeg (3,2 m) met de achteringangen van beide rijen (backFacade)
  mainStreetRow('main_mid', { alley: 3.2 });
  elmStreetRow('main_mid', 'north', { alley: 3.2 });
  // --- De zuidkant van Elm Street: rijtjeshuizen met ELM COURT in het midden ---
  // ELM COURT (3 lagen, de bovenste teruggelegd zodat hij in de bochten de auto niet verstopt) midden in de rij
  elmStreetRow('elm_south', 'south', { court: 11, courtAt: 0.5 });

  // --- Business (herziening december 2026, BC2): oud en nieuw, hooguit 4 lagen, de hoge panden midden in een blok,
  //     de hoeken 2 lagen. Zie downtown-business.js.
  // --- Business, noord: aan Main Street het hoofdpand van het hotel (4 lagen) naast een hoekwinkel; erachter aan de
  //     meerweg de hotelvleugel (3 lagen, garage-inrit) naast een hoekpand; de rest van de punt is plein ---
  {
    const L = lotOf('business_ne');
    const lx0 = Math.min(...L.map((p) => p[0]));
    const lz0 = Math.min(...L.map((p) => p[1]));
    const lz1 = Math.max(...L.map((p) => p[1]));
    const d = (lz1 - lz0) / 2;
    const cw = 6.4;
    const hw = 10;
    // Main Street (gevel naar het zuiden, lokaal links = west)
    place(buildStreetShop({ w: cw, d, brick: 0x5f7a5a, wall: 'siding', top: 'cornice', label: 'NORTHWOODS', logo: 'northwoods', blade: { text: 'NORTHWOODS', logo: 'northwoods' }, awning: 0x3f5e3a, corner: { side: 'l', type: 'wrap' }, door: 'r' }), lx0 + cw / 2, lz1, 0, cw, d);
    place(buildHotelMain({ w: hw, d, sides: ['right'], signSide: 'r' }), lx0 + cw + hw / 2, lz1, 0, hw, d);
    // meerweg (gevel naar het noorden, lokaal rechts = west)
    place(buildStreetShop({ w: cw, d, brick: 0xe2d0ae, wall: 'stucco', top: 'parapet', label: 'LAKESIDE GRILL', blade: { text: 'GRILL', bg: '#8a2b1f', fg: '#ffe6b0' }, corner: { side: 'r', type: 'square' }, door: 'l' }), lx0 + cw / 2, lz0, Math.PI, cw, d);
    const ww = 5.0;
    place(buildHotelWing({ w: ww, d, sides: ['left'] }), lx0 + cw + ww / 2, lz0, Math.PI, ww, d);
    garageApron(lx0 + cw + ww / 2, lz0, N_EDGE);
    businessPlaza(L, lx0 + cw + hw);
  }
  // --- Business, midden: aan Main Street twee hoekwinkels, aan Elm Street rijtjeshuizen ---
  {
    const L = lotOf('business_mid');
    const lx0 = Math.min(...L.map((p) => p[0]));
    const lx1 = Math.max(...L.map((p) => p[0]));
    const lz0 = Math.min(...L.map((p) => p[1]));
    const lz1 = Math.max(...L.map((p) => p[1]));
    const d = (lz1 - lz0) / 2;
    const wa = (lx1 - lx0) / 2;
    // gevel naar het noorden: lokaal rechts = west (Maple Street), links = oost (Cedar Street)
    place(buildStreetShop({ w: wa, d, brick: 0x9a4a32, top: 'arch', label: 'JEWELER', blade: { text: 'GOLD', bg: '#2a2a2a', fg: '#e8c27a' }, corner: { side: 'r', type: 'square' }, door: 'l' }), lx0 + wa / 2, lz0, Math.PI, wa, d);
    place(buildStreetShop({ w: wa, d, brick: 0xf0e8d8, wall: 'siding', top: 'cornice', label: 'FLOWERS', blade: { text: 'FLOWERS', bg: '#6a9a4a', fg: '#ffffff' }, awning: 0x6a9a4a, corner: { side: 'l', type: 'wrap' }, door: 'r' }), lx1 - wa / 2, lz0, Math.PI, wa, d);
  }
  elmStreetRow('business_mid', 'north');
  // --- Business, zuidoost (naast de bioscoop), aan Cedar Street van noord naar zuid: de bank (2 hoge lagen, met
  //     Starlight Cafe aan het uitgaansplein), CEDAR & PINE (3 lagen, midden) en een hoekwinkel (2 lagen); het blok
  //     houdt ruimte vrij tot de valleiweg (gevel naar Cedar Street, yaw -PI/2: lokaal links = noord, rechts = zuid)
  {
    const L = lotOf('business_se');
    const lx0 = Math.min(...L.map((p) => p[0]));
    const specs = [
      { z0: 117, w: 8.6, d: 9, mk: (w, d) => buildLakesideBank({ w, d, sides: ['left'], cafe: { side: 'left', name: 'STARLIGHT CAFE' } }) },
      { z0: 125.6, w: 7.4, d: 10, mk: (w, d) => buildCedarPine({ w, d }) },
      { z0: 133, w: 7, d: 8, mk: (w, d) => buildStreetShop({ w, d, brick: 0xa8432f, top: 'parapet', label: 'DELI', blade: { text: 'DELI', bg: '#2f5d50', fg: '#f3e3c3' }, awning: 0x2b2b2b, corner: { side: 'r', type: 'chamfer' }, door: 'l' }) }
    ];
    specs.forEach((s) => place(s.mk(s.w, s.d), lx0, s.z0 + s.w / 2, -Math.PI / 2, s.w, s.d));
    nightPlazaFloor(L, lx0, specs[0]); // de hoek boven de bank hoort bij het plein van de bioscoop
    cinemaGreen(lx0, specs[0]);
  }
  // --- Het stadhuis (courthouse) midden op het gazon van Town Hall Square, de voorkant naar het meer; aan Main Street
  //     een gelijke tweede gevel. Het plein eromheen staat in downtown-parks.js (buildSquare). ---
  {
    const L = lotOf('square');
    const lz0 = Math.min(...L.map((p) => p[1]));
    const lz1 = Math.max(...L.map((p) => p[1]));
    const zc = (lz0 + lz1) / 2;
    const front = zc - HALL.d / 2;
    place(buildCourthouse(), 0, front, Math.PI, HALL.w, HALL.d);
    // portieken en trappen aan beide kanten
    [[front, -1], [front + HALL.d, 1]].forEach(([zf, s]) => [-3.3, -1.1, 1.1, 3.3].forEach((x) => {
      hardColliders.push({ x, z: zf + s * 0.9, r: 1.05 });
      hardColliders.push({ x, z: zf + s * (HALL.portico + 0.6), r: 0.75 });
    }));
  }
}

// Rond cafétafeltje met twee stoeltjes en een parasol
function cafeTable(x, z, hex) {
  const g = new THREE.Group();
  const iron = ironMat;
  box(g, 0.08, 0.72, 0.08, iron, 0, 0.36, 0, 0.006);
  const top = createOutlinedMesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 12), makeToonMat(0xf7ead9), 0.01, false);
  top.position.y = 0.74;
  g.add(top);
  // bistrostoeltjes: zitting, rugleuning en vier poten tot op de grond (zonder poten leken ze te zweven)
  const chairMat = makeToonMat(0x2f4a3a);
  [-1, 1].forEach((s) => {
    box(g, 0.4, 0.05, 0.4, chairMat, s * 0.72, 0.45, 0, 0.006);
    box(g, 0.05, 0.45, 0.4, chairMat, s * 0.9, 0.68, 0, 0.005);
    [-0.16, 0.16].forEach((lx) => [-0.16, 0.16].forEach((lz) => box(g, 0.035, 0.45, 0.035, iron, s * 0.72 + lx, 0.225, lz, 0.003)));
  });
  box(g, 0.04, 2.1, 0.04, iron, 0, 1.05, 0, 0.004);
  const umb = createOutlinedMesh(new THREE.ConeGeometry(1.2, 0.45, 8), makeToonMat(hex), 0.015, false);
  umb.position.y = 2.2;
  g.add(umb);
  g.position.set(x, PAVE_Y, z);
  scene.add(g);
  registerDestructible(g, x, PAVE_Y, z, 0.7, 'small', 8, 'Cafe table');
}
// Houten bloembak met bloemen
const planterFlowers = [0xf07197, 0xffd23f, 0xe85d3a, 0xfff3de].map((c) => makeToonMat(c));
function planter(x, z) {
  const g = new THREE.Group();
  box(g, 1.0, 0.55, 2.2, makeToonMat(0x8a5a32), 0, 0.27, 0, 0.012);
  const leaf = createOutlinedMesh(new THREE.BoxGeometry(0.85, 0.25, 2.05), makeToonMat(0x5f8f3e), 0.01, false);
  leaf.position.y = 0.62;
  g.add(leaf);
  for (let k = 0; k < 6; k++) {
    const fl = createOutlinedMesh(new THREE.IcosahedronGeometry(0.15, 0), planterFlowers[k % 4], 0.008, false);
    fl.position.set((k % 2 ? 0.2 : -0.2), 0.8, -0.85 + k * 0.34);
    g.add(fl);
  }
  g.position.set(x, PAVE_Y, z);
  scene.add(g);
  registerDestructible(g, x, PAVE_Y, z, 0.9, 'small', 8, 'Flower pot');
}

// Inrit van de ondergrondse hotelgarage: asfalt van de deur over de stoep (vlak, de stoep loopt erlangs door) en
// dan over de berm naar de meerweg, met een trechter naar de weg (4,4 m bij de deur, 6,8 m bij de weg: publieke
// bestemming). Het asfalt volgt de berm en ligt nergens onder het gras.
function garageApron(x, zFacade, zEdge) {
  const s = lakeSamples.reduce((m, q) => (Math.hypot(q.x - x, q.z - zEdge) < Math.hypot(m.x - x, m.z - zEdge) ? q : m));
  const dx = x - s.x;
  const dz = zEdge - s.z;
  const dl = Math.hypot(dx, dz);
  const hw = 4.8;
  const ex = s.x + (dx / dl) * (hw - 0.3);
  const ez = s.z + (dz / dl) * (hw - 0.3);
  const roadY = s.y + 0.03;
  // stoep: vlak asfalt op stoephoogte
  const walkD = zFacade - zEdge;
  const pave = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.04, walkD), storeAsphaltMat);
  pave.position.set(x, PAVE_Y - 0.012, zFacade - walkD / 2);
  scene.add(tagMap(pave, 'paved'));
  // berm: strook van rijen van de stoeprand tot de weg, met een rand naar beneden (geen kier boven het gras)
  const rows = 8;
  const pos = [];
  const idx = [];
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    const cx = x + (ex - x) * t;
    const cz = zEdge + (ez - zEdge) * t;
    const half = 2.2 + (3.4 - 2.2) * t * t;
    const lin = PAVE_Y + (roadY - PAVE_Y) * t;
    for (const side of [-1, 1]) {
      const px = cx + side * half;
      const y = Math.max(lin, getTerrainHeight(px, cz) + 0.05, r === rows ? roadY : -Infinity);
      pos.push(px, y, cz, px, y - 0.6, cz); // bovenrand en rok
    }
  }
  for (let r = 0; r < rows; r++) {
    const a = r * 4;
    const b = (r + 1) * 4;
    // bovenvlak (links 0, rechts 2), rokken langs de zijkanten (links 0-1, rechts 2-3)
    idx.push(a, a + 2, b, a + 2, b + 2, b);
    idx.push(a, b, a + 1, a + 1, b, b + 1);
    idx.push(a + 2, a + 3, b + 2, a + 3, b + 3, b + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, storeAsphaltMat);
  scene.add(tagMap(m, 'paved'));
  furnitureSpots.push([x, zEdge + 0.7, 4.0]); // geen lantaarn, boom of brandkraan op de inrit
  furnitureSpots.push([x - 2.6, zEdge + 0.7]);
  furnitureSpots.push([x + 2.6, zEdge + 0.7]);
}
// Pleintje op de schuine kant van Business (noord), naast het hotel (gekozen T1, ronde 6): terrazzo zoals het plantsoen
// aan de overkant, met bomen in grasvakken op hetzelfde raster van 4 m en een bankje; de stoep langs de straten
// blijft 3 m stoeptegels
function businessPlaza(L, xFrom) {
  const zs = L.map((p) => p[1]);
  const z0 = Math.min(...zs);
  const z1 = Math.max(...zs);
  const Y = PAVE_Y + 0.012;
  const zTop = z1; // de stoep langs Main Street blijft stoeptegels
  const poly = [[xFrom, z0], [cinemaEdgeX(z0), z0], [cinemaEdgeX(zTop), zTop], [xFrom, zTop]].filter((p, k) => k !== 1 || p[0] > xFrom + 0.5);
  if (cinemaEdgeX(z0) <= xFrom + 0.5) poly.splice(0, 1, [xFrom, zAtEdge(xFrom)]);
  const s = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geo = new THREE.ShapeGeometry(s);
  geo.rotateX(-Math.PI / 2);
  const m = tagMap(new THREE.Mesh(geo, terrazzoMat), 'paved');
  m.position.y = Y;
  m.receiveShadow = true;
  scene.add(m);
  // bomen in het raster van het plantsoen (x = 67,2 - 4k), alleen waar het grasvak ruim in het pleintje past
  const beds = [];
  for (const z of [z1 - 2.8, z1 - 7.2]) {
    for (let x = GRID_X0; x > xFrom; x -= GRID) {
      if (x - BED / 2 >= xFrom + 0.8 && x + BED / 2 <= cinemaEdgeX(z + BED / 2) - 0.8) beds.push([x, z]);
    }
  }
  beds.forEach(([x, z]) => treeBed(x, z, Y));
  if (beds.length >= 2) {
    const [a, b] = beds;
    createBenchAt((a[0] + b[0]) / 2, Y, (a[1] + b[1]) / 2, Math.PI);
  }
}
function zAtEdge(x) {
  const za = 100;
  const zb = 120;
  return za + ((x - cinemaEdgeX(za)) / (cinemaEdgeX(zb) - cinemaEdgeX(za))) * (zb - za);
}
// raster van de bomenpleinen (T1): grasvakken van 2,4 m, 4 m uit elkaar, in lijn met Main Street
const GRID = 4.0;
const GRID_X0 = 67.2;
const BED = 2.4;
function treeBed(x, z, y) {
  const h = BED / 2;
  lawnPatch([[x - h, z - h], [x + h, z - h], [x + h, z + h], [x - h, z + h]], y + 0.02);
  const tr = createDeciduousTreeFast(1.0);
  tr.position.set(x, y, z);
  scene.add(tr);
  registerDestructible(tr, x, y, z, 0.8, 'tree', 20, 'Town tree');
  markLastPlanted();
  furnitureSpots.push([x, z, 2.0]);
}
// Vloer van het uitgaansplein (Business, zuidoost): de hoek boven de bank, de strook naast de bank en de stoep langs
// de schuine rand (geen straat) liggen in dezelfde terrazzo als het plein van de bioscoop, zodat het één vloer is.
// Alleen de stoep langs de straat (Cedar Street en het eind van Main Street, x < x0) blijft stoeptegels.
// De inrichting (masten, lichtslingers, tafeltjes) staat in cinema.js.
function nightPlazaFloor(L, x0, bank) {
  const mainHw = TOWN_STREETS.find((s) => s.id === 'main_st').hw;
  const zTop = STREET_Z.main - mainHw - WALK; // de stoep van het blok erboven aan deze kant hoort er ook bij
  const xEast = Math.max(...L.map((p) => p[0])); // binnenrand van de stoep langs de oostkant
  // z waar de schuine rand op xEast uitkomt (cinemaEdgeX is lineair)
  const za = 100;
  const zb = 120;
  const zEdge = za + ((xEast - cinemaEdgeX(za)) / (cinemaEdgeX(zb) - cinemaEdgeX(za))) * (zb - za);
  const xBank = x0 + bank.d;
  const zBank0 = bank.z0;
  const zBank1 = bank.z0 + bank.w;
  const poly = [[x0, zTop], [cinemaEdgeX(zTop), zTop], [xEast, zEdge], [xEast, zBank1], [xBank, zBank1], [xBank, zBank0], [x0, zBank0]];
  const s = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geo = new THREE.ShapeGeometry(s);
  geo.rotateX(-Math.PI / 2);
  const m = tagMap(new THREE.Mesh(geo, terrazzoMat), 'paved');
  m.position.y = PAVE_Y + 0.012;
  m.receiveShadow = true;
  scene.add(m);
}
// BOMENPLEIN (gekozen T1, ronde 6): op de hoek tussen de bioscoop, het hotel en Starlight Cafe een terrazzo plein met
// bomen in grasvakken op een raster van 4 m in lijn met Main Street (het raster loopt door op het pleintje bij het
// hotel), bankjes tussen de bomen, een strook gras onder de filmposters en het terras van Starlight Cafe voor de bank.
// De stoep langs Cedar Street blijft 3 m stoeptegels. Alles omver te rijden (geen kiosk meer: afgewezen).
function lawnPatch(poly, y) {
  const s = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geo = new THREE.ShapeGeometry(s);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, blockLawnMat);
  m.position.y = y;
  m.receiveShadow = true;
  scene.add(tagMap(m, 'park'));
  // lage stenen rand (0,06 m) rondom: een lijn tussen gras en terrazzo
  for (let i = 0; i < poly.length; i++) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[(i + 1) % poly.length];
    const L = Math.hypot(x2 - x1, z2 - z1);
    // tot onder de vloer (aan de kant van de bioscoop ligt de terrazzo een paar cm lager)
    const e = createOutlinedMesh(new THREE.BoxGeometry(L + 0.12, 0.2, 0.12), stoneBaseMat, 0.008, false);
    e.position.set((x1 + x2) / 2, y - 0.05, (z1 + z2) / 2);
    e.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    scene.add(e);
  }
}
function cinemaGreen(x0, bank) {
  const Y = PAVE_Y + 0.012;
  const zTerr = bank.z0 - 3.6; // terras van Starlight Cafe voor de bank
  const lotEdge = (z) => cinemaEdgeX(z) + 5.26; // rand van het bioscoopkavel (4 m loodrecht voorbij de blokrand)
  // bioscoopkavel lokaal <-> wereld
  const CIN = { x: 81.7, z: 93.4, yaw: -2.433 };
  const cs = Math.cos(CIN.yaw);
  const sn = Math.sin(CIN.yaw);
  const cinW = (lx, lz) => [CIN.x + lx * cs + lz * sn, CIN.z - lx * sn + lz * cs];
  // twee rijen bomen aan weerskanten van de as van Main Street; geen vak op het voorplein van de bioscoop
  const rows = [STREET_Z.main - 3.0, STREET_Z.main + 2.2];
  const beds = [];
  rows.forEach((z) => {
    for (let x = GRID_X0; x < lotEdge(z); x += GRID) {
      const corners = [[x - BED / 2, z - BED / 2], [x + BED / 2, z - BED / 2], [x - BED / 2, z + BED / 2], [x + BED / 2, z + BED / 2]];
      if (corners.every(([cx, cz]) => cx <= lotEdge(cz) + 0.2)) beds.push([x, z]); // (het voorplein ligt binnen het kavel)
    }
  });
  beds.forEach(([x, z]) => treeBed(x, z, Y));
  // bankjes tussen de bomen op de as, met de rug naar elkaar (één naar elke rij)
  const row0 = beds.filter((b) => b[1] === rows[0]);
  for (let k = 0; k + 1 < row0.length; k++) {
    const bx = (row0[k][0] + row0[k + 1][0]) / 2;
    createBenchAt(bx, Y, STREET_Z.main - 0.4, 0);
  }
  // een lantaarn (het gewone model) aan het eind van de as bij de bioscoop
  const lastX = Math.max(...beds.map((b) => b[0]));
  createStreetLantern(Math.min(lastX + GRID * 0.75, lotEdge(STREET_Z.main) - 2.0), STREET_Z.main - 0.4, Y);
  // strook gras onder de filmposters op de zijgevel (lokaal lx 9 tot 10,8)
  lawnPatch([cinW(9.05, -4.5), cinW(10.8, -4.5), cinW(10.8, -14.5), cinW(9.05, -14.5)], Y + 0.02);
  // terras van Starlight Cafe voor de bank: bistrotafels met groene parasols (omver te rijden)
  const tx0 = x0 + 1.6;
  const tx1 = Math.min(x0 + bank.d - 1.0, lotEdge(zTerr + 1.8) + 3.3);
  const nT = Math.max(2, Math.floor((tx1 - tx0) / 2.6));
  for (let i = 0; i < nT; i++) cafeTable(tx0 + ((tx1 - tx0) * (i + 0.5)) / nT, zTerr + 1.8, 0x2f5e3f);
}
// Boom in een boomrooster (bestaande parkboom), omver te rijden
export function plazaTree(x, z, s = 0.8, y = PAVE_Y) {
  const t = createDeciduousTreeFast(s);
  t.position.set(x, y, z);
  scene.add(t);
  const grate = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.04, 1.3), makeToonMat(0x3b3532));
  grate.position.set(x, y + 0.02, z);
  scene.add(grate);
  registerDestructible(t, x, y, z, 0.8, 'tree', 20, 'Town tree');
  markLastPlanted(); // aangeplant: de opruimstap (clearing.js) laat hem staan
}

buildBlocks();
townRetainingWalls();
buildBuildings();
finishBacks();
// lantaarns, brandkranen en prullenbakken langs alle blokken
const MAIN_HW = TOWN_STREETS.find((s) => s.id === 'main_st').hw;
TOWN_BLOCKS.forEach((b) => placeStreetFurniture(b.poly, { kind: b.kind, hydrants: b.kind !== 'plaza', skip: b.id === 'main_mid' ? [[0, STREET_Z.main + MAIN_HW + 0.7, 2.2]] : b.id === 'square' ? [[0, N_EDGE + 0.7, 2.2], [0, STREET_Z.main - MAIN_HW - 0.7, 2.2]] : [] }));
// aankleding van de straten: bomen in roosters, bankjes, fietsenrekken, krantenbakken, brievenbus, plantenbakken
TOWN_BLOCKS.filter((b) => ['shops', 'business', 'homes', 'mixed'].includes(b.kind)).forEach((b, i) => {
  const skip = b.id === 'main_mid' ? [[0, STREET_Z.main + MAIN_HW + 0.7, 3.0]] : [];
  dressBlock(b.poly, insetPoly(b.poly, 0.7), [...furnitureSpots, ...streetTaken, ...skip], { seed: i });
});
// zebrapaden op de as van het plein
{
  const lakeY = lakeSamples.filter((s) => s.z > 60).reduce((m, s) => (Math.abs(s.x) < Math.abs(m.x) ? s : m));
  crosswalk(0, lakeY.z, true, 2 * 4.8 - 0.4, lakeY.y + 0.095);
  crosswalk(0, STREET_Z.main, true, 2 * MAIN_HW - 0.2, TOWN_ELEV + 0.095);
}
export { furnitureSpots };
