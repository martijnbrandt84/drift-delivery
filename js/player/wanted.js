// Gezocht-sterren, score en de politieknop.
import { sound } from '../core/audio.js';
import { policeBtnEl, scoreEl, starsRowEl } from '../core/dom.js';
import { showToast } from '../core/ui-controls.js';
import { pickPursuers, releaseFromPursuit, startPursuit } from '../vehicles/police.js';
import { policePool } from '../vehicles/vehicles.js';
import { game } from './state.js';

export function updateWantedHUD(flashPhase = false) {
  game.wantedStars = Math.min(5, Math.floor(game.wantedHeat / 95));
  let html = '';
  for (let i = 1; i <= 5; i++) {
    html += `<span class="${i <= game.wantedStars ? (flashPhase ? 'star-flash' : 'star-on') : 'star-off'}">★</span>`;
  }
  starsRowEl.innerHTML = html;
  scoreEl.textContent = `${Math.floor(game.chaosScore)} PTS`;
}

// Politie: vier echte auto's vanaf het bureau (zie police.js). Niemand wordt meer naast de speler neergezet.
export function syncPoliceUnitsWithStars() {
  const desiredCops = game.wantedStars === 0 ? 0 : Math.min(policePool.length, Math.ceil(game.wantedStars * 0.85));
  const active = policePool.filter((c) => c.active);
  if (desiredCops === 0) {
    active.forEach((c) => releaseFromPursuit(c));
    return;
  }
  if (active.length < desiredCops) {
    const p = game.playerVeh.root.position;
    pickPursuers(policePool, desiredCops - active.length, p.x, p.z).forEach((c) => startPursuit(c));
  }
}

export function addCrimeHeat(amount, reasonText) {
  // politie uit, of je rijdt zelf als sheriff in de dienstwagen (achtervolging): alleen punten
  if (!game.policeOn || game.onDuty) {
    game.chaosScore += amount * 4;
    updateWantedHUD();
    if (amount >= 15) showToast(`${reasonText} (+${amount * 4} PTS)`);
    return;
  }
  const prevStars = game.wantedStars;
  game.wantedHeat = Math.min(500, game.wantedHeat + amount);
  game.chaosScore += amount * 4;
  game.escapeCooldown = 7.0;
  updateWantedHUD();
  syncPoliceUnitsWithStars();

  if (game.wantedStars > prevStars) showToast(`WANTED ★${game.wantedStars} — ${reasonText}`);
  else if (amount >= 15) showToast(`${reasonText} (+${amount * 4} PTS)`);
}

export function clearWantedStars() {
  sound.init();
  game.wantedHeat = 0;
  game.wantedStars = 0;
  syncPoliceUnitsWithStars();
  updateWantedHUD();
  showToast('Wanted stars cleared — the Sheriff backs off');
}

export function renderPoliceButton() {
  policeBtnEl.innerHTML = `<span>Police: ${game.policeOn ? 'ON' : 'OFF'}</span><span class="kbd-hint">P</span>`;
  policeBtnEl.classList.toggle('active-mode', game.policeOn);
  starsRowEl.style.opacity = game.policeOn ? '1' : '0.35';
}
export function togglePolice() {
  sound.init();
  game.policeOn = !game.policeOn;
  try { localStorage.setItem('pinewood-police', game.policeOn ? 'on' : 'off'); } catch (e) { /* niet opslaan */ }
  if (!game.policeOn) {
    game.wantedHeat = 0;
    game.wantedStars = 0;
    syncPoliceUnitsWithStars();
    updateWantedHUD();
    showToast('Police off — crashes only score points');
  } else {
    showToast('Police on — crashes and theft earn wanted stars');
  }
  renderPoliceButton();
}
