import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, bakeOutlineScale, addOutline } from '../core/scene-setup.js';
import { ruralLots } from '../world/water-lots.js';
import { hardColliders, registerDestructible, destructibles, syncInstancedDestructible } from '../physics/demolition.js';
import { PARK_BAY_W, PARK_BAY_D, markBay } from './town.js';
import { tagMap } from '../core/map-tags.js';
import { fitText, signTexture as canvasTexture } from '../core/sign-text.js';

// =========================================================
// VISKRAAMPJE AAN DE KUSTWEG (noordkust, oostkant): een grindplateau dicht bij de weg, met een korte
// oprit en twee parkeervakken links. Het kraampje staat rechts achterin met de voorkant naar de oprit
// (zichtbaar vanaf de weg); ervoor een picknicktafel met parasol, ernaast een bootje op een aanhangertje
// met kreeftenkooien en tonnen. Aan de oprit een paal met een visbord.
// Lokaal: lx langs de weg, lz richting de weg (+). De oprit komt binnen op lx = 0.
//   plateau x -12..12, z -7..5
// =========================================================
const lot = ruralLots.find((l) => l.type === 'fishstall');

function signTexture(text, bg, fg, w = 512, h = 128, font = 64) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = fg;
  fitText(ctx, text, w / 2, h / 2, w, h, { maxPx: font });
  return canvasTexture(c);
}
function menuTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2b3a30';
  ctx.fillRect(0, 0, 256, 320);
  // krijtbord: één groot woord (FISH) en daaronder drie getekende vissen (geen menuregels: te klein om te lezen)
  ctx.fillStyle = '#f6f2ea';
  fitText(ctx, 'FISH', 128, 70, 252, 128);
  [['#e8a070', 152], ['#f6f2ea', 210], ['#8fd0e8', 268]].forEach(([col, y], i) => {
    const x = 128 + (i % 2 ? 14 : -14);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(x - 8, y, 56, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 40, y);
    ctx.lineTo(x + 76, y - 20);
    ctx.lineTo(x + 76, y + 20);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2b3a30';
    ctx.beginPath();
    ctx.arc(x - 44, y - 5, 4.5, 0, Math.PI * 2);
    ctx.fill();
  });
  return canvasTexture(c);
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
  // los object dat je om kunt rijden (in lokale coördinaten opgebouwd, in wereldcoördinaten geplaatst)
  const loose = (obj, lx, lz, rotY, r, label) => {
    const p = toWorld(lx, lz);
    obj.position.set(p.x, surfaceY + 0.02, p.z);
    obj.rotation.y = lot.yaw + rotY;
    scene.add(obj);
    registerDestructible(obj, p.x, surfaceY + 0.02, p.z, r, 'small', 4, label);
  };

  // wilde bomen en struiken op het plateau en de oprit weghalen
  for (let i = destructibles.length - 1; i >= 0; i--) {
    const d = destructibles[i];
    if (d.kind !== 'tree' && d.kind !== 'shrub') continue;
    const dx = d.x - lot.x;
    const dz = d.z - lot.z;
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    if (lx < -13.5 || lx > 13.5 || lz < -8 || lz > 12) continue;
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
  const redMat = makeToonMat(0xc8473a);
  const ropeMat = makeToonMat(0xc9b07a);

  // ---- Grindplateau ----
  const slabH = 3.0;
  const plaza = tagMap(new THREE.Mesh(new THREE.BoxGeometry(24, slabH, 12), registerSeasonalMat(0xcdb894, 0xe8eff6)), 'paved');
  plaza.position.set(0, -slabH / 2 + 0.02, -1);
  plaza.receiveShadow = true;
  g.add(plaza);

  // ---- Twee parkeervakken links (neus naar achteren, houten stootbalken) ----
  const BX0 = -10.6;
  for (let k = 0; k <= 2; k++) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.14, PARK_BAY_D), whiteMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(BX0 + k * PARK_BAY_W, 0.04, -6.6 + PARK_BAY_D / 2);
    g.add(line);
    if (k < 2) {
      const stop = createOutlinedMesh(new THREE.BoxGeometry(1.6, 0.14, 0.22), woodDark, 0.012, false);
      stop.position.set(BX0 + (k + 0.5) * PARK_BAY_W, 0.09, -6.15);
      g.add(stop);
      markBay(stop, -6.6 + PARK_BAY_D / 2);
    }
  }

  // ---- Het kraampje rechts achterin (groter), met de voorkant naar de oprit ----
  const SX = 4.8;
  const SZ = -4.0;
  {
    const shack = tagMap(new THREE.Group(), 'shop');
    shack.position.set(SX, 0.02, SZ);
    g.add(shack);
    const deck = createOutlinedMesh(new THREE.BoxGeometry(6.4, 0.24, 4.6), woodMat, 0.02, false, true);
    deck.position.set(0, 0.12, 0.3);
    shack.add(deck);
    // houten planken-look: donkere naden over de vlonder
    for (let k = -2; k <= 2; k++) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.01, 0.04), woodDark);
      seam.position.set(0, 0.245, 0.3 + k * 0.85);
      shack.add(seam);
    }
    const body = createOutlinedMesh(new THREE.BoxGeometry(4.6, 2.7, 2.9), makeToonMat(0x3f6b8a), 0.035);
    body.position.set(0, 1.59, -0.6);
    shack.add(body);
    // witte hoeklatten en een witte plint
    [-2.27, 2.27].forEach((x) => {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.7, 0.12), whiteMat);
      trim.position.set(x, 1.59, 0.86);
      shack.add(trim);
    });
    // zadeldak met overstek
    const roofMat = makeToonMat(0x6d7a84);
    [-1, 1].forEach((sd) => {
      const half = createOutlinedMesh(new THREE.BoxGeometry(5.3, 0.14, 2.1), roofMat, 0.025);
      half.position.set(0, 3.25, -0.6 + sd * 0.92);
      half.rotation.x = sd * 0.42;
      shack.add(half);
    });
    // driehoekige gevels onder het zadeldak
    const gableShape = new THREE.Shape([new THREE.Vector2(-1.5, 0), new THREE.Vector2(1.5, 0), new THREE.Vector2(0, 0.62)]);
    const gable = createOutlinedMesh(new THREE.ExtrudeGeometry(gableShape, { depth: 4.5, bevelEnabled: false }), makeToonMat(0x3f6b8a), 0.02, false);
    gable.rotation.y = Math.PI / 2;
    gable.position.set(-2.25, 2.94, -0.6);
    shack.add(gable);
    // gestreepte luifel boven het loket
    for (let k = 0; k < 7; k++) {
      const strip = createOutlinedMesh(new THREE.BoxGeometry(0.66, 0.05, 1.3), k % 2 ? whiteMat : blueMat, 0.01, false);
      strip.position.set(-1.98 + k * 0.66, 2.45, 1.4);
      strip.rotation.x = 0.3;
      shack.add(strip);
    }
    const opening = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.0), makeToonMat(0x2a2522));
    opening.position.set(0, 1.85, 0.86);
    shack.add(opening);
    // toonbank met ijs en vis
    const counter = createOutlinedMesh(new THREE.BoxGeometry(4.0, 0.95, 0.7), whiteMat, 0.02);
    counter.position.set(0, 0.72, 1.25);
    shack.add(counter);
    const ice = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.06, 0.55), makeToonMat(0xdff2f6));
    ice.position.set(0, 1.22, 1.25);
    shack.add(ice);
    const fishMats = [makeToonMat(0x8fa6b8), makeToonMat(0xc8756a), makeToonMat(0x9aa88a)];
    for (let k = 0; k < 10; k++) {
      const fish = createOutlinedMesh(new THREE.SphereGeometry(0.15, 7, 5), fishMats[k % 3], 0.01, false);
      fish.scale.set(2.0, 0.55, 0.8);
      bakeOutlineScale(fish); // lijn rondom even dik
      fish.position.set(-1.6 + k * 0.36, 1.3, 1.18 + (k % 2) * 0.14);
      shack.add(fish);
    }
    // weegschaal op de toonbank
    const scale = createOutlinedMesh(new THREE.BoxGeometry(0.4, 0.22, 0.3), redMat, 0.01, false);
    scale.position.set(1.75, 1.36, 1.15);
    shack.add(scale);
    // bord bovenop de nok (stond eerst half in het voordak, zodat de tekst wegviel)
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.7), new THREE.MeshBasicMaterial({ map: signTexture('FRESH FISH', '#2f6fa8', '#ffffff', 696, 128, 80), ...SIGN_OPTS }));
    sign.position.set(0, 4.05, -0.52);
    shack.add(sign);
    const signBack = createOutlinedMesh(new THREE.BoxGeometry(3.95, 0.82, 0.06), woodDark, 0.012, false);
    signBack.position.set(0, 4.05, -0.57);
    shack.add(signBack);
    // lampjes onder de luifel
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe08a });
    [-1.4, 0, 1.4].forEach((x) => {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), lampMat);
      lamp.position.set(x, 2.15, 1.7);
      shack.add(lamp);
    });
    // boeien en een reddingsboei aan de zijwand
    [[2.32, 2.0, -0.2, redMat], [2.32, 1.2, -1.2, makeToonMat(0xf2c230)]].forEach(([x, y, z, m]) => {
      const buoy = createOutlinedMesh(new THREE.SphereGeometry(0.25, 8, 6), m, 0.012, false);
      buoy.position.set(x + 0.15, y, z);
      shack.add(buoy);
    });
    const ring = createOutlinedMesh(new THREE.TorusGeometry(0.38, 0.1, 6, 14), whiteMat, 0.012, false);
    ring.position.set(-2.4, 1.9, -0.6);
    ring.rotation.y = Math.PI / 2;
    shack.add(ring);
    // visnet over een paar haken aan de achterwand
    const net = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.4), new THREE.MeshBasicMaterial({ color: 0x4f5d55, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    net.position.set(-2.33, 1.4, -0.9);
    net.rotation.y = -Math.PI / 2;
    shack.add(net);
    // vlaggenlijn van de nok naar een paal op de vlonder
    const pole = createOutlinedMesh(new THREE.CylinderGeometry(0.06, 0.07, 3.0, 6), woodDark, 0.01, false);
    pole.position.set(-3.0, 1.6, 2.2);
    shack.add(pole);
    const flagCols = [redMat, whiteMat, blueMat, makeToonMat(0xf2c230)];
    for (let k = 0; k < 8; k++) {
      const t = (k + 0.5) / 8;
      const flag = addOutline(new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.3, 3), flagCols[k % 4]), 0.016);
      flag.rotation.x = Math.PI;
      flag.position.set(-3.0 + t * 3.0, 3.05 - Math.sin(t * Math.PI) * 0.35 + t * 0.1, 2.2 - t * 2.8);
      shack.add(flag);
    }
    collide(SX - 1.2, SZ - 0.6, 1.7);
    collide(SX + 1.2, SZ - 0.6, 1.7);
  }

  // ---- Los spul dat je om kunt rijden ----
  // kisten met ijs links van het kraampje
  const crate = () => {
    const o = new THREE.Group();
    const box = createOutlinedMesh(new THREE.BoxGeometry(0.9, 0.45, 0.6), woodMat, 0.012, false);
    box.position.y = 0.23;
    o.add(box);
    const ice = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.05, 0.5), makeToonMat(0xdff2f6));
    ice.position.y = 0.46;
    o.add(ice);
    return o;
  };
  loose(crate(), 0.9, -2.6, 0.2, 0.5, 'Fish crate');
  loose(crate(), 0.8, -3.6, -0.15, 0.5, 'Fish crate');
  // menubord (krijtbord) naast het loket
  {
    const o = new THREE.Group();
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.0), new THREE.MeshBasicMaterial({ map: menuTexture(), ...SIGN_OPTS }));
    face.position.set(0, 0.62, 0.2);
    face.rotation.x = -0.25;
    o.add(face);
    const frame = createOutlinedMesh(new THREE.BoxGeometry(0.9, 1.1, 0.06), woodDark, 0.012, false);
    frame.position.set(0, 0.6, 0.17);
    frame.rotation.x = -0.25;
    o.add(frame);
    const back = createOutlinedMesh(new THREE.BoxGeometry(0.9, 1.1, 0.06), woodDark, 0.012, false);
    back.position.set(0, 0.6, -0.17);
    back.rotation.x = 0.25;
    o.add(back);
    loose(o, 1.4, -0.9, 0.35, 0.5, 'Menu board');
  }
  // picknicktafel met parasol rechts voor het kraampje
  {
    const o = new THREE.Group();
    const top = createOutlinedMesh(new THREE.BoxGeometry(1.9, 0.08, 0.8), woodMat, 0.012, false);
    top.position.y = 0.76;
    o.add(top);
    [-0.65, 0.65].forEach((z) => {
      const bench = createOutlinedMesh(new THREE.BoxGeometry(1.9, 0.06, 0.28), woodMat, 0.01, false);
      bench.position.set(0, 0.45, z);
      o.add(bench);
    });
    [-0.75, 0.75].forEach((x) => {
      const leg = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.76, 1.6), woodDark), 0.021);
      leg.position.set(x, 0.38, 0);
      o.add(leg);
    });
    const stick = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.3, 6), whiteMat), 0.014);
    stick.position.y = 1.15;
    o.add(stick);
    const shade = createOutlinedMesh(new THREE.ConeGeometry(1.3, 0.45, 8), blueMat, 0.025, false);
    shade.position.y = 2.25;
    o.add(shade);
    loose(o, 8.2, 2.4, 0.15, 1.0, 'Picnic table');
  }
  // paal met visbord aan de oprit, goed zichtbaar vanaf de weg
  {
    const o = new THREE.Group();
    const post = createOutlinedMesh(new THREE.CylinderGeometry(0.09, 0.1, 2.6, 6), woodDark, 0.012, false);
    post.position.y = 1.3;
    o.add(post);
    const fishSign = new THREE.Group();
    const bodyMat = makeToonMat(0x2f6fa8);
    const fbody = createOutlinedMesh(new THREE.SphereGeometry(0.5, 10, 7), bodyMat, 0.02, false);
    fbody.scale.set(1.7, 0.75, 0.16);
    bakeOutlineScale(fbody); // lijn rondom even dik
    fishSign.add(fbody);
    const tail = createOutlinedMesh(new THREE.ConeGeometry(0.4, 0.55, 3), bodyMat, 0.02, false);
    tail.rotation.z = Math.PI / 2;
    tail.scale.z = 0.3;
    tail.position.x = -1.0;
    fishSign.add(tail);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), whiteMat);
    eye.position.set(0.55, 0.1, 0.09);
    fishSign.add(eye);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.3), new THREE.MeshBasicMaterial({ map: signTexture('FISH', '#2f6fa8', '#ffffff', 294, 80, 64), ...SIGN_OPTS }));
    label.position.set(-0.05, -0.05, 0.09);
    fishSign.add(label);
    const label2 = label.clone();
    label2.rotation.y = Math.PI;
    label2.position.z = -0.09;
    fishSign.add(label2);
    fishSign.position.y = 2.75;
    o.add(fishSign);
    loose(o, 4.6, 4.3, 0, 0.4, 'Road sign');
  }

  // ---- Bootje op een aanhangertje rechts naast het kraampje, met kreeftenkooien en tonnen ----
  {
    const BXr = 10.4;
    const BZr = -2.6;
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
    const tongue = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.4), makeToonMat(0x3a3f45)), 0.016);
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
      const seat = addOutline(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.3), woodMat), 0.018);
      seat.position.set(0, 0.72, oz);
      boat.add(seat);
    });
    [-1, 1].forEach((sd) => {
      const oar = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 2.6), woodDark), 0.015);
      oar.position.set(sd * 0.45, 0.8, 0.2);
      oar.rotation.y = sd * 0.15;
      boat.add(oar);
    });
    // opgerold touw in de boot
    const coil = addOutline(new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 5, 12), ropeMat), 0.018);
    coil.rotation.x = Math.PI / 2;
    coil.position.set(0.2, 0.75, 1.3);
    boat.add(coil);
    boat.position.set(BXr, 0.57, BZr);
    g.add(boat);
    collide(BXr, BZr, 1.5);
  }
  // kreeftenkooien (gestapeld) en tonnen naast het bootje
  const trap = () => {
    const o = new THREE.Group();
    const cage = createOutlinedMesh(new THREE.BoxGeometry(0.9, 0.5, 0.6), makeToonMat(0x6f8f6a), 0.012, false);
    cage.position.y = 0.25;
    o.add(cage);
    const rim = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.06, 0.64), woodMat), 0.018);
    rim.position.y = 0.5;
    o.add(rim);
    const buoy = createOutlinedMesh(new THREE.SphereGeometry(0.14, 6, 5), redMat, 0.01, false);
    buoy.position.set(0.3, 0.62, 0);
    o.add(buoy);
    return o;
  };
  loose(trap(), 11.4, 1.4, 0.1, 0.5, 'Lobster trap');
  loose(trap(), 11.2, 2.5, -0.3, 0.5, 'Lobster trap');
  const barrel = () => {
    const o = new THREE.Group();
    const b = createOutlinedMesh(new THREE.CylinderGeometry(0.32, 0.32, 0.9, 10), makeToonMat(0x7a5232), 0.015, false);
    b.position.y = 0.45;
    o.add(b);
    [0.2, 0.7].forEach((y) => {
      const hoop = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.335, 0.05, 10), makeToonMat(0x3a3f45)), 0.017);
      hoop.position.y = y;
      o.add(hoop);
    });
    return o;
  };
  loose(barrel(), 11.2, -5.4, 0, 0.4, 'Barrel');
  loose(barrel(), 10.4, -5.8, 0, 0.4, 'Barrel');
}
buildFishStall();
