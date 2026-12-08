// Gedeelde spelstatus: de auto van de speler, besturing, score en gezocht-niveau.
// Andere modules lezen en schrijven via deze objecten (niet via losse variabelen), zodat alles één bron heeft.

export const game = {
  playerVeh: null, // het voertuig van de speler (wisselt bij overstappen)
  chaosScore: 0,
  wantedHeat: 0,
  onDuty: false, // in de dienstwagen van het bureau (achtervolging): geen gezocht-sterren
  wantedStars: 0,
  // Politie staat standaard uit: overtredingen leveren dan alleen punten op, geen sterren en geen achtervolging.
  // Aanzetten met de knop in het menu of P (de keuze wordt onthouden).
  policeOn: false,
  bustedTimer: 0,
  escapeCooldown: 0
};
try { game.policeOn = localStorage.getItem('pinewood-police') === 'on'; } catch (e) { /* geen opslag */ }

// Wat de dieren van de speler merken. In de auto: de afstand. In het vliegtuig telt ook de hoogte mee
// (hoog overvliegen schrikt niet af) en maakt de motor meer lawaai (loud: extra meters schrikafstand).
export const threat = { alt: 0, loud: 0 };
export function threatDist(d) {
  return Math.hypot(d, threat.alt);
}

export const keys = { forward: false, backward: false, left: false, right: false, handbrake: false };
export const carState = {
  vx: 0,
  vz: 0,
  angle: -Math.PI / 2,
  throttleHold: 0,
  steerVisual: 0,
  puffTimer: 0,
  skidTimer: 0,
  splashTimer: 0
};
