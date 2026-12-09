// Waar komen de tekenopdrachten vandaan? Per vaste plek (Downtown, bos, mall, kustweg, boerderij): het aantal
// zichtbare meshes in het beeld van de camera, gesplitst in gewoon / lijnen / schaduw, en de grootste bronnen
// (bestand:regel waar het mesh gemaakt is; samengevoegde vakken heten core/merge-static.js).
// Gebruik: node audits/draw-sources.mjs [--top=12]
// Vast toeval: dieren, auto's en bomen staan elke run op dezelfde plek, zodat de meting elke keer hetzelfde zegt
// (de test tests/draw-calls.test.mjs leunt hierop). Moet vóór het laden van het spel.
let seed = 20261208;
Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
import { loadWorldWithSites, isOutline } from './common.mjs';
import { mod, step } from '../headless.mjs';

const TOP = Number((process.argv.find((a) => a.startsWith('--top=')) || '--top=12').split('=')[1]);
const { THREE, S, scene } = await loadWorldWithSites({ merge: true });
const W = await mod('water-lots');
const { game, carState } = await mod('state');
const { camera, sunLight } = S;
// Het verkeer staat stil op zijn beginplek: anders hangt het van het toeval af of er net een auto in beeld rijdt
// (en schuift dat bij elke wijziging die het toeval anders verdeelt). Zo telt het verkeer altijd op dezelfde plek mee.
const V = await mod('vehicles');
V.trafficVehicles.forEach((tv) => { tv.cruiseSpeed = 0; tv.currentSpeed = 0; });
const frustum = new THREE.Frustum();
const m4 = new THREE.Matrix4();
const sphere = new THREE.Sphere();

function visibleMeshes(cam, onlyShadow) {
  cam.updateMatrixWorld();
  m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  frustum.setFromProjectionMatrix(m4);
  const out = [];
  const visit = (o) => {
    if (!o.visible) return;
    if (o.isMesh && o.layers.test(cam.layers) && (!onlyShadow || o.castShadow)) { // cameralaag: zie core/detail-lod.js
      let inView = true;
      if (o.frustumCulled !== false) {
        if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); sphere.copy(o.boundingSphere).applyMatrix4(o.matrixWorld); }
        else { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); sphere.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld); }
        inView = frustum.intersectsSphere(sphere);
      }
      if (inView) out.push(o);
    }
    for (const c of o.children) visit(c);
  };
  visit(scene);
  return out;
}

const lot = (t) => W.ruralLots.find((l) => l.type === t);
const SPOTS = [
  ['Downtown', 0, 112, Math.PI],
  ['bos (berg)', -140, -150, 0],
  ['mall', lot('store').x, lot('store').z + 45, Math.PI],
  ['kustweg (motel)', lot('motel').x + 40, lot('motel').z + 30, 0],
  ['boerderij', lot('farm').x + 30, lot('farm').z, 0]
];
// dieren, voertuigen en deeltjes (stof, rook) staan op een toevallige plek of zijn er maar even
// dieren die elders gebouwd worden (de koeien in places/farm.js) herken je aan hun poten (userData.legs)
const isAnimal = (o) => { for (let p = o; p; p = p.parent) if (p.userData?.legs) return true; return false; };
const movable = (o) => /^(wildlife|vehicles)\//.test(fileOf(o)) || fileOf(o).startsWith('core/effects.js') || isAnimal(o);
const fileOf = (o) => {
  const ol = isOutline(THREE, S, o.material);
  const site = (ol && o.parent && o.parent.isMesh ? o.parent.userData.site : o.userData.site) || '?';
  return site;
};
for (const [name, x, z, yaw] of SPOTS) {
  const r = game.playerVeh.root;
  r.position.set(x, r.position.y, z);
  r.rotation.y = yaw;
  carState.vx = carState.vz = 0;
  step(90);
  scene.updateMatrixWorld(true);
  const all = visibleMeshes(camera, false);
  // dieren en voertuigen staan (deels) op een willekeurige plek: apart tellen, anders zegt de meting na elke wijziging
  // iets anders (een kudde die net wel of niet in beeld staat)
  const vis = all.filter((o) => !movable(o));
  const outl = vis.filter((o) => isOutline(THREE, S, o.material)).length;
  const shadow = sunLight.castShadow ? visibleMeshes(sunLight.shadow.camera, true).length : 0;
  console.log(`\n${name}: ${vis.length} tekenopdrachten (gewoon ${vis.length - outl}, lijnen ${outl}) + schaduw ${shadow} + dieren, voertuigen en deeltjes ${all.length - vis.length}`);
  const per = new Map();
  all.forEach((o) => {
    const k = fileOf(o) + (o.isInstancedMesh ? ' [instanced]' : '');
    const e = per.get(k) || { k, n: 0, ol: 0 };
    e.n++; if (isOutline(THREE, S, o.material)) e.ol++;
    per.set(k, e);
  });
  [...per.values()].sort((a, b) => b.n - a.n).slice(0, TOP).forEach((e) => console.log(`  ${String(e.n).padStart(5)} (${String(e.ol).padStart(4)} lijnen)  ${e.k}`));
}
