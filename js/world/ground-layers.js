// Lagen die op het terrein liggen (erven, paden): ze volgen elke glooiing en liggen nooit onder het getekende terrein
// (getTerrainCoverHeight, punten om de meter). Gebruikt door de boerderijen en de lobster shack.
import * as THREE from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { scene } from '../core/scene-setup.js';
import { getTerrainCoverHeight } from './terrain.js';

// Grond van een erfje als vlak in een losse vorm (punten lokaal), over het terrein gelegd
export function drapePolygon(toWorld, pts, mat, lift = 0.06) {
  const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
  // in driehoeken van hooguit 1 m, zodat het erfje elke glooiing volgt (anders steekt het gras erdoorheen)
  const geo = new TessellateModifier(1.0, 10).modify(new THREE.ShapeGeometry(shape, 8).toNonIndexed());
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const w = toWorld(pos.getX(i), pos.getY(i));
    pos.setXYZ(i, w.x, getTerrainCoverHeight(w.x, w.z) + lift, w.z);
  }
  geo.computeVertexNormals();
  if (geo.attributes.normal.getY(0) < 0) {
    for (let k = 0; k < pos.count; k += 3) {
      const ax = pos.getX(k + 1), ay = pos.getY(k + 1), az = pos.getZ(k + 1);
      pos.setXYZ(k + 1, pos.getX(k + 2), pos.getY(k + 2), pos.getZ(k + 2));
      pos.setXYZ(k + 2, ax, ay, az);
    }
    geo.computeVertexNormals();
  }
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  scene.add(m);
  return m;
}
// Grindpad langs een lijn (punten lokaal), om de meter over het terrein gelegd
export function drapeLane(toWorld, pts, width, mat, lift = 0.07) {
  // vloeiende lijn door de punten (geen knikken), om de 0,8 m
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const n = Math.max(2, Math.ceil(curve.getLength() / 0.8));
  const samples = curve.getSpacedPoints(n).map((v) => [v.x, v.z]);
  const pos = [];
  const idx = [];
  samples.forEach(([x, z], i) => {
    const [px, pz] = samples[Math.max(0, i - 1)];
    const [nx, nz] = samples[Math.min(samples.length - 1, i + 1)];
    const tx = nx - px, tz = nz - pz;
    const tl = Math.hypot(tx, tz) || 1;
    const ox = (-tz / tl) * width / 2, oz = (tx / tl) * width / 2;
    const across = Math.max(2, Math.ceil(width)); // ook dwars om de meter, zodat het pad over een bolling blijft liggen
    for (let k = 0; k <= across; k++) {
      const f = 1 - (2 * k) / across;
      const w = toWorld(x + ox * f, z + oz * f);
      pos.push(w.x, getTerrainCoverHeight(w.x, w.z) + lift, w.z);
    }
    if (i) {
      const a0 = (i - 1) * (across + 1), b0 = i * (across + 1);
      for (let k = 0; k < across; k++) idx.push(a0 + k, a0 + k + 1, b0 + k, b0 + k, a0 + k + 1, b0 + k + 1);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  if (geo.attributes.normal.getY(0) < 0) {
    for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]];
    geo.setIndex(idx);
    geo.computeVertexNormals();
  }
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  scene.add(m);
  return m;
}
