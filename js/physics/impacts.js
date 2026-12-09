// =========================================================
// AANRIJDEN: losse objecten, bomen, struiken, heggen, dieren en het vliegtuig tegen voertuigen.
// Dezelfde regels voor de speler, het verkeer, de politie en het vliegtuig.
// =========================================================
import * as THREE from 'three';
import { refreeze, thaw } from '../core/static.js';
import { sound } from '../core/audio.js';
import { spawnParticle } from '../core/effects.js';
import { isChristmasMode } from '../core/ui-controls.js';
import { hitCows } from '../places/farm.js';
import { carState, game } from '../player/state.js';
import { addCrimeHeat } from '../player/wanted.js';
import { crashPlane, flight, PLANE_BODY_R, planeGearH, planeOnGroundLevel, stopPlaneAgainst } from '../vehicles/flight.js';
import { bumpVehicle, parkedCars, policePool, trafficVehicles } from '../vehicles/vehicles.js';
import { hitAnimals } from '../wildlife/wildlife-ai.js';
import { WATER_LEVEL } from '../world/roads.js';
import { getTerrainHeight } from '../world/terrain.js';
import { blockByColliders, destructibles, destructiblesNear, syncInstancedDestructible } from './demolition.js';
import { getDriveHeightAndWaterState } from '../world/drive-surface.js';
import { playerImpact } from '../player/impact-feel.js';

const tempQuat = new THREE.Quaternion();

// isPlane: het vliegtuig (taxiënd of laag vliegend); alt = hoogte boven de grond. Remmen gaat dan via flight.speed.
// Donkergrijze rookwolkjes bij een harde aanrijding (transfer: de snelheid die het geraakte voertuig meekrijgt)
export function crashSmoke(x, y, z, transfer) {
  if (transfer < 6) return;
  const n = Math.min(10, Math.round(transfer * 0.6));
  for (let k = 0; k < n; k++) {
    spawnParticle(new THREE.Vector3(x + (Math.random() - 0.5) * 1.4, y + 0.8 + Math.random() * 0.6, z + (Math.random() - 0.5) * 1.4), 'blacksmoke', 0.8 + Math.random() * 0.8);
  }
}

// Dieren aanrijden (wilde dieren en koeien): remmen, eventueel terugduwen, geluid en een beetje politie-aandacht.
// brakeTarget: een ander voertuig (politie, verkeer) met een eigen brake(f); dan geen politie-aandacht.
export function handleAnimalImpacts(x, z, r, velX, velZ, vehicleKg, isPlane = false, brakeTarget = null) {
  const a = hitAnimals(x, z, r, velX, velZ, vehicleKg);
  const c = hitCows(x, z, r, velX, velZ, vehicleKg);
  const brake = a.brake * c.brake;
  const hit = a.hit || c.hit;
  if (hit) {
    if (!brakeTarget) {
      sound.playImpact('small');
      addCrimeHeat(10, `${hit} hit`);
    } else if (nearPlayer(x, z, 45)) sound.playImpact('small');
    for (let k = 0; k < 4; k++) spawnParticle(new THREE.Vector3(x, getTerrainHeight(x, z) + 0.8, z), 'leaf', 0.8);
  }
  if (brakeTarget) {
    if (brake < 1) brakeTarget.brake(brake);
    return { pushX: a.pushX + c.pushX, pushZ: a.pushZ + c.pushZ };
  }
  // een aanvallende beer geeft de auto een flinke duw
  if (a.shoveX || a.shoveZ) {
    carState.vx += a.shoveX;
    carState.vz += a.shoveZ;
  }
  if (isPlane) {
    if (brake < 1) flight.speed *= brake;
    return { pushX: 0, pushZ: 0 };
  }
  if (brake < 1) {
    carState.vx *= brake;
    carState.vz *= brake;
  }
  return { pushX: a.pushX + c.pushX, pushZ: a.pushZ + c.pushZ };
}

// Vliegtuig en voertuigen rijden niet door elkaar heen.
//  - de auto van de speler (als je niet vliegt) botst tegen het vliegtuig op of vlak boven de grond
//  - vliegt of taxiet de speler: tegen verkeer, politie of geparkeerde auto's is snel een crash en langzaam een
//    duw (het vliegtuig staat dan stil); de auto krijgt een klap
export function handlePlaneVehicleContacts() {
  if (!planeOnGroundLevel()) return;
  if (!flight.active) {
    const p = game.playerVeh.root.position;
    const dx = p.x - flight.x;
    const dz = p.z - flight.z;
    const minD = game.playerVeh.radius + PLANE_BODY_R;
    const d = Math.hypot(dx, dz);
    if (d < minD && d > 0.001) {
      p.x += (dx / d) * (minD - d);
      p.z += (dz / d) * (minD - d);
      const into = carState.vx * (dx / d) + carState.vz * (dz / d);
      if (into < 0) {
        if (-into > 6) sound.playImpact('small');
        carState.vx -= into * (dx / d) * 1.3;
        carState.vz -= into * (dz / d) * 1.3;
      }
    }
    return;
  }
  if (flight.crashTimer > 0) return;
  const others = [];
  trafficVehicles.forEach((tv) => others.push({ veh: tv.veh, tv }));
  policePool.forEach((u) => { if (u.veh.root.visible) others.push({ veh: u.veh }); });
  parkedCars.forEach((pv) => others.push({ veh: pv, parked: true }));
  for (const o of others) {
    const q = o.veh.root.position;
    const dx = flight.x - q.x;
    const dz = flight.z - q.z;
    const minD = PLANE_BODY_R + o.veh.radius;
    const d = Math.hypot(dx, dz);
    if (d >= minD || d < 0.001) continue;
    if (Math.abs(q.y - (flight.y - planeGearH())) > 2.5) continue; // eronder of erboven (brug)
    const tr = bumpVehicle(o.veh, -dx, -dz, Math.max(4, flight.speed), 1600);
    if (o.parked) o.veh.parked = true;
    if (o.tv) o.tv.crashStop = 1.4 + Math.min(2.5, tr * 0.2);
    if (flight.speed > 9) {
      crashSmoke((flight.x + q.x) / 2, q.y, (flight.z + q.z) / 2, Math.max(8, tr));
      crashPlane(flight.airborne ? 'Crash! You flew into a car' : 'Crash! You taxied into a car');
      addCrimeHeat(40, 'Plane hit a car');
      return;
    }
    // alleen stoppen als het vliegtuig naar de auto toe rijdt (wegdraaien en wegrijden blijft mogelijk)
    const towards = -(Math.sin(flight.heading) * dx + Math.cos(flight.heading) * dz) / d;
    if (towards > 0.2 && flight.speed > 0.3) sound.playImpact('small');
    stopPlaneAgainst((dx / d) * (minD - d), (dz / d) * (minD - d), towards > 0.2);
  }
}

export function nearPlayer(x, z, r) {
  const p = game.playerVeh.root.position;
  return (p.x - x) ** 2 + (p.z - z) ** 2 < r * r;
}

// Dezelfde botsregels voor andere voertuigen (politie, verkeer): objecten, bomen, heggen en dieren reageren,
// het voertuig remt af naar gewicht. target: { brake(f) } om de eigen snelheid te verlagen.
// Geeft een terugduw (zware dieren) terug.
export function handleVehicleImpacts(x, z, r, velX, velZ, vehicleMass, target) {
  handleDestructibleImpacts(x, z, r, velX, velZ, vehicleMass, false, 0, false, target);
  return handleAnimalImpacts(x, z, r, velX, velZ, 1300 * vehicleMass, false, target);
}

export function handleDestructibleImpacts(moverX, moverZ, moverRadius, velX, velZ, vehicleMass = 1.0, isPlayer = false, alt = 0, isPlane = false, brakeTarget = null) {
  const speed = Math.hypot(velX, velZ);
  const maxCheckSq = (moverRadius + 2.2) ** 2;
  const byPlayer = isPlayer || isPlane;
  // geluid ook bij andere voertuigen, als de speler in de buurt is
  const audible = byPlayer || nearPlayer(moverX, moverZ, 45);
  const brakeMover = (f) => {
    if (isPlane) flight.speed *= f;
    else if (isPlayer) {
      carState.vx *= f;
      carState.vz *= f;
    } else if (brakeTarget) brakeTarget.brake(f);
  };

  const season = isChristmasMode ? 'winter' : 'autumn';
  // alleen de objecten in de buurt (raster in demolition.js), niet elk beeld alle duizenden
  const near = destructiblesNear(moverX, moverZ, moverRadius + 2.2);
  for (let i = 0; i < near.length; i++) {
    const d = near[i];
    if (!d.intact) continue;
    if (d.season && d.season !== season) continue;

    const dx = moverX - d.x;
    const dz = moverZ - d.z;
    const dSq = dx * dx + dz * dz;
    if (dSq > maxCheckSq) continue;

    const dist = Math.sqrt(dSq);
    if (dist >= moverRadius + d.r) continue;
    // een vliegtuig in de lucht raakt alleen boomtoppen (tot ~8 m) en geen lage dingen
    if (isPlane && alt > (d.kind === 'tree' ? 8.0 : 2.2)) continue;

    if (d.kind === 'shrub') {
      if (speed > 0.6) {
        d.intact = false;
        thaw(d.mesh); // vastgezet object mag nu bewegen (core/static.js)
        d.activeAnim = false;
        d.respawnTimer = 28.0;
        d.mesh.scale.set(d.origScale.x * 1.32, d.origScale.y * (d.squashY ?? 0.15), d.origScale.z * 1.32);
        for (let k = 0; k < 3; k++) spawnParticle(new THREE.Vector3(d.x, d.y + 0.4, d.z), 'leaf', 0.9);
        if (byPlayer) game.chaosScore += 12;
        if (audible) sound.playImpact('shrub');
        // door een struik of heg ploegen kost een beetje vaart (een heg iets meer dan een losse struik)
        brakeMover(1 - Math.min(0.06, (d.label === 'Hedge' ? 0.05 : 0.03) / vehicleMass));
      }
      continue;
    }

    if (d.kind === 'tree') {
      if (speed > 3.2) {
        d.intact = false;
        thaw(d.mesh); // vastgezet object mag nu bewegen (core/static.js)
        d.activeAnim = true;
        d.respawnTimer = 32.0;

        const pushX = speed > 1 ? velX : (d.x - moverX);
        const pushZ = speed > 1 ? velZ : (d.z - moverZ);
        const pLen = Math.hypot(pushX, pushZ) || 1;
        d.fallAxis.set(pushZ / pLen, 0, -pushX / pLen).normalize();
        d.fallAngle = 0.06;
        d.fallVel = Math.min(4.2, 1.4 + speed * 0.08);

        for (let k = 0; k < 4; k++) spawnParticle(new THREE.Vector3(d.x, d.y + 1.2, d.z), 'chip', 1.1);

        if (audible) sound.playImpact('tree');
        if (isPlayer) playerImpact(speed * 0.6, d.x - moverX, d.z - moverZ); // een boom geeft mee: een lichtere klap
        if (byPlayer) addCrimeHeat(d.crimePts, `${d.label} knocked over`);
        // grotere bomen remmen meer af; een zwaar voertuig merkt er minder van
        const size = THREE.MathUtils.clamp(d.origScale.y, 0.6, 1.6);
        brakeMover(THREE.MathUtils.clamp(1 - (0.1 * size) / vehicleMass, 0.8, 0.96));
      } else if (isPlayer && dist > 0.001) {
        const push = moverRadius + d.r - dist;
        game.playerVeh.root.position.x += (dx / dist) * push;
        game.playerVeh.root.position.z += (dz / dist) * push;
      }
      continue;
    }

    if (d.kind === 'small') {
      // Gewicht telt mee: hoe zwaarder het object t.o.v. de auto, hoe minder ver het gaat en hoe meer de auto afremt.
      // Zware dingen (hooibaal, uitstalling) moet je met wat vaart raken; ze schuiven en kantelen eerder dan dat ze vliegen.
      const carKg = 1300 * vehicleMass;
      const objKg = d.mass ?? 40;
      if (speed > 2.0 + objKg / 90) {
        d.intact = false;
        thaw(d.mesh); // vastgezet object mag nu bewegen (core/static.js)
        d.activeAnim = true;
        d.sliding = false;
        d.respawnTimer = 25.0;

        const share = THREE.MathUtils.clamp(carKg / (carKg + objKg * 9), 0.06, 0.85);
        const launchSpeed = speed * share;
        const dirLen = Math.hypot(velX, velZ) || 1;
        const spread = launchSpeed * 0.18;
        d.vx = (velX / dirLen) * launchSpeed + (Math.random() - 0.5) * spread;
        d.vz = (velZ / dirLen) * launchSpeed + (Math.random() - 0.5) * spread;
        const hop = THREE.MathUtils.clamp(1 - objKg / 300, 0.15, 1);
        d.vy = (1.2 + Math.min(4.5, launchSpeed * 0.32)) * hop;
        const spinScale = Math.min(1, launchSpeed / 9) / Math.sqrt(Math.max(1, objKg / 15));
        d.spinX = ((Math.random() - 0.5) * 9.0 + 4.0) * spinScale;
        d.spinZ = (Math.random() - 0.5) * 9.0 * spinScale;

        for (let k = 0; k < 3; k++) spawnParticle(new THREE.Vector3(d.x, d.y + 0.8, d.z), 'chip', 0.95);

        if (audible) sound.playImpact('small');
        if (byPlayer) addCrimeHeat(d.crimePts, d.label);
        brakeMover(1 - Math.min(0.55, (objKg / carKg) * 2.2));
      } else if (isPlayer && dist > 0.001) {
        const push = moverRadius + d.r - dist;
        game.playerVeh.root.position.x += (dx / dist) * push;
        game.playerVeh.root.position.z += (dz / dist) * push;
      }
    }
  }
}

// Omvallende bomen en wegvliegende/glijdende losse objecten; na een tijdje (als de speler ver genoeg weg is) staan
// ze weer op hun plek.
export function updateKnockedObjects(dt, px, pz) {
  for (let i = 0; i < destructibles.length; i++) {
    const d = destructibles[i];
    if (d.intact) continue;

    if (d.activeAnim) {
      if (d.kind === 'tree') {
        d.fallVel += (5.2 + Math.sin(d.fallAngle) * 9.5) * dt;
        d.fallAngle += d.fallVel * dt;

        const maxTilt = Math.PI * 0.47;
        if (d.fallAngle >= maxTilt) {
          d.fallAngle = maxTilt;
          if (d.fallVel > 1.8) d.fallVel = -d.fallVel * 0.22;
          else d.activeAnim = false;
        }

        tempQuat.setFromAxisAngle(d.fallAxis, d.fallAngle);
        d.mesh.quaternion.copy(tempQuat).multiply(d.origQuat);
      } else if (d.kind === 'small') {
        knockOnFromObject(d); // raakt het object onderweg iets, dan gaat dat ook om (cascade)
        if (d.sliding) {
          // na de landing nog even over de grond glijden en dan stil liggen
          const fr = Math.exp(-5.5 * dt);
          d.vx *= fr;
          d.vz *= fr;
          d.spinX *= fr;
          d.spinZ *= fr;
          d.mesh.position.x += d.vx * dt;
          d.mesh.position.z += d.vz * dt;
          d.mesh.rotation.x += d.spinX * dt * 0.3;
          d.mesh.rotation.z += d.spinZ * dt * 0.3;
          d.mesh.position.y = Math.max(WATER_LEVEL, getTerrainHeight(d.mesh.position.x, d.mesh.position.z)) + 0.2;
          if (Math.hypot(d.vx, d.vz) < 0.25) { d.sliding = false; d.activeAnim = false; }
        } else {
          d.vy -= 22.0 * dt;
          d.mesh.position.x += d.vx * dt;
          d.mesh.position.y += d.vy * dt;
          d.mesh.position.z += d.vz * dt;
          d.mesh.rotation.x += d.spinX * dt;
          d.mesh.rotation.z += d.spinZ * dt;

          const floorY = Math.max(WATER_LEVEL, getTerrainHeight(d.mesh.position.x, d.mesh.position.z));
          if (d.mesh.position.y <= floorY + 0.22 && d.vy < 0) {
            if (Math.abs(d.vy) > 3.5) {
              d.vy *= -0.3;
              d.vx *= 0.6;
              d.vz *= 0.6;
            } else {
              d.vy = 0;
              d.mesh.position.y = floorY + 0.2;
              d.sliding = true;
            }
          }
        }
      }
    } else {
      d.respawnTimer -= dt;
      if (d.respawnTimer <= 0) {
        if ((px - d.origX) ** 2 + (pz - d.origZ) ** 2 > 196) {
          d.intact = true;
          d.x = d.origX; d.y = d.origY; d.z = d.origZ;
          if (d.origPos) d.mesh.position.copy(d.origPos);
          else d.mesh.position.set(d.origX, d.origY, d.origZ);
          d.mesh.quaternion.copy(d.origQuat);
          d.mesh.scale.copy(d.origScale);
          refreeze(d.mesh);
        } else {
          d.respawnTimer = 5.0;
        }
      }
    }
    if (d.instRefs) syncInstancedDestructible(d);
  }
}

// =========================================================
// DOORDUWEN (cascade): wat geduwd wordt of wegglijdt, duwt op zijn beurt wat het raakt.
//  - Een geparkeerde auto die wordt weggeduwd of wegglijdt en tegen een andere auto komt, staat er nooit in: de
//    andere auto schuift mee (naar gewicht) en krijgt zijn vaart; die kan zo weer de volgende raken.
//  - Een rijdende auto (verkeer, politie) wordt geraakt en stopt even; de geduwde auto stopt ertegen.
//  - Een glijdende auto rijdt losse objecten, struiken en bomen om, net als een rijdende auto.
// Eén plek voor alle voertuigen; elk beeld na de botsreacties (updateVehicleBumps in traffic.js).
// =========================================================
const kgOf = (veh) => 1300 * (veh.stats?.mass ?? 1);
// Een voertuig als capsule (langwerpig, zoals het echt is): een lijnstuk langs de rijrichting met de halve breedte
// eromheen. Lengte en breedte komen uit het model zelf (de omhullende doos van de carrosserie, één keer gemeten),
// inclusief wat uitsteekt (een ladder in de laadbak). Zo raken auto's in naast elkaar gelegen parkeervakken (2,6 m)
// elkaar niet, en raken ze van voor naar achter precies waar je het ziet.
const _box = new THREE.Box3();
const _part = new THREE.Box3();
const _inv = new THREE.Matrix4();
const _rel = new THREE.Matrix4();
export function vehicleShape(veh) {
  if (veh._shape) return veh._shape;
  veh.root.updateWorldMatrix(true, true);
  _inv.copy(veh.root.matrixWorld).invert();
  _box.makeEmpty();
  (veh.body || veh.root).traverse((o) => {
    // ook onzichtbare delen: een vastgezette auto is tijdelijk samengevoegd met zijn omgeving (core/merge-static.js)
    if (!o.isMesh || !o.geometry || o.material === undefined) return;
    const m = o.material;
    if (m && m.transparent) return; // lichtbundels tellen niet mee
    o.geometry.computeBoundingBox(); // altijd opnieuw: samengevoegde carrosserie heeft een nieuwe vorm
    _rel.multiplyMatrices(_inv, o.matrixWorld);
    _part.copy(o.geometry.boundingBox).applyMatrix4(_rel);
    _box.union(_part);
  });
  if (_box.isEmpty()) {
    veh._shape = { halfW: (veh.trackHalfW ?? 1) + 0.08, z0: -(veh.radius ?? 1.5) * 1.45, z1: (veh.radius ?? 1.5) * 1.45, cx: 0 };
  } else {
    // breedte: minstens tot buiten de wielen (een samengevoegde carrosserie mist soms een zijstuk)
    const halfW = Math.max((_box.max.x - _box.min.x) / 2, (veh.trackHalfW ?? 1) + 0.12);
    veh._shape = { halfW, z0: _box.min.z, z1: _box.max.z, cx: (_box.min.x + _box.max.x) / 2 };
  }
  return veh._shape;
}
function capsule(veh) {
  const sh = vehicleShape(veh);
  const p = veh.root.position;
  const yaw = veh.root.rotation.y;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const rx = fz;
  const rz = -fx;
  const r = sh.halfW;
  const za = Math.min(0, sh.z0 + r);
  const zb = Math.max(0, sh.z1 - r);
  const ox = p.x + rx * sh.cx;
  const oz = p.z + rz * sh.cx;
  return { ax: ox + fx * za, az: oz + fz * za, bx: ox + fx * zb, bz: oz + fz * zb, r };
}
// dichtstbijzijnde punten van twee lijnstukken (2D)
function closestSegSeg(A, B) {
  const d1x = A.bx - A.ax, d1z = A.bz - A.az;
  const d2x = B.bx - B.ax, d2z = B.bz - B.az;
  const rx = A.ax - B.ax, rz = A.az - B.az;
  const a = d1x * d1x + d1z * d1z;
  const e = d2x * d2x + d2z * d2z;
  const f = d2x * rx + d2z * rz;
  let s = 0;
  let t = 0;
  if (a <= 1e-6 && e <= 1e-6) { s = 0; t = 0; } else if (a <= 1e-6) { t = THREE.MathUtils.clamp(f / e, 0, 1); } else {
    const c = d1x * rx + d1z * rz;
    if (e <= 1e-6) { s = THREE.MathUtils.clamp(-c / a, 0, 1); } else {
      const bb = d1x * d2x + d1z * d2z;
      const den = a * e - bb * bb;
      s = den > 1e-6 ? THREE.MathUtils.clamp((bb * f - c * e) / den, 0, 1) : 0;
      t = (bb * s + f) / e;
      if (t < 0) { t = 0; s = THREE.MathUtils.clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = THREE.MathUtils.clamp((bb - c) / a, 0, 1); }
    }
  }
  const px = A.ax + d1x * s, pz = A.az + d1z * s;
  const qx = B.ax + d2x * t, qz = B.az + d2z * t;
  return { dx: qx - px, dz: qz - pz };
}
export function resolveVehicleContacts() {
  const others = [];
  parkedCars.forEach((pv) => others.push({ veh: pv, parked: true }));
  trafficVehicles.forEach((tv) => others.push({ veh: tv.veh, tv }));
  policePool.forEach((u) => { if (u.veh.root.visible) others.push({ veh: u.veh }); });
  others.push({ veh: game.playerVeh, player: true });
  // wat er dit beeld bewoog: geduwd (plek veranderd) of glijdend na een klap
  let moving = new Set();
  parkedCars.forEach((pv) => {
    const p = pv.root.position;
    const b = pv.body?.userData.bump;
    if ((pv.lastX !== undefined && Math.hypot(p.x - pv.lastX, p.z - pv.lastZ) > 0.002) || (b && b.slideV > 0.3)) moving.add(pv);
  });
  // een paar rondes, zodat een rij auto's in één beeld netjes doorschuift
  for (let pass = 0; pass < 4 && moving.size; pass++) {
    const next = new Set();
    moving.forEach((a) => {
      const pa = a.root.position;
      const ba = a.body?.userData.bump;
      // glijdend: objecten, struiken, bomen en dieren op de weg reageren
      if (pass === 0 && ba && ba.slideV > 1.0) {
        handleVehicleImpacts(pa.x, pa.z, a.radius * 0.8, ba.x * ba.slideV, ba.z * ba.slideV, a.stats?.mass ?? 1, { brake(f) { ba.slideV *= f; } });
      }
      for (const o of others) {
        const bv = o.veh;
        if (bv === a || !bv.root) continue;
        const pb = bv.root.position;
        if (Math.abs(pb.y - pa.y) > 2.5) continue; // brug erboven of eronder
        // eerst grof (cirkels), dan de echte vorm (capsules)
        if (Math.hypot(pb.x - pa.x, pb.z - pa.z) > (a.radius + bv.radius) * 1.6) continue;
        const ca = capsule(a);
        const cb = capsule(bv);
        const cl = closestSegSeg(ca, cb);
        let dx = cl.dx;
        let dz = cl.dz;
        let d = Math.hypot(dx, dz);
        const minD = ca.r + cb.r;
        if (d >= minD) continue;
        if (d < 0.001) { dx = pb.x - pa.x; dz = pb.z - pa.z; d = Math.hypot(dx, dz) || 1; }
        const nx = dx / d;
        const nz = dz / d;
        const overlap = minD - d;
        const mA = kgOf(a);
        const mB = kgOf(bv);
        const vInto = ba ? Math.max(0, (ba.x * nx + ba.z * nz) * ba.slideV) : 0;
        if (o.parked) {
          // de andere geparkeerde auto schuift mee, naar verhouding van het gewicht
          thaw(bv.root);
          const shareB = mA / (mA + mB);
          const bx0 = pb.x;
          const bz0 = pb.z;
          pb.x += nx * overlap * shareB;
          pb.z += nz * overlap * shareB;
          const blocked = !!blockByColliders(pb, bx0, bz0, bv.radius * 0.8, pb.y + 0.5);
          pb.y = getDriveHeightAndWaterState(pb.x, pb.z, pb.y).height;
          const backA = blocked ? overlap : overlap * (1 - shareB);
          pa.x -= nx * backA;
          pa.z -= nz * backA;
          // vaart doorgeven: de geraakte auto glijdt verder, de duwende remt af
          if (vInto > 0.6 && !blocked) {
            bv.parked = true;
            const tr = bumpVehicle(bv, nx, nz, vInto, mA);
            if (tr > 0 && ba) {
              ba.slideV *= Math.max(0, (mA - mB) / (mA + mB)) + 0.1;
              crashSmoke((pa.x + pb.x) / 2, pa.y, (pa.z + pb.z) / 2, tr);
              if (nearPlayer(pa.x, pa.z, 45)) sound.playImpact('small');
            }
          } else if (ba && vInto > 0) ba.slideV *= blocked ? 0.2 : 0.6; // alleen afremmen als hij er echt tegenaan glijdt
          next.add(bv);
        } else {
          // rijdend voertuig of de speler: de geduwde auto stopt ertegen; rijdend verkeer krijgt een klap en stopt even
          pa.x -= nx * overlap;
          pa.z -= nz * overlap;
          if (vInto > 1.0 && !o.player) {
            const tr = bumpVehicle(bv, nx, nz, vInto, mA);
            if (o.tv) o.tv.crashStop = Math.max(o.tv.crashStop || 0, 1.2 + Math.min(2, tr * 0.2));
          }
          if (ba && vInto > 0) ba.slideV *= 0.25;
        }
      }
    });
    moving = next; // de volgende ronde alleen de auto's die net zijn verschoven
  }
  parkedCars.forEach((pv) => { pv.lastX = pv.root.position.x; pv.lastZ = pv.root.position.z; });
}

// Een wegvliegend of glijdend los object raakt wat er op zijn pad staat: andere losse objecten, struiken en
// geparkeerde auto's (naar gewicht). Zo valt een rij om, in plaats van dat het object er doorheen vliegt.
export function knockOnFromObject(d) {
  const speed = Math.hypot(d.vx || 0, d.vz || 0);
  if (speed < 2.2) return;
  const p = d.mesh.position;
  const objKg = d.mass ?? 40;
  handleDestructibleImpacts(p.x, p.z, d.r * 0.8, d.vx, d.vz, objKg / 1300, false, 0, false, { brake(f) { d.vx *= f; d.vz *= f; } });
  for (const pv of parkedCars) {
    const q = pv.root.position;
    const dx = q.x - p.x;
    const dz = q.z - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist >= pv.radius * 0.9 + d.r || dist < 0.001 || Math.abs(q.y - p.y) > 2.5) continue;
    pv.parked = true;
    bumpVehicle(pv, dx, dz, speed, objKg);
    // het object kaatst terug van de auto
    const into = (d.vx * dx + d.vz * dz) / dist;
    if (into > 0) {
      d.vx -= (dx / dist) * into * 1.4;
      d.vz -= (dz / dist) * into * 1.4;
    }
    if (nearPlayer(p.x, p.z, 45)) sound.playImpact('small');
  }
}
