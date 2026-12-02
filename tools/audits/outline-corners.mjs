// Omlijning op hoeken: de lijn is een opgeblazen kopie van de vorm. Hoekpunten die op dezelfde plek liggen maar bij
// verschillende vlakken horen (hoek van een blok, rand van een kegel), moeten in de lijn ook op één plek blijven;
// anders valt de lijn daar open of springt hij. Meet per plek in de code hoeveel hoeken openvallen.
//   node audits/outline-corners.mjs          overzicht (slechtste plekken eerst)
// Een hoek telt als open als de opgeblazen punten meer dan 30% van de lijndikte uit elkaar liggen.
import { loadWorldWithSites, isOutline, sourceLine } from './common.mjs';

export async function measureOutlineCorners() {
  const { THREE, S, scene } = await loadWorldWithSites();
  const sites = new Map();
  let meshes = 0;
  let corners = 0;
  let open = 0;
  const seen = new Set();
  scene.traverse((o) => {
    if (!o.isMesh || !isOutline(THREE, S, o.material)) return;
    let main = o.parent && o.parent.isMesh ? o.parent : null;
    if (!main && o.parent) {
      const i = o.parent.children.indexOf(o);
      main = o.parent.children.slice(0, i).reverse().find((s) => s.isMesh && !isOutline(THREE, S, s.material));
    }
    if (!main || seen.has(o.geometry)) return;
    seen.add(o.geometry);
    const P = main.geometry.attributes.position;
    const Q = o.geometry.attributes.position;
    if (!P || !Q || P.count !== Q.count) return;
    meshes++;
    const groups = new Map();
    for (let i = 0; i < P.count; i++) {
      const k = `${P.getX(i).toFixed(4)},${P.getY(i).toFixed(4)},${P.getZ(i).toFixed(4)}`;
      let g = groups.get(k);
      if (!g) groups.set(k, (g = []));
      g.push(i);
    }
    let siteOpen = 0;
    let siteCorners = 0;
    for (const g of groups.values()) {
      if (g.length < 2) continue;
      let t = 0;
      for (const i of g) t = Math.max(t, Math.hypot(Q.getX(i) - P.getX(i), Q.getY(i) - P.getY(i), Q.getZ(i) - P.getZ(i)));
      if (!(t > 0)) continue;
      let spread = 0;
      const a = g[0];
      for (const i of g) spread = Math.max(spread, Math.hypot(Q.getX(i) - Q.getX(a), Q.getY(i) - Q.getY(a), Q.getZ(i) - Q.getZ(a)));
      siteCorners++;
      if (spread > 0.3 * t) siteOpen++;
    }
    corners += siteCorners;
    open += siteOpen;
    const site = main.userData.site || o.userData.site || '?';
    const e = sites.get(site) || { site, open: 0, corners: 0 };
    e.open += siteOpen;
    e.corners += siteCorners;
    sites.set(site, e);
  });
  return { meshes, corners, open, sites: [...sites.values()] };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1].endsWith('outline-corners.mjs')) {
  const r = await measureOutlineCorners();
  const bad = r.sites.filter((s) => s.open > 0).sort((a, b) => b.open - a.open);
  console.log(`${r.meshes} omlijnde vormen, ${r.corners} gedeelde hoekpunten, open in de lijn: ${r.open} (${(100 * r.open / Math.max(1, r.corners)).toFixed(1)}%), op ${bad.length} plekken`);
  bad.slice(0, 25).forEach((s) => console.log(`  ${String(s.open).padStart(6)} / ${String(s.corners).padEnd(6)} ${s.site.padEnd(32)} ${sourceLine(s.site).slice(0, 70)}`));
}
