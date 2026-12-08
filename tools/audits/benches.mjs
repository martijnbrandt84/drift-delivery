// Audit: staan de bankjes op een goede plek? Voor elk bankje op het eiland (alle losse voorwerpen met het label
// Bench) kijken we naar:
//   zweeft / zakt   de poten tegen de vloer eronder (bestrating, plankier of terrein), meer dan 6 cm verschil
//   scheef          een poot moet meer dan 30 cm langer om het bankje recht te zetten (te steile plek)
//   weg / water     op het asfalt van een weg of in het water
//   in iets         het midden in een vaste botsrand (gebouw, paal) of tegen een boom of lantaarn aan
//   muur ervoor     binnen 1,2 m vóór de zitting staat iets vasts (muur, haag, paal)
//   kijkt naar muur op ooghoogte binnen 5 m een gevel of muur recht voor je (geparkeerde auto's tellen niet mee)
//   dubbel          een ander bankje binnen 1,2 m
// node audits/benches.mjs [--alles]
import fs from 'fs';
import { loadGame, mod } from '../headless.mjs';
import { benchFlags, tableFlags } from './bench-check.mjs';

await loadGame();
const all = process.argv.includes('--alles');
const list = await benchFlags();
const counts = {};
list.forEach((b) => b.flags.forEach((f) => { const k = f.split(' ')[0]; counts[k] = (counts[k] || 0) + 1; }));
const bad = list.filter((b) => b.flags.length);
const tl = await tableFlags();
const tbad = tl.filter((t) => t.flags.length);
const out = [`terrastafels: ${tl.length}, met een probleem: ${tbad.length}`, ...tbad.map((t) => `  ${t.label} (${t.p.x.toFixed(1)}, ${t.p.z.toFixed(1)}) ${t.flags.join(', ')}`), `bankjes: ${list.length}, met een probleem: ${bad.length}`];
out.push('  ' + Object.entries(counts).map(([k, n]) => `${k} ${n}`).join(', '));
for (const b of bad.slice(0, all ? 999 : 60)) out.push(`  (${b.p.x.toFixed(1)}, ${b.p.z.toFixed(1)}) y ${b.p.y.toFixed(2)}  ${b.flags.join(', ')}`);
fs.writeSync(1, out.join('\n') + '\n');
process.exit(0);
