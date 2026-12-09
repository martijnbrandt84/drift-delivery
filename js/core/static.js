// =========================================================
// VASTZETTEN VAN STILSTAANDE OBJECTEN (prestaties)
// three.js rekent elk beeld de positie van ALLE objecten opnieuw uit, ook van huizen en hekken die nooit bewegen.
// Na het opbouwen van de wereld zet freezeStatic() alles vast wat niet beweegt; three.js slaat die objecten
// daarna elk beeld over.
//
// AFSPRAAK: alles wat kan bewegen of draaien (dieren, voertuigen, deeltjes, draaiende onderdelen zoals een
// molen of zaagblad, lichten die de speler volgen) wordt bij het maken gemarkeerd met markDynamic(obj).
// Voertuigen en omver te rijden objecten komen uit hun eigen lijsten (zie main.js). De test
// tools/tests/static.test.mjs controleert dat niets wat vaststaat ooit beweegt.
// =========================================================
const dynamic = new WeakSet();

export function markDynamic(...objs) {
  objs.forEach((o) => { if (o) dynamic.add(o); });
  return objs[0];
}
export const isDynamic = (o) => dynamic.has(o);

// Een kind dat later aan een vastgezet object wordt toegevoegd: het pad naar boven weer laten bijwerken
function unfreezeOnAdd(o) {
  const add = o.add;
  o.add = function (...children) {
    const r = add.apply(this, children);
    for (let p = this; p; p = p.parent) p.matrixWorldAutoUpdate = true;
    children.forEach((c) => c.updateMatrixWorld(true));
    return r;
  };
}

// Samengevoegde stukken (core/merge-static.js): een object dat losgemaakt wordt krijgt zijn eigen meshes terug
// en zijn stuk in het samengevoegde mesh wordt ingeklapt; bij het terugzetten andersom.
function splitFromMerged(o) {
  const parts = o.userData.mergedParts;
  if (!parts || o.userData.mergedSplit) return;
  o.userData.mergedSplit = true;
  for (const p of parts) {
    p.parent.add(p.src);
    const pos = p.geo.attributes.position;
    if (!p.saved) p.saved = pos.array.slice(p.start * 3, (p.start + p.count) * 3);
    pos.array.fill(0, p.start * 3, (p.start + p.count) * 3);
    pos.addUpdateRange(p.start * 3, p.count * 3); // alleen dit stuk opnieuw naar de videokaart
    pos.needsUpdate = true;
  }
}
function rejoinMerged(o) {
  const parts = o.userData.mergedParts;
  if (!parts || !o.userData.mergedSplit) return;
  o.userData.mergedSplit = false;
  for (const p of parts) {
    if (p.src.parent) p.src.parent.remove(p.src);
    const pos = p.geo.attributes.position;
    pos.array.set(p.saved, p.start * 3);
    pos.addUpdateRange(p.start * 3, p.count * 3);
    pos.needsUpdate = true;
  }
}

// Een vastgezet object laten bewegen (bijv. een boom die omver gereden wordt) ...
export function thaw(o) {
  if (!o) return;
  splitFromMerged(o);
  o.matrixAutoUpdate = true;
  for (let p = o; p; p = p.parent) p.matrixWorldAutoUpdate = true;
}
// ... en weer vastzetten als het stilstaat op zijn oude plek (bijv. een boom die weer rechtop staat)
export function refreeze(o) {
  if (!o || dynamic.has(o)) return;
  o.updateMatrix();
  o.updateMatrixWorld(true);
  o.matrixAutoUpdate = false;
  o.matrixWorldAutoUpdate = false;
  rejoinMerged(o);
}

// Zet alles onder root vast wat niet (via een voorouder of nakomeling) als bewegend is gemarkeerd.
// extra: nog meer bewegende objecten (bijv. uit de voertuiglijsten).
export function freezeStatic(root, extra = []) {
  extra.forEach((o) => { if (o) dynamic.add(o); });
  root.updateMatrixWorld(true);
  const subtreeDynamic = new WeakSet();
  const scan = (o) => {
    let d = dynamic.has(o);
    for (const c of o.children) if (scan(c)) d = true;
    if (d) subtreeDynamic.add(o);
    return d;
  };
  scan(root);
  const stats = { frozen: 0, skippedSubtrees: 0, skippedObjects: 0 };
  const freeze = (o) => {
    if (dynamic.has(o)) return; // dit object en alles eronder blijft gewoon meebewegen
    o.matrixAutoUpdate = false;
    stats.frozen++;
    if (!subtreeDynamic.has(o)) {
      // niets eronder beweegt: three.js hoeft deze hele tak niet meer te bekijken
      o.matrixWorldAutoUpdate = false;
      unfreezeOnAdd(o);
      stats.skippedSubtrees++;
      o.traverse(() => stats.skippedObjects++);
      return;
    }
    o.children.forEach(freeze);
  };
  root.children.forEach(freeze);
  // de wortel (de scene) beweegt zelf nooit; anders dwingt three.js elk beeld alles eronder alsnog bij te werken
  root.matrixAutoUpdate = false;
  return stats;
}
