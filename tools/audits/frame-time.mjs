// Rekentijd per beeld (zonder tekenen): de spellogica (main.js-gameloop) en het bijwerken van de wereldmatrices
// (scene.updateMatrixWorld, wat three.js bij elk beeld doet), plus het doorlopen van de scene zoals de renderer
// dat doet bij het tekenen. Rijdend door het dorp.
import { loadGame, step, mod, key } from '../headless.mjs';

await loadGame();
const S = await mod('scene-setup');
const { game } = await mod('state');
step(30);
const N = 300;
key('KeyW');
let tLogic = 0, tMatrix = 0, tTraverse = 0, objects = 0;
for (let i = 0; i < N; i++) {
  if (i === 120) { key('KeyA'); }
  if (i === 160) { key('KeyA', false); }
  let t0 = performance.now ? process.hrtime.bigint() : 0n;
  step(1);
  let t1 = process.hrtime.bigint();
  S.scene.updateMatrixWorld();
  let t2 = process.hrtime.bigint();
  let n = 0;
  S.scene.traverseVisible(() => { n++; });
  let t3 = process.hrtime.bigint();
  tLogic += Number(t1 - t0) / 1e6;
  tMatrix += Number(t2 - t1) / 1e6;
  tTraverse += Number(t3 - t2) / 1e6;
  objects = n;
}
key('KeyW', false);
let all = 0, auto = 0;
S.scene.traverse((o) => { all++; if (o.matrixAutoUpdate) auto++; });
console.log(`per beeld: spellogica ${(tLogic / N).toFixed(2)} ms, matrices ${(tMatrix / N).toFixed(2)} ms, scene doorlopen ${(tTraverse / N).toFixed(2)} ms`);
console.log(`objecten in de scene: ${all} (${auto} met matrixAutoUpdate), zichtbaar doorlopen: ${objects}`);
console.log(`gereden naar ${game.playerVeh.root.position.x.toFixed(0)}, ${game.playerVeh.root.position.z.toFixed(0)}`);
