// De wereld bouwt op, de gameloop draait zonder fouten, en de seizoenswissel (herfst <-> winter) werkt.
import { loadGame, step, mod, check, done } from '../headless.mjs';

let err = null;
const ms = await loadGame();
console.log(`wereld opgebouwd in ${ms} ms`);
try { step(120); } catch (e) { err = e; }
check(!err, `120 beelden zonder fouten${err ? ': ' + err.message : ''}`);

const U = await mod('ui-controls');
const DS = await mod('drive-surface');
U.toggleChristmasLandscape();
try { step(60); } catch (e) { err = e; }
check(!err, 'winter: 60 beelden zonder fouten');
check(DS.getDriveHeightAndWaterState(-10, -20).onIce === true, 'winter: midden op het meer ligt ijs');
check(!DS.getDriveHeightAndWaterState(0, 380).onIce, 'winter: de zee is niet bevroren');
U.toggleChristmasLandscape();
try { step(60); } catch (e) { err = e; }
check(!err, 'terug naar de herfst zonder fouten');
check(!DS.getDriveHeightAndWaterState(-10, -20).onIce, 'herfst: geen ijs op het meer');
done();
