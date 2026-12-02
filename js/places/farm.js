import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, createMergedToonProp, outlineMat, addOutline, addFrameOutline } from '../core/scene-setup.js';
import { ruralLots } from '../world/water-lots.js';
import { hardColliders, registerDestructible } from '../physics/demolition.js';
import { getTerrainHeight, getTerrainCoverHeight } from '../world/terrain.js';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { spawnParticle } from '../core/effects.js';
import { tagMap } from '../core/map-tags.js';
import { animalLeg, makeBodyGeo, kitVertexMat, addEyes, addSnout, addEar, addLeafEar, hitLocal, taperTube, foldLegs, lieDrop, GAITS, syncStifles, bakeBodyTexture, outlineK } from '../wildlife/animal-kit.js';
// kop van de koe (vorm) en drie kleurvarianten als textuur: zonder vlek, met een zwarte vlek over het linker- of
// rechteroog. De textuur geeft scherpe randen aan de vlek en de roze snuit.
// cartoonachtige koeienkop: kort en rond met een breed voorhoofd; de grote roze snoet zit er los voor
const cowHeadGeo = makeBodyGeo({
  len: 0.3, h: 0.19, w: 0.21, square: 0.82, segW: 40, segH: 28, keepUV: true,
  wBumps: [[-0.05, 0.62, 0.32], [0.02, -0.5, 0.35]], hBumps: [[-0.04, 0.7, 0.32], [0.025, -0.45, 0.35]], lifts: [[-0.03, 0.8, 0.4]],
  colorAt: (x, y, z, c) => c.set(0xffffff)
});
// brede, afgeplatte roze snoet (afgeronde rechthoek), geen bal
const cowSnoetGeo = makeBodyGeo({ len: 0.11, h: 0.13, w: 0.2, square: 0.7, segW: 32, segH: 20, colorAt: (x, y, z, c) => c.set(0xffffff) });
const cowHeadMats = [-1, 0, 1].map((side) => {
  const white = new THREE.Color(0xf4f1ea);
  const pink = new THREE.Color(0xf0bcb6);
  const black = new THREE.Color(0x2b2b2b);
  return makeToonMat(0xffffff, { map: bakeBodyTexture((x, y, z, c) => {
    c.copy(white);
    if (side && x * side > 0.3 && y > -0.1 && z > -0.55 && z < 0.35) c.copy(black);
  }) });
});
import { ANIMAL_MASS, KNOCK_STYLE, startKnock, updateKnock, shoveKnocked } from '../wildlife/animal-knock.js';
import { deciduousFoliageObjects } from '../core/scene-setup.js';
import { plantForestPatch, lotBoxDist, lotLocal, edgeWobble } from '../world/island-scenery.js';
import { markDynamic } from '../core/static.js';
import { threat, threatDist } from '../player/state.js';
import { createFarmhouseA, createFarmhouseC, placeHome } from './homes.js';

// =========================================================
// GROTE AFGELEGEN BOERDERIJ: SCHUUR, DUBBELE SILO, BOERENHUIS,
// WINDMOLEN, HEKWERK, HOOIBALEN & UITGESTREKTE MAISVELDEN
// =========================================================
const barnRedMat = makeToonMat(0xa23327);
const barnTrimMat = makeToonMat(0xf5ead3);
const barnRoofMat = registerSeasonalMat(0x362d2a, 0xeef4fa);
const barnDoorMat = makeToonMat(0x4a2e1f);
const stoneFoundMat = makeToonMat(0x8d8379);
const farmWinMat = new THREE.MeshBasicMaterial({ color: 0xffe29a });

const siloBodyMat = makeToonMat(0xd3d6da);
const siloCapMat = makeToonMat(0x8d939c);
const siloBandMat = makeToonMat(0x5b6268);
const steelMat = makeToonMat(0x6c757d);

const hayMat = makeToonMat(0xd9ac4e);
const hayStrapMat = makeToonMat(0x7a5c3a);
const fenceWoodMat = makeToonMat(0x8c623d);
const yardGravelMat = registerSeasonalMat(0xb8a386, 0xe8eff6);
const dirtFieldMat = registerSeasonalMat(0x6e4f33, 0xe4ecf4);
const furrowMat = registerSeasonalMat(0x593e26, 0xd8e3ee);
const stubbleFieldMat = registerSeasonalMat(0x9c7a3e, 0xe4ecf4);
const cornStalkMat = makeToonMat(0x5f8c42);
const cornCobMat = makeToonMat(0xe8c23c);

// Lokale offset (rechts=lx, richting weg/oprit=lz) roteren naar wereldcoördinaten.
// Belangrijk: de oprit vanuit water-lots.js loopt exact langs lx = 0 van lz = 0 naar lz = +34 (de weg)!
function localToWorld(lx, lz, yaw) {
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  return { x: lx * c + lz * s, z: -lx * s + lz * c };
}

function createGrandBarn__build(pal = PAL_CLASSIC) {
  const g = new THREE.Group();
  const w = 12.2;
  const h = 6.2;
  const d = 10.4;

  const plinth = createOutlinedMesh(new THREE.BoxGeometry(w + 0.4, 0.5, d + 0.4), stoneFoundMat, 0.045, false);
  plinth.position.y = 0.08;
  g.add(plinth);

  const body = createOutlinedMesh(new THREE.BoxGeometry(w, h, d), pal.wall, 0.065);
  body.position.y = h * 0.5 + 0.25;
  g.add(body);

  // Zij-aanbouw (werktuigenloods / lean-to) aan de linkerkant van de schuur
  const leanW = 3.6;
  const leanH = 3.5;
  const leanBody = createOutlinedMesh(new THREE.BoxGeometry(leanW, leanH, d - 1.2), pal.wall, 0.05);
  leanBody.position.set(-(w * 0.5 + leanW * 0.5 - 0.1), leanH * 0.5 + 0.25, 0);
  g.add(leanBody);

  const leanRoof = createOutlinedMesh(new THREE.BoxGeometry(leanW + 0.6, 0.26, d - 0.6), pal.roof, 0.045, false);
  leanRoof.position.set(-(w * 0.5 + leanW * 0.5), leanH + 0.55, 0);
  leanRoof.rotation.z = 0.26;
  g.add(leanRoof);

  // Steil gambrel-dak met dakkapel/ventilatietorentje (cupola)
  const rShape = new THREE.Shape();
  rShape.moveTo(-(w * 0.5 + 0.5), 0);
  rShape.lineTo(-w * 0.31, 2.1);
  rShape.lineTo(0, 3.65);
  rShape.lineTo(w * 0.31, 2.1);
  rShape.lineTo(w * 0.5 + 0.5, 0);
  rShape.closePath();
  const rGeo = new THREE.ExtrudeGeometry(rShape, { depth: d + 0.9, bevelEnabled: false });
  rGeo.translate(0, 0, -(d + 0.9) * 0.5);
  const roof = createOutlinedMesh(rGeo, pal.roof, 0.07);
  roof.position.y = h + 0.25;
  g.add(roof);

  // Cupola op de nok van de schuur
  const cupola = createOutlinedMesh(new THREE.BoxGeometry(1.9, 1.5, 1.9), pal.wall, 0.04, false);
  cupola.position.set(0, h + 4.2, 0);
  g.add(cupola);
  const cupolaCap = createOutlinedMesh(new THREE.ConeGeometry(1.55, 1.2, 4), pal.roof, 0.04, false);
  cupolaCap.position.set(0, h + 5.5, 0);
  cupolaCap.rotation.y = Math.PI * 0.25;
  g.add(cupolaCap);

  // Hooizolder-luik met hijsbalk bovenin
  const loftDoor = createOutlinedMesh(new THREE.BoxGeometry(1.7, 1.8, 0.16), pal.door, 0.03, false);
  loftDoor.position.set(0, h + 1.35, d * 0.5 + 0.08);
  g.add(loftDoor);
  const loftTrim = createOutlinedMesh(new THREE.BoxGeometry(2.0, 2.05, 0.1), pal.trim, 0.02, false);
  loftTrim.position.set(0, h + 1.35, d * 0.5 + 0.03);
  g.add(loftTrim);
  const hoistBeam = createOutlinedMesh(new THREE.BoxGeometry(0.22, 0.22, 1.3), pal.trim, 0.02, false);
  hoistBeam.position.set(0, h + 2.6, d * 0.5 + 0.55);
  g.add(hoistBeam);

  // Grote dubbele schuurdeuren met witte kruisbalken (X-bracing)
  [-1.65, 1.65].forEach((dx) => {
    const door = createOutlinedMesh(new THREE.BoxGeometry(3.0, 3.8, 0.16), pal.door, 0.03, false);
    door.position.set(dx, 2.15, d * 0.5 + 0.08);
    g.add(door);

    [0.52, -0.52].forEach((ang) => {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.16, 0.06), pal.trim);
      brace.position.set(dx, 2.15, d * 0.5 + 0.18);
      brace.rotation.z = ang;
      g.add(brace);
    });

    const frameTop = addOutline(new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.18, 0.18), pal.trim), 0.021);
    frameTop.position.set(dx, 4.02, d * 0.5 + 0.12);
    g.add(frameTop);
  });

  // Witte hoekpilasters en zijramen
  [-w * 0.5, w * 0.5].forEach((cx) => {
    [-d * 0.5, d * 0.5].forEach((cz) => {
      const trim = createOutlinedMesh(new THREE.BoxGeometry(0.26, h, 0.26), pal.trim, 0.02, false);
      trim.position.set(cx, h * 0.5 + 0.25, cz);
      g.add(trim);
    });
  });

  [-2.8, 0, 2.8].forEach((wz) => {
    const winFrame = createOutlinedMesh(new THREE.BoxGeometry(0.14, 1.2, 1.1), pal.trim, 0.02, false);
    winFrame.position.set(w * 0.5 + 0.04, 3.4, wz);
    g.add(winFrame);
    const glass = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.0), farmWinMat));
    glass.rotation.y = Math.PI * 0.5;
    glass.position.set(w * 0.5 + 0.12, 3.4, wz);
    g.add(glass);
  });

  return g;
}

function createGrainSilo__build(radius = 2.0, height = 8.8, pal = PAL_CLASSIC) {
  const g = new THREE.Group();

  const body = createOutlinedMesh(new THREE.CylinderGeometry(radius, radius, height, 14), pal.siloBody, 0.045, true);
  body.position.y = height * 0.5 + 0.1;
  g.add(body);

  const cap = createOutlinedMesh(new THREE.SphereGeometry(radius + 0.06, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), pal.siloCap, 0.04, false);
  cap.position.y = height + 0.1;
  g.add(cap);

  [0.25, 0.5, 0.75, 0.98].forEach((t) => {
    const band = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.04, 0.06, 6, 16), pal.siloBand);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.1 + height * t;
    g.add(band);
  });

  // Buitenste inspectiekooi / stortkoker langs de silo
  const chute = createOutlinedMesh(new THREE.BoxGeometry(0.55, height * 0.92, 0.55), pal.siloCap, 0.025, false);
  chute.position.set(0, height * 0.48, radius + 0.22);
  g.add(chute);

  return g;
}

function createWindmill__build() {
  const g = new THREE.Group();
  const h = 10.2;

  // 4 schuine stalen poten van de windmolenmast
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
    const leg = createOutlinedMesh(new THREE.CylinderGeometry(0.08, 0.14, h + 0.3, 6), steelMat, 0.025, false);
    leg.position.set(sx * 0.65, h * 0.5, sz * 0.65);
    leg.rotation.z = sx * 0.11;
    leg.rotation.x = -sz * 0.11;
    g.add(leg);
  });

  [2.8, 5.6, 8.2].forEach((py, idx) => {
    const w = 2.1 - idx * 0.48;
    const brace = createOutlinedMesh(new THREE.BoxGeometry(w, 0.12, w), steelMat, 0.02, false);
    brace.position.y = py;
    g.add(brace);
  });

  // Schoepenrad en windvaan bovenop
  const hub = createOutlinedMesh(new THREE.CylinderGeometry(0.32, 0.32, 0.8, 8), barnRedMat, 0.025, false);
  hub.rotation.x = Math.PI * 0.5;
  hub.position.set(0, h + 0.3, 0.25);
  g.add(hub);

  const rim = createOutlinedMesh(new THREE.TorusGeometry(1.85, 0.08, 6, 16), steelMat, 0.025, false);
  rim.position.set(0, h + 0.3, 0.62);
  g.add(rim);

  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2;
    const blade = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.65, 0.05), siloBodyMat), 0.017);
    blade.position.set(Math.cos(ang) * 0.95, h + 0.3 + Math.sin(ang) * 0.95, 0.62);
    blade.rotation.z = ang + Math.PI * 0.5;
    blade.rotation.y = 0.32;
    g.add(blade);
  }

  const vane = createOutlinedMesh(new THREE.BoxGeometry(0.1, 0.95, 1.5), barnRedMat, 0.025, false);
  vane.position.set(0, h + 0.55, -0.95);
  g.add(vane);

  return g;
}

function createWoodenFenceSection(length = 4.2) {
  const g = new THREE.Group();
  [-length * 0.5, length * 0.5].forEach((px) => {
    const post = createOutlinedMesh(new THREE.BoxGeometry(0.22, 1.15, 0.22), fenceWoodMat, 0.025, false);
    post.position.set(px, 0.57, 0);
    g.add(post);
  });
  [0.42, 0.86].forEach((ry) => {
    const rail = createOutlinedMesh(new THREE.BoxGeometry(length, 0.12, 0.09), fenceWoodMat, 0.02, false);
    rail.position.y = ry;
    g.add(rail);
  });
  return g;
}

const hayBaleGeo = new THREE.CylinderGeometry(0.66, 0.66, 1.25, 10);
hayBaleGeo.rotateZ(Math.PI / 2);
function createHayBale() {
  const g = createOutlinedMesh(hayBaleGeo, hayMat, 0.03, true, false);
  [-0.42, 0, 0.42].forEach((sx) => {
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.675, 0.035, 5, 12), hayStrapMat);
    strap.rotation.y = Math.PI / 2;
    strap.position.x = sx;
    g.add(strap);
  });
  return g;
}

// Gebakken maisplant-template; de velden worden als InstancedMesh geplaatst (honderden planten = 3 draw calls)
const cornStalkParts = [
  { geo: new THREE.CylinderGeometry(0.05, 0.075, 2.05, 5), matrix: new THREE.Matrix4().makeTranslation(0, 1.02, 0) }
];
[0.38, 1.08, 1.62].forEach((y, idx) => {
  const leafM = new THREE.Matrix4()
    .makeRotationY(idx * 2.1)
    .multiply(new THREE.Matrix4().makeTranslation(0.34, y, 0))
    .multiply(new THREE.Matrix4().makeRotationZ(-0.65));
  cornStalkParts.push({ geo: new THREE.BoxGeometry(0.64, 0.08, 0.17), matrix: leafM });
});
const bakedCornStalk = createMergedToonProp(cornStalkParts, cornStalkMat, 0.022, false);
const cornCobGeo = new THREE.CylinderGeometry(0.095, 0.075, 0.36, 6);
cornCobGeo.rotateZ(0.3);
cornCobGeo.translate(0.14, 1.35, 0.05);

// Tarwe: bosje gouden halmen met aar
const wheatMat = registerSeasonalMat(0xe3b94a, 0xeef2f6);
const wheatHeadMat = makeToonMat(0xc98f2c);
const wheatParts = [];
for (let k = 0; k < 5; k++) {
  const a = (k / 5) * Math.PI * 2;
  const m = new THREE.Matrix4()
    .makeTranslation(Math.cos(a) * 0.14, 0, Math.sin(a) * 0.14)
    .multiply(new THREE.Matrix4().makeRotationZ(Math.cos(a) * 0.12))
    .multiply(new THREE.Matrix4().makeTranslation(0, 0.5, 0));
  wheatParts.push({ geo: new THREE.CylinderGeometry(0.025, 0.035, 1.0, 4), matrix: m });
}
const bakedWheatStalks = createMergedToonProp(wheatParts, wheatMat, 0.015, false);
const wheatHeadParts = [];
for (let k = 0; k < 5; k++) {
  const a = (k / 5) * Math.PI * 2;
  wheatHeadParts.push({
    geo: new THREE.CylinderGeometry(0.06, 0.04, 0.3, 5),
    matrix: new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.2, 1.08, Math.sin(a) * 0.2)
  });
}
const bakedWheatHeads = createMergedToonProp(wheatHeadParts, wheatHeadMat, 0.015, false);

function addInstanced(geo, mat, matrices, castShadow = false) {
  if (!matrices.length) return null;
  const inst = new THREE.InstancedMesh(geo, mat, matrices.length);
  matrices.forEach((m, i) => inst.setMatrixAt(i, m));
  inst.instanceMatrix.needsUpdate = true;
  inst.castShadow = castShadow;
  inst.computeBoundingSphere();
  scene.add(inst);
  return inst;
}

// =========================================================
// PLATRIJDEN VAN MAIS EN TARWE
// Elke plant onthoudt zijn plek; rij je erdoorheen dan klapt hij om in je rijrichting
// en staat hij na een tijdje weer recht (als je uit de buurt bent).
// =========================================================
const CROP_CELL = 3;
export const cropFields = [];
const cropDummy = new THREE.Object3D();
const cropParticlePos = new THREE.Vector3();

function registerCropField(plants, meshes, crop = 'corn', farm = '', border = null) {
  if (!plants.length) return;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const grid = new Map();
  plants.forEach((p, i) => {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
    const key = Math.floor(p.x / CROP_CELL) * 100000 + Math.floor(p.z / CROP_CELL);
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(i);
  });
  cropFields.push({
    plants, meshes, grid, minX, maxX, minZ, maxZ, crop, farm,
    flatTimer: new Float32Array(plants.length),
    harvested: new Uint8Array(plants.length),
    harvestedCount: 0,
    flattened: [],
    border // gele rand om het perceel, alleen zichtbaar tijdens het maaien (showHarvestBorders)
  });
}

// Oogst-minigame: de percelen die nog gemaaid moeten worden krijgen een gele streepjesrand; een klaar perceel niet
// meer. farm = null: alle randen uit.
export function showHarvestBorders(farm, on) {
  for (const f of cropFields) {
    if (!f.border) continue;
    const vis = on && f.farm === farm && f.harvestedCount < f.plants.length;
    if (f.border.visible !== vis) f.border.visible = vis;
  }
}
const harvestBorderMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, side: THREE.DoubleSide, toneMapped: false });
const harvestBorderEdgeMat = new THREE.MeshBasicMaterial({ color: 0x2a1810, side: THREE.DoubleSide });
// Streepjesrand om een rechthoek (lokaal midden, breedte, diepte) die het terrein volgt: gele streepjes van 2 m met een
// donkere rand (de lijn van het spel), om de 0,5 m op de dekhoogte van het terrein
function buildHarvestBorder(baseX, baseZ, yaw, cx, cz, w, d) {
  const corners = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [-w / 2, -d / 2]];
  const yellow = [];
  const edge = [];
  const strip = (pts, half, lift, out) => {
    const pos = [];
    const idx = [];
    pts.forEach(([lx, lz, nx, nz], i) => {
      [1, -1].forEach((sd) => {
        const o = localToWorld(cx + lx + nx * half * sd, cz + lz + nz * half * sd, yaw);
        const wx = baseX + o.x;
        const wz = baseZ + o.z;
        pos.push(wx, getTerrainCoverHeight(wx, wz) + lift, wz);
      });
      if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    out.push(g);
  };
  for (let k = 0; k < 4; k++) {
    const [ax, az] = corners[k];
    const [bx, bz] = corners[k + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const tx = (bx - ax) / len, tz = (bz - az) / len;
    const nx = -tz, nz = tx;
    for (let t0 = 0; t0 < len - 0.2; t0 += 3.0) {
      const t1 = Math.min(len, t0 + 2.0);
      const pts = [];
      for (let t = t0; t <= t1 + 1e-6; t += 0.5) pts.push([ax + tx * Math.min(t, t1), az + tz * Math.min(t, t1), nx, nz]);
      strip(pts, 0.42, 0.13, edge); // donkere rand iets breder en lager
      strip(pts, 0.3, 0.16, yellow);
    }
  }
  const group = new THREE.Group();
  group.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(edge), harvestBorderEdgeMat)); // lijn-audit: platte markering op de grond, de donkere rand is de lijn
  group.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(yellow), harvestBorderMat));
  group.visible = false;
  scene.add(group);
  markDynamic(group); // wordt aan- en uitgezet (zie core/static.js)
  return group;
}

function setPlantMatrix(field, i, flatYaw) {
  const p = field.plants[i];
  cropDummy.position.set(p.x, p.y, p.z);
  cropDummy.rotation.order = 'YXZ';
  if (flatYaw === 'stubble') {
    // gemaaid: de plant verdwijnt helemaal (je ziet zo goed wat er nog moet)
    cropDummy.rotation.set(0, p.rot, 0);
    cropDummy.scale.setScalar(0);
  } else if (flatYaw === null) {
    cropDummy.rotation.set(0, p.rot, 0);
    cropDummy.scale.setScalar(p.scale);
  } else {
    cropDummy.rotation.set(1.32 + Math.random() * 0.15, flatYaw + (Math.random() - 0.5) * 0.5, 0);
    cropDummy.scale.set(p.scale, p.scale * 0.85, p.scale);
  }
  cropDummy.updateMatrix();
  field.meshes.forEach((m) => {
    m.setMatrixAt(i, cropDummy.matrix);
    m.instanceMatrix.needsUpdate = true;
  });
}

export function updateCrops(px, pz, vx, vz, dt) {
  const speed = Math.hypot(vx, vz);
  const heading = Math.atan2(vx, vz);
  for (const field of cropFields) {
    // Rechtop zetten wat lang genoeg plat ligt en ver genoeg weg is
    if (field.flattened.length) {
      for (let k = field.flattened.length - 1; k >= 0; k--) {
        const i = field.flattened[k];
        field.flatTimer[i] -= dt;
        if (field.harvested[i]) {
          field.flattened.splice(k, 1);
          continue;
        }
        if (field.flatTimer[i] <= 0) {
          const p = field.plants[i];
          if ((p.x - px) ** 2 + (p.z - pz) ** 2 > 400) {
            setPlantMatrix(field, i, null);
            field.flattened.splice(k, 1);
          } else {
            field.flatTimer[i] = 3;
          }
        }
      }
    }
    if (speed < 1.2) continue;
    if (px < field.minX - 3 || px > field.maxX + 3 || pz < field.minZ - 3 || pz > field.maxZ + 3) continue;
    const cx = Math.floor(px / CROP_CELL);
    const cz = Math.floor(pz / CROP_CELL);
    let flattenedNow = 0;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const bucket = field.grid.get((cx + dx) * 100000 + (cz + dz));
        if (!bucket) continue;
        for (const i of bucket) {
          if (field.flatTimer[i] > 0 || field.harvested[i]) continue;
          const p = field.plants[i];
          if ((p.x - px) ** 2 + (p.z - pz) ** 2 > 2.0 * 2.0) continue;
          setPlantMatrix(field, i, heading);
          field.flatTimer[i] = 40 + Math.random() * 15;
          field.flattened.push(i);
          flattenedNow++;
        }
      }
    }
    if (flattenedNow > 0 && Math.random() < 0.6) {
      cropParticlePos.set(px, field.plants[0].y + 0.8, pz);
      spawnParticle(cropParticlePos, 'leaf', 0.8);
    }
  }
}

// =========================================================
// OOGSTEN MET DE TRACTOR (minigame): maait alles binnen het maaibord weg tot een stoppelveld
// =========================================================
export function harvestAround(farm, x, z, r) {
  let n = 0;
  const r2 = r * r;
  const span = Math.ceil(r / CROP_CELL);
  for (const field of cropFields) {
    if (field.farm !== farm) continue;
    if (x < field.minX - r || x > field.maxX + r || z < field.minZ - r || z > field.maxZ + r) continue;
    const cx = Math.floor(x / CROP_CELL);
    const cz = Math.floor(z / CROP_CELL);
    for (let dx = -span; dx <= span; dx++) {
      for (let dz = -span; dz <= span; dz++) {
        const bucket = field.grid.get((cx + dx) * 100000 + (cz + dz));
        if (!bucket) continue;
        for (const i of bucket) {
          if (field.harvested[i]) continue;
          const p = field.plants[i];
          if ((p.x - x) ** 2 + (p.z - z) ** 2 > r2) continue;
          field.harvested[i] = 1;
          field.harvestedCount++;
          setPlantMatrix(field, i, 'stubble');
          n++;
        }
      }
    }
    // de laatste losse plantjes van een perceel gaan vanzelf mee
    if (field.harvestedCount < field.plants.length && field.harvestedCount >= field.plants.length * 0.97) {
      for (let i = 0; i < field.plants.length; i++) {
        if (field.harvested[i]) continue;
        field.harvested[i] = 1;
        setPlantMatrix(field, i, 'stubble');
      }
      field.harvestedCount = field.plants.length;
    }
  }
  if (n > 0 && Math.random() < 0.7) {
    cropParticlePos.set(x, getTerrainHeight(x, z) + 1.0, z);
    spawnParticle(cropParticlePos, 'leaf', 1.0);
  }
  return n;
}

export function getHarvestProgress(farm) {
  let total = 0;
  let done = 0;
  for (const field of cropFields) {
    if (field.farm !== farm) continue;
    total += field.plants.length;
    done += field.harvestedCount;
  }
  return { total, done };
}

// Rest in één keer oogsten (de laatste losse halmen), of alles weer laten groeien
export function harvestRemaining(farm) {
  for (const field of cropFields) {
    if (field.farm !== farm) continue;
    for (let i = 0; i < field.plants.length; i++) {
      if (field.harvested[i]) continue;
      field.harvested[i] = 1;
      setPlantMatrix(field, i, 'stubble');
    }
    field.harvestedCount = field.plants.length;
  }
}
export function regrowFarm(farm) {
  for (const field of cropFields) {
    if (field.farm !== farm) continue;
    for (let i = 0; i < field.plants.length; i++) {
      field.harvested[i] = 0;
      field.flatTimer[i] = 0;
      setPlantMatrix(field, i, null);
    }
    field.flattened.length = 0;
    field.harvestedCount = 0;
  }
}

// Plaatst een omgeploegd akkerveld (mais of tarwe) dat de terreinhoogte volgt en de oprit vrijlaat
function buildCropField(baseX, baseY, baseZ, yaw, centerLX, centerLZ, width, depth, crop = 'corn', farm = '') {
  const spacing = crop === 'corn' ? 1.62 : 1.05;
  const cols = Math.max(2, Math.floor(width / spacing));
  const rows = Math.max(2, Math.floor(depth / spacing));
  const fieldWidth = cols * spacing;
  const fieldDepth = rows * spacing;
  const centerOff = localToWorld(centerLX, centerLZ, yaw);
  const patchCenterX = baseX + centerOff.x;
  const patchCenterZ = baseZ + centerOff.z;
  const patchY = Math.max(baseY - 0.15, getTerrainHeight(patchCenterX, patchCenterZ));

  // Akkergrond als een kleed over het terrein: volgt de glooiing, zweeft nergens en wordt nergens doorgestoken
  const drape = (w, d, segW, segD, lift, offLX = 0) => {
    const geo = new THREE.PlaneGeometry(w, d, segW, segD);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const lx = centerLX + offLX + pos.getX(i);
      const lz = centerLZ + pos.getZ(i);
      const o = localToWorld(lx, lz, yaw);
      const wx = baseX + o.x;
      const wz = baseZ + o.z;
      pos.setXYZ(i, wx, getTerrainCoverHeight(wx, wz) + lift, wz);
    }
    geo.computeVertexNormals();
    return geo;
  };
  const soil = new THREE.Mesh(
    drape(fieldWidth + 2.6, fieldDepth + 2.6, Math.ceil(fieldWidth + 2.6), Math.ceil(fieldDepth + 2.6), 0.07),
    crop === 'corn' ? dirtFieldMat : stubbleFieldMat
  );
  soil.receiveShadow = true;
  scene.add(soil);

  // Ploegvoren (samengevoegd tot 1 mesh), ook over het terrein gedrapeerd
  const furrowGeos = [];
  for (let c = 0; c < cols; c += crop === 'corn' ? 1 : 2) {
    const relX = (c - (cols - 1) * 0.5) * spacing;
    furrowGeos.push(drape(0.38, fieldDepth + 1.4, 1, Math.ceil(fieldDepth + 1.4), 0.11, relX));
  }
  if (furrowGeos.length) scene.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(furrowGeos), furrowMat));

  const matrices = [];
  const plants = [];
  const dummy = new THREE.Object3D();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lx = centerLX + (c - (cols - 1) * 0.5) * spacing + (Math.random() - 0.5) * 0.14;
      const lz = centerLZ + (r - (rows - 1) * 0.5) * spacing + (Math.random() - 0.5) * 0.14;
      // De oprit (lx = 0) altijd ruim vrijhouden
      if (Math.abs(lx) < 5.8 && lz > -2.0) continue;
      const off = localToWorld(lx, lz, yaw);
      const wx = baseX + off.x;
      const wz = baseZ + off.z;
      const wy = getTerrainHeight(wx, wz) + 0.07;
      const rot = yaw + (Math.random() - 0.5) * 0.65;
      const sc = 0.88 + Math.random() * 0.34;
      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      matrices.push(dummy.matrix.clone());
      plants.push({ x: wx, y: wy, z: wz, rot, scale: sc });
    }
  }
  const meshes = crop === 'corn'
    ? [
        addInstanced(bakedCornStalk.mergedMain, cornStalkMat, matrices),
        addInstanced(bakedCornStalk.mergedOut, outlineMat, matrices),
        addInstanced(cornCobGeo, cornCobMat, matrices)
      ]
    : [
        addInstanced(bakedWheatStalks.mergedMain, wheatMat, matrices),
        addInstanced(bakedWheatStalks.mergedOut, outlineMat, matrices),
        addInstanced(bakedWheatHeads.mergedMain, wheatHeadMat, matrices)
      ];
  const border = buildHarvestBorder(baseX, baseZ, yaw, centerLX, centerLZ, fieldWidth + 1.6, fieldDepth + 1.6);
  registerCropField(plants, meshes.filter(Boolean), crop, farm, border);
}

// =========================================================
// KLEURPALETTEN: elke boerderij krijgt een eigen uitstraling
// =========================================================
const PAL_CLASSIC = {
  wall: barnRedMat, roof: barnRoofMat, trim: barnTrimMat, door: barnDoorMat,
  siloBody: siloBodyMat, siloCap: siloCapMat, siloBand: siloBandMat
};
const PAL_DAIRY = {
  wall: makeToonMat(0xeee7d6),
  roof: registerSeasonalMat(0x3f6b4a, 0xeef4fa),
  trim: makeToonMat(0x8b2f2a),
  door: makeToonMat(0x3f6b4a),
  siloBody: makeToonMat(0x2c4a7a),
  siloCap: makeToonMat(0xc9ced4),
  siloBand: makeToonMat(0x1d2f4f)
};

// Open werktuigenloods / koeienstal: palen, achterwand en een schuin dak
function createOpenShed__build(len, depth, pal) {
  const g = new THREE.Group();
  const h = 3.4;
  const back = createOutlinedMesh(new THREE.BoxGeometry(len, h, 0.3), pal.wall, 0.04);
  back.position.set(0, h * 0.5 + 0.1, -depth * 0.5);
  g.add(back);
  [-1, 1].forEach((side) => {
    const sideWall = createOutlinedMesh(new THREE.BoxGeometry(0.3, h, depth), pal.wall, 0.035);
    sideWall.position.set(side * len * 0.5, h * 0.5 + 0.1, 0);
    g.add(sideWall);
  });
  for (let px = -len * 0.5 + 3; px < len * 0.5 - 1; px += 3.2) {
    const post = createOutlinedMesh(new THREE.BoxGeometry(0.24, h + 0.5, 0.24), pal.trim, 0.025, false);
    post.position.set(px, (h + 0.5) * 0.5, depth * 0.5);
    g.add(post);
  }
  const roof = createOutlinedMesh(new THREE.BoxGeometry(len + 0.8, 0.24, depth + 1.4), pal.roof, 0.045);
  roof.position.set(0, h + 0.55, 0.2);
  roof.rotation.x = -0.14;
  g.add(roof);
  const floor = createOutlinedMesh(new THREE.BoxGeometry(len, 0.2, depth), yardGravelMat, 0.02, false, true);
  floor.position.y = 0.05;
  g.add(floor);
  return g;
}

// Koe (zwart-wit) voor de wei: ronde romp uit een stuk met vlekken (elke koe anders), uier, staart met kwast,
// brede kop met roze neus, grote zachte ogen, hoorntjes en zijwaartse oren, poten met knie en hoef.
// userData.legs (scharnieren) en userData.head (kop, standaardhoogte 1.35) blijven zoals de wei ze gebruikt.
const cowWhiteMat = makeToonMat(0xf4f1ea);
const cowBlackMat = makeToonMat(0x2b2b2b);
const cowPinkMat = makeToonMat(0xe8a0a0);
const cowHornMat = makeToonMat(0xe8dcc0);
const cowHoofMat = makeToonMat(0x3a332e); // donkere hoeven
const cowRimMat = makeToonMat(0xb9ada0); // licht randje om het oog (zichtbaar op een zwarte vlek)
const cowNostrilMat = new THREE.MeshBasicMaterial({ color: 0x3a1f22 });
// Vlekken als textuur (scherpe, vloeiende randen), getekend in de uv-ruimte van de romp
const cowBodyGeoShared = makeBodyGeo({
  // ronde ton: minder doosachtig, een diepe buik die in het midden iets doorhangt, een schoft die net boven
  // de rug uitkomt, heupknobbels achter, en heupen/schouders die de poten omsluiten
  len: 1.0, h: 0.5, w: 0.47, square: 0.76, segW: 32, segH: 22, keepUV: true,
  hBumps: [[0.015, -0.55, 0.35], [0.03, 0.5, 0.3]], wBumps: [[-0.03, -0.6, 0.35], [0.03, 0.05, 0.5], [0.02, 0.45, 0.35]],
  lifts: [[0.03, -0.62, 0.22], [0.035, 0.55, 0.25]], tuck: [-0.12, -0.05, 0.6],
  haunches: [[0.13, -0.52, 0.3], [0.1, 0.6, 0.28]],
  colorAt: (x, y, z, c) => c.set(0xffffff)
});
function cowSpotMat() {
  const spots = [];
  // drie vlekken per flank (en soms een over de rug), zodat elke koe aan beide kanten duidelijk gevlekt is
  for (let k = 0; k < 6; k++) {
    const side = k % 2 ? 1 : -1;
    const v = new THREE.Vector3(side * (0.55 + Math.random() * 0.4), Math.random() * 0.8 - 0.15, (Math.floor(k / 2) - 1) * 0.6 + (Math.random() - 0.5) * 0.3).normalize();
    spots.push({ v, r: 0.32 + Math.random() * 0.18, seed: Math.random() * 6 });
  }
  if (Math.random() < 0.6) spots.push({ v: new THREE.Vector3(0, 1, Math.random() - 0.5).normalize(), r: 0.35, seed: Math.random() * 6 });
  const W = 512, H = 256;
  const data = new Uint8Array(W * H * 4);
  const white = [244, 241, 234];
  const black = [43, 43, 43];
  const d = new THREE.Vector3();
  for (let py = 0; py < H; py++) {
    const theta = ((py + 0.5) / H) * Math.PI;
    for (let px = 0; px < W; px++) {
      const phi = ((px + 0.5) / W) * Math.PI * 2;
      // richting op de bol zoals SphereGeometry hem maakt, daarna gedraaid zoals de romp (polen voor en achter)
      const ox = -Math.cos(phi) * Math.sin(theta);
      const oy = Math.cos(theta);
      const oz = Math.sin(phi) * Math.sin(theta);
      d.set(ox, -oz, oy);
      let k = 0;
      for (const s of spots) {
        const wob = 0.06 * Math.sin(d.x * 7 + d.z * 5 + s.seed) * Math.cos(d.y * 6 + s.seed);
        const edge = s.r + wob - d.angleTo(s.v);
        k = Math.max(k, THREE.MathUtils.clamp(edge * 60 + 0.5, 0, 1)); // scherpe, maar gladde rand
      }
      // v loopt in de textuur van onder naar boven
      const j = ((H - 1 - py) * W + px) * 4;
      data[j] = white[0] + (black[0] - white[0]) * k;
      data[j + 1] = white[1] + (black[1] - white[1]) * k;
      data[j + 2] = white[2] + (black[2] - white[2]) * k;
      data[j + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, W, H);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return makeToonMat(0xffffff, { map: tex });
}
function createCow() {
  const g = new THREE.Group();
  const body = createOutlinedMesh(cowBodyGeoShared, cowSpotMat(), 0.035);
  body.position.set(0, 1.08, -0.04);
  g.add(body);
  // uier tussen de achterpoten, met vier speentjes
  const udder = createOutlinedMesh(new THREE.SphereGeometry(0.16, 14, 10), cowPinkMat, 0.016, false);
  udder.scale.set(1, 0.68, 1.1);
  udder.position.set(0, 0.56, -0.42);
  g.add(udder);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
    const teat = createOutlinedMesh(new THREE.CylinderGeometry(0.022, 0.026, 0.08, 8), cowPinkMat, 0.008, false);
    teat.position.set(sx * 0.065, 0.47, -0.42 + sz * 0.07);
    g.add(teat);
  });
  // staart met zwarte kwast
  const tail = new THREE.Group();
  // staartaanzet precies op het achterwerk (straal vanuit het lijf naar achteren)
  const tailHit = hitLocal(body.children[0].geometry, new THREE.Vector3(0, 0.33, 0), new THREE.Vector3(0, 0, -1));
  tail.position.set(0, 1.08 + 0.33, -0.04 + (tailHit ? tailHit.point.z + 0.03 : -0.85));
  g.add(tail);
  const tailRope = createOutlinedMesh(new THREE.CylinderGeometry(0.025, 0.032, 0.92, 6), cowWhiteMat, 0.012, false);
  tailRope.position.y = -0.46;
  tail.add(tailRope);
  const tuft = createOutlinedMesh(new THREE.SphereGeometry(0.06, 8, 6), cowBlackMat, 0.012, false);
  tuft.scale.set(1, 1.6, 1);
  tuft.position.y = -0.96;
  tail.add(tuft);
  tail.rotation.x = 0.28; // hangt schuin langs de billen naar beneden
  g.userData.tail = tail;

  // hals: van de schoft naar de kop
  // hals uit een stuk: begint breed diep in de borst en loopt taps en licht gebogen naar de kop, met een
  // zachte halskwab eronder; zo is er geen harde rand tussen lijf en hals
  const neckWhite = new THREE.Color(0xf4f1ea);
  const neck = createOutlinedMesh(taperTube([[0, 1.0, 0.5], [0, 1.12, 0.86], [0, 1.24, 1.06], [0, 1.33, 1.18]], (t) => 0.4 - 0.17 * t, (t, c) => c.copy(neckWhite), 20, 16), kitVertexMat, 0.03, false);
  neck.scale.x = 0.92;
  g.add(neck);
  const dewlap = createOutlinedMesh(new THREE.SphereGeometry(0.2, 14, 10), cowWhiteMat, 0.026, false);
  dewlap.scale.set(0.62, 1, 1.2);
  dewlap.position.set(0, 0.96, 0.92);
  dewlap.rotation.x = -0.5;
  g.add(dewlap);
  const head = new THREE.Group();
  head.position.set(0, 1.35, 1.2);
  g.add(head);
  // cartoonachtige kop: kort en rond, licht omlaag, met een grote roze snoet, grote ogen, een kuifje tussen
  // de hoorntjes en oren opzij
  const patchSide = Math.random() < 0.6 ? (Math.random() < 0.5 ? -1 : 1) : 0;
  const headGeo = cowHeadGeo;
  const face = new THREE.Group();
  face.position.set(0, 0.04, 0.08);
  face.rotation.x = 0.48;
  face.scale.setScalar(1.22);
  head.add(face);
  face.add(createOutlinedMesh(headGeo, cowHeadMats[patchSide + 1], 0.03, false));
  const snoet = createOutlinedMesh(cowSnoetGeo, cowPinkMat, 0.016, false);
  snoet.position.set(0, -0.085, 0.27);
  face.add(snoet);
  [-1, 1].forEach((sd) => {
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), cowNostrilMat);
    nostril.scale.set(0.8, 1.15, 0.45);
    nostril.position.set(sd * 0.08, -0.075, 0.375);
    nostril.rotation.set(-0.3, sd * 0.35, sd * 0.35);
    face.add(nostril);
    const horn = createOutlinedMesh(new THREE.ConeGeometry(0.04, 0.17, 8), cowHornMat, 0.012, false);
    horn.position.set(sd * 0.15, 0.2, -0.14);
    horn.rotation.z = -sd * 0.7;
    face.add(horn);
    // koeienoren: breed blad dat opzij en iets omlaag hangt, de roze binnenkant naar voren
    addLeafEar(face, sd, 0.19, 0.07, -0.15, 0.085, 0.23, cowWhiteMat, cowPinkMat, 1.85, { turn: 0.45, back: 0.1, cup: 0.5 });
  });
  // kuifje tussen de hoorntjes
  [[-0.04, 0.0, -0.3], [0.0, 0.02, 0], [0.04, 0.0, 0.3]].forEach(([x, dy, tilt]) => {
    const tuft = createOutlinedMesh(new THREE.ConeGeometry(0.035, 0.09, 7), cowWhiteMat, 0.01, false);
    tuft.position.set(x, 0.2 + dy, -0.06);
    tuft.rotation.set(0.5, 0, tilt);
    face.add(tuft);
  });
  addEyes(face, { name: 'koe', x: 0.14, y: 0.1, z: 0.04, r: 0.042, yaw: 0.8, embed: 0.1, ringMat: cowRimMat, onto: { geo: headGeo, up: 0.2 } });

  const legs = [];
  const legObjs = [];
  // poten binnen de schouders en heupen (anders steekt de bovenkant als een plaatje uit het lijf), stevig
  [[-0.23, 0.58, true], [0.23, 0.58, true], [-0.22, -0.52, false], [0.22, -0.52, false]].forEach(([lx, lz, front]) => {
    const leg = front
      ? animalLeg(g, lx, 1.02, lz, 0.55, 0.44, 0.18, 0.135, 0.12, cowWhiteMat, cowHoofMat, true)
      : animalLeg(g, lx, 1.06, lz, 0.59, 0.44, 0.19, 0.135, 0.12, cowWhiteMat, cowHoofMat, false);
    legs.push(leg.pivot);
    legObjs.push(leg);
  });
  g.userData.legs = legs;
  g.userData.legObjs = legObjs;
  g.userData.lieDrop = lieDrop(legObjs);
  g.userData.head = head;
  // onderlinge maat: de koe was naast hert en eland te klein (1,1x echte maat tegen 1,4x)
  g.scale.setScalar(1.25);
  return g;
}

function createWaterTrough() {
  const g = new THREE.Group();
  const tub = createOutlinedMesh(new THREE.BoxGeometry(2.4, 0.6, 0.9), steelMat, 0.03);
  tub.position.y = 0.3;
  g.add(tub);
  const water = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.05, 0.7), new THREE.MeshBasicMaterial({ color: 0x5fb6cf }));
  water.position.y = 0.55;
  g.add(water);
  return g;
}

// =========================================================
// BOERDERIJ-INDELINGEN (gekozen na de pitch: Pinewood Farm P3, Sunny Acres S1). Lokaal: lx langs de weg, lz richting
// de weg (+); de oprit komt binnen over lx = 0 tot het midden (0, 0). Rechthoeken: [x0, x1, z0, z1].
//  - Pinewood Farm (akkerbouw, rood): vooraan rechts een groot maisveld, links pompoenen en een even grote
//    appelboomgaard, de kraam aan de weg en een hooiwagen langs de oprit; de windmolen tussen het pad en de tarwe. Verspreid langs slingerpaden: de schuur
//    met silo's (links achter), de loods met de tractor (oogst-minigame) en het woonhuis met kippenhok (rechts).
//    Achter links groeit het bos van het tuincentrum door. Oogst: mais voor, tarwe links, mais achter rechts.
//  - Sunny Acres (melkvee, crème met groen): de lange melkstal midden tussen de weiden met twee blauwe silo's, het
//    huis apart aan een zijpaadje, het hooiland achter de stal met een hooischuur, snijmais rechts, een vijvertje
//    tussen de stal en de voorste wei, een wei achter links met een schaduwboom.
// Het land glooit (terrain.js, farmPads): alleen de erfjes onder de gebouwen zijn vlak; akkers volgen het terrein.
// =========================================================
const FARM_LAYOUTS = {
  corn: {
    pal: PAL_CLASSIC,
    house: ['A', 31, -7, 0],
    barn: { kind: 'grand', at: [-5, -30, 0] },
    silos: [[6, -25.5, 2.05, 9.2], [7.2, -31.5, 1.75, 7.8]],
    sheds: [[15, -9, 0, 8, 6]],
    windmill: [-12, -9],
    fields: [['corn', 6, 40, 6, 36], ['wheat', -40, -18, -20, 2], ['corn', 16, 40, -39, -22]],
    pumpkinPatch: [-40, -7, 22, 35],
    vegGarden: null,
    orchard: [-40, -7, 6, 19],
    hayMeadow: null,
    pastures: [],
    ponds: [],
    trees: [],
    coop: [-13, -15.5, Math.PI / 2], // naast de windmolen, deurtje naar het pad
    stand: [-12, 37.2],
    wagon: null,
    gravel: [[[-14, -19], [4, -21], [9, -38], [-14, -39.5]], [[8, -14], [21, -14], [21, -4], [10, -4]]],
    // paden (vloeiend, Catmull-Rom): het hoofdpad sluit aan op de oprit bij de weg; splitsingen met een rond grindvlak
    // zijpaden lopen eerst een stuk mee met het hoofdpad en buigen er dan geleidelijk vanaf (geen rondje, geen knik)
    lanes: [[[[0, 37], [0, 20], [0, 3], [-3, -6], [-5, -13], [-6, -20]], 5.2],
      [[[0, 11], [0, 6], [3, 0.5], [8, -4.5], [12, -8.5], [13, -13.5]], 4.0],
      [[[0, 12], [0, 7], [4, 3.2], [11, 2.3], [19, 1.9], [26, 1.2], [32.2, 0.4]], 3.2]], // tot aan het trapje van de veranda
    picket: [],
    noDriveFence: [],
    scarecrows: [[23, 21], [-29, -9]],
    hay: [[-16.5, -21.5, 0], [-15, -22, 0], [-15.8, -21.7, 1.18], [-12, -37.5, 0], [-10.5, -37.8, 0]]
  },
  wheat: {
    pal: PAL_DAIRY,
    house: ['C', -22, -6, 0],
    barn: { kind: 'dairy', at: [8, -10, 0] },
    silos: [[22, -13, 2.5, 11.0], [24, -7.2, 2.0, 9.0]],
    sheds: [[34.5, -25, -Math.PI / 2, 8, 6, 'hay']],
    windmill: [-34, -10],
    fields: [['corn', 28, 39, -5, 10]],
    pumpkinPatch: null,
    vegGarden: null,
    orchard: null,
    hayMeadow: [-4, 28, -40, -21],
    pastures: [
      { rect: [-38, -4.5, 14, 38], cows: 6, trough: [-21, 17] },
      { rect: [4.5, 38, 14, 38], cows: 6, trough: [21, 17] }
    ],
    ponds: [[14, 6, 4.5, 2.8]],
    trees: [],
    coop: null,
    stand: null,
    wagon: null,
    gravel: [[[-6, -2], [22, -3], [25, -17], [-4, -17]], [[30, -30], [39, -30], [39, -20], [30, -20]]],
    lanes: [[[[0, 45], [0, 25], [0, 8], [3, 1], [6, -3], [8, -8]], 5.2], // tot ver op het erf (geen hoekje open)
      [[[0, 16], [0, 11], [-4, 6.5], [-11, 3.4], [-19, 1.8], [-23.8, 0.6]], 3.2]], // tot aan het trapje van het portiek
    picket: [],
    noDriveFence: [-1, 1], // de weiden grenzen zelf aan de oprit
    scarecrows: [[33.5, 3]],
    hay: [[31, -27.5, 0], [32.6, -27.5, 0], [31.8, -27.5, 1.18]]
  }
};

// Per boerderij: waar de vogelverschrikkers en het pompoenveld komen (gebruikt door autumn.js)
export const farmDecor = {};

// ---- kleine gebouwen en aankleding ----
const coopWallMat = makeToonMat(0xf4efe4);
const standWoodMat = makeToonMat(0xa8794c);
const appleLeafMat = registerSeasonalMat(0x5f8f3e, 0xeef2f6);
const appleMat = makeToonMat(0xd94e3a);
const trunkMat = makeToonMat(0x6b3f28);
const pondMat = new THREE.MeshBasicMaterial({ color: 0x5ec2d9 });
const pondRimMat = registerSeasonalMat(0x8a7a52, 0xe8eff6);
const reedMat = registerSeasonalMat(0x7a8f3a, 0xdfe8ee);
const cattailMat = makeToonMat(0x6b3f28);
const lilyMat = registerSeasonalMat(0x4f8a3c, 0xdfe8ee);
const pondEdgeMat = makeToonMat(0x2a1810);
const pondDeepMat = new THREE.MeshBasicMaterial({ color: 0x3e9bb5 });
const lilyFlowerMat = makeToonMat(0xf29ac0);
const vegLeafMats = [registerSeasonalMat(0x5f9a3e, 0xe8eff4), registerSeasonalMat(0x9ccc5a, 0xe8eff4), registerSeasonalMat(0x3f7a3a, 0xe8eff4)];
const hayGrassMat = registerSeasonalMat(0xa9c45a, 0xeef4fa);
const hayRowMat = registerSeasonalMat(0xc9c86a, 0xe4ecf4);

// Lange melkstal (22 x 11 m): lage wanden, gebroken dak met twee luchtkoepels, een rij stalraampjes rondom,
// een schuifdeur met kruisbalken in het midden
function createDairyBarn__build(pal) {
  const g = new THREE.Group();
  const w = 22.0, d = 11.0, h = 3.6;
  const plinth = createOutlinedMesh(new THREE.BoxGeometry(w + 0.4, 0.8, d + 0.4), stoneFoundMat, 0.045, false);
  plinth.position.y = -0.1;
  g.add(plinth);
  const body = createOutlinedMesh(new THREE.BoxGeometry(w, h, d), pal.wall, 0.06);
  body.position.y = h / 2 + 0.3;
  g.add(body);
  const band = createOutlinedMesh(new THREE.BoxGeometry(w + 0.24, 0.26, d + 0.24), pal.trim, 0.025, false);
  band.position.y = h + 0.22;
  g.add(band);
  // gebroken (gambrel) dak, nok langs x
  const rs = new THREE.Shape();
  rs.moveTo(-(d / 2 + 0.5), 0);
  rs.lineTo(-d / 2 + 1.7, 2.4);
  rs.lineTo(0, 3.5);
  rs.lineTo(d / 2 - 1.7, 2.4);
  rs.lineTo(d / 2 + 0.5, 0);
  rs.closePath();
  const rGeo = new THREE.ExtrudeGeometry(rs, { depth: w + 0.8, bevelEnabled: false });
  rGeo.translate(0, 0, -(w + 0.8) / 2);
  rGeo.rotateY(Math.PI / 2);
  const roof = createOutlinedMesh(rGeo, pal.roof, 0.06);
  roof.position.y = h + 0.3;
  g.add(roof);
  // luchtkoepels op de nok
  [-w / 4, w / 4].forEach((cx) => {
    const box = createOutlinedMesh(new THREE.BoxGeometry(1.3, 1.0, 1.3), pal.wall, 0.02, false);
    box.position.set(cx, h + 3.9, 0);
    g.add(box);
    const louver = createOutlinedMesh(new THREE.BoxGeometry(0.9, 0.55, 1.34), barnDoorMat, 0.012, false);
    louver.position.set(cx, h + 3.9, 0);
    g.add(louver);
    const cap = createOutlinedMesh(new THREE.ConeGeometry(1.05, 0.8, 4), pal.roof, 0.02, false);
    cap.rotation.y = Math.PI / 4;
    cap.position.set(cx, h + 4.8, 0);
    g.add(cap);
  });
  // stalraampjes langs beide lange kanten en de kopgevels
  const glassMat = new THREE.MeshBasicMaterial({ color: 0xbfd8e4 });
  const win = (x, y, z, ry) => {
    const fr = createOutlinedMesh(new THREE.BoxGeometry(1.3, 1.05, 0.12), pal.trim, 0.015, false);
    fr.position.set(x, y, z);
    fr.rotation.y = ry;
    g.add(fr);
    const gl = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.78), glassMat));
    gl.position.set(x + Math.sin(ry) * 0.07, y, z + Math.cos(ry) * 0.07);
    gl.rotation.y = ry;
    g.add(gl);
  };
  for (let k = 0; k < 8; k++) {
    const x = -w / 2 + 1.6 + k * ((w - 3.2) / 7);
    if (Math.abs(x) > 2.4) win(x, 2.6, d / 2 + 0.02, 0);
    win(x, 2.6, -d / 2 - 0.02, Math.PI);
  }
  [-2.6, 2.6].forEach((z) => { win(w / 2 + 0.02, 2.6, z, Math.PI / 2); win(-w / 2 - 0.02, 2.6, z, -Math.PI / 2); });
  // schuifdeur met kruisbalken
  const door = createOutlinedMesh(new THREE.BoxGeometry(3.4, 3.1, 0.16), pal.door, 0.03, false);
  door.position.set(0, 1.85, d / 2 + 0.08);
  g.add(door);
  const brace = (len, rz) => {
    const b = createOutlinedMesh(new THREE.BoxGeometry(len, 0.18, 0.08), pal.trim, 0.012, false);
    b.position.set(0, 1.85, d / 2 + 0.2);
    b.rotation.z = rz;
    g.add(b);
  };
  const diag = Math.hypot(3.2, 2.9);
  brace(diag, Math.atan2(2.9, 3.2));
  brace(diag, -Math.atan2(2.9, 3.2));
  const head = createOutlinedMesh(new THREE.BoxGeometry(4.0, 0.22, 0.24), pal.trim, 0.015, false);
  head.position.set(0, 3.5, d / 2 + 0.14);
  g.add(head);
  const lamp = createOutlinedMesh(new THREE.BoxGeometry(0.24, 0.34, 0.24), new THREE.MeshBasicMaterial({ color: 0xffe896 }), 0.012, false);
  lamp.position.set(2.3, 3.4, d / 2 + 0.2);
  g.add(lamp);
  return g;
}

// Kippenhok met loopje (wit met rood dak, trapje); het gaas van het loopje is omver te rijden (losse hekjes)
function createCoop__build(pal) {
  const g = new THREE.Group();
  const legs = [[-1.4, -1.0], [1.4, -1.0], [-1.4, 1.0], [1.4, 1.0]];
  legs.forEach(([x, z]) => {
    const l = createOutlinedMesh(new THREE.BoxGeometry(0.16, 0.6, 0.16), barnDoorMat, 0.01, false);
    l.position.set(x, 0.3, z);
    g.add(l);
  });
  const box = createOutlinedMesh(new THREE.BoxGeometry(3.2, 1.7, 2.4), coopWallMat, 0.03);
  box.position.y = 1.45;
  g.add(box);
  const rs = new THREE.Shape();
  rs.moveTo(-1.9, 0); rs.lineTo(0, 0.95); rs.lineTo(1.9, 0); rs.closePath();
  const rg = new THREE.ExtrudeGeometry(rs, { depth: 2.9, bevelEnabled: false });
  rg.translate(0, 0, -1.45);
  const roof = createOutlinedMesh(rg, pal.wall, 0.03);
  roof.position.y = 2.3;
  g.add(roof);
  const hatch = createOutlinedMesh(new THREE.BoxGeometry(0.6, 0.7, 0.08), barnDoorMat, 0.01, false);
  hatch.position.set(-0.6, 1.0, 1.24);
  g.add(hatch);
  const ramp = createOutlinedMesh(new THREE.BoxGeometry(0.5, 0.05, 1.2), standWoodMat, 0.008, false);
  ramp.position.set(-0.6, 0.38, 1.75);
  ramp.rotation.x = 0.55;
  g.add(ramp);
  const win = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.45), new THREE.MeshBasicMaterial({ color: 0xbfd8e4 })));
  win.position.set(0.7, 1.6, 1.21);
  g.add(win);
  return g;
}

// Kraam aan de weg met pompoenen op de toonbank
function createFarmStand__build(pal) {
  const g = new THREE.Group();
  const counter = createOutlinedMesh(new THREE.BoxGeometry(3.6, 1.0, 1.0), standWoodMat, 0.025);
  counter.position.set(0, 0.5, 0.4);
  g.add(counter);
  [[-1.8, -0.4], [1.8, -0.4], [-1.8, 0.9], [1.8, 0.9]].forEach(([x, z]) => {
    const p = createOutlinedMesh(new THREE.BoxGeometry(0.14, 2.5, 0.14), barnDoorMat, 0.012, false);
    p.position.set(x, 1.25, z);
    g.add(p);
  });
  const roof = createOutlinedMesh(new THREE.BoxGeometry(4.3, 0.16, 2.2), pal.wall, 0.025);
  roof.position.set(0, 2.6, 0.25);
  roof.rotation.x = 0.16;
  g.add(roof);
  const trim = createOutlinedMesh(new THREE.BoxGeometry(4.3, 0.22, 0.1), pal.trim, 0.012, false);
  trim.position.set(0, 2.35, 1.36);
  g.add(trim);
  const pk = [];
  for (let k = 0; k < 5; k++) pk.push(new THREE.SphereGeometry(0.24, 8, 6).scale(1.1, 0.85, 1.1).translate(-1.3 + k * 0.65, 1.2, 0.4));
  const pumpkins = createOutlinedMesh(BufferGeometryUtils.mergeGeometries(pk), makeToonMat(0xe0762f), 0.012, false);
  g.add(pumpkins);
  return g;
}

// Appelboom: korte stam, ronde kroon met rode appels
function createAppleTree__build() {
  const g = new THREE.Group();
  const trunk = createOutlinedMesh(new THREE.CylinderGeometry(0.16, 0.22, 1.6, 7), trunkMat, 0.018, false);
  trunk.position.y = 0.8;
  g.add(trunk);
  const crown = createOutlinedMesh(new THREE.SphereGeometry(1.5, 10, 8).scale(1, 0.85, 1), appleLeafMat, 0.03, false);
  crown.position.y = 2.4;
  g.add(crown);
  const ap = [];
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4;
    const y = 1.9 + (k % 3) * 0.45;
    ap.push(new THREE.SphereGeometry(0.11, 6, 5).translate(Math.cos(a) * 1.35, y, Math.sin(a) * 1.35));
  }
  const apples = createOutlinedMesh(BufferGeometryUtils.mergeGeometries(ap), appleMat, 0.008, false);
  g.add(apples);
  deciduousFoliageObjects.push(apples); // appels alleen in de herfst
  return g;
}

// Grond van een erfje als vlak in een losse vorm (punten lokaal), over het terrein gelegd
function drapePolygon(toWorld, pts, mat, lift = 0.06) {
  const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
  // in driehoeken van hooguit 1 m, zodat het erfje elke glooiing volgt (anders steekt het gras erdoorheen)
  const geo = new TessellateModifier(1.0, 10).modify(new THREE.ShapeGeometry(shape, 8).toNonIndexed());
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const w = toWorld(pos.getX(i), pos.getY(i));
    pos.setXYZ(i, w.x, getTerrainCoverHeight(w.x, w.z) + lift, w.z);
  }
  geo.computeVertexNormals();
  if (geo.attributes.normal.getY(0) < 0) {
    for (let k = 0; k < pos.count; k += 3) {
      const ax = pos.getX(k + 1), ay = pos.getY(k + 1), az = pos.getZ(k + 1);
      pos.setXYZ(k + 1, pos.getX(k + 2), pos.getY(k + 2), pos.getZ(k + 2));
      pos.setXYZ(k + 2, ax, ay, az);
    }
    geo.computeVertexNormals();
  }
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  scene.add(m);
  return m;
}
// Grindpad langs een lijn (punten lokaal), om de meter over het terrein gelegd
function drapeLane(toWorld, pts, width, mat, lift = 0.07) {
  // vloeiende lijn door de punten (geen knikken), om de 0,8 m
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const n = Math.max(2, Math.ceil(curve.getLength() / 0.8));
  const samples = curve.getSpacedPoints(n).map((v) => [v.x, v.z]);
  const pos = [];
  const idx = [];
  samples.forEach(([x, z], i) => {
    const [px, pz] = samples[Math.max(0, i - 1)];
    const [nx, nz] = samples[Math.min(samples.length - 1, i + 1)];
    const tx = nx - px, tz = nz - pz;
    const tl = Math.hypot(tx, tz) || 1;
    const ox = (-tz / tl) * width / 2, oz = (tx / tl) * width / 2;
    const across = Math.max(2, Math.ceil(width)); // ook dwars om de meter, zodat het pad over een bolling blijft liggen
    for (let k = 0; k <= across; k++) {
      const f = 1 - (2 * k) / across;
      const w = toWorld(x + ox * f, z + oz * f);
      pos.push(w.x, getTerrainCoverHeight(w.x, w.z) + lift, w.z);
    }
    if (i) {
      const a0 = (i - 1) * (across + 1), b0 = i * (across + 1);
      for (let k = 0; k < across; k++) idx.push(a0 + k, a0 + k + 1, b0 + k, b0 + k, a0 + k + 1, b0 + k + 1);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  if (geo.attributes.normal.getY(0) < 0) {
    for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]];
    geo.setIndex(idx);
    geo.computeVertexNormals();
  }
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  scene.add(m);
  return m;
}
// botsrand van een rechthoekig gebouw als rij cirkels (lokaal midden, breedte langs lx, diepte langs lz)
function rectColliders(toWorld, lx, lz, w, d, rot = 0) {
  const r = Math.min(w, d) / 2;
  const long = Math.max(w, d);
  const n = Math.max(1, Math.ceil((long - 2 * r) / (r * 0.9)) + 1);
  const alongX = (w >= d) !== (Math.abs(Math.sin(rot)) > 0.7);
  for (let k = 0; k < n; k++) {
    const t = n === 1 ? 0 : -long / 2 + r + ((long - 2 * r) * k) / (n - 1);
    const p = alongX ? toWorld(lx + t, lz) : toWorld(lx, lz + t);
    hardColliders.push({ x: p.x, z: p.z, r: r * 1.02 });
  }
}

function buildFarm(farmLot) {
  const { x: baseX, z: baseZ, yaw } = farmLot;
  const L = FARM_LAYOUTS[farmLot.variant] ?? FARM_LAYOUTS.corn;
  const pal = L.pal;
  const toWorld = (lx, lz) => {
    const off = localToWorld(lx, lz, yaw);
    return { x: baseX + off.x, z: baseZ + off.z };
  };
  const groundAt = (lx, lz) => {
    const w = toWorld(lx, lz);
    return getTerrainHeight(w.x, w.z);
  };
  const place = (obj, lx, lz, rotOff = 0, y = groundAt(lx, lz)) => {
    const p = toWorld(lx, lz);
    obj.position.set(p.x, y, p.z);
    obj.rotation.y = yaw + rotOff;
    scene.add(obj);
    return p;
  };
  const loose = (obj, lx, lz, rotOff, r, label, pts = 8, dy = 0) => {
    const p = toWorld(lx, lz);
    const y = groundAt(lx, lz) + dy;
    obj.position.set(p.x, y, p.z);
    obj.rotation.y = yaw + rotOff;
    scene.add(obj);
    registerDestructible(obj, p.x, y, p.z, r, 'small', pts, label);
  };

  // 1. Erfjes van grind (alleen onder de gebouwen) en de paden ertussen
  L.gravel.forEach((pts) => drapePolygon(toWorld, pts, yardGravelMat));
  L.lanes.forEach(([pts, w]) => drapeLane(toWorld, pts, w, yardGravelMat, 0.075));
  // splitsing: rond grindvlak, zodat de paden er vloeiend op aansluiten
  (L.junctions || []).forEach(([jx, jz, jr]) => {
    const ring = [];
    for (let k = 0; k < 24; k++) ring.push([jx + Math.cos((k / 24) * Math.PI * 2) * jr, jz + Math.sin((k / 24) * Math.PI * 2) * jr]);
    drapePolygon(toWorld, ring, yardGravelMat, 0.074);
  });

  // 2. Gebouwen: schuur of melkstal, silo's, woonhuis, loodsen, windmolen
  {
    const [bx, bz, br] = L.barn.at;
    if (L.barn.kind === 'dairy') {
      place(createDairyBarn(pal), bx, bz, br);
      rectColliders(toWorld, bx, bz, 22.4, 11.4, br);
    } else {
      place(createGrandBarn(pal), bx, bz, br);
      rectColliders(toWorld, bx - 1.6, bz, 16.0, 10.8, br);
    }
  }
  L.silos.forEach(([lx, lz, r, h]) => {
    const p = place(createGrainSilo(r, h, pal), lx, lz);
    hardColliders.push({ x: p.x, z: p.z, r: r + 0.3 });
  });
  {
    const [kind, hx, hz, hr] = L.house;
    const p = toWorld(hx, hz);
    // woonhuis (places/homes.js): Pinewood Farm het witte boerderijhuis (A), Sunny Acres het rode met zomerkeuken (C)
    placeHome(kind === 'C' ? createFarmhouseC(2) : createFarmhouseA(1), p.x, groundAt(hx, hz), p.z, yaw + hr, getTerrainHeight);
  }
  L.sheds.forEach(([sx, sz, sRot, sLen, sDepth, use]) => {
    place(createOpenShed(sLen, sDepth, pal), sx, sz, sRot);
    rectColliders(toWorld, sx, sz, sLen + 0.4, sDepth, sRot);
    if (use === 'hay') {
      // hooischuur: balen op een stapel onder het dak
      const shed = new THREE.Group();
      [[-2, 0], [0, 0], [2, 0], [-1, 1.3], [1, 1.3]].forEach(([ox, oy]) => {
        const b = createHayBale();
        b.position.set(ox, 0.75 + oy, -0.6);
        shed.add(b);
      });
      place(shed, sx, sz, sRot);
    }
  });
  {
    const [wx, wz] = L.windmill;
    const p = place(createWindmill(), wx, wz, 0.35);
    hardColliders.push({ x: p.x, z: p.z, r: 1.5 });
  }
  if (L.coop) {
    // kippenhok op een eigen plekje onder de appelbomen, zonder hekjes: de kippen scharrelen vrij rond
    const [cx, cz, cr = 0] = L.coop;
    const p = place(createCoop(pal), cx, cz, cr);
    hardColliders.push({ x: p.x, z: p.z, r: 1.9 });
    const straw = [];
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      straw.push([cx + Math.cos(a) * (2.6 + 0.3 * Math.sin(k * 2.3)), cz + Math.sin(a) * (2.3 + 0.3 * Math.cos(k * 1.7))]);
    }
    drapePolygon(toWorld, straw, yardGravelMat, 0.06); // kaal gescharreld plekje rond het hok
  }
  if (L.stand) {
    const [sx, sz] = L.stand;
    const p = place(createFarmStand(pal), sx, sz, 0);
    hardColliders.push({ x: p.x, z: p.z, r: 1.9 });
  }
  (L.trees || []).forEach(([tx, tz]) => {
    const t = createAppleTree();
    t.scale.setScalar(1.6);
    const p = place(t, tx, tz, Math.random() * 6);
    hardColliders.push({ x: p.x, z: p.z, r: 0.5 });
  });
  if (L.orchard) {
    // boomgaard: rijen appelbomen om en om verspringend, vol tot aan de rand; de bomen rijd je omver (zoals jonge bomen)
    const [ox0, ox1, oz0, oz1] = L.orchard;
    const coop = L.coop;
    let row = 0;
    for (let oz = oz0 + 2.2; oz < oz1 - 1; oz += 4.2, row++) {
      for (let ox = ox0 + 2.0 + (row % 2) * 2.0; ox < ox1 - 1; ox += 4.0) {
        if (coop && Math.hypot(ox - coop[0], oz - coop[1]) < 3.8) continue;
        const t = createAppleTree();
        t.scale.setScalar(0.85 + Math.random() * 0.2);
        loose(t, ox + (Math.random() - 0.5) * 0.6, oz + (Math.random() - 0.5) * 0.6, Math.random() * 6, 0.9, 'Apple tree', 10);
      }
    }
    // appelkisten en een ladder tegen een boom
    [[ox0 + 6, oz0 + 0.8, 0.2], [ox0 + 7.2, oz0 + 0.9, -0.3], [ox0 + 14, oz1 - 0.8, 0.1]].forEach(([kx, kz, kr]) => {
      const crate = new THREE.Group();
      const box = createOutlinedMesh(new THREE.BoxGeometry(0.8, 0.45, 0.55), standWoodMat, 0.012, false);
      box.position.y = 0.23;
      crate.add(box);
      const ap = [];
      for (let k = 0; k < 6; k++) ap.push(new THREE.SphereGeometry(0.1, 6, 5).translate(-0.25 + (k % 3) * 0.25, 0.48, -0.12 + Math.floor(k / 3) * 0.24));
      crate.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(ap), appleMat, 0.008, false));
      loose(crate, kx, kz, kr, 0.5, 'Apple crate', 4);
    });
    const ladder = new THREE.Group();
    [-0.25, 0.25].forEach((sx) => {
      const rail = createOutlinedMesh(new THREE.BoxGeometry(0.07, 2.6, 0.07), standWoodMat, 0.008, false);
      rail.position.set(sx, 1.3, 0);
      ladder.add(rail);
    });
    for (let k = 0; k < 6; k++) {
      const rung = createOutlinedMesh(new THREE.BoxGeometry(0.5, 0.05, 0.05), standWoodMat, 0.006, false);
      rung.position.set(0, 0.3 + k * 0.42, 0);
      ladder.add(rung);
    }
    ladder.rotation.x = -0.32;
    const lh = new THREE.Group();
    lh.add(ladder);
    loose(lh, ox0 + 2.0 + 4.0, oz0 + 2.2 + 0.9, 0, 0.5, 'Ladder', 4);
  }
  // vijvers: een natuurlijke vorm (geen ovaal), een modderige oever met een donkere waterlijn, pollen riet met
  // lisdoddes aan de achterkant en opzij (de kant naar de weg open), een paar keien en waterlelies
  L.ponds.forEach(([px, pz, rx, rz], pi) => {
    const y = groundAt(px, pz);
    const shore = (grow, sc = 1) => {
      const pts = [];
      for (let k = 0; k < 40; k++) {
        const a = (k / 40) * Math.PI * 2;
        const r = 1 + 0.12 * Math.sin(3 * a + 1.3 + pi) + 0.07 * Math.sin(5 * a + 0.4) + 0.04 * Math.sin(9 * a);
        pts.push(new THREE.Vector2(Math.cos(a) * (rx * r * sc + grow), -Math.sin(a) * (rz * r * sc + grow)));
      }
      return pts;
    };
    const flat = (shape, mat, dy) => {
      const geo = new THREE.ShapeGeometry(shape, 1);
      geo.rotateX(-Math.PI / 2); // plat met de bovenkant omhoog (y van de vorm wordt -z, daarom -sin in shore)
      const m = new THREE.Mesh(geo, mat);
      m.receiveShadow = true;
      place(m, px, pz, 0, y + dy);
      return m;
    };
    const bank = new THREE.Shape(shore(1.0));
    bank.holes.push(new THREE.Path(shore(0.12)));
    flat(bank, pondRimMat, 0.09);
    const lineShape = new THREE.Shape(shore(0.12));
    lineShape.holes.push(new THREE.Path(shore(0)));
    flat(lineShape, pondEdgeMat, 0.085); // lijn-audit: de waterlijn is zelf de donkere rand
    flat(new THREE.Shape(shore(0.05)), pondMat, 0.05);
    flat(new THREE.Shape(shore(0, 0.55)), pondDeepMat, 0.055); // dieper (donkerder) in het midden
    // waterlelies, twee met een roze bloem
    for (let k = 0; k < 6; k++) {
      const a = k * 1.13 + 0.6;
      const d = 0.45 + (k % 3) * 0.12;
      const lx = px + Math.cos(a) * rx * d;
      const lz = pz - Math.sin(a) * rz * d;
      const pad = new THREE.Mesh(new THREE.CircleGeometry(0.34 + (k % 2) * 0.08, 12, 0.4, Math.PI * 1.75).rotateX(-Math.PI / 2), lilyMat);
      place(pad, lx, lz, a, y + 0.07); // lijn-audit: plat blad op het water
      if (k % 3 === 0) {
        const fl = createOutlinedMesh(new THREE.SphereGeometry(0.12, 8, 6).scale(1, 0.7, 1), lilyFlowerMat, 0.008, false);
        place(fl, lx + 0.05, lz, 0, y + 0.13);
      }
    }
    // rietpollen: groepjes sprieten met lisdoddes, op onregelmatige afstand, niet aan de kant van de weg (+z)
    const blades = [];
    const heads = [];
    const rr = (k) => ((Math.sin(k * 12.9898 + pi * 7.1) * 43758.5453) % 1 + 1) % 1;
    // rietkraag langs de achterkant en de zijkanten: veel pollen op onregelmatige afstand
    const spots = [];
    for (let k = 0; k < 10; k++) spots.push(0.4 + k * 0.27 + rr(k + 40) * 0.15);
    spots.forEach((a, ci) => {
      const r = 1 + 0.12 * Math.sin(3 * a + 1.3 + pi) + 0.07 * Math.sin(5 * a + 0.4);
      const cx = Math.cos(a) * (rx * r + 0.35);
      const cz = -Math.sin(a) * (rz * r + 0.35);
      if (cz > rz * 0.55) return;
      const n = 5 + Math.floor(rr(ci) * 3);
      for (let k = 0; k < n; k++) {
        const h = 0.8 + rr(ci * 9 + k) * 0.9;
        const ox = (rr(ci * 5 + k * 3) - 0.5) * 0.7;
        const oz = (rr(ci * 7 + k * 2) - 0.5) * 0.7;
        const tilt = (rr(ci * 3 + k) - 0.5) * 0.5;
        const b = new THREE.ConeGeometry(0.05, h, 4);
        b.translate(0, h / 2, 0);
        b.rotateZ(tilt);
        b.rotateY(rr(ci + k * 11) * Math.PI);
        b.translate(cx + ox, 0, cz + oz);
        blades.push(b);
        if (k % 3 === 0) {
          const s = new THREE.CylinderGeometry(0.06, 0.06, 0.28, 6);
          s.translate(0, h * 0.82, 0);
          s.rotateZ(tilt);
          s.rotateY(rr(ci + k * 11) * Math.PI);
          s.translate(cx + ox, 0, cz + oz);
          heads.push(s);
        }
      }
    });
    if (blades.length) place(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(blades), reedMat, 0.006, false), px, pz, 0, y + 0.05);
    if (heads.length) place(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(heads), cattailMat, 0.008, false), px, pz, 0, y + 0.05);
    // een paar keien op de oever
    [[0.9, 0.0, 0.42], [2.3, 0.15, 0.3], [-2.0, -0.1, 0.36]].forEach(([a, , s], k) => {
      const r = 1 + 0.12 * Math.sin(3 * a + 1.3 + pi) + 0.07 * Math.sin(5 * a + 0.4);
      const st = createOutlinedMesh(new THREE.IcosahedronGeometry(s, 0).scale(1.2, 0.6, 1), stoneFoundMat, 0.012, false);
      place(st, px + Math.cos(a) * (rx * r + 0.55), pz - Math.sin(a) * (rz * r + 0.55), k, y + 0.12);
    });
  });

  // 3. Moestuin: omgeploegde bedden met rijen kool, sla en peen (instanced)
  if (L.vegGarden) {
    const [vx0, vx1, vz0, vz1] = L.vegGarden;
    drapeStrip(toWorld, vx0, vx1, vz0, vz1, dirtFieldMat, 0.06);
    const geo = new THREE.SphereGeometry(0.32, 7, 5);
    geo.scale(1, 0.7, 1);
    const per = [[], [], []];
    let row = 0;
    for (let rz = vz0 + 1.0; rz <= vz1 - 0.8; rz += 1.6, row++) {
      drapeStrip(toWorld, vx0 + 0.4, vx1 - 0.4, rz - 0.35, rz + 0.35, furrowMat, 0.08);
      for (let lx = vx0 + 0.8; lx <= vx1 - 0.6; lx += 0.9) {
        const w = toWorld(lx, rz + (Math.random() - 0.5) * 0.2);
        per[row % 3].push(new THREE.Matrix4().compose(
          new THREE.Vector3(w.x, getTerrainHeight(w.x, w.z) + 0.16, w.z),
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI),
          new THREE.Vector3().setScalar(0.7 + Math.random() * 0.4)
        ));
      }
    }
    per.forEach((list, i) => addInstanced(geo, vegLeafMats[i], list));
  }
  // Hooiland: gemaaid gras in banen met ronde balen (omver te rijden)
  if (L.hayMeadow) {
    const [hx0, hx1, hz0, hz1] = L.hayMeadow;
    drapeStrip(toWorld, hx0, hx1, hz0, hz1, hayGrassMat, 0.05);
    for (let rz = hz0 + 1.5; rz < hz1 - 1; rz += 3.0) drapeStrip(toWorld, hx0 + 0.6, hx1 - 0.6, rz - 0.4, rz + 0.4, hayRowMat, 0.07);
    for (let k = 0; k < 7; k++) {
      const lx = THREE.MathUtils.lerp(hx0 + 3, hx1 - 3, (k + 0.5) / 7) + (Math.random() - 0.5) * 2;
      const lz = THREE.MathUtils.lerp(hz0 + 3, hz1 - 3, Math.random());
      loose(createHayBale(), lx, lz, Math.random() * Math.PI, 0.8, 'Hay bale', 8, 0.64);
    }
  }

  // Pompoenveld: omgeploegde grond met rijen ranken; de pompoenen zelf legt autumn.js op de rijen
  let pumpkinRows = null;
  if (L.pumpkinPatch) {
    const [px0, px1, pz0, pz1] = L.pumpkinPatch;
    drapeStrip(toWorld, px0, px1, pz0, pz1, dirtFieldMat, 0.06);
    pumpkinRows = [];
    const leafMat = registerSeasonalMat(0x4f8a3c, 0xe4ecf4);
    const leafGeo = new THREE.SphereGeometry(0.45, 7, 5);
    leafGeo.scale(1.3, 0.35, 1.0);
    const leaves = [];
    for (let rz = pz0 + 1.0; rz <= pz1 - 0.8; rz += 2.1) {
      pumpkinRows.push([px0, px1, rz]);
      drapeStrip(toWorld, px0 + 0.2, px1 - 0.2, rz - 0.45, rz + 0.45, furrowMat, 0.08);
      for (let lx = px0 + 0.4; lx <= px1 - 0.3; lx += 0.55) {
        const w = toWorld(lx, rz + (Math.random() - 0.5) * 0.7);
        const m = new THREE.Matrix4().compose(
          new THREE.Vector3(w.x, getTerrainHeight(w.x, w.z) + 0.14, w.z),
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI),
          new THREE.Vector3().setScalar(0.7 + Math.random() * 0.5)
        );
        leaves.push(m);
      }
    }
    addInstanced(leafGeo, leafMat, leaves);
  }
  // Hooiwagen langs de oprit met pompoenen erop (pompoenen alleen in de herfst, via autumn.js)
  const pumpkinExtras = [];
  if (L.wagon) {
    const [wx, wz] = L.wagon;
    const woodMat = makeToonMat(0x8a5a36);
    const woodDark = makeToonMat(0x5e3a22);
    const w = toWorld(wx, wz);
    const wy = getTerrainHeight(w.x, w.z);
    const wagon = new THREE.Group();
    const bed = createOutlinedMesh(new THREE.BoxGeometry(1.7, 0.18, 3.0), woodMat, 0.02, false);
    bed.position.y = 0.85;
    wagon.add(bed);
    [[-0.85, 0], [0.85, 0]].forEach(([sx]) => {
      const side = createOutlinedMesh(new THREE.BoxGeometry(0.08, 0.35, 3.0), woodDark, 0.012, false);
      side.position.set(sx, 1.1, 0);
      wagon.add(side);
    });
    [[-0.95, 1.0], [0.95, 1.0], [-0.95, -1.0], [0.95, -1.0]].forEach(([ox, oz]) => {
      const wheel = createOutlinedMesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 12), woodDark, 0.015, false);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(ox, 0.42, oz);
      wagon.add(wheel);
    });
    const pole = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.6), woodDark), 0.016);
    pole.position.set(0, 0.7, 2.2);
    pole.rotation.x = 0.25;
    wagon.add(pole);
    // een hooibaal op de wagen (het hele jaar)
    const bale = createHayBale();
    bale.position.set(0, 1.62, -0.7);
    bale.rotation.y = Math.PI / 2;
    wagon.add(bale);
    wagon.position.set(w.x, wy, w.z);
    wagon.rotation.y = yaw + 0.08;
    scene.add(wagon);
    registerDestructible(wagon, w.x, wy, w.z, 1.4, 'small', 6, 'Wagon');
    for (let j = 0; j < 2; j++) {
      const oz = 0.4 + j * 0.8;
      const q = toWorld(wx, wz + oz);
      pumpkinExtras.push({ x: q.x, z: q.z, y: wy + 0.94, scale: 0.8 + Math.random() * 0.25, hitR: 1.4 + oz });
    }
  }
  const scarecrows = L.pumpkinPatch
    ? [...L.scarecrows, [(L.pumpkinPatch[0] + L.pumpkinPatch[1]) / 2 + 2.0, (L.pumpkinPatch[2] + L.pumpkinPatch[3]) / 2]]
    : L.scarecrows;
  farmDecor[farmLot.name] = { lot: farmLot, scarecrows, pumpkinRows, pumpkinExtras };

  // 4. Sloopbare hekken langs de oprit (niet waar een wei zelf aan de oprit grenst) en het hekje van het gazon
  const drivewayLen = farmLot.dist - 5.0;
  for (let fz = 8.5; fz < drivewayLen - 2; fz += 5.0) {
    [-1, 1].forEach((side) => {
      if (L.noDriveFence.includes(side)) return;
      const w = toWorld(side * 5.4, fz);
      const wy = getTerrainHeight(w.x, w.z);
      const fence = createWoodenFenceSection(4.4);
      fence.position.set(w.x, wy, w.z);
      fence.rotation.y = yaw + Math.PI * 0.5;
      scene.add(fence);
      registerDestructible(fence, w.x, wy + 0.5, w.z, 1.4, 'small', 12, 'Farm gate');
    });
  }

  // 5. Sloopbare hooibalen bij de schuur
  L.hay.forEach(([lx, lz, extraY]) => {
    loose(createHayBale(), lx, lz, (Math.random() - 0.5) * 0.35, 0.8, 'Hay bale', 8, 0.64 + extraY);
  });

  // 6. Akkers (oogst-minigame: alle akkers van de boerderij)
  L.fields.forEach(([crop, x0, x1, z0, z1]) => {
    buildCropField(baseX, farmLot.y, baseZ, yaw, (x0 + x1) * 0.5, (z0 + z1) * 0.5, x1 - x0, z1 - z0, crop, farmLot.name);
  });

  // 7. Omheinde weides met koeien en een drinkbak; een hekje langs het gazon van het huis
  const fenceAlong = (x1, z1, x2, z2, label = 'Pasture fence') => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const n = Math.max(1, Math.round(len / 4.4));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const lx = x1 + (x2 - x1) * t;
      const lz = z1 + (z2 - z1) * t;
      const w = toWorld(lx, lz);
      const wy = getTerrainHeight(w.x, w.z);
      const fence = createWoodenFenceSection(len / n);
      fence.position.set(w.x, wy, w.z);
      fence.rotation.y = yaw + Math.atan2(-(z2 - z1), x2 - x1);
      scene.add(fence);
      registerDestructible(fence, w.x, wy + 0.5, w.z, 1.4, 'small', 12, label);
    }
  };
  if (L.picket.length) fenceAlong(L.picket[0][0], L.picket[0][1], L.picket[1][0], L.picket[1][1], 'Fence');
  L.pastures.forEach(({ rect: [pMinX, pMaxX, pMinZ, pMaxZ], cows: nCows, trough: [tx, tz] }) => {
    fenceAlong(pMinX, pMaxZ, pMaxX, pMaxZ);
    fenceAlong(pMinX, pMinZ, pMaxX, pMinZ);
    fenceAlong(pMinX, pMinZ, pMinX, pMaxZ);
    fenceAlong(pMaxX, pMinZ, pMaxX, pMaxZ);
    for (let c = 0; c < nCows; c++) {
      const lx = THREE.MathUtils.lerp(pMinX + 3, pMaxX - 3, (c + 0.5) / nCows) + (Math.random() - 0.5) * 2;
      const lz = THREE.MathUtils.lerp(pMinZ + 3, pMaxZ - 3, Math.random());
      const w = toWorld(lx, lz);
      const cow = createCow();
      cow.position.set(w.x, getTerrainHeight(w.x, w.z), w.z);
      cow.rotation.y = Math.random() * Math.PI * 2;
      scene.add(cow);
      markDynamic(cow); // beweegt (zie core/static.js)
      const collider = { x: w.x, z: w.z, r: 1.35 }; // geen harde botsrand: koeien zijn aan te rijden (hitCows)
      cows.push({
        mesh: cow, collider, lx, lz, tx: lx, tz: lz, toWorld, yaw,
        bounds: { minX: pMinX + 2.5, maxX: pMaxX - 2.5, minZ: pMinZ + 2.5, maxZ: pMaxZ - 2.5 },
        avoid: { x: tx, z: tz }, // om de drinkbak heen
        idle: Math.random() * 4, phase: Math.random() * 10, speed: 0
      });
    }
    const tr = toWorld(tx, tz);
    const trough = createWaterTrough();
    trough.position.set(tr.x, getTerrainHeight(tr.x, tr.z), tr.z);
    trough.rotation.y = yaw;
    scene.add(trough);
    hardColliders.push({ x: tr.x, z: tr.z, r: 1.2 });
  });

  // 8. Achter Pinewood Farm loopt het bosvlak van het tuincentrum door (zie garden-center.js)
}

// Een laag die het terrein volgt (grindpad, stopstrook), van x0..x1 en z0..z1 in lokale coördinaten
function drapeStrip(toWorld, x0, x1, z0, z1, mat, lift = 0.05) {
  const nx = Math.max(1, Math.ceil(x1 - x0));
  const nz = Math.max(1, Math.ceil(z1 - z0));
  const pos = [];
  const idx = [];
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const p = toWorld(x0 + ((x1 - x0) * i) / nx, z0 + ((z1 - z0) * j) / nz);
      pos.push(p.x, getTerrainCoverHeight(p.x, p.z) + lift, p.z);
    }
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const b = a + nx + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // zorg dat de bovenkant naar boven wijst (de draairichting hangt af van de stand van het perceel)
  if (geo.attributes.normal.getY(0) < 0) {
    for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]];
    geo.setIndex(idx);
    geo.computeVertexNormals();
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

const cows = [];
// Koe op een helling: hoogte uit het midden onder het lijf en meekantelen (voor/achter en links/rechts)
function alignCow(c) {
  const p = c.mesh.position;
  const yaw = c.mesh.rotation.y;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const hF = getTerrainHeight(p.x + fx * 0.85, p.z + fz * 0.85);
  const hB = getTerrainHeight(p.x - fx * 0.85, p.z - fz * 0.85);
  const hR = getTerrainHeight(p.x + fz * 0.35, p.z - fx * 0.35);
  const hL = getTerrainHeight(p.x - fz * 0.35, p.z + fx * 0.35);
  p.y = (hF + hB + hL + hR) * 0.25;
  c.mesh.rotation.order = 'YXZ';
  c.mesh.rotation.x = THREE.MathUtils.clamp(-Math.atan2(hF - hB, 1.7), -0.4, 0.4);
  c.mesh.rotation.z = THREE.MathUtils.clamp(Math.atan2(hR - hL, 0.7), -0.3, 0.3);
}
ruralLots.filter((l) => l.type === 'farm').forEach(buildFarm);
cows.forEach(alignCow);

// Sunny Acres ligt in een open landschap met bos achter en opzij: bosvlakken met open plekken, die vlak bij
// de boerderij uitdunnen; de kant van de weg blijft open
{
  const farm = ruralLots.find((l) => l.name === 'SUNNY ACRES');
  if (farm) {
    // de hoek links achter (de oude wei) wordt weer bos, tot een grillige rand bij het hooiland, de windmolen en het huis
    const backCorner = { minLX: -farm.flatBox.maxLX - 20, maxLX: -9.0, minLZ: farm.flatBox.minLZ - 20, maxLZ: -19.0 };
    const blocked = (x, z) => {
      const inCorner = lotBoxDist(farm, x, z, backCorner) === 0 && lotBoxDist(farm, x, z, { minLX: -60, maxLX: backCorner.maxLX - edgeWobble(x, z, 1.5, 4), minLZ: -70, maxLZ: backCorner.maxLZ - edgeWobble(x, z, 1.5, 4) }) === 0;
      if (!inCorner && lotBoxDist(farm, x, z, farm.flatBox) < edgeWobble(x, z, 4)) return true;
      const [, lz] = lotLocal(farm, x, z);
      if (lz > farm.flatBox.maxLZ - 2) return true; // de wegkant open
      return ruralLots.some((o) => o !== farm && (o.flatBox ? lotBoxDist(o, x, z, o.flatBox) < edgeWobble(x, z, 6) : Math.hypot(o.x - x, o.z - z) < 14));
    };
    const edgeDist = (x, z) => {
      if (lotBoxDist(farm, x, z, backCorner) > 0) return lotBoxDist(farm, x, z);
      const [lx, lz] = lotLocal(farm, x, z);
      return Math.max(0, Math.min(backCorner.maxLX - lx, backCorner.maxLZ - lz)); // in de hoek: dicht bos, dunner naar de rand
    };
    [[0, -78, 46, 41, 0.6, 14, 0], [-70, -20, 36, 42, 0.5, 14, 0], [72, -24, 36, 43, 0.55, 14, 0], [-26, -34, 28, 44, 1.0, 5, 1.0, 2.3]].forEach(([lx, lz, r, seed, coverage, edgeWidth, minCharacter, coreGap = 3.0]) => {
      const c = Math.cos(farm.yaw);
      const s = Math.sin(farm.yaw);
      plantForestPatch({
        cx: farm.x + lx * c + lz * s, cz: farm.z - lx * s + lz * c, r, seed, coverage,
        coreGap, edgeGap: 5.2, blocked, edgeDist, edgeWidth, minCharacter
      });
    });
  }
}

// Aanrijden van een koe (zwaar: ze wankelt, de auto remt flink af; langzaam ertegenaan duwt de auto terug)
export function hitCows(x, z, r, velX, velZ, vehicleKg) {
  const out = { brake: 1, pushX: 0, pushZ: 0, hit: null };
  const speed = Math.hypot(velX, velZ);
  for (const c of cows) {
    const p = c.mesh.position;
    const dx = p.x - x;
    const dz = p.z - z;
    const reach = r + c.collider.r;
    if (c.knock) {
      shoveKnocked(c, dx, dz, reach, velX, velZ, out); // een wankelende koe blijft massief
      continue;
    }
    if (dx * dx + dz * dz > reach * reach) continue;
    const dist = Math.hypot(dx, dz) || 0.001;
    if (speed > 2.5) {
      out.brake *= startKnock(c, ANIMAL_MASS.cow, velX, velZ, vehicleKg, KNOCK_STYLE.cow);
      out.hit = 'Cow';
    }
    // een koe geeft niet mee: de auto wordt teruggeduwd
    const overlap = reach - dist;
    out.pushX -= (dx / dist) * overlap;
    out.pushZ -= (dz / dist) * overlap;
  }
  return out;
}

// Koeien grazen, lopen rustig rond in hun wei en lopen weg als je te dichtbij komt
export function updateCows(px, pz, dt, elapsed) {
  for (const c of cows) {
    const pos = c.mesh.position;
    const distPlayer = Math.hypot(px - pos.x, pz - pos.z);
    // ver weg staat de koe stil: three.js slaat haar dan elk beeld over (zie core/static.js)
    c.mesh.matrixWorldAutoUpdate = distPlayer <= 160;
    c.mesh.visible = distPlayer <= 220; // verder weg niet tekenen
    if (distPlayer > 160) continue;
    const b = c.bounds;
    if (c.knock) {
      if (updateKnock(c, c.mesh, dt)) {
        // de koe schopt met de achterpoten en schudt met de kop
        const kick = Math.sin(c.knock.age * 18);
        c.mesh.userData.legs.forEach((leg, i) => { leg.rotation.x = i >= 2 ? Math.max(0, kick) * 0.9 : 0; });
        c.mesh.userData.head.position.y = 1.35 + Math.sin(c.knock.age * 20) * 0.08;
        continue;
      }
      // weer overeind: terug naar lokale coördinaten en wegrennen, binnen de wei
      const o = c.toWorld(0, 0);
      const ax = c.toWorld(1, 0);
      const ux = ax.x - o.x;
      const uz = ax.z - o.z;
      const rx = pos.x - o.x;
      const rz = pos.z - o.z;
      c.lx = rx * ux + rz * uz;
      c.lz = -rx * uz + rz * ux;
      const away = Math.atan2(pos.x - px, pos.z - pz) - c.yaw;
      c.tx = THREE.MathUtils.clamp(c.lx + Math.sin(away) * 10, b.minX, b.maxX);
      c.tz = THREE.MathUtils.clamp(c.lz + Math.cos(away) * 10, b.minZ, b.maxZ);
      c.speed = 3.6; // wegdraven
      c.collider.x = pos.x;
      c.collider.z = pos.z;
    }
    if (threatDist(distPlayer) < 10 + threat.loud * 0.5 && c.speed < 2) {
      c.restT = 0;
      // Schrikken: doel aan de andere kant van de wei kiezen
      const away = Math.atan2(pos.x - px, pos.z - pz) - c.yaw;
      c.tx = THREE.MathUtils.clamp(c.lx + Math.sin(away) * 9, b.minX, b.maxX);
      c.tz = THREE.MathUtils.clamp(c.lz + Math.cos(away) * 9, b.minZ, b.maxZ);
      c.idle = 0;
      c.speed = 2.6;
    }
    const dx = c.tx - c.lx;
    const dz = c.tz - c.lz;
    const d = Math.hypot(dx, dz);
    if (d < 0.3) {
      c.speed = 0;
      c.idle -= dt;
      // Grazen: kop gaat op en neer (liggend niet: dan herkauwt ze met de kop omhoog)
      c.mesh.userData.head.position.y = 1.35 - (Math.sin(elapsed * 1.4 + c.phase) * 0.5 + 0.5) * 0.45 * (1 - (c.lie || 0));
      c.mesh.userData.legObjs.forEach((l) => {
        l.pivot.rotation.x *= 1 - Math.min(1, dt * 6);
        l.knee.rotation.x *= 1 - Math.min(1, dt * 6);
        if (l.stifle) l.stifle.rotation.x *= 1 - Math.min(1, dt * 6);
        if (l.elbow) l.elbow.rotation.x *= 1 - Math.min(1, dt * 6);
      });
      if (c.idle <= 0 && !(c.restT > 0) && Math.random() < 0.3) {
        // een tijdje gaan liggen en herkauwen
        c.restT = 20 + Math.random() * 25;
        c.idle = c.restT;
      } else if (c.idle <= 0) {
        for (let tries = 0; tries < 6; tries++) {
          const nx = THREE.MathUtils.lerp(b.minX, b.maxX, Math.random());
          const nz = THREE.MathUtils.lerp(b.minZ, b.maxZ, Math.random());
          if (Math.hypot(nx - c.avoid.x, nz - c.avoid.z) < 4) continue;
          c.tx = nx;
          c.tz = nz;
          break;
        }
        c.speed = 0.9;
        c.idle = 3 + Math.random() * 6;
      }
    } else {
      const step = Math.min(d, (c.speed || 0.9) * dt);
      c.lx += (dx / d) * step;
      c.lz += (dz / d) * step;
      const w = c.toWorld(c.lx, c.lz);
      pos.set(w.x, getTerrainHeight(w.x, w.z), w.z);
      // Lopen in de richting van het doel (lokale assen -> wereldhoek)
      const targetRot = c.yaw + Math.atan2(dx, dz);
      let diff = targetRot - c.mesh.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      c.mesh.rotation.y += diff * Math.min(1, dt * 3);
      // stappen in vier tellen (linksachter, linksvoor, rechtsachter, rechtsvoor) met buigende knieen; rennen
      // is een logge handgalop in drie tellen met een schommelend, verend lijf
      const run = c.speed > 1.5;
      const rate = run ? 7 : 4.5;
      const gait = run ? GAITS.canter : GAITS.walk;
      c.mesh.userData.legObjs.forEach((l, i) => {
        const ph = elapsed * rate + c.phase + gait[i] * Math.PI * 2;
        l.pivot.rotation.x = -Math.sin(ph) * (run ? 0.5 : 0.3);
        l.knee.rotation.x = l.front ? 0.04 + Math.max(0, Math.cos(ph)) * (run ? 0.65 : 0.4) : -(0.04 + Math.max(0, Math.cos(ph)) * (run ? 0.5 : 0.3));
      });
      syncStifles(c.mesh.userData.legObjs);
      c.mesh.userData.head.position.y = 1.35;
      c.collider.x = w.x;
      c.collider.z = w.z;
      alignCow(c);
      if (run) {
        pos.y += (0.5 + 0.5 * Math.sin(elapsed * rate + c.phase + 1.2)) * 0.12;
        c.mesh.rotation.x += Math.sin(elapsed * rate + c.phase + 0.4) * 0.07;
      }
      c.baseY = pos.y;
      if (c.speed > 1.5 && d < 1) c.speed = 0.9;
    }
    // liggen: poten onder het lijf, lijf op de grond, iets op de zij, rustig ademen en herkauwen
    if (c.restT > 0) c.restT -= dt;
    const wantLie = c.restT > 0 && c.speed === 0 ? 1 : 0;
    c.lie = THREE.MathUtils.clamp((c.lie || 0) + (wantLie ? 0.6 : -3) * dt, 0, 1);
    const head = c.mesh.userData.head;
    if (c.lie > 0) {
      const k = c.lie * c.lie * (3 - 2 * c.lie);
      if (c.baseY === undefined) c.baseY = pos.y;
      foldLegs(c.mesh.userData.legObjs, k);
      pos.y = c.baseY - (c.mesh.userData.lieDrop * c.mesh.scale.y - Math.sin(elapsed * 1.5 + c.phase) * 0.01) * k;
      c.mesh.rotation.z = (c.phase % 2 > 1 ? 0.08 : -0.08) * k;
      head.rotation.y = Math.sin(elapsed * 2.2 + c.phase) * 0.06 * k;
    } else if (head.rotation.y !== 0) head.rotation.y = 0;
  }
}

// Kaart: gebouwen krijgen hun soort mee (zie map-tags.js)
function createGrandBarn(...args) { return tagMap(createGrandBarn__build(...args), 'farm'); }
function createGrainSilo(...args) { return tagMap(createGrainSilo__build(...args), 'farm'); }
function createWindmill(...args) { return tagMap(createWindmill__build(...args), 'farm'); }
function createOpenShed(...args) { return tagMap(createOpenShed__build(...args), 'farm'); }
function createDairyBarn(...args) { return tagMap(createDairyBarn__build(...args), 'farm'); }
function createCoop(...args) { return tagMap(createCoop__build(...args), 'farm'); }
function createFarmStand(...args) { return tagMap(createFarmStand__build(...args), 'farm'); }
function createAppleTree() { return createAppleTree__build(); }
