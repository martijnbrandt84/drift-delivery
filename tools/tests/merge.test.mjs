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
// kronen van loofbomen: per vak samengevoegd (laag), gaan in de winter nog steeds uit, en komen mee als je een boom
// losmaakt (omrijden)
{
  const SS = await mod('scene-setup');
  const UC = await mod('ui-controls');
  const ST = await mod('static');
  const mergedFol = SS.deciduousFoliageObjects.filter((o) => o.isMesh && o.parent && o.parent.name === 'merged-static');
  check(mergedFol.length > 0, `kronen per vak samengevoegd (${mergedFol.length} samengevoegde meshes in de lijst)`);
  // een boom met een samengevoegde kroon losmaken: de kroon komt terug onder de boom en staat in de lijst
  const DM = await mod('demolition');
  const tree = DM.destructibles.find((d) => d.mesh && d.mesh.userData.mergedParts && d.mesh.userData.mergedParts.some((p) => SS.deciduousFoliageObjects.includes(p.parent)));
  check(!!tree, 'er is een boom waarvan de kroon is samengevoegd');
  if (tree) {
    ST.thaw(tree.mesh);
    const fol = tree.mesh.children.find((c) => SS.deciduousFoliageObjects.includes(c));
    check(!!fol && fol.children.some((c) => c.isMesh), 'na losmaken hangt de kroon weer aan de boom (en zit in de winterlijst)');
  }
  UC.toggleChristmasLandscape();
  check(SS.deciduousFoliageObjects.every((o) => !o.visible), 'winter: alle kronen weg, ook de samengevoegde');
  UC.toggleChristmasLandscape();
  check(SS.deciduousFoliageObjects.every((o) => o.visible), 'weer herfst: alle kronen terug');
}
// avondramen gaan in de shader aan/uit (core/window-lights.js) en worden dus samengevoegd; hun nummer blijft bewaard
{
  const T = await mod('town-kit');
  const sh = T.houseWindows.filter((w) => w.shader);
  const away = sh.filter((w) => MS.mergedAway.includes(w.mesh)).length;
  check(sh.length > 600 && away > sh.length * 0.9, `avondramen samengevoegd: ${away} van ${sh.length}`);
  const merged = SS.scene.getObjectByName('merged-static').children.filter((m) => m.material === T.warmWindowMat);
  const withId = merged.filter((m) => m.geometry.attributes.winId).length; // glas dat geen avondraam is heeft terecht geen nummer
  check(withId > 0, `samengevoegde ramen houden hun raamnummer (${withId} van ${merged.length} meshes)`);
}
// kleur per hoekpunt: een ingebakken materiaal mag tijdens het spel nooit van kleur wisselen (anders hoort het in
// mutableMats, scene-setup.js). Nacht, winter en een tijdje spelen (knipperlampjes, bioscoop) mogen niets veranderen.
{
  const UC2 = await mod('ui-controls');
  check(MS.bakedColors.size > 200, `kleuren ingebakken voor ${MS.bakedColors.size} materialen`);
  UC2.toggleNightMode(); step(120); UC2.toggleChristmasLandscape(); step(60);
  UC2.toggleChristmasLandscape(); UC2.toggleNightMode(); step(60);
  const changed = [...MS.bakedColors].filter(([m, hex]) => m.color.getHex() !== hex);
  check(changed.length === 0, `geen ingebakken kleur veranderd (${changed.length}${changed.length ? ': ' + changed.slice(0, 3).map(([m, h]) => h.toString(16) + '->' + m.color.getHexString()).join(', ') : ''})`);
}
// vervangvorm voor verkeer in de verte (core/detail-lod.js): even groot als de auto, met de kleuren van de auto, en
// dichtbij weer de echte auto
{
  const DL = await mod('detail-lod');
  const tv = V.trafficVehicles.find((t) => t.veh.root.visible) || V.trafficVehicles[0];
  const root = tv.veh.root;
  const realBox = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverse((o) => { if (o.isMesh && o.visible && !o.userData.olT && !(o.material.side === THREE.BackSide) && !o.material.transparent) realBox.expandByObject(o); });
  DL.updateVehicleLod(root, 400);
  const P = root.userData.farProxy;
  check(!!P && P.on && P.mesh.layers.test(SS.camera.layers), 'ver weg: de vervangvorm staat aan');
  const pBox = new THREE.Box3().setFromObject(P.mesh);
  const rs = realBox.getSize(new THREE.Vector3()), ps = pBox.getSize(new THREE.Vector3());
  check(Math.abs(ps.x - rs.x) < 0.15 * rs.x && Math.abs(ps.y - rs.y) < 0.15 * rs.y && Math.abs(ps.z - rs.z) < 0.15 * rs.z,
    `vervangvorm even groot als de auto (${ps.toArray().map((v) => v.toFixed(2))} tegen ${rs.toArray().map((v) => v.toFixed(2))})`);
  const c = P.mesh.geometry.attributes.color;
  let dark = 0; for (let i = 0; i < c.count; i++) if (c.getX(i) + c.getY(i) + c.getZ(i) < 0.001) dark++;
  check(dark < c.count * 0.5, `vervangvorm heeft de kleuren van de auto (${dark} van ${c.count} hoekpunten zwart)`);
  let shown = 0; root.traverseVisible((o) => { if (o.isMesh && o !== P.mesh && !o.userData.lodKeep && o.layers.test(SS.camera.layers)) shown++; });
  check(shown === 0, `ver weg tekent de auto geen losse delen (${shown})`);
  DL.updateVehicleLod(root, 2000); // zo ver dat elk lampje onder een pixel is
  const lamps = []; root.traverse((o) => { if (o.userData.lodKeep && o.isMesh) lamps.push(o); });
  check(lamps.length >= 4 && lamps.filter((o) => o.visible).every((o) => !o.layers.test(SS.camera.layers)), `overdag ver weg: lampen uit (${lamps.length} lampen)`);
  DL.lodState.night = true; DL.updateVehicleLod(root, 401);
  check(lamps.every((o) => o.layers.test(SS.camera.layers)), "'s nachts ver weg: lampen blijven aan (lichtpuntjes)");
  DL.lodState.night = false; DL.updateVehicleLod(root, 402);
  DL.updateVehicleLod(root, 20);
  shown = 0; root.traverseVisible((o) => { if (o.isMesh && o !== P.mesh && !o.userData.lodKeep && o.layers.test(SS.camera.layers)) shown++; });
  check(!P.mesh.layers.test(SS.camera.layers) && shown > 10, `dichtbij weer de echte auto (${shown} delen)`);
}
done();
