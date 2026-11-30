import { rotateLocal } from './mall.js';
import { getShopSignTexture } from './town-center.js';
import { PARK_BAY_D, PARK_BAY_W, addRoofStringLights, createHedgeRun, houseWindows, markBay, sidewalkMat, storeAsphaltMat, storeLineMat, streetPostMat, warmWindowMat, wheelStopMat } from './town-kit.js';

// Fastfood-diner langs de strandboulevard en de koffiestop.
import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, addOutline, addFrameOutline } from '../core/scene-setup.js';
import { ruralLots } from '../world/water-lots.js';
import { hardColliders, registerDestructible } from '../physics/demolition.js';
import { tagMap } from '../core/map-tags.js';
// Tekst op borden: altijd net vóór het bord tekenen (geen flikkeren/wegvallen op afstand)
// Borden: echte sRGB-kleuren en geen filmische tonemapping, zodat rood rood blijft en tekst scherp is
const SIGN_MAT_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };

// =========================================================
// FASTFOOD-DINER LANGS DE STRANDBOULEVARD: hoge reclamezuil, rood-witte luifel,
// reuzenburger op het dak, drive-thru en een handvol parkeervakken
// =========================================================
export function makeDinerSignTexture() {
  return makeBurgerLogoTexture();
}


export const dinerCreamMat = makeToonMat(0xfdf6e3);
export const dinerRedMat = makeToonMat(0xd62839);
export const dinerChromeMat = makeToonMat(0xcfd8dc);
export const dinerTealRoofMat = registerSeasonalMat(0x2bb3a3, 0xf2f6fb);
export const dinerYellowMat = makeToonMat(0xffd23f);
export const bunMat = makeToonMat(0xe0a04a);
export const pattyMat = makeToonMat(0x5a3220);
export const lettuceMat = makeToonMat(0x6cc04a);
export const cheeseMat = makeToonMat(0xffc83d);


export function createDinerPylon() {
  const g = new THREE.Group();
  [-1.6, 1.6].forEach((px) => {
    const pole = createOutlinedMesh(new THREE.BoxGeometry(0.45, 9.0, 0.45), dinerRedMat, 0.035);
    pole.position.set(px, 4.5, 0);
    g.add(pole);
  });
  const signMat = new THREE.MeshBasicMaterial({ map: makeDinerSignTexture(), ...SIGN_MAT_OPTS });
  const board = createOutlinedMesh(new THREE.BoxGeometry(6.4, 3.2, 0.45), dinerRedMat, 0.05, false);
  board.position.y = 7.6;
  g.add(board);
  [1, -1].forEach((side) => {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(6.1, 2.95), signMat);
    face.position.set(0, 7.6, side * 0.24);
    if (side < 0) face.rotation.y = Math.PI;
    g.add(face);
  });
  // Gele pijl bovenop, typisch Amerikaans
  const arrow = createOutlinedMesh(new THREE.ConeGeometry(0.9, 1.6, 4), dinerYellowMat, 0.035, false);
  arrow.position.set(0, 9.9, 0);
  arrow.rotation.y = Math.PI / 4;
  g.add(arrow);
  const ring = createOutlinedMesh(new THREE.TorusGeometry(0.7, 0.12, 6, 16), dinerYellowMat, 0.02, false);
  ring.position.set(0, 9.2, 0);
  g.add(ring);
  return g;
}

export function createDriveThruMenu() {
  const g = new THREE.Group();
  const post = createOutlinedMesh(new THREE.BoxGeometry(0.2, 1.6, 0.2), streetPostMat, 0.02, false);
  post.position.y = 0.8;
  g.add(post);
  const board = createOutlinedMesh(new THREE.BoxGeometry(1.8, 1.1, 0.18), dinerRedMat, 0.03, false);
  board.position.y = 1.9;
  g.add(board);
  const menu = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.85), dinerYellowMat);
  menu.position.set(0, 1.9, 0.1);
  g.add(menu);
  return g;
}

export function buildRoadsideDiner() {
  const lot = ruralLots.find((l) => l.type === 'diner');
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
  const collide = (lx, lz, r) => {
    const p = toWorld(lx, lz);
    hardColliders.push({ x: p.x, z: p.z, r });
  };

  // ---- Groot asfaltplein tot aan de weg ----
  const roadEdgeLZ = lot.dist - 4.6;
  const slabH = 3.2;
  const padMinLZ = -17;
  // Plein stopt voor de weg; de oprit verbindt het met de weg. Krap rond restaurant, drive-thru en terras.
  const padFrontLZ = 14.6;
  const padDepth = padFrontLZ - padMinLZ;
  const padX0 = -29.8;
  const padX1 = 10.0;
  const pad = tagMap(new THREE.Mesh(new THREE.BoxGeometry(padX1 - padX0, slabH, padDepth), storeAsphaltMat), 'paved');
  pad.position.set((padX0 + padX1) * 0.5, -slabH * 0.5, padMinLZ + padDepth * 0.5);
  pad.receiveShadow = true;
  g.add(pad);
  const plinth = createOutlinedMesh(new THREE.BoxGeometry(17, slabH + 0.16, 11), sidewalkMat, 0.04, false, true);
  plinth.position.set(-6, -slabH * 0.5 + 0.08, -6.5);
  g.add(plinth);

  // ---- PINE BURGER restaurant ----
  const restaurant = createBurgerRestaurant();
  restaurant.position.set(-6, 0.16, -6.5);
  g.add(restaurant);
  // Botsranden die de muren strak volgen (zodat de drive-thru-baan vrij blijft)
  [-11.5, -8.5, -5.5, -1.7].forEach((cx) => [-8.5, -4.5].forEach((cz) => collide(cx, cz, 3.2)));

  // ---- Drive-thru baan om het restaurant (donkerder asfalt, witte randlijnen en pijlen) ----
  const laneMat = makeToonMat(0x2f2d33, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const lanes = [
    [5.6, -7.5, 3.6, 17.0],   // rechts, van voren naar achter
    [-10.4, -14.6, 35.6, 3.6], // achterlangs
    [-26.4, -7.7, 3.6, 17.4]   // links (voorbij het terras), terug naar voren
  ];
  lanes.forEach(([cx, cz, w, d]) => {
    const lane = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), laneMat);
    lane.position.set(cx, 0.02, cz);
    g.add(lane);
  });
  const arrowGeo = new THREE.ConeGeometry(0.55, 1.2, 3);
  arrowGeo.rotateX(-Math.PI / 2);
  [[5.6, -2, 0], [5.6, -10, 0], [-3, -14.6, Math.PI / 2], [-12, -14.6, Math.PI / 2], [-21, -14.6, Math.PI / 2], [-26.4, -10, Math.PI], [-26.4, -2, Math.PI]].forEach(([ax, az, rot]) => {
    const arrow = new THREE.Mesh(arrowGeo, storeLineMat);
    arrow.scale.y = 0.05;
    arrow.position.set(ax, 0.06, az);
    arrow.rotation.y = rot;
    g.add(arrow);
  });
  const driveText = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.9), new THREE.MeshBasicMaterial({ map: getShopSignTexture({ label: 'DRIVE THRU', bg: '#2f2d33', fg: '#ffffff' }), ...SIGN_MAT_OPTS }));
  driveText.rotation.x = -Math.PI / 2;
  driveText.rotation.z = Math.PI / 2;
  driveText.position.set(5.6, 0.07, 0.5);
  g.add(driveText);

  // Menubord met overkapping + speakerpaal langs de baan
  const menuBoard = createDriveThruMenu();
  menuBoard.scale.setScalar(1.5);
  menuBoard.position.set(8.4, 0, -6.5);
  menuBoard.rotation.y = -Math.PI * 0.5;
  g.add(menuBoard);
  collide(8.4, -6.5, 0.8);
  const canopy = createOutlinedMesh(new THREE.BoxGeometry(2.6, 0.18, 2.0), dinerRedMat, 0.025, false);
  canopy.position.set(8.4, 3.9, -6.5);
  g.add(canopy);
  const speaker = createOutlinedMesh(new THREE.BoxGeometry(0.3, 1.2, 0.3), dinerYellowMat, 0.02, false);
  speaker.position.set(8.0, 0.6, -9.6);
  g.add(speaker);


  // ---- Eenvoudig terras tegen de zijgevel: tegelvloer, tafeltjes met parasols, haagje en één lichtslinger ----
  {
    const x0 = -24.0;
    const x1 = -14.7;
    const z0 = -12.4;
    const z1 = 2.4;
    const floor = createOutlinedMesh(new THREE.BoxGeometry(x1 - x0, 0.16, z1 - z0), makeToonMat(0xe2d6c2), 0.03, false, true);
    floor.position.set((x0 + x1) * 0.5, 0.08, (z0 + z1) * 0.5);
    g.add(floor);
    // Lage haag langs de buitenkant (tegen de drive-thru), met een opening aan de voorkant
    const hedgeMat = registerSeasonalMat(0x3f6e3c, 0xe8eff4);
    // (plat te rijden: korte stukken)
    createHedgeRun({ toWorld, yaw, x0: x0 + 0.45, z0: z0 + 0.2, x1: x0 + 0.45, z1: z1 - 0.2, height: 0.8, thick: 0.7, mat: hedgeMat, baseY: surfaceY + 0.16 });
    createHedgeRun({ toWorld, yaw, x0: x0 + 0.8, z0: z0 + 0.45, x1: x1 - 0.2, z1: z0 + 0.45, height: 0.8, thick: 0.7, mat: hedgeMat, baseY: surfaceY + 0.16 });
    // Tafeltjes met parasols (los, omrijdbaar)
    const placeTable = (lx, lz, hex) => {
      const t = new THREE.Group();
      const top = createOutlinedMesh(new THREE.CylinderGeometry(0.6, 0.6, 0.08, 12), makeToonMat(0xf6f2ea), 0.015, false);
      top.position.y = 0.78;
      t.add(top);
      const leg = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), streetPostMat), 0.017);
      leg.position.y = 1.2;
      t.add(leg);
      const umb = createOutlinedMesh(new THREE.ConeGeometry(1.4, 0.55, 8), makeToonMat(hex), 0.025, false);
      umb.position.y = 2.45;
      t.add(umb);
      [-0.85, 0.85].forEach((sx) => {
        const stool = createOutlinedMesh(new THREE.CylinderGeometry(0.22, 0.22, 0.45, 8), makeToonMat(hex), 0.015, false);
        stool.position.set(sx, 0.23, 0);
        t.add(stool);
      });
      const w = toWorld(lx, lz);
      t.position.set(w.x, surfaceY + 0.16, w.z);
      t.rotation.y = yaw;
      scene.add(t);
      registerDestructible(t, w.x, surfaceY + 0.16, w.z, 0.9, 'small', 8, 'Patio table');
    };
    [[-20.8, -8.6, 0xd62839], [-17.4, -8.6, 0xffd23f], [-20.8, -4.0, 0xffd23f], [-17.4, -4.0, 0xd62839], [-20.8, 0.4, 0xd62839], [-17.4, 0.4, 0xffd23f]]
      .forEach(([lx, lz, c]) => placeTable(lx, lz, c));
    // Eén lichtslinger in de lengte van het terras
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe08a });
    const bulbGeo = new THREE.SphereGeometry(0.09, 6, 5);
    [z0 + 1.0, z1 - 0.6].forEach((pz) => {
      const pole = createOutlinedMesh(new THREE.CylinderGeometry(0.06, 0.07, 3.6, 6), makeToonMat(0x3a3a3a), 0.015, false);
      pole.position.set(x0 + 1.2, 1.9, pz);
      g.add(pole);
    });
    for (let k = 0; k <= 14; k++) {
      const f = k / 14;
      const bulb = addOutline(new THREE.Mesh(bulbGeo, bulbMat), 0.012);
      bulb.position.set(x0 + 1.2, 3.6 - Math.sin(f * Math.PI) * 0.6, THREE.MathUtils.lerp(z0 + 1.0, z1 - 0.6, f));
      g.add(bulb);
    }
  }

  // ---- Parkeervakken (twee rijen voor het restaurant) ----
  const bayW = PARK_BAY_W;
  const bayD = PARK_BAY_D;
  const stripeGeo = new THREE.PlaneGeometry(0.16, bayD);
  const stopGeo = new THREE.BoxGeometry(1.55, 0.1, 0.22);
  // Nieuwe indeling: rij A voor de pui (naast het terras), rij B langs de voorkant;
  // daartussen een rijbaan van ~5 m die de uitgang van de drive-thru (linksvoor) verbindt met de inrit,
  // en rechts van de inrit een vrije strook naar het begin van de drive-thru.
  // stop: -1 = stootrand aan de kant van het restaurant (rij A, je rijdt erin richting de pui),
  //       +1 = stootrand aan de wegkant/zeekant (rij B en C, je rijdt erin richting de weg)
  const rows = [
    { z: 2.3, x0: -13.5, n: 5, stop: -1 },  // rij A: x -13,5 .. -0,5, z 0 .. 4,6 (tegen de sokkel)
    { z: 11.9, x0: -24.4, n: 8, stop: 1 },  // rij B: x -24,4 .. -3,6, z 9,6 .. 14,2 (rijpad 5 m)
    { z: 11.9, x0: 4.6, n: 2, stop: 1 }     // rij C: twee vakken rechts van de inrit
  ];
  rows.forEach(({ z: rowZ, x0, n, stop: stopSide }) => {
    for (let k = 0; k <= n; k++) {
      const lx = x0 + k * bayW;
      const stripe = new THREE.Mesh(stripeGeo, storeLineMat);
      stripe.rotation.x = -Math.PI * 0.5;
      stripe.position.set(lx, 0.02, rowZ);
      g.add(stripe);
      if (k < n) {
        const stop = new THREE.Mesh(stopGeo, wheelStopMat);
        stop.position.set(lx + bayW * 0.5, 0.05, rowZ + stopSide * (bayD * 0.5 - 0.35));
        g.add(stop);
        markBay(stop, rowZ);
      }
    }
  });
  // Pijlen op de rijbaan: van de drive-thru-uitgang naar de inrit
  [[-22, 7.1], [-12, 7.1], [-3, 7.1]].forEach(([ax, az]) => {
    const arrow = new THREE.Mesh(arrowGeo, storeLineMat);
    arrow.scale.y = 0.05;
    arrow.position.set(ax, 0.06, az);
    arrow.rotation.y = -Math.PI / 2;
    g.add(arrow);
  });

  // ---- Reclamezuilen aan de weg ----
  const pylon = createDinerPylon();
  pylon.scale.setScalar(1.25);
  pylon.position.set(-27.6, 0, roadEdgeLZ - 5.2);
  pylon.rotation.y = Math.PI * 0.5;
  g.add(pylon);
  collide(-27.6, roadEdgeLZ - 5.2, 2.3);

  g.updateMatrixWorld(true);
  addRoofStringLights(restaurant, restaurant.userData.lightSpecs.width, restaurant.userData.lightSpecs.yPos, restaurant.userData.lightSpecs.zFront);

  // Nachtgloed van de borden
  [toWorld(-27.6, roadEdgeLZ - 5.2), toWorld(-6, 0)].forEach((p, i) => {
    const glow = new THREE.PointLight(0xff6a4a, 0, 30, 1.6);
    glow.position.set(p.x, surfaceY + (i === 0 ? 9 : 4.5), p.z);
    scene.add(glow);
    dinerNightLights.push(glow);
  });
}

// ---- Bouwstenen voor het fastfoodplein ----
export function makeBurgerLogoTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#d62839';
  ctx.fillRect(0, 0, 512, 256);
  // Burgericoon
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.arc(110, 128, 86, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e0a04a';
  ctx.beginPath();
  ctx.ellipse(110, 108, 56, 30, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#6cc04a';
  ctx.fillRect(54, 112, 112, 10);
  ctx.fillStyle = '#5a3220';
  ctx.fillRect(56, 122, 108, 16);
  ctx.fillStyle = '#e0a04a';
  ctx.fillRect(58, 140, 104, 16);
  // Naam
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillText('PINE', 216, 96);
  ctx.fillText('BURGER', 216, 160);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('DRIVE THRU · 24/7', 218, 216);
  const tex = Object.assign(new THREE.CanvasTexture(canvas), { colorSpace: THREE.SRGBColorSpace });
  tex.needsUpdate = true;
  return tex;
}

export function makeCoffeeLogoTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f6f2ea';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#1f6b45';
  ctx.beginPath();
  ctx.arc(128, 128, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(84, 88, 70, 72);
  ctx.beginPath();
  ctx.arc(164, 120, 18, -Math.PI / 2, Math.PI / 2);
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText('PINE COFFEE', 128, 200);
  const tex = Object.assign(new THREE.CanvasTexture(canvas), { colorSpace: THREE.SRGBColorSpace });
  tex.needsUpdate = true;
  return tex;
}

export function createBurgerRestaurant__build() {
  const g = new THREE.Group();
  const w = 15.0, h = 4.8, d = 9.0;
  const body = createOutlinedMesh(new THREE.BoxGeometry(w, h, d), makeToonMat(0xfdf6ec), 0.055);
  body.position.y = h * 0.5;
  g.add(body);
  const base = createOutlinedMesh(new THREE.BoxGeometry(w + 0.12, 1.0, d + 0.12), dinerRedMat, 0.04, false);
  base.position.y = 0.5;
  g.add(base);
  // Brede rode dakrand met gele streep en het logo
  const roofBand = createOutlinedMesh(new THREE.BoxGeometry(w + 0.8, 1.5, d + 0.8), dinerRedMat, 0.05);
  roofBand.position.y = h + 0.6;
  g.add(roofBand);
  const yellowStripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.84, 0.22, d + 0.84), dinerYellowMat);
  yellowStripe.position.y = h - 0.05;
  g.add(yellowStripe);
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.6), new THREE.MeshBasicMaterial({ map: makeBurgerLogoTexture(), ...SIGN_MAT_OPTS }));
  logo.position.set(0, h + 0.9, d * 0.5 + 0.46);
  g.add(logo);
  // Grote glazen pui met gele kozijnen en de entree
  [-5.2, -1.9, 1.9, 5.2].forEach((wx) => {
    const glass = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.6), warmWindowMat));
    glass.position.set(wx, 2.2, d * 0.5 + 0.06);
    g.add(glass);
    houseWindows.push({ mesh: glass, timer: Math.random() * 10 });
  });
  const entrance = createOutlinedMesh(new THREE.BoxGeometry(1.6, 3.2, 0.2), dinerYellowMat, 0.03, false);
  entrance.position.set(0, 1.6, d * 0.5 + 0.1);
  g.add(entrance);
  const door = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.7), warmWindowMat));
  door.position.set(0, 1.4, d * 0.5 + 0.22);
  g.add(door);
  // Opvallende gele vin met het logo-icoon boven de entree (eigen merkteken)
  const fin = createOutlinedMesh(new THREE.BoxGeometry(0.5, 3.4, 1.6), dinerYellowMat, 0.04);
  fin.position.set(w * 0.5 - 1.4, h + 2.6, d * 0.5 - 0.6);
  g.add(fin);
  const finDisc = createOutlinedMesh(new THREE.CylinderGeometry(0.9, 0.9, 0.6, 16), dinerRedMat, 0.03, false);
  finDisc.rotation.z = Math.PI / 2;
  finDisc.position.set(w * 0.5 - 1.4, h + 4.0, d * 0.5 - 0.6);
  g.add(finDisc);
  // Afhaalloket achterop met gele luifel
  const pickup = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.2), warmWindowMat));
  pickup.position.set(4.0, 1.8, -d * 0.5 - 0.06);
  pickup.rotation.y = Math.PI;
  g.add(pickup);
  const pickAwn = createOutlinedMesh(new THREE.BoxGeometry(2.6, 0.15, 1.2), dinerYellowMat, 0.025, false);
  pickAwn.position.set(4.0, 2.75, -d * 0.5 - 0.6);
  g.add(pickAwn);
  // De reuzenburger blijft het herkenningspunt op het dak
  const burger = new THREE.Group();
  const bottomBun = createOutlinedMesh(new THREE.CylinderGeometry(1.5, 1.4, 0.5, 14), bunMat, 0.04);
  bottomBun.position.y = 0.25;
  burger.add(bottomBun);
  const patty = createOutlinedMesh(new THREE.CylinderGeometry(1.62, 1.62, 0.42, 14), pattyMat, 0.04);
  patty.position.y = 0.71;
  burger.add(patty);
  const lettuce = createOutlinedMesh(new THREE.CylinderGeometry(1.75, 1.7, 0.16, 14), lettuceMat, 0.03, false);
  lettuce.position.y = 1.0;
  burger.add(lettuce);
  const topBun = createOutlinedMesh(new THREE.SphereGeometry(1.55, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), bunMat, 0.045);
  topBun.position.y = 1.08;
  topBun.scale.y = 0.85;
  burger.add(topBun);
  burger.position.set(-4.5, h + 1.35, -0.8);
  g.add(burger);
  g.userData.lightSpecs = { width: w * 0.94, yPos: h - 0.2, zFront: d * 0.5 + 0.5 };
  return g;
}

export function createCoffeeKiosk__build() {
  const g = new THREE.Group();
  const greenMat = makeToonMat(0x1f6b45);
  const body = createOutlinedMesh(new THREE.BoxGeometry(6.4, 3.4, 4.6), makeToonMat(0xf6f2ea), 0.045);
  body.position.y = 1.7;
  g.add(body);
  const lower = createOutlinedMesh(new THREE.BoxGeometry(6.5, 1.1, 4.7), greenMat, 0.03, false);
  lower.position.y = 0.55;
  g.add(lower);
  const roof = createOutlinedMesh(new THREE.BoxGeometry(7.2, 0.35, 5.4), greenMat, 0.04);
  roof.position.y = 3.6;
  g.add(roof);
  for (let k = 0; k < 8; k++) {
    const stripe = createOutlinedMesh(new THREE.BoxGeometry(0.78, 0.12, 1.2), k % 2 ? makeToonMat(0xf6f2ea) : greenMat, 0.015, false);
    stripe.position.set(-2.75 + k * 0.78, 2.7, 2.85);
    stripe.rotation.x = 0.3;
    g.add(stripe);
  }
  const win = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.3), warmWindowMat));
  win.position.set(0, 1.9, 2.32);
  g.add(win);
  houseWindows.push({ mesh: win, timer: Math.random() * 10 });
  // Drive-thru loket aan de zijkant
  const side = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.1), warmWindowMat));
  side.position.set(3.22, 1.9, 0);
  side.rotation.y = Math.PI / 2;
  g.add(side);
  // Rond logobord op het dak
  const logo = new THREE.Mesh(new THREE.CircleGeometry(1.25, 24), new THREE.MeshBasicMaterial({ map: makeCoffeeLogoTexture(), ...SIGN_MAT_OPTS }));
  logo.position.set(0, 4.95, 0.3);
  g.add(logo);
  const logoBack = createOutlinedMesh(new THREE.CylinderGeometry(1.35, 1.35, 0.25, 24), greenMat, 0.03, false);
  logoBack.rotation.x = Math.PI / 2;
  logoBack.position.set(0, 4.95, 0.12);
  g.add(logoBack);
  return g;
}

export function createCoffeePylon() {
  const g = new THREE.Group();
  const pole = createOutlinedMesh(new THREE.BoxGeometry(0.35, 5.5, 0.35), makeToonMat(0x1f6b45), 0.03);
  pole.position.y = 2.75;
  g.add(pole);
  const tex = makeCoffeeLogoTexture();
  [1, -1].forEach((side) => {
    const face = new THREE.Mesh(new THREE.CircleGeometry(1.3, 24), new THREE.MeshBasicMaterial({ map: tex, ...SIGN_MAT_OPTS }));
    face.position.set(0, 6.4, side * 0.2);
    if (side < 0) face.rotation.y = Math.PI;
    g.add(face);
  });
  const ring = createOutlinedMesh(new THREE.CylinderGeometry(1.42, 1.42, 0.3, 24), makeToonMat(0x1f6b45), 0.03, false);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 6.4;
  g.add(ring);
  return g;
}


export const dinerNightLights = [];
buildRoadsideDiner();

// PINE COFFEE: losse drive-thru koffiekiosk aan de Prairie Road bij Moose Lake
export function buildCoffeeStop() {
  const lot = ruralLots.find((l) => l.type === 'coffee');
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
  const collide = (lx, lz, r) => {
    const p = toWorld(lx, lz);
    hardColliders.push({ x: p.x, z: p.z, r });
  };
  const roadEdgeLZ = lot.dist - 4.6;
  const slabH = 3.2;
  const padMinLZ = -8;
  // Het plein stopt een stuk voor de weg; een oprit (asfalt-inrit) verbindt het met de weg
  const padFrontLZ = 8.0;
  const padDepth = padFrontLZ - padMinLZ;
  // plein x -9..7: helemaal rechts komt de inrit binnen (lx 3,6), links aan de voorkant liggen de parkeervakken
  const pad = tagMap(new THREE.Mesh(new THREE.BoxGeometry(16, slabH, padDepth), storeAsphaltMat), 'paved');
  pad.position.set(-1, -slabH * 0.5, padMinLZ + padDepth * 0.5);
  pad.receiveShadow = true;
  g.add(pad);

  const kiosk = createCoffeeKiosk();
  kiosk.position.set(-2, 0.16, -4);
  g.add(kiosk);
  collide(-2, -4, 3.4);

  // Groen-wit terrasje (omrijdbaar), met uitzicht richting het meer
  const placeTable = (lx, lz, hex) => {
    const t = new THREE.Group();
    const top = createOutlinedMesh(new THREE.CylinderGeometry(0.6, 0.6, 0.08, 12), makeToonMat(0xf6f2ea), 0.015, false);
    top.position.y = 0.78;
    t.add(top);
    const leg = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), streetPostMat), 0.017);
    leg.position.y = 1.2;
    t.add(leg);
    const umb = createOutlinedMesh(new THREE.ConeGeometry(1.4, 0.55, 8), makeToonMat(hex), 0.025, false);
    umb.position.y = 2.45;
    t.add(umb);
    [-0.85, 0.85].forEach((sx) => {
      const stool = createOutlinedMesh(new THREE.CylinderGeometry(0.22, 0.22, 0.45, 8), makeToonMat(hex), 0.015, false);
      stool.position.set(sx, 0.23, 0);
      t.add(stool);
    });
    const w = toWorld(lx, lz);
    t.position.set(w.x, surfaceY, w.z);
    t.rotation.y = yaw;
    scene.add(t);
    registerDestructible(t, w.x, surfaceY, w.z, 0.9, 'small', 8, 'Patio table');
  };
  [[-7.2, -5.5, 0x2f7a4e], [-7.2, -1.5, 0xf6f2ea]].forEach(([lx, lz, c]) => placeTable(lx, lz, c));

  // Twee parkeervakjes (standaardmaat) links aan de voorkant van het plein; je parkeert met de neus naar de weg
  // (inrijden, voor de kiosk langs draaien en dan vooruit het vak in): de stootranden liggen aan de wegkant
  const BAY_Z = 5.6; // vakken z 3,3..7,9; daarachter een rijstrook van ~4 m voor de kiosk
  const stripeGeo = new THREE.PlaneGeometry(0.16, PARK_BAY_D);
  for (let k = 0; k <= 2; k++) {
    const stripe = new THREE.Mesh(stripeGeo, storeLineMat);
    stripe.rotation.x = -Math.PI * 0.5;
    stripe.position.set(-7.8 + k * PARK_BAY_W, 0.02, BAY_Z);
    g.add(stripe);
    if (k < 2) {
      const stop = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.1, 0.22), wheelStopMat);
      stop.position.set(-7.8 + (k + 0.5) * PARK_BAY_W, 0.05, BAY_Z + PARK_BAY_D * 0.5 - 0.45);
      g.add(stop);
      markBay(stop, BAY_Z);
    }
  }

  // Ronde koffiezuil aan de weg
  const coffeePylon = createCoffeePylon();
  coffeePylon.position.set(-11, 0, roadEdgeLZ - 2.2); // links aan de weg, ver van de inrit
  coffeePylon.rotation.y = Math.PI * 0.5;
  g.add(coffeePylon);
  collide(-11, roadEdgeLZ - 2.2, 0.8);



  const p = toWorld(-2, 0);
  const glow = new THREE.PointLight(0x7fe0a0, 0, 26, 1.6);
  glow.position.set(p.x, surfaceY + 4.5, p.z);
  scene.add(glow);
  dinerNightLights.push(glow);
}
buildCoffeeStop();

// =========================================================
// Kaart: gebouwen krijgen hun soort mee (zie map-tags.js)
export function createBurgerRestaurant(...args) { return tagMap(createBurgerRestaurant__build(...args), 'shop'); }
export function createCoffeeKiosk(...args) { return tagMap(createCoffeeKiosk__build(...args), 'shop'); }
