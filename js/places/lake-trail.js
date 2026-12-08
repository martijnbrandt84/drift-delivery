// =========================================================
// WANDELPAD LANGS HET MEER IN LAKE PARK (gekozen O1 in ronde 6, ingekort in ronde 7: alleen in het park)
// Eén grindpad van 2,4 m langs de oever van Lake Park, op ~6,5 m van de waterlijn (tussen het water en de meerweg), dat
// het land volgt; aan beide einden houdt het op met een rond eind in het gras. Lantaarns, bankjes en prullenbakken langs
// het pad staan in downtown-parks.js. Buiten het park geen pad (een pad rond het hele meer is afgewezen).
// Het meer ligt rond (0, 0): de route wordt per graad langs een straal vanuit het midden bepaald.
// =========================================================
import * as THREE from 'three';
import { scene, registerSeasonalMat } from '../core/scene-setup.js';
import { getTerrainHeight } from '../world/terrain.js';
import { WATER_LEVEL, lakeSamples } from '../world/roads.js';
import { clearPaths } from './town-kit.js';

export const TRAIL_W = 2.4;
const OFF = 6.5; // afstand van de waterlijn tot het midden van het pad (een strook gras tussen pad en zand)
const ROAD_HW = 4.8;
const ROAD_GAP = 3.5; // minstens zoveel gras tussen het pad en de rand van de meerweg
const N = 360;

const trailMat = registerSeasonalMat(0xc4b293, 0xeef3f8, { side: THREE.DoubleSide });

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
// ---- alleen het stuk in Lake Park (gekozen ronde 7: geen pad meer rond het hele meer) ----
// het park ligt aan de dorpskant (x -46..46, z > 40); het pad houdt aan beide einden van het park op met een rond
// eind in het gras (niet aansluiten op de meerweg: afgewezen)
export const inLakePark = (x, z) => x > -46 && x < 46 && z > 40;
const parkDeg = [];
for (let d = 0; d < N; d++) if (inLakePark(...LAKE_TRAIL[d])) parkDeg.push(d);
parkDeg.sort((p, q) => LAKE_TRAIL[p][0] - LAKE_TRAIL[q][0]); // van west naar oost
// om de ~0,8 m een punt, zodat het pad ook over een bolling de grond volgt (niet erin wegzakt)
export const PARK_TRAIL = (() => {
  const raw = parkDeg.map((d) => LAKE_TRAIL[d]);
  const out = [raw[0]];
  for (let i = 1; i < raw.length; i++) {
    const [ax, az] = raw[i - 1];
    const [bx, bz] = raw[i];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.8));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
})();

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

// rond eind van het pad: een halve schijf die het land volgt, in het verlengde van het pad
function trailCap([x, z], [px, pz]) {
  const h = TRAIL_W / 2;
  const a0 = Math.atan2(z - pz, x - px); // richting van het pad naar buiten
  const pos = [x, getTerrainHeight(x, z) + 0.08, z];
  const idx = [];
  const S = 10;
  for (let k = 0; k <= S; k++) {
    const a = a0 - Math.PI / 2 + (Math.PI * k) / S;
    const cx = x + Math.cos(a) * h;
    const cz = z + Math.sin(a) * h;
    pos.push(cx, Math.max(getTerrainHeight(cx, cz), getTerrainHeight(x, z) - 0.25) + 0.08, cz);
    if (k > 0) idx.push(0, k, k + 1, 0, k + 1, k);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, trailMat);
  m.receiveShadow = true;
  scene.add(m);
}

trailRibbon(PARK_TRAIL);
trailCap(PARK_TRAIL[0], PARK_TRAIL[1]);
trailCap(PARK_TRAIL[PARK_TRAIL.length - 1], PARK_TRAIL[PARK_TRAIL.length - 2]);
// geen wilde bomen, struiken of keien op het pad (clearing.js)
PARK_TRAIL.forEach(([x, z], i) => { if (i % 3 === 0) clearPaths.push({ x, z, r: TRAIL_W / 2 + 1.4 }); });
