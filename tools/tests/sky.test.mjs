// Lucht (world/sky.js): de koepel sluit aan de horizon naadloos aan op de mist, wolken volgen het weer, zon, maan
// en sterren staan achter de wolken, alles blijft binnen de kijkafstand (ook op de lichtste beeldstand), en het
// noorderlicht komt alleen 's nachts bij heldere lucht.
import { loadGame, mod, step, check, done } from '../headless.mjs';

await loadGame();
const S = await mod('scene-setup');
const U = await mod('ui-controls');
const Q = await mod('quality');
const SK = await mod('sky');
const sky = S.scene.getObjectByName('sky');
check(!!sky, 'de lucht staat in de scene');

const covers = {};
for (const w of [0, 1, 2, 3]) {
  U.setWeatherIndex(w); U.setTimeOfDay(11); step(5);
  covers[w] = U.skyState.cover;
}
check(covers[3] < 0.01 && covers[0] < covers[2] && covers[2] <= covers[1], `bewolking per weer: zonnig ${covers[0].toFixed(2)}, regen ${covers[1].toFixed(2)}, sneeuw ${covers[2].toFixed(2)}, mist ${covers[3].toFixed(2)}`);

U.setWeatherIndex(0); U.setTimeOfDay(11); step(5);
const dome = sky.children[0];
check(dome.material.uniforms.uHorizon.value.equals(S.scene.background), 'de horizon van de koepel is precies de mistkleur');

// afstanden: verste wolk < maan en sterren; alles binnen de kijkafstand
const cloudMax = SK.SKY_CLOUD_R;
const moon = S.moonDisc.position.length();
const stars = S.starPoints.geometry.attributes.position;
let starMin = Infinity; for (let i = 0; i < stars.count; i++) starMin = Math.min(starMin, Math.hypot(stars.getX(i), stars.getY(i), stars.getZ(i)));
const sunR = 700; // ambience.js: zon op 700 m
check(cloudMax < moon && cloudMax < starMin && cloudMax < sunR, `wolken (${cloudMax} m) voor de zon (${sunR} m), de maan (${moon.toFixed(0)} m) en de sterren (vanaf ${starMin.toFixed(0)} m)`);
const cd = sky.children.find((c) => c.material?.uniforms?.uCover);
check(cd && cd.material.transparent && cd.renderOrder > 0 && !cd.material.fog, 'wolken: geschilderde laag die na zon, maan en sterren getekend wordt');
for (let lvl = 0; lvl < Q.QUALITY_LEVELS.length; lvl++) {
  Q.applyQuality(lvl); step(2);
  const k = Q.quality.skyK;
  const reach = Math.max(900 * k, 910 * k, S.moonDisc.position.length() * k); // koepel, sterren, maan
  check(reach < S.camera.far, `beeldstand ${lvl}: lucht tot ${reach.toFixed(0)} m, kijkafstand ${S.camera.far} m`);
}
Q.applyQuality(0);

// noorderlicht: overdag nooit, bij regen nooit, 's nachts bij heldere lucht wel (geforceerd)
SK.skyDebug.forceAurora = true;
U.setWeatherIndex(0); U.setTimeOfDay(11); step(5);
const aur = sky.children.find((c) => c.material && c.material.blending === 2);
check(!aur.visible, 'noorderlicht: niet overdag');
U.setWeatherIndex(1); U.setTimeOfDay(23.5); for (let i = 0; i < 400; i++) step(1);
check(!aur.visible, 'noorderlicht: niet bij regen (bewolkt)');
U.setWeatherIndex(0); U.setTimeOfDay(23.5); for (let i = 0; i < 400; i++) step(1);
check(aur.visible, "noorderlicht: wel 's nachts bij heldere lucht");
SK.skyDebug.forceAurora = false;
done();
