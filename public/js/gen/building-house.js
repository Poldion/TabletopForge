// Kartenbauer, Generator „building“: kleine Häuser, die in ein Grundstück einer Stadt oder eines Dorfs geplant werden
// (für den Generator „town“). Arten: Ladenhaus (Laden mit Theke zur Straße, Flur mit Treppe, Küche zum Hof, oben
// Stube und Kammer), Werkstatt (Werkraum je Handwerk mit breitem Tor, hinten Küche), Kaufmannshaus (Durchfahrt zum
// Hof, Kontor, Lager, Küche; oben Saal und Kammern), Mietshaus (schmal, ein Raum je Geschoss, viele Betten), Hofstelle
// (Wohnende, Querdiele, Stall; Heuboden), Speicher am Kai (Ladegut in Blöcken, Tor zum Kai, Ladeluke oben) und Rathaus
// (offene Laube mit Pfeilern, Amtsstube, oben der Ratssaal). Jedes Haus hat eine Tür zur Straße, eine zum Hof und oben
// einen Ausstieg auf das Nachbardach (oder ein Fenster).
// Geplant wird in einem eigenen Rahmen: Haus in den Feldern x 1…W, y 1…D, Straße unten (Zeile D + 1), Hof oben
// (Zeile 0); placePlan() dreht das Ergebnis um 0/90/180/270° an seinen Platz.
import { C, kit, newFloor, addRoom, innerWalls, cellDoor, obbHit } from './building-core.js';
import { addWindows, reservePaths, roomDoorCells, fillRoom, onTable, tableGroup } from './building-furnish.js';
import { counterDims } from './building-dims.js';

/** Größen je Art: [[Breite min, max], [Tiefe min, max]] in Feldern (Breite längs der Straße). */
export const HOUSE_DIMS = {
  shop: [[4, 7], [6, 9]],
  workshop: [[5, 8], [6, 9]],
  merchant: [[8, 12], [7, 10]],
  tenement: [[3, 4], [5, 8]],
  farmstead: [[8, 12], [4, 6]],
  warehouse: [[5, 7], [6, 10]],
  townhall: [[8, 12], [5, 8]],
};
/** Handwerke der Werkstatt. */
export const TRADES = ['smith', 'cooper', 'carpenter', 'weaver', 'cobbler', 'potter'];

const ri = (P, a, b) => a + Math.floor(P.R() * (b - a + 1));

/**
 * Haus planen und einrichten. o: { uid, size, known }, P: Zufallsquelle, params: { wealth, crowd, time }, B: { type,
 * W, D, left, right (Seitenwand liegt frei: Fenster), roofExit ('left' | 'right' | null: Tür oben aufs Nachbardach),
 * roofAt (optional: (x, y) im Rahmen des Plans → liegt dort ein Nachbardach?), trade }. Liefert { cols, rows, ground, up, front, back, roof, stairs } – Stockwerke im eigenen Rahmen, Türen als
 * Öffnungen.
 */
export function plotHouse(o, P, params, B) {
  const W = Math.max(3, B.W);
  const D = Math.max(4, B.D);
  const L = { o, P, params, B, W, D, cols: W + 2, rows: D + 2, ground: newFloor(0), up: newFloor(1) };
  L.K = kit(o, P, () => [L.cols * C, L.rows * C]);
  L.uid = o.uid;
  // draußen: Straße unten, Hof oben, die Seiten nur, wo sie frei liegen
  L.isOut = (fl) => (x, y) => {
    if (fl.rooms.some((r) => !r.open && x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h)) return false;
    if (y < C || y > (D + 1) * C) return true;
    return (x < C && B.left) || (x > (W + 1) * C && B.right);
  };
  const fn = { shop, workshop, merchant, tenement, farmstead, warehouse, townhall }[B.type] || shop;
  const out = fn(L);
  return { cols: L.cols, rows: L.rows, ground: L.ground, up: L.up, ...out };
}

// --- gemeinsame Bausteine ------------------------------------------------------------------------------------------------

/** Tür zur Straße (unten) in Spalte i, zum Hof (oben) in Spalte i. */
const frontDoor = (L, i, k = 'door', w = 70) => cellDoor(L.K, L.ground, i, L.D, 2, k, w);
const backDoor = (L, i, k = 'door', w = 70) => cellDoor(L.K, L.ground, i, 1, 0, k, w);

/**
 * Treppe (drei Felder, oberes Ende am Hof) in Spalte i, Zeilen 1…3, Fußfeld Zeile 4; oben dieselbe Treppe abwärts.
 * Bei zu wenig Tiefe eine Leiter mit Luke in Feld (i, 1).
 */
function stairs(L, i, roomG, roomU, deep) {
  const { K } = L;
  if (deep) {
    K.put(L.ground, 'stairsWood', i * C + C / 2, C + 1.5 * C, 0, { flat: true, v: 0, m: 0, room: roomG });
    K.reserveRect(L.ground, i, 1, i + 1, 5);
    K.put(L.up, 'stairsWood', i * C + C / 2, C + 1.5 * C, 0, { flat: true, v: 1, m: 0, room: roomU });
    K.reserveRect(L.up, i, 1, i + 1, 4);
    return { i, j: 1, len: 3 };
  }
  K.put(L.ground, 'ladder', i * C + C / 2, C + C / 2, 0, { flat: true, m: 0, room: roomG });
  K.reserve(L.ground, i, 1);
  K.put(L.up, 'ladder', i * C + C / 2, C + C / 2, 0, { flat: true, m: 0, room: roomU });
  K.reserve(L.up, i, 1);
  return { i, j: 1, len: 1 };
}

/**
 * Ausstieg oben aufs Nachbardach: Tür in der Seitenwand eines Raums des Obergeschosses (sonst null). Wird gesetzt,
 * bevor der Raum eingerichtet wird (das Feld hinter der Tür bleibt so frei). Mit B.roofAt(x, y) (Punkt im Rahmen des
 * Plans, Felder → liegt dort ein Nachbardach?) nur in einer Zeile, vor der draußen wirklich ein Dach anschließt – auf
 * der gewünschten Seite, sonst auf der anderen.
 */
function roofDoor(L, room) {
  const { B } = L;
  if (!B.roofExit || !room) return null;
  const sides = B.roofAt ? [B.roofExit, B.roofExit === 'left' ? 'right' : 'left'] : [B.roofExit];
  const j0 = Math.round(room.y / C);
  const n = Math.round(room.h / C);
  const mid = j0 + Math.min(n - 1, Math.max(0, Math.floor(n / 2)));
  const rows = Array.from({ length: n }, (_, k) => j0 + k).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid) || a - b);
  for (const side of sides) {
    if (side === 'left' && Math.round(room.x / C) !== 1) continue;
    if (side === 'right' && Math.round((room.x + room.w) / C) !== L.W + 1) continue;
    const i = side === 'left' ? 1 : L.W;
    const wx = side === 'left' ? 1 : L.W + 1;
    const out = side === 'left' ? -1 : 1;
    for (const j of rows) {
      if (B.roofAt && ![[0.3, 0.5], [0.7, 0.5], [0.3, 0.2], [0.3, 0.8]].every(([d, f]) => B.roofAt(wx + out * d, j + f))) continue;
      // nicht auf eine Treppe oder hinter einen Gegenstand, nicht neben eine andere Öffnung
      const cell = { x: i * C + C / 2, y: j * C + C / 2, hw: C / 2 - 8, hh: C / 2 - 8, rot: 0 };
      if (L.up.fp.some((f) => obbHit(f, cell))) continue;
      if (L.up.openings.some((q) => Math.hypot(q.x - wx * C, q.y - (j + 0.5) * C) < 80)) continue;
      return cellDoor(L.K, L.up, i, j, side === 'left' ? 3 : 1, 'door');
    }
  }
  return null;
}

/**
 * Laufweg im Obergeschoss freihalten: von Feld a (Ende der Treppe oder Leiter) zu Feld b (innen an einer Tür), erst
 * längs, dann quer (beide im selben Raum).
 */
function keepWay(L, a, b) {
  const { K } = L;
  if (!a || !b) return;
  const [i0, j0] = a;
  const [i1, j1] = b;
  for (let i = Math.min(i0, i1); i <= Math.max(i0, i1); i++) K.reserve(L.up, i, j0);
  for (let j = Math.min(j0, j1); j <= Math.max(j0, j1); j++) K.reserve(L.up, i1, j);
}
/** Inneres Feld einer Tür in der Seitenwand (Ausstieg aufs Dach) bzw. in einer Trennwand. */
const innerCell = (L, q) => {
  if (!q) return null;
  if (q.a) {
    const i = Math.round(q.x / C);
    return [i <= 1 ? 1 : i >= L.W + 1 ? L.W : i, Math.floor(q.y / C)];
  }
  return [Math.floor(q.x / C), Math.round(q.y / C)];
};

/** Fenster rundum (nur in freie Wände). */
function windows(L, fl, rooms, step = 2) {
  for (const r of rooms) addWindows(L.K, fl, r, [0, 1, 2, 3], step, L.isOut(fl));
}

/** Raum einrichten: erst Wege zwischen den Türen, dann Stücke. */
function furnish(L, fl, r, spec, opt) {
  reservePaths(L.K, fl, L.cols, L.rows, roomDoorCells(fl, r));
  return fillRoom(L.K, fl, r, spec, opt);
}

/** Wohnstube: Tisch mit Stühlen, Kamin an einer Seitenwand, Truhe, Regal, Teppich nach Wohlstand. */
function livingRoom(L, fl, r) {
  const { K, P, params } = L;
  for (const side of P.R() < 0.5 ? [3, 1, 0] : [1, 3, 0]) if (K.against(fl, r, side, K.sideLen(r, side) / 2 + P.rnd(-20, 20), 'fireplace', { anchor: true })) break;
  furnish(L, fl, r, { rug: params.wealth > 0.45 ? 'rug' : null, wall: [['shelf', 1], ['chest', 1, { low: true }], ['bookshelf', params.wealth > 0.7 ? 1 : 0]], center: [['tableSquare', 1, { group: 'square', halo: 4, min: 2 }]] });
  const tbl = fl.objects.find((q) => q.t === 'tableSquare' && q.x > r.x && q.x < r.x + r.w && q.y > r.y && q.y < r.y + r.h);
  if (!tbl) furnish(L, fl, r, { center: [['tableSquare', 1, { group: 'pair', halo: 4, min: 1, s: 0.75 }]] });
  else if (params.crowd !== 'empty' && P.R() < 0.6) onTable(K, fl, tbl, 'platter');
}

/** Schlafkammer: Bett(en), Truhe, Waschtisch, Schrank nach Wohlstand. */
function bedRoom(L, fl, r, beds = 1) {
  const { params } = L;
  furnish(L, fl, r, { wall: [[beds > 1 ? 'bed' : params.wealth > 0.6 ? 'bedDouble' : 'bed', beds, { low: true }], ['washstand', 1, { low: true }], ['wardrobe', params.wealth > 0.5 ? 1 : 0]], corner: [['chest', 1], ['clothesPile', params.wealth < 0.3 ? 1 : 0]] });
}

/** Küche: Herd an der Hofwand, Arbeitstisch, Regal, Vorräte. */
function kitchen(L, fl, r) {
  const { K, P } = L;
  for (const [side, u] of [[0, r.w / 2], [0, 80], [0, r.w - 80], [1, r.h / 2], [3, r.h / 2]]) if (K.against(fl, r, side, u, 'stove', { anchor: true })) break;
  furnish(L, fl, r, { wall: [['shelf', 1], ['barrel', 1, { low: true }]], corner: [['sack', 1], ['baskets', 1], ['logs', 1]], center: [['kitchenTable', 1, { group: 'kitchen', halo: 4, min: 0 }]] }, { hot: 4 });
  const tbl = fl.objects.find((q) => q.t === 'kitchenTable' && q.x > r.x && q.x < r.x + r.w && q.y > r.y && q.y < r.y + r.h);
  if (tbl && P.R() < 0.6) onTable(K, fl, tbl, 'platter');
}

/**
 * Grundriss der meisten Stadthäuser: vorn ein Raum über die ganze Breite (Tiefe fd), hinten ein Streifen mit Flur
 * (zwei Spalten an einer Seitenwand, darin die Treppe) und einem Hinterzimmer. Oben dasselbe Raster.
 * Liefert die Räume und Spalten.
 */
function core(L, fd, names, floors = ['wood', 'stone']) {
  const { K, P, W, D, uid } = L;
  const g = L.ground;
  const bd = D - fd;
  const deep = bd >= 4;
  const leftHall = P.R() < 0.5;
  const hw = 2;
  const hx = leftHall ? 1 : W - hw + 1;
  const sA = leftHall ? 1 : W; // Treppenspalte an der Seitenwand
  const sB = leftHall ? 2 : W - 1;
  const front = addRoom(g, uid, 1, bd + 1, W, fd, floors[0], { name: names[0] });
  let hall = null;
  let back;
  if (W - hw >= 2) {
    hall = addRoom(g, uid, hx, 1, hw, bd, 'wood', { name: 'hall' });
    back = addRoom(g, uid, leftHall ? 1 + hw : 1, 1, W - hw, bd, floors[1], { name: names[1] });
  } else back = addRoom(g, uid, 1, 1, W, bd, floors[1], { name: names[1] });
  innerWalls(g, uid);
  // Türen: Vorderraum ↔ Flur (unter dem Fuß der Treppe), Flur ↔ Hinterzimmer, Hinterzimmer zum Hof
  const host = hall || back;
  cellDoor(K, g, deep ? sA : sB, bd, 2);
  if (hall) cellDoor(K, g, sB, ri(P, 1, Math.max(1, bd - 1)), leftHall ? 1 : 3);
  const bi = hall ? (leftHall ? ri(P, 1 + hw, W) : ri(P, 1, W - hw)) : (deep || sA !== sB ? sB : sA);
  const back0 = backDoor(L, bi === sA && !hall ? sB : bi);
  // Obergeschoss: vorn ein Raum, hinten Flur und Kammer
  const u = L.up;
  const ufront = addRoom(u, uid, 1, bd + 1, W, fd, 'wood', { name: 'up-front' });
  let uhall = null;
  let uback;
  if (hall) {
    uhall = addRoom(u, uid, hx, 1, hw, bd, 'wood', { name: 'up-hall' });
    uback = addRoom(u, uid, leftHall ? 1 + hw : 1, 1, W - hw, bd, 'wood', { name: 'up-back' });
  } else uback = addRoom(u, uid, 1, 1, W, bd, 'wood', { name: 'up-back' });
  innerWalls(u, uid);
  const st = stairs(L, sA, host, uhall || uback, deep);
  if (uhall) {
    cellDoor(K, u, sB, bd, 2);
    cellDoor(K, u, sB, ri(P, 1, Math.max(1, bd - 1)), leftHall ? 1 : 3);
  } else cellDoor(K, u, deep ? sB : sB, bd, 2);
  return { front, hall, back, ufront, uhall, uback, sA, sB, bd, deep, back0, st, leftHall };
}

// --- Ladenhaus -----------------------------------------------------------------------------------------------------------
function shop(L) {
  const { K, P, W, D, params } = L;
  const g = L.ground;
  const fd = D >= 8 ? 4 : 3;
  const c = core(L, fd, ['shop', 'kitchen'], ['woodLight', 'stone']);
  // Ladentür vorn, nicht in der Treppenspalte; Schaufenster links und rechts
  const fi = c.leftHall ? ri(P, Math.min(W, 3), W) : ri(P, 1, Math.max(1, W - 2));
  const front = frontDoor(L, fi);
  // Theke quer im Laden, vor der Regalwand; Lücke in der Spalte zum Flur, vorn eine Reihe für die Kunden
  const shopR = c.front;
  const rowC = c.bd + fd - 1; // Zeile der Theke (eine vor der Front)
  const gap = c.deep ? c.sA : c.sB;
  const cols = [];
  for (let i = 1; i <= W; i++) if (i !== gap && i !== fi) cols.push(i);
  // längste zusammenhängende Spaltenfolge ohne die Lücke
  let best = [];
  let run = [];
  for (const i of cols) {
    if (run.length && i !== run[run.length - 1] + 1) run = [];
    run.push(i);
    if (run.length > best.length) best = run.slice();
  }
  // Kundenreihe vorn, Gang hinter der Theke, Lücke zum Flur
  K.reserveRect(g, 1, D, W + 1, D + 1);
  K.reserveRect(g, gap, c.bd + 1, gap + 1, D + 1);
  K.reserveRect(g, 1, D - 2, W + 1, D - 1);
  if (best.length >= 2) {
    const len = Math.min(7, best.length);
    const cv = len - 2;
    K.put(g, 'counter', (best[0] + len / 2) * C, rowC * C + C / 2 - 2, 180, { room: shopR, v: cv, dims: counterDims(cv), anchor: true, walk: false, m: 2 });
  }
  const goods = [['clothBolts', 'baskets'], ['sack', 'barrel'], ['amphorae', 'crate'], ['baskets', 'sack']][ri(P, 0, 3)];
  furnish(L, g, shopR, { wall: [['shelf', fd >= 4 ? 2 : 0, { side: 0 }]], corner: [[goods[0], 1], [goods[1], 1]] }, { hot: 4 });
  kitchen(L, g, c.back);
  const roof = roofDoor(L, c.ufront) || roofDoor(L, c.uback);
  livingRoom(L, L.up, c.ufront);
  bedRoom(L, L.up, c.uback);
  windows(L, g, [shopR, c.back, c.hall].filter(Boolean), 2);
  windows(L, L.up, [c.ufront, c.uback, c.uhall].filter(Boolean), 2);
  void params;
  return { front, back: c.back0, roof, stairs: c.st, shopFront: true };
}

// --- Werkstatt -----------------------------------------------------------------------------------------------------------
function workshop(L) {
  const { K, P, W, D, B } = L;
  const g = L.ground;
  const fd = D >= 8 ? D - 4 : D - 3;
  const c = core(L, fd, ['workshop', 'kitchen'], [B.trade === 'smith' ? 'cobble' : 'wood', 'stone']);
  // breites Tor zur Straße (zwei Felder), nicht vor der Treppe
  const lo = c.leftHall ? 3 : 1;
  const hi = c.leftHall ? W - 1 : W - 3;
  const gi = hi >= lo ? ri(P, lo, hi) : Math.max(1, Math.min(W - 1, lo));
  const front = frontDoor(L, gi, 'gate', 140);
  const r = c.front;
  const trade = TRADES.includes(B.trade) ? B.trade : TRADES[ri(P, 0, TRADES.length - 1)];
  K.reserveRect(g, gi, c.bd + 1, gi + 2, D + 1);
  if (trade === 'smith') {
    const forge = K.against(g, r, 0, P.R() < 0.5 ? 100 : r.w - 100, 'smithyForge', { anchor: true }) || K.against(g, r, c.leftHall ? 1 : 3, r.h / 2, 'smithyForge', { anchor: true });
    if (forge) {
      const a = ((forge.rot || 0) * Math.PI) / 180;
      K.put(g, 'anvil', forge.x - Math.sin(a) * 120, forge.y + Math.cos(a) * 120, (forge.rot || 0) + 90, { room: r, anchor: true });
    }
    furnish(L, g, r, { wall: [['smithTools', 1, { gap: 2, low: true, walk: false }], ['trough', 1, { s: 0.6 }], ['weaponRack', 1, { low: true }]], corner: [['coalPile', 1], ['barrel', 1]], center: [['grindstone', 1]] }, { hot: 4 });
  } else if (trade === 'cooper') {
    furnish(L, g, r, { wall: [['workbench', 1], ['barrelRack', 1]], corner: [['barrel', 3], ['logs', 1]], center: [['barrel', 1]] }, { hot: 4 });
  } else if (trade === 'carpenter') {
    furnish(L, g, r, { wall: [['workbench', 2], ['shelf', 1]], corner: [['logs', 2], ['crate', 1]], center: [['workbench', 1]] }, { hot: 4 });
  } else if (trade === 'weaver') {
    furnish(L, g, r, { wall: [['workbench', 1], ['shelf', 1]], corner: [['clothBolts', 2], ['baskets', 1]], center: [['spinningWheel', 2]] }, { hot: 4 });
  } else if (trade === 'cobbler') {
    furnish(L, g, r, { wall: [['workbench', 1], ['shelf', 2]], corner: [['crate', 1], ['sack', 1]], center: [['stool', 2]] }, { hot: 4 });
  } else {
    furnish(L, g, r, { wall: [['shelf', 2], ['workbench', 1]], corner: [['amphorae', 2], ['urns', 1]], center: [['cauldron', 1]] }, { hot: 4 });
  }
  kitchen(L, g, c.back);
  const roof = roofDoor(L, c.ufront) || roofDoor(L, c.uback);
  livingRoom(L, L.up, c.ufront);
  bedRoom(L, L.up, c.uback, P.R() < 0.4 ? 2 : 1);
  windows(L, g, [r, c.back, c.hall].filter(Boolean), 2);
  windows(L, L.up, [c.ufront, c.uback, c.uhall].filter(Boolean), 2);
  return { front, back: c.back0, roof, stairs: c.st, trade };
}

// --- Mietshaus -----------------------------------------------------------------------------------------------------------
function tenement(L) {
  const { K, P, W, D, uid } = L;
  const g = L.ground;
  const bd = Math.max(2, Math.floor(D / 2));
  const front = addRoom(g, uid, 1, bd + 1, W, D - bd, 'wood', { name: 'room' });
  const back = addRoom(g, uid, 1, 1, W, bd, 'earth', { name: 'room' });
  innerWalls(g, uid);
  const li = P.R() < 0.5 ? 1 : W;
  const mid = li === 1 ? Math.min(W, 2) : Math.max(1, W - 1);
  cellDoor(K, g, mid, bd, 2);
  const fdoor = frontDoor(L, mid);
  const bdoor = backDoor(L, mid);
  // Leiter mit Luke in der Ecke des Hinterzimmers; oben zwei Kammern (bei geringer Tiefe eine)
  const u = L.up;
  const uf = addRoom(u, uid, 1, bd + 1, W, D - bd, 'wood', { name: 'up-front' });
  const ub = addRoom(u, uid, 1, 1, W, bd, 'wood', { name: 'up-back' });
  innerWalls(u, uid);
  cellDoor(K, u, mid, bd, 2);
  const st = stairs(L, li, back, ub, false);
  K.reserveRect(g, mid, 1, mid + 1, D + 1);
  K.reserveRect(u, mid, 1, mid + 1, D + 1);
  const roof = roofDoor(L, uf) || roofDoor(L, ub);
  furnish(L, g, front, { wall: [['fireplace', 1, { side: li === 1 ? 1 : 3 }], ['bed', 1, { low: true }], ['chest', 1, { low: true }]], corner: [['barrel', 1], ['sack', 1]], center: [['tableSquare', 1, { group: 'pair', halo: 2, min: 1, s: 0.75 }]] }, { hot: 4 });
  furnish(L, g, back, { wall: [['bedroll', 2, { low: true }]], corner: [['crate', 1], ['clothesPile', 1], ['baskets', 1]] }, { hot: 4 });
  for (const r of [uf, ub]) furnish(L, u, r, { wall: [[P.R() < 0.5 ? 'bunk' : 'bedroll', 3, { low: true }]], corner: [['chest', 1], ['clothesPile', 1]] }, { hot: 4 });
  windows(L, g, [front, back], 2);
  windows(L, u, [uf, ub], 2);
  return { front: fdoor, back: bdoor, roof, stairs: st };
}

// --- Kaufmannshaus ---------------------------------------------------------------------------------------------------------
function merchant(L) {
  const { K, P, W, D, uid, params } = L;
  const g = L.ground;
  // Durchfahrt (zwei Felder) an einer Seite, dahinter der Hof. Daneben vorn der Flur (Haustür, Treppe) und das Kontor,
  // hinten die Küche (Tür zur Durchfahrt und zum Hof) und das Lager.
  const left = P.R() < 0.5;
  const px = left ? 1 : W - 1;
  const fd = Math.max(3, Math.floor(D / 2));
  const bd = D - fd;
  const hw = W - 2;
  const a = Math.max(3, Math.floor(hw / 2)); // Breite des Raums an der Durchfahrt
  const nearX = left ? 3 : W - 1 - a; // erste Spalte des Raums an der Durchfahrt
  const farX = left ? 3 + a : 1;
  const pass = addRoom(g, uid, px, 1, 2, D, 'cobble', { name: 'gateway' });
  const hall = addRoom(g, uid, nearX, bd + 1, a, fd, 'wood', { name: 'hall' });
  const office = addRoom(g, uid, farX, bd + 1, hw - a, fd, 'woodDark', { name: 'office' });
  const kit2 = addRoom(g, uid, nearX, 1, a, bd, 'stone', { name: 'kitchen' });
  const store = addRoom(g, uid, farX, 1, hw - a, bd, 'stone', { name: 'store' });
  innerWalls(g, uid, (p, q) => (p === pass || q === pass ? 'stone' : 'wood'));
  frontDoor(L, px, 'gate', 140);
  backDoor(L, px, 'gate', 140);
  // Spalten: an der Durchfahrt (passCol), an der Wand zum Kontor (innerCol)
  const passCol = left ? nearX : nearX + a - 1;
  const innerCol = left ? nearX + a - 1 : nearX;
  const sx = innerCol; // Treppe an der Wand zum Kontor
  const deep = fd >= 4;
  const cand = [];
  for (let i = nearX; i < nearX + a; i++) if (i !== sx) cand.push(i);
  const front = frontDoor(L, cand[ri(P, 0, cand.length - 1)]);
  // Flur ↔ Durchfahrt, Flur ↔ Kontor (unterhalb der Treppe), Flur ↔ Küche, Küche ↔ Durchfahrt, Küche ↔ Lager, Küche zum Hof
  cellDoor(K, g, passCol, bd + 1 + ri(P, 0, fd - 1), left ? 3 : 1);
  cellDoor(K, g, innerCol, deep ? Math.min(D, bd + 4) : bd + 1 + ri(P, 1, fd - 1), left ? 1 : 3);
  cellDoor(K, g, cand[ri(P, 0, cand.length - 1)], bd, 2);
  cellDoor(K, g, passCol, ri(P, 1, Math.max(1, bd - 1)), left ? 3 : 1);
  cellDoor(K, g, innerCol, ri(P, 1, Math.max(1, bd - 1)), left ? 1 : 3);
  const back = backDoor(L, cand[ri(P, 0, cand.length - 1)]);
  // Obergeschoss: Saal vorn über die ganze Breite (auch über der Durchfahrt), hinten zwei Kammern
  const u = L.up;
  const saal = addRoom(u, uid, 1, bd + 1, W, fd, 'woodDark', { name: 'saal' });
  const w1 = Math.ceil(W / 2);
  const ub1 = addRoom(u, uid, 1, 1, w1, bd, 'wood', { name: 'bed' });
  const ub2 = addRoom(u, uid, 1 + w1, 1, W - w1, bd, 'wood', { name: 'bed' });
  innerWalls(u, uid);
  let st;
  if (deep) {
    K.put(g, 'stairsWood', sx * C + C / 2, (bd + 1) * C + 1.5 * C, 0, { flat: true, v: 0, m: 0, room: hall });
    K.reserveRect(g, sx, bd + 1, sx + 1, bd + 5);
    K.put(u, 'stairsWood', sx * C + C / 2, (bd + 1) * C + 1.5 * C, 0, { flat: true, v: 1, m: 0, room: saal });
    K.reserveRect(u, sx, bd + 1, sx + 1, bd + 4);
    K.reserve(u, left ? sx - 1 : sx + 1, bd + 1);
    st = { i: sx, j: bd + 1, len: 3 };
  } else {
    K.put(g, 'ladder', sx * C + C / 2, (bd + 1) * C + C / 2, 0, { flat: true, m: 0, room: hall });
    K.put(u, 'ladder', sx * C + C / 2, (bd + 1) * C + C / 2, 0, { flat: true, m: 0, room: saal });
    K.reserve(g, sx, bd + 1);
    K.reserve(u, sx, bd + 1);
    st = { i: sx, j: bd + 1, len: 1 };
  }
  // Ende der Treppe bzw. Leiter im Saal; von dort ein freier Weg zu jeder Kammertür
  const top = [deep ? (left ? sx - 1 : sx + 1) : sx, bd + 1];
  for (const r of [ub1, ub2]) {
    const i0 = Math.round(r.x / C);
    const opts = [];
    for (let i = i0; i < i0 + Math.round(r.w / C); i++) if (i !== sx && i !== (left ? sx - 1 : sx + 1)) opts.push(i);
    const di = opts[ri(P, 0, opts.length - 1)];
    cellDoor(K, u, di, bd, 2);
    keepWay(L, top, [di, bd + 1]);
  }
  K.reserveRect(g, px, 1, px + 2, D + 1);
  const roof = roofDoor(L, saal) || roofDoor(L, left ? ub2 : ub1);
  if (roof && Math.round(roof.y / C - 0.5) >= bd + 1) keepWay(L, top, innerCell(L, roof));
  // Einrichtung
  furnish(L, g, office, { wall: [['desk', 1, { with: 'chair' }], ['bookshelf', 1], ['chest', 1, { low: true }]], corner: [['crate', 1]], rug: params.wealth > 0.5 ? 'rug' : null });
  furnish(L, g, hall, { wall: [['coatPegs', 1, { gap: 2, low: true, walk: false }], ['chest', 1, { low: true }]] });
  furnish(L, g, store, { wall: [['shelf', 1], ['crateStack', 1]], corner: [['sack', 2], ['barrel', 2], ['crate', 2], ['clothBolts', 1]] }, { hot: 4 });
  kitchen(L, g, kit2);
  furnish(L, u, saal, { rug: 'rug', wall: [['fireplace', 1], ['wallBanner', 1, { gap: 1, low: true }], ['candelabra', params.wealth > 0.6 ? 1 : 0], ['bookshelf', 1]], center: [['longTable', 1, { group: 'long', halo: 4, min: 2 }]] });
  bedRoom(L, u, ub1);
  bedRoom(L, u, ub2);
  windows(L, g, [office, hall, store, kit2], 2);
  windows(L, u, [saal, ub1, ub2], 2);
  return { front, back, roof, stairs: st, gateway: px };
}

// --- Hofstelle im Dorf ---------------------------------------------------------------------------------------------------
function farmstead(L) {
  const { K, P, W, D, uid, params } = L;
  const g = L.ground;
  // Langhaus traufseitig zur Straße: Wohnende, Querdiele (zwei Felder, Türen vorn und hinten), Stall
  const lw = Math.max(3, Math.floor(W * 0.45));
  const leftLive = P.R() < 0.5;
  const lx = leftLive ? 1 : W - lw + 1;
  const px = leftLive ? 1 + lw : W - lw - 1;
  const bx = leftLive ? px + 2 : 1;
  const bw = W - lw - 2;
  const live = addRoom(g, uid, lx, 1, lw, D, 'wood', { name: 'living', timber: true });
  const pass = addRoom(g, uid, px, 1, 2, D, 'earth', { name: 'passage', timber: true });
  const byre = bw >= 2 ? addRoom(g, uid, bx, 1, bw, D, 'earth', { name: 'byre', timber: true }) : null;
  for (const r of [live, pass, byre].filter(Boolean)) r.timber = true;
  if (byre) g.noWall.push([pass, byre]);
  innerWalls(g, uid);
  const front = frontDoor(L, px + (P.R() < 0.5 ? 0 : 1));
  const back = backDoor(L, px + (P.R() < 0.5 ? 0 : 1));
  cellDoor(K, g, leftLive ? lx + lw - 1 : lx, 1 + ri(P, 0, D - 1), leftLive ? 1 : 3);
  K.reserveRect(g, px, 1, px + 2, D + 1);
  K.put(g, K.known('hearthPit') ? 'hearthPit' : 'cookfire', live.x + live.w / 2 + P.rnd(-10, 10), live.y + live.h / 2, 0, { room: live, anchor: true, m: 40 });
  furnish(L, g, live, { wall: [['bed', D >= 5 ? 2 : 1, { low: true }], ['kitchenTable', 1, { low: true }], ['chest', 1, { low: true }], ['shelf', 1]], corner: [['spinningWheel', 1], ['butterChurn', 1], ['sack', 1]] }, { hot: 4 });
  if (byre) {
    const n = Math.floor(byre.w / C / 2);
    const cows = { empty: 1, some: 2, full: 3 }[params.crowd] ?? 2;
    for (let i = 0; i < n; i++) {
      const cx = byre.x + (i * 2 + 1) * C;
      if (i < n - 1) K.put(g, 'stallDivider', cx + C, byre.y + 70, 90, { force: true });
      if (i < cows) K.put(g, 'cow', cx, byre.y + 82, P.rnd(-8, 8), { force: true });
      K.put(g, 'strawFloor', cx, byre.y + byre.h / 2, P.rnd(0, 360), { flat: true });
    }
    K.reserveRect(g, Math.round(byre.x / C), D - 1, Math.round((byre.x + byre.w) / C), D + 1);
  }
  // Heuboden über das ganze Haus (Wohnende, Diele, Stall), Leiter in der Diele
  const u = L.up;
  const loft = addRoom(u, uid, 1, 1, W, D, 'wood', { name: 'hayloft', timber: true });
  loft.timber = true;
  const li = leftLive ? px : px + 1;
  K.put(g, 'ladder', li * C + C / 2, C + C / 2, 0, { flat: true, m: 0, room: pass });
  K.put(u, 'ladder', li * C + C / 2, C + C / 2, 0, { flat: true, m: 0, room: loft });
  K.reserve(g, li, 1);
  K.reserve(u, li, 1);
  K.reserveRect(u, li, 1, li + 1, D + 1);
  const roof = roofDoor(L, loft);
  keepWay(L, [li, 1], innerCell(L, roof));
  furnish(L, u, loft, { corner: [['hay', 4], ['haystack', 2]], wall: [['hay', 2, { low: true }]] }, { hot: 4 });
  for (let i = 0; i < 3; i++) K.put(u, 'strawFloor', loft.x + P.rnd(50, loft.w - 50), loft.y + P.rnd(40, loft.h - 40), P.rnd(0, 360), { flat: true, room: loft });
  windows(L, g, [live], 2);
  windows(L, u, [loft], 3);
  return { front, back, roof, stairs: { i: li, j: 1, len: 1 } };
}

// --- Speicher am Kai -------------------------------------------------------------------------------------------------------
function warehouse(L) {
  const { K, P, W, D, uid } = L;
  const g = L.ground;
  const hall = addRoom(g, uid, 1, 1, W, D, 'wood', { name: 'warehouse', timber: true });
  hall.timber = true;
  // Tor zum Kai (vorn), Tür hinten in derselben Gasse; Hauptgang frei, Ladegut in Blöcken links und rechts
  const ga = Math.max(1, Math.min(W - 1, Math.floor(W / 2) - (P.R() < 0.5 ? 1 : 0) + 1));
  const front = frontDoor(L, ga, 'gate', 140);
  const back = backDoor(L, ga + (P.R() < 0.5 ? 0 : 1));
  K.reserveRect(g, ga, 1, ga + 2, D + 1);
  const one = (t, x, y) => K.put(g, t, x * C + P.rnd(-3, 3), y * C + P.rnd(-3, 3), Math.floor(P.R() * 4) * 90 + P.rnd(-5, 5), { room: hall, m: 2, pad: 1 });
  for (const [i0, i1] of [[1, ga], [ga + 2, W + 1]]) {
    for (let j = 2; j < D; j += 3) {
      for (let i = i0; i < i1; i++) {
        if (i + 1 < i1 && P.R() < 0.4 && K.put(g, 'crateStack', (i + 1) * C, (j + 1) * C, Math.floor(P.R() * 4) * 90, { room: hall, m: 3, pad: 1 })) {
          i++;
          continue;
        }
        for (const dj of [0, 1]) if (P.R() < 0.8) one(['crate', 'barrel', 'sack', 'crate'][ri(P, 0, 3)], i + 0.5, j + dj + 0.5);
      }
    }
  }
  K.against(g, hall, 2, ga * C - 2 * C < 140 ? hall.w - 80 : 80, 'desk', { with: 'chair' });
  // oben der Boden mit Ladeluke (Tor zur Kaiseite) und Leiter
  const u = L.up;
  const loft = addRoom(u, uid, 1, 1, W, D, 'wood', { name: 'loft', timber: true });
  loft.timber = true;
  const li = ga === 1 ? 3 : 1;
  K.put(g, 'ladder', li * C + C / 2, C + C / 2, 0, { flat: true, m: 0, room: hall });
  K.put(u, 'ladder', li * C + C / 2, C + C / 2, 0, { flat: true, m: 0, room: loft });
  K.reserve(g, li, 1);
  K.reserve(u, li, 1);
  cellDoor(K, u, ga, D, 2, 'window', 70);
  const roof = roofDoor(L, loft);
  keepWay(L, [li, 1], innerCell(L, roof));
  furnish(L, u, loft, { corner: [['sack', 3], ['crate', 3], ['barrel', 2], ['ropeCoil', 1]], wall: [['crateStack', 1]] }, { hot: 4 });
  windows(L, u, [loft], 3);
  return { front, back, roof, stairs: { i: li, j: 1, len: 1 } };
}

// --- Rathaus ---------------------------------------------------------------------------------------------------------------
function townhall(L) {
  const { K, P, W, D, uid, params } = L;
  const g = L.ground;
  // Laube: vorn offen mit Pfeilerreihe (Markthalle), dahinter die Amtsstube mit Treppe
  const ad = Math.max(3, D - 4);
  const arcade = addRoom(g, uid, 1, D - ad + 1, W, ad, 'cobble', { name: 'arcade', open: true });
  const office = addRoom(g, uid, 1, 1, W, D - ad, 'woodDark', { name: 'office' });
  innerWalls(g, uid);
  // Pfeilerreihe an der offenen Front und vor der Amtsstube, alle drei Felder
  for (let i = 2; i < W; i += 3) for (const jj of [D - ad + 1, D]) K.put(g, 'pillar', (i + 1) * C, jj * C + (jj === D ? C - 26 : 26), 0, { room: arcade, m: 0, anchor: true, s: 0.7 });
  // Tür der Amtsstube zwischen zwei Pfeilern (Pfeiler stehen auf den Feldgrenzen 3, 6, 9 …)
  const free = [];
  for (let i = 1; i <= W; i++) if (i % 3 === 1) free.push(i);
  const inner = free.filter((i) => i > 1 && i < W);
  const fi = (inner.length ? inner : free)[ri(P, 0, (inner.length ? inner : free).length - 1)];
  const front = cellDoor(K, g, fi, D - ad + 1, 0);
  const back = backDoor(L, fi === 2 ? 4 : 2);
  const sx = fi > W / 2 ? 1 : W;
  const deep = D - ad >= 4;
  const u = L.up;
  const hall = addRoom(u, uid, 1, 1, W, D, 'woodDark', { name: 'council' });
  let st;
  if (deep) {
    K.put(g, 'stairsWood', sx * C + C / 2, C + 1.5 * C, 0, { flat: true, v: 0, m: 0, room: office });
    K.reserveRect(g, sx, 1, sx + 1, 5);
    K.put(u, 'stairsWood', sx * C + C / 2, C + 1.5 * C, 0, { flat: true, v: 1, m: 0, room: hall });
    K.reserveRect(u, sx, 1, sx + 1, 4);
    st = { i: sx, j: 1, len: 3 };
  } else {
    K.put(g, 'ladder', sx * C + C / 2, C + C / 2, 0, { flat: true, m: 0, room: office });
    K.put(u, 'ladder', sx * C + C / 2, C + C / 2, 0, { flat: true, m: 0, room: hall });
    K.reserve(g, sx, 1);
    K.reserve(u, sx, 1);
    st = { i: sx, j: 1, len: 1 };
  }
  K.reserveRect(g, 1, D - ad + 1, W + 1, D + 1);
  const roof = roofDoor(L, hall);
  furnish(L, g, office, { wall: [['desk', 1, { with: 'chair' }], ['bookshelf', 1], ['chest', 1, { low: true }], ['noticeBoard', 1, { gap: 2, low: true, walk: false }]], corner: [['crate', 1]] });
  // Ratssaal: lange Tafel, Kamin, Wappenbanner, Schränke
  const tg = tableGroup(K, u, hall, 'long', hall.x + hall.w / 2, hall.y + hall.h / 2 + C / 2, 0, { halo: 6, seat: 'chair', min: 2 }) || tableGroup(K, u, hall, 'square', hall.x + hall.w / 2, hall.y + hall.h / 2, 0, { halo: 6, min: 2 });
  if (tg && params.crowd !== 'empty') onTable(K, u, tg.table, 'candles');
  furnish(L, u, hall, { rug: 'rug', wall: [['fireplace', 1], ['wallBanner', 2, { gap: 1, low: true }], ['bookshelf', 1], ['chest', 1, { low: true }]] });
  windows(L, g, [office], 2);
  windows(L, u, [hall], 2);
  return { front, back, roof, stairs: st, arcade: true };
}

// --- Einsetzen ---------------------------------------------------------------------------------------------------------

/**
 * Abbildung von Punkten (px) im Rahmen eines Plans (cols × rows Felder samt Randfeld) auf die Karte, wenn er mit der
 * linken oberen Ecke bei (x0, y0) liegt und um rot (0/90/180/270) gedreht ist – wie placePlan.
 */
export function planMapper(cols, rows, x0, y0, rot) {
  const Wl = cols * C;
  const Hl = rows * C;
  const r = ((rot % 360) + 360) % 360;
  return (x, y) => {
    if (r === 90) return [x0 + Hl - y, y0 + x];
    if (r === 180) return [x0 + Wl - x, y0 + Hl - y];
    if (r === 270) return [x0 + y, y0 + Wl - x];
    return [x0 + x, y0 + y];
  };
}

/**
 * Geplantes Haus an seinen Platz drehen und in die Stockwerke der Karte übernehmen. plan: Ergebnis von plotHouse,
 * (x0, y0): linke obere Ecke (px) des gedrehten Rahmens samt Randfeld, rot: 0 (Straße unten), 90 (Straße links), 180
 * (Straße oben), 270 (Straße rechts). floors: { ground, up } der Karte. Liefert eine Funktion, die Punkte (px) des
 * Rahmens auf die Karte abbildet.
 */
export function placePlan(plan, x0, y0, rot, floors) {
  const r = ((rot % 360) + 360) % 360;
  const pt = planMapper(plan.cols, plan.rows, x0, y0, r);
  const turnA = r === 90 || r === 270;
  const move = (src, dst) => {
    for (const q of src.rooms) {
      const [ax, ay] = pt(q.x, q.y);
      const [bx, by] = pt(q.x + q.w, q.y + q.h);
      Object.assign(q, { x: Math.round(Math.min(ax, bx)), y: Math.round(Math.min(ay, by)), w: Math.round(Math.abs(bx - ax)), h: Math.round(Math.abs(by - ay)) });
      dst.rooms.push(q);
      if (src.info.has(q.id)) dst.info.set(q.id, src.info.get(q.id));
    }
    for (const w of src.walls) {
      [w.x1, w.y1] = pt(w.x1, w.y1).map(Math.round);
      [w.x2, w.y2] = pt(w.x2, w.y2).map(Math.round);
      dst.walls.push(w);
    }
    for (const q of src.openings) {
      [q.x, q.y] = pt(q.x, q.y).map(Math.round);
      if (turnA) q.a = q.a ? 0 : 1.571;
      dst.openings.push(q);
    }
    for (const q of src.objects) {
      [q.x, q.y] = pt(q.x, q.y).map(Math.round);
      const a = (((q.rot || 0) + r) % 360 + 360) % 360;
      if (a) q.rot = a;
      else delete q.rot;
      dst.objects.push(q);
    }
    for (const f of src.fp) {
      [f.x, f.y] = pt(f.x, f.y);
      f.rot = (((f.rot || 0) + r) % 360 + 360) % 360;
      dst.fp.push(f);
    }
    for (const k of src.walk) {
      const [i, j] = k.split(',').map(Number);
      const [x, y] = pt(i * C + C / 2, j * C + C / 2);
      dst.walk.add(`${Math.floor(x / C)},${Math.floor(y / C)}`);
    }
  };
  move(plan.ground, floors.ground);
  if (floors.up) move(plan.up, floors.up);
  return pt;
}
