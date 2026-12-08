// Schaal-test: gebouwen en voorwerpen houden de maatstaf aan (js/core/scale.js, CLAUDE.md "Schaal").
// - elk gebouw dat zich aanmeldt (declareScale) valt binnen de marge, of heeft een 'legacy'-reden voor de herstelronde
// - het aantal uitzonderingen mag alleen dalen (LEGACY_MAX en OBJECT_LEGACY worden kleiner in de herstelronde; een
//   nieuw gebouw of voorwerp mag er nooit bij)
// - straatmeubilair heeft de hoogte uit OBJECTS
import { loadGame, check, done, mod } from '../headless.mjs';

globalThis.__PINEWOOD_NO_MERGE__ = true; // losse onderdelen meten (zie ARCHITECTURE.md)
await loadGame();
const THREE = await import('three');
const S = await mod('scene-setup');
const SC = await mod('scale');
const D = await mod('demolition');

// --- gebouwen ---
const LEGACY_MAX = 0; // nog te beslissen afwijkingen (CLAUDE.md, Schaal); mag alleen dalen
// afgesproken uitzonderingen (exception) per maat; een nieuwe uitzondering eerst met de eigenaar afspreken en hier bijzetten
const EXCEPTIONS_MAX = 6;
const declared = [];
S.scene.traverse((o) => { if (o.userData && o.userData.scale) declared.push(o); });
let legacy = 0;
const bad = [];
for (const g of declared) {
  const dev = SC.scaleDeviations(g.userData.scale);
  if (g.userData.scale.legacy) { legacy++; if (dev.length) console.log(`      (besluit volgt) ${g.userData.scale.kind} @${g.position.x.toFixed(0)},${g.position.z.toFixed(0)}: ${dev.join(', ')}`); continue; }
  if (dev.length) bad.push(`${g.userData.scale.kind} @${g.position.x.toFixed(0)},${g.position.z.toFixed(0)}: ${dev.join(', ')}`);
}
check(declared.length >= 52, `gebouwen aangemeld bij de maatstaf: ${declared.length}`);
for (const b of bad) console.log('      afwijking: ' + b);
check(bad.length === 0, `aangemelde gebouwen binnen de norm (${bad.length} afwijkingen)`);
let exceptions = 0;
for (const g of declared) for (const [k, why] of Object.entries(g.userData.scale.exception || {})) { exceptions++; console.log(`      uitzondering: ${g.userData.scale.kind} ${k}: ${why}`); }
check(exceptions <= EXCEPTIONS_MAX, `afgesproken uitzonderingen ${exceptions}, hooguit ${EXCEPTIONS_MAX}`);
check(legacy <= LEGACY_MAX, `uitzonderingen (legacy) ${legacy}, hooguit ${LEGACY_MAX}`);

// --- straatmeubilair (hoogte) ---
// nog af te werken in de herstelronde (zie CLAUDE.md, "Herstelronde schaal"): alleen deze mogen nog afwijken
const OBJECT_LEGACY = new Set();
// per label de toegestane soorten (bijv. straatlantaarn, parkeerlamp en padlampje dragen hetzelfde label)
const O = SC.OBJECTS;
const LABELS = { 'Street lamp': [O.streetLamp, O.parkingLamp, O.pathLamp], Bench: [O.bench, O.benchNoBack], 'Trash can': [O.trashBin], Mailbox: [O.mailbox], 'Fire hydrant': [O.hydrant] };
const box = new THREE.Box3();
const sz = new THREE.Vector3();
const seen = new Map();
for (const d of D.destructibles) {
  if (!d.mesh || d.instRefs || !(d.label in LABELS)) continue;
  box.setFromObject(d.mesh).getSize(sz);
  if (!seen.has(d.label)) seen.set(d.label, []);
  // een bankje op een helling heeft langere poten aan de lage kant (legDrop, hooguit 0,3 m): de maat telt vanaf de hoge kant
  seen.get(d.label).push(sz.y - (d.mesh.userData.legDrop || 0));
}
for (const [label, hs] of seen) {
  const refs = LABELS[label];
  const ref = refs.join(' / ');
  const off = hs.filter((h) => refs.every((r) => Math.abs(h - r) / r > SC.TOLERANCE));
  if (OBJECT_LEGACY.has(label)) { console.log(`      (herstelronde) ${label}: ${off.length} van ${hs.length} wijken af van ${ref} m`); continue; }
  check(off.length === 0, `${label}: ${hs.length} stuks op ${ref} m (${off.length} wijken af${off.length ? ', bijv. ' + off[0].toFixed(2) + ' m' : ''})`);
}
done();
