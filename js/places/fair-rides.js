// KERMISATTRACTIES van de Pinewood Fair: draaimolen, reuzenrad, circustent en eetkraampjes.
// Eigen cartoonstijl: ronde toonvormen, inktlijn naar maat (outlineFor), crème en rood-wit, lampjes het hele jaar.
// Maten: een mens is 1,8 m; toonbank 1,05 m, deuren/doorgangen >= 2,1 m (zie core/scale.js).
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { makeToonMat, createOutlinedMesh, addOutline, outlineFor } from '../core/scene-setup.js';
import { markDynamic } from '../core/static.js';
import { tagMap } from '../core/map-tags.js';
import { fitText, signCanvas, signTexture } from '../core/sign-text.js';

const SIGN_MAT_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };
const RED = 0xd62839;
const CREAM = 0xf7ead9;
const GOLD = 0xe8b43a;
const INKWOOD = 0x5a3520;
const mats = new Map();
const mat = (hex) => { if (!mats.has(hex)) mats.set(hex, makeToonMat(hex)); return mats.get(hex); };
const bulbGeo = new THREE.SphereGeometry(0.1, 6, 5);
const bulbMats = [0xffd23f, 0xff6a4a, 0x5ef2d6, 0xf7f7f7].map((c) => new THREE.MeshBasicMaterial({ color: c }));

// bewegende delen (zie updateFairRides)
const spinners = []; // { obj, speed, axis }
const bobbers = []; // { obj, base, amp, speed, phase }
const hangers = []; // { obj, wheel } (bakjes van het reuzenrad blijven rechtop hangen)
const flags = [];

// Een bewegende groep (draaimolen, wiel, bakje, paardje) wordt niet door de wereld samengevoegd; voeg zijn eigen
// onderdelen per materiaal samen (behalve de bewegende kinderen in keep), zodat hij maar een paar tekenbeurten kost.
function compact(group, keep = new Set()) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map();
  const victims = [];
  const visit = (o) => {
    if (o !== group && keep.has(o)) return;
    if (o.isMesh && o.material && o.material.visible !== false) {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      ['uv', 'uv1', 'uv2', 'color'].forEach((n) => g.deleteAttribute(n));
      if (!g.attributes.normal) g.computeVertexNormals();
      const key = o.material.uuid + (o.renderOrder || 0);
      if (!buckets.has(key)) buckets.set(key, { material: o.material, geos: [], renderOrder: o.renderOrder });
      buckets.get(key).geos.push(g);
      victims.push(o);
    }
    o.children.forEach(visit);
  };
  group.children.forEach(visit);
  victims.forEach((o) => o.parent && o.parent.remove(o));
  // lege groepjes opruimen
  const prune = (o) => { o.children.slice().forEach(prune); if (o !== group && !keep.has(o) && !o.isMesh && !o.isLight && o.children.length === 0 && o.parent) o.parent.remove(o); };
  prune(group);
  buckets.forEach(({ material, geos, renderOrder }) => {
    const m = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(geos), material);
    m.renderOrder = renderOrder;
    group.add(m);
  });
  return group;
}

// ---- kleine bouwstenen ----
function part(geo, hex, size, parent, x = 0, y = 0, z = 0, outline = true) {
  // alles krijgt een lijn (huisregel); 'outline = false' betekent een dunnere lijn voor kleine sierdelen
  const m = createOutlinedMesh(geo, typeof hex === 'number' ? mat(hex) : hex, outline ? outlineFor(size) : Math.max(0.006, outlineFor(size) * 0.6), false);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
const box = (parent, w, h, d, hex, x, y, z, outline = true) => part(new THREE.BoxGeometry(w, h, d), hex, Math.max(w, h, d), parent, x, y, z, outline);
const cyl = (parent, rt, rb, h, seg, hex, x, y, z, outline = true) => part(new THREE.CylinderGeometry(rt, rb, h, seg), hex, Math.max(rt, rb) * 2, parent, x, y, z, outline);
function bulbRing(parent, r, y, n, k0 = 0) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const b = addOutline(new THREE.Mesh(bulbGeo, bulbMats[(k + k0) % bulbMats.length]), 0.012);
    b.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    parent.add(b);
  }
}
function bulbLine(parent, ax, ay, az, bx, by, bz, n, sag = 0, k0 = 0) {
  for (let k = 0; k <= n; k++) {
    const u = k / n;
    const b = addOutline(new THREE.Mesh(bulbGeo, bulbMats[(k + k0) % bulbMats.length]), 0.012);
    b.position.set(ax + (bx - ax) * u, ay + (by - ay) * u - Math.sin(u * Math.PI) * sag, az + (bz - az) * u);
    parent.add(b);
  }
}
// gestreept rond dak: segmenten uit een lathe-profiel (pts: [r, y] van rand naar top), afwisselend twee kleuren
function stripedRoof(parent, pts, n, hexA, hexB, y) {
  const prof = pts.map(([r, h]) => new THREE.Vector2(r, h));
  for (let k = 0; k < n; k++) {
    const geo = new THREE.LatheGeometry(prof, 2, (k / n) * Math.PI * 2, (Math.PI * 2) / n);
    const m = new THREE.Mesh(geo, mat(k % 2 ? hexA : hexB));
    m.material.side = THREE.DoubleSide;
    m.position.y = y;
    parent.add(m);
  }
  // één omlijning om het hele dak
  const shell = createOutlinedMesh(new THREE.LatheGeometry(prof, n), new THREE.MeshBasicMaterial({ visible: false }), outlineFor(pts[0][0] * 2), false);
  shell.position.y = y;
  parent.add(shell);
}
// rand met schulpjes (halve schijfjes) onder een ronde dakrand
function scallops(parent, r, y, n, hex, size = 0.32) {
  const geo = new THREE.CircleGeometry(size, 10, Math.PI, Math.PI);
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * Math.PI * 2;
    const m = addOutline(new THREE.Mesh(geo, mat(hex)), 0.01);
    m.material.side = THREE.DoubleSide;
    m.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    m.rotation.y = -a + Math.PI / 2;
    parent.add(m);
  }
}
function signTex(text, bg, fg, w, h) {
  const canvas = signCanvas(w, h, 512);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = fg;
  fitText(ctx, text, canvas.width / 2, canvas.height / 2, canvas.width * 0.92, canvas.height * 0.8);
  return signTexture(canvas);
}
function flagOn(parent, x, y, z, hex) {
  const f = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.03), new THREE.MeshBasicMaterial({ color: hex })), 0.014);
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  f.position.x = 0.45;
  pivot.add(f);
  parent.add(pivot);
  flags.push(pivot);
  markDynamic(pivot);
  return pivot;
}

// =========================================================
// DRAAIMOLEN: platform met paardjes en twee koetsjes, middenzuil met spiegels, gestreept dak met schulprand
// =========================================================
function buildHorse(coat, mane, saddle) {
  const h = new THREE.Group();
  const coatM = mat(coat);
  const body = createOutlinedMesh(new THREE.CapsuleGeometry(0.3, 0.75, 4, 10), coatM, 0.02, false);
  body.rotation.x = Math.PI / 2;
  h.add(body);
  const neck = createOutlinedMesh(new THREE.BoxGeometry(0.26, 0.62, 0.3), coatM, 0.016, false);
  neck.position.set(0, 0.36, 0.55);
  neck.rotation.x = 0.55;
  h.add(neck);
  const head = createOutlinedMesh(new THREE.BoxGeometry(0.24, 0.26, 0.5), coatM, 0.016, false);
  head.position.set(0, 0.66, 0.82);
  head.rotation.x = 0.35;
  h.add(head);
  [-0.07, 0.07].forEach((x) => box(h, 0.06, 0.14, 0.06, coat, x, 0.83, 0.68));
  const maneM = createOutlinedMesh(new THREE.BoxGeometry(0.08, 0.55, 0.14), mat(mane), 0.012, false);
  maneM.position.set(0, 0.48, 0.46);
  maneM.rotation.x = 0.55;
  h.add(maneM);
  // poten in galop: voorbenen naar voren gebogen, achterbenen naar achteren
  [[-0.14, 0.42, -0.9], [0.14, 0.42, -0.6], [-0.14, -0.42, 0.7], [0.14, -0.42, 0.45]].forEach(([x, z, rx]) => {
    const leg = createOutlinedMesh(new THREE.BoxGeometry(0.1, 0.55, 0.1), coatM, 0.012, false);
    leg.position.set(x, -0.38, z + Math.sin(rx) * 0.15);
    leg.rotation.x = rx;
    h.add(leg);
  });
  const tail = createOutlinedMesh(new THREE.BoxGeometry(0.08, 0.45, 0.1), mat(mane), 0.012, false);
  tail.position.set(0, -0.05, -0.7);
  tail.rotation.x = -0.6;
  h.add(tail);
  const sad = createOutlinedMesh(new THREE.BoxGeometry(0.66, 0.1, 0.5), mat(saddle), 0.012, false);
  sad.position.set(0, 0.3, 0.02);
  h.add(sad);
  box(h, 0.7, 0.05, 0.08, GOLD, 0, 0.27, 0.27, false);
  return h;
}
function buildChariot(hex) {
  const c = new THREE.Group();
  box(c, 1.3, 0.12, 0.9, hex, 0, 0.06, 0);
  box(c, 1.3, 0.75, 0.12, hex, 0, 0.45, -0.4);
  [-0.62, 0.62].forEach((x) => {
    // zijpaneel als een gekrulde zwaan: een plaat met een gouden rand
    box(c, 0.1, 0.6, 0.9, hex, x, 0.38, 0);
    box(c, 0.12, 0.06, 0.92, GOLD, x, 0.7, 0, false);
  });
  box(c, 1.1, 0.12, 0.45, CREAM, 0, 0.42, -0.15);
  return c;
}

export function createCarousel() {
  const g = new THREE.Group();
  // vaste voet met een trede rondom
  cyl(g, 6.3, 6.4, 0.2, 32, 0xd9cbb4, 0, 0.1, 0); // trede 0,2 m
  const ride = new THREE.Group();
  g.add(ride);
  // draaiend platform: planken met een rode rand
  cyl(ride, 5.8, 5.8, 0.2, 32, 0xc98a4a, 0, 0.3, 0); // vloer op 0,4 m: nog een trede van 0,2 m
  cyl(ride, 5.86, 5.86, 0.14, 32, RED, 0, 0.28, 0, false);
  // middenzuil met spiegelpanelen en gouden banden
  cyl(ride, 1.15, 1.2, 4.0, 16, CREAM, 0, 2.5, 0);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const p = box(ride, 0.62, 1.1, 0.06, 0xbfe3ef, Math.cos(a) * 1.17, 2.7, Math.sin(a) * 1.17);
    p.rotation.y = -a + Math.PI / 2;
    const fr = box(ride, 0.76, 1.24, 0.04, GOLD, Math.cos(a) * 1.15, 2.7, Math.sin(a) * 1.15, false);
    fr.rotation.y = -a + Math.PI / 2;
  }
  cyl(ride, 1.25, 1.25, 0.18, 16, GOLD, 0, 1.6, 0, false);
  cyl(ride, 1.25, 1.25, 0.18, 16, GOLD, 0, 3.8, 0, false);
  // rondingrand (valance) met gouden lijsten, lampjes en schulpjes
  const band = new THREE.Mesh(new THREE.CylinderGeometry(6.0, 6.0, 0.85, 40, 1, true), mat(RED));
  band.material.side = THREE.DoubleSide;
  band.position.y = 4.75;
  ride.add(band);
  part(new THREE.CylinderGeometry(6.0, 6.0, 0.85, 40), new THREE.MeshBasicMaterial({ visible: false }), 12, ride, 0, 4.75, 0);
  [5.2, 4.3].forEach((y) => { // gouden lijsten: ringen (geen dichte schijf onder het dak)
    const t = new THREE.TorusGeometry(6.04, 0.07, 6, 64);
    t.rotateX(Math.PI / 2);
    part(t, GOLD, 0.3, ride, 0, y, 0, false);
  });
  bulbRing(ride, 6.1, 4.75, 40);
  scallops(ride, 6.02, 4.3, 40, CREAM, 0.3);
  // plafond onder het dak
  const ceil = new THREE.Mesh(new THREE.CircleGeometry(6.0, 40), new THREE.MeshBasicMaterial({ color: 0xead8b4 })); // licht plafond (van onderen nooit in de schaduw)
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = 5.16;
  ride.add(ceil);
  // dak: licht doorbuigend, rood-wit, met een koepeltje en vlag
  stripedRoof(ride, [[6.3, 0], [4.6, 0.75], [2.4, 1.6], [0.95, 2.1], [0.001, 2.2]], 16, CREAM, RED, 5.15);
  cyl(ride, 0.75, 0.9, 0.7, 12, CREAM, 0, 7.6, 0);
  part(new THREE.ConeGeometry(0.95, 0.8, 12), RED, 1.9, ride, 0, 8.35, 0);
  part(new THREE.SphereGeometry(0.22, 10, 8), GOLD, 0.44, ride, 0, 8.85, 0);
  const mast = cyl(ride, 0.04, 0.04, 1.0, 6, INKWOOD, 0, 9.3, 0, false);
  flagOn(ride, 0, 9.65, 0, 0xffd23f);
  void mast;
  // paardjes op gouden palen (buitenste ring) en twee koetsjes binnen
  const coats = [[0xf6f2ea, 0xe8b43a, 0x3f78a8], [0x3a2a22, 0xf6f2ea, RED], [0x8a5a33, 0x3a2a22, 0x6cc04a], [0xb8b2aa, 0x5a5650, 0xe07ab8]];
  const N = 10;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2;
    const r = 4.5;
    const pole = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.8, 8), mat(GOLD)), 0.014);
    pole.position.set(Math.cos(a) * r, 2.3, Math.sin(a) * r);
    ride.add(pole);
    const [coat, mane, saddle] = coats[k % coats.length];
    const horse = buildHorse(coat, mane, saddle);
    const holder = new THREE.Group();
    holder.position.set(Math.cos(a) * r, 1.45, Math.sin(a) * r);
    holder.rotation.y = -a; // neus in de draairichting
    holder.add(horse);
    compact(holder);
    ride.add(holder);
    bobbers.push({ obj: holder, base: 1.45, amp: 0.3, speed: 2.4, phase: k * 1.3 });
    markDynamic(holder);
  }
  [0, Math.PI].forEach((a, i) => {
    const ch = buildChariot(i ? 0x3f78a8 : 0x6cc04a);
    ch.position.set(Math.cos(a + 0.3) * 2.6, 0.4, Math.sin(a + 0.3) * 2.6);
    ch.rotation.y = -a - 0.3 + Math.PI;
    ride.add(ch);
  });
  compact(ride, new Set([...bobbers.map((b) => b.obj), ...flags]));
  spinners.push({ obj: ride, speed: 0.45, axis: 'y' });
  markDynamic(ride);
  const light = new THREE.PointLight(0xffd08a, 0, 22, 1.6);
  light.position.set(0, 4.2, 0);
  g.add(light);
  g.userData.nightLight = light;
  return tagMap(g, 'leisure');
}

// =========================================================
// REUZENRAD: A-bokken met schoren, dubbele velg met vakwerk, naaf met ster, open bakjes met een dakje, instapvlonder
// =========================================================
export function createFerrisWheel() {
  const g = new THREE.Group();
  const R = 7.0;
  const hubY = 9.2; // het laagste bakje hangt net boven de instapvlonder
  const steel = 0x7a838c;
  // instapvlonder met trapje onder het laagste bakje
  box(g, 4.6, 0.4, 3.2, 0xc98a4a, 0, 0.2, 0); // vlonder op 0,4 m met een trede van 0,2 m
  [-1, 1].forEach((s) => box(g, 4.6, 0.6, 0.08, CREAM, 0, 0.7, s * 1.56, false));
  box(g, 1.2, 0.2, 0.8, 0xc98a4a, 2.9, 0.1, 0);
  // A-bokken: poten van de voet naar de as, kruisschoren, dwarsbalk en lagerblok
  const FOOT = 3.4;
  const legLen = Math.hypot(FOOT, hubY);
  const tilt = Math.asin(FOOT / legLen);
  [-1.45, 1.45].forEach((z) => {
    [-1, 1].forEach((side) => {
      const leg = part(new THREE.BoxGeometry(0.42, legLen + 0.2, 0.42), steel, legLen, g, side * FOOT * 0.5, hubY * 0.5, z);
      leg.rotation.z = side * tilt;
      box(g, 0.9, 0.3, 0.9, 0x9a958d, side * FOOT, 0.15, z);
    });
    [2.6, 5.4].forEach((y) => {
      const half = FOOT * (1 - y / hubY);
      box(g, half * 2, 0.22, 0.22, steel, 0, y, z, false);
    });
    // kruis tussen de twee dwarsbalken
    const a = new THREE.Vector3(-FOOT * (1 - 2.6 / hubY), 2.6, z), b = new THREE.Vector3(FOOT * (1 - 5.4 / hubY), 5.4, z);
    [[a, b], [new THREE.Vector3(-a.x, a.y, z), new THREE.Vector3(-b.x, b.y, z)]].forEach(([p, q]) => {
      const len = p.distanceTo(q);
      const br = part(new THREE.BoxGeometry(0.14, len, 0.14), steel, len, g, (p.x + q.x) / 2, (p.y + q.y) / 2, z, false);
      br.rotation.z = Math.atan2(-(q.x - p.x), q.y - p.y);
    });
    box(g, 0.9, 0.9, 0.5, 0x5a6068, 0, hubY, z);
  });
  const axleGeo = new THREE.CylinderGeometry(0.28, 0.28, 3.4, 12);
  axleGeo.rotateX(Math.PI / 2);
  part(axleGeo, 0x5a6068, 3.4, g, 0, hubY, 0, false);

  const wheel = new THREE.Group();
  wheel.position.y = hubY;
  g.add(wheel);
  const rimHex = RED;
  const SP = 12;
  [-0.85, 0.85].forEach((z) => {
    const rim = part(new THREE.TorusGeometry(R, 0.13, 6, 56), rimHex, 0.4, wheel, 0, 0, z, true);
    void rim;
    part(new THREE.TorusGeometry(R * 0.62, 0.09, 6, 44), rimHex, 0.3, wheel, 0, 0, z, true);
    // naafplaat met een gouden ster
    const disc = new THREE.CylinderGeometry(1.0, 1.0, 0.12, 16);
    disc.rotateX(Math.PI / 2);
    part(disc, CREAM, 2, wheel, 0, 0, z * 1.05);
    const star = new THREE.Shape();
    for (let k = 0; k < 10; k++) {
      const rr = k % 2 ? 0.32 : 0.78;
      const a = (k / 10) * Math.PI * 2 + Math.PI / 2;
      if (k === 0) star.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else star.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    const sg = new THREE.ExtrudeGeometry(star, { depth: 0.06, bevelEnabled: false });
    sg.translate(0, 0, -0.03);
    part(sg, GOLD, 1.6, wheel, 0, 0, z * 1.12, false);
    // spaken en vakwerk tussen binnen- en buitenring
    for (let k = 0; k < SP; k++) {
      const a = (k / SP) * Math.PI * 2;
      const sp = part(new THREE.BoxGeometry(0.1, R, 0.1), CREAM, R, wheel, Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5, z, false);
      sp.rotation.z = a - Math.PI / 2;
      const a2 = ((k + 0.5) / SP) * Math.PI * 2;
      const p = new THREE.Vector3(Math.cos(a) * R * 0.62, Math.sin(a) * R * 0.62, z);
      const q = new THREE.Vector3(Math.cos(a2) * R, Math.sin(a2) * R, z);
      const len = p.distanceTo(q);
      const tr = part(new THREE.BoxGeometry(0.07, len, 0.07), CREAM, len, wheel, (p.x + q.x) / 2, (p.y + q.y) / 2, z, false);
      tr.rotation.z = Math.atan2(-(q.x - p.x), q.y - p.y);
      // lampjes langs de spaak
      for (let b = 1; b <= 3; b++) {
        const bl = addOutline(new THREE.Mesh(bulbGeo, bulbMats[(k + b) % bulbMats.length]), 0.012);
        bl.position.set(Math.cos(a) * R * (b / 3.4), Math.sin(a) * R * (b / 3.4), z * 1.12);
        wheel.add(bl);
      }
    }
    for (let k = 0; k < 36; k++) {
      const a = (k / 36) * Math.PI * 2;
      const bl = addOutline(new THREE.Mesh(bulbGeo, bulbMats[k % bulbMats.length]), 0.012);
      bl.position.set(Math.cos(a) * R, Math.sin(a) * R, z * 1.2);
      wheel.add(bl);
    }
  });
  // dwarsstangen tussen de twee velgen, met aan elk een bakje
  const cars = [0xffd23f, 0x3f9fb8, 0x6cc04a, 0xe0762f, 0xc94a8a, 0xd94e3a];
  for (let k = 0; k < SP; k++) {
    const a = (k / SP) * Math.PI * 2;
    const barGeo = new THREE.CylinderGeometry(0.07, 0.07, 1.9, 8);
    barGeo.rotateX(Math.PI / 2);
    part(barGeo, 0x5a6068, 1.9, wheel, Math.cos(a) * R, Math.sin(a) * R, 0, false);
    const hang = new THREE.Group();
    hang.position.set(Math.cos(a) * R, Math.sin(a) * R, 0);
    wheel.add(hang);
    // bakje: open kuip met een bankje, ophangbeugels en een puntdakje
    const hex = cars[k % cars.length];
    [-0.62, 0.62].forEach((z) => box(hang, 0.06, 0.95, 0.06, 0x5a6068, 0, -0.47, z, false));
    box(hang, 1.25, 0.55, 1.3, hex, 0, -1.15, 0);
    box(hang, 1.35, 0.08, 1.4, CREAM, 0, -0.85, 0, false);
    box(hang, 1.0, 0.12, 0.4, CREAM, 0, -0.9, -0.35, false);
    const roofG = new THREE.ConeGeometry(1.0, 0.45, 4);
    roofG.rotateY(Math.PI / 4);
    part(roofG, hex, 1.4, hang, 0, 0.15, 0);
    compact(hang);
    hangers.push({ obj: hang, wheel });
    markDynamic(hang);
  }
  compact(wheel, new Set(hangers.filter((h) => h.wheel === wheel).map((h) => h.obj)));
  spinners.push({ obj: wheel, speed: 0.16, axis: 'z' });
  markDynamic(wheel);
  const light = new THREE.PointLight(0xffc870, 0, 34, 1.5);
  light.position.set(0, hubY, 3);
  g.add(light);
  g.userData.nightLight = light;
  return tagMap(g, 'leisure');
}

// =========================================================
// CIRCUSTENT: gestreepte wand, doorhangend dak met schulprand en lampjes, ingang met luifel, scheerlijnen, vlaggen
// =========================================================
export function createBigTop() {
  const g = new THREE.Group();
  const R = 5.8;
  const wallH = 2.9;
  for (let k = 0; k < 16; k++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(R, R, wallH, 3, 1, true, (k / 16) * Math.PI * 2, (Math.PI * 2) / 16), mat(k % 2 ? CREAM : RED));
    seg.material.side = THREE.DoubleSide;
    seg.position.y = wallH / 2;
    g.add(seg);
  }
  part(new THREE.CylinderGeometry(R, R, wallH, 32), new THREE.MeshBasicMaterial({ visible: false }), R * 2, g, 0, wallH / 2, 0);
  // dak: hangt tussen de mast en de rand een beetje door
  stripedRoof(g, [[R + 0.5, 0], [4.6, 0.75], [3.0, 1.7], [1.4, 3.2], [0.35, 4.3], [0.001, 4.4]], 16, CREAM, RED, wallH);
  scallops(g, R + 0.52, wallH + 0.02, 32, RED, 0.34);
  bulbRing(g, R + 0.55, wallH - 0.05, 36);
  // mast met vlag en een slinger vlaggetjes naar de rand
  cyl(g, 0.12, 0.14, 1.8, 8, INKWOOD, 0, wallH + 5.1, 0, false);
  part(new THREE.SphereGeometry(0.2, 8, 6), GOLD, 0.4, g, 0, wallH + 6.05, 0, false);
  flagOn(g, 0, wallH + 5.7, 0, 0xffd23f);
  const pennantHex = [RED, 0xffd23f, 0x3f78a8, 0x6cc04a];
  const penGeo = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-0.18, 0), new THREE.Vector2(0.18, 0), new THREE.Vector2(0, -0.34)]), { depth: 0.02, bevelEnabled: false });
  [0, Math.PI / 2, Math.PI, Math.PI * 1.5].forEach((a, i) => {
    const top = new THREE.Vector3(0, wallH + 4.5, 0);
    const end = new THREE.Vector3(Math.cos(a) * (R + 0.4), wallH + 0.1, Math.sin(a) * (R + 0.4));
    for (let k = 1; k < 8; k++) {
      const u = k / 8;
      const p = top.clone().lerp(end, u);
      p.y -= Math.sin(u * Math.PI) * 0.35;
      const pen = addOutline(new THREE.Mesh(penGeo, mat(pennantHex[(k + i) % 4])), 0.008);
      pen.position.copy(p);
      pen.rotation.y = -a + Math.PI / 2;
      g.add(pen);
    }
  });
  // ingang (voorkant +z): luifel op twee palen, opgebonden flappen, donkere doorgang, naambord
  const ent = new THREE.Group();
  ent.position.z = R;
  g.add(ent);
  box(ent, 2.4, 2.5, 0.05, 0x3a1a12, 0, 1.25, 0.02, false);
  [-1, 1].forEach((s) => {
    const flap = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 2.6, 0), new THREE.Vector3(0, 0, 0), new THREE.Vector3(s * 0.7, 0, 0.35)]), mat(CREAM));
    flap.geometry.setIndex([0, 1, 2]);
    flap.geometry.computeVertexNormals();
    flap.material.side = THREE.DoubleSide;
    flap.position.set(s * 1.2, 0, 0.05);
    ent.add(addOutline(flap, 0.012));
    cyl(ent, 0.07, 0.07, 3.0, 8, INKWOOD, s * 1.5, 1.5, 1.7, false);
  });
  const awning = box(ent, 3.4, 0.14, 2.0, RED, 0, 3.0, 0.9);
  awning.rotation.x = 0.12;
  for (let k = 0; k < 5; k++) box(ent, 0.34, 0.15, 2.02, CREAM, -1.36 + k * 0.68, 3.01, 0.9, false).rotation.x = 0.12;
  bulbLine(ent, -1.7, 2.95, 1.9, 1.7, 2.95, 1.9, 8, 0.12);
  const board = box(ent, 2.6, 0.62, 0.1, 0x7a1d1d, 0, 3.55, 0.25);
  void board;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.45, 0.5), new THREE.MeshBasicMaterial({ map: signTex('CIRCUS', '#7a1d1d', '#fff3c8', 2.45, 0.5), ...SIGN_MAT_OPTS }));
  sign.position.set(0, 3.55, 0.31);
  ent.add(sign);
  // scheerlijnen met haringen
  for (let k = 0; k < 16; k++) {
    const a = ((k + 0.5) / 16) * Math.PI * 2;
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a)) - Math.PI / 2) < 0.4) continue; // niet voor de ingang
    const p = new THREE.Vector3(Math.cos(a) * (R + 0.45), wallH - 0.1, Math.sin(a) * (R + 0.45));
    const q = new THREE.Vector3(Math.cos(a) * (R + 1.9), 0.1, Math.sin(a) * (R + 1.9));
    const len = p.distanceTo(q);
    const rope = addOutline(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 4), mat(0xe8dcc0)), 0.008);
    rope.position.copy(p).add(q).multiplyScalar(0.5);
    rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize());
    g.add(rope);
    box(g, 0.1, 0.3, 0.1, INKWOOD, q.x, 0.12, q.z, false);
  }
  return tagMap(g, 'leisure');
}

// =========================================================
// EETKRAAMPJE: houten kraam met plat dak, loket en toonbank, gestreepte luifel met schulpjes en lampjes,
// naambord en een groot product op het dak (voorkant +z)
// =========================================================
const STANDS = {
  popcorn: { col: 0xd94e3a, wood: 0xf3e3c3, label: 'POPCORN' },
  candy: { col: 0xe07ab8, wood: 0xf6e6ef, label: 'COTTON CANDY' },
  hotdog: { col: 0xe0a030, wood: 0xf3e3c3, label: 'HOT DOGS' },
  apples: { col: 0x6cc04a, wood: 0xeef0dc, label: 'CANDY APPLES' }
};
function standProduct(kind) {
  const p = new THREE.Group();
  if (kind === 'popcorn') {
    part(new THREE.CylinderGeometry(0.62, 0.45, 1.0, 12), RED, 1.2, p, 0, 0.5, 0);
    for (let k = 0; k < 4; k++) part(new THREE.CylinderGeometry(0.635, 0.465, 1.0, 12, 1, true, (k / 4) * Math.PI * 2, 0.4), CREAM, 1.2, p, 0, 0.5, 0, false).children[0].material.side = THREE.DoubleSide;
    [[0, 1.05, 0], [0.25, 1.0, 0.2], [-0.25, 1.0, 0.15], [0.1, 1.0, -0.25], [-0.15, 1.12, -0.1]].forEach(([x, y, z]) => part(new THREE.SphereGeometry(0.2, 7, 6), 0xfff3c8, 0.4, p, x, y, z));
  } else if (kind === 'candy') {
    part(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 6), CREAM, 0.8, p, 0, 0.4, 0, false);
    const fluff = part(new THREE.SphereGeometry(0.62, 12, 10), 0xf7a6d8, 1.3, p, 0, 1.05, 0);
    fluff.scale.set(1, 1.2, 1);
  } else if (kind === 'apples') {
    const apple = part(new THREE.SphereGeometry(0.6, 12, 10), 0xc8321f, 1.2, p, 0, 0.6, 0);
    apple.scale.set(1, 0.92, 1);
    part(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 6), 0xd9b07a, 0.7, p, 0, 1.25, 0, false);
    part(new THREE.BoxGeometry(0.28, 0.06, 0.16), 0x4a8a3a, 0.3, p, 0.15, 1.2, 0, false).rotation.z = 0.5;
  } else {
    const bun = part(new THREE.CapsuleGeometry(0.28, 1.2, 4, 8), 0xe0a04a, 1.4, p, 0, 0.35, 0);
    bun.rotation.z = Math.PI / 2;
    const sausage = part(new THREE.CapsuleGeometry(0.16, 1.5, 4, 8), 0xb8432f, 1.6, p, 0, 0.55, 0, false);
    sausage.rotation.z = Math.PI / 2;
    part(new THREE.BoxGeometry(1.1, 0.05, 0.1), 0xf4c430, 1.1, p, 0, 0.68, 0, false);
  }
  return p;
}
export function createFoodStand(kind) {
  const cfg = STANDS[kind] ?? STANDS.popcorn;
  const g = new THREE.Group();
  const W = 3.6, D = 2.4, H = 2.9;
  // kast: achterwand, zijwanden, onderkast met toonbank
  box(g, W, H, 0.14, cfg.col, 0, H / 2, -D / 2 + 0.07);
  [-1, 1].forEach((s) => box(g, 0.14, H, D, cfg.col, s * (W / 2 - 0.07), H / 2, 0));
  box(g, W - 0.28, 1.0, 0.14, cfg.wood, 0, 0.5, D / 2 - 0.1);
  for (let k = 0; k < 5; k++) box(g, 0.05, 0.9, 0.02, cfg.col, -1.4 + k * 0.7, 0.5, D / 2 - 0.02, false); // planken
  box(g, W + 0.1, 0.1, 0.6, 0xd9b07a, 0, 1.05, D / 2 - 0.05); // toonbank 1,05 m
  box(g, W - 0.3, 1.5, 0.05, 0x3a2a22, 0, 1.8, -D / 2 + 0.16, false); // donker interieur
  // spullen op de toonbank
  [-1.1, -0.7, 1.0].forEach((x, i) => part(new THREE.CylinderGeometry(0.1, 0.08, 0.22, 8), [0xffffff, cfg.col, 0xffd23f][i], 0.25, g, x, 1.22, D / 2 - 0.1));
  // plat dak met overstek en een crème lijst
  box(g, W + 0.5, 0.18, D + 0.5, cfg.wood, 0, H + 0.09, 0.1);
  box(g, W + 0.56, 0.12, 0.08, CREAM, 0, H + 0.02, D / 2 + 0.36, false);
  // gestreepte luifel boven het loket, met schulpjes en lampjes
  const aw = new THREE.Group();
  aw.position.set(0, H - 0.05, D / 2 + 0.05);
  aw.rotation.x = 0.42;
  g.add(aw);
  const n = 7;
  for (let k = 0; k < n; k++) box(aw, W / n, 0.06, 1.1, k % 2 ? CREAM : cfg.col, -W / 2 + (k + 0.5) * (W / n), 0, 0.55, false);
  part(new THREE.BoxGeometry(W, 0.06, 1.1), new THREE.MeshBasicMaterial({ visible: false }), W, aw, 0, 0, 0.55);
  const scGeo = new THREE.CircleGeometry(W / n / 2, 8, Math.PI, Math.PI);
  for (let k = 0; k < n; k++) {
    const sc = addOutline(new THREE.Mesh(scGeo, mat(k % 2 ? CREAM : cfg.col)), 0.008);
    sc.material.side = THREE.DoubleSide;
    sc.position.set(-W / 2 + (k + 0.5) * (W / n), -0.02, 1.1);
    sc.rotation.x = -0.42;
    aw.add(sc);
  }
  bulbLine(aw, -W / 2 + 0.15, -0.08, 1.05, W / 2 - 0.15, -0.08, 1.05, 9, 0.0);
  // naambord op de dakrand en het grote product erop
  box(g, W - 0.2, 0.7, 0.12, cfg.wood, 0, H + 0.55, D / 2 + 0.2);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.4, 0.58), new THREE.MeshBasicMaterial({ map: signTex(cfg.label, '#fffaf0', '#b8243a', W - 0.4, 0.58), ...SIGN_MAT_OPTS }));
  sign.position.set(0, H + 0.55, D / 2 + 0.27);
  g.add(sign);
  const prod = standProduct(kind);
  prod.position.set(0, H + 0.95, -0.35); // boven het naambord uit
  g.add(prod);
  return tagMap(g, 'leisure');
}

// bewegen: draaimolen en reuzenrad draaien, paardjes op en neer, bakjes blijven hangen, vlaggen wapperen
export function updateFairRides(elapsed) {
  spinners.forEach((s) => { s.obj.rotation[s.axis] = elapsed * s.speed; });
  bobbers.forEach((b) => { b.obj.position.y = b.base + Math.sin(elapsed * b.speed + b.phase) * b.amp; });
  hangers.forEach((h) => { h.obj.rotation.z = -h.wheel.rotation.z; });
  flags.forEach((f, i) => { f.rotation.y = Math.sin(elapsed * 3 + i) * 0.35; });
}
