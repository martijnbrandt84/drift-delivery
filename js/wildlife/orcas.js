import * as THREE from 'three';
import { scene, makeToonMat, createOutlinedMesh } from '../core/scene-setup.js';
import { WATER_LEVEL } from '../world/roads.js';
import { ISLAND_CENTER, getCoastRadius } from '../world/landscape.js';
import { spawnParticle } from '../core/effects.js';
import { makeBodyGeo, bakeBodyTexture, hitLocal } from './animal-kit.js';
import { markDynamic } from '../core/static.js';

// =========================================================
// ORKA'S: zwemmen rond het eiland, laten hun rugvin zien
// en springen af en toe hoog uit het water.
// =========================================================
const orcaBlackMat = makeToonMat(0x1d1f24);
const orcaWhiteMat = makeToonMat(0xf4f4f0);
const orcaEyeMat = makeToonMat(0x0b0c0f);

// Lijf uit een vorm: vol en rond bij de kop, naar achteren smal en zijdelings plat uitlopend naar de staart.
// Het zwart-witpatroon is een textuur met scherpe randen: witte kin en buik die achter opzwiept langs de flank,
// de witte vlek achter het oog en het grijze zadel achter de rugvin.
const orcaBodyGeo = makeBodyGeo({
  len: 3.6, h: 1.05, w: 1.15, segW: 48, segH: 30, keepUV: true,
  hBumps: [[-0.55, -0.95, 0.55], [0.06, 0.4, 0.5]],
  wBumps: [[-0.75, -0.95, 0.6], [0.05, 0.3, 0.5]],
  lifts: [[0.08, -0.85, 0.35], [-0.05, 0.95, 0.25]],
  colorAt: (x, y, z, c) => c.set(0xffffff)
});
const orcaPatternMat = (() => {
  const black = new THREE.Color(0x1d1f24);
  const white = new THREE.Color(0xf4f4f0);
  const grey = new THREE.Color(0xa4a9b0);
  const bump = (v, c, w) => Math.exp(-((v - c) * (v - c)) / (w * w));
  return makeToonMat(0xffffff, { map: bakeBodyTexture((x, y, z, c) => {
    c.copy(black);
    // buik, en de witte vlek die achter langs de flank omhoog zwiept
    const bellyLine = -0.42 + 0.42 * bump(z, -0.42, 0.18);
    if (y < bellyLine && z > -0.7) c.copy(white);
    if (y < -0.3 && z > 0.6 && z < 0.95) c.copy(white); // witte onderkaak; het puntje van de snuit blijft zwart
    if (z > 0.95) c.copy(black);
    // oogvlek: langwerpig, schuin omhoog naar achteren, boven en achter het oog
    // oogvlek: een rond-ovale vlek (niet langgerekt), licht schuin omhoog naar achteren
    const ex = (z - 0.62) / 0.12;
    const ey = (y - 0.27 - (0.62 - z) * 0.3) / 0.16;
    if (Math.abs(x) > 0.35 && ex * ex + ey * ey < 1) c.copy(white);
    // grijs zadel achter de rugvin: een zachte halve maan over de rug
    const sz = (z + 0.28) / 0.2;
    const sy = (y - 1.0) / 0.32;
    if (sz * sz + sy * sy < 1 && y > 0.7) c.copy(grey);
  }, 1024, 512) });
})();
// Rugvin: hoog en licht naar achteren gebogen, met afgeronde randen
const orcaFinGeo = (() => {
  const sh = new THREE.Shape();
  sh.moveTo(-0.95, 0);
  sh.quadraticCurveTo(-0.2, 0.9, 0.15, 2.15);
  sh.quadraticCurveTo(0.35, 1.0, 0.8, 0);
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -0.08);
  g.rotateY(-Math.PI * 0.5);
  return g;
})();
// Staartvin: twee brede, licht naar achteren gebogen lobben met een inkeping in het midden
const orcaFlukeGeo = (() => {
  const sh = new THREE.Shape();
  sh.moveTo(0, 0.15);
  sh.quadraticCurveTo(0.7, 0.25, 1.35, -0.45);
  sh.quadraticCurveTo(0.8, -0.35, 0.1, -0.55);
  sh.lineTo(0, -0.42);
  sh.lineTo(-0.1, -0.55);
  sh.quadraticCurveTo(-0.8, -0.35, -1.35, -0.45);
  sh.quadraticCurveTo(-0.7, 0.25, 0, 0.15);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -0.05);
  g.rotateX(Math.PI / 2);
  return g;
})();
function createOrca() {
  const g = new THREE.Group();
  const body = createOutlinedMesh(orcaBodyGeo, orcaPatternMat, 0.05);
  g.add(body);
  // eigen oog, geen comic-oog: de witte oogvlek leest al als oog. Een klein glanzend zwart ovaaltje op de
  // huid, aan de voorrand van de witte vlek, zoals bij een echte orka
  [-1, 1].forEach((sd) => {
    const hit = hitLocal(orcaBodyGeo, new THREE.Vector3(0, 0.2, 2.82), new THREE.Vector3(sd, 0, 0.15).normalize());
    if (!hit) return;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), orcaEyeMat);
    eye.scale.set(1.35, 0.85, 0.35);
    eye.position.copy(hit.point).addScaledVector(hit.normal, 0.01);
    eye.lookAt(eye.position.clone().add(hit.normal));
    g.add(eye);
  });
  const fin = createOutlinedMesh(orcaFinGeo, orcaBlackMat, 0.04);
  fin.position.set(0, 0.88, -0.2);
  g.add(fin);
  // borstvinnen: ronde peddels laag aan de voorkant
  [-1, 1].forEach((side) => {
    const flipperGeo = new THREE.SphereGeometry(1, 16, 10);
    flipperGeo.scale(0.62, 0.1, 0.38); // eerst op maat, dan omlijnen
    const flipper = createOutlinedMesh(flipperGeo, orcaBlackMat, 0.025, false);
    flipper.position.set(side * 1.15, -0.55, 1.2);
    flipper.rotation.set(0.25, side * 0.5, side * -0.45);
    g.add(flipper);
  });
  // staart met horizontale vinnen
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 0.12, -3.35);
  const flukes = createOutlinedMesh(orcaFlukeGeo, orcaBlackMat, 0.03, false);
  flukes.position.z = -0.1;
  tailGroup.add(flukes);
  g.add(tailGroup);
  g.userData.tail = tailGroup;
  return g;
}

// Zwemroutes: banen rond het eiland op een vaste afstand buiten de kust
function makeOrca(theta0, offset, speed, dir, scale) {
  const mesh = createOrca();
  mesh.scale.setScalar(scale);
  scene.add(mesh);
  markDynamic(mesh); // beweegt (zie core/static.js)
  return {
    mesh, theta: theta0, offset, speed, dir, scale,
    phase: Math.random() * 10,
    breachTimer: 12 + Math.random() * 30,
    breachT: -1,
    lastY: 0
  };
}

const orcas = [
  // Een groepje van drie dicht bij elkaar, plus twee losse orka's elders
  makeOrca(1.2, 42, 5.5, 1, 1.0),
  makeOrca(1.17, 50, 5.5, 1, 0.85),
  makeOrca(1.23, 38, 5.5, 1, 0.7),
  makeOrca(-0.4, 60, 6.5, -1, 1.05),
  makeOrca(2.9, 48, 5.0, -1, 0.95)
];

const tmpPos = new THREE.Vector3();

function posOnRoute(o, theta) {
  const r = getCoastRadius(theta) + o.offset;
  return { x: ISLAND_CENTER.x + Math.cos(theta) * r, z: ISLAND_CENTER.z + Math.sin(theta) * r };
}

export function updateOrcas(elapsed, dt, px, pz) {
  for (let i = 0; i < orcas.length; i++) {
    const o = orcas[i];
    const r0 = getCoastRadius(o.theta) + o.offset;
    o.theta += ((o.speed * dt) / r0) * o.dir;
    const p = posOnRoute(o, o.theta);
    const ahead = posOnRoute(o, o.theta + 0.01 * o.dir);
    const yaw = Math.atan2(ahead.x - p.x, ahead.z - p.z);

    // Normaal zwemmen: rustig op en neer — de rugvin snijdt regelmatig door het water
    const swim = Math.sin(elapsed * 0.55 + o.phase);
    let y = WATER_LEVEL - 1.05 * o.scale + swim * 0.75 * o.scale - (swim < -0.4 ? 1.2 : 0);
    let pitch = -Math.cos(elapsed * 0.55 + o.phase) * 0.12;

    // Af en toe een sprong
    o.breachTimer -= dt;
    if (o.breachT < 0 && o.breachTimer <= 0) {
      o.breachT = 0;
      o.breachTimer = 20 + Math.random() * 40;
    }
    if (o.breachT >= 0) {
      o.breachT += dt / 2.2;
      const t = o.breachT;
      if (t >= 1) {
        o.breachT = -1;
      } else {
        y = WATER_LEVEL - 1.6 + Math.sin(t * Math.PI) * 6.2 * o.scale;
        pitch = THREE.MathUtils.lerp(-0.9, 1.0, t);
        const wasUnder = o.lastY < WATER_LEVEL;
        const isUnder = y < WATER_LEVEL;
        // Plons bij het uitspringen en weer neerkomen (alleen als de speler in de buurt is)
        if (wasUnder !== isUnder && Math.hypot(px - p.x, pz - p.z) < 160) {
          for (let k = 0; k < 10; k++) {
            tmpPos.set(p.x + (Math.random() - 0.5) * 3, WATER_LEVEL + 0.2, p.z + (Math.random() - 0.5) * 3);
            spawnParticle(tmpPos, 'splash', 1.6);
          }
        }
      }
    }

    // spuiten: als de rug boven water komt, een fontein van nevel uit het blaasgat (alleen in de buurt)
    if (o.breachT < 0 && swim > 0.92 && o.lastSwim <= 0.92 && Math.hypot(px - p.x, pz - p.z) < 170) {
      const bx = p.x + Math.sin(yaw) * 1.6 * o.scale;
      const bz = p.z + Math.cos(yaw) * 1.6 * o.scale;
      // een smalle, rechte zuil van nevel die bovenin uitwaaiert (geen spetters alle kanten op)
      for (let k = 0; k < 9; k++) {
        const top = k / 8;
        tmpPos.set(bx + (Math.random() - 0.5) * 0.25 * (0.4 + top), WATER_LEVEL + 0.5 + k * 0.32 * o.scale, bz + (Math.random() - 0.5) * 0.25 * (0.4 + top));
        spawnParticle(tmpPos, 'smoke', (0.45 + top * 0.9) * o.scale);
      }
    }
    o.lastSwim = swim;
    o.mesh.position.set(p.x, y, p.z);
    o.mesh.rotation.order = 'YXZ';
    o.mesh.rotation.set(pitch, yaw, Math.sin(elapsed * 0.8 + o.phase) * 0.06);
    o.mesh.userData.tail.rotation.x = Math.sin(elapsed * 2.6 + o.phase) * 0.35;
    o.lastY = y;
  }
}
