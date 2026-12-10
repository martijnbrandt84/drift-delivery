import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat } from '../core/scene-setup.js';
import { WATER_LEVEL } from '../world/roads.js';
import { COAST_OUTLINES } from '../world/coast-data.js';
import { getTerrainHeight, getLocalSlope } from '../world/terrain.js';
import { makeBodyGeo, addEyes, kitVertexMat } from './animal-kit.js';
import { markDynamic } from '../core/static.js';
import { threat, threatDist } from '../player/state.js';

// =========================================================
// ZEEHONDEN (gewone zeehond, ~1,75 m): drie groepjes op de rotsjes en het eilandje voor de kust (12 samen).
// Ze liggen op de stenen net boven het water, tillen af en toe kop en achterflippers op (de "banaan"), kijken op
// als je nadert en glijden het water in als je te dichtbij komt (ook bij een laag overvliegend vliegtuig). In het
// water zwemmen ze rondjes met alleen de kop erboven; als het weer rustig is, kruipen ze terug op hun plek.
// Huisstijl zoogdieren: rond lijf, tweekleurig (donkere gevlekte rug, lichte buik), lichte snuit, ronde donkere
// neus, comic-ogen (EYE_RULES).
// =========================================================
const BACK = new THREE.Color(0x6c7d8c);
const SPOT = new THREE.Color(0x56677a);
const BELLY = new THREE.Color(0xd3cab8);
const spotNoise = (x, y, z) => Math.sin(x * 23.1 + z * 7.3) * Math.sin(y * 17.7 - z * 11.9) * Math.sin(x * 5.1 + y * 9.4 + z * 13.3);

const sealBodyGeo = makeBodyGeo({
  len: 0.7, h: 0.29, w: 0.33, segW: 28, segH: 18,
  hBumps: [[-0.12, -0.95, 0.45], [0.03, 0.35, 0.4]], wBumps: [[-0.15, -0.9, 0.5], [0.03, 0.35, 0.4]],
  lifts: [[0.03, 0.55, 0.35], [0.04, -0.95, 0.2]],
  colorAt: (x, y, z, c) => {
    if (y < -0.25) c.copy(BELLY);
    else c.copy(spotNoise(x, y, z) > 0.55 ? SPOT : BACK);
  }
});
const sealHeadGeo = makeBodyGeo({
  len: 0.24, h: 0.21, w: 0.23, segW: 20, segH: 14,
  colorAt: (x, y, z, c) => { c.copy(y < -0.35 || z > 0.75 ? BELLY : BACK); }
});
const muzzleMat = makeToonMat(0xd9d0c0);
const noseMat = makeToonMat(0x2a2422);
const flipperMat = makeToonMat(0x56677a);

function createSeal() {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group(); // kantelt bij het voortbewegen op het land
  bodyPivot.position.y = 0.27;
  root.add(bodyPivot);
  const body = createOutlinedMesh(sealBodyGeo, kitVertexMat, 0.02, false, false);
  bodyPivot.add(body);
  // kop op een nek-scharnier vóór op het lijf
  const neck = new THREE.Group();
  neck.position.set(0, 0.08, 0.62);
  bodyPivot.add(neck);
  const head = new THREE.Group();
  head.position.set(0, 0.1, 0.16);
  neck.add(head);
  head.add(createOutlinedMesh(sealHeadGeo, kitVertexMat, 0.014, false, false));
  const muzzle = createOutlinedMesh(new THREE.SphereGeometry(0.09, 12, 8), muzzleMat, 0.01, false, false);
  muzzle.scale.set(1.15, 0.8, 0.9);
  muzzle.position.set(0, -0.05, 0.2);
  head.add(muzzle);
  const nose = createOutlinedMesh(new THREE.SphereGeometry(0.035, 10, 6), noseMat, 0.006, false, false);
  nose.position.set(0, -0.005, 0.285);
  head.add(nose);
  addEyes(head, { name: 'zeehond', headW: 0.46, x: 0.1, y: 0.07, z: 0.13, r: 0.05, yaw: 0.75, embed: 0.3, onto: { geo: sealHeadGeo } });
  // voorflippers opzij onder de borst
  [-1, 1].forEach((sd) => {
    const f = createOutlinedMesh(new THREE.SphereGeometry(0.1, 10, 6), flipperMat, 0.01, false, false);
    f.scale.set(0.45, 0.25, 1.1);
    f.position.set(sd * 0.27, -0.17, 0.3);
    f.rotation.y = sd * 0.5;
    bodyPivot.add(f);
  });
  // achterflippers tegen elkaar aan het eind van het lijf, op een scharnier (gaan omhoog bij de banaan)
  const tail = new THREE.Group();
  tail.position.set(0, -0.02, -0.66);
  bodyPivot.add(tail);
  [-1, 1].forEach((sd) => {
    const f = createOutlinedMesh(new THREE.SphereGeometry(0.12, 10, 6), flipperMat, 0.01, false, false);
    f.scale.set(0.7, 0.2, 1.2);
    f.position.set(sd * 0.07, 0, -0.12);
    f.rotation.y = sd * 0.25;
    tail.add(f);
  });
  return { root, bodyPivot, neck, tail };
}

// ---- plekken: op de stenen net boven het water, met water vlakbij ----
const outlineCenter = (o) => {
  let x = 0, z = 0;
  for (let k = 0; k < o.length; k += 2) { x += o[k]; z += o[k + 1]; }
  return { x: (x * 2) / o.length, z: (z * 2) / o.length };
};
// vast toeval per groep (de plekken liggen elke keer hetzelfde)
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const isWater = (x, z) => getTerrainHeight(x, z) < WATER_LEVEL + 0.02;
function haulSpots(cx, cz, rMax, n, seed) {
  const rand = rng(seed);
  const out = [];
  for (let k = 0; k < 2000 && out.length < n; k++) {
    const a = rand() * Math.PI * 2, r = rand() * rMax;
    const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
    const y = getTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.15 || y > WATER_LEVEL + 2.4) continue;
    if (getLocalSlope(x, z, 0.9) > 0.55) continue;
    // water binnen 6 m: daar glijden ze in
    let water = null;
    for (let d = 1; d <= 6 && !water; d += 0.5) {
      for (let j = 0; j < 12; j++) {
        const b = (j / 12) * Math.PI * 2;
        const wx = x + Math.sin(b) * d, wz = z + Math.cos(b) * d;
        if (isWater(wx, wz)) { water = { x: wx + Math.sin(b) * 2.5, z: wz + Math.cos(b) * 2.5 }; break; }
      }
    }
    if (!water) continue;
    if (out.some((p) => Math.hypot(p.x - x, p.z - z) < 2.2)) continue;
    out.push({ x, z, y, water, yaw: Math.atan2(water.x - x, water.z - z) + Math.PI + (rand() - 0.5) * 1.6 });
  }
  return out;
}
// groep op het eiland/rotsje: plekken langs de kant die naar het grote eiland kijkt
function groupAt(outline, n, seed) {
  const c = outlineCenter(outline);
  const dx = 0 - c.x, dz = 110 - c.z, dl = Math.hypot(dx, dz);
  // van het midden naar de kust in de richting van het grote eiland
  let sx = c.x, sz = c.z;
  for (let d = 0; d < 80; d += 1) {
    const x = c.x + (dx / dl) * d, z = c.z + (dz / dl) * d;
    if (isWater(x, z)) break;
    sx = x; sz = z;
  }
  return haulSpots(sx, sz, 14, n, seed);
}

// platte rotsplateaus net boven het water aan de voet van een steil rotsje (daar liggen zeehonden in het echt ook):
// vaste stenen, aan de kant van het grote eiland, 2-5 m uit de kust
const ledgeMat = makeToonMat(0x8f8a80);
const LEDGE_TOP = WATER_LEVEL + 0.34;
function ledgeSpots(outline, n, seed) {
  const rand = rng(seed);
  const c = outlineCenter(outline);
  const base = Math.atan2(0 - c.x, 110 - c.z);
  const out = [];
  for (let k = 0; k < 60 && out.length < n; k++) {
    const a = base + (rand() - 0.5) * 1.6;
    // van het midden naar buiten tot het water, dan nog 2-5 m
    let d = 0;
    while (d < 80 && !isWater(c.x + Math.sin(a) * d, c.z + Math.cos(a) * d)) d += 0.5;
    d += 2 + rand() * 3;
    const x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d;
    if (!isWater(x, z) || out.some((p) => Math.hypot(p.x - x, p.z - z) < 3.4)) continue;
    const rock = createOutlinedMesh(new THREE.DodecahedronGeometry(1.7, 0), ledgeMat, 0.04, false, false);
    rock.scale.set(1.0, 0.32, 0.8);
    rock.rotation.y = rand() * Math.PI;
    rock.position.set(x, LEDGE_TOP - 0.55, z);
    scene.add(rock);
    const wx = x + Math.sin(a) * 3.2, wz = z + Math.cos(a) * 3.2;
    out.push({ x, z, y: LEDGE_TOP, ledge: true, water: { x: wx, z: wz }, yaw: a + Math.PI / 2 + (rand() - 0.5) });
  }
  return out;
}

export const seals = [];
const groups = [];
// eilandje (5), zuidwestelijk rotsje (4), noordwestelijk rotsje (3): eerst plekken op de stenen zelf, aangevuld
// met platte rotsplateaus aan de voet
[[1, 5, 11], [2, 4, 23], [3, 3, 37]].forEach(([oi, n, seed]) => {
  const outline = COAST_OUTLINES[oi];
  if (!outline) return;
  const spots = groupAt(outline, n, seed);
  if (spots.length < n) spots.push(...ledgeSpots(outline, n - spots.length, seed + 5));
  if (!spots.length) return;
  const home = outlineCenter(outline);
  const grp = { home, seals: [] };
  const rand = rng(seed * 7);
  spots.forEach((sp) => {
    const s = createSeal();
    scene.add(s.root);
    markDynamic(s.root); // beweegt (zie core/static.js)
    s.root.position.set(sp.x, sp.y, sp.z);
    s.root.rotation.y = sp.yaw;
    // zwemgebied: een stuk zee voor de plek
    const ox = sp.water.x - sp.x, oz = sp.water.z - sp.z, ol = Math.hypot(ox, oz) || 1;
    sp.pool = { x: sp.water.x + (ox / ol) * 6, z: sp.water.z + (oz / ol) * 6 };
    Object.assign(s, { spot: sp, state: 'rest', timer: 2 + rand() * 6, pose: 'down', phase: rand() * 10, calm: 0, wp: null, leg: 0 });
    seals.push(s);
    grp.seals.push(s);
  });
  groups.push(grp);
});

const lerpAng = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

// lijf over het land bewegen (rupsend: het lijf golft) of door het water (kop boven water)
function moveToward(s, tx, tz, speed, dt, elapsed, inWater) {
  const p = s.root.position;
  const dx = tx - p.x, dz = tz - p.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.15) return true;
  const step = Math.min(d, speed * dt);
  p.x += (dx / d) * step;
  p.z += (dz / d) * step;
  s.root.rotation.y = lerpAng(s.root.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 4));
  const ground = getTerrainHeight(p.x, p.z);
  if (s.spot.ledge && !inWater && Math.hypot(p.x - s.spot.x, p.z - s.spot.z) < 1.6) {
    p.y = s.spot.y;
    s.bodyPivot.rotation.x = Math.sin(elapsed * 9 + s.phase) * 0.12;
  } else if (inWater || ground < WATER_LEVEL) {
    p.y = Math.max(ground, WATER_LEVEL - 0.26) + Math.sin(elapsed * 2 + s.phase) * 0.03;
    s.bodyPivot.rotation.x = 0;
  } else {
    p.y = ground;
    s.bodyPivot.rotation.x = Math.sin(elapsed * 9 + s.phase) * 0.12; // rupsen
  }
  return false;
}

export function updateSeals(dt, elapsed, px, pz, playerSpeed) {
  groups.forEach((grp) => {
    const d2 = (grp.home.x - px) ** 2 + (grp.home.z - pz) ** 2;
    const awake = d2 < 220 * 220;
    grp.seals.forEach((s) => {
      s.root.matrixWorldAutoUpdate = awake;
      s.root.visible = d2 < 300 * 300;
    });
    if (!awake) return;
    grp.seals.forEach((s) => updateSeal(s, dt, elapsed, px, pz, playerSpeed));
  });
}

function updateSeal(s, dt, elapsed, px, pz, playerSpeed) {
  const p = s.root.position;
  const d = threatDist(Math.hypot(p.x - px, p.z - pz));
  const near = d < 22 + threat.loud * 0.5 && (playerSpeed > 0.5 || threat.alt > 0);
  const watching = d < 45 + threat.loud;
  s.timer -= dt;
  if (s.state === 'rest') {
    // rusten: kop laag; af en toe opkijken of de banaan (kop en achterflippers omhoog)
    let headUp = 0, tailUp = 0, look = 0;
    if (watching) {
      headUp = 0.55;
      const want = Math.atan2(px - p.x, pz - p.z) - s.root.rotation.y;
      look = Math.max(-1.0, Math.min(1.0, Math.atan2(Math.sin(want), Math.cos(want))));
    } else if (s.pose === 'look') {
      headUp = 0.45;
      look = Math.sin(elapsed * 0.7 + s.phase) * 0.7;
    } else if (s.pose === 'banana') {
      headUp = 0.5;
      tailUp = 0.55;
    }
    if (s.timer <= 0) {
      const r = Math.random();
      s.pose = r < 0.45 ? 'down' : r < 0.8 ? 'look' : 'banana';
      s.timer = 3 + Math.random() * 6;
    }
    s.neck.rotation.x = THREE.MathUtils.lerp(s.neck.rotation.x, -headUp, Math.min(1, dt * 3));
    s.neck.rotation.y = THREE.MathUtils.lerp(s.neck.rotation.y, look, Math.min(1, dt * 3));
    s.tail.rotation.x = THREE.MathUtils.lerp(s.tail.rotation.x, -tailUp, Math.min(1, dt * 2.5));
    s.bodyPivot.rotation.x = 0;
    if (near) {
      s.state = 'dive';
      s.tail.rotation.x = 0;
    }
  } else if (s.state === 'dive') {
    // naar het water rupsen en erin glijden
    s.neck.rotation.x = THREE.MathUtils.lerp(s.neck.rotation.x, -0.25, Math.min(1, dt * 4));
    s.neck.rotation.y = 0;
    if (moveToward(s, s.spot.water.x, s.spot.water.z, 2.2, dt, elapsed, false)) {
      s.state = 'swim';
      s.angle = Math.atan2(p.x - s.spot.water.x, p.z - s.spot.water.z);
      s.calm = 0;
    }
  } else if (s.state === 'swim') {
    // rondzwemmen in het zwemgebied voor de plek, alleen de kop boven water; terug als het een tijd rustig is
    if (!s.wp) {
      for (let k = 0; k < 12 && !s.wp; k++) {
        const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 6;
        const x = s.spot.pool.x + Math.sin(a) * r, z = s.spot.pool.z + Math.cos(a) * r;
        if (isWater(x, z)) s.wp = { x, z };
      }
      if (!s.wp) s.wp = { x: s.spot.water.x, z: s.spot.water.z };
    }
    if (moveToward(s, s.wp.x, s.wp.z, 0.9, dt, elapsed, true)) s.wp = null;
    s.neck.rotation.x = THREE.MathUtils.lerp(s.neck.rotation.x, -0.6, Math.min(1, dt * 3));
    s.calm = watching ? 0 : s.calm + dt;
    if (s.calm > 14) { s.state = 'return'; s.leg = 0; }
  } else if (s.state === 'return') {
    if (near) { s.state = 'swim'; s.calm = 0; s.wp = null; return; }
    // eerst naar het water voor de plek, dan de stenen op
    if (s.leg === 0) {
      if (moveToward(s, s.spot.water.x, s.spot.water.z, 0.9, dt, elapsed, true)) s.leg = 1;
    } else if (moveToward(s, s.spot.x, s.spot.z, 0.7, dt, elapsed, false)) {
      s.state = 'rest';
      s.pose = 'down';
      s.timer = 4;
      s.root.position.y = s.spot.y;
    }
  }
}
