import { updateDetailLod } from '../core/detail-lod.js';
import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, bakeOutlineScale } from '../core/scene-setup.js';
import { WATER_LEVEL, getClosestNetworkRoad } from '../world/roads.js';
import { ruralLots, SANDBAR_ISLAND } from '../world/water-lots.js';
import { getTerrainHeight } from '../world/terrain.js';
import { birdBody, birdHead, flightWing, birdLeg, addBeak } from './bird-kit.js';
import { addEyes, kitVertexMat } from './animal-kit.js';
import { markDynamic } from '../core/static.js';
import { threat, threatDist } from '../player/state.js';

// =========================================================
// MEEUWEN bij het viskraampje en op het noordstrand.
// Een paar cirkelen altijd boven het kraampje; de rest staat op het plein of op het zand, pikt wat rond en
// vliegt krijsend op als je eraan komt. Na een rondje boven het kraampje strijken ze weer ergens neer.
// =========================================================
const gullWhiteMat = makeToonMat(0xf7f6f1);
const gullGreyMat = makeToonMat(0xa9b4bc);
const gullTipMat = makeToonMat(0x2b2b2b);
const gullBeakMat = makeToonMat(0xf2c230);
const gullLegMat = makeToonMat(0xe3a08f);

const gullRedMat = makeToonMat(0xd8402f);
// Zilvermeeuw: wit lijf en kop, lichtgrijze rug en vleugels met zwarte punten, gele snavel met een rode vlek,
// roze poten met zwemvliezen
const gullBodyGeo = birdBody({
  len: 0.2, h: 0.13, w: 0.13, breast: 0.02, taper: 0.04, tailLift: 0.02,
  colorAt: (x, y, z, c) => { c.set(0xf7f6f1); if (y > 0.35 && z < 0.4) c.set(0xb4bec6); }
});
const gullHeadGeo = birdHead(0.075, (x, y, z, c) => c.set(0xf7f6f1));
function createGull() {
  const root = new THREE.Group();
  const body = createOutlinedMesh(gullBodyGeo, kitVertexMat, 0.014, false, false);
  body.position.y = 0.3;
  root.add(body);
  const head = createOutlinedMesh(gullHeadGeo, kitVertexMat, 0.012, false, false);
  head.position.set(0, 0.42, 0.18);
  root.add(head);
  const beak = addBeak(head, -0.01, 0.06, 0.1, 0.02, gullBeakMat, 'cone', { spotMat: gullRedMat });
  addEyes(head, { name: 'meeuw', headW: 0.15, x: 0.045, y: 0.02, z: 0.02, r: 0.019, yaw: 1.0, embed: 0.35, onto: { geo: gullHeadGeo } });
  const tail = createOutlinedMesh(new THREE.ConeGeometry(0.07, 0.14, 4), gullWhiteMat, 0.01, false, false);
  tail.scale.set(1, 1, 0.25);
  bakeOutlineScale(tail); // lijn rondom even dik
  tail.rotation.x = -Math.PI / 2;
  tail.position.set(0, 0.32, -0.25);
  root.add(tail);
  const wings = [-1, 1].map((sd) => {
    const pivot = flightWing(root, sd, 0.08, 0.39, 0.08, 0.78, 0.2, gullGreyMat, { tipMat: gullTipMat, tipFrac: 0.3 });
    pivot.rotation.order = 'YXZ';
    pivot.rotation.set(-0.55, sd * 1.62, 0); // opgevouwen op de rug, punten over de staart
    pivot.scale.x = 0.55;
    return { pivot, sd };
  });
  const legs = [-0.04, 0.04].map((x) => birdLeg(root, x, 0.2, 0.02, 0.2, 0.011, gullLegMat, { toe: 0.06, web: true }));
  return { root, wings, legs, jaw: beak.children[1] };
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
    markDynamic(g.root); // beweegt (zie core/static.js)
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
    // opgevouwen: de vleugel ligt schuin op de rug en wijst naar achteren, met de zwarte punten gekruist over
    // de staart; gespreid: plat opzij om te vliegen
    w.pivot.rotation.order = 'YXZ';
    w.pivot.rotation.set(folded ? -0.55 : 0, folded ? w.sd * 1.62 : 0, 0);
    w.pivot.scale.x = folded ? 0.55 : 1; // opgevouwen ligt de vleugel dubbel
  });
}

export function updateGulls(dt, elapsed, px, pz, playerSpeed) {
  colonies.forEach((col) => {
    const d2 = (col.home.x - px) ** 2 + (col.home.z - pz) ** 2;
    const awake = d2 < 200 * 200;
    // buiten bereik staan de meeuwen stil (three.js slaat ze over, zie core/static.js) en ver weg niet tekenen
    const dc = Math.sqrt(d2);
    col.gulls.forEach((g) => {
      g.root.matrixWorldAutoUpdate = awake;
      g.root.visible = d2 < 240 * 240;
      if (g.root.visible) updateDetailLod(g.root, dc); // kleine onderdelen alleen van dichtbij (core/detail-lod.js)
    });
    if (awake) updateColony(col, dt, elapsed, px, pz, playerSpeed);
  });
}
function updateColony(col, dt, elapsed, px, pz, playerSpeed) {
  const { home, baseY, spots } = col;
  for (let i = 0; i < col.gulls.length; i++) {
    const g = col.gulls[i];
    const p = g.root.position;
    g.timer -= dt;
    screech(g, elapsed, dt);
    if (g.state === 'ground') {
      // pikken en af en toe een paar stapjes; vliegt op als je dichtbij komt
      const d = Math.hypot(p.x - px, p.z - pz);
      g.root.rotation.x = Math.max(0, Math.sin(elapsed * 4 + g.phase)) > 0.85 ? 0.35 : 0;
      if (g.timer <= 0) {
        g.timer = 1.5 + Math.random() * 3;
        g.root.rotation.y += (Math.random() - 0.5) * 2;
      }
      if (threatDist(d) < 10 + threat.loud && playerSpeed > 1) {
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
    } else if (g.state === 'hover') {
      // stil hangen in de wind boven het kraampje: vleugels gespreid en trillend, af en toe krijsen
      g.t += dt;
      p.y = g.hoverY + Math.sin(elapsed * 2.4 + g.phase) * 0.15;
      g.root.rotation.z = Math.sin(elapsed * 1.7 + g.phase) * 0.06;
      g.wings.forEach((w) => { w.pivot.rotation.z = w.sd * (0.12 + Math.sin(elapsed * 30 + g.phase) * 0.05); });
      if (g.t > g.hoverDur) {
        g.state = 'circle';
        g.timer = Math.max(g.timer, 3);
      }
    } else if (g.state === 'circle') {
      g.angle += g.circleDir * dt * (5.5 / g.circleR);
      // af en toe stil gaan hangen in de wind
      g.hoverIn = (g.hoverIn ?? 6 + Math.random() * 14) - dt;
      if (g.hoverIn <= 0) {
        g.hoverIn = 12 + Math.random() * 20;
        g.state = 'hover';
        g.t = 0;
        g.hoverDur = 2.5 + Math.random() * 3;
        g.hoverY = p.y;
        g.root.rotation.z = 0;
      }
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

function screech(g, elapsed, dt) {
  if (!g.jaw) return;
  const loud = g.state === 'takeoff' || g.state === 'hover' || (g.state === 'ground' && Math.sin(elapsed * 0.6 + g.phase * 3) > 0.93);
  const open = loud ? Math.max(0, Math.sin(elapsed * 9 + g.phase)) * 0.55 : 0;
  g.jaw.rotation.x = THREE.MathUtils.lerp(g.jaw.rotation.x, open, Math.min(1, dt * 18));
}

function flap(g, elapsed, speed) {
  const f = Math.sin(elapsed * speed + g.phase) * 0.7;
  g.wings.forEach((w) => { w.pivot.rotation.z = w.sd * f; });
}
export const gullsDebug = gulls;
