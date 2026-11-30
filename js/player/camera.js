// Volgcamera achter de auto of het vliegtuig (met het dashboard voor het vliegtuig).
import * as THREE from 'three';
import { gearBadgeEl, rpmBarEl, speedValEl, vehicleBadgeEl } from '../core/dom.js';
import { camera, sunLight } from '../core/scene-setup.js';
import { sunDirection } from '../core/ui-controls.js';
import { flight } from '../vehicles/flight.js';
import { WATER_LEVEL } from '../world/roads.js';
import { getTerrainHeight } from '../world/terrain.js';
import { carState, game } from './state.js';

const tempVec = new THREE.Vector3();
let currentCamPos = null;
let currentLookAt = null;

// na het neerzetten van de speler (main.js)
export function initCamera() {
  const camOffset = new THREE.Vector3(0, 11.8, -20.5);
  currentCamPos = game.playerVeh.root.position.clone().add(camOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), carState.angle));
  currentLookAt = game.playerVeh.root.position.clone();
}

export function updateCamera(dt, px, pz, totalSpeed) {
  const targetFov = 50 + Math.min(14, (totalSpeed / 60) * 14);
  if (Math.abs(camera.fov - targetFov) > 0.08) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 5 * dt);
    camera.updateProjectionMatrix();
  }

  if (flight.active) {
    // Volgcamera achter het vliegtuig
    const back = 15 + flight.speed * 0.08;
    tempVec.set(
      flight.x - Math.sin(flight.heading) * back,
      flight.y + 5.5 - Math.sin(flight.pitch) * 4,
      flight.z - Math.cos(flight.heading) * back
    );
    const camGroundF = getTerrainHeight(tempVec.x, tempVec.z);
    tempVec.y = Math.max(tempVec.y, Math.max(camGroundF, WATER_LEVEL) + 2.5);
    currentCamPos.lerp(tempVec, 5.0 * dt);
    camera.position.copy(currentCamPos);
    tempVec.set(flight.x + Math.sin(flight.heading) * 8, flight.y + 1.5, flight.z + Math.cos(flight.heading) * 8);
    currentLookAt.lerp(tempVec, 8.0 * dt);
    camera.lookAt(currentLookAt);
    sunLight.position.set(flight.x + sunDirection.x * 95, flight.y + sunDirection.y * 95, flight.z + sunDirection.z * 95);
    sunLight.target.position.set(flight.x, flight.y, flight.z);
    speedValEl.textContent = Math.round(flight.speed * 3.6);
    vehicleBadgeEl.textContent = 'Piper Cub';
    gearBadgeEl.textContent = flight.airborne ? `${Math.max(0, Math.round(flight.y - Math.max(getTerrainHeight(flight.x, flight.z), WATER_LEVEL)))}m` : 'GND';
    rpmBarEl.style.width = `${Math.round(flight.throttle * 100)}%`;
  } else {
    const speedZoom = Math.min(5.5, totalSpeed * 0.10);
    tempVec.set(0, 11.4 + speedZoom * 0.35, -19.5 - speedZoom).applyAxisAngle(new THREE.Vector3(0, 1, 0), carState.angle).add(game.playerVeh.root.position);
    const camGround = getTerrainHeight(tempVec.x, tempVec.z);
    tempVec.y = Math.max(tempVec.y, Math.max(camGround, WATER_LEVEL) + 4.2);

    currentCamPos.lerp(tempVec, 7.2 * dt);
    camera.position.copy(currentCamPos);

    tempVec.set(px + carState.vx * 0.12, game.playerVeh.root.position.y + 1.85, pz + carState.vz * 0.12);
    currentLookAt.lerp(tempVec, 12.0 * dt);
    camera.lookAt(currentLookAt);
    if (vehicleBadgeEl.textContent === 'Piper Cub') vehicleBadgeEl.textContent = game.playerVeh.name;
  }
}
