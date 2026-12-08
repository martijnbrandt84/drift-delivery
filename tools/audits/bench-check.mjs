// Gedeelde meting voor de bankjes (audits/benches.mjs en tests/benches.test.mjs): per bankje de problemen.
// Verwacht een geladen spel (loadGame).
import { mod } from '../headless.mjs';
import * as THREE from 'three';

export async function benchFlags() {
  const T = await mod('terrain');
  const R = await mod('roads');
  const D = await mod('demolition');
  const { scene } = await mod('scene-setup');
  scene.updateMatrixWorld(true);

  const benches = D.destructibles.filter((d) => d.label === 'Bench' && d.mesh);
  const loose = new Set();
  D.destructibles.forEach((d) => d.mesh && d.mesh.traverse && d.mesh.traverse((c) => loose.add(c)));
  // geparkeerde auto's staan willekeurig: tellen niet mee (de meting moet elke keer hetzelfde zeggen)
  const V = await mod('vehicles');
  V.parkedCars.forEach((c) => { const m = c.root || c.mesh || c; if (m && m.traverse) m.traverse((o) => loose.add(o)); });

  // vaste meshes: alles behalve omlijning en losse voorwerpen (ook het terrein en de bestrating)
  const solid = (h) => {
    const o = h.object;
    if (loose.has(o) || o.isInstancedMesh || !o.visible) return false;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    return !(m && m.side === THREE.BackSide);
  };
  const ray = new THREE.Raycaster();
  const v = new THREE.Vector3();
  function floorAt(x, z, below) {
    // hoogste vloer onder het punt die niet hoger ligt dan de zitting (bestrating, plankier), anders het terrein
    ray.set(v.set(x, below + 0.45, z), new THREE.Vector3(0, -1, 0));
    ray.far = 3;
    const hit = ray.intersectObjects(scene.children, true).find(solid);
    return hit ? hit.point.y : T.getTerrainHeight(x, z);
  }
  function blockedAhead(x, y, z, fx, fz, dist) {
    // iets vast vóór de zitting, op kniehoogte en op zithoogte
    for (const h of [0.3, 0.6]) {
      ray.set(v.set(x, y + h, z), new THREE.Vector3(fx, 0, fz));
      ray.far = dist;
      const hit = ray.intersectObjects(scene.children, true).find(solid);
      if (hit) return '#' + (hit.object.material?.color?.getHexString?.() ?? '?');
    }
    return null;
  }

  const counts = {};
  const flag = (b, what) => {
    counts[what] = (counts[what] || 0) + 1;
    b.flags.push(what);
  };
  const list = benches.map((d) => {
    const g = d.mesh;
    const p = new THREE.Vector3();
    g.getWorldPosition(p);
    const q = new THREE.Quaternion();
    g.getWorldQuaternion(q);
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const side = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    return { d, p, fwd, side, flags: [] };
  });
  for (const b of list) {
    const { p, fwd, side } = b;
    // langere poten op een helling (createBenchAt zonder hoogte) tellen mee
    const drop = b.d.mesh.userData.legDrop || [0, 0];
    // per poot de laagste vloer onder de voor- en achterkant: daar moet de poot op staan
    const gap = [0.7, -0.7].map((s, i) => p.y - drop[i] - Math.min(...[-0.23, 0.23].map((f) => floorAt(p.x + side.x * s + fwd.x * f, p.z + side.z * s + fwd.z * f, p.y - drop[i]))));
    if (Math.max(...gap) > 0.06) flag(b, 'zweeft');
    if (Math.min(...gap) < -0.06) flag(b, 'zakt');
    if (Math.max(...drop) > 0.3) flag(b, 'scheef ' + Math.max(...drop).toFixed(2));
    const road = R.getClosestNetworkRoad(p.x, p.z);
    if (road && road.marginDist !== undefined && road.marginDist < 0.3 && (!road.sample || Math.abs(road.sample.y - p.y) < 1.0)) flag(b, 'weg');
    if (T.getTerrainHeight(p.x, p.z) < R.WATER_LEVEL - 0.1 && p.y < R.WATER_LEVEL + 0.3) flag(b, 'water');
    const hc = D.hardColliders.find((c) => Math.hypot(c.x - p.x, c.z - p.z) < c.r - 0.1);
    if (hc) flag(b, 'in iets');
    const other = D.destructibles.find((o) => o !== b.d && o.label !== 'Bench' && o.mesh && Math.hypot(o.x - p.x, o.z - p.z) < Math.min(1.1, (o.r || 0.5) + 0.45) && ['tree', 'Street lamp', 'Town tree', 'Park tree'].some((k) => o.kind === k || o.label === k));
    if (other) flag(b, 'in iets');
    const touching = D.destructibles.find((o) => o !== b.d && o.label !== 'Bench' && Math.hypot(o.x - p.x, o.z - p.z) < 1.0);
    if (touching && !other) flag(b, 'tegen ' + (touching.label || 'iets'));
    const ahead = blockedAhead(p.x, p.y, p.z, fwd.x, fwd.z, 1.2);
    // uitzicht: op ooghoogte (1,2 m) binnen 5 m een muur of gevel recht voor je (drie stralen over de breedte)
    let wall = 0;
    for (const s of [-0.6, 0, 0.6]) {
      ray.set(v.set(p.x + side.x * s, p.y + 1.2, p.z + side.z * s), new THREE.Vector3(fwd.x, 0, fwd.z));
      ray.far = 5;
      const hit = ray.intersectObjects(scene.children, true).find(solid);
      if (hit) { wall++; b.wallHit = '#' + (hit.object.material?.color?.getHexString?.() ?? '?') + ' ' + hit.distance.toFixed(1) + 'm'; }
    }
    if (wall >= 2) flag(b, 'kijkt naar muur ' + b.wallHit);
    if (ahead) { flag(b, 'muur ervoor'); b.flags.push(ahead); }
    if (list.some((o) => o !== b && o.p.distanceTo(p) < 1.2)) flag(b, 'dubbel');
  }
  return list;
}

// Terrasmeubels (alles met 'table' in het label: cafétafeltjes met stoelen, picknicktafels): staat de onderkant op
// de vloer? Gemeten onder het midden en op 0,5 m rondom (de laagste vloer daar); zweeft = > 6 cm erboven.
export async function tableFlags() {
  const T = await mod('terrain');
  const D = await mod('demolition');
  const { scene } = await mod('scene-setup');
  scene.updateMatrixWorld(true);
  const loose = new Set();
  D.destructibles.forEach((d) => d.mesh && d.mesh.traverse && d.mesh.traverse((c) => loose.add(c)));
  const V = await mod('vehicles');
  V.parkedCars.forEach((c) => { const m = c.root || c.mesh || c; if (m && m.traverse) m.traverse((o) => loose.add(o)); });
  const solid = (h) => {
    const o = h.object;
    if (loose.has(o) || o.isInstancedMesh || !o.visible) return false;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    return !(m && m.side === THREE.BackSide);
  };
  const ray = new THREE.Raycaster();
  const v = new THREE.Vector3();
  const floorAt = (x, z, y) => {
    ray.set(v.set(x, y + 0.5, z), new THREE.Vector3(0, -1, 0));
    ray.far = 3;
    const hit = ray.intersectObjects(scene.children, true).find(solid);
    return hit ? hit.point.y : T.getTerrainHeight(x, z);
  };
  const out = [];
  for (const d of D.destructibles) {
    if (!d.mesh || !/table/i.test(d.label || '')) continue;
    const p = new THREE.Vector3();
    d.mesh.getWorldPosition(p);
    const fl = [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].map(([dx, dz]) => floorAt(p.x + dx, p.z + dz, p.y));
    const gap = p.y - Math.max(...fl);
    const flags = [];
    if (gap > 0.06) flags.push('zweeft ' + gap.toFixed(2));
    if (p.y - Math.min(...fl) < -0.06) flags.push('zakt ' + (p.y - Math.min(...fl)).toFixed(2));
    out.push({ d, p, label: d.label, flags });
  }
  return out;
}
