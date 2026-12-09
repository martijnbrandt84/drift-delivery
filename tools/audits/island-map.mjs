// Kaartje van het hele eiland uit de echte terreinhoogtes en wegen (geen 3D-render, dus licht): zee, strand, land
// naar hoogte en de wegen. Gebruik: node audits/island-map.mjs uit.ppm (2 m per pixel, de hele wereld).
import fs from 'fs';
import { loadGame, mod } from '../headless.mjs';
await loadGame();
const T = await mod('terrain'); const R = await mod('roads'); const L = await mod('landscape');
const S = 2, X0 = -530, Z0 = -420, N = 530;
const buf = Buffer.alloc(N * N * 3);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = X0 + i * S, z = Z0 + j * S; const h = T.getTerrainHeight(x, z); const k = (j * N + i) * 3;
  let c;
  if (h < R.WATER_LEVEL) c = h < -3 ? [46, 110, 140] : [74, 164, 192];
  else if (h < 0.9) c = [226, 200, 142];
  else { const t = Math.min(1, h / 14); c = [130 - 40 * t, 175 - 40 * t, 95 - 30 * t]; }
  buf[k] = c[0]; buf[k + 1] = c[1]; buf[k + 2] = c[2];
}
for (const n of R.allRoadNetworks) for (const q of n.samples) {
  const i = Math.round((q.x - X0) / S), j = Math.round((q.z - Z0) / S);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue; const k = (jj * N + ii) * 3; buf[k] = 50; buf[k + 1] = 40; buf[k + 2] = 35; }
}
fs.writeFileSync(process.argv[2], Buffer.concat([Buffer.from(`P6 ${N} ${N} 255\n`), buf]));
process.exit(0);
