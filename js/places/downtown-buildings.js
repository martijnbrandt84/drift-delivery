// =========================================================
// GEBOUWEN VAN DOWNTOWN PINEWOOD (gekozen ontwerpen, zie CLAUDE.md):
// stadhuis A (klassiek met zuilen en klokkentoren), winkels A (geschilderde panden met luifels),
// oude panden A (baksteen met eigen kop), fabriekshal A (brouwerij met zaagtanddak), stadshotel A,
// kantoren: nieuwbouw in baksteen (16), oud pand met glazen opbouw (17) en het kantoor met de hoektoren (3);
// wonen: brownstone-rijtjeshuizen (A) en appartementen met brandtrap (B). Chicago-stijl blijft beschikbaar.
// Elk gebouw: voorgevel naar +z, oorsprong midden onder de voorgevel, gebouw naar -z (zie downtown-kit.js).
// =========================================================
import * as THREE from 'three';
import { createOutlinedMesh, makeToonMat, registerSeasonalMat, addOutline, addFrameOutline, outlineFor } from '../core/scene-setup.js';
import { markDynamic } from '../core/static.js';
import { tagMap } from '../core/map-tags.js';
import { townClockHands, clockFaceMat, clockHandMat, flagMat, warmWindowMat, houseWindows } from './town-kit.js';
import { addShopDetail, SHOP_TYPES } from './town-center.js';
import { fitText, signCanvas } from '../core/sign-text.js';
import { declareScale } from '../core/scale.js';
import {
  CREAM, box, cyl, texturedBlock, facadePlane, windowUnit, archWindow, door, shopWindow, cornice, awning, nameBoard,
  creamMat, stoneBaseMat, darkStoneMat, ironMat, doorGreenMat, doorBrownMat, roofGreyMat, roofGreenMat, roofRedMat,
  copperMat, goldMat, glassShopMat, patternMat, backFacade
} from './downtown-kit.js';

const ol = (w, h, d) => outlineFor(Math.cbrt(Math.max(w, 0.02) * Math.max(h, 0.02) * Math.max(d, 0.02)));

// Prisma (zadeldak of driehoek) over de breedte w, nok op hoogte rise, diepte d (langs z), onderkant op y0
function gableRoof(g, w, rise, d, mat, x, y0, zc, overhang = 0.35) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 - overhang, 0);
  s.lineTo(w / 2 + overhang, 0);
  s.lineTo(0, rise);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: d + overhang * 2, bevelEnabled: false });
  geo.translate(0, 0, -(d + overhang * 2) / 2);
  const m = createOutlinedMesh(geo, mat, ol(w, rise, d), false);
  m.position.set(x, y0, zc);
  g.add(m);
  return m;
}
// Schilddak (piramide-achtig) over w x d met nokhoogte rise
function hipRoof(g, w, d, rise, mat, x, y0, zc) {
  const geo = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1);
  geo.rotateY(Math.PI / 4);
  geo.scale(w + 0.6, rise, d + 0.6);
  geo.translate(0, rise / 2, 0);
  const m = createOutlinedMesh(geo, mat, ol(w, rise, d), false);
  m.position.set(x, y0, zc);
  g.add(m);
  return m;
}
// Stoep-plint van natuursteen langs de voorgevel
function plinth(g, w, d, h = 0.45, mat = darkStoneMat) {
  box(g, w + 0.08, h, d + 0.08, mat, 0, h / 2, -d / 2);
}

// ---------------------------------------------------------
// WINKEL (A): twee lagen, eigen kleur, etalage, gestreepte luifel, naambord, kroonlijst met consoles
// opts.sides: ['left'] / ['right'] = die zijgevel is zichtbaar (hoekpand): ramen ook opzij
// ---------------------------------------------------------
export function buildShop({
  w, d, floors = 2, wall, awn, trim = CREAM, label, type = null, signBg = '#2a1810', signFg = '#f7ead9', siding = false, sides = [],
  top = 'cornice', material = null, awningStyle = 'striped'
}) {
  // top: 'cornice' (kroonlijst met consoles), 'parapet' (getrapte borstwering met naamsteen), 'pediment' (rond
  // fronton boven de kroonlijst) of 'gable' (puntgevel naar de straat); material: 'paint', 'brick' of 'siding';
  // awningStyle: 'striped', 'plain' of 'none'. Smalle panden (5-6 m) krijgen één brede ruit en één raam per laag.
  const g = new THREE.Group();
  const H = 4.1 + (floors - 1) * 3.2;
  const mat = material ?? (siding ? 'siding' : 'paint');
  const wallMat = makeToonMat(wall);
  box(g, w, H, d, wallMat, 0, H / 2, -d / 2);
  if (mat === 'siding') facadePlane(g, 'siding', wall, w, H - 4.1, 0, 4.1, 0.012);
  if (mat === 'brick') {
    facadePlane(g, 'brick', wall, w, H - 4.1, 0, 4.1, 0.012);
    sides.forEach((sd) => facadePlane(g, 'brick', wall, d, H, sd === 'left' ? -w / 2 - 0.012 : w / 2 + 0.012, 0, -d / 2, sd === 'left' ? -Math.PI / 2 : Math.PI / 2));
  }
  plinth(g, w, d, 0.4);
  // winkelpui: pilasters, etalage, deur
  const tm = makeToonMat(trim);
  box(g, 0.32, 3.9, 0.22, tm, -w / 2 + 0.16, 1.95, 0.08);
  box(g, 0.32, 3.9, 0.22, tm, w / 2 - 0.16, 1.95, 0.08);
  const doorW = w < 6.5 ? 0.95 : 1.05;
  const winW = w - 0.64 - doorW - 0.9;
  shopWindow(g, -w / 2 + 0.42 + winW / 2, 0.05, 0.0, winW, 2.2, trim);
  door(g, w / 2 - 0.62 - doorW / 2, 0.0, 0.0, doorW, 2.35, doorBrownMat, { transom: true });
  // luifel en naambord
  if (awningStyle === 'striped') awning(g, 0, 3.3, 0.05, w - 0.9, 1.35, awn);
  else if (awningStyle === 'plain') awning(g, 0, 3.3, 0.05, w - 0.9, 1.1, awn, awn);
  const bw = Math.min(w - 1.0, Math.max(3.0, label.length * 0.46));
  nameBoard(g, label, 0, 3.85, 0.02, bw, 0.62, signBg, signFg);
  box(g, w, 0.22, 0.26, tm, 0, 4.25, 0.05);
  // bovenverdieping(en)
  const n = w < 6.2 ? 1 : w < 9 ? 2 : 3;
  const ww = n === 1 ? 1.9 : 1.15;
  for (let f = 1; f < floors; f++) {
    const y = 4.1 + (f - 1) * 3.2 + 1.65;
    for (let k = 0; k < n; k++) windowUnit(g, -w / 2 + (w * (k + 0.5)) / n, y, 0, ww, 1.55, { frame: trim === CREAM ? CREAM : trim });
    sides.forEach((sd) => {
      const hold = new THREE.Group();
      hold.position.set(sd === 'left' ? -w / 2 : w / 2, 0, -d / 2);
      hold.rotation.y = sd === 'left' ? -Math.PI / 2 : Math.PI / 2;
      g.add(hold);
      const m = Math.max(1, Math.round(d / 3.4));
      for (let k = 0; k < m; k++) windowUnit(hold, -d / 2 + (d * (k + 0.5)) / m, y, 0.02, 1.0, 1.45);
    });
  }
  sides.forEach((sd) => {
    // hoekpand: ook beneden een raam in de zijgevel
    const hold = new THREE.Group();
    hold.position.set(sd === 'left' ? -w / 2 : w / 2, 0, -d / 2);
    hold.rotation.y = sd === 'left' ? -Math.PI / 2 : Math.PI / 2;
    g.add(hold);
    shopWindow(hold, d * 0.12, 0.05, 0.02, Math.min(3.2, d * 0.45), 2.0, trim);
  });
  const trimHex = trim === CREAM ? CREAM : trim;
  let extra = 0;
  if (top === 'gable') {
    // puntgevel naar de straat (het dak loopt naar achteren af)
    gableRoof(g, w, 2.4, d, registerSeasonalMat(0x5a3a24, 0xf2f6fb), 0, H, -d / 2, 0.25);
    const tri = new THREE.Shape();
    tri.moveTo(-w / 2, 0);
    tri.lineTo(w / 2, 0);
    tri.lineTo(0, 2.4);
    tri.closePath();
    const tg = new THREE.Mesh(new THREE.ShapeGeometry(tri), wallMat);
    tg.position.set(0, H, 0.012);
    g.add(tg);
    box(g, w + 0.2, 0.2, 0.3, makeToonMat(trimHex), 0, H + 0.05, 0.05);
    windowUnit(g, 0, H + 0.95, 0.02, 0.75, 0.85, { sill: false });
    extra = 2.4;
  } else {
    cornice(g, w, H + 0.05, 0.0, trimHex, { consoles: top !== 'parapet' });
    box(g, w + 0.1, 0.5, 0.3, wallMat, 0, H + 0.25, -0.1);
    if (top === 'parapet') {
      box(g, w * 0.5, 0.75, 0.32, wallMat, 0, H + 0.85, -0.1);
      box(g, w * 0.5 + 0.2, 0.14, 0.45, makeToonMat(trimHex), 0, H + 1.28, -0.1);
      box(g, w * 0.3, 0.38, 0.06, makeToonMat(trimHex), 0, H + 0.85, 0.08);
      extra = 1.35;
    } else if (top === 'pediment') {
      const ped = createOutlinedMesh(new THREE.CylinderGeometry(w * 0.32, w * 0.32, 0.35, 16, 1, false, -Math.PI / 2, Math.PI), makeToonMat(trimHex), 0.02, false);
      ped.rotation.x = Math.PI / 2;
      ped.scale.set(1, 1, 0.45);
      ped.position.set(0, H + 0.45, -0.05);
      g.add(ped);
      extra = 0.45 + w * 0.32 * 0.45;
    }
  }
  if (type) addShopDetail(g, type, w, H, 0.0);
  g.userData.height = H + extra;
  g.userData.look = { h: +(H + extra).toFixed(1), wall, top, mat };
  g.userData.addBack = () => backFacade(g, { w, d, rows: [1.6, ...Array.from({ length: floors - 1 }, (_, f) => 4.1 + f * 3.2 + 1.6)] });
  declareScale(g, { kind: 'work', floors, door: 2.35, doorW, window: 1.55, etalage: 2.2, ground: 4.1, floor: 3.2 });
  return tagMap(g, 'shop');
}

// ---------------------------------------------------------
// OUD PAND (A, Old Town): baksteen in een eigen tint, eigen kop (trapgevel, puntgevel of vlakke lijst),
// boogramen boven, een winkeltje met smalle etalage en groene deur beneden
// ---------------------------------------------------------
export function buildOldHouse({ w, d, h = 7.6, brick = 0xa8432f, top = 'flat', shop = 'BAKERY', sides = [], doorMat = doorGreenMat }) {
  const g = new THREE.Group();
  const sideList = ['front', ...sides];
  texturedBlock(g, 'brick', brick, w, h, d, 0, 0, -d / 2, sideList);
  plinth(g, w, d, 0.4, darkStoneMat);
  // winkelpui
  box(g, w - 0.2, 0.3, 0.3, creamMat, 0, 3.55, 0.12);
  shopWindow(g, -w / 2 + 0.35 + (w * 0.55) / 2, 0.05, 0.02, w * 0.55, 2.0, CREAM);
  door(g, w / 2 - 0.35 - 0.55, 0, 0.02, 1.0, 2.4, doorMat, { transom: true });
  if (shop) nameBoard(g, shop, 0, 3.05, 0.04, Math.min(w - 1.0, Math.max(2.6, shop.length * 0.42)), 0.5, '#2a1810', '#f7ead9');
  // boogramen op de verdieping(en)
  const floors = h > 8.4 ? 2 : 1;
  for (let f = 0; f < floors; f++) {
    const y0 = 4.3 + f * 3.0;
    [-1, 1].forEach((sd) => archWindow(g, sd * w * 0.24, y0, 0.02, 1.0, 1.9));
  }
  sides.forEach((sd) => {
    const hold = new THREE.Group();
    hold.position.set(sd === 'left' ? -w / 2 : w / 2, 0, -d / 2);
    hold.rotation.y = sd === 'left' ? -Math.PI / 2 : Math.PI / 2;
    g.add(hold);
    for (let f = 0; f < floors; f++) [-1, 1].forEach((k) => archWindow(hold, k * d * 0.22, 4.3 + f * 3.0, 0.02, 0.95, 1.8));
    windowUnit(hold, 0, 1.6, 0.02, 1.1, 1.3);
  });
  // kop
  const capMat = registerSeasonalMat(0xe8dcc8, 0xf2f6fb);
  if (top === 'step') {
    const bm = makeToonMat(brick);
    const steps = [[w, 0], [w * 0.72, 0.8], [w * 0.44, 1.6], [w * 0.18, 2.4]];
    steps.forEach(([sw, y], i) => {
      if (i === 0) return;
      box(g, sw, 0.8, 0.5, bm, 0, h + y - 0.4, -0.25);
      box(g, sw + 0.12, 0.14, 0.62, capMat, 0, h + y + 0.07, -0.25);
    });
    box(g, w + 0.12, 0.16, 0.62, capMat, 0, h + 0.08, -0.25);
    gableRoof(g, w * 0.9, 1.6, d - 0.6, roofGreyMat, 0, h, -d / 2 - 0.2, 0.05);
  } else if (top === 'gable') {
    gableRoof(g, w, 2.6, d, registerSeasonalMat(0x5a3a24, 0xf2f6fb), 0, h, -d / 2, 0.3);
    // zolderraampje in de puntgevel
    const tri = new THREE.Shape();
    tri.moveTo(-w / 2, 0);
    tri.lineTo(w / 2, 0);
    tri.lineTo(0, 2.6);
    tri.closePath();
    const tg = createOutlinedMesh(new THREE.ShapeGeometry(tri), makeToonMat(brick), 0, false);
    tg.position.set(0, h, 0.011);
    g.add(tg);
    windowUnit(g, 0, h + 1.0, 0.02, 0.8, 0.9, { sill: false });
  } else {
    cornice(g, w, h + 0.45, 0.0, 0xe8dcc8, { depth: 0.45, h: 0.36 });
    box(g, w, 0.45, d, makeToonMat(brick), 0, h + 0.22, -d / 2);
  }
  g.userData.height = h;
  g.userData.look = { h, wall: brick, top };
  g.userData.addBack = () => backFacade(g, { w, d, rows: [1.6, Math.min(h - 1.6, 5.8)] });
  declareScale(g, { kind: 'work', floors: 2, door: 2.4, doorW: 1.0, window: 1.9, ground: 4.3 });
  return tagMap(g, 'shop');
}

// ---------------------------------------------------------
// BROUWERIJ in de oude fabriekshal (A): rode baksteen, zaagtanddak met glas, rij hoge boogramen,
// de oude laaddeur is een glazen pui, schoorsteen
// ---------------------------------------------------------
export function buildBrewery({ w = 20, d = 10.5, h = 6.2 } = {}) {
  const g = new THREE.Group();
  const brick = 0xa8432f;
  texturedBlock(g, 'brick', brick, w, h, d, 0, 0, -d / 2, ['front', 'left', 'right', 'back']);
  plinth(g, w, d, 0.5, darkStoneMat);
  box(g, w + 0.2, 0.3, d + 0.2, registerSeasonalMat(0xe8dcc8, 0xf2f6fb), 0, h + 0.15, -d / 2);
  // zaagtanddak: tanden langs x, steile kant met glas naar +x
  const n = 5;
  const tw = w / n;
  for (let k = 0; k < n; k++) {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(tw, 0);
    s.lineTo(tw, 2.3);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
    geo.translate(-w / 2 + k * tw, 0, -d);
    const m = createOutlinedMesh(geo, roofGreyMat, 0.04, false);
    m.position.y = h + 0.3;
    g.add(m);
    // glas in de steile kant
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(d - 0.6, 1.7), glassShopMat);
    gl.rotation.y = Math.PI / 2;
    gl.position.set(-w / 2 + (k + 1) * tw + 0.02, h + 0.3 + 1.05, -d / 2);
    addFrameOutline(gl);
    g.add(gl);
  }
  // hoge boogramen
  const nw = 6;
  for (let k = 0; k < nw; k++) {
    const x = -w / 2 + (w * (k + 0.5)) / nw;
    if (Math.abs(x) < 3) continue;
    archWindow(g, x, 1.3, 0.02, 1.4, 3.3);
  }
  // glazen pui in de oude laaddeur, met de naam erboven
  box(g, 5.2, 4.6, 0.2, doorGreenMat, 0, 2.3, 0.08);
  const pui = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 4.1), warmWindowMat);
  pui.position.set(0, 2.15, 0.2);
  addFrameOutline(pui);
  g.add(pui);
  houseWindows.push({ mesh: pui, timer: 3 });
  [-1.1, 0, 1.1].forEach((x) => box(g, 0.08, 4.1, 0.05, doorGreenMat, x, 2.15, 0.22, 0.006));
  box(g, 4.5, 0.08, 0.05, doorGreenMat, 0, 3.0, 0.22, 0.006);
  nameBoard(g, 'PINEWOOD BREWING', 0, 5.15, 0.05, 7.2, 0.78, '#2a1810', '#f7ead9');
  // achterkant (aan Main Street): ook boogramen en een dienstdeur
  {
    const back = new THREE.Group();
    back.position.z = -d;
    back.rotation.y = Math.PI;
    g.add(back);
    for (let k = 0; k < nw; k++) {
      const x = -w / 2 + (w * (k + 0.5)) / nw;
      if (Math.abs(x - (-(w / 2 - 1.6))) < 1.4) continue; // schoorsteen
      if (k === 2) door(back, x, 0, 0.02, 1.6, 2.8, doorGreenMat, { transom: true });
      else archWindow(back, x, 1.3, 0.02, 1.4, 3.3);
    }
  }
  // schoorsteen achter rechts
  const chimneyX = w / 2 - 1.6;
  texturedBlock(g, 'brick', 0x8a3a24, 1.6, 19, 1.6, chimneyX, 0, -d + 1.2, ['front', 'left', 'right', 'back']);
  box(g, 2.0, 0.5, 2.0, makeToonMat(0x5a2a1a), chimneyX, 19.2, -d + 1.2);
  box(g, 1.8, 0.25, 1.8, makeToonMat(0x8a3a24), chimneyX, 18.2, -d + 1.2);
  g.userData.height = h + 2.6;
  declareScale(g, { kind: 'hall', door: 4.1, doorW: 4.5, window: 3.3 });
  return tagMap(g, 'industry');
}

// ---------------------------------------------------------
// STADHUIS (A): natuursteen, twee lagen, groene luiken, portiek met vier zuilen en fronton, trap,
// klokkentoren met witte klok en groene spits, vlag. Klok aan voor- en achterkant.
// ---------------------------------------------------------
function clockFace(g, x, y, z, r, yaw = 0) {
  const hold = new THREE.Group();
  hold.position.set(x, y, z);
  hold.rotation.y = yaw;
  g.add(hold);
  const face = new THREE.Mesh(new THREE.CircleGeometry(r, 20), clockFaceMat);
  face.position.z = 0.02;
  hold.add(face);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r + 0.03, 0.06, 6, 24), clockHandMat);
  rim.position.z = 0.04;
  hold.add(rim);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const tick = new THREE.Mesh(new THREE.BoxGeometry(k % 3 === 0 ? 0.08 : 0.05, k % 3 === 0 ? 0.2 : 0.12, 0.02), clockHandMat);
    tick.position.set(Math.sin(a) * r * 0.8, Math.cos(a) * r * 0.8, 0.05);
    tick.rotation.z = -a;
    hold.add(tick);
  }
  const hand = (len, thick, dz) => {
    const p = new THREE.Group();
    p.position.z = dz;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(thick, len, 0.03), clockHandMat);
    bar.position.y = len / 2 - 0.06;
    p.add(bar);
    hold.add(p);
    return p;
  };
  const hour = hand(r * 0.5, 0.09, 0.07);
  const minute = hand(r * 0.75, 0.06, 0.08);
  const hub = new THREE.Mesh(new THREE.CircleGeometry(0.07, 10), clockHandMat);
  hub.position.z = 0.1;
  hold.add(hub);
  townClockHands.push({ hour, minute });
  markDynamic(hour, minute);
}
// STADHUIS (A, ronde 9): klein stadje in New England / het Midwesten. Twee lagen rode baksteen met witte lijsten,
// een leien schilddak, een entree met witte omlijsting in het midden en een houten koepeltje met klok op de nok.
// Romp 7,4 m (begane grond 4,0 + verdieping 3,4, ramen 1,55 m, deur 2,4 m + bovenlicht), top koepeltje ~15,5 m (een stadhuis van een stadje, niet van een stad).
export function buildTownHall({ w = 17, d = 7.5 } = {}) {
  const g = new THREE.Group();
  const brick = 0xa8432f;
  const h = 7.4; // begane grond 4,0 m + verdieping 3,4 m (zoals de rest van Downtown)
  texturedBlock(g, 'brick', brick, w, h, d, 0, 0, -d / 2, ['front', 'back', 'left', 'right']);
  box(g, w + 0.4, 0.7, d + 0.4, stoneBaseMat, 0, 0.35, -d / 2);
  // witte hoeklijsten, band tussen de lagen en kroonlijst
  [-1, 1].forEach((s) => box(g, 0.5, h, 0.5, creamMat, s * (w / 2 - 0.05), h / 2, 0.02, 0.012));
  box(g, w + 0.1, 0.22, 0.2, creamMat, 0, 4.0, 0.08);
  cornice(g, w, h + 0.4, 0, CREAM, { depth: 0.55, h: 0.45 });
  box(g, w + 0.5, 0.45, d + 0.5, creamMat, 0, h + 0.2, -d / 2);
  // leien schilddak
  const roofH = 2.6;
  {
    const geo = new THREE.CylinderGeometry(Math.SQRT1_2 * 0.42, Math.SQRT1_2, 1, 4, 1);
    geo.rotateY(Math.PI / 4);
    geo.scale(w + 0.7, roofH, d + 0.7);
    const m = createOutlinedMesh(geo, roofGreyMat, 0.045, false);
    m.position.set(0, h + 0.42 + roofH / 2, -d / 2);
    g.add(m);
  }
  // ramen: vijf traveeën, de middelste met de deur; voor, achter en opzij
  const bays = [-6.4, -3.3, 0, 3.3, 6.4];
  [0, 1].forEach((back) => {
    const hold = new THREE.Group();
    if (back) { hold.position.z = -d; hold.rotation.y = Math.PI; }
    g.add(hold);
    bays.forEach((x) => {
      windowUnit(hold, x, 5.75, 0.02, 1.05, 1.55, { shutters: 0x3f5e3a });
      if (x !== 0) windowUnit(hold, x, 2.15, 0.02, 1.05, 1.6, { shutters: 0x3f5e3a });
    });
    door(hold, 0, 0.7, 0.02, back ? 1.2 : 1.6, back ? 2.2 : 2.4, doorGreenMat, { transom: true });
    // witte omlijsting met een kleine kroonlijst boven de deur
    if (!back) {
      [-1.15, 1.15].forEach((x) => box(hold, 0.3, 2.85, 0.22, creamMat, x, 0.7 + 1.42, 0.12, 0.01));
      box(hold, 2.8, 0.28, 0.4, creamMat, 0, 3.6, 0.18, 0.012);
    }
  });
  ['left', 'right'].forEach((sd) => {
    const hold = new THREE.Group();
    hold.position.set(sd === 'left' ? -w / 2 : w / 2, 0, -d / 2);
    hold.rotation.y = sd === 'left' ? -Math.PI / 2 : Math.PI / 2;
    g.add(hold);
    [-1.6, 1.6].forEach((x) => { windowUnit(hold, x, 5.75, 0.02, 1.0, 1.55); windowUnit(hold, x, 2.15, 0.02, 1.0, 1.6); });
  });
  // trap voor de deur
  for (let k = 0; k < 3; k++) box(g, 4.2 - k * 0.5, 0.24, 0.5, stoneBaseMat, 0, 0.12 + (2 - k) * 0.24, 0.3 + k * 0.45);
  nameBoard(g, 'TOWN HALL', 0, 4.45, 0.15, 3.6, 0.55, '#a8432f', '#f7ead9');
  // houten koepeltje met klok op de nok
  const cy = h + 0.42 + roofH * 0.62;
  const cz = -d / 2;
  const cw = 2.6;
  const white = makeToonMat(0xf8f4ea);
  box(g, cw, 2.2, cw, white, 0, cy + 1.1, cz);
  clockFace(g, 0, cy + 1.15, cz + cw / 2 + 0.01, 0.78);
  clockFace(g, 0, cy + 1.15, cz - cw / 2 - 0.01, 0.78, Math.PI);
  box(g, cw + 0.4, 0.25, cw + 0.4, creamMat, 0, cy + 2.33, cz);
  // open klokkenstoel: vier hoekstijlen, een klokje, een kap
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz]) => box(g, 0.24, 1.5, 0.24, white, sx * (cw / 2 - 0.3), cy + 3.2, cz + sz * (cw / 2 - 0.3)));
  const bell = createOutlinedMesh(new THREE.CylinderGeometry(0.25, 0.42, 0.55, 10), goldMat, 0.02, false);
  bell.position.set(0, cy + 3.15, cz);
  g.add(bell);
  box(g, cw + 0.3, 0.22, cw + 0.3, creamMat, 0, cy + 4.06, cz);
  const spire = createOutlinedMesh(new THREE.ConeGeometry(cw * 0.78, 2.2, 4), roofGreenMat, 0.04, false);
  spire.rotation.y = Math.PI / 4;
  spire.position.set(0, cy + 4.17 + 1.1, cz);
  g.add(spire);
  cyl(g, 0.04, 0.05, 0.9, 6, ironMat, 0, cy + 6.3 + 0.45, cz, 0.008);
  const ball = createOutlinedMesh(new THREE.SphereGeometry(0.13, 8, 6), goldMat, 0.01, false);
  ball.position.set(0, cy + 6.3 + 0.95, cz);
  g.add(ball);
  g.userData.height = cy + 7.3;
  declareScale(g, { kind: 'work', floors: 2, door: 2.4, doorW: 1.6, window: 1.55, ground: 4.0, floor: 3.4 });
  return tagMap(g, 'civic');
}

// ---------------------------------------------------------
// STADSHOTEL (A): vier lagen, zachte zalmkleur, stenen begane grond, rode luifel op palen,
// balkonhekjes op de eerste verdieping en een hoog rood HOTEL-bord op de hoek
// ---------------------------------------------------------
export function buildHotel({ w = 14, d = 7.5, floors = 4 } = {}) {
  const g = new THREE.Group();
  const fh = 3.3;
  const H = 4.0 + (floors - 1) * fh;
  box(g, w, H, d, makeToonMat(0xf1d9c8), 0, H / 2, -d / 2);
  texturedBlock(g, 'stone', 0xd9cbb4, w + 0.1, 4.0, d + 0.1, 0, 0, -d / 2, ['front', 'left', 'right']);
  box(g, w + 0.3, 0.3, d + 0.3, creamMat, 0, 4.05, -d / 2);
  cornice(g, w, H + 0.5, 0, CREAM, { depth: 0.55 });
  box(g, w + 0.1, 0.5, d, makeToonMat(0xf1d9c8), 0, H + 0.25, -d / 2);
  const n = 5;
  for (let f = 1; f < floors; f++) {
    const y = 4.0 + (f - 1) * fh + 1.7;
    for (let k = 0; k < n; k++) {
      const x = -w / 2 + 0.6 + ((w - 2.6) * (k + 0.5)) / n;
      windowUnit(g, x, y, 0, 1.1, 1.6);
      if (f === 1) {
        // balkonhekje
        box(g, 1.7, 0.08, 0.5, ironMat, x, y - 0.95, 0.25, 0.008);
        box(g, 1.7, 0.06, 0.04, ironMat, x, y - 0.35, 0.48, 0.006);
        for (let j = 0; j <= 6; j++) box(g, 0.03, 0.6, 0.03, ironMat, x - 0.8 + j * 0.267, y - 0.65, 0.48, 0.004);
      }
    }
  }
  // begane grond: ramen en entree met luifel op palen
  [-4.6, -2.6, 2.6].forEach((x) => windowUnit(g, x, 1.9, 0.05, 1.4, 1.5, { cross: false }));
  door(g, 0, 0, 0.05, 1.8, 2.7, doorBrownMat, { transom: true });
  box(g, 4.4, 0.25, 3.2, makeToonMat(0xc8321f), 0, 3.35, 1.55);
  box(g, 4.5, 0.4, 0.06, makeToonMat(0xc8321f), 0, 3.1, 3.15, 0.01);
  [-2.0, 2.0].forEach((x) => cyl(g, 0.06, 0.06, 3.2, 6, ironMat, x, 1.6, 3.0, 0.008));
  // verticaal HOTEL-bord op de rechterhoek (letters 0,5 m)
  const sx = w / 2 - 1.0;
  box(g, 0.9, 6.2, 0.3, makeToonMat(0xc8321f), sx, 4.0 + 1.0 + 3.1, 0.35);
  const c = signCanvas(0.7, 5.9, 600);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c8321f';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#fff8ee';
  // letters onder elkaar, elk in een eigen vak (fitText)
  const cell = c.height / 5;
  'HOTEL'.split('').forEach((ch, i) => fitText(ctx, ch, c.width / 2, cell * (i + 0.5), c.width, cell));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 5.9), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  sign.position.set(sx, 4.0 + 1.0 + 3.1, 0.51);
  g.add(sign);
  nameBoard(g, 'LAKESIDE HOTEL', 0, 4.45, 0.15, 5.2, 0.55, '#2f4a3a', '#f7ead9');
  g.userData.height = H;
  g.userData.addBack = () => backFacade(g, { w, d, rows: [1.8, ...Array.from({ length: floors - 1 }, (_, f) => 4.0 + f * fh + 1.7)] });
  declareScale(g, { kind: 'work', floors, door: 2.7, doorW: 1.8, window: 1.6, ground: 4.0, floor: fh });
  return tagMap(g, 'shop');
}

// ---------------------------------------------------------
// KANTOOR 1: Chicago-stijl, de basis van Business. Eén familie (rode baksteen, lichte stenen voet, crème
// kroonlijst) met variatie per pand:
//   brick: tint van de baksteen; bays: 'oriel' (erkers over de hele hoogte) of 'flat' (ramen in drie delen tussen
//   lisenen); top: 'cornice' (zware kroonlijst), 'water' (kroonlijst met houten watertoren) of 'parapet'
//   (getrapte borstwering met een naamsteen); ground: 'shops' (etalages onder een luifel) of 'lobby' (stenen
//   entree met boog en lantaarns); awn: kleur van de luifel.
// Het pand staat binnen zijn kavel: erkers steken hooguit 0,45 m uit, boven de stoep (vanaf 4,4 m).
// ---------------------------------------------------------
export function buildOfficeChicago({
  w = 10, d = 8, floors = 5, brick = 0xb05a3a, label = null, sides = [], bays = 'oriel', top = 'cornice', ground = 'shops',
  awn = 0x2f4a3a, stone = 0xd9cbb4
} = {}) {
  const g = new THREE.Group();
  const fh = 3.3;
  const H = 4.2 + (floors - 1) * fh;
  texturedBlock(g, 'brick', brick, w, H, d, 0, 0, -d / 2, ['front', 'back', ...sides]);
  texturedBlock(g, 'stone', stone, w + 0.12, 4.2, d + 0.12, 0, 0, -d / 2, ['front', 'back', ...sides]);
  box(g, w + 0.3, 0.32, d + 0.3, creamMat, 0, 4.3, -d / 2);
  const nb = w >= 13 ? 3 : w >= 8 ? 2 : 1;
  const span = (w - 1.4) / nb;
  const bayW = span - 0.7;
  const bayHex = new THREE.Color(brick).offsetHSL(0, 0, 0.06).getHex();
  const bayMat = makeToonMat(bayHex);
  const out = bays === 'oriel' ? 0.45 : 0;
  [0, 1].forEach((back) => {
    const hold = new THREE.Group();
    if (back) { hold.position.z = -d; hold.rotation.y = Math.PI; }
    g.add(hold);
    for (let k = 0; k < nb; k++) {
      const x = -w / 2 + 0.7 + span * (k + 0.5);
      if (!back && bays === 'oriel') {
        box(hold, bayW + 0.4, H - 4.75, out, bayMat, x, 4.55 + (H - 4.75) / 2, out / 2);
        box(hold, bayW + 0.55, 0.22, out + 0.15, creamMat, x, 4.5, out / 2);
      }
      if (!back && bays === 'flat' && k > 0) box(hold, 0.45, H - 4.4, 0.18, makeToonMat(bayHex), -w / 2 + 0.7 + span * k, 4.4 + (H - 4.4) / 2, 0.09);
      for (let f = 1; f < floors; f++) {
        const y = 4.2 + (f - 1) * fh + 1.65;
        const z = back ? 0 : out;
        const ww = (bayW - 0.4) / 3;
        for (let j = 0; j < 3; j++) windowUnit(hold, x - bayW / 2 + 0.2 + ww * (j + 0.5), y, z, ww - 0.12, 1.7, { cross: false, sill: j === 1 });
      }
    }
    // begane grond (achter: ramen)
    for (let k = 0; k < nb; k++) {
      const x = -w / 2 + 0.7 + span * (k + 0.5);
      if (back) windowUnit(hold, x, 2.0, 0.06, 1.6, 1.4, { cross: false });
      else if (ground === 'lobby') {
        if (k === nb - 1) door(hold, x, 0, 0.06, 1.8, 2.8, doorGreenMat, { transom: true });
        else archWindow(hold, x, 0.6, 0.07, Math.min(2.2, bayW - 0.6), 2.8);
      } else if (k === nb - 1) door(hold, x + bayW / 2 - 0.9, 0, 0.06, 1.3, 2.6, doorGreenMat, { transom: true });
      if (!back && ground === 'shops') shopWindow(hold, k === nb - 1 ? x - 0.9 : x, 0.05, 0.06, k === nb - 1 ? bayW - 1.8 : bayW, 2.3);
    }
  });
  if (ground === 'shops') awning(g, 0, 3.55, 0.08, w - 1.0, 1.1, awn, 0xf7ead9);
  if (label) nameBoard(g, label, 0, 3.95, 0.1, Math.min(w - 1.6, 6.4), 0.55, '#2f4a3a', '#ffd98a');
  if (ground === 'lobby') [-1, 1].forEach((s) => {
    const lx = -w / 2 + 0.7 + span * (nb - 0.5) + s * 1.3;
    box(g, 0.12, 0.3, 0.3, ironMat, lx, 2.9, 0.18, 0.008);
    const glow = createOutlinedMesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe896 }), 0.01, false);
    glow.position.set(lx, 2.75, 0.32);
    g.add(glow);
  });
  sides.forEach((sd) => {
    const hold = new THREE.Group();
    hold.position.set(sd === 'left' ? -w / 2 : w / 2, 0, -d / 2);
    hold.rotation.y = sd === 'left' ? -Math.PI / 2 : Math.PI / 2;
    g.add(hold);
    const m = Math.max(2, Math.round(d / 3));
    for (let f = 1; f < floors; f++) for (let k = 0; k < m; k++) windowUnit(hold, -d / 2 + (d * (k + 0.5)) / m, 4.2 + (f - 1) * fh + 1.65, 0.02, 1.1, 1.6);
  });
  if (top === 'parapet') {
    cornice(g, w, H + 0.35, out, CREAM, { depth: 0.5, h: 0.35, consoles: false });
    box(g, w, 0.9, 0.4, makeToonMat(brick), 0, H + 0.8, -0.2 + out);
    box(g, w * 0.4, 0.8, 0.4, makeToonMat(brick), 0, H + 1.6, -0.2 + out);
    box(g, w * 0.4 + 0.2, 0.14, 0.55, creamMat, 0, H + 2.05, -0.2 + out);
    box(g, w * 0.3, 0.45, 0.06, creamMat, 0, H + 1.55, 0.03 + out);
    box(g, w + 0.15, 0.14, 0.55, creamMat, 0, H + 1.28, -0.2 + out);
    box(g, w, 0.3, d, makeToonMat(brick), 0, H + 0.15, -d / 2);
  } else {
    cornice(g, w, H + 0.75, out, CREAM, { depth: 0.9, h: 0.6 });
    box(g, w + 0.2, 0.8, d, makeToonMat(brick), 0, H + 0.4, -d / 2);
  }
  if (top === 'water') {
    // houten watertoren op het dak (achterin, op vier poten)
    const wx = w * 0.22;
    const wz = -d * 0.62;
    const y0 = H + 0.8;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz]) => box(g, 0.14, 2.2, 0.14, makeToonMat(0x5a3a24), wx + sx * 0.8, y0 + 1.1, wz + sz * 0.8, 0.01));
    cyl(g, 1.25, 1.25, 2.2, 12, makeToonMat(0x8a5a32), wx, y0 + 3.3, wz);
    [0.4, 1.3, 2.0].forEach((dy) => cyl(g, 1.29, 1.29, 0.08, 12, ironMat, wx, y0 + 2.2 + dy, wz, 0.006));
    const roof = createOutlinedMesh(new THREE.ConeGeometry(1.45, 0.9, 12), makeToonMat(0x5a3a24), 0.025, false);
    roof.position.set(wx, y0 + 4.85, wz);
    g.add(roof);
  }
  g.userData.height = H + (top === 'water' ? 5.3 : top === 'parapet' ? 2.1 : 0.8);
  return tagMap(g, 'shop');
}

// ---------------------------------------------------------
// KANTOOR 3: baksteen met een ronde hoektoren en een groene koperen spits; winkels onderin
// tower: 'left' of 'right' (de hoek van het blok)
// ---------------------------------------------------------
export function buildOfficeTurret({ w = 15, d = 7.5, floors = 4, brick = 0x9a4a32, tower = 'left', label = 'PINEWOOD TIMES', sides = [] } = {}) {
  const g = new THREE.Group();
  const fh = 3.3;
  const H = 4.1 + (floors - 1) * fh;
  texturedBlock(g, 'brick', brick, w, H, d, 0, 0, -d / 2, ['front', 'back', ...sides]);
  texturedBlock(g, 'stone', 0xd9cbb4, w + 0.12, 4.1, d + 0.12, 0, 0, -d / 2, ['front', 'back', ...sides]);
  box(g, w + 0.3, 0.3, d + 0.3, creamMat, 0, 4.2, -d / 2);
  const ts = tower === 'left' ? -1 : 1;
  const tR = 2.1;
  // de toren staat op de hoek van het pand en steekt aan voor- en zijkant hooguit 0,45 m uit (binnen de kavel
  // plus een smalle rand boven de stoep, zoals een erker)
  const tx = ts * (w / 2 - tR + 0.45);
  const tz = -tR + 0.45;
  const n = 4;
  for (let f = 1; f < floors; f++) {
    const y = 4.1 + (f - 1) * fh + 1.65;
    for (let k = 0; k < n; k++) {
      const x = -w / 2 + ((w - 2 * tR) * (k + 0.5)) / n + (ts < 0 ? 2 * tR : 0);
      windowUnit(g, x, y, 0.02, 1.15, 1.6, { lit: (k + f) % 3 !== 0 });
    }
    const hold = new THREE.Group();
    hold.position.z = -d;
    hold.rotation.y = Math.PI;
    g.add(hold);
    for (let k = 0; k < n; k++) windowUnit(hold, -w / 2 + (w * (k + 0.5)) / n, y, 0.02, 1.1, 1.5);
  }
  sides.forEach((sd) => {
    const hold = new THREE.Group();
    hold.position.set(sd === 'left' ? -w / 2 : w / 2, 0, -d / 2);
    hold.rotation.y = sd === 'left' ? -Math.PI / 2 : Math.PI / 2;
    g.add(hold);
    for (let f = 1; f < floors; f++) [-1, 1].forEach((k) => windowUnit(hold, k * d * 0.22 + (sd === tower ? 0.9 : 0), 4.1 + (f - 1) * fh + 1.65, 0.02, 1.1, 1.5));
  });
  // winkels onder een luifel
  const shopW = w - 2 * tR - 1.0;
  const sx0 = ts < 0 ? -w / 2 + 2 * tR + 0.5 : -w / 2 + 0.5;
  for (let k = 0; k < 2; k++) shopWindow(g, sx0 + (shopW * (k + 0.5)) / 2, 0.05, 0.06, shopW / 2 - 0.6, 2.2);
  awning(g, sx0 + shopW / 2, 3.35, 0.08, shopW, 1.2, 0xa8432f);
  nameBoard(g, label, sx0 + shopW / 2, 3.85, 0.1, Math.min(shopW - 0.6, 6.0), 0.5, '#2a1810', '#f7ead9');
  cornice(g, w, H + 0.55, 0, CREAM, { depth: 0.6 });
  box(g, w, 0.55, d, makeToonMat(brick), 0, H + 0.28, -d / 2);
  // ronde hoektoren: iets hoger dan het gebouw, met ramen rondom, een ring en een kegelspits van koper
  const TH = H + 3.4;
  const towerMat = makeToonMat(0xa85a3e);
  cyl(g, tR, tR, TH, 14, towerMat, tx, TH / 2, tz);
  cyl(g, tR + 0.08, tR + 0.08, 4.1, 14, makeToonMat(0xd9cbb4), tx, 2.05, tz);
  for (let f = 1; f <= floors; f++) {
    const y = 4.1 + (f - 1) * fh + 1.65;
    [0, 0.785, 1.57].forEach((a0) => {
      const a = a0 * ts;
      const hold = new THREE.Group();
      hold.position.set(tx + Math.sin(a) * tR, 0, tz + Math.cos(a) * tR);
      hold.rotation.y = a;
      g.add(hold);
      windowUnit(hold, 0, y, 0.0, 0.85, 1.5, { cross: false });
    });
    cyl(g, tR + 0.12, tR + 0.12, 0.18, 14, creamMat, tx, 4.1 + (f - 1) * fh + 0.05, tz, 0.012);
  }
  door(g, tx, 0, tz + tR - 0.05, 1.3, 2.6, doorGreenMat, { transom: true });
  cyl(g, tR + 0.3, tR + 0.3, 0.35, 14, creamMat, tx, TH + 0.17, tz);
  const cone = createOutlinedMesh(new THREE.ConeGeometry(tR + 0.35, 5.0, 14), copperMat, 0.045, false);
  cone.position.set(tx, TH + 0.35 + 2.5, tz);
  g.add(cone);
  const ball = createOutlinedMesh(new THREE.SphereGeometry(0.18, 8, 6), goldMat, 0.012, false);
  ball.position.set(tx, TH + 5.5, tz);
  g.add(ball);
  g.userData.height = TH + 5.5;
  declareScale(g, { kind: 'work', floors, door: 2.6, doorW: 1.3, window: 1.6, ground: 4.1, floor: 3.3 });
  return tagMap(g, 'shop');
}

// ---------------------------------------------------------
// KANTOOR 16: nieuwbouw in baksteen (van nu, in de baksteen van Main Street). Grote vierkante ramen met diepe
// neggen en donkere kozijnen, een strak plat dak met een dunne stalen rand, een doorlopende glazen winkelpui
// met donkere stijlen. Geen ornament.
// ---------------------------------------------------------
const steelMat = makeToonMat(0x2f3638);
// cafe: { side: 'left' | 'right', name, color } zet op de begane grond van die zijgevel een café met glazen pui,
// dubbele deur (dichtbij de achterkant), luifel en de naam op de gevel; de verdiepingen erboven blijven kantoor.
export function buildOfficeNewBrick({ w = 9, d = 8, floors = 4, brick = 0xb5643f, label = null, sides = [], cafe = null } = {}) {
  const g = new THREE.Group();
  const fh = 3.4;
  const H = 4.3 + (floors - 1) * fh;
  texturedBlock(g, 'brick', brick, w, H, d, 0, 0, -d / 2, ['front', 'back', ...sides]);
  const revealMat = makeToonMat(new THREE.Color(brick).offsetHSL(0, 0, -0.18).getHex());
  const n = Math.max(1, Math.round((w - 1) / 2.8));
  const ww = Math.min(2.1, (w - 1.2) / n - 0.7);
  // ramen: donkere neg (diepte), glas iets naar binnen, donker kozijn
  const deepWindow = (hold, x, y) => {
    box(hold, ww + 0.36, 2.0, 0.06, revealMat, x, y, 0.03, 0.01);
    box(hold, ww + 0.12, 1.76, 0.05, steelMat, x, y, 0.045, 0.008);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(ww, 1.64), warmWindowMat);
    gl.position.set(x, y, 0.075);
    addFrameOutline(gl);
    hold.add(gl);
    houseWindows.push({ mesh: gl, timer: Math.random() * 10 });
    box(hold, 0.05, 1.64, 0.03, steelMat, x + ww * 0.18, y, 0.09, 0.004);
  };
  [0, 1].forEach((back) => {
    const hold = new THREE.Group();
    if (back) { hold.position.z = -d; hold.rotation.y = Math.PI; }
    g.add(hold);
    for (let f = 1; f < floors; f++) for (let k = 0; k < n; k++) deepWindow(hold, -w / 2 + 0.6 + ((w - 1.2) * (k + 0.5)) / n, 4.3 + (f - 1) * fh + 1.7);
  });
  sides.forEach((sd) => {
    const hold = new THREE.Group();
    hold.position.set(sd === 'left' ? -w / 2 : w / 2, 0, -d / 2);
    hold.rotation.y = sd === 'left' ? -Math.PI / 2 : Math.PI / 2;
    g.add(hold);
    const m = Math.max(1, Math.round(d / 3.2));
    for (let f = 1; f < floors; f++) for (let k = 0; k < m; k++) deepWindow(hold, -d / 2 + (d * (k + 0.5)) / m, 4.3 + (f - 1) * fh + 1.7);
    if (cafe && cafe.side === sd) {
      // café op de begane grond: stalen balk, glazen pui met stijlen, dubbele deur, luifel en de naam erboven
      // (lokaal x langs de zijgevel; links ligt de achterkant van het pand aan -x, rechts aan +x)
      const pw = d - 1.0;
      const backSign = sd === 'left' ? -1 : 1;
      box(hold, d, 0.5, 0.3, steelMat, 0, 4.05, 0.12, 0.012);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(pw, 3.3), glassShopMat);
      glass.position.set(0, 2.05, 0.05);
      addFrameOutline(glass);
      hold.add(glass);
      houseWindows.push({ mesh: glass, timer: 3 });
      const nm = Math.max(2, Math.round(pw / 1.8));
      for (let k = 1; k < nm; k++) box(hold, 0.1, 3.3, 0.1, steelMat, -pw / 2 + (pw * k) / nm, 2.05, 0.08, 0.006);
      box(hold, pw, 0.1, 0.1, steelMat, 0, 3.05, 0.08, 0.006);
      const dx = backSign * (pw / 2 - pw / nm / 2);
      [-0.47, 0.47].forEach((o) => door(hold, dx + o, 0, 0.06, 0.92, 2.5, steelMat, { glass: true }));
      awning(hold, 0, 3.5, 0.1, pw, 1.4, cafe.color ?? 0x1f5f5b);
      nameBoard(hold, cafe.name, 0, 4.05, 0.28, Math.min(pw - 0.8, 5.6), 0.5, '#1f5f5b', '#f7ead9');
    }
  });
  // doorlopende glazen pui met donkere stijlen, een stalen balk erboven
  box(g, w, 0.5, 0.3, steelMat, 0, 4.05, 0.12, 0.012);
  const pui = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.6, 3.3), glassShopMat);
  pui.position.set(0, 2.05, 0.05);
  addFrameOutline(pui);
  g.add(pui);
  houseWindows.push({ mesh: pui, timer: 5 });
  const nm = Math.max(2, Math.round(w / 1.8));
  for (let k = 1; k < nm; k++) box(g, 0.1, 3.3, 0.1, steelMat, -w / 2 + 0.3 + ((w - 0.6) * k) / nm, 2.05, 0.08, 0.006);
  box(g, w - 0.6, 0.1, 0.1, steelMat, 0, 3.05, 0.08, 0.006);
  door(g, -w / 2 + 0.3 + (w - 0.6) / nm / 2, 0, 0.06, 1.2, 2.5, steelMat, { glass: true });
  if (label) nameBoard(g, label, 0.4, 4.05, 0.28, Math.min(w - 1.4, 5.6), 0.5, '#2f3638', '#f7ead9');
  // strak plat dak met een dunne stalen rand
  box(g, w + 0.12, 0.22, d + 0.12, steelMat, 0, H + 0.11, -d / 2, 0.012);
  g.userData.height = H + 0.22;
  g.userData.look = { h: +(H + 0.22).toFixed(1), wall: brick, top: 'flat' };
  declareScale(g, { kind: 'work', floors, door: 2.5, doorW: 1.2, window: 1.64, ground: 4.3, floor: 3.4 });
  return tagMap(g, 'shop');
}

// ---------------------------------------------------------
// KANTOOR 17: oud pand met een glazen opbouw. Een bakstenen pand van rond 1900 (boogramen, crème kroonlijst,
// winkels beneden) met een terugliggende glazen verdieping en een daktuin ervoor.
// ---------------------------------------------------------
export function buildOfficeGlassTop({ w = 10, d = 8, floors = 3, brick = 0xa8432f, label = null, sides = [] } = {}) {
  const g = new THREE.Group();
  const fh = 3.3;
  const H = 4.1 + (floors - 1) * fh;
  texturedBlock(g, 'brick', brick, w, H, d, 0, 0, -d / 2, ['front', 'back', ...sides]);
  plinth(g, w, d, 0.45, darkStoneMat);
  const n = Math.max(2, Math.round(w / 2.6));
  [0, 1].forEach((back) => {
    const hold = new THREE.Group();
    if (back) { hold.position.z = -d; hold.rotation.y = Math.PI; }
    g.add(hold);
    for (let f = 1; f < floors; f++) for (let k = 0; k < n; k++) archWindow(hold, -w / 2 + (w * (k + 0.5)) / n, 4.1 + (f - 1) * fh + 0.75, 0.02, 1.05, 2.0);
  });
  sides.forEach((sd) => {
    const hold = new THREE.Group();
    hold.position.set(sd === 'left' ? -w / 2 : w / 2, 0, -d / 2);
    hold.rotation.y = sd === 'left' ? -Math.PI / 2 : Math.PI / 2;
    g.add(hold);
    const m = Math.max(1, Math.round(d / 3));
    for (let f = 1; f < floors; f++) for (let k = 0; k < m; k++) archWindow(hold, -d / 2 + (d * (k + 0.5)) / m, 4.1 + (f - 1) * fh + 0.75, 0.02, 1.0, 1.9);
  });
  // winkelpui met een luifel
  box(g, w - 0.2, 0.3, 0.3, creamMat, 0, 3.75, 0.12);
  shopWindow(g, -w / 2 + 0.4 + (w * 0.6) / 2, 0.05, 0.02, w * 0.6, 2.2);
  door(g, w / 2 - 0.4 - 0.7, 0, 0.02, 1.2, 2.5, steelMat, { transom: true });
  if (label) nameBoard(g, label, 0, 4.4, 0.04, Math.min(w - 1.4, 5.6), 0.5, '#2f3638', '#f7ead9');
  cornice(g, w, H + 0.45, 0.0, CREAM, { depth: 0.5, h: 0.4 });
  box(g, w, 0.45, d, makeToonMat(brick), 0, H + 0.22, -d / 2);
  // glazen opbouw, 1,6 m terug van de gevel, met een donkere dakrand
  const gy = H + 0.45;
  const gd = d - 1.6 - 0.4;
  const gw = w - 0.8;
  box(g, gw, 3.0, gd, makeToonMat(0x9fc4d6), 0, gy + 1.5, -1.6 - gd / 2, 0.03);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(gw - 0.2, 2.8), warmWindowMat);
  front.position.set(0, gy + 1.45, -1.6 + 0.012);
  g.add(front);
  houseWindows.push({ mesh: front, timer: 7 });
  const m = Math.max(2, Math.round(gw / 1.6));
  for (let k = 1; k < m; k++) box(g, 0.08, 3.0, 0.08, steelMat, -gw / 2 + (gw * k) / m, gy + 1.5, -1.58, 0.005);
  box(g, gw + 0.3, 0.2, gd + 0.3, steelMat, 0, gy + 3.1, -1.6 - gd / 2, 0.012);
  // daktuin: bakken met groen langs de rand en een hekje
  const leaf = registerSeasonalMat(0x5f8f3e, 0xeef3f8);
  for (let k = 0; k < Math.max(2, Math.round(w / 3)); k++) {
    const x = -w / 2 + 1 + ((w - 2) * (k + 0.5)) / Math.max(2, Math.round(w / 3));
    box(g, 1.2, 0.45, 0.6, makeToonMat(0x8a5a32), x, gy + 0.22, -0.7, 0.01);
    const bush = createOutlinedMesh(new THREE.IcosahedronGeometry(0.45, 0), leaf, 0.015, false);
    bush.position.set(x, gy + 0.75, -0.7);
    g.add(bush);
  }
  box(g, w - 0.2, 0.05, 0.05, steelMat, 0, gy + 1.0, -0.15, 0.004);
  g.userData.height = gy + 3.2;
  g.userData.look = { h: +(gy + 3.2).toFixed(1), wall: brick, top: 'glass' };
  declareScale(g, { kind: 'work', floors, door: 2.5, doorW: 1.2, window: 2.0, ground: 4.1, floor: 3.3, exception: { window: 'grote ramen met diepe neggen (gekozen ontwerp 16)' } });
  return tagMap(g, 'shop');
}

// ---------------------------------------------------------
// WONEN A: brownstone-rijtjeshuis. Drie of vier lagen in bruine of rode steen, een verhoogde begane grond met
// een stoep-trapje en ijzeren leuningen naar de voordeur, een erker over twee lagen, een kroonlijst of een
// mansardedakje. Smal (5-7 m).
// ---------------------------------------------------------
export function buildBrownstone({ w = 6, d = 8, floors = 3, stone = 0x8a5a42, top = 'cornice', sides = [] } = {}) {
  const g = new THREE.Group();
  const base = 1.0; // verhoogde begane grond (souterrain eronder)
  const fh = 3.1;
  const H = base + floors * fh;
  texturedBlock(g, 'stone', stone, w, H, d, 0, 0, -d / 2, ['front', 'back', ...sides]);
  box(g, w + 0.06, base, d + 0.06, makeToonMat(new THREE.Color(stone).offsetHSL(0, 0, -0.08).getHex()), 0, base / 2, -d / 2);
  const doorX = w / 2 - 1.2;
  // stoep-trapje naar de voordeur, met leuningen
  const steps = 5;
  for (let k = 0; k < steps; k++) box(g, 1.5, base / steps, 0.28, stoneBaseMat, doorX, (base / steps) * (k + 0.5), 0.28 * (steps - k) - 0.1, 0.01);
  [-0.8, 0.8].forEach((sx) => {
    const rail = createOutlinedMesh(new THREE.BoxGeometry(0.05, 0.05, 1.6), ironMat, 0.005, false);
    rail.position.set(doorX + sx, base * 0.5 + 0.85, 0.7);
    rail.rotation.x = Math.atan2(base, 1.4);
    g.add(rail);
    box(g, 0.06, 0.95, 0.06, ironMat, doorX + sx, 0.47, 1.35, 0.005);
  });
  door(g, doorX, base, 0.02, 1.1, 2.4, doorGreenMat, { transom: true });
  box(g, 1.7, 0.16, 0.5, creamMat, doorX, base + 2.95, 0.25, 0.01);
  // souterrainraampje en erker over twee lagen
  windowUnit(g, -w / 2 + 1.5, 0.65, 0.02, 1.2, 0.6, { sill: false });
  const bayW = Math.min(2.6, w - 3.2);
  const bx = -w / 2 + 0.3 + bayW / 2 + 0.2;
  box(g, bayW + 0.3, 2 * fh - 0.2, 0.6, makeToonMat(new THREE.Color(stone).offsetHSL(0, 0, 0.05).getHex()), bx, base + fh - 0.05, 0.3);
  for (let f = 0; f < 2; f++) windowUnit(g, bx, base + f * fh + 1.6, 0.6, bayW - 0.5, 1.5, { cross: true });
  box(g, bayW + 0.5, 0.2, 0.8, creamMat, bx, base + 2 * fh - 0.1, 0.35, 0.01);
  for (let f = 1; f < floors; f++) windowUnit(g, doorX, base + f * fh + 1.6, 0.02, 1.1, 1.5);
  for (let f = 2; f < floors; f++) windowUnit(g, bx, base + f * fh + 1.6, 0.02, 1.1, 1.5);
  sides.forEach((sd) => {
    const hold = new THREE.Group();
    hold.position.set(sd === 'left' ? -w / 2 : w / 2, 0, -d / 2);
    hold.rotation.y = sd === 'left' ? -Math.PI / 2 : Math.PI / 2;
    g.add(hold);
    for (let f = 0; f < floors; f++) [-1, 1].forEach((k) => windowUnit(hold, k * d * 0.22, base + f * fh + 1.6, 0.02, 1.0, 1.5));
  });
  let extra = 0;
  if (top === 'mansard') {
    // mansardedakje met twee dakkapellen
    const geo = new THREE.CylinderGeometry(Math.SQRT1_2 * 0.82, Math.SQRT1_2, 1, 4, 1);
    geo.rotateY(Math.PI / 4);
    geo.scale(w + 0.2, 2.2, d + 0.2);
    const m = createOutlinedMesh(geo, roofGreyMat, 0.04, false);
    m.position.set(0, H + 1.1, -d / 2);
    g.add(m);
    [-1, 1].forEach((s) => {
      box(g, 0.9, 1.1, 0.8, creamMat, s * w * 0.22, H + 1.0, 0.0, 0.01);
      windowUnit(g, s * w * 0.22, H + 1.0, 0.42, 0.55, 0.7, { sill: false, cross: false });
    });
    extra = 2.2;
  } else {
    cornice(g, w, H + 0.5, 0, CREAM, { depth: 0.55, h: 0.45 });
    box(g, w, 0.5, d, makeToonMat(stone), 0, H + 0.25, -d / 2);
    extra = 0.5;
  }
  g.userData.height = H + extra;
  g.userData.look = { h: +H.toFixed(1), wall: stone, top }; // gevelhoogte (zonder dak)
  g.userData.addBack = () => backFacade(g, { w, d, doorY: base, rows: Array.from({ length: floors }, (_, f) => base + f * fh + 1.6) });
  declareScale(g, { kind: 'home', floors, door: 2.4, doorW: 1.1, window: 1.5, ground: fh, floor: fh });
  return tagMap(g, 'home');
}

// ---------------------------------------------------------
// WONEN B: appartementengebouw met brandtrap. Vier lagen baksteen, ramen in een raster, een zwarte brandtrap
// (bordessen met hekjes en schuine trappen) langs de gevel, een entree met luifel en de naam erboven, een houten
// watertoren op het dak.
// ---------------------------------------------------------
export function buildApartmentB({ w = 12, d = 9, floors = 4, brick = 0xb86a4b, label = 'MAPLE COURT', sides = [], escape = 'right' } = {}) {
  const g = new THREE.Group();
  const fh = 3.2;
  const H = 1.0 + floors * fh;
  texturedBlock(g, 'brick', brick, w, H, d, 0, 0, -d / 2, ['front', 'back', ...sides]);
  plinth(g, w, d, 1.0, darkStoneMat);
  const n = Math.max(2, Math.round(w / 2.6));
  [0, 1].forEach((back) => {
    const hold = new THREE.Group();
    if (back) { hold.position.z = -d; hold.rotation.y = Math.PI; }
    g.add(hold);
    for (let f = 0; f < floors; f++) for (let k = 0; k < n; k++) {
      const x = -w / 2 + (w * (k + 0.5)) / n;
      if (!back && f === 0 && k === Math.floor(n / 2)) continue; // entree
      windowUnit(hold, x, 1.0 + f * fh + 1.6, 0.02, 1.05, 1.5);
    }
  });
  sides.forEach((sd) => {
    const hold = new THREE.Group();
    hold.position.set(sd === 'left' ? -w / 2 : w / 2, 0, -d / 2);
    hold.rotation.y = sd === 'left' ? -Math.PI / 2 : Math.PI / 2;
    g.add(hold);
    const m = Math.max(2, Math.round(d / 2.8));
    for (let f = 0; f < floors; f++) for (let k = 0; k < m; k++) windowUnit(hold, -d / 2 + (d * (k + 0.5)) / m, 1.0 + f * fh + 1.6, 0.02, 1.0, 1.5);
  });
  // entree met luifel en naam
  const ex = -w / 2 + (w * (Math.floor(n / 2) + 0.5)) / n;
  door(g, ex, 0.0, 0.02, 1.4, 2.4, doorGreenMat, { transom: true });
  box(g, 2.4, 0.18, 1.3, makeToonMat(0x2f4a3a), ex, 3.0, 0.65, 0.012);
  [-1.05, 1.05].forEach((s) => box(g, 0.06, 3.0, 0.06, ironMat, ex + s, 1.5, 1.22, 0.005));
  nameBoard(g, label, ex, 3.55, 0.04, Math.min(4.2, w * 0.4), 0.5, '#2f4a3a', '#f7ead9');
  // brandtrap langs de gevel (vanaf de eerste verdieping): bordessen met hekjes, schuine trappen ertussen
  const fx = (escape === 'right' ? 1 : -1) * (w / 2 - 2.0);
  for (let f = 1; f < floors; f++) {
    const y = 1.0 + f * fh;
    box(g, 3.2, 0.06, 1.1, ironMat, fx, y, 0.55, 0.006);
    box(g, 3.2, 0.05, 0.05, ironMat, fx, y + 1.0, 1.08, 0.004);
    for (let j = 0; j <= 8; j++) box(g, 0.03, 1.0, 0.03, ironMat, fx - 1.6 + j * 0.4, y + 0.5, 1.08, 0.003);
    if (f < floors - 1 || f === 1) {
      const st = createOutlinedMesh(new THREE.BoxGeometry(0.6, 0.05, Math.hypot(2.4, fh)), ironMat, 0.005, false);
      st.rotation.order = 'YXZ';
      st.rotation.y = Math.PI / 2;
      st.rotation.x = -Math.atan2(fh, 2.4);
      st.position.set(fx + (f % 2 ? 0.2 : -0.2), y - fh / 2, 0.75);
      if (f > 1) g.add(st);
    }
  }
  // laatste ladder naar beneden (opgetrokken)
  box(g, 0.5, 2.0, 0.04, ironMat, fx + 1.1, 1.0 + fh - 1.1, 1.0, 0.004);
  cornice(g, w, H + 0.5, 0, CREAM, { depth: 0.55, h: 0.45 });
  box(g, w, 0.5, d, makeToonMat(brick), 0, H + 0.25, -d / 2);
  // houten watertoren op het dak
  const wx = -w * 0.2;
  const wz = -d * 0.6;
  const y0 = H + 0.5;
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz]) => box(g, 0.14, 2.0, 0.14, makeToonMat(0x5a3a24), wx + sx * 0.75, y0 + 1.0, wz + sz * 0.75, 0.01));
  cyl(g, 1.15, 1.15, 2.0, 12, makeToonMat(0x8a5a32), wx, y0 + 3.0, wz);
  [0.4, 1.2, 1.8].forEach((dy) => cyl(g, 1.19, 1.19, 0.08, 12, ironMat, wx, y0 + 2.0 + dy, wz, 0.006));
  const roof = createOutlinedMesh(new THREE.ConeGeometry(1.35, 0.85, 12), makeToonMat(0x5a3a24), 0.022, false);
  roof.position.set(wx, y0 + 4.42, wz);
  g.add(roof);
  g.userData.height = y0 + 4.9;
  g.userData.look = { h: +(H + 0.5).toFixed(1), wall: brick, top: 'water' };
  declareScale(g, { kind: 'home', floors, door: 2.4, doorW: 1.4, window: 1.5, ground: fh, floor: fh });
  return tagMap(g, 'home');
}

// ---------------------------------------------------------
// OUD LOFTGEBOUW: een oud pakhuis van vier lagen in donkere baksteen dat nu woningen heeft. Grote stalen ramen
// met kleine ruitjes, een geschilderde naam in een band bovenaan, een gemetselde kroonlijst en een houten
// watertoren op het dak.
// ---------------------------------------------------------
export function buildLoft({ w = 18, d = 7, floors = 4, brick = 0x7a3a28, label = 'MILL LOFTS', sides = [] } = {}) {
  const g = new THREE.Group();
  const fh = 3.3;
  const BASE = 1.2; // stenen voet: begane grond 1,2 + 3,3 = 4,5 m (hoge fabrieksvloer, binnen de stadsband 3,6-4,6)
  const H = BASE + floors * fh;
  texturedBlock(g, 'brick', brick, w, H, d, 0, 0, -d / 2, ['front', 'back', ...sides]);
  plinth(g, w, d, BASE, darkStoneMat);
  const lead = makeToonMat(0x2a2a2a);
  const n = Math.max(2, Math.round(w / 3.4));
  const steelWindow = (hold, x, y, ww, hh) => {
    box(hold, ww + 0.3, hh + 0.3, 0.06, makeToonMat(0x5a2a1a), x, y, 0.03, 0.008);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(ww, hh), warmWindowMat);
    gl.position.set(x, y, 0.07);
    addFrameOutline(gl);
    hold.add(gl);
    houseWindows.push({ mesh: gl, timer: Math.random() * 10 });
    for (let k = 1; k < 4; k++) box(hold, 0.04, hh, 0.03, lead, x - ww / 2 + (ww * k) / 4, y, 0.09, 0.003);
    for (let k = 1; k < 3; k++) box(hold, ww, 0.04, 0.03, lead, x, y - hh / 2 + (hh * k) / 3, 0.09, 0.003);
    box(hold, ww + 0.4, 0.12, 0.2, stoneBaseMat, x, y - hh / 2 - 0.16, 0.1, 0.006);
  };
  [0, 1].forEach((back) => {
    const hold = new THREE.Group();
    if (back) { hold.position.z = -d; hold.rotation.y = Math.PI; }
    g.add(hold);
    for (let f = 0; f < floors; f++) for (let k = 0; k < n; k++) {
      const x = -w / 2 + (w * (k + 0.5)) / n;
      if (!back && f === 0 && k === Math.floor(n / 2)) continue;
      steelWindow(hold, x, BASE + f * fh + 1.7, Math.min(2.4, w / n - 1.0), 2.0);
    }
  });
  sides.forEach((sd) => {
    const hold = new THREE.Group();
    hold.position.set(sd === 'left' ? -w / 2 : w / 2, 0, -d / 2);
    hold.rotation.y = sd === 'left' ? -Math.PI / 2 : Math.PI / 2;
    g.add(hold);
    for (let f = 0; f < floors; f++) [-1, 1].forEach((k) => steelWindow(hold, k * d * 0.22, BASE + f * fh + 1.7, 1.6, 2.0));
  });
  // entree in het midden met een stalen luifel
  const ex = -w / 2 + (w * (Math.floor(n / 2) + 0.5)) / n;
  door(g, ex, 0, 0.02, 1.6, 2.7, makeToonMat(0x2f3638), { transom: true });
  box(g, 2.6, 0.14, 1.1, makeToonMat(0x2f3638), ex, 3.15, 0.55, 0.01);
  // geschilderde naam in een band onder de kroonlijst
  nameBoard(g, label, 0, H - 0.55, 0.02, Math.min(w - 2, 9), 0.75, '#5a2a1a', '#f7ead9');
  // gemetselde kroonlijst (getrapte lagen baksteen)
  const bm = makeToonMat(new THREE.Color(brick).offsetHSL(0, 0, -0.05).getHex());
  box(g, w + 0.2, 0.25, d + 0.2, bm, 0, H + 0.12, -d / 2, 0.012);
  box(g, w + 0.4, 0.2, d + 0.4, bm, 0, H + 0.35, -d / 2, 0.012);
  // houten watertoren
  const wx = w * 0.28;
  const wz = -d * 0.55;
  const y0 = H + 0.45;
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz]) => box(g, 0.14, 2.0, 0.14, makeToonMat(0x5a3a24), wx + sx * 0.75, y0 + 1.0, wz + sz * 0.75, 0.01));
  cyl(g, 1.15, 1.15, 2.0, 12, makeToonMat(0x8a5a32), wx, y0 + 3.0, wz);
  [0.4, 1.2, 1.8].forEach((dy) => cyl(g, 1.19, 1.19, 0.08, 12, ironMat, wx, y0 + 2.0 + dy, wz, 0.006));
  const roof = createOutlinedMesh(new THREE.ConeGeometry(1.35, 0.85, 12), makeToonMat(0x5a3a24), 0.022, false);
  roof.position.set(wx, y0 + 4.42, wz);
  g.add(roof);
  g.userData.height = y0 + 4.9;
  g.userData.look = { h: +(H + 0.45).toFixed(1), wall: brick, top: 'water' };
  declareScale(g, { kind: 'work', floors, door: 2.7, doorW: 1.6, window: 2.0, ground: BASE + fh, floor: fh, exception: { window: 'loftramen', ground: 'hoge fabrieksvloer' } });
  return tagMap(g, 'home');
}

export { SHOP_TYPES };
