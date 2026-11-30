import { amberFlashMat, attachHeadlightBeams, attachHeadlightBulbs, attachTailLights, buildSteerableWheels, extrudeCross, extrudeProfile, headLightGlow, pwBox, pwBumpers, pwChrome, pwDark, pwDecal, pwExhaust, pwGlassMat, pwGrille, pwMirrors, pwPillarPair, pwPlate, pwSnow, pwTextTexture, pwWheelArches, pwWipers, redFlashMat } from './vehicle-kit.js';

// Bedrijfswagens: pickup (met lading en hond), schoolbus, vrachtwagen, sneeuwschuiver, ijscowagen en tractor.
import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, pineSnowCapObjects, addOutline, addFrameOutline } from '../core/scene-setup.js';
import { warmWindowMat } from '../places/town.js';
import { logoSignTexture } from '../core/logos.js';

// Hond van de boer: zittend in de laadbak, rond en zacht zoals de andere dieren, met comic-ogen (zonder
// lichtpuntje), flaporen, halsband, tong uit de bek en een staart die over de bodem kwispelt
export const dogFurMat = makeToonMat(0xc88a4a);
export const dogEarMat = makeToonMat(0x8a5530);
export const dogMuzzleMat = makeToonMat(0xecd0a4);
export const dogNoseMat = makeToonMat(0x1d1612);
export const dogCollarMat = makeToonMat(0xc8262f);
export const dogTongueMat = makeToonMat(0xe57a8a);
export const dogEyeWhiteMat = makeToonMat(0xffffff);
export const dogPupilMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
export function buildPickupDog() {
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

export function pwPickupCargo(body, bedMid, bedLen, y) {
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
  const hitch = addOutline(new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), pwChrome), 0.013);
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
      const pane = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.6), pwGlassMat), 0.02);
      pane.rotation.y = sd * Math.PI / 2;
      pane.position.set(sd * 1.305, 1.95, 1.25 - k * 0.62);
      body.add(pane);
    }
    [2.36, 1.56, 0.98].forEach((y) => pwBox(body, black, 0.03, 0.07, 5.1, sd * 1.305, y, -0.65));
    pwDecal(body, pwTextTexture('PINEWOOD SCHOOL DISTRICT', { w: 1024, h: 96, font: 62 }), 3.6, 0.34, sd * 1.312, 1.27, -1.0, sd * Math.PI / 2);
  });
  // voorkant van de bak: voorruit in twee delen, verlicht bord en knipperlichten
  [-0.5, 0.5].forEach((x) => {
    const ws = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.72), pwGlassMat));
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
    const d = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(0.32, 1.5), pwGlassMat));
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
    const p = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(w, 0.55), pwGlassMat));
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
export const PW_TRUCK_BRANDS = {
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
    const brandTex = brand === 'PINEWOOD TIMBER'
      ? logoSignTexture('timber', { lines: ['PINEWOOD', 'TIMBER'], worldW: 3.0, worldH: 1.0, fg: '#2b2f36', role: 'vehicle' })
      : pwTextTexture(brand, { w: 1024, h: 128, fg: '#2b2f36', font: 92 });
    if (brand === 'PINEWOOD TIMBER') pwDecal(body, brandTex, 3.0, 1.0, sd * 1.325, 2.2, -1.05, sd * Math.PI / 2);
    else pwDecal(body, brandTex, 3.8, 0.48, sd * 1.325, 2.15, -1.05, sd * Math.PI / 2);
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
    if (sd < 0) pwDecal(body, logoSignTexture('icecream', { lines: ["PINEY'S", 'ICE CREAM'], worldW: 2.4, worldH: 0.7, fg: '#f07197', role: 'vehicle' }), 2.4, 0.7, sd * 1.162, 1.9, -0.6, sd * Math.PI / 2); // midden van de verkoopbak (1,3-2,5 m)
  });
  // achterkant: naam en een knipoog
  pwDecal(body, logoSignTexture('icecream', { lines: ["PINEY'S"], worldW: 1.5, worldH: 0.55, fg: '#f07197', role: 'vehicle' }), 1.5, 0.55, 0, 1.9, -2.19, Math.PI);
  // verkoopluik rechts met toonbankje, gestreepte luifel en lampjes
  const hatch = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.72), warmWindowMat));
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
    const b = addOutline(new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), bulbMat), 0.008);
    b.position.set(1.92, 2.08, -1.5 + k * 0.36);
    body.add(b);
  }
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
  const glass = addOutline(new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.1, 1.3), pwGlassMat), 0.02);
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

