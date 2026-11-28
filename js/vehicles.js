import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, pineSnowCapObjects } from './scene-setup.js';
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
  // Stationwagen in het nieuwe design, herkenbaar aan de rode lak, de crème cabine en de houten zijpanelen
  const c = buildCarShell('wagon', makeToonMat(0xd95136), makeToonMat(0xfff3de));
  const { body, S } = c;
  const woodMat = makeToonMat(0xba7c45);
  const woodDark = makeToonMat(0x8a5a32);
  [-1, 1].forEach((sd) => {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, S.L - 1.4), woodMat);
    panel.position.set(sd * (S.W / 2 + 0.01), c.yT - 0.27, -0.25);
    body.add(panel);
    [0.18, -0.18].forEach((dy) => {
      const lath = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, S.L - 1.4), woodDark);
      lath.position.set(sd * (S.W / 2 + 0.02), c.yT - 0.27 + dy, -0.25);
      body.add(lath);
    });
  });
  // dakrek
  [-1, 1].forEach((sd) => {
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, (c.zf1 - c.zr1) * 0.85), carTrimDark);
    r.position.set(sd * (S.W / 2 - 0.28), c.yR + 0.05, c.mid);
    body.add(r);
  });
  // kerstboom op het dak (alleen in de winter)
  const roofXmasTree = new THREE.Group();
  const rTreeCone = createOutlinedMesh(new THREE.ConeGeometry(0.68, 2.1, 7), makeToonMat(0x25633d), 0.035, false);
  rTreeCone.rotation.x = -Math.PI / 2;
  rTreeCone.position.set(0, c.yR + 0.4, -0.1);
  roofXmasTree.add(rTreeCone);
  roofXmasTree.visible = false;
  body.add(roofXmasTree);
  pineSnowCapObjects.push(roofXmasTree);
  return {
    root: c.root, body, wheels: c.wheels, frontPivots: c.frontPivots,
    name: 'Woody Wagon',
    radius: 1.45, rearAxleZ: -1.22, trackHalfW: 0.98,
    stats: { baseSpeed: 34, maxSpeed: 55, baseAccel: 38, peakAccel: 70, turnRate: 2.65, driftGripMod: 1.0, mass: 1.0 }
  };
}

export function buildYellowTaxiMesh() {
  // Gele sedan met een zwart-wit geblokte streep en het taxibordje op het dak
  const taxiYellow = makeToonMat(0xffbe19);
  const c = buildCarShell('sedan', taxiYellow);
  const { body, S } = c;
  const checkDark = makeToonMat(0x26211e);
  const checkLight = makeToonMat(0xf6f2ea);
  [-1, 1].forEach((sd) => {
    for (let k = 0; k < 14; k++) {
      for (let row = 0; row < 2; row++) {
        const sq = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.2), (k + row) % 2 ? checkLight : checkDark);
        sq.position.set(sd * (S.W / 2 + 0.01), c.yT - 0.33 + row * 0.1, -1.3 + k * 0.2);
        body.add(sq);
      }
    }
  });
  const sign = createOutlinedMesh(new THREE.BoxGeometry(0.75, 0.26, 0.34), headLightGlow, 0.03, false, false);
  sign.position.set(0, c.yR + 0.15, c.mid);
  body.add(sign);
  return {
    root: c.root, body, wheels: c.wheels, frontPivots: c.frontPivots,
    name: 'Yellow Cab Taxi',
    radius: 1.45, rearAxleZ: -1.2, trackHalfW: 0.96,
    stats: { baseSpeed: 37, maxSpeed: 59, baseAccel: 42, peakAccel: 78, turnRate: 2.95, driftGripMod: 0.82, mass: 0.95 }
  };
}

export function buildPickupTruckMesh(paintHex = 0x3f78a8, label = 'V8 Pickup') {
  // Pickup in het nieuwe design: cabine met neus, en een open laadbak met wanden en een klep
  const truckMat = makeToonMat(paintHex);
  const c = buildCarShell('pickup', truckMat);
  const { body, S } = c;
  const bedLen = c.zr0 - 0.08 - (-c.half);
  const bedMid = (-c.half + c.zr0 - 0.08) / 2;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(S.W - 0.26, 0.04, bedLen), carTrimDark);
  floor.position.set(0, c.yT + 0.01, bedMid);
  body.add(floor);
  [-1, 1].forEach((sd) => {
    const wall = createOutlinedMesh(new THREE.BoxGeometry(0.12, 0.38, bedLen), truckMat, 0.025, false);
    wall.position.set(sd * (S.W / 2 - 0.06), c.yT + 0.19, bedMid);
    body.add(wall);
  });
  const tailgate = createOutlinedMesh(new THREE.BoxGeometry(S.W, 0.38, 0.1), truckMat, 0.025, false);
  tailgate.position.set(0, c.yT + 0.19, -c.half + 0.05);
  body.add(tailgate);
  const front = createOutlinedMesh(new THREE.BoxGeometry(S.W, 0.38, 0.1), truckMat, 0.025, false);
  front.position.set(0, c.yT + 0.19, c.zr0 - 0.08);
  body.add(front);
  return {
    root: c.root, body, wheels: c.wheels, frontPivots: c.frontPivots,
    name: label,
    radius: 1.6, rearAxleZ: -1.35, trackHalfW: 1.02,
    stats: { baseSpeed: 35, maxSpeed: 57, baseAccel: 40, peakAccel: 74, turnRate: 2.55, driftGripMod: 0.9, mass: 1.35 }
  };
}

export function buildPoliceCruiserMesh() {
  // Sedan in politiekleuren: zwart met witte deuren en dak, duwstang voor en zwaailichten op het dak
  const copBlack = makeToonMat(0x23262b);
  const copWhite = makeToonMat(0xf5f7fa);
  const c = buildCarShell('sedan', copBlack, copWhite);
  const { body, S } = c;
  [-1, 1].forEach((sd) => {
    const doors = new THREE.Mesh(new THREE.BoxGeometry(0.03, c.yT - c.yB - 0.16, 1.9), copWhite);
    doors.position.set(sd * (S.W / 2 + 0.005), (c.yB + c.yT) / 2 + 0.04, 0.05);
    body.add(doors);
  });
  const bullbar = createOutlinedMesh(new THREE.BoxGeometry(1.55, 0.55, 0.3), darkPushbarMat, 0.04, false);
  bullbar.position.set(0, 0.66, c.half + 0.25);
  body.add(bullbar);
  const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.36), carTrimDark);
  barBase.position.set(0, c.yR + 0.04, c.mid);
  body.add(barBase);
  const redBar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.34), redFlashMat);
  redBar.position.set(-0.36, c.yR + 0.19, c.mid);
  body.add(redBar);
  const blueBar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.34), blueFlashMat);
  blueBar.position.set(0.36, c.yR + 0.19, c.mid);
  body.add(blueBar);
  const sirenLight = new THREE.PointLight(0xff2222, 0, 22);
  sirenLight.position.set(0, 2.6, 0);
  c.root.add(sirenLight);
  return {
    root: c.root, body, wheels: c.wheels, frontPivots: c.frontPivots, redBar, blueBar, sirenLight,
    isPoliceModel: true, playerSirenOn: true,
    name: 'Sheriff Interceptor',
    radius: 1.55, rearAxleZ: -1.3, trackHalfW: 1.0,
    stats: { baseSpeed: 39, maxSpeed: 63, baseAccel: 45, peakAccel: 85, turnRate: 2.85, driftGripMod: 0.88, mass: 1.25 }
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


export function buildSchoolBusMesh() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const busYellow = makeToonMat(0xf5a618);

  const nose = createOutlinedMesh(new THREE.BoxGeometry(2.15, 1.15, 1.45), busYellow, 0.055);
  nose.position.set(0, 1.05, 2.55);
  body.add(nose);

  const coach = createOutlinedMesh(new THREE.BoxGeometry(2.45, 2.05, 5.2), busYellow, 0.06);
  coach.position.set(0, 1.55, -0.65);
  body.add(coach);

  const frontWin = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 0.72), warmWindowMat);
  frontWin.position.set(0, 2.02, 1.98);
  body.add(frontWin);

  const sideWins = new THREE.Mesh(new THREE.BoxGeometry(2.50, 0.58, 4.2), warmWindowMat);
  sideWins.position.set(0, 1.95, -0.65);
  body.add(sideWins);

  attachHeadlightBulbs(body, 0.95, 3.2, 0.78);
  attachHeadlightBeams(body, 3.2, 0.78);
  attachTailLights(body, 1.0, -3.15, 0.78);

  addVehicleDetails(body, { frontZ: 3.28, rearZ: -3.25, width: 2.45, plateY: 0.75, mirrorY: 2.0, mirrorZ: 2.2, frontBumperY: 0.55, rearBumperY: 0.6 });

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
