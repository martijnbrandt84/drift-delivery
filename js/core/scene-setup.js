import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { markDynamic } from './static.js';

// =========================================================
// GEOPTIMALISEERDE RENDERER & SCENE
// =========================================================
export const scene = new THREE.Scene();
export const skyColors = {
  sunny: new THREE.Color(0xffcfa1),
  rain: new THREE.Color(0x9ab0c2),
  snow: new THREE.Color(0xdce8f2),
  xmas: new THREE.Color(0xc8dcf0),
  night: new THREE.Color(0x101829),
  nightWinter: new THREE.Color(0x162238)
};

scene.background = skyColors.sunny.clone();
scene.fog = new THREE.FogExp2(0xffcfa1, 0.0020);

export const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.2, 1500);

// Performance optimalisatie: powerPreference high-performance & gecapte pixelRatio (1.5)
// Headless (tools/): zonder browser een nep-renderer, zodat de tests de echte code kunnen laden
export const renderer = globalThis.__PINEWOOD_HEADLESS__
  ? { setSize() {}, setPixelRatio() {}, shadowMap: {}, domElement: document.createElement('canvas'), render() {}, info: { render: {} }, getContext: () => ({ isContextLost: () => false }) }
  : new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance',
    // studio (index.html?studio=...): het beeld blijft staan voor een schermafdruk
    preserveDrawingBuffer: typeof location !== 'undefined' && /[?&]studio=/.test(location.search) });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // Veel sneller dan PCFSoftShadowMap, én strakker voor Toon-stijl!
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
document.body.appendChild(renderer.domElement);

// =========================================================
// TOON SHADING, MERGED OUTLINES (VOOR 60FPS!) & HELPERS
// =========================================================
export const OUTLINE_HEX = 0x2b1810;

function createToonGradient() {
  const steps = new Uint8Array([84, 152, 216, 255]);
  const tex = new THREE.DataTexture(steps, steps.length, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

export const toonGradient = createToonGradient();

// Materialen worden gedeeld: dezelfde kleur met dezelfde instellingen geeft hetzelfde materiaal terug (minder
// materialen, en samengevoegde onderdelen kunnen zo verder samen, zie core/merge-static.js).
// AFSPRAAK: een gedeeld materiaal nooit achteraf aanpassen. Moet de kleur of iets anders tijdens het spel
// veranderen (seizoen, nacht), vraag dan een eigen exemplaar met { unique: true }; dubbelzijdig vraag je meteen
// aan met { side: THREE.DoubleSide }. Instellingen met een textuur of ander object krijgen altijd een eigen exemplaar.
const toonCache = new Map();
export function makeToonMat(colorHex, extra = {}) {
  const { unique, ...opts } = extra;
  const simple = !unique && Object.values(opts).every((v) => v === null || typeof v !== 'object');
  const key = simple ? `${colorHex}|${Object.keys(opts).sort().map((k) => `${k}=${opts[k]}`).join(',')}` : null;
  if (key && toonCache.has(key)) return toonCache.get(key);
  const mat = new THREE.MeshToonMaterial({
    color: colorHex,
    gradientMap: toonGradient,
    ...opts
  });
  if (key) { toonCache.set(key, mat); sharedMats.add(mat); }
  return mat;
}
const sharedMats = new WeakSet();
export const isSharedToonMat = (m) => sharedMats.has(m); // voor de test (tools/tests/merge.test.mjs)

export const outlineMat = new THREE.MeshBasicMaterial({
  color: OUTLINE_HEX,
  side: THREE.BackSide
});

// Kopie met per positie gemiddelde normalen (voor een dichte omlijning rond hoekige vormen)
function withSmoothNormals(geo) {
  const pos = geo.attributes.position;
  const sum = new Map();
  const key = (i) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
  const nrm = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    const s = sum.get(k) || [0, 0, 0];
    s[0] += nrm.getX(i); s[1] += nrm.getY(i); s[2] += nrm.getZ(i);
    sum.set(k, s);
  }
  const out = geo.clone();
  const on = out.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const s = sum.get(key(i));
    const l = Math.hypot(s[0], s[1], s[2]) || 1;
    on.setXYZ(i, s[0] / l, s[1] / l, s[2] / l);
  }
  return out;
}

// De lijn: een opgeblazen kopie van de vorm (alleen de achterkant zichtbaar). Hoekpunten die op dezelfde plek
// liggen maar bij verschillende vlakken horen (hoek van een blok, rand van een kegel of cilinder) schuiven samen
// langs één richting naar buiten: het gemiddelde van hun vlakrichtingen, zo lang gemaakt dat elk vlak de volle
// dikte opschuift (1 / kleinste cosinus, hooguit 2x). Zo blijft de lijn op hoeken dicht in plaats van open te
// vallen of te springen. Bij scherpe punten en randen (vlakken meer dan ~60 graden uit het gemiddelde: kegeltop, grasspriet,
// dunne vleugel) schuift elk punt gewoon langs zijn eigen normaal, anders wordt de lijn daar te dun. Bewaakt door tools/tests/outline-corners.test.mjs.
const CORNER_Q = 1e4;
function buildInflatedOutlineGeo(geometry, thickness) {
  const outGeo = geometry.clone();
  const pos = outGeo.attributes.position;
  const norm = outGeo.attributes.normal;
  if (!pos || !norm) return outGeo;
  const n = pos.count;
  // hoekpunten op dezelfde plek groeperen
  const groupOf = new Int32Array(n);
  const keyToGroup = new Map();
  let groups = 0;
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos.getX(i) * CORNER_Q)},${Math.round(pos.getY(i) * CORNER_Q)},${Math.round(pos.getZ(i) * CORNER_Q)}`;
    let g = keyToGroup.get(k);
    if (g === undefined) { g = groups++; keyToGroup.set(k, g); }
    groupOf[i] = g;
  }
  // per groep de verschillende vlakrichtingen (gelijke richtingen tellen één keer)
  const dirs = new Array(groups);
  for (let i = 0; i < n; i++) {
    const nx = norm.getX(i), ny = norm.getY(i), nz = norm.getZ(i);
    const l = Math.hypot(nx, ny, nz);
    if (!(l > 0)) continue;
    const g = groupOf[i];
    const list = dirs[g] || (dirs[g] = []);
    if (!list.some((d) => d[0] * nx + d[1] * ny + d[2] * nz > 0.9995 * l)) list.push([nx / l, ny / l, nz / l]);
  }
  const off = new Float32Array(groups * 3);
  const own = new Uint8Array(groups); // 1 = elk punt langs zijn eigen normaal
  for (let g = 0; g < groups; g++) {
    const list = dirs[g];
    if (!list) { own[g] = 1; continue; }
    if (list.length === 1) { off[g * 3] = list[0][0] * thickness; off[g * 3 + 1] = list[0][1] * thickness; off[g * 3 + 2] = list[0][2] * thickness; continue; }
    let ax = 0, ay = 0, az = 0;
    for (const d of list) { ax += d[0]; ay += d[1]; az += d[2]; }
    const al = Math.hypot(ax, ay, az);
    if (al < 0.35) { own[g] = 1; continue; } // vlakken bijna tegenover elkaar
    ax /= al; ay /= al; az /= al;
    let minDot = 1;
    for (const d of list) minDot = Math.min(minDot, d[0] * ax + d[1] * ay + d[2] * az);
    if (minDot < 0.5) { own[g] = 1; continue; } // scherpe punt of rand (kegeltop, grasspriet, vin): daar zou de lijn te dun worden
    const f = thickness / minDot;
    off[g * 3] = ax * f; off[g * 3 + 1] = ay * f; off[g * 3 + 2] = az * f;
  }
  for (let i = 0; i < n; i++) {
    const g = groupOf[i];
    if (own[g]) pos.setXYZ(i, pos.getX(i) + norm.getX(i) * thickness, pos.getY(i) + norm.getY(i) * thickness, pos.getZ(i) + norm.getZ(i) * thickness);
    else pos.setXYZ(i, pos.getX(i) + off[g * 3], pos.getY(i) + off[g * 3 + 1], pos.getZ(i) + off[g * 3 + 2]);
  }
  return outGeo;
}

export function createOutlinedMesh(geometry, material, thickness = 0.05, castShadow = true, receiveShadow = false) {
  const group = new THREE.Group();
  const main = new THREE.Mesh(geometry, material);
  main.castShadow = castShadow;
  main.receiveShadow = receiveShadow;
  group.add(main);

  if (thickness > 0) {
    const outline = new THREE.Mesh(buildInflatedOutlineGeo(geometry, thickness), outlineMat);
    outline.userData.olT = thickness; // voor core/detail-lod.js (dunne lijnen op afstand)
    group.add(outline);
  }
  group.userData.olT = thickness;
  return group;
}

// LIJNDIKTE (huisregel): de lijn is een vaste dikte in meters rond de vorm, en hoort te passen bij de maat van
// het onderdeel: ongeveer 0,03 x maat^0,45 (maat = meetkundig gemiddelde van breedte, hoogte en diepte), met
// 0,006 m voor de kleinste details en hooguit ~0,055 m voor gebouwen. Bij dieren schaalt outlineK dit mee.
// Let op: wordt een omlijnde vorm daarna ongelijk uitgerekt (mesh.scale), dan rekt de lijn mee en wordt hij aan
// de ene kant dik en aan de andere dun. Geef de vorm dan eerst zijn maat (geo.scale) of roep bakeOutlineScale aan.
// Hangt een lijn aan een bestaande mesh (als kind, zodat positie, draaiing, schaal en zichtbaarheid meegaan).
// Voor losse onderdelen die met new THREE.Mesh gemaakt zijn; de mesh zelf blijft hetzelfde object.
export function addOutline(mesh, thickness) {
  if (thickness > 0 && mesh.geometry) {
    const outline = new THREE.Mesh(buildInflatedOutlineGeo(mesh.geometry, thickness), outlineMat);
    outline.userData.olT = thickness; // voor core/detail-lod.js (dunne lijnen op afstand)
    mesh.add(outline);
  }
  return mesh;
}
// Platte vlakken (ramen, glas): een gewone lijn groeit alleen naar voren. Daarom een donkere rand: een iets groter
// vlak in lijnkleur, gelijk met het glas, dat het glas omlijst. Diepte via polygonOffset, zodat de rand altijd
// vóór de muur en het glas altijd vóór de rand getekend wordt. Het vlak ligt in het eigen x/y-vlak (PlaneGeometry).
const offsetVariants = new WeakMap();
const frameMat = new THREE.MeshBasicMaterial({ color: OUTLINE_HEX, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
export function addFrameOutline(mesh, thickness = null) {
  const g = mesh.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  const bb = g.boundingBox;
  const w = bb.max.x - bb.min.x;
  const h = bb.max.y - bb.min.y;
  const t = thickness ?? outlineFor(Math.sqrt(w * h));
  const frame = new THREE.Mesh(new THREE.PlaneGeometry(w + 2 * t, h + 2 * t), frameMat);
  frame.position.set((bb.min.x + bb.max.x) / 2, (bb.min.y + bb.max.y) / 2, bb.min.z - 0.002);
  // het glas zelf nog iets vóór de rand. Een gedeeld materiaal (makeToonMat) niet aanpassen: dan één variant
  // met die voorrang; een eigen materiaal (bijv. de ramen die 's nachts oplichten) wel direct.
  const m = mesh.material;
  if (m && !m.polygonOffset) {
    if (sharedMats.has(m)) {
      let v = offsetVariants.get(m);
      if (!v) {
        v = m.clone();
        Object.assign(v, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        offsetVariants.set(m, v);
      }
      mesh.material = v;
    } else Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  }
  mesh.add(frame);
  return mesh;
}
export function outlineFor(size) {
  return THREE.MathUtils.clamp(0.03 * Math.pow(Math.max(size, 0.001), 0.45), 0.006, 0.055);
}
// Verwerkt een ongelijke schaal van een omlijnde vorm (uit createOutlinedMesh) in de vorm zelf en legt de lijn
// opnieuw, zodat hij rondom even dik is. Spiegelen (negatieve schaal) laat hij ongemoeid.
export function bakeOutlineScale(group) {
  const s = group.scale;
  if (s.x < 0 || s.y < 0 || s.z < 0) return group;
  if (Math.abs(s.x - s.y) < 1e-6 && Math.abs(s.y - s.z) < 1e-6) return group;
  const [main, outline] = group.children;
  if (!main || !main.geometry) return group;
  const g = main.geometry.clone();
  g.applyMatrix4(new THREE.Matrix4().makeScale(s.x, s.y, s.z));
  main.geometry = g;
  if (outline && group.userData.olT > 0) outline.geometry = buildInflatedOutlineGeo(g, group.userData.olT);
  s.set(1, 1, 1);
  return group;
}

/**
 * PERFORMANCE BOOST: Voegt een array van sub-geometrieën samen tot 1 enkel BufferGeometry
 * én bakt alle outlines samen tot 1 enkele outline-mesh!
 */
// outlineMode 'outline': de vlakken blijven hoekig, maar de lijn schuift langs gemiddelde normalen naar buiten,
// zodat hij rond dunne of hoekige vormen dicht blijft (bijv. varens)
export function createMergedToonProp(parts, material, outlineThickness = 0.048, castShadow = true, outlineMode = null) {
  const mainGeos = [];
  const outGeos = [];

  parts.forEach(({ geo, matrix }) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(matrix);
    g.computeVertexNormals();
    mainGeos.push(g);

    if (outlineThickness > 0) {
      outGeos.push(buildInflatedOutlineGeo(outlineMode === 'outline' ? withSmoothNormals(g) : g, outlineThickness));
    }
  });

  const mergedMain = BufferGeometryUtils.mergeGeometries(mainGeos, false);
  const mergedOut = outlineThickness > 0 ? BufferGeometryUtils.mergeGeometries(outGeos, false) : null;

  return { mergedMain, mergedOut, material, castShadow };
}

export function instantiateBakedProp(baked) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(baked.mergedMain, baked.material);
  m.castShadow = baked.castShadow;
  g.add(m);
  if (baked.mergedOut) {
    g.add(new THREE.Mesh(baked.mergedOut, outlineMat));
  }
  return g;
}

export function setAlignedTransform(obj, x, y, z, yaw, pitch = 0) {
  obj.position.set(x, y, z);
  obj.rotation.order = 'YXZ';
  obj.rotation.set(pitch, yaw, 0);
}

export const christmasGroup = new THREE.Group();
christmasGroup.visible = false;
scene.add(christmasGroup);

// Materialen waarvan de kleur tijdens het spel verandert (seizoen, nacht, knipperlampjes). Het samenvoegen bakt de
// kleur van alle andere materialen in de hoekpunten (core/merge-static.js); deze blijven een eigen materiaal.
export const mutableMats = new Set();
export function markMutable(mat) { mutableMats.add(mat); return mat; }

export const seasonalSwaps = [];
export function registerSeasonalMat(autumnHex, winterHex, extra = {}) {
  const mat = markMutable(makeToonMat(autumnHex, { ...extra, unique: true })); // de kleur wisselt per seizoen: eigen exemplaar
  seasonalSwaps.push({
    mat,
    autumnColor: new THREE.Color(autumnHex),
    winterColor: new THREE.Color(winterHex)
  });
  return mat;
}

export const deciduousFoliageObjects = [];
export const pineSnowCapObjects = [];

// =========================================================
// DAG & NACHT BELICHTING + STERRENHEMEL + MAAN
// =========================================================
export const hemiLight = new THREE.HemisphereLight(0xffe7bf, 0x8f5d3b, 1.14);
scene.add(hemiLight);

// Zon/Maan licht volgt de speler strak met een 1024px shadowmap (supersnel én scherp rond je auto!)
export const sunLight = new THREE.DirectionalLight(0xffb96e, 1.95);
sunLight.castShadow = true;
sunLight.shadow.mapSize.width = 1024;
sunLight.shadow.mapSize.height = 1024;
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 260;
const sBound = 92;
sunLight.shadow.camera.left = -sBound;
sunLight.shadow.camera.right = sBound;
sunLight.shadow.camera.top = sBound;
sunLight.shadow.camera.bottom = -sBound;
sunLight.shadow.bias = -0.0008;
scene.add(sunLight);
markDynamic(sunLight); // beweegt (zie core/static.js)
scene.add(sunLight.target);
markDynamic(sunLight.target); // beweegt (zie core/static.js)

export const sunDisc = new THREE.Mesh(
  new THREE.SphereGeometry(48, 20, 20),
  new THREE.MeshBasicMaterial({ color: 0xfff0c4, fog: false })
);
// Ver weg en meebewegend met de speler (zie main.js) zodat je de zon op het grote eiland nooit "inhaalt"
export const SUN_DISC_OFFSET = new THREE.Vector3(470, 190, -510);
sunDisc.position.copy(SUN_DISC_OFFSET);
scene.add(sunDisc);
markDynamic(sunDisc); // beweegt (zie core/static.js)

// Sterrenhemel + Heldere Maan voor Nachtmodus!
export const nightSkyGroup = new THREE.Group();
nightSkyGroup.visible = false;
scene.add(nightSkyGroup);
markDynamic(nightSkyGroup); // beweegt (zie core/static.js)

export const moonDisc = new THREE.Mesh(
  new THREE.SphereGeometry(18, 20, 20),
  new THREE.MeshBasicMaterial({ color: 0xf4f8ff, fog: false })
);
// verder weg dan de wolken (world/sky.js), zodat ze ervoor langs drijven; zelfde schijnbare grootte als eerst
moonDisc.position.set(-180, 115, -210).multiplyScalar(2.7);
moonDisc.scale.setScalar(2.7);
nightSkyGroup.add(moonDisc);

const starCoords = new Float32Array(650 * 3);
for (let i = 0; i < 650; i++) {
  const theta = Math.random() * Math.PI * 2;
  const phi = Math.random() * Math.PI * 0.44;
  const rad = 860; // achter de wolken (world/sky.js)
  starCoords[i * 3] = Math.cos(theta) * Math.sin(phi) * rad;
  starCoords[i * 3 + 1] = Math.cos(phi) * rad + 50;
  starCoords[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * rad;
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starCoords, 3));
export const starPoints = new THREE.Points(
  starGeo,
  new THREE.PointsMaterial({ color: 0xfff9e6, size: 2.2 * (860 / 420), fog: false }) // zelfde grootte op het scherm als eerst (op 420 m)
);
nightSkyGroup.add(starPoints);

// Warme dorpsgloed in het stadje tijdens de nacht (1 enkel gedeeld PointLight i.p.v. 10 zware losse lampen -> 0 lag!)
export const townNightGlow = new THREE.PointLight(0xffb85c, 0, 85, 1.4);
townNightGlow.position.set(0, 8.5, 92);
scene.add(townNightGlow);

export const xmasTreeLight = new THREE.PointLight(0xffbe55, 0, 42);
xmasTreeLight.position.set(0, 7.5, 67);
scene.add(xmasTreeLight);

// Echte koplamp-bundel voor de auto van de speler in het donker!
export const playerHeadlight = new THREE.SpotLight(0xfff1c2, 0, 72, Math.PI * 0.24, 0.45, 1.1);
playerHeadlight.castShadow = false;
scene.add(playerHeadlight);
markDynamic(playerHeadlight); // beweegt (zie core/static.js)
scene.add(playerHeadlight.target);
markDynamic(playerHeadlight.target); // beweegt (zie core/static.js)
