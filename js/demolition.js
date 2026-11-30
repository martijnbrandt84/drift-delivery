import * as THREE from 'three';

// =========================================================
// SLOOPFYSICA LIJSTEN
// =========================================================
export const hardColliders = [];
export const destructibles = [];

// Gewicht (kg) van losse objecten die je kunt omrijden: lichte dingen vliegen weg, zware schuiven en kantelen.
// Onbekende objecten krijgen een gewicht dat bij hun grootte past.
export const OBJECT_MASS = {
  Basketball: 1, Present: 3, Buoy: 4, 'Candy cane': 5, Pumpkin: 6, Parasol: 12, 'Garden lantern': 10,
  'Young tree': 12, Scarecrow: 15, Mailbox: 15, 'Roadside post': 15, 'Fish crate': 20, 'Trash can': 20,
  'Sun lounger': 20, Tent: 15, Firewood: 60, 'Menu board': 15, 'Lobster trap': 15, Barrel: 40, 'Patio table': 25, Fence: 25, 'Shopping cart': 25, 'Christmas tree': 25, 'Plant cart': 30,
  'Road sign': 30, 'Pasture fence': 35, 'Flower table': 40, Bench: 45, 'Farm gate': 45, 'Flower box': 45,
  'Nursery tree': 45, 'Potted tree': 50, 'Box planter': 60, Snowman: 60, 'Picnic table': 60, Log: 90,
  'Fire hydrant': 90, 'Potting soil': 120, 'Tree stump': 120, 'Street lamp': 140, 'Ice machine': 150,
  'Market display': 180, Wagon: 40, 'Hay bale': 220, 'Vending machine': 250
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
