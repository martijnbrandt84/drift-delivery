import { dinerNightLights } from './diner.js';
import { rotateLocal } from './mall.js';
import { PARK_BAY_D, PARK_BAY_W, addRoofStringLights, houseWindows, markBay, sidewalkMat, storeAsphaltMat, storeLineMat, warmWindowMat, wheelStopMat } from './town-kit.js';

// Pinewood Cinema: art-deco filmtheater.
import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, addOutline, addFrameOutline } from '../core/scene-setup.js';
import { ruralLots } from '../world/water-lots.js';
import { hardColliders } from '../physics/demolition.js';
import { tagMap } from '../core/map-tags.js';
import { fitText, fitSize, fitLines, signTexture } from '../core/sign-text.js';
import { declareScale } from '../core/scale.js';
// Tekst op borden: altijd net vóór het bord tekenen (geen flikkeren/wegvallen op afstand)
// Borden: echte sRGB-kleuren en geen filmische tonemapping, zodat rood rood blijft en tekst scherp is
const SIGN_MAT_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };

// PINEWOOD CINEMA: art-deco filmtheater met luifel vol lampjes,
// verticaal CINEMA-bord, filmposters, kassahokje en parkeerplaats
// =========================================================
export function makeMarqueeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 132; // 11,6 x 1,5 m
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff6dc';
  ctx.fillRect(0, 0, 1024, 132);
  ctx.fillStyle = '#8c2335';
  fitLines(ctx, ['NOW SHOWING', 'DRIFT KINGS'], 16, 6, 992, 120, [0.75, 1.25], [{ weight: 800, role: 'sub' }, { role: 'name' }]);
  return signTexture(canvas);
}

export function makeBladeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 121; // 1,35 x 5,7 m
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f4b41a';
  ctx.fillRect(0, 0, 121, 512);
  ctx.fillStyle = '#8c2335';
  ctx.fillRect(8, 8, 105, 496);
  ctx.fillStyle = '#fff6dc';
  // letters onder elkaar, allemaal even groot (de breedste letter bepaalt de maat)
  const px = Math.min(...'CINEMA'.split('').map((ch) => fitSize(ctx, ch, 100, 82)));
  'CINEMA'.split('').forEach((ch, i) => fitText(ctx, ch, 60.5, 52 + i * 82, 100, 82, { maxPx: px }));
  return signTexture(canvas);
}

export function makePosterTexture(bg, fg, title) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 192);
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.arc(64, 62, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff6dc';
  // titel op twee regels (een woord per regel): zo blijft hij groot genoeg om te lezen
  const words = String(title).split(' ');
  const two = words.length > 1 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : words;
  const px = Math.min(...two.map((wd) => fitSize(ctx, wd, 124, 34)));
  two.forEach((wd, i) => fitText(ctx, wd, 64, 132 + i * 32, 124, 34, { maxPx: px }));
  return signTexture(canvas);
}

export const cinemaWallMat = makeToonMat(0x8c2335);
export const cinemaTrimMat = makeToonMat(0xf3e3c3);
export const cinemaGoldMat = makeToonMat(0xf4b41a);
export const cinemaRoofMat = registerSeasonalMat(0x4a3340, 0xf2f6fb);
export const marqueeBulbMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8 });
export const marqueeBulbGeo = new THREE.SphereGeometry(0.09, 6, 5);

export function createCinemaBuilding__build() {
  const g = new THREE.Group();
  const w = 18.0, h = 8.5, d = 11.0;

  const body = createOutlinedMesh(new THREE.BoxGeometry(w, h, d), cinemaWallMat, 0.06);
  body.position.y = h * 0.5;
  g.add(body);
  // Getrapte art-deco bovenrand en verticale pilasters
  [[w + 0.3, 0.5, h + 0.25], [w * 0.55, 0.9, h + 0.95], [w * 0.25, 0.9, h + 1.85]].forEach(([bw, bh, by]) => {
    const step = createOutlinedMesh(new THREE.BoxGeometry(bw, bh, d * 0.6), cinemaTrimMat, 0.04, false);
    step.position.set(0, by, d * 0.2);
    g.add(step);
  });
  const roof = createOutlinedMesh(new THREE.BoxGeometry(w + 0.4, 0.3, d + 0.4), cinemaRoofMat, 0.04, false);
  roof.position.y = h + 0.05;
  g.add(roof);
  [-8.2, -5.2, 5.2, 8.2].forEach((px) => {
    const pil = createOutlinedMesh(new THREE.BoxGeometry(0.6, h, 0.3), cinemaTrimMat, 0.03, false);
    pil.position.set(px, h * 0.5, d * 0.5 + 0.12);
    g.add(pil);
  });
  const base = createOutlinedMesh(new THREE.BoxGeometry(w + 0.2, 0.9, d + 0.2), cinemaTrimMat, 0.035, false);
  base.position.y = 0.45;
  g.add(base);

  // Glazen deuren onder de luifel
  [-2.4, 0, 2.4].forEach((dx) => {
    const door = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.6), warmWindowMat));
    door.position.set(dx, 1.45, d * 0.5 + 0.06);
    g.add(door);
    houseWindows.push({ mesh: door, timer: Math.random() * 10 });
    const frame = createOutlinedMesh(new THREE.BoxGeometry(2.1, 2.85, 0.1), cinemaGoldMat, 0.02, false);
    frame.position.set(dx, 1.45, d * 0.5 + 0.02);
    g.add(frame);
  });

  // Luifel met lampjesrand en "NOW SHOWING"-bord
  const marquee = createOutlinedMesh(new THREE.BoxGeometry(12.5, 1.9, 3.2), cinemaTrimMat, 0.045);
  marquee.position.set(0, 3.9, d * 0.5 + 1.6);
  g.add(marquee);
  const mTex = makeMarqueeTexture();
  const mFace = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 1.5), new THREE.MeshBasicMaterial({ map: mTex, ...SIGN_MAT_OPTS }));
  mFace.position.set(0, 3.9, d * 0.5 + 3.25);
  g.add(mFace);
  for (let k = 0; k <= 40; k++) {
    const t = k / 40;
    [4.92, 2.88].forEach((by) => {
      const bulb = addOutline(new THREE.Mesh(marqueeBulbGeo, marqueeBulbMat), 0.012);
      bulb.position.set(-6.1 + t * 12.2, by, d * 0.5 + 3.24);
      g.add(bulb);
    });
  }

  // Verticaal CINEMA-bord boven de luifel
  const blade = createOutlinedMesh(new THREE.BoxGeometry(0.5, 6.0, 1.6), cinemaGoldMat, 0.04, false);
  blade.position.set(0, 7.6, d * 0.5 + 1.0);
  g.add(blade);
  const bTex = makeBladeTexture();
  [1, -1].forEach((side) => {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 5.7), new THREE.MeshBasicMaterial({ map: bTex, ...SIGN_MAT_OPTS }));
    face.position.set(side * 0.27, 7.6, d * 0.5 + 1.0);
    face.rotation.y = side * Math.PI * 0.5;
    g.add(face);
  });

  // Filmposters naast de deuren
  [[-6.7, '#2d4a7a', '#f4b41a', 'DRIFT KINGS'], [6.7, '#3f6b4a', '#d95d30', 'MOOSE LAKE']].forEach(([px, bg, fg, title]) => {
    const frame = createOutlinedMesh(new THREE.BoxGeometry(1.6, 2.3, 0.12), cinemaGoldMat, 0.025, false);
    frame.position.set(px, 1.9, d * 0.5 + 0.08);
    g.add(frame);
    const poster = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 2.05), new THREE.MeshBasicMaterial({ map: makePosterTexture(bg, fg, title), ...SIGN_MAT_OPTS }));
    poster.position.set(px, 1.9, d * 0.5 + 0.15);
    g.add(poster);
  });

  g.userData.lightSpecs = { width: w * 0.94, yPos: h + 0.45, zFront: d * 0.5 + 0.3 };
  return g;
}

export function createTicketBooth() {
  const g = new THREE.Group();
  const body = createOutlinedMesh(new THREE.CylinderGeometry(0.9, 0.95, 2.3, 10), cinemaTrimMat, 0.035);
  body.position.y = 1.15;
  g.add(body);
  const glass = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.9, 10, 1, true, -0.8, 1.6), warmWindowMat), 0.025);
  glass.position.y = 1.55;
  g.add(glass);
  const roof = createOutlinedMesh(new THREE.ConeGeometry(1.15, 0.8, 10), cinemaWallMat, 0.03, false);
  roof.position.y = 2.7;
  g.add(roof);
  const ball = createOutlinedMesh(new THREE.SphereGeometry(0.18, 8, 6), cinemaGoldMat, 0.02, false);
  ball.position.y = 3.2;
  g.add(ball);
  return g;
}

export function buildCinema() {
  const lot = ruralLots.find((l) => l.type === 'cinema');
  if (!lot) return;
  const { x: baseX, z: baseZ, yaw } = lot;
  const surfaceY = lot.roadY - 0.02;
  const g = new THREE.Group();
  g.position.set(baseX, surfaceY, baseZ);
  g.rotation.y = yaw;
  scene.add(g);

  // Parkeerplaats (lz -1,5 .. 18,4) en stoep voor het gebouw
  const slabH = 3.2;
  const pad = tagMap(new THREE.Mesh(new THREE.BoxGeometry(29, slabH, 19.9), storeAsphaltMat), 'paved');
  pad.position.set(0, -slabH * 0.5, 8.45);
  pad.receiveShadow = true;
  g.add(pad);
  const plinth = createOutlinedMesh(new THREE.BoxGeometry(24, slabH + 0.16, 14.5), sidewalkMat, 0.04, false, true);
  plinth.position.set(0, -slabH * 0.5 + 0.08, -8.0);
  g.add(plinth);

  const building = createCinemaBuilding();
  building.position.set(0, 0.16, -9.0);
  g.add(building);

  const booth = createTicketBooth();
  booth.position.set(-9.5, 0.16, -1.2);
  g.add(booth);

  // Parkeervakken (standaardmaat) aan weerszijden van de inrit: twee rijen die allebei met de neus naar de
  // bioscoop staan, elk met een eigen rijpad van 4,8 m ervoor (z 4,2..9,0 en 13,6..18,4; daar komt de inrit op uit)
  const stripeGeo = new THREE.PlaneGeometry(0.16, PARK_BAY_D);
  const stopGeo = new THREE.BoxGeometry(1.55, 0.1, 0.22);
  const stopOff = PARK_BAY_D * 0.5 - 0.45;
  [[-14.0, -3.6], [3.6, 14.0]].forEach(([x0, x1]) => {
    for (let k = 0; x0 + k * PARK_BAY_W <= x1 + 0.01; k++) {
      const lx = x0 + k * PARK_BAY_W;
      [[1.9, -1], [11.3, -1]].forEach(([rowZ, stopSide]) => {
        const stripe = new THREE.Mesh(stripeGeo, storeLineMat);
        stripe.rotation.x = -Math.PI * 0.5;
        stripe.position.set(lx, 0.02, rowZ);
        g.add(stripe);
        if (lx < x1 - 0.1) {
          const stop = new THREE.Mesh(stopGeo, wheelStopMat);
          stop.position.set(lx + PARK_BAY_W * 0.5, 0.05, rowZ + stopSide * stopOff);
          g.add(stop);
          markBay(stop, rowZ);
        }
      });
    }
  });

  g.updateMatrixWorld(true);
  addRoofStringLights(building, building.userData.lightSpecs.width, building.userData.lightSpecs.yPos, building.userData.lightSpecs.zFront);

  const toWorld = (lx, lz) => {
    const w = rotateLocal(lx, lz, yaw);
    return { x: baseX + w.x, z: baseZ + w.z };
  };
  [-6, 0, 6].forEach((cx) => {
    const p = toWorld(cx, -9.0);
    hardColliders.push({ x: p.x, z: p.z, r: 5.4 });
  });
  const bp = toWorld(-9.5, -1.2);
  hardColliders.push({ x: bp.x, z: bp.z, r: 1.0 });

  // Warme gloed onder de luifel 's avonds
  const glowPos = toWorld(0, -1.0);
  const glow = new THREE.PointLight(0xffc870, 0, 28, 1.5);
  glow.position.set(glowPos.x, surfaceY + 4.5, glowPos.z);
  scene.add(glow);
  dinerNightLights.push(glow);
}
buildCinema();



// =========================================================
// Kaart: gebouwen krijgen hun soort mee (zie map-tags.js)
export function createCinemaBuilding(...args) { return declareScale(tagMap(createCinemaBuilding__build(...args), 'leisure'), { kind: 'work', door: 2.6, doorW: 1.9, window: 1.6 }); }
