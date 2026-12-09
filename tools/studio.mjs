// Studio-beeld: één plek los renderen, zonder het hele eiland te tekenen (zie js/core/studio.js).
//   node studio.mjs motel                  -> vier beelden (voor, schuin, boven, dichtbij) in één png
//   node studio.mjs villa --views=voor,dichtbij --out=C:/pad/villa.png --size=1000x650
//   --extra=quality=3   extra parameters voor de pagina (hier: de laagste beeldkwaliteit, core/quality.js)
//   node studio.mjs -12,140,40             -> een vrije plek (x, z, straal), bijvoorbeeld in Downtown
// Start een eigen kleine webserver (niet de dev-server), één headless Chrome met software-rendering, wacht op het
// beeld en ruimt Chrome en het tijdelijke profiel altijd op (ook bij een fout of time-out).
import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn, execSync } from 'child_process';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const spec = args.find((a) => !a.startsWith('--'));
if (!spec) { console.log('gebruik: node studio.mjs <kavel|x,z,straal> [--views=voor,schuin,boven,dichtbij,achter] [--out=pad.png] [--size=1200x800]'); process.exit(1); }
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const views = opt('views', 'voor,schuin,boven,dichtbij');
const [W, H] = opt('size', '1200x800').split('x').map(Number);
const outDir = path.join(os.tmpdir(), 'pinewood-studio');
fs.mkdirSync(outDir, { recursive: true });
const out = path.resolve(opt('out', path.join(outDir, `${spec.replace(/[^a-z0-9_-]+/gi, '_')}.png`)));
const TIMEOUT = Number(opt('timeout', '240')) * 1000;

// kleine statische server op de repo; 'three' uit tools/node_modules (geen internet nodig)
const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };
const THREE_DIR = path.join(ROOT, 'tools', 'node_modules', 'three');
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  let file;
  if (u.startsWith('/__three/')) file = path.join(THREE_DIR, u.slice('/__three/'.length));
  else file = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  let body = fs.readFileSync(file);
  if (file.endsWith('index.html')) {
    // importmap naar de lokale three (sneller en zonder internet)
    body = body.toString().replace('https://unpkg.com/three@0.160.0/build/three.module.js', '/__three/build/three.module.js').replace('https://unpkg.com/three@0.160.0/examples/jsm/', '/__three/examples/jsm/');
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(body);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const CH = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => fs.existsSync(p));
if (!CH) { console.log('Chrome niet gevonden'); process.exit(1); }
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pw_studio_'));
if (fs.existsSync(out)) fs.rmSync(out);
const url = `http://127.0.0.1:${port}/index.html?studio=${encodeURIComponent(spec)}&shot=1&views=${views}&size=${W}x${H}${opt('extra', '') ? '&' + opt('extra', '') : ''}`;
const t0 = Date.now();
const chrome = spawn(CH, [
  '--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--mute-audio',
  `--user-data-dir=${profile}`, `--window-size=${W},${H}`, '--virtual-time-budget=600000', `--screenshot=${out}`, url
], { stdio: ['ignore', 'ignore', 'pipe'] });
let log = '';
chrome.stderr.on('data', (d) => { log += d; });
const killAll = () => {
  try {
    if (process.platform === 'win32') execSync(`taskkill /T /F /PID ${chrome.pid}`, { stdio: 'ignore' });
    else chrome.kill('SIGKILL');
  } catch { /* al weg */ }
};
const timer = setTimeout(() => { console.log(`time-out na ${TIMEOUT / 1000} s`); killAll(); }, TIMEOUT);
await new Promise((r) => chrome.on('exit', r));
clearTimeout(timer);
killAll();
server.close();
try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome laat soms even een slot achter */ }
const errs = log.split('\n').filter((l) => /CONSOLE.*(Error|error|Studio)/.test(l) && !/GPU stall|GL Driver/.test(l)).slice(0, 5);
errs.forEach((l) => console.log(l.replace(/^.*CONSOLE[^"]*"/, '').slice(0, 300)));
if (fs.existsSync(out)) console.log(`beeld: ${out} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
else { console.log('GEEN BEELD'); process.exitCode = 1; }
