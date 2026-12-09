// Dieren bewegen soepel: een dier dat de verkeerde kant op moet (vluchten tegen een gebouw in) loopt langs de
// muur of blijft staan, maar trilt niet en draait geen rondjes; een beer die je met snelheid nadert springt
// opzij zonder om zijn as te tollen. Een laag overvliegend vliegtuig laat dieren schrikken, een hoog niet.
// Gemeten: draaisnelheid van het lijf (graden per seconde, gemiddeld), grootste sprong per beeld, en hoe vaak de
// draairichting omslaat (trillen).
import { loadGame, mod, check, done } from '../headless.mjs';

await loadGame();
const W = await mod('wildlife-ai');
const D = await mod('demolition');
const animals = W.wildlifeDebug.landAnimals;
const wrap = (d) => { while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const dt = 1 / 60;
let elapsed = 100;

function measure(a, frames, playerAt, playerSpeed) {
  let prev = a.root.rotation.y;
  let total = 0;
  let maxJump = 0;
  let flips = 0;
  let lastSign = 0;
  for (let f = 0; f < frames; f++) {
    const [px, pz] = playerAt(f);
    elapsed += dt;
    W.updateWildlife(dt, elapsed, px, pz, playerSpeed);
    const d = wrap(a.root.rotation.y - prev);
    prev = a.root.rotation.y;
    total += Math.abs(d);
    maxJump = Math.max(maxJump, Math.abs(d));
    if (Math.abs(d) > 0.01) {
      const s = Math.sign(d);
      if (lastSign && s !== lastSign) flips++;
      lastSign = s;
    }
  }
  return { degPerS: (total / (frames * dt)) * 180 / Math.PI, maxJumpDeg: maxJump * 180 / Math.PI, flips };
}

function reset(a, x, z, yaw) {
  a.knock = null; a.fear = 0; a.rage = 0; a.angry = 0; a.dodgeT = 0; a.alertT = 0; a.restT = 0; a.crossing = null; a.stuck = 0;
  a.root.position.set(x, a.root.position.y, z);
  a.root.rotation.y = a.angle = yaw;
}

// grote botsranden (gebouwen) op begaanbare grond, niet op een weg
const T = await mod('terrain');
const R = await mod('roads');
const walls = D.hardColliders.filter((c) => c.r >= 1.6 && c.yMin === undefined && c.yMax === undefined && T.getTerrainHeight(c.x, c.z) > 1 && R.getClosestNetworkRoad(c.x, c.z).marginDist > 8).slice(0, 12);
check(walls.length >= 4, `gebouwen om tegenaan te vluchten (${walls.length})`);

const results = [];
for (const species of ['deer', 'fox', 'raccoon', 'turkey']) {
  const a = animals.find((x) => x.species === species);
  if (!a) continue;
    for (const [wi, w] of walls.slice(0, 4).entries()) {
    const ang = 0.4 + wi * 1.7; // vaste richtingen: elke run meet hetzelfde
    const ux = Math.sin(ang), uz = Math.cos(ang);
    const r = w.r + (a.bodyR || 0.5) + 0.3;
    // het dier staat tegen de muur, de auto staat 6 m verderop: vluchten is recht de muur in
    reset(a, w.x + ux * r, w.z + uz * r, ang + Math.PI);
    const res = measure(a, 150, () => [w.x + ux * (r + 6), w.z + uz * (r + 6)], 0);
    results.push({ species, wall: wi, ...res });
  }
}
const worst = (k) => Math.max(...results.map((r) => r[k]));
console.log(results.map((r) => `${r.species.padEnd(8)} muur ${r.wall} ${r.degPerS.toFixed(0).padStart(5)} gr/s  sprong ${r.maxJumpDeg.toFixed(1).padStart(5)} gr  omslagen ${r.flips}`).join('\n'));
check(worst('maxJumpDeg') < 12, `geen schokken bij vluchten tegen een muur (grootste draai per beeld ${worst('maxJumpDeg').toFixed(1)} gr)`);
check(worst('flips') <= 8, `geen trillen: draairichting slaat hooguit 8x om in 2,5 s (was 85) (${worst('flips')})`);
check(worst('degPerS') < 200, `geen rondjes draaien (gemiddeld ${worst('degPerS').toFixed(0)} gr/s)`);

// beer: je rijdt er met snelheid op af
const bear = animals.find((x) => x.species === 'bear');
if (bear) {
  const b0 = bear.root.position.clone();
  reset(bear, b0.x, b0.z, 0);
  const res = measure(bear, 90, (f) => [b0.x + 5 - f * dt * 3, b0.z], 12);
  console.log(`beer     ${res.degPerS.toFixed(0).padStart(5)} gr/s  sprong ${res.maxJumpDeg.toFixed(1).padStart(5)} gr  omslagen ${res.flips}`);
  check(res.maxJumpDeg < 12 && res.degPerS < 300, `beer tolt niet om zijn as als je hem nadert (${res.degPerS.toFixed(0)} gr/s, sprong ${res.maxJumpDeg.toFixed(1)} gr)`);
}

// vliegtuig: laag overvliegen laat dieren schrikken, hoog overvliegen niet
const S = await mod('state');
const deer = animals.find((x) => x.species === 'deer');
const fly = (alt) => {
  const d0 = deer.root.position.clone();
  reset(deer, d0.x, d0.z, 0);
  S.threat.alt = alt;
  S.threat.loud = 12;
  for (let f = 0; f < 5; f++) { elapsed += dt; W.updateWildlife(dt, elapsed, d0.x + 18, d0.z, 45); }
  S.threat.alt = 0;
  S.threat.loud = 0;
  return deer.fear > 0 || deer.alertT > 0;
};
check(fly(6), 'een laag overvliegend vliegtuig (6 m) laat een hert op 18 m schrikken');
check(!fly(120), 'een hoog overvliegend vliegtuig (120 m) laat het hert met rust');

// aanrijden met het taxiënde vliegtuig: het dier wordt geraakt en valt/vliegt verder bij de positie van het vliegtuig.
// Een hert op een open plek (de plekken zijn willekeurig; tussen bomen of gebouwen botst het terug en vliegt het
// terecht niet ver, waardoor deze controle eerder af en toe faalde).
{
  const deer = animals.find((x) => x.species === 'deer' && !D.hardColliders.some((c) => Math.hypot(c.x - x.root.position.x, c.z - x.root.position.z) < c.r + 8));
  const d0 = deer.root.position.clone();
  reset(deer, d0.x, d0.z, 0);
  const hit = W.hitAnimals(d0.x - 0.5, d0.z, 2.4, 15, 0, 2000);
  check(!!deer.knock && !!hit.hit, 'een taxiënd vliegtuig rijdt een hert aan');
  for (let f = 0; f < 30; f++) { elapsed += dt; W.updateWildlife(dt, elapsed, deer.root.position.x - 3, d0.z, 15); }
  check(deer.root.position.distanceTo(d0) > 1, `het aangereden hert vliegt weg (${deer.root.position.distanceTo(d0).toFixed(1)} m)`);
}
done();
