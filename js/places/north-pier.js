import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, bakeOutlineScale, addOutline, addFrameOutline, outlineFor } from '../core/scene-setup.js';
import { ruralLots } from '../world/water-lots.js';
import { hardColliders, registerDestructible, destructibles, syncInstancedDestructible } from '../physics/demolition.js';
import { PARK_BAY_W, PARK_BAY_D, markBay, houseWindows, warmWindowMat } from './town.js';
import { tagMap } from '../core/map-tags.js';
import { declareScale } from '../core/scale.js';
import { fitText, signTexture as canvasTexture } from '../core/sign-text.js';
import { getTerrainHeight } from '../world/terrain.js';
import { drapeLane } from '../world/ground-layers.js';

// =========================================================
// LOBSTER SHACK OP DE KAAP (noordkust, oostkant; gekozen ontwerp VA): een plek om naartoe te gaan, een visje te halen
// en uit te waaien. Aan de weg een grindplein met zes parkeervakken en de rode lobster shack (planken met latten,
// puntgevel naar de weg met het bord, loket met blauw-witte luifel, keukenschoorsteen), ervoor een terras met
// picknicktafels onder lichtslingers. Achter het plein loopt het land op tot een kaap van ~6 m met de zee erachter:
// een pad met lantaarntjes over de kaap naar het strand.
// Lokaal: lx langs de weg, lz richting de weg (+); de oprit komt binnen op lx = 0.
//   plein        x -17..14, z -9..5.5      vakken x -16..-0.4 (zes), neus naar achteren
//   lobster shack x 4.5..12.5, z -7.5..-1.5  terras x 4..13, z -1.5..3.5
//   pad          van de achterhoek van het plein (13, -8) over de kaap naar het strand (2, -46)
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
  // krijtbord: één groot woord en daaronder drie getekende vissen (geen menuregels: te klein om te lezen)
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

// het pad de kaap op en de weide (lokaal)
const PATH = [[13, -8.5], [14.2, -14], [12.5, -22], [8.5, -30], [5, -37], [3, -42], [2.2, -46.5]]; // over de kaap naar het strand
function distToPath(lx, lz) {
  let best = Infinity;
  for (let k = 0; k < PATH.length - 1; k++) {
    const [ax, az] = PATH[k];
    const [bx, bz] = PATH[k + 1];
    const l2 = (bx - ax) ** 2 + (bz - az) ** 2;
    const t = Math.max(0, Math.min(1, ((lx - ax) * (bx - ax) + (lz - az) * (bz - az)) / l2));
    best = Math.min(best, Math.hypot(lx - ax - t * (bx - ax), lz - az - t * (bz - az)));
  }
  return best;
}

function buildLobsterShack() {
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
  const groundAt = (lx, lz) => {
    const p = toWorld(lx, lz);
    return getTerrainHeight(p.x, p.z);
  };
  // los object dat je om kunt rijden; op het plein of (op de kaap) op het terrein
  const loose = (obj, lx, lz, rotY, r, label, onTerrain = false) => {
    const p = toWorld(lx, lz);
    const y = onTerrain ? groundAt(lx, lz) : surfaceY + 0.02;
    obj.position.set(p.x, y, p.z);
    obj.rotation.y = lot.yaw + rotY;
    scene.add(obj);
    registerDestructible(obj, p.x, y, p.z, r, 'small', 4, label);
  };
  const box = (parent, w, h, d, mat, x, y, z, line = true) => {
    const m = line ? createOutlinedMesh(new THREE.BoxGeometry(w, h, d), mat, outlineFor(Math.cbrt(w * h * d)), false) : new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  // wilde bomen en struiken van het plein, het pad en de weide weghalen
  for (let i = destructibles.length - 1; i >= 0; i--) {
    const d = destructibles[i];
    if (d.kind !== 'tree' && d.kind !== 'shrub') continue;
    const dx = d.x - lot.x;
    const dz = d.z - lot.z;
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const onPlaza = lx > -18.5 && lx < 16 && lz > -16 && lz < 12; // ook een strook achter de shack
    const onPath = distToPath(lx, lz) < 3.5;
    if (!onPlaza && !onPath) continue;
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
  const creamMat = makeToonMat(0xf7ead9);
  const blueMat = makeToonMat(0x2f6fa8);
  const redMat = makeToonMat(0xc8473a);
  const shackRed = makeToonMat(0xb84a39);
  const shackSeam = makeToonMat(0x8f3427);
  const stoneMat = makeToonMat(0x8d8578);
  const brickMat = makeToonMat(0xa8432f);
  const roofMat = registerSeasonalMat(0x4a4a4a, 0xf2f7fc);
  const gravelMat = registerSeasonalMat(0xcdb894, 0xe8eff6);
  const bulbMats = [new THREE.MeshBasicMaterial({ color: 0xffe08a }), new THREE.MeshBasicMaterial({ color: 0xffb3d1 }), new THREE.MeshBasicMaterial({ color: 0xa8e6f0 })];

  // ---- Grindplein aan de weg ----
  const slabH = 3.0;
  const plaza = tagMap(new THREE.Mesh(new THREE.BoxGeometry(31, slabH, 14.5), gravelMat), 'paved');
  plaza.position.set(-1.5, -slabH / 2 + 0.02, -1.75);
  plaza.receiveShadow = true;
  g.add(plaza);

  // ---- Zes parkeervakken links (neus naar achteren, houten stootbalken) ----
  const BX0 = -16.0;
  for (let k = 0; k <= 6; k++) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.14, PARK_BAY_D), whiteMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(BX0 + k * PARK_BAY_W, 0.04, -8.6 + PARK_BAY_D / 2);
    g.add(line);
    if (k < 6) {
      const stop = createOutlinedMesh(new THREE.BoxGeometry(1.6, 0.14, 0.22), woodDark, 0.012, false);
      stop.position.set(BX0 + (k + 0.5) * PARK_BAY_W, 0.09, -8.15);
      g.add(stop);
      markBay(stop, -8.6 + PARK_BAY_D / 2);
    }
  }

  // ---- De lobster shack: puntgevel naar de weg ----
  const SX = 8.5;
  const SZ = -4.5;
  const W = 8.0, D = 6.0, WALL = 3.6, RISE = 2.4;
  {
    const shack = tagMap(new THREE.Group(), 'shop');
    shack.position.set(SX, 0.02, SZ);
    g.add(shack);
    box(shack, W + 0.3, 0.7, D + 0.3, stoneMat, 0, 0.05, 0);
    box(shack, W, WALL, D, shackRed, 0, 0.4 + WALL / 2, 0);
    // latten over de planken (verticaal), op alle vier de gevels
    const battens = [];
    for (let x = -W / 2 + 0.3; x < W / 2 - 0.1; x += 0.45) {
      battens.push(new THREE.BoxGeometry(0.08, WALL, 0.04).translate(x, 0.4 + WALL / 2, D / 2 + 0.02));
      battens.push(new THREE.BoxGeometry(0.08, WALL, 0.04).translate(x, 0.4 + WALL / 2, -D / 2 - 0.02));
    }
    for (let z = -D / 2 + 0.3; z < D / 2 - 0.1; z += 0.45) {
      battens.push(new THREE.BoxGeometry(0.04, WALL, 0.08).translate(W / 2 + 0.02, 0.4 + WALL / 2, z));
      battens.push(new THREE.BoxGeometry(0.04, WALL, 0.08).translate(-W / 2 - 0.02, 0.4 + WALL / 2, z));
    }
    shack.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(battens), shackSeam));
    // kopgevels (driehoek) en zadeldak met crème lijst, nok langs z
    const tri = new THREE.Shape([new THREE.Vector2(-W / 2, 0), new THREE.Vector2(W / 2, 0), new THREE.Vector2(0, RISE)]);
    const triGeo = new THREE.ExtrudeGeometry(tri, { depth: D, bevelEnabled: false }).translate(0, 0, -D / 2);
    const gable = createOutlinedMesh(triGeo, shackRed, 0.03, false);
    gable.position.y = 0.4 + WALL;
    shack.add(gable);
    const over = 0.5;
    const sl = Math.hypot(W / 2 + over, RISE * (W / 2 + over) / (W / 2));
    const rcx = (W / 2 + over) / 2; // midden van een dakvlak (van de goot tot de nok)
    const rcy = 0.4 + WALL + (RISE - (over * RISE) / (W / 2)) / 2 + 0.1;
    [-1, 1].forEach((sd) => {
      const half = createOutlinedMesh(new THREE.BoxGeometry(sl, 0.22, D + 0.9), roofMat, 0.03);
      half.position.set(sd * rcx, rcy, 0);
      half.rotation.z = -sd * Math.atan2(RISE, W / 2);
      shack.add(half);
      [D / 2 + 0.45, -D / 2 - 0.45].forEach((fz) => {
        const trim = createOutlinedMesh(new THREE.BoxGeometry(sl, 0.26, 0.12), creamMat, 0.012, false);
        trim.position.set(sd * rcx, rcy - 0.02, fz);
        trim.rotation.z = -sd * Math.atan2(RISE, W / 2);
        shack.add(trim);
      });
    });
    // bord LOBSTER SHACK in de punt van de gevel
    const signW = 4.4, signH = 1.0;
    const SIGN_Y = 0.4 + WALL + 0.35; // laag in de punt, vrij van de dakrand (beter leesbaar)
    box(shack, signW + 0.2, signH + 0.2, 0.12, woodDark, 0, SIGN_Y, D / 2 + 0.08);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), new THREE.MeshBasicMaterial({ map: signTexture('LOBSTER SHACK', '#fdf8ee', '#b8412f', 1024, 232, 170), ...SIGN_OPTS }));
    sign.position.set(0, SIGN_Y, D / 2 + 0.15);
    shack.add(sign);
    // loket (links) met toonbank, vis op ijs en een blauw-witte luifel
    const LX = -1.6;
    box(shack, 3.6, 1.7, 0.12, creamMat, LX, 2.05, D / 2 + 0.03);
    const opening = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 1.45), makeToonMat(0x2a2522));
    opening.position.set(LX, 2.05, D / 2 + 0.1);
    shack.add(opening);
    box(shack, 3.9, 0.12, 0.7, woodMat, LX, 1.18, D / 2 + 0.35);
    const ice = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.06, 0.5), makeToonMat(0xdff2f6));
    ice.position.set(LX, 1.27, D / 2 + 0.35);
    shack.add(ice);
    const fishMats = [makeToonMat(0x8fa6b8), makeToonMat(0xc8756a), makeToonMat(0xd94e3a)];
    for (let k = 0; k < 8; k++) {
      const fish = createOutlinedMesh(new THREE.SphereGeometry(0.15, 7, 5), fishMats[k % 3], 0.01, false);
      fish.scale.set(k % 3 === 2 ? 1.2 : 2.0, 0.55, 0.8); // de rode zijn kreeften
      bakeOutlineScale(fish);
      fish.position.set(LX - 1.4 + k * 0.4, 1.36, D / 2 + 0.3 + (k % 2) * 0.12);
      shack.add(fish);
    }
    for (let k = 0; k < 6; k++) {
      const strip = createOutlinedMesh(new THREE.BoxGeometry(0.66, 0.05, 1.2), k % 2 ? whiteMat : blueMat, 0.01, false);
      strip.position.set(LX - 1.65 + k * 0.66, 3.2, D / 2 + 0.55);
      strip.rotation.x = 0.35;
      shack.add(strip);
    }
    // deur (rechts) met kozijn, en een raam ernaast
    box(shack, 1.4, 2.55, 0.12, creamMat, 2.4, 0.4 + 1.27, D / 2 + 0.03);
    box(shack, 1.1, 2.4, 0.1, blueMat, 2.4, 0.4 + 1.2, D / 2 + 0.09);
    const knob = createOutlinedMesh(new THREE.SphereGeometry(0.06, 6, 5), makeToonMat(0xd9a640), 0.006, false);
    knob.position.set(2.8, 1.5, D / 2 + 0.17);
    shack.add(knob);
    // ramen in de zijgevels (licht 's avonds)
    [[W / 2 + 0.06, -1.2, Math.PI / 2], [W / 2 + 0.06, 1.4, Math.PI / 2], [-W / 2 - 0.06, 0.2, -Math.PI / 2]].forEach(([x, z, ry]) => {
      const fr = createOutlinedMesh(new THREE.BoxGeometry(1.5, 1.7, 0.1), creamMat, 0.012, false);
      fr.position.set(x, 2.15, z);
      fr.rotation.y = ry;
      shack.add(fr);
      const gl = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.45), warmWindowMat));
      gl.position.set(x + Math.sign(x) * 0.06, 2.15, z);
      gl.rotation.y = ry;
      shack.add(gl);
      houseWindows.push({ mesh: gl, timer: Math.random() * 10 });
    });
    // keukenschoorsteen van baksteen tegen de rechter zijgevel
    box(shack, 0.8, WALL + RISE + 1.2, 0.8, brickMat, W / 2 + 0.4, (WALL + RISE + 1.2) / 2, -1.6);
    box(shack, 1.0, 0.16, 1.0, makeToonMat(0x7e3122), W / 2 + 0.4, WALL + RISE + 1.28, -1.6);
    // boeien en een reddingsboei aan de linker zijgevel
    [[0xd94e3a, 2.6, 1.8], [0xf2c230, 2.6, 1.1], [0xffffff, 2.6, 0.4]].forEach(([col, y, z]) => {
      const b = createOutlinedMesh(new THREE.SphereGeometry(0.22, 8, 6).scale(0.85, 1.2, 0.85), makeToonMat(col), 0.01, false);
      b.position.set(-W / 2 - 0.25, y, z);
      shack.add(b);
    });
    const ring = createOutlinedMesh(new THREE.TorusGeometry(0.38, 0.1, 6, 14), redMat, 0.012, false);
    ring.position.set(-W / 2 - 0.12, 2.0, -1.6);
    ring.rotation.y = Math.PI / 2;
    shack.add(ring);
    // lampjes onder de luifel
    [-2.8, -1.6, -0.4].forEach((x) => {
      const lamp = addOutline(new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), bulbMats[0]), 0.012);
      lamp.position.set(x, 2.95, D / 2 + 0.9);
      shack.add(lamp);
    });
    declareScale(shack, { kind: 'work', door: 2.4, doorW: 1.1, window: 1.45 });
    // botsrand: de shack en de schoorsteen
    [-2.4, 0, 2.4].forEach((dx) => collide(SX + dx, SZ, 3.05));
  }

  // ---- Terras voor de shack: vlonder met picknicktafels onder lichtslingers ----
  {
    const TX0 = 4.0, TX1 = 13.0, TZ0 = -1.5, TZ1 = 3.6;
    const deck = createOutlinedMesh(new THREE.BoxGeometry(TX1 - TX0, 0.26, TZ1 - TZ0), woodMat, 0.02, false, true);
    deck.position.set((TX0 + TX1) / 2, 0.13, (TZ0 + TZ1) / 2);
    g.add(deck);
    const seams = [];
    for (let z = TZ0 + 0.5; z < TZ1; z += 0.5) seams.push(new THREE.BoxGeometry(TX1 - TX0 - 0.1, 0.01, 0.04).translate((TX0 + TX1) / 2, 0.265, z));
    g.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(seams), woodDark));
    // palen met lichtslingers: van de voorkant van de gevel naar twee palen aan de voorkant van het terras
    const posts = [[TX0 + 0.2, TZ1 - 0.2], [TX1 - 0.2, TZ1 - 0.2]];
    posts.forEach(([px, pz]) => {
      const post = createOutlinedMesh(new THREE.CylinderGeometry(0.07, 0.08, 3.3, 6), woodDark, 0.01, false);
      post.position.set(px, 1.9, pz);
      g.add(post);
      collide(px, pz, 0.25);
    });
    const eave = [[SX - 3.9, 3.9, SZ + 3.3], [SX + 3.9, 3.9, SZ + 3.3]];
    const strand = (a, b, sag) => {
      const n = Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.6);
      const pts = [];
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t));
      }
      const wire = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, 0.015, 4), woodDark);
      g.add(wire);
      pts.forEach((p, k) => {
        if (k === 0 || k === n) return;
        const bulb = addOutline(new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 5), bulbMats[k % 3]), 0.01);
        bulb.position.copy(p).add(new THREE.Vector3(0, -0.08, 0));
        g.add(bulb);
      });
    };
    const top = (p) => [p[0], 3.45, p[1]];
    strand(top(posts[0]), top(posts[1]), 0.35);
    strand(eave[0], top(posts[0]), 0.25);
    strand(eave[1], top(posts[1]), 0.25);
    strand(eave[0], top(posts[1]), 0.4);
  }

  // ---- Picknicktafel (met of zonder parasol); los, omver te rijden ----
  const picnic = (umbrella, umbrellaMat = blueMat) => {
    const o = new THREE.Group();
    box(o, 1.9, 0.08, 0.8, woodMat, 0, 0.76, 0, true);
    [-0.65, 0.65].forEach((z) => box(o, 1.9, 0.06, 0.28, woodMat, 0, 0.45, z, true));
    [-0.75, 0.75].forEach((x) => {
      const leg = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.76, 1.6), woodDark), 0.021);
      leg.position.set(x, 0.38, 0);
      o.add(leg);
    });
    if (umbrella) {
      const stick = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.3, 6), whiteMat), 0.014);
      stick.position.y = 1.15;
      o.add(stick);
      const shade = createOutlinedMesh(new THREE.ConeGeometry(1.3, 0.45, 8), umbrellaMat, 0.025, false);
      shade.position.y = 2.25;
      o.add(shade);
    }
    return o;
  };
  loose(picnic(true), 6.3, 1.2, 0.1, 1.0, 'Picnic table');
  loose(picnic(true, redMat), 10.6, 1.4, -0.12, 1.0, 'Picnic table');

  // ---- Los spul: kisten met ijs, krijtbord, kreeftenkooien en tonnen ----
  const crate = () => {
    const o = new THREE.Group();
    box(o, 0.9, 0.45, 0.6, woodMat, 0, 0.23, 0);
    const ice = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.05, 0.5), makeToonMat(0xdff2f6));
    ice.position.y = 0.46;
    o.add(ice);
    return o;
  };
  loose(crate(), 3.4, -1.0, 0.2, 0.5, 'Fish crate');
  loose(crate(), 3.2, -2.1, -0.15, 0.5, 'Fish crate');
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
    loose(o, 3.3, 3.8, 0.35, 0.5, 'Menu board');
  }
  const trap = () => {
    const o = new THREE.Group();
    box(o, 0.9, 0.5, 0.6, makeToonMat(0x6f8f6a), 0, 0.25, 0);
    const rim = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.06, 0.64), woodMat), 0.018);
    rim.position.y = 0.5;
    o.add(rim);
    const buoy = createOutlinedMesh(new THREE.SphereGeometry(0.14, 6, 5), redMat, 0.01, false);
    buoy.position.set(0.3, 0.62, 0);
    o.add(buoy);
    return o;
  };
  loose(trap(), 13.3, -0.6, 0.1, 0.5, 'Lobster trap');
  loose(trap(), 13.2, 0.5, -0.3, 0.5, 'Lobster trap');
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
  loose(barrel(), 3.6, -7.8, 0, 0.4, 'Barrel');
  loose(barrel(), 2.9, -8.3, 0, 0.4, 'Barrel');

  // ---- Paal met visbord bij de oprit, goed zichtbaar vanaf de weg ----
  {
    const o = new THREE.Group();
    const post = createOutlinedMesh(new THREE.CylinderGeometry(0.09, 0.1, 2.6, 6), woodDark, 0.012, false);
    post.position.y = 1.3;
    o.add(post);
    const fishSign = new THREE.Group();
    const fbody = createOutlinedMesh(new THREE.SphereGeometry(0.5, 10, 7), blueMat, 0.02, false);
    fbody.scale.set(1.7, 0.75, 0.16);
    bakeOutlineScale(fbody);
    fishSign.add(fbody);
    const tail = createOutlinedMesh(new THREE.ConeGeometry(0.4, 0.55, 3), blueMat, 0.02, false);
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
    loose(o, -5.2, 4.8, 0, 0.4, 'Road sign');
  }

  // ---- Pad de kaap op, met lantaarntjes ----
  drapeLane(toWorld, PATH, 2.4, gravelMat, 0.07);
  const lantern = () => {
    const o = new THREE.Group();
    const post = createOutlinedMesh(new THREE.CylinderGeometry(0.05, 0.06, 1.1, 6), woodDark, 0.008, false);
    post.position.y = 0.55;
    o.add(post);
    const glow = createOutlinedMesh(new THREE.BoxGeometry(0.2, 0.26, 0.2), bulbMats[0], 0.01, false);
    glow.position.y = 1.2;
    o.add(glow);
    const cap = createOutlinedMesh(new THREE.ConeGeometry(0.2, 0.16, 4), woodDark, 0.008, false);
    cap.rotation.y = Math.PI / 4;
    cap.position.y = 1.41;
    o.add(cap);
    return o;
  };
  [[15.8, -13.5], [14.2, -22.5], [10.4, -30.2], [6.8, -37.6]].forEach(([lx, lz]) => loose(lantern(), lx, lz, 0, 0.3, 'Garden lantern', true));
}
buildLobsterShack();
