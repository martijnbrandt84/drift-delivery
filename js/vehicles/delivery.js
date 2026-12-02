import * as THREE from 'three';
import { scene, createOutlinedMesh } from '../core/scene-setup.js';
import { markDynamic } from '../core/static.js';
import { showToast } from '../core/ui-controls.js';
import { addCash } from '../core/wallet.js';
import { allRoadNetworks, isInsideIntersection, streetSampleSets, TOWN_ELEV, TOWN_BOUNDS } from '../world/roads.js';
import { ruralLots } from '../world/water-lots.js';
import { getDriveHeightAndWaterState } from '../world/drive-surface.js';
import { fitText } from '../core/sign-text.js';

// =========================================================
// BEZORG-MINIGAME: stap bij Pine Burger op de bezorgscooter, breng drie bestellingen naar adressen verspreid over
// Downtown Pinewood en wees op tijd terug. De tijd volgt uit de kortste route over het wegennet (beste volgorde
// van de drie adressen) en hoe lang je daar normaal over doet (rustig tempo, afremmen voor bochten), plus 10% marge.
// De route naar het volgende adres ligt als lichtgroene pijlenstrook op de weg; elk adres heeft een gouden
// lichtzuil met een nummer. Stop in de cirkel om te bezorgen.
// =========================================================
export const DELIVERY_NAME = 'Pine Burger Delivery';
const MARGIN = 1.10;
const V_NORMAL = 24;     // gewoon doorrijden op de scooter (m/s, zoals stats.baseSpeed)
const LAT_ACC = 9;       // bochten: zo hard dat je er rustig doorheen komt
const ACC = 12;
const DEC = 14;
const STOP_TIME = 3;     // stoppen en de bestelling afgeven
const DELIVER_R = 6.5;
const REWARD = 450;

// ---------- Wegennet als graaf (knopen om de ~3 m, verbonden langs de weg en op kruispunten) ----------
const nodes = [];   // { x, y, z, net }
const adj = [];     // [[buur, afstand], ...]
function link(a, b) {
  const d = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z);
  adj[a].push([b, d]);
  adj[b].push([a, d]);
}
allRoadNetworks.forEach((net, ni) => {
  const s = net.samples;
  if (s.length < 2) return;
  const step = Math.max(1, Math.round(3 / (Math.hypot(s[1].x - s[0].x, s[1].z - s[0].z) || 1)));
  const first = nodes.length;
  for (let i = 0; i < s.length; i += step) {
    nodes.push({ x: s[i].x, y: s[i].y, z: s[i].z, net: ni });
    adj.push([]);
  }
  if ((s.length - 1) % step) { // het eindpunt altijd meenemen (aansluiting op een kruispunt)
    const e = s[s.length - 1];
    nodes.push({ x: e.x, y: e.y, z: e.z, net: ni });
    adj.push([]);
  }
  for (let k = first + 1; k < nodes.length; k++) link(k - 1, k);
  if (net.isClosed) link(nodes.length - 1, first);
});
// kruispunten en aansluitingen: knopen van verschillende wegen die (bijna) samenvallen, op gelijke hoogte
{
  const CELL = 8;
  const grid = new Map();
  const key = (cx, cz) => cx * 100003 + cz;
  nodes.forEach((n, i) => {
    const k = key(Math.floor(n.x / CELL), Math.floor(n.z / CELL));
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  });
  nodes.forEach((n, i) => {
    const cx = Math.floor(n.x / CELL);
    const cz = Math.floor(n.z / CELL);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      for (const j of grid.get(key(cx + dx, cz + dz)) || []) {
        if (j <= i || nodes[j].net === n.net) continue;
        if (Math.abs(nodes[j].y - n.y) > 1.6) continue; // brug over een andere weg
        if (Math.hypot(nodes[j].x - n.x, nodes[j].z - n.z) < 6.5) link(i, j);
      }
    }
  });
}

function nearestNode(x, z) {
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    const d = (nodes[i].x - x) ** 2 + (nodes[i].z - z) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

// Dijkstra met een binaire heap; geeft afstanden en voorgangers vanaf één knoop
function shortestFrom(src) {
  const n = nodes.length;
  const dist = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const heap = [];
  const push = (d, i) => {
    heap.push([d, i]);
    let c = heap.length - 1;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (heap[p][0] <= heap[c][0]) break;
      [heap[p], heap[c]] = [heap[c], heap[p]];
      c = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let c = 0;
      for (;;) {
        const l = c * 2 + 1;
        const r = l + 1;
        let m = c;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === c) break;
        [heap[m], heap[c]] = [heap[c], heap[m]];
        c = m;
      }
    }
    return top;
  };
  dist[src] = 0;
  push(0, src);
  while (heap.length) {
    const [d, i] = pop();
    if (d > dist[i]) continue;
    for (const [j, w] of adj[i]) {
      const nd = d + w;
      if (nd < dist[j]) { dist[j] = nd; prev[j] = i; push(nd, j); }
    }
  }
  return { dist, prev };
}
function pathTo(tree, dst) {
  const out = [];
  for (let i = dst; i !== -1; i = tree.prev[i]) out.push(i);
  return out.reverse().map((i) => ({ x: nodes[i].x, y: nodes[i].y, z: nodes[i].z }));
}

// Rijtijd over een lijn: optrekken vanuit stilstand, op tijd afremmen voor bochten en voor de stop aan het eind
function legTime(pts) {
  const n = pts.length;
  if (n < 2) return 0;
  const seg = [];
  for (let i = 0; i < n - 1; i++) seg.push(Math.max(0.01, Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z)));
  const v = new Float64Array(n).fill(V_NORMAL);
  for (let i = 1; i < n - 1; i++) {
    const a = Math.atan2(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    const b = Math.atan2(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
    let da = Math.abs(b - a);
    if (da > Math.PI) da = Math.PI * 2 - da;
    const k = da / ((seg[i - 1] + seg[i]) * 0.5); // kromming
    if (k > 1e-4) v[i] = Math.min(V_NORMAL, Math.sqrt(LAT_ACC / k));
  }
  v[0] = 0;
  v[n - 1] = 0;
  for (let i = 1; i < n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * ACC * seg[i - 1]));
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * DEC * seg[i]));
  let t = 0;
  for (let i = 0; i < n - 1; i++) t += seg[i] / Math.max(0.5, (v[i] + v[i + 1]) * 0.5);
  return t;
}

// ---------- Bezorgadressen: op de stoep langs de straten van Downtown, niet op een kruispunt ----------
const addressPool = [];
streetSampleSets.forEach(({ samples }) => {
  for (let i = 0; i < samples.length; i += 6) {
    const s = samples[i];
    if (Math.abs(s.baseElev - TOWN_ELEV) > 0.05) continue;
    if (s.x < TOWN_BOUNDS.minX + 4 || s.x > TOWN_BOUNDS.maxX - 4 || s.z < TOWN_BOUNDS.minZ + 4 || s.z > TOWN_BOUNDS.maxZ - 4) continue;
    if (isInsideIntersection(s.x, s.z, 2.5)) continue; // niet op of vlak bij een kruispunt
    [-1, 1].forEach((side) => {
      const off = s.halfWidth + 1.5; // midden op de stoep
      addressPool.push({ x: s.x + s.nx * off * side, z: s.z + s.nz * off * side, roadX: s.x, roadZ: s.z });
    });
  }
});
function pickAddresses(n = 3) {
  for (let tries = 0; tries < 200; tries++) {
    const pick = [];
    for (let k = 0; k < 400 && pick.length < n; k++) {
      const a = addressPool[Math.floor(Math.random() * addressPool.length)];
      if (pick.every((b) => Math.hypot(a.x - b.x, a.z - b.z) > 55)) pick.push(a);
    }
    if (pick.length === n) return pick;
  }
  return addressPool.slice(0, n);
}

// ---------- Pine Burger: plek van de scooter en de weg naar buiten (over de inrit) ----------
const burgerLot = ruralLots.find((l) => l.type === 'diner');
const lotPt = (lx, lz) => {
  const c = Math.cos(burgerLot.yaw);
  const s = Math.sin(burgerLot.yaw);
  return { x: burgerLot.x + lx * c + lz * s, z: burgerLot.z - lx * s + lz * c };
};
export const SCOOTER_SPOT = burgerLot ? { lx: -4.4, lz: 2.3 } : null;
const startPt = burgerLot ? lotPt(SCOOTER_SPOT.lx, SCOOTER_SPOT.lz) : { x: 0, z: 0 };
const drivewayPts = burgerLot ? [lotPt(0.5, 7.1), lotPt(0.5, burgerLot.dist - 4.6)] : [];
// hoogte van een punt: op het terrein van Pine Burger de hoogte van het plein, elders het rijoppervlak
const nearBurger = (p) => burgerLot && Math.hypot(p.x - burgerLot.x, p.z - burgerLot.z) < burgerLot.dist + 2;
const withHeight = (p) => ({ x: p.x, y: nearBurger(p) ? burgerLot.roadY : getDriveHeightAndWaterState(p.x, p.z).height, z: p.z });

// ---------- Weergave: route op de weg, lichtzuilen bij de adressen, HUD ----------
const chevronTex = (() => {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(156,240,108,0.55)';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#e9ffd8';
  ctx.strokeStyle = '#2a1810';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(10, 14); ctx.lineTo(32, 46); ctx.lineTo(54, 14); ctx.lineTo(54, 26); ctx.lineTo(32, 58); ctx.lineTo(10, 26); ctx.closePath();
  ctx.fill();
  ctx.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapT = THREE.RepeatWrapping;
  return t;
})();
const routeMat = new THREE.MeshBasicMaterial({ map: chevronTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, toneMapped: false });
let routeMesh = null;
let routePts = [];

function buildRibbon(pts) {
  // gelijkmatig herbemonsteren (~1,5 m) en de hoogte iets gladstrijken
  const res = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = res[res.length - 1];
    const b = pts[i];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.floor(d / 1.5);
    for (let k = 1; k <= n; k++) {
      const f = (k * 1.5) / d;
      res.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f });
    }
    if (d - n * 1.5 > 0.3) res.push(b);
  }
  const pos = [];
  const uv = [];
  const idx = [];
  let along = 0;
  const HW = 0.7;
  for (let i = 0; i < res.length; i++) {
    const a = res[Math.max(0, i - 1)];
    const b = res[Math.min(res.length - 1, i + 1)];
    const dl = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = -(b.z - a.z) / dl;
    const nz = (b.x - a.x) / dl;
    if (i > 0) along += Math.hypot(res[i].x - res[i - 1].x, res[i].z - res[i - 1].z);
    const y = res[i].y + 0.2; // net boven het asfalt (de weg ligt iets boven de wegpunten)
    pos.push(res[i].x + nx * HW, y, res[i].z + nz * HW, res[i].x - nx * HW, y, res[i].z - nz * HW);
    uv.push(0, -along / 1.6, 1, -along / 1.6);
    if (i > 0) {
      const p = (i - 1) * 2;
      idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
function showRoute(pts) {
  if (routeMesh) { scene.remove(routeMesh); routeMesh.geometry.dispose(); routeMesh = null; }
  routePts = pts;
  if (!pts || pts.length < 2) return;
  routeMesh = new THREE.Mesh(buildRibbon(pts), routeMat);
  routeMesh.renderOrder = 2;
  routeMesh.frustumCulled = false;
  scene.add(routeMesh);
  markDynamic(routeMesh);
}

const beamMat = new THREE.MeshBasicMaterial({ color: 0xffc83d, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
const ringMat = new THREE.MeshBasicMaterial({ color: 0xffc83d, toneMapped: false });
const beamGeo = new THREE.CylinderGeometry(1.5, 1.5, 16, 20, 1, true);
const ringGeo = new THREE.TorusGeometry(DELIVER_R - 0.6, 0.16, 6, 40);
ringGeo.rotateX(Math.PI / 2);
function numberTexture(label) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffc83d';
  ctx.strokeStyle = '#2a1810';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(64, 64, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2a1810';
  fitText(ctx, label, 64, 66, 70, 76);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function makeStopMarker(p, label) {
  const g = new THREE.Group();
  g.position.set(p.x, withHeight(p).y, p.z);
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.y = 8;
  g.add(beam);
  const ring = createOutlinedMesh(ringGeo, ringMat, 0.04, false);
  ring.position.y = 0.25;
  g.add(ring);
  const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: numberTexture(label), depthTest: false, toneMapped: false }));
  badge.scale.set(2.6, 2.6, 1);
  badge.position.y = 6;
  badge.renderOrder = 5;
  g.add(badge);
  scene.add(g);
  markDynamic(g);
  return { g, badge, ring };
}

const hud = document.createElement('div');
hud.id = 'delivery-hud';
hud.hidden = true;
document.body.appendChild(hud);

const fmt = (t) => {
  const s = Math.max(0, Math.ceil(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export const delivery = {
  state: 'idle', // idle | active
  veh: null,
  stops: [],       // { x, z, done, marker }
  leg: 0,          // 0..2 = adres, 3 = terug naar Pine Burger
  limit: 0,
  timeLeft: 0,
  cooldown: 0,
  rerouteTimer: 0,
  optimal: 0
};

function clearMarkers() {
  delivery.stops.forEach((s) => { if (s.marker) { scene.remove(s.marker.g); s.marker = null; } });
  showRoute(null);
}

function targetOf(leg) {
  return leg < 3 ? delivery.stops[leg] : { x: startPt.x, z: startPt.z };
}

// route van een punt naar het doel van de huidige etappe, over de weg
function routeFrom(x, z, leg) {
  const t = targetOf(leg);
  const tree = shortestFrom(nearestNode(x, z));
  const path = pathTo(tree, nearestNode(t.x, t.z));
  const pts = [withHeight({ x, z }), ...path];
  if (leg === 3) drivewayPts.slice().reverse().concat([startPt]).forEach((p) => pts.push(withHeight(p)));
  else pts.push(withHeight(t));
  return pts;
}

export function startDelivery(veh) {
  if (!burgerLot) return;
  clearMarkers();
  const addrs = pickAddresses(3);
  // beste volgorde: alle zes volgordes over de kortste wegafstanden
  const outPts = [withHeight(startPt), ...drivewayPts.map(withHeight)];
  const roadStart = nearestNode(drivewayPts[1].x, drivewayPts[1].z);
  const addrNodes = addrs.map((a) => nearestNode(a.x, a.z));
  const trees = [roadStart, ...addrNodes].map((n) => shortestFrom(n));
  const nodeOf = [roadStart, ...addrNodes];
  let best = null;
  for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    const seq = [0, ...order.map((o) => o + 1), 0];
    let d = 0;
    for (let k = 0; k < seq.length - 1; k++) d += trees[seq[k]].dist[nodeOf[seq[k + 1]]];
    if (!best || d < best.d) best = { d, seq };
  }
  // tijd per etappe met het snelheidsprofiel, de inrit heen en terug, en even stoppen bij elk adres
  let total = 0;
  let length = 0;
  const legs = [];
  for (let k = 0; k < best.seq.length - 1; k++) {
    const path = pathTo(trees[best.seq[k]], nodeOf[best.seq[k + 1]]);
    const from = best.seq[k] === 0 ? outPts : [withHeight(addrs[best.seq[k] - 1])];
    const to = best.seq[k + 1] === 0 ? drivewayPts.slice().reverse().concat([startPt]).map(withHeight) : [withHeight(addrs[best.seq[k + 1] - 1])];
    const pts = [...from, ...path, ...to];
    legs.push(pts);
    total += legTime(pts) + STOP_TIME;
    for (let i = 1; i < pts.length; i++) length += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  }
  delivery.stops = best.seq.slice(1, 4).map((i, k) => {
    const a = addrs[i - 1];
    return { x: a.x, z: a.z, done: false, marker: makeStopMarker(a, String(k + 1)) };
  });
  delivery.state = 'active';
  delivery.veh = veh;
  delivery.leg = 0;
  delivery.optimal = length;
  delivery.limit = Math.ceil(total * MARGIN);
  delivery.timeLeft = delivery.limit;
  delivery.rerouteTimer = 1;
  showRoute(legs[0]);
  hud.hidden = false;
  showToast(`${DELIVERY_NAME}: 3 orders across Pinewood. Be back within ${fmt(delivery.limit)}! Follow the green arrows`);
}

export function cancelDelivery(reason) {
  if (delivery.state === 'idle') return;
  delivery.state = 'idle';
  delivery.cooldown = 4;
  clearMarkers();
  hud.hidden = true;
  if (reason) showToast(reason);
}

function distToRoute(x, z) {
  let best = Infinity;
  for (let i = 0; i < routePts.length; i += 2) best = Math.min(best, Math.hypot(routePts[i].x - x, routePts[i].z - z));
  return best;
}

// Elke frame na de rijfysica (niet tijdens het vliegen)
export function updateDelivery(dt, elapsed, playerVeh, carState) {
  if (delivery.cooldown > 0) delivery.cooldown -= dt;
  const p = playerVeh.root.position;
  const speed = Math.hypot(carState.vx, carState.vz);

  if (delivery.state === 'idle') {
    // nieuwe bestellingen: met de scooter stilstaan op de bezorgplek bij Pine Burger
    if (playerVeh.isDeliveryScooter && delivery.cooldown <= 0 && Math.hypot(p.x - startPt.x, p.z - startPt.z) < 5 && speed < 2.5) startDelivery(playerVeh);
    return;
  }
  if (playerVeh !== delivery.veh) {
    cancelDelivery(`${DELIVERY_NAME} cancelled — you left the scooter`);
    return;
  }

  delivery.timeLeft -= dt;
  // de lichtzuilen deinen zacht; het volgende adres is groot, de latere kleiner
  delivery.stops.forEach((s, k) => {
    if (!s.marker) return;
    const active = k === delivery.leg;
    s.marker.badge.position.y = 6 + Math.sin(elapsed * 2.2 + k) * 0.3;
    s.marker.g.scale.setScalar(active ? 1 : 0.6);
  });

  const t = targetOf(delivery.leg);
  const dTarget = Math.hypot(p.x - t.x, p.z - t.z);
  if (delivery.leg < 3 && dTarget < DELIVER_R && speed < 7) {
    const s = delivery.stops[delivery.leg];
    s.done = true;
    scene.remove(s.marker.g);
    s.marker = null;
    delivery.leg++;
    showToast(delivery.leg < 3 ? `Order ${delivery.leg} delivered! On to address ${delivery.leg + 1}` : 'All orders delivered! Back to Pine Burger');
    showRoute(routeFrom(p.x, p.z, delivery.leg));
    delivery.rerouteTimer = 1;
  } else if (delivery.leg === 3 && dTarget < 7) {
    const left = delivery.timeLeft;
    const bonus = Math.round(left) * 5;
    cancelDelivery(null);
    addCash(REWARD + bonus, `All orders delivered with ${fmt(left)} to spare`);
    return;
  }

  if (delivery.timeLeft <= 0) {
    cancelDelivery('Too late — the food went cold! Stop at Pine Burger for new orders');
    return;
  }

  // van de route af gereden: opnieuw de kortste weg vanaf hier
  delivery.rerouteTimer -= dt;
  if (delivery.rerouteTimer <= 0) {
    delivery.rerouteTimer = 1;
    if (distToRoute(p.x, p.z) > 22) showRoute(routeFrom(p.x, p.z, delivery.leg));
  }

  const done = delivery.stops.filter((s) => s.done).length;
  const low = delivery.timeLeft < 20 ? ' low' : '';
  hud.innerHTML = `<b>${DELIVERY_NAME}</b><span class="time${low}">${fmt(delivery.timeLeft)}</span><span class="pct">${done}/3 delivered</span><span>${Math.round(dTarget)} m</span>`;
}

// voor tests en audits
export const deliveryDebug = { nodes, adj, addressPool, shortestFrom, nearestNode, legTime, startPt };
