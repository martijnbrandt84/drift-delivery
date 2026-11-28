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
const winBlueMat = makeToonMat(0x7ec4cf);
const chromeMat = makeToonMat(0xe8e0d5);
const headLightGlow = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
const redFlashMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
const blueFlashMat = new THREE.MeshBasicMaterial({ color: 0x2288ff });
const amberFlashMat = new THREE.MeshBasicMaterial({ color: 0xffb703 });
const darkPushbarMat = makeToonMat(0x222024);

export const beamConeGeo = new THREE.ConeGeometry(1.85, 8.5, 12, 1, true);
beamConeGeo.rotateX(-Math.PI / 2);
beamConeGeo.translate(0, -0.25, 4.6);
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
  [-lateralOffset, lateralOffset].forEach((lx) => {
    const beam = new THREE.Mesh(beamConeGeo, beamConeMat);
    beam.position.set(lx, 0.78, frontZ);
    beam.scale.x = 0.55;
    beam.visible = false;
    bodyGroup.add(beam);
    allVehicleNightBeams.push(beam);
  });
}

const headlightBulbGeo = new THREE.SphereGeometry(0.2, 8, 8);
function attachHeadlightBulbs(bodyGroup, y, z, lateralOffset = 0.68) {
  [-lateralOffset, lateralOffset].forEach((lx) => {
    const hl = new THREE.Mesh(headlightBulbGeo, headLightGlow);
    hl.position.set(lx, y, z);
    bodyGroup.add(hl);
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
const carTrimDark = makeToonMat(0x2a2a2e);
const plateMat = makeToonMat(0xf4f1e6);
const roofWhiteMat = makeToonMat(0xf4f1ea);
// zijprofiel [[z, y], ...] (tegen de klok in) uittrekken over de breedte (x)
function profileMesh(points, width, mat, outline = 0.045) {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  geo.translate(0, 0, -width / 2);
  geo.rotateY(-Math.PI / 2);
  return outline ? createOutlinedMesh(geo, mat, outline) : new THREE.Mesh(geo, mat);
}
const CAR_STYLES = {
  // L: lengte, W: breedte, low: [onderkant, bovenkant carrosserie, hoogte neus],
  // cab: [z achter-onder, z achter-dak, z voor-dak, z voor-onder, y dak], doors: z van de deurnaden
  sedan: { L: 4.2, W: 2.0, low: [0.38, 0.98, 0.78], cab: [-1.45, -0.85, 0.45, 1.1, 1.66], wheelZ: 1.3, radius: 1.5, mass: 1.0, doors: [0.55, -0.45], pillars: 1 },
  hatch: { L: 3.6, W: 1.95, low: [0.38, 0.96, 0.78], cab: [-1.72, -1.55, 0.35, 0.95, 1.68], wheelZ: 1.1, radius: 1.32, mass: 0.85, doors: [0.25], pillars: 1 },
  suv: { L: 4.3, W: 2.1, low: [0.42, 1.12, 0.95], cab: [-2.05, -1.95, 0.6, 1.15, 1.95], wheelZ: 1.35, radius: 1.6, mass: 1.35, doors: [0.55, -0.45], pillars: 2 },
  van: { L: 4.4, W: 2.1, low: [0.4, 1.0, 0.85], cab: [-2.18, -2.12, 1.0, 1.7, 2.15], wheelZ: 1.42, radius: 1.62, mass: 1.4, doors: [0.85, -0.45], pillars: 2 },
  wagon: { L: 4.1, W: 2.05, low: [0.4, 1.0, 0.8], cab: [-1.95, -1.88, 0.4, 1.05, 1.74], wheelZ: 1.22, radius: 1.45, mass: 1.0, doors: [0.5, -0.45], pillars: 2 },
  pickup: { L: 4.4, W: 2.1, low: [0.42, 1.05, 0.9], cab: [-0.6, -0.5, 0.65, 1.3, 1.95], wheelZ: 1.35, radius: 1.6, mass: 1.35, doors: [0.3], pillars: 0 }
};
// Basis voor alle gewone auto's: carrosserie, cabine, ramen, deuren, chroom, lichten en wielen.
// paint: lak van de carrosserie; cabMat: lak van de cabine/het dak.
function buildCarShell(style, paint, cabMat = paint) {
  const S = CAR_STYLES[style] || CAR_STYLES.sedan;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const half = S.L / 2;
  const [yB, yT, yN] = S.low;
  // carrosserie: schuin aflopende neus en een iets afgeronde achterkant
  body.add(profileMesh([[-half, yB], [half, yB], [half, yN], [half - 0.55, yT], [-half + 0.12, yT], [-half, yT - 0.12]], S.W, paint, 0.05));
  // cabine
  const [zr0, zr1, zf1, zf0, yR] = S.cab;
  body.add(profileMesh([[zr0, yT - 0.02], [zf0, yT - 0.02], [zf1, yR], [zr1, yR]], S.W - 0.22, cabMat, 0.045));
  // ramen rondom: een glasband die net buiten de cabine uitsteekt
  const g0 = yT + 0.06;
  const g1 = yR - 0.1;
  const yBase = yT - 0.02;
  const lerpZ = (za, zb, y) => za + ((zb - za) * (y - yBase)) / (yR - yBase);
  body.add(profileMesh([
    [lerpZ(zr0, zr1, g0) - 0.03, g0], [lerpZ(zf0, zf1, g0) + 0.03, g0], [lerpZ(zf0, zf1, g1) + 0.03, g1], [lerpZ(zr0, zr1, g1) - 0.03, g1]
  ], S.W - 0.16, winBlueMat, 0));
  // stijlen tussen de zijramen
  const mid = (zr1 + zf1) / 2;
  const pillarZs = S.pillars === 2 ? [mid + 0.3, mid - 0.9] : S.pillars === 1 ? [mid - 0.05] : [];
  pillarZs.forEach((pz) => {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(S.W - 0.12, g1 - g0 + 0.04, 0.16), cabMat);
    pil.position.set(0, (g0 + g1) / 2, pz);
    body.add(pil);
  });
  // deurnaden en handgrepen
  S.doors.forEach((dz) => {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(S.W + 0.02, yT - yB - 0.2, 0.03), carTrimDark);
    seam.position.set(0, (yB + yT) / 2 + 0.05, dz);
    body.add(seam);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(S.W + 0.04, 0.05, 0.18), chromeMat);
    handle.position.set(0, yT - 0.18, dz - 0.25);
    body.add(handle);
  });
  // bumpers en nummerplaten voor en achter, grille voor, spiegels
  [half + 0.06, -half - 0.06].forEach((bz) => {
    const bumper = createOutlinedMesh(new THREE.BoxGeometry(S.W + 0.06, 0.2, 0.2), chromeMat, 0.025, false);
    bumper.position.set(0, yB + 0.12, bz);
    body.add(bumper);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.04), plateMat);
    plate.position.set(0, yB + 0.32, bz + Math.sign(bz) * 0.02);
    body.add(plate);
  });
  const grille = new THREE.Mesh(new THREE.BoxGeometry(S.W * 0.5, 0.18, 0.06), carTrimDark);
  grille.position.set(0, (yB + yN) / 2 + 0.08, half + 0.01);
  body.add(grille);
  [-1, 1].forEach((sd) => {
    const mirror = createOutlinedMesh(new THREE.BoxGeometry(0.22, 0.14, 0.12), paint, 0.015, false);
    mirror.position.set(sd * (S.W / 2 + 0.08), yT + 0.12, zf0 - 0.1);
    body.add(mirror);
  });
  attachHeadlightBulbs(body, yN - 0.12, half - 0.02, S.W / 2 - 0.32);
  attachHeadlightBeams(body, half, S.W / 2 - 0.32);
  attachTailLights(body, yT - 0.18, -half - 0.02, S.W / 2 - 0.3);
  const wx = S.W / 2 + 0.03;
  const wy = style === 'suv' || style === 'pickup' ? 0.5 : 0.46;
  const { wheels, frontPivots } = buildSteerableWheels(root, [
    { x: -wx, y: wy, z: S.wheelZ, front: true },
    { x: wx, y: wy, z: S.wheelZ, front: true },
    { x: -wx, y: wy, z: -S.wheelZ, front: false },
    { x: wx, y: wy, z: -S.wheelZ, front: false }
  ]);
  return { root, body, wheels, frontPivots, S, half, yB, yT, yN, yR, zr0, zr1, zf1, zf0, mid };
}
export function buildFamilyCarMesh(style = 'sedan', paintHex = 0x6fb7a8, name = 'Family Car', twoTone = false) {
  const paint = makeToonMat(paintHex);
  const c = buildCarShell(style, paint, twoTone ? roofWhiteMat : paint);
  const { S, body } = c;
  if (style === 'van') {
    // rail van de schuifdeur
    const rail = new THREE.Mesh(new THREE.BoxGeometry(S.W + 0.03, 0.04, 1.4), carTrimDark);
    rail.position.set(0, c.yT + 0.05, -0.6);
    body.add(rail);
  }
  if (style === 'suv') {
    // dakrails en een reservewiel achterop
    [-1, 1].forEach((sd) => {
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, (c.zf1 - c.zr1) * 0.9), carTrimDark);
      r.position.set(sd * (S.W / 2 - 0.25), c.yR + 0.05, c.mid);
      body.add(r);
    });
    const spare = createOutlinedMesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 12), tireMat, 0.03, false);
    spare.rotation.x = Math.PI / 2;
    spare.position.set(0, c.yT - 0.05, -c.half - 0.14);
    body.add(spare);
  }
  return {
    root: c.root, body, wheels: c.wheels, frontPivots: c.frontPivots,
    name,
    radius: S.radius, rearAxleZ: -S.wheelZ, trackHalfW: S.W / 2 - 0.05,
    stats: { baseSpeed: 33, maxSpeed: 54, baseAccel: 36, peakAccel: 66, turnRate: 2.6, driftGripMod: 1.0, mass: S.mass }
  };
}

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
    const pil = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.78, d), cream);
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
  const grilleBack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.34, 0.06), dark);
  grilleBack.position.set(0, 0.66, 2.03);
  body.add(grilleBack);
  [-0.36, -0.18, 0, 0.18, 0.36].forEach((gx) => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.06), chrome);
    bar.position.set(gx, 0.66, 2.05);
    body.add(bar);
  });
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

  // Surfplank op het imperiaal (buiten de winter) met een sjorband
  const board = new THREE.Group();
  const boardMesh = createOutlinedMesh(new THREE.CapsuleGeometry(0.22, 1.9, 4, 10), makeToonMat(0x6fb7a8), 0.02, false);
  boardMesh.rotation.x = Math.PI / 2;
  boardMesh.scale.set(1, 1, 0.22);
  board.add(boardMesh);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 2.1), makeToonMat(0xf4f1ea));
  stripe.position.y = 0.03;
  board.add(stripe);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.06), dark);
  strap.position.set(0, 0.04, -0.2);
  board.add(strap);
  board.position.set(0.15, 2.14, -0.6);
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
function addVehicleDetails(body, { frontZ, rearZ, width, plateY, mirrorY, mirrorZ, frontBumperY = null, rearBumperY = null }) {
  [-1, 1].forEach((sd) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.05), carTrimDark);
    arm.position.set(sd * (width / 2 + 0.1), mirrorY, mirrorZ);
    body.add(arm);
    const mirror = createOutlinedMesh(new THREE.BoxGeometry(0.08, 0.3, 0.16), carTrimDark, 0.015, false);
    mirror.position.set(sd * (width / 2 + 0.22), mirrorY, mirrorZ);
    body.add(mirror);
  });
  [[frontZ, frontBumperY], [rearZ, rearBumperY]].forEach(([z, by]) => {
    if (by !== null) {
      const bumper = createOutlinedMesh(new THREE.BoxGeometry(width + 0.04, 0.22, 0.2), chromeMat, 0.025, false);
      bumper.position.set(0, by, z);
      body.add(bumper);
    }
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.04), plateMat);
    plate.position.set(0, plateY, z + Math.sign(z) * 0.12);
    body.add(plate);
  });
}

// Willekeurige gewone auto (voor verkeer en parkeervakken)
const FAMILY_NAMES = { sedan: 'Sedan', hatch: 'Hatchback', suv: 'SUV', van: 'Minivan' };
export function buildRandomFamilyCar() {
  const styles = ['sedan', 'sedan', 'hatch', 'hatch', 'suv', 'van'];
  const style = styles[Math.floor(Math.random() * styles.length)];
  const hex = FAMILY_CAR_COLORS[Math.floor(Math.random() * FAMILY_CAR_COLORS.length)];
  return buildFamilyCarMesh(style, hex, FAMILY_NAMES[style], style !== 'suv' && Math.random() < 0.25);
}



export function buildCargoTruckMesh(cabHex = 0x3a6ea5, trailerHex = 0xf2ece1, label = 'Truck') {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const cabMat = makeToonMat(cabHex);
  const trailerMat = makeToonMat(trailerHex);
  const trimMat = makeToonMat(0xc95432);

  const bumper = createOutlinedMesh(new THREE.BoxGeometry(2.42, 0.45, 0.35), chromeMat, 0.04, false);
  bumper.position.set(0, 0.62, 3.35);
  body.add(bumper);

  const cabLower = createOutlinedMesh(new THREE.BoxGeometry(2.36, 1.15, 1.9), cabMat, 0.055);
  cabLower.position.set(0, 1.18, 2.35);
  body.add(cabLower);

  const cabUpper = createOutlinedMesh(new THREE.BoxGeometry(2.24, 1.05, 1.65), cabMat, 0.055);
  cabUpper.position.set(0, 2.22, 2.25);
  body.add(cabUpper);

  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 0.68), winBlueMat);
  windshield.position.set(0, 2.26, 3.09);
  body.add(windshield);

  [-1.24, 1.24].forEach((px) => {
    const stack = createOutlinedMesh(new THREE.CylinderGeometry(0.08, 0.09, 2.35, 7), chromeMat, 0.025, false);
    stack.position.set(px, 1.75, 1.25);
    body.add(stack);
  });

  const cargoBox = createOutlinedMesh(new THREE.BoxGeometry(2.52, 2.35, 4.7), trailerMat, 0.06);
  cargoBox.position.set(0, 1.85, -1.05);
  body.add(cargoBox);

  const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.24, 4.5), trimMat);
  sideStripe.position.set(0, 1.35, -1.05);
  body.add(sideStripe);

  attachHeadlightBulbs(body, 0.98, 3.22, 0.82);
  attachHeadlightBeams(body, 3.22, 0.82);
  attachTailLights(body, 1.02, -3.42, 0.88);

  addVehicleDetails(body, { frontZ: 3.45, rearZ: -3.4, width: 2.36, plateY: 0.62, mirrorY: 2.3, mirrorZ: 3.0, rearBumperY: 0.6 });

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

export function buildSnowplowMesh() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const plowOrange = makeToonMat(0xe8641c);
  const bladeSteel = makeToonMat(0x525b66);
  const edgeMat = makeToonMat(0x23262b);

  const chassis = createOutlinedMesh(new THREE.BoxGeometry(2.3, 1.05, 4.4), plowOrange, 0.055);
  chassis.position.set(0, 0.98, 0.25);
  body.add(chassis);

  const cab = createOutlinedMesh(new THREE.BoxGeometry(2.05, 1.05, 1.85), plowOrange, 0.055);
  cab.position.set(0, 1.98, 0.55);
  body.add(cab);

  const winFB = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 0.65), winBlueMat);
  winFB.position.set(0, 2.02, 1.49);
  body.add(winFB);

  const spreader = createOutlinedMesh(new THREE.BoxGeometry(2.15, 0.95, 1.85), bladeSteel, 0.045, false);
  spreader.position.set(0, 1.85, -1.15);
  body.add(spreader);

  const beaconBar = createOutlinedMesh(new THREE.BoxGeometry(1.1, 0.24, 0.32), amberFlashMat, 0.03, false, false);
  beaconBar.position.set(0, 2.62, 0.55);
  body.add(beaconBar);

  const mountArm = createOutlinedMesh(new THREE.BoxGeometry(1.4, 0.32, 0.95), edgeMat, 0.03, false);
  mountArm.position.set(0, 0.58, 2.68);
  body.add(mountArm);

  const plowBlade = createOutlinedMesh(new THREE.BoxGeometry(3.25, 0.98, 0.26), bladeSteel, 0.05, false);
  plowBlade.position.set(0, 0.66, 3.18);
  plowBlade.rotation.y = -0.22;
  body.add(plowBlade);

  const cuttingEdge = new THREE.Mesh(new THREE.BoxGeometry(3.28, 0.14, 0.3), edgeMat);
  cuttingEdge.position.set(0, 0.2, 3.18);
  cuttingEdge.rotation.y = -0.22;
  body.add(cuttingEdge);

  attachHeadlightBulbs(body, 1.15, 2.42, 0.78);
  attachHeadlightBeams(body, 3.25, 0.78);
  attachTailLights(body, 0.95, -2.0, 0.8);

  addVehicleDetails(body, { frontZ: 2.45, rearZ: -1.95, width: 2.3, plateY: 0.75, mirrorY: 2.1, mirrorZ: 1.35, rearBumperY: 0.55 });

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

export function buildIceCreamTruckMesh() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const creamWhite = makeToonMat(0xfffaf0);
  const pastelMint = makeToonMat(0x78c6b8);
  const berryPink = makeToonMat(0xf07197);
  const coneTan = makeToonMat(0xd99b52);

  const lowerBody = createOutlinedMesh(new THREE.BoxGeometry(2.22, 0.92, 4.35), creamWhite, 0.055);
  lowerBody.position.y = 0.88;
  body.add(lowerBody);

  const mintBand = new THREE.Mesh(new THREE.BoxGeometry(2.27, 0.26, 4.25), pastelMint);
  mintBand.position.set(0, 0.92, 0);
  body.add(mintBand);

  const upperBody = createOutlinedMesh(new THREE.BoxGeometry(2.14, 1.38, 3.65), creamWhite, 0.055);
  upperBody.position.set(0, 1.98, -0.25);
  body.add(upperBody);

  const roofCap = createOutlinedMesh(new THREE.BoxGeometry(2.2, 0.2, 3.75), pastelMint, 0.045, false);
  roofCap.position.set(0, 2.72, -0.25);
  body.add(roofCap);

  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.72), winBlueMat);
  frontGlass.position.set(0, 2.02, 1.59);
  body.add(frontGlass);

  const serviceWindow = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 0.76), warmWindowMat);
  serviceWindow.rotation.y = Math.PI * 0.5;
  serviceWindow.position.set(1.09, 1.92, -0.25);
  body.add(serviceWindow);

  const awning = createOutlinedMesh(new THREE.BoxGeometry(0.95, 0.14, 2.15), berryPink, 0.035, false);
  awning.position.set(1.48, 2.28, -0.25);
  awning.rotation.z = -0.26;
  body.add(awning);

  const iceCone = createOutlinedMesh(new THREE.ConeGeometry(0.24, 0.52, 8), coneTan, 0.025, false);
  iceCone.rotation.x = Math.PI;
  iceCone.position.set(0, 3.04, 0.25);
  body.add(iceCone);

  const scoop = createOutlinedMesh(new THREE.SphereGeometry(0.26, 8, 8), berryPink, 0.025, false, false);
  scoop.position.set(0, 3.42, 0.25);
  body.add(scoop);

  attachHeadlightBulbs(body, 0.92, 2.18, 0.72);
  attachHeadlightBeams(body, 2.18, 0.72);
  attachTailLights(body, 0.94, -2.38, 0.72);

  addVehicleDetails(body, { frontZ: 2.18, rearZ: -2.18, width: 2.22, plateY: 0.72, mirrorY: 1.95, mirrorZ: 1.45, frontBumperY: 0.5, rearBumperY: 0.5 });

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
    const p = new THREE.Mesh(new THREE.BoxGeometry(W - 0.28, 0.66, d), pillarMat);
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
  pwBox(body, pwDark, 0.9, 0.24, 0.05, 0, 0.66, 2.05);
  [-0.3, -0.1, 0.1, 0.3].forEach((x) => pwBox(body, pwChrome, 0.04, 0.22, 0.06, x, 0.66, 2.07));
  pwWipers(body, 1.0, 0.74, -0.15);
  pwExhaust(body, -0.6, 0.38, -2.06);
  // sneeuw op dak, motorkap en kofferklep
  pwSnow(body, W - 0.36, 1.12, 0, 1.78, -0.3);
  pwSnow(body, W - 0.4, 0.8, 0, 1.05, 1.25, -0.06);
  pwSnow(body, W - 0.4, 0.5, 0, 1.08, -1.45);
}

export function buildYellowTaxiMesh() {
  // Klassieke gele taxi: geblokte streep, verlicht TAXI-bord en "PINE CAB" op de achterdeuren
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
    pwDecal(body, pwTextTexture('PINE CAB  555-0142', { w: 512, h: 64, font: 40 }), 0.9, 0.11, sd * 1.05, 0.86, -0.75, sd * Math.PI / 2);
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
  // Sheriff-wagen: zwart met witte deuren en dak, SHERIFF met gouden ster, zwaailichtbalk, zoeklicht,
  // antenne en een duwstang voorop
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const copBlack = makeToonMat(0x23262b);
  const copWhite = makeToonMat(0xf5f7fa);
  pwSedanShell(body, copBlack, copWhite, copWhite);
  [-1, 1].forEach((sd) => {
    pwBox(body, copWhite, 0.02, 0.5, 1.95, sd * 1.045, 0.7, 0.2);
    pwDecal(body, pwTextTexture('★ SHERIFF', { w: 512, h: 96, fg: '#1d1d22', font: 64 }), 1.2, 0.22, sd * 1.06, 0.74, 0.2, sd * Math.PI / 2);
  });
  // ster op de voorportieren (goud) en motorkap-embleem
  const goldMat = makeToonMat(0xe0b23a);
  [-1, 1].forEach((sd) => {
    const star = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 5), goldMat);
    star.rotation.z = Math.PI / 2;
    star.position.set(sd * 1.065, 0.98, 0.95);
    body.add(star);
  });
  const bullbar = createOutlinedMesh(new THREE.BoxGeometry(1.5, 0.5, 0.12), darkPushbarMat, 0.03, false);
  bullbar.position.set(0, 0.62, 2.26);
  body.add(bullbar);
  [-0.55, 0.55].forEach((x) => pwBox(body, darkPushbarMat, 0.08, 0.5, 0.3, x, 0.62, 2.14));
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
function pwPickupCargo(body, bedMid, bedLen, y) {
  const r = Math.random();
  const woodMat = makeToonMat(0x9a6a3e);
  if (r < 0.2) {
    // hooibalen
    const hay = makeToonMat(0xd9b45a);
    [[-0.45, -0.5], [0.45, -0.5], [0, 0.45]].forEach(([x, dz]) => pwBox(body, hay, 0.8, 0.5, 0.95, x, y + 0.25, bedMid + dz, 0.02));
  } else if (r < 0.4) {
    // gereedschapskist dwars voorin en een ladder erop
    pwBox(body, makeToonMat(0xb8bcc2), 1.9, 0.32, 0.5, 0, y + 0.16, bedMid + bedLen / 2 - 0.3, 0.02);
    [-0.3, 0.3].forEach((x) => pwBox(body, makeToonMat(0xd8d2c4), 0.06, 0.06, bedLen + 0.6, x, y + 0.62, bedMid + 0.2));
    for (let k = 0; k < 5; k++) pwBox(body, makeToonMat(0xd8d2c4), 0.6, 0.05, 0.05, 0, y + 0.62, bedMid - 0.6 + k * 0.4);
  } else if (r < 0.55) {
    // kerstbomen (alleen in de winter) en anders een paar kisten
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
    [[-0.45, 0], [0.4, 0.3]].forEach(([x, dz]) => pwBox(body, woodMat, 0.6, 0.4, 0.5, x, y + 0.2, bedMid + dz, 0.02));
  } else if (r < 0.7) {
    // de hond van de boer, zittend in de laadbak
    const dog = new THREE.Group();
    const fur = makeToonMat(0x8a5a32);
    const b = createOutlinedMesh(new THREE.BoxGeometry(0.32, 0.36, 0.55), fur, 0.015, false);
    b.position.y = 0.3;
    dog.add(b);
    const h = createOutlinedMesh(new THREE.BoxGeometry(0.28, 0.26, 0.3), fur, 0.015, false);
    h.position.set(0, 0.62, 0.22);
    dog.add(h);
    [-0.1, 0.1].forEach((x) => {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.08), makeToonMat(0x5c3a20));
      ear.position.set(x, 0.78, 0.2);
      dog.add(ear);
    });
    dog.position.set(0.3, y, bedMid + 0.3);
    body.add(dog);
  } else if (r < 0.85) {
    // melkbussen / tonnen
    const can = makeToonMat(0xc9ced4);
    [[-0.5, -0.4], [0, -0.4], [0.5, -0.4], [-0.25, 0.3]].forEach(([x, dz]) => {
      const c = createOutlinedMesh(new THREE.CylinderGeometry(0.2, 0.2, 0.55, 10), can, 0.015, false);
      c.position.set(x, y + 0.28, bedMid + dz);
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
    const p = new THREE.Mesh(new THREE.BoxGeometry(W - 0.28, 0.72, d), paint);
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
  pwBox(body, pwDark, 1.1, 0.3, 0.05, 0, 0.74, 2.2);
  [-0.4, -0.2, 0, 0.2, 0.4].forEach((x) => pwBox(body, pwChrome, 0.05, 0.28, 0.06, x, 0.74, 2.22));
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
  pwDecal(stopArm, pwTextTexture('STOP', { w: 128, h: 64, fg: '#ffffff', font: 46 }), 0.34, 0.17, -0.025, 0, -0.3, -Math.PI / 2);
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

// Sfeer per frame voor een voertuig: remlichten, uitlaatwolkjes, ruitenwissers en (schoolbus) stopbord en knipperlichten.
// speed: huidige snelheid, prevSpeed: die van het vorige frame, raining: regent het
const pwBrakeMat = new THREE.MeshBasicMaterial({ color: 0xff3a2a });
const pwTmp = new THREE.Vector3();
export function updateVehicleMood(veh, dt, elapsed, speed, prevSpeed, raining, spawnSmoke) {
  const ud = veh.body.userData;
  const accel = (speed - prevSpeed) / Math.max(dt, 1e-4);
  // remlichten: feller en iets groter bij afremmen
  const braking = accel < -3 && speed > 0.5;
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
    const a = raining ? Math.sin(elapsed * 5.5) * 0.7 + 0.7 : 0;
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
  const hood = createOutlinedMesh(new THREE.BoxGeometry(1.15, 0.85, 1.9), green, 0.05);
  hood.position.set(0, 1.35, 0.85);
  body.add(hood);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.06), dark);
  grille.position.set(0, 1.3, 1.82);
  body.add(grille);
  // Cabine met dak en ramen
  const cabBase = createOutlinedMesh(new THREE.BoxGeometry(1.7, 0.7, 1.5), green, 0.05);
  cabBase.position.set(0, 1.45, -0.85);
  body.add(cabBase);
  [[-0.78, 2.4, -0.15], [0.78, 2.4, -0.15], [-0.78, 2.4, -1.55], [0.78, 2.4, -1.55]].forEach(([px, py, pz]) => {
    const post = createOutlinedMesh(new THREE.BoxGeometry(0.1, 1.25, 0.1), dark, 0.02, false);
    post.position.set(px, py, pz);
    body.add(post);
  });
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.1, 1.3), winBlueMat);
  glass.position.set(0, 2.4, -0.85);
  body.add(glass);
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
  spawnTrafficVehicle(buildWoodyWagonMesh(), ringCurve, getRingBaseElev, getRingBridgeAtU, 0.18, -1, 16.0, -2.2, true);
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
    const car = buildSportsCarMesh(0x1d1d22, 'Villa Gran Turismo', 1);
    const c = Math.cos(villaLot.yaw);
    const s = Math.sin(villaLot.yaw);
    // Voor de garage op de geplaveide oprit (villa staat 9,5 m achter het kavelmidden)
    car.isRaceCar = false; // dit is geen raceauto: instappen start geen race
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

const townParkedCop = buildPoliceCruiserMesh();
townParkedCop.root.position.set(23.5, TOWN_ELEV + 0.10, 82.8);
townParkedCop.root.rotation.y = -Math.PI / 2;
scene.add(townParkedCop.root);
parkedCars.push(townParkedCop);

const townParkedIceCream = buildIceCreamTruckMesh();
townParkedIceCream.root.position.set(-18.5, TOWN_ELEV + 0.10, 82.8);
townParkedIceCream.root.rotation.y = Math.PI / 2;
scene.add(townParkedIceCream.root);
parkedCars.push(townParkedIceCream);

export const policePool = [];
for (let i = 0; i < 4; i++) {
  const copMesh = buildPoliceCruiserMesh();
  copMesh.root.visible = false;
  scene.add(copMesh.root);
  policePool.push({ veh: copMesh, active: false, vx: 0, vz: 0, angle: 0, skidTimer: 0 });
}

// Geparkeerde auto's: lichten uit
parkedCars.forEach((v) => setVehicleLights(v, false));
