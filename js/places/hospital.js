import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, addOutline, addFrameOutline } from '../core/scene-setup.js';
import { ruralLots } from '../world/water-lots.js';
import { hardColliders } from '../physics/demolition.js';
import { houseWindows, warmWindowMat, PARK_BAY_W, PARK_BAY_D, PARK_AISLE, markBay, createBenchAt, createTrashBinAt, createSmashableStreetLampAt } from './town.js';
import { box, texturedBlock, windowUnit, createHydrant } from './downtown-kit.js';
import { siteHydrants } from './site-hydrants.js';
import { dressRoof, roofSeed } from './roof-kit.js';
import { createShrubFast } from '../world/props.js';
import { tagMap } from '../core/map-tags.js';
import { plantForestPatch, lotBoxDist, edgeWobble } from '../world/island-scenery.js';
import { fitText, signCanvas, signTexture } from '../core/sign-text.js';
import { declareScale } from '../core/scale.js';
import { getTerrainHeight } from '../world/terrain.js';

// =========================================================
// PINEWOOD COMMUNITY HOSPITAL (ontwerp H2, modern streekziekenhuis): laag, stenen voet, houten gevelbekleding en
// bronzen kozijnen. In het midden een glazen hal van twee lagen onder een diep, plat dak; ervoor een overkapping over
// de afzetstrook (4,5 m vrij) met de naam op de dakrand. Links de poliklinieken (1 laag), achter de hal de
// beddenvleugel (2 lagen), rechts de spoedeisende hulp met een ambulancegarage (twee roldeuren) en een rood
// ambulancedak met EMERGENCY. Compact (gevel 48 m), recht op de weg erachter, met bos tussen gebouw en weg.
// Lokaal: x 0 = de ingang, z 0 = de gevel, +z naar Willow Pond. Hospital Drive komt zonder keerlus van voren recht op
// de ingang uit, als een T op de rijbaan langs de gevel (daar keer je, onder de overkapping zet je af).
//   stoep           z 0 .. 2 langs de gevel
//   rijbaan         z 2 .. 9,3 (PARK_AISLE, twee richtingen) van x -24 tot 50,6; de weg komt op x 0 aan
//   parkeren        rechts x 29 .. 49,8 (8 vakken), links x -20,8 .. -10,4 (4 vakken), z 9,3 .. 13,9
//   poliklinieken   x -21 .. -7, z -10 .. 0      hal x -7 .. 7, z -7 .. 0      beddenvleugel x -13 .. 13, z -18 .. -6
//   SEH             x 7 .. 27, z -10 .. 0        helikopterplatform (41, -9)
// =========================================================
const lot = ruralLots.find((l) => l.type === 'hospital');
const SIGN_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };

// naam op een dakrand: canvas in de verhouding van het vlak
function nameplate(text, w, h, bg, fg, stroke = true, font = {}) {
  const c = signCanvas(w, h, 2048);
  const x = c.getContext('2d');
  x.fillStyle = bg;
  x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = fg;
  x.strokeStyle = '#2a1810';
  x.lineWidth = Math.max(3, c.height * 0.05);
  fitText(x, text, c.width / 2, c.height / 2, c.width * 0.94, c.height * 0.8, { stroke, ...font });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: signTexture(c), ...SIGN_OPTS }));
}

function buildHospital() {
  if (!lot) return;
  const surfaceY = lot.roadY - 0.02;
  const c = Math.cos(lot.yaw);
  const s = Math.sin(lot.yaw);
  // Hospital Drive komt aan op lokaal (0, 9,3): recht voor de ingang
  const OX = 0;
  const toWorld = (lx, lz) => ({ x: lot.x + (lx + OX) * c + lz * s, z: lot.z - (lx + OX) * s + lz * c });
  const g = new THREE.Group();
  const o = toWorld(0, 0);
  g.position.set(o.x, surfaceY, o.z);
  g.rotation.y = lot.yaw;
  scene.add(g);
  const collide = (lx, lz, r) => {
    const p = toWorld(lx, lz);
    hardColliders.push({ x: p.x, z: p.z, r });
  };
  // botsranden voor een blok: een rij cirkels langs de lange kant
  const collideBox = (x0, x1, z0, z1) => {
    const w = x1 - x0, d = z1 - z0;
    const r = Math.min(w, d) / 2;
    const n = Math.max(1, Math.ceil(Math.max(w, d) / (r * 1.4)));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      if (w >= d) collide(x0 + t * w, (z0 + z1) / 2, r * 1.05);
      else collide((x0 + x1) / 2, z0 + t * d, r * 1.05);
    }
  };

  const STONE = 0xcdbb9c, STONE_D = 0xb5a282, WOOD = 0x9a6a3e, BRONZE = 0x4a3b2e, RED = 0xc8202a;
  const stoneMat = makeToonMat(STONE_D);
  const bronzeMat = makeToonMat(BRONZE);
  const darkMat = makeToonMat(0x2f2a26);
  const steelMat = makeToonMat(0x9aa0a3);
  const redMat = makeToonMat(RED);
  const lineMat = makeToonMat(0xf2ede4);
  const asphaltMat = makeToonMat(0x4a474c);
  const paveMat = registerSeasonalMat(0xd8cfc0, 0xeef4fa);
  const roofMat = registerSeasonalMat(0x4d4f52, 0xf2f6fb);
  const glassMat = makeToonMat(0x7fa6b4);
  const Y0 = 0.3;
  const bronzeWin = { frame: BRONZE, sill: false, cross: false };

  // ---- Verharding: rijbaan langs de gevel en de parkeerrijen; stoep langs de gevel ----
  const slabH = 3.2;
  const slab = (x0, x1, z0, z1, mat, tag = 'paved', top = 0) => {
    const m = tagMap(new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, slabH, z1 - z0), mat), tag);
    m.position.set((x0 + x1) / 2, top - slabH / 2, (z0 + z1) / 2);
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  const AISLE_Z0 = 2.0, AISLE_Z1 = AISLE_Z0 + PARK_AISLE; // 2 .. 9,3
  const ROW_Z1 = AISLE_Z1 + PARK_BAY_D;                   // 13,9
  const LEFT_X0 = -10.4 - 4 * PARK_BAY_W, RIGHT_X0 = 29.0, RIGHT_N = 8;
  slab(LEFT_X0 - 3.2, RIGHT_X0 + RIGHT_N * PARK_BAY_W + 0.6, AISLE_Z0, AISLE_Z1, asphaltMat);
  // Hospital Drive komt van voren recht op de ingang uit (een T op de rijbaan); het asfalt sluit op de weg aan
  slab(-4.8, 4.8, AISLE_Z1 - 0.5, AISLE_Z1 + 1.2, asphaltMat);
  slab(LEFT_X0 - 0.3, -10.4 + 0.3, AISLE_Z1, ROW_Z1 + 0.3, asphaltMat);
  slab(RIGHT_X0 - 0.3, RIGHT_X0 + RIGHT_N * PARK_BAY_W + 0.3, AISLE_Z1, ROW_Z1 + 0.3, asphaltMat);
  slab(-22, 28, 0, AISLE_Z0, paveMat, 'paved', 0.12);

  // ---- Gebouw ----
  const hosp = tagMap(new THREE.Group(), 'civic');
  declareScale(hosp, { kind: 'work', floors: 2, door: 2.5, doorW: 2.4, window: 1.8, ground: 4.0, floor: 3.4 });
  g.add(hosp);
  const sideGroup = (sd, x, z) => {
    const side = new THREE.Group();
    side.rotation.y = sd * Math.PI / 2;
    side.position.set(x, 0, z);
    hosp.add(side);
    return side;
  };

  // beddenvleugel (2 lagen, lichte steen), achter de hal
  {
    const W = 26, D = 12, Z = -12, H = 8.9;
    texturedBlock(hosp, 'stone', STONE, W, H, D, 0, Y0, Z, ['front', 'left', 'right', 'back']);
    box(hosp, W - 0.3, 0.2, D - 0.3, roofMat, 0, Y0 + H + 0.06, Z, 0.01);
    for (const [w, d, x, z] of [[W + 0.5, 0.6, 0, Z + D / 2], [W + 0.5, 0.6, 0, Z - D / 2], [0.6, D + 0.5, -W / 2, Z], [0.6, D + 0.5, W / 2, Z]]) box(hosp, w, 0.5, d, stoneMat, x, Y0 + H + 0.25, z);
    // verdieping aan de voorkant (beneden zitten de vleugels en de hal ervoor), achterkant en kopgevels op beide lagen
    const fz = Z + D / 2;
    for (const wx of [-11.4, -9.0, 9.0, 11.4]) windowUnit(hosp, wx, Y0 + 4.0 + 1.7, fz, 1.4, 1.8, bronzeWin);
    const back = new THREE.Group();
    back.rotation.y = Math.PI;
    back.position.set(0, 0, Z);
    hosp.add(back);
    for (let k = 0; k < 9; k++) {
      const wx = -W / 2 + 1.9 + k * 2.78;
      windowUnit(back, wx, Y0 + 1.9, D / 2, 1.4, 1.8, bronzeWin);
      windowUnit(back, wx, Y0 + 4.0 + 1.7, D / 2, 1.4, 1.8, bronzeWin);
    }
    for (const sd of [-1, 1]) {
      const side = sideGroup(sd, sd * W / 2, Z);
      for (const wx of [-3.6, -0.8, 2.0]) windowUnit(side, wx, Y0 + 4.0 + 1.7, 0, 1.4, 1.8, bronzeWin);
      windowUnit(side, sd < 0 ? -3.6 : 3.6, Y0 + 1.9, 0, 1.4, 1.8, bronzeWin);
    }
    dressRoof(hosp, { x0: -W / 2 + 0.6, x1: W / 2 - 0.6, z0: fz - 0.4, z1: Z - D / 2 + 0.6, y: Y0 + H + 0.15, kind: 'office', seed: roofSeed('hospital', 'beds') });
    collideBox(-W / 2, W / 2, Z - D / 2, Z + D / 2);
  }

  // vleugel van één laag: stenen voet, houten planken, donkere dakrand
  const wing = (x0, x1, z0, z1, sides) => {
    const W = x1 - x0, D = z1 - z0, X = (x0 + x1) / 2, Z = (z0 + z1) / 2;
    texturedBlock(hosp, 'stone', STONE, W, 1.1, D, X, Y0, Z, sides);
    texturedBlock(hosp, 'siding', WOOD, W, 3.5, D, X, Y0 + 1.1, Z, sides);
    box(hosp, W + 0.4, 0.6, D + 0.4, darkMat, X, Y0 + 4.6 + 0.3, Z);
    box(hosp, W - 0.2, 0.2, D - 0.2, roofMat, X, Y0 + 4.6 + 0.4, Z, 0.01);
    collideBox(x0, x1, z0, z1);
  };
  // poliklinieken links (grote ramen naar de voorkant)
  wing(-21, -7, -10, 0, ['front', 'left', 'back']);
  for (let k = 0; k < 4; k++) windowUnit(hosp, -19.2 + k * 3.4, Y0 + 2.1, 0, 2.4, 1.8, bronzeWin);
  {
    const side = sideGroup(-1, -21, -5);
    for (const wx of [-2.4, 2.4]) windowUnit(side, wx, Y0 + 2.1, 0, 2.4, 1.8, bronzeWin);
  }
  dressRoof(hosp, { x0: -20.4, x1: -7.6, z0: -0.4, z1: -9.4, y: Y0 + 5.1, kind: 'office', seed: roofSeed('hospital', 'clinic') });

  // SEH rechts: ambulancegarage met twee roldeuren, ingang onder het rode ambulancedak
  wing(7, 27, -10, 0, ['front', 'right', 'back']);
  for (const gx of [10.6, 15.0]) {
    box(hosp, 3.8, 3.8, 0.1, darkMat, gx, Y0 + 1.9, 0.02, 0.01);
    const door = createOutlinedMesh(new THREE.BoxGeometry(3.6, 3.6, 0.08), steelMat, 0.01, false);
    door.position.set(gx, Y0 + 1.8, 0.1);
    hosp.add(door);
    for (let k = 1; k < 6; k++) box(hosp, 3.6, 0.04, 0.03, darkMat, gx, Y0 + k * 0.6, 0.15, 0.003);
  }
  windowUnit(hosp, 19.4, Y0 + 2.1, 0, 2.0, 1.8, bronzeWin);
  // glazen dubbele schuifdeur van de SEH (2,4 x 2,5)
  {
    const DX = 23.8;
    const pane = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.5), warmWindowMat));
    pane.position.set(DX, Y0 + 1.25, 0.09);
    hosp.add(pane);
    houseWindows.push({ mesh: pane, timer: Math.random() * 10 });
    box(hosp, 2.7, 2.7, 0.08, bronzeMat, DX, Y0 + 1.35, 0.03, 0.01);
    box(hosp, 0.06, 2.5, 0.04, bronzeMat, DX, Y0 + 1.25, 0.12, 0.005);
  }
  {
    const side = sideGroup(1, 27, -5);
    for (const wx of [-2.4, 2.4]) windowUnit(side, wx, Y0 + 2.1, 0, 2.4, 1.8, bronzeWin);
  }
  dressRoof(hosp, { x0: 7.6, x1: 26.4, z0: -0.4, z1: -9.4, y: Y0 + 5.1, kind: 'garage', seed: roofSeed('hospital', 'er') });

  // glazen hal (2 lagen): stenen zijkanten, glazen pui met bronzen stijlen, diep plat dak (10,5 m)
  {
    texturedBlock(hosp, 'stone', STONE, 14, 8.9, 7, 0, Y0, -3.5, ['left', 'right']);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(13.6, 8.6), glassMat);
    glass.position.set(0, Y0 + 4.3, 0.03);
    hosp.add(glass);
    for (let k = 0; k <= 7; k++) box(hosp, 0.14, 8.6, 0.12, bronzeMat, -6.8 + k * (13.6 / 7), Y0 + 4.3, 0.08, 0.008);
    box(hosp, 13.6, 0.22, 0.14, bronzeMat, 0, Y0 + 4.0, 0.08, 0.008);
    // warm licht achter het glas ('s avonds) en de dubbele deur (2,4 x 2,5)
    const lobby = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(3.9, 2.5), warmWindowMat));
    lobby.position.set(0, Y0 + 1.25, 0.12);
    hosp.add(lobby);
    houseWindows.push({ mesh: lobby, timer: Math.random() * 10 });
    box(hosp, 0.06, 2.5, 0.04, bronzeMat, 0, Y0 + 1.25, 0.16, 0.005);
    // het dak steekt naar voren en opzij uit
    box(hosp, 17, 0.9, 11, darkMat, 0, 9.6 + 0.45, -3.0);
    box(hosp, 16.6, 0.4, 10.6, makeToonMat(WOOD), 0, 9.6 - 0.2, -3.0, 0.01);
    collideBox(-7, 7, -7, 0);
  }

  // overkapping over de afzetstrook (4,5 m vrij) met de naam op de dakrand
  {
    const X0 = -8, X1 = 8, Z0 = 0.2, Z1 = 9.8, T = 1.0;
    box(hosp, X1 - X0, T, Z1 - Z0, darkMat, 0, 4.5 + T / 2, (Z0 + Z1) / 2);
    box(hosp, X1 - X0 - 0.4, 0.12, Z1 - Z0 - 0.4, makeToonMat(WOOD), 0, 4.5 - 0.06, (Z0 + Z1) / 2, 0.006);
    const name = nameplate('PINEWOOD COMMUNITY HOSPITAL', X1 - X0 - 0.8, 0.72, '#2f2a26', '#f7ead9', false, { weight: 700 });
    name.position.set(0, 4.5 + T / 2, Z1 + 0.012);
    hosp.add(name);
    for (const px of [X0 + 0.6, X1 - 0.6]) {
      const post = createOutlinedMesh(new THREE.BoxGeometry(0.45, 4.5, 0.45), stoneMat, 0.02, false);
      post.position.set(px, 2.25, Z1 - 0.5);
      hosp.add(post);
      collide(px, Z1 - 0.5, 0.4);
    }
  }

  // ambulancedak van de SEH (rood, EMERGENCY in witte letters)
  {
    const X0 = 20.0, X1 = 27.0, Z0 = 0.2, Z1 = 9.8, T = 1.0;
    box(hosp, X1 - X0, T, Z1 - Z0, redMat, (X0 + X1) / 2, 4.6 + T / 2, (Z0 + Z1) / 2);
    const em = nameplate('EMERGENCY', X1 - X0 - 0.6, 0.78, '#c8202a', '#f6f2ea', true, { weight: 800 });
    em.position.set((X0 + X1) / 2, 4.6 + T / 2, Z1 + 0.012);
    hosp.add(em);
    for (const px of [X0 + 0.5, X1 - 0.5]) {
      const post = createOutlinedMesh(new THREE.BoxGeometry(0.4, 4.6, 0.4), steelMat, 0.02, false);
      post.position.set(px, 2.3, Z1 - 0.5);
      hosp.add(post);
      collide(px, Z1 - 0.5, 0.35);
    }
  }

  // ---- Parkeerrijen (neus naar de lus) met lantaarns langs de voorrand ----
  {
    const mid = (AISLE_Z1 + ROW_Z1) / 2;
    const stopMat = makeToonMat(0xcfc8be);
    const blueMat = makeToonMat(0x2c5ea8);
    const row = (PX0, N, blue = []) => {
      for (let k = 0; k <= N; k++) {
        const line = new THREE.Mesh(new THREE.PlaneGeometry(0.16, PARK_BAY_D), lineMat);
        line.rotation.x = -Math.PI / 2;
        line.position.set(PX0 + k * PARK_BAY_W, 0.02, mid);
        g.add(line);
        if (k < N) {
          const stop = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.1, 0.22), stopMat);
          stop.position.set(PX0 + (k + 0.5) * PARK_BAY_W, 0.05, ROW_Z1 - 0.45);
          g.add(stop);
          markBay(stop, mid);
        }
      }
      // vakken voor mindervaliden (blauw) het dichtst bij de ingang
      for (const k of blue) {
        const b = new THREE.Mesh(new THREE.PlaneGeometry(PARK_BAY_W - 0.3, PARK_BAY_D - 0.4), blueMat);
        b.rotation.x = -Math.PI / 2;
        b.position.set(PX0 + (k + 0.5) * PARK_BAY_W, 0.015, mid);
        g.add(b);
      }
    };
    row(LEFT_X0, 4, [2, 3]);
    row(RIGHT_X0, RIGHT_N);
    for (const lx of [LEFT_X0 + 0.5, RIGHT_X0 + 1.0, RIGHT_X0 + RIGHT_N * PARK_BAY_W - 0.5]) {
      const p = toWorld(lx, ROW_Z1 + 1.0);
      createSmashableStreetLampAt(p.x, getTerrainHeight(p.x, p.z), p.z);
    }
  }

  // ---- Vlaggen (VS, staat, county) op het gras rechts van de inrit ----
  {
    const flagTex = (draw) => {
      const c2 = document.createElement('canvas');
      c2.width = 192; c2.height = 108;
      draw(c2.getContext('2d'));
      return Object.assign(new THREE.CanvasTexture(c2), { colorSpace: THREE.SRGBColorSpace });
    };
    const flags = [
      (x) => {
        for (let k = 0; k < 13; k++) { x.fillStyle = k % 2 ? '#ffffff' : '#b22234'; x.fillRect(0, (k * 108) / 13, 192, 108 / 13 + 1); }
        x.fillStyle = '#3c3b6e'; x.fillRect(0, 0, 80, 58);
        x.fillStyle = '#ffffff';
        for (let r = 0; r < 4; r++) for (let q = 0; q < 5; q++) x.fillRect(7 + q * 15 + (r % 2) * 7, 6 + r * 13, 4, 4);
      },
      (x) => { x.fillStyle = '#23407a'; x.fillRect(0, 0, 192, 108); x.fillStyle = '#e8c45a'; x.beginPath(); x.arc(96, 54, 26, 0, Math.PI * 2); x.fill(); },
      (x) => { x.fillStyle = '#f2ede4'; x.fillRect(0, 0, 192, 108); x.fillStyle = '#3f6b3a'; x.beginPath(); x.moveTo(96, 14); x.lineTo(126, 90); x.lineTo(66, 90); x.fill(); }
    ];
    flags.forEach((draw, i) => {
      const FX = 13.0 + i * 2.2, FZ = 13.0;
      const pole = createOutlinedMesh(new THREE.CylinderGeometry(0.06, 0.09, 9, 8), makeToonMat(0xd8dadd), 0.012, false);
      pole.position.set(FX, 4.5, FZ);
      g.add(pole);
      const flag = addOutline(new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.03), makeToonMat(0xffffff, { map: flagTex(draw) })), 0.014);
      flag.position.set(FX + 0.85, 8.4, FZ);
      g.add(flag);
      collide(FX, FZ, 0.3);
    });
  }

  // ---- Helikopterplatform naast de SEH (betonnen schijf, gele ring, witte H) en een windzak ----
  {
    const HX = 41, HZ = -9;
    const padTop = 0.08;
    const disc = createOutlinedMesh(new THREE.CylinderGeometry(8, 8.2, 0.16, 40), makeToonMat(0xbdb8ad), 0.02, false);
    disc.position.set(HX, padTop - 0.08, HZ);
    g.add(disc);
    const ring = new THREE.Mesh(new THREE.RingGeometry(6.3, 6.9, 48), makeToonMat(0xf4c430));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(HX, padTop + 0.006, HZ);
    g.add(ring);
    const hMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    [[-1.6, 0, 0.8, 5.2], [1.6, 0, 0.8, 5.2], [0, 0, 2.4, 0.8]].forEach(([dx, dz, w, d]) => {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(w, d), hMat);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(HX + dx, padTop + 0.008, HZ + dz);
      g.add(bar);
    });
    // windzak op een paal (oranje)
    const WX = 51, WZ = -1;
    const pole = createOutlinedMesh(new THREE.CylinderGeometry(0.06, 0.08, 5, 8), makeToonMat(0xd8dadd), 0.012, false);
    pole.position.set(WX, 2.5, WZ);
    g.add(pole);
    const sock = createOutlinedMesh(new THREE.CylinderGeometry(0.32, 0.16, 1.6, 10, 1, true).rotateZ(Math.PI / 2), makeToonMat(0xf07a1a, { side: THREE.DoubleSide }), 0.012, false);
    sock.position.set(WX - 0.85, 4.7, WZ);
    g.add(sock);
    collide(WX, WZ, 0.3);
  }

  // ---- Brandkraan in de berm bij het eind van de weg (geen inrit, dus niet via placeSiteHydrants) ----
  {
    const p = toWorld(7.0, AISLE_Z1 + 3.0);
    createHydrant(p.x, p.z, getTerrainHeight(p.x, p.z));
    siteHydrants.push({ type: 'hospital', x: p.x, z: p.z });
  }

  // ---- Struiken langs de kopgevels; bankjes met zicht op Willow Pond ----
  for (const [sx, sz] of [[-22.4, -2.5], [-22.4, -5.5], [-22.4, -8.5], [28.4, -2.5], [28.4, -5.5], [28.4, -8.5]]) {
    const sh = createShrubFast(0.6);
    sh.position.set(sx, 0.08, sz);
    g.add(sh);
  }
  for (const [bx, bz, side] of [[-8.5, 15.5, -1], [22.0, 14.5, 1]]) {
    const p = toWorld(bx, bz);
    createBenchAt(p.x, getTerrainHeight(p.x, p.z), p.z, lot.yaw);
    const q = toWorld(bx + side * 1.6, bz);
    createTrashBinAt(q.x, getTerrainHeight(q.x, q.z), q.z);
  }

  // ---- Bos achter en opzij (tot aan de weg erachter); de voorkant naar Willow Pond blijft open ----
  {
    const used = { minLX: OX - 25, maxLX: OX + 52, minLZ: -20, maxLZ: 16 };
    // een echt bosperceel tussen het gebouw en de weg erachter (dicht, zoals het wilde bos), opzij dunner
    const c0 = toWorld(16, -30);
    plantForestPatch({
      cx: c0.x, cz: c0.z, r: 62, seed: 41, coverage: 1.0, coreGap: 2.6, edgeGap: 3.6, minCharacter: 1.0,
      blocked: (x, z) => {
        if (lotBoxDist(lot, x, z, used) < edgeWobble(x, z, 2.0, 3.0)) return true;
        const dx = x - lot.x, dz = z - lot.z;
        if (dx * s + dz * c > 6) return true; // vóór de gevel geen bos
        return ruralLots.some((o2) => o2 !== lot && o2.flatBox && lotBoxDist(o2, x, z, o2.flatBox) < edgeWobble(x, z, 6));
      },
      edgeDist: (x, z) => lotBoxDist(lot, x, z, used),
      edgeWidth: 3
    });
  }
}
buildHospital();
