// Tekenopdrachten per beeld (ronde 1): op vijf vaste plekken mag het aantal zichtbare meshes (camera) en het aantal
// in de schaduw niet boven het maximum komen. De meting is audits/draw-sources.mjs (die ook per bron laat zien waar
// ze vandaan komen; met vast toeval, dus elke run hetzelfde). ~8% ruimte boven de meting.
// Het verkeer staat in de meting stil op zijn beginplek (anders hangt het van het toeval af of er een auto in beeld
// rijdt).
// Gaat er een omhoog door iets nieuws: eerst kijken of het samengevoegd, instanced of alleen van dichtbij kan.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, done } from '../headless.mjs';

// gemeten december 2026 (na ronde 1): Downtown 1440, bos 478, mall 1577, kustweg 354, boerderij 3737, schaduw 29
// (voor ronde 1: Downtown 2958, mall 2757, boerderij 8537, schaduw 34)
// boerderij: de koeien lopen met eigen vast toeval (places/farm.js, cowRand); in dit beeld staan er nu meer dicht
// bij de camera (~470 tekenopdrachten alleen voor de poten: elke poot ~7 delen met lijn). Kandidaat voor een eigen
// optimalisatieronde (koeienpoten samenvoegen); tot dan 3100.
// Sinds de uitbreiding (december 2026) telt de grens alleen de vaste wereld: dieren en voertuigen staan op een
// willekeurige plek en schoven bij elke wijziging (een kudde net wel of niet in beeld; tot ~800 tekenopdrachten bij
// de mall). Ze staan apart in de meting ("dieren, voertuigen en deeltjes"; ook stof en rook uit core/effects.js en
// de koeien van Sunny Acres, herkend aan hun poten). Gemeten na de wegen en het bos van de uitbreiding: Downtown 653,
// bos 195, mall 582, kustweg 243, boerderij 1465 (zonder koeien). Paaltjes, losse bomen en struiken staan op een vaste
// maar 'willekeurige' plek die verschuift als er elders iets aan de wereld verandert (~±10 bij het motel); grens
// ~5-8% erboven.
// Het onderstation en het elektriciteitsnet (december 2026) staan in het bosbeeld: bos 209 -> 225 (eigen materialen
// van het onderstation, palen en borden); grens 240.
const MAX = { Downtown: 690, 'bos (berg)': 240, mall: 615, 'kustweg (motel)': 260, boerderij: 1580 };
const MAX_SHADOW = 60;

const dir = path.dirname(fileURLToPath(import.meta.url));
const out = execFileSync(process.execPath, [path.join(dir, '..', 'audits', 'draw-sources.mjs'), '--top=0'], { encoding: 'utf-8', maxBuffer: 1 << 24 });
const rows = [...out.matchAll(/^(.+?): (\d+) tekenopdrachten .*\+ schaduw (\d+)/gm)];
check(rows.length === Object.keys(MAX).length, `alle ${Object.keys(MAX).length} plekken gemeten (${rows.length})`);
for (const [, name, calls, shadow] of rows) {
  check(Number(calls) <= MAX[name], `${name}: ${calls} tekenopdrachten (max ${MAX[name]})`);
  check(Number(shadow) <= MAX_SHADOW, `${name}: ${shadow} in de schaduw (max ${MAX_SHADOW})`);
}
done();
