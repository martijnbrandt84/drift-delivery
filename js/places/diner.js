import { rotateLocal } from './mall.js';
import { getShopSignTexture } from './town-center.js';
import { PARK_AISLE_ONE, PARK_BAY_D, PARK_BAY_W, addRoofStringLights, nightLampHalos, createTrashBinAt, houseWindows, markBay, bayMarkers, sidewalkMat, storeAsphaltMat, storeLineMat, streetPostMat, warmWindowMat, wheelStopMat } from './town-kit.js';

// Fastfood-diner langs de strandboulevard en de koffiestop.
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, addOutline, addFrameOutline, outlineFor } from '../core/scene-setup.js';
import { ruralLots } from '../world/water-lots.js';
import { hardColliders, registerDestructible } from '../physics/demolition.js';
import { tagMap } from '../core/map-tags.js';
import { fitText, signTexture } from '../core/sign-text.js';
import { logoSignTexture } from '../core/logos.js';
import { declareScale } from '../core/scale.js';
// Tekst op borden: altijd net vóór het bord tekenen (geen flikkeren/wegvallen op afstand)
// Borden: echte sRGB-kleuren en geen filmische tonemapping, zodat rood rood blijft en tekst scherp is
const SIGN_MAT_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };

// =========================================================
// PINE BURGER LANGS DE STRANDBOULEVARD (ontwerp A1, park-paviljoen): cederhout en glas onder een rood zaagtanddak,
// een terras onder een stalen pergola met klimplanten, drive-thru en parkeervakken; hoge rode reclamezuil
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


// Reclamezuil aan de weg (A1): één donkere stalen paal met een rood logobord (logo met de naam aan beide kanten)
// en een stalen kap; past bij de stalen dakrand en de pergola
export function createDinerPylon() {
  const g = new THREE.Group();
  const steel = makeToonMat(0x2f3438);
  const pole = createOutlinedMesh(new THREE.BoxGeometry(0.5, 9.2, 0.5), steel, 0.035);
  pole.position.y = 4.6;
  g.add(pole);
  const signMat = new THREE.MeshBasicMaterial({ map: logoSignTexture('burger', { lines: ['PINE', 'BURGER'], worldW: 4.4, worldH: 2.1, fg: '#ffffff' }), transparent: true, ...SIGN_MAT_OPTS });
  const board = createOutlinedMesh(new THREE.BoxGeometry(4.6, 2.3, 0.4), dinerRedMat, 0.045, false);
  board.position.y = 10.35;
  g.add(board);
  [1, -1].forEach((side) => {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.1), signMat);
    face.position.set(0, 10.35, side * 0.215);
    if (side < 0) face.rotation.y = Math.PI;
    g.add(face);
  });
  const cap = createOutlinedMesh(new THREE.BoxGeometry(4.9, 0.22, 0.55), steel, 0.03, false);
  cap.position.y = 11.61;
  g.add(cap);
  const foot = createOutlinedMesh(new THREE.BoxGeometry(1.2, 0.5, 1.2), steel, 0.03, false);
  foot.position.y = 0.25;
  g.add(foot);
  return g;
}

// Getekende plaatjes van eten met inktlijn (geen tekst, zie "Geen kleine teksten"): burger, friet en milkshake
const INK = '#2a1810';
function drawFood(ctx, kind, cx, cy, s) {
  ctx.lineWidth = Math.max(2, s * 0.045);
  ctx.strokeStyle = INK;
  const shape = (fill, path) => { ctx.beginPath(); path(); ctx.fillStyle = fill; ctx.fill(); ctx.stroke(); };
  if (kind === 'burger') {
    shape('#e0a04a', () => ctx.ellipse(cx, cy + s * 0.22, s * 0.42, s * 0.12, 0, 0, Math.PI * 2));
    shape('#5a3220', () => ctx.ellipse(cx, cy + s * 0.08, s * 0.46, s * 0.11, 0, 0, Math.PI * 2));
    shape('#ffc83d', () => { ctx.moveTo(cx - s * 0.44, cy - s * 0.02); ctx.lineTo(cx + s * 0.44, cy - s * 0.02); ctx.lineTo(cx + s * 0.2, cy + s * 0.1); ctx.lineTo(cx - s * 0.1, cy + s * 0.1); ctx.closePath(); });
    shape('#6cc04a', () => ctx.ellipse(cx, cy - s * 0.04, s * 0.48, s * 0.07, 0, 0, Math.PI * 2));
    shape('#e8a050', () => { ctx.moveTo(cx - s * 0.42, cy - s * 0.08); ctx.quadraticCurveTo(cx, cy - s * 0.62, cx + s * 0.42, cy - s * 0.08); ctx.closePath(); });
    ctx.fillStyle = '#fdf6ec';
    [[-0.15, -0.28], [0.05, -0.34], [0.2, -0.22], [-0.02, -0.2]].forEach(([dx, dy]) => { ctx.beginPath(); ctx.ellipse(cx + dx * s, cy + dy * s, s * 0.03, s * 0.017, 0, 0, Math.PI * 2); ctx.fill(); });
  } else if (kind === 'fries') {
    for (let k = 0; k < 7; k++) shape('#ffd23f', () => ctx.rect(cx - s * 0.27 + k * s * 0.08, cy - s * (0.42 + (k % 3) * 0.06), s * 0.07, s * 0.5));
    shape('#d62839', () => { ctx.moveTo(cx - s * 0.34, cy - s * 0.08); ctx.lineTo(cx + s * 0.34, cy - s * 0.08); ctx.lineTo(cx + s * 0.25, cy + s * 0.4); ctx.lineTo(cx - s * 0.25, cy + s * 0.4); ctx.closePath(); });
    shape('#fdf6ec', () => ctx.arc(cx, cy + s * 0.14, s * 0.1, 0, Math.PI * 2));
  } else if (kind === 'coffee') {
    shape('#fdf6ec', () => { ctx.moveTo(cx - s * 0.24, cy - s * 0.3); ctx.lineTo(cx + s * 0.24, cy - s * 0.3); ctx.lineTo(cx + s * 0.18, cy + s * 0.42); ctx.lineTo(cx - s * 0.18, cy + s * 0.42); ctx.closePath(); });
    shape('#1f6b45', () => { ctx.moveTo(cx - s * 0.22, cy - s * 0.05); ctx.lineTo(cx + s * 0.22, cy - s * 0.05); ctx.lineTo(cx + s * 0.2, cy + s * 0.18); ctx.lineTo(cx - s * 0.2, cy + s * 0.18); ctx.closePath(); });
    shape('#3b3330', () => ctx.rect(cx - s * 0.28, cy - s * 0.4, s * 0.56, s * 0.1));
    ctx.strokeStyle = '#c9c1b2'; ctx.lineWidth = s * 0.03;
    [-0.1, 0.06].forEach((dx) => { ctx.beginPath(); ctx.moveTo(cx + dx * s, cy - s * 0.48); ctx.quadraticCurveTo(cx + (dx + 0.08) * s, cy - s * 0.58, cx + dx * s, cy - s * 0.68); ctx.stroke(); });
  } else if (kind === 'muffin') {
    shape('#7a4a2a', () => { ctx.moveTo(cx - s * 0.3, cy - s * 0.02); ctx.quadraticCurveTo(cx, cy - s * 0.62, cx + s * 0.3, cy - s * 0.02); ctx.closePath(); });
    shape('#d9a45a', () => { ctx.moveTo(cx - s * 0.26, cy - s * 0.02); ctx.lineTo(cx + s * 0.26, cy - s * 0.02); ctx.lineTo(cx + s * 0.2, cy + s * 0.38); ctx.lineTo(cx - s * 0.2, cy + s * 0.38); ctx.closePath(); });
    ctx.fillStyle = '#2a1810';
    [[-0.12, -0.18], [0.08, -0.26], [0.14, -0.1], [-0.02, -0.08]].forEach(([dx, dy]) => { ctx.beginPath(); ctx.arc(cx + dx * s, cy + dy * s, s * 0.025, 0, Math.PI * 2); ctx.fill(); });
  } else {
    shape('#fdf6ec', () => { ctx.moveTo(cx - s * 0.26, cy - s * 0.15); ctx.quadraticCurveTo(cx - s * 0.1, cy - s * 0.42, cx + s * 0.05, cy - s * 0.32); ctx.quadraticCurveTo(cx + s * 0.28, cy - s * 0.38, cx + s * 0.26, cy - s * 0.15); ctx.closePath(); });
    shape('#d62839', () => ctx.arc(cx + s * 0.04, cy - s * 0.4, s * 0.06, 0, Math.PI * 2));
    shape('#f29ac0', () => { ctx.moveTo(cx - s * 0.26, cy - s * 0.15); ctx.lineTo(cx + s * 0.26, cy - s * 0.15); ctx.lineTo(cx + s * 0.19, cy + s * 0.42); ctx.lineTo(cx - s * 0.19, cy + s * 0.42); ctx.closePath(); });
    shape('#fdf6ec', () => ctx.rect(cx - s * 0.23, cy + s * 0.05, s * 0.46, s * 0.1));
    ctx.beginPath(); ctx.moveTo(cx + s * 0.08, cy - s * 0.15); ctx.lineTo(cx + s * 0.18, cy - s * 0.55); ctx.lineWidth = s * 0.04; ctx.strokeStyle = '#d62839'; ctx.stroke();
  }
}
const foodTex = new Map();
// Poster (staand, 2:3): één groot plaatje op rood of crème
function foodPosterTexture(kind, bg) {
  const key = kind + bg;
  if (foodTex.has(key)) return foodTex.get(key);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 384;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 256, 384);
  ctx.strokeStyle = INK; ctx.lineWidth = 10; ctx.strokeRect(5, 5, 246, 374);
  ctx.fillStyle = bg === '#d62839' ? '#fdf6ec' : '#d62839';
  ctx.beginPath(); ctx.arc(128, 192, 104, 0, Math.PI * 2); ctx.fill();
  drawFood(ctx, kind, 128, 200, 190);
  const tex = signTexture(c);
  foodTex.set(key, tex);
  return tex;
}
// Menubord: drie plaatjes naast elkaar op crème
function menuBoardTexture(kinds) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 280;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fdf6ec'; ctx.fillRect(0, 0, 512, 280);
  kinds.forEach((k, i) => drawFood(ctx, k, 90 + i * 166, 150, 150));
  return signTexture(c);
}

export function createDriveThruMenu(boardMat = dinerRedMat, kinds = ['burger', 'fries', 'shake']) {
  const g = new THREE.Group();
  const post = createOutlinedMesh(new THREE.BoxGeometry(0.2, 1.6, 0.2), streetPostMat, 0.02, false);
  post.position.y = 0.8;
  g.add(post);
  const board = createOutlinedMesh(new THREE.BoxGeometry(1.8, 1.1, 0.18), boardMat, 0.03, false);
  board.position.y = 1.9;
  g.add(board);
  const menu = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.85), new THREE.MeshBasicMaterial({ map: menuBoardTexture(kinds), ...SIGN_MAT_OPTS }));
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
  // Parkeren: rij A voor de pui (neus naar het restaurant) en rij B langs de voorkant (neus naar de weg), met
  // daartussen de rijbaan in één richting (pijlen) van de drive-thru-uitgang (linksvoor) naar de inrit: één rijstrook
  // (PARK_AISLE_ONE). Rij B kijkt links op de voorrand van het terras (die loopt tot de achterkant van rij A).
  const ROW_A = 2.3; // vakken z 0..4,6
  const ROW_B = ROW_A + PARK_BAY_D + PARK_AISLE_ONE; // 11,7: vakken z 9,4..14,0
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
    [-26.4, -5.9, 3.6, 21.0]   // links langs het terras, terug naar voren tot het eind van het terras
  ];
  lanes.forEach(([cx, cz, w, d]) => {
    const lane = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), laneMat);
    lane.position.set(cx, 0.02, cz);
    g.add(lane);
  });
  const arrowGeo = new THREE.ConeGeometry(0.55, 1.2, 3);
  arrowGeo.rotateX(-Math.PI / 2);
  [[5.6, -2, 0], [5.6, -10, 0], [-3, -14.6, Math.PI / 2], [-12, -14.6, Math.PI / 2], [-21, -14.6, Math.PI / 2], [-26.4, -10, Math.PI], [-26.4, -1, Math.PI]].forEach(([ax, az, rot]) => {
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
  const speaker = createOutlinedMesh(new THREE.BoxGeometry(0.3, 1.2, 0.3), dinerRedMat, 0.02, false);
  speaker.position.set(8.0, 0.6, -9.6);
  g.add(speaker);


  // ---- Terras tegen de zijgevel onder een stalen pergola met klimplanten en lichtslingers, lange houten tafels ----
  {
    const x0 = -24.0;
    const x1 = -14.7;
    const z0 = -12.0; // achterkant gelijk met de sokkel van het restaurant (sokkel z -12,0 .. -1,0)
    const z1 = ROW_A + PARK_BAY_D * 0.5; // 4,6: tot de achterkant van rij A, aan de rijbaan
    const floor = createOutlinedMesh(new THREE.BoxGeometry(x1 - x0, 0.16, z1 - z0), makeToonMat(0xe2d6c2), 0.03, false, true);
    floor.position.set((x0 + x1) * 0.5, 0.08, (z0 + z1) * 0.5);
    g.add(floor);
    // Lage plantenbakken langs de buitenkant (tegen de drive-thru), met een opening aan de voorkant (los, omrijdbaar)
    // de achterkant (3 bakken) en de zijkant langs de drive-thru (6 bakken) helemaal dicht, sluitend op de hoek
    const PW = 0.8;
    for (let k = 0; k < 3; k++) {
      const len = (x1 - x0) / 3;
      placePlanter(toWorld, yaw, surfaceY + 0.16, x0 + len * (k + 0.5), z0 + PW * 0.5, len - 0.02);
    }
    for (let k = 0; k < 6; k++) {
      const len = (z1 - z0 - PW) / 6;
      placePlanter(toWorld, yaw, surfaceY + 0.16, x0 + PW * 0.5, z0 + PW + len * (k + 0.5), len - 0.02, Math.PI / 2);
    }
    // prullenbak bij de opening van het terras
    { const t = toWorld(-15.2, 2.0); createTrashBinAt(t.x, surfaceY + 0.16, t.z); }
    // Pergola: zes stalen staanders, twee langsliggers en dwarslatten om de 1,2 m; klimplanten over de latten
    const steelMat = makeToonMat(0x2f3438);
    const px0 = x0 + 1.4, px1 = x1 - 0.5, pz0 = z0 + 1.2, pz1 = z1 - 0.4, PY = 3.4;
    [px0, px1].forEach((px) => [pz0, (pz0 + pz1) * 0.5, pz1].forEach((pz) => {
      const post = createOutlinedMesh(new THREE.BoxGeometry(0.16, PY, 0.16), steelMat, 0.02, false);
      post.position.set(px, 0.16 + PY * 0.5, pz);
      g.add(post);
      collide(px, pz, 0.25);
    }));
    const beams = [];
    [px0, px1].forEach((px) => beams.push(new THREE.BoxGeometry(0.18, 0.24, pz1 - pz0 + 0.4).translate(px, 0.16 + PY, (pz0 + pz1) * 0.5)));
    for (let z = pz0; z <= pz1 + 0.01; z += 1.2) beams.push(new THREE.BoxGeometry(px1 - px0 + 0.5, 0.12, 0.1).translate((px0 + px1) * 0.5, 0.16 + PY + 0.18, z));
    g.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(beams), steelMat, 0.035, false));
    const leaves = [];
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let z = pz0; z <= pz1 + 0.01; z += 1.2) {
      for (let k = 0; k < 3; k++) leaves.push(new THREE.IcosahedronGeometry(0.32 + rnd() * 0.18, 0).translate(px0 + 0.4 + rnd() * (px1 - px0 - 0.8), 0.16 + PY + 0.3, z + (rnd() - 0.5) * 0.4));
    }
    [px0, px1].forEach((px) => [pz0, pz1].forEach((pz) => leaves.push(new THREE.IcosahedronGeometry(0.34, 0).scale(1, 2.6, 1).translate(px, 0.16 + PY * 0.55, pz))));
    g.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(leaves), registerSeasonalMat(0x6f9a3e, 0xe8eff4), 0.025, false));
    // Lange houten picknicktafels (los, omrijdbaar), in de lengte van het terras
    const woodMat = makeToonMat(0xb07a48);
    const woodDark = makeToonMat(0x7a5232);
    const longTable = () => {
      const o = new THREE.Group();
      const top = createOutlinedMesh(new THREE.BoxGeometry(0.85, 0.08, 2.8), woodMat, outlineFor(1.2), false);
      top.position.y = 0.76;
      o.add(top);
      [-0.65, 0.65].forEach((x) => {
        const bench = createOutlinedMesh(new THREE.BoxGeometry(0.28, 0.06, 2.8), woodMat, outlineFor(0.8), false);
        bench.position.set(x, 0.45, 0);
        o.add(bench);
      });
      [-1.1, 1.1].forEach((z) => {
        const leg = addOutline(new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.76, 0.08), woodDark), 0.021);
        leg.position.set(0, 0.38, z);
        o.add(leg);
      });
      return o;
    };
    [-20.6, -17.6].forEach((lx) => [-9.1, -5.1, -1.1, 2.9].forEach((lz) => {
      const t = longTable();
      const w = toWorld(lx, lz);
      t.position.set(w.x, surfaceY + 0.16, w.z);
      t.rotation.y = yaw;
      scene.add(t);
      registerDestructible(t, w.x, surfaceY + 0.16, w.z, 1.3, 'small', 8, 'Picnic table');
    }));
    // Twee lichtslingers onder de pergola, in de lengte
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe08a });
    const bulbGeo = new THREE.SphereGeometry(0.09, 6, 5);
    [px0 + (px1 - px0) * 0.3, px0 + (px1 - px0) * 0.7].forEach((bx) => {
      for (let k = 0; k <= 16; k++) {
        const f = k / 16;
        const bulb = addOutline(new THREE.Mesh(bulbGeo, bulbMat), 0.012);
        bulb.position.set(bx, 0.16 + PY - 0.05 - Math.sin(f * Math.PI * 3) ** 2 * 0.45, THREE.MathUtils.lerp(pz0, pz1, f));
        g.add(bulb);
      }
    });
  }

  // ---- Parkeervakken (twee rijen voor het restaurant) ----
  const bayW = PARK_BAY_W;
  const bayD = PARK_BAY_D;
  const stripeGeo = new THREE.PlaneGeometry(0.16, bayD);
  const stopGeo = new THREE.BoxGeometry(1.55, 0.1, 0.22);
  // Rij A voor de pui (naast het terras), rij B langs de voorkant, met de rijbaan (PARK_AISLE_ONE) ertussen (zie het
  // plein hierboven). Elk vak kijkt achter zich op een ander vak of op de rand van het terras: rij A houdt op waar
  // rij B ophoudt (bij de inrit, lx -3,4..3,4), en rechts van de inrit staan geen vakken (die keken op de aanloop
  // naar de drive-thru); daar blijft het plein vrij voor wie naar het loket rijdt.
  // stop: -1 = stootrand aan de kant van het restaurant (rij A, je rijdt erin richting de pui),
  //       +1 = stootrand aan de wegkant (rij B, je rijdt erin richting de weg)
  const rows = [
    { z: ROW_A, x0: -13.5, n: 4, stop: -1 }, // rij A: x -13,5 .. -3,1, z 0 .. 4,6 (tegen de sokkel)
    { z: ROW_B, x0: -24.4, n: 8, stop: 1 }   // rij B: x -24,4 .. -3,6, z 9,4 .. 14,0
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
  // Pijlen op de rijbaan: van de drive-thru-uitgang naar de inrit (midden op de rijbaan)
  const arrowZ = ROW_A + (PARK_BAY_D + PARK_AISLE_ONE) * 0.5; // 7,0
  [[-22, arrowZ], [-12, arrowZ], [-3, arrowZ]].forEach(([ax, az]) => {
    const arrow = new THREE.Mesh(arrowGeo, storeLineMat);
    arrow.scale.y = 0.05;
    arrow.position.set(ax, 0.06, az);
    arrow.rotation.y = -Math.PI / 2;
    g.add(arrow);
  });

  // ---- Reclamezuilen aan de weg ----
  const pylon = createDinerPylon();
  pylon.position.set(-27.6, 0, roadEdgeLZ - 5.2);
  pylon.rotation.y = Math.PI * 0.5;
  g.add(pylon);
  collide(-27.6, roadEdgeLZ - 5.2, 0.7);

  g.updateMatrixWorld(true);

  // Nachtgloed van de borden
  [toWorld(-27.6, roadEdgeLZ - 5.2), toWorld(-6, 0)].forEach((p, i) => {
    const glow = new THREE.PointLight(0xff6a4a, 0, 30, 1.6);
    glow.position.set(p.x, surfaceY + (i === 0 ? 10 : 4.5), p.z);
    scene.add(glow);
    dinerNightLights.push(glow);
  });
}

// ---- Bouwstenen voor het fastfoodplein ----
export function makeBurgerLogoTexture() {
  // gekozen logo (core/logos.js) met de naam ernaast; zelfde maat als het bord op de zuil
  return logoSignTexture('burger', { lines: ['PINE', 'BURGER'], worldW: 6.1, worldH: 2.95, bg: '#d62839', fg: '#ffffff' });
}

export function makeCoffeeLogoTexture() {
  // gekozen logo (core/logos.js), rond bord: het volledige logo met de naam erin
  return logoSignTexture('coffee', { worldW: 2.6, worldH: 2.6, bg: '#f6f2ea', fit: 0.7 });
}

// Lage plantenbak met groen (los, omrijdbaar); lengte len, staat in lx/lz van een kavel
const planterMat = makeToonMat(0x5a5f66);
// siergras (zoals lampenpoetsersgras): een fontein van gebogen sprieten in twee groenen met lichte pluimen;
// in de winter strokleurig
const grassMatA = registerSeasonalMat(0x7f9e44, 0xcdbb84);
const grassMatB = registerSeasonalMat(0xa6bf5c, 0xdcc994);
const plumeMat = makeToonMat(0xe9dcae);
// Eén spriet als dun driekantig buisje dat van de voet naar buiten buigt (dicht, zodat de omlijning werkt)
function grassBlade(x, z, a, lean, h, r0) {
  const SEG = 3;
  const pos = [];
  const idx = [];
  const ca = Math.cos(a), sa = Math.sin(a);
  for (let i = 0; i <= SEG; i++) {
    const t = i / SEG;
    const out = lean * h * t * t;
    const cx = x + ca * out, cz = z + sa * out;
    const cy = h * t * (1 - 0.35 * lean * t);
    const r = r0 * (1 - t) + 0.004;
    for (let j = 0; j < 3; j++) {
      const b = a + (j / 3) * Math.PI * 2;
      pos.push(cx + Math.cos(b) * r, cy, cz + Math.sin(b) * r);
    }
  }
  for (let i = 0; i < SEG; i++) {
    for (let j = 0; j < 3; j++) {
      const p = i * 3 + j, q = i * 3 + ((j + 1) % 3);
      idx.push(p, p + 3, q, q, p + 3, q + 3);
    }
  }
  idx.push(0, 1, 2, SEG * 3, SEG * 3 + 2, SEG * 3 + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return { geo: g.toNonIndexed(), tip: [x + ca * lean * h, h * (1 - 0.35 * lean), z + sa * lean * h] };
}
// Een pol: 14 sprieten (binnen recht, buiten ver overhangend) en twee kleine pluimen
function grassClump(listA, listB, plumes, x, y, z, h, seed) {
  let sd = seed * 9301 + 49297;
  const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + rnd() * 0.5;
    const lean = i < 4 ? 0.1 + rnd() * 0.12 : 0.35 + rnd() * 0.4;
    const hh = h * (i < 4 ? 1.0 : 0.7 + rnd() * 0.25);
    const { geo, tip } = grassBlade(x + Math.cos(a) * 0.06, z + Math.sin(a) * 0.06, a, lean, hh, 0.045);
    geo.translate(0, y, 0);
    (i % 2 ? listA : listB).push(geo);
    if (i === 5 || i === 10) {
      plumes.push(new THREE.IcosahedronGeometry(0.035, 0).scale(1, 2.4, 1).rotateZ(-Math.cos(a) * lean).rotateX(Math.sin(a) * lean).translate(tip[0], y + tip[1], tip[2]));
    }
  }
}
export function placePlanter(toWorld, yaw, y, lx, lz, len, rotY = 0) {
  const planter = new THREE.Group();
  const bak = createOutlinedMesh(new THREE.BoxGeometry(len, 0.6, 0.8), planterMat, outlineFor(1.3), false);
  bak.position.y = 0.3;
  planter.add(bak);
  // alleen siergras: pollen om de ~0,45 m, licht verspringend over de breedte van de bak
  const blA = [], blB = [], plumes = [];
  const n = Math.max(2, Math.round(len / 0.45));
  for (let k = 0; k < n; k++) {
    const x = -len * 0.5 + 0.25 + k * (len - 0.5) / (n - 1);
    grassClump(blA, blB, plumes, x, 0.58, ((k % 2) - 0.5) * 0.16, 0.7 + (k % 3) * 0.08, k + Math.round(len * 10));
  }
  planter.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(blA), grassMatA, 0.008, false));
  planter.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(blB), grassMatB, 0.008, false));
  planter.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(plumes), plumeMat, 0.008, false));
  const w = toWorld(lx, lz);
  planter.position.set(w.x, y, w.z);
  planter.rotation.y = yaw + rotY;
  scene.add(planter);
  registerDestructible(planter, w.x, y, w.z, Math.min(1.4, len * 0.5), 'small', 8, 'Box planter');
}

// Latten op een gevel als één samengevoegde mesh. dir 'x': latten op een voorgevel (vlak z = at), 'z': op een zijgevel
// (vlak x = at); side = +1/-1 is de kant waar de gevel naar kijkt.
function addBattens(g, mat, { dir, from, to, y0, y1, at, side = 1, step = 0.3 }) {
  const geos = [];
  for (let p = from + step * 0.5; p < to; p += step) {
    const geo = dir === 'x' ? new THREE.BoxGeometry(0.07, y1 - y0, 0.05) : new THREE.BoxGeometry(0.05, y1 - y0, 0.07);
    geo.translate(dir === 'x' ? p : at + side * 0.025, (y0 + y1) * 0.5, dir === 'x' ? at + side * 0.025 : p);
    geos.push(geo);
  }
  // lijn-audit: latten zijn zelf de lijnen op de gevel (geen eigen omlijning)
  g.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(geos), mat));
}
// Een glazen vlak met kozijn dat 's avonds oplicht
function glassPane(g, w, h, x, y, z, rotY = 0) {
  const glass = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(w, h), warmWindowMat));
  glass.position.set(x, y, z);
  glass.rotation.y = rotY;
  g.add(glass);
  houseWindows.push({ mesh: glass, timer: Math.random() * 10 });
  return glass;
}

// PINE BURGER A1: een lage doos van cederhout en glas (begane grond 4,0 m) onder een rood zaagtanddak met vier
// glazen lichtstroken; links de cedergevel met het logo, rechts een glazen pui met de deur, achter het afhaalloket.
export function createBurgerRestaurant__build() {
  const g = new THREE.Group();
  const w = 15.0, h = 4.0, d = 9.0;
  const cedar = makeToonMat(0xb07a48);
  const cedarLine = makeToonMat(0x8a5a32);
  const steel = makeToonMat(0x2f3438);
  const body = createOutlinedMesh(new THREE.BoxGeometry(w, h, d), cedar, 0.055);
  body.position.y = h * 0.5;
  g.add(body);
  const plinth = createOutlinedMesh(new THREE.BoxGeometry(w + 0.1, 0.35, d + 0.1), steel, 0.03, false);
  plinth.position.y = 0.175;
  g.add(plinth);
  const zf = d * 0.5;
  const xr = w * 0.5;
  // latten op de dichte delen: voorgevel links, de zijgevels en de achtergevel
  addBattens(g, cedarLine, { dir: 'x', from: -xr, to: -4.0, y0: 0.35, y1: h, at: zf });
  addBattens(g, cedarLine, { dir: 'x', from: -xr, to: xr, y0: 0.35, y1: h, at: -zf, side: -1 });
  addBattens(g, cedarLine, { dir: 'z', from: -zf, to: zf, y0: 0.35, y1: h, at: -xr, side: -1 });
  addBattens(g, cedarLine, { dir: 'z', from: -zf, to: 0.2, y0: 0.35, y1: h, at: xr });
  // logo op de cedergevel
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.5), new THREE.MeshBasicMaterial({ map: logoSignTexture('burger', { lines: ['PINE', 'BURGER'], worldW: 3.0, worldH: 1.5, fg: '#ffffff' }), transparent: true, ...SIGN_MAT_OPTS }));
  logo.position.set(-5.75, 2.35, zf + 0.09);
  g.add(logo);
  const logoBack = createOutlinedMesh(new THREE.BoxGeometry(3.2, 1.7, 0.1), dinerRedMat, 0.025, false);
  logoBack.position.set(-5.75, 2.35, zf + 0.03);
  g.add(logoBack);
  // rode strook naast de deur
  const strip = createOutlinedMesh(new THREE.BoxGeometry(0.5, h - 0.35, 0.12), dinerRedMat, 0.025, false);
  strip.position.set(-3.75, 0.35 + (h - 0.35) * 0.5, zf + 0.06);
  g.add(strip);
  // deur (2,5 x 1,2) en de glazen pui (etalage 2,4 m) met een bovenlicht
  glassPane(g, 1.2, 2.5, -2.75, 0.35 + 1.25, zf + 0.04);
  [-0.55, 2.35, 5.25].forEach((wx) => glassPane(g, 2.7, 2.4, wx, 0.35 + 1.2 + 0.05, zf + 0.04));
  [-0.55, 2.35, 5.25].forEach((wx) => glassPane(g, 2.7, 0.8, wx, 3.35, zf + 0.04));
  // posters achter het glas: een plaatje van eten, geen tekst
  [[-0.55, 'burger', '#d62839'], [5.25, 'shake', '#fdf6ec']].forEach(([px, kind, bg]) => {
    const poster = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.35), new THREE.MeshBasicMaterial({ map: foodPosterTexture(kind, bg), ...SIGN_MAT_OPTS })));
    poster.position.set(px + 0.6, 1.55, zf + 0.07);
    g.add(poster);
  });
  {
    const poster = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.35), new THREE.MeshBasicMaterial({ map: foodPosterTexture('fries', '#fdf6ec'), ...SIGN_MAT_OPTS })));
    poster.position.set(xr + 0.07, 1.55, 3.3);
    poster.rotation.y = Math.PI / 2;
    g.add(poster);
  }
  const mullion = createOutlinedMesh(new THREE.BoxGeometry(w * 0.5 + 3.4, 0.12, 0.1), steel, 0.015, false);
  mullion.position.set(2.35, 2.9, zf + 0.06);
  g.add(mullion);
  // glazen hoek naar de drive-thru en een terrasdeur aan de kant van het terras
  [1.4, 3.3].forEach((wz) => glassPane(g, 1.8, 2.4, xr + 0.04, 1.6, wz, Math.PI / 2));
  glassPane(g, 1.8, 2.5, -xr - 0.04, 1.6, -1.0, -Math.PI / 2);
  glassPane(g, 1.8, 2.5, -xr - 0.04, 1.6, 1.6, -Math.PI / 2);
  // afhaalloket achterop met rood luifeltje
  glassPane(g, 1.8, 1.2, 4.0, 1.8, -zf - 0.04, Math.PI);
  const pickAwn = createOutlinedMesh(new THREE.BoxGeometry(2.6, 0.15, 1.2), dinerRedMat, 0.025, false);
  pickAwn.position.set(4.0, 2.75, -zf - 0.6);
  g.add(pickAwn);
  // stalen dakrand en het rode zaagtanddak: vier tanden die naar rechts oplopen, met glas in de steile kant
  const coping = createOutlinedMesh(new THREE.BoxGeometry(w + 0.3, 0.3, d + 0.3), steel, 0.03, false);
  coping.position.y = h + 0.15;
  g.add(coping);
  const N = 4, RISE = 1.6, rd = d + 0.3;
  const shape = new THREE.Shape();
  shape.moveTo(-xr - 0.15, 0);
  for (let k = 0; k < N; k++) {
    const b = -xr - 0.15 + (w + 0.3) * (k + 1) / N;
    shape.lineTo(b, RISE);
    shape.lineTo(b, 0);
  }
  shape.closePath();
  const sawGeo = new THREE.ExtrudeGeometry(shape, { depth: rd, bevelEnabled: false });
  sawGeo.translate(0, 0, -rd * 0.5);
  const saw = createOutlinedMesh(sawGeo, dinerRedMat, 0.05);
  saw.position.y = h + 0.3;
  g.add(saw);
  for (let k = 0; k < N; k++) {
    const b = -xr - 0.15 + (w + 0.3) * (k + 1) / N;
    const sky = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(rd - 0.6, RISE - 0.35), warmWindowMat));
    sky.position.set(b + 0.03, h + 0.3 + (RISE - 0.35) * 0.5 + 0.1, 0);
    sky.rotation.y = Math.PI / 2;
    g.add(sky);
    houseWindows.push({ mesh: sky, timer: Math.random() * 10 });
  }
  return g;
}

// PINE COFFEE A1: een drive-thru van zwart gebrand hout met een glazen hoek, onder een plat dak met een dikke
// groene rand dat ver over het loket uitsteekt (vrije hoogte 4,55 m) op twee stalen staanders.
const spotBeamMat = new THREE.MeshBasicMaterial({ color: 0xffe6a8, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false });
const spotPoolMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
export const COFFEE_ROOF_REACH = 4.4; // hoe ver het dak voorbij de loketgevel steekt
// facade: 'burnt' (zwart gebrand hout, Moose Lake) of 'cedar' (warme ceder, Pine River Road)
const COFFEE_FACADES = { burnt: [0x3b3330, 0x24201e], cedar: [0x9a6b45, 0x5e3f28] };
export function createCoffeeKiosk__build({ facade = 'burnt' } = {}) {
  const g = new THREE.Group();
  const w = 7.0, h = 4.0, d = 6.0;
  const greenMat = makeToonMat(0x1f6b45);
  const darkWood = makeToonMat(COFFEE_FACADES[facade][0]);
  const battenMat = makeToonMat(COFFEE_FACADES[facade][1]);
  const darkLine = makeToonMat(0x24201e);
  const steel = makeToonMat(0x2f3438);
  const body = createOutlinedMesh(new THREE.BoxGeometry(w, h, d), darkWood, 0.045);
  body.position.y = h * 0.5;
  g.add(body);
  const xr = w * 0.5, zf = d * 0.5;
  addBattens(g, battenMat, { dir: 'x', from: 0.0, to: xr, y0: 0, y1: h, at: zf });
  addBattens(g, battenMat, { dir: 'x', from: -xr, to: xr, y0: 0, y1: h, at: -zf, side: -1 });
  addBattens(g, battenMat, { dir: 'z', from: -zf, to: zf, y0: 0, y1: h, at: xr });
  addBattens(g, battenMat, { dir: 'z', from: -zf, to: -0.4, y0: 0, y1: h, at: -xr, side: -1 });
  // glazen hoek linksvoor (voorgevel en linker zijgevel) met de deur
  // ramen en deur even hoog (bovenkant 2,5 m, zoals de deur), met een gesloten stuk gevel tussen raam en deur
  glassPane(g, 2.0, 2.2, -2.45, 1.4, zf + 0.04);
  glassPane(g, 1.1, 2.5, -0.35, 1.25, zf + 0.04);
  glassPane(g, 2.8, 2.2, -xr - 0.04, 1.4, 1.4, -Math.PI / 2);
  // drive-thru loket in de rechter zijgevel
  glassPane(g, 1.6, 1.1, xr + 0.04, 1.6, -0.6, Math.PI / 2);
  // rond logo op de donkere gevel
  const logo = new THREE.Mesh(new THREE.CircleGeometry(0.95, 24), new THREE.MeshBasicMaterial({ map: makeCoffeeLogoTexture(), ...SIGN_MAT_OPTS }));
  logo.position.set(1.85, 2.3, zf + 0.12);
  g.add(logo);
  const logoBack = createOutlinedMesh(new THREE.CylinderGeometry(1.05, 1.05, 0.12, 24), greenMat, 0.02, false);
  logoBack.rotation.x = Math.PI / 2;
  logoBack.position.set(1.85, 2.3, zf + 0.05);
  g.add(logoBack);
  // schaduwvoeg, dan het platte dak met de dikke groene rand en een donkere bovenkant
  const joint = new THREE.Mesh(new THREE.BoxGeometry(w - 0.2, 0.6, d - 0.2), darkLine);
  joint.position.y = h + 0.3;
  g.add(joint);
  const x0 = -xr - 0.6, x1 = xr + COFFEE_ROOF_REACH, z0 = -zf - 0.6, z1 = zf + 0.6;
  const fascia = createOutlinedMesh(new THREE.BoxGeometry(x1 - x0, 0.7, z1 - z0), greenMat, 0.045);
  fascia.position.set((x0 + x1) * 0.5, h + 0.55 + 0.35, (z0 + z1) * 0.5);
  g.add(fascia);
  const top = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 - 0.5, 0.06, z1 - z0 - 0.5), registerSeasonalMat(0x2a2624, 0xf2f6fb));
  top.position.set((x0 + x1) * 0.5, h + 1.25 + 0.03, (z0 + z1) * 0.5);
  g.add(top);
  // naam op de voorkant van de dakrand (logo met de naam, crème op groen)
  const name = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.6), new THREE.MeshBasicMaterial({ map: logoSignTexture('coffee', { lines: ['PINE COFFEE'], worldW: 5.6, worldH: 0.6, fg: '#f7ead9' }), transparent: true, ...SIGN_MAT_OPTS }));
  name.position.set(0, h + 0.9, z1 + 0.015);
  g.add(name);
  // twee stalen staanders onder de punt van het dak
  [z0 + 0.3, z1 - 0.3].forEach((pz) => {
    const post = createOutlinedMesh(new THREE.BoxGeometry(0.2, h + 0.55, 0.2), steel, 0.02, false);
    post.position.set(x1 - 0.35, (h + 0.55) * 0.5, pz);
    g.add(post);
  });
  // inbouwspots onder het overstek boven de drive-thru: donkere ring met een lamp; 's avonds aan met de ramen,
  // met een lichtbundel die zo breed begint als de lamp en een lichtvlek op de baan (licht komt uit de bron)
  const spotY = h + 0.54;
  [z0 + 1.2, (z0 + z1) * 0.5, z1 - 1.2].forEach((lz) => {
    const lx = xr + COFFEE_ROOF_REACH * 0.5;
    const ring = createOutlinedMesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 16), steel, 0.012, false);
    ring.position.set(lx, spotY - 0.02, lz);
    g.add(ring);
    const lamp = addFrameOutline(new THREE.Mesh(new THREE.CircleGeometry(0.22, 12), warmWindowMat));
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(lx, spotY - 0.055, lz);
    g.add(lamp);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 1.25, spotY - 0.1, 16, 1, true), spotBeamMat);
    beam.position.set(lx, (spotY - 0.06) * 0.5 + 0.02, lz);
    beam.visible = false;
    g.add(beam);
    nightLampHalos.push(beam);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(1.35, 20).rotateX(-Math.PI / 2), spotPoolMat);
    pool.position.set(lx, 0.06, lz);
    pool.visible = false;
    g.add(pool);
    nightLampHalos.push(pool);
  });
  g.userData.roofPosts = [[x1 - 0.35, z0 + 0.3], [x1 - 0.35, z1 - 0.3]];
  return g;
}

export function createCoffeePylon() {
  const g = new THREE.Group();
  const pole = createOutlinedMesh(new THREE.BoxGeometry(0.4, 5.5, 0.4), makeToonMat(0x3b3330), 0.03); // donker hout, zoals de gevel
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

// PINE COFFEE: losse drive-thru koffiekiosk aan de Prairie Road bij Moose Lake, en een tweede aan de Pine River Road
// (variant 'river': zelfde kiosk en huisstijl, andere indeling: het terras aan de voorkant naar de weg, de
// parkeervakken links op het plein met de neus naar het bos)
export function buildCoffeeStop(lot) {
  const alt = lot.variant === 'river';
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
  // Drie parkeervakken (standaardmaat); de rijbaan erachter is in één richting, dus één rijstrook (PARK_AISLE_ONE)
  // tot de kiosk of het terras. Helemaal rechts komt de inrit binnen (water-lots, drivewayLX 3,6: x 0,2..7,0).
  const KIOSK_X0 = -2 - 2.3 - 1.6; // linkerrand van de botsranden van de kiosk (x -5,9)
  const KIOSK_Z1 = -2.5 + 1.6; // voorkant van de botsranden van de kiosk (z -0,9)
  const BAYS = 3;
  // Prairie Road: de vakken aan de voorkant van het plein (x -8,8..-1,0) met de neus naar de weg; de rijbaan erachter
  // loopt tot de kiosk en de voorrand van het terras (beide z -0,9): vakken z 3,9..8,5.
  const BAY_X0 = -8.8;
  const BAY_Z = KIOSK_Z1 + PARK_AISLE_ONE + PARK_BAY_D * 0.5; // 6,2
  // Het plein stopt een stuk voor de weg; een oprit (asfalt-inrit) verbindt het met de weg
  const padFrontLZ = alt ? 8.0 : BAY_Z + PARK_BAY_D * 0.5 + 0.3; // Prairie Road: 8,8
  const padDepth = padFrontLZ - padMinLZ;
  // Prairie Road: plein x -12..7: links het terras, helemaal rechts de inrit, voor links de parkeervakken.
  // river: de vakken langs de linkerrand (x padX0..padX0 + 4,6) met de neus naar het bos, de rijbaan tot de kiosk.
  const padX0 = alt ? KIOSK_X0 - PARK_AISLE_ONE - PARK_BAY_D : -12, padX1 = 7; // river: -15,3
  const pad = tagMap(new THREE.Mesh(new THREE.BoxGeometry(padX1 - padX0, slabH, padDepth), storeAsphaltMat), 'paved');
  pad.position.set((padX0 + padX1) / 2, -slabH * 0.5, padMinLZ + padDepth * 0.5);
  pad.receiveShadow = true;
  g.add(pad);

  const kiosk = createCoffeeKiosk();
  kiosk.position.set(-2, 0.16, -4);
  g.add(kiosk);
  [-4.3, -2, 0.3].forEach((cx) => [-5.5, -2.5].forEach((cz) => collide(cx, cz, 1.6)));
  kiosk.userData.roofPosts.forEach(([px, pz]) => collide(-2 + px, -4 + pz, 0.3));

  // Houten terras links van de zaak met picknicktafels onder groene parasols en een plantenbak (alles omrijdbaar)
  // Prairie Road: het terras z -7,3..-0,9, de voorrand gelijk met de voorkant van de kiosk (daar houdt de rijbaan op)
  const deck = createOutlinedMesh(alt ? new THREE.BoxGeometry(6.6, 0.12, 5.0) : new THREE.BoxGeometry(5.4, 0.12, KIOSK_Z1 + 7.3), makeToonMat(0x8a5a32), 0.025, false, true);
  if (alt) deck.position.set(padX0 + 3.3, 0.06, 5.1); // linksvoor aan de weg, los van de parkeervakken
  else deck.position.set(-9.0, 0.06, (KIOSK_Z1 - 7.3) * 0.5);
  g.add(deck);
  const woodMat = makeToonMat(0xb07a48);
  const woodDark = makeToonMat(0x7a5232);
  const parasolMat = makeToonMat(0x1f6b45);
  const poleMat = makeToonMat(0xf6f2ea);
  const placeTable = (lx, lz) => {
    const o = new THREE.Group();
    const top = createOutlinedMesh(new THREE.BoxGeometry(1.7, 0.08, 0.8), woodMat, outlineFor(1.1), false);
    top.position.y = 0.76;
    o.add(top);
    [-0.65, 0.65].forEach((z) => {
      const bench = createOutlinedMesh(new THREE.BoxGeometry(1.7, 0.06, 0.28), woodMat, outlineFor(0.7), false);
      bench.position.set(0, 0.45, z);
      o.add(bench);
    });
    [-0.65, 0.65].forEach((x) => {
      const leg = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.76, 1.6), woodDark), 0.021);
      leg.position.set(x, 0.38, 0);
      o.add(leg);
    });
    const stick = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.3, 6), poleMat), 0.014);
    stick.position.y = 1.15;
    o.add(stick);
    const shade = createOutlinedMesh(new THREE.ConeGeometry(1.15, 0.42, 8), parasolMat, 0.025, false);
    shade.position.y = 2.25;
    o.add(shade);
    const w = toWorld(lx, lz);
    o.position.set(w.x, surfaceY + 0.12, w.z);
    o.rotation.y = yaw;
    scene.add(o);
    registerDestructible(o, w.x, surfaceY + 0.12, w.z, 1.0, 'small', 8, 'Picnic table');
  };
  if (alt) {
    const dx = padX0 + 16; // alles schuift mee met de linkerrand van het plein
    [[-14.4, 3.9], [-11.4, 3.9], [-14.4, 6.3], [-11.4, 6.3]].forEach(([lx, lz]) => placeTable(lx + dx, lz));
    [-14.4, -11.2].forEach((lx) => placePlanter(toWorld, yaw, surfaceY, lx + dx, 8.0, 3.0)); // langs de wegkant
    placePlanter(toWorld, yaw, surfaceY, -9.0 + dx, 5.1, 4.6, Math.PI / 2); // langs de rijstrook
    const t = toWorld(-10.0 + dx, 3.0); createTrashBinAt(t.x, surfaceY + 0.12, t.z); // op het terras, uit de bocht naar de rijbaan
  } else {
    [[-10.4, -6.0], [-7.6, -6.0], [-10.4, -2.6], [-7.6, -2.6]].forEach(([lx, lz]) => placeTable(lx, lz));
    // volle breedte van het terras (5,4 m), óp het terras langs de voorrand
    [-10.35, -7.65].forEach((lx) => placePlanter(toWorld, yaw, surfaceY + 0.12, lx, KIOSK_Z1 - 0.4, 2.68));
    const t = toWorld(-11.3, -4.3); createTrashBinAt(t.x, surfaceY + 0.12, t.z); // op het terras, tussen de tafels
  }

  // Drive-thru: groen menubord met plaatjes (koffie, muffin, shake) voor het loket (geen pijlen op de grond)
  const coffeeMenu = createDriveThruMenu(makeToonMat(0x1f6b45), ['coffee', 'muffin', 'shake']);
  coffeeMenu.scale.setScalar(1.3);
  coffeeMenu.position.set(6.3, 0, 2.2);
  coffeeMenu.rotation.y = -Math.PI * 0.5;
  g.add(coffeeMenu);
  collide(6.3, 2.2, 0.6);

  // Drie parkeervakjes (standaardmaat). Prairie Road: links aan de voorkant van het plein (x -8,8..-1,0; de inrit
  // begint pas bij x 0,2); je parkeert met de neus naar de weg (inrijden, voor de kiosk langs draaien en dan vooruit
  // het vak in): de stootranden liggen aan de wegkant
  const stripeGeo = new THREE.PlaneGeometry(0.16, PARK_BAY_D);
  if (alt) {
    // vanaf de inrit een open plein voor de kiosk; links een rijbaan (x -10,7..-5,9, PARK_AISLE_ONE) naar drie vakken
    // langs de linkerrand (x -15,3..-10,7, z -7,8..0) met de neus naar het bos; het terras ligt linksvoor, los van de vakken
    const sideStripe = new THREE.PlaneGeometry(PARK_BAY_D, 0.16);
    const bx0 = padX0, bz0 = -7.8;
    for (let k = 0; k <= BAYS; k++) {
      const stripe = new THREE.Mesh(sideStripe, storeLineMat);
      stripe.rotation.x = -Math.PI * 0.5;
      stripe.position.set(bx0 + PARK_BAY_D * 0.5, 0.02, bz0 + k * PARK_BAY_W);
      g.add(stripe);
      if (k < BAYS) {
        const cz = bz0 + (k + 0.5) * PARK_BAY_W;
        const stop = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 1.55), wheelStopMat);
        stop.position.set(bx0 + 0.45, 0.05, cz);
        g.add(stop);
        const m = new THREE.Object3D();
        m.position.set(bx0 + PARK_BAY_D * 0.5, 0, cz);
        m.rotation.y = -Math.PI / 2; // neus naar de stootrand (-x)
        g.add(m);
        bayMarkers.push(m);
      }
    }
  }
  for (let k = 0; !alt && k <= BAYS; k++) {
    const stripe = new THREE.Mesh(stripeGeo, storeLineMat);
    stripe.rotation.x = -Math.PI * 0.5;
    stripe.position.set(BAY_X0 + k * PARK_BAY_W, 0.02, BAY_Z);
    g.add(stripe);
    if (k < BAYS) {
      const stop = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.1, 0.22), wheelStopMat);
      stop.position.set(BAY_X0 + (k + 0.5) * PARK_BAY_W, 0.05, BAY_Z + PARK_BAY_D * 0.5 - 0.45);
      g.add(stop);
      markBay(stop, BAY_Z);
    }
  }

  // Ronde koffiezuil aan de weg
  const coffeePylon = createCoffeePylon();
  const pylonX = alt ? padX0 + 1.5 : -11; // op het gras links aan de weg
  coffeePylon.position.set(pylonX, 0, roadEdgeLZ - 3.0); // links aan de weg, ver van de inrit
  coffeePylon.rotation.y = Math.PI * 0.5;
  g.add(coffeePylon);
  collide(pylonX, roadEdgeLZ - 3.0, 0.5);



  const lane = toWorld(-2 + 3.5 + COFFEE_ROOF_REACH * 0.5, -4);
  const laneGlow = new THREE.PointLight(0xffd89a, 0, 14, 1.8);
  laneGlow.position.set(lane.x, surfaceY + 1.6, lane.z); // laag boven de baan: verlicht de baan, niet de onderkant van het dak
  scene.add(laneGlow);
  dinerNightLights.push(laneGlow);
}
ruralLots.filter((l) => l.type === 'coffee').forEach(buildCoffeeStop);

// =========================================================
// Kaart: gebouwen krijgen hun soort mee (zie map-tags.js)
export function createBurgerRestaurant(...args) { return declareScale(tagMap(createBurgerRestaurant__build(...args), 'shop'), { kind: 'work', door: 2.5, doorW: 1.2, etalage: 2.4 }); }
export function createCoffeeKiosk(...args) { return declareScale(tagMap(createCoffeeKiosk__build(...args), 'shop'), { kind: 'work', door: 2.5, doorW: 1.1, etalage: 2.2 }); }
