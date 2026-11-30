import { attachHeadlightBeams, attachHeadlightBulbs, attachTailLights, blueFlashMat, buildSteerableWheels, darkPushbarMat, extrudeProfile, frontSurfaceZ, headLightGlow, pwBox, pwBumpers, pwChrome, pwDark, pwDecal, pwExhaust, pwGlassMat, pwGrille, pwMirrors, pwPillarPair, pwSedanShell, pwSnow, pwTextTexture, pwWheelArches, pwWipers, redFlashMat, tireMat } from './vehicle-kit.js';

// Personenauto's: gezinsauto's in vier soorten, Woody Wagon (met kajak), taxi, politieauto, limousine en sportwagen; bagage (kajak, fiets).
import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, pineSnowCapObjects, deciduousFoliageObjects, addOutline } from '../core/scene-setup.js';

// =========================================================
// GEWONE AUTO'S (geen raceauto's): sedan, hatchback, SUV en busje, in veel kleuren.
// Carrosserie en cabine zijn zijprofielen die over de breedte zijn uitgetrokken, zodat voor- en achterruit
// schuin lopen; ramen rondom met stijlen, chromen bumpers, grille, spiegels, deurnaden en nummerplaten.
// =========================================================
export const FAMILY_CAR_COLORS = [
  0x6fb7a8, 0xf0e2c0, 0xc8373b, 0x2f4a6d, 0x7fb3d9, 0xd9a93a, 0x3f6b4a, 0xb9bdc2, 0x7a2f3a, 0xe0783a, 0x8a6a9a, 0x2b2f36
];
// Basis voor alle gewone auto's: carrosserie, cabine, ramen, deuren, chroom, lichten en wielen.
// paint: lak van de carrosserie; cabMat: lak van de cabine/het dak.
export function buildFamilyCarMesh(style = 'sedan', paintHex = 0x6fb7a8, name = 'Family Car', twoTone = false) {
  return pwCar(style, paintHex, name, twoTone);
}

// ---------- Kajak en fiets (bagage op en aan auto's) ----------
export const accDarkMat = makeToonMat(0x1d1d22);
export const accCockpitMat = makeToonMat(0x15151a);
export const accSteelMat = makeToonMat(0x9aa1a8);
export const accTireMat = makeToonMat(0x222226);
export const accSaddleMat = makeToonMat(0x2a2422);
// Kajak: spitse punten voor en achter die iets omhoog lopen, een plattere bovenkant met een ovale kuip en een
// opstaande rand eromheen. Ligt in de lengte langs z, onderkant op y = 0.
export function buildKayak(len, color, w = 0.5, h = 0.24) {
  const g = new THREE.Group();
  const pts = [];
  const N = 16;
  for (let i = 0; i <= N; i++) {
    const tt = i / N;
    pts.push(new THREE.Vector2(Math.max(0.0001, Math.pow(Math.sin(Math.PI * tt), 0.55)), (tt - 0.5) * len));
  }
  const geo = new THREE.LatheGeometry(pts, 12);
  geo.rotateX(Math.PI / 2); // lengte langs z
  geo.scale(w / 2, h / 2, 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = (2 * p.getZ(i)) / len;
    // bovenkant iets platter, onderkant rond; de punten lopen omhoog
    if (p.getY(i) > 0) p.setY(i, p.getY(i) * 0.7);
    p.setY(i, p.getY(i) + h * 0.55 * Math.pow(Math.abs(u), 4));
  }
  geo.computeVertexNormals();
  geo.translate(0, h / 2, 0);
  g.add(createOutlinedMesh(geo, makeToonMat(color), 0.02, false));
  // kuip: donker ovaal met een opstaande rand
  const deckY = h / 2 + (h / 2) * 0.7;
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.03, 18), accCockpitMat);
  hole.scale.set(w * 0.3, 1, len * 0.14);
  hole.position.set(0, deckY - 0.005, -len * 0.04);
  g.add(hole);
  const rimGeo = new THREE.TorusGeometry(1, 0.11, 5, 20);
  rimGeo.rotateX(Math.PI / 2);
  rimGeo.scale(w * 0.33, 0.25, len * 0.15); // eerst op maat, dan omlijnen
  const rim = createOutlinedMesh(rimGeo, accDarkMat, 0.008, false);
  rim.position.set(0, deckY + 0.012, -len * 0.04);
  g.add(rim);
  return g;
}
// spanband over de kajak heen (op lengtepositie z van de kajak)
export function kayakStrap(len, w, h, z) {
  const tt = 0.5 + z / len;
  const r = Math.pow(Math.sin(Math.PI * tt), 0.55);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w * r + 0.06, 0.025, 0.05), accDarkMat);
  m.position.set(0, h / 2 + (h / 2) * 0.7 * r + 0.01, z);
  return m;
}
// buisje tussen twee punten
export function accTube(a, b, r, mat) {
  const d = new THREE.Vector3().subVectors(b, a);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}
// Fiets in het x/y-vlak: achterwiel op x = -0.45, voorwiel op x = +0.45, assen op y = 0
export function buildBike(color) {
  const g = new THREE.Group();
  const frameMat = makeToonMat(color);
  const R = 0.31;
  const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
  [-0.45, 0.45].forEach((wx) => {
    const tire = createOutlinedMesh(new THREE.TorusGeometry(R, 0.04, 6, 20), accTireMat, 0.01, false);
    tire.position.x = wx;
    g.add(tire);
    const rimRing = new THREE.Mesh(new THREE.TorusGeometry(R - 0.045, 0.012, 4, 20), accSteelMat);
    rimRing.position.x = wx;
    g.add(rimRing);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI;
      const sr = R - 0.05;
      g.add(accTube(V(wx - Math.cos(a) * sr, -Math.sin(a) * sr), V(wx + Math.cos(a) * sr, Math.sin(a) * sr), 0.006, accSteelMat));
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 8), accSteelMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.x = wx;
    g.add(hub);
  });
  // frame: de klassieke ruit (achtervork, zitbuis, bovenbuis, onderbuis) en de voorvork
  const rear = V(-0.45, 0), bb = V(-0.06, -0.03), seatTop = V(-0.17, 0.4), headTop = V(0.29, 0.4), headBot = V(0.32, 0.27), front = V(0.45, 0);
  [[rear, bb, 0.018], [rear, seatTop, 0.016], [bb, seatTop, 0.024], [seatTop, headTop, 0.022], [bb, headBot, 0.026], [headBot, headTop, 0.028]]
    .forEach(([a, b2, r]) => g.add(accTube(a, b2, r, frameMat)));
  g.add(accTube(headBot, front, 0.016, accSteelMat));
  // zadel, stuur en trapper
  g.add(accTube(seatTop, V(-0.19, 0.47), 0.012, accSteelMat));
  const saddle = createOutlinedMesh(new THREE.BoxGeometry(0.2, 0.04, 0.09), accSaddleMat, 0.008, false);
  saddle.position.set(-0.19, 0.49, 0);
  g.add(saddle);
  g.add(accTube(headTop, V(0.27, 0.5), 0.014, accSteelMat));
  g.add(accTube(V(0.27, 0.5, -0.22), V(0.27, 0.5, 0.22), 0.013, accSteelMat));
  [-0.22, 0.22].forEach((z) => g.add(accTube(V(0.27, 0.5, z), V(0.27, 0.5, z + Math.sign(z) * 0.07), 0.02, accDarkMat)));
  const crank = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 10), accSteelMat);
  crank.rotation.x = Math.PI / 2;
  crank.position.set(-0.06, -0.03, 0.04);
  g.add(crank);
  g.add(accTube(V(-0.06, -0.03, 0.06), V(0.02, -0.14, 0.06), 0.012, accDarkMat));
  return g;
}
// drager aan de trekhaak met een fiets erop (dwars achter de achterklep)
export function attachRearBike(body, half, color) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const z0 = -half;
  // haak onder de bumper, mast omhoog en twee draagarmen naar achteren
  body.add(accTube(V(0, 0.42, z0 + 0.1), V(0, 0.42, z0 - 0.28), 0.035, accDarkMat));
  body.add(accTube(V(0, 0.42, z0 - 0.28), V(0, 1.12, z0 - 0.28), 0.032, accDarkMat));
  [-0.22, 0.22].forEach((x) => body.add(accTube(V(x, 1.1, z0 - 0.28), V(x, 1.1, z0 - 0.52), 0.022, accDarkMat)));
  body.add(accTube(V(-0.24, 1.1, z0 - 0.28), V(0.24, 1.1, z0 - 0.28), 0.025, accDarkMat));
  const bike = buildBike(color);
  // de bovenbuis (y ~0.4 in de fiets) hangt in de draagarmen
  bike.position.set(0.05, 1.1 - 0.4 + 0.03, z0 - 0.46);
  body.add(bike);
}
export const KAYAK_COLORS = [0xe0783a, 0xf2c230, 0xd8362f, 0x3fa7a0, 0x4f8fd0];
export const BIKE_COLORS = [0x2f8f7a, 0xd8362f, 0x3a6fc4, 0xf2c230, 0x2b2d31];

export function buildWoodyWagonMesh() {
  // De Woody Wagon, vormgegeven met dezelfde zorg als de racewagen: een klassieke houten stationwagen met een
  // ronde neus en spatborden, een rechtopstaande voorruit, een lang dak tot de achterklep, een rode onderkant,
  // houten zijpanelen in crème lijstwerk, een donkere glazen opbouw met crème dak en een houten imperiaal.
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const red = makeToonMat(0xd95136);
  const cream = makeToonMat(0xfff3de);
  const wood = makeToonMat(0xba7c45);
  const woodDark = makeToonMat(0x8a5a32);
  const dark = makeToonMat(0x1d1d22);
  const chrome = makeToonMat(0xc8ccd2);
  const glassMat = makeToonMat(0x3a5a78);

  // Carrosserie: ronde neus, bolle motorkap, rechte flank en een bijna verticale achterklep
  const bodyProfile = [
    [1.98, 0.36], [2.04, 0.6], [1.98, 0.84], [1.7, 1.0], [1.2, 1.08], [0.72, 1.12],
    [-1.6, 1.14], [-1.9, 1.1], [-1.98, 0.9], [-1.96, 0.36]
  ];
  body.add(createOutlinedMesh(extrudeProfile(bodyProfile, 2.14), red, 0.05));

  // Glazen opbouw (donker glas zoals bij de racewagen) en een crème dak erop
  const glassProfile = [[0.78, 1.08], [0.42, 1.84], [-1.72, 1.88], [-1.9, 1.08]];
  body.add(createOutlinedMesh(extrudeProfile(glassProfile, 1.84, 0.08), glassMat, 0.045));
  const roofProfile = [[0.5, 1.82], [-1.76, 1.86], [-1.8, 1.98], [0.4, 1.95]];
  body.add(createOutlinedMesh(extrudeProfile(roofProfile, 1.94, 0.06), cream, 0.035));
  // crème stijlen tussen de ruiten (A-stijl vooraan, dan B, C en D)
  [[0.52, 1.46, 0.2, -0.33], [-0.2, 1.46, 0.16, 0], [-0.98, 1.47, 0.16, 0], [-1.74, 1.47, 0.18, 0]].forEach(([z, y, d, tilt]) => {
    const pil = pwPillarPair(0.9, 0.78, d, cream);
    pil.position.set(0, y, z);
    pil.rotation.x = tilt;
    body.add(pil);
  });

  // Houten zijpanelen met crème lijstwerk (boven, onder en staanders) van het achterportier tot de achterklep
  [-1, 1].forEach((sd) => {
    const x = sd * 1.075;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 2.5), wood);
    panel.position.set(x, 0.86, -0.62);
    body.add(panel);
    [1.08, 0.64].forEach((y) => {
      const rail = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 2.56), cream), 0.015);
      rail.position.set(x, y, -0.62);
      body.add(rail);
    });
    [-1.86, -1.0, -0.15, 0.62].forEach((z) => {
      const post = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 0.07), cream), 0.012);
      post.position.set(x, 0.86, z);
      body.add(post);
    });
    // houtnerf: een paar donkere lijntjes in elk paneel
    [-1.43, -0.58, 0.24].forEach((z) => {
      const grain = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.32, 0.03), woodDark);
      grain.position.set(x, 0.86, z);
      body.add(grain);
    });
    // deurgreep, spiegel en spatbordrand boven de wielen
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.18), chrome);
    handle.position.set(sd * 1.09, 1.0, 0.4);
    body.add(handle);
    const mirror = createOutlinedMesh(new THREE.BoxGeometry(0.2, 0.12, 0.14), chrome, 0.015, false);
    mirror.position.set(sd * 1.12, 1.2, 0.62);
    body.add(mirror);
    [1.22, -1.22].forEach((wz) => {
      const arch = new THREE.Mesh(new THREE.CircleGeometry(0.58, 14, 0, Math.PI), dark);
      arch.rotation.y = sd * Math.PI / 2;
      arch.position.set(sd * 1.082, 0.48, wz);
      body.add(arch);
    });
  });

  // Voorkant: ronde koplampen in de spatborden, een verchroomde grille met spijlen en een bumper
  pwGrille(body, 0.95, 0.34, 0.66, 2.03, [-0.36, -0.18, 0, 0.18, 0.36], dark, chrome);
  [2.06, -2.03].forEach((bz) => {
    const bumper = createOutlinedMesh(new THREE.BoxGeometry(2.2, 0.16, 0.16), chrome, 0.02, false);
    bumper.position.set(0, 0.42, bz);
    body.add(bumper);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.03), makeToonMat(0xf4f1e6));
    plate.position.set(0, bz > 0 ? 0.42 : 0.62, bz + Math.sign(bz) * 0.09);
    body.add(plate);
  });
  // achterklep: houten paneel en een handgreep
  const gate = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.4, 0.04), wood);
  gate.position.set(0, 0.86, -1.985);
  body.add(gate);
  const gateHandle = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.05), chrome);
  gateHandle.position.set(0, 0.98, -2.01);
  body.add(gateHandle);

  // Houten imperiaal op het dak (latten op twee dwarsbalken)
  [-1.2, 0.0].forEach((z) => {
    const cross = addOutline(new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.08), dark), 0.014);
    cross.position.set(0, 2.02, z);
    body.add(cross);
  });
  [-0.6, -0.2, 0.2, 0.6].forEach((x) => {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 1.5), wood);
    slat.position.set(x, 2.07, -0.6);
    body.add(slat);
  });

  // Kajak op het imperiaal (buiten de winter), vastgesjord boven de twee dwarsbalken
  const board = new THREE.Group();
  const KL = 3.0;
  board.add(buildKayak(KL, 0xf2c230));
  [-0.6, 0.6].forEach((z) => board.add(kayakStrap(KL, 0.5, 0.24, z)));
  board.position.set(0.1, 2.09, -0.6);
  body.add(board);
  deciduousFoliageObjects.push(board); // in de winter weg (dan staat de kerstboom erop)
  pwWipers(body, 1.12, 0.76, -0.42, 0.44, 0.64);
  pwExhaust(body, -0.62, 0.38, -2.05);
  pwSnow(body, 1.8, 2.1, 0, 2.04, -0.62);
  pwSnow(body, 1.8, 0.9, 0, 1.14, 1.3, -0.08);

  // Kerstboom op het dak (alleen in de winter)
  const roofXmasTree = new THREE.Group();
  const rTreeCone = createOutlinedMesh(new THREE.ConeGeometry(0.68, 2.1, 7), makeToonMat(0x25633d), 0.035, false);
  rTreeCone.rotation.x = -Math.PI / 2;
  rTreeCone.position.set(0, 2.42, -0.4);
  roofXmasTree.add(rTreeCone);
  roofXmasTree.visible = false;
  body.add(roofXmasTree);
  pineSnowCapObjects.push(roofXmasTree);

  attachHeadlightBulbs(body, 0.86, 1.92, 0.7);
  attachHeadlightBeams(body, 1.95, 0.7);
  attachTailLights(body, 0.9, -1.95, 0.78);

  const { wheels, frontPivots } = buildSteerableWheels(root, [
    { x: -1.08, y: 0.48, z: 1.22, front: true },
    { x: 1.08, y: 0.48, z: 1.22, front: true },
    { x: -1.08, y: 0.48, z: -1.22, front: false },
    { x: 1.08, y: 0.48, z: -1.22, front: false }
  ]);

  return {
    root, body, wheels, frontPivots,
    name: 'Woody Wagon',
    radius: 1.45, rearAxleZ: -1.22, trackHalfW: 0.98,
    stats: { baseSpeed: 34, maxSpeed: 55, baseAccel: 38, peakAccel: 70, turnRate: 2.65, driftGripMod: 1.0, mass: 1.0 }
  };
}




// Kleine details voor de grote voertuigen (bus, vrachtwagen, sneeuwploeg, ijscowagen): spiegels, nummerplaten
// en waar nodig een bumper, zodat ze bij de nieuwe auto's passen zonder hun eigen silhouet te verliezen

// Willekeurige gewone auto (voor verkeer en parkeervakken)
export const FAMILY_NAMES = { sedan: 'Sedan', hatch: 'Hatchback', suv: 'SUV', van: 'Minivan' };
export function buildRandomFamilyCar() {
  const styles = ['sedan', 'sedan', 'hatch', 'hatch', 'suv', 'van'];
  const style = styles[Math.floor(Math.random() * styles.length)];
  const hex = FAMILY_CAR_COLORS[Math.floor(Math.random() * FAMILY_CAR_COLORS.length)];
  return buildFamilyCarMesh(style, hex, FAMILY_NAMES[style], style !== 'suv' && Math.random() < 0.25);
}







export function buildYellowTaxiMesh() {
  // Klassieke gele taxi: geblokte streep en een verlicht TAXI-bord
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const yellow = makeToonMat(0xffbe19);
  pwSedanShell(body, yellow, yellow, yellow);
  const checkDark = makeToonMat(0x26211e);
  const checkLight = makeToonMat(0xf6f2ea);
  [-1, 1].forEach((sd) => {
    for (let k = 0; k < 16; k++) {
      for (let row = 0; row < 2; row++) {
        pwBox(body, (k + row) % 2 ? checkLight : checkDark, 0.02, 0.09, 0.2, sd * 1.045, 0.58 + row * 0.09, -1.55 + k * 0.2);
      }
    }
  });
  // verlicht TAXI-bord op het dak
  const sign = createOutlinedMesh(new THREE.BoxGeometry(0.72, 0.24, 0.3), headLightGlow, 0.03, false, false);
  sign.position.set(0, 1.84, -0.3);
  body.add(sign);
  [1, -1].forEach((f) => pwDecal(body, pwTextTexture('TAXI', { w: 256, h: 96, bg: '#ffe38a', font: 70 }), 0.62, 0.2, 0, 1.84, -0.3 + f * 0.152, f > 0 ? 0 : Math.PI, false));
  attachHeadlightBulbs(body, 0.74, 1.98, 0.66);
  attachHeadlightBeams(body, 2.0, 0.66);
  attachTailLights(body, 0.8, -1.98, 0.7);
  const { wheels, frontPivots } = buildSteerableWheels(root, [
    { x: -1.02, y: 0.46, z: 1.2, front: true },
    { x: 1.02, y: 0.46, z: 1.2, front: true },
    { x: -1.02, y: 0.46, z: -1.2, front: false },
    { x: 1.02, y: 0.46, z: -1.2, front: false }
  ]);
  return {
    root, body, wheels, frontPivots,
    name: 'Yellow Cab Taxi',
    radius: 1.45, rearAxleZ: -1.2, trackHalfW: 0.96,
    stats: { baseSpeed: 37, maxSpeed: 59, baseAccel: 42, peakAccel: 78, turnRate: 2.95, driftGripMod: 0.82, mass: 0.95 }
  };
}

export function buildPoliceCruiserMesh() {
  // Sheriff-wagen: zwart met witte deuren en dak, gouden ster op de voorportieren, zwaailichtbalk, zoeklicht,
  // antenne en een duwstang voorop
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const copBlack = makeToonMat(0x23262b);
  const copWhite = makeToonMat(0xf5f7fa);
  pwSedanShell(body, copBlack, copWhite, copWhite);
  // witte portieren (voor en achter) en een gouden sheriffster midden op de voorportieren
  const starTex = (() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.translate(128, 128);
    ctx.fillStyle = '#e0b23a';
    ctx.strokeStyle = '#8a6a1e';
    ctx.lineWidth = 6;
    ctx.beginPath();
    for (let k = 0; k < 14; k++) {
      const r = k % 2 ? 50 : 116;
      const a = (k / 14) * Math.PI * 2 - Math.PI / 2;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8a6a1e';
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.fill();
    const tex = Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace });
    tex.needsUpdate = true;
    return tex;
  })();
  [-1, 1].forEach((sd) => {
    pwBox(body, copWhite, 0.02, 0.5, 1.92, sd * 1.045, 0.7, -0.24);
    // gouden ster midden op het voorportier (tussen de deurnaden op z 0,72 en -0,3)
    pwDecal(body, starTex, 0.46, 0.46, sd * 1.062, 0.74, 0.21, sd * Math.PI / 2);
  });
  // duwstang: een open frame van buizen (grille en koplampen blijven zichtbaar) met rood-blauwe lampjes
  const tube = (len, x, y, z, rotZ) => {
    const m = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 8), darkPushbarMat), 0.013);
    m.position.set(x, y, z);
    m.rotation.z = rotZ;
    body.add(m);
  };
  const barZ = frontSurfaceZ(body, 0, 0.6, 2.1) + 0.2;
  [-0.42, 0.42].forEach((x) => {
    tube(0.62, x, 0.6, barZ, 0);
    const arm = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.24), darkPushbarMat), 0.01);
    arm.position.set(x, 0.48, barZ - 0.12);
    body.add(arm);
  });
  tube(0.95, 0, 0.88, barZ, Math.PI / 2);
  tube(0.95, 0, 0.55, barZ, Math.PI / 2);
  [[-0.2, redFlashMat], [0.2, blueFlashMat]].forEach(([x, m]) => pwBox(body, m, 0.22, 0.06, 0.05, x, 0.88, barZ + 0.04));
  // zwaailichtbalk op een voetje
  pwBox(body, pwDark, 1.4, 0.07, 0.34, 0, 1.75, -0.3);
  const redBar = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.2, 0.3), redFlashMat);
  redBar.position.set(-0.34, 1.88, -0.3);
  body.add(redBar);
  const blueBar = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.2, 0.3), blueFlashMat);
  blueBar.position.set(0.34, 1.88, -0.3);
  body.add(blueBar);
  const sirenLight = new THREE.PointLight(0xff2222, 0, 22);
  sirenLight.position.set(0, 2.6, 0);
  root.add(sirenLight);
  // zoeklicht bij de voorruit en een antenne op de kofferklep
  const spot = createOutlinedMesh(new THREE.CylinderGeometry(0.09, 0.11, 0.18, 8), pwChrome, 0.012, false);
  spot.rotation.x = Math.PI / 2;
  spot.position.set(-1.12, 1.12, 0.62);
  body.add(spot);
  pwBox(body, pwDark, 0.025, 0.9, 0.025, 0.6, 1.45, -1.7);
  attachHeadlightBulbs(body, 0.74, 1.98, 0.66);
  attachHeadlightBeams(body, 2.0, 0.66);
  attachTailLights(body, 0.8, -1.98, 0.7);
  const { wheels, frontPivots } = buildSteerableWheels(root, [
    { x: -1.06, y: 0.46, z: 1.25, front: true },
    { x: 1.06, y: 0.46, z: 1.25, front: true },
    { x: -1.06, y: 0.46, z: -1.25, front: false },
    { x: 1.06, y: 0.46, z: -1.25, front: false }
  ]);
  return {
    root, body, wheels, frontPivots, redBar, blueBar, sirenLight,
    isPoliceModel: true, playerSirenOn: true,
    name: 'Sheriff Interceptor',
    radius: 1.55, rearAxleZ: -1.25, trackHalfW: 1.0,
    stats: { baseSpeed: 39, maxSpeed: 63, baseAccel: 45, peakAccel: 85, turnRate: 2.85, driftGripMod: 0.88, mass: 1.25 }
  };
}

// Lading in de laadbak van een pickup: elke pickup krijgt iets eigens
export const PW_CARS = {
  sedan: {
    W: 2.0, wheelZ: 1.3, wy: 0.46, radius: 1.5, mass: 1.0,
    body: [[2.08, 0.38], [2.12, 0.62], [2.04, 0.86], [1.7, 0.96], [0.85, 1.0], [-1.2, 1.02], [-1.8, 1.0], [-2.06, 0.92], [-2.08, 0.38]],
    glass: [[0.82, 0.98], [0.32, 1.7], [-0.9, 1.72], [-1.35, 1.0]],
    roof: [[0.38, 1.68], [-0.94, 1.7], [-0.97, 1.8], [0.34, 1.78]],
    pillars: [[0.58, -0.6], [-0.3, 0], [-1.13, 0.7]], doors: [0.78, -0.3, -1.25], roofY: 1.8, roofZ: -0.3, roofL: 1.2, hoodY: 1.0, hoodZ: 1.3
  },
  hatch: {
    W: 1.95, wheelZ: 1.1, wy: 0.46, radius: 1.32, mass: 0.85,
    body: [[1.78, 0.38], [1.82, 0.62], [1.74, 0.86], [1.4, 0.97], [0.7, 1.0], [-1.7, 1.02], [-1.8, 0.95], [-1.78, 0.38]],
    glass: [[0.68, 0.98], [0.2, 1.72], [-1.5, 1.74], [-1.72, 1.0]],
    roof: [[0.26, 1.7], [-1.52, 1.72], [-1.55, 1.82], [0.22, 1.8]],
    pillars: [[0.45, -0.6], [-0.45, 0], [-1.6, 0.25]], doors: [0.62, -0.45], roofY: 1.82, roofZ: -0.65, roofL: 1.6, hoodY: 1.0, hoodZ: 1.05
  },
  suv: {
    W: 2.1, wheelZ: 1.35, wy: 0.5, radius: 1.6, mass: 1.35,
    body: [[2.12, 0.44], [2.16, 0.75], [2.08, 1.02], [1.75, 1.12], [1.0, 1.16], [-2.1, 1.18], [-2.15, 1.08], [-2.13, 0.44]],
    glass: [[0.98, 1.14], [0.55, 1.95], [-1.95, 1.96], [-2.05, 1.16]],
    roof: [[0.6, 1.93], [-1.97, 1.94], [-1.99, 2.04], [0.56, 2.03]],
    pillars: [[0.78, -0.5], [-0.15, 0], [-1.1, 0], [-1.98, 0.1]], doors: [0.92, -0.15, -1.15], roofY: 2.04, roofZ: -0.7, roofL: 2.3, hoodY: 1.16, hoodZ: 1.5
  },
  van: {
    W: 2.1, wheelZ: 1.42, wy: 0.46, radius: 1.62, mass: 1.4,
    body: [[2.18, 0.42], [2.22, 0.7], [2.14, 0.95], [1.9, 1.05], [1.6, 1.08], [-2.18, 1.1], [-2.22, 1.0], [-2.2, 0.42]],
    glass: [[1.62, 1.06], [0.95, 2.08], [-2.08, 2.1], [-2.16, 1.08]],
    roof: [[1.0, 2.06], [-2.1, 2.08], [-2.12, 2.2], [0.96, 2.18]],
    pillars: [[1.3, -0.85], [0.45, 0], [-0.65, 0], [-1.6, 0], [-2.1, 0]], doors: [1.55, 0.4, -0.7], roofY: 2.2, roofZ: -0.55, roofL: 3.0, hoodY: 1.08, hoodZ: 1.9
  }
};
// persoonlijkheid: af en toe iets op of aan de auto
export function pwCarAccessory(body, D, half) {
  const r = Math.random();
  const rack = () => [-0.6, 0.6].forEach((x) => pwBox(body, pwDark, 0.06, 0.06, D.roofL * 0.9, x, D.roofY + 0.05, D.roofZ));
  if (r < 0.14) {
    // dakkoffer
    rack();
    const box = createOutlinedMesh(new THREE.CapsuleGeometry(0.28, D.roofL * 0.6, 4, 8), makeToonMat(0x3a3f45), 0.02, false);
    box.rotation.x = Math.PI / 2;
    box.scale.set(1.3, 1, 0.55);
    box.position.set(0, D.roofY + 0.2, D.roofZ);
    body.add(box);
  } else if (r < 0.24) {
    // kajak op twee dwarsdragers, vastgesjord
    rack();
    const KL = D.roofL + 1.0;
    [-1, 1].forEach((s) => pwBox(body, pwDark, 1.4, 0.05, 0.07, 0, D.roofY + 0.1, D.roofZ + s * D.roofL * 0.3));
    const kayak = buildKayak(KL, KAYAK_COLORS[Math.floor(Math.random() * KAYAK_COLORS.length)]);
    [-1, 1].forEach((s) => kayak.add(kayakStrap(KL, 0.5, 0.24, s * D.roofL * 0.3)));
    kayak.position.set(0.15, D.roofY + 0.125, D.roofZ);
    body.add(kayak);
  } else if (r < 0.34) {
    // koffers onder een spanband
    rack();
    [[-0.3, 0x7a2f3a], [0.3, 0x2f4a6d]].forEach(([x, c]) => pwBox(body, makeToonMat(c), 0.5, 0.3, 0.7, x, D.roofY + 0.21, D.roofZ, 0.015));
    pwBox(body, pwDark, 1.2, 0.03, 0.06, 0, D.roofY + 0.37, D.roofZ);
  } else if (r < 0.44) {
    // fiets op een drager aan de trekhaak
    attachRearBike(body, half, BIKE_COLORS[Math.floor(Math.random() * BIKE_COLORS.length)]);

  }
}
export function pwCar(style, paintHex, name, twoTone) {
  const D = PW_CARS[style] || PW_CARS.sedan;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paint = makeToonMat(paintHex);
  const roofMat = twoTone ? makeToonMat(0xf4f1ea) : paint;
  const W = D.W;
  const half = D.body[0][0];
  body.add(createOutlinedMesh(extrudeProfile(D.body, W), paint, 0.05));
  body.add(createOutlinedMesh(extrudeProfile(D.glass, W - 0.3, 0.08), pwGlassMat, 0.045));
  body.add(createOutlinedMesh(extrudeProfile(D.roof, W - 0.24, 0.05), roofMat, 0.035));
  const gy0 = D.glass[0][1];
  const gy1 = D.glass[1][1];
  D.pillars.forEach(([z, tilt]) => {
    const p = pwPillarPair((W - 0.3) / 2, gy1 - gy0 + 0.02, 0.15, roofMat);
    p.position.set(0, (gy0 + gy1) / 2, z);
    p.rotation.x = tilt;
    body.add(p);
  });
  [-1, 1].forEach((sd) => {
    D.doors.forEach((z) => pwBox(body, pwDark, 0.02, D.hoodY - 0.45, 0.03, sd * (W / 2 + 0.005), (D.hoodY + 0.45) / 2 + 0.02, z));
    D.doors.slice(0, 2).forEach((z) => pwBox(body, pwChrome, 0.04, 0.04, 0.16, sd * (W / 2 + 0.01), D.hoodY - 0.12, z - 0.3));
  });
  if (style === 'van') [-1, 1].forEach((sd) => pwBox(body, pwDark, 0.03, 0.04, 1.4, sd * (W / 2 + 0.01), D.hoodY + 0.05, -0.2));
  if (style === 'suv') {
    [-0.65, 0.65].forEach((x) => pwBox(body, pwDark, 0.06, 0.06, D.roofL * 0.9, x, D.roofY + 0.05, D.roofZ));
    const spare = createOutlinedMesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 12), tireMat, 0.03, false);
    spare.rotation.x = Math.PI / 2;
    spare.position.set(0, 0.85, -half - 0.16);
    body.add(spare);
  }
  pwWheelArches(body, W / 2 + 0.005, [D.wheelZ, -D.wheelZ], D.wy, 0.58);
  pwMirrors(body, W / 2 + 0.06, D.hoodY + 0.08, D.glass[0][0] - 0.12, paint);
  pwBumpers(body, W + 0.06, D.body[0][1] + 0.04, half + 0.08, -half - 0.06);
  pwGrille(body, W * 0.42, 0.2, (D.body[1][1] + D.body[2][1]) / 2, half + 0.03, [-0.24, -0.08, 0.08, 0.24]);
  pwWipers(body, D.glass[0][1] + 0.02, D.glass[0][0] - 0.02, -0.4, 0.42, 0.62);
  pwExhaust(body, -0.6, D.body[0][1], -half - 0.02);
  pwSnow(body, W - 0.4, D.roofL, 0, D.roofY, D.roofZ);
  pwSnow(body, W - 0.4, 0.8, 0, D.hoodY + 0.06, D.hoodZ, -0.06);
  pwCarAccessory(body, D, half);
  attachHeadlightBulbs(body, D.body[1][1] + 0.12, half + 0.01, W / 2 - 0.34);
  attachHeadlightBeams(body, half, W / 2 - 0.34);
  attachTailLights(body, D.hoodY - 0.16, -half - 0.02, W / 2 - 0.3);
  const wx = W / 2 + 0.03;
  const { wheels, frontPivots } = buildSteerableWheels(root, [
    { x: -wx, y: D.wy, z: D.wheelZ, front: true },
    { x: wx, y: D.wy, z: D.wheelZ, front: true },
    { x: -wx, y: D.wy, z: -D.wheelZ, front: false },
    { x: wx, y: D.wy, z: -D.wheelZ, front: false }
  ]);
  return {
    root, body, wheels, frontPivots,
    name,
    radius: D.radius, rearAxleZ: -D.wheelZ, trackHalfW: W / 2 - 0.05,
    stats: { baseSpeed: 33, maxSpeed: 54, baseAccel: 36, peakAccel: 66, turnRate: 2.6, driftGripMod: 1.0, mass: D.mass }
  };
}

// ---------- Vrachtwagen: cabine met grote grille, laadbak met bedrijfsnaam ----------
// ---------- Statige limousine voor de villa (klassieke Britse luxe, zonder merk) ----------
export function buildLimousineMesh() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const navy = makeToonMat(0x16171b); // zwart: oogt het luxst
  const silver = makeToonMat(0xc9ccd2);
  const W = 2.12;
  // lange motorkap, hoge flank en een rechtopstaande voorkant
  const bodyProfile = [[2.5, 0.4], [2.56, 0.75], [2.53, 1.12], [2.32, 1.19], [1.0, 1.23], [-1.6, 1.25], [-2.3, 1.21], [-2.5, 1.05], [-2.52, 0.4]];
  body.add(createOutlinedMesh(extrudeProfile(bodyProfile, W), navy, 0.055));
  body.add(createOutlinedMesh(extrudeProfile([[0.98, 1.21], [0.7, 1.92], [-1.22, 1.94], [-1.62, 1.23]], W - 0.3, 0.08), pwGlassMat, 0.045));
  body.add(createOutlinedMesh(extrudeProfile([[0.74, 1.9], [-1.26, 1.92], [-1.29, 2.03], [0.7, 2.01]], W - 0.22, 0.05), navy, 0.035));
  [[0.85, -0.38], [-0.25, 0], [-1.42, 0.55]].forEach(([z, tilt]) => {
    const p = pwPillarPair((W - 0.3) / 2, 0.72, 0.16, navy);
    p.position.set(0, 1.57, z);
    p.rotation.x = tilt;
    body.add(p);
  });
  // zilveren biesje langs de flank, chromen sierlijst en deurnaden met grepen
  [-1, 1].forEach((sd) => {
    pwBox(body, silver, 0.025, 0.035, 4.6, sd * (W / 2 + 0.006), 1.1, 0);
    pwBox(body, pwChrome, 0.025, 0.05, 4.6, sd * (W / 2 + 0.006), 0.55, 0);
    [0.95, -0.25, -1.45].forEach((z) => pwBox(body, pwDark, 0.02, 0.62, 0.03, sd * (W / 2 + 0.005), 0.83, z));
    [0.75, -0.45].forEach((z) => pwBox(body, pwChrome, 0.04, 0.04, 0.18, sd * (W / 2 + 0.012), 1.02, z));
  });
  // hoge verchroomde grille met spijlen en een dennenboompje als motorkapfiguur
  pwBox(body, pwChrome, 0.78, 0.62, 0.12, 0, 0.88, 2.55, 0.02);
  pwBox(body, pwDark, 0.62, 0.5, 0.05, 0, 0.88, 2.6);
  for (let k = 0; k < 7; k++) pwBox(body, pwChrome, 0.035, 0.48, 0.06, -0.27 + k * 0.09, 0.88, 2.62);
  const ornament = createOutlinedMesh(new THREE.ConeGeometry(0.06, 0.18, 6), pwChrome, 0.01, false);
  ornament.position.set(0, 1.3, 2.48);
  body.add(ornament);
  pwBumpers(body, W + 0.06, 0.44, 2.6, -2.58);
  pwWheelArches(body, W / 2 + 0.005, [1.6, -1.6], 0.5, 0.6);
  pwMirrors(body, W / 2 + 0.07, 1.3, 0.85);
  pwWipers(body, 1.23, 0.96, -0.25, 0.44, 0.66);
  pwExhaust(body, -0.6, 0.4, -2.55);
  pwSnow(body, W - 0.4, 1.8, 0, 2.03, -0.27);
  pwSnow(body, W - 0.4, 1.2, 0, 1.24, 1.75, -0.03);
  attachHeadlightBulbs(body, 0.9, 2.62, 0.72);
  attachHeadlightBeams(body, 2.56, 0.72);
  attachTailLights(body, 0.95, -2.5, 0.8);
  const { wheels, frontPivots } = buildSteerableWheels(root, [
    { x: -1.08, y: 0.5, z: 1.6, front: true },
    { x: 1.08, y: 0.5, z: 1.6, front: true },
    { x: -1.08, y: 0.5, z: -1.6, front: false },
    { x: 1.08, y: 0.5, z: -1.6, front: false }
  ]);
  // witte banden (klassieke whitewalls)
  const wwGeo = new THREE.TorusGeometry(0.33, 0.045, 6, 18);
  const wwMat = makeToonMat(0xf4f1ea);
  wheels.forEach((w) => [-1, 1].forEach((sd) => {
    const ring = new THREE.Mesh(wwGeo, wwMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.x = sd * 0.215;
    w.add(ring);
  }));
  return {
    root, body, wheels, frontPivots,
    name: 'Villa Limousine',
    isRaceCar: false,
    radius: 1.7, rearAxleZ: -1.6, trackHalfW: 1.0,
    stats: { baseSpeed: 36, maxSpeed: 58, baseAccel: 38, peakAccel: 70, turnRate: 2.4, driftGripMod: 0.95, mass: 1.6 }
  };
}

export function buildSportsCarMesh(paintHex = 0xd62839, label = 'Pine Racer GT', number = 7) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paint = makeToonMat(paintHex);
  const white = makeToonMat(0xf6f2ea, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const dark = makeToonMat(0x1d1d22);
  const chrome = makeToonMat(0xc8ccd2);
  const glassMat = makeToonMat(0x3a5a78);

  // Carrosserie: lage neus, glooiende motorkap, brede heupen en een kort opgewipt staartje
  const bodyProfile = [
    [2.35, 0.34], [2.42, 0.52], [2.2, 0.68], [1.6, 0.82], [0.8, 0.92],
    [-0.2, 0.96], [-1.2, 0.98], [-1.9, 0.98], [-2.25, 1.04], [-2.36, 0.86], [-2.3, 0.34]
  ];
  const shell = createOutlinedMesh(extrudeProfile(bodyProfile, 2.08), paint, 0.05);
  body.add(shell);

  // Glazen koepel met een gelakt dak erop
  const cabinProfile = [[0.85, 0.9], [0.05, 1.4], [-0.85, 1.44], [-1.45, 1.22], [-1.75, 0.96]];
  const cabin = createOutlinedMesh(extrudeProfile(cabinProfile, 1.62, 0.1), glassMat, 0.045);
  body.add(cabin);
  // wissers onderaan de schuine voorruit (die ligt ~58 graden achterover)
  pwWipers(body, 0.95, 0.8, -1.0, 0.4, 0.56);
  const roofProfile = [[0.0, 1.44], [-0.85, 1.48], [-1.35, 1.32], [-1.3, 1.26], [-0.85, 1.42], [0.02, 1.38]];
  const roof = addOutline(new THREE.Mesh(extrudeProfile(roofProfile, 1.5, 0.04), paint), 0.028);
  body.add(roof);

  // Twee witte racestrepen over motorkap, dak en achterdek (lichtjes boven de lak)
  [-0.3, 0.3].forEach((sx) => {
    const stripeHood = new THREE.Mesh(extrudeProfile(bodyProfile, 0.24, 0), white);
    stripeHood.scale.set(1, 1.012, 1.004);
    stripeHood.position.x = sx;
    body.add(stripeHood);
    const stripeRoof = new THREE.Mesh(extrudeProfile(roofProfile, 0.24, 0), white);
    stripeRoof.scale.set(1, 1.01, 1);
    stripeRoof.position.x = sx;
    body.add(stripeRoof);
  });

  // Zwarte dorpels, grille met luchthappers, diffuser en uitlaten
  [-1, 1].forEach((side) => {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 2.4), dark);
    skirt.position.set(side * 1.06, 0.38, 0);
    body.add(skirt);
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.5), dark);
    intake.position.set(side * 1.05, 0.66, -0.95);
    body.add(intake);
    const mirror = createOutlinedMesh(new THREE.BoxGeometry(0.22, 0.12, 0.16), paint, 0.015, false);
    mirror.position.set(side * 0.92, 1.05, 0.62);
    body.add(mirror);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.22, 8), chrome);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(side * 0.45, 0.42, -2.36);
    body.add(pipe);
    (body.userData.exhausts = body.userData.exhausts || []).push(new THREE.Vector3(side * 0.45, 0.42, -2.5));
  });
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.16, 0.08), dark);
  grille.position.set(0, 0.48, 2.42);
  body.add(grille);
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.06, 0.3), dark);
  splitter.position.set(0, 0.3, 2.38);
  body.add(splitter);
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.14, 0.12), dark);
  diffuser.position.set(0, 0.36, -2.34);
  body.add(diffuser);

  // number 0 = gewone straatauto: geen startnummers en geen achtervleugel
  const street = number === 0;
  pwSnow(body, 1.2, 0.9, 0, 1.47, -0.42);
  pwSnow(body, 1.4, 0.8, 0, 0.92, 1.35, -0.12);
  // Startnummer op de deuren
  const numCanvas = document.createElement('canvas');
  numCanvas.width = 128;
  numCanvas.height = 128;
  const nctx = numCanvas.getContext('2d');
  nctx.fillStyle = '#ffffff';
  nctx.beginPath();
  nctx.arc(64, 64, 60, 0, Math.PI * 2);
  nctx.fill();
  nctx.fillStyle = '#1d1d22';
  nctx.font = '900 76px system-ui, sans-serif';
  nctx.textAlign = 'center';
  nctx.textBaseline = 'middle';
  nctx.fillText(String(number), 64, 70);
  const numMat = new THREE.MeshBasicMaterial({ map: Object.assign(new THREE.CanvasTexture(numCanvas), { colorSpace: THREE.SRGBColorSpace }), transparent: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false });
  if (!street) [-1, 1].forEach((side) => {
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), numMat);
    disc.position.set(side * 1.1, 0.66, 0.15);
    disc.rotation.y = side * Math.PI / 2;
    body.add(disc);
  });

  // Achtervleugel op twee steunen
  if (!street) {
  const wing = createOutlinedMesh(new THREE.BoxGeometry(2.05, 0.07, 0.5), dark, 0.03, false);
  wing.position.set(0, 1.45, -2.05);
  wing.rotation.x = -0.08;
  body.add(wing);
  }
  if (!street) [-1, 1].forEach((side) => {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.55), paint);
    plate.position.set(side * 1.04, 1.42, -2.05);
    body.add(plate);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.48, 0.16), dark);
    strut.position.set(side * 0.62, 1.2, -2.0);
    body.add(strut);
  });

  attachHeadlightBulbs(body, 0.66, 2.36, 0.68);
  attachHeadlightBeams(body, 2.4, 0.68);
  attachTailLights(body, 0.82, -2.34, 0.72);

  const { wheels, frontPivots } = buildSteerableWheels(root, [
    { x: -1.04, y: 0.42, z: 1.45, front: true },
    { x: 1.04, y: 0.42, z: 1.45, front: true },
    { x: -1.04, y: 0.42, z: -1.45, front: false },
    { x: 1.04, y: 0.42, z: -1.45, front: false }
  ]);

  return {
    root, body, wheels, frontPivots,
    name: label,
    isRaceCar: !street,
    radius: 1.5, rearAxleZ: -1.45, trackHalfW: 0.98,
    stats: street
      ? { baseSpeed: 36, maxSpeed: 58, baseAccel: 40, peakAccel: 74, turnRate: 2.8, driftGripMod: 0.9, mass: 1.0 }
      : { baseSpeed: 44, maxSpeed: 74, baseAccel: 52, peakAccel: 100, turnRate: 3.05, driftGripMod: 0.86, mass: 1.0 }
  };
}

