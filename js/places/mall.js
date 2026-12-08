import { getShopSignTexture } from './town-center.js';
import { PARK_AISLE, PARK_AISLE_ONE, PARK_BAY_D, PARK_BAY_W, bayMarkers, blockLawnMat, createBenchAt, createHedgeRun, createParkTree, createSmashableStreetLampAt, createTrashBinAt, houseWindows, sidewalkMat, stoneMat, storeAsphaltMat, storeLineMat, streetPostMat, trimWhiteMat, warmWindowMat, wheelStopMat } from './town-kit.js';
import { box, texturedBlock } from './downtown-kit.js';
import { dressRoof, roofSeed } from './roof-kit.js';
import { placePlanter } from './diner.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { fitText, signCanvas, signTexture } from '../core/sign-text.js';

// Pinewood Mall (ontwerp X3): supermarkt, overdekte mall, winkeltjes en Outfitters met het parkeerterrein.
import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, addOutline, addFrameOutline } from '../core/scene-setup.js';
import { ruralLots } from '../world/water-lots.js';
import { hardColliders, registerDestructible, markLastPlanted } from '../physics/demolition.js';
import { getTerrainHeight } from '../world/terrain.js';
import { tagMap } from '../core/map-tags.js';
import { logoSignTexture } from '../core/logos.js';

import { declareScale } from '../core/scale.js';
// Tekst op borden: altijd net vóór het bord tekenen (geen flikkeren/wegvallen op afstand)
// Borden: echte sRGB-kleuren en geen filmische tonemapping, zodat rood rood blijft en tekst scherp is
const SIGN_MAT_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };

// =========================================================
export function rotateLocal(lx, lz, yaw) {
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  return { x: lx * c + lz * s, z: -lx * s + lz * c };
}

export let mallExclusionZone = null;

export function mallTextPlane(label, bg, fg, w, h) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: getShopSignTexture({ label, bg, fg, aspect: w / h }), ...SIGN_MAT_OPTS }));
}

// Winkelwagentje (los, omrijdbaar op de parkeerplaats; of in de karrenstalling)
export const cartWireMat = makeToonMat(0xb8c2cc);
export const cartRedMat = makeToonMat(0xd62839);
export function createShoppingCart() {
  const g = new THREE.Group();
  const basket = createOutlinedMesh(new THREE.BoxGeometry(0.6, 0.45, 0.9), cartWireMat, 0.015, false);
  basket.position.y = 0.75;
  g.add(basket);
  const inner = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.36, 0.8), makeToonMat(0x5a646e));
  inner.position.y = 0.8;
  g.add(inner);
  const handle = createOutlinedMesh(new THREE.BoxGeometry(0.62, 0.07, 0.07), cartRedMat, 0.01, false);
  handle.position.set(0, 1.05, -0.5);
  g.add(handle);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.06), cartWireMat);
  frame.position.set(0, 0.32, -0.38);
  g.add(frame);
  [[-0.25, 0.35], [0.25, 0.35], [-0.25, -0.35], [0.25, -0.35]].forEach(([wx, wz]) => {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 8), makeToonMat(0x2b2b2b));
    wheel.rotation.z = Math.PI * 0.5;
    wheel.position.set(wx, 0.08, wz);
    g.add(wheel);
  });
  return g;
}

export function createProduceStand() {
  const g = new THREE.Group();
  const table = createOutlinedMesh(new THREE.BoxGeometry(2.4, 0.8, 1.0), makeToonMat(0x8a5a33), 0.025, false);
  table.position.y = 0.4;
  g.add(table);
  [[0xd94e3a, -0.8], [0xf4b41a, 0], [0x6cc04a, 0.8]].forEach(([c, x]) => {
    const crate = createOutlinedMesh(new THREE.BoxGeometry(0.7, 0.28, 0.8), makeToonMat(0xc9a273), 0.015, false);
    crate.position.set(x, 0.95, 0);
    crate.rotation.x = -0.25;
    g.add(crate);
    for (let k = 0; k < 6; k++) {
      const fruit = addOutline(new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), makeToonMat(c)), 0.015);
      fruit.position.set(x - 0.22 + (k % 3) * 0.22, 1.12, -0.15 + Math.floor(k / 3) * 0.3);
      g.add(fruit);
    }
  });
  const awn = createOutlinedMesh(new THREE.BoxGeometry(2.6, 0.12, 1.3), makeToonMat(0x2d8a4e), 0.02, false);
  awn.position.set(0, 2.1, 0.1);
  awn.rotation.x = 0.2;
  g.add(awn);
  [-1.2, 1.2].forEach((px) => {
    const pole = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.4, 0.07), streetPostMat), 0.014);
    pole.position.set(px, 1.4, 0.55);
    g.add(pole);
  });
  return g;
}

// ---------------------------------------------------------
// Ontwerp X3: natuursteen onder, donkere baksteen boven, bronzen kozijnen (dezelfde taal als het sheriff's office).
// Van links naar rechts: supermarkt PINEWOOD MARKET, de overdekte mall met stenen entreepaviljoen en lichtstraat,
// twee winkeltjes onder een galerij (BAKERY, DINER) en PINEWOOD OUTFITTERS in veldsteen en ceder.
// Elk gebouw: lokaal x langs de gevel, de voorgevel op z = 0 (het gebouw ligt op z < 0), grond op y = 0.
// ---------------------------------------------------------
const STONE = 0xcdbb9c;
const STONE_D = 0xb5a282;
const BRICK = 0x7b5a48;
const mallStoneMat = makeToonMat(STONE);
const mallStoneDarkMat = makeToonMat(STONE_D);
const bronzeMat = makeToonMat(0x8a6a3a);
const mallRoofMat = registerSeasonalMat(0x5a5f66, 0xeef4fa);
const skylightMat = makeToonMat(0x9fc3d1);
const cedarMat = makeToonMat(0xa0663e);
const cedarDarkMat = makeToonMat(0x7d4c2c);
const outfitRoofMat = registerSeasonalMat(0x2f5e3f, 0xf2f6fb);
const galleryMat = makeToonMat(0x2f5e3f);

// Letters direct op de gevel (de achtergrond in de kleur van de gevel)
function facadeLetters(g, text, bg, fg, w, h, x, y, z) {
  const c = signCanvas(w, h, 1024);
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = fg;
  fitText(ctx, text, c.width / 2, c.height / 2, c.width, c.height);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: signTexture(c), ...SIGN_MAT_OPTS }));
  m.position.set(x, y, z);
  g.add(m);
  return m;
}
// Naam met het logo ervoor, in de letters van het merk
function facadeLogo(g, key, text, bg, fg, w, h, x, y, z) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: logoSignTexture(key, { lines: [text], worldW: w, worldH: h, bg, fg }), ...SIGN_MAT_OPTS }));
  m.position.set(x, y, z);
  g.add(m);
  return m;
}
// Glas dat 's avonds oplicht, met een kozijn
function litGlass(g, w, h, x, y, z) {
  const gl = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(w, h), warmWindowMat));
  gl.position.set(x, y, z);
  g.add(gl);
  houseWindows.push({ mesh: gl, timer: Math.random() * 10 });
  return gl;
}
// Bronzen raam: kozijn, glas en een middenstijl
function bronzeWindow(g, x, y0, w, h, z) {
  box(g, w + 0.24, h + 0.24, 0.1, bronzeMat, x, y0 + h / 2, z + 0.05);
  litGlass(g, w, h, x, y0 + h / 2, z + 0.11);
  box(g, 0.08, h, 0.05, bronzeMat, x, y0 + h / 2, z + 0.14, 0.006);
}
// Winkelpui in brons: etalage tot de bronzen kopband, stijlen om de ~1,6 m, in het midden een glazen deur
function bronzeFront(g, x0, x1, h, z, door = true) {
  const w = x1 - x0;
  const cx = (x0 + x1) / 2;
  litGlass(g, w, h - 0.5, cx, (h - 0.5) / 2, z + 0.04);
  box(g, w + 0.1, 0.5, 0.14, bronzeMat, cx, h - 0.25, z + 0.07);
  const n = Math.max(2, Math.round(w / 1.6));
  for (let k = 1; k < n; k++) box(g, 0.1, h - 0.5, 0.1, bronzeMat, x0 + (w * k) / n, (h - 0.5) / 2, z + 0.08, 0.007);
  [x0, x1].forEach((x) => box(g, 0.14, h, 0.14, bronzeMat, x, h / 2, z + 0.07, 0.008));
  if (door) {
    box(g, 2.2, 2.6, 0.08, bronzeMat, cx, 1.3, z + 0.12);
    const d = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.5), new THREE.MeshBasicMaterial({ color: 0x7fa9b8 })));
    d.position.set(cx, 1.25, z + 0.17);
    g.add(d);
    box(g, 0.06, 2.5, 0.04, bronzeMat, cx, 1.25, z + 0.2, 0.006);
  }
}
// Romp: natuursteen tot hSt, donkere baksteen tot hTop, stenen kroonlijst, plat dak
function stoneBrickBody(g, w, d, hSt, hTop, sides = ['front', 'left', 'right', 'back']) {
  texturedBlock(g, 'stone', STONE, w, hSt, d, 0, 0, -d / 2, sides);
  texturedBlock(g, 'brick', BRICK, w, hTop - hSt, d, 0, hSt, -d / 2, sides);
  box(g, w + 0.6, 0.6, d + 0.6, mallStoneMat, 0, hTop + 0.3, -d / 2);
  box(g, w - 0.4, 0.06, d - 0.4, mallRoofMat, 0, hTop + 0.62, -d / 2, 0.01);
}

export function createMarket__build(w = 19, d = 26) {
  const g = new THREE.Group();
  stoneBrickBody(g, w, d, 4.2, 7.6);
  // entreepaviljoen in natuursteen, iets naar voren, met bronzen pui, luifel en de naam in groene letters
  const PW = 10, PH = 9.4;
  texturedBlock(g, 'stone', STONE, PW, PH, 1.6, 0, 0, 0.2, ['front', 'left', 'right']);
  box(g, PW + 0.6, 0.5, 1.9, mallStoneDarkMat, 0, PH + 0.25, 0.2);
  bronzeFront(g, -3.8, 3.8, 2.7 + 0.5, 1.0);
  bronzeWindow(g, -2.0, 3.55, 3.2, 1.0, 1.0);
  bronzeWindow(g, 2.0, 3.55, 3.2, 1.0, 1.0);
  box(g, 9.2, 0.3, 1.6, bronzeMat, 0, 3.3, 1.8); // luifel boven de deuren
  facadeLogo(g, 'market', 'PINEWOOD MARKET', '#cdbb9c', '#2d6a40', 8.4, 1.1, 0, 7.3, 1.02);
  // ramen in de vleugels: begane grond en verdieping
  [-w / 2 + 2.6, w / 2 - 2.6].forEach((x) => {
    bronzeWindow(g, x, 1.1, 2.6, 1.8, 0);
    bronzeWindow(g, x, 5.2, 2.6, 1.6, 0);
  });
  dressRoof(g, { x0: -w / 2 + 0.5, x1: w / 2 - 0.5, z0: -0.5, z1: -d + 0.5, y: 7.6 + 0.65, kind: 'market', seed: roofSeed('market') });
  return g;
}

export function createMallCenter__build(w = 22, d = 24) {
  const g = new THREE.Group();
  stoneBrickBody(g, w, d, 4.2, 7.0);
  // lichtstraat over de hele diepte (glazen kap met bronzen spanten)
  {
    const s = new THREE.Shape();
    s.moveTo(-w / 2 + 2, 0);
    s.lineTo(-w / 2 + 3.5, 1.3);
    s.lineTo(w / 2 - 3.5, 1.3);
    s.lineTo(w / 2 - 2, 0);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: d - 3, bevelEnabled: false });
    geo.translate(0, 7.6, -d + 1.5);
    g.add(createOutlinedMesh(geo, skylightMat, 0.03, false));
    for (let z = -d + 2.5; z < -1.5; z += 2.5) box(g, w - 6.8, 0.1, 0.12, bronzeMat, 0, 8.92, z, 0.008);
  }
  // entreepaviljoen: hoog stenen blok met een glazen pui in een bronzen raster, luifel met PINEWOOD MALL
  const PW = 11, PH = 10.4;
  texturedBlock(g, 'stone', STONE, PW, PH, 1.8, 0, 0, 0.3, ['front', 'left', 'right']);
  box(g, PW + 0.8, 0.6, 2.1, mallStoneDarkMat, 0, PH + 0.3, 0.3);
  const zf = 1.2;
  litGlass(g, 8, 9.4, 0, 4.7, zf + 0.03);
  for (let k = 1; k < 4; k++) box(g, 0.12, 9.4, 0.1, bronzeMat, -4 + k * 2, 4.7, zf + 0.08, 0.008);
  [3.2, 6.4].forEach((y) => box(g, 8, 0.12, 0.1, bronzeMat, 0, y, zf + 0.08, 0.008));
  [-4, 4].forEach((x) => box(g, 0.18, 9.4, 0.16, bronzeMat, x, 4.7, zf + 0.08, 0.008));
  box(g, 3.0, 2.7, 0.08, bronzeMat, 0, 1.35, zf + 0.12);
  const dr = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.6), new THREE.MeshBasicMaterial({ color: 0x7fa9b8 })));
  dr.position.set(0, 1.3, zf + 0.17);
  g.add(dr);
  box(g, 0.06, 2.6, 0.04, bronzeMat, 0, 1.3, zf + 0.2, 0.006);
  box(g, 12.6, 0.7, 1.8, bronzeMat, 0, 3.75, zf + 0.9);
  facadeLogo(g, 'mall', 'PINEWOOD MALL', '#8a6a3a', '#f6e6c4', 7.0, 0.5, 0, 3.75, zf + 1.81);
  [-w / 2 + 2, w / 2 - 2].forEach((x) => {
    bronzeWindow(g, x, 1.2, 2.2, 1.8, 0);
    bronzeWindow(g, x, 4.9, 2.2, 1.6, 0);
  });
  // naast de lichtstraat (die blijft vrij) aan elke kant twee airco-units
  [-1, 1].forEach((sd) => dressRoof(g, { x0: sd < 0 ? -w / 2 + 0.4 : w / 2 - 1.9, x1: sd < 0 ? -w / 2 + 1.9 : w / 2 - 0.4, z0: -0.5, z1: -d + 0.5, y: 7.0 + 0.65, kind: 'mallside', seed: roofSeed('mall', sd) }));
  return g;
}

// Winkeltjes met elk een eigen gevel, samen onder een galerij op houten palen
const TENANTS = [
  { name: 'BAKERY', body: 0xd8c9a8, h: 5.4, fg: '#7b2d26' },
  { name: 'DINER', body: 0x9aa7b4, h: 5.6, fg: '#f6f2ea' }
];
export function createShopRow__build(w = 14, d = 14) {
  const g = new THREE.Group();
  const tw = w / TENANTS.length;
  TENANTS.forEach((t, i) => {
    const x0 = -w / 2 + i * tw;
    const cx = x0 + tw / 2;
    const body = makeToonMat(t.body);
    box(g, tw, t.h, d, body, cx, t.h / 2, -d / 2);
    box(g, tw + 0.02, 0.6, d + 0.02, mallStoneMat, cx, 0.3, -d / 2);
    box(g, tw + 0.3, 0.45, 0.5, trimWhiteMat, cx, t.h - 0.22, 0.05);
    box(g, tw - 0.4, 0.06, d - 0.4, mallRoofMat, cx, t.h + 0.03, -d / 2, 0.01);
    dressRoof(g, { x0: x0 + 0.4, x1: x0 + tw - 0.4, z0: -0.5, z1: -d + 0.5, y: t.h + 0.06, kind: 'shop', kitchen: t.name === 'DINER', seed: roofSeed(t.name) });
    bronzeFront(g, x0 + 0.6, x0 + tw - 0.6, 3.0, 0);
    facadeLetters(g, t.name, '#' + t.body.toString(16).padStart(6, '0'), t.fg, tw - 2.0, 0.6, cx, 4.55, 0.02);
    [x0 + 0.35, x0 + tw - 0.35].forEach((x) => {
      box(g, 0.24, 0.4, 0.12, bronzeMat, x, 3.25, 0.08, 0.008);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffd36b }));
      lamp.position.set(x, 3.0, 0.16);
      g.add(lamp);
    });
  });
  // galerij: groene balk op houten palen met een stenen voet, dak over de stoep
  const GD = 2.2;
  box(g, w, 0.4, GD + 0.2, galleryMat, 0, 3.7, GD / 2);
  for (let x = -w / 2 + 0.4; x <= w / 2 - 0.3; x += (w - 0.8) / 4) {
    box(g, 0.4, 3.5, 0.4, cedarDarkMat, x, 1.75, GD - 0.2);
    box(g, 0.8, 0.7, 0.8, mallStoneMat, x, 0.35, GD - 0.2);
  }
  return g;
}

export function createOutfitters__build(w = 13, d = 18) {
  const g = new THREE.Group();
  texturedBlock(g, 'stone', STONE, w, 1.4, d, 0, 0, -d / 2, ['front', 'left', 'right', 'back']);
  box(g, w, 6.0, d, cedarMat, 0, 4.4, -d / 2);
  // verticale latten op de voorgevel en de zijgevels
  {
    const geos = [];
    for (let x = -w / 2 + 0.25; x < w / 2; x += 0.5) geos.push(new THREE.BoxGeometry(0.07, 6.0, 0.05).translate(x, 4.4, 0.025));
    for (let z = -d + 0.25; z < 0; z += 0.5) [-1, 1].forEach((s) => geos.push(new THREE.BoxGeometry(0.05, 6.0, 0.07).translate(s * (w / 2 + 0.025), 4.4, z)));
    g.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(geos), cedarDarkMat));
  }
  // zadeldak met de puntgevel naar de parkeerplaats
  {
    const s = new THREE.Shape();
    s.moveTo(-w / 2 - 0.6, 0);
    s.lineTo(0, 3.0);
    s.lineTo(w / 2 + 0.6, 0);
    s.lineTo(w / 2 + 0.3, 0);
    s.lineTo(0, 2.65);
    s.lineTo(-w / 2 - 0.3, 0);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: d + 0.8, bevelEnabled: false });
    geo.translate(0, 7.4, -d - 0.4);
    g.add(createOutlinedMesh(geo, outfitRoofMat, 0.04, false));
    const gable = new THREE.Shape();
    gable.moveTo(-w / 2, 0);
    gable.lineTo(0, 2.65);
    gable.lineTo(w / 2, 0);
    gable.closePath();
    const gGeo = new THREE.ShapeGeometry(gable);
    [0.01, -d - 0.01].forEach((z, i) => {
      const m = new THREE.Mesh(gGeo, i ? cedarDarkMat : cedarMat);
      m.position.set(0, 7.4, z);
      if (i) m.rotation.y = Math.PI;
      g.add(m);
    });
  }
  // grote glazen pui tussen twee zware cederhouten palen, brede deur, naambord in de puntgevel
  const gw = Math.min(3.6, w / 2 - 1.2);
  litGlass(g, gw * 2, 6.8, 0, 3.4, 0.04);
  [-gw, gw].forEach((x) => box(g, 0.9, 6.8, 0.4, cedarDarkMat, x, 3.4, 0.1));
  for (let k = 1; k < 4; k++) box(g, 0.1, 6.8, 0.08, cedarDarkMat, -gw + (k * gw * 2) / 4, 3.4, 0.08, 0.007);
  box(g, gw * 2, 0.12, 0.08, cedarDarkMat, 0, 3.0, 0.08, 0.007);
  const dr = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.7), new THREE.MeshBasicMaterial({ color: 0x7fa9b8 })));
  dr.position.set(0, 1.35, 0.12);
  g.add(dr);
  const lw = Math.min(8.0, w - 1.6);
  box(g, lw + 0.8, 1.1, 0.14, trimWhiteMat, 0, 8.05, 0.08);
  facadeLogo(g, 'outfitters', 'PINEWOOD OUTFITTERS', '#f6f2ea', '#7b2d26', lw, 0.66, 0, 8.05, 0.16);
  return g;
}

// Achterkant van een pand: betonnen strook, roldeuren voor de bevoorrading (met stootblokken), stalen dienstdeuren
// met een lampje en afvalcontainers (los, omver te duwen). Het pand ligt op z < back; de achtergevel kijkt naar -z.
const serviceDoorMat = makeToonMat(0x6b7178);
const rollupMat = makeToonMat(0xb9bdc0);
const dumpsterMat = makeToonMat(0x3f6e4a);
const dumpsterLidMat = makeToonMat(0x2f3638);
const bumperMat = makeToonMat(0x2b2b2b);
const rearLampMat = new THREE.MeshBasicMaterial({ color: 0xffe2a8 });
const REAR_WALK = 3.4;
function rearService(cg, toWorld, yaw, surfaceY, cx, back, w, { rollups = [], doors = [], bins = [] } = {}) {
  const z = back - 0.02;
  // stoep achter het pand (3,4 m, top 0,17), loopt door in die van de buren (zie buildGeneralStore)
  const apron = createOutlinedMesh(new THREE.BoxGeometry(w, 3.2, REAR_WALK), sidewalkMat, 0.03, false, true);
  apron.position.set(cx, 0.17 - 1.6, back - REAR_WALK / 2); // dik: aan de rivierkant loopt de oever af
  cg.add(apron);
  rollups.forEach((dx) => {
    const x = cx + dx;
    box(cg, 3.9, 4.0, 0.12, bronzeMat, x, 0.16 + 2.0, z - 0.04);
    box(cg, 3.5, 3.7, 0.08, rollupMat, x, 0.16 + 1.85, z - 0.12);
    const ribs = [];
    for (let y = 0.5; y < 3.6; y += 0.42) ribs.push(new THREE.BoxGeometry(3.5, 0.05, 0.04).translate(x, 0.16 + y, z - 0.18));
    cg.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(ribs), serviceDoorMat));
    [-1.55, 1.55].forEach((bx) => box(cg, 0.3, 0.5, 0.25, bumperMat, x + bx, 0.6, z - 0.2, 0.01));
    box(cg, 0.3, 0.2, 0.25, trimWhiteMat, x, 0.16 + 4.35, z - 0.12, 0.01);
  });
  doors.forEach((dx) => {
    const x = cx + dx;
    box(cg, 1.2, 2.45, 0.1, bronzeMat, x, 0.16 + 1.22, z - 0.03);
    box(cg, 1.0, 2.3, 0.06, serviceDoorMat, x, 0.16 + 1.15, z - 0.1);
    box(cg, 0.4, 0.06, 0.06, bumperMat, x + 0.3, 0.16 + 1.05, z - 0.15, 0.005);
    box(cg, 0.24, 0.24, 0.16, trimWhiteMat, x, 0.16 + 2.75, z - 0.1, 0.01);
    box(cg, 0.14, 0.1, 0.04, rearLampMat, x, 0.16 + 2.68, z - 0.19);
  });
  bins.forEach((dx, i) => {
    const lx = cx + dx;
    const lz = back - 1.6;
    const bin = new THREE.Group();
    const body = createOutlinedMesh(new THREE.BoxGeometry(1.9, 1.15, 1.15), dumpsterMat, 0.02, false);
    body.position.y = 0.2 + 0.58;
    bin.add(body);
    const lid = createOutlinedMesh(new THREE.BoxGeometry(1.95, 0.08, 1.25), dumpsterLidMat, 0.012, false);
    lid.position.set(0, 1.4, 0.05);
    lid.rotation.x = 0.12;
    bin.add(lid);
    [-0.75, 0.75].forEach((wx) => [-0.4, 0.4].forEach((wz) => {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 8), bumperMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.1, wz);
      bin.add(wheel);
    }));
    const wp = toWorld(lx, lz);
    bin.position.set(wp.x, surfaceY + 0.16, wp.z);
    bin.rotation.y = yaw + Math.PI + (i % 2 ? 0.06 : -0.05);
    scene.add(bin);
    registerDestructible(bin, wp.x, surfaceY + 0.16, wp.z, 1.0, 'small', 40, 'Dumpster');
  });
}

export function buildGeneralStore() {
  const lot = ruralLots.find((l) => l.type === 'store');
  if (!lot) return;
  const { x: baseX, z: baseZ, yaw } = lot;
  const rl = (lx, lz) => rotateLocal(lx, lz, yaw);
  const toWorld = (lx, lz) => { const p = rl(lx, lz); return { x: baseX + p.x, z: baseZ + p.z }; };
  const surfaceY = lot.roadY - 0.02;
  const slabH = 3.2;
  mallExclusionZone = { baseX, baseZ, yaw };

  const cg = new THREE.Group();
  cg.position.set(baseX, surfaceY, baseZ);
  cg.rotation.y = yaw;
  scene.add(cg);
  const collideRect = (x0, x1, z0, z1) => {
    const step = 3.0;
    for (let x = x0 + step / 2; x < x1; x += step) {
      for (let z = z0 + step / 2; z < z1; z += step) {
        const p = toWorld(Math.min(x, x1 - 1.2), Math.min(z, z1 - 1.2));
        hardColliders.push({ x: p.x, z: p.z, r: step * 0.72 });
      }
    }
  };

  // Indeling (lokaal; lx langs de weg, lz naar de weg). Voorgevels op lz -12, stoep tot -9,6, daarvoor het
  // parkeerterrein en een groene strook met de zuil tot aan de weg.
  // Rijbanen (tools/tests/parking.test.mjs, gemeten vanaf de achterkant van een vak tot het volgende vak, de
  // eilandrand of de haag): de rijpaden tussen de blokken en langs de linker- en rechterhaag zijn eenrichting, één
  // rijstrook (PARK_AISLE_ONE, 4,8 m); de rijbaan langs de winkels en de achterste rijbaan waar de inrit op uitkomt
  // zijn tweerichting (PARK_AISLE, 7,3 m). Vier dubbele blokken (38 vakken), symmetrisch voor de gevelrij; het
  // middelste rijpad ligt op de as van de inrit (drivewayLX 6,65 in water-lots.js), voor het entreepaviljoen van de
  // mall (lx -3,5..7,5).
  const X0 = -28, X1 = 41.3, FRONT = -12, WALK = -9.6; // gevelrij en stoep (X1: stoep tot net voorbij Outfitters)
  const MID_X = (X0 + X1) / 2; // as van het middelste rijpad en van de inrit
  const BLOCK_W = 2 * PARK_BAY_D; // dubbel blok, rug aan rug
  const PITCH = BLOCK_W + PARK_AISLE_ONE;
  const PAIRS = [0, 1, 2, 3].map((i) => MID_X - PARK_AISLE_ONE / 2 - 2 * BLOCK_W - PARK_AISLE_ONE + i * PITCH); // linkerrand van elk blok
  // de haag telt als rand vanaf ~1 m voor zijn hartlijn (de straal van de haagstukken): de hartlijn ligt dus 1 m
  // achter de rand van de rijbaan, het asfalt loopt nog 0,4 m door onder de haag
  const HEDGE_SET = 1.0, HEDGE_HALF = 0.4;
  const NB = 5; // vakken per rij
  const ISLAND_F = 2.0, ISLAND_R = 1.5; // eilanden met bomen aan de voor- en achterkant van elk blok
  const HL = PAIRS[0] - PARK_AISLE_ONE - HEDGE_SET; // hartlijn haag links langs het parkeerterrein
  const HR = PAIRS[3] + BLOCK_W + PARK_AISLE_ONE + HEDGE_SET; // en rechts
  // asfalt van het parkeerterrein: smaller dan de gevelrij (2,85 m per kant), daarbuiten gras tot de stoep
  const PX0 = HL - HEDGE_HALF, PX1 = HR + HEDGE_HALF;
  const Z0 = WALK + PARK_AISLE + ISLAND_F, Z1 = Z0 + NB * PARK_BAY_W; // vakken tussen de rijbaan langs de winkels en de achterste
  const HZ = Z1 + ISLAND_R + PARK_AISLE + HEDGE_SET, PZ1 = HZ + HEDGE_HALF; // haag en rand achter de achterste rijbaan
  const BUILDINGS = [
    // rear: laaddeuren (roldeuren), dienstdeuren en containers, x ten opzichte van het midden van het pand
    { make: createMarket, x0: -28, x1: -9, d: 26, rear: { rollups: [-5.5, -1.3], doors: [3.6], bins: [6.0, 7.8] } },
    { make: createMallCenter, x0: -9, x1: 13, d: 24, rear: { rollups: [], doors: [-6.5, 6.5], bins: [-8.6, 8.6] } },
    { make: createShopRow, x0: 13, x1: 27, d: 14, rear: { rollups: [], doors: [-1.6, 5.4], bins: [-3.4, 3.6] } },
    { make: createOutfitters, x0: 27, x1: 40, d: 18, rear: { rollups: [-2.6], doors: [3.2], bins: [4.9] } }
  ];
  BUILDINGS.forEach(({ make, x0, x1, d, rear }) => {
    const b = make(x1 - x0, d);
    b.position.set((x0 + x1) / 2, 0.16, FRONT);
    cg.add(b);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, slabH, d), stoneMat);
    plinth.position.set((x0 + x1) / 2, -slabH / 2 + 0.16, FRONT - d / 2);
    cg.add(plinth);
    collideRect(x0, x1, FRONT - d, FRONT);
    rearService(cg, toWorld, yaw, surfaceY, (x0 + x1) / 2, FRONT - d, x1 - x0, rear);
  });

  // Stoep achter de winkels: de stroken achter de panden lopen in elkaar over (langs de zijgevel van het diepere
  // pand); geen stoep langs de zijkanten naar voren
  const SIDE_WALK = 1.8;
  const walkSlab = (x0, x1, z0, z1) => {
    const s = createOutlinedMesh(new THREE.BoxGeometry(x1 - x0, 3.2, z1 - z0), sidewalkMat, 0.03, false, true);
    s.position.set((x0 + x1) / 2, 0.17 - 1.6, (z0 + z1) / 2);
    cg.add(s);
  };
  for (let i = 0; i + 1 < BUILDINGS.length; i++) {
    const a = BUILDINGS[i], b = BUILDINGS[i + 1];
    const deep = a.d >= b.d ? a : b, shallow = deep === a ? b : a;
    const zTop = FRONT - shallow.d - REAR_WALK, zBot = FRONT - deep.d - REAR_WALK;
    if (zTop - zBot < 0.05) continue;
    if (deep === a) walkSlab(a.x1, a.x1 + SIDE_WALK, zBot, zTop + 0.01);
    else walkSlab(b.x0 - SIDE_WALK, b.x0, zBot, zTop + 0.01);
  }

  // Ondergrond: asfalt (parkeerterrein met de rijbaan langs de winkels), stoep langs de hele gevelrij
  {
    const pad = tagMap(new THREE.Mesh(new THREE.BoxGeometry(PX1 - PX0, slabH, PZ1 - WALK), storeAsphaltMat), 'paved');
    pad.position.set((PX0 + PX1) / 2, -slabH / 2, (WALK + PZ1) / 2);
    pad.receiveShadow = true;
    cg.add(pad);
  }
  const walk = createOutlinedMesh(new THREE.BoxGeometry(X1 - X0, slabH + 0.16, FRONT - WALK === 0 ? 1 : WALK - FRONT), sidewalkMat, 0.042, false, true);
  walk.position.set((X0 + X1) / 2, -slabH / 2 + 0.08, (FRONT + WALK) / 2);
  cg.add(walk);

  // Parkeren zoals in Amerika: rijpaden haaks op de winkels, aan weerszijden vakken (dubbele rijen, rug aan rug).
  // Rijbaan langs de winkels (lz -9,6..-2,3), eilanden met bomen aan beide uiteinden van elk blok, rijbaan achter de
  // vakken (14,2..21,5) waar de inrit op uitkomt; links en rechts langs de haag een eenrichtingsrijpad.
  const CORRALS = [[PAIRS[1] + PARK_BAY_D, NB - 1], [PAIRS[3], NB - 1]]; // [kolom-x0, vak]: hier staat een karrenstalling
  const stripe = new THREE.PlaneGeometry(PARK_BAY_D, 0.16);
  const midStripe = new THREE.PlaneGeometry(0.16, NB * PARK_BAY_W);
  const stopGeo = new THREE.BoxGeometry(0.22, 0.1, 1.55);
  const islandMat = blockLawnMat;
  PAIRS.forEach((px) => {
    [px, px + PARK_BAY_D].forEach((cx0, side) => {
      const cxm = cx0 + PARK_BAY_D / 2;
      for (let k = 0; k <= NB; k++) {
        const s = new THREE.Mesh(stripe, storeLineMat);
        s.rotation.x = -Math.PI / 2;
        s.position.set(cxm, 0.015, Z0 + k * PARK_BAY_W);
        cg.add(s);
      }
      for (let k = 0; k < NB; k++) {
        const bz = Z0 + (k + 0.5) * PARK_BAY_W;
        if (CORRALS.some(([cx, kk]) => Math.abs(cx - cx0) < 0.01 && kk === k)) continue;
        // neus naar het midden van het blok; de wielstop vlak voor de middenlijn
        const stop = new THREE.Mesh(stopGeo, wheelStopMat);
        stop.position.set(side === 0 ? cx0 + PARK_BAY_D - 0.45 : cx0 + 0.45, 0.05, bz);
        cg.add(stop);
        const m = new THREE.Object3D();
        m.position.set(cxm, 0, bz);
        m.rotation.y = side === 0 ? Math.PI / 2 : -Math.PI / 2;
        cg.add(m);
        bayMarkers.push(m);
      }
    });
    const ms = new THREE.Mesh(midStripe, storeLineMat);
    ms.rotation.x = -Math.PI / 2;
    ms.position.set(px + PARK_BAY_D, 0.016, (Z0 + Z1) / 2);
    cg.add(ms);
    // eilanden met een stoeprand en gras aan beide uiteinden van het blok
    [[Z0 - ISLAND_F, Z0], [Z1, Z1 + ISLAND_R]].forEach(([a, b], end) => {
      const w = BLOCK_W;
      const curb = createOutlinedMesh(new THREE.BoxGeometry(w, 0.26, b - a), stoneMat, 0.025, false, true);
      curb.position.set(px + w / 2, 0.13, (a + b) / 2);
      cg.add(curb);
      const grass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.24, 0.06, b - a - 0.24), islandMat);
      grass.position.set(px + w / 2, 0.28, (a + b) / 2);
      cg.add(grass);
      [px + 2.3, px + w - 2.3].forEach((tx) => {
        const wp = toWorld(tx, (a + b) / 2);
        const tree = createParkTree();
        tree.position.set(wp.x, surfaceY + 0.3, wp.z);
        tree.scale.setScalar(end === 0 ? 1.0 : 0.85);
        scene.add(tree);
        registerDestructible(tree, wp.x, surfaceY + 0.3, wp.z, 0.7, 'tree', 15, 'Parking lot tree');
        markLastPlanted();
      });
    });
  });
  // karrenstallingen in een vak aan het eind van een rij
  CORRALS.forEach(([cx0, k]) => {
    const cxm = cx0 + PARK_BAY_D / 2;
    const bz = Z0 + (k + 0.5) * PARK_BAY_W;
    const corral = new THREE.Group();
    const roof = createOutlinedMesh(new THREE.BoxGeometry(3.4, 0.12, 1.5), makeToonMat(0x2d8a4e), 0.02, false);
    roof.position.y = 2.0;
    corral.add(roof);
    [-1.6, 1.6].forEach((px) => [-0.6, 0.6].forEach((pz) => {
      const post = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.0, 0.08), streetPostMat), 0.015);
      post.position.set(px, 1.0, pz);
      corral.add(post);
    }));
    for (let i = 0; i < 4; i++) {
      const cart = createShoppingCart();
      cart.position.set(-1.1 + i * 0.6, 0, 0);
      cart.rotation.y = Math.PI / 2;
      cart.scale.setScalar(0.95);
      corral.add(cart);
    }
    corral.position.set(cxm, 0, bz); // lange kant in de lengte van het vak
    cg.add(corral);
    // botsrand over de hele lengte van het vak (tot de rand), zodat de rijbaan ervoor even breed is als bij een vak
    [-1, 1].forEach((sx) => { const wp = toWorld(cxm + sx * (PARK_BAY_D / 2 - 0.9), bz); hardColliders.push({ x: wp.x, z: wp.z, r: 0.9 }); });
  });

  // Lage haag rondom het parkeerterrein (open bij de inrit en langs de stoep); plat te rijden
  {
    const hedgeMat = registerSeasonalMat(0x3f6e3c, 0xe8eff4);
    const DL = (lot.drivewayLX ?? 0) - 4.4;
    const DR = (lot.drivewayLX ?? 0) + 4.4;
    // de haag staat op de rand van het asfalt; de rijpaden langs de zijkanten zijn eenrichting (PARK_AISLE_ONE)
    const runs = [[HL, WALK, HL, HZ], [HR, WALK, HR, HZ], [HL, HZ, DL, HZ], [DR, HZ, HR, HZ]];
    runs.forEach(([x0, z0, x1, z1]) => createHedgeRun({
      toWorld, yaw, x0, z0, x1, z1, height: 0.6, thick: 0.8, mat: hedgeMat,
      baseY: () => surfaceY
    }));
  }

  // Parkeerlampen langs de randen van het parkeerterrein, in de haag (op de lijn van de haag), niet in het midden
  {
    const zMid = (Z0 + Z1) / 2, zRear = Z1 + ISLAND_R + PARK_AISLE / 2;
    const edgeLamps = [
      [HL, WALK + PARK_AISLE / 2], [HL, zMid], [HL, zRear],
      [HR, WALK + PARK_AISLE / 2], [HR, zMid], [HR, zRear],
      // achter: symmetrisch om de inrit, niet in de opening en niet voor de zuil
      [PAIRS[0] + PARK_BAY_D, HZ], [PAIRS[1] + 1.0, HZ], [PAIRS[2] + BLOCK_W - 1.0, HZ], [PAIRS[3] + PARK_BAY_D, HZ]
    ];
    edgeLamps.forEach(([lx, lz]) => {
      const wp = toWorld(lx, lz);
      createSmashableStreetLampAt(wp.x, surfaceY, wp.z);
    });
  }

  // Stoep: lantaarns tussen de entrees, bankjes, prullenbakken, siergras bij de mall, groente voor de supermarkt
  const walkY = surfaceY + 0.16;
  // (de galerij van de winkeltjes heeft palen op lx 13,4..26,6: daar geen lantaarn; bankjes naast de bakken, niet erin)
  [-27.2, -9.0, 12.3, 28.6, X1 - 0.5].forEach((lx) => { const wp = toWorld(lx, -10.0); createSmashableStreetLampAt(wp.x, walkY, wp.z); });
  [[-7.4, -10.9], [10.9, -10.9]].forEach(([lx, lz]) => { const wp = toWorld(lx, lz); createBenchAt(wp.x, walkY, wp.z, yaw); });
  [[-11.2, -10.4], [9.0, -10.1], [24.9, -10.4]].forEach(([lx, lz]) => { const wp = toWorld(lx, lz); createTrashBinAt(wp.x, walkY, wp.z); });
  [-4.7, 8.8].forEach((lx) => placePlanter(toWorld, yaw, walkY, lx, -11.3, 2.2));
  {
    const stand = createProduceStand();
    stand.position.set(-26.0, 0.16, -10.9);
    cg.add(stand);
    const sp = toWorld(-26.0, -10.9);
    hardColliders.push({ x: sp.x, z: sp.z, r: 1.1 });
  }
  // losse winkelwagentjes op het parkeerterrein (omrijdbaar)
  // (in de rijpaden links en rechts van de inrit en op de achterste rijbaan)
  [[PAIRS[0] - PARK_AISLE_ONE / 2 + 0.8, 6.0, 0.4], [(lot.drivewayLX ?? 0) + 8.0, Z1 + ISLAND_R + 2.8, 2.2], [PAIRS[2] + BLOCK_W + PARK_AISLE_ONE / 2 + 0.8, 4.0, -1.0]].forEach(([lx, lz, rot]) => {
    const wp = toWorld(lx, lz);
    const cart = createShoppingCart();
    cart.position.set(wp.x, surfaceY, wp.z);
    cart.rotation.y = yaw + rot;
    scene.add(cart);
    registerDestructible(cart, wp.x, surfaceY, wp.z, 0.55, 'small', 6, 'Shopping cart');
  });

  // Stenen zuil naast de inrit (~10 m, goed te lezen vanaf de weg): veldstenen voet, bakstenen schacht, bronzen
  // paneel met logo en naam, daaronder de winkels
  {
    const pylon = new THREE.Group();
    texturedBlock(pylon, 'stone', STONE, 4.6, 1.2, 1.6, 0, 0, 0, ['front', 'back', 'left', 'right']);
    texturedBlock(pylon, 'brick', BRICK, 4.0, 9.2, 1.1, 0, 1.2, 0, ['front', 'back', 'left', 'right']);
    box(pylon, 4.5, 0.5, 1.6, mallStoneMat, 0, 10.65, 0);
    // drie regels: logo, PINEWOOD, MALL (de naam over de volle breedte, groot genoeg om vanaf de weg te lezen)
    const tex = logoSignTexture('mall', { lines: ['PINEWOOD', 'MALL'], worldW: 3.6, worldH: 3.4, bg: '#8a6a3a', fg: '#f6e6c4', plate: '#f7ead9', stack: true });
    [1, -1].forEach((side) => {
      box(pylon, 3.8, 3.6, 0.08, bronzeMat, 0, 8.5, side * 0.57);
      const t = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.4), new THREE.MeshBasicMaterial({ map: tex, ...SIGN_MAT_OPTS }));
      t.position.set(0, 8.5, side * 0.62);
      if (side < 0) t.rotation.y = Math.PI;
      pylon.add(t);
      [['MARKET', '#2d6a40'], ['BAKERY · DINER', '#7b2d26'], ['OUTFITTERS', '#2f5e3f']].forEach(([label, bg], i) => {
        const key = { MARKET: 'market', OUTFITTERS: 'outfitters' }[label];
        const t2 = key
          ? new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.62), new THREE.MeshBasicMaterial({ map: logoSignTexture(key, { lines: [label], worldW: 3.4, worldH: 0.62, bg, fg: '#ffffff' }), ...SIGN_MAT_OPTS }))
          : mallTextPlane(label, bg, '#ffffff', 3.4, 0.62);
        t2.position.set(0, 6.15 - i * 0.8, side * 0.57);
        if (side < 0) t2.rotation.y = Math.PI;
        pylon.add(t2);
      });
    });
    // op het gras links naast de inrit, ruim voor de haag; links ervan staat in de winter de sneeuwpop (lx -5, lz 25,5,
    // seasons/christmas.js)
    const wp = toWorld((lot.drivewayLX ?? 0) - 4.4 - 3.35, PZ1 + 3.4);
    pylon.position.set(wp.x, getTerrainHeight(wp.x, wp.z) - 0.1, wp.z);
    pylon.rotation.y = yaw;
    scene.add(pylon);
    hardColliders.push({ x: wp.x, z: wp.z, r: 2.4 });
  }
}
buildGeneralStore();

// Kaart: gebouwen krijgen hun soort mee (zie map-tags.js)
export function createMarket(...args) { return declareScale(tagMap(createMarket__build(...args), 'shop'), { kind: 'work', floors: 2, door: 2.5, doorW: 2.0, window: 1.8, etalage: 2.7, ground: 4.2 }); }
export function createMallCenter(...args) { return declareScale(tagMap(createMallCenter__build(...args), 'shop'), { kind: 'work', floors: 2, door: 2.6, doorW: 2.8, window: 1.8, ground: 4.2 }); }
export function createShopRow(...args) { return declareScale(tagMap(createShopRow__build(...args), 'shop'), { kind: 'work', door: 2.5, doorW: 2.0, etalage: 2.5 }); }
export function createOutfitters(...args) { return declareScale(tagMap(createOutfitters__build(...args), 'shop'), { kind: 'work', door: 2.7, doorW: 3.4 }); }
