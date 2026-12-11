import * as THREE from 'three';
import { scene, makeToonMat } from '../core/scene-setup.js';
import { ruralLots } from '../world/water-lots.js';
import { box, cyl } from './downtown-kit.js';
import { rectColliders } from './downtown.js';
import { clearPaths } from './town-kit.js';
import { tagMap } from '../core/map-tags.js';

// =========================================================
// ONDERSTATION (ontwerp O2 compact, 14 x 10 m) aan het Timber Trail bij de zagerij. Hier begint het elektriciteitsnet
// van het eiland (world/power-grid.js): de stroom komt onder de grond binnen en vertrekt bovengronds vanaf een houten
// H-portaal (dezelfde houten palen als langs de wegen) naar de eerste paal aan de weg.
// Een omheind grindveld (gaashek 2,4 m met prikkeldraad, dubbele poort naar de weg), een transformator met
// koelribben en drie doorvoeren, een schakelkast, en op de poort een geel waarschuwingsbordje met een bliksem
// (beeld, geen tekst). Alles vast (rectColliders), het hek ook.
// Lokaal: +z naar de weg (de as ligt op z = lot.dist), x langs de weg.
//   hek          x -7 .. 7, z -5 .. 5; poort z = 5, x -2 .. 2
//   portaal      palen op x -6,3 en -1,7, z -3; dwarsarm op POLE.armY met drie isolatoren
//   transformator x 2,5, z -1,5;  schakelkast x 5,6, z 2,6
// =========================================================
export const SUB = { x0: -7, x1: 7, z0: -5, z1: 5, fenceH: 2.4, gateW: 4, portalX: -4, portalZ: -3, portalHalf: 2.3, poleH: 10.5, armY: 9.75 };
export const substationLot = ruralLots.find((l) => l.type === 'substation');

const gravelMat = makeToonMat(0xb8b4ac);
const concreteMat = makeToonMat(0xc9c4ba);
const woodMat = makeToonMat(0x6b4a2e);
const armWoodMat = makeToonMat(0x7a5634);
const insulatorMat = makeToonMat(0x9cc4ad);
const tankMat = makeToonMat(0x7f8b7c); // grijsgroene transformator
const finMat = makeToonMat(0x6c776a);
const steelMat = makeToonMat(0x9aa1a6);
const fencePostMat = steelMat;

// gaas: ruitjes van draad op een doorzichtige achtergrond (alleen de draad wordt getekend)
function meshTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.strokeStyle = '#7d848a';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, 0); g.lineTo(64, 64); g.moveTo(64, 0); g.lineTo(0, 64);
  g.moveTo(-32, 0); g.lineTo(32, 64); g.moveTo(32, 0); g.lineTo(96, 64);
  g.moveTo(32, 0); g.lineTo(-32, 64); g.moveTo(96, 0); g.lineTo(32, 64);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// waarschuwingsbordje: gele driehoek met een zwarte bliksem
function warningTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f2c84b';
  g.strokeStyle = '#2a1810';
  g.lineWidth = 8;
  g.lineJoin = 'round';
  g.beginPath(); g.moveTo(64, 8); g.lineTo(122, 116); g.lineTo(6, 116); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#1d1f22';
  g.beginPath(); g.moveTo(70, 36); g.lineTo(48, 80); g.lineTo(64, 80); g.lineTo(56, 108); g.lineTo(82, 64); g.lineTo(66, 64); g.lineTo(76, 36); g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildSubstation(lot) {
  const g = new THREE.Group();
  g.position.set(lot.x, lot.y, lot.z);
  g.rotation.y = lot.yaw;
  scene.add(g);
  const W = SUB.x1 - SUB.x0;
  const D = SUB.z1 - SUB.z0;
  // grindveld (iets groter dan het hek) met betonnen voeten onder de apparaten
  box(g, W + 1, 0.12, D + 1, gravelMat, 0, 0.02, 0, 0.012);
  box(g, 3.4, 0.25, 2.8, concreteMat, 2.5, 0.12, -1.5, 0.014);
  box(g, 1.6, 0.18, 1.2, concreteMat, 5.6, 0.1, 2.6, 0.012);

  // H-portaal: twee houten palen met een dwarsarm (drie isolatoren), een lagere arm en een kruisschoor
  const px = [SUB.portalX - SUB.portalHalf, SUB.portalX + SUB.portalHalf];
  px.forEach((x) => cyl(g, 0.13, 0.17, SUB.poleH + 0.3, 8, woodMat, x, (SUB.poleH - 0.3) / 2, SUB.portalZ, 0.022));
  box(g, SUB.portalHalf * 2 + 0.8, 0.14, 0.16, armWoodMat, SUB.portalX, SUB.armY, SUB.portalZ, 0.014);
  box(g, SUB.portalHalf * 2 + 0.3, 0.12, 0.14, armWoodMat, SUB.portalX, 7.0, SUB.portalZ, 0.012);
  [-1, 1].forEach((s) => {
    const br = box(g, 0.07, Math.hypot(SUB.portalHalf * 2, 2.6), 0.07, steelMat, SUB.portalX, 8.35, SUB.portalZ + 0.1, 0.008);
    br.rotation.z = s * Math.atan2(SUB.portalHalf * 2, 2.6);
  });
  [-1.05, 0, 1.05].forEach((dx) => cyl(g, 0.06, 0.08, 0.18, 8, insulatorMat, SUB.portalX + dx, SUB.armY + 0.14, SUB.portalZ, 0.01));
  // drie afgaande isolatoren op de lage arm (daar lopen de draden naar de transformator)
  [-1.05, 0, 1.05].forEach((dx) => cyl(g, 0.06, 0.08, 0.18, 8, insulatorMat, SUB.portalX + dx, 6.86, SUB.portalZ, 0.01));

  // transformator: tank met koelribben opzij, deksel, drie doorvoeren en een expansievat
  box(g, 2.6, 2.3, 2.0, tankMat, 2.5, 1.4, -1.5, 0.02);
  box(g, 2.8, 0.14, 2.2, finMat, 2.5, 2.62, -1.5, 0.014);
  for (let k = 0; k < 5; k++) {
    [-1, 1].forEach((s) => box(g, 0.5, 1.8, 0.06, finMat, 2.5 + s * 1.55, 1.3, -2.2 + k * 0.35, 0.008));
  }
  [-0.8, 0, 0.8].forEach((dx) => {
    cyl(g, 0.09, 0.12, 0.8, 8, insulatorMat, 2.5 + dx, 3.1, -1.1, 0.012);
  });
  const cons = cyl(g, 0.3, 0.3, 1.8, 10, tankMat, 2.5, 3.15, -2.25, 0.016);
  cons.rotation.z = Math.PI / 2;
  // schakelkast met een deurnaad
  box(g, 1.2, 1.9, 0.8, steelMat, 5.6, 1.15, 2.6, 0.016);
  box(g, 0.03, 1.6, 0.02, finMat, 5.6, 1.15, 3.01, 0.004);

  // draden: van de lage arm naar de doorvoeren, en van de bovenarm naar de lage arm (dun, inktkleur)
  const pos = [];
  const seg = (a, b) => pos.push(...a, ...b);
  [-1.05, 0, 1.05].forEach((dx, k) => {
    seg([SUB.portalX + dx, SUB.armY + 0.2, SUB.portalZ], [SUB.portalX + dx, 6.95, SUB.portalZ]);
    seg([SUB.portalX + dx, 6.95, SUB.portalZ], [2.5 + (k - 1) * 0.8, 3.5, -1.1]);
  });

  // hek: palen, bovenbuis, gaas en drie draden prikkeldraad op schuine armpjes; poort in twee delen
  const meshMat = new THREE.MeshBasicMaterial({ map: meshTexture(), alphaTest: 0.4, side: THREE.DoubleSide });
  // gaas: één materiaal; de maat van de ruitjes zit in de uv's (zo voegt alles samen tot één tekenopdracht)
  const meshPlane = (w, h) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const uv = geo.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * (w / 0.6), uv.getY(k) * (h / 0.6));
    return new THREE.Mesh(geo, meshMat);
  };
  const sides = [
    { a: [SUB.x0, SUB.z0], b: [SUB.x1, SUB.z0] },
    { a: [SUB.x1, SUB.z0], b: [SUB.x1, SUB.z1] },
    { a: [SUB.x1, SUB.z1], b: [SUB.gateW / 2, SUB.z1] },
    { a: [-SUB.gateW / 2, SUB.z1], b: [SUB.x0, SUB.z1] },
    { a: [SUB.x0, SUB.z1], b: [SUB.x0, SUB.z0] }
  ];
  const H = SUB.fenceH;
  for (const s of sides) {
    const [ax, az] = s.a;
    const [bx, bz] = s.b;
    const L = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(L / 2.4));
    const ang = Math.atan2(-(bz - az), bx - ax);
    for (let k = 0; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / n;
      const z = az + ((bz - az) * k) / n;
      cyl(g, 0.045, 0.05, H + 0.3, 6, fencePostMat, x, (H + 0.3) / 2, z, 0.008);
    }
    const rail = box(g, L, 0.06, 0.06, fencePostMat, (ax + bx) / 2, H, (az + bz) / 2, 0.006);
    rail.rotation.y = ang;
    const m = meshPlane(L, H - 0.05);
    m.position.set((ax + bx) / 2, (H - 0.05) / 2, (az + bz) / 2);
    m.rotation.y = ang;
    g.add(m);
    // prikkeldraad naar buiten
    const ox = -(bz - az) / L; // normaal (naar buiten voor een rechtsom getekend hek)
    const oz = (bx - ax) / L;
    const cx = (ax + bx) / 2;
    const cz = (az + bz) / 2;
    const out = (cx * ox + cz * oz) > 0 ? 1 : -1;
    [0.12, 0.24, 0.36].forEach((h) => seg([ax + ox * out * h, H + h, az + oz * out * h], [bx + ox * out * h, H + h, bz + oz * out * h]));
  }
  // poort: twee vleugels met een frame en gaas, het waarschuwingsbordje op de linker vleugel
  [-1, 1].forEach((s) => {
    const cx = (s * SUB.gateW) / 4;
    box(g, SUB.gateW / 2 - 0.1, 0.06, 0.06, fencePostMat, cx, H - 0.1, SUB.z1, 0.006);
    box(g, SUB.gateW / 2 - 0.1, 0.06, 0.06, fencePostMat, cx, 0.15, SUB.z1, 0.006);
    box(g, 0.06, H - 0.2, 0.06, fencePostMat, cx + s * (SUB.gateW / 4 - 0.08), H / 2, SUB.z1, 0.006);
    const m = meshPlane(SUB.gateW / 2 - 0.12, H - 0.3);
    m.position.set(cx, H / 2, SUB.z1);
    g.add(m);
  });
  const warn = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.45), new THREE.MeshBasicMaterial({ map: warningTexture(), alphaTest: 0.3, toneMapped: false }));
  warn.position.set(-SUB.gateW / 4, 1.5, SUB.z1 + 0.05);
  g.add(warn);

  const wires = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)), new THREE.LineBasicMaterial({ color: 0x2a1810 }));
  g.add(wires);

  tagMap(g, 'substation');
  rectColliders(lot.x, lot.z, W + 0.4, D + 0.4, lot.yaw);
  clearPaths.push({ x: lot.x, z: lot.z, r: 9.5 });
}

// wereldpunten van de drie draadbevestigingen op de bovenarm van het portaal (voor world/power-grid.js)
export function substationPortal() {
  const lot = substationLot;
  const c = Math.cos(lot.yaw);
  const s = Math.sin(lot.yaw);
  const at = (lx, lz) => ({ x: lot.x + lx * c + lz * s, z: lot.z - lx * s + lz * c });
  const mid = at(SUB.portalX, SUB.portalZ);
  return {
    x: mid.x, z: mid.z, y: lot.y,
    anchors: [-1.05, 0, 1.05].map((dx) => { const p = at(SUB.portalX + dx, SUB.portalZ); return [p.x, lot.y + SUB.armY + 0.22, p.z]; })
  };
}

if (substationLot) buildSubstation(substationLot);
