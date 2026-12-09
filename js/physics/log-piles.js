import * as THREE from 'three';
import { scene, createOutlinedMesh } from '../core/scene-setup.js';
import { getTerrainHeight } from '../world/terrain.js';
import { blockByColliders } from './demolition.js';
import { markDynamic } from '../core/static.js';
import { showLines, LINE_K, screenK } from '../core/detail-lod.js';

// =========================================================
// STAPELS BOOMSTAMMEN die je overhoop kunt rijden (zagerij, brandhout bij het tuincentrum).
// Elke stam botst als een liggende cilinder. Met vaart ertegenaan stort de stapel in: de stammen rollen dwars
// weg en draaien om hun as, de bovenste tuimelen eraf. Langzaam ertegenaan is de stapel massief. Losse stammen
// kun je daarna wegduwen; ze rollen niet door gebouwen. Als je ver weg bent ligt de stapel na een tijdje weer.
// =========================================================
export const logPiles = [];

// x, y, z: midden van de onderkant van de stapel (wereld); yaw: richting van de stammen (de lengteas is de
// lokale x-as); bottom: aantal stammen in de onderste laag; rows: aantal lagen; kg: gewicht van één stam
export function createLogPile({ x, y, z, yaw, length, radius, bottom, rows, mat, outline = 0.03, kg = 300 }) {
  const axis = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const perp = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const geo = new THREE.CylinderGeometry(radius, radius, length, 9);
  geo.rotateZ(Math.PI / 2); // lengte langs de lokale x-as
  const pile = { x, y, z, yaw, axis, perp, length, radius, kg, logs: [], intact: true, t: 0, lineDist: outline * LINE_K, lines: true, groundOff: y - getTerrainHeight(x, z) };
  const spacing = radius * 2.04;
  for (let r = 0; r < rows; r++) {
    const count = bottom - r;
    for (let k = 0; k < count; k++) {
      const off = (k - (count - 1) / 2) * spacing;
      const ly = radius + r * radius * 1.74;
      const mesh = createOutlinedMesh(geo, mat, outline, true);
      mesh.rotation.order = 'YXZ';
      const home = { x: x + perp.x * off, y: y + ly, z: z + perp.z * off, roll: Math.random() * Math.PI };
      mesh.position.set(home.x, home.y, home.z);
      mesh.rotation.set(home.roll, yaw, 0);
      scene.add(mesh);
      markDynamic(mesh); // beweegt (zie core/static.js)
      pile.logs.push({ mesh, home, row: r, off, x: home.x, y: home.y, z: home.z, roll: home.roll, vx: 0, vy: 0, vz: 0, resting: true });
    }
  }
  logPiles.push(pile);
  return pile;
}

// kortste afstand (in het grondvlak) van punt (px, pz) tot de stam, en de richting van de stam naar het punt
function logContact(pile, log, px, pz) {
  const dx = px - log.x;
  const dz = pz - log.z;
  const along = THREE.MathUtils.clamp(dx * pile.axis.x + dz * pile.axis.z, -pile.length / 2, pile.length / 2);
  const cx = log.x + pile.axis.x * along;
  const cz = log.z + pile.axis.z * along;
  const ex = px - cx;
  const ez = pz - cz;
  const d = Math.hypot(ex, ez) || 0.001;
  return { d, nx: ex / d, nz: ez / d };
}

function collapse(pile, vx, vz, speed) {
  pile.intact = false;
  pile.t = 0;
  const dl = speed || 1;
  const dirPerp = (vx * pile.perp.x + vz * pile.perp.z) / dl;
  const dirAxis = (vx * pile.axis.x + vz * pile.axis.z) / dl;
  pile.logs.forEach((log) => {
    const share = 0.22 + 0.12 * log.row;
    // bovenste stammen tuimelen naar hun eigen kant van de stapel af
    const outward = log.row > 0 ? Math.sign(log.off || (Math.random() - 0.5)) * (1.2 + Math.random() * 1.4) : 0;
    const vp = dirPerp * speed * share + outward + (Math.random() - 0.5) * 0.8;
    const va = dirAxis * speed * 0.12;
    log.vx = pile.perp.x * vp + pile.axis.x * va;
    log.vz = pile.perp.z * vp + pile.axis.z * va;
    log.vy = log.row > 0 ? 0.8 + Math.random() * 1.6 : 0.3;
    log.resting = false;
  });
}

function resetPile(pile) {
  pile.intact = true;
  pile.t = 0;
  pile.logs.forEach((log) => {
    Object.assign(log, { x: log.home.x, y: log.home.y, z: log.home.z, roll: log.home.roll, vx: 0, vy: 0, vz: 0, resting: true });
    log.mesh.position.set(log.x, log.y, log.z);
    log.mesh.rotation.set(log.roll, pile.yaw, 0);
  });
}

const tmpPos = { x: 0, z: 0 };
function simulate(pile, dt) {
  const { axis, perp, radius: r, length } = pile;
  const logs = pile.logs;
  for (const log of logs) {
    if (log.resting) continue;
    const px = log.x;
    const pz = log.z;
    log.vy -= 22 * dt;
    log.x += log.vx * dt;
    log.z += log.vz * dt;
    log.y += log.vy * dt;
    // tegen een gebouw: terugkaatsen in plaats van erdoorheen
    tmpPos.x = log.x;
    tmpPos.z = log.z;
    const wall = blockByColliders(tmpPos, px, pz, r + 0.3, log.y);
    if (wall) {
      log.x = tmpPos.x;
      log.z = tmpPos.z;
      const into = log.vx * wall.x + log.vz * wall.z;
      if (into < 0) { log.vx -= 1.3 * into * wall.x; log.vz -= 1.3 * into * wall.z; }
    }
    // grond: het terrein, of een stam eronder (dan rolt hij er naar zijn kant vanaf)
    let ground = getTerrainHeight(log.x, log.z) + pile.groundOff + r;
    let slide = 0;
    for (const o of logs) {
      if (o === log || o.y > log.y - r * 0.6) continue;
      const ex = log.x - o.x;
      const ez = log.z - o.z;
      if (Math.abs(ex * axis.x + ez * axis.z) > length * 0.9) continue;
      const dp = ex * perp.x + ez * perp.z;
      if (Math.abs(dp) >= 2 * r) continue;
      const top = o.y + Math.sqrt(4 * r * r - dp * dp);
      if (top > ground) { ground = top; slide = Math.sign(dp || (Math.random() - 0.5)) * (1 - Math.abs(dp) / (2 * r)); }
    }
    if (log.y <= ground) {
      log.y = ground;
      log.vy = log.vy < -3 ? -log.vy * 0.25 : 0;
      // op de grond: in de lengte schuift een stam nauwelijks, dwars rolt hij uit
      let va = log.vx * axis.x + log.vz * axis.z;
      let vp = log.vx * perp.x + log.vz * perp.z;
      va *= Math.exp(-5 * dt);
      vp *= Math.exp(-1.7 * dt);
      vp += slide * 9 * dt; // van een andere stam af rollen
      log.vx = axis.x * va + perp.x * vp;
      log.vz = axis.z * va + perp.z * vp;
      log.roll += (vp / r) * dt;
      if (Math.abs(vp) < 0.05 && Math.abs(va) < 0.05 && Math.abs(log.vy) < 0.01 && slide === 0) log.resting = true;
    } else {
      log.roll += ((log.vx * perp.x + log.vz * perp.z) / r) * dt * 0.5;
    }
  }
  // stammen naast elkaar duwen elkaar opzij (ze liggen evenwijdig)
  for (let i = 0; i < logs.length; i++) {
    for (let j = i + 1; j < logs.length; j++) {
      const a = logs[i];
      const b = logs[j];
      if (Math.abs(a.y - b.y) > r * 1.2) continue;
      const ex = b.x - a.x;
      const ez = b.z - a.z;
      if (Math.abs(ex * axis.x + ez * axis.z) > length * 0.95) continue;
      const dp = ex * perp.x + ez * perp.z;
      if (Math.abs(dp) >= 2 * r) continue;
      const s = Math.sign(dp || 1);
      const push = (2 * r - Math.abs(dp)) / 2;
      a.x -= perp.x * push * s; a.z -= perp.z * push * s;
      b.x += perp.x * push * s; b.z += perp.z * push * s;
      const va = a.vx * perp.x + a.vz * perp.z;
      const vb = b.vx * perp.x + b.vz * perp.z;
      if ((vb - va) * s < 0) {
        const avg = (va + vb) / 2;
        a.vx += perp.x * (avg - va); a.vz += perp.z * (avg - va);
        b.vx += perp.x * (avg - vb); b.vz += perp.z * (avg - vb);
        a.resting = false;
        b.resting = false;
      }
    }
  }
  logs.forEach((log) => {
    log.mesh.position.set(log.x, log.y, log.z);
    log.mesh.rotation.set(log.roll, pile.yaw, 0);
  });
}

// Per beeld: de stapels bijwerken en kijken of de speler (mover) ertegenaan rijdt.
// mover: { x, z, y, r, vx, vz, kg }. Geeft { pushX, pushZ, brake, hit } terug voor het voertuig.
export function updateLogPiles(dt, mover) {
  const out = { pushX: 0, pushZ: 0, brake: 1, hit: null };
  const speed = Math.hypot(mover.vx, mover.vz);
  for (const pile of logPiles) {
    const far = Math.hypot(mover.x - pile.x, mover.z - pile.z);
    // lijnen smaller dan een kwart pixel niet tekenen (core/detail-lod.js)
    const lines = far < pile.lineDist * screenK();
    if (lines !== pile.lines) { pile.lines = lines; for (const log of pile.logs) showLines(log.mesh, lines); }
    if (!pile.intact) {
      pile.t += dt;
      if (pile.t > 45 && far > 45) { resetPile(pile); continue; }
      if (far < 120) simulate(pile, dt);
    }
    if (far > pile.length + 8) continue;
    for (const log of pile.logs) {
      if (Math.abs(mover.y - (log.y - pile.radius)) > 2.2) continue;
      const c = logContact(pile, log, mover.x, mover.z);
      const reach = mover.r * 0.85 + pile.radius;
      if (c.d >= reach) continue;
      const overlap = reach - c.d;
      const closing = -(mover.vx * c.nx + mover.vz * c.nz); // hoe hard de auto naar de stam toe rijdt
      if (pile.intact) {
        if (speed > 4 && closing > 2) {
          collapse(pile, mover.vx, mover.vz, speed);
          out.brake *= THREE.MathUtils.clamp(1 - (pile.kg * pile.logs.length) / (mover.kg * 6), 0.45, 0.9);
          out.hit = 'Log pile';
          break;
        }
        // langzaam: de stapel geeft niet mee
        out.pushX += c.nx * overlap;
        out.pushZ += c.nz * overlap;
        continue;
      }
      // losse stam: wegduwen (hij rolt van de auto weg)
      log.x -= c.nx * overlap;
      log.z -= c.nz * overlap;
      if (closing > 0) {
        // de stam krijgt hooguit de snelheid van de auto mee (niet bij elk beeld er nog wat bij)
        const share = mover.kg / (mover.kg + pile.kg * 1.5);
        const want = closing * share * 1.05;
        const now = -(log.vx * c.nx + log.vz * c.nz);
        if (now < want) {
          log.vx -= c.nx * (want - now);
          log.vz -= c.nz * (want - now);
          log.resting = false;
          out.brake *= 1 - Math.min(0.08, (pile.kg / mover.kg) * 0.1);
        }
      }
    }
  }
  return out;
}
