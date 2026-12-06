import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, addOutline, addFrameOutline, outlineFor } from '../core/scene-setup.js';
import { ruralLots } from '../world/water-lots.js';
import { hardColliders, registerDestructible, destructibles } from '../physics/demolition.js';
import { houseWindows, warmWindowMat, stoneMat, chimneySmokes, nightLampHalos, lampHaloMat, streetLampGlow, PARK_BAY_W, PARK_BAY_D, PARK_AISLE, PARK_AISLE_ONE, markBay, blockLawnMat, clearPaths } from './town-kit.js';
import { tagMap } from '../core/map-tags.js';
import { declareScale } from '../core/scale.js';
import { plantForestPatch, lotBoxDist, edgeWobble } from '../world/island-scenery.js';
import { fitText, signCanvas, signTexture } from '../core/sign-text.js';
import { createCampfire } from './attractions.js';
import { logoSignTexture } from '../core/logos.js';
import { getTerrainHeight } from '../world/terrain.js';
import { getClosestNetworkRoad } from '../world/roads.js';

// =========================================================
// MOOSE LAKE LODGE (ontwerp A1, "glazen A-gevel"): een lang, laag hotel van twee lagen in het bos aan de kustweg.
// Onderin veldsteen, bovenin blokhout, groene schilddaken; in het midden een hoge A-gevel met een glazen pui
// waarachter de lobby tot in de nok open is. Voor de ingang een overdekt oprijdak met de naam, en een rond
// voorplein van grind met een vuurplaats in het midden en vier parkeervakken aan elke kant.
// Lokaal: lx langs de weg, lz richting de weg (+); de weg ligt op lz ~30 (rand ~25), de inrit loopt van daar
// naar het voorplein (rand op lz 17,2).
//   vleugels      x ±5,5 .. ±15,5   z -14,5 .. -6,5   (2 lagen, 6 m)
//   middenstuk    x -5,5 .. 5,5     z -15,5 .. -5,5   (A-gevel, nok 12,6 m)
//   oprijdak      x -4,2 .. 4,2     z -5,5 .. -0,3
//   parkeren      x ±6,6 .. ±17,0   z -4,9 .. -0,3  (vier vakken per kant langs de gevel, neus naar het gebouw)
//   rijstrook     x -18,5 .. 18,5   z -0,3 .. 7,0   (PARK_AISLE 7,3 m, tweerichting: de inrit komt erop uit)
//   vuurplaats    rond (0, 9,8), straal 2,6, met een rondgaande rijbaan van één strook eromheen (PARK_AISLE_ONE,
//                 4,8 m, eenrichting; buitenrand straal 7,4)
//   voorplein     rechthoek (vakken + rijstrook) met een rond deel naar de weg; de inrit (~8 m) komt binnen op x 0, z ~17,2
// =========================================================
const lot = ruralLots.find((l) => l.tag === 'moose_lodge');

const logMat = makeToonMat(0x8f5531);
const logDarkMat = makeToonMat(0x6a3d22);
const trimMat = makeToonMat(0x5c3a22);
const stoneDarkMat = makeToonMat(0x6f665d);
const roofMat = registerSeasonalMat(0x3f5e3a, 0xf2f7fc);
const gravelMat = registerSeasonalMat(0xc2ab88, 0xe8eff6);
const flagstoneMat = registerSeasonalMat(0xb7aa98, 0xeef4fa);
const lineMat = new THREE.MeshBasicMaterial({ color: 0xfff8eb });
const SIGN_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };

// vaste "willekeur", zodat het gebouw elke keer hetzelfde is
let seed = 7;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

// Schilddak: rechthoek w (x) bij d (z) op hoogte 0, nok h hoog langs x
function hipRoofGeo(w, d, h) {
  const r = Math.min(d / 2, w / 2);
  const A = [-w / 2, 0, -d / 2], B = [w / 2, 0, -d / 2], C = [w / 2, 0, d / 2], D = [-w / 2, 0, d / 2];
  const R1 = [-w / 2 + r, h, 0], R2 = [w / 2 - r, h, 0];
  const tris = [D, C, R2, D, R2, R1, B, A, R1, B, R1, R2, A, D, R1, C, B, R2, A, B, C, A, C, D];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
  geo.computeVertexNormals();
  return geo;
}

// Vijfhoek (muren tot wallH, dan schuin naar de nok) in het x/y-vlak
function gableShape(halfW, wallH, apexH) {
  const s = new THREE.Shape();
  s.moveTo(-halfW, 0);
  s.lineTo(halfW, 0);
  s.lineTo(halfW, wallH);
  s.lineTo(0, apexH);
  s.lineTo(-halfW, wallH);
  s.closePath();
  return s;
}

function box(parent, w, h, d, mat, x, y, z, outline = true) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const m = outline ? createOutlinedMesh(geo, mat, outlineFor(Math.cbrt(w * h * d)), false) : new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// Raam met houten kozijn, roede en vensterbank. face: +1 = naar +z, of 'x+' / 'x-' voor de zijgevels.
function addWindow(parent, x, y, z, w, h, face = 1, light = true) {
  const g = new THREE.Group();
  box(g, w + 0.3, h + 0.3, 0.12, trimMat, 0, 0, 0.02);
  const glass = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(w, h), warmWindowMat));
  glass.position.z = 0.09;
  g.add(glass);
  if (light) houseWindows.push({ mesh: glass, timer: rnd() * 10 });
  box(g, 0.08, h, 0.05, trimMat, 0, 0, 0.11, false);
  box(g, w + 0.5, 0.12, 0.26, trimMat, 0, -h / 2 - 0.18, 0.1);
  g.position.set(x, y, z);
  if (face === 'x+') g.rotation.y = Math.PI / 2;
  else if (face === 'x-') g.rotation.y = -Math.PI / 2;
  else if (face === -1) g.rotation.y = Math.PI;
  parent.add(g);
  return g;
}

// Losse veldstenen op een stenen muur (gezien vanaf +z): een paar donkere stenen voor een ruwe gevel
function fieldStones(parent, x0, x1, y0, y1, z, n, face = 1) {
  for (let k = 0; k < n; k++) {
    const w = 0.35 + rnd() * 0.35;
    const h = 0.2 + rnd() * 0.16;
    const sx = x0 + w / 2 + rnd() * (x1 - x0 - w);
    const sy = y0 + h / 2 + rnd() * (y1 - y0 - h);
    const st = box(parent, w, h, 0.07, stoneDarkMat, 0, sy, 0, false);
    if (face === 'x+' || face === 'x-') {
      // zijgevel: z is hier de x van de gevel, x0..x1 loopt langs z
      st.rotation.y = Math.PI / 2;
      st.position.set(z, sy, sx);
    } else st.position.set(sx, sy, z);
  }
}

// Schoepgewei van een eland (één kant), plat in het x/y-vlak; side -1 = links, +1 = rechts (zelf getekend, niet
// gespiegeld met een negatieve schaal, zodat de lijn goed blijft)
function antlerGeo(side, depth = 0.09) {
  const pts = [[0.08, 0.02], [0.5, 0.1], [0.88, 0.3], [1.18, 0.6], [1.16, 0.84], [1.03, 0.7], [0.96, 0.94], [0.84, 0.74],
    [0.74, 0.97], [0.63, 0.73], [0.52, 0.9], [0.44, 0.56], [0.24, 0.3], [0.08, 0.18]];
  const s = new THREE.Shape();
  pts.forEach(([x, y], i) => (i ? s.lineTo(side * x, y) : s.moveTo(side * x, y)));
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
  return geo;
}

function makeNameTexture(text, w, h) {
  const c = signCanvas(w, h, 1024);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4a2d1a';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#2a1810';
  ctx.lineWidth = Math.round(c.height * 0.09);
  ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, c.width - ctx.lineWidth, c.height - ctx.lineWidth);
  ctx.fillStyle = '#f7ead9';
  ctx.lineWidth = Math.round(c.height * 0.07);
  ctx.lineJoin = 'round';
  fitText(ctx, text, c.width / 2, c.height / 2, c.width, c.height, { stroke: true });
  return signTexture(c, 4);
}

function buildLodge() {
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
  const loose = (obj, lx, ly, lz, rotY, r, label, pts = 4) => {
    const p = toWorld(lx, lz);
    obj.position.set(p.x, surfaceY + ly, p.z);
    obj.rotation.y = lot.yaw + rotY;
    scene.add(obj);
    registerDestructible(obj, p.x, surfaceY + ly, p.z, r, 'small', pts, label);
  };

  // ---- Voorplein van grind (en een strook langs de achterkant) ----
  const slabH = 3.2;
  // vorm: rechthoek langs de gevel (vakken en rijstrook) met een rond deel rond de vuurplaats, zodat je eromheen
  // kunt rijden en zonder steken een vak in draait. In het x/y-vlak getekend (y = -z), daarna plat gelegd.
  // Rijstrook achter de vakken (neus op lz -4,9) tot de voorrand ZF: PARK_AISLE (7,3 m), want daar komt de inrit op
  // uit en rijdt iedereen heen en terug. De ring om de vuurplaats is eenrichting (rondje): één strook,
  // PARK_AISLE_ONE (4,8 m). Zo smal dat de cirkel niet achter het binnenste vak (lx ±6,6) komt: daar houdt de
  // rijstrook gewoon op bij ZF.
  const ZF = -4.9 + PARK_BAY_D + PARK_AISLE; // 7,0
  const PZ = 9.8;
  const PR = 2.6 + PARK_AISLE_ONE; // 7,4 (eilandje 2,6 + ring)
  const PW = 18.5;
  const meet = Math.sqrt(PR * PR - (PZ - ZF) ** 2); // waar de cirkel de rechthoek raakt (z = ZF)
  // (shape-coördinaten: x = lx, y = -lz; na rotateX(-90°) wordt y weer lz)
  const P = (lx, lz) => [lx, -lz];
  const plazaShape = new THREE.Shape();
  plazaShape.moveTo(...P(-PW, ZF));
  plazaShape.lineTo(...P(-PW, -5.0));
  plazaShape.quadraticCurveTo(...P(-PW, -6.5), ...P(-PW + 1.5, -6.5));
  plazaShape.lineTo(...P(PW - 1.5, -6.5));
  plazaShape.quadraticCurveTo(...P(PW, -6.5), ...P(PW, -5.0));
  plazaShape.lineTo(...P(PW, ZF));
  plazaShape.lineTo(...P(meet, ZF));
  const a0 = Math.atan2(PZ - ZF, meet);
  plazaShape.absarc(0, -PZ, PR, a0, -Math.PI - a0, true);
  plazaShape.lineTo(...P(-PW, ZF));
  const plazaGeo = new THREE.ExtrudeGeometry(plazaShape, { depth: slabH, bevelEnabled: false, curveSegments: 40 });
  plazaGeo.rotateX(-Math.PI / 2);
  const plaza = tagMap(new THREE.Mesh(plazaGeo, gravelMat), 'yard');
  plaza.position.set(0, -slabH, 0);
  plaza.receiveShadow = true;
  g.add(plaza);
  // Terras van flagstones langs de gevel
  const terrace = createOutlinedMesh(new THREE.BoxGeometry(32.6, slabH + 0.14, 11.0), flagstoneMat, 0.03, false, true);
  terrace.position.set(0, -slabH / 2 + 0.07, -10.4);
  g.add(terrace);

  // ---- Het gebouw ----
  const lodge = tagMap(new THREE.Group(), 'leisure');
  g.add(lodge);
  declareScale(lodge, { kind: 'home', floors: 2, door: 2.4, doorW: 2.3, window: 1.2 }); // dubbele entreedeur 2,4 x 2,3 m
  // Maatstaf huis (core/scale.js): de kamers op woonhuismaat (begane grond en verdieping 3,0 m, ramen 1,1-1,2 m);
  // de hoogte zit in de lobby onder de A-gevel
  const STONE_H = 3.0; // veldstenen begane grond
  const WALL_H = 6.0; // bovenkant blokhout van de vleugels
  // Vleugels
  [-1, 1].forEach((sd) => {
    const cx = sd * 10.5;
    box(lodge, 10.4, 0.35, 8.4, stoneMat, cx, 0.175, -10.5);
    box(lodge, 10.0, STONE_H - 0.3, 8.0, stoneMat, cx, 0.3 + (STONE_H - 0.3) / 2, -10.5);
    box(lodge, 10.0, WALL_H - STONE_H, 8.0, logMat, cx, STONE_H + (WALL_H - STONE_H) / 2, -10.5);
    // houten band tussen steen en hout
    box(lodge, 10.2, 0.22, 8.2, logDarkMat, cx, STONE_H, -10.5);
    // blokhout-naden op voor-, achter- en zijgevel
    for (let y = STONE_H + 0.45; y < WALL_H - 0.1; y += 0.45) {
      box(lodge, 10.02, 0.06, 0.04, logDarkMat, cx, y, -6.5 + 0.01, false);
      box(lodge, 10.02, 0.06, 0.04, logDarkMat, cx, y, -14.5 - 0.01, false);
      box(lodge, 0.04, 0.06, 8.02, logDarkMat, cx + sd * 5.01, y, -10.5, false);
    }
    // gekruiste balkkoppen op de buitenhoeken
    [-6.5, -14.5].forEach((cz) => {
      for (let k = 0, y = STONE_H + 0.3; y < WALL_H; y += 0.45, k++) {
        const along = k % 2 === 0;
        // steekt 0,2 m buiten de muur uit (en evenveel naar binnen, verstopt in de muur)
        const geo = new THREE.CylinderGeometry(0.17, 0.17, 0.4, 8);
        const end = createOutlinedMesh(geo, logMat, 0.012, false);
        end.rotation.set(along ? 0 : Math.PI / 2, 0, along ? Math.PI / 2 : 0);
        end.position.set(cx + sd * (5.0 - (along ? 0 : 0.17)), y, cz + (along ? (cz > -10 ? -0.17 : 0.17) : 0));
        lodge.add(end);
      }
    });
    // schilddak met een kleine overstek
    const roof = createOutlinedMesh(hipRoofGeo(11.4, 9.4, 2.5), roofMat, 0.05);
    roof.position.set(cx, WALL_H, -10.5);
    lodge.add(roof);
    box(lodge, 11.5, 0.22, 9.5, trimMat, cx, WALL_H - 0.05, -10.5);
    // veldstenen in de gevel
    fieldStones(lodge, cx - 4.8, cx + 4.8, 0.45, STONE_H - 0.2, -6.5 + 0.03, 9);
    fieldStones(lodge, -14.3, -6.7, 0.45, STONE_H - 0.2, cx + sd * 5.03, 4, sd > 0 ? 'x+' : 'x-');
    // ramen: boven drie, beneden twee (voor), en op de kopgevel en achterkant
    [7.6, 10.5, 13.4].forEach((x) => addWindow(lodge, sd * x, 4.55, -6.5 + 0.02, 1.0, 1.2));
    [8.4, 12.8].forEach((x) => addWindow(lodge, sd * x, 1.75, -6.5 + 0.02, 1.2, 1.1));
    [-8.6, -12.4].forEach((z) => addWindow(lodge, sd * 15.52, 4.55, z, 1.0, 1.2, sd > 0 ? 'x+' : 'x-'));
    addWindow(lodge, sd * 15.52, 1.75, -10.5, 1.2, 1.1, sd > 0 ? 'x+' : 'x-');
    [8.2, 12.8].forEach((x) => addWindow(lodge, sd * x, 4.55, -14.52, 1.0, 1.2, -1));
    // bank op het terras voor de vleugel (los, omrijdbaar)
    const bench = new THREE.Group();
    const seatGeo = new THREE.CylinderGeometry(0.24, 0.26, 2.2, 8);
    seatGeo.rotateZ(Math.PI / 2);
    const seat = createOutlinedMesh(seatGeo, logMat, 0.02, false);
    seat.position.y = 0.42;
    bench.add(seat);
    const backGeo = new THREE.CylinderGeometry(0.16, 0.16, 2.2, 8);
    backGeo.rotateZ(Math.PI / 2);
    const back = createOutlinedMesh(backGeo, logMat, 0.016, false);
    back.position.set(0, 0.85, -0.25);
    bench.add(back);
    [-0.85, 0.85].forEach((bx) => box(bench, 0.14, 0.7, 0.5, logDarkMat, bx, 0.35, -0.1));
    loose(bench, sd * 10.5, 0.14, -5.4, 0, 0.9, 'Bench', 6);
  });

  // Middenstuk met de A-gevel
  const GABLE_HW = 5.5;
  const GABLE_WALL = 7.0;
  const GABLE_APEX = 12.6;
  const FRONT = -5.5;
  const BACK = -15.5;
  {
    const geo = new THREE.ExtrudeGeometry(gableShape(GABLE_HW, GABLE_WALL, GABLE_APEX), { depth: FRONT - BACK, bevelEnabled: false });
    geo.translate(0, 0, BACK);
    const body = createOutlinedMesh(geo, logMat, 0.055);
    lodge.add(body);
    box(lodge, 11.4, 0.35, 10.4, stoneMat, 0, 0.175, -10.5);
    // dakvlakken langs de schuine kanten, met overstek
    const theta = Math.atan2(GABLE_APEX - GABLE_WALL, GABLE_HW);
    const T = 0.38;
    const L = 7.4 / Math.cos(theta);
    [-1, 1].forEach((sd) => {
      const ux = sd * Math.cos(theta);
      const uy = -Math.sin(theta);
      const nx = sd * Math.sin(theta);
      const ny = Math.cos(theta);
      const slab = createOutlinedMesh(new THREE.BoxGeometry(L, T, 11.4), roofMat, 0.055);
      slab.position.set(ux * L / 2 + nx * T / 2 - sd * 0.12, GABLE_APEX + uy * L / 2 + ny * T / 2 + 0.05, -10.5);
      slab.rotation.z = -sd * theta;
      lodge.add(slab);
      // windveer (donkere rand) langs de voorkant van het dak
      const barge = createOutlinedMesh(new THREE.BoxGeometry(L, 0.42, 0.2), trimMat, 0.02, false);
      barge.position.set(slab.position.x, slab.position.y - 0.05, FRONT + 0.62);
      barge.rotation.z = slab.rotation.z;
      lodge.add(barge);
    });
    // nokbalk
    box(lodge, 0.5, 0.4, 11.6, trimMat, 0, GABLE_APEX + 0.62, -10.5);

    // Glazen pui: vijfhoek met houten kozijn en roeden
    const GL_B = STONE_H; // onderkant glas
    const glassShape = new THREE.Shape();
    const gHW = 4.3;
    const gWall = GABLE_WALL;
    const gApex = GABLE_APEX - 1.35;
    glassShape.moveTo(-gHW, GL_B);
    glassShape.lineTo(gHW, GL_B);
    glassShape.lineTo(gHW, gWall);
    glassShape.lineTo(0, gApex);
    glassShape.lineTo(-gHW, gWall);
    glassShape.closePath();
    const frameShape = new THREE.Shape();
    const f = 0.32;
    frameShape.moveTo(-gHW - f, GL_B - f);
    frameShape.lineTo(gHW + f, GL_B - f);
    frameShape.lineTo(gHW + f, gWall + f * 0.4);
    frameShape.lineTo(0, gApex + f * 1.4);
    frameShape.lineTo(-gHW - f, gWall + f * 0.4);
    frameShape.closePath();
    const frameGeo = new THREE.ExtrudeGeometry(frameShape, { depth: 0.16, bevelEnabled: false });
    const frame = createOutlinedMesh(frameGeo, trimMat, 0.03, false);
    frame.position.z = FRONT;
    lodge.add(frame);
    const glass = new THREE.Mesh(new THREE.ShapeGeometry(glassShape), warmWindowMat);
    glass.position.z = FRONT + 0.17;
    lodge.add(glass);
    // roeden: drie staande, een liggende op muurhoogte, een kleine liggende in de punt
    const mz = FRONT + 0.22;
    [-gHW / 2, 0, gHW / 2].forEach((x) => {
      const top = Math.abs(x) < 0.01 ? gApex : gWall + (gApex - gWall) * (1 - Math.abs(x) / gHW);
      box(lodge, 0.16, top - GL_B, 0.1, trimMat, x, (top + GL_B) / 2, mz, false);
    });
    box(lodge, gHW * 2, 0.16, 0.1, trimMat, 0, gWall, mz, false);
    box(lodge, gHW * 2, 0.14, 0.1, trimMat, 0, (GL_B + gWall) / 2 + 0.6, mz, false);
    // Stenen voet met de entree
    box(lodge, GABLE_HW * 2, STONE_H, 0.4, stoneMat, 0, STONE_H / 2, FRONT + 0.2);
    fieldStones(lodge, -5.2, -1.8, 0.4, STONE_H - 0.3, FRONT + 0.42, 4);
    fieldStones(lodge, 1.8, 5.2, 0.4, STONE_H - 0.3, FRONT + 0.42, 4);
    box(lodge, 2.9, 2.75, 0.2, trimMat, 0, 1.375 + 0.05, FRONT + 0.45);
    [-0.62, 0.62].forEach((dx) => {
      box(lodge, 1.1, 2.4, 0.12, logDarkMat, dx, 1.3, FRONT + 0.58);
      const pane = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.05), warmWindowMat));
      pane.position.set(dx, 1.75, FRONT + 0.65);
      lodge.add(pane);
      box(lodge, 0.08, 0.32, 0.08, makeToonMat(0xd9a640), dx > 0 ? dx - 0.42 : dx + 0.42, 1.2, FRONT + 0.68, false);
    });
    box(lodge, 3.4, 0.16, 1.4, stoneMat, 0, 0.08, FRONT + 1.05);
    // wandlantaarns naast de deur
    [-1.95, 1.95].forEach((dx) => {
      const lan = new THREE.Group();
      box(lan, 0.12, 0.5, 0.3, makeToonMat(0x2f3638), 0, 0, -0.1, false);
      const lamp = createOutlinedMesh(new THREE.BoxGeometry(0.34, 0.46, 0.34), streetLampGlow, 0.018, false, false);
      lamp.position.set(0, 0.05, 0.16);
      lan.add(lamp);
      box(lan, 0.46, 0.08, 0.46, makeToonMat(0x2f3638), 0, 0.32, 0.16);
      const halo = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), lampHaloMat);
      halo.position.set(0, 0.05, 0.16);
      halo.visible = false;
      lan.add(halo);
      nightLampHalos.push(halo);
      lan.position.set(dx, 2.25, FRONT + 0.42);
      lodge.add(lan);
    });
    // ramen op de achterkant van het middenstuk
    [-2.5, 2.5].forEach((x) => addWindow(lodge, x, 4.55, BACK - 0.02, 1.0, 1.2, -1));
    addWindow(lodge, 0, 8.4, BACK - 0.02, 1.2, 1.4, -1);
  }

  // Schoorsteen van veldsteen op de rechtervleugel
  {
    const CX = 7.6;
    const CZ = -12.6;
    box(lodge, 1.5, 10.6, 1.5, stoneMat, CX, 5.3, CZ);
    box(lodge, 1.8, 0.3, 1.8, stoneDarkMat, CX, 10.75, CZ);
    lodge.updateMatrixWorld(true);
    g.updateMatrixWorld(true);
    chimneySmokes.push({ origin: new THREE.Vector3(CX, 11.2, CZ).applyMatrix4(g.matrixWorld), timer: 0.6 });
  }

  // ---- Kanorek tegen de linker kopgevel: drie kano's ondersteboven, voor wie naar Moose Lake gaat ----
  {
    const RX = -17.3; // midden van het rek (de gevel ligt op x -15,5)
    const Y0 = -0.12; // gras naast het terras
    const rack = new THREE.Group();
    rack.position.set(RX, Y0, -10.5);
    lodge.add(rack);
    [-1.7, 1.7].forEach((rz) => {
      [-0.55, 0.55].forEach((rx) => box(rack, 0.14, 2.3, 0.14, logDarkMat, rx, 1.15, rz));
      [0.55, 1.2, 1.85].forEach((ry) => box(rack, 1.4, 0.12, 0.16, logMat, 0, ry, rz));
    });
    [['#c8321f', 0.66], ['#2f6b45', 1.31], ['#e8a33a', 1.96]].forEach(([col, ry]) => {
      // kano ondersteboven: bovenste helft van een uitgerekte bol (eerst op maat, dan omlijnen)
      const geo = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
      geo.scale(0.42, 0.3, 2.35);
      const hull = createOutlinedMesh(geo, makeToonMat(parseInt(col.slice(1), 16)), 0.02, false);
      hull.position.set(0, ry, 0);
      rack.add(hull);
      const keel = box(rack, 0.06, 0.04, 4.5, logDarkMat, 0, ry + 0.3, 0, false);
      keel.position.y = ry + 0.29;
    });
    // twee peddels tegen het rek
    [-0.6, 0.6].forEach((pz, i) => {
      const paddle = new THREE.Group();
      box(paddle, 0.06, 1.5, 0.06, logMat, 0, 0.75, 0, false);
      const blade = createOutlinedMesh(new THREE.BoxGeometry(0.2, 0.5, 0.04), makeToonMat(0xd9a640), 0.01, false);
      blade.position.y = 0.2;
      paddle.add(blade);
      paddle.position.set(-0.85, 0, pz + i * 0.2);
      paddle.rotation.z = 0.25;
      rack.add(paddle);
    });
    [-12.2, -10.5, -8.8].forEach((rz) => collide(RX, rz, 0.85));
  }

  // ---- Oprijdak met de naam ----
  {
    const ZF = -0.3; // voorkant
    const ZB = FRONT;
    const D = ZB - ZF;
    const EAVE = 4.75;
    const RIDGE = 6.6;
    // palen op stenen voeten
    [[-3.6, -0.9], [3.6, -0.9], [-3.6, -4.7], [3.6, -4.7]].forEach(([px, pz]) => {
      box(lodge, 0.8, 0.9, 0.8, stoneMat, px, 0.45, pz);
      const post = createOutlinedMesh(new THREE.CylinderGeometry(0.22, 0.24, 3.4, 10), logMat, 0.02, false);
      post.position.set(px, 0.9 + 1.7, pz);
      lodge.add(post);
      // schoren naar de balk
      const brace = createOutlinedMesh(new THREE.BoxGeometry(0.14, 1.1, 0.14), logDarkMat, 0.01, false);
      brace.position.set(px, 3.75, pz + (pz > -3 ? -0.38 : 0.38));
      brace.rotation.x = pz > -3 ? 0.75 : -0.75;
      lodge.add(brace);
      collide(px, pz, 0.5);
    });
    // langsbalken en de brede voorbalk met de naam
    [-3.6, 3.6].forEach((px) => box(lodge, 0.34, 0.4, Math.abs(D) + 0.4, logDarkMat, px, 4.5, (ZF + ZB) / 2));
    box(lodge, 8.6, 0.85, 0.4, logDarkMat, 0, 4.45, ZF);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 0.68), new THREE.MeshBasicMaterial({ map: makeNameTexture('MOOSE LAKE LODGE', 7.4, 0.68), ...SIGN_OPTS }));
    board.position.set(0, 4.45, ZF + 0.21);
    lodge.add(board);
    // elandgewei op de gevel, boven de naam (op een houten schildje)
    {
      const antlerMat = makeToonMat(0xe8c896);
      const GY = EAVE + 0.2;
      box(lodge, 0.6, 0.55, 0.12, trimMat, 0, GY + 0.3, ZF + 0.08);
      [-1, 1].forEach((sd) => {
        const geo = antlerGeo(sd);
        geo.scale(1.2, 1.2, 1);
        const ant = createOutlinedMesh(geo, antlerMat, 0.022, false);
        ant.position.set(sd * 0.1, GY + 0.05, ZF + 0.12);
        lodge.add(ant);
      });
    }
    // zadeldak met driehoekige voorgevel (met het gewei erop)
    const tri = new THREE.Shape();
    tri.moveTo(-4.3, 0);
    tri.lineTo(4.3, 0);
    tri.lineTo(0, RIDGE - EAVE - 0.05);
    tri.closePath();
    const triGeo = new THREE.ExtrudeGeometry(tri, { depth: Math.abs(D), bevelEnabled: false });
    triGeo.translate(0, 0, ZB);
    const gableFill = createOutlinedMesh(triGeo, logMat, 0.035, false);
    gableFill.position.y = EAVE + 0.1;
    lodge.add(gableFill);
    const theta = Math.atan2(RIDGE - EAVE, 4.3);
    const L = 5.2 / Math.cos(theta);
    [-1, 1].forEach((sd) => {
      const slab = createOutlinedMesh(new THREE.BoxGeometry(L, 0.3, Math.abs(D) + 0.8), roofMat, 0.04);
      slab.position.set(sd * Math.cos(theta) * L / 2 + sd * Math.sin(theta) * 0.15 - sd * 0.1, RIDGE + 0.1 - Math.sin(theta) * L / 2 + Math.cos(theta) * 0.15, (ZF + ZB) / 2 + 0.4);
      slab.rotation.z = -sd * theta;
      lodge.add(slab);
    });
    // bloembakken naast de voorste palen (los, omrijdbaar)
    [-1, 1].forEach((sd) => {
      const planter = new THREE.Group();
      box(planter, 1.4, 0.6, 0.8, logMat, 0, 0.3, 0);
      const shrub = createOutlinedMesh(new THREE.SphereGeometry(0.5, 10, 8), makeToonMat(0x3f7a4a), 0.02, false);
      shrub.scale.set(1.3, 0.8, 0.8);
      shrub.position.y = 0.75;
      planter.add(shrub);
      [-0.4, 0.05, 0.45].forEach((fx, i) => {
        const fl = createOutlinedMesh(new THREE.SphereGeometry(0.13, 8, 6), makeToonMat([0xe8661c, 0xf4c430, 0xd62839][i]), 0.01, false);
        fl.position.set(fx, 1.02, 0.2);
        planter.add(fl);
      });
      loose(planter, sd * 5.0, 0, -0.9, 0, 0.8, 'Flower box', 5);
    });
  }

  // Botsen: het gebouw als rij cirkels, de hoeken apart, de stoep bij de deur
  [-12.9, -8.1, -3.4, 0, 3.4, 8.1, 12.9].forEach((lx) => collide(lx, -10.5, 4.2));
  [-1, 1].forEach((sd) => {
    collide(sd * 14.4, -7.6, 1.2);
    collide(sd * 14.4, -13.4, 1.2);
  });
  collide(0, -14.4, 1.5);
  collide(0, -6.6, 1.4);
  collide(-3.4, -6.6, 1.2);
  collide(3.4, -6.6, 1.2);
  collide(7.6, -12.6, 1.0);

  // ---- Vuurplaats op een rond eilandje van gras ----
  {
    const FX = 0;
    const FZ = PZ;
    const curb = createOutlinedMesh(new THREE.CylinderGeometry(2.6, 2.7, 0.3, 28), stoneMat, 0.03, false, true);
    curb.position.set(FX, 0.15, FZ);
    g.add(curb);
    const lawn = new THREE.Mesh(new THREE.CylinderGeometry(2.38, 2.38, 0.32, 28), blockLawnMat);
    lawn.position.set(FX, 0.17, FZ);
    lawn.receiveShadow = true;
    g.add(lawn);
    const fire = createCampfire();
    fire.position.set(FX, 0.32, FZ);
    g.add(fire);
    collide(FX, FZ, 2.7);
    // twee boomstambanken op het eilandje
    [-1, 1].forEach((sd) => {
      const bench = new THREE.Group();
      const logGeo = new THREE.CylinderGeometry(0.26, 0.28, 1.6, 8);
      logGeo.rotateZ(Math.PI / 2);
      bench.add(createOutlinedMesh(logGeo, logMat, 0.02, false));
      loose(bench, FX + sd * 1.6, 0.58, FZ, Math.PI / 2, 0.7, 'Log', 3);
    });
  }

  // ---- Parkeervakken: vier aan elke kant van het eilandje, neus naar het gebouw ----
  {
    const Z0 = -4.9;
    const bayMidZ = Z0 + PARK_BAY_D / 2;
    [-17.0, 6.6].forEach((x0) => {
      for (let k = 0; k <= 4; k++) {
        const line = new THREE.Mesh(new THREE.PlaneGeometry(0.16, PARK_BAY_D), lineMat);
        line.rotation.x = -Math.PI / 2;
        line.position.set(x0 + k * PARK_BAY_W, 0.02, bayMidZ);
        g.add(line);
        if (k < 4) {
          // stootrand van een halve boomstam
          const stopGeo = new THREE.CylinderGeometry(0.13, 0.13, 1.6, 8);
          stopGeo.rotateZ(Math.PI / 2);
          const stop = createOutlinedMesh(stopGeo, logDarkMat, 0.012, false);
          stop.position.set(x0 + (k + 0.5) * PARK_BAY_W, 0.08, Z0 + 0.45);
          g.add(stop);
          markBay(stop, bayMidZ);
        }
      }
    });
  }

  // ---- Lantaarns bij de inrit ----
  [-1, 1].forEach((sd) => {
    const post = new THREE.Group();
    box(post, 0.34, 3.0, 0.34, logDarkMat, 0, 1.5, 0);
    box(post, 0.9, 0.12, 0.12, logDarkMat, sd * -0.3, 2.9, 0);
    const lamp = createOutlinedMesh(new THREE.BoxGeometry(0.32, 0.42, 0.32), streetLampGlow, 0.016, false, false);
    lamp.position.set(sd * -0.62, 2.55, 0);
    post.add(lamp);
    box(post, 0.44, 0.08, 0.44, makeToonMat(0x2f3638), sd * -0.62, 2.8, 0);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.8, 10, 8), lampHaloMat);
    halo.position.set(sd * -0.62, 2.55, 0);
    halo.visible = false;
    post.add(halo);
    nightLampHalos.push(halo);
    loose(post, sd * 4.6, 0, 20.8, 0, 0.5, 'Street lamp', 20);
  });

  // ---- Bord aan de weg met het logo (eigen huisstijl van de lodge, geen wegwijzer) ----
  {
    const SW = 3.6;
    const SH = 1.4;
    const sign = new THREE.Group();
    [-1, 1].forEach((sd) => {
      box(sign, 0.7, 0.6, 0.7, stoneMat, sd * (SW / 2 + 0.25), 0.3, 0);
      const post = createOutlinedMesh(new THREE.CylinderGeometry(0.17, 0.19, 2.6, 10), logMat, 0.018, false);
      post.position.set(sd * (SW / 2 + 0.25), 1.6, 0);
      sign.add(post);
    });
    box(sign, SW + 0.3, SH + 0.3, 0.16, trimMat, 0, 1.75, 0);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({
      map: logoSignTexture('lodge', { lines: ['MOOSE LAKE', 'LODGE'], worldW: SW, worldH: SH, bg: '#4a2d1a', fg: '#f7ead9' }), ...SIGN_OPTS
    }));
    face.position.set(0, 1.75, 0.09);
    sign.add(face);
    // dakje van het bord, in de stijl van het oprijdak
    const theta = 0.42;
    const L = 1.25 / Math.cos(theta);
    [-1, 1].forEach((sd) => {
      const slab = createOutlinedMesh(new THREE.BoxGeometry(L, 0.14, 0.7), roofMat, 0.02, false);
      slab.position.set(sd * Math.cos(theta) * L / 2, 3.0 - Math.sin(theta) * L / 2 + 0.36, 0);
      slab.rotation.z = -sd * theta;
      sign.add(slab);
    });
    const SX = -8.2;
    const SZ = 22.4;
    const p = toWorld(SX, SZ);
    sign.position.set(p.x, getTerrainHeight(p.x, p.z) - 0.05, p.z);
    sign.rotation.y = lot.yaw;
    scene.add(sign);
    [-1, 1].forEach((sd) => collide(SX + sd * (SW / 2 + 0.25), SZ, 0.45));
    clearPaths.push({ ...toWorld(SX, SZ + 3), r: 4 });
    // geen wegpaaltje vlak voor het bord (die staan willekeurig langs de weg)
    const front = toWorld(SX, SZ + 2.5);
    for (let i = destructibles.length - 1; i >= 0; i--) {
      const d = destructibles[i];
      if (d.label !== 'Roadside post' || Math.hypot(d.x - front.x, d.z - front.z) > 5.5) continue;
      if (d.mesh && d.mesh.parent) d.mesh.parent.remove(d.mesh);
      destructibles.splice(i, 1);
    }
  }

  // De naam op het oprijdak moet vrij te lezen zijn: geen bomen op de inrit en het plein ervoor
  [0, 4, 8, 12, 16, 20].forEach((lz) => {
    const p = toWorld(0, lz);
    clearPaths.push({ x: p.x, z: p.z, r: 5 });
  });

  // ---- Bos achter en naast de lodge ----
  {
    const used = { minLX: -24.5, maxLX: 24.5, minLZ: -17.5, maxLZ: 11 };
    const c0 = toWorld(0, -30);
    plantForestPatch({
      cx: c0.x, cz: c0.z, r: 44, seed: 11, coverage: 0.62, coreGap: 3.0, edgeGap: 4.4,
      blocked: (x, z) => {
        const lz = (x - lot.x) * s + (z - lot.z) * c;
        if (lz > 2) return true; // de kant van de weg blijft open
        if (lotBoxDist(lot, x, z, used) < edgeWobble(x, z, 1.5, 3.0)) return true;
        return ruralLots.some((o) => o !== lot && o.flatBox && lotBoxDist(o, x, z, o.flatBox) < edgeWobble(x, z, 6));
      },
      edgeDist: (x, z) => lotBoxDist(lot, x, z, used),
      edgeWidth: 6
    });
    // Voor de lodge, tussen plein en weg: hetzelfde bos, maar ijl (losse boompjes en struiken aan de bosrand).
    // Vrij blijven: het plein en het gebouw, de inrit, de weg, het bord en de lantaarns.
    const rectDist = (lx, lz, x0, x1, z0, z1) => Math.hypot(Math.max(x0 - lx, 0, lx - x1), Math.max(z0 - lz, 0, lz - z1));
    const usedDist = (lx, lz) => Math.min(
      rectDist(lx, lz, -PW, PW, -6.5, ZF),
      Math.max(0, Math.hypot(lx, lz - PZ) - PR),
      rectDist(lx, lz, -18.2, 16.3, -15.9, -4.9)
    );
    const local = (x, z) => {
      const dx = x - lot.x;
      const dz = z - lot.z;
      return [dx * c - dz * s, dx * s + dz * c];
    };
    const f0 = toWorld(0, 14);
    plantForestPatch({
      cx: f0.x, cz: f0.z, r: 30, seed: 23, coverage: 0.5, coreGap: 3.4, edgeGap: 5.5,
      blocked: (x, z) => {
        const [lx, lz] = local(x, z);
        if (lz < -2) return true; // achter de lodge zorgt het bos hierboven al voor
        if (usedDist(lx, lz) < edgeWobble(x, z, 2.0, 2.5)) return true;
        if (Math.abs(lx) < 6.5 && lz > 14) return true; // inrit
        if (Math.hypot(lx + 8.2, lz - 22.4) < 3.8 || (lz > 21 && Math.abs(lx + 8.2) < 3.2)) return true; // bord (en het zicht erop)
        if (Math.hypot(Math.abs(lx) - 4.6, lz - 20.8) < 2.0) return true; // lantaarns
        if (getClosestNetworkRoad(x, z).marginDist < 3.5) return true;
        return ruralLots.some((o) => o !== lot && o.flatBox && lotBoxDist(o, x, z, o.flatBox) < edgeWobble(x, z, 6));
      },
      edgeDist: (x, z) => usedDist(...local(x, z)),
      edgeWidth: 9
    });
  }
}
buildLodge();
