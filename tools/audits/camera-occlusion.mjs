// Audit: wordt de auto in Downtown aan het zicht onttrokken? Rijdt (zonder tekenen) over elke straat in beide
// richtingen en door elke bocht op elk kruispunt, met dezelfde volgcamera als player/camera.js (hoogte, afstand,
// naijlen), en kijkt per beeld of er iets tussen de camera en de auto staat (drie punten op de auto).
// Per route: deel van de tijd dat de auto (grotendeels) verstopt zit, en welke gebouwen dat doen.
// node audits/camera-occlusion.mjs [--detail] [--cap=8] [--corner=14] [--camy=10] [--camb=17]
//   --cap: proef: alles hoger dan zoveel meter boven de straat telt niet (wat als de gebouwen lager waren?)
//   --camy / --camb: proef met een andere camerahoogte / -afstand
import { loadGame, mod } from '../headless.mjs';

await loadGame();
const THREE = await import('three');
const TP = await mod('town-plan');
const S = await mod('scene-setup');
const detail = process.argv.includes('--detail');
const arg = (n, d) => { const a = process.argv.find((x) => x.startsWith(`--${n}=`)); return a ? Number(a.split('=')[1]) : d; };
const CAP = arg('cap', Infinity);
const { CHASE_CAM } = await import('../../js/player/camera.js');
const CAM_Y = arg('camy', CHASE_CAM.height);
const CAM_B = arg('camb', CHASE_CAM.back);
// --corner=R: de cap geldt alleen binnen R m van een kruispunt (lage hoeken, verderop blijft alles meetellen)
const CORNER = arg('corner', 0);
const nearJunction = (p) => Math.min(...TP.TOWN_JUNCTIONS.map((j) => Math.hypot(p.x - j.x, p.z - j.z)));

const SPEED = 12; // m/s (~43 km/u): rustig door het dorp
const DT = 1 / 60;
const CAR_Y = TP.TOWN_ELEV;
const B = TP.TOWN_BOUNDS;
const M = 30; // marge rond het dorp voor wat in de weg kan staan

// ---- wat kan in de weg staan: alle objecten in en rond het dorp, per hoofdobject (gebouw, boom, lantaarn) ----
const blockers = [];
// rijdend verkeer telt niet mee: het gaat om panden en straatmeubels, en waar een auto staat is toeval
const traffic = new Set((await mod('vehicles')).trafficVehicles.map((tv) => tv.veh.root));
S.scene.updateMatrixWorld(true);
S.scene.children.forEach((o) => {
  if (!o.visible || traffic.has(o)) return;
  const box = new THREE.Box3().setFromObject(o);
  if (box.isEmpty()) return;
  const size = box.getSize(new THREE.Vector3());
  if (size.x > 250 || size.z > 250) return; // terrein, water, wegennet
  if (box.max.x < B.minX - M || box.min.x > B.maxX + M || box.max.z < B.minZ - M || box.min.z > B.maxZ + M) return;
  if (box.max.y < CAR_Y + 1.0) return; // plat: stoepen, pleinen, markering
  const meshes = [];
  o.traverse((m) => { if (m.isMesh && m.visible) meshes.push(m); });
  if (!meshes.length) return;
  const kind = o.userData.mapKind || (o.name || '').toLowerCase() || 'overig';
  const block = TP.townBlockAt(o.position.x, o.position.z);
  blockers.push({ o, box, meshes, label: `${kind}${block ? ' @' + block.id : ''} (${o.position.x.toFixed(0)}, ${o.position.z.toFixed(0)}) h${box.max.y.toFixed(0) - CAR_Y.toFixed(0)}`, kind });
});

// ---- routes ----
const routes = [];
const LANE = 2.4;
const streetSpan = (s) => {
  const lo = s.axis === 'z' ? (s.from === 'lake' ? B.minZ : s.from) : s.from;
  const hi = s.axis === 'z' ? (s.to === 'valley' ? B.maxZ : s.to) : s.to;
  return [Math.min(lo, hi), Math.max(lo, hi)];
};
const pt = (s, t) => (s.axis === 'z' ? [s.x, t] : [t, s.z]);
// rechtdoor, beide richtingen (rechts rijden)
TP.TOWN_STREETS.forEach((s) => {
  const [a, b] = streetSpan(s);
  [1, -1].forEach((dir) => {
    const pts = [];
    for (let t = dir > 0 ? a : b; dir > 0 ? t <= b : t >= a; t += dir * 1) pts.push(pt(s, t));
    routes.push({ skip: 25, name: `${s.name} ${s.axis === 'z' ? (dir > 0 ? 'zuidwaarts' : 'noordwaarts') : (dir > 0 ? 'oostwaarts' : 'westwaarts')}`, pts, lane: true });
  });
});
// bochten: op elk kruispunt van elke arm naar elke andere arm (niet keren)
const armsAt = (j) => {
  const arms = [];
  TP.TOWN_STREETS.forEach((s) => {
    const on = s.axis === 'z' ? Math.abs(s.x - j.x) < 0.5 : Math.abs(s.z - j.z) < 0.5;
    if (!on) return;
    const [a, b] = streetSpan(s);
    const c = s.axis === 'z' ? j.z : j.x;
    const d = s.axis === 'z' ? [0, 1] : [1, 0];
    if (b - c > 6) arms.push({ s, dir: d, len: Math.min(40, b - c) });
    if (c - a > 6) arms.push({ s, dir: [-d[0], -d[1]], len: Math.min(40, c - a) });
  });
  return arms;
};
TP.TOWN_JUNCTIONS.forEach((j) => {
  const arms = armsAt(j);
  arms.forEach((inA) => arms.forEach((outA) => {
    if (inA === outA) return;
    const cross = inA.dir[0] * outA.dir[1] - inA.dir[1] * outA.dir[0];
    if (Math.abs(cross) < 0.5) return; // rechtdoor zit al in de straatroutes
    // binnenkomen over arm inA (richting -inA.dir), bocht met straal R, wegrijden over outA
    const R = 9;
    const pts = [];
    const fin = [-inA.dir[0], -inA.dir[1]];
    for (let t = inA.len; t > R; t -= 1) pts.push([j.x + inA.dir[0] * t, j.z + inA.dir[1] * t]);
    const p0 = [j.x + inA.dir[0] * R, j.z + inA.dir[1] * R];
    const p2 = [j.x + outA.dir[0] * R, j.z + outA.dir[1] * R];
    for (let k = 0; k <= 16; k++) {
      const u = k / 16;
      const q = (a, b, c) => (1 - u) * (1 - u) * a + 2 * (1 - u) * u * b + u * u * c;
      pts.push([q(p0[0], j.x, p2[0]), q(p0[1], j.z, p2[1])]);
    }
    for (let t = R + 1; t <= outA.len; t += 1) pts.push([j.x + outA.dir[0] * t, j.z + outA.dir[1] * t]);
    const turn = cross * 1 > 0 ? 'linksaf' : 'rechtsaf';
    routes.push({ skip: 12, name: `${inA.s.name} -> ${outA.s.name} (${turn})`, pts, lane: true, fin });
  }));
});

// rechts rijden: verschuif de lijn een halve rijbaan naar rechts (rechts van rijrichting (dx,dz) is (-dz, dx))
function withLane(pts) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    return [p[0] - (dz / l) * LANE, p[1] + (dx / l) * LANE];
  });
}
// resample op vaste snelheid
function resample(pts) {
  const out = [pts[0]];
  let acc = 0;
  const step = SPEED * DT;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1];
    const [bx, bz] = pts[i];
    const seg = Math.hypot(bx - ax, bz - az);
    let d = step - acc;
    while (d <= seg) {
      out.push([ax + ((bx - ax) * d) / seg, az + ((bz - az) * d) / seg]);
      d += step;
    }
    acc = seg - (d - step);
  }
  return out;
}

// ---- camera (zie player/camera.js) ----
const speedZoom = Math.min(5.5, SPEED * 0.1);
const OFF_Y = CAM_Y + speedZoom * 0.35;
const OFF_B = CAM_B + speedZoom;
const ray = new THREE.Raycaster();
const dir = new THREE.Vector3();
function blockedBy(cam, target) {
  dir.subVectors(target, cam);
  const dist = dir.length();
  dir.normalize();
  ray.set(cam, dir);
  ray.far = dist - 1.2; // de auto zelf niet
  for (const b of blockers) {
    if (!ray.ray.intersectsBox(b.box)) continue;
    if (ray.intersectObjects(b.meshes, false).some((h) => h.point.y < CAR_Y + CAP || (CORNER && nearJunction(h.point) > CORNER))) return b;
  }
  return null;
}

const results = [];
for (const r of routes) {
  const pts = resample(r.lane ? withLane(r.pts) : r.pts);
  if (pts.length < 10) continue;
  const heading = (i) => {
    const a = pts[Math.max(0, i - 2)];
    const b = pts[Math.min(pts.length - 1, i + 2)];
    return Math.atan2(b[0] - a[0], b[1] - a[1]);
  };
  const want = (i) => {
    const h = heading(i);
    return new THREE.Vector3(pts[i][0] - Math.sin(h) * OFF_B, CAR_Y + OFF_Y, pts[i][1] - Math.cos(h) * OFF_B);
  };
  const cam = want(0);
  let hidden = 0, frames = 0;
  const who = new Map();
  // het begin telt niet: daar staat de camera nog op zijn startplek (rechtdoor 25 m: daar kom je de straat in via
  // een bocht, die zit in de bochtroutes; bochten 12 m)
  const skipN = Math.round((r.skip || 0) / (SPEED * DT));
  for (let i = 0; i < pts.length; i++) {
    cam.lerp(want(i), 7.2 * DT);
    if (i < skipN) continue;
    const h = heading(i);
    const fx = Math.sin(h), fz = Math.cos(h);
    const [x, z] = pts[i];
    const targets = [[x, 1.2, z], [x + fx * 2.2, 0.9, z + fz * 2.2], [x - fx * 2.2, 0.9, z - fz * 2.2]].map(([a, y, c]) => new THREE.Vector3(a, CAR_Y + y, c));
    let n = 0;
    let by = null;
    for (const t of targets) {
      const b = blockedBy(cam, t);
      if (b) { n++; by = b; }
    }
    frames++;
    if (n >= 2) {
      hidden++;
      who.set(by.label, (who.get(by.label) || 0) + 1);
    }
  }
  if (!frames) continue;
  results.push({ name: r.name, pct: (100 * hidden) / frames, hidden, frames, who });
}

results.sort((a, b) => b.pct - a.pct);
const H = results.reduce((s, r) => s + r.hidden, 0);
const F = results.reduce((s, r) => s + r.frames, 0);
console.log(`Downtown, camera-zicht op de auto (${results.length} routes, ${SPEED} m/s; verstopt = minstens 2 van 3 punten achter iets)`);
console.log(`proef: ${CAP === Infinity ? 'gebouwen zoals ze zijn' : 'alles boven ' + CAP + ' m telt niet'}, camera ${CAM_Y} m hoog en ${CAM_B} m achter de auto`);
console.log(`verstopt: ${(100 * H / F).toFixed(1)}% van alle rijtijd`);
const blame = new Map();
results.forEach((r) => r.who.forEach((n, k) => blame.set(k, (blame.get(k) || 0) + n)));
results.forEach((r) => {
  if (!detail && r.pct < 1) return;
  const top = [...r.who.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => k).join('; ');
  console.log(`${r.pct.toFixed(0).padStart(3)}%  ${r.name}${top ? '  <- ' + top : ''}`);
});
console.log(`zonder hinder: ${results.filter((r) => r.pct < 1).length} van ${results.length} routes`);
console.log('meest in de weg (beelden):');
[...blame.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).forEach(([k, n]) => console.log(`  ${String(n).padStart(4)}  ${k}`));
