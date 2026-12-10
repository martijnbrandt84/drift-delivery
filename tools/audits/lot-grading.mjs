// Audit kavels: hoeveel grond wordt er verzet om een kavel vlak te maken, en hoe steil worden de randen?
// Per kavel (behalve boerderijen, die volgen het land):
//   - afgraven / ophogen: het grootste verschil tussen het natuurlijke land en de vlakke hoogte, onder het vlakke deel
//     (flatBox, of de cirkel padRadius bij een huis);
//   - steile rand: de oppervlakte rond het kavel waar het talud steiler is dan 1 op 3: de helling haaks op de rand van
//     het kavel (van het kavel af gemeten; een helling langs de rand is het land zelf) > 0,34 en meer dan 0,1 steiler
//     dan van nature. Alleen waar het kavel het land echt verandert (het verschil met de kavelhoogte is groter dan een
//     talud van 1 op 3,3 vanaf de rand); de berm van een weg of oprit, oevers en Downtown tellen niet mee.
// Vast raster van 2 m, geen toeval: elke run zegt hetzelfde.
// node audits/lot-grading.mjs        -> tabel, de slechtste bovenaan
// Exporteert measureLotGrading() voor de kaveltest.
import { mod } from '../headless.mjs';

export const STEEP = 0.34;      // 1 op 3
export const STEP = 2;          // raster (m)
const DETAIL = (process.argv.find((a) => a.startsWith('--lot=')) ?? '').slice(6); // node audits/lot-grading.mjs --lot=school

export async function measureLotGrading() {
  const WL = await mod('water-lots');
  const T = await mod('terrain');
  const L = await mod('landscape');
  const R = await mod('roads');
  const TP = await mod('town-plan');
  const TB = TP.TOWN_BOUNDS;
  const lakes = L.INLAND_LAKES ?? [];
  const lots = WL.ruralLots.filter((l) => l.type !== 'farm');
  const frame = (lot) => {
    const c = Math.cos(lot.yaw), s = Math.sin(lot.yaw);
    return {
      toWorld: (lx, lz) => ({ x: lot.x + lx * c + lz * s, z: lot.z - lx * s + lz * c }),
      toLocal: (x, z) => ({ lx: (x - lot.x) * c - (z - lot.z) * s, lz: (x - lot.x) * s + (z - lot.z) * c })
    };
  };
  // het vlakke deel van een kavel: afstand tot de rand (<= 0 is erin)
  const flatDist = (lot, x, z) => {
    if (lot.flatBox) {
      const { lx, lz } = frame(lot).toLocal(x, z);
      let d = Infinity;
      for (const b of lot.flatBoxes ?? [lot.flatBox]) {
        const ox = Math.max(b.minLX - lx, lx - b.maxLX, 0), oz = Math.max(b.minLZ - lz, lz - b.maxLZ, 0);
        const inside = ox === 0 && oz === 0 ? -Math.min(lx - b.minLX, b.maxLX - lx, lz - b.minLZ, b.maxLZ - lz) : Math.hypot(ox, oz);
        d = Math.min(d, inside);
      }
      return d;
    }
    return Math.hypot(x - lot.x, z - lot.z) - (lot.padRadius ?? 8.8);
  };
  // helling in richting (ux, uz): van het kavel af
  const slopeAlong = (f, x, z, ux, uz) => Math.abs(f(x + ux * 0.5, z + uz * 0.5) - f(x - ux * 0.5, z - uz * 0.5));
  // richting van het vlakke deel naar (x, z)
  const awayDir = (lot, x, z) => {
    let px = lot.x, pz = lot.z;
    if (lot.flatBox) {
      const { lx, lz } = frame(lot).toLocal(x, z);
      let best = null;
      for (const b of lot.flatBoxes ?? [lot.flatBox]) {
        const cx = Math.max(b.minLX, Math.min(b.maxLX, lx)), cz = Math.max(b.minLZ, Math.min(b.maxLZ, lz));
        const d = Math.hypot(lx - cx, lz - cz);
        if (!best || d < best.d) best = { d, cx, cz };
      }
      const w = frame(lot).toWorld(best.cx, best.cz);
      px = w.x; pz = w.z;
    }
    const l = Math.hypot(x - px, z - pz) || 1;
    return [(x - px) / l, (z - pz) / l];
  };
  const nearDriveway = (x, z) => WL.driveways.some((d) => {
    const l2 = (d.x2 - d.x1) ** 2 + (d.z2 - d.z1) ** 2;
    if (l2 <= 0) return false;
    const t = Math.max(0, Math.min(1, ((x - d.x1) * (d.x2 - d.x1) + (z - d.z1) * (d.z2 - d.z1)) / l2));
    return Math.hypot(x - (d.x1 + t * (d.x2 - d.x1)), z - (d.z1 + t * (d.z2 - d.z1))) < d.halfWidth + 4;
  });

  const out = [];
  for (const lot of lots) {
    const target = lot.flatBox ? lot.roadY - 0.16 : lot.y;
    const reach = lot.flatBox ? Math.max(16, lot.flatBox.blend ?? 0) : (lot.blendRadius ?? 18) - (lot.padRadius ?? 8.8);
    const ext = lot.flatBox
      ? (lot.flatBoxes ?? [lot.flatBox]).reduce((a, b) => ({ minLX: Math.min(a.minLX, b.minLX), maxLX: Math.max(a.maxLX, b.maxLX), minLZ: Math.min(a.minLZ, b.minLZ), maxLZ: Math.max(a.maxLZ, b.maxLZ) }), { minLX: 1e9, maxLX: -1e9, minLZ: 1e9, maxLZ: -1e9 })
      : { minLX: -(lot.padRadius ?? 8.8), maxLX: lot.padRadius ?? 8.8, minLZ: -(lot.padRadius ?? 8.8), maxLZ: lot.padRadius ?? 8.8 };
    const { toWorld } = frame(lot);
    let cut = 0, fill = 0, steepArea = 0, maxSlope = 0, worst = null;
    const m = reach + 6;
    for (let lx = ext.minLX - m; lx <= ext.maxLX + m; lx += STEP) {
      for (let lz = ext.minLZ - m; lz <= ext.maxLZ + m; lz += STEP) {
        const { x, z } = toWorld(lx, lz);
        const fd = flatDist(lot, x, z);
        if (fd <= 0) {
          const d = L.getNaturalGroundBase(x, z) - target;
          cut = Math.max(cut, d);
          fill = Math.max(fill, -d);
          continue;
        }
        if (fd > reach + 6) continue;
        if (nearDriveway(x, z)) continue;
        { // de berm van een weg (ook een weg op een dijk of in een ingraving) hoort bij de weg
          const rd = R.getClosestNetworkRoad(x, z);
          // zoals in terrain.js: de weg vormt het land tot 16,5 m van de rand (breder als hij hoger ligt dan het land)
          const dy = rd.sample ? rd.sample.y - 0.24 - L.getNaturalGroundBase(x, z) : 0;
          if (rd.sample && !rd.sample.onBridge && Math.abs(dy) > 1 && rd.marginDist < 16.5 + Math.min(8, Math.max(0, dy) * 2)) continue;
          if (rd.sample && rd.marginDist < 3) continue;
        }
        if (lots.some((o) => o !== lot && flatDist(o, x, z) <= 0)) continue;
        if (L.getCoastDist && L.getCoastDist(x, z) < 6) continue; // strand en klif zijn geen kavelrand
        if (R.getDistToRivers(x, z) < 8) continue; // rivieroever
        if (lakes.some((k) => L.lakeDist(k, x, z) - k.r < 8)) continue; // meeroever
        if (x > TB.minX - 10 && x < TB.maxX + 10 && z > TB.minZ - 10 && z < TB.maxZ + 10) continue; // Downtown (keermuren, taluds)
        const nat = L.getNaturalGroundBase(x, z);
        if (Math.abs(nat - target) <= 0.3 * fd + 0.05) continue; // hier hoeft het kavel het land niet te veranderen
        const [ux, uz] = awayDir(lot, x, z);
        const g = slopeAlong(T.getTerrainHeight, x, z, ux, uz);
        const n = slopeAlong(L.getNaturalGroundBase, x, z, ux, uz);
        if (g > STEEP && g > n + 0.1) {
          steepArea += STEP * STEP;
          if (g > maxSlope) { maxSlope = g; worst = { x: Math.round(x), z: Math.round(z) }; }
          if (DETAIL === lot.type) console.log(`  ${lot.type} (${Math.round(x)}, ${Math.round(z)}) lokaal (${lx.toFixed(0)}, ${lz.toFixed(0)}) helling ${(g * 100).toFixed(0)}% natuur ${(n * 100).toFixed(0)}% terrein ${T.getTerrainHeight(x, z).toFixed(1)} natuur ${nat.toFixed(1)} kavel ${target.toFixed(1)} rand ${fd.toFixed(1)} m`);
        }
      }
    }
    out.push({ type: lot.type, name: lot.name ?? '', x: Math.round(lot.x), z: Math.round(lot.z), cut, fill, steepArea, maxSlope, worst });
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('lot-grading.mjs')) {
  const { loadGame } = await import('../headless.mjs');
  await loadGame();
  const rows = await measureLotGrading();
  rows.sort((a, b) => b.steepArea - a.steepArea || b.cut + b.fill - (a.cut + a.fill));
  console.log('kavel                       plek          afgraven  ophogen  steile rand (m2)  steilst  waar');
  for (const r of rows) {
    console.log(`${(r.type + (r.name ? ' ' + r.name.slice(0, 16) : '')).padEnd(28)}${`(${r.x}, ${r.z})`.padEnd(14)}${r.cut.toFixed(1).padStart(8)}${r.fill.toFixed(1).padStart(9)}${String(r.steepArea).padStart(18)}${(r.maxSlope ? (r.maxSlope * 100).toFixed(0) + '%' : '-').padStart(9)}  ${r.worst ? `(${r.worst.x}, ${r.worst.z})` : ''}`);
  }
  process.exit(0);
}
