// Getekende kustlijn (world/coast-data.js, afstandsveld getCoastDist in world/landscape.js, plan A december 2026):
// het veld klopt met de lijnen (binnen = land), loopt glad, het terrein volgt het (land boven water, zee eronder),
// wegen, kavels en losse dingen liggen op het land en elke rivier loopt door tot in zee.
import { loadGame, mod, check, done } from '../headless.mjs';

await loadGame();
const L = await mod('landscape');
const C = await mod('coast-data');
const T = await mod('terrain');
const R = await mod('roads');
const W = await mod('water-lots');
const D = await mod('demolition');

// 1. binnen of buiten volgens de lijnen (even-oneven) tegen het teken van het veld, op een vast raster
const insidePoly = (x, z) => {
  let inside = false;
  for (const o of C.COAST_OUTLINES) {
    for (let k = 0, n = o.length / 2; k < n; k++) {
      const ax = o[2 * k], az = o[2 * k + 1], bx = o[(2 * k + 2) % o.length], bz = o[(2 * k + 3) % o.length];
      if ((az <= z) !== (bz <= z) && x < ax + ((z - az) / (bz - az)) * (bx - ax)) inside = !inside;
    }
  }
  return inside;
};
let wrongSign = 0;
let jumps = 0;
let n = 0;
for (let x = -520; x <= 520; x += 7.3) {
  for (let z = -410; z <= 630; z += 7.3) {
    const d = L.getCoastDist(x, z);
    if (Math.abs(d) > 1.5 && (d > 0) !== insidePoly(x, z)) wrongSign++;
    // glad: over 1 m verandert de afstand hooguit ~1 m
    if (Math.abs(L.getCoastDist(x + 1, z) - d) > 1.3) jumps++;
    n++;
  }
}
check(wrongSign === 0, `afstandsveld klopt met de kustlijn (${wrongSign} van ${n} punten fout)`);
check(jumps === 0, `afstandsveld loopt glad (${jumps} sprongen)`);
check(C.COAST_OUTLINES.length >= 2, `${C.COAST_OUTLINES.length} kustlijnen (hoofdeiland en eilandjes)`);

// 2. het terrein volgt de kust: ver op het land boven water, ver op zee de zeebodem
let dryOff = 0;
for (let x = -520; x <= 520; x += 9.1) {
  for (let z = -410; z <= 630; z += 9.1) {
    const d = L.getCoastDist(x, z);
    const h = T.getTerrainHeight(x, z);
    if (d < -40 && h > R.WATER_LEVEL) dryOff++;
  }
}
check(dryOff === 0, `geen land ver op zee (${dryOff})`);

// 3. wegen, kavels en losse dingen op het land; elke rivier loopt tot in zee
let roadWet = 0;
for (const net of R.allRoadNetworks) for (const q of net.samples) if (!q.onBridge && L.getCoastDist(q.x, q.z) < 4) roadWet++;
check(roadWet === 0, `wegen liggen op het land (${roadWet} wegpunten aan zee)`);
const lotsWet = W.ruralLots.filter((l) => L.getCoastDist(l.x, l.z) < 15);
check(lotsWet.length === 0, `kavels liggen op het land${lotsWet.length ? ': ' + lotsWet.map((l) => l.type).join(', ') : ''}`);
const loose = D.destructibles.filter((d) => L.getCoastDist(d.x, d.z) < -1);
check(loose.length === 0, `geen losse dingen in zee (${loose.length})`);
const rivers = R.riverCurves || [];
// een zijrivier mag ook in een andere rivier uitkomen (de Bear River)
const ends = rivers.map((r, i) => {
  const s = r.sampled || r;
  const last = s[s.length - 1];
  const intoRiver = rivers.some((o, j) => j !== i && (o.sampled || o).some((q) => Math.hypot(q.x - last.x, q.z - last.z) < q.hw + 6));
  return { d: L.getCoastDist(last.x, last.z), intoRiver };
});
check(ends.length > 0 && ends.every((e) => e.d < 0 || e.intoRiver), `rivieren lopen door tot in zee of een andere rivier (einde ${ends.map((e) => (e.intoRiver ? 'rivier' : e.d.toFixed(0) + ' m')).join(', ')})`);
// de eilandjes en rotsjes liggen echt boven water (een rivierbedding of iets anders graaft ze niet weg): van de
// rasterpunten op meer dan 2 m binnen de lijn ligt minstens 90% boven water
const islets = C.COAST_OUTLINES.slice(1).map((o, i) => {
  const xs = o.filter((_, k) => k % 2 === 0), zs = o.filter((_, k) => k % 2 === 1);
  let n = 0, dry = 0;
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += 1.5) for (let z = Math.min(...zs); z <= Math.max(...zs); z += 1.5) {
    if (L.getCoastDist(x, z) < 2) continue;
    n++;
    if (T.getTerrainHeight(x, z) > R.WATER_LEVEL + 0.1) dry++;
  }
  return { i: i + 1, frac: n ? dry / n : 0 };
});
check(islets.every((e) => e.frac >= 0.9), `eilandjes en rotsjes boven water (${islets.map((e) => `${e.i}: ${(e.frac * 100).toFixed(0)}%`).join(', ')})`);
done();
