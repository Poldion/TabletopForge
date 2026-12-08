// Kartenbauer: Maße der Schiffsteile, deren Größe von der Variante v abhängt (Mast, Bugspriet, Riemen, Wanten …).
// Gemeinsam für die Zeichnungen (gen/assets-ship.js) und den Generator (gen/ship.js) – o.size(t) kennt nur die
// Größe der Variante 0. Längen werden in halben Feldern (35 px) als v gespeichert.

const HALF = 35;
const clampV = (v, lo, hi, def) => {
  const n = Math.round(Number(v) || 0);
  return n >= lo && n <= hi ? n : def;
};

/** Mast mit Rah: v = 2 × Rahlänge in halben Feldern (2…30) + 1 bei Lateinrah (schräg, längs des Schiffs). */
export const mastV = (len, lateen = false) => 2 * Math.max(2, Math.min(30, Math.round(len / HALF))) + (lateen ? 1 : 0);
export const mastInfo = (v) => {
  const n = Math.abs(Math.round(Number(v) || 0)) % 64;
  return { lateen: n % 2 === 1, len: clampV(n >> 1, 2, 30, 8) * HALF };
};

/** Längen in halben Feldern je Teil: [kleinste, größte, Voreinstellung]. */
const LEN = {
  bowsprit: [6, 26, 12],
  oar: [4, 20, 10],
  gangplank: [3, 10, 5],
  shrouds: [2, 8, 4],
  fallenMast: [8, 44, 20],
  hullRibs: [4, 12, 6],
  galleySpur: [3, 10, 6],
  grapple: [3, 10, 5],
  mooringLine: [3, 24, 8],
  tentacle: [4, 12, 8],
  beakhead: [3, 8, 5],
  sternGallery: [3, 18, 6],
  fightingTop: [3, 8, 4],
  sternBench: [3, 12, 5],
};
/** Variante für eine Länge in px (auf halbe Felder gerundet). */
export const lenV = (t, px) => {
  const [lo, hi] = LEN[t];
  return Math.max(lo, Math.min(hi, Math.round(px / HALF)));
};
/** Länge in px einer Variante. */
export const lenOf = (t, v) => {
  const [lo, hi, def] = LEN[t];
  return clampV(v, lo, hi, def) * HALF;
};

/** Ladeluke: 0 = 1×1 zu, 1 = 2×2 zu, 2 = 2×3 zu, 3 = 2×2 offen mit Leiter, 4 = 1×1 offen mit Leiter. */
export const HATCHES = [[70, 70], [140, 140], [140, 210], [140, 140], [70, 70]];
/** Beiboot: 0 = Jolle (1 × 2,5 Felder), 1 = Großboot (1,5 × 5). */
export const BOATS = [[70, 175], [105, 350]];

/** Feste Zeichengrößen der übrigen Schiffsteile (px bei s = 1). */
export const SHIP_ITEMS = {
  mastFish: [70, 150], mastTrunk: [54, 54], fifeRail: [140, 140], crowsNest: [70, 70], swingLine: [30, 140], grating: [140, 140],
  shipLadder: [70, 140], windlass: [210, 64], shipPumps: [110, 70], belfry: [70, 70], rudder: [40, 140], tiller: [36, 210],
  whipstaff: [70, 70], shipWheel: [140, 60], binnacle: [52, 52], steeringOar: [70, 210], carronade: [60, 100],
  swivelGun: [36, 76], galleyGun: [110, 180], shotRack: [70, 70], powderKegs: [76, 70], hammock: [54, 150], cot: [66, 140],
  seaChest: [70, 38], rowingBench: [60, 175], shieldRow: [140, 40], firebox: [76, 76], brickHearth: [140, 140],
  galleyStove: [140, 106], shipLantern: [64, 76], hangingLantern: [32, 32], figurehead: [64, 110], stemPost: [56, 110],
  sternPost: [56, 110], propeller: [140, 80], fin: [140, 60], arcaneCore: [140, 140], caskTier: [140, 210], bales: [140, 140],
  ballast: [140, 210], tarpCargo: [140, 210], cableCoil: [140, 140], henCoop: [70, 140], waterButt: [64, 64],
  davits: [140, 60], boardingBridge: [70, 350], boardingNet: [210, 280], fender: [36, 64], privy: [70, 70],
  treadCrane: [210, 210], tornSail: [210, 210], flotsam: [140, 140], brokenEdge: [70, 140], deckFire: [140, 140],
};

/** Zeichengröße [Breite, Höhe] in px (Maßstab 1, Drehung 0) eines Schiffsteils mit Variante v – oder null. */
export function shipSize(t, v = 0) {
  if (SHIP_ITEMS[t]) return SHIP_ITEMS[t];
  if (t === 'shotHole') return (v | 0) % 2 ? [140, 140] : [70, 70];
  if (t === 'shipMast') {
    const m = mastInfo(v);
    // Lateinrah schräg (rund 25° zum Kiel): das Bild ist so breit, wie die Rah zur Seite ausschwingt
    return m.lateen ? [Math.max(64, Math.round(m.len * 0.42)), m.len + 16] : [m.len + 16, 64];
  }
  if (t === 'cargoHatch') return HATCHES[clampV(v, 0, 4, 1)];
  if (t === 'shipBoat') return BOATS[clampV(v, 0, 1, 0)];
  if (t === 'capstan') return (v | 0) % 2 ? [210, 210] : [70, 70];
  if (!LEN[t]) return null;
  const L = lenOf(t, v);
  switch (t) {
    case 'bowsprit':
      return [110, L];
    case 'oar':
      return [18, L];
    case 'gangplank':
      return [56, L];
    case 'shrouds':
      return [L, 64];
    case 'fallenMast':
      return [96, L];
    case 'hullRibs':
      return [70, L];
    case 'galleySpur':
      return [36, L];
    case 'grapple':
      return [30, L];
    case 'mooringLine':
      return [16, L];
    case 'tentacle':
      return [70, L];
    case 'beakhead':
      return [L, 140];
    case 'sternGallery':
      return [L, 44];
    case 'fightingTop':
      return [L, L];
    case 'sternBench':
      return [L, 50];
    default:
      return null;
  }
}
