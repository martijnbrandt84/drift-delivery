// =========================================================
// PINEWOOD ISLAND — opstart en gameloop
// De wereld wordt opgebouwd door de modules hieronder te importeren (de VOLGORDE telt: latere onderdelen
// maken ruimte vrij in eerder geplaatste begroeiing). Daarna zet main.js de speler neer en draait de gameloop,
// die per beeld de onderdelen in een vaste volgorde bijwerkt. Zie ARCHITECTURE.md.
// =========================================================
import * as THREE from 'three';
import './core/audio.js';
import './core/dom.js';
import { camera, christmasGroup, deciduousFoliageObjects, mutableMats, pineSnowCapObjects, renderer, scene } from './core/scene-setup.js';
import './world/roads.js';
import './world/terrain.js';
import './world/drive-surface.js';
import './world/water-lots.js';
import { destructibles } from './physics/demolition.js';
import './core/effects.js';
import { buildWoodyWagonMesh, policePool, trafficVehicles, parkedCars, mergeVehicleBody } from './vehicles/vehicles.js';
import './places/town.js';
import { updateWildlife, animalAhead } from './wildlife/wildlife-ai.js';
import { updateGulls } from './wildlife/gulls.js';
import { updateSeals } from './wildlife/seals.js';
import './world/scenery.js';
import './core/minimap.js';
import './core/ui-controls.js';
// bouwen de scene op bij import: wegen/bruggen, stadje, bomen/struiken/rotsen, boerderij, plekken, seizoenen
import './world/road-meshes.js';
import './world/props.js';
import './places/downtown.js'; // Downtown Pinewood: stratenplan uit world/town-plan.js, gebouwen, lantaarns, kade
import './places/downtown-parks.js'; // het plein, Lake Park met pier en muziekkapel, Elm Green
import './places/farm.js';
import './world/island-scenery.js';
import './world/vegetation.js';
import './world/lilies.js'; // waterlelies langs de meren en vijvers
import './seasons/autumn.js';
import './places/village-extras.js';
import './seasons/christmas.js';
import { buildLookoutCampfire } from './places/attractions.js';
import './wildlife/orcas.js';
import './vehicles/race.js';
import './vehicles/harvest.js';
import { bindPolicePool, updatePolicePatrol } from './vehicles/police.js';
import './places/school.js';
import './places/hospital.js';
import './places/sunset-point.js';
import './places/gas-station.js';
import './places/substation.js';
import './places/lodge.js'; // Moose Lake Lodge: hotel met glazen A-gevel, oprijdak en voorplein
import './places/garden-center.js';
import './places/north-pier.js'; // viskraampje met oprit en twee parkeervakken aan de kustweg
import './core/touch-controls.js';
import './physics/log-piles.js';
import { airfieldLights, flight, planeObject, planeAltitude } from './vehicles/flight.js';

// spel: speler, besturing, verkeer, politie, sfeer, camera en HUD (geen opbouw bij import)
import { game, carState, threat } from './player/state.js';
import { purgeObstructingWildProps } from './world/clearing.js';
import { placeRoadSigns } from './world/scenery.js';
import { placeSiteHydrants } from './places/site-hydrants.js';
import { buildStreetFurniture, updateStreetFurniture } from './world/street-furniture.js';
import { teleportToTown } from './player/respawn.js';
import { initControls, updateSwitchPrompt, updateHonkRings } from './player/controls.js';
import { updatePlayerDriving } from './player/driving.js';
import { updatePlayerAircraft } from './player/aircraft.js';
import { initCamera, updateCamera } from './player/camera.js';
import { handleVehicleImpacts, updateKnockedObjects } from './physics/impacts.js';
import { initTrafficRoutes, updateTraffic, updateVehicleAmbience, updateVehicleBumps, vehicleAhead } from './vehicles/traffic.js';
import { fillParkingBays, parkedLightsOff } from './vehicles/parking.js';
import { initPoliceBumps, updatePoliceChase } from './vehicles/police-chase.js';
import { updateAmbience } from './world/ambience.js';
import { updateDashboard, updateMaps, hideLoadingScreen } from './core/hud.js';
import { freezeStatic } from './core/static.js';
import { mergeStaticWorld, updateTileOutlines } from './core/merge-static.js';
import { updateDetailLod } from './core/detail-lod.js';
import { ensureBaked as bakeMap } from './core/minimap.js';
import { houseWindows, nightLampHalos, dinerNightLights, warmWindowMat } from './places/town.js';
import { prepareWindowLights } from './core/window-lights.js';
import { glassShopMat } from './places/downtown-kit.js';
import { studioParam, runStudio } from './core/studio.js';
import { updateQuality } from './core/quality.js'; // lichter beeld op trage toestellen // index.html?studio=motel: één plek los bekijken

// ---------- opstart (na het opbouwen van de wereld) ----------
placeRoadSigns(); // wegwijzers op vaste afstand van de weg, vrij van hekken en gebouwen
placeSiteHydrants(); // brandkranen bij de inrit van de grotere publieke plekken (na de wegwijzers)
buildStreetFurniture(); // verkeerslichten, palen met draden, verkeersborden en reclame (world/street-furniture.js)
purgeObstructingWildProps();
game.playerVeh = buildWoodyWagonMesh();
scene.add(game.playerVeh.root);
teleportToTown();
bindPolicePool(policePool);
// Kampvuur bij de uitkijktoren (na het bos, zodat de plek vrijgemaakt kan worden)
buildLookoutCampfire();
fillParkingBays();
initTrafficRoutes();
parkedLightsOff();
initPoliceBumps();
initControls();
initCamera();
// Samenvoegen kan uit voor audits die de losse onderdelen moeten zien (tools/audits/common.mjs)
const MERGE = !globalThis.__PINEWOOD_NO_MERGE__ && !studioParam;
// Vaste carrosseriedelen per voertuig samenvoegen (minder tekenopdrachten, zie vehicle-kit.js)
if (MERGE) [...trafficVehicles.map((tv) => tv.veh), ...parkedCars, ...policePool.map((u) => u.veh), game.playerVeh].forEach(mergeVehicleBody);
// Alles wat stilstaat vastzetten (prestaties, zie core/static.js). Bewegend: wat met markDynamic is gemarkeerd,
// plus alle voertuigen. Wat je omver kunt rijden staat ook vast tot het geraakt wordt (thaw in impacts.js).
export const freezeStats = freezeStatic(scene, [
  ...trafficVehicles.map((tv) => tv.veh.root),
  // geparkeerde auto's staan vast tot een klap, wegduwen of instappen (thaw); schoolbussen klappen hun stopbord uit
  ...parkedCars.filter((p) => p.body.userData.schoolBus).map((p) => p.root),
  ...policePool.map((u) => u.veh.root),
  game.playerVeh.root,
  planeObject
]);
// Stilstaande onderdelen per vak samenvoegen (minder tekenopdrachten, zie core/merge-static.js). Eerst de kaart
// bakken: die leest de omtrek van gebouwen uit hun eigen meshes. Wat per seizoen of 's nachts aan/uit gaat
// blijft los.
bakeMap();
// ramen met warmWindowMat en winkelglas gaan in de shader aan/uit en mogen dus mee in het samenvoegen (core/window-lights.js)
prepareWindowLights(houseWindows, [warmWindowMat, glassShopMat]);
export const mergeStats = !MERGE ? { candidates: 0, merged: 0, meshes: 0 } : mergeStaticWorld(scene, [
  christmasGroup, ...pineSnowCapObjects,
  ...houseWindows.filter((w) => !w.shader).map((w) => w.mesh), ...nightLampHalos, ...dinerNightLights, ...airfieldLights
], [
  // wat later losgemaakt kan worden (thaw): omver te rijden objecten en geparkeerde auto's
  ...destructibles.map((d) => d.mesh), ...parkedCars.map((p) => p.root)
], [
  // gaan als geheel aan/uit: per vak samengevoegd, het resultaat komt in dezelfde lijst
  deciduousFoliageObjects
], mutableMats);

// ---------- gameloop ----------
const clock = new THREE.Clock();
let framesRendered = 0;

function animate() {
  requestAnimationFrame(animate);
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 0.045);
  const elapsed = clock.getElapsedTime();

  // 1. speler: rijden (of vliegen), hint onderin
  const drive = updatePlayerDriving(dt, elapsed);
  updatePlayerAircraft(dt, elapsed);
  updateSwitchPrompt();
  const px = game.playerVeh.root.position.x;
  const pz = game.playerVeh.root.position.z;
  // de dieren kijken naar waar de speler echt is: in het vliegtuig het vliegtuig (met zijn hoogte en lawaai),
  // anders de auto. Ook wie zichtbaar is en wakker blijft, hangt hiervan af.
  const ax = flight.active ? flight.x : px;
  const az = flight.active ? flight.z : pz;
  threat.alt = flight.active ? planeAltitude() : 0;
  threat.loud = flight.active ? 12 : 0;
  const speedForAnimals = flight.active ? flight.speed : drive.totalSpeed;

  // 2. dieren: lopen, schrikken, oversteken
  updateWildlife(dt, elapsed, ax, az, speedForAnimals);
  updateGulls(dt, elapsed, ax, az, speedForAnimals);
  updateSeals(dt, elapsed, ax, az, speedForAnimals);

  // 3. verkeer en politie
  updateStreetFurniture(dt); // verkeerslichten
  updateTraffic(dt, px, pz, drive.totalSpeed);
  updateVehicleAmbience(dt, elapsed, px, pz, drive.totalSpeed);
  updatePolicePatrol(dt, elapsed, px, pz, game.playerVeh, carState, handleVehicleImpacts, animalAhead, vehicleAhead);
  const closestCopDist = updatePoliceChase(dt, elapsed, px, pz, drive.totalSpeed, drive.vStats);
  updateDashboard(elapsed, drive, closestCopDist);
  updateVehicleBumps(dt);

  // 4. omgereden objecten, sfeer, camera, kaart
  updateKnockedObjects(dt, px, pz);
  updateAmbience(dt, elapsed, px, pz, drive.totalSpeed, ax, az);
  updateHonkRings(dt);
  updateCamera(dt, px, pz, drive.totalSpeed);
  updateMaps(px, pz);

  // beeldtijd meten tijdens het rijden of vliegen; bij aanhoudend traag beeld een stap lichter (core/quality.js)
  updateTileOutlines(camera.position.x, camera.position.z); // lijnen van verre vakken niet tekenen (core/merge-static.js)
  // geparkeerde auto's: lampjes en dunne lijnen alleen van dichtbij (core/detail-lod.js); om de 10 beelden
  if (framesRendered % 10 === 0) for (const pv of parkedCars) {
    const q = pv.root.position;
    updateDetailLod(pv.root, Math.hypot(q.x - camera.position.x, q.z - camera.position.z));
  }
  updateQuality(rawDt, (flight.active ? flight.speed : drive.totalSpeed) > 3, ++framesRendered > 3);
  renderer.render(scene, camera);
  hideLoadingScreen();
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Studio: geen gameloop, alleen de gekozen plek (core/studio.js)
if (studioParam) runStudio(studioParam);
else animate();
