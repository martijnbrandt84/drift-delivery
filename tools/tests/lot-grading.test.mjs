// Kavel-test: een kavel wordt vlak gemaakt op de hoogte van de weg, met een talud naar het natuurlijke land dat nooit
// steiler is dan 1 op 3 (terrain.js, GRADE_SLOPE). Meet met audits/lot-grading.mjs per kavel de oppervlakte waar het
// talud (haaks op de rand gemeten) steiler is dan 1 op 3 en steiler dan het land van nature; bermen van wegen,
// opritten, oevers en Downtown tellen niet mee.
// Wat overblijft zijn smalle randjes waar een kavel vlak naast een weg op een andere hoogte ligt, of twee kavels op
// verschillende hoogte dicht bij elkaar (diner en vliegveld): per kavel hooguit MAX_LOT m2, samen hooguit MAX_TOTAL.
import { check, done } from '../headless.mjs';
import { measureLotGrading } from '../audits/lot-grading.mjs';

const MAX_LOT = 200;
const MAX_TOTAL = 700;
const rows = await measureLotGrading();
const total = rows.reduce((a, r) => a + r.steepArea, 0);
const bad = rows.filter((r) => r.steepArea > MAX_LOT);
check(bad.length === 0, `elk kavel hooguit ${MAX_LOT} m2 talud steiler dan 1 op 3 (${rows.length} kavels)` + bad.map((r) => `\n    ${r.type} ${r.name} (${r.x}, ${r.z}): ${r.steepArea} m2, steilst ${(r.maxSlope * 100).toFixed(0)}% bij (${r.worst?.x}, ${r.worst?.z})`).join(''));
check(total <= MAX_TOTAL, `samen ${total} m2 steile kavelrand (hooguit ${MAX_TOTAL})`);
done();
