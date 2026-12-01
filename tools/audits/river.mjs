// Audit rivier: hoe breed is het zichtbare water echt, en hoe glad lopen de oevers?
// Meet langs Meadow Brook en Pond Creek (van de zee tot de Bear River) loodrecht op de loop waar het gebakken terrein
// (wat de speler ziet) boven het waterpeil komt. Bruggen, de monding in zee en de samenvloeiing tellen niet mee.
// node audits/river.mjs            -> overzicht + smalle/rafelige plekken
// Exporteert measureRiver() voor de rivier-test.
import { mod } from '../headless.mjs';

export async function measureRiver({ all = false, rivers = [0, 1, 2, 3] } = {}) {
  const R = await mod('roads');
  const T = await mod('terrain');
  const L = await mod('landscape');
  const WL = await mod('water-lots');
  const W = R.WATER_LEVEL;
  const out = [];
  for (const idx of rivers) {
    const riv = R.riverCurves[idx];
    const pts = riv.sampled;
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(n - 1, i + 1)];
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const nx = -(b.z - a.z) / l;
      const nz = (b.x - a.x) / l;
      const p = pts[i];
      const edge = (sd) => {
        for (let s = 0; s <= 30; s += 0.1) {
          const x = p.x + nx * s * sd;
          const z = p.z + nz * s * sd;
          if (T.getTerrainHeight(x, z) > W) return s;
        }
        return 30;
      };
      const road = R.getClosestNetworkRoad(p.x, p.z);
      const bridge = !!(road && road.sample?.onBridge && road.marginDist < p.hw + 6);
      // de monding in zee of het meer en de samenvloeiing lopen natuurlijk uit en tellen niet mee
      const pol = L.getIslandPolar(p.x, p.z);
      const nearSea = L.getCoastRadius(pol.theta) - pol.r < 40;
      let nearOther = false; // dicht bij een andere rivier (samenvloeiing)
      R.riverCurves.forEach((o, oi) => {
        if (oi !== idx && o.sampled.some((q) => Math.hypot(q.x - p.x, q.z - p.z) - q.hw < 22)) nearOther = true;
      });
      const nearLake = Math.hypot(p.x, p.z) - WL.getLakeShoreRadius(Math.atan2(p.z, p.x)) < 30;
      out.push({ river: riv.name || `river ${idx}`, i, x: p.x, z: p.z, hw: p.hw, left: edge(1), right: edge(-1), bridge, end: nearSea || nearOther || nearLake });
    }
  }
  // rafeligheid: hoe sterk de oeverlijn van punt tot punt springt (tweede verschil van de randafstand)
  for (let k = 1; k < out.length - 1; k++) {
    const [a, b, c] = [out[k - 1], out[k], out[k + 1]];
    if (a.river !== b.river || c.river !== b.river) continue;
    b.jag = Math.max(Math.abs(a.left - 2 * b.left + c.left), Math.abs(a.right - 2 * b.right + c.right));
  }
  return all ? out : out.filter((m) => !m.bridge && !m.end);
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1].endsWith('river.mjs')) {
  const ms = await measureRiver();
  const w = ms.map((m) => m.left + m.right);
  const nominal = ms[0].hw * 2;
  console.log(`bedoelde breedte ${nominal.toFixed(1)} m, gemeten: min ${Math.min(...w).toFixed(1)}  max ${Math.max(...w).toFixed(1)}  gem ${(w.reduce((s, v) => s + v, 0) / w.length).toFixed(1)}  (${ms.length} punten)`);
  const narrow = ms.filter((m) => m.left + m.right < nominal * 0.85);
  const wide = ms.filter((m) => m.left + m.right > nominal * 1.25);
  const jag = ms.filter((m) => (m.jag ?? 0) > 0.6);
  const row = (m) => `  ${m.river} #${m.i} (${m.x.toFixed(0)}, ${m.z.toFixed(0)}): links ${m.left.toFixed(1)} rechts ${m.right.toFixed(1)}${m.jag ? ` sprong ${m.jag.toFixed(2)}` : ''}`;
  console.log(`te smal (<85%): ${narrow.length}`); narrow.slice(0, 25).forEach((m) => console.log(row(m)));
  console.log(`te breed (>125%): ${wide.length}`); wide.slice(0, 25).forEach((m) => console.log(row(m)));
  console.log(`rafelig (sprong > 0,6 m): ${jag.length}`); jag.slice(0, 25).forEach((m) => console.log(row(m)));
  process.exit(0);
}
