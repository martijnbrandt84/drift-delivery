import * as THREE from 'three';
import { scene, toonGradient } from '../core/scene-setup.js';
import { TOWN_ELEV, WATER_LEVEL, getClosestNetworkRoad, getRiverEdge, ROAD_PADS } from './roads.js';
import { TOWN_PLATEAU, townGroundIsLow } from './town-plan.js';
import { getLakeShoreRadius, SANDBAR_ISLAND, getDistToRivers, ruralLots, driveways } from './water-lots.js';
import { getNaturalGroundBase, OCEAN_FLOOR, ISLAND_CENTER, getIslandPolar, getCoastRadius, getCoastDist, MOOSE_LAKE, FOX_LAKE, WILLOW_POND, lakeDist, WORLD_CENTER, WORLD_HALF } from './landscape.js';
import { markDynamic } from '../core/static.js';
import { COAST_OUTLINES } from './coast-data.js';

// De eilandjes en rotsjes voor de kust (alles behalve het hoofdeiland), als rechthoek met 6 m marge: daar graaft het
// rivierprofiel niet (het zuidwestelijke rotsje ligt voor de monding van de westelijke rivier en verdween anders)
const ISLET_BOXES = COAST_OUTLINES.slice(1).map((o) => {
  const xs = o.filter((_, i) => i % 2 === 0), zs = o.filter((_, i) => i % 2 === 1);
  return { x0: Math.min(...xs) - 6, x1: Math.max(...xs) + 6, z0: Math.min(...zs) - 6, z1: Math.max(...zs) + 6 };
});
const nearIslet = (x, z) => ISLET_BOXES.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);

function getOrientedBoxDist(x, z, lot, minLX, maxLX, minLZ, maxLZ) {
  const dx = x - lot.x;
  const dz = z - lot.z;
  const c = Math.cos(lot.yaw);
  const s = Math.sin(lot.yaw);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;

  const overX = lx < minLX ? minLX - lx : lx > maxLX ? lx - maxLX : 0;
  const overZ = lz < minLZ ? minLZ - lz : lz > maxLZ ? lz - maxLZ : 0;
  return Math.hypot(overX, overZ);
}

// Talud rond een vlak kavel: nooit steiler dan 1 op 3 (zoals er in het echt gegraven wordt). Het kavel ligt op de
// hoogte van de weg, dus het verschil met het natuurlijke land kan groot zijn. Buiten het vlakke deel blijft het land
// natuurlijk, maar het mag niet verder van de kavelhoogte afwijken dan GRADE_SLOPE x de afstand tot de rand: waar het
// verschil groot is ontstaat een talud van 1 op 3,3, waar het klein is loopt het land gewoon door. De knikken zijn
// afgerond (zachte minimum). Het bereik (gradeReach) volgt uit het grootste verschil rond de rand. Gemeten met
// tools/audits/lot-grading.mjs, bewaakt door tools/tests/lot-grading.test.mjs.
const GRADE_SLOPE = 0.3;
const GRADE_ROUND = 0.8;
const GRADE_MAX = 48;
function smoothMin(a, b, r) {
  const k = THREE.MathUtils.clamp(0.5 + (0.5 * (b - a)) / r, 0, 1);
  return THREE.MathUtils.lerp(b, a, k) - r * k * (1 - k);
}
// 0 = kavelhoogte, 1 = natuurlijk land; d = afstand tot het vlakke deel
function gradeT(h, target, d, reach) {
  const ad = Math.abs(h - target);
  if (ad < 1e-4) return 1;
  const t = THREE.MathUtils.clamp(smoothMin(ad, GRADE_SLOPE * d, GRADE_ROUND) / ad, 0, 1);
  return Math.max(t, THREE.MathUtils.smoothstep(d, reach - 4, reach));
}
function gradeWidth(minW, sampleRing, target) {
  let w = minW;
  for (let it = 0; it < 3; it++) { // het land loopt door: meet het verschil op de rand van het talud
    let dMax = 0;
    for (const [x, z] of sampleRing(w)) dMax = Math.max(dMax, Math.abs(getNaturalGroundBase(x, z) - target));
    w = THREE.MathUtils.clamp(dMax / GRADE_SLOPE + 4, minW, GRADE_MAX);
  }
  return w;
}
ruralLots.forEach((lot) => {
  const fb = lot.flatBox;
  if (fb && lot.type !== 'farm' && lot.type !== 'store') {
    const c = Math.cos(lot.yaw), s = Math.sin(lot.yaw);
    const ring = (out) => {
      const pts = [];
      for (const b of lot.flatBoxes ?? [fb]) {
        const x0 = b.minLX - out, x1 = b.maxLX + out, z0 = b.minLZ - out, z1 = b.maxLZ + out;
        for (let t = 0; t <= 1.0001; t += 0.05) {
          for (const [lx, lz] of [[x0 + (x1 - x0) * t, z0], [x0 + (x1 - x0) * t, z1], [x0, z0 + (z1 - z0) * t], [x1, z0 + (z1 - z0) * t]]) {
            pts.push([lot.x + lx * c + lz * s, lot.z - lx * s + lz * c]);
          }
        }
      }
      return pts;
    };
    lot.gradeReach = gradeWidth(Math.max(16.0, fb.blend ?? 0), ring, lot.roadY - 0.16);
  } else if (!fb) {
    const padR = lot.padRadius ?? 8.8;
    const ring = (out) => Array.from({ length: 24 }, (_, k) => [lot.x + Math.cos(k * Math.PI / 12) * (padR + out), lot.z + Math.sin(k * Math.PI / 12) * (padR + out)]);
    lot.gradeBlendR = padR + gradeWidth((lot.blendRadius ?? 18.0) - padR, ring, lot.y);
  }
});

// Snelle afstandsfilters zodat het terrein (170k punten) niet elke kavel/oprit hoeft door te rekenen
ruralLots.forEach((lot) => {
  const fb = lot.flatBox;
  lot.terrainReach = fb
    ? Math.hypot(Math.max(-fb.minLX, fb.maxLX), Math.max(-fb.minLZ, fb.maxLZ)) + Math.max(40, (lot.gradeReach ?? 0) + 4)
    : (lot.gradeBlendR ?? lot.blendRadius ?? 18.0) + 1;
});
driveways.forEach((d) => {
  const m = d.halfWidth + 8;
  d.bbox = { minX: Math.min(d.x1, d.x2) - m, maxX: Math.max(d.x1, d.x2) + m, minZ: Math.min(d.z1, d.z2) - m, maxZ: Math.max(d.z1, d.z2) + m };
});

// Boerderijen: het land glooit zoals het van nature doet, iets afgezwakt rond het erfmidden (FARM_RELIEF), en loopt
// voorin geleidelijk naar de weg. Alleen onder elk gebouwgroepje een klein vlak erfje (lot.farmPads). De akkers
// liggen als een kleed op dit terrein.
const FARM_RELIEF = 0.6;
const FARM_PAD_BLEND = 6.0;
// Voorin loopt het land op naar de weg ernaast, op de hoogte van de weg op die plek (de weg kan langs de boerderij
// stijgen of dalen; naar één vaste weghoogte geeft dat naast de weg een steile berm met zaagtanden).
function farmTarget(lot, x, z, lz, hNat) {
  const tb = lot.terrainBox ?? lot.flatBox;
  const soft = lot.y - 0.08 + (hNat - lot.natY0) * FARM_RELIEF;
  if (lz <= tb.maxLZ) return soft;
  const road = getClosestNetworkRoad(x, z);
  if (!road.sample) return soft;
  const into = lz - tb.maxLZ;
  const f = THREE.MathUtils.clamp(into / (into + Math.max(0, road.marginDist)), 0, 1);
  return THREE.MathUtils.lerp(soft, road.sample.y - 0.22, THREE.MathUtils.smoothstep(f, 0, 1));
}
ruralLots.filter((l) => l.type === 'farm').forEach((lot) => {
  lot.natY0 = getNaturalGroundBase(lot.x, lot.z);
  const c = Math.cos(lot.yaw);
  const s = Math.sin(lot.yaw);
  lot.padsY = (lot.farmPads ?? []).map(([lx, lz, hw, hd]) => {
    const px = lot.x + lx * c + lz * s;
    const pz = lot.z - lx * s + lz * c;
    return { lx, lz, hw, hd, y: farmTarget(lot, px, pz, lz, getNaturalGroundBase(px, pz)) };
  });
});

// Waar de zee echt begint bij (x, z), gemeten vanaf de kustlijn (0 = op de lijn, negatief = verder op zee; de getekende
// kust ligt vlak bij de waterlijn, dus hooguit 15 m landinwaarts zoeken, anders telt een laag rivierdal mee): langs de
// loodlijn op de kust (de richting waarin getCoastDist het snelst daalt) de eerste plek waar het natuurlijke land onder
// het waterpeil zakt. Per vak van 8 m bewaard. Gebruikt voor ronde riviermondingen (ook in een baai).
const shoreCache = new Map();
export function getShoreOffsetAt(x, z) {
  const kx = Math.round(x / 8);
  const kz = Math.round(z / 8);
  const key = kx * 100000 + kz;
  const hit = shoreCache.get(key);
  if (hit !== undefined) return hit;
  const cx = kx * 8;
  const cz = kz * 8;
  const d = getCoastDist(cx, cz);
  let nx = getCoastDist(cx + 1, cz) - getCoastDist(cx - 1, cz);
  let nz = getCoastDist(cx, cz + 1) - getCoastDist(cx, cz - 1);
  const l = Math.hypot(nx, nz) || 1;
  nx /= l;
  nz /= l; // naar het land
  const qx = cx - nx * d;
  const qz = cz - nz * d; // het kustpunt
  let off = -4.5;
  for (let c = 15; c >= -30; c -= 0.5) {
    if (getNaturalGroundBase(qx + nx * c, qz + nz * c) < WATER_LEVEL) { off = c; break; }
  }
  shoreCache.set(key, off);
  return off;
}

function getRawTerrainHeight(x, z) {
  let h = getNaturalGroundBase(x, z);
  // Open zee ver buiten de kust: niets anders te doen (rivieren eindigen ~30m buiten de kustlijn)
  if (h <= OCEAN_FLOOR && Math.hypot(x - ISLAND_CENTER.x, z - ISLAND_CENTER.z) > 300) return h;

  // Downtown: vlak plateau op dorpshoogte (town-plan.js), per kant een eigen overgang naar het landschap
  {
    const P = TOWN_PLATEAU;
    const nx = x < P.minX ? (P.minX - x) / P.blend.w : x > P.maxX ? (x - P.maxX) / P.blend.e : 0;
    const nz = z < P.minZ ? (P.minZ - z) / P.blend.n : z > P.maxZ ? (z - P.maxZ) / P.blend.s : 0;
    const dn = Math.hypot(nx, nz);
    if (dn < 1) h = THREE.MathUtils.lerp(TOWN_ELEV - 0.20, h, THREE.MathUtils.smoothstep(dn, 0.0, 1.0));
  }

  let specialFlatBlend = 1.0;
  // Vlakke percelen: hun doelhoogtes worden gemengd naar nabijheid (binnen een perceel telt alleen dat perceel),
  // zodat twee pleinen op verschillende hoogte vloeiend in elkaar overlopen in plaats van elkaar te overschrijven
  let flatMaxW = 0;
  let flatSumK = 0;
  let flatSumKT = 0;
  let frontBeyond = -1; // afstand voorbij de voorgrens van een perceel met een muur langs de weg (villa)

  for (const lot of ruralLots) {
    if (Math.abs(x - lot.x) > lot.terrainReach || Math.abs(z - lot.z) > lot.terrainReach) continue;
    if (lot.type === 'store') {
      const fb = lot.flatBox;
      const dBox = getOrientedBoxDist(x, z, lot, fb.minLX - 1, fb.maxLX + 1, fb.minLZ - 1, fb.maxLZ - 0.5);
      if (dBox < 18.0) {
        const t = THREE.MathUtils.smoothstep(dBox, 0.0, 18.0);
        const targetY = lot.roadY - 0.16;
        h = THREE.MathUtils.lerp(targetY, h, t);
        specialFlatBlend = Math.min(specialFlatBlend, t);
      }
    } else if (lot.flatBox && lot.type !== 'farm') {
      const fb = lot.flatBox;
      let dBox = Infinity;
      (lot.flatBoxes ?? [fb]).forEach((b) => {
        dBox = Math.min(dBox, getOrientedBoxDist(x, z, lot, b.minLX - 1, b.maxLX + 1, b.minLZ - 1, b.maxLZ + 1));
      });
      const reach = lot.gradeReach ?? Math.max(16.0, fb.blend ?? 0);
      if (dBox < reach) {
        const t = lot.gradeReach != null ? gradeT(h, lot.roadY - 0.16, dBox, reach) : THREE.MathUtils.smoothstep(dBox, 0.0, reach);
        const k = 1 / ((dBox + 0.4) * (dBox + 0.4));
        flatSumK += k;
        flatSumKT += k * (lot.roadY - 0.16);
        flatMaxW = Math.max(flatMaxW, 1 - t);
        specialFlatBlend = Math.min(specialFlatBlend, t);
      }
    } else if (lot.type === 'farm') {
      const fb = lot.flatBox;
      const c = Math.cos(lot.yaw);
      const s = Math.sin(lot.yaw);
      const lx = (x - lot.x) * c - (z - lot.z) * s;
      const lz = (x - lot.x) * s + (z - lot.z) * c;
      const dBox = getOrientedBoxDist(x, z, lot, fb.minLX, fb.maxLX, fb.minLZ, fb.maxLZ);
      const outer = lot.blendOuter ?? 22.0;
      if (dBox < outer) {
        // Terrein dat al bij een ander (vlak) perceel hoort, laat de boerderij met rust
        const t = Math.max(THREE.MathUtils.smoothstep(dBox, 0.0, outer), 1 - specialFlatBlend);
        h = THREE.MathUtils.lerp(farmTarget(lot, x, z, lz, h), h, t);
        for (const p of lot.padsY) {
          const ox = Math.max(0, Math.abs(lx - p.lx) - p.hw);
          const oz = Math.max(0, Math.abs(lz - p.lz) - p.hd);
          const d = Math.hypot(ox, oz);
          if (d < FARM_PAD_BLEND) h = THREE.MathUtils.lerp(p.y, h, Math.max(THREE.MathUtils.smoothstep(d, 0.0, FARM_PAD_BLEND), t));
        }
        specialFlatBlend = Math.min(specialFlatBlend, t);
      }
    } else {
      const dLot = Math.hypot(x - lot.x, z - lot.z);
      const padR = lot.padRadius ?? 8.8;
      const blendR = lot.gradeBlendR ?? lot.blendRadius ?? 18.0;
      if (dLot < blendR) {
        const t = lot.gradeBlendR != null ? (dLot <= padR ? 0 : gradeT(h, lot.y, dLot - padR, blendR - padR)) : THREE.MathUtils.smoothstep(dLot, padR, blendR);
        h = THREE.MathUtils.lerp(lot.y, h, t);
        // Het huisperceel blijft vlak, ook vlak naast een (oplopende) weg
        specialFlatBlend = Math.min(specialFlatBlend, t);
        if (lot.frontLine != null) {
          const lzF = (x - lot.x) * Math.sin(lot.yaw) + (z - lot.z) * Math.cos(lot.yaw);
          if (lzF > lot.frontLine) frontBeyond = lzF - lot.frontLine;
        }
      }
    }
  }

  if (flatMaxW > 0) h = THREE.MathUtils.lerp(h, flatSumKT / flatSumK, flatMaxW);

  let nearDriveway = false;
  let drvGap = Infinity; // afstand tot de rand van de dichtstbijzijnde oprit
  let gravelTarget = 0;
  let gravelW = 0; // oprit: het terrein is zelf de rijbaan, ook vlak bij de wegrand
  for (const d of driveways) {
    if (x < d.bbox.minX || x > d.bbox.maxX || z < d.bbox.minZ || z > d.bbox.maxZ) continue;
    const l2 = (d.x2 - d.x1) ** 2 + (d.z2 - d.z1) ** 2;
    if (l2 > 0) {
      const proj = THREE.MathUtils.clamp(((x - d.x1) * (d.x2 - d.x1) + (z - d.z1) * (d.z2 - d.z1)) / l2, 0, 1);
      const px = d.x1 + proj * (d.x2 - d.x1);
      const pz = d.z1 + proj * (d.z2 - d.z1);
      const dDrv = Math.hypot(x - px, z - pz);
      if (dDrv < d.halfWidth + 1.5) nearDriveway = true;
      drvGap = Math.min(drvGap, dDrv - d.halfWidth);
      if (dDrv < d.halfWidth + 7.5) {
        // Het terrein ís de rijbaan van de oprit (de oprit zelf is een dunne laag die erop ligt)
        const drvTargetY = THREE.MathUtils.lerp(d.y1, d.y2, proj) - 0.02;
        const w = THREE.MathUtils.smoothstep(dDrv, d.halfWidth + 1.2, d.halfWidth + 7.5);
        // De oprit zelf en een smalle berm ernaast altijd volledig vlak (anders groeit een heuvel over de oprit heen)
        const onDriveway = 1 - THREE.MathUtils.smoothstep(dDrv, d.halfWidth + 1.6, d.halfWidth + 4.0);
        const allowFactor = Math.max(specialFlatBlend, 1 - proj, onDriveway);
        if (onDriveway > gravelW) { gravelW = onDriveway; gravelTarget = drvTargetY; }
        h = THREE.MathUtils.lerp(h, THREE.MathUtils.lerp(drvTargetY, h, w), allowFactor);
      }
    }
  }

  const { sample: rs, marginDist } = getClosestNetworkRoad(x, z);
  const riverSignedDist = getDistToRivers(x, z);

  if (rs && rs.onBridge && marginDist < 3.5) {
    // Houd het terrein onder een brug altijd ruim onder het brugdek zodat er geen groen vlak doorheen prikt
    h = Math.min(h, rs.y - 0.75);
  } else if (rs && !rs.onBridge && marginDist < 30.5) {
    // Ligt de weg hoger dan het land (aanloop naar een brug), dan loopt het talud breder en flauwer uit:
    // geen losse dijken in het landschap
    const raise = rs.y - 0.24 - h;
    const outer = raise > 0.5 ? 16.5 + Math.min(8.0, raise * 2.0) : 16.5;
    if (marginDist < outer) {
      const roadBlend = THREE.MathUtils.smoothstep(marginDist, 2.2, outer);
      const roadAdjustedH = THREE.MathUtils.lerp(rs.y - 0.24, h, roadBlend);
      // Op een oprit bepaalt de oprit zelf de hoogte (behalve direct aan de wegrand)
      let keepPlateau = marginDist <= 2.4 ? 1.0 : nearDriveway ? 0.0 : specialFlatBlend;
      // Berm tussen een voortuinmuur en de weg: één vloeiende helling van de muur naar de wegrand (geen trede)
      if (frontBeyond >= 0 && marginDist > 2.4 && !nearDriveway) {
        const f = frontBeyond / Math.max(0.3, frontBeyond + (marginDist - 2.4));
        keepPlateau = Math.max(keepPlateau, THREE.MathUtils.smoothstep(f, 0, 1));
      }
      h = THREE.MathUtils.lerp(h, roadAdjustedH, keepPlateau);
      if (marginDist <= 0.6) h = Math.min(h, rs.y - 0.26);
      if (gravelW > 0 && marginDist > 0) h = THREE.MathUtils.lerp(h, gravelTarget, gravelW * THREE.MathUtils.smoothstep(marginDist, 0, 1.0));
    }
  } else if (rs && rs.onBridge && marginDist < 12.0) {
    // Naast een brug: alleen terrein dat door/tegen het brugdek zou steken gaat omlaag, verder blijft de natuur
    h = Math.min(h, rs.y - 0.75 + Math.max(0, marginDist - 3.5) * 0.8);
  }

  // Keerlus aan een doodlopende weg: het land ligt vlak onder de asfaltplaat en loopt daarbuiten uit
  for (const pad of ROAD_PADS) {
    const d = Math.hypot(x - pad.x, z - pad.z);
    if (d < pad.r + 14) h = THREE.MathUtils.lerp(pad.y - 0.24, h, THREE.MathUtils.smoothstep(d, pad.r + 0.5, pad.r + 14));
  }

  // Downtown: onder de blokken (stoep en kavels) en in een strook achter de rand komt het land nooit boven de
  // bestrating, ook niet waar een hogere weg (de valleiweg) het terrein optrekt. Onder een straat op dorpshoogte
  // blijft het terrein zoals het is; onder een hoger liggende weg gaat het in de strook mee omlaag (de keermuur loopt
  // daar op tot de weg). Waar het land achter de strook hoger ligt, staat een keermuur (townRetainingWalls in
  // places/downtown.js).
  if (h > TOWN_ELEV - 0.2 && (!rs || marginDist > 0.3 || rs.y > TOWN_ELEV + 0.5) && townGroundIsLow(x, z)) h = TOWN_ELEV - 0.2;

  const rLake = Math.hypot(x, z);
  const thetaLake = Math.atan2(z, x);
  const shoreR = getLakeShoreRadius(thetaLake);
  if (rLake < shoreR + 18.0) {
    if (rLake > shoreR - 7.5) {
      const tShallow = THREE.MathUtils.smoothstep(rLake, shoreR - 7.5, shoreR + 18.0);
      h = Math.min(h, THREE.MathUtils.lerp(-0.74, h, tShallow));
    } else {
      const tDeep = THREE.MathUtils.smoothstep(rLake, shoreR - 15.0, shoreR - 7.5);
      h = Math.min(h, THREE.MathUtils.lerp(-2.6, -0.74, tDeep));
    }
  }

  // Geen onnatuurlijk diepe gaten in het centrale meer/rivierdal (gaf een donker vierkant onder de westbrug)
  if (rLake < 150) h = Math.max(h, -2.8);

  const dIsland = Math.hypot(x - SANDBAR_ISLAND.x, z - SANDBAR_ISLAND.z);
  if (dIsland < SANDBAR_ISLAND.r + 9.0) {
    const islandH = THREE.MathUtils.lerp(1.15, -0.62, THREE.MathUtils.smoothstep(dIsland, SANDBAR_ISLAND.r * 0.45, SANDBAR_ISLAND.r + 9.0));
    h = Math.max(h, islandH);
  }
  const FORD = getFord();
  const fordProj = THREE.MathUtils.clamp(((x - FORD.ax) * FORD.dx + (z - FORD.az) * FORD.dz) / FORD.len2, 0, 1);
  const fordDist = Math.hypot(x - (FORD.ax + fordProj * FORD.dx), z - (FORD.az + fordProj * FORD.dz));
  if (fordDist < 7.5) {
    h = Math.max(h, THREE.MathUtils.lerp(-0.56, -1.5, THREE.MathUtils.smoothstep(fordDist, 3.5, 7.5)));
  }

  // Samenvloeiing Pond Creek / Bear River: laag zandig puntje tussen de twee monden
  {
    if (!CONFLUENCE_SPIT) CONFLUENCE_SPIT = { x: -106.5, z: 42.5 };
    const dSpit = Math.hypot(x - CONFLUENCE_SPIT.x, z - CONFLUENCE_SPIT.z);
    if (dSpit < 10) h = Math.min(h, THREE.MathUtils.lerp(0.15, h, THREE.MathUtils.smoothstep(dSpit, 3.5, 10)));
  }

  // Meadow Brook en Pond Creek (van de zee tot de Bear River): één vast dwarsprofiel, zodat de rivier overal even
  // breed is en de oever glad loopt, wat het land er ook omheen doet. De waterlijn ligt precies op de rand (d = 0):
  // daar een duidelijke helling (geen vlakke rand die op het terreinraster rafelt), een bodem van vaste diepte en
  // een oever die vloeiend overgaat in het land (in hoog land steiler, zonder trede verderop).
  const edge = getRiverEdge(x, z);
  let riverWetDist = riverSignedDist; // afstand tot rivierwater (met de ronde mondingen), ook voor de plassen-regel
  const profiled = edge.d < 30 && edge.d <= riverSignedDist + 0.01 && !nearIslet(x, z);
  if (profiled) {
    const W = WATER_LEVEL;
    const BED = -1.25;
    const BANK_W = 7;
    // waar ander water begint (de zee bij de monding, de Bear River bij de samenvloeiing) loopt het profiel uit
    const pol = getIslandPolar(x, z);
    const seaDist = getCoastDist(x, z);
    // bij de monding gaan de rivieroever en de echte waterlijn van de zee (getShoreOffset) in een ronde boog in
    // elkaar over (zachte minimum van beide afstanden, straal MOUTH_R, groter bij een bredere rivier) in plaats van
    // een scherpe hoek
    const MOUTH_R = Math.min(40, 6 + edge.hw * 1.3);
    const cs = seaDist - getShoreOffsetAt(x, z);
    const mk = THREE.MathUtils.clamp(0.5 + (0.5 * (cs - edge.d)) / MOUTH_R, 0, 1);
    const d = THREE.MathUtils.lerp(cs, edge.d, mk) - MOUTH_R * mk * (1 - mk);
    riverWetDist = Math.min(riverWetDist, d);
    // (de zee en het meer met een ruime overgang, de Bear River pas vlak bij zijn eigen oever: anders loopt het
    // lage land bij de samenvloeiing onder en wordt de oever daar een brede zandvlakte)
    const keepDry = Math.min(
      THREE.MathUtils.smoothstep(Math.min(seaDist - 6, rLake - shoreR), 2, 12),
      THREE.MathUtils.smoothstep(edge.other, 0.5, 3.5)
    );
    if (d < 0) {
      // vlak bij de rand precies het profiel (ook waar het dal dieper ligt), verder naar het midden mag het dieper
      const prof = Math.max(BED, W - 0.06 + d * 0.32);
      h = THREE.MathUtils.lerp(prof, Math.min(h, prof), Math.max(1 - keepDry, THREE.MathUtils.smoothstep(-d, 1.5, 4.0)));
    } else {
      // een smalle, flauwe strook langs het water (1,5 m) houdt de waterlijn op het terreinraster op zijn plek;
      // daarachter loopt de oever in BANK_W meter vloeiend op naar het land: in hoog land vanzelf steiler, in laag
      // land flauw, en nooit een trede verder van het water
      const base = W + 0.12 + Math.min(d, 1.5) * 0.3;
      if (h > base) {
        const k = THREE.MathUtils.clamp((d - 1.5) / BANK_W, 0, 1);
        h = base + (h - base) * k * (2 - k);
      }
      // ondergrens: overal droog land naast de rivier (geen ondergelopen plekken die hem breder maken), behalve
      // waar ander water begint (de zee bij de monding, de Bear River bij de samenvloeiing)
      // in laag land een lage oeverwal tot ~1,2 m: dan is de zandstrook (alles onder ~0,85 m) overal even smal
      const floor = Math.min(1.2, W + 0.06 + Math.min(d, 1.5) * 0.3 + Math.max(0, d - 1.5) * 0.25);
      if (keepDry > 0) h = THREE.MathUtils.lerp(h, Math.max(h, floor), keepDry * (1 - THREE.MathUtils.smoothstep(d, 9, 16)));
    }
    // onder en naast een brug blijft het terrein onder het brugdek (de oeverwal mag er niet doorheen)
    if (rs && rs.onBridge && marginDist < 12.0) h = Math.min(h, rs.y - 0.75 + Math.max(0, marginDist - 3.5) * 0.8);
  } else if (riverSignedDist < 8.5 && !nearIslet(x, z)) {
    const isSouthCreek = z > 115;
    const bedDepth = isSouthCreek ? -0.68 : -1.95;
    h = Math.min(h, THREE.MathUtils.lerp(bedDepth, h, THREE.MathUtils.smoothstep(riverSignedDist, -2.0, 8.5)));
  }

  // Verdwaalde plassen opvullen: water dat niet bij een rivier, meer of de zee hoort (bijv. waar het
  // natuurlijke land laag lag en alleen de wegtaluds zijn opgehoogd) wordt een lage, natuurlijke oeverzone.
  // De oever loopt geleidelijk op vanaf het water (rivieren, meren): van net onder het waterpeil naar
  // ~0,8 m erboven over ~9 m. Zo valt de waterlijn op een echte helling en loopt hij glad, in plaats van
  // trapjes langs het terreinraster op een vrijwel vlakke rand.
  // Naar de zee loopt dat geleidelijk uit (12-40 m van de kust): een harde grens gaf op een breed strand een trede van
  // 0,8 naar 0,34 m binnen één rastervak, en daarmee een zaagrand tussen gras en zand.
  if (h < 0.8) {
    const seaW = THREE.MathUtils.smoothstep(getCoastDist(x, z), 12, 40);
    if (seaW > 0) {
      const wetDist = Math.min(
        riverWetDist,
        rLake - shoreR,
        Math.hypot(x - MOOSE_LAKE.x, z - MOOSE_LAKE.z) - MOOSE_LAKE.r,
        Math.hypot(x - FOX_LAKE.x, z - FOX_LAKE.z) - FOX_LAKE.r,
        lakeDist(WILLOW_POND, x, z) - WILLOW_POND.r
      );
      if (wetDist > 0) {
        const floor = THREE.MathUtils.lerp(WATER_LEVEL - 0.7, 0.8, THREE.MathUtils.smoothstep(wetDist, -1.0, 9.0));
        h = Math.max(h, THREE.MathUtils.lerp(h, floor, seaW));
      }
    }
  }

  // Talud van een kavel: nooit steiler dan 1 op 3,3, ook niet waar daarna nog een weg of iets anders het land bijwerkt
  // (een weg trok het talud anders naar zijn eigen hoogte). Elk kavel begrenst de hoogte tot GRADE_SLOPE x de afstand
  // tot zijn vlakke deel; botsen twee kavels (te dicht bij elkaar op verschillende hoogte), dan het midden ertussen.
  // Het wegdek en opritten gaan voor; langs een oprit loopt de begrenzing zacht in (geen trede langs het grind).
  const gradeW = 1 - THREE.MathUtils.smoothstep(drvGap, 1.5, 4.0);
  if (gradeW < 1 && !(rs && marginDist < 2.4)) {
    let lo = -Infinity;
    let hi = Infinity;
    for (const lot of ruralLots) {
      if (lot.gradeReach == null && lot.gradeBlendR == null) continue;
      if (Math.abs(x - lot.x) > lot.terrainReach || Math.abs(z - lot.z) > lot.terrainReach) continue;
      let d;
      let target;
      let reach;
      if (lot.gradeReach != null) {
        d = Infinity;
        for (const b of lot.flatBoxes ?? [lot.flatBox]) d = Math.min(d, getOrientedBoxDist(x, z, lot, b.minLX - 1, b.maxLX + 1, b.minLZ - 1, b.maxLZ + 1));
        target = lot.roadY - 0.16;
        reach = lot.gradeReach;
      } else {
        const padR = lot.padRadius ?? 8.8;
        d = Math.max(0, Math.hypot(x - lot.x, z - lot.z) - padR);
        target = lot.y;
        reach = lot.gradeBlendR - padR;
      }
      if (d >= reach - 4) continue;
      const band = GRADE_SLOPE * d + 0.3;
      lo = Math.max(lo, target - band);
      hi = Math.min(hi, target + band);
    }
    const hc = lo <= hi ? THREE.MathUtils.clamp(h, lo, hi) : (lo + hi) / 2;
    h = THREE.MathUtils.lerp(hc, h, Math.min(1, gradeW));
  }

  // Laatste stap: onder een weg en zijn berm komt het terrein nooit lager dan de weg
  // (geen zwevende aanloop naar een brug, wat oevers, plassen of zandbanken eerder ook deden)
  // Uitzondering: een hoger liggende weg vlak achter een blok van Downtown; daar houdt de keermuur de weg op en blijft
  // de grond onder en achter het blok laag (anders schuift de berm over de stoep)
  if (rs && !rs.onBridge && marginDist < 2.4 && !nearDriveway && !(rs.y > TOWN_ELEV + 0.5 && townGroundIsLow(x, z))) h = Math.max(h, rs.y - 0.3);

  return h;
}

// =========================================================
// GEBAKKEN TERREIN + O(1) DRIVESURFACE GRID VOOR 60FPS!
// =========================================================
// het terrein beslaat de hele wereld (WORLD_CENTER, WORLD_HALF in landscape.js); ~2,15 m per vak, zoals altijd
export const TERRAIN_SIZE = WORLD_HALF * 2;
const TERRAIN_SEGMENTS = Math.round(TERRAIN_SIZE / (880 / 410));
const TERRAIN_X0 = WORLD_CENTER.x - WORLD_HALF; // westrand
const TERRAIN_Z0 = WORLD_CENTER.z - WORLD_HALF; // noordrand
const groundGeo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_SEGMENTS, TERRAIN_SEGMENTS);
groundGeo.rotateX(-Math.PI / 2);
groundGeo.translate(WORLD_CENTER.x, 0, WORLD_CENTER.z);

const gPos = groundGeo.attributes.position;
const stride = TERRAIN_SEGMENTS + 1;
const heightGrid = new Float32Array(stride * stride);
export const autumnVertexColors = new Float32Array(gPos.count * 3);
export const winterVertexColors = new Float32Array(gPos.count * 3);

const cMeadow = new THREE.Color(0x7fa650);
const cHighHillGrass = new THREE.Color(0xa6b54c);
const cTownLawn = new THREE.Color(0x88b359);
const cForestFloor = new THREE.Color(0x668c44);
const cSand = new THREE.Color(0xe6c284);
const cShallowSand = new THREE.Color(0xd9b373);
const cCliffRock = new THREE.Color(0x9a8978);

const cSnowPure = new THREE.Color(0xf4f8fc);
const cSnowWarm = new THREE.Color(0xe4edf7);
const cSnowShore = new THREE.Color(0xdce4ec);
const cSnowRock = new THREE.Color(0xb0b8c2);

for (let i = 0; i < gPos.count; i++) {
  const vy = getRawTerrainHeight(gPos.getX(i), gPos.getZ(i));
  gPos.setY(i, vy);
  heightGrid[i] = vy;
}

const cellSize = TERRAIN_SIZE / TERRAIN_SEGMENTS;
const cSnowCap = new THREE.Color(0xf7fbff);
const cAlpineRock = new THREE.Color(0x8a8079);
const cDeepSea = new THREE.Color(0x3d7f8f);
const tmpColA = new THREE.Color();
const tmpColW = new THREE.Color();

for (let i = 0; i < gPos.count; i++) {
  const vx = gPos.getX(i);
  const vz = gPos.getZ(i);
  const vy = heightGrid[i];

  // Helling uit het hoogteraster (voor kliffen en rotswanden)
  const ix = i % stride;
  const iz = Math.floor(i / stride);
  const hL = heightGrid[iz * stride + Math.max(0, ix - 1)];
  const hR = heightGrid[iz * stride + Math.min(stride - 1, ix + 1)];
  const hU = heightGrid[Math.max(0, iz - 1) * stride + ix];
  const hD = heightGrid[Math.min(stride - 1, iz + 1) * stride + ix];
  const slope = Math.hypot(hR - hL, hD - hU) / (2 * cellSize);

  const colA = tmpColA;
  const colW = tmpColW;
  const inTownArea = vx > -45 && vx < 45 && vz > 75 && vz < 137;
  const snowLine = 31 + Math.sin(vx * 0.07) * Math.cos(vz * 0.06) * 3.5;

  if (vy > snowLine && vy > 2) {
    colA.copy(slope > 1.25 ? cSnowRock : cSnowCap);
    colW.copy(slope > 1.25 ? cSnowRock : cSnowPure);
  } else if (slope > 0.85 || (vy > 13.0 && slope > 0.62)) {
    colA.copy(cCliffRock);
    colW.copy(cSnowRock);
  } else if (inTownArea) {
    colA.copy(cTownLawn);
    colW.copy(cSnowPure);
  } else {
    const n1 = (Math.sin(vx * 0.04 + vz * 0.035) + 1) * 0.5;
    const hillTint = THREE.MathUtils.clamp((vy - 3.5) / 8.0, 0, 1);
    colA.lerpColors(cForestFloor, cMeadow, n1);
    colA.lerp(cHighHillGrass, hillTint * 0.55);
    // Zachte overgang naar kliffen
    colA.lerp(cCliffRock, THREE.MathUtils.smoothstep(slope, 0.55, 0.85) * 0.6);
    colW.lerpColors(cSnowWarm, cSnowPure, n1 * 0.6 + hillTint * 0.4);
  }
  // Oevers: geleidelijke overgangen gras -> zand -> ondiep -> diep water (geen harde kleurgrens per
  // rasterpunt, want die geeft een zigzag-rand van 'haaientanden' langs de waterlijn)
  if (!inTownArea) {
    const sandF = (1 - THREE.MathUtils.smoothstep(vy, 0.2, 0.85)) * (1 - THREE.MathUtils.smoothstep(slope, 0.45, 0.75));
    colA.lerp(cSand, sandF);
    colW.lerp(cSnowShore, sandF);
  }
  const wetF = 1 - THREE.MathUtils.smoothstep(vy, -0.4, 0.0);
  colA.lerp(cShallowSand, wetF);
  colW.lerp(cSnowShore, wetF);
  const deepF = 1 - THREE.MathUtils.smoothstep(vy, -3.6, -2.6);
  colA.lerp(cDeepSea, deepF);
  colW.lerp(cDeepSea, deepF);

  autumnVertexColors[i * 3] = colA.r;
  autumnVertexColors[i * 3 + 1] = colA.g;
  autumnVertexColors[i * 3 + 2] = colA.b;

  winterVertexColors[i * 3] = colW.r;
  winterVertexColors[i * 3 + 1] = colW.g;
  winterVertexColors[i * 3 + 2] = colW.b;
}

export const groundColorAttr = new THREE.BufferAttribute(autumnVertexColors.slice(), 3);
groundGeo.setAttribute('color', groundColorAttr);
groundGeo.computeVertexNormals();

const terrainMesh = new THREE.Mesh(groundGeo, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient }));
terrainMesh.receiveShadow = true;
scene.add(terrainMesh);

// Ondiepe doorwaadplaats: van het vuurtoreneiland recht naar de oostoever van het meer
// (lui berekend: het terrein wordt al bij het laden van modules gebakken)
var CONFLUENCE_SPIT;
var fordCache;
function getFord() {
  if (fordCache) return fordCache;
  const ang = Math.atan2(SANDBAR_ISLAND.z, SANDBAR_ISLAND.x);
  const shore = getLakeShoreRadius(ang) + 1.5;
  const dx = Math.cos(ang) * shore - SANDBAR_ISLAND.x;
  const dz = Math.sin(ang) * shore - SANDBAR_ISLAND.z;
  fordCache = { ax: SANDBAR_ISLAND.x, az: SANDBAR_ISLAND.z, dx, dz, len2: dx * dx + dz * dz };
  return fordCache;
}

export function getTerrainHeight(x, z) {
  const gx = THREE.MathUtils.clamp(((x - TERRAIN_X0) / TERRAIN_SIZE) * TERRAIN_SEGMENTS, 0, TERRAIN_SEGMENTS - 0.001);
  const gz = THREE.MathUtils.clamp(((z - TERRAIN_Z0) / TERRAIN_SIZE) * TERRAIN_SEGMENTS, 0, TERRAIN_SEGMENTS - 0.001);

  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = gx - ix;
  const fz = gz - iz;

  const h00 = heightGrid[iz * stride + ix];
  const h10 = heightGrid[iz * stride + ix + 1];
  const h01 = heightGrid[(iz + 1) * stride + ix];
  const h11 = heightGrid[(iz + 1) * stride + ix + 1];

  const h0 = h00 + (h10 - h00) * fx;
  const h1 = h01 + (h11 - h01) * fx;
  return h0 + (h1 - h0) * fz;
}

// Hoogte die nooit onder het getekende terrein ligt, voor lagen die over het terrein liggen (paden, akkers, erven):
// het hoogste van de twee mogelijke driehoeken van het rastervak (getTerrainHeight interpoleert bilineair en kan op
// een bolling net onder het getekende vlak uitkomen). Samen met punten om de meter blijft zo'n laag altijd zichtbaar.
export function getTerrainCoverHeight(x, z) {
  const gx = THREE.MathUtils.clamp(((x - TERRAIN_X0) / TERRAIN_SIZE) * TERRAIN_SEGMENTS, 0, TERRAIN_SEGMENTS - 0.001);
  const gz = THREE.MathUtils.clamp(((z - TERRAIN_Z0) / TERRAIN_SIZE) * TERRAIN_SEGMENTS, 0, TERRAIN_SEGMENTS - 0.001);
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = gx - ix;
  const fz = gz - iz;
  const h00 = heightGrid[iz * stride + ix];
  const h10 = heightGrid[iz * stride + ix + 1];
  const h01 = heightGrid[(iz + 1) * stride + ix];
  const h11 = heightGrid[(iz + 1) * stride + ix + 1];
  const dA = fx >= fz ? h00 + (h10 - h00) * fx + (h11 - h10) * fz : h00 + (h01 - h00) * fz + (h11 - h01) * fx;
  const dB = fx + fz <= 1 ? h00 + (h10 - h00) * fx + (h01 - h00) * fz : h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
  return Math.max(dA, dB);
}

export function getLocalSlope(x, z, sampleDist = 1.2) {
  const dzSlope = (getTerrainHeight(x, z + sampleDist) - getTerrainHeight(x, z - sampleDist)) / (2 * sampleDist);
  const dxSlope = (getTerrainHeight(x + sampleDist, z) - getTerrainHeight(x - sampleDist, z)) / (2 * sampleDist);
  return Math.hypot(dxSlope, dzSlope);
}

// Diepe oceaanbodem onder en rondom het eiland (zodat de horizon overal zee is)
const seaFloor = new THREE.Mesh(
  new THREE.PlaneGeometry(4200, 4200, 1, 1).rotateX(-Math.PI / 2),
  new THREE.MeshToonMaterial({ color: 0x2f6f82, gradientMap: toonGradient })
);
seaFloor.position.y = OCEAN_FLOOR - 0.3;
scene.add(seaFloor);

export const waterGeo = new THREE.PlaneGeometry(4200, 4200, 70, 70);
waterGeo.rotateX(-Math.PI / 2);
export const waterMat = new THREE.MeshToonMaterial({
  color: 0x43adc4,
  gradientMap: toonGradient,
  transparent: true,
  opacity: 0.78
});
export const waterMesh = new THREE.Mesh(waterGeo, waterMat);
waterMesh.position.y = WATER_LEVEL;
scene.add(waterMesh);
markDynamic(waterMesh); // beweegt (zie core/static.js)

const waterBaseXZ = waterGeo.attributes.position.array.slice();
export function updateWaterWaves(elapsed) {
  const posAttr = waterGeo.attributes.position;
  const arr = posAttr.array;
  for (let i = 0; i < arr.length; i += 3) {
    const x = waterBaseXZ[i];
    const z = waterBaseXZ[i + 2];
    arr[i + 1] = Math.sin(x * 0.12 + elapsed * 1.4) * 0.09 + Math.cos(z * 0.09 - elapsed * 1.1) * 0.07;
  }
  posAttr.needsUpdate = true;
  waterGeo.computeVertexNormals();
}