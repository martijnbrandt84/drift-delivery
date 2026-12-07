import * as THREE from 'three';

// =========================================================
// SLOOPFYSICA LIJSTEN
// =========================================================
export const hardColliders = [];
export const destructibles = [];

// Raster voor snel zoeken: welke omver te rijden objecten liggen in de buurt? (vakken van 8 m, op de
// beginpositie; een object dat niet omver ligt staat altijd daar). Wordt opnieuw opgebouwd als de lijst verandert.
const GRID_CELL = 8;
let grid = null;
let gridCount = -1;
const cellKey = (cx, cz) => (cx + 4096) * 8192 + (cz + 4096);
function buildGrid() {
  grid = new Map();
  for (const d of destructibles) {
    const k = cellKey(Math.floor(d.origX / GRID_CELL), Math.floor(d.origZ / GRID_CELL));
    let list = grid.get(k);
    if (!list) grid.set(k, (list = []));
    list.push(d);
  }
  gridCount = destructibles.length;
}
const nearBuf = [];
// alle objecten waarvan de beginpositie binnen r van (x, z) kan liggen (de lijst wordt hergebruikt)
export function destructiblesNear(x, z, r) {
  if (!grid || gridCount !== destructibles.length) buildGrid();
  nearBuf.length = 0;
  const c0x = Math.floor((x - r) / GRID_CELL);
  const c1x = Math.floor((x + r) / GRID_CELL);
  const c0z = Math.floor((z - r) / GRID_CELL);
  const c1z = Math.floor((z + r) / GRID_CELL);
  for (let cx = c0x; cx <= c1x; cx++) {
    for (let cz = c0z; cz <= c1z; cz++) {
      const list = grid.get(cellKey(cx, cz));
      if (list) for (let i = 0; i < list.length; i++) nearBuf.push(list[i]);
    }
  }
  return nearBuf;
}

// Hoe diep zit iets met straal r in een gebouw, muur of paal (hardColliders)? y (optioneel) is de hoogte, zodat
// bijv. een brugleuning alleen op zijn eigen hoogte telt. Geeft { depth, x, z } (richting naar buiten).
function penetration(px, pz, r, y) {
  let best = { depth: 0, x: 0, z: 0 };
  for (let i = 0; i < hardColliders.length; i++) {
    const c = hardColliders[i];
    if (y !== null && ((c.yMin !== undefined && y < c.yMin - 0.5) || (c.yMax !== undefined && y > c.yMax))) continue;
    const dx = px - c.x;
    const dz = pz - c.z;
    const rr = c.r + r;
    const d2 = dx * dx + dz * dz;
    if (d2 >= rr * rr) continue;
    const d = Math.sqrt(d2) || 0.001;
    if (rr - d > best.depth) best = { depth: rr - d, x: dx / d, z: dz / d };
  }
  return best;
}
// Iets dat wordt weggeduwd of wegglijdt (van prevX/prevZ naar pos) mag niet een gebouw in: gaat de beweging dieper
// een gebouw in, dan wordt hij teruggedraaid. Iets dat al tegen een gebouw stond springt dus nooit weg.
// Geeft de richting van de muur naar buiten terug ({x, z}) als de beweging is tegengehouden, anders null.
export function blockByColliders(pos, prevX, prevZ, r, y = null) {
  const now = penetration(pos.x, pos.z, r, y);
  if (now.depth <= 0) return null;
  const before = penetration(prevX, prevZ, r, y);
  if (now.depth <= before.depth + 1e-4) return null;
  pos.x = prevX;
  pos.z = prevZ;
  return { x: now.x, z: now.z };
}

// Gewicht (kg) van losse objecten die je kunt omrijden: lichte dingen vliegen weg, zware schuiven en kantelen.
// Onbekende objecten krijgen een gewicht dat bij hun grootte past.
export const OBJECT_MASS = {
  Basketball: 1, Present: 3, Buoy: 4, 'Candy cane': 5, Pumpkin: 6, Parasol: 12, 'Garden lantern': 10,
  'Young tree': 12, Scarecrow: 15, Mailbox: 15, 'Roadside post': 15, 'Fish crate': 20, 'Trash can': 20,
  'Sun lounger': 20, 'Motel chair': 8, Grill: 25, Tent: 15, Firewood: 60, 'Menu board': 15, 'Lobster trap': 15, Barrel: 40, 'Patio table': 25, Fence: 25, 'Shopping cart': 25, 'Christmas tree': 25, 'Plant cart': 30,
  'Road sign': 30, 'Pasture fence': 35, 'Flower table': 40, Bench: 45, 'Farm gate': 45, 'Flower box': 45,
  'Nursery tree': 45, 'Potted tree': 50, 'Box planter': 60, Snowman: 60, 'Picnic table': 60, Log: 90,
  'Fire hydrant': 90, 'Potting soil': 120, 'Tree stump': 120, 'Street lamp': 140, 'Ice machine': 150,
  'Market display': 180, 'News box': 35, 'Bike rack': 35, Bicycle: 15, 'Collection box': 70, 'Flower pot': 40, Wagon: 40, Canoe: 30, 'Milk can': 20, 'Apple tree': 45, 'Apple crate': 20, Ladder: 15, Telescope: 40, 'Dinner bell': 25, 'Hay bale': 220, 'Vending machine': 250, Dumpster: 300
};
function massFor(label, r) {
  const m = OBJECT_MASS[label];
  if (m !== undefined) return r > 1.1 ? m * 5 : m; // een veel groter exemplaar (de grote kerstboom) is zwaarder
  return Math.round(20 + 140 * r * r);
}

export function registerDestructible(mesh, x, y, z, r, kind, crimePts = 15, label = 'Object') {
  destructibles.push({
    mass: massFor(label, r),
    mesh,
    kind,
    origX: x,
    origY: y,
    origZ: z,
    origPos: mesh.position.clone(), // de echte beginpositie (origX/Y/Z is het botspunt, soms wat hoger)
    origQuat: mesh.quaternion.clone(),
    origScale: mesh.scale.clone(),
    x,
    y,
    z,
    r,
    intact: true,
    activeAnim: false,
    vx: 0,
    vy: 0,
    vz: 0,
    spinX: 0,
    spinZ: 0,
    fallAxis: new THREE.Vector3(1, 0, 0),
    fallAngle: 0,
    fallVel: 0,
    respawnTimer: 0,
    crimePts,
    label
  });
}

// =========================================================
// INSTANCED SLOOPBARE OBJECTEN (bossen buiten de kern):
// een onzichtbare proxy wordt geanimeerd, de instance-matrices volgen hem.
// =========================================================
// Bewust geplaatst groen (camping, parkeerplaats, vliegveld) wordt niet als 'wilde' begroeiing opgeruimd
export function markLastPlanted() {
  destructibles[destructibles.length - 1].planted = true;
}

export function registerInstancedDestructible(instRefs, x, y, z, rotY, scale, r, kind, crimePts, label, shape = null) {
  const proxy = new THREE.Object3D();
  proxy.position.set(x, y, z);
  // Optionele vorm: breedte/hoogte-factor en een lichte helling (moet gelijk zijn aan de instance-matrix)
  proxy.rotation.set(shape?.leanX ?? 0, rotY, shape?.leanZ ?? 0);
  proxy.scale.set(scale * (shape?.w ?? 1), scale * (shape?.h ?? 1), scale * (shape?.w ?? 1));
  proxy.updateMatrix();
  registerDestructible(proxy, x, y, z, r, kind, crimePts, label);
  destructibles[destructibles.length - 1].instRefs = instRefs;
}

export function syncInstancedDestructible(d) {
  d.mesh.updateMatrix();
  for (let i = 0; i < d.instRefs.length; i++) {
    const ref = d.instRefs[i];
    ref.mesh.setMatrixAt(ref.index, d.mesh.matrix);
    ref.mesh.instanceMatrix.needsUpdate = true;
  }
}
