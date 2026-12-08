// =========================================================
// WINKELPANDEN VAN DOWNTOWN (herziening december 2026, gekozen MC gemengd met MA en MB; zie CLAUDE.md, Downtown)
// Gerestaureerde baksteen met een strakke zwarte stalen pui (plint, grote ruiten, bovenlicht, naamband), effen
// luifels, uithangborden haaks op de gevel, kroonlijst met consoles, borstwering of boogramen. Af en toe een nieuw
// pand (natuursteen, donkere baksteen, brons). Hoekpanden: afgeschuind (entree op de hoek) of met de etalage om de hoek.
// Werkmaat (core/scale.js): begane grond 4,0 m, verdieping 3,4 m, deur 2,5 x 1,1 m, ramen 1,8 m, etalage 2,6 m.
// Bouwen zoals downtown-kit.js: voorgevel naar +z, oorsprong midden onder de voorgevel, het pand loopt naar -z.
// =========================================================
import * as THREE from 'three';
import { createOutlinedMesh, makeToonMat, addFrameOutline, outlineFor } from '../core/scene-setup.js';
import { tagMap } from '../core/map-tags.js';
import { declareScale, floorHeights, BUILDING_KINDS } from '../core/scale.js';
import { houseWindows } from './town-kit.js';
import { getShopSignTexture } from './town-center.js';
import { logoSignTexture } from '../core/logos.js';
import { CREAM, box, facadePlane, windowUnit, archWindow, cornice, glassShopMat, backFacade } from './downtown-kit.js';
import { dressRoof, roofSeed } from './roof-kit.js';

const SIGN_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };
const ol = (w, h, d) => outlineFor(Math.cbrt(Math.max(w, 0.02) * Math.max(h, 0.02) * Math.max(d, 0.02)));

export const STEEL = 0x2a2e32;
export const BRONZE = 0x8a6a3a;
const STONE = 0xcdbb9c;
const LINTEL = 0xd9cbb4;
const steelMat = makeToonMat(STEEL);
const bronzeMat = makeToonMat(BRONZE);
const stoneMat = makeToonMat(STONE);
const lintelMat = makeToonMat(LINTEL);
const fabricBlack = makeToonMat(0x2b2b2b);
const doorGlassMat = new THREE.MeshBasicMaterial({ color: 0x8fb4c4 });

const W = BUILDING_KINDS.work;
const DOOR_H = W.door[0]; // 2,5
const DOOR_W = W.door[1]; // 1,1
const WIN_H = 1.8;
const ETALAGE = 2.6;

// ---------------------------------------------------------
// Onderdelen
// ---------------------------------------------------------
// logo: sleutel uit core/logos.js; dan het beeldmerk met de naam in de letters van het merk
function signPlane(g, text, x, y, z, w, h, bg, fg, yaw = 0, logo = null) {
  const map = logo ? logoSignTexture(logo, { lines: [text], worldW: w, worldH: h, bg, fg, weight: 400 }) : getShopSignTexture({ label: text, bg, fg, aspect: w / h });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, ...SIGN_OPTS }));
  p.position.set(x, y, z);
  p.rotation.y = yaw;
  g.add(p);
  return p;
}
function litGlass(g, w, h, x, y, z, mat = glassShopMat) {
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  gl.position.set(x, y, z);
  addFrameOutline(gl);
  g.add(gl);
  houseWindows.push({ mesh: gl, timer: Math.random() * 10 });
  return gl;
}
// Stalen deur met glas (2,5 x 1,1 m), onderkant op y0
function steelDoor(g, x, y0, z, frame = steelMat) {
  box(g, DOOR_W + 0.16, DOOR_H + 0.08, 0.1, frame, x, y0 + (DOOR_H + 0.08) / 2, z + 0.04);
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(DOOR_W - 0.24, DOOR_H - 0.3), doorGlassMat);
  gl.position.set(x, y0 + DOOR_H / 2 + 0.05, z + 0.1);
  addFrameOutline(gl);
  g.add(gl);
  box(g, 0.04, 0.5, 0.05, makeToonMat(0xc9c9c9), x + DOOR_W * 0.3, y0 + 1.1, z + 0.13, 0.005);
}
// Winkelpui van x0 tot x1 (op z): plint, etalage met stijlen, bovenlicht, naamband met de naam; deur op doorX.
// frame: staal (oud pand) of brons (nieuw pand).
export function shopFront(g, x0, x1, z, { doorX = null, label = null, signBg = '#1f2326', signFg = '#f3e3c3', frame = steelMat, band = true, logo = null } = {}) {
  const w = x1 - x0;
  const cx = (x0 + x1) / 2;
  // zijstijlen en plint
  box(g, 0.24, 3.95, 0.16, frame, x0 + 0.12, 1.975, z + 0.06);
  box(g, 0.24, 3.95, 0.16, frame, x1 - 0.12, 1.975, z + 0.06);
  box(g, w - 0.48, 0.34, 0.14, frame, cx, 0.17, z + 0.05);
  // etalage (0,35 - 2,95) en bovenlicht (3,05 - 3,35)
  const gx0 = x0 + 0.24;
  const gx1 = x1 - 0.24;
  litGlass(g, gx1 - gx0, ETALAGE, cx, 0.35 + ETALAGE / 2, z + 0.03);
  box(g, gx1 - gx0, 0.1, 0.12, frame, cx, 3.0, z + 0.06, 0.008);
  litGlass(g, gx1 - gx0, 0.3, cx, 3.2, z + 0.03);
  const n = Math.max(2, Math.round((gx1 - gx0) / 1.5));
  for (let k = 1; k < n; k++) {
    const mx = gx0 + ((gx1 - gx0) * k) / n;
    if (doorX != null && Math.abs(mx - doorX) < DOOR_W / 2 + 0.1) continue;
    box(g, 0.07, 3.0, 0.08, frame, mx, 1.85, z + 0.07, 0.006);
  }
  if (doorX != null) steelDoor(g, doorX, 0.0, z + 0.02, frame);
  // naamband boven de pui
  if (band) {
    box(g, w, 0.62, 0.16, frame, cx, 3.66, z + 0.06);
    if (label) {
      signPlane(g, label, cx, 3.66, z + 0.145, Math.min(w - 0.8, Math.max(2.0, label.length * 0.5) + (logo ? 0.6 : 0)), 0.5, signBg, signFg, 0, logo);
      // twee zwanenhalslampjes die de naamband aanlichten
      if (w > 3.5) [-1, 1].forEach((s) => gooseneck(g, cx + s * Math.min(w * 0.32, 2.4), 4.12, z + 0.14));
    }
  }
}
const goosenekShade = makeToonMat(0x1f2326);
const gooseGlow = new THREE.MeshBasicMaterial({ color: 0xffe896 });
// Zwanenhalslampje boven de naamband: gebogen arm uit de gevel met een kapje dat naar de band schijnt
function gooseneck(g, x, y, z) {
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, y, z), new THREE.Vector3(x, y + 0.28, z + 0.05), new THREE.Vector3(x, y + 0.2, z + 0.42));
  g.add(createOutlinedMesh(new THREE.TubeGeometry(curve, 6, 0.02, 4), goosenekShade, 0.006, false));
  const shade = createOutlinedMesh(new THREE.ConeGeometry(0.13, 0.14, 8, 1, true), goosenekShade, 0.008, false);
  shade.position.set(x, y + 0.13, z + 0.45);
  shade.rotation.x = -0.5;
  g.add(shade);
  const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.1, 8), gooseGlow);
  bulb.position.set(x, y + 0.075, z + 0.47);
  bulb.rotation.x = -Math.PI / 2 - 0.5;
  g.add(bulb);
}
// Effen luifel (schuin doek met rechte val), bovenkant tegen de gevel op y
export function flatAwning(g, x, y, z, w, depth = 1.2, mat = fabricBlack) {
  const tilt = 0.42;
  const hold = new THREE.Group();
  hold.position.set(x, y, z);
  hold.rotation.x = tilt;
  g.add(hold);
  const top = createOutlinedMesh(new THREE.BoxGeometry(w, 0.06, depth), mat, ol(w, 0.08, depth), false);
  top.position.set(0, 0, depth / 2);
  hold.add(top);
  const val = createOutlinedMesh(new THREE.BoxGeometry(w, 0.28, 0.05), mat, 0.01, false);
  val.position.set(x, y - Math.sin(tilt) * depth - 0.12, z + Math.cos(tilt) * depth);
  g.add(val);
}
// Uithangbord haaks op de gevel (je leest het als je door de straat rijdt): stalen arm en een bord, aan beide
// kanten de naam. x = plek langs de gevel, y = midden van het bord.
export function bladeSign(g, x, y, z, text, bg = '#2c3e5c', fg = '#ffd36b', logo = null) {
  if (logo) {
    // rond embleem van het merk aan de arm (aan beide kanten het beeldmerk)
    const r = 0.5;
    box(g, 0.06, 0.06, 2 * r + 0.45, steelMat, x, y + r + 0.12, z + (2 * r + 0.45) / 2, 0.006);
    box(g, 0.05, 0.3, 0.05, steelMat, x, y + r, z + 0.05, 0.005);
    const disc = createOutlinedMesh(new THREE.CylinderGeometry(r, r, 0.06, 24), makeToonMat(0x1d1f22), 0.01, false);
    disc.rotation.z = Math.PI / 2;
    disc.position.set(x, y, z + 0.35 + r);
    g.add(disc);
    [1, -1].forEach((s) => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(2 * r, 2 * r), new THREE.MeshBasicMaterial({ map: logoSignTexture(logo, { worldW: 2 * r, worldH: 2 * r, part: 'mark', fit: 1.08 }), transparent: true, ...SIGN_OPTS }));
      p.position.set(x + s * 0.035, y, z + 0.35 + r);
      p.rotation.y = s * Math.PI / 2;
      g.add(p);
    });
    return;
  }
  const bw = 1.2;
  const bh = 0.7;
  box(g, 0.06, 0.06, bw + 0.35, steelMat, x, y + bh / 2 + 0.12, z + (bw + 0.35) / 2, 0.006);
  box(g, 0.05, 0.3, 0.05, steelMat, x, y + bh / 2 + 0.0, z + 0.05, 0.005);
  box(g, 0.06, bh + 0.08, bw + 0.08, makeToonMat(0x1d1f22), x, y, z + 0.3 + bw / 2, 0.008);
  [1, -1].forEach((s) => signPlane(g, text, x + s * 0.035, y, z + 0.3 + bw / 2, bw - 0.06, bh - 0.08, bg, fg, s * Math.PI / 2));
}

// ---------------------------------------------------------
// Het pand
//   w, d          breedte en diepte
//   floors        2 (standaard) of 3 (alleen midden in een blok)
//   brick         kleur van de gevel (baksteen, of de verf van planken of pleister)
//   wall          'brick' (standaard), 'siding' (houten planken) of 'stucco' (pleister): niet alles baksteen
//   kind          'old' (baksteen, stalen pui) of 'new' (natuursteen onder, donkere baksteen, brons)
//   top           'cornice' (kroonlijst met consoles), 'parapet' (borstwering met stenen dekplaat), 'arch'
//                 (kroonlijst en boogramen)
//   label         naam op de naamband; blade: { text, bg, fg, logo? } uithangbord (of null)
//   logo          sleutel uit core/logos.js: beeldmerk en naam in de merkletters op de naamband
//   awning        null of kleur van een effen luifel
//   door          'l' of 'r': kant van de deur in de pui
//   corner        null, { side: 'l'|'r', type: 'square'|'chamfer'|'wrap' } voor een hoekpand (recht, afgeschuind,
//                 of de etalage om de hoek); afgeschuind alleen als uitzondering (hooguit één per blok)
//   sides         zichtbare zijgevels ('left', 'right'): baksteen en ramen
// ---------------------------------------------------------
export function buildStreetShop({
  w, d, floors = 2, brick = 0xa8432f, kind = 'old', top = 'cornice', label = 'SHOP', signBg = '#1f2326', signFg = '#f3e3c3',
  blade = null, awning = null, door = 'r', corner = null, sides = [], frame = null, wall = 'brick', logo = null
}) {
  const g = new THREE.Group();
  const { ys, top: H } = floorHeights('work', floors);
  const isNew = kind === 'new';
  const wallHex = isNew ? 0x5e4637 : brick;
  const wk = isNew ? 'brick' : wall; // structuur van de gevel
  const wallMat = makeToonMat(wallHex);
  const frameMat = isNew ? bronzeMat : steelMat;
  const winFrame = frame ?? (isNew ? BRONZE : (top === 'arch' ? CREAM : STEEL));
  const ch = corner && corner.type === 'chamfer' ? 2.0 : 0;
  const cs = corner ? (corner.side === 'l' ? -1 : 1) : 1;
  const allSides = new Set(sides);
  if (corner) allSides.add(cs > 0 ? 'right' : 'left');

  // ---- romp: een doos, of een afgeschuinde plattegrond (extrusie) ----
  if (ch) {
    const s = new THREE.Shape();
    const pts = cs > 0
      ? [[-w / 2, 0], [w / 2 - ch, 0], [w / 2, ch], [w / 2, d], [-w / 2, d]]
      : [[-w / 2 + ch, 0], [w / 2, 0], [w / 2, d], [-w / 2, d], [-w / 2, ch]];
    s.moveTo(pts[0][0], pts[0][1]);
    pts.slice(1).forEach(([a, b]) => s.lineTo(a, b));
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: H, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const m = createOutlinedMesh(geo, wallMat, ol(w, H, d), false);
    g.add(m);
  } else {
    box(g, w, H, d, wallMat, 0, H / 2, -d / 2);
  }
  // ---- gevelstructuur ----
  const fx0 = cs < 0 && ch ? -w / 2 + ch : -w / 2;
  const fx1 = cs > 0 && ch ? w / 2 - ch : w / 2;
  const e = 0.012;
  if (isNew) {
    facadePlane(g, 'stone', STONE, fx1 - fx0, 4.0, (fx0 + fx1) / 2, 0, e);
    facadePlane(g, 'brick', wallHex, fx1 - fx0, H - 4.0, (fx0 + fx1) / 2, 4.0, e);
  } else {
    facadePlane(g, wk, wallHex, fx1 - fx0, H - 3.95, (fx0 + fx1) / 2, 3.95, e);
  }
  // een hoger pand midden in de rij: de blinde zijmuren boven de buren ook in baksteen
  const brickSides = new Set(allSides);
  if (floors > 2) { brickSides.add('left'); brickSides.add('right'); }
  brickSides.forEach((sd) => {
    const sx = sd === 'left' ? -w / 2 - e : w / 2 + e;
    const z0 = sd === (cs > 0 ? 'right' : 'left') ? -ch : 0;
    facadePlane(g, wk, wallHex, d + z0, H, sx, 0, (z0 - d) / 2, sd === 'left' ? -Math.PI / 2 : Math.PI / 2);
  });
  box(g, fx1 - fx0, 0.3, 0.12, stoneMat, (fx0 + fx1) / 2, 0.15, 0.05); // stenen voet

  // ---- begane grond: pui ----
  const px0 = fx0 + 0.1;
  const px1 = fx1 - 0.1;
  const doorX = door === 'l' ? px0 + 0.4 + DOOR_W / 2 : px1 - 0.4 - DOOR_W / 2;
  shopFront(g, px0, px1, 0, { doorX: ch ? null : doorX, label, signBg, signFg, frame: frameMat, logo });
  if (awning != null) flatAwning(g, (px0 + px1) / 2, 3.3, 0.12, px1 - px0 - 0.4, 1.2, makeToonMat(awning));
  if (ch) {
    // de afgeschuinde hoek: entree met bovenlicht, erboven een raam per laag
    const hold = new THREE.Group();
    hold.position.set(cs * (w / 2 - ch / 2), 0, -ch / 2);
    hold.rotation.y = cs * Math.PI / 4;
    g.add(hold);
    const cw = ch * Math.SQRT2;
    facadePlane(hold, wk, wallHex, cw, H - 3.95, 0, 3.95, e);
    box(hold, cw, 0.3, 0.12, stoneMat, 0, 0.15, 0.05);
    shopFront(hold, -cw / 2 + 0.05, cw / 2 - 0.05, 0, { doorX: 0, label: null, frame: frameMat });
    for (let f = 1; f < floors; f++) windowUnit(hold, 0, ys[f] + W.sill + WIN_H / 2, 0.02, 1.0, WIN_H, { frame: winFrame });
    cornice(hold, cw, H + 0.05, 0.0, CREAM, { consoles: false });
  }
  if (corner && corner.type === 'wrap') {
    // de etalage loopt om de hoek door over ~5 m van de zijgevel
    const hold = new THREE.Group();
    hold.position.set(cs * w / 2, 0, -d / 2);
    hold.rotation.y = cs * Math.PI / 2;
    g.add(hold);
    // (rechts: de voorhoek ligt op lokaal x = -d/2; links op x = +d/2)
    const L = Math.min(5.2, d - 1.2);
    const a0 = cs > 0 ? -d / 2 : d / 2 - L;
    shopFront(hold, a0, a0 + L, 0.0, { doorX: null, label: null, frame: frameMat, band: true });
  }

  // ---- verdiepingen: staande ramen met stenen latei, of boogramen; nieuw: brede bronzen ramen ----
  const span = fx1 - fx0;
  const n = isNew ? Math.max(2, Math.round(span / 3.0)) : Math.max(2, Math.round(span / 2.1));
  for (let f = 1; f < floors; f++) {
    const yc = ys[f] + W.sill + WIN_H / 2;
    for (let k = 0; k < n; k++) {
      const x = fx0 + (span * (k + 0.5)) / n;
      if (isNew) {
        windowUnit(g, x, yc, 0.0, Math.min(2.2, span / n - 0.6), WIN_H, { frame: BRONZE, cross: true });
      } else if (top === 'arch') {
        archWindow(g, x, ys[f] + W.sill, 0.0, 1.0, WIN_H + 0.2, { frame: CREAM });
      } else {
        windowUnit(g, x, yc, 0.0, 1.0, WIN_H, { frame: winFrame });
        box(g, 1.5, 0.22, 0.14, lintelMat, x, yc + WIN_H / 2 + 0.24, 0.07); // latei
      }
    }
    // zijgevels: een raam per ~3,4 m
    allSides.forEach((sd) => {
      const hold = new THREE.Group();
      hold.position.set(sd === 'left' ? -w / 2 : w / 2, 0, -d / 2);
      hold.rotation.y = sd === 'left' ? -Math.PI / 2 : Math.PI / 2;
      g.add(hold);
      const m = Math.max(1, Math.round((d - ch) / 3.4));
      for (let k = 0; k < m; k++) {
        const lz = -d / 2 + ch + ((d - ch) * (k + 0.5)) / m;
        const x = sd === 'left' ? -lz : lz;
        windowUnit(hold, x, yc, 0.02, 1.0, WIN_H, { frame: winFrame });
      }
    });
  }
  // ---- kop ----
  let extra = 0.0;
  if (isNew) {
    box(g, fx1 - fx0 + 0.1, 0.3, 0.4, makeToonMat(0x3a3330), (fx0 + fx1) / 2, H + 0.15, -0.15);
    extra = 0.3;
  } else if (top === 'parapet') {
    box(g, fx1 - fx0, 0.7, 0.3, wallMat, (fx0 + fx1) / 2, H + 0.35, -0.15);
    facadePlane(g, wk, wallHex, fx1 - fx0, 0.7, (fx0 + fx1) / 2, H, e);
    box(g, fx1 - fx0 + 0.2, 0.16, 0.45, stoneMat, (fx0 + fx1) / 2, H + 0.78, -0.15);
    box(g, fx1 - fx0, 0.18, 0.1, lintelMat, (fx0 + fx1) / 2, H - 0.4, 0.05); // lijst onder de borstwering
    extra = 0.86;
  } else {
    const cw = fx1 - fx0;
    const hold = new THREE.Group();
    hold.position.x = (fx0 + fx1) / 2;
    g.add(hold);
    cornice(hold, cw, H + 0.05, 0.0, CREAM, { consoles: true });
    extra = 0.05;
  }
  // uithangbord aan de linkerkant (lokaal), bij een hoek aan de linkerkant aan de rechterkant: zo hangen ze in de rij
  // nooit twee naast elkaar
  if (blade) {
    // een rond embleem is hoger dan een bord: lager en tegen de rand van het pand, zodat het niet voor een raam hangt
    const e = blade.logo ? 0.3 : 0.6;
    bladeSign(g, corner && cs < 0 ? w / 2 - e : -w / 2 + e, blade.logo ? 4.85 : 5.2, 0.0, blade.text, blade.bg, blade.fg, blade.logo || null);
  }

  // ---- dak: airco, pijpjes, dakluik, schoorsteen, zonnepanelen (roof-kit.js); PINEWOOD BOOKS een dakterras ----
  const roofKind = label === 'PINEWOOD BOOKS' ? 'terrace' : isNew ? 'new' : (wk === 'brick' || wk === 'stone') ? 'old' : 'wood';
  dressRoof(g, { x0: -w / 2 + 0.4, x1: w / 2 - 0.4, z0: -0.5, z1: -d + 0.4, y: H, kind: roofKind, seed: roofSeed('shop', label, w, d, brick, top, wall), wallHex });
  g.userData.height = H + extra;
  g.userData.look = { h: +(H + extra).toFixed(1), wall: wallHex, top: isNew ? 'new' : top, mat: kind, floors, material: wk, corner: corner ? corner.type : null };
  g.userData.addBack = () => backFacade(g, { w, d, rows: [1.6, ...ys.slice(1).map((y) => y + W.sill + WIN_H / 2)] });
  declareScale(g, { kind: 'work', floors, door: DOOR_H, doorW: DOOR_W, window: WIN_H, etalage: ETALAGE, ground: W.ground, floor: W.floor });
  return tagMap(g, 'shop');
}
