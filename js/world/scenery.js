import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, markMutable, createMergedToonProp, outlineMat } from '../core/scene-setup.js';
import {
  WATER_LEVEL, getClosestNetworkRoad, lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, valleyCurve, getValleyBaseElev, getValleyBridgeAtU
} from './roads.js';
import { getLakeShoreRadius, SANDBAR_ISLAND, getDistToRivers, ruralLots, driveways } from './water-lots.js';
import { hardColliders, registerDestructible, destructibles } from '../physics/demolition.js';
import { createPineFast, createShrubFast } from './props.js';
import { getTerrainHeight } from './terrain.js';
import { tagMap } from '../core/map-tags.js';
import { markDynamic } from '../core/static.js';
import { declareScale } from '../core/scale.js';
import { signCanvas, signTexture, fitLines, wrapWords } from '../core/sign-text.js';
import { clearPaths } from '../places/town-kit.js';

// Tekst op borden: altijd net vóór het bord tekenen (geen flikkeren/wegvallen op afstand)
// Borden: echte sRGB-kleuren en geen filmische tonemapping, zodat rood rood blijft en tekst scherp is
const SIGN_MAT_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };
// =========================================================
// GROENE WEGBORDEN, STEIGER, VUURTOREN, LICHTSTRAAL & RIET
// =========================================================
function sampleCurvePoint(curve, elevFn, bridgeFn, u) {
  const pt = curve.getPointAt(u);
  const tan = curve.getTangentAt(u);
  const len2D = Math.hypot(tan.x, tan.z) || 1;
  const tx = tan.x / len2D;
  const tz = tan.z / len2D;
  const bInfo = bridgeFn ? bridgeFn(u) : { archY: 0 };
  return { x: pt.x, y: elevFn(u) + (bInfo.archY || 0), z: pt.z, tx, tz, nx: -tz, nz: tx };
}

// Wegwijzers hebben één vaste maat; past de naam niet op één regel, dan gaat hij per woord over meer regels
// (en pas als één woord te lang is, wordt de letter kleiner)
const ROAD_SIGN_W = 2.0;
const ROAD_SIGN_H = 1.0;
const ROAD_SIGN_TEXT_W = 1.62; // ruimte voor tekst binnen de witte rand, in meters
function makeSignCanvasTexture(lines, faceW, faceH, bg) {
  // zelfde verhouding als het bordvlak; tekst past altijd binnen de witte rand
  const canvas = signCanvas(faceW, faceH, 512);
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const lw = Math.round(H * 0.06);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = lw;
  ctx.strokeRect(lw * 0.5, lw * 0.5, W - lw, H - lw);
  ctx.fillStyle = '#ffffff';
  const inset = lw * 1.5;
  // alleen afbreken als de naam op één regel niet minstens ~0,15 m hoog kan
  const name = wrapWords(lines[0], ROAD_SIGN_TEXT_W, 0.15, 800);
  const rows = [...name, ...lines.slice(1)];
  const sizes = rows.map((r, i) => (i < name.length ? 1 : 0.72));
  const opts = rows.map((r, i) => ({ weight: 800, role: i < name.length ? 'name' : 'sub' }));
  fitLines(ctx, rows, inset, inset, W - inset * 2, H - inset * 2, sizes, opts);
  return signTexture(canvas);
}

const signPostMat = makeToonMat(0x3a3f33);
// Kleur van een wegwijzer volgt wat er staat (naar Amerikaans voorbeeld; regels in CLAUDE.md):
// route = groen: wegen, plaatsen en richting (welkom, wegnamen, bruggen, de zagerij als bedrijventerrein)
// attraction = bruin: recreatie en uitjes (kermis, meer en lodge, rondvluchten, boerderijen, uitkijkpunten, strand)
// service = blauw: voorzieningen (motel, politie, winkelcentrum, school; later bv. tankstation, ziekenhuis)
export const ROAD_SIGN_KINDS = {
  route: { bg: '#1f6b3a', hex: 0x1f6b3a },
  attraction: { bg: '#6e4a2c', hex: 0x6e4a2c },
  service: { bg: '#1f4d8c', hex: 0x1f4d8c }
};
const signBackingMats = Object.fromEntries(Object.entries(ROAD_SIGN_KINDS).map(([k, v]) => [k, makeToonMat(v.hex)]));
export const roadSigns = []; // { lines, kind, x, z, shifted } (voor de bordtest)

// Wegwijzers komen op een vaste afstand van de weg: de rand van het bord die het dichtst bij de weg is, staat
// ROAD_SIGN_GAP m van de rand van het asfalt. Staat daar iets (hek, gebouw, oprit, een andere weg), dan schuift
// het bord langs de weg op tot het vrij staat. Daarom worden de borden pas geplaatst als de wereld er staat
// (placeRoadSigns, vanuit main.js); createRoadSign geeft alleen de gewenste plek op.
export const ROAD_SIGN_GAP = 1.5;
const pendingRoadSigns = [];
export function createRoadSign(x, z, baseY, yaw, lines, kind) {
  if (!ROAD_SIGN_KINDS[kind]) throw new Error(`wegwijzer ${lines[0]}: soort ontbreekt of onbekend (${kind}); kies route, attraction of service`);
  pendingRoadSigns.push({ x, z, yaw, lines, kind });
}

// Vrij-controle voor iets dat los in het landschap wordt neergezet (wegwijzers, brandkranen): een index van alles wat
// boven de grond uitsteekt (geen terrein, water of wegdek; wild bos telt niet, dat wordt eromheen weggehaald).
// hits(x, y, z): staat dit punt in iets? onRoadOrDriveway(x, z, gap, pad): ligt het op of te dicht bij een weg of oprit?
export function buildObstacleIndex() {
  scene.updateMatrixWorld(true);
  const wild = new Set(destructibles.filter((d) => (d.kind === 'tree' || d.kind === 'shrub') && !d.planted && d.mesh).map((d) => d.mesh));
  const obstacles = [];
  const visit = (o, skip) => {
    if (wild.has(o)) return;
    if (o.isMesh && !o.isInstancedMesh && o.visible && !skip) {
      const g = o.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      if (!g.boundingBox) g.computeBoundingBox();
      const r = g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis();
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (r < 18 && !(m && m.transparent && m.opacity < 0.5) && !(m && m.side === THREE.BackSide)) {
        obstacles.push({ o, c: g.boundingSphere.center.clone().applyMatrix4(o.matrixWorld), r, inv: new THREE.Matrix4().copy(o.matrixWorld).invert() });
      }
    }
    o.children.forEach((c) => visit(c, skip || !o.visible));
  };
  visit(scene, false);
  const tmp = new THREE.Vector3();
  return {
    near(x, z, reach) { return obstacles.filter((ob) => Math.hypot(ob.c.x - x, ob.c.z - z) < ob.r + reach); },
    hits(x, y, z, list = obstacles) {
      for (const ob of list) {
        tmp.set(x, y, z).applyMatrix4(ob.inv);
        if (ob.o.geometry.boundingBox.containsPoint(tmp)) return true;
      }
      return false;
    },
    onRoadOrDriveway(x, z, gap, pad) {
      if (getClosestNetworkRoad(x, z).marginDist < gap) return true;
      for (const dw of driveways) {
        const l2 = (dw.x2 - dw.x1) ** 2 + (dw.z2 - dw.z1) ** 2;
        if (l2 <= 0) continue;
        const t = THREE.MathUtils.clamp(((x - dw.x1) * (dw.x2 - dw.x1) + (z - dw.z1) * (dw.z2 - dw.z1)) / l2, 0, 1);
        if (Math.hypot(x - (dw.x1 + t * (dw.x2 - dw.x1)), z - (dw.z1 + t * (dw.z2 - dw.z1))) < dw.halfWidth + pad) return true;
      }
      return false;
    }
  };
}

export function placeRoadSigns() {
  const idx = buildObstacleIndex();
  const blockedAt = (x, z, yaw, groundY) => {
    // punten over het bord (breed, met palen) en een strookje ervoor en erachter, op drie hoogtes
    const ax = Math.cos(yaw);
    const az = -Math.sin(yaw);
    const near = idx.near(x, z, 2);
    for (let i = -4; i <= 4; i++) {
      for (const d of [-0.35, 0, 0.35]) {
        for (const h of [0.4, 1.2, 2.2]) {
          const px = x + ax * (i / 4) * (ROAD_SIGN_W / 2 + 0.15) + Math.sin(yaw) * d;
          const pz = z + az * (i / 4) * (ROAD_SIGN_W / 2 + 0.15) + Math.cos(yaw) * d;
          if (idx.hits(px, groundY + h, pz, near)) return true;
        }
      }
    }
    // geen oprit en geen (andere) weg onder het bord
    for (let i = -1; i <= 1; i++) {
      if (idx.onRoadOrDriveway(x + ax * i * (ROAD_SIGN_W / 2), z + az * i * (ROAD_SIGN_W / 2), ROAD_SIGN_GAP - 0.1, 0.8)) return true;
    }
    return false;
  };
  // de plek op vaste afstand van de weg, aan dezelfde kant als (x, z)
  const snap = (x, z, yaw) => {
    const rs = getClosestNetworkRoad(x, z);
    if (!rs.sample) return null;
    const s = rs.sample;
    let nx = x - s.x;
    let nz = z - s.z;
    const l = Math.hypot(nx, nz) || 1;
    nx /= l;
    nz /= l;
    const reach = (ROAD_SIGN_W / 2) * Math.abs(Math.cos(yaw) * nx - Math.sin(yaw) * nz) + 0.15; // hoe ver het bord naar de weg toe steekt
    const d = s.halfWidth + ROAD_SIGN_GAP + reach;
    return { x: s.x + nx * d, z: s.z + nz * d, tx: -nz, tz: nx };
  };
  pendingRoadSigns.forEach((p) => {
    const first = snap(p.x, p.z, p.yaw) || { x: p.x, z: p.z, tx: 1, tz: 0 };
    let spot = first;
    let shifted = 0;
    // langs de weg schuiven: 0, +1,5, -1,5, +3, -3 ... tot 18 m
    for (let k = 0; k <= 24; k++) {
      const off = k === 0 ? 0 : Math.ceil(k / 2) * 1.5 * (k % 2 ? 1 : -1);
      const c = off === 0 ? first : snap(first.x + first.tx * off, first.z + first.tz * off, p.yaw);
      if (!c) continue;
      if (!blockedAt(c.x, c.z, p.yaw, getTerrainHeight(c.x, c.z))) {
        spot = c;
        shifted = off;
        break;
      }
      if (k === 24) shifted = NaN; // nergens vrij: laat de test het melden
    }
    roadSigns.push({ lines: p.lines, kind: p.kind, x: spot.x, z: spot.z, shifted });
    buildRoadSign(spot.x, spot.z, getTerrainHeight(spot.x, spot.z), p.yaw, p.lines, p.kind);
  });
  pendingRoadSigns.length = 0;
}

function buildRoadSign(x, z, baseY, yaw, lines, kind) {
  const g = new THREE.Group();
  const panelW = ROAD_SIGN_W;
  const panelH = ROAD_SIGN_H;
  const tex = makeSignCanvasTexture(lines, panelW - 0.12, panelH - 0.12, ROAD_SIGN_KINDS[kind].bg);
  const panelMat = new THREE.MeshBasicMaterial({ map: tex, ...SIGN_MAT_OPTS });

  const panelBack = createOutlinedMesh(new THREE.BoxGeometry(panelW, panelH, 0.06), signBackingMats[kind], 0.025, false);
  panelBack.position.set(0, 2.1, 0.02);
  g.add(panelBack);

  const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(panelW - 0.12, panelH - 0.12), panelMat);
  frontFace.position.set(0, 2.1, 0.052);
  g.add(frontFace);

  const backFace = new THREE.Mesh(new THREE.PlaneGeometry(panelW - 0.12, panelH - 0.12), panelMat);
  backFace.position.set(0, 2.1, -0.012);
  backFace.rotation.y = Math.PI;
  g.add(backFace);

  // twee palen langs de zijkanten (niet midden achter het bord: van achteren zou de paal door de tekst lopen)
  [-1, 1].forEach((side) => {
    const post = createOutlinedMesh(new THREE.CylinderGeometry(0.065, 0.085, 2.65, 6), signPostMat, 0.02, false);
    post.position.set(side * (panelW / 2 + 0.02), 1.325, 0.02);
    g.add(post);
  });

  g.position.set(x, baseY, z);
  g.rotation.y = yaw;
  scene.add(g);
  registerDestructible(g, x, baseY, z, Math.max(0.55, panelW * 0.5), 'small', 15, 'Road sign'); // palen staan aan de randen
  // voor en achter het bord geen wilde bomen of struiken (anders kan het bos de tekst verstoppen)
  [-1, 1].forEach((side) => clearPaths.push({ x: x + Math.sin(yaw) * side * 3, z: z + Math.cos(yaw) * side * 3, r: Math.max(3, panelW * 0.5 + 1.5) }));
}

function buildRoadSigns() {
  const entering = sampleCurvePoint(lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, 0.415);
  const enterOutSign = entering.x * entering.nx + entering.z * entering.nz >= 0 ? 1 : -1;
  createRoadSign(
    entering.x + entering.nx * enterOutSign * 6.8,
    entering.z + entering.nz * enterOutSign * 6.8,
    getTerrainHeight(entering.x + entering.nx * enterOutSign * 6.8, entering.z + entering.nz * enterOutSign * 6.8),
    Math.atan2(entering.tx, entering.tz),
    ['PINEWOOD', 'Welcome!'],
    'route'
  );

  const leaving = sampleCurvePoint(lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, 0.585);
  const leaveOutSign = leaving.x * leaving.nx + leaving.z * leaving.nz >= 0 ? 1 : -1;
  createRoadSign(
    leaving.x + leaving.nx * leaveOutSign * 6.8,
    leaving.z + leaving.nz * leaveOutSign * 6.8,
    getTerrainHeight(leaving.x + leaving.nx * leaveOutSign * 6.8, leaving.z + leaving.nz * leaveOutSign * 6.8),
    Math.atan2(-leaving.tx, -leaving.tz),
    ['GOODBYE', 'Pinewood'],
    'route'
  );

  const valleyStart = sampleCurvePoint(valleyCurve, getValleyBaseElev, getValleyBridgeAtU, 0.095);
  const vOutSign = valleyStart.x * valleyStart.nx + valleyStart.z * valleyStart.nz >= 0 ? 1 : -1;
  createRoadSign(
    valleyStart.x + valleyStart.nx * vOutSign * 6.8,
    valleyStart.z + valleyStart.nz * vOutSign * 6.8,
    getTerrainHeight(valleyStart.x + valleyStart.nx * vOutSign * 6.8, valleyStart.z + valleyStart.nz * vOutSign * 6.8),
    Math.atan2(valleyStart.tx, valleyStart.tz),
    ['VALLEY ROAD'],
    'route'
  );

  ruralLots.filter((l) => l.type === 'farm').forEach((farmLot) => {
    // Bord naast de oprit, ~9m vanaf de weg
    const t = Math.min(0.35, 9 / Math.hypot(farmLot.x - farmLot.roadX, farmLot.z - farmLot.roadZ));
    const signX = farmLot.roadX + (farmLot.x - farmLot.roadX) * t - Math.cos(farmLot.yaw) * 5.8;
    const signZ = farmLot.roadZ + (farmLot.z - farmLot.roadZ) * t + Math.sin(farmLot.yaw) * 5.8;
    createRoadSign(signX, signZ, getTerrainHeight(signX, signZ), farmLot.yaw, [farmLot.name ?? 'FARM'], 'attraction');
  });
}
buildRoadSigns();

// =========================================================
// HOUTEN STEIGER AAN HET MEER
// =========================================================
const PIER_THETA = -1.9;

function buildLakePier() {
  const theta = PIER_THETA;
  const shoreR = getLakeShoreRadius(theta);
  const innerR = shoreR - 1.0;
  const outerR = shoreR + 9.0;
  const ct = Math.cos(theta);
  const st = Math.sin(theta);
  const x1 = ct * innerR;
  const z1 = st * innerR;
  const x2 = ct * outerR;
  const z2 = st * outerR;

  const dx = x2 - x1;
  const dz = z2 - z1;
  const length = Math.hypot(dx, dz);
  const tx = dx / length;
  const tz = dz / length;
  const nx = -tz;
  const nz = tx;
  const yaw = Math.atan2(tx, tz);
  const baseY = WATER_LEVEL + 0.32;

  const plankMat = makeToonMat(0x8a6a44);
  const postMat = makeToonMat(0x5c432b);

  const deck = createOutlinedMesh(new THREE.BoxGeometry(2.0, 0.22, length), plankMat, 0.035, false, true);
  deck.position.set((x1 + x2) * 0.5, baseY, (z1 + z2) * 0.5);
  deck.rotation.y = yaw;
  scene.add(deck);

  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    const px = THREE.MathUtils.lerp(x1, x2, t);
    const pz = THREE.MathUtils.lerp(z1, z2, t);
    [-0.85, 0.85].forEach((side) => {
      const pile = createOutlinedMesh(new THREE.CylinderGeometry(0.1, 0.13, 1.6, 6), postMat, 0.02, false);
      pile.position.set(px + nx * side, baseY - 0.75, pz + nz * side);
      scene.add(pile);
    });
  }

  [-0.95, 0.95].forEach((side) => {
    const post = createOutlinedMesh(new THREE.CylinderGeometry(0.08, 0.1, 1.0, 6), postMat, 0.025, false);
    post.position.set(x2 + nx * side, baseY + 0.42, z2 + nz * side);
    scene.add(post);
  });

  hardColliders.push({ x: x1, z: z1, r: 1.2 });
}
buildLakePier();

// =========================================================
// RIET LANGS WATERKANT & STEIGER
// =========================================================
const reedBladeMat = registerSeasonalMat(0x5d8a3c, 0xc8d4c2);
const reedSeedMat = makeToonMat(0x5a3a22); // zelfde kolfjes als de lisdodden in vegetation.js
const reedDummy = new THREE.Object3D();

function isNearTownArea(x, z, pad = 4) {
  return x >= -45 - pad && x <= 45 + pad && z >= 82 - pad && z <= 138 + pad;
}

function isNearLakePier(x, z) {
  const shoreR = getLakeShoreRadius(PIER_THETA);
  const px = Math.cos(PIER_THETA) * (shoreR + 4.0);
  const pz = Math.sin(PIER_THETA) * (shoreR + 4.0);
  return Math.hypot(x - px, z - pz) < 7.5;
}

function buildWaterReeds() {
  const reedSpots = [];

  const pierShoreR = getLakeShoreRadius(PIER_THETA);
  const pierDirX = Math.cos(PIER_THETA);
  const pierDirZ = Math.sin(PIER_THETA);
  const pierSideX = -pierDirZ;
  const pierSideZ = pierDirX;

  for (let i = 0; i < 18; i++) {
    const along = pierShoreR - 1.5 + Math.random() * 7.5;
    const side = (Math.random() < 0.5 ? -1 : 1) * (1.8 + Math.random() * 4.5);
    const rx = pierDirX * along + pierSideX * side;
    const rz = pierDirZ * along + pierSideZ * side;
    const ry = getTerrainHeight(rx, rz);
    if (ry > WATER_LEVEL - 0.55 && ry < WATER_LEVEL + 0.45) {
      reedSpots.push({ x: rx, z: rz, y: Math.max(ry, WATER_LEVEL - 0.15) });
    }
  }

  for (let step = 0; step < 95; step++) {
    const theta = (step / 95) * Math.PI * 2 + (Math.random() - 0.5) * 0.04;
    if (Math.abs(theta - PIER_THETA) < 0.07) continue;

    const shoreR = getLakeShoreRadius(theta);
    const r = shoreR + (Math.random() - 0.55) * 3.2;
    const rx = Math.cos(theta) * r;
    const rz = Math.sin(theta) * r;

    if (isNearTownArea(rx, rz, 6) || getDistToRivers(rx, rz) < 4.5) continue;
    const { marginDist } = getClosestNetworkRoad(rx, rz);
    if (marginDist < 3.0) continue;

    const ry = getTerrainHeight(rx, rz);
    if (ry < WATER_LEVEL - 0.65 || ry > WATER_LEVEL + 0.55) continue;

    reedSpots.push({ x: rx, z: rz, y: Math.max(ry, WATER_LEVEL - 0.15) });
  }

  for (let step = 0; step < 65; step++) {
    const x = (Math.random() - 0.5) * 280;
    const z = (Math.random() - 0.5) * 280;
    if (isNearTownArea(x, z, 6) || isNearLakePier(x, z)) continue;

    const riverDist = getDistToRivers(x, z);
    if (riverDist > -2.2 && riverDist < 1.8) {
      const { marginDist } = getClosestNetworkRoad(x, z);
      if (marginDist < 3.5) continue;
      const ry = getTerrainHeight(x, z);
      if (ry > WATER_LEVEL - 0.6 && ry < WATER_LEVEL + 0.7) {
        reedSpots.push({ x, z, y: Math.max(ry, WATER_LEVEL - 0.15) });
      }
    }
  }

  const stalksPerClump = 7;
  const totalStalks = reedSpots.length * stalksPerClump;
  if (totalStalks === 0) return;

  const stalkGeo = new THREE.ConeGeometry(0.045, 1.35, 4);
  stalkGeo.translate(0, 0.675, 0);

  // lisdodde-kolfje: zelfde maat, kleur en omlijning als in de rietpollen (vegetation.js)
  const seedGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.36, 6);
  seedGeo.translate(0, 1.3, 0);
  const bakedSeed = createMergedToonProp([{ geo: seedGeo, matrix: new THREE.Matrix4() }], reedSeedMat, 0.015, false);

  const stalkInst = new THREE.InstancedMesh(stalkGeo, reedBladeMat, totalStalks);
  const seedInst = new THREE.InstancedMesh(bakedSeed.mergedMain, reedSeedMat, totalStalks);
  const seedOut = new THREE.InstancedMesh(bakedSeed.mergedOut, outlineMat, totalStalks);
  const noSeed = new THREE.Matrix4().makeScale(0, 0, 0);
  stalkInst.receiveShadow = true;

  let idx = 0;
  for (const spot of reedSpots) {
    for (let k = 0; k < stalksPerClump; k++) {
      const ang = (k / stalksPerClump) * Math.PI * 2 + Math.random() * 0.5;
      const rad = 0.08 + Math.random() * 0.42;
      const sx = spot.x + Math.cos(ang) * rad;
      const sz = spot.z + Math.sin(ang) * rad;
      const scaleY = 0.75 + Math.random() * 0.55;

      reedDummy.position.set(sx, spot.y - 0.05, sz);
      reedDummy.rotation.set((Math.random() - 0.5) * 0.24, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.24);
      reedDummy.scale.set(1, scaleY, 1);
      reedDummy.updateMatrix();

      stalkInst.setMatrixAt(idx, reedDummy.matrix);
      // alleen een deel van de stengels draagt een kolfje (zoals in de natuur)
      const seedM = Math.random() < 0.35 ? reedDummy.matrix : noSeed;
      seedInst.setMatrixAt(idx, seedM);
      seedOut.setMatrixAt(idx, seedM);
      idx++;
    }
  }

  stalkInst.instanceMatrix.needsUpdate = true;
  seedInst.instanceMatrix.needsUpdate = true;
  seedOut.instanceMatrix.needsUpdate = true;
  scene.add(stalkInst);
  scene.add(seedInst);
  scene.add(seedOut);
}
buildWaterReeds();

// =========================================================
// VUURTOREN OP HET ZANDEILAND + DRAAIENDE LICHTSTRAAL
// =========================================================
export let lighthouseBeacon = null;
export let lighthouseBeamPivot = null;
export let lighthouseBeamMat = null;
// Lantaarnglas: overdag gewoon glas, 's nachts brandend (zie ui-controls.js)
export const lighthouseLanternMat = markMutable(new THREE.MeshBasicMaterial({ color: 0x9fc8d9 })); // 's nachts aan

// Gekozen ontwerp V1 (Great Lakes): een witte stenen kegeltoren met een zwart lichthuis en een omloop met reling,
// en het wachtershuis met rood dak dat via een gangetje aan de toren vastzit. Ware grootte (geen schaal op de groep).
export const LIGHTHOUSE = { towerH: 13.0, rBot: 2.5, rTop: 1.55, house: { x0: -10.2, x1: -4.2, z0: -2.6, z1: 2.6, wall: 3.2, ridge: 6.2 } };
function buildLighthouse() {
  const x = SANDBAR_ISLAND.x;
  const z = SANDBAR_ISLAND.z;
  const baseY = getTerrainHeight(x, z);
  const g = tagMap(new THREE.Group(), 'civic');
  const { towerH: TH, rBot, rTop, house: HS } = LIGHTHOUSE;
  const whiteMat = registerSeasonalMat(0xf5f1e6, 0xffffff);
  const stoneMat = makeToonMat(0x9b917f);
  const blackMat = makeToonMat(0x2b2f31);
  const redMat = makeToonMat(0xc63b3b);
  const roofMat = registerSeasonalMat(0xb8352c, 0xf2f6fb);
  const glassMat = makeToonMat(0x9fc8d9);
  const ink = makeToonMat(0x2a1810);
  const add = (geo, mat, px, py, pz, line = 0.04, ry = 0) => {
    const m = createOutlinedMesh(geo, mat, line, false);
    m.position.set(px, py, pz);
    m.rotation.y = ry;
    g.add(m);
    return m;
  };
  const rAt = (y) => rBot + (rTop - rBot) * ((y - 1.0) / (TH - 1.0)); // straal van de toren op hoogte y

  // stenen voet en de taps toelopende witte toren
  add(new THREE.CylinderGeometry(2.95, 3.1, 1.0, 16), stoneMat, 0, 0.5, 0, 0.05);
  add(new THREE.CylinderGeometry(rTop, rBot, TH - 1.0, 18), whiteMat, 0, 1.0 + (TH - 1.0) / 2, 0, 0.06);
  // deur (naar de kant van het huis), raampjes in een spiraal langs de trap
  const doorA = -Math.PI / 2; // naar het dorp (+z)
  add(new THREE.BoxGeometry(1.05, 2.2, 0.3), redMat, Math.cos(doorA) * (rAt(2.1) - 0.05), 2.1, -Math.sin(doorA) * (rAt(2.1) - 0.05), 0.03, doorA + Math.PI / 2);
  add(new THREE.BoxGeometry(1.35, 0.25, 0.5), whiteMat, Math.cos(doorA) * (rAt(3.3)), 3.35, -Math.sin(doorA) * rAt(3.3), 0.025, doorA + Math.PI / 2);
  [[0.2, 4.6], [Math.PI * 1.1, 7.2], [Math.PI * 0.45, 9.8], [Math.PI * 1.45, 11.6]].forEach(([a, y]) => {
    const r = rAt(y) - 0.02;
    add(new THREE.BoxGeometry(0.55, 0.9, 0.2), glassMat, Math.cos(a) * r, y, -Math.sin(a) * r, 0.025, a + Math.PI / 2);
  });
  // omloop met reling
  add(new THREE.CylinderGeometry(2.45, 2.25, 0.35, 18), blackMat, 0, TH + 0.17, 0, 0.04);
  const railY = TH + 0.35;
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    add(new THREE.CylinderGeometry(0.04, 0.04, 1.0, 5), blackMat, Math.cos(a) * 2.3, railY + 0.5, Math.sin(a) * 2.3, 0.015);
  }
  const rail = createOutlinedMesh(new THREE.TorusGeometry(2.3, 0.05, 5, 32), blackMat, 0.015, false);
  rail.rotation.x = Math.PI / 2;
  rail.position.y = railY + 1.0;
  g.add(rail);
  // lichthuis: glas met zwarte stijlen, koepel, knop en windvaan
  add(new THREE.CylinderGeometry(1.25, 1.25, 0.6, 12), blackMat, 0, railY + 0.3, 0, 0.035);
  add(new THREE.CylinderGeometry(1.1, 1.1, 1.8, 12), lighthouseLanternMat, 0, railY + 1.5, 0, 0.035);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    add(new THREE.BoxGeometry(0.1, 1.8, 0.1), blackMat, Math.cos(a) * 1.12, railY + 1.5, Math.sin(a) * 1.12, 0.012);
  }
  add(new THREE.CylinderGeometry(1.25, 1.25, 0.18, 12), blackMat, 0, railY + 2.49, 0, 0.03);
  add(new THREE.SphereGeometry(1.2, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), blackMat, 0, railY + 2.58, 0, 0.035);
  add(new THREE.SphereGeometry(0.22, 8, 6), blackMat, 0, railY + 3.85, 0, 0.02);
  add(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 5), blackMat, 0, railY + 4.3, 0, 0.012);
  add(new THREE.BoxGeometry(0.7, 0.28, 0.04), blackMat, 0.25, railY + 4.55, 0, 0.012);
  const lampY = railY + 1.5;

  // wachtershuis (wonen): anderhalve laag, zadeldak met de punt naar voren (+z), schoorsteen, verbonden met een gangetje
  const hx = (HS.x0 + HS.x1) / 2, hw = HS.x1 - HS.x0, hd = HS.z1 - HS.z0;
  add(new THREE.BoxGeometry(hw + 0.3, 0.9, hd + 0.3), stoneMat, hx, 0.0, 0, 0.04); // voet tot in de grond
  add(new THREE.BoxGeometry(hw, HS.wall, hd), whiteMat, hx, 0.45 + HS.wall / 2, 0, 0.05);
  // gevel van de puntgevels (driehoek) en het dak
  const gable = new THREE.Shape();
  gable.moveTo(-hw / 2, 0); gable.lineTo(hw / 2, 0); gable.lineTo(0, HS.ridge - HS.wall); gable.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gable, { depth: hd, bevelEnabled: false });
  gableGeo.translate(0, 0, -hd / 2);
  add(gableGeo, whiteMat, hx, 0.45 + HS.wall, 0, 0.04);
  const pitch = Math.atan2(HS.ridge - HS.wall, hw / 2);
  const slope = Math.hypot(hw / 2, HS.ridge - HS.wall) + 0.5;
  [-1, 1].forEach((s) => {
    const r = add(new THREE.BoxGeometry(slope, 0.2, hd + 0.9), roofMat, hx + s * (hw / 4 + 0.12), 0.45 + HS.wall + (HS.ridge - HS.wall) / 2 + 0.1, 0, 0.04);
    r.rotation.z = -s * pitch;
  });
  add(new THREE.BoxGeometry(0.7, 2.2, 0.7), makeToonMat(0x8d4a3a), hx - 1.4, 0.45 + HS.ridge - 0.2, -1.0, 0.035);
  // voorgevel (+z): deur met afdakje, twee ramen; zolderraam in de punt
  const fz = HS.z1 + 0.06;
  add(new THREE.BoxGeometry(1.05, 2.2, 0.12), redMat, hx - 1.6, 0.45 + 1.1, fz, 0.025);
  add(new THREE.BoxGeometry(1.6, 0.14, 0.9), roofMat, hx - 1.6, 0.45 + 2.6, fz + 0.4, 0.025);
  [[hx + 0.2, 0.45 + 1.55], [hx + 2.0, 0.45 + 1.55], [hx, 0.45 + HS.wall + 1.0]].forEach(([wx, wy], i) => {
    add(new THREE.BoxGeometry(i === 2 ? 0.85 : 1.05, i === 2 ? 1.0 : 1.3, 0.1), glassMat, wx, wy, fz, 0.02);
    add(new THREE.BoxGeometry(i === 2 ? 1.05 : 1.25, 0.12, 0.2), whiteMat, wx, wy - (i === 2 ? 0.56 : 0.71), fz + 0.06, 0.015);
  });
  // ramen aan de lange kanten
  [-1, 1].forEach((s) => [hx - 1.4, hx + 1.4].forEach((wx) => {
    add(new THREE.BoxGeometry(1.05, 1.3, 0.1), glassMat, wx, 0.45 + 1.55, s * (hd / 2 + 0.06), 0.02);
  }));
  // gangetje van het huis naar de torendeur, met plat rood dakje
  const gx0 = HS.x1, gx1 = -1.6;
  add(new THREE.BoxGeometry(gx1 - gx0 + 0.6, 2.6, 2.0), whiteMat, (gx0 + gx1) / 2, 0.45 + 1.3 - 0.2, 0, 0.04);
  add(new THREE.BoxGeometry(gx1 - gx0 + 0.8, 0.22, 2.4), roofMat, (gx0 + gx1) / 2, 0.45 + 2.6, 0, 0.03);
  declareScale(g, { kind: 'home', floors: 1, door: 2.2, doorW: 1.05, window: 1.3, ground: HS.wall });

  const beaconLight = new THREE.PointLight(0xfff0b0, 0, 90, 1.3);
  beaconLight.position.y = lampY;
  g.add(beaconLight);
  lighthouseBeacon = beaconLight;

  const beamPivot = new THREE.Group();
  beamPivot.position.set(0, lampY, 0);
  const beamLength = 60;
  const beamRadius = 9;
  // afgeknotte kegel: de bundel begint met de breedte van het lichthuis (geen punt) en waaiert uit
  const beamGeo = new THREE.CylinderGeometry(0.7, beamRadius, beamLength, 16, 1, true);
  // smalle kant naar +Z draaien en naar voren schuiven: de smalle kant ligt in het lichthuis
  beamGeo.rotateX(-Math.PI / 2);
  beamGeo.translate(0, 0, beamLength * 0.5);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff1b8, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
  beamPivot.add(new THREE.Mesh(beamGeo, beamMat));
  g.add(beamPivot);
  beamPivot.visible = false; // alleen 's nachts aan
  lighthouseBeamPivot = beamPivot;
  markDynamic(beamPivot); // draait/beweegt (zie core/static.js)
  lighthouseBeamMat = beamMat;

  g.position.set(x, baseY, z);
  scene.add(g);
  hardColliders.push({ x, z, r: 3.2 });
  for (let lx = HS.x0 + 1.2; lx <= HS.x1 - 1.0; lx += 2.0) {
    hardColliders.push({ x: x + lx, z: z - 1.4, r: 1.5 }, { x: x + lx, z: z + 1.4, r: 1.5 });
  }
  hardColliders.push({ x: x - 3.0, z, r: 1.2 });
}

buildLighthouse();

// Groen op het vuurtoreneiland: struiken, een paar dennetjes en rotsen langs de rand
{
  const ix = SANDBAR_ISLAND.x;
  const iz = SANDBAR_ISLAND.z;
  const greenSpots = [
    [5.2, 0.3, 's'], [6.0, 1.2, 's'], [5.6, 2.2, 'p'], [6.4, 3.0, 's'], [5.0, 3.9, 's'],
    [6.2, 4.7, 'p'], [5.4, 5.5, 's'], [7.0, 0.8, 's'], [7.2, 5.9, 's'], [4.8, 2.7, 's']
  ];
  greenSpots.forEach(([rr, ang, kind]) => {
    const px = ix + Math.cos(ang) * rr;
    const pz = iz + Math.sin(ang) * rr;
    const py = getTerrainHeight(px, pz);
    if (py < WATER_LEVEL + 0.2) return;
    const H = LIGHTHOUSE.house;
    if (px - ix > H.x0 - 2.0 && px - ix < 0 && Math.abs(pz - iz) < H.z1 + 2.5) return; // niet in het wachtershuis
    if (kind === 'p') {
      const sc = 0.55 + Math.random() * 0.2;
      const pine = createPineFast(sc);
      pine.position.set(px, py, pz);
      pine.rotation.y = Math.random() * Math.PI * 2;
      scene.add(pine);
      registerDestructible(pine, px, py, pz, 0.85 * sc, 'tree', 15, 'Pine tree');
    } else {
      const sc = 0.6 + Math.random() * 0.6;
      const shrub = createShrubFast(sc);
      shrub.position.set(px, py, pz);
      shrub.rotation.y = Math.random() * Math.PI * 2;
      scene.add(shrub);
      registerDestructible(shrub, px, py, pz, Math.max(0.6, 0.85 * sc), 'shrub', 3, 'Shrub');
    }
  });
  const rockMat = makeToonMat(0x8d8379);
  [[8.6, 0.0], [9.0, 2.6], [8.4, 4.4], [9.2, 5.4]].forEach(([rr, ang]) => {
    const px = ix + Math.cos(ang) * rr;
    const pz = iz + Math.sin(ang) * rr;
    const rock = createOutlinedMesh(new THREE.DodecahedronGeometry(0.7 + Math.random() * 0.5, 0), rockMat, 0.04, false);
    rock.position.set(px, Math.max(getTerrainHeight(px, pz), WATER_LEVEL - 0.3) + 0.2, pz);
    rock.rotation.set(Math.random(), Math.random() * 3, 0);
    rock.scale.y = 0.6;
    scene.add(rock);
  });
}