// =========================================================
// PARKEN VAN DOWNTOWN PINEWOOD
// - Town Hall Square: twee groene vakken naast het stadhuis, elk met een kruispad, vier bomen, een bloemperk
//   in het midden en bankjes.
// - Lake Park (aan het meer, tegenover het plein): op de as het zebrapad, een pad naar de pier met roeiboten;
//   de kerstboom op een rond pleintje naast de as; de muziekkapel (koperen koepel, ontwerp B) aan de westkant,
//   de ijskiosk van Piney's (ontwerp A) aan de oostkant; de Lakewalk (plankier) langs de oever met lantaarns,
//   bankjes en bomen, gespiegeld rond de as.
// - Elm Green (tussen Elm Street en de valleiweg): een laan met twee rijen bomen en een wandelpad, bankjes,
//   twee bloemperken met een lantaarn als poort bij Lake Avenue, en een bronzen eland op het breedste stuk.
// - Groen in de hoeken tussen de meerweg en de blokken.
// =========================================================
import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, addOutline, OUTLINE_HEX } from '../core/scene-setup.js';
import { hardColliders, destructibles, registerDestructible, markLastPlanted } from '../physics/demolition.js';
import { tagMap } from '../core/map-tags.js';
import { markDynamic } from '../core/static.js';
import { WATER_LEVEL, lakeSamples, valleySamples } from '../world/roads.js';
import { getTerrainHeight } from '../world/terrain.js';
import { walkways } from '../world/drive-surface.js';
import { PAVE_Y, WALK, TOWN_BLOCKS, STREET_X, STREET_Z, TOWN_STREETS, N_EDGE, ELM_PARK } from '../world/town-plan.js';
import { createBenchAt, createTrashBinAt, blockLawnMat, XMAS_TREE_POS, houseWindows } from './town-kit.js';
import { buildChristmasTownCenterpiece } from './town-center.js';
import { createStreetLantern, box, cyl, creamMat, ironMat, copperMat, goldMat, stoneBaseMat, darkStoneMat, awning, CREAM } from './downtown-kit.js';
import { insetPoly, plazaTree, sidewalkTileMat } from './downtown.js';
import { createMoose } from '../wildlife/wildlife-ai.js';
import { logoSignTexture } from '../core/logos.js';
import { createDeciduousTreeFast } from '../world/props.js';

const woodMat = makeToonMat(0x9a6a40);
const deckMat = registerSeasonalMat(0xb88a5a, 0xe8eff6);
const pathMat = registerSeasonalMat(0xd8c7ae, 0xeef3f8, { side: THREE.DoubleSide });
const flowerMats = [0xf07197, 0xffd23f, 0xe85d3a, 0xfff3de, 0xb070d0].map((c) => makeToonMat(c));
const leafMat = registerSeasonalMat(0x4f8a3c, 0xe8eff4);

// Ruimte vrijmaken: bomen en losse spullen van eerder in een cirkel weghalen
function clearSpot(x, z, r) {
  for (let i = destructibles.length - 1; i >= 0; i--) {
    const d = destructibles[i];
    if (d.instRefs) continue;
    if (Math.hypot(d.x - x, d.z - z) < r) {
      if (d.mesh && d.mesh.parent) d.mesh.parent.remove(d.mesh);
      destructibles.splice(i, 1);
    }
  }
}
// Boom op het gras (omver te rijden)
function parkTree(x, z, s = 0.95) {
  const y = getTerrainHeight(x, z);
  const t = createDeciduousTreeFast(s);
  t.position.set(x, y - 0.05, z);
  t.rotation.y = (x * 7.1 + z * 3.3) % 6.28;
  scene.add(t);
  registerDestructible(t, x, y, z, 0.85, 'tree', 20, 'Park tree');
  markLastPlanted();
}
const shrubMat = registerSeasonalMat(0x4f7f3a, 0xe8eff4);
const shrubMat2 = registerSeasonalMat(0x6a8f3a, 0xe8eff4);
function createShrubAt(x, z) {
  const g = new THREE.Group();
  const y = getTerrainHeight(x, z);
  const k = (x * 13.1 + z * 7.7) % 1;
  [[0, 0.45, 0, 0.75], [0.5, 0.35, 0.2, 0.55], [-0.45, 0.32, -0.15, 0.5]].forEach(([dx, dy, dz, r], i) => {
    const m = createOutlinedMesh(new THREE.IcosahedronGeometry(r * (0.9 + Math.abs(k) * 0.3), 1), i % 2 ? shrubMat2 : shrubMat, 0.02, false);
    m.position.set(dx, dy, dz);
    g.add(m);
  });
  g.position.set(x, y, z);
  registerDestructible(g, x, y, z, 0.7, 'shrub', 4, 'Shrub');
  markLastPlanted();
  return g;
}
function bench(x, z, yaw, y = null) {
  createBenchAt(x, y ?? getTerrainHeight(x, z), z, yaw);
}
// Rond bloemperk met een stenen rand en bloemen; centerpiece: optioneel iets in het midden
function flowerBed(x, z, r, y = null) {
  const g = new THREE.Group();
  const by = y ?? getTerrainHeight(x, z);
  const rim = createOutlinedMesh(new THREE.CylinderGeometry(r, r, 0.35, 18), stoneBaseMat, 0.025, false);
  rim.position.y = 0.17;
  g.add(rim);
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.18, r - 0.18, 0.36, 18), makeToonMat(0x5a3d28));
  soil.position.y = 0.2;
  g.add(soil);
  const n = Math.round(r * 9);
  for (let k = 0; k < n; k++) {
    const a = k * 2.399;
    const rr = (r - 0.35) * Math.sqrt((k + 0.5) / n);
    const f = addOutline(new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), flowerMats[k % flowerMats.length]), 0.01);
    f.position.set(Math.cos(a) * rr, 0.47, Math.sin(a) * rr);
    g.add(f);
  }
  g.position.set(x, by, z);
  scene.add(g);
  hardColliders.push({ x, z, r: r * 0.9 });
  return g;
}
// Pad over het terrein: een doorlopende strook (breedte w) die het terrein volgt, met een lage rand
function groundPath(pts, w, mat = pathMat, lift = 0.06) {
  const P = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 0.8));
    for (let k = 0; k < n; k++) P.push([x1 + ((x2 - x1) * k) / n, z1 + ((z2 - z1) * k) / n]);
  }
  P.push(pts[pts.length - 1]);
  const pos = [];
  const idx = [];
  P.forEach(([x, z], i) => {
    const a = P[Math.max(0, i - 1)];
    const b = P[Math.min(P.length - 1, i + 1)];
    let tx = b[0] - a[0];
    let tz = b[1] - a[1];
    const l = Math.hypot(tx, tz) || 1;
    tx /= l;
    tz /= l;
    const nx = -tz * (w / 2);
    const nz = tx * (w / 2);
    const y = Math.max(getTerrainHeight(x + nx, z + nz), getTerrainHeight(x - nx, z - nz), getTerrainHeight(x, z)) + lift;
    pos.push(x + nx, y, z + nz, x - nx, y, z - nz, x + nx * 1.06, y - 0.12, z + nz * 1.06, x - nx * 1.06, y - 0.12, z - nz * 1.06);
    if (i > 0) {
      const o = (i - 1) * 4;
      const c = i * 4;
      idx.push(o, c, o + 1, o + 1, c, c + 1); // bovenkant
      idx.push(o + 2, c + 2, o, o, c + 2, c); // randen
      idx.push(o + 1, c + 1, o + 3, o + 3, c + 1, c + 3);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  scene.add(m);
}

// Rond pleintje op het terrein (ook op een helling): bovenkant net boven het hoogste punt, de rand loopt door
// tot onder het laagste punt (een klein terras met een stenen rand)
// Rond bestraat pleintje dat de grond volgt (geen verhoogde trommel op een helling); geeft de hoogte in het midden
function groundDisc(x, z, r, mat = pathMat, lift = 0.06) {
  const seg = 28;
  const rings = 4;
  const pos = [x, getTerrainHeight(x, z) + lift, z];
  for (let ri = 1; ri <= rings; ri++) {
    const rr = (r * ri) / rings;
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      const px = x + Math.cos(a) * rr;
      const pz = z + Math.sin(a) * rr;
      pos.push(px, getTerrainHeight(px, pz) + lift, pz);
    }
  }
  // rand die iets de grond in loopt
  for (let k = 0; k < seg; k++) {
    const a = (k / seg) * Math.PI * 2;
    const px = x + Math.cos(a) * r * 1.04;
    const pz = z + Math.sin(a) * r * 1.04;
    pos.push(px, getTerrainHeight(px, pz) - 0.08, pz);
  }
  const idx = [];
  for (let k = 0; k < seg; k++) idx.push(0, 1 + ((k + 1) % seg), 1 + k);
  for (let ri = 1; ri <= rings; ri++) {
    const o = 1 + (ri - 1) * seg;
    const c = 1 + ri * seg;
    for (let k = 0; k < seg; k++) {
      const k1 = (k + 1) % seg;
      idx.push(o + k, o + k1, c + k, o + k1, c + k1, c + k);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  scene.add(m);
  return getTerrainHeight(x, z) + lift;
}

function roundPlaza(x, z, r) {
  let lo = Infinity;
  let hi = -Infinity;
  for (let a = 0; a < 16; a++) for (const f of [0.5, 1]) {
    const h = getTerrainHeight(x + Math.cos(a * 0.3927) * r * f, z + Math.sin(a * 0.3927) * r * f);
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  const top = hi + 0.06;
  const hgt = top - lo + 0.3;
  const rim = createOutlinedMesh(new THREE.CylinderGeometry(r + 0.25, r + 0.35, hgt, 28), stoneBaseMat, 0.03, false, true);
  rim.position.set(x, top - hgt / 2 - 0.02, z);
  scene.add(rim);
  const disc = createOutlinedMesh(new THREE.CylinderGeometry(r, r, 0.1, 28), pathMat, 0.035, false, true);
  disc.position.set(x, top - 0.03, z);
  scene.add(disc);
  return top;
}

// ---------------------------------------------------------
// TOWN HALL SQUARE
// ---------------------------------------------------------
function buildSquare() {
  // Combinatie 3 (december 2026): het courthouse staat midden op het gazon (downtown-hall.js, geplaatst in
  // downtown.js), de voorkant naar het meer. Eén recht pad van het zebrapad bij de pier tot Main Street (aan beide
  // kanten een trap), dwarspaden naar Oak en Maple Street, vlaggen bij de trap aan de meerkant, een monument en
  // bankjes; bomen aan de randen, niet op de hoeken (camera).
  const b = TOWN_BLOCKS.find((q) => q.id === 'square');
  const L = insetPoly(b.poly, WALK);
  const x0 = Math.min(...L.map((p) => p[0]));
  const x1 = Math.max(...L.map((p) => p[0]));
  const z0 = Math.min(...L.map((p) => p[1]));
  const z1 = Math.max(...L.map((p) => p[1]));
  const y = PAVE_Y + 0.008;
  const zc = (z0 + z1) / 2;
  const hallW = 24;
  const reach = 3.5 + 1.8 + 1.2; // halve diepte + portiek + trap
  const path = (xa, xb, za, zb) => {
    const m = createOutlinedMesh(new THREE.BoxGeometry(xb - xa, 0.06, zb - za), pathMat, 0.012, false, true);
    m.position.set((xa + xb) / 2, y + 0.03, (za + zb) / 2);
    scene.add(m);
  };
  // het rechte pad: van de stoep tot de trap aan beide kanten (zo breed als de trap)
  path(-3.7, 3.7, z0 - 0.02, zc - reach + 0.05);
  path(-3.7, 3.7, zc + reach - 0.05, z1 + 0.02);
  // dwarspaden naar Oak en Maple Street
  path(x0 - 0.02, -hallW / 2 + 0.05, zc - 0.7, zc + 0.7);
  path(hallW / 2 - 0.05, x1 + 0.02, zc - 0.7, zc + 0.7);
  const lawnTree = (x, z, sc = 0.85) => {
    const tr = createDeciduousTreeFast(sc);
    tr.position.set(x, y, z);
    tr.rotation.y = (x * 3.1 + z) % 6.28;
    scene.add(tr);
    registerDestructible(tr, x, y, z, 0.8, 'tree', 20, 'Town tree');
    markLastPlanted();
  };
  [-1, 1].forEach((sd) => [z0 + 2.0, z1 - 2.0].forEach((z) => lawnTree(sd * 16, z, 0.85)));
  // bankjes: aan de meerkant naast de trap, aan Main Street en langs de dwarspaden
  bench(8.6, z0 + 1.2, Math.PI, y);
  bench(8.6, z1 - 1.2, 0, y);
  bench(-17.2, zc - 1.6, Math.PI, y);
  bench(17.2, zc + 1.6, 0, y);
  createTrashBinAt(5.0, y, z1 - 0.9);
  createTrashBinAt(-5.0, y, z0 + 0.9);
  // monument: granieten sokkel met bronzen plaquette en een obelisk
  {
    const g = new THREE.Group();
    box(g, 1.8, 0.4, 1.8, darkStoneMat, 0, 0.2, 0, 0.02);
    box(g, 1.2, 1.0, 1.2, stoneBaseMat, 0, 0.9, 0, 0.02);
    box(g, 0.7, 0.45, 0.04, makeToonMat(0x8a6a3a), 0, 0.95, -0.62, 0.008);
    const ob = createOutlinedMesh(new THREE.CylinderGeometry(0.22, 0.42, 3.2, 4), stoneBaseMat, 0.025, false);
    ob.rotation.y = Math.PI / 4;
    ob.position.y = 3.0;
    g.add(ob);
    const tip = createOutlinedMesh(new THREE.ConeGeometry(0.3, 0.45, 4), stoneBaseMat, 0.015, false);
    tip.rotation.y = Math.PI / 4;
    tip.position.y = 4.82;
    g.add(tip);
    g.position.set(-9.0, y, z0 + 1.6);
    scene.add(g);
    hardColliders.push({ x: -9.0, z: z0 + 1.6, r: 1.0 });
  }
  // vlaggenmasten naast de trap aan de meerkant
  [-1, 1].forEach((sd) => {
    const g = new THREE.Group();
    cyl(g, 0.05, 0.07, 7.5, 8, creamMat, 0, 3.75, 0, 0.012);
    const ball = createOutlinedMesh(new THREE.SphereGeometry(0.1, 8, 6), goldMat, 0.01, false);
    ball.position.y = 7.6;
    g.add(ball);
    cyl(g, 0.35, 0.45, 0.4, 8, stoneBaseMat, 0, 0.2, 0, 0.02);
    const flag = addOutline(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 0.03), makeToonMat(sd < 0 ? 0x3a6ea5 : 0x2f6b45)), 0.016);
    flag.position.set(sd * 0.78, 6.9, 0); // de vlaggen waaien naar buiten, weg van de zuilen
    g.add(flag);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 0.035), makeToonMat(0xf7ead9));
    stripe.position.set(sd * 0.78, 6.9, 0);
    g.add(stripe);
    const x = sd * 5.6;
    const z = z0 + 0.9;
    g.position.set(x, y, z);
    scene.add(g);
    hardColliders.push({ x, z, r: 0.45 });
  });
}

// ---------------------------------------------------------
// LAKE PARK
// ---------------------------------------------------------
// z van de oever (eerste plek vanaf de meerweg richting het meer waar het terrein onder water komt)
function shoreZ(x) {
  for (let z = 72; z > 20; z -= 0.25) if (getTerrainHeight(x, z) < WATER_LEVEL + 0.05) return z;
  return 40;
}
function lakeRoadZ(x) {
  let best = null;
  for (const s of lakeSamples) if (s.z > 55 && (!best || Math.abs(s.x - x) < Math.abs(best.x - x))) best = s;
  return best.z;
}
const LAKE_HW = 4.8;

// Muziekkapel (ontwerp B): rond paviljoen op een stenen voet, witte zuilen, sierlijk hekje en een koperen koepel
// met een gouden bol
function createBandstandB() {
  const g = new THREE.Group();
  const R = 3.6;
  const white = makeToonMat(0xf8f4ea);
  const base = createOutlinedMesh(new THREE.CylinderGeometry(R + 0.35, R + 0.55, 0.9, 16), stoneBaseMat, 0.045, false, true);
  base.position.y = 0.45;
  g.add(base);
  const floor = createOutlinedMesh(new THREE.CylinderGeometry(R + 0.2, R + 0.2, 0.12, 16), registerSeasonalMat(0xb89a74, 0xe8eff6), 0.02, false, true);
  floor.position.y = 0.96;
  g.add(floor);
  for (let k = 0; k < 3; k++) box(g, 2.0 - k * 0.0, 0.3, 0.45, stoneBaseMat, 0, 0.15 + k * 0.3 - 0.0, R + 1.25 - k * 0.42);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + Math.PI / 10;
    cyl(g, 0.12, 0.14, 3.0, 8, white, Math.cos(a) * R, 2.5, Math.sin(a) * R, 0.022);
    // hekje met spijlen tussen de zuilen (niet aan de trapkant, die ligt richting +z)
    const a2 = ((k + 1) / 10) * Math.PI * 2 + Math.PI / 10;
    const mid = (a + a2) / 2;
    if (Math.sin(mid) < 0.9) {
      const segL = 2 * R * Math.sin(Math.PI / 10);
      const hold = new THREE.Group();
      hold.position.set(Math.cos(mid) * R * Math.cos(Math.PI / 10), 0, Math.sin(mid) * R * Math.cos(Math.PI / 10));
      hold.rotation.y = -mid + Math.PI / 2;
      g.add(hold);
      box(hold, segL, 0.1, 0.1, white, 0, 1.95, 0, 0.012);
      box(hold, segL, 0.08, 0.08, white, 0, 1.15, 0, 0.01);
      for (let j = 1; j < 6; j++) box(hold, 0.05, 0.8, 0.05, white, -segL / 2 + (segL * j) / 6, 1.55, 0, 0.005);
    }
    // boogje onder de daklijst
    const arc = createOutlinedMesh(new THREE.TorusGeometry(R * Math.sin(Math.PI / 10) * 0.92, 0.06, 4, 10, Math.PI), white, 0.01, false);
    arc.position.set(Math.cos(mid) * R * 0.95, 4.0, Math.sin(mid) * R * 0.95);
    arc.rotation.y = -mid + Math.PI / 2;
    arc.rotation.z = Math.PI;
    g.add(arc);
  }
  const eave = createOutlinedMesh(new THREE.CylinderGeometry(R + 0.45, R + 0.45, 0.32, 20), white, 0.035, false);
  eave.position.y = 4.15;
  g.add(eave);
  const dome = createOutlinedMesh(new THREE.SphereGeometry(R + 0.6, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), copperMat, 0.05, false);
  dome.scale.set(1, 0.62, 1);
  dome.position.y = 4.3;
  g.add(dome);
  // ribben in de koepel
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.TorusGeometry(R + 0.62, 0.05, 4, 16, Math.PI / 2), makeToonMat(0x3f7a6a));
    rib.scale.set(1, 0.62, 1);
    rib.rotation.y = -a;
    rib.position.y = 4.3;
    const hold = new THREE.Group();
    hold.add(rib);
    g.add(hold);
  }
  cyl(g, 0.08, 0.12, 0.7, 8, goldMat, 0, 7.05, 0, 0.012);
  const ball = createOutlinedMesh(new THREE.SphereGeometry(0.28, 10, 8), goldMat, 0.02, false);
  ball.position.y = 7.55;
  g.add(ball);
  // lampjes langs de daklijst
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8 });
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    const b = addOutline(new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), bulbMat), 0.012);
    b.position.set(Math.cos(a) * (R + 0.5), 3.95, Math.sin(a) * (R + 0.5));
    g.add(b);
  }
  return tagMap(g, 'civic');
}

// IJskiosk van Piney's (ontwerp A): mintgroen huisje, roze-witte luifel, verkoopraam met toonbank, groot ijshoorntje
function createKioskA() {
  const g = new THREE.Group();
  const w = 4.2;
  const d = 3.0;
  const h = 2.9;
  box(g, w, h, d, makeToonMat(0x9fdcae), 0, h / 2, -d / 2);
  box(g, w + 0.3, 0.3, d + 0.3, makeToonMat(0xfff8ee), 0, h + 0.15, -d / 2);
  box(g, w + 0.1, 0.2, d + 0.1, makeToonMat(0xf07197), 0, h + 0.4, -d / 2);
  // verkoopraam en toonbank
  box(g, 2.6, 1.3, 0.06, makeToonMat(0xfff8ee), 0, 1.75, 0.03);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.05), new THREE.MeshBasicMaterial({ color: 0xffe0b8 }));
  win.position.set(0, 1.75, 0.07);
  g.add(win);
  houseWindows.push({ mesh: win, timer: 4 });
  box(g, 3.0, 0.12, 0.6, makeToonMat(0xfff8ee), 0, 1.05, 0.25);
  awning(g, 0, 2.75, 0.05, w - 0.3, 0.9, 0xf07197);
  // bord met het logo van Piney's
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.8), new THREE.MeshBasicMaterial({ map: logoSignTexture('icecream', { lines: ["PINEY'S"], worldW: 2.6, worldH: 0.8, bg: '#2a1810', fg: '#f7ead9' }), toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  box(g, 2.75, 0.95, 0.1, makeToonMat(0x2a1810), 0, h + 0.95, -0.2);
  sign.position.set(0, h + 0.95, -0.14);
  g.add(sign);
  // groot ijshoorntje op het dak
  const cone = createOutlinedMesh(new THREE.ConeGeometry(0.42, 1.2, 10), makeToonMat(0xe3b857), 0.03, false);
  cone.rotation.x = Math.PI;
  cone.position.set(0, h + 2.25, -d / 2 - 0.2);
  g.add(cone);
  const scoop = createOutlinedMesh(new THREE.SphereGeometry(0.55, 12, 10), makeToonMat(0xf7a8c8), 0.03, false);
  scoop.position.set(0, h + 2.95, -d / 2 - 0.2);
  g.add(scoop);
  const cherry = createOutlinedMesh(new THREE.SphereGeometry(0.14, 8, 6), makeToonMat(0xd62839), 0.012, false);
  cherry.position.set(0.05, h + 3.5, -d / 2 - 0.2);
  g.add(cherry);
  return tagMap(g, 'shop');
}

// Roeiboot (vast aan de pier): spitse boeg, platte spiegel, banken en een dolboord in een lichtere kleur
function rowboat(hex) {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(0, 1.75);
  s.quadraticCurveTo(0.78, 0.9, 0.7, -1.1);
  s.lineTo(0.55, -1.6);
  s.lineTo(-0.55, -1.6);
  s.lineTo(-0.7, -1.1);
  s.quadraticCurveTo(-0.78, 0.9, 0, 1.75);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false, curveSegments: 8 });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.25, 0);
  g.add(createOutlinedMesh(geo, makeToonMat(hex), 0.025, false));
  const inner = new THREE.Shape(s.getPoints(8).map((p) => new THREE.Vector2(p.x * 0.84, p.y * 0.88)));
  const ig = new THREE.ShapeGeometry(inner);
  ig.rotateX(-Math.PI / 2);
  const inside = new THREE.Mesh(ig, makeToonMat(0xc9a37a));
  inside.position.y = 0.2;
  g.add(inside);
  [-0.7, 0.4].forEach((z) => box(g, 1.15, 0.06, 0.28, woodMat, 0, 0.18, z, 0.008));
  return g;
}

function buildLakePark() {
  const zr = lakeRoadZ(0) - LAKE_HW;
  // eerdere spullen in het park weghalen (bomen, rotsen); de kerstboom en de rest staan hieronder
  for (let x = -44; x <= 44; x += 6) for (let z = 44; z <= zr; z += 6) clearSpot(x, z, 4.5);
  const zs0 = shoreZ(0);
  // --- Lakewalk: plankier vlak langs de oever ---
  const walkPts = [];
  for (let x = -44; x <= 44.01; x += 4) {
    const zs = shoreZ(x);
    walkPts.push([x, zs + 2.4]);
  }
  for (let i = 0; i < walkPts.length - 1; i++) {
    const [xa, za] = walkPts[i];
    const [xb, zb] = walkPts[i + 1];
    const L = Math.hypot(xb - xa, zb - za);
    const ym = Math.max(getTerrainHeight(xa, za), getTerrainHeight(xb, zb), getTerrainHeight((xa + xb) / 2, (za + zb) / 2)) + 0.35;
    const seg = createOutlinedMesh(new THREE.BoxGeometry(2.4, 0.16, L + 0.12), deckMat, 0.02, false, true);
    seg.position.set((xa + xb) / 2, ym, (za + zb) / 2);
    seg.rotation.y = Math.atan2(xb - xa, zb - za);
    scene.add(seg);
    walkways.push({ x1: xa, z1: za, x2: xb, z2: zb, halfWidth: 1.2, y: ym + 0.08 });
    // paaltjes en een lage leuning aan de kant van het water
    const nx = -(zb - za) / L;
    const nz = (xb - xa) / L;
    const side = nz < 0 ? 1 : -1; // naar het meer (lagere z)
    const px = (xa + xb) / 2 + nx * 1.2 * side;
    const pz = (za + zb) / 2 + nz * 1.2 * side;
    // bij de pier een opening in de leuning, zo breed als de pier (anders kom je er niet op)
    const GAP = 1.7;
    const railPart = (x0, x1) => {
      if (x1 - x0 < 0.2) return;
      const f0 = (x0 - xa) / (xb - xa);
      const f1 = (x1 - xa) / (xb - xa);
      const len = L * (f1 - f0);
      const r = createOutlinedMesh(new THREE.BoxGeometry(0.08, 0.08, len), woodMat, 0.008, false);
      r.position.set(xa + (xb - xa) * (f0 + f1) / 2 + nx * 1.2 * side, ym + 0.8, za + (zb - za) * (f0 + f1) / 2 + nz * 1.2 * side);
      r.rotation.y = seg.rotation.y;
      scene.add(r);
    };
    if (xb <= -GAP || xa >= GAP) railPart(xa, xb);
    else { railPart(xa, Math.min(xb, -GAP)); railPart(Math.max(xa, GAP), xb); }
    [xa, xb].forEach((xx, j) => {
      if (Math.abs(xx) < GAP) return;
      const zz = j ? zb : za;
      const post = createOutlinedMesh(new THREE.BoxGeometry(0.12, 1.4, 0.12), woodMat, 0.01, false);
      post.position.set(xx + nx * 1.2 * side, ym + 0.1, zz + nz * 1.2 * side);
      scene.add(post);
    });
    // paaltjes aan weerszijden van de opening
    if (xa < GAP && xb > -GAP) [-GAP, GAP].forEach((xx) => {
      if (xx < xa || xx > xb) return;
      const f = (xx - xa) / (xb - xa);
      const post = createOutlinedMesh(new THREE.BoxGeometry(0.16, 1.5, 0.16), woodMat, 0.01, false);
      post.position.set(xx + nx * 1.2 * side, ym + 0.15, za + (zb - za) * f + nz * 1.2 * side);
      scene.add(post);
    });
  }
  // lantaarns langs de Lakewalk (elke 12 m), aan de landkant
  for (let x = -42; x <= 42; x += 12) {
    if (Math.abs(x) < 4) continue;
    const z = shoreZ(x) + 4.2;
    createStreetLantern(x, z, getTerrainHeight(x, z));
  }
  // --- de as: zebrapad (downtown.js) -> pad -> pier ---
  groundPath([[0, zr - 0.2], [0, zs0 + 3.4]], 3.0);
  const pierY = WATER_LEVEL + 0.95;
  const pierEnd = zs0 - 21;
  const pierDeck = createOutlinedMesh(new THREE.BoxGeometry(2.8, 0.2, zs0 + 2.2 - pierEnd), deckMat, 0.03, false, true);
  pierDeck.position.set(0, pierY, (zs0 + 2.2 + pierEnd) / 2);
  scene.add(pierDeck);
  const head = createOutlinedMesh(new THREE.BoxGeometry(10, 0.2, 4), deckMat, 0.035, false, true);
  head.position.set(0, pierY, pierEnd - 1.6);
  scene.add(head);
  walkways.push({ x1: 0, z1: zs0 + 2.2, x2: 0, z2: pierEnd, halfWidth: 1.4, y: pierY + 0.1 });
  walkways.push({ x1: -5, z1: pierEnd - 1.6, x2: 5, z2: pierEnd - 1.6, halfWidth: 2.0, y: pierY + 0.1 });
  // palen onder de pier en bolders
  for (let z = zs0; z > pierEnd - 3.5; z -= 3) [-1.3, 1.3].forEach((x) => {
    const p = createOutlinedMesh(new THREE.CylinderGeometry(0.16, 0.16, 2.6, 6), woodMat, 0.012, false);
    p.position.set(x, pierY - 1.2, z);
    scene.add(p);
  });
  [-4.6, 4.6].forEach((x) => [pierEnd - 3.4, pierEnd + 0.2].forEach((z) => {
    const p = createOutlinedMesh(new THREE.CylinderGeometry(0.18, 0.18, 2.8, 6), woodMat, 0.012, false);
    p.position.set(x, pierY - 1.1, z);
    scene.add(p);
  }));
  // leuning langs de pier
  [-1.35, 1.35].forEach((x) => {
    const r = createOutlinedMesh(new THREE.BoxGeometry(0.08, 0.08, zs0 - pierEnd - 1), woodMat, 0.015, false);
    r.position.set(x, pierY + 0.9, (zs0 + pierEnd) / 2 + 0.6);
    scene.add(r);
    for (let z = zs0 + 1; z > pierEnd + 0.4; z -= 2.5) {
      const p = createOutlinedMesh(new THREE.BoxGeometry(0.1, 0.9, 0.1), woodMat, 0.008, false);
      p.position.set(x, pierY + 0.45, z);
      scene.add(p);
    }
  });
  // geen lantaarns op de pier (alleen langs de Lakewalk)
  // roeiboten aan weerszijden van de pier
  const boatCols = [0xd94e3a, 0x3f78a8, 0xf4c430, 0x3f7a4a];
  [[-2.6, zs0 - 8], [2.6, zs0 - 9.5], [-2.6, zs0 - 14.5], [2.6, zs0 - 16]].forEach(([x, z], i) => {
    const b = rowboat(boatCols[i]);
    b.position.set(x * 1.05, WATER_LEVEL - 0.06, z);
    b.rotation.y = i % 2 ? 0.08 : -0.06;
    scene.add(b);
  });
  // --- kerstboom op een rond pleintje naast de as ---
  {
    const { x, z } = XMAS_TREE_POS;
    clearSpot(x, z, 8);
    // ronde bestrating die de helling naar de oever volgt (geen verhoogd plateau)
    const top = groundDisc(x, z, 4.6);
    groundPath([[1.5, z], [x - 4.4, z]], 1.8);
    buildChristmasTownCenterpiece(top);
    bench(x + 4.0, z - 3.0, -2.2);
    bench(x + 4.0, z + 3.0, -0.95);
  }
  // --- muziekkapel aan de westkant ---
  {
    const x = -22;
    const z = (shoreZ(x) + 4 + lakeRoadZ(x) - LAKE_HW) / 2;
    clearSpot(x, z, 7);
    const st = createBandstandB();
    st.position.set(x, getTerrainHeight(x, z) - 0.1, z);
    st.rotation.y = Math.PI / 2; // het trapje (lokaal +z) wijst naar het middenpad (+x)
    scene.add(st);
    hardColliders.push({ x, z, r: 4.1 });
    // een recht pad van het trapje naar het middenpad, net als het pad naar de kerstboom aan de andere kant
    groundPath([[x + 4.95, z], [-1.5, z]], 1.8);
  }
  // --- ijskiosk aan de oostkant, bij de oever ---
  {
    const x = 24;
    const z = shoreZ(x) + 6.5;
    clearSpot(x, z, 6);
    const k = createKioskA();
    k.position.set(x, getTerrainHeight(x, z), z);
    k.rotation.y = Math.PI; // verkoopraam naar de Lakewalk
    scene.add(k);
    hardColliders.push({ x, z: z + 1.5, r: 2.4 });
    // twee tafeltjes met parasol
    [[-3.2, -2.6], [3.2, -2.6]].forEach(([dx, dz]) => {
      const tx = x + dx;
      const tz = z + dz;
      const g = new THREE.Group();
      cyl(g, 0.55, 0.55, 0.06, 10, makeToonMat(0xfff8ee), 0, 0.75, 0, 0.01);
      cyl(g, 0.05, 0.05, 0.75, 6, ironMat, 0, 0.38, 0, 0.006);
      cyl(g, 0.03, 0.03, 2.2, 6, ironMat, 0, 1.1, 0, 0.005);
      const top = createOutlinedMesh(new THREE.ConeGeometry(1.1, 0.45, 8), makeToonMat(dx < 0 ? 0xf07197 : 0x9fdcae), 0.015, false);
      top.position.y = 2.2;
      g.add(top);
      g.position.set(tx, getTerrainHeight(tx, tz), tz);
      scene.add(g);
      registerDestructible(g, tx, g.position.y, tz, 0.6, 'small', 8, 'Cafe table');
    });
  }
  // --- bomen (gespiegeld rond de as) en bankjes aan de Lakewalk ---
  [12, 34].forEach((x) => [-1, 1].forEach((sd) => {
    const xx = sd * x;
    if (Math.abs(xx - XMAS_TREE_POS.x) < 6 || Math.abs(xx - 24) < 5) return;
    const z = (shoreZ(xx) + lakeRoadZ(xx) - LAKE_HW) / 2 + 1;
    parkTree(xx, z, 1.05);
  }));
  [-40, -30, 40, 30, -16, 16].forEach((x) => {
    const z = shoreZ(x) + 4.9;
    if (Math.abs(x - 24) < 5) return;
    bench(x, z, Math.PI);
  });
  [-34, 34, 0].forEach((x) => createTrashBinAt(x + 1.6, getTerrainHeight(x + 1.6, shoreZ(x) + 4.6), shoreZ(x) + 4.6));
}

// ---------------------------------------------------------
// ELM GREEN
// ---------------------------------------------------------
function valleyEdgeZ(x) {
  let best = null;
  for (const s of valleySamples) if (s.z > 130 && (!best || Math.abs(s.x - x) < Math.abs(best.x - x))) best = s;
  return best.z - 4.8 - 0.8;
}
// Elm park: van het blok van de brouwerij tot de valleiweg, tussen de rivier en Lake Avenue. Eén pad van de
// brouwerij naar Lake Avenue; het elandbeeld op een rond pleintje ten zuidwesten van het pad, met een kort zijpad;
// bomen in groepjes; een bloemperk met lantaarn bij de ingang aan Lake Avenue. De oever blijft groen (geen pad).
function buildElmGreen() {
  const lake = TOWN_STREETS.find((s) => s.id === 'lake_ave');
  const elm = TOWN_STREETS.find((s) => s.id === 'elm_st');
  const zWalk = STREET_Z.elm + elm.hw + WALK; // achterrand van de stoep langs Elm Street
  // het pad slingert door het park, overal minstens ~4 m van de stoepen (Oak Street, Elm Street, Lake Avenue): van
  // de achterkant van de brouwerij (haaks) met een ruime bocht door het midden naar de stoep van Elm Street (haaks)
  const PATH_END_X = -17;
  // (het oostelijke deel blijft op z <= 155: zuidelijker loopt de grond op naar de valleiweg, dat gaf een hobbel)
  const ctrl = [[-50, ELM_PARK.zN + 0.1], [-50, 142], [-48, 147], [-44, 152], [-37, 155], [-30, 155.3], [-24, 153.6], [-19.6, 152.6], [-17.3, 151.6], [PATH_END_X, zWalk - 0.1]];
  const curve = new THREE.CatmullRomCurve3(ctrl.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal', 0.5);
  const pathPts = curve.getPoints(70).map((p) => [p.x, p.z]);
  groundPath(pathPts, 2.0);
  const nearPath = (x, z, r) => pathPts.some(([px, pz]) => Math.hypot(px - x, pz - z) < r);
  const STATUE = { x: -50, z: 155 };
  // twee bloemperken aan weerszijden van de ingang aan Elm Street
  const beds = [[PATH_END_X - 2.9, zWalk + 2.0], [PATH_END_X + 2.9, zWalk + 2.0]];
  // bankjes langs het rechte stuk van het pad aan de zuidkant (buitenkant van de bocht), evenwijdig aan het pad,
  // 1,75 m uit het midden, met het gezicht naar het pad en het park
  const benches = [0.4, 0.55].map((f) => {
    const i = Math.round(f * (pathPts.length - 1));
    const [ax, az] = pathPts[i - 2];
    const [bx, bz] = pathPts[i + 2];
    const l = Math.hypot(bx - ax, bz - az);
    let nx = -(bz - az) / l;
    let nz = (bx - ax) / l;
    if (nz < 0) { nx = -nx; nz = -nz; }
    const [px, pz] = pathPts[i];
    return [px + nx * 1.75, pz + nz * 1.75, Math.atan2(-nx, -nz)];
  });
  const free = (x, z, r) => !nearPath(x, z, r) && Math.hypot(x - STATUE.x, z - STATUE.z) > 6.5 && z < valleyEdgeZ(x) - 1.5 && !(x > -40.5 && z < zWalk + 1.5) && beds.every(([bx, bz]) => Math.hypot(x - bx, z - bz) > r + 1.3) && benches.every(([bx, bz]) => Math.hypot(x - bx, z - bz) > r + 1.2);
  // bomen in losse, onregelmatige groepjes; struiken eromheen
  [[-55, 141.5], [-53.5, 146], [-56, 150], [-44, 141.8], [-42.5, 144.5], [-28, 161.5], [-24.5, 162], [-31.5, 151.5], [-17, 159.5], [-12.5, 158.5], [-8.5, 154.5], [-34, 150.8], [-24, 151.8], [-56, 160.5], [-42, 161]].forEach(([x, z]) => {
    if (free(x, z, 2.6)) parkTree(x, z, 0.85 + ((x * 7 + z) % 3) * 0.06);
  });
  [[-52, 143.6], [-55.5, 147.8], [-45, 141], [-26.5, 160.5], [-30, 153.5], [-14, 160.5], [-10.5, 156.5], [-21.8, 152.4], [-45, 157.5], [-35.5, 160], [-6.5, 152.4]].forEach(([x, z]) => {
    if (free(x, z, 1.8)) scene.add(createShrubAt(x, z));
  });
  benches.forEach(([x, z, yaw]) => bench(x, z, yaw));
  beds.forEach(([x, z]) => flowerBed(x, z, 1.1));
  // het elandbeeld: ten zuidwesten van het pad, op een rond pleintje met een kort zijpad dat in een bochtje van het
  // pad aftakt
  {
    const x = -50;
    const z = 155;
    const top = roundPlaza(x, z, 4.6);
    // kort zijpad van het dichtstbijzijnde punt van het pad recht naar het pleintje
    let best = pathPts[0];
    pathPts.forEach((p) => { if (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(best[0] - x, best[1] - z)) best = p; });
    const dd = Math.hypot(best[0] - x, best[1] - z);
    groundPath([best, [x + ((best[0] - x) * 4.5) / dd, z + ((best[1] - z) * 4.5) / dd]], 1.5);
    const g = new THREE.Group();
    box(g, 3.6, 1.4, 2.0, darkStoneMat, 0, 0.7, 0);
    box(g, 3.9, 0.2, 2.3, stoneBaseMat, 0, 1.5, 0);
    box(g, 4.0, 0.3, 2.4, stoneBaseMat, 0, 0.15, 0);
    const m = createMoose();
    const bronze = makeToonMat(0x7a5a3a);
    const bronzeDark = makeToonMat(0x5a4028);
    m.root.traverse((o) => {
      if (!o.isMesh) return;
      const mat = o.material;
      if (mat && mat.isMeshBasicMaterial && mat.color && mat.color.getHex() === OUTLINE_HEX) return; // lijn blijft
      o.material = (o.name || '').includes('antler') ? bronzeDark : bronze;
    });
    m.root.position.y = 1.6;
    m.root.rotation.y = Math.PI / 2;
    g.add(m.root);
    g.position.set(x, top, z);
    scene.add(tagMap(g, 'civic'));
    hardColliders.push({ x: x - 1, z, r: 1.6 }, { x: x + 1, z, r: 1.6 });
    [-1, 1].forEach((sd) => bench(x + sd * 3.4, z + 3.0, Math.PI + sd * 0.5));
  }
  // de oever langs de rivier groeit natuurlijk (wild bos en struiken uit island-scenery en vegetation)
}

// ---------------------------------------------------------
// Groen in de hoeken tussen de meerweg en de blokken (west en oost)
// ---------------------------------------------------------
function buildCornerGreens() {
  [[-50, 81.5], [-41, 82.6], [44, 82.3], [-56.5, 79.2]].forEach(([x, z]) => {
    if (z - (lakeRoadZ(x) + LAKE_HW) > 2.2) parkTree(x, z, 0.85);
  });
}

buildSquare();
buildLakePark();
buildElmGreen();
buildCornerGreens();
