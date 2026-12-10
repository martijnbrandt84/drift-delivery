// =========================================================
// BESTURING: toetsen en knoppen, overstappen in een andere auto, toeteren, in- en uitstappen van het vliegtuig.
// =========================================================
import * as THREE from 'three';
import { thaw } from '../core/static.js';
import { sound } from '../core/audio.js';
import { clearBtnEl, driftBtnEl, hijackPromptEl, nightBtnEl, policeBtnEl, resetBtnEl, soundBtnEl, vehicleBadgeEl, weatherBtnEl, xmasBtnEl } from '../core/dom.js';
import { isFullMapOpen, toggleContours, toggleFullMap } from '../core/minimap.js';
import { scene } from '../core/scene-setup.js';
import { cycleDriftMode, isNightMode, showToast, toggleChristmasLandscape, toggleNightMode, toggleWeather } from '../core/ui-controls.js';
import { canExitPlane, enterPlane, exitPlane, flight, nearPlaneName, planeIsNear, setFlightKey } from '../vehicles/flight.js';
import { markUnitLost } from '../vehicles/police.js';
import { cancelRace, race, startRace } from '../vehicles/race.js';
import { startDelivery } from '../vehicles/delivery.js';
import { startAmbulance } from '../vehicles/ambulance.js';
import { startPursuit } from '../vehicles/pursuit.js';
import { beamConeGeo, buildPickupTruckMesh, buildYellowTaxiMesh, parkedCars, policePool, setVehicleLights, trafficVehicles } from '../vehicles/vehicles.js';
import { notifyHorn } from '../wildlife/wildlife-ai.js';
import { getDriveHeightAndWaterState } from '../world/drive-surface.js';
import { resetToClosestRoad, teleportToTown } from './respawn.js';
import { carState, game, keys } from './state.js';
import { addCrimeHeat, clearWantedStars, renderPoliceButton, syncPoliceUnitsWithStars, togglePolice, updateWantedHUD } from './wanted.js';

export function findHijackCandidate() {
  const px = game.playerVeh.root.position.x;
  const pz = game.playerVeh.root.position.z;
  let best = null;
  let bestDist = 9.5;

  trafficVehicles.forEach((tv, index) => {
    const d = Math.hypot(px - tv.veh.root.position.x, pz - tv.veh.root.position.z);
    if (d < bestDist) {
      bestDist = d;
      best = { source: 'traffic', index, veh: tv.veh, yaw: tv.veh.root.rotation.y };
    }
  });

  policePool.forEach((cop, index) => {
    if (cop.state === 'lost' || !cop.veh.root.visible) return;
    const d = Math.hypot(px - cop.veh.root.position.x, pz - cop.veh.root.position.z);
    if (d < bestDist) {
      bestDist = d;
      best = { source: 'police', index, veh: cop.veh, yaw: cop.angle };
    }
  });

  parkedCars.forEach((pVeh, index) => {
    const d = Math.hypot(px - pVeh.root.position.x, pz - pVeh.root.position.z);
    if (d < bestDist) {
      bestDist = d;
      best = { source: 'parked', index, veh: pVeh, yaw: pVeh.root.rotation.y };
    }
  });

  return best;
}

export function tryHijackNearbyVehicle() {
  sound.init();
  const target = findHijackCandidate();
  if (!target) {
    showToast('Drive right next to another car to switch');
    return;
  }

  thaw(target.veh.root); // vastgezette (geparkeerde) auto gaat rijden (core/static.js)
  const oldVeh = game.playerVeh;
  oldVeh.body.rotation.set(0, 0, 0);
  oldVeh.frontPivots.forEach((p) => { p.rotation.y = 0; });
  if (oldVeh.sirenLight) oldVeh.sirenLight.intensity = 0;
  parkedCars.push(oldVeh);
  setVehicleLights(oldVeh, false); // achtergelaten auto: lichten uit

  if (target.source === 'traffic') {
    const tvSlot = trafficVehicles[target.index];
    game.playerVeh = tvSlot.veh;
    const replacement = Math.random() < 0.5 ? buildYellowTaxiMesh() : buildPickupTruckMesh(0x5b83a1, 'Lake Pickup');
    replacement.body.traverse((ch) => { if (ch.geometry === beamConeGeo) ch.visible = isNightMode; });
    scene.add(replacement.root);
    tvSlot.veh = replacement;
    tvSlot.u = (tvSlot.u + 0.45) % 1;
    addCrimeHeat(85, `${game.playerVeh.name} hijacked`);
  } else if (target.source === 'police') {
    const copSlot = policePool[target.index];
    game.playerVeh = copSlot.veh;
    game.playerVeh.playerSirenOn = true;
    // De politie is deze auto echt kwijt: er komt geen nieuwe voor in de plaats
    markUnitLost(copSlot);
    addCrimeHeat(135, 'Sheriff Interceptor stolen');
  } else if (target.source === 'parked') {
    parkedCars.splice(target.index, 1);
    game.playerVeh = target.veh;
    if (game.playerVeh.isDutyCruiser) {
      // de dienstwagen bij het bureau: jij bent de sheriff (geen gezocht-sterren), de achtervolging begint
      game.onDuty = true;
      game.wantedHeat = 0;
      syncPoliceUnitsWithStars();
      updateWantedHUD();
    } else if (game.playerVeh.isPoliceModel) {
      game.playerVeh.playerSirenOn = true;
      addCrimeHeat(95, 'Sheriff Cruiser taken');
    } else {
      showToast(`Now driving the ${game.playerVeh.name}`);
    }
  }

  sound.playImpact('small');
  setVehicleLights(game.playerVeh, true);
  if (race.state !== 'idle' && game.playerVeh !== race.veh) cancelRace(null);
  carState.angle = target.yaw;
  carState.throttleHold = 0.35;
  carState.vx = Math.sin(target.yaw) * 10.0;
  carState.vz = Math.cos(target.yaw) * 10.0;
  vehicleBadgeEl.textContent = game.playerVeh.name;
  if (game.playerVeh.isRaceCar) startRace(game.playerVeh, carState);
  if (game.playerVeh.isDeliveryScooter) startDelivery(game.playerVeh);
  if (game.playerVeh.isAmbulance) startAmbulance(game.playerVeh);
  if (game.playerVeh.isDutyCruiser) startPursuit(game.playerVeh, game.playerVeh.root.position.x, game.playerVeh.root.position.z);
}

const honkRings = [];
function triggerHornOrSiren() {
  sound.init();
  if (game.playerVeh.isPoliceModel || game.playerVeh.hasSiren) {
    game.playerVeh.playerSirenOn = !game.playerVeh.playerSirenOn;
    showToast(game.playerVeh.playerSirenOn ? 'Siren & lights ON' : 'Siren OFF');
  } else {
    sound.playHorn();
  }
  notifyHorn(game.playerVeh.root.position.x, game.playerVeh.root.position.z);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.6, 0.95, 20),
    new THREE.MeshBasicMaterial({ color: 0xffd23f, side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.copy(game.playerVeh.root.position).add(new THREE.Vector3(0, 2.4, 0));
  scene.add(ring);
  honkRings.push({ mesh: ring, age: 0 });
}

export function toggleFlight() {
  if (flight.active) {
    if (!canExitPlane()) {
      showToast('Land and come to a stop before getting out');
      return;
    }
    const spot = exitPlane();
    const st = getDriveHeightAndWaterState(spot.x, spot.z);
    game.playerVeh.root.position.set(spot.x, st.height, spot.z);
    game.playerVeh.root.visible = true;
    carState.angle = spot.angle;
    carState.vx = 0;
    carState.vz = 0;
    carState.throttleHold = 0;
    showToast('Got out — back in your car');
    return true;
  }
  if (planeIsNear(game.playerVeh.root.position.x, game.playerVeh.root.position.z)) {
    Object.keys(keys).forEach((k) => { keys[k] = false; });
    carState.vx = 0;
    carState.vz = 0;
    game.playerVeh.root.visible = false;
    enterPlane();
    return true;
  }
  return false;
}

// Knoppen en toetsen koppelen (eenmalig vanuit main.js)
export function initControls() {
  window.addEventListener('pointerdown', () => sound.init(), { once: true });

  nightBtnEl.addEventListener('click', toggleNightMode);
  driftBtnEl.addEventListener('click', cycleDriftMode);
  soundBtnEl.addEventListener('click', () => {
    const active = sound.toggleMute();
    soundBtnEl.classList.toggle('active-mode', active);
    soundBtnEl.innerHTML = `<span>Sound: ${active ? 'ON' : 'OFF'}</span><span class="kbd-hint">M</span>`;
  });
  weatherBtnEl.addEventListener('click', toggleWeather);
  xmasBtnEl.addEventListener('click', toggleChristmasLandscape);
  renderPoliceButton();
  policeBtnEl.addEventListener('click', togglePolice);
  clearBtnEl.addEventListener('click', clearWantedStars);
  resetBtnEl.addEventListener('click', resetToClosestRoad);

  window.addEventListener('keydown', (e) => {
    sound.init();
    if (e.code === 'KeyF') {
      if (!toggleFlight()) tryHijackNearbyVehicle();
      return;
    }
    if (flight.active && setFlightKey(e.code, true)) {
      e.preventDefault();
      return;
    }
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp': keys.forward = true; break;
      case 'KeyS':
      case 'ArrowDown': keys.backward = true; break;
      case 'KeyA':
      case 'ArrowLeft': keys.left = true; break;
      case 'KeyD':
      case 'ArrowRight': keys.right = true; break;
      case 'Space': keys.handbrake = true; break;
      case 'KeyN': toggleNightMode(); break;
      case 'KeyV': cycleDriftMode(); break;
      case 'KeyM': soundBtnEl.click(); break;
      case 'KeyR': resetToClosestRoad(); break;
      case 'KeyT': teleportToTown(); break;
      case 'KeyC': toggleWeather(); break;
      case 'KeyX': toggleChristmasLandscape(); break;
      case 'KeyH': triggerHornOrSiren(); break;
      case 'KeyP': togglePolice(); break;
      case 'KeyO': clearWantedStars(); break;
      case 'KeyK': toggleFullMap(); break;
      case 'KeyL': showToast(toggleContours() ? 'Contour lines on the map: ON' : 'Contour lines on the map: OFF'); break;
      case 'Escape': if (isFullMapOpen()) toggleFullMap(false); break;
    }
  });

  window.addEventListener('keyup', (e) => {
    setFlightKey(e.code, false);
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp': keys.forward = false; break;
      case 'KeyS':
      case 'ArrowDown': keys.backward = false; break;
      case 'KeyA':
      case 'ArrowLeft': keys.left = false; break;
      case 'KeyD':
      case 'ArrowRight': keys.right = false; break;
      case 'Space': keys.handbrake = false; break;
    }
  });
}

// Elk beeld: de hint onderin ([F] overstappen, instappen, uitstappen)
export function updateSwitchPrompt() {
  const hijackCand = flight.active ? null : findHijackCandidate();
  if (flight.active && canExitPlane()) {
    hijackPromptEl.textContent = '[F] Get out';
    hijackPromptEl.classList.add('visible');
  } else if (flight.active) {
    hijackPromptEl.classList.remove('visible');
  } else if (planeIsNear(game.playerVeh.root.position.x, game.playerVeh.root.position.z)) {
    hijackPromptEl.textContent = `[F] Board the ${nearPlaneName().toLowerCase()}`;
    hijackPromptEl.classList.add('visible');
  } else if (hijackCand) {
    hijackPromptEl.textContent = `[F] Switch to ${hijackCand.veh.name}`;
    hijackPromptEl.classList.add('visible');
  } else {
    hijackPromptEl.classList.remove('visible');
  }
}

// Elk beeld: de toeterringen laten uitdijen en verdwijnen
export function updateHonkRings(dt) {
  for (let i = honkRings.length - 1; i >= 0; i--) {
    const hr = honkRings[i];
    hr.age += dt;
    if (hr.age > 0.65) {
      scene.remove(hr.mesh);
      honkRings.splice(i, 1);
    } else {
      hr.mesh.scale.setScalar(1 + hr.age * 7.5);
      hr.mesh.material.opacity = 1 - hr.age / 0.65;
    }
  }
}
