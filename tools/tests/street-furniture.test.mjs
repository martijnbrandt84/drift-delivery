// Straatbeeld (world/street-furniture.js, ronde 7A keuze C): verkeerslichten op vier kruisingen in Downtown met een
// werkende cyclus waar het verkeer voor wacht, houten palen met draden langs de landwegen (niet in Downtown, niet op
// een weg, oprit of in het water, ~40 m uit elkaar), STOP/YIELD en SPEED LIMIT-borden, en twee reclameborden langs de
// kustweg. Borden en reclame rijd je omver, masten en palen zijn vast.
import { loadGame, mod, step, check, done } from '../headless.mjs';

await loadGame();
const F = await mod('street-furniture');
const R = await mod('roads');
const D = await mod('demolition');
const T = await mod('terrain');
const V = await mod('vehicles');

// --- verkeerslichten
check(F.SIGNAL_JUNCTIONS.length === 4, `verkeerslichten op ${F.SIGNAL_JUNCTIONS.length} kruisingen (4)`);
for (const j of F.SIGNAL_JUNCTIONS) {
  check(j.masts.length === 2 && j.heads === j.approaches.length, `${j.id}: ${j.masts.length} masten op schuin tegenover elkaar liggende hoeken, ${j.heads} lichten voor ${j.approaches.length} aanrijrichtingen`);
  for (const m of j.masts) {
    const rs = R.getClosestNetworkRoad(m.x, m.z);
    if (rs.marginDist < 0.5) check(false, `${j.id}: mast op (${m.x.toFixed(1)}, ${m.z.toFixed(1)}) staat op de rijbaan`);
    const loose = D.destructibles.filter((d) => d.kind !== 'tree' && d.kind !== 'shrub' && Math.hypot(d.x - m.x, d.z - m.z) < 0.9);
    if (loose.length) check(false, `${j.id}: mast in een ${loose[0].label || 'los voorwerp'}`);
  }
}
// cyclus: nooit tegelijk groen in beide richtingen, en elke richting krijgt groen
let clash = 0;
const seen = { x: false, z: false };
for (let t = 0; t < F.SIGNAL_CYCLE * 2; t += 0.25) {
  for (const j of F.SIGNAL_JUNCTIONS) {
    const a = F.signalState(j, 'x', t);
    const b = F.signalState(j, 'z', t);
    if (a !== 'red' && b !== 'red') clash++;
    if (a === 'green') seen.x = true;
    if (b === 'green') seen.z = true;
  }
}
check(clash === 0 && seen.x && seen.z, `cyclus: nooit twee richtingen tegelijk groen of oranje (${clash}), beide richtingen krijgen groen`);

// het verkeer wacht voor rood: geen voertuig rijdt het kruispunt op als zijn licht al 2 s rood is, en er stopt er wel een
const traffic = V.trafficVehicles;
check(traffic.length > 0, `${traffic.length} voertuigen in het verkeer`);
const redSince = new Map();
let runs = 0;
let stops = 0;
const stoppedAt = new Set();
for (let i = 0; i < 60 * 150; i++) {
  step(1);
  if (i % 3) continue;
  for (const j of F.SIGNAL_JUNCTIONS) {
    for (const ax of ['x', 'z']) {
      const k = `${j.id}${ax}`;
      if (F.signalState(j, ax) === 'red') { if (!redSince.has(k)) redSince.set(k, F.signalClock); } else redSince.delete(k);
    }
  }
  for (const tv of traffic) {
    const p = tv.veh.root.position;
    const fx = Math.sin(tv.veh.root.rotation.y);
    const fz = Math.cos(tv.veh.root.rotation.y);
    for (const j of F.SIGNAL_JUNCTIONS) {
      for (const a of j.approaches) {
        if (a.fx * fx + a.fz * fz < 0.9) continue;
        const along = (j.x - p.x) * a.fx + (j.z - p.z) * a.fz;
        const side = (j.x - p.x) * a.fz - (j.z - p.z) * a.fx;
        if (Math.abs(side) > a.hw) continue;
        const k = `${j.id}${a.axis}`;
        const red = redSince.has(k) ? F.signalClock - redSince.get(k) : 0;
        // net over de stopstreep het kruispunt op terwijl het al 2 s rood is (en niet al in een bocht)
        if (red > 2 && !tv.path && tv.currentSpeed > 1.5 && along < F.STOP_LINE_D + 2.4 && along > F.STOP_LINE_D + 1.0) runs++;
        if (red > 0 && tv.currentSpeed < 0.3 && along > F.STOP_LINE_D && along < F.STOP_LINE_D + 12) {
          const key = `${traffic.indexOf(tv)}${k}${Math.floor(redSince.get(k))}`;
          if (!stoppedAt.has(key)) { stoppedAt.add(key); stops++; }
        }
      }
    }
  }
}
check(runs === 0, `geen voertuig rijdt door rood (${runs} keer)`);
check(stops >= 3, `het verkeer wacht voor rood (${stops} keer gestopt in 150 s)`);

// --- palen en draden
const P = F.powerPoles;
check(P.length > 60, `${P.length} elektriciteitspalen langs de landwegen`);
const inTown = P.filter((p) => F.inTownZone(p.x, p.z));
check(inTown.length === 0, `geen palen in Downtown of Lake Park (${inTown.length})`);
const onRoad = P.filter((p) => R.getClosestNetworkRoad(p.x, p.z).marginDist < 2);
check(onRoad.length === 0, `geen paal op of vlak naast het asfalt (${onRoad.length})`);
const wet = P.filter((p) => T.getTerrainHeight(p.x, p.z) < R.WATER_LEVEL + 0.4 || R.getDistToRivers(p.x, p.z) < 7);
check(wet.length === 0, `geen paal in het water of de rivier (${wet.length})`);
const spans = F.powerSpans.map(([a, b]) => Math.hypot(P[a].x - P[b].x, P[a].z - P[b].z));
const long = spans.filter((s) => s > F.POLE.maxSpan + 0.1);
const short = spans.filter((s) => s < 12);
check(spans.length > P.length * 0.6 && !long.length && !short.length,
  `draden tussen ${spans.length} paren palen, ${Math.min(...spans).toFixed(0)}-${Math.max(...spans).toFixed(0)} m (gemiddeld ${(spans.reduce((a, b) => a + b, 0) / spans.length).toFixed(0)} m)`);
const poleCols = P.filter((p) => D.hardColliders.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 0.05 && c.r <= 0.35));
check(poleCols.length === P.length, `elke paal is vast (botsrand): ${poleCols.length}/${P.length}`);

// --- verkeersborden
const signs = F.trafficSigns;
const nStop = signs.filter((s) => s.type === 'stop').length;
const nYield = signs.filter((s) => s.type === 'yield').length;
const n25 = signs.filter((s) => s.type === 'speed' && s.value === 25).length;
const n45 = signs.filter((s) => s.type === 'speed' && s.value === 45).length;
check(nStop + nYield >= 10, `${nStop} STOP- en ${nYield} YIELD-borden bij aansluitingen buiten het dorp`);
check(n25 === 4, `SPEED LIMIT 25 bij de vier ingangen van Downtown (${n25})`);
check(n45 >= 8, `SPEED LIMIT 45 op de landwegen (${n45})`);
const badSign = signs.filter((s) => { const m = R.getClosestNetworkRoad(s.x, s.z).marginDist; return m < 1.2 || m > 3.5; });
check(badSign.length === 0, `borden op vaste afstand van het asfalt (${badSign.length} niet)`);
const knock = signs.filter((s) => D.destructibles.some((d) => Math.hypot(d.x - s.x, d.z - s.z) < 0.05));
check(knock.length === signs.length, `borden zijn omver te rijden (${knock.length}/${signs.length})`);

// --- reclame
check(F.billboards.length === 2 && F.billboards.some((b) => b.brand === 'burger') && F.billboards.some((b) => b.brand === 'lodge'), `twee reclameborden langs de kustweg (${F.billboards.map((b) => b.brand).join(', ')})`);
for (const b of F.billboards) {
  const rs = R.getClosestNetworkRoad(b.x, b.z);
  check(rs.sample && rs.sample.roadId === 'coast_hwy' && rs.marginDist > 5 && rs.marginDist < 10, `reclame ${b.brand}: ${rs.marginDist.toFixed(1)} m van de kustweg`);
}
done();
