// =========================================================
// WANDELPAD ROND HET MEER BIJ HET DORP (gekozen O1, ronde 6)
// Eén grindpad van 2,4 m rond het hele meer, op ~6,5 m van de waterlijn (tussen het water en de meerweg), dat het land
// volgt. Waar een rivier het meer in- of uitstroomt (noord en west) gaat het pad over een houten voetbruggetje. Langs
// het pad een paar bankjes naar het water; lantaarns alleen in Lake Park (downtown-parks.js), daarbuiten is het een
// donker natuurpad. Het pad vervangt de Lakewalk (plankier met leuning op de waterlijn) in Lake Park.
// Het meer ligt rond (0, 0): de route wordt per graad langs een straal vanuit het midden bepaald.
// =========================================================
import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat } from '../core/scene-setup.js';
import { getTerrainHeight } from '../world/terrain.js';
import { WATER_LEVEL, lakeSamples } from '../world/roads.js';
import { walkways } from '../world/drive-surface.js';
import { clearPaths, createBenchAt, flattestBenchSpot } from './town-kit.js';

export const TRAIL_W = 2.4;
const OFF = 6.5; // afstand van de waterlijn tot het midden van het pad (een strook gras tussen pad en zand)
const ROAD_HW = 4.8;
const ROAD_GAP = 3.5; // minstens zoveel gras tussen het pad en de rand van de meerweg
const N = 360;

const trailMat = registerSeasonalMat(0xc4b293, 0xeef3f8, { side: THREE.DoubleSide });
const plankMat = registerSeasonalMat(0x9a6a40, 0xe8eff6);
const beamMat = makeToonMat(0x6e4a2c);

// ---- de route ----
// straal van de meerweg per graad (kleinste straal van de weg in die richting)
const roadR = new Array(N).fill(Infinity);
for (const s of lakeSamples) {
  const d = Math.round(((Math.atan2(s.z, s.x) * 180) / Math.PI + 360) % 360) % N;
  roadR[d] = Math.min(roadR[d], Math.hypot(s.x, s.z));
}
for (let d = 0; d < N; d++) {
  if (roadR[d] !== Infinity) continue;
  let a = d;
  let b = d;
  while (roadR[(a + N - 1) % N] === Infinity) a--;
  while (roadR[(b + 1) % N] === Infinity) b++;
  roadR[d] = Math.min(roadR[(a + N - 1) % N], roadR[(b + 1) % N]);
}
const dirOf = (d) => [Math.cos((d * Math.PI) / 180), Math.sin((d * Math.PI) / 180)];
// laatste water vóór de weg (het eilandje en de vuurtoren in het meer tellen niet)
const shoreR = [];
const channel = [];
for (let d = 0; d < N; d++) {
  const [cx, cz] = dirOf(d);
  const rMax = roadR[d] - ROAD_HW;
  let last = 0;
  for (let r = 0; r < rMax; r += 0.5) if (getTerrainHeight(cx * r, cz * r) < WATER_LEVEL + 0.05) last = r;
  shoreR.push(last);
  channel.push(rMax - last < 12); // een rivier: water tot (bijna) aan de weg
}
let pathR = shoreR.map((r, d) => Math.min(r + OFF, roadR[d] - ROAD_HW - ROAD_GAP - TRAIL_W / 2));
// over een rivier: de straal van de oevers aan weerszijden, rechtlijnig ertussen
for (let d = 0; d < N; d++) {
  if (!channel[d]) continue;
  let a = d;
  let b = d;
  while (channel[(a + N) % N]) a--;
  while (channel[(b + N) % N]) b++;
  const ra = pathR[(a + N) % N];
  const rb = pathR[(b + N) % N];
  pathR[d] = ra + ((rb - ra) * (d - a)) / (b - a);
}
// vloeiend maken (geen knikken), maar nooit dichter dan 3 m bij het water
for (let pass = 0; pass < 4; pass++) {
  pathR = pathR.map((_, d) => {
    let s = 0;
    for (let k = -4; k <= 4; k++) s += pathR[(d + k + N) % N];
    return s / 9;
  });
  pathR = pathR.map((r, d) => (channel[d] ? r : Math.max(r, shoreR[d] + 3)));
}
export const LAKE_TRAIL = pathR.map((r, d) => {
  const [cx, cz] = dirOf(d);
  return [cx * r, cz * r];
});
// ---- nat of droog: waar het pad over water gaat komt een bruggetje (met 2 m aanloop aan elke kant) ----
const wet = LAKE_TRAIL.map(([x, z]) => getTerrainHeight(x, z) < WATER_LEVEL + 0.25);
const onBridge = wet.slice();
for (let d = 0; d < N; d++) if (wet[d]) for (let k = -2; k <= 2; k++) onBridge[(d + k + N) % N] = true;
// begin bij een droog punt, zodat de stukken niet over de naad van de lus lopen
const start = Math.max(0, onBridge.findIndex((b, d) => !b && !onBridge[(d + N - 1) % N]));
const runs = [];
{
  let cur = null;
  for (let k = 0; k <= N; k++) {
    const d = (start + k) % N;
    const b = onBridge[d];
    if (!cur || cur.bridge !== b) {
      if (cur) cur.pts.push(LAKE_TRAIL[d]); // stukken sluiten op elkaar aan
      cur = { bridge: b, pts: [] };
      runs.push(cur);
    }
    cur.pts.push(LAKE_TRAIL[d]);
  }
}

// ---- grindpad dat het land volgt (ook schuin op een helling), met een rand die net de grond in loopt ----
function trailRibbon(pts) {
  if (pts.length < 2) return;
  const pos = [];
  const idx = [];
  const h = TRAIL_W / 2;
  pts.forEach(([x, z], i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0];
    let tz = b[1] - a[1];
    const l = Math.hypot(tx, tz) || 1;
    tx /= l;
    tz /= l;
    const nx = -tz;
    const nz = tx;
    const yc = getTerrainHeight(x, z);
    const yl = Math.max(getTerrainHeight(x + nx * h, z + nz * h), yc - 0.25) + 0.08;
    const yr = Math.max(getTerrainHeight(x - nx * h, z - nz * h), yc - 0.25) + 0.08;
    pos.push(x + nx * h, yl, z + nz * h, x - nx * h, yr, z - nz * h, x + nx * h * 1.08, yl - 0.14, z + nz * h * 1.08, x - nx * h * 1.08, yr - 0.14, z - nz * h * 1.08);
    if (i > 0) {
      const o = (i - 1) * 4;
      const c = i * 4;
      idx.push(o, c, o + 1, o + 1, c, c + 1);
      idx.push(o + 2, c + 2, o, o, c + 2, c);
      idx.push(o + 1, c + 1, o + 3, o + 3, c + 1, c + 3);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, trailMat);
  m.receiveShadow = true;
  scene.add(m);
}

// ---- houten voetbruggetje: planken dek met een flauwe boog, leuning met palen, paaltjes in het water ----
function footBridge(pts) {
  const n = pts.length;
  if (n < 2) return;
  const yA = getTerrainHeight(...pts[0]) + 0.1;
  const yB = getTerrainHeight(...pts[n - 1]) + 0.1;
  let len = 0;
  for (let i = 1; i < n; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const rise = Math.min(0.9, len * 0.05);
  let acc = 0;
  const ys = pts.map((p, i) => {
    if (i) acc += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
    const t = acc / len;
    return Math.max(yA + (yB - yA) * t + rise * Math.sin(Math.PI * t), WATER_LEVEL + 0.55);
  });
  const W = 2.2;
  let postAcc = 0;
  for (let i = 0; i < n - 1; i++) {
    const [xa, za] = pts[i];
    const [xb, zb] = pts[i + 1];
    const L = Math.hypot(xb - xa, zb - za);
    const yaw = Math.atan2(xb - xa, zb - za);
    const ym = (ys[i] + ys[i + 1]) / 2;
    const pitch = Math.atan2(ys[i + 1] - ys[i], L);
    const nx = Math.cos(yaw);
    const nz = -Math.sin(yaw);
    const seg = (w, h, y, off, mat, ol) => {
      const m = createOutlinedMesh(new THREE.BoxGeometry(w, h, L + 0.06), mat, ol, false);
      m.position.set((xa + xb) / 2 + nx * off, ym + y, (za + zb) / 2 + nz * off);
      m.rotation.order = 'YXZ';
      m.rotation.set(-pitch, yaw, 0);
      scene.add(m);
    };
    seg(W, 0.14, 0, 0, plankMat, 0.02); // dek
    [-1, 1].forEach((s) => {
      seg(0.16, 0.3, -0.2, s * (W / 2 - 0.08), beamMat, 0.015); // langsbalk
      seg(0.08, 0.08, 1.0, s * (W / 2 - 0.05), plankMat, 0.01); // leuning
    });
    walkways.push({ x1: xa, z1: za, x2: xb, z2: zb, halfWidth: W / 2, y: ym + 0.07 });
    // palen van de leuning om de ~1,8 m, paaltjes in het water om de ~3,5 m
    postAcc += L;
    if (i === 0 || postAcc >= 1.8 || i === n - 2) {
      postAcc = 0;
      [-1, 1].forEach((s) => {
        const p = createOutlinedMesh(new THREE.BoxGeometry(0.12, 1.1, 0.12), beamMat, 0.01, false);
        p.position.set(xa + nx * s * (W / 2 - 0.05), ys[i] + 0.52, za + nz * s * (W / 2 - 0.05));
        scene.add(p);
        const bottom = Math.min(getTerrainHeight(xa, za), WATER_LEVEL) - 0.4;
        if (bottom < ys[i] - 0.5 && i % 3 === 1) {
          const pile = createOutlinedMesh(new THREE.CylinderGeometry(0.11, 0.13, ys[i] - bottom, 6), beamMat, 0.015, false);
          pile.position.set(xa + nx * s * (W / 2 - 0.2), (ys[i] + bottom) / 2 - 0.1, za + nz * s * (W / 2 - 0.2));
          scene.add(pile);
        }
      });
    }
  }
}

runs.forEach((r) => (r.bridge ? footBridge(r.pts) : trailRibbon(r.pts)));
// geen wilde bomen, struiken of keien op het pad (clearing.js)
LAKE_TRAIL.forEach(([x, z], d) => { if (d % 2 === 0) clearPaths.push({ x, z, r: TRAIL_W / 2 + 1.4 }); });

// ---- bankjes op uitkijkplekjes buiten Lake Park (aan de waterkant van het pad, gezicht naar het meer) ----
const inLakePark = (x, z) => x > -46 && x < 46 && z > 40;
[-150, -112, -60, -20, 20, 150].forEach((deg) => {
  // de vlakste plek in de buurt (de oever is op veel plekken steil), naast het pad
  const cands = [];
  for (const k of [0, -2, 2, -4, 4, -6, 6, -8, 8]) {
    const d = (((deg + k) % 360) + 360) % 360;
    if (channel[d] || onBridge[d]) continue;
    const th = (d * Math.PI) / 180;
    // eerst aan de waterkant, anders aan de landkant (over het pad heen naar het meer kijkend)
    for (const off of [1.0, 1.4, 1.8, -1.0, -1.4]) {
      const r = off > 0 ? pathR[d] - TRAIL_W / 2 - off : pathR[d] + TRAIL_W / 2 - off;
      cands.push([Math.cos(th) * r, Math.sin(th) * r, Math.atan2(-Math.cos(th), -Math.sin(th))]);
    }
  }
  const spot = cands.length && flattestBenchSpot(cands);
  if (!spot || inLakePark(spot[0], spot[1])) return;
  const [x, z, yaw] = spot;
  createBenchAt(x, null, z, yaw);
  clearPaths.push({ x, z, r: 1.8 });
});
