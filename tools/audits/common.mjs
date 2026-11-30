// Gedeeld voor de audits: het spel laden met per mesh de plek in de code waar hij gemaakt is.
import fs from 'fs';
import path from 'path';
import { loadGame, mod, callSite, JS_DIR } from '../headless.mjs';

export async function loadWorldWithSites({ merge = false } = {}) {
  // lijn-audits moeten de losse onderdelen zien: samenvoegen uit (zie js/main.js)
  globalThis.__PINEWOOD_NO_MERGE__ = !merge;
  const THREE = await import('three');
  const orig = THREE.Mesh.prototype.updateMorphTargets;
  THREE.Mesh.prototype.updateMorphTargets = function () {
    this.userData.site = callSite(true);
    this.userData.rawSite = callSite(false);
    return orig.apply(this, arguments);
  };
  const ms = await loadGame();
  const S = await mod('scene-setup');
  S.scene.updateMatrixWorld(true);
  // instanced meshes houden om technische redenen hun plek niet bij: dat is de instanced vegetatie e.d.
  S.scene.traverse((o) => { if (o.isMesh && !o.userData.site) o.userData.site = o.isInstancedMesh ? '(instanced vegetatie e.d.)' : '?'; });
  return { THREE, S, scene: S.scene, ms };
}

export function isOutline(THREE, S, m) {
  // gewone lijnen (BackSide) en de donkere rand om glas (addFrameOutline, in lijnkleur)
  return m === S.outlineMat || (m && m.isMeshBasicMaterial && (m.side === THREE.BackSide || (m.color && m.color.getHex() === S.OUTLINE_HEX)));
}

const srcCache = new Map();
export function sourceLine(site) {
  const m = site && site.match(/^(.*\.js):(\d+)$/);
  if (!m) return '';
  if (!srcCache.has(m[1])) {
    const p = path.join(JS_DIR, m[1]);
    srcCache.set(m[1], fs.existsSync(p) ? fs.readFileSync(p, 'utf-8').split('\n') : []);
  }
  return (srcCache.get(m[1])[+m[2] - 1] || '').trim();
}

// huisregel lijndikte (zie outlineFor in core/scene-setup.js)
export const outlineRule = (size) => Math.min(0.055, Math.max(0.006, 0.03 * Math.pow(Math.max(size, 0.001), 0.45)));
// kenmerkende maat: meetkundig gemiddelde van de drie maten; platte vlakken met hun twee grootste
export function featureSize(d) {
  const s = [...d].sort((a, b) => b - a);
  return s[2] < 0.01 ? Math.sqrt(s[0] * s[1]) : Math.cbrt(s[0] * s[1] * s[2]);
}
