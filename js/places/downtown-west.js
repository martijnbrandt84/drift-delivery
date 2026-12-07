// =========================================================
// DE WESTKANT (herziening december 2026, gekozen MP1; zie CLAUDE.md, Downtown): Main Street loopt door tot de
// rivier. Mill Plaza voelt als het laatste stuk ervan, met aan beide kanten winkelpanden (downtown-shops.js).
//   - MILL LOFTS aan de meerweg: fabrieksbaksteen, stalen loftramen onder segmentbogen; de uiteinden 2 lagen, het
//     midden 3 (afgesproken uitzondering: loftramen 2,0 m, hoge fabrieksvloer)
//   - PINEWOOD BREWING in de rij aan de zuidkant van het plein: een voorhuis van 2 lagen in de lijn van de winkels
//     (drie grote glazen deuren, de naam op een band, boogramen), daarachter de hal met zadeldak, ketels aan de
//     rivierkant en de hoge schoorsteen als herkenningspunt
// Bouwen zoals downtown-kit.js: voorgevel naar +z, oorsprong midden onder de voorgevel.
// =========================================================
import * as THREE from 'three';
import { createOutlinedMesh, makeToonMat, addFrameOutline } from '../core/scene-setup.js';
import { tagMap } from '../core/map-tags.js';
import { declareScale } from '../core/scale.js';
import { houseWindows, warmWindowMat } from './town-kit.js';
import { getShopSignTexture } from './town-center.js';
import { CREAM, box, cyl, texturedBlock, door, cornice, archWindow, roofGreyMat, copperMat, ironMat, backFacade } from './downtown-kit.js';

const SIGN_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };
const darkStoneMat = makeToonMat(0x8d8379);
const stoneMat = makeToonMat(0xcdbb9c);
const steelMat = makeToonMat(0x2a2e32);
const lead = makeToonMat(0x2a2a2a);
const steelTankMat = makeToonMat(0xc9cdd0);

function sign(g, text, x, y, z, w, h, bg, fg) {
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: getShopSignTexture({ label: text, bg, fg, aspect: w / h }), ...SIGN_OPTS }));
  p.position.set(x, y, z);
  g.add(p);
  return p;
}
// stalen loftraam (vier bij drie ruitjes) onder een segmentboog van rollagen
function loftWindow(g, x, y, z, ww, hh, archMat) {
  box(g, ww + 0.3, hh + 0.3, 0.06, makeToonMat(0x5a2a1a), x, y, z + 0.03, 0.008);
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(ww, hh), warmWindowMat);
  gl.position.set(x, y, z + 0.07);
  addFrameOutline(gl);
  g.add(gl);
  houseWindows.push({ mesh: gl, timer: Math.random() * 10 });
  for (let k = 1; k < 4; k++) box(g, 0.04, hh, 0.03, lead, x - ww / 2 + (ww * k) / 4, y, z + 0.09, 0.003);
  for (let k = 1; k < 3; k++) box(g, ww, 0.04, 0.03, lead, x, y - hh / 2 + (hh * k) / 3, z + 0.09, 0.003);
  box(g, ww + 0.4, 0.12, 0.2, stoneMat, x, y - hh / 2 - 0.16, z + 0.1, 0.006);
  // segmentboog: een vlakke boog van rollagen (ringsegment) boven het raam
  const half = ww / 2 + 0.25;
  const R = half * 1.6;
  const a = Math.asin(half / R);
  const yc = y + hh / 2 + 0.12 - R * Math.cos(a);
  const sh = new THREE.Shape();
  sh.absarc(0, 0, R + 0.32, Math.PI / 2 + a, Math.PI / 2 - a, true);
  sh.absarc(0, 0, R, Math.PI / 2 - a, Math.PI / 2 + a, false);
  sh.closePath();
  const arch = createOutlinedMesh(new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false, curveSegments: 8 }), archMat, 0.008, false);
  arch.position.set(x, yc, z);
  g.add(arch);
}

// ---------------------------------------------------------
// MILL LOFTS: drie delen naast elkaar (2, 3, 2 lagen), de naam op het hoge middendeel, gemetselde kroonlijst
// ---------------------------------------------------------
export function buildMillLofts({ w = 18, d = 7, sides = [] }) {
  const g = new THREE.Group();
  const brick = 0x7a3a28;
  const fh = 3.3;
  const BASE = 1.2; // stenen voet: begane grond 1,2 + 3,3 = 4,5 m (hoge fabrieksvloer)
  const archMat = makeToonMat(new THREE.Color(brick).offsetHSL(0, 0, -0.07).getHex());
  const bm = makeToonMat(new THREE.Color(brick).offsetHSL(0, 0, -0.05).getHex());
  const parts = [{ w: w * 0.3, floors: 2 }, { w: w * 0.4, floors: 3 }, { w: w * 0.3, floors: 2 }];
  let x0 = -w / 2;
  let maxH = 0;
  parts.forEach((p, i) => {
    const cx = x0 + p.w / 2;
    const H = BASE + p.floors * fh;
    maxH = Math.max(maxH, H);
    const sd = ['front', 'back'];
    if (i === 0 && sides.includes('left')) sd.push('left');
    if (i === 2 && sides.includes('right')) sd.push('right');
    if (i === 1) sd.push('left', 'right'); // het hoge midden: de zijmuren boven de uiteinden
    texturedBlock(g, 'brick', brick, p.w, H, d, cx, 0, -d / 2, sd);
    box(g, p.w + 0.08, BASE, d + 0.08, darkStoneMat, cx, BASE / 2, -d / 2);
    const n = Math.max(1, Math.round(p.w / 3.4));
    [0, 1].forEach((back) => {
      const hold = new THREE.Group();
      if (back) { hold.position.z = -d; hold.rotation.y = Math.PI; }
      g.add(hold);
      for (let f = 0; f < p.floors; f++) for (let k = 0; k < n; k++) {
        const lx = (back ? -1 : 1) * (x0 + (p.w * (k + 0.5)) / n);
        if (!back && f === 0 && i === 1 && k === Math.floor(n / 2)) continue; // entree
        loftWindow(hold, lx, BASE + f * fh + 1.6, 0.0, Math.min(2.2, p.w / n - 1.0), 2.0, archMat);
      }
    });
    box(g, p.w + 0.2, 0.25, d + 0.2, bm, cx, H + 0.12, -d / 2, 0.012);
    box(g, p.w + 0.4, 0.2, d + 0.4, bm, cx, H + 0.35, -d / 2, 0.012);
    if (i === 1) {
      const ex = cx;
      door(g, ex, 0, 0.02, 1.6, 2.7, steelMat, { transom: true });
      box(g, 2.6, 0.14, 1.1, steelMat, ex, 3.15, 0.55, 0.01);
      sign(g, 'MILL LOFTS', cx, H - 0.55, 0.03, Math.min(p.w - 1.2, 6.5), 0.7, '#5a2a1a', '#f7ead9');
    }
    x0 += p.w;
  });
  // zijgevels van de uiteinden: loftramen
  sides.forEach((s) => {
    const hold = new THREE.Group();
    hold.position.set(s === 'left' ? -w / 2 : w / 2, 0, -d / 2);
    hold.rotation.y = s === 'left' ? -Math.PI / 2 : Math.PI / 2;
    g.add(hold);
    for (let f = 0; f < 2; f++) [-1, 1].forEach((k) => loftWindow(hold, k * d * 0.22, BASE + f * fh + 1.6, 0.02, 1.4, 2.0, archMat));
  });
  g.userData.height = maxH + 0.45;
  g.userData.look = { h: +(maxH + 0.45).toFixed(1), wall: brick, top: 'lofts' };
  declareScale(g, { kind: 'work', floors: 3, door: 2.7, doorW: 1.6, window: 2.0, ground: BASE + fh, floor: fh, exception: { window: 'loftramen', ground: 'hoge fabrieksvloer' } });
  return tagMap(g, 'home');
}

// ---------------------------------------------------------
// PINEWOOD BREWING: voorhuis (2 lagen, 7,4 m) met drie glazen deuren, naamband en boogramen; erachter de hal met
// zadeldak (nok van voor naar achter), ketels opzij en de schoorsteen (~17 m) achter in de hal.
//   w, d   breedte en diepte van het hele pand; tanks: 'left' of 'right' (de kant van de rivier)
// ---------------------------------------------------------
export function buildTaproom({ w = 11, d = 16, tanks = 'left' }) {
  const g = new THREE.Group();
  const brick = 0x9a4430;
  const hallBrick = 0x7a3a28;
  const fd = 6.0; // diepte van het voorhuis
  const FH = 7.4;
  // voorhuis
  texturedBlock(g, 'brick', brick, w, FH, fd, 0, 0, -fd / 2, ['front', 'left', 'right']);
  box(g, w + 0.06, 0.5, 0.14, stoneMat, 0, 0.25, 0.06);
  const n = 2;
  const bw = (w - 1.0) / n;
  const DH = 3.6; // glazen poort (maatstaf hal)
  const dw = Math.min(4.2, bw - 0.5);
  for (let k = 0; k < n; k++) {
    const x = -w / 2 + 0.5 + bw * (k + 0.5);
    // glazen sectiedeur in een stalen kozijn: 's zomers gaat hij open naar het terras
    box(g, dw + 0.2, DH + 0.1, 0.12, steelMat, x, (DH + 0.1) / 2, 0.08);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(dw, DH - 0.1), warmWindowMat);
    gl.position.set(x, DH / 2, 0.15);
    addFrameOutline(gl);
    g.add(gl);
    houseWindows.push({ mesh: gl, timer: 2 + k });
    for (let r = 1; r < 4; r++) box(g, dw, 0.06, 0.04, steelMat, x, 0.05 + ((DH - 0.1) * r) / 4, 0.17, 0.004);
    for (let c = 1; c < 3; c++) box(g, 0.05, DH - 0.1, 0.04, steelMat, x - dw / 2 + (dw * c) / 3, DH / 2, 0.17, 0.004);
  }
  // naamband en boogramen erboven
  box(g, w - 1.2, 0.8, 0.14, makeToonMat(0x2a2a2a), 0, 4.3, 0.07);
  sign(g, 'PINEWOOD BREWING', 0, 4.3, 0.15, w - 2.2, 0.56, '#2a2a2a', '#e8c27a');
  for (let k = 0; k < 4; k++) archWindow(g, -w / 2 + 1.4 + ((w - 2.8) * k) / 3, 5.1, 0.02, 1.3, 1.8, { frame: CREAM });
  cornice(g, w, FH + 0.4, 0.0, CREAM, { depth: 0.45, h: 0.35, consoles: false });
  box(g, w, 0.4, fd, makeToonMat(brick), 0, FH + 0.2, -fd / 2);
  // hal met zadeldak (gevel naar voren), boogramen opzij
  const hd = d - fd;
  const hw = w - 1.0;
  const eave = 7.7;
  const rise = 3.0;
  texturedBlock(g, 'brick', hallBrick, hw, eave, hd, 0, 0, -fd - hd / 2, ['left', 'right', 'back']);
  const gs = new THREE.Shape();
  gs.moveTo(-hw / 2, 0);
  gs.lineTo(0, rise);
  gs.lineTo(hw / 2, 0);
  gs.closePath();
  const gable = createOutlinedMesh(new THREE.ExtrudeGeometry(gs, { depth: hd, bevelEnabled: false }), makeToonMat(hallBrick), 0.03, false);
  gable.position.set(0, eave, -d);
  g.add(gable);
  const rs = new THREE.Shape();
  rs.moveTo(-hw / 2 - 0.35, -0.2);
  rs.lineTo(0, rise + 0.25);
  rs.lineTo(hw / 2 + 0.35, -0.2);
  rs.lineTo(hw / 2 + 0.15, -0.2);
  rs.lineTo(0, rise + 0.02);
  rs.lineTo(-hw / 2 - 0.15, -0.2);
  rs.closePath();
  const roof = createOutlinedMesh(new THREE.ExtrudeGeometry(rs, { depth: hd + 0.4, bevelEnabled: false }), roofGreyMat, 0.04, false);
  roof.position.set(0, eave, -d - 0.2);
  g.add(roof);
  // ronde ventilatiekap op de nok
  cyl(g, 0.5, 0.6, 0.8, 8, roofGreyMat, 0, eave + rise + 0.4, -fd - hd / 2);
  [-1, 1].forEach((s) => {
    const hold = new THREE.Group();
    hold.position.set(s * hw / 2, 0, -fd - hd / 2);
    hold.rotation.y = s * Math.PI / 2;
    g.add(hold);
    const m = Math.max(2, Math.round(hd / 3));
    for (let k = 0; k < m; k++) archWindow(hold, -hd / 2 + (hd * (k + 0.5)) / m, 2.0, 0.02, 1.3, 3.4, { frame: CREAM });
  });
  // ketels aan de rivierkant: drie roestvrijstalen gistingstanks op poten
  const ts = tanks === 'left' ? -1 : 1;
  for (let k = 0; k < 3; k++) {
    const tx = ts * (w / 2 + 1.1);
    const tz = -fd - 1.6 - k * 2.6;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => box(g, 0.1, 1.2, 0.1, ironMat, tx + a * 0.55, 0.6, tz + b * 0.55, 0.006));
    cyl(g, 0.9, 0.9, 3.6, 12, steelTankMat, tx, 3.0, tz);
    const top = createOutlinedMesh(new THREE.SphereGeometry(0.9, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), steelTankMat, 0.015, false);
    top.position.set(tx, 4.8, tz);
    g.add(top);
    const cone = createOutlinedMesh(new THREE.ConeGeometry(0.9, 0.6, 12), steelTankMat, 0.015, false);
    cone.rotation.x = Math.PI;
    cone.position.set(tx, 0.95, tz);
    g.add(cone);
  }
  // een koperen brouwketel in de hal, zichtbaar door de middelste deur (koepel steekt boven de deur uit)
  cyl(g, 1.0, 1.0, 1.8, 12, copperMat, 0, 0.9, -1.6);
  const dome = createOutlinedMesh(new THREE.SphereGeometry(1.0, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), copperMat, 0.015, false);
  dome.position.set(0, 1.8, -1.6);
  g.add(dome);
  // schoorsteen achter in de hal, aan de kant van de straat
  const cx = -ts * (hw / 2 - 1.0);
  const cz = -d + 1.2;
  texturedBlock(g, 'brick', 0x8a3a24, 1.6, 17, 1.6, cx, 0, cz, ['front', 'left', 'right', 'back']);
  box(g, 2.0, 0.5, 2.0, makeToonMat(0x5a2a1a), cx, 17.2, cz);
  box(g, 1.8, 0.25, 1.8, makeToonMat(0x8a3a24), cx, 16.2, cz);
  g.userData.height = 17.5;
  g.userData.look = { h: FH, wall: brick, top: 'brewery' };
  g.userData.addBack = () => backFacade(g, { w: hw, d, rows: [1.6, 5.0] });
  declareScale(g, { kind: 'hall', door: DH, doorW: dw, window: 3.4 });
  return tagMap(g, 'industry');
}
