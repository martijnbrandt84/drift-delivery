// =========================================================
// DOWNTOWN PINEWOOD (Lakeside Square): de opbouw van het centrum op het stratenplan uit world/town-plan.js.
// - Blokken: verhoogde plaat van stoeprand tot stoeprand, stoep (tegels) rondom, kavel erbinnen.
// - Gebouwen per blok (zie downtown-buildings.js), met botsranden.
// - Lantaarns en brandkranen volgens één regel (placeStreetFurniture): een lantaarn op elke hoek van een blok en
//   halverwege zijden langer dan 24 m (hooguit 16 m uit elkaar), brandkranen op twee hoeken.
// - Zebrapaden alleen op de as van het plein: over de meerweg (naar de pier) en over Main Street.
// - Kade langs River Street (de rivier ligt aan de westkant).
// Parken (Lake Park, Elm Green, het plein) staan in downtown-parks.js.
// =========================================================
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat } from '../core/scene-setup.js';
import { hardColliders, registerDestructible, markLastPlanted } from '../physics/demolition.js';
import { createDeciduousTreeFast } from '../world/props.js';
import { tagMap } from '../core/map-tags.js';
import { TOWN_ELEV, PAVE_Y, WALK, TOWN_BLOCKS, STREET_X, STREET_Z, TOWN_STREETS, N_EDGE, cinemaEdgeX } from '../world/town-plan.js';
import { lakeSamples, getClosestNetworkRoad } from '../world/roads.js';
import { getTerrainHeight } from '../world/terrain.js';
import { TOWN_WALL_STRIP } from '../world/town-plan.js';
import { createBenchAt, createTrashBinAt, courtyardPaverMat, blockLawnMat, plazaTileMat, createFountain, terrazzoMat } from './town-kit.js';
import { SHOP_TYPES } from './town-center.js';
import { createStreetLantern, createHydrant, box, patternMat, ironMat, stoneBaseMat } from './downtown-kit.js';
import {
  buildShop, buildOldHouse, buildBrewery, buildTownHall, buildHotel, buildOfficeChicago, buildOfficeTurret,
  buildOfficeNewBrick, buildOfficeGlassTop, buildBrownstone, buildApartmentB, buildLoft
} from './downtown-buildings.js';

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
  const blocked = (x, z) => skip.some(([sx, sz, r]) => Math.hypot(x - sx, z - sz) < r) || furnitureSpots.some(([fx, fz]) => Math.hypot(x - fx, z - fz) < 3);
  const lamp = (x, z) => {
    if (blocked(x, z)) return;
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
    // twee tegenover elkaar liggende hoeken, 2,2 m van de lantaarn langs de stoep
    [0, 2].forEach((i) => {
      const p = lampRing[i % lampRing.length];
      const q = lampRing[(i + 1) % lampRing.length];
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const x = p[0] + ((q[0] - p[0]) / L) * 2.2;
      const z = p[1] + ((q[1] - p[1]) / L) * 2.2;
      if (!blocked(x, z)) createHydrant(x, z);
    });
    // een prullenbak naast de andere hoeklantaarn
    [1, 3].forEach((i) => {
      const p = lampRing[i % lampRing.length];
      const q = lampRing[(i + 1) % lampRing.length];
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const x = p[0] + ((q[0] - p[0]) / L) * 1.4;
      const z = p[1] + ((q[1] - p[1]) / L) * 1.4;
      if (!blocked(x, z)) createTrashBinAt(x, PAVE_Y, z);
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
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const x = A[0] + (B[0] - A[0]) * t;
        const z = A[1] + (B[1] - A[1]) * t;
        // breedte van het talud: tot de strook vol is of tot een weg (dan loopt de muur op tot de weg)
        let w = TOWN_WALL_STRIP;
        let road = null;
        for (let d = 0.3; d <= TOWN_WALL_STRIP + 0.01; d += 0.25) {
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
        const w = Math.min(a.w, b.w);
        if (w > 0.8) edgeBox(bank, a.p, b.p, 0.6, w + 0.3, bot, a.top - 0.03, b.top - 0.03);
      }
    }
  }
  if (stone.length) {
    scene.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(stone), wallStoneMat, 0.03, false, true));
    scene.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(cap), wallCapMat, 0.025, false));
  }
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
// Panden langs alle straatkanten van een rechthoekige kavel (fillLot). Regels:
// - aan de zijstraten (west en oost) een kolom panden met de gevel naar die straat, over de hele diepte;
// - aan de lange kanten (noord en zuid) een rij panden ertussen, rug aan rug in het midden van de kavel;
// - panden 4,5 tot 8,5 m breed (gemiddeld 5,6 m); hoekpanden krijgen ramen in de zijgevel;
// - uniformiteit per blok: in een rij gelijke breedtes (5-7 m) en dezelfde hoogte (Main Street 3 lagen, de
//   zijstraten 2, stadshuizen 3), dezelfde rooilijn;
// - variatieregel: twee buren in een rij verschillen in kleur en in kop. Met een vaste reeks, zodat de audit en de
//   test elke keer hetzelfde zien.
// facadeRows: per rij de panden in volgorde (voor tools/audits/downtown.mjs en tools/tests/downtown.test.mjs)
// ---------------------------------------------------------
export const facadeRows = [];
function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function splitWidths(len, rnd, minW = 4.5, maxW = 8.5, avg = 5.6) {
  const n = Math.max(1, Math.round(len / avg));
  const raw = Array.from({ length: n }, () => 0.9 + rnd() * 0.2);
  const sum = raw.reduce((a, b) => a + b, 0);
  let ws = raw.map((r) => (r / sum) * len);
  // binnen de grenzen houden (het overschot gelijk verdelen over de panden die nog ruimte hebben)
  for (let it = 0; it < 6; it++) {
    let over = 0;
    ws = ws.map((w) => { const c = Math.min(maxW, Math.max(minW, w)); over += w - c; return c; });
    if (Math.abs(over) < 1e-6) break;
    const room = ws.filter((w) => (over > 0 ? w < maxW : w > minW)).length || 1;
    ws = ws.map((w) => ((over > 0 ? w < maxW : w > minW) ? w + over / room : w));
  }
  return ws;
}
const SHOP_PALETTE = [0xc9643b, 0xe3b857, 0x3f7a4a, 0x6f93c4, 0xd9b38c, 0x9ab06a, 0xb84a39, 0xe8c9a0, 0x5b83a1, 0xf2e6d0, 0x8a5a42, 0xd66853];
const AWNINGS = [0xc8321f, 0x3f7a4a, 0x2f6fa8, 0xf4c430, 0xf07197, 0x2f4a3a];
const TOPS = ['cornice', 'parapet', 'pediment', 'gable'];
const MATS = ['paint', 'brick', 'siding'];
const SHOP_NAMES = [
  { type: 'bakery' }, { type: 'pharmacy' }, { label: 'DINER' }, { type: 'books' }, { type: 'cafe' }, { type: 'grocery' },
  { type: 'toys' }, { type: 'post' }, { type: 'music' }, { type: 'pizza' }, { type: 'florist' }, { type: 'barber' },
  { type: 'hardware' }, { type: 'icecream' }, { label: 'GALLERY' }, { label: 'OUTFITTERS' }, { type: 'laundry' }, { label: 'DELI' }
];
const HOME_STONES = [0x8a5a42, 0xa8432f, 0x7a4a3a, 0xb86a4b, 0x9a6a50, 0x6b4a3a, 0xc08060];
const OLD_BRICKS = [0xa8432f, 0xb86a4b, 0x8a4a3a, 0xb5643f, 0x9a4430, 0x7a3e2c, 0xc07050];
const OLD_TOPS = ['step', 'flat', 'gable'];
const OLD_NAMES = ['ANTIQUES', 'TAILOR', 'CANDY', 'TOBACCO', 'SADDLERY', 'GENERAL STORE', 'PRINTER', 'WATCHES', 'FABRICS', 'SODA', 'BOOTS', 'COPPER'];
let shopNameIdx = 0;
let oldNameIdx = 0;

// rowKinds: per kant ('west', 'east', 'north', 'south') een andere soort, bijvoorbeeld { south: 'home' }
function fillLot(blockId, kind, rowKinds = {}) {
  const L = lotOf(blockId);
  const x0 = Math.min(...L.map((p) => p[0]));
  const x1 = Math.max(...L.map((p) => p[0]));
  const z0 = Math.min(...L.map((p) => p[1]));
  const z1 = Math.max(...L.map((p) => p[1]));
  const rnd = seeded(blockId.length * 7919 + (kind === 'old' ? 17 : 3));
  const depth = z1 - z0;
  const rowD = depth / 2;
  const sideD = Math.min(7.5, (x1 - x0) / 3.2);
  const rows = [];
  // zijkolommen (west: gevel naar -x, oost: gevel naar +x); de breedte van een pand loopt hier langs z
  [['west', x0, -Math.PI / 2], ['east', x1, Math.PI / 2]].forEach(([side, xf, yaw]) => {
    const ws = splitWidths(depth, rnd, 4.5, 8);
    let z = z0;
    rows.push(Object.assign(ws.map((w, i) => {
      const zc = z + w / 2;
      z += w;
      // hoekpanden: de zijgevel naar Main Street (z0) of Elm Street (z1) is zichtbaar
      const sides = [];
      const first = i === 0;
      const last = i === ws.length - 1;
      // west (yaw -PI/2): lokaal links = noord; oost (yaw PI/2): lokaal rechts = noord
      if (side === 'west') { if (first) sides.push('left'); if (last) sides.push('right'); } else { if (first) sides.push('right'); if (last) sides.push('left'); }
      return { x: xf, z: zc, yaw, w, d: sideD, sides };
    }), { side }));
  });
  // lange rijen tussen de kolommen (noord: gevel naar -z, zuid: gevel naar +z)
  const xa = x0 + sideD;
  const xb = x1 - sideD;
  [['north', z0, Math.PI], ['south', z1, 0]].forEach(([side, zf, yaw]) => {
    const ws = splitWidths(xb - xa, rnd, 4.5, 8.5);
    let x = side === 'north' ? xb : xa;
    rows.push(Object.assign(ws.map((w) => {
      const xc = side === 'north' ? x - w / 2 : x + w / 2;
      x += side === 'north' ? -w : w;
      return { x: xc, z: zf, yaw, w, d: rowD, sides: [] };
    }), { side }));
  });
  rows.forEach((row) => {
    let prev = null;
    const looks = [];
    const rk = rowKinds[row.side] ?? kind;
    row.forEach((p) => {
      let g = null;
      for (let tries = 0; tries < 16 && !g; tries++) {
        if (rk === 'home') {
          const stone = HOME_STONES[Math.floor(rnd() * HOME_STONES.length)];
          const floors = 3;
          const top = prev && prev.top === 'cornice' ? 'mansard' : 'cornice';
          if (prev && prev.wall === stone) continue;
          g = buildBrownstone({ w: p.w, d: p.d, floors, stone, top, sides: p.sides });
        } else if (rk === 'old') {
          const brick = OLD_BRICKS[Math.floor(rnd() * OLD_BRICKS.length)];
          const top = OLD_TOPS[Math.floor(rnd() * OLD_TOPS.length)];
          const h = [7.2, 8.0, 8.8, 9.6][Math.floor(rnd() * 4)];
          if (prev && (Math.abs(prev.h - h) < 0.8 || prev.wall === brick || prev.top === top)) continue;
          g = buildOldHouse({ w: p.w, d: p.d, h, brick, top, shop: OLD_NAMES[oldNameIdx++ % OLD_NAMES.length], sides: p.sides });
        } else {
          const floors = row.side === 'north' ? 3 : 2; // gelijke hoogte per rij: Main Street 3 lagen, zijstraten 2
          const wall = SHOP_PALETTE[Math.floor(rnd() * SHOP_PALETTE.length)];
          const top = TOPS[Math.floor(rnd() * TOPS.length)];
          const mat = MATS[Math.floor(rnd() * MATS.length)];
          const h0 = 4.1 + (floors - 1) * 3.2;
          if (prev && (prev.wall === wall || prev.top === top)) continue;
          const awningStyle = rnd() < 0.7 ? 'striped' : rnd() < 0.5 ? 'plain' : 'none';
          const nm = SHOP_NAMES[shopNameIdx++ % SHOP_NAMES.length];
          const cfg = nm.type ? SHOP_TYPES[nm.type] : null;
          g = buildShop({
            w: p.w, d: p.d, floors, wall, awn: cfg ? cfg.awn : AWNINGS[Math.floor(rnd() * AWNINGS.length)], label: nm.label ?? cfg.label,
            type: nm.type ?? null, signBg: cfg ? cfg.bg : '#2a1810', signFg: cfg ? cfg.fg : '#f7ead9', sides: p.sides, top, material: mat, awningStyle
          });
          g.userData.look.h = +h0.toFixed(1); // de gevelhoogte telt voor de variatieregel
        }
      }
      if (!g) g = rk === 'old' ? buildOldHouse({ w: p.w, d: p.d, sides: p.sides }) : buildShop({ w: p.w, d: p.d, wall: 0xd9b38c, awn: 0xc8321f, label: 'SHOP', sides: p.sides });
      place(g, p.x, p.z, p.yaw, p.w, p.d);
      looks.push(g.userData.look);
      prev = g.userData.look;
    });
    facadeRows.push({ block: blockId, looks, uniform: true });
  });
}

function buildBuildings() {
  // --- West: het oude loftgebouw aan de meerweg en drie oude winkelpanden aan Mill Plaza ---
  {
    const L = lotOf('loft');
    const lx0 = Math.min(...L.map((p) => p[0]));
    const lx1 = Math.max(...L.map((p) => p[0]));
    const lz0 = Math.min(...L.map((p) => p[1]));
    const lz1 = Math.max(...L.map((p) => p[1]));
    const w = lx1 - lx0;
    place(buildLoft({ w, d: 7, floors: 4, sides: ['left', 'right'] }), (lx0 + lx1) / 2, lz0, Math.PI, w, 7);
    const shops = [
      { w: w / 3, h: 8.4, brick: 0xb86a4b, top: 'gable', shop: 'COFFEE', side: 'left' },
      { w: w / 3, h: 7.2, brick: 0xa8432f, top: 'flat', shop: 'BAKERY' },
      { w: w / 3, h: 9.4, brick: 0x8a4a3a, top: 'step', shop: 'GENERAL STORE', side: 'right' }
    ];
    let x = lx0;
    const looks = [];
    shops.forEach((s) => {
      const g = buildOldHouse({ w: s.w, d: lz1 - lz0 - 7, h: s.h, brick: s.brick, top: s.top, shop: s.shop, sides: s.side ? [s.side] : [] });
      place(g, x + s.w / 2, lz1, 0, s.w, lz1 - lz0 - 7); // rug aan rug met de loft, zonder kier
      looks.push(g.userData.look);
      x += s.w;
    });
    facadeRows.push({ block: 'loft', looks });
  }
  // --- Mill Plaza (tussen de oude winkels en de brouwerij): een echt dorpsplein. In het midden een fontein, vier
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
  // --- De brouwerij in de oude fabriek, met de gevel naar Mill Plaza; ten zuiden ervan een oud pand aan Oak Street ---
  {
    const L = lotOf('brewery');
    const lx0 = Math.min(...L.map((p) => p[0]));
    const lx1 = Math.max(...L.map((p) => p[0]));
    const lz0 = Math.min(...L.map((p) => p[1]));
    const lz1 = Math.max(...L.map((p) => p[1]));
    const d = 9.5;
    place(buildBrewery({ w: lx1 - lx0, d }), (lx0 + lx1) / 2, lz0, Math.PI, lx1 - lx0, d);
    // achter de brouwerij een moderner kantoor (nieuwbouw in baksteen), gevel naar Oak Street: oud en nieuw naast elkaar
    const ow = lz1 - (lz0 + d); // sluit aan op de brouwerij
    place(buildOfficeNewBrick({ w: ow, d: 11, floors: 3, brick: 0xb5643f, label: 'RIVER WORKS', sides: ['left', 'right'] }), lx1, lz1 - ow / 2, Math.PI / 2, ow, 11);
  }
  // --- Het middenblok: winkels aan Main Street, aan Elm Street stadshuizen en appartementen (fillLot) ---
  fillLot('main_mid', 'shop', { south: 'home' });
  // --- De zuidkant van Elm Street: stadshuizen, winkels en appartementen tot aan de stoep ---
  {
    const L = lotOf('elm_south');
    const lx0 = Math.min(...L.map((p) => p[0]));
    const lz0 = Math.min(...L.map((p) => p[1]));
    const lz1 = Math.max(...L.map((p) => p[1]));
    const d = lz1 - lz0;
    const specs = [
      () => buildBrownstone({ w: 6.2, d, floors: 3, stone: 0x8a5a42, top: 'cornice', sides: ['right'] }),
      () => buildBrownstone({ w: 5.6, d, floors: 4, stone: 0xa8432f, top: 'mansard' }),
      () => buildShop({ w: 6.6, d, floors: 2, wall: 0x6f93c4, awn: 0xf4c430, label: 'HARDWARE', type: 'hardware', signBg: '#3a3f45', signFg: '#f4b41a', top: 'parapet', material: 'siding' }),
      () => buildApartmentB({ w: 11.6, d, floors: 4, brick: 0xc08060, label: 'ELM COURT' }),
      () => buildBrownstone({ w: 5.2, d, floors: 3, stone: 0x6b4a3a, top: 'mansard' }),
      () => buildShop({ w: 5.2, d, floors: 3, wall: 0x9ab06a, awn: 0xc8321f, label: 'DELI', top: 'cornice', material: 'paint', sides: ['left'] })
    ];
    const ws = [6.2, 5.6, 6.6, 11.6, 5.2, 5.2];
    let x = lx0;
    const looks = [];
    specs.forEach((mk, i) => {
      const g = mk();
      place(g, x + ws[i] / 2, lz0, Math.PI, ws[i], d);
      looks.push(g.userData.look);
      x += ws[i];
    });
    facadeRows.push({ block: 'elm_south', looks });
  }
  // --- Business: één familie in Chicago-stijl (rode baksteen, lichte voet, crème kroonlijst) met variatie in
  //     breedte, hoogte, steentint, gevel (erkers of vlak), dak (kroonlijst, watertoren, borstwering) en begane
  //     grond (winkels of entree). Eén blikvanger: het kantoor met de ronde hoektoren op de hoek Maple/Main.
  //     De hoogte loopt op van Main Street naar de bioscoop.
  // --- Business, noord: hotel aan de meerweg; aan Main Street het hoektorenkantoor en een smal pand ---
  {
    const L = lotOf('business_ne');
    const lx0 = Math.min(...L.map((p) => p[0]));
    const lz0 = Math.min(...L.map((p) => p[1]));
    const lz1 = Math.max(...L.map((p) => p[1]));
    const hw = 12;
    const hd = lz1 - lz0 - 7.0; // rug aan rug met de panden aan Main Street, zonder kier
    place(buildHotel({ w: hw, d: hd }), lx0 + hw / 2, lz0, Math.PI, hw, hd);
    // aan Main Street: op de hoek met Maple Street de glazen opbouw, aan het eind van Main Street (waar de straat
    // naar Cedar Street afbuigt) het kantoor met de hoektoren: je ziet de toren door heel Main Street
    const cw = 8.7;
    place(buildOfficeGlassTop({ w: cw, d: 7, floors: 3, brick: 0xa85238, label: 'TRAILHEAD STUDIO', sides: ['left'] }), lx0 + cw / 2, lz1, 0, cw, 7);
    const tw = 9;
    const td = 7.0;
    place(buildOfficeTurret({ w: tw, d: td, tower: 'right', sides: ['right'] }), lx0 + cw + tw / 2, lz1, 0, tw, td);
    businessPlaza(L, lx0 + Math.max(hw, cw + tw) + 1.0);
  }
  // --- Business, midden: twee panden aan Main Street, een lager pand aan Elm Street ---
  {
    const L = lotOf('business_mid');
    const lx0 = Math.min(...L.map((p) => p[0]));
    const lx1 = Math.max(...L.map((p) => p[0]));
    const lz0 = Math.min(...L.map((p) => p[1]));
    const lz1 = Math.max(...L.map((p) => p[1]));
    const d = (lz1 - lz0) / 2;
    const wa = Math.round((lx1 - lx0) * 0.54 * 10) / 10;
    const wb = lx1 - lx0 - wa;
    // aan Main Street (noordkant, gevel naar -z): nieuwbouw in baksteen en een oud pand met glazen opbouw
    place(buildOfficeNewBrick({ w: wa, d, floors: 4, brick: 0xb5643f, label: 'CEDAR & PINE', sides: ['right'] }), lx0 + wa / 2, lz0, Math.PI, wa, d);
    place(buildOfficeGlassTop({ w: wb, d, floors: 3, brick: 0x9a4a32, sides: ['left'] }), lx1 - wb / 2, lz0, Math.PI, wb, d);
    // aan Elm Street (zuidkant): appartementen met brandtrap op de hoek
    place(buildApartmentB({ w: lx1 - lx0, d, floors: 4, brick: 0xb86a4b, label: 'MAPLE COURT', sides: ['left', 'right'] }), (lx0 + lx1) / 2, lz1, 0, lx1 - lx0, d);
  }
  // --- Business, zuidoost (naast de bioscoop): drie smalle panden aan Cedar Street, oplopend naar het noorden ---
  {
    const L = lotOf('business_se');
    const lx0 = Math.min(...L.map((p) => p[0]));
    const lz1 = Math.max(...L.map((p) => p[1]));
    // van noord naar zuid: de hoge nieuwbouw (de bank, met op de begane grond aan het uitgaansplein een café), een oud
    // pand met glazen opbouw en lagere nieuwbouw; het blok houdt ruimte vrij tot de valleiweg (geen vierde pand)
    // (gevel naar Cedar Street, yaw -PI/2: lokaal links = noord, rechts = zuid)
    const specs = [
      { z0: 117, w: 8, d: 10, mk: (w, d) => buildOfficeNewBrick({ w, d, floors: 6, brick: 0xa8502f, label: 'LAKESIDE BANK', sides: ['left'], cafe: { side: 'left', name: 'STARLIGHT CAFE' } }) },
      { z0: 125, w: 8, d: 10, mk: (w, d) => buildOfficeGlassTop({ w, d, floors: 4, brick: 0x8a4a3a }) },
      { z0: 133, w: 7, d: 9, mk: (w, d) => buildOfficeNewBrick({ w, d, floors: 4, brick: 0xc0704a, label: 'NORTHWOODS', sides: ['right'] }) }
    ];
    specs.forEach((s) => place(s.mk(s.w, s.d), lx0, s.z0 + s.w / 2, -Math.PI / 2, s.w, s.d));
    nightPlazaFloor(L, lx0, specs[0]); // de hoek boven de bank hoort bij het uitgaansplein van de bioscoop
  }
  // --- Het stadhuis aan de zuidkant van het plein ---
  {
    const L = lotOf('square');
    const lz1 = Math.max(...L.map((p) => p[1]));
    // het stadhuis staat tegen de achterrand (Main Street); het plein ligt ervoor en ernaast
    const d = 7.5;
    const hall = buildTownHall({ w: 17, d });
    place(hall, 0, lz1 - d, Math.PI, 17, d);
    hardColliders.push({ x: 0, z: lz1 - d - 2.0, r: 3.0 });
  }
}

// Terras van de brouwerij: picknicktafels, parasols en lichtslingers tussen palen
function breweryTerrace(x0, x1, z0, z1) {
  const wood = makeToonMat(0x8a5a32);
  const umb = [makeToonMat(0x3f7a4a), makeToonMat(0xc8321f), makeToonMat(0x3f7a4a)];
  const g = new THREE.Group();
  const n = 3;
  for (let k = 0; k < n; k++) {
    const x = x0 + ((x1 - x0) * (k + 0.5)) / n;
    const z = (z0 + z1) / 2 - 0.2;
    box(g, 2.2, 0.08, 0.8, wood, x, 0.75, z, 0.01);
    [-1, 1].forEach((s) => box(g, 2.2, 0.06, 0.3, wood, x, 0.45, z + s * 0.62, 0.008));
    [-0.9, 0.9].forEach((dx) => box(g, 0.08, 0.75, 1.5, wood, x + dx, 0.38, z, 0.008));
    box(g, 0.06, 2.3, 0.06, makeToonMat(0xf7ead9), x, 1.15, z, 0.006);
    const top = createOutlinedMesh(new THREE.ConeGeometry(1.4, 0.55, 8), umb[k % umb.length], 0.02, false);
    top.position.set(x, 2.45, z);
    g.add(top);
  }
  // palen met lichtslingers langs de voorkant
  const poleZ = z0 + 0.6;
  const px = [x0 + 0.5, (x0 + x1) / 2, x1 - 0.5];
  px.forEach((x) => box(g, 0.1, 3.2, 0.1, makeToonMat(0x5a3a24), x, 1.6, poleZ, 0.01));
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe08a });
  for (let s = 0; s < px.length - 1; s++) {
    for (let k = 1; k < 9; k++) {
      const t = k / 9;
      const x = px[s] + (px[s + 1] - px[s]) * t;
      const sag = Math.sin(t * Math.PI) * 0.5;
      const b = createOutlinedMesh(new THREE.SphereGeometry(0.07, 6, 5), bulbMat, 0.008, false);
      b.position.set(x, 3.05 - sag, poleZ);
      g.add(b);
    }
  }
  g.position.y = PAVE_Y;
  scene.add(tagMap(g, 'leisure'));
}

// Rond cafétafeltje met twee stoeltjes en een parasol
function cafeTable(x, z, hex) {
  const g = new THREE.Group();
  const iron = ironMat;
  box(g, 0.08, 0.72, 0.08, iron, 0, 0.36, 0, 0.006);
  const top = createOutlinedMesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 12), makeToonMat(0xf7ead9), 0.01, false);
  top.position.y = 0.74;
  g.add(top);
  [-1, 1].forEach((s) => {
    box(g, 0.4, 0.05, 0.4, makeToonMat(0x2f4a3a), s * 0.72, 0.45, 0, 0.006);
    box(g, 0.05, 0.45, 0.4, makeToonMat(0x2f4a3a), s * 0.92, 0.68, 0, 0.005);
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
  hardColliders.push({ x, z, r: 0.7 });
}

// Pleintje op de schuine kant van Business (noord): bomen, bankjes en het voetpad langs de bioscoop
function businessPlaza(L, xFrom) {
  const zs = L.map((p) => p[1]);
  const z0 = Math.min(...zs);
  const z1 = Math.max(...zs);
  const pts = [[xFrom + 2, z0 + 3.5], [xFrom + 6.5, z0 + 8.5], [cinemaEdgeX(z1 - 3) - 4.5, z1 - 3.2]];
  pts.forEach(([x, z]) => plazaTree(x, z));
  createBenchAt(xFrom + 4.6, PAVE_Y, z0 + 6.2, -0.9);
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
// zebrapaden op de as van het plein
{
  const lakeY = lakeSamples.filter((s) => s.z > 60).reduce((m, s) => (Math.abs(s.x) < Math.abs(m.x) ? s : m));
  crosswalk(0, lakeY.z, true, 2 * 4.8 - 0.4, lakeY.y + 0.095);
  crosswalk(0, STREET_Z.main, true, 2 * MAIN_HW - 0.2, TOWN_ELEV + 0.095);
}
export { furnitureSpots };
