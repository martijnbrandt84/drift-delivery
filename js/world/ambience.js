// =========================================================
// SFEER per beeld: vuurtoren, kerstster, klok, weer, zon, rook uit schoorstenen en uitlaat, ramen 's nachts,
// vuurvliegjes, vallende bladeren, deeltjes en golven.
// =========================================================
import { quality } from '../core/quality.js';
import { updateWindowLights } from '../core/window-lights.js';
import * as THREE from 'three';
import { PARTICLE_POOL_SIZE, particlePool, spawnParticle, updateFallingLeaves, updateFireflies } from '../core/effects.js';
import { nightSkyGroup, sunDisc } from '../core/scene-setup.js';
import { isChristmasMode, isNightMode, sunDirection, sunDiscHeight, timeOfDay, updateEnvironment, WEATHER_COUNT, weatherIndex, weatherSystem } from '../core/ui-controls.js';
import { updateAttractions } from '../places/attractions.js';
import { updateCows, updateCrops } from '../places/farm.js';
import { chimneySmokes, giantStarMesh, houseWindows, townClockHands } from '../places/town.js';
import { carState, game } from '../player/state.js';
import { updateOrcas } from '../wildlife/orcas.js';
import { WATER_LEVEL } from './roads.js';
import { lighthouseBeamMat, lighthouseBeamPivot } from './scenery.js';
import { updateWaterWaves, waterMesh } from './terrain.js';
import { updateSky } from './sky.js';

const tempVec = new THREE.Vector3();

// Zon, maan, sterren en de lucht rond (px, pz) zetten (ook de studio gebruikt dit, die heeft geen gameloop)
export function placeSky(px, pz, dt, elapsed) {
  nightSkyGroup.position.set(px, 0, pz);
  nightSkyGroup.scale.setScalar(quality.skyK); // binnen de kijkafstand houden (core/quality.js)
  // Zichtbare zon: zakt bij zonsondergang echt achter de horizon
  const sunElev = Math.max(-0.12, sunDiscHeight);
  const k = quality.skyK;
  sunDisc.position.set(px + sunDirection.x * 700 * k, (sunElev * 520 + 10) * k, pz + sunDirection.z * 700 * k);
  sunDisc.scale.setScalar(k);
  updateSky(dt, elapsed); // koepel, wolken, noorderlicht (world/sky.js)
}

// ax, az: waar de speler is voor de dieren (in het vliegtuig: het vliegtuig)
export function updateAmbience(dt, elapsed, px, pz, totalSpeed, ax = px, az = pz) {
  if (lighthouseBeamPivot) {
    lighthouseBeamPivot.rotation.y = elapsed * 0.65;
    if (lighthouseBeamMat) {
      lighthouseBeamMat.opacity = 0.22;
    }
  }
  if (giantStarMesh && isChristmasMode) giantStarMesh.rotation.y = elapsed * 1.4;
  updateEnvironment(dt);
  townClockHands.forEach((c) => {
    const hours = timeOfDay % 12;
    c.hour.rotation.z = -(hours / 12) * Math.PI * 2;
    c.minute.rotation.z = -((timeOfDay % 1)) * Math.PI * 2;
  });
  updateAttractions(elapsed, dt, isNightMode);
  updateOrcas(elapsed, dt, px, pz);
  updateCrops(px, pz, carState.vx, carState.vz, dt);
  updateCows(ax, az, dt, elapsed);
  placeSky(px, pz, dt, elapsed);

  if (weatherSystem.visible) {
    const posArr = weatherSystem.geometry.attributes.position.array;
    const isRain = weatherIndex === 1;
    const fallSpeed = isRain ? 28.0 : 5.2;

    for (let i = 0; i < WEATHER_COUNT; i++) {
      const idx = i * 3;
      posArr[idx + 1] -= fallSpeed * dt;
      if (!isRain) posArr[idx] += Math.sin(elapsed * 1.8 + i) * 1.4 * dt;

      if (posArr[idx + 1] < game.playerVeh.root.position.y - 4) {
        posArr[idx] = px + (Math.random() - 0.5) * 90;
        posArr[idx + 1] = game.playerVeh.root.position.y + 26 + Math.random() * 10;
        posArr[idx + 2] = pz + (Math.random() - 0.5) * 90;
      }
    }
    weatherSystem.geometry.attributes.position.needsUpdate = true;
  }

  carState.puffTimer += dt * (0.5 + totalSpeed * 0.28);
  if (carState.puffTimer > 0.36) {
    carState.puffTimer = 0;
    tempVec.set(-0.6, 0.48, game.playerVeh.rearAxleZ - 0.8).applyAxisAngle(new THREE.Vector3(0, 1, 0), carState.angle).add(game.playerVeh.root.position);
    spawnParticle(tempVec, 'smoke', 0.85);
  }

  chimneySmokes.forEach((cs) => {
    cs.timer += dt;
    if (cs.timer > 1.1) {
      cs.timer = 0;
      if ((px - cs.origin.x) ** 2 + (pz - cs.origin.z) ** 2 < 140 * 140) {
        spawnParticle(cs.origin, 'smoke', 1.25);
      }
    }
  });

  updateWindowLights(elapsed, isNightMode); // de meeste ramen: aan/uit in de shader (core/window-lights.js)
  if (isNightMode) {
    houseWindows.forEach((w) => {
      if (w.shader) return;
      w.timer -= dt;
      if (w.timer <= 0) {
        w.mesh.visible = Math.random() > 0.3;
        w.timer = 6 + Math.random() * 16;
      }
    });
  }

  updateFireflies(dt, elapsed, px, pz, isNightMode);
  updateFallingLeaves(dt, elapsed, px, game.playerVeh.root.position.y, pz, isChristmasMode);

  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    const p = particlePool[i];
    if (!p.active) continue;
    p.age += dt;
    if (p.age >= p.maxAge) {
      p.active = false;
      p.mesh.visible = false;
    } else {
      const t = p.age / p.maxAge;
      p.vy -= p.gravity * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(Math.max(0.01, p.baseScale * (0.85 + t * 1.25) * (1 - t * 0.72)));
    }
  }

  waterMesh.position.y = WATER_LEVEL + Math.sin(elapsed * 1.6) * 0.04;
  updateWaterWaves(elapsed);
}
