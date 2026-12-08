// =========================================================
// BUSINESS (herziening december 2026, gekozen BC2; zie CLAUDE.md, Downtown): oud en nieuw, niet lomp (slanke
// staande ramen, lichte lijsten, de massa opgeknipt), hooguit 4 lagen en de hoge panden midden in een blok.
//   - PINEWOOD HOTEL: hoofdpand van 4 lagen (~10 m, luifel, verticaal HOTEL-bord) en een lagere vleugel van 3 lagen
//     met de inrit van de ondergrondse garage (roldeur, P-bordje), zodat het als twee panden oogt
//   - CEDAR & PINE: nieuw kantoor van 3 lagen (natuursteen, donkere baksteen, brons) met dakterras en pergola
//   - LAKESIDE BANK: lichte steen met pilasters en hoge bronzen ramen, 2 hoge lagen (~9 m); op de begane grond aan
//     het uitgaansplein Starlight Cafe
// Werkmaat (core/scale.js). Bouwen zoals downtown-kit.js: voorgevel naar +z, oorsprong midden onder de voorgevel.
// =========================================================
import * as THREE from 'three';
import { makeToonMat, addFrameOutline, createOutlinedMesh } from '../core/scene-setup.js';
import { tagMap } from '../core/map-tags.js';
import { declareScale, floorHeights, BUILDING_KINDS, CLEARANCE } from '../core/scale.js';
import { houseWindows, warmWindowMat } from './town-kit.js';
import { getShopSignTexture } from './town-center.js';
import { logoSignTexture } from '../core/logos.js';
import { CREAM, box, cyl, texturedBlock, facadePlane, windowUnit, cornice, glassShopMat, backFacade } from './downtown-kit.js';
import { STEEL, BRONZE, shopFront, flatAwning } from './downtown-shops.js';
import { dressRoof, roofSeed } from './roof-kit.js';

const SIGN_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };
const W = BUILDING_KINDS.work;
const DOOR_H = W.door[0];
const WIN_H = 1.8;
const STONE = 0xcdbb9c;
const LIGHT_STONE = 0xe9dfcc;
const DARK_BRICK = 0x5e4637;
const steelMat = makeToonMat(STEEL);
const bronzeMat = makeToonMat(BRONZE);
const stoneMat = makeToonMat(STONE);
const lightStoneMat = makeToonMat(LIGHT_STONE);
const pilasterMat = makeToonMat(0xf1e9d8);
const copingMat = makeToonMat(0x3a3330);
const woodMat = makeToonMat(0x6a4a30);
const leafMat = makeToonMat(0x5f8f4a);
const potMat = makeToonMat(0x4a4038);
const doorGlassMat = new THREE.MeshBasicMaterial({ color: 0x8fb4c4 });
const signGlow = new THREE.MeshBasicMaterial({ color: 0xffe9a8 });

function sign(g, text, x, y, z, w, h, bg, fg, yaw = 0) {
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: getShopSignTexture({ label: text, bg, fg, aspect: w / h }), ...SIGN_OPTS }));
  p.position.set(x, y, z);
  p.rotation.y = yaw;
  g.add(p);
  return p;
}
function glass(g, w, h, x, y, z, mat = warmWindowMat, lit = true) {
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  gl.position.set(x, y, z);
  addFrameOutline(gl);
  g.add(gl);
  if (lit) houseWindows.push({ mesh: gl, timer: Math.random() * 10 });
  return gl;
}
// slank staand raam met stenen latei en vensterbank
function tallWindow(g, x, yc, z, { w = 1.0, h = WIN_H, frame = STEEL, lintel = STONE } = {}) {
  windowUnit(g, x, yc, z, w, h, { frame, cross: true });
  box(g, w + 0.5, 0.22, 0.14, makeToonMat(lintel), x, yc + h / 2 + 0.25, z + 0.07);
}
// zijgevel-houder (lokaal x langs de zijgevel)
function sideHold(g, sd, w, d) {
  const hold = new THREE.Group();
  hold.position.set(sd === 'left' ? -w / 2 : w / 2, 0, -d / 2);
  hold.rotation.y = sd === 'left' ? -Math.PI / 2 : Math.PI / 2;
  g.add(hold);
  return hold;
}

// ---------------------------------------------------------
// PINEWOOD HOTEL, hoofdpand: 4 lagen rode baksteen op een stenen voet, stenen banden, slanke ramen in vier assen,
// de entree in het midden onder een stalen luifel met de naam, aan de hoek een verticaal HOTEL-bord met lampjes.
// ---------------------------------------------------------
export function buildHotelMain({ w = 10, d = 7, sides = [], signSide = 'r' }) {
  const g = new THREE.Group();
  const floors = 4;
  const { ys, top: H } = floorHeights('work', floors);
  const BRICK = 0xa8432f;
  texturedBlock(g, 'brick', BRICK, w, H, d, 0, 0, -d / 2, ['front', 'left', 'right']);
  box(g, w + 0.06, 0.45, 0.12, stoneMat, 0, 0.225, 0.05);
  // banden boven de begane grond en onder de bovenste laag
  [ys[1], ys[3]].forEach((y) => box(g, w + 0.08, 0.18, 0.16, stoneMat, 0, y - 0.05, 0.07));
  // entree: dubbele stalen deur met glas en bovenlicht, ernaast twee grote ramen (lobby)
  box(g, 2.6, DOOR_H + 0.5, 0.1, steelMat, 0, (DOOR_H + 0.5) / 2, 0.12);
  [-0.6, 0.6].forEach((x) => glass(g, 1.0, DOOR_H - 0.2, x, DOOR_H / 2, 0.18, doorGlassMat, false));
  glass(g, 2.3, 0.35, 0, DOOR_H + 0.25, 0.18);
  [-1, 1].forEach((s) => {
    const x = s * (w / 2 - 1.9);
    box(g, 2.3, 2.9, 0.1, steelMat, x, 2.15, 0.12);
    glass(g, 2.1, 2.7, x, 2.15, 0.18, glassShopMat);
  });
  // luifel (marquee) met de naam aan voor- en zijkanten
  // het takje van het logo (gekozen H56) vóór de naam in de letters van het logo (Bodoni Moda), goud op zwart
  box(g, 3.8, 0.66, 2.0, steelMat, 0, 3.47, 1.0);
  const marq = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.58), new THREE.MeshBasicMaterial({ map: logoSignTexture('hotel', { lines: ['PINEWOOD HOTEL'], worldW: 3.6, worldH: 0.58, bg: '#1c1a19', fg: '#e3c77a', weight: 600, markScale: 2.2 }), ...SIGN_OPTS }));
  marq.position.set(0, 3.47, 2.015);
  g.add(marq);
  [-1, 1].forEach((s) => box(g, 0.04, 0.04, 2.0, steelMat, s * 1.6, 4.02, 0.5, 0.004));
  // verdiepingen: vier assen slanke ramen
  const n = 4;
  for (let f = 1; f < floors; f++) {
    for (let k = 0; k < n; k++) tallWindow(g, -w / 2 + 1.4 + ((w - 2.8) * k) / (n - 1), ys[f] + W.sill + WIN_H / 2, 0.0, { frame: CREAM });
    sides.forEach((sd) => {
      const hold = sideHold(g, sd, w, d);
      const m = Math.max(1, Math.round(d / 3.2));
      for (let k = 0; k < m; k++) tallWindow(hold, -d / 2 + (d * (k + 0.5)) / m, ys[f] + W.sill + WIN_H / 2, 0.02, { frame: CREAM });
    });
  }
  cornice(g, w, H + 0.5, 0.0, CREAM, { depth: 0.6, h: 0.45 });
  box(g, w, 0.5, d, makeToonMat(BRICK), 0, H + 0.25, -d / 2);
  // verticaal HOTEL-bord op de hoek, met een rand lampjes
  const sx = (signSide === 'r' ? 1 : -1) * (w / 2 - 0.5);
  const sy0 = ys[1] + 0.6;
  const sh = 6.2;
  [sy0 + 0.6, sy0 + sh - 0.6].forEach((y) => box(g, 0.08, 0.08, 0.7, steelMat, sx, y, 0.35, 0.006));
  box(g, 0.24, sh, 1.1, makeToonMat(0x1c1a19), sx, sy0 + sh / 2, 0.85);
  [1, -1].forEach((s) => {
    // HOTEL in de letters van het logo (Bodoni Moda), goud op zwart, net als de luifel
    const p = new THREE.Mesh(new THREE.PlaneGeometry(sh - 0.5, 0.8), new THREE.MeshBasicMaterial({ map: logoSignTexture('hotel', { lines: ['HOTEL'], worldW: sh - 0.5, worldH: 0.8, bg: '#1c1a19', fg: '#e3c77a', weight: 600, noMark: true }), ...SIGN_OPTS }));
    p.position.set(sx + s * 0.125, sy0 + sh / 2, 0.85);
    p.rotation.y = s * Math.PI / 2;
    p.rotation.z = s * Math.PI / 2;
    g.add(p);
  });
  for (let k = 0; k < 9; k++) {
    const y = sy0 + 0.25 + ((sh - 0.5) * k) / 8;
    [0.32, 1.38].forEach((z) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), signGlow);
      b.position.set(sx, y, z);
      g.add(b);
    });
  }
  dressRoof(g, { x0: -w / 2 + 0.4, x1: w / 2 - 0.4, z0: -0.6, z1: -d + 0.4, y: H + 0.5, kind: 'hotel', seed: roofSeed('hotel', w, d), wallHex: BRICK });
  g.userData.height = H + 0.5;
  g.userData.look = { h: +H.toFixed(1), wall: BRICK, top: 'cornice', floors };
  g.userData.addBack = () => backFacade(g, { w, d, rows: [1.6, ...ys.slice(1).map((y) => y + W.sill + WIN_H / 2)] });
  declareScale(g, { kind: 'work', floors, door: DOOR_H, doorW: 2.4, window: WIN_H, ground: W.ground, floor: W.floor });
  return tagMap(g, 'shop');
}

// ---------------------------------------------------------
// PINEWOOD HOTEL, vleugel: 3 lagen lichtere baksteen met de inrit van de ondergrondse garage (roldeur, P-bordje).
// ---------------------------------------------------------
export function buildHotelWing({ w = 5.5, d = 7, sides = [] }) {
  const g = new THREE.Group();
  const floors = 3;
  const { ys, top: H } = floorHeights('work', floors);
  const BRICK = 0xb86a4b;
  texturedBlock(g, 'brick', BRICK, w, H, d, 0, 0, -d / 2, ['front', ...sides]);
  [-1, 1].forEach((s) => box(g, (w - CLEARANCE.garageDoor[1]) / 2 - 0.3, 0.45, 0.12, stoneMat, s * (w / 2 - ((w - CLEARANCE.garageDoor[1]) / 2 - 0.3) / 2), 0.225, 0.05));
  // garage: open roldeur (3,0 x 2,7 m) in een stenen omlijsting; binnen loopt de inrit omlaag het donker in
  // (de inrit over de stoep met verlaagde stoeprand legt downtown.js aan)
  const [gh, gw] = CLEARANCE.garageDoor;
  box(g, gw + 0.6, gh + 0.4, 0.16, stoneMat, 0, (gh + 0.4) / 2, 0.06);
  const dark = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh), new THREE.MeshBasicMaterial({ color: 0x141518 }));
  dark.position.set(0, gh / 2, 0.15);
  g.add(dark);
  // de helling naar beneden: een donker vlak dat net achter de deur wegzakt, met een gele drempelstreep
  const slope = new THREE.Mesh(new THREE.PlaneGeometry(gw, 1.2), makeToonMat(0x2b2a2e));
  slope.rotation.x = -Math.PI / 2 + 0.35;
  slope.position.set(0, -0.18, 0.12 - 0.55);
  g.add(slope);
  box(g, gw, 0.03, 0.18, makeToonMat(0xe8b830), 0, 0.015, 0.22, 0.002);
  // opgerolde deur in een kast boven de opening
  box(g, gw + 0.1, 0.32, 0.22, makeToonMat(0x6d7378), 0, gh - 0.16, 0.2, 0.008);
  [-1, 1].forEach((s) => box(g, 0.08, gh, 0.1, makeToonMat(0x52585c), s * (gw / 2 - 0.04), gh / 2, 0.18, 0.004));
  box(g, 1.1, 0.6, 0.08, makeToonMat(0x2c5aa0), 0, gh + 0.55, 0.12, 0.008);
  sign(g, 'P', 0, gh + 0.55, 0.17, 0.96, 0.48, '#2c5aa0', '#ffffff');
  for (let f = 1; f < floors; f++) [-1, 1].forEach((s) => tallWindow(g, s * (w / 2 - 1.4), ys[f] + W.sill + WIN_H / 2, 0.0, { frame: CREAM }));
  sides.forEach((sd) => {
    const hold = sideHold(g, sd, w, d);
    for (let f = 1; f < floors; f++) [-1, 1].forEach((k) => tallWindow(hold, k * d * 0.22, ys[f] + W.sill + WIN_H / 2, 0.02, { frame: CREAM }));
  });
  cornice(g, w, H + 0.35, 0.0, CREAM, { depth: 0.45, h: 0.35, consoles: true });
  box(g, w, 0.35, d, makeToonMat(BRICK), 0, H + 0.175, -d / 2);
  dressRoof(g, { x0: -w / 2 + 0.4, x1: w / 2 - 0.4, z0: -0.5, z1: -d + 0.4, y: H + 0.35, kind: 'old', seed: roofSeed('hotelwing', w, d), wallHex: BRICK });
  g.userData.height = H + 0.35;
  g.userData.look = { h: +H.toFixed(1), wall: BRICK, top: 'cornice', floors };
  g.userData.addBack = () => backFacade(g, { w, d, rows: [1.6, ...ys.slice(1).map((y) => y + W.sill + WIN_H / 2)] });
  declareScale(g, { kind: 'work', floors, window: WIN_H, ground: W.ground, floor: W.floor });
  return tagMap(g, 'shop');
}

// ---------------------------------------------------------
// CEDAR & PINE: nieuw kantoor van 3 lagen. Natuursteen beneden met een glazen pui, donkere baksteen erboven met
// brede bronzen ramen, een donkere dakrand; op het dak een terras met reling, pergola en plantenbakken.
// ---------------------------------------------------------
export function buildCedarPine({ w = 9, d = 9, sides = [] }) {
  // de bovenste laag ligt 3,5 m terug (glazen opbouw), met het dakterras en de pergola ervoor: van de straat (en
  // vanuit de camera in de bocht) oogt het pand als 2 lagen
  const g = new THREE.Group();
  const floors = 3;
  const { ys, top: H } = floorHeights('work', floors);
  const H2 = ys[2]; // bovenkant van de tweede laag
  const SB = 3.5;
  texturedBlock(g, 'brick', DARK_BRICK, w, H2, d, 0, 0, -d / 2, sides);
  facadePlane(g, 'stone', STONE, w, W.ground, 0, 0, 0.012);
  facadePlane(g, 'brick', DARK_BRICK, w, H2 - W.ground, 0, W.ground, 0.012);
  // begane grond: bronzen pui met de naam erboven
  shopFront(g, -w / 2 + 0.3, w / 2 - 0.3, 0.0, { doorX: -w / 2 + 1.4, label: null, frame: bronzeMat, band: false });
  box(g, Math.min(w - 0.8, 5.2), 0.62, 0.08, copingMat, 0, 3.66, 0.04);
  sign(g, 'CEDAR & PINE', 0, 3.66, 0.09, Math.min(w - 1.2, 4.8), 0.48, '#3a3330', '#e8c27a');
  // eerste verdieping: drie brede bronzen ramen in een donkere neg
  const n = 3;
  const yc = ys[1] + W.sill + WIN_H / 2;
  for (let k = 0; k < n; k++) {
    const x = -w / 2 + 1.6 + ((w - 3.2) * k) / (n - 1);
    box(g, 2.1, 2.2, 0.06, copingMat, x, yc, 0.02, 0.01);
    windowUnit(g, x, yc, 0.03, 1.7, WIN_H, { frame: BRONZE, cross: false, sill: false });
  }
  sides.forEach((sd) => {
    const hold = sideHold(g, sd, w, d);
    const m = Math.max(1, Math.round(d / 3.2));
    for (let k = 0; k < m; k++) windowUnit(hold, -d / 2 + (d * (k + 0.5)) / m, yc, 0.02, 1.7, WIN_H, { frame: BRONZE, cross: false });
  });
  box(g, w + 0.1, 0.3, d + 0.1, copingMat, 0, H2 + 0.15, -d / 2);
  // teruggelegde glazen laag: bronzen stijlen, donkere dakrand
  const td = d - SB;
  const ty = H2 + 0.3;
  const th = H - H2 - 0.1;
  box(g, w - 0.6, th, td, makeToonMat(0x4a3a30), 0, ty + th / 2, -SB - td / 2);
  glass(g, w - 1.0, th - 0.6, 0, ty + th / 2, -SB + 0.02);
  for (let k = 1; k < 5; k++) box(g, 0.08, th - 0.6, 0.08, bronzeMat, -w / 2 + 0.5 + ((w - 1.0) * k) / 5, ty + th / 2, -SB + 0.05, 0.004);
  box(g, w - 0.4, 0.25, td + 0.2, copingMat, 0, ty + th + 0.12, -SB - td / 2);
  // dakterras ervoor: bronzen reling langs de gevel, pergola van hout, plantenbakken
  box(g, w - 0.4, 0.05, 0.05, bronzeMat, 0, ty + 1.0, -0.25, 0.004);
  for (let k = 0; k <= 8; k++) box(g, 0.04, 1.0, 0.04, bronzeMat, -w / 2 + 0.2 + ((w - 0.4) * k) / 8, ty + 0.5, -0.25, 0.003);
  const px = [-w / 2 + 0.9, 0, w / 2 - 0.9];
  px.forEach((x) => box(g, 0.14, 2.6, 0.14, woodMat, x, ty + 1.3, -0.9, 0.006));
  box(g, w - 1.6, 0.16, 0.16, woodMat, 0, ty + 2.6, -0.9, 0.006);
  for (let k = 0; k < 7; k++) box(g, 0.1, 0.1, SB - 0.6, woodMat, -w / 2 + 0.9 + ((w - 1.8) * k) / 6, ty + 2.73, -0.6 - (SB - 0.6) / 2 - 0.1, 0.004);
  [-w / 2 + 0.8, w / 2 - 0.8].forEach((x) => {
    box(g, 0.9, 0.5, 0.9, potMat, x, ty + 0.25, -2.4, 0.008);
    cyl(g, 0.45, 0.4, 0.6, 7, leafMat, x, ty + 0.8, -2.4, 0.01);
  });
  dressRoof(g, { x0: -w / 2 + 0.5, x1: w / 2 - 0.5, z0: -SB + 1.0, z1: -d + 0.2, y: ty + th + 0.245, kind: 'new', seed: roofSeed('cedarpine', w, d), wallHex: DARK_BRICK });
  g.userData.height = H + 0.3;
  g.userData.look = { h: +H2.toFixed(1), wall: DARK_BRICK, top: 'new', floors };
  g.userData.addBack = () => backFacade(g, { w, d, rows: [1.6, yc] });
  declareScale(g, { kind: 'work', floors, door: DOOR_H, doorW: W.door[1], window: WIN_H, etalage: 2.6, ground: W.ground, floor: W.floor });
  return tagMap(g, 'shop');
}

// ---------------------------------------------------------
// LAKESIDE BANK: 2 hoge lagen lichte steen (begane grond 4,4 m, verdieping 3,6 m), pilasters, drie hoge bronzen
// ramen over beide lagen (het middelste is de entree), de naam in de steen boven de ramen, kroonlijst en borstwering.
// cafe: { side, name } zet Starlight Cafe op de begane grond van die zijgevel (aan het uitgaansplein).
// ---------------------------------------------------------
export function buildLakesideBank({ w = 10, d = 10, sides = [], cafe = null }) {
  const g = new THREE.Group();
  const ground = 4.4;
  const floor = 3.6;
  const H = ground + floor;
  texturedBlock(g, 'stone', LIGHT_STONE, w, H, d, 0, 0, -d / 2, ['front', ...sides]);
  // stenen plint, open bij de entree in het middelste vak
  [-1, 1].forEach((s) => box(g, (w - 1.0) / 3 + 0.5, 0.5, 0.18, stoneMat, s * (w / 2 - ((w - 1.0) / 3 + 0.5) / 2), 0.25, 0.08));
  // pilasters
  const n = 3;
  const bay = (w - 1.0) / n;
  for (let k = 0; k <= n; k++) {
    const x = -w / 2 + 0.5 + bay * k;
    box(g, 0.5, H - 1.4, 0.22, pilasterMat, x, 0.5 + (H - 1.4) / 2, 0.1);
    box(g, 0.7, 0.3, 0.3, pilasterMat, x, H - 0.75, 0.13);
  }
  // ramen zoals bij een echte bank: per vak een diepe stenen omlijsting (neggen, vensterbank, latei met sluitsteen)
  // met daarin bronzen kozijnen: beneden een hoog raam met middenstijl en bovenlicht, op de verdiepingsvloer een
  // bronzen borstwering, boven een raam met middenstijl. In het middelste vak de entree: een stenen portaal met een
  // bronzen dubbele deur, bovenlicht en een granieten trede. (Eerst één glasplaat over twee lagen: oogde als een pui.)
  const ww = Math.min(1.6, bay - 1.0);
  const yUp0 = ground + 0.15;
  const yUp1 = H - 2.05; // onder de naamband
  const frameBox = (x, y0, y1, wdt, z = 0.1) => {
    // bronzen kozijn rondom (zichtbare dikte) met het glas iets terug
    box(g, wdt + 0.16, 0.1, 0.1, bronzeMat, x, y0, z, 0.006);
    box(g, wdt + 0.16, 0.1, 0.1, bronzeMat, x, y1, z, 0.006);
    [-1, 1].forEach((s) => box(g, 0.1, y1 - y0, 0.1, bronzeMat, x + s * (wdt / 2 + 0.03), (y0 + y1) / 2, z, 0.006));
  };
  for (let k = 0; k < n; k++) {
    const x = -w / 2 + 0.5 + bay * (k + 0.5);
    const door = k === 1;
    const y0 = door ? 0.0 : 0.9;
    // stenen omlijsting rondom het hele vak (twee lagen), 0,18 m voor de gevel
    const sy1 = yUp1 + 0.2;
    [-1, 1].forEach((s) => box(g, 0.26, sy1 - (door ? 0 : y0 - 0.1), 0.2, pilasterMat, x + s * (ww / 2 + 0.2), (sy1 + (door ? 0 : y0 - 0.1)) / 2, 0.1, 0.008));
    box(g, ww + 0.66, 0.34, 0.26, pilasterMat, x, sy1 + 0.17, 0.13, 0.01); // latei
    box(g, 0.36, 0.36, 0.3, lightStoneMat, x, sy1 + 0.15, 0.15, 0.008); // sluitsteen
    if (!door) box(g, ww + 0.8, 0.14, 0.34, pilasterMat, x, y0 - 0.12, 0.15, 0.008); // vensterbank
    // begane grond
    if (door) {
      const dh = DOOR_H + 0.1;
      glass(g, ww, dh, x, dh / 2, 0.06, doorGlassMat, false);
      frameBox(x, 0.05, dh, ww);
      box(g, 0.1, dh, 0.1, bronzeMat, x, dh / 2, 0.1, 0.005); // twee deuren
      [-1, 1].forEach((s) => box(g, 0.05, 0.9, 0.06, bronzeMat, x + s * 0.22, 1.1, 0.17, 0.004)); // duwstangen
      glass(g, ww, ground - dh - 0.35, x, (dh + ground - 0.35) / 2 + 0.05, 0.06, warmWindowMat, true); // bovenlicht
      frameBox(x, dh, ground - 0.25, ww);
      box(g, ww + 1.4, 0.14, 0.7, stoneMat, x, 0.07, 0.35, 0.008); // granieten trede
    } else {
      glass(g, ww, ground - 0.25 - y0, x, (y0 + ground - 0.25) / 2, 0.06);
      frameBox(x, y0, ground - 0.25, ww);
      box(g, 0.08, ground - 0.25 - y0, 0.08, bronzeMat, x, (y0 + ground - 0.25) / 2, 0.1, 0.005); // middenstijl
      box(g, ww, 0.08, 0.08, bronzeMat, x, ground - 1.0, 0.1, 0.005); // bovenlicht
    }
    // bronzen borstwering op de verdiepingsvloer met een ingezet paneel
    box(g, ww + 0.16, yUp0 - (ground - 0.25), 0.08, bronzeMat, x, (yUp0 + ground - 0.25) / 2, 0.08, 0.006);
    box(g, ww - 0.4, 0.2, 0.04, pilasterMat, x, (yUp0 + ground - 0.25) / 2, 0.13, 0.004);
    // verdieping
    glass(g, ww, yUp1 - yUp0, x, (yUp0 + yUp1) / 2, 0.06);
    frameBox(x, yUp0, yUp1, ww);
    box(g, 0.08, yUp1 - yUp0, 0.08, bronzeMat, x, (yUp0 + yUp1) / 2, 0.1, 0.005);
  }
  // naam in de steen met het logo (gekozen B3b: zegel met den, zon en meer) ervoor, in de letters van het merk (Domine)
  box(g, Math.min(w - 1.2, 6.6), 0.86, 0.08, copingMat, 0, H - 1.05, 0.25);
  const nameW = Math.min(w - 1.6, 6.2);
  const nameP = new THREE.Mesh(new THREE.PlaneGeometry(nameW, 0.8), new THREE.MeshBasicMaterial({ map: logoSignTexture('bank', { lines: ['LAKESIDE BANK'], worldW: nameW, worldH: 0.8, fg: '#e8c27a', weight: 700 }), transparent: true, ...SIGN_OPTS }));
  nameP.position.set(0, H - 1.05, 0.3);
  g.add(nameP);
  cornice(g, w, H + 0.45, 0.0, LIGHT_STONE, { depth: 0.55, h: 0.4, consoles: true });
  box(g, w, 0.9, d, lightStoneMat, 0, H + 0.45, -d / 2);
  box(g, w + 0.2, 0.15, 0.5, pilasterMat, 0, H + 0.97, -0.15);
  sides.forEach((sd) => {
    const hold = sideHold(g, sd, w, d);
    if (cafe && cafe.side === sd) {
      // Starlight Cafe: glazen pui over de zijgevel, dubbele deur, groene luifel, logo op de gevel
      const pw = d - 1.0;
      shopFront(hold, -pw / 2, pw / 2, 0.0, { doorX: (sd === 'left' ? -1 : 1) * (pw / 2 - 1.2), label: null, frame: steelMat, band: false });
      flatAwning(hold, 0, 3.4, 0.1, pw - 0.4, 1.3, makeToonMat(0x1f5f5b));
      // het logo (gekozen S4) op de gevel tussen de luifel en de ramen: het groene veld met Starlight en de vallende
      // ster, zonder CAFE eronder (dan werd het te klein); een vierkant vlak, het veld is ~2,3 x 1,2 m
      const LS = 2.6;
      const logo = new THREE.Mesh(new THREE.PlaneGeometry(LS, LS), new THREE.MeshBasicMaterial({ map: logoSignTexture('starlight', { worldW: LS, worldH: LS, part: 'mark' }), transparent: true, ...SIGN_OPTS }));
      logo.position.set(0, 4.45, 0.03);
      hold.add(logo);
      for (let k = 0; k < 2; k++) tallWindow(hold, -d / 4 + (d / 2) * k, ground + 0.9 + WIN_H / 2, 0.02, { frame: BRONZE, lintel: 0xd3c6ab });
    } else {
      for (let k = 0; k < 2; k++) {
        tallWindow(hold, -d / 4 + (d / 2) * k, 0.9 + 1.0, 0.02, { frame: BRONZE, h: 2.0, lintel: 0xd3c6ab });
        tallWindow(hold, -d / 4 + (d / 2) * k, ground + 0.9 + WIN_H / 2, 0.02, { frame: BRONZE, lintel: 0xd3c6ab });
      }
    }
  });
  dressRoof(g, { x0: -w / 2 + 0.5, x1: w / 2 - 0.5, z0: -0.7, z1: -d + 0.5, y: H + 0.9, kind: 'bank', seed: roofSeed('bank', w, d), wallHex: LIGHT_STONE });
  g.userData.height = H + 1.05;
  g.userData.look = { h: +H.toFixed(1), wall: LIGHT_STONE, top: 'cornice', floors: 2, material: 'stone' };
  g.userData.addBack = () => backFacade(g, { w, d, rows: [1.8, ground + 0.9 + WIN_H / 2] });
  declareScale(g, { kind: 'work', floors: 2, door: DOOR_H, doorW: 1.6, window: WIN_H, ground, floor });
  return tagMap(g, 'shop');
}
