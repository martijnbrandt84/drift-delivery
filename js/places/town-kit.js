
// Gedeelde bouwstenen voor dorp en kavels: materialen, lichtsnoeren, parkbomen, parkeervakken, heggen, lantaarns, bankjes en straatmeubilair.
import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, christmasGroup, pineSnowCapObjects, addOutline } from '../core/scene-setup.js';
import { TOWN_ELEV } from '../world/roads.js';
import { registerDestructible, destructibles, markLastPlanted } from '../physics/demolition.js';
import { getTerrainHeight } from '../world/terrain.js';
// Tekst op borden: altijd net vóór het bord tekenen (geen flikkeren/wegvallen op afstand)
// Borden: echte sRGB-kleuren en geen filmische tonemapping, zodat rood rood blijft en tekst scherp is
const SIGN_MAT_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };

// =========================================================
// STADJE PINEWOOD — VOLGEBOUWDE BLOKKEN, AANEENGESLOTEN
// WINKELSTRATEN, RIJTJESHUIZEN & BREED STADSPLEIN ZONDER KIEREN
// =========================================================
export const chimneySmokes = [];
export const houseWindows = [];
export const stoneMat = makeToonMat(0x8d8379);
export const warmWindowMat = new THREE.MeshBasicMaterial({ color: 0x9fc8d9 });
export const nightLampHalos = [];
// Wijzers van de klok op het gemeentehuis (volgen de speltijd)
export const townClockHands = [];
// Plek van de grote dorpsspar: op het groen tussen het stadje en het meer
export const XMAS_TREE_POS = { x: 9, z: 66 }; // rond pleintje in Lake Park, naast de as van het plein
export const garlandMat = new THREE.MeshBasicMaterial({ color: 0xffd86b });
export const ribbonMat = makeToonMat(0xffd23f);
export const caneWhiteMat = makeToonMat(0xfaf6f0);
export const caneRedMat = makeToonMat(0xd62839);

// --- Materialen ---
export const trimWhiteMat = makeToonMat(0xfff5e6);
export const sidewalkMat = registerSeasonalMat(0xe6dac8, 0xeef4fa);
export const plazaTileMat = registerSeasonalMat(0xd5c4ae, 0xe6eff7);
export const courtyardPaverMat = registerSeasonalMat(0xcbbba6, 0xe2ecf5);
export const blockLawnMat = registerSeasonalMat(0x87b356, 0xf4f8fc);
export const sharedHouseRoofMat = registerSeasonalMat(0x54463f, 0xf2f7fc);
export const altSlateRoofMat = registerSeasonalMat(0x43515e, 0xeef4fa);
export const cabinRoofMat = registerSeasonalMat(0x4a3830, 0xf2f7fc);
export const aframeRoofMat = registerSeasonalMat(0xb84830, 0xeef4fa);

export const clockFaceMat = new THREE.MeshBasicMaterial({ color: 0xfff8ee });
export const clockHandMat = new THREE.MeshBasicMaterial({ color: 0x2a1810 });
export const flagMat = makeToonMat(0x3a6ea5);

export const streetPostMat = makeToonMat(0x2f3638);
export const treeGrateMat = makeToonMat(0x3b3532);
export const streetLampGlow = new THREE.MeshBasicMaterial({ color: 0xffe896 });
export const lampHaloMat = new THREE.MeshBasicMaterial({
  color: 0xffcf6b,
  transparent: true,
  opacity: 0.18,
  depthWrite: false
});
export const wreathGreenMat = makeToonMat(0x2d6e3e);
export const bowRedMat = makeToonMat(0xd92b2b);
export const hydrantRedMat = makeToonMat(0xd92b2b);
export const benchWoodMat = makeToonMat(0x8a5a35);
export const binMat = makeToonMat(0x3e5c47);

export const fountainStoneMat = stoneMat;
export const fountainWaterMat = new THREE.MeshBasicMaterial({ color: 0x5ec2d9 });
export const parkTreeTrunkMat = makeToonMat(0x6b3f28);
export const parkTreeLeafMat = registerSeasonalMat(0x3f7a4a, 0xdbe8f4);

export const storeAsphaltMat = makeToonMat(0x4a474c);
export const storeLineMat = new THREE.MeshBasicMaterial({ color: 0xfff8eb });
export const wheelStopMat = makeToonMat(0xcfc8be);
// Standaardmaat van een parkeervak op het hele eiland (breed x diep, in meters)
export const PARK_BAY_W = 2.6;
export const PARK_BAY_D = 4.6;

export const xmasBulbMats = [
  new THREE.MeshBasicMaterial({ color: 0xff3b3b }),
  new THREE.MeshBasicMaterial({ color: 0x3be860 }),
  new THREE.MeshBasicMaterial({ color: 0xffd93b }),
  new THREE.MeshBasicMaterial({ color: 0x45b6ff })
];
export const bulbGeo = new THREE.SphereGeometry(0.14, 6, 6);

// =========================================================
// EXACTE STRAATGRENZEN UIT ROADS.JS (GEEN MILLIMETER GRAS!)
// West Ave: [-32.1 .. -23.9] | Center Ave: [-4.1 .. +4.1] | East Ave: [+23.9 .. +32.1]
// Hoofdstraat noordrand: z = 84.8 (lichte boog tot 85.45 in het midden van een blok)
// Oak St: [107.9 .. 116.1]
// =========================================================
export function addRoofStringLights(targetWorldObj, width, yPos, zFront) {
  targetWorldObj.updateMatrixWorld(true);
  const count = Math.max(5, Math.floor(width / 0.95));
  for (let i = 0; i <= count; i++) {
    const lx = -width * 0.48 + (i / count) * (width * 0.96);
    const sag = Math.sin((i / count) * Math.PI) * 0.1;
    const localPt = new THREE.Vector3(lx, yPos - sag, zFront).applyMatrix4(targetWorldObj.matrixWorld);
    const bulb = addOutline(new THREE.Mesh(bulbGeo, xmasBulbMats[i % xmasBulbMats.length]), 0.014);
    bulb.position.copy(localPt);
    christmasGroup.add(bulb);
  }
}

export function createSidewalkStrip(centerX, centerZ, widthX, depthZ) {
  const slab = createOutlinedMesh(new THREE.BoxGeometry(widthX, 0.56, depthZ), sidewalkMat, 0.04, false, true);
  slab.position.set(centerX, TOWN_ELEV - 0.14, centerZ);
  scene.add(slab);
}

export function createSeamlessBlockBase(minX, maxX, minZ, maxZ, sw = 1.9, innerMat = courtyardPaverMat) {
  const fullW = maxX - minX;
  const innerD = (maxZ - minZ) - sw * 2;
  const centerX = (minX + maxX) * 0.5;
  const centerZ = (minZ + maxZ) * 0.5;

  createSidewalkStrip(centerX, minZ + sw * 0.5, fullW, sw);
  createSidewalkStrip(centerX, maxZ - sw * 0.5, fullW, sw);

  if (innerD > 0.05) {
    createSidewalkStrip(minX + sw * 0.5, centerZ, sw, innerD);
    createSidewalkStrip(maxX - sw * 0.5, centerZ, sw, innerD);
  }

  const innerW = fullW - sw * 2;
  if (innerW > 0.1 && innerD > 0.1 && innerMat) {
    const innerPad = createOutlinedMesh(new THREE.BoxGeometry(innerW + 0.06, 0.52, innerD + 0.06), innerMat, 0.032, false, true);
    innerPad.position.set(centerX, TOWN_ELEV - 0.14, centerZ);
    scene.add(innerPad);
  }
}

export const blossomMat = registerSeasonalMat(0xe8a6c0, 0xf2f6fb);
export const roundLeafMat = registerSeasonalMat(0x5f8f3e, 0xe8eff4);
// Losse dubbele garage naast de villa (zelfde muren en dak), linkerdeur open, rechterdeur dicht
export function createVillaGarage() {
  const g = new THREE.Group();
  const w = 8.0, d = 6.6, h = 3.4;
  const plinth = createOutlinedMesh(new THREE.BoxGeometry(w + 0.4, 0.3, d + 0.4), stoneMat, 0.03, false, true);
  plinth.position.y = 0.05;
  g.add(plinth);
  // Achterwand, zijwanden en middenmuur (de vakken zijn open aan de voorkant)
  const back = createOutlinedMesh(new THREE.BoxGeometry(w, h, 0.3), villaWallMat, 0.045);
  back.position.set(0, h / 2 + 0.2, -d / 2 + 0.15);
  g.add(back);
  [-w / 2 + 0.15, 0, w / 2 - 0.15].forEach((x) => {
    const wall = createOutlinedMesh(new THREE.BoxGeometry(0.3, h, d), villaWallMat, 0.045);
    wall.position.set(x, h / 2 + 0.2, 0);
    g.add(wall);
  });
  const lintel = createOutlinedMesh(new THREE.BoxGeometry(w, 0.7, 0.3), villaWallMat, 0.04);
  lintel.position.set(0, h - 0.15, d / 2 - 0.15);
  g.add(lintel);
  const cornice = createOutlinedMesh(new THREE.BoxGeometry(w + 0.3, 0.25, d + 0.3), villaTrimMat, 0.03, false);
  cornice.position.y = h + 0.3;
  g.add(cornice);
  const roof = hipRoof(w, d, 1.9, villaRoofMat);
  roof.position.y = h + 0.42;
  g.add(roof);
  // Rechterdeur dicht (gepaneeld), linker vak open met donker interieur
  const door = createOutlinedMesh(new THREE.BoxGeometry(3.4, 2.75, 0.12), trimWhiteMat, 0.02, false);
  door.position.set(w / 4, 1.58, d / 2 - 0.05);
  g.add(door);
  for (let k = 0; k < 4; k++) {
    const groove = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.05, 0.03), villaTrimMat);
    groove.position.set(w / 4, 0.55 + k * 0.62, d / 2 + 0.02);
    g.add(groove);
  }
  const inside = new THREE.Mesh(new THREE.BoxGeometry(3.5, 2.8, 0.05), makeToonMat(0x3a3530));
  inside.position.set(-w / 4, 1.6, -d / 2 + 0.32);
  g.add(inside);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.6, 0.04, d - 0.4), makeToonMat(0x9a958c));
  floor.position.set(0, 0.22, 0);
  g.add(floor);
  // Lantaarns naast de deuren
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe08a });
  [-w / 2 + 0.05, w / 2 - 0.05].forEach((x) => {
    const lamp = createOutlinedMesh(new THREE.BoxGeometry(0.22, 0.34, 0.22), lampMat, 0.015, false);
    lamp.position.set(x, 2.3, d / 2 + 0.15);
    g.add(lamp);
  });
  return g;
}

export function createGardenTree(kind) {
  if (kind === 'blossom' || kind === 'round') {
    const g = new THREE.Group();
    const trunk = createOutlinedMesh(new THREE.CylinderGeometry(0.17, 0.24, 1.6, 7), parkTreeTrunkMat, 0.03);
    trunk.position.y = 0.8;
    g.add(trunk);
    const mat = kind === 'blossom' ? blossomMat : roundLeafMat;
    const c1 = createOutlinedMesh(new THREE.IcosahedronGeometry(1.35, 1), mat, 0.045);
    c1.scale.set(1.15, 0.85, 1.15);
    c1.position.y = 2.4;
    g.add(c1);
    const c2 = createOutlinedMesh(new THREE.IcosahedronGeometry(0.85, 1), mat, 0.035);
    c2.position.set(0.9, 2.1, 0.3);
    g.add(c2);
    return g;
  }
  const t = createParkTree();
  t.scale.set(1.0, 1.55, 1.0);
  return t;
}

export function createParkTree() {
  const g = new THREE.Group();
  const trunk = createOutlinedMesh(new THREE.CylinderGeometry(0.19, 0.27, 1.75, 7), parkTreeTrunkMat, 0.03);
  trunk.position.y = 0.88;
  g.add(trunk);
  const crown = createOutlinedMesh(new THREE.IcosahedronGeometry(1.25, 1), parkTreeLeafMat, 0.045);
  crown.position.y = 2.35;
  g.add(crown);
  return g;
}

export function createPlazaGrateTree() {
  const g = new THREE.Group();
  const grate = createOutlinedMesh(new THREE.CylinderGeometry(0.88, 0.9, 0.05, 12), treeGrateMat, 0.02, false, true);
  grate.position.y = 0.025;
  g.add(grate);

  const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.76, 12), stoneMat);
  innerRing.rotation.x = -Math.PI * 0.5;
  innerRing.position.y = 0.055;
  g.add(innerRing);

  const tree = createParkTree();
  g.add(tree);
  return g;
}

export function createParkingIslandTree(size = 1.9) {
  const g = new THREE.Group();
  const curb = createOutlinedMesh(new THREE.BoxGeometry(size, 0.24, size), stoneMat, 0.03, false, true);
  curb.position.y = 0.12;
  g.add(curb);
  const tree = createParkTree();
  tree.position.y = 0.22;
  g.add(tree);
  return g;
}

// =========================================================
// STRAATMEUBILAIR (HOEKLANTAARNS, BRANDKRANEN, BANKJES, BAKKEN)
// =========================================================
// =========================================================
// HEGGEN: een heg bestaat uit korte stukken (~2,2 m) die je plat kunt rijden; na een tijdje staan ze weer.
//   toWorld(lx, lz) -> {x, z}; (x0, z0)-(x1, z1) is de hartlijn van de heg in lokale coördinaten
//   baseY: hoogte van de onderkant (getal, of functie (x, z) -> hoogte)
// =========================================================
// Parkeervakken op het hele eiland: bij elke stootrand een (onzichtbare) markering in het midden van het vak,
// met de neus richting de stootrand. main.js zet daar een deel van met geparkeerde auto's.
export const bayMarkers = [];
export function markBay(stop, bayCenterZ) {
  const m = new THREE.Object3D();
  m.position.set(stop.position.x, stop.position.y - 0.05, bayCenterZ);
  m.rotation.y = stop.position.z > bayCenterZ ? 0 : Math.PI; // voertuigen kijken langs +z
  stop.parent.add(m);
  bayMarkers.push(m);
}

// Paden die vrij moeten blijven van wilde bomen en struiken (punten met straal), bv. de halvemaanoprit van de villa
export const clearPaths = [];

export function createHedgeRun({ toWorld, yaw, x0, z0, x1, z1, height, thick, mat, baseY, segLen = 2.2 }) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(len / segLen));
  const sl = len / n;
  const ang = Math.atan2(z1 - z0, x1 - x0);
  const geo = new THREE.BoxGeometry(sl + 0.04, height, thick);
  geo.translate(0, height / 2, 0); // oorsprong onderaan: platrijden drukt hem naar de grond
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n;
    const p = toWorld(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t);
    const y = typeof baseY === 'function' ? baseY(p.x, p.z) : baseY;
    const seg = createOutlinedMesh(geo, mat, 0.03, false);
    seg.position.set(p.x, y, p.z);
    seg.rotation.y = yaw - ang;
    scene.add(seg);
    registerDestructible(seg, p.x, y, p.z, Math.max(0.7, Math.min(sl, 2.0) * 0.55 + thick * 0.3), 'shrub', 2, 'Hedge');
    markLastPlanted();
    // platgereden blijft er ~35 cm boven de grond over (ook als de heg diep onder de grond doorloopt)
    const ground = getTerrainHeight(p.x, p.z);
    destructibles[destructibles.length - 1].squashY = THREE.MathUtils.clamp((ground + 0.35 - y) / height, 0.08, 1);
  }
}

export function createSmashableStreetLampAt(x, y, z) {
  const g = new THREE.Group();
  const pole = createOutlinedMesh(new THREE.CylinderGeometry(0.1, 0.15, 3.6, 7), streetPostMat, 0.028);
  pole.position.y = 1.8;
  g.add(pole);

  const globe = createOutlinedMesh(new THREE.SphereGeometry(0.32, 8, 8), streetLampGlow, 0.03, false, false);
  globe.position.y = 3.75;
  g.add(globe);

  // Cirkelvormige lichtbol rond de lantaarnkop in Nachtmodus
  const haloSphere = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 10), lampHaloMat);
  haloSphere.position.y = 3.75;
  haloSphere.visible = false;
  g.add(haloSphere);
  nightLampHalos.push(haloSphere);

  const wreath = new THREE.Group();
  wreath.add(createOutlinedMesh(new THREE.TorusGeometry(0.32, 0.1, 6, 10), wreathGreenMat, 0.02, false, false));
  const bow = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.14), bowRedMat), 0.014);
  bow.position.set(0, -0.3, 0.08);
  wreath.add(bow);
  wreath.position.set(0, 2.75, 0);
  wreath.visible = false;
  g.add(wreath);
  pineSnowCapObjects.push(wreath);

  g.position.set(x, y, z);
  scene.add(g);
  registerDestructible(g, x, y, z, 0.65, 'small', 28, 'Street lamp');
}

export function placeCornerLamps(minX, maxX, minZ, maxZ, inset = 0.95) {
  const py = TOWN_ELEV + 0.14;
  const southZ = minZ < 85.2 ? minZ + 1.15 : minZ + inset;
  createSmashableStreetLampAt(minX + inset, py, southZ);
  createSmashableStreetLampAt(maxX - inset, py, southZ);
  createSmashableStreetLampAt(minX + inset, py, maxZ - inset);
  createSmashableStreetLampAt(maxX - inset, py, maxZ - inset);
}

export function createSmashableHydrant(x, z) {
  const g = new THREE.Group();
  const body = createOutlinedMesh(new THREE.CylinderGeometry(0.21, 0.25, 0.76, 8), hydrantRedMat, 0.028, false);
  body.position.y = 0.38;
  g.add(body);
  const nozzles = createOutlinedMesh(new THREE.CylinderGeometry(0.08, 0.08, 0.56, 6), trimWhiteMat, 0.02, false);
  nozzles.rotation.z = Math.PI * 0.5;
  nozzles.position.y = 0.52;
  g.add(nozzles);
  const top = createOutlinedMesh(new THREE.SphereGeometry(0.21, 8, 6), hydrantRedMat, 0.025, false);
  top.position.y = 0.78;
  g.add(top);

  const py = TOWN_ELEV + 0.14;
  g.position.set(x, py, z);
  scene.add(g);
  registerDestructible(g, x, py, z, 0.55, 'small', 32, 'Fire hydrant');
}

export function createBenchAt(x, y, z, rotY = 0) {
  const g = new THREE.Group();
  const seat = createOutlinedMesh(new THREE.BoxGeometry(1.65, 0.1, 0.5), benchWoodMat, 0.02, false);
  seat.position.y = 0.46;
  g.add(seat);
  const back = createOutlinedMesh(new THREE.BoxGeometry(1.65, 0.5, 0.08), benchWoodMat, 0.02, false);
  back.position.set(0, 0.74, -0.21);
  g.add(back);
  [-0.7, 0.7].forEach((lx) => {
    const leg = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.46), streetPostMat), 0.016);
    leg.position.set(lx, 0.23, 0);
    g.add(leg);
  });

  g.position.set(x, y, z);
  g.rotation.y = rotY;
  scene.add(g);
  registerDestructible(g, x, y, z, 0.9, 'small', 10, 'Bench');
}

export function createBench(x, z, rotY = 0) {
  createBenchAt(x, TOWN_ELEV + 0.14, z, rotY);
}

export function createTrashBinAt(x, y, z) {
  const g = new THREE.Group();
  const body = createOutlinedMesh(new THREE.CylinderGeometry(0.27, 0.23, 0.62, 10), binMat, 0.03, false);
  body.position.y = 0.31;
  g.add(body);
  const lid = createOutlinedMesh(new THREE.CylinderGeometry(0.29, 0.29, 0.06, 10), streetPostMat, 0.02, false);
  lid.position.y = 0.64;
  g.add(lid);

  g.position.set(x, y, z);
  scene.add(g);
  registerDestructible(g, x, y, z, 0.4, 'small', 6, 'Trash can');
}

export function createTrashBin(x, z) {
  createTrashBinAt(x, TOWN_ELEV + 0.14, z);
}

export function createFountain() {
  const g = new THREE.Group();
  const outerRim = createOutlinedMesh(new THREE.CylinderGeometry(2.35, 2.55, 0.54, 18), fountainStoneMat, 0.04, false);
  outerRim.position.y = 0.27;
  g.add(outerRim);

  const water = new THREE.Mesh(new THREE.CylinderGeometry(2.12, 2.12, 0.1, 18), fountainWaterMat);
  water.position.y = 0.55;
  g.add(water);

  const column = createOutlinedMesh(new THREE.CylinderGeometry(0.34, 0.44, 1.45, 10), fountainStoneMat, 0.03, false);
  column.position.y = 1.25;
  g.add(column);

  const topBasin = createOutlinedMesh(new THREE.CylinderGeometry(0.95, 1.05, 0.32, 14), fountainStoneMat, 0.035, false);
  topBasin.position.y = 2.0;
  g.add(topBasin);

  const topWater = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.07, 14), fountainWaterMat);
  topWater.position.y = 2.17;
  g.add(topWater);
  return g;
}

// =========================================================

// Gedeeld met de villa (en het grote huis hierboven): materialen en schilddak
export const villaWallMat = makeToonMat(0xf6f0e4);
export const villaRoofMat = registerSeasonalMat(0x3e4a5c, 0xf2f6fb);
export const villaTrimMat = makeToonMat(0xd9cdb8);

export function hipRoof(w, d, h, mat) {
  // Schilddak: piramide-vorm gestrekt over de lengte
  const geo = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1);
  geo.rotateY(Math.PI / 4);
  geo.translate(0, 0.5, 0);
  // eerst op maat, dan omlijnen (anders rekt de lijn mee tot een kwart meter dik)
  geo.scale(w + 0.9, h, d + 0.9);
  return createOutlinedMesh(geo, mat, 0.05);
}
