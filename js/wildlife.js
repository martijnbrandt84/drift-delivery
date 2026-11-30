import * as THREE from 'three';
import { scene, makeToonMat } from './scene-setup.js';
import { animalLeg, makeBodyGeo, furColors, kitVertexMat, addEyes, addNose, addSnout, addEar, addRoundEar, setLegPhases, taperTube, addFluffyTail, bakeBodyTexture, createOutlinedMesh, withOutlineScale, hitLocal, eyeStyle, addLeafEar, darkInk, GAITS } from './animal-kit.js';
import { getClosestNetworkRoad, WATER_LEVEL } from './roads.js';
import { getDistToRivers, getLakeShoreRadius } from './water-lots.js';
import { getTerrainHeight } from './terrain.js';
import { isInsideTownFootprint } from './props.js';
import { MOOSE_LAKE } from './landscape.js';
import { ruralLots } from './water-lots.js';

// =========================================================
// DIEREN IN HET WILD: KALKOENEN, HERTEN, VOSSEN,
// BEREN, WASBEREN, BEVERS, EENDEN & ZWANEN
// =========================================================
export const turkeys = [];
export const deerList = [];
export const foxes = [];
export const ducks = [];
export const chickens = [];

const turkeyFeatherMat = makeToonMat(0x593724);
const turkeyTailMat = makeToonMat(0x8c512d);
const turkeyHeadBlueMat = makeToonMat(0x4c749c);
const wattleRedMat = makeToonMat(0xe62e2e);
export const beakYellowMat = makeToonMat(0xf4a226);

const deerFurMat = makeToonMat(0xb57242);
const deerBellyMat = makeToonMat(0xf7ead9);
const deerNoseMat = makeToonMat(0x1c1716);
const deerNostrilMat = new THREE.MeshBasicMaterial({ color: 0x050404 });
const deerEyeMat = makeToonMat(0x2a1a12);
const deerGlintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const antlerMat = makeToonMat(0xe8d4b4);
export const darkHoofMat = makeToonMat(0x2e2621);

const foxMat = makeToonMat(0xe0632b);
const foxWhite = makeToonMat(0xf7ead9);
const foxSockMat = makeToonMat(0x2f2420); // zwarte 'sokken', zoals bij een echte vos
export const foxDarkMat = makeToonMat(0x362a24);

const bearFurMat = makeToonMat(0x24201e); // Amerikaanse zwarte beer
const bearSnoutMat = makeToonMat(0xa8835c); // lichtbruine snuit
const bearNoseMat = makeToonMat(0x120d0b);
const bearPawMat = makeToonMat(0x1a1715); // voetzolen
const bearRimMat = makeToonMat(0x5a4a3e); // licht randje om oog en oor, zichtbaar op de zwarte vacht

const raccoonFurMat = makeToonMat(0x7d766e);
const raccoonMaskMat = makeToonMat(0x2b2725);
const raccoonLightMat = makeToonMat(0xb5aea4);

const beaverFurMat = makeToonMat(0x7d4a28); // roodbruin, anders dan de beer
// platte staart met een ruitjespatroon van schubben (leesbaar van boven en schuin opzij)
const beaverTailMat = (() => {
  const S = 64;
  const data = new Uint8Array(S * S * 4);
  const base = [0x5a, 0x4a, 0x44];
  const line = [0x2a, 0x21, 0x1d];
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const a = ((x + y) % 16 + 16) % 16;
      const b = ((x - y) % 16 + 16) % 16;
      const onLine = a < 2 || b < 2;
      const c = onLine ? line : base;
      const j = (y * S + x) * 4;
      data[j] = c[0]; data[j + 1] = c[1]; data[j + 2] = c[2]; data[j + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, S, S);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 2.2);
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return makeToonMat(0xffffff, { map: tex });
})();
const beaverToothMat = makeToonMat(0xe8923a); // oranje knaagtanden, zoals bij echte bevers
const beaverGrooveMat = makeToonMat(0x2e2119);

const duckBodyMat = makeToonMat(0x3d3f33);
const duckWhiteMat = makeToonMat(0xf2ead8);
const duckBeakMat = makeToonMat(0xf4a226);
const swanWhiteMat = makeToonMat(0xfaf8f2);

function createWildTurkey() {
  const root = new THREE.Group();
  const bodyGrp = new THREE.Group();
  root.add(bodyGrp);

  const plumpBody = createOutlinedMesh(new THREE.SphereGeometry(0.45, 10, 9), turkeyFeatherMat, 0.03, true, false);
  plumpBody.scale.set(0.95, 0.92, 1.2);
  plumpBody.position.y = 0.58;
  bodyGrp.add(plumpBody);

  const fanGeo = new THREE.CylinderGeometry(0.72, 0.2, 0.11, 11, 1, false, 0, Math.PI);
  const fanTail = createOutlinedMesh(fanGeo, turkeyTailMat, 0.028, false, false);
  fanTail.rotation.x = Math.PI * 0.42;
  fanTail.rotation.y = Math.PI * 0.5;
  fanTail.position.set(0, 0.84, -0.46);
  bodyGrp.add(fanTail);

  const tailTipBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.73, 0.66, 0.12, 11, 1, true, 0, Math.PI),
    turkeyFeatherMat
  );
  tailTipBand.rotation.x = Math.PI * 0.42;
  tailTipBand.rotation.y = Math.PI * 0.5;
  tailTipBand.position.set(0, 0.85, -0.47);
  bodyGrp.add(tailTipBand);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.78, 0.36);
  bodyGrp.add(headPivot);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.36, 7), turkeyHeadBlueMat);
  neck.position.set(0, 0.16, 0.05);
  headPivot.add(neck);

  const head = createOutlinedMesh(new THREE.SphereGeometry(0.16, 8, 8), turkeyHeadBlueMat, 0.02, false, false);
  head.position.set(0, 0.35, 0.11);
  headPivot.add(head);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.21, 6), beakYellowMat);
  beak.rotation.x = Math.PI * 0.5;
  beak.position.set(0, 0.35, 0.27);
  headPivot.add(beak);

  const wattle = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 6), wattleRedMat);
  wattle.scale.set(0.65, 1.9, 0.7);
  wattle.position.set(0, 0.22, 0.22);
  headPivot.add(wattle);

  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.52), turkeyTailMat);
  leftWing.position.set(-0.43, 0.6, 0);
  bodyGrp.add(leftWing);

  const rightWing = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.52), turkeyTailMat);
  rightWing.position.set(0.43, 0.6, 0);
  bodyGrp.add(rightWing);

  const legs = [];
  [-0.14, 0.14].forEach((lx, k) => {
    const pivot = new THREE.Group();
    pivot.position.set(lx, 0.36, 0);
    bodyGrp.add(pivot);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.36, 5), beakYellowMat);
    leg.position.y = -0.18;
    pivot.add(leg);
    legs.push({ pivot, sign: k === 0 ? 1 : -1 });
  });

  return { root, bodyGrp, bodyGroup: bodyGrp, headPivot, fanTail, leftWing, rightWing, legs, species: 'turkey' };
}


const deerBodyMat = makeToonMat(0xffffff, { vertexColors: true });
const deerBodyGeo = (() => {
  const geo = new THREE.SphereGeometry(1, 24, 16);
  geo.rotateX(Math.PI / 2); // polen voor en achter, zodat de vorm netjes langs de lengte verloopt
  const pos = geo.attributes.position;
  const bump = (v, c, w) => Math.exp(-((v - c) * (v - c)) / (w * w));
  const colors = [];
  const fur = new THREE.Color(0xb57242);
  const back = new THREE.Color(0x9a5c34);
  const belly = new THREE.Color(0xf7ead9);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i); // -1 achter .. 1 voor
    // halve hoogte en breedte langs het lijf: borst diep, taille smal, heup rond
    const h = 0.3 + 0.055 * bump(z, 0.5, 0.35) + 0.04 * bump(z, -0.55, 0.35) - 0.03 * bump(z, 0.0, 0.3);
    const w = 0.27 + 0.03 * bump(z, 0.45, 0.4) + 0.06 * bump(z, -0.55, 0.35) - 0.03 * bump(z, -0.05, 0.3);
    // buik iets opgetrokken bij de taille, rug een tikje hoger bij de heup en de schoft
    const tuck = y < 0 ? 1 - 0.18 * bump(z, -0.1, 0.4) : 1;
    const lift = 0.035 * bump(z, -0.55, 0.35) + 0.02 * bump(z, 0.55, 0.25);
    pos.setXYZ(i, x * w, y * h * tuck + lift, z * 0.78);
    // kleur: donkere rug, lichte buik
    c.copy(fur);
    if (y > 0.55) c.lerp(back, Math.min(1, (y - 0.55) / 0.3));
    if (y < -0.62) c.lerp(belly, Math.min(1, (-0.62 - y) / 0.15));
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
})();

function createCartoonDeer(hasAntlers) {
  // Het vertrouwde hert (ronde romp, blokkop, dikke omlijning), verfijnd: diepere borst, lichte buik, witte
  // spiegel met een staart die omhoog gaat bij het vluchten, snuit met neus en ogen, oren die draaien,
  // poten met knie en hoef. De bok heeft een vertakt gewei.
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // romp uit een stuk: diepe borst met schouders, opgetrokken taille en een ronde, iets hogere heup.
  // De vacht kleurt mee: donkerder rug, lichte buik (met vertex-kleuren, dus zonder losse lapjes).
  const torso = createOutlinedMesh(deerBodyGeo, deerBodyMat, 0.032, true, false);
  torso.position.set(0, 1.07, -0.03);
  bodyGroup.add(torso);
  // witte spiegel
  const rump = new THREE.Mesh(new THREE.SphereGeometry(0.2, 9, 7), deerBellyMat);
  rump.scale.set(0.95, 1.05, 0.45);
  rump.position.set(0, 1.12, -0.69);
  bodyGroup.add(rump);
  // staart: bruin van boven, wit van onderen; als 'witte vlag' omhoog bij het vluchten
  const tail = new THREE.Group();
  tail.position.set(0, 1.26, -0.72);
  const tailTop = createOutlinedMesh(new THREE.SphereGeometry(0.1, 7, 6), deerFurMat, 0.015, false, false);
  tailTop.scale.set(0.9, 1.5, 0.6);
  tailTop.position.set(0, -0.1, -0.03);
  tail.add(tailTop);
  const tailUnder = new THREE.Mesh(new THREE.SphereGeometry(0.09, 7, 6), deerBellyMat);
  tailUnder.scale.set(0.85, 1.4, 0.5);
  tailUnder.position.set(0, -0.1, 0.02);
  tail.add(tailUnder);
  tail.rotation.x = 0.25;
  bodyGroup.add(tail);

  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 1.22, 0.52);
  bodyGroup.add(neckPivot);
  const neck = createOutlinedMesh(new THREE.CylinderGeometry(0.13, 0.2, 0.56, 8), deerFurMat, 0.025, false, false);
  neck.position.set(0, 0.24, 0.09);
  neck.rotation.x = 0.35;
  neckPivot.add(neck);
  const throat = new THREE.Mesh(new THREE.SphereGeometry(0.1, 7, 6), deerBellyMat);
  throat.scale.set(0.75, 0.55, 0.45);
  throat.position.set(0, 0.36, 0.21);
  neckPivot.add(throat);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.52, 0.28);
  neckPivot.add(headGroup);
  // ronde kop die naar voren taps toeloopt naar een smalle snuit (zoals een echt hert, in de ronde stijl van het lijf)
  const skull = createOutlinedMesh(new THREE.SphereGeometry(0.17, 12, 10), deerFurMat, 0.026, false, false);
  skull.scale.set(0.95, 0.92, 1.1);
  skull.position.set(0, 0.04, -0.02);
  headGroup.add(skull);
  const snoutGeo = new THREE.CylinderGeometry(0.075, 0.135, 0.3, 12, 1);
  snoutGeo.rotateX(Math.PI / 2);
  const snout = createOutlinedMesh(snoutGeo, deerFurMat, 0.022, false, false);
  snout.scale.set(1, 0.85, 1);
  snout.position.set(0, -0.025, 0.17);
  snout.rotation.x = 0.18;
  headGroup.add(snout);
  const muzzleTip = createOutlinedMesh(new THREE.SphereGeometry(0.078, 10, 8), deerFurMat, 0.018, false, false);
  muzzleTip.scale.set(1, 0.85, 0.9);
  muzzleTip.position.set(0, -0.055, 0.31);
  headGroup.add(muzzleTip);
  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.07, 9, 7), deerBellyMat);
  chin.scale.set(1, 0.6, 1.5);
  chin.position.set(0, -0.1, 0.24);
  headGroup.add(chin);
  // neus: glanzende zwarte neusspiegel in hartvorm met neusgaten, een lichtpuntje en een lijntje naar de mond,
  const noseGroup = new THREE.Group();
  noseGroup.position.set(0, -0.035, 0.37);
  headGroup.add(noseGroup);
  [-1, 1].forEach((sd) => {
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.036, 9, 7), deerNoseMat);
    lobe.scale.set(1, 0.9, 0.75);
    lobe.position.set(sd * 0.024, 0.008, 0);
    noseGroup.add(lobe);
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 5), deerNostrilMat);
    nostril.scale.set(1.3, 0.8, 0.6);
    nostril.position.set(sd * 0.03, -0.004, 0.024);
    noseGroup.add(nostril);
  });
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), deerNoseMat);
  noseTip.scale.set(1.1, 0.8, 0.7);
  noseTip.position.set(0, -0.016, 0.004);
  noseGroup.add(noseTip);
  const noseShine = new THREE.Mesh(new THREE.SphereGeometry(0.009, 5, 4), deerGlintMat);
  noseShine.position.set(-0.02, 0.03, 0.022);
  noseGroup.add(noseShine);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.045, 0.008), deerNoseMat);
  lip.position.set(0, -0.055, 0.012);
  noseGroup.add(lip);
  // ogen: groot, donker en zacht, met een lichte ring en twee lichtpuntjes (een groot en een klein),
  // wat de blik vriendelijk en levendig maakt
  if (eyeStyle.comic) addEyes(headGroup, { name: 'hert', headW: 0.34, x: 0.13, y: 0.06, z: 0.055, r: 0.04, yaw: 0.95 });
  else [-1, 1].forEach((sd) => {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(sd * 0.13, 0.06, 0.055);
    eyeGroup.rotation.y = sd * 0.95;
    headGroup.add(eyeGroup);
    const ring = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), deerBellyMat);
    ring.scale.set(1.15, 0.92, 0.35);
    eyeGroup.add(ring);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), deerEyeMat);
    eye.scale.set(1.12, 1.04, 0.55);
    eye.position.z = 0.012;
    eyeGroup.add(eye);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 5), deerGlintMat);
    glint.position.set(0.014, 0.018, 0.034);
    eyeGroup.add(glint);
    const glint2 = new THREE.Mesh(new THREE.SphereGeometry(0.007, 5, 4), deerGlintMat);
    glint2.position.set(-0.017, -0.013, 0.032);
    eyeGroup.add(glint2);
  });
  // oren op een scharniertje (draaien, flappen, spitsen)
  // grote, holle blad-oren met een lichte binnenkant en een donker randje aan de punt
  const ears = [-1, 1].map((sd) => addLeafEar(headGroup, sd, 0.12, 0.14, -0.08, 0.078, 0.29, deerFurMat, deerBellyMat, 0.9, { tipMat: darkHoofMat }));

  if (hasAntlers) {
    // gewei zoals vroeger, met een extra vertakking
    [-0.12, 0.12].forEach((ax) => {
      const sign = ax < 0 ? -1 : 1;
      const beam = createOutlinedMesh(new THREE.CylinderGeometry(0.026, 0.038, 0.52, 5), antlerMat, 0.012, false, false);
      beam.position.set(ax, 0.38, -0.06);
      beam.rotation.z = -sign * 0.28;
      beam.rotation.x = -0.15;
      headGroup.add(beam);
      const tine = createOutlinedMesh(new THREE.CylinderGeometry(0.02, 0.028, 0.24, 5), antlerMat, 0.012, false, false);
      tine.position.set(ax + sign * 0.12, 0.46, 0.0);
      tine.rotation.z = -sign * 0.85;
      headGroup.add(tine);
      const front = createOutlinedMesh(new THREE.CylinderGeometry(0.018, 0.025, 0.2, 5), antlerMat, 0.012, false, false);
      front.position.set(ax + sign * 0.03, 0.34, 0.06);
      front.rotation.x = 0.8;
      headGroup.add(front);
    });
  }

  const legs = [];
  // de bovenbenen beginnen in het lijf, zodat schouder en dij er vloeiend uit groeien
  [[-0.17, 0.4, true], [0.17, 0.4, true], [-0.17, -0.45, false], [0.17, -0.45, false]].forEach(([lx, lz, front]) => {
    legs.push(front
      ? animalLeg(bodyGroup, lx, 0.92, lz, 0.5, 0.38, 0.11, 0.07, 0.058, deerFurMat, darkHoofMat, true)
      : animalLeg(bodyGroup, lx, 0.98, lz, 0.56, 0.38, 0.15, 0.072, 0.058, deerFurMat, darkHoofMat, false));
  });
  // stap in vier tellen zoals alle viervoeters: linksachter, linksvoor, rechtsachter, rechtsvoor
  setLegPhases(legs, GAITS.walk);
  legs.forEach((l, k) => { l.sign = k === 0 || k === 3 ? 1 : -1; });
  return { root, bodyGroup, neckPivot, headGroup, ears, tail, legs, gait: 'deer', species: 'deer' };
}

// ---- Beer: zwaar en breed, hoge schouderbult, dikke nek, grote ronde kop met volle wangen en een brede
// lichte snuit, kleine ogen, ronde oren en korte dikke poten met donkere voetzolen ----
// Amerikaanse zwarte beer: geen schouderbult (zoals een grizzly), een rechte rug met het achterwerk iets hoger
// dan de schouders, wat slanker, langere poten, een lange taps toelopende lichtbruine snuit en grote oren
const bearBodyGeo = makeBodyGeo({
  len: 0.95, h: 0.5, w: 0.54,
  hBumps: [[0.05, -0.5, 0.35]],
  wBumps: [[0.05, -0.45, 0.4], [0.04, 0.4, 0.4]],
  lifts: [[0.06, -0.45, 0.45]],
  tuck: [0.08, -0.1, 0.5],
  haunches: [[0.24, -0.55, 0.32], [0.12, 0.5, 0.3]],
  colorAt: furColors(0x24201e, 0x1b1816, 0x302a27)
});
const createForestBear = withOutlineScale(1, function createForestBear() {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const torso = createOutlinedMesh(bearBodyGeo, kitVertexMat, 0.04, true, false);
  torso.position.set(0, 1.1, -0.05);
  bodyGroup.add(torso);
  const tail = createOutlinedMesh(new THREE.SphereGeometry(0.1, 8, 6), bearFurMat, 0.018, false, false);
  tail.position.set(0, 1.28, -0.98);
  bodyGroup.add(tail);

  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 1.26, 0.74);
  bodyGroup.add(neckPivot);
  // nek zonder eigen lijn: die zou als ring om de kop te zien zijn; lijf en kop geven samen het silhouet
  const neck = new THREE.Mesh(new THREE.SphereGeometry(0.33, 16, 12), bearFurMat);
  neck.scale.set(1.0, 0.95, 0.9);
  neck.position.set(0, 0.0, 0.08);
  neckPivot.add(neck);
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.06, 0.42);
  headGroup.scale.setScalar(1.12);
  neckPivot.add(headGroup);
  const skull = createOutlinedMesh(new THREE.SphereGeometry(0.29, 14, 12), bearFurMat, 0.034, false, false);
  skull.scale.set(1.08, 0.96, 1.05);
  headGroup.add(skull);
  // lange, taps toelopende lichtbruine snuit met een rechte neusrug
  addSnout(headGroup, 0.165, 0.095, 0.36, bearSnoutMat, 0, -0.06, 0.38, 0.06, 0.024);
  const muzzle = createOutlinedMesh(new THREE.SphereGeometry(0.1, 12, 10), bearSnoutMat, 0.02, false, false);
  muzzle.scale.set(1.05, 0.85, 0.85);
  muzzle.position.set(0, -0.08, 0.55);
  headGroup.add(muzzle);
  addNose(headGroup, 0, -0.035, 0.635, 1.5, bearNoseMat);
  addEyes(headGroup, { name: 'beer', headW: 0.63, x: 0.13, y: 0.08, z: 0.22, r: 0.054, yaw: 0.55, ringMat: bearRimMat });
  // grote, rechtop staande oren
  const ears = [-1, 1].map((sd) => addRoundEar(headGroup, sd, 0.2, 0.29, -0.06, 0.14, bearFurMat, bearRimMat));

  const legs = [];
  [[-0.34, 0.5, true], [0.34, 0.5, true], [-0.34, -0.6, false], [0.34, -0.6, false]].forEach(([lx, lz, front]) => {
    legs.push(front
      ? animalLeg(bodyGroup, lx * 0.9, 1.07, lz, 0.6, 0.38, 0.24, 0.18, 0.17, bearFurMat, bearPawMat, true, { foot: 'paw', stance: 'planti', simple: true, pawScale: 1.15, toes: true })
      : animalLeg(bodyGroup, lx * 0.88, 1.12, lz, 0.64, 0.38, 0.25, 0.18, 0.17, bearFurMat, bearPawMat, false, { foot: 'paw', stance: 'planti', simple: true, pawScale: 1.15, toes: true }));
  });
  setLegPhases(legs, GAITS.walk);
  // onderlinge maat: grote dieren ongeveer 1,4x echte maat, kleine dieren iets meer vergroot (leesbaarheid)
  bodyGroup.scale.setScalar(0.88);
  darkInk(root);
  return { root, bodyGroup, neckPivot, headGroup, ears, legs, sway: 0.05, bob: 0.03, species: 'bear' };
});

// ---- Vos: slank met lange benen; de kop is een stuk dat van brede wangen naar een smalle snuit loopt,
// oranje boven en wit onder, met witte wangplukken, donkere schuine ogen, grote oren met zwarte achterkant,
// zwarte sokken en een dikke pluizige staart met een witte punt ----
const foxBodyGeo = (() => {
  const fur = new THREE.Color(0xe0632b);
  const back = new THREE.Color(0xc4511f);
  const white = new THREE.Color(0xf7ead9);
  return makeBodyGeo({
    len: 0.41, h: 0.17, w: 0.14,
    hBumps: [[0.045, 0.5, 0.35]], wBumps: [[0.025, 0.45, 0.4]],
    tuck: [0.2, -0.1, 0.4], lifts: [[0.015, -0.5, 0.3]],
    haunches: [[0.34, -0.62, 0.3], [0.16, 0.6, 0.28]],
    colorAt: (x, y, z, c) => {
      c.copy(fur);
      if (y > 0.55) c.lerp(back, Math.min(1, (y - 0.55) / 0.3));
      if (y < -0.55 || (z > 0.5 && y < 0.2)) c.copy(white);
    }
  });
})();
const foxHeadGeo = (() => {
  const fur = new THREE.Color(0xe0632b);
  const white = new THREE.Color(0xf7ead9);
  return makeBodyGeo({
    // van opzij: een ronde schedel achter, een duidelijke 'stop' waar het voorhoofd overgaat in de snuit, en
    // een smalle, rechte snuit die iets lager ligt; de kaaklijn loopt rustig door
    len: 0.2, h: 0.1, w: 0.13, segW: 40, segH: 28,
    hBumps: [[0.03, -0.3, 0.45], [-0.055, 1.0, 0.5], [-0.024, 0.35, 0.2]],
    wBumps: [[-0.105, 1.0, 0.75], [0.01, -0.2, 0.4]],
    lifts: [[0.022, -0.2, 0.4], [-0.03, 1.0, 0.5], [-0.024, 0.35, 0.2]],
    colorAt: (x, y, z, c) => {
      c.copy(fur);
      if (y < -0.15 + z * 0.1 && z > -0.6) c.copy(white); // witte kaak, wangen en snuit-onderkant
    }
  });
})();
const createCartoonFox = withOutlineScale(1, function createCartoonFox() {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const torso = createOutlinedMesh(foxBodyGeo, kitVertexMat, 0.024, true, false);
  torso.position.set(0, 0.52, 0);
  bodyGroup.add(torso);

  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.6, 0.31);
  bodyGroup.add(neckPivot);
  const neck = createOutlinedMesh(new THREE.CylinderGeometry(0.085, 0.12, 0.24, 10), foxMat, 0.02, false, false);
  neck.position.set(0, 0.06, 0.04);
  neck.rotation.x = 0.55;
  neckPivot.add(neck);
  const bib = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), foxWhite);
  bib.scale.set(1, 1.2, 0.7);
  bib.position.set(0, 0.01, 0.1);
  neckPivot.add(bib);
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.18, 0.15);
  headGroup.scale.setScalar(1.2);
  neckPivot.add(headGroup);
  const head = createOutlinedMesh(foxHeadGeo, kitVertexMat, 0.02, false, false);
  head.position.z = 0.06;
  headGroup.add(head);
  // witte wangplukken die naar achteren en opzij uitsteken
  [-1, 1].forEach((sd) => {
    const tuft = createOutlinedMesh(new THREE.ConeGeometry(0.045, 0.12, 8), foxWhite, 0.014, false, false);
    tuft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(sd * 0.75, -0.35, -0.55).normalize());
    tuft.position.set(sd * 0.1, -0.05, -0.01);
    headGroup.add(tuft);
  });
  addNose(headGroup, 0, -0.035, 0.262, 0.55, undefined, false);
  addEyes(headGroup, { name: 'vos', x: 0.07, y: 0.052, z: 0.07, r: 0.035, yaw: 0.45, fwd: 0.85, tilt: 0.25, cute: true, embed: 0.45, onto: { geo: foxHeadGeo, offset: [0, 0, 0.06] } });
  // vossenoren: groot en driehoekig, oranje met een crème binnenkant vol pluis en zwarte punten
  const ears = [-1, 1].map((sd) => addLeafEar(headGroup, sd, 0.075, 0.07, -0.045, 0.07, 0.2, foxMat, foxWhite, 0.3, { shape: 'tri', tipMat: foxDarkMat, tip: 0.34, turn: 0.25, back: -0.1, cup: 0.45, innerLift: 0.04 }));
  // dikke pluizige staart op een scharnier (kwispelen), met een witte punt
  const tail = new THREE.Group();
  tail.position.set(0, 0.57, -0.37);
  bodyGroup.add(tail);
  addFluffyTail(tail, [[0, 0.02, 0.06], [0, -0.03, -0.12], [0, -0.1, -0.3], [0, -0.14, -0.5]],
    (t) => 0.035 + 0.085 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.85)),
    (t) => (t > 0.8 ? 0xf7ead9 : 0xe0632b), 0.016);
  tail.rotation.x = 0.1;

  const legs = [];
  [[-0.085, 0.25, true], [0.085, 0.25, true], [-0.085, -0.26, false], [0.085, -0.26, false]].forEach(([lx, lz, front]) => {
    legs.push(front
      ? animalLeg(bodyGroup, lx, 0.54, lz, 0.32, 0.21, 0.07, 0.036, 0.028, foxMat, foxSockMat, true, { foot: 'paw', lowerMat: foxSockMat, toes: true, pawScale: 1.5 })
      : animalLeg(bodyGroup, lx, 0.56, lz, 0.34, 0.21, 0.08, 0.038, 0.028, foxMat, foxSockMat, false, { foot: 'paw', lowerMat: foxSockMat, toes: true, pawScale: 1.5 }));
  });
  setLegPhases(legs, GAITS.walk);
  return { root, bodyGroup, neckPivot, headGroup, ears, tail, legs, bob: 0.03, species: 'fox' };
});

// ---- Wasbeer: mollig met een hoge, gebogen rug; de kop is een stuk met een geschilderd masker (zwarte band
// over de ogen, witte wenkbrauwen en snuit, donkere streep over het voorhoofd), ronde oren met een witte
// rand, een dikke pluizige geringde staart en donkere handjes ----
const raccoonBodyGeo = makeBodyGeo({
  len: 0.37, h: 0.2, w: 0.185,
  hBumps: [[0.025, -0.15, 0.8]], wBumps: [[0.025, -0.3, 0.6]],
  lifts: [[0.035, -0.1, 0.8]],
  colorAt: furColors(0x857d74, 0x5f5851, 0xa8a097)
});
// kop van de wasbeer: breed bij de wangen en spits naar de snuit; het masker is een textuur (scherpe randen):
// zwarte band over de ogen die naar de wangen uitloopt, witte wenkbrauwen en snuit, donkere streep over het
// voorhoofd en een donkere neusrug
// Kop van de wasbeer uit een stuk: brede wangen achteraan en een spitse snuit die er vloeiend uit groeit.
const raccoonHeadGeo = makeBodyGeo({
  // van opzij: ronde schedel, een kleine stop bij de ogen en een korte, spitse snuit
  len: 0.19, h: 0.11, w: 0.122, segW: 48, segH: 36, keepUV: true, polesUp: true,
  hBumps: [[0.026, -0.3, 0.45], [-0.075, 0.95, 0.55], [-0.02, 0.4, 0.2]],
  wBumps: [[-0.095, 0.95, 0.5], [0.012, -0.2, 0.4]],
  lifts: [[0.02, -0.25, 0.4], [-0.036, 0.95, 0.5], [-0.02, 0.4, 0.2]],
  colorAt: (x, y, z, c) => c.set(0xffffff)
});
const RACCOON_EYE = { y: 0.045, yaw: 0.7 };
// waar de ogen op de kop komen (zelfde straal als addEyes), als richting op de eenheidsbol voor het masker
const raccoonEyeDirs = [-1, 1].map((sd) => {
  const hit = hitLocal(raccoonHeadGeo, new THREE.Vector3(0, RACCOON_EYE.y, 0), new THREE.Vector3(sd * Math.sin(RACCOON_EYE.yaw), 0, Math.cos(RACCOON_EYE.yaw)));
  const p = hit ? hit.point : new THREE.Vector3(sd * 0.1, RACCOON_EYE.y, 0.08);
  return new THREE.Vector3(p.x / 0.122, p.y / 0.11, p.z / 0.19).normalize();
});
// Dominomasker: twee ronde zwarte vlekken om de ogen die iets naar achteren uitlopen, verbonden over de neusrug;
// smalle witte wenkbrauwen erboven, een donkere streep over het voorhoofd, lichte snuit, kin en wangen
const raccoonFaceMat = (() => {
  const grey = new THREE.Color(0xa59c92);
  const dark = new THREE.Color(0x221e1c);
  const cream = new THREE.Color(0xf7ead9);
  const d = new THREE.Vector3();
  const ey = raccoonEyeDirs[1].y;
  const ez = raccoonEyeDirs[1].z;
  return makeToonMat(0xffffff, { map: bakeBodyTexture((x, y, z, c) => {
    c.copy(grey);
    d.set(x, y, z);
    const ax = Math.abs(x);
    const near = Math.min(...raccoonEyeDirs.map((e) => d.angleTo(e)));
    const patch = near < 0.36 || (near < 0.55 && z < ez && y < ey + 0.08 && y > ey - 0.3);
    const bridge = z > ez && z < 0.86 && ax < 0.34 && y > ey - 0.12 && y < ey + 0.1;
    if (y < ey - 0.22 && z > -0.35) c.copy(cream); // lichte wangen en kin
    if (z > 0.86) c.copy(cream); // lichte snuitpunt
    if (near < 0.58 && near >= 0.36 && y > ey + 0.1) c.copy(cream); // witte wenkbrauw
    if (patch || bridge) c.copy(dark);
    if (y > ey + 0.2 && ax < 0.07 && z > -0.35 && z < ez + 0.1) c.copy(dark); // streep over het voorhoofd
  }, 512, 256, true) });
})();
const raccoonWhiteMat = makeToonMat(0xf7ead9);
const raccoonDarkEarMat = makeToonMat(0x4a423c);
const raccoonRimMat = makeToonMat(0x4a423c); // grijs randje: het oog springt eruit in het zwarte masker // donkergrijs randje: het oog is zichtbaar in het zwarte masker
const raccoonHandMat = makeToonMat(0x2b2725); // donkere handjes en voetjes
const createRaccoon = withOutlineScale(1, function createRaccoon() {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const torso = createOutlinedMesh(raccoonBodyGeo, kitVertexMat, 0.024, true, false);
  torso.position.set(0, 0.38, 0);
  bodyGroup.add(torso);

  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.43, 0.3);
  bodyGroup.add(neckPivot);
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.07, 0.12);
  headGroup.scale.setScalar(1.22);
  neckPivot.add(headGroup);
  const head = createOutlinedMesh(raccoonHeadGeo, raccoonFaceMat, 0.018, false, false);
  headGroup.add(head);
  // zachte wangplukjes die opzij en iets naar achteren uitsteken
  [-1, 1].forEach((sd) => {
    const tuft = createOutlinedMesh(new THREE.ConeGeometry(0.05, 0.085, 9), raccoonWhiteMat, 0.012, false, false);
    tuft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(sd * 0.8, -0.45, -0.4).normalize());
    tuft.position.set(sd * 0.088, -0.045, -0.05);
    headGroup.add(tuft);
  });
  addNose(headGroup, 0, -0.03, 0.19, 0.5);
  addEyes(headGroup, { name: 'wasbeer', x: 0.06, y: RACCOON_EYE.y, z: 0.0, r: 0.029, fwd: 0.85, yaw: RACCOON_EYE.yaw, embed: 0.4, ringMat: raccoonRimMat, cute: true, onto: { geo: raccoonHeadGeo } });
  // oren: kort en rond, grijs met een witte rand
  // wasbeeroren: kort, driehoekig met een ronde punt, donker met een brede witte rand
  const ears = [-1, 1].map((sd) => addLeafEar(headGroup, sd, 0.075, 0.08, -0.075, 0.052, 0.1, raccoonWhiteMat, raccoonDarkEarMat, 0.45, { shape: 'soft', inner: 0.64, innerLift: 0.05, turn: 0.3, back: -0.15, cup: 0.4 }));
  // dikke, pluizige geringde staart
  const tail = new THREE.Group();
  tail.position.set(0, 0.44, -0.34);
  bodyGroup.add(tail);
  addFluffyTail(tail, [[0, 0.02, 0.06], [0, -0.04, -0.1], [0, -0.12, -0.26], [0, -0.2, -0.42]],
    (t) => 0.04 + 0.065 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.85)),
    (t) => (t > 0.88 ? 0x262220 : Math.floor(t * 7) % 2 ? 0xc9c2b8 : 0x262220), 0.014);

  const legs = [];
  [[-0.1, 0.2, true], [0.1, 0.2, true], [-0.11, -0.2, false], [0.11, -0.2, false]].forEach(([lx, lz, front]) => {
    legs.push(front
      ? animalLeg(bodyGroup, lx, 0.36, lz, 0.22, 0.13, 0.07, 0.033, 0.026, raccoonFurMat, raccoonHandMat, true, { foot: 'paw', stance: 'planti', simple: true, lowerMat: raccoonHandMat, toes: true, pawScale: 1.6 })
      : animalLeg(bodyGroup, lx, 0.4, lz, 0.26, 0.13, 0.085, 0.034, 0.026, raccoonFurMat, raccoonHandMat, false, { foot: 'paw', stance: 'planti', simple: true, lowerMat: raccoonHandMat, toes: true, pawScale: 1.7 }));
  });
  setLegPhases(legs, GAITS.walk);
  bodyGroup.scale.setScalar(0.92);
  return { root, bodyGroup, neckPivot, headGroup, ears, tail, legs, sway: 0.08, bob: 0.02, canSit: true, species: 'raccoon' };
});

// ---- Bever: peervormig met een zware achterkant, ronde kop met oranje knaagtanden, kleine oortjes,
// platte geschubde staart (slaat ermee bij schrik) en grote achterpoten ----
// rond, zwaar lijf met een rustige, doorlopende ronde rug (geen bult): achter iets breder en voller, naar
// voren zacht smaller, de buik laag boven de grond
const beaverBodyGeo = makeBodyGeo({
  len: 0.44, h: 0.23, w: 0.25, segW: 32, segH: 22,
  hBumps: [[0.03, -0.3, 0.6], [-0.015, 0.75, 0.35]], wBumps: [[0.045, -0.3, 0.55], [-0.02, 0.75, 0.35]],
  lifts: [[0.012, -0.3, 0.6], [-0.015, 0.7, 0.4]],
  colorAt: furColors(0x7d4a28, 0x66391d, 0x946441)
});
const beaverMuzzleMat = makeToonMat(0x9a6e4c);
const beaverHeadGeo = makeBodyGeo({
  len: 0.17, h: 0.12, w: 0.155, square: 0.82, segW: 40, segH: 28,
  hBumps: [[-0.03, 0.9, 0.4]], wBumps: [[-0.035, 0.85, 0.4], [0.02, -0.3, 0.4]], lifts: [[-0.02, 0.9, 0.4]],
  colorAt: furColors(0x7d4a28, 0x66391d, 0x946441, 0.6, -0.55)
});
const beaverFootMat = makeToonMat(0x2e2119); // donkere zwemvoeten
const createBeaver = withOutlineScale(1, function createBeaver() {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const torso = createOutlinedMesh(beaverBodyGeo, kitVertexMat, 0.028, true, false);
  torso.position.set(0, 0.31, 0);
  bodyGroup.add(torso);

  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.32, 0.34);
  bodyGroup.add(neckPivot);
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.04, 0.09);
  headGroup.scale.setScalar(1.25);
  neckPivot.add(headGroup);
  const head = createOutlinedMesh(beaverHeadGeo, kitVertexMat, 0.022, false, false);
  head.position.z = 0.03;
  headGroup.add(head);
  // brede, ronde snuitkussens met de oranje knaagtanden eronder
  [-1, 1].forEach((sd) => {
    const pad = createOutlinedMesh(new THREE.SphereGeometry(0.052, 10, 8), beaverMuzzleMat, 0.012, false, false);
    pad.scale.set(1, 0.82, 0.8);
    pad.position.set(sd * 0.045, -0.045, 0.175);
    headGroup.add(pad);
    const tooth = createOutlinedMesh(new THREE.BoxGeometry(0.026, 0.05, 0.016), beaverToothMat, 0.007, false, false);
    tooth.position.set(sd * 0.0145, -0.095, 0.19);
    headGroup.add(tooth);
  });
  addNose(headGroup, 0, 0.0, 0.205, 0.72, undefined, false, 'round');
  addEyes(headGroup, { name: 'bever', x: 0.1, y: 0.066, z: 0.06, r: 0.027, yaw: 0.7, fwd: 0.85, embed: 0.4, ringMat: beaverMuzzleMat, onto: { geo: beaverHeadGeo, offset: [0, 0, 0.03] } });
  // ronde oortjes, groot genoeg om van een afstand te zien
  const ears = [-1, 1].map((sd) => addRoundEar(headGroup, sd, 0.13, 0.095, -0.06, 0.054, beaverFurMat, beaverMuzzleMat));
  // brede, platte peddelstaart met schubbenpatroon: een korte behaarde aanzet uit het achterwerk, dan de peddel
  // die bijna plat achter de bever op de grond ligt (scharnier voor de klap bij schrik)
  const tail = new THREE.Group();
  tail.position.set(0, 0.2, -0.36);
  bodyGroup.add(tail);
  // vaste kanteling in een eigen groep: de staart steekt schuin omhoog naar achteren zodat je de platte
  // bovenkant met schubben ziet; de klap bij schrik draait de buitenste groep
  const tailTilt = new THREE.Group();
  tailTilt.rotation.x = 0.38;
  tail.add(tailTilt);
  const tailRoot = createOutlinedMesh(new THREE.SphereGeometry(0.085, 12, 10), beaverFurMat, 0.014, false, false);
  tailRoot.scale.set(1, 0.75, 1.3);
  tailRoot.position.z = -0.05;
  tailTilt.add(tailRoot);
  const paddle = createOutlinedMesh(new THREE.SphereGeometry(0.17, 22, 12), beaverTailMat, 0.018, false, false);
  paddle.scale.set(1, 0.26, 1.75);
  paddle.position.set(0, 0, -0.34);
  tailTilt.add(paddle);

  const legs = [];
  [[-0.13, 0.25, true], [0.13, 0.25, true], [-0.15, -0.22, false], [0.15, -0.22, false]].forEach(([lx, lz, front]) => {
    legs.push(front
      ? animalLeg(bodyGroup, lx, 0.3, lz, 0.18, 0.1, 0.075, 0.036, 0.028, beaverFurMat, beaverFootMat, true, { foot: 'paw', stance: 'planti', simple: true, toes: true, pawScale: 1.5 })
      : animalLeg(bodyGroup, lx, 0.34, lz, 0.2, 0.12, 0.1, 0.042, 0.034, beaverFurMat, beaverFootMat, false, { foot: 'paw', stance: 'planti', simple: true, toes: true, pawScale: 2.1 }));
  });
  setLegPhases(legs, GAITS.walk);
  bodyGroup.scale.setScalar(0.93);
  return { root, bodyGroup, neckPivot, headGroup, ears, tail, legs, sway: 0.1, bob: 0.015, tailSlap: true, species: 'beaver' };
});

function createDuck() {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const body = createOutlinedMesh(new THREE.SphereGeometry(0.22, 8, 7), duckBodyMat, 0.02, true, false);
  body.scale.set(1.0, 0.85, 1.5);
  body.position.y = 0.18;
  bodyGroup.add(body);

  const neckRing = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 6), duckWhiteMat);
  neckRing.position.set(0, 0.3, 0.26);
  bodyGroup.add(neckRing);

  const head = createOutlinedMesh(new THREE.SphereGeometry(0.13, 7, 7), duckBodyMat, 0.015, false, false);
  head.position.set(0, 0.42, 0.32);
  bodyGroup.add(head);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 5), duckBeakMat);
  beak.rotation.x = Math.PI * 0.5;
  beak.position.set(0, 0.41, 0.46);
  bodyGroup.add(beak);

  return { root, bodyGroup };
}

function createSwan() {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const body = createOutlinedMesh(new THREE.SphereGeometry(0.28, 9, 8), swanWhiteMat, 0.022, true, false);
  body.scale.set(0.95, 0.84, 1.65);
  body.position.y = 0.22;
  bodyGroup.add(body);

  const lowerNeck = createOutlinedMesh(new THREE.CylinderGeometry(0.06, 0.095, 0.32, 6), swanWhiteMat, 0.018, false, false);
  lowerNeck.position.set(0, 0.38, 0.32);
  lowerNeck.rotation.x = 0.35;
  bodyGroup.add(lowerNeck);

  const upperNeck = createOutlinedMesh(new THREE.CylinderGeometry(0.055, 0.06, 0.28, 6), swanWhiteMat, 0.018, false, false);
  upperNeck.position.set(0, 0.58, 0.41);
  upperNeck.rotation.x = -0.15;
  bodyGroup.add(upperNeck);

  const head = createOutlinedMesh(new THREE.SphereGeometry(0.1, 7, 7), swanWhiteMat, 0.015, false, false);
  head.position.set(0, 0.72, 0.44);
  bodyGroup.add(head);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.18, 5), beakYellowMat);
  beak.rotation.x = Math.PI * 0.54;
  beak.position.set(0, 0.7, 0.56);
  bodyGroup.add(beak);

  const billBase = new THREE.Mesh(new THREE.SphereGeometry(0.045, 5, 5), bearNoseMat);
  billBase.position.set(0, 0.71, 0.49);
  bodyGroup.add(billBase);

  return { root, bodyGroup };
}

function findSafeWildlifeSpot(nearTownAllowed = false, minY = 0.7, maxY = 9.0) {
  for (let t = 0; t < 260; t++) {
    // Het hele eiland (kust ligt op ~300-400m van het midden)
    const x = (Math.random() - 0.5) * 600;
    const z = 30 + (Math.random() - 0.5) * 600;
    if (!nearTownAllowed && isInsideTownFootprint(x, z, 8)) continue;
    const y = getTerrainHeight(x, z);
    if (y < minY || y > maxY) continue;
    const { marginDist } = getClosestNetworkRoad(x, z);
    if (marginDist < 3.8 || getDistToRivers(x, z) < 4.5) continue;
    return { x, y, z };
  }
  return { x: 46, y: getTerrainHeight(46, 68), z: 68 };
}

function findWaterBankSpot() {
  for (let t = 0; t < 160; t++) {
    const theta = Math.random() * Math.PI * 2;
    const shoreR = getLakeShoreRadius(theta) + 2.5 + Math.random() * 6.5;
    const x = Math.cos(theta) * shoreR;
    const z = Math.sin(theta) * shoreR;
    if (isInsideTownFootprint(x, z, 10)) continue;
    const y = getTerrainHeight(x, z);
    if (y < 0.25 || y > 2.4) continue;
    const { marginDist } = getClosestNetworkRoad(x, z);
    if (marginDist < 4.0) continue;
    return { x, y, z };
  }
  return { x: -48, y: getTerrainHeight(-48, 10), z: 10 };
}

// 1. Wilde kalkoenen (12 — vrij algemeen)
// Droge weides langs de berm (niet op de meerweg en buiten het grotere meer)
const turkeyFlockCenters = [
  { x: 116, z: 12 },
  { x: -136, z: -12 },
  { x: 120, z: 216 } // open plek aan een bosrand, uit de buurt van de school
];

turkeyFlockCenters.forEach((fc) => {
  for (let k = 0; k < 4; k++) {
    const tx = fc.x + (Math.random() - 0.5) * 7;
    const tz = fc.z + (Math.random() - 0.5) * 7;
    const ty = getTerrainHeight(tx, tz);
    const tk = createWildTurkey();
    tk.root.position.set(tx, ty, tz);
    const ang = Math.random() * Math.PI * 2;
    tk.root.rotation.y = ang;
    scene.add(tk.root);

    turkeys.push({
      ...tk,
      homeX: fc.x,
      homeZ: fc.z,
      angle: ang,
      timer: 1 + Math.random() * 3,
      panicked: 0,
      phase: Math.random() * 10
    });
  }
});

// 2. Herten (9)
// Aantallen naar voorkomen: herten algemeen (12), beren zeldzaam (2), vossen territoriaal en schaars (4),
// wasberen algemeen (5), bevers bij het water (3)
for (let i = 0; i < 12; i++) {
  const sp = findSafeWildlifeSpot(false, 0.8, 12.0);
  const deer = createCartoonDeer(i % 2 === 0);
  deer.root.position.set(sp.x, sp.y, sp.z);
  const ang = Math.random() * Math.PI * 2;
  deer.root.rotation.y = ang;
  scene.add(deer.root);
  deerList.push({
    ...deer,
    homeX: sp.x,
    homeZ: sp.z,
    angle: ang,
    timer: 2 + Math.random() * 3,
    walking: i % 2 === 0,
    phase: i
  });
}

// 3. Bosberen (2 — zeldzamer)
for (let i = 0; i < 2; i++) {
  const sp = findSafeWildlifeSpot(false, 1.5, 20.0);
  const bear = createForestBear();
  bear.root.position.set(sp.x, sp.y, sp.z);
  const ang = Math.random() * Math.PI * 2;
  bear.root.rotation.y = ang;
  scene.add(bear.root);
  deerList.push({
    ...bear,
    homeX: sp.x,
    homeZ: sp.z,
    angle: ang,
    timer: 2 + Math.random() * 3.5,
    walking: i === 1,
    phase: i * 1.9
  });
}

// 4. Vossen (5), Wasberen (3 — schaarser) & Bevers (2 — schaarser)
for (let i = 0; i < 4; i++) {
  const sp = findSafeWildlifeSpot(false, 0.7, 12.0);
  const fox = createCartoonFox();
  fox.root.position.set(sp.x, sp.y, sp.z);
  const ang = Math.random() * Math.PI * 2;
  fox.root.rotation.y = ang;
  scene.add(fox.root);
  foxes.push({
    ...fox,
    homeX: sp.x,
    homeZ: sp.z,
    angle: ang,
    timer: 1.5 + Math.random() * 3,
    phase: i * 1.7
  });
}

for (let i = 0; i < 5; i++) {
  const sp = i < 2 ? findWaterBankSpot() : findSafeWildlifeSpot(false, 0.5, 7.5);
  const raccoon = createRaccoon();
  raccoon.root.position.set(sp.x, sp.y, sp.z);
  const ang = Math.random() * Math.PI * 2;
  raccoon.root.rotation.y = ang;
  scene.add(raccoon.root);
  foxes.push({
    ...raccoon,
    homeX: sp.x,
    homeZ: sp.z,
    angle: ang,
    timer: 1.4 + Math.random() * 2.8,
    phase: i * 2.1
  });
}

for (let i = 0; i < 3; i++) {
  const sp = findWaterBankSpot();
  const beaver = createBeaver();
  beaver.root.position.set(sp.x, sp.y, sp.z);
  const ang = Math.random() * Math.PI * 2;
  beaver.root.rotation.y = ang;
  scene.add(beaver.root);
  foxes.push({
    ...beaver,
    homeX: sp.x,
    homeZ: sp.z,
    angle: ang,
    timer: 1.6 + Math.random() * 3.0,
    phase: i * 2.6
  });
}

// 5. Eenden (8) & Zwanen (2 — zeldzamer) op het meer
function findDuckSpot() {
  for (let t = 0; t < 120; t++) {
    const theta = Math.random() * Math.PI * 2;
    const shoreR = getLakeShoreRadius(theta);
    const r = shoreR * (0.25 + Math.random() * 0.45);
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;
    if (getDistToRivers(x, z) < 6.0) continue;
    return { x, z };
  }
  return { x: 0, z: 0 };
}

for (let i = 0; i < 8; i++) {
  const sp = findDuckSpot();
  const duck = createDuck();
  duck.root.position.set(sp.x, WATER_LEVEL + 0.06, sp.z);
  scene.add(duck.root);
  ducks.push({
    ...duck,
    centerX: sp.x,
    centerZ: sp.z,
    orbitR: 2.0 + Math.random() * 3.0,
    orbitSpeed: 0.15 + Math.random() * 0.15,
    phase: Math.random() * Math.PI * 2,
    bobPhase: Math.random() * 10
  });
}

// Een paar eenden op Moose Lake bij de lodge
for (let i = 0; i < 4; i++) {
  const ang = Math.random() * Math.PI * 2;
  const rr = MOOSE_LAKE.r * (0.2 + Math.random() * 0.45);
  const cx = MOOSE_LAKE.x + Math.cos(ang) * rr;
  const cz = MOOSE_LAKE.z + Math.sin(ang) * rr;
  const duck = createDuck();
  duck.root.position.set(cx, WATER_LEVEL + 0.06, cz);
  scene.add(duck.root);
  ducks.push({
    ...duck,
    centerX: cx,
    centerZ: cz,
    orbitR: 1.5 + Math.random() * 2.5,
    orbitSpeed: 0.15 + Math.random() * 0.15,
    phase: Math.random() * Math.PI * 2,
    bobPhase: Math.random() * 10
  });
}

for (let i = 0; i < 2; i++) {
  const sp = findDuckSpot();
  const swan = createSwan();
  swan.root.position.set(sp.x, WATER_LEVEL + 0.07, sp.z);
  scene.add(swan.root);
  ducks.push({
    ...swan,
    swan: true,
    centerX: sp.x,
    centerZ: sp.z,
    orbitR: 2.5 + Math.random() * 3.5,
    orbitSpeed: 0.11 + Math.random() * 0.1,
    phase: Math.random() * Math.PI * 2,
    bobPhase: Math.random() * 10
  });
}
// ---------- Kippen: scharrelen op het erf van Pinewood Farm (bij het woonhuis, uit de buurt van de oprit) ----------
const henWhiteMat = makeToonMat(0xf6f1e6);
const henBrownMat = makeToonMat(0xa8552c);
const combRedMat = makeToonMat(0xd8262f);
function createChicken(brown) {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const mat = brown ? henBrownMat : henWhiteMat;
  const body = createOutlinedMesh(new THREE.SphereGeometry(0.2, 8, 7), mat, 0.018, true, false);
  body.scale.set(0.9, 0.85, 1.15);
  body.position.y = 0.34;
  bodyGroup.add(body);
  const tail = createOutlinedMesh(new THREE.ConeGeometry(0.09, 0.22, 5), mat, 0.012, false, false);
  tail.rotation.x = -0.9;
  tail.position.set(0, 0.48, -0.2);
  bodyGroup.add(tail);
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.46, 0.16);
  bodyGroup.add(headPivot);
  const head = createOutlinedMesh(new THREE.SphereGeometry(0.1, 7, 6), mat, 0.014, false, false);
  head.position.set(0, 0.08, 0.04);
  headPivot.add(head);
  const comb = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.12), combRedMat);
  comb.position.set(0, 0.19, 0.04);
  headPivot.add(comb);
  const wattle = new THREE.Mesh(new THREE.SphereGeometry(0.035, 5, 4), combRedMat);
  wattle.position.set(0, 0.0, 0.12);
  headPivot.add(wattle);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 5), beakYellowMat);
  beak.rotation.x = Math.PI * 0.5;
  beak.position.set(0, 0.07, 0.15);
  headPivot.add(beak);
  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.26), mat);
  leftWing.position.set(-0.18, 0.36, 0);
  bodyGroup.add(leftWing);
  const rightWing = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.26), mat);
  rightWing.position.set(0.18, 0.36, 0);
  bodyGroup.add(rightWing);
  const legs = [];
  [-0.07, 0.07].forEach((lx, k) => {
    const pivot = new THREE.Group();
    pivot.position.set(lx, 0.2, 0);
    bodyGroup.add(pivot);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.2, 4), beakYellowMat);
    leg.position.y = -0.1;
    pivot.add(leg);
    legs.push({ pivot, sign: k === 0 ? 1 : -1 });
  });
  return { root, bodyGroup, headPivot, leftWing, rightWing, legs, species: 'chicken' };
}
{
  const farm = ruralLots.find((l) => l.name === 'PINEWOOD FARM');
  if (farm) {
    const c = Math.cos(farm.yaw);
    const s = Math.sin(farm.yaw);
    // erf: rond (-7, -1) lokaal, aan de kant van de schuur (de tractor staat aan de andere kant van de oprit)
    const hx = farm.x - 7 * c + -1 * s;
    const hz = farm.z + 7 * s + -1 * c;
    for (let i = 0; i < 8; i++) {
      const lx = -7 + (Math.random() - 0.5) * 5;
      const lz = -1 + (Math.random() - 0.5) * 6;
      const x = farm.x + lx * c + lz * s;
      const z = farm.z - lx * s + lz * c;
      const hen = createChicken(i % 3 === 0);
      hen.root.position.set(x, getTerrainHeight(x, z), z);
      const ang = Math.random() * Math.PI * 2;
      hen.root.rotation.y = ang;
      scene.add(hen.root);
      chickens.push({ ...hen, homeX: hx, homeZ: hz, angle: ang, timer: Math.random() * 2, phase: i });
    }
  }
}
