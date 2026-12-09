// =========================================================
// STUDIO: één plek los bekijken, zonder het hele eiland te tekenen.
//   index.html?studio=motel            de plek van het kavel 'motel' (ook 'coffee/river', 'villa', 'store', ...)
//   index.html?studio=-12,140,40       een vrije plek: x, z en straal (bijvoorbeeld in Downtown); een vierde getal
//                                      draait de kijkrichting (graden; 180 = vanaf het noorden kijken)
//   index.html?studio=motel@12,8,14    een stukje van een kavel: lot-lokaal midden (lx, lz) en straal
//   &shot=1                            vier vaste beelden in één raster (voor tools/studio.mjs), anders rondkijken
//                                      met de muis (slepen = draaien, rechts slepen = schuiven, wiel = zoomen)
//   &views=voor,schuin,boven,dichtbij  welke vaste beelden (standaard alle vier)
// De wereld wordt gewoon opgebouwd (zodat alles klopt), maar er draait geen gameloop en alles buiten de plek
// wordt verborgen: tekenen kost dan maar een fractie. Zie ARCHITECTURE.md (Studio).
// =========================================================
import { toggleNightMode } from './ui-controls.js';
import { updateWindowLights } from './window-lights.js';
import * as THREE from 'three';
import { scene, camera, renderer, sunLight } from './scene-setup.js';
import { ruralLots } from '../world/water-lots.js';
import { sunDirection } from './ui-controls.js';
import { getTerrainHeight } from '../world/terrain.js';
import { setTimeOfDay, setWeatherIndex } from './ui-controls.js';
import { skyDebug } from '../world/sky.js';
import { placeSky } from '../world/ambience.js';

export const studioParam = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('studio') : null;

// plek: middelpunt (wereld), draaiing (voorkant = naar de weg) en straal
function resolveSpot(spec) {
  const nums = spec.split(',').map(Number);
  if (nums.length >= 2 && nums.every((n) => Number.isFinite(n))) {
    return { x: nums[0], z: nums[1], yaw: ((nums[3] || 0) * Math.PI) / 180, r: nums[2] || 30, y: null };
  }
  // motel@11.7,10,14: een stukje van het kavel (lot-lokaal midden lx, lz en straal)
  const [lotSpec, sub] = spec.split('@');
  const [type, variant] = lotSpec.split('/');
  const lot = ruralLots.find((l) => l.type === type && (!variant || l.variant === variant || (l.name || '').toLowerCase().replace(/ /g, '-') === variant));
  if (!lot) throw new Error(`Studio: geen kavel '${spec}'. Bekend: ${[...new Set(ruralLots.map((l) => l.type + (l.variant ? '/' + l.variant : '')))].join(', ')}`);
  // middelpunt van het terrein (lot-lokaal), straal tot de hoeken plus wat rand
  let cx = 0, cz = 0, r = 30;
  if (lot.flatBox) {
    const b = lot.flatBox;
    cx = (b.minLX + b.maxLX) / 2;
    cz = (b.minLZ + b.maxLZ) / 2;
    r = Math.hypot(b.maxLX - b.minLX, b.maxLZ - b.minLZ) / 2 + 6;
  } else if (lot.type === 'villa') {
    cz = -4; r = 36;
  }
  if (sub) [cx, cz, r] = sub.split(',').map(Number);
  const c = Math.cos(lot.yaw), s = Math.sin(lot.yaw);
  return { x: lot.x + cx * c + cz * s, z: lot.z - cx * s + cz * c, yaw: lot.yaw, r, y: lot.roadY };
}

// alles wat niet bij de plek hoort verbergen; grote groepen (het dorp, het bos) per onderdeel bekijken
function prune(area, r) {
  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  let hidden = 0;
  const visit = (o) => {
    if (o.isLight || o.isCamera || o.name === 'sky') return; // de lucht volgt de camera (world/sky.js)
    if (o.isInstancedMesh && o.computeBoundingBox) o.computeBoundingBox();
    box.setFromObject(o);
    if (box.isEmpty()) return;
    if (!box.intersectsBox(area)) { o.visible = false; hidden++; return; }
    box.getSize(size);
    if (!o.isMesh && o.children.length && (size.x > 4 * r || size.z > 4 * r)) o.children.slice().forEach(visit);
  };
  scene.children.slice().forEach(visit);
  return hidden;
}

export function runStudio(spec) {
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot') === '1';
  const spot = resolveSpot(spec);
  const gy = spot.y ?? Math.max(0, getTerrainHeight(spot.x, spot.z)); // vrije plek: op de hoogte van het terrein
  const area = new THREE.Box3(new THREE.Vector3(spot.x - spot.r * 1.15, -1e4, spot.z - spot.r * 1.15), new THREE.Vector3(spot.x + spot.r * 1.15, 1e4, spot.z + spot.r * 1.15));
  const hidden = prune(area, spot.r);

  // &night=1: avond (ramen aan en uit, core/window-lights.js)
  if (params.get('night') === '1') { toggleNightMode(); updateWindowLights(Number(params.get('t') || 37), true); }
  // &weather=0..3 (zonnig, regen, sneeuw, mist), &hour=0..24, &aurora=1 (noorderlicht forceren): voor de lucht
  if (params.get('weather') !== null) setWeatherIndex(Number(params.get('weather')));
  if (params.get('hour') !== null) setTimeOfDay(Number(params.get('hour')));
  if (params.get('aurora') === '1') skyDebug.forceAurora = true;
  // alleen het canvas laten zien (menu, laadscherm en HUD weg)
  for (const el of document.body.children) if (el !== renderer.domElement && el.tagName !== 'SCRIPT') el.style.display = 'none';
  // zon en schaduw op de plek (normaal volgt de zon de speler)
  sunLight.position.set(spot.x + sunDirection.x * 95, gy + sunDirection.y * 95, spot.z + sunDirection.z * 95);
  sunLight.target.position.set(spot.x, gy, spot.z);
  sunLight.target.updateMatrixWorld();
  scene.updateMatrixWorld(true);

  // lot-lokaal naar wereld (voorkant +z = naar de weg)
  const c = Math.cos(spot.yaw), s = Math.sin(spot.yaw);
  const W = (lx, ly, lz) => new THREE.Vector3(spot.x + lx * c + lz * s, gy + ly, spot.z - lx * s + lz * c);
  const R = spot.r;
  const VIEWS = {
    voor: { pos: W(0, R * 0.35, R * 1.35), at: W(0, 3, 0), fov: 50 },
    schuin: { pos: W(R * 0.95, R * 0.6, R * 1.05), at: W(0, 2, 0), fov: 50 },
    boven: { pos: W(0, R * 2.3, 0.01), at: W(0, 0, 0), fov: 50 },
    dichtbij: { pos: W(-R * 0.45, R * 0.22, R * 0.6), at: W(0, 3, -R * 0.15), fov: 50 },
    achter: { pos: W(-R * 0.8, R * 0.5, -R * 1.2), at: W(0, 2, 0), fov: 50 }
  };
  // rijcamera's: de auto staat op de plek en rijdt naar lokaal +z (de hoek uit de opdracht); vergelijken van
  // camerastanden (hoogte, afstand, kijkpunt boven en voor de auto)
  const RIJ = { rij0: [11.4, 19.5, 1.85, 0], rij1: [7.5, 16, 1.5, 10], rij2: [10, 17, 1.5, 16], rij3: [4.8, 11.5, 1.3, 8] };
  Object.entries(RIJ).forEach(([n, [h, d, ly, a]]) => { VIEWS[n] = { pos: W(0, h, -d), at: W(0, ly, a), fov: 52 }; });
  const names = (params.get('views') || 'voor,schuin,boven,dichtbij').split(',').filter((n) => VIEWS[n]);

  if (shot) {
    // logo's en borden met een SVG laden asynchroon: eerst even wachten, dan pas tekenen
    setTimeout(() => renderShot(), Number(params.get('wait') || 2500));
    return;
  }
  function renderShot() {
    // maat uit de opdracht (&size=1200x800); headless Chrome geeft niet altijd de echte venstermaat door
    const [Wd, Hd] = (params.get('size') || `${window.innerWidth}x${window.innerHeight}`).split('x').map(Number);
    renderer.setPixelRatio(1);
    renderer.setSize(Wd, Hd);
    const cols = names.length > 1 ? 2 : 1;
    const rows = Math.ceil(names.length / cols);
    const w = Math.floor(Wd / cols), h = Math.floor(Hd / rows);
    renderer.setScissorTest(true);
    names.forEach((n, i) => {
      const v = VIEWS[n];
      const x = (i % cols) * w, y = Hd - (Math.floor(i / cols) + 1) * h;
      camera.position.copy(v.pos);
      camera.lookAt(v.at);
      camera.fov = v.fov;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      placeSky(camera.position.x, camera.position.z, 0, Number(params.get('t') || 37)); // lucht rond de camera
      renderer.setViewport(x, y, w, h);
      renderer.setScissor(x, y, w, h);
      renderer.render(scene, camera);
      const lab = document.createElement('div');
      lab.textContent = n;
      lab.style.cssText = `position:fixed;left:${x + 8}px;top:${Math.floor(i / cols) * h + 6}px;font:600 14px Segoe UI,Arial;color:#2a1810;background:#fde3c4cc;padding:1px 6px;border-radius:4px;z-index:9`;
      document.body.appendChild(lab);
    });
    // het WebGL-beeld als gewone afbeelding neerzetten: de schermafdruk van headless Chrome neemt een
    // WebGL-canvas niet altijd mee
    const img = document.createElement('img');
    img.src = renderer.domElement.toDataURL('image/png');
    img.style.cssText = `position:fixed;left:0;top:0;width:${Wd}px;height:${Hd}px;z-index:1`;
    document.body.appendChild(img);
    renderer.domElement.style.display = 'none';
    document.title = `STUDIO KLAAR (${hidden} verborgen)`;
  }

  // rondkijken in de eigen browser (met de videokaart): orbit rond de plek, alleen tekenen als er iets verandert
  import('three/addons/controls/OrbitControls.js').then(({ OrbitControls }) => {
    const v = VIEWS[names[0]] || VIEWS.schuin;
    camera.position.copy(v.pos);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(v.at);
    controls.update();
    const draw = () => renderer.render(scene, camera);
    controls.addEventListener('change', draw);
    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      draw();
    });
    // vaste beelden onder de cijfertoetsen
    window.addEventListener('keydown', (e) => {
      const k = Number(e.key) - 1;
      const n = Object.keys(VIEWS)[k];
      if (!n) return;
      camera.position.copy(VIEWS[n].pos);
      controls.target.copy(VIEWS[n].at);
      controls.update();
      draw();
    });
    draw();
    document.title = `Studio: ${spec}`;
  });
}
