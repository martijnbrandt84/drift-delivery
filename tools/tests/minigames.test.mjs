// Minigames: bezorgen met de scooter (route, adressen, tijd), race bij het motel, pijlen boven de voertuigen.
import { loadGame, step, mod, check, done } from '../headless.mjs';

await loadGame();
step(5);
const D = await mod('delivery');
const V = await mod('vehicles');
const R = await mod('race');
const W = await mod('water-lots');
const { nodes, addressPool, shortestFrom, nearestNode, startPt } = D.deliveryDebug;

// het wegennet is één geheel: vanaf Pine Burger is elk bezorgadres over de weg te bereiken
const tree = shortestFrom(nearestNode(startPt.x, startPt.z));
const unreachable = addressPool.filter((a) => !Number.isFinite(tree.dist[nearestNode(a.x, a.z)]));
check(addressPool.length > 40 && unreachable.length === 0, `${addressPool.length} bezorgadressen in Downtown, allemaal bereikbaar over de weg (${nodes.length} knopen)`);

// een ronde: drie adressen ver uit elkaar, tijd = kortste route op normaal tempo + 10%
const scooter = V.parkedCars.find((v) => v.isDeliveryScooter);
check(!!scooter && (scooter.body.userData.wipers || []).length === 2, 'bezorgscooter staat bij Pine Burger, met twee ruitenwissers');
check(Math.hypot(scooter.root.position.x - startPt.x, scooter.root.position.z - startPt.z) < 1, 'scooter staat op de bezorgplek');
for (let k = 0; k < 5; k++) {
  D.startDelivery(scooter);
  const st = D.delivery.stops;
  const spread = Math.min(...st.map((a, i) => Math.min(...st.filter((b, j) => j !== i).map((b) => Math.hypot(a.x - b.x, a.z - b.z)))));
  const avg = D.delivery.optimal / D.delivery.limit;
  check(st.length === 3 && spread > 55 && D.delivery.limit > 30 && avg > 8 && avg < 24,
    `ronde ${k + 1}: route ${Math.round(D.delivery.optimal)} m, tijd ${D.delivery.limit} s (gemiddeld ${avg.toFixed(1)} m/s), adressen minstens ${Math.round(spread)} m uit elkaar`);
  D.cancelDelivery(null);
}

// race: start en finish op de kustweg bij het motel, de raceauto staat op het motelterrein
const motel = W.ruralLots.find((l) => l.type === 'motel');
const start = R.getRaceStartInfo();
const racer = V.parkedCars.find((v) => v.isRaceCar);
check(Math.hypot(start.x - motel.x, start.z - motel.z) < 90, `start/finish bij het motel (${Math.round(Math.hypot(start.x - motel.x, start.z - motel.z))} m van het terrein)`);
check(!!racer && Math.hypot(racer.root.position.x - motel.x, racer.root.position.z - motel.z) < 20, 'raceauto staat bij het motel');
// sproeien met het spuitvliegtuig: akkers met een gele rand, bijvullen bij AG AIR, een akker wordt klaar door erover te sproeien
const CD = await mod('crop-dusting');
const F = await mod('flight');
const dfields = CD.dustingDebug.fields();
const ref = F.agRefillSpot();
const ag = F.planeObjects[1].position;
check(dfields.length >= 3 && Math.hypot(ag.x - ref.x, ag.z - ref.z) < ref.r, `${dfields.length} akkers om te sproeien, spuitvliegtuig staat bij de bijvulplek`);
{
  const f = dfields[0];
  for (let x = f.minX; x <= f.maxX; x += 8) for (let z = f.minZ; z <= f.maxZ; z += 8) CD.sprayAround(x, z, CD.dustingDebug.SPRAY_R);
  check(f.spray.done && CD.dusting.fieldsDone === 1, 'een akker is klaar na er strook voor strook over te sproeien');
  CD.dustingDebug.resetDusting();
}
// politieachtervolging: dienstwagen bij het bureau; de vluchtauto blijft op de weg, en vier flinke klappen pakken hem
{
  const P = await mod('pursuit');
  const PO = await mod('police');
  const G = await mod('road-graph');
  const DS = await mod('drive-surface');
  const pv = PO.dutyCruiser;
  check(V.parkedCars.includes(pv) && Math.hypot(pv.root.position.x - PO.dutySpot.x, pv.root.position.z - PO.dutySpot.z) < 0.5, 'dienstwagen staat in het bezoekersvak van het bureau');
  const cs = { vx: 0, vz: 0 };
  P.startPursuit(pv, PO.dutySpot.x, PO.dutySpot.z);
  check(P.pursuit.state === 'approach', 'achtervolging begint met de rit naar de bank');
  const c = P.pursuit.car.veh.root.position;
  check(Math.hypot(c.x - P.pursuitDebug.BANK.x, c.z - P.pursuitDebug.BANK.z) < 25, 'vluchtauto staat bij Lakeside Bank');
  const dt = 1 / 30;
  let travelled = 0, maxOff = 0, deep = 0, prev = { x: c.x, z: c.z };
  for (let f = 0; f < 30 * 60; f++) {
    const a = P.pursuit.car.angle;
    pv.root.position.set(c.x - Math.sin(a) * 40, c.y, c.z - Math.cos(a) * 40);
    P.updatePursuit(dt, f * dt, pv, cs);
    if (P.pursuit.state !== 'flee') break;
    travelled += Math.hypot(c.x - prev.x, c.z - prev.z);
    prev = { x: c.x, z: c.z };
    const n = G.nodes[G.nearestNode(c.x, c.z)];
    maxOff = Math.max(maxOff, Math.hypot(n.x - c.x, n.z - c.z));
    if (DS.getDriveHeightAndWaterState(c.x, c.z, c.y).inDeepWater) deep++;
  }
  check(P.pursuit.state === 'flee' && travelled > 600 && maxOff < 5 && deep === 0,
    `vluchtauto rijdt ${Math.round(travelled)} m in 60 s over de weg (hooguit ${maxOff.toFixed(1)} m van het midden, nooit in diep water)`);
  let hits = 0;
  for (let f = 0; f < 30 * 30 && P.pursuit.state === 'flee'; f++) {
    const a = P.pursuit.car.angle;
    pv.root.position.set(c.x - Math.sin(a) * 3, c.y, c.z - Math.cos(a) * 3);
    cs.vx = Math.sin(a) * (P.pursuit.car.v + 12);
    cs.vz = Math.cos(a) * (P.pursuit.car.v + 12);
    const d0 = P.pursuit.damage;
    P.updatePursuit(dt, 100 + f * dt, pv, cs);
    if (P.pursuit.damage > d0) hits++;
  }
  check(P.pursuit.state === 'caught' && hits >= 3 && hits <= 6, `vluchtauto gepakt na ${hits} klappen`);
  P.cancelPursuit(null);
}
done();
