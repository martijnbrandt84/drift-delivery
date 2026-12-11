import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, addOutline, setAlignedTransform } from '../core/scene-setup.js';
import { markDynamic } from '../core/static.js';
import { showToast } from '../core/ui-controls.js';
import { addCash } from '../core/wallet.js';
import { nearestNode, shortestFrom, pathTo } from '../world/road-graph.js';
import { createRouteGuide } from './route-guide.js';
import { ruralLots } from '../world/water-lots.js';
import { getDriveHeightAndWaterState } from '../world/drive-surface.js';
import {
  attachHeadlightBeams, attachHeadlightBulbs, attachTailLights, buildSteerableWheels, extrudeCross, extrudeProfile, pwBox,
  pwBumpers, pwDecal, pwExhaust, pwGlassMat, pwGrille, pwMirrors, pwSnow, pwWheelArches, pwWipers, redFlashMat, setVehicleLights
} from './vehicle-kit.js';
import { parkedCars } from './vehicles.js';
import { addMinigameMarker } from './minigame-markers.js';
import { fitText } from '../core/sign-text.js';

// =========================================================
// AMBULANCE-MINIGAME (Pinewood Community Hospital): de ambulance staat voor de ambulancegarage van de SEH. Instappen
// start een dienst van drie meldingen: rij met sirene naar de patiënt ergens op het eiland (lichtgroene pijlen op de
// weg, een rode lichtzuil met de Star of Life bij de plek), stop in de cirkel, en breng de patiënt naar de SEH onder
// het rode ambulancedak. Per rit een tijd: de kortste route over het wegennet op ambulancetempo plus 30%.
// =========================================================
export const AMBULANCE_NAME = 'Pinewood EMS';
const MARGIN = 1.3;
const V_NORMAL = 25;
const LAT_ACC = 9;
const ACC = 11;
const DEC = 13;
const LOAD_TIME = 3;
const STOP_R = 7;
const CALLS = 3;
const REWARD = 250;
const SHIFT_BONUS = 300;

// ---------- het voertuig: Amerikaanse ambulance (cabine met een witte opbouw, rode band, zwaailichten) ----------
const ambWhite = makeToonMat(0xffffff);
const ambRed = makeToonMat(0xc8202a);
const ambDark = makeToonMat(0x2a2624);
const flashWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
function textTexture(text, color, w, h) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = Math.round((1024 * h) / w);
  const x = c.getContext('2d');
  x.fillStyle = color;
  x.strokeStyle = '#2a1810';
  x.lineWidth = c.height * 0.06;
  fitText(x, text, c.width / 2, c.height / 2, c.width * 0.96, c.height * 0.86, { stroke: true });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// Star of Life (het teken van de ambulancedienst): blauwe zesarmige ster met een witte rand
function starOfLifeTexture(withRing = false) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.translate(128, 128);
  if (withRing) {
    x.fillStyle = '#ffffff';
    x.strokeStyle = '#2a1810';
    x.lineWidth = 10;
    x.beginPath();
    x.arc(0, 0, 118, 0, Math.PI * 2);
    x.fill();
    x.stroke();
  }
  const arm = (fill, w, h) => {
    for (let k = 0; k < 3; k++) {
      x.save();
      x.rotate((k * Math.PI) / 3);
      x.fillStyle = fill;
      x.fillRect(-w / 2, -h / 2, w, h);
      x.restore();
    }
  };
  arm('#ffffff', 74, 214);
  arm('#2c5ea8', 52, 192);
  x.strokeStyle = '#ffffff';
  x.lineWidth = 9;
  x.beginPath();
  x.moveTo(0, -78);
  x.lineTo(0, 78);
  x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildAmbulanceMesh() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  // cabine met motorkap (voor, +z) en glas
  body.add(createOutlinedMesh(extrudeProfile([[2.32, 0.42], [2.36, 0.92], [2.18, 1.24], [1.62, 1.34], [0.42, 1.34], [0.42, 0.42]], 2.16), ambWhite, 0.055));
  body.add(createOutlinedMesh(extrudeProfile([[1.64, 1.32], [1.28, 2.12], [0.44, 2.16], [0.44, 1.32]], 2.02, 0.08), pwGlassMat, 0.045));
  pwBox(body, ambWhite, 2.06, 0.12, 0.92, 0, 2.2, 0.88, 0.03);
  // opbouw (de patiëntenruimte): hoge witte doos met afgeronde dakrand
  const box = createOutlinedMesh(extrudeCross([[-1.16, 0.42], [1.16, 0.42], [1.16, 2.78], [1.05, 2.9], [-1.05, 2.9], [-1.16, 2.78]], 3.1, 0.05), ambWhite, 0.055);
  box.position.z = -1.1;
  body.add(box);
  // rode band rondom en een rode band boven langs de opbouw
  [-1, 1].forEach((sd) => {
    pwBox(body, ambRed, 0.03, 0.3, 5.0, sd * 1.165, 0.98, -0.2);
    pwBox(body, ambRed, 0.03, 0.22, 3.1, sd * 1.168, 2.62, -1.1);
    // AMBULANCE en de Star of Life op de flank van de opbouw
    pwDecal(body, textTexture('AMBULANCE', '#c8202a', 2.6, 0.46), 2.6, 0.46, sd * 1.172, 1.5, -1.1, (sd * Math.PI) / 2);
    pwDecal(body, starOfLifeTexture(), 0.62, 0.62, sd * 1.172, 2.12, -1.1, (sd * Math.PI) / 2);
    // achterdeur-raampjes en zijraam van de cabine
  });
  pwBox(body, ambRed, 2.3, 0.3, 0.03, 0, 0.98, -2.66);
  // achterkant: twee deuren met raampjes en de ster
  pwBox(body, ambDark, 0.04, 1.9, 0.02, 0, 1.4, -2.665);
  [-0.55, 0.55].forEach((x) => pwBox(body, pwGlassMat, 0.66, 0.55, 0.03, x, 2.05, -2.67, 0.01));
  pwDecal(body, starOfLifeTexture(), 0.5, 0.5, -0.55, 1.45, -2.69, Math.PI);
  // op de motorkap AMBULANCE in spiegelschrift (leesbaar in de binnenspiegel van wie voor je rijdt)
  {
    const t = textTexture('AMBULANCE', '#c8202a', 1.6, 0.32);
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.x = -1;
    const d = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.32), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    d.rotation.x = -Math.PI / 2 + 0.22;
    d.rotation.z = Math.PI;
    d.position.set(0, 1.315, 1.95);
    body.add(d);
  }
  // zwaailichten: balk op de cabine (rood en wit) en rode lampen op de hoeken van de opbouw
  pwBox(body, ambDark, 1.5, 0.07, 0.36, 0, 2.3, 0.88);
  const redBar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.2, 0.3), redFlashMat);
  redBar.position.set(-0.36, 2.43, 0.88);
  body.add(addOutline(redBar, 0.012));
  const blueBar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.2, 0.3), flashWhiteMat); // wit (veld heet blueBar voor driving.js)
  blueBar.position.set(0.36, 2.43, 0.88);
  body.add(addOutline(blueBar, 0.012));
  const corner = [];
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([sx, sz]) => {
    const m = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.22), redFlashMat), 0.01);
    m.position.set(sx * 0.98, 2.98, -1.1 + sz * 1.42);
    body.add(m);
    corner.push(m);
  });
  const sirenLight = new THREE.PointLight(0xff2222, 0, 22);
  sirenLight.position.set(0, 3.2, -0.4);
  root.add(sirenLight);
  pwWheelArches(body, 1.16, [1.5, -1.55], 0.46, 0.58);
  pwMirrors(body, 1.2, 1.5, 1.5);
  pwBumpers(body, 2.3, 0.48, 2.38, -2.68);
  pwGrille(body, 0.95, 0.28, 0.76, 2.34, [-0.3, -0.1, 0.1, 0.3]);
  pwWipers(body, 1.34, 1.62, -0.3, 0.45, 0.66);
  pwExhaust(body, -0.6, 0.42, -2.66);
  pwSnow(body, 2.0, 2.9, 0, 2.95, -1.1);
  pwSnow(body, 1.8, 0.7, 0, 2.27, 0.88);
  attachHeadlightBulbs(body, 0.9, 2.34, 0.74);
  attachHeadlightBeams(body, 2.34, 0.74);
  attachTailLights(body, 0.95, -2.68, 0.8);
  const { wheels, frontPivots } = buildSteerableWheels(root, [
    { x: -1.1, y: 0.46, z: 1.5, front: true },
    { x: 1.1, y: 0.46, z: 1.5, front: true },
    { x: -1.1, y: 0.46, z: -1.55, front: false },
    { x: 1.1, y: 0.46, z: -1.55, front: false }
  ]);
  return {
    root, body, wheels, frontPivots, redBar, blueBar, sirenLight, cornerLights: corner,
    hasSiren: true, sirenAlt: 0xffffff, playerSirenOn: false, isAmbulance: true,
    name: 'Ambulance',
    radius: 1.8, rearAxleZ: -1.55, trackHalfW: 1.04,
    stats: { baseSpeed: 32, maxSpeed: 50, baseAccel: 34, peakAccel: 62, turnRate: 2.5, driftGripMod: 0.92, mass: 1.6 }
  };
}

// ---------- het ziekenhuis: plek van de ambulance, de SEH en de weg naar buiten ----------
const hosp = ruralLots.find((l) => l.type === 'hospital');
const hospPt = (lx, lz) => {
  const c = Math.cos(hosp.yaw);
  const s = Math.sin(hosp.yaw);
  return { x: hosp.x + lx * c + lz * s, z: hosp.z - lx * s + lz * c };
};
// voor de linker roldeur van de ambulancegarage, neus naar buiten (de rijbaan blijft vrij genoeg om te passeren)
export const AMBULANCE_SPOT = hosp ? { ...hospPt(10.6, 3.0), yaw: hosp.yaw } : null;
const ER = hosp ? hospPt(23.5, 5.5) : { x: 0, z: 0 };
const ROAD_END = hosp ? hospPt(0, 9.3) : { x: 0, z: 0 };
// van de weg (het eind van Hospital Drive) over de rijbaan naar de SEH
const APPROACH = hosp ? [hospPt(0, 9.3), hospPt(0, 5.8), hospPt(17, 5.8), ER] : [];
const withHeight = (p) => ({ x: p.x, y: getDriveHeightAndWaterState(p.x, p.z).height, z: p.z });
const nearHospital = (p) => hosp && Math.hypot(p.x - hosp.x, p.z - hosp.z) < 45;

// Rijtijd over een lijn: optrekken, op tijd afremmen voor bochten en voor de stop aan het eind (zoals bezorgen)
function legTime(pts) {
  const n = pts.length;
  if (n < 2) return 0;
  const seg = [];
  for (let i = 0; i < n - 1; i++) seg.push(Math.max(0.01, Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z)));
  const v = new Float64Array(n).fill(V_NORMAL);
  for (let i = 1; i < n - 1; i++) {
    const a = Math.atan2(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    const b = Math.atan2(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
    let da = Math.abs(b - a);
    if (da > Math.PI) da = Math.PI * 2 - da;
    const k = da / ((seg[i - 1] + seg[i]) * 0.5);
    if (k > 1e-4) v[i] = Math.min(V_NORMAL, Math.sqrt(LAT_ACC / k));
  }
  v[0] = 0;
  v[n - 1] = 0;
  for (let i = 1; i < n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * ACC * seg[i - 1]));
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * DEC * seg[i]));
  let t = 0;
  for (let i = 0; i < n - 1; i++) t += seg[i] / Math.max(0.5, (v[i] + v[i + 1]) * 0.5);
  return t;
}
const routeLength = (pts) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) : 0), 0);

// ---------- meldingen: aan de weg bij een huis, boerderij of bestemming op het eiland (niet bij het ziekenhuis) ----------
export const callPool = ruralLots
  .filter((l) => l.type !== 'hospital' && l.type !== 'substation' && Number.isFinite(l.roadX) && (!hosp || Math.hypot(l.x - hosp.x, l.z - hosp.z) > 140))
  .map((l) => ({ x: l.roadX, z: l.roadZ, type: l.type, name: l.name || null }));
const CALL_LABEL = { cabin: 'a cabin', house_red: 'a house', house_blue: 'a house', house_yellow: 'a house', farm: 'a farm', villa: 'the villa', motel: 'the motel', lodge: 'the lodge', fair: 'the fair', sawmill: 'the sawmill', viewpoint: 'Sunset Point', fishstall: 'the Lobster Shack', school: 'the school', police: "the Sheriff's Office", airfield: 'the airfield', garden: 'the garden center', cinema: 'the cinema', diner: 'Pine Burger', coffee: 'Pine Coffee', store: 'the mall' };
const callLabel = (c) => CALL_LABEL[c.type] || 'a caller';

// ---------- weergave: route op de weg, lichtzuil met ster bij de patiënt, H bij de SEH, HUD ----------
const route = createRouteGuide();
const beamGeo = new THREE.CylinderGeometry(1.5, 1.5, 16, 20, 1, true);
const ringGeo = new THREE.TorusGeometry(STOP_R - 0.6, 0.16, 6, 40);
ringGeo.rotateX(Math.PI / 2);
function hTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#2c5ea8';
  x.strokeStyle = '#2a1810';
  x.lineWidth = 8;
  x.beginPath();
  x.arc(64, 64, 56, 0, Math.PI * 2);
  x.fill();
  x.stroke();
  x.fillStyle = '#ffffff';
  fitText(x, 'H', 64, 66, 70, 76);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function makeMarker(p, color, badgeTex) {
  const g = new THREE.Group();
  g.position.set(p.x, withHeight(p).y, p.z);
  const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  beam.position.y = 8;
  g.add(beam);
  const ring = createOutlinedMesh(ringGeo, new THREE.MeshBasicMaterial({ color, toneMapped: false }), 0.04, false);
  ring.position.y = 0.25;
  g.add(ring);
  const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTex, depthTest: false, toneMapped: false }));
  badge.scale.set(2.8, 2.8, 1);
  badge.position.y = 6;
  badge.renderOrder = 5;
  g.add(badge);
  scene.add(g);
  markDynamic(g);
  return { g, badge };
}
const starTex = starOfLifeTexture(true);
const hTex = hTexture();

const hud = document.createElement('div');
hud.id = 'ambulance-hud';
hud.hidden = true;
document.body.appendChild(hud);
const fmt = (t) => {
  const s = Math.max(0, Math.ceil(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export const ambulance = {
  state: 'idle', // idle | toPatient | loading | toHospital
  veh: null,
  call: null,
  done: 0,
  earned: 0,
  limit: 0,
  timeLeft: 0,
  loadT: 0,
  marker: null,
  cooldown: 0,
  rerouteTimer: 0,
  optimal: 0
};

// route van een punt naar de patiënt of naar de SEH, over de weg
function routeTo(p, target) {
  const pts = [withHeight(p)];
  let from = p;
  if (nearHospital(p)) {
    // eerst over de rijbaan naar het eind van Hospital Drive
    [hospPt(0, 5.8), ROAD_END].forEach((q) => pts.push(withHeight(q)));
    from = ROAD_END;
  }
  if (target === ER) {
    const path = pathTo(shortestFrom(nearestNode(from.x, from.z)), nearestNode(ROAD_END.x, ROAD_END.z));
    pts.push(...path, ...APPROACH.map(withHeight));
  } else {
    const path = pathTo(shortestFrom(nearestNode(from.x, from.z)), nearestNode(target.x, target.z));
    pts.push(...path, withHeight(target));
  }
  return pts;
}

function clearMarker() {
  if (ambulance.marker) scene.remove(ambulance.marker.g);
  ambulance.marker = null;
  route.show(null);
}

function setLeg(state, p) {
  clearMarker();
  ambulance.state = state;
  const target = state === 'toPatient' ? ambulance.call : ER;
  const pts = routeTo(p, target);
  ambulance.optimal = routeLength(pts);
  ambulance.limit = Math.ceil((legTime(pts) + (state === 'toPatient' ? LOAD_TIME : 0)) * MARGIN);
  ambulance.timeLeft = ambulance.limit;
  ambulance.marker = state === 'toPatient' ? makeMarker(target, 0xff5a4a, starTex) : makeMarker(target, 0x4a8cff, hTex);
  ambulance.rerouteTimer = 1;
  route.show(pts);
}

function pickCall(p) {
  // niet dezelfde plek twee keer en niet vlak bij de ambulance
  const prev = ambulance.call;
  const opts = callPool.filter((c) => c !== prev && Math.hypot(c.x - p.x, c.z - p.z) > 120);
  return opts[Math.floor(Math.random() * opts.length)] || callPool[0];
}

export function startAmbulance(veh) {
  if (!hosp || !callPool.length) return;
  const p = veh.root.position;
  ambulance.veh = veh;
  ambulance.done = 0;
  ambulance.earned = 0;
  ambulance.call = pickCall(p);
  veh.playerSirenOn = true;
  setLeg('toPatient', p);
  hud.hidden = false;
  showToast(`${AMBULANCE_NAME}: patient at ${callLabel(ambulance.call)}! Get there within ${fmt(ambulance.limit)} — follow the green arrows`);
}

export function cancelAmbulance(reason) {
  if (ambulance.state === 'idle') return;
  ambulance.state = 'idle';
  ambulance.cooldown = 4;
  clearMarker();
  hud.hidden = true;
  if (ambulance.veh) ambulance.veh.playerSirenOn = false;
  if (reason) showToast(reason);
}

// zwaailichten op de hoeken van de opbouw (de balk op de cabine doet driving.js)
function flashCorners(veh, elapsed, on) {
  if (!veh.cornerLights) return;
  const f = Math.floor(elapsed * 9.5) % 2 === 0;
  veh.cornerLights.forEach((m, i) => m.scale.setScalar(on ? (f === (i % 2 === 0) ? 1.3 : 0.75) : 1));
}

// Elke frame na de rijfysica (niet tijdens het vliegen)
export function updateAmbulance(dt, elapsed, playerVeh, carState) {
  if (ambulance.cooldown > 0) ambulance.cooldown -= dt;
  if (playerVeh.isAmbulance) flashCorners(playerVeh, elapsed, playerVeh.playerSirenOn);
  const p = playerVeh.root.position;
  const speed = Math.hypot(carState.vx, carState.vz);
  if (ambulance.state === 'idle') {
    // nieuwe dienst: met de ambulance stilstaan op de plek voor de garage
    if (playerVeh.isAmbulance && ambulance.cooldown <= 0 && Math.hypot(p.x - AMBULANCE_SPOT.x, p.z - AMBULANCE_SPOT.z) < 6 && speed < 2.5) startAmbulance(playerVeh);
    return;
  }
  if (playerVeh !== ambulance.veh) {
    cancelAmbulance(`${AMBULANCE_NAME} shift ended — you left the ambulance`);
    return;
  }
  if (ambulance.marker) ambulance.marker.badge.position.y = 6 + Math.sin(elapsed * 2.2) * 0.3;

  const target = ambulance.state === 'toHospital' ? ER : ambulance.call;
  const dTarget = Math.hypot(p.x - target.x, p.z - target.z);
  if (ambulance.state === 'loading') {
    // de patiënt gaat de ambulance in: even stil blijven staan
    ambulance.loadT -= dt;
    if (speed > 3) ambulance.loadT = Math.max(ambulance.loadT, 1.5);
    if (ambulance.loadT <= 0) {
      setLeg('toHospital', p);
      showToast(`Patient on board! To the ER at Pinewood Community Hospital within ${fmt(ambulance.limit)}`);
    }
  } else {
    ambulance.timeLeft -= dt;
    if (ambulance.state === 'toPatient' && dTarget < STOP_R && speed < 4) {
      clearMarker();
      ambulance.state = 'loading';
      ambulance.loadT = LOAD_TIME;
      showToast('Loading the patient — hold still');
    } else if (ambulance.state === 'toHospital' && dTarget < STOP_R && speed < 4) {
      const pay = REWARD + Math.round(ambulance.timeLeft) * 4;
      ambulance.done++;
      ambulance.earned += pay;
      addCash(pay, `Patient ${ambulance.done} delivered to the ER`);
      if (ambulance.done >= CALLS) {
        addCash(SHIFT_BONUS, 'Shift complete');
        cancelAmbulance(`Shift complete! ${CALLS} patients, $${ambulance.earned + SHIFT_BONUS} earned`);
        return;
      }
      ambulance.call = pickCall(p);
      setLeg('toPatient', p);
      showToast(`Next call: patient at ${callLabel(ambulance.call)}! ${fmt(ambulance.limit)} to get there`);
    } else if (ambulance.timeLeft <= 0) {
      cancelAmbulance(ambulance.state === 'toPatient' ? 'Too late — another unit took the call. Stop at the hospital for a new shift' : 'Too slow — the patient was flown out. Stop at the hospital for a new shift');
      return;
    }
    // van de route af gereden: opnieuw de kortste weg vanaf hier
    ambulance.rerouteTimer -= dt;
    if (ambulance.rerouteTimer <= 0) {
      ambulance.rerouteTimer = 1;
      if (route.distTo(p.x, p.z) > 22) route.show(routeTo(p, target));
    }
  }
  const low = ambulance.timeLeft < 20 && ambulance.state !== 'loading' ? ' low' : '';
  const what = ambulance.state === 'toHospital' ? 'To the ER' : ambulance.state === 'loading' ? 'Loading…' : 'To the patient';
  hud.innerHTML = `<b>${AMBULANCE_NAME}</b><span class="time${low}">${fmt(ambulance.timeLeft)}</span><span class="pct">${ambulance.done}/${CALLS} patients</span><span>${what} · ${Math.round(dTarget)} m</span>`;
}

// ---------- de ambulance zelf: voor de garage, met de groene minigame-pijl erboven ----------
export const ambulanceVeh = (() => {
  if (!AMBULANCE_SPOT) return null;
  const veh = buildAmbulanceMesh();
  setAlignedTransform(veh.root, AMBULANCE_SPOT.x, getDriveHeightAndWaterState(AMBULANCE_SPOT.x, AMBULANCE_SPOT.z).height, AMBULANCE_SPOT.z, AMBULANCE_SPOT.yaw, 0);
  scene.add(veh.root);
  parkedCars.push(veh);
  setVehicleLights(veh, false);
  addMinigameMarker(veh, 3.6);
  return veh;
})();

// voor tests en audits
export const ambulanceDebug = { legTime, routeTo, ER, AMBULANCE_SPOT, callPool, nearestNode, shortestFrom };
