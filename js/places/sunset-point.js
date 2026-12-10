import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, addOutline } from '../core/scene-setup.js';
import { ruralLots } from '../world/water-lots.js';
import { hardColliders, registerDestructible, destructibles, syncInstancedDestructible } from '../physics/demolition.js';
import { PARK_BAY_W, PARK_BAY_D, markBay, createBenchAt, createTrashBinAt, flattestBenchSpot, clearPaths } from './town-kit.js';
import { box, texturedBlock } from './downtown-kit.js';
import { tagMap } from '../core/map-tags.js';
import { drapeLane } from '../world/ground-layers.js';
import { plantNaturalGrove } from '../world/props.js';
import { fitText, signCanvas, signTexture } from '../core/sign-text.js';
import { declareScale } from '../core/scale.js';
import { getTerrainHeight } from '../world/terrain.js';

// =========================================================
// SUNSET POINT (ontwerp U2, picknickplek met paviljoen): een kleine dagrecreatieplek zoals in een staatspark, aan het
// eind van Cape Road op de westkaap. Een open paviljoen van ceder op veldstenen voeten met een groen zadeldak en vier
// picknicktafels, een gemetselde barbecue, een toiletgebouwtje van veldsteen en planken, tafels en bankjes op het gras
// met zicht op zee, een grindpad naar de rotsen van de punt en een parkbord aan de weg. Geen lantaarns (natuur).
// Lokaal: (0, 0) = midden van de keerlus (r 9, blijft leeg); +z loopt langs de weg terug, -z naar de punt,
// -x naar het westen (de ondergaande zon), +x naar het strandje.
//   parkeerhofje   x 4,8 .. 17,6, z 8,4 .. 24,9: twee rijen van vier vakken met de neuzen naar buiten, rijbaan 7,3 m
//                  (twee richtingen: in en uit langs dezelfde baan), sluit direct op de weg aan
//   paviljoen      x -19 .. -12, z -2 .. 9 (7 x 11 m, dakrand 2,7 m, nok 5,2 m)
//   toilet         x -17 .. -14, z 13,5 .. 17,5 (deuren naar de weg)
//   barbecue       (-10,4, 10,2)
// =========================================================
const lot = ruralLots.find((l) => l.type === 'viewpoint');
const SIGN_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };

const PAV = { x0: -19, x1: -12, z0: -2, z1: 9 };
const LOT_P = { x0: 4.8, x1: 17.6, z0: 8.4, z1: 24.9 };
const BAYS_X0 = 7.0;
const TOILET = { x0: -17, x1: -14, z0: 13.5, z1: 17.5 };
const ROCK_PATH = [[0, -8.6], [0.6, -12.5], [1.8, -16.5]];
const TOILET_PATH = [[-4.6, 15.6], [-9.0, 15.4], [-13.7, 15.5]];
const PAV_PATH = [[-8.4, 3.4], [-10.2, 3.5], [-12.2, 3.5]];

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
    if (!inside && segDist(ROCK_PATH, lx, lz) > 3) continue;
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
  // op het gras, met zicht op zee
  [[-9.5, -11.5, 0.3], [10.0, -11.0, -0.25], [12.5, -2.5, 0.1], [-10.5, 22.5, 0.15]].forEach(([lx, lz, r]) => loose(picnic(), lx, lz, r, 1.0, 'Picnic table'));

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

  // ---- Bankjes met het gezicht naar zee (noord) en naar de zon (west) ----
  {
    const north = lot.yaw + Math.PI; // bankje kijkt naar lokaal -z
    const west = lot.yaw - Math.PI / 2; // naar lokaal -x
    const place = (cands) => {
      const spot = flattestBenchSpot(cands.map(([lx, lz, r]) => { const p = toWorld(lx, lz); return [p.x, p.z, r]; }));
      if (spot) createBenchAt(spot[0], null, spot[1], spot[2]);
    };
    place([[-4.2, -13.2, north], [-4.6, -12.2, north], [-5.4, -11.6, north]]);
    place([[5.6, -13.0, north], [5.0, -12.0, north], [6.2, -11.4, north]]);
    place([[-20.5, -4.0, west], [-20.0, -6.0, west], [-21.0, -2.0, west]]);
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
}
buildSunsetPoint();
