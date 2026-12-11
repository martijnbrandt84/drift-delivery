// =========================================================
// STRAATBEELD (ronde 7A, gekozen C): verkeerslichten aan een mast met arm in Downtown, houten elektriciteitspalen
// met draden langs de landwegen, verkeersborden (STOP, YIELD, SPEED LIMIT) en twee reclameborden langs de kustweg.
//
// - Verkeerslichten: op vier kruisingen in Downtown (Main Street met Oak en Maple Street, Elm Street met Lake Avenue en
//   Cedar Street). Per aanrijrichting een zwarte stalen mast (7 m, de kleur van de lantaarns) op de hoek voorbij het
//   kruispunt, met een arm over de eigen rijstrook (op 6,4 m) en twee lichten; een straatnaambord van de dwarsstraat
//   op de arm, voetgangerslichten (hand en poppetje) op de mast en een witte stopstreep op het asfalt. Een vaste
//   cyclus per kruispunt (groen, oranje, kort alles rood, dan de andere richting). Het verkeer wacht voor rood
//   (signalStopAhead, vanuit vehicles/traffic.js); de speler mag erdoor (geen straf).
// - Palen: houten palen (10,5 m) met dwarsarm, isolatoren en drie draden langs alle landwegen, om de ~40 m (korter in
//   bochten), aan één kant van de weg. Niet in Downtown, Lake Park, op bruggen, in het water, op kavels of opritten.
// - Borden: STOP (of YIELD bij een schuine aansluiting) waar een landweg op een andere weg uitkomt, buiten het dorp;
//   SPEED LIMIT 25 bij de ingangen van Downtown, 45 op de landwegen. Op vaste afstand van het asfalt, vrij van alles.
// - Reclame: twee borden (7,3 x 3,7 m, onderkant 3,5 m) op een stalen paal langs de kustweg, voor Pine Burger en Moose
//   Lake Lodge, met lampen op de loopbrug.
// Borden en reclameborden rijd je omver (los, registerDestructible); masten en palen zijn vast (hardColliders).
// De draden hangen tussen vaste palen en vallen niet om.
// =========================================================
import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, markMutable } from '../core/scene-setup.js';
import { allRoadNetworks, getClosestNetworkRoad, getDistToRivers, WATER_LEVEL, ringSamples } from './roads.js';
import { TOWN_STREETS, TOWN_BOUNDS, TOWN_PARK_ZONES, TOWN_ELEV, PAVE_Y, STREET_HW, SIGNAL_JUNCTIONS, signalApproaches, signalMastSpots } from './town-plan.js';
import { getTerrainHeight } from './terrain.js';
import { getCoastDist } from './landscape.js';
import { ruralLots, getLotFlatBoxDist } from './water-lots.js';
import { hardColliders, registerDestructible, destructibles } from '../physics/demolition.js';
import { buildObstacleIndex, ROAD_SIGN_GAP } from './scenery.js';
import { clearPaths, streetLampGlow, addLampHead, LAMP_HEAD_H } from '../places/town-kit.js';
import { signCanvas, signTexture, fitText, fitLines } from '../core/sign-text.js';
import { logoSignTexture } from '../core/logos.js';
import { buildPowerGrid, powerPoles, inTownZone, steelMat } from './power-grid.js';

const INK = '#2a1810';
const SIGN_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };
const ironMat = makeToonMat(0x22262a); // zelfde zwart als de lantaarns
const signalBodyMat = makeToonMat(0x1d1f22);
const stopLineMat = new THREE.MeshBasicMaterial({ color: 0xf4f1ea, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

// ---------------------------------------------------------
// VERKEERSLICHTEN
// ---------------------------------------------------------
export const SIGNAL = {
  mastH: 7.0, armY: 6.4, headH: 1.0, headW: 0.36, // kast 1,0 m, onderkant ~5,2 m (ruim boven de 4,8 m vrije hoogte)
  green: 11, yellow: 3, allRed: 1.5,               // seconden per fase; daarna de andere richting
  walk: 6                                            // voetgangers lopen de eerste 6 s van groen, daarna knipperende hand
};
export const SIGNAL_CYCLE = 2 * (SIGNAL.green + SIGNAL.yellow + SIGNAL.allRed);
export { SIGNAL_JUNCTIONS };
// stopstreep: zo ver voor het midden van het kruispunt (rand van de dwarsstraat + 2,4 m voor de oversteek)
export const STOP_LINE_D = STREET_HW + 2.4;

// fase per as: 'x' = verkeer langs x (Main en Elm Street), 'z' = langs z
export function signalState(j, axis, t = signalClock) {
  const half = SIGNAL.green + SIGNAL.yellow + SIGNAL.allRed;
  let p = (((t + j.offset) % SIGNAL_CYCLE) + SIGNAL_CYCLE) % SIGNAL_CYCLE;
  if (axis === 'z') p = (p + half) % SIGNAL_CYCLE;
  if (p < SIGNAL.green) return 'green';
  if (p < SIGNAL.green + SIGNAL.yellow) return 'yellow';
  return 'red';
}
// voetgangers die evenwijdig aan as `axis` oversteken: lopen bij groen van die as (eerst het poppetje, dan knipperen)
function walkState(j, axis, t) {
  const half = SIGNAL.green + SIGNAL.yellow + SIGNAL.allRed;
  let p = (((t + j.offset) % SIGNAL_CYCLE) + SIGNAL_CYCLE) % SIGNAL_CYCLE;
  if (axis === 'z') p = (p + half) % SIGNAL_CYCLE;
  if (p < SIGNAL.walk) return 'walk';
  if (p < SIGNAL.green + SIGNAL.yellow) return (Math.floor(p * 2) % 2) ? 'hand' : 'off';
  return 'hand';
}
export let signalClock = 0;

// Moet een voertuig op (x, z), rijrichting (fx, fz), stoppen voor een licht? Geeft de afstand (m) van de neus tot de
// stopstreep, of Infinity. halfLen: halve lengte van het voertuig; speed: om bij oranje te beslissen (kan het nog
// rustig stoppen? anders doorrijden).
export function signalStopAhead(x, z, fx, fz, halfLen = 2.6, speed = 0) {
  let best = Infinity;
  for (const j of SIGNAL_JUNCTIONS) {
    const dx = j.x - x;
    const dz = j.z - z;
    if (dx * dx + dz * dz > 60 * 60) continue;
    for (const a of j.approaches || []) {
      if (a.fx * fx + a.fz * fz < 0.85) continue; // rijdt niet in deze richting
      const along = dx * a.fx + dz * a.fz;        // afstand tot het midden van het kruispunt
      const side = dx * a.fz - dz * a.fx;          // + = midden ligt links: de auto rijdt rechts
      if (Math.abs(side) > a.hw) continue;
      const toLine = along - STOP_LINE_D - halfLen;
      if (toLine < -0.6 || toLine > 45) continue;  // al voorbij de streep, of nog ver weg
      const st = signalState(j, a.axis);
      if (st === 'green') continue;
      if (st === 'yellow' && toLine < (speed * speed) / (2 * 3.0)) continue; // te dichtbij om rustig te stoppen
      best = Math.min(best, Math.max(0, toLine));
    }
  }
  return best;
}

const lensOn = { red: 0xff3b26, yellow: 0xffc21c, green: 0x2fe39a };
const lensOff = { red: 0x3d1712, yellow: 0x3f3112, green: 0x12382a };
const walkOn = 0xf4f2ea;
const walkOff = 0x34332e;
const handOn = 0xff8a22;
const handOff = 0x3a2614;
const lensGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.05, 14).rotateX(Math.PI / 2);
const visorGeo = new THREE.BoxGeometry(0.3, 0.03, 0.2);

function iconTexture(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#000';
  x.fillRect(0, 0, 128, 128);
  x.fillStyle = '#fff';
  if (kind === 'hand') {
    x.beginPath();
    x.roundRect(36, 52, 56, 56, 12);
    x.fill();
    [[38, 20], [52, 14], [66, 14], [80, 20]].forEach(([fx, fy]) => { x.beginPath(); x.roundRect(fx, fy, 11, 48, 5); x.fill(); });
    x.beginPath();
    x.roundRect(86, 58, 14, 36, 6);
    x.fill();
  } else {
    x.beginPath();
    x.arc(66, 22, 11, 0, Math.PI * 2);
    x.fill();
    x.lineCap = 'round';
    x.strokeStyle = '#fff';
    x.lineWidth = 15;
    const seg = (a, b, cc, d) => { x.beginPath(); x.moveTo(a, b); x.lineTo(cc, d); x.stroke(); };
    seg(64, 40, 58, 74); // romp
    seg(58, 74, 40, 104); seg(58, 74, 76, 104); // benen
    seg(62, 46, 44, 64); seg(62, 46, 82, 60); // armen
  }
  return signTexture(c);
}
let handTex = null;
let walkTex = null;

function bladeTexture(name) {
  const W = 2.2;
  const H = 0.46;
  const c = signCanvas(W, H, 512);
  const x = c.getContext('2d');
  x.fillStyle = '#1f6b3a';
  x.fillRect(0, 0, c.width, c.height);
  const lw = Math.round(c.height * 0.07);
  x.strokeStyle = '#fff';
  x.lineWidth = lw;
  x.strokeRect(lw, lw, c.width - lw * 2, c.height - lw * 2);
  x.fillStyle = '#fff';
  const text = name.replace('Street', 'St').replace('Avenue', 'Ave').toUpperCase();
  fitText(x, text, c.width / 2, c.height / 2, c.width - lw * 4, c.height - lw * 4, { weight: 800 });
  return signTexture(c, 4);
}
const bladeTex = new Map();

// Eén licht (kast met drie lenzen) met hangstuk; de lenzen kijken naar lokaal +z
function signalHead(mats, axis) {
  const head = new THREE.Group();
  head.add(createOutlinedMesh(new THREE.BoxGeometry(SIGNAL.headW, SIGNAL.headH, 0.26), signalBodyMat, 0.018, true));
  const plate = createOutlinedMesh(new THREE.BoxGeometry(0.62, SIGNAL.headH + 0.22, 0.03), signalBodyMat, 0.012, false);
  plate.position.z = -0.12;
  head.add(plate);
  const hang = createOutlinedMesh(new THREE.BoxGeometry(0.08, 0.14, 0.08), ironMat, 0.008, false);
  hang.position.y = SIGNAL.headH / 2 + 0.07;
  head.add(hang);
  ['red', 'yellow', 'green'].forEach((col, i) => {
    const lens = new THREE.Mesh(lensGeo, mats[axis][col]);
    lens.position.set(0, 0.31 - i * 0.31, 0.14);
    head.add(lens);
    const visor = new THREE.Mesh(visorGeo, signalBodyMat);
    visor.position.set(0, 0.31 - i * 0.31 + 0.14, 0.22);
    head.add(visor);
  });
  return head;
}

// Arm vanaf de mast langs lokaal -x (lengte len) met één licht op afstand d, en het straatnaambord (beide kanten).
// Geeft een groep die om de mast gedraaid kan worden.
function signalArm(len, d, mats, axis, bladeName, flipHead = false) {
  const g = new THREE.Group();
  const arm = createOutlinedMesh(new THREE.CylinderGeometry(0.055, 0.085, len, 8).rotateZ(Math.PI / 2), ironMat, 0.014, true);
  arm.position.set(-len / 2, SIGNAL.armY, 0);
  g.add(arm);
  const head = signalHead(mats, axis);
  head.position.set(-d, SIGNAL.armY - 0.08 - SIGNAL.headH / 2, 0);
  if (flipHead) head.rotation.y = Math.PI;
  g.add(head);
  if (bladeName) {
    if (!bladeTex.has(bladeName)) bladeTex.set(bladeName, new THREE.MeshBasicMaterial({ map: bladeTexture(bladeName), ...SIGN_OPTS }));
    const bm = bladeTex.get(bladeName);
    const bx = -Math.min(1.75, Math.max(1.4, d - 1.6));
    const blade = createOutlinedMesh(new THREE.BoxGeometry(2.2, 0.46, 0.04), bladeBoxMat, 0.012, false);
    blade.position.set(bx, BLADE_Y, 0);
    g.add(blade);
    [1, -1].forEach((sd) => {
      const face = new THREE.Mesh(bladeFaceGeo, bm);
      face.position.set(bx, BLADE_Y, sd * 0.024);
      if (sd < 0) face.rotation.y = Math.PI;
      g.add(face);
    });
  }
  return g;
}
const bladeBoxMat = makeToonMat(0x1f6b3a);
const BLADE_Y = SIGNAL.armY - 0.36; // het straatnaambord hangt onder de arm
const bladeFaceGeo = new THREE.PlaneGeometry(2.16, 0.42);

// Mast op de hoek voorbij het kruispunt rechts van aanrijrichting a. Arm 1 hangt één licht boven de rijstrook van a.
// Is er een tweede richting b waarvoor deze hoek de verre linkerhoek is (b rijdt in de richting rechts van a), dan
// krijgt de mast een tweede, langere arm over de hele dwarsstraat met het licht boven de rijstrook van b. Zo staan er
// twee masten per kruising op schuin tegenover elkaar liggende hoeken (zoals in Amerikaanse stadjes).
// lokaal: +z = naar de bestuurder van a toe (-f), +x = rechts van die bestuurder.
function buildSignalMast(a, b, along, mats) {
  const g = new THREE.Group();
  const base = createOutlinedMesh(new THREE.CylinderGeometry(0.3, 0.34, 0.3, 10), ironMat, 0.016, false);
  base.position.y = 0.15;
  g.add(base);
  const pole = createOutlinedMesh(new THREE.CylinderGeometry(0.1, 0.14, SIGNAL.mastH, 10), ironMat, 0.02, true);
  pole.position.y = SIGNAL.mastH / 2;
  g.add(pole);
  const cap = createOutlinedMesh(new THREE.SphereGeometry(0.12, 8, 6), ironMat, 0.012, false);
  cap.position.y = SIGNAL.mastH;
  g.add(cap);
  // arm 1: tot de middenlijn van de straat van a, het licht midden boven de rijstrook
  const reach = a.hw + 0.9;
  g.add(signalArm(reach, reach - a.hw / 2, mats, a.axis, a.crossName));
  // arm 2 (lokaal +z, naar de bestuurder van a toe): over de dwarsstraat tot boven de rijstrook van b
  if (b) {
    const d2 = along + b.hw / 2;
    // de arm wijst naar lokaal +z; het licht draait om en kijkt naar lokaal -x (de bestuurder van b komt van die kant)
    const arm2 = signalArm(d2 + 0.6, d2, mats, b.axis, b.crossName, true);
    arm2.rotation.y = Math.PI / 2; // even hoog als arm 1
    g.add(arm2);
  }
  // de straatlamp van de hoek zit aan de mast: de lantaarnkop van het eiland op een korte beugel naar de stoephoek
  // (schuin van beide straten af), op de hoogte van de gewone lantaarns
  const lampY = 4.3 - LAMP_HEAD_H;
  const lx = 0.55;
  const lz = -0.55;
  const bracket = createOutlinedMesh(new THREE.CylinderGeometry(0.035, 0.035, 0.85, 6).rotateZ(Math.PI / 2), ironMat, 0.01, false);
  bracket.rotation.y = Math.atan2(-lz, lx);
  bracket.position.set(lx / 2, lampY - 0.05, lz / 2);
  g.add(bracket);
  const lamp = new THREE.Group();
  addLampHead(lamp, 0, lampY);
  lamp.position.set(lx, 0, lz);
  g.add(lamp);
  // voetgangerslichten op de mast: naar de overkant van de eigen straat en naar de overkant van de dwarsstraat
  const other = a.axis === 'x' ? 'z' : 'x';
  [[-Math.PI / 2, other], [0, a.axis]].forEach(([ry, ax]) => {
    const ped = new THREE.Group();
    ped.add(createOutlinedMesh(new THREE.BoxGeometry(0.34, 0.66, 0.22), signalBodyMat, 0.014, false));
    const hand = new THREE.Mesh(pedIconGeo, mats.ped[ax].hand);
    hand.position.set(0, 0.15, 0.112);
    ped.add(hand);
    const walk = new THREE.Mesh(pedIconGeo, mats.ped[ax].walk);
    walk.position.set(0, -0.15, 0.112);
    ped.add(walk);
    ped.rotation.y = ry;
    ped.position.set(Math.sin(ry) * 0.24, 2.75, Math.cos(ry) * 0.24);
    g.add(ped);
  });
  g.rotation.y = Math.atan2(-a.fx, -a.fz);
  return g;
}
const pedIconGeo = new THREE.PlaneGeometry(0.26, 0.26);

function buildSignals(idx) {
  handTex = iconTexture('hand');
  walkTex = iconTexture('walk');
  const lineGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  // één set lampmaterialen voor alle kruisingen (ze lopen in de pas)
  const mats = { ped: {} };
  for (const ax of ['x', 'z']) {
    mats[ax] = {};
    for (const col of ['red', 'yellow', 'green']) mats[ax][col] = markMutable(new THREE.MeshBasicMaterial({ color: lensOff[col] }));
    mats.ped[ax] = {
      hand: markMutable(new THREE.MeshBasicMaterial({ color: handOff, map: handTex })),
      walk: markMutable(new THREE.MeshBasicMaterial({ color: walkOff, map: walkTex }))
    };
  }
  signalMats = mats;
  for (const j of SIGNAL_JUNCTIONS) {
    j.approaches = signalApproaches(j);
    j.masts = [];
    j.heads = 0;
  }
  // de masten staan op de plek van de hoeklantaarns (die zet Downtown daar niet neer; de mast draagt de lamp)
  for (const m of signalMastSpots()) {
    const { j, a, b } = m;
    const g = buildSignalMast(a, b, m.along, mats);
    g.position.set(m.x, PAVE_Y, m.z);
    scene.add(g);
    hardColliders.push({ x: m.x, z: m.z, r: 0.3, fixed: true });
    j.masts.push({ x: m.x, z: m.z, axis: a.axis, fx: a.fx, fz: a.fz, arms: b ? 2 : 1 });
    j.heads += b ? 2 : 1;
  }
  for (const j of SIGNAL_JUNCTIONS) {
    // stopstreep over de eigen rijstrook, per aanrijrichting
    for (const a of j.approaches) {
      const rx = -a.fz;
      const rz = a.fx;
      const line = new THREE.Mesh(lineGeo, stopLineMat);
      const cx = j.x - a.fx * (STOP_LINE_D + 0.25) + rx * (a.hw / 2);
      const cz = j.z - a.fz * (STOP_LINE_D + 0.25) + rz * (a.hw / 2);
      line.scale.set(a.axis === 'x' ? 0.45 : a.hw - 0.3, 1, a.axis === 'x' ? a.hw - 0.3 : 0.45);
      line.position.set(cx, TOWN_ELEV + 0.03, cz);
      scene.add(line);
    }
  }
  updateSignalLamps();
}
let signalMats = null;

function updateSignalLamps() {
  const m = signalMats;
  if (!m) return;
  const j = SIGNAL_JUNCTIONS[0]; // alle kruisingen lopen in de pas
  for (const ax of ['x', 'z']) {
    const st = signalState(j, ax);
    for (const col of ['red', 'yellow', 'green']) m[ax][col].color.setHex(st === col ? lensOn[col] : lensOff[col]);
    const w = walkState(j, ax, signalClock);
    m.ped[ax].walk.color.setHex(w === 'walk' ? walkOn : walkOff);
    m.ped[ax].hand.color.setHex(w === 'hand' ? handOn : handOff);
  }
}

// ---------------------------------------------------------
// ELEKTRICITEITSPALEN EN DRADEN: één net vanuit het onderstation (world/power-grid.js)
// ---------------------------------------------------------
export { POLE, powerPoles, powerSpans, serviceDrops, powerCustomers, powerGaps, inTownZone, nearRedBridge } from './power-grid.js';
const isTownStreet = (id) => TOWN_STREETS.some((s) => s.id === id);

// ---------------------------------------------------------
// VERKEERSBORDEN
// ---------------------------------------------------------
export const trafficSigns = []; // { type, x, z, road } (voor de test)
function regTexture(type, value) {
  const c = document.createElement('canvas');
  const x = c.getContext('2d');
  if (type === 'stop' || type === 'yield') {
    c.width = c.height = 256;
    if (type === 'stop') {
      // CircleGeometry met 8 segmenten: de uv's vullen het vierkant; teken dezelfde achthoek
      const oct = (r) => { x.beginPath(); for (let k = 0; k < 8; k++) { const ang = Math.PI / 8 + (k * Math.PI) / 4; x.lineTo(128 + Math.cos(ang) * r, 128 + Math.sin(ang) * r); } x.closePath(); };
      x.fillStyle = '#ffffff';
      oct(128);
      x.fill();
      x.fillStyle = '#c8202a';
      oct(116);
      x.fill();
      x.fillStyle = '#ffffff';
      fitText(x, 'STOP', 128, 128, 214, 92);
    } else {
      // driehoek met de punt omlaag
      const tri = (inset) => { x.beginPath(); x.moveTo(128, 256 - inset * 2); x.lineTo(128 + Math.cos(Math.PI / 6) * (128 - inset), 64 + inset); x.lineTo(128 - Math.cos(Math.PI / 6) * (128 - inset), 64 + inset); x.closePath(); };
      x.fillStyle = '#c8202a';
      tri(0);
      x.fill();
      x.fillStyle = '#ffffff';
      tri(30);
      x.fill();
      x.fillStyle = '#c8202a';
      fitText(x, 'YIELD', 128, 114, 164, 76, { role: 'sub', weight: 800 });
    }
  } else if (type === 'warn' || type === 'ped' || type === 'school') {
    c.width = c.height = 256;
    const fill = type === 'warn' ? '#f2c84b' : '#c6e04a'; // geel waarschuwen, geelgroen voor school en voetgangers
    const shape = (i) => {
      x.beginPath();
      if (type === 'school') { x.moveTo(128, i); x.lineTo(256 - i, 96 + i * 0.4); x.lineTo(256 - i, 256 - i); x.lineTo(i, 256 - i); x.lineTo(i, 96 + i * 0.4); }
      else { x.moveTo(128, i); x.lineTo(256 - i, 128); x.lineTo(128, 256 - i); x.lineTo(i, 128); }
      x.closePath();
    };
    x.clearRect(0, 0, 256, 256);
    x.fillStyle = '#111';
    shape(2);
    x.fill();
    x.fillStyle = fill;
    shape(14);
    x.fill();
    x.fillStyle = '#111';
    x.strokeStyle = '#111';
    x.lineCap = 'round';
    x.lineJoin = 'round';
    if (value === 'curveL' || value === 'curveR') {
      // pijl die rechtdoor omhoog gaat en dan afbuigt
      x.save();
      if (value === 'curveL') { x.translate(256, 0); x.scale(-1, 1); }
      x.lineWidth = 26;
      x.beginPath(); x.moveTo(108, 196); x.lineTo(108, 128); x.quadraticCurveTo(108, 92, 146, 92); x.lineTo(150, 92); x.stroke();
      x.beginPath(); x.moveTo(146, 58); x.lineTo(188, 92); x.lineTo(146, 126); x.closePath(); x.fill();
      x.restore();
    } else if (value === 'deer') {
      // springend hert (silhouet)
      x.beginPath();
      x.moveTo(70, 168); x.lineTo(92, 140); x.quadraticCurveTo(120, 124, 156, 128); x.lineTo(170, 104); x.lineTo(166, 86);
      x.lineTo(176, 90); x.lineTo(182, 78); x.lineTo(186, 92); x.lineTo(196, 96); x.lineTo(188, 108); x.lineTo(176, 112);
      x.lineTo(170, 136); x.lineTo(194, 168); x.lineTo(184, 172); x.lineTo(160, 148); x.lineTo(122, 150); x.lineTo(98, 176);
      x.lineTo(88, 172); x.lineTo(100, 152); x.lineTo(82, 172); x.closePath(); x.fill();
      x.lineWidth = 5;
      x.beginPath(); x.moveTo(176, 84); x.lineTo(170, 62); x.moveTo(172, 72); x.lineTo(160, 64); x.moveTo(184, 82); x.lineTo(194, 62); x.stroke();
    } else if (value === 'deadend') {
      fitLines(x, ['DEAD', 'END'], 56, 76, 144, 104, [0.5, 0.5], [{ role: 'mark' }, { role: 'mark' }]);
    } else if (type === 'ped' || type === 'school') {
      // lopende figuur (school: twee)
      const walker = (cx, cy, s) => {
        x.beginPath(); x.arc(cx, cy - 46 * s, 13 * s, 0, Math.PI * 2); x.fill();
        x.lineWidth = 15 * s;
        x.beginPath(); x.moveTo(cx, cy - 30 * s); x.lineTo(cx - 4 * s, cy + 12 * s); x.lineTo(cx - 22 * s, cy + 50 * s);
        x.moveTo(cx - 4 * s, cy + 12 * s); x.lineTo(cx + 16 * s, cy + 50 * s);
        x.moveTo(cx - 2 * s, cy - 18 * s); x.lineTo(cx - 24 * s, cy + 4 * s); x.moveTo(cx - 2 * s, cy - 18 * s); x.lineTo(cx + 22 * s, cy);
        x.stroke();
      };
      if (type === 'school') { walker(102, 166, 0.95); walker(158, 172, 0.8); } else walker(128, 140, 1.05);
    }
  } else {
    // in de verhouding van het bord (0,61 x 0,76 m); SPEED LIMIT op de kleinste leesbare maat (0,1 m), het getal groot
    const sc = signCanvas(REG_SIGN.speed.w, REG_SIGN.speed.h, 256);
    c.width = sc.width;
    c.height = sc.height;
    const W = c.width;
    const H = c.height;
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, W, H);
    x.strokeStyle = '#111';
    x.lineWidth = 7;
    x.strokeRect(8, 8, W - 16, H - 16);
    x.fillStyle = '#111';
    fitLines(x, ['SPEED', 'LIMIT', String(value)], 12, 12, W - 24, H - 24, [0.27, 0.27, 0.46],
      [{ role: 'sub', weight: 700 }, { role: 'sub', weight: 700 }, { role: 'mark' }]);
  }
  return signTexture(c, 4);
}
const regMats = new Map();
function regMat(type, value) {
  const k = `${type}${value || ''}`;
  if (!regMats.has(k)) regMats.set(k, new THREE.MeshBasicMaterial({ map: regTexture(type, value), ...SIGN_OPTS, alphaTest: type === 'school' ? 0.5 : 0 }));
  return regMats.get(k);
}
const signBackMat = makeToonMat(0xb9bdc2);
export const REG_SIGN = { stop: { w: 0.76, h: 0.76 }, yield: { w: 0.92, h: 0.8 }, speed: { w: 0.61, h: 0.76 }, warn: { w: 1.07, h: 1.07 }, ped: { w: 1.07, h: 1.07 }, school: { w: 0.76, h: 0.76 }, bottom: 2.1 };
const SIGN_LABEL = { stop: 'Stop sign', yield: 'Yield sign', speed: 'Speed limit sign', warn: 'Warning sign', ped: 'Pedestrian sign', school: 'School sign' };
function buildRegSign(type, value, x, y, z, yaw) {
  const g = new THREE.Group();
  const dim = REG_SIGN[type];
  const cy = REG_SIGN.bottom + dim.h / 2;
  const post = createOutlinedMesh(new THREE.CylinderGeometry(0.045, 0.045, cy + 0.2, 6), steelMat, 0.014, false);
  post.position.set(0, (cy + 0.2) / 2, -0.05);
  g.add(post);
  let backGeo;
  let faceGeo;
  if (type === 'stop') {
    const r = dim.w / 2 / Math.cos(Math.PI / 8);
    backGeo = new THREE.CylinderGeometry(r, r, 0.03, 8).rotateX(Math.PI / 2).rotateZ(Math.PI / 8);
    faceGeo = new THREE.CircleGeometry(r * 0.995, 8, Math.PI / 8);
  } else if (type === 'yield') {
    const r = dim.w / 2 / Math.cos(Math.PI / 6);
    backGeo = new THREE.CylinderGeometry(r, r, 0.03, 3).rotateX(Math.PI / 2).rotateZ(-Math.PI / 2);
    faceGeo = new THREE.CircleGeometry(r * 0.995, 3, -Math.PI / 2);
  } else if (type === 'warn' || type === 'ped') {
    // ruit (vierkant op zijn punt); de textuur vult het vierkant
    const side = dim.w / Math.SQRT2;
    backGeo = new THREE.BoxGeometry(side, side, 0.03).rotateZ(Math.PI / 4);
    faceGeo = new THREE.CircleGeometry((dim.w / 2) * 0.995, 4);
  } else if (type === 'school') {
    // vijfhoek: rechthoek met een punt erop
    const sh = new THREE.Shape();
    const w = dim.w / 2;
    const h = dim.h / 2;
    sh.moveTo(0, h); sh.lineTo(w, h - dim.h * 0.375); sh.lineTo(w, -h); sh.lineTo(-w, -h); sh.lineTo(-w, h - dim.h * 0.375); sh.closePath();
    backGeo = new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false }).translate(0, 0, -0.015);
    faceGeo = new THREE.PlaneGeometry(dim.w * 0.995, dim.h * 0.995);
  } else {
    backGeo = new THREE.BoxGeometry(dim.w, dim.h, 0.03);
    faceGeo = new THREE.PlaneGeometry(dim.w * 0.995, dim.h * 0.995);
  }
  const back = createOutlinedMesh(backGeo, signBackMat, 0.014, false);
  back.position.y = cy;
  g.add(back);
  const face = new THREE.Mesh(faceGeo, regMat(type, value));
  face.position.set(0, cy, 0.017);
  g.add(face);
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  scene.add(g);
  registerDestructible(g, x, y, z, 0.4, 'small', 8, SIGN_LABEL[type]);
  clearPaths.push({ x, z, r: 2.2 });
}

// bord rechts van het verkeer dat in richting (fx, fz) rijdt over weg-sample s, `back` m vóór dat punt
function placeRegSign(idx, type, value, s, fx, fz, back, roadId, town = false) {
  const rx = -fz;
  const rz = fx;
  const dist = s.halfWidth + ROAD_SIGN_GAP + 0.45;
  for (const d of [0, 1.5, -1.5, 3, -3, 4.5, 6, 7.5]) {
    const x = s.x - fx * (back + d) + rx * dist;
    const z = s.z - fz * (back + d) + rz * dist;
    if (inTownZone(x, z) && value !== 25 && !town) continue;
    const rs = getClosestNetworkRoad(x, z);
    if (rs.marginDist < ROAD_SIGN_GAP - 0.2 || rs.marginDist > ROAD_SIGN_GAP + 1.8) continue; // in een bocht niet van de weg af
    if (idx.onRoadOrDriveway(x, z, ROAD_SIGN_GAP - 0.2, 0.6)) continue;
    const y = getTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.3) continue;
    const near = idx.near(x, z, 1.5);
    if ([0.5, 1.5, 2.4].some((h) => idx.hits(x, y + h, z, near) || idx.hits(x + 0.3 * fz, y + h, z - 0.3 * fx, near))) continue;
    if (trafficSigns.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 2.5 * 2.5) || powerPoles.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 2.5 * 2.5)) continue;
    buildRegSign(type, value, x, y, z, Math.atan2(-fx, -fz));
    trafficSigns.push({ type, value, x, z, road: roadId });
    return true;
  }
  return false;
}

function buildTrafficSigns(idx) {
  const nets = allRoadNetworks;
  const byId = new Map(nets.map((n) => [n.id, n]));
  // 1. waar een landweg (niet in het dorp) op een andere weg uitkomt: STOP, of YIELD bij een schuine aansluiting
  for (const n of nets) {
    if (n.isClosed || isTownStreet(n.id)) continue;
    for (const end of [0, n.samples.length - 1]) {
      const e = n.samples[end];
      if (inTownZone(e.x, e.z)) continue;
      // de weg waar hij op uitkomt: het dichtstbijzijnde punt van een andere weg
      let other = null;
      let od = Infinity;
      for (const m of nets) {
        if (m === n) continue;
        for (let k = 0; k < m.samples.length; k += 2) {
          const q = m.samples[k];
          const d = Math.hypot(q.x - e.x, q.z - e.z);
          if (d < od) { od = d; other = q; }
        }
      }
      if (!other || od > 14) continue;
      // rijrichting naar het eind toe
      const inward = end === 0 ? n.samples[Math.min(8, n.samples.length - 1)] : n.samples[end - 8];
      let fx = e.x - inward.x;
      let fz = e.z - inward.z;
      const fl = Math.hypot(fx, fz) || 1;
      fx /= fl;
      fz /= fl;
      const angle = Math.abs(fx * other.tx + fz * other.tz); // 1 = evenwijdig (invoegen), 0 = haaks
      const type = angle > 0.72 ? 'yield' : 'stop';
      // stoppunt: net voor de rand van de andere weg
      const back = other.halfWidth + 2.6;
      placeRegSign(idx, type, null, e, fx, fz, back, n.id);
      // SPEED LIMIT 45 voor wie de landweg op rijdt (25 m na de aansluiting, aan de andere kant)
      const sIdx = (() => {
        let acc = 0;
        if (end === 0) { for (let i = 1; i < n.samples.length; i++) { acc += Math.hypot(n.samples[i].x - n.samples[i - 1].x, n.samples[i].z - n.samples[i - 1].z); if (acc > 30) return i; } }
        else { for (let i = n.samples.length - 2; i >= 0; i--) { acc += Math.hypot(n.samples[i].x - n.samples[i + 1].x, n.samples[i].z - n.samples[i + 1].z); if (acc > 30) return i; } }
        return -1;
      })();
      if (sIdx > 0) {
        const s = n.samples[sIdx];
        placeRegSign(idx, 'speed', 45, s, -fx, -fz, 0, n.id);
      }
    }
  }
  // 2. de ingangen van Downtown: SPEED LIMIT 25 voor wie het dorp in rijdt (Oak en Maple Street vanaf de meerweg,
  //    Lake Avenue en Cedar Street vanaf de valleiweg)
  const entries = [['oak_st', 'start'], ['maple_st', 'start'], ['lake_ave', 'end'], ['cedar_st', 'end']];
  for (const [id, which] of entries) {
    const n = byId.get(id);
    if (!n) continue;
    const S = n.samples;
    const i = which === 'start' ? Math.min(S.length - 1, 12) : Math.max(0, S.length - 13);
    const s = S[i];
    const dir = which === 'start' ? 1 : -1; // het dorp in
    placeRegSign(idx, 'speed', 25, s, s.tx * dir, s.tz * dir, 0, id);
  }
  // 3. extra 45-borden op de lange wegen (kustweg en meerweg buiten het dorp), om de ~500 m, beide richtingen om en om
  for (const id of ['coast_hwy', 'lake_loop', 'valley_road']) {
    const n = byId.get(id);
    if (!n) continue;
    const S = n.samples;
    let acc = 0;
    let next = 260;
    let flip = 1;
    for (let i = 1; i < S.length; i++) {
      acc += Math.hypot(S[i].x - S[i - 1].x, S[i].z - S[i - 1].z);
      if (acc < next) continue;
      next += 500;
      const s = S[i];
      if (inTownZone(s.x, s.z)) continue;
      // niet vlak bij een kruising
      if (trafficSigns.some((t) => Math.hypot(t.x - s.x, t.z - s.z) < 60)) continue;
      placeRegSign(idx, 'speed', 45, s, s.tx * flip, s.tz * flip, 0, id);
      flip = -flip;
    }
  }
  const arcOf = (S) => { const a = [0]; for (let i = 1; i < S.length; i++) a.push(a[i - 1] + Math.hypot(S[i].x - S[i - 1].x, S[i].z - S[i - 1].z)); return a; };
  const atArc = (S, arc, t) => { let lo = 0; let hi = S.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (arc[m] < t) lo = m + 1; else hi = m; } return lo; };
  // 3b. SPEED LIMIT 45 op de meerweg, 30 m nadat hij de dorpszone verlaat (beide richtingen)
  {
    const n = byId.get('lake_loop');
    const S = n ? n.samples : [];
    for (let i = 1; i < S.length; i++) {
      const a = inTownZone(S[i - 1].x, S[i - 1].z);
      const b = inTownZone(S[i].x, S[i].z);
      if (a === b) continue;
      const dir = a ? 1 : -1; // de richting het dorp uit
      const j = (i + dir * 36 + S.length) % S.length;
      placeRegSign(idx, 'speed', 45, S[j], S[j].tx * dir, S[j].tz * dir, 0, 'lake_loop');
    }
  }

  // 4. Downtown: STOP op de kruisingen zonder verkeerslicht. Een dorpsstraat die op een andere dorpsstraat uitkomt: STOP
  //    in alle richtingen (zonder onderbord: alle borden op ware grootte); op de meerweg of de valleiweg: STOP voor de dorpsstraat
  const townIds = new Set([...TOWN_STREETS.map((t) => t.id)]);
  const through = new Set(['lake_loop', 'valley_road']);
  const done = [];
  for (const n of nets) {
    if (!townIds.has(n.id)) continue;
    const S = n.samples;
    for (const end of [0, S.length - 1]) {
      const e = S[end];
      if (SIGNAL_JUNCTIONS.some((j) => Math.hypot(j.x - e.x, j.z - e.z) < 16)) continue;
      // de straat waar hij op uitkomt, en of die daar doorloopt (geen hoek)
      let best = null;
      for (const m of nets) {
        if (m === n || !(townIds.has(m.id) || through.has(m.id))) continue;
        m.samples.forEach((q, k) => { const d = Math.hypot(q.x - e.x, q.z - e.z); if (!best || d < best.d) best = { m, k, d, q }; });
      }
      if (!best || best.d > best.q.halfWidth + 3) continue;
      const M = best.m.samples;
      const arcM = arcOf(M);
      const runsOn = best.m.isClosed || (arcM[best.k] > 10 && arcM[M.length - 1] - arcM[best.k] > 10);
      if (!runsOn) continue; // een hoek (beide straten houden op): geen kruising
      if (done.some((d) => Math.hypot(d.x - best.q.x, d.z - best.q.z) < 10)) continue;
      done.push({ x: best.q.x, z: best.q.z });
      const inward = end === 0 ? S[Math.min(8, S.length - 1)] : S[end - 8];
      let fx = e.x - inward.x;
      let fz = e.z - inward.z;
      const fl = Math.hypot(fx, fz) || 1;
      fx /= fl;
      fz /= fl;
      const allWay = townIds.has(best.m.id);
      placeRegSign(idx, 'stop', allWay ? 'allway' : null, e, fx, fz, best.q.halfWidth + 2.6, n.id, true); // 'allway' alleen voor de test
      if (allWay) {
        for (const dir of [1, -1]) placeRegSign(idx, 'stop', 'allway', best.q, best.q.tx * dir, best.q.tz * dir, e.halfWidth + 2.6, best.m.id, true);
      }
    }
  }

  // 5. Bochtborden: vóór een scherpe bocht (straal onder ~35 m) op de landwegen, voor beide richtingen
  for (const n of nets) {
    if (townIds.has(n.id)) continue;
    const S = n.samples;
    const arc = arcOf(S);
    const total = arc[arc.length - 1];
    const curves = [];
    for (let t = 15; t < total - 15; t += 3) {
      const a = S[atArc(S, arc, t - 15)];
      const b = S[atArc(S, arc, t + 15)];
      const turn = Math.abs(Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz));
      if (turn < 0.85) continue; // ~49 graden op 30 m
      const last = curves[curves.length - 1];
      if (last && t - last.t1 < 25) last.t1 = t; else curves.push({ t0: t, t1: t });
    }
    for (const c of curves) {
      for (const dir of [1, -1]) {
        const tSign = dir === 1 ? c.t0 - 15 - 40 : c.t1 + 15 + 40;
        if (tSign < 5 || tSign > total - 5) continue;
        const s = S[atArc(S, arc, tSign)];
        if (inTownZone(s.x, s.z) || trafficSigns.some((q) => Math.hypot(q.x - s.x, q.z - s.z) < 20)) continue;
        const fx = s.tx * dir;
        const fz = s.tz * dir;
        // links of rechts: de richting na de bocht ten opzichte van rechts van het verkeer (-fz, fx)
        const after = S[atArc(S, arc, dir === 1 ? c.t1 + 15 : c.t0 - 15)];
        const right = (after.tx * dir) * -fz + (after.tz * dir) * fx > 0;
        placeRegSign(idx, 'warn', right ? 'curveR' : 'curveL', s, fx, fz, 0, n.id);
      }
    }
  }

  // 6. Herten: op de drie wegen met het dichtste bos, op de dichtste plek, voor beide richtingen
  {
    const trees = destructibles.filter((d) => d.kind === 'tree');
    const cand = [];
    for (const n of nets) {
      if (townIds.has(n.id)) continue;
      const S = n.samples;
      let best = null;
      for (let i = 20; i < S.length - 20; i += 12) {
        const s = S[i];
        if (inTownZone(s.x, s.z)) continue;
        let c = 0;
        for (const t of trees) if (Math.abs(t.x - s.x) < 25 && Math.abs(t.z - s.z) < 25) c++;
        if (!best || c > best.c) best = { c, i, n };
      }
      if (best && best.c >= 25) cand.push(best);
    }
    cand.sort((a, b) => b.c - a.c);
    for (const b of cand.slice(0, 3)) {
      const S = b.n.samples;
      for (const dir of [1, -1]) {
        const s = S[Math.max(0, Math.min(S.length - 1, b.i - dir * 10))];
        if (trafficSigns.some((q) => Math.hypot(q.x - s.x, q.z - s.z) < 20)) continue;
        placeRegSign(idx, 'warn', 'deer', s, s.tx * dir, s.tz * dir, 0, b.n.id);
      }
    }
  }

  // 7. SCHOOL op de South Link, ~70 m vóór de school in beide richtingen
  {
    const lot = ruralLots.find((l) => l.type === 'school');
    const S = lot ? lot.netSamples : [];
    if (S.length) {
      const arc = arcOf(S);
      let k0 = 0;
      S.forEach((q, k) => { if (Math.hypot(q.x - lot.roadX, q.z - lot.roadZ) < Math.hypot(S[k0].x - lot.roadX, S[k0].z - lot.roadZ)) k0 = k; });
      for (const dir of [1, -1]) {
        const t = arc[k0] - dir * 70;
        const s = S[atArc(S, arc, Math.max(4, Math.min(arc[arc.length - 1] - 4, t)))];
        placeRegSign(idx, 'school', null, s, s.tx * dir, s.tz * dir, 0, s.roadId || 'south_link', true);
      }
    }
  }

  // 8. voetgangers bij de twee zebrapaden op de as van het plein (over de meerweg en over Main Street), beide richtingen
  for (const id of ['lake_loop', 'main_st']) {
    const n = byId.get(id);
    if (!n) continue;
    const S = n.samples.filter((q) => id !== 'lake_loop' || q.z > 60);
    const s = S.reduce((m, q) => (Math.abs(q.x) < Math.abs(m.x) ? q : m));
    for (const dir of [1, -1]) placeRegSign(idx, 'ped', null, s, s.tx * dir, s.tz * dir, 3.2, id, true);
  }

  // 9. DEAD END aan het begin van de doodlopende wegen (Hospital Drive, Cape Road), voor wie de weg in rijdt
  for (const id of ['hospital_drive', 'cape_road']) {
    const n = byId.get(id);
    if (!n) continue;
    const S = n.samples;
    // het begin: het eind dat op een andere weg uitkomt
    const nearOther = (e) => Math.min(...nets.filter((m) => m !== n).map((m) => Math.min(...m.samples.filter((_, k) => k % 3 === 0).map((q) => Math.hypot(q.x - e.x, q.z - e.z)))));
    const startAt0 = nearOther(S[0]) < nearOther(S[S.length - 1]);
    const arc = arcOf(S);
    const t = startAt0 ? 24 : arc[arc.length - 1] - 24;
    const s = S[atArc(S, arc, t)];
    const dir = startAt0 ? 1 : -1;
    placeRegSign(idx, 'warn', 'deadend', s, s.tx * dir, s.tz * dir, 0, id);
  }
}

// ---------------------------------------------------------
// REKLAMEBORDEN LANGS DE KUSTWEG
// ---------------------------------------------------------
export const BILLBOARD = { w: 7.3, h: 3.7, bottom: 3.5 };
export const billboards = []; // { brand, x, z }
function buildBillboard(brand, x, y, z, yaw) {
  const g = new THREE.Group();
  const { w, h, bottom } = BILLBOARD;
  const pole = createOutlinedMesh(new THREE.CylinderGeometry(0.26, 0.32, bottom + h * 0.5, 10), steelMat, 0.02, true);
  pole.position.set(0, (bottom + h * 0.5) / 2, -0.55);
  g.add(pole);
  // vakwerk achter het bord en het bord zelf
  const frame = createOutlinedMesh(new THREE.BoxGeometry(w * 0.86, 0.16, 0.16), steelMat, 0.012, false);
  frame.position.set(0, bottom + h * 0.5, -0.4);
  g.add(frame);
  const back = createOutlinedMesh(new THREE.BoxGeometry(w, h, 0.18), steelMat, 0.03, true);
  back.position.set(0, bottom + h / 2, -0.12);
  g.add(back);
  const brands = {
    burger: { bg: '#c62f28', lines: ['PINE BURGER'] },
    lodge: { bg: '#2f4a36', lines: ['MOOSE LAKE LODGE'] }
  };
  const b = brands[brand];
  const tex = logoSignTexture(brand, { lines: b.lines, worldW: w - 0.3, worldH: h - 0.3, bg: b.bg });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.12, h - 0.12), new THREE.MeshBasicMaterial({ map: tex, ...SIGN_OPTS }));
  face.position.set(0, bottom + h / 2, -0.02);
  g.add(face);
  // loopbrug met drie lampen die naar het bord schijnen
  const walk = createOutlinedMesh(new THREE.BoxGeometry(w * 0.9, 0.06, 0.7), steelMat, 0.012, false);
  walk.position.set(0, bottom - 0.12, 0.3);
  g.add(walk);
  [-w / 3, 0, w / 3].forEach((lx) => {
    const armL = createOutlinedMesh(new THREE.BoxGeometry(0.06, 0.06, 0.8), ironMat, 0.008, false);
    armL.position.set(lx, bottom - 0.05, 0.95);
    g.add(armL);
    const lamp = createOutlinedMesh(new THREE.BoxGeometry(0.34, 0.16, 0.22), streetLampGlow, 0.012, false);
    lamp.position.set(lx, bottom + 0.02, 1.3);
    lamp.rotation.x = -0.6;
    g.add(lamp);
  });
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  scene.add(g);
  registerDestructible(g, x, y, z, 0.9, 'small', 60, 'Billboard');
  clearPaths.push({ x, z, r: 7 }, { x: x + Math.sin(yaw) * 6, z: z + Math.cos(yaw) * 6, r: 6 });
  billboards.push({ brand, x, z });
}
function buildBillboards(idx) {
  // doel: een stuk kustweg vóór de plek (rijrichting naar de plek toe), in open land
  const targets = [{ brand: 'burger', lot: 'diner' }, { brand: 'lodge', lot: 'lodge' }];
  const S = ringSamples;
  // alle geschikte plekken langs de kustweg (om de ~10 m, beide richtingen en beide kanten), met hoe open ze zijn
  const trees = (px, pz, r) => destructibles.filter((d) => d.kind === 'tree' && (d.x - px) ** 2 + (d.z - pz) ** 2 < r * r).length;
  const cands = [];
  let acc = 0;
  for (let i = 1; i < S.length; i++) {
    acc += Math.hypot(S[i].x - S[i - 1].x, S[i].z - S[i - 1].z);
    if (acc < 10) continue;
    acc = 0;
    const s = S[i];
    for (const dir of [1, -1]) {
      const fx = s.tx * dir;
      const fz = s.tz * dir;
      for (const sideSign of [1, -1]) {
        const rx = -fz * sideSign;
        const rz = fx * sideSign;
        const off = s.halfWidth + 7.5;
        const x = s.x + rx * off;
        const z = s.z + rz * off;
        if (inTownZone(x, z) || ruralLots.some((l) => getLotFlatBoxDist(x, z, l) < 35 || Math.hypot(l.x - x, l.z - z) < 45)) continue;
        if (getCoastDist(x, z) < 32 || getDistToRivers(x, z) < 12) continue; // niet op het strand of aan het water
        const y = getTerrainHeight(x, z);
        // dwars op de weg, ~30 graden naar het naderende verkeer en iets naar de weg gedraaid
        const faceYaw = Math.atan2(-fx * Math.cos(0.5) - rx * Math.sin(0.5), -fz * Math.cos(0.5) - rz * Math.sin(0.5));
        const ax = Math.cos(faceYaw);
        const az = -Math.sin(faceYaw);
        let free = true;
        for (let k = -4; k <= 4 && free; k++) {
          const px = x + ax * k;
          const pz = z + az * k;
          if (getClosestNetworkRoad(px, pz).marginDist < 3 || idx.onRoadOrDriveway(px, pz, 3, 1)) free = false;
          if (Math.abs(getTerrainHeight(px, pz) - y) > 1.6) free = false;
          const near = idx.near(px, pz, 1.5);
          for (const h of [0.6, 3, 5.5]) if (free && idx.hits(px, getTerrainHeight(px, pz) + h, pz, near)) free = false;
        }
        if (!free || powerPoles.some((p) => Math.hypot(p.x - x, p.z - z) < 9)) continue;
        // geen boom tussen het bord en het naderende verkeer, en niet bij een andere weg of aansluiting
        if ([0.3, 0.6].some((f) => trees(x + (s.x - fx * 25 - x) * f, z + (s.z - fz * 25 - z) * f, 3.5) > 0)) continue;
        if (allRoadNetworks.some((n) => n.id !== 'coast_hwy' && n.samples.some((q, qi) => qi % 3 === 0 && Math.hypot(q.x - x, q.z - z) < 40))) continue;
        cands.push({ x, y, z, faceYaw, open: trees(x, z, 18) });
      }
    }
  }
  // per merk de meest open plek, met een voorkeur voor dicht bij de zaak; de twee borden ver uit elkaar
  for (const t of targets) {
    const lot = ruralLots.find((l) => l.type === t.lot);
    if (!lot) continue;
    let best = null;
    for (const c of cands) {
      if (billboards.some((b) => Math.hypot(b.x - c.x, b.z - c.z) < 300)) continue;
      const score = c.open * 30 + Math.hypot(c.x - lot.x, c.z - lot.z) / 10;
      if (!best || score < best.score) best = { ...c, score };
    }
    if (best) buildBillboard(t.brand, best.x, best.y, best.z, best.faceYaw);
  }
}

// ---------------------------------------------------------
// OPBOUWEN EN BIJWERKEN
// ---------------------------------------------------------
// Na de wegwijzers en brandkranen (main.js), vóór het opruimen van wild bos: palen en borden staan vrij van alles
export function buildStreetFurniture() {
  const idx = buildObstacleIndex();
  buildSignals(idx);
  buildPowerGrid(idx);
  buildTrafficSigns(idx);
  buildBillboards(idx);
  // wilde bomen die al in een paal of bord staan, worden door purgeObstructingWildProps weggehaald (clearPaths)
}

let lampTick = 0;
export function updateStreetFurniture(dt) {
  signalClock += dt;
  if ((lampTick += dt) > 0.1) { lampTick = 0; updateSignalLamps(); }
}
// voor tests en de studio: de klok op een vaste tijd zetten
export function setSignalClock(t) { signalClock = t; updateSignalLamps(); }
