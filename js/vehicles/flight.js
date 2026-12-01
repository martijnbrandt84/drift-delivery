import * as THREE from 'three';
import { scene, makeToonMat, registerSeasonalMat, createOutlinedMesh, addOutline, addFrameOutline } from '../core/scene-setup.js';
import { WATER_LEVEL } from '../world/roads.js';
import { ruralLots } from '../world/water-lots.js';
import { hardColliders } from '../physics/demolition.js';
import { plantForestPatch, lotBoxDist, lotLocal, edgeWobble } from '../world/island-scenery.js';
import { getTerrainHeight } from '../world/terrain.js';
import { createRoadSign } from '../world/scenery.js';
import { spawnParticle } from '../core/effects.js';
import { showToast } from '../core/ui-controls.js';
import { tagMap } from '../core/map-tags.js';
import { markDynamic } from '../core/static.js';
import { fitText, signTexture } from '../core/sign-text.js';
import { logoSignTexture } from '../core/logos.js';

// =========================================================
// PINEWOOD AIRFIELD + BESTUURBAAR VLIEGTUIGJE
// Lokale assen van het vliegveld: lx dwars op de baan, lz richting de weg (+).
// De startbaan loopt van het platform naar -lz (pal naar het westen).
// =========================================================
// Borden: echte sRGB-kleuren en geen filmische tonemapping, zodat rood rood blijft en tekst scherp is
const SIGN_MAT_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };
const lot = ruralLots.find((l) => l.type === 'airfield');

const concreteMat = registerSeasonalMat(0xb8b4ac, 0xe8eff6);
const runwayMat = makeToonMat(0x3f3d42);
const markWhiteMat = new THREE.MeshBasicMaterial({ color: 0xf4f1ea, ...SIGN_MAT_OPTS });
const edgeLightMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8 });
const hangarWallMat = makeToonMat(0x8a9aa8);
const hangarRoofMat = registerSeasonalMat(0x6a7a88, 0xf2f6fb);
const towerMat = makeToonMat(0xf2ece0);
const glassMat = new THREE.MeshBasicMaterial({ color: 0x9fd4e6 });
const orangeMat = makeToonMat(0xf07a24);
const whiteMat = makeToonMat(0xf8f6f0);
const darkMat = makeToonMat(0x2b2b2b);

export const airfieldLights = [];
let windsock = null;
let groundY = 0;
let toWorld = (lx, lz) => ({ x: lx, z: lz });
let runwayYaw = 0;

function makeNumberTexture(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#3f3d42';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#f4f1ea';
  fitText(ctx, text, 64, 64, 128, 128, { role: 'mark' });
  const tex = signTexture(canvas);
  return tex;
}

function buildAirfield() {
  if (!lot) return;
  const c = Math.cos(lot.yaw);
  const s = Math.sin(lot.yaw);
  toWorld = (lx, lz) => ({ x: lot.x + lx * c + lz * s, z: lot.z - lx * s + lz * c });
  groundY = lot.roadY - 0.16;
  runwayYaw = lot.yaw + Math.PI; // vliegrichting bij het opstijgen: naar -lz

  const g = new THREE.Group();
  g.position.set(lot.x, groundY, lot.z);
  g.rotation.y = lot.yaw;
  scene.add(g);
  const collide = (lx, lz, r) => {
    const w = toWorld(lx, lz);
    hardColliders.push({ x: w.x, z: w.z, r });
  };

  // Platform en startbaan
  const apron = tagMap(createOutlinedMesh(new THREE.BoxGeometry(32, 0.3, 24), concreteMat, 0.03, false, true), 'paved');
  apron.position.set(0, 0.05, -2);
  g.add(apron);
  const runwayLen = 118;
  const runwayStart = -14;
  const runway = tagMap(createOutlinedMesh(new THREE.BoxGeometry(12, 0.3, runwayLen), runwayMat, 0.03, false, true), 'runway');
  runway.position.set(-6, 0.08, runwayStart - runwayLen * 0.5);
  g.add(runway);
  const markY = 0.25;
  // Middenstreep
  for (let lz = runwayStart - 12; lz > runwayStart - runwayLen + 12; lz -= 7) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 3.5), markWhiteMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(-6, markY, lz);
    g.add(dash);
  }
  // Zijlijnen
  [-11.6, -0.4].forEach((lx) => {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.25, runwayLen - 2), markWhiteMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(lx, markY, runwayStart - runwayLen * 0.5);
    g.add(line);
  });
  // Drempelstrepen en baannummers aan beide kanten
  [[runwayStart - 3, '27', 0], [runwayStart - runwayLen + 3, '09', Math.PI]].forEach(([lz, num, rot]) => {
    for (let k = 0; k < 8; k++) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 3.0), markWhiteMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(-10.5 + k * 1.3 + (k >= 4 ? 1.8 : 0), markY, lz - (rot ? -1.5 : 1.5));
      g.add(stripe);
    }
    const label = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: makeNumberTexture(num), ...SIGN_MAT_OPTS }));
    label.rotation.x = -Math.PI / 2;
    label.rotation.z = rot;
    label.position.set(-6, markY, lz - (rot ? -6 : 6));
    g.add(label);
  });
  // Randlichtjes (branden 's nachts)
  for (let lz = runwayStart - 2; lz > runwayStart - runwayLen; lz -= 10) {
    [-12.4, 0.4].forEach((lx) => {
      const light = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.3, 0.25), edgeLightMat), 0.016);
      light.position.set(lx, 0.35, lz);
      g.add(light);
      airfieldLights.push(light);
    });
  }

  // Hangar met rond dak, open richting het platform
  const hangar = tagMap(new THREE.Group(), 'industry');
  const roof = createOutlinedMesh(new THREE.CylinderGeometry(5.2, 5.2, 11, 16, 1, false, 0, Math.PI), hangarRoofMat, 0.05);
  roof.rotation.z = Math.PI / 2;
  roof.rotation.y = Math.PI / 2;
  roof.position.y = 2.6;
  hangar.add(roof);
  [-5.3, 5.3].forEach((side) => {
    const wall = createOutlinedMesh(new THREE.BoxGeometry(0.3, 2.8, 11), hangarWallMat, 0.035);
    wall.position.set(side, 1.4, 0);
    hangar.add(wall);
  });
  const back = createOutlinedMesh(new THREE.BoxGeometry(10.6, 2.8, 0.3), hangarWallMat, 0.035);
  back.position.set(0, 1.4, -5.4);
  hangar.add(back);
  const backTop = createOutlinedMesh(new THREE.CylinderGeometry(5.2, 5.2, 0.3, 16, 1, false, 0, Math.PI), hangarWallMat, 0.03, false);
  backTop.rotation.z = Math.PI / 2;
  backTop.rotation.y = Math.PI / 2;
  backTop.position.set(0, 2.6, -5.35);
  hangar.add(backTop);
  // naam en logo direct op beide lange zijwanden (geen los bord)
  const hangarTex = logoSignTexture('air', { lines: ['PINEWOOD AIR'], worldW: 8.4, worldH: 1.5, fg: '#d62839', role: 'name' });
  [-1, 1].forEach((sd) => {
    const name = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 1.5), new THREE.MeshBasicMaterial({ map: hangarTex, transparent: true, ...SIGN_MAT_OPTS }));
    name.position.set(sd * 5.47, 1.45, 0);
    name.rotation.y = sd * Math.PI / 2;
    hangar.add(name);
  });
  hangar.position.set(9.5, 0.2, -6);
  hangar.rotation.y = -Math.PI / 2; // opening naar -lx (platform)
  g.add(hangar);
  collide(9.5, -1, 2.6);
  collide(9.5, -6, 2.6);
  collide(9.5, -11, 2.6);
  collide(14.5, -6, 2.6);

  // Verkeerstorentje
  const tower = tagMap(new THREE.Group(), 'civic');
  const base = createOutlinedMesh(new THREE.BoxGeometry(3, 5, 3), towerMat, 0.04);
  base.position.y = 2.5;
  tower.add(base);
  const cab = createOutlinedMesh(new THREE.BoxGeometry(3.8, 1.8, 3.8), towerMat, 0.04);
  cab.position.y = 5.9;
  tower.add(cab);
  [0, 1, 2, 3].forEach((k) => {
    const a = (k * Math.PI) / 2;
    const win = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.1), glassMat));
    win.position.set(Math.sin(a) * 1.92, 6.0, Math.cos(a) * 1.92);
    win.rotation.y = a;
    tower.add(win);
  });
  const tRoof = createOutlinedMesh(new THREE.BoxGeometry(4.4, 0.3, 4.4), darkMat, 0.03, false);
  tRoof.position.y = 6.95;
  tower.add(tRoof);
  const antenna = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 4), darkMat), 0.016);
  antenna.position.y = 8.2;
  tower.add(antenna);
  const beacon = addOutline(new THREE.Mesh(new THREE.SphereGeometry(0.15, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff3a2a })), 0.012);
  beacon.position.y = 9.3;
  tower.add(beacon);
  tower.position.set(12, 0.2, 7);
  g.add(tower);
  collide(12, 7, 2.2);

  // Windzak
  const pole = createOutlinedMesh(new THREE.CylinderGeometry(0.06, 0.08, 5, 6), whiteMat, 0.015, false);
  pole.position.set(-15, 2.5, -12);
  g.add(pole);
  windsock = new THREE.Group();
  markDynamic(windsock); // draait/beweegt (zie core/static.js)
  for (let k = 0; k < 4; k++) {
    const seg = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.45 - k * 0.08, 0.37 - k * 0.08, 0.7, 10, 1, true), k % 2 ? whiteMat : orangeMat), 0.027);
    seg.material = seg.material.clone(); // eigen exemplaar: gedeelde materialen niet aanpassen
    seg.material.side = THREE.DoubleSide;
    seg.rotation.z = Math.PI / 2;
    seg.position.x = 0.4 + k * 0.7;
    windsock.add(seg);
  }
  windsock.position.set(-15, 4.8, -12);
  g.add(windsock);
  collide(-15, -12, 0.3);

  // Brandstoftank
  const tank = createOutlinedMesh(new THREE.CapsuleGeometry(0.9, 2.6, 4, 10), whiteMat, 0.035);
  tank.rotation.z = Math.PI / 2;
  tank.position.set(13.5, 1.4, -15);
  g.add(tank);
  const tankStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.3, 12), orangeMat);
  tankStripe.rotation.z = Math.PI / 2;
  tankStripe.position.set(13.5, 1.4, -15);
  g.add(tankStripe);
  collide(13.5, -15, 1.6);

  // Bord bij de inrit
  const tx = lot.x - lot.roadX;
  const tz = lot.z - lot.roadZ;
  const tl = Math.hypot(tx, tz) || 1;
  // aan de kant van de inrit waar de verkeerstoren niet voor het bord staat
  const sx = lot.roadX - c * 6 + (tx / tl) * 3.5;
  const sz = lot.roadZ + s * 6 + (tz / tl) * 3.5;
  createRoadSign(sx, sz, getTerrainHeight(sx, sz), lot.yaw, ['AIRFIELD', 'Scenic flights'], 'attraction');

  // Bos langs beide lange zijden van het vliegveld: natuurlijke bosvlakken met open plekken en een grillige
  // rand (10 tot 18 m van de baan), het eind van de baan blijft vrij om aan te vliegen
  const runwayDist = (x, z) => Math.min(...lot.flatBoxes.map((b) => lotBoxDist(lot, x, z, b)));
  const blocked = (x, z) => {
    if (runwayDist(x, z) < 10 + 8 * (0.5 + 0.5 * Math.sin(x * 0.11 + 1.7) * Math.cos(z * 0.09 - 0.6))) return true;
    const [lx, lz] = lotLocal(lot, x, z);
    if (lz < -125 && Math.abs(lx + 6) < 30) return true; // aanvliegroute
    return ruralLots.some((o) => o !== lot && o.flatBox && lotBoxDist(o, x, z, o.flatBox) < edgeWobble(x, z, o.type === 'school' || o.type === 'police' ? 3 : 6));
  };
  [[-42, -40, 36, 21], [-40, -98, 36, 22], [32, -42, 34, 23], [32, -100, 34, 24]].forEach(([lx, lz, r, seed]) => {
    const w = toWorld(lx, lz);
    plantForestPatch({ cx: w.x, cz: w.z, r, seed, coverage: 0.58, coreGap: 3.0, edgeGap: 5.0, blocked, edgeDist: (x, z) => runwayDist(x, z) - 14, edgeWidth: 10 });
  });
}
buildAirfield();

// =========================================================
// HET VLIEGTUIGJE
// =========================================================
// zijprofiel [[z, y], ...] uittrekken over de breedte (x), met afgeronde randen (zoals bij de auto's)
function planeProfile(points, width, bevel = 0.08) {
  const shape = new THREE.Shape();
  points.forEach(([z, y], i) => (i ? shape.lineTo(z, y) : shape.moveTo(z, y)));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, width - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate((width - bevel * 2) * 0.5, 0, 0);
  return geo;
}
function planeText(text, { w = 512, h = 128, fg = '#d62839', font = 80 } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = fg;
  fitText(ctx, text, w / 2, h / 2, w, h, { maxPx: font, role: 'vehicle' });
  return signTexture(c);
}

function createPlane() {
  // Klein hoogdekker-vliegtuigje in het Pinewood-ontwerp: romp met ronde motorneus, glazen cabine met dak,
  // taps toelopende staart, vleugel met profiel, gezwenkt richtingsroer, wielkappen, navigatielichten en opschriften
  const g = new THREE.Group();
  const bodyMat = makeToonMat(0xf8f6f0);
  const redMat = makeToonMat(0xd62839);
  const cabinGlass = makeToonMat(0x3a5a78);
  const chrome = makeToonMat(0xc8ccd2);
  const yellow = makeToonMat(0xf4c430);
  const W = 1.16;
  // romp tot achter de cabine
  g.add(createOutlinedMesh(planeProfile([[2.55, -0.3], [2.72, 0.05], [2.6, 0.5], [1.55, 0.72], [-1.3, 0.76], [-1.35, -0.32], [0.4, -0.42], [2.0, -0.38]], W, 0.1), bodyMat, 0.045));
  // rode motorkap voorop
  g.add(createOutlinedMesh(planeProfile([[2.95, -0.18], [3.02, 0.12], [2.9, 0.45], [2.45, 0.56], [2.45, -0.34], [2.8, -0.32]], W + 0.04, 0.12), redMat, 0.04));
  // glazen cabine met wit dak, stijlen ertussen
  g.add(createOutlinedMesh(planeProfile([[1.6, 0.7], [0.95, 1.2], [-0.75, 1.22], [-1.2, 0.74]], W - 0.06, 0.07), cabinGlass, 0.04));
  g.add(createOutlinedMesh(planeProfile([[1.0, 1.18], [-0.8, 1.2], [-0.82, 1.3], [0.95, 1.28]], W - 0.02, 0.05), bodyMat, 0.03));
  [[1.25, -0.6], [0.15, 0], [-0.95, 0.5]].forEach(([z, tilt]) => {
    [-1, 1].forEach((sd) => {
      const p = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.52, 0.14), bodyMat), 0.014);
      p.position.set(sd * (W / 2 - 0.02), 0.96, z);
      p.rotation.x = tilt;
      g.add(p);
    });
  });
  // taps toelopende staart (achthoekig, iets platter dan hoog)
  const tail = createOutlinedMesh(new THREE.CylinderGeometry(0.2, 0.58, 3.2, 8), bodyMat, 0.035);
  tail.rotation.x = Math.PI / 2;
  tail.scale.set(1, 1, 1.12);
  tail.position.set(0, 0.32, -2.9);
  g.add(tail);
  // rode sierstrepen langs de romp en een deur met handgreep
  [-1, 1].forEach((sd) => {
    const cheat = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 3.9), redMat);
    cheat.position.set(sd * (W / 2 + 0.02), 0.22, 0.6);
    g.add(cheat);
    const cheat2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 3.9), redMat);
    cheat2.position.set(sd * (W / 2 + 0.02), 0.06, 0.6);
    g.add(cheat2);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.85, 0.03), darkMat);
    door.position.set(sd * (W / 2 + 0.015), 0.5, -0.95);
    g.add(door);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.14), chrome);
    handle.position.set(sd * (W / 2 + 0.025), 0.5, -0.75);
    g.add(handle);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.38), new THREE.MeshBasicMaterial({ map: logoSignTexture('air', { lines: ['PINEWOOD', 'AIR'], worldW: 1.6, worldH: 0.38, fg: '#d62839', role: 'vehicle' }), transparent: true, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    label.rotation.y = sd * Math.PI / 2;
    label.position.set(sd * (W / 2 + 0.03), -0.2, 0.9); // onder de rode strepen (0,04-0,28 m)
    g.add(label);
  });
  // hoge vleugel met profiel en rode tippen; navigatielichten (links rood, rechts groen)
  const wing = createOutlinedMesh(planeProfile([[1.12, 0.0], [0.9, 0.09], [0.15, 0.11], [-0.28, 0.03], [-0.28, -0.02], [0.9, -0.04]], 9.4, 0.04), bodyMat, 0.04);
  wing.position.set(0, 1.28, 0.25);
  g.add(wing);
  [-1, 1].forEach((sd) => {
    const tip = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.13, 1.4), redMat), 0.022);
    tip.position.set(sd * 4.36, 1.32, 0.67);
    g.add(tip);
    // navigatielichten: links (voor de piloot, +x) rood, rechts groen
    const nav = addOutline(new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), new THREE.MeshBasicMaterial({ color: sd > 0 ? 0xff3030 : 0x30e070 })), 0.01);
    nav.position.set(sd * 4.8, 1.32, 1.0); // op het uiteinde van de vleugeltip
    g.add(nav);
    // vleugelstijl van de romp naar de vleugel
    // van de onderkant van de romp (x 0,58, y 0) schuin omhoog naar de vleugel (x 2,4, y 1,28)
    const strut = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.23, 5), darkMat), 0.016);
    strut.position.set(sd * 1.49, 0.64, 0.55);
    strut.rotation.z = -sd * 0.958;
    g.add(strut);
  });
  // richtingsroer (gezwenkt) met een rood flitslicht, hoogteroer met profiel
  const fin = createOutlinedMesh(planeProfile([[-3.55, 0.45], [-4.5, 0.45], [-4.62, 1.75], [-4.2, 1.78]], 0.12, 0.03), redMat, 0.03);
  g.add(fin);
  [-1, 1].forEach((sd) => {
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff3030 }));
  beacon.position.set(0, 1.82, -4.42);
  g.add(beacon);
  // wit achterlicht helemaal achteraan de staart
  const tailLight = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  tailLight.position.set(0, 0.36, -4.52);
  g.add(tailLight);
  const stab = createOutlinedMesh(planeProfile([[-3.65, 0.5], [-3.8, 0.56], [-4.4, 0.56], [-4.55, 0.5]], 3.1, 0.03), bodyMat, 0.03);
  g.add(stab);
  [-1, 1].forEach((sd) => {
    const stabTip = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.08, 0.85), redMat), 0.017);
    stabTip.position.set(sd * 1.38, 0.53, -4.1);
    g.add(stabTip);
  });
  // propeller met gele tippen, spinner, uitlaatjes en een landingslicht
  const prop = new THREE.Group();
  prop.position.set(0, 0.12, 3.12);
  [0, Math.PI].forEach((rot) => {
    const arm = new THREE.Group();
    arm.rotation.z = rot;
    const blade = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.95, 0.05), darkMat), 0.014);
    blade.position.y = 0.5;
    blade.rotation.y = 0.25;
    arm.add(blade);
    const bladeTip = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.06), yellow), 0.011);
    bladeTip.position.y = 0.92;
    bladeTip.rotation.y = 0.25;
    arm.add(bladeTip);
    prop.add(arm);
  });
  const spinner = createOutlinedMesh(new THREE.ConeGeometry(0.2, 0.42, 10), redMat, 0.02, false);
  spinner.rotation.x = Math.PI / 2;
  spinner.position.z = 0.12;
  prop.add(spinner);
  // vage schijf van de draaiende propeller (zichtbaar zodra hij snel draait)
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.0, 24), new THREE.MeshBasicMaterial({ color: 0x2b2b2b, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
  disc.position.z = 0.03;
  disc.visible = false;
  prop.add(disc);
  g.add(prop);
  g.userData.prop = prop;
  g.userData.propDisc = disc;
  [-0.35, 0.35].forEach((x) => {
    const ex = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.25, 6), chrome), 0.012);
    ex.rotation.x = Math.PI / 2;
    ex.position.set(x, -0.36, 2.55);
    g.add(ex);
  });
  const landingLight = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 10), new THREE.MeshBasicMaterial({ color: 0xfff3b0 }));
  landingLight.rotation.x = Math.PI / 2;
  landingLight.position.set(3.6, 1.28, 1.38); // landingslicht in de voorrand van de linkervleugel (voor de piloot)
  g.add(landingLight);
  // landingsgestel: hoofdwielen met wielkappen, neuswiel op een poot
  // De stang van elk wiel zit vast aan de onderkant van de romp (romp: x ±0,58, onderkant y -0,42) en loopt
  // schuin naar buiten tot in de wielkap; de neuspoot loopt recht omhoog de motorkap in.
  [[-0.9, 0.6], [0.9, 0.6], [0, 2.1]].forEach(([wx, wz], i) => {
    const top = i < 2 ? { x: Math.sign(wx) * 0.4, y: -0.3 } : { x: 0, y: -0.25 };
    const bot = { x: wx, y: i < 2 ? -0.7 : -0.85 };
    const dx = top.x - bot.x;
    const dy = top.y - bot.y;
    const len = Math.hypot(dx, dy);
    const leg = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.1, len, 0.16), darkMat), 0.014);
    leg.position.set((top.x + bot.x) / 2, (top.y + bot.y) / 2, wz);
    leg.rotation.z = -Math.atan2(dx, dy);
    g.add(leg);
    const wheel = createOutlinedMesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 12), darkMat, 0.02, false);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, -0.85, wz);
    g.add(wheel);
    if (i < 2) {
      const spat = createOutlinedMesh(new THREE.CapsuleGeometry(0.2, 0.55, 4, 8), redMat, 0.02, false);
      spat.rotation.x = Math.PI / 2;
      spat.scale.set(0.75, 1, 1);
      spat.position.set(wx, -0.72, wz);
      g.add(spat);
    }
  });
  return g;
}

const GEAR_H = 1.13; // hoogte van het midden boven de grond als hij op zijn wielen staat
const plane = createPlane();
export const planeObject = plane;
// Het vliegtuig als obstakel voor voertuigen: alleen als het op of vlak boven de grond is
export const PLANE_BODY_R = 3.0;
// hoogte van de wielen boven de grond of het water
export function planeAltitude() {
  return Math.max(0, flight.y - GEAR_H - Math.max(getTerrainHeight(flight.x, flight.z), WATER_LEVEL));
}
export function planeOnGroundLevel() {
  if (!lot || flight.crashTimer > 0) return false;
  return flight.y - GEAR_H - Math.max(getTerrainHeight(flight.x, flight.z), WATER_LEVEL) < 2.2;
}
scene.add(plane);
markDynamic(plane); // beweegt (zie core/static.js)

export const flight = {
  active: false,
  x: 0, y: 0, z: 0,
  heading: 0, pitch: 0, roll: 0,
  speed: 0, throttle: 0, vy: 0,
  airborne: false,
  crashTimer: 0
};
const input = { up: false, down: false, left: false, right: false, climb: false, dive: false, brake: false };
const parkSpot = { lx: -6, lz: -8 };

function parkPlane() {
  const w = toWorld(parkSpot.lx, parkSpot.lz);
  flight.x = w.x;
  flight.z = w.z;
  flight.y = groundY + 0.2 + GEAR_H;
  flight.heading = runwayYaw;
  flight.pitch = 0;
  flight.roll = 0;
  flight.speed = 0;
  flight.throttle = 0;
  flight.vy = 0;
  flight.airborne = false;
  applyPlaneTransform();
}

function applyPlaneTransform() {
  plane.position.set(flight.x, flight.y, flight.z);
  plane.rotation.order = 'YXZ';
  plane.rotation.set(-flight.pitch, flight.heading, -flight.roll);
}
if (lot) parkPlane();

export function planeIsNear(px, pz) {
  return !flight.active && flight.crashTimer <= 0 && Math.hypot(px - flight.x, pz - flight.z) < 7;
}

export function canExitPlane() {
  return flight.active && !flight.airborne && flight.speed < 3;
}

export function enterPlane() {
  flight.active = true;
  Object.keys(input).forEach((k) => { input[k] = false; });
  showToast('Plane: W/S throttle · A/D steer · ↑ climb · ↓ dive · F get out · To land: S to slow down and glide in, Space to brake');
}

// Geeft een plek naast het vliegtuig terug om de auto neer te zetten
export function exitPlane() {
  flight.active = false;
  flight.throttle = 0;
  const rx = Math.cos(flight.heading);
  const rz = -Math.sin(flight.heading);
  return { x: flight.x + rx * 5, z: flight.z + rz * 5, angle: flight.heading };
}

const FLIGHT_KEYS = {
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
  ArrowUp: 'climb', ArrowDown: 'dive', ArrowLeft: 'left', ArrowRight: 'right', Space: 'brake'
};
export function setFlightKey(code, down) {
  const k = FLIGHT_KEYS[code];
  if (!k) return false;
  input[k] = down;
  return true;
}

const tmpPos = new THREE.Vector3();
export function crashPlane(reason) {
  crash(reason);
}
// tegen een voertuig aan taxiën: het vliegtuig wordt eruit geduwd en staat stil
export function stopPlaneAgainst(px, pz, stop = true) {
  flight.x += px;
  flight.z += pz;
  if (stop) {
    flight.speed = 0;
    flight.throttle = Math.min(flight.throttle, 0.1);
  }
  applyPlaneTransform();
}
function crash(reason) {
  flight.crashTimer = 2.2;
  flight.speed = 0;
  flight.throttle = 0;
  for (let k = 0; k < 14; k++) {
    tmpPos.set(flight.x + (Math.random() - 0.5) * 3, flight.y, flight.z + (Math.random() - 0.5) * 3);
    spawnParticle(tmpPos, k % 2 ? 'smoke' : 'chip', 1.4);
  }
  showToast(reason);
}

export function updateFlight(dt, elapsed) {
  if (!lot) return;
  if (windsock) windsock.rotation.y = Math.sin(elapsed * 0.3) * 0.6 + 0.4;
  // propeller: stationair rustig, met gas snel; dan zie je vooral de vage draaiende schijf
  const propRate = flight.active ? 8 + flight.throttle * 140 + (flight.airborne ? 40 : 0) : 0;
  plane.userData.prop.rotation.z += dt * propRate;
  plane.userData.propDisc.visible = propRate > 45;

  if (flight.crashTimer > 0) {
    flight.crashTimer -= dt;
    if (flight.crashTimer <= 0) {
      parkPlane();
      if (flight.active) showToast('The plane is ready on the apron again');
    }
    return;
  }
  if (!flight.active) return;

  // Gas
  if (input.up) flight.throttle = Math.min(1, flight.throttle + dt * 0.9);
  if (input.down) flight.throttle = Math.max(0, flight.throttle - dt * 0.8);
  const targetSpeed = flight.throttle * 58;
  const accel = flight.speed < targetSpeed ? 9.5 : 4;
  flight.speed += Math.sign(targetSpeed - flight.speed) * Math.min(Math.abs(targetSpeed - flight.speed), accel * dt);
  if (input.brake && !flight.airborne) flight.speed = Math.max(0, flight.speed - 14 * dt);

  const steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  const ground = Math.max(getTerrainHeight(flight.x, flight.z), WATER_LEVEL);

  if (!flight.airborne) {
    // Taxiën en opstijgen
    // ook stilstaand een beetje draaien (remmen per wiel), zodat je los kunt komen van iets waar je tegenaan staat
    flight.heading += steer * Math.max(0.35, Math.min(1, flight.speed / 6)) * 0.9 * dt;
    flight.roll *= Math.max(0, 1 - 6 * dt);
    const wantsUp = input.climb && flight.speed > 16.5;
    flight.pitch = THREE.MathUtils.lerp(flight.pitch, wantsUp ? 0.25 : 0, 4 * dt);
    flight.y = ground + GEAR_H;
    if (wantsUp && flight.pitch > 0.12) {
      flight.airborne = true;
      flight.vy = 2;
      showToast('Airborne! Enjoy Pinewood Island from above');
    }
  } else {
    // In de lucht: hellen = draaien, neus omhoog/omlaag
    flight.roll = THREE.MathUtils.lerp(flight.roll, steer * 0.75, 2.5 * dt);
    flight.heading += Math.sin(flight.roll) * (0.35 + flight.speed * 0.012) * dt;
    const pitchInput = (input.climb ? 1 : 0) - (input.dive ? 1 : 0);
    flight.pitch += pitchInput * 0.8 * dt;
    flight.pitch *= Math.max(0, 1 - (pitchInput ? 0 : 0.9) * dt);
    flight.pitch = THREE.MathUtils.clamp(flight.pitch, -0.45, 0.42);
    // Overtrekken bij te lage snelheid: neus zakt
    if (flight.speed < 16) flight.pitch = Math.max(-0.6, flight.pitch - (16 - flight.speed) * 0.05 * dt);
    const lift = flight.speed < 16 ? -6.0 * (1 - flight.speed / 16) : 0;
    // langzamer vliegen = minder draagkracht: met minder gas glijdt het vliegtuig rustig omlaag
    const sink = flight.speed < 34 ? -(34 - Math.max(16, flight.speed)) * 0.17 : 0;
    flight.vy = THREE.MathUtils.lerp(flight.vy, Math.sin(flight.pitch) * flight.speed * 0.55 + lift + sink, 3 * dt);
    // Landingshulp vlak boven de grond (niet boven water): vleugels recht, neus niet te ver omlaag en de
    // daalsnelheid afremmen (uitronden), zodat een rustige nadering ook echt een landing wordt
    const altNow = flight.y - GEAR_H - ground;
    // (alleen bij naderingssnelheid: wie met vol gas naar beneden duikt, crasht nog steeds)
    if (altNow < 9 && flight.vy < 0 && flight.speed < 40 && getTerrainHeight(flight.x, flight.z) >= WATER_LEVEL - 0.1) {
      const k = 1 - Math.max(0, altNow) / 9;
      flight.roll = THREE.MathUtils.lerp(flight.roll, 0, Math.min(1, 4 * k * dt));
      flight.pitch = Math.max(flight.pitch, -0.12 - 0.12 * (1 - k));
      flight.vy = Math.max(flight.vy, -6.5 + 4.5 * k);
    }
    flight.y += flight.vy * dt;
    if (flight.y > ground + 120) { flight.y = ground + 120; flight.vy = Math.min(0, flight.vy); }

    // Contact met de grond: landen of crashen
    if (flight.y <= ground + GEAR_H) {
      const overWater = getTerrainHeight(flight.x, flight.z) < WATER_LEVEL - 0.1;
      if (overWater) crash('Splash! The plane is in the water');
      else if (flight.vy < -8.5 || Math.abs(flight.roll) > 0.5 || flight.pitch < -0.35) crash('Crash! Landed too hard or too crooked');
      else {
        flight.airborne = false;
        flight.y = ground + GEAR_H;
        flight.vy = 0;
        showToast('Nice landing!');
      }
    }
  }

  // Vooruit bewegen
  const fx = Math.sin(flight.heading) * Math.cos(flight.pitch);
  const fz = Math.cos(flight.heading) * Math.cos(flight.pitch);
  flight.x += fx * flight.speed * dt;
  flight.z += fz * flight.speed * dt;
  // Binnen de wereld blijven: zachtjes terugsturen
  const r = Math.hypot(flight.x, flight.z - 30);
  if (r > 520) {
    const back = Math.atan2(-flight.x, 30 - flight.z);
    let diff = back - flight.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    flight.heading += diff * dt * 0.8;
  }
  if (hitsObstacle()) {
    crash(flight.airborne ? 'Crash! You flew into a building' : 'Crash! You taxied into something');
    return;
  }
  applyPlaneTransform();
}

// Gebouwen, muren, palen en bruggen (hardColliders) zijn ook voor het vliegtuig hard: laag erlangs vliegen of
// ertegenaan taxiën is een crash. Een collider zonder hoogte telt tot ~9 m boven de grond (huizen, hangars).
const PLANE_R = 2.2;
function hitsObstacle() {
  if (flight.speed < 2) return false;
  const ground = Math.max(getTerrainHeight(flight.x, flight.z), WATER_LEVEL);
  const bottom = flight.y - GEAR_H;
  if (bottom - ground > 12) return false;
  for (let i = 0; i < hardColliders.length; i++) {
    const c = hardColliders[i];
    const dx = flight.x - c.x;
    const dz = flight.z - c.z;
    const rr = c.r + PLANE_R;
    if (dx * dx + dz * dz > rr * rr) continue;
    const top = c.yMax ?? (c.yMin !== undefined ? c.yMin + 2.6 : getTerrainHeight(c.x, c.z) + 9);
    if (bottom > top) continue;
    if (c.yMin !== undefined && flight.y + 0.6 < c.yMin) continue; // eronder door (onder een brugdek)
    return true;
  }
  return false;
}

// Geraakt door iets zachts (boomtop, dier): wat snelheid kwijt
export function planeImpact(slow) {
  flight.speed *= slow;
}

export function setAirfieldNight(isNight) {
  edgeLightMat.color.setHex(isNight ? 0xffe9a8 : 0xd8d0b8);
}
