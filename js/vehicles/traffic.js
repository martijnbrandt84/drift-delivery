// =========================================================
// BURGERVERKEER: routes met afslaan op kruispunten, afstand houden, botsen met de speler,
// sfeer (remlichten, uitlaat, ruitenwissers) en botsreacties.
// =========================================================
// Staat er een ander voertuig in de rijbaan vlak voor een voertuig? (verkeer en politie remmen dan af)
// self: het eigen voertuig (root), zodat het zichzelf niet ziet.
import * as THREE from 'three';
import { sound } from '../core/audio.js';
import { spawnParticle } from '../core/effects.js';
import { setAlignedTransform } from '../core/scene-setup.js';
import { isChristmasMode, weatherIndex } from '../core/ui-controls.js';
import { crashSmoke, handleVehicleImpacts } from '../physics/impacts.js';
import { carState, game } from '../player/state.js';
import { addCrimeHeat } from '../player/wanted.js';
import { animalAhead } from '../wildlife/wildlife-ai.js';
import { getDriveHeightAndWaterState } from '../world/drive-surface.js';
import { PLANE_BODY_R, flight, planeObject, planeOnGroundLevel } from './flight.js';
import { bumpVehicle, parkedCars, policePool, trafficVehicles, updateVehicleBump, updateVehicleMood } from './vehicles.js';

export const vehicleRoots = [];
export function collectVehicleRoots() {
  vehicleRoots.length = 0;
  trafficVehicles.forEach((tv) => vehicleRoots.push({ root: tv.veh.root, r: tv.veh.radius, tv }));
  policePool.forEach((u) => { if (u.veh.root.visible) vehicleRoots.push({ root: u.veh.root, r: u.veh.radius }); });
  // geparkeerde auto's tellen alleen als ze van hun plek zijn geduwd (dan kunnen ze op de weg staan)
  parkedCars.forEach((p) => {
    if (!p.home) p.home = { x: p.root.position.x, z: p.root.position.z };
    if (Math.hypot(p.root.position.x - p.home.x, p.root.position.z - p.home.z) > 0.8) vehicleRoots.push({ root: p.root, r: p.radius });
  });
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
const lerpAngle = (a, b, k) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
};
// is het stuk weg waar een afslaand voertuig uitkomt vrij? (anders rijdt het door een ander heen)
function routeSpotFree(tv, j) {
  const p = j.to.curve.getPointAt(j.uTo);
  return !trafficVehicles.some((o) => o !== tv && Math.hypot(o.veh.root.position.x - p.x, o.veh.root.position.z - p.z) < 18);
}
// een voertuig laten afslaan naar een andere weg (met een vloeiende overgang van positie en richting)
function switchTrafficRoute(tv, j, headX, headZ) {
  if (!routeSpotFree(tv, j)) return false;
  const r = j.to;
  const tan = r.curve.getTangentAt(j.uTo);
  const l = Math.hypot(tan.x, tan.z) || 1;
  const d = (tan.x / l) * headX + (tan.z / l) * headZ;
  let dir = Math.abs(d) > 0.35 ? Math.sign(d) : (Math.random() < 0.5 ? -1 : 1);
  if (!r.isClosed) {
    if (j.uTo < 0.06) dir = 1;
    else if (j.uTo > 0.94) dir = -1;
  }
  const p = tv.veh.root.position;
  tv.blend = { x: p.x, y: p.y, z: p.z, yaw: tv.veh.root.rotation.y, t: 0 };
  tv.curve = r.curve;
  tv.elevFn = r.elevFn;
  tv.bridgeFn = r.bridgeFn;
  tv.isClosed = r.isClosed;
  tv.curveLength = r.length;
  tv.u = THREE.MathUtils.clamp(j.uTo, r.isClosed ? 0 : 0.04, r.isClosed ? 1 : 0.96);
  tv.dir = dir;
  tv.laneOffset = dir * Math.abs(tv.laneOffset);
  tv.switchCd = 5;
  return true;
}

// Elk beeld: het verkeer laten rijden (px, pz: positie van de speler; totalSpeed: snelheid van de speler)
export function updateTraffic(dt, px, pz, totalSpeed) {
  collectVehicleRoots();
  trafficVehicles.forEach((tv, tvIdx) => {
    if (tv.hitCooldown > 0) tv.hitCooldown -= dt;

    const distToPlayer = Math.hypot(px - tv.veh.root.position.x, pz - tv.veh.root.position.z);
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
    const target = shouldYield || tv.crashStop > 0 ? 0 : tv.cruiseSpeed * (gapSlow ? 0.82 : 1);
    tv.currentSpeed = THREE.MathUtils.lerp(tv.currentSpeed, target, (tv.crashStop > 0 ? 9 : 6) * dt);

    tv.u += ((tv.currentSpeed * dt) / tv.curveLength) * tv.dir;
    tv.switchCd = (tv.switchCd || 0) - dt;
    const junctions = routeJunctions.get(tv.curve) || [];
    // op een kruispunt: soms afslaan
    if (tv.switchCd <= 0) {
      for (const j of junctions) {
        let du = Math.abs(tv.u - j.u);
        if (tv.isClosed) du = Math.min(du, 1 - du);
        if (du * tv.curveLength < 1.5) {
          tv.switchCd = 4;
          if (Math.random() < 0.45) switchTrafficRoute(tv, j, forwardVecX, forwardVecZ);
          break;
        }
      }
    }
    if (tv.isClosed) {
      tv.u = ((tv.u % 1) + 1) % 1;
    } else if (tv.u >= 0.96 || tv.u <= 0.04) {
      // aan het eind van de weg: meestal doorrijden naar de aansluitende weg, anders keren
      const atEnd = tv.u >= 0.96 ? 1 : 0;
      const endJ = junctions.filter((j) => Math.abs(j.u - atEnd) * tv.curveLength < 30);
      if (endJ.length && Math.random() < 0.8 && switchTrafficRoute(tv, endJ[Math.floor(Math.random() * endJ.length)], forwardVecX, forwardVecZ)) {
        // doorgereden naar de aansluitende weg
      } else if (tv.u >= 0.96) { tv.u = 0.96; tv.dir = -1; tv.laneOffset = -Math.abs(tv.laneOffset); }
      else { tv.u = 0.04; tv.dir = 1; tv.laneOffset = Math.abs(tv.laneOffset); }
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
    if (tv.blend) {
      tv.blend.t += dt;
      const k = THREE.MathUtils.smoothstep(tv.blend.t, 0, 0.9);
      posX = THREE.MathUtils.lerp(tv.blend.x, posX, k);
      posY = THREE.MathUtils.lerp(tv.blend.y, posY, k);
      posZ = THREE.MathUtils.lerp(tv.blend.z, posZ, k);
      yaw = lerpAngle(tv.blend.yaw, yaw, k);
      if (k >= 1) tv.blend = null;
    }
    setAlignedTransform(tv.veh.root, posX, posY, posZ, yaw, -Math.atan2(yAhead - yPos, tv.curveLength * 0.006));
    tv.veh.wheels.forEach((w) => { w.rotation.x += (tv.currentSpeed * dt) / 0.46; });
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
}
