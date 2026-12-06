// Doorduwen (cascade): wat geduwd wordt, duwt op zijn beurt wat het raakt.
//  1. Een hard weggeschoten geparkeerde auto raakt een rij auto's: de klap gaat door tot de laatste, en geen auto
//     eindigt in een andere.
//  2. Langzaam duwen (een auto een stukje tegen de volgende aan schuiven): de volgende schuift mee.
//  3. Een wegvliegend los object raakt een ander los object: dat gaat ook om.
//  4. Auto's in naast elkaar gelegen parkeervakken raken elkaar niet (de echte, langwerpige vorm telt).
import { loadGame, mod, check, done } from '../headless.mjs';

await loadGame();
const V = await mod('vehicles');
const TR = await mod('traffic');
const IM = await mod('impacts');
const D = await mod('demolition');
const W = await mod('water-lots');
const DS = await mod('drive-surface');
const dt = 1 / 60;

// een vlakke plek zonder gebouwen: de rijstrook van het voorplein van Moose Lake Lodge
const lot = W.ruralLots.find((l) => l.tag === 'moose_lodge');
const c = Math.cos(lot.yaw);
const s = Math.sin(lot.yaw);
const at = (lx, lz) => ({ x: lot.x + lx * c + lz * s, z: lot.z - lx * s + lz * c });
// vier eigen, gelijke personenauto's (taxi's): de geparkeerde auto's zijn willekeurig gekozen soorten, en met een
// andere soort vooraan gaf de test niet elke run hetzelfde (zie CLAUDE.md: een test zegt elke run hetzelfde)
const SC = await mod('scene-setup');
const cars = [0, 1, 2, 3].map(() => {
  const car = V.buildYellowTaxiMesh();
  SC.scene.add(car.root);
  V.parkedCars.push(car);
  return car;
});
const place = (car, lx, lz, yaw) => {
  const p = at(lx, lz);
  car.root.position.set(p.x, DS.getDriveHeightAndWaterState(p.x, p.z).height, p.z);
  car.root.rotation.set(0, yaw, 0);
  car.body.userData.bump = null;
  car.lastX = car.root.position.x;
  car.lastZ = car.root.position.z;
};
const alongYaw = lot.yaw + Math.PI / 2; // rijrichting langs +lx
const gap = (a, b) => Math.hypot(a.root.position.x - b.root.position.x, a.root.position.z - b.root.position.z);
const run = (sec) => { for (let i = 0; i < sec / dt; i++) TR.updateVehicleBumps(dt); };

// 1. harde klap op de eerste van een rij van vier (neus aan staart, 5 m uit elkaar)
cars.forEach((car, i) => place(car, -12 + i * 5, 3, alongYaw));
const start = cars.map((car) => ({ x: car.root.position.x, z: car.root.position.z }));
const dir = at(1, 3);
const o = at(0, 3);
cars[0].parked = true;
V.bumpVehicle(cars[0], dir.x - o.x, dir.z - o.z, 16, 1300 * 1.4);
run(4);
const moved = cars.map((car, i) => Math.hypot(car.root.position.x - start[i].x, car.root.position.z - start[i].z));
console.log(`  verschoven: ${moved.map((m) => m.toFixed(2)).join(', ')} m`);
check(moved[1] > 0.5 && moved[2] > 0.3, `de klap gaat door de rij (2e ${moved[1].toFixed(2)} m, 3e ${moved[2].toFixed(2)} m)`);
let minGap = Infinity;
for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) minGap = Math.min(minGap, gap(cars[i], cars[j]));
check(minGap > 4.0, `geen auto in een andere (kleinste afstand tussen middens ${minGap.toFixed(2)} m, auto's zijn ~4,4 m lang)`);

// 2. langzaam duwen: de eerste 1,2 m tegen de tweede aan schuiven
place(cars[0], 0, 3, alongYaw);
place(cars[1], 4.6, 3, alongYaw);
const b0 = { x: cars[1].root.position.x, z: cars[1].root.position.z };
for (let k = 0; k < 12; k++) {
  const p = at(0.1 * (k + 1), 3);
  cars[0].root.position.x = p.x;
  cars[0].root.position.z = p.z;
  TR.updateVehicleBumps(dt);
}
const pushed = Math.hypot(cars[1].root.position.x - b0.x, cars[1].root.position.z - b0.z);
check(pushed > 0.6, `langzaam duwen schuift de volgende auto mee (${pushed.toFixed(2)} m)`);
check(gap(cars[0], cars[1]) > 4.0, `en ze staan niet in elkaar (${gap(cars[0], cars[1]).toFixed(2)} m)`);

// 4. naast elkaar in parkeervakken (2,6 m uit elkaar, zijkant tegen zijkant): niemand wordt weggeduwd
place(cars[0], 0, 3, lot.yaw);
place(cars[1], 2.6, 3, lot.yaw);
place(cars[2], 5.2, 3, lot.yaw);
const side0 = { x: cars[2].root.position.x, z: cars[2].root.position.z };
const p1 = at(0.15, 3); // de eerste een klein stukje opzij (een duwtje van de speler)
cars[0].root.position.x = p1.x;
cars[0].root.position.z = p1.z;
TR.updateVehicleBumps(dt);
const sideMoved = Math.hypot(cars[2].root.position.x - side0.x, cars[2].root.position.z - side0.z);
check(sideMoved < 0.01, `auto's in de vakken ernaast blijven staan (${sideMoved.toFixed(3)} m)`);

// 3. een wegvliegend object raakt een ander: zoek twee losse objecten die dicht bij elkaar staan
let pair = null;
for (const a of D.destructibles) {
  if (a.kind !== 'small' || !a.intact || a.instRefs || a.season) continue;
  const near = D.destructiblesNear(a.x, a.z, 3).filter((b) => b !== a && b.kind === 'small' && b.intact && !b.instRefs && !b.season && (b.mass ?? 40) < 80);
  const b = near.find((n) => { const d = Math.hypot(n.x - a.x, n.z - a.z); return d > 1.0 && d < 2.4; });
  if (b) { pair = [a, b]; break; }
}
check(!!pair, 'twee losse objecten dicht bij elkaar gevonden');
if (pair) {
  const [a, b] = pair;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const l = Math.hypot(dx, dz);
  a.intact = false;
  a.activeAnim = true;
  a.sliding = false;
  a.vx = (dx / l) * 9;
  a.vz = (dz / l) * 9;
  a.vy = 1.5;
  a.spinX = 0;
  a.spinZ = 0;
  a.respawnTimer = 25;
  for (let i = 0; i < 60; i++) IM.updateKnockedObjects(dt, 99999, 99999);
  check(!b.intact, `${a.label} vliegt tegen ${b.label} aan: die gaat ook om`);
}
done();
