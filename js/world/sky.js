// =========================================================
// LUCHT (ronde 6): koepel met kleurverloop, geschilderde wolken en (zelden) noorderlicht.
// - Koepel: aan de horizon precies de mistkleur (scene.background, dus naadloos met de mist en de perzikkleurige
//   lucht van altijd), naar boven rustig naar een eigen tint per weer en tijd van de dag (skyState.zen in
//   core/ui-controls.js), met een gloed rond de zon bij zonsondergang.
// - Wolken: geschilderd zoals in een tekenfilm (afspraak eigenaar, december 2026; bolle wolken met inktlijn
//   afgewezen; zachte wazige vlakken ook): platte effen vlekken met een scherpe, bobbelige rand, iets lichter dan
//   de lucht (half doorzichtig), zonder lijn, in een eigen
//   koepel vóór zon, maan en sterren (die gaan erachter langs). Hoeveel en welke kleur volgt het weer en de tijd
//   (skyState.cloud, skyState.cover): zonnig wat slierten, regen vol en grijs, sneeuw veel en licht, mist geen.
// - Noorderlicht: zelden (een op de zes heldere nachten), zachte groene gordijnen die rustig golven.
// Alles schaalt met quality.skyK (binnen de kijkafstand, core/quality.js). Kost 3 tekenopdrachten.
// =========================================================
import * as THREE from 'three';
import { scene, camera } from '../core/scene-setup.js';
import { markDynamic } from '../core/static.js';
import { quality } from '../core/quality.js';
import { skyState, sunDirection } from '../core/ui-controls.js';

const skyGroup = new THREE.Group();
skyGroup.name = 'sky';
scene.add(skyGroup);
markDynamic(skyGroup);

// ---------- koepel ----------
const domeUniforms = {
  uHorizon: { value: new THREE.Color() },
  uZenith: { value: new THREE.Color() },
  uMid: { value: new THREE.Color() },
  uGlow: { value: new THREE.Color(0xffa36b) },
  uGlowAmt: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }
};
const dome = new THREE.Mesh(
  new THREE.SphereGeometry(1, 32, 16),
  new THREE.ShaderMaterial({
    uniforms: domeUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uHorizon; uniform vec3 uZenith; uniform vec3 uMid; uniform vec3 uGlow; uniform float uGlowAmt; uniform vec3 uSunDir;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        // onderste ~2 graden precies de mistkleur, daarboven rustig naar de tint van boven
        // via een lichte tussentint, zodat perzik en blauw niet grijs mengen
        float t = smoothstep(0.03, 0.42, d.y);
        vec3 col = mix(mix(uHorizon, uMid, smoothstep(0.0, 0.5, t)), uZenith, smoothstep(0.5, 1.0, t));
        // gloed rond de zon (zonsondergang), laag aan de hemel het sterkst
        float g = pow(max(dot(d, normalize(uSunDir)), 0.0), 6.0) * (1.0 - t * 0.6);
        col = mix(col, uGlow, g * uGlowAmt);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`
  })
);
dome.renderOrder = -10; // als eerste, de rest erover
dome.frustumCulled = false;
skyGroup.add(dome);

// ---------- wolken ----------
// Geschilderde wolken (zoals in een tekenfilm): platte, zachte vlakken met golvende randen, iets lichter dan de
// lucht, zonder lijn. Ze zitten in een eigen koepel binnen de maan, de zon en de sterren, zodat die erachter
// verdwijnen. Hoeveel (uCover) en welke kleur volgen het weer en de tijd (skyState in core/ui-controls.js).
const CLOUD_R = 640; // m; maan ~810, zon ~700, sterren ~860
const cloudUniforms = {
  uColor: { value: new THREE.Color() },
  uShade: { value: new THREE.Color() },
  uCover: { value: 0 },
  uAlpha: { value: 0.7 },
  uTime: { value: 0 }
};
const cloudDome = new THREE.Mesh(
  new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.5),
  new THREE.ShaderMaterial({
    uniforms: cloudUniforms,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform vec3 uShade; uniform float uCover; uniform float uAlpha; uniform float uTime;
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 2; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.32; } // bobbelige, ronde randen
        return v;
      }
      void main() {
        vec3 d = normalize(vDir);
        // vlak boven het eiland: naar de horizon toe worden de wolken platter en kleiner
        vec2 p = d.xz / (d.y + 0.65) * 5.0;
        p.y *= 1.3; // iets uitgerekt: brede, platte vlekken
        p += vec2(uTime * 0.004, uTime * 0.0015); // langzaam drijven
        // vervormd, zodat de randen golven en krullen
        vec2 q = vec2(noise(p * 0.6), noise(p * 0.6 + vec2(5.2, 1.3)));
        float n = fbm(p + q * 0.6);
        float th = mix(0.66, 0.34, uCover);
        // naar de horizon krimpen de vlekken weg (geen rechte snijlijn)
        th += (1.0 - smoothstep(0.0, 0.1, d.y)) * 0.2;
        // harde rand (zoals een getekende vlek), alleen een pixel antialiasing
        float w = fwidth(n) * 0.8;
        float a = smoothstep(th - w, th + w, n);
        // twee tinten (zoals een getekende wolk): de lichte tint is dezelfde vlek, iets kleiner en naar boven
        // geschoven; onderaan blijft een donkerdere rand over
        vec2 up = normalize(d.xz + 1e-4) * 0.16; // in dit vlak ligt de horizon naar buiten: verder = lager
        float n2 = fbm(p + up + q * 0.6);
        float w2 = fwidth(n2) * 0.8;
        float hi = smoothstep(th + 0.03 - w2, th + 0.03 + w2, n2);
        gl_FragColor = vec4(mix(uShade, uColor, hi), a * uAlpha);
        #include <colorspace_fragment>
      }`
  })
);
cloudDome.renderOrder = 5; // na zon, maan en sterren
cloudDome.frustumCulled = false;
skyGroup.add(cloudDome);

// ---------- noorderlicht ----------
const auroraUniforms = { uTime: { value: 0 }, uAmt: { value: 0 } };
const auroraGeo = (() => {
  const g = new THREE.PlaneGeometry(1, 1, 96, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5; // 0..1 langs de boog
    const v = p.getY(i) + 0.5; // 0 onder, 1 boven
    const a = -0.75 + u * 1.5 + Math.sin(u * 7.0) * 0.05; // boog door het noorden
    const R = 820 + Math.sin(u * 4.0) * 40;
    p.setXYZ(i, Math.sin(a) * R, 150 + v * 190, -Math.cos(a) * R);
  }
  g.computeBoundingSphere();
  return g; // uv van het vlak: x langs de boog, y de hoogte
})();
const aurora = new THREE.Mesh(auroraGeo, new THREE.ShaderMaterial({
  uniforms: auroraUniforms,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
  fog: false,
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform float uTime; uniform float uAmt;
    varying vec2 vUv;
    void main() {
      float x = vUv.x; float y = vUv.y;
      // gordijnen die rustig golven
      float w = sin(x * 38.0 + uTime * 0.35 + sin(x * 9.0 - uTime * 0.2) * 2.2) * 0.5 + 0.5;
      w *= sin(x * 11.0 - uTime * 0.15) * 0.35 + 0.65;
      // onderkant scherp, naar boven uitvagend; aan de uiteinden zacht weg
      float v = smoothstep(0.0, 0.08, y) * (1.0 - smoothstep(0.25, 1.0, y));
      float ends = smoothstep(0.0, 0.12, x) * (1.0 - smoothstep(0.88, 1.0, x));
      float i = w * v * ends;
      vec3 col = mix(vec3(0.25, 1.0, 0.55), vec3(0.85, 0.35, 0.8), smoothstep(0.45, 0.95, y));
      gl_FragColor = vec4(col * i * uAmt * 0.45, 1.0);
      #include <colorspace_fragment>
    }`
}));
aurora.frustumCulled = false;
aurora.visible = false;
aurora.renderOrder = -5;
skyGroup.add(aurora);

const WHITE = new THREE.Color(1, 1, 1);
export const SKY_CLOUD_R = CLOUD_R;
let auroraNight = false;
let wasNight = false;
export const skyDebug = { forceAurora: false };

// Per beeld (core/ui-controls.js heeft skyState al bijgewerkt)
export function updateSky(dt, elapsed) {
  const k = quality.skyK;
  skyGroup.position.set(camera.position.x, 0, camera.position.z);
  dome.scale.setScalar(900 * k);
  domeUniforms.uHorizon.value.copy(scene.background);
  domeUniforms.uZenith.value.copy(skyState.zen);
  domeUniforms.uMid.value.copy(scene.background).lerp(WHITE, 0.32 * skyState.dayFactor).lerp(skyState.zen, 0.25);
  domeUniforms.uGlowAmt.value = skyState.golden * 0.55;
  domeUniforms.uSunDir.value.set(sunDirection.x, Math.max(0.02, skyState.sunHeight * 0.5), sunDirection.z);

  // wolken
  cloudDome.scale.setScalar(CLOUD_R * k);
  cloudDome.position.y = camera.position.y; // midden op ooghoogte: d.y is dan de echte hoek boven de horizon
  aurora.scale.setScalar(k);
  cloudUniforms.uColor.value.copy(skyState.cloud);
  cloudUniforms.uShade.value.copy(skyState.cloud).lerp(skyState.zen, 0.45).multiplyScalar(0.86); // donkere onderrand
  cloudUniforms.uCover.value = skyState.cover;
  cloudUniforms.uAlpha.value = THREE.MathUtils.lerp(0.5, 0.75, skyState.dayFactor);
  cloudUniforms.uTime.value = elapsed;
  cloudDome.visible = skyState.cover > 0.01;

  // noorderlicht: bij het begin van elke nacht één keer loten
  const night = skyState.dayFactor < 0.3;
  if (night && !wasNight) auroraNight = Math.random() < 1 / 6;
  wasNight = night;
  const clear = skyState.cover < 0.7; // zonnig (0.66) telt als helder; regen en sneeuw niet
  const want = (auroraNight || skyDebug.forceAurora) && night && clear ? 1 : 0;
  auroraUniforms.uAmt.value += (want - auroraUniforms.uAmt.value) * Math.min(1, dt * 0.4);
  if (skyDebug.forceAurora && night && clear) auroraUniforms.uAmt.value = 1;
  auroraUniforms.uTime.value = elapsed;
  aurora.visible = auroraUniforms.uAmt.value > 0.01;
}
