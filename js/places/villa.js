import { addRoofStringLights, chimneySmokes, clearPaths, createGardenTree, createHedgeRun, createVillaGarage, hipRoof, houseWindows, stoneMat, streetPostMat, trimWhiteMat, villaRoofMat, villaTrimMat, villaWallMat, warmWindowMat } from './town-kit.js';

import { rotateLocal } from './mall.js';

// Grote villa aan Moose Lake.
import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, addOutline, addFrameOutline } from '../core/scene-setup.js';
import { getClosestNetworkRoad } from '../world/roads.js';
import { getDriveHeightAndWaterState } from '../world/drive-surface.js';
import { hardColliders, registerDestructible, markLastPlanted } from '../physics/demolition.js';
import { getTerrainHeight } from '../world/terrain.js';
import { tagMap } from '../core/map-tags.js';
import { declareScale } from '../core/scale.js';
// Tekst op borden: altijd net vóór het bord tekenen (geen flikkeren/wegvallen op afstand)
// Borden: echte sRGB-kleuren en geen filmische tonemapping, zodat rood rood blijft en tekst scherp is
const SIGN_MAT_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };

// GROTE VILLA AAN MOOSE LAKE: herenhuis met vleugels, zuilenportiek,
// zwembad met terras, heggen en een fontein in de voortuin
// =========================================================
export const villaShutterMat = makeToonMat(0x2f5d50);
export const villaDoorMat = makeToonMat(0x5a3324);
export const poolWaterMat = new THREE.MeshBasicMaterial({ color: 0x5fd0e6 });
export const poolDeckMat = registerSeasonalMat(0xe2d2b4, 0xf2f6fb);
export const hedgeMat = registerSeasonalMat(0x3f6e3c, 0xe8eff4);


export function addVillaWindows(g, xs, ys, z, rotY = 0) {
  xs.forEach((wx) => {
    ys.forEach((wy) => {
      const glass = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.45), warmWindowMat));
      const frame = createOutlinedMesh(new THREE.BoxGeometry(1.35, 1.7, 0.08), villaTrimMat, 0.02, false);
      const shutters = [-0.85, 0.85].map((sx) => {
        const sh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.55, 0.06), villaShutterMat);
        sh.position.set(sx, 0, 0.02);
        return sh;
      });
      const holder = new THREE.Group();
      glass.position.z = 0.06;
      holder.add(frame, glass, ...shutters);
      if (rotY === 0) holder.position.set(wx, wy, z);
      else holder.position.set(z * Math.sign(rotY), wy, wx);
      holder.rotation.y = rotY;
      g.add(holder);
      houseWindows.push({ mesh: glass, timer: Math.random() * 10 });
    });
  });
}

export function createVilla__build() {
  const g = new THREE.Group();
  const mainW = 13.0, mainD = 8.5, mainH = 7.0;

  const plinth = createOutlinedMesh(new THREE.BoxGeometry(mainW + 13.4, 0.6, mainD + 1.2), stoneMat, 0.04, false, true);
  plinth.position.y = 0.2;
  g.add(plinth);

  // Hoofdgebouw (2 verdiepingen)
  const main = createOutlinedMesh(new THREE.BoxGeometry(mainW, mainH, mainD), villaWallMat, 0.06);
  main.position.y = mainH * 0.5 + 0.45;
  g.add(main);
  const cornice = createOutlinedMesh(new THREE.BoxGeometry(mainW + 0.4, 0.35, mainD + 0.4), villaTrimMat, 0.035, false);
  cornice.position.y = mainH + 0.45;
  g.add(cornice);
  const roof = hipRoof(mainW, mainD, 3.4, villaRoofMat);
  roof.position.y = mainH + 0.6;
  g.add(roof);
  addVillaWindows(g, [-4.6, -2.3, 2.3, 4.6], [2.3, 5.5], mainD * 0.5 + 0.02);

  // Twee lagere vleugels
  [-1, 1].forEach((side) => {
    const wingW = 6.2, wingD = 7.0, wingH = 4.2;
    const wing = createOutlinedMesh(new THREE.BoxGeometry(wingW, wingH, wingD), villaWallMat, 0.055);
    wing.position.set(side * (mainW * 0.5 + wingW * 0.5 - 0.1), wingH * 0.5 + 0.45, -0.4);
    g.add(wing);
    const wRoof = hipRoof(wingW, wingD, 2.2, villaRoofMat);
    wRoof.position.set(side * (mainW * 0.5 + wingW * 0.5 - 0.1), wingH + 0.55, -0.4);
    g.add(wRoof);
    addVillaWindows(g, [side * (mainW * 0.5 + 1.7), side * (mainW * 0.5 + 4.3)], [2.3], wingD * 0.5 - 0.38);
  });

  // Zuilenportiek met balkon
  const portico = createOutlinedMesh(new THREE.BoxGeometry(5.4, 0.35, 2.6), villaTrimMat, 0.04, false);
  portico.position.set(0, 4.15, mainD * 0.5 + 1.3);
  g.add(portico);
  [-2.3, -0.8, 0.8, 2.3].forEach((cx) => {
    const col = createOutlinedMesh(new THREE.CylinderGeometry(0.22, 0.26, 3.6, 10), villaTrimMat, 0.03, false);
    col.position.set(cx, 2.3, mainD * 0.5 + 2.3);
    g.add(col);
  });
  // Bordes onder het portiek (sluit naadloos aan op de sokkel, geen gras tussen deur en zuilen) met twee treden
  const landing = createOutlinedMesh(new THREE.BoxGeometry(5.6, 0.6, 2.6), stoneMat, 0.03, false, true);
  landing.position.set(0, 0.2, mainD * 0.5 + 1.25);
  g.add(landing);
  [[5.2, 0.32, 2.55 + 0.35], [5.8, 0.16, 2.55 + 1.05]].forEach(([w, top, zc]) => {
    const step = createOutlinedMesh(new THREE.BoxGeometry(w, top + 0.3, 0.7), stoneMat, 0.03, false, true);
    step.position.set(0, (top - 0.3) * 0.5, mainD * 0.5 + zc);
    g.add(step);
  });
  const door = createOutlinedMesh(new THREE.BoxGeometry(1.6, 2.6, 0.14), villaDoorMat, 0.03, false);
  door.position.set(0, 1.75, mainD * 0.5 + 0.06);
  g.add(door);
  const balconyRail = createOutlinedMesh(new THREE.BoxGeometry(5.4, 0.5, 0.12), villaTrimMat, 0.02, false);
  balconyRail.position.set(0, 4.6, mainD * 0.5 + 2.55);
  g.add(balconyRail);

  // Schoorstenen
  [-1, 1].forEach((side) => {
    const chim = createOutlinedMesh(new THREE.BoxGeometry(0.9, 3.2, 0.9), stoneMat, 0.04, false);
    chim.position.set(side * 4.2, mainH + 2.0, -1.4);
    g.add(chim);
  });

  // Dakkapellen aan de voorkant
  [-3.4, 3.4].forEach((dx) => {
    const dorm = createOutlinedMesh(new THREE.BoxGeometry(1.5, 1.2, 1.4), villaWallMat, 0.03, false);
    dorm.position.set(dx, mainH + 1.15, mainD * 0.5 - 1.1);
    g.add(dorm);
    const dRoof = hipRoof(1.7, 1.6, 0.7, villaRoofMat);
    dRoof.position.set(dx, mainH + 1.75, mainD * 0.5 - 1.1);
    g.add(dRoof);
    const dGlass = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.75), warmWindowMat));
    dGlass.position.set(dx, mainH + 1.15, mainD * 0.5 - 0.39);
    g.add(dGlass);
    houseWindows.push({ mesh: dGlass, timer: Math.random() * 10 });
  });
  // Lantaarns naast de voordeur
  const lampGlow = new THREE.MeshBasicMaterial({ color: 0xffe08a });
  [-1.25, 1.25].forEach((lx) => {
    const lamp = createOutlinedMesh(new THREE.BoxGeometry(0.22, 0.34, 0.22), lampGlow, 0.015, false);
    lamp.position.set(lx, 2.75, mainD * 0.5 + 0.18);
    g.add(lamp);
  });

  // Achtertuin: terras aan de achtergevel, zwembad met stenen rand, ligbedden, parasol en een lage haag
  const backZ = -mainD * 0.5;
  const patio = createOutlinedMesh(new THREE.BoxGeometry(mainW + 2, 0.3, 3.4), poolDeckMat, 0.03, false, true);
  patio.position.set(0, 0.3, backZ - 1.7);
  g.add(patio);
  const deck = createOutlinedMesh(new THREE.BoxGeometry(15.0, 0.3, 9.0), poolDeckMat, 0.035, false, true);
  deck.position.set(0, 0.28, backZ - 7.9);
  g.add(deck);
  const poolZ = backZ - 8.6;
  const rim = createOutlinedMesh(new THREE.BoxGeometry(9.8, 0.16, 5.0), stoneMat, 0.02, false);
  rim.position.set(0, 0.5, poolZ);
  g.add(rim);
  const pool = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.08, 4.2), poolWaterMat);
  pool.position.set(0, 0.56, poolZ);
  g.add(pool);
  [-1, 1].forEach((side) => {
    const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.6, 0.06), trimWhiteMat);
    ladder.position.set(4.0, 0.8, poolZ + side * 0.35);
    g.add(ladder);
  });
  // (ligbedden en parasol staan los in de wereld, zodat je ze kunt omrijden: zie buildVilla)
  // Cabana: witte pergola met doeken naast het zwembad
  {
    const cx = 5.6;
    const cz = backZ - 11.2;
    [[-1.3, -1.0], [1.3, -1.0], [-1.3, 1.0], [1.3, 1.0]].forEach(([px, pz]) => {
      const post = createOutlinedMesh(new THREE.BoxGeometry(0.16, 2.6, 0.16), trimWhiteMat, 0.015, false);
      post.position.set(cx + px, 1.75, cz + pz);
      g.add(post);
    });
    const top = createOutlinedMesh(new THREE.BoxGeometry(3.0, 0.14, 2.4), trimWhiteMat, 0.02, false);
    top.position.set(cx, 3.05, cz);
    g.add(top);
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.2, 2.0), makeToonMat(0xf4efe4));
    cloth.position.set(cx + 1.32, 1.85, cz);
    g.add(cloth);
    const bed = createOutlinedMesh(new THREE.BoxGeometry(2.0, 0.35, 1.6), makeToonMat(0xe9e2d4), 0.02, false);
    bed.position.set(cx - 0.2, 0.65, cz);
    g.add(bed);
    const pillow = createOutlinedMesh(new THREE.BoxGeometry(0.5, 0.2, 1.3), makeToonMat(0x2f4a6b), 0.015, false);
    pillow.position.set(cx - 0.95, 0.92, cz);
    g.add(pillow);
  }
  // (de hagen om het zwembad plaatst buildVilla als losse stukken die je plat kunt rijden)

  // Fontein midden op het gazon binnen de halvemaanoprit, in de as van de voordeur
  const fz = mainD * 0.5 + 12.9;
  const fRing = createOutlinedMesh(new THREE.CylinderGeometry(3.3, 3.3, 0.22, 24), poolDeckMat, 0.025, false, true);
  fRing.position.set(0, 0.2, fz);
  g.add(fRing);
  const basin = createOutlinedMesh(new THREE.CylinderGeometry(2.1, 2.3, 0.6, 18), stoneMat, 0.035, false);
  basin.position.set(0, 0.55, fz);
  g.add(basin);
  const fWater = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.85, 0.08, 18), poolWaterMat);
  fWater.position.set(0, 0.82, fz);
  g.add(fWater);
  const bowl = createOutlinedMesh(new THREE.CylinderGeometry(0.85, 0.35, 0.35, 12), stoneMat, 0.025, false);
  bowl.position.set(0, 1.55, fz);
  g.add(bowl);
  const spout = createOutlinedMesh(new THREE.CylinderGeometry(0.18, 0.3, 1.5, 8), stoneMat, 0.025, false);
  spout.position.set(0, 1.0, fz);
  g.add(spout);
  const top = createOutlinedMesh(new THREE.SphereGeometry(0.22, 8, 6), stoneMat, 0.02, false);
  top.position.set(0, 1.95, fz);
  g.add(top);

  g.userData.lightSpecs = { width: mainW * 0.94, yPos: mainH + 0.7, zFront: mainD * 0.5 + 0.3 };
  g.userData.chimneyTop = new THREE.Vector3(4.2, mainH + 3.7, -1.4);
  return g;
}

export function buildVilla(lot) {
  const mesh = createVilla();
  // Villa staat iets van de oprit af: het voorplein ligt aan het eind van de oprijlaan
  const back = rotateLocal(0, -9.5, lot.yaw);
  const vx = lot.x + back.x;
  const vz = lot.z + back.z;
  mesh.position.set(vx, getTerrainHeight(lot.x, lot.z), vz);
  mesh.rotation.y = lot.yaw;
  scene.add(mesh);
  addRoofStringLights(mesh, mesh.userData.lightSpecs.width, mesh.userData.lightSpecs.yPos, mesh.userData.lightSpecs.zFront);
  mesh.updateMatrixWorld(true);
  chimneySmokes.push({ origin: mesh.userData.chimneyTop.clone().applyMatrix4(mesh.matrixWorld), timer: Math.random() * 1.8 });
  [[-9.5, -0.4], [-3.5, 0], [3.5, 0], [9.5, -0.4]].forEach(([lx, lz]) => {
    const p = rotateLocal(lx, lz, lot.yaw);
    hardColliders.push({ x: vx + p.x, z: vz + p.z, r: 4.2 });
  });
  // Zwembad: botsranden zodat je er niet in rijdt; de hagen eromheen kun je plat rijden
  [[-3, -12.85], [3, -12.85]].forEach(([lx, lz]) => {
    const p = rotateLocal(lx, lz, lot.yaw);
    hardColliders.push({ x: vx + p.x, z: vz + p.z, r: 2.1 });
  });
  {
    const villaGy = getTerrainHeight(lot.x, lot.z);
    const toW = (lx, lz) => { const p = rotateLocal(lx, lz, lot.yaw); return { x: vx + p.x, z: vz + p.z }; };
    const hb = -4.25; // achtergevel (backZ in het villamodel)
    [[-7.8, hb - 3.6, -7.8, hb - 13.0], [7.8, hb - 3.6, 7.8, hb - 13.0], [-8.2, hb - 12.6, -0.8, hb - 12.6], [0.8, hb - 12.6, 8.2, hb - 12.6]].forEach(([ax, az, bx, bz]) => {
      createHedgeRun({ toWorld: toW, yaw: lot.yaw, x0: ax, z0: az, x1: bx, z1: bz, height: 0.9, thick: 0.8, mat: hedgeMat, baseY: villaGy + 0.3 });
    });
  }
  // Tuinbomen rondom en tuinlantaarns langs de oprijlaan
  const gy = getTerrainHeight(lot.x, lot.z);
  // Gevarieerde tuin: sierbomen rondom en bloeiende en hoge bomen achter
  const garden = [
    ['round', -27.5, -4], ['round', 17, -3], ['blossom', -15.5, -15], ['round', 15.5, -16],
    ['tall', -11, -22], ['blossom', 11, -22], ['tall', 0, -24]
  ];
  garden.forEach(([kind, lx, lz]) => {
    const p = rotateLocal(lx, lz, lot.yaw);
    const tx = vx + p.x;
    const tz = vz + p.z;
    const ty = getTerrainHeight(tx, tz);
    const tree = createGardenTree(kind);
    tree.position.set(tx, ty, tz);
    tree.rotation.y = Math.random() * Math.PI * 2;
    scene.add(tree);
    registerDestructible(tree, tx, ty, tz, 0.7, 'tree', 15, 'Garden tree');
    markLastPlanted();
  });
  // Voortuin: halvemaanoprit met in- en uitrit. Rechts rij je door de poort naar binnen, in een boog langs het
  // bordes en links rechtdoor langs de garage weer naar buiten. Een hoge geschoren haag vormt de grens met de weg.
  {
    const pillarMat = makeToonMat(0xd9cdb8);
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe08a });
    const at = (lx, lz) => {
      const p = rotateLocal(lx, lz, lot.yaw);
      const x = vx + p.x;
      const z = vz + p.z;
      return { x, z, y: getTerrainHeight(x, z) };
    };
    const padY = gy + 0.2;
    // De oprit (spiegelsymmetrisch rond de as van de villa): één vloeiende grindstrook van de weg door de rechterpoort, in een boog langs het bordes naar de
    // rijstrook voor de garage en rechtdoor de linkerpoort uit naar de weg. Bij de weg wijkt hij trechtervormig uit.
    const drive = new THREE.CatmullRomCurve3([
      [20.5, 29.5], [20.5, 24.0], [20.5, 19.5], [19.8, 15.2], [16.2, 11.4], [10.5, 9.5], [3.5, 9.3], [-3.5, 9.3], [-10.5, 9.5], [-16.2, 11.4], [-19.8, 15.2], [-20.5, 19.5], [-20.5, 24.0], [-20.5, 29.5]
    ].map(([px, pz]) => new THREE.Vector3(px, 0, pz)), false, 'centripetal');
    const DRIVE_HW = 2.5; // 5,0 m: dezelfde maat als bij de andere woonhuizen
    drive.getSpacedPoints(160).forEach((p) => {
      const w = at(p.x, p.z);
      clearPaths.push({ x: w.x, z: w.z, r: DRIVE_HW + 1.6 });
    });
    // Het grind ligt net op de grond (die langs de inritten al glad afloopt naar de weg); de auto rijdt erover
    const gravelY = (x, z) => Math.max(getTerrainHeight(x, z) + 0.07, getDriveHeightAndWaterState(x, z).height - 0.02);
    {
      const nS = Math.ceil(drive.getLength() / 0.45);
      const rows = [];
      for (let k = 0; k <= nS; k++) {
        const u = k / nS;
        const p = drive.getPointAt(u);
        const w = at(p.x, p.z);
        const m = getClosestNetworkRoad(w.x, w.z).marginDist;
        if (m < -0.3) continue; // niet over de weg heen
        const tg = drive.getTangentAt(u);
        const hw = DRIVE_HW + 1.0 * (1 - THREE.MathUtils.smoothstep(m, -0.3, 3.2)); // trechter bij de weg (zoals bij alle opritten)
        rows.push({ p, nx: -tg.z, nz: tg.x, hw });
      }
      const ACROSS = 6;
      const pos = [];
      const idx = [];
      rows.forEach(({ p, nx, nz, hw }) => {
        for (let j = 0; j <= ACROSS; j++) {
          const o = -hw + (2 * hw * j) / ACROSS;
          const q = at(p.x + nx * o, p.z + nz * o);
          pos.push(q.x, gravelY(q.x, q.z), q.z);
        }
        // randjes die tot onder de grond reiken (geen kier zichtbaar)
        [-hw, hw].forEach((o) => {
          const q = at(p.x + nx * o, p.z + nz * o);
          pos.push(q.x, gravelY(q.x, q.z) - 0.45, q.z);
        });
      });
      const stride = ACROSS + 3;
      for (let r = 0; r < rows.length - 1; r++) {
        const a0 = r * stride;
        const b0 = (r + 1) * stride;
        for (let j = 0; j < ACROSS; j++) {
          idx.push(a0 + j, a0 + j + 1, b0 + j, a0 + j + 1, b0 + j + 1, b0 + j); // bovenkant naar boven
        }
        // zijkanten (beide kanten zichtbaar)
        [[a0, b0, a0 + ACROSS + 1, b0 + ACROSS + 1], [a0 + ACROSS, b0 + ACROSS, a0 + ACROSS + 2, b0 + ACROSS + 2]].forEach(([p0, p1, q0, q1]) => {
          idx.push(p0, q0, p1, p1, q0, q1, p0, p1, q0, p1, q1, q0);
        });
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const ribbon = new THREE.Mesh(geo, poolDeckMat);
      ribbon.receiveShadow = true;
      scene.add(ribbon);
    }
    // Haag rechts loopt door tot vlak voor de weg
    let rightEnd = 24.1;
    for (let hx = 24.1; hx < 30; hx += 0.5) {
      const q = at(hx + 0.5, 23.0);
      if (getClosestNetworkRoad(q.x, q.z).marginDist < 1.8) break;
      rightEnd = hx + 0.5;
    }
    // Gazon met maaistroken binnen de boog (rond de fontein), precies langs de rand van het grind
    const lawnA = registerSeasonalMat(0x6fae4f, 0xeef3f6);
    const lawnB = registerSeasonalMat(0x5f9c43, 0xe4ebf0);
    const LAWN_TOP = 22.6; // tot net onder de haag
    const edgeOff = DRIVE_HW + 0.05;
    const innerLawn = [];
    for (let k = 0; k <= 240; k++) {
      const u = k / 240;
      const p = drive.getPointAt(u);
      const tg = drive.getTangentAt(u);
      let nx = -tg.z;
      let nz = tg.x;
      if (nx * (0 - p.x) + nz * (17 - p.z) < 0) { nx = -nx; nz = -nz; } // naar het midden van de boog
      const ip = [p.x + nx * edgeOff, p.z + nz * edgeOff];
      if (ip[1] <= LAWN_TOP) innerLawn.push(ip);
    }
    innerLawn.push([innerLawn[innerLawn.length - 1][0], LAWN_TOP], [innerLawn[0][0], LAWN_TOP]);
    // Een polygoon afknippen op een verticale strook x0..x1 (Sutherland-Hodgman)
    const clipX = (poly, x0, x1) => {
      const clipSide = (pts, inside, cut) => {
        const out = [];
        pts.forEach((cur, i) => {
          const prev = pts[(i + pts.length - 1) % pts.length];
          const ci = inside(cur);
          const pi = inside(prev);
          if (ci) {
            if (!pi) out.push(cut(prev, cur));
            out.push(cur);
          } else if (pi) out.push(cut(prev, cur));
        });
        return out;
      };
      const cutAt = (xc) => (p, q) => [xc, p[1] + ((q[1] - p[1]) * (xc - p[0])) / (q[0] - p[0])];
      let r = clipSide(poly, (p) => p[0] >= x0, cutAt(x0));
      if (r.length) r = clipSide(r, (p) => p[0] <= x1, cutAt(x1));
      return r;
    };
    // Driehoeken opdelen tot ze klein genoeg zijn om het (bij de linkerpoort aflopende) terrein te volgen
    const tessellate = (tris, maxLen) => {
      const out = [];
      const stack = [...tris];
      while (stack.length) {
        const [p, q, r] = stack.pop();
        const e = [Math.hypot(q[0] - p[0], q[1] - p[1]), Math.hypot(r[0] - q[0], r[1] - q[1]), Math.hypot(p[0] - r[0], p[1] - r[1])];
        const lm = Math.max(...e);
        if (lm <= maxLen) { out.push([p, q, r]); continue; }
        const mid = (a2, b2) => [(a2[0] + b2[0]) / 2, (a2[1] + b2[1]) / 2];
        if (lm === e[0]) { const m = mid(p, q); stack.push([p, m, r], [m, q, r]); }
        else if (lm === e[1]) { const m = mid(q, r); stack.push([p, q, m], [p, m, r]); }
        else { const m = mid(r, p); stack.push([p, q, m], [m, q, r]); }
      }
      return out;
    };
    const STRIPE = 1.7;
    [innerLawn].forEach((poly) => {
      const xs = poly.map((p) => p[0]);
      const k0 = Math.floor(Math.min(...xs) / STRIPE + 0.5);
      const k1 = Math.ceil(Math.max(...xs) / STRIPE + 0.5);
      for (let k = k0; k < k1; k++) {
        const part = clipX(poly, (k - 0.5) * STRIPE, (k + 0.5) * STRIPE); // stroken symmetrisch rond de middenas
        if (part.length < 3) continue;
        const contour = part.map(([px, pz]) => new THREE.Vector2(px, pz));
        const faces = THREE.ShapeUtils.triangulateShape(contour, []);
        const tris = tessellate(faces.map((f) => f.map((i) => part[i])), 0.9);
        const pos = [];
        tris.forEach((t) => {
          // altijd met de bovenkant naar boven
          const cr = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]);
          (cr > 0 ? [t[0], t[2], t[1]] : t).forEach(([px, pz]) => {
            const w = at(px, pz);
            pos.push(w.x, w.y + 0.09, w.z);
          });
        });
        const g2 = new THREE.BufferGeometry();
        g2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g2.computeVertexNormals();
        const m = new THREE.Mesh(g2, (k & 1) ? lawnA : lawnB);
        m.receiveShadow = true;
        scene.add(m);
      }
    });
    // Hoge geschoren haag langs de weg met twee poorten (stenen pilaren met lantaarns)
    const gates = [[-24.1, -16.9], [16.9, 24.1]]; // 6,2 m tussen de pilaren: ruim voor de oprit van 5,0 m
    const pillar = (lx) => {
      const p = at(lx, 23.0);
      const pl = createOutlinedMesh(new THREE.BoxGeometry(1.0, 4.4, 1.0), pillarMat, 0.03, false);
      pl.position.set(p.x, padY + 0.4, p.z); // loopt door tot onder de grond waar het terrein afloopt
      scene.add(pl);
      const cap = createOutlinedMesh(new THREE.BoxGeometry(1.2, 0.22, 1.2), pillarMat, 0.02, false);
      cap.position.set(p.x, padY + 2.71, p.z);
      scene.add(cap);
      const lamp = createOutlinedMesh(new THREE.BoxGeometry(0.38, 0.5, 0.38), lampMat, 0.015, false);
      lamp.position.set(p.x, padY + 3.07, p.z);
      scene.add(lamp);
      hardColliders.push({ x: p.x, z: p.z, r: 0.65 });
    };
    gates.flat().forEach(pillar);
    // Haagdelen: van het linkereinde tot de linkerpoort, tussen de poorten, en van de rechterpoort tot vlak voor de weg
    [[-28.0, -24.6], [-16.4, 16.4], [24.6, rightEnd]].forEach(([h0, h1]) => {
      if (h1 - h0 < 0.8) return;
      // strakke bovenkant op padY + 1,8; de onderkant reikt tot onder de grond. Plat te rijden in korte stukken.
      createHedgeRun({
        toWorld: (lx, lz) => { const q = at(lx, lz); return { x: q.x, z: q.z }; },
        yaw: lot.yaw, x0: h0, z0: 23.0, x1: h1, z1: 23.0,
        height: 3.2, thick: 1.1, mat: hedgeMat, baseY: padY + 1.8 - 3.2
      });
    });
    // Twee solitaire bomen, gespiegeld links en rechts van de fontein
    [['round', -12.0, 18.4, 1.2], ['round', 12.0, 18.4, 1.2]].forEach(([kind, lx, lz, sc]) => {
      const p = at(lx, lz);
      const tree = createGardenTree(kind);
      tree.scale.setScalar(sc);
      tree.position.set(p.x, p.y, p.z);
      scene.add(tree);
      registerDestructible(tree, p.x, p.y, p.z, 0.8, 'tree', 15, 'Garden tree');
      markLastPlanted();
    });
    // Geschoren buxus in oranje terracotta potten naast de voordeur
    const terracottaMat = makeToonMat(0xc8693c);
    const potRimMat = makeToonMat(0xa9532c);
    [[-3.7, 6.1], [3.7, 6.1]].forEach(([lx, lz]) => { // naast de treden van het bordes
      const p = at(lx, lz);
      const planter = new THREE.Group();
      const pot = createOutlinedMesh(new THREE.CylinderGeometry(0.55, 0.4, 0.75, 12), terracottaMat, 0.025, false);
      pot.position.y = 0.38;
      planter.add(pot);
      const rim = createOutlinedMesh(new THREE.CylinderGeometry(0.62, 0.62, 0.14, 12), potRimMat, 0.015, false);
      rim.position.y = 0.76;
      planter.add(rim);
      const bux = createOutlinedMesh(new THREE.ConeGeometry(0.52, 1.7, 10), hedgeMat, 0.025, false);
      bux.position.y = 1.62;
      planter.add(bux);
      planter.position.set(p.x, p.y, p.z);
      planter.rotation.y = lot.yaw;
      scene.add(planter);
      registerDestructible(planter, p.x, p.y, p.z, 0.65, 'small', 6, 'Box planter');
    });
  }

  // Losse garage links naast de villa, met een geplaveide oprit naar het voorplein
  {
    const gp = rotateLocal(-20.5, 0, lot.yaw);
    const gx = vx + gp.x;
    const gz = vz + gp.z;
    const garage = tagMap(createVillaGarage(), 'home');
    garage.position.set(gx, getTerrainHeight(lot.x, lot.z) + 0.05, gz);
    garage.rotation.y = lot.yaw;
    scene.add(garage);
    const baseY = getTerrainHeight(lot.x, lot.z);
    // garagevoorplein (x -24,2..-16,8, z 3,4..13,4): de halvemaanoprit loopt er recht op uit
    [[-20.5, 8.4, 7.4, 10.0]].forEach(([cx, cz, w, d]) => {
      const apron = createOutlinedMesh(new THREE.BoxGeometry(w, 0.3, d), poolDeckMat, 0.03, false, true);
      const ap = rotateLocal(cx, cz, lot.yaw);
      apron.position.set(vx + ap.x, baseY + 0.12, vz + ap.z);
      apron.rotation.y = lot.yaw;
      scene.add(apron);
    });
    // Botsranden: achterwand, zijwanden en de dichte rechterdeur (het linker vak blijft open voor de auto)
    [[-22.4, -3.0, 0.9], [-18.6, -3.0, 0.9], [-24.75, 0.5, 0.45], [-16.25, 0.5, 0.45], [-18.5, 0.8, 1.8]].forEach(([lx, lz, r]) => {
      const p = rotateLocal(lx, lz, lot.yaw);
      hardColliders.push({ x: vx + p.x, z: vz + p.z, r });
    });
  }
  const lanternGlow = new THREE.MeshBasicMaterial({ color: 0xffe08a });
  // Kleine spullen in de tuin: los en omrijdbaar (ligbedden, parasol, tuinlantaarns)
  const placeSmall = (obj, lx, lz, yOff, r, label, rotY = 0) => {
    const p = rotateLocal(lx, lz, lot.yaw);
    const wx = vx + p.x;
    const wz = vz + p.z;
    const wy = gy + yOff;
    obj.position.set(wx, wy, wz);
    obj.rotation.y = lot.yaw + rotY;
    scene.add(obj);
    registerDestructible(obj, wx, wy, wz, r, 'small', 4, label);
  };
  const deckY = 0.43; // bovenkant van het zwembaddek
  [-4.5, -2.5, 2.5, 4.5].forEach((lx) => {
    const l = new THREE.Group();
    const bed = createOutlinedMesh(new THREE.BoxGeometry(0.7, 0.25, 1.9), trimWhiteMat, 0.02, false);
    bed.position.y = 0.17;
    bed.rotation.x = -0.12;
    l.add(bed);
    placeSmall(l, lx, -4.25 - 4.6, deckY, 0.7, 'Sun lounger');
  });
  {
    const par = new THREE.Group();
    const pole = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), trimWhiteMat), 0.017);
    pole.position.y = 1.2;
    par.add(pole);
    const umb = createOutlinedMesh(new THREE.ConeGeometry(1.5, 0.5, 8), makeToonMat(0xf4f1ea), 0.025, false);
    umb.position.y = 2.45;
    par.add(umb);
    placeSmall(par, 6.2, -4.25 - 5.2, deckY, 0.5, 'Parasol');
  }
  [[-7.6, -4.6], [7.6, -4.6]].forEach(([lx, lz]) => {
    const lan = new THREE.Group();
    const post = createOutlinedMesh(new THREE.CylinderGeometry(0.05, 0.07, 1.1, 6), streetPostMat, 0.015, false);
    post.position.y = 0.55;
    lan.add(post);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), lanternGlow);
    glow.position.y = 1.2;
    lan.add(glow);
    placeSmall(lan, lx, lz, 0.3, 0.4, 'Garden lantern');
  });
  const f = rotateLocal(0, 17.15, lot.yaw); // fontein op het gazon binnen de boog
  hardColliders.push({ x: vx + f.x, z: vz + f.z, r: 2.4 });
}

// Kaart: gebouwen krijgen hun soort mee (zie map-tags.js)
export function createVilla(...args) { return declareScale(tagMap(createVilla__build(...args), 'home'), { kind: 'home', floors: 2, door: 2.6, doorW: 1.6, window: 1.45, floor: 3.2, exception: { door: 'statige voordeur van de villa' } }); }
