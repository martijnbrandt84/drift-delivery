// Welke objecten bewegen er? De speler rijdt langs alle percelen en dieren; per beeld wordt bijgehouden welke
// objecten hun positie, draaiing of schaal veranderen. Uitkomst per plek in de code (waar het object gemaakt is).
import { loadWorldWithSites } from './common.mjs';
import { step, mod, key } from '../headless.mjs';

const { THREE, scene } = await loadWorldWithSites();
const W = await mod('water-lots');
const { game, carState } = await mod('state');
const WL = await mod('wildlife');
const snap = new Map();
const take = (o) => [o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w, o.scale.x, o.scale.y, o.scale.z, o.rotation.x, o.rotation.y, o.rotation.z];
scene.traverse((o) => snap.set(o, take(o)));
const moved = new Set();
const check = () => {
  for (const [o, s] of snap) {
    if (moved.has(o)) continue;
    const n = take(o);
    for (let i = 0; i < n.length; i++) if (Math.abs(n[i] - s[i]) > 1e-6) { moved.add(o); break; }
  }
};
// rondrit: alle percelen en een deel van de dieren, met gas erop
const stops = W.ruralLots.map((l) => [l.x, l.z]);
[...WL.deerList, ...WL.foxes].slice(0, 20).forEach((a) => stops.push([a.root.position.x + 15, a.root.position.z]));
for (const [x, z] of stops) {
  game.playerVeh.root.position.set(x, game.playerVeh.root.position.y, z);
  carState.vx = 0; carState.vz = 0;
  key('KeyW');
  step(40);
  key('KeyW', false);
  step(20);
  check();
}
// winter en nacht
const U = await mod('ui-controls');
U.toggleChristmasLandscape(); step(60); check(); U.toggleChristmasLandscape(); step(20); check();
U.toggleNightMode(); step(30); check(); U.toggleNightMode(); step(10); check();

// per object direct onder de scene (dat is het niveau waarop vastgezet wordt): bevat het iets dat beweegt?
const topOf = (o) => { while (o.parent && o.parent !== scene) o = o.parent; return o; };
const fileOf = (root) => {
  const count = new Map();
  root.traverse((c) => { const s = c.userData.site; if (s) { const f = s.replace(/:\d+$/, ''); count.set(f, (count.get(f) || 0) + 1); } });
  return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '(' + root.type + ')';
};
const tops = new Map();
for (const o of moved) { const r = topOf(o); tops.set(r, (tops.get(r) || 0) + 1); }
const perFile = new Map();
for (const r of tops.keys()) { const f = fileOf(r); perFile.set(f, (perFile.get(f) || 0) + 1); }
let staticTop = 0, staticObjs = 0;
for (const c of scene.children) if (!tops.has(c)) { staticTop++; c.traverse(() => staticObjs++); }
console.log(`bewogen: ${moved.size} van ${snap.size} objecten; ${tops.size} van ${scene.children.length} objecten direct onder de scene bevatten iets dat beweegt`);
console.log(`stilstaand: ${staticTop} objecten direct onder de scene met samen ${staticObjs} objecten`);
[...perFile.entries()].sort((a, b) => b[1] - a[1]).forEach(([f, n]) => console.log(`  ${String(n).padStart(5)} ${f}`));
