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
// Brievenbus aan de weg: bovenkant ~1,2 m (maatstaf OBJECTS.mailbox, core/scale.js)
function createMailbox() {
  const g = new THREE.Group();
  const bodyMat = mailBodyMats[mailboxCount++ % mailBodyMats.length];
  const post = createOutlinedMesh(new THREE.BoxGeometry(0.11, 0.84, 0.11), mailPostMat, 0.02, false);
  post.position.y = 0.42;
  g.add(post);
  // plankje waar de bus op rust
  const shelf = createOutlinedMesh(new THREE.BoxGeometry(0.3, 0.04, 0.6), mailPostMat, 0.015, false);
  shelf.position.set(0, 0.86, 0.06);
  g.add(shelf);
  const box = createOutlinedMesh(mailBodyGeo, bodyMat, 0.022);
  box.position.set(0, 0.89, 0.06);
  g.add(box);
  // deurtje voorop met een lipje bovenaan
  const door = createOutlinedMesh(mailDoorGeo, bodyMat, 0.01, false);
  door.position.set(0, 0.895, 0.06 + 0.28 + 0.012);
  g.add(door);
  const tab = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.03), mailTabMat);
  tab.position.set(0, 0.89 + 0.29, 0.06 + 0.32);
  g.add(tab);
  // rode vlag op een scharnier aan de zijkant (staat omhoog: er is post)
  const flag = new THREE.Group();
  flag.position.set(0.185, 1.01, -0.12);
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

// De muziekkapel staat nu in Lake Park (places/downtown-parks.js).
