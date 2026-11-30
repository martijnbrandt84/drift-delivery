import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, pineSnowCapObjects, deciduousFoliageObjects } from './scene-setup.js';
import {
  TOWN_ELEV, lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, valleyCurve, getValleyBaseElev, getValleyBridgeAtU,
  ringCurve, getRingBaseElev, getRingBridgeAtU, timberTrail, connectorRoads, branchRoads
} from './roads.js';
import { ruralLots } from './water-lots.js';
import { warmWindowMat } from './town.js';

// =========================================================
// VOERTUIG-FABRIEK (MET ZICHTBARE NACHT-KOPLAMPKEGELS!)
// =========================================================
const tireMat = makeToonMat(0x302622);
const hubMat = makeToonMat(0xf5d48e);
const headLightGlow = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
const redFlashMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
const blueFlashMat = new THREE.MeshBasicMaterial({ color: 0x2288ff });
const amberFlashMat = new THREE.MeshBasicMaterial({ color: 0xffb703 });
const darkPushbarMat = makeToonMat(0x222024);

// lichtbundel: de punt van de kegel ligt precies in de koplamp (oorsprong), de bundel waaiert naar voren uit
export const beamConeGeo = new THREE.ConeGeometry(1.85, 8.5, 12, 1, true);
beamConeGeo.rotateX(-Math.PI / 2);
beamConeGeo.translate(0, 0, 4.25);
const beamConeMat = new THREE.MeshBasicMaterial({
  color: 0xfff2ba,
  transparent: true,
  opacity: 0.16,
  side: THREE.DoubleSide,
  depthWrite: false
});
export const allVehicleNightBeams = [];
export const vehicleLightState = { night: false };

function attachHeadlightBeams(bodyGroup, frontZ, lateralOffset = 0.68) {
  // elke bundel begint in zijn eigen koplamp (plek die attachHeadlightBulbs heeft vastgelegd) en schijnt
  // licht omlaag naar de weg
  const lamps = bodyGroup.userData.headlightPos || [-lateralOffset, lateralOffset].map((lx) => ({ x: lx, y: 0.78, z: frontZ }));
  lamps.forEach((lamp) => {
    const beam = new THREE.Mesh(beamConeGeo, beamConeMat);
    beam.position.set(lamp.x, lamp.y, lamp.z + 0.04);
    beam.rotation.x = 0.07;
    beam.scale.x = 0.55;
    beam.visible = false;
    bodyGroup.add(beam);
    allVehicleNightBeams.push(beam);
  });
}

const headlightBulbGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.08, 14);
headlightBulbGeo.rotateX(Math.PI / 2); // vlakke ronde lens die naar voren kijkt
const headlightRimGeo = new THREE.TorusGeometry(0.18, 0.03, 6, 16);
const headlightRimMat = makeToonMat(0xc8ccd2);
// De lens komt precies op de voorkant van de carrosserie te zitten: we zoeken die vlak bij de opgegeven z
// (afgeronde neuzen lopen vaak iets verder door dan de oude, hoekige maten)
const headlightRay = new THREE.Raycaster();
const headlightRayDir = new THREE.Vector3(0, 0, -1);
function frontSurfaceHit(bodyGroup, x, y, z) {
  bodyGroup.updateMatrixWorld(true);
  headlightRay.set(new THREE.Vector3(x, y, z + 3), headlightRayDir);
  const hits = headlightRay.intersectObjects(bodyGroup.children, true);
  for (const h of hits) {
    if (h.point.z < z - 0.6 || h.point.z > z + 0.6) continue; // niet de schuif van de sneeuwploeg e.d.
    const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new THREE.Vector3(0, 0, 1);
    if (n.z < 0.2) n.set(0, 0, 1);
    return { z: h.point.z, normal: n };
  }
  return { z, normal: new THREE.Vector3(0, 0, 1) };
}
function frontSurfaceZ(bodyGroup, x, y, z) {
  return frontSurfaceHit(bodyGroup, x, y, z).z;
}
const lensAxis = new THREE.Vector3(0, 0, 1);
function attachHeadlightBulbs(bodyGroup, y, z, lateralOffset = 0.68) {
  [-lateralOffset, lateralOffset].forEach((lx) => {
    // de lens volgt de schuinte van de neus (bij een aflopende motorkap ligt hij iets achterover)
    const hit = frontSurfaceHit(bodyGroup, lx, y, z);
    const n = hit.normal;
    const hl = new THREE.Mesh(headlightBulbGeo, headLightGlow);
    hl.quaternion.setFromUnitVectors(lensAxis, n);
    hl.position.set(lx, y, hit.z).addScaledVector(n, 0.025);
    bodyGroup.add(hl);
    const rim = new THREE.Mesh(headlightRimGeo, headlightRimMat);
    rim.quaternion.copy(hl.quaternion);
    rim.position.set(lx, y, hit.z).addScaledVector(n, 0.045);
    bodyGroup.add(rim);
    (bodyGroup.userData.headlightPos = bodyGroup.userData.headlightPos || []).push({ x: hl.position.x, y: hl.position.y, z: hl.position.z });
  });
}

const tailLightGlow = new THREE.MeshBasicMaterial({ color: 0xd81f1f });
const tailLightGeo = new THREE.SphereGeometry(0.15, 7, 7);
function attachTailLights(bodyGroup, y, z, lateralOffset = 0.68) {
  [-lateralOffset, lateralOffset].forEach((lx) => {
    const tl = new THREE.Mesh(tailLightGeo, tailLightGlow);
    tl.position.set(lx, y, z);
    bodyGroup.add(tl);
    (bodyGroup.userData.tails = bodyGroup.userData.tails || []).push(tl);
  });
}

// Lichten aan/uit per auto: geparkeerde auto's hebben in het donker hun lichten uit
const headLightOffMat = makeToonMat(0xd9d3bd);
const tailLightOffMat = makeToonMat(0x6e1d1d);
export function setVehicleLights(veh, on) {
  if (!veh || !veh.body) return;
  veh.lightsOn = on;
  veh.body.traverse((ch) => {
    if (ch.geometry === beamConeGeo) {
      ch.userData.lightsOn = on;
      ch.visible = on && vehicleLightState.night;
    } else if (ch.geometry === headlightBulbGeo) {
      ch.material = on ? headLightGlow : headLightOffMat;
    } else if (ch.geometry === tailLightGeo) {
      ch.material = on ? tailLightGlow : tailLightOffMat;
    }
  });
}

const sharedWheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.42, 10);
sharedWheelGeo.rotateZ(Math.PI / 2);
const sharedHubGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.45, 8);
sharedHubGeo.rotateZ(Math.PI / 2);

function buildSteerableWheels(parentGroup, specs) {
  const wheels = [];
  const frontPivots = [];
  specs.forEach((ws) => {
    const piv = new THREE.Group();
    piv.position.set(ws.x, ws.y, ws.z);
    const spin = new THREE.Group();
    spin.add(createOutlinedMesh(sharedWheelGeo, tireMat, 0.04, false));
    spin.add(new THREE.Mesh(sharedHubGeo, hubMat));
    piv.add(spin);
    parentGroup.add(piv);
    wheels.push(spin);
    if (ws.front) frontPivots.push(piv);
  });
  return { wheels, frontPivots };
}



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
const accDarkMat = makeToonMat(0x1d1d22);
const accCockpitMat = makeToonMat(0x15151a);
const accSteelMat = makeToonMat(0x9aa1a8);
const accTireMat = makeToonMat(0x222226);
const accSaddleMat = makeToonMat(0x2a2422);
// Kajak: spitse punten voor en achter die iets omhoog lopen, een plattere bovenkant met een ovale kuip en een
// opstaande rand eromheen. Ligt in de lengte langs z, onderkant op y = 0.
function buildKayak(len, color, w = 0.5, h = 0.24) {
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
function kayakStrap(len, w, h, z) {
  const tt = 0.5 + z / len;
  const r = Math.pow(Math.sin(Math.PI * tt), 0.55);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w * r + 0.06, 0.025, 0.05), accDarkMat);
  m.position.set(0, h / 2 + (h / 2) * 0.7 * r + 0.01, z);
  return m;
}
// buisje tussen twee punten
function accTube(a, b, r, mat) {
  const d = new THREE.Vector3().subVectors(b, a);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}
// Fiets in het x/y-vlak: achterwiel op x = -0.45, voorwiel op x = +0.45, assen op y = 0
function buildBike(color) {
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
function attachRearBike(body, half, color) {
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
const KAYAK_COLORS = [0xe0783a, 0xf2c230, 0xd8362f, 0x3fa7a0, 0x4f8fd0];
const BIKE_COLORS = [0x2f8f7a, 0xd8362f, 0x3a6fc4, 0xf2c230, 0x2b2d31];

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
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 2.56), cream);
      rail.position.set(x, y, -0.62);
      body.add(rail);
    });
    [-1.86, -1.0, -0.15, 0.62].forEach((z) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 0.07), cream);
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
    const cross = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.08), dark);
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
const FAMILY_NAMES = { sedan: 'Sedan', hatch: 'Hatchback', suv: 'SUV', van: 'Minivan' };
export function buildRandomFamilyCar() {
  const styles = ['sedan', 'sedan', 'hatch', 'hatch', 'suv', 'van'];
  const style = styles[Math.floor(Math.random() * styles.length)];
  const hex = FAMILY_CAR_COLORS[Math.floor(Math.random() * FAMILY_CAR_COLORS.length)];
  return buildFamilyCarMesh(style, hex, FAMILY_NAMES[style], style !== 'suv' && Math.random() < 0.25);
}







// Gestroomlijnde sportwagen (raceauto voor de Ronde van Pinewood):
// zijprofiel als vorm, in de breedte geëxtrudeerd met afgeronde randen
function extrudeProfile(points, width, bevel = 0.08) {
  const shape = new THREE.Shape();
  points.forEach(([z, y], i) => (i ? shape.lineTo(z, y) : shape.moveTo(z, y)));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4
  });
  // vorm-x = lengte (auto-z), extrusie = breedte (auto-x), gecentreerd
  geo.rotateY(-Math.PI / 2);
  geo.translate((width - bevel * 2) * 0.5, 0, 0);
  return geo;
}

// =========================================================
// PINEWOOD-ONTWERP VOOR VOERTUIGEN (gedeelde onderdelen)
// Vorm via uitgewerkte zijprofielen met afgeronde randen (zoals de racewagen), donker glas met gelakt dak,
// en per voertuig sfeer: opschriften, spullen, sneeuw in de winter, uitlaatwolkjes, remlichten en ruitenwissers.
// =========================================================
const pwGlassMat = makeToonMat(0x3a5a78);
const pwDark = makeToonMat(0x1d1d22);
const pwChrome = makeToonMat(0xc8ccd2);
const pwPlate = makeToonMat(0xf4f1e6);
const pwSnowMat = makeToonMat(0xf4f8fb);
// doorsnede [[x, y], ...] uittrekken over de lengte (z), gecentreerd: voor ronde daken van bussen
// raamstijl als twee smalle strookjes aan de zijkanten (een stijl over de hele breedte zou de voorruit bedekken)
function pwPillarPair(halfX, h, d, mat) {
  const g = new THREE.Group();
  [-1, 1].forEach((sd) => {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, d), mat);
    s.position.x = sd * halfX;
    g.add(s);
  });
  return g;
}
// grille op de voorkant van de carrosserie (zoekt de voorkant op, net als de koplampen)
function pwGrille(body, w, h, y, zGuess, bars = [], backMat = pwDark, barMat = pwChrome) {
  const z = frontSurfaceZ(body, 0, y, zGuess) + 0.01;
  pwBox(body, backMat, w, h, 0.05, 0, y, z);
  bars.forEach((x) => pwBox(body, barMat, 0.045, h - 0.04, 0.06, x, y, z + 0.015));
}
function extrudeCross(points, length, bevel = 0.06) {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: length - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
  geo.translate(0, 0, -(length - bevel * 2) / 2);
  return geo;
}
function pwBox(body, mat, w, h, d, x, y, z, outline = 0) {
  const m = outline ? createOutlinedMesh(new THREE.BoxGeometry(w, h, d), mat, outline, false) : new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  body.add(m);
  return m;
}
// tekst op een vlak (opschriften, borden); lit = zelf oplichtend (bordjes die 's nachts branden)
function pwTextTexture(text, { w = 512, h = 128, bg = null, fg = '#1d1b19', font = 64 } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.fillStyle = fg;
  ctx.font = `900 ${font}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 3, w - 16);
  const tex = Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace });
  tex.needsUpdate = true;
  return tex;
}
function pwDecal(body, tex, w, h, x, y, z, rotY, transparent = true) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  body.add(m);
  return m;
}
// sneeuwlaagje (alleen zichtbaar in de winter)
function pwSnow(body, w, d, x, y, z, tilt = 0) {
  const s = new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, d), pwSnowMat);
  s.position.set(x, y + 0.035, z);
  s.rotation.x = tilt;
  s.visible = false;
  body.add(s);
  pineSnowCapObjects.push(s);
  return s;
}
// uitlaat: chromen pijpje; de plek wordt onthouden voor uitlaatwolkjes bij optrekken
function pwExhaust(body, x, y, z, dir = -1) {
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 8), pwChrome);
  pipe.rotation.x = Math.PI / 2;
  pipe.position.set(x, y, z);
  body.add(pipe);
  (body.userData.exhausts = body.userData.exhausts || []).push(new THREE.Vector3(x, y, z + dir * 0.15));
}
// ruitenwissers onderaan de voorruit; ze bewegen als het regent
function pwWipers(body, y, z, tilt, spread = 0.42, len = 0.62) {
  [-spread, spread * 0.25].forEach((x) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    pivot.rotation.x = tilt;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(len, 0.03, 0.03), pwDark);
    arm.position.x = len / 2;
    pivot.add(arm);
    body.add(pivot);
    (body.userData.wipers = body.userData.wipers || []).push(pivot);
  });
}
function pwWheelArches(body, halfX, wheelZs, y = 0.48, r = 0.58) {
  const geo = new THREE.CircleGeometry(r, 14, 0, Math.PI);
  [-1, 1].forEach((sd) => wheelZs.forEach((wz) => {
    const a = new THREE.Mesh(geo, pwDark);
    a.rotation.y = sd * Math.PI / 2;
    a.position.set(sd * halfX, y, wz);
    body.add(a);
  }));
}
function pwMirrors(body, x, y, z, mat = pwChrome) {
  [-1, 1].forEach((sd) => {
    const m = createOutlinedMesh(new THREE.BoxGeometry(0.2, 0.12, 0.14), mat, 0.015, false);
    m.position.set(sd * x, y, z);
    body.add(m);
  });
}
function pwBumpers(body, w, y, zf, zr, mat = pwChrome) {
  [zf, zr].forEach((bz) => {
    pwBox(body, mat, w, 0.16, 0.16, 0, y, bz, 0.02);
    pwBox(body, pwPlate, 0.46, 0.14, 0.03, 0, bz > 0 ? y : y + 0.2, bz + Math.sign(bz) * 0.09);
  });
}
// klassieke sedan-romp (taxi, politie): profiel van neus tot kofferklep, glazen koepel en gelakt dak
const PW_SEDAN = {
  body: [[2.0, 0.36], [2.06, 0.6], [1.98, 0.82], [1.62, 0.93], [0.78, 0.99], [-1.15, 1.01], [-1.72, 0.99], [-1.98, 0.9], [-2.0, 0.36]],
  glass: [[0.74, 0.97], [0.26, 1.62], [-0.86, 1.64], [-1.3, 0.99]],
  roof: [[0.32, 1.6], [-0.9, 1.62], [-0.93, 1.72], [0.28, 1.7]]
};
function pwSedanShell(body, paint, roofMat, pillarMat, W = 2.08) {
  body.add(createOutlinedMesh(extrudeProfile(PW_SEDAN.body, W), paint, 0.05));
  body.add(createOutlinedMesh(extrudeProfile(PW_SEDAN.glass, W - 0.3, 0.08), pwGlassMat, 0.045));
  body.add(createOutlinedMesh(extrudeProfile(PW_SEDAN.roof, W - 0.24, 0.05), roofMat, 0.035));
  // A-, B- en C-stijl
  [[0.5, 1.3, 0.16, -0.62], [-0.28, 1.31, 0.14, 0], [-1.08, 1.3, 0.16, 0.78]].forEach(([z, y, d, tilt]) => {
    const p = pwPillarPair((W - 0.3) / 2, 0.66, d, pillarMat);
    p.position.set(0, y, z);
    p.rotation.x = tilt;
    body.add(p);
  });
  // deurnaden en grepen
  [-1, 1].forEach((sd) => {
    [0.72, -0.3, -1.2].forEach((z) => pwBox(body, pwDark, 0.02, 0.5, 0.03, sd * (W / 2 + 0.005), 0.72, z));
    [0.5, -0.5].forEach((z) => pwBox(body, pwChrome, 0.04, 0.04, 0.16, sd * (W / 2 + 0.01), 0.9, z));
  });
  pwWheelArches(body, W / 2 + 0.005, [1.2, -1.2], 0.46);
  pwMirrors(body, W / 2 + 0.06, 1.06, 0.68);
  pwBumpers(body, W + 0.06, 0.42, 2.08, -2.06);
  // grille
  pwGrille(body, 0.9, 0.24, 0.66, 2.05, [-0.3, -0.1, 0.1, 0.3]);
  pwWipers(body, 1.0, 0.74, -0.15);
  pwExhaust(body, -0.6, 0.38, -2.06);
  // sneeuw op dak, motorkap en kofferklep
  pwSnow(body, W - 0.36, 1.12, 0, 1.78, -0.3);
  pwSnow(body, W - 0.4, 0.8, 0, 1.05, 1.25, -0.06);
  pwSnow(body, W - 0.4, 0.5, 0, 1.08, -1.45);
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
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 8), darkPushbarMat);
    m.position.set(x, y, z);
    m.rotation.z = rotZ;
    body.add(m);
  };
  const barZ = frontSurfaceZ(body, 0, 0.6, 2.1) + 0.2;
  [-0.42, 0.42].forEach((x) => {
    tube(0.62, x, 0.6, barZ, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.24), darkPushbarMat);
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
// Hond van de boer: zittend in de laadbak, rond en zacht zoals de andere dieren, met comic-ogen (zonder
// lichtpuntje), flaporen, halsband, tong uit de bek en een staart die over de bodem kwispelt
const dogFurMat = makeToonMat(0xc88a4a);
const dogEarMat = makeToonMat(0x8a5530);
const dogMuzzleMat = makeToonMat(0xecd0a4);
const dogNoseMat = makeToonMat(0x1d1612);
const dogCollarMat = makeToonMat(0xc8262f);
const dogTongueMat = makeToonMat(0xe57a8a);
const dogEyeWhiteMat = makeToonMat(0xffffff);
const dogPupilMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
function buildPickupDog() {
  const dog = new THREE.Group();
  // de vorm wordt eerst op maat gemaakt en daarna pas omlijnd: zo is de lijn overal even dik (een geschaalde
  // eenheidsbol zou zijn lijn mee laten krimpen)
  const blob = (mat, sx, sy, sz, x, y, z, rx = 0, rz = 0, ol = 0.015) => {
    const geo = new THREE.SphereGeometry(1, 16, 12);
    geo.scale(sx, sy, sz);
    const m = createOutlinedMesh(geo, mat, ol, false);
    m.position.set(x, y, z);
    m.rotation.set(rx, 0, rz);
    dog.add(m);
    return m;
  };
  // achterlijf en dijen (zittend), borst rechtop
  blob(dogFurMat, 0.2, 0.17, 0.24, 0, 0.17, -0.08);
  [-1, 1].forEach((sd) => {
    blob(dogFurMat, 0.075, 0.13, 0.16, sd * 0.14, 0.14, -0.02);
    blob(dogFurMat, 0.06, 0.04, 0.1, sd * 0.13, 0.035, 0.1);
  });
  blob(dogFurMat, 0.16, 0.27, 0.17, 0, 0.38, 0.05, 0.22);
  // voorpoten
  [-1, 1].forEach((sd) => {
    const leg = createOutlinedMesh(new THREE.CylinderGeometry(0.042, 0.048, 0.34, 8), dogFurMat, 0.012, false);
    leg.position.set(sd * 0.08, 0.17, 0.17);
    dog.add(leg);
    blob(dogFurMat, 0.055, 0.04, 0.08, sd * 0.08, 0.025, 0.21);
  });
  // kop met snuit, neus, tong en flaporen
  blob(dogFurMat, 0.14, 0.13, 0.145, 0, 0.68, 0.13);
  blob(dogMuzzleMat, 0.085, 0.065, 0.1, 0, 0.635, 0.25, 0, 0, 0.011);
  blob(dogNoseMat, 0.035, 0.028, 0.03, 0, 0.665, 0.345, 0, 0, 0.008);
  blob(dogTongueMat, 0.032, 0.055, 0.018, 0.01, 0.57, 0.31, 0.25, 0, 0.008);
  [-1, 1].forEach((sd) => blob(dogEarMat, 0.04, 0.11, 0.075, sd * 0.135, 0.65, 0.1, 0, sd * 0.28, 0.011));
  // comic-ogen: witte oogbol met zwarte pupil, ruim uit elkaar
  [-1, 1].forEach((sd) => {
    const eye = createOutlinedMesh(new THREE.SphereGeometry(0.036, 14, 10), dogEyeWhiteMat, 0.009, false, false);
    eye.position.set(sd * 0.062, 0.725, 0.235);
    dog.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 8), dogPupilMat);
    pupil.scale.set(1, 1, 0.5);
    pupil.position.set(sd * 0.064, 0.722, 0.268);
    dog.add(pupil);
  });
  // halsband
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.02, 6, 16), dogCollarMat);
  collar.position.set(0, 0.54, 0.1);
  collar.rotation.x = Math.PI / 2 + 0.35;
  dog.add(collar);
  // staart die over de bodem van de laadbak ligt
  const tailCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.1, -0.28), new THREE.Vector3(0.1, 0.05, -0.4), new THREE.Vector3(0.24, 0.04, -0.4)]);
  const tail = createOutlinedMesh(new THREE.TubeGeometry(tailCurve, 8, 0.03, 6, false), dogFurMat, 0.012, false);
  dog.add(tail);
  return dog;
}

function pwPickupCargo(body, bedMid, bedLen, y) {
  const r = Math.random();
  // binnenmaat van de laadbak (wanden van 0,12 m, voorwand en klep van 0,1 m): de lading blijft daarbinnen
  const IN_X = 0.94;
  const IN_F = bedMid + bedLen / 2 - 0.1;
  const IN_B = bedMid - bedLen / 2 + 0.13;
  const inLen = IN_F - IN_B;
  const inMid = (IN_F + IN_B) / 2;
  if (r < 0.2) {
    // hooibalen: twee in de lengte naast elkaar, een derde dwars erbovenop
    const hay = makeToonMat(0xd9b45a);
    [-1, 1].forEach((sd) => pwBox(body, hay, 0.86, 0.46, inLen - 0.04, sd * 0.47, y + 0.23, inMid, 0.02));
    pwBox(body, hay, 1.5, 0.42, 0.62, 0, y + 0.46 + 0.21, inMid, 0.02);
  } else if (r < 0.4) {
    // gereedschapskist dwars tegen de voorwand en een ladder erop (een ladder steekt achter uit, zoals echt)
    pwBox(body, makeToonMat(0xb8bcc2), IN_X * 2 - 0.04, 0.32, 0.46, 0, y + 0.16, IN_F - 0.25, 0.02);
    // de ladder ligt op de kist en de klep: hij begint bij de voorwand (niet in de achterruit) en steekt achter uit
    const LL = 2.1;
    const ladderMid = IN_F - LL / 2;
    [-0.3, 0.3].forEach((x) => pwBox(body, makeToonMat(0xd8d2c4), 0.06, 0.06, LL, x, y + 0.42, ladderMid, 0.012));
    for (let k = 0; k < 5; k++) pwBox(body, makeToonMat(0xd8d2c4), 0.6, 0.05, 0.05, 0, y + 0.42, IN_F - 0.15 - k * 0.45, 0.012);
  } else if (r < 0.55) {
    // kerstbomen (alleen in de winter) en anders verhuisdozen
    const tree = new THREE.Group();
    [-0.4, 0.4].forEach((x) => {
      const cone = createOutlinedMesh(new THREE.ConeGeometry(0.35, 1.6, 7), makeToonMat(0x2f5e3a), 0.02, false);
      cone.rotation.x = Math.PI / 2;
      cone.position.set(x, y + 0.35, bedMid);
      tree.add(cone);
    });
    tree.visible = false;
    body.add(tree);
    pineSnowCapObjects.push(tree);
    // kartonnen dozen met een plakbandstrook, netjes binnen de bak (twee achteraan, één voorin, één erbovenop)
    const card = makeToonMat(0xc79a62);
    const tape = makeToonMat(0xe8d6b0);
    const box = (w, h, d, x, z, yy) => {
      pwBox(body, card, w, h, d, x, yy + h / 2, z, 0.02);
      pwBox(body, tape, w + 0.01, 0.012, 0.1, x, yy + h + 0.006, z);
    };
    box(0.62, 0.48, 0.56, -0.5, IN_B + 0.3, y);
    box(0.56, 0.42, 0.5, 0.45, IN_B + 0.27, y);
    box(0.7, 0.4, 0.5, -0.1, IN_F - 0.27, y);
    box(0.46, 0.34, 0.42, -0.45, IN_B + 0.32, y + 0.48);
  } else if (r < 0.7) {
    // de hond van de boer, zittend achterin en kijkend naar voren
    const dog = buildPickupDog();
    dog.position.set(0.42, y, inMid - 0.1);
    dog.rotation.y = -0.25;
    dog.scale.setScalar(1.15);
    body.add(dog);
  } else if (r < 0.85) {
    // melkbussen
    const can = makeToonMat(0xc9ced4);
    [[-0.5, -0.38], [0, -0.38], [0.5, -0.38], [-0.25, 0.28]].forEach(([x, dz]) => {
      const c = createOutlinedMesh(new THREE.CylinderGeometry(0.2, 0.2, 0.55, 10), can, 0.015, false);
      c.position.set(x, y + 0.28, inMid + dz);
      body.add(c);
    });
  }
  // anders: lege laadbak
}

export function buildPickupTruckMesh(paintHex = 0x3f78a8, label = 'V8 Pickup') {
  // Pickup: lange neus met spatborden, cabine met donker glas, laadbak met wanden en klep, trekhaak,
  // spatlappen en wisselende lading
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paint = makeToonMat(paintHex);
  const W = 2.2;
  const bodyProfile = [[2.15, 0.42], [2.2, 0.68], [2.1, 0.96], [1.7, 1.1], [1.0, 1.14], [-2.12, 1.14], [-2.18, 0.92], [-2.16, 0.42]];
  body.add(createOutlinedMesh(extrudeProfile(bodyProfile, W), paint, 0.055));
  body.add(createOutlinedMesh(extrudeProfile([[0.98, 1.12], [0.6, 1.84], [-0.42, 1.86], [-0.56, 1.12]], W - 0.3, 0.08), pwGlassMat, 0.045));
  body.add(createOutlinedMesh(extrudeProfile([[0.64, 1.82], [-0.44, 1.84], [-0.46, 1.95], [0.6, 1.93]], W - 0.24, 0.05), paint, 0.035));
  [[0.78, 1.48, 0.16, -0.5], [-0.5, 1.49, 0.16, 0]].forEach(([z, y, d, tilt]) => {
    const p = pwPillarPair((W - 0.3) / 2, 0.72, d, paint);
    p.position.set(0, y, z);
    p.rotation.x = tilt;
    body.add(p);
  });
  // laadbak
  const bedFront = -0.66;
  const bedBack = -2.12;
  const bedLen = bedFront - bedBack;
  const bedMid = (bedFront + bedBack) / 2;
  pwBox(body, pwDark, W - 0.26, 0.04, bedLen, 0, 1.16, bedMid);
  [-1, 1].forEach((sd) => {
    pwBox(body, paint, 0.12, 0.4, bedLen, sd * (W / 2 - 0.06), 1.34, bedMid, 0.025);
    pwBox(body, pwDark, 0.13, 0.05, bedLen, sd * (W / 2 - 0.06), 1.55, bedMid);
  });
  pwBox(body, paint, W, 0.4, 0.1, 0, 1.34, bedBack + 0.05, 0.025);
  pwBox(body, paint, W, 0.4, 0.1, 0, 1.34, bedFront, 0.025);
  pwBox(body, pwChrome, 0.34, 0.05, 0.04, 0, 1.44, bedBack - 0.01);
  pwPickupCargo(body, bedMid, bedLen, 1.16);
  // deuren, wielkasten, spiegels, bumpers, grille, trekhaak en spatlappen
  [-1, 1].forEach((sd) => {
    [0.95, -0.55].forEach((z) => pwBox(body, pwDark, 0.02, 0.6, 0.03, sd * (W / 2 + 0.005), 0.82, z));
    pwBox(body, pwChrome, 0.04, 0.04, 0.16, sd * (W / 2 + 0.01), 1.0, -0.3);
    pwBox(body, pwDark, 0.04, 0.32, 0.22, sd * 0.95, 0.42, -1.72);
  });
  pwWheelArches(body, W / 2 + 0.005, [1.35, -1.35], 0.48, 0.6);
  pwMirrors(body, W / 2 + 0.1, 1.2, 0.85);
  pwBumpers(body, W + 0.04, 0.46, 2.27, -2.24);
  pwGrille(body, 1.1, 0.3, 0.74, 2.2, [-0.4, -0.2, 0, 0.2, 0.4]);
  const hitch = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), pwChrome);
  hitch.position.set(0, 0.42, -2.42);
  body.add(hitch);
  pwWipers(body, 1.14, 0.98, -0.3, 0.45, 0.66);
  pwExhaust(body, 0.7, 0.4, -2.16);
  pwSnow(body, W - 0.4, 0.95, 0, 2.0, 0.08);
  pwSnow(body, W - 0.4, 1.0, 0, 1.18, 1.6, -0.08);
  attachHeadlightBulbs(body, 0.82, 2.12, 0.74);
  attachHeadlightBeams(body, 2.15, 0.74);
  attachTailLights(body, 0.9, -2.17, 0.84);
  const { wheels, frontPivots } = buildSteerableWheels(root, [
    { x: -1.08, y: 0.48, z: 1.35, front: true },
    { x: 1.08, y: 0.48, z: 1.35, front: true },
    { x: -1.08, y: 0.48, z: -1.35, front: false },
    { x: 1.08, y: 0.48, z: -1.35, front: false }
  ]);
  return {
    root, body, wheels, frontPivots,
    name: label,
    radius: 1.6, rearAxleZ: -1.35, trackHalfW: 1.02,
    stats: { baseSpeed: 35, maxSpeed: 57, baseAccel: 40, peakAccel: 74, turnRate: 2.55, driftGripMod: 0.9, mass: 1.35 }
  };
}

export function buildSchoolBusMesh() {
  // Klassieke gele schoolbus: neus met bolle spatborden, bak met ronde daklijn, rij donkere ruiten met gele
  // stijlen, zwarte sierlijsten, opschrift, verlicht SCHOOL BUS-bord met knipperlichten, uitklapbaar stopbord,
  // klapdeur, spiegels op armen, nooddeur en zwarte bumpers
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const busYellow = makeToonMat(0xf5a618);
  const black = makeToonMat(0x1d1b19);
  // neus: zijprofiel met ronde motorkap
  body.add(createOutlinedMesh(extrudeProfile([[3.3, 0.5], [3.34, 0.95], [3.2, 1.38], [2.8, 1.58], [1.9, 1.62], [1.9, 0.5]], 2.2), busYellow, 0.055));
  // bak: doorsnede met ronde dakranden, uitgetrokken over de lengte
  const cross = [[-1.22, 0.55], [1.22, 0.55], [1.24, 2.35], [1.05, 2.6], [-1.05, 2.6], [-1.24, 2.35]];
  const coach = createOutlinedMesh(extrudeCross(cross, 5.2, 0.06), busYellow, 0.06);
  coach.position.z = -0.65;
  body.add(coach);
  // zijruiten (donker glas) met gele stijlen, sierlijsten en opschrift
  [-1, 1].forEach((sd) => {
    for (let k = 0; k < 7; k++) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.6), pwGlassMat);
      pane.rotation.y = sd * Math.PI / 2;
      pane.position.set(sd * 1.305, 1.95, 1.25 - k * 0.62);
      body.add(pane);
    }
    [2.36, 1.56, 0.98].forEach((y) => pwBox(body, black, 0.03, 0.07, 5.1, sd * 1.305, y, -0.65));
    pwDecal(body, pwTextTexture('PINEWOOD SCHOOL DISTRICT', { w: 1024, h: 96, font: 62 }), 3.6, 0.34, sd * 1.312, 1.27, -1.0, sd * Math.PI / 2);
  });
  // voorkant van de bak: voorruit in twee delen, verlicht bord en knipperlichten
  [-0.5, 0.5].forEach((x) => {
    const ws = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.72), pwGlassMat);
    ws.position.set(x, 2.0, 1.962);
    body.add(ws);
  });
  pwBox(body, busYellow, 0.08, 0.74, 0.03, 0, 2.0, 1.965);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.28), new THREE.MeshBasicMaterial({ map: pwTextTexture('SCHOOL BUS', { w: 256, h: 64, bg: '#1d1b19', fg: '#ffcf3a', font: 42 }), toneMapped: false }));
  sign.position.set(0, 2.42, 1.965);
  body.add(sign);
  const flashers = [];
  [[-1.0, redFlashMat], [-0.76, amberFlashMat], [0.76, amberFlashMat], [1.0, redFlashMat]].forEach(([x, m]) => flashers.push(pwBox(body, m, 0.16, 0.16, 0.06, x, 2.42, 1.975)));
  // neus: grille, bumper, koplampen in de spatborden
  pwBox(body, black, 1.1, 0.5, 0.05, 0, 0.98, 3.33);
  [-0.4, -0.2, 0, 0.2, 0.4].forEach((x) => pwBox(body, pwChrome, 0.05, 0.46, 0.06, x, 0.98, 3.35));
  pwBox(body, black, 2.3, 0.24, 0.2, 0, 0.55, 3.42, 0.02);
  pwBox(body, pwPlate, 0.5, 0.14, 0.03, 0, 0.55, 3.53);
  // klapdeur rechtsvoor
  [1.6, 1.25].forEach((z) => {
    const d = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 1.5), pwGlassMat);
    d.rotation.y = Math.PI / 2;
    d.position.set(1.306, 1.35, z);
    body.add(d);
  });
  pwBox(body, black, 0.03, 1.6, 0.05, 1.31, 1.35, 1.42);
  // stopbord links op een scharnier (klapt uit als de bus stilstaat)
  const stopArm = new THREE.Group();
  stopArm.position.set(-1.33, 1.75, 1.15);
  const stopSign = createOutlinedMesh(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 8), makeToonMat(0xc8262f), 0.015, false);
  stopSign.rotation.z = Math.PI / 2;
  stopSign.rotation.x = Math.PI / 8;
  stopSign.position.z = -0.3;
  stopArm.add(stopSign);
  body.add(stopArm);
  // spiegels op armen
  [-1, 1].forEach((sd) => {
    pwBox(body, black, 0.3, 0.04, 0.04, sd * 1.38, 1.95, 2.2);
    pwBox(body, black, 0.08, 0.38, 0.18, sd * 1.53, 1.85, 2.2, 0.012);
  });
  // achterkant: nooddeur, ruiten, bumper, nummerplaat
  pwBox(body, black, 1.0, 1.75, 0.03, 0, 1.45, -3.27);
  pwBox(body, busYellow, 0.92, 1.67, 0.03, 0, 1.45, -3.28);
  [[0, 0.7], [-0.85, 0.4], [0.85, 0.4]].forEach(([x, w]) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.55), pwGlassMat);
    p.rotation.y = Math.PI;
    p.position.set(x, 1.95, -3.3);
    body.add(p);
  });
  pwBox(body, black, 2.5, 0.24, 0.2, 0, 0.6, -3.33, 0.02);
  pwBox(body, pwPlate, 0.5, 0.14, 0.03, 0, 0.6, -3.44);
  pwWipers(body, 1.66, 1.97, 0, 0.55, 0.8);
  pwExhaust(body, 0.9, 0.5, -3.3);
  pwSnow(body, 2.0, 5.0, 0, 2.6, -0.65);
  pwSnow(body, 1.9, 1.0, 0, 1.6, 2.4, -0.05);
  attachHeadlightBulbs(body, 1.05, 3.25, 0.82);
  attachHeadlightBeams(body, 3.3, 0.82);
  attachTailLights(body, 1.0, -3.3, 0.85);
  body.userData.schoolBus = { stopArm, flashers };
  const { wheels, frontPivots } = buildSteerableWheels(root, [
    { x: -1.16, y: 0.5, z: 2.1, front: true },
    { x: 1.16, y: 0.5, z: 2.1, front: true },
    { x: -1.16, y: 0.5, z: -1.95, front: false },
    { x: 1.16, y: 0.5, z: -1.95, front: false }
  ]);
  return {
    root, body, wheels, frontPivots,
    name: 'US School Bus',
    radius: 2.15, rearAxleZ: -1.95, trackHalfW: 1.12,
    stats: { baseSpeed: 30, maxSpeed: 49, baseAccel: 32, peakAccel: 60, turnRate: 2.15, driftGripMod: 0.85, mass: 2.4 }
  };
}

// Botsreactie van een ander voertuig, afhankelijk van de botssnelheid en de gewichten van beide voertuigen:
// een licht voertuig schiet harder en verder weg, helt over (bij een harde klap op twee wielen) en draait;
// een zwaar voertuig (bus, vrachtwagen) schuift maar een beetje.
//  - geparkeerd (veh.parked): het voertuig glijdt echt weg over de grond en kantelt om de wielrand
//  - rijdend (op zijn route): de carrosserie schiet opzij uit de baan en stuurt daarna terug
// impactSpeed: botssnelheid (m/s), otherKg: gewicht van wat er tegenaan komt. Geeft de snelheid terug die het
// voertuig meekrijgt (voor rook en geluid).
export function bumpVehicle(veh, dirX, dirZ, impactSpeed, otherKg = 1300) {
  if (!veh || !veh.body) return 0;
  const myKg = 1300 * (veh.stats?.mass ?? 1);
  const transfer = impactSpeed * (otherKg / (otherKg + myKg)) * 1.4; // m/s die dit voertuig meekrijgt
  if (transfer < 0.6) return 0;
  const len = Math.hypot(dirX, dirZ) || 1;
  const prev = veh.body.userData.bump;
  if (prev && prev.v > transfer * 0.8 && prev.t < 0.4) return 0; // al net geraakt
  const light = THREE.MathUtils.clamp(1300 / myKg, 0.4, 1.3);
  veh.body.userData.bump = {
    t: 0,
    x: dirX / len,
    z: dirZ / len,
    v: transfer,
    slideV: transfer, // geparkeerd: echte glijsnelheid
    spin: (Math.random() < 0.5 ? -1 : 1) * transfer * 0.12 * light,
    tilt: THREE.MathUtils.clamp((transfer - 2.5) / 9, 0, 1) * 0.85 * light, // kantelen (rad), tot op twee wielen
    shove: Math.min(3.2, transfer * transfer * 0.035), // rijdend: zo ver schiet hij opzij
    dur: 1.1 + Math.min(1.6, transfer * 0.12),
    baseY: veh.root.position.y
  };
  return transfer;
}
const bumpEuler = new THREE.Euler();
const bumpQuat = new THREE.Quaternion();
export function updateVehicleBump(veh, dt, heightAt = null) {
  const b = veh.body && veh.body.userData.bump;
  if (!b) return;
  b.t += dt;
  const k = Math.min(1, b.t / b.dur);
  const decay = 1 - k * k * (3 - 2 * k);
  const yaw = veh.root.rotation.y;
  // klaprichting in het assenstelsel van het voertuig (lx opzij, lz voor/achter)
  const lx = b.x * Math.cos(yaw) - b.z * Math.sin(yaw);
  const lz = b.x * Math.sin(yaw) + b.z * Math.cos(yaw);
  // kantelen: snel omhoog, dan terugvallen met een klein naveren
  const tp = 0.32;
  const tiltCurve = b.t < tp ? Math.sin((b.t / tp) * Math.PI / 2) : Math.max(0, 1 - (b.t - tp) / 0.45) + Math.max(0, Math.sin((b.t - tp - 0.45) * 14) * 0.15 * Math.exp(-(b.t - tp - 0.45) * 4)) * (b.t > tp + 0.45 ? 1 : 0);
  const roll = -lx * b.tilt * tiltCurve; // zijdelingse klap: om de lengteas
  const pitch = lz * b.tilt * 0.5 * tiltCurve; // klap van voren/achteren: een beetje steigeren
  if (veh.parked) {
    // echt wegglijden over de grond, met wrijving, en om de as draaien
    const fr = Math.exp(-3.2 * dt);
    b.slideV *= fr;
    b.spin *= fr;
    veh.root.position.x += b.x * b.slideV * dt;
    veh.root.position.z += b.z * b.slideV * dt;
    veh.root.rotation.y += b.spin * dt;
    const ground = heightAt ? heightAt(veh.root.position.x, veh.root.position.z) : b.baseY;
    veh.root.rotation.order = 'YXZ';
    veh.root.rotation.z = roll;
    veh.root.rotation.x = pitch;
    // kantelen om de wielrand: de kant die omhoog gaat tilt het voertuig mee
    veh.root.position.y = ground + Math.abs(Math.sin(roll)) * (veh.trackHalfW || 1) + Math.abs(Math.sin(pitch)) * 1.2;
    if (k >= 1 && b.slideV < 0.3) {
      veh.root.rotation.z = 0;
      veh.root.rotation.x = 0;
      veh.root.position.y = ground;
      veh.body.userData.bump = null;
    }
  } else {
    // rijdend: het hele voertuig (met wielen) schiet opzij uit de baan, helt over en stuurt dan terug.
    // De route zet het voertuig elk beeld opnieuw neer; de klap komt daar bovenop.
    const out = Math.min(1, b.t / 0.18) * b.shove * decay;
    veh.root.position.x += b.x * out;
    veh.root.position.z += b.z * out;
    veh.root.position.y += Math.abs(Math.sin(roll * 0.7)) * (veh.trackHalfW || 1);
    bumpEuler.set(pitch * 0.7, Math.sign(b.spin) * Math.min(0.5, Math.abs(b.spin)) * decay, roll * 0.7, 'YXZ');
    veh.root.quaternion.multiply(bumpQuat.setFromEuler(bumpEuler));
    if (k >= 1) veh.body.userData.bump = null;
  }
}

// Sfeer per frame voor een voertuig: remlichten, uitlaatwolkjes, ruitenwissers en (schoolbus) stopbord en knipperlichten.
// speed: huidige snelheid, prevSpeed: die van het vorige frame, raining: regent het
const pwBrakeMat = new THREE.MeshBasicMaterial({ color: 0xff3a2a });
const pwTmp = new THREE.Vector3();
export function updateVehicleMood(veh, dt, elapsed, speed, prevSpeed, raining, spawnSmoke) {
  const ud = veh.body.userData;
  const rawAccel = (speed - prevSpeed) / Math.max(dt, 1e-4);
  // afgevlakte versnelling; remlichten gaan pas aan bij duidelijk remmen en blijven dan even aan (geen geflikker)
  ud.accelS = THREE.MathUtils.lerp(ud.accelS ?? 0, rawAccel, Math.min(1, 6 * dt));
  const accel = ud.accelS;
  if (accel < -4.5 && speed > 0.8) ud.brakeT = 0.5;
  else ud.brakeT = Math.max(0, (ud.brakeT || 0) - dt);
  const braking = ud.brakeT > 0;
  (ud.tails || []).forEach((t) => {
    if (braking) {
      if (!t.userData.prevMat) t.userData.prevMat = t.material;
      t.material = pwBrakeMat;
      t.scale.setScalar(1.35);
    } else if (t.userData.prevMat) {
      t.material = t.userData.prevMat;
      t.userData.prevMat = null;
      t.scale.setScalar(1);
    }
  });
  // uitlaatwolkje bij optrekken
  if (accel > 2.5 && speed < 14 && ud.exhausts) {
    ud.smokeT = (ud.smokeT || 0) - dt;
    if (ud.smokeT <= 0) {
      ud.smokeT = 0.14;
      ud.exhausts.forEach((e) => {
        pwTmp.copy(e).applyMatrix4(veh.body.matrixWorld);
        spawnSmoke(pwTmp);
      });
    }
  }
  // ruitenwissers
  if (ud.wipers) {
    const a = raining && !veh.parked ? Math.sin(elapsed * 5.5) * 0.7 + 0.7 : 0;
    ud.wipers.forEach((w, i) => { w.rotation.z = i % 2 ? a : a; });
  }
  // schoolbus: stopbord uit en knipperen bij stilstand
  if (ud.schoolBus) {
    const stopped = speed < 0.4;
    const target = stopped ? -Math.PI / 2 : 0;
    ud.schoolBus.stopArm.rotation.y = THREE.MathUtils.lerp(ud.schoolBus.stopArm.rotation.y, target, Math.min(1, 4 * dt));
    const on = stopped && Math.floor(elapsed * 3) % 2 === 0;
    ud.schoolBus.flashers.forEach((f, i) => { f.visible = !stopped || (i % 2 === 0 ? on : !on); });
  }
}

// ---------- Gewone auto's (sedan, hatchback, SUV, busje) in het Pinewood-ontwerp ----------
// Per soort een eigen zijprofiel met vriendelijke verhoudingen (rechtop, korte neus), donker glas met gelakt dak.
const PW_CARS = {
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
function pwCarAccessory(body, D, half) {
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
function pwCar(style, paintHex, name, twoTone) {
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
const PW_TRUCK_BRANDS = {
  'Blue Truck': 'LAKESIDE DAIRY', 'Red Truck': 'PINEWOOD TIMBER', 'Coastal Truck': 'COASTAL FREIGHT', 'Prairie Truck': 'PRAIRIE GRAIN CO.'
};
export function buildCargoTruckMesh(cabHex = 0x3a6ea5, trailerHex = 0xf2ece1, label = 'Truck') {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const cabMat = makeToonMat(cabHex);
  const trailerMat = makeToonMat(trailerHex);
  const trimMat = makeToonMat(0xc95432);
  // cabine: neus met afgeronde voorkant, glazen opbouw en een dak
  body.add(createOutlinedMesh(extrudeProfile([[3.42, 0.45], [3.48, 1.25], [3.38, 1.75], [3.15, 1.85], [1.42, 1.85], [1.42, 0.45]], 2.36), cabMat, 0.055));
  body.add(createOutlinedMesh(extrudeProfile([[3.15, 1.83], [2.98, 2.62], [1.55, 2.64], [1.5, 1.83]], 2.16, 0.08), pwGlassMat, 0.045));
  body.add(createOutlinedMesh(extrudeProfile([[3.02, 2.6], [1.5, 2.62], [1.48, 2.88], [2.9, 2.84]], 2.24, 0.06), cabMat, 0.04));
  [[3.04, -0.2], [2.2, 0], [1.56, 0]].forEach(([z, tilt]) => {
    const p = pwPillarPair(1.08, 0.8, 0.16, cabMat);
    p.position.set(0, 2.23, z);
    p.rotation.x = tilt;
    body.add(p);
  });
  // zonneklep en markeringslichtjes op het dak
  pwBox(body, cabMat, 2.2, 0.08, 0.34, 0, 2.66, 3.12, 0.02);
  [-0.6, -0.2, 0.2, 0.6].forEach((x) => pwBox(body, amberFlashMat, 0.12, 0.06, 0.08, x, 2.9, 2.9));
  // grote chromen grille en bumper
  pwGrille(body, 1.5, 0.75, 1.15, 3.47, [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6]);
  pwBox(body, pwChrome, 2.44, 0.36, 0.3, 0, 0.62, 3.42, 0.03);
  pwBox(body, pwPlate, 0.5, 0.14, 0.03, 0, 0.62, 3.58);
  // deur met embleem, opstapje, brandstoftanks
  [-1, 1].forEach((sd) => {
    pwBox(body, pwDark, 0.02, 1.2, 0.03, sd * 1.185, 1.4, 2.1);
    pwBox(body, pwDark, 0.3, 0.06, 0.5, sd * 1.25, 0.62, 2.0);
    const tank = createOutlinedMesh(new THREE.CylinderGeometry(0.3, 0.3, 0.95, 12), pwChrome, 0.02, false);
    tank.rotation.x = Math.PI / 2;
    tank.position.set(sd * 1.05, 0.72, 0.95);
    body.add(tank);
  });
  // uitlaatpijpen naast de cabine (rookwolkjes komen bovenuit)
  [-1.24, 1.24].forEach((px) => {
    const stack = createOutlinedMesh(new THREE.CylinderGeometry(0.08, 0.09, 2.35, 7), pwChrome, 0.025, false);
    stack.position.set(px, 1.75, 1.3);
    body.add(stack);
    (body.userData.exhausts = body.userData.exhausts || []).push(new THREE.Vector3(px, 3.0, 1.3));
  });
  // laadbak met licht afgeronde dakranden, sierstreep, bedrijfsnaam en achterdeuren
  const box = createOutlinedMesh(extrudeCross([[-1.26, 0.7], [1.26, 0.7], [1.26, 2.86], [1.16, 3.0], [-1.16, 3.0], [-1.26, 2.86]], 4.7, 0.05), trailerMat, 0.06);
  box.position.z = -1.05;
  body.add(box);
  const brand = PW_TRUCK_BRANDS[label] || 'PINEWOOD FREIGHT';
  [-1, 1].forEach((sd) => {
    pwBox(body, trimMat, 0.03, 0.24, 4.5, sd * 1.32, 1.35, -1.05);
    pwDecal(body, pwTextTexture(brand, { w: 1024, h: 128, fg: '#2b2f36', font: 92 }), 3.8, 0.48, sd * 1.325, 2.15, -1.05, sd * Math.PI / 2);
  });
  [-0.6, 0.6].forEach((x) => {
    pwBox(body, trailerMat, 1.16, 2.15, 0.04, x, 1.84, -3.42, 0.015);
    pwBox(body, pwChrome, 0.05, 0.6, 0.05, x * 0.25, 1.6, -3.45);
  });
  pwBox(body, pwDark, 0.02, 2.15, 0.05, 0, 1.84, -3.44);
  [-0.95, 0.95].forEach((x) => [-1.98, -0.12].forEach((z) => pwBox(body, pwDark, 0.04, 0.4, 0.3, x, 0.42, z - 0.55)));
  pwBox(body, pwDark, 2.4, 0.2, 0.2, 0, 0.6, -3.5, 0.02);
  pwBox(body, pwPlate, 0.5, 0.14, 0.03, 0, 0.6, -3.62);
  // spiegels op armen, ruitenwissers, sneeuw
  [-1, 1].forEach((sd) => {
    pwBox(body, pwDark, 0.35, 0.04, 0.04, sd * 1.32, 2.2, 3.0);
    pwBox(body, pwDark, 0.08, 0.45, 0.2, sd * 1.5, 2.1, 3.0, 0.012);
  });
  pwWipers(body, 1.86, 3.14, -0.2, 0.55, 0.85);
  pwSnow(body, 2.2, 4.5, 0, 3.0, -1.05);
  pwSnow(body, 2.0, 1.3, 0, 2.86, 2.2);
  attachHeadlightBulbs(body, 0.98, 3.46, 0.88);
  attachHeadlightBeams(body, 3.46, 0.88);
  attachTailLights(body, 1.02, -3.47, 0.98);
  const { wheels, frontPivots } = buildSteerableWheels(root, [
    { x: -1.22, y: 0.48, z: 2.55, front: true },
    { x: 1.22, y: 0.48, z: 2.55, front: true },
    { x: -1.22, y: 0.48, z: -0.35, front: false },
    { x: 1.22, y: 0.48, z: -0.35, front: false },
    { x: -1.22, y: 0.48, z: -2.25, front: false },
    { x: 1.22, y: 0.48, z: -2.25, front: false }
  ]);
  return {
    root, body, wheels, frontPivots,
    name: label,
    radius: 2.3, rearAxleZ: -2.25, trackHalfW: 1.18,
    stats: { baseSpeed: 28, maxSpeed: 46, baseAccel: 28, peakAccel: 54, turnRate: 2.0, driftGripMod: 0.82, mass: 2.9 }
  };
}

// ---------- Sneeuwploeg: oranje werkwagen met gebogen schuif, strooibak en zwaailicht ----------
export function buildSnowplowMesh() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const orange = makeToonMat(0xe8641c);
  const steel = makeToonMat(0x525b66);
  body.add(createOutlinedMesh(extrudeProfile([[2.42, 0.45], [2.48, 1.1], [2.3, 1.45], [1.5, 1.52], [-1.95, 1.52], [-1.98, 0.45]], 2.3), orange, 0.055));
  body.add(createOutlinedMesh(extrudeProfile([[1.48, 1.5], [1.3, 2.35], [-0.32, 2.37], [-0.36, 1.5]], 2.0, 0.08), pwGlassMat, 0.045));
  body.add(createOutlinedMesh(extrudeProfile([[1.34, 2.33], [-0.36, 2.35], [-0.38, 2.5], [1.28, 2.48]], 2.08, 0.05), orange, 0.035));
  [[1.4, -0.2], [-0.34, 0]].forEach(([z, tilt]) => {
    const p = pwPillarPair(1.0, 0.86, 0.16, orange);
    p.position.set(0, 1.93, z);
    p.rotation.x = tilt;
    body.add(p);
  });
  // zwaailichtbalk en opschrift
  pwBox(body, pwDark, 1.2, 0.06, 0.3, 0, 2.55, 0.5);
  pwBox(body, amberFlashMat, 1.1, 0.2, 0.28, 0, 2.68, 0.5, 0.02);
  // strooibak achterop (trechter met zout erin) en strooischijf
  const hopper = createOutlinedMesh(extrudeProfile([[-0.3, 1.5], [-1.95, 1.5], [-1.95, 2.3], [-0.3, 2.3]], 2.1, 0.04), steel, 0.045);
  body.add(hopper);
  pwBox(body, makeToonMat(0xeef2f4), 1.9, 0.08, 1.5, 0, 2.32, -1.12);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 10), pwDark);
  disc.position.set(0, 0.55, -2.12);
  body.add(disc);
  attachHeadlightBulbs(body, 1.15, 2.45, 0.78);
  attachHeadlightBeams(body, 3.25, 0.78);
  // gebogen schuif met waarschuwingsstrepen en markeerstokken
  const blade = new THREE.Group();
  blade.add(createOutlinedMesh(extrudeProfile([[0.18, 0.15], [0.32, 0.5], [0.3, 0.95], [0.12, 1.2], [-0.05, 1.18], [0.06, 0.92], [0.08, 0.5], [-0.04, 0.18]], 3.3, 0.03), steel, 0.05));
  pwBox(blade, pwDark, 3.32, 0.14, 0.3, 0, 0.12, 0.1);
  [-1, 1].forEach((sd) => {
    for (let k = 0; k < 3; k++) pwBox(blade, k % 2 ? makeToonMat(0xf6f2ea) : makeToonMat(0xc8262f), 0.18, 0.18, 0.04, sd * (1.4 - k * 0.18), 1.05, 0.31);
    pwBox(blade, makeToonMat(0xe8641c), 0.04, 0.9, 0.04, sd * 1.55, 1.6, 0.05);
  });
  blade.position.set(0, 0, 3.0);
  blade.rotation.y = -0.22;
  body.add(blade);
  pwBox(body, pwDark, 1.4, 0.32, 0.95, 0, 0.58, 2.68, 0.03);
  pwBox(body, pwDark, 1.0, 0.35, 0.05, 0, 1.05, 2.47);
  [-1, 1].forEach((sd) => {
    pwBox(body, pwDark, 0.3, 0.04, 0.04, sd * 1.25, 1.95, 1.3);
    pwBox(body, pwDark, 0.08, 0.38, 0.18, sd * 1.42, 1.85, 1.3, 0.012);
  });
  pwBox(body, pwDark, 2.3, 0.2, 0.18, 0, 0.55, -2.04, 0.02);
  pwBox(body, pwPlate, 0.5, 0.14, 0.03, 0, 0.55, -2.15);
  pwWheelArches(body, 1.155, [1.45, -1.35], 0.48, 0.6);
  pwWipers(body, 1.52, 1.45, -0.2, 0.48, 0.7);
  const stack = createOutlinedMesh(new THREE.CylinderGeometry(0.07, 0.08, 1.4, 7), pwChrome, 0.02, false);
  stack.position.set(1.08, 2.0, -0.45);
  body.add(stack);
  (body.userData.exhausts = body.userData.exhausts || []).push(new THREE.Vector3(1.08, 2.75, -0.45));
  pwSnow(body, 1.9, 1.5, 0, 2.5, 0.48);
  pwSnow(body, 2.0, 0.9, 0, 1.52, 2.0, -0.1);
  attachTailLights(body, 0.95, -2.0, 0.8);
  const { wheels, frontPivots } = buildSteerableWheels(root, [
    { x: -1.16, y: 0.48, z: 1.45, front: true },
    { x: 1.16, y: 0.48, z: 1.45, front: true },
    { x: -1.16, y: 0.48, z: -1.35, front: false },
    { x: 1.16, y: 0.48, z: -1.35, front: false }
  ]);
  return {
    root, body, wheels, frontPivots,
    name: 'Snowplow',
    radius: 1.95, rearAxleZ: -1.35, trackHalfW: 1.12,
    stats: { baseSpeed: 31, maxSpeed: 50, baseAccel: 35, peakAccel: 65, turnRate: 2.35, driftGripMod: 1.12, mass: 2.2 }
  };
}

// ---------- IJscowagen: crème busje met mintgroene band, verkoopluik, gestreepte luifel, menubord en lampjes ----------
export function buildIceCreamTruckMesh() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const cream = makeToonMat(0xfffaf0);
  const mint = makeToonMat(0x78c6b8);
  const pink = makeToonMat(0xf07197);
  const coneTan = makeToonMat(0xd99b52);
  // onderkant met neus, glazen cabine en de verkoopbak met ronde daklijn
  body.add(createOutlinedMesh(extrudeProfile([[2.2, 0.42], [2.24, 0.9], [2.1, 1.26], [1.6, 1.34], [-2.18, 1.34], [-2.2, 0.42]], 2.22), cream, 0.055));
  body.add(createOutlinedMesh(extrudeProfile([[1.62, 1.32], [1.34, 2.2], [0.88, 2.24], [0.86, 1.32]], 2.0, 0.08), pwGlassMat, 0.045));
  const box = createOutlinedMesh(extrudeCross([[-1.1, 1.3], [1.1, 1.3], [1.1, 2.5], [0.96, 2.66], [-0.96, 2.66], [-1.1, 2.5]], 3.1, 0.05), cream, 0.055);
  box.position.z = -0.62;
  body.add(box);
  pwBox(body, mint, 2.18, 0.14, 3.2, 0, 2.7, -0.62, 0.03);
  [-1, 1].forEach((sd) => {
    pwBox(body, mint, 0.03, 0.26, 4.25, sd * 1.115, 0.95, 0);
    pwBox(body, pink, 0.03, 0.06, 4.25, sd * 1.116, 1.12, 0);
    // naam op de linkerflank (rechts zit de luifel)
    if (sd < 0) pwDecal(body, pwTextTexture("PINEY'S ICE CREAM", { w: 1024, h: 128, fg: '#f07197', font: 92 }), 2.6, 0.36, sd * 1.162, 2.3, -0.6, sd * Math.PI / 2);
  });
  // achterkant: naam en een knipoog
  pwDecal(body, pwTextTexture("PINEY'S", { w: 512, h: 128, fg: '#f07197', font: 96 }), 1.3, 0.32, 0, 2.3, -2.19, Math.PI);
  // verkoopluik rechts met toonbankje, gestreepte luifel, menubord en lampjes
  const hatch = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.72), warmWindowMat);
  hatch.rotation.y = Math.PI / 2;
  hatch.position.set(1.162, 1.88, -0.6);
  body.add(hatch);
  pwBox(body, mint, 0.3, 0.06, 1.9, 1.3, 1.5, -0.6, 0.015);
  for (let k = 0; k < 6; k++) {
    const strip = createOutlinedMesh(new THREE.BoxGeometry(0.9, 0.06, 0.36), k % 2 ? cream : pink, 0.01, false);
    strip.position.set(1.52, 2.3, -1.5 + k * 0.36);
    strip.rotation.z = -0.28;
    body.add(strip);
  }
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8 });
  for (let k = 0; k < 6; k++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), bulbMat);
    b.position.set(1.92, 2.08, -1.5 + k * 0.36);
    body.add(b);
  }
  const menu = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2b3a30';
  ctx.fillRect(0, 0, 256, 256);
  // drie getekende ijsjes (geen kleine tekst)
  [[64, 0xf07197], [128, 0xfff3de], [192, 0x8a5a32]].forEach(([x, scoop]) => {
    ctx.fillStyle = '#d99b52';
    ctx.beginPath();
    ctx.moveTo(x - 26, 120);
    ctx.lineTo(x + 26, 120);
    ctx.lineTo(x, 210);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#' + scoop.toString(16).padStart(6, '0');
    ctx.beginPath();
    ctx.arc(x, 110, 30, 0, Math.PI * 2);
    ctx.fill();
  });
  const menuTex = Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace });
  pwDecal(body, menuTex, 0.6, 0.6, 1.165, 1.85, 0.65, Math.PI / 2, false);
  // groot ijsje op het dak
  const iceCone = createOutlinedMesh(new THREE.ConeGeometry(0.24, 0.52, 8), coneTan, 0.025, false);
  iceCone.rotation.x = Math.PI;
  iceCone.position.set(0, 3.04, -0.2);
  body.add(iceCone);
  const scoop = createOutlinedMesh(new THREE.SphereGeometry(0.26, 8, 8), pink, 0.025, false, false);
  scoop.position.set(0, 3.42, -0.2);
  body.add(scoop);
  const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), makeToonMat(0xc8262f));
  cherry.position.set(0, 3.72, -0.2);
  body.add(cherry);
  pwWheelArches(body, 1.115, [1.38, -1.42], 0.46, 0.56);
  pwMirrors(body, 1.17, 1.45, 1.5);
  pwBumpers(body, 2.26, 0.48, 2.28, -2.26);
  pwGrille(body, 0.9, 0.24, 0.78, 2.24, [-0.3, -0.1, 0.1, 0.3]);
  pwWipers(body, 1.34, 1.58, -0.3, 0.45, 0.66);
  pwExhaust(body, -0.6, 0.42, -2.24);
  pwSnow(body, 1.9, 2.9, 0, 2.77, -0.62);
  pwSnow(body, 1.8, 0.5, 0, 1.38, 1.9, -0.1);
  attachHeadlightBulbs(body, 0.92, 2.22, 0.72);
  attachHeadlightBeams(body, 2.22, 0.72);
  attachTailLights(body, 0.94, -2.24, 0.78);
  const { wheels, frontPivots } = buildSteerableWheels(root, [
    { x: -1.1, y: 0.46, z: 1.38, front: true },
    { x: 1.1, y: 0.46, z: 1.38, front: true },
    { x: -1.1, y: 0.46, z: -1.42, front: false },
    { x: 1.1, y: 0.46, z: -1.42, front: false }
  ]);
  return {
    root, body, wheels, frontPivots,
    name: 'Ice Cream Truck',
    radius: 1.7, rearAxleZ: -1.42, trackHalfW: 1.04,
    stats: { baseSpeed: 31, maxSpeed: 48, baseAccel: 34, peakAccel: 62, turnRate: 2.55, driftGripMod: 0.92, mass: 1.55 }
  };
}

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
  const roof = new THREE.Mesh(extrudeProfile(roofProfile, 1.5, 0.04), paint);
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

// =========================================================
// TRACTOR met maaibord voorop (oogst-minigame op Pinewood Farm)
// =========================================================
export function buildTractorMesh() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const green = makeToonMat(0x3f8f3a);
  const yellow = makeToonMat(0xf1c232);
  const dark = makeToonMat(0x2d2a28);

  // Chassis en lange motorkap
  const frame = createOutlinedMesh(new THREE.BoxGeometry(1.1, 0.5, 3.6), dark, 0.04);
  frame.position.set(0, 0.75, 0.1);
  body.add(frame);
  const hood = createOutlinedMesh(extrudeProfile([[1.82, 0.95], [1.85, 1.55], [1.7, 1.78], [-0.1, 1.8], [-0.1, 0.95]], 1.15, 0.07), green, 0.05);
  body.add(hood);
  pwGrille(body, 0.9, 0.6, 1.3, 1.82, [-0.3, -0.15, 0, 0.15, 0.3], dark);
  [-1, 1].forEach((sd) => {
    // koelsleuven in de motorkap
    for (let k = 0; k < 4; k++) pwBox(body, dark, 0.02, 0.05, 0.4, sd * 0.585, 1.2 + k * 0.1, 1.35);
  });
  // (grille: na de motorkap, zodat hij op de ronde voorkant komt)
  // Cabine met dak en ramen
  const cabBase = createOutlinedMesh(new THREE.BoxGeometry(1.7, 0.7, 1.5), green, 0.05);
  cabBase.position.set(0, 1.45, -0.85);
  body.add(cabBase);
  [[-0.78, 2.4, -0.15], [0.78, 2.4, -0.15], [-0.78, 2.4, -1.55], [0.78, 2.4, -1.55]].forEach(([px, py, pz]) => {
    const post = createOutlinedMesh(new THREE.BoxGeometry(0.1, 1.25, 0.1), dark, 0.02, false);
    post.position.set(px, py, pz);
    body.add(post);
  });
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.1, 1.3), pwGlassMat);
  glass.position.set(0, 2.4, -0.85);
  body.add(glass);
  pwWipers(body, 1.9, -0.18, 0, 0.42, 0.6); // rechtop tegen de voorruit van de cabine
  // werklampen op het dak, gereedschapskist en een opstapje
  [-0.6, 0.6].forEach((x) => pwBox(body, headLightGlow, 0.18, 0.12, 0.08, x, 3.2, -0.02));
  pwBox(body, makeToonMat(0xc8262f), 0.3, 0.3, 0.55, -0.72, 1.3, 0.2, 0.015);
  pwBox(body, dark, 0.35, 0.05, 0.25, 0.95, 1.0, -0.2);
  (body.userData.exhausts = body.userData.exhausts || []).push(new THREE.Vector3(0.42, 2.75, 1.35));
  pwSnow(body, 1.7, 1.55, 0, 3.15, -0.85);
  pwSnow(body, 1.0, 1.6, 0, 1.85, 0.9);
  const roof = createOutlinedMesh(new THREE.BoxGeometry(1.9, 0.14, 1.75), green, 0.04);
  roof.position.set(0, 3.08, -0.85);
  body.add(roof);
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.18, 8), amberFlashMat);
  beacon.position.set(0.55, 3.24, -1.3);
  body.add(beacon);
  const exhaust = createOutlinedMesh(new THREE.CylinderGeometry(0.07, 0.07, 1.1, 6), dark, 0.02, false);
  exhaust.position.set(0.42, 2.15, 1.35);
  body.add(exhaust);
  // Spatborden boven de grote achterwielen
  [-1, 1].forEach((side) => {
    const fender = createOutlinedMesh(new THREE.BoxGeometry(0.62, 0.12, 1.7), green, 0.03);
    fender.position.set(side * 1.1, 1.92, -1.05);
    body.add(fender);
  });
  // Maaibord voorop: brede gele haspel met tanden
  const header = new THREE.Group();
  const bar = createOutlinedMesh(new THREE.BoxGeometry(4.6, 0.35, 0.9), yellow, 0.04);
  bar.position.set(0, 0.55, 0);
  header.add(bar);
  const reel = createOutlinedMesh(new THREE.CylinderGeometry(0.32, 0.32, 4.4, 8), yellow, 0.035);
  reel.rotation.z = Math.PI / 2;
  reel.position.set(0, 1.05, 0.15);
  header.add(reel);
  for (let k = -2; k <= 2; k++) {
    const tine = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.45, 4), dark);
    tine.rotation.x = Math.PI / 2;
    tine.position.set(k * 1.0, 0.45, 0.6);
    header.add(tine);
  }
  [-1, 1].forEach((side) => {
    const arm = createOutlinedMesh(new THREE.BoxGeometry(0.12, 0.12, 1.1), dark, 0.02, false);
    arm.position.set(side * 0.45, 0.85, -0.6);
    header.add(arm);
  });
  header.position.set(0, 0, 2.75);
  body.add(header);

  attachHeadlightBulbs(body, 1.45, 1.85, 0.38);
  attachHeadlightBeams(body, 1.85, 0.38);
  attachTailLights(body, 1.2, -1.6, 0.7);

  const { wheels, frontPivots } = buildSteerableWheels(root, [
    { x: -0.82, y: 0.42, z: 1.15, front: true },
    { x: 0.82, y: 0.42, z: 1.15, front: true },
    { x: -1.1, y: 0.86, z: -1.05, front: false },
    { x: 1.1, y: 0.86, z: -1.05, front: false }
  ]);
  // grote achterwielen
  wheels[2].scale.setScalar(1.85);
  wheels[3].scale.setScalar(1.85);
  wheels[0].scale.setScalar(0.92);
  wheels[1].scale.setScalar(0.92);

  return {
    root, body, wheels, frontPivots,
    name: 'Farm Tractor',
    isTractor: true,
    headerOffset: 2.75,
    headerHalfW: 2.4,
    radius: 1.7, rearAxleZ: -1.05, trackHalfW: 1.1,
    stats: { baseSpeed: 7, maxSpeed: 11.5, baseAccel: 14, peakAccel: 22, turnRate: 2.25, driftGripMod: 1.45, mass: 2.2 }
  };
}

export const parkedCars = [];
export const trafficVehicles = [];

function spawnTrafficVehicle(vehData, curve, elevFn, bridgeFn, startU, dir, cruiseSpeed, laneOffset, isClosed) {
  scene.add(vehData.root);
  trafficVehicles.push({
    veh: vehData, curve, elevFn, bridgeFn,
    u: startU, dir, cruiseSpeed, currentSpeed: cruiseSpeed, laneOffset, isClosed,
    curveLength: curve.getLength(), hitCooldown: 0
  });
}

spawnTrafficVehicle(buildSchoolBusMesh(), lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, 0.47, -1, 13.0, -2.2, true);
spawnTrafficVehicle(buildYellowTaxiMesh(), lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, 0.53, 1, 17.5, 2.2, true);
spawnTrafficVehicle(buildPickupTruckMesh(0x3f78a8, 'Blue V8 Pickup'), lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, 0.22, -1, 16.0, -2.2, true);
spawnTrafficVehicle(buildPickupTruckMesh(0x4b8252, 'Ranger Pickup'), lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, 0.82, 1, 15.5, 2.2, true);
spawnTrafficVehicle(buildCargoTruckMesh(0x3a6ea5, 0xf2ece1, 'Blue Truck'), lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, 0.12, 1, 12.5, 2.2, true);
spawnTrafficVehicle(buildSnowplowMesh(), lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, 0.62, -1, 13.5, -2.2, true);
spawnTrafficVehicle(buildIceCreamTruckMesh(), lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, 0.38, 1, 12.0, 2.2, true);

spawnTrafficVehicle(buildYellowTaxiMesh(), valleyCurve, getValleyBaseElev, getValleyBridgeAtU, 0.28, 1, 16.5, 2.15, false);
spawnTrafficVehicle(buildPickupTruckMesh(0xc96b38, 'Canyon Pickup'), valleyCurve, getValleyBaseElev, getValleyBridgeAtU, 0.70, -1, 15.5, -2.15, false);
spawnTrafficVehicle(buildCargoTruckMesh(0xa8382b, 0xede6d6, 'Red Truck'), valleyCurve, getValleyBaseElev, getValleyBridgeAtU, 0.42, 1, 12.0, 2.15, false);

// Verkeer op de nieuwe kustweg rond het eiland
spawnTrafficVehicle(buildCargoTruckMesh(0x2f7d6d, 0xf2ece1, 'Coastal Truck'), ringCurve, getRingBaseElev, getRingBridgeAtU, 0.08, 1, 15.0, 2.2, true);
spawnTrafficVehicle(buildYellowTaxiMesh(), ringCurve, getRingBaseElev, getRingBridgeAtU, 0.33, -1, 20.0, -2.2, true);
spawnTrafficVehicle(buildPickupTruckMesh(0x8a5a3c, 'Coast Guard Pickup'), ringCurve, getRingBaseElev, getRingBridgeAtU, 0.52, 1, 18.5, 2.2, true);
spawnTrafficVehicle(buildSchoolBusMesh(), ringCurve, getRingBaseElev, getRingBridgeAtU, 0.71, -1, 14.0, -2.2, true);
spawnTrafficVehicle(buildPickupTruckMesh(0xd9b23a, 'Yellow Beach Pickup'), ringCurve, getRingBaseElev, getRingBridgeAtU, 0.90, 1, 17.0, 2.2, true);
// Meer gewoon verkeer: gewone auto's (sedan, hatchback, SUV, busje) en een stationwagen, geen raceauto's
{
  spawnTrafficVehicle(buildFamilyCarMesh('van', 0x7fb3d9, 'Minivan'), ringCurve, getRingBaseElev, getRingBridgeAtU, 0.18, -1, 16.0, -2.2, true);
  spawnTrafficVehicle(buildFamilyCarMesh('sedan', 0x2f4a6d, 'Sedan'), ringCurve, getRingBaseElev, getRingBridgeAtU, 0.43, 1, 19.0, 2.2, true);
  spawnTrafficVehicle(buildFamilyCarMesh('suv', 0x3f6b4a, 'SUV'), ringCurve, getRingBaseElev, getRingBridgeAtU, 0.62, 1, 16.5, 2.2, true);
  spawnTrafficVehicle(buildFamilyCarMesh('hatch', 0x6fb7a8, 'Hatchback', true), ringCurve, getRingBaseElev, getRingBridgeAtU, 0.81, -1, 18.0, -2.2, true);
  spawnTrafficVehicle(buildFamilyCarMesh('van', 0xf0e2c0, 'Minivan'), lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, 0.70, 1, 14.5, 2.2, true);
  spawnTrafficVehicle(buildFamilyCarMesh('sedan', 0x7a2f3a, 'Sedan', true), lakeCurve, getLakeLoopBaseElev, getLakeBridgeAtU, 0.95, -1, 16.5, -2.2, true);
  spawnTrafficVehicle(buildFamilyCarMesh('hatch', 0xe0783a, 'Hatchback'), valleyCurve, getValleyBaseElev, getValleyBridgeAtU, 0.12, -1, 15.0, -2.15, false);
}

{
  const fox = connectorRoads.find((c) => c.id === 'fox_lake_road');
  if (fox) spawnTrafficVehicle(buildYellowTaxiMesh(), fox.curve, fox.elevFn, fox.bridgeFn, 0.5, 1, 14.0, 2.15, false);
}
branchRoads.forEach((road, i) => {
  spawnTrafficVehicle(
    i === 0 ? buildPickupTruckMesh(0x4a6a8a, 'River Pickup') : buildCargoTruckMesh(0xc9a227, 0xf2ece1, 'Prairie Truck'),
    road.curve, road.elevFn, road.bridgeFn, 0.4, 1, i === 0 ? 13.0 : 15.0, 2.15, false
  );
});
spawnTrafficVehicle(buildPickupTruckMesh(0x5b7a3a, 'Lumberjack Pickup'), timberTrail.curve, timberTrail.elevFn, timberTrail.bridgeFn, 0.3, 1, 13.0, 2.15, false);

// Geparkeerde auto's bij de diner
const dinerLot = ruralLots.find((l) => l.type === 'diner');
if (dinerLot) {
  const c = Math.cos(dinerLot.yaw);
  const s = Math.sin(dinerLot.yaw);
  // Rij A: neus naar het restaurant; rij B: neus naar de weg
  [[-9.6, 2.3, buildYellowTaxiMesh(), Math.PI], [-15.3, 11.9, buildPickupTruckMesh(0xc94a38, 'Red Diner Pickup'), 0]].forEach(([lx, lz, veh, turn]) => {
    veh.root.position.set(dinerLot.x + lx * c + lz * s, dinerLot.roadY + 0.08, dinerLot.z - lx * s + lz * c);
    veh.root.rotation.y = dinerLot.yaw + turn;
    scene.add(veh.root);
    parkedCars.push(veh);
  });
  const racer = buildSportsCarMesh(0xd62839, 'Pine Racer GT', 7);
  const rlx = -7.5;
  const rlz = 11.9;
  racer.root.position.set(dinerLot.x + rlx * c + rlz * s, dinerLot.roadY + 0.08, dinerLot.z - rlx * s + rlz * c);
  racer.root.rotation.y = dinerLot.yaw;
  scene.add(racer.root);
  parkedCars.push(racer);
}

// Zwarte sportwagen voor de garage van de villa
{
  const villaLot = ruralLots.find((l) => l.type === 'villa');
  if (villaLot) {
    const car = buildLimousineMesh(); // statige limousine voor de deur
    const c = Math.cos(villaLot.yaw);
    const s = Math.sin(villaLot.yaw);
    // Voor de garage op de geplaveide oprit (villa staat 9,5 m achter het kavelmidden)
    const lx = -20.5;
    const lz = -9.5 + 7.2;
    car.root.position.set(villaLot.x + lx * c + lz * s, villaLot.y + 0.32, villaLot.z - lx * s + lz * c);
    car.root.rotation.y = villaLot.yaw;
    scene.add(car.root);
    parkedCars.push(car);
  }
}

// Tractor op het erf van Pinewood Farm (oogst-minigame)
{
  const farmLot = ruralLots.find((l) => l.type === 'farm' && l.name === 'PINEWOOD FARM');
  if (farmLot) {
    const tractor = buildTractorMesh();
    const c = Math.cos(farmLot.yaw);
    const s = Math.sin(farmLot.yaw);
    const lx = 9.0;
    const lz = -4.0;
    tractor.root.position.set(farmLot.x + lx * c + lz * s, farmLot.y + 0.08, farmLot.z - lx * s + lz * c);
    tractor.root.rotation.y = farmLot.yaw; // met het maaibord richting de akkers en de weg
    tractor.harvestFarm = farmLot.name;
    scene.add(tractor.root);
    parkedCars.push(tractor);
  }
}

export const policePool = [];
for (let i = 0; i < 4; i++) {
  const copMesh = buildPoliceCruiserMesh();
  copMesh.root.visible = false;
  scene.add(copMesh.root);
  policePool.push({ veh: copMesh, active: false, vx: 0, vz: 0, angle: 0, skidTimer: 0 });
}

// Geparkeerde auto's: lichten uit
parkedCars.forEach((v) => setVehicleLights(v, false));
