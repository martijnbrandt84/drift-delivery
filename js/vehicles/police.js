import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, setAlignedTransform, addFrameOutline, addOutline } from '../core/scene-setup.js';
import {
  valleyCurve, getValleyBaseElev, getValleyBridgeAtU, lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU,
  ringCurve, getRingBaseElev, getRingBridgeAtU
} from '../world/roads.js';
import { ruralLots } from '../world/water-lots.js';
import { hardColliders, markLastPlanted, registerDestructible } from '../physics/demolition.js';
import { getDriveHeightAndWaterState } from '../world/drive-surface.js';
import { houseWindows, warmWindowMat, PARK_BAY_W, PARK_BAY_D, PARK_AISLE, markBay, createSmashableStreetLampAt } from '../places/town.js';
import { box, texturedBlock, windowUnit } from '../places/downtown-kit.js';
import { dressRoof, roofSeed } from '../places/roof-kit.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { tagMap } from '../core/map-tags.js';
import { buildPoliceCruiserMesh, parkedCars, setVehicleLights } from './vehicles.js';
import { addMinigameMarker } from './minigame-markers.js';
import { createPineFast, createDeciduousTreeFast, createShrubFast, plantNaturalGrove } from '../world/props.js';
import { getTerrainHeight } from '../world/terrain.js';
import { plantForestPatch, lotBoxDist, edgeWobble } from '../world/island-scenery.js';
import { fitText } from '../core/sign-text.js';
import { declareScale } from '../core/scale.js';

// =========================================================
// POLITIEBUREAU + 4 ECHTE POLITIEAUTO'S
// Ze patrouilleren over vaste rondes, komen vanaf hun eigen plek achter je aan
// en rijden na afloop terug. Er wordt niemand meer naast de speler neergezet.
// =========================================================
const lot = ruralLots.find((l) => l.type === 'police');
const rotLocal = (lx, lz) => {
  const c = Math.cos(lot.yaw);
  const s = Math.sin(lot.yaw);
  return { x: lot.x + lx * c + lz * s, z: lot.z - lx * s + lz * c };
};

// ---------- Het bureau ----------
const SIGN_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };

export const garageSpots = [];
const lightBars = [];

function buildStation() {
  if (!lot) return;
  const surfaceY = lot.roadY - 0.02;
  const g = new THREE.Group();
  g.position.set(lot.x, surfaceY, lot.z);
  g.rotation.y = lot.yaw;
  scene.add(g);

  // County-sheriff (ontwerp P1): kantoorvleugel van twee lagen (natuursteen onder, donkere baksteen boven) met in het
  // midden een hoog entreepaviljoen (glazen pui, bronzen luifel met SHERIFF'S OFFICE, embleem erboven); links de
  // dichte cellenvleugel, rechts de arrestantengarage (sally port) met daarnaast de dienstparkeerplaats achter een hek.
  // Lokale assen: +z naar de weg. Gevel van het kantoor op z -3, paviljoen steekt uit tot z -2.
  const STONE = 0xcdbb9c, STONE_D = 0xb5a282, BRICK = 0x7b5a48, BLOCK = 0x8b8178, BRONZE = 0x4a3b2e, GOLD = 0xc9a227;
  const stoneMat = makeToonMat(STONE_D);
  const bronzeMat = makeToonMat(BRONZE);
  const goldMat = makeToonMat(GOLD);
  const slitMat = makeToonMat(0x3a4048);
  const lineMat = makeToonMat(0xf2ede4);
  const Y0 = 0.3; // bovenkant van de stenen voet

  // ---- Plein (asfalt) met stoeprand; links van het paviljoen een grasveld met de vlaggen voor de cellenvleugel ----
  const slabH = 3.2;
  // voorrand: achter de bezoekersvakken (z -2,0..2,6) precies één rijbaan (PARK_AISLE); de stoeprand ligt erbuiten
  const VB_Z0 = -2.0, VB_Z1 = VB_Z0 + PARK_BAY_D;
  const PAD = { x0: -4.4, x1: 33.2, z0: -14.4, z1: VB_Z1 + PARK_AISLE };
  const padW = PAD.x1 - PAD.x0, padD = PAD.z1 - PAD.z0;
  const pad = tagMap(new THREE.Mesh(new THREE.BoxGeometry(padW, slabH, padD), makeToonMat(0x4a474c)), 'paved');
  pad.position.set((PAD.x0 + PAD.x1) / 2, -slabH * 0.5, (PAD.z0 + PAD.z1) / 2);
  pad.receiveShadow = true;
  g.add(pad);
  const kerbMat = makeToonMat(0xbdb6aa);
  const DRIVE_X = lot.drivewayLX ?? 0;
  const kerbs = [
    [PAD.x0 + 0.2, (PAD.z0 + PAD.z1 + 0.4) / 2, 0.4, padD + 0.4],
    [PAD.x1 - 0.2, (PAD.z0 + PAD.z1 + 0.4) / 2, 0.4, padD + 0.4],
    [(PAD.x0 + PAD.x1) / 2, PAD.z0 + 0.2, padW, 0.4],
    [(PAD.x0 + DRIVE_X - 3.8) / 2, PAD.z1 + 0.2, DRIVE_X - 3.8 - PAD.x0, 0.4],
    [(DRIVE_X + 3.8 + PAD.x1) / 2, PAD.z1 + 0.2, PAD.x1 - DRIVE_X - 3.8, 0.4]
  ];
  kerbs.forEach(([kx, kz, kw, kd]) => {
    const kerb = createOutlinedMesh(new THREE.BoxGeometry(kw, 0.22, kd), kerbMat, 0.02, false, true);
    kerb.position.set(kx, 0.11, kz);
    g.add(kerb);
  });

  const station = tagMap(new THREE.Group(), 'civic');
  declareScale(station, { kind: 'work', floors: 2, door: 2.4, doorW: 2.2, window: 1.8, ground: 4.0, floor: 3.4 });
  g.add(station);
  // stenen voet onder het hele gebouw
  box(station, 35.4, Y0, 11.0, makeToonMat(0x9a958d), 4.25, Y0 / 2, -8.2);

  // ---- Kantoorvleugel: x -3,6..13,6, z -13..-3 ----
  const OX = 5.0, OZ = -8, OW = 17.2, OD = 10;
  texturedBlock(station, 'stone', STONE, OW, 4.0, OD, OX, Y0, OZ, ['front', 'back']);
  texturedBlock(station, 'brick', BRICK, OW, 3.4, OD, OX, Y0 + 4.0, OZ, ['front', 'back']);
  box(station, OW + 0.4, 0.5, OD + 0.4, stoneMat, OX, Y0 + 7.4 + 0.25, OZ);
  box(station, OW + 0.12, 0.18, OD + 0.12, stoneMat, OX, Y0 + 4.0, OZ, 0.012); // lijst tussen de lagen
  const bronzeWin = { frame: BRONZE, sill: false, cross: true };
  const fz = OZ + OD / 2;
  [-1.9, 0.6, 10.6, 12.4].forEach((wx) => {
    windowUnit(station, wx, Y0 + 0.9 + 0.9, fz, 1.4, 1.8, bronzeWin);
    box(station, 1.7, 0.14, 0.3, stoneMat, wx, Y0 + 0.83, fz + 0.12, 0.01);
    windowUnit(station, wx, Y0 + 4.0 + 0.9 + 0.9, fz, 1.4, 1.8, bronzeWin);
  });
  // achtergevel (zichtbaar vanaf het vliegveld)
  const backWins = new THREE.Group();
  backWins.rotation.y = Math.PI;
  backWins.position.set(OX, 0, OZ);
  station.add(backWins);
  for (let k = 0; k < 6; k++) {
    const wx = -OW / 2 + 1.6 + k * 2.8;
    windowUnit(backWins, wx, Y0 + 1.8, OD / 2, 1.4, 1.8, bronzeWin);
    windowUnit(backWins, wx, Y0 + 5.8, OD / 2, 1.4, 1.8, bronzeWin);
  }

  // ---- Entreepaviljoen: x 2,4..9,2, voorkant z -2, 9,3 m hoog ----
  const PX = 5.8, PW = 6.8, PH = 9.3, PZ0 = -12, PZ1 = -2;
  texturedBlock(station, 'stone', STONE, PW, PH, PZ1 - PZ0, PX, Y0, (PZ0 + PZ1) / 2, ['front', 'left', 'right']);
  box(station, PW + 0.4, 0.4, PZ1 - PZ0 + 0.4, stoneMat, PX, Y0 + PH + 0.2, (PZ0 + PZ1) / 2);
  // glazen pui met bronzen stijlen (4,4 x 4,9 m) en een dubbele glazen deur
  const glassW = 4.4, glassH = 4.9, gz = PZ1 + 0.03;
  const pui = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(glassW, glassH), warmWindowMat));
  pui.position.set(PX, Y0 + glassH / 2, gz);
  station.add(pui);
  houseWindows.push({ mesh: pui, timer: Math.random() * 10 });
  box(station, glassW + 0.3, 0.2, 0.16, bronzeMat, PX, Y0 + glassH + 0.05, gz, 0.012);
  [-2.2, -1.1, 1.1, 2.2].forEach((dx) => box(station, 0.1, glassH, 0.12, bronzeMat, PX + dx, Y0 + glassH / 2, gz + 0.03, 0.008));
  box(station, glassW, 0.1, 0.12, bronzeMat, PX, Y0 + 2.75, gz + 0.03, 0.008);
  // deur: 2,2 x 2,4 m, twee vleugels
  const doorPane = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.4), makeToonMat(0x7fa9b8)));
  doorPane.position.set(PX, Y0 + 1.2, gz + 0.05);
  station.add(doorPane);
  box(station, 0.08, 2.4, 0.1, bronzeMat, PX, Y0 + 1.2, gz + 0.08, 0.006);
  [-0.25, 0.25].forEach((dx) => box(station, 0.05, 0.5, 0.08, makeToonMat(0xd8dadd), PX + dx, Y0 + 1.1, gz + 0.14, 0.005));
  // bronzen luifel over de volle breedte met de naam in metalen letters
  const canopy = createOutlinedMesh(new THREE.BoxGeometry(8.4, 0.7, 2.2), bronzeMat, 0.03, false);
  canopy.position.set(PX, Y0 + 3.4, PZ1 + 1.1);
  station.add(canopy);
  const nameTex = (() => {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 86; // 8,4 x 0,7 m
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#4a3b2e';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#ecdfc0';
    fitText(ctx, "SHERIFF'S OFFICE", 512, 45, 980, 74, { maxPx: 70 });
    return Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace });
  })();
  const name = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 0.7), new THREE.MeshBasicMaterial({ map: nameTex, ...SIGN_OPTS }));
  name.position.set(PX, Y0 + 3.4, PZ1 + 2.21);
  station.add(name);
  // embleem: bronzen schijf met een gouden ring en ster (1,25 m straal) boven de pui
  const seal = new THREE.Group();
  seal.add(createOutlinedMesh(new THREE.CylinderGeometry(1.25, 1.25, 0.16, 28).rotateX(Math.PI / 2), bronzeMat, 0.02, false));
  seal.add(createOutlinedMesh(new THREE.TorusGeometry(1.02, 0.06, 6, 32), goldMat, 0.008, false).translateZ(0.09));
  const starShape = new THREE.Shape();
  for (let k = 0; k < 10; k++) {
    const r = k % 2 ? 0.32 : 0.78;
    const a = Math.PI / 2 + (k * Math.PI) / 5;
    if (k === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r); else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const star = createOutlinedMesh(new THREE.ExtrudeGeometry(starShape, { depth: 0.08, bevelEnabled: false }), goldMat, 0.01, false);
  star.position.z = 0.08;
  seal.add(star);
  seal.position.set(PX, Y0 + 7.3, PZ1 + 0.08);
  station.add(seal);

  // ---- Cellenvleugel: x -13..-3,6, z -13..-4, 7 m: dichte blokken met smalle raampjes ----
  const CX = -8.3, CW = 9.4, CZ = -8.5, CD = 9, CH = 7.0;
  texturedBlock(station, 'brick', BLOCK, CW, CH, CD, CX, Y0, CZ, ['front', 'left', 'back']);
  box(station, CW + 0.3, 0.4, CD + 0.3, makeToonMat(0x6d655d), CX, Y0 + CH + 0.2, CZ);
  const slits = [];
  const slitFaces = [
    { n: 6, len: CW, place: (t, y) => [CX - CW / 2 + t, y, CZ + CD / 2 + 0.03, 0] },
    { n: 6, len: CD, place: (t, y) => [CX - CW / 2 - 0.03, y, CZ - CD / 2 + t, Math.PI / 2] },
    { n: 6, len: CW, place: (t, y) => [CX - CW / 2 + t, y, CZ - CD / 2 - 0.03, 0] }
  ];
  slitFaces.forEach(({ n, len, place }) => {
    for (let k = 0; k < n; k++) {
      const t = (len / (n + 1)) * (k + 1);
      [Y0 + 2.4, Y0 + 5.4].forEach((y) => {
        const [x, yy, z, ry] = place(t, y);
        slits.push(new THREE.BoxGeometry(0.26, 1.6, 0.1).rotateY(ry).translate(x, yy, z));
      });
    }
  });
  station.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(slits), slitMat, 0.012, false));

  // ---- Arrestantengarage (sally port): x 13,6..21,5, z -13..-4, 5,6 m, roldeur 4,2 x 3,6 m ----
  const SX = 17.55, SW = 7.9, SZ = -8.5, SD = 9, SH = 5.6;
  texturedBlock(station, 'brick', BLOCK, SW, SH, SD, SX, Y0, SZ, ['front', 'right', 'back']);
  box(station, SW + 0.3, 0.4, SD + 0.3, makeToonMat(0x6d655d), SX, Y0 + SH + 0.2, SZ);
  // platte daken: donkere dakbedekking binnen de stenen dakrand, in de winter wit (sneeuw)
  {
    const roofTopMat = registerSeasonalMat(0x4d4f52, 0xf2f6fb);
    [[OW + 0.4, OD + 0.4, OX, OZ, Y0 + 7.4 + 0.5], [PW + 0.4, PZ1 - PZ0 + 0.4, PX, (PZ0 + PZ1) / 2, Y0 + PH + 0.4],
      [CW + 0.3, CD + 0.3, CX, CZ, Y0 + CH + 0.4], [SW + 0.3, SD + 0.3, SX, SZ, Y0 + SH + 0.4]].forEach(([w, d, x, z, y]) => {
      const top = new THREE.Mesh(new THREE.BoxGeometry(w - 0.5, 0.04, d - 0.5), roofTopMat);
      top.position.set(x, y + 0.02, z);
      station.add(top);
    });
  }
  // daken: kantoorvleugel links en rechts van het paviljoen (rechts de radio), cellenvleugel, sally port
  dressRoof(station, { x0: OX - OW / 2 + 0.4, x1: PX - PW / 2 - 0.4, z0: OZ + OD / 2 - 0.2, z1: OZ - OD / 2 + 0.4, y: Y0 + 7.94, kind: 'office', seed: roofSeed('sheriff') });
  dressRoof(station, { x0: PX + PW / 2 + 0.4, x1: OX + OW / 2 - 0.4, z0: OZ + OD / 2 - 0.2, z1: OZ - OD / 2 + 0.4, y: Y0 + 7.94, kind: 'radio', seed: roofSeed('sheriff', 'radio') });
  dressRoof(station, { x0: CX - CW / 2 + 0.4, x1: CX + CW / 2 - 0.4, z0: CZ + CD / 2 - 0.2, z1: CZ - CD / 2 + 0.4, y: Y0 + CH + 0.44, kind: 'cells', seed: roofSeed('cells') });
  dressRoof(station, { x0: SX - SW / 2 + 0.4, x1: SX + SW / 2 - 0.4, z0: SZ + SD / 2 - 0.2, z1: SZ - SD / 2 + 0.4, y: Y0 + SH + 0.44, kind: 'garage', seed: roofSeed('sally') });
  const sz = SZ + SD / 2;
  box(station, 4.6, 3.85, 0.12, makeToonMat(0x6d655d), SX, Y0 + 1.9, sz + 0.02, 0.015);
  box(station, 4.2, 3.6, 0.1, makeToonMat(0xa7adb3), SX, Y0 + 1.8, sz + 0.08, 0.015);
  const slats = [];
  for (let k = 1; k < 9; k++) slats.push(new THREE.BoxGeometry(4.2, 0.04, 0.04).translate(SX, Y0 + k * 0.4, sz + 0.14));
  station.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(slats), makeToonMat(0x8d949b)));
  const lamp = createOutlinedMesh(new THREE.BoxGeometry(0.6, 0.22, 0.3), new THREE.MeshBasicMaterial({ color: 0xfff1b8 }), 0.015, false);
  lamp.position.set(SX, Y0 + 4.3, sz + 0.16);
  station.add(lamp);

  // botsranden van het gebouw
  [[-10.8, -8.5, 4.2], [-6.0, -8.5, 4.2], [-0.6, -8, 4.6], [5.8, -6.8, 4.6], [10.8, -8, 4.6], [15.6, -8.5, 4.2], [19.5, -8.5, 4.2], [5.8, -10.5, 4.6]].forEach(([x, z, r]) => {
    const p = rotLocal(x, z);
    hardColliders.push({ x: p.x, z: p.z, r });
  });

  // ---- Voorplein van het paviljoen (betontegels) met paaltjes en plantvakken langs de gevel ----
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.08, 4.0), makeToonMat(0xd9d2c5));
  plaza.position.set(PX, 0.04, PZ1 + 2.0);
  g.add(plaza);
  [-3.4, -2.2, 2.2, 3.4].forEach((dx) => {
    const b = createOutlinedMesh(new THREE.CylinderGeometry(0.13, 0.13, 0.9, 8), makeToonMat(0x5b5f66), 0.012, false);
    b.position.set(PX + dx, 0.45, PZ1 + 3.6);
    g.add(b);
  });
  const bedMat = makeToonMat(0x6b5036);
  [[-0.6, 6.0], [11.4, 4.4]].forEach(([bx, bw]) => {
    const bed = createOutlinedMesh(new THREE.BoxGeometry(bw, 0.3, 0.9), makeToonMat(0xbdb6aa), 0.015, false);
    bed.position.set(bx, 0.15, -2.5);
    g.add(bed);
    const soil = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.2, 0.04, 0.7), bedMat);
    soil.position.set(bx, 0.31, -2.5);
    g.add(soil);
    for (let s = -bw / 2 + 0.7; s <= bw / 2 - 0.6; s += 1.3) {
      const sh = createShrubFast(0.55);
      sh.position.set(bx + s, 0.3, -2.5);
      g.add(sh);
    }
  });

  // ---- Bezoekersvakken voor de kantoorvleugel (neus naar de gevel) ----
  const stopMat = makeToonMat(0xcfc8be);
  const visitorBays = [-2.1, 0.5, 11.4];
  [-3.4, -0.8, 1.8, 10.1, 12.7].forEach((lx) => {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.16, PARK_BAY_D), lineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(lx, 0.02, (VB_Z0 + VB_Z1) / 2);
    g.add(line);
  });
  visitorBays.forEach((bx) => {
    const stop = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.1, 0.22), stopMat);
    stop.position.set(bx, 0.05, VB_Z0 + 0.45);
    g.add(stop);
    markBay(stop, (VB_Z0 + VB_Z1) / 2);
  });

  // ---- Dienstparkeerplaats rechts naast de sally port: vier vakken voor de patrouilleauto's, hek rondom ----
  const policeMarkMat = makeToonMat(0x2a6aff);
  const YB_X0 = 22.1, YB_Z0 = -13.6, YB_Z1 = YB_Z0 + PARK_BAY_D;
  for (let k = 0; k <= 4; k++) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.16, PARK_BAY_D), lineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(YB_X0 + k * PARK_BAY_W, 0.02, (YB_Z0 + YB_Z1) / 2);
    g.add(line);
  }
  for (let k = 0; k < 4; k++) {
    const bx = YB_X0 + (k + 0.5) * PARK_BAY_W;
    const stop = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.1, 0.22), stopMat);
    stop.position.set(bx, 0.05, YB_Z0 + 0.45);
    g.add(stop);
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.35), policeMarkMat);
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(bx, 0.025, YB_Z1 - 0.5);
    g.add(mark);
    const lp = rotLocal(bx, (YB_Z0 + YB_Z1) / 2);
    garageSpots.push({ x: lp.x, z: lp.z, yaw: lot.yaw + Math.PI, taken: false });
  }
  // hek (gaas met zichtschermen, 2,2 m) langs de achterkant en de buitenkant; voorkant open
  {
    const FH = 2.2;
    const runs = [[21.5, -14.1, 32.8, -14.1], [32.8, -14.1, 32.8, 1.0]];
    const posts = [], rails = [];
    const meshMat = new THREE.MeshBasicMaterial({ color: 0x6f767e, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
    runs.forEach(([x0, z0, x1, z1]) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const ry = Math.atan2(-(z1 - z0), x1 - x0);
      const n = Math.ceil(len / 2.5);
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
        posts.push(new THREE.CylinderGeometry(0.05, 0.05, FH, 6).translate(x, FH / 2, z));
        const p = rotLocal(x, z);
        hardColliders.push({ x: p.x, z: p.z, r: 0.35 });
        if (k < n) {
          const xm = x0 + (x1 - x0) * (t + 0.5 / n), zm = z0 + (z1 - z0) * (t + 0.5 / n);
          const hp = rotLocal(xm, zm);
          hardColliders.push({ x: hp.x, z: hp.z, r: 0.35 });
        }
      }
      rails.push(new THREE.BoxGeometry(len, 0.06, 0.06).rotateY(ry).translate((x0 + x1) / 2, FH, (z0 + z1) / 2));
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(len, FH - 0.1), meshMat);
      panel.rotation.y = ry;
      panel.position.set((x0 + x1) / 2, (FH - 0.1) / 2, (z0 + z1) / 2);
      g.add(panel);
    });
    g.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(posts), makeToonMat(0x7d848c), 0.012, false));
    g.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(rails), makeToonMat(0x7d848c), 0.01, false));
  }

  // ---- Drie vlaggenmasten (VS, staat, county) op het grasveld voor de cellenvleugel ----
  const flagTex = (draw) => {
    const c = document.createElement('canvas');
    c.width = 192; c.height = 108;
    draw(c.getContext('2d'));
    return Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace });
  };
  const flags = [
    flagTex((x) => { // Amerikaanse vlag: strepen en een blauw kanton met sterretjes
      for (let k = 0; k < 13; k++) { x.fillStyle = k % 2 ? '#ffffff' : '#b22234'; x.fillRect(0, (k * 108) / 13, 192, 108 / 13 + 1); }
      x.fillStyle = '#3c3b6e'; x.fillRect(0, 0, 80, 58);
      x.fillStyle = '#ffffff';
      for (let r = 0; r < 4; r++) for (let q = 0; q < 5; q++) x.fillRect(7 + q * 15 + (r % 2) * 7, 6 + r * 13, 4, 4);
    }),
    flagTex((x) => { x.fillStyle = '#2f4f8a'; x.fillRect(0, 0, 192, 108); x.fillStyle = '#c9a227'; x.beginPath(); x.arc(96, 54, 28, 0, Math.PI * 2); x.fill(); x.fillStyle = '#2f4f8a'; x.beginPath(); x.arc(96, 54, 20, 0, Math.PI * 2); x.fill(); }),
    flagTex((x) => { x.fillStyle = '#2f6b4a'; x.fillRect(0, 0, 192, 108); x.fillStyle = '#f7ead9'; x.fillRect(0, 44, 192, 20); })
  ];
  flags.forEach((tex, i) => {
    const FX = -10.2 + i * 1.6, FZ = 3.6;
    const pole = createOutlinedMesh(new THREE.CylinderGeometry(0.05, 0.08, 10, 8), makeToonMat(0xd8dadd), 0.012, false);
    pole.position.set(FX, 5.0, FZ);
    g.add(pole);
    const knob = createOutlinedMesh(new THREE.SphereGeometry(0.1, 8, 6), goldMat, 0.008, false);
    knob.position.set(FX, 10.05, FZ);
    g.add(knob);
    const foot = createOutlinedMesh(new THREE.BoxGeometry(0.6, 0.4, 0.6), makeToonMat(STONE), 0.015, false);
    foot.position.set(FX, 0.2, FZ);
    g.add(foot);
    const flag = addOutline(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.85, 0.03), [0, 1, 2, 3].map(() => makeToonMat(0xffffff, { map: tex })).concat([new THREE.MeshBasicMaterial({ map: tex }), new THREE.MeshBasicMaterial({ map: tex })])), 0.014);
    flag.position.set(FX + 0.8, 9.4, FZ);
    g.add(flag);
    const p = rotLocal(FX, FZ);
    hardColliders.push({ x: p.x, z: p.z, r: 0.35 });
  });

  // ---- Radiomast (vakwerk, 20 m) achter de cellenvleugel, rood licht in de top ----
  {
    const MX = -9.0, MZ = -17.5, MH = 20;
    const parts = [];
    const legs = [0, 1, 2].map((k) => (k * Math.PI * 2) / 3 + Math.PI / 6);
    const R0 = 0.9, R1 = 0.3;
    const legAt = (a, t) => [Math.cos(a) * (R0 + (R1 - R0) * t), Math.sin(a) * (R0 + (R1 - R0) * t)];
    const bar = (p0, p1, r) => {
      const a = new THREE.Vector3(...p0), b = new THREE.Vector3(...p1);
      const len = a.distanceTo(b);
      const geo = new THREE.CylinderGeometry(r, r, len, 5);
      geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
      geo.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      parts.push(geo);
    };
    const steps = 10;
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps, t1 = (s + 1) / steps;
      legs.forEach((a, i) => {
        const [x0, z0] = legAt(a, t0), [x1, z1] = legAt(a, t1);
        bar([x0, t0 * MH, z0], [x1, t1 * MH, z1], 0.06);
        const b2 = legs[(i + 1) % 3];
        const [x2, z2] = legAt(b2, t1);
        bar([x0, t0 * MH, z0], [x2, t1 * MH, z2], 0.025);
      });
    }
    const mast = createOutlinedMesh(BufferGeometryUtils.mergeGeometries(parts), makeToonMat(0x9aa3ad), 0.01, false);
    mast.position.set(MX, 0, MZ);
    g.add(mast);
    [[0.32, 14.5], [-0.3, 17.5]].forEach(([dx, y]) => {
      const ant = createOutlinedMesh(new THREE.BoxGeometry(0.25, 1.3, 0.25), makeToonMat(0xd8dadd), 0.012, false);
      ant.position.set(MX + dx, y, MZ + 0.35);
      g.add(ant);
    });
    const beaconLamp = createOutlinedMesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3b3b }), 0.012, false);
    beaconLamp.position.set(MX, MH + 0.2, MZ);
    g.add(beaconLamp);
    const p = rotLocal(MX, MZ);
    hardColliders.push({ x: p.x, z: p.z, r: 1.1 });
  }

  // parkeerlampen aan de voorrand van het plein
  [[-3.6, PAD.z1 - 0.9], [21.0, PAD.z1 - 0.9], [32.3, PAD.z1 - 0.9]].forEach(([x, z]) => {
    const p = rotLocal(x, z);
    createSmashableStreetLampAt(p.x, lot.roadY - 0.02, p.z);
  });

  // Bos rondom in natuurlijke plukjes: links achter, achter de vleugels en rechts van de dienstparkeerplaats
  plantNaturalGrove({
    toWorld: rotLocal,
    clusters: [
      [-18, -10, 6, 7, 0.6, 0.8],
      [-3, -21, 8, 4, 0.6, 0.75],
      [38, -6, 5, 6, 0.5, 1.2]
    ],
    allowed: (lx, lz) => (lx < PAD.x0 - 11 || lx > PAD.x1 + 2.5 || lz < PAD.z0 - 2.5) && lz < 9 && !(lx > -15 && lx < -3 && lz > -4)
  });

  // Natuurlijk bos tussen het bureau en de startbaan (stond eerder bij de school op deze plek); langs de baan en het
  // platform blijft een grillige strook van 3,5 tot 7,5 m vrij
  {
    const airfield = ruralLots.find((o) => o.type === 'airfield');
    const runwayBoxes = airfield ? [{ minLX: -12, maxLX: 0, minLZ: -132, maxLZ: -14 }, airfield.flatBoxes[0]] : [];
    const runwayDist = (x, z) => (airfield ? Math.min(...runwayBoxes.map((b) => lotBoxDist(airfield, x, z, b))) : 99);
    const c0 = rotLocal(30, -30);
    plantForestPatch({
      cx: c0.x, cz: c0.z, r: 80, seed: 5, coverage: 0.85, coreGap: 2.7, edgeGap: 3.8, minCharacter: 0.8,
      blocked: (x, z) => {
        if (lotBoxDist(lot, x, z, lot.flatBox) < edgeWobble(x, z, 1.2, 2.2)) return true;
        if (runwayDist(x, z) < edgeWobble(x, z, 3.5, 4.0)) return true;
        return ruralLots.some((o) => o !== lot && o !== airfield && o.flatBox && lotBoxDist(o, x, z, o.flatBox) < edgeWobble(x, z, 6));
      },
      edgeDist: (x, z) => Math.min(lotBoxDist(lot, x, z), runwayDist(x, z) - 3.5),
      edgeWidth: 5
    });
  }

  // geen wegwijzer aan de weg: SHERIFF'S OFFICE op de luifel zegt het al
}
buildStation();

// ---------- Dienstwagen voor de achtervolging (pursuit.js): in het rechter bezoekersvak, neus naar de gevel ----------
// Hiermee ben jij de sheriff: instappen kost geen gezocht-sterren en start de achtervolging van de bankrovers.
export const dutySpot = (() => {
  const p = rotLocal(11.4, -2.0 + PARK_BAY_D / 2);
  return { x: p.x, z: p.z, yaw: lot.yaw + Math.PI };
})();
export const dutyCruiser = (() => {
  const car = buildPoliceCruiserMesh();
  car.name = 'Sheriff Cruiser';
  car.isDutyCruiser = true;
  car.playerSirenOn = false;
  setAlignedTransform(car.root, dutySpot.x, getDriveHeightAndWaterState(dutySpot.x, dutySpot.z).height, dutySpot.z, dutySpot.yaw, 0);
  scene.add(car.root);
  parkedCars.push(car);
  setVehicleLights(car, false);
  addMinigameMarker(car, 3.3);
  return car;
})();

// ---------- Patrouilleroutes ----------
function makeRoute(curve, elevFn, bridgeFn, closed) {
  const N = 500;
  const pts = [];
  for (let i = 0; i < N; i++) {
    const p = curve.getPointAt(i / N);
    pts.push({ x: p.x, z: p.z, u: i / N });
  }
  return { curve, elevFn, bridgeFn, closed, pts, len: curve.getLength() };
}
const ROUTES = [
  makeRoute(valleyCurve, getValleyBaseElev, getValleyBridgeAtU, false),
  makeRoute(lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, true),
  makeRoute(ringCurve, getRingBaseElev, getRingBridgeAtU, true)
];

function nearestOnRoute(route, x, z) {
  let best = null;
  let bd = Infinity;
  for (const p of route.pts) {
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < bd) { bd = d; best = p; }
  }
  return { p: best, dist: Math.sqrt(bd) };
}
function nearestRoute(x, z) {
  let best = null;
  ROUTES.forEach((r, idx) => {
    const n = nearestOnRoute(r, x, z);
    if (!best || n.dist < best.dist) best = { ...n, idx };
  });
  return best;
}

function placeOnRoute(unit, dt) {
  const r = ROUTES[unit.routeIdx];
  const pt = r.curve.getPointAt(unit.u);
  const tan = r.curve.getTangentAt(unit.u);
  const l2 = Math.hypot(tan.x, tan.z) || 1;
  const ctx = tan.x / l2;
  const ctz = tan.z / l2;
  const tx = ctx * unit.dir;
  const tz = ctz * unit.dir;
  // Rijstrook vloeiend wisselen (bij keren aan het eind van een route)
  const laneTarget = 2.2 * unit.dir;
  if (unit.laneOff === undefined || dt === 0) unit.laneOff = laneTarget;
  unit.laneOff += THREE.MathUtils.clamp(laneTarget - unit.laneOff, -3 * dt, 3 * dt);
  const x = pt.x - ctz * unit.laneOff;
  const z = pt.z + ctx * unit.laneOff;
  const y = r.elevFn(unit.u) + r.bridgeFn(unit.u).archY + 0.1;
  const lookU = r.closed ? (unit.u + 0.006 * unit.dir + 1) % 1 : THREE.MathUtils.clamp(unit.u + 0.006 * unit.dir, 0, 1);
  const yA = r.elevFn(lookU) + r.bridgeFn(lookU).archY + 0.1;
  const wantAngle = Math.atan2(tx, tz);
  if (dt === 0 || unit.angle === undefined) unit.angle = wantAngle;
  else {
    let diff = wantAngle - unit.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    unit.angle += THREE.MathUtils.clamp(diff, -2.2 * dt, 2.2 * dt);
  }
  setAlignedTransform(unit.veh.root, x, y, z, unit.angle, -Math.atan2(yA - y, r.len * 0.006));
  unit.vx = tx * unit.patrolSpeed;
  unit.vz = tz * unit.patrolSpeed;
  unit.veh.wheels.forEach((w) => { w.rotation.x += (unit.patrolSpeed * dt) / 0.46; });
}

function sirensOff(unit) {
  unit.veh.redBar.scale.setScalar(1);
  unit.veh.blueBar.scale.setScalar(1);
  unit.veh.sirenLight.intensity = 0;
}

function parkInGarage(unit) {
  const spot = garageSpots.find((s) => !s.taken) || garageSpots[0];
  if (!spot) return;
  spot.taken = true;
  unit.garageSpot = spot;
  const h = getDriveHeightAndWaterState(spot.x, spot.z).height;
  unit.angle = spot.yaw;
  unit.vx = 0;
  unit.vz = 0;
  setAlignedTransform(unit.veh.root, spot.x, h, spot.z, spot.yaw, 0);
  unit.veh.root.visible = true;
  unit.state = 'garage';
  setVehicleLights(unit.veh, false);
}
function leaveGarage(unit) {
  setVehicleLights(unit.veh, true);
  if (unit.garageSpot) unit.garageSpot.taken = false;
  unit.garageSpot = null;
}

// ---------- Start: drie op patrouille, één in reserve in de garage ----------
export function initPoliceUnits(pool) {
  const starts = [0.5, 0.3, 0.62];
  pool.forEach((unit, i) => {
    unit.active = false;
    unit.patrolSpeed = 14 + i;
    unit.veh.root.visible = true;
    sirensOff(unit);
    if (i < 3) {
      unit.routeIdx = i;
      unit.u = starts[i];
      unit.dir = i === 1 ? -1 : 1;
      unit.state = 'patrol';
      placeOnRoute(unit, 0);
    } else {
      unit.routeIdx = 0;
      unit.u = 0;
      unit.dir = 1;
      parkInGarage(unit);
      unit.garageTimer = Infinity; // reserve: rukt alleen uit bij een achtervolging
    }
  });
}

// Wie gaat er achter de speler aan? De dichtstbijzijnde beschikbare eenheden.
export function pickPursuers(pool, n, px, pz) {
  return pool
    .filter((u) => !u.active && (u.state === 'patrol' || u.state === 'return' || u.state === 'garage'))
    .sort((a, b) => Math.hypot(a.veh.root.position.x - px, a.veh.root.position.z - pz) - Math.hypot(b.veh.root.position.x - px, b.veh.root.position.z - pz))
    .slice(0, n);
}
export function startPursuit(unit) {
  if (unit.state === 'garage') leaveGarage(unit);
  unit.active = true;
  unit.state = 'pursuit';
}

// Achtervolging voorbij: terug naar de dichtstbijzijnde route
export function releaseFromPursuit(unit) {
  unit.active = false;
  sirensOff(unit);
  const n = nearestRoute(unit.veh.root.position.x, unit.veh.root.position.z);
  unit.routeIdx = n.idx;
  unit.state = 'return';
}

// Gestolen: de politie is deze auto echt kwijt (er komt geen nieuwe voor terug)
export function markUnitLost(unit) {
  if (unit.state === 'garage') leaveGarage(unit);
  unit.active = false;
  unit.state = 'lost';
}

// Een politieauto die geparkeerd staat of terugrijdt is massief: de speler wordt eruit geduwd en verliest de
// snelheid in die richting (je rijdt er dus niet doorheen)
function blockPlayer(unit, playerVeh, carState) {
  const p = playerVeh.root.position;
  const dx = p.x - unit.veh.root.position.x;
  const dz = p.z - unit.veh.root.position.z;
  const dist = Math.hypot(dx, dz);
  const minD = playerVeh.radius + unit.veh.radius;
  if (dist >= minD || dist < 0.001) return;
  const nx = dx / dist;
  const nz = dz / dist;
  p.x += nx * (minD - dist);
  p.z += nz * (minD - dist);
  const into = carState.vx * nx + carState.vz * nz;
  if (into < 0) {
    carState.vx -= into * nx * 1.3;
    carState.vz -= into * nz * 1.3;
  }
}

export function updatePolicePatrol(dt, elapsed, px, pz, playerVeh, carState, vehicleImpacts = null, animalAhead = null, vehicleAhead = null) {
  // Zwaailicht op het bureau knippert altijd een beetje
  const flash = Math.floor(elapsed * 3) % 2 === 0;
  lightBars.forEach((b) => {
    b.red.visible = flash;
    b.blue.visible = !flash;
  });

  for (const unit of policePoolRef) {
    if (unit.active) continue;
    if (unit.state === 'respawn') {
      unit.respawnTimer -= dt;
      if (unit.respawnTimer <= 0) {
        parkInGarage(unit);
        unit.garageTimer = 6;
        unit.routeIdx = 0;
      }
      continue;
    }
    if (unit.state === 'garage') {
      blockPlayer(unit, playerVeh, carState);
      unit.garageTimer -= dt;
      if (unit.garageTimer <= 0) {
        leaveGarage(unit);
        unit.routeIdx = 0;
        unit.state = 'return';
      }
      continue;
    }
    if (unit.state === 'patrol') {
      const r = ROUTES[unit.routeIdx];
      // Afremmen als de speler vlak voor de patrouillewagen staat
      const dx = px - unit.veh.root.position.x;
      const dz = pz - unit.veh.root.position.z;
      const dist = Math.hypot(dx, dz);
      const ahead = dist > 0.01 ? (dx * Math.sin(unit.angle) + dz * Math.cos(unit.angle)) / dist : 0;
      const ux = unit.veh.root.position.x;
      const uz = unit.veh.root.position.z;
      let blocked = animalAhead && animalAhead(ux, uz, Math.sin(unit.angle), Math.cos(unit.angle), 16, 2.4);
      // afstand houden tot een voertuig voor de patrouillewagen (als noodgreep na 20 s toch door, bv. tegen een stilstaande speler)
      if (!blocked && vehicleAhead && !(unit.ghostT > 0)) {
        const v = vehicleAhead(unit.veh.root, ux, uz, Math.sin(unit.angle), Math.cos(unit.angle), 9 + unit.patrolSpeed * 0.5, 1.6);
        // wacht een auto op de patrouillewagen, dan heeft de politie voorrang (geen wederzijds wachten)
        blocked = !!v && !(v.tv && v.tv.blockedBy && v.tv.blockedBy.root === unit.veh.root);
        unit.waitT = blocked && unit.patrolSpeed < 1 ? (unit.waitT || 0) + dt : 0;
        if (unit.waitT > 20) { unit.ghostT = 2.5; unit.waitT = 0; }
      } else if (unit.ghostT > 0) unit.ghostT -= dt;
      const target = (dist < 12 && ahead > 0.5) || blocked ? 0 : 14 + (unit.routeIdx === 2 ? 4 : 0);
      unit.patrolSpeed = THREE.MathUtils.lerp(unit.patrolSpeed, target, 4 * dt);
      unit.u += ((unit.patrolSpeed * dt) / r.len) * unit.dir;
      if (r.closed) unit.u = ((unit.u % 1) + 1) % 1;
      else if (unit.u > 0.97) { unit.u = 0.97; unit.dir = -1; } else if (unit.u < 0.03) { unit.u = 0.03; unit.dir = 1; }
      placeOnRoute(unit, dt);
      sirensOff(unit);
      // dezelfde botsregels als voor de speler (objecten, bomen, heggen, dieren)
      if (vehicleImpacts && unit.patrolSpeed > 0.5) {
        vehicleImpacts(unit.veh.root.position.x, unit.veh.root.position.z, unit.veh.radius, unit.vx, unit.vz, 1.3, {
          brake(f) { unit.patrolSpeed *= f; }
        });
      }
      // Duwen bij een aanrijding (net als gewoon verkeer)
      const minD = playerVeh.radius + unit.veh.radius;
      if (dist < minD && dist > 0.001) {
        const push = minD - dist;
        playerVeh.root.position.x += (dx / dist) * push;
        playerVeh.root.position.z += (dz / dist) * push;
        carState.vx = (dx / dist) * 8;
        carState.vz = (dz / dist) * 8;
        if (!unit.bumpCooldown || elapsed > unit.bumpCooldown) {
          unit.bumpCooldown = elapsed + 2;
          unit.onBump && unit.onBump();
        }
      }
      continue;
    }
    if (unit.state === 'return') {
      blockPlayer(unit, playerVeh, carState);
      // Rij naar het dichtstbijzijnde punt van de eigen route en sluit daar aan
      const r = ROUTES[unit.routeIdx];
      const pos = unit.veh.root.position;
      const n = nearestOnRoute(r, pos.x, pos.z);
      if (n.dist < 4) {
        unit.u = n.p.u;
        const tan = r.curve.getTangentAt(unit.u);
        unit.dir = Math.sin(unit.angle) * tan.x + Math.cos(unit.angle) * tan.z >= 0 ? 1 : -1;
        unit.patrolSpeed = 12;
        unit.laneOff = 0;
        unit.state = 'patrol';
        continue;
      }
      const want = Math.atan2(n.p.x - pos.x, n.p.z - pos.z);
      let diff = want - unit.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      unit.angle += THREE.MathUtils.clamp(diff, -2.5 * dt, 2.5 * dt);
      const spd = Math.min(20, 6 + n.dist * 0.6);
      let nx = pos.x + Math.sin(unit.angle) * spd * dt;
      let nz = pos.z + Math.cos(unit.angle) * spd * dt;
      for (let i = 0; i < hardColliders.length; i++) {
        const col = hardColliders[i];
        if ((col.yMin !== undefined && pos.y < col.yMin) || (col.yMax !== undefined && pos.y > col.yMax)) continue;
        const ddx = nx - col.x;
        const ddz = nz - col.z;
        const minR = 1.6 + col.r;
        if (ddx * ddx + ddz * ddz < minR * minR) {
          const d = Math.hypot(ddx, ddz) || 0.001;
          nx += (ddx / d) * (minR - d);
          nz += (ddz / d) * (minR - d);
          unit.angle += 0.8 * dt;
        }
      }
      const surf = getDriveHeightAndWaterState(nx, nz, pos.y);
      if (surf.inDeepWater) {
        unit.angle += Math.PI * 0.5 * dt * 4;
        continue;
      }
      if (vehicleImpacts) {
        const push = vehicleImpacts(nx, nz, unit.veh.radius, Math.sin(unit.angle) * spd, Math.cos(unit.angle) * spd, 1.3, { brake() {} });
        nx += push.pushX;
        nz += push.pushZ;
      }
      setAlignedTransform(unit.veh.root, nx, surf.height, nz, unit.angle, 0);
      unit.vx = Math.sin(unit.angle) * spd;
      unit.vz = Math.cos(unit.angle) * spd;
      unit.veh.wheels.forEach((w) => { w.rotation.x += (spd * dt) / 0.46; });
      sirensOff(unit);
    }
  }
}

let policePoolRef = [];
export function bindPolicePool(pool) {
  policePoolRef = pool;
  initPoliceUnits(pool);
}
