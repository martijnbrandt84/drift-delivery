// Samengevoegde stilstaande onderdelen (core/merge-static.js):
// - de code mag niets meer veranderen aan een origineel dat nog samengevoegd is (anders gaat dat stil verloren)
// - een geraakt object (boom, struik, hek, geparkeerde auto) komt als eigen mesh terug en zijn stuk in het
//   samengevoegde mesh wordt ingeklapt; na herstel wordt het weer samengevoegd
import { loadGame, step, mod, key, callSite, check, done } from '../headless.mjs';

const THREE = await import('three');
const orig = THREE.Mesh.prototype.updateMorphTargets;
THREE.Mesh.prototype.updateMorphTargets = function () { this.userData.site = callSite(true); return orig.apply(this, arguments); };
await loadGame();
const M = await mod('main');
const MS = await mod('merge-static');
const D = await mod('demolition');
const V = await mod('vehicles');
const W = await mod('water-lots');
const U = await mod('ui-controls');
const { game, carState } = await mod('state');
console.log(`samengevoegd: ${M.mergeStats.merged} onderdelen tot ${M.mergeStats.meshes} meshes`);
check(M.mergeStats.meshes > 0 && M.mergeStats.merged > M.mergeStats.meshes * 3, 'stilstaande onderdelen zijn samengevoegd');

const take = (o) => [o.visible ? 1 : 0, o.material ? o.material.id : -1, o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w, o.scale.x, o.scale.y, o.scale.z];
const snap = new Map(MS.mergedAway.map((o) => [o, take(o)]));
// gedeelde materialen (makeToonMat) mogen niet veranderen; alleen de seizoensmaterialen wisselen van kleur
const SS = await mod('scene-setup');
const seasonal = new Set(SS.seasonalSwaps.map((s) => s.mat));
const matState = (m) => [m.color ? m.color.getHex() : 0, m.side, m.opacity, m.transparent ? 1 : 0, m.map ? m.map.id : 0, m.vertexColors ? 1 : 0, m.visible ? 1 : 0].join(',');
const toonMats = new Map();
const collectMats = (o) => { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => { if (m && SS.isSharedToonMat(m) && !seasonal.has(m) && !toonMats.has(m)) toonMats.set(m, matState(m)); }); };
SS.scene.traverse(collectMats);
MS.mergedAway.forEach(collectMats);
V.vehicleMergedAway.forEach(collectMats);
const vsnap = new Map(V.vehicleMergedAway.map((o) => [o, take(o)]));
check(V.vehicleMergedAway.length > 1000, `carrosseriedelen per voertuig samengevoegd (${V.vehicleMergedAway.length})`);

// rondrit: langs alle percelen, met gas tegen alles aan wat in de weg staat; nacht, winter, regen
U.toggleWeather();
for (const l of W.ruralLots) {
  game.playerVeh.root.position.set(l.x - 12, game.playerVeh.root.position.y, l.z);
  carState.vx = 0; carState.vz = 0; carState.angle = Math.PI / 2;
  key('KeyW'); step(70); key('KeyD'); step(15); key('KeyD', false); key('KeyW', false); step(10);
}
// rechtstreeks tegen een paar omver te rijden objecten en geparkeerde auto's aan
const targets = [...D.destructibles.filter((d) => d.mesh.userData.mergedParts).slice(0, 12).map((d) => d.mesh.position), ...V.parkedCars.filter((p) => p.root.userData.mergedParts).slice(0, 4).map((p) => p.root.position)];
for (const t of targets) {
  game.playerVeh.root.position.set(t.x - 10, game.playerVeh.root.position.y, t.z);
  carState.vx = 14; carState.vz = 0; carState.angle = Math.PI / 2;
  key('KeyW'); step(60); key('KeyW', false); step(10);
}
U.toggleNightMode(); step(40); U.toggleChristmasLandscape(); step(60); U.toggleChristmasLandscape(); step(10); U.toggleNightMode(); step(10);
// politie en achtervolging, overstappen in een auto uit het verkeer
const Wanted = await mod('wanted');
if (!game.policeOn) { key('KeyP'); key('KeyP', false); }
Wanted.addCrimeHeat(300, 'test'); step(200); key('KeyO'); key('KeyO', false); step(10);
const tv = V.trafficVehicles[1];
game.playerVeh.root.position.copy(tv.veh.root.position).add({ x: 3, y: 0, z: 0 }); carState.vx = carState.vz = 0;
step(1); key('KeyF'); key('KeyF', false); key('KeyH'); key('KeyH', false); step(40);
const vchanged = [...vsnap].filter(([o, s]) => !o.parent && take(o).some((v, i) => Math.abs(v - s[i]) > 1e-5));
check(vchanged.length === 0, `niets veranderd aan samengevoegde carrosseriedelen (${vchanged.length} wel)`);
vchanged.slice(0, 10).forEach(([o]) => console.log('        ', o.userData.site || o.type));

const matsChanged = [...toonMats].filter(([m, s]) => matState(m) !== s);
check(matsChanged.length === 0, `geen gedeeld materiaal aangepast tijdens het spel (${matsChanged.length} wel)`);
matsChanged.slice(0, 8).forEach(([m, s]) => console.log('        ', m.uuid.slice(0, 8), s, '->', matState(m)));
// 1. originelen die nog samengevoegd zijn: onveranderd
const changed = new Map();
const splitRoots = new Set();
for (const [o, s] of snap) {
  if (o.parent) continue; // weer los (geraakt): mag veranderen
  const n = take(o);
  if (n.some((v, i) => Math.abs(v - s[i]) > 1e-5)) changed.set(o.userData.site || o.type, (changed.get(o.userData.site || o.type) || 0) + 1);
}
check(changed.size === 0, `niets veranderd aan samengevoegde originelen (${[...changed.values()].reduce((a, b) => a + b, 0)} wel)`);
[...changed.entries()].slice(0, 15).forEach(([k, n]) => console.log(`        ${String(n).padStart(4)}  ${k}`));

// 2. geraakte objecten: eigen meshes terug, stuk ingeklapt
let split = 0, badSplit = 0;
const roots = [...D.destructibles.map((d) => d.mesh), ...V.parkedCars.map((p) => p.root)].filter((r) => r.userData.mergedParts);
for (const r of roots) {
  if (!r.userData.mergedSplit) continue;
  split++;
  for (const p of r.userData.mergedParts) {
    const a = p.geo.attributes.position.array;
    let zero = true;
    for (let i = p.start * 3; i < (p.start + p.count) * 3; i++) if (a[i] !== 0) { zero = false; break; }
    if (!p.src.parent || !zero) { badSplit++; break; }
  }
  splitRoots.add(r);
}
console.log(`losgemaakt: ${split} objecten`);
check(split > 0, 'er zijn objecten geraakt en losgemaakt');
check(badSplit === 0, `losgemaakte objecten zijn weer eigen meshes en hun stuk is ingeklapt (${badSplit} niet)`);

// 3. herstel: na de hersteltijd ver weg staan alle omver gereden objecten weer, samengevoegd
game.playerVeh.root.position.set(0, game.playerVeh.root.position.y, 400);
carState.vx = carState.vz = 0;
step(60 * 40);
let notRejoined = 0;
for (const d of D.destructibles) {
  const r = d.mesh;
  if (!r.userData.mergedParts || !d.intact) continue;
  if (r.userData.mergedSplit) notRejoined++;
}
check(notRejoined === 0, `herstelde objecten zijn weer samengevoegd (${notRejoined} niet)`);
done();
