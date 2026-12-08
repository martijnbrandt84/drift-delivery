import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, christmasGroup, deciduousFoliageObjects, pineSnowCapObjects, addOutline, addFrameOutline } from '../core/scene-setup.js';
import { ruralLots } from '../world/water-lots.js';
import { hardColliders, registerDestructible, destructibles } from '../physics/demolition.js';
import { houseWindows, warmWindowMat, PARK_AISLE, PARK_BAY_W, PARK_BAY_D, markBay, createParkTree, createSmashableStreetLampAt, createBenchAt } from './town.js';
import { tagMap } from '../core/map-tags.js';
import { createLogPile } from '../physics/log-piles.js';
import { createPineFast, createDeciduousTreeFast } from '../world/props.js';
import { plantForestPatch, lotBoxDist, lotLocal, edgeWobble } from '../world/island-scenery.js';
import { getTerrainHeight } from '../world/terrain.js';
import { fitText, fitLines, signTexture, signCanvas } from '../core/sign-text.js';
import { logoSignTexture } from '../core/logos.js';
import { declareScale } from '../core/scale.js';
import { box, cyl, texturedBlock } from './downtown-kit.js';
import { placePlanter } from './diner.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

// =========================================================
// PINEWOOD GARDEN CENTER aan de kustweg in het zuidwesten
// Ontwerp U1: een venlo-kas op een veldstenen voet met een cederhouten entreepaviljoen recht tegenover de inrit,
// rechts de glazen kop van café "The Potting Shed" met een terras ervoor, links een schaduwhal boven de omheinde
// buitenafdeling met plantentafels, twee rijen parkeervakken en een seizoensplein:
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
  const plantMats = [makeToonMat(0x4f8a3c), makeToonMat(0x6a9a40), makeToonMat(0x3f6e3c)];
  const flowerMats = [makeToonMat(0xe45a7a), makeToonMat(0xf2c230), makeToonMat(0xf6f2ea), makeToonMat(0x8a5ac8)];
  const potMat = makeToonMat(0xb8643a);
  const tableMat = makeToonMat(0x6b6f74);

  // ---- Ondergrond: parkeerplaats (asfalt), stoep en terras (tegels), schaduwhal, buitenafdeling en seizoensplein (grind) ----
  slab(-16, 12, -3.8, 14.6, asphaltMat);
  slab(-16, 17, -8, -3.8, paveMat);
  slab(16.5, 31.8, -7.6, -2.2, paveMat); // terras voor het café
  slab(-31, -16, -21, -4, gravelMat);
  slab(13.4, 31.8, -1.6, 14.6, gravelMat); // seizoensplein: tot de voorrand van het terrein, rechts in lijn met het caféterras
  slab(-16.5, 26.6, -22, -7.6, paveMat, null, 0.08); // sokkel onder kas en café

  const stoneHex = 0x9c9182;
  const cedarMat = makeToonMat(0xa0663e);
  const cedarDarkMat = makeToonMat(0x6e4429);
  const aluMat = makeToonMat(0xd5d9dc);
  const steelMat = makeToonMat(0x3a3f45);
  const trimGreenMat = makeToonMat(0x2f5e3f);
  const gableGlassMat = glassMat.clone(); // eigen exemplaar voor de dubbelzijdige driehoeken
  gableGlassMat.side = THREE.DoubleSide;
  // latten op een gevel als één mesh (de latten zijn zelf de lijnen op de gevel)
  const battens = (grp, { x0, x1, y0, y1, z, step = 0.5 }) => {
    const geos = [];
    for (let x = x0 + step * 0.5; x < x1; x += step) geos.push(new THREE.BoxGeometry(0.07, y1 - y0, 0.05).translate(x, (y0 + y1) / 2, z));
    grp.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(geos), cedarDarkMat));
  };
  const merged = (geos, mat, line) => createOutlinedMesh(BufferGeometryUtils.mergeGeometries(geos), mat, line, false);

  // ---- Venlo-kas: veldstenen voet, glazen wanden met aluminium stijlen, tien glazen kapjes met luchtramen ----
  const VX0 = -16, VX1 = 17, VZ0 = -21.5, VZ1 = -7.6;
  const VW = VX1 - VX0, VD = VZ1 - VZ0, EAVE = 5.0, RISE = 1.4;
  const kas = tagMap(new THREE.Group(), 'shop');
  kas.position.set((VX0 + VX1) / 2, 0.16, (VZ0 + VZ1) / 2);
  g.add(kas);
  texturedBlock(kas, 'stone', stoneHex, VW, 0.7, VD, 0, 0, 0, ['front', 'back', 'left', 'right']);
  const kasWalls = new THREE.Mesh(new THREE.BoxGeometry(VW - 0.1, EAVE - 0.7, VD - 0.1), glassMat);
  kasWalls.position.y = 0.7 + (EAVE - 0.7) / 2;
  kas.add(kasWalls);
  {
    const geos = [];
    const wallH = EAVE - 0.7;
    const nx = Math.round(VW / 1.65);
    for (let k = 0; k <= nx; k++) {
      const x = -VW / 2 + (k * VW) / nx;
      [-VD / 2, VD / 2].forEach((z) => geos.push(new THREE.BoxGeometry(0.1, wallH, 0.1).translate(x, 0.7 + wallH / 2, z)));
    }
    const nz = Math.round(VD / 1.75);
    for (let k = 1; k < nz; k++) {
      const z = -VD / 2 + (k * VD) / nz;
      [-VW / 2, VW / 2].forEach((x) => geos.push(new THREE.BoxGeometry(0.1, wallH, 0.1).translate(x, 0.7 + wallH / 2, z)));
    }
    [0.75, EAVE * 0.62].forEach((y) => {
      [-VD / 2, VD / 2].forEach((z) => geos.push(new THREE.BoxGeometry(VW, 0.08, 0.08).translate(0, y, z)));
      [-VW / 2, VW / 2].forEach((x) => geos.push(new THREE.BoxGeometry(0.08, 0.08, VD).translate(x, y, 0)));
    });
    // kapjes: nok en goot per vak, spanten op de kopgevels
    const NB = 10;
    const BW = VW / NB;
    const HALF = BW / 2;
    const SL = Math.hypot(HALF, RISE);
    const ANG = Math.atan2(RISE, HALF);
    const panes = [];
    const tris = [];
    const vents = [];
    for (let b = 0; b < NB; b++) {
      const a = -VW / 2 + b * BW;
      [[a + HALF / 2, ANG], [a + HALF * 1.5, -ANG]].forEach(([cx, rz]) => {
        panes.push(new THREE.BoxGeometry(SL, 0.04, VD).rotateZ(rz).translate(cx, EAVE + RISE / 2, 0));
        [-VD / 2, VD / 2].forEach((z) => geos.push(new THREE.BoxGeometry(SL, 0.1, 0.1).rotateZ(rz).translate(cx, EAVE + RISE / 2, z)));
      });
      geos.push(new THREE.BoxGeometry(0.12, 0.12, VD + 0.1).translate(a + HALF, EAVE + RISE, 0));
      geos.push(new THREE.BoxGeometry(0.24, 0.16, VD + 0.2).translate(a, EAVE, 0));
      [-VD / 2, VD / 2].forEach((z) => tris.push(a, EAVE, z, a + HALF, EAVE + RISE, z, a + BW, EAVE, z));
      // luchtramen open aan de ene kant van de nok, om en om
      if (b % 2 === 0) [-VD / 4, VD / 4].forEach((z) => vents.push(new THREE.BoxGeometry(1.0, 0.05, 2.2).translate(-0.5, 0, 0).rotateZ(ANG + 0.35).translate(a + HALF, EAVE + RISE + 0.02, z)));
    }
    geos.push(new THREE.BoxGeometry(0.24, 0.16, VD + 0.2).translate(VW / 2, EAVE, 0));
    kas.add(merged(geos, aluMat, 0.012));
    kas.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(panes), glassMat));
    kas.add(merged(vents, aluMat, 0.01));
    const triGeo = new THREE.BufferGeometry();
    triGeo.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
    triGeo.computeVertexNormals();
    kas.add(new THREE.Mesh(triGeo, gableGlassMat));
    // schaduwdoek onder het glas, half dicht
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(VW - 0.6, VD - 0.6), new THREE.MeshToonMaterial({ color: 0xbcd3b4, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
    cloth.rotation.x = -Math.PI / 2;
    cloth.position.y = EAVE - 0.3;
    kas.add(cloth);
  }
  // binnen: lange plantentafels vol groen (door het glas zichtbaar), met een looppad vanaf de entree
  for (let z = -VD / 2 + 1.6; z < VD / 2 - 2.2; z += 2.6) {
    [-9.0, 9.0].forEach((tx) => {
      const t = addOutline(new THREE.Mesh(new THREE.BoxGeometry(11, 0.8, 1.2), tableMat), 0.044);
      t.position.set(tx, 0.4, z);
      kas.add(t);
      for (let x = tx - 5; x <= tx + 5; x += 1.0) {
        const pl = addOutline(new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), Math.random() < 0.3 ? flowerMats[Math.floor(Math.random() * 4)] : plantMats[Math.floor(Math.random() * 3)]), 0.026);
        pl.position.set(x + (Math.random() - 0.5) * 0.2, 1.15, z + (Math.random() - 0.5) * 0.3);
        kas.add(pl);
      }
    });
  }
  for (let x = VX0 + 2.2; x <= VX1 - 2.1; x += 3.3) [-18.8, -14.55, -10.3].forEach((z) => collide(x, z, 2.7));

  // ---- Entreepaviljoen recht tegenover de inrit: ceder op veldsteen, glazen pui, donkere luifel met spots ----
  {
    const PW = 12.4, PD = 4.6, PH = 6.6, PZ = -8.3;
    const pav = tagMap(new THREE.Group(), 'shop');
    declareScale(pav, { kind: 'work', door: 2.6, doorW: 3.2 });
    pav.position.set(0, 0.16, PZ);
    g.add(pav);
    box(pav, PW, PH, PD, cedarMat, 0, PH / 2, 0);
    battens(pav, { x0: -PW / 2, x1: PW / 2, y0: 3.15, y1: PH, z: PD / 2 + 0.025 });
    [-1, 1].forEach((sd) => texturedBlock(pav, 'stone', stoneHex, 1.9, 1.0, PD + 0.12, sd * 5.25, 0, 0, ['front', 'left', 'right']));
    box(pav, PW + 0.8, 0.7, PD + 0.8, trimGreenMat, 0, PH + 0.35, 0);
    const pui = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(8.4, 3.0), warmWindowMat));
    pui.position.set(0, 1.5, PD / 2 + 0.02);
    pav.add(pui);
    houseWindows.push({ mesh: pui, timer: Math.random() * 10 });
    [-4.2, -2.1, 0, 2.1, 4.2].forEach((x) => box(pav, 0.12, 3.0, 0.1, steelMat, x, 1.5, PD / 2 + 0.06, 0.008));
    box(pav, 8.6, 0.14, 0.12, steelMat, 0, 3.05, PD / 2 + 0.06);
    const name = new THREE.Mesh(
      new THREE.PlaneGeometry(10.4, 0.95),
      new THREE.MeshBasicMaterial({ map: logoSignTexture('garden', { lines: ['PINEWOOD GARDEN CENTER'], worldW: 10.4, worldH: 0.95, bg: '#a0663e', fg: '#f6e6c4' }), ...SIGN_OPTS })
    );
    name.position.set(0, 5.1, PD / 2 + 0.06);
    pav.add(name);
    // luifel van staal over de stoep met inbouwspots, op twee slanke palen
    const CD = 2.3;
    box(pav, 15.6, 0.3, CD, steelMat, 0, 3.45, PD / 2 + CD / 2);
    const spotMat = new THREE.MeshBasicMaterial({ color: 0xffe2a8 });
    for (let x = -6; x <= 6.01; x += 3) {
      cyl(pav, 0.2, 0.2, 0.04, 10, steelMat, x, 3.29, PD / 2 + CD / 2, 0.006);
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.13, 10), spotMat);
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(x, 3.265, PD / 2 + CD / 2);
      pav.add(lamp);
    }
    [-7.5, 7.5].forEach((x) => {
      box(pav, 0.22, 3.3, 0.22, steelMat, x, 1.65, PD / 2 + CD - 0.25);
      collide(x, PZ + PD / 2 + CD - 0.25, 0.3);
    });
    collide(-3.5, PZ, 3.0);
    collide(3.5, PZ, 3.0);
  }

  // ---- Café The Potting Shed: glazen kop op veldsteen met cederhouten hoekpalen en een groene dakrand ----
  {
    const CW = 9, CD = 11.4, CE = 5.4, CR = 2.6;
    const cafe = tagMap(new THREE.Group(), 'shop');
    declareScale(cafe, { kind: 'work', door: 2.5, doorW: 1.8 });
    cafe.position.set(21.5, 0.16, -13.3);
    g.add(cafe);
    texturedBlock(cafe, 'stone', stoneHex, CW, 0.7, CD, 0, 0, 0, ['front', 'back', 'left', 'right']);
    const walls = new THREE.Mesh(new THREE.BoxGeometry(CW - 0.1, CE - 0.7, CD - 0.1), glassMat);
    walls.position.y = 0.7 + (CE - 0.7) / 2;
    cafe.add(walls);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => box(cafe, 0.6, CE, 0.6, cedarMat, sx * (CW / 2 - 0.2), CE / 2, sz * (CD / 2 - 0.2)));
    const geos = [];
    for (let k = 1; k < 6; k++) geos.push(new THREE.BoxGeometry(0.09, CE - 0.7, 0.09).translate(-CW / 2 + k * 1.5, 0.7 + (CE - 0.7) / 2, CD / 2));
    for (let k = 1; k < 6; k++) [-CW / 2, CW / 2].forEach((x) => geos.push(new THREE.BoxGeometry(0.09, CE - 0.7, 0.09).translate(x, 0.7 + (CE - 0.7) / 2, -CD / 2 + k * (CD / 6))));
    [-CD / 2, CD / 2].forEach((z) => geos.push(new THREE.BoxGeometry(CW, 0.08, 0.08).translate(0, 3.1, z)));
    const HALF = CW / 2 + 0.5;
    const SL = Math.hypot(HALF, CR);
    const ANG = Math.atan2(CR, HALF);
    geos.push(new THREE.BoxGeometry(0.12, 0.12, CD + 0.6).translate(0, CE + CR, 0));
    geos.push(new THREE.BoxGeometry(0.09, CR, 0.09).translate(0, CE + CR / 2, CD / 2));
    cafe.add(merged(geos, aluMat, 0.01));
    const panes = [];
    const fascia = [];
    [[-HALF / 2, ANG], [HALF / 2, -ANG]].forEach(([cx, rz]) => {
      panes.push(new THREE.BoxGeometry(SL, 0.05, CD + 0.6).rotateZ(rz).translate(cx, CE + CR / 2, 0));
      [-CD / 2 - 0.3, CD / 2 + 0.3].forEach((z) => fascia.push(new THREE.BoxGeometry(SL + 0.1, 0.36, 0.14).rotateZ(rz).translate(cx, CE + CR / 2 - 0.05, z)));
    });
    [-1, 1].forEach((sx) => fascia.push(new THREE.BoxGeometry(0.14, 0.36, CD + 0.74).translate(sx * HALF, CE - 0.05, 0)));
    cafe.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(panes), glassMat));
    cafe.add(merged(fascia, trimGreenMat, 0.014));
    const triGeo = new THREE.BufferGeometry();
    triGeo.setAttribute('position', new THREE.Float32BufferAttribute([-CW / 2, CE, CD / 2, 0, CE + CR, CD / 2, CW / 2, CE, CD / 2, -CW / 2, CE, -CD / 2, 0, CE + CR, -CD / 2, CW / 2, CE, -CD / 2], 3));
    triGeo.computeVertexNormals();
    cafe.add(new THREE.Mesh(triGeo, gableGlassMat));
    // naambord op de pui, deur eronder, warm licht binnen
    box(cafe, 7.2, 0.8, 0.12, trimGreenMat, 0, 4.5, CD / 2 + 0.1);
    const cafeSign = new THREE.Mesh(
      new THREE.PlaneGeometry(6.8, 0.62),
      new THREE.MeshBasicMaterial({ map: logoSignTexture('shed', { lines: ['THE POTTING SHED'], worldW: 6.8, worldH: 0.62, bg: '#2f5e3f', fg: '#f6e6c4' }), ...SIGN_OPTS })
    );
    cafeSign.position.set(0, 4.5, CD / 2 + 0.17);
    cafe.add(cafeSign);
    box(cafe, 2.1, 2.7, 0.1, cedarDarkMat, 0, 0.7 + 1.35, CD / 2 + 0.04);
    const door = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.5), warmWindowMat));
    door.position.set(0, 0.7 + 1.25, CD / 2 + 0.1);
    cafe.add(door);
    // ---- Binnen (vloer op de stenen voet, 0,7 m): houten vloer, toonbank met espressomachine en vitrine, een
    // wand met schappen, tafeltjes met stoelen, hanglampen en veel planten (het is een tuincafé) ----
    const F = 0.7;
    box(cafe, CW - 0.3, 0.04, CD - 0.3, makeToonMat(0xc49a6c), 0, F + 0.02, 0, 0.005);
    // toonbank achterin: cederen front, crème blad
    const BZ = -CD / 2 + 2.3;
    box(cafe, 5.0, 1.0, 0.8, cedarMat, 0, F + 0.5, BZ, 0.02);
    box(cafe, 5.2, 0.07, 0.95, trimMat, 0, F + 1.04, BZ, 0.012);
    box(cafe, 0.7, 0.5, 0.5, makeToonMat(0x9aa3ad), -1.4, F + 1.33, BZ - 0.1, 0.012); // espressomachine
    box(cafe, 0.5, 0.08, 0.3, trimGreenMat, -1.4, F + 1.62, BZ - 0.1, 0.008);
    box(cafe, 1.4, 0.45, 0.6, glassMat, 1.3, F + 1.3, BZ, 0.012); // vitrine met gebak
    [0.85, 1.3, 1.75].forEach((x, k) => box(cafe, 0.3, 0.12, 0.3, k === 1 ? makeToonMat(0x8a5230) : makeToonMat(0xe9c98f), x, F + 1.16, BZ, 0.006));
    // wand met schappen tegen de achtergevel: potjes, bekers en hangplantjes
    const SZ = -CD / 2 + 0.45;
    box(cafe, 6.0, 2.6, 0.12, cedarDarkMat, 0, F + 1.3 + 0.2, SZ - 0.1, 0.015);
    [1.3, 2.0, 2.7].forEach((y) => {
      box(cafe, 5.6, 0.06, 0.4, woodMat, 0, F + y, SZ + 0.12, 0.008);
      for (let k = 0; k < 7; k++) {
        const x = -2.4 + k * 0.8;
        if ((k + Math.round(y * 10)) % 3 === 0) {
          cyl(cafe, 0.16, 0.12, 0.22, 8, potMat, x, F + y + 0.14, SZ + 0.12, 0.008);
          const leaf = createOutlinedMesh(new THREE.SphereGeometry(0.22, 7, 5), plantMats[k % 3], 0.012, false);
          leaf.position.set(x, F + y + 0.36, SZ + 0.12);
          cafe.add(leaf);
        } else {
          cyl(cafe, 0.09, 0.08, 0.2, 8, k % 2 ? trimMat : trimGreenMat, x, F + y + 0.13, SZ + 0.12, 0.006);
          cyl(cafe, 0.09, 0.08, 0.2, 8, k % 2 ? trimGreenMat : trimMat, x + 0.25, F + y + 0.13, SZ + 0.12, 0.006);
        }
      }
    });
    // tafeltjes met twee stoelen
    const chairMat = makeToonMat(0x2f5e3f);
    [[-2.6, 2.6], [1.0, 2.6], [-2.6, -0.4], [1.0, -0.4], [3.2, 1.1]].forEach(([tx, tz], i) => {
      cyl(cafe, 0.5, 0.5, 0.06, 12, trimMat, tx, F + 0.75, tz, 0.015);
      cyl(cafe, 0.05, 0.05, 0.72, 6, tableMat, tx, F + 0.37, tz, 0.01);
      cyl(cafe, 0.28, 0.28, 0.04, 8, tableMat, tx, F + 0.02, tz, 0.008);
      [-1, 1].forEach((sd) => {
        const cx = tx + sd * 0.82;
        box(cafe, 0.45, 0.05, 0.45, chairMat, cx, F + 0.46, tz, 0.008);
        box(cafe, 0.05, 0.5, 0.42, chairMat, cx + sd * 0.21, F + 0.72, tz, 0.006);
        [-0.18, 0.18].forEach((lz) => box(cafe, 0.04, 0.44, 0.04, tableMat, cx, F + 0.22, tz + lz, 0.004));
      });
      cyl(cafe, 0.07, 0.06, 0.14, 8, potMat, tx, F + 0.85, tz, 0.006); // bloempotje op tafel
      const fl = createOutlinedMesh(new THREE.SphereGeometry(0.1, 6, 4), plantMats[i % 3], 0.006, false);
      fl.position.set(tx, F + 0.98, tz);
      cafe.add(fl);
    });
    // grote kuipplanten in de hoeken en een vijgenboompje bij de deur
    [[-3.7, -4.6, 0.55], [3.7, -4.6, 0.55], [-3.7, 4.6, 0.7], [3.6, 4.5, 0.5]].forEach(([px, pz, r], i) => {
      cyl(cafe, 0.32, 0.25, 0.5, 10, potMat, px, F + 0.25, pz, 0.012);
      const bush = createOutlinedMesh(new THREE.SphereGeometry(r, 8, 6), plantMats[(i + 1) % 3], 0.018, false);
      bush.position.set(px, F + 0.5 + r * 0.85 + (i === 2 ? 0.6 : 0), pz);
      cafe.add(bush);
      if (i === 2) cyl(cafe, 0.05, 0.06, 0.8, 6, woodMat, px, F + 0.85, pz, 0.008);
    });
    // hanglampen (groene kap, warm lampje: 's avonds aan) en hangplanten aan de nok
    [[0, BZ + 0.1], [-1.5, BZ + 0.1], [1.5, BZ + 0.1], [-2.6, 2.6], [1.0, 2.6], [-2.6, -0.4], [1.0, -0.4]].forEach(([lx, lz]) => {
      const yTop = CE + 0.8;
      const yLamp = F + 2.6;
      cyl(cafe, 0.012, 0.012, yTop - yLamp, 4, tableMat, lx, (yTop + yLamp) / 2, lz, 0.002);
      cyl(cafe, 0.08, 0.3, 0.26, 10, trimGreenMat, lx, yLamp, lz, 0.01);
      const bulb = addFrameOutline(new THREE.Mesh(new THREE.CircleGeometry(0.16, 10), warmWindowMat));
      bulb.rotation.x = Math.PI / 2;
      bulb.position.set(lx, yLamp - 0.135, lz);
      cafe.add(bulb);
    });
    [[-3.0, -2.2], [3.0, -2.2], [-3.0, 3.6], [3.0, 3.6]].forEach(([hx, hz], i) => {
      const yTop = CE + 0.4;
      cyl(cafe, 0.012, 0.012, 1.1, 4, tableMat, hx, yTop - 0.55, hz, 0.002);
      cyl(cafe, 0.2, 0.15, 0.24, 8, potMat, hx, yTop - 1.2, hz, 0.008);
      const trail = createOutlinedMesh(new THREE.SphereGeometry(0.3, 7, 5).scale(1, 1.3, 1), plantMats[i % 3], 0.012, false);
      trail.position.set(hx, yTop - 1.45, hz);
      cafe.add(trail);
    });
    [-17.0, -13.3, -9.6].forEach((z) => [19.3, 23.7].forEach((x) => collide(x, z, 2.3)));
  }

  // ---- Terras voor het café: tafels onder groene parasols, siergras in cederbakken langs de rand ----
  [19.2, 22.6, 26.0, 29.4].forEach((tx) => {
    const tz = -5.0;
    const t = new THREE.Group();
    const top = createOutlinedMesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 10), makeToonMat(0xf6f2ea), 0.012, false);
    top.position.y = 0.78;
    t.add(top);
    const leg = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.3, 6), tableMat), 0.016);
    leg.position.y = 1.15;
    t.add(leg);
    const umb = createOutlinedMesh(new THREE.ConeGeometry(1.3, 0.45, 8), trimGreenMat, 0.02, false);
    umb.position.y = 2.4;
    t.add(umb);
    [-0.85, 0.85].forEach((sx) => {
      const chair = createOutlinedMesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), woodMat, 0.012, false);
      chair.position.set(sx, 0.23, 0);
      t.add(chair);
    });
    const p = toWorld(tx, tz);
    t.position.set(p.x, surfaceY, p.z); // op de tegels (stond 0,16 m te hoog)
    t.rotation.y = lot.yaw;
    scene.add(t);
    registerDestructible(t, p.x, surfaceY, p.z, 0.9, 'small', 8, 'Patio table');
  });
  [18.6, 22.2, 25.8, 29.4].forEach((x) => placePlanter(toWorld, lot.yaw, surfaceY + 0.16, x, -2.7, 3.3));
  placePlanter(toWorld, lot.yaw, surfaceY + 0.16, 31.3, -5.0, 4.0, Math.PI / 2);

  // ---- Schaduwhal over de buitenplanten: houten palen, balken en een donker schaduwdoek, hangmanden voorlangs ----
  {
    const xs = [-30.8, -27.3, -23.8, -20.3, -16.8];
    const zs = [-20.7, -14.7, -8.7];
    const shade = new THREE.Group();
    shade.position.set(0, 0.16, 0);
    g.add(shade);
    const posts = [];
    xs.forEach((x) => zs.forEach((z) => {
      posts.push(new THREE.BoxGeometry(0.22, 3.7, 0.22).translate(x, 1.85, z));
      collide(x, z, 0.3);
    }));
    zs.forEach((z) => posts.push(new THREE.BoxGeometry(14.4, 0.24, 0.22).translate(-23.8, 3.6, z)));
    [xs[0], xs[xs.length - 1]].forEach((x) => posts.push(new THREE.BoxGeometry(0.22, 0.24, 12.2).translate(x, 3.6, -14.7)));
    shade.add(merged(posts, cedarDarkMat, 0.012));
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(14.2, 12.0), new THREE.MeshToonMaterial({ color: 0x3d4a3e, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide }));
    cloth.rotation.x = -Math.PI / 2;
    cloth.position.set(-23.8, 3.74, -14.7);
    shade.add(cloth);
    const ropes = [];
    const balls = [];
    for (let x = -29.6; x <= -17.5; x += 2.4) {
      ropes.push(new THREE.BoxGeometry(0.03, 0.6, 0.03).translate(x, 3.2, -8.7));
      balls.push(new THREE.SphereGeometry(0.4, 8, 6).scale(1, 0.75, 1).translate(x, 2.75, -8.7));
    }
    shade.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(ropes), cedarDarkMat));
    shade.add(merged(balls, plantMats[0], 0.012));
    const blooms = [];
    for (let x = -29.6; x <= -17.5; x += 2.4) [[-0.2, 0.1], [0.22, -0.12], [0.02, 0.28]].forEach(([dx, dz]) => blooms.push(new THREE.IcosahedronGeometry(0.11, 0).translate(x + dx, 2.95, -8.7 + dz)));
    shade.add(merged(blooms, flowerMats[0], 0.006));
  }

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
  [[-14.5, -6.6], [-9.2, -6.4], [9.2, -6.4], [14.5, -6.6]].forEach(([tx, tz]) => {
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
  // pallets met zakken potgrond en een stapel brandhout voor in de buitenafdeling
  const bagMat = makeToonMat(0x3f6e3c);
  [[-29.0, -5.6], [-26.2, -5.6]].forEach(([px, pz]) => {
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
    stack.position.set(p.x, surfaceY, p.z);
    stack.rotation.y = lot.yaw;
    scene.add(stack);
    registerDestructible(stack, p.x, surfaceY, p.z, 0.9, 'small', 6, 'Potting soil');
  });
  {
    // stapel brandhout die je overhoop kunt rijden (log-piles.js)
    const logMat = makeToonMat(0x8a5a36);
    const fw = toWorld(-23.2, -5.8);
    createLogPile({ x: fw.x, y: surfaceY, z: fw.z, yaw: lot.yaw, length: 1.2, radius: 0.17, bottom: 6, rows: 4, mat: logMat, outline: 0.012, kg: 12 });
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
  // Tussen de rijen een rijbaan van PARK_AISLE (7,3 m). Rij A loopt niet door voor de inrit (x -4,0..4,2): een vak
  // daar keek achteruit de inrit in (geen rijbaan maar open asfalt); zo ligt er een vrije strook naar de entree.
  // Vóór de neuzen van rij B blijft 1,9 m asfalt tot de voorrand (één voorrand met kwekerij en seizoensplein).
  const ROW_A = -3.8;
  const ROW_B = ROW_A + PARK_BAY_D + PARK_AISLE; // 8,1
  row(-14.4, 4, ROW_A, true);
  row(4.2, 3, ROW_A, true);
  row(-14.4, 4, ROW_B, false);
  row(4.2, 3, ROW_B, false);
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
    const p = toWorld(-12.4, -5.2);
    cart.position.set(p.x, surfaceY, p.z);
    cart.rotation.y = lot.yaw + 0.4;
    scene.add(cart);
    registerDestructible(cart, p.x, surfaceY, p.z, 0.7, 'small', 4, 'Plant cart');
  }

  // ---- Seizoensplein (rechts van de parkeerplaats; lokaal x 13,4..31,8, z -1,6..14,6) ----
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
  const WAGON = { x: 29.0, z: 3.4, rot: -0.25 };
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
  const KRAAM = { x: 28.8, z: 11.6 };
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
  const LIGHT_RING = [[14.6, -0.4], [23.0, -0.4], [31.2, -0.4], [31.2, 5.5], [31.2, 9.0], [23.0, 13.6], [14.6, 13.6], [14.6, 6.0], [14.6, -0.4]];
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
    [[18.0, 2.2, 0.75], [23.8, 2.2, 0.75], [30.0, 8.4, 0]].forEach(([jx, jz, jy]) => {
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
      if (lotBoxDist(lot, x, z, gardenBox) < edgeWobble(x, z, 0.6, 1.6)) return true;
      if (glz > 11 && glx > -38 && glx < 40) return true; // zicht vanaf de weg op het tuincentrum
      if (farmDist(x, z) < edgeWobble(x, z, 1.0, 5.0)) return true; // grillige rand langs het erf
      return ruralLots.some((o) => o !== lot && o !== farm && o.flatBox && lotBoxDist(o, x, z, o.flatBox) < edgeWobble(x, z, 6));
    };
    const edgeDist = (x, z) => Math.min(lotBoxDist(lot, x, z, gardenBox), farmDist(x, z));
    const mid = farm ? { x: (lot.x + farm.x) / 2, z: (lot.z + farm.z) / 2 } : { x: lot.x, z: lot.z };
    plantForestPatch({
      cx: mid.x, cz: mid.z, r: 115, seed: 3, coverage: 0.62, coreGap: 2.8, edgeGap: 3.4,
      blocked, edgeDist, edgeWidth: 4
    });
  }

  // ---- Groot houten bord aan de weg, naast de inrit, op een veldstenen voet ----
  {
    const sign = new THREE.Group();
    const postMat = makeToonMat(0x5e3a22);
    [-2.3, 2.3].forEach((px) => {
      const post = createOutlinedMesh(new THREE.BoxGeometry(0.28, 4.2, 0.28), postMat, 0.025);
      post.position.set(px, 2.1, 0);
      sign.add(post);
    });
    const board = createOutlinedMesh(new THREE.BoxGeometry(5.4, 2.4, 0.18), makeToonMat(0x2f5e3f), 0.035);
    board.position.set(0, 2.9, 0);
    sign.add(board);
    const roofCap = createOutlinedMesh(new THREE.BoxGeometry(5.9, 0.16, 0.7), roofMat, 0.02, false);
    roofCap.position.set(0, 4.15, 0);
    sign.add(roofCap);
    [-1, 1].forEach((side) => {
      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(4.2, 2.1), // tussen de palen (die staan voor de randen van het bord)
        new THREE.MeshBasicMaterial({ map: logoSignTexture('garden', { worldW: 4.2, worldH: 2.1, bg: '#f6f2ea', fit: 0.9 }), ...SIGN_OPTS })
      );
      face.position.set(0, 2.9, side * 0.1);
      if (side < 0) face.rotation.y = Math.PI;
      sign.add(face);
    });
    // veldstenen voet (zoals de voet van de kas en het paviljoen), geen bloembak aan de weg
    texturedBlock(sign, 'stone', stoneHex, 5.4, 0.7, 0.9, 0, -0.2, 0, ['front', 'back', 'left', 'right']);
    const sp = toWorld(-10.5, 17.0);
    sign.position.set(sp.x, getTerrainHeight(sp.x, sp.z), sp.z);
    sign.rotation.y = lot.yaw + 0.25; // iets gedraaid, zodat het verkeer van beide kanten het ziet
    scene.add(sign);
    collide(-12.8, 17.0, 0.4);
    collide(-8.2, 17.0, 0.4);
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
  // Lantaarns op de hoeken van de parkeerplaats
  [[-16.8, 0.0], [-16.8, 10.0], [12.8, 0.0], [12.8, 10.0]].forEach(([lx, lz]) => {
    const p = toWorld(lx, lz);
    createSmashableStreetLampAt(p.x, getTerrainHeight(p.x, p.z), p.z);
  });
  // Bankjes bij de ingang
  [[-11.85, -6.9], [11.85, -6.9]].forEach(([lx, lz]) => {
    const p = toWorld(lx, lz);
    createBenchAt(p.x, surfaceY, p.z, lot.yaw); // op de stoep, met de rug naar de gevel en het gezicht naar het plein
  });

  // Kwekerij links van de parkeerplaats: rijen jonge boompjes in kweekpotten op grind, een paar grote bomen
  // met een kluit in jute vooraan en een bordje. Alles los en omrijdbaar.
  slab(-31, -16.5, -4, 14.6, gravelMat); // kwekerij: sluit aan op de buitenafdeling en loopt door tot de voorrand
  const containerMat = makeToonMat(0x2b2b2b);
  const burlapMat = makeToonMat(0xb08a5a);
  [-29.6, -27.0, -24.4, -21.8, -19.2].forEach((rx, ri) => {
    for (let rz = -2.4; rz <= 11.8; rz += 1.775) {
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
  [[-29.0, 13.4], [-25.5, 13.5], [-22.0, 13.4]].forEach(([bx, bz]) => {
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
