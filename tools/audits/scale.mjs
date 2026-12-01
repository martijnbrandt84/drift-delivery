// Audit schaal: maten van voertuigen, straatmeubilair en gebouwen in Downtown vergeleken met de rest van het eiland.
// node audits/scale.mjs
import { loadGame, mod } from '../headless.mjs';

globalThis.__PINEWOOD_NO_MERGE__ = true; // losse onderdelen meten (zie ARCHITECTURE.md)
await loadGame();
const THREE = await import('three');
const S = await mod('scene-setup');
const D = await mod('demolition');
const V = await mod('vehicles');
const ST = await mod('state');
const TP = await mod('town-plan');

// alleen zichtbare, ondoorzichtige delen (geen lichtbundels, gloed of lijnen)
const size = (o) => {
  o.updateMatrixWorld(true);
  const b = new THREE.Box3();
  o.traverseVisible((m) => {
    if (!m.isMesh || !m.geometry) return;
    const mat = m.material;
    if (mat && (mat.transparent || mat === S.outlineMat)) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    b.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld));
  });
  const s = new THREE.Vector3();
  b.getSize(s);
  return s;
};
const f = (v) => v.toFixed(2);
const veh = (name, root) => {
  const s = size(root);
  console.log(`  ${name.padEnd(24)} l ${f(Math.max(s.x, s.z))}  b ${f(Math.min(s.x, s.z))}  h ${f(s.y)}`);
};
console.log('voertuigen (m):');
veh('speler (Woody)', ST.game.playerVeh.root);
V.trafficVehicles.slice(0, 6).forEach((t) => veh(t.veh.name || 'verkeer', t.veh.root));

console.log('straatmeubilair (hoogte, m), in en buiten het centrum:');
const seen = new Map();
for (const d of D.destructibles) {
  if (!d.mesh || d.instRefs) continue;
  const inTown = !!TP.townBlockAt(d.x, d.z);
  const key = `${d.label}|${inTown ? 'centrum' : 'elders'}`;
  if (seen.has(key)) continue;
  if (!['Street lamp', 'Bench', 'Fire hydrant', 'Trash can', 'Mailbox', 'Town tree', 'Park tree'].includes(d.label)) continue;
  const s = size(d.mesh);
  seen.set(key, true);
  console.log(`  ${d.label.padEnd(14)} ${(inTown ? 'centrum' : 'elders').padEnd(8)} h ${f(s.y)}  b ${f(Math.max(s.x, s.z))}`);
}

console.log('gebouwen (hoogte en grondvlak, m):');
const rows = [];
S.scene.children.forEach((o) => {
  const k = o.userData && o.userData.mapKind;
  if (!k || !['shop', 'civic', 'industry', 'home', 'leisure'].includes(k)) return;
  const s = size(o);
  if (s.y < 3) return;
  rows.push({ where: TP.townBlockAt(o.position.x, o.position.z) ? 'centrum' : 'elders', k, h: s.y, w: Math.max(s.x, s.z), d: Math.min(s.x, s.z), x: o.position.x, z: o.position.z, look: o.userData.look });
});
for (const where of ['centrum', 'elders']) {
  const r = rows.filter((q) => q.where === where);
  const hs = r.map((q) => q.h).sort((a, b) => a - b);
  console.log(`  ${where}: ${r.length} gebouwen, hoogte min ${f(hs[0])} mediaan ${f(hs[Math.floor(hs.length / 2)])} max ${f(hs[hs.length - 1])}`);
  if (where === 'elders') r.forEach((q) => console.log(`    ${q.k.padEnd(9)} @${q.x.toFixed(0)},${q.z.toFixed(0)}  h ${f(q.h)}  ${f(q.w)} x ${f(q.d)}`));
}
process.exit(0);
