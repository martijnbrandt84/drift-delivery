// HOUTEN ACHTBAAN (Timberline, Pinewood Fair): wit vakwerk, een houten baan met rode rails en een rode trein die
// rondrijdt. De baan volgt een gesloten kromme door controlepunten (lokaal: x, z, hoogte boven de grond); de trein
// gaat langzaam door het station en de optakeling, en rijdt daarna op zijn vaart (hoogteverschil).
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, makeToonMat, createOutlinedMesh, addOutline } from '../core/scene-setup.js';
import { hardColliders } from '../physics/demolition.js';
import { markDynamic } from '../core/static.js';

const STEP = 0.4; // afstand tussen de baanpunten (m)
const GAUGE = 0.62; // halve afstand tussen de rails
const BENT = 2.3; // afstand tussen de steunen
const CAR_LEN = 2.3;

export const coasterTrains = []; // (ook voor tests)
const trains = coasterTrains;

// Een balk (doos) tussen twee punten, als geometrie (om samen te voegen)
function beamGeo(a, b, w, d = w) {
  const len = a.distanceTo(b);
  const geo = new THREE.BoxGeometry(w, len, d);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const dir = b.clone().sub(a).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  geo.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
  return geo;
}

// Een rechthoekig profiel (breedte w, hoogte h) langs de baanpunten
function sweepGeo(frames, w, h, yOff = 0, lateral = 0) {
  const pos = [];
  const idx = [];
  const n = frames.length;
  frames.forEach((f) => {
    const c = f.p.clone().addScaledVector(f.n, lateral).addScaledVector(f.u, yOff);
    const corners = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
    corners.forEach(([a, b]) => {
      const v = c.clone().addScaledVector(f.n, a).addScaledVector(f.u, b);
      pos.push(v.x, v.y, v.z);
    });
  });
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    for (let k = 0; k < 4; k++) {
      const a = i * 4 + k, b = i * 4 + ((k + 1) % 4), c = j * 4 + ((k + 1) % 4), d = j * 4 + k;
      idx.push(a, d, b, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Een wagentje van de trein (lokaal: rijrichting +z)
function buildCar(front, bodyMat, trimMat, seatMat) {
  const g = new THREE.Group();
  const body = createOutlinedMesh(new THREE.BoxGeometry(1.45, 0.6, CAR_LEN - 0.25), bodyMat, 0.02, false);
  body.position.y = 0.55;
  g.add(body);
  const rim = createOutlinedMesh(new THREE.BoxGeometry(1.55, 0.1, CAR_LEN - 0.15), trimMat, 0.012, false);
  rim.position.y = 0.88;
  g.add(rim);
  [-0.45, 0.45].forEach((sz) => {
    const seat = createOutlinedMesh(new THREE.BoxGeometry(1.2, 0.45, 0.14), seatMat, 0.012, false);
    seat.position.set(0, 1.05, sz - 0.3);
    g.add(seat);
  });
  if (front) {
    const nose = createOutlinedMesh(new THREE.BoxGeometry(1.45, 0.75, 0.35), trimMat, 0.015, false);
    nose.position.set(0, 0.65, CAR_LEN / 2 - 0.1);
    g.add(nose);
  }
  // (voorlopig zonder passagiers)
  // wielen
  [-0.55, 0.55].forEach((sx) => [-0.6, 0.6].forEach((sz) => {
    const wgeo = new THREE.CylinderGeometry(0.14, 0.14, 0.12, 10);
    wgeo.rotateZ(Math.PI / 2);
    const wh = addOutline(new THREE.Mesh(wgeo, makeToonMat(0x2f3638)), 0.01);
    wh.position.set(sx, 0.14, sz);
    g.add(wh);
  }));
  return g;
}

/**
 * Bouw een houten achtbaan.
 * parent: groep van het perceel (lokale coördinaten), toWorld(lx, lz) voor botsranden
 * pts: [[x, z, h], ...] gesloten lus; lift en station: [eerste, laatste] controlepunt (index in pts)
 */
export function buildWoodenCoaster(parent, toWorld, { pts, lift, station, groundY = 0, name = 'Timberline' }) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, z, h]) => new THREE.Vector3(x, groundY + h, z)), true, 'centripetal');
  const L = curve.getLength();
  const n = Math.round(L / STEP);
  const frames = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);
    const nrm = new THREE.Vector3().crossVectors(tan, up).normalize();
    const u = new THREE.Vector3().crossVectors(nrm, tan).normalize();
    frames.push({ p, t: tan, n: nrm, u, s: i * STEP });
  }
  // controlepunt -> fractie van de lengte (dichtstbijzijnde baanpunt)
  const fracOf = (i) => {
    const [x, z, h] = pts[i];
    let best = 0, bd = Infinity;
    frames.forEach((f, j) => { const d = (f.p.x - x) ** 2 + (f.p.z - z) ** 2 + (f.p.y - groundY - h) ** 2; if (d < bd) { bd = d; best = j; } });
    return frames[best].s / L;
  };
  lift = [fracOf(lift[0]), fracOf(lift[1])];
  station = [fracOf(station[0]), fracOf(station[1])];

  const deckMat = makeToonMat(0x7a5232);
  const railMat = makeToonMat(0xc8321f);
  const whiteMat = makeToonMat(0xf6f2ea);
  const chainMat = makeToonMat(0x2f3638);

  // baan: een houten bed met twee rode rails erop
  const deck = createOutlinedMesh(sweepGeo(frames, 1.7, 0.28, -0.28), deckMat, 0.03, false);
  parent.add(deck);
  [-GAUGE, GAUGE].forEach((lat) => parent.add(createOutlinedMesh(sweepGeo(frames, 0.16, 0.16, -0.06, lat), railMat, 0.014, false)));
  // optakelketting
  const liftFrames = frames.filter((f) => f.s / L >= lift[0] && f.s / L <= lift[1]);
  if (liftFrames.length > 2) {
    const chainGeo = sweepGeo(liftFrames, 0.22, 0.06, -0.08);
    // open uiteinden: de lus mag niet sluiten (laatste naar eerste); haal de sluitende vlakken weg
    chainGeo.setIndex(Array.from(chainGeo.getIndex().array.slice(0, (liftFrames.length - 1) * 24)));
    parent.add(createOutlinedMesh(chainGeo, chainMat, 0.008, false));
  }

  // vakwerk eronder: per steun twee staanders, liggers om de ~2,4 m en een kruis; tussen de steunen schoren
  const parts = [];
  let prev = null;
  const collEvery = 2;
  let k = 0;
  for (let s = 0; s < L; s += BENT) {
    const f = frames[Math.min(frames.length - 1, Math.round(s / STEP))];
    const top = f.p.y - 0.42;
    const hgt = top - groundY;
    if (hgt < 0.3) { prev = null; continue; }
    const side = (sgn, y) => new THREE.Vector3(f.p.x + f.n.x * sgn * 1.05, y, f.p.z + f.n.z * sgn * 1.05);
    const bent = { l0: side(-1, groundY), l1: side(-1, top), r0: side(1, groundY), r1: side(1, top), h: hgt };
    parts.push(beamGeo(bent.l0, bent.l1, 0.22), beamGeo(bent.r0, bent.r1, 0.22));
    parts.push(beamGeo(side(-1, top), side(1, top), 0.16));
    for (let y = groundY + 2.4; y < top - 0.8; y += 2.4) parts.push(beamGeo(side(-1, y), side(1, y), 0.12));
    if (hgt > 2.5) {
      parts.push(beamGeo(side(-1, groundY + 0.3), side(1, top - 0.2), 0.1));
      parts.push(beamGeo(side(1, groundY + 0.3), side(-1, top - 0.2), 0.1));
    }
    if (prev && prev.h > 1.5 && hgt > 1.5) {
      // schoren in de lengte, aan beide kanten
      parts.push(beamGeo(prev.l0.clone().setY(groundY + 0.3), bent.l1.clone().setY(Math.min(top, prev.l1.y) - 0.2), 0.1));
      parts.push(beamGeo(prev.r0.clone().setY(groundY + 0.3), bent.r1.clone().setY(Math.min(top, prev.r1.y) - 0.2), 0.1));
    }
    if (k++ % collEvery === 0) {
      const w = toWorld(f.p.x, f.p.z);
      hardColliders.push({ x: w.x, z: w.z, r: 1.3 });
    }
    prev = bent;
  }
  // de dwarsliggers onder de rails
  for (let s = 0; s < L; s += 0.9) {
    const f = frames[Math.min(frames.length - 1, Math.round(s / STEP))];
    const a = f.p.clone().addScaledVector(f.n, -0.95).addScaledVector(f.u, -0.12);
    const b = f.p.clone().addScaledVector(f.n, 0.95).addScaledVector(f.u, -0.12);
    parts.push(beamGeo(a, b, 0.12, 0.16));
  }
  const ties = parts.splice(parts.length - Math.ceil(L / 0.9));
  const lattice = createOutlinedMesh(BufferGeometryUtils.mergeGeometries(parts), whiteMat, 0.014);
  parent.add(lattice);
  parent.add(createOutlinedMesh(BufferGeometryUtils.mergeGeometries(ties), deckMat, 0.012, false));

  // trein: drie wagentjes
  const bodyMat = makeToonMat(0xd62839);
  const trimMat = makeToonMat(0xf7ead9);
  const seatMat = makeToonMat(0x2f3638);
  const cars = [0, 1, 2].map((i) => {
    const car = buildCar(i === 0, bodyMat, trimMat, seatMat);
    parent.add(car);
    markDynamic(car);
    return car;
  });
  // hoogste punt na de optakeling (voor de vaart)
  const crest = frames.reduce((m, f) => (f.s / L >= lift[0] && f.s / L <= lift[1] + 0.03 ? Math.max(m, f.p.y) : m), -Infinity);
  trains.push({ curve, L, frames, cars, lift, station, crest, s: station[0] * L + 1, v: 2, dwell: 0, name });
  return { curve, length: L };
}

const _q = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _m = new THREE.Matrix4();
function frameAt(tr, s) {
  const i = ((Math.floor(s / STEP) % tr.frames.length) + tr.frames.length) % tr.frames.length;
  return tr.frames[i];
}

export function updateCoasters(dt) {
  const g = 9.81;
  for (const tr of trains) {
    const frac = (((tr.s % tr.L) + tr.L) % tr.L) / tr.L;
    const inLift = frac >= tr.lift[0] && frac <= tr.lift[1];
    const inStation = frac >= tr.station[0] && frac <= tr.station[1];
    const h = frameAt(tr, tr.s).p.y;
    let v;
    if (inStation) {
      // even stilstaan midden in het station, dan rustig weg
      const mid = (tr.station[0] + tr.station[1]) / 2;
      if (tr.dwell <= 0 && Math.abs(frac - mid) * tr.L < 0.3 && !tr.stopped) { tr.dwell = 4; tr.stopped = true; }
      if (tr.dwell > 0) { tr.dwell -= dt; v = 0; } else v = 2.2;
    } else if (inLift || frac < tr.lift[0]) {
      // van het station naar de optakeling en de helling op: rustig
      tr.stopped = false;
      v = inLift ? 3.2 : 2.8;
    } else {
      v = Math.max(3.5, Math.sqrt(Math.max(0, 2 * g * (tr.crest + 0.6 - h))) * 0.92);
      // remmen op het laatste rechte stuk naar het station
      const toStation = (1 - frac) * tr.L;
      if (toStation < 30) v = Math.min(v, 2.2 + toStation * 0.3);
    }
    tr.v += (v - tr.v) * Math.min(1, dt * (v < tr.v ? 6 : 3)); // remmen gaat vlotter dan optrekken
    tr.s = (tr.s + tr.v * dt) % tr.L;
    tr.cars.forEach((car, i) => {
      const s = tr.s - i * CAR_LEN;
      const f = frameAt(tr, s);
      const fa = frameAt(tr, s + 0.8);
      const fb = frameAt(tr, s - 0.8);
      car.position.copy(f.p);
      // stand in lokale coördinaten (de groep van het perceel is gedraaid): voorwaarts langs de baan, omhoog = baan-normaal
      _q.copy(fa.p).sub(fb.p).normalize();
      _x.crossVectors(f.u, _q).normalize();
      _y.crossVectors(_q, _x).normalize();
      _m.makeBasis(_x, _y, _q);
      car.quaternion.setFromRotationMatrix(_m);
    });
  }
}
