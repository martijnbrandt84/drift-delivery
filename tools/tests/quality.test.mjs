// Automatisch lichter beeld (core/quality.js): bij snel beeld, stilstand of uitschieters blijft alles zoals het is;
// bij aanhoudend traag beeld tijdens het rijden gaat het stap voor stap omlaag (pixelverhouding, kijkafstand, pas
// in de laatste stap de schaduw), nooit terug omhoog; de mist loopt mee zodat de rand van het beeld in de mist valt
// en de zon binnen de kijkafstand blijft.
import { loadGame, mod, check, done } from '../headless.mjs';

await loadGame();
const Q = await mod('quality');
const S = await mod('scene-setup');
const U = await mod('ui-controls');
const run = (sec, dt, moving) => { for (let t = 0; t < sec; t += dt) Q.updateQuality(dt, moving, true); };

run(12, 1 / 60, true);
check(Q.quality.level === 0, `snel beeld (60 per seconde): blijft op stap 0 (${Q.quality.level})`);
run(12, 0.05, false);
check(Q.quality.level === 0, 'traag beeld bij stilstand telt niet');
run(12, 0.5, true);
check(Q.quality.level === 0, 'uitschieters (laden, haperen) tellen niet');
run(2, 0.05, true);
check(Q.quality.level === 0, 'twee seconden traag: nog geen stap (pas na drie)');
run(2.5, 0.05, true);
check(Q.quality.level === 1, `drie seconden traag (20 per seconde): één stap omlaag (${Q.quality.level})`);
// elke stap maakt het beeld ~15% sneller (lichter beeld helpt)
for (let i = 0; i < 40; i++) run(1, 0.05 * (1 - 0.15 * Q.quality.level), true);
check(Q.quality.level === 3, `blijft het traag, dan verder tot de laagste stap (${Q.quality.level})`);
check(S.camera.far === 550 && S.sunLight.castShadow === false, `laagste stap: kijkafstand ${S.camera.far} m, schaduw ${S.sunLight.castShadow ? 'aan' : 'uit'}`);
run(30, 1 / 60, true);
check(Q.quality.level === 3, 'weer snel beeld: niet terug omhoog (geen heen en weer)');
U.updateEnvironment(1 / 60);
const left = Math.exp(-((S.scene.fog.density * S.camera.far) ** 2));
check(left < 0.01, `de mist loopt mee: aan de rand van het beeld is ${(left * 100).toFixed(2)}% zicht over (geen harde rand)`);
check(Q.quality.skyK * 950 < S.camera.far, `lucht (${(Q.quality.skyK * 950).toFixed(0)} m) blijft binnen de kijkafstand`);
// een telefoon in energiebesparing draait vast op 30 per seconde: lichter maken helpt dan niet. De stap gaat terug
// en er volgen er geen meer (geen mist en geen schaduw inleveren voor niets)
Q.resetQuality();
run(13, 1 / 30, true); // 4 s opwarmen, 3 s traag, stap, 3 s rust, 1 s meten
check(Q.quality.level === 0, `vast op 30 per seconde: na een stap die niet helpt terug naar stap 0 (${Q.quality.level})`);
run(30, 1 / 30, true);
check(Q.quality.level === 0 && S.sunLight.castShadow, 'en daarna geen stappen meer: schaduw blijft aan');
done();
