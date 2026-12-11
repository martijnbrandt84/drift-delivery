import { mallExclusionZone } from './mall.js';
import { createCabinA, createCabinC, createHouseA, createHouseC, placeHome } from './homes.js';
import { addRoofStringLights, aframeRoofMat, cabinRoofMat, chimneySmokes, houseWindows, stoneMat, warmWindowMat } from './town-kit.js';
import { buildVilla } from './villa.js';

// Landelijke kavels buiten het dorp: blokhutten, A-frames en vrijstaande huizen (en de villa via villa.js).
import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, addFrameOutline } from '../core/scene-setup.js';
import { ruralLots } from '../world/water-lots.js';
import { hardColliders } from '../physics/demolition.js';
import { getTerrainHeight } from '../world/terrain.js';
import { tagMap } from '../core/map-tags.js';
// Tekst op borden: altijd net vóór het bord tekenen (geen flikkeren/wegvallen op afstand)
// Borden: echte sRGB-kleuren en geen filmische tonemapping, zodat rood rood blijft en tekst scherp is
const SIGN_MAT_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };

// LANDELIJKE KAVELS BUITEN HET DORP
// =========================================================
export function createLogCabin__build() {
  const g = new THREE.Group();
  const logMat = makeToonMat(0x8f5531);

  const plinth = createOutlinedMesh(new THREE.BoxGeometry(6.4, 0.45, 5.2), stoneMat, 0.04, false);
  plinth.position.y = 0.05;
  g.add(plinth);

  const box = createOutlinedMesh(new THREE.BoxGeometry(6.2, 3.1, 5.0), logMat, 0.06);
  box.position.y = 1.72;
  g.add(box);

  const rShape = new THREE.Shape();
  rShape.moveTo(-3.5, 0);
  rShape.lineTo(0, 2.15);
  rShape.lineTo(3.5, 0);
  rShape.closePath();
  const rGeo = new THREE.ExtrudeGeometry(rShape, { depth: 5.8, bevelEnabled: false });
  rGeo.translate(0, 0, -2.9);
  const roof = createOutlinedMesh(rGeo, cabinRoofMat, 0.06);
  roof.position.y = 3.22;
  g.add(roof);

  const porch = createOutlinedMesh(new THREE.BoxGeometry(6.2, 0.42, 2.1), logMat, 0.045, false);
  porch.position.set(0, 0.14, 3.45);
  g.add(porch);

  const pRoof = createOutlinedMesh(new THREE.BoxGeometry(6.4, 0.22, 2.4), cabinRoofMat, 0.045, false);
  pRoof.position.set(0, 2.7, 3.45);
  pRoof.rotation.x = 0.2;
  g.add(pRoof);

  [-1.8, 1.8].forEach((wx) => {
    const win = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.85), warmWindowMat));
    win.position.set(wx, 1.85, 2.54);
    g.add(win);
    houseWindows.push({ mesh: win, timer: Math.random() * 10 });
  });

  const chim = createOutlinedMesh(new THREE.BoxGeometry(1.1, 4.9, 1.15), stoneMat, 0.055, false);
  chim.position.set(3.25, 2.5, -0.5);
  g.add(chim);

  g.userData.chimneyTop = new THREE.Vector3(3.25, 5.15, -0.5);
  g.userData.lightSpecs = { width: 5.8, yPos: 2.52, zFront: 4.65 };
  return g;
}

export function createAFrameCabin__build() {
  const g = new THREE.Group();
  const cedarMat = makeToonMat(0xd99b66);

  const deck = createOutlinedMesh(new THREE.BoxGeometry(6.6, 0.45, 8.0), cedarMat, 0.05, false);
  deck.position.y = 0.15;
  g.add(deck);

  const shape = new THREE.Shape();
  shape.moveTo(-3.3, 0);
  shape.lineTo(0, 5.6);
  shape.lineTo(3.3, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 6.2, bevelEnabled: false });
  geo.translate(0, 0, -3.1);
  const roof = createOutlinedMesh(geo, aframeRoofMat, 0.065);
  roof.position.y = 0.38;
  g.add(roof);

  const innerGeo = new THREE.ExtrudeGeometry(shape, { depth: 5.6, bevelEnabled: false });
  innerGeo.scale(0.84, 0.84, 1);
  innerGeo.translate(0, 0, -2.8);
  const wall = new THREE.Mesh(innerGeo, cedarMat);
  wall.position.y = 0.38;
  g.add(wall);

  const bigWin = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.0), warmWindowMat));
  bigWin.position.set(0, 1.78, 2.86);
  g.add(bigWin);
  houseWindows.push({ mesh: bigWin, timer: Math.random() * 10 });

  return g;
}

// =========================================================
// Blokhutten om en om A en C; vrijstaande huizen A, met twee keer het huis met torentje (C). Kleur volgt het
// kaveltype (rood, blauw, geel); de rest (spiegeling, luiken, bloembakken, erf) volgt uit een vast getal per kavel.
const HOUSE_C_AT = [1, 3];
let cabinN = 0;
let houseN = 0;
ruralLots.forEach((lot, lotIdx) => {
  if (lot.type === 'gas' || lot.type === 'substation' || lot.type === 'hospital' || lot.type === 'viewpoint' || lot.type === 'farm' || lot.type === 'store' || lot.type === 'diner' || lot.type === 'motel' || lot.type === 'sawmill' || lot.type === 'fair' || lot.type === 'cinema' || lot.type === 'airfield' || lot.type === 'coffee' || lot.type === 'police' || lot.type === 'school' || lot.type === 'garden' || lot.type === 'fishstall' || lot.type === 'lodge') return;
  if (lot.type === 'villa') {
    buildVilla(lot);
    return;
  }

  if (mallExclusionZone) {
    const dx = lot.x - mallExclusionZone.baseX;
    const dz = lot.z - mallExclusionZone.baseZ;
    if (dx * dx + dz * dz < 25 * 25) return;
  }

  const seed = lotIdx * 7 + 3;
  if (lot.type === 'cabin' || lot.type.startsWith('house')) {
    let mesh;
    if (lot.type === 'cabin') mesh = (cabinN++ % 2 ? createCabinC : createCabinA)(seed);
    else {
      const pal = lot.type === 'house_red' ? 'red' : lot.type === 'house_blue' ? 'blue' : 'yellow';
      mesh = (HOUSE_C_AT.includes(houseN++) ? createHouseC : createHouseA)(pal, seed);
    }
    placeHome(mesh, lot.x, getTerrainHeight(lot.x, lot.z), lot.z, lot.yaw, getTerrainHeight);
    return;
  }

  let mesh;
  if (lot.type === 'aframe') mesh = createAFrameCabin();
  else return;

  const exactPadY = getTerrainHeight(lot.x, lot.z);
  mesh.position.set(lot.x, exactPadY, lot.z);
  mesh.rotation.y = lot.yaw;
  scene.add(mesh);
  hardColliders.push({ x: lot.x, z: lot.z, r: 4.1 });
});
// Kaart: gebouwen krijgen hun soort mee (zie map-tags.js)
export function createLogCabin(...args) { return tagMap(createLogCabin__build(...args), 'home'); }
export function createAFrameCabin(...args) { return tagMap(createAFrameCabin__build(...args), 'home'); }
