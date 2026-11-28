import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat } from './scene-setup.js';
import { WATER_LEVEL, ringSamples } from './roads.js';
import { hardColliders, registerDestructible, destructibles, syncInstancedDestructible } from './demolition.js';
import { getTerrainHeight } from './terrain.js';
import { tagMap } from './map-tags.js';

// =========================================================
// VISKRAAMPJE LANGS DE KUSTWEG (noordkust, oostkant): een klein houten kraampje in de berm aan de zeekant,
// met een grindstrook ervoor om even te stoppen en een bootje op een aanhangertje ernaast.
// Lokaal: lx langs de weg, lz van de zee (-) naar de weg (+)
// =========================================================
function signTexture(text, bg, fg) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillText(text, 256, 68);
  const tex = Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace });
  tex.needsUpdate = true;
  return tex;
}
const SIGN_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };

function buildBeachFishShack() {
  // het punt van de kustweg; het kraampje staat in de berm aan de zeekant
  let rs = ringSamples[0];
  let bd = Infinity;
  ringSamples.forEach((s) => {
    const d = Math.hypot(s.x - 115, s.z + 220);
    if (d < bd) { bd = d; rs = s; }
  });
  const side = rs.x * rs.nx + rs.z * rs.nz >= 0 ? 1 : -1; // naar buiten = naar zee
  const ox = rs.nx * side;
  const oz = rs.nz * side;
  const tx = -oz; // langs het strand
  const tz = ox;
  const STALL_D = rs.halfWidth + 7.5; // vanaf het midden van de weg: wegrand + grindstrook + kraampje
  const cx = rs.x + ox * STALL_D;
  const cz = rs.z + oz * STALL_D;
  // lokaal -> wereld: lx langs de weg, lz richting de weg (+)
  const toWorld = (lx, lz) => ({ x: cx + tx * lx - ox * lz, z: cz + tz * lx - oz * lz });
  const facingLand = Math.atan2(-ox, -oz); // de voorkant van het kraampje kijkt naar de weg
  const sandY = (x, z) => Math.max(getTerrainHeight(x, z), WATER_LEVEL + 0.15);
  // grindstrook tussen de weg en het kraampje (volgt het terrein)
  {
    const x0 = -9;
    const x1 = 9;
    const z0 = 1.6;
    const z1 = 6.6;
    const nx = 12;
    const nz = 3;
    const pos = [];
    const idx = [];
    for (let j = 0; j <= nz; j++) {
      for (let i = 0; i <= nx; i++) {
        const p = toWorld(x0 + ((x1 - x0) * i) / nx, z0 + ((z1 - z0) * j) / nz);
        pos.push(p.x, getTerrainHeight(p.x, p.z) + 0.06, p.z);
      }
    }
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i;
        const b = a + nx + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    if (geo.attributes.normal.getY(0) < 0) {
      for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]];
      geo.setIndex(idx);
      geo.computeVertexNormals();
    }
    const gravel = new THREE.Mesh(geo, makeToonMat(0xcdb894));
    gravel.receiveShadow = true;
    scene.add(gravel);
  }

  // eerst de plek vrijmaken van wilde bomen en struiken
  for (let i = destructibles.length - 1; i >= 0; i--) {
    const d = destructibles[i];
    if (d.kind !== 'tree' && d.kind !== 'shrub') continue;
    if (Math.hypot(d.x - cx, d.z - cz) > 11) continue;
    if (d.instRefs) {
      d.mesh.scale.setScalar(0);
      syncInstancedDestructible(d);
    } else if (d.mesh && d.mesh.parent) {
      d.mesh.parent.remove(d.mesh);
    }
    destructibles.splice(i, 1);
  }

  const woodMat = makeToonMat(0x8a6a44);
  const woodDark = makeToonMat(0x5c432b);
  const whiteMat = makeToonMat(0xf4f1ea);
  const blueMat = makeToonMat(0x2f6fa8);

  // ---- Het kraampje op een houten vlonder ----
  {
    const base = toWorld(0, 0);
    const by = sandY(base.x, base.z);
    const shack = tagMap(new THREE.Group(), 'shop');
    shack.position.set(base.x, by, base.z);
    shack.rotation.y = facingLand;
    scene.add(shack);
    const deck = createOutlinedMesh(new THREE.BoxGeometry(4.6, 0.25, 4.0), woodMat, 0.02, false, true);
    deck.position.set(0, 0.12, 0.3);
    shack.add(deck);
    const body = createOutlinedMesh(new THREE.BoxGeometry(3.2, 2.3, 2.2), makeToonMat(0x3f6b8a), 0.035);
    body.position.set(0, 1.4, -0.4);
    shack.add(body);
    const roof = createOutlinedMesh(new THREE.BoxGeometry(3.7, 0.16, 2.8), whiteMat, 0.025);
    roof.position.set(0, 2.62, -0.3);
    shack.add(roof);
    for (let k = 0; k < 5; k++) {
      const strip = createOutlinedMesh(new THREE.BoxGeometry(0.66, 0.05, 1.1), k % 2 ? whiteMat : blueMat, 0.01, false);
      strip.position.set(-1.32 + k * 0.66, 2.15, 1.15);
      strip.rotation.x = 0.28;
      shack.add(strip);
    }
    const opening = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.9), makeToonMat(0x2a2522));
    opening.position.set(0, 1.65, 0.71);
    shack.add(opening);
    const counter = createOutlinedMesh(new THREE.BoxGeometry(2.8, 0.9, 0.6), whiteMat, 0.02);
    counter.position.set(0, 0.7, 1.0);
    shack.add(counter);
    const ice = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.06, 0.45), makeToonMat(0xdff2f6));
    ice.position.set(0, 1.18, 1.0);
    shack.add(ice);
    const fishMats = [makeToonMat(0x8fa6b8), makeToonMat(0xc8756a), makeToonMat(0x9aa88a)];
    for (let k = 0; k < 6; k++) {
      const fish = createOutlinedMesh(new THREE.SphereGeometry(0.15, 7, 5), fishMats[k % 3], 0.01, false);
      fish.scale.set(2.0, 0.55, 0.8);
      fish.position.set(-1.0 + k * 0.4, 1.26, 0.95 + (k % 2) * 0.12);
      shack.add(fish);
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.5), new THREE.MeshBasicMaterial({ map: signTexture('FRESH FISH', '#2f6fa8', '#ffffff'), ...SIGN_OPTS }));
    sign.position.set(0, 2.95, 0.78);
    shack.add(sign);
    const signBack = createOutlinedMesh(new THREE.BoxGeometry(2.95, 0.6, 0.06), woodDark, 0.012, false);
    signBack.position.set(0, 2.95, 0.73);
    shack.add(signBack);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffe08a }));
    lamp.position.set(1.1, 2.0, 1.3);
    shack.add(lamp);
    hardColliders.push({ x: base.x, z: base.z, r: 2.0 });
  }
  // een paar kisten bij het kraampje (los, omrijdbaar)
  [[-2.9, 1.2], [2.8, 1.6]].forEach(([lx, lz]) => {
    const p = toWorld(lx, lz);
    const y = sandY(p.x, p.z);
    const crate = new THREE.Group();
    const box = createOutlinedMesh(new THREE.BoxGeometry(0.9, 0.45, 0.6), woodMat, 0.012, false);
    box.position.y = 0.23;
    crate.add(box);
    const ice = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.05, 0.5), makeToonMat(0xdff2f6));
    ice.position.y = 0.46;
    crate.add(ice);
    crate.position.set(p.x, y, p.z);
    crate.rotation.y = facingLand + (Math.random() - 0.5) * 0.6;
    scene.add(crate);
    registerDestructible(crate, p.x, y, p.z, 0.5, 'small', 3, 'Fish crate');
  });

  // ---- Een bootje op een aanhangertje naast het kraampje ----
  {
    const p = toWorld(5.8, -0.6);
    const y = sandY(p.x, p.z) + 0.55; // op het aanhangertje
    const trailer = new THREE.Group();
    const frame = createOutlinedMesh(new THREE.BoxGeometry(1.4, 0.12, 3.6), makeToonMat(0x3a3f45), 0.015, false);
    frame.position.y = 0.45;
    trailer.add(frame);
    [-0.8, 0.8].forEach((sx) => {
      const wheel = createOutlinedMesh(new THREE.CylinderGeometry(0.32, 0.32, 0.18, 10), makeToonMat(0x2b2b2b), 0.015, false);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx, 0.32, 0.3);
      trailer.add(wheel);
    });
    const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.4), makeToonMat(0x3a3f45));
    tongue.position.set(0, 0.42, 2.4);
    trailer.add(tongue);
    trailer.position.set(p.x, y - 0.55, p.z);
    trailer.rotation.y = facingLand + Math.PI / 2;
    scene.add(trailer);
    const boat = new THREE.Group();
    const hull = createOutlinedMesh(new THREE.BoxGeometry(1.6, 0.7, 3.6), makeToonMat(0xf4f1ea), 0.03);
    hull.position.y = 0.35;
    boat.add(hull);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.14, 3.62), makeToonMat(0xa3263a));
    stripe.position.y = 0.5;
    boat.add(stripe);
    const bow = createOutlinedMesh(new THREE.ConeGeometry(0.8, 1.2, 4), makeToonMat(0xf4f1ea), 0.02);
    bow.rotation.x = -Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.scale.set(1, 1, 0.55);
    bow.position.set(0, 0.35, -2.3);
    boat.add(bow);
    const inside = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 3.3), makeToonMat(0xc9a26a));
    inside.position.y = 0.66;
    boat.add(inside);
    [-0.4, 0.7].forEach((oz2) => {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.3), woodMat);
      seat.position.set(0, 0.72, oz2);
      boat.add(seat);
    });
    [-1, 1].forEach((sd) => {
      const oar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 2.6), woodDark);
      oar.position.set(sd * 0.45, 0.8, 0.2);
      oar.rotation.y = sd * 0.15;
      boat.add(oar);
    });
    boat.position.set(p.x, y, p.z);
    boat.rotation.y = facingLand + Math.PI / 2;
    scene.add(boat);
    hardColliders.push({ x: p.x, z: p.z, r: 1.5 });
  }
}
buildBeachFishShack();
