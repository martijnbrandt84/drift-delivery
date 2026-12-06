// Tekst op borden: één plek die bepaalt hoe groot tekst wordt, zodat hij altijd op het bord past.
//
// Regels (zie ook ARCHITECTURE.md, "Tekst op borden"):
// - Alle tekst op een canvas gaat via fitText/fitLines; nooit zelf ctx.fillText met een vaste lettergrootte
//   (de test tools/tests/signs.test.mjs bewaakt dat).
// - De tekst krijgt een vak (midden, breedte, hoogte in canvas-pixels) en wordt zo groot mogelijk binnen dat vak
//   gezet: nooit breder dan het vak, nooit hoger. Te lang? Dan kleiner, nooit samengeperst (geen maxWidth).
// - Het vak houdt een marge vrij van de rand en van een getekende omlijsting (SIGN_MARGIN).
// - Het canvas heeft dezelfde verhouding als het bord in de wereld (signCanvas), anders wordt de tekst uitgerekt.
// - Leesbaarheid: hoofdletters minstens SIGN_MIN_CAP_M hoog in de wereld (naam) en SIGN_MIN_SUB_M (tweede regel);
//   kleiner is niet leesbaar vanaf de camera en hoort er niet op (tools/audits/sign-text.mjs meet het na).
import * as THREE from 'three';

export const SIGN_FONT = 'system-ui, "Segoe UI", Arial, sans-serif';
export const SIGN_MARGIN = 0.07; // vrije rand rondom de tekst, als deel van de korte zijde van het vak
export const SIGN_MIN_CAP_M = 0.14; // hoofdletterhoogte van een naam, in meters
export const SIGN_MIN_SUB_M = 0.1; // hoofdletterhoogte van een tweede regel
export const SIGN_MIN_VEHICLE_M = 0.1; // opschrift op een voertuig (TAXI, SCHOOL BUS: bordje ~0,2-0,3 m hoog)
export const CAP_RATIO = 0.72; // hoofdletterhoogte / lettergrootte (system-ui, vet)

// alle gezette teksten (voor de audit): { text, px, boxW, boxH, width, canvas, role }
export const signTextLog = [];

// Canvas in de verhouding van een bord van worldW x worldH meter (langste zijde maxPx pixels)
export function signCanvas(worldW, worldH, maxPx = 512) {
  const c = document.createElement('canvas');
  const s = maxPx / Math.max(worldW, worldH);
  c.width = Math.max(16, Math.round(worldW * s));
  c.height = Math.max(16, Math.round(worldH * s));
  return c;
}

export function signTexture(canvas, anisotropy = 0) {
  const tex = Object.assign(new THREE.CanvasTexture(canvas), { colorSpace: THREE.SRGBColorSpace });
  if (anisotropy) tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

// glyphs: de letters van een merk (logos.js, font: { cap, g: { teken: [pad, voortgang] } } op lettergrootte 100).
// Ze worden zo geschaald dat de hoofdletters even hoog zijn als bij het gewone lettertype (px * CAP_RATIO),
// zodat dezelfde maatregels en de audit gelden.
function glyphScale(glyphs, px) {
  return (px * CAP_RATIO) / glyphs.cap;
}

function measure(ctx, text, px, weight, glyphs = null) {
  if (glyphs) return [...text].reduce((w, ch) => w + glyphs.g[ch][1], 0) * glyphScale(glyphs, px);
  ctx.font = `${weight} ${px}px ${SIGN_FONT}`;
  const m = ctx.measureText(text);
  return m && m.width ? m.width : 0;
}

// Eén regel zo groot mogelijk in het vak (cx, cy = midden; boxW, boxH in canvas-pixels).
// opts: weight (900), maxPx (bovengrens), stroke (eerst omlijnen met de huidige strokeStyle/lineWidth),
// align ('center' | 'left': dan is cx de linkerkant), role ('name' | 'sub' | 'vehicle' | 'mark': voor de audit;
// mark = cijfer of letter als beeld, zoals een startnummer, zonder minimum).
// Lettergrootte waarmee de tekst precies in het vak past (zonder te tekenen); zelfde regels als fitText
export function fitSize(ctx, text, boxW, boxH, opts = {}) {
  return fitMeasure(ctx, String(text), boxW, boxH, opts).px;
}

function fitMeasure(ctx, str, boxW, boxH, opts) {
  const { weight = 900, maxPx = Infinity, stroke = false, glyphs = null } = opts;
  const pad = Math.min(boxW, boxH) * SIGN_MARGIN;
  const w = Math.max(1, boxW - pad * 2 - (stroke ? ctx.lineWidth || 0 : 0));
  let px = Math.max(4, Math.floor(Math.min(maxPx, boxH - pad * 2)));
  let tw = measure(ctx, str, px, weight, glyphs);
  for (let i = 0; i < 6 && tw > w; i++) {
    px = Math.max(4, Math.floor(px * (w / tw) * 0.995));
    tw = measure(ctx, str, px, weight, glyphs);
  }
  return { px, tw, w, pad };
}

export function fitText(ctx, text, cx, cy, boxW, boxH, opts = {}) {
  const { stroke = false, align = 'center', role = 'name', glyphs = null } = opts;
  const str = String(text);
  const { px, tw, w, pad } = fitMeasure(ctx, str, boxW, boxH, opts);
  const x = align === 'left' ? cx + pad : cx;
  const y = cy + px * 0.04; // optisch midden (hoofdletters)
  const left = align === 'left' ? x : x - tw / 2;
  if (glyphs && typeof Path2D !== 'undefined') drawGlyphs(ctx, str, glyphs, px, left, cy, stroke);
  else {
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    if (stroke) ctx['strokeText'](str, x, y);
    ctx['fillText'](str, x, y);
  }
  signTextLog.push({ text: str, px, boxW, boxH, width: tw, room: w, canvas: ctx.canvas, role, left, right: left + tw, y });
  return px;
}

// Merkletters tekenen: hoofdletters gecentreerd rond cy, vanaf left (canvas-pixels).
const glyphPaths = new Map();
function drawGlyphs(ctx, str, glyphs, px, left, cy, stroke) {
  const k = glyphScale(glyphs, px);
  const lw = ctx.lineWidth;
  ctx.save();
  ctx.translate(left, cy + (px * CAP_RATIO) / 2);
  ctx.scale(k, k);
  ctx.lineWidth = lw / k;
  ctx.lineJoin = 'round';
  [...str].forEach((ch) => {
    const [d, adv] = glyphs.g[ch];
    if (d) {
      if (!glyphPaths.has(d)) glyphPaths.set(d, new Path2D(d));
      const path = glyphPaths.get(d);
      if (stroke) ctx.stroke(path);
      ctx.fill(path);
    }
    ctx.translate(adv, 0);
  });
  ctx.restore();
}

// Hoe breed wordt deze tekst (in meters) als de hoofdletters capM hoog zijn? Om een bord op maat te maken.
let scratch = null;
export function textWidthM(text, capM, weight = 900) {
  if (!scratch) scratch = document.createElement('canvas').getContext('2d');
  const w = measure(scratch, String(text), 100, weight);
  return (w / 100) * (capM / CAP_RATIO);
}

// Tekst over regels verdelen (per woord) zodat elke regel bij hoofdletterhoogte capM binnen widthM meter past.
// Eén woord dat alleen al te breed is, blijft één regel (fitText maakt het dan kleiner).
export function wrapWords(text, widthM, capM, weight = 900) {
  const words = String(text).split(' ');
  const rows = [];
  let cur = '';
  words.forEach((w) => {
    const next = cur ? cur + ' ' + w : w;
    if (cur && textWidthM(next, capM, weight) > widthM) {
      rows.push(cur);
      cur = w;
    } else cur = next;
  });
  if (cur) rows.push(cur);
  // twee regels: zo gelijk mogelijk verdelen (PINE / RIVER RD, niet PINE RIVER / RD)
  if (rows.length === 2) {
    let best = null;
    for (let k = 1; k < words.length; k++) {
      const a = words.slice(0, k).join(' ');
      const b = words.slice(k).join(' ');
      const wMax = Math.max(textWidthM(a, capM, weight), textWidthM(b, capM, weight));
      if (!best || wMax < best.wMax) best = { rows: [a, b], wMax };
    }
    return best.rows;
  }
  return rows;
}

// Meerdere regels onder elkaar in een vak; sizes = verhouding van de regelhoogtes (bv. [1, 0.6]).
// Elke regel krijgt zijn eigen deel van de hoogte en past apart in de breedte.
export function fitLines(ctx, lines, x, y, w, h, sizes = null, opts = {}) {
  const rel = sizes || lines.map(() => 1);
  const sum = rel.slice(0, lines.length).reduce((a, b) => a + b, 0);
  let top = y;
  lines.forEach((line, i) => {
    const lh = (h * rel[i]) / sum;
    const o = Array.isArray(opts) ? opts[i] || {} : { ...opts, role: opts.role || (i === 0 ? 'name' : 'sub') };
    if (line) {
      if (o.color) ctx.fillStyle = o.color;
      fitText(ctx, line, x + w / 2, top + lh / 2, w, lh, { role: i === 0 ? 'name' : 'sub', ...o });
    }
    top += lh;
  });
}
