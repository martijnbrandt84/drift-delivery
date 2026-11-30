import * as THREE from 'three';
import { createOutlinedMesh as baseOutlinedMesh, makeToonMat, outlineMat, bakeOutlineScale } from '../core/scene-setup.js';

// Lijndikte die meeschaalt met de grootte van het dier: tijdens het bouwen van een dier staat outlineK.k op de
// schaal van dat dier (klein dier dunnere lijn, groot dier dikkere), zodat alle dieren even 'getekend' ogen.
export const outlineK = { k: 1 };
export const createOutlinedMesh = (geo, mat, t = 0.05, ...rest) => baseOutlinedMesh(geo, mat, t * outlineK.k, ...rest);
// een bouwfunctie uitvoeren met een eigen lijnschaal
export function withOutlineScale(k, build) {
  return (...args) => {
    const prev = outlineK.k;
    outlineK.k = k;
    try { return build(...args); } finally { outlineK.k = prev; }
  };
}
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// =========================================================
// DIERENSET: gedeelde bouwstenen zodat alle dieren hetzelfde niveau en dezelfde stijl hebben
// (ronde toonvormen met een donkere omlijning, zoals het hele eiland):
//  - makeBodyGeo: romp uit een stuk, met verloop in vorm (borst, taille, heup) en vacht (rug, buik)
//  - animalLeg: poot in twee delen met knie, eindigend in een hoef of een poot
//  - addEyes / addNose: de ogen en de neus, die het karakter geven
// =========================================================

export const kitEyeMat = makeToonMat(0x2a1a12);
export const kitGlintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
export const kitNoseMat = makeToonMat(0x1c1716);
export const kitNostrilMat = new THREE.MeshBasicMaterial({ color: 0x050404 });
export const kitVertexMat = makeToonMat(0xffffff, { vertexColors: true });

const bump = (v, c, w) => Math.exp(-((v - c) * (v - c)) / (w * w));

// Romp uit een stuk. opts:
//  len: halve lengte; h, w: basis halve hoogte en breedte
//  hBumps / wBumps / lifts: [[hoeveel, waar (-1 achter..1 voor), breedte], ...]
//  tuck: [hoeveel, waar, breedte] buik opgetrokken; colorAt(x, y, z, color): kleur per punt (eenheidsbol)
export function makeBodyGeo(opts) {
  const geo = new THREE.SphereGeometry(1, opts.segW || 24, opts.segH || 16);
  // standaard liggen de polen voor en achter (mooi verloop over de lengte); bij een kop met een getekend
  // gezicht (polesUp) liggen ze boven en onder, zodat de textuur bij de snuit niet samengeknepen wordt
  if (!opts.polesUp) geo.rotateX(Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = [];
  const c = new THREE.Color();
  const sum = (list, z) => (list || []).reduce((s, [a, ctr, wd]) => s + a * bump(z, ctr, wd), 0);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // optioneel hoekiger (koe): de bol iets naar een afgeronde doos trekken
    if (opts.square) {
      const sq = (v) => Math.sign(v) * Math.pow(Math.abs(v), opts.square);
      pos.setXYZ(i, sq(x), sq(y), z);
    }
    const h = opts.h + sum(opts.hBumps, z);
    const w = opts.w + sum(opts.wBumps, z);
    const tuck = y < 0 && opts.tuck ? 1 - opts.tuck[0] * bump(z, opts.tuck[1], opts.tuck[2]) : 1;
    const lift = sum(opts.lifts, z);
    const sx = pos.getX(i);
    const sy = pos.getY(i);
    // heupen/schouders: de onderkant van het lijf loopt bij de poten breder en dieper uit, zodat de poot
    // uit het lijf groeit in plaats van eronder te steken. opts.haunches = [[hoeveel, waar, breedte], ...]
    let hw = 1;
    let hh = 1;
    if (y < 0.2 && opts.haunches) {
      const low = Math.min(1, (0.2 - y) / 0.9);
      for (const [a, ctr, wd] of opts.haunches) {
        const b = bump(z, ctr, wd) * low;
        hw += a * b;
        hh += a * 0.7 * b;
      }
    }
    pos.setXYZ(i, sx * w * hw, sy * h * tuck * (sy < 0 ? hh : 1) + lift, z * opts.len);
    opts.colorAt(x, y, z, c);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const smooth = smoothSeams(geo, opts.keepUV);
  if (!opts.faceColors) return smooth;
  // scherpe kleurgrenzen (koevlekken): elke driehoek krijgt een kleur, bepaald in het midden van de driehoek
  const flat = smooth.toNonIndexed();
  const fp = flat.attributes.position;
  const fc = flat.attributes.color;
  for (let i = 0; i < fp.count; i += 3) {
    const cx = (fp.getX(i) + fp.getX(i + 1) + fp.getX(i + 2)) / 3;
    const cy = (fp.getY(i) + fp.getY(i + 1) + fp.getY(i + 2)) / 3;
    const cz = (fp.getZ(i) + fp.getZ(i + 1) + fp.getZ(i + 2)) / 3;
    const v = new THREE.Vector3(cx / opts.w, cy / opts.h, cz / opts.len).normalize();
    opts.colorAt(v.x, v.y, v.z, c);
    for (let k = 0; k < 3; k++) fc.setXYZ(i + k, c.r, c.g, c.b);
  }
  return flat;
}

// Dubbele punten op de naad en de polen samenvoegen en de normalen opnieuw berekenen. Zonder dit krijgt de
// omlijning op die plekken streepjes en spleetjes (bijv. bij de punt van de snuit).
export function smoothSeams(geo, keepUV = false) {
  const flat = geo.clone();
  flat.deleteAttribute('uv');
  flat.deleteAttribute('normal');
  const merged = mergeVertices(flat, 1e-4);
  merged.computeVertexNormals();
  if (!keepUV) return merged;
  // met textuur: de uv-naad blijft, maar de normalen komen van de samengevoegde vorm (geen spleet in de omlijning)
  const key = (x, y, z) => `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
  const mp = merged.attributes.position;
  const mn = merged.attributes.normal;
  const map = new Map();
  for (let i = 0; i < mp.count; i++) map.set(key(mp.getX(i), mp.getY(i), mp.getZ(i)), i);
  const pos = geo.attributes.position;
  const normals = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const j = map.get(key(pos.getX(i), pos.getY(i), pos.getZ(i)));
    if (j !== undefined) normals.set([mn.getX(j), mn.getY(j), mn.getZ(j)], i * 3);
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return geo;
}

// Standaard vachtverloop: donkere rug, gewone flanken, lichte buik
export function furColors(furHex, backHex, bellyHex, backY = 0.55, bellyY = -0.62) {
  const fur = new THREE.Color(furHex);
  const back = new THREE.Color(backHex);
  const belly = new THREE.Color(bellyHex);
  return (x, y, z, c) => {
    c.copy(fur);
    if (y > backY) c.lerp(back, Math.min(1, (y - backY) / 0.3));
    if (y < bellyY) c.lerp(belly, Math.min(1, (bellyY - y) / 0.15));
  };
}

// Poot in twee delen: bovenbeen (begint in het lijf), knie, onderbeen en een hoef of een poot.
// opts.foot: 'hoof' (standaard) of 'paw'; opts.lowerMat: andere kleur voor het onderbeen (sokken)
export function animalLeg(parent, x, y, z, upperLen, lowerLen, rTop, rKnee, rFoot, mat, footMat, front, opts = {}) {
  const lowerMat = opts.lowerMat || mat;
  // lichte knik in de gewrichten (geen zigzag): de achterpoot met de hak iets naar achteren en het onderbeen
  // licht naar voren; de voorpoot met het onderbeen iets naar achteren (pols). De voet blijft vlak op de grond.
  // Bij een hoefdier zit het voorste gewricht (pols/'knie') recht en staat het onderbeen bijna loodrecht; bij
  // een dier met pootjes staat de middenvoet licht schuin naar voren. De hak staat altijd naar achteren.
  const kind = opts.foot === 'paw' ? 'paw' : 'hoof';
  // Drie manieren van lopen, elk met eigen hoeken in de gewrichten:
  //  hoof  - op de punt van een hoef (hert, eland, koe): bovenarm en dij grotendeels in het lijf, lange middenvoet
  //  digi  - op de tenen (vos): zichtbare dij, hoge hak, middenvoet voor schuin naar voren
  //  planti - op de hele voet (beer, wasbeer, bever): zuilvormige poten, hak laag, voet plat
  const stance = kind === 'hoof' ? 'hoof' : opts.stance || 'digi';
  // Voorpoot: schouder - bovenarm schuin naar achteren - elleboog (wijst naar achteren) - onderarm recht omlaag -
  // pols - middenvoet. Achterpoot: heup - dij schuin naar voren - knie (wijst naar voren) - onderbeen schuin naar
  // achteren - hak - middenvoet.
  const ANG = {
    front: { hoof: [0.16, -0.03, 0.04], digi: [0.35, 0.0, -0.22], planti: [0.2, 0.0, -0.05] },
    hind: { hoof: [-0.42, 0.52, -0.05], digi: [-0.32, 0.42, -0.12], planti: [-0.16, 0.12, -0.02] }
  };
  let [a1, a2, a3] = (front ? ANG.front : ANG.hind)[stance];
  // opts.simple: korte, zuilvormige poten (beer, wasbeer, bever) in twee delen; een middelste gewricht zie je
  // daar toch niet en het kost alleen extra onderdelen
  const simple = !!opts.simple;
  if (simple) [a1, a2, a3] = front ? [0.03, 0.03, -0.05] : [0.06, 0.06, -0.03];
  const share = front ? 0.4 : 0.45;
  const T = (upperLen * share) / Math.cos(a1);
  const G = (upperLen * (1 - share)) / Math.cos(a2);
  const footZ = simple ? -upperLen * Math.sin(a1) - lowerLen * Math.sin(a3) : -T * Math.sin(a1) - G * Math.sin(a2) - lowerLen * Math.sin(a3);
  const lowerBend = a3;
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z - footZ * 0.7);
  parent.add(pivot);
  const rMid = ((rTop + rKnee) / 2) * 1.08;
  const rKneeJoint = rKnee;
  const topRest = new THREE.Group();
  topRest.rotation.x = a1;
  pivot.add(topRest);
  let knee;
  let kneeRest;
  let mid = null;
  if (simple) {
    const top = createOutlinedMesh(new THREE.CylinderGeometry(rTop, rKnee, upperLen, 14, 1, true), mat, 0.014, false, false);
    top.position.y = -upperLen / 2;
    topRest.add(top);
    knee = new THREE.Group();
    knee.position.y = -upperLen;
    topRest.add(knee);
    kneeRest = new THREE.Group();
    kneeRest.rotation.x = a3 - a1;
    knee.add(kneeRest);
  } else {
    const top = createOutlinedMesh(new THREE.CylinderGeometry(rTop, rMid, T, 14, 1, true), mat, 0.014, false, false);
    top.position.y = -T / 2;
    topRest.add(top);
    // middelste gewricht: elleboog (voor) of knie (achter)
    mid = new THREE.Group();
    mid.position.y = -T;
    topRest.add(mid);
    const midRest = new THREE.Group();
    midRest.rotation.x = a2 - a1;
    mid.add(midRest);
    midRest.add(createOutlinedMesh(new THREE.SphereGeometry(rMid * 0.98, 12, 8), mat, 0.014, false, false));
    const midSeg = createOutlinedMesh(new THREE.CylinderGeometry(rMid, rKnee, G, 12, 1, true), mat, 0.014, false, false);
    midSeg.position.y = -G / 2;
    midRest.add(midSeg);
    // onderste gewricht: pols (voor) of hak (achter)
    knee = new THREE.Group();
    knee.position.y = -G;
    midRest.add(knee);
    kneeRest = new THREE.Group();
    kneeRest.rotation.x = a3 - a2;
    knee.add(kneeRest);
    pivot.userData.seg = { a1, a2, a3, T, G };
  }
  const stifle = front ? null : mid;
  const elbow = front ? mid : null;
  const joint = createOutlinedMesh(new THREE.SphereGeometry(rKneeJoint * 0.97, 12, 8), lowerMat, 0.014, false, false);
  kneeRest.add(joint);
  const lower = createOutlinedMesh(new THREE.CylinderGeometry(rKnee, rFoot, lowerLen, 12, 1, true), lowerMat, 0.014, false, false);
  lower.position.y = -lowerLen / 2;
  kneeRest.add(lower);
  const foot = new THREE.Group();
  foot.position.y = -lowerLen;
  foot.rotation.x = -lowerBend;
  kneeRest.add(foot);
  if (opts.foot === 'paw') {
    // pootje: een ovale voet die naar voren wijst, met (optioneel) drie teentjes voorop
    const pr = rFoot * (opts.pawScale || 1.35);
    const paw = createOutlinedMesh(new THREE.SphereGeometry(pr, 12, 9), footMat, 0.012, false, false);
    paw.scale.set(1, 0.5, 1.45);
    bakeOutlineScale(paw); // lijn rondom even dik
    paw.position.set(0, 0, pr * 0.45);
    foot.add(paw);
    if (opts.toes) {
      [-1, 0, 1].forEach((k) => {
        const toe = createOutlinedMesh(new THREE.SphereGeometry(pr * 0.36, 8, 6), footMat, 0.008, false, false);
        toe.scale.set(1, 0.8, 1.1);
        toe.position.set(k * pr * 0.52, -pr * 0.12, pr * 1.55 - Math.abs(k) * pr * 0.15);
        foot.add(toe);
      });
    }
  } else {
    // gespleten hoef: twee klauwtjes die naar voren iets breder en platter worden, met een spleet ertussen,
    // en een smal kogelrandje erboven waar het been in de hoef overgaat
    const hh = Math.max(0.06, rFoot * 0.75);
    [-1, 1].forEach((s) => {
      const claw = createOutlinedMesh(new THREE.CylinderGeometry(rFoot * 0.5, rFoot * 0.66, hh * 1.1, 10), footMat, 0.01, false, false);
      claw.scale.set(1, 1, 1.35);
      claw.position.set(s * rFoot * 0.6, -hh * 0.05, rFoot * 0.22);
      claw.rotation.set(-0.15, -s * 0.12, -s * 0.1);
      foot.add(claw);
    });
    const band = createOutlinedMesh(new THREE.CylinderGeometry(rFoot * 1.0, rFoot * 1.08, hh * 0.35, 12), lowerMat, 0.01, false, false);
    band.position.y = hh * 0.55;
    foot.add(band);
  }
  return { pivot, knee, stifle, elbow, front, kind, stance, hipY: y, upperLen, lowerLen, rKnee, seg: pivot.userData.seg };
}

// Ogen: groot en zacht, met (optioneel) een lichte ring en twee lichtpuntjes. opts:
//  x, y, z: plek van het rechteroog (gespiegeld voor links), r: straal, yaw: hoe ver naar opzij
//  ringMat: lichte ring (of null), irisMat: gekleurde iris (bijv. amber bij de vos) met een donkere pupil
// Oogstijl: false = donkere ogen met lichtpuntjes, true = comic-ogen (witte oogbol met zwarte pupil)
export const eyeStyle = { comic: true };
const comicWhiteMat = makeToonMat(0xfffaf2);

// ---------------------------------------------------------------------------------------------------------
// Ooglogica: regels voor comic-ogen die voor elk dier (ook nieuwe) gelden. addEyes legt de ogen eerst neer
// zoals de ontwerper ze opgeeft en corrigeert ze daarna automatisch tot ze aan deze regels voldoen:
//  1. Ruimte tussen de ogen: de witte oogbollen (met lijn) raken elkaar nooit; tussen de twee lijnen blijft
//     minstens GAP x de oogstraal over. Zitten ze te dicht, dan schuiven ze over de kop naar buiten.
//  2. Niet te ver opzij: een oog draait hooguit MAX_YAW van de kijkrichting weg, anders zie je het van voren
//     niet meer en kijkt het dier 'als een vis'.
//  3. Formaat naar de kop: de straal van de oogbol is SIZE[0]..SIZE[1] x de breedte van de schedel (headW,
//     of gemeten aan de kopvorm). Zo hebben alle dieren dezelfde oogverhouding; te klein leest niet, te
//     groot maakt het dier een insect.
//  4. Bovenste helft: het midden van het oog zit boven het midden van de kop (oogt alert en jong, niet suf).
//  5. Pupil vooruit: de pupil kijkt in de looprichting van het hele dier (niet van de kop), een klein beetje
//     naar buiten; nooit naar binnen (scheel) en nooit omlaag, ook als de kop schuin hangt.
//  6. Pupilgrootte: PUPIL x de oogbol; groter wordt een staarblik, kleiner een schrikblik.
//  7. Half ingebed: een derde van de oogbol zit in de kop, zodat hij erop zit en niet zweeft.
// eyeReport verzamelt per oogpaar wat er is gecorrigeerd (voor de controle in de testpagina's en sims).
export const EYE_RULES = { GAP: 0.5, MAX_YAW: 1.1, SIZE: [0.11, 0.16], PUPIL: 0.5, FWD: 0.85, EMBED: 0.2 };
export const eyeReport = [];

function solveEye(opts, R, sd) {
  // positie en richting van een oog (oppervlak van de kop als die bekend is)
  const yaw = opts.yaw ?? 0.95;
  const p = new THREE.Vector3(sd * opts.x, opts.y, opts.z);
  let ry = sd * yaw;
  if (opts.onto) {
    const [ox, oy, oz] = opts.onto.offset || [0, 0, 0];
    const dir = new THREE.Vector3(sd * Math.sin(yaw), opts.onto.up || 0, Math.cos(yaw)).normalize();
    const hit = hitLocal(opts.onto.geo, new THREE.Vector3(0, opts.y - oy, opts.z - oz), dir);
    if (hit) {
      const emb = (R / 1.2) * (opts.embed ?? 0.25);
      p.set(hit.point.x + ox - hit.normal.x * emb, hit.point.y + oy - hit.normal.y * emb, hit.point.z + oz - hit.normal.z * emb);
      ry = Math.atan2(hit.normal.x, hit.normal.z);
    }
  }
  // midden van de witte oogbol (die zit EMBED x R de kop in, langs de richting van het oog)
  const c = p.clone().add(new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry)).multiplyScalar(-R * EYE_RULES.EMBED));
  return { p, ry, c };
}

function applyEyeRules(opts) {
  if (!eyeStyle.comic) return opts;
  const o = { ...opts };
  const fixes = [];
  // regel 3: formaat naar de kop
  let headW = o.headW;
  let headBox = null;
  if (!headW && o.onto) {
    o.onto.geo.computeBoundingBox();
    headBox = o.onto.geo.boundingBox;
    headW = headBox.max.x - headBox.min.x;
  }
  if (headW) {
    const R = o.r * 1.2;
    const lo = EYE_RULES.SIZE[0] * headW, hi = EYE_RULES.SIZE[1] * headW;
    if (R < lo) { o.r = lo / 1.2; fixes.push('groter'); }
    if (R > hi) { o.r = hi / 1.2; fixes.push('kleiner'); }
  }
  // regel 4: bovenste helft van de kop
  if (headBox) {
    const midY = (headBox.min.y + headBox.max.y) / 2 + (o.onto.offset ? o.onto.offset[1] : 0);
    if (o.y < midY) { o.y = midY + o.r * 0.2; fixes.push('hoger'); }
  }
  // regels 1 en 2: ruimte ertussen, niet te ver opzij
  const R = o.r * 1.2;
  const line = o.r * 0.1;
  const need = 2 * (R + line) + EYE_RULES.GAP * R;
  for (let i = 0; i < 40; i++) {
    const { c } = solveEye(o, R, 1);
    if (2 * c.x >= need) break;
    if (o.onto && (o.yaw ?? 0.95) < EYE_RULES.MAX_YAW) o.yaw = (o.yaw ?? 0.95) + 0.03;
    else o.x += R * 0.08;
    if (!fixes.includes('verder uit elkaar')) fixes.push('verder uit elkaar');
  }
  if ((o.yaw ?? 0.95) > EYE_RULES.MAX_YAW) { o.yaw = EYE_RULES.MAX_YAW; fixes.push('minder opzij'); }
  const { c } = solveEye(o, R, 1);
  eyeReport.push({ name: o.name || '?', gap: +((2 * c.x - 2 * (R + line)) / R).toFixed(2), sizeToHead: headW ? +(R / headW).toFixed(2) : null, yaw: +(o.yaw ?? 0.95).toFixed(2), fixes });
  return o;
}

export function addEyes(group, opts) {
  // eyeStyle.adjust: tijdelijke bijstelling (om varianten te testen): dy/dyaw/scale/pupil/fwd/pop
  const adj = eyeStyle.adjust || {};
  if (eyeStyle.adjust) opts = { ...opts, y: opts.y + (adj.dy || 0) * opts.r, yaw: (opts.yaw ?? 0.95) + (adj.dyaw || 0), r: opts.r * (adj.scale || 1) };
  opts = applyEyeRules(opts);
  const r = opts.r;
  [-1, 1].forEach((sd) => {
    const eg = new THREE.Group();
    const R = r * 1.2;
    const sol = solveEye(opts, R, sd);
    eg.position.copy(sol.p);
    eg.rotation.set(0, sol.ry, 0);
    if (opts.tilt && !eyeStyle.comic) eg.rotation.z = -sd * opts.tilt; // schuin oog (bijv. de vos)
    group.add(eg);
    if (eyeStyle.comic) {
      // regel 7: de oogbol zit voor een deel in de kop
      const ball = new THREE.Group();
      ball.position.z = -R * (EYE_RULES.EMBED - (adj.pop || 0));
      eg.add(ball);
      ball.add(createOutlinedMesh(new THREE.SphereGeometry(R, 18, 14), comicWhiteMat, r * 0.1, false, false));
      // regel 5: kijkrichting van het hele dier (horizontaal vooruit), in de ruimte van het oog
      let top = eg;
      while (top.parent) top = top.parent;
      top.updateMatrixWorld(true);
      const q = new THREE.Quaternion();
      ball.getWorldQuaternion(q);
      const topQ = new THREE.Quaternion();
      top.getWorldQuaternion(topQ);
      const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(topQ).applyQuaternion(q.invert());
      fwd.y = Math.max(fwd.y, 0); // nooit omlaag kijken
      fwd.normalize();
      const fw = adj.fwd ?? opts.fwd ?? EYE_RULES.FWD;
      const look = new THREE.Vector3(0, 0, 1).multiplyScalar(1 - fw).add(fwd.multiplyScalar(fw)).normalize();
      // nooit naar binnen: de pupil mag niet naar het andere oog wijzen (lokale x van het oog richting neus)
      const inward = new THREE.Vector3(-sd, 0, 0).applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -sol.ry, 0)));
      const into = look.dot(inward);
      if (into > 0.25) look.addScaledVector(inward, -(into - 0.25)).normalize();
      if (adj.up) { look.y += adj.up; look.normalize(); }
      // regel 6: pupilgrootte
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(R * (adj.pupil || EYE_RULES.PUPIL), 16, 12), kitEyeMat);
      pupil.scale.set(1, 1, 0.4);
      pupil.position.copy(look).multiplyScalar(R * 0.9);
      pupil.lookAt(look.clone().multiplyScalar(R * 2));
      ball.add(pupil);
      return;
    }
    if (opts.ringMat) {
      const ring = new THREE.Mesh(new THREE.SphereGeometry(r * 1.24, 10, 8), opts.ringMat);
      ring.scale.set(1.15, 0.92, 0.35);
      eg.add(ring);
    }
    const eye = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), opts.irisMat || kitEyeMat);
    eye.scale.set(opts.wide ?? 1.12, 1.04, 0.55);
    eye.position.z = r * 0.24;
    eg.add(eye);
    if (opts.irisMat) {
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(r * 0.55, 10, 8), kitEyeMat);
      pupil.scale.set(opts.slit ? 0.45 : 1, 1.1, 0.5);
      pupil.position.z = r * 0.42;
      eg.add(pupil);
    }
    const g1 = new THREE.Mesh(new THREE.SphereGeometry(r * 0.28, 6, 5), kitGlintMat);
    g1.position.set(r * 0.28, r * 0.36, r * 0.68);
    eg.add(g1);
    if (opts.cute) {
      // tweede, klein lichtpuntje alleen bij de schattige dieren (eekhoorn, wasbeer, vos)
      const g2 = new THREE.Mesh(new THREE.SphereGeometry(r * 0.14, 5, 4), kitGlintMat);
      g2.position.set(-r * 0.34, -r * 0.26, r * 0.64);
      eg.add(g2);
    }
  });
}

// Eerste raakpunt van een straal met een geometrie (in de eigen ruimte van die geometrie)
const hitRay = new THREE.Raycaster();
export function hitLocal(geo, origin, dir) {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  m.updateMatrixWorld(true);
  hitRay.set(origin, dir.clone().normalize());
  const hits = hitRay.intersectObject(m, false);
  if (!hits.length) return null;
  const h = hits[hits.length - 1]; // het buitenste raakpunt
  return { point: h.point, normal: h.face.normal.clone() };
}

// Neus: glanzende neusspiegel in hartvorm met neusgaten, lichtpuntje en een lijntje naar de mond
export function addNose(group, x, y, z, s = 1, mat = kitNoseMat, withLip = true, style = 'heart') {
  const ng = new THREE.Group();
  ng.position.set(x, y, z);
  ng.scale.setScalar(s);
  group.add(ng);
  if (style === 'round' || style === 'nostrils') {
    // ronde neus (bever, eekhoorn) of alleen twee grote neusgaten op de snuit (eland)
    if (style === 'round') {
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), mat);
      nose.scale.set(1.15, 0.85, 0.7);
      ng.add(nose);
      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.009, 5, 4), kitGlintMat);
      shine.position.set(-0.015, 0.018, 0.026);
      ng.add(shine);
    }
    [-1, 1].forEach((sd) => {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(style === 'round' ? 0.01 : 0.022, 7, 5), style === 'round' ? kitNostrilMat : mat);
      nostril.scale.set(style === 'round' ? 1.2 : 0.8, style === 'round' ? 0.8 : 1.4, 0.5);
      nostril.position.set(sd * (style === 'round' ? 0.018 : 0.035), style === 'round' ? -0.006 : 0, style === 'round' ? 0.026 : 0.0);
      nostril.rotation.z = style === 'round' ? 0 : sd * 0.4;
      ng.add(nostril);
    });
    return ng;
  }
  [-1, 1].forEach((sd) => {
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.036, 9, 7), mat);
    lobe.scale.set(1, 0.9, 0.75);
    lobe.position.set(sd * 0.024, 0.008, 0);
    ng.add(lobe);
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 5), kitNostrilMat);
    nostril.scale.set(1.3, 0.8, 0.6);
    nostril.position.set(sd * 0.03, -0.004, 0.024);
    ng.add(nostril);
  });
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), mat);
  tip.scale.set(1.1, 0.8, 0.7);
  tip.position.set(0, -0.016, 0.004);
  ng.add(tip);
  const shine = new THREE.Mesh(new THREE.SphereGeometry(0.009, 5, 4), kitGlintMat);
  shine.position.set(-0.02, 0.03, 0.022);
  ng.add(shine);
  if (withLip) {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.04, 0.008), mat);
    lip.position.set(0, -0.05, 0.004);
    ng.add(lip);
  }
  return ng;
}

// Taps toelopende snuit (rond, naar voren), met omlijning
export function addSnout(group, rBack, rFront, len, mat, x, y, z, tilt = 0, outline = 0.02) {
  const geo = new THREE.CylinderGeometry(rFront, rBack, len, 12, 1);
  geo.rotateX(Math.PI / 2);
  const m = createOutlinedMesh(geo, mat, outline, false, false);
  m.position.set(x, y, z);
  m.rotation.x = tilt;
  group.add(m);
  return m;
}

// Oor op een scharniertje met lichte binnenkant
export function addEar(group, sd, x, y, z, r, len, mat, innerMat, splay = 0.9, flat = 0.5) {
  const pivot = new THREE.Group();
  pivot.position.set(sd * x, y, z);
  pivot.rotation.z = -sd * splay;
  pivot.userData.baseZ = pivot.rotation.z;
  const ear = createOutlinedMesh(new THREE.ConeGeometry(r, len, 7), mat, 0.012, false, false);
  ear.scale.set(1, 1, flat);
  bakeOutlineScale(ear); // lijn rondom even dik
  ear.position.y = len * 0.45;
  pivot.add(ear);
  if (innerMat) {
    const inner = new THREE.Mesh(new THREE.ConeGeometry(r * 0.66, len * 0.72, 7), innerMat);
    inner.scale.set(1, 1, flat * 0.6);
    inner.position.set(0, len * 0.42, r * flat * 0.45);
    pivot.add(inner);
  }
  group.add(pivot);
  return pivot;
}

// Oorvormen (breedte als fractie van w langs de lengte, s = 0 bij de aanzet, 1 bij de punt):
//  leaf  - hert, eland, koe: smal bij de aanzet, breed en rond in het midden, spits aan het eind
//  tri   - vos: brede aanzet, rechte zijden naar een scherpe punt
//  soft  - wasbeer: driehoekig met een ronde punt
//  round - kort en rond, als een halve cirkel (muis-achtig)
const EAR_PROFILES = {
  leaf: (s) => Math.pow(Math.sin(Math.PI * (0.16 + 0.84 * s)), 0.75),
  tri: (s) => Math.min(1, 0.8 + s * 1.5) * Math.pow(1 - s, 0.9),
  soft: (s) => Math.min(1, 0.85 + s * 0.6) * Math.pow(Math.max(0, 1 - s), 0.5),
  round: (s) => Math.pow(Math.max(0, Math.sin(Math.PI * (0.3 + 0.7 * s))), 0.55)
};
// Het oor is een holle schelp: de randen buigen naar voren, met een lichte binnenkant, zoals een echt oor.
// s0 > 0 geeft alleen het stuk vanaf s0 tot de punt (voor een gekleurde punt).
function leafEarGeo(w, len, flat, cup, prof = EAR_PROFILES.leaf, s0 = 0) {
  const pts = [];
  for (let i = 0; i <= 14; i++) {
    const s = s0 + (1 - s0) * (i / 14);
    pts.push(new THREE.Vector2(Math.max(w * prof(s), 0.0005), (s - s0) * len));
  }
  const g = new THREE.LatheGeometry(pts, 14);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    p.setZ(i, p.getZ(i) * flat + cup * (x * x) / w);
  }
  g.computeVertexNormals();
  return g;
}
export function addLeafEar(group, sd, x, y, z, w, len, mat, innerMat, splay = 0.9, opts = {}) {
  const pivot = new THREE.Group();
  pivot.position.set(sd * x, y, z);
  pivot.rotation.set(opts.back ?? -0.15, sd * (opts.turn ?? 0.35), -sd * splay, 'YXZ');
  pivot.userData.baseZ = pivot.rotation.z;
  const cup = opts.cup ?? 0.55;
  const prof = EAR_PROFILES[opts.shape || 'leaf'];
  pivot.add(createOutlinedMesh(smoothSeams(leafEarGeo(w, len, 0.32, cup, prof)), mat, 0.012, false, false));
  if (innerMat) {
    const k = opts.inner ?? 0.68;
    const inner = new THREE.Mesh(leafEarGeo(w * k, len * (k + 0.08), 0.12, cup, prof), innerMat);
    inner.position.set(0, len * (opts.innerLift ?? 0.1), w * 0.26);
    pivot.add(inner);
  }
  if (opts.tipMat) {
    // gekleurde punt (hert: donker randje; vos: zwarte punt): het bovenste stuk van het oor zelf, iets groter
    const s0 = 1 - (opts.tip ?? 0.24);
    const tip = new THREE.Mesh(leafEarGeo(w * 1.06, len * 1.01, 0.36, cup, prof, s0), opts.tipMat);
    tip.position.y = len * s0;
    pivot.add(tip);
  }
  group.add(pivot);
  return pivot;
}

// Rond oor (beer, wasbeer, bever, koe-achtig): bolletje met lichte binnenkant
export function addRoundEar(group, sd, x, y, z, r, mat, innerMat) {
  const pivot = new THREE.Group();
  pivot.position.set(sd * x, y, z);
  pivot.userData.baseZ = 0;
  const ear = createOutlinedMesh(new THREE.SphereGeometry(r, 9, 7), mat, 0.014, false, false);
  ear.scale.set(1, 1, 0.55);
  pivot.add(ear);
  if (innerMat) {
    const inner = new THREE.Mesh(new THREE.SphereGeometry(r * 0.62, 8, 6), innerMat);
    inner.scale.set(1, 1, 0.3);
    inner.position.z = r * 0.42;
    pivot.add(inner);
  }
  group.add(pivot);
  return pivot;
}

// Looppatroon: fase per poot (volgorde linksvoor, rechtsvoor, linksachter, rechtsachter)
// Inktlijn op een donkere vacht: de gewone warme lijn (#2a1810) is lichter dan zwarte vacht en tekent dan
// een bruine ring waar de kop voor het lijf langs gaat. Bij zwarte dieren dezelfde lijn, maar net zo donker
// als de vacht eronder, zodat hij als lijn leest en niet als rand.
export function darkInk(root, hex = 0x0d0908) {
  const mat = new THREE.MeshBasicMaterial({ color: hex, side: THREE.BackSide });
  root.traverse((o) => { if (o.isMesh && o.material === outlineMat) o.material = mat; });
}

// Liggen, per type dier (opts.style):
//  tuck   - hert, eland, koe: borstligging, voorpoten met de pols gevouwen en het onderbeen terug onder de borst
//  sphinx - beer: plat op de buik, voorpoten gestrekt naar voren (de kop kan erop rusten)
//  loaf   - vos, wasbeer, bever: opgerold als een broodje, voorpoten onder de borst gevouwen, compact
// De achterpoot vouwt bij alle dieren in een Z: dij naar voren langs de buik, onderbeen terug naar de hak op de
// grond, middenvoet weer naar voren onder het lijf. Elk gewricht buigt alleen de kant op die het in het echt kan.
function bellyHeight(parent, legs) {
  // onderkant van het grootste losse vlak in het lijf (de romp), in de ruimte van het lijf
  parent.updateMatrixWorld(true);
  let best = null;
  let bestV = 0;
  const pivots = new Set(legs.map((l) => l.pivot));
  parent.children.forEach((c) => {
    if (pivots.has(c)) return;
    const m = c.isMesh ? c : c.children && c.children[0] && c.children[0].isMesh ? c.children[0] : null;
    if (!m || !m.geometry) return;
    m.geometry.computeBoundingBox();
    const s = m.geometry.boundingBox.getSize(new THREE.Vector3()).multiply(c.scale);
    const v = s.x * s.y * s.z;
    if (v > bestV) { bestV = v; best = m; }
  });
  if (!best) return 0.3;
  const box = best.geometry.boundingBox.clone().applyMatrix4(best.matrixWorld);
  const inv = new THREE.Matrix4().copy(parent.matrixWorld).invert();
  const lowPt = new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2).applyMatrix4(inv);
  return lowPt.y;
}
export function lieDrop(legs, style = 'tuck') {
  const parent = legs[0].pivot.parent;
  const flat = Math.PI / 2 - 0.08;
  // hoe ver een voorpoot kan inzakken: de onderarm ligt dan schuin (gevouwen) of plat (sfinx) vooruit
  const fMax = style === 'sphinx' ? 1.45 : 1.15;
  const frontMin = (l) => (l.seg ? l.seg.T * Math.cos(l.seg.a1) + l.seg.G * Math.cos(fMax) : 0.38 * (l.upperLen ?? 0.3)) + (l.rKnee ?? 0.05);
  const fronts = legs.filter((l, i) => l.front ?? i < 2);
  const D = Math.max(0, Math.min(bellyHeight(parent, legs) - 0.01, ...fronts.map((l) => (l.hipY ?? 0.5) - frontMin(l))));
  legs.forEach((l, i) => {
    const front = l.front ?? i < 2;
    const s = l.seg;
    const h = (l.hipY ?? 0.5) - D;
    const rk = l.rKnee ?? 0.05;
    l.lieP = 0;
    l.lieS = 0;
    l.lieE = 0;
    if (!s) {
      // eenvoudige poot in twee delen: bovenbeen schuin, onderbeen plat op de grond
      const th = Math.acos(THREE.MathUtils.clamp((h - rk) / (l.upperLen ?? 0.3), -1, 1));
      if (!front) { l.lieP = th; l.lieK = -flat - th; } // hak naar achteren, voet naar voren
      else if (style === 'sphinx') { l.lieP = -th; l.lieK = -flat + th; } // gestrekt naar voren
      else { l.lieP = -th * 0.8; l.lieK = flat + th * 0.8; }
      return;
    }
    if (front) {
      // bovenarm blijft, de elleboog buigt de onderarm naar voren-omlaag tot de pols op de grond staat;
      // gevouwen: middenvoet terug onder de borst; sfinx: middenvoet plat vooruit
      const f = -Math.acos(THREE.MathUtils.clamp((h - rk - s.T * Math.cos(s.a1)) / s.G, -1, 1));
      l.lieE = f - s.a2;
      const cAbs = style === 'sphinx' ? -flat : flat;
      l.lieK = cAbs - f - (s.a3 - s.a2);
      return;
    }
    // achterpoot in een Z: onderbeen bijna plat naar achteren op de grond, dij vanuit de heup naar voren-omlaag
    const g = 1.3;
    const tAbs = -Math.acos(THREE.MathUtils.clamp((h - rk - s.G * Math.cos(g)) / s.T, -1, 1));
    l.lieP = tAbs - s.a1;
    l.lieS = g - s.a2 - l.lieP;
    l.lieK = -flat - g - (s.a3 - s.a2);
  });
  return D;
}
export function foldLegs(legs, k) {
  if (k <= 0) return;
  legs.forEach((l) => {
    if (l.lieP === undefined) return;
    l.pivot.rotation.x += (l.lieP - l.pivot.rotation.x) * k;
    l.knee.rotation.x += (l.lieK - l.knee.rotation.x) * k;
    if (l.stifle) l.stifle.rotation.x += ((l.lieS || 0) - l.stifle.rotation.x) * k;
    if (l.elbow) l.elbow.rotation.x += ((l.lieE || 0) - l.elbow.rotation.x) * k;
  });
}
// Knie van de achterpoot buigt mee met de hak (bij het optillen buigen ze samen)
// Bij het optillen buigen de gewrichten samen: achter knie en hak, voor elleboog en pols
export function syncStifles(legs) {
  legs.forEach((l) => {
    if (l.stifle) l.stifle.rotation.x = -l.knee.rotation.x * 0.6;
    if (l.elbow) l.elbow.rotation.x = -l.knee.rotation.x * 0.45;
  });
}

// Looppatronen. Fase per poot in de volgorde [linksvoor, rechtsvoor, linksachter, rechtsachter]; een poot met
// een hogere fase zet eerder neer (tijdstip = 1 - fase).
//  walk   - stap in vier tellen zoals bij alle viervoeters: linksachter, linksvoor, rechtsachter, rechtsvoor
//  trot   - draf: diagonale paren tegelijk (vos onderweg, eland op de vlucht)
//  gallop - galop: achterpoten kort na elkaar, dan de voorpoten, dan even zweven (beer, vos)
//  canter - handgalop in drie tellen (koe): een achterpoot, dan het diagonale paar, dan de leidende voorpoot
//  bound  - sprongen: beide achterpoten samen, dan beide voorpoten samen (wasbeer, bever)
export const GAITS = {
  walk: [0.75, 0.25, 0, 0.5],
  trot: [0, 0.5, 0.5, 0],
  gallop: [0.6, 0.5, 0, 0.9],
  canter: [0.67, 0.34, 0, 0.67],
  bound: [0.55, 0.5, 0, 0.95]
};
export const GALLOP_PHASES = GAITS.gallop;

export function setLegPhases(legs, phases) {
  legs.forEach((l, k) => {
    l.phase = phases[k];
    l.sign = k === 0 || k === 3 ? 1 : -1;
  });
}

// Taps toelopende buis langs een kromme (voor pluimstaarten): pts = punten van de kromme,
// rFn(t) = straal (t 0..1 van begin tot punt), colorFn(t, color) = kleur per ring (vertex-kleuren)
export function taperTube(pts, rFn, colorFn, segs = 24, radial = 12) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const geo = new THREE.TubeGeometry(curve, segs, 1, radial, false);
  const pos = geo.attributes.position;
  const colors = [];
  const c = new THREE.Color();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPointAt(t);
    const r = rFn(t);
    colorFn(t, c);
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      pos.setXYZ(k, p.x + (pos.getX(k) - p.x) * r, p.y + (pos.getY(k) - p.y) * r, p.z + (pos.getZ(k) - p.z) * r);
      colors.push(c.r, c.g, c.b);
    }
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return smoothSeams(geo);
}

// Pluimstaart uit een vorm: een taps toelopende buis die aan beide uiteinden rond dichtloopt, met een
// kleurverloop (bijv. ringen of een witte punt). flat < 1 maakt hem platter (eekhoorn).
export function addFluffyTail(group, pts, rFn, hexAt, outline = 0.016, flat = 1) {
  const g = new THREE.Group();
  g.scale.x = flat;
  group.add(g);
  const tmp = new THREE.Color();
  const closed = (t) => rFn(t) * Math.sqrt(Math.min(1, t / 0.06)) * Math.sqrt(Math.min(1, (1 - t) / 0.1));
  const tail = createOutlinedMesh(taperTube(pts, closed, (t, c) => c.copy(tmp.set(hexAt(t))), 40, 16), kitVertexMat, outline, false, false);
  g.add(tail);
  return g;
}

// Textuur voor een vorm uit makeBodyGeo (met keepUV): colorAt(x, y, z, color) wordt per pixel uitgerekend in
// dezelfde eenheidsbol-richting als bij de vorm, zodat kleurgrenzen (vlekken, snuit) scherp zijn.
export function bakeBodyTexture(colorAt, W = 256, H = 128, polesUp = false) {
  const data = new Uint8Array(W * H * 4);
  const c = new THREE.Color();
  for (let py = 0; py < H; py++) {
    const theta = ((py + 0.5) / H) * Math.PI;
    for (let px = 0; px < W; px++) {
      const phi = ((px + 0.5) / W) * Math.PI * 2;
      const ox = -Math.cos(phi) * Math.sin(theta);
      const oy = Math.cos(theta);
      const oz = Math.sin(phi) * Math.sin(theta);
      if (polesUp) colorAt(ox, oy, oz, c);
      else colorAt(ox, -oz, oy, c);
      const j = ((H - 1 - py) * W + px) * 4;
      data[j] = Math.round(c.r * 255);
      data[j + 1] = Math.round(c.g * 255);
      data[j + 2] = Math.round(c.b * 255);
      data[j + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, W, H);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
