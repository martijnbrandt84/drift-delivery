// =========================================================
// SAMENVOEGEN VAN STILSTAANDE ONDERDELEN (prestaties)
// Elk zichtbaar mesh is één tekenopdracht; de wereld had er per beeld zo'n 10.000. Na het vastzetten
// (core/static.js) voegt mergeStaticWorld alle vaste meshes per vak van TILE meter samen: per vak één mesh per
// materiaal (en schaduwinstelling). De lijnen delen één materiaal en worden zo per vak één object.
//
// Niet samengevoegd: alles wat beweegt of verandert (markDynamic, ook als alleen de zichtbaarheid verandert),
// alles wat je omver kunt rijden, de seizoens- en nachtlijsten (via `exclude`), doorzichtige materialen,
// instanced meshes en hele grote vlakken (terrein, zee).
// Kleur per hoekpunt: materialen die alleen in kleur verschillen (toon of basic, zonder textuur) delen per vak één
// mesh; hun kleur gaat in de hoekpunten (attribuut color) en het gedeelde materiaal is wit met vertexColors. Wat
// van kleur wisselt (seizoen, nacht, knipperlampjes: mutableMats in scene-setup.js) houdt zijn eigen materiaal,
// zodat de wissel gewoon doorwerkt. tools/tests/merge.test.mjs controleert dat de code later niets meer verandert
// aan een samengevoegd origineel, en dat de kleur van een ingebakken materiaal nooit verandert.
// =========================================================
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { isDynamic } from './static.js';
import { screenK } from './detail-lod.js';

export const TILE = 96;
const MAX_PART = 36; // grotere vormen (terrein, zee) niet samenvoegen
export const mergedAway = []; // de originelen die zijn samengevoegd (voor de test)
export const bakedColors = new Map(); // materiaal -> kleur bij het inbakken (de test controleert dat die zo blijft)

// Lijnen ver weg: een lijn van ~5 cm is op 200 m nog geen 0,2 pixel. De lijnen (BackSide) van een vak verder dan
// OUTLINE_FAR worden niet getekend (cameralaag, zoals core/detail-lod.js). updateTileOutlines in de gameloop.
// Ook de lijnen van instanced groen (per groep, vanaf de dichtstbijzijnde rand van de groep).
export const OUTLINE_FAR = 250;
export const tileOutlines = []; // { mesh, x, z, r, on }: lijnen van vakken en van instanced groen
let outlineTick = 0;
export function updateTileOutlines(px, pz, force = false) {
  if (!force && (outlineTick++ % 10) !== 0) return;
  const k = screenK(); // groter scherm: lijnen tot verder weg (core/detail-lod.js)
  for (const t of tileOutlines) {
    const on = (t.x - px) ** 2 + (t.z - pz) ** 2 < (OUTLINE_FAR * k + t.r) ** 2; // vanaf de dichtstbijzijnde rand
    if (on === t.on) continue;
    t.on = on;
    if (on) t.mesh.layers.enable(0); else t.mesh.layers.disable(0);
  }
}

// Kan de kleur van dit materiaal in de hoekpunten? Dan telt alleen de rest van het materiaal (styleKey).
const defaultCompile = THREE.Material.prototype.onBeforeCompile;
function bakeable(m, mutable) {
  if (!(m.isMeshToonMaterial || m.isMeshBasicMaterial) || m.map || m.alphaMap || m.vertexColors) return false;
  if (mutable.has(m) || m.onBeforeCompile !== defaultCompile || m.userData.keepAttributes) return false;
  return true;
}
const styleKeys = new WeakMap();
function styleKey(m) {
  let k = styleKeys.get(m);
  if (!k) {
    const j = m.toJSON();
    for (const n of ['uuid', 'name', 'color', 'userData', 'metadata', 'textures', 'images']) delete j[n];
    k = JSON.stringify(j);
    styleKeys.set(m, k);
  }
  return k;
}
const bakedMats = new Map(); // styleKey -> gedeeld wit materiaal met vertexColors
function bakedMaterial(m) {
  const k = styleKey(m);
  let b = bakedMats.get(k);
  if (!b) {
    b = m.clone();
    b.color.setRGB(1, 1, 1);
    b.vertexColors = true;
    b.name = 'baked';
    bakedMats.set(k, b);
  }
  return b;
}

// Kan dit mesh samengevoegd worden? (los van zijn kinderen)
function mergeableMesh(o) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material)) return false;
  if (o.userData.noMerge || o.morphTargetInfluences) return false;
  const m = o.material;
  if (!m || m.transparent) return false; // doorzichtig: volgorde van tekenen telt, niet samenvoegen
  const g = o.geometry;
  if (!g || !g.attributes.position || g.morphAttributes.position) return false;
  if (!g.boundingSphere) g.computeBoundingSphere();
  if (g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() > MAX_PART) return false; // terrein, zee
  return true;
}

// Vorm in wereldcoördinaten, met alleen de attributen die het materiaal gebruikt
function worldGeometry(o, bake) {
  const m = o.material;
  let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
  for (const name of Object.keys(g.attributes)) {
    if (name === 'position' || name === 'normal') continue;
    if (name === 'uv' && (m.map || m.alphaMap || m.normalMap)) continue;
    if (name === 'color' && m.vertexColors) continue;
    if (m.userData.keepAttributes && m.userData.keepAttributes.includes(name)) continue; // bijv. winId (core/window-lights.js)
    g.deleteAttribute(name);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  if (bake) {
    // de kleur van het materiaal (lineair, zoals three.js hem bewaart) in elk hoekpunt
    const n = g.attributes.position.count;
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { c[i * 3] = m.color.r; c[i * 3 + 1] = m.color.g; c[i * 3 + 2] = m.color.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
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
// layers: lijsten die als geheel aan/uit gaan (de kronen van de loofbomen in de winter). Wat daaronder valt wordt
// apart per vak samengevoegd en het samengevoegde mesh komt in dezelfde lijst, zodat aan/uit blijft werken. De
// originelen blijven in de lijst staan (na thaw horen hun meshes er weer onder).
export function mergeStaticWorld(scene, exclude = [], thawable = [], layers = [], mutable = new Set()) {
  scene.updateMatrixWorld(true);
  const excluded = new Set(exclude.filter(Boolean));
  const layerOf = new Map();
  layers.forEach((list, li) => list.slice().forEach((o) => o && o.traverse((c) => { if (c.isMesh) layerOf.set(c, li); })));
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
    const bake = bakeable(o.material, mutable);
    const g = worldGeometry(o, bake);
    const mat = bake ? bakedMaterial(o.material) : o.material;
    if (bake) bakedColors.set(o.material, o.material.color.getHex());
    const layer = layerOf.has(o) ? layerOf.get(o) : -1;
    const key = `${tx},${tz}|${mat.uuid}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}|${o.renderOrder}|${signature(g)}|L${layer}`;
    let grp = groups.get(key);
    if (!grp) groups.set(key, (grp = { material: mat, cast: o.castShadow, receive: o.receiveShadow, renderOrder: o.renderOrder, layer, geos: [], srcs: [] }));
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
    if (grp.material.side === THREE.BackSide && grp.material.isMeshBasicMaterial) {
      tileOutlines.push({ mesh, x: merged.boundingSphere.center.x, z: merged.boundingSphere.center.z, r: merged.boundingSphere.radius, on: true });
    }
    if (grp.layer >= 0) layers[grp.layer].push(mesh); // gaat mee aan/uit met de rest van de lijst
    made++;
    for (const o of grp.srcs) {
      if (o.parent) o.parent.remove(o);
      mergedAway.push(o);
    }
  }
  // de lijnen van instanced groen (bomen, struiken, riet, pompoenen) vallen onder dezelfde regel
  scene.traverse((o) => {
    if (!o.isInstancedMesh || o.userData.noFarLines || o.material.side !== THREE.BackSide || !o.material.isMeshBasicMaterial) return;
    if (!o.boundingSphere) o.computeBoundingSphere();
    const c = o.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
    tileOutlines.push({ mesh: o, x: c.x, z: c.z, r: o.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis(), on: true });
  });
  container.updateMatrixWorld(true);
  container.traverse((c) => { c.matrixAutoUpdate = false; c.matrixWorldAutoUpdate = false; });
  scene.add(container);
  container.matrixWorldAutoUpdate = false;
  return { candidates: candidates.length, merged: mergedAway.length, meshes: made };
}
