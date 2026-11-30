// Aanrijden: je rijdt niet door zware dieren heen, dieren en auto's vliegen niet door gebouwen,
// stammenstapels storten in met vaart en zijn langzaam massief.
import { loadGame, mod, check, done } from '../headless.mjs';
const THREE = await import('three');

await loadGame();
const WA = await mod('wildlife-ai');
const WL = await mod('wildlife');
const F = await mod('farm');
const K = await mod('animal-knock');
const D = await mod('demolition');
const V = await mod('vehicles');
const T = await mod('terrain');
const L = await mod('log-piles');

// een auto van 1300 kg rijdt met snelheid v recht op het dier af; "erdoor" = de auto komt voorbij het dier
// terwijl het nog op de grond binnen 1 m van de auto ligt
function drive(getPos, hitFn, upd, v) {
  const p = getPos();
  const sx = p.x, sz = p.z, sy = p.y;
  let carX = p.x - 6, vx = v, through = false;
  const carZ = p.z;
  for (let t = 0; t < 4; t += 1 / 60) {
    carX += vx / 60;
    const h = hitFn(carX, carZ, 1.3, vx, 0, 1300);
    if (h.brake < 1) vx *= h.brake;
    carX += h.pushX;
    if (h.pushX < 0 && vx > 0) vx = Math.min(vx, Math.max(0, vx + h.pushX * 60));
    upd(1 / 60, t, carX, carZ);
    const q = getPos();
    if (carX > q.x + 0.2 && q.y - sy < 0.6 && Math.hypot(carX - q.x, carZ - q.z) < 1.0) through = true;
  }
  getPos().set(sx, sy, sz);
  return through;
}
const all = [...WL.deerList, ...WL.foxes, ...WA.wildlifeDebug.moose];
for (const sp of ['bear', 'moose']) {
  const a = all.find((x) => x.species === sp);
  if (!check(!!a, `${sp} gevonden`)) continue;
  for (const v of [12, 25]) {
    a.knock = null; a.rage = 0; a.charging = false; a.angry = 0;
    check(!drive(() => a.root.position, WA.hitAnimals, (dt, t, x, z) => WA.updateWildlife(dt, t, x, z, 0), v), `${sp}: met ${v} m/s niet erdoorheen`);
  }
}
if (F.cows && F.cows[0]) {
  const c = F.cows[0];
  for (const v of [12, 25]) { c.knock = null; check(!drive(() => c.mesh.position, F.hitCows, (dt, t, x, z) => F.updateCows(x, z, dt, t), v), `koe: met ${v} m/s niet erdoorheen`); }
}

// niet door gebouwen: hert en geparkeerde auto met een harde klap richting vijf gebouwen
const cols = D.hardColliders.filter((c) => c.r >= 3 && c.yMin === undefined && T.getTerrainHeight(c.x, c.z) > 0).slice(0, 5);
let deepDeer = 0, deepCar = 0;
for (const c of cols) {
  const ang = 1.1;
  const a = { root: new THREE.Group() };
  a.root.position.set(c.x + Math.cos(ang) * (c.r + 2), T.getTerrainHeight(c.x, c.z), c.z + Math.sin(ang) * (c.r + 2));
  K.startKnock(a, 90, -Math.cos(ang) * 25, -Math.sin(ang) * 25, 1300, 'fall');
  for (let i = 0; i < 300 && a.knock; i++) {
    if (!K.updateKnock(a, a.root, 1 / 60)) a.knock = null;
    deepDeer = Math.max(deepDeer, c.r - Math.hypot(a.root.position.x - c.x, a.root.position.z - c.z));
  }
  const car = V.buildRandomFamilyCar();
  car.root.position.set(c.x + Math.cos(ang) * (c.r + car.radius + 1), 0, c.z + Math.sin(ang) * (c.r + car.radius + 1));
  car.parked = true;
  V.bumpVehicle(car, -Math.cos(ang), -Math.sin(ang), 25, 2500);
  for (let i = 0; i < 300; i++) {
    V.updateVehicleBump(car, 1 / 60, (x, z) => T.getTerrainHeight(x, z));
    deepCar = Math.max(deepCar, c.r - Math.hypot(car.root.position.x - c.x, car.root.position.z - c.z));
  }
}
check(deepDeer < 0.2, `weggeslingerd hert niet in een gebouw (diepste ${deepDeer.toFixed(2)} m)`);
check(deepCar < 0.05, `weggeschoven auto niet in een gebouw (diepste ${deepCar.toFixed(2)} m)`);

// stammenstapels
check(L.logPiles.length >= 3, `stammenstapels aanwezig (${L.logPiles.length})`);
for (const pile of L.logPiles) {
  for (const v of [2, 15]) {
    pile.logs.forEach((l) => Object.assign(l, { x: l.home.x, y: l.home.y, z: l.home.z, vx: 0, vy: 0, vz: 0, resting: true }));
    pile.intact = true;
    const m = { x: pile.x - pile.perp.x * 8, z: pile.z - pile.perp.z * 8, y: pile.y, r: 1.5, vx: pile.perp.x * v, vz: pile.perp.z * v, kg: 1300 };
    for (let i = 0; i < 300; i++) {
      m.x += m.vx / 60; m.z += m.vz / 60;
      const o = L.updateLogPiles(1 / 60, m);
      m.vx *= o.brake; m.vz *= o.brake;
      if (o.pushX || o.pushZ) {
        m.x += o.pushX; m.z += o.pushZ;
        const len = Math.hypot(o.pushX, o.pushZ);
        const into = (m.vx * o.pushX + m.vz * o.pushZ) / len;
        if (into < 0) { m.vx -= (into * o.pushX) / len; m.vz -= (into * o.pushZ) / len; }
      }
    }
    const spread = Math.max(...pile.logs.map((l) => Math.hypot(l.x - l.home.x, l.z - l.home.z)));
    if (v === 2) check(pile.intact, `stapel ${pile.length} m: langzaam ertegenaan blijft hij staan`);
    else check(!pile.intact && spread < (pile.length > 2 ? 15 : 30), `stapel ${pile.length} m: met vaart stort hij in (verste stam ${spread.toFixed(1)} m)`);
  }
}
done();
