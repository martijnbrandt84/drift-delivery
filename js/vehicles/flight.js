import { WORLD_CENTER, WORLD_HALF } from '../world/landscape.js';
import * as THREE from 'three';
import { scene, makeToonMat, registerSeasonalMat, markMutable, createOutlinedMesh, addOutline, addFrameOutline } from '../core/scene-setup.js';
import { WATER_LEVEL } from '../world/roads.js';
import { ruralLots } from '../world/water-lots.js';
import { hardColliders } from '../physics/demolition.js';
import { plantForestPatch, lotBoxDist, lotLocal, edgeWobble } from '../world/island-scenery.js';
import { getTerrainHeight } from '../world/terrain.js';
import { createRoadSign } from '../world/scenery.js';
import { spawnParticle } from '../core/effects.js';
import { showToast } from '../core/ui-controls.js';
import { tagMap } from '../core/map-tags.js';
import { markDynamic } from '../core/static.js';
import { fitText, signTexture } from '../core/sign-text.js';
import { logoSignTexture } from '../core/logos.js';
import { markBay, PARK_BAY_W, PARK_BAY_D, PARK_AISLE } from '../places/town.js';
import { declareScale } from '../core/scale.js';
import { box, cyl, windowUnit } from '../places/downtown-kit.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

// =========================================================
// PINEWOOD AIRFIELD + BESTUURBAAR VLIEGTUIGJE
// Lokale assen van het vliegveld: lx dwars op de baan, lz richting de weg (+).
// De startbaan loopt van het platform naar -lz (pal naar het westen).
// =========================================================
// Borden: echte sRGB-kleuren en geen filmische tonemapping, zodat rood rood blijft en tekst scherp is
const SIGN_MAT_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };
const lot = ruralLots.find((l) => l.type === 'airfield');

const concreteMat = registerSeasonalMat(0xb8b4ac, 0xe8eff6);
const runwayMat = makeToonMat(0x3f3d42);
const markWhiteMat = new THREE.MeshBasicMaterial({ color: 0xf4f1ea, ...SIGN_MAT_OPTS });
const edgeLightMat = markMutable(new THREE.MeshBasicMaterial({ color: 0xffe9a8 })); // 's nachts feller
const hangarWallMat = makeToonMat(0x8a9aa8);
const quonsetMat = registerSeasonalMat(0xa7adb3, 0xf2f6fb);
const quonsetRibMat = makeToonMat(0x8d949b);
quonsetMat.side = THREE.DoubleSide; // open cilinder: ook de binnenkant tonen (eigen materiaal, niet gedeeld)
const quonsetEndMat = makeToonMat(0x8a9aa8, { unique: true });
quonsetEndMat.side = THREE.DoubleSide;
const agRoofMat = registerSeasonalMat(0x2f5d8a, 0xf2f6fb);
let beaconLamp = null;
const glassMat = new THREE.MeshBasicMaterial({ color: 0x9fd4e6 });
const orangeMat = makeToonMat(0xf07a24);
const whiteMat = makeToonMat(0xf8f6f0);
const darkMat = makeToonMat(0x2b2b2b);

export const airfieldLights = [];
let windsock = null;
let groundY = 0;
let toWorld = (lx, lz) => ({ x: lx, z: lz });
let runwayYaw = 0;

function makeNumberTexture(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#3f3d42';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#f4f1ea';
  fitText(ctx, text, 64, 64, 128, 128, { role: 'mark' });
  const tex = signTexture(canvas);
  return tex;
}

function buildAirfield() {
  if (!lot) return;
  const c = Math.cos(lot.yaw);
  const s = Math.sin(lot.yaw);
  toWorld = (lx, lz) => ({ x: lot.x + lx * c + lz * s, z: lot.z - lx * s + lz * c });
  groundY = lot.roadY - 0.16;
  runwayYaw = lot.yaw + Math.PI; // vliegrichting bij het opstijgen: naar -lz

  const g = new THREE.Group();
  g.position.set(lot.x, groundY, lot.z);
  g.rotation.y = lot.yaw;
  scene.add(g);
  const collide = (lx, lz, r) => {
    const w = toWorld(lx, lz);
    hardColliders.push({ x: w.x, z: w.z, r });
  };

  // Platform en startbaan
  // Platform achter het stationsgebouwtje (x -33..18, z -26..-1); vooraan een parkeerterrein tussen de inrit en het station,
  // zodat de gebouwen ruim van de weg staan
  const apron = tagMap(createOutlinedMesh(new THREE.BoxGeometry(51, 0.3, 25), concreteMat, 0.03, false, true), 'paved');
  apron.position.set(-7.5, 0.05, -13.5);
  g.add(apron);
  // parkeerterrein: vijf vakken met de neus naar het station (neus op z 0,3), daarachter de rijbaan van PARK_AISLE
  // (7,3 m) tot de voorrand, waar de inrit binnenkomt
  const BAY_Z0 = 0.3;
  const LOT_Z0 = -1.0;
  const LOT_Z1 = BAY_Z0 + PARK_BAY_D + PARK_AISLE;
  const lot0 = tagMap(createOutlinedMesh(new THREE.BoxGeometry(20, 0.3, LOT_Z1 - LOT_Z0), runwayMat, 0.03, false, true), 'paved');
  lot0.position.set(6.0, 0.05, (LOT_Z0 + LOT_Z1) / 2);
  g.add(lot0);
  {
    const bayLine = new THREE.MeshBasicMaterial({ color: 0xf4f1ea });
    const bayMidZ = BAY_Z0 + PARK_BAY_D / 2;
    for (let k = 0; k <= 5; k++) {
      const l = new THREE.Mesh(new THREE.PlaneGeometry(0.16, PARK_BAY_D), bayLine);
      l.rotation.x = -Math.PI / 2;
      l.position.set(3.0 + k * PARK_BAY_W, 0.22, bayMidZ);
      g.add(l);
    }
    for (let k = 0; k < 5; k++) {
      const stop = createOutlinedMesh(new THREE.BoxGeometry(1.55, 0.1, 0.22), makeToonMat(0xcfc8be), 0.01, false);
      stop.position.set(3.0 + (k + 0.5) * PARK_BAY_W, 0.25, BAY_Z0 + 0.45);
      g.add(stop);
      markBay(stop, bayMidZ);
    }
  }
  const runwayLen = 118;
  const runwayStart = -14;
  const runway = tagMap(createOutlinedMesh(new THREE.BoxGeometry(12, 0.3, runwayLen), runwayMat, 0.03, false, true), 'runway');
  runway.position.set(-6, 0.08, runwayStart - runwayLen * 0.5);
  g.add(runway);
  const markY = 0.25;
  // Middenstreep
  for (let lz = runwayStart - 12; lz > runwayStart - runwayLen + 12; lz -= 7) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 3.5), markWhiteMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(-6, markY, lz);
    g.add(dash);
  }
  // Zijlijnen
  [-11.6, -0.4].forEach((lx) => {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.25, runwayLen - 2), markWhiteMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(lx, markY, runwayStart - runwayLen * 0.5);
    g.add(line);
  });
  // Drempelstrepen en baannummers aan beide kanten
  [[runwayStart - 3, '27', 0], [runwayStart - runwayLen + 3, '09', Math.PI]].forEach(([lz, num, rot]) => {
    for (let k = 0; k < 8; k++) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 3.0), markWhiteMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(-10.5 + k * 1.3 + (k >= 4 ? 1.8 : 0), markY, lz - (rot ? -1.5 : 1.5));
      g.add(stripe);
    }
    const label = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), new THREE.MeshBasicMaterial({ map: makeNumberTexture(num), ...SIGN_MAT_OPTS }));
    label.rotation.x = -Math.PI / 2;
    label.rotation.z = rot;
    label.position.set(-6, markY, lz - (rot ? -6 : 6));
    g.add(label);
  });
  // Randlichtjes (branden 's nachts)
  for (let lz = runwayStart - 2; lz > runwayStart - runwayLen; lz -= 10) {
    [-12.4, 0.4].forEach((lx) => {
      const light = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.3, 0.25), edgeLightMat), 0.016);
      light.position.set(lx, 0.35, lz);
      g.add(light);
      airfieldLights.push(light);
    });
  }

  // ---- Halfronde hangar (quonset) PINEWOOD AIR: 13,5 m breed, 12 m diep, 6,2 m hoog, deuren naar het platform ----
  {
    const hangar = tagMap(new THREE.Group(), 'industry');
    declareScale(hangar, { kind: 'hall', door: 4.4, doorW: 4.5, window: 1.4 });
    const R = 6.75, HH = 6.2, LEN = 12;
    const shell = createOutlinedMesh(new THREE.CylinderGeometry(R, R, LEN, 24, 1, true, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).scale(1, HH / R, 1), quonsetMat, 0.05);
    hangar.add(shell);
    // golfplaat: ribben over de boog
    const ribs = [];
    for (let k = 0; k <= 10; k++) ribs.push(new THREE.TorusGeometry(R + 0.02, 0.05, 4, 20, Math.PI).scale(1, HH / R, 1).rotateY(Math.PI / 2).translate(-LEN / 2 + (k * LEN) / 10, 0, 0));
    hangar.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(ribs), quonsetRibMat));
    // kopgevels (halve ellips), voor met twee schuifdeuren (2 x 4,5 m breed, 4,4 m hoog) en de naam erboven
    [-1, 1].forEach((sd) => {
      const end = createOutlinedMesh(new THREE.CircleGeometry(R, 24, 0, Math.PI).scale(1, HH / R, 1).rotateY(sd * Math.PI / 2), quonsetEndMat, 0.035, false);
      end.position.x = sd * LEN / 2;
      hangar.add(end);
    });
    const door = createOutlinedMesh(new THREE.BoxGeometry(0.16, 4.4, 9.0), darkMat, 0.03, false);
    door.position.set(-LEN / 2 - 0.08, 2.2, 0);
    hangar.add(door);
    const split = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.4, 0.08), hangarWallMat);
    split.position.set(-LEN / 2 - 0.12, 2.2, 0);
    hangar.add(split);
    const hangarTex = logoSignTexture('air', { lines: ['PINEWOOD AIR'], worldW: 6.4, worldH: 1.1, fg: '#d62839', role: 'name' });
    const name = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.1), new THREE.MeshBasicMaterial({ map: hangarTex, transparent: true, ...SIGN_MAT_OPTS }));
    name.position.set(-LEN / 2 - 0.05, 5.0, 0);
    name.rotation.y = -Math.PI / 2;
    hangar.add(name);
    const back = name.clone();
    back.position.x = LEN / 2 + 0.05;
    back.rotation.y = Math.PI / 2;
    hangar.add(back);
    hangar.position.set(10.5, 0.2, -18.0);
    g.add(hangar);
    [[6.5, -18], [10.5, -18], [14.5, -18], [10.5, -22.5], [10.5, -13.5]].forEach(([x, z]) => collide(x, z, 3.2));
  }

  // ---- Stationsgebouwtje uit de jaren 40: wit, afgeronde hoek, blauwe banden, uitkijkterras op het dak ----
  {
    const term = tagMap(new THREE.Group(), 'civic');
    declareScale(term, { kind: 'work', door: 2.4, doorW: 1.6, window: 1.6, ground: 4.2 });
    const TW = 13, TD = 7, TH = 4.2, RR = TD / 2;
    const termMat = makeToonMat(0xf5f7fa);
    const blueMat = makeToonMat(0x2f5d8a);
    box(term, TW - RR, TH, TD, termMat, RR / 2, TH / 2, 0);
    cyl(term, RR, RR, TH, 20, termMat, -TW / 2 + RR, TH / 2, 0);
    // blauwe banden en dakrand rondom (ook om de ronde kop)
    const bands = [[3.3, 0.1], [3.6, 0.1], [TH + 0.15, 0.3]];
    bands.forEach(([y, h]) => {
      box(term, TW - RR + 0.08, h, TD + 0.08, blueMat, RR / 2, y, 0, 0.01);
      cyl(term, RR + 0.04, RR + 0.04, h, 20, blueMat, -TW / 2 + RR, y, 0, 0.01);
    });
    // reling van het uitkijkterras en het trappenhuisje
    // reling langs de dakrand, ook om de ronde kop: palen om de ~0,9 m en een leuning over het hele pad
    const rail = [];
    const yR = TH + 0.3;
    const ri = RR - 0.15, xc = -TW / 2 + RR, xe = TW / 2 - 0.15;
    const path = [[xe, -ri], [xc, -ri]];
    for (let k = 1; k < 16; k++) { const a = -Math.PI / 2 - (k * Math.PI) / 16; path.push([xc + Math.cos(a) * ri, Math.sin(a) * ri]); }
    path.push([xc, ri], [xe, ri], [xe, -ri]);
    let carry = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const [x0, z0] = path[i], [x1, z1] = path[i + 1];
      const len = Math.hypot(x1 - x0, z1 - z0);
      rail.push(new THREE.BoxGeometry(len + 0.06, 0.06, 0.06).rotateY(Math.atan2(-(z1 - z0), x1 - x0)).translate((x0 + x1) / 2, yR + 1.0, (z0 + z1) / 2));
      for (let d = carry; d < len; d += 0.9) {
        const t = d / len;
        rail.push(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 4).translate(x0 + (x1 - x0) * t, yR + 0.5, z0 + (z1 - z0) * t));
        carry = d + 0.9 - len;
      }
    }
    term.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(rail), makeToonMat(0x555a60), 0.008, false));
    box(term, 4.0, 2.4, 2.8, termMat, -2.0, yR + 1.2, -0.6);
    box(term, 4.2, 0.2, 3.0, blueMat, -2.0, yR + 2.5, -0.6);
    windowUnit(term, -2.0, yR + 1.3, 0.8, 3.0, 1.0, { frame: 0x2f5d8a, sill: false, cross: true });
    // voorkant (landzijde, +z): deur met luifel, ramen, naam; achterkant (platform): ramen en een deur
    const fz = TD / 2;
    [-3.4, 3.8].forEach((x) => windowUnit(term, x, 2.0, fz, 1.6, 1.6, { frame: 0x2f5d8a, sill: false, cross: true }));
    const doorPane = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.4), glassMat));
    doorPane.position.set(0.6, 1.2, fz + 0.04);
    term.add(doorPane);
    box(term, 2.0, 2.7, 0.1, blueMat, 0.6, 1.35, fz - 0.01, 0.012);
    box(term, 3.0, 0.15, 1.3, blueMat, 0.6, 2.85, fz + 0.65, 0.012);
    const nameC = document.createElement('canvas');
    nameC.width = 1024; nameC.height = 56; // 7,2 x 0,39 m, tussen de blauwe banden en de dakrand
    const nctx = nameC.getContext('2d');
    nctx.fillStyle = '#2f5d8a';
    fitText(nctx, 'PINEWOOD AIRFIELD', 512, 29, 1000, 52, { maxPx: 50 });
    const nameMesh = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 0.39), new THREE.MeshBasicMaterial({ map: signTexture(nameC), transparent: true, ...SIGN_MAT_OPTS }));
    nameMesh.position.set(0.6, 3.86, fz + 0.03);
    term.add(nameMesh);
    const air = new THREE.Group();
    air.rotation.y = Math.PI;
    term.add(air);
    [-4.0, -1.0, 2.0].forEach((x) => windowUnit(air, x, 2.0, fz, 1.6, 1.6, { frame: 0x2f5d8a, sill: false, cross: true }));
    box(air, 1.8, 2.5, 0.1, blueMat, 4.6, 1.25, fz + 0.02, 0.012);
    term.position.set(10.5, 0.2, -4.6);
    g.add(term);
    [[5.5, -4.6], [10, -4.6], [14.5, -4.6]].forEach(([x, z]) => collide(x, z, 3.6));
  }

  // ---- Baken (groen-wit) op een vakwerkmast achter de hangar ----
  {
    const MX = 16.6, MZ = -27.5, MH = 11;
    const parts = [];
    const legs = [0, 1, 2].map((k) => (k * Math.PI * 2) / 3);
    const at = (a, t) => [Math.cos(a) * (0.7 - 0.4 * t), Math.sin(a) * (0.7 - 0.4 * t)];
    const bar = (p0, p1, r) => {
      const a = new THREE.Vector3(...p0), b = new THREE.Vector3(...p1);
      const geo = new THREE.CylinderGeometry(r, r, a.distanceTo(b), 5);
      geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
      geo.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      parts.push(geo);
    };
    for (let st = 0; st < 7; st++) {
      const t0 = st / 7, t1 = (st + 1) / 7;
      legs.forEach((a, i) => {
        const [x0, z0] = at(a, t0), [x1, z1] = at(a, t1), [x2, z2] = at(legs[(i + 1) % 3], t1);
        bar([x0, t0 * MH, z0], [x1, t1 * MH, z1], 0.05);
        bar([x0, t0 * MH, z0], [x2, t1 * MH, z2], 0.022);
      });
    }
    const mast = createOutlinedMesh(BufferGeometryUtils.mergeGeometries(parts), makeToonMat(0x9aa3ad), 0.01, false);
    mast.position.set(MX, 0.2, MZ);
    g.add(mast);
    const plat = createOutlinedMesh(new THREE.CylinderGeometry(0.6, 0.6, 0.15, 10), darkMat, 0.012, false);
    plat.position.set(MX, MH + 0.28, MZ);
    g.add(plat);
    const lampG = new THREE.Group();
    lampG.add(createOutlinedMesh(new THREE.CylinderGeometry(0.32, 0.32, 0.5, 12, 1, false, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0x3cbf6a }), 0.012, false));
    lampG.add(createOutlinedMesh(new THREE.CylinderGeometry(0.32, 0.32, 0.5, 12, 1, false, Math.PI, Math.PI), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0.012, false));
    lampG.position.set(MX, MH + 0.6, MZ);
    g.add(lampG);
    beaconLamp = lampG;
    markDynamic(lampG);
    collide(MX, MZ, 0.9);
  }

  // ---- Landbouwvlieger PINEWOOD AG AIR: stalen loods met blauw lessenaarsdak, twee tanks, geel spuitvliegtuig ----
  {
    const shed = tagMap(new THREE.Group(), 'industry');
    declareScale(shed, { kind: 'hall', door: 4.4, doorW: 5.0, window: 1.4 });
    const SW = 10, SD = 8, SH0 = 5.2, SH1 = 6.3;
    const steel = makeToonMat(0xc9ced3);
    const steelDS = makeToonMat(0xc9ced3, { unique: true });
    steelDS.side = THREE.DoubleSide;
    box(shed, SW, SH0, SD, steel, 0, SH0 / 2, 0);
    // lessenaarsdak (hoog aan de achterkant)
    const roofGeo = new THREE.BoxGeometry(SW + 0.6, 0.25, SD + 0.8);
    const roofMesh = createOutlinedMesh(roofGeo, agRoofMat, 0.03, false);
    roofMesh.rotation.x = -Math.atan2(SH1 - SH0, SD);
    roofMesh.position.set(0, (SH0 + SH1) / 2 + 0.1, 0);
    shed.add(roofMesh);
    const gable = new THREE.Shape();
    gable.moveTo(-SD / 2, 0); gable.lineTo(SD / 2, 0); gable.lineTo(SD / 2, SH1 - SH0); gable.lineTo(-SD / 2, 0);
    [-1, 1].forEach((sd) => {
      const tri = createOutlinedMesh(new THREE.ShapeGeometry(gable), steelDS, 0.02, false);
      tri.rotation.y = -Math.PI / 2;
      tri.position.set(sd * SW / 2, SH0, 0);
      shed.add(tri);
    });
    // golfplaat-naden
    const seams = [];
    for (let x = -SW / 2 + 0.5; x < SW / 2; x += 0.5) seams.push(new THREE.BoxGeometry(0.04, SH0, 0.04).translate(x, SH0 / 2, SD / 2 + 0.03));
    shed.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(seams), makeToonMat(0xaeb4ba)));
    // grote deur en een loopdeur aan de voorkant (naar het platform: -z)
    const front = new THREE.Group();
    front.rotation.y = Math.PI;
    shed.add(front);
    box(front, 6.0, 4.4, 0.12, darkMat, -1.2, 2.2, SD / 2 + 0.04, 0.02);
    box(front, 1.1, 2.3, 0.1, makeToonMat(0x2f5d8a), 3.4, 1.15, SD / 2 + 0.04, 0.012);
    const agTexC = document.createElement('canvas');
    agTexC.width = 1024; agTexC.height = 100; // 6,4 x 0,62 m
    const actx = agTexC.getContext('2d');
    actx.fillStyle = '#2f5d8a';
    fitText(actx, 'PINEWOOD AG AIR', 512, 52, 1000, 88, { maxPx: 84 });
    const agName = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 0.62), new THREE.MeshBasicMaterial({ map: signTexture(agTexC), transparent: true, ...SIGN_MAT_OPTS }));
    agName.position.set(0, 4.8, SD / 2 + 0.1);
    front.add(agName);
    const agName2 = agName.clone();
    agName2.position.set(0, 4.8, SD / 2 + 0.06);
    const roadSide = new THREE.Group();
    roadSide.rotation.y = Math.PI / 2; // rechter zijwand: na het draaien van de loods de kant van de weg
    shed.add(roadSide);
    agName2.position.set(0, 4.8, SW / 2 + 0.06);
    roadSide.add(agName2);
    shed.rotation.y = -Math.PI / 2; // deur naar +x (platform en baan)
    shed.position.set(-27.0, 0.2, -6.0);
    g.add(shed);
    [[-27, -8.6], [-27, -3.4]].forEach(([x, z]) => collide(x, z, 3.6));
    // twee staande tanks naast de loods
    [[-29.6, 1.6], [-27.0, 1.6]].forEach(([x, z]) => {
      cyl(g, 1.0, 1.0, 2.6, 14, whiteMat, x, 0.2 + 1.3, z);
      cyl(g, 0.6, 1.0, 0.25, 14, whiteMat, x, 0.2 + 2.72, z, 0.012);
      collide(x, z, 1.1);
    });
    // het gele spuitvliegtuig staat voor de loods en is bestuurbaar (zie createAgPlane en CRAFTS onderaan)
  }

  // Windzak
  const pole = createOutlinedMesh(new THREE.CylinderGeometry(0.06, 0.08, 5, 6), whiteMat, 0.015, false);
  pole.position.set(-15, 2.5, -12);
  g.add(pole);
  windsock = new THREE.Group();
  markDynamic(windsock); // draait/beweegt (zie core/static.js)
  for (let k = 0; k < 4; k++) {
    const seg = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.45 - k * 0.08, 0.37 - k * 0.08, 0.7, 10, 1, true), k % 2 ? whiteMat : orangeMat), 0.027);
    seg.material = seg.material.clone(); // eigen exemplaar: gedeelde materialen niet aanpassen
    seg.material.side = THREE.DoubleSide;
    seg.rotation.z = Math.PI / 2;
    seg.position.x = 0.4 + k * 0.7;
    windsock.add(seg);
  }
  windsock.position.set(-15, 4.8, -12);
  g.add(windsock);
  collide(-15, -12, 0.3);

  // Bord bij de inrit
  const tx = lot.x - lot.roadX;
  const tz = lot.z - lot.roadZ;
  const tl = Math.hypot(tx, tz) || 1;
  // aan de kant van de inrit waar het stationsgebouwtje niet voor het bord staat
  const sx = lot.roadX - c * 6 + (tx / tl) * 3.5;
  const sz = lot.roadZ + s * 6 + (tz / tl) * 3.5;
  createRoadSign(sx, sz, getTerrainHeight(sx, sz), lot.yaw, ['AIRFIELD', 'Scenic flights'], 'attraction');

  // Bos langs beide lange zijden van het vliegveld: natuurlijke bosvlakken met open plekken en een grillige
  // rand (10 tot 18 m van de baan), het eind van de baan blijft vrij om aan te vliegen
  const runwayDist = (x, z) => Math.min(...lot.flatBoxes.map((b) => lotBoxDist(lot, x, z, b)));
  const blocked = (x, z) => {
    if (runwayDist(x, z) < 10 + 8 * (0.5 + 0.5 * Math.sin(x * 0.11 + 1.7) * Math.cos(z * 0.09 - 0.6))) return true;
    const [lx, lz] = lotLocal(lot, x, z);
    if (lz < -125 && Math.abs(lx + 6) < 30) return true; // aanvliegroute
    return ruralLots.some((o) => o !== lot && o.flatBox && lotBoxDist(o, x, z, o.flatBox) < edgeWobble(x, z, o.type === 'school' || o.type === 'police' ? 3 : 6));
  };
  [[-42, -40, 36, 21], [-40, -98, 36, 22], [32, -42, 34, 23], [32, -100, 34, 24]].forEach(([lx, lz, r, seed]) => {
    const w = toWorld(lx, lz);
    plantForestPatch({ cx: w.x, cz: w.z, r, seed, coverage: 0.58, coreGap: 3.0, edgeGap: 5.0, blocked, edgeDist: (x, z) => runwayDist(x, z) - 14, edgeWidth: 10 });
  });
}
buildAirfield();

// =========================================================
// HET VLIEGTUIGJE
// =========================================================
// zijprofiel [[z, y], ...] uittrekken over de breedte (x), met afgeronde randen (zoals bij de auto's)
function planeProfile(points, width, bevel = 0.08) {
  const shape = new THREE.Shape();
  points.forEach(([z, y], i) => (i ? shape.lineTo(z, y) : shape.moveTo(z, y)));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, width - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate((width - bevel * 2) * 0.5, 0, 0);
  return geo;
}
function planeText(text, { w = 512, h = 128, fg = '#d62839', font = 80 } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = fg;
  fitText(ctx, text, w / 2, h / 2, w, h, { maxPx: font, role: 'vehicle' });
  return signTexture(c);
}

function createPlane() {
  // Klein hoogdekker-vliegtuigje in het Pinewood-ontwerp: romp met ronde motorneus, glazen cabine met dak,
  // taps toelopende staart, vleugel met profiel, gezwenkt richtingsroer, wielkappen, navigatielichten en opschriften
  const g = new THREE.Group();
  const bodyMat = makeToonMat(0xf8f6f0);
  const redMat = makeToonMat(0xd62839);
  const cabinGlass = makeToonMat(0x3a5a78);
  const chrome = makeToonMat(0xc8ccd2);
  const yellow = makeToonMat(0xf4c430);
  const W = 1.16;
  // romp tot achter de cabine
  g.add(createOutlinedMesh(planeProfile([[2.55, -0.3], [2.72, 0.05], [2.6, 0.5], [1.55, 0.72], [-1.3, 0.76], [-1.35, -0.32], [0.4, -0.42], [2.0, -0.38]], W, 0.1), bodyMat, 0.045));
  // rode motorkap voorop
  g.add(createOutlinedMesh(planeProfile([[2.95, -0.18], [3.02, 0.12], [2.9, 0.45], [2.45, 0.56], [2.45, -0.34], [2.8, -0.32]], W + 0.04, 0.12), redMat, 0.04));
  // glazen cabine met wit dak, stijlen ertussen
  g.add(createOutlinedMesh(planeProfile([[1.6, 0.7], [0.95, 1.2], [-0.75, 1.22], [-1.2, 0.74]], W - 0.06, 0.07), cabinGlass, 0.04));
  g.add(createOutlinedMesh(planeProfile([[1.0, 1.18], [-0.8, 1.2], [-0.82, 1.3], [0.95, 1.28]], W - 0.02, 0.05), bodyMat, 0.03));
  [[1.25, -0.6], [0.15, 0], [-0.95, 0.5]].forEach(([z, tilt]) => {
    [-1, 1].forEach((sd) => {
      const p = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.52, 0.14), bodyMat), 0.014);
      p.position.set(sd * (W / 2 - 0.02), 0.96, z);
      p.rotation.x = tilt;
      g.add(p);
    });
  });
  // taps toelopende staart (achthoekig, iets platter dan hoog)
  const tail = createOutlinedMesh(new THREE.CylinderGeometry(0.2, 0.58, 3.2, 8), bodyMat, 0.035);
  tail.rotation.x = Math.PI / 2;
  tail.scale.set(1, 1, 1.12);
  tail.position.set(0, 0.32, -2.9);
  g.add(tail);
  // rode sierstrepen langs de romp en een deur met handgreep
  [-1, 1].forEach((sd) => {
    const cheat = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 3.9), redMat);
    cheat.position.set(sd * (W / 2 + 0.02), 0.22, 0.6);
    g.add(cheat);
    const cheat2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 3.9), redMat);
    cheat2.position.set(sd * (W / 2 + 0.02), 0.06, 0.6);
    g.add(cheat2);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.85, 0.03), darkMat);
    door.position.set(sd * (W / 2 + 0.015), 0.5, -0.95);
    g.add(door);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.14), chrome);
    handle.position.set(sd * (W / 2 + 0.025), 0.5, -0.75);
    g.add(handle);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.38), new THREE.MeshBasicMaterial({ map: logoSignTexture('air', { lines: ['PINEWOOD', 'AIR'], worldW: 1.6, worldH: 0.38, fg: '#d62839', role: 'vehicle' }), transparent: true, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    label.rotation.y = sd * Math.PI / 2;
    label.position.set(sd * (W / 2 + 0.03), -0.2, 0.9); // onder de rode strepen (0,04-0,28 m)
    g.add(label);
  });
  // hoge vleugel met profiel en rode tippen; navigatielichten (links rood, rechts groen)
  const wing = createOutlinedMesh(planeProfile([[1.12, 0.0], [0.9, 0.09], [0.15, 0.11], [-0.28, 0.03], [-0.28, -0.02], [0.9, -0.04]], 9.4, 0.04), bodyMat, 0.04);
  wing.position.set(0, 1.28, 0.25);
  g.add(wing);
  [-1, 1].forEach((sd) => {
    const tip = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.13, 1.4), redMat), 0.022);
    tip.position.set(sd * 4.36, 1.32, 0.67);
    g.add(tip);
    // navigatielichten: links (voor de piloot, +x) rood, rechts groen
    const nav = addOutline(new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), new THREE.MeshBasicMaterial({ color: sd > 0 ? 0xff3030 : 0x30e070 })), 0.01);
    nav.position.set(sd * 4.8, 1.32, 1.0); // op het uiteinde van de vleugeltip
    g.add(nav);
    // vleugelstijl van de romp naar de vleugel
    // van de onderkant van de romp (x 0,58, y 0) schuin omhoog naar de vleugel (x 2,4, y 1,28)
    const strut = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.23, 5), darkMat), 0.016);
    strut.position.set(sd * 1.49, 0.64, 0.55);
    strut.rotation.z = -sd * 0.958;
    g.add(strut);
  });
  // richtingsroer (gezwenkt) met een rood flitslicht, hoogteroer met profiel
  const fin = createOutlinedMesh(planeProfile([[-3.55, 0.45], [-4.5, 0.45], [-4.62, 1.75], [-4.2, 1.78]], 0.12, 0.03), redMat, 0.03);
  g.add(fin);
  [-1, 1].forEach((sd) => {
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff3030 }));
  beacon.position.set(0, 1.82, -4.42);
  g.add(beacon);
  // wit achterlicht helemaal achteraan de staart
  const tailLight = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  tailLight.position.set(0, 0.36, -4.52);
  g.add(tailLight);
  const stab = createOutlinedMesh(planeProfile([[-3.65, 0.5], [-3.8, 0.56], [-4.4, 0.56], [-4.55, 0.5]], 3.1, 0.03), bodyMat, 0.03);
  g.add(stab);
  [-1, 1].forEach((sd) => {
    const stabTip = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.08, 0.85), redMat), 0.017);
    stabTip.position.set(sd * 1.38, 0.53, -4.1);
    g.add(stabTip);
  });
  // propeller met gele tippen, spinner, uitlaatjes en een landingslicht
  const prop = new THREE.Group();
  prop.position.set(0, 0.12, 3.12);
  [0, Math.PI].forEach((rot) => {
    const arm = new THREE.Group();
    arm.rotation.z = rot;
    const blade = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.95, 0.05), darkMat), 0.014);
    blade.position.y = 0.5;
    blade.rotation.y = 0.25;
    arm.add(blade);
    const bladeTip = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.06), yellow), 0.011);
    bladeTip.position.y = 0.92;
    bladeTip.rotation.y = 0.25;
    arm.add(bladeTip);
    prop.add(arm);
  });
  const spinner = createOutlinedMesh(new THREE.ConeGeometry(0.2, 0.42, 10), redMat, 0.02, false);
  spinner.rotation.x = Math.PI / 2;
  spinner.position.z = 0.12;
  prop.add(spinner);
  // vage schijf van de draaiende propeller (zichtbaar zodra hij snel draait)
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.0, 24), new THREE.MeshBasicMaterial({ color: 0x2b2b2b, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
  disc.position.z = 0.03;
  disc.visible = false;
  prop.add(disc);
  g.add(prop);
  g.userData.prop = prop;
  g.userData.propDisc = disc;
  [-0.35, 0.35].forEach((x) => {
    const ex = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.25, 6), chrome), 0.012);
    ex.rotation.x = Math.PI / 2;
    ex.position.set(x, -0.36, 2.55);
    g.add(ex);
  });
  const landingLight = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 10), new THREE.MeshBasicMaterial({ color: 0xfff3b0 }));
  landingLight.rotation.x = Math.PI / 2;
  landingLight.position.set(3.6, 1.28, 1.38); // landingslicht in de voorrand van de linkervleugel (voor de piloot)
  g.add(landingLight);
  // landingsgestel: hoofdwielen met wielkappen, neuswiel op een poot
  // De stang van elk wiel zit vast aan de onderkant van de romp (romp: x ±0,58, onderkant y -0,42) en loopt
  // schuin naar buiten tot in de wielkap; de neuspoot loopt recht omhoog de motorkap in.
  [[-0.9, 0.6], [0.9, 0.6], [0, 2.1]].forEach(([wx, wz], i) => {
    const top = i < 2 ? { x: Math.sign(wx) * 0.4, y: -0.3 } : { x: 0, y: -0.25 };
    const bot = { x: wx, y: i < 2 ? -0.7 : -0.85 };
    const dx = top.x - bot.x;
    const dy = top.y - bot.y;
    const len = Math.hypot(dx, dy);
    const leg = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.1, len, 0.16), darkMat), 0.014);
    leg.position.set((top.x + bot.x) / 2, (top.y + bot.y) / 2, wz);
    leg.rotation.z = -Math.atan2(dx, dy);
    g.add(leg);
    const wheel = createOutlinedMesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 12), darkMat, 0.02, false);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, -0.85, wz);
    g.add(wheel);
    if (i < 2) {
      const spat = createOutlinedMesh(new THREE.CapsuleGeometry(0.2, 0.55, 4, 8), redMat, 0.02, false);
      spat.rotation.x = Math.PI / 2;
      spat.scale.set(0.75, 1, 1);
      spat.position.set(wx, -0.72, wz);
      g.add(spat);
    }
  });
  return g;
}

// Geel spuitvliegtuig van PINEWOOD AG AIR (laagdekker met staartwiel, zoals een echte sproeivlieger): lange
// motorkap met uitlaten, de sproeitank (hopper) voor de cabine, een hoge glazen cabine met draadsnijder, lage vleugel
// met V-stelling, sproeiboom met sproeiers langs de achterrand, windmolenpompje onder de romp, grote banden, blauwe
// bies in de kleur van AG AIR. Neus naar +z. Het model staat in 'body' met de hoofdwielen op y = 0; body hangt
// AG_GEAR_H onder het midden en kantelt op de grond met de staart omlaag (staartwiel).
const AG_GEAR_H = 1.35;
const AG_TAIL_TILT = 0.12;
function createAgPlane() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = -AG_GEAR_H;
  g.add(body);
  const yellow = makeToonMat(0xf2c14e);
  const blue = makeToonMat(0x2f5d8a);
  const grey = makeToonMat(0x3a3f45);
  const chrome = makeToonMat(0xc8ccd2);
  const W = 1.1;
  // romp: van de motor (z 2,3) tot de staart (z -5,2), bovenlangs hoger bij de hopper
  body.add(createOutlinedMesh(planeProfile([[2.3, 0.85], [2.35, 1.95], [0.4, 2.05], [-1.7, 1.92], [-4.9, 1.78], [-5.25, 1.55], [-5.0, 1.3], [-1.7, 0.78], [0.4, 0.68], [1.6, 0.7]], W, 0.1), yellow, 0.045));
  // blauwe bies langs de romp en een donkere strook onder de cabine
  [-1, 1].forEach((sd) => {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 6.6), blue);
    stripe.position.set(sd * (W / 2 + 0.02), 1.32, -1.5);
    stripe.rotation.x = 0.03;
    body.add(stripe);
    const stripe2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 6.6), blue);
    stripe2.position.set(sd * (W / 2 + 0.02), 1.12, -1.5);
    stripe2.rotation.x = 0.03;
    body.add(stripe2);
    // instaptrede en handgreep links en rechts van de cabine
    const step = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.04, 0.2), grey), 0.01);
    step.position.set(sd * (W / 2 + 0.14), 0.72, -0.9);
    body.add(step);
  });
  // motorkap (lange turbine-neus): sluit achter vlak aan op de romp en loopt taps toe naar de spinner
  // (achtkant, zoals de staart van het witte vliegtuigje), luchtinlaat onder de spinner
  const cowl = createOutlinedMesh(new THREE.CylinderGeometry(0.33, 0.6, 2.2, 8).rotateY(Math.PI / 8).rotateX(Math.PI / 2), yellow, 0.035, false);
  cowl.scale.set(1, 1.0, 1);
  cowl.position.set(0, 1.4, 3.4);
  body.add(cowl);
  const intake = createOutlinedMesh(new THREE.BoxGeometry(0.4, 0.16, 0.5), grey, 0.012, false);
  intake.position.set(0, 1.08, 4.1);
  intake.rotation.x = -0.12;
  body.add(intake);
  [-1, 1].forEach((sd) => {
    const ex = createOutlinedMesh(new THREE.CylinderGeometry(0.11, 0.13, 0.45, 8).rotateZ(Math.PI / 2), grey, 0.015, false);
    ex.position.set(sd * 0.62, 1.42, 2.55);
    ex.rotation.y = sd * 0.35;
    body.add(ex);
    // naden van de motorkap
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.6, 0.04), grey);
    seam.position.set(sd * 0.52, 1.4, 2.9);
    body.add(seam);
  });
  // hopper (sproeitank) voor de cabine: bolle bovenkant met een ronde vuldeksel
  const hopper = createOutlinedMesh(planeProfile([[2.2, 1.9], [2.0, 2.22], [0.55, 2.24], [0.4, 1.98]], W - 0.12, 0.08), yellow, 0.03);
  body.add(hopper);
  const lid = createOutlinedMesh(new THREE.CylinderGeometry(0.26, 0.26, 0.08, 12), grey, 0.012, false);
  lid.position.set(0, 2.3, 1.3);
  body.add(lid);
  // hoge cabine: glas met stijlen en een geel dak
  body.add(createOutlinedMesh(planeProfile([[0.45, 2.0], [-0.1, 2.62], [-1.35, 2.68], [-1.8, 1.92]], W - 0.18, 0.06), glassMat, 0.035));
  body.add(createOutlinedMesh(planeProfile([[-0.15, 2.6], [-1.35, 2.66], [-1.37, 2.76], [-0.12, 2.7]], W - 0.14, 0.04), yellow, 0.025));
  [[0.15, -0.85], [-0.75, 0], [-1.55, 0.6]].forEach(([z, tilt]) => [-1, 1].forEach((sd) => {
    const p = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.66, 0.09), yellow), 0.012);
    p.position.set(sd * (W / 2 - 0.1), 2.3, z);
    p.rotation.x = tilt;
    body.add(p);
  }));
  // draadsnijder voor de voorruit en de kabel van het cabinedak naar de staart
  const cutter = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 0.06), grey), 0.01);
  cutter.position.set(0, 2.45, 0.55);
  cutter.rotation.x = 0.35;
  body.add(cutter);
  {
    const a = new THREE.Vector3(0, 2.76, -1.3);
    const b = new THREE.Vector3(0, 3.35, -5.1);
    const len = a.distanceTo(b);
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, len, 4), grey);
    wire.position.copy(a).add(b).multiplyScalar(0.5);
    wire.rotation.x = Math.atan2(b.z - a.z, b.y - a.y);
    body.add(wire);
  }
  // lage vleugel in twee helften met V-stelling, blauwe tippen, rolroeren en kleppen, navigatielichten
  const airfoil = [[1.95, 0.0], [1.7, 0.12], [0.7, 0.17], [-0.25, 0.06], [-0.25, 0.0], [1.7, -0.05]];
  [-1, 1].forEach((sd) => {
    const half = new THREE.Group();
    half.position.set(sd * 0.45, 0.78, 0);
    half.rotation.z = sd * 0.06;
    body.add(half);
    const w = createOutlinedMesh(planeProfile(airfoil, 6.1, 0.04), yellow, 0.04);
    w.position.x = sd * 3.05;
    half.add(w);
    const tip = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.15, 1.9), blue), 0.02);
    tip.position.set(sd * 5.9, 0.08, 0.85);
    half.add(tip);
    // naad van rolroer (buiten) en klep (binnen) langs de achterrand
    const hinge = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.03, 0.04), grey);
    hinge.position.set(sd * 3.0, 0.11, 0.25);
    half.add(hinge);
    const split = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.5), grey);
    split.position.set(sd * 3.4, 0.11, 0.0);
    half.add(split);
    const nav = addOutline(new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), new THREE.MeshBasicMaterial({ color: sd > 0 ? 0xff3030 : 0x30e070 })), 0.01);
    nav.position.set(sd * 6.22, 0.08, 1.2);
    half.add(nav);
    // sproeiboom onder de achterrand met sproeiers
    const boomGeos = [new THREE.CylinderGeometry(0.035, 0.035, 5.6, 6).rotateZ(Math.PI / 2).translate(sd * 3.05, -0.12, -0.15)];
    for (let k = 0; k < 10; k++) boomGeos.push(new THREE.BoxGeometry(0.05, 0.12, 0.05).translate(sd * (0.6 + k * 0.55), -0.19, -0.15));
    half.add(addOutline(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(boomGeos), grey), 0.008));
  });
  // windmolenpompje onder de romp (drijft de sproeipomp aan)
  {
    const pump = createOutlinedMesh(new THREE.CylinderGeometry(0.16, 0.16, 0.4, 8).rotateX(Math.PI / 2), grey, 0.012, false);
    pump.position.set(0, 0.5, 0.9);
    body.add(pump);
    const fan = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.03), grey), 0.008);
    fan.position.set(0, 0.5, 1.12);
    body.add(fan);
  }
  // hoofdwielen: verende stalen poten van de romp schuin naar buiten, grote banden
  [-1, 1].forEach((sd) => {
    const top = { x: sd * 0.4, y: 0.78 };
    const bot = { x: sd * 1.5, y: 0.42 };
    const dx = top.x - bot.x, dy = top.y - bot.y;
    const leg = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.1, Math.hypot(dx, dy), 0.2), grey), 0.014);
    leg.position.set((top.x + bot.x) / 2, (top.y + bot.y) / 2, 0.1);
    leg.rotation.z = -Math.atan2(dx, dy);
    body.add(leg);
    const tire = createOutlinedMesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 14).rotateZ(Math.PI / 2), darkMat, 0.02, false);
    tire.position.set(sd * 1.6, 0.42, 0.1);
    body.add(tire);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.32, 10).rotateZ(Math.PI / 2), chrome);
    hub.position.set(sd * 1.6, 0.42, 0.1);
    body.add(hub);
  });
  // staartwiel (hoger in het model: op de grond kantelt het toestel met de staart omlaag)
  {
    const ty = 5.0 * Math.sin(AG_TAIL_TILT);
    const legH = 1.35 - (ty + 0.16); // van de onderkant van de staart tot de as van het staartwiel
    const tLeg = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.07, legH, 0.07), grey), 0.01);
    tLeg.position.set(0, (1.35 + ty + 0.16) / 2, -4.9);
    body.add(tLeg);
    const tw = createOutlinedMesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 10).rotateZ(Math.PI / 2), darkMat, 0.01, false);
    tw.position.set(0, ty + 0.16, -4.95);
    body.add(tw);
  }
  // staart: hoog richtingsroer met blauwe band en flitslicht, hoogteroer met schoren
  body.add(createOutlinedMesh(planeProfile([[-3.9, 1.85], [-4.95, 3.35], [-5.5, 3.4], [-5.45, 1.6]], 0.12, 0.03), yellow, 0.03));
  body.add(createOutlinedMesh(planeProfile([[-4.68, 2.95], [-4.98, 3.37], [-5.5, 3.42], [-5.48, 2.95]], 0.15, 0.02), blue, 0.02));
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff3030 }));
  beacon.position.set(0, 3.47, -5.2);
  body.add(beacon);
  body.add(createOutlinedMesh(planeProfile([[-4.55, 1.62], [-4.7, 1.7], [-5.35, 1.7], [-5.5, 1.62]], 4.6, 0.03), yellow, 0.03));
  [-1, 1].forEach((sd) => {
    const stabTip = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.09, 0.9), blue), 0.015);
    stabTip.position.set(sd * 2.15, 1.66, -5.05);
    body.add(stabTip);
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.45, 4), grey);
    brace.position.set(sd * 0.7, 2.05, -5.0);
    brace.rotation.z = -sd * 1.0;
    body.add(brace);
  });
  // drieblads propeller met spinner en een vage schijf als hij snel draait
  const prop = new THREE.Group();
  prop.position.set(0, 1.4, 4.52);
  for (let k = 0; k < 3; k++) {
    const arm = new THREE.Group();
    arm.rotation.z = (k * Math.PI * 2) / 3;
    const blade = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.17, 1.15, 0.05), darkMat), 0.014);
    blade.position.y = 0.62;
    blade.rotation.y = 0.3;
    arm.add(blade);
    const bladeTip = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.06), yellow), 0.011);
    bladeTip.position.y = 1.13;
    bladeTip.rotation.y = 0.3;
    arm.add(bladeTip);
    prop.add(arm);
  }
  const spinner = createOutlinedMesh(new THREE.ConeGeometry(0.3, 0.55, 12), yellow, 0.02, false);
  spinner.rotation.x = Math.PI / 2;
  spinner.position.z = 0.22;
  prop.add(spinner);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.22, 24), new THREE.MeshBasicMaterial({ color: 0x2b2b2b, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
  disc.position.z = 0.03;
  disc.visible = false;
  prop.add(disc);
  body.add(prop);
  g.userData.prop = prop;
  g.userData.propDisc = disc;
  g.userData.body = body;
  return g;
}

// Twee bestuurbare toestellen: het witte vliegtuigje (rondvluchten) en het spuitvliegtuig van AG AIR. Er vliegt er
// één tegelijk; 'flight' is de toestand van het toestel waar je in zit (of het laatst in zat). Een toestel dat
// stilstaat waar je het neerzette is voor auto's een obstakel (hardColliders), het actieve toestel niet (dat
// regelt impacts.js).
const CRAFTS = [
  { obj: createPlane(), gearH: 1.13, maxSpeed: 58, name: 'Plane', park: { lx: -6, lz: -8, yawOff: Math.PI } },
  { obj: createAgPlane(), gearH: AG_GEAR_H, maxSpeed: 52, name: 'Crop duster', tailTilt: AG_TAIL_TILT, park: { lx: -18, lz: -6, yawOff: Math.PI } }
];
let current = CRAFTS[0];
let plane = current.obj;
export let planeObject = plane;
export const planeObjects = CRAFTS.map((c) => c.obj);
export function planeGearH() { return current.gearH; }
// zit je in het spuitvliegtuig? (sproei-minigame, crop-dusting.js)
export function isCropDusterActive() { return current === CRAFTS[1]; }
// bijvulplek voor de sproeitank: het platform voor de loods van AG AIR
export function agRefillSpot() {
  const w = toWorld(CRAFTS[1].park.lx, CRAFTS[1].park.lz);
  return { x: w.x, z: w.z, r: 14 };
}
// Het vliegtuig als obstakel voor voertuigen: alleen als het op of vlak boven de grond is
export const PLANE_BODY_R = 3.0;
// hoogte van de wielen boven de grond of het water
export function planeAltitude() {
  return Math.max(0, flight.y - current.gearH - Math.max(getTerrainHeight(flight.x, flight.z), WATER_LEVEL));
}
export function planeOnGroundLevel() {
  if (!lot || flight.crashTimer > 0) return false;
  return flight.y - current.gearH - Math.max(getTerrainHeight(flight.x, flight.z), WATER_LEVEL) < 2.2;
}
CRAFTS.forEach((c) => {
  scene.add(c.obj);
  markDynamic(c.obj); // beweegt (zie core/static.js)
  // botsrand voor auto's zolang het toestel stilstaat en niet het actieve is (romp en beide vleugels)
  c.cols = [{ x: 1e6, z: 1e6, r: 2.0 }, { x: 1e6, z: 1e6, r: 1.2 }, { x: 1e6, z: 1e6, r: 1.2 }];
  c.cols.forEach((col) => hardColliders.push(col));
  c.state = null;
});

export const flight = {
  active: false,
  x: 0, y: 0, z: 0,
  heading: 0, pitch: 0, roll: 0,
  speed: 0, throttle: 0, vy: 0,
  airborne: false,
  crashTimer: 0
};
const input = { up: false, down: false, left: false, right: false, climb: false, dive: false, brake: false };
export const flightInput = input; // alleen lezen (sproeien met Space in de lucht)

function parkPlane() {
  const w = toWorld(current.park.lx, current.park.lz);
  flight.x = w.x;
  flight.z = w.z;
  flight.y = groundY + 0.2 + current.gearH;
  flight.heading = runwayYaw - Math.PI + current.park.yawOff;
  flight.pitch = 0;
  flight.roll = 0;
  flight.speed = 0;
  flight.throttle = 0;
  flight.vy = 0;
  flight.airborne = false;
  applyPlaneTransform();
}

function applyPlaneTransform() {
  plane.position.set(flight.x, flight.y, flight.z);
  plane.rotation.order = 'YXZ';
  plane.rotation.set(-flight.pitch, flight.heading, -flight.roll);
  // staartwielkist: op de grond met de staart omlaag, in de lucht recht
  if (current.tailTilt) plane.userData.body.rotation.x = flight.airborne ? 0 : -current.tailTilt;
}
// een stilstaand toestel (niet het actieve) als obstakel neerzetten, langs zijn vleugels
function placeCraftColliders(c, st) {
  const rx = Math.cos(st.heading), rz = -Math.sin(st.heading);
  [0, 3.6, -3.6].forEach((off, i) => { c.cols[i].x = st.x + rx * off; c.cols[i].z = st.z + rz * off; });
}
function hideCraftColliders(c) { c.cols.forEach((col) => { col.x = 1e6; col.z = 1e6; }); }
if (lot) {
  // eerst het spuitvliegtuig op zijn plek voor de loods, dan het witte vliegtuigje als actief toestel
  for (let i = CRAFTS.length - 1; i >= 0; i--) {
    current = CRAFTS[i];
    plane = current.obj;
    parkPlane();
    current.state = { ...flight };
    if (i > 0) placeCraftColliders(current, flight);
  }
  planeObject = plane;
}

// Bij welk toestel staat de speler (binnen 7 m)? Het actieve toestel kijkt naar flight, de andere naar hun eigen stand.
let nearCraft = null;
export function planeIsNear(px, pz) {
  nearCraft = null;
  if (flight.active || flight.crashTimer > 0) return false;
  for (const c of CRAFTS) {
    const st = c === current ? flight : c.state;
    if (st && Math.hypot(px - st.x, pz - st.z) < 7) { nearCraft = c; return true; }
  }
  return false;
}
export function nearPlaneName() { return nearCraft ? nearCraft.name : 'Plane'; }
function switchToCraft(c) {
  if (c === current) return;
  current.state = { ...flight, active: false };
  placeCraftColliders(current, flight);
  current = c;
  plane = c.obj;
  planeObject = plane;
  Object.assign(flight, c.state);
  hideCraftColliders(c);
  applyPlaneTransform();
}

export function canExitPlane() {
  return flight.active && !flight.airborne && flight.speed < 3;
}

export function enterPlane() {
  if (nearCraft) switchToCraft(nearCraft);
  flight.active = true;
  Object.keys(input).forEach((k) => { input[k] = false; });
  showToast(`${current.name}: W/S throttle · A/D steer · ↑ climb · ↓ dive · F get out · To land: S to slow down and glide in, Space to brake`);
}

// Geeft een plek naast het vliegtuig terug om de auto neer te zetten
export function exitPlane() {
  flight.active = false;
  flight.throttle = 0;
  const rx = Math.cos(flight.heading);
  const rz = -Math.sin(flight.heading);
  return { x: flight.x + rx * 5, z: flight.z + rz * 5, angle: flight.heading };
}

const FLIGHT_KEYS = {
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
  ArrowUp: 'climb', ArrowDown: 'dive', ArrowLeft: 'left', ArrowRight: 'right', Space: 'brake'
};
export function setFlightKey(code, down) {
  const k = FLIGHT_KEYS[code];
  if (!k) return false;
  input[k] = down;
  return true;
}

const tmpPos = new THREE.Vector3();
export function crashPlane(reason) {
  crash(reason);
}
// tegen een voertuig aan taxiën: het vliegtuig wordt eruit geduwd en staat stil
export function stopPlaneAgainst(px, pz, stop = true) {
  flight.x += px;
  flight.z += pz;
  if (stop) {
    flight.speed = 0;
    flight.throttle = Math.min(flight.throttle, 0.1);
  }
  applyPlaneTransform();
}
function crash(reason) {
  flight.crashTimer = 2.2;
  flight.speed = 0;
  flight.throttle = 0;
  for (let k = 0; k < 14; k++) {
    tmpPos.set(flight.x + (Math.random() - 0.5) * 3, flight.y, flight.z + (Math.random() - 0.5) * 3);
    spawnParticle(tmpPos, k % 2 ? 'smoke' : 'chip', 1.4);
  }
  showToast(reason);
}

export function updateFlight(dt, elapsed) {
  if (!lot) return;
  if (windsock) windsock.rotation.y = Math.sin(elapsed * 0.3) * 0.6 + 0.4;
  if (beaconLamp) beaconLamp.rotation.y = elapsed * 2.4; // draaiend baken (groen-wit)
  // propeller: stationair rustig, met gas snel; dan zie je vooral de vage draaiende schijf
  const propRate = flight.active ? 8 + flight.throttle * 140 + (flight.airborne ? 40 : 0) : 0;
  plane.userData.prop.rotation.z += dt * propRate;
  plane.userData.propDisc.visible = propRate > 45;

  if (flight.crashTimer > 0) {
    flight.crashTimer -= dt;
    if (flight.crashTimer <= 0) {
      parkPlane();
      if (flight.active) showToast('The plane is ready on the apron again');
    }
    return;
  }
  if (!flight.active) return;

  // Gas
  if (input.up) flight.throttle = Math.min(1, flight.throttle + dt * 0.9);
  if (input.down) flight.throttle = Math.max(0, flight.throttle - dt * 0.8);
  const targetSpeed = flight.throttle * current.maxSpeed;
  const accel = flight.speed < targetSpeed ? 9.5 : 4;
  flight.speed += Math.sign(targetSpeed - flight.speed) * Math.min(Math.abs(targetSpeed - flight.speed), accel * dt);
  if (input.brake && !flight.airborne) flight.speed = Math.max(0, flight.speed - 14 * dt);

  const steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  const ground = Math.max(getTerrainHeight(flight.x, flight.z), WATER_LEVEL);

  if (!flight.airborne) {
    // Taxiën en opstijgen
    // ook stilstaand een beetje draaien (remmen per wiel), zodat je los kunt komen van iets waar je tegenaan staat
    flight.heading += steer * Math.max(0.35, Math.min(1, flight.speed / 6)) * 0.9 * dt;
    flight.roll *= Math.max(0, 1 - 6 * dt);
    const wantsUp = input.climb && flight.speed > 16.5;
    flight.pitch = THREE.MathUtils.lerp(flight.pitch, wantsUp ? 0.25 : 0, 4 * dt);
    flight.y = ground + current.gearH;
    if (wantsUp && flight.pitch > 0.12) {
      flight.airborne = true;
      flight.vy = 2;
      showToast('Airborne! Enjoy Pinewood Island from above');
    }
  } else {
    // In de lucht: hellen = draaien, neus omhoog/omlaag
    flight.roll = THREE.MathUtils.lerp(flight.roll, steer * 0.75, 2.5 * dt);
    flight.heading += Math.sin(flight.roll) * (0.35 + flight.speed * 0.012) * dt;
    const pitchInput = (input.climb ? 1 : 0) - (input.dive ? 1 : 0);
    flight.pitch += pitchInput * 0.8 * dt;
    flight.pitch *= Math.max(0, 1 - (pitchInput ? 0 : 0.9) * dt);
    flight.pitch = THREE.MathUtils.clamp(flight.pitch, -0.45, 0.42);
    // Overtrekken bij te lage snelheid: neus zakt
    if (flight.speed < 16) flight.pitch = Math.max(-0.6, flight.pitch - (16 - flight.speed) * 0.05 * dt);
    const lift = flight.speed < 16 ? -6.0 * (1 - flight.speed / 16) : 0;
    // langzamer vliegen = minder draagkracht: met minder gas glijdt het vliegtuig rustig omlaag
    const sink = flight.speed < 34 ? -(34 - Math.max(16, flight.speed)) * 0.17 : 0;
    flight.vy = THREE.MathUtils.lerp(flight.vy, Math.sin(flight.pitch) * flight.speed * 0.55 + lift + sink, 3 * dt);
    // Landingshulp vlak boven de grond (niet boven water): vleugels recht, neus niet te ver omlaag en de
    // daalsnelheid afremmen (uitronden), zodat een rustige nadering ook echt een landing wordt
    const altNow = flight.y - current.gearH - ground;
    // (alleen bij naderingssnelheid: wie met vol gas naar beneden duikt, crasht nog steeds)
    if (altNow < 9 && flight.vy < 0 && flight.speed < 40 && getTerrainHeight(flight.x, flight.z) >= WATER_LEVEL - 0.1) {
      const k = 1 - Math.max(0, altNow) / 9;
      flight.roll = THREE.MathUtils.lerp(flight.roll, 0, Math.min(1, 4 * k * dt));
      flight.pitch = Math.max(flight.pitch, -0.12 - 0.12 * (1 - k));
      flight.vy = Math.max(flight.vy, -6.5 + 4.5 * k);
    }
    flight.y += flight.vy * dt;
    if (flight.y > ground + 120) { flight.y = ground + 120; flight.vy = Math.min(0, flight.vy); }

    // Contact met de grond: landen of crashen
    if (flight.y <= ground + current.gearH) {
      const overWater = getTerrainHeight(flight.x, flight.z) < WATER_LEVEL - 0.1;
      if (overWater) crash('Splash! The plane is in the water');
      else if (flight.vy < -8.5 || Math.abs(flight.roll) > 0.5 || flight.pitch < -0.35) crash('Crash! Landed too hard or too crooked');
      else {
        flight.airborne = false;
        flight.y = ground + current.gearH;
        flight.vy = 0;
        showToast('Nice landing!');
      }
    }
  }

  // Vooruit bewegen
  const fx = Math.sin(flight.heading) * Math.cos(flight.pitch);
  const fz = Math.cos(flight.heading) * Math.cos(flight.pitch);
  flight.x += fx * flight.speed * dt;
  flight.z += fz * flight.speed * dt;
  // Binnen de wereld blijven: zachtjes terugsturen
  const r = Math.hypot(flight.x - WORLD_CENTER.x, flight.z - WORLD_CENTER.z);
  if (r > WORLD_HALF + 10) {
    const back = Math.atan2(WORLD_CENTER.x - flight.x, WORLD_CENTER.z - flight.z);
    let diff = back - flight.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    flight.heading += diff * dt * 0.8;
  }
  if (hitsObstacle()) {
    crash(flight.airborne ? 'Crash! You flew into a building' : 'Crash! You taxied into something');
    return;
  }
  applyPlaneTransform();
}

// Gebouwen, muren, palen en bruggen (hardColliders) zijn ook voor het vliegtuig hard: laag erlangs vliegen of
// ertegenaan taxiën is een crash. Een collider zonder hoogte telt tot ~9 m boven de grond (huizen, hangars).
const PLANE_R = 2.2;
function hitsObstacle() {
  if (flight.speed < 2) return false;
  const ground = Math.max(getTerrainHeight(flight.x, flight.z), WATER_LEVEL);
  const bottom = flight.y - current.gearH;
  if (bottom - ground > 12) return false;
  for (let i = 0; i < hardColliders.length; i++) {
    const c = hardColliders[i];
    const dx = flight.x - c.x;
    const dz = flight.z - c.z;
    const rr = c.r + PLANE_R;
    if (dx * dx + dz * dz > rr * rr) continue;
    const top = c.yMax ?? (c.yMin !== undefined ? c.yMin + 2.6 : getTerrainHeight(c.x, c.z) + 9);
    if (bottom > top) continue;
    if (c.yMin !== undefined && flight.y + 0.6 < c.yMin) continue; // eronder door (onder een brugdek)
    return true;
  }
  return false;
}

// Geraakt door iets zachts (boomtop, dier): wat snelheid kwijt
export function planeImpact(slow) {
  flight.speed *= slow;
}

export function setAirfieldNight(isNight) {
  edgeLightMat.color.setHex(isNight ? 0xffe9a8 : 0xd8d0b8);
}
