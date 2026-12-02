import { getShopSignTexture } from './town-center.js';
import { PARK_BAY_D, PARK_BAY_W, addRoofStringLights, blockLawnMat, createBenchAt, createHedgeRun, createParkTree, createSmashableStreetLampAt, createTrashBinAt, houseWindows, markBay, sidewalkMat, stoneMat, storeAsphaltMat, storeLineMat, streetPostMat, trimWhiteMat, warmWindowMat, wheelStopMat } from './town-kit.js';

// Grote supermarkt, Pinewood Mall en de parkeerplaats.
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

// GROTE SUPERMARKT + PINEWOOD MALL & PARKEERPLAATS (18 VAKKEN + BOMEN)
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

export function createSupermarketWing__build() {
  const g = new THREE.Group();
  const w = 11.4, h = 5.8, d = 8.8;

  const body = createOutlinedMesh(new THREE.BoxGeometry(w, h, d), makeToonMat(0xf5efe6), 0.055);
  body.position.y = h * 0.5;
  g.add(body);

  const fascia = createOutlinedMesh(new THREE.BoxGeometry(w + 0.1, 1.15, d + 0.16), makeToonMat(0x2d8a4e), 0.045, false);
  fascia.position.y = h - 0.35;
  g.add(fascia);

  const accent = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.22, d + 0.2), makeToonMat(0xf4b41a));
  accent.position.y = h - 0.98;
  g.add(accent);

  const signBoard = createOutlinedMesh(new THREE.BoxGeometry(7.0, 0.95, 0.24), trimWhiteMat, 0.035, false);
  signBoard.position.set(0, h + 0.75, d * 0.5 - 0.05);
  g.add(signBoard);
  [-2.6, 2.6].forEach((sx) => {
    const leg = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.14), trimWhiteMat), 0.015);
    leg.position.set(sx, h + 0.2, d * 0.5 - 0.15);
    g.add(leg);
  });
  const superText = mallTextPlane('SUPERMARKET', '#2d8a4e', '#ffffff', 6.7, 0.82);
  superText.position.set(0, h + 0.75, d * 0.5 + 0.13);
  g.add(superText);

  const canopy = createOutlinedMesh(new THREE.BoxGeometry(5.4, 0.26, 1.55), makeToonMat(0x236e3d), 0.038, false);
  canopy.position.set(0, 2.85, d * 0.5 + 0.72);
  g.add(canopy);

  const slidingDoorFrame = createOutlinedMesh(new THREE.BoxGeometry(3.2, 2.55, 0.16), streetPostMat, 0.03, false);
  slidingDoorFrame.position.set(0, 1.28, d * 0.5 + 0.05);
  g.add(slidingDoorFrame);

  [-0.74, 0.74].forEach((dx) => {
    const doorGlass = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.3), warmWindowMat));
    doorGlass.position.set(dx, 1.28, d * 0.5 + 0.15);
    g.add(doorGlass);
    houseWindows.push({ mesh: doorGlass, timer: Math.random() * 10 });
  });

  [-3.6, 3.6].forEach((wx) => {
    const shopWin = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(2.85, 2.3), warmWindowMat));
    shopWin.position.set(wx, 1.65, d * 0.5 + 0.07);
    g.add(shopWin);
    houseWindows.push({ mesh: shopWin, timer: Math.random() * 10 });
  });

  g.userData.lightSpecs = { width: w * 0.94, yPos: h + 0.2, zFront: d * 0.5 + 0.2 };
  return g;
}

export function createMallAtriumCenter__build() {
  const g = new THREE.Group();
  const w = 10.8, h = 8.8, d = 9.4;

  const body = createOutlinedMesh(new THREE.BoxGeometry(w, h, d), makeToonMat(0xfaf4ea), 0.06);
  body.position.y = h * 0.5;
  g.add(body);

  const domeRoof = createOutlinedMesh(
    new THREE.CylinderGeometry(3.5, 3.5, d - 0.6, 12, 1, false, 0, Math.PI),
    registerSeasonalMat(0x4b6b88, 0xdce8f5),
    0.05
  );
  domeRoof.rotation.z = Math.PI * 0.5;
  domeRoof.rotation.y = Math.PI * 0.5;
  domeRoof.position.y = h;
  g.add(domeRoof);

  const crown = createOutlinedMesh(new THREE.BoxGeometry(w + 0.2, 0.95, 0.6), registerSeasonalMat(0xc9643b, 0xeef4fa), 0.045, false);
  crown.position.set(0, h + 0.35, d * 0.5 - 0.15);
  g.add(crown);

  const mallSign = createOutlinedMesh(new THREE.BoxGeometry(7.6, 1.18, 0.28), trimWhiteMat, 0.04, false);
  mallSign.position.set(0, h - 0.85, d * 0.5 + 0.14);
  g.add(mallSign);
  const mallText = mallTextPlane('PINEWOOD MALL', '#c9643b', '#fff8ee', 7.3, 0.98);
  mallText.position.set(0, h - 0.85, d * 0.5 + 0.33);
  g.add(mallText);
  // Vlaggen op het dak
  [-3.6, 3.6].forEach((fx, i) => {
    const pole = createOutlinedMesh(new THREE.CylinderGeometry(0.05, 0.06, 3.0, 6), makeToonMat(0xd9d9d9), 0.015, false);
    pole.position.set(fx, h + 2.2, d * 0.5 - 0.6);
    g.add(pole);
    const flag = addOutline(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 0.03), new THREE.MeshBasicMaterial({ color: i ? 0x2d8a4e : 0xc9643b, side: THREE.DoubleSide })), 0.016);
    flag.position.set(fx + 0.62, h + 3.3, d * 0.5 - 0.6);
    g.add(flag);
  });

  [-2.6, 0, 2.6].forEach((gx) => {
    [2.15, 5.5].forEach((gy) => {
      const pane = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.5), warmWindowMat));
      pane.position.set(gx, gy, d * 0.5 + 0.08);
      g.add(pane);
      houseWindows.push({ mesh: pane, timer: Math.random() * 10 });
    });
  });

  [-4.3, -1.3, 1.3, 4.3].forEach((px) => {
    const pilaster = createOutlinedMesh(new THREE.BoxGeometry(0.32, h - 1.4, 0.26), trimWhiteMat, 0.03, false);
    pilaster.position.set(px, (h - 1.4) * 0.5 + 0.2, d * 0.5 + 0.1);
    g.add(pilaster);
  });

  const marquee = createOutlinedMesh(new THREE.BoxGeometry(7.4, 0.32, 1.75), makeToonMat(0xc9643b), 0.04, false);
  marquee.position.set(0, 3.15, d * 0.5 + 0.82);
  g.add(marquee);

  const mainDoors = createOutlinedMesh(new THREE.BoxGeometry(3.5, 2.6, 0.18), makeToonMat(0x4a3528), 0.03, false);
  mainDoors.position.set(0, 1.3, d * 0.5 + 0.06);
  g.add(mainDoors);

  g.userData.lightSpecs = { width: w * 0.94, yPos: h + 0.6, zFront: d * 0.5 + 0.25 };
  return g;
}

export function createMallRetailWing__build() {
  const g = new THREE.Group();
  const w = 11.4, h = 7.4, d = 8.8; // begane grond 4,0 m (etalage), verdieping 3,4 m

  const body = createOutlinedMesh(new THREE.BoxGeometry(w, h, d), makeToonMat(0xe8d8c5), 0.055);
  body.position.y = h * 0.5;
  g.add(body);

  const parapet = createOutlinedMesh(new THREE.BoxGeometry(w + 0.1, 0.75, d + 0.16), registerSeasonalMat(0x52657a, 0xeef4fa), 0.045, false);
  parapet.position.y = h + 0.25;
  g.add(parapet);

  [
    { x: -2.85, awn: 0xd95d30 },
    { x: 2.85,  awn: 0x3b7ea1 }
  ].forEach((bt) => {
    const shopBoard = createOutlinedMesh(new THREE.BoxGeometry(4.0, 0.62, 0.14), trimWhiteMat, 0.025, false);
    shopBoard.position.set(bt.x, 3.95, d * 0.5 + 0.08);
    g.add(shopBoard);
    const shopText = bt.x < 0 ? mallTextPlane('SHOES', '#d95d30', '#ffffff', 3.8, 0.52) : mallTextPlane('FASHION', '#3b7ea1', '#ffffff', 3.8, 0.52);
    shopText.position.set(bt.x, 3.95, d * 0.5 + 0.2);
    g.add(shopText);

    const awning = createOutlinedMesh(new THREE.BoxGeometry(4.5, 0.22, 1.3), makeToonMat(bt.awn), 0.035, false);
    awning.position.set(bt.x, 3.15, d * 0.5 + 0.58);
    awning.rotation.x = 0.24;
    g.add(awning);

    const lowerWin = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(3.5, 2.3), warmWindowMat));
    lowerWin.position.set(bt.x, 1.75, d * 0.5 + 0.07);
    g.add(lowerWin);
    houseWindows.push({ mesh: lowerWin, timer: Math.random() * 10 });

    const upperWin = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(3.3, 1.55), warmWindowMat));
    upperWin.position.set(bt.x, 5.25, d * 0.5 + 0.07);
    g.add(upperWin);
    houseWindows.push({ mesh: upperWin, timer: Math.random() * 10 });
  });

  const hvac = createOutlinedMesh(new THREE.BoxGeometry(2.4, 0.9, 1.8), stoneMat, 0.03, false);
  hvac.position.set(2.2, h + 0.85, -1.2);
  g.add(hvac);

  g.userData.lightSpecs = { width: w * 0.94, yPos: h + 0.45, zFront: d * 0.5 + 0.2 };
  return g;
}

// Bouwmarkt met houten gevel en een groene luifel (past bij Pinewood)
export function createHardwareStore__build() {
  const g = new THREE.Group();
  const w = 11.6, h = 6.2, d = 9.0;
  const wood = makeToonMat(0x8a5a3c);
  const green = makeToonMat(0x2f6b45);
  const body = createOutlinedMesh(new THREE.BoxGeometry(w, h, d), wood, 0.055);
  body.position.y = h * 0.5;
  g.add(body);
  // Verticale planken
  for (let k = 0; k < 12; k++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.06, h - 0.4, 0.05), makeToonMat(0x6e4630));
    plank.position.set(-w * 0.5 + 0.5 + k * ((w - 1) / 11), h * 0.5, d * 0.5 + 0.03);
    g.add(plank);
  }
  // Schuurdak
  const rShape = new THREE.Shape();
  rShape.moveTo(-(w * 0.5 + 0.4), 0);
  rShape.lineTo(0, 1.6);
  rShape.lineTo(w * 0.5 + 0.4, 0);
  rShape.closePath();
  const rGeo = new THREE.ExtrudeGeometry(rShape, { depth: d + 0.6, bevelEnabled: false });
  rGeo.translate(0, 0, -(d + 0.6) * 0.5);
  const roof = createOutlinedMesh(rGeo, registerSeasonalMat(0x2f4a3a, 0xf2f6fb), 0.05);
  roof.position.y = h;
  g.add(roof);
  // Grote schuifdeur en etalage
  const door = createOutlinedMesh(new THREE.BoxGeometry(3.4, 3.0, 0.12), green, 0.03, false);
  door.position.set(-2.6, 1.5, d * 0.5 + 0.1);
  g.add(door);
  const doorGlass = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.6), warmWindowMat));
  doorGlass.position.set(-2.6, 1.45, d * 0.5 + 0.17);
  g.add(doorGlass);
  houseWindows.push({ mesh: doorGlass, timer: Math.random() * 10 });
  const win = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.9), warmWindowMat));
  win.position.set(2.8, 1.8, d * 0.5 + 0.07);
  g.add(win);
  houseWindows.push({ mesh: win, timer: Math.random() * 10 });
  const awning = createOutlinedMesh(new THREE.BoxGeometry(w - 0.6, 0.2, 1.4), green, 0.035, false);
  awning.position.set(0, 3.75, d * 0.5 + 0.65);
  awning.rotation.x = 0.22;
  g.add(awning);
  const board = createOutlinedMesh(new THREE.BoxGeometry(9.4, 1.6, 0.16), green, 0.03, false);
  board.position.set(0, 5.05, d * 0.5 + 0.1);
  g.add(board);
  const textTop = mallTextPlane('PINEWOOD', '#2f6b45', '#f4c430', 4.4, 0.55);
  textTop.position.set(0, 5.5, d * 0.5 + 0.23);
  g.add(textTop);
  const text = mallTextPlane('HARDWARE', '#2f6b45', '#ffffff', 8.8, 0.85);
  text.position.set(0, 4.85, d * 0.5 + 0.23);
  g.add(text);
  g.userData.lightSpecs = { width: w * 0.94, yPos: h - 0.2, zFront: d * 0.5 + 0.3 };
  return g;
}

// Klein café met gestreepte luifel
export function createMallCafe__build() {
  const g = new THREE.Group();
  const w = 5.6, h = 4.6, d = 8.0;
  const body = createOutlinedMesh(new THREE.BoxGeometry(w, h, d), makeToonMat(0xf2e6d0), 0.05);
  body.position.y = h * 0.5;
  g.add(body);
  const parapet = createOutlinedMesh(new THREE.BoxGeometry(w + 0.1, 0.5, d + 0.12), makeToonMat(0x2f7a8a), 0.04, false);
  parapet.position.y = h + 0.2;
  g.add(parapet);
  const win = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.0), warmWindowMat));
  win.position.set(0, 1.7, d * 0.5 + 0.07);
  g.add(win);
  houseWindows.push({ mesh: win, timer: Math.random() * 10 });
  for (let k = 0; k < 7; k++) {
    const stripe = createOutlinedMesh(new THREE.BoxGeometry(0.78, 0.12, 1.3), makeToonMat(k % 2 ? 0xf6f2ea : 0x2f7a8a), 0.015, false);
    stripe.position.set(-2.35 + k * 0.78, 3.15, d * 0.5 + 0.6);
    stripe.rotation.x = 0.3;
    g.add(stripe);
  }
  const board = createOutlinedMesh(new THREE.BoxGeometry(4.6, 0.8, 0.14), makeToonMat(0x2f7a8a), 0.025, false);
  board.position.set(0, 3.95, d * 0.5 + 0.08);
  g.add(board);
  const text = mallTextPlane('CAFÉ', '#2f7a8a', '#ffffff', 4.3, 0.7);
  text.position.set(0, 3.95, d * 0.5 + 0.2);
  g.add(text);
  g.userData.lightSpecs = { width: w * 0.94, yPos: h + 0.3, zFront: d * 0.5 + 0.2 };
  return g;
}

export const MALL_SCALE = 1.0; // ware grootte: de mall wordt breder met extra panden, niet opgerekt
export function buildGeneralStore() {
  const rl = (lx, lz, yw) => rotateLocal(lx * MALL_SCALE, lz * MALL_SCALE, yw);
  const lot = ruralLots.find((l) => l.type === 'store');
  if (!lot) return;
  const { x: baseX, y: baseY, z: baseZ, yaw } = lot;

  const surfaceY = lot.roadY - 0.02;
  const slabDepthH = 3.2;

  mallExclusionZone = { baseX, baseZ, yaw };

  const complexGroup = new THREE.Group();
  complexGroup.position.set(baseX, surfaceY, baseZ);
  complexGroup.rotation.y = yaw;
  scene.add(complexGroup);

  const PARK_Z1 = 25.0; // voorrand van de parkeerplaats (drie rijen van 4,6 m)
  const pad = tagMap(new THREE.Mesh(new THREE.BoxGeometry(33.6, slabDepthH, PARK_Z1), storeAsphaltMat), 'paved');
  pad.position.set(0, -slabDepthH * 0.5, PARK_Z1 / 2);
  pad.receiveShadow = true;
  complexGroup.add(pad);

  const promenade = createOutlinedMesh(new THREE.BoxGeometry(34.2, slabDepthH + 0.16, 2.3), sidewalkMat, 0.042, false, true);
  promenade.position.set(0, -slabDepthH * 0.5 + 0.08, -1.15);
  complexGroup.add(promenade);

  const mallPlinth = createOutlinedMesh(new THREE.BoxGeometry(34.2, slabDepthH + 0.16, 9.8), stoneMat, 0.04, false, true);
  mallPlinth.position.set(0, -slabDepthH * 0.5 + 0.08, -7.2);
  complexGroup.add(mallPlinth);

  const superWing = createSupermarketWing();
  superWing.position.set(-11.1, 0.16, -2.3 - 4.4);
  complexGroup.add(superWing);

  const atrium = createMallAtriumCenter();
  atrium.position.set(0, 0.16, -2.3 - 4.7);
  complexGroup.add(atrium);

  const retailWing = createMallRetailWing();
  retailWing.position.set(11.1, 0.16, -2.3 - 4.4);
  complexGroup.add(retailWing);

  // Karrenstalling met een rij in elkaar geschoven winkelwagentjes
  const corralRoof = createOutlinedMesh(new THREE.BoxGeometry(3.2, 0.12, 1.4), makeToonMat(0x2d8a4e), 0.02, false);
  corralRoof.position.set(-15.3, 2.0, -1.15);
  complexGroup.add(corralRoof);
  [-1.5, 1.5].forEach((px) => {
    const post = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.9, 0.08), streetPostMat), 0.015);
    post.position.set(-15.3 + px, 1.1, -1.15);
    complexGroup.add(post);
  });
  for (let k = 0; k < 5; k++) {
    const cart = createShoppingCart();
    cart.position.set(-16.6 + k * 0.6, 0.16, -1.15);
    cart.rotation.y = Math.PI * 0.5;
    // De mallgroep is alleen in lengte/breedte vergroot: wagentjes houden hun echte maat
    cart.scale.set(0.95 / MALL_SCALE, 0.95, 0.95 / MALL_SCALE);
    complexGroup.add(cart);
  }

  // Groente- en fruitkramen voor de supermarkt
  {
    const stand = createProduceStand();
    stand.position.set(-7.4, 0.16, -1.3);
    stand.scale.set(1 / MALL_SCALE, 1, 1 / MALL_SCALE);
    complexGroup.add(stand);
    const sp = rl(-7.4, -1.3, yaw);
    hardColliders.push({ x: baseX + sp.x, z: baseZ + sp.z, r: 1.1 });
  }

  // Reclamezuil naast de inrit met de winkels eronder
  const pylon = new THREE.Group();
  [-1.2, 1.2].forEach((px) => {
    const leg = createOutlinedMesh(new THREE.BoxGeometry(0.35, 8.0, 0.35), makeToonMat(0x52657a), 0.03);
    leg.position.set(px, 4.0, 0);
    pylon.add(leg);
  });
  const pylonTop = createOutlinedMesh(new THREE.BoxGeometry(4.2, 1.4, 0.4), makeToonMat(0xc9643b), 0.04, false);
  const mallPylonTex = logoSignTexture('mall', { lines: ['PINEWOOD', 'MALL'], worldW: 4.0, worldH: 1.2, bg: '#c9643b', fg: '#fff8ee', plate: '#f7ead9' });
  pylonTop.position.y = 7.6;
  pylon.add(pylonTop);
  [1, -1].forEach((side) => {
    // logo (boodschappentas, op een crème rondje omdat de tas dezelfde kleur heeft als het bord) met de naam
    const t = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 1.2), new THREE.MeshBasicMaterial({ map: mallPylonTex, ...SIGN_MAT_OPTS }));
    t.position.set(0, 7.6, side * 0.25);
    if (side < 0) t.rotation.y = Math.PI;
    pylon.add(t);
  });
  [['SUPERMARKET', '#2d8a4e'], ['SHOES', '#d95d30'], ['FASHION', '#3b7ea1']].forEach(([label, bg], i) => {
    const panel = createOutlinedMesh(new THREE.BoxGeometry(3.6, 0.6, 0.3), trimWhiteMat, 0.02, false);
    panel.position.y = 6.4 - i * 0.72;
    pylon.add(panel);
    [1, -1].forEach((side) => {
      const t = mallTextPlane(label, bg, '#ffffff', 3.4, 0.5);
      t.position.set(0, 6.4 - i * 0.72, side * 0.2);
      if (side < 0) t.rotation.y = Math.PI;
      pylon.add(t);
    });
  });
  // De zuil staat buiten de groep, op het gras voor de parkeerplaats naast de inrit
  {
    const pp = rotateLocal(-9.5, 26.9, yaw);
    pylon.position.set(baseX + pp.x, getTerrainHeight(baseX + pp.x, baseZ + pp.z), baseZ + pp.z);
    pylon.rotation.y = yaw;
    scene.add(pylon);
    hardColliders.push({ x: baseX + pp.x, z: baseZ + pp.z, r: 1.4 });
  }

  // Losse winkelwagentjes op de parkeerplaats (omrijdbaar)
  [[-5.5, 7.4, 0.4], [7.4, 6.8, 2.2], [-12.5, 21.0, -1.0]].forEach(([lx, lz, rot]) => {
    const lp = rl(lx, lz, yaw);
    const cart = createShoppingCart();
    const wx = baseX + lp.x;
    const wz = baseZ + lp.z;
    cart.position.set(wx, surfaceY, wz);
    cart.rotation.y = yaw + rot;
    scene.add(cart);
    registerDestructible(cart, wx, surfaceY, wz, 0.55, 'small', 6, 'Shopping cart');
  });

  complexGroup.updateMatrixWorld(true);
  [superWing, atrium, retailWing].forEach((wing) => {
    addRoofStringLights(wing, wing.userData.lightSpecs.width, wing.userData.lightSpecs.yPos, wing.userData.lightSpecs.zFront);
  });

  [-13.8, -8.2, -2.7, 2.7, 8.2, 13.8].forEach((cx) => {
    const wc = rl(cx, -6.8, yaw);
    hardColliders.push({ x: baseX + wc.x, z: baseZ + wc.z, r: 4.35 * MALL_SCALE });
  });

  // Standaard parkeervak op het hele eiland: 2,6 m breed en 4,6 m diep
  const bayWidth = PARK_BAY_W;
  const bayDepth = PARK_BAY_D;
  const stripeGeo = new THREE.PlaneGeometry(0.16, bayDepth);
  const stopGeo = new THREE.BoxGeometry(1.55, 0.1, 0.22);

  function addParkingRow(xCenters, rowZ, stopOffsetZ) {
    const lineXs = [];
    xCenters.forEach((cx, idx) => {
      if (idx === 0 || Math.abs(cx - xCenters[idx - 1] - bayWidth) > 0.2) {
        lineXs.push(cx - bayWidth * 0.5);
      }
      lineXs.push(cx + bayWidth * 0.5);

      const stop = new THREE.Mesh(stopGeo, wheelStopMat);
      stop.position.set(cx, 0.05, rowZ + stopOffsetZ);
      complexGroup.add(stop);
      markBay(stop, rowZ);
    });

    lineXs.forEach((lx) => {
      const stripe = new THREE.Mesh(stripeGeo, storeLineMat);
      stripe.rotation.x = -Math.PI * 0.5;
      stripe.position.set(lx, 0.015, rowZ);
      complexGroup.add(stripe);
    });
  }

  // Drie rijen op één raster (de lijnen lopen door):
  //   rij A  z 0,2..4,8    neus naar de mall          rijpad 1  z 4,8..9,6
  //   rij B  z 9,6..14,2   neus naar de weg  ┐ rug aan rug
  //   rij C  z 14,2..18,8  neus naar de mall ┘        rijpad 2  z 18,8..23,6 (hier komt de inrit op uit)
  // In het midden een doorsteek tussen de twee rijpaden en het looppad naar de ingang.
  const gridMain = [-14.0, -11.4, -8.8, -6.2, -3.6, 3.6, 6.2, 8.8, 11.4, 14.0];
  const stopOff = PARK_BAY_D * 0.5 - 0.45;
  [gridMain].forEach((grid) => {
    addParkingRow(grid, 2.5, -stopOff);
    addParkingRow(grid, 11.9, stopOff);
    addParkingRow(grid, 16.5, -stopOff);
  });
  // Middenlijn tussen de rug-aan-rugrijen
  [[-8.8, 13.0], [8.8, 13.0]].forEach(([mx, mw]) => {
    const ml = new THREE.Mesh(new THREE.PlaneGeometry(mw, 0.14), storeLineMat);
    ml.rotation.x = -Math.PI * 0.5;
    ml.position.set(mx, 0.016, 14.2);
    complexGroup.add(ml);
  });

  // Plantenstroken rondom de parkeerplaats. De lange stroken stoppen precies waar de voorstroken beginnen,
  // zodat de hoeken netjes als een L aansluiten. Opening voor de inrit (midden); links en rechts gespiegeld.
  const FRONT_Z0 = 23.6; // voorstrook loopt van 23,6 tot 25,0
  const planterStrips = [
    // [x0, x1, z0, z1]
    [-16.7, -15.3, 0, FRONT_Z0],       // linkerrand
    [-16.7, -5.9, FRONT_Z0, PARK_Z1],  // voor links (tot de inrit)
    [5.9, 16.7, FRONT_Z0, PARK_Z1],    // voor rechts (vanaf de inrit)
    [15.3, 16.7, 0, FRONT_Z0]          // rechterrand (spiegelbeeld van links)
  ];
  const hedgeMat = registerSeasonalMat(0x3f6e3c, 0xe8eff4);
  planterStrips.forEach(([x0, x1, z0, z1]) => {
    const w = x1 - x0;
    const d = z1 - z0;
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;
    const curb = createOutlinedMesh(new THREE.BoxGeometry(w, 0.26, d), stoneMat, 0.025, false, true);
    curb.position.set(cx, 0.13, cz);
    complexGroup.add(curb);
    const grass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.24, 0.06, d - 0.24), blockLawnMat);
    grass.position.set(cx, 0.28, cz);
    complexGroup.add(grass);
    // Lage haag in het midden van de strook (0,7 m breed), doorlopend tot de hoek; plat te rijden
    const along = w > d;
    createHedgeRun({
      toWorld: (lx, lz) => { const p = rl(lx, lz, yaw); return { x: baseX + p.x, z: baseZ + p.z }; },
      yaw,
      x0: along ? x0 + 0.15 : cx, z0: along ? cz : z0 + 0.15,
      x1: along ? x1 - 0.15 : cx, z1: along ? cz : z1 - 0.15,
      height: 0.5, thick: 0.7, mat: hedgeMat, baseY: surfaceY + 0.3
    });
  });
  // Bomen: overal dezelfde regelmaat (~5,6 m), niet op de plek van een lantaarn, en niet voor een bord (de eerste
  // boom van de zijstroken stond voor de winkelborden in de gevel)
  const treeSpots = [
    [-16.0, 7.4], [-16.0, 13.2], [-16.0, 19.0],
    [-13.0, 24.3], [-8.6, 24.3],
    [8.6, 24.3], [13.0, 24.3],
    [16.0, 7.4], [16.0, 13.2], [16.0, 19.0]
  ];
  // Lantaarns: rondom het parkeerterrein (zijstroken en voorstrook), en vier langs de gevel
  // rondom het parkeerterrein: twee op elke zijstrook en twee op de voorstrook (tussen de bomen)
  const lampSpots = [[-16.0, 4.5], [-16.0, 16.1], [16.0, 4.5], [16.0, 16.1], [-10.8, 24.3], [10.8, 24.3]];
  treeSpots.forEach(([tx, tz]) => {
    const wp = rl(tx, tz, yaw);
    const tree = createParkTree();
    const ty = surfaceY + 0.3;
    tree.position.set(baseX + wp.x, ty, baseZ + wp.z);
    tree.scale.setScalar(1.15);
    scene.add(tree);
    registerDestructible(tree, baseX + wp.x, ty, baseZ + wp.z, 0.7, 'tree', 15, 'Parking lot tree');
    markLastPlanted();
  });
  lampSpots.forEach(([lx, lz]) => {
    const wp = rl(lx, lz, yaw);
    createSmashableStreetLampAt(baseX + wp.x, surfaceY + 0.3, baseZ + wp.z);
  });

  const promY = surfaceY + 0.16;
  [-15.8, -5.4, 5.4, 15.8].forEach((lx) => {
    const wp = rl(lx, -0.5, yaw);
    createSmashableStreetLampAt(baseX + wp.x, promY, baseZ + wp.z);
  });

  [-7.8, 7.8].forEach((lx) => {
    const wp = rl(lx, -1.5, yaw);
    createBenchAt(baseX + wp.x, promY, baseZ + wp.z, yaw);
  });

  [-13.0, -1.9, 13.0].forEach((lx) => {
    const wp = rl(lx, -0.6, yaw);
    createTrashBinAt(baseX + wp.x, promY, baseZ + wp.z);
  });
}
buildGeneralStore();

// Kaart: gebouwen krijgen hun soort mee (zie map-tags.js)
export function createSupermarketWing(...args) { return declareScale(tagMap(createSupermarketWing__build(...args), 'shop'), { kind: 'work', door: 2.3, doorW: 1.3, etalage: 2.3 }); }
export function createMallAtriumCenter(...args) { return declareScale(tagMap(createMallAtriumCenter__build(...args), 'shop'), { kind: 'work', door: 2.6, doorW: 3.5, etalage: 2.5 }); }
export function createMallRetailWing(...args) { return declareScale(tagMap(createMallRetailWing__build(...args), 'shop'), { kind: 'work', floors: 2, window: 1.55, etalage: 2.3, ground: 4.0 }); }
export function createHardwareStore(...args) { return declareScale(tagMap(createHardwareStore__build(...args), 'shop'), { kind: 'work', door: 2.6, doorW: 2.8, window: 1.9 }); }
export function createMallCafe(...args) { return declareScale(tagMap(createMallCafe__build(...args), 'shop'), { kind: 'work', etalage: 2.0 }); }
