// =========================================================
// WONEN AAN ELM STREET (herziening december 2026, gekozen WC2; zie CLAUDE.md, Downtown)
// Oude bakstenen rijtjeshuizen van 2 lagen, alle voordeuren aan de stoep (geen stoeptrapjes). Buren verschillen in
// de kop (puntgevel, kroonlijst, borstwering, mansarde), de entree (stenen portiek met lantaarn, twee treden met een
// afdakje, een gedeelde diepe portiek bij een twee-onder-een-kap) en de ramen (erker, breed raam, zwarte of crème
// kozijnen). Midden in de rij ELM COURT: 3 lagen, natuursteen, donkere baksteen, brons, inspringende balkons.
// Woonmaat (core/scale.js): verdieping 3,0 m, deur 2,2 x 1,05 m, ramen 1,35 m.
// Bouwen zoals downtown-kit.js: voorgevel naar +z, oorsprong midden onder de voorgevel, het huis loopt naar -z.
// =========================================================
import * as THREE from 'three';
import { createOutlinedMesh, makeToonMat, outlineFor } from '../core/scene-setup.js';
import { tagMap } from '../core/map-tags.js';
import { declareScale, BUILDING_KINDS } from '../core/scale.js';
import { getShopSignTexture } from './town-center.js';
import { CREAM, box, texturedBlock, facadePlane, windowUnit, door, cornice, creamMat, stoneBaseMat, ironMat, roofGreyMat, backFacade } from './downtown-kit.js';
import { STEEL, BRONZE } from './downtown-shops.js';
import { dressRoof, roofSeed } from './roof-kit.js';

const ol = (w, h, d) => outlineFor(Math.cbrt(Math.max(w, 0.02) * Math.max(h, 0.02) * Math.max(d, 0.02)));
const HOME = BUILDING_KINDS.home;
const FH = HOME.floor; // 3,0
const DOOR_H = HOME.door[0]; // 2,2
const DOOR_W = 1.05;
const WIN_H = 1.35;
const STONE = 0xcdbb9c;
const stoneMat = makeToonMat(STONE);
const darkDoorMat = makeToonMat(0x2f3a30);
const redDoorMat = makeToonMat(0x7a2e24);
const blueDoorMat = makeToonMat(0x2c3e5c);
const recessMat = makeToonMat(0x3e322a);
const bronzeMat = makeToonMat(BRONZE);
const lampGlow = new THREE.MeshBasicMaterial({ color: 0xffe2a8 });
const SIGN_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };

// wandlantaarntje naast een deur
function sconce(g, x, y, z) {
  box(g, 0.08, 0.3, 0.12, ironMat, x, y + 0.05, z + 0.06, 0.006);
  box(g, 0.22, 0.32, 0.22, ironMat, x, y - 0.05, z + 0.2, 0.008);
  box(g, 0.15, 0.22, 0.16, lampGlow, x, y - 0.05, z + 0.2);
}
const winY = (base, f) => base + f * FH + HOME.sill + WIN_H / 2;

// ---------------------------------------------------------
// Rijtjeshuis
//   w, d       breedte en diepte
//   brick      kleur van de baksteen
//   entry      'portico' (stenen omlijsting met lantaarn), 'step' (twee treden en een afdakje), 'recess' (gedeelde
//              diepe portiek met twee voordeuren: twee-onder-een-kap, breed huis)
//   top        'gable' (puntgevel), 'cornice' (kroonlijst), 'parapet' (borstwering), 'mansard'
//   front      'bay' (erker over twee lagen), 'wide' (breed raam), 'plain'
//   frame      kleur van de kozijnen (CREAM of STEEL)
//   doorSide   'l' of 'r'
//   sides      zichtbare zijgevels
// ---------------------------------------------------------
export function buildRowHouse({ w, d, brick = 0xa8432f, wall = 'brick', entry = 'portico', top = 'cornice', front = 'plain', frame = CREAM, doorSide = 'l', sides = [], doorColor = 'green' }) {
  const g = new THREE.Group();
  const base = entry === 'step' ? 0.4 : 0.15;
  const floors = 2;
  const H = base + floors * FH + 0.2;
  const dm = doorColor === 'red' ? redDoorMat : doorColor === 'blue' ? blueDoorMat : darkDoorMat;
  texturedBlock(g, wall, brick, w, H, d, 0, 0, -d / 2, ['front', ...sides]);
  box(g, w + 0.04, 0.45, 0.1, stoneMat, 0, 0.225, 0.03); // stenen plint
  const dx = entry === 'recess' ? 0 : (doorSide === 'l' ? -w / 2 + 1.15 : w / 2 - 1.15);
  const bx = doorSide === 'l' ? w / 2 - 1.85 : -w / 2 + 1.85;

  // ---- entree ----
  if (entry === 'portico') {
    box(g, 1.9, 3.1, 0.3, stoneMat, dx, 1.55, 0.15);
    box(g, 2.1, 0.25, 0.42, creamMat, dx, 3.22, 0.2);
    door(g, dx, base, 0.3, DOOR_W, DOOR_H, dm, { glass: false, transom: false });
    windowUnit(g, dx, base + DOOR_H + 0.33, 0.3, DOOR_W, 0.32, { frame: CREAM, sill: false, cross: false, lit: true });
    sconce(g, dx + (doorSide === 'l' ? 1.2 : -1.2), 2.3, 0);
  } else if (entry === 'step') {
    box(g, 1.7, 0.2, 0.75, stoneBaseMat, dx, 0.1, 0.37, 0.01);
    box(g, 1.5, 0.2, 0.4, stoneBaseMat, dx, 0.3, 0.2, 0.01);
    door(g, dx, base, 0.02, DOOR_W, DOOR_H, dm, { glass: true, transom: true });
    // afdakje op twee consoles
    box(g, 1.9, 0.16, 0.95, makeToonMat(frame), dx, base + DOOR_H + 0.75, 0.47);
    [-0.8, 0.8].forEach((s) => box(g, 0.12, 0.45, 0.5, makeToonMat(frame), dx + s, base + DOOR_H + 0.45, 0.25, 0.006));
  } else {
    // gedeelde diepe portiek: een donkere nis met twee voordeuren, een stenen latei erboven
    box(g, 2.6, 2.9, 0.06, recessMat, 0, 1.45, 0.01);
    [-0.62, 0.62].forEach((s, i) => door(g, s, 0.1, 0.04, 1.0, DOOR_H, i ? redDoorMat : dm, { glass: false }));
    box(g, 2.9, 0.35, 0.36, creamMat, 0, 3.07, 0.16);
    [-1.4, 1.4].forEach((s) => box(g, 0.2, 2.9, 0.3, stoneMat, s, 1.45, 0.12));
    box(g, 2.6, 0.1, 0.6, stoneMat, 0, 0.05, 0.3);
  }
  // ---- ramen ----
  const wf = frame;
  if (entry === 'recess') {
    for (let f = 0; f < floors; f++) [-w / 2 + 1.0, w / 2 - 1.0].forEach((x) => windowUnit(g, x, winY(base, f), 0.0, 1.0, WIN_H, { frame: wf }));
    windowUnit(g, 0, winY(base, 1), 0.0, 1.2, WIN_H, { frame: wf });
  } else {
    if (front === 'bay') {
      const bw = Math.min(2.6, w - 3.0);
      const wallTint = makeToonMat(new THREE.Color(brick).offsetHSL(0, 0, 0.04).getHex());
      box(g, bw, 2 * FH - 0.4, 0.6, wallTint, bx, base + FH - 0.2 + 0.1, 0.3);
      for (let f = 0; f < floors; f++) windowUnit(g, bx, winY(base, f), 0.6, bw - 0.55, WIN_H, { frame: wf });
      box(g, bw + 0.3, 0.2, 0.8, makeToonMat(wf === STEEL ? CREAM : wf), bx, base + 2 * FH - 0.1, 0.35, 0.01);
      box(g, bw + 0.1, 0.25, 0.7, stoneMat, bx, 0.125, 0.3);
    } else if (front === 'wide') {
      for (let f = 0; f < floors; f++) windowUnit(g, bx, winY(base, f), 0.0, 2.0, WIN_H, { frame: wf });
    } else {
      for (let f = 0; f < floors; f++) windowUnit(g, bx, winY(base, f), 0.0, 1.0, WIN_H, { frame: wf });
    }
    windowUnit(g, dx, winY(base, 1), 0.0, 1.0, WIN_H, { frame: wf });
  }
  // stenen lateien boven de ramen op de verdieping (alleen bij crème kozijnen: oude stijl)
  if (wf === CREAM && front !== 'bay') box(g, front === 'wide' ? 2.5 : 1.4, 0.2, 0.12, stoneMat, bx, winY(base, 1) + WIN_H / 2 + 0.25, 0.06);
  // zijgevels: een raam per laag
  sides.forEach((sd) => {
    const hold = new THREE.Group();
    hold.position.set(sd === 'left' ? -w / 2 : w / 2, 0, -d / 2);
    hold.rotation.y = sd === 'left' ? -Math.PI / 2 : Math.PI / 2;
    g.add(hold);
    for (let f = 0; f < floors; f++) [-1, 1].forEach((k) => windowUnit(hold, k * d * 0.22, winY(base, f), 0.02, 1.0, WIN_H, { frame: wf }));
  });

  // ---- kop ----
  let extra = 0;
  const brickMat = makeToonMat(brick);
  if (top === 'cornice') {
    cornice(g, w, H + 0.45, 0, CREAM, { depth: 0.5, h: 0.4 });
    box(g, w, 0.45, d, brickMat, 0, H + 0.225, -d / 2);
    extra = 0.45;
  } else if (top === 'parapet') {
    box(g, w, 0.7, d, brickMat, 0, H + 0.35, -d / 2);
    facadePlane(g, wall, brick, w, 0.7, 0, H, 0.012);
    box(g, w + 0.16, 0.16, 0.5, stoneMat, 0, H + 0.78, -0.1);
    box(g, w, 0.16, 0.1, stoneMat, 0, H - 0.05, 0.05);
    extra = 0.86;
  } else if (top === 'mansard') {
    box(g, w + 0.16, 0.25, 0.4, creamMat, 0, H + 0.125, -0.1);
    const geo = new THREE.CylinderGeometry(Math.SQRT1_2 * 0.8, Math.SQRT1_2, 1, 4, 1);
    geo.rotateY(Math.PI / 4);
    geo.scale(w + 0.1, 1.8, d + 0.1);
    const m = createOutlinedMesh(geo, roofGreyMat, 0.04, false);
    m.position.set(0, H + 0.25 + 0.9, -d / 2);
    g.add(m);
    const kx = front === 'bay' || front === 'wide' ? [bx] : [dx, bx];
    kx.forEach((x) => {
      box(g, 1.0, 1.1, 0.8, creamMat, x, H + 1.05, -0.15, 0.01);
      windowUnit(g, x, H + 1.05, 0.26, 0.6, 0.7, { sill: false, cross: false, frame: CREAM });
    });
    extra = 2.05;
  } else {
    // puntgevel naar de straat: zadeldak met de nok van voor naar achter, een zoldervenstertje in de punt
    const rise = Math.min(2.4, w * 0.38);
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2 - 0.25, 0);
    sh.lineTo(0, rise + 0.15);
    sh.lineTo(w / 2 + 0.25, 0);
    sh.closePath();
    const rg = new THREE.ExtrudeGeometry(sh, { depth: d + 0.3, bevelEnabled: false });
    const roof = createOutlinedMesh(rg, roofGreyMat, ol(w, rise, d), false);
    roof.position.set(0, H, -d - 0.05);
    g.add(roof);
    const gs = new THREE.Shape();
    gs.moveTo(-w / 2 + 0.05, 0);
    gs.lineTo(0, rise - 0.12);
    gs.lineTo(w / 2 - 0.05, 0);
    gs.closePath();
    const gable = createOutlinedMesh(new THREE.ExtrudeGeometry(gs, { depth: 0.12, bevelEnabled: false }), brickMat, 0.02, false);
    gable.position.set(0, H, 0.2);
    g.add(gable);
    box(g, w + 0.1, 0.18, 0.3, creamMat, 0, H + 0.05, 0.25);
    windowUnit(g, 0, H + rise * 0.38, 0.34, 0.6, 0.75, { frame: CREAM, sill: false, cross: false });
    extra = rise + 0.15;
  }

  // ---- dak (roof-kit.js): schoorstenen, schotel, zonnepanelen; bij een puntgevel of mansarde alleen een schoorsteen ----
  const rs = roofSeed('home', w, d, brick, top, entry, front, wall);
  if (top === 'gable') dressRoof(g, { x0: -w / 2, x1: w / 2, z0: 0, z1: -d, y: H + extra, kind: 'gable', seed: rs, wallHex: brick });
  else if (top === 'mansard') {
    const tw = 0.4 * (w + 0.1) - 0.1;
    const td = 0.4 * (d + 0.1) - 0.1;
    dressRoof(g, { x0: -tw, x1: tw, z0: -d / 2 + td + 1.5, z1: -d / 2 - td, y: H + 2.05, kind: 'mansard', seed: rs, wallHex: brick });
  } else dressRoof(g, { x0: -w / 2 + 0.3, x1: w / 2 - 0.3, z0: -0.4, z1: -d + 0.3, y: H + (top === 'parapet' ? 0.7 : 0.45), kind: 'home', seed: rs, wallHex: brick });
  g.userData.height = H + extra;
  g.userData.look = { h: +H.toFixed(1), wall: brick, top, entry, front, material: wall };
  g.userData.addBack = () => backFacade(g, { w, d, doorY: 0, rows: [winY(base, 0), winY(base, 1)] });
  declareScale(g, { kind: 'home', floors, door: DOOR_H, doorW: entry === 'recess' ? 1.0 : DOOR_W, window: WIN_H, ground: FH, floor: FH });
  return tagMap(g, 'home');
}

// ---------------------------------------------------------
// ELM COURT: nieuw appartementengebouw van 3 lagen. Natuursteen op de begane grond, donkere baksteen erboven,
// bronzen kozijnen, inspringende balkons aan beide kanten, de entree in het midden met de naam erboven.
// ---------------------------------------------------------
export function buildElmCourt({ w = 11, d = 9, sides = [] }) {
  const g = new THREE.Group();
  const floors = 3;
  const base = 0.15;
  const H = base + floors * FH + 0.4;
  const H2 = base + 2 * FH + 0.2; // de derde laag ligt terug (camera in de bochten): van de straat oogt het als 2 lagen
  const SB = Math.min(3.0, d * 0.4);
  const BRICK = 0x5e4637;
  texturedBlock(g, 'brick', BRICK, w, H2, d, 0, 0, -d / 2, sides);
  facadePlane(g, 'stone', STONE, w, base + FH + 0.1, 0, 0, 0.012);
  facadePlane(g, 'brick', BRICK, w, H2 - base - FH - 0.1, 0, base + FH + 0.1, 0.012);
  box(g, w + 0.05, 0.12, 0.25, stoneMat, 0, base + FH + 0.1, 0.1);
  // entree: dubbele bronzen deur onder een stenen band met de naam
  const ew = 2.2;
  box(g, ew + 0.2, DOOR_H + 0.12, 0.1, bronzeMat, 0, base + (DOOR_H + 0.12) / 2, 0.04);
  [-1, 1].forEach((s) => {
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(ew / 2 - 0.2, DOOR_H - 0.25), new THREE.MeshBasicMaterial({ color: 0x8fb4c4 }));
    gl.position.set(s * ew / 4, base + DOOR_H / 2 + 0.03, 0.1);
    g.add(gl);
  });
  box(g, 0.05, DOOR_H, 0.06, bronzeMat, 0, base + DOOR_H / 2, 0.11, 0.005);
  box(g, 3.1, 0.56, 0.08, makeToonMat(0x3a3330), 0, base + DOOR_H + 0.48, 0.04);
  const nm = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.42), new THREE.MeshBasicMaterial({ map: getShopSignTexture({ label: 'ELM COURT', bg: '#3a3330', fg: '#e8c27a', aspect: 2.8 / 0.42 }), ...SIGN_OPTS }));
  nm.position.set(0, base + DOOR_H + 0.48, 0.09);
  g.add(nm);
  [-1.55, 1.55].forEach((x) => sconce(g, x, 2.3, 0));
  // begane grond: brede bronzen ramen aan weerszijden
  const side = (w - ew) / 2;
  [-1, 1].forEach((s) => {
    const n = Math.max(1, Math.round((side - 0.6) / 2.2));
    for (let k = 0; k < n; k++) {
      const x = s * (ew / 2 + 0.3 + ((side - 0.6) * (k + 0.5)) / n);
      windowUnit(g, x, winY(base, 0), 0.0, 1.5, WIN_H, { frame: BRONZE, cross: false });
    }
  });
  // verdiepingen: aan beide kanten een inspringend balkon (donkere nis, glazen pui, bronzen hek), in het midden een raam
  const bw = Math.min(4.0, side - 0.8);
  for (let f = 1; f < 2; f++) {
    const y0 = base + f * FH + 0.1;
    [-1, 1].forEach((s) => {
      const x = s * (w / 2 - 0.6 - bw / 2);
      box(g, bw, 2.6, 0.06, recessMat, x, y0 + 1.3, 0.01);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(bw - 0.6, 2.2), new THREE.MeshBasicMaterial({ color: 0x9fc8d9 }));
      gl.position.set(x, y0 + 1.25, 0.05);
      g.add(gl);
      box(g, 0.06, 2.2, 0.06, bronzeMat, x, y0 + 1.25, 0.07, 0.005);
      box(g, bw + 0.1, 0.12, 0.7, stoneMat, x, y0 + 0.06, 0.3); // vloer
      box(g, bw + 0.1, 0.06, 0.06, bronzeMat, x, y0 + 1.05, 0.62, 0.005); // hek
      for (let k = 0; k <= Math.round(bw / 0.5); k++) box(g, 0.03, 0.95, 0.03, bronzeMat, x - bw / 2 + (bw * k) / Math.round(bw / 0.5), y0 + 0.55, 0.62, 0.003);
    });
    windowUnit(g, 0, winY(base, f), 0.0, 1.2, WIN_H + 0.2, { frame: BRONZE, cross: false });
  }
  box(g, w + 0.1, 0.3, d + 0.1, makeToonMat(0x3a3330), 0, H2 + 0.15, -d / 2);
  // teruggelegde bovenste laag van donkere baksteen met glazen schuifpuien naar het dakterras, bronzen reling langs de gevel
  const ty = H2 + 0.3;
  const th = H - H2 - 0.3;
  const td = d - SB;
  texturedBlock(g, 'brick', BRICK, w - 0.6, th, td, 0, ty, -SB - td / 2, ['front']);
  [-1, 0, 1].forEach((k) => {
    const x = k * (w / 3);
    box(g, 2.3, 2.3, 0.08, bronzeMat, x, ty + 1.25, -SB + 0.03, 0.006);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1), new THREE.MeshBasicMaterial({ color: 0x9fc8d9 }));
    gl.position.set(x, ty + 1.25, -SB + 0.08);
    g.add(gl);
    box(g, 0.05, 2.1, 0.05, bronzeMat, x, ty + 1.25, -SB + 0.1, 0.004);
  });
  box(g, w - 0.4, 0.25, td + 0.2, makeToonMat(0x3a3330), 0, ty + th + 0.12, -SB - td / 2);
  box(g, w - 0.3, 0.05, 0.05, bronzeMat, 0, ty + 1.0, -0.25, 0.004);
  for (let k = 0; k <= 12; k++) box(g, 0.03, 1.0, 0.03, bronzeMat, -w / 2 + 0.15 + ((w - 0.3) * k) / 12, ty + 0.5, -0.25, 0.003);
  [-w / 2 + 0.9, w / 2 - 0.9].forEach((x) => box(g, 0.8, 0.5, 0.8, makeToonMat(0x4a4038), x, ty + 0.25, -1.2, 0.008));
  dressRoof(g, { x0: -w / 2 + 0.5, x1: w / 2 - 0.5, z0: -SB + 1.0, z1: -d + 0.2, y: ty + th + 0.245, kind: 'new', seed: roofSeed('elmcourt', w, d), wallHex: BRICK });
  g.userData.height = H + 0.3;
  g.userData.look = { h: +H.toFixed(1), wall: BRICK, top: 'new', entry: 'lobby', front: 'balcony' };
  g.userData.addBack = () => backFacade(g, { w, d, doorY: 0, rows: [winY(base, 0), winY(base, 1), winY(base, 2)] });
  declareScale(g, { kind: 'home', floors, door: DOOR_H, doorW: ew, window: WIN_H, ground: FH, floor: FH });
  return tagMap(g, 'home');
}

// ---------------------------------------------------------
// Een rij aan Elm Street samenstellen: breedte W, diepte d. Het patroon wisselt kop, entree, raam en steen zodat
// buren altijd verschillen; court = breedte van ELM COURT in het midden (0 = geen).
// Geeft [{ w, build(sides) }] van links naar rechts (lokaal, gezien vanaf de straat).
// ---------------------------------------------------------
const ROW_PATTERN = [
  { w: 5.6, brick: 0xb5543a, entry: 'portico', top: 'gable', front: 'plain', frame: CREAM, doorSide: 'l', doorColor: 'green' },
  { w: 6.0, brick: 0x9fb4c4, wall: 'siding', entry: 'step', top: 'cornice', front: 'bay', frame: CREAM, doorSide: 'r', doorColor: 'red' },
  { w: 7.2, brick: 0x9a4430, entry: 'recess', top: 'parapet', front: 'plain', frame: CREAM, doorColor: 'green' },
  { w: 5.4, brick: 0x7a4a35, entry: 'step', top: 'mansard', front: 'plain', frame: CREAM, doorSide: 'r', doorColor: 'red' },
  { w: 5.8, brick: 0xe8dcc0, wall: 'stucco', entry: 'portico', top: 'cornice', front: 'wide', frame: STEEL, doorSide: 'l', doorColor: 'green' },
  { w: 6.0, brick: 0x8a5a42, entry: 'step', top: 'gable', front: 'bay', frame: CREAM, doorSide: 'l', doorColor: 'blue' },
  { w: 5.6, brick: 0xf2ede2, wall: 'siding', entry: 'portico', top: 'parapet', front: 'plain', frame: STEEL, doorSide: 'r', doorColor: 'blue' },
  { w: 6.2, brick: 0x8fa58a, wall: 'siding', entry: 'step', top: 'mansard', front: 'wide', frame: CREAM, doorSide: 'l', doorColor: 'red' }
];
export function elmRow(W, d, { court = 0, start = 0, courtAt = 0.5 } = {}) {
  // huizen links en rechts van ELM COURT (of over de hele breedte), elke kant gevuld en geschaald op de breedte
  const fill = (width, offset) => {
    const out = [];
    let sum = 0;
    let i = offset;
    while (sum < width - 3.0) {
      const p = ROW_PATTERN[i % ROW_PATTERN.length];
      out.push(p);
      sum += p.w;
      i++;
    }
    const k = width / sum;
    return { items: out.map((p) => ({ ...p, w: p.w * k })), next: i };
  };
  if (!court) return fill(W, start).items.map((p) => ({ w: p.w, build: (sides) => buildRowHouse({ ...p, d, sides }) }));
  // courtAt: waar ELM COURT in de rij staat (0 = links, 1 = rechts); niet recht tegenover een zijstraat
  const left = (W - court) * courtAt;
  const a = fill(left, start);
  const b = fill(W - court - left, a.next);
  return [
    ...a.items.map((p) => ({ w: p.w, build: (sides) => buildRowHouse({ ...p, d, sides }) })),
    { w: court, build: (sides) => buildElmCourt({ w: court, d, sides }) },
    ...b.items.map((p) => ({ w: p.w, build: (sides) => buildRowHouse({ ...p, d, sides }) }))
  ];
}
