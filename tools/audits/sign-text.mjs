// Tekst op borden: past elke tekst, staat hij niet uitgerekt, en is hij groot genoeg om te lezen?
// Gebruik: node audits/sign-text.mjs [--alles]   (zonder --alles alleen de afwijkingen)
// Breedtes zijn in node geschat (vette schreefloze letter); de browser meet echt, fitText zorgt daar dat het past.
import { loadWorldWithSites } from './common.mjs';
import { mod } from '../headless.mjs';

export async function signReport() {
  const { THREE, scene } = await loadWorldWithSites();
  const T = await mod('sign-text');
  // per canvas: de vlakken in de wereld die het tonen
  const byCanvas = new Map();
  const sc = new THREE.Vector3();
  scene.traverse((o) => {
    const mats = o.isMesh ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    mats.forEach((m) => {
      const img = m && m.map && m.map.image;
      if (!img) return;
      const g = o.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      const s = new THREE.Vector3();
      g.boundingBox.getSize(s);
      o.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), sc);
      const w = s.x * Math.abs(sc.x);
      const h = s.y * Math.abs(sc.y);
      if (!(w > 0 && h > 0)) return;
      if (!byCanvas.has(img)) byCanvas.set(img, []);
      byCanvas.get(img).push({ w, h, site: o.userData.site || '?', mesh: o });
    });
  });

  // Staat er iets voor de tekst? Vanaf links, midden en rechts van elke regel recht naar het bord kijken.
  const Static = await mod('static');
  const visible = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  const dynamic = (o) => { for (let p = o; p; p = p.parent) if (Static.isDynamic(p)) return true; return false; };
  const solid = [];
  scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !visible(o) || dynamic(o)) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!m || (m.transparent && m.opacity < 0.5) || m.colorWrite === false) return;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const c = o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
    const r = o.geometry.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis();
    if (r > 40) return; // terrein, zee: daar staat geen bord achter
    solid.push({ o, c, r });
  });
  const ray = new THREE.Raycaster();
  const blockedBy = (plane, e) => {
    const g = plane.geometry;
    const bb = g.boundingBox;
    const c = e.canvas;
    const n = new THREE.Vector3(0, 0, 1).transformDirection(plane.matrixWorld);
    const out = new Set();
    [e.left + (e.right - e.left) * 0.04, (e.left + e.right) / 2, e.right - (e.right - e.left) * 0.04].forEach((cx) => {
      const lx = bb.min.x + (cx / c.width) * (bb.max.x - bb.min.x);
      const ly = bb.max.y - (e.y / c.height) * (bb.max.y - bb.min.y);
      const p = new THREE.Vector3(lx, ly, 0).applyMatrix4(plane.matrixWorld);
      const from = p.clone().addScaledVector(n, 4);
      ray.set(from, n.clone().negate());
      ray.far = 3.97;
      // niet meegeteld: heel kleine dingen (lampjes in een slinger) en voertuigen (rijden weg of staan willekeurig
      // geparkeerd)
      const near = solid.filter((s) => s.o !== plane && s.r > 0.2 && !String(s.o.userData.site).startsWith('vehicles/') && s.c.distanceTo(p) < s.r + 4.2).map((s) => s.o);
      const hit = ray.intersectObjects(near, false)[0];
      if (hit) { out.add(hit.object.userData.site || hit.object.name || '?'); if (process.env.SIGN_DEBUG) console.log('DBG', e.text, 'bord', p.toArray().map((v) => v.toFixed(1)).join(','), 'normaal', n.toArray().map((v) => v.toFixed(2)).join(','), 'raakt', hit.object.userData.site, 'op', hit.point.toArray().map((v) => v.toFixed(1)).join(','), 'afstand', (4 - hit.distance).toFixed(2)); }
    });
    return [...out];
  };

  const rows = [];
  for (const e of T.signTextLog) {
    const c = e.canvas;
    const planes = (c && byCanvas.get(c)) || [];
    const p = planes[0];
    const row = { text: e.text, role: e.role, px: e.px, fits: e.width <= e.room + 0.5, site: p ? p.site : '(niet in de wereld)' };
    row.blocked = [];
    planes.forEach((pl) => blockedBy(pl.mesh, e).forEach((s) => row.blocked.push(s)));
    if (p) {
      const mPerPxY = p.h / c.height;
      const mPerPxX = p.w / c.width;
      row.stretch = mPerPxX / mPerPxY; // 1 = niet uitgerekt
      row.capM = e.px * T.CAP_RATIO * mPerPxY;
      row.min = { name: T.SIGN_MIN_CAP_M, sub: T.SIGN_MIN_SUB_M, vehicle: T.SIGN_MIN_VEHICLE_M }[e.role] ?? 0;
    }
    rows.push(row);
  }
  return { rows, T };
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1].endsWith('sign-text.mjs')) {
  const ALL = process.argv.includes('--alles');
  const { rows } = await signReport();
  const seen = new Set();
  const bad = (r) => !r.fits || r.blocked.length > 0 || (r.stretch && (r.stretch < 0.85 || r.stretch > 1.18)) || (r.capM !== undefined && r.capM < r.min);
  let nBad = 0;
  console.log('tekst                          rol   px  past  rek   letter(m)  plek');
  for (const r of rows) {
    const k = `${r.text}|${r.site}`;
    if (seen.has(k)) continue;
    seen.add(k);
    if (bad(r)) nBad++;
    if (!ALL && !bad(r)) continue;
    console.log(`${bad(r) ? '!' : ' '} ${r.text.slice(0, 28).padEnd(28)} ${r.role.padEnd(4)} ${String(r.px).padStart(4)}  ${r.fits ? 'ja ' : 'NEE'}  ${r.stretch ? r.stretch.toFixed(2) : '  - '}  ${r.capM !== undefined ? r.capM.toFixed(2).padStart(5) : '   - '}      ${r.site}${r.blocked.length ? '  VERSTOPT achter ' + [...new Set(r.blocked)].join(', ') : ''}`);
  }
  console.log(`${seen.size} teksten, ${nBad} buiten de regels (past niet, uitgerekt > 15%, te klein om te lezen, of verstopt)`);
}
