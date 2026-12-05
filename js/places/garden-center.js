import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, christmasGroup, deciduousFoliageObjects, pineSnowCapObjects, addOutline, addFrameOutline } from '../core/scene-setup.js';
import { ruralLots } from '../world/water-lots.js';
import { hardColliders, registerDestructible, destructibles } from '../physics/demolition.js';
import { houseWindows, warmWindowMat, PARK_BAY_W, PARK_BAY_D, markBay, createParkTree, createSmashableStreetLampAt, createBenchAt } from './town.js';
import { tagMap } from '../core/map-tags.js';
import { createLogPile } from '../physics/log-piles.js';
import { createPineFast, createDeciduousTreeFast } from '../world/props.js';
import { plantForestPatch, lotBoxDist, lotLocal, edgeWobble } from '../world/island-scenery.js';
import { getTerrainHeight } from '../world/terrain.js';
import { fitText, fitLines, signTexture, signCanvas } from '../core/sign-text.js';
import { declareScale } from '../core/scale.js';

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

// bord van worldW x worldH meter (canvas in dezelfde verhouding)
function makeSignTexture(lines, bg, fg, worldW, worldH) {
  const c = signCanvas(worldW, worldH, 1024);
  const W = c.width;
  const H = c.height;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = fg;
  if (lines.length === 1) fitText(ctx, lines[0], W / 2, H / 2, W, H);
  else fitLines(ctx, lines, 0, 0, W, H, [1.2, 0.8], [{ role: 'name' }, { weight: 700, role: 'sub' }]);
  return signTexture(c);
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
  declareScale(shop, { kind: 'work', door: 2.6, doorW: 3.2, window: 1.4 });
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
      gable.material = gable.material.clone(); // eigen exemplaar: gedeelde materialen niet aanpassen
      gable.material.side = THREE.DoubleSide;
      gable.position.x = side * SW / 2;
      shop.add(gable);
    });
  }
  const fz = SD / 2;
  const doors = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.6), warmWindowMat));
  doors.position.set(0, 1.35, fz + 0.03);
  shop.add(doors);
  const doorFrame = createOutlinedMesh(new THREE.BoxGeometry(3.6, 2.9, 0.14), trimMat, 0.02, false);
  doorFrame.position.set(0, 1.45, fz - 0.02);
  shop.add(doorFrame);
  [-5.0, -3.0, 3.0, 5.0].forEach((wx) => {
    const win = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), warmWindowMat));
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
    new THREE.MeshBasicMaterial({ map: makeSignTexture(['PINEWOOD', 'GARDEN CENTER'], '#2f5e3f', '#f6f2ea', 8.5, 1.05), ...SIGN_OPTS })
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
      const post = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.12, GH, 0.12), frameMat), 0.019);
      post.position.set(x, GH / 2, side * half);
      gh.add(post);
      const rafter = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, slope), frameMat), 0.021);
      rafter.position.set(x, GH + rise / 2, side * half / 2);
      rafter.rotation.x = side * ang;
      gh.add(rafter);
    });
  }
  [-1, 1].forEach((side) => {
    for (let z = -half; z <= half + 0.01; z += 2.2) {
      const post = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.12, GH, 0.12), frameMat), 0.019);
      post.position.set(side * GW / 2, GH / 2, z);
      gh.add(post);
    }
    const gable = new THREE.Mesh(new THREE.BufferGeometry(), glassMat);
    gable.geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, GH, -half, 0, GH + rise, 0, 0, GH, half], 3));
    gable.geometry.computeVertexNormals();
    gable.material = glassMat.clone();
    gable.material = gable.material.clone(); // eigen exemplaar: gedeelde materialen niet aanpassen
    gable.material.side = THREE.DoubleSide;
    gable.position.x = side * GW / 2;
    gh.add(gable);
  });
  const ridge = addOutline(new THREE.Mesh(new THREE.BoxGeometry(GW + 0.2, 0.16, 0.16), frameMat), 0.028);
  ridge.position.y = GH + rise;
  gh.add(ridge);
  // binnen: lange plantentafels vol groen (door het glas zichtbaar)
  for (let z = -half + 1.6; z < half - 1.0; z += 2.6) {
    const t = addOutline(new THREE.Mesh(new THREE.BoxGeometry(14, 0.8, 1.2), tableMat), 0.044);
    t.position.set(-4.5, 0.4, z);
    gh.add(t);
    for (let x = -11; x <= 2; x += 1.0) {
      const pl = addOutline(new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), plantMats[Math.floor(Math.random() * 3)]), 0.026);
      pl.position.set(x + (Math.random() - 0.5) * 0.2, 1.15, z + (Math.random() - 0.5) * 0.3);
      gh.add(pl);
    }
  }
  // café "The Potting Shed" in de hoek (rechtsvoor in de kas)
  const counter = createOutlinedMesh(new THREE.BoxGeometry(4.0, 1.1, 0.9), woodMat, 0.025, false);
  counter.position.set(GW / 2 - 4.2, 0.55, -1.2);
  gh.add(counter);
  [[GW / 2 - 6.5, 2.2], [GW / 2 - 3.5, 2.2], [GW / 2 - 2.0, 4.6]].forEach(([tx, tz]) => {
    const top = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 10), trimMat), 0.02);
    top.position.set(tx, 0.82, tz);
    gh.add(top);
    const leg = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 6), tableMat), 0.014);
    leg.position.set(tx, 0.4, tz);
    gh.add(leg);
  });
  const cafeSign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 0.72),
    new THREE.MeshBasicMaterial({ map: makeSignTexture(['THE POTTING SHED · CAFÉ'], '#5e3a22', '#f6f2ea', 4.6, 0.72), ...SIGN_OPTS })
  );
  cafeSign.position.set(GW / 2 - 4.2, 2.9, half + 0.12);
  gh.add(cafeSign);
  const cafeGlow = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.6), warmWindowMat));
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
    const leg = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.3, 6), tableMat), 0.016);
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
        const rail = addOutline(new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.1, 0.08), fenceMat), 0.017);
        rail.position.y = ry;
        seg.add(rail);
      });
      const post = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 0.12), fenceMat), 0.016);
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
          const pot = addOutline(new THREE.Mesh(potGeo, potMat), 0.019);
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
      const bag = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.22, 0.5), bagMat), 0.021);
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
    // stapel brandhout die je overhoop kunt rijden (log-piles.js)
    const logMat = makeToonMat(0x8a5a36);
    const fw = toWorld(-17.2, -15.6);
    createLogPile({ x: fw.x, y: surfaceY + 0.16, z: fw.z, yaw: lot.yaw, length: 1.2, radius: 0.17, bottom: 6, rows: 4, mat: logMat, outline: 0.012, kg: 12 });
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
        markBay(stop, z0 + PARK_BAY_D / 2);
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
      const pl = addOutline(new THREE.Mesh(new THREE.IcosahedronGeometry(0.25, 0), flowerMats[k % 4]), 0.021);
      pl.position.set(k % 2 ? 0.25 : -0.25, 0.8, -0.5 + Math.floor(k / 2) * 0.9);
      cart.add(pl);
    }
    const p = toWorld(1.5, -5.6);
    cart.position.set(p.x, surfaceY, p.z);
    cart.rotation.y = lot.yaw + 0.4;
    scene.add(cart);
    registerDestructible(cart, p.x, surfaceY, p.z, 0.7, 'small', 4, 'Plant cart');
  }

  // ---- Seizoensplein (rechts van de parkeerplaats; lokaal x 14..34, z -1..14) ----
  // Het hele jaar staat hier dezelfde marktopstelling: een getrapte houten uitstalling, een houten wagen, een
  // marktkraam en hoge palen voor lichtjes. In de herfst liggen er pompoenen op, in de winter kerstbomen.
  const crateMat = makeToonMat(0x9a6a3e);
  const hayMat = makeToonMat(0xd9ac4e);
  const toW = (lx, lz) => toWorld(lx, lz);
  const addPumpkinAt = (lx, lz, y, sc, hitR) => {
    const p = toW(lx, lz);
    gardenPumpkinSpots.push({ x: p.x, z: p.z, y: surfaceY + y, scale: sc, hitR });
  };
  // getrapte uitstalling (drie treden) achteraan, in drie losse delen van 3 m die je om kunt rijden.
  // In de winter staan er kleine kerstboompjes op (die horen bij het deel en vliegen dus mee).
  const STEPS = [[0, 0.35, 2.4], [1, 0.75, 1.6], [2, 1.15, 0.8]];
  const miniPotMat = makeToonMat(0x2b2b2b);
  [18.0, 21.0, 24.0].forEach((cx) => {
    const part = new THREE.Group();
    STEPS.forEach(([, top, depth]) => {
      const step = createOutlinedMesh(new THREE.BoxGeometry(2.96, 0.4, depth), crateMat, 0.02, false);
      step.position.set(0, top - 0.2, 0.2 + depth / 2 - 1.4);
      part.add(step);
      for (let x = -1.05; x <= 1.06; x += 1.05) {
        // dezelfde dennetjes als in de kwekerij (met sneeuw in de winter), in een zwart kweekpotje
        const tr = new THREE.Group();
        const pot = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.26, 8), miniPotMat), 0.019);
        pot.position.y = 0.13;
        tr.add(pot);
        const pine = createPineFast(0.2 + Math.random() * 0.06);
        pine.position.y = 0.24;
        pine.rotation.y = Math.random() * Math.PI * 2;
        tr.add(pine);
        tr.position.set(x, top, 0.2 + depth - 0.45 - 1.4);
        tr.visible = false;
        pineSnowCapObjects.push(tr); // alleen zichtbaar in de winter
        part.add(tr);
      }
    });
    const p = toWorld(cx, 1.4);
    part.position.set(p.x, surfaceY, p.z);
    part.rotation.y = lot.yaw;
    scene.add(part);
    registerDestructible(part, p.x, surfaceY, p.z, 1.6, 'small', 4, 'Market display');
  });
  // houten wagen
  const WAGON = { x: 30.2, z: 3.4, rot: -0.25 };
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
    // los in de wereld (niet in het vaste plein), zodat je hem omver kunt rijden
    const wp = toWorld(WAGON.x, WAGON.z);
    wagon.position.set(wp.x, surfaceY, wp.z);
    wagon.rotation.y = lot.yaw + WAGON.rot;
    scene.add(wagon);
    registerDestructible(wagon, wp.x, surfaceY, wp.z, 1.4, 'small', 6, 'Wagon');
  }
  const onWagon = (ox, oz) => {
    const c2 = Math.cos(WAGON.rot);
    const s2 = Math.sin(WAGON.rot);
    return [WAGON.x + ox * c2 + oz * s2, WAGON.z - ox * s2 + oz * c2];
  };
  // marktkraam rechtsvoor (toonbank, palen en een schuin dakje)
  const KRAAM = { x: 31.0, z: 11.2 };
  {
    const kraam = new THREE.Group();
    const counter = createOutlinedMesh(new THREE.BoxGeometry(3.4, 0.95, 1.0), crateMat, 0.02);
    counter.position.set(0, 0.48, 0.5);
    kraam.add(counter);
    [[-1.6, -0.4], [1.6, -0.4], [-1.6, 1.0], [1.6, 1.0]].forEach(([px, pz]) => {
      const post = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.6, 0.12), woodDarkMat), 0.018);
      post.position.set(px, 1.3, pz);
      kraam.add(post);
    });
    const kRoof = createOutlinedMesh(new THREE.BoxGeometry(3.9, 0.14, 2.2), roofMat, 0.02);
    kRoof.position.set(0, 2.65, 0.3);
    kRoof.rotation.x = 0.18;
    kraam.add(kRoof);
    kraam.position.set(KRAAM.x, 0.02, KRAAM.z);
    kraam.rotation.y = Math.PI; // de toonbank naar het plein
    g.add(kraam);
    collide(KRAAM.x, KRAAM.z - 0.4, 1.6);
  }
  // hoge palen rond het plein (voor de lichtjes in de winter)
  const LIGHT_RING = [[14.6, -0.4], [24.0, -0.4], [33.4, -0.4], [33.4, 5.5], [33.4, 9.6], [24.0, 12.6], [14.6, 12.6], [14.6, 6.0], [14.6, -0.4]];
  LIGHT_RING.slice(0, -1).forEach(([px, pz]) => {
    const post = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.2, 0.14), woodDarkMat), 0.02);
    post.position.set(px, 1.6, pz);
    g.add(post);
  });

  // ---- Herfst: gewoon een uitstalling van pompoenen (verdwijnt in de winter) ----
  const autumnStall = new THREE.Group();
  g.add(autumnStall);
  deciduousFoliageObjects.push(autumnStall);
  STEPS.forEach(([, top, depth]) => {
    for (let x = 17.2; x <= 24.9; x += 0.95) addPumpkinAt(x + (Math.random() - 0.5) * 0.12, 0.2 + depth - 0.45, top, 0.62 + Math.random() * 0.25);
  });
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const ox = -0.85 + i * 0.85, oz = -0.35 + j * 0.7;
    const [px, pz] = onWagon(ox, oz);
    // raakbereik = wagen + afstand tot het midden: wie de wagen raakt, raakt ook de pompoenen erop (die vliegen mee)
    addPumpkinAt(px, pz, 0.9, 0.75 + Math.random() * 0.2, 1.4 + Math.hypot(ox, oz));
  }
  [[18.2, 6.6, 0.3], [21.0, 6.4, -0.2], [24.6, 7.0, 0.15]].forEach(([bx, bz, rot]) => {
    // losse hooibaal die je in de herfst om kunt rijden
    const bale = createOutlinedMesh(new THREE.BoxGeometry(1.8, 0.6, 0.9), hayMat, 0.02, false);
    const bp = toWorld(bx, bz);
    bale.position.set(bp.x, surfaceY + 0.3, bp.z);
    bale.rotation.y = lot.yaw + rot;
    scene.add(bale);
    deciduousFoliageObjects.push(bale);
    registerDestructible(bale, bp.x, surfaceY + 0.3, bp.z, 1.0, 'small', 4, 'Hay bale');
    destructibles[destructibles.length - 1].season = 'autumn';
    addPumpkinAt(bx - 0.4, bz, 0.6, 0.8 + Math.random() * 0.2);
    addPumpkinAt(bx + 0.45, bz, 0.6, 0.65 + Math.random() * 0.2);
  });
  {
    const straw = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 0.08, 14), makeToonMat(0xe3c27a));
    straw.scale.z = 0.6;
    straw.position.set(27.4, 0.05, 8.0);
    autumnStall.add(straw);
    [[26.2, 7.6], [27.4, 8.4], [28.6, 7.8], [27.0, 7.2], [28.0, 9.0]].forEach(([px, pz]) => addPumpkinAt(px, pz, 0.08, 1.15 + Math.random() * 0.3));
  }
  // pompoenen op de toonbank van de kraam
  [-1.0, 0, 1.0].forEach((ox) => addPumpkinAt(KRAAM.x - ox, KRAAM.z - 0.5, 0.97, 0.7));
  // warme lichtjes in slingers tussen de palen rond het plein
  {
    const warmBulb = new THREE.MeshBasicMaterial({ color: 0xffc46a });
    const bulbGeo = new THREE.SphereGeometry(0.11, 6, 5);
    for (let i = 0; i < LIGHT_RING.length - 1; i++) {
      const [ax, az] = LIGHT_RING[i];
      const [bx, bz] = LIGHT_RING[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.max(3, Math.round(len / 0.7));
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const bulb = addOutline(new THREE.Mesh(bulbGeo, warmBulb), 0.014);
        bulb.position.set(ax + (bx - ax) * t, 3.0 - Math.sin(t * Math.PI) * 0.5, az + (bz - az) * t);
        autumnStall.add(bulb);
      }
    }
  }
  // een paar uitgesneden pompoenlantaarns die 's avonds oplichten
  {
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xffb030 });
    const jackMat = makeToonMat(0xe8741c);
    [[18.0, 2.2, 0.75], [23.8, 2.2, 0.75], [29.6, 9.4, 0]].forEach(([jx, jz, jy]) => {
      const jack = new THREE.Group();
      const body = createOutlinedMesh(new THREE.SphereGeometry(0.38, 10, 7), jackMat, 0.02, false);
      body.scale.y = 0.8;
      body.position.y = 0.3;
      jack.add(body);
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

  // ---- Winter: kerstmarkt op dezelfde opstelling ----
  // (alles in christmasGroup in wereldcoördinaten, alleen zichtbaar in de winterstand)
  const winterDecor = new THREE.Group();
  winterDecor.position.copy(g.position);
  winterDecor.rotation.copy(g.rotation);
  christmasGroup.add(winterDecor);
  const pineMats = [makeToonMat(0x2f5e3a), makeToonMat(0x244b2f), makeToonMat(0x3d6e49)];
  const standMat = makeToonMat(0x8a5a36);
  // losse kerstbomen in een standaard: elke boom kun je omrijden (alleen in de winter)
  const sellTree = (lx, lz, h) => {
    // dezelfde dennen als in de kwekerij (met sneeuw in de winter), in een houten standaard
    const tree = new THREE.Group();
    const pine = createPineFast(0.32 + (h - 1.7) * 0.12);
    pine.position.y = 0.2;
    tree.add(pine);
    const stand = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.22, 8), standMat), 0.021);
    stand.position.y = 0.11;
    tree.add(stand);
    const p = toW(lx, lz);
    tree.position.set(p.x, surfaceY + 0.02, p.z);
    tree.rotation.y = Math.random() * Math.PI * 2;
    christmasGroup.add(tree);
    registerDestructible(tree, p.x, surfaceY + 0.02, p.z, 0.6 + h * 0.08, 'small', 3, 'Christmas tree');
    destructibles[destructibles.length - 1].season = 'winter';
  };
  // op de wagen: ingepakte bomen
  for (let k = 0; k < 5; k++) {
    const [px, pz] = onWagon(-1.1 + k * 0.55, 0);
    const bundle = createOutlinedMesh(new THREE.CylinderGeometry(0.16, 0.26, 1.6, 7), pineMats[k % 3], 0.012, false);
    bundle.rotation.z = Math.PI / 2;
    bundle.rotation.y = WAGON.rot + Math.PI / 2;
    bundle.position.set(px, 1.12, pz);
    winterDecor.add(bundle);
  }
  // rijen kerstbomen op het plein (waar in de herfst de hooibalen liggen)
  [[17.0, 5.4], [19.6, 5.2], [22.2, 5.5], [24.8, 5.3], [16.8, 8.8], [26.6, 7.2], [27.9, 9.4], [29.4, 6.6]].forEach(([lx, lz]) => sellTree(lx, lz, 1.7 + Math.random() * 0.8));
  // grote versierde boom bij de ingang van de markt, met een ster
  {
    const big = new THREE.Group();
    const trunk = createOutlinedMesh(new THREE.CylinderGeometry(0.16, 0.2, 0.7, 7), standMat, 0.015, false);
    trunk.position.y = 0.35;
    big.add(trunk);
    // drie overlappende lagen die naar boven smaller worden (slank, ~5,5 m hoog)
    [[1.45, 2.4, 1.6], [1.1, 2.1, 2.75], [0.72, 1.8, 3.8]].forEach(([r, h, y]) => {
      const tier = createOutlinedMesh(new THREE.ConeGeometry(r, h, 10), pineMats[0], 0.03, false);
      tier.position.y = y;
      big.add(tier);
    });
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), new THREE.MeshBasicMaterial({ color: 0xffd75e }));
    star.position.y = 4.95;
    big.add(star);
    const ballCols = [0xd62839, 0xffd75e, 0x6ad1ff, 0xf4f1ea].map((col) => new THREE.MeshBasicMaterial({ color: col }));
    for (let k = 0; k < 24; k++) {
      const y = 0.9 + Math.random() * 3.5;
      const rr = Math.max(0.15, (1 - (y - 0.4) / 4.6) * 1.45);
      const a2 = Math.random() * Math.PI * 2;
      const ball = addOutline(new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 5), ballCols[k % 4]), 0.014);
      ball.position.set(Math.cos(a2) * rr, y, Math.sin(a2) * rr);
      big.add(ball);
    }
    big.position.set(21.6, 0.02, 9.8);
    winterDecor.add(big);
    const p = toW(21.6, 9.8);
    // de grote boom alleen in de winter een obstakel: een seizoensgebonden, zware 'boom'
    big.position.set(p.x, surfaceY + 0.02, p.z); // eerst op de wereldplek: de beginpositie is ook de plek na een reset
    registerDestructible(big, p.x, surfaceY, p.z, 1.2, 'small', 10, 'Christmas tree');
    destructibles[destructibles.length - 1].season = 'winter';
    // (big zit in winterDecor; voor het omvallen gebruikt de botsing de wereldpositie, dus als los object plaatsen)
    winterDecor.remove(big);
    big.position.set(p.x, surfaceY + 0.02, p.z);
    big.rotation.y = lot.yaw;
    christmasGroup.add(big);
  }
  // grote gekleurde kerstlampen tussen de palen
  {
    const bulbMats = [0xff4a4a, 0xffd75e, 0x5ac8ff, 0x7bea7b, 0xff9a3a].map((col) => new THREE.MeshBasicMaterial({ color: col }));
    const bulbGeo = new THREE.SphereGeometry(0.15, 7, 6);
    for (let i = 0; i < LIGHT_RING.length - 1; i++) {
      const [ax, az] = LIGHT_RING[i];
      const [bx, bz] = LIGHT_RING[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.max(3, Math.round(len / 0.75));
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const sag = Math.sin(t * Math.PI) * 0.55;
        const bulb = addOutline(new THREE.Mesh(bulbGeo, bulbMats[(k + i) % 5]), 0.014);
        bulb.position.set(ax + (bx - ax) * t, 3.05 - sag, az + (bz - az) * t);
        winterDecor.add(bulb);
      }
    }
  }
  // de kraam wordt een chocolademelkkraam met kransen en een bord
  {
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.0, 0.55),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(['HOT COCOA'], '#b23a2c', '#ffffff', 3.0, 0.55), ...SIGN_OPTS, side: THREE.DoubleSide })
    );
    sign.position.set(KRAAM.x, 2.35, KRAAM.z - 1.25);
    winterDecor.add(sign);
    const wreathMat = makeToonMat(0x2f5e3a);
    const bowMat = new THREE.MeshBasicMaterial({ color: 0xd62839 });
    [-1.0, 1.0].forEach((ox) => {
      const wreath = addOutline(new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.09, 6, 14), wreathMat), 0.021);
      wreath.position.set(KRAAM.x + ox, 1.55, KRAAM.z - 1.25);
      winterDecor.add(wreath);
      const bow = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), bowMat);
      bow.position.set(KRAAM.x + ox, 1.3, KRAAM.z - 1.2);
      winterDecor.add(bow);
    });
    const cups = new THREE.MeshBasicMaterial({ color: 0xf4f1ea });
    [-0.9, -0.5, 0.6, 1.0].forEach((ox) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.14, 7), cups);
      cup.position.set(KRAAM.x + ox, 1.04, KRAAM.z - 0.5);
      winterDecor.add(cup);
    });
    const warm = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.9), warmWindowMat));
    warm.position.set(KRAAM.x, 1.6, KRAAM.z + 0.38);
    warm.rotation.y = Math.PI;
    winterDecor.add(warm);
  }
  // ---- Natuurlijk bos rond het tuincentrum en tussen het tuincentrum en Pinewood Farm ----
  // Eén doorlopend bosvlak met open plekken; dicht achter en naast het terrein, open naar de weg.
  // Achter de boerderij loopt het bos het perceel op: het blijft alleen weg van wat er echt staat (akkers, erf,
  // gebouwen, silo's en het pompoenveld), met een grillige rand die naar het erf toe geleidelijk uitdunt.
  {
    const farm = ruralLots.find((o) => o.name === 'PINEWOOD FARM');
    const gardenBox = { ...lot.flatBox, minLZ: -24.5 };
    // wat er op de boerderij staat (lokaal); de hoek links achter (achter de tarwe, naast de schuur) laat het bos vollopen
    const farmUsed = farm ? [
      { minLX: farm.flatBox.minLX, maxLX: farm.flatBox.maxLX, minLZ: -22.0, maxLZ: farm.flatBox.maxLZ },
      { minLX: -17.0, maxLX: farm.flatBox.maxLX, minLZ: farm.flatBox.minLZ, maxLZ: -22.0 }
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
        new THREE.PlaneGeometry(4.2, 1.7), // tussen de palen (die staan voor de randen van het bord)
        new THREE.MeshBasicMaterial({ map: makeSignTexture(['PINEWOOD GARDEN CENTER', 'PLANTS · TREES · CAFÉ'], '#2f5e3f', '#f6f2ea', 4.2, 1.7), ...SIGN_OPTS })
      );
      face.position.set(0, 3.0, side * 0.1);
      if (side < 0) face.rotation.y = Math.PI;
      sign.add(face);
    });
    const box = createOutlinedMesh(new THREE.BoxGeometry(5.6, 0.5, 1.1), woodMat, 0.02, false);
    box.position.set(0, 0.25, 0);
    sign.add(box);
    for (let k = 0; k < 9; k++) {
      const fl = addOutline(new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), flowerMats[k % 4]), 0.022);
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
      const fl = addOutline(new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 0), Math.random() < 0.35 ? plantMats[Math.floor(Math.random() * 3)] : flowerMats[Math.floor(Math.random() * 4)]), 0.02);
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
      const post = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.7, 0.1), woodDarkMat), 0.016);
      post.position.set(px, 0.85, 0);
      board.add(post);
    });
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.6),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(['TREE NURSERY'], '#2f5e3f', '#f6f2ea', 2.2, 0.6), ...SIGN_OPTS, side: THREE.DoubleSide })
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
