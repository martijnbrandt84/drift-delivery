import { updateDetailLod } from '../core/detail-lod.js';
import * as THREE from 'three';
import { scene, makeToonMat, bakeOutlineScale } from '../core/scene-setup.js';
import { birdBody, birdHead, flightWing, addBeak, featherGeo } from './bird-kit.js';
import { animalLeg, makeBodyGeo, furColors, kitVertexMat, addEyes, addNose, addSnout, addEar, addRoundEar, setLegPhases, taperTube, addFluffyTail, createOutlinedMesh, withOutlineScale, kitNoseMat, addLeafEar, foldLegs, lieDrop, GAITS, syncStifles } from './animal-kit.js';
import { WATER_LEVEL, getClosestNetworkRoad } from '../world/roads.js';
import { getTerrainHeight } from '../world/terrain.js';
import { iceState } from '../world/drive-surface.js';
import { getLakeShoreRadius } from '../world/water-lots.js';
import { isInsideTownFootprint } from '../world/props.js';
import { MOOSE_LAKE, ISLAND_CENTER, getIslandPolar, getCoastRadius } from '../world/landscape.js';
import { hardColliders, destructibles } from '../physics/demolition.js';
import { sound } from '../core/audio.js';
import { ANIMAL_MASS, KNOCK_STYLE, startKnock, updateKnock, shoveKnocked } from './animal-knock.js';
import { turkeys, deerList, foxes, ducks, chickens, foxDarkMat, beakYellowMat, darkHoofMat } from './wildlife.js';
import { markDynamic } from '../core/static.js';
import { threat, threatDist } from '../player/state.js';

// =========================================================
// DIEREN-GEDRAG: lopende poten, wegen/gebouwen/water mijden,
// schrikken van de auto en de toeter, herten die oversteken,
// beren die grommen — plus elanden, eekhoorns en arenden.
// =========================================================

// ---------- Botsrand-raster (gebouwen, hekken, palen) ----------
let colliderGrid = null;
function buildColliderGrid() {
  colliderGrid = new Map();
  hardColliders.forEach((c) => {
    if (c.r < 0.3) return;
    const cx0 = Math.floor((c.x - c.r) / 8);
    const cx1 = Math.floor((c.x + c.r) / 8);
    const cz0 = Math.floor((c.z - c.r) / 8);
    const cz1 = Math.floor((c.z + c.r) / 8);
    for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
      const k = cx * 100003 + cz;
      if (!colliderGrid.has(k)) colliderGrid.set(k, []);
      colliderGrid.get(k).push(c);
    }
  });
}
function hitsCollider(x, z, r) {
  const arr = colliderGrid.get(Math.floor(x / 8) * 100003 + Math.floor(z / 8));
  if (!arr) return false;
  for (let i = 0; i < arr.length; i++) {
    const c = arr[i];
    if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + r) ** 2) return true;
  }
  return false;
}

// Mag het dier op (x,z) staan? Geeft de hoogte terug of null
function standHeight(a, x, z, allowRoad) {
  const y = getTerrainHeight(x, z);
  if (a.wader) {
    if (y < WATER_LEVEL - 0.75) return null;
  } else if (y < WATER_LEVEL + 0.3) {
    return null;
  }
  if (!allowRoad) {
    const m = getClosestNetworkRoad(x, z).marginDist;
    if (m < 1.2) {
      // Staat het dier al op de weg, dan mag het altijd een stap van de weg af zetten
      const cur = getClosestNetworkRoad(a.root.position.x, a.root.position.z).marginDist;
      if (!(cur < 1.2 && m > cur)) return null;
    }
  }
  if (!a.townOk && isInsideTownFootprint(x, z, 1)) return null;
  if (hitsCollider(x, z, a.bodyR)) return null;
  return y;
}

// Probeer een stap in de richting die het dier wil (a.angle). Bij een obstakel loopt het eromheen: het kiest
// één kant en houdt die een tijdje vast (a.detourSide), zodat het langs een hek of muur loopt in plaats van heen
// en weer te schokken. De richting waarin het echt loopt staat in a.moveAng (daar draait het lijf naartoe); wat
// het wil blijft a.angle. Is er nergens ruimte, dan blijft het staan (geen gedraai op de plek).
const DETOURS = Array.from({ length: 17 }, (_, i) => 0.15 * (i + 1)); // fijne stapjes: vloeiend om een gebouw heen
function step(a, speed, dt, allowRoad = false) {
  const p = a.root.position;
  const d = speed * dt;
  const look = Math.max(d, 0.6); // een stukje vooruitkijken, zodat het dier niet pas vlak voor de muur afbuigt
  const free = (t) => standHeight(a, p.x + Math.sin(t) * look, p.z + Math.cos(t) * look, allowRoad) !== null;
  a.detourT = Math.max(0, (a.detourT || 0) - dt);
  let ang = null;
  if (free(a.angle)) {
    ang = a.angle;
  } else {
    const firstFree = (side) => {
      for (const o of DETOURS) if (free(a.angle + side * o)) return o;
      return null;
    };
    let side = a.detourT > 0 ? a.detourSide : 0;
    if (!side) {
      // nieuwe omweg: de kant met de kleinste afwijking
      const l = firstFree(-1);
      const r = firstFree(1);
      side = l === null ? 1 : r === null ? -1 : l < r ? -1 : r < l ? 1 : a.detourSide || (Math.random() < 0.5 ? -1 : 1);
    }
    let o = firstFree(side);
    if (o === null) {
      side = -side;
      o = firstFree(side);
    }
    if (o !== null) {
      ang = a.angle + side * o;
      a.detourSide = side;
      a.detourT = 1.2;
    }
  }
  let y = ang === null ? null : standHeight(a, p.x + Math.sin(ang) * d, p.z + Math.cos(ang) * d, allowRoad);
  if (y === null && a.stuck > 1.5) {
    // Vastgelopen (bijv. gespawnd op een lastige plek): toch even doorlopen, behalve het water in
    ang = a.angle;
    const gy = getTerrainHeight(p.x + Math.sin(ang) * d, p.z + Math.cos(ang) * d);
    if (gy > WATER_LEVEL + 0.2 || a.wader) y = gy;
  }
  if (y === null) {
    a.stuck += dt;
    return false;
  }
  a.stuck = 0;
  a.moveAng = ang;
  p.set(p.x + Math.sin(ang) * d, y, p.z + Math.cos(ang) * d);
  return true;
}

// Op een helling: het lijf kantelt mee (voor/achter en links/rechts), zodat geen poot in de grond verdwijnt
function alignToGround(a) {
  const p = a.root.position;
  const half = (a.bodyR || 0.6) * 1.3;
  const side = (a.bodyR || 0.6) * 0.6;
  const yaw = a.root.rotation.y;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const hF = getTerrainHeight(p.x + fx * half, p.z + fz * half);
  const hB = getTerrainHeight(p.x - fx * half, p.z - fz * half);
  const hR = getTerrainHeight(p.x + fz * side, p.z - fx * side);
  const hL = getTerrainHeight(p.x - fz * side, p.z + fx * side);
  const hC = getTerrainHeight(p.x, p.z);
  if (a.wader && hC < WATER_LEVEL) return; // in het water: zwemmend, niet kantelen
  p.y = Math.max(hC, (hF + hB + hL + hR) * 0.25);
  a.root.rotation.order = 'YXZ';
  const pitch = THREE.MathUtils.clamp(-Math.atan2(hF - hB, 2 * half), -0.45, 0.45);
  const roll = THREE.MathUtils.clamp(Math.atan2(hR - hL, 2 * side), -0.35, 0.35);
  a.root.rotation.x += (pitch - a.root.rotation.x) * 0.35;
  a.root.rotation.z += (roll - a.root.rotation.z) * 0.35;
}

// Hert: eigen manier van bewegen. Stappen in vier tellen met buigende knieen (voorknie naar achter, hak
// naar voren), en bij het vluchten grote sprongen: afzetten met de achterpoten, voorpoten vooruit gestrekt,
// zweven en landen. Kop en hals knikken mee op het ritme.
function animateDeerGait(a, speed, dt, elapsed, stride) {
  const TAU = Math.PI * 2;
  const leaping = a.bound > 0 && speed > 0;
  a.cycle = (a.cycle || 0) + speed * dt * (leaping ? stride * 0.55 : stride);
  const bg = a.bodyGroup;
  if (leaping) {
    // een sprong per cyclus: c 0..1 (0 = afzet, 0.5 = hoogste punt, 0.85 = landing)
    const c = ((a.cycle / TAU) % 1 + 1) % 1;
    const air = c < 0.85 ? Math.sin((c / 0.85) * Math.PI) : 0;
    bg.position.y = air * 0.85;
    bg.rotation.x = THREE.MathUtils.lerp(bg.rotation.x, c < 0.4 ? -0.28 : c < 0.85 ? 0.18 : 0, 10 * dt);
    a.legs.forEach((l) => {
      const reach = l.front ? (c < 0.85 ? -0.9 : 0.3) : c < 0.2 ? 0.9 : c < 0.85 ? 0.55 : -0.2;
      l.pivot.rotation.x = THREE.MathUtils.lerp(l.pivot.rotation.x, reach, 14 * dt);
      const tuck = c > 0.25 && c < 0.7 ? 1 : 0.15;
      l.knee.rotation.x = THREE.MathUtils.lerp(l.knee.rotation.x, (l.front ? 1.1 : -0.9) * tuck, 12 * dt);
    });
    return;
  }
  bg.rotation.x = THREE.MathUtils.lerp(bg.rotation.x, 0, 8 * dt);
  const amp = Math.min(0.42, speed * 0.18);
  a.legs.forEach((l) => {
    const c = a.cycle + l.phase * TAU;
    // poot naar voren tijdens het optillen, naar achteren als hij op de grond staat
    l.pivot.rotation.x = -Math.sin(c) * amp;
    const lift = Math.max(0, Math.cos(c));
    l.knee.rotation.x = l.front ? 0.06 + lift * amp * 1.3 : -(0.05 + lift * amp * 0.9);
  });
  // licht verende pas, de rug blijft rustig
  bg.position.y = THREE.MathUtils.lerp(bg.position.y, Math.abs(Math.sin(a.cycle * 2)) * Math.min(0.05, speed * 0.02), 10 * dt);
  if (a.headGroup && speed > 0) a.headGroup.rotation.y = Math.sin(a.cycle * 2) * 0.04;
}

// Hert: kop, oren en staart. In rust afwisselend grazen (kop helemaal naar de grond), opkijken en
// rondkijken met draaiende oren; bij schrik kop hoog, oren naar voren en de witte staart omhoog.
function animateDeerHead(a, speed, dt, elapsed) {
  const alert = a.alertT > 0 || a.fear > 0;
  if (!alert && speed === 0) {
    a.idleT = (a.idleT || 0) - dt;
    if (a.idleT <= 0) {
      a.idleMode = Math.random() < 0.6 ? 'graze' : 'look';
      a.idleT = a.idleMode === 'graze' ? 3 + Math.random() * 4 : 1.5 + Math.random() * 2;
      a.lookYaw = (Math.random() - 0.5) * 1.2;
    }
  }
  const grazing = !alert && speed === 0 && a.idleMode === 'graze';
  const looking = !alert && speed === 0 && a.idleMode === 'look';
  const neckX = alert ? -0.3 : grazing ? 1.85 : looking ? -0.1 : 0.15;
  const headX = alert ? 0.15 : grazing ? -0.75 + Math.sin(elapsed * 6 + a.phase) * 0.06 : 0.05;
  const headY = looking ? a.lookYaw : alert ? 0 : a.headGroup.rotation.y;
  a.neckPivot.rotation.x = THREE.MathUtils.lerp(a.neckPivot.rotation.x, neckX, (alert ? 10 : 3) * dt);
  a.headGroup.rotation.x = THREE.MathUtils.lerp(a.headGroup.rotation.x, headX, 4 * dt);
  a.headGroup.rotation.y = THREE.MathUtils.lerp(a.headGroup.rotation.y, headY, 3 * dt);
  // oren: naar voren gespitst bij schrik, anders af en toe een draai of een flap
  a.ears.forEach((ear, i) => {
    const sd = i === 0 ? -1 : 1;
    const twitch = Math.max(0, Math.sin(elapsed * 1.3 + a.phase * 5 + i * 2.1) - 0.93) * 12;
    const targetZ = -sd * (alert ? 0.35 : 0.9 - twitch * 0.4);
    const targetY = alert ? -sd * 0.2 : sd * (0.35 + Math.sin(elapsed * 0.7 + a.phase + i) * 0.3);
    ear.rotation.z = THREE.MathUtils.lerp(ear.rotation.z, targetZ, 10 * dt);
    ear.rotation.y = THREE.MathUtils.lerp(ear.rotation.y, targetY, 5 * dt);
  });
  // staart: witte vlag omhoog bij schrik en vluchten, anders laag met af en toe een zwiep
  const tailX = alert ? 2.3 : 0.25 + Math.max(0, Math.sin(elapsed * 2 + a.phase * 3) - 0.85) * 4;
  a.tail.rotation.x = THREE.MathUtils.lerp(a.tail.rotation.x, tailX, 9 * dt);
}

// Dieren met knieen (beer, eland, vos, wasbeer, bever): elk zijn eigen looppatroon (fase per poot),
// knieen die buigen bij het optillen, een verende pas (bob) en bij de zware en waggelende dieren een
// schommeling van links naar rechts (sway)
// Lopen en rennen per soort (zie GAITS in animal-kit): stap in vier tellen, en rennend elk zijn eigen gang:
// beer en vos galopperen, de eland draaft met lange passen, wasbeer en bever maken sprongetjes. Het lijf beweegt
// mee met de gang: bij galop en sprong schommelt het voor-achter en veert het een keer per pas, bij draf veert
// het licht twee keer per pas.
function animateKneeGait(a, speed, dt, stride) {
  const TAU = Math.PI * 2;
  const run = speed > (a.walk ?? 1.5) * 1.5;
  a.gallop = THREE.MathUtils.lerp(a.gallop || 0, run ? 1 : 0, 6 * dt);
  const gal = a.gallop;
  const walkPh = GAITS[a.walkGait || 'walk'];
  const runType = a.runGait || 'gallop';
  const runPh = GAITS[runType];
  const twoBeat = runType === 'trot' || runType === 'walk';
  a.cycle = (a.cycle || 0) + speed * dt * stride * (1 - gal * (twoBeat ? 0.3 : 0.5));
  // passen naar beenlengte: lange poten (eland) zwaaien minder ver uit, anders kruisen voor- en achterpoot
  const legScale = Math.min(1, 0.5 / (a.legs[0].upperLen || 0.5));
  const amp = (Math.min(0.5, speed * 0.2) * (1 - gal) + (twoBeat ? 0.4 : 0.5) * gal * Math.min(1, speed * 0.3)) * legScale;
  a.legs.forEach((l, i) => {
    const ph = walkPh[i] * (1 - gal) + runPh[i] * gal;
    const c = a.cycle + ph * TAU;
    l.pivot.rotation.x = -Math.sin(c) * amp;
    const lift = Math.max(0, Math.cos(c));
    // knie (pols) en hak buigen alleen tijdens het optillen, met mate: de achterhak minder dan de voorpols
    l.knee.rotation.x = l.front ? 0.04 + lift * amp * 1.3 : -(0.04 + lift * amp * 0.95);
  });
  const bg = a.bodyGroup;
  const moving = Math.min(1, speed * 0.6);
  const walkBob = Math.abs(Math.sin(a.cycle * 2)) * (a.bob ?? 0.04);
  const runBob = (twoBeat ? Math.abs(Math.sin(a.cycle * 2)) : 0.5 + 0.5 * Math.sin(a.cycle + 1.2)) * (a.bob ?? 0.04) * (twoBeat ? 1.5 : 3);
  if (!a.sitting) bg.position.y = THREE.MathUtils.lerp(bg.position.y, (walkBob * (1 - gal) + runBob * gal) * moving, 10 * dt);
  bg.rotation.z = THREE.MathUtils.lerp(bg.rotation.z, Math.sin(a.cycle) * (a.sway ?? 0) * moving * (1 - gal), 10 * dt);
  const pitch = twoBeat ? 0 : (runType === 'bound' ? 0.14 : 0.08);
  if (gal > 0.01 && !a.sitting && !(a.rage > 2)) bg.rotation.x = THREE.MathUtils.lerp(bg.rotation.x, Math.sin(a.cycle + 0.4) * pitch * gal, 10 * dt);
}

// Kop, oren en staart van de dieren uit de dierenset: rondkijken, snuffelen, oren die draaien en zich spitsen
// bij schrik; de wasbeer gaat af en toe rechtop zitten, de bever slaat bij schrik met zijn staart, de vos
// heft zijn staart als hij op zijn hoede is.
function animateKitHead(a, speed, dt, elapsed) {
  const alert = a.fear > 0;
  if (!alert && speed === 0) {
    a.idleT = (a.idleT || 0) - dt;
    if (a.idleT <= 0) {
      const r = Math.random();
      a.idleMode = a.canSit && r < 0.3 ? 'sit' : r < 0.65 ? 'sniff' : 'look';
      a.idleT = 1.5 + Math.random() * 3;
      a.lookYaw = (Math.random() - 0.5) * 1.3;
    }
  } else if (speed > 0) a.idleMode = 'walk';
  const looking = !alert && speed === 0 && a.idleMode === 'look';
  a.headGroup.rotation.y = THREE.MathUtils.lerp(a.headGroup.rotation.y, looking ? a.lookYaw : 0, 3 * dt);
  if (a.ears) {
    a.ears.forEach((ear, i) => {
      const base = ear.userData.baseZ || 0;
      const twitch = Math.max(0, Math.sin(elapsed * 1.4 + (a.phase || 0) * 5 + i * 2.3) - 0.94) * 10;
      ear.rotation.z = THREE.MathUtils.lerp(ear.rotation.z, alert ? base * 0.45 : base * (1 + twitch * 0.25), 10 * dt);
      ear.rotation.x = THREE.MathUtils.lerp(ear.rotation.x, alert ? -0.35 : 0, 8 * dt);
    });
  }
  if (a.canSit) {
    a.sitting = !alert && speed === 0 && a.idleMode === 'sit' && !(a.lie > 0.05) && !(a.restT > 0);
    a.bodyGroup.rotation.x = THREE.MathUtils.lerp(a.bodyGroup.rotation.x, a.sitting ? -0.7 : 0, 5 * dt);
    if (a.sitting) a.bodyGroup.position.y = THREE.MathUtils.lerp(a.bodyGroup.position.y, 0.09, 5 * dt);
  }
  if (a.tail && a.tailSlap) {
    if (alert && !a.wasAlert) a.slapT = 0.6;
    if (a.slapT > 0) {
      a.slapT -= dt;
      const k = 1 - a.slapT / 0.6;
      a.tail.rotation.x = k < 0.5 ? -1.1 * Math.sin(k * 2 * Math.PI / 2) : 0.35 * Math.sin((k - 0.5) * 2 * Math.PI);
    } else a.tail.rotation.x = THREE.MathUtils.lerp(a.tail.rotation.x, 0, 6 * dt);
  } else if (a.tail && a.species === 'fox') {
    a.tail.rotation.x = THREE.MathUtils.lerp(a.tail.rotation.x, alert ? -0.35 : 0.15, 5 * dt);
  }
  a.wasAlert = alert;
}

// Eekhoorn: huppen. Per sprong zetten de achterpoten af (naar achteren gestrekt), in de lucht kantelt het
// lijfje naar voren en steken de voorpootjes uit om te landen. Stil: alles terug in de zithouding.
function squirrelHop(s, phase, on, dt) {
  const k = Math.min(1, dt * 14);
  const c = Math.sin(phase);
  const target = on ? c : 0;
  s.bodyGroup.rotation.x += ((on ? 0.25 + c * 0.2 : 0) - s.bodyGroup.rotation.x) * k;
  s.hinds.forEach((h) => { h.rotation.x += ((on ? 0.3 + target * 0.7 : 0) - h.rotation.x) * k; });
  s.hands.forEach((h) => { h.position.z += ((on ? 0.12 - target * 0.04 : 0.1) - h.position.z) * k; h.position.y += ((on ? 0.12 + target * 0.02 : 0.15) - h.position.y) * k; });
}

// Poten laten lopen
function animateGait(a, speed, dt, elapsed, stride) {
  const kneeLegs = a.legs && a.legs[0] && a.legs[0].knee;
  if (a.gait === 'deer') animateDeerGait(a, speed, dt, elapsed, stride);
  else if (kneeLegs) animateKneeGait(a, speed, dt, stride);
  if (kneeLegs) {
    syncStifles(a.legs);
    animateRest(a, speed, dt, elapsed);
    return;
  }
  a.cycle = (a.cycle || 0) + speed * dt * stride;
  const amp = Math.min(0.75, speed * 0.16);
  if (a.legs) a.legs.forEach((l) => { l.pivot.rotation.x = Math.sin(a.cycle) * amp * l.sign; });
  if (a.bodyGroup) a.bodyGroup.position.y = Math.abs(Math.sin(a.cycle)) * Math.min(0.2, speed * 0.03) * a.bobScale;
}

// Rusten: af en toe gaat een dier liggen (poten onder het lijf gevouwen, lijf op de grond, iets op de zij,
// rustig ademen). Bij schrik of als het weer gaat lopen staat het vlot op.
function animateRest(a, speed, dt, elapsed) {
  const want = a.restT > 0 && speed === 0 && !(a.fear > 0) && !(a.alertT > 0) ? 1 : 0;
  a.lie = THREE.MathUtils.clamp((a.lie || 0) + (want ? 0.7 : -3) * dt, 0, 1);
  if (a.lie <= 0) return;
  const k = a.lie * a.lie * (3 - 2 * a.lie);
  if (a.lieDrop === undefined) a.lieDrop = lieDrop(a.legs, a.lieStyle || 'tuck');
  foldLegs(a.legs, k);
  const bg = a.bodyGroup;
  const breathe = Math.sin(elapsed * 1.6 + (a.phase || 0) * 4) * 0.012 * k;
  bg.position.y = bg.position.y * (1 - k) + (-a.lieDrop * bg.scale.y + breathe) * k;
  bg.rotation.z = bg.rotation.z * (1 - k) + (a.lieSide || 0.1) * k;
}

const angleTo = (fx, fz, tx, tz) => Math.atan2(tx - fx, tz - fz);
// zacht bijdraaien: grote draaien met de maximale snelheid, kleine correcties geleidelijk (geen schokjes)
function easeTurn(cur, target, dt, maxRate = 8) {
  let d = target - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return cur + THREE.MathUtils.clamp(d * Math.min(1, 6 * dt), -maxRate * dt, maxRate * dt);
}
function turnTowards(cur, target, rate) {
  let d = target - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return cur + THREE.MathUtils.clamp(d, -rate, rate);
}

// ---------- Toeter ----------
let hornAt = null;
export function notifyHorn(x, z) {
  hornAt = { x, z, t: 0.15 };
}

// =========================================================
// NIEUWE DIEREN
// =========================================================
const mooseFurMat = makeToonMat(0x4a3222);
const mooseDarkMat = makeToonMat(0x2e2016);
const mooseAntlerMat = makeToonMat(0xd8c49a);

// ---- Eland: hoge schouderbult, lange hangende snuit met grote neusgaten, hangkeel, brede schepgeweien
// en lange lichte poten ----
const mooseLegMat = makeToonMat(0x8b7a64);
const mooseMuzzleMat = makeToonMat(0x6a4c36); // iets lichtere snuit
const mooseBodyGeo = makeBodyGeo({
  len: 1.15, h: 0.55, w: 0.5,
  hBumps: [[0.12, 0.4, 0.5]], wBumps: [[0.05, 0.4, 0.45]],
  lifts: [[0.1, 0.42, 0.45]], tuck: [0.1, -0.1, 0.5],
  haunches: [[0.26, -0.5, 0.32], [0.12, 0.6, 0.28]],
  colorAt: furColors(0x4a3222, 0x3a2719, 0x3e2b1e)
});
// schepvormig gewei: een brede hand met enden langs de bovenrand
const moosePalmGeo = (() => {
  const s = new THREE.Shape();
  const pts = [[0, 0], [0.3, -0.08], [0.72, -0.14], [0.98, -0.04], [0.9, 0.08], [1.0, 0.2], [0.86, 0.22], [0.9, 0.38],
    [0.74, 0.34], [0.74, 0.52], [0.6, 0.42], [0.56, 0.6], [0.45, 0.44], [0.36, 0.56], [0.3, 0.36], [0.12, 0.14]];
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 3, curveSegments: 6 });
  g.translate(0, 0, -0.035);
  // schotelvorm: naar buiten en naar boven omgebogen, zoals een echte schep
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    p.setZ(i, p.getZ(i) + x * x * 0.32 + y * y * 0.18);
  }
  g.computeVertexNormals();
  return g;
})();
const createMoose = withOutlineScale(1, function createMoose() {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const torso = createOutlinedMesh(mooseBodyGeo, kitVertexMat, 0.04, true, false);
  torso.position.set(0, 1.95, -0.05);
  bodyGroup.add(torso);
  const tail = createOutlinedMesh(new THREE.SphereGeometry(0.1, 8, 6), mooseFurMat, 0.018, false, false);
  tail.scale.set(0.8, 1.3, 0.7);
  tail.position.set(0, 2.05, -1.2);
  bodyGroup.add(tail);

  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 2.2, 1.0);
  bodyGroup.add(neckPivot);
  const neck = createOutlinedMesh(new THREE.CylinderGeometry(0.24, 0.34, 0.7, 10), mooseFurMat, 0.03, false, false);
  neck.position.set(0, 0.05, 0.2);
  neck.rotation.x = 1.0;
  neckPivot.add(neck);
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.12, 0.62);
  headGroup.rotation.x = 0.35;
  neckPivot.add(headGroup);
  const skull = createOutlinedMesh(new THREE.SphereGeometry(0.26, 12, 10), mooseFurMat, 0.03, false, false);
  skull.scale.set(0.95, 1.0, 1.15);
  headGroup.add(skull);
  addSnout(headGroup, 0.2, 0.19, 0.5, mooseFurMat, 0, -0.04, 0.36, 0, 0.026);
  const muzzle = createOutlinedMesh(new THREE.SphereGeometry(0.21, 12, 10), mooseMuzzleMat, 0.026, false, false);
  muzzle.scale.set(1.0, 0.95, 1.1);
  muzzle.position.set(0, -0.05, 0.62);
  headGroup.add(muzzle);
  const lip = createOutlinedMesh(new THREE.SphereGeometry(0.14, 10, 8), mooseDarkMat, 0.02, false, false);
  lip.scale.set(1.2, 0.6, 0.85);
  lip.position.set(0, -0.19, 0.67);
  headGroup.add(lip);
  addNose(headGroup, 0, -0.02, 0.83, 1.7, mooseDarkMat, false, 'nostrils');
  addEyes(headGroup, { name: 'eland', headW: 0.49, x: 0.2, y: 0.1, z: 0.1, r: 0.055, yaw: 0.95, ringMat: mooseLegMat });
  const bell = createOutlinedMesh(new THREE.ConeGeometry(0.09, 0.42, 8), mooseDarkMat, 0.018, false, false);
  bell.rotation.x = Math.PI;
  bell.position.set(0, -0.42, 0.12);
  headGroup.add(bell);
  // eland: lange, brede oren die opzij steken, onder en achter het gewei (goed zichtbaar van voren)
  const ears = [-1, 1].map((sd) => addLeafEar(headGroup, sd, 0.22, 0.04, -0.14, 0.12, 0.5, mooseFurMat, mooseLegMat, 1.45, { turn: 0.7, back: -0.15 }));
  [-1, 1].forEach((sd) => {
    const beam = createOutlinedMesh(new THREE.CylinderGeometry(0.05, 0.07, 0.3, 7), mooseAntlerMat, 0.016, false, false);
    beam.rotation.z = -sd * 1.25;
    beam.position.set(sd * 0.22, 0.25, -0.08);
    headGroup.add(beam);
    const palm = createOutlinedMesh(moosePalmGeo, mooseAntlerMat, 0.02, false, false);
    palm.scale.set(sd * 0.78, 0.78, 0.78);
    palm.position.set(sd * 0.32, 0.29, -0.1);
    palm.rotation.set(-1.2, sd * 0.3, sd * 0.2);
    headGroup.add(palm);
  });

  const legs = [];
  [[-0.3, 0.7, true], [0.3, 0.7, true], [-0.28, -0.6, false], [0.28, -0.6, false]].forEach(([lx, lz, front]) => {
    legs.push(front
      ? animalLeg(bodyGroup, lx, 1.85, lz, 1.03, 0.8, 0.22, 0.13, 0.11, mooseFurMat, darkHoofMat, true, { lowerMat: mooseLegMat })
      : animalLeg(bodyGroup, lx, 1.9, lz, 1.1, 0.78, 0.24, 0.135, 0.11, mooseFurMat, darkHoofMat, false, { lowerMat: mooseLegMat }));
  });
  setLegPhases(legs, GAITS.walk);
  return { root, bodyGroup, neckPivot, headGroup, ears, legs, sway: 0.02, bob: 0.03, species: 'moose' };
});

const squirrelMat = makeToonMat(0xb5602c);
const squirrelBellyMat = makeToonMat(0xf7ead9);
const squirrelBodyGeo = makeBodyGeo({
  len: 0.14, h: 0.095, w: 0.085,
  hBumps: [[0.02, -0.4, 0.4]], wBumps: [[0.02, -0.4, 0.4]],
  colorAt: furColors(0xb5602c, 0x9a4d22, 0xf7ead9, 0.55, -0.35)
});
// ---- Eekhoorn: rechtop zittend lijfje, ronde kop met grote glanzende ogen in een lichte ring,
// puntoortjes, voorpootjes tegen de borst en een grote S-vormige pluimstaart ----
const createSquirrel = withOutlineScale(0.8, function createSquirrel() {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const torso = createOutlinedMesh(squirrelBodyGeo, kitVertexMat, 0.014, false, false);
  torso.position.set(0, 0.14, 0);
  torso.rotation.x = -0.45;
  bodyGroup.add(torso);
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.25, 0.1);
  bodyGroup.add(headGroup);
  const skull = createOutlinedMesh(new THREE.SphereGeometry(0.072, 12, 10), squirrelMat, 0.012, false, false);
  skull.scale.set(1, 0.95, 1.05);
  headGroup.add(skull);
  const cheeks = new THREE.Mesh(new THREE.SphereGeometry(0.05, 9, 7), squirrelBellyMat);
  cheeks.scale.set(1.3, 0.6, 0.9);
  cheeks.position.set(0, -0.03, 0.03);
  headGroup.add(cheeks);
  addSnout(headGroup, 0.042, 0.026, 0.05, squirrelMat, 0, -0.018, 0.065, 0.1, 0.01);
  addNose(headGroup, 0, -0.02, 0.095, 0.4, kitNoseMat, false, 'round');
  addEyes(headGroup, { name: 'eekhoorn', headW: 0.144, x: 0.045, y: 0.015, z: 0.04, r: 0.017, yaw: 0.95, ringMat: squirrelBellyMat, cute: true });
  [-1, 1].forEach((sd) => addEar(headGroup, sd, 0.04, 0.055, -0.02, 0.022, 0.065, squirrelMat, squirrelBellyMat, 0.2, 0.6));
  // voorpootjes tegen de borst, grote achterpoten (dij met lange voet) die bij het springen afzetten
  const hands = [];
  const hinds = [];
  [-1, 1].forEach((sd) => {
    const hand = createOutlinedMesh(new THREE.SphereGeometry(0.022, 7, 6), squirrelMat, 0.008, false, false);
    hand.scale.set(1, 1.3, 1);
    hand.position.set(sd * 0.035, 0.15, 0.1);
    bodyGroup.add(hand);
    hands.push(hand);
    const hip = new THREE.Group();
    hip.position.set(sd * 0.06, 0.08, -0.03);
    bodyGroup.add(hip);
    const haunch = createOutlinedMesh(new THREE.SphereGeometry(0.05, 9, 7), squirrelMat, 0.01, false, false);
    haunch.scale.set(0.65, 0.9, 1.2);
    haunch.position.y = -0.01;
    hip.add(haunch);
    const foot = createOutlinedMesh(new THREE.SphereGeometry(0.026, 8, 6), squirrelMat, 0.008, false, false);
    foot.scale.set(0.7, 0.4, 1.8);
    bakeOutlineScale(foot); // lijn rondom even dik
    foot.position.set(0, -0.068, 0.04);
    hip.add(foot);
    hinds.push(hip);
  });
  // grote S-vormige pluimstaart
  const tail = new THREE.Group();
  tail.position.set(0, 0.1, -0.12);
  bodyGroup.add(tail);
  // brede, platte pluim uit een vorm, langs de rug omhoog met een krul naar achteren aan het eind
  addFluffyTail(tail, [[0, 0.0, 0.03], [0, 0.07, -0.08], [0, 0.2, -0.13], [0, 0.33, -0.1], [0, 0.42, -0.14]],
    (t) => 0.03 + 0.07 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.78)),
    (t) => (t > 0.7 ? 0xc46e3a : 0xb5602c), 0.012, 0.45);
  return { root, bodyGroup, headGroup, tail, hands, hinds, species: 'squirrel' };
});

const eagleBrownMat = makeToonMat(0x4a3424);
const eagleWhiteMat = makeToonMat(0xf8f4ea);
// Amerikaanse zeearend: donkerbruin lijf en egaal bruine vleugels met losse slagpennen aan de punten, witte kop en
// staart, gele haaksnavel en gele klauwen tegen de buik
const eagleBodyGeo = birdBody({
  len: 0.62, h: 0.3, w: 0.3, breast: 0.04, taper: 0.06,
  colorAt: (x, y, z, c) => c.set(0x4a3424)
});
const eagleHeadGeo = birdHead(0.2, (x, y, z, c) => c.set(0xf8f4ea), 1.15);
const eagleTailFeather = featherGeo(0.55, 0.16, (t, c) => c.set(0xf8f4ea));
const fishSilverMat = makeToonMat(0xa9b8c4);
function createEagle() {
  const root = new THREE.Group();
  const body = createOutlinedMesh(eagleBodyGeo, kitVertexMat, 0.03, false, false);
  root.add(body);
  const head = createOutlinedMesh(eagleHeadGeo, kitVertexMat, 0.025, false, false);
  head.position.set(0, 0.12, 0.62);
  root.add(head);
  addBeak(head, -0.02, 0.17, 0.24, 0.07, beakYellowMat, 'hook');
  addEyes(head, { name: 'arend', headW: 0.4, x: 0.11, y: 0.05, z: 0.08, r: 0.044, yaw: 0.8, embed: 0.35, onto: { geo: eagleHeadGeo } });
  // witte waaierstaart (plat, naar achteren)
  const tail = new THREE.Group();
  tail.position.set(0, 0, -0.55);
  tail.rotation.x = -Math.PI / 2;
  root.add(tail);
  [-0.35, -0.12, 0.12, 0.35].forEach((a) => {
    const f = createOutlinedMesh(eagleTailFeather, kitVertexMat, 0.016, false, false);
    f.rotation.z = a;
    tail.add(f);
  });
  // klauwen tegen de buik
  [-1, 1].forEach((sd) => {
    const foot = createOutlinedMesh(new THREE.SphereGeometry(0.08, 8, 6), beakYellowMat, 0.012, false, false);
    foot.scale.set(0.8, 0.6, 1.3);
    foot.position.set(sd * 0.12, -0.24, -0.15);
    root.add(foot);
  });
  // vis in de klauwen (alleen zichtbaar na een duik)
  const fish = new THREE.Group();
  fish.position.set(0, -0.34, -0.1);
  const fishBody = createOutlinedMesh(new THREE.SphereGeometry(0.12, 12, 8), fishSilverMat, 0.014, false, false);
  fishBody.scale.set(0.45, 0.7, 2.2);
  bakeOutlineScale(fishBody); // lijn rondom even dik
  fish.add(fishBody);
  const fishTail = createOutlinedMesh(new THREE.ConeGeometry(0.1, 0.16, 4), fishSilverMat, 0.01, false, false);
  fishTail.rotation.x = Math.PI / 2;
  fishTail.scale.set(0.3, 1, 1);
  bakeOutlineScale(fishTail); // lijn rondom even dik
  fishTail.position.z = -0.32;
  fish.add(fishTail);
  fish.visible = false;
  root.add(fish);
  const wings = [-1, 1].map((side) => {
    const pivot = flightWing(root, side, 0.2, 0.08, 0.15, 2.1, 0.85, eagleBrownMat, { fingers: 5, feathers: 6, outline: 0.025 });
    return { pivot, side };
  });
  root.scale.setScalar(0.68); // spanwijdte ongeveer 3,4 m: groot, maar geen vliegtuig
  return { root, wings, fish };
}

// ---------- Plaatsen ----------
const moose = [];
for (let i = 0; i < 2; i++) { // eland: zeldzaam
  for (let t = 0; t < 80; t++) {
    const ang = Math.random() * Math.PI * 2;
    const rr = MOOSE_LAKE.r * (0.75 + Math.random() * 0.45);
    const x = MOOSE_LAKE.x + Math.cos(ang) * rr;
    const z = MOOSE_LAKE.z + Math.sin(ang) * rr;
    const y = getTerrainHeight(x, z);
    if (y < WATER_LEVEL - 0.6 || y > WATER_LEVEL + 3) continue;
    if (getClosestNetworkRoad(x, z).marginDist < 4) continue;
    const m = createMoose();
    m.root.position.set(x, y, z);
    m.root.rotation.y = Math.random() * Math.PI * 2;
    scene.add(m.root);
    markDynamic(m.root); // beweegt (zie core/static.js)
    moose.push(m);
    break;
  }
}

// Eekhoorns bij losse bomen in de kern van het eiland
const squirrels = [];
{
  const candidates = destructibles.filter((d) => d.kind === 'tree' && !d.instRefs && d.mesh && d.mesh.parent);
  for (let i = 0; i < 24 && candidates.length; i++) { // eekhoorns: heel algemeen
    const tree = candidates[Math.floor(Math.random() * candidates.length)];
    const sq = createSquirrel();
    const a = Math.random() * Math.PI * 2;
    const x = tree.x + Math.cos(a) * 2;
    const z = tree.z + Math.sin(a) * 2;
    sq.root.position.set(x, getTerrainHeight(x, z), z);
    scene.add(sq.root);
    markDynamic(sq.root); // beweegt (zie core/static.js)
    squirrels.push(sq);
    Object.assign(sq, { tree, state: 'ground', timer: Math.random() * 3, angle: a, climbH: 0, trunkAng: a });
  }
}

const eagles = [];
for (let i = 0; i < 2; i++) {
  const e = createEagle();
  scene.add(e.root);
  markDynamic(e.root); // beweegt (zie core/static.js)
  eagles.push(Object.assign(e, {
    cx: ISLAND_CENTER.x + (i ? 120 : -90),
    cz: ISLAND_CENTER.z + (i ? -60 : 110),
    radius: 75 + i * 30,
    alt: 58 + i * 10,
    ang: Math.random() * Math.PI * 2,
    dir: i ? -1 : 1,
    speed: 13 + i * 2,
    flapTimer: 0,
    driftAng: Math.random() * Math.PI * 2
  }));
}

// ---------- Init van alle landdieren ----------
const landAnimals = [];
function initAnimal(a, opts) {
  Object.assign(a, {
    homeX: a.homeX ?? a.root.position.x,
    homeZ: a.homeZ ?? a.root.position.z,
    angle: a.angle ?? a.root.rotation.y,
    timer: a.timer ?? Math.random() * 3,
    stuck: 0,
    fear: 0,
    walking: a.walking ?? false,
    cycle: Math.random() * 6,
    bobScale: 1,
    ...opts
  });
  a.townOk = isInsideTownFootprint(a.homeX, a.homeZ, 2);
  landAnimals.push(a);
}
const SPEC = {
  turkey: { walk: 1.15, run: 6.2, bodyR: 0.4, roam: 11, stride: 9, flee: 15 },
  deer: { walk: 1.9, run: 7.5, bodyR: 0.6, roam: 16, stride: 4.2, flee: 16 },
  bear: { walk: 1.4, run: 4.5, bodyR: 0.8, roam: 18, stride: 3.7, flee: 0, runGait: 'gallop', lieStyle: 'sphinx' },
  fox: { walk: 2.8, run: 7.0, bodyR: 0.4, roam: 14, stride: 8, flee: 13, walkGait: 'trot', runGait: 'gallop', lieStyle: 'loaf' },
  raccoon: { walk: 1.8, run: 5.0, bodyR: 0.35, roam: 10, stride: 10, flee: 11, runGait: 'trot', lieStyle: 'none' },
  beaver: { walk: 1.1, run: 3.5, bodyR: 0.4, roam: 8, stride: 10, flee: 10, wader: true, runGait: 'walk', lieStyle: 'none' },
  moose: { walk: 1.2, run: 4.2, bodyR: 1.0, roam: 12, stride: 2.4, flee: 12, wader: true, runGait: 'trot' },
  chicken: { walk: 0.7, run: 5.2, bodyR: 0.22, roam: 6, stride: 14, flee: 8 }
};
turkeys.forEach((a) => initAnimal(a, { ...SPEC.turkey, spec: SPEC.turkey }));
chickens.forEach((a) => initAnimal(a, { ...SPEC.chicken, spec: SPEC.chicken }));
deerList.forEach((a) => initAnimal(a, { ...SPEC[a.species], spec: SPEC[a.species], crossTimer: 20 + Math.random() * 60 }));
foxes.forEach((a) => initAnimal(a, { ...SPEC[a.species], spec: SPEC[a.species] }));
moose.forEach((a) => initAnimal(a, { ...SPEC.moose, spec: SPEC.moose, walking: false, bobScale: 0.5 }));

// ---------- Herten steken in een groepje de weg over ----------
function tryStartCrossing(d, px, pz) {
  const p = d.root.position;
  const distPlayer = Math.hypot(p.x - px, p.z - pz);
  if (distPlayer < 35 || distPlayer > 150) return;
  const road = getClosestNetworkRoad(p.x, p.z);
  if (!road || road.marginDist > 22 || road.marginDist < 1) return;
  // Richting: dwars over de weg naar de overkant
  const rx = road.sample?.x;
  const rz = road.sample?.z;
  if (rx === undefined) return;
  const dx = rx - p.x;
  const dz = rz - p.z;
  const len = Math.hypot(dx, dz) || 1;
  const tx = rx + (dx / len) * 12;
  const tz = rz + (dz / len) * 12;
  if (getTerrainHeight(tx, tz) < WATER_LEVEL + 0.4) return;
  const group = deerList.filter((o) => o.species === 'deer' && Math.hypot(o.root.position.x - p.x, o.root.position.z - p.z) < 14);
  group.forEach((o, k) => {
    o.crossing = { x: tx + (Math.random() - 0.5) * 4, z: tz + (Math.random() - 0.5) * 4, delay: k * 0.7 };
    o.crossTimer = 60 + Math.random() * 60;
  });
}

// =========================================================
// AANRIJDEN (zie animal-knock.js). Geeft de remfactor en een eventuele terugduw voor het voertuig terug.
// =========================================================
const ANIMAL_NAME = { chicken: 'Chicken', turkey: 'Turkey', fox: 'Fox', raccoon: 'Raccoon', beaver: 'Beaver', deer: 'Deer', bear: 'Bear', moose: 'Moose' };
// Staat er een dier op de weg vlak voor een voertuig? (verkeer en politie remmen dan af)
export function animalAhead(x, z, fx, fz, range, halfW) {
  for (let i = 0; i < landAnimals.length; i++) {
    const p = landAnimals[i].root.position;
    const dx = p.x - x;
    const dz = p.z - z;
    const along = dx * fx + dz * fz;
    if (along < 0 || along > range) continue;
    if (Math.abs(dx * fz - dz * fx) < halfW + (landAnimals[i].bodyR || 0.5)) return true;
  }
  return false;
}

export function hitAnimals(x, z, r, velX, velZ, vehicleKg) {
  const out = { brake: 1, pushX: 0, pushZ: 0, shoveX: 0, shoveZ: 0, hit: null };
  const speed = Math.hypot(velX, velZ);
  // eekhoorns op de grond (niet als ze al in de boom zitten)
  if (speed > 2.5) {
    for (let i = 0; i < squirrels.length; i++) {
      const s = squirrels[i];
      if (s.knock || (s.state !== 'ground' && s.state !== 'run')) continue;
      const p = s.root.position;
      if ((p.x - x) ** 2 + (p.z - z) ** 2 > (r + 0.3) ** 2) continue;
      startKnock(s, 0.5, velX, velZ, vehicleKg, 'tumble');
      out.hit = out.hit || 'Squirrel';
    }
  }
  for (let i = 0; i < landAnimals.length; i++) {
    const a = landAnimals[i];
    const p = a.root.position;
    const dx = p.x - x;
    const dz = p.z - z;
    const reach = r + (a.bodyR || 0.5) * 1.1;
    if (a.knock) {
      // een geraakt dier blijft in de weg: een wankelende beer of eland duw je voor je uit (en houdt de auto tegen),
      // een klein dier dat nog op de grond ligt krijgt nog een duw
      shoveKnocked(a, dx, dz, reach, velX, velZ, out, p.y - Math.max(getTerrainHeight(p.x, p.z), WATER_LEVEL - 0.3));
      continue;
    }
    if (dx * dx + dz * dz > reach * reach) continue;
    const dist = Math.hypot(dx, dz) || 0.001;
    const mass = ANIMAL_MASS[a.species] ?? 40;
    if (a.charging) {
      // een aanvallende beer rammt de auto weg (en valt zelf niet om)
      const overlap = reach - dist;
      out.pushX -= (dx / dist) * overlap;
      out.pushZ -= (dz / dist) * overlap;
      out.shoveX -= (dx / dist) * 9;
      out.shoveZ -= (dz / dist) * 9;
      out.hit = out.hit || 'Bear attack';
      a.charging = false;
      a.rage = 0.4; // na de klap nog even blijven staan
      sound.playGrowl();
      continue;
    }
    if (speed > 2.5) {
      out.brake *= startKnock(a, mass, velX, velZ, vehicleKg, KNOCK_STYLE[a.species] || 'fall');
      out.hit = ANIMAL_NAME[a.species] || 'Animal';
      a.crossing = null;
      if (a.species === 'turkey') sound.playTurkeyGobble();
      if (a.species === 'bear' || a.species === 'moose') sound.playGrowl();
    } else {
      // langzaam ertegenaan: een licht dier stapt opzij, een zwaar dier houdt de auto tegen
      const overlap = reach - dist;
      if (mass < vehicleKg * 0.2) {
        p.x += (dx / dist) * overlap;
        p.z += (dz / dist) * overlap;
        a.fear = Math.max(a.fear, 1.5);
      } else {
        out.pushX -= (dx / dist) * overlap;
        out.pushZ -= (dz / dist) * overlap;
      }
    }
  }
  return out;
}

// Houding tijdens het aanrijden: trappelende poten, klapwiekende vleugels
function knockPose(a, dt) {
  const k = a.knock;
  a.cycle = (a.cycle || 0) + dt * (k.style === 'flutter' ? 30 : 20);
  const kick = k.phase === 'up' ? 0 : k.style === 'stagger' ? 0.35 : 0.9;
  if (a.legs) a.legs.forEach((l, i) => { l.pivot.rotation.x = Math.sin(a.cycle + i * 1.7) * kick * l.sign; });
  if (a.species === 'turkey' || a.species === 'chicken') {
    const flap = Math.sin(a.cycle) * 1.1;
    a.leftWing.rotation.z = flap;
    a.rightWing.rotation.z = -flap;
  }
  if (a.bodyGroup) a.bodyGroup.position.y = 0;
}

// Wat een dier doet als het weer op zijn poten staat
function afterKnock(a, px, pz) {
  const p = a.root.position;
  const away = angleTo(px, pz, p.x, p.z);
  a.angle = a.species === 'bear' || a.species === 'moose' ? a.root.rotation.y : away;
  a.dash = 0;
  a.bound = 0;
  if (a.species === 'bear') {
    // boos: op de achterpoten, brullen en dan de auto aanvallen
    a.rage = 3.2;
    a.fear = 0;
    sound.playGrowl();
  } else if (a.species === 'moose') {
    // eland: draait zich naar je toe, stampt met de kop omlaag en loopt daarna weg
    a.angry = 2.4;
    a.fear = 0;
    sound.playGrowl();
  } else if (a.species === 'turkey') {
    a.fear = 4 + Math.random();
    sound.playTurkeyGobble();
  } else if (a.species === 'chicken') {
    a.fear = 3 + Math.random();
    a.dash = 2;
  } else if (a.species === 'deer') {
    a.fear = 3.5;
    a.bound = 3.0; // met grote sprongen weg
  } else {
    a.fear = 3.5;
    a.dash = 2.5; // vos, wasbeer, bever: extra snel weg
  }
}

// ---------- Watervogels: opvliegen ----------
function ensureWings(dk) {
  if (dk.wings) return;
  const mat = dk.bodyGroup.children[0]?.material;
  const size = dk.swan ? 0.55 : 0.3;
  dk.wings = [-1, 1].map((sd) => {
    const pivot = new THREE.Group();
    pivot.position.set(sd * (dk.swan ? 0.2 : 0.14), dk.swan ? 0.22 : 0.18, 0);
    const w = new THREE.Mesh(new THREE.BoxGeometry(size, 0.03, size * 0.6), mat);
    w.position.x = (sd * size) / 2;
    pivot.add(w);
    pivot.visible = false;
    dk.bodyGroup.add(pivot);
    return { pivot, sd };
  });
}
function isOpenWater(x, z) {
  return getTerrainHeight(x, z) < WATER_LEVEL - 0.35;
}
function startWaterTakeoff(dk, px, pz) {
  ensureWings(dk);
  const p = dk.root.position;
  let ang = Math.atan2(p.x - px, p.z - pz);
  // landingsplek: weg van de auto, op open water (anders terug naar het eigen plekje)
  const dist = dk.swan ? 14 + Math.random() * 8 : 25 + Math.random() * 25;
  let tx = dk.centerX;
  let tz = dk.centerZ;
  for (let k = 0; k < 12; k++) {
    const a = ang + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.35;
    const x = p.x + Math.sin(a) * dist;
    const z = p.z + Math.cos(a) * dist;
    if (isOpenWater(x, z) && isOpenWater((x + p.x) / 2, (z + p.z) / 2)) { tx = x; tz = z; ang = a; break; }
  }
  dk.fly = { sx: p.x, sz: p.z, tx, tz, t: 0, dur: dk.swan ? 3.2 : 3.6, peak: dk.swan ? 0.6 : 7 + Math.random() * 4 };
  dk.wings.forEach((w) => { w.pivot.visible = true; });
  dk.root.rotation.y = ang;
}
function updateWaterFlight(dk, dt, elapsed) {
  const f = dk.fly;
  f.t += dt;
  const u = Math.min(1, f.t / f.dur);
  const e = u * u * (3 - 2 * u);
  const x = f.sx + (f.tx - f.sx) * e;
  const z = f.sz + (f.tz - f.sz) * e;
  // eend: boog door de lucht; zwaan: rent over het water en komt maar net los
  const h = Math.sin(u * Math.PI) * f.peak;
  dk.root.position.set(x, WATER_LEVEL + (dk.floatY ?? 0.06) + h, z);
  dk.root.rotation.x = dk.swan ? -0.15 : -0.25 * Math.cos(u * Math.PI);
  const flap = Math.sin(elapsed * (dk.swan ? 16 : 24)) * 0.9;
  dk.wings.forEach((w) => { w.pivot.rotation.z = w.sd * flap; });
  if (dk.swan && u < 0.8) {
    // pootjes die over het water rennen: kleine spatjes
    dk.bodyGroup.position.y = Math.abs(Math.sin(elapsed * 18)) * 0.05;
  }
  if (u >= 1) {
    dk.fly = null;
    dk.root.rotation.x = 0;
    dk.wings.forEach((w) => { w.pivot.visible = false; });
    // het nieuwe plekje wordt het middelpunt van het rondje dobberen
    dk.centerX = x - Math.cos(dk.orbitAng ?? 0) * dk.orbitR;
    dk.centerZ = z - Math.sin(dk.orbitAng ?? 0) * dk.orbitR;
  }
}

// =========================================================
// UPDATE
// =========================================================
export function updateWildlife(dt, elapsed, px, pz, playerSpeed) {
  if (!colliderGrid) buildColliderGrid();
  let horn = null;
  if (hornAt) {
    horn = hornAt;
    hornAt.t -= dt;
    if (hornAt.t <= 0) hornAt = null;
  }
  const fleeBoost = Math.min(14, playerSpeed * 0.35);

  for (let i = 0; i < landAnimals.length; i++) {
    const a = landAnimals[i];
    const p = a.root.position;
    const dist = Math.hypot(p.x - px, p.z - pz);
    // ver weg staat het dier stil: three.js slaat het dan elk beeld over (zie core/static.js)
    a.root.matrixWorldAutoUpdate = dist <= 175;
    a.root.visible = dist <= 220; // verder weg is het dier maar een paar pixels: niet tekenen
    if (dist <= 220) updateDetailLod(a.root, dist); // ogen, tenen e.d. alleen van dichtbij (core/detail-lod.js)
    if (dist > 175) continue;
    a.timer -= dt;
    const tdist = threatDist(dist); // afstand tot de speler, met de hoogte van het vliegtuig erbij

    // --- Aangereden: elke soort op zijn eigen manier (zie animal-knock.js) ---
    if (a.knock) {
      if (updateKnock(a, a.root, dt)) {
        knockPose(a, dt);
        continue;
      }
      afterKnock(a, px, pz);
    }
    // --- Boze beer: op de achterpoten, dan aanvallen ---
    if (a.rage > 0) {
      a.rage -= dt;
      const toCar = angleTo(p.x, p.z, px, pz);
      if (a.rage > 2.0) {
        a.angle = turnTowards(a.angle, toCar, 6 * dt);
        if (a.bodyGroup) a.bodyGroup.rotation.x = THREE.MathUtils.lerp(a.bodyGroup.rotation.x, -0.9, 6 * dt);
        a.charging = false;
        animateGait(a, 0, dt, elapsed, a.stride);
      } else {
        if (a.bodyGroup) a.bodyGroup.rotation.x = THREE.MathUtils.lerp(a.bodyGroup.rotation.x, 0, 8 * dt);
        a.charging = a.rage > 0.1 && tdist < 30;
        if (a.charging) {
          a.angle = turnTowards(a.angle, toCar, 4 * dt);
          step(a, a.run * 1.3, dt, true);
          animateGait(a, a.run * 1.3, dt, elapsed, a.stride);
        } else animateGait(a, 0, dt, elapsed, a.stride);
      }
      a.root.rotation.y = turnTowards(a.root.rotation.y, a.angle, 8 * dt);
      alignToGround(a);
      if (a.rage <= 0) {
        a.charging = false;
        a.walking = true;
        a.angle = angleTo(px, pz, p.x, p.z);
        a.timer = 3;
      }
      continue;
    }
    // --- Boze eland: naar je toe gedraaid, kop omlaag, stampen ---
    if (a.angry > 0) {
      a.angry -= dt;
      a.angle = turnTowards(a.angle, angleTo(p.x, p.z, px, pz), 5 * dt);
      a.root.rotation.y = turnTowards(a.root.rotation.y, a.angle, 8 * dt);
      if (a.neckPivot) a.neckPivot.rotation.x = THREE.MathUtils.lerp(a.neckPivot.rotation.x, 0.5, 6 * dt);
      a.cycle = (a.cycle || 0) + dt * 9;
      if (a.legs) a.legs.forEach((l, i) => { l.pivot.rotation.x = i < 2 ? Math.max(0, Math.sin(a.cycle + i * Math.PI)) * 0.6 * l.sign : 0; });
      if (a.bodyGroup) a.bodyGroup.position.y = Math.abs(Math.sin(a.cycle)) * 0.08;
      alignToGround(a);
      if (a.angry <= 0) {
        a.walking = true;
        a.angle = angleTo(px, pz, p.x, p.z);
        a.timer = 4;
      }
      continue;
    }

    // --- Beren: omdraaien en grommen ---
    if (a.species === 'bear') {
      const close = tdist < 14 + fleeBoost * 0.5 + threat.loud || (horn && Math.hypot(p.x - horn.x, p.z - horn.z) < 40);
      if (a.dodgeT > 0) {
        // opzij springen: één richting, een halve seconde volhouden (niet elk beeld een kwartslag draaien)
        a.dodgeT -= dt;
        a.angle = a.dodgeAng;
        const moved = step(a, a.run, dt);
        a.root.rotation.y = turnTowards(a.root.rotation.y, moved ? a.moveAng : a.angle, 8 * dt);
        alignToGround(a);
        animateGait(a, moved ? a.run : 0, dt, elapsed, a.stride);
        continue;
      }
      if (close) {
        a.restT = 0;
        a.angle = turnTowards(a.angle, angleTo(p.x, p.z, px, pz), 4 * dt);
        a.root.rotation.y = turnTowards(a.root.rotation.y, a.angle, 8 * dt);
        if (a.neckPivot) a.neckPivot.rotation.x = THREE.MathUtils.lerp(a.neckPivot.rotation.x, -0.35, 6 * dt);
        if (a.bodyGroup) a.bodyGroup.rotation.x = THREE.MathUtils.lerp(a.bodyGroup.rotation.x, -0.12, 6 * dt);
        if (!a.growled || elapsed - a.growled > 5) {
          a.growled = elapsed;
          sound.playGrowl();
        }
        // Rijd je er hard op af, dan springt hij toch opzij
        if (tdist < 6 && playerSpeed > 6) {
          const toCar = angleTo(p.x, p.z, px, pz);
          a.dodgeAng = toCar + (a.turnDir || 1) * Math.PI / 2;
          a.dodgeT = 0.6;
        }
        animateGait(a, 0, dt, elapsed, a.stride);
        continue;
      }
      if (a.bodyGroup) a.bodyGroup.rotation.x *= 1 - 4 * dt;
    }

    // --- Schrikken van auto en toeter ---
    const fleeR = a.flee + fleeBoost + threat.loud;
    if (a.flee > 0 && (tdist < fleeR || (horn && Math.hypot(p.x - horn.x, p.z - horn.z) < 38))) {
      if (a.fear <= 0 && a.species === 'turkey') sound.playTurkeyGobble();
      if (a.fear <= 0 && a.species === 'deer') {
        a.alertT = tdist < 8 ? 0.15 : 0.5; // even verstijven voor het wegspringt (vlakbij: meteen weg)
        a.bound = 2.2 + Math.random();
      }
      const startled = a.fear <= 0;
      if (startled) a.fleeJit = (Math.random() - 0.5) * 0.6;
      a.fear = 1.6 + Math.random();
      const src = tdist < fleeR || !horn ? { x: px, z: pz } : horn;
      const away = angleTo(src.x, src.z, p.x, p.z) + (a.fleeJit || 0);
      a.angle = startled ? away : turnTowards(a.angle, away, 5 * dt);
      a.crossing = null;
    }

    if (a.restT > 0) a.restT -= dt;
    if (a.fear > 0 || a.alertT > 0) a.restT = 0;
    let speed = 0;
    let allowRoad = false;
    if (a.alertT > 0) {
      // verstijfd van schrik: kop omhoog, oren naar voren, staart omhoog; nog niet lopen
      a.alertT -= dt;
      speed = 0;
    } else if (a.fear > 0) {
      a.fear -= dt;
      speed = a.run;
      if (a.dash > 0) {
        a.dash -= dt;
        speed = a.run * 1.4;
      }
      allowRoad = true; // vluchten mag over de weg, liever van de weg af dan blijven staan
      if (!step(a, speed, dt, true)) speed = 0;
      // Spring-effect als de auto vlakbij is
      if (tdist < 7 && a.bodyGroup && a.species === 'fox') a.bodyGroup.position.y = 0.4;
      if (a.bound > 0) {
        a.bound -= dt;
        speed = a.run * 1.2;
      }
    } else if (a.crossing) {
      a.crossing.delay -= dt;
      if (a.crossing.delay <= 0) {
        a.angle = turnTowards(a.angle, angleTo(p.x, p.z, a.crossing.x, a.crossing.z), 3 * dt);
        speed = 2.6;
        allowRoad = true;
        step(a, speed, dt, true);
        if (Math.hypot(p.x - a.crossing.x, p.z - a.crossing.z) < 2.5) {
          a.homeX = a.crossing.x;
          a.homeZ = a.crossing.z;
          a.crossing = null;
          a.walking = false;
          a.timer = 3;
        }
      }
    } else {
      if (a.timer <= 0 && getClosestNetworkRoad(p.x, p.z).marginDist < 1.2) {
        // Op de weg beland (na vluchten): loop er recht vanaf
        const rs = getClosestNetworkRoad(p.x, p.z).sample;
        if (rs) a.angle = angleTo(rs.x, rs.z, p.x, p.z);
        a.walking = true;
        a.timer = 1.5;
      } else if (a.timer <= 0) {
        a.walking = !a.walking || a.species === 'fox' || a.species === 'turkey';
        a.timer = a.walking ? 1.8 + Math.random() * 3 : 2 + Math.random() * 3.5;
        // soms gaat een dier een tijdje liggen (ook de vos, die anders altijd rondscharrelt)
        if (a.legs && a.legs[0] && a.legs[0].knee && a.lieStyle !== 'none' && Math.random() < 0.22 && !a.crossing) {
          a.walking = false;
          a.restT = 12 + Math.random() * 20;
          a.timer = a.restT;
          a.lieSide = (Math.random() < 0.5 ? -1 : 1) * (0.06 + Math.random() * 0.08);
        }
        const dHome = Math.hypot(a.homeX - p.x, a.homeZ - p.z);
        a.angle = dHome > a.roam ? angleTo(p.x, p.z, a.homeX, a.homeZ) : a.angle + (Math.random() - 0.5) * 2.2;
      }
      if (a.walking) {
        speed = a.walk;
        if (!step(a, speed, dt, false)) speed = 0;
      }
      if (a.species === 'deer') {
        a.crossTimer -= dt;
        if (a.crossTimer <= 0) {
          a.crossTimer = 25 + Math.random() * 40;
          tryStartCrossing(a, px, pz);
        }
      }
    }

    // het lijf draait naar waar het dier heen loopt (bij een omweg langs een muur) of, stilstaand, naar wat het wil
    a.root.rotation.y = easeTurn(a.root.rotation.y, (speed > 0 || a.stuck > 0) && a.moveAng !== undefined ? a.moveAng : a.angle, dt);
    alignToGround(a);
    animateGait(a, speed, dt, elapsed, a.stride);
    if (a.bound > 0 && a.bodyGroup && a.gait !== 'deer') a.bodyGroup.position.y = Math.abs(Math.sin(a.cycle * 0.5)) * 0.9; // sprongen

    // Kop: grazen bij stilstand, omhoog bij schrik
    if (a.gait === 'deer') {
      animateDeerHead(a, speed, dt, elapsed);
    } else if (a.neckPivot && a.species !== 'bear') {
      const small = a.species === 'fox' || a.species === 'raccoon' || a.species === 'beaver';
      const rest = a.species === 'moose' ? 0.9 : small ? (a.idleMode === 'sniff' ? 0.55 : 0.05) : 0.72;
      const target = a.fear > 0 ? -0.15 : speed === 0 && !a.sitting ? rest : 0;
      a.neckPivot.rotation.x = THREE.MathUtils.lerp(a.neckPivot.rotation.x, target, 4 * dt);
    }
    if (a.headGroup && a.gait !== 'deer') animateKitHead(a, speed, dt, elapsed);
    if (a.species === 'chicken') {
      // pikken in de grond bij stilstand, rennend met de kop naar voren
      a.headPivot.rotation.x = speed === 0 ? Math.max(0, Math.sin(elapsed * 7 + a.phase * 3)) * 1.1 : 0.2;
      if (a.fear > 0) a.angle += Math.sin(elapsed * 9 + a.phase) * 3 * dt; // zigzaggen
      if (a.rooster) {
        // de haan kraait af en toe: borst vooruit, kop omhoog, snavel open
        a.crowT = (a.crowT ?? 6 + Math.random() * 10) - (a.fear > 0 ? 0 : dt);
        if (a.crowT < 0 && a.fear <= 0) {
          a.walking = false; // hij blijft staan om te kraaien
          const k = Math.sin(Math.min(1, -a.crowT / 1.6) * Math.PI);
          a.headPivot.rotation.x = -0.7 * k;
          a.bodyGroup.rotation.x = -0.25 * k;
          if (a.jaw) a.jaw.rotation.x = 0.5 * k * (0.7 + 0.3 * Math.sin(elapsed * 30));
          if (a.crowT < -1.6) a.crowT = 12 + Math.random() * 18;
        } else {
          a.bodyGroup.rotation.x *= 1 - Math.min(1, dt * 6);
          if (a.jaw) a.jaw.rotation.x = 0;
        }
      }
    }
    if (a.species === 'turkey' || a.species === 'chicken') {
      // kopknikken bij het lopen: de kop blijft even op zijn plek en schiet dan naar voren (zoals echte hoenders)
      if (a.headBaseZ === undefined) a.headBaseZ = a.headPivot.position.z;
      const nod = speed > 0 ? ((a.cycle * 2) / (Math.PI * 2)) % 1 : 0;
      const amp = a.species === 'turkey' ? 0.09 : 0.045;
      a.headPivot.position.z = a.headBaseZ + (nod < 0.75 ? -nod / 0.75 : -(1 - nod) / 0.25) * amp + amp * 0.5 * (speed > 0 ? 1 : 0);
      let droop = 0;
      if (a.species === 'turkey') {
        // pronken: af en toe zet de kalkoen zijn waaier op, blaast zich op, laat de vleugels hangen en draait
        // langzaam rond; met de kop naar achteren getrokken
        a.strutT = (a.strutT ?? 4 + Math.random() * 10) - (a.fear <= 0 ? dt : 0);
        const strutting = a.strutT < 0 && a.fear <= 0;
        a.strut = THREE.MathUtils.lerp(a.strut || 0, strutting ? 1 : 0, (strutting ? 2.5 : 6) * dt);
        if (strutting) {
          a.walking = false;
          a.angle += 0.35 * dt;
          if (a.strutT < -6) a.strutT = 14 + Math.random() * 18;
        }
        const k = a.strut;
        if (a.setFan) a.setFan(k);
        a.bodyGroup.scale.setScalar(1 + 0.07 * k);
        a.headPivot.rotation.x = speed > 0 && a.fear <= 0 ? Math.max(0, Math.sin(elapsed * 5 + a.cycle)) * 0.35 : -0.3 * k;
        droop = 0.35 * k;
      }
      const flap = a.fear > 0 ? Math.sin(elapsed * 28) * 0.7 : 0;
      a.leftWing.rotation.z = flap - droop;
      a.rightWing.rotation.z = -flap + droop;
    }
    if (a.tail) {
      const wag = Math.sin(elapsed * (speed > 0 ? 9 : 3) + a.cycle) * (speed > 3 ? 0.15 : 0.35);
      // opgerold liggend (vos, wasbeer): de staart krult om het lijf naar voren
      const wrap = a.lieStyle === 'loaf' && a.species !== 'beaver' ? (a.lieSide > 0 ? -1.25 : 1.25) : 0;
      const k = a.lie || 0;
      a.tail.rotation.y = wag * (1 - k) + wrap * k;
    }
    if (a.lie > 0 && a.neckPivot) {
      // liggend: kop laag (de beer legt hem op zijn voorpoten), vos en wasbeer draaien hem een beetje opzij
      const k = a.lie;
      const low = a.lieStyle === 'sphinx' ? 0.45 : a.lieStyle === 'loaf' ? 0.25 : 0.1;
      a.neckPivot.rotation.x = a.neckPivot.rotation.x * (1 - k) + low * k;
      if (a.lieStyle === 'loaf' && a.headGroup) a.headGroup.rotation.y = a.headGroup.rotation.y * (1 - k) + (a.lieSide > 0 ? -0.5 : 0.5) * k;
    }
  }

  // --- Eenden en zwanen (dobberen rond hun plekje) ---
  // Kom je dichtbij (auto of laag vliegend vliegtuig), dan vliegt een eend op naar een andere plek op het water;
  // een zwaan rent klapwiekend over het water weg en strijkt verderop neer.
  for (let i = 0; i < ducks.length; i++) {
    const dk = ducks[i];
    const distSq = (dk.root.position.x - px) ** 2 + (dk.root.position.z - pz) ** 2;
    updateDetailLod(dk.root, Math.sqrt(distSq)); // kleine onderdelen alleen van dichtbij (core/detail-lod.js)
    if (distSq > 170 * 170) continue;
    if (!dk.fly && distSq < (dk.swan ? 9 : 7.5) ** 2 && playerSpeed > 1.5) startWaterTakeoff(dk, px, pz);
    if (dk.fly) {
      updateWaterFlight(dk, dt, elapsed);
      continue;
    }
    if (horn && Math.hypot(dk.root.position.x - horn.x, dk.root.position.z - horn.z) < 30) dk.scared = 2.5;
    // in de winter staan ze op het ijs (pootjes zichtbaar) en schuifelen ze langzaam rond
    const onIce = iceState.frozen && iceState.isIce(dk.root.position.x, dk.root.position.z);
    if (dk.legs) dk.legs.forEach((l) => { l.visible = onIce; });
    const spd = (dk.scared > 0 ? 4 : 1) * (onIce ? 0.4 : 1);
    if (dk.scared > 0) dk.scared -= dt;
    dk.orbitAng = (dk.orbitAng ?? dk.phase) + dt * dk.orbitSpeed * spd;
    const ang = dk.orbitAng;
    const baseY = onIce ? iceState.surfaceY + (dk.swan ? 0.1 : 0.04) * (dk.root.scale.y) : WATER_LEVEL + (dk.floatY ?? 0.06) + Math.sin(elapsed * 2.2 + dk.bobPhase) * 0.025;
    dk.root.position.set(dk.centerX + Math.cos(ang) * dk.orbitR, baseY, dk.centerZ + Math.sin(ang) * dk.orbitR);
    dk.root.rotation.y = -ang + Math.PI / 2;
    if (onIce) {
      // waggelen op het ijs
      const w = Math.sin(elapsed * 5 + dk.bobPhase);
      dk.bodyGroup.rotation.z = w * 0.08;
      dk.legs.forEach((l, k) => { l.rotation.x = (k ? -w : w) * 0.4; });
      dk.bodyGroup.position.y = 0;
      dk.bodyGroup.rotation.x = 0;
      continue;
    }
    dk.bodyGroup.rotation.z = 0;
    dk.bodyGroup.position.y = Math.abs(Math.sin(elapsed * 6 + dk.bobPhase)) * 0.03;
    if (dk.swan) {
      // dreigen: kom je te dicht bij (maar niet zo dicht dat hij wegvliegt), dan legt de zwaan zijn hals laag
      // naar voren en zet hij zijn vleugels op
      const near = distSq < 16 * 16;
      dk.hiss = THREE.MathUtils.lerp(dk.hiss || 0, near ? 1 : 0, 4 * dt);
      if (dk.neckGroup) dk.neckGroup.rotation.x = 0.75 * dk.hiss;
      if (dk.folded) dk.folded.forEach((w) => { w.rotation.z = -w.userData.sd * (0.25 + 0.55 * dk.hiss); });
      if (near) dk.root.rotation.y = Math.atan2(px - dk.root.position.x, pz - dk.root.position.z);
    } else {
      // grondelen: kopje-onder met het achterwerk omhoog, daarna even met de vleugels flapperen
      dk.dabT = (dk.dabT ?? 3 + Math.random() * 12) - dt;
      let tip = 0;
      if (dk.dabT < 0) {
        const tt = -dk.dabT;
        tip = tt < 2.4 ? Math.sin(Math.min(1, tt / 0.4) * Math.PI / 2) * (tt > 2.0 ? (2.4 - tt) / 0.4 : 1) : 0;
        const flapping = tt > 2.4 && tt < 3.3;
        dk.wings.forEach((w) => {
          w.pivot.visible = flapping;
          w.pivot.rotation.z = w.sd * Math.sin(elapsed * 20) * 0.8;
        });
        if (flapping) dk.bodyGroup.rotation.x = -0.35;
        if (tt > 3.3) {
          dk.dabT = 8 + Math.random() * 14;
          dk.wings.forEach((w) => { w.pivot.visible = false; });
        }
      }
      if (!(dk.dabT < 0 && -dk.dabT > 2.4)) dk.bodyGroup.rotation.x = 1.25 * tip;
      dk.bodyGroup.position.y -= 0.06 * tip;
    }
  }

  // --- Eekhoorns: scharrelen bij hun boom, vluchten de stam in ---
  for (let i = 0; i < squirrels.length; i++) {
    const s = squirrels[i];
    const p = s.root.position;
    const dist = Math.hypot(p.x - px, p.z - pz);
    s.root.visible = dist <= 220; // zoals de andere dieren: verder weg niet tekenen
    if (dist > 140) continue;
    updateDetailLod(s.root, dist);
    if (s.knock) {
      // koprol na de aanrijding; daarna als de wiedeweerga de boom in
      if (updateKnock(s, s.root, dt)) continue;
      s.state = 'run';
      s.root.rotation.set(0, s.angle, 0);
    }
    if (!s.tree.intact || !s.tree.mesh.parent) {
      // Boom omgereden: zoek een nieuwe boom in de buurt
      const near = destructibles.find((d) => d.kind === 'tree' && d.intact && !d.instRefs && d.mesh.parent && Math.hypot(d.x - p.x, d.z - p.z) < 40);
      if (near) s.tree = near;
      s.state = 'ground';
      s.climbH = 0;
      s.root.rotation.set(0, s.angle, 0);
    }
    const tr = s.tree;
    const trunkR = 0.42 * (tr.mesh.scale?.x || 1);
    const groundY = getTerrainHeight(tr.x, tr.z);
    s.timer -= dt;
    const scared = dist < 16 || (horn && Math.hypot(p.x - horn.x, p.z - horn.z) < 30);
    if (s.state === 'ground') {
      if (scared) {
        s.state = 'run';
      } else {
        if (s.timer <= 0) {
          s.timer = 0.4 + Math.random() * 1.6;
          s.moving = !s.moving;
          s.angle += (Math.random() - 0.5) * 2.5;
          if (Math.hypot(p.x - tr.x, p.z - tr.z) > 4) s.angle = angleTo(p.x, p.z, tr.x, tr.z);
          if (Math.random() < 0.15) s.state = 'run';
        }
        if (s.moving) {
          const nx = p.x + Math.sin(s.angle) * 2.6 * dt;
          const nz = p.z + Math.cos(s.angle) * 2.6 * dt;
          p.set(nx, getTerrainHeight(nx, nz) + Math.abs(Math.sin(elapsed * 16 + i)) * 0.1, nz);
        }
        squirrelHop(s, elapsed * 16 + i, s.moving, dt);
        s.root.rotation.set(0, s.angle, 0);
        s.root.rotation.order = 'YXZ';
        s.tail.rotation.x = Math.sin(elapsed * 6 + i) * 0.2;
      }
    }
    if (s.state === 'run') {
      // Naar de stam rennen
      s.trunkAng = Math.atan2(p.x - tr.x, p.z - tr.z);
      const tx = tr.x + Math.sin(s.trunkAng) * trunkR;
      const tz = tr.z + Math.cos(s.trunkAng) * trunkR;
      s.angle = angleTo(p.x, p.z, tx, tz);
      const nx = p.x + Math.sin(s.angle) * 5 * dt;
      const nz = p.z + Math.cos(s.angle) * 5 * dt;
      p.set(nx, getTerrainHeight(nx, nz) + Math.abs(Math.sin(elapsed * 20 + i)) * 0.12, nz);
      s.root.rotation.set(0, s.angle, 0);
      squirrelHop(s, elapsed * 20 + i, true, dt);
      if (Math.hypot(nx - tx, nz - tz) < 0.3) {
        s.state = 'up';
        s.timer = 4 + Math.random() * 4;
      }
    } else if (s.state === 'up' || s.state === 'top' || s.state === 'down') {
      if (s.state === 'up') {
        s.climbH = Math.min(2.6, s.climbH + 3.2 * dt);
        if (s.climbH >= 2.6) s.state = 'top';
      } else if (s.state === 'top') {
        if (!scared) s.timer -= dt;
        if (s.timer <= 0) s.state = 'down';
      } else {
        s.climbH = Math.max(0, s.climbH - 2.4 * dt);
        if (s.climbH <= 0) {
          s.state = 'ground';
          s.timer = 1;
          s.angle = s.trunkAng;
          p.set(tr.x + Math.sin(s.trunkAng) * (trunkR + 0.5), groundY, tr.z + Math.cos(s.trunkAng) * (trunkR + 0.5));
        }
      }
      if (s.state !== 'ground') {
        // Op de stam: buik naar de boom, kop omhoog (of omlaag bij het afdalen); draait een beetje rond
        s.trunkAng += dt * (s.state === 'top' ? 0.2 : 1.0);
        const ox = Math.sin(s.trunkAng) * (trunkR + 0.12);
        const oz = Math.cos(s.trunkAng) * (trunkR + 0.12);
        p.set(tr.x + ox, groundY + 0.3 + s.climbH, tr.z + oz);
        s.root.rotation.order = 'YXZ';
        const yaw = Math.atan2(-ox, -oz);
        s.root.rotation.set(s.state === 'down' ? Math.PI / 2 : -Math.PI / 2, yaw, 0);
        s.tail.rotation.x = Math.sin(elapsed * 10 + i) * 0.3;
      }
    }
  }

  // --- Arenden: cirkelen hoog boven het eiland ---
  for (let i = 0; i < eagles.length; i++) {
    const e = eagles[i];
    if (e.dive) {
      // duik: in een boog omlaag naar het water, vlak over het water de vis grijpen en met de vis weer omhoog
      const d = e.dive;
      d.t += dt;
      const T = d.t;
      let x, y, z;
      if (T < 4) {
        const k = T / 4;
        const kk = k * k * (3 - 2 * k);
        x = d.from.x + (d.to.x - d.from.x) * kk;
        z = d.from.z + (d.to.z - d.from.z) * kk;
        y = d.from.y + (WATER_LEVEL + 0.6 - d.from.y) * Math.sin((k * Math.PI) / 2);
      } else if (T < 4.8) {
        const k = (T - 4) / 0.8;
        x = d.to.x + d.dir.x * 6 * k;
        z = d.to.z + d.dir.z * 6 * k;
        y = WATER_LEVEL + 0.6 + Math.sin(k * Math.PI) * 0.4;
        if (e.fish) e.fish.visible = true;
      } else {
        const k = Math.min(1, (T - 4.8) / 6);
        const kk = k * k * (3 - 2 * k);
        x = d.to.x + d.dir.x * 6 + (d.back.x - d.to.x - d.dir.x * 6) * kk;
        z = d.to.z + d.dir.z * 6 + (d.back.z - d.to.z - d.dir.z * 6) * kk;
        y = WATER_LEVEL + 0.6 + (d.back.y - WATER_LEVEL - 0.6) * Math.sin((k * Math.PI) / 2);
        if (k >= 1) {
          e.dive = null;
          if (e.fish) e.fish.visible = false;
          e.diveTimer = 45 + Math.random() * 60;
        }
      }
      const p0 = e.root.position.clone();
      e.root.position.set(x, y, z);
      const heading = Math.atan2(x - p0.x, z - p0.z);
      e.root.rotation.order = 'YXZ';
      e.root.rotation.set(T < 4 ? 0.35 : T < 4.8 ? -0.1 : -0.3, heading, 0);
      const flap = T > 4.4 ? Math.sin(elapsed * 10) * 0.55 : T < 4 ? -0.35 : 0.1;
      e.wings.forEach((w) => { w.pivot.rotation.z = w.side * (0.08 + flap); });
      continue;
    }
    e.diveTimer = (e.diveTimer ?? 20 + Math.random() * 40) - dt;
    if (e.diveTimer <= 0 && Math.hypot(e.root.position.x - px, e.root.position.z - pz) < 220) {
      // doel: een plek op het grote meer, niet te ver van waar hij nu vliegt
      const a = Math.random() * Math.PI * 2;
      const r = getLakeShoreRadius(a) * (0.3 + Math.random() * 0.4);
      const to = { x: Math.cos(a) * r, z: Math.sin(a) * r };
      const from = e.root.position.clone();
      const dl = Math.hypot(to.x - from.x, to.z - from.z) || 1;
      e.dive = { t: 0, from, to, dir: { x: (to.x - from.x) / dl, z: (to.z - from.z) / dl }, back: from.clone() };
      continue;
    }
    e.ang += (e.speed / e.radius) * dt * e.dir;
    // Het cirkelcentrum drijft langzaam over het eiland
    e.driftAng += dt * 0.02;
    const cx = e.cx + Math.cos(e.driftAng) * 60;
    const cz = e.cz + Math.sin(e.driftAng * 0.7) * 60;
    const x = cx + Math.cos(e.ang) * e.radius;
    const z = cz + Math.sin(e.ang) * e.radius;
    const pol = getIslandPolar(x, z);
    const coastR = getCoastRadius(pol.theta);
    const ground = pol.r < coastR ? Math.max(getTerrainHeight(x, z), WATER_LEVEL) : WATER_LEVEL;
    const y = Math.max(ground + 30, e.alt + Math.sin(elapsed * 0.3 + i) * 6);
    e.root.position.set(x, y, z);
    // Richting = raaklijn aan de cirkel, met een schuine bocht
    const heading = Math.atan2(-Math.sin(e.ang) * e.dir, Math.cos(e.ang) * e.dir);
    e.root.rotation.order = 'YXZ';
    e.root.rotation.set(0, heading, 0.35 * e.dir);
    // Af en toe een paar vleugelslagen, verder zweven
    e.flapTimer -= dt;
    let flap = 0;
    if (e.flapTimer < 0) {
      if (e.flapTimer < -1.6) e.flapTimer = 4 + Math.random() * 5;
      flap = Math.sin(elapsed * 9) * 0.45;
    }
    e.wings.forEach((w) => { w.pivot.rotation.z = w.side * (0.08 + flap); });
  }
}

export const wildlifeDebug = { moose, squirrels, eagles, landAnimals };
// het elandbeeld in Elm Green (places/downtown-parks.js) is een brons gegoten eland
export { createMoose };
