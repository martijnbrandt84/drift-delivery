import { dinerNightLights, placePlanter } from './diner.js';
import { rotateLocal } from './mall.js';
import { PARK_AISLE_ONE, PARK_BAY_D, PARK_BAY_W, addRoofStringLights, houseWindows, markBay, sidewalkMat, storeAsphaltMat, storeLineMat, warmWindowMat, wheelStopMat, createParkTree, createBenchAt, createTrashBinAt, nightLampHalos, lampHaloMat, terrazzoMat, terrazzoSpeckles, TERRAZZO_PPM } from './town-kit.js';
import { box, cyl, ironMat } from './downtown-kit.js';
import { createStreetLantern } from './downtown-kit.js';

// Pinewood Cinema: art-deco filmtheater.
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, addOutline, addFrameOutline } from '../core/scene-setup.js';
import { ruralLots } from '../world/water-lots.js';
import { hardColliders, registerDestructible, markLastPlanted } from '../physics/demolition.js';
import { tagMap } from '../core/map-tags.js';
import { fitText, fitSize, fitLines, signTexture } from '../core/sign-text.js';
import { logoSignTexture } from '../core/logos.js';
import { declareScale } from '../core/scale.js';
import { PAVE_Y } from '../world/town-plan.js';
// Tekst op borden: altijd net vóór het bord tekenen (geen flikkeren/wegvallen op afstand)
// Borden: echte sRGB-kleuren en geen filmische tonemapping, zodat rood rood blijft en tekst scherp is
const SIGN_MAT_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };

// PINEWOOD CINEMA: art-deco filmtheater met luifel vol lampjes, verticaal CINEMA-bord (9 m, met lampjes),
// filmposters, kassahokje, een terrazzo voorplein en een zijplein dat aansluit op de stoep van Downtown, en een
// parkeerterrein. Alle kanten zijn af (pilasters, posterkasten, nooduitgangen, airco op het dak).
// =========================================================
export function makeMarqueeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 132; // 11,6 x 1,5 m
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff6dc';
  ctx.fillRect(0, 0, 1024, 132);
  ctx.fillStyle = '#8c2335';
  fitLines(ctx, ['NOW SHOWING', 'DRIFT KINGS'], 16, 6, 992, 120, [0.75, 1.25], [{ weight: 800, role: 'sub' }, { role: 'name' }]);
  return signTexture(canvas);
}

export const BLADE_H = 8.7; // zichtbaar bordvlak (de kast is 9 m)
export function makeBladeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 121; // 1,35 x 8,7 m
  canvas.height = Math.round(121 * BLADE_H / 1.35);
  const H = canvas.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f4b41a';
  ctx.fillRect(0, 0, 121, H);
  ctx.fillStyle = '#8c2335';
  ctx.fillRect(8, 8, 105, H - 16);
  ctx.fillStyle = '#fff6dc';
  // letters onder elkaar, allemaal even groot (de breedste letter bepaalt de maat)
  const step = (H - 40) / 6;
  const px = Math.min(...'CINEMA'.split('').map((ch) => fitSize(ctx, ch, 100, step * 0.82)));
  'CINEMA'.split('').forEach((ch, i) => fitText(ctx, ch, 60.5, 20 + step * (i + 0.5), 100, step * 0.82, { maxPx: px }));
  return signTexture(canvas);
}

export function makePosterTexture(bg, fg, title) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 192);
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.arc(64, 62, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff6dc';
  // titel op twee regels (een woord per regel): zo blijft hij groot genoeg om te lezen
  const words = String(title).split(' ');
  const two = words.length > 1 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : words;
  const px = Math.min(...two.map((wd) => fitSize(ctx, wd, 124, 34)));
  two.forEach((wd, i) => fitText(ctx, wd, 64, 132 + i * 32, 124, 34, { maxPx: px }));
  return signTexture(canvas);
}

export const cinemaWallMat = makeToonMat(0x8c2335);
export const cinemaTrimMat = makeToonMat(0xf3e3c3);
export const cinemaGoldMat = makeToonMat(0xf4b41a);
export const cinemaRoofMat = registerSeasonalMat(0x4a3340, 0xf2f6fb);
export const marqueeBulbMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8 });
export const marqueeBulbGeo = new THREE.SphereGeometry(0.09, 6, 5);
const exitDoorMat = makeToonMat(0x5a1a26);
const unitMat = makeToonMat(0xb8bec2);
const posterColors = [['#2d4a7a', '#f4b41a', 'DRIFT KINGS'], ['#3f6b4a', '#d95d30', 'MOOSE LAKE'], ['#5a2d6b', '#5ec2d9', 'NIGHT RIDE'], ['#7a3a2a', '#f2c230', 'GOLD RUSH']];

// Lopend licht: de lampjes in twee groepen (om en om) die van helderheid wisselen. Het materiaal blijft hetzelfde
// object (ook na het samenvoegen van vaste delen), dus alleen de kleur verandert.
const BULB_ON = new THREE.Color(0xfff1b8);
const BULB_DIM = new THREE.Color(0xc98a3a);
const chaseMats = [new THREE.MeshBasicMaterial({ color: 0xfff1b8 }), new THREE.MeshBasicMaterial({ color: 0xc98a3a })];
export function updateCinema(elapsed) {
  const on = Math.floor(elapsed * 2.5) % 2;
  chaseMats[0].color.copy(on ? BULB_ON : BULB_DIM);
  chaseMats[1].color.copy(on ? BULB_DIM : BULB_ON);
}
// lampjes op een lijst punten, om en om in de twee groepen (twee meshes met elk één lijn)
function addBulbs(g, pts) {
  [0, 1].forEach((k) => {
    const geos = pts.filter((_, i) => i % 2 === k).map(([x, y, z]) => marqueeBulbGeo.clone().translate(x, y, z));
    if (geos.length) g.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(geos), chaseMats[k], 0.012, false));
  });
}
// losse dozen in één materiaal samenvoegen tot één mesh met lijn
function mergedBoxes(g, mat, boxes, outline = 0.02) {
  const geos = boxes.map(([w, h, d, x, y, z]) => new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  g.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(geos), mat, outline, false));
}
function posterCase(g, [bg, fg, title], x, y, z, rotY, map = null) {
  const p = new THREE.Group();
  const frame = createOutlinedMesh(new THREE.BoxGeometry(1.6, 2.3, 0.12), cinemaGoldMat, 0.025, false);
  p.add(frame);
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 2.05), new THREE.MeshBasicMaterial({ map: map || makePosterTexture(bg, fg, title), ...SIGN_MAT_OPTS }));
  poster.position.z = 0.07;
  p.add(poster);
  p.position.set(x, y, z);
  p.rotation.y = rotY;
  g.add(p);
}
// lampje boven een deur (wandlamp met gloed in de nacht)
function wallLamp(g, x, y, z, rotY) {
  const l = new THREE.Group();
  const cap = createOutlinedMesh(new THREE.BoxGeometry(0.34, 0.1, 0.3), cinemaGoldMat, 0.015, false);
  cap.position.set(0, 0.2, 0.12);
  l.add(cap);
  const glass = createOutlinedMesh(new THREE.BoxGeometry(0.24, 0.3, 0.22), marqueeBulbMat, 0.015, false);
  glass.position.set(0, 0, 0.12);
  l.add(glass);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 8), lampHaloMat);
  halo.position.set(0, 0, 0.2);
  halo.visible = false;
  l.add(halo);
  nightLampHalos.push(halo);
  l.position.set(x, y, z);
  l.rotation.y = rotY;
  g.add(l);
}

export function createCinemaBuilding__build() {
  const g = new THREE.Group();
  const w = 18.0, h = 8.5, d = 11.0;
  const zf = d * 0.5;

  const body = createOutlinedMesh(new THREE.BoxGeometry(w, h, d), cinemaWallMat, 0.06);
  body.position.y = h * 0.5;
  g.add(body);
  // Getrapte art-deco bovenrand met gouden randen langs de voorkant en de zijkanten
  const steps = [[w + 0.3, 0.5, h + 0.25], [w * 0.55, 0.9, h + 0.95], [w * 0.25, 0.9, h + 1.85]];
  const gold = [];
  steps.forEach(([bw, bh, by]) => {
    const step = createOutlinedMesh(new THREE.BoxGeometry(bw, bh, d * 0.6), cinemaTrimMat, 0.04, false);
    step.position.set(0, by, d * 0.2);
    g.add(step);
    const top = by + bh * 0.5;
    gold.push([bw + 0.06, 0.18, 0.08, 0, top - 0.09, zf + 0.04]);
    [-1, 1].forEach((sx) => gold.push([0.08, 0.18, d * 0.6, sx * (bw * 0.5 + 0.04), top - 0.09, d * 0.2]));
  });
  const roof = createOutlinedMesh(new THREE.BoxGeometry(w + 0.4, 0.3, d + 0.4), cinemaRoofMat, 0.04, false);
  roof.position.y = h + 0.05;
  g.add(roof);
  // Zonnewaaier op de bovenste trede: een gouden halve schijf met rode stralen (de kroon van het gebouw)
  const fanY = h + 2.3;
  const fan = createOutlinedMesh(new THREE.CylinderGeometry(1.7, 1.7, 0.2, 18, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), cinemaGoldMat, 0.03, false);
  fan.position.set(0, fanY, zf - 0.3);
  g.add(fan);
  const rays = [];
  for (let k = 0; k < 6; k++) {
    const a = Math.PI * (k + 0.5) / 6;
    rays.push(new THREE.BoxGeometry(0.12, 1.25, 0.04).translate(0, 0.78, 0).rotateZ(a - Math.PI / 2).translate(0, fanY, zf - 0.18));
  }
  // lijn-audit: de stralen zijn zelf lijnen op de waaier
  g.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(rays), cinemaWallMat));

  // Pilasters met gouden kop: voor, op beide zijgevels en achter (alle kanten af)
  const trims = [];
  [-8.2, -5.2, 5.2, 8.2].forEach((px) => {
    trims.push([0.6, h, 0.3, px, h * 0.5, zf + 0.12], [0.6, h, 0.3, px, h * 0.5, -zf - 0.12]);
    gold.push([0.76, 0.5, 0.42, px, h - 0.3, zf + 0.12], [0.76, 0.5, 0.42, px, h - 0.3, -zf - 0.12]);
  });
  [-1, 1].forEach((sx) => [-4.4, -1.2, 2.0].forEach((pz) => {
    trims.push([0.3, h, 0.6, sx * (w * 0.5 + 0.12), h * 0.5, pz]);
    gold.push([0.42, 0.5, 0.76, sx * (w * 0.5 + 0.12), h - 0.3, pz]);
  }));
  mergedBoxes(g, cinemaTrimMat, trims, 0.03);
  mergedBoxes(g, cinemaGoldMat, gold, 0.02);
  const base = createOutlinedMesh(new THREE.BoxGeometry(w + 0.2, 0.9, d + 0.2), cinemaTrimMat, 0.035, false);
  base.position.y = 0.45;
  g.add(base);

  // Zijgevels: twee posterkasten en een nooduitgang met afdakje en lampje
  [-1, 1].forEach((sx, i) => {
    const xw = sx * (w * 0.5 + 0.08);
    const rot = sx * Math.PI * 0.5;
    posterCase(g, posterColors[2 * i], xw, 2.3, -2.8, rot);
    posterCase(g, posterColors[2 * i + 1], xw, 2.3, 0.4, rot);
    const door = createOutlinedMesh(new THREE.BoxGeometry(0.1, 2.5, 1.8), exitDoorMat, 0.025, false);
    door.position.set(sx * (w * 0.5 + 0.04), 1.4, 3.75);
    g.add(door);
    const canopy = createOutlinedMesh(new THREE.BoxGeometry(1.0, 0.14, 2.4), cinemaGoldMat, 0.025, false);
    canopy.position.set(sx * (w * 0.5 + 0.5), 3.15, 3.75);
    g.add(canopy);
    wallLamp(g, sx * (w * 0.5 + 0.02), 2.7, 2.55, rot);
  });
  // Achterkant: dienstdeur met lampje; achter op het dak twee airco-kasten (geen toneelhuis meer: voegde niets toe)
  const back = createOutlinedMesh(new THREE.BoxGeometry(1.8, 2.5, 0.1), exitDoorMat, 0.025, false);
  back.position.set(3.4, 1.4, -zf - 0.04);
  g.add(back);
  wallLamp(g, 3.4, 3.35, -zf - 0.02, Math.PI);
  mergedBoxes(g, unitMat, [[1.6, 0.9, 1.0, 3.4, h + 0.65, -zf + 2.2], [1.6, 0.9, 1.0, -3.4, h + 0.65, -zf + 2.2]], 0.025);

  // Glazen deuren onder de luifel
  [-2.4, 0, 2.4].forEach((dx) => {
    const door = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.6), warmWindowMat));
    door.position.set(dx, 1.45, zf + 0.06);
    g.add(door);
    houseWindows.push({ mesh: door, timer: Math.random() * 10 });
    const frame = createOutlinedMesh(new THREE.BoxGeometry(2.1, 2.85, 0.1), cinemaGoldMat, 0.02, false);
    frame.position.set(dx, 1.45, zf + 0.02);
    g.add(frame);
  });

  // Luifel met lopende lampjes en "NOW SHOWING"-bord; ook lampjes langs de kopse kanten
  const marquee = createOutlinedMesh(new THREE.BoxGeometry(12.5, 1.9, 3.2), cinemaTrimMat, 0.045);
  marquee.position.set(0, 3.9, zf + 1.6);
  g.add(marquee);
  const mTex = makeMarqueeTexture();
  const mFace = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 1.5), new THREE.MeshBasicMaterial({ map: mTex, ...SIGN_MAT_OPTS }));
  mFace.position.set(0, 3.9, zf + 3.25);
  g.add(mFace);
  const mBulbs = [];
  for (let k = 0; k <= 40; k++) {
    const t = k / 40;
    [4.92, 2.88].forEach((by) => mBulbs.push([-6.1 + t * 12.2, by, zf + 3.24]));
  }
  [-1, 1].forEach((sx) => {
    for (let k = 0; k <= 9; k++) [4.92, 2.88].forEach((by) => mBulbs.push([sx * 6.29, by, zf + 0.15 + k * 0.32]));
  });
  addBulbs(g, mBulbs);

  // Verticaal CINEMA-bord: 9 m hoog (4,6..13,6), ruim boven de kroon uit, met lopende lampjes langs de rand
  const bladeY = 4.6 + 4.5;
  const blade = createOutlinedMesh(new THREE.BoxGeometry(0.5, 9.0, 1.6), cinemaGoldMat, 0.04, false);
  blade.position.set(0, bladeY, zf + 1.0);
  g.add(blade);
  const bTex = makeBladeTexture();
  const bBulbs = [];
  [1, -1].forEach((side) => {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.35, BLADE_H), new THREE.MeshBasicMaterial({ map: bTex, ...SIGN_MAT_OPTS }));
    face.position.set(side * 0.27, bladeY, zf + 1.0);
    face.rotation.y = side * Math.PI * 0.5;
    g.add(face);
    for (let y = 5.2; y <= 13.2; y += 0.4) [zf + 0.25, zf + 1.75].forEach((bz) => bBulbs.push([side * 0.3, y, bz]));
  });
  addBulbs(g, bBulbs);

  // Naast de deuren het logo van Pinewood Cinema in de posterkasten (de filmposters hangen op de zijgevels)
  const logoTex = logoSignTexture('cinema', { worldW: 1.35, worldH: 2.05, bg: '#fdf6e3', fit: 0.92 });
  posterCase(g, posterColors[0], -6.7, 1.9, zf + 0.08, 0, logoTex);
  posterCase(g, posterColors[1], 6.7, 1.9, zf + 0.08, 0, logoTex);

  g.userData.lightSpecs = { width: w * 0.94, yPos: h + 0.45, zFront: zf + 0.3 };
  return g;
}

export function createTicketBooth() {
  const g = new THREE.Group();
  const body = createOutlinedMesh(new THREE.CylinderGeometry(0.9, 0.95, 2.3, 10), cinemaTrimMat, 0.035);
  body.position.y = 1.15;
  g.add(body);
  const glass = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.9, 10, 1, true, -0.8, 1.6), warmWindowMat), 0.025);
  glass.position.y = 1.55;
  g.add(glass);
  const roof = createOutlinedMesh(new THREE.ConeGeometry(1.15, 0.8, 10), cinemaWallMat, 0.03, false);
  roof.position.y = 2.7;
  g.add(roof);
  const ball = createOutlinedMesh(new THREE.SphereGeometry(0.18, 8, 6), cinemaGoldMat, 0.02, false);
  ball.position.y = 3.2;
  g.add(ball);
  return g;
}

// Terrazzo: crème met spikkels (geen rode band langs de randen: afgewezen). Voor de deuren een halve zon in rood en goud;
// op het zijplein (de kant van Downtown) een art-deco ster in het midden met een gouden lijn in de lengte.
// Vlakken (lokaal): het voorplein voor de gevel en het zijplein naast het gebouw aan de kant van Downtown.
const FRONT = { x0: -12, x1: 15, z0: -3.5, z1: -0.75 };
const SIDE = { x0: 9, x1: 15, z0: -15.25, z1: -3.5 };
function makeTerrazzoTexture(r, { sunX = null, star = false }) {
  const ppm = TERRAZZO_PPM;
  const W = Math.round((r.x1 - r.x0) * ppm), H = Math.round((r.z1 - r.z0) * ppm);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  terrazzoSpeckles(ctx, W, H, 77 + W);
  const ink = (lw) => { ctx.lineWidth = lw * ppm; ctx.strokeStyle = '#2a1810'; ctx.stroke(); };
  if (sunX !== null) {
    // halve zon tegen de gevel (bovenkant van het beeld = de gevel)
    const cx = (sunX - r.x0) * ppm, R = 2.35 * ppm;
    for (let k = 0; k < 10; k++) {
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.arc(cx, 0, R, Math.PI * k / 10, Math.PI * (k + 1) / 10);
      ctx.closePath();
      ctx.fillStyle = k % 2 ? '#e3b64a' : '#b8403a';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(cx, 0, R, 0, Math.PI);
    ink(0.06);
  }
  if (star) {
    // achtpuntige ster in een gouden ring, met een gouden lijn in de lengte van het plein
    const cx = W / 2, cy = H * 0.5;
    ctx.lineWidth = 0.1 * ppm;
    ctx.strokeStyle = '#d9a63a';
    ctx.beginPath();
    ctx.moveTo(cx, 0.9 * ppm);
    ctx.lineTo(cx, H - 0.9 * ppm);
    ctx.stroke();
    ctx.fillStyle = '#efe2c8';
    ctx.beginPath();
    ctx.arc(cx, cy, 1.9 * ppm, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 0.25 * ppm;
    ctx.strokeStyle = '#d9a63a';
    ctx.stroke();
    ctx.beginPath();
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const rr = (k % 2 ? 0.75 : 1.6) * ppm;
      ctx[k === 0 ? 'moveTo' : 'lineTo'](cx + Math.sin(a) * rr, cy - Math.cos(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = '#b8403a';
    ctx.fill();
    ink(0.05);
    ctx.beginPath();
    ctx.arc(cx, cy, 0.4 * ppm, 0, Math.PI * 2);
    ctx.fillStyle = '#e3b64a';
    ctx.fill();
    ink(0.04);
  }
  return signTexture(canvas, 4);
}
function terrazzoPatch(g, r, opts) {
  const m = tagMap(new THREE.Mesh(new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0), makeToonMat(0xffffff, { map: makeTerrazzoTexture(r, opts), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })), 'paved');
  m.rotation.x = -Math.PI * 0.5;
  m.position.set((r.x0 + r.x1) * 0.5, 0.165, (r.z0 + r.z1) * 0.5);
  m.receiveShadow = true;
  g.add(m);
}

// Uitgaansplein (kant van Downtown): het zijplein, de strook naar Business en de hoek boven de bank (terrazzo in
// downtown.js) vormen één plein. Zes masten in twee rijen (langs de strook en langs Cedar Street) met lichtslingers
// kriskras erover, bistrotafeltjes eronder (omver te rijden) en plantenbakken met siergras langs de straatkant.
// Het zijplein zelf (bomen, bankje bij de posters) blijft vrij van slingers. Lokale maten (kavel van de bioscoop):
// rand van het kavel lx 15, rand van het blok lx 19, stoep langs Cedar Street van (21,2, 2,7) naar (28,9, -6,2),
// noordgevel van de bank van (28,9, -6,2) naar (21,3, -12,7).
const NIGHT_MASTS = { inner: [[16.8, -1.5], [16.8, -7.5], [16.8, -13.5]], outer: [[21.0, 0.6], [25.5, -4.0], [20.8, -11.3]] };
const NIGHT_TABLES = [[18.4, -3.4], [21.6, -2.6], [19.4, -6.6], [22.6, -6.0], [18.6, -9.8], [21.6, -9.0]];
const bulbWarmMat = new THREE.MeshBasicMaterial({ color: 0xffe08a });
const bulbAmberMat = new THREE.MeshBasicMaterial({ color: 0xffb35c });
const bistroChairMat = makeToonMat(0x2f4a3a);
const bistroTopMat = makeToonMat(0xf7ead9);
function buildNightPlaza(g, toWorld, yaw, surfaceY) {
  // hoogte (lokaal) van de vloer: plein 0,16, de strook loopt op naar de stoephoogte van Downtown
  const paveL = PAVE_Y - surfaceY + 0.012;
  const yAt = (lx) => (lx <= 15 ? 0.16 : lx >= 19 ? paveL : 0.16 + ((lx - 15) / 4) * (paveL - 0.16));

  // masten (vast: grote palen) met voetplaat en gouden knop
  const MAST_H = 4.7;
  [...NIGHT_MASTS.inner, ...NIGHT_MASTS.outer].forEach(([lx, lz]) => {
    const y = yAt(lx);
    cyl(g, 0.22, 0.26, 0.12, 10, ironMat, lx, y + 0.06, lz);
    cyl(g, 0.065, 0.085, MAST_H, 8, ironMat, lx, y + MAST_H * 0.5, lz);
    cyl(g, 0.13, 0.13, 0.22, 8, cinemaGoldMat, lx, y + MAST_H + 0.08, lz);
    const p = toWorld(lx, lz);
    hardColliders.push({ x: p.x, z: p.z, r: 0.3 });
  });

  // lichtslingers: draad met lampjes om de ~0,55 m, warm wit met af en toe amber; doorhangend naar lengte
  const top = ([lx, lz]) => new THREE.Vector3(lx, yAt(lx) + MAST_H - 0.2, lz);
  const [i1, i2, i3] = NIGHT_MASTS.inner;
  const [o1, o2, o3] = NIGHT_MASTS.outer;
  const runs = [[i1, i2], [i2, i3], [o1, o2], [o2, o3], [i1, o1], [i1, o2], [i2, o2], [i2, o3], [i3, o3]];
  const wires = [];
  const warm = [];
  const amber = [];
  let n = 0;
  runs.forEach(([a, b]) => {
    const A = top(a);
    const B = top(b);
    const len = A.distanceTo(B);
    const sag = 0.15 + len * 0.05;
    const steps = Math.max(4, Math.round(len / 0.55));
    const pts = [];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const p = A.clone().lerp(B, t);
      p.y -= Math.sin(t * Math.PI) * sag;
      pts.push(p);
    }
    wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), steps * 2, 0.015, 4));
    pts.forEach((p, k) => {
      if (k === 0 || k === steps) return;
      (n++ % 3 === 2 ? amber : warm).push(new THREE.SphereGeometry(0.08, 6, 5).translate(p.x, p.y - 0.1, p.z));
    });
  });
  // lijn-audit: de draad is zelf een lijn
  g.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(wires), ironMat));
  g.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(warm), bulbWarmMat, 0.012, false));
  g.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(amber), bulbAmberMat, 0.012, false));

  // bistrotafeltjes (tafel 0,75 m) met twee stoeltjes, zonder parasol (de slingers zijn het dak); los, omver te rijden
  NIGHT_TABLES.forEach(([lx, lz], i) => {
    const tg = new THREE.Group();
    cyl(tg, 0.22, 0.24, 0.04, 10, ironMat, 0, 0.02, 0);
    cyl(tg, 0.04, 0.04, 0.7, 6, ironMat, 0, 0.38, 0);
    cyl(tg, 0.4, 0.4, 0.05, 14, bistroTopMat, 0, 0.75, 0);
    [-1, 1].forEach((s) => {
      box(tg, 0.05, 0.44, 0.05, ironMat, s * 0.72, 0.22, 0);
      box(tg, 0.42, 0.05, 0.42, bistroChairMat, s * 0.72, 0.46, 0);
      box(tg, 0.05, 0.48, 0.42, bistroChairMat, s * 0.92, 0.72, 0);
    });
    const p = toWorld(lx, lz);
    const y = surfaceY + yAt(lx);
    tg.position.set(p.x, y, p.z);
    tg.rotation.y = yaw + 0.4 + i * 0.9;
    scene.add(tg);
    registerDestructible(tg, p.x, y, p.z, 0.7, 'small', 8, 'Cafe table');
  });

  // plantenbakken met siergras langs de stoep van Cedar Street (de straatkant van het plein)
  [[22.83, -0.25], [24.59, -2.3]].forEach(([lx, lz]) => placePlanter(toWorld, yaw, surfaceY + paveL, lx, lz, 2.2, 0.857));
}

export function buildCinema() {
  const lot = ruralLots.find((l) => l.type === 'cinema');
  if (!lot) return;
  const { x: baseX, z: baseZ, yaw } = lot;
  const surfaceY = lot.roadY - 0.02;
  const g = new THREE.Group();
  g.position.set(baseX, surfaceY, baseZ);
  g.rotation.y = yaw;
  scene.add(g);
  const toWorld = (lx, lz) => {
    const w = rotateLocal(lx, lz, yaw);
    return { x: baseX + w.x, z: baseZ + w.z };
  };
  const plazaY = surfaceY + 0.16;

  // Parkeerplaats (lz -0,75 .. 18,4) en het plein rond het gebouw; aan de kant van Downtown (+x) loopt het plein door
  // tot de rand van het kavel (zijplein). Het asfalt begint precies waar het plein ophoudt en loopt opzij tot
  // dezelfde rand (lx 15): geen asfalt onder de stoep en geen stoep die over het gras uitsteekt.
  // Twee rijen vakken met de neus naar de bioscoop; achter elke rij een rijbaan van één strook (PARK_AISLE_ONE,
  // 4,8 m, eenrichting: zijtakken van de inrit tussen de rijen in): rij A (lz 1,9) kijkt achteruit op de neuzen van
  // rij B, rij B op de rand van het asfalt aan de weg.
  const ROW_A = 1.9;
  const ROW_B = ROW_A + PARK_BAY_D + PARK_AISLE_ONE; // 11,3
  const slabH = 3.2;
  const PAD = { x0: -14.5, x1: 15, z0: FRONT.z1, z1: ROW_B + PARK_BAY_D * 0.5 + PARK_AISLE_ONE }; // 18,4
  const pad = tagMap(new THREE.Mesh(new THREE.BoxGeometry(PAD.x1 - PAD.x0, slabH, PAD.z1 - PAD.z0), storeAsphaltMat), 'paved');
  pad.position.set((PAD.x0 + PAD.x1) * 0.5, -slabH * 0.5, (PAD.z0 + PAD.z1) * 0.5);
  pad.receiveShadow = true;
  g.add(pad);
  const plinth = createOutlinedMesh(new THREE.BoxGeometry(27, slabH + 0.16, 14.5), sidewalkMat, 0.04, false, true);
  plinth.position.set(1.5, -slabH * 0.5 + 0.08, -8.0);
  g.add(plinth);
  terrazzoPatch(g, FRONT, { sunX: 0 });
  terrazzoPatch(g, SIDE, { star: true });

  // Het zijplein loopt over de hele lengte door tot het uitgaansplein van Business (de strook van 4 m tussen het
  // kavel en het blok, glooiend van pleinhoogte naar stoephoogte), in dezelfde terrazzo: één plein, één vloer
  const gapW = 4.0;
  const rise = PAVE_Y - plazaY;
  const joinLen = FRONT.z1 - SIDE.z0;
  const joinW = Math.hypot(gapW + 0.1, rise);
  const joinGeo = new THREE.BoxGeometry(joinW, 0.6, joinLen);
  const uv = joinGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * joinW, uv.getY(i) * joinLen); // uv in meters
  const join = createOutlinedMesh(joinGeo, terrazzoMat, 0.03, false, true);
  join.rotation.z = Math.atan2(rise, gapW + 0.1);
  join.position.set(15 + gapW * 0.5 - 0.05, 0.16 - 0.3 + rise * 0.5, (SIDE.z0 + FRONT.z1) * 0.5);
  g.add(tagMap(join, 'paved'));

  const building = createCinemaBuilding();
  building.position.set(0, 0.16, -9.0);
  g.add(building);

  const booth = createTicketBooth();
  booth.position.set(-9.5, 0.16, -1.2);
  g.add(booth);

  // Parkeervakken (standaardmaat) aan weerszijden van de inrit: twee rijen die allebei met de neus naar de
  // bioscoop staan, elk met een eigen rijbaan van 4,8 m erachter (z 4,2..9,0 en 13,6..18,4; daar komt de inrit op uit)
  const stripeGeo = new THREE.PlaneGeometry(0.16, PARK_BAY_D);
  const stopGeo = new THREE.BoxGeometry(1.55, 0.1, 0.22);
  const stopOff = PARK_BAY_D * 0.5 - 0.45;
  [[-14.0, -3.6], [3.6, 14.0]].forEach(([x0, x1]) => {
    for (let k = 0; x0 + k * PARK_BAY_W <= x1 + 0.01; k++) {
      const lx = x0 + k * PARK_BAY_W;
      [[ROW_A, -1], [ROW_B, -1]].forEach(([rowZ, stopSide]) => {
        const stripe = new THREE.Mesh(stripeGeo, storeLineMat);
        stripe.rotation.x = -Math.PI * 0.5;
        stripe.position.set(lx, 0.02, rowZ);
        g.add(stripe);
        if (lx < x1 - 0.1) {
          const stop = new THREE.Mesh(stopGeo, wheelStopMat);
          stop.position.set(lx + PARK_BAY_W * 0.5, 0.05, rowZ + stopSide * stopOff);
          g.add(stop);
          markBay(stop, rowZ);
        }
      });
    }
  });

  // Zijplein (kant van Downtown): twee bomen in een rooster, een bankje dat naar de posters op de zijgevel kijkt
  // tussen twee plantenbakken met siergras, lantaarns en een prullenbak
  const grateMat = makeToonMat(0x3b3532);
  const plazaTree = (lx, lz) => {
    const p = toWorld(lx, lz);
    const tree = createParkTree();
    tree.position.set(p.x, plazaY, p.z);
    scene.add(tree);
    registerDestructible(tree, p.x, plazaY, p.z, 0.7, 'tree', 15, 'Plaza tree');
    markLastPlanted();
    const grate = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.04, 1.3), grateMat);
    grate.position.set(lx, 0.18, lz);
    g.add(grate);
  };
  plazaTree(13.3, -13.2);
  plazaTree(13.3, -6.8);
  const bp = toWorld(14.0, -10.0);
  createBenchAt(bp.x, plazaY, bp.z, yaw - Math.PI * 0.5);
  placePlanter(toWorld, yaw, plazaY, 14.3, -11.7, 1.5, Math.PI * 0.5);
  placePlanter(toWorld, yaw, plazaY, 14.3, -8.3, 1.5, Math.PI * 0.5);
  // (vooraan geven de masten van het uitgaansplein het licht; alleen achterin nog een lantaarn)
  [[14.3, -14.5]].forEach(([lx, lz]) => {
    const p = toWorld(lx, lz);
    createStreetLantern(p.x, p.z, plazaY);
  });
  const tb = toWorld(11.6, -14.6);
  createTrashBinAt(tb.x, plazaY, tb.z);

  buildNightPlaza(g, toWorld, yaw, surfaceY);

  // Smalle kant (links, 3 m): rustig gehouden, alleen een lantaarn bij het kassahokje
  const lp = toWorld(-11.4, -2.0);
  createStreetLantern(lp.x, lp.z, plazaY);

  g.updateMatrixWorld(true);
  addRoofStringLights(building, building.userData.lightSpecs.width, building.userData.lightSpecs.yPos, building.userData.lightSpecs.zFront);

  [-6, 0, 6].forEach((cx) => {
    const p = toWorld(cx, -9.0);
    hardColliders.push({ x: p.x, z: p.z, r: 5.4 });
  });
  const bc = toWorld(-9.5, -1.2);
  hardColliders.push({ x: bc.x, z: bc.z, r: 1.0 });

  // Warme gloed onder de luifel 's avonds
  const glowPos = toWorld(0, -1.0);
  const glow = new THREE.PointLight(0xffc870, 0, 28, 1.5);
  glow.position.set(glowPos.x, surfaceY + 4.5, glowPos.z);
  scene.add(glow);
  dinerNightLights.push(glow);
}
buildCinema();



// =========================================================
// Kaart: gebouwen krijgen hun soort mee (zie map-tags.js)
export function createCinemaBuilding(...args) { return declareScale(tagMap(createCinemaBuilding__build(...args), 'leisure'), { kind: 'work', door: 2.6, doorW: 1.9, window: 1.6 }); }
