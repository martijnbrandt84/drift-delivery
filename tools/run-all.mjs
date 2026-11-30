// Draait alle tests in tools/tests, elk in een eigen proces (een verse wereld per test).
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'tests');
const only = process.argv[2];
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.test.mjs') && (!only || f.includes(only))).sort();
let failed = 0;
for (const f of files) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [path.join(dir, f)], { encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024 });
  const ok = r.status === 0;
  if (!ok) failed++;
  console.log(`${ok ? 'GESLAAGD' : 'MISLUKT '}  ${f}  (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  const lines = (r.stdout + r.stderr).split('\n').filter((l) => l.trim() && (!ok || l.startsWith('  ') || /^\w.*:/.test(l) === false));
  if (!ok) lines.slice(-40).forEach((l) => console.log('    ' + l));
}
console.log(failed ? `\n${failed} van ${files.length} tests mislukt` : `\nalle ${files.length} tests geslaagd`);
process.exitCode = failed ? 1 : 0;
