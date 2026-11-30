import * as THREE from 'three';
import { createOutlinedMesh, makeBodyGeo, smoothSeams } from './animal-kit.js';
import { makeToonMat, bakeOutlineScale } from '../core/scene-setup.js';

// =========================================================
// VOGELSET: dezelfde familie als de zoogdieren (warme inktlijn, ronde toonvormen, comic-ogen), voor alle
// vogels op het eiland. Bouwstenen:
//  birdBody  - lijf uit een vorm (druppel: volle borst voor, smal naar de staart), met kleurpatroon
//  foldedWing - opgevouwen vleugel langs de flank (op een scharnier, zodat hij kan klapperen)
//  flightWing - gespreide vleugel met een gekartelde achterrand van veren (en 'vingers' bij roofvogels)
//  birdLeg   - poot: dun loopbeen met drie tenen naar voren en een naar achteren
//  addBeak   - snavel: 'cone' (kip, meeuw), 'hook' (arend), 'flat' (eend, zwaan), 'dagger' (reiger)
// =========================================================

export const birdLegMat = makeToonMat(0xe8a04a);

// Lijf: z = voor (borst), de staart loopt smal uit naar achteren
export function birdBody(opts) {
  return makeBodyGeo({
    len: opts.len, h: opts.h, w: opts.w, segW: 32, segH: 22,
    hBumps: [[opts.breast ?? 0.03, 0.45, 0.45], [-(opts.taper ?? 0.05), -0.95, 0.45]],
    wBumps: [[opts.breast ?? 0.03, 0.4, 0.45], [-(opts.taper ?? 0.05) * 1.2, -0.95, 0.45]],
    lifts: [[opts.tailLift ?? 0.02, -0.9, 0.4]],
    colorAt: opts.colorAt
  });
}

// Vorm van een vleugel als plat vlak (x = spanwijdte naar buiten, z = diepte, voorrand vooraan): een
// rechte voorrand, en achter een rij afgeronde veren; 'fingers' geeft losse slagpennen aan de punt
function wingShape(span, chord, fingers = 0, feathers = 5, sd = 1) {
  // sd = -1 spiegelt de vorm zelf (niet via een negatieve schaal: dan klapt de omlijning binnenstebuiten)
  const s = new THREE.Shape();
  const mv = s.moveTo.bind(s), ln = s.lineTo.bind(s), qc = s.quadraticCurveTo.bind(s);
  s.moveTo = (x, y) => mv(x * sd, y);
  s.lineTo = (x, y) => ln(x * sd, y);
  s.quadraticCurveTo = (cx, cy, x, y) => qc(cx * sd, cy, x * sd, y);
  s.moveTo(0, chord * 0.15);
  // voorrand: licht gebogen naar de punt
  s.quadraticCurveTo(span * 0.55, chord * 0.32, span, chord * 0.05);
  if (fingers > 0) {
    // losse slagpennen aan de punt (arend, reiger)
    const fw = (chord * 0.55) / fingers;
    for (let i = 0; i < fingers; i++) {
      const x0 = span - i * span * 0.06;
      const z0 = chord * 0.05 - i * fw;
      s.lineTo(x0 + span * 0.08, z0 - fw * 0.3);
      s.quadraticCurveTo(x0 + span * 0.1, z0 - fw * 0.8, x0 - span * 0.02, z0 - fw);
    }
  }
  // achterrand: afgeronde veren van de punt terug naar het lijf
  const xStart = fingers > 0 ? span * (1 - fingers * 0.06) : span * 0.95;
  const zStart = fingers > 0 ? -chord * 0.55 : -chord * 0.3;
  for (let i = 0; i < feathers; i++) {
    const t0 = i / feathers;
    const t1 = (i + 1) / feathers;
    const xa = xStart * (1 - t0);
    const xb = xStart * (1 - t1);
    const za = zStart + (-chord * 0.85 - zStart) * t0;
    const zb = zStart + (-chord * 0.85 - zStart) * t1;
    s.quadraticCurveTo((xa + xb) / 2, Math.min(za, zb) - chord * 0.16, xb, zb);
  }
  s.lineTo(0, -chord * 0.75);
  s.closePath();
  return s;
}
function flatGeo(shape, thick) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.35, bevelSize: thick * 0.35, bevelSegments: 1, curveSegments: 6 });
  g.translate(0, 0, -thick / 2);
  g.rotateX(Math.PI / 2); // vlak in x-z, dikte in y
  g.computeVertexNormals();
  return g;
}

// Gespreide vleugel aan een scharnier (pivot.rotation.z klappert, zoals het gedrag verwacht).
// tipMat kleurt de buitenste veren (meeuw: zwarte punt, arend: donkere vingers)
export function flightWing(parent, sd, x, y, z, span, chord, mat, opts = {}) {
  const pivot = new THREE.Group();
  pivot.position.set(sd * x, y, z);
  parent.add(pivot);
  const shape = wingShape(span, chord, opts.fingers || 0, opts.feathers || 5, sd);
  const geo = flatGeo(shape, opts.thick ?? chord * 0.08);
  const wing = createOutlinedMesh(geo, mat, opts.outline ?? 0.014, false, false);
  pivot.add(wing);
  if (opts.tipMat) {
    // buitenste stuk in een andere kleur: hetzelfde vlak, iets dikker, alleen het buitenste deel
    const tipGeo = flatGeo(shape, (opts.thick ?? chord * 0.08) * 1.25);
    const keep = span * (1 - (opts.tipFrac ?? 0.3));
    const p = tipGeo.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getX(i) * sd < keep) p.setX(i, sd * keep);
    tipGeo.computeVertexNormals();
    pivot.add(new THREE.Mesh(tipGeo, opts.tipMat));
  }
  return pivot;
}

// Opgevouwen vleugel: een afgeplatte druppel langs de flank, met de punt naar achteren over de staart.
// Scharnier aan de schouder: rotation.z tilt hem op (klapperen bij schrik)
export function foldedWing(parent, sd, x, y, z, len, h, mat, opts = {}) {
  const pivot = new THREE.Group();
  pivot.position.set(sd * x, y, z);
  parent.add(pivot);
  const geo = makeBodyGeo({
    len: len / 2, h: h / 2, w: h * 0.16, segW: 24, segH: 14,
    hBumps: [[-h * 0.22, -0.9, 0.5]], wBumps: [[-h * 0.05, -0.9, 0.5]],
    colorAt: (vx, vy, vz, c) => c.set(0xffffff)
  });
  const wing = createOutlinedMesh(geo, opts.vertexMat || mat, opts.outline ?? 0.012, false, false);
  wing.position.set(sd * h * 0.08, -h * 0.15, -len * 0.42);
  wing.rotation.set(opts.droop ?? 0.12, sd * 0.06, 0);
  pivot.add(wing);
  if (opts.tipMat) {
    const tip = createOutlinedMesh(new THREE.SphereGeometry(h * 0.32, 10, 8), opts.tipMat, 0.008, false, false);
    tip.scale.set(0.35, 0.55, 1.6);
    bakeOutlineScale(tip); // lijn rondom even dik
    tip.position.set(sd * h * 0.1, -h * 0.1, -len * 0.92);
    pivot.add(tip);
  }
  return pivot;
}

// Poot: dun loopbeen met een knik (de 'knie' die eigenlijk de hak is), drie tenen naar voren, een achter.
// Geeft het scharnier aan de heup terug (rotation.x om te stappen)
export function birdLeg(parent, x, y, z, len, r, mat = birdLegMat, opts = {}) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  parent.add(pivot);
  const shank = createOutlinedMesh(new THREE.CylinderGeometry(r, r * 0.9, len, 8), mat, opts.outline ?? 0.008, false, false);
  shank.position.y = -len / 2;
  pivot.add(shank);
  const foot = new THREE.Group();
  foot.position.y = -len;
  pivot.add(foot);
  const toeLen = opts.toe ?? len * 0.45;
  [-0.45, 0, 0.45].forEach((a) => {
    const toe = createOutlinedMesh(new THREE.CylinderGeometry(r * 0.75, r * 0.55, toeLen, 6), mat, 0.006, false, false);
    toe.rotation.set(Math.PI / 2, 0, -a);
    toe.position.set(Math.sin(a) * toeLen * 0.5, -r * 0.4, Math.cos(a) * toeLen * 0.5);
    foot.add(toe);
  });
  const back = createOutlinedMesh(new THREE.CylinderGeometry(r * 0.65, r * 0.5, toeLen * 0.5, 6), mat, 0.006, false, false);
  back.rotation.x = -Math.PI / 2;
  back.position.set(0, -r * 0.4, -toeLen * 0.22);
  foot.add(back);
  if (opts.web) {
    // zwemvlies tussen de tenen (eend, zwaan, meeuw)
    const ws = new THREE.Shape();
    ws.moveTo(0, 0);
    ws.lineTo(Math.sin(-0.45) * toeLen, Math.cos(0.45) * toeLen);
    ws.quadraticCurveTo(0, toeLen * 0.8, Math.sin(0.45) * toeLen, Math.cos(0.45) * toeLen);
    ws.closePath();
    const wg = new THREE.ShapeGeometry(ws);
    wg.rotateX(Math.PI / 2);
    const web = new THREE.Mesh(wg, mat);
    web.material = web.material.clone(); // eigen exemplaar: gedeelde materialen niet aanpassen
    web.material.side = THREE.DoubleSide;
    web.position.y = -r * 0.3;
    foot.add(web);
  }
  return pivot;
}

// Snavel aan de kop. z = waar hij begint (voorkant van de kop), len = lengte, w = breedte aan de basis
export function addBeak(group, y, z, len, w, mat, style = 'cone', opts = {}) {
  const beak = new THREE.Group();
  beak.position.set(0, y, z);
  group.add(beak);
  if (style === 'flat') {
    // eend/zwaan: brede, platte snavel met een ronde punt
    // eerst op maat, dan omlijnen (een geschaalde eenheidsbol laat zijn lijn mee krimpen)
    const upperGeo = new THREE.SphereGeometry(1, 16, 10);
    upperGeo.scale(w, w * 0.32, len * 0.55);
    const upper = createOutlinedMesh(upperGeo, mat, 0.008, false, false);
    upper.position.set(0, 0, len * 0.5);
    upper.rotation.x = 0.08;
    beak.add(upper);
    if (opts.nailMat) {
      const nail = new THREE.Mesh(new THREE.SphereGeometry(w * 0.35, 8, 6), opts.nailMat);
      nail.scale.set(1, 0.5, 0.7);
      nail.position.set(0, w * 0.12, len * 1.0);
      beak.add(nail);
    }
    return beak;
  }
  // kegelvormige snavel uit twee helften: boven langer (en bij een haak omlaag gebogen), onder korter
  const upperGeo = new THREE.ConeGeometry(w, len, 10);
  upperGeo.rotateX(Math.PI / 2);
  upperGeo.translate(0, 0, len / 2);
  const p = upperGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getZ(i) / len; // 0 aan de basis, 1 aan de punt
    let yy = p.getY(i);
    if (yy < 0) yy *= 0.45; // platte onderkant
    if (style === 'hook') yy -= Math.pow(Math.max(0, t - 0.55) / 0.45, 2) * w * 1.1; // haak omlaag
    if (style === 'dagger') p.setX(i, p.getX(i) * 0.8);
    p.setY(i, yy + w * 0.1);
  }
  upperGeo.computeVertexNormals();
  beak.add(createOutlinedMesh(upperGeo, mat, 0.008, false, false));
  const lowerGeo = new THREE.ConeGeometry(w * 0.7, len * (style === 'hook' ? 0.55 : 0.85), 8);
  lowerGeo.rotateX(Math.PI / 2);
  lowerGeo.translate(0, 0, (len * (style === 'hook' ? 0.55 : 0.85)) / 2);
  const lp = lowerGeo.attributes.position;
  for (let i = 0; i < lp.count; i++) lp.setY(i, lp.getY(i) * 0.4 - w * 0.12);
  lowerGeo.computeVertexNormals();
  beak.add(createOutlinedMesh(lowerGeo, opts.lowerMat || mat, 0.006, false, false));
  if (opts.spotMat) {
    // rode vlek op de ondersnavel (meeuw)
    const spot = new THREE.Mesh(new THREE.SphereGeometry(w * 0.32, 6, 5), opts.spotMat);
    spot.position.set(0, -w * 0.3, len * 0.62);
    beak.add(spot);
  }
  return beak;
}

// Kopje als bol met een lichte vertekening (rond schedeltje, wangen); kleurt per punt
export function birdHead(r, colorAt, stretch = 1.1) {
  return makeBodyGeo({ len: r * stretch, h: r, w: r * 0.95, segW: 24, segH: 18, hBumps: [[-r * 0.1, 0.9, 0.4]], colorAt });
}

// Gebogen hals (zwaan, reiger): taps toelopende buis langs een S-bocht
export { smoothSeams };

// Losse veer (staartwaaier, kuif): plat ovaal dat vanaf de basis omhoog (+y) wijst, met kleurbanden langs
// de lengte via colorAt(t 0..1 van basis tot punt, color)
export function featherGeo(len, w, colorAt, thick = 0.18, bend = 0) {
  const geo = makeBodyGeo({
    len: len / 2, h: w * thick, w: w / 2, segW: 20, segH: 14,
    hBumps: [[-w * thick * 0.4, -0.9, 0.4]],
    wBumps: [[-w * 0.25, -0.9, 0.5]],
    colorAt: (x, y, z, c) => colorAt((z + 1) / 2, c)
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, len / 2, 0);
  if (bend) {
    // gebogen veer (sikkelveren van de haan): de punt buigt in een boog naar achteren en omlaag
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i) / len;
      const a = bend * t * t;
      const y = p.getY(i);
      const z = p.getZ(i);
      p.setY(i, y * Math.cos(a) * (1 - 0.15 * t) + z * Math.sin(a));
      p.setZ(i, z * Math.cos(a) - y * Math.sin(a));
    }
    geo.computeVertexNormals();
  }
  return geo;
}
