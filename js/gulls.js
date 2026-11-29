import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat } from './scene-setup.js';
import { WATER_LEVEL, getClosestNetworkRoad } from './roads.js';
import { ruralLots, SANDBAR_ISLAND } from './water-lots.js';
import { getTerrainHeight } from './terrain.js';

// =========================================================
// MEEUWEN bij het viskraampje en op het noordstrand.
// Een paar cirkelen altijd boven het kraampje; de rest staat op het plein of op het zand, pikt wat rond en
// vliegt krijsend op als je eraan komt. Na een rondje boven het kraampje strijken ze weer ergens neer.
// =========================================================
const gullWhiteMat = makeToonMat(0xf7f6f1);
const gullGreyMat = makeToonMat(0xa9b4bc);
const gullTipMat = makeToonMat(0x2b2b2b);
const gullBeakMat = makeToonMat(0xf2c230);
const gullLegMat = makeToonMat(0xe0904a);

function createGull() {
  const root = new THREE.Group();
  const body = createOutlinedMesh(new THREE.SphereGeometry(0.16, 8, 6), gullWhiteMat, 0.014, false, false);
  body.scale.set(0.85, 0.8, 1.5);
  body.position.y = 0.3;
  root.add(body);
  const head = createOutlinedMesh(new THREE.SphereGeometry(0.09, 7, 6), gullWhiteMat, 0.012, false, false);
  head.position.set(0, 0.42, 0.2);
  root.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.1, 5), gullBeakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.41, 0.32);
  root.add(beak);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.14), gullGreyMat);
  tail.position.set(0, 0.32, -0.27);
  root.add(tail);
  const wings = [-1, 1].map((sd) => {
    const pivot = new THREE.Group();
    pivot.position.set(sd * 0.1, 0.36, 0);
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.2), gullGreyMat);
    w.position.x = sd * 0.21;
    pivot.add(w);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.026, 0.16), gullTipMat);
    tip.position.x = sd * 0.47;
    pivot.add(tip);
    pivot.rotation.y = sd * 1.4; // opgevouwen: plat langs het lijf naar achteren
    root.add(pivot);
    return { pivot, sd };
  });
  const legs = [-0.05, 0.05].map((x) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.18, 4), gullLegMat);
    leg.position.set(x, 0.1, 0.02);
    root.add(leg);
    return leg;
  });
  return { root, wings, legs };
}

const gulls = [];
// Kolonies langs de kust: elk met een middelpunt, een basishoogte (om boven te cirkelen) en landingsplekjes
const colonies = [];
function sandSpots(cx, cz, rMin, rMax, max, extraOk = () => true) {
  const out = [];
  for (let k = 0; k < 500 && out.length < max; k++) {
    const a = Math.random() * Math.PI * 2;
    const r = rMin + Math.random() * (rMax - rMin);
    const x = cx + Math.sin(a) * r;
    const z = cz + Math.cos(a) * r;
    const y = getTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.15 || y > WATER_LEVEL + 1.4) continue;
    if (getClosestNetworkRoad(x, z).marginDist < 6) continue;
    if (!extraOk(x, z)) continue;
    out.push({ x, z, y });
  }
  return out;
}
function addColony(home, baseY, spots, total, circling) {
  if (!spots.length) return;
  const col = { home, baseY, spots, gulls: [] };
  for (let i = 0; i < total; i++) {
    const g = createGull();
    scene.add(g.root);
    const flying = i < circling;
    const sp = spots[i % spots.length];
    Object.assign(g, {
      state: flying ? 'circle' : 'ground',
      always: flying,
      angle: Math.random() * Math.PI * 2,
      circleR: 10 + Math.random() * 10,
      circleH: 9 + Math.random() * 6,
      circleDir: Math.random() < 0.5 ? -1 : 1,
      timer: 2 + Math.random() * 4,
      spot: sp,
      phase: Math.random() * 10
    });
    if (flying) g.root.position.set(home.x, baseY + g.circleH, home.z);
    else g.root.position.set(sp.x + (Math.random() - 0.5), sp.y, sp.z + (Math.random() - 0.5));
    setFolded(g, !flying);
    gulls.push(g);
    col.gulls.push(g);
  }
  colonies.push(col);
}
// 1. het viskraampje: op het plein en op het strand eronder
const lot = ruralLots.find((l) => l.type === 'fishstall');
if (lot) {
  const c = Math.cos(lot.yaw);
  const s = Math.sin(lot.yaw);
  const toWorld = (lx, lz) => ({ x: lot.x + lx * c + lz * s, z: lot.z - lx * s + lz * c });
  const home = toWorld(2, -2);
  const spots = [[9.5, 3.4], [11.8, -0.4], [-2.5, -4.5], [6.5, 3.8], [-6, -2]].map(([lx, lz]) => {
    const p = toWorld(lx, lz);
    return { x: p.x, z: p.z, y: lot.roadY };
  });
  spots.push(...sandSpots(home.x, home.z, 15, 70, 9));
  addColony(home, lot.roadY, spots, 10, 3);
}
// 2-5. stranden rondom het eiland (bij het motel, zuid, west en oost)
[[-78, -330], [0, 355], [-318, 150], [290, -100]].forEach(([x, z]) => {
  const spots = sandSpots(x, z, 0, 28, 10);
  if (spots.length) addColony({ x, z }, WATER_LEVEL + 0.6, spots, 7, 2);
});
// 6. het vuurtoreneilandje in het meer (rond de vuurtoren, niet erop)
addColony({ x: SANDBAR_ISLAND.x, z: SANDBAR_ISLAND.z }, WATER_LEVEL + 0.6,
  sandSpots(SANDBAR_ISLAND.x, SANDBAR_ISLAND.z, 3.5, SANDBAR_ISLAND.r, 6, () => true).concat(
    Array.from({ length: 4 }, (_, k) => {
      const a = (k / 4) * Math.PI * 2 + 0.4;
      const x = SANDBAR_ISLAND.x + Math.sin(a) * 5;
      const z = SANDBAR_ISLAND.z + Math.cos(a) * 5;
      return { x, z, y: getTerrainHeight(x, z) };
    }).filter((p) => p.y > WATER_LEVEL)
  ), 6, 2);

function setFolded(g, folded) {
  g.folded = folded;
  g.legs.forEach((l) => { l.visible = folded; });
  g.wings.forEach((w) => {
    w.pivot.rotation.y = folded ? w.sd * 1.4 : 0;
    w.pivot.rotation.z = 0;
  });
}

export function updateGulls(dt, elapsed, px, pz, playerSpeed) {
  colonies.forEach((col) => {
    if ((col.home.x - px) ** 2 + (col.home.z - pz) ** 2 < 200 * 200) updateColony(col, dt, elapsed, px, pz, playerSpeed);
  });
}
function updateColony(col, dt, elapsed, px, pz, playerSpeed) {
  const { home, baseY, spots } = col;
  for (let i = 0; i < col.gulls.length; i++) {
    const g = col.gulls[i];
    const p = g.root.position;
    g.timer -= dt;
    if (g.state === 'ground') {
      // pikken en af en toe een paar stapjes; vliegt op als je dichtbij komt
      const d = Math.hypot(p.x - px, p.z - pz);
      g.root.rotation.x = Math.max(0, Math.sin(elapsed * 4 + g.phase)) > 0.85 ? 0.35 : 0;
      if (g.timer <= 0) {
        g.timer = 1.5 + Math.random() * 3;
        g.root.rotation.y += (Math.random() - 0.5) * 2;
      }
      if (d < 10 && playerSpeed > 1) {
        g.state = 'takeoff';
        g.t = 0;
        g.angle = Math.atan2(p.x - home.x, p.z - home.z);
        g.from = { x: p.x, y: p.y, z: p.z };
        g.root.rotation.x = 0;
        setFolded(g, false);
      }
    } else if (g.state === 'takeoff') {
      // schuin omhoog het rondje in
      g.t += dt / 1.6;
      g.angle += g.circleDir * dt * 0.6;
      const tx = home.x + Math.sin(g.angle) * g.circleR;
      const tz = home.z + Math.cos(g.angle) * g.circleR;
      const e = Math.min(1, g.t);
      p.set(g.from.x + (tx - g.from.x) * e, g.from.y + (baseY + g.circleH - g.from.y) * Math.sin((e * Math.PI) / 2), g.from.z + (tz - g.from.z) * e);
      g.root.rotation.y = Math.atan2(tx - g.from.x, tz - g.from.z);
      flap(g, elapsed, 22);
      if (g.t >= 1) {
        g.state = 'circle';
        g.timer = 7 + Math.random() * 6;
      }
    } else if (g.state === 'circle') {
      g.angle += g.circleDir * dt * (5.5 / g.circleR);
      const x = home.x + Math.sin(g.angle) * g.circleR;
      const z = home.z + Math.cos(g.angle) * g.circleR;
      const y = baseY + g.circleH + Math.sin(elapsed * 0.7 + g.phase) * 0.8;
      g.root.rotation.y = Math.atan2(x - p.x, z - p.z);
      g.root.rotation.z = -g.circleDir * 0.35; // schuin in de bocht
      p.set(x, y, z);
      // zweven met af en toe een paar slagen
      if (Math.sin(elapsed * 0.9 + g.phase) > 0.6) flap(g, elapsed, 14);
      else g.wings.forEach((w) => { w.pivot.rotation.z = THREE.MathUtils.lerp(w.pivot.rotation.z, w.sd * 0.1, 4 * dt); });
      if (!g.always && g.timer <= 0) {
        // landen op een plek waar de auto niet vlakbij is
        const free = spots.filter((s) => Math.hypot(s.x - px, s.z - pz) > 18);
        if (free.length) {
          g.spot = free[Math.floor(Math.random() * free.length)];
          g.state = 'land';
          g.t = 0;
          g.from = { x: p.x, y: p.y, z: p.z };
          g.root.rotation.z = 0;
        } else g.timer = 4;
      }
    } else if (g.state === 'land') {
      g.t += dt / 2.4;
      const e = Math.min(1, g.t);
      const s = g.spot;
      const x = g.from.x + (s.x - g.from.x) * e;
      const z = g.from.z + (s.z - g.from.z) * e;
      p.set(x, g.from.y + (s.y - g.from.y) * (1 - Math.cos((e * Math.PI) / 2)), z);
      g.root.rotation.y = Math.atan2(s.x - g.from.x, s.z - g.from.z);
      if (e > 0.8) flap(g, elapsed, 20); // remmen met de vleugels
      else g.wings.forEach((w) => { w.pivot.rotation.z = w.sd * 0.1; });
      if (e >= 1) {
        g.state = 'ground';
        g.timer = 2;
        setFolded(g, true);
      }
    }
  }
}

function flap(g, elapsed, speed) {
  const f = Math.sin(elapsed * speed + g.phase) * 0.7;
  g.wings.forEach((w) => { w.pivot.rotation.z = w.sd * f; });
}
export const gullsDebug = gulls;
