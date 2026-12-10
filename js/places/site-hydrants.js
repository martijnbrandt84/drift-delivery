// =========================================================
// BRANDKRANEN BUITEN DOWNTOWN: alleen waar in het echt een waterleiding ligt, bij de grotere publieke plekken
// (mall, school, Sheriff's Office, bioscoop, motel, Pine Burger, tuincentrum, vliegveld, lodge); niet langs de
// landwegen, bij boerderijen, woonhuizen, de zagerij of de Lobster Shack. Eén per plek naast de inrit (de mall twee,
// aan elke kant één), in de berm op ~2 m van het asfalt, vrij van alles (buildObstacleIndex, world/scenery.js).
// In Downtown staan ze op de blokhoeken (downtown.js). Het model: createHydrant (downtown-kit.js).
// Aangeroepen vanuit main.js na de wegwijzers, zodat ook die vrij blijven.
// =========================================================
import { createHydrant } from './downtown-kit.js';
import { clearPaths } from './town-kit.js';
import { buildObstacleIndex } from '../world/scenery.js';
import { ruralLots } from '../world/water-lots.js';
import { getClosestNetworkRoad, WATER_LEVEL } from '../world/roads.js';
import { getTerrainHeight } from '../world/terrain.js';
import { drivewayHalfWidth } from '../world/water-lots.js';

export const HYDRANT_SITES = ['gas', 'hospital', 'store', 'school', 'police', 'cinema', 'motel', 'diner', 'garden', 'airfield', 'lodge'];
const GAP = 2.0; // van de rand van het asfalt tot de brandkraan
export const siteHydrants = []; // { type, x, z } (voor de test)

export function placeSiteHydrants() {
  const idx = buildObstacleIndex();
  const free = (x, z) => {
    const y = getTerrainHeight(x, z);
    if (y < WATER_LEVEL + 0.15) return false;
    // vlak genoeg (een brandkraan staat recht)
    let lo = y;
    let hi = y;
    for (const [dx, dz] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) {
      const h = getTerrainHeight(x + dx, z + dz);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    if (hi - lo > 0.3) return false;
    if (idx.onRoadOrDriveway(x, z, GAP - 0.6, 1.8)) return false;
    const near = idx.near(x, z, 1.2);
    for (const [dx, dz] of [[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]]) {
      for (const h of [0.3, 0.75]) if (idx.hits(x + dx, y + h, z + dz, near)) return false;
    }
    return siteHydrants.every((p) => Math.hypot(p.x - x, p.z - z) > 4);
  };
  // de plek op GAP van het asfalt, aan de kant van het perceel
  const snap = (x, z) => {
    const rs = getClosestNetworkRoad(x, z);
    if (!rs.sample) return null;
    const s = rs.sample;
    const l = Math.hypot(x - s.x, z - s.z) || 1;
    const d = s.halfWidth + GAP;
    return { x: s.x + ((x - s.x) / l) * d, z: s.z + ((z - s.z) / l) * d };
  };
  for (const lot of ruralLots) {
    if (!HYDRANT_SITES.includes(lot.type) || lot.noDriveway) continue;
    const c = Math.cos(lot.yaw);
    const s = Math.sin(lot.yaw);
    const lx = lot.drivewayLX ?? 0;
    // inrit bij de weg (lokaal: x langs de weg, z naar de weg), een stukje het perceel in
    const rx = lot.roadX + c * lx;
    const rz = lot.roadZ - s * lx;
    const inX = lot.x - lot.roadX;
    const inZ = lot.z - lot.roadZ;
    const il = Math.hypot(inX, inZ) || 1;
    const hw = drivewayHalfWidth(lot.type);
    const want = lot.type === 'store' ? 2 : 1;
    let placed = 0;
    for (const side of [1, -1]) {
      if (placed >= want) break;
      for (const off of [2.6, 3.4, 4.4, 5.6, 7, 9, 11]) {
        const px = rx + (inX / il) * 6 + c * side * (hw + off);
        const pz = rz + (inZ / il) * 6 - s * side * (hw + off);
        const p = snap(px, pz);
        if (!p || !free(p.x, p.z)) continue;
        createHydrant(p.x, p.z, getTerrainHeight(p.x, p.z));
        clearPaths.push({ x: p.x, z: p.z, r: 1.2 }); // geen wild bos of keien op de brandkraan
        siteHydrants.push({ type: lot.type, x: p.x, z: p.z });
        placed++;
        break;
      }
    }
  }
}
