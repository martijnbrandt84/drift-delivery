import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, addOutline, addFrameOutline } from '../core/scene-setup.js';
import { ruralLots } from '../world/water-lots.js';
import { hardColliders, registerDestructible } from '../physics/demolition.js';
import { houseWindows, warmWindowMat, PARK_BAY_W, PARK_BAY_D, PARK_AISLE, markBay } from './town.js';
import { box, texturedBlock, windowUnit } from './downtown-kit.js';
import { createShrubFast } from '../world/props.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { tagMap } from '../core/map-tags.js';
import { buildSchoolBusMesh, parkedCars, setVehicleLights } from '../vehicles/vehicles.js';
import { plantForestPatch, lotBoxDist, edgeWobble } from '../world/island-scenery.js';
import { fitText, signTexture } from '../core/sign-text.js';
import { declareScale } from '../core/scale.js';

// =========================================================
// PINEWOOD SCHOOL (ontwerp S1): klassieke bakstenen school van twee lagen (jaren 20) met een entreepartij van
// natuursteen, de naam in de steen, een gymzaal erachter, een parkeerterrein, het busvak voor de deur en een basketbalveld.
// Lokaal: lx langs de weg, lz richting de weg (+). De inrit komt binnen op lx = 10 (drivewayLX).
//   gebouw        x -16 .. 16      z -15 .. -4 (entreepartij tot -2,9), gymzaal x -8 .. 8, z -31 .. -15
//   stoep         z -3,2 .. -1,2 langs de gevel; rijbaan x -31 .. 18,5, z -1,2 .. 10,7 met het busvak aan de stoep
//                 (x 5 .. 18) en één rij parkeervakken langs de wegkant (x -29,6 .. 1,6, z 6,1 .. 10,7): tussen de stoep
//                 en de vakken precies één rijbaan (PARK_AISLE)
//   basketbalveld x 21,5 .. 36,5   z -14 .. 12
// =========================================================
const lot = ruralLots.find((l) => l.type === 'school');

function makeSignTexture(text, bg, fg) {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 768, 128);
  ctx.fillStyle = fg;
  fitText(ctx, text, 384, 64, 768, 128, { maxPx: 80 });
  return signTexture(c);
}
const SIGN_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };

function buildSchool() {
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
  const asphaltMat = makeToonMat(0x4a474c);
  const lineMat = makeToonMat(0xf2ede4);
  const paveMat = registerSeasonalMat(0xd8cfc0, 0xeef4fa);
  const BRICK = 0x9c4a36, LIME = 0xe3d6bc, LIME_D = 0xc9b99a;
  const limeMat = makeToonMat(LIME);
  const limeDMat = makeToonMat(LIME_D);
  const roofMat = registerSeasonalMat(0x4d4f52, 0xf2f6fb);

  // ---- Verharding: rijbaan voor de school (busvak) en links het parkeerterrein ----
  const BW_ALL = 31.0;
  const slab = (x0, x1, z0, z1, mat, tag = 'paved', top = 0) => {
    const m = tagMap(new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, slabH, z1 - z0), mat), tag);
    m.position.set((x0 + x1) / 2, top - slabH / 2, (z0 + z1) / 2);
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  // Voorrit zoals bij een Amerikaanse school: stoep langs de gevel, busvak aan de stoep, rijbaan en één rij
  // parkeervakken langs de wegkant (neus naar de weg)
  const CURB_Z = -1.2;                              // stoeprand langs de gevel
  const ROW_Z0 = CURB_Z + PARK_AISLE;               // achterkant van de parkeervakken
  const ROW_Z1 = ROW_Z0 + PARK_BAY_D;               // voorkant (neus naar de weg) = voorrand van het asfalt
  slab(-31, 18.5, CURB_Z, ROW_Z1, asphaltMat);  // rijbaan met busvak en parkeerrij
  slab(-17.0, 20.5, -3.2, -1.2, paveMat, 'paved', 0.12); // stoep langs de voorgevel (met stoeprand), tot het veld
  const soil = new THREE.Mesh(new THREE.BoxGeometry(BW_ALL, 0.1, 0.8), makeToonMat(0x6b5036));
  soil.position.set(0, 0.05, -3.6);
  g.add(soil);

  // ---- Schoolgebouw (S1): twee lagen rode baksteen op een stenen voet, entreepartij van natuursteen ----
  const school = tagMap(new THREE.Group(), 'civic');
  declareScale(school, { kind: 'work', floors: 2, door: 2.5, doorW: 2.2, window: 1.9, ground: 4.0, floor: 3.4 });
  g.add(school);
  const BW = 32, BD = 11, BZ = -9.5, Y0 = 0.6;
  const front = BZ + BD / 2; // -4
  box(school, BW + 0.6, Y0, BD + 0.6, limeMat, 0, Y0 / 2, BZ);
  texturedBlock(school, 'brick', BRICK, BW, 7.4, BD, 0, Y0, BZ, ['front', 'left', 'right', 'back']);
  box(school, BW + 0.5, 0.25, BD + 0.5, limeMat, 0, Y0 + 4.0, BZ, 0.014);            // band tussen de lagen
  box(school, BW + 1.0, 0.6, BD + 1.0, limeMat, 0, Y0 + 7.4 + 0.3, BZ);               // kroonlijst
  texturedBlock(school, 'brick', BRICK, BW + 0.4, 0.7, BD + 0.4, 0, Y0 + 8.0, BZ, ['front', 'left', 'right', 'back']); // borstwering
  box(school, BW + 0.8, 0.25, BD + 0.8, limeMat, 0, Y0 + 8.7 + 0.125, BZ);
  box(school, BW - 0.2, 0.2, BD - 0.2, roofMat, 0, Y0 + 8.3, BZ, 0.01);               // plat dak binnen de borstwering
  // ramen: per vleugel vier, op beide lagen (2,0 x 1,9 m) met stenen dorpels
  const winOpts = { frame: 0xf7ead9, sill: false, cross: true };
  const sillGeos = [];
  [-1, 1].forEach((sd) => {
    for (let k = 0; k < 4; k++) {
      const x = sd * (5.0 + k * 3.0);
      [Y0 + 0.9, Y0 + 4.0 + 0.9].forEach((yb) => {
        windowUnit(school, x, yb + 0.95, front, 2.0, 1.9, winOpts);
        sillGeos.push(new THREE.BoxGeometry(2.4, 0.14, 0.28).translate(x, yb - 0.15, front + 0.1));
      });
    }
  });
  // zijgevels (twee ramen per laag) en achtergevel (buiten de gymzaal)
  const side = (rotY, ox, oz, xs, faceZ, groundXs = xs) => {
    const sg = new THREE.Group();
    sg.rotation.y = rotY;
    sg.position.set(ox, 0, oz);
    school.add(sg);
    groundXs.forEach((x) => windowUnit(sg, x, Y0 + 0.9 + 0.95, faceZ, 2.0, 1.9, winOpts));
    xs.forEach((x) => windowUnit(sg, x, Y0 + 4.9 + 0.95, faceZ, 2.0, 1.9, winOpts));
  };
  // rechts: beneden schuiven de ramen op voor de zijdeur (z -13,0) naar het basketbalveld
  side(Math.PI / 2, BW / 2, BZ, [-2.6, 2.6], 0, [-3.6, 0.6]);
  side(-Math.PI / 2, -BW / 2, BZ, [-2.6, 2.6], 0);
  side(Math.PI, 0, BZ, [-14, -11, 11, 14], BD / 2);
  school.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(sillGeos), limeMat, 0.01, false));
  // entreepartij (7,2 m breed, steekt 1 m uit), boogdeur, raam erboven, naam in de steen
  const EZ = front + 1.1 + 0.02; // voorkant van de stenen entreepartij: deur, boog en raam liggen erop, niet erin
  texturedBlock(school, 'stone', LIME, 7.2, 10.0 - Y0, 2.2, 0, Y0, front, ['front', 'left', 'right']);
  box(school, 7.2 + 0.6, Y0, 2.8, limeMat, 0, Y0 / 2, front);
  box(school, 7.8, 0.4, 2.6, limeDMat, 0, 10.2, front);
  // boog met donkerrode omlijsting en dubbele deur (2,2 x 2,5)
  const archShape = new THREE.Shape();
  archShape.moveTo(-1.5, 0); archShape.lineTo(-1.5, 2.3); archShape.absarc(0, 2.3, 1.5, Math.PI, 0, true); archShape.lineTo(1.5, 0); archShape.lineTo(-1.5, 0);
  const archMesh = createOutlinedMesh(new THREE.ExtrudeGeometry(archShape, { depth: 0.08, bevelEnabled: false }), makeToonMat(0x7b2d26), 0.015, false);
  archMesh.position.set(0, Y0, EZ + 0.01);
  school.add(archMesh);
  const doorPane = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.5), warmWindowMat));
  doorPane.position.set(0, Y0 + 1.25, EZ + 0.1);
  school.add(doorPane);
  houseWindows.push({ mesh: doorPane, timer: Math.random() * 10 });
  box(school, 0.08, 2.5, 0.06, makeToonMat(0x5a3d2e), 0, Y0 + 1.25, EZ + 0.13, 0.005);
  const fan = new THREE.Mesh(new THREE.CircleGeometry(1.1, 16, 0, Math.PI), warmWindowMat);
  fan.position.set(0, Y0 + 2.6, EZ + 0.1);
  school.add(addFrameOutline(fan));
  windowUnit(school, 0, Y0 + 4.0 + 0.9 + 0.95, EZ, 1.6, 1.9, winOpts);
  // naam in een lichte stenen plaat, donkere letters (geen inktrand: donker op licht)
  const nameTex = (() => {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 160; // 6,4 x 1,0 m
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#c9b99a';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#4f3f30';
    fitText(ctx, 'PINEWOOD SCHOOL', 512, 84, 960, 130, { maxPx: 110 });
    return signTexture(c);
  })();
  box(school, 6.6, 1.15, 0.12, limeDMat, 0, Y0 + 8.45, EZ + 0.02, 0.012);
  const name = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.0), new THREE.MeshBasicMaterial({ map: nameTex, ...SIGN_OPTS }));
  name.position.set(0, Y0 + 8.45, EZ + 0.1);
  school.add(name);
  // bordes: drie treden van 0,2 m voor de deur
  for (let k = 0; k < 3; k++) box(school, 4.6 - k * 0.4, 0.2, 1.2 - k * 0.0 + (2 - k) * 0.4, limeMat, 0, 0.1 + k * 0.2, EZ + 0.6 + (2 - k) * 0.2, 0.012);
  // lantaarns naast de deur
  [-2.3, 2.3].forEach((dx) => {
    box(school, 0.3, 0.45, 0.3, new THREE.MeshBasicMaterial({ color: 0xfff1b8 }), dx, Y0 + 2.9, EZ + 0.2, 0.012);
    box(school, 0.4, 0.08, 0.4, makeToonMat(0x2a2a2a), dx, Y0 + 3.17, EZ + 0.2, 0.008);
  });

  // ---- Gymzaal achter de school (16 x 16 m, 8 m hoog), hoge ramen bovenin ----
  const GZ0 = -31, GZ1 = -15, GW = 16;
  texturedBlock(school, 'brick', BRICK, GW, 8.0, GZ1 - GZ0, 0, 0, (GZ0 + GZ1) / 2, ['left', 'right', 'back']);
  box(school, GW + 0.5, 0.4, GZ1 - GZ0 + 0.5, limeMat, 0, 8.2, (GZ0 + GZ1) / 2);
  const gymWins = new THREE.Group();
  school.add(gymWins);
  [-1, 1].forEach((sd) => {
    const sg = new THREE.Group();
    sg.rotation.y = sd * Math.PI / 2;
    sg.position.set(sd * GW / 2, 0, (GZ0 + GZ1) / 2);
    gymWins.add(sg);
    for (let k = 0; k < 4; k++) windowUnit(sg, -5.4 + k * 3.6, 6.4, 0, 2.4, 1.4, { frame: LIME, sill: false, cross: true, lit: true });
  });
  const gymDoor = new THREE.Group();
  gymDoor.rotation.y = Math.PI / 2;
  gymDoor.position.set(GW / 2, 0, -27);
  school.add(gymDoor);
  box(gymDoor, 2.4, 2.6, 0.12, limeMat, 0, 1.3, 0.04, 0.012);
  box(gymDoor, 2.0, 2.4, 0.1, makeToonMat(0x7b2d26), 0, 1.2, 0.1, 0.012);

  // zijdeur in de rechter kopgevel, met een pad naar het basketbalveld
  {
    const dg = new THREE.Group();
    dg.rotation.y = Math.PI / 2;
    dg.position.set(BW / 2, 0, -13.0);
    school.add(dg);
    box(dg, 2.2, 2.85, 0.12, limeMat, 0, Y0 + 1.2, 0.04, 0.012);
    box(dg, 1.8, 2.4, 0.1, makeToonMat(0x7b2d26), 0, Y0 + 1.2, 0.1, 0.012);
    box(dg, 2.4, 0.15, 1.0, limeMat, 0, Y0 + 2.6, 0.5, 0.012);
    box(dg, 1.8, Y0, 1.4, limeMat, 0, Y0 / 2, 0.7, 0.012);
  }
  // het pad houdt op waar het groene veld om het basketbalveld begint (x 20,5), niet eroverheen
  slab(16.4, 20.5, -14.6, -11.4, paveMat, 'paved', 0.12);
  slab(19.1, 20.5, -11.4, -3.2, paveMat, 'paved', 0.12);

  // botsranden
  [[-12.5, BZ, 5.6], [-6.5, BZ, 5.6], [0, BZ, 5.6], [6.5, BZ, 5.6], [12.5, BZ, 5.6], [-14.2, BZ, 4.0], [14.2, BZ, 4.0], [0, front - 2.6, 4.0],
    [-4.4, -19.4, 4.4], [4.4, -19.4, 4.4], [-4.4, -26.6, 4.4], [4.4, -26.6, 4.4]].forEach(([x, z, r]) => collide(x, z, r));

  // ---- Grasveld voor de school: vlaggenmast, struiken langs de gevel ----
  {
    const FX = -5.0, FZ = -2.2;
    const pole = createOutlinedMesh(new THREE.CylinderGeometry(0.06, 0.09, 9, 8), makeToonMat(0xd8dadd), 0.012, false);
    pole.position.set(FX, 4.5, FZ);
    g.add(pole);
    const foot = createOutlinedMesh(new THREE.BoxGeometry(0.7, 0.35, 0.7), limeMat, 0.015, false);
    foot.position.set(FX, 0.17, FZ);
    g.add(foot);
    const c2 = document.createElement('canvas');
    c2.width = 192; c2.height = 108;
    const x = c2.getContext('2d');
    for (let k = 0; k < 13; k++) { x.fillStyle = k % 2 ? '#ffffff' : '#b22234'; x.fillRect(0, (k * 108) / 13, 192, 108 / 13 + 1); }
    x.fillStyle = '#3c3b6e'; x.fillRect(0, 0, 80, 58);
    x.fillStyle = '#ffffff';
    for (let r = 0; r < 4; r++) for (let q = 0; q < 5; q++) x.fillRect(7 + q * 15 + (r % 2) * 7, 6 + r * 13, 4, 4);
    const tex = Object.assign(new THREE.CanvasTexture(c2), { colorSpace: THREE.SRGBColorSpace });
    const flag = addOutline(new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.03), makeToonMat(0xffffff, { map: tex })), 0.014);
    flag.position.set(FX + 0.85, 8.4, FZ);
    g.add(flag);
    collide(FX, FZ, 0.35);
  }
  for (const sx of [-14, -11.5, -9, -6.5, 6.5, 9, 11.5, 14]) {
    const sh = createShrubFast(0.6);
    sh.position.set(sx, 0.08, -3.6);
    g.add(sh);
  }

  // ---- Parkeerrij langs de wegkant (neus naar de weg), links van de inrit ----
  const stopMat = makeToonMat(0xcfc8be);
  {
    const PX0 = -29.6, N = 12, z1 = ROW_Z1, z0 = ROW_Z0, mid = (z0 + z1) / 2;
    for (let k = 0; k <= N; k++) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.16, PARK_BAY_D), lineMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(PX0 + k * PARK_BAY_W, 0.02, mid);
      g.add(line);
      if (k < N) {
        const stop = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.1, 0.22), stopMat);
        stop.position.set(PX0 + (k + 0.5) * PARK_BAY_W, 0.05, z1 - 0.45);
        g.add(stop);
        markBay(stop, mid);
      }
    }
  }
  // busvak rechts van de ingang (gele strepen), zodat de entree vanaf de weg te zien blijft
  const busLineMat = makeToonMat(0xf4c430);
  [[11.5, 2.2, 13.0, 0.16], [5.0, 0.5, 0.16, 3.4], [18.0, 0.5, 0.16, 3.4]].forEach(([bx, bz, bw, bd]) => {
    const l = new THREE.Mesh(new THREE.PlaneGeometry(bw, bd), busLineMat);
    l.rotation.x = -Math.PI / 2;
    l.position.set(bx, 0.02, bz);
    g.add(l);
  });

  // ---- Naambord aan de weg (stenen voet, bordeauxrode plaat met lichte letters en inktrand) ----
  {
    const sg = new THREE.Group();
    sg.position.set(-9.0, 0, 13.6);
    g.add(sg);
    box(sg, 5.6, 0.5, 0.7, limeMat, 0, 0.25, 0);
    box(sg, 5.2, 1.3, 0.4, makeToonMat(0x7b2d26), 0, 1.15, 0);
    const c3 = document.createElement('canvas');
    c3.width = 1024; c3.height = 220;
    const x = c3.getContext('2d');
    x.fillStyle = '#7b2d26'; x.fillRect(0, 0, 1024, 220);
    x.fillStyle = '#f7ead9'; x.strokeStyle = '#2a1810'; x.lineWidth = 6;
    fitText(x, 'PINEWOOD SCHOOL', 512, 112, 940, 160, { maxPx: 130, stroke: true });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 1.05), new THREE.MeshBasicMaterial({ map: signTexture(c3), ...SIGN_OPTS }));
    plate.position.set(0, 1.15, 0.21);
    sg.add(plate);
    collide(-9.0, 13.6, 1.4);
    collide(-11.2, 13.6, 0.5);
    collide(-6.8, 13.6, 0.5);
  }

  // ---- Basketbalveld ----
  const CX0 = 21.5;
  const CX1 = 36.5;
  const CZ0 = -24.0;
  const CZ1 = 2.0;
  const ccx = (CX0 + CX1) / 2;
  const ccz = (CZ0 + CZ1) / 2;
  const apron = tagMap(new THREE.Mesh(new THREE.BoxGeometry(CX1 - CX0 + 2.0, slabH, CZ1 - CZ0 + 3.0), makeToonMat(0x2f6f5e)), 'paved');
  apron.position.set(ccx, -slabH / 2 + 0.06, ccz);
  apron.receiveShadow = true;
  g.add(apron);
  const courtTop = 0.1;
  const court = new THREE.Mesh(new THREE.BoxGeometry(CX1 - CX0, 0.08, CZ1 - CZ0), makeToonMat(0xb5533c));
  court.position.set(ccx, courtTop - 0.04, ccz);
  court.receiveShadow = true;
  g.add(court);
  const courtLineMat = new THREE.MeshBasicMaterial({ color: 0xfaf6ee });
  const ly = courtTop + 0.006;
  const lineBox = (x0, z0, x1, z1) => {
    const l = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(0.09, Math.abs(x1 - x0)), Math.max(0.09, Math.abs(z1 - z0))), courtLineMat);
    l.rotation.x = -Math.PI / 2;
    l.position.set((x0 + x1) / 2, ly, (z0 + z1) / 2);
    g.add(l);
  };
  const arc = (cx, cz, r, a0, a1) => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.045, r + 0.045, 40, 1, a0, a1 - a0), courtLineMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(cx, ly, cz);
    g.add(ring);
  };
  // Buitenlijnen, middenlijn en middencirkel
  lineBox(CX0, CZ0, CX1, CZ0);
  lineBox(CX0, CZ1, CX1, CZ1);
  lineBox(CX0, CZ0, CX0, CZ1);
  lineBox(CX1, CZ0, CX1, CZ1);
  lineBox(CX0, ccz, CX1, ccz);
  arc(ccx, ccz, 1.8, 0, Math.PI * 2);
  // Per helft: de 'key', vrijworpcirkel en driepuntsboog (RingGeometry ligt na het kantelen met hoek 0 langs +x
  // en met hoek +90° richting -z)
  [[CZ0, 1], [CZ1, -1]].forEach(([bz, dir]) => {
    const keyEnd = bz + dir * 5.8;
    lineBox(ccx - 2.45, bz, ccx - 2.45, keyEnd);
    lineBox(ccx + 2.45, bz, ccx + 2.45, keyEnd);
    lineBox(ccx - 2.45, keyEnd, ccx + 2.45, keyEnd);
    // vrijworpcirkel: alleen de helft buiten de key
    if (dir > 0) arc(ccx, keyEnd, 1.8, Math.PI, Math.PI * 2);
    else arc(ccx, keyEnd, 1.8, 0, Math.PI);
    const hoopZ = bz + dir * 1.6;
    if (dir > 0) arc(ccx, hoopZ, 6.75, Math.PI, Math.PI * 2);
    else arc(ccx, hoopZ, 6.75, 0, Math.PI);
  });
  // Baskets: paal achter de achterlijn, arm, wit bord, oranje ring met netje
  const poleMat = makeToonMat(0x3a3f45);
  const boardMat = makeToonMat(0xf8f6f0);
  const rimMat = makeToonMat(0xe8661c);
  const netMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 });
  [[CZ0, 1], [CZ1, -1]].forEach(([bz, dir]) => {
    const hoop = new THREE.Group();
    const pole = createOutlinedMesh(new THREE.CylinderGeometry(0.12, 0.14, 3.6, 8), poleMat, 0.02, false);
    pole.position.set(0, 1.8, -1.0);
    hoop.add(pole);
    const arm = createOutlinedMesh(new THREE.BoxGeometry(0.14, 0.14, 1.3), poleMat, 0.015, false);
    arm.position.set(0, 3.35, -0.4);
    hoop.add(arm);
    const board = createOutlinedMesh(new THREE.BoxGeometry(1.8, 1.05, 0.06), boardMat, 0.02, false);
    board.position.set(0, 3.45, 0.25);
    hoop.add(board);
    const square = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.02), rimMat);
    square.position.set(0, 3.3, 0.29);
    hoop.add(square);
    const rim = addOutline(new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.025, 6, 16), rimMat), 0.015);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 3.05, 0.55);
    hoop.add(rim);
    const net = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.15, 0.4, 10, 1, true), netMat);
    net.position.set(0, 2.83, 0.55);
    hoop.add(net);
    hoop.position.set(ccx, courtTop, bz + dir * 1.0); // ring 1,6 m binnen de achterlijn, paal op de lijn
    hoop.rotation.y = dir > 0 ? 0 : Math.PI;
    g.add(hoop);
    collide(ccx, bz, 0.35);
  });
  // Een paar basketballen (los, omrijdbaar)
  const ballMat = makeToonMat(0xe8661c);
  [[ccx + 1.6, CZ0 + 3.2], [ccx - 3.0, ccz + 1.0], [CX1 + 0.6, CZ1 - 2.0]].forEach(([bx, bz]) => {
    const ball = createOutlinedMesh(new THREE.SphereGeometry(0.3, 12, 9), ballMat, 0.02, false);
    const p = toWorld(bx, bz);
    const by = surfaceY + courtTop + 0.3;
    ball.position.set(p.x, by, p.z);
    scene.add(ball);
    registerDestructible(ball, p.x, by, p.z, 0.45, 'small', 2, 'Basketball');
  });
  // Bankjes langs de zijlijn (los, omrijdbaar)
  const benchMat = makeToonMat(0x8a5a36);
  [ccz - 6.0, ccz + 6.0].forEach((bz) => {
    const bench = new THREE.Group();
    const seat = createOutlinedMesh(new THREE.BoxGeometry(0.45, 0.08, 2.2), benchMat, 0.015, false);
    seat.position.y = 0.45;
    bench.add(seat);
    [-0.9, 0.9].forEach((oz) => {
      const leg = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.45, 0.08), makeToonMat(0x3a3f45)), 0.016);
      leg.position.set(0, 0.22, oz);
      bench.add(leg);
    });
    const p = toWorld(CX0 - 0.55, bz);
    bench.position.set(p.x, surfaceY + 0.06, p.z);
    bench.rotation.y = lot.yaw;
    scene.add(bench);
    registerDestructible(bench, p.x, surfaceY + 0.06, p.z, 0.8, 'small', 6, 'Bench');
  });

  // ---- Natuurlijk bos achter en naast de school, tussen de school en de startbaan ----
  // Een bosvlak met open plekken dat tot vlak achter de school en het politiebureau doorloopt; langs de startbaan
  // en het platform blijft een grillige strook van 3,5 tot 7,5 m vrij
  {
    const police = ruralLots.find((o) => o.type === 'police');
    const airfield = ruralLots.find((o) => o.type === 'airfield');
    // afstand tot wat er echt ligt: het asfalt van de baan (lx -12..0) en het platform
    const runwayBoxes = airfield ? [{ minLX: -12, maxLX: 0, minLZ: -132, maxLZ: -14 }, airfield.flatBoxes[0]] : [];
    const runwayDist = (x, z) => (airfield ? Math.min(...runwayBoxes.map((b) => lotBoxDist(airfield, x, z, b))) : 99);
    // wat in gebruik is (gebouw met gymzaal en stoep, voorrit met parkeerrij en naambord, sportveld);
    // de rest van het terrein (ook links van de school) mag bos worden
    const usedBoxes = [
      { minLX: -17.5, maxLX: 21.5, minLZ: -32, maxLZ: -1 },
      { minLX: -31.5, maxLX: 19, minLZ: -1.5, maxLZ: 15 },
      { minLX: 19.5, maxLX: 38.5, minLZ: -26.5, maxLZ: 4.5 }
    ];
    const usedDist = (x, z) => Math.min(...usedBoxes.map((b) => lotBoxDist(lot, x, z, b)));
    const c0 = toWorld(0, -20);
    plantForestPatch({
      cx: c0.x, cz: c0.z, r: 80, seed: 5, coverage: 0.85, coreGap: 2.7, edgeGap: 3.8, minCharacter: 0.8,
      blocked: (x, z) => {
        if (usedDist(x, z) < edgeWobble(x, z, 1.5, 2.2)) return true;
        if (police && lotBoxDist(police, x, z, police.flatBox) < edgeWobble(x, z, 1.2, 2.2)) return true;
        if (runwayDist(x, z) < edgeWobble(x, z, 3.5, 4.0)) return true; // grillige strook langs baan en platform
        return ruralLots.some((o) => o !== lot && o !== police && o !== airfield && o.flatBox && lotBoxDist(o, x, z, o.flatBox) < edgeWobble(x, z, 6));
      },
      edgeDist: (x, z) => Math.min(usedDist(x, z), police ? lotBoxDist(police, x, z) : 99, runwayDist(x, z) - 3.5),
      edgeWidth: 5
    });
  }

  // ---- De gele schoolbus in het busvak ----
  const bus = buildSchoolBusMesh();
  const bp = toWorld(11.0, 0.55);
  bus.root.position.set(bp.x, surfaceY + 0.08, bp.z);
  bus.root.rotation.y = lot.yaw + Math.PI / 2; // met de neus richting de inrit (+lx)
  scene.add(bus.root);
  parkedCars.push(bus);
  setVehicleLights(bus, false);

  // geen wegwijzer aan de weg: het bord PINEWOOD SCHOOL bij de ingang zegt het al
}
buildSchool();
