import * as THREE from 'three';
import { scene, createOutlinedMesh } from '../core/scene-setup.js';
import { markDynamic } from '../core/static.js';

// =========================================================
// MINIGAME-PIJLEN: boven elk voertuig waarmee je een minigame start (raceauto, tractor, bezorgscooter) zweeft
// (ook het spuitvliegtuig: veh = { root, isActive }) een lichtgroene 3D-pijl die naar beneden wijst en rustig op en neer beweegt ("hier staat iets"). Zit je er zelf in, dan
// verdwijnt de pijl boven dat voertuig.
// =========================================================
const arrowMat = new THREE.MeshBasicMaterial({ color: 0x9cf06c });
const shaftGeo = new THREE.CylinderGeometry(0.28, 0.28, 1.0, 12);
const headGeo = new THREE.ConeGeometry(0.72, 0.95, 16);
headGeo.rotateX(Math.PI); // punt naar beneden

const markers = [];

// veh: voertuig (root, body); lift: hoogte van de pijlpunt boven de grond (boven het dak)
export function addMinigameMarker(veh, lift = 3.2) {
  const g = new THREE.Group();
  const shaft = createOutlinedMesh(shaftGeo, arrowMat, 0.05);
  shaft.position.y = 1.45;
  g.add(shaft);
  const head = createOutlinedMesh(headGeo, arrowMat, 0.05);
  head.position.y = 0.48;
  g.add(head);
  scene.add(g);
  markDynamic(g);
  markers.push({ veh, g, lift, phase: markers.length * 1.7 });
}

export function updateMinigameMarkers(elapsed, playerVeh, hideAll = false) {
  for (const m of markers) {
    const show = !hideAll && m.veh !== playerVeh && m.veh.root.visible && !(m.veh.isActive && m.veh.isActive());
    m.g.visible = show;
    if (!show) continue;
    const p = m.veh.root.position;
    // rustig deinen: ~1,6 s per keer op en neer, 0,4 m hoog
    m.g.position.set(p.x, p.y + m.lift + (0.5 - 0.5 * Math.cos(elapsed * 3.9 + m.phase)) * 0.4, p.z);
  }
}
