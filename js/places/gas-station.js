import * as THREE from 'three';
import { scene, createOutlinedMesh, makeToonMat, registerSeasonalMat, addOutline, addFrameOutline } from '../core/scene-setup.js';
import { ruralLots } from '../world/water-lots.js';
import { hardColliders, registerDestructible, destructibles, syncInstancedDestructible } from '../physics/demolition.js';
import { warmWindowMat, PARK_BAY_W, PARK_BAY_D, markBay, createTrashBinAt, createSmashableStreetLampAt, createHedgeRun } from './town.js';
import { box, texturedBlock } from './downtown-kit.js';
import { dressRoof, roofSeed } from './roof-kit.js';
import { tagMap } from '../core/map-tags.js';
import { plantNaturalGrove } from '../world/props.js';
import { fitText, signCanvas, signTexture } from '../core/sign-text.js';
import { declareScale } from '../core/scale.js';
import { getTerrainHeight } from '../world/terrain.js';

// =========================================================
// NORTH STAR (ontwerp M3 zonder wasstraat, compact): modern tankstation aan de North Link, recht tegenover Pinewood
// Mall, in de stijl van de oostkant van de mall (Pinewood Outfitters en de winkeltjes onder de galerij): een winkel met
// een voet van natuursteen, donkere baksteen en een bronzen pui, een galerij op cederpalen met een groen dak langs de
// pui; een luifel met een donkergroene rand op cederpalen met een stenen voet, eronder twee pompeilanden met elk twee
// pompen (acht plekken). Ijsbak, propaankooi, luchtpaal, containers achter de winkel.
// Lokaal: +z naar de weg (de as ligt op z = lot.dist), x langs de weg.
//   asfalt        x -21 .. 22, z -2,2 .. 14 (inritten: x -4,5 en x 18,5)
//   winkel        x -20 .. -6, z -15 .. -5 (4,6 m); galerij en stoep z -5 .. -2,2
//   parkeren      4 vakken x -19 .. -8,6 met de neus naar de winkel, z -2,2 .. 2,4; rijbaan z 2,4 .. 9,7 (7,3 m)
//   plantvak      x -21 .. -8,2, z 9,7 .. 14 (verhoogd, met struiken): scheidt de rijbaan van de weg
//   luifel        x -2 .. 16, z 1 .. 12 (4,8 m vrij); pompeilanden x 0 .. 6 en 8 .. 14 op z 6,5
//   prijspaal     (24,6, 10,5) in de berm naast de rechter inrit, dwars op de weg
// =========================================================
export const GAS_NAME = 'NORTH STAR';
const lot = ruralLots.find((l) => l.type === 'gas');
const SIGN_OPTS = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false };

const STORE = { x0: -20, x1: -6, z0: -15, z1: -5, h: 4.4, parapet: 0.25 };
const GALLERY = { z1: -2.4, h: 3.1 };
const CANOPY = { x0: -2, x1: 16, z0: 1, z1: 12, y: 4.8, t: 0.9 };
const ISLANDS = [[0, 6], [8, 14]];
const ISLAND_Z = 6.5;
const BAYS_X0 = -19, BAY_N = 4;
const BAY_NOSE = -2.2, BAY_BACK = BAY_NOSE + PARK_BAY_D; // 2,4
const ASPH = { x0: -21, x1: 22, z0: -2.2, z1: 14 };
const PLANTER = { x0: -21, x1: -8.2, z0: BAY_BACK + 7.3, z1: 14 };

// naam op een vlak: canvas in de verhouding van het vlak
function nameplate(text, w, h, bg, fg, stroke = true, font = {}) {
  const c = signCanvas(w, h, 2048);
  const x = c.getContext('2d');
  if (bg) {
    x.fillStyle = bg;
    x.fillRect(0, 0, c.width, c.height);
  }
  x.fillStyle = fg;
  x.strokeStyle = '#2a1810';
  x.lineWidth = Math.max(3, c.height * 0.05);
  fitText(x, text, c.width / 2, c.height / 2, c.width * 0.94, c.height * 0.8, { stroke, ...font });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: signTexture(c), transparent: !bg, ...SIGN_OPTS }));
}
// vijfpuntige ster (plat, in het xy-vlak)
function starShape(r) {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    if (i === 0) sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  sh.closePath();
  return sh;
}
function starMesh(r, mat, depth = 0.06) {
  const geo = new THREE.ExtrudeGeometry(starShape(r), { depth, bevelEnabled: false });
  return createOutlinedMesh(geo, mat, 0.02, false);
}
// plaatje van een pomp (benzine groen, diesel geel) op het prijsbord: geen cijfers
function pumpPictogram(col) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 96;
  const x = c.getContext('2d');
  x.fillStyle = '#f7ead9';
  x.fillRect(0, 0, 128, 96);
  x.strokeStyle = '#2a1810';
  x.lineWidth = 6;
  x.strokeRect(3, 3, 122, 90);
  x.fillStyle = col;
  x.fillRect(38, 18, 36, 62);
  x.strokeRect(38, 18, 36, 62);
  x.fillStyle = '#f7ead9';
  x.fillRect(45, 26, 22, 16);
  x.beginPath();
  x.moveTo(74, 32);
  x.lineTo(90, 40);
  x.lineTo(90, 66);
  x.stroke();
  return signTexture(c);
}

function buildGasStation() {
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
  const collideBox = (x0, x1, z0, z1) => {
    const w = x1 - x0, d = z1 - z0;
    const r = Math.min(w, d) / 2;
    const n = Math.max(1, Math.ceil(Math.max(w, d) / (r * 1.4)));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      if (w >= d) collide(x0 + t * w, (z0 + z1) / 2, r * 1.05);
      else collide((x0 + x1) / 2, z0 + t * d, r * 1.05);
    }
  };
  // los object (omver te rijden) op de vloer van het station
  const loose = (obj, lx, lz, rotY, r, mass, label, lift = 0) => {
    const p = toWorld(lx, lz);
    const yy = surfaceY + lift;
    obj.position.set(p.x, yy, p.z);
    obj.rotation.y = lot.yaw + rotY;
    scene.add(obj);
    registerDestructible(obj, p.x, yy, p.z, r, 'small', mass, label);
  };

  // ---- wilde bomen en struiken van het terrein halen (aan de randen komen groepjes terug) ----
  for (let i = destructibles.length - 1; i >= 0; i--) {
    const d = destructibles[i];
    if (d.kind !== 'tree' && d.kind !== 'shrub') continue;
    const dx = d.x - lot.x, dz = d.z - lot.z;
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    if (!(lx > -31 && lx < 31 && lz > -24 && lz < lot.dist)) continue;
    if (d.instRefs) {
      d.mesh.scale.setScalar(0);
      syncInstancedDestructible(d);
    } else if (d.mesh && d.mesh.parent) {
      d.mesh.parent.remove(d.mesh);
    }
    destructibles.splice(i, 1);
  }

  const STONE = 0xcdbb9c, STONE_D = 0xb5a282, BRICK = 0x7b5a48, BRONZE = 0x8a6a3a;
  const stoneMat = makeToonMat(STONE);
  const stoneDarkMat = makeToonMat(STONE_D);
  const bronzeMat = makeToonMat(BRONZE);
  const darkMat = makeToonMat(0x2f2a26);
  const steelMat = makeToonMat(0x9aa0a3);
  const whiteMat = makeToonMat(0xf6f2ea);
  const blueMat = makeToonMat(0x2c5ea8);
  const goldMat = makeToonMat(0xe0a92a);
  const yellowMat = makeToonMat(0xf2c84b);
  const lineMat = makeToonMat(0xf2ede4);
  const asphaltMat = makeToonMat(0x4a474c);
  const concreteMat = registerSeasonalMat(0xcfcac0, 0xeef3f8);
  const paveMat = registerSeasonalMat(0xd8cfc0, 0xeef4fa);
  const roofMat = registerSeasonalMat(0x4d4f52, 0xf2f6fb);
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff6c8, toneMapped: false });
  const glassMat = makeToonMat(0x7fa6b4);

  // ---- Verharding: asfalt, een betonnen plaat onder de luifel, de stoep voor de winkel ----
  const slabH = 3.2;
  const slab = (x0, x1, z0, z1, mat, top = 0, tag = 'paved') => {
    const m = tagMap(new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, slabH, z1 - z0), mat), tag);
    m.position.set((x0 + x1) / 2, top - slabH / 2, (z0 + z1) / 2);
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  slab(ASPH.x0, ASPH.x1, ASPH.z0, ASPH.z1, asphaltMat);
  slab(CANOPY.x0 + 0.4, CANOPY.x1 - 0.4, CANOPY.z0 + 0.4, CANOPY.z1 - 0.4, concreteMat, 0.012);
  // voegen in het beton (vakken van ~3 m) en een donkere rand, zodat de plaat als beton leest en niet als zand
  {
    const jointMat = makeToonMat(0x9c968c);
    const cx0 = CANOPY.x0 + 0.4, cx1 = CANOPY.x1 - 0.4, cz0 = CANOPY.z0 + 0.4, cz1 = CANOPY.z1 - 0.4;
    const nx = Math.round((cx1 - cx0) / 3), nz = Math.round((cz1 - cz0) / 3);
    for (let k = 0; k <= nx; k++) {
      const j = new THREE.Mesh(new THREE.PlaneGeometry(k % nx === 0 ? 0.22 : 0.07, cz1 - cz0), jointMat);
      j.rotation.x = -Math.PI / 2;
      j.position.set(cx0 + (k * (cx1 - cx0)) / nx, 0.02, (cz0 + cz1) / 2);
      g.add(j);
    }
    for (let k = 0; k <= nz; k++) {
      const j = new THREE.Mesh(new THREE.PlaneGeometry(cx1 - cx0, k % nz === 0 ? 0.22 : 0.07), jointMat);
      j.rotation.x = -Math.PI / 2;
      j.position.set((cx0 + cx1) / 2, 0.021, cz0 + (k * (cz1 - cz0)) / nz);
      g.add(j);
    }
  }
  // opstaande band van beton langs de randen van het asfalt naar het gras (open bij de twee inritten);
  // de achterkant grenst aan de stoep voor de winkel
  {
    const curbMat = registerSeasonalMat(0xd2cdc4, 0xeef3f8);
    const curb = (x0, x1, z0, z1) => {
      const m = createOutlinedMesh(new THREE.BoxGeometry(x1 - x0, 0.16, z1 - z0), curbMat, 0.015, false);
      m.position.set((x0 + x1) / 2, 0.08, (z0 + z1) / 2);
      g.add(m);
    };
    const DW = 3.4 + 0.6; // halve inrit (6,8 m) plus de afgeronde hoek
    const holes = [lot.drivewayLX, ...(lot.extraDrivewayLX || [])].map((x) => [x - DW, x + DW]).sort((a, b) => a[0] - b[0]);
    let x = PLANTER.x1;
    for (const [h0, h1] of holes) {
      if (h0 > x + 0.5) curb(x, h0, ASPH.z1 - 0.3, ASPH.z1);
      x = Math.max(x, h1);
    }
    if (ASPH.x1 > x + 0.5) curb(x, ASPH.x1, ASPH.z1 - 0.3, ASPH.z1);
    curb(ASPH.x0, ASPH.x0 + 0.3, ASPH.z0, PLANTER.z0);
    curb(ASPH.x1 - 0.3, ASPH.x1, ASPH.z0, ASPH.z1);
  }
  slab(STORE.x0 - 1.0, STORE.x1 + 1.0, STORE.z1, BAY_NOSE, paveMat, 0.15); // stoep onder de galerij (opstaande rand)
  slab(STORE.x0 - 1.0, STORE.x1 + 3.0, STORE.z0 - 4.0, STORE.z1, paveMat, 0.02); // rond en achter de winkel (containers)

  // ---- Parkeervakken voor de winkel (neus naar de gevel) ----
  {
    const mid = (BAY_NOSE + BAY_BACK) / 2;
    const stopMat = makeToonMat(0xcfc8be);
    for (let k = 0; k <= BAY_N; k++) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.16, PARK_BAY_D), lineMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(BAYS_X0 + k * PARK_BAY_W, 0.02, mid);
      g.add(line);
      if (k < BAY_N) {
        const stop = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.1, 0.22), stopMat);
        stop.position.set(BAYS_X0 + (k + 0.5) * PARK_BAY_W, 0.05, BAY_NOSE + 0.45);
        g.add(stop);
        markBay(stop, mid);
      }
    }
    // het eerste vak (bij de deur) voor mindervaliden
    const b = new THREE.Mesh(new THREE.PlaneGeometry(PARK_BAY_W - 0.3, PARK_BAY_D - 0.4), blueMat);
    b.rotation.x = -Math.PI / 2;
    b.position.set(BAYS_X0 + (BAY_N - 0.5) * PARK_BAY_W, 0.015, mid);
    g.add(b);
  }

  // ---- Verhoogd plantvak met struiken tussen de rijbaan en de weg ----
  {
    const P = PLANTER;
    // betonnen band rondom, gras erin
    const rim = createOutlinedMesh(new THREE.BoxGeometry(P.x1 - P.x0, 0.16, P.z1 - P.z0), registerSeasonalMat(0xd2cdc4, 0xeef3f8), 0.015, false);
    rim.position.set((P.x0 + P.x1) / 2, 0.08, (P.z0 + P.z1) / 2);
    g.add(rim);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(P.x1 - P.x0 - 0.6, 0.04, P.z1 - P.z0 - 0.6), registerSeasonalMat(0x7d9a4a, 0xf2f6fb));
    bed.position.set((P.x0 + P.x1) / 2, 0.17, (P.z0 + P.z1) / 2);
    g.add(bed);
    createHedgeRun({
      toWorld, yaw: lot.yaw, x0: P.x0 + 0.6, z0: P.z0 + 2.2, x1: P.x1 - 0.6, z1: P.z0 + 2.2,
      height: 0.8, thick: 0.9, mat: makeToonMat(0x4d6532), baseY: surfaceY + 0.12
    });
  }

  // ---- De winkel: natuursteen, donkere baksteen, bronzen pui; stenen kop met de gouden ster ----
  {
    const st = tagMap(new THREE.Group(), 'shop');
    g.add(st);
    const W = STORE.x1 - STORE.x0, D = STORE.z1 - STORE.z0;
    const cx = (STORE.x0 + STORE.x1) / 2, cz = (STORE.z0 + STORE.z1) / 2;
    const Y0 = 0.15;
    texturedBlock(st, 'stone', STONE, W, 1.1, D, cx, Y0, cz, ['front', 'back', 'left', 'right']);
    texturedBlock(st, 'brick', BRICK, W, STORE.h - 1.1, D, cx, Y0 + 1.1, cz, ['front', 'back', 'left', 'right']);
    box(st, W + 0.3, STORE.parapet, D + 0.3, stoneMat, cx, Y0 + STORE.h + STORE.parapet / 2, cz);
    box(st, W - 0.4, 0.06, D - 0.4, roofMat, cx, Y0 + STORE.h + 0.05, cz, 0.01);
    // bronzen pui over de voorgevel en om de hoek naar de luifel (etalage 2,6 m)
    const FRONT = STORE.z1 + 0.02;
    const pui = (x0, x1, z, rotY) => {
      const w = x1 - x0;
      const pane = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(w, 2.6), warmWindowMat));
      pane.position.set((x0 + x1) / 2, Y0 + 0.3 + 1.3, z);
      pane.rotation.y = rotY;
      st.add(pane);
      const n = Math.round(w / 2.1);
      for (let k = 0; k <= n; k++) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.7, 0.1), bronzeMat);
        m.position.set(x0 + (k * w) / n, Y0 + 0.3 + 1.3, z);
        st.add(m);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.12, 0.1), bronzeMat);
      rail.position.set((x0 + x1) / 2, Y0 + 0.3 + 2.05, z);
      st.add(rail);
      for (const y of [Y0 + 0.25, Y0 + 2.95]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.14, 0.14), bronzeMat);
        b.position.set((x0 + x1) / 2, y, z);
        st.add(b);
      }
    };
    pui(STORE.x0 + 1.0, STORE.x1 - 4.2, FRONT + 0.03, 0);
    // om de hoek (rechter zijgevel, naar de luifel): een stuk pui van 4 m
    {
      const side = new THREE.Group();
      side.position.set(STORE.x1 + 0.05, 0, STORE.z1 - 0.5);
      side.rotation.y = Math.PI / 2;
      st.add(side);
      const pane = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(4, 2.6), warmWindowMat));
      pane.position.set(2.0, Y0 + 1.6, 0);
      side.add(pane);
      for (let k = 0; k <= 2; k++) box(side, 0.12, 2.7, 0.1, bronzeMat, k * 2.0, Y0 + 1.6, 0.02, 0.005);
    }
    // glazen schuifdeur (2,5 x 2,4 m) in een bronzen kozijn, rechts in de gevel
    {
      const dx = STORE.x1 - 2.2;
      const door = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.5), glassMat));
      door.position.set(dx, Y0 + 1.25, FRONT + 0.03);
      st.add(door);
      box(st, 0.1, 2.55, 0.08, bronzeMat, dx, Y0 + 1.27, FRONT + 0.06, 0.004);
      box(st, 2.7, 0.14, 0.12, bronzeMat, dx, Y0 + 2.58, FRONT + 0.06, 0.004);
    }
    // NORTH STAR in lichte letters op de baksteen boven de galerij, de gouden ster ernaast
    const name = nameplate(GAS_NAME, 7.6, 0.8, null, '#f6e7c8', true, { weight: 800 });
    name.position.set(STORE.x0 + 5.4, Y0 + 3.75, FRONT + 0.06);
    st.add(name);
    const star = starMesh(0.5, goldMat, 0.05);
    star.position.set(STORE.x0 + 10.6, Y0 + 3.75, FRONT + 0.02);
    st.add(star);
    // galerij op cederpalen met een stenen voet en een groen plat dak (zoals de winkeltjes van de mall)
    {
      const GZ0 = STORE.z1, GZ1 = GALLERY.z1;
      const cedarMat = makeToonMat(0xa0663e);
      const greenMat = makeToonMat(0x2f5e3f);
      box(st, STORE.x1 - STORE.x0 + 0.4, 0.28, GZ1 - GZ0 + 0.3, greenMat, (STORE.x0 + STORE.x1) / 2, GALLERY.h + 0.14, (GZ0 + GZ1) / 2 + 0.15);
      for (let k = 0; k < 4; k++) {
        const px = STORE.x0 + 0.4 + (k * (STORE.x1 - STORE.x0 - 0.8)) / 3;
        box(st, 0.5, 0.5, 0.5, stoneMat, px, Y0 + 0.25, GZ1 - 0.1);
        const post = createOutlinedMesh(new THREE.BoxGeometry(0.3, GALLERY.h - 0.65, 0.3), cedarMat, 0.015, false);
        post.position.set(px, Y0 + 0.5 + (GALLERY.h - 0.65) / 2, GZ1 - 0.1);
        st.add(post);
        collide(px, GZ1 - 0.1, 0.3);
      }
      for (const lx of [STORE.x0 + 3, STORE.x0 + 7, STORE.x1 - 2.2]) {
        const l = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.3), lightMat);
        l.position.set(lx, GALLERY.h - 0.02, (GZ0 + GZ1) / 2);
        st.add(l);
      }
    }
    // achterkant: dienstdeur met lampje, twee hoge raampjes; linker zijgevel twee ramen (geen dode gevel)
    {
      const BZ = STORE.z0 - 0.02;
      box(st, 1.2, 2.45, 0.1, bronzeMat, STORE.x0 + 4, Y0 + 1.22, BZ - 0.02, 0.01);
      box(st, 1.0, 2.3, 0.06, makeToonMat(0x6b7178), STORE.x0 + 4, Y0 + 1.15, BZ - 0.07);
      box(st, 0.24, 0.2, 0.16, lightMat, STORE.x0 + 4, Y0 + 2.75, BZ - 0.1, 0.01);
      for (const wx of [STORE.x0 + 9, STORE.x0 + 13]) {
        const w = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.0), warmWindowMat));
        w.position.set(wx, Y0 + 2.6, BZ - 0.03);
        w.rotation.y = Math.PI;
        st.add(w);
      }
      for (const wz of [STORE.z1 - 4, STORE.z0 + 4]) {
        const w = addFrameOutline(new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.6), warmWindowMat));
        w.position.set(STORE.x0 - 0.03, Y0 + 1.9, wz);
        w.rotation.y = -Math.PI / 2;
        st.add(w);
      }
    }
    dressRoof(st, { x0: STORE.x0 + 0.6, x1: STORE.x1 - 0.6, z0: STORE.z1 - 0.4, z1: STORE.z0 + 0.6, y: Y0 + STORE.h + 0.08, kind: 'shop', seed: roofSeed('gas', 'store'), wallHex: BRICK });
    declareScale(st, { kind: 'work', door: 2.5, doorW: 2.4, window: 1.6, etalage: 2.6, ground: 4.0 });
    collideBox(STORE.x0, STORE.x1, STORE.z0, STORE.z1);
  }

  // ---- Luifel: plat dak met een donkergroene rand en NORTH STAR, lichtband en lampen eronder, cederpalen op stenen voeten ----
  {
    const cn = tagMap(new THREE.Group(), 'shop');
    g.add(cn);
    const W = CANOPY.x1 - CANOPY.x0, D = CANOPY.z1 - CANOPY.z0;
    const cx = (CANOPY.x0 + CANOPY.x1) / 2, cz = (CANOPY.z0 + CANOPY.z1) / 2;
    const Y = CANOPY.y, T = CANOPY.t;
    box(cn, W, T, D, makeToonMat(0x2f5e3f), cx, Y + T / 2, cz);
    box(cn, W - 0.3, 0.05, D - 0.3, roofMat, cx, Y + T + 0.03, cz, 0.008);
    // witte lichtband onderaan de rand, rondom
    box(cn, W + 0.04, 0.22, D + 0.04, whiteMat, cx, Y + 0.11, cz, 0.008);
    // NORTH STAR op de rand naar de weg en naar de winkel; de ster op de hoek
    for (const side of [1, -1]) {
      const n = nameplate(GAS_NAME, 8, 0.56, null, '#f6e7c8', true, { weight: 800 });
      n.position.set(cx, Y + 0.55, cz + side * (D / 2 + 0.03));
      if (side < 0) n.rotation.y = Math.PI;
      cn.add(n);
      const st = starMesh(0.36, goldMat, 0.04);
      st.position.set(side > 0 ? CANOPY.x1 - 1.2 : CANOPY.x0 + 1.2, Y + 0.55, cz + side * (D / 2 + 0.01));
      if (side < 0) st.rotation.y = Math.PI;
      cn.add(st);
    }
    // lampen in het plafond
    for (let lx = CANOPY.x0 + 2; lx < CANOPY.x1 - 1; lx += 3.4) {
      for (const lz of [CANOPY.z0 + 2.4, cz, CANOPY.z1 - 2.4]) {
        const l = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.04, 0.5), lightMat);
        l.position.set(lx, Y - 0.02, lz);
        cn.add(l);
      }
    }
    // twee zware cederpalen op een stenen voet, midden op de pompeilanden (de rijstroken blijven vrij)
    const cedarMat = makeToonMat(0xa0663e);
    for (const [x0, x1] of ISLANDS) {
      const px = (x0 + x1) / 2;
      texturedBlock(cn, 'stone', STONE, 0.8, 1.0, 0.8, px, 0.2, ISLAND_Z, ['front', 'back', 'left', 'right']);
      const post = createOutlinedMesh(new THREE.BoxGeometry(0.5, Y - 1.2, 0.5), cedarMat, 0.02, false);
      post.position.set(px, 1.2 + (Y - 1.2) / 2, ISLAND_Z);
      cn.add(post);
      collide(px, ISLAND_Z, 0.5);
    }
  }

  // ---- Pompeilanden: betonnen eilandje, twee pompen, aanrijpaaltjes, ruitenwisserstandaard ----
  {
    const pumpBody = new THREE.BoxGeometry(1.2, 1.75, 0.62);
    const screenMat = makeToonMat(0x2a3238);
    const hoseMat = makeToonMat(0x1f1f1f);
    for (const [x0, x1] of ISLANDS) {
      const ix = (x0 + x1) / 2;
      const isl = createOutlinedMesh(new THREE.BoxGeometry(x1 - x0, 0.2, 1.3), concreteMat, 0.02, false);
      isl.position.set(ix, 0.1, ISLAND_Z);
      g.add(isl);
      for (const px of [ix - 1.75, ix + 1.75]) {
        const pump = createOutlinedMesh(pumpBody, whiteMat, 0.025, false);
        pump.position.set(px, 0.2 + 0.875, ISLAND_Z);
        g.add(pump);
        box(g, 1.24, 0.26, 0.66, blueMat, px, 0.2 + 1.75 + 0.13, ISLAND_Z);
        for (const side of [1, -1]) {
          const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.42), screenMat);
          scr.position.set(px, 1.45, ISLAND_Z + side * 0.32);
          if (side < 0) scr.rotation.y = Math.PI;
          g.add(scr);
          const st = starMesh(0.08, goldMat, 0.02);
          st.position.set(px, 2.08, ISLAND_Z + side * 0.335);
          if (side < 0) st.rotation.y = Math.PI;
          g.add(st);
          // pistool in de houder en de slang
          box(g, 0.12, 0.3, 0.1, hoseMat, px + 0.45, 1.0, ISLAND_Z + side * 0.38, 0.006);
          const hose = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.025, 5, 10, Math.PI), hoseMat);
          hose.position.set(px + 0.45, 0.82, ISLAND_Z + side * 0.4);
          hose.rotation.z = Math.PI;
          g.add(hose);
        }
        collide(px, ISLAND_Z, 0.8);
      }
      // gele aanrijpaaltjes op de punten van het eiland (vast)
      for (const bx of [x0 + 0.3, x1 - 0.3]) {
        const b = createOutlinedMesh(new THREE.CylinderGeometry(0.12, 0.12, 1.0, 10), yellowMat, 0.015, false);
        b.position.set(bx, 0.2 + 0.5, ISLAND_Z);
        g.add(b);
        collide(bx, ISLAND_Z, 0.25);
      }
      // ruitenwisserstandaard met emmer en papier (omver te rijden)
      const sq = new THREE.Group();
      const pole = createOutlinedMesh(new THREE.CylinderGeometry(0.035, 0.035, 0.85, 6), steelMat, 0.008, false);
      pole.position.y = 0.43;
      sq.add(pole);
      const bucket = createOutlinedMesh(new THREE.CylinderGeometry(0.2, 0.16, 0.32, 10), blueMat, 0.012, false);
      bucket.position.y = 0.95;
      sq.add(bucket);
      const roll = createOutlinedMesh(new THREE.BoxGeometry(0.28, 0.3, 0.12), whiteMat, 0.01, false);
      roll.position.set(0, 0.6, 0.1);
      sq.add(roll);
      loose(sq, ix + 0.7, ISLAND_Z, 0, 0.3, 3, 'Squeegee stand', 0.2);
    }
  }

  // ---- Ijsbak en propaankooi aan de gevel, prullenbakken, luchtpaal ----
  {
    const ice = new THREE.Group();
    const body = createOutlinedMesh(new THREE.BoxGeometry(2.0, 1.3, 0.8), whiteMat, 0.02, false);
    body.position.y = 0.65;
    ice.add(body);
    const band = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.18, 0.82), blueMat);
    band.position.y = 1.2;
    ice.add(band);
    const label = nameplate('ICE', 1.1, 0.5, null, '#2c5ea8', false, { weight: 800 });
    label.position.set(0, 0.6, 0.41);
    ice.add(label);
    loose(ice, STORE.x0 + 2.2, STORE.z1 + 0.8, 0, 1.0, 18, 'Ice chest', 0.15);

    const cage = new THREE.Group();
    const frame = createOutlinedMesh(new THREE.BoxGeometry(1.6, 1.6, 0.8), new THREE.MeshBasicMaterial({ color: 0x9aa0a3, wireframe: true }), 0.01, false);
    frame.position.y = 0.8;
    cage.add(frame);
    box(cage, 1.64, 0.06, 0.84, steelMat, 0, 1.62, 0);
    for (const tx of [-0.4, 0, 0.4]) {
      const tank = createOutlinedMesh(new THREE.CylinderGeometry(0.15, 0.15, 0.6, 10), whiteMat, 0.01, false);
      tank.position.set(tx, 0.32, 0);
      cage.add(tank);
    }
    loose(cage, STORE.x1 + 1.3, STORE.z1 - 2.6, Math.PI / 2, 0.9, 16, 'Propane cage', 0.02);

    for (const [bx, bz] of [[STORE.x1 - 6.4, STORE.z1 + 1.0], [CANOPY.x0 - 0.6, ASPH.z0 + 0.6], [CANOPY.x1 + 0.6, ASPH.z0 + 0.6]]) {
      const p = toWorld(bx, bz);
      createTrashBinAt(p.x, surfaceY + (bz > STORE.z1 && bz < BAY_NOSE ? 0.15 : 0), p.z);
    }

    // lucht- en stofzuigerpaal (rood) naast de luifel
    const air = new THREE.Group();
    const post = createOutlinedMesh(new THREE.BoxGeometry(0.6, 1.5, 0.45), makeToonMat(0xc8202a), 0.02, false);
    post.position.y = 0.75;
    air.add(post);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.36), makeToonMat(0xf7ead9));
    face.position.set(0, 1.1, 0.23);
    air.add(face);
    const hose = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 5, 10), makeToonMat(0x1f1f1f));
    hose.position.set(0.32, 0.6, 0);
    hose.rotation.y = Math.PI / 2;
    air.add(hose);
    loose(air, 7, ASPH.z0 + 0.6, 0, 0.5, 12, 'Air pump');
  }

  // ---- Containers achter de winkel (omver te duwen) ----
  {
    const dumpsterMat = makeToonMat(0x3f6e4a);
    const lidMat = makeToonMat(0x2f3638);
    [STORE.x1 - 4.5, STORE.x1 - 2.0].forEach((lx, i) => {
      const bin = new THREE.Group();
      const body = createOutlinedMesh(new THREE.BoxGeometry(1.9, 1.15, 1.15), dumpsterMat, 0.02, false);
      body.position.y = 0.2 + 0.58;
      bin.add(body);
      const lid = createOutlinedMesh(new THREE.BoxGeometry(1.95, 0.08, 1.25), lidMat, 0.012, false);
      lid.position.set(0, 1.4, 0.05);
      lid.rotation.x = 0.12;
      bin.add(lid);
      loose(bin, lx, STORE.z0 - 1.8, Math.PI + (i ? 0.06 : -0.05), 1.0, 40, 'Dumpster', 0.02);
    });
  }

  // ---- Prijspaal aan de weg in de stijl van de luifel: stenen voet, cederpaal, groen paneel met de ster en plaatjes van benzine en diesel (geen cijfers) ----
  {
    // dwars op de weg in de berm naast de rechter inrit (aan beide kanten te lezen), rand ruim 1,5 m van het asfalt
    const PX = 24.6, PZ = 10.5;
    const pg = new THREE.Group();
    pg.position.set(PX, getTerrainHeight(toWorld(PX, PZ).x, toWorld(PX, PZ).z) - surfaceY - 0.1, PZ);
    pg.rotation.y = Math.PI / 2;
    g.add(pg);
    texturedBlock(pg, 'stone', STONE, 2.6, 1.4, 1.0, 0, 0, 0, ['front', 'back', 'left', 'right']);
    box(pg, 0.6, 2.3, 0.5, makeToonMat(0xa0663e), 0, 1.4 + 1.15, 0);
    box(pg, 4.0, 3.4, 0.5, makeToonMat(0x2f5e3f), 0, 3.6 + 1.7, 0);
    box(pg, 4.2, 0.2, 0.62, makeToonMat(0xa0663e), 0, 7.1, 0);
    for (const side of [1, -1]) {
      const z = side * 0.27;
      const rot = side > 0 ? 0 : Math.PI;
      const star = starMesh(0.52, goldMat, 0.04);
      star.position.set(0, 6.25, z);
      star.rotation.y = rot;
      pg.add(star);
      const n = nameplate(GAS_NAME, 3.4, 0.5, null, '#f6e7c8', true, { weight: 800 });
      n.position.set(0, 5.35, z + side * 0.01);
      n.rotation.y = rot;
      pg.add(n);
      [['#6cc04a', -0.9], ['#f2c84b', 0.9]].forEach(([col, ox]) => {
        const pic = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.1), new THREE.MeshBasicMaterial({ map: pumpPictogram(col), ...SIGN_OPTS }));
        pic.position.set(side * ox, 4.3, z + side * 0.01);
        pic.rotation.y = rot;
        pg.add(pic);
      });
    }
    collide(PX, PZ, 1.4);
  }

  // ---- Parkeerlampen langs de randen ----
  for (const [lx, lz, y] of [[ASPH.x0 + 0.6, ASPH.z0 + 0.8, 0], [ASPH.x1 - 0.6, ASPH.z0 + 0.8, 0], [-16, PLANTER.z1 - 1.2, 0.18]]) {
    const p = toWorld(lx, lz);
    createSmashableStreetLampAt(p.x, surfaceY + y, p.z);
  }

  // ---- Bomen en struiken in groepjes rondom (de mall-stijl), het bos komt dicht op de achterrand ----
  plantNaturalGrove({
    toWorld,
    clusters: [[-25, 4, 3, 3], [26, 0, 3, 3], [6, -8, 5, 4], [16, -12, 5, 4], [-24.5, -12, 4, 3], [-12, -21, 6, 5], [6, -20, 6, 5], [-25, 15.5, 2.5, 2]],
    allowed: (lx, lz) => !(lx > ASPH.x0 - 1.5 && lx < ASPH.x1 + 1.5 && lz > ASPH.z0 - 1.5 && lz < ASPH.z1 + 1.5)
      && !(lx > STORE.x0 - 2 && lx < STORE.x1 + 4 && lz > STORE.z0 - 5 && lz < STORE.z1 + 1)
      && !(lx > 22.5 && lx < 27 && lz > 7 && lz < 14.5)
  });
}
buildGasStation();
