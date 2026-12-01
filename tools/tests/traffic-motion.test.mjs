// Verkeer rijdt soepel en volgens de regels: afslaan en keren gaan via een vloeiende bocht (geen sprong of
// draai in één beeld), en een auto rijdt altijd rechts van de weg die hij volgt.
// Gemeten over anderhalve minuut verkeer: grootste draai per beeld, sprongen in positie, en tijd op de verkeerde helft.
import { loadGame, mod, check, done } from '../headless.mjs';

await loadGame();
const TR = await mod('traffic');
const V = await mod('vehicles');
const wrap = (d) => { while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const dt = 1 / 30;
const SECONDS = Number(process.env.TRAFFIC_SECONDS || 90);
const stats = V.trafficVehicles.map(() => ({ maxYawDeg: 0, fastTurns: 0, jumps: 0, wrongSide: 0, frames: 0 }));
const prev = V.trafficVehicles.map((tv) => ({ x: tv.veh.root.position.x, z: tv.veh.root.position.z, yaw: tv.veh.root.rotation.y }));
for (let f = 0; f < SECONDS / dt; f++) {
  TR.updateTraffic(dt, 99999, 99999, 0);
  V.trafficVehicles.forEach((tv, i) => {
    const r = tv.veh.root;
    const s = stats[i];
    const p = prev[i];
    const dyaw = Math.abs(wrap(r.rotation.y - p.yaw)) * 180 / Math.PI;
    s.maxYawDeg = Math.max(s.maxYawDeg, dyaw);
    if (dyaw / dt > 150) s.fastTurns++;
    const moved = Math.hypot(r.position.x - p.x, r.position.z - p.z);
    if (moved > tv.cruiseSpeed * dt * 1.6 + 0.25) s.jumps++;
    // rechts rijden: zijdelingse afstand tot de weg op de plek waar de auto volgens zijn route is
    if (!tv.path) {
      const pt = tv.curve.getPointAt(tv.u);
      const tan = tv.curve.getTangentAt(tv.u);
      const l = Math.hypot(tan.x, tan.z) || 1;
      const tx = (tan.x / l) * tv.dir;
      const tz = (tan.z / l) * tv.dir;
      const side = (r.position.x - pt.x) * -tz + (r.position.z - pt.z) * tx;
      if (side < 0.3) s.wrongSide++;
    }
    s.frames++;
    p.x = r.position.x; p.z = r.position.z; p.yaw = r.rotation.y;
  });
}
const worst = stats.reduce((m, s) => Math.max(m, s.maxYawDeg), 0);
const jumps = stats.reduce((m, s) => m + s.jumps, 0);
const fast = stats.reduce((m, s) => m + s.fastTurns, 0);
const wrong = stats.reduce((m, s) => m + s.wrongSide, 0);
console.log(`  ${V.trafficVehicles.length} voertuigen, ${SECONDS} s: grootste draai per beeld ${worst.toFixed(1)}°, snelle draaiframes ${fast}, sprongen ${jumps}, frames verkeerde helft ${wrong}`);
check(worst < 7, `geen draai in één beeld (grootste ${worst.toFixed(1)}° per beeld, grens 7°)`);
check(jumps === 0, `geen sprongen in positie (${jumps})`);
check(fast <= V.trafficVehicles.length, `draaien gaat rustig (${fast} beelden sneller dan 150°/s)`);
check(wrong === 0, `altijd rechts van de weg (${wrong} beelden op de verkeerde helft)`);
done();
