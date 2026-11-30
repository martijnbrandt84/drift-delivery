// Geparkeerde auto's in de parkeervakken: ongeveer de helft van de vakken bezet (niet waar al iets staat).
import * as THREE from 'three';
import { scene } from '../core/scene-setup.js';
import { bayMarkers } from '../places/town.js';
import { buildPickupTruckMesh, buildRandomFamilyCar, buildYellowTaxiMesh, parkedCars, setVehicleLights } from './vehicles.js';

export function fillParkingBays() {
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

// Alle geparkeerde auto's (ook die later door andere modules zijn neergezet): lichten uit
export function parkedLightsOff() {
  parkedCars.forEach((v) => setVehicleLights(v, false));
}
