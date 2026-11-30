import * as THREE from 'three';
import { sound } from './audio.js';
import {
  starsRowEl, scoreEl, vehicleBadgeEl, gearBadgeEl, speedValEl, rpmBarEl, hijackPromptEl, bustedBannerEl,
  nightBtnEl, driftBtnEl, soundBtnEl, weatherBtnEl, xmasBtnEl, policeBtnEl, clearBtnEl, resetBtnEl
} from './dom.js';
import { scene, camera, renderer, setAlignedTransform, playerHeadlight, sunLight, nightSkyGroup, sunDisc } from './scene-setup.js';
import { WORLD_LIMIT, TOWN_ELEV, WATER_LEVEL, findNearestRoadAnywhere } from './roads.js';
import { getTerrainHeight, waterMesh, updateWaterWaves } from './terrain.js';
import { getDriveHeightAndWaterState } from './drive-surface.js';
import { ruralLots, driveways } from './water-lots.js';
import { hardColliders, destructibles, syncInstancedDestructible, blockByColliders } from './demolition.js';
import { dropTireMark, spawnParticle, particlePool, PARTICLE_POOL_SIZE, updateFireflies, updateFallingLeaves } from './effects.js';
import {
  buildWoodyWagonMesh, buildYellowTaxiMesh, buildPickupTruckMesh, buildPoliceCruiserMesh, buildRandomFamilyCar,
  beamConeGeo, trafficVehicles, parkedCars, policePool, setVehicleLights, updateVehicleMood, bumpVehicle, updateVehicleBump
} from './vehicles.js';
import { chimneySmokes, giantStarMesh, houseWindows, townClockHands, clearPaths, bayMarkers } from './town.js';
import { updateWildlife, notifyHorn, hitAnimals, animalAhead } from './wildlife-ai.js';
import { updateGulls } from './gulls.js';
import { updateHerons } from './herons.js';
import { lighthouseBeamPivot, lighthouseBeamMat } from './scenery.js';
import { updateMinimap, updateFullMap, toggleFullMap, isFullMapOpen, toggleContours } from './minimap.js';
import {
  isNightMode, weatherIndex, isChristmasMode, driftModeIdx, DRIFT_MODES, weatherSystem, WEATHER_COUNT,
  showToast, toggleNightMode, toggleWeather, toggleChristmasLandscape, cycleDriftMode, updateEnvironment, sunDirection, sunDiscHeight, timeOfDay
} from './ui-controls.js';

// Side-effect only modules: bouwen de scene op bij import (wegen/bruggen, stadje, bomen/struiken/rotsen, boerderij).
import './road-meshes.js';
import './props.js';
import { updateCrops, updateCows, hitCows } from './farm.js';
import './island-scenery.js';
import './vegetation.js';
import './autumn.js';
import './village-extras.js';
import './christmas.js';
import { updateAttractions, buildLookoutCampfire } from './attractions.js';
import { updateOrcas } from './orcas.js';
import { race, startRace, cancelRace, updateRace } from './race.js';
import { updateHarvest } from './harvest.js';
import { bindPolicePool, pickPursuers, startPursuit, releaseFromPursuit, markUnitLost, updatePolicePatrol } from './police.js';
import './school.js';
import './garden-center.js';
import './north-pier.js'; // viskraampje met oprit en twee parkeervakken aan de kustweg
import './touch-controls.js';
import { updateLogPiles } from './log-piles.js';
import { flight, planeIsNear, canExitPlane, enterPlane, exitPlane, setFlightKey, updateFlight, setAirfieldNight, planeObject, PLANE_BODY_R, planeOnGroundLevel, crashPlane, stopPlaneAgainst } from './flight.js';

// =========================================================
// OPRUIMING VAN WILDE BOSBOMEN, STRUIKEN & ROTSEN OP BEBOUWDE ZONES
// =========================================================
// Alle grote kavels met een vlak plateau (mall, diner, boerderijen) worden vrijgehouden van wilde begroeiing
const developedLots = ruralLots.filter((l) => l.flatBox);

function isInsideLotBox(x, z, lot, margin = 1.0) {
  const dx = x - lot.x;
  const dz = z - lot.z;
  const c = Math.cos(lot.yaw);
  const s = Math.sin(lot.yaw);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const fb = lot.flatBox;
  return lx >= fb.minLX - margin && lx <= fb.maxLX + margin && lz >= fb.minLZ - margin && lz <= fb.maxLZ + margin;
}

// Op opritten (en een strook ernaast) staan geen wilde bomen of struiken
function isOnDriveway(x, z) {
  for (const d of driveways) {
    const l2 = (d.x2 - d.x1) ** 2 + (d.z2 - d.z1) ** 2;
    if (l2 <= 0) continue;
    const t = THREE.MathUtils.clamp(((x - d.x1) * (d.x2 - d.x1) + (z - d.z1) * (d.z2 - d.z1)) / l2, 0, 1);
    if (Math.hypot(x - (d.x1 + t * (d.x2 - d.x1)), z - (d.z1 + t * (d.z2 - d.z1))) < d.halfWidth + 1.6) return true;
  }
  return clearPaths.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < c.r * c.r);
}

function isInClearedDevelopmentZone(x, z) {
  if (x >= -45.5 && x <= 45.5 && z >= 82.0 && z <= 137.5) return true;
  return developedLots.some((lot) => isInsideLotBox(x, z, lot, 1.5)) || isOnDriveway(x, z);
}

function purgeObstructingWildProps() {
  for (let i = destructibles.length - 1; i >= 0; i--) {
    const d = destructibles[i];
    if ((d.kind === 'tree' || d.kind === 'shrub') && !d.planted && isInClearedDevelopmentZone(d.x, d.z)) {
      if (d.instRefs) {
        d.mesh.scale.setScalar(0);
        syncInstancedDestructible(d);
      } else if (d.mesh && d.mesh.parent) {
        d.mesh.parent.remove(d.mesh);
      }
      destructibles.splice(i, 1);
    }
  }

  for (let i = hardColliders.length - 1; i >= 0; i--) {
    const col = hardColliders[i];
    if (col.r !== 0.95 && col.wild && developedLots.some((lot) => isInsideLotBox(col.x, col.z, lot, 0.5))) {
      if (col.mesh && col.mesh.parent) col.mesh.parent.remove(col.mesh);
      hardColliders.splice(i, 1);
    }
  }
}
purgeObstructingWildProps();

// =========================================================
// WANTED-STERREN, POLITIE-AI, HIJACKING & SLOOP-IMPACTS
// =========================================================
let playerVeh = buildWoodyWagonMesh();
scene.add(playerVeh.root);

let wantedHeat = 0;
let wantedStars = 0;
// Politie staat standaard uit: overtredingen leveren dan alleen punten op, geen sterren en geen achtervolging.
// Aanzetten met de knop in het menu of P (de keuze wordt onthouden).
let policeOn = false;
try { policeOn = localStorage.getItem('pinewood-police') === 'on'; } catch (e) { /* geen opslag */ }
let bustedTimer = 0;
let chaosScore = 0;
let escapeCooldown = 0;

function updateWantedHUD(flashPhase = false) {
  wantedStars = Math.min(5, Math.floor(wantedHeat / 95));
  let html = '';
  for (let i = 1; i <= 5; i++) {
    html += `<span class="${i <= wantedStars ? (flashPhase ? 'star-flash' : 'star-on') : 'star-off'}">★</span>`;
  }
  starsRowEl.innerHTML = html;
  scoreEl.textContent = `${Math.floor(chaosScore)} PTS`;
}

// Politie: vier echte auto's vanaf het bureau (zie police.js). Niemand wordt meer naast de speler neergezet.
function syncPoliceUnitsWithStars() {
  const desiredCops = wantedStars === 0 ? 0 : Math.min(policePool.length, Math.ceil(wantedStars * 0.85));
  const active = policePool.filter((c) => c.active);
  if (desiredCops === 0) {
    active.forEach((c) => releaseFromPursuit(c));
    return;
  }
  if (active.length < desiredCops) {
    const p = playerVeh.root.position;
    pickPursuers(policePool, desiredCops - active.length, p.x, p.z).forEach((c) => startPursuit(c));
  }
}

function addCrimeHeat(amount, reasonText) {
  if (!policeOn) {
    chaosScore += amount * 4;
    updateWantedHUD();
    if (amount >= 15) showToast(`${reasonText} (+${amount * 4} PTS)`);
    return;
  }
  const prevStars = wantedStars;
  wantedHeat = Math.min(500, wantedHeat + amount);
  chaosScore += amount * 4;
  escapeCooldown = 7.0;
  updateWantedHUD();
  syncPoliceUnitsWithStars();

  if (wantedStars > prevStars) showToast(`WANTED ★${wantedStars} — ${reasonText}`);
  else if (amount >= 15) showToast(`${reasonText} (+${amount * 4} PTS)`);
}

function clearWantedStars() {
  sound.init();
  wantedHeat = 0;
  wantedStars = 0;
  syncPoliceUnitsWithStars();
  updateWantedHUD();
  showToast('Wanted stars cleared — the Sheriff backs off');
}

function findHijackCandidate() {
  const px = playerVeh.root.position.x;
  const pz = playerVeh.root.position.z;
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

function tryHijackNearbyVehicle() {
  sound.init();
  const target = findHijackCandidate();
  if (!target) {
    showToast('Drive right next to another car to switch');
    return;
  }

  const oldVeh = playerVeh;
  oldVeh.body.rotation.set(0, 0, 0);
  oldVeh.frontPivots.forEach((p) => { p.rotation.y = 0; });
  if (oldVeh.sirenLight) oldVeh.sirenLight.intensity = 0;
  parkedCars.push(oldVeh);
  setVehicleLights(oldVeh, false); // achtergelaten auto: lichten uit

  if (target.source === 'traffic') {
    const tvSlot = trafficVehicles[target.index];
    playerVeh = tvSlot.veh;
    const replacement = Math.random() < 0.5 ? buildYellowTaxiMesh() : buildPickupTruckMesh(0x5b83a1, 'Lake Pickup');
    replacement.body.traverse((ch) => { if (ch.geometry === beamConeGeo) ch.visible = isNightMode; });
    scene.add(replacement.root);
    tvSlot.veh = replacement;
    tvSlot.u = (tvSlot.u + 0.45) % 1;
    addCrimeHeat(85, `${playerVeh.name} hijacked`);
  } else if (target.source === 'police') {
    const copSlot = policePool[target.index];
    playerVeh = copSlot.veh;
    playerVeh.playerSirenOn = true;
    // De politie is deze auto echt kwijt: er komt geen nieuwe voor in de plaats
    markUnitLost(copSlot);
    addCrimeHeat(135, 'Sheriff Interceptor stolen');
  } else if (target.source === 'parked') {
    parkedCars.splice(target.index, 1);
    playerVeh = target.veh;
    if (playerVeh.isPoliceModel) {
      playerVeh.playerSirenOn = true;
      addCrimeHeat(95, 'Sheriff Cruiser taken');
    } else {
      showToast(`Now driving the ${playerVeh.name}`);
    }
  }

  sound.playImpact('small');
  setVehicleLights(playerVeh, true);
  if (race.state !== 'idle' && playerVeh !== race.veh) cancelRace(null);
  carState.angle = target.yaw;
  carState.throttleHold = 0.35;
  carState.vx = Math.sin(target.yaw) * 10.0;
  carState.vz = Math.cos(target.yaw) * 10.0;
  vehicleBadgeEl.textContent = playerVeh.name;
  if (playerVeh.isRaceCar) startRace(playerVeh, carState);
}

const honkRings = [];
function triggerHornOrSiren() {
  sound.init();
  if (playerVeh.isPoliceModel) {
    playerVeh.playerSirenOn = !playerVeh.playerSirenOn;
    showToast(playerVeh.playerSirenOn ? 'Siren & lights ON' : 'Siren OFF');
  } else {
    sound.playHorn();
  }
  notifyHorn(playerVeh.root.position.x, playerVeh.root.position.z);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.6, 0.95, 20),
    new THREE.MeshBasicMaterial({ color: 0xffd23f, side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.copy(playerVeh.root.position).add(new THREE.Vector3(0, 2.4, 0));
  scene.add(ring);
  honkRings.push({ mesh: ring, age: 0 });
}

// Staat er een ander voertuig in de rijbaan vlak voor een voertuig? (verkeer en politie remmen dan af)
// self: het eigen voertuig (root), zodat het zichzelf niet ziet.
const vehicleRoots = [];
function collectVehicleRoots() {
  vehicleRoots.length = 0;
  trafficVehicles.forEach((tv) => vehicleRoots.push({ root: tv.veh.root, r: tv.veh.radius, tv }));
  policePool.forEach((u) => { if (u.veh.root.visible) vehicleRoots.push({ root: u.veh.root, r: u.veh.radius }); });
  // geparkeerde auto's tellen alleen als ze van hun plek zijn geduwd (dan kunnen ze op de weg staan)
  parkedCars.forEach((p) => {
    if (!p.home) p.home = { x: p.root.position.x, z: p.root.position.z };
    if (Math.hypot(p.root.position.x - p.home.x, p.root.position.z - p.home.z) > 0.8) vehicleRoots.push({ root: p.root, r: p.radius });
  });
  vehicleRoots.push({ root: playerVeh.root, r: playerVeh.radius });
  // het vliegtuig op de grond (geparkeerd of taxiënd): verkeer en politie stoppen ervoor
  if (planeOnGroundLevel()) vehicleRoots.push({ root: planeObject, r: PLANE_BODY_R });
}
function vehicleAhead(selfRoot, x, z, fx, fz, range, halfW) {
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

// isPlane: het vliegtuig (taxiënd of laag vliegend); alt = hoogte boven de grond. Remmen gaat dan via flight.speed.
// Donkergrijze rookwolkjes bij een harde aanrijding (transfer: de snelheid die het geraakte voertuig meekrijgt)
function crashSmoke(x, y, z, transfer) {
  if (transfer < 6) return;
  const n = Math.min(10, Math.round(transfer * 0.6));
  for (let k = 0; k < n; k++) {
    spawnParticle(new THREE.Vector3(x + (Math.random() - 0.5) * 1.4, y + 0.8 + Math.random() * 0.6, z + (Math.random() - 0.5) * 1.4), 'blacksmoke', 0.8 + Math.random() * 0.8);
  }
}

// Dieren aanrijden (wilde dieren en koeien): remmen, eventueel terugduwen, geluid en een beetje politie-aandacht.
// brakeTarget: een ander voertuig (politie, verkeer) met een eigen brake(f); dan geen politie-aandacht.
function handleAnimalImpacts(x, z, r, velX, velZ, vehicleKg, isPlane = false, brakeTarget = null) {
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
function handlePlaneVehicleContacts() {
  if (!planeOnGroundLevel()) return;
  if (!flight.active) {
    const p = playerVeh.root.position;
    const dx = p.x - flight.x;
    const dz = p.z - flight.z;
    const minD = playerVeh.radius + PLANE_BODY_R;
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

function nearPlayer(x, z, r) {
  const p = playerVeh.root.position;
  return (p.x - x) ** 2 + (p.z - z) ** 2 < r * r;
}

// Dezelfde botsregels voor andere voertuigen (politie, verkeer): objecten, bomen, heggen en dieren reageren,
// het voertuig remt af naar gewicht. target: { brake(f) } om de eigen snelheid te verlagen.
// Geeft een terugduw (zware dieren) terug.
function handleVehicleImpacts(x, z, r, velX, velZ, vehicleMass, target) {
  handleDestructibleImpacts(x, z, r, velX, velZ, vehicleMass, false, 0, false, target);
  return handleAnimalImpacts(x, z, r, velX, velZ, 1300 * vehicleMass, false, target);
}

function handleDestructibleImpacts(moverX, moverZ, moverRadius, velX, velZ, vehicleMass = 1.0, isPlayer = false, alt = 0, isPlane = false, brakeTarget = null) {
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
  for (let i = 0; i < destructibles.length; i++) {
    const d = destructibles[i];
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
        d.activeAnim = false;
        d.respawnTimer = 28.0;
        d.mesh.scale.set(d.origScale.x * 1.32, d.origScale.y * (d.squashY ?? 0.15), d.origScale.z * 1.32);
        for (let k = 0; k < 3; k++) spawnParticle(new THREE.Vector3(d.x, d.y + 0.4, d.z), 'leaf', 0.9);
        if (byPlayer) chaosScore += 12;
        if (audible) sound.playImpact('shrub');
        // door een struik of heg ploegen kost een beetje vaart (een heg iets meer dan een losse struik)
        brakeMover(1 - Math.min(0.06, (d.label === 'Hedge' ? 0.05 : 0.03) / vehicleMass));
      }
      continue;
    }

    if (d.kind === 'tree') {
      if (speed > 3.2) {
        d.intact = false;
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
        playerVeh.root.position.x += (dx / dist) * push;
        playerVeh.root.position.z += (dz / dist) * push;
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
        playerVeh.root.position.x += (dx / dist) * push;
        playerVeh.root.position.z += (dz / dist) * push;
      }
    }
  }
}

// =========================================================
// INPUT & SOEPELE 60FPS GAME LOOP
// =========================================================
const keys = { forward: false, backward: false, left: false, right: false, handbrake: false };
const carState = {
  vx: 0,
  vz: 0,
  angle: -Math.PI / 2,
  throttleHold: 0,
  steerVisual: 0,
  puffTimer: 0,
  skidTimer: 0,
  splashTimer: 0
};

function teleportToTown() {
  sound.init();
  playerVeh.root.position.set(32, TOWN_ELEV + 0.10, 78.4);
  carState.angle = -Math.PI / 2;
  carState.vx = 0;
  carState.vz = 0;
  carState.throttleHold = 0;
}

function resetToClosestRoad() {
  sound.init();
  const rs = findNearestRoadAnywhere(playerVeh.root.position.x, playerVeh.root.position.z);
  playerVeh.root.position.set(rs.x + rs.nx * 1.4, rs.y + 0.10, rs.z + rs.nz * 1.4);
  carState.angle = Math.atan2(rs.tx, rs.tz);
  carState.vx = 0;
  carState.vz = 0;
  carState.throttleHold = 0;
}

teleportToTown();
bindPolicePool(policePool);
// Kampvuur bij de uitkijktoren (na het bos, zodat de plek vrijgemaakt kan worden)
buildLookoutCampfire();
// Geparkeerde auto's in de parkeervakken: ongeveer de helft van de vakken bezet (niet waar al iets staat)
{
  scene.updateMatrixWorld(true);
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const eul = new THREE.Euler();
  const colors = [0x4f6d8a, 0xb8b2a6, 0x8a3b3b, 0x3f5f4a, 0xe8e2d4, 0x2b2f36, 0x6a7a8a, 0xc9a227];
  // vooral gewone auto's (sedan, hatchback, SUV, busje), af en toe een pickup, stationwagen of taxi
  const makeCar = () => {
    const r = Math.random();
    const hex = colors[Math.floor(Math.random() * colors.length)];
    if (r < 0.8) return buildRandomFamilyCar();
    if (r < 0.95) return buildPickupTruckMesh(hex, 'Pickup');
    return buildYellowTaxiMesh();
  };
  bayMarkers.forEach((m) => {
    if (Math.random() > 0.5) return;
    m.getWorldPosition(pos);
    if (parkedCars.some((p) => Math.hypot(p.root.position.x - pos.x, p.root.position.z - pos.z) < 3.0)) return;
    m.getWorldQuaternion(quat);
    eul.setFromQuaternion(quat, 'YXZ');
    const car = makeCar();
    car.root.position.set(pos.x, pos.y + 0.08, pos.z);
    car.root.rotation.y = eul.y;
    scene.add(car.root);
    parkedCars.push(car);
  });
}
// Gevarieerde routes: het verkeer kan op kruispunten afslaan naar een andere weg en rijdt aan het eind van een
// weg door naar de aansluitende weg (in plaats van te keren). Daarvoor zoeken we waar de verkeersroutes elkaar raken.
const trafficRoutes = [];
const routeJunctions = new Map(); // curve -> [{ u, to: route, uTo }]
{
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
// Alle geparkeerde auto's (ook die later door andere modules zijn neergezet): lichten uit
parkedCars.forEach((v) => setVehicleLights(v, false));
policePool.forEach((u) => {
  u.onBump = () => {
    addCrimeHeat(60, 'Hit a police car');
    const tr = bumpVehicle(u.veh, u.veh.root.position.x - playerVeh.root.position.x, u.veh.root.position.z - playerVeh.root.position.z, Math.hypot(carState.vx, carState.vz), 1300 * (playerVeh.stats?.mass ?? 1));
    crashSmoke(u.veh.root.position.x, u.veh.root.position.y, u.veh.root.position.z, tr);
  };
});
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
function renderPoliceButton() {
  policeBtnEl.innerHTML = `<span>Police: ${policeOn ? 'ON' : 'OFF'}</span><span class="kbd-hint">P</span>`;
  policeBtnEl.classList.toggle('active-mode', policeOn);
  starsRowEl.style.opacity = policeOn ? '1' : '0.35';
}
function togglePolice() {
  sound.init();
  policeOn = !policeOn;
  try { localStorage.setItem('pinewood-police', policeOn ? 'on' : 'off'); } catch (e) { /* niet opslaan */ }
  if (!policeOn) {
    wantedHeat = 0;
    wantedStars = 0;
    syncPoliceUnitsWithStars();
    updateWantedHUD();
    showToast('Police off — crashes only score points');
  } else {
    showToast('Police on — crashes and theft earn wanted stars');
  }
  renderPoliceButton();
}
renderPoliceButton();
policeBtnEl.addEventListener('click', togglePolice);
clearBtnEl.addEventListener('click', clearWantedStars);
resetBtnEl.addEventListener('click', resetToClosestRoad);

function toggleFlight() {
  if (flight.active) {
    if (!canExitPlane()) {
      showToast('Land and come to a stop before getting out');
      return;
    }
    const spot = exitPlane();
    const st = getDriveHeightAndWaterState(spot.x, spot.z);
    playerVeh.root.position.set(spot.x, st.height, spot.z);
    playerVeh.root.visible = true;
    carState.angle = spot.angle;
    carState.vx = 0;
    carState.vz = 0;
    carState.throttleHold = 0;
    showToast('Got out — back in your car');
    return true;
  }
  if (planeIsNear(playerVeh.root.position.x, playerVeh.root.position.z)) {
    Object.keys(keys).forEach((k) => { keys[k] = false; });
    carState.vx = 0;
    carState.vz = 0;
    playerVeh.root.visible = false;
    enterPlane();
    return true;
  }
  return false;
}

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

const clock = new THREE.Clock();
const camOffset = new THREE.Vector3(0, 11.8, -20.5);
const currentCamPos = playerVeh.root.position.clone().add(
  camOffset.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), carState.angle)
);
const currentLookAt = playerVeh.root.position.clone();
const tempQuat = new THREE.Quaternion();
const tempVec = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.045);
  const elapsed = clock.getElapsedTime();

  // --- 1. Progressief Gaspedaal & Drift-Fysica ---
  const vStats = playerVeh.stats;
  const dMode = DRIFT_MODES[driftModeIdx];
  const curY = playerVeh.root.position.y;
  const surfNow = getDriveHeightAndWaterState(playerVeh.root.position.x, playerVeh.root.position.z, curY);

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
  playerVeh.frontPivots.forEach((p) => { p.rotation.y = carState.steerVisual; });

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

  let nextX = THREE.MathUtils.clamp(playerVeh.root.position.x + carState.vx * dt, -WORLD_LIMIT, WORLD_LIMIT);
  let nextZ = THREE.MathUtils.clamp(playerVeh.root.position.z + carState.vz * dt, -WORLD_LIMIT, WORLD_LIMIT);

  handleDestructibleImpacts(nextX, nextZ, playerVeh.radius, carState.vx, carState.vz, vStats.mass, true);
  // stapels boomstammen: met vaart overhoop, langzaam massief, losse stammen wegduwen
  {
    const lp = updateLogPiles(dt, { x: nextX, z: nextZ, y: playerVeh.root.position.y, r: playerVeh.radius, vx: carState.vx, vz: carState.vz, kg: 1300 * vStats.mass });
    if (lp.hit) {
      sound.playImpact('tree');
      for (let k = 0; k < 5; k++) spawnParticle(new THREE.Vector3(nextX + carState.vx * 0.1, playerVeh.root.position.y + 1, nextZ + carState.vz * 0.1), 'chip', 1.1);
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
    const push = handleAnimalImpacts(nextX, nextZ, playerVeh.radius, carState.vx, carState.vz, 1300 * vStats.mass);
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

  const carY = playerVeh.root.position.y;
  for (let i = 0; i < hardColliders.length; i++) {
    const col = hardColliders[i];
    // botsranden met een hoogtebereik (brugmuurtjes, pijlers) gelden alleen op die hoogte
    if ((col.yMin !== undefined && carY < col.yMin) || (col.yMax !== undefined && carY > col.yMax)) continue;
    const dx = nextX - col.x;
    const dz = nextZ - col.z;
    const minDist = playerVeh.radius + col.r;
    if (dx * dx + dz * dz < minDist * minDist) {
      const dist = Math.hypot(dx, dz) || 0.001;
      const push = minDist - dist;
      nextX += (dx / dist) * push;
      nextZ += (dz / dist) * push;
      if (totalSpeed > 6) sound.playImpact('small');
      carState.vx *= 0.55;
      carState.vz *= 0.55;
    }
  }

  for (const pCar of parkedCars) {
    const dx = nextX - pCar.root.position.x;
    const dz = nextZ - pCar.root.position.z;
    const dist = Math.hypot(dx, dz);
    const minDist = playerVeh.radius + pCar.radius;
    if (dist < minDist && dist > 0.001) {
      const push = minDist - dist;
      nextX += (dx / dist) * push * 0.5;
      nextZ += (dz / dist) * push * 0.5;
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
    nextX = playerVeh.root.position.x;
    nextZ = playerVeh.root.position.z;
  }

  const finalSurface = getDriveHeightAndWaterState(nextX, nextZ, curY);
  // meetpunt voor de helling krijgt de huidige hoogte mee: onder een brug (bijv. op het ijs) telt het brugdek
  // er niet mee, anders gaat de auto op zijn achterkant staan
  const aheadSurface = getDriveHeightAndWaterState(nextX + newFx * 2.2, nextZ + newFz * 2.2, finalSurface.height);
  const slopePitch = THREE.MathUtils.clamp(-Math.atan2(aheadSurface.height - finalSurface.height, 2.2), -0.6, 0.6);

  setAlignedTransform(playerVeh.root, nextX, finalSurface.height, nextZ, carState.angle, slopePitch);

  if (isNightMode) {
    playerHeadlight.position.set(nextX + newFx * 1.6, finalSurface.height + 1.15, nextZ + newFz * 1.6);
    playerHeadlight.target.position.set(nextX + newFx * 24, aheadSurface.height - 0.5, nextZ + newFz * 24);
  }
  sunLight.position.set(nextX + sunDirection.x * 95, finalSurface.height + sunDirection.y * 95, nextZ + sunDirection.z * 95);
  sunLight.target.position.set(nextX, finalSurface.height, nextZ);

  const isDrifting = !finalSurface.inShallowWater && totalSpeed > 6.5 && (Math.abs(sideSpeed) > 2.6 || (keys.handbrake && totalSpeed > 7.0));
  const driftRoll = THREE.MathUtils.clamp(-sideSpeed * 0.017 - steerInput * 0.07, -0.22, 0.22);
  const accelPitch = keys.forward ? -0.02 - carState.throttleHold * 0.035 : keys.handbrake ? 0.045 : 0;

  playerVeh.body.rotation.z = THREE.MathUtils.lerp(playerVeh.body.rotation.z, driftRoll, 9 * dt);
  playerVeh.body.rotation.x = THREE.MathUtils.lerp(playerVeh.body.rotation.x, accelPitch, 10 * dt);
  playerVeh.wheels.forEach((w) => { w.rotation.x += (fwdSpeed * dt) / 0.46; });

  if (playerVeh.isPoliceModel) {
    if (playerVeh.playerSirenOn) {
      const fRed = Math.floor(elapsed * 9.5) % 2 === 0;
      playerVeh.redBar.scale.setScalar(fRed ? 1.25 : 0.9);
      playerVeh.blueBar.scale.setScalar(!fRed ? 1.25 : 0.9);
      playerVeh.sirenLight.color.setHex(fRed ? 0xff2222 : 0x2288ff);
      playerVeh.sirenLight.intensity = isNightMode ? 4.5 : 2.8;
    } else {
      playerVeh.sirenLight.intensity = 0;
    }
  }

  if (isDrifting) {
    chaosScore += (Math.abs(sideSpeed) + 2) * dt * 4.0;
    carState.skidTimer += dt;
    if (carState.skidTimer > 0.024) {
      carState.skidTimer = 0;
      const travelHeading = Math.atan2(carState.vx, carState.vz);

      [-playerVeh.trackHalfW, playerVeh.trackHalfW].forEach((wheelX) => {
        tempVec.set(wheelX, 0, playerVeh.rearAxleZ).applyAxisAngle(new THREE.Vector3(0, 1, 0), carState.angle).add(playerVeh.root.position);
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
      [-playerVeh.trackHalfW, playerVeh.trackHalfW].forEach((sideX) => {
        tempVec.set(sideX, WATER_LEVEL - finalSurface.height + 0.15, 0.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), carState.angle).add(playerVeh.root.position);
        spawnParticle(tempVec, 'splash', 1.0);
      });
    }
  }

  updateFlight(dt, elapsed);
  handlePlaneVehicleContacts();
  // Het vliegtuig taxiënd of laag vliegend: boomtoppen, struiken, losse objecten en dieren reageren erop
  if (flight.active && flight.crashTimer <= 0 && flight.speed > 1.5) {
    const alt = flight.y - 1.13 - Math.max(getTerrainHeight(flight.x, flight.z), WATER_LEVEL);
    const pvx = Math.sin(flight.heading) * flight.speed;
    const pvz = Math.cos(flight.heading) * flight.speed;
    handleDestructibleImpacts(flight.x, flight.z, 2.4, pvx, pvz, 1.6, false, alt, true);
    if (alt < 1.5) handleAnimalImpacts(flight.x, flight.z, 2.4, pvx, pvz, 2000, true);
  }
  setAirfieldNight(isNightMode);
  if (!flight.active) updateHarvest(dt, playerVeh, carState);
  if (!flight.active) updateRace(dt, playerVeh, carState);
  else if (race.state !== 'idle') cancelRace('Race cancelled');
  document.body.classList.toggle('flying', flight.active);
  const hijackCand = flight.active ? null : findHijackCandidate();
  if (flight.active && canExitPlane()) {
    hijackPromptEl.textContent = '[F] Get out';
    hijackPromptEl.classList.add('visible');
  } else if (flight.active) {
    hijackPromptEl.classList.remove('visible');
  } else if (planeIsNear(playerVeh.root.position.x, playerVeh.root.position.z)) {
    hijackPromptEl.textContent = '[F] Board the plane';
    hijackPromptEl.classList.add('visible');
  } else if (hijackCand) {
    hijackPromptEl.textContent = `[F] Switch to ${hijackCand.veh.name}`;
    hijackPromptEl.classList.add('visible');
  } else {
    hijackPromptEl.classList.remove('visible');
  }

  // --- 2. Dieren: lopen, schrikken, oversteken (zie wildlife-ai.js) ---
  const px = playerVeh.root.position.x;
  const pz = playerVeh.root.position.z;
  updateWildlife(dt, elapsed, px, pz, flight.active ? 0 : totalSpeed);
  updateGulls(dt, elapsed, px, pz, flight.active ? 0 : totalSpeed);
  updateHerons(dt, elapsed, px, pz, flight.active ? 0 : totalSpeed);

  // --- 3. Burgerverkeer ---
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
    const shouldYield = (distToPlayer < 11.5 && dotFront > 0.45 && wantedStars === 0) || !!blocker ||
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
    const minDist = playerVeh.radius + tv.veh.radius;
    if (dist < minDist && dist > 0.001) {
      const push = minDist - dist;
      playerVeh.root.position.x += (dx / dist) * push;
      playerVeh.root.position.z += (dz / dist) * push;
      carState.vx = (dx / dist) * Math.max(9, totalSpeed * 0.55);
      carState.vz = (dz / dist) * Math.max(9, totalSpeed * 0.55);

      if (tv.hitCooldown <= 0 && totalSpeed > 2.5) {
        // de andere auto krijgt een klap naar snelheid en gewicht: schiet opzij, helt over, stopt even en toetert
        const tr = bumpVehicle(tv.veh, -dx, -dz, totalSpeed, 1300 * (playerVeh.stats?.mass ?? 1));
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

  // --- 3a. Sfeer bij de voertuigen: remlichten, uitlaatwolkjes, ruitenwissers, stopbord van de schoolbus ---
  {
    // wissers bij regen en bij sneeuw (ook in de winter, als het sneeuwt)
    const raining = weatherIndex === 1 || weatherIndex === 2 || isChristmasMode;
    const smoke = (p) => spawnParticle(p.clone(), 'smoke', 0.35);
    const mood = (veh, spd) => {
      updateVehicleMood(veh, dt, elapsed, spd, veh.prevSpeed ?? spd, raining, smoke);
      veh.prevSpeed = spd;
    };
    if (!flight.active) mood(playerVeh, totalSpeed);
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

  // --- 3b. Politie op patrouille / terug naar de route / garage ---
  updatePolicePatrol(dt, elapsed, px, pz, playerVeh, carState, handleVehicleImpacts, animalAhead, vehicleAhead);

  // --- 4. GTA Politie-Achtervolging AI ---
  let anyCopClose = false;
  let closestCopDist = Infinity;
  const sirenToggle = Math.floor(elapsed * 8.5) % 2 === 0;
  updateWantedHUD(wantedStars > 0 && sirenToggle);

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

    const copMaxSpeed = 37.0 + wantedStars * 3.4;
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
      if (v.root === cop.veh.root || v.root === playerVeh.root) continue;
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
    const minHit = playerVeh.radius + cop.veh.radius;

    if (pDist < minHit && pDist > 0.001) {
      const push = minHit - pDist;
      playerVeh.root.position.x += (pDx / pDist) * push * 0.6;
      playerVeh.root.position.z += (pDz / pDist) * push * 0.6;
      cop.veh.root.position.x -= (pDx / pDist) * push * 0.4;
      cop.veh.root.position.z -= (pDz / pDist) * push * 0.4;

      sound.playImpact('small');
      carState.vx += cop.vx * (0.45 / vStats.mass);
      carState.vz += cop.vz * (0.45 / vStats.mass);
      cop.vx *= -0.35;
      cop.vz *= -0.35;
    }

    if (pDist < 4.8 && totalSpeed < 2.8) {
      bustedTimer += dt;
      if (bustedTimer > 2.0) {
        bustedTimer = 0;
        bustedBannerEl.classList.add('show');
        setTimeout(() => bustedBannerEl.classList.remove('show'), 2600);
        clearWantedStars();
        teleportToTown();
      }
    }
  });

  if (wantedHeat > 0) {
    if (escapeCooldown > 0) escapeCooldown -= dt;
    else if (!anyCopClose) {
      wantedHeat = Math.max(0, wantedHeat - 20 * dt);
      const newStars = Math.min(5, Math.floor(wantedHeat / 95));
      if (newStars < wantedStars) {
        wantedStars = newStars;
        syncPoliceUnitsWithStars();
        if (wantedStars === 0) showToast('Escaped — the Sheriff lost you!');
      }
    }
  }
  if (!anyCopClose || totalSpeed >= 2.8) bustedTimer = Math.max(0, bustedTimer - dt * 1.5);

  const playerSirenFactor = playerVeh.isPoliceModel && playerVeh.playerSirenOn ? 0.85 : 0;
  const copSirenFactor = closestCopDist < 95 ? 1 - closestCopDist / 95 : 0;
  const dashInfo = sound.updateContinuous(
    totalSpeed, vStats.maxSpeed, carState.throttleHold, isDrifting, finalSurface.onAsphalt,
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

  // Botsreacties (na het plaatsen van verkeer en politie, zodat de klap op het hele voertuig met wielen werkt)
  trafficVehicles.forEach((tv) => updateVehicleBump(tv.veh, dt));
  parkedCars.forEach((pv) => updateVehicleBump(pv, dt, (x, z) => getDriveHeightAndWaterState(x, z).height));
  policePool.forEach((u) => updateVehicleBump(u.veh, dt));

  // --- 5. Omvallende Bomen & Vliegende Paaltjes ---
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
          d.mesh.position.set(d.origX, d.origY, d.origZ);
          d.mesh.quaternion.copy(d.origQuat);
          d.mesh.scale.copy(d.origScale);
        } else {
          d.respawnTimer = 5.0;
        }
      }
    }
    if (d.instRefs) syncInstancedDestructible(d);
  }

  // --- 6. Weer, Vuurtorenstraal & Gepoolde Deeltjes ---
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
  updateCows(px, pz, dt, elapsed);
  nightSkyGroup.position.set(px, 0, pz);
  // Zichtbare zon: zakt bij zonsondergang echt achter de horizon
  const sunElev = Math.max(-0.12, sunDiscHeight);
  sunDisc.position.set(px + sunDirection.x * 700, sunElev * 520 + 10, pz + sunDirection.z * 700);

  if (weatherSystem.visible) {
    const posArr = weatherSystem.geometry.attributes.position.array;
    const isRain = weatherIndex === 1;
    const fallSpeed = isRain ? 28.0 : 5.2;

    for (let i = 0; i < WEATHER_COUNT; i++) {
      const idx = i * 3;
      posArr[idx + 1] -= fallSpeed * dt;
      if (!isRain) posArr[idx] += Math.sin(elapsed * 1.8 + i) * 1.4 * dt;

      if (posArr[idx + 1] < playerVeh.root.position.y - 4) {
        posArr[idx] = px + (Math.random() - 0.5) * 90;
        posArr[idx + 1] = playerVeh.root.position.y + 26 + Math.random() * 10;
        posArr[idx + 2] = pz + (Math.random() - 0.5) * 90;
      }
    }
    weatherSystem.geometry.attributes.position.needsUpdate = true;
  }

  carState.puffTimer += dt * (0.5 + totalSpeed * 0.28);
  if (carState.puffTimer > 0.36) {
    carState.puffTimer = 0;
    tempVec.set(-0.6, 0.48, playerVeh.rearAxleZ - 0.8).applyAxisAngle(new THREE.Vector3(0, 1, 0), carState.angle).add(playerVeh.root.position);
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

  if (isNightMode) {
    houseWindows.forEach((w) => {
      w.timer -= dt;
      if (w.timer <= 0) {
        w.mesh.visible = Math.random() > 0.3;
        w.timer = 6 + Math.random() * 16;
      }
    });
  }

  updateFireflies(dt, elapsed, px, pz, isNightMode);
  updateFallingLeaves(dt, elapsed, px, playerVeh.root.position.y, pz, isChristmasMode);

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

  waterMesh.position.y = WATER_LEVEL + Math.sin(elapsed * 1.6) * 0.04;
  updateWaterWaves(elapsed);

  // --- 7. Volgcamera ---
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
    tempVec.set(0, 11.4 + speedZoom * 0.35, -19.5 - speedZoom).applyAxisAngle(new THREE.Vector3(0, 1, 0), carState.angle).add(playerVeh.root.position);
    const camGround = getTerrainHeight(tempVec.x, tempVec.z);
    tempVec.y = Math.max(tempVec.y, Math.max(camGround, WATER_LEVEL) + 4.2);

    currentCamPos.lerp(tempVec, 7.2 * dt);
    camera.position.copy(currentCamPos);

    tempVec.set(px + carState.vx * 0.12, playerVeh.root.position.y + 1.85, pz + carState.vz * 0.12);
    currentLookAt.lerp(tempVec, 12.0 * dt);
    camera.lookAt(currentLookAt);
    if (vehicleBadgeEl.textContent === 'Piper Cub') vehicleBadgeEl.textContent = playerVeh.name;
  }

  const activeCops = policePool.filter((c) => c.state !== 'lost' && c.veh.root.visible).map((c) => c.veh.root.position);
  const mapX = flight.active ? flight.x : px;
  const mapZ = flight.active ? flight.z : pz;
  const mapAngle = flight.active ? flight.heading : carState.angle;
  updateMinimap(mapX, mapZ, mapAngle, activeCops);
  updateFullMap(mapX, mapZ, mapAngle, activeCops);

  renderer.render(scene, camera);
  hideLoadingScreen();
}

// Laadscherm weg na het tweede beeld (het eerste beeld compileert de shaders en hapert nog)
let framesDrawn = 0;
function hideLoadingScreen() {
  if (framesDrawn > 2) return;
  framesDrawn++;
  if (framesDrawn !== 2) return;
  const ls = document.getElementById('loading-screen');
  if (!ls) return;
  ls.classList.add('done');
  setTimeout(() => { if (ls.remove) ls.remove(); }, 700);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();