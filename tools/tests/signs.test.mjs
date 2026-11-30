// Tekst op borden (regels in js/core/sign-text.js en ARCHITECTURE.md):
// - alle tekst op een canvas gaat via fitText/fitLines (geen losse fillText met een vaste lettergrootte)
// - elke tekst past in zijn vak, staat niet uitgerekt (canvas in de verhouding van het bord)
// - namen en tweede regels zijn groot genoeg om vanaf de camera te lezen
import fs from 'fs';
import path from 'path';
import { check, done, JS_DIR, mod } from '../headless.mjs';
import { signReport } from '../audits/sign-text.mjs';

// 1. geen losse tekst buiten de bordfuncties (de minikaart is een schermlaag, geen bord in de wereld)
const ALLOWED = ['core/sign-text.js', 'core/minimap.js'];
const raw = [];
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((d) => {
  const p = path.join(dir, d.name);
  if (d.isDirectory()) return walk(p);
  if (!d.name.endsWith('.js')) return;
  const rel = path.relative(JS_DIR, p).replace(/\\/g, '/');
  if (ALLOWED.includes(rel)) return;
  fs.readFileSync(p, 'utf-8').split('\n').forEach((l, i) => { if (/\.(fillText|strokeText)\s*\(/.test(l)) raw.push(`${rel}:${i + 1}`); });
});
walk(JS_DIR);
check(raw.length === 0, `alle tekst via fitText/fitLines${raw.length ? ' (los: ' + raw.join(', ') + ')' : ''}`);

// 2. per tekst in de wereld: past, niet uitgerekt, groot genoeg
const { rows } = await signReport();
const inWorld = rows.filter((r) => r.capM !== undefined);
check(inWorld.length > 60, `bordteksten gevonden in de wereld (${inWorld.length})`);
const noFit = rows.filter((r) => !r.fits);
check(noFit.length === 0, `alle teksten passen${noFit.length ? ': ' + noFit.map((r) => r.text).join(', ') : ''}`);
const stretched = inWorld.filter((r) => r.stretch < 0.85 || r.stretch > 1.18);
check(stretched.length === 0, `geen uitgerekte tekst${stretched.length ? ': ' + [...new Set(stretched.map((r) => `${r.text} (${r.stretch.toFixed(2)}, ${r.site})`))].join(', ') : ''}`);
const small = inWorld.filter((r) => r.capM < r.min);
check(small.length === 0, `alle namen en tweede regels leesbaar${small.length ? ': ' + [...new Set(small.map((r) => `${r.text} (${r.capM.toFixed(2)} m, ${r.site})`))].join(', ') : ''}`);
// 3. elke wegwijzer heeft een soort, en de kleur volgt de soort (groen route, bruin uitje, blauw voorziening)
const Sc = await mod('scenery');
const kinds = Object.keys(Sc.ROAD_SIGN_KINDS);
check(Sc.roadSigns.length > 20 && Sc.roadSigns.every((s) => kinds.includes(s.kind)), `alle ${Sc.roadSigns.length} wegwijzers hebben een soort (${kinds.join(', ')})`);
// 4. elke wegwijzer staat op vaste afstand van de weg, op een vrije plek (geen hek, gebouw, oprit of andere weg)
const stuck = Sc.roadSigns.filter((s) => !Number.isFinite(s.shifted));
check(stuck.length === 0, `alle wegwijzers vrij geplaatst${stuck.length ? ' (geen plek voor: ' + stuck.map((s) => s.lines[0]).join(', ') + ')' : ''}`);
done();
