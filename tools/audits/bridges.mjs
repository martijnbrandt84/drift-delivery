// Audit bruggen: per brug de lengte, het water eronder (langs de weg) en de droge oever aan elke kant.
// node audits/bridges.mjs. Exporteert measureBridges() voor de rivier-test.
import { mod } from '../headless.mjs';

export async function measureBridges() {
  const R = await mod('roads');
  const T = await mod('terrain');
  const W = R.WATER_LEVEL;
  const out = [];
  for (const net of R.allRoadNetworks) {
    const S = net.samples;
    // bruggen aan elkaar rijgen (een gesloten weg begint soms midden op een brug)
    const runs = [];
    let k = 0;
    while (k < S.length) {
      if (!S[k].onBridge) { k++; continue; }
      let e = k;
      while (e + 1 < S.length && S[e + 1].onBridge) e++;
      runs.push([k, e]);
      k = e + 1;
    }
    if (runs.length > 1 && runs[0][0] === 0 && runs[runs.length - 1][1] === S.length - 1) {
      const last = runs.pop();
      runs[0] = [last[0], runs[0][1] + S.length];
    }
    for (const [a, b] of runs) {
      let len = 0, first = -1, last = -1, along = 0, prev = null;
      for (let j = a; j <= b; j++) {
        const p = S[j % S.length];
        if (prev) along += Math.hypot(p.x - prev.x, p.z - prev.z);
        prev = p;
        if (T.getTerrainHeight(p.x, p.z) < W) { if (first < 0) first = along; last = along; }
      }
      len = along;
      const mid = S[((a + b) >> 1) % S.length];
      const def = R.outerRoadDefs.find((d) => d.id === net.id);
      const bi = mid.bridgeId ? Number(String(mid.bridgeId).split('_').pop()) : -1;
      const type = def && def.bridges[bi] ? def.bridges[bi].type : 'stone';
      out.push({ road: net.id, type, x: mid.x, z: mid.z, len, water: first < 0 ? 0 : last - first, before: first, after: len - last });
    }
  }
  return out;
}

if (process.argv[1].endsWith('bridges.mjs') && !process.argv.includes('--arches') && !process.argv.includes('--suspension')) {
  for (const b of await measureBridges()) console.log(`${b.road} (${b.x.toFixed(0)}, ${b.z.toFixed(0)}): brug ${b.len.toFixed(1)} m, water ${b.water.toFixed(1)} m, oever ${b.before.toFixed(1)} / ${b.after.toFixed(1)} m`);
  process.exit(0);
}

// Hoeveel van elke stenen boog is zichtbaar (opening boven het terrein, aan beide gevels)? Zelfde maatvoering als
// buildSingleBridgeFromCurve in road-meshes.js: 20 delen, pijlers op 1/3 en 2/3, aanzet net boven het water.
export async function measureArches() {
  const R = await mod('roads');
  const T = await mod('terrain');
  const springY = R.WATER_LEVEL + 0.35;
  const RING = 0.65, KEY = 0.28, hw = R.MAIN_HALF_WIDTH ?? 4.8;
  const list = [];
  R.LAKE_BRIDGES.forEach((b) => list.push({ name: b.name, curve: R.lakeCurve, closed: true, b, elev: R.getLakeLoopBaseElev, info: R.getLakeBridgeAtU }));
  R.VALLEY_BRIDGES.forEach((b) => list.push({ name: b.name, curve: R.valleyCurve, closed: false, b, elev: R.getValleyBaseElev, info: R.getValleyBridgeAtU }));
  R.outerRoadDefs.forEach((d) => d.bridges.forEach((b) => { if (b.type !== 'suspension') list.push({ name: `${d.id}`, curve: d.curve, closed: d.isClosed, b, elev: d.elevFn, info: d.bridgeFn }); }));
  const out = [];
  for (const { name, curve, closed, b, elev, info } of list) {
    const S = [];
    for (let s = 0; s <= 20; s++) {
      let u = b.uCenter - b.uHalfSpan + (s / 20) * b.uHalfSpan * 2;
      if (closed) u = ((u % 1) + 1) % 1;
      const p = curve.getPointAt(u);
      const tan = curve.getTangentAt(u);
      const l = Math.hypot(tan.x, tan.z) || 1;
      S.push({ x: p.x, z: p.z, y: elev(u) + info(u).archY, nx: -tan.z / l, nz: tan.x / l });
    }
    const pts = [0, 7, 13, 20];
    const arches = [];
    for (let k = 0; k < 3; k++) {
      const a0 = S[pts[k]], a1 = S[pts[k + 1]];
      const L = Math.hypot(a1.x - a0.x, a1.z - a0.z);
      const ux = (a1.x - a0.x) / L, uz = (a1.z - a0.z) / L;
      const mx = (a0.x + a1.x) / 2, mz = (a0.z + a1.z) / 2;
      const deck = S.slice(pts[k], pts[k + 1] + 1).map((s) => ({ x: (s.x - mx) * ux + (s.z - mz) * uz, bot: s.y - 0.645 }));
      const deckBotAt = (x) => { for (let j = 0; j < deck.length - 1; j++) if (x <= deck[j + 1].x || j === deck.length - 2) { const f = Math.min(1, Math.max(0, (x - deck[j].x) / (deck[j + 1].x - deck[j].x || 1))); return deck[j].bot + (deck[j + 1].bot - deck[j].bot) * f; } return deck[0].bot; };
      const xa = -L / 2 + (k === 0 ? 1.0 : 0.8), xb = L / 2 - (k === 2 ? 1.0 : 0.8);
      const half = (xb - xa) / 2, xc = (xa + xb) / 2, Ae = half + RING;
      let topB = Infinity;
      for (let j = 0; j <= 40; j++) { const x = xc - Ae + (j / 40) * 2 * Ae; const q = 1 - ((x - xc) / Ae) ** 2; if (q > 0.05) topB = Math.min(topB, (deckBotAt(x) + 0.04 - springY) / Math.sqrt(q)); }
      const rise = Math.min(half, Math.max(0.6, topB - RING - KEY));
      let open = 0, seen = 0;
      for (let j = 1; j < 30; j++) {
        const x = xc - half + (j / 30) * 2 * half;
        const intr = springY + rise * Math.sqrt(Math.max(0, 1 - ((x - xc) / half) ** 2));
        for (const side of [-1, 1]) {
          const off = hw + 0.45;
          const px = mx + ux * x + a0.nx * off * side, pz = mz + uz * x + a0.nz * off * side;
          const t = Math.max(springY, T.getTerrainHeight(px, pz));
          open += intr - springY;
          seen += Math.max(0, intr - t);
        }
      }
      arches.push(seen / open);
    }
    out.push({ name, x: S[10].x, z: S[10].z, arches });
  }
  return out;
}

if (process.argv[1].endsWith('bridges.mjs') && process.argv.includes('--arches')) {
  for (const b of await measureArches()) console.log(`${b.name} (${b.x.toFixed(0)}, ${b.z.toFixed(0)}): zichtbaar ${b.arches.map((f) => `${Math.round(f * 100)}%`).join(' / ')}`);
  process.exit(0);
}

// Hangbruggen: staan de torens op droog land, net voorbij de waterlijn, en ligt al het water tussen de torens?
// Zelfde torenplek als buildSuspensionBridge (road-meshes.js).
export async function measureSuspension() {
  const R = await mod('roads');
  const T = await mod('terrain');
  const W = R.WATER_LEVEL;
  const out = [];
  for (const d of R.outerRoadDefs) {
    const L = d.curve.getLength();
    for (const b of d.bridges) {
      if (b.type !== 'suspension') continue;
      const spanM = b.uHalfSpan * 2 * L;
      const numSegs = Math.max(24, Math.round(spanM / 2.6 / 2) * 2);
      const tA = Math.max(2, Math.round(numSegs * (b.towerFrac ?? 0.25)));
      const uAt = (i) => { let u = b.uCenter - b.uHalfSpan + (i / numSegs) * b.uHalfSpan * 2; return d.isClosed ? ((u % 1) + 1) % 1 : u; };
      // waterlijn langs de weg zoeken vanaf elke toren naar het midden
      const towers = [tA, numSegs - tA].map((i) => {
        const p = d.curve.getPointAt(uAt(i));
        return { x: p.x, z: p.z, ground: T.getTerrainHeight(p.x, p.z) };
      });
      const steps = 400;
      let firstWet = -1, lastWet = -1;
      for (let k = 0; k <= steps; k++) {
        const p = d.curve.getPointAt(uAt((k / steps) * numSegs));
        if (T.getTerrainHeight(p.x, p.z) < W) { if (firstWet < 0) firstWet = k; lastWet = k; }
      }
      const toM = (k) => (k / steps) * spanM;
      const towerA = (tA / numSegs) * spanM;
      const towerB = ((numSegs - tA) / numSegs) * spanM;
      out.push({ road: d.id, len: spanM, main: towerB - towerA, side: towerA, towers, dryA: toM(firstWet) - towerA, dryB: towerB - toM(lastWet), water: toM(lastWet) - toM(firstWet) });
    }
  }
  return out;
}

if (process.argv[1].endsWith('bridges.mjs') && process.argv.includes('--suspension')) {
  for (const b of await measureSuspension()) console.log(`${b.road}: lengte ${b.len.toFixed(1)} m, hoofdoverspanning ${b.main.toFixed(1)} m, zij ${b.side.toFixed(1)} m, water ${b.water.toFixed(1)} m, toren tot water ${b.dryA.toFixed(1)} / ${b.dryB.toFixed(1)} m, grond onder torens ${b.towers.map((t) => t.ground.toFixed(2)).join(' / ')}`);
  process.exit(0);
}
