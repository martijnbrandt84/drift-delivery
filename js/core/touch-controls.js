// =========================================================
// TOUCH CONTROLS FOR MOBILE
// All fingers are tracked centrally: on every touch event we work out which buttons are under a
// finger and press/release keys from that. Nothing can get stuck, and you can slide between buttons.
// Buttons send the same key codes as the keyboard, so car, plane and race just work.
// =========================================================
const isTouch = (typeof window !== 'undefined') && (('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || window.matchMedia?.('(pointer: coarse)').matches);

function sendKey(code, down) {
  window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }));
}

const holdButtons = []; // { el, code }
const tapButtons = [];  // { el, code | action }
const activePointers = new Map(); // pointerId -> { x, y, tapped: Set }
const pressed = new Set();

function makeButton(parent, label, code, cls = '', opts = {}) {
  const b = document.createElement('div');
  b.className = `tc-btn ${cls}`;
  b.innerHTML = label;
  parent.appendChild(b);
  if (opts.tap) tapButtons.push({ el: b, code, action: opts.action });
  else holdButtons.push({ el: b, code });
  return b;
}

// Een vinger telt ook als hij net naast de knop zit (ruimere raakzone dan de knop zelf)
function hit(el, x, y, pad = 12) {
  if (el.id === 'hijack-prompt') { if (!el.classList.contains('visible')) return false; }
  else if (!el.offsetParent) return false;
  const r = el.getBoundingClientRect();
  if (r.width === 0) return false;
  return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
}

function overAnyControl(x, y) {
  return holdButtons.some((b) => hit(b.el, x, y)) || tapButtons.some((b) => hit(b.el, x, y, 6));
}

function refresh() {
  const want = new Set();
  activePointers.forEach((p) => {
    holdButtons.forEach((b) => { if (hit(b.el, p.x, p.y)) want.add(b.code); });
  });
  pressed.forEach((code) => { if (!want.has(code)) { pressed.delete(code); sendKey(code, false); } });
  want.forEach((code) => { if (!pressed.has(code)) { pressed.add(code); sendKey(code, true); } });
  holdButtons.forEach((b) => b.el.classList.toggle('down', pressed.has(b.code)));
}

function releaseAll() {
  activePointers.clear();
  refresh();
}

function onDown(e) {
  if (e.pointerType === 'mouse') return;
  const p = { x: e.clientX, y: e.clientY };
  activePointers.set(e.pointerId, p);
  // Grote kaart of Settings-paneel open: die vangen de tik zelf af, de knoppen eronder niet
  const ov = document.getElementById('fullmap-overlay');
  if (ov && !ov.hidden) return;
  if (settingsOpen()) return;
  // Tikknoppen reageren direct bij aanraken
  tapButtons.forEach((b) => {
    if (!hit(b.el, p.x, p.y, 6)) return;
    if (b.action) { p.pendingAction = b; } // bv. fullscreen: pas bij loslaten (vereiste van de browser)
    else { sendKey(b.code, true); sendKey(b.code, false); }
    b.el.classList.add('down');
    setTimeout(() => b.el.classList.remove('down'), 140);
  });
  if (overAnyControl(p.x, p.y)) e.preventDefault();
  refresh();
}
function onMove(e) {
  const p = activePointers.get(e.pointerId);
  if (!p) return;
  p.x = e.clientX;
  p.y = e.clientY;
  refresh();
}
function onUp(e) {
  const p = activePointers.get(e.pointerId);
  if (!p) return;
  activePointers.delete(e.pointerId);
  // Acties die een 'echte' gebruikersactie nodig hebben (fullscreen) bij het loslaten uitvoeren
  if (e.type === 'pointerup' && p.pendingAction && hit(p.pendingAction.el, e.clientX, e.clientY, 10)) p.pendingAction.action();
  refresh();
}

// ---------- Iconen: getekend (inktlijn, crème), geen tekens die een telefoon als emoji toont ----------
const ICON_STROKE = 'stroke="#2a1810" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"';
function gearPath() {
  // tandwiel met acht tanden rond (12, 12)
  let d = '';
  for (let k = 0; k < 8; k++) {
    const a0 = (k / 8) * Math.PI * 2 - 0.2;
    const a1 = a0 + 0.4;
    const pt = (a, r) => `${(12 + Math.cos(a) * r).toFixed(2)} ${(12 + Math.sin(a) * r).toFixed(2)}`;
    d += `${k ? 'L' : 'M'}${pt(a0 - 0.18, 7.6)} L${pt(a0, 10.4)} L${pt(a1, 10.4)} L${pt(a1 + 0.18, 7.6)} `;
  }
  return d + 'Z';
}
export const ICONS = {
  gear: `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="${gearPath()}" fill="#fff3df" ${ICON_STROKE}/><circle cx="12" cy="12" r="3.2" fill="#2a1810"/></svg>`,
  left: `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M16 4 L6 12 L16 20 Z" fill="#fff3df" ${ICON_STROKE}/></svg>`,
  right: `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M8 4 L18 12 L8 20 Z" fill="#fff3df" ${ICON_STROKE}/></svg>`,
  up: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 16 L12 6 L20 16 Z" fill="#fff3df" ${ICON_STROKE}/></svg>`,
  down: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 8 L12 18 L20 8 Z" fill="#fff3df" ${ICON_STROKE}/></svg>`,
  fullscreen: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9 V4 H9 M15 4 H20 V9 M20 15 V20 H15 M9 20 H4 V15" fill="none" ${ICON_STROKE}/></svg>`
};

// ---------- Fullscreen + liggend ----------
function toggleFullscreen() {
  const d = document;
  const el = d.documentElement;
  const isFs = d.fullscreenElement || d.webkitFullscreenElement;
  if (isFs) {
    (d.exitFullscreen || d.webkitExitFullscreen)?.call(d);
    return;
  }
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req) {
    // iPhone (Safari): een webpagina kan zelf geen volledig scherm aanzetten; vanaf het beginscherm wel (manifest)
    showHomeScreenHelp(true);
    return;
  }
  let p;
  try {
    p = req.call(el, { navigationUI: 'hide' });
  } catch (err) {
    showHomeScreenHelp(true);
    return;
  }
  Promise.resolve(p)
    .then(() => {
      // liggend vastzetten lukt niet overal; dat is geen fout van het volledige scherm
      try { screen.orientation?.lock?.('landscape')?.catch?.(() => {}); } catch (e) { /* geen draaislot */ }
    })
    .catch(() => showHomeScreenHelp(true));
}
const isStandalone = () => window.matchMedia?.('(display-mode: fullscreen)').matches || window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
let fsHelpEl = null;
function showHomeScreenHelp(show) {
  if (fsHelpEl) fsHelpEl.hidden = !show;
}

let hintEl = null;
function showHint(text) {
  if (!hintEl) {
    hintEl = document.createElement('div');
    hintEl.id = 'tc-hint';
    document.body.appendChild(hintEl);
  }
  hintEl.textContent = text;
  hintEl.classList.add('show');
  clearTimeout(showHint.t);
  showHint.t = setTimeout(() => hintEl.classList.remove('show'), 3500);
}

// ---------- Settings-paneel (het menu, midden op het scherm) ----------
function settingsOpen() {
  return document.getElementById('menu-card')?.classList.contains('tc-open');
}
function setSettings(open) {
  const card = document.getElementById('menu-card');
  if (!card) return;
  card.classList.toggle('tc-open', open);
  if (!open) showHomeScreenHelp(false);
  const bd = document.getElementById('tc-backdrop');
  if (bd) bd.hidden = !open;
  releaseAll();
}

if (isTouch) {
  document.body.classList.add('touch');

  // Eén knopstijl (tc-btn) in twee maten: groot (sturen, pedalen) en klein (Settings, claxon, vliegen)
  const btn = (parent, icon, label, code, cls = '', opts = {}) =>
    makeButton(parent, `${icon ? `<span class="ico">${icon}</span>` : ''}${label ? `<small>${label}</small>` : ''}`, code, cls, opts);

  // linksboven: Settings (naast de minikaart; tik op de minikaart = grote kaart)
  const topLeft = document.createElement('div');
  topLeft.id = 'tc-topleft';
  document.body.appendChild(topLeft);
  btn(topLeft, ICONS.gear, '', null, 'small', { tap: true, action: () => setSettings(!settingsOpen()) });
  const mini = document.getElementById('minimap-card');
  if (mini) tapButtons.push({ el: mini, code: 'KeyK' });

  // linksonder: claxon boven het sturen
  const left = document.createElement('div');
  left.id = 'tc-left';
  document.body.appendChild(left);
  btn(left, '', 'HORN', 'KeyH', 'small', { tap: true });
  const steer = document.createElement('div');
  steer.className = 'tc-row';
  left.appendChild(steer);
  btn(steer, ICONS.left, '', 'ArrowLeft', 'steer');
  btn(steer, ICONS.right, '', 'ArrowRight', 'steer');

  // rechtsonder: (in het vliegtuig) stijgen en dalen, daaronder drift, rem en gas
  const right = document.createElement('div');
  right.id = 'tc-right';
  document.body.appendChild(right);
  const flyRow = document.createElement('div');
  flyRow.className = 'tc-row tc-fly';
  right.appendChild(flyRow);
  btn(flyRow, ICONS.up, 'climb', 'ArrowUp', 'small fly');
  btn(flyRow, ICONS.down, 'dive', 'ArrowDown', 'small fly');
  const pedals = document.createElement('div');
  pedals.className = 'tc-row';
  right.appendChild(pedals);
  btn(pedals, '', 'DRIFT', 'Space', 'drift');
  btn(pedals, '', 'BRAKE', 'KeyS', 'brake');
  btn(pedals, '', 'GAS', 'KeyW', 'gas');

  // Settings-paneel: het menu met een sluitknop, een donkere achtergrond (tik = sluiten) en een knop voor
  // volledig scherm in dezelfde stijl als de andere instellingen
  const card = document.getElementById('menu-card');
  const cardBody = document.getElementById('card-body');
  if (cardBody) cardBody.classList.remove('collapsed');
  const header = card?.querySelector('.card-header');
  if (header) {
    const close = document.createElement('button');
    close.id = 'tc-close';
    close.type = 'button';
    close.textContent = 'Close ✕';
    close.addEventListener('click', () => setSettings(false));
    header.appendChild(close);
    const title = header.querySelector('.brand-title span:last-child');
    if (title) title.textContent = 'Settings';
  }
  const backdrop = document.createElement('div');
  backdrop.id = 'tc-backdrop';
  backdrop.hidden = true;
  backdrop.addEventListener('click', () => setSettings(false));
  document.body.appendChild(backdrop);
  const grids = card ? card.querySelectorAll('.control-grid') : [];
  const lastGrid = grids[grids.length - 1];
  if (lastGrid && !isStandalone()) {
    // vanaf het beginscherm geopend is het spel al volledig scherm: dan geen knop
    const fs = document.createElement('button');
    fs.className = 'ctrl-btn';
    fs.type = 'button';
    const label = () => (document.fullscreenElement || document.webkitFullscreenElement ? 'Exit fullscreen' : 'Fullscreen');
    const render = () => { fs.innerHTML = `<span>${label()}</span><span class="kbd-hint tc-icon">${ICONS.fullscreen}</span>`; };
    render();
    document.addEventListener('fullscreenchange', render);
    document.addEventListener('webkitfullscreenchange', render);
    fs.addEventListener('click', toggleFullscreen);
    lastGrid.appendChild(fs);
    // uitleg voor de iPhone (blijft staan tot je het paneel sluit)
    fsHelpEl = document.createElement('p');
    fsHelpEl.id = 'tc-fs-help';
    fsHelpEl.hidden = true;
    fsHelpEl.textContent = 'On iPhone, full screen works from your Home Screen: tap Share, then “Add to Home Screen”, and open Pinewood Island from there.';
    lastGrid.after(fsHelpEl);
  }
  // "Back on Road" in het paneel sluit het paneel ook (je wilt meteen verder rijden)
  document.getElementById('reset-btn')?.addEventListener('click', () => setSettings(false));

  // De instap-melding is ook een tikknop: tikken = F
  const prompt = document.getElementById('hijack-prompt');
  if (prompt) tapButtons.push({ el: prompt, code: 'KeyF' });

  window.addEventListener('pointerdown', onDown, { passive: false });
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  // Vangnetten: alles loslaten als de app de focus verliest of het scherm draait
  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
  window.addEventListener('orientationchange', releaseAll);
  // Geen lang-drukken-menu, zoom of tekstselectie op de knoppen
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());

  // Grote kaart sluiten door te tikken
  const overlay = document.getElementById('fullmap-overlay');
  if (overlay) {
    overlay.addEventListener('pointerdown', (e) => {
      if (e.target && e.target.id === 'contour-btn') return;
      if (!overlay.hidden) { sendKey('KeyK', true); sendKey('KeyK', false); }
    });
  }


  // Staand scherm: vriendelijke hint om te draaien (blokkeert niets)
  const checkOrientation = () => {
    if (window.innerHeight > window.innerWidth) showHint('Turn your phone sideways for the best view ↻');
  };
  window.addEventListener('resize', checkOrientation);
  setTimeout(checkOrientation, 800);
}
