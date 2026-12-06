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
done();
