// =========================================================
// BURGERVERKEER: routes met afslaan op kruispunten, afstand houden, botsen met de speler,
// sfeer (remlichten, uitlaat, ruitenwissers) en botsreacties.
// =========================================================
// Staat er een ander voertuig in de rijbaan vlak voor een voertuig? (verkeer en politie remmen dan af)
// self: het eigen voertuig (root), zodat het zichzelf niet ziet.
import { updateVehicleLod } from '../core/detail-lod.js';
import { signalStopAhead } from '../world/street-furniture.js';
import * as THREE from 'three';
import { sound } from '../core/audio.js';
import { spawnParticle } from '../core/effects.js';
import { setAlignedTransform } from '../core/scene-setup.js';
import { isChristmasMode, weatherIndex } from '../core/ui-controls.js';
import { crashSmoke, handleVehicleImpacts, resolveVehicleContacts } from '../physics/impacts.js';
import { carState, game } from '../player/state.js';
import { addCrimeHeat } from '../player/wanted.js';
import { animalAhead } from '../wildlife/wildlife-ai.js';
import { getDriveHeightAndWaterState } from '../world/drive-surface.js';
import { PLANE_BODY_R, flight, planeObject, planeOnGroundLevel } from './flight.js';
import { bumpVehicle, parkedCars, policePool, trafficVehicles, updateVehicleBump, updateVehicleMood } from './vehicles.js';
import { attachTurnSignals, setTurnSignal } from './vehicle-kit.js';
import { playerImpact } from '../player/impact-feel.js';

export const vehicleRoots = [];
// voertuigen die een minigame tijdelijk neerzet (de vluchtauto van de achtervolging): { root, radius }
export const extraVehicles = [];
export function collectVehicleRoots() {
  vehicleRoots.length = 0;
  trafficVehicles.forEach((tv) => vehicleRoots.push({ root: tv.veh.root, r: tv.veh.radius, tv }));
  policePool.forEach((u) => { if (u.veh.root.visible) vehicleRoots.push({ root: u.veh.root, r: u.veh.radius }); });
  // geparkeerde auto's tellen alleen als ze van hun plek zijn geduwd (dan kunnen ze op de weg staan)
  parkedCars.forEach((p) => {
    if (!p.home) p.home = { x: p.root.position.x, z: p.root.position.z };
    if (Math.hypot(p.root.position.x - p.home.x, p.root.position.z - p.home.z) > 0.8) vehicleRoots.push({ root: p.root, r: p.radius });
  });
  extraVehicles.forEach((v) => vehicleRoots.push({ root: v.root, r: v.radius }));
  vehicleRoots.push({ root: game.playerVeh.root, r: game.playerVeh.radius });
  // het vliegtuig op de grond (geparkeerd of taxiënd): verkeer en politie stoppen ervoor
  if (planeOnGroundLevel()) vehicleRoots.push({ root: planeObject, r: PLANE_BODY_R });
}
export function vehicleAhead(selfRoot, x, z, fx, fz, range, halfW) {
  let hit = null;
  let best = Infinity;
  for (let i = 0; i < vehicleRoots.length; i++) {
    const v = vehicleRoots[i];
    if (v.root === selfRoot) continue;
    const dx = v.root.position.x - x;
    const dz = v.root.position.z - z;
    const along = dx * fx + dz * fz;
    if (along < 0 || along > range) continue;
    if (Math.abs(dx * fz - dz * fx) > halfW + v.r * 0.5) continue;
    if (Math.abs(v.root.position.y - (selfRoot ? selfRoot.position.y : 0)) > 3) continue; // brug erboven/eronder
    if (along < best) { best = along; hit = v; }
  }
  return hit;
}

// Gevarieerde routes: het verkeer kan op kruispunten afslaan naar een andere weg en rijdt aan het eind van een
// weg door naar de aansluitende weg (in plaats van te keren). Daarvoor zoeken we waar de verkeersroutes elkaar raken.
const trafficRoutes = [];
const routeJunctions = new Map(); // curve -> [{ u, to: route, uTo }]
export function initTrafficRoutes() {
  trafficVehicles.forEach((tv) => {
    if (!trafficRoutes.some((r) => r.curve === tv.curve)) {
      trafficRoutes.push({ curve: tv.curve, elevFn: tv.elevFn, bridgeFn: tv.bridgeFn, isClosed: tv.isClosed, length: tv.curveLength });
    }
  });
  const sampleRoute = (r) => {
    const n = Math.max(20, Math.round(r.length / 1.5));
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const p = r.curve.getPointAt(u);
      pts.push({ u, x: p.x, z: p.z, y: r.elevFn(u) + r.bridgeFn(u).archY });
    }
    return pts;
  };
  const samples = new Map(trafficRoutes.map((r) => [r, sampleRoute(r)]));
  trafficRoutes.forEach((a) => routeJunctions.set(a.curve, []));
  trafficRoutes.forEach((a) => {
    trafficRoutes.forEach((b) => {
      if (a === b) return;
      const pb = samples.get(b);
      let cluster = [];
      const flush = () => {
        if (!cluster.length) return;
        // een kort raakpunt: het dichtstbijzijnde punt; een lang gedeeld stuk: begin en eind
        const pick = cluster.length * 1.5 > 20 ? [cluster[0], cluster[cluster.length - 1]] : [cluster.reduce((m, c) => (c.d < m.d ? c : m))];
        pick.forEach((c) => routeJunctions.get(a.curve).push({ u: c.u, to: b, uTo: c.uTo }));
        cluster = [];
      };
      samples.get(a).forEach((p) => {
        let best = null;
        for (const q of pb) {
          const d = Math.hypot(p.x - q.x, p.z - q.z);
          if (d < 3.0 && Math.abs(p.y - q.y) < 2.0 && (!best || d < best.d)) best = { d, uTo: q.u };
        }
        if (best) cluster.push({ u: p.u, d: best.d, uTo: best.uTo });
        else flush();
      });
      flush();
    });
  });
}
// is het stuk weg waar een afslaand voertuig uitkomt vrij? (anders rijdt het door een ander heen)
function routeSpotFree(tv, j) {
  const p = j.to.curve.getPointAt(j.uTo);
  return !trafficVehicles.some((o) => o !== tv && Math.hypot(o.veh.root.position.x - p.x, o.veh.root.position.z - p.z) < 18);
}
// Een bocht (afslaan of keren) als vloeiende kromme (kubische Bézier) van de huidige plek en rijrichting naar de
// plek en rijrichting op de nieuwe rijbaan. Het voertuig volgt de kromme met zijn eigen snelheid; de neus wijst
// steeds langs de kromme, dus geen sprong en geen draai in één beeld.
function startTurnPath(tv, x3, y3, z3, h3x, h3z, reach, maxSpeed, maxCurvOk = 0.75) {
  const r = tv.veh.root;
  const x0 = r.position.x;
  const z0 = r.position.z;
  const h0x = Math.sin(r.rotation.y);
  const h0z = Math.cos(r.rotation.y);
  const k = reach ?? Math.max(3.5, Math.hypot(x3 - x0, z3 - z0) * 0.5);
  const P = [x0, z0, x0 + h0x * k, z0 + h0z * k, x3 - h3x * k, z3 - h3z * k, x3, z3];
  let len = 0;
  let qx = x0;
  let qz = z0;
  let prevA = Math.atan2(h0x, h0z);
  let maxCurv = 0; // scherpste plek (rad per meter)
  for (let i = 1; i <= 32; i++) {
    const q = bezier(P, i / 32);
    const seg = Math.hypot(q.x - qx, q.z - qz);
    len += seg;
    const a = Math.atan2(q.tx, q.tz);
    let da = a - prevA;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    if (seg > 1e-3) maxCurv = Math.max(maxCurv, Math.abs(da) / seg);
    prevA = a;
    qx = q.x;
    qz = q.z;
  }
  // zo snel dat het voertuig op de scherpste plek hooguit MAX_YAW_RATE draait
  // een knik of lusje in de kromme (het doel ligt achter of naast het voertuig): deze bocht niet nemen
  if (maxCurv > maxCurvOk) return false;
  const v = Math.min(maxSpeed, Math.max(1.6, MAX_YAW_RATE / Math.max(1e-3, maxCurv)));
  tv.path = { P, y0: r.position.y, y3, len: Math.max(0.5, len), s: 0, maxSpeed: v };
  return true;
}
function bezier(P, t) {
  const m = 1 - t;
  const a = m * m * m;
  const b = 3 * m * m * t;
  const c = 3 * m * t * t;
  const d = t * t * t;
  const x = a * P[0] + b * P[2] + c * P[4] + d * P[6];
  const z = a * P[1] + b * P[3] + c * P[5] + d * P[7];
  // raaklijn
  const tx = 3 * m * m * (P[2] - P[0]) + 6 * m * t * (P[4] - P[2]) + 3 * t * t * (P[6] - P[4]);
  const tz = 3 * m * m * (P[3] - P[1]) + 6 * m * t * (P[5] - P[3]) + 3 * t * t * (P[7] - P[5]);
  return { x, z, tx, tz };
}
// plek en rijrichting op een route (rechts van de weg, in rijrichting dir)
function lanePose(r, u, dir, laneDist) {
  const pt = r.curve.getPointAt(u);
  const tan = r.curve.getTangentAt(u);
  const l = Math.hypot(tan.x, tan.z) || 1;
  const hx = (tan.x / l) * dir;
  const hz = (tan.z / l) * dir;
  return { x: pt.x - hz * laneDist, z: pt.z + hx * laneDist, y: r.elevFn(u) + r.bridgeFn(u).archY + 0.10, hx, hz };
}
const routeOf = (tv) => ({ curve: tv.curve, elevFn: tv.elevFn, bridgeFn: tv.bridgeFn, isClosed: tv.isClosed, length: tv.curveLength });

// een voertuig laten afslaan naar een andere weg: een bocht naar de rechter rijbaan van de nieuwe weg, een stukje
// voorbij het kruispunt. Een haarspeldbocht (bijna terug) slaat het over; dan rijdt het gewoon door.
// Waar komt het voertuig uit als het hier afslaat? (zonder iets te veranderen; null = haarspeld, niet afslaan)
function turnTarget(tv, j, headX, headZ) {
  const r = j.to;
  const tan = r.curve.getTangentAt(j.uTo);
  const l = Math.hypot(tan.x, tan.z) || 1;
  const d = (tan.x / l) * headX + (tan.z / l) * headZ;
  let dir = Math.abs(d) > 0.35 ? Math.sign(d) : (Math.random() < 0.5 ? -1 : 1);
  if (!r.isClosed) {
    if (j.uTo < 0.06) dir = 1;
    else if (j.uTo > 0.94) dir = -1;
  }
  const lane = Math.abs(tv.laneOffset);
  let u = j.uTo + dir * (7 / r.length);
  u = r.isClosed ? ((u % 1) + 1) % 1 : THREE.MathUtils.clamp(u, 0.04, 0.96);
  const pose = lanePose(r, u, dir, lane);
  if (pose.hx * headX + pose.hz * headZ < -0.3) return null; // haarspeld: niet afslaan
  return { r, u, dir, lane, pose };
}
// welke kant op: -1 links, 1 rechts (rechts = (-hz, hx), zoals de rijbaan)
function turnSide(headX, headZ, pose) {
  return pose.hx * -headZ + pose.hz * headX >= 0 ? 1 : -1;
}
// planned: de bestemming die al bij het plannen is gekozen (anders kan een T-splitsing bij het afslaan opnieuw
// loten en de andere kant op gaan dan de richtingaanwijzer aangaf)
function switchTrafficRoute(tv, j, headX, headZ, planned = null) {
  if (!routeSpotFree(tv, j)) return false;
  const T = planned || turnTarget(tv, j, headX, headZ);
  if (!T || T.pose.hx * headX + T.pose.hz * headZ < -0.3) return false; // ook nu geen haarspeld
  const { r, u, dir, lane, pose } = T;
  // voorrang: staat er een voertuig (verkeer, politie, speler) midden op de bocht, dan niet afslaan maar doorrijden
  const here = tv.veh.root.position;
  const mx = (here.x + pose.x) / 2;
  const mz = (here.z + pose.z) / 2;
  if (vehicleRoots.some((v) => v.root !== tv.veh.root && Math.hypot(v.root.position.x - mx, v.root.position.z - mz) < 5.5)) return false;
  if (!startTurnPath(tv, pose.x, pose.y, pose.z, pose.hx, pose.hz, null, TURN_SPEED)) return false;
  tv.curve = r.curve;
  tv.elevFn = r.elevFn;
  tv.bridgeFn = r.bridgeFn;
  tv.isClosed = r.isClosed;
  tv.curveLength = r.length;
  tv.u = u;
  tv.dir = dir;
  tv.laneOffset = dir * lane;
  tv.switchCd = 5;
  tv.plan = null;
  tv.endPlan = null; // nieuwe weg: het eind opnieuw kiezen
  return true;
}

const TURN_SPEED = 6.5; // m/s in een bocht (afslaan en aan het eind van een weg)
const MAX_YAW_RATE = 1.35; // rad/s: zo snel draait een voertuig hooguit (~77°/s)

// Keren aan het eind van een weg: een ruime U-bocht naar de andere rijbaan, langzaam
function startUTurn(tv) {
  tv.plan = null; // na het keren ligt het geplande kruispunt achter je
  const lane = Math.abs(tv.laneOffset);
  const pose = lanePose(routeOf(tv), tv.u, -tv.dir, lane);
  // ruim genoeg dat er geen knik in zit
  // een U-bocht is krap (twee rijbanen breed); langzaam, en ruimer als het moet
  if (!startTurnPath(tv, pose.x, pose.y, pose.z, pose.hx, pose.hz, 8.5, 3.0, 1.6)) startTurnPath(tv, pose.x, pose.y, pose.z, pose.hx, pose.hz, 11, 3.0, 99);
  tv.dir = -tv.dir;
  tv.laneOffset = tv.dir * lane;
  tv.switchCd = 5;
  tv.endPlan = null;
}

// Elk beeld: het verkeer laten rijden (px, pz: positie van de speler; totalSpeed: snelheid van de speler)
export function updateTraffic(dt, px, pz, totalSpeed) {
  collectVehicleRoots();
  trafficVehicles.forEach((tv, tvIdx) => {
    if (tv.hitCooldown > 0) tv.hitCooldown -= dt;

    const distToPlayer = Math.hypot(px - tv.veh.root.position.x, pz - tv.veh.root.position.z);
    if (!tv.veh.signals) attachTurnSignals(tv.veh); // richtingaanwijzers (ook voor een vervangende auto)
    updateVehicleLod(tv.veh.root, distToPlayer); // lampjes e.d. alleen van dichtbij, ver weg één vorm (core/detail-lod.js)
    const forwardVecX = Math.sin(tv.veh.root.rotation.y);
    const forwardVecZ = Math.cos(tv.veh.root.rotation.y);
    const dotFront = distToPlayer > 0.01 ? ((px - tv.veh.root.position.x) * forwardVecX + (pz - tv.veh.root.position.z) * forwardVecZ) / distToPlayer : 0;

    // Afstand houden tot een voertuig voor je in de rijbaan (geen auto's meer door elkaar heen).
    // Wachten twee voertuigen op elkaar (kruispunt), dan gaat er één voor. In een file wacht iedereen gewoon.
    let blocker = vehicleAhead(tv.veh.root, tv.veh.root.position.x, tv.veh.root.position.z, forwardVecX, forwardVecZ, 9 + tv.currentSpeed * 0.5, 1.6);
    if (blocker && blocker.tv && blocker.tv.blockedBy === tv && tvIdx < trafficVehicles.indexOf(blocker.tv)) blocker = null;
    tv.blockedBy = blocker ? blocker.tv || blocker : null;
    const shouldYield = (distToPlayer < 11.5 && dotFront > 0.45 && game.wantedStars === 0) || !!blocker ||
      animalAhead(tv.veh.root.position.x, tv.veh.root.position.z, forwardVecX, forwardVecZ, 16, 2.4);
    let gapSlow = false;
    if (!shouldYield) {
      for (const o of trafficVehicles) {
        if (o === tv || o.curve !== tv.curve || o.dir !== tv.dir) continue;
        const ddx = o.veh.root.position.x - tv.veh.root.position.x;
        const ddz = o.veh.root.position.z - tv.veh.root.position.z;
        const along = ddx * forwardVecX + ddz * forwardVecZ;
        if (along > 0 && along < 32 && Math.abs(ddx * forwardVecZ - ddz * forwardVecX) < 2.5) { gapSlow = true; break; }
      }
    }
    if (tv.crashStop > 0) tv.crashStop -= dt;
    // Vooruit kijken: komt er een kruispunt aan, dan één keer beslissen of het voertuig afslaat; zo ja, en ook vlak
    // voor het eind van een weg (afslaan of keren), op tijd afremmen tot bochtsnelheid.
    const junctions = routeJunctions.get(tv.curve) || [];
    const aheadOf = (u) => {
      let d = (u - tv.u) * tv.dir;
      if (tv.isClosed) d = ((d % 1) + 1) % 1;
      return d * tv.curveLength;
    };
    tv.switchCd = (tv.switchCd || 0) - dt;
    if (!tv.path && !tv.plan && !tv.endPlan && tv.switchCd <= 0) { // het eind van de weg is al gekozen: geen tweede bocht
      let best = null;
      for (const j of junctions) {
        const a = aheadOf(j.u);
        if (a > 1 && a < 34 && (!best || a < best.a)) best = { j, a };
      }
      if (best) {
        // alleen afslaan als de richtingaanwijzer nog ruim op tijd aan kan (in Downtown liggen de kruisingen dicht bij elkaar)
        tv.plan = { j: best.j, turn: Math.random() < 0.45 && best.a > Math.max(tv.currentSpeed, 4) * 1.8 + 3 };
        // afslaan: op tijd de richtingaanwijzer aan, naar de kant van de nieuwe weg
        // rijrichting waar de bocht begint (net voor het kruispunt; de weg kan tot daar nog buigen)
        let uSw = best.j.u - tv.dir * (1.2 / tv.curveLength);
        uSw = tv.isClosed ? ((uSw % 1) + 1) % 1 : THREE.MathUtils.clamp(uSw, 0, 1);
        const jt = tv.curve.getTangentAt(uSw);
        const jl = Math.hypot(jt.x, jt.z) || 1;
        const jx = (jt.x / jl) * tv.dir;
        const jz = (jt.z / jl) * tv.dir;
        const T = tv.plan.turn ? turnTarget(tv, best.j, jx, jz) : null;
        if (tv.plan.turn && !T) tv.plan.turn = false;
        tv.plan.T = T;
        tv.plan.side = T ? turnSide(jx, jz, T.pose) : 0;
      }
    }
    // aan het eind van de weg: ruim van tevoren kiezen (doorrijden naar de aansluitende weg of keren) en aangeven
    // (niet zolang er nog een afslag op een kruispunt gepland staat: eerst die, één bocht tegelijk aangeven)
    if (!tv.isClosed && !tv.path && !tv.endPlan && !(tv.plan && tv.plan.turn) && (tv.dir > 0 ? 0.96 - tv.u : tv.u - 0.04) * tv.curveLength < 30) {
      const atEnd = tv.dir > 0 ? 1 : 0;
      const endPt = tv.curve.getPointAt(atEnd);
      const endJ = junctions.filter((j) => {
        if (Math.abs(j.u - atEnd) * tv.curveLength >= 30) return false;
        const q = j.to.curve.getPointAt(j.uTo);
        return Math.hypot(q.x - endPt.x, q.z - endPt.z) < 12; // de aansluitende weg begint hier, niet verderop
      });
      const j = endJ.length && Math.random() < 0.8 ? endJ[Math.floor(Math.random() * endJ.length)] : null;
      // rijrichting waar de bocht begint (bij u = 0,96 of 0,04; de weg kan tot daar nog buigen)
      const et = tv.curve.getTangentAt(atEnd ? 0.96 : 0.04);
      const el = Math.hypot(et.x, et.z) || 1;
      const ex = (et.x / el) * tv.dir;
      const ez = (et.z / el) * tv.dir;
      const T = j ? turnTarget(tv, j, ex, ez) : null;
      // doorrijden: knipperen als de weg echt afbuigt; keren: links
      const side = T ? (T.pose.hx * ex + T.pose.hz * ez < 0.9 ? turnSide(ex, ez, T.pose) : 0) : -1;
      tv.endPlan = { j: T ? j : null, T, side };
    }
    let target = shouldYield || tv.crashStop > 0 ? 0 : tv.cruiseSpeed * (gapSlow ? 0.82 : 1);
    if (tv.path) target = Math.min(target, tv.path.maxSpeed);
    else {
      // afremmen naar de bocht: hoe dichterbij, hoe langzamer (rustig, zonder noodstop)
      const slowTo = (dist, v) => { target = Math.min(target, v + Math.max(0, dist - 4) * 0.55); };
      if (tv.plan && tv.plan.turn) slowTo(aheadOf(tv.plan.j.u), TURN_SPEED);
      // scherpe bocht in de weg zelf: zo langzaam dat het voertuig rustig draait
      const t0 = tv.curve.getTangentAt(tv.u);
      for (const look of [6, 14]) {
        let ul = tv.u + (look / tv.curveLength) * tv.dir;
        ul = tv.isClosed ? ((ul % 1) + 1) % 1 : THREE.MathUtils.clamp(ul, 0, 1);
        const t1 = tv.curve.getTangentAt(ul);
        const bend = Math.abs(Math.atan2(t0.x * t1.z - t0.z * t1.x, t0.x * t1.x + t0.z * t1.z));
        if (bend > 0.05) target = Math.min(target, Math.max(TURN_SPEED, (MAX_YAW_RATE * look) / bend));
      }
      if (!tv.isClosed) slowTo(((tv.dir > 0 ? 0.96 - tv.u : tv.u - 0.04)) * tv.curveLength, TURN_SPEED);
      // verkeerslicht op rood (of oranje en nog rustig te stoppen): voor de stopstreep stilstaan
      const toLine = signalStopAhead(tv.veh.root.position.x, tv.veh.root.position.z, forwardVecX, forwardVecZ, (tv.veh.length || 5.2) / 2, tv.currentSpeed);
      if (toLine < Infinity) target = Math.min(target, toLine < 0.4 ? 0 : Math.max(0, toLine - 0.4) * 0.6);
    }
    tv.currentSpeed = THREE.MathUtils.lerp(tv.currentSpeed, target, (tv.crashStop > 0 ? 9 : 6) * dt);

    if (!tv.path) tv.u += ((tv.currentSpeed * dt) / tv.curveLength) * tv.dir;
    // op het kruispunt: het plan uitvoeren
    if (tv.plan && !tv.path) {
      const a = aheadOf(tv.plan.j.u);
      if (a < 1.2 || a > tv.curveLength * 0.9) {
        const atEndJ = !tv.isClosed && Math.abs(tv.plan.j.u - (tv.dir > 0 ? 1 : 0)) * tv.curveLength < 30;
        if (tv.plan.turn && !switchTrafficRoute(tv, tv.plan.j, forwardVecX, forwardVecZ, tv.plan.T) && atEndJ) {
          // niet gelukt (voorrang) en de weg houdt hier op: aan het eind dezelfde afslag nemen die werd aangegeven
          tv.endPlan = { j: tv.plan.j, T: tv.plan.T, side: tv.plan.side };
        }
        tv.plan = null;
        tv.switchCd = 3;
      }
    }
    if (tv.isClosed) {
      tv.u = ((tv.u % 1) + 1) % 1;
    } else if (!tv.path && (tv.u >= 0.96 || tv.u <= 0.04)) {
      // aan het eind van de weg: meestal doorrijden naar de aansluitende weg, anders keren
      // de keuze is al eerder gemaakt (endPlan, hierboven), zodat de richtingaanwijzer op tijd aan was
      const plannedJ = tv.endPlan && tv.endPlan.j;
      const plannedT = tv.endPlan && tv.endPlan.T;
      tv.endPlan = null;
      if (plannedJ && switchTrafficRoute(tv, plannedJ, forwardVecX, forwardVecZ, plannedT)) {
        // doorgereden naar de aansluitende weg
      } else {
        tv.u = tv.u >= 0.96 ? 0.96 : 0.04;
        startUTurn(tv);
      }
    }

    const pt = tv.curve.getPointAt(tv.u);
    const tan = tv.curve.getTangentAt(tv.u);
    const len2D = Math.hypot(tan.x, tan.z) || 1;
    const tx = (tan.x / len2D) * tv.dir;
    const tz = (tan.z / len2D) * tv.dir;
    const rX = -tz;
    const rZ = tx;
    const laneDist = Math.abs(tv.laneOffset);

    const bInf = tv.bridgeFn(tv.u);
    const yPos = tv.elevFn(tv.u) + bInf.archY + 0.10;
    const lookU = THREE.MathUtils.clamp(tv.u + 0.006 * tv.dir, 0, 1);
    const yAhead = tv.elevFn(lookU) + tv.bridgeFn(lookU).archY + 0.10;

    let posX = pt.x + rX * laneDist;
    let posY = yPos;
    let posZ = pt.z + rZ * laneDist;
    let yaw = Math.atan2(tx, tz);
    let pitch = -Math.atan2(yAhead - yPos, tv.curveLength * 0.006);
    if (tv.path) {
      // in een bocht: de kromme volgen (afslaan of keren)
      const pa = tv.path;
      tv.currentSpeed = Math.min(tv.currentSpeed, pa.maxSpeed + 0.5);
      pa.s += tv.currentSpeed * dt;
      const k = Math.min(1, pa.s / pa.len);
      const q = bezier(pa.P, k);
      posX = q.x;
      posZ = q.z;
      posY = THREE.MathUtils.lerp(pa.y0, pa.y3, k);
      if (Math.hypot(q.tx, q.tz) > 1e-4) yaw = Math.atan2(q.tx, q.tz);
      else yaw = tv.veh.root.rotation.y;
      pitch = 0;
      if (k >= 1) tv.path = null;
    }
    setAlignedTransform(tv.veh.root, posX, posY, posZ, yaw, pitch);
    tv.veh.wheels.forEach((w) => { w.rotation.x += (tv.currentSpeed * dt) / 0.46; });
    tv.blinkT = (tv.blinkT || tvIdx * 0.13) + dt;
    // richtingaanwijzer: in een bocht wat bij het begin ervan aan stond; anders het eerstvolgende plan (een afslag
    // op het kruispunt gaat voor het eind van de weg); na de bocht uit
    if (tv.path) {
      if (tv.signalPath !== tv.path) { tv.signalPath = tv.path; tv.pathSignal = tv.signal || 0; }
      tv.signal = tv.pathSignal;
    } else {
      tv.signalPath = null;
      tv.signal = tv.plan && tv.plan.turn ? tv.plan.side : tv.endPlan ? tv.endPlan.side : 0;
    }
    setTurnSignal(tv.veh, tv.signal, tv.blinkT);
    if (distToPlayer < 180 && tv.currentSpeed > 0.5) {
      handleVehicleImpacts(tv.veh.root.position.x, tv.veh.root.position.z, tv.veh.radius, tx * tv.currentSpeed, tz * tv.currentSpeed, tv.veh.stats?.mass ?? 1.0, {
        brake(f) { tv.currentSpeed *= f; }
      });
    }

    const dx = px - tv.veh.root.position.x;
    const dz = pz - tv.veh.root.position.z;
    const dist = Math.hypot(dx, dz);
    const minDist = game.playerVeh.radius + tv.veh.radius;
    if (dist < minDist && dist > 0.001) {
      const push = minDist - dist;
      // naderingssnelheid (speler tegen verkeer) voor schudden, trillen en deuk (player/impact-feel.js)
      if (tv.hitCooldown <= 0) playerImpact(-((carState.vx - tx * tv.currentSpeed) * dx + (carState.vz - tz * tv.currentSpeed) * dz) / dist, -dx, -dz);
      game.playerVeh.root.position.x += (dx / dist) * push;
      game.playerVeh.root.position.z += (dz / dist) * push;
      carState.vx = (dx / dist) * Math.max(9, totalSpeed * 0.55);
      carState.vz = (dz / dist) * Math.max(9, totalSpeed * 0.55);

      if (tv.hitCooldown <= 0 && totalSpeed > 2.5) {
        // de andere auto krijgt een klap naar snelheid en gewicht: schiet opzij, helt over, stopt even en toetert
        const tr = bumpVehicle(tv.veh, -dx, -dz, totalSpeed, 1300 * (game.playerVeh.stats?.mass ?? 1));
        tv.crashStop = 1.4 + Math.min(2.5, tr * 0.2);
        crashSmoke((px + tv.veh.root.position.x) / 2, tv.veh.root.position.y, (pz + tv.veh.root.position.z) / 2, tr);
        if (totalSpeed > 5.0) {
          tv.hitCooldown = 1.6;
          sound.playImpact('small');
          sound.playHorn();
          addCrimeHeat(55, `Crashed into ${tv.veh.name}`);
        }
      }
    }
  });
}

// Sfeer bij de voertuigen: remlichten, uitlaatwolkjes, ruitenwissers, stopbord van de schoolbus
export function updateVehicleAmbience(dt, elapsed, px, pz, totalSpeed) {
  {
    // wissers bij regen en bij sneeuw (ook in de winter, als het sneeuwt)
    const raining = weatherIndex === 1 || weatherIndex === 2 || isChristmasMode;
    const smoke = (p) => spawnParticle(p.clone(), 'smoke', 0.35);
    const mood = (veh, spd) => {
      updateVehicleMood(veh, dt, elapsed, spd, veh.prevSpeed ?? spd, raining, smoke);
      veh.prevSpeed = spd;
    };
    if (!flight.active) mood(game.playerVeh, totalSpeed);
    trafficVehicles.forEach((tv) => {
      if ((tv.veh.root.position.x - px) ** 2 + (tv.veh.root.position.z - pz) ** 2 < 160 * 160) mood(tv.veh, tv.currentSpeed);
    });
    parkedCars.forEach((pv) => { if (pv.body.userData.schoolBus) { pv.parked = true; mood(pv, 0); } });
    // politieauto's (snelheid uit de verplaatsing sinds het vorige beeld)
    policePool.forEach((u) => {
      const r = u.veh.root;
      if (!r.visible || (r.position.x - px) ** 2 + (r.position.z - pz) ** 2 > 160 * 160) return;
      const prev = u.veh.prevPos || (u.veh.prevPos = r.position.clone());
      const spd = dt > 0 ? Math.hypot(r.position.x - prev.x, r.position.z - prev.z) / dt : 0;
      prev.copy(r.position);
      mood(u.veh, spd);
    });
  }
}

// Botsreacties (na het plaatsen van verkeer en politie, zodat de klap op het hele voertuig met wielen werkt)
export function updateVehicleBumps(dt) {
  trafficVehicles.forEach((tv) => updateVehicleBump(tv.veh, dt));
  parkedCars.forEach((pv) => updateVehicleBump(pv, dt, (x, z) => getDriveHeightAndWaterState(x, z).height));
  policePool.forEach((u) => updateVehicleBump(u.veh, dt));
  resolveVehicleContacts(); // doorduwen: geduwde auto's duwen de volgende (physics/impacts.js)
}
