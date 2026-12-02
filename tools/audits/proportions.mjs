// Audit maatvoering: zijn verdiepingen, deuren en ramen op het hele eiland even groot?
// Per gebouw (alles met een kaartsoort, tagMap): de hoogste deur bij de grond, de raamhoogte en de verdiepingshoogte
// (afstand tussen de raamrijen), met de auto van de speler als maatstaf.
// node audits/proportions.mjs
import { loadGame, mod } from '../headless.mjs';

globalThis.__PINEWOOD_NO_MERGE__ = true;
await loadGame();
const THREE = await import('three');
const S = await mod('scene-setup');
const TK = await mod('town-kit');
const TP = await mod('town-plan');
const ST = await mod('state');

const box = new THREE.Box3();
const size = new THREE.Vector3();
const windowMeshes = new Set(TK.houseWindows.map((w) => w.mesh));
const buildings = new Map();
const ownerOf = (o) => {
  // het dichtstbijzijnde object met een kaartsoort (gebouwen zitten soms in een grotere groep, zoals een erf);
  // zonder kaartsoort: de groep direct onder de scène
  let p = o;
  let top = null;
  while (p && p !== S.scene) {
    if (p.userData && p.userData.mapKind) return p;
    top = p;
    p = p.parent;
  }
  return top && top !== o ? top : null;
};
S.scene.updateMatrixWorld(true);
S.scene.traverse((m) => {
  if (!m.isMesh || !m.geometry) return;
  const b = ownerOf(m);
  if (!b) return;
  if (!buildings.has(b)) {
    box.setFromObject(b);
    buildings.set(b, { kind: b.userData.mapKind || (b.name ? b.name.slice(0, 9) : '?'), base: box.min.y, top: box.max.y, x: (box.min.x + box.max.x) / 2, z: (box.min.z + box.max.z) / 2, wins: [], doors: [] });
  }
  const rec = buildings.get(b);
  if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
  box.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
  box.getSize(size);
  const mat = Array.isArray(m.material) ? m.material[0] : m.material;
  // ramen: de lichtgevende ramen van het spel, of een plat glasvlak (lichtblauw, zonder licht)
  const glassy = mat && mat.color && mat.isMeshBasicMaterial && mat.color.b > mat.color.r && mat.color.b > 0.6 && Math.min(size.x, size.z) < 0.2;
  if (windowMeshes.has(m) || mat === TK.warmWindowMat || glassy) {
    if (size.y > 0.3 && size.y < 3.5) rec.wins.push({ y: (box.min.y + box.max.y) / 2 - rec.base, h: size.y });
    return;
  }
  // deur: dun, staand, bij de grond, donker
  const thin = Math.min(size.x, size.z);
  const wide = Math.max(size.x, size.z);
  if (thin < 0.35 && wide > 0.7 && wide < 2.4 && size.y > 1.7 && size.y < 3.8 && box.min.y - rec.base < 1.4 && mat && mat.color) {
    const c = mat.color;
    const lum = 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
    if (lum < 0.45) rec.doors.push({ h: size.y, w: wide });
  }
});

const median = (a) => { if (!a.length) return null; const s = [...a].sort((p, q) => p - q); return s[s.length >> 1]; };
const inTown = (r) => r.x > TP.TOWN_BOUNDS.minX && r.x < TP.TOWN_BOUNDS.maxX && r.z > TP.TOWN_BOUNDS.minZ && r.z < TP.TOWN_BOUNDS.maxZ;
const rows = [];
for (const r of buildings.values()) {
  const ys = r.wins.map((w) => w.y).sort((a, b) => a - b);
  const centers = [];
  for (const y of ys) if (!centers.length || y - centers[centers.length - 1] > 1.2) centers.push(y);
  const gaps = centers.slice(1).map((y, i) => y - centers[i]);
  rows.push({
    where: inTown(r) ? 'centrum' : 'elders', kind: r.kind, x: r.x, z: r.z, h: r.top - r.base,
    door: r.doors.length ? Math.max(...r.doors.map((d) => d.h)) : null,
    win: median(r.wins.map((w) => w.h)), floor: median(gaps), rows: centers.length
  });
}
const f = (v) => (v == null ? '  -  ' : v.toFixed(2).padStart(5));
const car = ST.game.playerVeh.root;
box.setFromObject(car); box.getSize(size);
console.log(`maatstaf: auto van de speler ${size.z.toFixed(2)} lang, ${size.y.toFixed(2)} hoog`);
for (const where of ['elders', 'centrum']) {
  const list = rows.filter((r) => r.where === where && (r.door || r.floor));
  console.log(`\n${where}: ${list.length} gebouwen      deur   raam  verdieping  rijen  hoogte`);
  list.sort((a, b) => (a.kind > b.kind ? 1 : -1)).forEach((r) => console.log(`  ${r.kind.padEnd(9)} @${r.x.toFixed(0).padStart(4)},${r.z.toFixed(0).padStart(4)}  ${f(r.door)}  ${f(r.win)}  ${f(r.floor)}      ${String(r.rows).padStart(2)}   ${r.h.toFixed(1)}`));
  const d = list.map((r) => r.door).filter(Boolean);
  const fl = list.map((r) => r.floor).filter(Boolean);
  const w = list.map((r) => r.win).filter(Boolean);
  console.log(`  mediaan: deur ${f(median(d))}  raam ${f(median(w))}  verdieping ${f(median(fl))}`);
}
process.exit(0);
