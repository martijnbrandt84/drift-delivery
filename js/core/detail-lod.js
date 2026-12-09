// =========================================================
// KLEINE ONDERDELEN ALLEEN VAN DICHTBIJ (ronde 1)
// Een dier bestaat uit tientallen meshes (ogen, pupillen, tenen, veren), elk een tekenopdracht. Op afstand zijn die
// kleiner dan een pixel. Per onderdeel een eigen afstand: zodra het op het scherm kleiner is dan ~1 pixel
// (straal x PX_PER_M_AT_1M < afstand) wordt het niet meer getekend. Grote delen (lijf, kop, poten) blijven.
// Lijnen (omlijning) gaan uit zodra ze smaller zijn dan een kwart pixel; dat ziet niemand, het scheelt de helft.
// Verbergen via de cameralaag (layers kanaal 0), niet via visible: de spelcode zet zelf onderdelen aan en uit
// (poten van eenden en meeuwen, vleugels) en daar mag dit niet tussen zitten.
// Gebruik: in de lus van het dier `updateDetailLod(root, afstand)`; de indeling wordt de eerste keer gemaakt.
// =========================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toonGradient, pineSnowCapObjects, deciduousFoliageObjects } from './scene-setup.js';

// beeld van ~560 px hoog met een kijkhoek van 52 graden: 1 m op 1 m afstand is ~575 px; een onderdeel met straal r
// is kleiner dan 1 px (doorsnee) vanaf ~1150 x r meter
export const LOD_K = 1150;
// Lampen (userData.lodKeep: koplampen, achterlichten, lichtbundels) zijn 's nachts ook als lichtpuntje van ver te
// zien: dan blijven ze altijd aan. Overdag volgen ze de gewone regel. ui-controls.js zet lodState.night.
export const lodState = { night: false };
// De getallen hierboven gaan uit van een beeld van ~560 px hoog. Op een groter scherm is alles groter: screenK schaalt
// alle afstanden in dit bestand (en de lijnen van vakken en stammen) mee met de echte hoogte van het venster.
export function screenK() {
  const h = (typeof window !== 'undefined' && window.innerHeight) || 560;
  return Math.max(1, h / 560);
}
// een lijn van dikte t (m) is op afstand d ~575 x t / d pixel breed; onder een kwart pixel zie je hem niet meer
export const LINE_K = 2300;
const MAX_DIST = 200; // alleen wat al vóór deze afstand onder een pixel zakt (verder weg is het hele dier weg)
const box = new THREE.Box3();
const size = new THREE.Vector3();
const wscale = new THREE.Vector3();

function build(root) {
  root.updateMatrixWorld(true);
  const s = root.matrixWorld.getMaxScaleOnAxis() || 1;
  const parts = [];
  root.traverse((o) => {
    if (!o.isMesh || o === root || o.userData.lodKeep) return; // lampen blijven: 's nachts zie je ze ook ver weg
    box.setFromObject(o); // met alles eronder (lijnen)
    if (box.isEmpty()) return;
    const r = (box.getSize(size).length() / 2) / s;
    let d = r * LOD_K;
    // een lijn (omlijning) verdwijnt al eerder: zodra hij smaller is dan een kwart pixel
    if (o.userData.olT) {
      o.parent.getWorldScale(wscale);
      d = Math.min(d, (o.userData.olT * Math.max(wscale.x, wscale.y, wscale.z) / s) * LINE_K);
    }
    if (d < MAX_DIST) parts.push({ o, d });
  });
  // alleen de bovenste: een klein onderdeel onder een ander klein onderdeel gaat al mee
  const set = new Set(parts.map((p) => p.o));
  const top = parts.filter((p) => { for (let q = p.o.parent; q && q !== root; q = q.parent) if (set.has(q)) return false; return true; });
  top.sort((a, b) => a.d - b.d);
  const lamps = [];
  root.traverse((o) => {
    if (!o.isMesh || !o.userData.lodKeep) return;
    box.setFromObject(o);
    const r = o.userData.lodR ? o.userData.lodR * o.getWorldScale(size).x : box.getSize(size).length() / 2;
    lamps.push({ o, d: (r / s) * LOD_K, on: true });
  });
  return { parts: top, shown: top.length, lamps };
}

function setLayer(o, on) {
  o.traverse((c) => { if (on) c.layers.enable(0); else c.layers.disable(0); });
}

// dist: afstand tot de camera (of de speler); schaal van het dier telt mee
function updateLamps(L, dd) {
  for (const l of L.lamps) {
    const on = lodState.night || dd < l.d;
    if (on === l.on) continue;
    l.on = on;
    if (on) l.o.layers.enable(0); else l.o.layers.disable(0);
  }
}

export function updateDetailLod(root, dist) {
  let L = root.userData.detailLod;
  if (!L) L = root.userData.detailLod = build(root);
  const s = root.scale.x || 1;
  const dd = dist / (s * screenK());
  updateLamps(L, dd);
  // parts is gesorteerd op afstand: alles met d >= dd blijft zichtbaar
  let n = L.parts.length;
  let lo = 0;
  while (lo < n && L.parts[lo].d < dd) lo++;
  const shown = L.parts.length - lo;
  if (shown === L.shown) return;
  // alleen de onderdelen tussen de oude en nieuwe grens omzetten
  const oldLo = L.parts.length - L.shown;
  if (lo > oldLo) for (let i = oldLo; i < lo; i++) setLayer(L.parts[i].o, false);
  else for (let i = lo; i < oldLo; i++) setLayer(L.parts[i].o, true);
  L.shown = shown;
}

// Voor losse dingen zonder eigen indeling (stapels stammen): alleen de lijnen aan of uit, via dezelfde cameralaag.
export function showLines(root, on) {
  root.traverse((c) => { if (c.userData.olT) { if (on) c.layers.enable(0); else c.layers.disable(0); } });
}

// ---------- Vervangvorm in de verte (rijdend verkeer) ----------
// Een auto op 250 m is een paar pixels: tekenen in ~10 losse delen (carrosserie, vier wielen met naaf) is zonde.
// Verder dan PROXY_FAR wordt hij als één vorm getekend: dezelfde vormen met hun eigen kleur in de hoekpunten, één
// toonmateriaal. Lijnen zitten er niet in (op die afstand smaller dan een tiende pixel), en ook niets wat daar al
// onder een pixel is (lampjes, spiegels). Wielen draaien in de vervangvorm niet; dat zie je op die afstand niet.
// Seizoensdelen (sneeuw op het dak) blijven los en gaan gewoon mee aan en uit.
export const PROXY_FAR = 250;
let proxyMat = null;
const _inv = new THREE.Matrix4();
const _rel = new THREE.Matrix4();
const _col = new THREE.Color();
function isLine(o) { return !!o.userData.olT || (o.material && o.material.side === THREE.BackSide && o.material.isMeshBasicMaterial); }
function buildProxy(root) {
  root.updateMatrixWorld(true);
  _inv.copy(root.matrixWorld).invert();
  const s = root.matrixWorld.getMaxScaleOnAxis() || 1;
  const skip = new Set([...pineSnowCapObjects, ...deciduousFoliageObjects]);
  const geos = [];
  const hidden = [];
  const visit = (o, shown) => {
    if (skip.has(o)) return;
    shown = shown && o.visible;
    if (o.isMesh && !o.isInstancedMesh && !o.userData.lodKeep) {
      hidden.push(o); // ook lijnen en kleine delen: die gaan in de verte uit
      const m = o.material;
      const ok = shown && !isLine(o) && m && !Array.isArray(m) && !m.transparent && m.color && o.geometry.attributes.position;
      if (ok) {
        box.setFromObject(o);
        const r = (box.getSize(size).length() / 2) / s;
        if (r * LOD_K >= PROXY_FAR) {
          let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
          const n = g.attributes.position.count;
          const col = new Float32Array(n * 3);
          _col.copy(m.color);
          const vc = m.vertexColors && g.attributes.color;
          for (let i = 0; i < n; i++) {
            col[i * 3] = _col.r * (vc ? vc.getX(i) : 1);
            col[i * 3 + 1] = _col.g * (vc ? vc.getY(i) : 1);
            col[i * 3 + 2] = _col.b * (vc ? vc.getZ(i) : 1);
          }
          for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
          if (!g.attributes.normal) g.computeVertexNormals();
          g.setAttribute('color', new THREE.BufferAttribute(col, 3));
          g.clearGroups();
          _rel.multiplyMatrices(_inv, o.matrixWorld);
          g.applyMatrix4(_rel);
          if (_rel.determinant() < 0) { // gespiegeld: driehoeken omdraaien
            for (const attr of Object.values(g.attributes)) {
              const a = attr.array;
              const k = attr.itemSize;
              for (let t = 0; t < attr.count; t += 3) for (let j = 0; j < k; j++) { const i1 = (t + 1) * k + j; const i2 = (t + 2) * k + j; const tmp = a[i1]; a[i1] = a[i2]; a[i2] = tmp; }
            }
          }
          geos.push(g);
        }
      }
    }
    for (const c of o.children) visit(c, shown);
  };
  root.children.forEach((c) => visit(c, true));
  if (!geos.length) return null;
  if (!proxyMat) proxyMat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: toonGradient, vertexColors: true });
  const mesh = new THREE.Mesh(mergeGeometries(geos, false), proxyMat);
  mesh.name = 'far-proxy';
  mesh.layers.disable(0);
  root.add(mesh);
  return { mesh, hidden };
}

// Zoals updateDetailLod, maar verder dan PROXY_FAR de vervangvorm. Voor rijdend verkeer.
export function updateVehicleLod(root, dist) {
  let P = root.userData.farProxy;
  const far = dist > PROXY_FAR * screenK();
  if (far && P === undefined) P = root.userData.farProxy = buildProxy(root);
  if (!P) { updateDetailLod(root, dist); return; }
  if (far && !P.on) {
    P.on = true;
    for (const o of P.hidden) o.layers.disable(0);
    P.mesh.layers.enable(0);
  } else if (!far && P.on) {
    P.on = false;
    P.mesh.layers.disable(0);
    for (const o of P.hidden) o.layers.enable(0);
    const L = root.userData.detailLod;
    if (L) L.shown = L.parts.length; // alles staat weer aan: de kleine delen hieronder opnieuw uitzetten
  }
  if (!P.on) updateDetailLod(root, dist);
  else {
    const L = root.userData.detailLod || (root.userData.detailLod = build(root));
    updateLamps(L, dist / ((root.scale.x || 1) * screenK()));
  }
}
