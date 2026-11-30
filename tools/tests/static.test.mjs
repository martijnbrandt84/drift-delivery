// Vastgezette objecten mogen niet bewegen zolang ze vaststaan: anders blijven ze in beeld hangen.
// (Iets mag wel losgemaakt worden, bijv. een geraakte boom, of een dier dat wakker wordt als de speler dichtbij komt.)
// Rondrit langs alle percelen en dieren, met regen, winter, nacht en een achtervolging. Elke 10 beelden wordt
// gekeken of een object dat de hele tussentijd vaststond toch van positie, draaiing of schaal veranderd is.
import { loadGame, step, mod, key, callSite, check, done } from '../headless.mjs';

const THREE = await import('three');
const orig = THREE.Mesh.prototype.updateMorphTargets;
THREE.Mesh.prototype.updateMorphTargets = function () { this.userData.site = callSite(true); return orig.apply(this, arguments); };
await loadGame();
const S = await mod('scene-setup');
const Static = await mod('static');
const M = await mod('main');
const W = await mod('water-lots');
const WL = await mod('wildlife');
const U = await mod('ui-controls');
const Wanted = await mod('wanted');
const { game, carState } = await mod('state');
const scene = S.scene;
console.log(`vastgezet: ${M.freezeStats.frozen} objecten; ${M.freezeStats.skippedSubtrees} takken (${M.freezeStats.skippedObjects} objecten) worden elk beeld overgeslagen`);
check(M.freezeStats.skippedObjects > 15000, 'een groot deel van de wereld wordt elk beeld overgeslagen');

const take = (o) => [o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w, o.scale.x, o.scale.y, o.scale.z];
// alles wat nu vaststaat (zelf vast, of in een tak die three.js overslaat), met zijn huidige stand
function frozenNow() {
  const m = new Map();
  const walk = (o, skipped) => {
    // bewegende objecten (markDynamic, voertuigen) regelen hun eigen bijwerken: een dier ver weg slaapt alleen
    // in de beelden waarin zijn eigen lus het niet beweegt
    if (Static.isDynamic(o)) return;
    const sk = skipped || o.matrixWorldAutoUpdate === false;
    if (sk || o.matrixAutoUpdate === false) m.set(o, take(o));
    o.children.forEach((c) => walk(c, sk));
  };
  scene.children.forEach((c) => walk(c, false));
  return m;
}
const violations = new Set();
let prev = frozenNow();
function run(n) {
  for (let i = 0; i < n; i += 10) {
    step(Math.min(10, n - i));
    const now = frozenNow();
    for (const [o, s] of prev) {
      const t = now.get(o);
      if (t && t.some((v, k) => Math.abs(v - s[k]) > 1e-5)) violations.add(o);
    }
    prev = now;
  }
}

// rondrit
U.toggleWeather();
const stops = W.ruralLots.map((l) => [l.x, l.z]);
[...WL.deerList, ...WL.foxes, ...WL.ducks].slice(0, 25).forEach((a) => stops.push([a.root.position.x + 12, a.root.position.z]));
for (const [x, z] of stops) {
  game.playerVeh.root.position.set(x, game.playerVeh.root.position.y, z);
  carState.vx = 0; carState.vz = 0;
  key('KeyW'); run(40); key('KeyA'); run(20); key('KeyA', false); key('KeyW', false); run(20);
}
U.toggleChristmasLandscape(); run(90); U.toggleChristmasLandscape(); run(20);
U.toggleNightMode(); run(40); U.toggleNightMode(); run(10);
if (!game.policeOn) { key('KeyP'); key('KeyP', false); }
Wanted.addCrimeHeat(300, 'test'); run(200); key('KeyO'); key('KeyO', false); run(10);

const where = new Map();
for (const o of violations) {
  let site = o.userData.site;
  if (!site) o.traverse((c) => { if (!site && c.userData.site) site = c.userData.site; });
  where.set(site || o.type, (where.get(site || o.type) || 0) + 1);
}
check(violations.size === 0, `geen object bewogen terwijl het vaststond (${violations.size} wel)`);
[...where.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).forEach(([k, n]) => console.log(`        ${String(n).padStart(4)}  ${k}`));
done();
