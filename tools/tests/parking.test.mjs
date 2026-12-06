// Parkeerterreinen: de rijbaan achter elk parkeervak is één rijstrook (PARK_AISLE_ONE, 4,8 m) of, waar in twee
// richtingen gereden wordt, 7,3 m (PARK_AISLE); niets ertussenin, zodat alles eenheid heeft. Gemeten vanaf de
// achterkant van het vak, recht naar achteren (zo rijd je eruit), over drie lijnen over de breedte van het vak, tot
// het eerste dat in de weg zit: een ander vak, een gebouw of paal (hardColliders), een haag, of het eind van de
// verharding (een plat blok onder het vak: plein, asfalt, grind). Rijbanen mogen niet smaller zijn, en ook niet
// breder (dan is het geen rijbaan maar een plein).
import { loadGame, mod, check, done } from '../headless.mjs';

globalThis.__PINEWOOD_NO_MERGE__ = true;
await loadGame();
const THREE = await import('three');
const S = await mod('scene-setup');
const TK = await mod('town-kit');
const D = await mod('demolition');
const WL = await mod('water-lots');
const { bayMarkers, PARK_BAY_W, PARK_BAY_D, PARK_AISLE, PARK_AISLE_ONE } = TK;
const TOL = 0.35;
const CAP = PARK_AISLE + 3;

S.scene.updateMatrixWorld(true);
const pos = new THREE.Vector3();
const quat = new THREE.Quaternion();
const bays = bayMarkers.map((m) => {
  m.getWorldPosition(pos);
  m.getWorldQuaternion(quat);
  const f = new THREE.Vector3(0, 0, 1).applyQuaternion(quat);
  f.y = 0;
  f.normalize();
  return { x: pos.x, y: pos.y, z: pos.z, fx: f.x, fz: f.z };
});

// verharding: platte blokken (BoxGeometry, minstens 4 x 4 m) met de bovenkant op de hoogte van het vak.
// Een blok waarvan de bovenkant duidelijk hoger ligt dan het vak (meer dan RAISED, tot 0,45 m: een terras, een
// stoep, een sokkel) is geen rijbaan maar een opstaande rand: daar houdt de rijbaan op.
const RAISED = 0.08;
const surfaces = [];
S.scene.traverse((o) => {
  if (!o.isMesh || !o.geometry || o.geometry.type !== 'BoxGeometry') return;
  const { width, height, depth } = o.geometry.parameters;
  if (width < 4 || depth < 4) return;
  const inv = new THREE.Matrix4().copy(o.matrixWorld).invert();
  const top = new THREE.Vector3(0, height / 2, 0).applyMatrix4(o.matrixWorld).y;
  surfaces.push({ inv, top, hw: width / 2, hd: depth / 2 });
});
// verharding met een andere vorm (een rond plein, een plein met een bocht): ExtrudeGeometry, ShapeGeometry,
// CircleGeometry of CylinderGeometry van minstens 4 x 4 m. Daar meten we met een straal recht naar beneden: het
// punt ligt op de verharding als de straal een naar boven gericht vlak raakt op de hoogte van het vak (zelfde
// marge als bij de blokken). Vlakken (PlaneGeometry) tellen niet mee: daar is ook het gras van gemaakt.
const SHAPED = new Set(['ExtrudeGeometry', 'ShapeGeometry', 'CircleGeometry', 'CylinderGeometry']);
const shaped = [];
S.scene.traverse((o) => {
  if (!o.isMesh || !o.geometry || !SHAPED.has(o.geometry.type)) return;
  const bb = new THREE.Box3().setFromObject(o);
  if (bb.max.x - bb.min.x < 4 || bb.max.z - bb.min.z < 4) return;
  shaped.push({ o, bb });
});
const ray = new THREE.Raycaster();
const down = new THREE.Vector3(0, -1, 0);
const nrm = new THREE.Vector3();
const tmp = new THREE.Vector3();
// 'paved' (rijbaan), 'raised' (opstaande rand: terras, stoep) of null (geen verharding)
function surfaceAt(x, y, z) {
  let paved = false;
  for (const s of surfaces) {
    if (Math.abs(s.top - y) > 0.45) continue;
    tmp.set(x, s.top, z).applyMatrix4(s.inv);
    if (Math.abs(tmp.x) <= s.hw + 0.05 && Math.abs(tmp.z) <= s.hd + 0.05) {
      if (s.top - y > RAISED) return 'raised';
      paved = true;
    }
  }
  for (const { o, bb } of shaped) {
    if (x < bb.min.x || x > bb.max.x || z < bb.min.z || z > bb.max.z || bb.max.y < y - 0.45 || bb.min.y > y + 0.45) continue;
    ray.set(tmp.set(x, y + 0.5, z), down);
    ray.far = 1.0;
    for (const hit of ray.intersectObject(o, false)) {
      if (!hit.face || Math.abs(hit.point.y - y) > 0.45) continue;
      if (nrm.copy(hit.face.normal).transformDirection(o.matrixWorld).y > 0.9) {
        if (hit.point.y - y > RAISED) return 'raised';
        paved = true;
      }
    }
  }
  return paved ? 'paved' : null;
}
const hedges = D.destructibles.filter((d) => d.label === 'Hedge' || (d.mesh && d.mesh.userData && d.mesh.userData.label === 'Hedge'));
function blocked(b, x, z) {
  for (const c of D.hardColliders) if (c.x < 1e5 && Math.hypot(x - c.x, z - c.z) < c.r) return true;
  for (const h of hedges) if (Math.hypot(x - h.origX, z - h.origZ) < h.r * 0.8) return true;
  for (const o of bays) {
    if (o === b) continue;
    const dx = x - o.x, dz = z - o.z;
    const along = dx * o.fx + dz * o.fz, side = dx * o.fz - dz * o.fx;
    if (Math.abs(along) < PARK_BAY_D / 2 && Math.abs(side) < PARK_BAY_W / 2) return true;
  }
  return surfaceAt(x, b.y, z) !== 'paved';
}
function aisleBehind(b) {
  const rx = b.fz, rz = -b.fx;
  let best = CAP;
  for (const off of [-PARK_BAY_W / 2 + 0.35, 0, PARK_BAY_W / 2 - 0.35]) {
    const x0 = b.x - b.fx * PARK_BAY_D / 2 + rx * off;
    const z0 = b.z - b.fz * PARK_BAY_D / 2 + rz * off;
    for (let s = 0.15; s < best; s += 0.1) {
      if (blocked(b, x0 - b.fx * s, z0 - b.fz * s)) { best = s; break; }
    }
  }
  return best;
}

// per terrein (dichtstbijzijnde kavel) de smalste en breedste rijbaan
const lotName = (b) => {
  let best = null, bd = Infinity;
  for (const l of WL.ruralLots) {
    const d = Math.hypot(b.x - l.x, b.z - l.z);
    if (d < bd) { bd = d; best = l; }
  }
  return bd < 70 ? `${best.type}${best.variant ? '/' + best.variant : ''}` : `downtown @${Math.round(b.x)},${Math.round(b.z)}`;
};
const groups = new Map();
for (const b of bays) {
  const w = aisleBehind(b);
  const k = lotName(b);
  if (!groups.has(k)) groups.set(k, []);
  groups.get(k).push({ b, w });
}
for (const [k, list] of groups) {
  const ws = list.map((e) => e.w);
  const lo = Math.min(...ws), hi = Math.max(...ws);
  const fits = (w) => Math.abs(w - PARK_AISLE) <= TOL || Math.abs(w - PARK_AISLE_ONE) <= TOL;
  const bad = list.filter((e) => !fits(e.w));
  check(bad.length === 0,
    `${k}: ${list.length} vakken, rijbaan ${lo.toFixed(1)}..${hi >= CAP ? '>' + CAP.toFixed(1) : hi.toFixed(1)} m (moet ${PARK_AISLE_ONE} of ${PARK_AISLE} m)`
    + (bad.length ? ` — afwijkend bij ${bad.slice(0, 4).map((e) => `${e.b.x.toFixed(0)},${e.b.z.toFixed(0)}=${e.w >= CAP ? 'open' : e.w.toFixed(1)}`).join(' ')}` : ''));
}
done();
