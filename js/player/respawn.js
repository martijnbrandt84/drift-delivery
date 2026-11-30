// Terugzetten van de speler: naar het dorp of naar de dichtstbijzijnde weg.
import { sound } from '../core/audio.js';
import { TOWN_ELEV, findNearestRoadAnywhere } from '../world/roads.js';
import { carState, game } from './state.js';

export function teleportToTown() {
  sound.init();
  game.playerVeh.root.position.set(32, TOWN_ELEV + 0.10, 78.4);
  carState.angle = -Math.PI / 2;
  carState.vx = 0;
  carState.vz = 0;
  carState.throttleHold = 0;
}

export function resetToClosestRoad() {
  sound.init();
  const rs = findNearestRoadAnywhere(game.playerVeh.root.position.x, game.playerVeh.root.position.z);
  game.playerVeh.root.position.set(rs.x + rs.nx * 1.4, rs.y + 0.10, rs.z + rs.nz * 1.4);
  carState.angle = Math.atan2(rs.tx, rs.tz);
  carState.vx = 0;
  carState.vz = 0;
  carState.throttleHold = 0;
}
