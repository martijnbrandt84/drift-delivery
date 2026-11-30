// Headless omgeving voor tests en audits: laadt het echte spel (js/) zonder browser.
// - nep-DOM, nep-canvas en een nep-renderer (zie __PINEWOOD_HEADLESS__ in core/scene-setup.js)
// - beelden zelf afspelen met een vaste klok: step(n) = n beelden van 1/60 s
// - mod('naam') laadt js/**/naam.js, waar het bestand ook staat
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

import { register } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url));
export const JS_DIR = path.resolve(here, '..', 'js');

// 'three' en 'three/addons/...' (in de browser via de importmap) hier uit tools/node_modules halen
const threeDir = path.join(here, 'node_modules', 'three');
const hook = `
const map = ${JSON.stringify({ three: pathToFileURL(path.join(threeDir, 'build', 'three.module.js')).href, addons: pathToFileURL(path.join(threeDir, 'examples', 'jsm')).href + '/' })};
export async function resolve(spec, ctx, next) {
  if (spec === 'three') return { url: map.three, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: map.addons + spec.slice('three/addons/'.length), shortCircuit: true };
  return next(spec, ctx);
}`;
register('data:text/javascript,' + encodeURIComponent(hook));

// --- nep-browser ---
// tekstbreedte geschat met de breedtes van een vette schreefloze letter (per 1000 eenheden lettergrootte), zodat
// de bordtekst-audit kan meten; de browser meet echt
const GLYPH = { ' ': 278, '!': 333, "'": 278, '&': 722, '.': 278, ',': 278, '-': 333, '·': 333, '$': 556, '/': 278, '★': 900, ':': 333 };
'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach((c, i) => (GLYPH[c] = [722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611][i]));
'abcdefghijklmnopqrstuvwxyz'.split('').forEach((c, i) => (GLYPH[c] = [556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500][i]));
'0123456789'.split('').forEach((c) => (GLYPH[c] = 556));
function estimateWidth(font, s) {
  const m = /(\d+(?:\.\d+)?)px/.exec(font || '10px');
  const px = m ? parseFloat(m[1]) : 10;
  const heavy = /(^|\s)(800|900)\s/.test(font || '') ? 1.06 : 1;
  let u = 0;
  for (const ch of String(s)) u += GLYPH[ch] ?? GLYPH[ch.toUpperCase()] ?? 600;
  return (u / 1000) * px * heavy;
}
const makeCtx = (canvas) => new Proxy({ canvas }, {
  get: (t, k) => (k in t ? t[k] : k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'measureText' ? (s) => ({ width: estimateWidth(t.font, s) }) : () => {}),
  set: (t, k, v) => { t[k] = v; return true; }
});
const fakeEl = () => ({
  width: 300, height: 150, style: {}, textContent: '', dataset: {},
  classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
  getContext() { return this._ctx || (this._ctx = makeCtx(this)); }, addEventListener() {}, removeEventListener() {}, appendChild() {}, remove() {}, click() {},
  setAttribute() {}, querySelectorAll: () => [], querySelector: () => fakeEl(), children: [], getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 150 })
});
let fakeMs = 0;
Object.defineProperty(globalThis, 'performance', { value: { now: () => fakeMs }, configurable: true, writable: true });
const listeners = {};
globalThis.window = {
  innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
  addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
  removeEventListener() {}
};
// toets indrukken of loslaten zoals in de browser (keydown/keyup op window)
export function key(code, down = true) {
  (listeners[down ? 'keydown' : 'keyup'] || []).forEach((fn) => fn({ code, key: code, preventDefault() {} }));
}
export function tap(code) { key(code, true); key(code, false); }
globalThis.document = { createElement: fakeEl, getElementById: fakeEl, querySelector: fakeEl, querySelectorAll: () => [], body: fakeEl(), addEventListener() {} };
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.AudioContext = undefined;
globalThis.__PINEWOOD_HEADLESS__ = true;
let pendingFrame = null;
globalThis.requestAnimationFrame = (fn) => { pendingFrame = fn; return 1; };

// --- modules op naam ---
const index = new Map();
(function scan(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) scan(p);
    else if (e.name.endsWith('.js')) index.set(e.name.slice(0, -3), p);
  }
})(JS_DIR);
export function modPath(name) {
  const p = index.get(name);
  if (!p) throw new Error(`module ${name} niet gevonden in js/`);
  return p;
}
export const mod = (name) => import(pathToFileURL(modPath(name)).href);

// Plek in de code waar iets gemaakt wordt (voor audits): eerste regel in js/ buiten de gedeelde bouwsets
const KIT_FILES = new Set(['scene-setup.js', 'animal-kit.js', 'bird-kit.js']);
export function callSite(skipKits = true) {
  const st = (new Error().stack || '').split('\n').slice(2);
  let fallback = null;
  for (const l of st) {
    const m = l.match(/[\\/]js[\\/]((?:[\w-]+[\\/])*[\w-]+\.js):(\d+)/);
    if (!m) continue;
    const file = m[1].replace(/\\/g, '/');
    const base = file.split('/').pop();
    if (!fallback) fallback = `${file}:${m[2]}`;
    if (!skipKits || !KIT_FILES.has(base)) return `${file}:${m[2]}`;
  }
  return fallback || '?';
}

// Het spel laden (bouwt de hele wereld op)
export async function loadGame() {
  const t0 = Date.now();
  await mod('main');
  return Date.now() - t0;
}
// n beelden van 1/60 s afspelen (de gameloop van main.js)
export function step(n = 1) {
  for (let i = 0; i < n; i++) {
    fakeMs += 1000 / 60;
    const fn = pendingFrame;
    pendingFrame = null;
    if (fn) fn(fakeMs);
  }
}

// --- controles ---
let failures = 0;
let checks = 0;
export function check(ok, msg) {
  checks++;
  if (!ok) failures++;
  console.log(`${ok ? '  ok  ' : '  FOUT'} ${msg}`);
  return ok;
}
export function done() {
  console.log(failures ? `${failures} van ${checks} controles mislukt` : `alle ${checks} controles ok`);
  process.exitCode = failures ? 1 : 0;
}
