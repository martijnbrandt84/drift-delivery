import { declareScale } from '../core/scale.js';
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, makeToonMat, registerSeasonalMat, createOutlinedMesh, addOutline, addFrameOutline } from '../core/scene-setup.js';
import { ruralLots } from '../world/water-lots.js';
import { hardColliders, registerDestructible, markLastPlanted, destructibles, syncInstancedDestructible } from '../physics/demolition.js';
import { LOOKOUT_HILL } from '../world/landscape.js';
import { clearVegetationAround } from '../world/vegetation.js';
import { getClosestNetworkRoad } from '../world/roads.js';
import { getTerrainHeight, getTerrainCoverHeight, getLocalSlope } from '../world/terrain.js';
import { houseWindows, warmWindowMat, createLogCabin, PARK_BAY_W, PARK_BAY_D, PARK_AISLE, markBay, nightLampHalos, lampHaloMat, streetLampGlow, chimneySmokes, createBenchAt } from './town.js';
import { buildWoodenCoaster, updateCoasters } from './coaster.js';
import { updateCinema } from './cinema.js';
import { createCarousel, createFerrisWheel, createBigTop, createFoodStand, updateFairRides } from './fair-rides.js';
import { createRoadSign } from '../world/scenery.js';
import { buildPickupTruckMesh, parkedCars } from '../vehicles/vehicles.js';
import { createPineFast, createDeciduousTreeFast, createShrubFast, plantNaturalGrove } from '../world/props.js';
import { plantForestPatch, lotBoxDist, lotLocal, edgeWobble, renderForestSpots, nearHomeLot } from '../world/island-scenery.js';
import { tagMap } from '../core/map-tags.js';
import { createLogPile } from '../physics/log-piles.js';
import { markDynamic } from '../core/static.js';
import { fitText, signCanvas, signTexture } from '../core/sign-text.js';
import { logoSignTexture } from '../core/logos.js';

// Tekst op borden: altijd net vóór het bord tekenen (geen flikkeren/wegvallen op afstand)
// Borden: echte sRGB-kleuren en geen filmische tonemapping, zodat rood rood blijft en tekst scherp is
const SIGN_MAT_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };
// =========================================================
// NIEUWE PLEKKEN: STRANDCAMPING, ZAGERIJ & HERFSTKERMIS
// Lokale assen per kavel: lx langs de weg, lz richting de weg (+). De oprit loopt over lx = 0.
// =========================================================
const logWallMat = registerSeasonalMat(0x8a5a33, 0x9a7a62);
const darkWoodMat = makeToonMat(0x5a3520);
const lightWoodMat = registerSeasonalMat(0xd9b07a, 0xe8dccb);
const roofGreenMat = registerSeasonalMat(0x3f6b4a, 0xf2f6fb);
const roofRedMat = registerSeasonalMat(0xa8402f, 0xf2f6fb);
const gravelMat = registerSeasonalMat(0xc2ab88, 0xe8eff6);
const stoneGreyMat = makeToonMat(0x8d8379);
const whiteMat = makeToonMat(0xf6f2ea);
const steelMat = makeToonMat(0x7a838c);
const sawBladeMat = makeToonMat(0xc9d2da);
const creamMat = makeToonMat(0xf7ead9);
const bulbMats = [0xffd23f, 0xff6a4a, 0x5ef2d6, 0xf7f7f7].map((c) => new THREE.MeshBasicMaterial({ color: c }));
const bulbGeo = new THREE.SphereGeometry(0.11, 6, 5);

const nightLights = [];
const fireFlames = [];

function lotFrame(lot) {
  const c = Math.cos(lot.yaw);
  const s = Math.sin(lot.yaw);
  const toWorld = (lx, lz) => ({ x: lot.x + lx * c + lz * s, z: lot.z - lx * s + lz * c });
  const g = new THREE.Group();
  g.position.set(lot.x, lot.roadY - 0.16, lot.z);
  g.rotation.y = lot.yaw;
  scene.add(g);
  const collide = (lx, lz, r) => {
    const w = toWorld(lx, lz);
    hardColliders.push({ x: w.x, z: w.z, r });
  };
  return { g, toWorld, collide };
}

function entranceSign(lot, lines, kind) {
  const ax = Math.cos(lot.yaw);
  const az = -Math.sin(lot.yaw);
  const tx = lot.x - lot.roadX;
  const tz = lot.z - lot.roadZ;
  const tl = Math.hypot(tx, tz) || 1;
  const sx = lot.roadX + ax * 6.5 + (tx / tl) * 3.5;
  const sz = lot.roadZ + az * 6.5 + (tz / tl) * 3.5;
  createRoadSign(sx, sz, getTerrainHeight(sx, sz), lot.yaw, lines, kind);
}

function smallCabin(w, h, d, wallMat, roofMat) {
  const g = new THREE.Group();
  const body = createOutlinedMesh(new THREE.BoxGeometry(w, h, d), wallMat, 0.045);
  body.position.y = h * 0.5 + 0.1;
  g.add(body);
  const shape = new THREE.Shape();
  shape.moveTo(-(w * 0.5 + 0.35), 0);
  shape.lineTo(0, 1.5);
  shape.lineTo(w * 0.5 + 0.35, 0);
  shape.closePath();
  const rGeo = new THREE.ExtrudeGeometry(shape, { depth: d + 0.6, bevelEnabled: false });
  rGeo.translate(0, 0, -(d + 0.6) * 0.5);
  const roof = createOutlinedMesh(rGeo, roofMat, 0.05);
  roof.position.y = h + 0.1;
  g.add(roof);
  // deur en raam staan op de vloer van de veranda (0,35 m): de deur begint op de vloer, het raam zit boven de
  // rugleuning van het bankje ervoor, in een crème kozijn met vensterbank
  const floorY = 0.35;
  const door = createOutlinedMesh(new THREE.BoxGeometry(0.9, 2.1, 0.1), darkWoodMat, 0.025, false);
  door.position.set(-w * 0.22, floorY + 1.05, d * 0.5 + 0.04);
  g.add(door);
  const winY = floorY + 1.15 + 0.5;
  const frame = createOutlinedMesh(new THREE.BoxGeometry(1.3, 1.2, 0.08), creamMat, 0.02, false);
  frame.position.set(w * 0.22, winY, d * 0.5 + 0.03);
  g.add(frame);
  const sill = createOutlinedMesh(new THREE.BoxGeometry(1.5, 0.08, 0.22), creamMat, 0.015, false);
  sill.position.set(w * 0.22, winY - 0.62, d * 0.5 + 0.1);
  g.add(sill);
  const win = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.0), warmWindowMat));
  win.position.set(w * 0.22, winY, d * 0.5 + 0.08);
  g.add(win);
  houseWindows.push({ mesh: win, timer: Math.random() * 10 });
  return declareScale(g, { kind: 'small', door: 2.1, doorW: 0.9, window: 1.0 });
}

function picnicTable(mat) {
  const g = new THREE.Group();
  const top = createOutlinedMesh(new THREE.BoxGeometry(1.8, 0.1, 0.9), mat, 0.025, false);
  top.position.y = 0.7; // blad op 0,75 m (OBJECTS.table)
  g.add(top);
  [-0.65, 0.65].forEach((bz) => {
    const bench = createOutlinedMesh(new THREE.BoxGeometry(1.8, 0.1, 0.32), mat, 0.02, false);
    bench.position.set(0, 0.45, bz);
    g.add(bench);
  });
  const leg = createOutlinedMesh(new THREE.BoxGeometry(0.14, 0.66, 0.6), darkWoodMat, 0.02, false);
  leg.position.y = 0.33;
  g.add(leg);
  return g;
}

// ---------------------------------------------------------
// STRANDCAMPING
// ---------------------------------------------------------
function createTent__build(colorHex) {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-1.4, 0);
  shape.lineTo(0, 1.7);
  shape.lineTo(1.4, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 2.8, bevelEnabled: false });
  geo.translate(0, 0, -1.4);
  const tent = createOutlinedMesh(geo, registerSeasonalMat(colorHex, 0xf2f6fb), 0.04);
  g.add(tent);
  const flap = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.1), makeToonMat(0x2b2b2b));
  flap.position.set(0, 0.55, 1.42);
  g.add(flap);
  return g;
}

function createCaravan__build(stripeHex) {
  const g = new THREE.Group();
  const body = createOutlinedMesh(new THREE.CapsuleGeometry(1.15, 3.0, 4, 10), whiteMat, 0.045);
  body.rotation.z = Math.PI * 0.5;
  body.scale.set(1, 1, 0.95);
  body.position.y = 1.55;
  g.add(body);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.3, 2.22), makeToonMat(stripeHex));
  stripe.position.y = 1.25;
  g.add(stripe);
  const win = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.6), warmWindowMat));
  win.position.set(0.9, 1.85, 1.1);
  g.add(win);
  houseWindows.push({ mesh: win, timer: Math.random() * 10 });
  const door = createOutlinedMesh(new THREE.BoxGeometry(0.7, 1.5, 0.08), makeToonMat(stripeHex), 0.02, false);
  door.position.set(-0.8, 1.3, 1.08);
  g.add(door);
  [-1, 1].forEach((side) => {
    const wheel = createOutlinedMesh(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 10), makeToonMat(0x2b2b2b), 0.02, false);
    wheel.rotation.x = Math.PI * 0.5;
    wheel.position.set(0.3, 0.4, side * 1.0);
    g.add(wheel);
  });
  const hitch = createOutlinedMesh(new THREE.BoxGeometry(1.2, 0.12, 0.12), steelMat, 0.015, false);
  hitch.position.set(2.7, 0.5, 0);
  g.add(hitch);
  return g;
}

export function createCampfire() {
  const g = new THREE.Group();
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    const stone = createOutlinedMesh(new THREE.DodecahedronGeometry(0.22, 0), stoneGreyMat, 0.02, false);
    stone.position.set(Math.cos(a) * 0.9, 0.15, Math.sin(a) * 0.9);
    g.add(stone);
  }
  [0, Math.PI / 2].forEach((rot) => {
    const log = createOutlinedMesh(new THREE.CylinderGeometry(0.12, 0.12, 1.3, 6), darkWoodMat, 0.02, false);
    log.rotation.z = Math.PI * 0.5;
    log.rotation.y = rot;
    log.position.y = 0.18;
    g.add(log);
  });
  [[0xff8a2a, 0.45, 1.1], [0xffd23f, 0.28, 0.8]].forEach(([hex, r, h]) => {
    const flame = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), new THREE.MeshBasicMaterial({ color: hex }));
    flame.position.y = 0.25 + h * 0.5;
    g.add(flame);
    fireFlames.push({ mesh: flame, baseH: h });
    markDynamic(flame); // draait/beweegt (zie core/static.js)
  });
  const light = new THREE.PointLight(0xff8a3a, 0, 22, 1.6);
  light.position.y = 1.2;
  g.add(light);
  nightLights.push({ light, day: 0, night: 3.0 });
  return g;
}

// ---------- Wegmotel (vervangt de camping) ----------
function motelSignTexture(lines, bg = '#1d2733', border = '#f4c430', w = 512, h = 256) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = border;
  ctx.lineWidth = Math.round(h * 0.05);
  ctx.strokeRect(ctx.lineWidth, ctx.lineWidth, w - ctx.lineWidth * 2, h - ctx.lineWidth * 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // [tekst, kleur, grootste lettergrootte, midden y]: zo groot als past binnen de rand
  lines.forEach(([text, color, size, y]) => {
    ctx.fillStyle = color;
    fitText(ctx, text, w / 2, y, w - ctx.lineWidth * 4, size * 1.18, { maxPx: size });
  });
  const tex = Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace });
  tex.needsUpdate = true;
  return tex;
}

function buildMotel(lot) {
  const { g, collide, toWorld } = lotFrame(lot);
  // Klassiek motelpalet: crèmewit, steenrood en mintgroene deuren
  const wallMat = makeToonMat(0xf6f1e7);
  const trimMat = makeToonMat(0xb8412f);
  const doorMint = makeToonMat(0x7fc8b8);
  const doorMats = [doorMint, doorMint, doorMint];
  const asphalt = makeToonMat(0x4a474c);
  const lineMat = makeToonMat(0xf2ede4);
  const roofMat = registerSeasonalMat(0x3f444c, 0xf2f6fb);

  // Parkeerterrein voor de kamers: vakken lz -4,3..0,3 (neus naar de kamers), daarachter precies één rijbaan
  // (PARK_AISLE) tot de voorrand van het asfalt; de oprit (water-lots, drivewayStopShort) komt daar op uit
  const BAY_REAR = -2.0 + PARK_BAY_D / 2;
  const PAD_FRONT = BAY_REAR + PARK_AISLE;
  const PAD_BACK = -6.5;
  const pad = tagMap(new THREE.Mesh(new THREE.BoxGeometry(32, 0.3, PAD_FRONT - PAD_BACK), asphalt), 'paved');
  pad.position.set(1.0, 0.0, (PAD_FRONT + PAD_BACK) / 2);
  g.add(pad);

  // L-vormig gebouw: lange rij kamers achteraan en een korte vleugel links, kantoor rechts
  const building = tagMap(new THREE.Group(), 'shop');
  g.add(building);
  const roomRow = (x0, z0, len, alongX, firstNo) => {
    const depth = 6.0;
    const h = 3.3;
    const cx = alongX ? x0 + len / 2 : x0 - depth / 2;
    const cz = alongX ? z0 - depth / 2 : z0 + len / 2;
    const w = alongX ? len : depth;
    const d = alongX ? depth : len;
    const body = createOutlinedMesh(new THREE.BoxGeometry(w, h, d), wallMat, 0.05);
    body.position.set(cx, h / 2 + 0.15, cz);
    building.add(body);
    const roof = createOutlinedMesh(new THREE.BoxGeometry(w + 0.6, 0.35, d + 0.6), roofMat, 0.04);
    roof.position.set(cx, h + 0.32, cz);
    building.add(roof);
    // Overdekte galerij langs de kamerdeuren
    const canopy = createOutlinedMesh(new THREE.BoxGeometry(alongX ? len : 2.2, 0.2, alongX ? 2.2 : len), trimMat, 0.03, false);
    canopy.position.set(alongX ? cx : x0 + 1.1, h + 0.05, alongX ? z0 + 1.1 : cz);
    building.add(canopy);
    const walk = createOutlinedMesh(new THREE.BoxGeometry(alongX ? len : 2.2, 0.2, alongX ? 2.2 : len), makeToonMat(0xd8d2c4), 0.02, false, true);
    walk.position.set(alongX ? cx : x0 + 1.1, 0.2, alongX ? z0 + 1.1 : cz);
    building.add(walk);
    const rooms = Math.floor(len / 3.4);
    for (let k = 0; k < rooms; k++) {
      const t = (k + 0.5) * (len / rooms);
      const px = alongX ? x0 + t : x0;
      const pz = alongX ? z0 : z0 + t;
      const door = createOutlinedMesh(new THREE.BoxGeometry(alongX ? 0.95 : 0.08, 2.1, alongX ? 0.08 : 0.95), doorMats[k % 3], 0.015, false);
      door.position.set(px - (alongX ? 0.8 : -0.04), 1.2, pz + (alongX ? 0.04 : 0.8));
      building.add(door);
      // raam op woonhuismaat (1,3 m hoog, onderkant ~0,9 m boven de galerij)
      const win = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.3), warmWindowMat));
      win.position.set(px + (alongX ? 0.68 : 0.05), 1.85, pz + (alongX ? 0.05 : -0.68));
      if (!alongX) win.rotation.y = Math.PI / 2;
      building.add(win);
      houseWindows.push({ mesh: win, timer: Math.random() * 10 });
      // Posten van de galerij
      const post = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.14, h - 0.1, 0.14), trimMat), 0.02);
      post.position.set(alongX ? x0 + (k + 1) * (len / rooms) - 0.1 : x0 + 2.1, h / 2 + 0.1, alongX ? z0 + 2.1 : z0 + (k + 1) * (len / rooms) - 0.1);
      building.add(post);
    }
    for (let k = 0; k <= Math.round(len / 3); k++) {
      const pc = toWorld(alongX ? x0 + k * 3 : x0 - depth / 2, alongX ? z0 - depth / 2 : z0 + k * 3);
      hardColliders.push({ x: pc.x, z: pc.z, r: 3.1 });
    }
  };
  roomRow(-14, -6.5, 22, true, 1);       // rij achteraan: kamers 1-6
  roomRow(-8.0, -6.5, 10.5, false, 7);   // vleugel links: kamers 7-9
  declareScale(building, { kind: 'home', door: 2.1, doorW: 0.95, window: 1.3 }); // kamers op woonhuismaat

  // Kantoor met glazen pui en bord
  {
    const office = createOutlinedMesh(new THREE.BoxGeometry(6.5, 4.2, 6.5), wallMat, 0.05);
    office.position.set(11.5, 2.25, -9.5);
    building.add(office);
    const oRoof = createOutlinedMesh(new THREE.BoxGeometry(7.3, 0.4, 7.3), trimMat, 0.04);
    oRoof.position.set(11.5, 4.5, -9.5);
    building.add(oRoof);
    const glass = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.4), warmWindowMat));
    glass.position.set(11.5, 1.7, -6.22);
    building.add(glass);
    houseWindows.push({ mesh: glass, timer: Math.random() * 10 });
    const boardBack = createOutlinedMesh(new THREE.BoxGeometry(4.4, 0.95, 0.14), makeToonMat(0xfdf8ee), 0.02, false);
    boardBack.position.set(11.5, 3.75, -6.18);
    building.add(boardBack);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.8), new THREE.MeshBasicMaterial({ map: motelSignTexture([['OFFICE', '#b8412f', 88, 66]], '#fdf8ee', '#b8412f', 640, 128), ...SIGN_MAT_OPTS }));
    board.position.set(11.5, 3.75, -6.09);
    building.add(board);
    for (let k = 0; k < 7; k++) {
      const stripe = createOutlinedMesh(new THREE.BoxGeometry(0.78, 0.1, 1.1), k % 2 ? makeToonMat(0xf6f1e7) : trimMat, 0.012, false);
      stripe.position.set(9.15 + k * 0.78, 3.05, -5.7);
      stripe.rotation.x = 0.3;
      building.add(stripe);
    }
    [[9.1, 1.6, 0xdfe8ee, 'Ice machine'], [14.0, 1.9, 0xd62839, 'Vending machine']].forEach(([lx, hgt, col, name]) => {
      const box = new THREE.Group();
      const body = createOutlinedMesh(new THREE.BoxGeometry(1.0, hgt, 0.8), makeToonMat(col), 0.02, false);
      body.position.y = hgt / 2;
      box.add(body);
      const w = toWorld(lx, -5.6);
      const by = lot.roadY - 0.16 + 0.2;
      box.position.set(w.x, by, w.z);
      box.rotation.y = lot.yaw;
      scene.add(box);
      registerDestructible(box, w.x, by, w.z, 0.6, 'small', 6, name);
    });
    [[11.5, -9.5]].forEach(([lx, lz]) => {
      const p = toWorld(lx, lz);
      hardColliders.push({ x: p.x, z: p.z, r: 4.4 });
    });
  }

  // Belijning van de parkeervakken voor de kamers
  for (let k = 0; k <= 5; k++) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.15, PARK_BAY_D), lineMat); // standaardmaat
    line.rotation.x = -Math.PI / 2;
    line.position.set(-5.0 + k * PARK_BAY_W, 0.16, -2.0);
    g.add(line);
  }
  // Stootranden achter in de vijf vakken (aan de kant van de kamers; je parkeert met de neus naar de deur)
  const wheelStopMat = makeToonMat(0xcfc8be);
  for (let k = 0; k < 5; k++) {
    const stop = createOutlinedMesh(new THREE.BoxGeometry(1.55, 0.1, 0.22), wheelStopMat, 0.015, false);
    stop.position.set(-5.0 + (k + 0.5) * PARK_BAY_W, 0.2, -2.0 - (PARK_BAY_D * 0.5 - 0.35));
    g.add(stop);
    markBay(stop, -2.0);
  }

  // Klein omheind zwembad rechts naast de vakken (niet erachter: de rijbaan achter vak 5 blijft vrij), op het asfalt
  {
    const PW = 8.0, PD = 6.5, PX = 12.5, PZ = 4.25; // deck x 8,5..16,5, z 1,0..7,5
    const deck = createOutlinedMesh(new THREE.BoxGeometry(PW, 0.2, PD), makeToonMat(0xe2d2b4), 0.02, false, true);
    deck.position.set(PX, 0.2, PZ);
    g.add(deck);
    const water = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.06, 3.6), new THREE.MeshBasicMaterial({ color: 0x5fd0e6 }));
    water.position.set(PX, 0.32, PZ);
    g.add(water);
    const fenceMat = makeToonMat(0xf6f2ea);
    const x0 = PX - PW / 2, x1 = PX + PW / 2, z0 = PZ - PD / 2, z1 = PZ + PD / 2;
    [[PX, z0, PW, 0.08], [PX, z1, PW, 0.08], [x0, PZ, 0.08, PD], [x1, PZ, 0.08, PD]].forEach(([fx, fz, fw, fd]) => {
      const rail = addOutline(new THREE.Mesh(new THREE.BoxGeometry(fw, 0.08, fd), fenceMat), 0.019);
      rail.position.set(fx, 1.1, fz);
      g.add(rail);
    });
    for (let a = 0; a < 14; a++) {
      const t = a / 14;
      const per = [[x0 + t * PW, z0], [x0 + t * PW, z1], [x0, z0 + t * PD], [x1, z0 + t * PD]];
      per.forEach(([px, pz]) => {
        const post = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.08), fenceMat), 0.014);
        post.position.set(px, 0.6, pz);
        g.add(post);
      });
    }
    // twee botsrondjes over de lengte (één groot rondje stak tot in de rijbaan)
    [PX - 0.7, PX + 0.7].forEach((cx) => {
      const p = toWorld(cx, PZ);
      hardColliders.push({ x: p.x, z: p.z, r: PD / 2 + 0.05 });
    });
  }

  // Neonzuil aan de weg: MOTEL + VACANCY (gloeit 's nachts)
  {
    // Dwars op de weg gedraaid, zodat het verkeer uit beide richtingen het bord ziet aankomen
    const pyl = new THREE.Group();
    pyl.position.set(-12.5, 0, 15.5);
    pyl.rotation.y = Math.PI / 2;
    g.add(pyl);
    const pole = createOutlinedMesh(new THREE.BoxGeometry(0.45, 7.5, 0.45), trimMat, 0.03);
    pole.position.set(0, 3.75, 0);
    pyl.add(pole);
    const tex = motelSignTexture([['MOTEL', '#c8321f', 150, 105], ['VACANCY', '#1f8a4c', 58, 202]], '#fdf8ee', '#b8412f');
    [1, -1].forEach((side) => {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.1), new THREE.MeshBasicMaterial({ map: tex, ...SIGN_MAT_OPTS }));
      face.position.set(0, 7.4, side * 0.2);
      if (side < 0) face.rotation.y = Math.PI;
      pyl.add(face);
    });
    const frame = createOutlinedMesh(new THREE.BoxGeometry(4.5, 2.4, 0.3), trimMat, 0.03);
    frame.position.set(0, 7.4, 0);
    pyl.add(frame);
    const glow = new THREE.PointLight(0xff5a5a, 0, 22, 1.6);
    glow.position.set(0, 7.4, 1.0);
    pyl.add(glow);
    nightLights.push({ light: glow, day: 0, night: 2.6 });
    const p = toWorld(-12.5, 15.5);
    hardColliders.push({ x: p.x, z: p.z, r: 0.6 });
  }

  // Twee geparkeerde pickups bij de kamers
  [[-3.7, -2.0, 0x3f78a8, 'Motel Pickup'], [4.1, -2.0, 0x8a5a3c, 'Brown Pickup']].forEach(([lx, lz, col, name]) => {
    const truck = buildPickupTruckMesh(col, name);
    const p = toWorld(lx, lz);
    truck.root.position.set(p.x, lot.roadY - 0.16 + 0.22, p.z);
    truck.root.rotation.y = lot.yaw + Math.PI;
    scene.add(truck.root);
    parkedCars.push(truck);
  });

  // Natuurlijk bos naast en achter het motel aan de landkant (aansluitend op het bos in het oosten): een bosvlak
  // met open plekken dat naar het terrein toe luchtiger wordt; niet op de klif, het strand of het terrein
  {
    const blocked = (x, z) => {
      if (lotBoxDist(lot, x, z, lot.flatBox) < edgeWobble(x, z, 2)) return true;
      const [lx, lz] = lotLocal(lot, x, z);
      if (lz > 6 && Math.abs(lx) < 16) return true; // de voorkant en de oprit vrij
      if (Math.hypot(lx + 12.5, lz - 15.5) < 5) return true; // het bord
      if (lz < -17) return true; // achter het motel ligt de klif naar zee
      return getTerrainHeight(x, z) < 1.4; // niet op het strand
    };
    const edgeDist = (x, z) => lotBoxDist(lot, x, z);
    // westkant: een bosvlak met open plekken op het lege plateau; oostkant: de rand naar het bestaande bos opvullen
    [[-34, -2, 42, 11, 0.6], [24, -4, 30, 13, 0.5]].forEach(([lx, lz, r, seed, coverage]) => {
      const w = toWorld(lx, lz);
      plantForestPatch({ cx: w.x, cz: w.z, r, seed, coverage, coreGap: 3.0, edgeGap: 5.0, maxSlope: 0.42, blocked, edgeDist, edgeWidth: 9 });
    });
  }

  // geen wegwijzer bij de ingang: het MOTEL-bord aan de weg zegt het al
}

// ---------------------------------------------------------
// ZAGERIJ
// ---------------------------------------------------------
function logStack(rows, length, radius, mat) {
  const geos = [];
  for (let r = 0; r < rows; r++) {
    const count = rows - r;
    for (let k = 0; k < count; k++) {
      const geo = new THREE.CylinderGeometry(radius, radius, length, 8);
      geo.rotateZ(Math.PI * 0.5);
      geo.translate(0, radius + r * radius * 1.72, (k - (count - 1) * 0.5) * radius * 2.02);
      geos.push(geo);
    }
  }
  const merged = BufferGeometryUtils.mergeGeometries(geos);
  return createOutlinedMesh(merged, mat, 0.035);
}

function buildSawmill(lot) {
  const { g, collide, toWorld } = lotFrame(lot);

  // Erf van grind met een natuurlijke rand (afgeronde hoeken, licht golvend) en wielsporen van de inrit naar de
  // stammen en naar het hout
  const yardShape = new THREE.Shape();
  for (let k = 0; k <= 64; k++) {
    const a = (k / 64) * Math.PI * 2;
    const c = Math.cos(a), sn = Math.sin(a);
    const px = 16 * Math.sign(c) * Math.abs(c) ** 0.4 * (1 + 0.025 * Math.sin(a * 5));
    const pz = 2 + 15 * Math.sign(sn) * Math.abs(sn) ** 0.4 * (1 + 0.02 * Math.cos(a * 3));
    if (k === 0) yardShape.moveTo(px, -pz);
    else yardShape.lineTo(px, -pz);
  }
  const yardGeo = new THREE.ExtrudeGeometry(yardShape, { depth: 0.3, bevelEnabled: false, curveSegments: 1 }).rotateX(-Math.PI * 0.5).translate(0, -0.1, 0);
  const yard = tagMap(createOutlinedMesh(yardGeo, gravelMat, 0.03, false, true), 'yard');
  g.add(yard);
  const tracks = [];
  const track = (pts) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const ps = curve.getSpacedPoints(40);
    [-0.9, 0.9].forEach((off) => {
      const pos = [];
      const idx = [];
      ps.forEach((p, i) => {
        const q = ps[Math.min(ps.length - 1, i + 1)], o = ps[Math.max(0, i - 1)];
        const dx = q.x - o.x, dz = q.z - o.z, l = Math.hypot(dx, dz) || 1;
        const nx = -dz / l, nz = dx / l;
        [off - 0.22, off + 0.22].forEach((t) => pos.push(p.x + nx * t, 0.215, p.z + nz * t));
        if (i > 0) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      tracks.push(geo.toNonIndexed());
    });
  };
  track([[0.5, 17.5], [1.5, 9], [6, 2], [9.5, -1.5]]);
  track([[-0.5, 17.5], [-2.5, 8], [-7, 3], [-10, 2.2]]);
  const trackMat = registerSeasonalMat(0xb39c78, 0xdde5ec);
  trackMat.side = THREE.DoubleSide;
  // lijn-audit: platte wielsporen op het grind (geen eigen lijn)
  g.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(tracks), trackMat));

  // Zaaghal: zelfde plek en lengte als de oude open loods, nu een hal van 5,5 m met zadeldak, kopgevels van planken met
  // latten (met een opening voor de rollenbaan), palen met schoren aan de open voorkant en een ventilatiekap op de nok.
  // Binnen de zaagstraat: de stam schuift over de zaagtafel naar de draaiende cirkelzaag.
  const shed = tagMap(new THREE.Group(), 'industry');
  const len = 16;
  const depth = 8;
  const h = 5.5;
  const rise = 2.6;
  const back = createOutlinedMesh(new THREE.BoxGeometry(len, h, 0.3), logWallMat, 0.045);
  back.position.set(0, h * 0.5, -depth * 0.5);
  shed.add(back);
  const OPEN = 0.95; // halve breedte van de opening in de kopgevels (rollenbaan erin en eruit)
  [-1, 1].forEach((sx) => {
    const x = sx * len * 0.5;
    [[-depth * 0.5, -OPEN], [OPEN, depth * 0.5]].forEach(([z0, z1]) => {
      const wall = createOutlinedMesh(new THREE.BoxGeometry(0.3, h, z1 - z0), logWallMat, 0.04);
      wall.position.set(x, h * 0.5, (z0 + z1) * 0.5);
      shed.add(wall);
    });
    const lintel = createOutlinedMesh(new THREE.BoxGeometry(0.3, h - 2.4, OPEN * 2), logWallMat, 0.035, false);
    lintel.position.set(x, 2.4 + (h - 2.4) * 0.5, 0);
    shed.add(lintel);
    const tri = new THREE.Shape();
    tri.moveTo(-depth * 0.5, 0);
    tri.lineTo(0, rise);
    tri.lineTo(depth * 0.5, 0);
    tri.closePath();
    const gable = createOutlinedMesh(new THREE.ExtrudeGeometry(tri, { depth: 0.3, bevelEnabled: false }).translate(0, 0, -0.15).rotateY(Math.PI * 0.5), logWallMat, 0.04, false);
    gable.position.set(x, h, 0);
    shed.add(gable);
  });
  // latten op de kopgevels (buitenkant) en de binnenkant van de achterwand: de latten zijn zelf de lijnen
  const battens = [];
  [-1, 1].forEach((sx) => {
    for (let z = -depth * 0.5 + 0.3; z < depth * 0.5; z += 0.55) {
      if (Math.abs(z) < OPEN + 0.05) {
        battens.push(new THREE.BoxGeometry(0.06, h - 2.4, 0.08).translate(sx * (len * 0.5 + 0.17), 2.4 + (h - 2.4) * 0.5, z));
      } else {
        const top = h + rise * (1 - Math.abs(z) / (depth * 0.5)) - 0.1;
        battens.push(new THREE.BoxGeometry(0.06, top, 0.08).translate(sx * (len * 0.5 + 0.17), top * 0.5, z));
      }
    }
  });
  for (let x = -len * 0.5 + 0.35; x < len * 0.5; x += 0.55) battens.push(new THREE.BoxGeometry(0.08, h - 0.1, 0.06).translate(x, (h - 0.1) * 0.5, -depth * 0.5 + 0.18));
  shed.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(battens), darkWoodMat));
  // palen met een balk en schoren aan de open voorkant
  for (let px = -len * 0.5; px <= len * 0.5 + 0.01; px += len / 4) {
    const post = createOutlinedMesh(new THREE.BoxGeometry(0.35, h, 0.35), darkWoodMat, 0.03, false);
    post.position.set(px, h * 0.5, depth * 0.5);
    shed.add(post);
    [-1, 1].forEach((d) => {
      if (Math.abs(px + d * 1.0) > len * 0.5) return;
      const brace = createOutlinedMesh(new THREE.BoxGeometry(1.5, 0.2, 0.2), darkWoodMat, 0.02, false);
      brace.position.set(px + d * 0.5, h - 0.9, depth * 0.5);
      brace.rotation.z = d * Math.PI * 0.25;
      shed.add(brace);
    });
  }
  const beam = createOutlinedMesh(new THREE.BoxGeometry(len + 0.35, 0.4, 0.4), darkWoodMat, 0.03, false);
  beam.position.set(0, h - 0.2, depth * 0.5);
  shed.add(beam);
  // zadeldak (nok langs de lengte) met crème windveren op de kopse kanten
  const slope = Math.atan2(rise, depth * 0.5);
  const run = depth * 0.5 + 0.6;
  const slabLen = run / Math.cos(slope);
  [-1, 1].forEach((sz) => {
    const slab = createOutlinedMesh(new THREE.BoxGeometry(len + 1.2, 0.3, slabLen), roofRedMat, 0.05);
    slab.position.set(0, h + rise - (run * 0.5) * Math.tan(slope) + 0.15, sz * run * 0.5);
    slab.rotation.x = sz * slope;
    shed.add(slab);
    [-1, 1].forEach((sx) => {
      const barge = createOutlinedMesh(new THREE.BoxGeometry(0.12, 0.34, slabLen), creamMat, 0.02, false);
      barge.position.set(sx * (len * 0.5 + 0.62), h + rise - (run * 0.5) * Math.tan(slope) + 0.12, sz * run * 0.5);
      barge.rotation.x = sz * slope;
      shed.add(barge);
    });
  });
  // ventilatiekap op de nok
  const vent = createOutlinedMesh(new THREE.BoxGeometry(2.4, 0.9, 1.3), creamMat, 0.03, false);
  vent.position.set(-1.5, h + rise + 0.25, 0);
  shed.add(vent);
  const ventRoofShape = new THREE.Shape();
  ventRoofShape.moveTo(-1.0, 0);
  ventRoofShape.lineTo(0, 0.55);
  ventRoofShape.lineTo(1.0, 0);
  ventRoofShape.closePath();
  const ventRoof = createOutlinedMesh(new THREE.ExtrudeGeometry(ventRoofShape, { depth: 2.8, bevelEnabled: false }).translate(0, 0, -1.4).rotateY(Math.PI * 0.5), roofRedMat, 0.03, false);
  ventRoof.position.set(-1.5, h + rise + 0.7, 0);
  shed.add(ventRoof);
  // zaagstraat
  const table = createOutlinedMesh(new THREE.BoxGeometry(12, 0.9, 1.6), darkWoodMat, 0.035);
  table.position.set(0, 0.6, 0);
  shed.add(table);
  const log = createOutlinedMesh(new THREE.CylinderGeometry(0.55, 0.55, 7, 10), lightWoodMat, 0.035);
  log.rotation.z = Math.PI * 0.5;
  log.position.set(-2, 1.6, 0);
  shed.add(log);
  sawLogs.push(log);
  markDynamic(log); // schuift naar de zaag (zie updateAttractions)
  const blade = createOutlinedMesh(new THREE.CylinderGeometry(1.3, 1.3, 0.08, 24), sawBladeMat, 0.03, false);
  blade.rotation.x = Math.PI * 0.5;
  blade.position.set(3, 1.5, 0);
  shed.add(blade);
  sawBlades.push(blade);
  markDynamic(blade); // draait/beweegt (zie core/static.js)
  shed.position.set(-3, 0.15, -8);
  g.add(declareScale(shed, { kind: 'hall' }));

  // Stammenbrug: een schuine vloer met kettingen van de stammenstapel naar de opening in de rechter kopgevel
  const deck = new THREE.Group();
  const deckLen = 4.0;
  const deckDrop = 0.75;
  const deckTilt = Math.atan2(deckDrop, deckLen);
  const floor = createOutlinedMesh(new THREE.BoxGeometry(Math.hypot(deckLen, deckDrop), 0.25, 4.6), darkWoodMat, 0.035, false);
  floor.rotation.z = -deckTilt;
  floor.position.set(deckLen * 0.5, 0.95 - deckDrop * 0.5, 0);
  deck.add(floor);
  [-1.2, 1.2].forEach((cz) => {
    const chain = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(deckLen, deckDrop), 0.06, 0.18), steelMat);
    chain.rotation.z = -deckTilt;
    chain.position.set(deckLen * 0.5, 0.95 - deckDrop * 0.5 + 0.15, cz);
    deck.add(chain);
  });
  [1.2, 2.7].forEach((dx) => {
    const l = createOutlinedMesh(new THREE.CylinderGeometry(0.42, 0.42, 4.4, 10).rotateX(Math.PI * 0.5), logWallMat, 0.03, false);
    l.position.set(dx, 0.95 - deckDrop * (dx / deckLen) + 0.55, 0);
    deck.add(l);
  });
  deck.position.set(5.2, 0.15, -8);
  g.add(deck);
  // Rollenbaan links: de planken komen de hal uit
  const roller = new THREE.Group();
  const frame = createOutlinedMesh(new THREE.BoxGeometry(4.2, 0.18, 1.5), darkWoodMat, 0.025, false);
  frame.position.set(0, 0.72, 0);
  roller.add(frame);
  const rolls = [];
  const legs = [];
  for (let k = 0; k < 8; k++) rolls.push(new THREE.CylinderGeometry(0.1, 0.1, 1.4, 8).rotateX(Math.PI * 0.5).translate(-1.9 + k * 0.54, 0.86, 0));
  [-1.9, 1.9].forEach((x) => [-0.6, 0.6].forEach((z) => legs.push(new THREE.BoxGeometry(0.16, 0.7, 0.16).translate(x, 0.35, z))));
  roller.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(rolls), steelMat, 0.015, false));
  roller.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(legs), darkWoodMat, 0.015, false));
  [0, 1].forEach((k) => {
    const plank = createOutlinedMesh(new THREE.BoxGeometry(3.6, 0.12, 0.5), lightWoodMat, 0.015, false);
    plank.position.set(-0.2 + k * 0.3, 1.03 + k * 0.12, -0.25 + k * 0.45);
    roller.add(plank);
  });
  roller.position.set(-13.3, 0.15, -8);
  g.add(roller);
  // Afzuigbuis van de zaag door het dak naar de zaagselberg, op een paal
  const pipeCurve = new THREE.CatmullRomCurve3([[-8.0, 7.2, -9.2], [-12.4, 7.5, -9.2], [-13.6, 5.2, -7.3], [-14, 3.1, -6.2]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  g.add(createOutlinedMesh(new THREE.TubeGeometry(pipeCurve, 32, 0.24, 8, false), steelMat, 0.03, false));
  const pipePost = createOutlinedMesh(new THREE.BoxGeometry(0.25, 7.3, 0.25), darkWoodMat, 0.025, false);
  pipePost.position.set(-12.4, 3.65 + 0.15, -9.6);
  g.add(pipePost);
  [-10, -3, 4].forEach((lx) => collide(lx, -10.5, 2.8));

  // Boomstammenstapels (overhoop te rijden, zie log-piles.js) en plankenstapels
  const yardY = lot.roadY - 0.16 + 0.15;
  [[11, -6, 4, 8, 0.45], [12.5, 5, 3, 7, 0.4]].forEach(([lx, lz, n, len, rad]) => {
    const w = toWorld(lx, lz);
    createLogPile({ x: w.x, y: yardY, z: w.z, yaw: lot.yaw + Math.PI * 0.5, length: len, radius: rad, bottom: n, rows: n, mat: logWallMat, outline: 0.035, kg: 400 });
  });

  [[-12, 8], [-6.5, 10]].forEach(([lx, lz]) => {
    const stack = new THREE.Group();
    for (let k = 0; k < 6; k++) {
      const plank = createOutlinedMesh(new THREE.BoxGeometry(4.2, 0.18, 1.6), lightWoodMat, 0.02, false);
      plank.position.y = 0.25 + k * 0.22;
      plank.rotation.y = (k % 2) * 0.05;
      stack.add(plank);
    }
    stack.position.set(lx, 0.15, lz);
    g.add(stack);
    collide(lx, lz, 2.2);
  });

  const sawdust = createOutlinedMesh(new THREE.ConeGeometry(3.0, 2.2, 9), lightWoodMat, 0.035);
  sawdust.position.set(-14, 1.2, -6);
  g.add(sawdust);
  collide(-14, -6, 2.8);

  const office = smallCabin(4.8, 3.0, 4.0, logWallMat, roofRedMat);
  office.position.set(10.5, 0.15, 14);
  office.rotation.y = -Math.PI * 0.5;
  g.add(office);
  // naam en logo direct op de zijwand van het kantoortje aan de wegkant (lokaal +z van het perceel; geen los bord)
  const millTex = logoSignTexture('timber', { lines: ['PINEWOOD', 'TIMBER'], worldW: 3.6, worldH: 1.3, fg: '#f7ead9', role: 'name' });
  [1].forEach((sd) => {
    const name = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.3), new THREE.MeshBasicMaterial({ map: millTex, transparent: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false }));
    name.position.set(sd * (4.8 / 2 + 0.03), 2.15, 0);
    name.rotation.y = sd * Math.PI / 2;
    office.add(name);
  });
  collide(10.5, 14, 2.9);
  // veranda voor de deur (kopse kant, naar het erf) met afdakje, lantaarn en een bankje; kachelpijp die rookt
  const porch = createOutlinedMesh(new THREE.BoxGeometry(4.8, 0.25, 1.8), lightWoodMat, 0.03, false);
  porch.position.set(0, 0.22, 2.0 + 0.9);
  office.add(porch);
  [-2.2, 2.2].forEach((px) => {
    const post = createOutlinedMesh(new THREE.BoxGeometry(0.18, 2.55, 0.18), darkWoodMat, 0.02, false);
    post.position.set(px, 0.35 + 1.27, 2.0 + 1.65);
    office.add(post);
  });
  const porchRoof = createOutlinedMesh(new THREE.BoxGeometry(5.2, 0.16, 2.3), roofRedMat, 0.03, false);
  porchRoof.position.set(0, 2.98, 2.0 + 1.0);
  porchRoof.rotation.x = 0.14;
  office.add(porchRoof);
  const lamp = createOutlinedMesh(new THREE.BoxGeometry(0.22, 0.3, 0.2), streetLampGlow, 0.015, false);
  lamp.position.set(-1.95, 2.25, 2.0 + 0.12);
  office.add(lamp);
  const lampHalo = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 8), lampHaloMat);
  lampHalo.position.set(-1.95, 2.25, 2.25);
  lampHalo.visible = false;
  office.add(lampHalo);
  nightLampHalos.push(lampHalo);
  const pipe = createOutlinedMesh(new THREE.CylinderGeometry(0.14, 0.14, 1.7, 8), steelMat, 0.02, false);
  pipe.position.set(1.2, 4.35, -0.8);
  office.add(pipe);
  g.updateMatrixWorld(true);
  chimneySmokes.push({ origin: new THREE.Vector3(1.2, 5.25, -0.8).applyMatrix4(office.matrixWorld), timer: 0.4 });
  const benchW = new THREE.Vector3(1.0, 0.35, 2.9).applyMatrix4(office.matrixWorld);
  createBenchAt(benchW.x, benchW.y, benchW.z, lot.yaw - Math.PI * 0.5);

  // Geparkeerde pickup bij het kantoor
  const truck = buildPickupTruckMesh(0x7a3a2a, 'Sawmill Pickup');
  const tc = Math.cos(lot.yaw);
  const ts = Math.sin(lot.yaw);
  const [plx, plz] = [4.2, 12.5];
  truck.root.position.set(lot.x + plx * tc + plz * ts, lot.roadY, lot.z - plx * ts + plz * tc);
  truck.root.rotation.y = lot.yaw + Math.PI;
  scene.add(truck.root);
  parkedCars.push(truck);

  // geen wegwijzer bij de ingang: PINEWOOD TIMBER op het kantoortje aan de wegkant zegt het al

  // De zagerij ligt in het bos: een open houtplaats met bos achter en opzij (luchtig vlak bij de loodsen),
  // de kant van de weg open
  plantForestPatch({
    ...(() => { const c = Math.cos(lot.yaw); const s = Math.sin(lot.yaw); return { cx: lot.x - 18 * s, cz: lot.z - 18 * c }; })(),
    r: 55, seed: 51, coverage: 0.62, coreGap: 3.0, edgeGap: 5.0,
    blocked: (x, z) => {
      if (lotBoxDist(lot, x, z, lot.flatBox) < edgeWobble(x, z, 2.5)) return true;
      const [lx, lz] = lotLocal(lot, x, z);
      if (lz > 16 && Math.abs(lx) < 24) return true; // de inrit en het zicht vanaf de weg
      return ruralLots.some((o) => o !== lot && (o.flatBox ? lotBoxDist(o, x, z, o.flatBox) < edgeWobble(x, z, 6) : Math.hypot(o.x - x, o.z - z) < 14));
    },
    edgeDist: (x, z) => lotBoxDist(lot, x, z),
    edgeWidth: 10
  });
}
const sawBlades = [];
const sawLogs = [];

// ---------------------------------------------------------
// HERFSTKERMIS
// ---------------------------------------------------------
function makeFairSignTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#b8243a';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 16;
  ctx.strokeRect(12, 12, 1000, 232);
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#5a0f1c';
  ctx.fillStyle = '#fffaf0';
  fitText(ctx, 'PINEWOOD FAIR', 512, 112, 1024 - 56, 168, { stroke: true });
  ctx.fillStyle = '#ffd23f';
  fitText(ctx, 'RIDES · FOOD · FUN', 512, 206, 760, 52, { weight: 800, role: 'sub' });
  return signTexture(canvas, 4);
}

// bord van worldW x worldH meter (canvas in dezelfde verhouding), naam zo groot als past
function makeStandSignTexture(text, bg, fg, worldW, worldH) {
  const canvas = signCanvas(worldW, worldH, 512);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = fg;
  fitText(ctx, text, canvas.width / 2, canvas.height / 2, canvas.width, canvas.height);
  return signTexture(canvas);
}

// Grote rood-witte circustent

// Eetkraam met een groot "product" op het dak




// =========================================================
// PINEWOOD FAIR: een kermis in het bos (gekozen indeling 2, met de tent aan het eind van het pad)
// Rechthoekig terrein vol bomen en struiken; een smal middenpad van de houten poort naar de circustent, met
// eetkraampjes bij de ingang; zijpaadjes naar de draaimolen (rechts), het reuzenrad (rechtsvoor) en het station van
// de houten achtbaan, die langs de linkerkant en de achterkant loopt. Lokaal: +z naar de weg, x naar rechts.
// =========================================================
export const FAIR_AREA = { minLX: -26, maxLX: 26, minLZ: -24, maxLZ: 31 }; // lange kant: van de ingang naar achteren
const FAIR_PATH_W = 3.2; // paden zoals in het park: om te lopen (een auto past er net over)
const fairPathMat = registerSeasonalMat(0xcfb48a, 0xe8eff6);
fairPathMat.side = THREE.DoubleSide; // paden in elke richting (de draairichting van het lint wisselt)
const fairRailMat = registerSeasonalMat(0x8a5a33, 0x9a7a62);

// hoogte boven de grond langs de baan: station binnen links, keerlus voor, optakeling langs links, heuvels achter en terug
const COASTER_PTS = [
  [-17, 6, 1.2], [-17, 18, 1.2], // 0-1 station (binnenste been, rijdt naar voren)
  [-18, 23.5, 1.3], [-20.5, 25.5, 1.5], [-23, 23.5, 1.8], // keerlus bij de ingang
  [-24, 17, 2.5], [-24, 6, 6.5], [-24, -4, 11], [-24, -12, 15], [-23, -18, 15.5], // 5-9 optakeling
  [-19, -21.5, 13], [-13, -22, 5], [-7, -22, 1.8], [1, -22, 9.5], [8, -22, 2.5], [15, -22, 7.5], [20, -21.5, 5],
  [23.5, -19.5, 6], [24, -15.5, 6], [21, -13.5, 5], // keerpunt rechtsachter
  [14, -15, 2.5], [7, -15, 6.5], [0, -15, 2.5], [-7, -15, 5], [-12, -14.5, 2.5],
  [-16, -11, 3.5], [-17, -4, 3], [-17, 1, 2]
];

function smoothPath(pts, step = 0.8) {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  return c.getSpacedPoints(Math.max(2, Math.round(c.getLength() / step))).map((v) => [v.x, v.z]);
}
// een plat lint (pad) op de grond
// een plat lint (pad) dat het terrein volgt: hAt(lx, lz) geeft de hoogte (lokaal) waar het pad op ligt
function pathRibbon(pts, w, hAt) {
  const pos = [];
  const idx = [];
  const steps = 3; // ook dwars een paar punten, zodat het pad over een bolling heen blijft liggen
  pts.forEach(([x, z], i) => {
    const [ax, az] = pts[Math.max(0, i - 1)];
    const [bx, bz] = pts[Math.min(pts.length - 1, i + 1)];
    const dx = bx - ax, dz = bz - az;
    const l = Math.hypot(dx, dz) || 1;
    const nx = -dz / l, nz = dx / l;
    for (let k = 0; k <= steps; k++) {
      const t = (k / steps - 0.5) * w;
      const px = x + nx * t, pz = z + nz * t;
      pos.push(px, hAt(px, pz), pz);
    }
    if (i > 0) {
      const a0 = (i - 1) * (steps + 1), b0 = i * (steps + 1);
      for (let k = 0; k < steps; k++) idx.push(a0 + k, a0 + k + 1, b0 + k, a0 + k + 1, b0 + k + 1, b0 + k);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, fairPathMat);
  m.receiveShadow = true;
  return m;
}
// een ronde open plek die het terrein volgt (ringen van punten)
function groundDiscMesh(cx, cz, r, hAt) {
  const rings = Math.max(3, Math.ceil(r / 1.2));
  const seg = 48;
  const pos = [cx, hAt(cx, cz), cz];
  const idx = [];
  for (let q = 1; q <= rings; q++) {
    const rr = (q / rings) * r;
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      const x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
      pos.push(x, hAt(x, z), z);
    }
  }
  const at = (q, k) => (q === 0 ? 0 : 1 + (q - 1) * seg + (k % seg));
  for (let q = 0; q < rings; q++) for (let k = 0; k < seg; k++) {
    if (q === 0) idx.push(0, at(1, k + 1), at(1, k));
    else idx.push(at(q, k), at(q, k + 1), at(q + 1, k), at(q, k + 1), at(q + 1, k + 1), at(q + 1, k));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, fairPathMat);
  m.receiveShadow = true;
  return m;
}
function distToPolyline(pts, x, z) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
  }
  return best;
}

function buildFair(lot) {
  const { g, collide, toWorld } = lotFrame(lot);
  // het perceel is vlak op roadY - 0.16 (de groep staat daar); alles staat op y ~0
  const groundY = lot.roadY - 0.16;
  const placeLoose = (obj, lx, lz, rotOff, r, pts, label, yOff = 0) => {
    const w = toWorld(lx, lz);
    const y = Math.max(groundY, getTerrainCoverHeight(w.x, w.z)) + yOff; // op het terrein, dat licht glooit
    obj.position.set(w.x, y, w.z);
    obj.rotation.y = lot.yaw + rotOff;
    scene.add(obj);
    registerDestructible(obj, w.x, y, w.z, r, 'small', pts, label);
  };

  // ---- paden en open plekken ----
  // zijpaadjes beginnen op het middenpad en lopen een stukje de open plek in, zodat alles naadloos aansluit
  const MAIN = smoothPath([[0, 32.5], [0, 26], [-0.3, 16], [0.2, 9], [0, 3.5]]);
  const TO_CAROUSEL = smoothPath([[0, 10.5], [5, 8], [11.2, 4]]);
  const TO_WHEEL = smoothPath([[0, 20], [7, 20], [14.2, 20]]);
  const TO_STATION = smoothPath([[0, 25.5], [-4.5, 23.6], [-8, 18.8], [-10.4, 15.2], [-12.4, 15]]); // komt recht op het trapje van het perron uit
  const PATHS = [MAIN, TO_CAROUSEL, TO_WHEEL, TO_STATION];
  const TENT = [0, -3, 8.0]; // midden van de tent = midden van de cirkel (tent 5,8 m + scheerlijnen)
  const CAROUSEL = [17, 1.5, 7.2];
  const WHEEL = [18.4, 20, 6.3]; // binnen het hek met ~1,3 m ruimte (het wiel staat in de lengte)
  const CLEARINGS = [TENT, CAROUSEL, WHEEL];
  // paden en open plekken volgen het terrein, net boven het gras (de groep staat op groundY); de open plekken iets
  // lager dan de paden, zodat een pad er zonder flikkeren in uitloopt
  const terrainAt = (lift) => (lx, lz) => { const w = toWorld(lx, lz); return getTerrainHeight(w.x, w.z) - groundY + lift; };
  PATHS.forEach((p) => g.add(pathRibbon(p, FAIR_PATH_W, terrainAt(0.08))));
  CLEARINGS.forEach(([x, z, r]) => g.add(groundDiscMesh(x, z, r, terrainAt(0.06))));

  // ---- attracties ----
  const bigTop = createBigTop();
  bigTop.position.set(TENT[0], 0.02, TENT[1]);
  g.add(bigTop);
  collide(TENT[0], TENT[1], 6.0);

  const car = createCarousel();
  car.position.set(CAROUSEL[0], 0.02, CAROUSEL[1]);
  g.add(car);
  collide(CAROUSEL[0], CAROUSEL[1], 6.2);
  nightLights.push({ light: car.userData.nightLight, day: 0, night: 3.0 });

  const wheel = createFerrisWheel();
  wheel.position.set(WHEEL[0], 0.02, WHEEL[1]);
  wheel.rotation.y = Math.PI / 2; // wiel evenwijdig aan de lange kant (van de ingang naar achteren)
  g.add(wheel);
  collide(WHEEL[0], WHEEL[1] - 3.2, 1.2);
  collide(WHEEL[0], WHEEL[1] + 3.2, 1.2);
  collide(WHEEL[0], WHEEL[1], 1.6);
  nightLights.push({ light: wheel.userData.nightLight, day: 0, night: 3.6 });

  // ---- houten achtbaan Timberline ----
  const coaster = buildWoodenCoaster(g, toWorld, { pts: COASTER_PTS, lift: [5, 9], station: [0, 1], groundY: 0 });
  const trackPts = coaster.curve.getSpacedPoints(Math.round(coaster.length / 1.5)).map((v) => [v.x, v.z]);
  // station: perron aan de binnenkant, een dak over de baan en de naam
  {
    const st = new THREE.Group();
    const plat = createOutlinedMesh(new THREE.BoxGeometry(2.4, 0.9, 13), lightWoodMat, 0.03, false, true);
    plat.position.set(2.3, 0.45, 0);
    st.add(plat);
    [[-1.6, -6], [-1.6, 6], [3.3, -6], [3.3, 6], [-1.6, 0], [3.3, 0]].forEach(([x, z]) => {
      const post = createOutlinedMesh(new THREE.BoxGeometry(0.3, 4.4, 0.3), logWallMat, 0.02, false);
      post.position.set(x, 2.2, z);
      st.add(post);
    });
    const roofShape = new THREE.Shape([new THREE.Vector2(-2.9, 0), new THREE.Vector2(2.9, 0), new THREE.Vector2(0, 1.5)]);
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 14, bevelEnabled: false });
    roofGeo.translate(0, 0, -7);
    const roof = createOutlinedMesh(roofGeo, roofGreenMat, 0.045);
    roof.position.set(0.85, 4.45, 0);
    st.add(roof);
    const beam = createOutlinedMesh(new THREE.BoxGeometry(5.4, 0.3, 14.2), logWallMat, 0.025, false);
    beam.position.set(0.85, 4.3, 0);
    st.add(beam);
    const signBack = createOutlinedMesh(new THREE.BoxGeometry(0.12, 1.3, 5.8), logWallMat, 0.02, false);
    signBack.position.set(3.75, 5.2, 0);
    st.add(signBack);
    const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.1), new THREE.MeshBasicMaterial({ map: makeStandSignTexture('TIMBERLINE', '#7a1d1d', '#fffaf0', 5.6, 1.1), ...SIGN_MAT_OPTS }));
    signMesh.position.set(3.83, 5.2, 0);
    signMesh.rotation.y = Math.PI / 2;
    st.add(signMesh);
    for (let k = 0; k < 4; k++) {
      const step = createOutlinedMesh(new THREE.BoxGeometry(0.32, 0.225 * (k + 1), 3.0), lightWoodMat, 0.02, false, true); // zo breed als het pad
      step.position.set(4.6 - k * 0.32, 0.1125 * (k + 1), 3.0);
      st.add(step);
    }
    st.position.set(-17, 0.02, 12);
    g.add(st);
    collide(-14.7, 7, 1.4);
    collide(-14.7, 17, 1.4);
  }

  // ---- eetkraampjes bij de ingang, naar het pad gekeerd ----
  // tussen de aftakkingen in, zodat ze geen pad blokkeren: links tussen het station en de tent, rechts voor en na het reuzenradpad
  [[-5.4, 15.5, 'hotdog', Math.PI / 2], [-5.4, 11, 'candy', Math.PI / 2], [5.4, 26, 'popcorn', -Math.PI / 2], [5.4, 14, 'apples', -Math.PI / 2]].forEach(([lx, lz, kind, rot]) => {
    const stand = createFoodStand(kind);
    stand.position.set(lx, 0.02, lz);
    stand.rotation.y = rot;
    g.add(stand);
    collide(lx, lz, 2.0);
  });

  // ---- houten poort met het naambord ----
  const GATE_Z = 30.5;
  [-4.6, 4.6].forEach((px) => {
    const post = createOutlinedMesh(new THREE.CylinderGeometry(0.36, 0.42, 6.6, 10), logWallMat, 0.035);
    post.position.set(px, 3.3, GATE_Z);
    g.add(post);
    const cap = createOutlinedMesh(new THREE.ConeGeometry(0.5, 0.6, 10), roofGreenMat, 0.02, false);
    cap.position.set(px, 6.9, GATE_Z);
    g.add(cap);
    collide(px, GATE_Z, 0.6);
  });
  const crossGeo = new THREE.CylinderGeometry(0.26, 0.26, 10.4, 10);
  crossGeo.rotateZ(Math.PI / 2);
  const cross = createOutlinedMesh(crossGeo, logWallMat, 0.03, false);
  cross.position.set(0, 6.2, GATE_Z);
  g.add(cross);
  const board = createOutlinedMesh(new THREE.BoxGeometry(8.2, 2.25, 0.3), logWallMat, 0.04, false);
  board.position.set(0, 4.75, GATE_Z);
  g.add(board);
  const signMat = new THREE.MeshBasicMaterial({ map: makeFairSignTexture(), ...SIGN_MAT_OPTS });
  [1, -1].forEach((side) => {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 1.95), signMat);
    face.position.set(0, 4.75, GATE_Z + side * 0.17);
    if (side < 0) face.rotation.y = Math.PI;
    g.add(face);
  });
  for (let k = 0; k <= 18; k++) {
    const bulb = addOutline(new THREE.Mesh(bulbGeo, bulbMats[k % bulbMats.length]), 0.012);
    bulb.position.set(-4.1 + (k / 18) * 8.2, 6.0 - Math.sin((k / 18) * Math.PI) * 0.25, GATE_Z + 0.3);
    g.add(bulb);
  }

  // ---- houten hek rondom het terrein (omrijdbaar), open bij de poort; op het hek een snoer lampjes ----
  const railGeo = new THREE.BoxGeometry(3.0, 0.12, 0.1);
  const postGeo = new THREE.BoxGeometry(0.16, 1.2, 0.16);
  const A = FAIR_AREA;
  const fenceEdges = [
    [[A.minLX, GATE_Z], [-5.5, GATE_Z]], [[5.5, GATE_Z], [A.maxLX, GATE_Z]],
    [[A.maxLX, GATE_Z], [A.maxLX, A.minLZ]], [[A.maxLX, A.minLZ], [A.minLX, A.minLZ]], [[A.minLX, A.minLZ], [A.minLX, GATE_Z]]
  ];
  let bulbK = 0;
  fenceEdges.forEach(([[x0, z0], [x1, z1]]) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(len / 3.0));
    const seg = len / n;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const section = new THREE.Group();
      [0.45, 0.95].forEach((ry) => {
        const rail = createOutlinedMesh(railGeo, fairRailMat, 0.015, false);
        rail.position.y = ry;
        rail.scale.x = seg / 3.0;
        section.add(rail);
      });
      const post = createOutlinedMesh(postGeo, fairRailMat, 0.015, false);
      post.position.set(-seg / 2, 0.6, 0);
      section.add(post);
      // lampjes langs de bovenste rail (in een lichte boog tussen de palen)
      for (let b = 0; b < 4; b++) {
        const u = (b + 0.5) / 4;
        const bulb = addOutline(new THREE.Mesh(bulbGeo, bulbMats[bulbK++ % bulbMats.length]), 0.012);
        bulb.position.set(-seg / 2 + u * seg, 1.2 - Math.sin(u * Math.PI) * 0.12, 0);
        section.add(bulb);
      }
      placeLoose(section, x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, -Math.atan2(z1 - z0, x1 - x0), 1.2, 5, 'Fence');
    }
  });

  // ---- lantaarns langs de paden (omrijdbaar, 3,4 m: OBJECTS.pathLamp) ----
  const lamps = new Map();
  const lampSpots = [[2.4, 27.5], [-2.4, 27.5], [2.4, 22.5], [-2.4, 22.5], [2.4, 15], [-2.4, 15], [2.4, 7], [-2.4, 7], [6.8, 9.9], [7.5, 22.4], [-7, 25.6], [-12, 18.2]]; // naast de paden, nooit erop
  lampSpots.forEach(([lx, lz]) => {
    const lamp = new THREE.Group();
    const post = createOutlinedMesh(new THREE.BoxGeometry(0.16, 3.0, 0.16), darkWoodMat, 0.015, false);
    post.position.y = 1.5;
    lamp.add(post);
    const glow = createOutlinedMesh(new THREE.BoxGeometry(0.3, 0.38, 0.3), streetLampGlow, 0.014, false, false);
    glow.position.y = 3.15;
    lamp.add(glow);
    const cap = createOutlinedMesh(new THREE.ConeGeometry(0.3, 0.22, 4), darkWoodMat, 0.012, false);
    cap.position.y = 3.45;
    cap.rotation.y = Math.PI / 4;
    lamp.add(cap);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), lampHaloMat);
    halo.position.y = 3.15;
    halo.visible = false;
    lamp.add(halo);
    nightLampHalos.push(halo);
    lamps.set(`${lx},${lz}`, lamp);
    placeLoose(lamp, lx, lz, 0, 0.4, 20, 'Street lamp');
  });
  // ---- lichtslingers boven het middenpad tussen de lantaarns (het hele jaar); elke helft hangt aan de dichtstbijzijnde
  // lantaarn, zodat ze meevallen als je er een omrijdt ----
  const garland = (ax, az, bx, bz, n, sag) => {
    const la = lamps.get(`${ax},${az}`);
    const lb = lamps.get(`${bx},${bz}`);
    for (let k = 1; k < n; k++) {
      const u = k / n;
      const [lamp, ox, oz] = u < 0.5 ? [la, ax, az] : [lb, bx, bz];
      const bulb = addOutline(new THREE.Mesh(bulbGeo, bulbMats[(k + bulbK++) % bulbMats.length]), 0.012);
      bulb.position.set(ax + (bx - ax) * u - ox, 3.1 - Math.sin(u * Math.PI) * sag, az + (bz - az) * u - oz);
      lamp.add(bulb);
    }
  };
  [27.5, 22.5, 15, 7].forEach((z, i, arr) => {
    garland(-2.4, z, 2.4, z, 8, 0.35); // dwars over het pad
    if (i < arr.length - 1) {
      garland(-2.4, z, -2.4, arr[i + 1], 12, 0.5); // langs het pad
      garland(2.4, z, 2.4, arr[i + 1], 12, 0.5);
    }
  });

  // ---- picknicktafels, prullenbakken, hooibalen en pompoenen (omrijdbaar) ----
  [[-6.6, 3.6, 0.15], [6.6, 3.4, -0.2], [11.6, 11.2, 0.3]].forEach(([lx, lz, rot]) => {
    placeLoose(picnicTable(makeToonMat(0xd94e3a)), lx, lz, rot, 1.1, 10, 'Picnic table', -0.03);
  });
  const binMat = makeToonMat(0x3f6b4a);
  [[-2.7, 12.4], [2.7, 17.2], [-5.5, -9]].forEach(([lx, lz]) => {
    const bin = new THREE.Group();
    const body = createOutlinedMesh(new THREE.CylinderGeometry(0.33, 0.29, 0.8, 10), binMat, 0.025);
    body.position.y = 0.4;
    bin.add(body);
    const lid = createOutlinedMesh(new THREE.CylinderGeometry(0.36, 0.36, 0.08, 10), whiteMat, 0.015, false);
    lid.position.y = 0.83; // bovenkant ~0,9 m (maatstaf OBJECTS.trashBin)
    bin.add(lid);
    placeLoose(bin, lx, lz, 0, 0.45, 6, 'Trash can');
  });
  const hayMat = makeToonMat(0xd9ac4e);
  const pumpkinMat = makeToonMat(0xe0762f);
  const stemMat = makeToonMat(0x4a6a2a);
  [[-7.2, 28.3], [8.6, 28.6], [10.5, -4], [15, 11], [-8, -7]].forEach(([lx, lz], i) => {
    const bale = createOutlinedMesh(new THREE.BoxGeometry(1.6, 0.9, 1.0), hayMat, 0.03);
    placeLoose(bale, lx, lz, (i * 0.7) % 0.6, 0.8, 8, 'Hay bale', 0.45);
    [[0.55, 0.75, 0.32], [-0.5, 0.75, 0.26]].forEach(([ox, oz, r]) => {
      const pk = new THREE.Group();
      const ball = createOutlinedMesh(new THREE.SphereGeometry(r, 10, 8), pumpkinMat, 0.018, false);
      ball.scale.set(1.15, 0.85, 1.15);
      ball.position.y = r * 0.85;
      pk.add(ball);
      const stem = createOutlinedMesh(new THREE.CylinderGeometry(0.04, 0.05, 0.14, 5), stemMat, 0.008, false);
      stem.position.y = r * 1.7 + 0.05;
      pk.add(stem);
      placeLoose(pk, lx + ox, lz + oz, 0, r + 0.1, 3, 'Pumpkin');
    });
  });

  // ---- bos: bomen tussen alles door; struiken waar het open en laag moet blijven ----
  const inArea = (lx, lz, m = 0) => lx > FAIR_AREA.minLX - m && lx < FAIR_AREA.maxLX + m && lz > FAIR_AREA.minLZ - m && lz < FAIR_AREA.maxLZ + m;
  const trackLoop = trackPts.concat([trackPts[0]]);
  const nearStuff = (lx, lz, pathGap, clearGap, trackGap) =>
    PATHS.some((p) => distToPolyline(p, lx, lz) < FAIR_PATH_W / 2 + pathGap) ||
    CLEARINGS.some(([cx, cz, r]) => Math.hypot(lx - cx, lz - cz) < r + clearGap) ||
    distToPolyline(trackLoop, lx, lz) < trackGap ||
    (lx > -20.5 && lx < -12 && lz > 4 && lz < 20) || // station
    (Math.abs(lx) < 9 && lz > 7.5 && lz < 29) || // eetkraampjes
    lz > GATE_Z - 2.5; // de voorkant open (zicht op de kermis)
  // lage strook: links van het middenpad en tussen draaimolen en reuzenrad alleen struiken
  const lowZone = (lx, lz) => (lx > -13 && lx < -3 && lz > -2 && lz < 26) || (lx > 9 && lx < 27 && lz > 7 && lz < 11);
  const blocked = (x, z) => {
    const [lx, lz] = lotLocal(lot, x, z);
    if (!inArea(lx, lz, 16)) return true;
    if (nearStuff(lx, lz, 1.6, 1.8, 3.2) || lowZone(lx, lz)) return true;
    // andere kavels vrijhouden (woonhuizen via nearHomeLot, zoals het gewone bos)
    return nearHomeLot(x, z) || ruralLots.some((o) => o !== lot && o.flatBox && lotBoxDist(o, x, z, o.flatBox) < edgeWobble(x, z, 6));
  };
  // dicht bos: plekken op ~3,8 m van elkaar (soms een groepje), vooral dennen
  const spots = [];
  const tooClose = (x, z, d) => spots.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < d * d);
  const FEATHER = 16; // buiten het hek dunt het bos over 16 m uit naar het open land
  for (let k = 0; k < 9000 && spots.length < 300; k++) {
    const lx = THREE.MathUtils.lerp(FAIR_AREA.minLX - FEATHER, FAIR_AREA.maxLX + FEATHER, Math.random());
    const lz = THREE.MathUtils.lerp(FAIR_AREA.minLZ - FEATHER, FAIR_AREA.maxLZ, Math.random());
    const out = Math.max(FAIR_AREA.minLX - lx, lx - FAIR_AREA.maxLX, FAIR_AREA.minLZ - lz, 0);
    if (out > 0 && Math.random() > 1 - out / FEATHER) continue;
    const w = toWorld(lx, lz);
    if (blocked(w.x, w.z) || tooClose(w.x, w.z, (3.6 + Math.random() * 1.2) * (1 + out / FEATHER))) continue;
    if (getClosestNetworkRoad(w.x, w.z).marginDist < 4.5) continue;
    spots.push({ x: w.x, y: getTerrainHeight(w.x, w.z), z: w.z, scale: 0.75 + Math.random() * 0.5, rot: Math.random() * Math.PI * 2, isPine: Math.random() < 0.68 });
  }
  renderForestSpots(spots, true);
  // struiken: in de lage strook en langs de paden
  const shrubs = [];
  for (let k = 0; k < 900 && shrubs.length < 70; k++) {
    const lx = THREE.MathUtils.lerp(FAIR_AREA.minLX + 1, FAIR_AREA.maxLX - 1, Math.random());
    const lz = THREE.MathUtils.lerp(FAIR_AREA.minLZ + 1, FAIR_AREA.maxLZ - 2, Math.random());
    const low = lowZone(lx, lz);
    const pathSide = PATHS.some((p) => { const d = distToPolyline(p, lx, lz); return d > FAIR_PATH_W / 2 + 0.9 && d < FAIR_PATH_W / 2 + 3.0; });
    if (!low && !pathSide) continue;
    if (nearStuff(lx, lz, 0.9, 0.8, 2.6)) continue;
    if (shrubs.some(([a, b]) => Math.hypot(a - lx, b - lz) < (low ? 2.6 : 3.6))) continue;
    shrubs.push([lx, lz]);
    const sc = 0.55 + Math.random() * 0.45;
    const shrub = createShrubFast(sc);
    const w = toWorld(lx, lz);
    shrub.position.set(w.x, groundY, w.z);
    scene.add(shrub);
    registerDestructible(shrub, w.x, groundY, w.z, Math.max(0.6, 0.85 * sc), 'shrub', 3, 'Shrub');
  }

  // geen wegwijzer bij de ingang: de houten poort met PINEWOOD FAIR zegt het al
}

ruralLots.forEach((lot) => {
  if (lot.type === 'motel') buildMotel(lot);
  else if (lot.type === 'sawmill') buildSawmill(lot);
  else if (lot.type === 'fair') buildFair(lot);
});

// =========================================================
// ANIMATIES (aangeroepen vanuit de game-loop)
// =========================================================
export function updateAttractions(elapsed, dt, isNight) {
  updateCoasters(dt);
  updateFairRides(elapsed);
  updateCinema(elapsed);
  sawBlades.forEach((b) => { b.rotation.y = elapsed * 14; });
  // de stam schuift langzaam naar de zaag en begint dan opnieuw
  sawLogs.forEach((l) => { l.position.x = -6.5 + ((elapsed * 0.7) % 6.2); });
  fireFlames.forEach((f, i) => {
    const flicker = 0.85 + Math.sin(elapsed * 11 + i * 2.1) * 0.12 + Math.sin(elapsed * 23 + i) * 0.05;
    f.mesh.scale.set(1, flicker, 1);
  });
  nightLights.forEach((n) => {
    const target = isNight ? n.night : n.day;
    n.light.intensity += (target - n.light.intensity) * Math.min(1, dt * 2);
  });
}

// Kaart: gebouwen krijgen hun soort mee (zie map-tags.js)
function createTent(...args) { return tagMap(createTent__build(...args), 'leisure'); }
function createCaravan(...args) { return tagMap(createCaravan__build(...args), 'leisure'); }

// =========================================================
// KAMPVUUR IN HET BOS BIJ DE UITKIJKTOREN
// =========================================================
// Bos rond de villa: in de driehoek bij de wegsplitsing, opzij en achter de villa tot aan de oever van Moose Lake.
// De tuin, de voortuin en het zicht vanaf de weg blijven vrij; vlak bij de tuin dunt het bos uit.
function plantVillaJunctionGrove(lot) {
  // tuin + huis + garage + voortuin (lokaal, de villa staat 9,5 m achter het kavelmidden)
  const garden = { minLX: -31, maxLX: 29, minLZ: -38, maxLZ: 16 };
  const blocked = (x, z) => {
    if (lotBoxDist(lot, x, z, garden) < edgeWobble(x, z, 1.5)) return true;
    const [lx, lz] = lotLocal(lot, x, z);
    if (lz > 14 && Math.abs(lx) < 34) return true; // zicht vanaf de weg op de villa
    return ruralLots.some((o) => o !== lot && (o.flatBox ? lotBoxDist(o, x, z, o.flatBox) < edgeWobble(x, z, 6) : Math.hypot(o.x - x, o.z - z) < 14));
  };
  const edgeDist = (x, z) => lotBoxDist(lot, x, z, garden);
  [[-46, 0, 34, 31, 0.62], [4, -58, 42, 32, 0.6], [40, -20, 30, 33, 0.5]].forEach(([lx, lz, r, seed, coverage]) => {
    const c = Math.cos(lot.yaw);
    const s = Math.sin(lot.yaw);
    plantForestPatch({
      cx: lot.x + lx * c + lz * s, cz: lot.z - lx * s + lz * c, r, seed, coverage,
      coreGap: 3.0, edgeGap: 5.0, blocked, edgeDist, edgeWidth: 10
    });
  });
}
{
  const villaLot = ruralLots.find((l) => l.type === 'villa');
  if (villaLot) plantVillaJunctionGrove(villaLot);
}

export function buildLookoutCampfire() {
  const tx = LOOKOUT_HILL.x;
  const tz = LOOKOUT_HILL.z;
  // Zoek een vlak plekje op 10-16 m van de toren, niet op de weg
  let spot = null;
  let best = Infinity;
  for (let a = 0; a < 48; a++) {
    for (const r of [10, 12, 14, 16]) {
      const ang = (a / 48) * Math.PI * 2;
      const x = tx + Math.cos(ang) * r;
      const z = tz + Math.sin(ang) * r;
      if (getClosestNetworkRoad(x, z).marginDist < 7) continue;
      let maxDiff = 0;
      const h0 = getTerrainHeight(x, z);
      for (let k = 0; k < 8; k++) {
        const kx = x + Math.cos(k * 0.785) * 4;
        const kz = z + Math.sin(k * 0.785) * 4;
        maxDiff = Math.max(maxDiff, Math.abs(getTerrainHeight(kx, kz) - h0));
      }
      if (maxDiff < best) { best = maxDiff; spot = { x, z, ang }; }
    }
  }
  if (!spot) return;
  // Bomen die precies op de kampvuurplek staan weghalen (de rest van het bos blijft)
  for (let i = destructibles.length - 1; i >= 0; i--) {
    const d = destructibles[i];
    const wild = d.kind === 'tree' || d.kind === 'shrub' || (d.kind === 'small' && d.instRefs); // incl. stammen en stronken
    if (!wild || Math.hypot(d.x - spot.x, d.z - spot.z) > 6.5) continue;
    if (d.instRefs) {
      d.mesh.scale.setScalar(0);
      syncInstancedDestructible(d);
    } else if (d.mesh && d.mesh.parent) {
      d.mesh.parent.remove(d.mesh);
    }
    destructibles.splice(i, 1);
  }
  clearVegetationAround(spot.x, spot.z, 6.5);
  const y = getTerrainHeight(spot.x, spot.z);
  const g = new THREE.Group();
  g.position.set(spot.x, y, spot.z);
  g.rotation.y = -spot.ang;
  // Extra bos rondom de open plek (de kant van de toren blijft open)
  {
    const cl = [[-1.1, 13, 6, 5, 0.7, 0.75], [0.15, 14, 7, 4, 0.65, 1.4], [1.3, 12, 5, 3, 0.6, 1.0]].map(([da, dist, r, n, ps, dn]) => {
      const a = spot.ang + da;
      return [Math.cos(a) * dist, Math.sin(a) * dist, r, n, ps, dn];
    });
    plantNaturalGrove({
      toWorld: (lx, lz) => ({ x: spot.x + lx, z: spot.z + lz }),
      clusters: cl,
      allowed: (lx, lz) => Math.hypot(lx, lz) > 7.5
    });
  }
  scene.add(g);
  const fire = createCampfire();
  g.add(fire);
  hardColliders.push({ x: spot.x, z: spot.z, r: 1.1 });
  // Losse spullen rond het vuur die je om kunt rijden: drie boomstambanken, een tentje en brandhout.
  // (lokaal opgebouwd in de groep van het kampvuur, daarna in wereldcoördinaten los neergezet)
  g.updateMatrixWorld(true);
  const loose = (obj, lx, ly, lz, rotY, r, label) => {
    const wp = new THREE.Vector3(lx, ly, lz).applyMatrix4(g.matrixWorld);
    const gy = getTerrainHeight(wp.x, wp.z);
    obj.position.set(wp.x, gy + ly, wp.z);
    obj.rotation.y = g.rotation.y + rotY;
    scene.add(obj);
    registerDestructible(obj, wp.x, gy + ly, wp.z, r, 'small', 3, label);
  };
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.5;
    const bench = new THREE.Group();
    const logMesh = createOutlinedMesh(new THREE.CylinderGeometry(0.28, 0.3, 2.0, 8), logWallMat, 0.025, false);
    logMesh.rotation.z = Math.PI * 0.5;
    bench.add(logMesh);
    loose(bench, Math.cos(a) * 2.8, 0.3, Math.sin(a) * 2.8, -(a + Math.PI * 0.5), 0.9, 'Log');
  }
  loose(createTent(0xe8742a), -4.2, 0.05, 1.5, -0.9, 1.1, 'Tent');
  loose(logStack(3, 1.4, 0.16, logWallMat), 3.4, 0.05, -1.8, 0, 0.8, 'Firewood');
}

