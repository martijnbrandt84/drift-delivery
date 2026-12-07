// Camera-test: in Downtown verstopt de bebouwing de auto (bijna) nooit (CLAUDE.md, Downtown: "lager", hoge panden
// alleen midden in een blok, nooit op een hoek). Draait tools/audits/camera-occlusion.mjs (de volgcamera over elke
// straat in beide richtingen en door elke bocht) en houdt de uitkomst onder een grens.
import { spawnSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import { check, done } from '../headless.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const r = spawnSync(process.execPath, [path.join(here, '..', 'audits', 'camera-occlusion.mjs')], { encoding: 'utf8', maxBuffer: 1 << 24 });
const out = (r.stdout || '') + (r.stderr || '');
const total = Number((out.match(/verstopt: ([\d.]+)%/) || [])[1]);
const routes = [...out.matchAll(/^\s+(\d+)%\s+(.+?)\s+<-/gm)].map((m) => ({ pct: Number(m[1]), name: m[2] }));
const worst = routes.reduce((a, b) => (b.pct > a.pct ? b : a), { pct: 0, name: '-' });
check(Number.isFinite(total), 'camera-meting gedraaid');
check(total <= 0.5, `auto verstopt ${total}% van de rijtijd (grens 0,5%)`);
check(worst.pct <= 5, `ergste route ${worst.pct}% (${worst.name}; grens 5%)`);
done();
