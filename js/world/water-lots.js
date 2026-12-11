import * as THREE from 'three';
import { lakeSamples, valleySamples, ringSamples, outerRoadDefs, riverCurves, VALLEY_POND, getDistToRivers } from './roads.js';
import { getNaturalGroundBase } from './landscape.js';

const timberTrailSamples = outerRoadDefs.find((d) => d.id === 'timber_trail').samples;
const foxRoadSamples = outerRoadDefs.find((d) => d.id === 'fox_lake_road').samples;
const southLinkSamples = outerRoadDefs.find((d) => d.id === 'south_link').samples;
const hospitalDriveSamples = outerRoadDefs.find((d) => d.id === 'hospital_drive').samples;
const capeRoadSamples = outerRoadDefs.find((d) => d.id === 'cape_road').samples;
const southShoreSamples = outerRoadDefs.find((d) => d.id === 'south_shore_drive').samples;
const northLinkSamples = outerRoadDefs.find((d) => d.id === 'north_link').samples;



// =========================================================
// WATERLOPEN & KAVELS (MET EXACTE RECHTHOEKIGE VLAKTE-ZONES)
// =========================================================
// Extra groei van Pinewood Lake per 10 graden (0 = oost, 90 = zuid/dorp), afgestemd op de vrije ruimte
// tot de meerweg: overal blijft minstens ~16 m oever over. Bij het dorp en in het zuidwesten blijft het gelijk.
const LAKE_GROW = [
  19, 16, 14, 15, 16, 15, 10, 2, 0, 0, 0, 6, 15, 20, 20, 20, 20, 20,
  20, 18, 11, 4, 0, 0, 0, 0, 0, 0, 3, 5, 7, 9, 12, 16, 18, 17
];
function lakeGrowAt(theta) {
  const n = LAKE_GROW.length;
  let t = (theta / (Math.PI * 2)) * n;
  t = ((t % n) + n) % n;
  const i1 = Math.floor(t);
  const f = t - i1;
  const p0 = LAKE_GROW[(i1 - 1 + n) % n];
  const p1 = LAKE_GROW[i1];
  const p2 = LAKE_GROW[(i1 + 1) % n];
  const p3 = LAKE_GROW[(i1 + 2) % n];
  // Catmull-Rom: vloeiende oeverlijn zonder knikken
  const v = 0.5 * ((2 * p1) + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f);
  return Math.max(0, v);
}

export function getLakeShoreRadius(theta) {
  // Noordelijke helft flink groter (daar ligt de meerweg ver genoeg weg); zuidkant bij het dorp blijft gelijk
  const northGrow = Math.pow(Math.max(0, -Math.sin(theta)), 0.8) * 14;
  return 47 + Math.sin(theta * 2 - 0.4) * 6.0 + Math.cos(theta * 3 + 1.1) * 4.5 + Math.sin(theta * 5) * 1.8 + northGrow + lakeGrowAt(theta);
}

// Vuurtoreneiland: wat verder het (grotere) meer in, met vrij water rondom
export const SANDBAR_ISLAND = { x: 30, z: 2, r: 12 };

// Rivieren worden nu in roads.js gedefinieerd (nodig om bruggen op de nieuwe wegen automatisch te plaatsen)
export { riverCurves, VALLEY_POND, getDistToRivers };

export const ruralLots = [
  { netSamples: lakeSamples, u: 0.825, outward: true, dist: 17.5, type: 'cabin', yawOff: -0.1 },
  { netSamples: lakeSamples, u: 0.895, outward: true, dist: 18.0, type: 'house_red', yawOff: 0.1 },
  { netSamples: valleySamples, u: 0.16, outward: true, dist: 18.0, type: 'cabin', yawOff: 0.05 },
  // (het rode huis aan de valleiweg bij u 0,28 stond waar nu Business ligt, naast de bioscoop; weggehaald)
  // Politiebureau (Sheriff's Office, ontwerp P1) tussen het dorp en het vliegveld, op de plek waar ook de school stond
  {
    netSamples: valleySamples, u: 0.36, outward: true, dist: 19.0, type: 'police', yawOff: 0,
    drivewayStopShort: 8.9, flatElevOffset: -0.12, drivewayLX: 9.0, // inrit tussen de bezoekersvakken en de sally port
    flatBox: { minLX: -15, maxLX: 35, minLZ: -20, maxLZ: 12, blend: 10 }
  },
  // Pinewood Garden Center met café, aan de kustweg in het zuidwesten (landinwaarts)
  {
    netSamples: ringSamples, near: [-213, 199], outward: false, dist: 25.0, type: 'garden', name: 'PINEWOOD GARDEN CENTER', yawOff: 0,
    drivewayStopShort: 16.9, flatElevOffset: -0.1, // inrit tot de rijbaan tussen de rijen (lz 8,1)
    flatBox: { minLX: -34, maxLX: 36, minLZ: -29, maxLZ: 16, blend: 24 }
  },
  // Lobster shack aan de kustweg (noordkust, oostkant): grindplein met oprit en zes parkeervakken, een pad de kaap op;
  // de inrit ligt precies tegenover de aansluiting van de North Link (het wordt een kruispunt)
  {
    netSamples: ringSamples, near: [111.85, -222.12], outward: true, dist: 15.5, type: 'fishstall', name: 'LOBSTER SHACK', yawOff: 0,
    drivewayStopShort: 5.0, flatElevOffset: -0.1,
    flatBox: { minLX: -17, maxLX: 14, minLZ: -9, maxLZ: 5.5, blend: 10 } // het plein; de weide ligt op de kaap erachter (north-pier.js)
  },
  // Pinewood Community Hospital (ontwerp H2) aan het eind van Hospital Drive: de keerlus is de afzetplek, de inrit
  // loopt van de lus recht naar de rijbaan langs de gevel (places/hospital.js)
  {
    // Hospital Drive loopt zonder keerlus het terrein op: de weg buigt op het eind naar het noorden en komt recht op
    // de ingang uit (een T op de rijbaan langs de gevel, onder de overkapping). Recht op de weg erachter (yawAbs), met
    // ~30 m bos ertussen; de heuveltop ligt bij de ingang en zakt naar het westen weg; breed, flauw talud
    netSamples: hospitalDriveSamples, near: [5, 386.5], atRoadEnd: true, yawAbs: 0, dist: 9.3, type: 'hospital', name: 'PINEWOOD COMMUNITY HOSPITAL', yawOff: 0,
    noDriveway: true, flatElevOffset: -0.12,
    flatBox: { minLX: -26, maxLX: 53, minLZ: -21, maxLZ: 17, blend: 26 }
  },
  // Sunset Point (ontwerp U2, picknickplek met paviljoen) aan het eind van Cape Road op de westkaap: het kavel ligt
  // rond de keerlus (lokaal 0,0; +z langs de weg terug, -z naar de rotsen van de punt). Geen inrit: het
  // parkeerhofje sluit direct op de weg aan (places/sunset-point.js)
  {
    netSamples: capeRoadSamples, near: [-432, -20], atRoadEnd: true, dist: 0, type: 'viewpoint', name: 'SUNSET POINT', yawOff: 0,
    noDriveway: true, flatElevOffset: -0.1,
    flatBox: { minLX: -21, maxLX: 18.5, minLZ: -10, maxLZ: 26.5, blend: 10 }
  },
  // Tankstation NORTH STAR (ontwerp M3 zonder wasstraat, compact) aan de North Link, tegenover Pinewood Mall (oostkant van de weg). Twee inritten:
  // links naar de rijbaan voor de winkel, rechts naast de luifel (places/gas-station.js)
  {
    netSamples: northLinkSamples, near: [90, -104], outward: true, dist: 22, type: 'gas', name: 'NORTH STAR', yawOff: 0,
    drivewayStopShort: 13.6, drivewayLX: -4.5, extraDrivewayLX: [18.5], flatElevOffset: -0.1,
    flatBox: { minLX: -26, maxLX: 27, minLZ: -20, maxLZ: 17, blend: 12 }
  },
  // Pinewood School met basketbalveld, aan de South Link tegenover het politiebureau (aan de rand van het dorp)
  {
    netSamples: southLinkSamples, near: [74, 194], outward: true, dist: 20.5, type: 'school', name: 'PINEWOOD SCHOOL', yawOff: 0,
    drivewayStopShort: 10.4, flatElevOffset: -0.12, drivewayLX: 10.0, // inrit tussen het busvak en het basketbalveld; tot net op het asfalt (voorrand lz 10,7)
    flatBox: { minLX: -35, maxLX: 38.5, minLZ: -33, maxLZ: 13, blend: 22 }
  },

  // Supermarkt & Pinewood Mall op het vlakke noordoostelijke stuk van de meerweg (u=0.055, vlakke weg!).
  // flatBox legt het hele winkelcentrum én de hele parkeerplaats tot aan de wegrand 100% waterpas.
  {
    netSamples: lakeSamples,
    u: 0.055,
    outward: true,
    dist: 35.0, // de weg ligt op lz 35; ervoor een groene strook met de zuil
    type: 'store',
    yawOff: 0,
    // Brede geasfalteerde inrit van de weg tot in de achterste rijbaan van de parkeerplaats (rand lz 22,9), in het
    // verlengde van het middelste rijpad, voor het entreepaviljoen van de mall (places/mall.js)
    drivewayStopShort: 16.5,
    drivewayLX: 6.65,
    flatElevOffset: -0.06,
    flatBox: { minLX: -29.0, maxLX: 42.0, minLZ: -40.0, maxLZ: 24.0, blend: 12.0 }
  },

  // Huizen en hutten langs de kustweg en het bospad (near = wereldpunt, u wordt opgezocht)
  { netSamples: ringSamples, near: [-257, -118], outward: true, dist: 18.0, type: 'cabin', yawOff: 0.05 },
  { netSamples: ringSamples, near: [-190, -224], outward: false, dist: 18.0, type: 'cabin', yawOff: -0.08 },
  { netSamples: ringSamples, near: [40, -262], outward: true, dist: 18.0, type: 'house_blue', yawOff: 0.06 },
  { netSamples: ringSamples, near: [302, 95], outward: false, dist: 17.5, type: 'house_yellow', yawOff: -0.05 },
  // Moose Lake Lodge (places/lodge.js): hotel met voorplein in het bos, het meer ligt aan de overkant van de weg
  {
    netSamples: ringSamples, near: [262, 125], outward: true, dist: 30.0, type: 'lodge', name: 'MOOSE LAKE LODGE', tag: 'moose_lodge',
    yawOff: 0.0, drivewayStopShort: 18.6, flatElevOffset: -0.05,
    flatBox: { minLX: -24, maxLX: 24, minLZ: -18, maxLZ: 20, blend: 12 }
  },
  // Huizen langs de nieuwe Fox Lake Road
  { netSamples: foxRoadSamples, near: [140, -27], outward: true, dist: 17.5, type: 'house_blue', yawOff: 0.05 },
  { netSamples: foxRoadSamples, near: [192, -45], outward: true, dist: 17.5, type: 'cabin', yawOff: -0.05 },
  // Huizen en blokhutten langs South Shore Drive (het nieuwe zuidelijke land): verspreid, de meeste aan de landkant,
  // één blokhut aan de zeekant
  { netSamples: southShoreSamples, near: [162, 323], outward: false, dist: 17.5, type: 'house_yellow', yawOff: 0.04 },
  { netSamples: southShoreSamples, near: [137, 378], outward: false, dist: 18.0, type: 'cabin', yawOff: -0.06 },
  { netSamples: southShoreSamples, near: [-65, 483], outward: true, dist: 18.0, type: 'cabin', yawOff: 0.05 },
  { netSamples: southShoreSamples, near: [-105, 373], outward: false, dist: 17.5, type: 'house_blue', yawOff: -0.04 },
  { netSamples: southShoreSamples, near: [-113, 340], outward: false, dist: 18.0, type: 'house_red', yawOff: 0.06 },

  // Grote villa aan Moose Lake (met zwembad en oprijlaan)
  { netSamples: ringSamples, near: [200, 240], outward: false, dist: 22.0, type: 'villa', yawOff: 0.0, padRadius: 28, blendRadius: 40, frontLine: 13.6,
    // In- en uitrit: twee inritten van de weg naar de twee poorten (kavel-lokaal lx, lz van de poort)
    gateDriveways: [[-20.5, 6.5], [20.5, 5.5]] }, // beide inritten lopen ver het perceel op: links ligt de weg lager, rechts hoger (flauwe helling)
  { netSamples: ringSamples, near: [-55, 320], outward: false, dist: 18.0, type: 'house_red', yawOff: -0.06 },
  { netSamples: ringSamples, near: [-130, 303], outward: false, dist: 18.0, type: 'cabin', yawOff: 0.08 },

  // Fastfood-diner langs de strandboulevard (parkeerplaats sluit direct aan op de weg)
  {
    netSamples: ringSamples,
    near: [30, 321],
    outward: false,
    dist: 22.0,
    type: 'diner',
    drivewayStopShort: 14.0,
    yawOff: 0,
    flatElevOffset: -0.06,
    flatBox: { minLX: -32, maxLX: 12.5, minLZ: -19, maxLZ: 18.5, blend: 12 }
  },

  // Bioscoop net ten oosten van het stadje, aan de meerweg
  {
    netSamples: lakeSamples,
    u: 0.392,
    outward: true,
    dist: 31.0,
    type: 'cinema',
    name: 'PINEWOOD CINEMA',
    yawOff: 0,
    drivewayStopShort: 18.0,
    flatElevOffset: -0.05,
    flatBox: { minLX: -15, maxLX: 15, minLZ: -14, maxLZ: 20, blend: 12 }
  },

  // PINE COFFEE: losse drive-thru koffiekiosk aan de Prairie Road, met uitzicht op Moose Lake
  {
    netSamples: outerRoadDefs.find((d) => d.id === 'prairie_road').samples,
    near: [170, 130],
    outward: false,
    dist: 17.0,
    type: 'coffee',
    name: 'PINE COFFEE',
    yawOff: 0,
    drivewayStopShort: 8.2, // tot net op de voorrand van het plein (lz 8,8)
    drivewayLX: 3.6, // inrit helemaal rechts (rand van het plein), de parkeervakken links aan de voorkant van het plein
    flatElevOffset: -0.1,
    flatBox: { minLX: -13, maxLX: 12, minLZ: -11, maxLZ: 11, blend: 12 }
  },
  // Tweede PINE COFFEE aan de Pine River Road (op weg naar het motel), aan de bosrand tegenover de rivier: zelfde
  // kiosk en huisstijl, eigen indeling (variant 'river', places/diner.js)
  {
    netSamples: outerRoadDefs.find((d) => d.id === 'pine_river_road').samples,
    near: [-26, -160],
    outward: true,
    dist: 17.0,
    type: 'coffee',
    variant: 'river',
    name: 'PINE COFFEE',
    yawOff: 0,
    drivewayStopShort: 7.4,
    drivewayLX: 3.6,
    flatElevOffset: -0.1,
    flatBox: { minLX: -18, maxLX: 12, minLZ: -11, maxLZ: 11, blend: 12 }
  },

  // Klein vliegveld met startbaan naar het westen, aan de zuidelijke verbindingsweg
  {
    netSamples: outerRoadDefs.find((d) => d.id === 'south_link').samples,
    near: [84, 222],
    outward: true,
    dist: 22.0,
    type: 'airfield',
    name: 'PINEWOOD AIRFIELD',
    yawOff: -0.5,
    drivewayStopShort: 11.7, // tot net op het parkeerterrein (voorrand lz 12,2, flight.js)
    flatElevOffset: -0.05,
    flatBox: { minLX: -35, maxLX: 19, minLZ: -134, maxLZ: 14, blend: 16 },
    // alleen het platform met de gebouwen en de startbaan (lx -12..0) zelf vlak; het land ernaast mag gewoon glooien
    flatBoxes: [
      { minLX: -35, maxLX: 19, minLZ: -30, maxLZ: 14 },
      { minLX: -16, maxLX: 4, minLZ: -134, maxLZ: -16 }
    ]
  },

  // Strandcamping aan de noordkust (tussen kustweg en strand)
  {
    netSamples: ringSamples,
    near: [-112, -270],
    outward: true,
    dist: 30.0,
    type: 'motel',
    name: 'NORTH BEACH MOTEL',
    drivewayStopShort: 19.0, // alleen de monding: het motel legt zelf recht asfalt tot lz 20,5 (attractions.js MOTEL)
    drivewayLX: 11.7, // rechts naast de vakken, tussen het grasveld en het kantoor
    yawOff: 0,
    flatElevOffset: -0.05,
    flatBox: { minLX: -17, maxLX: 24, minLZ: -17, maxLZ: 20, blend: 12 }
  },

  // Zagerij langs het Timber Trail
  {
    netSamples: timberTrailSamples,
    near: [-196, -64],
    outward: false,
    dist: 26.0,
    type: 'sawmill',
    name: 'TIMBER MILL',
    yawOff: 0,
    flatElevOffset: -0.05,
    flatBox: { minLX: -18, maxLX: 18, minLZ: -16, maxLZ: 20, blend: 12 }
  },

  // Onderstation (O2 compact, 14 x 10 m) aan het Timber Trail bij de zagerij: hier begint het elektriciteitsnet
  // (world/power-grid.js, places/substation.js); in het bos, grindinrit tot aan de poort
  {
    netSamples: timberTrailSamples,
    near: [-180.6, -102.6],
    outward: true,
    dist: 14.0,
    type: 'substation',
    name: 'SUBSTATION',
    yawOff: 0,
    drivewayStopShort: 5.2,
    flatElevOffset: 0.05,
    flatBox: { minLX: -9, maxLX: 9, minLZ: -7.5, maxLZ: 9, blend: 8 }
  },

  // Herfstkermis naast de valleiweg
  {
    netSamples: valleySamples,
    u: 0.085,
    outward: true,
    dist: 40.0,
    type: 'fair',
    name: 'PINEWOOD FAIR',
    yawOff: 0,
    flatElevOffset: -0.05,
    flatBox: { minLX: -27, maxLX: 27, minLZ: -25, maxLZ: 34, blend: 14 }
  },

  // Tweede boerderij (Sunny Acres) op de oostelijke vlakte
  {
    netSamples: ringSamples,
    near: [292, -14],
    outward: false,
    dist: 52.0,
    type: 'farm',
    name: 'SUNNY ACRES',
    variant: 'wheat',
    yawOff: 0,
    flatElevOffset: -0.04,
    // Het erf ligt op de hoogte van het natuurlijke land (de weg ligt hier op een rug, veel hoger);
    // de akkers volgen het land en lopen af van de weg naar de boerderij
    yardFromNatural: true,
    raiseYard: true,
    blendOuter: 30,
    terrainBox: { minLX: -40, maxLX: 40, minLZ: -42, maxLZ: 0 },
    flatBox: { minLX: -40, maxLX: 40, minLZ: -42, maxLZ: 40, blend: 16 },
    // het land glooit (terrain.js); alleen onder elk gebouwgroepje een vlak erfje: [lx, lz, halve breedte, halve diepte]
    farmPads: [[9, -9.5, 16, 8.5], [34.5, -25, 5.5, 5.5], [-22, -6, 8, 7.5], [14, 6, 6, 4.5], [-34, -10, 2.5, 2.5]],
    farmSpots: {},
    drivewayStopShort: 44 // de oprit van de weg stopt hier; daarna het eigen pad van de boerderij (farm.js)
  },

  // Grote Amerikaanse Boerderij op het brede, vlakke zuidwestelijke vallei-plateau (u=0.70, ver afgelegen van het dorp!).
  // flatBox legt zowel de schuur, silo's, het boerenhuis als alle 3 de maisvelden 100% waterpas.
  {
    netSamples: valleySamples,
    u: 0.70,
    outward: true,
    dist: 44.0,
    type: 'farm',
    name: 'PINEWOOD FARM',
    variant: 'corn',
    yawOff: 0,
    flatElevOffset: 0.9,
    raiseYard: true,
    blendOuter: 36,
    // Alleen het erf met de gebouwen wordt vlak gemaakt; de akkers ervoor volgen de natuurlijke glooiing
    terrainBox: { minLX: -40, maxLX: 40, minLZ: -40, maxLZ: 2 },
    flatBox: { minLX: -40, maxLX: 40, minLZ: -40, maxLZ: 36, blend: 15.0 },
    farmPads: [[-4, -29, 11, 10.5], [15, -9, 6.5, 5.5], [30, -7, 8, 7], [-12, -6.5, 3.8, 5.5]],
    drivewayStopShort: 36,
    // tractor (oogst-minigame) bij de loods, met het maaibord naar de akker achter; kippen bij het kippenhok
    farmSpots: { tractor: [13, -17.5, Math.PI], coop: [-10, -1.5] } // kippen scharrelen bij het hok voor de windmolen
  }
];

// Vaste opritbreedtes (afspraak):
//  - 5,0 m  woonhuizen, blokhutten en de villa (privé, één auto tegelijk)
//  - 6,8 m  publieke bestemmingen: twee auto's kunnen elkaar passeren
//  - 6,8 m  ook de boerderijen (breder oogde te groot op het erf)
//  - 8,8 m  groot verkeer: mall en zagerij (vrachtwagens)
// Een perceel kan de inrit opzij schuiven met drivewayLX (lokaal, langs de weg), bv. naar het midden van een parkeerplein.
const DRIVEWAY_WIDE = ['store', 'sawmill'];
const DRIVEWAY_PUBLIC = ['gas', 'hospital', 'cinema', 'diner', 'coffee', 'police', 'motel', 'school', 'garden', 'fishstall', 'airfield', 'fair', 'lodge']; // boerderijen niet: die hebben ook een woonhuis (woonhuismaat)
// Grindopritten krijgen de kleur van het erf/plein waar ze op uitkomen (geen naad tussen oprit en erf)
const DRIVEWAY_COLOR = { farm: 0xb8a386, sawmill: 0xc2ab88, fair: 0xc2ab88, airfield: 0xb8b4ac, fishstall: 0xcdb894, lodge: 0xc2ab88, substation: 0xb8b4ac };
export function drivewayHalfWidth(type) {
  if (DRIVEWAY_WIDE.includes(type)) return 4.4;
  if (DRIVEWAY_PUBLIC.includes(type)) return 3.4;
  return 2.5;
}
export const driveways = [];

ruralLots.forEach((lot) => {
  if (lot.near) {
    let best = 0;
    let bestD = Infinity;
    lot.netSamples.forEach((smp, i) => {
      const d = (smp.x - lot.near[0]) ** 2 + (smp.z - lot.near[1]) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    });
    lot.u = best / (lot.netSamples.length - 1);
  }
  const idx = Math.min(lot.netSamples.length - 1, Math.round(lot.u * (lot.netSamples.length - 1)));
  const rs = lot.netSamples[idx];
  const dotOut = rs.x * rs.nx + rs.z * rs.nz;
  const outSign = dotOut >= 0 ? 1 : -1;
  const side = lot.outward ? outSign : -outSign;

  lot.roadX = rs.x + rs.nx * side * (rs.halfWidth - 0.35);
  lot.roadZ = rs.z + rs.nz * side * (rs.halfWidth - 0.35);
  lot.roadY = rs.y;
  lot.x = rs.x + rs.nx * side * lot.dist;
  lot.z = rs.z + rs.nz * side * lot.dist;
  lot.y = Math.max(1.15, rs.y + (lot.flatElevOffset ?? 0.15));
  if (lot.yardFromNatural && lot.terrainBox) {
    // Erfhoogte = gemiddelde natuurlijke hoogte onder het erf (niet de weghoogte)
    const tb = lot.terrainBox;
    const yaw0 = Math.atan2(-rs.nx * side, -rs.nz * side) + lot.yawOff;
    const cx = rs.x + rs.nx * side * lot.dist;
    const cz = rs.z + rs.nz * side * lot.dist;
    const c = Math.cos(yaw0);
    const s = Math.sin(yaw0);
    let sum = 0;
    let n = 0;
    for (let lx = tb.minLX; lx <= tb.maxLX; lx += 4) {
      for (let lz = tb.minLZ; lz <= tb.maxLZ; lz += 4) {
        sum += getNaturalGroundBase(cx + lx * c + lz * s, cz - lx * s + lz * c);
        n++;
      }
    }
    lot.y = Math.max(1.6, sum / n + 0.3);
  }
  lot.yaw = Math.atan2(-rs.nx * side, -rs.nz * side) + lot.yawOff;
  if (lot.atRoadEnd) {
    // Kavel aan het eind van een weg (de weg loopt het terrein op, geen inrit): de weg komt op lokaal (0, dist) aan;
    // yawAbs zet de richting vast (bijv. recht op een weg erachter), anders kijkt het kavel de weg in
    const e = lot.netSamples[lot.netSamples.length - 1];
    const p = lot.netSamples[Math.max(0, lot.netSamples.length - 8)];
    lot.yaw = lot.yawAbs ?? Math.atan2(p.x - e.x, p.z - e.z);
    lot.x = e.x - Math.sin(lot.yaw) * lot.dist;
    lot.z = e.z - Math.cos(lot.yaw) * lot.dist;
    lot.roadX = e.x;
    lot.roadZ = e.z;
    lot.roadY = e.y;
    lot.y = Math.max(1.15, e.y + (lot.flatElevOffset ?? 0.15));
  }

  if (lot.gateDriveways) {
    // Meerdere inritten: van het dichtstbijzijnde wegpunt (wegrand) recht naar elke poort
    const cy = Math.cos(lot.yaw);
    const sy = Math.sin(lot.yaw);
    lot.gateDriveways.forEach(([glx, glz]) => {
      const gx = lot.x + glx * cy + glz * sy;
      const gz = lot.z - glx * sy + glz * cy;
      // vanaf de poort (lz = 13,5) recht naar voren lopen tot net op de weg
      const roadMargin = (px, pz) => {
        let bm = Infinity;
        let bs = null;
        lot.netSamples.forEach((smp) => {
          const d = Math.hypot(smp.x - px, smp.z - pz) - smp.halfWidth;
          if (d < bm) { bm = d; bs = smp; }
        });
        return { m: bm, smp: bs };
      };
      let ex = gx;
      let ez = gz;
      let hit = roadMargin(ex, ez);
      for (let lz = 13.5; lz < 40 && hit.m > -0.35; lz += 0.1) {
        ex = lot.x + glx * cy + lz * sy;
        ez = lot.z - glx * sy + lz * cy;
        hit = roadMargin(ex, ez);
      }
      driveways.push({
        x1: ex,
        y1: hit.smp.y,
        z1: ez,
        x2: gx,
        y2: lot.y,
        z2: gz,
        halfWidth: 2.5, // zelfde 5,0 m als de grindstrook van de villa
        asphalt: false,
        noMesh: true
      });
    });
  } else if (!lot.noDriveway) {
    // inrit eventueel opzij geschoven langs de lokale lx-as (cos(yaw), -sin(yaw)); extraDrivewayLX geeft een tweede
    // inrit (tankstation: in bij de ene, uit bij de andere)
    [lot.drivewayLX ?? 0, ...(lot.extraDrivewayLX || [])].forEach((dlx, k) => {
      const offX = Math.cos(lot.yaw) * dlx;
      const offZ = -Math.sin(lot.yaw) * dlx;
      let ri = idx;
      const precise = !!lot.extraDrivewayLX; // alleen bij meer inritten: elke inrit op zijn eigen wegpunt
      if (precise) {
        // het wegpunt bij deze inrit (de weg kan hier al een bocht maken)
        let bd = Infinity;
        lot.netSamples.forEach((smp, i) => {
          const d = (smp.x - (rs.x + offX)) ** 2 + (smp.z - (rs.z + offZ)) ** 2;
          if (d < bd) { bd = d; ri = i; }
        });
      }
      const rk = lot.netSamples[ri];
      const x2 = rs.x + rs.nx * side * (lot.dist - (lot.drivewayStopShort ?? 0)) + offX;
      const z2 = rs.z + rs.nz * side * (lot.dist - (lot.drivewayStopShort ?? 0)) + offZ;
      driveways.push({
        x1: !precise ? lot.roadX + offX : rk.x + rk.nx * side * (rk.halfWidth - 0.35),
        y1: !precise ? lot.roadY : rk.y,
        z1: !precise ? lot.roadZ + offZ : rk.z + rk.nz * side * (rk.halfWidth - 0.35),
        x2,
        y2: lot.type === 'farm' ? lot.roadY : lot.y, // boerderij: de oprit stopt vlak na de weg
        z2,
        halfWidth: drivewayHalfWidth(lot.type),
        color: DRIVEWAY_COLOR[lot.type],
        roadSamples: lot.netSamples, // de weg waar de oprit op aansluit (voor een nette monding, ook vlak bij een kruispunt)
        roadIdx: ri,
        asphalt: lot.type === 'hospital' || lot.type === 'store' || lot.type === 'cinema' || lot.type === 'coffee' || lot.type === 'police' || lot.type === 'diner' || lot.type === 'motel' || lot.type === 'school' || lot.type === 'garden' || lot.type === 'gas'
      });
    });
  }
});

// Hulpfunctie: afstand van wereldpunt (x, z) tot een meegedraaide flatBox van een kavel (0 = binnen het vlakke plateau)
export function getLotFlatBoxDist(x, z, lot) {
  if (!lot.flatBox) return Infinity;
  const dx = x - lot.x;
  const dz = z - lot.z;
  const s = Math.sin(lot.yaw);
  const c = Math.cos(lot.yaw);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;

  const fb = lot.flatBox;
  const outX = lx < fb.minLX ? fb.minLX - lx : lx > fb.maxLX ? lx - fb.maxLX : 0;
  const outZ = lz < fb.minLZ ? fb.minLZ - lz : lz > fb.maxLZ ? lz - fb.maxLZ : 0;
  return Math.hypot(outX, outZ);
}