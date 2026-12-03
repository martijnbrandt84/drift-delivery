import * as THREE from 'three';
import { createOutlinedMesh, makeToonMat } from '../core/scene-setup.js';
import { addEyes } from '../wildlife/animal-kit.js';
import { attachHeadlightBeams, attachHeadlightBulbs, attachTailLights, buildSteerableWheels, extrudeProfile, pwBox, pwChrome, pwDark, pwGlassMat, pwWipers } from './vehicle-kit.js';

// =========================================================
// BEZORGSCOOTER van Pine Burger (bezorg-minigame, zie delivery.js): rode scooter met een crème beenschild,
// een bezorgbox met een getekende burger (geen tekst) en een klein windscherm met ruitenwissers.
// Op voertuigmaat (~1,25x echt): 2,3 m lang, zadel ~1,0 m.
// =========================================================
const red = makeToonMat(0xd62839);
const cream = makeToonMat(0xf7ead9);
const seatMat = makeToonMat(0x3a2a24);
const skinMat = makeToonMat(0xf1c7a0);
const pantsMat = makeToonMat(0x34405a);
const shoeMat = makeToonMat(0x2a2422);
const eyePupil = makeToonMat(0x1d1b19);

// Getekende burger op de bezorgbox (zelfde vormtaal als de menuborden: platte vormen met inktlijn)
let burgerTex = null;
function burgerBoxTexture() {
  if (burgerTex) return burgerTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d62839';
  ctx.fillRect(0, 0, 256, 256);
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#2a1810';
  const shape = (fill, draw) => { ctx.beginPath(); draw(); ctx.fillStyle = fill; ctx.fill(); ctx.stroke(); };
  shape('#f2a541', () => { ctx.moveTo(48, 168); ctx.lineTo(208, 168); ctx.quadraticCurveTo(208, 196, 180, 196); ctx.lineTo(76, 196); ctx.quadraticCurveTo(48, 196, 48, 168); });
  shape('#6b3a22', () => { ctx.roundRect(40, 140, 176, 26, 12); });
  shape('#7cc04a', () => { ctx.moveTo(40, 136); for (let k = 0; k <= 8; k++) ctx.lineTo(40 + k * 22, k % 2 ? 128 : 142); ctx.lineTo(216, 142); ctx.lineTo(40, 142); });
  shape('#f2a541', () => { ctx.moveTo(44, 126); ctx.quadraticCurveTo(48, 56, 128, 56); ctx.quadraticCurveTo(208, 56, 212, 126); ctx.closePath(); });
  ctx.fillStyle = '#fdf6ec';
  [[100, 84], [136, 76], [160, 96], [118, 104]].forEach(([x, y]) => { ctx.beginPath(); ctx.ellipse(x, y, 6, 3.5, 0.4, 0, Math.PI * 2); ctx.fill(); });
  burgerTex = new THREE.CanvasTexture(c);
  burgerTex.colorSpace = THREE.SRGBColorSpace;
  return burgerTex;
}

// ledemaat als staaf met ronde uiteinden van punt a naar punt b (gewrichten lopen vloeiend in elkaar over)
function limb(parent, mat, a, b, r) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const m = createOutlinedMesh(new THREE.CapsuleGeometry(r, Math.max(0.01, va.distanceTo(vb)), 4, 12), mat, 0.018);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
  parent.add(m);
  return m;
}
// bol of afgeplatte bol (handen, schoenen, heupen)
function blob(parent, mat, r, sx, sy, sz, x, y, z, line = 0.014) {
  const m = createOutlinedMesh(new THREE.SphereGeometry(r, 14, 10), mat, line);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// Bezorger als eenvoudig speelgoedpoppetje: weinig onderdelen, maar alles rond en vloeiend (staven met ronde
// uiteinden, een romp als afgeplatte capsule, een rond hoofd). Cartoonogen zoals bij de dieren (witte oogbol met
// zwarte pupil, `addEyes`), een lachje en een rode pet met klep. Rood Pine Burger-shirt met een crème band, donkere
// broek. Handen aan het stuur, voeten op de vloerplaat (op voertuigmaat, zoals de scooter).
// De bezorger ben jij: hij is er alleen als je zelf op de scooter rijdt (`syncScooterRiders`).
const riders = [];
export function syncScooterRiders(playerVeh) {
  for (const it of riders) it.rider.visible = !!playerVeh && playerVeh.body === it.body;
}
function addRider(body) {
  const r = new THREE.Group();
  r.visible = false;
  body.add(r);
  riders.push({ body, rider: r });
  // heupen en benen (zittend): dij naar voren, scheen omlaag naar de vloerplaat, ronde schoen
  blob(r, pantsMat, 0.25, 1.0, 0.42, 0.62, 0, 1.19, -0.42, 0.018);
  [-1, 1].forEach((sd) => {
    const x = sd * 0.13;
    limb(r, pantsMat, [x, 1.18, -0.38], [x, 1.16, 0.17], 0.105);
    limb(r, pantsMat, [x, 1.16, 0.17], [x, 0.62, 0.17], 0.095);
    blob(r, shoeMat, 0.1, 1.05, 0.6, 1.6, x, 0.55, 0.24, 0.012);
  });
  // romp: afgeplatte capsule, iets voorover
  const torso = createOutlinedMesh(new THREE.CapsuleGeometry(0.235, 0.32, 6, 18), red, 0.022);
  torso.scale.set(1, 1, 0.64);
  torso.position.set(0, 1.55, -0.42);
  torso.rotation.x = 0.12;
  r.add(torso);
  const band = createOutlinedMesh(new THREE.CylinderGeometry(0.245, 0.245, 0.08, 22), cream, 0.012);
  band.scale.set(1, 1, 0.66);
  band.position.set(0, 1.3, -0.45);
  r.add(band);
  // armen van de schouder naar het stuur, ronde handen
  [-1, 1].forEach((sd) => {
    const sh = [sd * 0.24, 1.76, -0.38];
    const el = [sd * 0.34, 1.6, 0.1];
    const hand = [sd * 0.4, 1.64, 0.66];
    limb(r, red, sh, el, 0.075);
    limb(r, red, el, hand, 0.068);
    blob(r, skinMat, 0.085, 1, 1, 1, ...hand, 0.012);
  });
  // hoofd: korte nek, rond hoofd met cartoonogen en een lach; pet met crème rand en klep
  const head = new THREE.Group();
  head.position.set(0, 2.06, -0.38);
  r.add(head);
  const neck = createOutlinedMesh(new THREE.CylinderGeometry(0.08, 0.09, 0.14, 12), skinMat, 0.012);
  neck.position.y = -0.2;
  head.add(neck);
  const headGeo = new THREE.SphereGeometry(0.2, 22, 16);
  head.add(createOutlinedMesh(headGeo, skinMat, 0.02));
  addEyes(head, { name: 'bezorger', headW: 0.4, x: 0.075, y: 0.012, z: 0.05, r: 0.046, yaw: 0.42, embed: 0.3, onto: { geo: headGeo } });
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.011, 5, 14, Math.PI), eyePupil);
  smile.rotation.set(-0.35, 0, Math.PI);
  smile.position.set(0, -0.07, 0.184);
  head.add(smile);
  const cap = createOutlinedMesh(new THREE.SphereGeometry(0.212, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), red, 0.02);
  cap.position.y = 0.085;
  head.add(cap);
  const rim = createOutlinedMesh(new THREE.CylinderGeometry(0.214, 0.214, 0.045, 20), cream, 0.01);
  rim.position.y = 0.09;
  head.add(rim);
  const peak = createOutlinedMesh(new THREE.CylinderGeometry(0.15, 0.15, 0.025, 18, 1, false, -Math.PI * 0.5, Math.PI), red, 0.01);
  peak.scale.set(1, 1, 1.1);
  peak.position.set(0, 0.085, 0.1);
  peak.rotation.x = 0.1;
  head.add(peak);
  return r;
}

export function buildDeliveryScooterMesh() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // vloerplaat en achterkap (zijprofiel [z, y], in de breedte geëxtrudeerd)
  pwBox(body, cream, 0.5, 0.12, 0.8, 0, 0.42, 0.05, 0.02);
  body.add(createOutlinedMesh(extrudeProfile([[-0.15, 0.36], [-0.1, 0.8], [-0.45, 0.94], [-0.95, 0.9], [-1.12, 0.62], [-0.98, 0.36]], 0.6, 0.1), red, 0.03));
  // beenschild en neus
  body.add(createOutlinedMesh(extrudeProfile([[0.42, 0.36], [0.62, 0.42], [0.8, 1.2], [0.66, 1.26], [0.44, 0.5]], 0.58, 0.08), red, 0.03));
  pwBox(body, cream, 0.36, 0.5, 0.06, 0, 0.82, 0.56, 0.015);
  // voorspatbord boven het voorwiel
  body.add(createOutlinedMesh(extrudeProfile([[0.55, 0.62], [0.95, 0.68], [1.12, 0.52], [1.02, 0.46], [0.6, 0.55]], 0.3, 0.05), red, 0.025));
  // zadel
  const seat = createOutlinedMesh(new THREE.BoxGeometry(0.46, 0.14, 0.8), seatMat, 0.025);
  seat.position.set(0, 1.0, -0.5);
  body.add(seat);
  // stuurkolom, stuur met handvatten en spiegeltjes
  const column = createOutlinedMesh(new THREE.BoxGeometry(0.1, 0.55, 0.1), pwDark, 0.015);
  column.position.set(0, 1.35, 0.74);
  column.rotation.x = -0.32;
  body.add(column);
  pwBox(body, red, 0.34, 0.16, 0.22, 0, 1.6, 0.8, 0.02);
  pwBox(body, pwChrome, 0.82, 0.05, 0.05, 0, 1.62, 0.74, 0.012);
  [-1, 1].forEach((sd) => {
    pwBox(body, pwDark, 0.14, 0.08, 0.08, sd * 0.42, 1.62, 0.74, 0.012);
    pwBox(body, pwChrome, 0.025, 0.25, 0.025, sd * 0.3, 1.76, 0.74);
    pwBox(body, pwDark, 0.12, 0.08, 0.04, sd * 0.3, 1.9, 0.74, 0.01);
  });
  // klein windscherm met twee wissertjes
  const screen = createOutlinedMesh(new THREE.BoxGeometry(0.42, 0.34, 0.03), pwGlassMat, 0.015);
  screen.position.set(0, 1.86, 0.84);
  screen.rotation.x = -0.35;
  body.add(screen);
  pwWipers(body, 1.74, 0.89, -0.35, 0.12, 0.16);
  // koplamp in het stuurhuis, achterlichtjes onder de bezorgbox
  const before = body.children.length;
  attachHeadlightBulbs(body, 1.6, 0.92, 0.07);
  body.children.slice(before).forEach((m) => m.scale.multiplyScalar(0.4)); // lampje op scootermaat
  attachHeadlightBeams(body, 0.92, 0.08);
  attachTailLights(body, 0.8, -1.12, 0.14);
  (body.userData.tails || []).forEach((t) => t.scale.setScalar(0.55));

  // bezorgbox achterop met een burger op de drie zichtbare kanten
  const box = createOutlinedMesh(new THREE.BoxGeometry(0.62, 0.56, 0.62), red, 0.03);
  box.position.set(0, 1.38, -0.82);
  body.add(box);
  pwBox(body, cream, 0.66, 0.08, 0.66, 0, 1.68, -0.82, 0.015);
  const decalMat = new THREE.MeshBasicMaterial({ map: burgerBoxTexture(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false });
  [[0, -1.135, Math.PI], [0.315, -0.82, Math.PI / 2], [-0.315, -0.82, -Math.PI / 2]].forEach(([x, z, ry]) => {
    const d = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.44), decalMat);
    d.position.set(x * 1.005, 1.36, z);
    d.rotation.y = ry;
    body.add(d);
  });

  addRider(body);

  // twee wielen: voor stuurt, achter onder de kap (kleiner en smaller dan bij een auto)
  const { wheels, frontPivots } = buildSteerableWheels(root, [
    { x: 0, y: 0.34, z: 0.82, front: true },
    { x: 0, y: 0.34, z: -0.72, front: false }
  ]);
  wheels.forEach((w) => w.scale.set(0.45, 0.74, 0.74)); // as van het wiel ligt langs x

  return {
    root, body, wheels, frontPivots,
    name: 'Pine Burger Scooter',
    isRaceCar: false,
    isDeliveryScooter: true,
    radius: 1.15, rearAxleZ: -0.72, trackHalfW: 0.25,
    stats: { baseSpeed: 24, maxSpeed: 36, baseAccel: 34, peakAccel: 58, turnRate: 3.1, driftGripMod: 1.2, mass: 0.35 }
  };
}
