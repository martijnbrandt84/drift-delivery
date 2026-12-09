// Downtown Pinewood: het stratenplan (world/town-plan.js) en de inrichting houden zich aan de regels.
// - blokken sluiten precies aan op de stoeprand (rand van het asfalt) en overlappen elkaar en de straten niet
// - stoepen lopen rond elk blok door (elk blok heeft aan elke straatkant stoep)
// - gebouwen staan op hun kavel (binnen de stoep), nooit op de stoep of de straat
// - lantaarns staan op de stoep, nooit op het asfalt, niet te dicht op elkaar, en elk blok heeft er op elke hoek één
// - de stoep ligt op PAVE_Y en je rijdt er overal op die hoogte
// - er komt nergens gras door de stoep (keermuur waar het land erachter hoger ligt)
// - buren in een gevelrij verschillen in kleur en kop; geen pand hoger dan 4 lagen
import { loadGame, mod, check, done } from '../headless.mjs';

await loadGame();
const TP = await mod('town-plan');
const R = await mod('roads');
const DS = await mod('drive-surface');
const D = await mod('demolition');
const DT = await mod('downtown');

const streets = TP.TOWN_STREETS;
const onStreet = (x, z, pad = 0) => streets.some((s) => {
  const def = R.townStreetDefs.find((d) => d.id === s.id);
  const a = def.curve.v1;
  const b = def.curve.v2;
  if (s.axis === 'z') return Math.abs(x - s.x) < s.hw - pad && z > Math.min(a.z, b.z) && z < Math.max(a.z, b.z);
  return Math.abs(z - s.z) < s.hw - pad && x > Math.min(a.x, b.x) && x < Math.max(a.x, b.x);
});

// 1. blokken raken het asfalt niet en elkaar niet (op een rooster binnen elk blok)
let blockOnStreet = 0;
let blockOverlap = 0;
for (const b of TP.TOWN_BLOCKS) {
  const xs = b.poly.map((p) => p[0]);
  const zs = b.poly.map((p) => p[1]);
  for (let x = Math.min(...xs) + 0.05; x < Math.max(...xs); x += 0.5) {
    for (let z = Math.min(...zs) + 0.05; z < Math.max(...zs); z += 0.5) {
      if (!TP.pointInPoly(x, z, b.poly)) continue;
      if (onStreet(x, z, 0.06)) blockOnStreet++;
      if (TP.TOWN_BLOCKS.some((o) => o !== b && TP.pointInPoly(x, z, o.poly))) blockOverlap++;
    }
  }
}
check(blockOnStreet === 0 && blockOverlap === 0, `blokken naast het asfalt en los van elkaar (op straat ${blockOnStreet}, overlap ${blockOverlap})`);

// 2. blokranden langs een straat liggen precies op de stoeprand (geen gras- of asfaltstrook ertussen)
let gaps = 0;
let edgesChecked = 0;
for (const b of TP.TOWN_BLOCKS) {
  b.poly.forEach((p, i) => {
    const q = b.poly[(i + 1) % b.poly.length];
    if (p[0] !== q[0] && p[1] !== q[1]) return; // schuine rand (bioscoop)
    const mx = (p[0] + q[0]) / 2;
    const mz = (p[1] + q[1]) / 2;
    const vertical = p[0] === q[0];
    // de straat die evenwijdig aan deze rand loopt en binnen 10 m ligt
    const s = streets.find((st) => (vertical ? st.axis === 'z' && Math.abs(Math.abs(st.x - mx) - st.hw) < 6 : st.axis === 'x' && Math.abs(Math.abs(st.z - mz) - st.hw) < 6) && onStreet(vertical ? st.x : mx, vertical ? mz : st.z));
    if (!s) return;
    edgesChecked++;
    const dist = vertical ? Math.abs(s.x - mx) : Math.abs(s.z - mz);
    if (dist - s.hw > 2) { edgesChecked--; return; } // binnenrand van een stoepstrook (de straat ligt aan de overkant)
    if (Math.abs(dist - s.hw) > 0.01) gaps++;
  });
}
check(gaps === 0 && edgesChecked >= 16, `blokranden op de stoeprand (${edgesChecked} randen, afwijkend ${gaps})`);

// 3. rijhoogte: overal op een blok PAVE_Y
let wrongH = 0;
for (const b of TP.TOWN_BLOCKS) {
  const L = DT.insetPoly(b.poly, 0.6);
  L.forEach(([x, z]) => {
    const h = DS.getDriveHeightAndWaterState(x, z).height;
    if (Math.abs(h - TP.PAVE_Y) > 0.05) wrongH++;
  });
}
check(wrongH === 0, `stoep en kavels op stoephoogte (afwijkend ${wrongH})`);

// 4. gebouwen (botsranden in het dorp) op de kavels: niet op de stoep of de straat
let buildingOut = 0;
const inLot = (x, z) => TP.TOWN_BLOCKS.some((b) => TP.pointInPoly(x, z, DT.insetPoly(b.poly, TP.WALK - 0.05)));
for (const c of D.hardColliders) {
  if (c.r < 2.5) continue; // alleen gebouwen (palen, bomen en hekken zijn klein)
  if (!TP.townBlockAt(c.x, c.z)) continue;
  if (!inLot(c.x, c.z) || onStreet(c.x, c.z, -c.r * 0.3)) buildingOut++;
}
check(buildingOut === 0, `gebouwen op hun kavel (buiten de kavel ${buildingOut})`);

// 5. lantaarns op de stoep: niet op het asfalt, niet te dicht op elkaar, op elke hoek van elk blok
const lamps = D.destructibles.filter((d) => d.label === 'Street lamp' && TP.townBlockAt(d.x, d.z));
let lampOnRoad = 0;
let lampClose = 0;
lamps.forEach((l, i) => {
  if (onStreet(l.x, l.z, -0.3)) lampOnRoad++;
  if (lamps.some((o, j) => j !== i && Math.hypot(o.x - l.x, o.z - l.z) < 2.0)) lampClose++;
});
let cornersWithout = 0;
for (const b of TP.TOWN_BLOCKS) {
  if (b.kind === 'walk') continue; // stoep langs het park: lantaarns alleen langs de straatkant
  b.poly.forEach(([x, z]) => {
    // een hoek met een verkeerslicht: de mast draagt de lamp
    if (!lamps.some((l) => Math.hypot(l.x - x, l.z - z) < 2.0) && !TP.signalMastSpots().some((m) => Math.hypot(m.x - x, m.z - z) < 2.0)) cornersWithout++;
  });
}
check(lamps.length >= 28 && !lampOnRoad && !lampClose && cornersWithout <= 2, `lantaarns: ${lamps.length}, op asfalt ${lampOnRoad}, te dicht ${lampClose}, hoeken zonder ${cornersWithout}`);

// 6. variatieregel in de gevelrijen: buren verschillen in kleur en kop
let same = 0;
let pairs = 0;
for (const row of DT.facadeRows) {
  for (let i = 1; i < row.looks.length; i++) {
    const a = row.looks[i - 1];
    const b = row.looks[i];
    pairs++;
    if (a.wall === b.wall || a.top === b.top) same++;
  }
}
check(pairs >= 12 && same === 0, `variatie in de gevelrijen: ${pairs} buren, te gelijk in kleur of kop ${same}`);
// 7. hoogte (herziening december 2026): geen pand in Downtown hoger dan 4 lagen (de brouwerij is een hal met een
//    schoorsteen, het stadhuis heeft een koepel); de camera-test (camera.test.mjs) bewaakt de lage hoeken
const S = await mod('scene-setup');
let tooHigh = 0;
let declared = 0;
S.scene.children.forEach((o) => {
  const s = o.userData.scale;
  if (!s || !TP.townBlockAt(o.position.x, o.position.z)) return;
  declared++;
  if (s.floors > 4) tooHigh++;
});
check(declared >= 35 && tooHigh === 0, `hooguit 4 lagen (${declared} panden, te hoog ${tooHigh})`);
// 7b. niet alles baksteen en niet op elke hoek een afgeschuind pand (ronde 5, december 2026): hooguit 60% van de
//     gevels in baksteen (de rest planken, pleister of steen); per blok hooguit één afgeschuind hoekpand
let looks = 0;
let brick = 0;
const chamfers = new Map();
S.scene.children.forEach((o) => {
  const l = o.userData.look;
  const b = l && TP.townBlockAt(o.position.x, o.position.z);
  if (!b) return;
  looks++;
  if ((l.material ?? 'brick') === 'brick') brick++;
  if (l.corner === 'chamfer') chamfers.set(b.id, (chamfers.get(b.id) || 0) + 1);
});
const manyChamfers = [...chamfers.values()].filter((n) => n > 1).length;
// 7c. straatelementen zijn omver te rijden (ronde 5): op de stoepen van de blokken geen kleine vaste botsrand
//     (bomen, bankjes, plantenbakken, fietsenrekken, krantenbakken, brievenbus, lantaarns zijn los); alleen de
//     afgesproken uitzonderingen staan vast (fixed)
const D7 = await mod('demolition');
const fixedOnWalk = D7.hardColliders.filter((c) => c.r < 1.2 && !c.fixed && ['shops', 'business', 'homes', 'mixed'].includes(TP.townBlockAt(c.x, c.z)?.kind)).length;
const dressed = D7.destructibles.filter((d) => ['Town tree', 'News box', 'Bike rack', 'Bicycle', 'Collection box', 'Flower pot'].includes(d.label) && TP.townBlockAt(d.x, d.z)).length;
check(fixedOnWalk === 0 && dressed >= 50, `straatelementen los: ${dressed} aangekleed, vast op de stoep ${fixedOnWalk}`);
check(looks >= 35 && brick / looks <= 0.6 && manyChamfers === 0, `gevels: ${brick} van ${looks} baksteen (hooguit 60%), blokken met meer dan één afgeschuinde hoek ${manyChamfers}`);
// 8. geen gras door de stoep: het getekende terrein komt nergens in een blok boven de bestrating (ook niet waar een
//    hogere weg erachter ligt: daar staat een keermuur), en lantaarns staan niet in de grond
const T = await mod('terrain');
let grassThrough = 0;
for (const b of TP.TOWN_BLOCKS) {
  const xs = b.poly.map((p) => p[0]);
  const zs = b.poly.map((p) => p[1]);
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.5) {
    for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.5) {
      if (TP.townBlockDist(b.poly, x, z) === 0 && T.getTerrainCoverHeight(x, z) > TP.PAVE_Y + 0.01) grassThrough++;
    }
  }
}
const lampSunk = lamps.filter((l) => T.getTerrainCoverHeight(l.origPos.x, l.origPos.z) > l.origPos.y + 0.05).length;
check(grassThrough === 0 && lampSunk === 0, `geen gras door de stoep (punten ${grassThrough}), lantaarns niet in de grond (${lampSunk})`);

// brandkranen: twee per blok (op tegenover elkaar liggende hoeken); eerder werden ze allemaal overgeslagen
{
  const hy = D.destructibles.filter((d) => d.label === 'Fire hydrant');
  const blocks = TP.TOWN_BLOCKS.filter((b) => b.kind !== 'plaza' && b.kind !== 'walk');
  const short = blocks.filter((b) => {
    const xs = b.poly.map((p) => p[0]);
    const zs = b.poly.map((p) => p[1]);
    return hy.filter((d) => d.mesh.position.x > Math.min(...xs) - 1 && d.mesh.position.x < Math.max(...xs) + 1 && d.mesh.position.z > Math.min(...zs) - 1 && d.mesh.position.z < Math.max(...zs) + 1).length < 2;
  });
  check(short.length === 0, `${hy.length} brandkranen, elk blok minstens twee${short.length ? ' (te weinig: ' + short.map((b) => b.id).join(', ') + ')' : ''}`);
}
done();
