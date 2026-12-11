import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat } from '../core/scene-setup.js';
import { allRoadNetworks, getClosestNetworkRoad, getDistToRivers, WATER_LEVEL } from './roads.js';
import { TOWN_STREETS, TOWN_BOUNDS, TOWN_PARK_ZONES } from './town-plan.js';
import { getTerrainHeight } from './terrain.js';
import { ruralLots, getLotFlatBoxDist, drivewayHalfWidth } from './water-lots.js';
import { hardColliders } from '../physics/demolition.js';
import { clearPaths } from '../places/town-kit.js';
import { tileOutlines, TILE } from '../core/merge-static.js';
import { substationLot, substationPortal } from '../places/substation.js';

// =========================================================
// ELEKTRICITEITSNET: één verbonden net vanuit het onderstation bij de zagerij (places/substation.js).
//
// - Route: alleen langs wegen waar de stroom naar een afnemer gaat (elk huis, elke boerderij en elk bedrijf langs
//   de landwegen, en Downtown). De kortste weg over het wegennet vanaf het onderstation naar elke afnemer; samen een
//   boom, zodat elke draad via palen aan het onderstation hangt. Wegen zonder afnemers krijgen geen draad.
// - Nooit in Downtown of Lake Park (daar ligt de kabel onder de grond), nooit over of langs de rode hangbrug, niet op
//   bruggen. Een rivier steekt de lijn over met één lange overspanning tussen twee hogere palen naast de brug.
// - Hoofdlijn (3 draden, dwarsarm, 10,5 m) waar de lijn veel afnemers voedt; zijlijn (2 draden, 9 m) naar de rest.
// - Per stuk route één kant van de weg; is er geen plek, dan schuift de paal op of steekt de lijn de weg over.
// - Op een kruising takt de zijlijn af met een overspanning naar de paal van de andere lijn.
// - Eindpalen hebben een tuidraad met een gele beschermkoker. Een afnemer langs de lijn krijgt een aansluitpaaltje
//   met meterkast naast de inrit en een aansluitdraad vanaf de dichtstbijzijnde paal (met transformator). Een
//   afnemer in de dorpszone (Downtown, de meerweg) krijgt een kabel onder de grond: een stijgbuis op de laatste paal.
// Bewaakt door tools/tests/street-furniture.test.mjs (verbonden, geen gat, tuidraden, aansluitingen).
// =========================================================
export const POLE = { h: 10.5, armY: 9.75, armW: 2.4, spacing: 40, minSpacing: 18, maxSpan: 56, riverSpan: 85, offset: 3.4, branchH: 9.0, tallExtra: 3.0 };
export const powerPoles = []; // { x, z, y, yaw, road, kind: 'main'|'branch'|'portal'|'service', tall, transformer, riser, guy }
export const powerSpans = []; // [i, j] indexen in powerPoles (draden tussen palen, ook naar het portaal)
export const serviceDrops = []; // [lijnpaal, aansluitpaal, kavel]
export const powerCustomers = []; // { name, type, fed: 'overhead'|'underground', pole }
export const powerGaps = []; // plekken waar de lijn niet door kon (hoort leeg te zijn)

const TOWN_PAD = 22;
export function inTownZone(x, z) {
  if (x > TOWN_BOUNDS.minX - TOWN_PAD && x < TOWN_BOUNDS.maxX + TOWN_PAD && z > TOWN_BOUNDS.minZ - TOWN_PAD - 20 && z < TOWN_BOUNDS.maxZ + TOWN_PAD) return true;
  return TOWN_PARK_ZONES.some((p) => x > p.minX - 8 && x < p.maxX + 8 && z > p.minZ - 8 && z < p.maxZ + 8);
}
const isTownStreet = (id) => TOWN_STREETS.some((s) => s.id === id);
let redBridgePts = []; // punten van de rode hangbrug: geen paal of draad binnen RED_BRIDGE_CLEAR
export const RED_BRIDGE_CLEAR = 25;
export function nearRedBridge(x, z, r = RED_BRIDGE_CLEAR) { return redBridgePts.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < r * r); }

const woodMat = makeToonMat(0x6b4a2e);
const armWoodMat = makeToonMat(0x7a5634);
const insulatorMat = makeToonMat(0x9cc4ad);
const transformerMat = makeToonMat(0x9aa1a6);
export const steelMat = makeToonMat(0x8b9096); // ook de paaltjes van de verkeersborden (world/street-furniture.js)
const sleeveMat = makeToonMat(0xf2c84b);

// ---------------------------------------------------------
// 1. Het wegennet als graaf (punten langs de weg), zonder dorpszone en zonder de rode hangbrug
// ---------------------------------------------------------
function buildGraph() {
  const nets = allRoadNetworks.filter((n) => !isTownStreet(n.id) && n.samples.length >= 10);
  const nodes = []; // { net, i, x, z, s }
  const adj = [];
  const base = [];
  const redBridge = []; // punten van de rode hangbrug (voor de afstandsregel)
  nets.forEach((n, k) => {
    base[k] = nodes.length;
    const S = n.samples;
    // bruggen: aaneengesloten stukken onBridge; langer dan 60 m is de rode hangbrug
    const bridgeLen = new Array(S.length).fill(0);
    for (let i = 0; i < S.length;) {
      if (!S[i].onBridge) { i++; continue; }
      let j = i;
      while (j + 1 < S.length && S[j + 1].onBridge) j++;
      const L = Math.hypot(S[j].x - S[i].x, S[j].z - S[i].z);
      for (let q = i; q <= j; q++) bridgeLen[q] = L;
      i = j + 1;
    }
    S.forEach((s, i) => {
      const red = bridgeLen[i] > 60;
      if (red) redBridge.push(s);
      nodes.push({ net: k, i, x: s.x, z: s.z, s, ok: !red && !inTownZone(s.x, s.z), bridge: s.onBridge });
      adj.push([]);
    });
  });
  const link = (a, b, w) => { adj[a].push([b, w]); adj[b].push([a, w]); };
  nets.forEach((n, k) => {
    const S = n.samples;
    for (let i = 1; i < S.length; i++) {
      const a = base[k] + i - 1;
      const b = base[k] + i;
      if (!nodes[a].ok || !nodes[b].ok) continue;
      const d = Math.hypot(S[i].x - S[i - 1].x, S[i].z - S[i - 1].z);
      link(a, b, d + (S[i].onBridge ? 2 : 0));
    }
    if (n.isClosed) {
      const a = base[k] + S.length - 1;
      const b = base[k];
      if (nodes[a].ok && nodes[b].ok) link(a, b, Math.hypot(S[0].x - S[S.length - 1].x, S[0].z - S[S.length - 1].z));
    }
  });
  // kruisingen: punten van verschillende wegen binnen 9 m
  const cell = new Map();
  const key = (x, z) => `${Math.floor(x / 10)},${Math.floor(z / 10)}`;
  nodes.forEach((p, id) => { if (!p.ok) return; const k = key(p.x, p.z); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(id); });
  nodes.forEach((p, id) => {
    if (!p.ok) return;
    const cx = Math.floor(p.x / 10);
    const cz = Math.floor(p.z / 10);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const q of cell.get(`${cx + i},${cz + j}`) || []) {
        if (q <= id || nodes[q].net === p.net) continue;
        const d = Math.hypot(nodes[q].x - p.x, nodes[q].z - p.z);
        if (d < 9) link(id, q, d + 4);
      }
    }
  });
  redBridgePts = redBridge;
  return { nets, nodes, adj, base, redBridge };
}

function nearestNode(G, x, z) {
  let best = -1;
  let bd = Infinity;
  G.nodes.forEach((p, id) => {
    if (!p.ok) return;
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < bd) { bd = d; best = id; }
  });
  return { id: best, d: Math.sqrt(bd) };
}

function dijkstra(G, src) {
  const N = G.nodes.length;
  const dist = new Float64Array(N).fill(Infinity);
  const prev = new Int32Array(N).fill(-1);
  dist[src] = 0;
  const heap = [[0, src]];
  const push = (e) => { heap.push(e); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0]; const last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1; const r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  while (heap.length) {
    const [c, u] = pop();
    if (c > dist[u]) continue;
    for (const [v, w] of G.adj[u]) if (c + w < dist[v]) { dist[v] = c + w; prev[v] = u; push([c + w, v]); }
  }
  return { dist, prev };
}

// ---------------------------------------------------------
// 2. Vrije plek voor een paal
// ---------------------------------------------------------
function spotFree(idx, x, z, yaw, { lots = true, gap = 2.2 } = {}) {
  if (inTownZone(x, z) || nearRedBridge(x, z)) return false;
  const y = getTerrainHeight(x, z);
  if (y < WATER_LEVEL + 0.5 || getDistToRivers(x, z) < 8) return false;
  const rs = getClosestNetworkRoad(x, z);
  if (rs.marginDist < gap) return false;
  if (rs.sample && rs.sample.onBridge && rs.marginDist < 6) return false;
  if (lots && ruralLots.some((l) => getLotFlatBoxDist(x, z, l) < 3)) return false;
  if (idx.onRoadOrDriveway(x, z, gap, 1.4)) return false;
  const near = idx.near(x, z, 2);
  const ax = Math.cos(yaw);
  const az = -Math.sin(yaw);
  for (const h of [0.5, 2.5, 5, 8]) {
    for (const [ox, oz] of [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) if (idx.hits(x + ox, y + h, z + oz, near)) return false;
  }
  for (const s of [-1.2, 0, 1.2]) if (idx.hits(x + ax * s, y + POLE.armY, z + az * s, near)) return false;
  return true;
}

// ---------------------------------------------------------
// 3. Plannen: boom, stukken route, palen, kruisingen, aansluitingen
// ---------------------------------------------------------
function planGrid(idx) {
  const G = buildGraph();
  const portal = substationPortal();
  const portalId = powerPoles.length;
  powerPoles.push({ x: portal.x, z: portal.z, y: portal.y, yaw: 0, kind: 'portal', anchors: portal.anchors, road: 'substation' });
  const src = nearestNode(G, substationLot.roadX, substationLot.roadZ).id;
  const { dist, prev } = dijkstra(G, src);
  // afnemer aan een weg die alleen via de dorpszone bereikbaar is: het dichtstbijzijnde bereikbare punt (kabel onder de grond)
  const nearestReach = (x, z) => {
    let best = -1;
    let bd = Infinity;
    G.nodes.forEach((p, id) => { if (!p.ok || !Number.isFinite(dist[id])) return; const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = id; } });
    return { id: best, d: Math.sqrt(bd) };
  };

  // afnemers: alle kavels behalve het uitzichtpunt (natuur) en het onderstation zelf, plus Downtown
  const targets = [];
  for (const lot of ruralLots) {
    if (lot.type === 'viewpoint' || lot.type === 'substation') continue;
    const n = nearestReach(lot.roadX, lot.roadZ);
    targets.push({ lot, name: lot.name || lot.type, type: lot.type, node: n.id, under: n.d > 30 });
  }
  const town = nearestReach((TOWN_BOUNDS.minX + TOWN_BOUNDS.maxX) / 2, (TOWN_BOUNDS.minZ + TOWN_BOUNDS.maxZ) / 2);
  targets.push({ lot: null, name: 'Downtown', type: 'town', node: town.id, under: true });

  // de boom: elk pad van een afnemer terug naar het onderstation; belasting = aantal afnemers erachter
  const load = new Map();
  const usedEdge = new Set(); // 'a|b' met a < b
  const ek = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  for (const t of targets) {
    if (!Number.isFinite(dist[t.node])) { powerGaps.push({ x: G.nodes[t.node].x, z: G.nodes[t.node].z, why: `${t.name} onbereikbaar` }); t.node = -1; continue; }
    let u = t.node;
    while (u !== -1) {
      load.set(u, (load.get(u) || 0) + 1);
      if (prev[u] !== -1) usedEdge.add(ek(u, prev[u]));
      u = prev[u];
    }
  }
  const inTree = (id) => load.has(id);

  // stukken route per weg: aaneengesloten punten van dezelfde weg waarvan de verbinding in de boom zit
  const runs = [];
  G.nets.forEach((n, k) => {
    const S = n.samples;
    const b = G.base[k];
    const L = S.length;
    const edgeOn = (i) => { const j = (i + 1) % L; if (!n.isClosed && i === L - 1) return false; return usedEdge.has(ek(b + i, b + j)); };
    let start = 0;
    if (n.isClosed) { start = -1; for (let i = 0; i < L; i++) if (!edgeOn((i - 1 + L) % L)) { start = i; break; } if (start < 0) start = 0; }
    let cur = null;
    for (let s = 0; s < L; s++) {
      const i = (start + s) % L;
      if (!inTree(b + i)) { cur = null; continue; }
      if (cur && edgeOn((i - 1 + L) % L)) cur.ids.push(i);
      else { cur = { net: k, ids: [i] }; runs.push(cur); }
    }
  });
  const kept = runs.filter((r) => r.ids.length > 1 || r.ids.some((i) => targets.some((t) => t.node === G.base[r.net] + i)));

  // palen per stuk route
  const runPoles = []; // per run: lijst van paalindexen in volgorde
  for (const run of kept) {
    const n = G.nets[run.net];
    const S = n.samples;
    const ids = run.ids;
    const arc = [0];
    for (let k = 1; k < ids.length; k++) arc.push(arc[k - 1] + Math.hypot(S[ids[k]].x - S[ids[k - 1]].x, S[ids[k]].z - S[ids[k - 1]].z));
    const total = arc[arc.length - 1];
    const kAt = (a) => { let lo = 0; let hi = ids.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (arc[m] < a) lo = m + 1; else hi = m; } return lo; };
    const spot = (t, side) => {
      const s = S[ids[kAt(Math.max(0, Math.min(total, t)))]];
      const off = (s.halfWidth || 4.8) + POLE.offset;
      return { x: s.x + s.nx * side * off, z: s.z + s.nz * side * off, yaw: Math.atan2(s.tx, s.tz), s, t, side, node: G.base[run.net] + ids[kAt(Math.max(0, Math.min(total, t)))] };
    };
    const free = (p) => spotFree(idx, p.x, p.z, p.yaw) && !powerPoles.some((q) => q.kind !== 'portal' && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < 10 * 10);
    // kant: de kant met de meeste vrije plekken
    let side = 1;
    let bestC = -1;
    for (const sd of [1, -1]) {
      let c = 0;
      for (let a = 4; a < total; a += 20) if (free(spot(a, sd))) c++;
      if (c > bestC) { bestC = c; side = sd; }
    }
    // overspanning: over water mag hij langer (twee hogere palen), nooit bij de rode brug
    const spanInfo = (A, B) => {
      const d = Math.hypot(A.x - B.x, A.z - B.z);
      let water = false;
      for (let q = 1; q < 10; q++) {
        const x = A.x + ((B.x - A.x) * q) / 10;
        const z = A.z + ((B.z - A.z) * q) / 10;
        if (getDistToRivers(x, z) < 5 || getTerrainHeight(x, z) < WATER_LEVEL + 0.2) water = true;
        if (nearRedBridge(x, z, 20)) return { d, ok: false };
      }
      return { d, ok: d >= 14 && d <= (water ? POLE.riverSpan : POLE.maxSpan), water };
    };
    const list = [];
    const add = (p, tall) => {
      const id = powerPoles.length;
      powerPoles.push({ x: p.x, z: p.z, y: getTerrainHeight(p.x, p.z), yaw: p.yaw, road: n.id, kind: 'main', tall: !!tall, node: p.node, t: p.t });
      list.push(id);
      clearPaths.push({ x: p.x, z: p.z, r: 2.2 });
      return id;
    };
    // eerste paal bij het begin
    let first = null;
    for (let t = 2; t <= Math.min(total, 40) && !first; t += 1.5) for (const sd of [side, -side]) { const p = spot(t, sd); if (free(p)) { first = p; break; } }
    if (!first) { powerGaps.push({ x: S[ids[0]].x, z: S[ids[0]].z, why: `${n.id}: geen plek voor de eerste paal` }); runPoles.push({ run, list }); continue; }
    side = first.side;
    add(first);
    let last = first;
    while (total - last.t > 8) {
      // doel: 40 m verder, korter in een bocht (de draad blijft binnen 2,5 m van de lijn langs de weg)
      let target = Math.min(total, last.t + POLE.spacing);
      for (let t = last.t + POLE.minSpacing; t <= Math.min(total, last.t + POLE.spacing); t += 2) {
        const q = spot(t, side);
        let dev = 0;
        for (let u = last.t + 2; u < t; u += 3) {
          const m = spot(u, side);
          const lx = q.x - last.x;
          const lz = q.z - last.z;
          const Ld = Math.hypot(lx, lz) || 1;
          dev = Math.max(dev, Math.abs(((m.x - last.x) * lz - (m.z - last.z) * lx) / Ld));
        }
        if (dev > 2.5) { target = Math.max(last.t + POLE.minSpacing, t - 2); break; }
        target = t;
      }
      if (total - target < 14) target = total;
      // zoeken: eerst terug naar de vorige paal, dan verder vooruit (over water); eigen kant eerst, dan de overkant
      const tries = [];
      for (let t = target; t >= last.t + 12; t -= 1.5) tries.push(t);
      for (let t = target + 1.5; t <= Math.min(total, last.t + POLE.riverSpan); t += 1.5) tries.push(t);
      let next = null;
      for (const sd of [side, -side]) {
        for (const t of tries) {
          const p = spot(t, sd);
          if (!free(p)) continue;
          const si = spanInfo(last, p);
          if (!si.ok) continue;
          next = { ...p, water: si.water };
          break;
        }
        if (next) break;
      }
      if (!next && total - last.t < 30) break; // vlak voor het eind: de laatste paal staat al dicht genoeg bij
      if (!next) {
        powerGaps.push({ x: last.x, z: last.z, why: `${n.id}: geen plek na t=${last.t.toFixed(0)}` });
        // verder zoeken zonder draad (wordt door de test gemeld)
        let resume = null;
        for (let t = last.t + POLE.riverSpan; t < total && !resume; t += 3) for (const sd of [side, -side]) { const p = spot(t, sd); if (free(p)) { resume = p; break; } }
        if (!resume) break;
        add(resume);
        list.push(-1); // breuk
        last = resume;
        continue;
      }
      if (next.water) powerPoles[list[list.length - 1]].tall = true;
      const prevId = list[list.length - 1];
      const id = add(next, next.water);
      powerSpans.push([prevId, id]);
      side = next.side;
      last = next;
    }
    runPoles.push({ run, list: list.filter((i) => i >= 0) });
  }

  // hoofd- of zijlijn: naar de belasting op de plek van de paal
  for (const p of powerPoles) if (p.kind === 'main' && (load.get(p.node) || 0) < 5) p.kind = 'branch';

  // kruisingen en het onderstation: verbind elk los stuk met de dichtstbijzijnde paal van een ander stuk dat al aan het
  // onderstation hangt (een overspanning schuin over de weg), te beginnen bij het portaal
  const comp = () => {
    const parent = powerPoles.map((_, i) => i);
    const f = (a) => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; };
    for (const [a, b] of powerSpans) parent[f(a)] = f(b);
    return f;
  };
  for (let guard = 0; guard < 200; guard++) {
    const f = comp();
    const root = f(portalId);
    let best = null;
    for (let i = 0; i < powerPoles.length; i++) {
      if (f(i) === root || powerPoles[i].kind === 'portal') continue;
      for (let j = 0; j < powerPoles.length; j++) {
        if (f(j) !== root) continue;
        const d = Math.hypot(powerPoles[i].x - powerPoles[j].x, powerPoles[i].z - powerPoles[j].z);
        if (!best || d < best.d) best = { i, j, d };
      }
    }
    if (!best) break;
    if (best.d > POLE.maxSpan) {
      const c = f(best.i);
      const dead = new Set(powerPoles.map((_, i) => i).filter((i) => f(i) === c));
      removePoles(dead);
      continue;
    }
    const sp = [best.i, best.j];
    sp.link = true; // aftakking op een kruising (mag korter zijn)
    powerSpans.push(sp);
  }

  // afnemers: aansluitpaaltje bij de inrit (bovengronds) of een stijgbuis op de dichtstbijzijnde paal (onder de grond)
  const lineIds = powerPoles.map((p, i) => i).filter((i) => powerPoles[i].kind === 'main' || powerPoles[i].kind === 'branch');
  const nearestLine = (x, z) => { let b = -1; let bd = Infinity; for (const i of lineIds) { const d = Math.hypot(powerPoles[i].x - x, powerPoles[i].z - z); if (d < bd) { bd = d; b = i; } } return { i: b, d: bd }; };
  for (const t of targets) {
    if (t.node === -1) continue;
    if (t.under || !t.lot) {
      const n = G.nodes[t.node];
      const q = nearestLine(n.x, n.z);
      if (q.i >= 0) powerPoles[q.i].riser = true;
      powerCustomers.push({ name: t.name, type: t.type, fed: 'underground', pole: q.i, dist: q.d });
      continue;
    }
    const lot = t.lot;
    const sp = servicePoleSpot(idx, lot);
    const q = sp ? nearestLine(sp.x, sp.z) : nearestLine(lot.roadX, lot.roadZ);
    if (!sp || q.d > 48) {
      if (q.i >= 0) powerPoles[q.i].riser = true;
      powerCustomers.push({ name: t.name, type: t.type, fed: 'underground', pole: q.i, dist: q.d });
      continue;
    }
    const id = powerPoles.length;
    powerPoles.push({ x: sp.x, z: sp.z, y: getTerrainHeight(sp.x, sp.z), yaw: sp.yaw, road: lot.type, kind: 'service' });
    clearPaths.push({ x: sp.x, z: sp.z, r: 1.5 });
    powerPoles[q.i].transformer = true;
    serviceDrops.push([q.i, id, t.name]);
    powerCustomers.push({ name: t.name, type: t.type, fed: 'overhead', pole: q.i, service: id, dist: q.d });
  }

  // tuidraden: op elke lijnpaal met maar één overspanning (eindpaal)
  const deg = new Map();
  for (const [a, b] of powerSpans) { deg.set(a, (deg.get(a) || 0) + 1); deg.set(b, (deg.get(b) || 0) + 1); }
  for (const id of lineIds) {
    if ((deg.get(id) || 0) !== 1) continue;
    const p = powerPoles[id];
    const other = powerSpans.find(([a, b]) => a === id || b === id);
    const o = powerPoles[other[0] === id ? other[1] : other[0]];
    let dx = p.x - o.x;
    let dz = p.z - o.z;
    const L = Math.hypot(dx, dz) || 1;
    dx /= L;
    dz /= L;
    // het anker ligt achter de paal (weg van de draad), niet op de weg; anders iets opzij gedraaid
    for (const [rot, len] of [[0, 4.2], [0.5, 4.2], [-0.5, 4.2], [1.0, 4.2], [-1.0, 4.2], [1.5, 3.6], [-1.5, 3.6], [2.2, 3.2], [-2.2, 3.2], [0, 3.0]]) {
      const c = Math.cos(rot);
      const s = Math.sin(rot);
      const ux = dx * c - dz * s;
      const uz = dx * s + dz * c;
      const ax = p.x + ux * len;
      const az = p.z + uz * len;
      if (getClosestNetworkRoad(ax, az).marginDist < 1.2 || idx.onRoadOrDriveway(ax, az, 1.0, 0.8) || getTerrainHeight(ax, az) < WATER_LEVEL + 0.3) continue;
      p.guy = { x: ax, z: az, y: getTerrainHeight(ax, az) };
      break;
    }
  }
}

// palen weghalen en de indexen van de overspanningen bijwerken
function removePoles(dead) {
  const map = new Map();
  const keep = [];
  powerPoles.forEach((p, i) => { if (!dead.has(i)) { map.set(i, keep.length); keep.push(p); } });
  const spans = powerSpans.filter(([a, b]) => !dead.has(a) && !dead.has(b)).map((sp) => { const n = [map.get(sp[0]), map.get(sp[1])]; if (sp.link) n.link = true; return n; });
  powerPoles.length = 0;
  powerPoles.push(...keep);
  powerSpans.length = 0;
  powerSpans.push(...spans);
}

// aansluitpaaltje: naast de inrit, 2,5 m van het asfalt, aan de kant van de inrit die vrij is
function servicePoleSpot(idx, lot) {
  const c = Math.cos(lot.yaw);
  const s = Math.sin(lot.yaw);
  const at = (lx, lz) => ({ x: lot.x + lx * c + lz * s, z: lot.z - lx * s + lz * c });
  const hw = drivewayHalfWidth(lot.type);
  const dlx = lot.drivewayLX ?? 0;
  const rs0 = getClosestNetworkRoad(lot.roadX, lot.roadZ);
  const halfRoad = rs0.sample ? rs0.sample.halfWidth : 4.8;
  for (const back of [2.6, 4, 5.5]) {
    for (const side of [1, -1]) {
      for (const extra of [2.2, 3.5, 5, 7]) {
        const lx = dlx + side * (hw + extra);
        const lz = lot.dist - halfRoad - back;
        const p = at(lx, lz);
        if (!spotFree(idx, p.x, p.z, lot.yaw, { lots: false, gap: 2.0 })) continue;
        if (powerPoles.some((q) => (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < 3 * 3)) continue;
        return { ...p, yaw: lot.yaw };
      }
    }
  }
  return null;
}

// ---------------------------------------------------------
// 4. Bouwen
// ---------------------------------------------------------
function poleHeight(p) {
  const h = p.kind === 'branch' ? POLE.branchH : POLE.h;
  return h + (p.tall ? POLE.tallExtra : 0);
}
// draadbevestigingen in wereldcoördinaten
function anchorsOf(p) {
  if (p.anchors) return p.anchors;
  const ax = Math.cos(p.yaw);
  const az = -Math.sin(p.yaw);
  const base = p.y - 0.3;
  const h = poleHeight(p);
  if (p.kind === 'service') return [[p.x, base + 5.9, p.z]];
  if (p.kind === 'branch') return [[p.x, base + h + 0.16, p.z], [p.x + ax * 0.5, base + h - 0.85, p.z + az * 0.5]];
  const armY = h - 0.75;
  return [[p.x - ax * 1.05, base + armY + 0.22, p.z - az * 1.05], [p.x + ax * 1.05, base + armY + 0.22, p.z + az * 1.05], [p.x, base + h + 0.16, p.z]];
}
function dropAnchor(p) {
  const h = poleHeight(p);
  return [p.x, p.y - 0.3 + h - 2.2, p.z];
}

function buildPoleMesh(p) {
  const g = new THREE.Group();
  const h = poleHeight(p);
  if (p.kind === 'service') {
    const pole = createOutlinedMesh(new THREE.CylinderGeometry(0.09, 0.12, 6.3, 8), woodMat, 0.016, true);
    pole.position.y = 3.0;
    g.add(pole);
    const meter = createOutlinedMesh(new THREE.BoxGeometry(0.34, 0.5, 0.2), transformerMat, 0.01, false);
    meter.position.set(0, 1.55, 0.16);
    g.add(meter);
    const head = createOutlinedMesh(new THREE.CylinderGeometry(0.035, 0.035, 4.2, 6), steelMat, 0.006, false);
    head.position.set(0, 3.8, 0.13);
    g.add(head);
    const cap = createOutlinedMesh(new THREE.SphereGeometry(0.09, 8, 6), steelMat, 0.006, false);
    cap.position.set(0, 5.95, 0.13);
    g.add(cap);
  } else {
    const r0 = p.kind === 'branch' ? 0.12 : 0.13;
    const r1 = p.kind === 'branch' ? 0.15 : 0.17;
    const pole = createOutlinedMesh(new THREE.CylinderGeometry(r0, r1, h + 0.3, 8), woodMat, 0.022, true);
    pole.position.y = (h - 0.3) / 2;
    g.add(pole);
    if (p.kind === 'main') {
      const armY = h - 0.75;
      const arm = createOutlinedMesh(new THREE.BoxGeometry(POLE.armW, 0.12, 0.14), armWoodMat, 0.014, true);
      arm.position.y = armY;
      g.add(arm);
      [-1, 1].forEach((s) => {
        const brace = createOutlinedMesh(new THREE.BoxGeometry(0.05, 0.9, 0.05), steelMat, 0.008, false);
        brace.position.set(s * 0.38, armY - 0.38, 0.1);
        brace.rotation.z = s * 0.85;
        g.add(brace);
      });
      [[-1.05, armY + 0.14], [1.05, armY + 0.14], [0, h + 0.08]].forEach(([ix, iy]) => {
        const ins = createOutlinedMesh(new THREE.CylinderGeometry(0.06, 0.08, 0.18, 8), insulatorMat, 0.01, false);
        ins.position.set(ix, iy, 0);
        g.add(ins);
      });
    } else {
      // zijlijn: isolator bovenop en één op een korte beugel
      const ins = createOutlinedMesh(new THREE.CylinderGeometry(0.06, 0.08, 0.18, 8), insulatorMat, 0.01, false);
      ins.position.set(0, h + 0.08, 0);
      g.add(ins);
      const br = createOutlinedMesh(new THREE.BoxGeometry(0.5, 0.08, 0.08), armWoodMat, 0.008, false);
      br.position.set(0.3, h - 1.0, 0);
      g.add(br);
      const ins2 = createOutlinedMesh(new THREE.CylinderGeometry(0.05, 0.07, 0.16, 8), insulatorMat, 0.01, false);
      ins2.position.set(0.5, h - 0.9, 0);
      g.add(ins2);
    }
    if (p.transformer) {
      const tr = createOutlinedMesh(new THREE.CylinderGeometry(0.32, 0.32, 0.95, 10), transformerMat, 0.016, true);
      tr.position.set(0, h - 2.35, -0.42);
      g.add(tr);
    }
    if (p.riser) {
      // stijgbuis: de kabel gaat langs de paal de grond in
      const pipe = createOutlinedMesh(new THREE.CylinderGeometry(0.06, 0.06, h - 2.4, 6), steelMat, 0.008, false);
      pipe.position.set(0, (h - 2.4) / 2, 0.22);
      g.add(pipe);
      const pot = createOutlinedMesh(new THREE.BoxGeometry(0.22, 0.3, 0.22), steelMat, 0.01, false);
      pot.position.set(0, h - 2.25, 0.22);
      g.add(pot);
    }
  }
  g.position.set(p.x, p.y - 0.3, p.z);
  g.rotation.y = p.yaw;
  scene.add(g);
  if (p.guy) {
    // gele beschermkoker onderaan de tuidraad, een ankerblokje in de grond
    const gx = p.guy.x - p.x;
    const gz = p.guy.z - p.z;
    const gy = p.guy.y - (p.y - 0.3 + h - 1.0);
    const L = Math.hypot(gx, gy, gz);
    const dir = new THREE.Vector3(gx, gy, gz).normalize();
    const sleeve = createOutlinedMesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), sleeveMat, 0.008, false);
    sleeve.position.set(p.guy.x - dir.x * 1.1, p.guy.y - dir.y * 1.1, p.guy.z - dir.z * 1.1);
    sleeve.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    scene.add(sleeve);
    const anchor = createOutlinedMesh(new THREE.BoxGeometry(0.3, 0.12, 0.3), steelMat, 0.008, false);
    anchor.position.set(p.guy.x, p.guy.y + 0.04, p.guy.z);
    scene.add(anchor);
    p.guyLen = L;
  }
}

function buildWires() {
  const tiles = new Map();
  const SEG = 10;
  const addLine = (a0, b0, sag, keyX, keyZ) => {
    const key = `${Math.floor(keyX / TILE)},${Math.floor(keyZ / TILE)}`;
    if (!tiles.has(key)) tiles.set(key, []);
    const pos = tiles.get(key);
    let prev = a0;
    for (let k = 1; k <= SEG; k++) {
      const t = k / SEG;
      const cur = [a0[0] + (b0[0] - a0[0]) * t, a0[1] + (b0[1] - a0[1]) * t - sag * 4 * t * (1 - t), a0[2] + (b0[2] - a0[2]) * t];
      pos.push(...prev, ...cur);
      prev = cur;
    }
  };
  for (const sp of powerSpans) {
    const [ia, ib] = sp;
    const A = powerPoles[ia];
    const B = powerPoles[ib];
    const span = Math.hypot(A.x - B.x, A.z - B.z);
    const sag = 0.35 + span * 0.012;
    const mx = (A.x + B.x) / 2;
    const mz = (A.z + B.z) / 2;
    let a = anchorsOf(A);
    let b = anchorsOf(B);
    if (a.length === 3 && b.length === 3) {
      // de buitendraden naar dezelfde kant (geen kruisende draden)
      if ((a[0][0] - a[1][0]) * (b[0][0] - b[1][0]) + (a[0][2] - a[1][2]) * (b[0][2] - b[1][2]) < 0) b = [b[1], b[0], b[2]];
    } else {
      // twee draden: de top en de dichtstbijzijnde zijbevestiging
      const pick = (list, other) => {
        if (list.length === 2) return list;
        const top = list[2] ?? list[1];
        const side = [list[0], list[1]].sort((p, q) => Math.hypot(p[0] - other.x, p[2] - other.z) - Math.hypot(q[0] - other.x, q[2] - other.z))[0];
        return [top, side];
      };
      a = pick(a, B);
      b = pick(b, A);
    }
    const n = Math.min(a.length, b.length);
    for (let w = 0; w < n; w++) addLine(a[w], b[w], sag, mx, mz);
  }
  for (const [ia, ib] of serviceDrops) {
    const A = powerPoles[ia];
    const B = powerPoles[ib];
    const span = Math.hypot(A.x - B.x, A.z - B.z);
    addLine(dropAnchor(A), anchorsOf(B)[0], 0.2 + span * 0.01, (A.x + B.x) / 2, (A.z + B.z) / 2);
  }
  for (const p of powerPoles) {
    if (!p.guy) continue;
    const h = poleHeight(p);
    addLine([p.x, p.y - 0.3 + h - 1.0, p.z], [p.guy.x, p.guy.y + 0.05, p.guy.z], 0, p.x, p.z);
  }
  const wireMat = new THREE.LineBasicMaterial({ color: 0x2a1810 });
  for (const [key, pos] of tiles) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeBoundingSphere();
    const wires = new THREE.LineSegments(geo, wireMat);
    wires.name = 'power-wires';
    scene.add(wires);
    const [tx, tz] = key.split(',').map(Number);
    tileOutlines.push({ mesh: wires, x: (tx + 0.5) * TILE, z: (tz + 0.5) * TILE, r: TILE * 0.75, on: true });
  }
}

export function buildPowerGrid(idx) {
  if (!substationLot) return;
  planGrid(idx);
  powerPoles.forEach((p) => {
    if (p.kind === 'portal') return;
    buildPoleMesh(p);
    hardColliders.push({ x: p.x, z: p.z, r: p.kind === 'service' ? 0.22 : 0.3 });
  });
  buildWires();
}
