// =========================================================
// AUTOMATISCH LICHTER BEELD OP TRAGE TOESTELLEN (ronde 2)
// Meet de echte beeldtijd tijdens het rijden of vliegen (niet tijdens het laden, niet bij stilstand, uitschieters
// > 200 ms en de traagste 10% per seconde tellen niet). Is het beeld drie seconden achter elkaar te traag (gemiddeld
// > 28 ms, onder ~36 beelden per seconde), dan gaat het één stap omlaag:
//   0  pixelverhouding 1,5  kijkafstand 1500 m
//   1  pixelverhouding 1,3  kijkafstand 1000 m
//   2  pixelverhouding 1,0  kijkafstand  750 m
//   3  pixelverhouding 0,8  kijkafstand  550 m, geen schaduw (pas in de laatste stap)
// Nooit terug omhoog in dezelfde sessie (niet heen en weer springen). Uitzondering: helpt een stap niet (het beeld
// is daarna niet minstens 10% sneller, zoals bij een telefoon in energiebesparing die vast op 30 beelden per seconde
// draait), dan gaat die stap terug en blijft het daarbij: lichter maken kost dan alleen beeld. De mist loopt mee met de kijkafstand
// (minFog): bij de rand van het beeld is alles al in de mist, zodat je geen harde rand ziet; zon, maan en sterren
// komen dichterbij (skyK) zodat ze binnen de kijkafstand blijven.
// Vast zetten om te testen: index.html?quality=0..3 (dan niet automatisch).
// =========================================================
import { camera, renderer, sunLight } from './scene-setup.js';

export const QUALITY_LEVELS = [
  { pr: 1.5, far: 1500, shadow: true },
  { pr: 1.3, far: 1000, shadow: true },
  { pr: 1.0, far: 750, shadow: true },
  { pr: 0.8, far: 550, shadow: false }
];
const SLOW_MS = 28;
const SLOW_SECONDS = 3;
const WARMUP = 4; // s na het laden niet meten
const COOLDOWN = 3; // s na een stap niet meten (shaders, nieuwe maat)

export const quality = { level: 0, minFog: 0, skyK: 1, auto: true };
const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

export function applyQuality(level) {
  const L = QUALITY_LEVELS[level];
  quality.level = level;
  renderer.setPixelRatio(Math.min(dpr, L.pr));
  camera.far = L.far;
  camera.updateProjectionMatrix();
  // FogExp2: bij (dichtheid x afstand) = 2,4 is nog ~0,3% over, dus de rand van het beeld valt in de mist
  quality.minFog = level === 0 ? 0 : 2.4 / L.far;
  // lucht (world/sky.js): koepel en sterren tot ~950 m van de camera; binnen ~85% van de kijkafstand houden
  quality.skyK = Math.min(1, (L.far * 0.85) / 950);
  if (sunLight.castShadow !== L.shadow) sunLight.castShadow = L.shadow;
}

const fixed = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('quality') : null;
if (fixed !== null && QUALITY_LEVELS[Number(fixed)]) {
  quality.auto = false;
  applyQuality(Number(fixed));
}

let since = -WARMUP;
let samples = [];
let bucket = 0;
let slowRun = 0;
let before = 0; // gemiddelde beeldtijd vlak voor de laatste stap (0 = geen stap om te controleren)

// rawDt: echte tijd sinds het vorige beeld (s, niet afgekapt); moving: speler rijdt of vliegt; ready: laden klaar
export function updateQuality(rawDt, moving, ready) {
  if (!quality.auto || !ready || quality.level >= QUALITY_LEVELS.length - 1) return;
  if (typeof document !== 'undefined' && document.hidden) return;
  since += Math.min(rawDt, 0.25);
  if (since < 0) return;
  if (!moving || rawDt > 0.2) return;
  samples.push(rawDt * 1000);
  bucket += rawDt;
  if (bucket < 1) return;
  // één seconde rond: gemiddelde zonder de traagste 10%
  samples.sort((a, b) => a - b);
  const keep = samples.slice(0, Math.max(1, Math.floor(samples.length * 0.9)));
  const avg = keep.reduce((s, v) => s + v, 0) / keep.length;
  samples = [];
  bucket = 0;
  if (before) {
    // eerste meting na een stap: hielp het?
    const helped = avg < before * 0.9;
    if (!helped) { applyQuality(quality.level - 1); quality.auto = false; return; }
    before = 0;
  }
  slowRun = avg > SLOW_MS ? slowRun + 1 : 0;
  if (slowRun >= SLOW_SECONDS) {
    before = avg;
    applyQuality(quality.level + 1);
    slowRun = 0;
    since = -COOLDOWN;
  }
}

// voor de test: opnieuw beginnen alsof het spel net geladen is
export function resetQuality() {
  since = -WARMUP; samples = []; bucket = 0; slowRun = 0; before = 0;
  quality.auto = true;
  applyQuality(0);
}
