import * as THREE from 'three';
import { scene, makeToonMat, registerSeasonalMat, createOutlinedMesh, addOutline } from '../core/scene-setup.js';
import { WATER_LEVEL, getClosestNetworkRoad } from '../world/roads.js';
import { ruralLots } from '../world/water-lots.js';
import { hardColliders, destructibles, registerDestructible } from '../physics/demolition.js';
import { getTerrainHeight } from '../world/terrain.js';
import { walkways } from '../world/drive-surface.js';
import { XMAS_TREE_POS } from './town.js';
import { OCEAN_FLOOR } from '../world/landscape.js';
import { tagMap } from '../core/map-tags.js';

// =========================================================
// DORPSDETAILS: rode Amerikaanse brievenbussen, een muziekkapel aan de oever
// en een lange pier bij de strandcamping (waar je op kunt rijden).
// =========================================================

// ---------- Brievenbussen bij vrijstaande huizen (omver te rijden) ----------
// Zoals de Amerikaanse brievenbus aan de weg: een metalen bus uit een stuk met een platte bodem en een ronde
// boog erop, een deurtje voorop met een lipje, een rode vlag op een scharnier aan de zijkant, op een houten
// paal met een plankje. Meestal zwart of zilvergrijs, soms rood of groen geschilderd.
const mailBodyMats = [makeToonMat(0x2b2d31), makeToonMat(0xa9b0b6), makeToonMat(0x2b2d31), makeToonMat(0xc4202f), makeToonMat(0x2f5e41), makeToonMat(0xa9b0b6)];
const mailPostMat = registerSeasonalMat(0x6b4a2b, 0x8a7a6a);
const mailFlagMat = makeToonMat(0xd8262b);
const mailTabMat = makeToonMat(0xd8dde2);
const mailDarkMat = makeToonMat(0x2b2b2b); // ook gebruikt door de muziekkapel
// profiel van de bus (breedte x, hoogte y): rechte zijkanten en een halve cirkel als dak
const mailProfile = (() => {
  const w = 0.17, h = 0.14;
  const s = new THREE.Shape();
  s.moveTo(-w, 0);
  s.lineTo(w, 0);
  s.lineTo(w, h);
  s.absarc(0, h, w, 0, Math.PI, false);
  s.lineTo(-w, 0);
  return s;
})();
const mailBodyGeo = (() => {
  const g = new THREE.ExtrudeGeometry(mailProfile, { depth: 0.56, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1, curveSegments: 12 });
  g.translate(0, 0, -0.28);
  return g;
})();
const mailDoorGeo = (() => {
  const g = new THREE.ExtrudeGeometry(mailProfile, { depth: 0.025, bevelEnabled: false, curveSegments: 12 });
  g.scale(0.92, 0.92, 1);
  return g;
})();
let mailboxCount = 0;
function createMailbox() {
  const g = new THREE.Group();
  const bodyMat = mailBodyMats[mailboxCount++ % mailBodyMats.length];
  const post = createOutlinedMesh(new THREE.BoxGeometry(0.11, 1.08, 0.11), mailPostMat, 0.02, false);
  post.position.y = 0.54;
  g.add(post);
  // plankje waar de bus op rust
  const shelf = createOutlinedMesh(new THREE.BoxGeometry(0.3, 0.04, 0.6), mailPostMat, 0.015, false);
  shelf.position.set(0, 1.1, 0.06);
  g.add(shelf);
  const box = createOutlinedMesh(mailBodyGeo, bodyMat, 0.022);
  box.position.set(0, 1.13, 0.06);
  g.add(box);
  // deurtje voorop met een lipje bovenaan
  const door = createOutlinedMesh(mailDoorGeo, bodyMat, 0.01, false);
  door.position.set(0, 1.135, 0.06 + 0.28 + 0.012);
  g.add(door);
  const tab = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.03), mailTabMat);
  tab.position.set(0, 1.13 + 0.29, 0.06 + 0.32);
  g.add(tab);
  // rode vlag op een scharnier aan de zijkant (staat omhoog: er is post)
  const flag = new THREE.Group();
  flag.position.set(0.185, 1.25, -0.12);
  g.add(flag);
  const arm = createOutlinedMesh(new THREE.BoxGeometry(0.02, 0.3, 0.03), mailFlagMat, 0.008, false);
  arm.position.y = 0.12;
  flag.add(arm);
  const plate = createOutlinedMesh(new THREE.BoxGeometry(0.015, 0.09, 0.12), mailFlagMat, 0.008, false);
  plate.position.set(0, 0.24, -0.05);
  flag.add(plate);
  flag.rotation.x = Math.random() < 0.4 ? 0 : -1.45; // soms omhoog, meestal neer langs de bus
  return g;
}

ruralLots.forEach((lot, i) => {
  const isHouse = lot.type === 'cabin' || lot.type.startsWith('house') || lot.type === 'villa';
  if (!isHouse || lot.noDriveway) return;
  const dx = lot.x - lot.roadX;
  const dz = lot.z - lot.roadZ;
  const len = Math.hypot(dx, dz) || 1;
  const fx = dx / len;
  const fz = dz / len;
  // Naast de oprit, net van de weg af
  const side = i % 2 ? 1 : -1;
  let x = lot.roadX + fx * 2.4 - fz * side * 3.6;
  let z = lot.roadZ + fz * 2.4 + fx * side * 3.6;
  if (lot.type === 'villa') {
    // bij de ingang (de rechterpoort), buiten de haag naast de inrit
    const c = Math.cos(lot.yaw);
    const s = Math.sin(lot.yaw);
    const lx = 25.6;
    const lz = 25.0 - 9.5; // villaframe ligt 9,5 m achter het perceelmidden
    x = lot.x + lx * c + lz * s;
    z = lot.z - lx * s + lz * c;
  }
  if (getClosestNetworkRoad(x, z).marginDist < 0.6) {
    x += fx * 1.2;
    z += fz * 1.2;
  }
  const y = getTerrainHeight(x, z);
  const mb = createMailbox();
  mb.position.set(x, y, z);
  // Klepje naar de weg
  mb.rotation.y = Math.atan2(-fx, -fz);
  scene.add(mb);
  registerDestructible(mb, x, y, z, 0.45, 'small', 8, 'Mailbox');
});

// ---------- Muziekkapel op het groen aan de oever ----------
const kapelWhiteMat = makeToonMat(0xf8f4ea);
const kapelRoofMat = registerSeasonalMat(0x2f6b4a, 0xf2f6fb);
const kapelTrimMat = makeToonMat(0xc4202f);
const kapelFloorMat = registerSeasonalMat(0xb89a74, 0xe8eff6);
const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8 });
const bulbGeo = new THREE.SphereGeometry(0.09, 6, 5);

function createBandstand__build() {
  const g = new THREE.Group();
  const R = 3.6;
  const base = createOutlinedMesh(new THREE.CylinderGeometry(R + 0.3, R + 0.5, 0.9, 8), kapelWhiteMat, 0.045, false, true);
  base.position.y = 0.45;
  g.add(base);
  const floor = createOutlinedMesh(new THREE.CylinderGeometry(R + 0.15, R + 0.15, 0.12, 8), kapelFloorMat, 0.02, false, true);
  floor.position.y = 0.96;
  g.add(floor);
  const steps = createOutlinedMesh(new THREE.BoxGeometry(1.8, 0.45, 1.0), kapelWhiteMat, 0.03, false, true);
  steps.position.set(0, 0.22, R + 0.7);
  g.add(steps);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const col = createOutlinedMesh(new THREE.CylinderGeometry(0.13, 0.15, 3.0, 8), kapelWhiteMat, 0.025, false);
    col.position.set(Math.cos(a) * R, 2.5, Math.sin(a) * R);
    g.add(col);
    // Hekje tussen de kolommen (behalve aan de trapkant)
    const a2 = ((k + 1) / 8) * Math.PI * 2 + Math.PI / 8;
    const mid = (a + a2) * 0.5;
    if (Math.abs(Math.sin(mid) - 1) > 0.2) {
      const rail = createOutlinedMesh(new THREE.BoxGeometry(2 * R * Math.sin(Math.PI / 8), 0.12, 0.1), kapelTrimMat, 0.015, false);
      rail.position.set(Math.cos(mid) * R * Math.cos(Math.PI / 8), 1.75, Math.sin(mid) * R * Math.cos(Math.PI / 8));
      rail.rotation.y = -mid + Math.PI * 0.5;
      g.add(rail);
    }
  }
  const eave = createOutlinedMesh(new THREE.CylinderGeometry(R + 0.4, R + 0.4, 0.3, 8), kapelTrimMat, 0.035, false);
  eave.position.y = 4.1;
  g.add(eave);
  const roof = createOutlinedMesh(new THREE.ConeGeometry(R + 0.8, 2.4, 8), kapelRoofMat, 0.05);
  roof.position.y = 5.45;
  roof.rotation.y = Math.PI / 8;
  g.add(roof);
  const finial = createOutlinedMesh(new THREE.SphereGeometry(0.25, 8, 6), makeToonMat(0xffd23f), 0.02, false);
  finial.position.y = 6.8;
  g.add(finial);
  // Lampjes langs de dakrand
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    const bulb = addOutline(new THREE.Mesh(bulbGeo, bulbMat), 0.012);
    bulb.position.set(Math.cos(a) * (R + 0.45), 3.92, Math.sin(a) * (R + 0.45));
    g.add(bulb);
  }
  // Muzieklessenaars en een trom op het podium
  [[-1.2, -0.6], [0.2, -1.3], [1.3, -0.4]].forEach(([sx, sz]) => {
    const stand = createOutlinedMesh(new THREE.BoxGeometry(0.5, 0.05, 0.35), mailDarkMat, 0.01, false);
    stand.position.set(sx, 2.1, sz);
    stand.rotation.x = -0.5;
    g.add(stand);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.1, 4), mailDarkMat);
    pole.position.set(sx, 1.55, sz);
    g.add(pole);
  });
  const drum = createOutlinedMesh(new THREE.CylinderGeometry(0.45, 0.45, 0.5, 12), kapelTrimMat, 0.02, false);
  drum.position.set(0, 1.3, 0.4);
  g.add(drum);
  return g;
}

{
  const bx = XMAS_TREE_POS.x - 19;
  const bz = XMAS_TREE_POS.z - 2;
  // Plek vrijmaken
  for (let i = destructibles.length - 1; i >= 0; i--) {
    const d = destructibles[i];
    if (d.instRefs || d.kind === 'small') continue;
    if (Math.hypot(d.x - bx, d.z - bz) < 7.5) {
      if (d.mesh && d.mesh.parent) d.mesh.parent.remove(d.mesh);
      destructibles.splice(i, 1);
    }
  }
  const stand = createBandstand();
  stand.position.set(bx, getTerrainHeight(bx, bz) - 0.1, bz);
  // Trap richting het dorp (de meerweg ligt aan de zuidkant)
  stand.rotation.y = 0;
  scene.add(stand);
  hardColliders.push({ x: bx, z: bz, r: 4.0 });
  // Bankjes ervoor
  [-3, 3].forEach((ox) => {
    const bench = new THREE.Group();
    const seat = createOutlinedMesh(new THREE.BoxGeometry(2.0, 0.12, 0.5), mailPostMat, 0.02, false);
    seat.position.y = 0.5;
    bench.add(seat);
    const back = createOutlinedMesh(new THREE.BoxGeometry(2.0, 0.5, 0.1), mailPostMat, 0.02, false);
    back.position.set(0, 0.8, 0.22);
    bench.add(back);
    const x = bx + ox;
    const z = bz + 6.4;
    const y = getTerrainHeight(x, z);
    bench.position.set(x, y, z);
    bench.rotation.y = Math.PI;
    scene.add(bench);
    registerDestructible(bench, x, y, z, 0.9, 'small', 10, 'Bench');
  });
}

// Kaart: gebouwen krijgen hun soort mee (zie map-tags.js)
function createBandstand(...args) { return tagMap(createBandstand__build(...args), 'civic'); }
