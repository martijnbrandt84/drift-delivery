// =========================================================
// RAMEN DIE 'S AVONDS AAN EN UIT GAAN (ronde 5, en minder tekenopdrachten in ronde 1)
// Elk raam met warmWindowMat of winkelglas (glassShopMat) krijgt een eigen nummer (attribuut winId, 0..1). De shader beslist per raam of het licht
// aan is: per raam een eigen ritme (elke 9-23 s een nieuwe kans, ~70% aan), een op de tien verlichte ramen heeft de
// tv aan (blauwig, rustig flakkerend), een kwart de luxaflex dicht (horizontale lamellen). Uit is donker glas. Overdag gewoon het glas.
// Omdat aan/uit nu in de shader zit, hoeven de ramen geen eigen mesh meer te zijn: ze worden per vak samengevoegd
// (core/merge-static.js houdt winId vast via material.userData.keepAttributes).
// Ramen met een ander materiaal (de kiosk) gaan nog als los mesh aan en uit (world/ambience.js).
// =========================================================
import * as THREE from 'three';

export const windowUniforms = { uWinNight: { value: 0 }, uWinTime: { value: 0 } };

// Voor het samenvoegen aanroepen. Geeft het aantal ramen dat nu via de shader loopt.
// mats: de materialen van de ramen (warmWindowMat, het winkelglas); glas met zo'n materiaal dat geen avondraam is,
// heeft geen winId en blijft gewoon glas.
export function prepareWindowLights(windows, mats) {
  let n = 0;
  for (const w of windows) {
    if (!mats.includes(w.mesh.material)) continue;
    const g = w.mesh.geometry;
    // gulden-snede-reeks: buren krijgen ver uit elkaar liggende nummers; 0 = geen raam
    const id = (1 + Math.floor(((n++ * 0.6180339887) % 1) * 4094)) / 4096; // veelvoud van 1/4096 (zie de shader)
    g.setAttribute('winId', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(id), 1));
    w.shader = true;
  }
  mats.forEach((mat) => patchMaterial(mat));
  return n;
}

function patchMaterial(mat) {
  mat.userData.keepAttributes = ['winId'];
  mat.customProgramCacheKey = () => 'window-lights';
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, windowUniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float winId;\nvarying float vWinId;\nvarying float vWinY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWinId = winId;\nvWinY = (modelMatrix * vec4(transformed, 1.0)).y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying float vWinId;
varying float vWinY;
uniform float uWinNight;
uniform float uWinTime;
float winHash(float x) { return fract(sin(x) * 43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
if (vWinId > 0.0 && uWinNight > 0.5) {
  // afronden: het doorgegeven nummer wijkt per pixel een fractie af, de hash zou daar strepen van maken
  float wid = floor(vWinId * 4096.0 + 0.5) / 4096.0;
  float period = 9.0 + 14.0 * winHash(wid * 127.1);
  float slot = floor(uWinTime / period + winHash(wid * 311.7) * 7.0);
  float r = winHash(slot * 12.9898 + wid * 78.233);
  if (r < 0.3) diffuseColor.rgb = vec3(0.035, 0.045, 0.07);
  else if (r < 0.37) {
    float f = winHash(floor(uWinTime * 4.0) * 45.1 + wid * 91.3);
    diffuseColor.rgb = vec3(0.32, 0.45, 0.95) * (0.7 + 0.3 * f);
  } else if (r < 0.55) {
    // luxaflex: horizontale lamellen om de 14 cm; ver weg (lamel kleiner dan een pixel) een egale tint, geen flikkering
    float sy = vWinY / 0.14;
    float aa = fwidth(sy);
    float slat = smoothstep(0.66 - aa, 0.66 + aa, fract(sy));
    float shade = mix(1.0 - 0.55 * slat, 1.0 - 0.55 * 0.34, clamp(aa * 2.0 - 0.5, 0.0, 1.0));
    diffuseColor.rgb *= shade;
  }
}`);
  };
  mat.needsUpdate = true;
}

export function updateWindowLights(elapsed, night) {
  windowUniforms.uWinTime.value = elapsed;
  windowUniforms.uWinNight.value = night ? 1 : 0;
}
