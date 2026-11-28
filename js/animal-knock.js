import * as THREE from 'three';
import { WATER_LEVEL } from './roads.js';
import { getTerrainHeight } from './terrain.js';

// =========================================================
// AANRIJDEN VAN DIEREN (wilde dieren en koeien), met gewicht net als bij losse objecten:
//  - lichte dieren (kalkoen, vos) worden een eind weggeduwd, vallen om en krabbelen weer op
//  - een hert valt om en schuift een paar meter
//  - zware dieren (beer, eland, koe) wankelen maar blijven staan; de auto remt flink af
// Langzaam tegen een dier aan rijden duwt een licht dier opzij; een zwaar dier duwt de auto terug.
// Na het opstaan rent het dier weg.
// =========================================================
export const ANIMAL_MASS = { turkey: 9, fox: 7, raccoon: 8, beaver: 20, deer: 90, bear: 300, moose: 550, cow: 600 };

// Start het omver-rijden; geeft de remfactor voor het voertuig terug
export function startKnock(a, mass, velX, velZ, vehicleKg) {
  const speed = Math.hypot(velX, velZ);
  const share = THREE.MathUtils.clamp(vehicleKg / (vehicleKg + mass * 9), 0.04, 0.8);
  const launch = speed * share;
  const len = speed || 1;
  const heavy = mass >= 250;
  const hop = THREE.MathUtils.clamp(1 - mass / 300, 0.05, 1);
  const side = Math.random() < 0.5 ? -1 : 1;
  a.knock = {
    phase: 'air',
    vx: (velX / len) * launch,
    vz: (velZ / len) * launch,
    vy: (1.0 + Math.min(4.0, launch * 0.3)) * hop,
    lie: heavy ? side * 0.18 : side * 1.3, // zware dieren wankelen alleen
    t: 0,
    heavy
  };
  return 1 - Math.min(0.6, (mass / vehicleKg) * 2.2);
}

// Werkt de val bij; geeft true terug zolang het dier nog niet weer op zijn poten staat
export function updateKnock(a, obj, dt) {
  const k = a.knock;
  const p = obj.position;
  obj.rotation.order = 'YXZ';
  const ground = () => Math.max(getTerrainHeight(p.x, p.z), WATER_LEVEL - 0.3);
  if (k.phase === 'air') {
    k.vy -= 22 * dt;
    p.x += k.vx * dt;
    p.y += k.vy * dt;
    p.z += k.vz * dt;
    obj.rotation.z = THREE.MathUtils.lerp(obj.rotation.z, k.lie, Math.min(1, 7 * dt));
    const g = ground();
    if (p.y <= g && k.vy < 0) {
      if (Math.abs(k.vy) > 3.5) {
        k.vy *= -0.3;
        k.vx *= 0.6;
        k.vz *= 0.6;
      } else {
        p.y = g;
        k.phase = 'slide';
      }
    }
  } else if (k.phase === 'slide') {
    const fr = Math.exp(-6 * dt);
    k.vx *= fr;
    k.vz *= fr;
    p.x += k.vx * dt;
    p.z += k.vz * dt;
    p.y = ground();
    obj.rotation.z = THREE.MathUtils.lerp(obj.rotation.z, k.lie, Math.min(1, 7 * dt));
    if (Math.hypot(k.vx, k.vz) < 0.3) {
      k.phase = 'down';
      k.t = k.heavy ? 0.25 : 1.2 + Math.random() * 0.8;
    }
  } else if (k.phase === 'down') {
    k.t -= dt;
    p.y = ground();
    if (k.t <= 0) {
      k.phase = 'up';
      k.t = k.heavy ? 0.3 : 0.6;
    }
  } else {
    k.t -= dt;
    p.y = ground();
    obj.rotation.z = THREE.MathUtils.lerp(obj.rotation.z, 0, Math.min(1, 6 * dt));
    if (k.t <= 0) {
      obj.rotation.z = 0;
      a.knock = null;
      return false;
    }
  }
  return true;
}
