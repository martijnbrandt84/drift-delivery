// =========================================================
// DE WESTKANT (herziening december 2026, gekozen MP1; zie CLAUDE.md, Downtown): Main Street loopt door tot de
// rivier. Mill Plaza voelt als het laatste stuk ervan, met aan beide kanten winkelpanden (downtown-shops.js).
//   - MILL LOFTS aan de meerweg: fabrieksbaksteen, stalen loftramen onder segmentbogen; de uiteinden 2 lagen, het
//     midden 3 (afgesproken uitzondering: loftramen 2,0 m, hoge fabrieksvloer)
//   - THE KNITTING MILL (gekozen G1) in de rij aan de zuidkant van het plein: een oude breifabriek van 2 lagen met
//     kantoren, loftramen en een houten watertoren op het dak als herkenningspunt
// Bouwen zoals downtown-kit.js: voorgevel naar +z, oorsprong midden onder de voorgevel.
// =========================================================
import * as THREE from 'three';
import { createOutlinedMesh, makeToonMat, addFrameOutline } from '../core/scene-setup.js';
import { tagMap } from '../core/map-tags.js';
import { declareScale } from '../core/scale.js';
import { houseWindows, warmWindowMat } from './town-kit.js';
import { getShopSignTexture } from './town-center.js';
import { shopFront } from './downtown-shops.js';
import { CREAM, box, cyl, texturedBlock, door, cornice, archWindow, roofGreyMat, copperMat, ironMat, backFacade } from './downtown-kit.js';
import { dressRoof, roofSeed } from './roof-kit.js';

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
    dressRoof(g, { x0: cx - p.w / 2 + 0.4, x1: cx + p.w / 2 - 0.4, z0: -0.5, z1: -d + 0.4, y: H + 0.45, kind: 'old', seed: roofSeed('lofts', w, d, i), wallHex: brick });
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
// THE KNITTING MILL (gekozen G1, ronde 5): een oude breifabriek van 2 lagen, nu kantoren (geen terras). Rode baksteen, beneden per travee een stalen pui (kantoren achter glas), boven een rij gelijke stalen
// loftramen onder segmentbogen, een gemetselde kroonlijst en op het dak een houten watertoren (het herkenningspunt
// van de westkant, in plaats van de oude schoorsteen). Plat dak, geen hal erachter.
//   w, d   breedte en diepte; open: de zijgevel die vrij ligt ('left' of 'right') krijgt beneden puien
// ---------------------------------------------------------
export function buildKnittingMill({ w = 17, d = 14, open = 'right' }) {
  const g = new THREE.Group();
  const brick = 0x9a4430;
  const GROUND = 4.0;
  const FLOOR = 3.4;
  const H = GROUND + FLOOR + 0.8; // borstwering
  const archMat = makeToonMat(new THREE.Color(brick).offsetHSL(0, 0, -0.08).getHex());
  const bandMat = makeToonMat(new THREE.Color(brick).offsetHSL(0, 0, -0.1).getHex());
  texturedBlock(g, 'brick', brick, w, H, d, 0, 0, -d / 2, ['front', 'left', 'right']);
  box(g, w + 0.06, 0.45, 0.14, stoneMat, 0, 0.22, 0.06);
  const n = Math.max(3, Math.round(w / 3.4));
  const bw = w / n;
  // beneden: per travee een stalen pui met een deur in het midden (kantoren achter glas)
  for (let k = 0; k < n; k++) {
    const x0 = -w / 2 + bw * k;
    shopFront(g, x0 + 0.35, x0 + bw - 0.35, 0.0, { doorX: k % 2 === 0 ? x0 + bw / 2 : null, band: false });
  }
  // doorlopende naamband boven de puien met de naam en zwanenhalslampjes
  box(g, w - 0.6, 0.62, 0.16, steelMat, 0, 3.66, 0.06);
  sign(g, 'THE KNITTING MILL', 0, 3.66, 0.15, Math.min(w - 2.0, 8.5), 0.5, '#1f2326', '#e8c27a');
  // boven: gelijke loftramen onder segmentbogen, een gemetselde band eronder en een kroonlijst erboven
  box(g, w + 0.1, 0.22, 0.12, bandMat, 0, GROUND + 0.05, 0.05, 0.008);
  for (let k = 0; k < n; k++) loftWindow(g, -w / 2 + bw * (k + 0.5), GROUND + 1.6, 0.0, Math.min(2.0, bw - 1.2), 1.8, archMat);
  box(g, w + 0.3, 0.3, 0.3, bandMat, 0, H - 0.15, 0.08, 0.012);
  box(g, w + 0.45, 0.18, 0.42, bandMat, 0, H + 0.05, 0.1, 0.012);
  for (let k = 0; k <= n * 2; k++) box(g, 0.16, 0.22, 0.14, bandMat, -w / 2 + (w * k) / (n * 2), H - 0.42, 0.08, 0.006);
  // zijgevels: loftramen op beide lagen
  [-1, 1].forEach((s) => {
    const hold = new THREE.Group();
    hold.position.set(s * w / 2, 0, -d / 2);
    hold.rotation.y = s * Math.PI / 2;
    g.add(hold);
    const m = Math.max(2, Math.round(d / 3.6));
    const free = (s === 1) === (open === 'right');
    for (let k = 0; k < m; k++) {
      const a = -d / 2 + (d * k) / m;
      // de vrije zijgevel: beneden stalen puien zoals aan de voorkant (geen dode gevel), anders hoge ramen
      if (free) shopFront(hold, a + 0.35, a + d / m - 0.35, 0.02, { doorX: k === 1 ? a + d / m / 2 : null, band: false });
      else loftWindow(hold, a + d / m / 2, 0.5 + 1.6, 0.02, 1.6, 1.8, archMat);
      loftWindow(hold, a + d / m / 2, GROUND + 1.6, 0.02, 1.6, 1.8, archMat);
    }
    if (free) box(hold, d - 0.4, 0.5, 0.16, steelMat, 0, 3.66, 0.08);
    box(hold, d + 0.3, 0.3, 0.3, bandMat, 0, H - 0.15, 0.08, 0.012);
  });
  box(g, w, 0.1, d, roofGreyMat, 0, H - 0.3, -d / 2, 0.01);
  // houten watertoren op het dak: stalen poten met kruisen, een tank van duigen met banden en een kegeldak
  const tx = w / 2 - 3.2;
  const tz = -d * 0.55;
  const legH = 2.3;
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, c]) => box(g, 0.14, legH, 0.14, ironMat, tx + a * 0.85, H + legH / 2, tz + c * 0.85, 0.008));
  [-1, 1].forEach((c) => {
    const br = box(g, 0.06, 2.4, 0.06, ironMat, tx, H + legH / 2, tz + c * 0.85, 0.004);
    br.rotation.z = 0.62;
    const br2 = box(g, 0.06, 2.4, 0.06, ironMat, tx + c * 0.85, H + legH / 2, tz, 0.004);
    br2.rotation.x = 0.62;
  });
  box(g, 2.3, 0.14, 2.3, ironMat, tx, H + legH + 0.07, tz, 0.008);
  const tankH = 2.1;
  cyl(g, 1.15, 1.15, tankH, 14, makeToonMat(0x9a7048), tx, H + legH + 0.14 + tankH / 2, tz);
  [0.35, 1.05, 1.75].forEach((y) => cyl(g, 1.18, 1.18, 0.07, 14, ironMat, tx, H + legH + 0.14 + y, tz, 0.004));
  const roofT = createOutlinedMesh(new THREE.ConeGeometry(1.32, 0.85, 14), roofGreyMat, 0.02, false);
  roofT.position.set(tx, H + legH + 0.14 + tankH + 0.42, tz);
  g.add(roofT);
  g.userData.height = H + legH + tankH + 1.0;
  g.userData.look = { h: +H.toFixed(1), wall: brick, top: 'mill', floors: 2, material: 'brick' };
  g.userData.addBack = () => backFacade(g, { w, d, rows: [1.6, GROUND + 1.6] });
  declareScale(g, { kind: 'work', floors: 2, door: 2.5, doorW: 1.0, window: 1.8, etalage: 2.6, ground: GROUND, floor: FLOOR });
  return tagMap(g, 'shop');
}
