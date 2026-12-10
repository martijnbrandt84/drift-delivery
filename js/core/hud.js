// Dashboard (toerenteller, versnelling), motorgeluid, minimap en het laadscherm.
import { carState, game } from '../player/state.js';
import { flight } from '../vehicles/flight.js';
import { policePool } from '../vehicles/vehicles.js';
import { sound } from './audio.js';
import { gearBadgeEl, rpmBarEl } from './dom.js';
import { updateFullMap, updateMinimap } from './minimap.js';

export function updateDashboard(elapsed, drive, closestCopDist) {
  const { totalSpeed, vStats, fwdSpeed, isDrifting, onAsphalt } = drive;
  const playerSirenFactor = (game.playerVeh.isPoliceModel || game.playerVeh.hasSiren) && game.playerVeh.playerSirenOn ? 0.85 : 0;
  const copSirenFactor = closestCopDist < 95 ? 1 - closestCopDist / 95 : 0;
  const dashInfo = sound.updateContinuous(
    totalSpeed, vStats.maxSpeed, carState.throttleHold, isDrifting, onAsphalt,
    Math.max(playerSirenFactor, copSirenFactor), elapsed
  );
  if (dashInfo) {
    gearBadgeEl.textContent = fwdSpeed < -0.5 ? 'R' : dashInfo.gear;
    rpmBarEl.style.width = `${dashInfo.rpmPct}%`;
  } else {
    const fallbackRpm = Math.min(100, Math.round((totalSpeed / vStats.maxSpeed) * 70 + carState.throttleHold * 30));
    gearBadgeEl.textContent = totalSpeed < 0.6 ? 'N' : `${Math.min(5, Math.floor((totalSpeed / vStats.maxSpeed) * 5) + 1)}`;
    rpmBarEl.style.width = `${fallbackRpm}%`;
  }
}

export function updateMaps(px, pz) {
  const activeCops = policePool.filter((c) => c.state !== 'lost' && c.veh.root.visible).map((c) => c.veh.root.position);
  const mapX = flight.active ? flight.x : px;
  const mapZ = flight.active ? flight.z : pz;
  const mapAngle = flight.active ? flight.heading : carState.angle;
  updateMinimap(mapX, mapZ, mapAngle, activeCops);
  updateFullMap(mapX, mapZ, mapAngle, activeCops);
}

// Laadscherm weg na het tweede beeld (het eerste beeld compileert de shaders en hapert nog)
let framesDrawn = 0;
export function hideLoadingScreen() {
  if (framesDrawn > 2) return;
  framesDrawn++;
  if (framesDrawn !== 2) return;
  const ls = document.getElementById('loading-screen');
  if (!ls) return;
  ls.classList.add('done');
  setTimeout(() => { if (ls.remove) ls.remove(); }, 700);
}
