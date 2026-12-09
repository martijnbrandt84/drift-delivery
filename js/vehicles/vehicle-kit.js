// Bouwstenen voor alle voertuigen: koplampen en lichtbundels, achterlichten, wielen, carrosseriehulpjes (pw...), sedan-carrosserie, botsreactie en sfeer (remlichten, uitlaat, wissers).
import * as THREE from 'three';
import { thaw } from '../core/static.js';
import { blockByColliders } from '../physics/demolition.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, createOutlinedMesh, makeToonMat, pineSnowCapObjects, deciduousFoliageObjects, addOutline } from '../core/scene-setup.js';
import { fitText, signTexture } from '../core/sign-text.js';

// =========================================================
// VOERTUIG-FABRIEK (MET ZICHTBARE NACHT-KOPLAMPKEGELS!)
// =========================================================
export const tireMat = makeToonMat(0x302622);
export const hubMat = makeToonMat(0xf5d48e);
export const headLightGlow = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
export const redFlashMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
export const blueFlashMat = new THREE.MeshBasicMaterial({ color: 0x2288ff });
export const amberFlashMat = new THREE.MeshBasicMaterial({ color: 0xffb703 });
export const darkPushbarMat = makeToonMat(0x222024);

// lichtbundel: begint precies zo groot en rond als de lens van de koplamp (straal 0,17, oorsprong = vlak voor de
// lens) en waaiert naar voren uit; pas verderop wordt hij breder dan hoog (een platte lichtbundel op de weg)
export const beamConeGeo = (() => {
  const g = new THREE.CylinderGeometry(0.17, 1.85, 8.5, 16, 4, true);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, 4.25);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getZ(i) / 8.5; // 0 bij de lens, 1 aan het eind
    p.setX(i, p.getX(i) * (1 - 0.45 * t));
  }
  g.computeVertexNormals();
  return g;
})();
export const beamConeMat = new THREE.MeshBasicMaterial({
  color: 0xfff2ba,
  transparent: true,
  opacity: 0.16,
  side: THREE.DoubleSide,
  depthWrite: false
});
export const allVehicleNightBeams = [];
export const vehicleLightState = { night: false };

export function attachHeadlightBeams(bodyGroup, frontZ, lateralOffset = 0.68) {
  // elke bundel begint in zijn eigen koplamp (plek die attachHeadlightBulbs heeft vastgelegd) en schijnt
  // licht omlaag naar de weg
  const lamps = bodyGroup.userData.headlightPos || [-lateralOffset, lateralOffset].map((lx) => ({ x: lx, y: 0.78, z: frontZ }));
  lamps.forEach((lamp) => {
    const beam = new THREE.Mesh(beamConeGeo, beamConeMat);
    beam.position.set(lamp.x, lamp.y, lamp.z + 0.07); // net voor de lens (lens: 0,08 dik)
    beam.rotation.x = 0.07;
    beam.visible = false;
    beam.userData.lodKeep = true; // licht blijft ook ver weg (core/detail-lod.js)
    bodyGroup.add(beam);
    allVehicleNightBeams.push(beam);
  });
}

export const headlightBulbGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.08, 14);
headlightBulbGeo.rotateX(Math.PI / 2); // vlakke ronde lens die naar voren kijkt
export const headlightRimGeo = new THREE.TorusGeometry(0.18, 0.03, 6, 16);
export const headlightRimMat = makeToonMat(0xc8ccd2);
// De lens komt precies op de voorkant van de carrosserie te zitten: we zoeken die vlak bij de opgegeven z
// (afgeronde neuzen lopen vaak iets verder door dan de oude, hoekige maten)
export const headlightRay = new THREE.Raycaster();
export const headlightRayDir = new THREE.Vector3(0, 0, -1);
export function frontSurfaceHit(bodyGroup, x, y, z) {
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
export function frontSurfaceZ(bodyGroup, x, y, z) {
  return frontSurfaceHit(bodyGroup, x, y, z).z;
}
export const lensAxis = new THREE.Vector3(0, 0, 1);
export function attachHeadlightBulbs(bodyGroup, y, z, lateralOffset = 0.68) {
  [-lateralOffset, lateralOffset].forEach((lx) => {
    // de lens volgt de schuinte van de neus (bij een aflopende motorkap ligt hij iets achterover)
    const hit = frontSurfaceHit(bodyGroup, lx, y, z);
    const n = hit.normal;
    const hl = addOutline(new THREE.Mesh(headlightBulbGeo, headLightGlow), 0.012);
    hl.quaternion.setFromUnitVectors(lensAxis, n);
    hl.userData.lodKeep = true; // 's nachts een lichtpuntje, ook ver weg (core/detail-lod.js)
    hl.position.set(lx, y, hit.z).addScaledVector(n, 0.025);
    bodyGroup.add(hl);
    const rim = addOutline(new THREE.Mesh(headlightRimGeo, headlightRimMat), 0.01);
    rim.quaternion.copy(hl.quaternion);
    rim.position.set(lx, y, hit.z).addScaledVector(n, 0.045);
    bodyGroup.add(rim);
    (bodyGroup.userData.headlightPos = bodyGroup.userData.headlightPos || []).push({ x: hl.position.x, y: hl.position.y, z: hl.position.z });
  });
}

export const tailLightGlow = new THREE.MeshBasicMaterial({ color: 0xd81f1f });
export const tailLightGeo = new THREE.SphereGeometry(0.15, 7, 7);
export function attachTailLights(bodyGroup, y, z, lateralOffset = 0.68) {
  [-lateralOffset, lateralOffset].forEach((lx) => {
    const tl = addOutline(new THREE.Mesh(tailLightGeo, tailLightGlow), 0.014);
    tl.position.set(lx, y, z);
    tl.userData.lodKeep = true;
    bodyGroup.add(tl);
    (bodyGroup.userData.tails = bodyGroup.userData.tails || []).push(tl);
  });
}

// Richtingaanwijzers (verkeer): per kant één oranje vorm met een lampje naast de koplamp en een naast het
// achterlicht (één tekenopdracht per kant). setTurnSignal laat de gekozen kant knipperen.
const signalGeo = new THREE.SphereGeometry(0.075, 8, 6);
export const signalOffMat = makeToonMat(0xb27a2c);
export const signalOnMat = new THREE.MeshBasicMaterial({ color: 0xffb224 });
export function attachTurnSignals(veh) {
  const body = veh && veh.body;
  const heads = body && body.userData.headlightPos;
  const tails = body && body.userData.tails;
  if (!heads || heads.length !== 2 || !tails || tails.length !== 2 || veh.signals) return;
  veh.signals = {};
  for (const side of [-1, 1]) { // -1 links, 1 rechts (auto-x: + is links, de neus wijst naar +z)
    const sx = -side; // links ligt aan de +x-kant
    const h = heads.find((p) => Math.sign(p.x) === sx) || heads[0];
    const t = tails.find((m) => Math.sign(m.position.x) === sx) || tails[0];
    const f = signalGeo.clone().translate(h.x + sx * 0.2, h.y, h.z - 0.03);
    const r = signalGeo.clone().translate(t.position.x - sx * 0.2, t.position.y, t.position.z);
    const geo = BufferGeometryUtils.mergeGeometries([f, r], false);
    const mesh = addOutline(new THREE.Mesh(geo, signalOffMat), 0.01);
    mesh.userData.lodKeep = true; // knipperen zie je 's nachts ook van ver (core/detail-lod.js)
    mesh.userData.lodR = 0.09; // maat van één lampje (de vorm loopt van voor tot achter)
    body.add(mesh);
    veh.signals[side] = mesh;
  }
}
// side: -1 links, 1 rechts, 0 uit; t: tijd (s). Knippert ~85 keer per minuut, zoals een echte auto.
export function setTurnSignal(veh, side, t) {
  if (!veh || !veh.signals) return;
  const on = side !== 0 && (t * 1.42) % 1 < 0.5;
  for (const k of [-1, 1]) {
    const m = veh.signals[k];
    const mat = on && k === side ? signalOnMat : signalOffMat;
    if (m.material !== mat) m.material = mat;
  }
}

// Lichten aan/uit per auto: geparkeerde auto's hebben in het donker hun lichten uit
export const headLightOffMat = makeToonMat(0xd9d3bd);
export const tailLightOffMat = makeToonMat(0x6e1d1d);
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

export const sharedWheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.42, 10);
sharedWheelGeo.rotateZ(Math.PI / 2);
export const sharedHubGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.45, 8);
sharedHubGeo.rotateZ(Math.PI / 2);

export function buildSteerableWheels(parentGroup, specs) {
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



// Gestroomlijnde sportwagen (raceauto voor de Ronde van Pinewood):
// zijprofiel als vorm, in de breedte geëxtrudeerd met afgeronde randen
export function extrudeProfile(points, width, bevel = 0.08) {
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
export const pwGlassMat = makeToonMat(0x3a5a78);
export const pwDark = makeToonMat(0x1d1d22);
export const pwChrome = makeToonMat(0xc8ccd2);
export const pwPlate = makeToonMat(0xf4f1e6);
export const pwSnowMat = makeToonMat(0xf4f8fb);
// doorsnede [[x, y], ...] uittrekken over de lengte (z), gecentreerd: voor ronde daken van bussen
// raamstijl als twee smalle strookjes aan de zijkanten (een stijl over de hele breedte zou de voorruit bedekken)
export function pwPillarPair(halfX, h, d, mat) {
  const g = new THREE.Group();
  [-1, 1].forEach((sd) => {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, d), mat);
    s.position.x = sd * halfX;
    g.add(s);
  });
  return g;
}
// grille op de voorkant van de carrosserie (zoekt de voorkant op, net als de koplampen)
export function pwGrille(body, w, h, y, zGuess, bars = [], backMat = pwDark, barMat = pwChrome) {
  const z = frontSurfaceZ(body, 0, y, zGuess) + 0.01;
  pwBox(body, backMat, w, h, 0.05, 0, y, z);
  bars.forEach((x) => pwBox(body, barMat, 0.045, h - 0.04, 0.06, x, y, z + 0.015));
}
export function extrudeCross(points, length, bevel = 0.06) {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: length - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
  geo.translate(0, 0, -(length - bevel * 2) / 2);
  return geo;
}
export function pwBox(body, mat, w, h, d, x, y, z, outline = 0) {
  const m = outline ? createOutlinedMesh(new THREE.BoxGeometry(w, h, d), mat, outline, false) : new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  body.add(m);
  return m;
}
// tekst op een vlak (opschriften, borden); lit = zelf oplichtend (bordjes die 's nachts branden)
export function pwTextTexture(text, { w = 512, h = 128, bg = null, fg = '#1d1b19', font = 64 } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.fillStyle = fg;
  fitText(ctx, text, w / 2, h / 2, w, h, { maxPx: font, role: 'vehicle' });
  return signTexture(c);
}
export function pwDecal(body, tex, w, h, x, y, z, rotY, transparent = true) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  body.add(m);
  return m;
}
// sneeuwlaagje (alleen zichtbaar in de winter)
export function pwSnow(body, w, d, x, y, z, tilt = 0) {
  const s = new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, d), pwSnowMat);
  s.position.set(x, y + 0.035, z);
  s.rotation.x = tilt;
  s.visible = false;
  body.add(s);
  pineSnowCapObjects.push(s);
  return s;
}
// uitlaat: chromen pijpje; de plek wordt onthouden voor uitlaatwolkjes bij optrekken
export function pwExhaust(body, x, y, z, dir = -1) {
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 8), pwChrome);
  pipe.rotation.x = Math.PI / 2;
  pipe.position.set(x, y, z);
  body.add(pipe);
  (body.userData.exhausts = body.userData.exhausts || []).push(new THREE.Vector3(x, y, z + dir * 0.15));
}
// ruitenwissers onderaan de voorruit; ze bewegen als het regent
export function pwWipers(body, y, z, tilt, spread = 0.42, len = 0.62) {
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
export function pwWheelArches(body, halfX, wheelZs, y = 0.48, r = 0.58) {
  const geo = new THREE.CircleGeometry(r, 14, 0, Math.PI);
  [-1, 1].forEach((sd) => wheelZs.forEach((wz) => {
    const a = new THREE.Mesh(geo, pwDark);
    a.rotation.y = sd * Math.PI / 2;
    a.position.set(sd * halfX, y, wz);
    body.add(a);
  }));
}
export function pwMirrors(body, x, y, z, mat = pwChrome) {
  [-1, 1].forEach((sd) => {
    const m = createOutlinedMesh(new THREE.BoxGeometry(0.2, 0.12, 0.14), mat, 0.015, false);
    m.position.set(sd * x, y, z);
    body.add(m);
  });
}
export function pwBumpers(body, w, y, zf, zr, mat = pwChrome) {
  [zf, zr].forEach((bz) => {
    pwBox(body, mat, w, 0.16, 0.16, 0, y, bz, 0.02);
    pwBox(body, pwPlate, 0.46, 0.14, 0.03, 0, bz > 0 ? y : y + 0.2, bz + Math.sign(bz) * 0.09);
  });
}
// klassieke sedan-romp (taxi, politie): profiel van neus tot kofferklep, glazen koepel en gelakt dak
export const PW_SEDAN = {
  body: [[2.0, 0.36], [2.06, 0.6], [1.98, 0.82], [1.62, 0.93], [0.78, 0.99], [-1.15, 1.01], [-1.72, 0.99], [-1.98, 0.9], [-2.0, 0.36]],
  glass: [[0.74, 0.97], [0.26, 1.62], [-0.86, 1.64], [-1.3, 0.99]],
  roof: [[0.32, 1.6], [-0.9, 1.62], [-0.93, 1.72], [0.28, 1.7]]
};
export function pwSedanShell(body, paint, roofMat, pillarMat, W = 2.08) {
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


// Botsreactie van een ander voertuig, afhankelijk van de botssnelheid en de gewichten van beide voertuigen:
// een licht voertuig schiet harder en verder weg, helt over (bij een harde klap op twee wielen) en draait;
// een zwaar voertuig (bus, vrachtwagen) schuift maar een beetje.
//  - geparkeerd (veh.parked): het voertuig glijdt echt weg over de grond en kantelt om de wielrand
//  - rijdend (op zijn route): de carrosserie schiet opzij uit de baan en stuurt daarna terug
// impactSpeed: botssnelheid (m/s), otherKg: gewicht van wat er tegenaan komt. Geeft de snelheid terug die het
// voertuig meekrijgt (voor rook en geluid).
export function bumpVehicle(veh, dirX, dirZ, impactSpeed, otherKg = 1300) {
  if (!veh || !veh.body) return 0;
  thaw(veh.root); // een vastgezette (geparkeerde) auto mag nu bewegen (core/static.js)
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
export const bumpEuler = new THREE.Euler();
export const bumpQuat = new THREE.Quaternion();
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
    const sx0 = veh.root.position.x;
    const sz0 = veh.root.position.z;
    veh.root.position.x += b.x * b.slideV * dt;
    veh.root.position.z += b.z * b.slideV * dt;
    // niet in of door een gebouw: tegen de muur stopt het glijden
    if (blockByColliders(veh.root.position, sx0, sz0, (veh.radius || 1.5) * 0.8, veh.root.position.y + 0.5)) {
      b.slideV *= 0.3;
      b.spin *= 0.5;
    }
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
    const rx0 = veh.root.position.x;
    const rz0 = veh.root.position.z;
    veh.root.position.x += b.x * out;
    veh.root.position.z += b.z * out;
    blockByColliders(veh.root.position, rx0, rz0, (veh.radius || 1.5) * 0.8, veh.root.position.y + 0.5); // niet in een gebouw
    veh.root.position.y += Math.abs(Math.sin(roll * 0.7)) * (veh.trackHalfW || 1);
    bumpEuler.set(pitch * 0.7, Math.sign(b.spin) * Math.min(0.5, Math.abs(b.spin)) * decay, roll * 0.7, 'YXZ');
    veh.root.quaternion.multiply(bumpQuat.setFromEuler(bumpEuler));
    if (k >= 1) veh.body.userData.bump = null;
  }
}

// Sfeer per frame voor een voertuig: remlichten, uitlaatwolkjes, ruitenwissers en (schoolbus) stopbord en knipperlichten.
// speed: huidige snelheid, prevSpeed: die van het vorige frame, raining: regent het
export const pwBrakeMat = new THREE.MeshBasicMaterial({ color: 0xff3a2a });
export const pwTmp = new THREE.Vector3();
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

// =========================================================
// Vaste carrosseriedelen van één voertuig samenvoegen (prestaties: een auto had ~80 losse meshes = 80
// tekenopdrachten). Per materiaal één mesh, als kind van de carrosserie, zodat hij meebeweegt met kantelen en
// botsen. Los blijven: alles wat tijdens het spel verandert (wissers, achter- en koplampen, lichtbundels,
// zwaailichten, stopbord en knipperlichten van de schoolbus, seizoensdelen) en doorzichtige delen.
// tools/tests/merge.test.mjs controleert dat de code niets verandert aan wat is samengevoegd.
// =========================================================
const LIGHT_GEOS = new Set([headlightBulbGeo, tailLightGeo, beamConeGeo]);
const _relM = new THREE.Matrix4();
const _invBody = new THREE.Matrix4();
export const vehicleMergedAway = []; // voor de test
export function mergeVehicleBody(veh) {
  const body = veh && veh.body;
  if (!body || body.userData.partsMerged) return;
  body.userData.partsMerged = true;
  const ud = body.userData;
  const keep = new Set([...(ud.wipers || []), ...(ud.tails || []), veh.redBar, veh.blueBar, veh.sirenLight,
    ...(ud.schoolBus ? [ud.schoolBus.stopArm, ...(ud.schoolBus.flashers || [])] : []),
    ...pineSnowCapObjects, ...deciduousFoliageObjects].filter(Boolean));
  veh.root.updateMatrixWorld(true);
  _invBody.copy(body.matrixWorld).invert();
  const cand = [];
  const visit = (o) => {
    if (keep.has(o) || !o.visible || o.isLight) return false;
    let allKids = true;
    for (const c of o.children) if (!visit(c)) allKids = false;
    if (!allKids) return false;
    if (!o.isMesh) return o.isGroup;
    const m = o.material;
    if (o.isInstancedMesh || Array.isArray(m) || !m || m.transparent || LIGHT_GEOS.has(o.geometry) || !o.geometry.attributes.position) return false;
    cand.push(o);
    return true;
  };
  body.children.forEach(visit);
  const groups = new Map();
  for (const o of cand) {
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const name of Object.keys(g.attributes)) {
      if (name === 'position' || name === 'normal') continue;
      if (name === 'uv' && o.material.map) continue;
      if (name === 'color' && o.material.vertexColors) continue;
      g.deleteAttribute(name);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    g.clearGroups();
    _relM.multiplyMatrices(_invBody, o.matrixWorld);
    g.applyMatrix4(_relM);
    if (_relM.determinant() < 0) {
      for (const attr of Object.values(g.attributes)) {
        const a = attr.array;
        const s = attr.itemSize;
        for (let t = 0; t < attr.count; t += 3) for (let k = 0; k < s; k++) { const i1 = (t + 1) * s + k; const i2 = (t + 2) * s + k; const tmp = a[i1]; a[i1] = a[i2]; a[i2] = tmp; }
      }
    }
    const sig = Object.keys(g.attributes).sort().join(',');
    const key = `${o.material.uuid}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}|${sig}`;
    let grp = groups.get(key);
    if (!grp) groups.set(key, (grp = { material: o.material, cast: o.castShadow, receive: o.receiveShadow, geos: [], srcs: [] }));
    grp.geos.push(g);
    grp.srcs.push(o);
  }
  for (const grp of groups.values()) {
    if (grp.srcs.length < 2) continue;
    const merged = BufferGeometryUtils.mergeGeometries(grp.geos, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, grp.material);
    mesh.castShadow = grp.cast;
    mesh.receiveShadow = grp.receive;
    mesh.userData.ownGeo = true; // eigen vorm van deze auto: mag een deuk krijgen (player/impact-feel.js)
    body.add(mesh);
    for (const o of grp.srcs) {
      if (o.parent) o.parent.remove(o);
      vehicleMergedAway.push(o);
    }
  }
}
