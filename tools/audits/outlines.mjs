// Lijndikte volgens de huisregel (outlineFor): per plek in de code de werkelijke dikte in de wereld (na alle
// schaling) tegen de maat van het onderdeel. Meldt alles buiten factor 0,4-1,8 van de regel (ogen uitgezonderd).
import { loadWorldWithSites, sourceLine, outlineRule, featureSize } from './common.mjs';
// alleen echte lijnen (opgeblazen vorm, BackSide); de donkere rand om glas valt hier buiten
const isOutline = (THREE, S, m) => m === S.outlineMat || (m && m.isMeshBasicMaterial && m.side === THREE.BackSide);

const { THREE, S, scene } = await loadWorldWithSites();
const box = new THREE.Box3();
const sizeO = new THREE.Vector3();
const sizeM = new THREE.Vector3();
const sc = new THREE.Vector3();
const tmp = new THREE.Matrix4();
const sites = new Map();
function add(site, eff, feat) {
  const e = sites.get(site) || { site, eff: [], feat: [] };
  e.eff.push(eff);
  e.feat.push(feat);
  sites.set(site, e);
}
scene.traverse((o) => {
  if (!o.isMesh || !isOutline(THREE, S, o.material)) return;
  // de vorm bij deze lijn: de ouder (addOutline) of het mesh ervoor in dezelfde groep
  let main = o.parent && o.parent.isMesh ? o.parent : null;
  if (!main && o.parent) {
    const i = o.parent.children.indexOf(o);
    main = o.parent.children.slice(0, i).reverse().find((s) => s.isMesh && !isOutline(THREE, S, s.material) && (!o.isInstancedMesh || (s.isInstancedMesh && s.count === o.count)));
  }
  if (!main) return;
  if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
  if (!main.geometry.boundingBox) main.geometry.computeBoundingBox();
  o.geometry.boundingBox.getSize(sizeO);
  main.geometry.boundingBox.getSize(sizeM);
  // de lijn groeit langs de normalen: in minstens één richting de volle dikte (kegels en open vormen niet overal)
  const tGeo = Math.max(sizeO.x - sizeM.x, sizeO.y - sizeM.y, sizeO.z - sizeM.z) / 2;
  if (!(tGeo > 0)) return;
  const samples = o.isInstancedMesh ? Math.min(o.count, 20) : 1;
  for (let i = 0; i < samples; i++) {
    tmp.copy(main.matrixWorld);
    if (o.isInstancedMesh) { const m = new THREE.Matrix4(); main.getMatrixAt(i, m); tmp.multiply(m); }
    tmp.decompose(new THREE.Vector3(), new THREE.Quaternion(), sc);
    const s = Math.cbrt(Math.abs(sc.x * sc.y * sc.z));
    if (!(s > 0)) continue;
    add(main.userData.site || '?', tGeo * s, featureSize([sizeM.x * Math.abs(sc.x), sizeM.y * Math.abs(sc.y), sizeM.z * Math.abs(sc.z)]));
  }
});
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const rows = [...sites.values()].map((e) => ({ site: e.site, n: e.eff.length, eff: med(e.eff), feat: med(e.feat) }))
  .map((r) => ({ ...r, q: r.eff / outlineRule(r.feat) }));
// uitzonderingen: ogen, en regels met een commentaar 'lijn-audit: <reden>'
const off = rows.filter((r) => (r.q < 0.4 || r.q > 1.8) && !/addEyes|Eye|lijn-audit:/.test(sourceLine(r.site)));
console.log(`${rows.length} plekken met een lijn; buiten de huisregel (factor 0,4-1,8, ogen uitgezonderd): ${off.length}`);
off.sort((a, b) => a.q - b.q).forEach((r) => console.log(`  ${r.q.toFixed(2).padStart(5)} ${r.site.padEnd(30)} lijn ${(r.eff * 100).toFixed(1)} cm, maat ${r.feat.toFixed(2)} m   ${sourceLine(r.site).slice(0, 80)}`));
process.exitCode = off.length ? 1 : 0;
