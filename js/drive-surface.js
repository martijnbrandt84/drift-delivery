import * as THREE from 'three';
import { TOWN_ELEV, WATER_LEVEL, MAX_WADING_TERRAIN_Y, getClosestNetworkRoad, allRoadNetworks } from './roads.js';
import { driveways } from './water-lots.js';
import { getTerrainHeight } from './terrain.js';

// =========================================================
// SUPERSNELLE GEBAKKEN RIJHOOGTE FUNCTIE (O(1) TIJDENS GAMEPLAY!)
// =========================================================
// Weghoogte doorlopend tussen twee meetpunten van de weg (de punten liggen ~1,2 m uit elkaar; met alleen het
// dichtstbijzijnde punt hobbelt de auto in kleine trapjes, ook op een bijna vlakke weg)
let sampleIndex = null;
function roadHeightAt(rs, x, z) {
  if (!sampleIndex) {
    sampleIndex = new Map();
    allRoadNetworks.forEach((net) => net.samples.forEach((s, i) => sampleIndex.set(s, { arr: net.samples, i })));
  }
  const ref = sampleIndex.get(rs);
  if (!ref) return rs.y;
  const along = (x - rs.x) * rs.tx + (z - rs.z) * rs.tz;
  const o = ref.arr[ref.i + (along >= 0 ? 1 : -1)];
  if (!o) return rs.y;
  const run = (o.x - rs.x) * rs.tx + (o.z - rs.z) * rs.tz;
  if (Math.abs(run) < 0.05) return rs.y;
  return rs.y + (o.y - rs.y) * THREE.MathUtils.clamp(along / run, 0, 1);
}

function computeExactDriveSurface(x, z, currentY = null) {
  const { sample: rs, marginDist } = getClosestNetworkRoad(x, z);
  const terrH = getTerrainHeight(x, z);

  const effectiveRoadY = rs ? roadHeightAt(rs, x, z) : 0;
  const onAnyBridge = Boolean(rs && rs.onBridge);

  if (rs && marginDist <= 0.45) {
    // Alleen op grond/water blijven als de auto al duidelijk onder de brug zit (bijv. in water of laag in de vallei)
    // (op het ijs of in het water telt de vrije ruimte vanaf het water, niet vanaf de bodem)
    const under = Math.max(terrH, WATER_LEVEL - 0.12);
    if (onAnyBridge && currentY !== null && currentY < effectiveRoadY - 1.2 && effectiveRoadY - under > 1.35) {
      // de echte bodem: in het water gelden dezelfde regels als naast de brug (diep water), in de winter het ijs
      return { height: terrH, onAsphalt: false };
    }
    return { height: effectiveRoadY + 0.10, onAsphalt: true };
  }

  const inWestBlock = x > -23.7 && x < -4.3 && z > 84.9 && z < 107.7;
  const inEastBlock = x > 4.3 && x < 23.7 && z > 84.9 && z < 107.7;
  if (inWestBlock || inEastBlock) {
    return { height: TOWN_ELEV + 0.16, onAsphalt: true };
  }

  // Opritten liggen op het terrein (dat langs de oprit glad is gemaakt): je rijdt dus gewoon over het terrein
  let onDrvAsphalt = false;
  for (const d of driveways) {
    if (!d.asphalt) continue;
    const l2 = (d.x2 - d.x1) ** 2 + (d.z2 - d.z1) ** 2;
    if (l2 > 0) {
      const proj = THREE.MathUtils.clamp(((x - d.x1) * (d.x2 - d.x1) + (z - d.z1) * (d.z2 - d.z1)) / l2, 0, 1);
      const px = d.x1 + proj * (d.x2 - d.x1);
      const pz = d.z1 + proj * (d.z2 - d.z1);
      if (Math.hypot(x - px, z - pz) <= d.halfWidth) { onDrvAsphalt = true; break; }
    }
  }

  if (rs && !onAnyBridge && marginDist <= 2.4) {
    const t = (marginDist - 0.45) / 1.95;
    return { height: THREE.MathUtils.lerp(effectiveRoadY + 0.10, terrH, t), onAsphalt: onDrvAsphalt };
  }

  return { height: terrH, onAsphalt: onDrvAsphalt };
}

// Berijdbare plankieren/pieren (bijv. de pier bij de camping): { x1, z1, x2, z2, halfWidth, y }
export const walkways = [];

// Winter: bevroren meren/rivieren worden een glad rijoppervlak (ingevuld door christmas.js)
export const iceState = { frozen: false, surfaceY: WATER_LEVEL + 0.05, isIce: () => false };

export function getDriveHeightAndWaterState(x, z, currentY = null) {
  for (let i = 0; i < walkways.length; i++) {
    const w = walkways[i];
    const lx = w.x2 - w.x1;
    const lz = w.z2 - w.z1;
    const l2 = lx * lx + lz * lz;
    const t = ((x - w.x1) * lx + (z - w.z1) * lz) / l2;
    if (t < 0 || t > 1) continue;
    if (Math.hypot(x - (w.x1 + lx * t), z - (w.z1 + lz * t)) <= w.halfWidth) {
      return { height: w.y + 0.1, onAsphalt: false, inShallowWater: false, inDeepWater: false, waterDepth: 0 };
    }
  }
  const surf = computeExactDriveSurface(x, z, currentY);
  if (iceState.frozen && !surf.onAsphalt && surf.height < iceState.surfaceY + 0.06 && iceState.isIce(x, z)) {
    return { height: iceState.surfaceY + 0.06, onAsphalt: false, onIce: true, inShallowWater: false, inDeepWater: false, waterDepth: 0 };
  }
  const wDepth = surf.onAsphalt ? 0 : Math.max(0, WATER_LEVEL - surf.height);
  return {
    height: surf.height,
    onAsphalt: surf.onAsphalt,
    inShallowWater: !surf.onAsphalt && wDepth > 0.02 && surf.height >= MAX_WADING_TERRAIN_Y,
    inDeepWater: !surf.onAsphalt && surf.height < MAX_WADING_TERRAIN_Y,
    waterDepth: wDepth
  };
}