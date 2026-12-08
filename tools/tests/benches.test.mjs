// Bankjes en terrastafels staan op een goede plek (zie audits/bench-check.mjs): niet zwevend of weggezakt, geen te steile plek
// (een poot hooguit 30 cm langer), niet op een weg of in het water, niet in een gebouw, boom of lantaarn, niet tegen
// een ander los voorwerp, niets vast vlak voor de zitting en geen twee bankjes op elkaar.
import { loadGame, check, done } from '../headless.mjs';
import { benchFlags, tableFlags } from '../audits/bench-check.mjs';

globalThis.__PINEWOOD_NO_MERGE__ = true;
await loadGame();
const list = await benchFlags();
check(list.length >= 30, `bankjes op het eiland: ${list.length}`);
const bad = list.filter((b) => b.flags.length);
check(bad.length === 0, `bankjes met een probleem: ${bad.length}` + bad.slice(0, 8).map((b) => `\n    (${b.p.x.toFixed(1)}, ${b.p.z.toFixed(1)}) ${b.flags.join(', ')}`).join(''));
// terrasmeubels (cafétafeltjes, picknicktafels) staan op de vloer: niet zwevend, niet weggezakt in een terras
const tables = await tableFlags();
const badT = tables.filter((t) => t.flags.length);
check(tables.length >= 40 && badT.length === 0, `terrastafels: ${tables.length}, met een probleem: ${badT.length}` + badT.slice(0, 8).map((t) => `
    ${t.label} (${t.p.x.toFixed(1)}, ${t.p.z.toFixed(1)}) ${t.flags.join(', ')}`).join(''));
done();
