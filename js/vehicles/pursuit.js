import * as THREE from 'three';
import { sound } from '../core/audio.js';
import { bustedBannerEl } from '../core/dom.js';
import { scene, setAlignedTransform } from '../core/scene-setup.js';
import { markDynamic } from '../core/static.js';
import { showToast } from '../core/ui-controls.js';
import { addCash } from '../core/wallet.js';
import { crashSmoke, handleVehicleImpacts, nearPlayer } from '../physics/impacts.js';
import { getDriveHeightAndWaterState } from '../world/drive-surface.js';
import { nodes, nearestNode, shortestFrom, pathTo } from '../world/road-graph.js';
import { createRouteGuide } from './route-guide.js';
import { extraVehicles, vehicleRoots } from './traffic.js';
import { bumpVehicle, buildFamilyCarMesh, setVehicleLights } from './vehicles.js';
import { dutySpot } from './police.js';
import { playerImpact } from '../player/impact-feel.js';

// =========================================================
// POLITIE-ACHTERVOLGING (minigame): stap bij het Sheriff's Office in de dienstwagen (groene pijl). Bij Lakeside
// Bank in Downtown is net een overval gepleegd: rij erheen (groene pijlen op de weg). Zien de rovers je aankomen,
// dan gaan ze er in hun vluchtauto vandoor over het wegennet. Ram de vluchtauto tot hij kapot is (schadebalk) of
// zet hem klem; blijf binnen 240 m en binnen de tijd. Als sheriff krijg je geen gezocht-sterren.
// =========================================================
export const PURSUIT_NAME = 'Bank Robbery';
const BANK = { x: 63.5, z: 121.3 };   // gevel van Lakeside Bank aan Cedar Street (downtown-business.js)
const SPOT_R = 70;                    // zo dichtbij zien de rovers je aankomen
const V_MAX = 31;                     // topsnelheid vluchtauto (m/s); de dienstwagen haalt 39
const LAT_ACC = 10;                   // bochten: zo hard kan de vluchtauto erdoor
const ACC = 9;
const DEC = 16;
const LANE = 2.2;                     // rechts rijden
const TIME_LIMIT = 150;
const ESCAPE_DIST = 240;
const ESCAPE_TIME = 5;
const HIT_MIN = 4;                    // naderingssnelheid (m/s) vanaf waar een klap schade doet
const REWARD = 700;

// ---------- Vluchtroute: een gladde lijn over het wegennet met een snelheidsprofiel ----------
function smoothLine(pts) {
  // herbemonsteren op 2 m en twee keer afronden (Chaikin), zodat aansluitingen op kruispunten geen knik geven
  let res = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = res[res.length - 1];
    const b = pts[i];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.floor(d / 2);
    for (let k = 1; k <= n; k++) res.push({ x: a.x + (b.x - a.x) * (k * 2) / d, z: a.z + (b.z - a.z) * (k * 2) / d });
    if (d - n * 2 > 0.4) res.push({ x: b.x, z: b.z });
  }
  for (let pass = 0; pass < 2; pass++) {
    const out = [res[0]];
    for (let i = 0; i < res.length - 1; i++) {
      const a = res[i];
      const b = res[i + 1];
      out.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 });
    }
    out.push(res[res.length - 1]);
    res = out;
  }
  return res;
}
// cumulatieve afstand en de hoogste veilige snelheid per punt (bochten en op tijd afremmen)
function profile(line) {
  const n = line.length;
  const s = new Float64Array(n);
  for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z);
  const v = new Float64Array(n).fill(V_MAX);
  const W = 4;
  for (let i = W; i < n - W; i++) {
    const a = Math.atan2(line[i].x - line[i - W].x, line[i].z - line[i - W].z);
    const b = Math.atan2(line[i + W].x - line[i].x, line[i + W].z - line[i].z);
    let da = Math.abs(b - a);
    if (da > Math.PI) da = Math.PI * 2 - da;
    const k = da / Math.max(0.5, s[i + W] - s[i - W]);
    if (k > 1e-4) v[i] = Math.min(V_MAX, Math.sqrt(LAT_ACC / k));
  }
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * DEC * (s[i + 1] - s[i])));
  return { s, v };
}

// ---------- Weergave: rood lichtbaken boven de vluchtauto, HUD ----------
const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff4a3d, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 22, 16, 1, true), beaconMat);
beacon.visible = false;
scene.add(beacon);
markDynamic(beacon);

const route = createRouteGuide();
const hud = document.createElement('div');
hud.id = 'pursuit-hud';
hud.hidden = true;
document.body.appendChild(hud);
const fmt = (t) => {
  const s = Math.max(0, Math.ceil(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export const pursuit = {
  state: 'idle', // idle | approach (rij naar de bank) | flee (achtervolging) | caught (vluchtauto staat stil)
  veh: null,     // de dienstwagen van de speler
  car: null,     // de vluchtauto: { veh, line, prof, s, v, angle, kx, kz, y }
  damage: 0,
  timeLeft: 0,
  escapeT: 0,
  boxT: 0,
  hitCooldown: 0,
  caughtT: 0,
  cooldown: 0,
  rerouteTimer: 0
};

// rijbaanpunt op afstand s langs de lijn: midden van de rechterrijstrook, met de rijrichting
function poseAt(car, s) {
  const { line, prof } = car;
  const n = line.length;
  let i = car.idx || 0;
  while (i < n - 2 && prof.s[i + 1] < s) i++;
  while (i > 0 && prof.s[i] > s) i--;
  car.idx = i;
  const seg = Math.max(1e-3, prof.s[i + 1] - prof.s[i]);
  const f = THREE.MathUtils.clamp((s - prof.s[i]) / seg, 0, 1);
  const a = line[i];
  const b = line[Math.min(n - 1, i + 1)];
  const tx = (b.x - a.x) / seg;
  const tz = (b.z - a.z) / seg;
  return { x: a.x + (b.x - a.x) * f - tz * LANE, z: a.z + (b.z - a.z) * f + tx * LANE, tx, tz, vcap: prof.v[i] };
}

// een nieuw doel ver van de speler, zonder te keren; de nieuwe weg sluit aan op het eind van de huidige lijn
function planAhead(car, px, pz) {
  const end = car.line[car.line.length - 1];
  const prev = car.line[Math.max(0, car.line.length - 8)];
  const hx = end.x - prev.x;
  const hz = end.z - prev.z;
  const src = nearestNode(end.x, end.z);
  const tree = shortestFrom(src);
  let best = null;
  for (let k = 0; k < 160; k++) {
    const j = Math.floor(Math.random() * nodes.length);
    const d = tree.dist[j];
    if (!(d > 160 && d < 520)) continue;
    const path = pathTo(tree, j);
    if (path.length < 6) continue;
    const ax = path[5].x - path[0].x;
    const az = path[5].z - path[0].z;
    if (ax * hx + az * hz < 0) continue; // niet omkeren
    const score = Math.hypot(nodes[j].x - px, nodes[j].z - pz) + Math.random() * 60;
    if (!best || score > best.score) best = { score, path };
  }
  if (!best) { // geen doel zonder keren: dan toch keren
    for (let k = 0; k < 200 && !best; k++) {
      const j = Math.floor(Math.random() * nodes.length);
      if (tree.dist[j] > 120 && tree.dist[j] < 600) best = { path: pathTo(tree, j) };
    }
  }
  if (!best) return;
  // het deel van de lijn dat al gereden is weglaten (ruim achter de auto), het nieuwe stuk erachter plakken
  const keepFrom = Math.max(0, (car.idx || 0) - 20);
  const old = car.line.slice(keepFrom);
  const ds = car.prof.s[keepFrom];
  const line = smoothLine([...old.filter((_, i) => i % 3 === 0), ...best.path.slice(2)]);
  car.line = line;
  car.prof = profile(line);
  car.s -= ds;
  car.idx = 0;
  // s opnieuw op de lijn zoeken (de afronding verschuift de punten iets)
  let bi = 0;
  let bd = Infinity;
  const p = car.veh.root.position;
  for (let i = 0; i < Math.min(line.length, 80); i++) {
    const d = (line[i].x - p.x) ** 2 + (line[i].z - p.z) ** 2;
    if (d < bd) { bd = d; bi = i; }
  }
  car.s = car.prof.s[bi];
}

function placeCar(car, dt) {
  const pose = poseAt(car, car.s);
  const x = pose.x + car.kx;
  const z = pose.z + car.kz;
  const want = Math.atan2(pose.tx, pose.tz) + car.spin;
  if (dt === 0) car.angle = want;
  else {
    let diff = want - car.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    car.angle += THREE.MathUtils.clamp(diff, -3 * dt, 3 * dt);
  }
  const surf = getDriveHeightAndWaterState(x, z, car.y);
  const ahead = getDriveHeightAndWaterState(x + Math.sin(car.angle) * 2, z + Math.cos(car.angle) * 2, surf.height);
  car.y = surf.height;
  setAlignedTransform(car.veh.root, x, surf.height, z, car.angle, THREE.MathUtils.clamp(-Math.atan2(ahead.height - surf.height, 2), -0.5, 0.5));
  car.veh.wheels.forEach((w) => { w.rotation.x += (car.v * dt) / 0.46; });
  return pose;
}

function removeCar() {
  const car = pursuit.car;
  if (!car) return;
  scene.remove(car.veh.root);
  const i = extraVehicles.indexOf(car.veh);
  if (i >= 0) extraVehicles.splice(i, 1);
  pursuit.car = null;
  beacon.visible = false;
}

export function startPursuit(veh, px, pz) {
  removeCar();
  // de vluchtauto staat aan de stoep voor de bank, met de neus de straat in
  const bankNode = nearestNode(BANK.x, BANK.z);
  const tree = shortestFrom(bankNode);
  let first = null;
  for (let k = 0; k < 200 && !first; k++) {
    const j = Math.floor(Math.random() * nodes.length);
    if (tree.dist[j] > 160 && tree.dist[j] < 400) first = pathTo(tree, j);
  }
  if (!first) return;
  const line = smoothLine(first);
  const car = {
    veh: buildFamilyCarMesh('sedan', 0x2b2d33, 'Getaway Sedan'),
    line, prof: profile(line), s: 0, v: 0, angle: 0, kx: 0, kz: 0, spin: 0, y: undefined, idx: 0
  };
  scene.add(car.veh.root);
  setVehicleLights(car.veh, true);
  extraVehicles.push(car.veh);
  placeCar(car, 0);
  pursuit.car = car;
  pursuit.veh = veh;
  pursuit.state = 'approach';
  pursuit.damage = 0;
  pursuit.timeLeft = TIME_LIMIT;
  pursuit.escapeT = 0;
  pursuit.boxT = 0;
  pursuit.hitCooldown = 0;
  pursuit.rerouteTimer = 0;
  beacon.visible = true;
  hud.hidden = false;
  showRouteTo(px, pz);
  showToast(`${PURSUIT_NAME} at Lakeside Bank! Follow the green arrows downtown — ram the getaway car until it's wrecked`);
}

function showRouteTo(px, pz) {
  const p = pursuit.car.veh.root.position;
  const tree = shortestFrom(nearestNode(px, pz));
  const pts = pathTo(tree, nearestNode(p.x, p.z));
  route.show([{ x: px, y: getDriveHeightAndWaterState(px, pz).height, z: pz }, ...pts]);
}

export function cancelPursuit(reason) {
  if (pursuit.state === 'idle') return;
  pursuit.state = 'idle';
  pursuit.cooldown = 4;
  route.clear();
  removeCar();
  hud.hidden = true;
  if (reason) showToast(reason);
}

function showCaughtBanner() {
  const old = bustedBannerEl.innerHTML;
  bustedBannerEl.innerHTML = 'BUSTED!<span>You caught the bank robbers. Nice work, Sheriff.</span>';
  bustedBannerEl.classList.add('show');
  setTimeout(() => { bustedBannerEl.classList.remove('show'); bustedBannerEl.innerHTML = old; }, 2600);
}

function arrest() {
  pursuit.state = 'caught';
  pursuit.caughtT = 0;
  route.clear();
  sound.playImpact('big');
  showCaughtBanner();
  const bonus = Math.round(pursuit.timeLeft) * 4;
  addCash(REWARD + bonus, `Robbers caught with ${fmt(pursuit.timeLeft)} to spare`);
}

// Elk beeld na de rijfysica (niet tijdens het vliegen)
export function updatePursuit(dt, elapsed, playerVeh, carState) {
  if (pursuit.cooldown > 0) pursuit.cooldown -= dt;
  const p = playerVeh.root.position;
  const speed = Math.hypot(carState.vx, carState.vz);

  if (pursuit.state === 'idle') {
    // opnieuw: met de dienstwagen stilstaan op zijn vak bij het bureau
    if (playerVeh.isDutyCruiser && pursuit.cooldown <= 0 && Math.hypot(p.x - dutySpot.x, p.z - dutySpot.z) < 6 && speed < 2.5) startPursuit(playerVeh, p.x, p.z);
    return;
  }
  if (playerVeh !== pursuit.veh) {
    cancelPursuit(`${PURSUIT_NAME} called off — you left the cruiser`);
    return;
  }
  const car = pursuit.car;
  const cp = car.veh.root.position;
  const dist = Math.hypot(p.x - cp.x, p.z - cp.z);
  beacon.position.set(cp.x, cp.y + 11, cp.z);
  beaconMat.opacity = 0.32 + 0.12 * Math.sin(elapsed * 6);

  if (pursuit.state === 'caught') {
    pursuit.caughtT += dt;
    car.v = Math.max(0, car.v - 18 * dt);
    car.s += car.v * dt;
    car.kx *= 1 - 2 * dt;
    car.kz *= 1 - 2 * dt;
    placeCar(car, dt);
    if (pursuit.caughtT > 6) cancelPursuit(null);
    hud.innerHTML = `<b>${PURSUIT_NAME}</b><span class="ok">BUSTED</span>`;
    return;
  }

  if (pursuit.state === 'approach') {
    pursuit.rerouteTimer -= dt;
    if (pursuit.rerouteTimer <= 0) {
      pursuit.rerouteTimer = 1;
      if (route.distTo(p.x, p.z) > 22) showRouteTo(p.x, p.z);
    }
    if (dist < SPOT_R) {
      pursuit.state = 'flee';
      route.clear();
      playerVeh.playerSirenOn = true;
      showToast('They spotted you — the getaway car is making a run for it!');
    }
    hud.innerHTML = `<b>${PURSUIT_NAME}</b><span>Drive to Lakeside Bank</span><span>${Math.round(dist)} m</span>`;
    return;
  }

  // ---- flee: de vluchtauto rijdt over zijn lijn; verder vooruit plannen als het eind in zicht komt ----
  pursuit.timeLeft -= dt;
  if (pursuit.hitCooldown > 0) pursuit.hitCooldown -= dt;
  if (car.prof.s[car.prof.s.length - 1] - car.s < 60) planAhead(car, p.x, p.z);
  const pose = poseAt(car, car.s);
  // een kapotte auto haalt zijn topsnelheid niet meer; is de speler ver weg, dan even wat rustiger (eerlijk)
  let vWant = pose.vcap * (1 - pursuit.damage * 0.0035) * (dist > 150 ? 0.85 : 1);
  // de speler staat vlak voor de vluchtauto: remmen (zo zet je hem klem)
  const fx = Math.sin(car.angle);
  const fz = Math.cos(car.angle);
  const ahead = (p.x - cp.x) * fx + (p.z - cp.z) * fz;
  const side = Math.abs((p.x - cp.x) * fz - (p.z - cp.z) * fx);
  if (ahead > 0 && ahead < 9 && side < 2.6) vWant = Math.min(vWant, Math.max(0, (ahead - 4) * 2));
  car.v = car.v < vWant ? Math.min(vWant, car.v + ACC * dt) : Math.max(vWant, car.v - DEC * dt);
  car.s += car.v * dt;
  // een klap ebt weg: de auto zwaait terug naar zijn rijstrook
  car.kx *= Math.max(0, 1 - 1.4 * dt);
  car.kz *= Math.max(0, 1 - 1.4 * dt);
  car.spin *= Math.max(0, 1 - 2.5 * dt);
  placeCar(car, dt);

  const vx = Math.sin(car.angle) * car.v;
  const vz = Math.cos(car.angle) * car.v;
  // omver rijden wat er los staat (bankjes, prullenbakken, lantaarns), net als de politie
  handleVehicleImpacts(cp.x, cp.z, car.veh.radius, vx, vz, 1.2, { brake(f) { car.v *= f; } });
  // verkeer: wegduwen en zelf afremmen
  for (const o of vehicleRoots) {
    if (o.root === car.veh.root || o.root === playerVeh.root) continue;
    const dx = o.root.position.x - cp.x;
    const dz = o.root.position.z - cp.z;
    const minR = car.veh.radius + o.r;
    if (dx * dx + dz * dz < minR * minR && Math.abs(o.root.position.y - cp.y) < 3) {
      if (o.tv && car.v > 4) {
        const tr = bumpVehicle(o.tv.veh, dx, dz, car.v, 1300 * 1.2);
        if (tr > 0) {
          o.tv.crashStop = 1.4 + Math.min(2.5, tr * 0.2);
          crashSmoke(o.root.position.x, o.root.position.y, o.root.position.z, tr);
        }
        if (nearPlayer(cp.x, cp.z, 45)) sound.playImpact('small');
      }
      car.v *= 0.6;
    }
  }

  // ---- de speler ramt de vluchtauto ----
  const minHit = playerVeh.radius + car.veh.radius;
  if (dist < minHit && dist > 0.001) {
    const nx = (cp.x - p.x) / dist;
    const nz = (cp.z - p.z) / dist;
    const closing = (carState.vx - vx) * nx + (carState.vz - vz) * nz;
    const push = minHit - dist;
    p.x -= nx * push * 0.5;
    p.z -= nz * push * 0.5;
    car.kx += nx * push * 0.5;
    car.kz += nz * push * 0.5;
    if (closing > 0) {
      carState.vx -= closing * nx * 0.6;
      carState.vz -= closing * nz * 0.6;
    }
    if (closing > HIT_MIN && pursuit.hitCooldown <= 0) {
      pursuit.hitCooldown = 0.6;
      pursuit.damage = Math.min(100, pursuit.damage + closing * 2.4);
      car.kx += nx * Math.min(3, closing * 0.15);
      car.kz += nz * Math.min(3, closing * 0.15);
      car.spin += (nx * fz - nz * fx > 0 ? 1 : -1) * Math.min(0.6, closing * 0.03);
      car.v *= 0.55;
      sound.playImpact(closing > 14 ? 'big' : 'small');
      playerImpact(closing, nx, nz);
      crashSmoke(cp.x, cp.y, cp.z, closing);
      if (pursuit.damage >= 100) { arrest(); return; }
    }
  }
  // rookpluimpje uit een zwaar beschadigde auto
  if (pursuit.damage > 55 && Math.random() < dt * 3) crashSmoke(cp.x, cp.y, cp.z, 6 + pursuit.damage * 0.04);

  // klemgezet: de vluchtauto staat stil met de dienstwagen ertegenaan
  if (car.v < 2.5 && dist < 7.5) {
    pursuit.boxT += dt;
    if (pursuit.boxT > 2) { arrest(); return; }
  } else pursuit.boxT = Math.max(0, pursuit.boxT - dt);

  // kwijt of te laat
  pursuit.escapeT = dist > ESCAPE_DIST ? pursuit.escapeT + dt : 0;
  if (pursuit.escapeT > ESCAPE_TIME) { cancelPursuit('The robbers got away! Stop at the Sheriff\'s Office to try again'); return; }
  if (pursuit.timeLeft <= 0) { cancelPursuit('Out of time — the robbers got away! Stop at the Sheriff\'s Office to try again'); return; }

  const low = pursuit.timeLeft < 20 ? ' low' : '';
  const far = dist > ESCAPE_DIST * 0.75 ? ' low' : '';
  const dmg = Math.round(pursuit.damage);
  hud.innerHTML = `<b>${PURSUIT_NAME}</b><span class="time${low}">${fmt(pursuit.timeLeft)}</span>`
    + `<span class="dmg"><i style="width:${dmg}%"></i></span><span class="dist${far}">${Math.round(dist)} m</span>`;
}

// voor tests
export const pursuitDebug = { smoothLine, profile, poseAt, planAhead, placeCar, BANK, V_MAX, ESCAPE_DIST };
