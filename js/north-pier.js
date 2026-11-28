import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat } from './scene-setup.js';
import { ruralLots } from './water-lots.js';
import { hardColliders, registerDestructible, destructibles, syncInstancedDestructible } from './demolition.js';
import { PARK_BAY_W, PARK_BAY_D } from './town.js';
import { tagMap } from './map-tags.js';

// =========================================================
// VISKRAAMPJE AAN DE KUSTWEG (noordkust, oostkant): een klein grindplateau een eind van de weg af, met een
// eigen oprit en twee parkeervakken. Het kraampje staat rechts achterin met de voorkant naar de oprit (zichtbaar
// vanaf de weg); ernaast een bootje op een aanhangertje langs de achterrand.
// Lokaal: lx langs de weg, lz richting de weg (+). De oprit komt binnen op lx = 0.
//   plateau x -9..9, z -6..5
// =========================================================
const lot = ruralLots.find((l) => l.type === 'fishstall');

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

function buildFishStall() {
  if (!lot) return;
  const c = Math.cos(lot.yaw);
  const s = Math.sin(lot.yaw);
  const toWorld = (lx, lz) => ({ x: lot.x + lx * c + lz * s, z: lot.z - lx * s + lz * c });
  const surfaceY = lot.roadY - 0.02;
  const g = new THREE.Group();
  g.position.set(lot.x, surfaceY, lot.z);
  g.rotation.y = lot.yaw;
  scene.add(g);
  const collide = (lx, lz, r) => {
    const p = toWorld(lx, lz);
    hardColliders.push({ x: p.x, z: p.z, r });
  };

  // wilde bomen en struiken op het plateau weghalen
  for (let i = destructibles.length - 1; i >= 0; i--) {
    const d = destructibles[i];
    if (d.kind !== 'tree' && d.kind !== 'shrub') continue;
    const dx = d.x - lot.x;
    const dz = d.z - lot.z;
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    if (lx < -10 || lx > 10 || lz < -7 || lz > 14) continue;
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

  // ---- Grindplateau ----
  const slabH = 3.0;
  const plaza = tagMap(new THREE.Mesh(new THREE.BoxGeometry(18, slabH, 11), registerSeasonalMat(0xcdb894, 0xe8eff6)), 'paved');
  plaza.position.set(0, -slabH / 2 + 0.02, -0.5);
  plaza.receiveShadow = true;
  g.add(plaza);

  // ---- Twee parkeervakken links (neus naar achteren, houten stootbalken) ----
  const BX0 = -8.4;
  for (let k = 0; k <= 2; k++) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.14, PARK_BAY_D), whiteMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(BX0 + k * PARK_BAY_W, 0.04, -5.6 + PARK_BAY_D / 2);
    g.add(line);
    if (k < 2) {
      const stop = createOutlinedMesh(new THREE.BoxGeometry(1.6, 0.14, 0.22), woodDark, 0.012, false);
      stop.position.set(BX0 + (k + 0.5) * PARK_BAY_W, 0.09, -5.15);
      g.add(stop);
    }
  }

  // ---- Het kraampje rechts achterin, met de voorkant naar de oprit ----
  const SX = 4.6;
  const SZ = -3.6;
  {
    const shack = tagMap(new THREE.Group(), 'shop');
    shack.position.set(SX, 0.02, SZ);
    g.add(shack);
    const deck = createOutlinedMesh(new THREE.BoxGeometry(4.6, 0.22, 3.6), woodMat, 0.02, false, true);
    deck.position.set(0, 0.11, 0.2);
    shack.add(deck);
    const body = createOutlinedMesh(new THREE.BoxGeometry(3.2, 2.3, 2.2), makeToonMat(0x3f6b8a), 0.035);
    body.position.set(0, 1.37, -0.45);
    shack.add(body);
    const roof = createOutlinedMesh(new THREE.BoxGeometry(3.7, 0.16, 2.8), whiteMat, 0.025);
    roof.position.set(0, 2.6, -0.35);
    shack.add(roof);
    for (let k = 0; k < 5; k++) {
      const strip = createOutlinedMesh(new THREE.BoxGeometry(0.66, 0.05, 1.1), k % 2 ? whiteMat : blueMat, 0.01, false);
      strip.position.set(-1.32 + k * 0.66, 2.13, 1.1);
      strip.rotation.x = 0.28;
      shack.add(strip);
    }
    const opening = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.9), makeToonMat(0x2a2522));
    opening.position.set(0, 1.62, 0.66);
    shack.add(opening);
    const counter = createOutlinedMesh(new THREE.BoxGeometry(2.8, 0.9, 0.6), whiteMat, 0.02);
    counter.position.set(0, 0.67, 0.95);
    shack.add(counter);
    const ice = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.06, 0.45), makeToonMat(0xdff2f6));
    ice.position.set(0, 1.15, 0.95);
    shack.add(ice);
    const fishMats = [makeToonMat(0x8fa6b8), makeToonMat(0xc8756a), makeToonMat(0x9aa88a)];
    for (let k = 0; k < 6; k++) {
      const fish = createOutlinedMesh(new THREE.SphereGeometry(0.15, 7, 5), fishMats[k % 3], 0.01, false);
      fish.scale.set(2.0, 0.55, 0.8);
      fish.position.set(-1.0 + k * 0.4, 1.23, 0.9 + (k % 2) * 0.12);
      shack.add(fish);
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.5), new THREE.MeshBasicMaterial({ map: signTexture('FRESH FISH', '#2f6fa8', '#ffffff'), ...SIGN_OPTS }));
    sign.position.set(0, 2.92, 0.73);
    shack.add(sign);
    const signBack = createOutlinedMesh(new THREE.BoxGeometry(2.95, 0.6, 0.06), woodDark, 0.012, false);
    signBack.position.set(0, 2.92, 0.68);
    shack.add(signBack);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffe08a }));
    lamp.position.set(1.1, 1.98, 1.25);
    shack.add(lamp);
    collide(SX, SZ - 0.3, 2.0);
  }
  // kisten met ijs naast het kraampje (los, omrijdbaar)
  [[SX - 2.9, SZ + 1.1], [SX - 2.7, SZ - 0.2]].forEach(([lx, lz]) => {
    const p = toWorld(lx, lz);
    const crate = new THREE.Group();
    const box = createOutlinedMesh(new THREE.BoxGeometry(0.9, 0.45, 0.6), woodMat, 0.012, false);
    box.position.y = 0.23;
    crate.add(box);
    const ice = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.05, 0.5), makeToonMat(0xdff2f6));
    ice.position.y = 0.46;
    crate.add(ice);
    crate.position.set(p.x, surfaceY + 0.02, p.z);
    crate.rotation.y = lot.yaw + (Math.random() - 0.5) * 0.6;
    scene.add(crate);
    registerDestructible(crate, p.x, surfaceY + 0.02, p.z, 0.5, 'small', 3, 'Fish crate');
  });

  // ---- Bootje op een aanhangertje rechts naast het kraampje, langs de achterrand ----
  {
    const BXr = 8.0;
    const BZr = -1.0;
    const trailer = new THREE.Group();
    const frame = createOutlinedMesh(new THREE.BoxGeometry(1.4, 0.12, 3.6), makeToonMat(0x3a3f45), 0.015, false);
    frame.position.y = 0.45;
    trailer.add(frame);
    [-0.8, 0.8].forEach((sx) => {
      const wheel = createOutlinedMesh(new THREE.CylinderGeometry(0.32, 0.32, 0.18, 10), makeToonMat(0x2b2b2b), 0.015, false);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx, 0.32, -0.3);
      trailer.add(wheel);
    });
    const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.4), makeToonMat(0x3a3f45));
    tongue.position.set(0, 0.42, 2.4);
    trailer.add(tongue);
    trailer.position.set(BXr, 0.02, BZr);
    g.add(trailer);
    const boat = new THREE.Group();
    const hull = createOutlinedMesh(new THREE.BoxGeometry(1.6, 0.7, 3.6), whiteMat, 0.03);
    hull.position.y = 0.35;
    boat.add(hull);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.14, 3.62), makeToonMat(0xa3263a));
    stripe.position.y = 0.5;
    boat.add(stripe);
    const bow = createOutlinedMesh(new THREE.ConeGeometry(0.8, 1.2, 4), whiteMat, 0.02);
    bow.rotation.x = -Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.scale.set(1, 1, 0.55);
    bow.position.set(0, 0.35, -2.3);
    boat.add(bow);
    const inside = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 3.3), makeToonMat(0xc9a26a));
    inside.position.y = 0.66;
    boat.add(inside);
    [-0.4, 0.7].forEach((oz) => {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.3), woodMat);
      seat.position.set(0, 0.72, oz);
      boat.add(seat);
    });
    [-1, 1].forEach((sd) => {
      const oar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 2.6), woodDark);
      oar.position.set(sd * 0.45, 0.8, 0.2);
      oar.rotation.y = sd * 0.15;
      boat.add(oar);
    });
    boat.position.set(BXr, 0.57, BZr);
    g.add(boat);
    collide(BXr, BZr, 1.5);
  }
}
buildFishStall();
