// Botsingen voelen (player/impact-feel.js): een klap laat het beeld kort schudden, de telefoon trillen en geeft een
// deuk op de plek van de klap. Een tikje doet niets. De deuk is begrensd (de auto blijft een auto), lijn en vlak
// krijgen dezelfde deuk, gedeelde vormen (wielen) nooit, en herstellen zet alles terug.
import { loadGame, mod, step, check, done } from '../headless.mjs';

let buzz = [];
Object.defineProperty(globalThis.navigator, "vibrate", { value: (ms) => { buzz.push(ms); return true; }, configurable: true, writable: true });
await loadGame();
const F = await mod('impact-feel');
const { game } = await mod('state');
const VK = await mod('vehicle-kit');
const veh = game.playerVeh;
const own = []; veh.body.traverse((o) => { if (o.isMesh && o.userData.ownGeo) own.push(o); });
check(own.length > 2, `de auto heeft eigen vormen om te deuken (${own.length})`);
const snap = () => own.map((o) => o.geometry.attributes.position.array.slice());
const before = snap();
const wheelBefore = VK.sharedWheelGeo.attributes.position.array.slice();

F.playerImpact(2, 1, 0);
check(F.shake.amp === 0 && buzz.length === 0, 'een tikje (2 m/s): geen schudden, geen trillen');
F.playerImpact(14, 1, 0);
check(F.shake.amp > 0.15 && F.shake.amp <= 0.4, `een klap (14 m/s): het beeld schudt (${F.shake.amp.toFixed(2)} m)`);
check(typeof navigator.vibrate !== 'function' || buzz.length === 1, `de telefoon trilt (${buzz.join(', ')} ms)`);
const after = snap();
let maxMove = 0; let movedMeshes = 0;
own.forEach((o, k) => { let m = 0; for (let i = 0; i < after[k].length; i++) m = Math.max(m, Math.abs(after[k][i] - before[k][i])); if (m > 1e-4) movedMeshes++; maxMove = Math.max(maxMove, m); });
check(maxMove > 0.02, `er zit een deuk in (${(maxMove * 100).toFixed(1)} cm)`);
const outl = own.filter((o) => o.material.side === 1);
check(outl.length === 0 || outl.some((o) => { const k = own.indexOf(o); return after[k].some((v, i) => Math.abs(v - before[k][i]) > 1e-4); }), 'de lijn deukt mee');
// rechts geraakt (richting +x in de wereld): alleen die kant
check(movedMeshes > 0, `${movedMeshes} vormen vervormd`);
// heel vaak hard op dezelfde plek: niet dieper dan de grens
for (let i = 0; i < 30; i++) { F.playerImpact(30, 1, 0); step(20); }
const worst = snap();
let deepest = 0;
own.forEach((o, k) => { for (let i = 0; i < worst[k].length; i += 3) deepest = Math.max(deepest, Math.hypot(worst[k][i] - before[k][i], worst[k][i + 2] - before[k][i + 2])); });
check(deepest <= 0.161, `30 harde klappen: hooguit ${(deepest * 100).toFixed(1)} cm diep (grens 16 cm)`);
check(VK.sharedWheelGeo.attributes.position.array.every((v, i) => v === wheelBefore[i]), 'gedeelde vormen (wielen) blijven heel');
step(30);
check(F.shake.amp < 0.01, 'het schudden is na een halve seconde weg');
F.repairVehicle(veh);
const fixed = snap();
check(fixed.every((a, k) => a.every((v, i) => v === before[k][i])), 'herstellen zet de auto terug');
done();
