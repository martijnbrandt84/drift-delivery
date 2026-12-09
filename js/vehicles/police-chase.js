// =========================================================
// POLITIE-ACHTERVOLGING: wagens die de speler najagen, klemrijden (opgepakt) en ontsnappen.
// (Patrouille en het bureau staan in police.js.)
// =========================================================
// Een klap tegen een politieauto: gezocht-punten en de wagen krijgt een duw
import * as THREE from 'three';
import { sound } from '../core/audio.js';
import { bustedBannerEl } from '../core/dom.js';
import { dropTireMark } from '../core/effects.js';
import { setAlignedTransform } from '../core/scene-setup.js';
import { isNightMode, showToast } from '../core/ui-controls.js';
import { hardColliders } from '../physics/demolition.js';
import { crashSmoke, handleVehicleImpacts, nearPlayer } from '../physics/impacts.js';
import { teleportToTown } from '../player/respawn.js';
import { carState, game } from '../player/state.js';
import { addCrimeHeat, clearWantedStars, syncPoliceUnitsWithStars, updateWantedHUD } from '../player/wanted.js';
import { getDriveHeightAndWaterState } from '../world/drive-surface.js';
import { vehicleRoots } from './traffic.js';
import { bumpVehicle, policePool } from './vehicles.js';
import { playerImpact } from '../player/impact-feel.js';

export function initPoliceBumps() {
policePool.forEach((u) => {
  u.onBump = () => {
    addCrimeHeat(60, 'Hit a police car');
    const tr = bumpVehicle(u.veh, u.veh.root.position.x - game.playerVeh.root.position.x, u.veh.root.position.z - game.playerVeh.root.position.z, Math.hypot(carState.vx, carState.vz), 1300 * (game.playerVeh.stats?.mass ?? 1));
    crashSmoke(u.veh.root.position.x, u.veh.root.position.y, u.veh.root.position.z, tr);
  };
});
}

// Elk beeld; geeft de afstand tot de dichtstbijzijnde achtervolger terug (voor de sirene)
export function updatePoliceChase(dt, elapsed, px, pz, totalSpeed, vStats) {
  let anyCopClose = false;
  let closestCopDist = Infinity;
  const sirenToggle = Math.floor(elapsed * 8.5) % 2 === 0;
  updateWantedHUD(game.wantedStars > 0 && sirenToggle);

  policePool.forEach((cop, idx) => {
    if (!cop.active) return;

    const flashRed = (Math.floor(elapsed * 9 + idx) % 2) === 0;
    cop.veh.redBar.scale.setScalar(flashRed ? 1.25 : 0.9);
    cop.veh.blueBar.scale.setScalar(!flashRed ? 1.25 : 0.9);
    cop.veh.sirenLight.color.setHex(flashRed ? 0xff2222 : 0x2288ff);
    cop.veh.sirenLight.intensity = isNightMode ? 4.8 : 2.8;

    const leadX = px + carState.vx * 0.30;
    const leadZ = pz + carState.vz * 0.30;
    const toTargetX = leadX - cop.veh.root.position.x;
    const toTargetZ = leadZ - cop.veh.root.position.z;
    const distToPlayer = Math.hypot(px - cop.veh.root.position.x, pz - cop.veh.root.position.z);

    if (distToPlayer < closestCopDist) closestCopDist = distToPlayer;
    if (distToPlayer < 55) anyCopClose = true;

    const desiredAngle = Math.atan2(toTargetX, toTargetZ);
    let angDiff = desiredAngle - cop.angle;
    while (angDiff > Math.PI) angDiff -= Math.PI * 2;
    while (angDiff < -Math.PI) angDiff += Math.PI * 2;
    cop.angle += THREE.MathUtils.clamp(angDiff, -3.2 * dt, 3.2 * dt);

    const copMaxSpeed = 37.0 + game.wantedStars * 3.4;
    const cFx = Math.sin(cop.angle);
    const cFz = Math.cos(cop.angle);
    cop.vx = THREE.MathUtils.lerp(cop.vx, cFx * copMaxSpeed, 3.8 * dt);
    cop.vz = THREE.MathUtils.lerp(cop.vz, cFz * copMaxSpeed, 3.8 * dt);

    let cNextX = cop.veh.root.position.x + cop.vx * dt;
    let cNextZ = cop.veh.root.position.z + cop.vz * dt;

    {
      const push = handleVehicleImpacts(cNextX, cNextZ, cop.veh.radius, cop.vx, cop.vz, 1.3, {
        brake(f) { cop.vx *= f; cop.vz *= f; }
      });
      cNextX += push.pushX;
      cNextZ += push.pushZ;
    }

    // niet door andere auto's heen (verkeer, geparkeerde auto's, andere politiewagens): opzij en afremmen
    for (let i = 0; i < vehicleRoots.length; i++) {
      const v = vehicleRoots[i];
      if (v.root === cop.veh.root || v.root === game.playerVeh.root) continue;
      const dx = cNextX - v.root.position.x;
      const dz = cNextZ - v.root.position.z;
      const minR = cop.veh.radius + v.r;
      if (dx * dx + dz * dz < minR * minR && Math.abs(v.root.position.y - cop.veh.root.position.y) < 3) {
        const d = Math.hypot(dx, dz) || 0.001;
        cNextX += (dx / d) * (minR - d);
        cNextZ += (dz / d) * (minR - d);
        cop.vx *= 0.85;
        cop.vz *= 0.85;
        if (nearPlayer(cNextX, cNextZ, 45) && Math.hypot(cop.vx, cop.vz) > 6) sound.playImpact('small');
        if (v.tv && Math.hypot(cop.vx, cop.vz) > 4) {
          const tr = bumpVehicle(v.tv.veh, -dx, -dz, Math.hypot(cop.vx, cop.vz), 1300 * 1.3);
          if (tr > 0) {
            v.tv.crashStop = 1.4 + Math.min(2.5, tr * 0.2);
            crashSmoke(v.root.position.x, v.root.position.y, v.root.position.z, tr);
          }
        }
      }
    }
    const copY = cop.veh.root.position.y;
    for (let i = 0; i < hardColliders.length; i++) {
      const col = hardColliders[i];
      if ((col.yMin !== undefined && copY < col.yMin) || (col.yMax !== undefined && copY > col.yMax)) continue;
      const dx = cNextX - col.x;
      const dz = cNextZ - col.z;
      const minR = 1.7 + col.r;
      if (dx * dx + dz * dz < minR * minR) {
        const d = Math.hypot(dx, dz) || 0.001;
        cNextX += (dx / d) * (minR - d);
        cNextZ += (dz / d) * (minR - d);
        cop.angle += 0.7 * dt;
      }
    }

    const copCurY = cop.veh.root.position.y;
    const copSurf = getDriveHeightAndWaterState(cNextX, cNextZ, copCurY);
    if (copSurf.inDeepWater) {
      cNextX = cop.veh.root.position.x;
      cNextZ = cop.veh.root.position.z;
      cop.angle += Math.PI * 0.6;
    }

    const finalCopSurf = getDriveHeightAndWaterState(cNextX, cNextZ, copCurY);
    const copAheadSurf = getDriveHeightAndWaterState(cNextX + cFx * 2.0, cNextZ + cFz * 2.0, finalCopSurf.height);
    const copPitch = THREE.MathUtils.clamp(-Math.atan2(copAheadSurf.height - finalCopSurf.height, 2.0), -0.6, 0.6);

    setAlignedTransform(cop.veh.root, cNextX, finalCopSurf.height, cNextZ, cop.angle, copPitch);
    cop.veh.wheels.forEach((w) => { w.rotation.x += (Math.hypot(cop.vx, cop.vz) * dt) / 0.46; });

    if (Math.abs(angDiff) > 0.4 && !finalCopSurf.inShallowWater) {
      cop.skidTimer += dt;
      if (cop.skidTimer > 0.045) {
        cop.skidTimer = 0;
        dropTireMark(cNextX, finalCopSurf.height, cNextZ, Math.atan2(cop.vx, cop.vz), copPitch);
      }
    }

    const pDx = px - cNextX;
    const pDz = pz - cNextZ;
    const pDist = Math.hypot(pDx, pDz);
    const minHit = game.playerVeh.radius + cop.veh.radius;

    if (pDist < minHit && pDist > 0.001) {
      const push = minHit - pDist;
      game.playerVeh.root.position.x += (pDx / pDist) * push * 0.6;
      game.playerVeh.root.position.z += (pDz / pDist) * push * 0.6;
      cop.veh.root.position.x -= (pDx / pDist) * push * 0.4;
      cop.veh.root.position.z -= (pDz / pDist) * push * 0.4;

      sound.playImpact('small');
      playerImpact(Math.hypot(cop.vx - carState.vx, cop.vz - carState.vz), -pDx, -pDz);
      carState.vx += cop.vx * (0.45 / vStats.mass);
      carState.vz += cop.vz * (0.45 / vStats.mass);
      cop.vx *= -0.35;
      cop.vz *= -0.35;
    }

    if (pDist < 4.8 && totalSpeed < 2.8) {
      game.bustedTimer += dt;
      if (game.bustedTimer > 2.0) {
        game.bustedTimer = 0;
        bustedBannerEl.classList.add('show');
        setTimeout(() => bustedBannerEl.classList.remove('show'), 2600);
        clearWantedStars();
        teleportToTown();
      }
    }
  });

  if (game.wantedHeat > 0) {
    if (game.escapeCooldown > 0) game.escapeCooldown -= dt;
    else if (!anyCopClose) {
      game.wantedHeat = Math.max(0, game.wantedHeat - 20 * dt);
      const newStars = Math.min(5, Math.floor(game.wantedHeat / 95));
      if (newStars < game.wantedStars) {
        game.wantedStars = newStars;
        syncPoliceUnitsWithStars();
        if (game.wantedStars === 0) showToast('Escaped — the Sheriff lost you!');
      }
    }
  }
  if (!anyCopClose || totalSpeed >= 2.8) game.bustedTimer = Math.max(0, game.bustedTimer - dt * 1.5);
  return closestCopDist;
}
