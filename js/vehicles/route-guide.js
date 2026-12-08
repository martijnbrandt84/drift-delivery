// =========================================================
// ROUTE OP DE WEG: een lichtgroene pijlenstrook over het asfalt (bezorgen, politieachtervolging).
// createRouteGuide() geeft { show(pts), clear(), distTo(x, z) }; pts = [{ x, y, z }] langs de weg.
// =========================================================
import * as THREE from 'three';
import { scene } from '../core/scene-setup.js';
import { markDynamic } from '../core/static.js';

const chevronTex = (() => {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(156,240,108,0.55)';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#e9ffd8';
  ctx.strokeStyle = '#2a1810';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(10, 14); ctx.lineTo(32, 46); ctx.lineTo(54, 14); ctx.lineTo(54, 26); ctx.lineTo(32, 58); ctx.lineTo(10, 26); ctx.closePath();
  ctx.fill();
  ctx.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapT = THREE.RepeatWrapping;
  return t;
})();
const routeMat = new THREE.MeshBasicMaterial({ map: chevronTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, toneMapped: false });

function buildRibbon(pts) {
  // gelijkmatig herbemonsteren (~1,5 m) en de hoogte iets gladstrijken
  const res = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = res[res.length - 1];
    const b = pts[i];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.floor(d / 1.5);
    for (let k = 1; k <= n; k++) {
      const f = (k * 1.5) / d;
      res.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f });
    }
    if (d - n * 1.5 > 0.3) res.push(b);
  }
  const pos = [];
  const uv = [];
  const idx = [];
  let along = 0;
  const HW = 0.7;
  for (let i = 0; i < res.length; i++) {
    const a = res[Math.max(0, i - 1)];
    const b = res[Math.min(res.length - 1, i + 1)];
    const dl = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = -(b.z - a.z) / dl;
    const nz = (b.x - a.x) / dl;
    if (i > 0) along += Math.hypot(res[i].x - res[i - 1].x, res[i].z - res[i - 1].z);
    const y = res[i].y + 0.2; // net boven het asfalt (de weg ligt iets boven de wegpunten)
    pos.push(res[i].x + nx * HW, y, res[i].z + nz * HW, res[i].x - nx * HW, y, res[i].z - nz * HW);
    uv.push(0, -along / 1.6, 1, -along / 1.6);
    if (i > 0) {
      const p = (i - 1) * 2;
      idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
export function createRouteGuide() {
  let mesh = null;
  let pts = [];
  return {
    show(p) {
      if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); mesh = null; }
      pts = p || [];
      if (pts.length < 2) return;
      mesh = new THREE.Mesh(buildRibbon(pts), routeMat);
      mesh.renderOrder = 2;
      mesh.frustumCulled = false;
      scene.add(mesh);
      markDynamic(mesh);
    },
    clear() { this.show(null); },
    // afstand tot de route (elke tweede punt is genoeg)
    distTo(x, z) {
      let best = Infinity;
      for (let i = 0; i < pts.length; i += 2) best = Math.min(best, Math.hypot(pts[i].x - x, pts[i].z - z));
      return best;
    }
  };
}
