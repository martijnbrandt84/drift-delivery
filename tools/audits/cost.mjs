// Wat kost de wereld? Meshes (elk zichtbaar mesh = een tekenopdracht), lijnen, driehoeken, materialen; per bestand.
import { loadWorldWithSites, isOutline } from './common.mjs';

const { THREE, S, scene, ms } = await loadWorldWithSites({ merge: true });
const per = new Map();
const mats = new Set();
const geos = new Set();
let meshes = 0, tris = 0, outlines = 0, instanced = 0, hidden = 0;
const visible = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
scene.traverse((o) => {
  if (!o.isMesh) return;
  const g = o.geometry;
  const n = ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
  const ol = isOutline(THREE, S, o.material);
  const site = ol && o.parent && o.parent.isMesh ? o.parent.userData.site : o.userData.site;
  const f = (site || '?').replace(/:\d+$/, '');
  const e = per.get(f) || { f, meshes: 0, tris: 0, outl: 0 };
  e.meshes++; e.tris += n; if (ol) e.outl++;
  per.set(f, e);
  meshes++; tris += n; if (ol) outlines++; if (o.isInstancedMesh) instanced++; if (!visible(o)) hidden++;
  (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mats.add(m));
  geos.add(g);
});
console.log(`opbouw ${ms} ms`);
console.log(`wereld: ${meshes} meshes (${outlines} lijnen, ${instanced} instanced, ${hidden} verborgen), ${(tris / 1e6).toFixed(2)} M driehoeken, ${mats.size} materialen, ${geos.size} geometrieën`);
console.log('\nper bestand (meeste meshes eerst):');
[...per.values()].sort((a, b) => b.meshes - a.meshes).slice(0, 25).forEach((e) => console.log(`  ${e.f.padEnd(28)} ${String(e.meshes).padStart(6)} meshes ${String(e.outl).padStart(6)} lijnen ${(e.tris / 1e3).toFixed(0).padStart(6)}k driehoeken`));
