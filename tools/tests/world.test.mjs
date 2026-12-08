// Wegen, kruispunten, percelen, bruggen en geparkeerde auto's.
import { loadGame, mod, check, done } from '../headless.mjs';

await loadGame();
const R = await mod('roads');
const T = await mod('terrain');
const DS = await mod('drive-surface');
const W = await mod('water-lots');
const V = await mod('vehicles');

// wegen: geen trappen in de weghoogte, niet nat, geen terrein door het asfalt
for (const net of R.allRoadNetworks) {
  let maxJump = 0, wet = 0, poke = 0, offRoad = 0, prevH = null;
  for (const s of net.samples) {
    const st = DS.getDriveHeightAndWaterState(s.x, s.z, s.y + 0.1);
    if (!st.onAsphalt) offRoad++;
    if (st.inDeepWater || st.inShallowWater) wet++;
    if (prevH !== null) maxJump = Math.max(maxJump, Math.abs(st.height - prevH));
    prevH = st.height;
    const th = T.getTerrainHeight(s.x, s.z);
    if (th > s.y + 0.02 && !s.onBridge) poke++;
    if (s.onBridge && th > s.y - 0.5) poke++;
  }
  check(maxJump <= 0.5 && !wet && poke <= 3 && !offRoad, `weg ${net.id}: sprong ${maxJump.toFixed(2)} m, nat ${wet}, terrein door asfalt ${poke}, naast asfalt ${offRoad}`);
}
// kruispunten vlak
let badJ = 0;
for (const it of R.INTERSECTIONS) {
  let maxDy = 0;
  for (const net of R.allRoadNetworks) for (const s of net.samples) if (Math.hypot(s.x - it.x, s.z - it.z) < it.r * 0.8) maxDy = Math.max(maxDy, Math.abs(s.y - it.y));
  if (maxDy > 0.25) badJ++;
}
check(badJ === 0, `kruispunten vlak (${R.INTERSECTIONS.length}, afwijkend ${badJ})`);
// percelen vlak en droog
let badLots = 0;
for (const lot of W.ruralLots) {
  if (lot.type === 'farm' || lot.type === 'store') continue;
  const hs = [];
  for (let a = 0; a < 8; a++) hs.push(T.getTerrainHeight(lot.x + Math.cos(a) * 4, lot.z + Math.sin(a) * 4));
  if (Math.max(...hs) - Math.min(...hs) > 0.6 || Math.min(...hs) < 0.2) badLots++;
}
check(badLots === 0, `percelen vlak en droog (afwijkend ${badLots})`);
// onder een brug over water zonder ijs: de echte bodem (geen nepbodem net onder het water)
let fake = 0, bridgeWater = 0;
for (const net of R.allRoadNetworks) for (const s of net.samples) {
  if (!s.onBridge || T.getTerrainHeight(s.x, s.z) > R.WATER_LEVEL - 1.0) continue;
  bridgeWater++;
  const st = DS.getDriveHeightAndWaterState(s.x, s.z, R.WATER_LEVEL - 0.1);
  if (st.height > T.getTerrainHeight(s.x, s.z) + 0.05) fake++;
}
check(fake === 0, `onder bruggen over water geldt de echte bodem (${bridgeWater} punten, nepbodem ${fake})`);
// geen geparkeerde auto's op de rijbaan
const onRoad = V.parkedCars.filter((p) => R.getClosestNetworkRoad(p.root.position.x, p.root.position.z).marginDist < 0.6);
check(onRoad.length === 0, `geen geparkeerde auto's op de rijbaan${onRoad.length ? ': ' + onRoad.map((p) => p.name).join(', ') : ''}`);
// brandkranen bij de grotere publieke plekken: elke plek heeft er een, in de berm (niet op het asfalt of de inrit)
{
  const SH = await mod('site-hydrants');
  const WL = await mod('water-lots');
  const RD = await mod('roads');
  const sites = SH.HYDRANT_SITES.filter((t) => WL.ruralLots.some((l) => l.type === t && !l.noDriveway));
  const missing = sites.filter((t) => !SH.siteHydrants.some((p) => p.type === t));
  const onRoad = SH.siteHydrants.filter((p) => RD.getClosestNetworkRoad(p.x, p.z).marginDist < 1.2);
  check(missing.length === 0 && onRoad.length === 0, `${SH.siteHydrants.length} brandkranen bij ${sites.length} publieke plekken, allemaal in de berm${missing.length ? ' (ontbreekt: ' + missing.join(', ') + ')' : ''}`);
}
done();
