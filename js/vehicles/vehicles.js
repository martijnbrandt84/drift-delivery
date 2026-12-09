import { buildFamilyCarMesh, buildLimousineMesh, buildPoliceCruiserMesh, buildSportsCarMesh, buildYellowTaxiMesh } from './cars.js';
import { buildCargoTruckMesh, buildIceCreamTruckMesh, buildPickupTruckMesh, buildSchoolBusMesh, buildSnowplowMesh, buildTractorMesh } from './trucks.js';
import { setVehicleLights } from './vehicle-kit.js';
import { buildDeliveryScooterMesh } from './scooter.js';
import { addMinigameMarker } from './minigame-markers.js';

// =========================================================
// VOERTUIGEN — verzamelmodule (bouwstenen in vehicle-kit.js, personenauto's in cars.js, bedrijfswagens in
// trucks.js) en de voertuigen die bij het laden worden neergezet: verkeer, geparkeerde wagens, politie.
// =========================================================
import { scene } from '../core/scene-setup.js';
import { lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, valleyCurve, getValleyBaseElev, getValleyBridgeAtU, ringCurve, getRingBaseElev, getRingBridgeAtU, timberTrail, connectorRoads, branchRoads, townStreetDefs } from '../world/roads.js';
import { ruralLots } from '../world/water-lots.js';
import { getTerrainHeight } from '../world/terrain.js';
export * from './vehicle-kit.js';
export * from './cars.js';
export * from './trucks.js';

export const parkedCars = [];
export const trafficVehicles = [];

function spawnTrafficVehicle(vehData, curve, elevFn, bridgeFn, startU, dir, cruiseSpeed, laneOffset, isClosed) {
  scene.add(vehData.root);
  trafficVehicles.push({
    veh: vehData, curve, elevFn, bridgeFn,
    u: startU, dir, cruiseSpeed, currentSpeed: cruiseSpeed, laneOffset, isClosed,
    curveLength: curve.getLength(), hitCooldown: 0
  });
}

spawnTrafficVehicle(buildSchoolBusMesh(), lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, 0.47, -1, 13.0, -2.2, true);
spawnTrafficVehicle(buildYellowTaxiMesh(), lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, 0.53, 1, 17.5, 2.2, true);
spawnTrafficVehicle(buildPickupTruckMesh(0x3f78a8, 'Blue V8 Pickup'), lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, 0.22, -1, 16.0, -2.2, true);
spawnTrafficVehicle(buildPickupTruckMesh(0x4b8252, 'Ranger Pickup'), lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, 0.82, 1, 15.5, 2.2, true);
spawnTrafficVehicle(buildCargoTruckMesh(0x3a6ea5, 0xf2ece1, 'Blue Truck'), lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, 0.12, 1, 12.5, 2.2, true);
spawnTrafficVehicle(buildSnowplowMesh(), lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, 0.62, -1, 13.5, -2.2, true);
spawnTrafficVehicle(buildIceCreamTruckMesh(), lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, 0.38, 1, 12.0, 2.2, true);

spawnTrafficVehicle(buildYellowTaxiMesh(), valleyCurve, getValleyBaseElev, getValleyBridgeAtU, 0.28, 1, 16.5, 2.15, false);
spawnTrafficVehicle(buildPickupTruckMesh(0xc96b38, 'Canyon Pickup'), valleyCurve, getValleyBaseElev, getValleyBridgeAtU, 0.70, -1, 15.5, -2.15, false);
spawnTrafficVehicle(buildCargoTruckMesh(0xa8382b, 0xede6d6, 'Red Truck'), valleyCurve, getValleyBaseElev, getValleyBridgeAtU, 0.42, 1, 12.0, 2.15, false);

// Verkeer op de nieuwe kustweg rond het eiland
spawnTrafficVehicle(buildCargoTruckMesh(0x2f7d6d, 0xf2ece1, 'Coastal Truck'), ringCurve, getRingBaseElev, getRingBridgeAtU, 0.08, 1, 15.0, 2.2, true);
spawnTrafficVehicle(buildYellowTaxiMesh(), ringCurve, getRingBaseElev, getRingBridgeAtU, 0.33, -1, 20.0, -2.2, true);
spawnTrafficVehicle(buildPickupTruckMesh(0x8a5a3c, 'Coast Guard Pickup'), ringCurve, getRingBaseElev, getRingBridgeAtU, 0.52, 1, 18.5, 2.2, true);
spawnTrafficVehicle(buildSchoolBusMesh(), ringCurve, getRingBaseElev, getRingBridgeAtU, 0.71, -1, 14.0, -2.2, true);
spawnTrafficVehicle(buildPickupTruckMesh(0xd9b23a, 'Yellow Beach Pickup'), ringCurve, getRingBaseElev, getRingBridgeAtU, 0.90, 1, 17.0, 2.2, true);
// Meer gewoon verkeer: gewone auto's (sedan, hatchback, SUV, busje) en een stationwagen, geen raceauto's
{
  spawnTrafficVehicle(buildFamilyCarMesh('van', 0x7fb3d9, 'Minivan'), ringCurve, getRingBaseElev, getRingBridgeAtU, 0.18, -1, 16.0, -2.2, true);
  spawnTrafficVehicle(buildFamilyCarMesh('sedan', 0x2f4a6d, 'Sedan'), ringCurve, getRingBaseElev, getRingBridgeAtU, 0.43, 1, 19.0, 2.2, true);
  spawnTrafficVehicle(buildFamilyCarMesh('suv', 0x3f6b4a, 'SUV'), ringCurve, getRingBaseElev, getRingBridgeAtU, 0.62, 1, 16.5, 2.2, true);
  spawnTrafficVehicle(buildFamilyCarMesh('hatch', 0x6fb7a8, 'Hatchback', true), ringCurve, getRingBaseElev, getRingBridgeAtU, 0.81, -1, 18.0, -2.2, true);
  spawnTrafficVehicle(buildFamilyCarMesh('van', 0xf0e2c0, 'Minivan'), lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, 0.70, 1, 14.5, 2.2, true);
  spawnTrafficVehicle(buildFamilyCarMesh('sedan', 0x7a2f3a, 'Sedan', true), lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, 0.95, -1, 16.5, -2.2, true);
  spawnTrafficVehicle(buildFamilyCarMesh('hatch', 0xe0783a, 'Hatchback'), valleyCurve, getValleyBaseElev, getValleyBridgeAtU, 0.12, -1, 15.0, -2.15, false);
}

{
  const fox = connectorRoads.find((c) => c.id === 'fox_lake_road');
  if (fox) spawnTrafficVehicle(buildYellowTaxiMesh(), fox.curve, fox.elevFn, fox.bridgeFn, 0.5, 1, 14.0, 2.15, false);
}
branchRoads.forEach((road, i) => {
  spawnTrafficVehicle(
    i === 0 ? buildPickupTruckMesh(0x4a6a8a, 'River Pickup') : buildCargoTruckMesh(0xc9a227, 0xf2ece1, 'Prairie Truck'),
    road.curve, road.elevFn, road.bridgeFn, 0.4, 1, i === 0 ? 13.0 : 15.0, 2.15, false
  );
});
spawnTrafficVehicle(buildPickupTruckMesh(0x5b7a3a, 'Lumberjack Pickup'), timberTrail.curve, timberTrail.elevFn, timberTrail.bridgeFn, 0.3, 1, 13.0, 2.15, false);
// Verkeer in Downtown: twee auto's (elke auto kost ~45 tekenopdrachten; meer past niet binnen de grens van Downtown)
// (rijdt over de straten, wacht voor de verkeerslichten en kan afslaan naar de meerweg of
// valleiweg en weer terug)
{
  const flat = () => ({ archY: 0, onBridge: false });
  const town = (id) => townStreetDefs.find((d) => d.id === id);
  [['main_st', 'sedan', 0xb8483a, 0.3, 1], ['elm_st', 'suv', 0x6b6f4a, 0.6, 1]].forEach(([id, style, col, u, dir]) => {
    const d = town(id);
    if (d) spawnTrafficVehicle(buildFamilyCarMesh(style, col, 'Town Car'), d.curve, d.elevFn, flat, u, dir, 9.0, dir * 2.2, false);
  });
}

// Geparkeerde auto's bij de diner
const dinerLot = ruralLots.find((l) => l.type === 'diner');
if (dinerLot) {
  const c = Math.cos(dinerLot.yaw);
  const s = Math.sin(dinerLot.yaw);
  // Rij A: neus naar het restaurant; rij B: neus naar de weg
  [[-9.6, 2.3, buildYellowTaxiMesh(), Math.PI], [-15.3, 11.9, buildPickupTruckMesh(0xc94a38, 'Red Diner Pickup'), 0]].forEach(([lx, lz, veh, turn]) => {
    veh.root.position.set(dinerLot.x + lx * c + lz * s, dinerLot.roadY + 0.08, dinerLot.z - lx * s + lz * c);
    veh.root.rotation.y = dinerLot.yaw + turn;
    scene.add(veh.root);
    parkedCars.push(veh);
  });
  // bezorgscooter (bezorg-minigame, delivery.js) in een vak van rij A, met de neus naar het restaurant
  const scooter = buildDeliveryScooterMesh();
  const slx = -4.4;
  const slz = 2.3;
  scooter.root.position.set(dinerLot.x + slx * c + slz * s, dinerLot.roadY + 0.08, dinerLot.z - slx * s + slz * c);
  scooter.root.rotation.y = dinerLot.yaw + Math.PI;
  scene.add(scooter.root);
  parkedCars.push(scooter);
  addMinigameMarker(scooter, 3.4);
}

// Raceauto (Pinewood Loop, race.js) in een vak voor de kamers van het North Beach Motel; start en finish liggen
// op de kustweg bij het motel
{
  const motelLot = ruralLots.find((l) => l.type === 'motel');
  if (motelLot) {
    const c = Math.cos(motelLot.yaw);
    const s = Math.sin(motelLot.yaw);
    const racer = buildSportsCarMesh(0xd62839, 'Pine Racer GT', 7);
    const rlx = -0.8; // vak 3 van de zes (vakken lx -7,3 .. 8,3, midden lz -5,5; attractions.js MOTEL)
    const rlz = -5.5;
    racer.root.position.set(motelLot.x + rlx * c + rlz * s, motelLot.roadY + 0.07, motelLot.z - rlx * s + rlz * c);
    racer.root.rotation.y = motelLot.yaw + Math.PI; // neus naar de kamerdeur
    scene.add(racer.root);
    parkedCars.push(racer);
    addMinigameMarker(racer, 3.0);
  }
}

// Zwarte sportwagen voor de garage van de villa
{
  const villaLot = ruralLots.find((l) => l.type === 'villa');
  if (villaLot) {
    const car = buildLimousineMesh(); // statige limousine voor de deur
    const c = Math.cos(villaLot.yaw);
    const s = Math.sin(villaLot.yaw);
    // Voor de garage op de geplaveide oprit (villa staat 9,5 m achter het kavelmidden)
    const lx = -20.5;
    const lz = -9.5 + 7.2;
    car.root.position.set(villaLot.x + lx * c + lz * s, villaLot.y + 0.32, villaLot.z - lx * s + lz * c);
    car.root.rotation.y = villaLot.yaw;
    scene.add(car.root);
    parkedCars.push(car);
  }
}

// Tractor op het erf van Pinewood Farm (oogst-minigame)
{
  const farmLot = ruralLots.find((l) => l.type === 'farm' && l.name === 'PINEWOOD FARM');
  if (farmLot) {
    const tractor = buildTractorMesh();
    const c = Math.cos(farmLot.yaw);
    const s = Math.sin(farmLot.yaw);
    const [lx, lz, rot] = farmLot.farmSpots.tractor; // bij de loods (water-lots.js)
    const tx = farmLot.x + lx * c + lz * s;
    const tz = farmLot.z - lx * s + lz * c;
    tractor.root.position.set(tx, getTerrainHeight(tx, tz) + 0.08, tz);
    tractor.root.rotation.y = farmLot.yaw + rot; // met het maaibord naar de akker achter de loods
    tractor.harvestFarm = farmLot.name;
    scene.add(tractor.root);
    parkedCars.push(tractor);
    addMinigameMarker(tractor, 4.8);
  }
}

export const policePool = [];
for (let i = 0; i < 4; i++) {
  const copMesh = buildPoliceCruiserMesh();
  copMesh.root.visible = false;
  scene.add(copMesh.root);
  policePool.push({ veh: copMesh, active: false, vx: 0, vz: 0, angle: 0, skidTimer: 0 });
}

// Geparkeerde auto's: lichten uit
parkedCars.forEach((v) => setVehicleLights(v, false));
