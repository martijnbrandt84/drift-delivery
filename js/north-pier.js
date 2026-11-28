import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat } from './scene-setup.js';
import { WATER_LEVEL } from './roads.js';
import { ruralLots } from './water-lots.js';
import { hardColliders, registerDestructible, destructibles, syncInstancedDestructible } from './demolition.js';
import { getTerrainHeight } from './terrain.js';
import { walkways } from './drive-surface.js';
import { PARK_BAY_W, PARK_BAY_D, createBenchAt } from './town.js';
import { createRoadSign } from './scenery.js';
import { tagMap } from './map-tags.js';

// =========================================================
// NORTH PIER: helemaal aan de oostkant van het noordstrand. Achter de duinen een grindplein met een viskraam, picknicktafels
// en een paar parkeervakken; een houten duinpad over het duin naar het strand en vandaar een brede pier (berijdbaar) de zee in, met een
// T-platform aan het eind, lantaarns, hengels en twee bootjes.
// Lokaal: lx langs de weg, lz richting de weg (+); de zee ligt aan de kant van -lz.
//   plein lz -8.5..6.5 (hoogte van de weg), duin lz -9..-42, strand lz -42..-58, zee voorbij lz -58
// =========================================================
const lot = ruralLots.find((l) => l.type === 'pier');

function signTexture(lines, bg, fg, w = 512, h = 128) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(h * 0.5)}px system-ui, sans-serif`;
  ctx.fillText(lines[0], w / 2, h * 0.54);
  const tex = Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace });
  tex.needsUpdate = true;
  return tex;
}
const SIGN_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };

function buildNorthPier() {
  if (!lot) return;
  const c = Math.cos(lot.yaw);
  const s = Math.sin(lot.yaw);
  const toWorld = (lx, lz) => ({ x: lot.x + lx * c + lz * s, z: lot.z - lx * s + lz * c });
  const surfaceY = lot.roadY - 0.02;
  const g = new THREE.Group();
  g.position.set(lot.x, surfaceY, lot.z);
  g.rotation.y = lot.yaw;
  scene.add(g);
  const collide = (lx, lz, r) => {
    const p = toWorld(lx, lz);
    hardColliders.push({ x: p.x, z: p.z, r });
  };

  const woodMat = makeToonMat(0x8a6a44);
  const woodDark = makeToonMat(0x5c432b);
  const gravelMat = registerSeasonalMat(0xcdb894, 0xe8eff6);
  const whiteMat = makeToonMat(0xf4f1ea);
  const blueMat = makeToonMat(0x2f6fa8);
  const lampGlow = new THREE.MeshBasicMaterial({ color: 0xffe08a });

  // ---- Grindplein bovenop de duinen ----
  const slabH = 3.0;
  const plaza = tagMap(new THREE.Mesh(new THREE.BoxGeometry(26, slabH, 15), gravelMat), 'paved');
  plaza.position.set(0, -slabH / 2 + 0.02, -1.0);
  plaza.receiveShadow = true;
  g.add(plaza);
  // vier parkeervakken (standaardmaat) met houten stootbalken, neus naar zee
  for (let k = 0; k <= 4; k++) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.14, PARK_BAY_D), whiteMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(1.0 + k * PARK_BAY_W, 0.04, 1.0 + PARK_BAY_D / 2);
    g.add(line);
    if (k < 4) {
      const stop = createOutlinedMesh(new THREE.BoxGeometry(1.6, 0.14, 0.22), woodDark, 0.012, false);
      stop.position.set(1.0 + (k + 0.5) * PARK_BAY_W, 0.09, 1.45);
      g.add(stop);
    }
  }

  // ---- Viskraam ----
  {
    const stall = tagMap(new THREE.Group(), 'shop');
    stall.position.set(-7.0, 0.02, -3.5);
    g.add(stall);
    const body = createOutlinedMesh(new THREE.BoxGeometry(4.6, 2.6, 3.0), makeToonMat(0x3f6b8a), 0.04);
    body.position.y = 1.3;
    stall.add(body);
    const roof = createOutlinedMesh(new THREE.BoxGeometry(5.2, 0.2, 3.6), makeToonMat(0xf4f1ea), 0.03);
    roof.position.y = 2.72;
    stall.add(roof);
    // gestreepte luifel (blauw-wit) aan de voorkant
    for (let k = 0; k < 7; k++) {
      const strip = createOutlinedMesh(new THREE.BoxGeometry(0.68, 0.06, 1.5), k % 2 ? whiteMat : blueMat, 0.01, false);
      strip.position.set(-2.04 + k * 0.68, 2.25, 2.1);
      strip.rotation.x = 0.28;
      stall.add(strip);
    }
    const opening = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.1), makeToonMat(0x2a2522));
    opening.position.set(0, 1.65, 1.51);
    stall.add(opening);
    // toonbank met ijs en vis
    const counter = createOutlinedMesh(new THREE.BoxGeometry(4.0, 1.0, 0.9), whiteMat, 0.02);
    counter.position.set(0, 0.5, 1.95);
    stall.add(counter);
    const ice = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.08, 0.7), makeToonMat(0xdff2f6));
    ice.position.set(0, 1.04, 1.95);
    stall.add(ice);
    const fishMats = [makeToonMat(0x8fa6b8), makeToonMat(0xc8756a), makeToonMat(0x9aa88a)];
    for (let k = 0; k < 9; k++) {
      const fish = createOutlinedMesh(new THREE.SphereGeometry(0.16, 7, 5), fishMats[k % 3], 0.01, false);
      fish.scale.set(2.1, 0.55, 0.8);
      fish.position.set(-1.6 + k * 0.4, 1.12, 1.85 + (k % 2) * 0.18);
      fish.rotation.y = (k % 2 ? 0.2 : -0.2);
      stall.add(fish);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.18, 3), fishMats[k % 3]);
      tail.rotation.z = Math.PI / 2;
      tail.position.set(-1.6 + k * 0.4 - 0.4, 1.12, 1.85 + (k % 2) * 0.18);
      stall.add(tail);
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.6), new THREE.MeshBasicMaterial({ map: signTexture(['FRESH FISH'], '#2f6fa8', '#ffffff'), ...SIGN_OPTS }));
    sign.position.set(0, 3.05, 1.82);
    stall.add(sign);
    const signBack = createOutlinedMesh(new THREE.BoxGeometry(3.8, 0.7, 0.08), woodDark, 0.015, false);
    signBack.position.set(0, 3.05, 1.76);
    stall.add(signBack);
    // lantaarntjes onder de luifel
    [-1.6, 1.6].forEach((lx) => {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 5), lampGlow);
      lamp.position.set(lx, 2.0, 2.5);
      stall.add(lamp);
    });
    collide(-7.0, -3.5, 2.6);
  }
  // kisten met ijs en vis naast de kraam (los, omrijdbaar)
  [[-10.6, -1.4], [-10.4, -0.2], [-3.6, -1.6]].forEach(([cx, cz]) => {
    const crate = new THREE.Group();
    const box = createOutlinedMesh(new THREE.BoxGeometry(0.9, 0.45, 0.6), woodMat, 0.012, false);
    box.position.y = 0.23;
    crate.add(box);
    const iceTop = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.05, 0.5), makeToonMat(0xdff2f6));
    iceTop.position.y = 0.46;
    crate.add(iceTop);
    const p = toWorld(cx, cz);
    crate.position.set(p.x, surfaceY + 0.02, p.z);
    crate.rotation.y = lot.yaw + (Math.random() - 0.5) * 0.5;
    scene.add(crate);
    registerDestructible(crate, p.x, surfaceY + 0.02, p.z, 0.5, 'small', 3, 'Fish crate');
  });
  // picknicktafels en bankjes met uitzicht op zee
  [[8.0, -6.0], [-1.0, -6.4]].forEach(([tx, tz]) => {
    const table = new THREE.Group();
    const top = createOutlinedMesh(new THREE.BoxGeometry(1.8, 0.08, 0.8), woodMat, 0.015, false);
    top.position.y = 0.75;
    table.add(top);
    [-0.65, 0.65].forEach((oz) => {
      const bench = createOutlinedMesh(new THREE.BoxGeometry(1.8, 0.07, 0.3), woodMat, 0.012, false);
      bench.position.set(0, 0.45, oz);
      table.add(bench);
    });
    [-0.75, 0.75].forEach((ox) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.75, 1.5), woodDark);
      leg.position.set(ox, 0.38, 0);
      table.add(leg);
    });
    const p = toWorld(tx, tz);
    table.position.set(p.x, surfaceY + 0.02, p.z);
    table.rotation.y = lot.yaw;
    scene.add(table);
    registerDestructible(table, p.x, surfaceY + 0.02, p.z, 1.0, 'small', 6, 'Picnic table');
  });
  [[-11.0, -7.6], [11.0, -7.6]].forEach(([bx, bz]) => {
    const p = toWorld(bx, bz);
    createBenchAt(p.x, surfaceY + 0.02, p.z, lot.yaw + Math.PI);
  });
  // houten reling langs de duinrand, met een opening voor de trap
  const railRun = (x0, x1) => {
    const len = x1 - x0;
    const rail = createOutlinedMesh(new THREE.BoxGeometry(len, 0.1, 0.1), woodMat, 0.01, false);
    rail.position.set((x0 + x1) / 2, 0.95, -8.4);
    g.add(rail);
    for (let x = x0; x <= x1 + 0.01; x += 2.0) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 0.12), woodDark);
      post.position.set(x, 0.5, -8.4);
      g.add(post);
      collide(x, -8.4, 0.3);
    }
  };
  railRun(-12.5, 0.5);
  railRun(4.5, 12.5);

  // ---- Duinpad en strandopgang vrijmaken: wilde bomen en struiken die daar staan weghalen ----
  for (let i = destructibles.length - 1; i >= 0; i--) {
    const d = destructibles[i];
    if (d.kind !== 'tree' && d.kind !== 'shrub') continue;
    const dx = d.x - lot.x;
    const dz = d.z - lot.z;
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    if (lx < -1.0 || lx > 6.0 || lz > -8 || lz < -48) continue; // strook van het duinpad tot op het strand
    if (d.instRefs) {
      d.mesh.scale.setScalar(0);
      syncInstancedDestructible(d);
    } else if (d.mesh && d.mesh.parent) {
      d.mesh.parent.remove(d.mesh);
    }
    destructibles.splice(i, 1);
  }

  // ---- Houten duinpad van het plein over het duin naar het strand (volgt het duin) ----
  const beachStart = toWorld(2.5, -41);
  const beachY = Math.max(getTerrainHeight(beachStart.x, beachStart.z), WATER_LEVEL + 0.35);
  {
    const z0 = -8.6;
    const z1 = -41.5;
    const segs = 36;
    for (let k = 0; k < segs; k++) {
      const t = (k + 0.5) / segs;
      const lz = z0 + (z1 - z0) * t;
      const p = toWorld(2.5, lz);
      const ground = getTerrainHeight(p.x, p.z);
      const yTop = Math.max(ground + 0.25, beachY + 0.15);
      const plank = createOutlinedMesh(new THREE.BoxGeometry(3.0, 0.14, Math.abs(z1 - z0) / segs + 0.04), woodMat, 0.012, false);
      plank.position.set(p.x, yTop - 0.07, p.z);
      // het pad helt mee met het duin
      const q0 = toWorld(2.5, lz + 0.5);
      const q1 = toWorld(2.5, lz - 0.5);
      plank.rotation.set(Math.atan2(getTerrainHeight(q1.x, q1.z) - getTerrainHeight(q0.x, q0.z), 1.0), lot.yaw, 0, 'YXZ');
      scene.add(plank);
      if (k % 4 === 0) {
        [-1.6, 1.6].forEach((ox) => {
          const q = toWorld(2.5 + ox, lz);
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), woodDark);
          post.position.set(q.x, getTerrainHeight(q.x, q.z) + 0.45, q.z);
          scene.add(post);
        });
      }
    }
  }

  // ---- De pier: van het strand de zee in, met een T-platform aan het eind (berijdbaar) ----
  const deckY = WATER_LEVEL + 0.95;
  const PIER_X = 2.5;
  const PZ0 = -42.0; // begint waar het zand even hoog is als het dek
  const PZ1 = -94.0;
  const PW = 5.2; // breedte van de pier
  const HW = PW / 2;
  const pierStart = toWorld(PIER_X, PZ0);
  const pierEnd = toWorld(PIER_X, PZ1);
  const pierLen = Math.abs(PZ1 - PZ0);
  {
    const deck = createOutlinedMesh(new THREE.BoxGeometry(PW, 0.34, pierLen), woodMat, 0.035, false, true);
    const m = toWorld(PIER_X, (PZ0 + PZ1) / 2);
    deck.position.set(m.x, deckY, m.z);
    deck.rotation.y = lot.yaw;
    scene.add(deck);
    // planken: donkere naden
    for (let z = PZ0 - 0.6; z > PZ1; z -= 1.2) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(PW + 0.02, 0.02, 0.06), woodDark);
      const p = toWorld(PIER_X, z);
      seam.position.set(p.x, deckY + 0.175, p.z);
      seam.rotation.y = lot.yaw;
      scene.add(seam);
    }
    // T-platform
    const head = createOutlinedMesh(new THREE.BoxGeometry(14.0, 0.34, 8.0), woodMat, 0.035, false, true);
    const hp = toWorld(PIER_X, PZ1 - 4.0);
    head.position.set(hp.x, deckY, hp.z);
    head.rotation.y = lot.yaw;
    scene.add(head);
    // palen (tot in de zeebodem)
    const pileAt = (lx, lz) => {
      const p = toWorld(lx, lz);
      const ground = Math.min(getTerrainHeight(p.x, p.z), WATER_LEVEL - 0.2);
      const h = deckY - ground + 0.4;
      const pile = createOutlinedMesh(new THREE.CylinderGeometry(0.26, 0.3, h, 8), woodDark, 0.025, false);
      pile.position.set(p.x, ground + h / 2 - 0.4, p.z);
      scene.add(pile);
    };
    for (let z = PZ0; z >= PZ1; z -= 4.0) {
      [-HW + 0.2, HW - 0.2].forEach((ox) => pileAt(PIER_X + ox, z));
      // dwarsbalk en schoren onder het dek (stevige constructie)
      const p = toWorld(PIER_X, z);
      const beam = createOutlinedMesh(new THREE.BoxGeometry(PW + 0.4, 0.3, 0.3), woodDark, 0.015, false);
      beam.position.set(p.x, deckY - 0.35, p.z);
      beam.rotation.y = lot.yaw;
      scene.add(beam);
      [-1, 1].forEach((side) => {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), woodDark);
        const q = toWorld(PIER_X + side * (HW - 1.0), z);
        brace.position.set(q.x, deckY - 1.25, q.z);
        brace.rotation.set(0, lot.yaw, side * 0.55, 'YXZ');
        scene.add(brace);
      });
    }
    [[-6.8, -0.6], [6.8, -0.6], [-6.8, -7.4], [6.8, -7.4], [0, -7.4], [-3.4, -7.4], [3.4, -7.4], [-6.8, -4], [6.8, -4]].forEach(([ox, oz]) => pileAt(PIER_X + ox, PZ1 + oz));
    // reling langs beide zijden en rond het platform
    const railLine = (ax, az, bx, bz) => {
      const len = Math.hypot(bx - ax, bz - az);
      const rail = createOutlinedMesh(new THREE.BoxGeometry(0.16, 0.16, len), woodMat, 0.015, false);
      const p = toWorld((ax + bx) / 2, (az + bz) / 2);
      rail.position.set(p.x, deckY + 1.15, p.z);
      rail.rotation.y = lot.yaw + Math.atan2(bx - ax, bz - az);
      scene.add(rail);
      const n = Math.max(1, Math.round(len / 2.5));
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const q = toWorld(ax + (bx - ax) * t, az + (bz - az) * t);
        const post = createOutlinedMesh(new THREE.BoxGeometry(0.2, 1.1, 0.2), woodDark, 0.015, false);
        post.position.set(q.x, deckY + 0.7, q.z);
        scene.add(post);
        hardColliders.push({ x: q.x, z: q.z, r: 0.22 });
      }
    };
    [-HW + 0.1, HW - 0.1].forEach((ox) => railLine(PIER_X + ox, PZ0 - 1.0, PIER_X + ox, PZ1));
    railLine(PIER_X - 6.9, PZ1, PIER_X - 6.9, PZ1 - 7.9);
    railLine(PIER_X + 6.9, PZ1, PIER_X + 6.9, PZ1 - 7.9);
    railLine(PIER_X - 6.9, PZ1 - 7.9, PIER_X + 6.9, PZ1 - 7.9);
    // berijdbaar: de pier en het platform
    walkways.push({ x1: pierStart.x, z1: pierStart.z, x2: pierEnd.x, z2: pierEnd.z, halfWidth: HW - 0.15, y: deckY + 0.17 });
    const h0 = toWorld(PIER_X - 6.6, PZ1 - 4.0);
    const h1 = toWorld(PIER_X + 6.6, PZ1 - 4.0);
    walkways.push({ x1: h0.x, z1: h0.z, x2: h1.x, z2: h1.z, halfWidth: 3.8, y: deckY + 0.17 });
    // lantaarns langs de pier
    for (let z = PZ0 - 6; z > PZ1; z -= 10) {
      [-1, 1].forEach((side) => {
        const p = toWorld(PIER_X + side * (HW - 0.1), z);
        const lamp = new THREE.Group();
        const pole = createOutlinedMesh(new THREE.CylinderGeometry(0.06, 0.08, 2.4, 6), woodDark, 0.012, false);
        pole.position.y = 1.2;
        lamp.add(pole);
        const head2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.28), lampGlow);
        head2.position.y = 2.5;
        lamp.add(head2);
        lamp.position.set(p.x, deckY + 0.17, p.z);
        scene.add(lamp);
      });
    }
    // reddingsboei en hengels op het platform
    {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 6, 14), makeToonMat(0xe8441c));
      const p = toWorld(PIER_X - 6.85, PZ1 - 2.0);
      ring.position.set(p.x, deckY + 1.0, p.z);
      ring.rotation.y = lot.yaw + Math.PI / 2;
      scene.add(ring);
      [[PIER_X - 4, PZ1 - 7.8], [PIER_X + 0.5, PZ1 - 7.8], [PIER_X + 4.6, PZ1 - 7.8]].forEach(([rx, rz]) => {
        const q = toWorld(rx, rz);
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.03, 3.0, 5), woodDark);
        rod.position.set(q.x, deckY + 1.5, q.z);
        rod.rotation.set(-0.85, lot.yaw, 0, 'YXZ');
        scene.add(rod);
        const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.32, 8), blueMat);
        const b = toWorld(rx + 0.5, rz + 0.6);
        bucket.position.set(b.x, deckY + 0.33, b.z);
        scene.add(bucket);
      });
      const benchPos = toWorld(PIER_X, PZ1 - 2.0);
      createBenchAt(benchPos.x, deckY + 0.17, benchPos.z, lot.yaw + Math.PI);
    }
  }

  // ---- Bootjes ----
  const boatAt = (lx, lz, len, wid, hullHex, withCabin) => {
    const boat = new THREE.Group();
    const hull = createOutlinedMesh(new THREE.BoxGeometry(wid, 0.7, len), makeToonMat(hullHex), 0.03);
    hull.position.y = 0.15;
    boat.add(hull);
    const bow = createOutlinedMesh(new THREE.ConeGeometry(wid * 0.5, 1.2, 4), makeToonMat(hullHex), 0.02);
    bow.rotation.x = Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.scale.set(1, 1, 0.6);
    bow.position.set(0, 0.15, len / 2 + 0.5);
    boat.add(bow);
    const inside = new THREE.Mesh(new THREE.BoxGeometry(wid - 0.2, 0.05, len - 0.3), makeToonMat(0xc9a26a));
    inside.position.y = 0.45;
    boat.add(inside);
    if (withCabin) {
      const cabin = createOutlinedMesh(new THREE.BoxGeometry(wid - 0.5, 1.1, 1.8), whiteMat, 0.025);
      cabin.position.set(0, 1.0, -0.6);
      boat.add(cabin);
      const win = new THREE.Mesh(new THREE.BoxGeometry(wid - 0.48, 0.35, 1.0), makeToonMat(0x7ec4cf));
      win.position.set(0, 1.25, -0.4);
      boat.add(win);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 3.2, 6), woodDark);
      mast.position.set(0, 2.2, 0.8);
      boat.add(mast);
    } else {
      [-0.3, 0.6].forEach((oz) => {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(wid - 0.2, 0.08, 0.3), woodMat);
        seat.position.set(0, 0.55, oz);
        boat.add(seat);
      });
    }
    const p = toWorld(lx, lz);
    boat.position.set(p.x, WATER_LEVEL + 0.05, p.z);
    boat.rotation.y = lot.yaw;
    scene.add(boat);
    return boat;
  };
  boatAt(PIER_X + HW + 1.4, -70, 3.4, 1.5, 0xf4f1ea, false);     // roeibootje langs de pier
  boatAt(PIER_X - 9.8, PZ1 - 4.0, 6.5, 2.4, 0x2f6fa8, true);      // vissersbootje aan het platform
  // omgekeerd bootje en een paar boeien op het strand
  {
    const p = toWorld(-5.5, -50);
    const y = Math.max(getTerrainHeight(p.x, p.z), WATER_LEVEL + 0.2);
    const keel = createOutlinedMesh(new THREE.BoxGeometry(1.4, 0.5, 3.2), makeToonMat(0xa3263a), 0.025);
    keel.position.set(p.x, y + 0.25, p.z);
    keel.rotation.y = lot.yaw + 0.6;
    scene.add(keel);
    [[-3.0, -53, 0xe8741c], [-2.2, -54.2, 0xf4f1ea], [9.0, -51, 0xe8741c]].forEach(([bx, bz, col]) => {
      const q = toWorld(bx, bz);
      const by = Math.max(getTerrainHeight(q.x, q.z), WATER_LEVEL + 0.2);
      const buoy = createOutlinedMesh(new THREE.SphereGeometry(0.28, 8, 6), makeToonMat(col), 0.015, false);
      buoy.position.set(q.x, by + 0.26, q.z);
      scene.add(buoy);
      registerDestructible(buoy, q.x, by + 0.26, q.z, 0.35, 'small', 2, 'Buoy');
    });
  }

  // ---- Bord aan de weg ----
  const sp = toWorld(-12.5, 4.5);
  createRoadSign(sp.x, sp.z, surfaceY, lot.yaw, ['NORTH PIER', 'Fish · Boats']);
}
buildNorthPier();
