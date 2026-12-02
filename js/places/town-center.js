import { XMAS_TREE_POS, bulbGeo, caneRedMat, caneWhiteMat, garlandMat, houseWindows, ribbonMat, sharedHouseRoofMat, stoneMat, streetPostMat, trimWhiteMat, warmWindowMat, xmasBulbMats } from './town-kit.js';

// Gedeelde onderdelen van het dorp: het vrijstaande huis op de percelen, de grote kerstboom en de winkelsoorten
// (naambord en typisch detail) voor Downtown.
import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, christmasGroup, pineSnowCapObjects, addOutline, addFrameOutline } from '../core/scene-setup.js';
import { hardColliders, registerDestructible, destructibles } from '../physics/demolition.js';
import { getTerrainHeight } from '../world/terrain.js';
import { tagMap } from '../core/map-tags.js';
import { markDynamic } from '../core/static.js';
import { fitText, signTexture } from '../core/sign-text.js';
// Tekst op borden: altijd net vóór het bord tekenen (geen flikkeren/wegvallen op afstand)
// Borden: echte sRGB-kleuren en geen filmische tonemapping, zodat rood rood blijft en tekst scherp is
const SIGN_MAT_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };

export let giantStarMesh = null;

// VRIJSTAAND HUIS (percelen buiten het dorp, zie rural-homes.js)
// =========================================================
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

export function buildChristmasTownCenterpiece(groundY = null) {
  // De grote dorpsspar staat op het groen tussen het stadje en het meer.
  // Het hele jaar een flinke spar; in de winter met ballen, slinger, ster en cadeaus.
  const treeX = XMAS_TREE_POS.x;
  const treeZ = XMAS_TREE_POS.z;
  const baseY = groundY ?? getTerrainHeight(treeX, treeZ) - 0.05;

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
  const W = Math.max(192, Math.min(1536, Math.round(H * aspect)));
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = cfg.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = cfg.fg;
  fitText(ctx, cfg.label, W / 2, H / 2, W, H, { maxPx: 66 });
  const tex = signTexture(canvas);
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

// Het typische detail van een winkel (uithangbord, kapperspaal, ijshoorntje op het dak, ...). front: z van de
// voorgevel; height: bovenkant van de gevel.
export function addShopDetail(g, type, width, height, front) {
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

// Het centrum zelf wordt opgebouwd in places/downtown.js (stratenplan in world/town-plan.js).


// =========================================================
// Kaart: gebouwen krijgen hun soort mee (zie map-tags.js)
export function createDetachedRuralHouse(...args) { return tagMap(createDetachedRuralHouse__build(...args), 'home'); }
