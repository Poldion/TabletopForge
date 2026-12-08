// Kartenbauer, Generator „building“: Schmiede, Kapelle, Wachposten, Bauernhaus (Regelwerk Abschnitt 3, „Other
// buildings“). Schmiede: vorn die Stube (Haustür zur Straße), hinten Kammer und Vorrat mit Hintertür; daneben die vorn
// offene Werkstatt mit Esse (2 × 2) an der Rückwand, Amboss mit Platz für den Schmied, Löschtrog, Kohle, Werkzeugleiste,
// Werkbank, Schleifstein; draußen Anbindebalken mit Pferden, Wagen mit Ersatzrad, Holzstapel, Abort, Gemüsegarten.
// Kapelle: Schiff 2–3 : 1 mit zwei gleichen Bankblöcken um einen Mittelgang mit Läufer, Taufstein am Portal, schmälerer
// Chor mit Altar auf dem Podest, Sakristei, Glockenturm; Kirchhof mit Gräbern in lockeren Ost-West-Reihen, Eiben, Bank,
// Mauer und Tor, bei M/L eine Gruft. Wachposten: Palisade mit Tor und Wachtürmen, Hinterpforte; Wachhaus mit Wachstube,
// verschlossener Zelle, Flur mit Treppe (L: Schreibstube), oben Schlafsaal und Waffenkammer; Hof mit Anbindebalken,
// Wachfeuer, Brunnen, Schießstand, Übungspuppen, Pranger, Zelten. Bauernhaus: Langhaus mit Wohnende (offene
// Feuerstelle, Tisch, Betten), Querdiele mit zwei Türen und Stall (Kühe), dazu Scheune, Schweinekoben, Hühner,
// Misthaufen, Brunnen, Felder und Obstgarten. Plan in Feldern, Straße unten.
import { C, addRoom, innerWalls, cellDoor, newFloor, shuffle } from './building-core.js';
import { addWindows, reservePaths, roomDoorCells, fillRoom, onTable } from './building-furnish.js';
import { fence, fill, outside, privy, coverPass, stable, cluster, curveLine, strokeAlong, curvePath } from './building-site.js';

const ri = (P, a, b) => a + Math.floor(P.R() * (b - a + 1));
const isOut = (fl) => (x, y) => !fl.rooms.some((r) => !r.open && x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);

/**
 * Straße unten quer über die Karte in Bögen (curveLine): y0 = höchste Lage der Mitte vor den Gebäuden (Felder), sag = wie
 * weit sie dort nach unten ausschwingen darf, [fx0, fx1] = Spalten, vor denen sie nicht höher darf; daneben darf sie bis
 * rise Felder steigen. Breite wechselt leicht. Liefert at(x) → Mitte in Feldern.
 */
function road(G, y0, r, { sag = 2.6, fx0 = -99, fx1 = 999, rise = 3.5 } = {}) {
  const front = (x) => Math.max(fx0 - x, x - fx1, 0);
  const at = curveLine(G, y0, { up: (x) => Math.min(rise, front(x) * 0.8), down: () => sag });
  strokeAlong(G, G.scene.roads, at, r);
  return at;
}
/** Geschwungener Pfad von a nach b (Felder), siehe curvePath. */
const path = (G, a, b, r = 28, opt = {}) => curvePath(G, G.scene.paths, a, b, r, opt);
/** Neigung der Straße an der Stelle x (Grad), z. B. für eine Sperre quer darüber. */
const slope = (at, x) => (Math.atan2(at(x + 0.5) - at(x - 0.5), 1) * 180) / Math.PI;
/** Alle Räume eines Stockwerks: Wege zwischen den Türen frei, dann einrichten. */
function furnishAll(G, fl, specs) {
  for (const [r, spec, opt] of specs) {
    reservePaths(G.K, fl, G.cols, G.rows, roomDoorCells(fl, r));
    fillRoom(G.K, fl, r, spec, opt);
  }
}

export function siteOther(G) {
  if (G.arch === 'smithy') return smithy(G);
  if (G.arch === 'chapel') return chapel(G);
  if (G.arch === 'guardpost') return guardpost(G);
  return farmhouse(G);
}

// --- Schmiede ----------------------------------------------------------------------------------------------------------
function smithy(G) {
  const { K, P, params, scene } = G;
  const fl = G.ground;
  const uid = K.o.uid;
  const S = params.size === 'S' ? 0 : params.size === 'M' ? 1 : 2;
  G.cols = [22, 26, 30][S];
  G.rows = [17, 20, 23][S];
  const hw = [6, 7, 8][S];
  const hd = [7, 7, 8][S];
  const ww = [6, 7, 9][S]; // Werkstatt
  const bx = ri(P, 2, 4);
  const by = G.rows - hd - 6;
  // Straße vor Haus und Werkstatt (samt Anbindebalken rechts daneben) nur abwärts geschwungen
  G.rows = Math.max(G.rows, Math.ceil(by + hd + 2.3 + 2.6 + 2.4));
  const road0 = road(G, by + hd + 2.3, 88, { fx0: bx - 1, fx1: bx + hw + ww + 5 });
  // Wohnhaus: vorn die Stube (Haustür zur Straße, Tür in die Werkstatt), hinten Kammer und Vorratsraum (Hintertür)
  const sw = Math.max(3, Math.floor(hw / 2));
  const live = addRoom(fl, uid, bx, by + 3, hw, hd - 3, 'wood', { name: 'living' });
  const bed = addRoom(fl, uid, bx, by, sw, 3, 'wood', { name: 'bed' });
  const store = addRoom(fl, uid, bx + sw, by, hw - sw, 3, 'earth', { name: 'store' });
  innerWalls(fl, uid);
  // Werkstatt: offener Boden mit Mauer hinten und an der Seite, vorn offen zur Straße
  const wx = bx + hw;
  const wy = by + 1;
  const wd = hd - 1;
  const shop = addRoom(fl, uid, wx, wy, ww, wd, 'cobble', { open: true, name: 'shop' });
  fl.walls.push({ id: uid(), x1: wx * C, y1: wy * C, x2: (wx + ww) * C, y2: wy * C, kind: 'stone' });
  fl.walls.push({ id: uid(), x1: (wx + ww) * C, y1: wy * C, x2: (wx + ww) * C, y2: (wy + wd - 2) * C, kind: 'stone' });
  // Türen: vorn zur Straße, Stube ↔ Werkstatt, Stube ↔ Kammer und Vorrat, Hintertür aus dem Vorrat
  const front = cellDoor(K, fl, bx + ri(P, 1, hw - 3), by + hd - 1, 2);
  cellDoor(K, fl, bx + hw - 1, by + 3 + ri(P, 0, Math.max(0, hd - 5)), 1);
  cellDoor(K, fl, bx + ri(P, 0, sw - 1), by + 3, 0);
  cellDoor(K, fl, bx + sw + ri(P, 0, hw - sw - 1), by + 3, 0);
  cellDoor(K, fl, bx + sw + ri(P, 0, hw - sw - 1), by, 0); // Hintertür
  // Esse (2 × 2) an der Rückwand, davor der Amboss mit Platz für den Schmied, daneben Löschtrog und Kohle
  const fx = wx + 1 + ri(P, 0, Math.max(0, ww - 5));
  const forge = K.put(fl, K.known('smithyForge') ? 'smithyForge' : 'fireplace', (fx + 1) * C, wy * C + 74, 0, { room: shop, anchor: true, m: 2 });
  if (forge) {
    const side = fx - wx > wx + ww - fx - 2 ? -1 : 1; // Seite mit mehr Platz
    K.reserve(fl, fx + (side > 0 ? 0 : 1), wy + 2);
    K.put(fl, 'anvil', forge.x + side * 40, (wy + 3) * C + 4, 90 + P.rnd(-12, 12), { room: shop, walk: false, anchor: true });
    K.put(fl, 'trough', forge.x + side * 128, (wy + 2.4) * C, 90, { room: shop, s: 0.6 }) || K.put(fl, 'trough', forge.x - side * 128, (wy + 2.4) * C, 90, { room: shop, s: 0.6 });
    const coal = K.put(fl, 'coalPile', forge.x - side * 120, wy * C + 46, P.rnd(-20, 20), { room: shop, m: 4 }) ? -side : side;
    if (coal === side) K.put(fl, 'coalPile', forge.x + side * 130, wy * C + 46, P.rnd(-20, 20), { room: shop, m: 4 });
    // Werkzeugleiste an der Rückwand neben der Esse, sonst an der Seitenwand
    const tu = forge.x - coal * 152 - shop.x;
    K.against(fl, shop, 0, tu, 'smithTools', { gap: 2, low: true, walk: false }) || K.against(fl, shop, 1, 110, 'smithTools', { gap: 2, low: true, walk: false }) || K.against(fl, shop, 1, 200, 'smithTools', { gap: 2, low: true, walk: false });
  }
  // Werkzeug an der Rückwand, Werkbank und fertige Ware an der Seitenwand, Schleifstein, Fässer mit Eisenstangen
  furnishAll(G, fl, [[shop, { wall: [['workbench', 1, { side: 1 }], ['weaponRack', 1, { low: true, side: 1 }], ['armorStand', params.wealth > 0.5 || S === 2 ? 1 : 0]], corner: [['barrel', S === 2 ? 2 : 1], ['crate', 1], ['sack', 1]], center: [['grindstone', 1]] }, { sides: [1, 0] }]]);
  // Kamin der Stube an der Giebelwand, sonst an der Front – an einer Stelle, die keinen Türweg verstellt
  for (const [sd, u] of [[3, live.h / 2], [3, live.h - 95], [3, 95], [2, 95], [2, live.w - 95]]) if (K.against(fl, live, sd, u, 'fireplace', { anchor: true })) break;
  addWindows(K, fl, live, [2, 3], 3, isOut(fl));
  addWindows(K, fl, bed, [0, 3], 3, isOut(fl));
  addWindows(K, fl, store, [0], 3, isOut(fl));
  furnishAll(G, fl, [
    [live, { wall: [['shelf', 1], ['chest', 1, { low: true }], ['coatPegs', 1, { gap: 2, low: true, walk: false }]], corner: [['barrel', 1], ['sack', 1]], center: [['tableSquare', 1, { group: 'square', halo: 6, min: 2 }]], rug: params.wealth > 0.5 ? 'rug' : null }],
    [bed, { wall: [['bed', S === 2 ? 2 : 1, { low: true }], ['washstand', 1, { low: true }]], corner: [['chest', 1]] }],
    [store, { wall: [['shelf', 1], ['barrelRack', 1]], corner: [['sack', 2], ['barrel', 1], ['crate', 2], ['coalPile', 1], ['logs', 1]] }, { hot: 4 }],
  ]);
  // kein Platz für den Tisch mit vier Stühlen: kleiner Tisch mit zwei Stühlen
  const inLive = () => fl.objects.some((q) => q.t === 'tableSquare' && q.x > live.x && q.x < live.x + live.w && q.y > live.y && q.y < live.y + live.h);
  if (!inLive()) fillRoom(K, fl, live, { center: [['tableSquare', 1, { group: 'pair', halo: 4, min: 1, s: 0.75 }]] });
  if (!inLive()) fillRoom(K, fl, live, { wall: [['tableSquare', 1, { s: 0.7, low: true, with: 'chair' }]] });
  const tbl = fl.objects.find((q) => q.t === 'tableSquare');
  if (tbl && params.crowd !== 'empty') onTable(K, fl, tbl, 'platter');
  // Draußen: Weg zur Haustür, festgetretener Platz vor der Werkstatt, Anbindebalken mit Pferden, Wagen mit Ersatzrad,
  // Holzstapel und Hackklotz hinten, Abort, Gemüsegarten mit Zaun
  scene.dirt.push({ k: 'brush', r: 120, pts: [[(wx + 1) * C, (wy + wd + 0.6) * C], [(wx + ww - 1) * C, (wy + wd + 1) * C], [(wx + ww / 2) * C, (road0(wx + ww / 2) - 0.8) * C]] });
  const fx2 = front.x / C + P.rnd(-1.6, 1.2);
  path(G, [front.x / C, front.y / C], [fx2, road0(fx2)], 28, { db: [fx2 < front.x / C ? -0.7 : 0.7, 1] });
  const rail = outside(G, K.known('picketLine') ? 'picketLine' : 'fence', wx + ww + 1.6, wy + wd / 2, 90, { spread: 0.3, s: 0.8 });
  if (rail) {
    const horses = { empty: 1, some: 1 + ri(P, 0, 1), full: 2 }[params.crowd] ?? 1;
    // Pferde mit dem Kopf zum Balken (die Zeichnung hat den Kopf oben), Tränke am Ende des Balkens
    for (let i = 0; i < horses; i++) K.put(fl, 'stableHorse', rail.x + 92, rail.y + (i - (horses - 1) / 2) * 84 + P.rnd(-8, 8), 270 + P.rnd(-10, 10), { out: true, pad: 2 });
    outside(G, 'trough', rail.x / C + 0.2, rail.y / C + 2.5, 90, { spread: 0.2 });
  }
  const cart = outside(G, P.R() < 0.5 ? 'cart' : 'wagon', wx + ww + 4.6, wy + 1.4, P.rnd(-25, 25), { spread: 0.8 });
  if (cart) outside(G, 'wagonWheel', cart.x / C + 1.3, cart.y / C + 1.2, P.rnd(0, 360), { spread: 0.4 });
  outside(G, K.known('logPile') ? 'logPile' : 'logs', bx + 1.6, by - 1.2, 0, { spread: 0.4 });
  outside(G, 'choppingBlock', bx + 3.6, by - 1.3, 0, { spread: 0.4 });
  privy(G, bx + hw + 1.4, by - 1.4, 0);
  if (by >= 4) scene.fields.push({ id: uid(), pts: [[(wx + 2.5) * C, (by - 3.6) * C], [(wx + ww) * C, (by - 3.6) * C], [(wx + ww) * C, (wy - 0.5) * C], [(wx + 2.5) * C, (wy - 0.5) * C]], crop: 'veg', border: 'fence', seed: Math.floor(P.R() * 1e9) });
  G.keep = [[wx + 2, by - 4, wx + ww + 1, wy]];
  if (params.time !== 'day') {
    outside(G, 'lantern', wx + 0.5, wy + wd + 0.4, 0, { spread: 0.2 });
    outside(G, 'lantern', front.x / C + 0.9, front.y / C + 0.4, 0, { spread: 0.2 });
  }
  fill(G, 'trees', 1.2, 2, 2.2, 2);
  fill(G, 'bushes', G.cols / 2, road0(G.cols / 2) + 3, G.cols / 3.5, 1.2, 0.6);
  coverPass(G);
}

// --- Kapelle -----------------------------------------------------------------------------------------------------------
function chapel(G) {
  const { K, P, params } = G;
  const fl = G.ground;
  const uid = K.o.uid;
  const S = params.size === 'S' ? 0 : params.size === 'M' ? 1 : 2;
  G.cols = [24, 30, 36][S];
  G.rows = [18, 22, 26][S];
  const nl = [9, 11, 14][S] + ri(P, 0, 1); // Schifflänge (West → Ost)
  const nw = [5, 6, 7][S]; // Breite
  const cl = [3, 4, 4][S]; // Chor
  const tw = S ? 3 : 0; // Turm im Westen
  const bx = Math.floor((G.cols - nl - cl - tw) / 2) + ri(P, -1, 1);
  const by = Math.floor((G.rows - nw) / 2) - 1;
  // Straße unter dem Kirchhof (Mauer bei by + nw + 3), davor nur abwärts geschwungen, seitlich darf sie steigen
  G.rows = Math.max(G.rows, Math.ceil(by + nw + 4.7 + 2.6 + 1.6));
  const road0 = road(G, by + nw + 4.7, 80, { fx0: bx - 3, fx1: bx + tw + nl + cl + 3 });
  const tower = tw ? addRoom(fl, uid, bx, by + Math.floor((nw - 3) / 2), 3, 3, 'stone', { name: 'tower' }) : null;
  const nave = addRoom(fl, uid, bx + tw, by, nl, nw, 'stone', { name: 'nave' });
  const chancel = addRoom(fl, uid, bx + tw + nl, by + 1, cl, nw - 2, 'woodDark', { name: 'chancel' });
  const vestry = addRoom(fl, uid, bx + tw + nl, by + nw - 1, cl, 3, 'wood', { name: 'vestry' });
  fl.noWall.push([nave, chancel]);
  innerWalls(fl, uid, () => 'stone');
  // Türen: Hauptportal im Westen (durch den Turm), Seitentür im Süden, Sakristei nach draußen und zum Chor
  const mid = by + Math.floor(nw / 2);
  const main = tower ? cellDoor(K, fl, bx, mid, 3) : cellDoor(K, fl, bx, mid, 3);
  if (tower) cellDoor(K, fl, bx + 2, mid, 1);
  const side = cellDoor(K, fl, bx + tw + 2 + ri(P, 0, 2), by + nw - 1, 2);
  cellDoor(K, fl, bx + tw + nl + cl - 1, by + nw + 1, 1);
  cellDoor(K, fl, bx + tw + nl, by + nw - 1, 0); // Sakristei ↔ Chor an der Westseite (die Ostwand gehört dem Altar)
  // Mittelgang freihalten (bei ungerader Breite ein Feld, sonst zwei), Taufstein am Westende, Bänke in zwei gleichen
  // Blöcken, Läufer im Gang, Altar auf dem Podest im Osten mit Leuchtern, Lesepult am Chor
  const aisle = nw % 2 ? [mid] : [mid - 1, mid];
  const ay = (aisle[0] + aisle.length / 2) * C; // Mitte des Gangs (px)
  for (let i = bx + tw; i < bx + tw + nl; i++) for (const j of aisle) K.reserve(fl, i, j);
  K.reserveRect(fl, bx + tw + nl - 1, by + 1, bx + tw + nl, by + nw - 1);
  const fontY = P.R() < 0.5 ? by + 0.55 : by + nw - 0.55;
  K.put(fl, 'fountain', (bx + tw + 0.55) * C, fontY * C, 0, { room: nave, s: 0.45, m: 4 });
  for (let i = bx + tw + 1; i < bx + tw + nl - 2; i += 1) {
    for (const blk of [[by, aisle[0]], [aisle[aisle.length - 1] + 1, by + nw]]) {
      const y0 = blk[0] * C + 10;
      const y1 = blk[1] * C - 10;
      if (y1 - y0 < 100) continue;
      K.put(fl, 'pew', i * C + 30, (y0 + y1) / 2, 270, { room: nave, s: Math.min(1, (y1 - y0) / 165) });
    }
  }
  if (K.known('runner')) {
    // ein Läufer vom Portal bis zum Chor (Länge 3–14 Felder nach Variante, Farbe rot, blau oder grün); im schmalen
    // Gang verkleinert (die Länge gleicht die Variante aus)
    const rs = aisle.length === 1 ? 0.7 : 1;
    const n = Math.max(3, Math.min(14, Math.round((nl - 1) / rs)));
    K.put(fl, 'runner', (bx + tw + nl / 2) * C, ay, 0, { flat: true, room: nave, m: 2, s: rs, v: n - 3 + 12 * (params.wealth > 0.6 ? 0 : ri(P, 0, 2)), dims: [n * C, 100] });
  }
  if (K.known('dais')) {
    // Podest an der Ostwand (Größe je Variante: Länge längs der Wand × Tiefe in Feldern)
    const dv = { 3: 0, 4: 1, 5: 2 }[Math.round(chancel.h / C)] ?? 0;
    const [dw, dd] = [[3, 2], [4, 2], [5, 3]][dv];
    K.put(fl, 'dais', chancel.x + chancel.w - (dd * C) / 2, chancel.y + chancel.h / 2, 90, { flat: true, room: chancel, m: 0, v: dv, dims: [dw * C, dd * C] });
  }
  const altar = K.against(fl, chancel, 1, chancel.h / 2, 'altar', { anchor: true, low: true });
  if (altar) {
    const off = Math.min(108, chancel.h / 2 - 34);
    // Leuchter neben dem Altar, im kleinen Chor vor dessen Ecken, sonst Kerzen am Boden
    for (const sg of [-1, 1]) K.put(fl, 'candelabra', altar.x - 14, altar.y + sg * off, 0, { room: chancel, m: 4 }) || K.put(fl, 'candelabra', altar.x - 78, altar.y + sg * 62, 0, { room: chancel, m: 4 }) || K.put(fl, 'candles', altar.x - 70, altar.y + sg * (off - 20), 0, { room: chancel, flat: true });
  }
  K.put(fl, 'lectern', (bx + tw + nl - 1.5) * C, (by + 1) * C, 270, { room: nave });
  addWindows(K, fl, nave, [0, 2], 2, isOut(fl));
  addWindows(K, fl, chancel, [0, 1], 2, isOut(fl));
  for (const sg of [0, 2]) K.against(fl, nave, sg, nave.w / 2, 'wallTorch', { gap: 1, low: true, walk: false });
  furnishAll(G, fl, [[vestry, { wall: [['desk', 1, { with: 'chair' }], ['wardrobe', 1], ['shelf', 1]], corner: [['chest', 1], ['candles', 1]] }]]);
  if (tower) {
    K.put(fl, 'spiral', tower.x + tower.w / 2 + 10, tower.y + 60, 0, { flat: true, room: tower, s: 0.75, m: 2 });
    K.put(fl, 'urns', tower.x + 40, tower.y + tower.h - 36, 0, { room: tower, walk: false });
    // Glockenstube über dem Turm: die Wendeltreppe kommt an, die Glocke hängt daneben, Schallöffnungen ringsum
    const up = newFloor(1);
    G.ups.push(up);
    const belfry = addRoom(up, uid, tower.x / C, tower.y / C, 3, 3, 'wood', { name: 'belfry' });
    K.put(up, 'spiral', tower.x + tower.w / 2 + 10, tower.y + 60, 0, { flat: true, room: belfry, s: 0.75, m: 2 });
    K.put(up, K.known('bell') ? 'bell' : 'urns', tower.x + tower.w / 2 - 28, tower.y + tower.h - 52, 0, { room: belfry, s: 0.72, m: 4 });
    addWindows(K, up, belfry, [0, 1, 2, 3], 2, isOut(up));
  }
  // Gruft unter dem Chor (M, L): Falltür in der Sakristei; Särge an den Seitenwänden, in der Mitte der Stifter
  if (S) {
    const low = newFloor(-1);
    G.lows.push(low);
    const crypt = addRoom(low, uid, bx + tw + nl - 3, by + 1, cl + 3, nw + 1, 'stone', { name: 'crypt' });
    const ti = bx + tw + nl + 1;
    const tj = by + nw;
    K.put(fl, 'trapdoor', ti * C + C / 2, tj * C + C / 2, 0, { flat: true, room: vestry, m: 0, s: 0.76 });
    K.reserve(fl, ti, tj);
    K.put(low, 'stairsWood', ti * C + C / 2, (tj - 1) * C, 180, { flat: true, v: 0, room: crypt, m: 0 });
    K.reserveRect(low, ti, tj - 3, ti + 1, tj + 1);
    K.reserveRect(low, ti - 1, tj - 4, ti + 1, tj - 2);
    K.put(low, K.known('sarcophagusRoyal') ? 'sarcophagusRoyal' : 'sarcophagus', crypt.x + 1.6 * C, crypt.y + crypt.h / 2, 0, { room: crypt, anchor: true });
    fillRoom(K, low, crypt, { wall: [['loculi', 3, { low: true, gap: 2, v: 0 }], ['sarcophagus', 2, { low: true }], ['urns', 2, { low: true }]], corner: [['candles', 2], ['web', 2], ['bones', 1]], center: [['coffin', 1]] });
  }
  // Kirchhof: Gräber in lockeren Reihen, Ost–West ausgerichtet (Grabstein im Westen), dazwischen Wege; Eiben, Bank,
  // ein Denkmal, Blumen auf einigen Gräbern; Mauer mit Tor zur Straße
  const yard = { x0: bx - 2, x1: bx + tw + nl + cl + 2, y0: Math.max(1, by - 4), y1: by + nw + 3 };
  G.keep = [[yard.x0, yard.y0, yard.x1, yard.y1]];
  const wall = (x1, y1, x2, y2) => fl.walls.push({ id: uid(), x1: x1 * C, y1: y1 * C, x2: x2 * C, y2: y2 * C, kind: 'stone' });
  const gx = Math.round((main.x / C + side.x / C) / 2);
  // Wege vom Tor in sanften Bögen zur Seitentür und ums Westende zum Portal; vom Tor schräg hinaus auf die Straße
  const toSide = path(G, [gx, yard.y1 - 0.1], [side.x / C, side.y / C + 0.6], 30, { da: [0, -1], db: [0, -1], bend: P.rnd(-0.3, 0.3) });
  const toMain = path(G, [gx, yard.y1 - 0.4], [main.x / C - 0.6, main.y / C], 26, { da: [0, -1], db: [1, 0], bend: 0 });
  const gx2 = gx + P.rnd(-1.6, 1.6);
  const toRoad = path(G, [gx, yard.y1 + 0.1], [gx2, road0(gx2)], 30, { db: [gx2 < gx ? -0.7 : 0.7, 1] });
  // Tor (zwei Felder) samt den Feldern davor und dahinter und der Weg zur Straße bleiben frei
  K.reserveRect(fl, gx - 1, yard.y1 - 1, gx + 1, yard.y1 + 1);
  reserveLine(K, fl, toRoad);
  reserveLine(K, fl, toSide);
  reserveLine(K, fl, toMain);
  // Bäume und Bank zuerst (feste Plätze), dann die Gräber drumherum
  // Eiben: in freie Ecken des Kirchhofs (höchstens zwei)
  let yews = 0;
  for (const [tx, ty] of shuffle(P, [[yard.x0 + 1.4, yard.y0 + 1.4], [yard.x1 - 1.4, yard.y0 + 1.4], [yard.x0 + 1.4, yard.y1 - 1.4], [yard.x1 - 1.4, yard.y1 - 1.4]])) {
    if (yews < 2 && K.put(fl, 'tree', tx * C, ty * C, P.rnd(0, 360), { s: 0.62, out: true, wallGap: 20 })) yews++;
  }
  K.put(fl, 'bench', (gx + 2.6) * C, (yard.y1 - 0.4) * C, 180, { s: 0.7, out: true, wallGap: 20 });
  for (const [j0, j1] of [[yard.y0 + 0.3, by - 0.5], [by + nw + 0.5, yard.y1 - 0.3]]) {
    for (let x = yard.x0 + 0.95 + P.rnd(0, 0.4); x < yard.x1 - 1.2; x += P.rnd(2.2, 2.6)) {
      for (let y = j0 + 0.45; y < j1 - 0.3; y += P.rnd(0.95, 1.12)) {
        const q = P.R();
        if (q < 0.2) continue;
        const gxp = (x + P.rnd(-0.12, 0.12)) * C;
        const gyp = (y + P.rnd(-0.06, 0.06)) * C;
        const opt = { out: true, wallGap: 30, pad: 2 };
        if (q < 0.29 && K.known('burialSlab')) K.put(fl, 'burialSlab', gxp + 20, gyp, 270 + P.rnd(-4, 4), { ...opt, s: 0.62, flat: true, clear: true });
        else if (q < 0.31 && K.known('statue')) K.put(fl, 'statue', gxp, gyp, 270, { ...opt, s: 0.62 });
        else if (K.put(fl, 'gravestone', gxp, gyp, 270 + P.rnd(-6, 6), { ...opt, s: P.rnd(0.68, 0.8) }) && P.R() < 0.12) K.put(fl, 'flowers', gxp + 26, gyp, P.rnd(0, 360), { s: 0.35, flat: true });
      }
    }
  }
  wall(yard.x0, yard.y0, yard.x1, yard.y0);
  wall(yard.x0, yard.y0, yard.x0, yard.y1);
  wall(yard.x1, yard.y0, yard.x1, yard.y1);
  wall(yard.x0, yard.y1, gx - 1, yard.y1);
  wall(gx + 1, yard.y1, yard.x1, yard.y1);
  fl.openings.push({ id: uid(), k: 'gate', x: gx * C, y: yard.y1 * C, a: 0, w: 140 });
  outside(G, 'shrine', gx + 2.2, (yard.y1 + road0(gx + 2.2)) / 2, 0, { spread: 0.3 });
  fill(G, 'trees', yard.x0 - 1.5, yard.y0 + 2, 1.6, 2.4);
  fill(G, 'trees', yard.x1 + 1.6, yard.y1 - 2, 1.6, 2.2);
  if (params.time !== 'day') {
    outside(G, 'lantern', main.x / C - 0.8, main.y / C + 0.9, 0, { spread: 0.2 });
    outside(G, 'lantern', gx + 1.4, yard.y1 + 0.5, 0, { spread: 0.2 });
  }
  coverPass(G);
}

/** Felder entlang einer Linie (Punkte in Feldern) als Laufweg freihalten. */
function reserveLine(K, fl, pts) {
  for (let k = 1; k < pts.length; k++) {
    const [x0, y0] = pts[k - 1];
    const [x1, y1] = pts[k];
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 3) + 1;
    for (let t = 0; t <= n; t++) K.reserve(fl, Math.floor(x0 + ((x1 - x0) * t) / n), Math.floor(y0 + ((y1 - y0) * t) / n));
  }
}

// --- Wachposten ---------------------------------------------------------------------------------------------------------
function guardpost(G) {
  const { K, P, params, scene } = G;
  const fl = G.ground;
  const uid = K.o.uid;
  const S = params.size === 'S' ? 0 : params.size === 'M' ? 1 : 2;
  const night = params.time !== 'day';
  G.cols = [24, 30, 36][S];
  G.rows = [20, 24, 28][S];
  const pw = [14, 17, 21][S];
  const ph = [11, 13, 16][S];
  const px = Math.floor((G.cols - pw) / 2) + ri(P, -1, 1);
  const py = ri(P, 2, 3);
  // Straße vor der Palisade nur abwärts geschwungen, seitlich darf sie steigen
  G.rows = Math.max(G.rows, Math.ceil(py + ph + 1.75 + 3 + 1.6));
  const road0 = road(G, py + ph + 1.75, 90, { sag: 3, fx0: px - 2.5, fx1: px + pw + 2.5 });
  G.keep = [[px - 1, py - 1, px + pw + 1, py + ph + 1]];
  const yardR = { x: px * C, y: py * C, w: pw * C, h: ph * C };
  const inYard = { room: yardR, m: 16, out: true, wallGap: 14 };
  const yard = (t, x, y, rot = 0, opt = {}) => outside(G, t, x, y, rot, { ...inYard, ...opt });
  // Wachhaus an der Rückseite (links oder rechts), Turm in der anderen hinteren Ecke
  const hw = [7, 8, 10][S];
  const hd = [5, 5, 6][S];
  const left = P.R() < 0.5;
  const hx = left ? px + 1 : px + pw - hw - 1;
  const hy = py + 1;
  const gw = hw - (S === 2 ? 6 : 3); // Wachstube
  const room = addRoom(fl, uid, hx, hy, gw, hd, 'wood', { name: 'guard' });
  const office = S === 2 ? addRoom(fl, uid, hx + gw, hy, 3, hd, 'woodDark', { name: 'office' }) : null;
  const cx = hx + hw - 3;
  const cell = addRoom(fl, uid, cx, hy, 3, hd - 2, 'stone', { name: 'cell' });
  const hall = addRoom(fl, uid, cx, hy + hd - 2, 3, 2, 'wood', { name: 'hall' });
  const tx = left ? px + pw - 4 : px + 1;
  const tower = addRoom(fl, uid, tx, py + 1, 3, 3, 'stone', { name: 'tower' });
  innerWalls(fl, uid, (a, b) => (a.floor === 'stone' || b.floor === 'stone' ? 'stone' : 'wood'));
  // Palisade mit Tor zur Straße (mittleres Drittel), Hinterpforte in der Seitenwand neben dem Wachhaus
  const gate = px + Math.floor(pw / 3) + ri(P, 0, Math.max(0, Math.floor(pw / 3) - 2));
  const pal = (x1, y1, x2, y2) => fl.walls.push({ id: uid(), x1: x1 * C, y1: y1 * C, x2: x2 * C, y2: y2 * C, kind: 'palisade' });
  const pj = hy + hd + 1; // Zeile der Hinterpforte
  pal(px, py, px + pw, py);
  pal(px, py + ph, gate, py + ph);
  pal(gate + 2, py + ph, px + pw, py + ph);
  for (const x of [px, px + pw]) {
    if ((x === px) === left) {
      pal(x, py, x, pj);
      pal(x, pj + 1, x, py + ph);
    } else pal(x, py, x, py + ph);
  }
  fl.openings.push({ id: uid(), k: 'gate', x: (gate + 1) * C, y: (py + ph) * C, a: 0, w: 140 });
  K.reserveRect(fl, gate, py + ph - 2, gate + 2, py + ph + 1);
  cellDoor(K, fl, left ? px : px + pw - 1, pj, left ? 3 : 1);
  const gx2 = gate + 1 + P.rnd(-1.8, 1.8);
  path(G, [gate + 1, py + ph - 1], [gx2, road0(gx2)], 44, { db: [gx2 < gate + 1 ? -0.8 : 0.8, 1] });
  // Türen: Wachstube und Flur zum Hof, Wachstube ↔ (Schreibstube ↔) Flur, Zelle verschlossen, Turm zum Hof
  const fd = cellDoor(K, fl, hx + ri(P, 0, gw - 2), hy + hd - 1, 2);
  cellDoor(K, fl, cx + 1, hy + hd - 1, 2);
  if (office) {
    cellDoor(K, fl, hx + gw - 1, hy + 1 + ri(P, 0, hd - 3), 1);
    cellDoor(K, fl, cx - 1, hy + hd - 1, 1);
  } else cellDoor(K, fl, cx - 1, hy + hd - 1, 1);
  const cd = cellDoor(K, fl, cx + ri(P, 0, 1), hy + hd - 3, 2); // Zellentür (die Treppe liegt in der dritten Spalte)
  cd.locked = true;
  cellDoor(K, fl, tx + 1, py + 3, 2);
  // Treppe im Flur: an der Ostwand, senkrecht, zwei Felder lang
  const sx = (cx + 2.5) * C;
  K.put(fl, 'stairsWood', sx, hall.y + hall.h / 2, 0, { flat: true, room: hall, s: 0.66, v: 0, m: 0 });
  K.reserveRect(fl, Math.floor(sx / C), hy + hd - 2, Math.floor(sx / C) + 1, hy + hd);
  K.put(fl, 'spiral', tower.x + tower.w / 2, tower.y + tower.h / 2, 0, { flat: true, room: tower, s: 0.8, m: 2 });
  furnishAll(G, fl, [
    [room, { wall: [['fireplace', S ? 1 : 0, { side: 3 }], ['weaponRack', 1, { low: true }], ['noticeBoard', 1, { gap: 2, low: true, walk: false }], ['armorStand', 1], ['chest', 1, { low: true }]], corner: [['barrel', 1], ['crate', 1]], center: [['tableSquare', 1, { group: 'square', halo: 6, min: 2 }]] }],
    [cell, { wall: [['bunk', 1, { low: true }], ['chains', 1, { low: true }]], corner: [['strawFloor', 1]] }],
  ]);
  if (office) furnishAll(G, fl, [[office, { wall: [['desk', 1, { with: 'chair' }], ['bookshelf', 1], ['wallBanner', 1, { gap: 1, low: true, walk: false }]], corner: [['chest', 1]], center: [['mapTable', 1]] }]]);
  const tbl = fl.objects.find((q) => q.t === 'tableSquare');
  if (tbl) {
    onTable(K, fl, tbl, 'cardsDice');
    if (params.crowd !== 'empty') onTable(K, fl, tbl, 'tankards');
    if (night) onTable(K, fl, tbl, 'lantern');
  }
  addWindows(K, fl, room, [0, left ? 3 : 1], 2, isOut(fl));
  if (office) addWindows(K, fl, office, [0], 2, isOut(fl));
  addWindows(K, fl, tower, [0, 1, 2, 3], 2, isOut(fl));
  // Obergeschoss: Schlafsaal, Waffenkammer (Treppe), bei L die Kammer des Hauptmanns, Turmplattform
  const up = newFloor(1);
  G.ups.push(up);
  const dorm = addRoom(up, uid, hx, hy, gw, hd, 'wood', { name: 'dorm' });
  const capt = office ? addRoom(up, uid, hx + gw, hy, 3, hd, 'wood', { name: 'captain' }) : null;
  const arm = addRoom(up, uid, cx, hy, 3, hd, 'wood', { name: 'armory' });
  const top = addRoom(up, uid, tx, py + 1, 3, 3, 'stone', { name: 'platform' });
  innerWalls(up, uid);
  cellDoor(K, up, cx - 1, hy + hd - 1, 1);
  if (capt) cellDoor(K, up, hx + gw - 1, hy + 1, 1);
  K.put(up, 'stairsWood', sx, hall.y + hall.h / 2, 180, { flat: true, s: 0.66, v: 1, m: 0, room: arm });
  K.reserveRect(up, Math.floor(sx / C), hy + hd - 2, Math.floor(sx / C) + 1, hy + hd);
  K.reserveRect(up, cx, hy + hd - 1, cx + 3, hy + hd);
  K.put(up, 'spiral', top.x + top.w / 2, top.y + top.h / 2, 0, { flat: true, room: top, s: 0.8, m: 2 });
  for (const r of [dorm, arm, top, capt].filter(Boolean)) addWindows(K, up, r, [0, 1, 2, 3], 2, isOut(up));
  const occupied = { empty: 0.15, some: 0.45, full: 0.8 }[params.crowd] ?? 0.45;
  furnishAll(G, up, [
    [dorm, { wall: [['bunk', Math.floor(gw * 1.6), { low: true }]], corner: [['chest', 2], ['clothesPile', P.R() < occupied ? 1 : 0]] }],
    [arm, { wall: [['weaponRack', 2, { low: true }], ['armorStand', 1]], corner: [['crate', 1], ['barrel', 1]] }],
    [top, { corner: [['torch', 1], ['crate', 1]] }],
  ]);
  if (capt) furnishAll(G, up, [[capt, { wall: [['bed', 1, { low: true }], ['wardrobe', 1]], corner: [['chest', 1]], rug: 'rug' }]]);
  // Hof: Wachtürme am Tor, Pferde am Anbindebalken, Schießstand und Übungspuppen, Wachfeuer mit Bänken, Brunnen,
  // Pranger, Vorräte am Wachhaus, Zelte (M, L)
  const gy = py + ph;
  // Wachtürme am Tor (beim kleinen Posten nur einer)
  if (K.known('lookout')) for (const lx of S ? [gate - 1.15, gate + 3.15] : [P.R() < 0.5 ? gate - 1.15 : gate + 3.15]) yard('lookout', lx, gy - 1.2, 0, { tries: 4, spread: 0.2, m: 4 });
  const far = left ? px + pw : px; // Seite ohne Wachhaus
  const sg = left ? -1 : 1; // nach innen von dieser Seite aus
  const rail = yard(K.known('picketLine') ? 'picketLine' : 'fence', far + sg * 0.55, py + ph * 0.66, 90, { spread: 0.3, s: 0.8, m: 4 });
  if (rail) {
    const n = { empty: 1, some: 2, full: 3 }[params.crowd] ?? 2;
    for (let i = 0; i < n; i++) K.put(fl, 'stableHorse', rail.x + sg * 92, rail.y + (i - (n - 1) / 2) * 82 + P.rnd(-6, 6), (left ? 90 : 270) + P.rnd(-10, 10), { ...inYard, m: 4, pad: 2 });
    yard('hay', rail.x / C + sg * 0.5, rail.y / C - 2.1, 0, { spread: 0.2, m: 4 });
    yard('trough', rail.x / C + sg * 0.5, rail.y / C + 2.2, 90, { spread: 0.2, m: 4 });
  }
  // Brunnen neben dem Wachhaus, Wachfeuer mit Sitzstämmen in der Mitte des Hofs (vor dem Übungsplatz: beim kleinen
  // Posten ist der Hof eng)
  yard('well', hx + (left ? hw + 1.4 : -1.4), hy + hd + 1.6, 0, { spread: 0.6 });
  const fx = px + pw / 2 + (left ? 1.5 : -1.5);
  const fy = hy + hd + (ph - hd) / 2 + 0.4;
  const fire = yard(K.known('firePit') ? 'firePit' : 'campfire', fx, fy, 0, { spread: 0.6 });
  if (fire) {
    // Sitzstämme rund ums Feuer (quer zum Mittelpunkt), daneben Brennholz
    const a0 = P.rnd(0, 6.283);
    for (let i = 0; i < 3; i++) {
      const a = a0 + i * 2.094 + P.rnd(-0.2, 0.2);
      K.put(fl, K.known('fallenLog') ? 'fallenLog' : 'bench', fire.x + Math.cos(a) * 88, fire.y + Math.sin(a) * 88, (a * 180) / Math.PI + 90, { ...inYard, s: 0.62 });
    }
    yard('logs', fire.x / C - 1.6, fire.y / C + 1.2, 20, { spread: 0.4 });
  }
  // Schießstand an der Seite mit dem Wachhaus: Zielscheiben an der Palisade, Pfeile, Übungspuppen; ab M Waffenständer
  // und Pranger am Tor
  const near = left ? px : px + pw;
  const ty0 = pj + 1.6; // unterhalb der Hinterpforte
  for (let i = 0; i < 1 + (S ? 1 : 0); i++) yard('targetButt', near - sg * 0.6, ty0 + i * 1.6, left ? 90 : 270, { spread: 0.2, m: 4 });
  yard('arrows', near - sg * 1.6, ty0 + 0.6, P.rnd(0, 360), { spread: 0.4 });
  for (let i = 0; i < 1 + (S === 2 ? 1 : 0); i++) yard('dummy', near - sg * (3.6 + i * 1.8), ty0 + 0.8 + P.rnd(-0.4, 0.4), P.rnd(0, 360), { spread: 0.5 });
  if (S) {
    yard('weaponRack', near - sg * 5.5, gy - 0.6, 180, { spread: 0.5 });
    yard('stocks', gate - 2.6, gy - 2.8, 0, { spread: 0.5 });
  }
  cluster(G, fd.x / C + (left ? 1.6 : -1.6), hy + hd + 0.55, ['crate', 'barrel', 'crate', 'sack'], { ...inYard, flatY: 0.4 });
  if (S) yard(S === 2 && K.known('tentRound') ? 'tentRound' : 'tent', tx + 1.5, py + 5.8, P.rnd(-8, 8), { spread: 0.9, tries: 20 });
  if (S === 2) yard('tent', tx + 1.5 - sg * 2.6, py + 5.6, P.rnd(-8, 8), { spread: 0.9, tries: 20 });
  if (night) for (const lx of [gate - 0.4, gate + 2.4]) K.put(fl, 'torch', lx * C, (gy - 0.4) * C, 0, { ...inYard, m: 4, walk: false });
  // Hinter der Pforte: Holzstapel und Abort; vor dem Tor eine Straßensperre
  privy(G, (left ? px - 1.4 : px + pw + 1.4), pj - 1.6, 0);
  // Straßensperre ein Stück neben der Einmündung, quer zur Straße
  const bq = gate + 1 + (P.R() < 0.5 ? -1 : 1) * P.rnd(2.6, 4);
  outside(G, 'barricade', bq, road0(bq) + 0.15, slope(road0, bq), { spread: 0.3, onWay: true });
  scene.dirt.push({ k: 'brush', r: 170, pts: [[(px + 2.5) * C, fy * C], [(px + pw / 2) * C, (fy + 1.2) * C], [(px + pw - 2.5) * C, (fy + 0.4) * C], [(gate + 1) * C, (gy - 1) * C]] });
  fill(G, 'trees', 1.2, G.rows / 2, 1.6, G.rows / 3);
  fill(G, 'trees', G.cols - 1.2, G.rows / 2 - 2, 1.6, G.rows / 3.2);
  coverPass(G);
}

// --- Bauernhaus ---------------------------------------------------------------------------------------------------------
function farmhouse(G) {
  const { K, P, params, scene } = G;
  const fl = G.ground;
  const uid = K.o.uid;
  const S = params.size === 'S' ? 0 : params.size === 'M' ? 1 : 2;
  G.cols = [26, 32, 38][S];
  const lw = [10, 12, 14][S]; // Langhaus
  const ld = [4, 5, 5][S];
  const bx = ri(P, 3, 5);
  const by = ri(P, 6, 7);
  // Platz bis zur Straße: Hof, Schweinekoben und Obstgarten liegen davor
  G.rows = Math.max([20, 24, 28][S], Math.ceil(by + ld + 8.6 + 2.6 + 1.5));
  // Straße unter Hof, Koben und Obstgarten: dort nur abwärts geschwungen
  const road0 = road(G, by + ld + 8.6, 70, { fx0: bx - 1.5, fx1: bx + lw + 14 });
  // Langhaus: Wohnende (West), Querdiele (1), Stall (Ost)
  const liveW = Math.floor(lw * 0.5);
  const live = addRoom(fl, uid, bx, by, liveW, ld, S ? 'wood' : 'earth', { name: 'living', timber: true });
  const pass = addRoom(fl, uid, bx + liveW, by, 2, ld, 'earth', { name: 'passage', timber: true });
  const byre = addRoom(fl, uid, bx + liveW + 2, by, lw - liveW - 2, ld, 'earth', { name: 'byre', timber: true });
  for (const r of [live, pass, byre]) r.timber = true;
  fl.noWall.push([pass, byre]);
  innerWalls(fl, uid);
  const d1 = cellDoor(K, fl, bx + liveW, by, 0);
  const d2 = cellDoor(K, fl, bx + liveW + 1, by + ld - 1, 2);
  cellDoor(K, fl, bx + liveW - 1, by + 1 + ri(P, 0, ld - 3), 1);
  K.reserveRect(fl, bx + liveW, by, bx + liveW + 2, by + ld);
  // Wohnende: offene Feuerstelle zur Diele hin, am Giebel die Betten, an der Längswand der Tisch mit Hockern, dazu
  // Truhe, Regal, Spinnrad, Butterfass, Vorräte
  K.put(fl, K.known('hearthPit') ? 'hearthPit' : 'cookfire', live.x + live.w * 0.62 + P.rnd(-10, 10), live.y + live.h / 2, 0, { room: live, anchor: true, m: 60 });
  reservePaths(K, fl, G.cols, G.rows, roomDoorCells(fl, live));
  for (let i = 0; i < (S ? 2 : 1); i++) K.against(fl, live, 0, 60 + i * 100, 'bed', { low: true }) || K.against(fl, live, 3, live.h / 2 + (i ? 60 : -60), 'bed', { low: true });
  const kt = K.against(fl, live, 2, live.w * 0.3, 'kitchenTable', { low: true }) || K.against(fl, live, 0, live.w * 0.7, 'kitchenTable', { low: true });
  if (kt) {
    const a = ((kt.rot || 0) * Math.PI) / 180;
    for (const u of [-38, 38]) K.put(fl, 'stool', kt.x + Math.cos(a) * u - Math.sin(a) * 66, kt.y + Math.sin(a) * u + Math.cos(a) * 66, P.rnd(0, 360), { room: live });
    if (params.crowd !== 'empty') onTable(K, fl, kt, 'platter');
  }
  fillRoom(K, fl, live, { wall: [['shelf', 1], ['chest', 1, { low: true }]], corner: [['spinningWheel', 1], ['butterChurn', 1], ['sack', 1], ['barrel', 1]] }, { hot: 4 });
  // Stall: Kühe in Ständen, Stroh, Heu
  const cows = { empty: 1, some: 2, full: 3 }[params.crowd] ?? 2;
  const n = Math.floor(byre.w / C / 2);
  for (let i = 0; i < n; i++) {
    const cx = byre.x + (i * 2 + 1) * C;
    if (i < n - 1) K.put(fl, 'stallDivider', cx + C, byre.y + 70, 90, { force: true });
    if (i < cows) K.put(fl, 'cow', cx, byre.y + 82, P.rnd(-8, 8), { force: true });
    K.put(fl, 'strawFloor', cx, byre.y + byre.h / 2, P.rnd(0, 360), { flat: true });
  }
  K.reserveRect(fl, Math.round(byre.x / C), by + ld - 2, Math.round((byre.x + byre.w) / C), by + ld);
  K.against(fl, byre, 2, byre.w - 60, 'hay', { low: true });
  addWindows(K, fl, live, [0, 2, 3], 2, isOut(fl));
  // Scheune östlich (Stall-Bauweise mit Tor), Heuboden darüber
  const barnX = bx + lw + 3;
  const barnLen = Math.min(G.cols - barnX - 2, [6, 8, 10][S]);
  if (barnLen >= 6) {
    G.ups.push(newFloor(1));
    const st = stable(G, barnX, by - 1, barnLen, false, params.crowd === 'full' ? 1 : 0);
    G.hayloft = st.hay;
    const up = G.ups[0];
    const r = addRoom(up, uid, st.hay.x, st.hay.y, st.hay.w, st.hay.h, 'wood', { name: 'hayloft', timber: true });
    r.timber = true;
    K.put(up, 'ladder', st.hay.lx * C + C / 2, st.hay.ly * C + C / 2, st.hay.lrot, { flat: true, room: r, m: 0 });
    K.reserve(up, st.hay.lx, st.hay.ly);
    fillRoom(K, up, r, { corner: [['hay', 4], ['haystack', 2]], wall: [['hay', 3, { low: true }]] }, { hot: 4 });
  }
  // Hof und Umgebung: Brunnen, Misthaufen, Hühner, Schweinekoben, Heuhaufen, Holz, Wagen
  const yx = bx + lw / 2 + 1;
  const yy = by + ld + 2.6;
  scene.dirt.push({ k: 'brush', r: 140, pts: [[(bx + 2) * C, yy * C], [(barnX + 2) * C, (yy - 0.5) * C]] });
  outside(G, 'well', yx, yy + 0.4, 0, { spread: 0.6 });
  outside(G, 'dungHeap', bx + lw + 1, by + ld + 1.2, 0, { spread: 0.5 });
  outside(G, 'chickens', yx - 3, yy + 1, P.rnd(0, 360), { spread: 0.8 });
  outside(G, 'chickens', yx + 2.5, yy + 1.4, P.rnd(0, 360), { spread: 0.8 });
  outside(G, 'logs', bx - 1.2, by + 1.5, 90, { spread: 0.4 });
  outside(G, 'choppingBlock', bx - 1.4, by + 3.2, 0, { spread: 0.4 });
  outside(G, 'haystack', barnX + 2, by + 4.6, 0, { spread: 0.6 });
  outside(G, P.R() < 0.5 ? 'cart' : 'wagon', barnX + barnLen + 0.5, by + 5, P.rnd(-20, 20), { spread: 0.8 });
  // Schweinekoben: Zaun im Quadrat, Schlamm, Schweine
  const sx0 = bx + lw - 1;
  const sy0 = by + ld + 3.4;
  scene.dirt.push({ k: 'brush', r: 80, pts: [[(sx0 + 1.5) * C, (sy0 + 1.5) * C]] });
  fence(G, sx0 * C, sy0 * C, (sx0 + 3) * C, sy0 * C, true);
  fence(G, sx0 * C, (sy0 + 3) * C, (sx0 + 3) * C, (sy0 + 3) * C, true);
  fence(G, sx0 * C, sy0 * C + 12, sx0 * C, (sy0 + 3) * C - 12, true);
  fence(G, (sx0 + 3) * C, sy0 * C + 12, (sx0 + 3) * C, (sy0 + 2) * C, true);
  G.keep = [[sx0, sy0, sx0 + 3, sy0 + 3]];
  K.put(fl, 'pigs', (sx0 + 1.5) * C, (sy0 + 1.5) * C, P.rnd(0, 360), { force: true });
  privy(G, bx + 0.6, by - 1.8, 0);
  const dx2 = d2.x / C + P.rnd(-1.5, 2);
  path(G, [d2.x / C, d2.y / C], [dx2, road0(dx2)], 30, { db: [dx2 < d2.x / C ? -0.7 : 0.7, 1] });
  path(G, [d1.x / C, d1.y / C], [bx + 0.6, by - 2.6], 24, { da: [0, -1], db: [-1, 0] });
  // Felder hinter und neben dem Hof, Vogelscheuche, Obstbäume
  const crops = ['wheat', 'veg', 'barley'];
  scene.fields.push({ id: uid(), pts: [[0.4 * C, 0.4 * C], [(bx + lw + 1) * C, 0.4 * C], [(bx + lw + 1) * C, (by - 3) * C], [0.4 * C, (by - 3) * C]], crop: crops[ri(P, 0, 2)], border: 'hedge', seed: Math.floor(P.R() * 1e9) });
  if (by - 3 >= 2) outside(G, 'scarecrow', (bx + lw) / 2, (by - 3) / 2 + 0.2, 0, { tries: 4 });
  // zweites Feld zwischen Hof und Straße östlich des Schweinekobens, nur wenn genug Platz ist
  const fx = Math.max(sx0 + 4.5, barnX + 0.5);
  const fy0 = by + ld + 4.4;
  // die Unterkante folgt der Straße (mit Rain dazwischen)
  const edge = [];
  for (let x = G.cols - 0.4; x > fx; x -= 2) edge.push([x, road0(x) - 1.55]);
  edge.push([fx, road0(fx) - 1.55]);
  if (Math.min(...edge.map((q) => q[1])) - fy0 >= 2.4 && G.cols - 0.4 - fx >= 5) scene.fields.push({ id: uid(), pts: [[fx, fy0], [G.cols - 0.4, fy0], ...edge].map(([x, y]) => [Math.round(x * C), Math.round(y * C)]), crop: crops[ri(P, 0, 2)], border: 'fence', seed: Math.floor(P.R() * 1e9) });
  // Obstgarten: zwei versetzte Reihen junger Bäume, nicht ganz regelmäßig, einer fehlt manchmal
  for (let i = 0; i < 6; i++) {
    if (P.R() < 0.15) continue;
    outside(G, 'tree', bx + 1 + (i % 3) * 2.6 + (Math.floor(i / 3) ? 1.3 : 0) + P.rnd(-0.3, 0.3), by + ld + 4.5 + Math.floor(i / 3) * 2.3 + P.rnd(-0.3, 0.3), P.rnd(0, 360), { s: P.rnd(0.5, 0.62), tries: 3, spread: 0.3 });
  }
  fill(G, 'trees', G.cols - 1.5, by + 2, 1.8, 3);
  coverPass(G);
}

