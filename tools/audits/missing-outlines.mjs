// Zichtbare, niet-platte onderdelen zonder lijn, per plek in de code. Veel daarvan horen zo (vlekken en strepen
// op een omlijnd voorwerp, wieldoppen, glas, vloeren gelijk met de grond, gras en riet); losse voorwerpen
// waarvan je de rand tegen de achtergrond ziet horen wel een lijn te hebben (addOutline / createOutlinedMesh).
import { loadWorldWithSites, isOutline, sourceLine } from './common.mjs';

// --alles: ook lichtgevende (basic) materialen en platte vlakken meenemen
const ALL = process.argv.includes('--alles');
const { THREE, S, scene } = await loadWorldWithSites();
const size = new THREE.Vector3();
const sc = new THREE.Vector3();
const sites = new Map();
scene.traverse((o) => {
  if (!o.isMesh) return;
  const mat = Array.isArray(o.material) ? o.material[0] : o.material;
  if (!mat || isOutline(THREE, S, mat)) return;
  const basic = mat.isMeshBasicMaterial;
  if (!(basic || mat.isMeshToonMaterial || mat.isMeshLambertMaterial || mat.isMeshStandardMaterial || mat.isMeshPhongMaterial)) return;
  if (basic && !ALL) return; // lampjes, glas en andere lichtgevende delen alleen met --alles
  if (mat.transparent && mat.opacity < 0.5) return; // lichtbundels, halo's e.d.
  if (o.children.some((c) => c.isMesh && isOutline(THREE, S, c.material))) return;
  const sib = o.parent ? o.parent.children : [];
  if (sib.some((s) => s !== o && s.isMesh && isOutline(THREE, S, s.material) && (!o.isInstancedMesh || (s.isInstancedMesh && s.count === o.count)))) return;
  if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
  o.geometry.boundingBox.getSize(size);
  o.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), sc);
  const d = [size.x * Math.abs(sc.x), size.y * Math.abs(sc.y), size.z * Math.abs(sc.z)].sort((a, b) => a - b);
  if (d[2] > 60 || (d[0] < 0.04 && !ALL)) return; // terrein/zee; platte vlakken (vlaggen, stickers) alleen met --alles
  const k = o.userData.site || '?';
  const e = sites.get(k) || { site: k, n: 0, dims: d.map((v) => v.toFixed(2)).join('x'), kind: (basic ? 'licht/glas ' : '') + (d[0] < 0.04 ? 'plat' : '') };
  e.n += o.isInstancedMesh ? o.count : 1;
  sites.set(k, e);
});
const rows = [...sites.values()].sort((a, b) => b.n - a.n);
console.log(`${rows.length} plekken met onderdelen zonder lijn (${rows.reduce((s, r) => s + r.n, 0)} onderdelen)`);
rows.forEach((r) => console.log(`  ${String(r.n).padStart(5)} ${r.site.padEnd(30)} ${r.kind.padEnd(16)} ${r.dims.padEnd(18)} ${sourceLine(r.site).slice(0, 70)}`));
