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
import { TOWN_STREETS, TOWN_BOUNDS, TOWN_PARK_ZONES, TOWN_ELEV, PAVE_Y, STREET_X, STREET_Z, STREET_HW, N_EDGE } from './town-plan.js';
import { getTerrainHeight } from './terrain.js';
import { getIslandPolar, getCoastRadius } from './landscape.js';
import { ruralLots, getLotFlatBoxDist } from './water-lots.js';
import { hardColliders, registerDestructible, destructibles } from '../physics/demolition.js';
import { buildObstacleIndex, ROAD_SIGN_GAP } from './scenery.js';
import { clearPaths, streetLampGlow } from '../places/town-kit.js';
import { signCanvas, signTexture, fitText, fitLines } from '../core/sign-text.js';
import { logoSignTexture } from '../core/logos.js';
import { tileOutlines, TILE } from '../core/merge-static.js';

const INK = '#2a1810';
const SIGN_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };
const ironMat = makeToonMat(0x22262a); // zelfde zwart als de lantaarns
const signalBodyMat = makeToonMat(0x1d1f22);
const steelMat = makeToonMat(0x8b9096); // gegalvaniseerde paaltjes en de reclamepaal
const woodMat = makeToonMat(0x6b4a2e); // houten elektriciteitspaal
const armWoodMat = makeToonMat(0x7a5634);
const insulatorMat = makeToonMat(0x9cc4ad); // groen glas
const transformerMat = makeToonMat(0x9aa1a6);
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
// De vier kruisingen met lichten (Main Street loopt van Oak tot de bocht bij Cedar: twee echte kruisingen; de andere
// twee liggen aan Elm Street, waar het verkeer van de valleiweg het dorp in komt)
export const SIGNAL_JUNCTIONS = [
  { id: 'main_oak', x: STREET_X.oak, z: STREET_Z.main, offset: 0 },
  { id: 'main_maple', x: STREET_X.maple, z: STREET_Z.main, offset: 0 },
  { id: 'elm_lake', x: STREET_X.lake, z: STREET_Z.elm, offset: 0 },
  { id: 'elm_cedar', x: STREET_X.cedar, z: STREET_Z.elm, offset: 0 }
];
// Alle kruisingen lopen in de pas (een groene golf zoals in een klein stadje); zo delen ze één set lampmaterialen.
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

// aanrijrichtingen per kruispunt uit het stratenplan: een arm waar een straat > 5 m voorbij het kruispunt doorloopt
const zOf = (v) => (v === 'lake' ? N_EDGE - 20 : v === 'valley' ? 200 : v);
function approachesOf(j) {
  const out = [];
  for (const st of TOWN_STREETS) {
    if (st.axis === 'z' && Math.abs(st.x - j.x) < 0.5) {
      const z0 = Math.min(zOf(st.from), zOf(st.to));
      const z1 = Math.max(zOf(st.from), zOf(st.to));
      if (z0 < j.z - 5 && z1 >= j.z) out.push({ fx: 0, fz: 1, axis: 'z', hw: st.hw, street: st }); // van het noorden
      if (z1 > j.z + 5 && z0 <= j.z) out.push({ fx: 0, fz: -1, axis: 'z', hw: st.hw, street: st }); // van het zuiden
    }
    if (st.axis === 'x' && Math.abs(st.z - j.z) < 0.5) {
      if (st.from < j.x - 5 && st.to >= j.x) out.push({ fx: 1, fz: 0, axis: 'x', hw: st.hw, street: st });
      if (st.to > j.x + 5 && st.from <= j.x) out.push({ fx: -1, fz: 0, axis: 'x', hw: st.hw, street: st });
    }
  }
  // naam van de dwarsstraat (voor het bord op de arm)
  out.forEach((a) => {
    const cross = TOWN_STREETS.find((s) => s.axis !== a.axis && (s.axis === 'z' ? Math.abs(s.x - j.x) < 0.5 : Math.abs(s.z - j.z) < 0.5));
    a.crossName = cross ? cross.name : '';
    a.crossHw = cross ? cross.hw : STREET_HW;
  });
  return out;
}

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
  // schoor van de mast naar de arm
  const tie = createOutlinedMesh(new THREE.CylinderGeometry(0.025, 0.025, 2.6, 6), ironMat, 0.01, false);
  tie.position.set(-1.1, SIGNAL.armY + 0.4, 0);
  tie.rotation.z = Math.atan2(2.2, -0.8);
  g.add(tie);
  const head = signalHead(mats, axis);
  head.position.set(-d, SIGNAL.armY - 0.08 - SIGNAL.headH / 2, 0);
  if (flipHead) head.rotation.y = Math.PI;
  g.add(head);
  if (bladeName) {
    if (!bladeTex.has(bladeName)) bladeTex.set(bladeName, new THREE.MeshBasicMaterial({ map: bladeTexture(bladeName), ...SIGN_OPTS }));
    const bm = bladeTex.get(bladeName);
    const bx = -Math.min(1.75, Math.max(1.4, d - 1.6));
    const blade = createOutlinedMesh(new THREE.BoxGeometry(2.2, 0.46, 0.04), bladeBoxMat, 0.012, false);
    blade.position.set(bx, SIGNAL.armY + 0.42, 0);
    g.add(blade);
    [1, -1].forEach((sd) => {
      const face = new THREE.Mesh(bladeFaceGeo, bm);
      face.position.set(bx, SIGNAL.armY + 0.42, sd * 0.024);
      if (sd < 0) face.rotation.y = Math.PI;
      g.add(face);
    });
  }
  return g;
}
const bladeBoxMat = makeToonMat(0x1f6b3a);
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
    arm2.rotation.y = Math.PI / 2;
    arm2.position.y = 0.25; // net boven arm 1, zodat de armen niet door elkaar lopen
    g.add(arm2);
  }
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

// staat er iets los (lantaarn, brandkraan, bankje, boom in een rooster) binnen r van (x, z)?
function looseNear(x, z, r) {
  return destructibles.some((d) => d.kind !== 'tree' && d.kind !== 'shrub' && (d.x - x) ** 2 + (d.z - z) ** 2 < (r + (d.r || 0.3) * 0.5) ** 2) ||
    hardColliders.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < (r * 0.6 + c.r) ** 2);
}
// Welke aanrijrichtingen delen een mast? a krijgt de mast; b is de richting rechts van a (de hoek is voor b de
// verre linkerhoek). Zoveel mogelijk paren; wat overblijft (een T-kruising) krijgt een mast met één arm.
function pairApproaches(list) {
  const isB = (a, b) => Math.abs(b.fx - -a.fz) < 0.01 && Math.abs(b.fz - a.fx) < 0.01;
  let best = [];
  const search = (left, acc) => {
    if (!left.length) { if (!best.length || acc.length < best.length) best = acc.slice(); return; }
    const [a, ...rest] = left;
    for (const b of rest) if (isB(a, b)) search(rest.filter((q) => q !== b), [...acc, [a, b]]);
    for (const b of rest) if (isB(b, a)) search(rest.filter((q) => q !== b), [...acc, [b, a]]);
    search(rest, [...acc, [a, null]]);
  };
  search(list, []);
  return best;
}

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
    j.approaches = approachesOf(j);
    j.masts = [];
    j.heads = 0;
    for (const [a, b] of pairApproaches(j.approaches)) {
      // hoekpunt van de stoep voorbij het kruispunt, rechts van a; 0,9 m van de stoeprand; opschuiven langs de stoep
      const rx = -a.fz;
      const rz = a.fx;
      let px = 0;
      let pz = 0;
      let along = 0;
      for (let k = 0; k <= 10; k++) {
        along = a.crossHw + 0.9 + k * 0.6;
        px = j.x + a.fx * along + rx * (a.hw + 0.9);
        pz = j.z + a.fz * along + rz * (a.hw + 0.9);
        const near = idx.near(px, pz, 1);
        const busy = [0.4, 1.5, 3].some((h) => [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]].some(([ox, oz]) => idx.hits(px + ox, PAVE_Y + h, pz + oz, near))) ||
          looseNear(px, pz, 1.4);
        if (!busy) break;
      }
      const g = buildSignalMast(a, b, along, mats);
      g.position.set(px, PAVE_Y, pz);
      scene.add(g);
      hardColliders.push({ x: px, z: pz, r: 0.3 });
      j.masts.push({ x: px, z: pz, axis: a.axis, fx: a.fx, fz: a.fz, arms: b ? 2 : 1 });
      j.heads += b ? 2 : 1;
    }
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
// ELEKTRICITEITSPALEN EN DRADEN
// ---------------------------------------------------------
export const POLE = { h: 10.5, armY: 9.75, armW: 2.4, spacing: 40, minSpacing: 18, maxSpan: 56, offset: 3.4 };
export const powerPoles = []; // { x, z, y, yaw, road } (voor de test)
export const powerSpans = []; // [i, j] indexen in powerPoles
const TOWN_PAD = 22;
export function inTownZone(x, z) {
  if (x > TOWN_BOUNDS.minX - TOWN_PAD && x < TOWN_BOUNDS.maxX + TOWN_PAD && z > TOWN_BOUNDS.minZ - TOWN_PAD - 20 && z < TOWN_BOUNDS.maxZ + TOWN_PAD) return true;
  return TOWN_PARK_ZONES.some((p) => x > p.minX - 8 && x < p.maxX + 8 && z > p.minZ - 8 && z < p.maxZ + 8);
}
const isTownStreet = (id) => TOWN_STREETS.some((s) => s.id === id);

function poleSpotFree(idx, x, z, yaw, ownSample) {
  if (inTownZone(x, z)) return false;
  const y = getTerrainHeight(x, z);
  if (y < WATER_LEVEL + 0.5 || getDistToRivers(x, z) < 8) return false;
  const rs = getClosestNetworkRoad(x, z);
  if (rs.marginDist < 2.2) return false;
  if (ruralLots.some((l) => getLotFlatBoxDist(x, z, l) < 3)) return false;
  if (idx.onRoadOrDriveway(x, z, 2.2, 1.4)) return false;
  if (ownSample && ownSample.onBridge) return false;
  const near = idx.near(x, z, 2);
  const ax = Math.cos(yaw);
  const az = -Math.sin(yaw);
  for (const h of [0.5, 2.5, 5, 8]) {
    for (const [ox, oz] of [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) if (idx.hits(x + ox, y + h, z + oz, near)) return false;
  }
  for (const s of [-1.2, 0, 1.2]) if (idx.hits(x + ax * s, y + POLE.armY, z + az * s, near)) return false;
  return true;
}

function buildPoleMesh(x, y, z, yaw, withTransformer) {
  const g = new THREE.Group();
  const pole = createOutlinedMesh(new THREE.CylinderGeometry(0.13, 0.17, POLE.h + 0.3, 8), woodMat, 0.022, true);
  pole.position.y = (POLE.h - 0.3) / 2;
  g.add(pole);
  const arm = createOutlinedMesh(new THREE.BoxGeometry(POLE.armW, 0.12, 0.14), armWoodMat, 0.014, true);
  arm.position.y = POLE.armY;
  g.add(arm);
  [-1, 1].forEach((s) => {
    const brace = createOutlinedMesh(new THREE.BoxGeometry(0.05, 0.9, 0.05), steelMat, 0.008, false);
    brace.position.set(s * 0.38, POLE.armY - 0.38, 0.1);
    brace.rotation.z = s * 0.85;
    g.add(brace);
  });
  // isolatoren: twee op de uiteinden van de dwarsarm, één bovenop de paal
  [[-1.05, POLE.armY + 0.14], [1.05, POLE.armY + 0.14], [0, POLE.h + 0.08]].forEach(([ix, iy]) => {
    const ins = createOutlinedMesh(new THREE.CylinderGeometry(0.06, 0.08, 0.18, 8), insulatorMat, 0.01, false);
    ins.position.set(ix, iy, 0);
    g.add(ins);
  });
  if (withTransformer) {
    const tr = createOutlinedMesh(new THREE.CylinderGeometry(0.32, 0.32, 0.95, 10), transformerMat, 0.016, true);
    tr.position.set(0, POLE.armY - 1.6, -0.42);
    g.add(tr);
  }
  g.position.set(x, y - 0.3, z);
  g.rotation.y = yaw; // lokaal x (de dwarsarm) staat dwars op de weg
  scene.add(g);
  return g;
}
// wereldpunten van de drie draadbevestigingen van een paal
function wireAnchors(p) {
  const ax = Math.cos(p.yaw);
  const az = -Math.sin(p.yaw);
  return [
    [p.x - ax * 1.05, p.y - 0.3 + POLE.armY + 0.22, p.z - az * 1.05],
    [p.x + ax * 1.05, p.y - 0.3 + POLE.armY + 0.22, p.z + az * 1.05],
    [p.x, p.y - 0.3 + POLE.h + 0.16, p.z]
  ];
}

function buildPowerLines(idx) {
  const nets = allRoadNetworks.filter((n) => !isTownStreet(n.id));
  for (const net of nets) {
    const S = net.samples;
    if (S.length < 10) continue;
    // booglengte langs de weg
    const arc = [0];
    for (let i = 1; i < S.length; i++) arc.push(arc[i - 1] + Math.hypot(S[i].x - S[i - 1].x, S[i].z - S[i - 1].z));
    const total = arc[arc.length - 1];
    const off = (S[0].halfWidth || 4.8) + POLE.offset;
    const spot = (i, side) => ({ x: S[i].x + S[i].nx * side * off, z: S[i].z + S[i].nz * side * off, yaw: Math.atan2(S[i].tx, S[i].tz) });
    const idxAt = (a) => { let lo = 0; let hi = S.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (arc[m] < a) lo = m + 1; else hi = m; } return lo; };
    // per weg één kant: de kant met de meeste vrije plekken (een proef om de 40 m)
    let side = 1;
    let bestCount = -1;
    for (const s of [1, -1]) {
      let c = 0;
      for (let a = 10; a < total; a += 40) { const i = idxAt(a); const p = spot(i, s); if (poleSpotFree(idx, p.x, p.z, p.yaw, S[i])) c++; }
      if (c > bestCount) { bestCount = c; side = s; }
    }
    let last = null; // index in powerPoles van de vorige paal (null = geen draad naar de volgende)
    let lastArc = -Infinity;
    let firstIdx = null;
    let a = 12;
    while (a < total - 6) {
      // in een bocht korter: de draad mag niet meer dan 2,5 m van de lijn langs de weg afwijken
      let target = a;
      if (last !== null) {
        const P = powerPoles[last];
        let ok = lastArc + POLE.minSpacing;
        for (let t = lastArc + POLE.minSpacing; t <= lastArc + POLE.spacing; t += 2) {
          const q = spot(idxAt(t), side);
          let dev = 0;
          for (let u = lastArc + 2; u < t; u += 3) {
            const m = spot(idxAt(u), side);
            const lx = q.x - P.x;
            const lz = q.z - P.z;
            const L = Math.hypot(lx, lz) || 1;
            dev = Math.max(dev, Math.abs(((m.x - P.x) * lz - (m.z - P.z) * lx) / L));
          }
          if (dev > 2.5) break;
          ok = t;
        }
        target = ok;
      }
      // vrije plek rond het doel zoeken (0, +3, -3, +6 ... m)
      let placed = null;
      for (const d of [0, 3, -3, 6, -6, 9]) {
        const t = target + d;
        if (t <= lastArc + 8 || t >= total - 4) continue;
        const i = idxAt(t);
        const p = spot(i, side);
        if (poleSpotFree(idx, p.x, p.z, p.yaw, S[i]) && !powerPoles.some((q) => (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < 15 * 15)) { placed = { ...p, t, i }; break; }
      }
      if (!placed) { last = null; a = target + POLE.spacing / 2; continue; }
      const y = getTerrainHeight(placed.x, placed.z);
      const id = powerPoles.length;
      powerPoles.push({ x: placed.x, z: placed.z, y, yaw: placed.yaw, road: net.id });
      if (firstIdx === null) firstIdx = id;
      if (last !== null && Math.hypot(placed.x - powerPoles[last].x, placed.z - powerPoles[last].z) <= POLE.maxSpan) powerSpans.push([last, id]);
      last = id;
      lastArc = placed.t;
      a = placed.t + POLE.spacing;
    }
    if (net.isClosed && last !== null && firstIdx !== null && last !== firstIdx) {
      const A = powerPoles[last];
      const B = powerPoles[firstIdx];
      if (Math.hypot(A.x - B.x, A.z - B.z) <= POLE.maxSpan) powerSpans.push([last, firstIdx]);
    }
  }
  // de palen zelf
  powerPoles.forEach((p, i) => {
    buildPoleMesh(p.x, p.y, p.z, p.yaw, i % 7 === 3);
    hardColliders.push({ x: p.x, z: p.z, r: 0.3 });
    clearPaths.push({ x: p.x, z: p.z, r: 2.2 }); // geen boom in de paal
  });
  // draden: doorhangend (kettinglijn benaderd met een parabool), één object voor het hele eiland
  const tiles = new Map(); // vak -> posities
  const SEG = 10;
  for (const [ia, ib] of powerSpans) {
    const mx = (powerPoles[ia].x + powerPoles[ib].x) / 2;
    const mz = (powerPoles[ia].z + powerPoles[ib].z) / 2;
    const key = `${Math.floor(mx / TILE)},${Math.floor(mz / TILE)}`;
    if (!tiles.has(key)) tiles.set(key, []);
    const pos = tiles.get(key);
    const A = wireAnchors(powerPoles[ia]);
    const B = wireAnchors(powerPoles[ib]);
    const span = Math.hypot(powerPoles[ia].x - powerPoles[ib].x, powerPoles[ia].z - powerPoles[ib].z);
    const sag = 0.35 + span * 0.012;
    for (let w = 0; w < 3; w++) {
      // de draden lopen naar dezelfde kant (de dwarsarm kan per paal iets anders gedraaid staan)
      const a0 = A[w];
      const b0 = w < 2 && ((A[0][0] - A[1][0]) * (B[0][0] - B[1][0]) + (A[0][2] - A[1][2]) * (B[0][2] - B[1][2]) < 0) ? B[1 - w] : B[w];
      let prev = a0;
      for (let k = 1; k <= SEG; k++) {
        const t = k / SEG;
        const cur = [a0[0] + (b0[0] - a0[0]) * t, a0[1] + (b0[1] - a0[1]) * t - sag * 4 * t * (1 - t), a0[2] + (b0[2] - a0[2]) * t];
        pos.push(...prev, ...cur);
        prev = cur;
      }
    }
  }
  // per vak één lijnobject; ver weg niet tekenen (een draad van 2 cm is daar onzichtbaar, een lijn van 1 pixel niet)
  const wireMat = new THREE.LineBasicMaterial({ color: 0x2a1810 });
  for (const [key, pos] of tiles) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeBoundingSphere();
    const wires = new THREE.LineSegments(geo, wireMat);
    wires.name = 'power-wires';
    scene.add(wires);
    const [tx, tz] = key.split(',').map(Number);
    tileOutlines.push({ mesh: wires, x: (tx + 0.5) * TILE, z: (tz + 0.5) * TILE, r: TILE * 0.75, on: true });
  }
}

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
      fitText(x, 'YIELD', 128, 118, 128, 44, { role: 'sub' });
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
  if (!regMats.has(k)) regMats.set(k, new THREE.MeshBasicMaterial({ map: regTexture(type, value), ...SIGN_OPTS }));
  return regMats.get(k);
}
const signBackMat = makeToonMat(0xb9bdc2);
export const REG_SIGN = { stop: { w: 0.76, h: 0.76 }, yield: { w: 0.92, h: 0.8 }, speed: { w: 0.61, h: 0.76 }, bottom: 2.1 };
function buildRegSign(type, value, x, y, z, yaw) {
  const g = new THREE.Group();
  const dim = REG_SIGN[type === 'speed' ? 'speed' : type];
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
  registerDestructible(g, x, y, z, 0.4, 'small', 8, type === 'stop' ? 'Stop sign' : type === 'yield' ? 'Yield sign' : 'Speed limit sign');
  clearPaths.push({ x, z, r: 2.2 });
}

// bord rechts van het verkeer dat in richting (fx, fz) rijdt over weg-sample s, `back` m vóór dat punt
function placeRegSign(idx, type, value, s, fx, fz, back, roadId) {
  const rx = -fz;
  const rz = fx;
  const dist = s.halfWidth + ROAD_SIGN_GAP + 0.45;
  for (const d of [0, 1.5, -1.5, 3, -3, 4.5, 6, 7.5]) {
    const x = s.x - fx * (back + d) + rx * dist;
    const z = s.z - fz * (back + d) + rz * dist;
    if (inTownZone(x, z) && value !== 25) continue;
    const rs = getClosestNetworkRoad(x, z);
    if (rs.marginDist < ROAD_SIGN_GAP - 0.2) continue;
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
        const pol = getIslandPolar(x, z);
        if (getCoastRadius(pol.theta) - pol.r < 32 || getDistToRivers(x, z) < 12) continue; // niet op het strand of aan het water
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
  buildPowerLines(idx);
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
