// =========================================================
// PINEWOOD TOWN HALL (herziening december 2026, gekozen combinatie 3: courthouse SB op het gazon; zie CLAUDE.md)
// Een county courthouse van lichte steen midden op het gazon van Town Hall Square. Aan beide lange kanten een gelijke
// gevel: een middenpaviljoen met vier zuilen, hoofdgestel met PINEWOOD TOWN HALL, fronton met klok en een trap; aan
// de kant van Main Street ook een hellingbaan. Twee vleugels van 2 lagen op een stenen sokkel, kroonlijst en attiek,
// in het midden een trommel met lisenen en een koperen koepel met lantaarn (~16 m).
// Werkmaat (core/scale.js): begane grond 4,0 m, verdieping 3,4 m, ramen 1,8 m, deur 2,5 m.
// Bouwen zoals downtown-kit.js: voorgevel naar +z, oorsprong midden onder de voorgevel, het pand loopt naar -z.
// =========================================================
import * as THREE from 'three';
import { createOutlinedMesh, makeToonMat } from '../core/scene-setup.js';
import { tagMap } from '../core/map-tags.js';
import { declareScale, BUILDING_KINDS } from '../core/scale.js';
import { getShopSignTexture } from './town-center.js';
import { box, cyl, texturedBlock, windowUnit, door, cornice, copperMat, goldMat, ironMat } from './downtown-kit.js';
import { markDynamic } from '../core/static.js';
import { townClockHands, clockFaceMat, clockHandMat } from './town-kit.js';

const SIGN_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };
const W = BUILDING_KINDS.work;
const LIME = 0xe9dfcc;
const LIME_D = 0xd3c6ab;
const WHITE = 0xf8f4ea;
const limeMat = makeToonMat(LIME);
const limeDarkMat = makeToonMat(LIME_D);
const whiteMat = makeToonMat(WHITE);
const plinthMat = makeToonMat(0xbdb09a);
const doorMat = makeToonMat(0x5a3324);
const WIN_H = 1.8;

// Klok met wijzers die de tijd van het spel volgen (townClockHands)
function clockFace(g, x, y, z, r, yaw = 0) {
  const hold = new THREE.Group();
  hold.position.set(x, y, z);
  hold.rotation.y = yaw;
  g.add(hold);
  const face = new THREE.Mesh(new THREE.CircleGeometry(r, 20), clockFaceMat);
  face.position.z = 0.02;
  hold.add(face);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r + 0.03, 0.06, 6, 24), clockHandMat);
  rim.position.z = 0.04;
  hold.add(rim);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const tick = new THREE.Mesh(new THREE.BoxGeometry(k % 3 === 0 ? 0.08 : 0.05, k % 3 === 0 ? 0.2 : 0.12, 0.02), clockHandMat);
    tick.position.set(Math.sin(a) * r * 0.8, Math.cos(a) * r * 0.8, 0.05);
    tick.rotation.z = -a;
    hold.add(tick);
  }
  const hand = (len, thick, dz) => {
    const p = new THREE.Group();
    p.position.z = dz;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(thick, len, 0.03), clockHandMat);
    bar.position.y = len / 2 - 0.06;
    p.add(bar);
    hold.add(p);
    return p;
  };
  const hour = hand(r * 0.5, 0.09, 0.07);
  const minute = hand(r * 0.75, 0.06, 0.08);
  const hub = new THREE.Mesh(new THREE.CircleGeometry(0.07, 10), clockHandMat);
  hub.position.z = 0.1;
  hold.add(hub);
  townClockHands.push({ hour, minute });
  markDynamic(hour, minute);
}

export const HALL = { w: 24, d: 7.0, plinth: 0.9, portico: 1.8, steps: 1.2 };

// gevel met paviljoen, zuilen, hoofdgestel, fronton en trap; hold staat op de gevel (z = 0 naar buiten)
function portico(hold, E, { ramp = 0 } = {}) {
  const P = HALL.plinth;
  const pd = HALL.portico;
  const pw = 8.6;
  // vloer van de portiek op sokkelhoogte en de trap ervoor
  box(hold, pw, P, pd, plinthMat, 0, P / 2, pd / 2);
  const n = 4;
  const sd = HALL.steps / n;
  for (let k = 0; k < n; k++) {
    const h = P * (n - k) / (n + 1);
    box(hold, pw - 1.2, h, sd, limeDarkMat, 0, h / 2, pd + sd * (k + 0.5), 0.01);
  }
  // zuilen (vier, het midden open) met basement en kapiteel
  const top = E - 0.9;
  [-3.4, -1.6, 1.6, 3.4].forEach((x) => {
    box(hold, 0.7, 0.2, 0.7, whiteMat, x, P + 0.1, pd - 0.5, 0.01);
    cyl(hold, 0.28, 0.33, top - P - 0.5, 12, whiteMat, x, P + 0.2 + (top - P - 0.5) / 2, pd - 0.5);
    box(hold, 0.78, 0.3, 0.78, whiteMat, x, top - 0.15, pd - 0.5, 0.01);
  });
  // hoofdgestel met de naam, fronton met klok
  box(hold, pw + 0.4, 0.95, pd + 0.2, limeMat, 0, E - 0.45, pd / 2);
  const nm = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 0.5), new THREE.MeshBasicMaterial({ map: getShopSignTexture({ label: 'PINEWOOD TOWN HALL', bg: 'rgba(0,0,0,0)', fg: '#4a3620', aspect: 6.6 / 0.5 }), transparent: true, ...SIGN_OPTS }));
  nm.position.set(0, E - 0.45, pd + 0.111);
  hold.add(nm);
  box(hold, pw + 0.7, 0.22, pd + 0.45, whiteMat, 0, E + 0.11, pd / 2 + 0.05);
  const s = new THREE.Shape();
  s.moveTo(-pw / 2 - 0.35, 0);
  s.lineTo(0, 1.9);
  s.lineTo(pw / 2 + 0.35, 0);
  s.closePath();
  const ped = createOutlinedMesh(new THREE.ExtrudeGeometry(s, { depth: pd + 0.4, bevelEnabled: false }), limeMat, 0.03, false);
  ped.position.set(0, E + 0.22, -0.2);
  hold.add(ped);
  clockFace(hold, 0, E + 0.9, pd + 0.22, 0.5);
  // entree: dubbele deur met bovenlicht in de gevel achter de zuilen, raam erboven
  door(hold, -0.6, P, 0.02, 1.1, W.door[0], doorMat, { glass: false });
  door(hold, 0.6, P, 0.02, 1.1, W.door[0], doorMat, { glass: false, transom: true });
  windowUnit(hold, 0, P + W.ground + W.sill + WIN_H / 2, 0.02, 1.1, WIN_H, { frame: WHITE });
  // hellingbaan (Main Street): langs de gevel van de portiek naar rechts, met een leuning
  if (ramp) {
    const len = 8.0;
    const rw = 1.4;
    const ang = Math.atan2(P, len);
    const r = createOutlinedMesh(new THREE.BoxGeometry(len, 0.18, rw), limeDarkMat, 0.015, false);
    r.position.set(pw / 2 + len / 2, P / 2, pd - rw / 2);
    r.rotation.z = -ang;
    hold.add(r);
    const rail = createOutlinedMesh(new THREE.BoxGeometry(len, 0.05, 0.05), ironMat, 0.005, false);
    rail.position.set(pw / 2 + len / 2, P / 2 + 0.95, pd + 0.02);
    rail.rotation.z = -ang;
    hold.add(rail);
    for (let k = 0; k <= 4; k++) {
      const x = pw / 2 + 0.2 + ((len - 0.4) * k) / 4;
      const y0 = P * (1 - (x - pw / 2) / len);
      box(hold, 0.05, 0.95, 0.05, ironMat, x, y0 + 0.47, pd + 0.02, 0.004);
    }
  }
}

export function buildCourthouse() {
  const g = new THREE.Group();
  const { w, d, plinth: P } = HALL;
  const E = P + W.ground + W.floor; // goot (8,3 m)
  texturedBlock(g, 'stone', LIME, w, E, d, 0, 0, -d / 2, ['front', 'back', 'left', 'right']);
  box(g, w + 0.12, P, d + 0.12, plinthMat, 0, P / 2, -d / 2);
  box(g, w + 0.16, 0.16, d + 0.16, limeDarkMat, 0, P + W.ground - 0.1, -d / 2); // band tussen de lagen
  // gevels aan beide lange kanten (voor = meer, achter = Main Street)
  [0, 1].forEach((back) => {
    const hold = new THREE.Group();
    if (back) { hold.position.z = -d; hold.rotation.y = Math.PI; }
    g.add(hold);
    // lisenen op de hoeken en naast het paviljoen
    [-w / 2 + 0.3, -4.6, 4.6, w / 2 - 0.3].forEach((x) => box(hold, 0.6, E - P, 0.14, limeDarkMat, x, P + (E - P) / 2, 0.06));
    [5.9, 7.95, 10.0].forEach((ax) => [-1, 1].forEach((s) => {
      const x = s * ax;
      windowUnit(hold, x, P + W.sill + WIN_H / 2, 0.0, 1.1, WIN_H, { frame: WHITE });
      box(hold, 1.6, 0.24, 0.14, limeDarkMat, x, P + W.sill + WIN_H + 0.3, 0.07);
      windowUnit(hold, x, P + W.ground + W.sill + WIN_H / 2 - 0.3, 0.0, 1.1, WIN_H - 0.2, { frame: WHITE });
    }));
    portico(hold, E, { ramp: back });
  });
  // kopse kanten: twee ramen per laag
  [-1, 1].forEach((s) => {
    const hold = new THREE.Group();
    hold.position.set(s * w / 2, 0, -d / 2);
    hold.rotation.y = s * Math.PI / 2;
    g.add(hold);
    [-1.6, 1.6].forEach((x) => {
      windowUnit(hold, x, P + W.sill + WIN_H / 2, 0.02, 1.1, WIN_H, { frame: WHITE });
      windowUnit(hold, x, P + W.ground + W.sill + WIN_H / 2 - 0.3, 0.02, 1.1, WIN_H - 0.2, { frame: WHITE });
    });
  });
  // kroonlijst rondom, attiek en plat dak
  const cg = new THREE.Group();
  g.add(cg);
  cornice(cg, w, E + 0.45, 0.0, LIME, { depth: 0.55, h: 0.4, consoles: true });
  const cb = new THREE.Group();
  cb.position.z = -d;
  cb.rotation.y = Math.PI;
  g.add(cb);
  cornice(cb, w, E + 0.45, 0.0, LIME, { depth: 0.55, h: 0.4, consoles: true });
  box(g, w + 0.1, 0.45, d + 0.1, limeMat, 0, E + 0.22, -d / 2);
  box(g, w - 0.2, 0.65, d - 0.2, limeMat, 0, E + 0.45 + 0.32, -d / 2);
  box(g, w, 0.12, d, whiteMat, 0, E + 1.16, -d / 2);
  // trommel met lisenen en ramen, koperen koepel, lantaarn met gouden bol
  const R = 2.9;
  const y0 = E + 1.2;
  const dh = 2.1;
  cyl(g, R, R, dh, 20, limeMat, 0, y0 + dh / 2, -d / 2);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    const pil = box(g, 0.32, dh - 0.3, 0.18, whiteMat, Math.sin(a) * (R + 0.05), y0 + dh / 2, -d / 2 + Math.cos(a) * (R + 0.05), 0.006);
    pil.rotation.y = a;
    const b = a + Math.PI / 10;
    const win = box(g, 0.55, 1.0, 0.08, makeToonMat(0x9fc8d9), Math.sin(b) * (R + 0.01), y0 + dh / 2, -d / 2 + Math.cos(b) * (R + 0.01), 0.006);
    win.rotation.y = b;
  }
  cyl(g, R + 0.2, R + 0.2, 0.22, 20, whiteMat, 0, y0 + dh + 0.11, -d / 2);
  const dome = createOutlinedMesh(new THREE.SphereGeometry(R + 0.05, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), copperMat, 0.04, false);
  dome.scale.set(1, 0.9, 1);
  dome.position.set(0, y0 + dh + 0.22, -d / 2);
  g.add(dome);
  const ly = y0 + dh + 0.22 + (R + 0.05) * 0.9;
  cyl(g, 0.55, 0.6, 1.0, 8, whiteMat, 0, ly + 0.45, -d / 2);
  const cap = createOutlinedMesh(new THREE.ConeGeometry(0.7, 0.7, 8), copperMat, 0.015, false);
  cap.position.set(0, ly + 1.3, -d / 2);
  g.add(cap);
  const ball = createOutlinedMesh(new THREE.SphereGeometry(0.16, 8, 6), goldMat, 0.01, false);
  ball.position.set(0, ly + 1.8, -d / 2);
  g.add(ball);
  g.userData.height = ly + 1.95;
  declareScale(g, { kind: 'work', floors: 2, door: W.door[0], doorW: 2.2, window: WIN_H, ground: W.ground, floor: W.floor });
  return tagMap(g, 'civic');
}
