// Spelen met het toetsenbord: rijden, toeteren, overstappen, politie en achtervolging, vliegtuig in en uit,
// dag/nacht, weer, winter, kaart. Doorloopt zo de code van besturing, verkeer, politie, sfeer en camera.
import { loadGame, step, mod, key, tap, check, done } from '../headless.mjs';

await loadGame();
step(10);
const S = await mod('state');
const V = await mod('vehicles');
const F = await mod('flight');
const W = await mod('wanted');
const { game, carState } = S;
let err = null;
const run = (label, fn) => { try { fn(); } catch (e) { err = e; console.log(e.stack); } check(!err, label + (err ? ': ' + err.message : '')); err = null; };

// rijden
const p0 = game.playerVeh.root.position.clone();
run('gas geven en sturen', () => { key('KeyW'); step(90); key('KeyA'); step(30); key('KeyA', false); key('Space'); step(20); key('Space', false); key('KeyW', false); step(20); });
check(game.playerVeh.root.position.distanceTo(p0) > 15, `de auto is gereden (${game.playerVeh.root.position.distanceTo(p0).toFixed(0)} m)`);
run('achteruit', () => { key('KeyS'); step(40); key('KeyS', false); step(10); });
run('toeteren', () => { tap('KeyH'); step(40); });
run('terug naar de weg en naar het dorp', () => { tap('KeyR'); step(5); tap('KeyT'); step(5); });

// politie aan, gezocht, achtervolging, sterren wissen
run('politie aan en gezocht worden', () => {
  if (!game.policeOn) tap('KeyP');
  W.addCrimeHeat(320, 'test');
  step(240);
});
check(game.wantedStars >= 3, `gezocht met ${game.wantedStars} sterren`);
check(V.policePool.some((u) => u.active), 'er rijden politieauto\'s achter de speler aan');
run('sterren wissen en politie uit', () => { tap('KeyO'); step(30); tap('KeyP'); step(10); });
check(game.wantedStars === 0, 'geen sterren meer');

// overstappen in een auto uit het verkeer
const tv = V.trafficVehicles[0];
run('overstappen in een auto uit het verkeer', () => {
  game.playerVeh.root.position.copy(tv.veh.root.position).add({ x: 3, y: 0, z: 0 });
  carState.vx = 0; carState.vz = 0;
  step(1);
  tap('KeyF');
  step(30);
});
check(game.playerVeh !== null && V.parkedCars.length > 0, `nu in de ${game.playerVeh.name}`);

// vliegtuig: instappen en weer uitstappen
run('instappen in het vliegtuig', () => {
  game.playerVeh.root.position.set(F.flight.x + 4, F.flight.y, F.flight.z);
  carState.vx = 0; carState.vz = 0;
  step(1);
  tap('KeyF');
  step(30);
});
check(F.flight.active, 'in het vliegtuig');
run('taxiën en uitstappen', () => { key('KeyW'); step(30); key('KeyW', false); key('Space'); step(120); key('Space', false); tap('KeyF'); step(20); });
check(!F.flight.active, 'weer in de auto');

// sfeer en kaart
run('nacht, weer, winter, kaart', () => {
  tap('KeyN'); step(20);
  tap('KeyC'); step(20); tap('KeyC'); step(20); tap('KeyC'); step(10);
  tap('KeyX'); step(30); tap('KeyX'); step(10);
  tap('KeyK'); step(5); tap('KeyL'); step(5); tap('Escape'); step(5);
  tap('KeyV'); tap('KeyM'); step(5);
});
done();
