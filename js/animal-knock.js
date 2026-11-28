import * as THREE from 'three';
import { WATER_LEVEL } from './roads.js';
import { getTerrainHeight } from './terrain.js';

// =========================================================
// AANRIJDEN VAN DIEREN (wilde dieren en koeien), met gewicht net als bij losse objecten.
// Elke soort reageert op zijn eigen manier (stijl):
//  - 'flutter'  kalkoen: fladdert klapwiekend omhoog en landt op zijn poten
//  - 'tumble'   vos, wasbeer, bever: maakt een koprol en landt op zijn poten
//  - 'fall'     hert: valt op zijn zij, trappelt met de poten en krabbelt op
//  - 'stagger'  eland, beer, koe: te zwaar om om te vallen; wankelt en schuift een stukje
// Wat het dier daarna doet (wegrennen, boos worden, aanvallen) staat bij het dier zelf (wildlife-ai.js, farm.js).
// =========================================================
export const ANIMAL_MASS = { chicken: 2, turkey: 9, fox: 7, raccoon: 8, beaver: 20, deer: 90, bear: 300, moose: 550, cow: 600 };
export const KNOCK_STYLE = {
  chicken: 'flutter', turkey: 'flutter', fox: 'tumble', raccoon: 'tumble', beaver: 'tumble', deer: 'fall', bear: 'stagger', moose: 'stagger', cow: 'stagger'
};

// Start het omver-rijden; geeft de remfactor voor het voertuig terug
export function startKnock(a, mass, velX, velZ, vehicleKg, style = 'fall') {
  const speed = Math.hypot(velX, velZ);
  const share = THREE.MathUtils.clamp(vehicleKg / (vehicleKg + mass * 9), 0.04, 0.8);
  const launch = speed * share;
  const len = speed || 1;
  const hop = THREE.MathUtils.clamp(1 - mass / 300, 0.05, 1);
  const side = Math.random() < 0.5 ? -1 : 1;
  let vy = (1.0 + Math.min(4.0, launch * 0.3)) * hop;
  if (style === 'flutter') vy = Math.max(4.5, vy * 1.8); // de kalkoen fladdert hoog op
  a.knock = {
    style,
    phase: 'air',
    vx: (velX / len) * launch,
    vz: (velZ / len) * launch,
    vy,
    lie: style === 'fall' ? side * 1.3 : style === 'stagger' ? side * 0.2 : 0,
    spin: style === 'tumble' ? 10 + Math.random() * 4 : 0, // koprol (rad/s)
    t: 0,
    age: 0
  };
  return 1 - Math.min(0.6, (mass / vehicleKg) * 2.2);
}

// Werkt de val bij; geeft true terug zolang het dier nog niet weer op zijn poten staat
export function updateKnock(a, obj, dt) {
  const k = a.knock;
  const p = obj.position;
  k.age += dt;
  obj.rotation.order = 'YXZ';
  const ground = () => Math.max(getTerrainHeight(p.x, p.z), WATER_LEVEL - 0.3);
  if (k.phase === 'air') {
    // de kalkoen zweeft door het klapwieken langzamer naar beneden
    k.vy -= (k.style === 'flutter' && k.vy < 0 ? 9 : 22) * dt;
    p.x += k.vx * dt;
    p.y += k.vy * dt;
    p.z += k.vz * dt;
    if (k.spin) obj.rotation.x += k.spin * dt;
    else obj.rotation.z = THREE.MathUtils.lerp(obj.rotation.z, k.lie, Math.min(1, 7 * dt));
    if (k.style === 'stagger') obj.rotation.x = Math.sin(k.age * 14) * 0.12; // wankelen
    const g = ground();
    if (p.y <= g && k.vy < 0) {
      if (Math.abs(k.vy) > 3.5 && k.style !== 'flutter') {
        k.vy *= -0.3;
        k.vx *= 0.6;
        k.vz *= 0.6;
      } else {
        p.y = g;
        k.phase = 'slide';
        if (k.spin) obj.rotation.x = 0; // landt op zijn poten
      }
    }
  } else if (k.phase === 'slide') {
    const fr = Math.exp(-6 * dt);
    k.vx *= fr;
    k.vz *= fr;
    p.x += k.vx * dt;
    p.z += k.vz * dt;
    p.y = ground();
    if (k.style === 'stagger') obj.rotation.x = Math.sin(k.age * 14) * 0.12;
    else obj.rotation.z = THREE.MathUtils.lerp(obj.rotation.z, k.lie, Math.min(1, 7 * dt));
    if (Math.hypot(k.vx, k.vz) < 0.3) {
      // alleen een hert blijft even liggen; de anderen staan meteen weer (of nog)
      k.phase = k.style === 'fall' ? 'down' : 'up';
      k.t = k.style === 'fall' ? 1.2 + Math.random() * 0.8 : 0.25;
    }
  } else if (k.phase === 'down') {
    k.t -= dt;
    p.y = ground();
    if (k.t <= 0) {
      k.phase = 'up';
      k.t = 0.6;
    }
  } else {
    k.t -= dt;
    p.y = ground();
    obj.rotation.z = THREE.MathUtils.lerp(obj.rotation.z, 0, Math.min(1, 6 * dt));
    obj.rotation.x = THREE.MathUtils.lerp(obj.rotation.x, 0, Math.min(1, 6 * dt));
    if (k.t <= 0) {
      obj.rotation.z = 0;
      obj.rotation.x = 0;
      a.knock = null;
      return false;
    }
  }
  return true;
}
