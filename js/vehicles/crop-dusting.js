// =========================================================
// SPROEI-MINIGAME (spuitvliegtuig van PINEWOOD AG AIR): stap in het gele spuitvliegtuig, vlieg laag over de akkers
// van de boerderijen en houd Space (of BRAKE) ingedrukt om te sproeien. Akkers die nog moeten hebben de gele
// streepjesrand (zoals bij het oogsten). De sproeitank raakt leeg: land bij de loods van AG AIR om bij te vullen.
// Elk gesproeid akker levert geld op, alle akkers samen een bonus.
// =========================================================
import * as THREE from 'three';
import { cropFields, showHarvestBorders } from '../places/farm.js';
import { flight, planeAltitude, planeObjects, isCropDusterActive, flightInput, agRefillSpot } from './flight.js';
import { addCash } from '../core/wallet.js';
import { showToast } from '../core/ui-controls.js';
import { addMinigameMarker } from './minigame-markers.js';
import { markDynamic } from '../core/static.js';

const FIELD_REWARD = 150;
const ALL_BONUS = 1000;
const FIELD_DONE_AT = 0.9;   // de rest van het akker waait vanzelf mee
const MAX_ALT = 10;          // lager dan dit (wielen boven de grond) komt de nevel op het gewas
const SPRAY_R = 6.0;         // halve breedte van de sproeiboom (12 m) plus wat waaien
const TANK_SECONDS = 20;     // zo lang sproeien op een volle tank (alle akkers samen vragen ~11 s goed mikken)
const REFILL_SECONDS = 4;
const CELL = 3;              // zelfde rooster als in farm.js

const hud = document.createElement('div');
hud.id = 'spray-hud';
hud.hidden = true;
document.body.appendChild(hud);

export const dusting = {
  state: 'idle', // idle | active | done
  tank: 1,
  time: 0,
  fieldsDone: 0,
  resetTimer: 0,
  spraying: false
};

// per akker bijhouden welke planten nevel kregen
function fieldState(f) {
  if (!f.spray) f.spray = { hit: new Uint8Array(f.plants.length), count: 0, done: false };
  return f.spray;
}
const fields = () => cropFields.filter((f) => f.border);

function resetDusting() {
  fields().forEach((f) => { const s = fieldState(f); s.hit.fill(0); s.count = 0; s.done = false; });
  dusting.state = 'idle';
  dusting.tank = 1;
  dusting.time = 0;
  dusting.fieldsDone = 0;
}

// nevel onder de vleugels (twee doorschijnende gordijnen achter de sproeiboom), zichtbaar tijdens het sproeien
const agPlane = planeObjects[1];
const mistMat = new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
const mist = new THREE.Group();
{
  const geo = new THREE.PlaneGeometry(5.4, 5.0);
  geo.translate(0, 0, -2.5); // van de boom naar achteren
  geo.rotateX(-Math.PI / 2 + 0.55); // schuin omlaag uitwaaierend
  [-1, 1].forEach((sd) => {
    const m = new THREE.Mesh(geo, mistMat);
    m.position.set(sd * 3.4, -0.75, -0.2);
    mist.add(m);
  });
  mist.visible = false;
  (agPlane.userData.body || agPlane).add(mist);
  markDynamic(mist);
}

// lichtgroene pijl boven het spuitvliegtuig, behalve als je er zelf in zit
addMinigameMarker({ root: agPlane, isActive: () => isCropDusterActive() }, 3.4);

// sproei rond (x, z): planten binnen r krijgen nevel; geeft het aantal nieuw geraakte planten terug
export function sprayAround(x, z, r) {
  let fresh = 0;
  const r2 = r * r;
  for (const f of fields()) {
    if (x < f.minX - r || x > f.maxX + r || z < f.minZ - r || z > f.maxZ + r) continue;
    const s = fieldState(f);
    if (s.done) continue;
    const c0x = Math.floor((x - r) / CELL), c1x = Math.floor((x + r) / CELL);
    const c0z = Math.floor((z - r) / CELL), c1z = Math.floor((z + r) / CELL);
    for (let cx = c0x; cx <= c1x; cx++) {
      for (let cz = c0z; cz <= c1z; cz++) {
        const list = f.grid.get(cx * 100000 + cz);
        if (!list) continue;
        for (const i of list) {
          if (s.hit[i]) continue;
          const p = f.plants[i];
          const dx = p.x - x, dz = p.z - z;
          if (dx * dx + dz * dz > r2) continue;
          s.hit[i] = 1;
          s.count++;
          fresh++;
        }
      }
    }
    if (s.count >= f.plants.length * FIELD_DONE_AT) {
      s.done = true;
      dusting.fieldsDone++;
      const total = fields().length;
      if (dusting.fieldsDone < total) addCash(FIELD_REWARD, `Field sprayed! ${dusting.fieldsDone} of ${total}`);
    }
  }
  return fresh;
}

// randen alleen bij een wissel aanpassen: in de tractor regelt het oogsten (harvest.js) dezelfde randen
let bordersOn = false;
function showBorders(on) {
  if (!on && !bordersOn) return;
  bordersOn = on;
  for (const f of fields()) {
    const vis = on && !fieldState(f).done;
    if (f.border.visible !== vis) f.border.visible = vis;
  }
}

function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function updateCropDusting(dt) {
  const inDuster = flight.active && isCropDusterActive();
  mist.visible = false;
  dusting.spraying = false;

  if (!inDuster) {
    hud.hidden = true;
    if (dusting.state !== 'idle') {
      // uitgestapt: de randen weg; na een volledige ronde begint het later opnieuw
      showBorders(false);
      if (dusting.state === 'done') {
        dusting.resetTimer -= dt;
        if (dusting.resetTimer <= 0) resetDusting();
      }
    }
    return;
  }

  const total = fields().length;
  if (dusting.state === 'idle') {
    dusting.state = 'active';
    dusting.time = 0;
    showToast('Crop dusting! Fly low over every field inside the yellow lines and hold Space (DRIFT on touch) to spray. Land at AG AIR to refill the tank.');
  }
  showBorders(dusting.state === 'active');
  if (dusting.state === 'done') {
    hud.hidden = false;
    hud.innerHTML = `<b>Crop dusting</b><span>All ${total} fields sprayed</span><span class="ok">${fmtTime(dusting.time)}</span>`;
    return;
  }
  dusting.time += dt;

  // bijvullen: stilstaan op het platform bij de loods van AG AIR
  const ref = agRefillSpot();
  const atBase = !flight.airborne && flight.speed < 1.5 && Math.hypot(flight.x - ref.x, flight.z - ref.z) < ref.r;
  if (atBase && dusting.tank < 1) dusting.tank = Math.min(1, dusting.tank + dt / REFILL_SECONDS);

  const alt = planeAltitude();
  const wants = flightInput.brake && flight.airborne;
  let hint = '';
  if (wants && dusting.tank <= 0) hint = 'Tank empty — land at AG AIR';
  else if (wants && alt > MAX_ALT) hint = 'Too high — fly lower';
  else if (wants) {
    dusting.spraying = true;
    mist.visible = true;
    dusting.tank = Math.max(0, dusting.tank - dt / TANK_SECONDS);
    // de nevel valt iets achter het toestel op het gewas
    const back = 4;
    const x = flight.x - Math.sin(flight.heading) * back;
    const z = flight.z - Math.cos(flight.heading) * back;
    sprayAround(x, z, SPRAY_R);
  } else if (atBase && dusting.tank < 1) hint = 'Refilling…';

  if (dusting.fieldsDone >= total && total > 0) {
    dusting.state = 'done';
    dusting.resetTimer = 90;
    addCash(FIELD_REWARD + ALL_BONUS, `All fields sprayed in ${fmtTime(dusting.time)}!`);
    showBorders(false);
    return;
  }
  const tankPct = Math.round(dusting.tank * 100);
  hud.hidden = false;
  hud.innerHTML = `<b>Crop dusting</b><span>${dusting.fieldsDone} / ${total} fields</span>`
    + `<span class="tank${tankPct < 20 ? ' low' : ''}">Tank ${tankPct}%</span><span>${fmtTime(dusting.time)}</span>`
    + (hint ? `<span class="hint">${hint}</span>` : '');
}

export const dustingDebug = { fields, resetDusting, SPRAY_R, MAX_ALT };
