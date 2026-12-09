// =========================================================
// BOTSINGEN VOELEN (ronde 4)
// Elke botsing van de speler (muur, gebouw, boom, geparkeerde auto, verkeer, politie, vluchtauto, stammen) meldt
// zich hier met playerImpact(kracht, richting). Drie dingen, zonder stripeffecten:
//  - het beeld schudt kort, naar de kracht (niet als het toestel "minder beweging" vraagt: prefers-reduced-motion);
//  - de telefoon trilt kort (navigator.vibrate, waar het kan);
//  - de carrosserie krijgt een deuk op de plek van de klap, begrensd zodat de auto in stijl blijft.
// kracht: naderingssnelheid in m/s; (dx, dz): richting van de auto naar wat hij raakt (wereld).
// =========================================================
import * as THREE from 'three';
import { game } from './state.js';

const reducedMotion = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : { matches: false };

export const MIN_HIT = 3; // m/s: lichter is geen klap (schuren, duwen)
const DENT_MIN = 6; // m/s: vanaf hier een deuk
const DENT_RADIUS = 0.6; // m: zo groot is een deuk
const DENT_STEP = 0.07; // m: hooguit zo diep per klap
const DENT_MAX = 0.16; // m: nooit dieper dan dit (de auto blijft een auto)

export const shake = { amp: 0, t: 0 };
let lastHit = -1;
let lastBuzz = -1;
let clock = 0; // speltijd (s), loopt mee in applyCameraShake (elk beeld)
const now = () => clock;

export function playerImpact(strength, dx, dz) {
  if (!(strength >= MIN_HIT)) return;
  const t = now();
  // één klap kan in een paar beelden achter elkaar gemeld worden: dan telt alleen de zwaarste
  const repeat = t - lastHit < 0.25;
  lastHit = t;
  // schudden: 3 m/s nauwelijks, 20 m/s stevig (hooguit 0,4 m)
  const amp = Math.min(0.4, (strength - MIN_HIT) * 0.024 + 0.04);
  if (!reducedMotion.matches && amp > shake.amp) { shake.amp = amp; shake.t = 0; }
  // trillen: kort en licht, langer bij een harde klap
  if (t - lastBuzz > 0.3 && typeof navigator !== 'undefined' && navigator.vibrate) {
    lastBuzz = t;
    try { navigator.vibrate(Math.round(Math.min(140, 25 + strength * 5))); } catch { /* niet ondersteund */ }
  }
  if (!repeat && strength >= DENT_MIN) dentVehicle(game.playerVeh, dx, dz, Math.min(DENT_STEP, (strength - DENT_MIN) * 0.006 + 0.02));
}

// Na de volgcamera: een korte, uitdempende trilling (positie, geen draai: rustig voor de ogen)
export function applyCameraShake(camera, dt) {
  clock += dt;
  if (shake.amp < 0.002) { shake.amp = 0; return; }
  shake.t += dt;
  const a = shake.amp;
  const t = shake.t * 38;
  camera.position.x += Math.sin(t * 1.0) * a;
  camera.position.y += Math.sin(t * 1.37 + 1.1) * a * 0.6;
  camera.position.z += Math.sin(t * 0.83 + 2.3) * a;
  shake.amp *= Math.exp(-dt * 9); // na ~0,35 s weg
}

// ---------- deuken ----------
// Alleen in de eigen (samengevoegde) carrosseriedelen van de auto (userData.ownGeo, zie mergeVehicleBody): gedeelde
// vormen (wielen, lampjes) worden nooit vervormd. Lijn en vlak krijgen dezelfde deuk, zodat de lijn blijft kloppen.
const _box = new THREE.Box3();
const _c = new THREE.Vector3();
const _s = new THREE.Vector3();
const _inv = new THREE.Matrix4();
const _d = new THREE.Vector3();
export function dentVehicle(veh, dx, dz, depth) {
  const body = veh && veh.body;
  if (!body) return 0;
  const parts = [];
  body.traverse((o) => { if (o.isMesh && o.userData.ownGeo) parts.push(o); });
  if (!parts.length) return 0;
  // richting van de klap in de assen van de carrosserie
  body.updateMatrixWorld(true);
  _inv.copy(body.matrixWorld).invert();
  _d.set(dx, 0, dz).transformDirection(_inv);
  _d.y = 0;
  if (_d.lengthSq() < 1e-6) return 0;
  _d.normalize();
  // plek van de klap: de rand van de carrosserie in die richting, op ~2/3 van de hoogte
  _box.makeEmpty();
  for (const o of parts) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); _box.union(o.geometry.boundingBox); }
  _box.getCenter(_c);
  _box.getSize(_s);
  const sx = Math.abs(_d.x) > 1e-4 ? (_s.x / 2) / Math.abs(_d.x) : Infinity;
  const sz = Math.abs(_d.z) > 1e-4 ? (_s.z / 2) / Math.abs(_d.z) : Infinity;
  const reach = Math.min(sx, sz);
  const hx = _c.x + _d.x * reach;
  const hz = _c.z + _d.z * reach;
  const hy = _box.min.y + _s.y * 0.45;
  let moved = 0;
  for (const o of parts) {
    const pos = o.geometry.attributes.position;
    const a = pos.array;
    const home = o.userData.dentHome || (o.userData.dentHome = a.slice());
    for (let i = 0; i < pos.count; i++) {
      const x = a[i * 3], y = a[i * 3 + 1], z = a[i * 3 + 2];
      const r2 = ((x - hx) ** 2 + (y - hy) ** 2 * 0.6 + (z - hz) ** 2) / (DENT_RADIUS * DENT_RADIUS);
      if (r2 >= 1) continue;
      const f = (1 - r2) ** 2;
      let nx = x - _d.x * depth * f;
      let nz = z - _d.z * depth * f;
      // begrenzen: nooit verder dan DENT_MAX van de oorspronkelijke plek
      const ox = nx - home[i * 3], oz = nz - home[i * 3 + 2];
      const off = Math.hypot(ox, oz);
      if (off > DENT_MAX) { nx = home[i * 3] + (ox / off) * DENT_MAX; nz = home[i * 3 + 2] + (oz / off) * DENT_MAX; }
      a[i * 3] = nx;
      a[i * 3 + 2] = nz;
      moved++;
    }
    pos.needsUpdate = true;
  }
  return moved;
}

// Herstellen (nieuwe auto, of later een garage): alles terug naar de oorspronkelijke vorm
export function repairVehicle(veh) {
  if (!veh || !veh.body) return;
  veh.body.traverse((o) => {
    if (!o.isMesh || !o.userData.dentHome) return;
    o.geometry.attributes.position.array.set(o.userData.dentHome);
    o.geometry.attributes.position.needsUpdate = true;
  });
}
