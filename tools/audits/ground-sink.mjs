// Audit: verzinkt er bestrating of een voorwerp in het gras? Het getekende terrein (getTerrainCoverHeight: de
// bovengrens van het rastervak) mag niet boven de bovenkant van een stoep, plein of voetje uitkomen.
// - blokken van Downtown: punten om de 0,5 m op de stoep en het kavel tegen PAVE_Y;
// - de bioscoop: voorplein/zijplein (plint), parkeerterrein en de strook naar Business;
// - losse voorwerpen (lantaarns, bankjes, prullenbakken, pompoenen ...): voet tegen het terrein eronder.
// node audits/ground-sink.mjs [--lijst]
import { loadGame, mod } from '../headless.mjs';

await loadGame();
const TP = await mod('town-plan');
const T = await mod('terrain');
const D = await mod('demolition');
const W = await mod('water-lots');
const list = process.argv.includes('--lijst');
const TOL = 0.01;

const inPoly = (poly, x, z) => {
  let ins = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins;
  }
  return ins;
};

// 1. blokken
const blockHits = [];
for (const b of TP.TOWN_BLOCKS) {
  const xs = b.poly.map((p) => p[0]);
  const zs = b.poly.map((p) => p[1]);
  let n = 0;
  let worst = 0;
  let at = null;
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.5) {
    for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.5) {
      if (!inPoly(b.poly, x, z)) continue;
      const over = T.getTerrainCoverHeight(x, z) - TP.PAVE_Y;
      if (over > TOL) { n++; if (over > worst) { worst = over; at = [x, z]; } }
    }
  }
  if (n) blockHits.push(`${b.id}: ${n} punten, tot ${worst.toFixed(2)} m boven de stoep bij (${at[0].toFixed(1)}, ${at[1].toFixed(1)})`);
}

// 2. bioscoop (lokale rechthoeken met hun bovenkant boven lot.roadY)
const cin = W.ruralLots.find((l) => l.type === 'cinema');
const cinHits = [];
if (cin) {
  const c = Math.cos(cin.yaw);
  const s = Math.sin(cin.yaw);
  const toW = (lx, lz) => [cin.x + lx * c + lz * s, cin.z - lx * s + lz * c];
  const top = cin.roadY - 0.02;
  const parts = [
    ['plein rond het gebouw', -12, 15, -15.25, -0.75, () => top + 0.16],
    ['parkeerterrein', -14.5, 15, -0.75, 18.4, () => top],
    ['strook naar Business', 15, 19, -15.25, -0.75, (lx) => top + 0.16 + ((lx - 15) / 4) * (TP.PAVE_Y - top - 0.16)]
  ];
  for (const [name, x0, x1, z0, z1, h] of parts) {
    let n = 0;
    let worst = 0;
    for (let lx = x0; lx <= x1; lx += 0.5) for (let lz = z0; lz <= z1; lz += 0.5) {
      const [x, z] = toW(lx, lz);
      const over = T.getTerrainCoverHeight(x, z) - h(lx);
      if (over > TOL) { n++; worst = Math.max(worst, over); }
    }
    if (n) cinHits.push(`${name}: ${n} punten, tot ${worst.toFixed(2)} m te hoog`);
  }
}

// 3. losse voorwerpen: voet (beginpositie) tegen het terrein eronder
const sunk = new Map();
for (const d of D.destructibles) {
  const p = d.origPos;
  if (!p) continue;
  const ground = T.getTerrainCoverHeight(p.x, p.z);
  // een haag met een strakke bovenkant mag bewust onder de grond doorlopen: dan telt alleen of er genoeg boven uitsteekt
  const over = d.topY != null ? ground + 0.5 - d.topY : ground - p.y;
  if (over <= 0.08) continue;
  const label = d.label ?? d.mesh?.userData?.label ?? d.kind;
  if (!sunk.has(label)) sunk.set(label, []);
  sunk.get(label).push({ x: p.x, z: p.z, over });
}

console.log(`blokken met gras boven de stoep: ${blockHits.length}`);
blockHits.forEach((l) => console.log('  ' + l));
console.log(`bioscoop: ${cinHits.length ? cinHits.length + ' vlakken met gras erdoor' : 'in orde'}`);
cinHits.forEach((l) => console.log('  ' + l));
const total = [...sunk.values()].reduce((a, v) => a + v.length, 0);
console.log(`voorwerpen die meer dan 8 cm in de grond staan: ${total}`);
for (const [label, v] of sunk) {
  console.log(`  ${label}: ${v.length} (tot ${Math.max(...v.map((q) => q.over)).toFixed(2)} m)`);
  if (list) v.forEach((q) => console.log(`    (${q.x.toFixed(1)}, ${q.z.toFixed(1)}) ${q.over.toFixed(2)} m`));
}
process.exit(0);
