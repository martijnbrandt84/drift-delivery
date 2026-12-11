import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, addOutline } from '../core/scene-setup.js';
import { ruralLots } from '../world/water-lots.js';
import { hardColliders, registerDestructible, destructibles, syncInstancedDestructible, markLastPlanted } from '../physics/demolition.js';
import { PARK_BAY_W, PARK_BAY_D, markBay, createTrashBinAt, clearPaths } from './town-kit.js';
import { box, texturedBlock } from './downtown-kit.js';
import { tagMap } from '../core/map-tags.js';
import { drapeLane } from '../world/ground-layers.js';
import { plantNaturalGrove, createPineFast, createDeciduousTreeFast } from '../world/props.js';
import { fitText, signCanvas, signTexture } from '../core/sign-text.js';
import { declareScale } from '../core/scale.js';
import { getTerrainHeight } from '../world/terrain.js';
import { clearVegetationAround } from '../world/vegetation.js';

// =========================================================
// SUNSET POINT (ontwerp U2, picknickplek met paviljoen): een kleine dagrecreatieplek zoals in een staatspark, aan het
// eind van Cape Road op de westkaap. Een open paviljoen van ceder op veldstenen voeten met een groen zadeldak en vier
// picknicktafels, een gemetselde barbecue, een toiletgebouwtje van veldsteen en planken, een grindpad naar de punt, daar
// een stoep langs de rand met een laag muurtje van veldsteen en een uitlegbordje (zoals een scenic overlook in een
// Amerikaans park) en een parkbord aan de weg. Geen losse tafels of bankjes op het gras (besluit eigenaar). Geen lantaarns (natuur).
// Lokaal: (0, 0) = midden van de keerlus (r 9, blijft leeg); +z loopt langs de weg terug, -z naar de punt,
// -x naar het westen (de ondergaande zon), +x naar het strandje.
//   parkeerhofje   x 4,8 .. 17,6, z 8,4 .. 24,9: twee rijen van vier vakken met de neuzen naar buiten, rijbaan 7,3 m
//                  (twee richtingen: in en uit langs dezelfde baan), sluit direct op de weg aan
//   paviljoen      x -19 .. -12, z -2 .. 9 (7 x 11 m, dakrand 2,7 m, nok 5,2 m)
//   toilet         x -17 .. -14, z 13,5 .. 17,5 (deuren naar de weg)
//   barbecue       (-10,4, 10,2)
//   uitkijkstoep   langs de rand van de punt (WALK), 2,4 m breed, muurtje 0,75 m aan de zeekant
// =========================================================
const lot = ruralLots.find((l) => l.type === 'viewpoint');
const SIGN_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };

const PAV = { x0: -19, x1: -12, z0: -2, z1: 9 };
const LOT_P = { x0: 4.8, x1: 17.6, z0: 8.4, z1: 24.9 };
const BAYS_X0 = 7.0;
const TOILET = { x0: -17, x1: -14, z0: 13.5, z1: 17.5 };
const ROCK_PATH = [[0, -8.6], [0.6, -12.5], [1.2, -16.5], [1.0, -19.6]];
const TOILET_PATH = [[-4.6, 15.6], [-9.0, 15.4], [-13.7, 15.5]];
const PAV_PATH = [[-8.4, 3.4], [-10.2, 3.5], [-12.2, 3.5]];
// de stoep volgt de rand van de punt (lokaal, van west naar oost); het muurtje staat aan de zeekant
const WALK = [[-10.0, -17.8], [-7.2, -20.0], [-3.4, -21.3], [1.0, -21.4], [4.8, -20.3], [7.8, -18.4], [9.8, -16.2]];
const WALK_W = 2.4;
const WALL_H = 0.75;

function buildSunsetPoint() {
  if (!lot) return;
  const surfaceY = lot.roadY - 0.02;
  const c = Math.cos(lot.yaw);
  const s = Math.sin(lot.yaw);
  const toWorld = (lx, lz) => ({ x: lot.x + lx * c + lz * s, z: lot.z - lx * s + lz * c });
  const g = new THREE.Group();
  g.position.set(lot.x, surfaceY, lot.z);
  g.rotation.y = lot.yaw;
  scene.add(g);
  const collide = (lx, lz, r) => {
    const p = toWorld(lx, lz);
    hardColliders.push({ x: p.x, z: p.z, r });
  };
  const groundAt = (lx, lz) => {
    const p = toWorld(lx, lz);
    return getTerrainHeight(p.x, p.z);
  };
  // los object (omver te rijden) op het terrein of op de vloer van het paviljoen
  const loose = (obj, lx, lz, rotY, r, label, y = null) => {
    const p = toWorld(lx, lz);
    const yy = y ?? groundAt(lx, lz);
    obj.position.set(p.x, yy, p.z);
    obj.rotation.y = lot.yaw + rotY;
    scene.add(obj);
    registerDestructible(obj, p.x, yy, p.z, r, 'small', 4, label);
  };

  // ---- wilde bomen en struiken van het terrein halen (het bos aan de randen komt hieronder terug) ----
  const segDist = (pts, lx, lz) => {
    let best = Infinity;
    for (let k = 0; k < pts.length - 1; k++) {
      const [ax, az] = pts[k], [bx, bz] = pts[k + 1];
      const dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((lx - ax) * dx + (lz - az) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(lx - ax - t * dx, lz - az - t * dz));
    }
    return best;
  };
  for (let i = destructibles.length - 1; i >= 0; i--) {
    const d = destructibles[i];
    if (d.kind !== 'tree' && d.kind !== 'shrub') continue;
    const dx = d.x - lot.x, dz = d.z - lot.z;
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    const inside = lx > -23 && lx < 20.5 && lz > -20 && lz < 31;
    if (!inside && segDist(ROCK_PATH, lx, lz) > 3 && segDist(WALK, lx, lz) > 4) continue;
    if (d.instRefs) {
      d.mesh.scale.setScalar(0);
      syncInstancedDestructible(d);
    } else if (d.mesh && d.mesh.parent) {
      d.mesh.parent.remove(d.mesh);
    }
    destructibles.splice(i, 1);
  }

  const cedarMat = makeToonMat(0xa8744a);
  const cedarDark = makeToonMat(0x7b522e);
  const stoneMat = makeToonMat(0x9d958a);
  const capMat = makeToonMat(0xf7ead9);
  const darkMat = makeToonMat(0x2f2a26);
  const doorMat = makeToonMat(0x4f6b45);
  const parkBrown = makeToonMat(0x5a3d26);
  const whiteMat = makeToonMat(0xf4f1ea);
  const tableMat = makeToonMat(0x9a6a3e);
  const roofMat = registerSeasonalMat(0x5f6b4a, 0xf2f7fc);
  const gravelMat = registerSeasonalMat(0xcdb894, 0xe8eff6);
  const floorMat = registerSeasonalMat(0xc9bfae, 0xeef3f8);

  // ---- Parkeerhofje van grind: twee rijen van vier vakken met de neuzen naar buiten ----
  {
    const slabH = 3.0;
    const plaza = tagMap(new THREE.Mesh(new THREE.BoxGeometry(LOT_P.x1 - LOT_P.x0, slabH, LOT_P.z1 - LOT_P.z0), gravelMat), 'paved');
    plaza.position.set((LOT_P.x0 + LOT_P.x1) / 2, -slabH / 2 + 0.02, (LOT_P.z0 + LOT_P.z1) / 2);
    plaza.receiveShadow = true;
    g.add(plaza);
    // rij 1 (noord): neus op z 8,4, achterkant 13; rij 2 (zuid): achterkant 20,3, neus 24,9
    [[LOT_P.z0, LOT_P.z0 + PARK_BAY_D], [LOT_P.z1, LOT_P.z1 - PARK_BAY_D]].forEach(([nose, back]) => {
      const mid = (nose + back) / 2;
      const dir = Math.sign(back - nose); // van de neus naar de rijbaan
      for (let k = 0; k <= 4; k++) {
        const line = new THREE.Mesh(new THREE.PlaneGeometry(0.14, PARK_BAY_D), whiteMat);
        line.rotation.x = -Math.PI / 2;
        line.position.set(BAYS_X0 + k * PARK_BAY_W, 0.04, mid);
        g.add(line);
        if (k < 4) {
          const stop = createOutlinedMesh(new THREE.BoxGeometry(1.6, 0.14, 0.22), cedarDark, 0.012, false);
          stop.position.set(BAYS_X0 + (k + 0.5) * PARK_BAY_W, 0.09, nose + dir * 0.45);
          g.add(stop);
          markBay(stop, mid);
        }
      }
    });
  }

  // ---- Paden van grind: naar het paviljoen, het toilet en de rotsen van de punt ----
  drapeLane(toWorld, PAV_PATH, 2.0, gravelMat, 0.07);
  drapeLane(toWorld, TOILET_PATH, 2.0, gravelMat, 0.07);
  drapeLane(toWorld, ROCK_PATH, 2.0, gravelMat, 0.07);
  // geen plukjes gras op de paden en het uitkijkpad
  [[PAV_PATH, 1.6], [TOILET_PATH, 1.6], [ROCK_PATH, 2.2], [WALK, 2.2]].forEach(([pts, r]) => {
    for (let k = 0; k < pts.length - 1; k++) {
      const [ax, az] = pts[k], [bx, bz] = pts[k + 1];
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.0);
      for (let q = 0; q <= n; q++) {
        const p = toWorld(ax + (bx - ax) * q / n, az + (bz - az) * q / n);
        clearVegetationAround(p.x, p.z, r);
      }
    }
  });

  // ---- Paviljoen: ceder op veldstenen voeten, open, groen zadeldak (nok langs z) ----
  {
    const pav = tagMap(new THREE.Group(), 'leisure');
    const cx = (PAV.x0 + PAV.x1) / 2, cz = (PAV.z0 + PAV.z1) / 2;
    const W = PAV.x1 - PAV.x0, D = PAV.z1 - PAV.z0;
    pav.position.set(cx, 0, cz);
    g.add(pav);
    // vloer van betontegels, 0,15 m boven het gras
    box(pav, W + 0.6, 0.3, D + 0.6, floorMat, 0, 0.0, 0);
    const EAVE = 2.7, RIDGE = 5.2, OVER = 0.8;
    const postX = W / 2 - 0.3;
    const postZ = [-D / 2 + 0.3, -D / 6, D / 6, D / 2 - 0.3];
    [-1, 1].forEach((sx) => {
      postZ.forEach((pz) => {
        box(pav, 0.62, 0.5, 0.62, stoneMat, sx * postX, 0.4, pz); // veldstenen voet
        box(pav, 0.3, EAVE - 0.65, 0.3, cedarMat, sx * postX, 0.65 + (EAVE - 0.65) / 2, pz);
        collide(cx + sx * postX, cz + pz, 0.42);
      });
      // langsbalk op de palen
      box(pav, 0.3, 0.34, D + 0.4, cedarMat, sx * postX, EAVE - 0.05, 0);
    });
    // dwarsbalken (trekbalken) bij elk paar palen en een nokbalk
    postZ.forEach((pz) => box(pav, W - 0.3, 0.26, 0.24, cedarMat, 0, EAVE + 0.2, pz));
    box(pav, 0.26, 0.3, D + 0.4, cedarMat, 0, RIDGE - 0.35, 0);
    postZ.forEach((pz) => box(pav, 0.2, RIDGE - EAVE - 0.6, 0.2, cedarMat, 0, (EAVE + RIDGE) / 2 - 0.1, pz)); // makelaar
    // dakvlakken
    const run = W / 2 + OVER;
    const theta = Math.atan2(RIDGE - EAVE, W / 2);
    const L = run / Math.cos(theta);
    [-1, 1].forEach((sx) => {
      const slab = createOutlinedMesh(new THREE.BoxGeometry(L, 0.18, D + 1.4), roofMat, 0.03, false);
      slab.position.set(sx * (run / 2), RIDGE - Math.tan(theta) * run / 2 + 0.12, 0);
      slab.rotation.z = -sx * theta;
      pav.add(slab);
      // windveer (crème) langs de kopse kanten
      [-1, 1].forEach((sz) => {
        const fascia = createOutlinedMesh(new THREE.BoxGeometry(L, 0.24, 0.08), capMat, 0.012, false);
        fascia.position.set(sx * (run / 2), RIDGE - Math.tan(theta) * run / 2 + 0.1, sz * ((D + 1.4) / 2 + 0.04));
        fascia.rotation.z = -sx * theta;
        pav.add(fascia);
      });
    });
    declareScale(pav, { kind: 'small', ground: EAVE }); // open: geen deur of ramen
  }

  // ---- Picknicktafels (los, omver te rijden) ----
  const picnic = () => {
    const o = new THREE.Group();
    box(o, 1.9, 0.08, 0.8, tableMat, 0, 0.72, 0, 0.02);
    [-0.65, 0.65].forEach((z) => box(o, 1.9, 0.06, 0.28, tableMat, 0, 0.42, z, 0.018));
    [-0.75, 0.75].forEach((x) => {
      const leg = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.76, 1.6), cedarDark), 0.021);
      leg.position.set(x, 0.38, 0);
      o.add(leg);
    });
    return o;
  };
  {
    const floorY = surfaceY + 0.15;
    const cx = (PAV.x0 + PAV.x1) / 2;
    [-0.4, 2.3, 5.0, 7.7].forEach((z) => loose(picnic(), cx, z, 0, 1.0, 'Picnic table', floorY));
  }

  // ---- Uitkijkpunt op de punt: stoep langs de rand met een laag muurtje van veldsteen en een uitlegbordje ----
  {
    const walkMat = registerSeasonalMat(0xcfc8bb, 0xeef3f8);
    const curve = new THREE.CatmullRomCurve3(WALK.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    const n = Math.ceil(curve.getLength() / 0.6);
    const pts = curve.getSpacedPoints(n).map((v) => [v.x, v.z]);
    const half = WALK_W / 2;
    // normaal naar de zeekant (links van de looprichting west -> oost is lokaal -z, de zee)
    const frame = pts.map(([x, z], k) => {
      const [px, pz] = pts[Math.max(0, k - 1)], [qx, qz] = pts[Math.min(pts.length - 1, k + 1)];
      const tx = qx - px, tz = qz - pz, tl = Math.hypot(tx, tz) || 1;
      return { x, z, nx: tz / tl, nz: -tx / tl };
    });
    // hoogte: vlak in de breedte, boven het hoogste punt eronder, glad in de lengte
    // hoogte per rand: de stoep volgt het land ook in de breedte (glad in de lengte, nergens onder het gras)
    const smooth = (arr) => arr.map((_, k) => {
      const w = arr.slice(Math.max(0, k - 3), k + 4);
      return Math.max(arr[k], w.reduce((a, b) => a + b, 0) / w.length);
    });
    const edgeY = (side) => smooth(frame.map((f) => {
      let m = -Infinity;
      for (const o of [side * half, side * half * 0.75, side * half * 0.5, side * half * 0.25]) m = Math.max(m, groundAt(f.x + f.nx * o, f.z + f.nz * o));
      return m + 0.1 - surfaceY;
    }));
    const yIn = edgeY(-1), yOut = edgeY(1);
    const yAt = yOut; // het muurtje staat op de zeekant van de stoep
    const pos = [], idx = [];
    frame.forEach((f, k) => {
      const ix = f.x - f.nx * half, iz = f.z - f.nz * half; // landkant
      const ox = f.x + f.nx * half, oz = f.z + f.nz * half; // zeekant
      pos.push(ix, yIn[k], iz, ox, yOut[k], oz, ix, yIn[k] - 0.35, iz);
      if (k > 0) {
        const a = (k - 1) * 3, b = k * 3;
        idx.push(a, b, a + 1, a + 1, b, b + 1); // loopvlak
        idx.push(a + 2, b + 2, a, a, b + 2, b); // randje aan de landkant tot in de grond
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const walk = tagMap(new THREE.Mesh(geo, walkMat), 'paved');
    walk.receiveShadow = true;
    g.add(walk);
    // aansluiting van het grindpad: het pad wijkt met twee ronde hoeken uit tot op de rand van het uitkijkpad
    {
      const [ex, ez] = ROCK_PATH[ROCK_PATH.length - 1];
      let J = frame[0];
      frame.forEach((f) => { if (Math.hypot(f.x - ex, f.z - ez) < Math.hypot(J.x - ex, J.z - ez)) J = f; });
      const tx = -J.nz, tz = J.nx; // langs het uitkijkpad
      const Ex = J.x - J.nx * half, Ez = J.z - J.nz * half; // binnenrand bij het pad
      const P = (a, b, c) => [Ex - J.nx * a + tx * b + J.nx * c, Ez - J.nz * a + tz * b + J.nz * c];
      // het begin ligt precies op de randen van het grindpad (2,0 m breed), in de richting van het laatste stuk
      const [qx, qz] = ROCK_PATH[ROCK_PATH.length - 2];
      const dl = Math.hypot(ex - qx, ez - qz), dx = (ex - qx) / dl, dz = (ez - qz) / dl;
      const curve = (sd) => {
        const side = sd * Math.sign(dx * tz - dz * tx || 1); // dezelfde kant als tx/tz
        const S = [ex - dx * 2.4 - dz * side * 1.0, ez - dz * 2.4 + dx * side * 1.0];
        const C = [Ex + (S[0] - Ex) * 0.15 + tx * sd * 0.2, Ez + (S[1] - Ez) * 0.15 + tz * sd * 0.2];
        const F = P(0, sd * 3.4, 0);
        const out = [];
        for (let q = 0; q <= 10; q++) {
          const t = q / 10, u = 1 - t;
          out.push([u * u * S[0] + 2 * u * t * C[0] + t * t * F[0], u * u * S[1] + 2 * u * t * C[1] + t * t * F[1]]);
        }
        return out;
      };
      // rand: linker boog heen, onder het uitkijkpad door, rechter boog terug
      const ring = [...curve(-1), P(0, -3.4, 0.6), P(0, 3.4, 0.6), ...curve(1).reverse()];
      const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, z)));
      const fg = new THREE.ShapeGeometry(shape, 1);
      fg.rotateX(Math.PI / 2); // (x, y) -> (x, 0, y)
      const ps = fg.attributes.position;
      for (let v = 0; v < ps.count; v++) {
        const x = ps.getX(v), z = ps.getZ(v);
        ps.setY(v, groundAt(x, z) - surfaceY + 0.075);
      }
      // naar boven gericht
      const ix = fg.index.array;
      for (let v = 0; v < ix.length; v += 3) { const t = ix[v + 1]; ix[v + 1] = ix[v + 2]; ix[v + 2] = t; }
      fg.computeVertexNormals();
      if (fg.attributes.normal.getY(0) < 0) for (let v = 0; v < ix.length; v += 3) { const t = ix[v + 1]; ix[v + 1] = ix[v + 2]; ix[v + 2] = t; }
      fg.computeVertexNormals();
      const join = tagMap(new THREE.Mesh(fg, gravelMat), 'paved');
      join.receiveShadow = true;
      g.add(join);
    }
    // muurtje van veldsteen (0,75 m boven de stoep) als één doorlopende vorm langs de boog, met een ronde crème
    // deksteen die vloeiend meeloopt; aan de uiteinden zakt het muurtje zacht weg (geen pijlers)
    {
      const T = 0.42;
      const off = half + T / 2;
      const m = frame.length;
      const along = [0];
      for (let k = 1; k < m; k++) along.push(along[k - 1] + Math.hypot(frame[k].x - frame[k - 1].x, frame[k].z - frame[k - 1].z));
      const total = along[m - 1];
      const ease = (t) => t * t * (3 - 2 * t);
      // de bovenrand loopt vloeiend: het gemiddelde over ~6 m, nergens lager dan 0,55 m boven de stoep
      const level = yAt.map((_, k) => { const w = yAt.slice(Math.max(0, k - 10), k + 11); return w.reduce((a, b) => a + b, 0) / w.length; });
      const topAt = frame.map((f, k) => {
        const e = Math.min(1, Math.min(along[k], total - along[k]) / 1.6);
        const full = Math.max(level[k] + WALL_H, yAt[k] + 0.55);
        return yAt[k] + (full - yAt[k]) * (0.3 + 0.7 * ease(e));
      });
      for (let pass = 0; pass < 3; pass++) for (let k = 1; k < m - 1; k++) topAt[k] = Math.max(yAt[k] + 0.5, (topAt[k - 1] + 2 * topAt[k] + topAt[k + 1]) / 4);
      const rawFoot = frame.map((f) => {
        const px = f.x + f.nx * off, pz = f.z + f.nz * off;
        return Math.min(groundAt(px - f.nx * T / 2, pz - f.nz * T / 2), groundAt(px + f.nx * T / 2, pz + f.nz * T / 2)) - surfaceY - 0.5;
      });
      const footAt = rawFoot.map((_, k) => Math.min(...rawFoot.slice(Math.max(0, k - 3), k + 4)));
      // veeg een dwarsdoorsnede [d (naar zee), y] langs de boog; smooth = gedeelde normalen (ronde deksteen)
      const sweep = (profile, mat, smooth, line) => {
        const pos = [], idx = [];
        const P = profile(0).length;
        frame.forEach((f, k) => {
          const cx = f.x + f.nx * off, cz = f.z + f.nz * off;
          profile(k).forEach(([d, y]) => pos.push(cx + f.nx * d, y, cz + f.nz * d));
        });
        for (let k = 0; k < m - 1; k++) for (let q = 0; q < P - 1; q++) {
          const a = k * P + q, b = (k + 1) * P + q;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
        // kopjes aan beide uiteinden (de doorsnede is bol: een waaier volstaat)
        [[0, false], [m - 1, true]].forEach(([k, flip]) => {
          for (let q = 1; q < P - 1; q++) {
            const a = k * P, b = k * P + q, c = k * P + q + 1;
            idx.push(...(flip ? [a, c, b] : [a, b, c]));
          }
        });
        let geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setIndex(idx);
        if (!smooth) geo = geo.toNonIndexed();
        geo.computeVertexNormals();
        const mesh = createOutlinedMesh(geo, mat, line, false);
        g.add(mesh);
        return mesh;
      };
      sweep((k) => [[-T / 2, footAt[k]], [-T / 2, topAt[k] - 0.06], [T / 2, topAt[k] - 0.06], [T / 2, footAt[k]]], stoneMat, false, 0.016);
      const R = T / 2 + 0.07;
      sweep((k) => {
        const pts = [[-R, topAt[k] - 0.1]];
        for (let q = 0; q <= 8; q++) {
          const a = Math.PI - (q / 8) * Math.PI;
          pts.push([Math.cos(a) * R, topAt[k] + Math.sin(a) * 0.1]);
        }
        pts.push([R, topAt[k] - 0.1]);
        return pts;
      }, capMat, true, 0.012);
      for (let k = 0; k < m; k += 2) collide(frame[k].x + frame[k].nx * off, frame[k].z + frame[k].nz * off, 0.4);
    }

    // uitlegbordje (wayside exhibit): schuin paneel op twee paaltjes aan de landkant, de lezer kijkt erover naar zee.
    // Een getekend beeld van wat je ziet (zon, de eilandjes, een zeehond, meeuwen), geen tekst.
    {
      const k = Math.round(frame.length * 0.36); // naast het eind van het grindpad, niet erop
      const f = frame[k];
      const lx = f.x - f.nx * (half + 0.7), lz = f.z - f.nz * (half + 0.7);
      const o = new THREE.Group();
      [-0.42, 0.42].forEach((x) => box(o, 0.1, 0.85, 0.1, parkBrown, x, 0.425, 0, 0.012));
      const panel = new THREE.Group();
      panel.position.set(0, 0.92, 0);
      panel.rotation.x = -0.6; // schuin naar de lezer (lokaal +z = de lezer, -z = de zee)
      o.add(panel);
      box(panel, 1.06, 0.68, 0.06, parkBrown, 0, 0, 0, 0.012);
      const cv = signCanvas(0.96, 0.6, 512);
      const x = cv.getContext('2d');
      const w = cv.width, h = cv.height;
      x.fillStyle = '#f4b877'; x.fillRect(0, 0, w, h * 0.55);
      x.fillStyle = '#e9853f'; x.strokeStyle = '#2a1810'; x.lineWidth = w * 0.008;
      x.beginPath(); x.arc(w * 0.62, h * 0.5, h * 0.16, Math.PI, 0); x.fill(); x.stroke();
      x.fillStyle = '#4f8f9c'; x.fillRect(0, h * 0.5, w, h * 0.5);
      x.strokeStyle = '#2a1810'; x.beginPath(); x.moveTo(0, h * 0.5); x.lineTo(w, h * 0.5); x.stroke();
      const isle = (cx, cy, rx, ry, col) => { x.fillStyle = col; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, Math.PI, 0); x.closePath(); x.fill(); x.stroke(); };
      isle(w * 0.22, h * 0.55, w * 0.13, h * 0.09, '#8fa35a');
      isle(w * 0.84, h * 0.56, w * 0.06, h * 0.05, '#8f8a80');
      // zeehond op een rots
      isle(w * 0.42, h * 0.86, w * 0.12, h * 0.08, '#8f8a80');
      x.fillStyle = '#6e7f8c'; x.beginPath(); x.ellipse(w * 0.42, h * 0.76, w * 0.08, h * 0.045, -0.15, 0, Math.PI * 2); x.fill(); x.stroke();
      x.beginPath(); x.arc(w * 0.5, h * 0.71, h * 0.04, 0, Math.PI * 2); x.fill(); x.stroke();
      // meeuwen
      x.lineWidth = w * 0.007;
      [[0.3, 0.18], [0.38, 0.26], [0.8, 0.2]].forEach(([gx, gy]) => {
        x.beginPath(); x.moveTo(w * gx - w * 0.03, h * gy); x.quadraticCurveTo(w * gx - w * 0.015, h * gy - h * 0.04, w * gx, h * gy);
        x.quadraticCurveTo(w * gx + w * 0.015, h * gy - h * 0.04, w * gx + w * 0.03, h * gy); x.stroke();
      });
      x.lineWidth = w * 0.02; x.strokeRect(0, 0, w, h);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.6), new THREE.MeshBasicMaterial({ map: signTexture(cv), ...SIGN_OPTS }));
      face.position.set(0, 0, 0.035);
      panel.add(face);
      // het bordje kijkt naar de landkant (de lezer), de zee ligt erachter
      const p = toWorld(lx, lz);
      const yy = groundAt(lx, lz);
      o.position.set(p.x, yy, p.z);
      o.rotation.y = lot.yaw + Math.atan2(-f.nx, -f.nz);
      scene.add(o);
      registerDestructible(o, p.x, yy, p.z, 0.6, 'small', 4, 'Wayside exhibit');
    }
  }

  // ---- Barbecue: gemetselde voet met rooster en een kort pijpje (vast) ----
  {
    const bbq = new THREE.Group();
    const BX = -10.4, BZ = 10.2;
    bbq.position.set(BX, groundAt(BX, BZ) - surfaceY - 0.05, BZ);
    g.add(bbq);
    texturedBlock(bbq, 'stone', 0x9d958a, 1.2, 0.85, 0.8, 0, 0, 0, ['front', 'back', 'left', 'right']);
    box(bbq, 1.3, 0.08, 0.9, capMat, 0, 0.89, 0);
    box(bbq, 0.9, 0.04, 0.55, darkMat, 0, 0.95, 0.02);
    box(bbq, 0.18, 0.5, 0.18, darkMat, 0.45, 1.2, -0.28);
    collide(BX, BZ, 0.7);
  }

  // ---- Toiletgebouwtje: veldsteen onder, cederplanken boven, zadeldakje; twee deuren naar de weg ----
  {
    const t = tagMap(new THREE.Group(), 'leisure');
    const W = TOILET.x1 - TOILET.x0, D = TOILET.z1 - TOILET.z0;
    const cx = (TOILET.x0 + TOILET.x1) / 2, cz = (TOILET.z0 + TOILET.z1) / 2;
    t.position.set(cx, 0, cz);
    t.rotation.y = Math.PI / 2; // lokaal +z van het gebouw wijst naar +x (de weg)
    g.add(t);
    const WALL = 2.8, RIDGE = 3.6;
    // in het gebouw: breedte langs de gevel = D (4 m), diepte = W (3 m)
    texturedBlock(t, 'stone', 0x9d958a, D, 1.0, W, 0, 0, 0, ['front', 'back', 'left', 'right']);
    texturedBlock(t, 'siding', 0xa8744a, D, WALL - 1.0, W, 0, 1.0, 0, ['front', 'back', 'left', 'right']);
    box(t, D + 0.08, 0.1, W + 0.08, capMat, 0, 1.0, 0); // deklijst op de stenen voet
    // deuren (2,1 m) met een lampje erboven
    [-0.95, 0.95].forEach((dx) => {
      box(t, 0.9, 2.1, 0.08, doorMat, dx, 1.05, W / 2 + 0.05);
      box(t, 1.04, 0.1, 0.1, capMat, dx, 2.16, W / 2 + 0.06);
    });
    // hoge raampjes van melkglas aan de achterkant (0,8 m)
    [-0.95, 0.95].forEach((dx) => box(t, 0.9, 0.8, 0.06, makeToonMat(0xdfe6e2), dx, 2.15, -W / 2 - 0.03));
    // zadeldakje (nok langs de gevel)
    const run = W / 2 + 0.4;
    const theta = Math.atan2(RIDGE - WALL, W / 2);
    const L = run / Math.cos(theta);
    [-1, 1].forEach((sz) => {
      const slab = createOutlinedMesh(new THREE.BoxGeometry(D + 0.8, 0.16, L), roofMat, 0.02, false);
      slab.position.set(0, RIDGE - Math.tan(theta) * run / 2 + 0.1, sz * (run / 2));
      slab.rotation.x = sz * theta;
      t.add(slab);
    });
    // kopgevels (driehoek) in planken
    [-1, 1].forEach((sx) => {
      const sh = new THREE.Shape();
      sh.moveTo(-W / 2, 0);
      sh.lineTo(W / 2, 0);
      sh.lineTo(0, RIDGE - WALL);
      sh.closePath();
      const gable = createOutlinedMesh(new THREE.ShapeGeometry(sh), cedarMat, 0.012, false);
      gable.rotation.y = sx * Math.PI / 2;
      gable.position.set(sx * (D / 2 + 0.005), WALL, 0);
      t.add(gable);
    });
    declareScale(t, { kind: 'small', door: 2.1, doorW: 0.9, window: 0.8, ground: WALL });
    collide(cx, TOILET.z0 + 1.0, 1.6);
    collide(cx, TOILET.z1 - 1.0, 1.6);
  }

  // ---- Prullenbakken ----
  [[-11.2, -0.6], [19.2, 16.5], [-12.0, 12.6]].forEach(([lx, lz]) => {
    const p = toWorld(lx, lz);
    createTrashBinAt(p.x, getTerrainHeight(p.x, p.z), p.z);
  });

  // ---- Infobord bij de keerlus: getekend kaartje van de kaap (geen tekst) ----
  {
    const o = new THREE.Group();
    [-0.55, 0.55].forEach((x) => box(o, 0.12, 1.5, 0.12, parkBrown, x, 0.75, 0, 0.012));
    box(o, 1.3, 0.9, 0.08, parkBrown, 0, 1.15, 0, 0.012);
    const cv = signCanvas(1.2, 0.8, 512);
    const x = cv.getContext('2d');
    const w = cv.width, h = cv.height;
    x.fillStyle = '#6f9fae'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#b9c98a'; x.strokeStyle = '#2a1810'; x.lineWidth = w * 0.012;
    x.beginPath(); x.moveTo(w * 0.32, h); x.bezierCurveTo(w * 0.28, h * 0.5, w * 0.4, h * 0.12, w * 0.52, h * 0.1);
    x.bezierCurveTo(w * 0.66, h * 0.12, w * 0.74, h * 0.5, w * 0.7, h); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = '#8f8a80'; x.beginPath(); x.ellipse(w * 0.52, h * 0.2, w * 0.1, h * 0.07, 0, 0, Math.PI * 2); x.fill(); x.stroke();
    x.strokeStyle = '#3b3029'; x.lineWidth = w * 0.035; x.beginPath(); x.moveTo(w * 0.55, h); x.lineTo(w * 0.52, h * 0.5); x.stroke();
    x.fillStyle = '#f2b33d'; x.strokeStyle = '#2a1810'; x.lineWidth = w * 0.01;
    x.beginPath(); x.arc(w * 0.13, h * 0.42, h * 0.11, 0, Math.PI * 2); x.fill(); x.stroke();
    x.fillStyle = '#c8202a'; x.beginPath(); x.arc(w * 0.52, h * 0.52, h * 0.045, 0, Math.PI * 2); x.fill(); x.stroke();
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.8), new THREE.MeshBasicMaterial({ map: signTexture(cv), ...SIGN_OPTS }));
    face.position.set(0, 1.15, 0.045);
    o.add(face);
    loose(o, -6.4, 10.5, Math.PI / 2, 0.5, 'Info board'); // naar de weg toe
  }

  // ---- Parkbord SUNSET POINT aan de weg: bruin met crème letters, op een veldstenen voet (vast) ----
  {
    const SW = 2.6, SH = 0.95;
    const sign = new THREE.Group();
    texturedBlock(sign, 'stone', 0x9d958a, SW + 0.5, 0.6, 0.7, 0, 0, 0, ['front', 'back', 'left', 'right']);
    box(sign, SW + 0.62, 0.08, 0.82, capMat, 0, 0.64, 0);
    [-1, 1].forEach((sd) => box(sign, 0.18, 1.25, 0.18, parkBrown, sd * (SW / 2 - 0.1), 1.25, 0, 0.014));
    box(sign, SW + 0.2, SH + 0.2, 0.12, parkBrown, 0, 1.45, 0);
    [-1, 1].forEach((side) => {
      const cv = signCanvas(SW, SH, 1024);
      const x = cv.getContext('2d');
      x.fillStyle = '#5a3d26';
      x.fillRect(0, 0, cv.width, cv.height);
      x.strokeStyle = '#f7ead9';
      x.lineWidth = cv.height * 0.04;
      x.strokeRect(cv.height * 0.07, cv.height * 0.07, cv.width - cv.height * 0.14, cv.height - cv.height * 0.14);
      x.fillStyle = '#f7ead9';
      fitText(x, 'SUNSET POINT', cv.width / 2, cv.height / 2, cv.width * 0.84, cv.height * 0.56, { stroke: false });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: signTexture(cv), ...SIGN_OPTS }));
      face.position.set(0, 1.45, side * 0.065);
      if (side < 0) face.rotation.y = Math.PI;
      sign.add(face);
    });
    const SX = -8.2, SZ = 30.0;
    const p = toWorld(SX, SZ);
    sign.position.set(p.x, getTerrainHeight(p.x, p.z) - 0.05, p.z);
    sign.rotation.y = lot.yaw + 0.35; // schuin naar het naderende verkeer
    scene.add(sign);
    collide(SX - 0.9, SZ, 0.5);
    collide(SX + 0.9, SZ, 0.5);
    clearPaths.push({ ...toWorld(SX, SZ + 2.5), r: 3.5 });
    const front = toWorld(SX, SZ + 2.5);
    for (let i = destructibles.length - 1; i >= 0; i--) {
      const d = destructibles[i];
      if (d.label !== 'Roadside post' || Math.hypot(d.x - front.x, d.z - front.z) > 5.5) continue;
      if (d.mesh && d.mesh.parent) d.mesh.parent.remove(d.mesh);
      destructibles.splice(i, 1);
    }
  }

  // ---- Windgebogen dennen en struiken aan de randen (verder open) ----
  plantNaturalGrove({
    toWorld,
    clusters: [[-25, 26, 6, 4, 0.9, 1.2], [-23, 8, 4, 2, 1.0, 1.3], [19, 32, 5, 3, 0.9, 1.2], [21, 2, 3, 2, 1.0, 1.4]],
    allowed: (lx, lz) => !(lx > -21 && lx < 18.5 && lz > -10 && lz < 26.5)
  });
  // ---- Een paar dennen en een loofboom op de rotseilandjes voor de kaap (vaste plekken, wereldcoördinaten) ----
  [[-466, -80, 1.05, 'pine'], [-461.5, -77.5, 0.85, 'pine'], [-470.5, -83, 0.9, 'tree'], [-465, -85, 0.7, 'pine'],
    [-487, -47.5, 0.8, 'pine'], [-438.5, -92.8, 0.85, 'pine'], [-440.5, -95.2, 0.65, 'tree']].forEach(([x, z, sc, kind]) => {
    const y = getTerrainHeight(x, z);
    if (y < 2.5) return;
    const tree = kind === 'pine' ? createPineFast(sc) : createDeciduousTreeFast(sc);
    tree.position.set(x, y, z);
    tree.rotation.y = (x * 7.3 + z * 3.1) % (Math.PI * 2);
    scene.add(tree);
    registerDestructible(tree, x, y, z, 0.85 * sc, 'tree', 15, kind === 'pine' ? 'Pine tree' : 'Tree');
    markLastPlanted();
  });
}
buildSunsetPoint();
