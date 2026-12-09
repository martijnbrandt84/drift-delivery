// Tekenopdrachten per beeld (benadering, zoals three.js ze bepaalt): elk zichtbaar mesh binnen het beeld van de
// camera is één tekenopdracht; voor de schaduw tekent de zon alle schaduwgevende meshes binnen haar schaduwbereik
// nog een keer. Gemeten vanaf een paar plekken op het eiland.
import { loadGame, step, mod, key } from '../headless.mjs';

const THREE = await import('three');
await loadGame();
const S = await mod('scene-setup');
const W = await mod('water-lots');
const { game, carState } = await mod('state');
const { scene, camera, sunLight } = S;
// --quality=N: meten bij een lagere beeldstap (core/quality.js: kortere kijkafstand, in stap 3 geen schaduw)
const qArg = process.argv.find((x) => x.startsWith('--quality='));
if (qArg) (await mod('quality')).applyQuality(Number(qArg.split('=')[1]));
const frustum = new THREE.Frustum();
const m = new THREE.Matrix4();
const sphere = new THREE.Sphere();

function count(cam, onlyShadow) {
  cam.updateMatrixWorld();
  m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  frustum.setFromProjectionMatrix(m);
  let calls = 0, tris = 0;
  const visit = (o) => {
    if (!o.visible) return;
    if (o.isMesh && o.layers.test(cam.layers) && (!onlyShadow || o.castShadow)) { // cameralaag: zie core/detail-lod.js
      const g = o.geometry;
      let inView = true;
      if (o.frustumCulled !== false) {
        if (o.isInstancedMesh) {
          if (!o.boundingSphere) o.computeBoundingSphere();
          sphere.copy(o.boundingSphere).applyMatrix4(o.matrixWorld);
        } else {
          if (!g.boundingSphere) g.computeBoundingSphere();
          sphere.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
        }
        inView = frustum.intersectsSphere(sphere);
      }
      if (inView) {
        calls++;
        tris += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
      }
    }
    for (const c of o.children) visit(c);
  };
  visit(scene);
  return { calls, tris };
}
const spots = [
  ['dorp (start)', null],
  ['rit door het centrum', () => { key('KeyW'); step(150); key('KeyW', false); }],
  ['boerderij', () => { const f = W.ruralLots.find((l) => l.type === 'farm'); game.playerVeh.root.position.set(f.x + 30, game.playerVeh.root.position.y, f.z); carState.vx = carState.vz = 0; }]
];
let sumMain = 0, sumShadow = 0;
for (const [name, go] of spots) {
  if (go) go();
  step(60);
  scene.updateMatrixWorld(true);
  const main = count(camera, false);
  const sh = sunLight.castShadow ? count(sunLight.shadow.camera, true) : { calls: 0 };
  sumMain += main.calls; sumShadow += sh.calls;
  console.log(`${name.padEnd(22)} camera: ${String(main.calls).padStart(6)} tekenopdrachten (${(main.tris / 1e6).toFixed(2)} M driehoeken)   schaduw: ${String(sh.calls).padStart(6)}`);
}
console.log(`gemiddeld: ${Math.round(sumMain / spots.length)} + ${Math.round(sumShadow / spots.length)} (schaduw) tekenopdrachten per beeld`);
