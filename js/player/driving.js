// =========================================================
// RIJDEN: progressief gaspedaal, sturen, drift, botsingen van de auto van de speler en het plaatsen op de weg.
// =========================================================
import * as THREE from 'three';
import { thaw } from '../core/static.js';
import { sound } from '../core/audio.js';
import { speedValEl } from '../core/dom.js';
import { dropTireMark, spawnParticle } from '../core/effects.js';
import { playerHeadlight, setAlignedTransform, sunLight } from '../core/scene-setup.js';
import { DRIFT_MODES, driftModeIdx, isChristmasMode, isNightMode, sunDirection, weatherIndex } from '../core/ui-controls.js';
import { blockByColliders, hardColliders } from '../physics/demolition.js';
import { crashSmoke, handleAnimalImpacts, handleDestructibleImpacts } from '../physics/impacts.js';
import { updateLogPiles } from '../physics/log-piles.js';
import { bumpVehicle, parkedCars } from '../vehicles/vehicles.js';
import { getDriveHeightAndWaterState } from '../world/drive-surface.js';
import { WATER_LEVEL, WORLD_LIMIT } from '../world/roads.js';
import { WORLD_CENTER } from '../world/landscape.js';
import { carState, game, keys } from './state.js';
import { addCrimeHeat } from './wanted.js';
import { playerImpact } from './impact-feel.js';

const tempVec = new THREE.Vector3();

// Elk beeld; geeft wat andere onderdelen van dit beeld nodig hebben (snelheid, drift, ondergrond)
export function updatePlayerDriving(dt, elapsed) {
  const vStats = game.playerVeh.stats;
  const dMode = DRIFT_MODES[driftModeIdx];
  const curY = game.playerVeh.root.position.y;
  const surfNow = getDriveHeightAndWaterState(game.playerVeh.root.position.x, game.playerVeh.root.position.z, curY);

  const forwardX = Math.sin(carState.angle);
  const forwardZ = Math.cos(carState.angle);
  const rightX = Math.cos(carState.angle);
  const rightZ = -Math.sin(carState.angle);

  let fwdSpeed = carState.vx * forwardX + carState.vz * forwardZ;
  let sideSpeed = carState.vx * rightX + carState.vz * rightZ;

  if (keys.forward) {
    carState.throttleHold = Math.min(1.0, carState.throttleHold + 0.44 * dt);
  } else {
    carState.throttleHold = Math.max(0.0, carState.throttleHold - 1.35 * dt);
  }

  const powerCurve = carState.throttleHold * carState.throttleHold;
  const waterSlow = surfNow.inDeepWater ? 0.32 : surfNow.inShallowWater ? 0.62 : 1.0;
  const waterAccelSlow = surfNow.inDeepWater ? 0.4 : surfNow.inShallowWater ? 0.72 : 1.0;
  const currentTopSpeed = THREE.MathUtils.lerp(vStats.baseSpeed, vStats.maxSpeed, powerCurve) * waterSlow;
  const currentAccel = THREE.MathUtils.lerp(vStats.baseAccel, vStats.peakAccel, carState.throttleHold) * waterAccelSlow;

  if (keys.forward) fwdSpeed += currentAccel * dt;
  else if (keys.backward) fwdSpeed -= vStats.baseAccel * 0.85 * dt;
  else fwdSpeed *= Math.max(0, 1 - 1.35 * dt);

  if (keys.handbrake) fwdSpeed *= Math.max(0, 1 - 1.75 * dt);
  if (surfNow.inShallowWater) fwdSpeed *= Math.max(0, 1 - 1.65 * dt);
  if (surfNow.inDeepWater) fwdSpeed *= Math.max(0, 1 - 3.4 * dt);

  // achteruit hooguit 40% van de topsnelheid van het voertuig (en niet sneller dan 16): een tractor kruipt dus
  // ook achteruit, een auto rijdt achteruit zoals nu
  fwdSpeed = THREE.MathUtils.clamp(fwdSpeed, -Math.min(16, vStats.maxSpeed * 0.4), currentTopSpeed);

  const steerInput = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
  carState.steerVisual = THREE.MathUtils.lerp(carState.steerVisual, steerInput * 0.52, 12 * dt);
  game.playerVeh.frontPivots.forEach((p) => { p.rotation.y = carState.steerVisual; });

  const totalSpeed = Math.hypot(fwdSpeed, sideSpeed);
  speedValEl.textContent = Math.round(totalSpeed * 3.4);

  if (totalSpeed > 0.4) {
    const dirSign = fwdSpeed >= -0.3 ? 1 : -1;
    const speedFactor = Math.min(1, totalSpeed / 6.5);
    const hbMult = keys.handbrake ? 1.36 : 1.0;
    const highSpeedStab = THREE.MathUtils.lerp(1.0, 0.78, Math.min(1, totalSpeed / 58));
    carState.angle += steerInput * vStats.turnRate * dMode.turnBoost * hbMult * highSpeedStab * speedFactor * dirSign * dt;
  }

  let latGrip = dMode.lateralGrip * vStats.driftGripMod;
  if (surfNow.onIce) latGrip *= 0.42; // spiegelglad ijs: heerlijk lang driften
  if (isChristmasMode || weatherIndex === 2) latGrip *= 0.68;
  else if (weatherIndex === 1) latGrip *= 0.82;
  else if (!surfNow.onAsphalt) latGrip *= 0.78;
  if (keys.handbrake) latGrip = dMode.handbrakeGrip * vStats.driftGripMod;

  sideSpeed *= Math.max(0, 1 - latGrip * dt);

  if (keys.forward && Math.abs(steerInput) > 0 && totalSpeed > 14 && driftModeIdx > 0) {
    sideSpeed -= steerInput * (driftModeIdx === 2 ? 8.2 : 4.2) * (0.5 + carState.throttleHold * 0.5) * dt;
  }

  const newFx = Math.sin(carState.angle);
  const newFz = Math.cos(carState.angle);
  const newRx = Math.cos(carState.angle);
  const newRz = -Math.sin(carState.angle);

  carState.vx = newFx * fwdSpeed + newRx * sideSpeed;
  carState.vz = newFz * fwdSpeed + newRz * sideSpeed;

  let nextX = THREE.MathUtils.clamp(game.playerVeh.root.position.x + carState.vx * dt, WORLD_CENTER.x - WORLD_LIMIT, WORLD_CENTER.x + WORLD_LIMIT);
  let nextZ = THREE.MathUtils.clamp(game.playerVeh.root.position.z + carState.vz * dt, WORLD_CENTER.z - WORLD_LIMIT, WORLD_CENTER.z + WORLD_LIMIT);

  handleDestructibleImpacts(nextX, nextZ, game.playerVeh.radius, carState.vx, carState.vz, vStats.mass, true);
  // stapels boomstammen: met vaart overhoop, langzaam massief, losse stammen wegduwen
  {
    const lp = updateLogPiles(dt, { x: nextX, z: nextZ, y: game.playerVeh.root.position.y, r: game.playerVeh.radius, vx: carState.vx, vz: carState.vz, kg: 1300 * vStats.mass });
    if (lp.hit) {
      sound.playImpact('tree');
      playerImpact(totalSpeed, carState.vx, carState.vz);
      for (let k = 0; k < 5; k++) spawnParticle(new THREE.Vector3(nextX + carState.vx * 0.1, game.playerVeh.root.position.y + 1, nextZ + carState.vz * 0.1), 'chip', 1.1);
      addCrimeHeat(15, 'Log pile knocked over');
    }
    if (lp.brake < 1) { carState.vx *= lp.brake; carState.vz *= lp.brake; }
    if (lp.pushX || lp.pushZ) {
      nextX += lp.pushX;
      nextZ += lp.pushZ;
      const len = Math.hypot(lp.pushX, lp.pushZ);
      const into = (carState.vx * lp.pushX + carState.vz * lp.pushZ) / len;
      if (into < 0) { carState.vx -= (into * lp.pushX) / len; carState.vz -= (into * lp.pushZ) / len; }
    }
  }
  {
    const push = handleAnimalImpacts(nextX, nextZ, game.playerVeh.radius, carState.vx, carState.vz, 1300 * vStats.mass);
    if (push.pushX || push.pushZ) {
      nextX += push.pushX;
      nextZ += push.pushZ;
      // tegen een zwaar dier aan: de snelheid in die richting valt weg
      const len = Math.hypot(push.pushX, push.pushZ);
      const nx = push.pushX / len;
      const nz = push.pushZ / len;
      const into = carState.vx * nx + carState.vz * nz;
      if (into < 0) {
        carState.vx -= into * nx;
        carState.vz -= into * nz;
      }
    }
  }

  const carY = game.playerVeh.root.position.y;
  for (let i = 0; i < hardColliders.length; i++) {
    const col = hardColliders[i];
    // botsranden met een hoogtebereik (brugmuurtjes, pijlers) gelden alleen op die hoogte
    if ((col.yMin !== undefined && carY < col.yMin) || (col.yMax !== undefined && carY > col.yMax)) continue;
    const dx = nextX - col.x;
    const dz = nextZ - col.z;
    const minDist = game.playerVeh.radius + col.r;
    if (dx * dx + dz * dz < minDist * minDist) {
      const dist = Math.hypot(dx, dz) || 0.001;
      const push = minDist - dist;
      nextX += (dx / dist) * push;
      nextZ += (dz / dist) * push;
      if (totalSpeed > 6) sound.playImpact('small');
      playerImpact(-(carState.vx * dx + carState.vz * dz) / dist, -dx, -dz); // schudden, trillen, deuk
      carState.vx *= 0.55;
      carState.vz *= 0.55;
    }
  }

  for (const pCar of parkedCars) {
    const dx = nextX - pCar.root.position.x;
    const dz = nextZ - pCar.root.position.z;
    const dist = Math.hypot(dx, dz);
    const minDist = game.playerVeh.radius + pCar.radius;
    if (dist < minDist && dist > 0.001) {
      const push = minDist - dist;
      nextX += (dx / dist) * push * 0.5;
      nextZ += (dz / dist) * push * 0.5;
      thaw(pCar.root); // vastgezette geparkeerde auto wordt weggeduwd (core/static.js)
      const px0 = pCar.root.position.x;
      const pz0 = pCar.root.position.z;
      pCar.root.position.x -= (dx / dist) * push * 0.5;
      pCar.root.position.z -= (dz / dist) * push * 0.5;
      // staat de geduwde auto tegen een muur, dan schuift hij niet verder en houdt hij de speler tegen
      if (blockByColliders(pCar.root.position, px0, pz0, pCar.radius * 0.8, pCar.root.position.y + 0.5)) {
        nextX += (dx / dist) * push * 0.5;
        nextZ += (dz / dist) * push * 0.5;
      }
      pCar.root.position.y = getDriveHeightAndWaterState(pCar.root.position.x, pCar.root.position.z, pCar.root.position.y).height;
      if (totalSpeed > 2.5) {
        // geparkeerd: er zit niemand in, dus geen toeter; de auto glijdt weg en kantelt naar de klap
        pCar.parked = true;
        const tr = bumpVehicle(pCar, -dx, -dz, totalSpeed, 1300 * vStats.mass);
        if (tr > 0) {
          if (totalSpeed > 6) sound.playImpact('small');
          playerImpact(-(carState.vx * dx + carState.vz * dz) / dist, -dx, -dz);
          crashSmoke(pCar.root.position.x, pCar.root.position.y, pCar.root.position.z, tr);
          carState.vx *= 0.8;
          carState.vz *= 0.8;
        }
      }
    }
  }

  const nextSurf = getDriveHeightAndWaterState(nextX, nextZ, curY);
  if (nextSurf.inDeepWater && nextSurf.waterDepth > 3.2) {
    carState.vx *= -0.35;
    carState.vz *= -0.35;
    nextX = game.playerVeh.root.position.x;
    nextZ = game.playerVeh.root.position.z;
  }

  const finalSurface = getDriveHeightAndWaterState(nextX, nextZ, curY);
  // meetpunt voor de helling krijgt de huidige hoogte mee: onder een brug (bijv. op het ijs) telt het brugdek
  // er niet mee, anders gaat de auto op zijn achterkant staan
  const aheadSurface = getDriveHeightAndWaterState(nextX + newFx * 2.2, nextZ + newFz * 2.2, finalSurface.height);
  const slopePitch = THREE.MathUtils.clamp(-Math.atan2(aheadSurface.height - finalSurface.height, 2.2), -0.6, 0.6);

  setAlignedTransform(game.playerVeh.root, nextX, finalSurface.height, nextZ, carState.angle, slopePitch);

  if (isNightMode) {
    // het licht komt uit de koplampen: midden tussen de lampen, op lamphoogte, net vóór de lenzen (anders
    // beschijnt de lamp de eigen motorkap als een lichtvlek)
    const lamps = game.playerVeh.body.userData.headlightPos;
    const lampY = lamps ? (lamps[0].y + lamps[lamps.length - 1].y) / 2 : 0.85;
    const lampZ = lamps ? Math.max(...lamps.map((l) => l.z)) + 0.15 : 2.2;
    playerHeadlight.position.set(nextX + newFx * lampZ, finalSurface.height + lampY, nextZ + newFz * lampZ);
    playerHeadlight.target.position.set(nextX + newFx * 24, aheadSurface.height - 0.5, nextZ + newFz * 24);
  }
  sunLight.position.set(nextX + sunDirection.x * 95, finalSurface.height + sunDirection.y * 95, nextZ + sunDirection.z * 95);
  sunLight.target.position.set(nextX, finalSurface.height, nextZ);

  const isDrifting = !finalSurface.inShallowWater && totalSpeed > 6.5 && (Math.abs(sideSpeed) > 2.6 || (keys.handbrake && totalSpeed > 7.0));
  const driftRoll = THREE.MathUtils.clamp(-sideSpeed * 0.017 - steerInput * 0.07, -0.22, 0.22);
  const accelPitch = keys.forward ? -0.02 - carState.throttleHold * 0.035 : keys.handbrake ? 0.045 : 0;

  game.playerVeh.body.rotation.z = THREE.MathUtils.lerp(game.playerVeh.body.rotation.z, driftRoll, 9 * dt);
  game.playerVeh.body.rotation.x = THREE.MathUtils.lerp(game.playerVeh.body.rotation.x, accelPitch, 10 * dt);
  game.playerVeh.wheels.forEach((w) => { w.rotation.x += (fwdSpeed * dt) / 0.46; });

  if (game.playerVeh.isPoliceModel || game.playerVeh.hasSiren) {
    if (game.playerVeh.playerSirenOn) {
      const fRed = Math.floor(elapsed * 9.5) % 2 === 0;
      game.playerVeh.redBar.scale.setScalar(fRed ? 1.25 : 0.9);
      game.playerVeh.blueBar.scale.setScalar(!fRed ? 1.25 : 0.9);
      game.playerVeh.sirenLight.color.setHex(fRed ? 0xff2222 : (game.playerVeh.sirenAlt ?? 0x2288ff)); // ambulance: rood en wit
      game.playerVeh.sirenLight.intensity = isNightMode ? 4.5 : 2.8;
    } else {
      game.playerVeh.sirenLight.intensity = 0;
    }
  }

  if (isDrifting) {
    game.chaosScore += (Math.abs(sideSpeed) + 2) * dt * 4.0;
    carState.skidTimer += dt;
    if (carState.skidTimer > 0.024) {
      carState.skidTimer = 0;
      const travelHeading = Math.atan2(carState.vx, carState.vz);

      [-game.playerVeh.trackHalfW, game.playerVeh.trackHalfW].forEach((wheelX) => {
        tempVec.set(wheelX, 0, game.playerVeh.rearAxleZ).applyAxisAngle(new THREE.Vector3(0, 1, 0), carState.angle).add(game.playerVeh.root.position);
        const wH = getDriveHeightAndWaterState(tempVec.x, tempVec.z, tempVec.y).height;
        dropTireMark(tempVec.x, wH, tempVec.z, travelHeading, slopePitch);
        if (Math.random() < 0.45) {
          spawnParticle(tempVec.setY(wH + 0.25), 'drift', 0.95);
        }
      });
    }
  }

  if (finalSurface.inShallowWater && totalSpeed > 1.8) {
    carState.splashTimer += dt * totalSpeed * 1.4;
    if (carState.splashTimer > 0.18) {
      carState.splashTimer = 0;
      sound.playImpact('splash');
      [-game.playerVeh.trackHalfW, game.playerVeh.trackHalfW].forEach((sideX) => {
        tempVec.set(sideX, WATER_LEVEL - finalSurface.height + 0.15, 0.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), carState.angle).add(game.playerVeh.root.position);
        spawnParticle(tempVec, 'splash', 1.0);
      });
    }
  }
  return { vStats, totalSpeed, fwdSpeed, isDrifting, onAsphalt: finalSurface.onAsphalt };
}
