// =========================================================
// SAMENVOEGEN VAN STILSTAANDE ONDERDELEN (prestaties)
// Elk zichtbaar mesh is één tekenopdracht; de wereld had er per beeld zo'n 10.000. Na het vastzetten
// (core/static.js) voegt mergeStaticWorld alle vaste meshes per vak van TILE meter samen: per vak één mesh per
// materiaal (en schaduwinstelling). De lijnen delen één materiaal en worden zo per vak één object.
//
// Niet samengevoegd: alles wat beweegt of verandert (markDynamic, ook als alleen de zichtbaarheid verandert),
// alles wat je omver kunt rijden, de seizoens- en nachtlijsten (via `exclude`), doorzichtige materialen,
// instanced meshes en hele grote vlakken (terrein, zee). Het materiaal blijft hetzelfde object, dus een
// kleurwissel per seizoen werkt gewoon door. tools/tests/merge.test.mjs controleert dat de code later niets
// meer verandert aan een samengevoegd origineel.
// =========================================================
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { isDynamic } from './static.js';

export const TILE = 48;
export const mergedAway = []; // de originelen die zijn samengevoegd (voor de test)

// Kan dit mesh samengevoegd worden? (los van zijn kinderen)
function mergeableMesh(o) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material)) return false;
  if (o.userData.noMerge || o.morphTargetInfluences) return false;
  const m = o.material;
  if (!m || m.transparent) return false; // doorzichtig: volgorde van tekenen telt, niet samenvoegen
  const g = o.geometry;
  if (!g || !g.attributes.position || g.morphAttributes.position) return false;
  if (!g.boundingSphere) g.computeBoundingSphere();
  if (g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() > TILE * 0.75) return false; // terrein, zee
  return true;
}

// Vorm in wereldcoördinaten, met alleen de attributen die het materiaal gebruikt
function worldGeometry(o) {
  const m = o.material;
  let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
  for (const name of Object.keys(g.attributes)) {
    if (name === 'position' || name === 'normal') continue;
    if (name === 'uv' && (m.map || m.alphaMap || m.normalMap)) continue;
    if (name === 'color' && m.vertexColors) continue;
    g.deleteAttribute(name);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  g.clearGroups();
  g.applyMatrix4(o.matrixWorld);
  // gespiegeld (negatieve schaal): de driehoeken omdraaien, anders worden ze binnenstebuiten getekend
  if (o.matrixWorld.determinant() < 0) {
    for (const attr of Object.values(g.attributes)) {
      const a = attr.array;
      const s = attr.itemSize;
      for (let t = 0; t < attr.count; t += 3) {
        for (let k = 0; k < s; k++) {
          const i1 = (t + 1) * s + k;
          const i2 = (t + 2) * s + k;
          const tmp = a[i1]; a[i1] = a[i2]; a[i2] = tmp;
        }
      }
    }
  }
  return g;
}

const signature = (g) => Object.keys(g.attributes).sort().map((n) => `${n}${g.attributes[n].itemSize}`).join(',');

// exclude: objecten (met alles eronder) die nooit samengevoegd worden, bijv. seizoens- en nachtlijsten.
// thawable: objecten die later losgemaakt kunnen worden (thaw), zoals omver te rijden objecten en geparkeerde
// auto's: die worden wél samengevoegd, maar onthouden hun stuk zodat thaw ze los kan halen (core/static.js).
export function mergeStaticWorld(scene, exclude = [], thawable = []) {
  scene.updateMatrixWorld(true);
  const excluded = new Set(exclude.filter(Boolean));
  const thawRoots = new Set(thawable.filter(Boolean));
  const candidates = [];
  const rootOf = new Map(); // mesh -> losmaakbaar object waar het onder valt
  // visit(o) = kan o met alles eronder weg (samengevoegd)? Verzamelt onderweg de samen te voegen meshes.
  // Een object staat vast als het zelf vastgezet is of in een tak zit die three.js overslaat.
  const visit = (o, inSkippedBranch, thawRoot) => {
    if (excluded.has(o) || isDynamic(o) || !o.visible) return false;
    if (thawRoots.has(o)) thawRoot = o;
    const skipped = inSkippedBranch || o.matrixWorldAutoUpdate === false;
    const frozen = skipped || o.matrixAutoUpdate === false;
    let allKids = true;
    for (const c of o.children) if (!visit(c, skipped, thawRoot)) allKids = false;
    if (!frozen || !allKids) return false;
    if (o.isMesh) {
      if (!mergeableMesh(o)) return false;
      candidates.push(o);
      if (thawRoot) rootOf.set(o, thawRoot);
      return true;
    }
    return o.isGroup; // lege groepen mogen mee; lampen, camera's, markeringen e.d. niet
  };
  scene.children.forEach((c) => visit(c, false, null));

  // groeperen per vak, materiaal, schaduw en attributen
  const groups = new Map();
  const center = new THREE.Vector3();
  for (const o of candidates) {
    center.copy(o.geometry.boundingSphere.center).applyMatrix4(o.matrixWorld);
    const tx = Math.floor(center.x / TILE);
    const tz = Math.floor(center.z / TILE);
    const g = worldGeometry(o);
    const key = `${tx},${tz}|${o.material.uuid}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}|${o.renderOrder}|${signature(g)}`;
    let grp = groups.get(key);
    if (!grp) groups.set(key, (grp = { material: o.material, cast: o.castShadow, receive: o.receiveShadow, renderOrder: o.renderOrder, geos: [], srcs: [] }));
    grp.geos.push(g);
    grp.srcs.push(o);
  }

  const container = new THREE.Group();
  container.name = 'merged-static';
  let made = 0;
  for (const grp of groups.values()) {
    if (grp.srcs.length < 2) continue; // één los mesh: laten staan
    const merged = BufferGeometryUtils.mergeGeometries(grp.geos, false);
    if (!merged) continue;
    // per losmaakbaar object onthouden welk stuk (bereik van hoekpunten) van hem is
    let start = 0;
    grp.srcs.forEach((o, i) => {
      const count = grp.geos[i].attributes.position.count;
      const root = rootOf.get(o);
      if (root) (root.userData.mergedParts = root.userData.mergedParts || []).push({ src: o, parent: o.parent, geo: merged, start, count });
      start += count;
    });
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, grp.material);
    mesh.castShadow = grp.cast;
    mesh.receiveShadow = grp.receive;
    mesh.renderOrder = grp.renderOrder;
    container.add(mesh);
    made++;
    for (const o of grp.srcs) {
      if (o.parent) o.parent.remove(o);
      mergedAway.push(o);
    }
  }
  container.updateMatrixWorld(true);
  container.traverse((c) => { c.matrixAutoUpdate = false; c.matrixWorldAutoUpdate = false; });
  scene.add(container);
  container.matrixWorldAutoUpdate = false;
  return { candidates: candidates.length, merged: mergedAway.length, meshes: made };
}
