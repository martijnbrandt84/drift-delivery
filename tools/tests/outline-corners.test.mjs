// Omlijning op hoeken: hoekpunten op dezelfde plek blijven in de lijn bij elkaar (de lijn valt op hoeken van
// blokken en randen van cilinders niet open). Alleen scherpe punten en randen (kegeltop, grasspriet, vleugel,
// vin) schuiven elk langs hun eigen normaal, anders wordt de lijn daar te dun. Voor de oplossing lag 82,6% open.
import { check, done } from '../headless.mjs';
import { measureOutlineCorners } from '../audits/outline-corners.mjs';

const r = await measureOutlineCorners();
const pct = (100 * r.open) / Math.max(1, r.corners);
check(r.corners > 100000, `${r.meshes} omlijnde vormen gemeten (${r.corners} gedeelde hoekpunten)`);
check(pct < 6, `lijn dicht op de hoeken: ${r.open} van ${r.corners} hoekpunten open (${pct.toFixed(1)}%, mag hooguit 6%; scherpe punten tellen mee)`);
done();
