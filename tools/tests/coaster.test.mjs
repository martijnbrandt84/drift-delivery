// Achtbaan (Timberline op de Pinewood Fair): de trein rijdt rond, staat even stil in het station, gaat rustig de
// optakeling op, rijdt niet harder dan een echte houten achtbaan en remt af voor het station.
import { loadGame, check, done, mod } from '../headless.mjs';

await loadGame();
const C = await mod('coaster');
check(C.coasterTrains.length >= 1, `achtbanen: ${C.coasterTrains.length}`);
const tr = C.coasterTrains[0];
const dt = 1 / 60;
let laps = 0, prev = tr.s, maxV = 0, stopped = 0, liftMax = 0, arriveMax = 0;
for (let i = 0; i < 60 * 120; i++) {
  C.updateCoasters(dt);
  const frac = tr.s / tr.L;
  if (tr.s < prev - tr.L / 2) laps++;
  prev = tr.s;
  maxV = Math.max(maxV, tr.v);
  if (tr.v < 0.05) stopped++;
  if (frac > tr.lift[0] && frac < tr.lift[1]) liftMax = Math.max(liftMax, tr.v);
  if (frac > 1 - 3 / tr.L) arriveMax = Math.max(arriveMax, tr.v);
}
check(laps >= 2, `rondes in 2 minuten: ${laps}`);
check(maxV > 10 && maxV < 20, `topsnelheid ${maxV.toFixed(1)} m/s (${(maxV * 3.6).toFixed(0)} km/h)`);
check(stopped * dt > 3, `stilstand in het station: ${(stopped * dt).toFixed(1)} s`);
check(liftMax < 4, `optakeling rustig: ${liftMax.toFixed(1)} m/s`);
check(arriveMax < 4, `afgeremd bij het station: ${arriveMax.toFixed(1)} m/s`);
done();
