// =========================================================
// WEGENNET ALS GRAAF: knopen om de ~3 m langs alle wegen, verbonden langs de weg en op kruispunten (gelijke hoogte).
// Gedeeld door de minigames: bezorgen (kortste route en tijd) en de politieachtervolging (vluchtroute).
// =========================================================
import { allRoadNetworks } from './roads.js';

// ---------- Wegennet als graaf (knopen om de ~3 m, verbonden langs de weg en op kruispunten) ----------
export const nodes = [];   // { x, y, z, net }
export const adj = [];     // [[buur, afstand], ...]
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

export function nearestNode(x, z) {
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    const d = (nodes[i].x - x) ** 2 + (nodes[i].z - z) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

// Dijkstra met een binaire heap; geeft afstanden en voorgangers vanaf één knoop
export function shortestFrom(src) {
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
export function pathTo(tree, dst) {
  const out = [];
  for (let i = dst; i !== -1; i = tree.prev[i]) out.push(i);
  return out.reverse().map((i) => ({ x: nodes[i].x, y: nodes[i].y, z: nodes[i].z }));
}
