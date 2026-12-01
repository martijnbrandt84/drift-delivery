import * as THREE from 'three';
import { scene, makeToonMat, bakeOutlineScale } from '../core/scene-setup.js';
import { WATER_LEVEL, getClosestNetworkRoad } from '../world/roads.js';
import { getTerrainHeight } from '../world/terrain.js';
import { getLakeShoreRadius } from '../world/water-lots.js';
import { MOOSE_LAKE } from '../world/landscape.js';
import { birdBody, birdHead, foldedWing, flightWing, birdLeg, addBeak, featherGeo } from './bird-kit.js';
import { addEyes, kitVertexMat, createOutlinedMesh, taperTube } from './animal-kit.js';
import { markDynamic } from '../core/static.js';
import { threat, threatDist } from '../player/state.js';

// =========================================================
// REIGERS (blauwe reiger) langs de oevers van het meer en Moose Lake.
// Ze staan doodstil in het ondiepe water, sluipen af en toe een paar passen en schieten met de snavel naar
// een visje. Kom je te dichtbij, dan vliegen ze traag klapwiekend op (hals ingetrokken, poten achteruit) en
// strijken verderop langs de oever weer neer.
// =========================================================
const heronLegMat = makeToonMat(0xc9a24a);
const heronBillMat = makeToonMat(0xe0a83a);
const heronWingMat = makeToonMat(0x8193a8);
const heronFishMat = makeToonMat(0xb7c6cf);
const heronBodyGeo = birdBody({
  len: 0.3, h: 0.19, w: 0.17, breast: 0.03, taper: 0.05, tailLift: -0.02,
  colorAt: (x, y, z, c) => { c.set(0x8194aa); if (y < -0.3 && z > 0.2) c.set(0xc9cfd5); }
});
const heronHeadGeo = birdHead(0.075, (x, y, z, c) => {
  c.set(0xf4f2ec);
  if (y > 0.35 && Math.abs(x) > 0.25) c.set(0x23262b); // zwarte wenkbrauwstreep naar de kuif
}, 1.2);
const heronPlume = featherGeo(0.22, 0.04, (t, c) => c.set(0x23262b));

function createHeron() {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const body = createOutlinedMesh(heronBodyGeo, kitVertexMat, 0.018, true, false);
  body.position.set(0, 0.92, 0);
  body.rotation.x = -0.35; // schuin: borst omhoog, staart omlaag
  bodyGroup.add(body);
  // hals in een S, met de kop erop; het scharnier zit aan de borst (voor uitsteken en intrekken)
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 1.0, 0.2);
  bodyGroup.add(neckPivot);
  const neckCol = new THREE.Color(0xd6dadf);
  const neck = createOutlinedMesh(taperTube([[0, 0, 0], [0, 0.18, 0.1], [0, 0.32, 0.02], [0, 0.46, 0.08]], (t) => 0.06 - 0.025 * t, (t, c) => c.copy(neckCol), 20, 10), kitVertexMat, 0.012, false, false);
  neckPivot.add(neck);
  const head = createOutlinedMesh(heronHeadGeo, kitVertexMat, 0.012, false, false);
  head.position.set(0, 0.5, 0.1);
  neckPivot.add(head);
  addBeak(head, -0.01, 0.07, 0.24, 0.026, heronBillMat, 'dagger');
  // visje dwars in de snavel (na een geslaagde stoot)
  const fish = createOutlinedMesh(new THREE.SphereGeometry(0.05, 10, 6), heronFishMat, 0.008, false, false);
  fish.scale.set(2.4, 0.6, 0.6);
  bakeOutlineScale(fish); // lijn rondom even dik
  fish.position.set(0, -0.012, 0.25);
  fish.visible = false;
  head.add(fish);
  addEyes(head, { name: 'reiger', headW: 0.15, x: 0.04, y: 0.02, z: 0.03, r: 0.016, yaw: 1.0, embed: 0.35, onto: { geo: heronHeadGeo } });
  const plume = createOutlinedMesh(heronPlume, kitVertexMat, 0.006, false, false);
  plume.rotation.x = -2.2;
  plume.position.set(0, 0.03, -0.05);
  head.add(plume);
  // opgevouwen vleugels met donkere punten
  [-1, 1].forEach((sd) => {
    const w = foldedWing(bodyGroup, sd, 0.1, 1.0, 0.14, 0.44, 0.17, heronWingMat);
    w.rotation.x = -0.35; // zelfde schuine stand als het lijf
  });
  // vleugels om te vliegen: breed met losse slagpennen
  const wings = [-1, 1].map((sd) => {
    const pivot = flightWing(bodyGroup, sd, 0.1, 0.98, 0.05, 0.95, 0.42, heronWingMat, { fingers: 4, feathers: 5 });
    pivot.visible = false;
    return { pivot, sd };
  });
  // lange poten
  const legs = [-0.06, 0.06].map((x) => birdLeg(bodyGroup, x, 0.82, -0.02, 0.82, 0.016, heronLegMat, { toe: 0.12 }));
  root.scale.setScalar(1.0);
  return { root, bodyGroup, neckPivot, head, wings, legs, fish };
}

// Plekjes in het ondiepe water langs de oevers
function shoreSpots() {
  const out = [];
  const tryAdd = (x, z) => {
    const h = getTerrainHeight(x, z);
    if (h > WATER_LEVEL - 0.08 || h < WATER_LEVEL - 0.45) return false;
    if (getClosestNetworkRoad(x, z).marginDist < 8) return false;
    out.push({ x, z });
    return true;
  };
  for (let k = 0; k < 2500 && out.length < 40; k++) {
    if (k % 3 === 2) {
      const a = Math.random() * Math.PI * 2;
      const r = MOOSE_LAKE.r * (0.85 + Math.random() * 0.2);
      tryAdd(MOOSE_LAKE.x + Math.cos(a) * r, MOOSE_LAKE.z + Math.sin(a) * r);
    } else {
      const a = Math.random() * Math.PI * 2;
      const r = getLakeShoreRadius(a) * (0.88 + Math.random() * 0.14);
      tryAdd(Math.cos(a) * r, Math.sin(a) * r);
    }
  }
  return out;
}
const spots = shoreSpots();
export const herons = [];
for (let i = 0; i < Math.min(5, spots.length); i++) {
  const sp = spots[(i * 7) % spots.length];
  const h = createHeron();
  h.root.position.set(sp.x, getTerrainHeight(sp.x, sp.z), sp.z);
  h.root.rotation.y = Math.random() * Math.PI * 2;
  scene.add(h.root);
  markDynamic(h.root); // beweegt (zie core/static.js)
  herons.push({ ...h, state: 'stand', timer: 2 + Math.random() * 6, phase: Math.random() * 10, strikeT: 0, fly: null });
}

function pickTarget(h) {
  const p = h.root.position;
  let best = null;
  for (let k = 0; k < 20; k++) {
    const s = spots[Math.floor(Math.random() * spots.length)];
    const d = Math.hypot(s.x - p.x, s.z - p.z);
    if (d > 25 && d < 90) { best = s; break; }
  }
  return best || spots[Math.floor(Math.random() * spots.length)];
}

export function updateHerons(dt, elapsed, px, pz, playerSpeed) {
  for (const h of herons) {
    const p = h.root.position;
    const dist = Math.hypot(p.x - px, p.z - pz);
    // buiten bereik staat de reiger stil (three.js slaat hem over, zie core/static.js) en ver weg niet tekenen
    h.root.matrixWorldAutoUpdate = dist <= 170;
    h.root.visible = dist <= 220;
    if (dist > 170) continue;
    if (h.state === 'fly') {
      // opvliegen, glijden met trage slagen, neerstrijken
      const f = h.fly;
      f.t += dt / f.dur;
      const t = Math.min(1, f.t);
      const x = f.from.x + (f.to.x - f.from.x) * t;
      const z = f.from.z + (f.to.z - f.from.z) * t;
      const ground = getTerrainHeight(x, z);
      const y = Math.max(ground, WATER_LEVEL) * (1 - t) + getTerrainHeight(f.to.x, f.to.z) * t + Math.sin(t * Math.PI) * 7;
      p.set(x, y, z);
      h.root.rotation.y = Math.atan2(f.to.x - f.from.x, f.to.z - f.from.z);
      const flap = Math.sin(elapsed * 5.5 + h.phase) * (t < 0.2 || t > 0.85 ? 0.75 : 0.45);
      h.wings.forEach((w) => { w.pivot.rotation.z = w.sd * flap; });
      // poten gestrekt naar achteren, hals ingetrokken in een S naar achteren (zoals een vliegende reiger)
      h.legs.forEach((l) => { l.rotation.x = THREE.MathUtils.lerp(l.rotation.x, t > 0.85 ? 0 : 1.35, 6 * dt); });
      h.neckPivot.rotation.x = THREE.MathUtils.lerp(h.neckPivot.rotation.x, t > 0.85 ? 0 : -0.55, 6 * dt);
      h.bodyGroup.rotation.x = THREE.MathUtils.lerp(h.bodyGroup.rotation.x, t > 0.85 ? 0 : 0.35, 6 * dt);
      if (t >= 1) {
        h.state = 'stand';
        h.timer = 4 + Math.random() * 6;
        h.wings.forEach((w) => { w.pivot.visible = false; });
        h.legs.forEach((l) => { l.rotation.x = 0; });
        h.bodyGroup.rotation.x = 0;
      }
      continue;
    }
    // schrikken: opvliegen
    if (threatDist(dist) < 16 + threat.loud && playerSpeed > 1) {
      h.state = 'fly';
      h.fly = { from: { x: p.x, z: p.z }, to: pickTarget(h), t: 0, dur: 5 + Math.random() * 2 };
      h.wings.forEach((w) => { w.pivot.visible = true; });
      h.fish.visible = false;
      h.neckPivot.scale.setScalar(1);
      h.head.rotation.x = 0;
      continue;
    }
    h.timer -= dt;
    if (h.state === 'strike') {
      // snavel vooruit-omlaag en terug
      h.strikeT += dt;
      const k = h.strikeT < 0.18 ? h.strikeT / 0.18 : Math.max(0, 1 - (h.strikeT - 0.18) / 0.5);
      h.neckPivot.rotation.x = k * 1.1;
      if (h.strikeT > 0.7) {
        // de helft van de keren raak: met een visje in de snavel omhoog en doorslikken
        h.state = Math.random() < 0.5 ? 'swallow' : 'stand';
        h.strikeT = 0;
        h.timer = 3 + Math.random() * 6;
      }
      continue;
    }
    if (h.state === 'swallow') {
      h.strikeT += dt;
      const s = h.strikeT;
      h.fish.visible = s < 1.1;
      // kop omhoog en een paar keer schokken, dan zakt het visje de hals in
      h.neckPivot.rotation.x = THREE.MathUtils.lerp(h.neckPivot.rotation.x, -0.35, 6 * dt);
      h.head.rotation.x = s < 1.1 ? Math.max(0, Math.sin(s * 14)) * -0.25 : 0;
      h.neckPivot.scale.setScalar(s > 1.1 && s < 1.5 ? 1 + Math.sin((s - 1.1) / 0.4 * Math.PI) * 0.06 : 1);
      if (s > 1.8) {
        h.state = 'stand';
        h.fish.visible = false;
        h.head.rotation.x = 0;
        h.neckPivot.scale.setScalar(1);
      }
      continue;
    }
    if (h.state === 'stalk') {
      // een paar trage passen door het water
      const sp = 0.25;
      const nx = p.x + Math.sin(h.root.rotation.y) * sp * dt;
      const nz = p.z + Math.cos(h.root.rotation.y) * sp * dt;
      const gh = getTerrainHeight(nx, nz);
      if (gh < WATER_LEVEL - 0.05 && gh > WATER_LEVEL - 0.5) p.set(nx, gh, nz);
      else h.root.rotation.y += Math.PI * dt;
      const step = Math.sin(elapsed * 2.2 + h.phase);
      h.legs[0].rotation.x = Math.max(0, step) * 0.4;
      h.legs[1].rotation.x = Math.max(0, -step) * 0.4;
      h.neckPivot.rotation.x = THREE.MathUtils.lerp(h.neckPivot.rotation.x, 0.3, 3 * dt);
      if (h.timer <= 0) { h.state = Math.random() < 0.5 ? 'strike' : 'stand'; h.strikeT = 0; h.timer = 3 + Math.random() * 5; }
      continue;
    }
    // stilstaan: hals in de S, af en toe de kop schuin
    h.legs.forEach((l) => { l.rotation.x *= 1 - Math.min(1, dt * 6); });
    h.neckPivot.rotation.x = THREE.MathUtils.lerp(h.neckPivot.rotation.x, 0, 3 * dt);
    h.head.rotation.z = Math.sin(elapsed * 0.5 + h.phase) > 0.8 ? 0.25 : 0;
    if (h.timer <= 0) {
      const r = Math.random();
      h.state = r < 0.45 ? 'stalk' : r < 0.7 ? 'strike' : 'stand';
      h.strikeT = 0;
      if (h.state === 'stalk') h.root.rotation.y += (Math.random() - 0.5) * 1.5;
      h.timer = 2 + Math.random() * 4;
    }
  }
}
