import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, outlineFor, addFrameOutline } from '../core/scene-setup.js';
import { hardColliders, registerDestructible } from '../physics/demolition.js';
import { houseWindows, warmWindowMat, stoneMat, trimWhiteMat, streetLampGlow, addRoofStringLights, chimneySmokes } from './town-kit.js';
import { tagMap } from '../core/map-tags.js';
import { declareScale, windowCenterY } from '../core/scale.js';

// =========================================================
// WOONHUIZEN VAN PINEWOOD (kwaliteitsronde woonhuizen, gekozen A en C per type, pitch ronde 4b):
//   blokhut A  "knusse blokhut": anderhalve laag blokhout, puntgevel naar voren, veranda met boomstampalen
//   blokhut C  "blokhut met houtschuur": lang en laag, open houtschuur opzij, afdakje boven de deur
//   huis A     "verandahuis": twee lagen, puntgevel met erker naar voren, veranda naar de deur
//   huis C     "huis met torentje": twee lagen, puntgevel naar voren, rond torentje op de hoek, portiek
//   boerderij A "wit boerderijhuis": puntgevel van twee lagen en een lage vleugel, veranda over de hele voorkant
//   boerderij C "rood boerderijhuis": twee lagen, portiek, lage zomerkeuken met eigen schoorsteen
// Stijl van het eiland: rechte daken met een crème lijst, hout en steen, inktlijn; geen nieuwe vormtaal.
// Maten op woonhuismaat (core/scale.js, functie 'home'): verdieping 3,0 m, deur 2,2 x 1,05 m, ramen 1,35 m.
// Lokaal: voorgevel naar +z (de weg), oorsprong midden onder het huis, y = 0 op het erf.
// Elk huis is uniek door een vast getal per kavel (seed): kleuren, spiegeling (deur en schoorsteen links of
// rechts, zonder negatieve schaal), luiken, bloembakken en twee dingen op het erf (geen waslijn of schommel).
// =========================================================

const HOME = { door: 2.2, doorW: 1.05, win: 1.35, base: 0.5, floor: 3.0 };
const winY = (f, base = HOME.base) => base + windowCenterY('home', 2, f);

// vaste willekeur per huis
function seeded(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- materialen ----
const logMat = makeToonMat(0x8f5531);
const logLightMat = makeToonMat(0xb07a48);
const logDarkMat = makeToonMat(0x6a3d22);
const logEndMat = makeToonMat(0xc9935a);
const deckMat = makeToonMat(0x8a5a32);
const porchFloorMat = makeToonMat(0xb98a5a);
const brickMat = makeToonMat(0xa8432f);
const brickDarkMat = makeToonMat(0x7e3122);
const capMat = makeToonMat(0x5a5f66);
const knobMat = makeToonMat(0xd9a640);
const flowerMats = [makeToonMat(0xe07ab8), makeToonMat(0xffd23f), makeToonMat(0xd94e3a)];
const leafMat = makeToonMat(0x5f8f3e);
const cabinFrameMat = makeToonMat(0xe8d4b0);
const roofMats = {
  moss: registerSeasonalMat(0x4f6b3a, 0xf2f7fc),
  pine: registerSeasonalMat(0x2f6b45, 0xf2f7fc),
  red: registerSeasonalMat(0x8a3a24, 0xf2f7fc),
  grey: registerSeasonalMat(0x4a4a4a, 0xf2f7fc),
  slate: registerSeasonalMat(0x5a6068, 0xf2f7fc),
  brown: registerSeasonalMat(0x54463f, 0xf2f7fc)
};
const matCache = new Map();
const mat = (hex) => {
  if (!matCache.has(hex)) matCache.set(hex, makeToonMat(hex));
  return matCache.get(hex);
};
const darker = (hex, f = 0.8) => {
  const c = new THREE.Color(hex).multiplyScalar(f);
  return c.getHex();
};

// ---- bouwstenen ----
function box(p, w, h, d, m, x, y, z, line = true) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = line ? createOutlinedMesh(geo, m, outlineFor(Math.cbrt(w * h * d)), false) : new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  p.add(mesh);
  return mesh;
}
const bx = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
function merged(p, geos, m, line = 0) {
  const geo = BufferGeometryUtils.mergeGeometries(geos);
  const mesh = line ? createOutlinedMesh(geo, m, line, false) : new THREE.Mesh(geo, m);
  p.add(mesh);
  return mesh;
}

// Dak als dikke "omgekeerde V" (doorsnede in het x/y-vlak, nok op y = rise boven de muurkop, overstek over),
// uitgerekt over len langs z. ridgeX: de nok loopt langs x (zijgevels), anders langs z (puntgevel naar voren).
function chevronGeo(hw, rise, over, th, len) {
  const s = rise / hw;
  const tk = th / Math.cos(Math.atan(s));
  const ex = hw + over;
  const ey = -over * s;
  const sh = new THREE.Shape();
  sh.moveTo(-ex, ey);
  sh.lineTo(0, rise);
  sh.lineTo(ex, ey);
  sh.lineTo(ex, ey + tk);
  sh.lineTo(0, rise + tk);
  sh.lineTo(-ex, ey + tk);
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false });
  geo.translate(0, 0, -len / 2);
  return geo;
}
// Zadeldak met crème lijst op beide kopgevels. (x, y, z): midden van de muurkop.
function gableRoof(p, { x = 0, y, z = 0, hw, rise, len, over = 0.5, overEnd = 0.45, th = 0.26, m, ridgeX = false, trim = trimWhiteMat }) {
  const L = len + 2 * overEnd;
  const roof = createOutlinedMesh(chevronGeo(hw, rise, over, th, L), m, outlineFor(Math.cbrt(hw * rise * L)), false);
  roof.position.set(x, y, z);
  if (ridgeX) roof.rotation.y = Math.PI / 2;
  p.add(roof);
  // lijst (windveer) langs de schuine kanten van beide kopgevels
  [-1, 1].forEach((sd) => {
    const geo = chevronGeo(hw, rise, over + 0.04, th + 0.08, 0.14);
    geo.translate(0, -0.05, sd * (L / 2 - 0.05));
    if (ridgeX) geo.rotateY(Math.PI / 2);
    const f = createOutlinedMesh(geo, trim, 0.014, false);
    f.position.set(x, y, z);
    p.add(f);
  });
  return roof;
}
// Driehoek van de kopgevel(s) als prisma door de hele diepte
function gablePrism(p, { x = 0, y, z = 0, hw, rise, len, m, ridgeX = false }) {
  const sh = new THREE.Shape();
  sh.moveTo(-hw, 0);
  sh.lineTo(hw, 0);
  sh.lineTo(0, rise);
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false });
  geo.translate(0, 0, -len / 2);
  if (ridgeX) geo.rotateY(Math.PI / 2);
  const mesh = createOutlinedMesh(geo, m, outlineFor(Math.cbrt(hw * rise * len)), false);
  mesh.position.set(x, y, z);
  p.add(mesh);
  return mesh;
}
// Horizontale naden (planken of blokken) op de vier gevels van een blok, plus in de driehoek van de kopgevels
function seams(p, { x = 0, z = 0, w, d, y0, y1, step, m, faces = 'all', gable = null }) {
  const geos = [];
  for (let y = y0 + step; y < y1 - 0.05; y += step) {
    if (faces === 'all' || faces.includes('f')) geos.push(bx(w + 0.02, 0.05, 0.03, x, y, z + d / 2 + 0.005));
    if (faces === 'all' || faces.includes('b')) geos.push(bx(w + 0.02, 0.05, 0.03, x, y, z - d / 2 - 0.005));
    if (faces === 'all' || faces.includes('l')) geos.push(bx(0.03, 0.05, d + 0.02, x - w / 2 - 0.005, y, z));
    if (faces === 'all' || faces.includes('r')) geos.push(bx(0.03, 0.05, d + 0.02, x + w / 2 + 0.005, y, z));
  }
  if (gable) {
    // gable: { hw, rise, ridgeX } boven y1
    for (let y = step; y < gable.rise - 0.25; y += step) {
      const half = gable.hw * (1 - y / gable.rise) - 0.05;
      if (gable.ridgeX) {
        geos.push(bx(0.03, 0.05, half * 2, x - w / 2 - 0.005, y1 + y, z), bx(0.03, 0.05, half * 2, x + w / 2 + 0.005, y1 + y, z));
      } else {
        geos.push(bx(half * 2, 0.05, 0.03, x, y1 + y, z + d / 2 + 0.005), bx(half * 2, 0.05, 0.03, x, y1 + y, z - d / 2 - 0.005));
      }
    }
  }
  if (geos.length) merged(p, geos, m);
}
// Blokhouten hoeken: ronde balkkoppen die om en om uitsteken (één samengevoegd mesh)
function logCorners(p, { x = 0, z = 0, w, d, y0, y1 }) {
  const geos = [];
  let row = 0;
  for (let y = y0 + 0.15; y < y1; y += 0.3, row++) {
    [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => {
      const c = new THREE.CylinderGeometry(0.15, 0.15, 0.55, 8);
      if (row % 2) c.rotateZ(Math.PI / 2).translate(x + sx * (w / 2 + 0.05), y, z + sz * (d / 2 - 0.12));
      else c.rotateX(Math.PI / 2).translate(x + sx * (w / 2 - 0.12), y, z + sz * (d / 2 + 0.05));
      geos.push(c);
    }));
  }
  merged(p, geos, logLightMat, 0.012);
}
// Stenen voet met een paar losse stenen; loopt onder de grond door voor een helling
function stoneBase(p, { x = 0, z = 0, w, d, h }) {
  box(p, w, h + 0.6, d, stoneMat, x, (h - 0.6) / 2, z);
  const geos = [];
  const r = seeded(Math.round(w * 13 + d * 7));
  for (let k = 0; k < Math.round(w * 0.9); k++) {
    const sw = 0.3 + r() * 0.35;
    geos.push(bx(sw, 0.16 + r() * 0.1, 0.04, x - w / 2 + sw / 2 + r() * (w - sw), 0.1 + r() * (h - 0.3), z + d / 2 + 0.02));
  }
  if (geos.length) merged(p, geos, mat(0x6f665d));
}

// Raam met kozijn, roede en vensterbank; luiken en bloembak naar keuze. face: 0 voor, 1 rechts, 2 achter, 3 links.
function windowAt(p, x, y, z, w, h, { frame = trimWhiteMat, shutter = null, flowers = false, face = 0, bars = true } = {}) {
  const g = new THREE.Group();
  box(g, w + 0.26, h + 0.26, 0.1, frame, 0, 0, 0.02);
  const glass = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(w, h), warmWindowMat));
  glass.position.z = 0.076;
  g.add(glass);
  houseWindows.push({ mesh: glass, timer: Math.random() * 10 });
  if (bars) {
    box(g, 0.07, h, 0.04, frame, 0, 0, 0.095, false);
    box(g, w, 0.07, 0.04, frame, 0, h * 0.1, 0.095, false);
  }
  box(g, w + 0.44, 0.1, 0.22, frame, 0, -h / 2 - 0.17, 0.1);
  if (shutter) {
    [-1, 1].forEach((sd) => {
      box(g, 0.42, h + 0.08, 0.07, shutter, sd * (w / 2 + 0.38), 0, 0.03);
      box(g, 0.3, 0.05, 0.02, mat(darker(shutter.color.getHex(), 0.72)), sd * (w / 2 + 0.38), h * 0.18, 0.075, false);
      box(g, 0.3, 0.05, 0.02, mat(darker(shutter.color.getHex(), 0.72)), sd * (w / 2 + 0.38), -h * 0.18, 0.075, false);
    });
  }
  if (flowers) flowerBox(g, w, -h / 2 - 0.42, 0.2);
  g.position.set(x, y, z);
  g.rotation.y = [0, Math.PI / 2, Math.PI, -Math.PI / 2][face];
  p.add(g);
  return g;
}
function flowerBox(p, w, y, z) {
  box(p, w + 0.2, 0.26, 0.3, logDarkMat, 0, y, z);
  const n = Math.max(3, Math.round(w / 0.24));
  const leaf = [];
  const blooms = [[], [], []];
  for (let k = 0; k < n; k++) {
    const fx = -w / 2 + (k + 0.5) * (w / n);
    leaf.push(new THREE.SphereGeometry(0.13, 6, 4).translate(fx, y + 0.17, z));
    blooms[k % 3].push(new THREE.SphereGeometry(0.075, 6, 4).translate(fx + 0.04, y + 0.27, z + 0.06));
  }
  merged(p, leaf, leafMat, 0.01);
  blooms.forEach((b, i) => b.length && merged(p, b, flowerMats[i], 0.008));
}
// Voordeur met kozijn, twee panelen en een knop. z: gevelvlak.
function doorAt(p, x, y0, z, m, { frame = trimWhiteMat, w = HOME.doorW, h = HOME.door, face = 0 } = {}) {
  const g = new THREE.Group();
  box(g, w + 0.3, h + 0.15, 0.12, frame, 0, (h + 0.15) / 2, 0.02);
  box(g, w, h, 0.1, m, 0, h / 2, 0.08);
  const pm = mat(darker(m.color.getHex(), 0.82));
  box(g, w - 0.36, h * 0.3, 0.03, pm, 0, h * 0.24, 0.145, false);
  box(g, w - 0.36, h * 0.36, 0.03, pm, 0, h * 0.68, 0.145, false);
  const knob = createOutlinedMesh(new THREE.SphereGeometry(0.06, 8, 6), knobMat, 0.008, false);
  knob.position.set(w / 2 - 0.16, h * 0.47, 0.17);
  g.add(knob);
  g.position.set(x, y0, z);
  g.rotation.y = [0, Math.PI / 2, Math.PI, -Math.PI / 2][face];
  p.add(g);
}
// Lantaarntje naast de deur (licht 's avonds mee via de raamlijst)
function lantern(p, x, y, z) {
  box(p, 0.08, 0.08, 0.2, logDarkMat, x, y + 0.42, z + 0.1, false);
  const glass = createOutlinedMesh(new THREE.BoxGeometry(0.22, 0.32, 0.22), streetLampGlow, 0.012, false);
  glass.position.set(x, y + 0.2, z + 0.2);
  p.add(glass);
  box(p, 0.32, 0.07, 0.32, logDarkMat, x, y + 0.4, z + 0.2);
}
// Veranda: vloer, trapje, palen, leuning (niet voor het trapje) en een aflopend dak
function porch(p, { x0, x1, z0, depth, floorY, roofY, posts, stepsX = null, stepsW = 1.6, postMat = trimWhiteMat, railMat = trimWhiteMat, floorMat = porchFloorMat, roofMat, round = false, rail = true }) {
  const zf = z0 + depth;
  const cx = (x0 + x1) / 2;
  box(p, x1 - x0, floorY + 0.6, depth, floorMat, cx, (floorY - 0.6) / 2, z0 + depth / 2);
  if (stepsX !== null) {
    const n = Math.max(1, Math.round(floorY / 0.2) - 1);
    for (let k = 1; k <= n; k++) {
      const top = (floorY * k) / (n + 1);
      box(p, stepsW, top + 0.4, 0.32, floorMat, stepsX, (top - 0.4) / 2, zf + 0.16 + (n - k) * 0.32);
    }
  }
  posts.forEach((px) => {
    const ph = roofY - floorY;
    if (round) {
      const post = createOutlinedMesh(new THREE.CylinderGeometry(0.15, 0.17, ph, 10), postMat, 0.018, false);
      post.position.set(px, floorY + ph / 2, zf - 0.22);
      p.add(post);
    } else box(p, 0.22, ph, 0.22, postMat, px, floorY + ph / 2, zf - 0.22);
  });
  if (rail) {
    const rails = [];
    const bal = [];
    const sorted = [...posts].sort((a, b) => a - b);
    for (let k = 0; k < sorted.length - 1; k++) {
      const a = sorted[k];
      const b = sorted[k + 1];
      if (stepsX !== null && a < stepsX && stepsX < b) continue;
      const len = b - a - 0.2;
      rails.push(bx(len, 0.1, 0.12, (a + b) / 2, floorY + 0.95, zf - 0.22), bx(len, 0.08, 0.1, (a + b) / 2, floorY + 0.14, zf - 0.22));
      for (let bxp = a + 0.3; bxp < b - 0.2; bxp += 0.24) bal.push(bx(0.06, 0.78, 0.06, bxp, floorY + 0.55, zf - 0.22));
    }
    if (rails.length) merged(p, rails, railMat, 0.01);
    if (bal.length) merged(p, bal, railMat, 0.006);
  }
  // dak: van de gevel (hoger) naar voren (lager)
  const drop = 0.45;
  const L = Math.hypot(depth + 0.35, drop);
  const roof = box(p, x1 - x0 + 0.5, 0.18, L, roofMat, cx, roofY + drop / 2 + 0.12, z0 + (depth + 0.35) / 2);
  roof.rotation.x = Math.atan2(drop, depth + 0.35);
  box(p, x1 - x0 + 0.3, 0.24, 0.24, trimWhiteMat, cx, roofY - 0.02, zf - 0.22);
}
function chimney(p, x, z, y0, top, w, m, stone = false) {
  box(p, w, top - y0, w, m, x, (top + y0) / 2, z);
  if (!stone) {
    const geos = [];
    for (let y = y0 + 0.3; y < top - 0.1; y += 0.3) geos.push(bx(w + 0.02, 0.04, w + 0.02, x, y, z));
    merged(p, geos, brickDarkMat);
  } else {
    const r = seeded(Math.round(x * 31 + top * 17));
    const geos = [];
    for (let k = 0; k < 9; k++) geos.push(bx(0.22 + r() * 0.2, 0.15 + r() * 0.08, 0.04, x - w / 2 + 0.2 + r() * (w - 0.4), y0 + 0.3 + r() * (top - y0 - 0.6), z + w / 2 + 0.02));
    merged(p, geos, mat(0x6f665d));
  }
  box(p, w + 0.18, 0.16, w + 0.18, m === stoneMat ? mat(0x6f665d) : brickDarkMat, x, top + 0.08, z);
  return new THREE.Vector3(x, top + 0.2, z);
}
// Schommelstoel op de veranda (vast deel van het huis, binnen de botsrand)
function rocker(p, x, y, z, rot = 0) {
  const g = new THREE.Group();
  box(g, 0.6, 0.08, 0.55, logLightMat, 0, 0.45, 0);
  box(g, 0.6, 0.65, 0.07, logLightMat, 0, 0.8, -0.26).rotation.x = -0.15;
  [-0.27, 0.27].forEach((sx) => {
    box(g, 0.06, 0.06, 0.8, logDarkMat, sx, 0.06, 0);
    box(g, 0.06, 0.4, 0.06, logDarkMat, sx, 0.25, 0.18);
    box(g, 0.06, 0.4, 0.06, logDarkMat, sx, 0.25, -0.2);
  });
  g.position.set(x, y, z);
  g.rotation.y = rot;
  p.add(g);
}

// ---- losse spullen op het erf (omver te rijden) ----
function yardWoodpile() {
  const g = new THREE.Group();
  const geos = [];
  for (let r = 0; r < 3; r++) for (let k = 0; k < 5 - r; k++) geos.push(new THREE.CylinderGeometry(0.17, 0.17, 0.9, 8).rotateX(Math.PI / 2).translate(-0.68 + r * 0.17 + k * 0.34, 0.17 + r * 0.3, 0));
  merged(g, geos, logEndMat, 0.012);
  return { obj: g, r: 0.9, label: 'Firewood' };
}
function yardBarrel() {
  const g = new THREE.Group();
  const tub = createOutlinedMesh(new THREE.CylinderGeometry(0.36, 0.32, 0.6, 12), logLightMat, 0.014, false);
  tub.position.y = 0.3;
  g.add(tub);
  box(g, 0.74, 0.05, 0.05, logDarkMat, 0, 0.45, 0.33, false);
  const leaf = [];
  const blooms = [[], [], []];
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2;
    leaf.push(new THREE.SphereGeometry(0.15, 6, 4).translate(Math.cos(a) * 0.18, 0.68, Math.sin(a) * 0.18));
    blooms[k % 3].push(new THREE.SphereGeometry(0.08, 6, 4).translate(Math.cos(a) * 0.2, 0.8, Math.sin(a) * 0.2));
  }
  merged(g, leaf, leafMat, 0.01);
  blooms.forEach((b, i) => merged(g, b, flowerMats[i], 0.008));
  return { obj: g, r: 0.45, label: 'Flower box' };
}
function yardBench() {
  const g = new THREE.Group();
  box(g, 1.5, 0.08, 0.45, logLightMat, 0, 0.46, 0);
  box(g, 1.5, 0.4, 0.07, logLightMat, 0, 0.75, -0.2);
  [-0.6, 0.6].forEach((sx) => box(g, 0.1, 0.46, 0.4, logDarkMat, sx, 0.23, 0));
  return { obj: g, r: 0.8, label: 'Bench' };
}
function yardCanoe() {
  const g = new THREE.Group();
  [-0.8, 0.8].forEach((sz) => {
    box(g, 0.9, 0.08, 0.12, logDarkMat, 0, 0.5, sz);
    [-0.35, 0.35].forEach((sx) => box(g, 0.07, 0.5, 0.07, logDarkMat, sx, 0.25, sz));
  });
  const hull = new THREE.SphereGeometry(1, 14, 8);
  hull.scale(0.42, 0.26, 2.2);
  const canoe = createOutlinedMesh(hull, mat(0xd94e3a), 0.016, false);
  canoe.position.y = 0.72;
  g.add(canoe);
  g.rotation.y = Math.PI / 2;
  const holder = new THREE.Group();
  holder.add(g);
  return { obj: holder, r: 1.1, label: 'Canoe' };
}
function yardMilkCans() {
  const g = new THREE.Group();
  [[-0.25, 0], [0.25, 0.08]].forEach(([x, z]) => {
    const can = createOutlinedMesh(new THREE.CylinderGeometry(0.2, 0.22, 0.7, 10), mat(0xcfd5da), 0.012, false);
    can.position.set(x, 0.35, z);
    g.add(can);
    const lid = createOutlinedMesh(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 10), mat(0xb5bcc2), 0.008, false);
    lid.position.set(x, 0.76, z);
    g.add(lid);
  });
  return { obj: g, r: 0.5, label: 'Milk can' };
}
function yardBell() {
  const g = new THREE.Group();
  box(g, 0.16, 2.4, 0.16, logDarkMat, 0, 1.2, 0);
  box(g, 0.7, 0.12, 0.12, logDarkMat, 0.3, 2.35, 0);
  const bell = createOutlinedMesh(new THREE.CylinderGeometry(0.1, 0.22, 0.3, 10), knobMat, 0.01, false);
  bell.position.set(0.55, 2.12, 0);
  g.add(bell);
  return { obj: g, r: 0.4, label: 'Dinner bell' };
}
const YARD = { woodpile: yardWoodpile, barrel: yardBarrel, bench: yardBench, canoe: yardCanoe, milk: yardMilkCans, bell: yardBell };

function finish(g, { floors, footprint, lights = null, smoke = [], yard = [] }) {
  g.userData.footprint = footprint; // [cx, cz, w, d] lokaal
  g.userData.lightSpecs = lights;
  g.userData.smokeTops = smoke;
  g.userData.yard = yard; // [{ kind, lx, lz, rot }]
  return declareScale(tagMap(g, 'home'), { kind: 'home', floors, door: HOME.door, doorW: HOME.doorW, window: HOME.win, ground: HOME.floor, floor: HOME.floor });
}
// twee spullen op het erf, aan de kant zonder schoorsteen en naast het huis (nooit op de oprit, die loopt over lx 0)
function pickYard(rnd, kinds, spots) {
  const pool = [...kinds];
  const out = [];
  spots.forEach((s) => {
    if (!pool.length) return;
    const k = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
    out.push({ kind: k, lx: s[0], lz: s[1], rot: s[2] ?? 0 });
  });
  return out;
}

// =========================================================
// BLOKHUT A: knusse blokhut (9 x 7 m, anderhalve laag, puntgevel naar voren, nok 7,9 m)
// =========================================================
export function createCabinA(seed = 0) {
  const rnd = seeded(seed + 11);
  const M = rnd() < 0.5 ? 1 : -1;
  const roof = [roofMats.moss, roofMats.pine, roofMats.red][Math.floor(rnd() * 3)];
  const doorM = mat([0xb8412f, 0x2f4a3a, 0x3f5e3a][Math.floor(rnd() * 3)]);
  const g = new THREE.Group();
  const W = 9.0, D = 7.0, B = 0.6, TOP = 3.6, RISE = 4.0;
  stoneBase(g, { w: W + 0.2, d: D + 0.2, h: B });
  box(g, W, TOP - B, D, logMat, 0, (TOP + B) / 2, 0);
  seams(g, { w: W, d: D, y0: B, y1: TOP, step: 0.3, m: logDarkMat, gable: { hw: W / 2, rise: RISE } });
  logCorners(g, { w: W, d: D, y0: B, y1: TOP });
  gablePrism(g, { y: TOP, hw: W / 2, rise: RISE, len: D, m: logMat });
  gableRoof(g, { y: TOP, hw: W / 2, rise: RISE, len: D, over: 0.7, overEnd: 0.5, m: roof, trim: cabinFrameMat });
  windowAt(g, 0, TOP + 1.6, D / 2, 0.9, 1.1, { frame: cabinFrameMat });
  windowAt(g, 0, TOP + 1.6, -D / 2, 0.9, 1.1, { frame: cabinFrameMat, face: 2 });
  const y0 = winY(0, B);
  [-2.8, 2.8].forEach((x) => windowAt(g, x, y0, D / 2, 1.2, HOME.win, { frame: cabinFrameMat, flowers: true }));
  [-2.2, 2.2].forEach((x) => windowAt(g, x, y0, -D / 2, 1.2, HOME.win, { frame: cabinFrameMat, face: 2 }));
  [-1.5, 1.5].forEach((z) => windowAt(g, -M * W / 2, y0, z, 1.1, HOME.win, { frame: cabinFrameMat, face: M > 0 ? 3 : 1 }));
  windowAt(g, M * W / 2, y0, 1.6, 1.1, HOME.win, { frame: cabinFrameMat, face: M > 0 ? 1 : 3 });
  doorAt(g, 0, B, D / 2, doorM, { frame: cabinFrameMat });
  lantern(g, M * 0.95, 2.05, D / 2);
  porch(g, { x0: -4.8, x1: 4.8, z0: D / 2, depth: 2.4, floorY: B, roofY: 3.05, posts: [-4.6, -1.5, 1.5, 4.6], stepsX: 0, postMat: logLightMat, railMat: logLightMat, floorMat: deckMat, roofMat: roof, round: true });
  rocker(g, -3.7, B, D / 2 + 1.1, 0.3);
  rocker(g, 3.7, B, D / 2 + 1.1, -0.3);
  const smoke = [chimney(g, M * (W / 2 + 0.5), -0.6, -0.3, 8.2, 1.0, stoneMat, true)];
  const yard = pickYard(rnd, ['woodpile', 'barrel', 'bench', 'canoe'], [[-M * 7.0, 0.5, M * Math.PI / 2], [-M * 6.2, 6.6, 0]]);
  return finish(g, { floors: 1, footprint: [0, 1.2, 10.6, 9.8], lights: { width: 9.4, yPos: 3.0, zFront: D / 2 + 2.45 }, smoke: smoke, yard });
}

// =========================================================
// BLOKHUT C: lang en laag (7,6 x 6,4 m) met open houtschuur opzij (3,4 m), nok 6,9 m
// =========================================================
export function createCabinC(seed = 0) {
  const rnd = seeded(seed + 23);
  const M = rnd() < 0.5 ? 1 : -1;
  const roof = [roofMats.pine, roofMats.moss, roofMats.brown][Math.floor(rnd() * 3)];
  const shut = mat([0x9a3326, 0x2f4a3a, 0x3a5a7a][Math.floor(rnd() * 3)]);
  const doorM = mat([0x9a3326, 0x2f4a3a, 0x6b4226][Math.floor(rnd() * 3)]);
  const g = new THREE.Group();
  const W = 7.6, D = 6.4, B = 0.5, TOP = 3.5, RISE = 2.9;
  const cx = M * -1.7;
  stoneBase(g, { x: cx, w: W + 0.2, d: D + 0.2, h: B });
  box(g, W, TOP - B, D, logMat, cx, (TOP + B) / 2, 0);
  seams(g, { x: cx, w: W, d: D, y0: B, y1: TOP, step: 0.3, m: logDarkMat, gable: { hw: D / 2, rise: RISE, ridgeX: true } });
  logCorners(g, { x: cx, w: W, d: D, y0: B, y1: TOP });
  gablePrism(g, { x: cx, y: TOP, hw: D / 2, rise: RISE, len: W, m: logMat, ridgeX: true });
  gableRoof(g, { x: cx, y: TOP, hw: D / 2, rise: RISE, len: W, over: 0.6, overEnd: 0.45, m: roof, ridgeX: true, trim: cabinFrameMat });
  // houtschuur: achterwand en zijwand, open voorkant, aflopend dak, vol blokken
  const sx = M * 3.8;
  const shedW = 3.4, shedD = 4.4, shedZ = -0.6;
  box(g, shedW, 2.6, 0.2, logDarkMat, sx, 1.3, shedZ - shedD / 2 + 0.1);
  box(g, 0.2, 2.4, shedD, logDarkMat, sx + M * (shedW / 2 - 0.1), 1.2, shedZ);
  box(g, 0.2, 2.4, 0.2, logDarkMat, sx + M * (shedW / 2 - 0.1), 1.2, shedZ + shedD / 2 - 0.1);
  const lean = box(g, shedW + 0.5, 0.16, shedD + 0.6, roof, sx, 2.95, shedZ);
  lean.rotation.z = M * -0.24;
  const logs = [];
  for (let r = 0; r < 5; r++) for (let k = 0; k < 7; k++) logs.push(new THREE.CylinderGeometry(0.18, 0.18, 3.6, 7).rotateX(Math.PI / 2).translate(sx - M * 1.35 + M * k * 0.4 + (r % 2) * 0.1, 0.2 + r * 0.36, shedZ + 0.1));
  merged(g, logs, logEndMat, 0.012);
  // voorgevel
  const y0 = winY(0, B);
  [cx - 2.5, cx + 2.5].forEach((x) => windowAt(g, x, y0, D / 2, 1.2, HOME.win, { frame: cabinFrameMat, shutter: shut, flowers: true }));
  [cx - 2.2, cx + 2.2].forEach((x) => windowAt(g, x, y0, -D / 2, 1.2, HOME.win, { frame: cabinFrameMat, face: 2 }));
  windowAt(g, cx - M * W / 2, y0, 0, 1.1, HOME.win, { frame: cabinFrameMat, face: M > 0 ? 3 : 1 });
  windowAt(g, cx - M * W / 2, TOP + 1.0, 0, 0.8, 1.1, { frame: cabinFrameMat, face: M > 0 ? 3 : 1 });
  doorAt(g, cx, B, D / 2, doorM, { frame: cabinFrameMat });
  lantern(g, cx + M * 0.95, 2.05, D / 2);
  // afdakje boven de deur op twee schoren, en een stoep van steen
  gableRoof(g, { x: cx, y: 3.0, z: D / 2 + 0.55, hw: 1.0, rise: 0.55, len: 1.1, over: 0.2, overEnd: 0.0, th: 0.14, m: roof, trim: cabinFrameMat });
  [-1, 1].forEach((sd) => box(g, 0.12, 0.7, 0.12, logDarkMat, cx + sd * 0.85, 2.7, D / 2 + 0.45).rotation.x = 0.6);
  box(g, 2.0, B + 0.4, 1.3, stoneMat, cx, (B - 0.4) / 2, D / 2 + 0.65);
  box(g, 1.6, 0.6, 0.35, stoneMat, cx, -0.05, D / 2 + 1.45);
  const smoke = [chimney(g, cx + M * 0.6, -0.3, 2.6, 7.3, 1.0, stoneMat, true)];
  const yard = pickYard(rnd, ['bench', 'barrel', 'canoe'], [[cx - M * 2.6, D / 2 + 1.6, 0], [-M * 7.0, 2.0, M * Math.PI / 2]]);
  return finish(g, { floors: 1, footprint: [0, 0.6, 11.6, 8.0], lights: { width: W, yPos: TOP - 0.2, zFront: D / 2 + 0.75, xOff: cx }, smoke: smoke, yard });
}

// =========================================================
// HUIS A: verandahuis (9,6 x 8 m, twee lagen, puntgevel met erker naar voren, nok 9,1 m)
// =========================================================
export const HOUSE_PALETTES = {
  red: { siding: 0xb84a39, shutter: 0x2f4a3a, door: 0x2f4a3a, roof: 'grey' },
  blue: { siding: 0x7fa6c4, shutter: 0x2a3f5a, door: 0xb8412f, roof: 'slate' },
  yellow: { siding: 0xecd27a, shutter: 0x3f5e3a, door: 0x3f5e3a, roof: 'moss' },
  sage: { siding: 0x8fa77f, shutter: 0x4a3a2a, door: 0xb8412f, roof: 'grey' },
  white: { siding: 0xf4efe4, shutter: 0x2f4a3a, door: 0xb8412f, roof: 'red' }
};
function sidedBlock(p, { x = 0, z = 0, w, d, y0, y1, m, seamM, gable = null }) {
  box(p, w, y1 - y0, d, m, x, (y0 + y1) / 2, z);
  seams(p, { x, z, w, d, y0, y1, step: 0.26, m: seamM, gable });
  // hoeklatten
  [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => box(p, 0.16, y1 - y0, 0.16, trimWhiteMat, x + sx * (w / 2 - 0.04), (y0 + y1) / 2, z + sz * (d / 2 - 0.04), false)));
  box(p, w + 0.12, 0.2, d + 0.12, trimWhiteMat, x, y1 - 0.1, z);
}
export function createHouseA(paletteKey = 'sage', seed = 0) {
  const rnd = seeded(seed + 37);
  const M = rnd() < 0.5 ? 1 : -1;
  const pal = HOUSE_PALETTES[paletteKey] ?? HOUSE_PALETTES.sage;
  const sid = mat(pal.siding);
  const seam = mat(darker(pal.siding, 0.82));
  const roof = roofMats[pal.roof];
  const shut = rnd() < 0.7 ? mat(pal.shutter) : null;
  const boxes = rnd() < 0.7;
  const g = new THREE.Group();
  const W = 9.6, D = 8.0, B = HOME.base, TOP = B + 6.0;
  stoneBase(g, { w: W + 0.2, d: D + 0.2, h: B });
  sidedBlock(g, { w: W, d: D, y0: B, y1: TOP, m: sid, seamM: seam, gable: { hw: D / 2, rise: 2.6, ridgeX: true } });
  gablePrism(g, { y: TOP, hw: D / 2, rise: 2.6, len: W, m: sid, ridgeX: true });
  gableRoof(g, { y: TOP, hw: D / 2, rise: 2.6, len: W, over: 0.5, overEnd: 0.45, m: roof, ridgeX: true });
  // puntgevel naar voren (links of rechts)
  const gx = M * -2.7, gw = 4.4, gz0 = 0, gz1 = D / 2 + 0.6;
  const gzc = (gz0 + gz1) / 2, gd = gz1 - gz0;
  stoneBase(g, { x: gx, z: gzc, w: gw + 0.2, d: gd + 0.2, h: B });
  sidedBlock(g, { x: gx, z: gzc, w: gw, d: gd, y0: B, y1: TOP, m: mat(darker(pal.siding, 1.05)), seamM: seam, gable: { hw: gw / 2, rise: 2.6 } });
  gablePrism(g, { x: gx, z: gzc, y: TOP, hw: gw / 2, rise: 2.6, len: gd, m: mat(darker(pal.siding, 1.05)) });
  gableRoof(g, { x: gx, z: gzc + 0.2, y: TOP, hw: gw / 2, rise: 2.6, len: gd + 0.4, over: 0.4, overEnd: 0.3, m: roof });
  windowAt(g, gx, TOP + 1.0, gz1, 0.8, 1.1, {});
  windowAt(g, gx, winY(1), gz1, 1.2, HOME.win, { shutter: shut, flowers: boxes });
  // erker op de begane grond van de puntgevel
  const ez = gz1 + 0.35;
  box(g, 3.4, 2.7, 0.7, trimWhiteMat, gx, B + 1.35, ez);
  box(g, 3.4, B + 0.6, 0.8, stoneMat, gx, (B - 0.6) / 2, ez);
  [-1.1, 0, 1.1].forEach((dx) => {
    const glass = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.45), warmWindowMat));
    glass.position.set(gx + dx, winY(0) + 0.05, ez + 0.36);
    g.add(glass);
    houseWindows.push({ mesh: glass, timer: Math.random() * 10 });
  });
  const er = box(g, 3.8, 0.16, 1.2, roof, gx, B + 2.95, ez + 0.1);
  er.rotation.x = 0.3;
  // rest van de voorgevel: deur, ramen, veranda
  const dx = M * 1.2;
  doorAt(g, dx, B, D / 2, mat(pal.door));
  lantern(g, dx + M * 0.95, 2.0, D / 2);
  windowAt(g, M * 3.5, winY(0), D / 2, 1.2, HOME.win, { shutter: shut });
  [M * 1.2, M * 3.5].forEach((x) => windowAt(g, x, winY(1), D / 2, 1.2, HOME.win, { shutter: shut, flowers: boxes }));
  const px0 = Math.min(M * -0.4, M * 5.0), px1 = Math.max(M * -0.4, M * 5.0);
  porch(g, { x0: px0, x1: px1, z0: D / 2, depth: 2.4, floorY: B, roofY: 3.15, posts: [M * -0.25, M * 2.45, M * 4.85], stepsX: dx, roofMat: roof });
  rocker(g, M * 3.4, B, D / 2 + 1.2, -M * 0.3);
  // zijkanten en achterkant
  [0, 1].forEach((f) => {
    [-1, 1].forEach((sd) => windowAt(g, sd * W / 2, winY(f), -1.8, 1.1, HOME.win, { face: sd > 0 ? 1 : 3 }));
    [-3, 0, 3].forEach((x) => windowAt(g, x, winY(f), -D / 2, 1.1, HOME.win, { face: 2 }));
  });
  windowAt(g, M * W / 2, winY(0), 1.8, 1.1, HOME.win, { face: M > 0 ? 1 : 3 });
  const smoke = [chimney(g, M * 2.6, -1.2, TOP - 0.5, TOP + 3.3, 0.85, brickMat)];
  const yard = pickYard(rnd, ['barrel', 'bench', 'woodpile'], [[M * 7.0, 0.5, -M * Math.PI / 2], [-M * 7.2, -1.0, M * Math.PI / 2]]);
  return finish(g, { floors: 2, footprint: [0, 0.9, 10.6, 11.0], lights: { width: 5.4, yPos: 3.05, zFront: D / 2 + 2.45, xOff: M * 2.3 }, smoke, yard });
}

// =========================================================
// HUIS C: huis met torentje (7,8 x 8 m, twee lagen, puntgevel naar voren, nok 9,5 m; torentje tot 10,4 m)
// =========================================================
export function createHouseC(paletteKey = 'blue', seed = 0) {
  const rnd = seeded(seed + 53);
  const M = rnd() < 0.5 ? 1 : -1;
  const pal = HOUSE_PALETTES[paletteKey] ?? HOUSE_PALETTES.blue;
  const sid = mat(pal.siding);
  const seam = mat(darker(pal.siding, 0.82));
  const roof = roofMats[pal.roof];
  const boxes = rnd() < 0.7;
  const g = new THREE.Group();
  const W = 7.8, D = 8.0, B = HOME.base, TOP = B + 6.0, RISE = 3.0;
  const cx = M * 0.9;
  stoneBase(g, { x: cx, w: W + 0.2, d: D + 0.2, h: B });
  sidedBlock(g, { x: cx, w: W, d: D, y0: B, y1: TOP, m: sid, seamM: seam, gable: { hw: W / 2, rise: RISE } });
  gablePrism(g, { x: cx, y: TOP, hw: W / 2, rise: RISE, len: D, m: sid });
  gableRoof(g, { x: cx, y: TOP, hw: W / 2, rise: RISE, len: D, over: 0.5, overEnd: 0.45, m: roof });
  // schubben in de punt en een raampje
  box(g, 2.6, 1.3, 0.06, mat(darker(pal.siding, 0.9)), cx, TOP + 0.75, D / 2 + 0.03);
  windowAt(g, cx, TOP + 0.9, D / 2 + 0.06, 0.8, 1.0, {});
  // torentje op de hoek
  const tx = M * -3.6, tz = D / 2 - 1.0, TR = 1.55, TTOP = TOP + 0.9;
  const base = createOutlinedMesh(new THREE.CylinderGeometry(TR + 0.1, TR + 0.1, B + 0.6, 18), stoneMat, 0.03, false);
  base.position.set(tx, (B - 0.6) / 2, tz);
  g.add(base);
  const tower = createOutlinedMesh(new THREE.CylinderGeometry(TR, TR, TTOP - B, 18), mat(darker(pal.siding, 1.05)), 0.04, false);
  tower.position.set(tx, (TTOP + B) / 2, tz);
  g.add(tower);
  const rings = [];
  for (let y = B + 0.26; y < TTOP - 0.1; y += 0.26) rings.push(new THREE.TorusGeometry(TR + 0.005, 0.022, 3, 24).rotateX(Math.PI / 2).translate(tx, y, tz));
  merged(g, rings, seam);
  const band = createOutlinedMesh(new THREE.CylinderGeometry(TR + 0.08, TR + 0.08, 0.22, 18), trimWhiteMat, 0.012, false);
  band.position.set(tx, TTOP - 0.11, tz);
  g.add(band);
  const cone = createOutlinedMesh(new THREE.ConeGeometry(TR + 0.45, 3.1, 18), roof, 0.04, false);
  cone.position.set(tx, TTOP + 1.55, tz);
  g.add(cone);
  const fin = createOutlinedMesh(new THREE.SphereGeometry(0.14, 8, 6), knobMat, 0.01, false);
  fin.position.set(tx, TTOP + 3.2, tz);
  g.add(fin);
  [0, 1].forEach((f) => {
    windowAt(g, tx, winY(f), tz + TR + 0.01, 0.9, HOME.win, {});
    const a = -M * 0.95;
    windowAt(g, tx + Math.sin(a) * (TR + 0.01), winY(f), tz + Math.cos(a) * (TR + 0.01), 0.8, HOME.win, {}).rotation.y = a;
  });
  // voorgevel
  const dx = M * -0.45;
  doorAt(g, dx, B, D / 2, mat(pal.door));
  lantern(g, dx + M * 0.95, 2.0, D / 2);
  windowAt(g, M * 2.9, winY(0), D / 2, 1.8, HOME.win, {});
  [M * -1.0, M * 1.4, M * 3.6].forEach((x) => windowAt(g, x, winY(1), D / 2, 1.1, HOME.win, { flowers: boxes }));
  const p0 = Math.min(M * -1.9, M * 1.0), p1 = Math.max(M * -1.9, M * 1.0);
  porch(g, { x0: p0, x1: p1, z0: D / 2, depth: 1.8, floorY: B, roofY: 3.1, posts: [M * -1.75, M * 0.85], stepsX: dx, roofMat: roof });
  // zijkanten en achterkant
  [0, 1].forEach((f) => {
    windowAt(g, cx + M * W / 2, winY(f), -1.0, 1.1, HOME.win, { face: M > 0 ? 1 : 3 });
    windowAt(g, cx - M * W / 2, winY(f), -2.0, 1.1, HOME.win, { face: M > 0 ? 3 : 1 });
    [-2.2, 0.6, 3.0].forEach((x) => windowAt(g, M * x, winY(f), -D / 2, 1.1, HOME.win, { face: 2 }));
  });
  const smoke = [chimney(g, M * 3.9, -1.6, TOP - 0.5, TOP + 3.6, 0.8, brickMat)];
  const yard = pickYard(rnd, ['barrel', 'bench', 'woodpile'], [[M * 7.0, 0.0, -M * Math.PI / 2], [-M * 7.4, -1.6, M * Math.PI / 2]]);
  return finish(g, { floors: 2, footprint: [M * -0.2, 0.7, 10.6, 10.2], lights: { width: 2.9, yPos: 3.0, zFront: D / 2 + 1.85, xOff: (p0 + p1) / 2 }, smoke, yard });
}

// =========================================================
// BOERDERIJHUIS A: wit, puntgevel van twee lagen (4,8 m) en een lage vleugel (5,9 m), veranda over de hele
// voorkant, groene luiken, rood dak, windvaan (nok 9,5 m)
// =========================================================
export function createFarmhouseA(seed = 0) {
  const rnd = seeded(seed + 71);
  const M = 1;
  const sidHex = 0xf4efe4;
  const sid = mat(sidHex);
  const seam = mat(darker(sidHex, 0.86));
  const roof = roofMats.red;
  const shut = mat(0x2f4a3a);
  const g = new THREE.Group();
  const B = HOME.base, TOP = B + 6.0, D = 7.0;
  // hoge vleugel met de punt naar voren
  const hx = -3.1, hw = 4.8;
  stoneBase(g, { x: hx, w: hw + 0.2, d: D + 0.2, h: B });
  sidedBlock(g, { x: hx, w: hw, d: D, y0: B, y1: TOP, m: sid, seamM: seam, gable: { hw: hw / 2, rise: 3.0 } });
  gablePrism(g, { x: hx, y: TOP, hw: hw / 2, rise: 3.0, len: D, m: sid });
  gableRoof(g, { x: hx, y: TOP, hw: hw / 2, rise: 3.0, len: D, over: 0.45, overEnd: 0.4, m: roof });
  windowAt(g, hx, TOP + 1.1, D / 2, 0.8, 1.1, { shutter: shut });
  [hx - 1.2, hx + 1.2].forEach((x) => {
    windowAt(g, x, winY(1), D / 2, 1.1, HOME.win, { shutter: shut });
    windowAt(g, x, winY(0), D / 2, 1.1, HOME.win, { shutter: shut, flowers: true });
  });
  // lage vleugel
  const lx = 2.25, lw = 5.9, ld = 6.0, lz = (D / 2) - ld / 2, LTOP = B + 3.0;
  stoneBase(g, { x: lx, z: lz, w: lw + 0.2, d: ld + 0.2, h: B });
  sidedBlock(g, { x: lx, z: lz, w: lw, d: ld, y0: B, y1: LTOP, m: sid, seamM: seam, gable: { hw: ld / 2, rise: 2.4, ridgeX: true } });
  gablePrism(g, { x: lx, z: lz, y: LTOP, hw: ld / 2, rise: 2.4, len: lw, m: sid, ridgeX: true });
  gableRoof(g, { x: lx + 0.2, z: lz, y: LTOP, hw: ld / 2, rise: 2.4, len: lw + 0.4, over: 0.45, overEnd: 0.4, m: roof, ridgeX: true });
  doorAt(g, 1.2, B, D / 2, mat(0xb8412f));
  lantern(g, 2.15, 2.0, D / 2);
  windowAt(g, 3.7, winY(0), D / 2, 1.1, HOME.win, { shutter: shut, flowers: true });
  porch(g, { x0: -6.0, x1: 5.4, z0: D / 2, depth: 2.4, floorY: B, roofY: 3.05, posts: [-5.85, -3.1, -0.6, 2.7, 5.25], stepsX: 1.2, roofMat: roof });
  rocker(g, -4.5, B, D / 2 + 1.2, 0.3);
  rocker(g, 4.2, B, D / 2 + 1.2, -0.3);
  // windvaan op de punt
  box(g, 0.06, 1.2, 0.06, logDarkMat, hx, TOP + 3.0 + 0.6, 0, false);
  const vane = box(g, 0.9, 0.1, 0.05, knobMat, hx + 0.1, TOP + 3.0 + 1.05, 0);
  vane.rotation.y = 0.4;
  // zijkanten en achterkant
  [0, 1].forEach((f) => {
    windowAt(g, hx - hw / 2, winY(f), -1.0, 1.1, HOME.win, { face: 3, shutter: shut });
    [hx - 1.2, hx + 1.2].forEach((x) => windowAt(g, x, winY(f), -D / 2, 1.1, HOME.win, { face: 2 }));
  });
  windowAt(g, lx + lw / 2, winY(0), lz, 1.1, HOME.win, { face: 1 });
  [lx - 1.4, lx + 1.4].forEach((x) => windowAt(g, x, winY(0), lz - ld / 2, 1.1, HOME.win, { face: 2 }));
  const smoke = [chimney(g, 3.4, -0.8, LTOP - 0.4, LTOP + 3.3, 0.75, brickMat)];
  const yard = pickYard(rnd, ['milk'], [[6.6, D / 2 + 1.0, 0]]);
  return finish(g, { floors: 2, footprint: [-0.3, 1.2, 11.8, 9.8], lights: { width: 11.0, yPos: 2.95, zFront: D / 2 + 2.45, xOff: -0.3 }, smoke, yard });
}

// =========================================================
// BOERDERIJHUIS C: rood met witte lijsten, twee lagen (8,4 x 7 m), portiek, lage zomerkeuken (3,6 m) met eigen
// schoorsteentje (nok 9,0 m)
// =========================================================
export function createFarmhouseC(seed = 0) {
  const rnd = seeded(seed + 89);
  const sidHex = 0xb84a39;
  const sid = mat(sidHex);
  const seam = mat(darker(sidHex, 0.8));
  const roof = roofMats.grey;
  const g = new THREE.Group();
  const B = HOME.base, TOP = B + 6.0, D = 7.0, W = 8.4, cx = -1.8;
  stoneBase(g, { x: cx, w: W + 0.2, d: D + 0.2, h: B });
  sidedBlock(g, { x: cx, w: W, d: D, y0: B, y1: TOP, m: sid, seamM: seam, gable: { hw: D / 2, rise: 2.5, ridgeX: true } });
  gablePrism(g, { x: cx, y: TOP, hw: D / 2, rise: 2.5, len: W, m: sid, ridgeX: true });
  gableRoof(g, { x: cx, y: TOP, hw: D / 2, rise: 2.5, len: W, over: 0.5, overEnd: 0.45, m: roof, ridgeX: true });
  [cx - 2.6, cx, cx + 2.6].forEach((x) => windowAt(g, x, winY(1), D / 2, 1.1, HOME.win, {}));
  [cx - 2.6, cx + 2.6].forEach((x) => windowAt(g, x, winY(0), D / 2, 1.1, HOME.win, { flowers: true }));
  doorAt(g, cx, B, D / 2, mat(0xf4efe4));
  lantern(g, cx + 0.95, 2.0, D / 2);
  porch(g, { x0: cx - 1.5, x1: cx + 1.5, z0: D / 2, depth: 1.8, floorY: B, roofY: 3.05, posts: [cx - 1.35, cx + 1.35], stepsX: cx, roofMat: roof, rail: false });
  // zomerkeuken
  const kx = cx + W / 2 + 1.8, kw = 3.6, kd = 5.0, kz = D / 2 - kd / 2 - 0.3, KTOP = B + 2.8;
  stoneBase(g, { x: kx, z: kz, w: kw + 0.2, d: kd + 0.2, h: B });
  sidedBlock(g, { x: kx, z: kz, w: kw, d: kd, y0: B, y1: KTOP, m: mat(darker(sidHex, 1.08)), seamM: seam, gable: { hw: kd / 2, rise: 1.4, ridgeX: true } });
  gablePrism(g, { x: kx, z: kz, y: KTOP, hw: kd / 2, rise: 1.4, len: kw, m: mat(darker(sidHex, 1.08)), ridgeX: true });
  gableRoof(g, { x: kx + 0.15, z: kz, y: KTOP, hw: kd / 2, rise: 1.4, len: kw + 0.3, over: 0.35, overEnd: 0.3, m: roof, ridgeX: true });
  windowAt(g, kx, winY(0), kz + kd / 2, 1.1, 1.2, { flowers: true });
  windowAt(g, kx + kw / 2, winY(0), kz, 1.0, 1.2, { face: 1 });
  // zijkanten en achterkant
  [0, 1].forEach((f) => {
    windowAt(g, cx - W / 2, winY(f), 0, 1.1, HOME.win, { face: 3 });
    [cx - 2.6, cx, cx + 2.6].forEach((x) => windowAt(g, x, winY(f), -D / 2, 1.1, HOME.win, { face: 2 }));
  });
  const smoke = [chimney(g, cx + 1.4, -0.9, TOP - 0.5, TOP + 3.0, 0.85, brickMat), chimney(g, kx + 0.9, kz - 0.8, KTOP - 0.3, KTOP + 2.2, 0.6, brickMat)];
  const yard = pickYard(rnd, ['bell'], [[cx - W / 2 - 1.4, D / 2 + 1.2, 0]]);
  return finish(g, { floors: 2, footprint: [0.0, 0.8, 12.6, 9.2], lights: { width: 3.4, yPos: 2.95, zFront: D / 2 + 1.85, xOff: cx }, smoke, yard });
}

// =========================================================
// Neerzetten: in de scène, botsranden langs het grondvlak, losse spullen op het erf (omver te rijden),
// rook uit de schoorstenen en (winter) lampjes langs de veranda.
// =========================================================
export function placeHome(mesh, x, y, z, yaw, groundAt) {
  mesh.position.set(x, y, z);
  mesh.rotation.y = yaw;
  scene.add(mesh);
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const toWorld = (lx, lz) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c });
  // grondvlak als rij cirkels langs de lange kant
  const [fx, fz, fw, fd] = mesh.userData.footprint;
  const r = Math.min(fw, fd) / 2;
  const long = Math.max(fw, fd);
  const n = Math.max(1, Math.ceil((long - 2 * r) / (r * 0.9)) + 1);
  for (let k = 0; k < n; k++) {
    const t = n === 1 ? 0 : -long / 2 + r + ((long - 2 * r) * k) / (n - 1);
    const p = fw >= fd ? toWorld(fx + t, fz) : toWorld(fx, fz + t);
    hardColliders.push({ x: p.x, z: p.z, r: r * 1.02 });
  }
  // erf
  mesh.userData.yard.forEach(({ kind, lx, lz, rot }) => {
    const it = YARD[kind]();
    const p = toWorld(lx, lz);
    const py = groundAt ? groundAt(p.x, p.z) : y;
    it.obj.position.set(p.x, py, p.z);
    it.obj.rotation.y = yaw + rot;
    scene.add(it.obj);
    registerDestructible(it.obj, p.x, py, p.z, it.r, 'small', 6, it.label);
  });
  mesh.updateMatrixWorld(true);
  const L = mesh.userData.lightSpecs;
  if (L) addRoofStringLights(mesh, L.width, L.yPos, L.zFront, L.xOff ?? 0);
  mesh.userData.smokeTops.forEach((v) => chimneySmokes.push({ origin: v.clone().applyMatrix4(mesh.matrixWorld), timer: Math.random() * 1.8 }));
  return mesh;
}
