// =========================================================
// Downtown Pinewood: aankleding van de straten (bomen in roosters langs de stoeprand, bankjes, fietsenrekken,
// krantenbakken, een blauwe brievenbus en plantenbakken). Alles staat op de stoeprandlijn (~0,9 m van de rand),
// tussen de lantaarns in, zodat de looproute langs de gevels vrij blijft. Alles los omver te rijden.
// =========================================================
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, createOutlinedMesh, makeToonMat } from '../core/scene-setup.js';
import { registerDestructible, markLastPlanted } from '../physics/demolition.js';
import { createDeciduousTreeFast } from '../world/props.js';
import { PAVE_Y, TOWN_STREETS, N_EDGE } from '../world/town-plan.js';
import { createBenchAt } from './town-kit.js';

const ironMat = makeToonMat(0x22262a);
const grateMat = makeToonMat(0x3b3532);
const mailBlueMat = makeToonMat(0x2c5aa0);
const newsMats = [makeToonMat(0x2c5aa0), makeToonMat(0xc8321f), makeToonMat(0xe8b830)];
const newsGlassMat = makeToonMat(0xcfe0e6);
const planterMat = makeToonMat(0xcdbb9c);
const shrubMat = makeToonMat(0x4f7f3a);
const flowerMats = [0xf07197, 0xffd23f, 0xe85d3a, 0xfff3de].map((c) => makeToonMat(c));
const bikeMats = [makeToonMat(0x2f6f8a), makeToonMat(0xc8321f), makeToonMat(0x3f7a4a)];

function merged(parts, mat, line) {
  return createOutlinedMesh(BufferGeometryUtils.mergeGeometries(parts), mat, line, false);
}
function put(g, x, z, yaw) {
  g.position.set(x, PAVE_Y, z);
  g.rotation.y = yaw;
  scene.add(g);
  return g;
}

// boom in een gietijzeren rooster op de stoeprand (bestaande loofboom, kleiner dan in het park)
export function streetTree(x, z) {
  const t = createDeciduousTreeFast(0.62);
  t.position.set(x, PAVE_Y, z);
  scene.add(t);
  const grate = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 1.2), grateMat);
  grate.position.set(x, PAVE_Y + 0.02, z);
  scene.add(grate);
  registerDestructible(t, x, PAVE_Y, z, 0.7, 'tree', 20, 'Town tree');
  markLastPlanted();
}
// drie krantenbakken naast elkaar (blauw, rood, geel), met een raampje
export function newsBoxes(x, z, yaw) {
  const g = new THREE.Group();
  newsMats.forEach((m, i) => {
    const lx = (i - 1) * 0.52;
    const body = createOutlinedMesh(new THREE.BoxGeometry(0.46, 0.62, 0.4), m, 0.014, false);
    body.position.set(lx, 0.5, 0);
    g.add(body);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.22), newsGlassMat);
    win.position.set(lx, 0.62, 0.205);
    g.add(win);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.19, 0.06), ironMat);
    leg.position.set(lx, 0.095, 0);
    g.add(leg);
  });
  put(g, x, z, yaw);
  registerDestructible(g, x, PAVE_Y, z, 0.8, 'small', 6, 'News box');
}
// fietsenrek: drie omgekeerde U-beugels, soms met een fiets
export function bikeRack(x, z, yaw, withBike = false, tint = 0) {
  const g = new THREE.Group();
  const parts = [];
  [-0.7, 0, 0.7].forEach((lx) => {
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(lx, 0, -0.35), new THREE.Vector3(lx, 0.72, -0.35), new THREE.Vector3(lx, 0.85, -0.2),
      new THREE.Vector3(lx, 0.85, 0.2), new THREE.Vector3(lx, 0.72, 0.35), new THREE.Vector3(lx, 0, 0.35)
    ]);
    parts.push(new THREE.TubeGeometry(path, 10, 0.03, 5));
  });
  g.add(merged(parts, ironMat, 0.008));
  if (withBike) {
    // fiets haaks op het rek (wielen 0,7 m), tegen de middelste beugel
    const b = new THREE.Group();
    const wheelGeo = new THREE.TorusGeometry(0.33, 0.035, 5, 14);
    [-0.52, 0.52].forEach((wz) => {
      const w = createOutlinedMesh(wheelGeo, ironMat, 0.008, false);
      w.rotation.y = Math.PI / 2;
      w.position.set(0, 0.36, wz);
      b.add(w);
    });
    const frame = [];
    const tube = (a, c) => {
      const A = new THREE.Vector3(...a);
      const C = new THREE.Vector3(...c);
      const len = A.distanceTo(C);
      const geo = new THREE.CylinderGeometry(0.025, 0.025, len, 5);
      geo.lookAt(C.clone().sub(A));
      geo.rotateX(Math.PI / 2);
      geo.translate((A.x + C.x) / 2, (A.y + C.y) / 2, (A.z + C.z) / 2);
      frame.push(geo);
    };
    tube([0, 0.36, -0.52], [0, 0.62, -0.05]);
    tube([0, 0.62, -0.05], [0, 0.66, 0.42]);
    tube([0, 0.36, 0.52], [0, 0.66, 0.42]);
    tube([0, 0.36, -0.52], [0, 0.36, 0.05]);
    tube([0, 0.36, 0.05], [0, 0.62, -0.05]);
    tube([0, 0.36, 0.05], [0, 0.66, 0.42]);
    tube([0, 0.66, 0.42], [0, 0.95, 0.46]);
    tube([0, 0.62, -0.05], [0, 0.82, -0.12]);
    b.add(merged(frame, bikeMats[tint % bikeMats.length], 0.008));
    const bar = createOutlinedMesh(new THREE.BoxGeometry(0.48, 0.04, 0.04), ironMat, 0.006, false);
    bar.position.set(0, 0.97, 0.46);
    b.add(bar);
    const seat = createOutlinedMesh(new THREE.BoxGeometry(0.1, 0.05, 0.24), ironMat, 0.006, false);
    seat.position.set(0, 0.84, -0.12);
    b.add(seat);
    b.position.set(0.32, 0, 0);
    b.rotation.z = 0.08; // leunt tegen de beugel
    g.add(b);
  }
  put(g, x, z, yaw);
  registerDestructible(g, x, PAVE_Y, z, 0.9, 'small', 6, withBike ? 'Bicycle' : 'Bike rack');
}
// blauwe brievenbus (collection box) op vier pootjes, met een gebogen kap
export function mailbox(x, z, yaw) {
  const g = new THREE.Group();
  const body = createOutlinedMesh(new THREE.BoxGeometry(0.52, 0.8, 0.5), mailBlueMat, 0.016, false);
  body.position.y = 0.62;
  g.add(body);
  const hood = createOutlinedMesh(new THREE.CylinderGeometry(0.26, 0.26, 0.5, 12, 1, false, 0, Math.PI), mailBlueMat, 0.014, false);
  hood.rotation.z = Math.PI / 2;
  hood.rotation.y = Math.PI / 2;
  hood.position.y = 1.02;
  g.add(hood);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.02), ironMat);
  slot.position.set(0, 0.9, 0.26);
  g.add(slot);
  [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.05), mailBlueMat);
    leg.position.set(sx * 0.22, 0.11, sz * 0.2);
    g.add(leg);
  }));
  put(g, x, z, yaw);
  registerDestructible(g, x, PAVE_Y, z, 0.45, 'small', 10, 'Collection box');
}
// ronde stenen plantenbak met een struik en bloemen
export function streetPlanter(x, z, seed = 0) {
  const g = new THREE.Group();
  const pot = createOutlinedMesh(new THREE.CylinderGeometry(0.55, 0.45, 0.6, 12), planterMat, 0.018, false);
  pot.position.y = 0.3;
  g.add(pot);
  const bush = createOutlinedMesh(new THREE.IcosahedronGeometry(0.5, 0), shrubMat, 0.016, false);
  bush.position.y = 0.85;
  bush.scale.set(1, 0.75, 1);
  g.add(bush);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + seed;
    const f = createOutlinedMesh(new THREE.IcosahedronGeometry(0.11, 0), flowerMats[(k + seed) % 4], 0.008, false);
    f.position.set(Math.cos(a) * 0.42, 0.72, Math.sin(a) * 0.42);
    g.add(f);
  }
  put(g, x, z, 0);
  registerDestructible(g, x, PAVE_Y, z, 0.6, 'small', 8, 'Flower pot');
}

// Ligt (x, z) op een straat van Downtown (of op de meerweg langs de noordrand)?
function onStreet(x, z) {
  if (z < N_EDGE - 0.5) return true;
  // ook binnen de lengte van de straat (Main Street houdt op bij Cedar Street: daarachter ligt het plein)
  const span = (s, v) => (typeof s.from !== 'number' || v >= s.from - s.hw) && (typeof s.to !== 'number' || v <= s.to + s.hw);
  return TOWN_STREETS.some((s) => (s.axis === 'x' ? Math.abs(z - s.z) <= s.hw && span(s, x) : Math.abs(x - s.x) <= s.hw && span(s, z)));
}

// Aankleding van één blok. ring: de stoeprandlijn (blok 0,7 m ingezet, waar de lantaarns staan);
// taken: plekken die al bezet zijn (lantaarns, brandkranen, prullenbakken, inritten, zebrapaden).
// Langs elke straatkant: tussen twee lantaarns een boom in het midden en op een kwart een meubel (om en om
// bankje, plantenbak, fietsenrek, krantenbakken; per blok één brievenbus); nooit binnen 2,8 m van iets anders
// en niet binnen 5 m van een hoek.
const ITEMS = ['bench', 'planter', 'bike', 'news', 'planter', 'bench'];
export function dressBlock(poly, ring, taken, { seed = 0, trees = true } = {}) {
  const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length;
  const cz = poly.reduce((a, p) => a + p[1], 0) / poly.length;
  const free = (x, z, r = 2.8) => !taken.some(([tx, tz, tr = 0]) => Math.hypot(x - tx, z - tz) < Math.max(r, tr));
  let item = seed;
  let mail = false;
  const inset = 0.2; // iets verder van de rand dan de lantaarns (ring ligt op 0,7 m)
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (L < 14) return;
    const ux = (q[0] - p[0]) / L;
    const uz = (q[1] - p[1]) / L;
    // normaal naar buiten (van het blok af)
    let nx = -uz;
    let nz = ux;
    const mx = (p[0] + q[0]) / 2;
    const mz = (p[1] + q[1]) / 2;
    if ((mx - cx) * nx + (mz - cz) * nz < 0) { nx = -nx; nz = -nz; }
    if (!onStreet(mx + nx * 2.5, mz + nz * 2.5)) return;
    const yawIn = Math.atan2(-nx, -nz); // gezicht naar de gevels
    const at = (s) => [p[0] + ux * s - nx * inset, p[1] + uz * s - nz * inset];
    // lantaarns op deze zijde: hoeken en (bij > 24 m) om de hooguit 16 m
    const n = L > 24 ? Math.ceil(L / 16) : 1;
    for (let k = 0; k < n; k++) {
      const s0 = (L * k) / n;
      const s1 = (L * (k + 1)) / n;
      const seg = s1 - s0;
      const sm = (s0 + s1) / 2;
      if (trees && seg >= 10 && sm > 5 && L - sm > 5) {
        const [x, z] = at(sm);
        if (free(x, z, 3.0)) { streetTree(x, z); taken.push([x, z]); }
      }
      // meubels op de kwarten tussen lantaarn en boom
      for (const sq of seg >= 12 ? [s0 + seg * 0.27, s1 - seg * 0.27] : [sm]) {
        if (sq < 5 || L - sq < 5) continue;
        const [x, z] = at(sq);
        if (!free(x, z)) continue;
        let kind = ITEMS[item++ % ITEMS.length];
        if (!mail && sq > 6) { kind = 'mail'; mail = true; }
        if (kind === 'bench') createBenchAt(x, PAVE_Y, z, yawIn + Math.PI); // gezicht naar de straat (naar de gevel op 2 m oogde gek)
        else if (kind === 'planter') streetPlanter(x, z, item);
        else if (kind === 'bike') bikeRack(x, z, Math.atan2(-uz, ux), item % 2 === 0, item);
        else if (kind === 'news') newsBoxes(x, z, yawIn);
        else mailbox(x, z, yawIn);
        taken.push([x, z]);
      }
    }
  });
}
