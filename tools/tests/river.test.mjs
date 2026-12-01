// Rivier-test: elke rivier is overal zo breed als bedoeld (gelijk aan beide kanten), de oever loopt glad en elke
// brug past bij het water eronder.
// Meet het zichtbare water op het gebakken terrein (audits/river.mjs); de monding, de samenvloeiing en bruggen niet.
import { measureRiver } from '../audits/river.mjs';
import { measureBridges, measureArches, measureSuspension } from '../audits/bridges.mjs';

const ms = await measureRiver();
const fails = [];
for (const m of ms) {
  const w = m.left + m.right;
  const nominal = m.hw * 2;
  if (w < nominal * 0.92 || w > nominal * 1.12) fails.push(`${m.river} #${m.i} (${m.x.toFixed(0)}, ${m.z.toFixed(0)}): breedte ${w.toFixed(1)} m (bedoeld ${nominal.toFixed(1)})`);
  if (Math.abs(m.left - m.right) > 1.0) fails.push(`${m.river} #${m.i}: water niet gelijk aan beide kanten (${m.left.toFixed(1)} / ${m.right.toFixed(1)})`);
  // het terreinraster is 2,15 m grof: een sprong tot ~0,3 m per kant is de rastermaat, meer is een echte rafel
  if ((m.jag ?? 0) > 0.8) fails.push(`${m.river} #${m.i}: oever springt ${m.jag.toFixed(2)} m`);
}
// bruggen passen bij de rivier: het water eronder plus 1,5-5 m aan elke kant (BRIDGE_BANK = 2,5 m)
for (const b of await measureBridges()) {
  if (b.type === 'suspension') continue; // hangbruggen: zie hieronder
  if (b.water <= 0) fails.push(`brug ${b.road} (${b.x.toFixed(0)}, ${b.z.toFixed(0)}): geen water eronder`);
  else if (b.before < 1.5 || b.after < 1.5) fails.push(`brug ${b.road} (${b.x.toFixed(0)}, ${b.z.toFixed(0)}): te kort (oever ${b.before.toFixed(1)} / ${b.after.toFixed(1)} m)`);
  else if (b.before > 5 || b.after > 5) fails.push(`brug ${b.road} (${b.x.toFixed(0)}, ${b.z.toFixed(0)}): te lang (oever ${b.before.toFixed(1)} / ${b.after.toFixed(1)} m)`);
}
// hangbruggen (de rode brug): torens op droog land, 0,5-4 m voorbij de waterlijn, al het water tussen de torens,
// zijoverspanningen 0,25-0,5 x de hoofdoverspanning
for (const b of await measureSuspension()) {
  const tag = `hangbrug ${b.road}`;
  if (b.towers.some((tw) => tw.ground < -0.1)) fails.push(`${tag}: toren in het water`);
  if (b.dryA < 0.5 || b.dryB < 0.5 || b.dryA > 4 || b.dryB > 4) fails.push(`${tag}: torens niet net voorbij de waterlijn (${b.dryA.toFixed(1)} / ${b.dryB.toFixed(1)} m)`);
  const r = b.side / b.main;
  if (r < 0.25 || r > 0.5) fails.push(`${tag}: zijoverspanning ${r.toFixed(2)} x de hoofdoverspanning`);
}
// de bogen van stenen bruggen zijn zichtbaar (minstens 85% van elke boog boven het terrein)
for (const b of await measureArches()) {
  b.arches.forEach((f, k) => { if (f < 0.85) fails.push(`brug ${b.name} (${b.x.toFixed(0)}, ${b.z.toFixed(0)}): boog ${k + 1} maar ${Math.round(f * 100)}% zichtbaar`); });
}
if (ms.length < 120) fails.push(`te weinig meetpunten (${ms.length})`);
console.log(`      ok rivieren gemeten op ${ms.length} punten`);
if (fails.length) {
  console.log(fails.slice(0, 30).join('\n'));
  process.exit(1);
}
process.exit(0);
