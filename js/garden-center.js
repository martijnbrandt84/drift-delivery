import * as THREE from 'three';
import {
  scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, christmasGroup, deciduousFoliageObjects
} from './scene-setup.js';
import { ruralLots } from './water-lots.js';
import { hardColliders, registerDestructible } from './demolition.js';
import { houseWindows, warmWindowMat, PARK_BAY_W, PARK_BAY_D, createParkTree, createSmashableStreetLampAt, createBenchAt } from './town.js';
import { tagMap } from './map-tags.js';
import { createPineFast, createDeciduousTreeFast } from './props.js';
import { plantForestPatch, lotBoxDist, lotLocal, edgeWobble } from './island-scenery.js';
import { getTerrainHeight } from './terrain.js';

// =========================================================
// PINEWOOD GARDEN CENTER aan de kustweg in het zuidwesten
// Houten winkel met daarachter een grote kas (met café "The Potting Shed" in de hoek en een terras),
// een omheinde buitenafdeling met plantentafels, twee rijen parkeervakken en een seizoensplein:
// in de herfst pompoenen op hooibalen, in de winter een kerstbomenverkoop met lichtjes.
// Lokaal: lx langs de weg, lz richting de weg (+). De inrit komt binnen op lx = 0.
// =========================================================
const lot = ruralLots.find((l) => l.type === 'garden');
// Pompoenen voor het seizoensplein: autumn.js maakt ze met dezelfde (omlijnde) pompoenen als overal
export const gardenPumpkinSpots = [];

function makeSignTexture(lines, bg, fg) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 160);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (lines.length === 1) {
    ctx.font = '900 76px system-ui, sans-serif';
    ctx.fillText(lines[0], 512, 86);
  } else {
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.fillText(lines[0], 512, 58);
    ctx.font = '600 40px system-ui, sans-serif';
    ctx.fillText(lines[1], 512, 122);
  }
  const tex = Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace });
  tex.needsUpdate = true;
  return tex;
}
const SIGN_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };

function buildGardenCenter() {
  if (!lot) return;
  const surfaceY = lot.roadY - 0.02;
  const g = new THREE.Group();
  g.position.set(lot.x, surfaceY, lot.z);
  g.rotation.y = lot.yaw;
  scene.add(g);
  const c = Math.cos(lot.yaw);
  const s = Math.sin(lot.yaw);
  const toWorld = (lx, lz) => ({ x: lot.x + lx * c + lz * s, z: lot.z - lx * s + lz * c });
  const collide = (lx, lz, r) => {
    const p = toWorld(lx, lz);
    hardColliders.push({ x: p.x, z: p.z, r });
  };
  const slabH = 3.2;
  const slab = (x0, x1, z0, z1, mat, tag = 'paved', lift = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, slabH, z1 - z0), mat);
    m.position.set((x0 + x1) / 2, -slabH / 2 + lift, (z0 + z1) / 2);
    m.receiveShadow = true;
    if (tag) tagMap(m, tag);
    g.add(m);
    return m;
  };

  const asphaltMat = makeToonMat(0x4a474c);
  const lineMat = makeToonMat(0xf2ede4);
  const paveMat = registerSeasonalMat(0xd8cfc0, 0xeef4fa);
  const gravelMat = registerSeasonalMat(0xcdb894, 0xe8eff6);
  const woodMat = makeToonMat(0x8f5530);
  const woodDarkMat = makeToonMat(0x5e3a22);
  const trimMat = makeToonMat(0xf4efe4);
  const roofMat = registerSeasonalMat(0x2f5e3f, 0xf2f6fb);
  const glassMat = new THREE.MeshToonMaterial({ color: 0xbfe3ea, transparent: true, opacity: 0.38, depthWrite: false });
  const frameMat = makeToonMat(0xf6f4ee);
  const plantMats = [makeToonMat(0x4f8a3c), makeToonMat(0x6a9a40), makeToonMat(0x3f6e3c)];
  const flowerMats = [makeToonMat(0xe45a7a), makeToonMat(0xf2c230), makeToonMat(0xf6f2ea), makeToonMat(0x8a5ac8)];
  const potMat = makeToonMat(0xb8643a);
  const tableMat = makeToonMat(0x6b6f74);

  // ---- Ondergrond: parkeerplaats (asfalt), voorplein en terras (tegels), buitenafdeling en seizoensplein (grind) ----
  slab(-16, 12, -3.8, 14.6, asphaltMat);
  slab(-16, 25, -8, -3.8, paveMat);
  slab(-31, -16, -21, -4, gravelMat);
  slab(14, 34, -1, 14, gravelMat);
  slab(-16.5, 23.5, -21.5, -7.6, paveMat, null, 0.08); // sokkel onder winkel en kas

  // ---- Houten winkel ----
  const shop = tagMap(new THREE.Group(), 'shop');
  shop.position.set(-8.5, 0.16, -13);
  g.add(shop);
  const SW = 15;
  const SD = 10;
  const SH = 4.2;
  const shopBody = createOutlinedMesh(new THREE.BoxGeometry(SW, SH, SD), woodMat, 0.055);
  shopBody.position.y = SH / 2;
  shop.add(shopBody);
  // planken: donkere horizontale strepen
  for (let y = 0.7; y < SH; y += 0.7) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(SW + 0.04, 0.05, SD + 0.04), woodDarkMat);
    plank.position.y = y;
    shop.add(plank);
  }
  // zadeldak (nok langs de lengte), twee schuine vlakken met overstek
  {
    const rRise = 1.9;
    const rHalf = SD / 2 + 0.6;
    const rLen = Math.hypot(rHalf, rRise);
    const rAng = Math.atan2(rRise, rHalf);
    [-1, 1].forEach((side) => {
      const pane = createOutlinedMesh(new THREE.BoxGeometry(SW + 0.9, 0.22, rLen), roofMat, 0.04);
      pane.position.set(0, SH + rRise / 2, side * rHalf / 2);
      pane.rotation.x = side * rAng;
      shop.add(pane);
    });
    [-1, 1].forEach((side) => {
      const gable = new THREE.Mesh(new THREE.BufferGeometry(), woodMat);
      gable.geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, SH, -SD / 2, 0, SH + rRise * (SD / 2) / rHalf, 0, 0, SH, SD / 2], 3));
      gable.geometry.computeVertexNormals();
      gable.material = woodMat.clone();
      gable.material.side = THREE.DoubleSide;
      gable.position.x = side * SW / 2;
      shop.add(gable);
    });
  }
  const fz = SD / 2;
  const doors = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.6), warmWindowMat);
  doors.position.set(0, 1.35, fz + 0.03);
  shop.add(doors);
  const doorFrame = createOutlinedMesh(new THREE.BoxGeometry(3.6, 2.9, 0.14), trimMat, 0.02, false);
  doorFrame.position.set(0, 1.45, fz - 0.02);
  shop.add(doorFrame);
  [-5.0, -3.0, 3.0, 5.0].forEach((wx) => {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), warmWindowMat);
    win.position.set(wx, 2.0, fz + 0.03);
    shop.add(win);
    houseWindows.push({ mesh: win, timer: Math.random() * 10 });
  });
  // Luifel laag boven de deuren; het naambord hangt vrij daarboven, onder de dakrand
  const awning = createOutlinedMesh(new THREE.BoxGeometry(SW - 1, 0.14, 1.4), roofMat, 0.03, false);
  awning.position.set(0, 2.78, fz + 0.68);
  awning.rotation.x = 0.16;
  shop.add(awning);
  const signBack = createOutlinedMesh(new THREE.BoxGeometry(8.8, 1.2, 0.12), makeToonMat(0x2f5e3f), 0.02, false);
  signBack.position.set(0, 3.58, fz + 0.08);
  shop.add(signBack);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(8.5, 1.05),
    new THREE.MeshBasicMaterial({ map: makeSignTexture(['PINEWOOD', 'GARDEN CENTER'], '#2f5e3f', '#f6f2ea'), ...SIGN_OPTS })
  );
  sign.position.set(0, 3.58, fz + 0.15);
  shop.add(sign);
  [-12.5, -8.5, -4.5].forEach((lx) => collide(lx, -13, 4.4));

  // ---- Kas met café-hoek ----
  const GX0 = -1;
  const GX1 = 23;
  const GZ0 = -21;
  const GZ1 = -7.6;
  const gcx = (GX0 + GX1) / 2;
  const gcz = (GZ0 + GZ1) / 2;
  const GW = GX1 - GX0;
  const GD = GZ1 - GZ0;
  const GH = 3.4;
  const gh = tagMap(new THREE.Group(), 'shop');
  gh.position.set(gcx, 0.16, gcz);
  g.add(gh);
  const knee = createOutlinedMesh(new THREE.BoxGeometry(GW, 0.7, GD), trimMat, 0.035);
  knee.position.y = 0.35;
  gh.add(knee);
  const glassWalls = new THREE.Mesh(new THREE.BoxGeometry(GW - 0.1, GH - 0.7, GD - 0.1), glassMat);
  glassWalls.position.y = 0.7 + (GH - 0.7) / 2;
  gh.add(glassWalls);
  // glazen zadeldak
  const rise = 2.2;
  const half = GD / 2;
  const slope = Math.hypot(half, rise);
  const ang = Math.atan2(rise, half);
  [-1, 1].forEach((side) => {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(GW, 0.05, slope), glassMat);
    pane.position.set(0, GH + rise / 2, side * half / 2);
    pane.rotation.x = side * ang;
    gh.add(pane);
  });
  // witte spanten (wanden + dak) en nok
  for (let x = -GW / 2; x <= GW / 2 + 0.01; x += 2.4) {
    [-1, 1].forEach((side) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, GH, 0.12), frameMat);
      post.position.set(x, GH / 2, side * half);
      gh.add(post);
      const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, slope), frameMat);
      rafter.position.set(x, GH + rise / 2, side * half / 2);
      rafter.rotation.x = side * ang;
      gh.add(rafter);
    });
  }
  [-1, 1].forEach((side) => {
    for (let z = -half; z <= half + 0.01; z += 2.2) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, GH, 0.12), frameMat);
      post.position.set(side * GW / 2, GH / 2, z);
      gh.add(post);
    }
    const gable = new THREE.Mesh(new THREE.BufferGeometry(), glassMat);
    gable.geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, GH, -half, 0, GH + rise, 0, 0, GH, half], 3));
    gable.geometry.computeVertexNormals();
    gable.material = glassMat.clone();
    gable.material.side = THREE.DoubleSide;
    gable.position.x = side * GW / 2;
    gh.add(gable);
  });
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(GW + 0.2, 0.16, 0.16), frameMat);
  ridge.position.y = GH + rise;
  gh.add(ridge);
  // binnen: lange plantentafels vol groen (door het glas zichtbaar)
  for (let z = -half + 1.6; z < half - 1.0; z += 2.6) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(14, 0.8, 1.2), tableMat);
    t.position.set(-4.5, 0.4, z);
    gh.add(t);
    for (let x = -11; x <= 2; x += 1.0) {
      const pl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), plantMats[Math.floor(Math.random() * 3)]);
      pl.position.set(x + (Math.random() - 0.5) * 0.2, 1.15, z + (Math.random() - 0.5) * 0.3);
      gh.add(pl);
    }
  }
  // café "The Potting Shed" in de hoek (rechtsvoor in de kas)
  const counter = createOutlinedMesh(new THREE.BoxGeometry(4.0, 1.1, 0.9), woodMat, 0.025, false);
  counter.position.set(GW / 2 - 4.2, 0.55, -1.2);
  gh.add(counter);
  [[GW / 2 - 6.5, 2.2], [GW / 2 - 3.5, 2.2], [GW / 2 - 2.0, 4.6]].forEach(([tx, tz]) => {
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 10), trimMat);
    top.position.set(tx, 0.82, tz);
    gh.add(top);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 6), tableMat);
    leg.position.set(tx, 0.4, tz);
    gh.add(leg);
  });
  const cafeSign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 0.72),
    new THREE.MeshBasicMaterial({ map: makeSignTexture(['THE POTTING SHED · CAFÉ'], '#5e3a22', '#f6f2ea'), ...SIGN_OPTS })
  );
  cafeSign.position.set(GW / 2 - 4.2, 2.9, half + 0.12);
  gh.add(cafeSign);
  const cafeGlow = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.6), warmWindowMat);
  cafeGlow.position.set(GW / 2 - 4.2, 1.6, half + 0.08);
  gh.add(cafeGlow);
  houseWindows.push({ mesh: cafeGlow, timer: Math.random() * 10 });
  for (let x = GX0 + 3; x <= GX1 - 2.5; x += 4.6) [gcz - 2.6, gcz + 2.6].forEach((z) => collide(x, z, 4.0));

  // ---- Terras van het café (los meubilair, omrijdbaar) ----
  [[15.5, -5.5, 0x2f5e3f], [19.0, -5.5, 0xf2c230], [22.5, -5.5, 0x2f5e3f]].forEach(([tx, tz, hex]) => {
    const t = new THREE.Group();
    const top = createOutlinedMesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 10), makeToonMat(0xf6f2ea), 0.012, false);
    top.position.y = 0.78;
    t.add(top);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.3, 6), tableMat);
    leg.position.y = 1.15;
    t.add(leg);
    const umb = createOutlinedMesh(new THREE.ConeGeometry(1.3, 0.45, 8), makeToonMat(hex), 0.02, false);
    umb.position.y = 2.4;
    t.add(umb);
    [-0.85, 0.85].forEach((sx) => {
      const chair = createOutlinedMesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), woodMat, 0.012, false);
      chair.position.set(sx, 0.23, 0);
      t.add(chair);
    });
    const p = toWorld(tx, tz);
    t.position.set(p.x, surfaceY, p.z);
    t.rotation.y = lot.yaw;
    scene.add(t);
    registerDestructible(t, p.x, surfaceY, p.z, 0.9, 'small', 8, 'Patio table');
  });

  // ---- Buitenafdeling: omheind, met plantentafels, boompjes in potten, potgrond en brandhout ----
  const fenceMat = makeToonMat(0xa8794c);
  const fenceRun = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const n = Math.max(1, Math.round(len / 2.4));
    const segLen = len / n;
    const ang2 = Math.atan2(z2 - z1, x2 - x1);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const seg = new THREE.Group();
      [0.5, 0.95].forEach((ry) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.1, 0.08), fenceMat);
        rail.position.y = ry;
        seg.add(rail);
      });
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 0.12), fenceMat);
      post.position.set(-segLen / 2, 0.58, 0);
      seg.add(post);
      const p = toWorld(x1 + (x2 - x1) * t, z1 + (z2 - z1) * t);
      seg.position.set(p.x, surfaceY, p.z);
      seg.rotation.y = lot.yaw - ang2;
      scene.add(seg);
      registerDestructible(seg, p.x, surfaceY + 0.5, p.z, 1.0, 'small', 6, 'Fence');
    }
  };
  fenceRun(-31, -21, -16.5, -21);
  fenceRun(-31, -21, -31, -4);
  fenceRun(-31, -4, -21, -4); // opening naar het voorplein tussen x -21 en -16
  // Plantentafels: vijf korte tafels per rij, elk met potten bloemen en planten erop. Elke tafel is los:
  // rijd je ertegenaan, dan vliegen tafel en bloemen weg (en staan ze na een tijdje weer)
  const tableGeo = new THREE.BoxGeometry(1.95, 0.75, 1.3);
  const potGeo = new THREE.CylinderGeometry(0.22, 0.17, 0.3, 7);
  for (let z = -19.2; z < -6; z += 3.0) {
    for (let k = 0; k < 5; k++) {
      const tx = -28.7 + k * 2.1;
      const table = new THREE.Group();
      const top = createOutlinedMesh(tableGeo, tableMat, 0.02, false);
      top.position.y = 0.38;
      table.add(top);
      for (let i = 0; i < 3; i++) {
        for (const oz of [-0.3, 0.3]) {
          const ox = -0.65 + i * 0.65;
          const pot = new THREE.Mesh(potGeo, potMat);
          pot.position.set(ox, 0.9, oz);
          table.add(pot);
          const isFlower = Math.random() < 0.55;
          const pl = createOutlinedMesh(
            new THREE.IcosahedronGeometry(isFlower ? 0.24 : 0.3, 0),
            isFlower ? flowerMats[Math.floor(Math.random() * 4)] : plantMats[Math.floor(Math.random() * 3)],
            0.012, false
          );
          pl.position.set(ox, 1.2, oz);
          table.add(pl);
        }
      }
      const p = toWorld(tx, z);
      table.position.set(p.x, surfaceY, p.z);
      table.rotation.y = lot.yaw;
      scene.add(table);
      registerDestructible(table, p.x, surfaceY, p.z, 1.0, 'small', 4, 'Flower table');
    }
  }
  // jonge boompjes in grote potten langs het voorplein
  [[-14.5, -6.6], [-11.5, -6.6], [9.5, -6.6], [12.0, -6.6]].forEach(([tx, tz]) => {
    const potted = new THREE.Group();
    const pot = createOutlinedMesh(new THREE.CylinderGeometry(0.55, 0.42, 0.7, 10), potMat, 0.02, false);
    pot.position.y = 0.35;
    potted.add(pot);
    const tree = createParkTree();
    tree.scale.setScalar(0.6);
    tree.position.y = 0.6;
    potted.add(tree);
    const p = toWorld(tx, tz);
    potted.position.set(p.x, surfaceY, p.z);
    scene.add(potted);
    registerDestructible(potted, p.x, surfaceY, p.z, 0.6, 'small', 6, 'Potted tree');
  });
  // pallets met zakken potgrond en een stapel brandhout tegen de zijgevel van de winkel
  const bagMat = makeToonMat(0x3f6e3c);
  [[1.5, -6.8], [6.5, -6.8]].forEach(([px, pz]) => {
    const stack = new THREE.Group();
    const pallet = createOutlinedMesh(new THREE.BoxGeometry(2.0, 0.18, 1.2), makeToonMat(0xc9a06a), 0.02, false);
    pallet.position.y = 0.09;
    stack.add(pallet);
    for (let k = 0; k < 6; k++) {
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.22, 0.5), bagMat);
      bag.position.set(-0.45 + (k % 2) * 0.9, 0.29 + Math.floor(k / 2) * 0.22, 0);
      stack.add(bag);
    }
    const p = toWorld(px, pz);
    stack.position.set(p.x, surfaceY + 0.16, p.z);
    stack.rotation.y = lot.yaw;
    scene.add(stack);
    registerDestructible(stack, p.x, surfaceY + 0.16, p.z, 0.9, 'small', 6, 'Potting soil');
  });
  {
    const logMat = makeToonMat(0x8a5a36);
    for (let r = 0; r < 4; r++) {
      for (let k = 0; k < 6 - r; k++) {
        const log = createOutlinedMesh(new THREE.CylinderGeometry(0.17, 0.17, 1.2, 7), logMat, 0.012, false);
        log.position.set(-17.2, 0.33 + r * 0.31, -16.5 + k * 0.36 + r * 0.18);
        log.rotation.set(0, 0, Math.PI / 2);
        g.add(log);
      }
    }
    collide(-17.2, -15.6, 1.3);
  }

  // ---- Twee rijen parkeervakken (standaardmaat): rij A met de neus naar de winkel, rij B naar de weg ----
  const stopMat = makeToonMat(0xcfc8be);
  const row = (x0, n, z0, stopTop) => {
    for (let k = 0; k <= n; k++) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.16, PARK_BAY_D), lineMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(x0 + k * PARK_BAY_W, 0.02, z0 + PARK_BAY_D / 2);
      g.add(line);
      if (k < n) {
        const stop = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.1, 0.22), stopMat);
        stop.position.set(x0 + (k + 0.5) * PARK_BAY_W, 0.05, stopTop ? z0 + 0.45 : z0 + PARK_BAY_D - 0.45);
        g.add(stop);
      }
    }
  };
  row(-14.4, 5, -3.8, true);
  row(1.6, 4, -3.8, true);
  row(-14.4, 4, 10.0, false);
  row(4.2, 3, 10.0, false);
  // een paar losse winkelwagens/plantenkarren op het voorplein
  // (de karren uit de mall verhuizen niet; hier staat een plantenkar)
  {
    const cart = new THREE.Group();
    const bed = createOutlinedMesh(new THREE.BoxGeometry(1.0, 0.1, 1.8), tableMat, 0.015, false);
    bed.position.y = 0.55;
    cart.add(bed);
    for (let k = 0; k < 4; k++) {
      const pl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.25, 0), flowerMats[k % 4]);
      pl.position.set(k % 2 ? 0.25 : -0.25, 0.8, -0.5 + Math.floor(k / 2) * 0.9);
      cart.add(pl);
    }
    const p = toWorld(1.5, -5.6);
    cart.position.set(p.x, surfaceY, p.z);
    cart.rotation.y = lot.yaw + 0.4;
    scene.add(cart);
    registerDestructible(cart, p.x, surfaceY, p.z, 0.7, 'small', 4, 'Plant cart');
  }

  // ---- Seizoensplein (rechts van de parkeerplaats) ----
  // Herfst (de gewone stand): een pompoenmarkt; verdwijnt in de winter
  const autumnStall = new THREE.Group();
  g.add(autumnStall);
  deciduousFoliageObjects.push(autumnStall);
  const hayMat = makeToonMat(0xd9ac4e);
  // Pompoenmarkt op het seizoensplein (lokaal x 14..34, z -1..14):
  //  - achteraan een getrapte houten uitstalling vol pompoenen, geflankeerd door bundels maisstengels
  //  - rechts een houten wagen met pompoenen, middenin hooibalen met pompoenen en een stro-bed met grote pompoenen
  //  - vooraan rijen potten herfstchrysanten, een krijtbord met prijzen en het bord PUMPKINS
  const addPumpkinAt = (lx, lz, y, sc) => {
    const p = toWorld(lx, lz);
    gardenPumpkinSpots.push({ x: p.x, z: p.z, y: surfaceY + y, scale: sc });
  };
  const crateMat = makeToonMat(0x9a6a3e);
  const strawMat = makeToonMat(0xe3c27a);
  // getrapte uitstalling (drie treden)
  [[0, 0.35, 2.4], [1, 0.75, 1.6], [2, 1.15, 0.8]].forEach(([k, top, depth]) => {
    const step = createOutlinedMesh(new THREE.BoxGeometry(9.0, 0.4, depth), crateMat, 0.02, false);
    step.position.set(21.0, top - 0.2, 0.2 + depth / 2 + (2 - k) * 0.0);
    autumnStall.add(step);
    for (let x = 17.2; x <= 24.9; x += 0.95) {
      addPumpkinAt(x + (Math.random() - 0.5) * 0.12, 0.2 + depth - 0.45, top, 0.62 + Math.random() * 0.25);
    }
  });
  // bundels maisstengels (vastgebonden, licht uitwaaierend)
  const stalkMat = registerSeasonalMat(0xc9a65a, 0xe8eff4);
  const tieMat = makeToonMat(0x7a5c3a);
  [[15.6, 0.9], [26.4, 0.9], [33.0, 1.0], [15.4, 12.2]].forEach(([cx, cz]) => {
    const shock = new THREE.Group();
    const cone = createOutlinedMesh(new THREE.ConeGeometry(0.75, 2.6, 9), stalkMat, 0.02, false);
    cone.position.y = 1.3;
    shock.add(cone);
    const top = createOutlinedMesh(new THREE.ConeGeometry(0.35, 0.8, 7), stalkMat, 0.015, false);
    top.position.y = 2.75;
    top.rotation.x = Math.PI;
    shock.add(top);
    const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.1, 9), tieMat);
    tie.position.y = 2.2;
    shock.add(tie);
    shock.position.set(cx, 0, cz);
    autumnStall.add(shock);
  });
  // houten wagen vol pompoenen
  {
    const wagon = new THREE.Group();
    const bed = createOutlinedMesh(new THREE.BoxGeometry(2.8, 0.16, 1.6), crateMat, 0.02, false);
    bed.position.y = 0.82;
    wagon.add(bed);
    [-0.8, 0.8].forEach((oz) => {
      const side = createOutlinedMesh(new THREE.BoxGeometry(2.8, 0.32, 0.08), woodDarkMat, 0.012, false);
      side.position.set(0, 1.05, oz);
      wagon.add(side);
    });
    [[-1.0, -0.9], [1.0, -0.9], [-1.0, 0.9], [1.0, 0.9]].forEach(([ox, oz]) => {
      const wheel = createOutlinedMesh(new THREE.CylinderGeometry(0.4, 0.4, 0.1, 12), woodDarkMat, 0.015, false);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(ox, 0.4, oz);
      wagon.add(wheel);
    });
    wagon.position.set(30.2, 0, 3.4);
    wagon.rotation.y = -0.25;
    autumnStall.add(wagon);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      const ox = -0.85 + i * 0.85;
      const oz = -0.35 + j * 0.7;
      const c = Math.cos(-0.25);
      const sn = Math.sin(-0.25);
      addPumpkinAt(30.2 + ox * c + oz * sn, 3.4 - ox * sn + oz * c, 0.9, 0.75 + Math.random() * 0.2);
    }
  }
  // hooibalen met pompoenen erop, los over het plein
  [[18.2, 6.6, 0.3], [21.0, 6.4, -0.2], [24.6, 7.0, 0.15]].forEach(([bx, bz, rot]) => {
    const bale = createOutlinedMesh(new THREE.BoxGeometry(1.8, 0.6, 0.9), hayMat, 0.02, false);
    bale.position.set(bx, 0.3, bz);
    bale.rotation.y = rot;
    autumnStall.add(bale);
    addPumpkinAt(bx - 0.4, bz, 0.6, 0.8 + Math.random() * 0.2);
    addPumpkinAt(bx + 0.45, bz, 0.6, 0.65 + Math.random() * 0.2);
  });
  // stro-bed met grote pompoenen op de grond
  {
    const straw = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 0.08, 14), strawMat);
    straw.scale.z = 0.6;
    straw.position.set(28.4, 0.05, 8.6);
    autumnStall.add(straw);
    [[27.2, 8.2], [28.4, 9.0], [29.6, 8.4], [28.0, 7.8], [29.0, 9.6]].forEach(([px, pz]) => addPumpkinAt(px, pz, 0.08, 1.15 + Math.random() * 0.3));
  }
  // potten met herfstchrysanten langs de voorkant
  const mumColors = [0xe8741c, 0xf2c230, 0xa3263a, 0xd9661a].map((c) => makeToonMat(c));
  const mumPot = makeToonMat(0x5a3a2a);
  for (let x = 16.0; x <= 32.5; x += 1.1) {
    if (x > 21.0 && x < 27.0) continue; // doorgang door de toegangsboog
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.32, 8), mumPot);
    pot.position.set(x, 0.16, 11.6);
    autumnStall.add(pot);
    const mum = createOutlinedMesh(new THREE.SphereGeometry(0.36, 8, 6), mumColors[Math.floor(Math.random() * 4)], 0.015, false);
    mum.scale.y = 0.8;
    mum.position.set(x, 0.55, 11.6);
    autumnStall.add(mum);
  }
  // toegangsboog van hooibalen en maisstengels met pompoenen, midden voor de markt
  {
    const arch = new THREE.Group();
    [-1.9, 1.9].forEach((ox) => {
      for (let k = 0; k < 3; k++) {
        const bale = createOutlinedMesh(new THREE.BoxGeometry(0.9, 0.55, 0.9), hayMat, 0.02, false);
        bale.position.set(ox, 0.28 + k * 0.56, 0);
        arch.add(bale);
      }
      const stalks = createOutlinedMesh(new THREE.ConeGeometry(0.5, 1.6, 8), stalkMat, 0.015, false);
      stalks.position.set(ox, 2.45, 0);
      arch.add(stalks);
    });
    const beam = createOutlinedMesh(new THREE.BoxGeometry(4.8, 0.28, 0.5), woodDarkMat, 0.02, false);
    beam.position.set(0, 3.25, 0);
    arch.add(beam);
    const archSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.0, 0.5),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(['FALL MARKET'], '#5e3a22', '#f2c230'), ...SIGN_OPTS, side: THREE.DoubleSide })
    );
    archSign.position.set(0, 3.25, 0.27);
    arch.add(archSign);
    arch.position.set(24.0, 0, 10.2);
    autumnStall.add(arch);
    // pompoenen bovenop de baalstapels
    addPumpkinAt(22.1, 10.2, 1.68, 0.85);
    addPumpkinAt(25.9, 10.2, 1.68, 0.85);
  }
  // lichtsnoer met warme lampjes en vlaggetjes rondom de markt
  {
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd27a });
    const flagMats = [0xe8741c, 0xf2c230, 0xa3263a, 0x6b8f3a].map((c) => makeToonMat(c));
    const ring = [[14.6, -0.4], [33.4, -0.4], [33.4, 11.0], [27.0, 11.0], [21.0, 11.0], [14.6, 11.0], [14.6, -0.4]];
    for (let i = 0; i < ring.length - 1; i++) {
      const [ax, az] = ring[i];
      const [bx, bz] = ring[i + 1];
      if (i === 4) continue; // geen snoer door de toegangsboog
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.6, 0.1), woodDarkMat);
      post.position.set(ax, 1.3, az);
      autumnStall.add(post);
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.max(2, Math.round(len / 0.6));
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const sag = Math.sin(t * Math.PI) * 0.35;
        const px = ax + (bx - ax) * t;
        const pz = az + (bz - az) * t;
        if (k % 2 === 0) {
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 5, 4), bulbMat);
          bulb.position.set(px, 2.5 - sag, pz);
          autumnStall.add(bulb);
        } else {
          const flag = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 3), flagMats[k % 4]);
          flag.rotation.x = Math.PI;
          flag.position.set(px, 2.3 - sag, pz);
          autumnStall.add(flag);
        }
      }
    }
  }
  // uitgesneden pompoenlantaarns met een gezicht dat 's avonds oplicht (op de uitstalling en bij de boog)
  {
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xffb030 });
    const jackMat = makeToonMat(0xe8741c);
    [[18.0, 2.2, 0.75], [23.8, 2.2, 0.75], [22.3, 10.9, 0], [25.7, 10.9, 0], [31.6, 9.6, 0]].forEach(([jx, jz, jy]) => {
      const jack = new THREE.Group();
      const body = createOutlinedMesh(new THREE.SphereGeometry(0.38, 10, 7), jackMat, 0.02, false);
      body.scale.y = 0.8;
      body.position.y = 0.3;
      jack.add(body);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.16, 5), makeToonMat(0x5b6b2e));
      stem.position.y = 0.62;
      jack.add(stem);
      [-0.12, 0.12].forEach((ex) => {
        const eye = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.1, 3), glowMat);
        eye.rotation.x = Math.PI / 2;
        eye.position.set(ex, 0.38, 0.33);
        jack.add(eye);
      });
      const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.04), glowMat);
      mouth.position.set(0, 0.22, 0.35);
      jack.add(mouth);
      jack.position.set(jx, jy, jz);
      autumnStall.add(jack);
    });
  }
  // krijtbord met prijzen
  {
    const board = new THREE.Group();
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 320;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#2b3a30';
    ctx.fillRect(0, 0, 256, 320);
    ctx.fillStyle = '#f6f2ea';
    ctx.textAlign = 'center';
    ctx.font = '800 38px system-ui, sans-serif';
    ctx.fillText('PUMPKINS', 128, 60);
    ctx.font = '600 30px system-ui, sans-serif';
    ctx.fillText('small  $3', 128, 130);
    ctx.fillText('medium  $6', 128, 180);
    ctx.fillText('large  $10', 128, 230);
    ctx.fillStyle = '#e8741c';
    ctx.fillText('mums  $8', 128, 285);
    const tex = Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.0), new THREE.MeshBasicMaterial({ map: tex, ...SIGN_OPTS }));
    face.position.set(0, 0.62, 0.2);
    face.rotation.x = -0.25;
    board.add(face);
    const frame = createOutlinedMesh(new THREE.BoxGeometry(0.9, 1.1, 0.06), woodDarkMat, 0.012, false);
    frame.position.set(0, 0.6, 0.17);
    frame.rotation.x = -0.25;
    board.add(frame);
    const back = createOutlinedMesh(new THREE.BoxGeometry(0.9, 1.1, 0.06), woodDarkMat, 0.012, false);
    back.position.set(0, 0.6, -0.17);
    back.rotation.x = 0.25;
    board.add(back);
    board.position.set(28.6, 0, 12.4);
    autumnStall.add(board);
  }
  {
    // vogelverschrikker
    const sc = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6), woodDarkMat);
    pole.position.y = 1.1;
    sc.add(pole);
    const arms = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.08), woodDarkMat);
    arms.position.y = 1.6;
    sc.add(arms);
    const shirt = createOutlinedMesh(new THREE.BoxGeometry(0.7, 0.8, 0.35), makeToonMat(0xc63b3b), 0.02, false);
    shirt.position.y = 1.45;
    sc.add(shirt);
    const head = createOutlinedMesh(new THREE.SphereGeometry(0.26, 8, 6), makeToonMat(0xe0b75a), 0.02, false);
    head.position.y = 2.1;
    sc.add(head);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.32, 8), makeToonMat(0xb8893a));
    hat.position.y = 2.4;
    sc.add(hat);
    sc.position.set(32.8, 0, 7.4);
    autumnStall.add(sc);
  }
  const pumpkinSign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 0.75),
    new THREE.MeshBasicMaterial({ map: makeSignTexture(['PUMPKINS'], '#e8741c', '#ffffff'), ...SIGN_OPTS, side: THREE.DoubleSide })
  );
  pumpkinSign.position.set(24, 1.6, 13.2);
  autumnStall.add(pumpkinSign);
  [21.9, 26.1].forEach((px) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.6, 0.12), woodDarkMat);
    post.position.set(px, 0.8, 13.2);
    autumnStall.add(post);
  });

  // Winter: kerstbomenverkoop met rijen bomen in standaards, lichtslingers, een kassahuisje en een bord
  const winterLot = new THREE.Group();
  winterLot.position.copy(g.position);
  winterLot.rotation.copy(g.rotation);
  christmasGroup.add(winterLot);
  const pineMat = makeToonMat(0x2f5e3a);
  const pineDarkMat = makeToonMat(0x244b2f);
  const standMat = makeToonMat(0x8a5a36);
  for (let r = 0; r < 3; r++) {
    for (let k = 0; k < 7; k++) {
      const h = 1.6 + Math.random() * 0.9;
      const tree = createOutlinedMesh(new THREE.ConeGeometry(0.55 + h * 0.12, h, 7), (r + k) % 2 ? pineMat : pineDarkMat, 0.02, false);
      tree.position.set(16.5 + k * 2.4, 0.2 + h / 2, 1.6 + r * 3.4);
      winterLot.add(tree);
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.2, 6), standMat);
      stand.position.set(16.5 + k * 2.4, 0.1, 1.6 + r * 3.4);
      winterLot.add(stand);
    }
  }
  // lichtslinger rondom de verkoop (gekleurde lampjes op paaltjes)
  const bulbMats = [0xff5a5a, 0xffd75e, 0x6ad1ff, 0x7bea7b].map((col) => new THREE.MeshBasicMaterial({ color: col }));
  const ring = [[14.6, -0.4], [33.4, -0.4], [33.4, 11.4], [14.6, 11.4], [14.6, -0.4]];
  for (let i = 0; i < ring.length - 1; i++) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.round(len / 0.7);
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 5, 4), bulbMats[k % 4]);
      bulb.position.set(ax + (bx - ax) * t, 2.0 - Math.sin(t * Math.PI * Math.max(1, Math.round(len / 4))) ** 2 * 0.25, az + (bz - az) * t);
      winterLot.add(bulb);
    }
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.1, 0.1), standMat);
    post.position.set(ax, 1.05, az);
    winterLot.add(post);
  }
  const hut = createOutlinedMesh(new THREE.BoxGeometry(3.2, 2.4, 2.0), makeToonMat(0xb23a2c), 0.03);
  hut.position.set(31.4, 1.2, 11.9);
  winterLot.add(hut);
  const hutRoof = createOutlinedMesh(new THREE.BoxGeometry(3.6, 0.2, 2.5), makeToonMat(0xf2f6fb), 0.02, false);
  hutRoof.position.set(31.4, 2.5, 11.9);
  winterLot.add(hutRoof);
  const treeSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 0.85),
    new THREE.MeshBasicMaterial({ map: makeSignTexture(['FRESH CHRISTMAS TREES'], '#b23a2c', '#ffffff'), ...SIGN_OPTS, side: THREE.DoubleSide })
  );
  treeSign.position.set(22.0, 2.6, 13.4);
  winterLot.add(treeSign);
  [19.4, 24.6].forEach((px) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.6, 0.12), standMat);
    post.position.set(px, 1.3, 13.4);
    winterLot.add(post);
  });

  // ---- Natuurlijk bos rond het tuincentrum en tussen het tuincentrum en Pinewood Farm ----
  // Eén doorlopend bosvlak met open plekken; dicht achter en naast het terrein, open naar de weg.
  // Achter de boerderij loopt het bos het perceel op: het blijft alleen weg van wat er echt staat (akkers, erf,
  // gebouwen, silo's en het pompoenveld), met een grillige rand die naar het erf toe geleidelijk uitdunt.
  {
    const farm = ruralLots.find((o) => o.name === 'PINEWOOD FARM');
    const gardenBox = { ...lot.flatBox, minLZ: -24.5 };
    // wat er op de boerderij staat (lokaal): akkers + erf + gebouwen, en het pompoenveld met wagen en balen
    const farmUsed = farm ? [
      { minLX: farm.flatBox.minLX, maxLX: farm.flatBox.maxLX, minLZ: -22.0, maxLZ: farm.flatBox.maxLZ },
      { minLX: -6.0, maxLX: 6.0, minLZ: -27.5, maxLZ: -22.0 }, // silo's
      { minLX: 18.5, maxLX: 41.0, minLZ: -27.5, maxLZ: -15.0 } // pompoenveld
    ] : [];
    const farmDist = (x, z) => (farm ? Math.min(...farmUsed.map((b) => lotBoxDist(farm, x, z, b))) : 99);
    const blocked = (x, z) => {
      const [glx, glz] = lotLocal(lot, x, z);
      if (lotBoxDist(lot, x, z, gardenBox) < edgeWobble(x, z, 1.5)) return true;
      if (glz > 11 && glx > -52 && glx < 54) return true; // zicht vanaf de weg op het tuincentrum
      if (farmDist(x, z) < edgeWobble(x, z, 1.0, 5.0)) return true; // grillige rand langs het erf
      return ruralLots.some((o) => o !== lot && o !== farm && o.flatBox && lotBoxDist(o, x, z, o.flatBox) < edgeWobble(x, z, 6));
    };
    const edgeDist = (x, z) => Math.min(lotBoxDist(lot, x, z, gardenBox), farmDist(x, z));
    const mid = farm ? { x: (lot.x + farm.x) / 2, z: (lot.z + farm.z) / 2 } : { x: lot.x, z: lot.z };
    plantForestPatch({
      cx: mid.x, cz: mid.z, r: 115, seed: 3, coverage: 0.62, coreGap: 2.8, edgeGap: 4.6,
      blocked, edgeDist, edgeWidth: 9
    });
  }

  // ---- Groot houten bord aan de weg, naast de inrit, met een bloembak aan de voet ----
  {
    const sign = new THREE.Group();
    const postMat = makeToonMat(0x5e3a22);
    [-2.3, 2.3].forEach((px) => {
      const post = createOutlinedMesh(new THREE.BoxGeometry(0.28, 4.2, 0.28), postMat, 0.025);
      post.position.set(px, 2.1, 0);
      sign.add(post);
    });
    const board = createOutlinedMesh(new THREE.BoxGeometry(5.4, 2.0, 0.18), makeToonMat(0x2f5e3f), 0.035);
    board.position.set(0, 3.0, 0);
    sign.add(board);
    const roofCap = createOutlinedMesh(new THREE.BoxGeometry(5.9, 0.16, 0.7), roofMat, 0.02, false);
    roofCap.position.set(0, 4.15, 0);
    sign.add(roofCap);
    [-1, 1].forEach((side) => {
      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(5.0, 1.7),
        new THREE.MeshBasicMaterial({ map: makeSignTexture(['PINEWOOD GARDEN CENTER', 'PLANTS · TREES · CAFÉ'], '#2f5e3f', '#f6f2ea'), ...SIGN_OPTS })
      );
      face.position.set(0, 3.0, side * 0.1);
      if (side < 0) face.rotation.y = Math.PI;
      sign.add(face);
    });
    const box = createOutlinedMesh(new THREE.BoxGeometry(5.6, 0.5, 1.1), woodMat, 0.02, false);
    box.position.set(0, 0.25, 0);
    sign.add(box);
    for (let k = 0; k < 9; k++) {
      const fl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), flowerMats[k % 4]);
      fl.position.set(-2.4 + k * 0.6, 0.62, (k % 2 ? 0.2 : -0.2));
      sign.add(fl);
    }
    const sp = toWorld(-10.5, 19.5);
    sign.position.set(sp.x, getTerrainHeight(sp.x, sp.z), sp.z);
    sign.rotation.y = lot.yaw + 0.25; // iets gedraaid, zodat het verkeer van beide kanten het ziet
    scene.add(sign);
    collide(-12.8, 19.5, 0.4);
    collide(-8.2, 19.5, 0.4);
  }

  // ---- Aankleding ----
  // Bloembakken langs de voorkant van de parkeerplaats (aan weerszijden van de inrit)
  const planterBox = (lx, lz, len, rotOff = 0) => {
    const grp = new THREE.Group();
    const box = createOutlinedMesh(new THREE.BoxGeometry(len, 0.45, 0.9), woodMat, 0.02, false);
    box.position.y = 0.23;
    grp.add(box);
    for (let x = -len / 2 + 0.35; x <= len / 2 - 0.3; x += 0.5) {
      const fl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 0), Math.random() < 0.35 ? plantMats[Math.floor(Math.random() * 3)] : flowerMats[Math.floor(Math.random() * 4)]);
      fl.position.set(x, 0.58, (Math.random() - 0.5) * 0.35);
      grp.add(fl);
    }
    const p = toWorld(lx, lz);
    const y = getTerrainHeight(p.x, p.z);
    grp.position.set(p.x, Math.max(y, surfaceY - 0.1), p.z);
    grp.rotation.y = lot.yaw + rotOff;
    scene.add(grp);
    registerDestructible(grp, p.x, y + 0.2, p.z, 0.9, 'small', 5, 'Flower box');
  };
  [-14.5, -11.0, -7.5].forEach((x) => planterBox(x, 15.5, 3.0));
  [7.5, 11.0].forEach((x) => planterBox(x, 15.5, 3.0));
  // Bloembakken tegen de gevel, naast de winkeldeuren
  planterBox(-4.6, -7.4, 2.2);
  // Lantaarns op de hoeken van de parkeerplaats
  [[-16.8, 0.0], [-16.8, 10.0], [12.8, 0.0], [12.8, 10.0]].forEach(([lx, lz]) => {
    const p = toWorld(lx, lz);
    createSmashableStreetLampAt(p.x, getTerrainHeight(p.x, p.z), p.z);
  });
  // Bankjes bij de ingang
  [[-15.0, -5.0], [10.5, -5.0]].forEach(([lx, lz]) => {
    const p = toWorld(lx, lz);
    createBenchAt(p.x, surfaceY + 0.16, p.z, lot.yaw);
  });

  // Kwekerij links van de parkeerplaats: rijen jonge boompjes in kweekpotten op grind, een paar grote bomen
  // met een kluit in jute vooraan en een bordje. Alles los en omrijdbaar.
  slab(-31, -17.5, -2.5, 13.5, gravelMat);
  const containerMat = makeToonMat(0x2b2b2b);
  const burlapMat = makeToonMat(0xb08a5a);
  [-29.6, -27.0, -24.4, -21.8, -19.2].forEach((rx, ri) => {
    for (let rz = -1.4; rz <= 12.6; rz += 1.75) {
      const young = new THREE.Group();
      const potC = createOutlinedMesh(new THREE.CylinderGeometry(0.3, 0.24, 0.42, 8), containerMat, 0.012, false);
      potC.position.y = 0.21;
      young.add(potC);
      const pine = (ri + Math.round(rz)) % 3 !== 0;
      const sc = 0.24 + Math.random() * 0.14;
      const tree = pine ? createPineFast(sc) : createDeciduousTreeFast(sc * 1.1);
      tree.position.y = 0.4;
      tree.rotation.y = Math.random() * Math.PI * 2;
      young.add(tree);
      const p = toWorld(rx + (Math.random() - 0.5) * 0.25, rz);
      young.position.set(p.x, surfaceY + 0.05, p.z);
      scene.add(young);
      registerDestructible(young, p.x, surfaceY + 0.05, p.z, 0.45, 'small', 2, 'Young tree');
    }
  });
  [[-29.0, 13.2], [-25.5, 13.4], [-22.0, 13.2]].forEach(([bx, bz]) => {
    const big = new THREE.Group();
    const ball = createOutlinedMesh(new THREE.SphereGeometry(0.5, 8, 6), burlapMat, 0.015, false);
    ball.scale.y = 0.75;
    ball.position.y = 0.35;
    big.add(ball);
    const tree = Math.random() < 0.5 ? createPineFast(0.55) : createDeciduousTreeFast(0.6);
    tree.position.y = 0.55;
    big.add(tree);
    const p = toWorld(bx, bz);
    big.position.set(p.x, surfaceY + 0.05, p.z);
    big.rotation.y = Math.random() * Math.PI * 2;
    scene.add(big);
    registerDestructible(big, p.x, surfaceY + 0.05, p.z, 0.7, 'small', 4, 'Nursery tree');
  });
  {
    const board = new THREE.Group();
    [-0.9, 0.9].forEach((px) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.7, 0.1), woodDarkMat);
      post.position.set(px, 0.85, 0);
      board.add(post);
    });
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.6),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(['TREE NURSERY'], '#2f5e3f', '#f6f2ea'), ...SIGN_OPTS, side: THREE.DoubleSide })
    );
    face.position.y = 1.45;
    board.add(face);
    const p = toWorld(-17.6, 4.6);
    board.position.set(p.x, surfaceY + 0.05, p.z);
    board.rotation.y = lot.yaw + Math.PI / 2; // recht, met de tekst naar de parkeerplaats
    scene.add(board);
  }
}
buildGardenCenter();
