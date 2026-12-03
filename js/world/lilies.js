import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, makeToonMat, registerSeasonalMat, createOutlinedMesh, OUTLINE_HEX } from '../core/scene-setup.js';
import { WATER_LEVEL, getClosestNetworkRoad } from './roads.js';
import { getTerrainHeight } from './terrain.js';
import { getLakeShoreRadius, SANDBAR_ISLAND, VALLEY_POND } from './water-lots.js';
import { MOOSE_LAKE, FOX_LAKE } from './landscape.js';

// =========================================================
// WATERLELIES langs de oevers van het meer bij het dorp, Moose Lake, Fox Lake en de vijver in de vallei: groepjes
// ronde bladeren met een inkeping (plat op het water, met een inktrand als lijn) en hier en daar een roze bloem.
// Ze liggen in het ondiepe water een paar meter uit de oever, niet bij de steiger, het eilandje of een weg.
// (De vijver van Sunny Acres heeft zijn eigen lelies in places/farm.js.)
// =========================================================
const padMat = registerSeasonalMat(0x4f8a3c, 0xdfe8ee);
// inktrand onder het blad (kleur van de lijn; de lijn zelf is een binnenkant-materiaal en zou van boven onzichtbaar zijn)
export const lilyRimMat = new THREE.MeshBasicMaterial({ color: OUTLINE_HEX });
const rimMat = lilyRimMat;
const flowerMat = makeToonMat(0xf29ac0);
const PIER_THETA = -1.9; // de steiger in het meer bij het dorp (world/scenery.js)

let seed = 4711;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const isDeepEnough = (x, z) => getTerrainHeight(x, z) < WATER_LEVEL - 0.35;

// zoek per richting de oever: van binnen naar buiten tot het land boven water komt
function shoreFrom(cx, cz, a, rMin, rMax) {
  for (let r = rMin; r < rMax; r += 0.5) {
    if (getTerrainHeight(cx + Math.cos(a) * r, cz + Math.sin(a) * r) > WATER_LEVEL - 0.1) return r;
  }
  return null;
}

const pads = [];
const rims = [];
const flowers = [];
function cluster(x, z) {
  const n = 12 + Math.floor(rnd() * 8);
  for (let k = 0; k < n; k++) {
    const px = x + (rnd() - 0.5) * 3.4;
    const pz = z + (rnd() - 0.5) * 3.4;
    if (!isDeepEnough(px, pz)) continue;
    const r = 0.25 + rnd() * 0.15; // blad 0,5-0,8 m doorsnee (echt 0,2-0,4 m; iets groter zodat je ze ziet)
    const rot = rnd() * Math.PI * 2;
    pads.push(new THREE.CircleGeometry(r, 12, 0.35, Math.PI * 1.8).rotateX(-Math.PI / 2).rotateY(rot).translate(px, WATER_LEVEL + 0.12, pz));
    rims.push(new THREE.CircleGeometry(r + 0.04, 12, 0.35, Math.PI * 1.8).rotateX(-Math.PI / 2).rotateY(rot).translate(px, WATER_LEVEL + 0.09, pz)); // ruim boven de golfjes, anders valt de rand weg
    if (rnd() < 0.2) flowers.push(new THREE.SphereGeometry(0.11, 8, 6).scale(1, 0.7, 1).translate(px + 0.05, WATER_LEVEL + 0.19, pz));
  }
}
function lake(cx, cz, rMin, rMax, nClusters, skip = () => false) {
  for (let k = 0; k < nClusters; k++) {
    const a = ((k + rnd() * 0.6) / nClusters) * Math.PI * 2;
    const shore = shoreFrom(cx, cz, a, rMin, rMax);
    if (!shore) continue;
    const r = shore - 2.2 - rnd() * 1.5;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    if (skip(x, z, a) || !isDeepEnough(x, z)) continue;
    if (getClosestNetworkRoad(x, z).marginDist < 4) continue;
    cluster(x, z);
  }
}

// het meer bij het dorp: oever volgt getLakeShoreRadius; niet bij de steiger of het vuurtoreneilandje
lake(0, 0, 30, 90, 12, (x, z, a) => {
  const da = Math.atan2(Math.sin(a - PIER_THETA), Math.cos(a - PIER_THETA));
  if (Math.abs(da) < 0.3) return true;
  return Math.hypot(x - SANDBAR_ISLAND.x, z - SANDBAR_ISLAND.z) < SANDBAR_ISLAND.r + 6 || getLakeShoreRadius(a) < Math.hypot(x, z);
});
lake(MOOSE_LAKE.x, MOOSE_LAKE.z, 5, MOOSE_LAKE.r + 25, 8);
lake(FOX_LAKE.x, FOX_LAKE.z, 4, FOX_LAKE.r + 20, 6);
if (VALLEY_POND) lake(VALLEY_POND.x, VALLEY_POND.z, 2, 30, 4);

if (pads.length) {
  scene.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(rims), rimMat)); // lijn-audit: plat blad op het water, de donkere onderrand is de lijn
  scene.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(pads), padMat));
}
if (flowers.length) scene.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(flowers), flowerMat, 0.008, false));
export const LILY_COUNT = pads.length;
