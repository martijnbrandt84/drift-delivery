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
import { crashPlane, flight, PLANE_BODY_R, planeOnGroundLevel, stopPlaneAgainst } from '../vehicles/flight.js';
import { bumpVehicle, parkedCars, policePool, trafficVehicles } from '../vehicles/vehicles.js';
import { hitAnimals } from '../wildlife/wildlife-ai.js';
import { WATER_LEVEL } from '../world/roads.js';
import { getTerrainHeight } from '../world/terrain.js';
import { destructibles, destructiblesNear, syncInstancedDestructible } from './demolition.js';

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
    if (Math.abs(q.y - (flight.y - 1.13)) > 2.5) continue; // eronder of erboven (brug)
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
