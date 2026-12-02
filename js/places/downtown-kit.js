// =========================================================
// DOWNTOWN-KIT: straatmeubilair en gevelonderdelen voor het centrum van Pinewood (places/downtown*.js).
// Gebouwen worden gebouwd met de voorgevel naar +z, de oorsprong midden onder de voorgevel; het gebouw loopt
// naar -z. Plaatsen met yaw: 0 = gevel naar +z (zuid), PI = naar -z, PI/2 = naar +x, -PI/2 = naar -x.
// =========================================================
import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, addOutline, addFrameOutline, outlineFor, pineSnowCapObjects } from '../core/scene-setup.js';
import { registerDestructible } from '../physics/demolition.js';
import { PAVE_Y } from '../world/town-plan.js';
import { houseWindows, warmWindowMat, nightLampHalos, lampHaloMat, streetPostMat, wreathGreenMat, bowRedMat, hydrantRedMat, trimWhiteMat } from './town-kit.js';
import { getShopSignTexture } from './town-center.js';

export const INK = 0x2a1810;
export const CREAM = 0xf7ead9;
const SIGN_MAT_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };

export const creamMat = makeToonMat(CREAM);
export const inkMat = makeToonMat(0x3a2a20);
export const stoneBaseMat = makeToonMat(0xd9cbb4);
export const darkStoneMat = makeToonMat(0x8d8379);
export const ironMat = makeToonMat(0x2f3638);
export const doorBrownMat = makeToonMat(0x6b4226);
export const doorGreenMat = makeToonMat(0x3f5e3a);
export const glassShopMat = new THREE.MeshBasicMaterial({ color: 0xbfdbe8 });
export const roofGreyMat = registerSeasonalMat(0x5a5f66, 0xeef4fa);
export const roofGreenMat = registerSeasonalMat(0x3f5e3a, 0xf2f6fb);
export const roofRedMat = registerSeasonalMat(0xa8432f, 0xf2f6fb);
export const copperMat = registerSeasonalMat(0x5fa58a, 0xe9f2f6);
export const goldMat = makeToonMat(0xd9a640);

const ol = (w, h, d) => outlineFor(Math.cbrt(Math.max(w, 0.02) * Math.max(h, 0.02) * Math.max(d, 0.02)));

// Doos met lijn, op (x, y, z) = midden
export function box(g, w, h, d, mat, x, y, z, line = null) {
  const m = createOutlinedMesh(new THREE.BoxGeometry(w, h, d), mat, line ?? ol(w, h, d), false);
  m.position.set(x, y, z);
  g.add(m);
  return m;
}
export function cyl(g, rTop, rBot, h, seg, mat, x, y, z, line = null) {
  const m = createOutlinedMesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), mat, line ?? ol(rBot * 2, h, rBot * 2), false);
  m.position.set(x, y, z);
  g.add(m);
  return m;
}

// ---------------------------------------------------------
// Gevelstructuur: baksteen, natuursteen en planken als herhaalde textuur op een vlak vóór de muur.
// De kleur komt uit het materiaal; de textuur geeft alleen de voegen (licht/donker).
// ---------------------------------------------------------
const textureCache = new Map();
function patternTexture(kind) {
  if (textureCache.has(kind)) return textureCache.get(kind);
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff';
  x.fillRect(0, 0, 128, 128);
  x.fillStyle = '#c9b8b0';
  if (kind === 'brick') {
    // 8 lagen per tegel (1 m), stenen van 0,25 m, halfsteens verband
    for (let r = 0; r < 8; r++) {
      x.fillRect(0, r * 16, 128, 3);
      const off = r % 2 ? 16 : 0;
      for (let k = 0; k < 5; k++) x.fillRect((off + k * 32) % 128, r * 16, 3, 16);
    }
  } else if (kind === 'stone') {
    // grote blokken (rustica), 4 lagen per tegel
    for (let r = 0; r < 4; r++) {
      x.fillRect(0, r * 32, 128, 4);
      const off = r % 2 ? 32 : 0;
      for (let k = 0; k < 3; k++) x.fillRect((off + k * 64) % 128, r * 32, 4, 32);
    }
  } else if (kind === 'siding') {
    for (let r = 0; r < 6; r++) {
      x.fillStyle = '#d8ccc4';
      x.fillRect(0, r * 21 + 15, 128, 6);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(kind, tex);
  return tex;
}
const patternMats = new Map();
export function patternMat(kind, hex) {
  const key = `${kind}|${hex}`;
  if (!patternMats.has(key)) patternMats.set(key, makeToonMat(hex, { map: patternTexture(kind) }));
  return patternMats.get(key);
}
// Vlak met structuur, w x h, onderrand op y0; tegelmaat 1 m (baksteen/steen) of 1,2 m (planken)
export function facadePlane(g, kind, hex, w, h, x, y0, z, yaw = 0) {
  const geo = new THREE.PlaneGeometry(w, h);
  const s = kind === 'siding' ? 1.2 : kind === 'stone' ? 1.6 : 1.0;
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / s), uv.getY(i) * (h / s));
  const m = new THREE.Mesh(geo, patternMat(kind, hex));
  m.position.set(x, y0 + h / 2, z);
  m.rotation.y = yaw;
  g.add(m);
  return m;
}
// Muurblok met structuur op de zichtbare zijden (voor, en optioneel links/rechts/achter)
export function texturedBlock(g, kind, hex, w, h, d, x, y0, zc, sides = ['front']) {
  box(g, w, h, d, makeToonMat(hex), x, y0 + h / 2, zc);
  const e = 0.012;
  if (sides.includes('front')) facadePlane(g, kind, hex, w, h, x, y0, zc + d / 2 + e, 0);
  if (sides.includes('back')) facadePlane(g, kind, hex, w, h, x, y0, zc - d / 2 - e, Math.PI);
  if (sides.includes('left')) facadePlane(g, kind, hex, d, h, x - w / 2 - e, y0, zc, -Math.PI / 2);
  if (sides.includes('right')) facadePlane(g, kind, hex, d, h, x + w / 2 + e, y0, zc, Math.PI / 2);
}

// ---------------------------------------------------------
// Ramen en deuren (op de gevel: z = voorkant van de muur)
// ---------------------------------------------------------
export function windowUnit(g, x, y, z, w, h, { frame = CREAM, sill = true, cross = true, lit = true, shutters = null, glass = null } = {}) {
  const frameMat = makeToonMat(frame);
  box(g, w + 0.18, h + 0.18, 0.08, frameMat, x, y, z + 0.04);
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glass ?? warmWindowMat);
  gl.position.set(x, y, z + 0.085);
  addFrameOutline(gl);
  g.add(gl);
  if (lit && !glass) houseWindows.push({ mesh: gl, timer: Math.random() * 10 });
  if (cross) {
    box(g, 0.06, h, 0.04, frameMat, x, y, z + 0.1, 0.006);
    if (h > 0.9) box(g, w, 0.06, 0.04, frameMat, x, y + h * 0.08, z + 0.1, 0.006);
  }
  if (sill) box(g, w + 0.34, 0.08, 0.2, frameMat, x, y - h / 2 - 0.13, z + 0.1);
  if (shutters) {
    const sm = makeToonMat(shutters);
    [-1, 1].forEach((sd) => box(g, w * 0.42, h + 0.1, 0.06, sm, x + sd * (w / 2 + 0.09 + w * 0.21), y, z + 0.05));
  }
  return gl;
}
// Boograam: rechthoek met een halve cirkel erop (h = totale hoogte)
export function archWindow(g, x, y0, z, w, h, { frame = CREAM, lit = true } = {}) {
  const r = w / 2;
  const mk = (pad) => {
    const s = new THREE.Shape();
    s.moveTo(-r - pad, 0 - pad);
    s.lineTo(r + pad, 0 - pad);
    s.lineTo(r + pad, h - r);
    s.absarc(0, h - r, r + pad, 0, Math.PI, false);
    s.lineTo(-r - pad, 0 - pad);
    return s;
  };
  const fr = createOutlinedMesh(new THREE.ExtrudeGeometry(mk(0.11), { depth: 0.08, bevelEnabled: false, curveSegments: 10 }), makeToonMat(frame), ol(w, h, 0.1), false);
  fr.position.set(x, y0, z);
  g.add(fr);
  const gl = new THREE.Mesh(new THREE.ShapeGeometry(mk(0), 10), warmWindowMat);
  gl.position.set(x, y0, z + 0.09);
  g.add(gl);
  if (lit) houseWindows.push({ mesh: gl, timer: Math.random() * 10 });
  box(g, 0.05, h - 0.05, 0.03, makeToonMat(frame), x, y0 + (h - 0.05) / 2, z + 0.11, 0.005);
  box(g, w + 0.3, 0.08, 0.18, makeToonMat(frame), x, y0 - 0.15, z + 0.1);
  return gl;
}
export function door(g, x, y0, z, w, h, mat = doorBrownMat, { glass = true, transom = false } = {}) {
  box(g, w + 0.2, h + 0.12, 0.08, creamMat, x, y0 + h / 2 + 0.03, z + 0.03);
  box(g, w, h, 0.1, mat, x, y0 + h / 2, z + 0.08);
  if (glass) {
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.6, h * 0.38), glassShopMat);
    gl.position.set(x, y0 + h * 0.68, z + 0.135);
    addFrameOutline(gl);
    g.add(gl);
  }
  const knob = createOutlinedMesh(new THREE.SphereGeometry(0.045, 6, 5), goldMat, 0.006, false);
  knob.position.set(x + w * 0.36, y0 + h * 0.47, z + 0.16);
  g.add(knob);
  if (transom) {
    const t = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.32), warmWindowMat);
    t.position.set(x, y0 + h + 0.3, z + 0.09);
    addFrameOutline(t);
    g.add(t);
  }
}
// Etalage: grote ruit met dunne stijlen en een lage borstwering
export function shopWindow(g, x, y0, z, w, h, frameHex = CREAM) {
  const fm = makeToonMat(frameHex);
  box(g, w + 0.2, 0.5, 0.16, fm, x, y0 + 0.25, z + 0.08);
  box(g, w + 0.2, h + 0.16, 0.06, fm, x, y0 + 0.5 + h / 2, z + 0.03);
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassShopMat);
  gl.position.set(x, y0 + 0.5 + h / 2, z + 0.07);
  addFrameOutline(gl);
  g.add(gl);
  const n = Math.max(1, Math.round(w / 1.6));
  for (let k = 1; k < n; k++) box(g, 0.07, h, 0.05, fm, x - w / 2 + (w * k) / n, y0 + 0.5 + h / 2, z + 0.1, 0.006);
  box(g, w, 0.07, 0.05, fm, x, y0 + 0.5 + h * 0.8, z + 0.1, 0.006);
  houseWindows.push({ mesh: gl, timer: Math.random() * 10 });
}
// Kroonlijst met consoles over de breedte w, bovenkant op y
export function cornice(g, w, y, z, color = CREAM, { depth = 0.5, h = 0.42, consoles = true } = {}) {
  const m = makeToonMat(color);
  box(g, w + 0.36, h, depth, m, 0, y - h / 2, z + depth / 2 - 0.12);
  box(g, w + 0.16, 0.12, depth * 0.7, m, 0, y - h - 0.06, z + depth * 0.35 - 0.12);
  if (consoles) {
    const n = Math.max(2, Math.round(w / 1.15));
    for (let k = 0; k <= n; k++) box(g, 0.16, 0.34, 0.3, m, -w / 2 + 0.12 + ((w - 0.24) * k) / n, y - h - 0.29, z + 0.12, 0.008);
  }
}
// Gestreepte luifel met een gegolfde rand, bovenkant tegen de gevel op hoogte y
export function awning(g, x, y, z, w, depth, hexA, hexB = 0xfff8ee) {
  const a = makeToonMat(hexA);
  const b = makeToonMat(hexB);
  const tilt = 0.38;
  const hold = new THREE.Group();
  hold.position.set(x, y, z);
  hold.rotation.x = tilt;
  g.add(hold);
  const top = createOutlinedMesh(new THREE.BoxGeometry(w, 0.08, depth), a, ol(w, 0.1, depth), false);
  top.position.set(0, 0, depth / 2);
  hold.add(top);
  const n = Math.max(3, Math.round(w / 0.55));
  for (let k = 0; k < n; k += 2) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(w / n, 0.02, depth - 0.02), b);
    s.position.set(-w / 2 + (w / n) * (k + 0.5) + w / n, 0.05, depth / 2);
    if (k + 1 < n) hold.add(s);
  }
  // voorrand (valance) met schulpen
  const vy = -Math.sin(tilt) * depth;
  const vz = Math.cos(tilt) * depth;
  const val = new THREE.Group();
  val.position.set(x, y + vy, z + vz);
  g.add(val);
  for (let k = 0; k < n; k++) {
    const sc = createOutlinedMesh(new THREE.CylinderGeometry(w / n / 2, w / n / 2, 0.05, 10, 1, false, 0, Math.PI), k % 2 ? b : a, 0.008, false);
    sc.rotation.x = Math.PI / 2;
    sc.rotation.z = 0;
    sc.position.set(-w / 2 + (w / n) * (k + 0.5), -0.24, 0);
    val.add(sc);
  }
  const strip = createOutlinedMesh(new THREE.BoxGeometry(w, 0.26, 0.05), a, 0.01, false);
  strip.position.set(0, -0.13, 0);
  val.add(strip);
}
// Naambord met tekst (fitText via getShopSignTexture), bord op (x, y) tegen de gevel
export function nameBoard(g, text, x, y, z, w, h, bg = '#2a1810', fg = '#f7ead9') {
  box(g, w + 0.16, h + 0.16, 0.12, makeToonMat(0x2a1810), x, y, z + 0.06);
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: getShopSignTexture({ label: text, bg, fg, aspect: w / h }), ...SIGN_MAT_OPTS }));
  p.position.set(x, y, z + 0.13);
  g.add(p);
  return p;
}

// ---------------------------------------------------------
// Straatmeubilair
// ---------------------------------------------------------
const lanternGlow = new THREE.MeshBasicMaterial({ color: 0xffe896 });
const lanternGlass = (() => {
  // Taps toelopende lantaarn (breed boven, smal onder) met zes ruiten
  const g = new THREE.CylinderGeometry(0.27, 0.18, 0.62, 6);
  return g;
})();
// Klassieke Amerikaanse straatlantaarn: gegoten voet, slanke paal met ring, zeskantige lantaarn met kap en knop.
// 4,3 m hoog, zoals de lantaarns elders op het eiland (~4,1 m).
// Het licht zit in de lantaarn (de gloed 's nachts ook).
export function createStreetLantern(x, z, y = PAVE_Y) {
  const g = new THREE.Group();
  cyl(g, 0.17, 0.24, 0.55, 8, ironMat, 0, 0.275, 0);
  cyl(g, 0.21, 0.21, 0.08, 8, ironMat, 0, 0.6, 0, 0.012);
  cyl(g, 0.065, 0.085, 2.35, 7, ironMat, 0, 1.775, 0);
  cyl(g, 0.12, 0.12, 0.1, 8, ironMat, 0, 2.97, 0, 0.012);
  cyl(g, 0.09, 0.17, 0.2, 6, ironMat, 0, 3.12, 0, 0.012);
  const glass = createOutlinedMesh(lanternGlass, lanternGlow, 0.022, false);
  glass.position.y = 3.53;
  g.add(glass);
  // stijlen langs de ribben van de lantaarn
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.64, 0.035), ironMat);
    rib.position.set(Math.cos(a) * 0.225, 3.53, Math.sin(a) * 0.225);
    rib.rotation.z = -Math.cos(a) * 0.14;
    rib.rotation.x = Math.sin(a) * 0.14;
    g.add(rib);
  }
  cyl(g, 0.31, 0.31, 0.06, 6, ironMat, 0, 3.87, 0, 0.012);
  const cap = createOutlinedMesh(new THREE.ConeGeometry(0.36, 0.34, 6), ironMat, 0.02, false);
  cap.position.y = 4.07;
  g.add(cap);
  const knob = createOutlinedMesh(new THREE.SphereGeometry(0.06, 6, 5), ironMat, 0.008, false);
  knob.position.y = 4.27;
  g.add(knob);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 10), lampHaloMat);
  halo.position.y = 3.53;
  halo.visible = false;
  g.add(halo);
  nightLampHalos.push(halo);
  // krans in de winter
  const wreath = new THREE.Group();
  wreath.add(createOutlinedMesh(new THREE.TorusGeometry(0.3, 0.09, 6, 10), wreathGreenMat, 0.02, false));
  const bow = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.13), bowRedMat), 0.014);
  bow.position.set(0, -0.28, 0.08);
  wreath.add(bow);
  wreath.position.set(0, 2.45, 0.1);
  wreath.visible = false;
  g.add(wreath);
  pineSnowCapObjects.push(wreath);
  g.position.set(x, y, z);
  scene.add(g);
  registerDestructible(g, x, y, z, 0.6, 'small', 28, 'Street lamp');
  return g;
}
export function createHydrant(x, z, y = PAVE_Y) {
  // bovenkant ~0,83 m (maatstaf OBJECTS.hydrant, core/scale.js)
  const g = new THREE.Group();
  cyl(g, 0.18, 0.22, 0.5, 8, hydrantRedMat, 0, 0.31, 0, 0.022);
  cyl(g, 0.25, 0.25, 0.08, 8, hydrantRedMat, 0, 0.06, 0, 0.012);
  cyl(g, 0.21, 0.21, 0.06, 8, hydrantRedMat, 0, 0.57, 0, 0.012);
  const dome = createOutlinedMesh(new THREE.SphereGeometry(0.18, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), hydrantRedMat, 0.018, false);
  dome.position.y = 0.6;
  g.add(dome);
  cyl(g, 0.05, 0.05, 0.08, 6, hydrantRedMat, 0, 0.8, 0, 0.008);
  const noz = createOutlinedMesh(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 6), hydrantRedMat, 0.012, false);
  noz.rotation.z = Math.PI / 2;
  noz.position.y = 0.4;
  g.add(noz);
  const cap = createOutlinedMesh(new THREE.CylinderGeometry(0.09, 0.09, 0.1, 6), trimWhiteMat, 0.01, false);
  cap.rotation.x = Math.PI / 2;
  cap.position.set(0, 0.4, 0.22);
  g.add(cap);
  g.position.set(x, y, z);
  scene.add(g);
  registerDestructible(g, x, y, z, 0.5, 'small', 32, 'Fire hydrant');
  return g;
}
export { streetPostMat };

// ---------------------------------------------------------
// Achtergevel voor een pand waarvan je de achterkant ziet (geen buurpand erachter): een raam per ~2,6 m op elke
// verdieping, een achterdeur met stoep en lampje, en twee vuilnisbakken. rows = middens van de vensterrijen (m boven
// de voet); doorY = hoogte van de vloer bij de achterdeur (verhoogde begane grond).
// ---------------------------------------------------------
const binMat = makeToonMat(0x4b5a4a);
const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe2a8 });
export function backFacade(g, { w, d, rows, doorY = 0 }) {
  const hold = new THREE.Group();
  hold.position.z = -d;
  hold.rotation.y = Math.PI;
  g.add(hold);
  const doorX = w / 2 - 1.1;
  // achterdeur met trapje (bij een verhoogde begane grond) en een lampje erboven
  door(hold, doorX, doorY, 0.02, 1.0, 2.2, doorBrownMat, { glass: false });
  const steps = Math.max(1, Math.round(doorY / 0.25));
  for (let k = 0; k < steps; k++) box(hold, 1.4, Math.max(0.15, doorY / steps), 0.3, stoneBaseMat, doorX, (Math.max(0.15, doorY / steps)) * (k + 0.5), 0.3 * (steps - k) - 0.05, 0.01);
  box(hold, 0.22, 0.26, 0.18, creamMat, doorX, doorY + 2.55, 0.1, 0.01);
  box(hold, 0.12, 0.12, 0.04, lampMat, doorX, doorY + 2.5, 0.2);
  // vuilnisbakken naast de deur
  [-1.15, -1.85].forEach((dx) => cyl(hold, 0.3, 0.27, 0.95, 8, binMat, doorX + dx, 0.475, 0.42, 0.012));
  // ramen: op de begane grond alleen links van de deur, erboven over de hele breedte
  const n = Math.max(1, Math.round(w / 2.6));
  const span = w / n;
  rows.forEach((y, ri) => {
    for (let k = 0; k < n; k++) {
      const x = -w / 2 + span * (k + 0.5);
      if (ri === 0 && x > doorX - 1.3) continue;
      windowUnit(hold, x, y, 0.02, Math.min(1.1, span * 0.5), ri === 0 ? 1.1 : 1.4, { cross: false });
    }
  });
  return hold;
}
