import { XMAS_TREE_POS, addRoofStringLights, altSlateRoofMat, blockLawnMat, bulbGeo, caneRedMat, caneWhiteMat, chimneySmokes, clockFaceMat, clockHandMat, courtyardPaverMat, createBench, createFountain, createParkTree, createPlazaGrateTree, createSeamlessBlockBase, createSmashableHydrant, createTrashBin, flagMat, garlandMat, houseWindows, placeCornerLamps, plazaTileMat, ribbonMat, sharedHouseRoofMat, stoneMat, streetPostMat, townClockHands, trimWhiteMat, warmWindowMat, xmasBulbMats } from './town-kit.js';

// Het centrum van Pinewood Creek: aaneengesloten winkels, rijtjeshuizen, herkenbare winkels, appartementen en de opbouw van het centrum.
import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, christmasGroup, pineSnowCapObjects, addOutline, addFrameOutline } from '../core/scene-setup.js';
import { TOWN_ELEV } from '../world/roads.js';
import { hardColliders, registerDestructible, destructibles } from '../physics/demolition.js';
import { getTerrainHeight } from '../world/terrain.js';
import { tagMap } from '../core/map-tags.js';
import { markDynamic } from '../core/static.js';
// Tekst op borden: altijd net vóór het bord tekenen (geen flikkeren/wegvallen op afstand)
// Borden: echte sRGB-kleuren en geen filmische tonemapping, zodat rood rood blijft en tekst scherp is
const SIGN_MAT_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };

export let giantStarMesh = null;

// AANEENGESLOTEN STADSWINKELS & GESCHAKELDE RIJTJESHUIZEN
// =========================================================
export function createAttachedShop__build(width, height, depth, wallHex, awningHex, roofTrimHex) {
  const g = new THREE.Group();
  const wallMat = makeToonMat(wallHex);
  const awningMat = makeToonMat(awningHex);
  const corniceMat = registerSeasonalMat(roofTrimHex, 0xf2f7fc);

  const body = createOutlinedMesh(new THREE.BoxGeometry(width, height, depth), wallMat, 0.05);
  body.position.y = height * 0.5;
  g.add(body);

  const parapet = createOutlinedMesh(new THREE.BoxGeometry(width, 0.78, 0.52), corniceMat, 0.04, false);
  parapet.position.set(0, height + 0.34, depth * 0.5 - 0.18);
  g.add(parapet);

  const signBoard = createOutlinedMesh(new THREE.BoxGeometry(width * 0.76, 0.62, 0.18), trimWhiteMat, 0.032, false);
  signBoard.position.set(0, height - 0.55, depth * 0.5 + 0.09);
  g.add(signBoard);

  const awning = createOutlinedMesh(new THREE.BoxGeometry(width * 0.94, 0.22, 1.15), awningMat, 0.035, false);
  awning.position.set(0, 2.65, depth * 0.5 + 0.52);
  awning.rotation.x = 0.25;
  g.add(awning);

  const door = createOutlinedMesh(new THREE.BoxGeometry(0.96, 2.12, 0.12), makeToonMat(0x593423), 0.028, false);
  door.position.set(0, 1.06, depth * 0.5 + 0.04);
  g.add(door);

  const winSpan = width * 0.28;
  [-winSpan, winSpan].forEach((wx) => {
    const glass = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(Math.min(1.4, width * 0.26), 1.28), warmWindowMat));
    glass.position.set(wx, 1.4, depth * 0.5 + 0.07);
    g.add(glass);
    houseWindows.push({ mesh: glass, timer: Math.random() * 10 });
  });

  const upperFloors = height >= 6.8 ? [3.55, 5.55] : height >= 4.9 ? [3.45] : [];
  upperFloors.forEach((wy) => {
    [-winSpan, winSpan].forEach((wx) => {
      const upGlass = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(0.88, 1.05), warmWindowMat));
      upGlass.position.set(wx, wy, depth * 0.5 + 0.07);
      g.add(upGlass);
      houseWindows.push({ mesh: upGlass, timer: Math.random() * 10 });
    });
  });

  g.userData.lightSpecs = { width: width * 0.94, yPos: 2.52, zFront: depth * 0.5 + 1.04 };
  return g;
}

export function createRowTownHouse__build(width, height, depth, sidingHex, altRoof = false) {
  const g = new THREE.Group();
  const stoopDepth = 0.85;
  const roofMat = altRoof ? altSlateRoofMat : sharedHouseRoofMat;

  const plinth = createOutlinedMesh(new THREE.BoxGeometry(width, 0.44, depth), stoneMat, 0.038, false);
  plinth.position.y = 0.1;
  g.add(plinth);

  const body = createOutlinedMesh(new THREE.BoxGeometry(width, height, depth), makeToonMat(sidingHex), 0.05);
  body.position.y = height * 0.5 + 0.2;
  g.add(body);

  const rShape = new THREE.Shape();
  rShape.moveTo(-(depth * 0.5 + 0.22), 0);
  rShape.lineTo(0, 1.75);
  rShape.lineTo(depth * 0.5 + 0.22, 0);
  rShape.closePath();
  const rGeo = new THREE.ExtrudeGeometry(rShape, { depth: width, bevelEnabled: false });
  rGeo.rotateY(Math.PI * 0.5);
  rGeo.translate(-width * 0.5, 0, 0);
  const roof = createOutlinedMesh(rGeo, roofMat, 0.052);
  roof.position.y = height + 0.18;
  g.add(roof);

  const stoop = createOutlinedMesh(new THREE.BoxGeometry(1.75, 0.42, stoopDepth), stoneMat, 0.032, false);
  stoop.position.set(0, 0.12, depth * 0.5 + stoopDepth * 0.5);
  g.add(stoop);

  const canopy = createOutlinedMesh(new THREE.BoxGeometry(1.9, 0.18, stoopDepth + 0.1), roofMat, 0.032, false);
  canopy.position.set(0, 2.58, depth * 0.5 + stoopDepth * 0.5);
  canopy.rotation.x = 0.15;
  g.add(canopy);

  [-0.75, 0.75].forEach((px) => {
    const post = createOutlinedMesh(new THREE.BoxGeometry(0.16, 2.18, 0.16), trimWhiteMat, 0.025, false);
    post.position.set(px, 1.4, depth * 0.5 + stoopDepth - 0.12);
    g.add(post);
  });

  const door = createOutlinedMesh(new THREE.BoxGeometry(0.95, 2.02, 0.14), makeToonMat(0x8f3224), 0.028, false);
  door.position.set(0, 1.34, depth * 0.5 + 0.05);
  g.add(door);

  [-width * 0.29, width * 0.29].forEach((wx) => {
    [1.62, height - 0.75].forEach((wy) => {
      const glass = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.88), warmWindowMat));
      glass.position.set(wx, wy, depth * 0.5 + 0.07);
      g.add(glass);
      houseWindows.push({ mesh: glass, timer: Math.random() * 10 });
    });
  });

  const chim = createOutlinedMesh(new THREE.BoxGeometry(0.72, height + 2.0, 0.72), makeToonMat(0xa64632), 0.04, false);
  chim.position.set(-width * 0.28, (height + 2.0) * 0.5 + 0.15, -0.35);
  g.add(chim);

  g.userData.chimneyTop = new THREE.Vector3(-width * 0.28, height + 2.2, -0.35);
  g.userData.lightSpecs = { width: width * 0.94, yPos: height + 0.15, zFront: depth * 0.5 + 0.28 };
  return g;
}

export function createDetachedRuralHouse__build(sidingHex) {
  const g = new THREE.Group();
  const w = 6.4, h = 4.3, d = 5.4;

  const plinth = createOutlinedMesh(new THREE.BoxGeometry(w + 0.2, 0.45, d + 0.2), stoneMat, 0.04, false);
  plinth.position.y = 0.05;
  g.add(plinth);

  const body = createOutlinedMesh(new THREE.BoxGeometry(w, h, d), makeToonMat(sidingHex), 0.058);
  body.position.y = h * 0.5 + 0.18;
  g.add(body);

  const rShape = new THREE.Shape();
  rShape.moveTo(-(w * 0.5 + 0.35), 0);
  rShape.lineTo(0, 2.1);
  rShape.lineTo(w * 0.5 + 0.35, 0);
  rShape.closePath();
  const rGeo = new THREE.ExtrudeGeometry(rShape, { depth: d + 0.6, bevelEnabled: false });
  rGeo.translate(0, 0, -(d + 0.6) * 0.5);
  const roof = createOutlinedMesh(rGeo, sharedHouseRoofMat, 0.06);
  roof.position.y = h + 0.12;
  g.add(roof);

  const porch = createOutlinedMesh(new THREE.BoxGeometry(w * 0.92, 0.45, 1.8), stoneMat, 0.04, false);
  porch.position.set(0, 0.12, d * 0.5 + 0.88);
  g.add(porch);

  const pRoof = createOutlinedMesh(new THREE.BoxGeometry(w * 0.96, 0.2, 2.05), sharedHouseRoofMat, 0.04, false);
  pRoof.position.set(0, 2.6, d * 0.5 + 0.85);
  pRoof.rotation.x = 0.18;
  g.add(pRoof);

  [-w * 0.38, w * 0.38].forEach((px) => {
    const col = createOutlinedMesh(new THREE.BoxGeometry(0.22, 2.25, 0.22), trimWhiteMat, 0.03, false);
    col.position.set(px, 1.4, d * 0.5 + 1.6);
    g.add(col);
  });

  const door = createOutlinedMesh(new THREE.BoxGeometry(1.0, 2.0, 0.15), makeToonMat(0xbf4630), 0.03, false);
  door.position.set(0, 1.35, d * 0.5 + 0.06);
  g.add(door);

  [-w * 0.28, w * 0.28].forEach((wx) => {
    [1.65, h - 0.85].forEach((wy) => {
      const glass = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.84), warmWindowMat));
      glass.position.set(wx, wy, d * 0.5 + 0.08);
      g.add(glass);
      houseWindows.push({ mesh: glass, timer: Math.random() * 10 });
    });
  });

  const chim = createOutlinedMesh(new THREE.BoxGeometry(0.9, h + 1.4, 0.9), makeToonMat(0xa64632), 0.048, false);
  chim.position.set(-w * 0.48, (h + 1.4) * 0.5 + 0.1, -0.4);
  g.add(chim);

  g.userData.chimneyTop = new THREE.Vector3(-w * 0.48, h + 1.6, -0.4);
  g.userData.lightSpecs = { width: w * 0.9, yPos: 2.48, zFront: d * 0.5 + 1.82 };
  return g;
}

export function createGemeentehuis__build() {
  const g = new THREE.Group();
  const w = 16.0, h = 5.4, d = 5.6;

  const plinth = createOutlinedMesh(new THREE.BoxGeometry(w + 0.5, 0.52, d + 0.5), stoneMat, 0.045, false);
  plinth.position.y = 0.1;
  g.add(plinth);

  [0, 1, 2].forEach((step) => {
    const stepMesh = createOutlinedMesh(new THREE.BoxGeometry(w * 0.46 - step * 0.55, 0.22, 0.5), stoneMat, 0.025, false);
    stepMesh.position.set(0, 0.1 + step * 0.22, d * 0.5 + 0.55 + step * 0.46);
    g.add(stepMesh);
  });

  const body = createOutlinedMesh(new THREE.BoxGeometry(w, h, d), makeToonMat(0xfaf3e3), 0.06);
  body.position.y = h * 0.5 + 0.35;
  g.add(body);

  const cornice = createOutlinedMesh(new THREE.BoxGeometry(w + 0.3, 0.42, d + 0.3), trimWhiteMat, 0.038, false);
  cornice.position.y = h + 0.42;
  g.add(cornice);

  const pedimentShape = new THREE.Shape();
  pedimentShape.moveTo(-3.6, 0);
  pedimentShape.lineTo(0, 1.75);
  pedimentShape.lineTo(3.6, 0);
  pedimentShape.closePath();
  const pedimentGeo = new THREE.ExtrudeGeometry(pedimentShape, { depth: 0.65, bevelEnabled: false });
  pedimentGeo.translate(0, 0, -0.32);
  const pediment = createOutlinedMesh(pedimentGeo, registerSeasonalMat(0xe3d7bb, 0xf2f7fc), 0.05);
  pediment.position.set(0, h + 0.55, d * 0.5 + 1.35);
  g.add(pediment);

  [-2.85, -1.0, 1.0, 2.85].forEach((px) => {
    const col = createOutlinedMesh(new THREE.CylinderGeometry(0.25, 0.3, h - 0.2, 10), trimWhiteMat, 0.03, false);
    col.position.set(px, h * 0.5 + 0.25, d * 0.5 + 1.45);
    g.add(col);
  });

  const porchRoof = createOutlinedMesh(new THREE.BoxGeometry(7.2, 0.32, 2.05), trimWhiteMat, 0.04, false);
  porchRoof.position.set(0, h + 0.35, d * 0.5 + 1.35);
  g.add(porchRoof);

  const door = createOutlinedMesh(new THREE.BoxGeometry(1.65, 2.65, 0.16), makeToonMat(0x593423), 0.03, false);
  door.position.set(0, 1.65, d * 0.5 + 0.1);
  g.add(door);

  [-6.6, -4.4, -2.2, 2.2, 4.4, 6.6].forEach((wx) => {
    [1.7, h - 0.65].forEach((wy) => {
      const glass = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.42), warmWindowMat));
      glass.position.set(wx, wy, d * 0.5 + 0.08);
      g.add(glass);
      houseWindows.push({ mesh: glass, timer: Math.random() * 10 });
    });
  });

  const steepleBase = createOutlinedMesh(new THREE.BoxGeometry(2.1, 2.3, 2.1), trimWhiteMat, 0.045, false);
  steepleBase.position.set(0, h + 1.95, 0.4);
  g.add(steepleBase);

  const clockFace = new THREE.Mesh(new THREE.CircleGeometry(0.78, 16), clockFaceMat);
  clockFace.position.set(0, h + 1.95, 1.48);
  g.add(clockFace);
  // Donkere rand en 12 uurstreepjes
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.06, 6, 24), clockHandMat);
  rim.position.set(0, h + 1.95, 1.5);
  g.add(rim);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const tick = new THREE.Mesh(new THREE.BoxGeometry(k % 3 === 0 ? 0.07 : 0.04, k % 3 === 0 ? 0.17 : 0.11, 0.02), clockHandMat);
    tick.position.set(Math.sin(a) * 0.64, h + 1.95 + Math.cos(a) * 0.64, 1.5);
    tick.rotation.z = -a;
    g.add(tick);
  }
  // Echte wijzers die om het midden draaien (bijgewerkt met de speltijd, zie main.js)
  const makeHand = (len, thick) => {
    const pivot = new THREE.Group();
    pivot.position.set(0, h + 1.95, 1.52);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(thick, len, 0.03), clockHandMat);
    bar.position.y = len * 0.5 - 0.06;
    pivot.add(bar);
    g.add(pivot);
    return pivot;
  };
  const hourHand = makeHand(0.4, 0.075);
  const minuteHand = makeHand(0.6, 0.05);
  hourHand.position.z += 0.01;
  const hub = new THREE.Mesh(new THREE.CircleGeometry(0.06, 10), clockHandMat);
  hub.position.set(0, h + 1.95, 1.545);
  g.add(hub);
  townClockHands.push({ hour: hourHand, minute: minuteHand });
  markDynamic(hourHand, minuteHand); // draait/beweegt (zie core/static.js)

  const spire = createOutlinedMesh(new THREE.ConeGeometry(1.55, 3.4, 4), registerSeasonalMat(0x475666, 0xdce8f5), 0.05);
  spire.position.set(0, h + 4.75, 0.4);
  spire.rotation.y = Math.PI / 4;
  g.add(spire);

  const pole = createOutlinedMesh(new THREE.CylinderGeometry(0.07, 0.09, 4.6, 6), trimWhiteMat, 0.02, false);
  pole.position.set(5.6, 2.3, d * 0.5 + 1.1);
  g.add(pole);
  const flag = addOutline(new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.62, 0.03), flagMat), 0.016);
  flag.position.set(6.0, 4.3, d * 0.5 + 1.1);
  g.add(flag);

  g.userData.lightSpecs = { width: w * 0.92, yPos: h + 0.55, zFront: d * 0.5 + 0.35 };
  return g;
}

export function buildChristmasTownCenterpiece() {
  // De grote dorpsspar staat op het groen tussen het stadje en het meer.
  // Het hele jaar een flinke spar; in de winter met ballen, slinger, ster en cadeaus.
  const treeX = XMAS_TREE_POS.x;
  const treeZ = XMAS_TREE_POS.z;
  const baseY = getTerrainHeight(treeX, treeZ) - 0.05;

  const treeGroup = new THREE.Group();
  treeGroup.position.set(treeX, baseY, treeZ);
  scene.add(treeGroup);
  const decoGroup = new THREE.Group();
  decoGroup.position.set(treeX, baseY, treeZ);
  christmasGroup.add(decoGroup);

  const trunk = createOutlinedMesh(new THREE.CylinderGeometry(0.42, 0.62, 2.1, 8), makeToonMat(0x6b3f28), 0.05);
  trunk.position.y = 1.05;
  treeGroup.add(trunk);

  const spruceMat = makeToonMat(0x255e3a);
  const snowLayerMat = makeToonMat(0xf5faff);

  for (let tier = 0; tier < 5; tier++) {
    const r = 2.9 - tier * 0.48;
    const h = 2.5 - tier * 0.24;
    const y = 2.15 + tier * 1.55;
    const cone = createOutlinedMesh(new THREE.ConeGeometry(r, h, 9), spruceMat, 0.05);
    cone.position.y = y;
    treeGroup.add(cone);

    const snowSkirt = createOutlinedMesh(new THREE.ConeGeometry(r * 0.92, h * 0.45, 9), snowLayerMat, 0.04, false);
    snowSkirt.position.y = y + h * 0.26;
    snowSkirt.visible = false;
    treeGroup.add(snowSkirt);
    pineSnowCapObjects.push(snowSkirt);

    const ornaments = 9 - tier;
    for (let o = 0; o < ornaments; o++) {
      const ang = (o / ornaments) * Math.PI * 2 + tier * 0.5;
      const orbR = r * 0.84;
      const orb = addOutline(new THREE.Mesh(bulbGeo, xmasBulbMats[(o + tier) % xmasBulbMats.length]), 0.015);
      orb.scale.setScalar(1.3);
      orb.position.set(Math.cos(ang) * orbR, y - h * 0.28, Math.sin(ang) * orbR);
      decoGroup.add(orb);
    }
  }

  // Gouden slinger die in een spiraal om de boom loopt
  for (let k = 0; k < 70; k++) {
    const t = k / 70;
    const y = 1.6 + t * 7.4;
    const r = THREE.MathUtils.lerp(2.75, 0.55, t) * 0.92;
    const a = t * Math.PI * 2 * 3.2;
    const bead = addOutline(new THREE.Mesh(bulbGeo, garlandMat), 0.014);
    bead.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    decoGroup.add(bead);
  }

  const star = createOutlinedMesh(
    new THREE.OctahedronGeometry(0.72, 0),
    new THREE.MeshBasicMaterial({ color: 0xffe45e }),
    0.045,
    false,
    false
  );
  star.position.y = 9.75;
  decoGroup.add(star);
  giantStarMesh = star;
  markDynamic(star); // draait/beweegt (zie core/static.js)

  // Cadeaus onder de boom
  const giftColors = [0xd62839, 0x2d6e3e, 0x3f78a8, 0xffd23f, 0xc94a8a, 0xf6f2ea];
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + 0.3;
    const sz = 0.55 + (k % 3) * 0.2;
    const gift = createOutlinedMesh(new THREE.BoxGeometry(sz, sz * 0.8, sz), makeToonMat(giftColors[k % giftColors.length]), 0.025);
    gift.position.set(0, sz * 0.4, 0);
    const ribbonA = new THREE.Mesh(new THREE.BoxGeometry(sz + 0.02, sz * 0.82, 0.1), ribbonMat);
    ribbonA.position.copy(gift.position);
    const ribbonB = ribbonA.clone();
    ribbonB.rotation.y = Math.PI * 0.5;
    const giftHolder = new THREE.Group();
    giftHolder.add(gift, ribbonA, ribbonB);
    const gx = treeX + Math.cos(a) * 3.3;
    const gz = treeZ + Math.sin(a) * 3.3;
    giftHolder.position.set(gx, baseY, gz);
    giftHolder.rotation.y = a;
    christmasGroup.add(giftHolder);
    registerDestructible(giftHolder, gx, baseY, gz, 0.5, 'small', 6, 'Present');
    destructibles[destructibles.length - 1].season = 'winter';
  }

  // Zuurstokken in een kring rondom het plein
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    const cane = new THREE.Group();
    const stick = createOutlinedMesh(new THREE.CylinderGeometry(0.12, 0.12, 2.0, 8), caneWhiteMat, 0.02, false);
    stick.position.y = 1.0;
    cane.add(stick);
    for (let s = 0; s < 5; s++) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.04, 4, 10), caneRedMat);
      band.rotation.x = Math.PI * 0.5 + 0.35;
      band.position.y = 0.25 + s * 0.38;
      cane.add(band);
    }
    const hook = createOutlinedMesh(new THREE.TorusGeometry(0.3, 0.12, 6, 12, Math.PI), caneRedMat, 0.02, false);
    hook.position.set(0.3, 2.0, 0);
    cane.add(hook);
    const cx = treeX + Math.cos(a) * 7.0;
    const cz = treeZ + Math.sin(a) * 7.0;
    const cy = getTerrainHeight(cx, cz);
    cane.position.set(cx, cy, cz);
    cane.rotation.y = -a;
    christmasGroup.add(cane);
    registerDestructible(cane, cx, cy, cz, 0.4, 'small', 5, 'Candy cane');
    destructibles[destructibles.length - 1].season = 'winter';
  }

  hardColliders.push({ x: treeX, z: treeZ, r: 3.0 });
}

// =========================================================
// HULPFUNCTIES VOOR AANEENGESLOTEN GEVELRIJEN
// =========================================================
export function placeShopHelper(x, z, rotY, w, h, d, wall, awn, trim) {
  const shop = createAttachedShop(w, h, d, wall, awn, trim);
  shop.position.set(x, TOWN_ELEV + 0.14, z);
  shop.rotation.y = rotY;
  scene.add(shop);
  hardColliders.push({ x, z, r: Math.min(w, d) * 0.48 });
  addRoofStringLights(shop, shop.userData.lightSpecs.width, shop.userData.lightSpecs.yPos, shop.userData.lightSpecs.zFront);
}

export function placeRowHouseHelper(x, z, rotY, w, h, d, color, altRoof = false) {
  const house = createRowTownHouse(w, h, d, color, altRoof);
  house.position.set(x, TOWN_ELEV + 0.14, z);
  house.rotation.y = rotY;
  scene.add(house);
  hardColliders.push({ x, z, r: Math.min(w, d) * 0.48 });
  addRoofStringLights(house, house.userData.lightSpecs.width, house.userData.lightSpecs.yPos, house.userData.lightSpecs.zFront);

  if (house.userData.chimneyTop) {
    house.updateMatrixWorld(true);
    chimneySmokes.push({
      origin: house.userData.chimneyTop.clone().applyMatrix4(house.matrixWorld),
      timer: Math.random() * 2
    });
  }
}

// =========================================================
// HERKENBARE WINKELS: elk met eigen kleuren, naambord en typisch detail
// =========================================================
export const SHOP_TYPES = {
  bakery: { wall: 0xe8c9a0, awn: 0xb8432f, trim: 0x7a4a2a, label: 'BAKERY', bg: '#7a4a2a', fg: '#fff3de' },
  books: { wall: 0x2f5d50, awn: 0xe8c46a, trim: 0x1d3a32, label: 'BOOKS', bg: '#1d3a32', fg: '#f3e3c3' },
  pharmacy: { wall: 0xf2f0ea, awn: 0x2f8a4e, trim: 0x2f8a4e, label: 'PHARMACY', bg: '#2f8a4e', fg: '#ffffff' },
  hardware: { wall: 0x8c3a2a, awn: 0x3a3f45, trim: 0x3a3f45, label: 'HARDWARE', bg: '#3a3f45', fg: '#f4b41a' },
  barber: { wall: 0xdfe6ee, awn: 0x2f4f8a, trim: 0xb8243a, label: 'BARBER', bg: '#b8243a', fg: '#ffffff' },
  icecream: { wall: 0xf7c6d9, awn: 0x7fd1c7, trim: 0xe07ab8, label: 'ICE CREAM', bg: '#e07ab8', fg: '#ffffff' },
  post: { wall: 0xd8d2c4, awn: 0x2a4a8a, trim: 0x2a4a8a, label: 'POST OFFICE', bg: '#2a4a8a', fg: '#ffffff' },
  bank: { wall: 0xe6dcc6, awn: 0x4a4a4a, trim: 0x8a7a5a, label: 'BANK', bg: '#3a3a3a', fg: '#e8c46a' },
  cafe: { wall: 0x6b4a3a, awn: 0xe8dcc8, trim: 0x3a2a20, label: 'COFFEE', bg: '#3a2a20', fg: '#f3e3c3' },
  florist: { wall: 0xf3e8f0, awn: 0x8ac06a, trim: 0x6a9a4a, label: 'FLOWERS', bg: '#6a9a4a', fg: '#ffffff' },
  toys: { wall: 0xf4b41a, awn: 0x3f78a8, trim: 0xd94e3a, label: 'TOYS', bg: '#d94e3a', fg: '#ffffff' },
  grocery: { wall: 0x9ab06a, awn: 0xf5ead3, trim: 0x4a6a3a, label: 'GROCERY', bg: '#4a6a3a', fg: '#fff3de' },
  laundry: { wall: 0xbfdbe8, awn: 0x3f78a8, trim: 0x3f78a8, label: 'LAUNDRY', bg: '#3f78a8', fg: '#ffffff' },
  music: { wall: 0x4a3a6a, awn: 0xf4b41a, trim: 0x2a2040, label: 'RECORDS', bg: '#2a2040', fg: '#f4b41a' },
  pizza: { wall: 0xf2e6d0, awn: 0xd62839, trim: 0x2f8a4e, label: 'PIZZA', bg: '#2f8a4e', fg: '#ffffff' }
};

export const shopSignTexCache = new Map();
export function getShopSignTexture(cfg) {
  const aspect = cfg.aspect ?? 4;
  const key = `${cfg.label}|${cfg.bg}|${aspect.toFixed(2)}`;
  if (shopSignTexCache.has(key)) return shopSignTexCache.get(key);
  const canvas = document.createElement('canvas');
  const H = 96;
  const W = Math.max(192, Math.min(1024, Math.round(H * aspect)));
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = cfg.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = cfg.fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Zo groot mogelijk, maar altijd binnen het bord (met marge)
  let size = 62;
  ctx.font = `900 ${size}px system-ui, sans-serif`;
  const tw = ctx.measureText ? ctx.measureText(cfg.label).width : 0;
  if (tw > W * 0.9) size = Math.max(20, Math.floor(size * (W * 0.9) / tw));
  ctx.font = `900 ${size}px system-ui, sans-serif`;
  ctx.fillText(cfg.label, W / 2, H / 2 + 3);
  const tex = Object.assign(new THREE.CanvasTexture(canvas), { colorSpace: THREE.SRGBColorSpace });
  tex.needsUpdate = true;
  shopSignTexCache.set(key, tex);
  return tex;
}

export function addHangingSign(g, x, y, z, mesh) {
  const bracket = createOutlinedMesh(new THREE.BoxGeometry(0.08, 0.08, 0.9), streetPostMat, 0.015, false);
  bracket.position.set(x, y + 0.45, z + 0.45);
  g.add(bracket);
  mesh.position.set(x, y, z + 0.8);
  g.add(mesh);
}

export function createNamedShop__build(type, width, height, depth) {
  const cfg = SHOP_TYPES[type];
  const g = createAttachedShop(width, height, depth, cfg.wall, cfg.awn, cfg.trim);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.72, 0.5), new THREE.MeshBasicMaterial({ map: getShopSignTexture(cfg), ...SIGN_MAT_OPTS }));
  sign.position.set(0, height - 0.55, depth * 0.5 + 0.23);
  g.add(sign);
  const front = depth * 0.5;
  const sideX = width * 0.5 - 0.25;

  if (type === 'bakery') {
    const pretzel = createOutlinedMesh(new THREE.TorusKnotGeometry(0.28, 0.08, 40, 6, 2, 3), makeToonMat(0xc98a3a), 0.02, false);
    addHangingSign(g, sideX, 3.4, front, pretzel);
  } else if (type === 'barber') {
    const pole = new THREE.Group();
    const tube = createOutlinedMesh(new THREE.CylinderGeometry(0.14, 0.14, 1.1, 10), makeToonMat(0xffffff), 0.02, false);
    pole.add(tube);
    for (let k = 0; k < 4; k++) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.035, 4, 12), makeToonMat(k % 2 ? 0x2f4f8a : 0xd62839));
      band.rotation.x = Math.PI * 0.5 + 0.4;
      band.position.y = -0.4 + k * 0.27;
      pole.add(band);
    }
    [0.6, -0.6].forEach((cy) => {
      const cap = createOutlinedMesh(new THREE.SphereGeometry(0.16, 8, 6), makeToonMat(0xe8c46a), 0.015, false);
      cap.position.y = cy;
      pole.add(cap);
    });
    pole.position.set(-sideX + 0.1, 1.9, front + 0.3);
    g.add(pole);
  } else if (type === 'pharmacy') {
    const cross = new THREE.Group();
    const greenMat = new THREE.MeshBasicMaterial({ color: 0x3fd07a });
    cross.add(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.7, 0.24), greenMat));
    cross.add(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.24, 0.7), greenMat));
    cross.rotation.y = Math.PI * 0.5;
    addHangingSign(g, sideX, 3.5, front, cross);
  } else if (type === 'icecream') {
    const cone = new THREE.Group();
    const wafer = createOutlinedMesh(new THREE.ConeGeometry(0.45, 1.3, 10), makeToonMat(0xd9a45a), 0.03, false);
    wafer.rotation.x = Math.PI;
    cone.add(wafer);
    [[0xf7c6d9, 0.75], [0x7fd1c7, 1.25], [0xfff3de, 1.7]].forEach(([c, y]) => {
      const scoop = createOutlinedMesh(new THREE.SphereGeometry(0.42, 10, 8), makeToonMat(c), 0.025, false);
      scoop.position.y = y - 0.2;
      cone.add(scoop);
    });
    cone.position.set(0, height + 1.4, front - 0.25);
    g.add(cone);
  } else if (type === 'post') {
    const flagPole = createOutlinedMesh(new THREE.CylinderGeometry(0.05, 0.06, 4.0, 6), makeToonMat(0xd9d9d9), 0.015, false);
    flagPole.position.set(sideX, height + 1.6, front - 0.4);
    g.add(flagPole);
    const flag = addOutline(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 0.03), new THREE.MeshBasicMaterial({ color: 0x2a4a8a, side: THREE.DoubleSide })), 0.016);
    flag.position.set(sideX + 0.58, height + 3.2, front - 0.4);
    g.add(flag);
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.12), new THREE.MeshBasicMaterial({ color: 0xd62839, side: THREE.DoubleSide }));
    stripe.position.set(sideX + 0.58, height + 3.0, front - 0.39);
    g.add(stripe);
  } else if (type === 'bank') {
    [-0.85, 0.85].forEach((cx) => {
      const col = createOutlinedMesh(new THREE.CylinderGeometry(0.16, 0.18, 2.4, 10), makeToonMat(0xf3ead6), 0.02, false);
      col.position.set(cx, 1.2, front + 0.25);
      g.add(col);
    });
  } else if (type === 'books') {
    const book = createOutlinedMesh(new THREE.BoxGeometry(0.12, 0.55, 0.42), makeToonMat(0xb8432f), 0.015, false);
    addHangingSign(g, sideX, 3.4, front, book);
  } else if (type === 'cafe') {
    const cup = new THREE.Group();
    const body = createOutlinedMesh(new THREE.CylinderGeometry(0.22, 0.17, 0.35, 10), makeToonMat(0xffffff), 0.015, false);
    cup.add(body);
    const handle = addOutline(new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 4, 8), makeToonMat(0xffffff)), 0.013);
    handle.position.x = 0.24;
    cup.add(handle);
    addHangingSign(g, sideX, 3.4, front, cup);
  } else if (type === 'florist' || type === 'grocery') {
    [-width * 0.28, width * 0.28].forEach((bx) => {
      const box = createOutlinedMesh(new THREE.BoxGeometry(1.2, 0.3, 0.35), makeToonMat(0x6b4a2b), 0.015, false);
      box.position.set(bx, 0.6, front + 0.25);
      g.add(box);
      for (let k = 0; k < 4; k++) {
        const bloom = addOutline(new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 5), makeToonMat(type === 'grocery' ? [0xd94e3a, 0xf4b41a, 0x6cc04a, 0xe0762f][k] : [0xe07ab8, 0xffd23f, 0xd94e3a, 0xffffff][k])), 0.016);
        bloom.position.set(bx - 0.42 + k * 0.28, 0.85, front + 0.25);
        g.add(bloom);
      }
    });
  } else if (type === 'hardware') {
    const saw = createOutlinedMesh(new THREE.BoxGeometry(0.1, 0.4, 0.75), makeToonMat(0xc9d2da), 0.015, false);
    addHangingSign(g, sideX, 3.4, front, saw);
  } else if (type === 'pizza') {
    const pie = createOutlinedMesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 14), makeToonMat(0xf0b84a), 0.015, false);
    pie.rotation.z = Math.PI * 0.5;
    addHangingSign(g, sideX, 3.4, front, pie);
  } else if (type === 'music') {
    const record = createOutlinedMesh(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 16), makeToonMat(0x1a1a1a), 0.015, false);
    record.rotation.z = Math.PI * 0.5;
    addHangingSign(g, sideX, 3.4, front, record);
  }
  return g;
}

// Klein pleintje tussen de panden: gras, boom en een bankje
export function createPocketPark(x, z, rotY) {
  const lawn = createOutlinedMesh(new THREE.BoxGeometry(4.3, 0.2, 6.0), blockLawnMat, 0.02, false, true);
  lawn.position.set(x, TOWN_ELEV + 0.18, z);
  lawn.rotation.y = rotY;
  scene.add(lawn);
  const tree = createParkTree();
  tree.position.set(x, TOWN_ELEV + 0.28, z);
  scene.add(tree);
  hardColliders.push({ x, z, r: 0.6 });
  const fwd = { x: Math.sin(rotY), z: Math.cos(rotY) };
  createBench(x + fwd.x * 2.2, z + fwd.z * 2.2, rotY + Math.PI);
}

export function placeNamedShop(x, z, rotY, type, w, h, d) {
  const shop = createNamedShop(type, w, h, d);
  shop.position.set(x, TOWN_ELEV + 0.14, z);
  shop.rotation.y = rotY;
  scene.add(shop);
  hardColliders.push({ x, z, r: Math.min(w, d) * 0.48 });
  addRoofStringLights(shop, shop.userData.lightSpecs.width, shop.userData.lightSpecs.yPos, shop.userData.lightSpecs.zFront);
}

// =========================================================
// APPARTEMENTENGEBOUWEN: 4 verdiepingen met balkons, entree-luifel en watertoren op het dak
// =========================================================
export function createApartmentBuilding__build(width, floors, depth, wallHex, trimHex, withTower = true, opts = {}) {
  floors = Math.min(3, floors);
  const roofType = opts.roof ?? 'flat';
  const g = new THREE.Group();
  const floorH = 3.0;
  const h = floors * floorH + 0.6;
  const wallMat = makeToonMat(wallHex);
  const trimMat = registerSeasonalMat(trimHex, 0xf2f7fc);

  const body = createOutlinedMesh(new THREE.BoxGeometry(width, h, depth), wallMat, 0.055);
  body.position.y = h * 0.5;
  g.add(body);
  for (let f = 1; f < floors; f++) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.16, depth + 0.08), trimMat);
    band.position.y = f * floorH + 0.3;
    g.add(band);
  }
  if (roofType === 'gable') {
    // Puntdak met dakkapel: oud houten appartementenpand
    const rShape = new THREE.Shape();
    rShape.moveTo(-(width * 0.5 + 0.4), 0);
    rShape.lineTo(0, 2.2);
    rShape.lineTo(width * 0.5 + 0.4, 0);
    rShape.closePath();
    const rGeo = new THREE.ExtrudeGeometry(rShape, { depth: depth + 0.6, bevelEnabled: false });
    rGeo.translate(0, 0, -(depth + 0.6) * 0.5);
    const roof = createOutlinedMesh(rGeo, registerSeasonalMat(opts.roofHex ?? 0x5a4a44, 0xf2f6fb), 0.05);
    roof.position.y = h;
    g.add(roof);
    const dormer = createOutlinedMesh(new THREE.BoxGeometry(1.4, 1.0, 1.2), wallMat, 0.03, false);
    dormer.position.set(0, h + 0.9, depth * 0.5 - 0.6);
    g.add(dormer);
    const dGlass = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.6), warmWindowMat));
    dGlass.position.set(0, h + 0.9, depth * 0.5 + 0.01);
    g.add(dGlass);
    houseWindows.push({ mesh: dGlass, timer: Math.random() * 10 });
    withTower = false;
  } else {
    const parapet = createOutlinedMesh(new THREE.BoxGeometry(width + 0.3, 0.6, depth + 0.3), trimMat, 0.04, false);
    parapet.position.y = h + 0.2;
    g.add(parapet);
    const roofFill = new THREE.Mesh(new THREE.BoxGeometry(width - 0.2, 0.1, depth - 0.2), makeToonMat(0x5a5a60));
    roofFill.position.y = h + 0.45;
    g.add(roofFill);
  }

  const cols = Math.max(2, Math.floor(width / 2.1));
  const colStep = width / cols;
  for (let f = 0; f < floors; f++) {
    const wy = f * floorH + 1.8;
    for (let c = 0; c < cols; c++) {
      const wx = -width * 0.5 + colStep * (c + 0.5);
      if (f === 0 && Math.abs(wx) < 1.1) continue; // entree
      const glass = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.3), warmWindowMat));
      glass.position.set(wx, wy, depth * 0.5 + 0.06);
      g.add(glass);
      houseWindows.push({ mesh: glass, timer: Math.random() * 10 });
      // Erkers: uitstekende raamkasten over de verdiepingen
      if (opts.bays && f > 0 && (c === 0 || c === cols - 1)) {
        const bay = createOutlinedMesh(new THREE.BoxGeometry(1.4, 2.0, 0.7), wallMat, 0.03, false);
        bay.position.set(wx, wy - 0.1, depth * 0.5 + 0.35);
        g.add(bay);
        const bayGlass = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.2), warmWindowMat));
        bayGlass.position.set(wx, wy, depth * 0.5 + 0.71);
        g.add(bayGlass);
        houseWindows.push({ mesh: bayGlass, timer: Math.random() * 10 });
        continue;
      }
      // Balkons op de verdiepingen, om en om
      if (!opts.noBalconies && f > 0 && (c + f) % 2 === 0) {
        const slab = createOutlinedMesh(new THREE.BoxGeometry(1.5, 0.14, 0.9), trimMat, 0.02, false);
        slab.position.set(wx, wy - 0.95, depth * 0.5 + 0.45);
        g.add(slab);
        const rail = createOutlinedMesh(new THREE.BoxGeometry(1.5, 0.55, 0.06), streetPostMat, 0.015, false);
        rail.position.set(wx, wy - 0.6, depth * 0.5 + 0.88);
        g.add(rail);
      }
    }
    // Zijramen
    [-1, 1].forEach((side) => {
      for (let c = 0; c < Math.max(1, Math.floor(depth / 3)); c++) {
        const glass = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.2), warmWindowMat));
        glass.position.set(side * (width * 0.5 + 0.06), wy, -depth * 0.5 + (depth / Math.floor(depth / 3)) * (c + 0.5));
        glass.rotation.y = side * Math.PI * 0.5;
        g.add(glass);
        houseWindows.push({ mesh: glass, timer: Math.random() * 10 });
      }
    });
  }
  // Entree met luifel en dubbele deur
  const door = createOutlinedMesh(new THREE.BoxGeometry(1.6, 2.3, 0.12), makeToonMat(0x3a2a20), 0.025, false);
  door.position.set(0, 1.15, depth * 0.5 + 0.04);
  g.add(door);
  const canopy = createOutlinedMesh(new THREE.BoxGeometry(2.6, 0.18, 1.4), trimMat, 0.03, false);
  canopy.position.set(0, 2.6, depth * 0.5 + 0.7);
  g.add(canopy);
  const steps = createOutlinedMesh(new THREE.BoxGeometry(2.2, 0.2, 0.8), stoneMat, 0.02, false, true);
  steps.position.set(0, 0.1, depth * 0.5 + 0.4);
  g.add(steps);

  if (withTower) {
    // Houten watertoren op het dak — typisch voor oude Amerikaanse appartementen
    const tower = new THREE.Group();
    [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]].forEach(([lx, lz]) => {
      const leg = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.6, 0.12), streetPostMat), 0.016);
      leg.position.set(lx, 0.8, lz);
      tower.add(leg);
    });
    const tank = createOutlinedMesh(new THREE.CylinderGeometry(1.05, 1.05, 1.8, 12), makeToonMat(0x8a5a33), 0.035);
    tank.position.y = 2.5;
    tower.add(tank);
    const cap = createOutlinedMesh(new THREE.ConeGeometry(1.15, 0.8, 12), registerSeasonalMat(0x5a5a60, 0xf2f6fb), 0.03, false);
    cap.position.y = 3.8;
    tower.add(cap);
    tower.position.set(width * 0.22, h + 0.5, -depth * 0.15);
    tower.scale.setScalar(Math.min(1, width / 8));
    g.add(tower);
  }
  g.userData.lightSpecs = { width: width * 0.94, yPos: h + 0.4, zFront: depth * 0.5 + 0.2 };
  return g;
}

export function placeApartment(x, z, rotY, width, floors, depth, wallHex, trimHex, withTower = true, opts = {}) {
  const apt = createApartmentBuilding(width, floors, depth, wallHex, trimHex, withTower, opts);
  apt.position.set(x, TOWN_ELEV + 0.14, z);
  apt.rotation.y = rotY;
  scene.add(apt);
  // Botscirkels verdeeld over de breedte (lokale x-as volgt de rotatie)
  const n = Math.max(1, Math.round(width / 4));
  for (let k = 0; k < n; k++) {
    const lx = -width * 0.5 + (width / n) * (k + 0.5);
    hardColliders.push({ x: x + Math.cos(rotY) * lx, z: z - Math.sin(rotY) * lx, r: Math.min(depth, width / n) * 0.55 });
  }
  addRoofStringLights(apt, apt.userData.lightSpecs.width, apt.userData.lightSpecs.yPos, apt.userData.lightSpecs.zFront);
}

// =========================================================
// OPBOUW PINEWOOD CREEK CENTRUM
// =========================================================
export function buildPinewoodTown() {
  const sidewalkTopY = TOWN_ELEV + 0.14;
  const SW = 2.0;

  createSeamlessBlockBase(-23.95, -4.05, 84.75, 107.95, SW, courtyardPaverMat);
  placeCornerLamps(-23.95, -4.05, 84.75, 107.95, 1.0);

  [
    { x: -19.9625, h: 6.2, type: 'bakery' },
    { x: -15.9875, h: 5.3, type: 'books' },
    { x: -12.0125, h: 6.8, type: 'pharmacy' },
    { x: -8.0375,  h: 5.7, type: 'hardware' }
  ].forEach((s) => placeNamedShop(s.x, 89.85, Math.PI, s.type, 3.975, s.h, 6.2));

  placeNamedShop(-8.75, 94.8, Math.PI / 2, 'cafe', 3.7, 5.4, 5.4);
  placeShopHelper(-8.75, 98.5, Math.PI / 2, 3.7, 5.9, 5.4, 0xb85242, 0xfff3de, 0x6b281e);

  placeNamedShop(-19.25, 94.8, -Math.PI / 2, 'florist', 3.7, 5.6, 5.4);
  placeShopHelper(-19.25, 98.5, -Math.PI / 2, 3.7, 5.1, 5.4, 0xc98b63, 0x2d6e3e, 0x6e4429);

  const swOakHouses = [
    { x: -19.9625, c: 0x9ab06a, alt: false },
    { x: -15.9875, c: 0xd8a948, alt: true },
    { x: -12.0125, c: 0xb84a39, alt: false },
    { x: -8.0375,  c: 0x6792ab, alt: true }
  ];
  swOakHouses.forEach((h) => placeRowHouseHelper(h.x, 102.725, 0, 3.975, 4.4, 4.75, h.c, h.alt));

  createSeamlessBlockBase(4.05, 23.95, 84.75, 107.95, SW, plazaTileMat);
  placeCornerLamps(4.05, 23.95, 84.75, 107.95, 1.0);

  const fountain = createFountain();
  fountain.position.set(14.0, sidewalkTopY, 92.6);
  scene.add(fountain);
  hardColliders.push({ x: 14.0, z: 92.6, r: 2.55 });

  [
    [14.0, 88.7, 0],
    [14.0, 96.5, Math.PI],
    [9.4,  91.2, Math.PI / 2],
    [9.4,  94.0, Math.PI / 2],
    [18.6, 91.2, -Math.PI / 2],
    [18.6, 94.0, -Math.PI / 2]
  ].forEach(([bx, bz, rot]) => createBench(bx, bz, rot));

  [
    [7.4,  88.4],
    [20.6, 88.4],
    [7.4,  93.2],
    [20.6, 93.2]
  ].forEach(([tx, tz]) => {
    const pTree = createPlazaGrateTree();
    pTree.position.set(tx, sidewalkTopY, tz);
    scene.add(pTree);
    hardColliders.push({ x: tx, z: tz, r: 0.65 });
  });

  const townHall = createGemeentehuis();
  townHall.position.set(14.0, sidewalkTopY, 103.0);
  townHall.rotation.y = Math.PI;
  scene.add(townHall);
  [7.6, 10.8, 14.0, 17.2, 20.4].forEach((hx) => hardColliders.push({ x: hx, z: 103.0, r: 2.9 }));
  addRoofStringLights(townHall, townHall.userData.lightSpecs.width, townHall.userData.lightSpecs.yPos, townHall.userData.lightSpecs.zFront);

  createSeamlessBlockBase(-23.95, -4.05, 116.05, 134.85, SW, courtyardPaverMat);
  placeCornerLamps(-23.95, -4.05, 116.05, 134.85, 1.0);

  [
    { x: -19.9625, h: 5.5, type: 'barber' },
    { x: -15.9875, h: 6.3, type: 'icecream' },
    { x: -12.0125, h: 5.2, type: 'post' },
    { x: -8.0375,  h: 6.0, type: 'bank' }
  ].forEach((s) => placeNamedShop(s.x, 121.05, Math.PI, s.type, 3.975, s.h, 6.0));

  placeRowHouseHelper(-18.6, 126.4, -Math.PI / 2, 4.3, 4.5, 5.0, 0xe6a147, false);
  placeRowHouseHelper(-18.6, 130.7, -Math.PI / 2, 4.3, 4.2, 5.0, 0x84a876, true);

  placeRowHouseHelper(-9.4, 126.4, Math.PI / 2, 4.3, 4.3, 5.0, 0x5b83a1, true);
  placeRowHouseHelper(-9.4, 130.7, Math.PI / 2, 4.3, 4.6, 5.0, 0xd66853, false);

  createSeamlessBlockBase(4.05, 23.95, 116.05, 134.85, SW, courtyardPaverMat);
  placeCornerLamps(4.05, 23.95, 116.05, 134.85, 1.0);

  placeNamedShop(8.0375,  121.05, Math.PI, 'toys', 3.975, 6.4, 6.0);
  placeNamedShop(12.0125, 121.05, Math.PI, 'music', 3.975, 5.6, 6.0);
  placeRowHouseHelper(15.9875, 121.4, Math.PI, 3.975, 4.7, 5.0, 0xe3b857, false);
  placeRowHouseHelper(19.9625, 121.4, Math.PI, 3.975, 4.4, 5.0, 0x7a9e7e, true);

  placeRowHouseHelper(9.4, 126.4, -Math.PI / 2, 4.3, 4.4, 5.0, 0xc9966b, false);
  placeRowHouseHelper(9.4, 130.7, -Math.PI / 2, 4.3, 4.6, 5.0, 0x9ab06a, true);

  placeRowHouseHelper(18.6, 126.4, Math.PI / 2, 4.3, 4.5, 5.0, 0xb84a39, true);
  placeRowHouseHelper(18.6, 130.7, Math.PI / 2, 4.3, 4.2, 5.0, 0x5b83a1, false);

  createSeamlessBlockBase(-42.6, -32.05, 84.75, 116.1, SW, courtyardPaverMat);
  placeCornerLamps(-42.6, -32.05, 84.75, 116.1, 1.0);

  placeNamedShop(-37.05, 89.05,  Math.PI / 2, 'grocery', 4.6, 5.8, 6.0);
  placeNamedShop(-37.05, 93.65,  Math.PI / 2, 'laundry', 4.6, 5.2, 6.0);
  placeRowHouseHelper(-37.4, 98.2,  Math.PI / 2, 4.5, 4.4, 5.0, 0xe3b857, false);
  // Pleintje als adempauze in de rij
  createPocketPark(-37.4, 102.7, Math.PI / 2);
  placeApartment(-37.3, 108.4, Math.PI / 2, 6.8, 3, 7.2, 0xb5654a, 0xe8dcc8, true);
  placeRowHouseHelper(-37.4, 113.9, Math.PI / 2, 3.6, 4.2, 5.0, 0x84a876, false);

  createSeamlessBlockBase(32.05, 42.6, 84.75, 116.1, SW, courtyardPaverMat);
  placeCornerLamps(32.05, 42.6, 84.75, 116.1, 1.0);

  placeShopHelper(37.05, 89.05,  -Math.PI / 2, 4.6, 6.0, 6.0, 0x4d728f, 0xd95d30, 0x293f52);
  placeShopHelper(37.05, 93.65,  -Math.PI / 2, 4.6, 5.3, 6.0, 0xd49a45, 0xfff3de, 0x73501c);
  createPocketPark(37.4, 98.2, -Math.PI / 2);
  placeRowHouseHelper(37.4, 102.7, -Math.PI / 2, 4.5, 4.3, 5.0, 0xc9966b, false);
  placeApartment(37.3, 108.4, -Math.PI / 2, 6.8, 2, 7.2, 0x6b8aa6, 0xf2ece0, false, { roof: 'gable', roofHex: 0x3d4b5c });
  placeRowHouseHelper(37.4, 113.9, -Math.PI / 2, 3.6, 4.4, 5.0, 0xe3b857, true);

  // ---- Twee nieuwe blokken ten zuiden van Oak Street, langs de doorgetrokken lanen ----
  createSeamlessBlockBase(-44.0, -32.05, 116.05, 134.85, SW, courtyardPaverMat);
  placeCornerLamps(-44.0, -32.05, 116.05, 134.85, 1.0);
  placeApartment(-37.8, 120.05, Math.PI / 2, 6.5, 2, 7.0, 0xe3cfa8, 0x7a5a3a, false, { roof: 'gable', roofHex: 0x8a3a2a, noBalconies: true });
  placeRowHouseHelper(-37.4, 125.4, Math.PI / 2, 4.2, 4.5, 5.0, 0xd66853, false);
  placeApartment(-37.8, 130.85, Math.PI / 2, 6.5, 3, 7.0, 0x9a5a44, 0xe8dcc8, true);

  createSeamlessBlockBase(32.05, 44.0, 116.05, 134.85, SW, courtyardPaverMat);
  placeCornerLamps(32.05, 44.0, 116.05, 134.85, 1.0);
  placeApartment(37.8, 120.0, -Math.PI / 2, 6.6, 3, 7.0, 0x7a9e7e, 0xf2ece0, true, { bays: true, noBalconies: true });
  placeNamedShop(37.6, 125.7, -Math.PI / 2, 'pizza', 4.4, 5.4, 6.0);
  placeRowHouseHelper(37.8, 130.0, -Math.PI / 2, 3.8, 4.4, 5.0, 0x5b83a1, true);

  [
    [-14.0, 85.95],
    [10.5,  85.95],
    [-14.0, 107.0],
    [19.5,  107.0],
    [-14.0, 117.0],
    [14.0,  117.0],
    [-5.0,  96.5],
    [5.0,   96.5],
    [-33.0, 100.5],
    [33.0,  100.5],
    [-33.0, 126.0],
    [33.0,  125.5]
  ].forEach(([hx, hz]) => createSmashableHydrant(hx, hz));

  [
    [-18.0, 86.05],
    [-10.0, 86.05],
    [11.8,  86.05],
    [16.2,  86.05],
    [-23.0, 96.5],
    [23.0,  96.5],
    [-10.0, 107.0],
    [-10.0, 117.0],
    [10.0,  117.0],
    [-5.0,  125.0],
    [-33.0, 91.5],
    [33.0,  109.5],
    [-33.0, 118.5],
    [33.0,  133.5]
  ].forEach(([tx, tz]) => createTrashBin(tx, tz));

  buildChristmasTownCenterpiece();
}
buildPinewoodTown();

// =========================================================
// Kaart: gebouwen krijgen hun soort mee (zie map-tags.js)
export function createAttachedShop(...args) { return tagMap(createAttachedShop__build(...args), 'shop'); }
export function createRowTownHouse(...args) { return tagMap(createRowTownHouse__build(...args), 'home'); }
export function createDetachedRuralHouse(...args) { return tagMap(createDetachedRuralHouse__build(...args), 'home'); }
export function createGemeentehuis(...args) { return tagMap(createGemeentehuis__build(...args), 'civic'); }
export function createNamedShop(...args) { return tagMap(createNamedShop__build(...args), 'shop'); }
export function createApartmentBuilding(...args) { return tagMap(createApartmentBuilding__build(...args), 'home'); }
