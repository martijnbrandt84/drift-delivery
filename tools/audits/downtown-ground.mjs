// Audit: klopt de vloer van Downtown? Over het hele stadje (om de 0,5 m) de zichtbare bovenkant van stoep, plein,
// asfalt en gras (de hoogste vlakke vloer of het getekende terrein) vergelijken met
//   a. de stoephoogte (PAVE_Y) binnen de blokken: hobbels, kuilen, plinten en hellingen in de stoep;
//   b. de hoogte waarop de auto rijdt (getDriveHeightAndWaterState): zweven of wegzakken.
// Gebouwen (alles wat hoger is dan 2,5 m) tellen niet mee. Afwijkingen worden samengevoegd tot plekken.
// node audits/downtown-ground.mjs [--alles]
import fs from 'fs';
import { loadGame, mod } from '../headless.mjs';
import * as THREE from 'three';

await loadGame();
const TP = await mod('town-plan');
const T = await mod('terrain');
const DS = await mod('drive-surface');
const { scene } = await mod('scene-setup');
const all = process.argv.includes('--alles');
scene.updateMatrixWorld(true);
const D = await mod('demolition');
// losse voorwerpen (tafels, bankjes, plantenbakken) zijn geen vloer
const loose = new Set();
D.destructibles.forEach((d) => d.mesh && d.mesh.traverse && d.mesh.traverse((c) => loose.add(c)));

const AREA = { x0: -62, x1: 86, z0: 82, z1: 162 };
const CELL = 4;
const bins = new Map();
const key = (i, j) => i * 1000 + j;
const box = new THREE.Box3();
let nFloor = 0;
scene.traverse((o) => {
  if (!o.isMesh || !o.visible || !o.geometry) return;
  const m = Array.isArray(o.material) ? o.material[0] : o.material;
  if (m && m.side === THREE.BackSide) return; // omlijning
  if (o.isInstancedMesh || loose.has(o)) return;
  if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
  box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
  if (box.max.x < AREA.x0 || box.min.x > AREA.x1 || box.max.z < AREA.z0 || box.min.z > AREA.z1) return;
  if (box.max.y > TP.PAVE_Y + 1.4 || box.max.y < TP.TOWN_ELEV - 2.5) return;
  const tall = box.max.y - box.min.y;
  const flat = box.max.x - box.min.x >= 0.9 && box.max.z - box.min.z >= 0.9;
  if (!flat || tall > 3.6) return;
  const tris = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  if (tris > 4000 || (box.max.x - box.min.x) * (box.max.z - box.min.z) > 4000) return;
  nFloor++;
  for (let i = Math.floor(box.min.x / CELL); i <= Math.floor(box.max.x / CELL); i++)
    for (let j = Math.floor(box.min.z / CELL); j <= Math.floor(box.max.z / CELL); j++) {
      const k = key(i, j);
      if (!bins.has(k)) bins.set(k, []);
      bins.get(k).push(o);
    }
});
// gebouwen: de grote botscirkels (panden en grote palen), om punten onder een gebouw over te slaan
const tallBins = new Map();
for (const c of D.hardColliders) {
  if (c.r < 1.2 || c.x < AREA.x0 - 10 || c.x > AREA.x1 + 10 || c.z < AREA.z0 - 10 || c.z > AREA.z1 + 10) continue;
  for (let i = Math.floor((c.x - c.r) / CELL); i <= Math.floor((c.x + c.r) / CELL); i++)
    for (let j = Math.floor((c.z - c.r) / CELL); j <= Math.floor((c.z + c.r) / CELL); j++) {
      const k = key(i, j);
      if (!tallBins.has(k)) tallBins.set(k, []);
      tallBins.get(k).push(c);
    }
}
const ray = new THREE.Raycaster();
const down = new THREE.Vector3(0, -1, 0);
const origin = new THREE.Vector3();
const inPoly = (poly, x, z) => {
  let ins = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins;
  }
  return ins;
};
const blockAt = (x, z) => TP.TOWN_BLOCKS.find((b) => inPoly(b.poly, x, z));

const S = 0.5;
const flags = new Map(); // gridkey -> {x,z,kind,diff,col}
for (let x = AREA.x0; x <= AREA.x1; x += S) {
  for (let z = AREA.z0; z <= AREA.z1; z += S) {
    const k = key(Math.floor(x / CELL), Math.floor(z / CELL));
    origin.set(x, 60, z);
    ray.set(origin, down);
    const tb = tallBins.get(k);
    if (tb && tb.some((c) => Math.hypot(x - c.x, z - c.z) < c.r - 0.3)) continue; // onder een gebouw
    const fb = bins.get(k) || [];
    const hits = fb.length ? ray.intersectObjects(fb, false) : [];
    const floorY = hits.length ? hits[0].point.y : -Infinity;
    const terr = T.getTerrainHeight(x, z);
    const top = Math.max(floorY, terr);
    const col = hits.length && hits[0].point.y >= terr ? '#' + (hits[0].object.material.color?.getHexString?.() ?? '??????') : 'gras';
    const b = blockAt(x, z);
    const ds = DS.getDriveHeightAndWaterState(x, z, top + 0.3);
    const drive = ds.height;
    const gx = Math.round(x / S);
    const gz = Math.round(z / S);
    if (b && b.kind !== 'walk' && Math.abs(top - TP.PAVE_Y) > 0.05) flags.set(gx * 10000 + gz, { x, z, kind: 'stoep', diff: top - TP.PAVE_Y, col, block: b.id });
    else if (!ds.onAsphalt && Math.abs(top - drive) > 0.06) flags.set(gx * 10000 + gz, { x, z, kind: 'rijden', diff: top - drive, col, block: b?.id ?? '-' });
  }
}
// samenvoegen tot plekken (aangrenzende punten van dezelfde soort)
const seen = new Set();
const spots = [];
for (const [k, f] of flags) {
  if (seen.has(k)) continue;
  const stack = [k];
  seen.add(k);
  const pts = [];
  while (stack.length) {
    const c = stack.pop();
    const p = flags.get(c);
    pts.push(p);
    const gx = Math.round(p.x / S);
    const gz = Math.round(p.z / S);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = (gx + dx) * 10000 + gz + dz;
      if (!seen.has(n) && flags.has(n) && flags.get(n).kind === f.kind) { seen.add(n); stack.push(n); }
    }
  }
  const xs = pts.map((p) => p.x);
  const zs = pts.map((p) => p.z);
  const ds = pts.map((p) => p.diff);
  const cols = {};
  pts.forEach((p) => (cols[p.col] = (cols[p.col] || 0) + 1));
  spots.push({
    kind: f.kind, n: pts.length, block: f.block,
    x: [Math.min(...xs), Math.max(...xs)], z: [Math.min(...zs), Math.max(...zs)],
    lo: Math.min(...ds), hi: Math.max(...ds), col: Object.entries(cols).sort((a, b) => b[1] - a[1])[0][0]
  });
}
spots.sort((a, b) => b.n - a.n);
const lines = [`vlakke vloeren: ${nFloor}, afwijkende punten: ${flags.size}, plekken: ${spots.length}`];
for (const s of spots.slice(0, all ? 999 : 40)) {
  lines.push(`  ${s.kind.padEnd(6)} ${String(s.n).padStart(4)} pt  ${s.block.padEnd(13)} x ${s.x[0].toFixed(1)}..${s.x[1].toFixed(1)}  z ${s.z[0].toFixed(1)}..${s.z[1].toFixed(1)}  ${s.lo.toFixed(2)}..${s.hi.toFixed(2)} m  ${s.col}`);
}
// direct wegschrijven: bij process.exit gaat uitvoer naar een pijp anders verloren
fs.writeSync(1, lines.join('\n') + '\n');
// --dump <bestand>: alle afwijkende punten als JSON (om plekken verder uit te zoeken)
if (process.argv.includes('--dump')) fs.writeFileSync(process.argv[process.argv.indexOf('--dump') + 1], JSON.stringify([...flags.values()]));
process.exit(0);
