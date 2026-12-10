import * as THREE from 'three';
import { scene, makeToonMat, registerSeasonalMat, createOutlinedMesh, outlineMat, pineSnowCapObjects, deciduousFoliageObjects, addOutline, addFrameOutline } from '../core/scene-setup.js';
import {
  WATER_LEVEL, getClosestNetworkRoad, getDistToRivers, ringCurve, connectorRoads, timberTrail, RING_BRIDGES, branchRoads, coastRoads
} from './roads.js';
import { ruralLots } from './water-lots.js';
import {
  ISLAND_CENTER, getIslandPolar, getCoastRadius, getCoastDist, getCliffinessAt, oldCoastRadius, WILLOW_POND, lakeDist, MOOSE_LAKE, FOX_LAKE, LOOKOUT_HILL
} from './landscape.js';
import { hardColliders, destructibles, registerInstancedDestructible, registerDestructible, markLastPlanted } from '../physics/demolition.js';
import { houseWindows, warmWindowMat, createParkTree } from '../places/town.js';
import { getTerrainHeight, getLocalSlope } from './terrain.js';
import {
  bakedPineTrunk, pineNeedleParts, bakedPineSnow, bakedBirchSkeleton, bakedBirchSnow, crownParts, bakedRock,
  isInsideTownFootprint, isNearAnyDriveway, createPineFast, createShrubFast, plantNaturalGrove
} from './props.js';
import { createMergedToonProp } from '../core/scene-setup.js';
import { createRoadSign } from './scenery.js';

// =========================================================
// BUITENGEBIED: INSTANCED BOSSEN & ROTSEN (paar draw calls voor >1000 bomen)
// =========================================================
const CHUNK = 220;

// Witte basis-materialen: de kleur komt per boom uit instanceColor
const pineTintMat = makeToonMat(0xffffff);
const crownTintMat = makeToonMat(0xffffff);
const bakedPineTint = createMergedToonProp(pineNeedleParts, pineTintMat, 0.05, true);
const bakedCrownTint = createMergedToonProp(crownParts, crownTintMat, 0.05, true);

const PINE_COLORS = [0x2f5e41, 0x3d6e49, 0x4c7c46, 0x264d36, 0x2c5a4c, 0x56804a, 0x35664a].map((c) => new THREE.Color(c));
const CROWN_COLORS = [0xe89f38, 0xdc6a35, 0xc94a38, 0x5d8f44, 0x889e42, 0xd9b83b].map((c) => new THREE.Color(c));

// Woonhuizen (kavels zonder vlakke box, places/homes.js): 13 m rond het huis geen bos, ook niet uit een bosvlek
// van een buurperceel (de huizen zijn tot ~12 m breed met erf).
const HOME_LOT_CLEAR = 13;
// De villa (villa.js) is veel groter: huis, garage, zwembad, tuin en oprijlaan liggen binnen lot-lokaal x -30..30,
// z -37..30 (de villa staat 9,5 m achter het kavelpunt); daar ook geen bos uit een bosvlek van een buurperceel.
const VILLA_CLEAR = { minLX: -30, maxLX: 30, minLZ: -37, maxLZ: 30 };
export function nearHomeLot(x, z) {
  for (const lot of ruralLots) {
    if (lot.type === 'villa') {
      const c = Math.cos(lot.yaw), s = Math.sin(lot.yaw);
      const dx = x - lot.x, dz = z - lot.z;
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (lx > VILLA_CLEAR.minLX && lx < VILLA_CLEAR.maxLX && lz > VILLA_CLEAR.minLZ && lz < VILLA_CLEAR.maxLZ) return true;
      continue;
    }
    if (lot.flatBox) continue;
    if ((x - lot.x) ** 2 + (z - lot.z) ** 2 < HOME_LOT_CLEAR * HOME_LOT_CLEAR) return true;
  }
  return false;
}

function isInsideSpecialLot(x, z) {
  for (const lot of ruralLots) {
    if (lot.flatBox) {
      // Grote kavels: rechthoek rond het terrein vrijhouden (camping: bos tot vlak aan de rand)
      const c = Math.cos(lot.yaw);
      const s = Math.sin(lot.yaw);
      const dx = x - lot.x;
      const dz = z - lot.z;
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      const fb = lot.flatBox;
      const m = lot.type === 'motel' ? 2 : lot.type === 'farm' ? 10 : 6;
      if (lx > fb.minLX - m && lx < fb.maxLX + m && lz > fb.minLZ - m && lz < fb.maxLZ + m + 4) return true;
      continue;
    }
    const pad = lot.type === 'villa' ? 32 : 12;
    if (Math.hypot(x - lot.x, z - lot.z) < pad) return true;
  }
  return false;
}

function forestDensity(x, z) {
  return (
    Math.sin(x * 0.018 + 1.3) * Math.cos(z * 0.021 - 0.4) +
    Math.sin((x + z) * 0.011) * 0.5 +
    Math.cos((x - z) * 0.027 + 0.8) * 0.3
  );
}

const summitPos = { x: LOOKOUT_HILL.x, z: LOOKOUT_HILL.z };

// Bestaande (losse) bomen uit props.js, zodat het bos daar niet doorheen groeit
const existingTreeGrid = new Map();
destructibles.forEach((d) => {
  if (d.kind !== 'tree') return;
  const key = Math.floor(d.x / 6) + ',' + Math.floor(d.z / 6);
  if (!existingTreeGrid.has(key)) existingTreeGrid.set(key, []);
  existingTreeGrid.get(key).push(d);
});

function collectForestSpots() {
  const spots = [];
  const placed = new Map();
  const cellKey = (x, z) => `${Math.floor(x / 6)},${Math.floor(z / 6)}`;
  const tooClose = (x, z, minD) => {
    const cx = Math.floor(x / 6);
    const cz = Math.floor(z / 6);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const arr = placed.get(`${cx + dx},${cz + dz}`);
      if (arr) for (const p of arr) if (Math.hypot(x - p.x, z - p.z) < minD) return true;
      const old = existingTreeGrid.get(`${cx + dx},${cz + dz}`);
      if (old) for (const p of old) if (Math.hypot(x - p.x, z - p.z) < minD) return true;
    }
    return false;
  };

  for (let attempt = 0; attempt < 26000 && spots.length < 1700; attempt++) {
    const ang = Math.random() * Math.PI * 2;
    const rr = Math.sqrt(Math.random()) * 420;
    const x = ISLAND_CENTER.x + Math.cos(ang) * rr;
    const z = ISLAND_CENTER.z + Math.sin(ang) * rr;

    const pol = getIslandPolar(x, z);
    // Alleen buiten de oude kern (daar staan al de losse bomen uit props.js); het nieuwe land krijgt zijn eigen bos
    // (collectNewLandForest)
    if (pol.r < 150) continue;
    if (pol.r > oldCoastRadius(pol.theta) + 4) continue;
    if (getCoastDist(x, z) < 10) continue;

    const dens = forestDensity(x, z);
    if (dens < -0.25) continue;
    if (dens < 0.15 && Math.random() < 0.6) continue;

    const y = getTerrainHeight(x, z);
    if (y < 0.75) continue;
    if (getLocalSlope(x, z) > 0.75) continue;

    const { marginDist } = getClosestNetworkRoad(x, z);
    if (marginDist < 4.0) continue;
    if (getDistToRivers(x, z) < 4.0) continue;
    if (Math.hypot(x - MOOSE_LAKE.x, z - MOOSE_LAKE.z) < MOOSE_LAKE.r + 4) continue;
    if (Math.hypot(x - FOX_LAKE.x, z - FOX_LAKE.z) < FOX_LAKE.r + 4) continue;
    if (Math.hypot(x - summitPos.x, z - summitPos.z) < 16) continue;
    if (isInsideTownFootprint(x, z, 6) || isInsideSpecialLot(x, z) || isNearAnyDriveway(x, z, 3)) continue;
    if (tooClose(x, z, dens > 0.5 ? 3.0 : 4.2)) continue;

    const key = cellKey(x, z);
    if (!placed.has(key)) placed.set(key, []);
    placed.get(key).push({ x, z });

    const isPine = y > 9 || Math.random() < 0.68;
    spots.push({ x, y, z, scale: 0.8 + Math.random() * 0.75, rot: Math.random() * Math.PI * 2, isPine });
  }
  return spots;
}

function buildInstancedSet(baked, list, material, castShadow, tintColors = null) {
  const main = new THREE.InstancedMesh(baked.mergedMain, material ?? baked.material, list.length);
  main.castShadow = castShadow;
  main.receiveShadow = false;
  const outline = baked.mergedOut ? new THREE.InstancedMesh(baked.mergedOut, outlineMat, list.length) : null;
  const dummy = new THREE.Object3D();
  list.forEach((t, i) => {
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(t.leanX ?? 0, t.rot, t.leanZ ?? 0);
    dummy.scale.set(t.scale * (t.w ?? 1), t.scale * (t.h ?? 1), t.scale * (t.w ?? 1));
    dummy.updateMatrix();
    main.setMatrixAt(i, dummy.matrix);
    if (outline) outline.setMatrixAt(i, dummy.matrix);
    if (tintColors) main.setColorAt(i, tintColors[Math.floor(Math.random() * tintColors.length)]);
  });
  main.instanceMatrix.needsUpdate = true;
  if (main.instanceColor) main.instanceColor.needsUpdate = true;
  main.computeBoundingSphere();
  scene.add(main);
  if (outline) {
    outline.instanceMatrix.needsUpdate = true;
    outline.computeBoundingSphere();
    scene.add(outline);
  }
  return { main, outline };
}

// Bos op het nieuwe land (uitbreiding, plan A): de dichtheid volgt het karakter van het gebied (FOREST_CHARACTER:
// dicht op de noordoostkaap, wat minder op de westkaap, open boerenland in het zuiden), in natuurlijke groepen
// (ruis), niet op het strand, niet aan de weg en niet in of vlak bij Willow Pond.
function collectNewLandForest(existing) {
  const spots = [];
  const placed = new Map();
  const cellKey = (x, z) => `${Math.floor(x / 6)},${Math.floor(z / 6)}`;
  existing.forEach((t) => { const k = cellKey(t.x, t.z); if (!placed.has(k)) placed.set(k, []); placed.get(k).push(t); });
  const tooClose = (x, z, minD) => {
    const cx = Math.floor(x / 6);
    const cz = Math.floor(z / 6);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      for (const p of placed.get(`${cx + dx},${cz + dz}`) || []) if (Math.hypot(x - p.x, z - p.z) < minD) return true;
      for (const p of existingTreeGrid.get(`${cx + dx},${cz + dz}`) || []) if (Math.hypot(x - p.x, z - p.z) < minD) return true;
    }
    return false;
  };
  for (let attempt = 0; attempt < 40000 && spots.length < 1400; attempt++) {
    const x = -480 + Math.random() * 860;
    const z = -370 + Math.random() * 970;
    const pol = getIslandPolar(x, z);
    if (pol.r <= oldCoastRadius(pol.theta) + 4) continue; // het oude eiland: zie collectForestSpots
    if (getCoastDist(x, z) < 14) continue;
    const character = forestCharacter(x, z);
    // groepen: ruis op ~40 m; hoe hoger het karakter, hoe meer van het land bos is
    const clump = valueNoise(x * 0.025, z * 0.025, 11) * 0.7 + valueNoise(x * 0.07, z * 0.07, 23) * 0.3;
    if (clump > character * 0.8) continue;
    const y = getTerrainHeight(x, z);
    if (y < 0.75) continue;
    if (getLocalSlope(x, z) > 0.75) continue;
    if (getClosestNetworkRoad(x, z).marginDist < 4.0) continue;
    if (getDistToRivers(x, z) < 4.0) continue;
    if (lakeDist(WILLOW_POND, x, z) < WILLOW_POND.r + 8) continue;
    if (isInsideSpecialLot(x, z) || isNearAnyDriveway(x, z, 3)) continue;
    if (tooClose(x, z, character > 0.7 ? 3.2 : 4.6)) continue;
    const k = cellKey(x, z);
    if (!placed.has(k)) placed.set(k, []);
    placed.get(k).push({ x, z });
    const isPine = Math.random() < (character > 0.7 ? 0.72 : 0.5);
    spots.push({ x, y, z, scale: 0.8 + Math.random() * 0.75, rot: Math.random() * Math.PI * 2, isPine });
  }
  return spots;
}

function buildOuterForest() {
  const old = collectForestSpots();
  const spots = old.concat(collectNewLandForest(old));
  renderForestSpots(spots);
  return spots.length;
}

// Tekent een lijst boomplekken als instanced bos (per chunk een paar draw calls) en maakt elke boom sloopbaar
export function renderForestSpots(spots, planted = false) {
  // Variatie in vorm: slanke hoge dennen, brede lage dennen en hier en daar een boom die iets helt
  spots.forEach((t) => {
    const r = Math.random();
    if (t.isPine) {
      if (r < 0.3) { t.w = 0.8; t.h = 1.22; } else if (r < 0.5) { t.w = 1.15; t.h = 0.88; }
    } else if (r < 0.35) { t.w = 1.12; t.h = 0.92; }
    const pol = getIslandPolar(t.x, t.z);
    const toCoast = getCoastDist(t.x, t.z);
    if (t.isPine && toCoast < 55) {
      // Windscheve dennen aan de kust: hellen landinwaarts, iets breder en lager
      const lean = THREE.MathUtils.lerp(0.2, 0.06, toCoast / 55);
      const ix = -Math.cos(pol.theta);
      const iz = -Math.sin(pol.theta);
      t.leanX = iz * lean;
      t.leanZ = -ix * lean;
      t.w = 1.1;
      t.h = 0.85;
    } else if (Math.random() < 0.15) {
      const la = Math.random() * Math.PI * 2;
      t.leanX = Math.cos(la) * 0.06;
      t.leanZ = Math.sin(la) * 0.06;
    }
  });
  const chunks = new Map();
  spots.forEach((s) => {
    const key = `${Math.floor(s.x / CHUNK)},${Math.floor(s.z / CHUNK)}`;
    if (!chunks.has(key)) chunks.set(key, { pines: [], decid: [] });
    (s.isPine ? chunks.get(key).pines : chunks.get(key).decid).push(s);
  });

  // Elke boom wordt een sloopbaar object: bij een botsing valt hij om (net als de bomen in de kern)
  const registerTrees = (list, sets, label) => {
    list.forEach((t, i) => {
      const refs = [];
      sets.forEach((set) => {
        refs.push({ mesh: set.main, index: i });
        if (set.outline) refs.push({ mesh: set.outline, index: i });
      });
      registerInstancedDestructible(refs, t.x, t.y, t.z, t.rot, t.scale, 0.85 * t.scale, 'tree', 15, label, t);
      if (planted) markLastPlanted(); // bewust geplant: niet opruimen op een perceel
    });
  };

  chunks.forEach(({ pines, decid }) => {
    if (pines.length) {
      const trunk = buildInstancedSet(bakedPineTrunk, pines, null, true);
      const needles = buildInstancedSet(bakedPineTint, pines, pineTintMat, true, PINE_COLORS);
      const snow = buildInstancedSet(bakedPineSnow, pines, null, false);
      snow.main.visible = false;
      pineSnowCapObjects.push(snow.main);
      if (snow.outline) { snow.outline.visible = false; pineSnowCapObjects.push(snow.outline); }
      registerTrees(pines, [trunk, needles, snow], 'Pine tree');
    }
    if (decid.length) {
      const skel = buildInstancedSet(bakedBirchSkeleton, decid, null, true);
      const crowns = buildInstancedSet(bakedCrownTint, decid, crownTintMat, true, CROWN_COLORS);
      deciduousFoliageObjects.push(crowns.main);
      if (crowns.outline) deciduousFoliageObjects.push(crowns.outline);
      const bSnow = buildInstancedSet(bakedBirchSnow, decid, null, false);
      bSnow.main.visible = false;
      pineSnowCapObjects.push(bSnow.main);
      registerTrees(decid, [skel, crowns, bSnow], 'Tree');
    }
  });
}

// =========================================================
// NATUURLIJK BOSVLAK rond een punt: een ruisveld bepaalt waar bos staat en waar open plekken zijn.
// In de kern dicht met grotere bomen, aan de rand luchtiger met jongere bomen, loofbomen en struiken.
// Bij gebouwen dunt het bos geleidelijk uit (edgeDist) in plaats van af te breken langs een rechte lijn.
//   blocked(x, z)  -> true waar geen boom mag staan
//   edgeDist(x, z) -> afstand tot het dichtstbijzijnde terrein dat vrij blijft (voor de bosrand)
// =========================================================
// =========================================================
// KARAKTER PER GEBIED: niet overal even dicht bebost. Het noordwesten (berg, Timber Trail, zagerij) is echt bos,
// het oosten en het zuiden zijn open boerenland en kust, rond het dorp is het open. Elk bosvlak (plantForestPatch)
// neemt deze factor over: >1 dichter en groter, <1 opener met meer open plekken.
// Ankerpunten [x, z, factor]; daartussen wordt vloeiend gemengd.
// =========================================================
const FOREST_CHARACTER = [
  [-150, -170, 1.3],  // berg en bos in het noordwesten
  [-200, -40, 1.15],  // rond de zagerij
  [-120, -290, 0.85], // noordkust bij het motel
  [60, -250, 0.9],    // noordoostkust
  [200, -60, 0.8],    // Fox Lake
  [245, 30, 0.6],     // boerenland van Sunny Acres
  [140, 80, 0.7],     // kermis, bioscoop, koffie
  [210, 180, 1.0],    // bos rond Moose Lake
  [0, 110, 0.4],      // het dorp
  [40, 250, 0.7],     // vliegveld en het zuiden
  [-60, 300, 0.6],    // zuidelijk strand
  [-190, 175, 1.05],  // bos rond het tuincentrum en Pinewood Farm
  [-300, 60, 0.8],    // westkust
  // nieuw land (uitbreiding): de noordoostkaap dicht bos, de westkaap wat minder, het zuiden open boerenland
  [285, -125, 1.0],
  [245, -170, 1.0],
  [-410, 20, 0.75],
  [-360, 75, 0.75],
  [90, 430, 0.5],
  [0, 475, 0.35],
  [-75, 450, 0.4],
  [20, 545, 0.3]
];
export function forestCharacter(x, z) {
  let wSum = 0;
  let fSum = 0;
  for (const [ax, az, f] of FOREST_CHARACTER) {
    const w = Math.exp(-((x - ax) ** 2 + (z - az) ** 2) / (2 * 85 * 85));
    wSum += w;
    fSum += w * f;
  }
  return wSum > 1e-6 ? fSum / wSum : 0.8;
}

function hash2(ix, iz, seed) {
  const h = Math.sin(ix * 127.1 + iz * 311.7 + seed * 74.7) * 43758.5453;
  return h - Math.floor(h);
}
function valueNoise(x, z, seed) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}
export function plantForestPatch({
  cx, cz, r, seed = 1, coverage = 0.55, noiseScale = 0.035, coreGap = 3.0, edgeGap = 5.2,
  pineShare = 0.62, maxSlope = 0.6, blocked = () => false, edgeDist = () => 99, edgeWidth = 12,
  minCharacter = 0 // ondergrens voor het bos-karakter van het gebied (een bewust dicht bosje in open land)
}) {
  // bestaande bomen (ook die later zijn geplant), zodat het bos er niet doorheen groeit
  const grid = new Map();
  const key = (x, z) => `${Math.floor(x / 6)},${Math.floor(z / 6)}`;
  const addToGrid = (x, z) => {
    const k = key(x, z);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push({ x, z });
  };
  destructibles.forEach((d) => { if (d.kind === 'tree' || d.kind === 'shrub') addToGrid(d.x, d.z); });
  const tooClose = (x, z, minD) => {
    const gx = Math.floor(x / 6);
    const gz = Math.floor(z / 6);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const arr = grid.get(`${gx + dx},${gz + dz}`);
      if (arr) for (const p of arr) if (Math.hypot(x - p.x, z - p.z) < minD) return true;
    }
    return false;
  };
  const spots = [];
  const attempts = Math.round((Math.PI * r * r) / (coreGap * coreGap) * 2.2);
  for (let k = 0; k < attempts; k++) {
    const ang = Math.random() * Math.PI * 2;
    const rr = Math.sqrt(Math.random()) * r;
    const x = cx + Math.cos(ang) * rr;
    const z = cz + Math.sin(ang) * rr;
    // bosvlekken uit ruis (twee lagen), naar de buitenrand van het vlak toe zachtjes minder
    const n = valueNoise(x * noiseScale, z * noiseScale, seed) * 0.68 + valueNoise(x * noiseScale * 2.3, z * noiseScale * 2.3, seed + 7) * 0.32;
    const character = Math.max(minCharacter, forestCharacter(x, z));
    const thr = 1 - THREE.MathUtils.clamp(coverage * character, 0.1, 0.85);
    // brede overgang: het bos wordt geleidelijk dichter en dunner, geen egale vlek met een scherpe rand
    let mask = THREE.MathUtils.smoothstep(n, thr - 0.24, thr + 0.22);
    mask *= 1 - THREE.MathUtils.smoothstep(rr, r * 0.72, r);
    const ed = edgeDist(x, z);
    mask *= 0.3 + 0.7 * THREE.MathUtils.smoothstep(ed, 0, edgeWidth); // bosrand bij gebouwen: luchtiger
    if (mask < 0.05 || Math.random() > mask * 1.15) continue;
    if (blocked(x, z) || nearHomeLot(x, z)) continue;
    const y = getTerrainHeight(x, z);
    if (y < 0.75) continue;
    if (getLocalSlope(x, z) > maxSlope || getLocalSlope(x, z, 3) > maxSlope) continue;
    if (getClosestNetworkRoad(x, z).marginDist < 4.5) continue;
    if (getDistToRivers(x, z) < 4.0) continue;
    if (isInsideTownFootprint(x, z, 6) || isNearAnyDriveway(x, z, 3)) continue;
    // Afgesteld op het wilde bos van het eiland (mediaan ~4,6 m tussen bomen): GAP_CAL schaalt de opgegeven afstanden
    const GAP_CAL = 1.35;
    const gap = THREE.MathUtils.lerp(edgeGap, coreGap, mask) * GAP_CAL * (0.9 + Math.random() * 0.3) / Math.sqrt(Math.max(0.5, character));
    if (tooClose(x, z, gap)) continue;
    addToGrid(x, z);
    // Bomen staan vaak in groepjes van twee of drie dicht bij elkaar (zelfde gemiddelde dichtheid, natuurlijker beeld)
    if (mask > 0.3 && Math.random() < 0.3) {
      const extra = Math.random() < 0.35 ? 2 : 1;
      for (let e = 0; e < extra; e++) {
        const ea = Math.random() * Math.PI * 2;
        const ed = 1.9 + Math.random() * 0.8;
        const ex = x + Math.cos(ea) * ed;
        const ez = z + Math.sin(ea) * ed;
        if (blocked(ex, ez) || nearHomeLot(ex, ez) || tooClose(ex, ez, 1.8)) continue;
        const ey = getTerrainHeight(ex, ez);
        if (ey < 0.75 || getLocalSlope(ex, ez) > maxSlope || getClosestNetworkRoad(ex, ez).marginDist < 4.5) continue;
        addToGrid(ex, ez);
        spots.push({ x: ex, y: ey, z: ez, scale: 0.5 + mask * 0.5 + Math.random() * 0.3, rot: Math.random() * Math.PI * 2, isPine: Math.random() < pineShare });
      }
    }
    // rand: jonger, vaker loofboom of struik; kern: groter, vooral dennen
    if (mask < 0.45 && Math.random() < 0.28) {
      const sc = 0.6 + Math.random() * 0.5;
      const shrub = createShrubFast(sc);
      shrub.position.set(x, y, z);
      scene.add(shrub);
      registerDestructible(shrub, x, y, z, Math.max(0.6, 0.85 * sc), 'shrub', 3, 'Shrub');
      markLastPlanted();
      continue;
    }
    const isPine = Math.random() < (mask > 0.6 ? pineShare + 0.12 : pineShare - 0.2);
    spots.push({ x, y, z, scale: 0.55 + mask * 0.65 + Math.random() * 0.35, rot: Math.random() * Math.PI * 2, isPine });
  }
  if (spots.length) renderForestSpots(spots, true);
  return spots.length;
}

// Grillige bosrand langs een perceel: de vrije strook tussen perceel en bos varieert met de plek
// (min .. min + extra meter), zodat het bos nergens langs een rechte lijn ophoudt
export function edgeWobble(x, z, min = 1.5, extra = Math.max(2, Math.min(4.5, min * 1.6))) {
  return min + extra * valueNoise(x * 0.09 + 31.7, z * 0.09 - 12.3, 97);
}

// Afstand van (x, z) tot de (meegedraaide) rechthoek van een perceel; 0 = erbinnen
export function lotBoxDist(lot, x, z, box = lot.flatBox, margin = 0) {
  const c = Math.cos(lot.yaw);
  const s = Math.sin(lot.yaw);
  const dx = x - lot.x;
  const dz = z - lot.z;
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const ox = Math.max(0, box.minLX - margin - lx, lx - box.maxLX - margin);
  const oz = Math.max(0, box.minLZ - margin - lz, lz - box.maxLZ - margin);
  return Math.hypot(ox, oz);
}
export function lotLocal(lot, x, z) {
  const c = Math.cos(lot.yaw);
  const s = Math.sin(lot.yaw);
  const dx = x - lot.x;
  const dz = z - lot.z;
  return [dx * c - dz * s, dx * s + dz * c];
}

function buildMountainBoulders() {
  const list = [];
  for (let attempt = 0; attempt < 5000 && list.length < 110; attempt++) {
    const ang = Math.random() * Math.PI * 2;
    const rr = 170 + Math.random() * 250;
    const x = ISLAND_CENTER.x + Math.cos(ang) * rr;
    const z = ISLAND_CENTER.z + Math.sin(ang) * rr;
    const pol = getIslandPolar(x, z);
    const inland = getCoastDist(x, z);
    if (inland < 2) continue;
    const y = getTerrainHeight(x, z);
    if (y < 0.6) continue;
    const slope = getLocalSlope(x, z);
    // Rotsblokken op de kliffen langs de kust en op steile bosheuvels
    const rocky = (inland < 30 && getCliffinessAt(x, z) > 0.5) || slope > 0.45;
    if (!rocky) continue;
    const { marginDist } = getClosestNetworkRoad(x, z);
    if (marginDist < 5.5 || getDistToRivers(x, z) < 4) continue;
    if (Math.hypot(x - summitPos.x, z - summitPos.z) < 16) continue;
    if (isInsideSpecialLot(x, z)) continue;
    const s = 0.9 + Math.random() * 1.9;
    list.push({ x, y: y + 0.1 * s, z, scale: s, rot: Math.random() * Math.PI });
    hardColliders.push({ x, z, r: s * 0.85 });
  }
  if (list.length) buildInstancedSet(bakedRock, list, null, false);
}

const forestCount = buildOuterForest();
buildMountainBoulders();
// De berg met het uitkijkpunt: dicht bos op alle flanken (noord, oost, zuid, west en tussen de haarspeldbochten).
// Boven ~20 m is de top rotsig: daar dunt het bos uit tot losse bomen (een natuurlijke boomgrens).
// De brandtoren en de paden blijven vrij.
// plus het bos dat ten noorden en oosten van de berg doorloopt (naar de noordkust en richting de rivier)
[[-140, -170, 95, 61], [-75, -170, 55, 62], [-150, -245, 55, 63], [-215, -150, 55, 64],
  [-25, -200, 55, 65], [-60, -262, 45, 66], [-20, -135, 45, 67], [-95, -255, 40, 68]].forEach(([hx, hz, r, seed]) => {
  plantForestPatch({
    cx: hx, cz: hz, r, seed, coverage: 0.8, coreGap: 2.9, edgeGap: 4.4, maxSlope: 0.75,
    blocked: (x, z) => {
      if (Math.hypot(x - LOOKOUT_HILL.x, z - LOOKOUT_HILL.z) < 11 || isInsideSpecialLot(x, z)) return true;
      // de kuststrook bij het motel hoort niet bij de berg (daar staat al een losser bos)
      const motel = ruralLots.find((o) => o.type === 'motel');
      if (motel && Math.hypot(x - motel.x, z - motel.z) < 70) return true;
      const y = getTerrainHeight(x, z);
      return y > 19 + Math.random() * 4.5; // boomgrens: hoe hoger, hoe minder bomen
    },
    edgeDist: (x, z) => Math.hypot(x - LOOKOUT_HILL.x, z - LOOKOUT_HILL.z) - 11,
    edgeWidth: 6
  });
});

// =========================================================
// UITKIJKTOREN OP DE HOOGSTE BOSHEUVEL (langs het Timber Trail)
// =========================================================
// Gekozen ontwerp U2: houten brandwachttoren zoals in de Amerikaanse staatsbossen. Vier zware houten poten die naar
// boven toe naar binnen lopen, op elk vlak X-schoren en liggers, een houten trap in vijf zigzaggende stukken met
// bordessen, een omloop met reling, een cabine met brede ramen rondom en opgeklapte luiken erboven, groen schilddak.
function buildFireLookout() {
  const x = LOOKOUT_HILL.x;
  const z = LOOKOUT_HILL.z;
  const baseY = getTerrainHeight(x, z);
  const g = new THREE.Group();
  const woodMat = registerSeasonalMat(0x7a4a2a, 0x8a6a55);
  const darkWoodMat = makeToonMat(0x5a3520);
  const stairMat = makeToonMat(0xb08a5a);
  const cabinMat = registerSeasonalMat(0xb58a5c, 0xd8c8b8);
  const trimMat = makeToonMat(0xf7ead9);
  const greenMat = registerSeasonalMat(0x2f5e3f, 0xf2f6fb);
  const shutterMat = makeToonMat(0x2f5e3f);
  const stoneMat = makeToonMat(0x8d8379);
  const up = new THREE.Vector3(0, 1, 0);
  // balk van punt a naar punt b
  const beam = (a, b, w, mat, line = 0.025) => {
    const dir = b.clone().sub(a);
    const m = createOutlinedMesh(new THREE.BoxGeometry(w, dir.length(), w), mat, line, false);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(up, dir.normalize());
    g.add(m);
    return m;
  };
  const box = (w, h, d, mat, px, py, pz, line = 0.03) => {
    const m = createOutlinedMesh(new THREE.BoxGeometry(w, h, d), mat, line, false);
    m.position.set(px, py, pz);
    g.add(m);
    return m;
  };

  const legH = 12.0;
  const footHalf = 2.9;
  const topHalf = 1.7;
  const halfAt = (y) => THREE.MathUtils.lerp(footHalf, topHalf, y / legH);
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  corners.forEach(([sx, sz]) => {
    // poot van de eigen grondhoogte (iets ingegraven) tot onder de omloop, op een betonnen poer
    const footY = getTerrainHeight(x + sx * footHalf, z + sz * footHalf) - baseY - 0.35;
    beam(new THREE.Vector3(sx * footHalf, footY, sz * footHalf), new THREE.Vector3(sx * topHalf, legH + 0.05, sz * topHalf), 0.36, woodMat, 0.035);
    box(0.8, 0.6, 0.8, stoneMat, sx * footHalf, footY + 0.5, sz * footHalf);
  });
  // drie vakken: op elk vlak een ligger en een X-schoor
  const levels = [0.6, 4.4, 8.2, legH - 0.1];
  for (let k = 0; k < 4; k++) {
    const [ax, az] = corners[k], [bx, bz] = corners[(k + 1) % 4];
    for (let i = 0; i < 3; i++) {
      const y0 = levels[i], y1 = levels[i + 1];
      const h0 = halfAt(y0), h1 = halfAt(y1);
      beam(new THREE.Vector3(ax * h0, y0, az * h0), new THREE.Vector3(bx * h1, y1, bz * h1), 0.16, darkWoodMat);
      beam(new THREE.Vector3(bx * h0, y0, bz * h0), new THREE.Vector3(ax * h1, y1, az * h1), 0.16, darkWoodMat);
      if (i > 0) beam(new THREE.Vector3(ax * h0, y0, az * h0), new THREE.Vector3(bx * h0, y0, bz * h0), 0.2, darkWoodMat);
    }
  }
  // trap: vijf steile stukken heen en weer (x-richting), met een bordes aan elk eind
  const flights = 5;
  const rise = legH / flights;
  for (let f = 0; f < flights; f++) {
    const dir = f % 2 === 0 ? 1 : -1;
    const zc = f % 2 === 0 ? -0.5 : 0.5;
    const y0 = f * rise + 0.15, y1 = (f + 1) * rise;
    const x0 = -dir * 1.15, x1 = dir * 1.15;
    // twee trapbomen en treden ertussen
    [-0.42, 0.42].forEach((o) => beam(new THREE.Vector3(x0, y0, zc + o), new THREE.Vector3(x1, y1, zc + o), 0.12, stairMat, 0.02));
    for (let s = 1; s < 9; s++) {
      const t = s / 9;
      box(0.26, 0.06, 0.84, stairMat, THREE.MathUtils.lerp(x0, x1, t), THREE.MathUtils.lerp(y0, y1, t), zc, 0.012);
    }
    // leuning aan de buitenkant
    const ro = zc + (f % 2 === 0 ? -0.45 : 0.45);
    beam(new THREE.Vector3(x0, y0 + 0.95, ro), new THREE.Vector3(x1, y1 + 0.95, ro), 0.06, darkWoodMat, 0.015);
    // bordes bovenaan dit stuk (het laatste komt uit in het luik van de omloop)
    if (f < flights - 1) box(0.9, 0.12, 2.0, stairMat, x1 + dir * 0.45, y1, 0, 0.02);
  }
  // omloop met reling
  const deckHalf = topHalf + 1.0;
  box(deckHalf * 2, 0.3, deckHalf * 2, darkWoodMat, 0, legH + 0.15, 0, 0.04);
  const railY = legH + 0.3;
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    // bovenregel en tussenregel over de hele zijde
    [1.0, 0.5].forEach((h, i) => {
      const r = box(deckHalf * 2, i === 0 ? 0.1 : 0.06, i === 0 ? 0.12 : 0.06, woodMat, sa * (deckHalf - 0.05), railY + h, ca * (deckHalf - 0.05), 0.015);
      r.rotation.y = a;
    });
    for (let p = -3; p <= 3; p++) {
      const t = (p / 3) * (deckHalf - 0.05);
      box(0.1, 1.0, 0.1, woodMat, sa * (deckHalf - 0.05) + ca * t, railY + 0.5, ca * (deckHalf - 0.05) - sa * t, 0.012);
    }
  }
  // cabine: plankenwand onder, brede ramen rondom, crème lijsten
  const cabHalf = 2.0;
  const cabY = railY;
  box(cabHalf * 2, 1.0, cabHalf * 2, cabinMat, 0, cabY + 0.5, 0, 0.04);
  box(cabHalf * 2 + 0.08, 0.1, cabHalf * 2 + 0.08, trimMat, 0, cabY + 1.05, 0, 0.02);
  box(cabHalf * 2, 0.45, cabHalf * 2, cabinMat, 0, cabY + 2.45, 0, 0.03);
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz]) => box(0.18, 1.45, 0.18, trimMat, sx * (cabHalf - 0.05), cabY + 1.82, sz * (cabHalf - 0.05), 0.02));
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const win = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(cabHalf * 2 - 0.3, 1.1), warmWindowMat));
    win.position.set(Math.sin(a) * (cabHalf + 0.01), cabY + 1.7, Math.cos(a) * (cabHalf + 0.01));
    win.rotation.y = a;
    g.add(win);
    houseWindows.push({ mesh: win, timer: Math.random() * 10 });
    // twee stijlen in het raam
    [-0.6, 0.6].forEach((o) => {
      const st = box(0.08, 1.1, 0.06, trimMat, Math.sin(a) * (cabHalf + 0.03) + Math.cos(a) * o, cabY + 1.7, Math.cos(a) * (cabHalf + 0.03) - Math.sin(a) * o, 0.01);
      st.rotation.y = a;
    });
    // opgeklapt luik boven het raam (schuin naar buiten, als zonnescherm)
    const sh = box(cabHalf * 2 - 0.1, 0.08, 1.1, shutterMat, Math.sin(a) * (cabHalf + 0.48), cabY + 2.55, Math.cos(a) * (cabHalf + 0.48), 0.02);
    sh.rotation.y = a;
    sh.rotateX(0.38);
  }
  // groen schilddak met overstek en een bliksemafleider op de top
  const roof = createOutlinedMesh(new THREE.ConeGeometry(3.4, 1.7, 4), greenMat, 0.045);
  roof.position.y = cabY + 2.68 + 0.85;
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  beam(new THREE.Vector3(0, cabY + 4.2, 0), new THREE.Vector3(0, cabY + 5.0, 0), 0.05, darkWoodMat, 0.012);

  g.position.set(x, baseY, z);
  scene.add(g);
  hardColliders.push({ x, z, r: 3.3 });
}

buildFireLookout();

// =========================================================
// MOOSE LAKE: STEIGER BIJ DE LODGE
// =========================================================
function buildMoosePier() {
  const lodge = ruralLots.find((l) => l.tag === 'moose_lodge');
  const dirX = lodge ? MOOSE_LAKE.x - lodge.x : -1;
  const dirZ = lodge ? MOOSE_LAKE.z - lodge.z : 0;
  const len = Math.hypot(dirX, dirZ) || 1;
  const ux = -dirX / len;
  const uz = -dirZ / len;
  // Van de oever (r+1) het meer in
  const x1 = MOOSE_LAKE.x + ux * (MOOSE_LAKE.r + 1.5);
  const z1 = MOOSE_LAKE.z + uz * (MOOSE_LAKE.r + 1.5);
  const x2 = MOOSE_LAKE.x + ux * (MOOSE_LAKE.r - 9);
  const z2 = MOOSE_LAKE.z + uz * (MOOSE_LAKE.r - 9);
  const plankMat = makeToonMat(0x8a6a44);
  const postMat = makeToonMat(0x5c432b);
  const baseY = WATER_LEVEL + 0.34;
  const deckLen = Math.hypot(x2 - x1, z2 - z1);
  const deck = createOutlinedMesh(new THREE.BoxGeometry(2.0, 0.22, deckLen), plankMat, 0.035, false, true);
  deck.position.set((x1 + x2) * 0.5, baseY, (z1 + z2) * 0.5);
  deck.rotation.y = Math.atan2(x2 - x1, z2 - z1);
  scene.add(deck);
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    [-0.85, 0.85].forEach((side) => {
      const px = THREE.MathUtils.lerp(x1, x2, t) + -uz * side;
      const pz = THREE.MathUtils.lerp(z1, z2, t) + ux * side;
      const pile = createOutlinedMesh(new THREE.CylinderGeometry(0.1, 0.13, 2.2, 6), postMat, 0.02, false);
      pile.position.set(px, baseY - 1.0, pz);
      scene.add(pile);
    });
  }
  // Roeibootje aan de steiger
  const boat = new THREE.Group();
  const hull = createOutlinedMesh(new THREE.BoxGeometry(1.3, 0.45, 3.2), makeToonMat(0xc2502f), 0.04);
  hull.position.y = 0.1;
  boat.add(hull);
  const seat = createOutlinedMesh(new THREE.BoxGeometry(1.2, 0.1, 0.4), plankMat, 0.02, false);
  seat.position.y = 0.36;
  boat.add(seat);
  boat.position.set(x2 + -uz * 2.0, WATER_LEVEL + 0.05, z2 + ux * 2.0);
  boat.rotation.y = Math.atan2(x2 - x1, z2 - z1);
  scene.add(boat);
}
buildMoosePier();

// =========================================================
// STRANDWACHTTORENS OP DE ZANDSTRANDEN
// =========================================================
// Gekozen ontwerp S1 (Californische strandwachttoren): een pastelblauw hutje op witte palen met schoren, ramen
// rondom, een dekje met reling naar zee (+z), een schuine loopplank naar het strand aan de achterkant, een geel
// dak, een vlaggenmast met rode vlag en een reddingsboei aan de zijgevel.
function buildLifeguardTower(x, z, faceYaw) {
  const g = new THREE.Group();
  const whiteMat = registerSeasonalMat(0xf3efe6, 0xffffff);
  const blueMat = makeToonMat(0x5fb0d8);
  const roofMat = registerSeasonalMat(0xf2c14e, 0xf2f6fb);
  const glassMat = makeToonMat(0x2f4f5f);
  const ringMat = makeToonMat(0xff6a3a);
  const redMat = makeToonMat(0xd9452f);
  const up = new THREE.Vector3(0, 1, 0);
  const box = (w, h, d, mat, px, py, pz, line = 0.025) => {
    const m = createOutlinedMesh(new THREE.BoxGeometry(w, h, d), mat, line, false);
    m.position.set(px, py, pz);
    g.add(m);
    return m;
  };
  const beam = (a, b, w, mat, line = 0.015) => {
    const dir = b.clone().sub(a);
    const m = createOutlinedMesh(new THREE.BoxGeometry(w, dir.length(), w), mat, line, false);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(up, dir.normalize());
    g.add(m);
  };
  const FY = 2.4; // vloer
  // palen (tot in het zand) met schoren onder hut en dek
  [[-1.2, -1.0], [1.2, -1.0], [-1.2, 1.0], [1.2, 1.0], [-1.2, 2.6], [1.2, 2.6]].forEach(([lx, lz]) => box(0.2, FY + 0.4, 0.2, whiteMat, lx, FY / 2 - 0.2, lz, 0.02));
  [-1.2, 1.2].forEach((lx) => {
    beam(new THREE.Vector3(lx, 0.2, -1.0), new THREE.Vector3(lx, FY - 0.15, 1.0), 0.1, whiteMat);
    beam(new THREE.Vector3(lx, 0.2, 1.0), new THREE.Vector3(lx, FY - 0.15, -1.0), 0.1, whiteMat);
  });
  [-1.0, 1.0].forEach((lz) => beam(new THREE.Vector3(-1.2, 0.2, lz), new THREE.Vector3(1.2, FY - 0.15, lz), 0.1, whiteMat));
  // vloer: hut en dek naar zee
  box(2.8, 0.16, 4.1, whiteMat, 0, FY, 0.75, 0.025);
  // reling om het dek
  [-1.3, 1.3].forEach((lx) => box(0.07, 0.07, 1.6, whiteMat, lx, FY + 1.0, 1.95, 0.012));
  box(2.67, 0.07, 0.07, whiteMat, 0, FY + 1.0, 2.75, 0.012);
  [[-1.3, 1.2], [-1.3, 2.75], [1.3, 1.2], [1.3, 2.75], [0, 2.75], [-0.65, 2.75], [0.65, 2.75], [-1.3, 2.0], [1.3, 2.0]].forEach(([lx, lz]) => box(0.07, 1.0, 0.07, whiteMat, lx, FY + 0.5, lz, 0.01));
  // hut: blauwe planken, ramen rondom, witte hoeklatten
  const HW = 2.4, HD = 2.2, HH = 2.2;
  box(HW, HH, HD, blueMat, 0, FY + 0.08 + HH / 2, 0, 0.035);
  [[0, HD / 2 + 0.01, 0], [0, -HD / 2 - 0.01, 0], [HW / 2 + 0.01, 0, 1], [-HW / 2 - 0.01, 0, 1]].forEach(([a, b, side]) => {
    const w = side ? HD - 0.5 : HW - 0.5;
    const m = box(side ? 0.04 : w, 0.85, side ? w : 0.04, glassMat, side ? a : 0, FY + 1.55, side ? 0 : b, 0.015);
    m.position.x = side ? a : 0;
  });
  box(0.9, 1.95, 0.05, whiteMat, 0, FY + 0.08 + 0.98, HD / 2 + 0.02, 0.015); // deur naar het dek
  box(0.75, 1.0, 0.03, glassMat, 0, FY + 1.6, HD / 2 + 0.05, 0.01);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => box(0.1, HH, 0.1, whiteMat, sx * HW / 2, FY + 0.08 + HH / 2, sz * HD / 2, 0.012));
  // geel dak met overstek, iets schuin naar achter
  const roof = box(HW + 0.9, 0.18, HD + 1.0, roofMat, 0, FY + 0.08 + HH + 0.15, 0.1, 0.03);
  roof.rotation.x = -0.08;
  // vlaggenmast met rode vlag
  box(0.06, 2.2, 0.06, whiteMat, -0.8, FY + HH + 1.3, -0.6, 0.012);
  const flag = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.03), new THREE.MeshBasicMaterial({ color: 0xd9452f, side: THREE.DoubleSide })), 0.012);
  flag.position.set(-0.38, FY + HH + 2.1, -0.6);
  g.add(flag);
  // reddingsboei aan de zijgevel
  const ring = createOutlinedMesh(new THREE.TorusGeometry(0.32, 0.09, 6, 14), ringMat, 0.015, false);
  ring.position.set(HW / 2 + 0.1, FY + 1.0, -0.5);
  ring.rotation.y = Math.PI / 2;
  g.add(ring);
  // loopplank naar het strand aan de achterkant (land)
  const rampLen = 4.6;
  const ramp = box(0.9, 0.1, rampLen, whiteMat, 0, FY / 2, -1.1 - Math.cos(Math.asin(FY / rampLen)) * rampLen / 2, 0.02);
  ramp.rotation.x = -Math.asin(FY / rampLen);
  for (let k = 1; k < 7; k++) {
    const t = k / 7;
    box(0.9, 0.05, 0.06, redMat, 0, FY * (1 - t) + 0.08, -1.1 - Math.cos(Math.asin(FY / rampLen)) * rampLen * t, 0.008);
  }

  g.position.set(x, getTerrainHeight(x, z), z);
  g.rotation.y = faceYaw;
  scene.add(g);
  hardColliders.push({ x, z, r: 1.7 });
}
function buildBeachTowers() {
  let placed = 0;
  const usedThetas = [];
  for (let k = 0; k < 360 && placed < 5; k++) {
    const theta = -Math.PI + (k / 360) * Math.PI * 2 + 0.31;
    if (usedThetas.some((t) => Math.abs(t - theta) < 0.6)) continue;
    const r = getCoastRadius(theta) - 5;
    const x = ISLAND_CENTER.x + Math.cos(theta) * r;
    const z = ISLAND_CENTER.z + Math.sin(theta) * r;
    if (getCliffinessAt(x, z) > 0.12) continue;
    const y = getTerrainHeight(x, z);
    if (y < 0.05 || y > 0.9) continue;
    if (getDistToRivers(x, z) < 12) continue;
    // kijkt uit over zee
    buildLifeguardTower(x, z, Math.atan2(Math.cos(theta), Math.sin(theta)));
    usedThetas.push(theta);
    placed++;
  }
}
buildBeachTowers();

// =========================================================
// WEGWIJZERS VOOR HET NIEUWE WEGENNET
// =========================================================
function signAlong(curve, u, sideSign, lines, flip = false, kind = 'route') {
  const pt = curve.getPointAt(u);
  const tan = curve.getTangentAt(u);
  const len = Math.hypot(tan.x, tan.z) || 1;
  const tx = tan.x / len;
  const tz = tan.z / len;
  const x = pt.x + -tz * sideSign * 7.0;
  const z = pt.z + tx * sideSign * 7.0;
  createRoadSign(x, z, getTerrainHeight(x, z), Math.atan2(flip ? -tx : tx, flip ? -tz : tz), lines, kind);
}

// Zoek een plek langs de weg die niet op/naast een brug ligt
function clearDistAlong(def, startM, dirSign) {
  const L = def.curve.getLength();
  for (let d = startM; d < startM + 60; d += 3) {
    const u = dirSign > 0 ? d / L : 1 - d / L;
    const onOrNear = def.bridges.some((b) => Math.abs(u - b.uCenter) * L < b.uHalfSpan * L + 8);
    if (!onOrNear) return u;
  }
  return dirSign > 0 ? startM / L : 1 - startM / L;
}

connectorRoads.forEach((c) => {
  const uStart = clearDistAlong(c, 24, 1);
  const uEnd = clearDistAlong(c, 24, -1);
  // Bij het begin (vanuit het binnenland): wijst naar de kust
  signAlong(c.curve, uStart, 1, ['COAST HWY', 'Coast road'], true);
  // Bij het eind (vanaf de kust): wijst naar Pinewood
  signAlong(c.curve, uEnd, 1, ['PINEWOOD', 'Downtown']);
});

signAlong(timberTrail.curve, clearDistAlong(timberTrail, 24, 1), 1, ['TIMBER TRAIL', 'Lookout tower'], true);
signAlong(timberTrail.curve, clearDistAlong(timberTrail, 24, -1), 1, ['TIMBER TRAIL', 'Lookout tower']);

// geen wegwijzer bij Moose Lake Lodge: de naam staat op het oprijdak, dat je vanaf de weg leest

RING_BRIDGES.filter((b) => b.type === 'suspension').forEach((b) => {
  const ringLen = ringCurve.getLength();
  signAlong(ringCurve, (b.uCenter - b.uHalfSpan - 22 / ringLen + 1) % 1, -1, ['PINEWOOD BRIDGE', 'Pine River']);
  signAlong(ringCurve, (b.uCenter + b.uHalfSpan + 22 / ringLen) % 1, -1, ['PINEWOOD BRIDGE', 'Pine River'], true);
});

export const ISLAND_STATS = { forestCount };

// (geen wegwijzer bij de inrit van de Pinewood Mall: de PINEWOOD MALL-zuil aan de weg zegt het al)

// Blauwe wegwijzer (voorziening) naar het ziekenhuis aan het begin van Hospital Drive
{
  const hd = coastRoads.find((c) => c.id === 'hospital_drive');
  if (hd) signAlong(hd.curve, clearDistAlong(hd, 24, 1), 1, ['HOSPITAL', 'Emergency'], true, 'service');
}

// Wegwijzers voor de zijtakken
branchRoads.forEach((road) => {
  const names = road.id === 'pine_river_road' ? ['PINE RIVER RD', 'River & forest'] : ['PRAIRIE ROAD', 'Moose Lake · Beach'];
  signAlong(road.curve, clearDistAlong(road, 24, 1), 1, names, true);
  signAlong(road.curve, clearDistAlong(road, 24, -1), 1, names);
});

// Groen rond Pine Coffee: het kioskje ligt aan de rand van het bos, met een luchtige bosrand achter en opzij
ruralLots.filter((l) => l.type === 'coffee').forEach((lot, i) => {
  {
    const c0 = { x: lot.x + -14 * Math.sin(lot.yaw), z: lot.z - 14 * Math.cos(lot.yaw) };
    plantForestPatch({
      cx: c0.x, cz: c0.z, r: 50, seed: 17 + i * 31, coverage: 0.72, coreGap: 2.8, edgeGap: 3.6,
      blocked: (x, z) => {
        if (lotBoxDist(lot, x, z, lot.flatBox) < edgeWobble(x, z, 0.8)) return true;
        const [lx, lz] = lotLocal(lot, x, z);
        if (lz > 6 && Math.abs(lx) < 16) return true; // de voorkant en de inrit open
        return ruralLots.some((o) => o !== lot && o.flatBox && lotBoxDist(o, x, z, o.flatBox) < edgeWobble(x, z, 6));
      },
      edgeDist: (x, z) => lotBoxDist(lot, x, z),
      edgeWidth: 3
    });
  }
});

// Grasstrook tussen de weg en het parkeerterrein van de mall: losse bomen en struiken in groepjes (geen rij langs de
// weg), buiten de haag en de lantaarns, vrij van de zuil en de inrit (plantForestPatch houdt de weg zelf vrij)
{
  const lot = ruralLots.find((l) => l.type === 'store');
  if (lot) {
    const c = Math.cos(lot.yaw), sn = Math.sin(lot.yaw);
    const cx = lot.x + 6 * c + 25 * sn, cz = lot.z - 6 * sn + 25 * c;
    plantForestPatch({
      cx, cz, r: 50, seed: 53, coverage: 0.62, coreGap: 3.6, edgeGap: 5.0, pineShare: 0.45, minCharacter: 0.75,
      blocked: (x, z) => {
        const [lx, lz] = lotLocal(lot, x, z);
        // achter de haag (parkeerterrein tot lz 22,9, zie buildGeneralStore)
        if (lz < 25.6 + edgeWobble(x, z, 0, 1.2) || lx < -31 || lx > 44.5) return true;
        return Math.hypot(lx + 1.1, lz - 26.3) < 4.2; // de zuil (en de sneeuwpop ernaast) blijft vrij te zien
      }
    });
  }
}
