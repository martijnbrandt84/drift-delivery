// Het vliegtuig per beeld: vliegen, contact met voertuigen, aanrijden van bomen, objecten en dieren.
import { isNightMode } from '../core/ui-controls.js';
import { handleAnimalImpacts, handleDestructibleImpacts, handlePlaneVehicleContacts } from '../physics/impacts.js';
import { flight, planeGearH, setAirfieldNight, updateFlight } from '../vehicles/flight.js';
import { updateHarvest } from '../vehicles/harvest.js';
import { updateCropDusting } from '../vehicles/crop-dusting.js';
import { cancelRace, race, updateRace } from '../vehicles/race.js';
import { cancelDelivery, delivery, updateDelivery } from '../vehicles/delivery.js';
import { cancelPursuit, pursuit, updatePursuit } from '../vehicles/pursuit.js';
import { ambulance, cancelAmbulance, updateAmbulance } from '../vehicles/ambulance.js';
import { updateMinigameMarkers } from '../vehicles/minigame-markers.js';
import { syncScooterRiders } from '../vehicles/scooter.js';
import { WATER_LEVEL } from '../world/roads.js';
import { getTerrainHeight } from '../world/terrain.js';
import { carState, game } from './state.js';

export function updatePlayerAircraft(dt, elapsed) {
  updateFlight(dt, elapsed);
  handlePlaneVehicleContacts();
  // Het vliegtuig taxiënd of laag vliegend: boomtoppen, struiken, losse objecten en dieren reageren erop
  if (flight.active && flight.crashTimer <= 0 && flight.speed > 1.5) {
    const alt = flight.y - planeGearH() - Math.max(getTerrainHeight(flight.x, flight.z), WATER_LEVEL);
    const pvx = Math.sin(flight.heading) * flight.speed;
    const pvz = Math.cos(flight.heading) * flight.speed;
    handleDestructibleImpacts(flight.x, flight.z, 2.4, pvx, pvz, 1.6, false, alt, true);
    if (alt < 1.5) handleAnimalImpacts(flight.x, flight.z, 2.4, pvx, pvz, 2000, true);
  }
  setAirfieldNight(isNightMode);
  if (!flight.active) updateHarvest(dt, game.playerVeh, carState);
  updateCropDusting(dt);
  if (!flight.active) updateRace(dt, game.playerVeh, carState);
  else if (race.state !== 'idle') cancelRace('Race cancelled');
  if (!flight.active) updateDelivery(dt, elapsed, game.playerVeh, carState);
  else if (delivery.state !== 'idle') cancelDelivery('Delivery cancelled');
  if (!flight.active) updatePursuit(dt, elapsed, game.playerVeh, carState);
  else if (pursuit.state !== 'idle') cancelPursuit('Pursuit called off');
  if (!flight.active) updateAmbulance(dt, elapsed, game.playerVeh, carState);
  else if (ambulance.state !== 'idle') cancelAmbulance('Ambulance shift ended');
  game.onDuty = !flight.active && !!game.playerVeh.isDutyCruiser;
  updateMinigameMarkers(elapsed, flight.active ? null : game.playerVeh);
  syncScooterRiders(flight.active ? null : game.playerVeh);
  document.body.classList.toggle('flying', flight.active);
}
