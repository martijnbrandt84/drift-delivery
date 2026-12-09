
// Gedeelde bouwstenen voor dorp en kavels: materialen, lichtsnoeren, parkbomen, parkeervakken, heggen, lantaarns, bankjes en straatmeubilair.
import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, markMutable, christmasGroup, pineSnowCapObjects, addOutline } from '../core/scene-setup.js';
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
export const warmWindowMat = markMutable(new THREE.MeshBasicMaterial({ color: 0x9fc8d9 })); // 's nachts warm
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
// Terrazzo van het uitgaansplein bij de bioscoop (crème met spikkels), herhalend: uv in meters, tegel van 4 m.
// Zelfde grondkleur en spikkeldichtheid als de terrazzovlakken met motief in cinema.js, zodat er geen naad te zien is.
export const TERRAZZO_PPM = 48;
export function terrazzoSpeckles(ctx, W, H, seed) {
  ctx.fillStyle = '#efe2c8';
  ctx.fillRect(0, 0, W, H);
  let sd = seed;
  const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const speck = ['#c9b089', '#b0473f', '#d9a63a', '#8f8678'];
  for (let i = 0; i < W * H / 220; i++) {
    ctx.fillStyle = speck[i % 4];
    ctx.fillRect(rnd() * W, rnd() * H, 2, 2);
  }
}
export const terrazzoMat = (() => {
  if (typeof document === 'undefined') return makeToonMat(0xefe2c8);
  const c = document.createElement('canvas');
  c.width = c.height = 4 * TERRAZZO_PPM;
  terrazzoSpeckles(c.getContext('2d'), c.width, c.height, 4211);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(0.25, 0.25);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return makeToonMat(0xffffff, { map: t, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
})();
export const sharedHouseRoofMat = registerSeasonalMat(0x54463f, 0xf2f7fc);
export const cabinRoofMat = registerSeasonalMat(0x4a3830, 0xf2f7fc);
export const aframeRoofMat = registerSeasonalMat(0xb84830, 0xeef4fa);

export const clockFaceMat = new THREE.MeshBasicMaterial({ color: 0xfff8ee });
export const clockHandMat = new THREE.MeshBasicMaterial({ color: 0x2a1810 });
export const flagMat = makeToonMat(0x3a6ea5);

export const streetPostMat = makeToonMat(0x2f3638);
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
// Rijbanen op parkeerterreinen: een rijbaan waar in één richting wordt gereden (tussen de vakken, auto's wachten op
// elkaar) is één rijstrook breed, zoals de helft van een weg; alleen waar verkeer in twee richtingen loopt (de baan
// waar de inrit op uitkomt, de baan langs de winkels) 7,3 m (Amerikaanse norm, 24 ft). Gemeten van de achterkant van
// een vak tot het volgende vak, de stoep, de haag of de rand van het terrein (tools/tests/parking.test.mjs).
export const PARK_AISLE_ONE = 4.8;
export const PARK_AISLE = 7.3;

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
export function addRoofStringLights(targetWorldObj, width, yPos, zFront, xOff = 0) {
  targetWorldObj.updateMatrixWorld(true);
  const count = Math.max(5, Math.floor(width / 0.95));
  for (let i = 0; i <= count; i++) {
    const lx = xOff - width * 0.48 + (i / count) * (width * 0.96);
    const sag = Math.sin((i / count) * Math.PI) * 0.1;
    const localPt = new THREE.Vector3(lx, yPos - sag, zFront).applyMatrix4(targetWorldObj.matrixWorld);
    const bulb = addOutline(new THREE.Mesh(bulbGeo, xmasBulbMats[i % xmasBulbMats.length]), 0.014);
    bulb.position.copy(localPt);
    christmasGroup.add(bulb);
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
    destructibles[destructibles.length - 1].topY = y + height; // bovenkant (voor de grondmeting: de voet mag onder de grond zitten)
  }
}

// ---------------------------------------------------------
// DE LANTAARN VAN HET EILAND (ronde 5, gekozen A: eenvoudig en sfeervol): een effen zwarte paal op een vierkante voet,
// een ronde glazen kop met warm licht, een plat kegelkapje met een knopje. Eén model voor straten, pleinen, parken en
// parkeerterreinen; alleen de hoogte verschilt (straat 4,3 m, parkeerterrein 4,9 m). twin: twee koppen aan een korte
// dwarsarm (pleinen en het plantsoen). Het licht zit in het glas (de gloed 's nachts ook).
// ---------------------------------------------------------
const lampIronMat = makeToonMat(0x22262a);
const lampGlassGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.54, 12);
export function addLampHead(g, x, y) { lampHead(g, x, y); }
function lampHead(g, x, y) {
  // y = onderkant van de kop
  const collar = createOutlinedMesh(new THREE.CylinderGeometry(0.16, 0.13, 0.08, 10), lampIronMat, 0.012, false);
  collar.position.set(x, y + 0.04, 0);
  g.add(collar);
  const glass = createOutlinedMesh(lampGlassGeo, streetLampGlow, 0.022, false);
  glass.position.set(x, y + 0.35, 0);
  g.add(glass);
  const ring = createOutlinedMesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 12), lampIronMat, 0.012, false);
  ring.position.set(x, y + 0.65, 0);
  g.add(ring);
  const cap = createOutlinedMesh(new THREE.ConeGeometry(0.31, 0.22, 12), lampIronMat, 0.016, false);
  cap.position.set(x, y + 0.79, 0);
  g.add(cap);
  const knob = createOutlinedMesh(new THREE.SphereGeometry(0.05, 6, 5), lampIronMat, 0.008, false);
  knob.position.set(x, y + 0.93, 0);
  g.add(knob);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 10), lampHaloMat);
  halo.position.set(x, y + 0.35, 0);
  halo.visible = false;
  g.add(halo);
  nightLampHalos.push(halo);
}
export const LAMP_HEAD_H = 0.98;
export function buildLampPost(height = 4.3, twin = false) {
  const g = new THREE.Group();
  const base = createOutlinedMesh(new THREE.BoxGeometry(0.34, 0.55, 0.34), lampIronMat, 0.016, false);
  base.position.y = 0.275;
  g.add(base);
  const plate = createOutlinedMesh(new THREE.BoxGeometry(0.4, 0.07, 0.4), lampIronMat, 0.012, false);
  plate.position.y = 0.585;
  g.add(plate);
  const headY = height - LAMP_HEAD_H;
  const top = twin ? headY - 0.1 : headY;
  const pole = createOutlinedMesh(new THREE.CylinderGeometry(0.06, 0.07, top - 0.62, 8), lampIronMat, 0.016, false);
  pole.position.y = 0.62 + (top - 0.62) / 2;
  g.add(pole);
  if (twin) {
    const arm = createOutlinedMesh(new THREE.BoxGeometry(1.26, 0.09, 0.09), lampIronMat, 0.012, false);
    arm.position.y = headY - 0.06;
    g.add(arm);
    [-0.56, 0.56].forEach((hx) => lampHead(g, hx, headY));
  } else {
    lampHead(g, 0, headY);
  }
  // krans in de winter
  const wreath = new THREE.Group();
  wreath.add(createOutlinedMesh(new THREE.TorusGeometry(0.3, 0.09, 6, 10), wreathGreenMat, 0.02, false, false));
  const bow = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.13), bowRedMat), 0.014);
  bow.position.set(0, -0.28, 0.08);
  wreath.add(bow);
  wreath.position.set(0, 2.45, 0.08);
  wreath.visible = false;
  g.add(wreath);
  pineSnowCapObjects.push(wreath);
  return g;
}

// Lamp op een parkeerterrein (4,9 m): dezelfde lantaarn op een hogere paal
export function createSmashableStreetLampAt(x, y, z) {
  const g = buildLampPost(4.9);
  g.position.set(x, y, z);
  scene.add(g);
  registerDestructible(g, x, y, z, 0.65, 'small', 28, 'Street lamp');
}

// Parkbankje (1,65 m, zitting 0,46 m). Op een vlakke vloer (stoep, plein, terras) geef je de hoogte van die vloer
// mee; op het gras (y = null) zoekt het bankje zelf de grond: het staat op het hoogste punt onder de poten en de
// poten die lager staan worden langer, zodat het nergens zweeft of wegzakt (ook op een helling); lift: een
// bestrating die het terrein volgt (een pad of pleintje een paar cm boven het gras). Gemeten door
// tools/audits/benches.mjs, bewaakt door tools/tests/benches.test.mjs.
const BENCH_LEG_X = 0.7;
const BENCH_LEG_D = 0.23;
// hoogteverschil van het gras onder de poten van een bankje (zoveel langer wordt de langste poot)
export function benchSlope(x, z, rotY) {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  const hs = [];
  for (const lx of [-BENCH_LEG_X, BENCH_LEG_X]) for (const lz of [-BENCH_LEG_D, BENCH_LEG_D]) hs.push(getTerrainHeight(x + lx * c + lz * s, z - lx * s + lz * c));
  return Math.max(...hs) - Math.min(...hs);
}
// Kies uit kandidaten [x, z, rotY] de vlakste plek voor een bankje op het gras (een bankje op een steile oever oogt
// gek: lange poten, scheef ervoor). Kandidaten in volgorde van voorkeur; een plek die bijna even vlak is als de
// vlakste (binnen 5 cm) en eerder in de lijst staat wint. Is nergens een plek vlak genoeg (BENCH_MAX_SLOPE), dan
// null: dan komt er geen bankje.
export const BENCH_MAX_SLOPE = 0.3;
export function flattestBenchSpot(cands) {
  const scored = cands.map((p) => [p, benchSlope(p[0], p[1], p[2])]);
  const best = Math.min(...scored.map((s) => s[1]));
  if (best > BENCH_MAX_SLOPE) return null;
  return scored.find((s) => s[1] <= best + 0.05)[0];
}
export function createBenchAt(x, y, z, rotY = 0, lift = 0) {
  const g = new THREE.Group();
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  // grond onder de voor- en achterkant van elke poot (lokaal x langs de zitting, z naar voren)
  const legDrop = [0, 0];
  if (y === null || y === undefined) {
    const under = [BENCH_LEG_X, -BENCH_LEG_X].map((lx) => [-BENCH_LEG_D, BENCH_LEG_D].map((lz) => getTerrainHeight(x + lx * c + lz * s, z - lx * s + lz * c) + lift));
    y = Math.max(...under.flat());
    under.forEach((hs, i) => (legDrop[i] = y - Math.min(...hs)));
  }
  const seat = createOutlinedMesh(new THREE.BoxGeometry(1.65, 0.1, 0.5), benchWoodMat, 0.02, false);
  seat.position.y = 0.46;
  g.add(seat);
  const back = createOutlinedMesh(new THREE.BoxGeometry(1.65, 0.5, 0.08), benchWoodMat, 0.02, false);
  back.position.set(0, 0.74, -0.21);
  g.add(back);
  [BENCH_LEG_X, -BENCH_LEG_X].forEach((lx, i) => {
    const h = 0.46 + legDrop[i];
    const leg = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.08, h, 0.46), streetPostMat), 0.016);
    leg.position.set(lx, 0.46 - h / 2, 0);
    g.add(leg);
  });

  g.position.set(x, y, z);
  g.rotation.y = rotY;
  g.userData.legDrop = legDrop; // voor de bankjes-audit: hoeveel elke poot (lokaal x +0,7 en -0,7) langer is
  scene.add(g);
  registerDestructible(g, x, y, z, 0.9, 'small', 10, 'Bench');
}

export function createTrashBinAt(x, y, z) {
  const g = new THREE.Group();
  // bovenkant ~0,9 m (maatstaf OBJECTS.trashBin, core/scale.js)
  const body = createOutlinedMesh(new THREE.CylinderGeometry(0.29, 0.25, 0.84, 10), binMat, 0.03, false);
  body.position.y = 0.42;
  g.add(body);
  const lid = createOutlinedMesh(new THREE.CylinderGeometry(0.31, 0.31, 0.06, 10), streetPostMat, 0.02, false);
  lid.position.y = 0.87;
  g.add(lid);

  g.position.set(x, y, z);
  scene.add(g);
  registerDestructible(g, x, y, z, 0.4, 'small', 6, 'Trash can');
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
