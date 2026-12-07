// =========================================================
// OPRUIMING VAN WILDE BOSBOMEN, STRUIKEN & ROTSEN OP BEBOUWDE ZONES
// (eenmalig na het opbouwen van de wereld, vanuit main.js)
// =========================================================
// Alle grote kavels met een vlak plateau (mall, diner, boerderijen) worden vrijgehouden van wilde begroeiing
import * as THREE from 'three';
import { destructibles, hardColliders, syncInstancedDestructible } from '../physics/demolition.js';
import { clearPaths } from '../places/town.js';
import { driveways, ruralLots } from './water-lots.js';
import { TOWN_BOUNDS } from './town-plan.js';

const developedLots = ruralLots.filter((l) => l.flatBox);

function isInsideLotBox(x, z, lot, margin = 1.0) {
  const dx = x - lot.x;
  const dz = z - lot.z;
  const c = Math.cos(lot.yaw);
  const s = Math.sin(lot.yaw);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const fb = lot.flatBox;
  return lx >= fb.minLX - margin && lx <= fb.maxLX + margin && lz >= fb.minLZ - margin && lz <= fb.maxLZ + margin;
}

// Op opritten (en een strook ernaast) staan geen wilde bomen of struiken
function isOnDriveway(x, z) {
  for (const d of driveways) {
    const l2 = (d.x2 - d.x1) ** 2 + (d.z2 - d.z1) ** 2;
    if (l2 <= 0) continue;
    const t = THREE.MathUtils.clamp(((x - d.x1) * (d.x2 - d.x1) + (z - d.z1) * (d.z2 - d.z1)) / l2, 0, 1);
    if (Math.hypot(x - (d.x1 + t * (d.x2 - d.x1)), z - (d.z1 + t * (d.z2 - d.z1))) < d.halfWidth + 1.6) return true;
  }
  return clearPaths.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < c.r * c.r);
}

function isInClearedDevelopmentZone(x, z) {
  if (x >= TOWN_BOUNDS.minX && x <= TOWN_BOUNDS.maxX && z >= TOWN_BOUNDS.minZ && z <= TOWN_BOUNDS.maxZ) return true; // Downtown (town-plan.js)
  return developedLots.some((lot) => isInsideLotBox(x, z, lot, 1.5)) || isOnDriveway(x, z);
}

export function purgeObstructingWildProps() {
  for (let i = destructibles.length - 1; i >= 0; i--) {
    const d = destructibles[i];
    if ((d.kind === 'tree' || d.kind === 'shrub') && !d.planted && isInClearedDevelopmentZone(d.x, d.z)) {
      if (d.instRefs) {
        d.mesh.scale.setScalar(0);
        syncInstancedDestructible(d);
      } else if (d.mesh && d.mesh.parent) {
        d.mesh.parent.remove(d.mesh);
      }
      destructibles.splice(i, 1);
    }
  }

  for (let i = hardColliders.length - 1; i >= 0; i--) {
    const col = hardColliders[i];
    if (col.r !== 0.95 && col.wild && (developedLots.some((lot) => isInsideLotBox(col.x, col.z, lot, 0.5)) || clearPaths.some((c) => (c.x - col.x) ** 2 + (c.z - col.z) ** 2 < c.r * c.r))) {
      if (col.mesh && col.mesh.parent) col.mesh.parent.remove(col.mesh);
      hardColliders.splice(i, 1);
    }
  }
}
