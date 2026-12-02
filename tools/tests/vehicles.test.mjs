// Voertuigen: ruitenwissers, landen met het vliegtuig, vliegtuig en auto's niet door elkaar.
import { loadGame, step, mod, check, done } from '../headless.mjs';

await loadGame();
step(5);
const V = await mod('vehicles');
const F = await mod('flight');
const T = await mod('terrain');
const R = await mod('roads');

// elke voertuigsoort heeft twee ruitenwissers
const builders = { Woody: V.buildWoodyWagonMesh, Gezinsauto: V.buildRandomFamilyCar, Taxi: V.buildYellowTaxiMesh, Politie: V.buildPoliceCruiserMesh, Pickup: V.buildPickupTruckMesh, Schoolbus: V.buildSchoolBusMesh, Vrachtwagen: V.buildCargoTruckMesh, Sneeuwschuiver: V.buildSnowplowMesh, IJscowagen: V.buildIceCreamTruckMesh, Limousine: V.buildLimousineMesh, Sportwagen: V.buildSportsCarMesh, Tractor: V.buildTractorMesh };
const noWipers = Object.entries(builders).filter(([, b]) => ((b().body.userData.wipers) || []).length !== 2).map(([n]) => n);
check(noWipers.length === 0, `alle ${Object.keys(builders).length} voertuigsoorten hebben twee ruitenwissers${noWipers.length ? ' (niet: ' + noWipers.join(', ') + ')' : ''}`);

// landen: opstijgen, in een bocht boven het eiland blijven en het gas terugnemen
const f = F.flight;
const key = (c, d) => F.setFlightKey(c, d);
function fly(plan) {
  f.crashTimer = 0.0001; F.updateFlight(0.01, 0);
  F.enterPlane();
  ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'Space'].forEach((c) => key(c, false));
  let wasAir = false;
  for (let t = 0; t < 120; t += 1 / 60) {
    plan(t);
    const before = f.crashTimer;
    F.updateFlight(1 / 60, t);
    if (f.airborne) wasAir = true;
    if (f.crashTimer > 0 && before <= 0) { f.active = false; return 'crash'; }
    if (wasAir && !f.airborne) { f.active = false; return 'geland'; }
  }
  f.active = false;
  return 'in de lucht';
}
const base = (t) => { key('KeyW', t < 6); key('ArrowUp', t > 2 && t < 9); };
check(fly((t) => { base(t); key('KeyS', t > 9 && t < 9.7); key('KeyA', t > 9); }) === 'geland', 'half gas en rustig dalen: geland');
check(fly((t) => { base(t); key('KeyS', t > 9 && t < 12); key('KeyA', t > 9); }) === 'geland', 'gas helemaal dicht: geland');
check(fly((t) => { key('KeyW', true); key('ArrowUp', t > 2 && t < 9); key('ArrowDown', t > 11); key('KeyA', t > 9); }) === 'crash', 'met vol gas omlaag duiken: crash');

// vliegtuig en voertuigen
const groundAt = (x, z) => Math.max(T.getTerrainHeight(x, z), R.WATER_LEVEL);
function placePlane(x, z, heading) {
  Object.assign(f, { x, z, heading, y: groundAt(x, z) + 1.13, speed: 0, airborne: false, crashTimer: 0 });
  F.planeObject.position.set(f.x, f.y, f.z);
}
const tv = V.trafficVehicles.find((t) => t.currentSpeed > 5) || V.trafficVehicles[0];
const p0 = tv.veh.root.position.clone();
const hd = tv.veh.root.rotation.y;
placePlane(p0.x + Math.sin(hd) * 30, p0.z + Math.cos(hd) * 30, hd + Math.PI / 2);
let minD = 99;
for (let i = 0; i < 600; i++) { step(1); minD = Math.min(minD, Math.hypot(tv.veh.root.position.x - f.x, tv.veh.root.position.z - f.z)); }
check(minD > F.PLANE_BODY_R + tv.veh.radius - 0.3, `verkeer stopt voor een vliegtuig op de weg (kleinste afstand ${minD.toFixed(1)} m)`);
// een geparkeerde auto met een vrije aanloop van 25 m (geen gebouw, paal of pergola tussen vliegtuig en auto)
const D = await mod('demolition');
const clearApproach = (p) => {
  const q = p.root.position;
  for (let d = 2; d <= 26; d += 1) {
    const x = q.x - d, z = q.z;
    if (D.hardColliders.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + F.PLANE_BODY_R + 1)) return false;
  }
  return true;
};
for (const [label, thr, expectCrash] of [['langzaam', 0.12, false], ['snel', 0.6, true]]) {
  const pc = V.parkedCars.find((p) => groundAt(p.root.position.x, p.root.position.z) > R.WATER_LEVEL && clearApproach(p));
  const c0 = pc.root.position.clone();
  F.enterPlane();
  placePlane(c0.x - 25, c0.z, Math.PI / 2);
  f.throttle = thr; f.speed = thr * 58;
  let crashed = false, minDp = 99;
  for (let i = 0; i < 240 && !crashed; i++) { step(1); if (f.crashTimer > 0) crashed = true; minDp = Math.min(minDp, Math.hypot(pc.root.position.x - f.x, pc.root.position.z - f.z)); }
  check(crashed === expectCrash && minDp > F.PLANE_BODY_R + pc.radius - 0.4, `${label} taxiën tegen een auto: ${crashed ? 'crash' : 'stopt'} (kleinste afstand ${minDp.toFixed(1)} m)`);
  f.active = false;
}
done();
