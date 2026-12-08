// =========================================================
// DAKEN IN DOWNTOWN (gekozen C, "rijk aangekleed"): wat er in het echt op een plat dak in een Amerikaans stadje staat.
// Eén functie voor alle panden: dressRoof(g, { x0, x1, z0, z1, y, kind, seed }) zet in het dakvlak (lokale coördinaten
// van het pand: gevel naar +z, z0 = voorkant van het vrije dakvlak, z1 = achterkant, z1 < z0) passende voorwerpen:
//   old     oude baksteen: schoorsteen achterin, airco-kasten, ontluchtingspijpjes, dakluik, soms kanaal of antenne
//   wood    houten pand: airco, pijpjes, dakluik, zonnepanelen of een schotel
//   new     nieuw pand / kantoor: airco-kasten met een kanaal, dakluik, zonnepanelen
//   hotel   liftopbouw, drie grote airco-kasten, kanaal, zonnepanelen, antenne
//   bank    twee grote airco-kasten, kanaal, dakluik, pijpjes
//   home    rijtjeshuis met plat dak: schoorstenen op de scheidsmuren, schotel of zonnepanelen
//   mansard alleen een schoorsteen (en soms een schotel) op het platte bovenstuk
//   gable   puntgevel: een schoorsteen die achter uit de nok steekt
//   terrace dakterras (vlonder, plantenbakken, parasol) voorin, airco achterin (PINEWOOD BOOKS)
// Buiten Downtown (zelfde functie, eigen soorten per functie):
//   market  supermarkt: rij grote airco-units over het midden, koelinstallatie achterin, afzuigkappen, dakluik
//   mallside strook naast de lichtstraat van de mall: kleine airco-units en een pijpje
//   shop    winkeltje: kleine airco, pijpjes; kitchen: true ook een ronde afzuigkap van de keuken (diner, bakkerij)
//   office  kantoorvleugel: grote airco-units met kanaal, dakluik;   radio  schotel en sprietantennes (sheriff)
//   cells   cellenvleugel: airco, ontluchting, dakluik;               garage afzuigventilator (sally port)
//   school  oude school: schoorsteen van de stookkelder, airco, pijpjes, dakluik;   gym  grote afzuigkappen, airco
//   kitchen keuken van een fastfoodzaak: grote afzuigkap met kanaal, luchttoevoerkast, airco (Pine Burger)
//   kiosk   kleine airco en een pijpje (Pine Coffee)
//   motel   ontluchting van de badkamers per paar kamers, een paar schotels;   laundry  drogerafvoer en boilerpijp
// frontGap (standaard 1,5 m) houdt de voorkant vrij; een rand die tegen een ander pand ligt kan 0,3 krijgen.
// Elk pand een eigen indeling door het vaste getal seed (roofSeed); voorin blijft 1,5 m vrij (achter de borstwering
// valt het van de stoep weg, de volgcamera ziet het wel). Alles omlijnd naar maat (box/cyl uit downtown-kit).
// =========================================================
import * as THREE from 'three';
import { createOutlinedMesh, makeToonMat } from '../core/scene-setup.js';
import { box, cyl, ironMat, creamMat } from './downtown-kit.js';

const aircoMat = makeToonMat(0xc9cfd2);
const fanMat = makeToonMat(0x8f979b);
const pipeMat = makeToonMat(0x9aa3a8);
const ductMat = makeToonMat(0xb7bfc3);
const hatchMat = makeToonMat(0x8e7f6c);
const potMat = makeToonMat(0xb86a44);
const solarMat = makeToonMat(0x3d5f86);
const alumMat = makeToonMat(0xc3c8cc);
const dishMat = makeToonMat(0xeeeae2);
const deckMat = makeToonMat(0xb08a5e);
const planterMat = makeToonMat(0x8a5a36);
const plantMat = makeToonMat(0x5e9a4c);
const parasolMat = makeToonMat(0x3f7a52);
const plantGeo = new THREE.IcosahedronGeometry(0.3, 0);
const brickMats = new Map();
const brickMat = (hex) => {
  if (!brickMats.has(hex)) brickMats.set(hex, makeToonMat(hex));
  return brickMats.get(hex);
};

// vast getal uit de kenmerken van een pand (zelfde pand, zelfde dak)
export function roofSeed(...vals) {
  let h = 2166136261;
  for (const ch of vals.join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}
function rng(seed) {
  let a = seed || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- de voorwerpen (x, z = midden van de voet, y = dakvlak) ----------
function airco(g, x, y, z, big) {
  const [w, d, h] = big ? [2.0, 1.5, 1.1] : [1.3, 1.0, 0.85];
  box(g, w, h, d, aircoMat, x, y + h / 2, z);
  cyl(g, w * 0.28, w * 0.28, 0.06, 12, fanMat, x, y + h + 0.03, z);
  return [w, d];
}
function vent(g, x, y, z) {
  const h = 0.7;
  cyl(g, 0.1, 0.1, h, 8, pipeMat, x, y + h / 2, z);
  cyl(g, 0.2, 0.2, 0.1, 8, pipeMat, x, y + h + 0.05, z);
  return [0.4, 0.4];
}
function hatch(g, x, y, z) {
  box(g, 1.0, 0.4, 1.0, hatchMat, x, y + 0.2, z);
  box(g, 1.1, 0.08, 1.1, aircoMat, x, y + 0.44, z);
  return [1.1, 1.1];
}
function chimney(g, x, y, z, hex, h = 1.5, base = 0) {
  box(g, 0.75, h + base, 0.6, brickMat(hex), x, y - base + (h + base) / 2, z);
  box(g, 0.9, 0.14, 0.75, creamMat, x, y + h + 0.07, z);
  [-0.17, 0.17].forEach((dx) => cyl(g, 0.08, 0.09, 0.3, 8, potMat, x + dx, y + h + 0.29, z));
  return [0.9, 0.75];
}
function duct(g, x, y, z, L, alongX) {
  box(g, alongX ? L : 0.45, 0.45, alongX ? 0.45 : L, ductMat, x, y + 0.45, z);
  [-1, 1].forEach((s) => box(g, 0.08, 0.25, 0.08, ironMat, x + (alongX ? s * L * 0.35 : 0), y + 0.12, z + (alongX ? 0 : s * L * 0.35)));
  return alongX ? [L, 0.5] : [0.5, L];
}
function solar(g, x, y, z, n) {
  // een rij panelen op een schuin rek, schuin naar de straat (de zon staat boven het meer)
  const W = 1.05;
  const span = n * (W + 0.1);
  for (let k = 0; k < n; k++) {
    const px = x - span / 2 + (W + 0.1) * (k + 0.5);
    const p = box(g, W, 0.06, 1.6, solarMat, px, y + 0.55, z);
    p.rotation.x = 0.45;
    box(g, 0.06, 0.6, 0.06, alumMat, px, y + 0.3, z - 0.55);
  }
  return [span, 1.6];
}
function dish(g, x, y, z) {
  box(g, 0.06, 0.7, 0.06, ironMat, x, y + 0.35, z);
  const m = cyl(g, 0.45, 0.12, 0.18, 12, dishMat, x, y + 0.8, z + 0.05);
  m.rotation.x = 1.0;
  return [0.9, 0.9];
}
function antenna(g, x, y, z) {
  box(g, 0.06, 2.4, 0.06, ironMat, x, y + 1.2, z);
  [[1.7, 0.8], [2.1, 0.55]].forEach(([h, L]) => box(g, L, 0.04, 0.04, ironMat, x, y + h, z));
  return [0.8, 0.4];
}
function liftHouse(g, x, y, z, hex) {
  box(g, 2.6, 2.4, 2.4, brickMat(hex), x, y + 1.2, z);
  box(g, 2.8, 0.2, 2.6, creamMat, x, y + 2.5, z);
  box(g, 0.9, 2.0, 0.06, hatchMat, x, y + 1.0, z + 1.21); // deur naar het dak
  return [2.8, 2.6];
}
function planter(g, x, y, z, L) {
  box(g, L, 0.45, 0.55, planterMat, x, y + 0.225, z);
  const n = Math.max(2, Math.round(L / 0.55));
  for (let k = 0; k < n; k++) {
    const s = createOutlinedMesh(plantGeo, plantMat, 0.015, false);
    s.position.set(x - L / 2 + (L * (k + 0.5)) / n, y + 0.6, z);
    g.add(s);
  }
}
function parasol(g, x, y, z) {
  box(g, 0.06, 2.2, 0.06, ironMat, x, y + 1.1, z);
  cyl(g, 0.05, 1.3, 0.45, 10, parasolMat, x, y + 2.25, z);
}

// ronde afzuigkap ("paddenstoel") op een opstand: keuken, gymzaal, garage
export function exhaustFan(g, x, y, z, big = false) {
  const k = big ? 1.4 : 1;
  box(g, 0.9 * k, 0.3, 0.9 * k, aircoMat, x, y + 0.15, z);
  cyl(g, 0.22 * k, 0.22 * k, 0.3, 10, pipeMat, x, y + 0.45, z);
  cyl(g, 0.18 * k, 0.55 * k, 0.32 * k, 12, aircoMat, x, y + 0.6 + 0.16 * k, z);
  return [1.1 * k, 1.1 * k];
}
// koelinstallatie van een supermarkt: een lang laag blok met ventilatoren erop
function condenser(g, x, y, z, L) {
  box(g, L, 1.0, 1.7, aircoMat, x, y + 0.5, z);
  const n = Math.max(2, Math.floor(L / 1.6));
  for (let k = 0; k < n; k++) cyl(g, 0.55, 0.55, 0.06, 12, fanMat, x - L / 2 + (L * (k + 0.5)) / n, y + 1.03, z);
  return [L, 1.7];
}
// luchttoevoerkast van een keuken: kast met een schuine kap ervoor
function makeUpAir(g, x, y, z) {
  box(g, 1.6, 1.1, 1.2, aircoMat, x, y + 0.55, z);
  const hood = box(g, 0.5, 0.7, 1.1, ductMat, x + 1.0, y + 0.75, z);
  hood.rotation.z = -0.35;
  return [2.4, 1.3];
}
// hoge pijp met kap (boiler, droger)
function flue(g, x, y, z) {
  cyl(g, 0.14, 0.14, 1.4, 8, pipeMat, x, y + 0.7, z);
  cyl(g, 0.26, 0.26, 0.12, 8, pipeMat, x, y + 1.46, z);
  return [0.5, 0.5];
}

// ---------- plaatsen zonder overlap ----------
export function dressRoof(g, { x0, x1, z0, z1, y, kind, seed = 1, wallHex = 0x9a4a33, frontGap = 1.5, kitchen = false }) {
  const R = rng(seed);
  const taken = [];
  const free = (cx, cz, w, d) => cx - w / 2 >= x0 && cx + w / 2 <= x1 && cz + d / 2 <= z0 - frontGap && cz - d / 2 >= z1
    && taken.every((t) => Math.abs(cx - t[0]) > (w + t[2]) / 2 + 0.35 || Math.abs(cz - t[1]) > (d + t[3]) / 2 + 0.35);
  // probeer een plek; achterin vaker dan voorin (back = 0..1 hoe ver naar achteren de zoekstrook begint)
  const place = (w, d, build, back = 0.35) => {
    for (let k = 0; k < 24; k++) {
      const cx = x0 + w / 2 + R() * Math.max(0, x1 - x0 - w);
      const zb = z0 - frontGap - (z0 - frontGap - z1) * back;
      const cz = z1 + d / 2 + R() * Math.max(0, zb - z1 - d);
      if (free(cx, cz, w, d)) {
        build(cx, cz);
        taken.push([cx, cz, w, d]);
        return true;
      }
    }
    return false;
  };
  const W = x1 - x0;
  const chimHex = wallHex;

  // vaste plek (als hij vrij is)
  const put = (cx, cz, w, d, build) => {
    if (!free(cx, cz, w, d)) return false;
    build(cx, cz);
    taken.push([cx, cz, w, d]);
    return true;
  };
  const xm = (x0 + x1) / 2;
  const zm = (z0 - frontGap + z1) / 2;
  if (kind === 'market') {
    // rij grote airco-units over het midden, koelinstallatie langs de achterrand
    const n = Math.max(2, Math.min(5, Math.floor((W - 2) / 3.4)));
    for (let k = 0; k < n; k++) put(x0 + (W * (k + 0.5)) / n, zm + 1.2, 2.0, 1.5, (cx, cz) => airco(g, cx, y, cz, true));
    const L = Math.min(8, W * 0.45);
    put(xm + (R() - 0.5) * (W - L - 2) * 0.6, z1 + 1.3, L, 1.7, (cx, cz) => condenser(g, cx, y, cz, L));
    for (let k = 0; k < 2; k++) place(1.1, 1.1, (cx, cz) => exhaustFan(g, cx, y, cz));
    place(1.1, 1.1, (cx, cz) => hatch(g, cx, y, cz));
    for (let k = 0; k < 2; k++) place(0.4, 0.4, (cx, cz) => vent(g, cx, y, cz));
    return;
  }
  if (kind === 'mallside') {
    const D = z0 - frontGap - z1;
    [0.3, 0.7].forEach((t) => put(xm, z1 + D * t, 1.0, 1.3, (cx, cz) => { const m = new THREE.Group(); airco(m, 0, 0, 0, false); m.rotation.y = Math.PI / 2; m.position.set(cx, y, cz); g.add(m); }));
    place(0.4, 0.4, (cx, cz) => vent(g, cx, y, cz));
    return;
  }
  if (kind === 'shop') {
    place(1.3, 1.0, (cx, cz) => airco(g, cx, y, cz, false));
    if (kitchen) {
      put(xm + (R() - 0.5) * (W - 1.4) * 0.5, z1 + 0.9, 1.1, 1.1, (cx, cz) => exhaustFan(g, cx, y, cz));
      place(0.5, 0.5, (cx, cz) => flue(g, cx, y, cz));
    }
    for (let k = 0; k < 2; k++) place(0.4, 0.4, (cx, cz) => vent(g, cx, y, cz));
    return;
  }
  if (kind === 'office') {
    for (let k = 0; k < (W > 7 ? 3 : 2); k++) place(2.0, 1.5, (cx, cz) => airco(g, cx, y, cz, true));
    place(Math.min(3, W * 0.4), 0.5, (cx, cz) => duct(g, cx, y, cz, Math.min(3, W * 0.4), true));
    place(1.1, 1.1, (cx, cz) => hatch(g, cx, y, cz));
    place(0.4, 0.4, (cx, cz) => vent(g, cx, y, cz));
    return;
  }
  if (kind === 'radio') {
    place(0.9, 0.9, (cx, cz) => dish(g, cx, y, cz));
    for (let k = 0; k < 2; k++) place(0.8, 0.4, (cx, cz) => antenna(g, cx, y, cz));
    place(1.3, 1.0, (cx, cz) => airco(g, cx, y, cz, false));
    return;
  }
  if (kind === 'cells') {
    place(2.0, 1.5, (cx, cz) => airco(g, cx, y, cz, true));
    for (let k = 0; k < 3; k++) place(0.4, 0.4, (cx, cz) => vent(g, cx, y, cz));
    place(1.1, 1.1, (cx, cz) => hatch(g, cx, y, cz));
    return;
  }
  if (kind === 'garage') {
    put(xm, zm, 1.1, 1.1, (cx, cz) => exhaustFan(g, cx, y, cz));
    place(0.4, 0.4, (cx, cz) => vent(g, cx, y, cz));
    return;
  }
  if (kind === 'school') {
    // de schoorsteen van de oude stookkelder midden achterin, airco-units verspreid
    put(xm + 2.5, z1 + 0.6, 0.9, 0.75, (cx, cz) => chimney(g, cx, y, cz, chimHex, 2.4));
    for (let k = 0; k < 3; k++) place(1.3, 1.0, (cx, cz) => airco(g, cx, y, cz, false));
    for (let k = 0; k < 3; k++) place(0.4, 0.4, (cx, cz) => vent(g, cx, y, cz));
    place(1.1, 1.1, (cx, cz) => hatch(g, cx, y, cz));
    return;
  }
  if (kind === 'gym') {
    const D = z0 - frontGap - z1;
    [0.3, 0.7].forEach((t) => put(xm, z1 + D * t, 1.6, 1.6, (cx, cz) => exhaustFan(g, cx, y, cz, true)));
    place(2.0, 1.5, (cx, cz) => airco(g, cx, y, cz, true));
    return;
  }
  if (kind === 'kitchen') {
    // grote afzuigkap boven de grill met een kanaal ernaartoe, luchttoevoer en airco
    put(x0 + 1.0, z1 + 1.0, 1.6, 1.6, (cx, cz) => exhaustFan(g, cx, y, cz, true));
    put(x0 + 1.0, z1 + 2.9, 0.5, 1.4, (cx, cz) => duct(g, cx, y, cz, 1.4, false));
    put(x1 - 1.3, z1 + 1.0, 2.4, 1.3, (cx, cz) => makeUpAir(g, cx - 0.4, y, cz));
    place(1.3, 1.0, (cx, cz) => airco(g, cx, y, cz, false));
    place(0.4, 0.4, (cx, cz) => vent(g, cx, y, cz));
    return;
  }
  if (kind === 'kiosk') {
    put(xm + (R() - 0.5) * 1.5, z1 + 1.0, 1.3, 1.0, (cx, cz) => airco(g, cx, y, cz, false));
    place(0.4, 0.4, (cx, cz) => vent(g, cx, y, cz));
    return;
  }
  if (kind === 'motel') {
    // ontluchting van de badkamers (achterin, per ~2 kamers) en een paar schotels
    const alongX = W >= z0 - z1;
    const L = alongX ? W : z0 - z1;
    const n = Math.max(2, Math.round(L / 6.5));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      if (alongX) put(x0 + W * t, z1 + 1.0, 0.4, 0.4, (cx, cz) => vent(g, cx, y, cz));
      else put(x0 + 1.0, z1 + (z0 - z1) * t, 0.4, 0.4, (cx, cz) => vent(g, cx, y, cz));
    }
    for (let k = 0; k < 2; k++) place(0.9, 0.9, (cx, cz) => dish(g, cx, y, cz));
    return;
  }
  if (kind === 'laundry') {
    put(xm - 1.2, z1 + 1.2, 0.5, 0.5, (cx, cz) => flue(g, cx, y, cz));
    for (let k = 0; k < 3; k++) put(xm + 0.6 + k * 0.8, z1 + 1.0, 0.4, 0.4, (cx, cz) => vent(g, cx, y, cz));
    place(1.3, 1.0, (cx, cz) => airco(g, cx, y, cz, false));
    return;
  }
  if (kind === 'gable') {
    // puntgevel: de schoorsteen steekt achter uit de nok (y = nokhoogte, de voet loopt het dak in)
    if (R() < 0.8) chimney(g, (x0 + x1) / 2, y, z1 + 1.0, chimHex, 0.9, 1.0);
    return;
  }
  if (kind === 'mansard') {
    place(0.9, 0.75, (cx, cz) => chimney(g, cx, y, cz, chimHex, 1.1), 0.6);
    if (R() < 0.4) place(0.9, 0.9, (cx, cz) => dish(g, cx, y, cz));
    return;
  }
  if (kind === 'home') {
    // schoorstenen op de scheidsmuren (de rand van het pand), een schotel of zonnepanelen
    const zc = (z0 + z1) / 2 - 0.5;
    [x0 + 0.4, x1 - 0.4].forEach((cx, i) => { if (i === 0 || R() < 0.6) { chimney(g, cx, y, zc, chimHex, 1.3); taken.push([cx, zc, 0.9, 0.75]); } });
    if (R() < 0.45) place(0.9, 0.9, (cx, cz) => dish(g, cx, y, cz));
    if (R() < 0.45 && W > 4.5) place(3 * 1.15, 1.6, (cx, cz) => solar(g, cx, y, cz, 3), 0.5);
    place(0.4, 0.4, (cx, cz) => vent(g, cx, y, cz));
    return;
  }
  if (kind === 'terrace') {
    // dakterras voorin: vlonder, plantenbakken langs de rand, een parasol; achterin airco en dakluik
    const tz0 = z0 - 0.6;
    const tz1 = Math.max(z1 + 3.5, tz0 - 5.0);
    box(g, W - 0.6, 0.1, tz0 - tz1, deckMat, (x0 + x1) / 2, y + 0.05, (tz0 + tz1) / 2);
    planter(g, x0 + 0.3 + (W * 0.4) / 2, y + 0.1, tz0 - 0.4, W * 0.4);
    planter(g, x1 - 0.3 - (W * 0.4) / 2, y + 0.1, tz0 - 0.4, W * 0.4);
    parasol(g, (x0 + x1) / 2, y + 0.1, (tz0 + tz1) / 2);
    taken.push([(x0 + x1) / 2, (tz0 + tz1) / 2 + 1.5, W, tz0 - tz1 + 3]);
    place(1.3, 1.0, (cx, cz) => airco(g, cx, y, cz, false), 0.9);
    place(1.1, 1.1, (cx, cz) => hatch(g, cx, y, cz), 0.9);
    return;
  }
  if (kind === 'hotel') {
    place(2.8, 2.6, (cx, cz) => liftHouse(g, cx, y, cz, wallHex), 0.5);
    for (let k = 0; k < 3; k++) place(2.0, 1.5, (cx, cz) => airco(g, cx, y, cz, true));
    place(Math.min(4, W * 0.3), 0.5, (cx, cz) => duct(g, cx, y, cz, Math.min(4, W * 0.3), true));
    place(4 * 1.15, 1.6, (cx, cz) => solar(g, cx, y, cz, 4), 0.6);
    place(0.8, 0.4, (cx, cz) => antenna(g, cx, y, cz));
    for (let k = 0; k < 2; k++) place(0.4, 0.4, (cx, cz) => vent(g, cx, y, cz));
    return;
  }
  if (kind === 'bank') {
    for (let k = 0; k < 2; k++) place(2.0, 1.5, (cx, cz) => airco(g, cx, y, cz, true));
    place(Math.min(3, W * 0.3), 0.5, (cx, cz) => duct(g, cx, y, cz, Math.min(3, W * 0.3), true));
    place(1.1, 1.1, (cx, cz) => hatch(g, cx, y, cz));
    for (let k = 0; k < 2; k++) place(0.4, 0.4, (cx, cz) => vent(g, cx, y, cz));
    return;
  }
  // winkels en kantoren: old, wood, new
  if (kind === 'old' && R() < 0.75) {
    const cx = R() < 0.5 ? x0 + 0.45 : x1 - 0.45; // tegen de scheidsmuur, achterin
    chimney(g, cx, y, z1 + 0.6, chimHex, 1.6);
    taken.push([cx, z1 + 0.6, 0.9, 0.75]);
  }
  const nAir = kind === 'new' ? 2 : (W > 8 ? 2 : 1);
  for (let k = 0; k < nAir; k++) place(1.3, 1.0, (cx, cz) => airco(g, cx, y, cz, false));
  if (kind === 'new' || R() < 0.5) place(2.2, 0.5, (cx, cz) => duct(g, cx, y, cz, 2.2, true));
  place(1.1, 1.1, (cx, cz) => hatch(g, cx, y, cz));
  const nVent = 1 + Math.floor(R() * 3);
  for (let k = 0; k < nVent; k++) place(0.4, 0.4, (cx, cz) => vent(g, cx, y, cz), 0.1);
  const extra = R();
  if (kind === 'new' || (kind === 'wood' && extra < 0.6) || (kind === 'old' && extra < 0.3)) {
    const n = Math.max(2, Math.min(4, Math.floor((W - 1) / 1.15)));
    place(n * 1.15, 1.6, (cx, cz) => solar(g, cx, y, cz, n), 0.5);
  }
  if (kind === 'wood' && R() < 0.4) place(0.9, 0.9, (cx, cz) => dish(g, cx, y, cz));
  if (kind === 'old' && R() < 0.4) place(0.8, 0.4, (cx, cz) => antenna(g, cx, y, cz));
}
