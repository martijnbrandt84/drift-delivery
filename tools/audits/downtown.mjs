// Audit Downtown Pinewood: gebouwen per blok, bebouwde gevellengte per straatkant, maten van straten en kavels.
// node audits/downtown.mjs
import { loadGame, mod } from '../headless.mjs';

await loadGame();
const TP = await mod('town-plan');
const D = await mod('demolition');
const DT = await mod('downtown');
const S = await mod('scene-setup');

// gebouwen: getagde groepen op een blok; breedte langs de voorgevel uit de omhullende doos
const THREE = await import('three');
const buildings = [];
S.scene.children.forEach((o) => {
  const tag = o.userData && o.userData.mapKind;
  if (!tag || !['shop', 'civic', 'industry', 'home'].includes(tag)) return;
  const b = TP.townBlockAt(o.position.x, o.position.z);
  if (!b) return;
  const yaw = o.rotation.y;
  const box = new THREE.Box3().setFromObject(o);
  const along = Math.abs(Math.cos(yaw)) > 0.5 ? box.max.x - box.min.x : box.max.z - box.min.z;
  const face = Math.round(Math.sin(yaw)) ? (Math.sin(yaw) > 0 ? 'oost' : 'west') : (Math.cos(yaw) > 0 ? 'zuid' : 'noord');
  buildings.push({ block: b.id, tag, h: o.userData.height ?? 0, w: Math.min(along, 40), face });
});
console.log(`gebouwen in het centrum: ${buildings.length} (woningen/appartementen: ${buildings.filter((q) => q.tag === 'home').length})`);
for (const b of TP.TOWN_BLOCKS) {
  const L = DT.insetPoly(b.poly, TP.WALK);
  const xs = L.map((p) => p[0]);
  const zs = L.map((p) => p[1]);
  const w = Math.max(...xs) - Math.min(...xs);
  const d = Math.max(...zs) - Math.min(...zs);
  const here = buildings.filter((q) => q.block === b.id);
  const per = {};
  here.forEach((q) => { per[q.face] = (per[q.face] || 0) + q.w; });
  const side = (f, len) => `${f} ${Math.round(Math.min(100, (100 * (per[f] || 0)) / len))}%`;
  console.log(`${b.id.padEnd(13)} kavel ${w.toFixed(1)} x ${d.toFixed(1)} m, ${here.length} gebouwen, hoogtes ${here.map((q) => q.h.toFixed(0)).join('/')}; voorgevels: ${side('noord', w)}, ${side('zuid', w)}, ${side('west', d)}, ${side('oost', d)}`);
}
// variatieregel: buren in een gevelrij verschillen in kleur en kop (facadeRows in places/downtown.js)
let bad = 0;
let pairs = 0;
for (const row of DT.facadeRows) for (let i = 1; i < row.looks.length; i++) {
  const a = row.looks[i - 1];
  const b = row.looks[i];
  pairs++;
  if (a.wall === b.wall || a.top === b.top) { bad++; console.log(`  te gelijk in ${row.block}: ${JSON.stringify(a)} / ${JSON.stringify(b)}`); }
}
console.log(`variatieregel: ${pairs} buren in ${DT.facadeRows.length} rijen, te gelijk ${bad}`);
console.log('straten:', TP.TOWN_STREETS.map((s) => `${s.name} ${(s.hw * 2).toFixed(0)} m`).join(', '), `+ stoep ${TP.WALK} m`);
process.exit(0);
