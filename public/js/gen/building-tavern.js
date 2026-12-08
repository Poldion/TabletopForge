// Kartenbauer, Generator „building“: Schenke und Gasthof von innen. Raumprogramm nach Vorbildern (Regelwerk
// Abschnitt 3): vorn der Schankraum (Hauptür zur Straße), hinten ein Streifen Wirtschaftsräume – Küche hinter der Theke
// mit eigener Hintertür, Speisekammer mit Falltür in den Keller, dazu Stube, Kontor oder Spielzimmer. Die Theke steht vor
// der Küchenwand mit einem Gang dahinter, die Treppe sichtbar von der Theke an derselben Wand, der Kamin mit Sitzplatz am
// anderen Ende. Erst Laufwege (jede Tür, Thekenfront, Treppe, Kamin, Küchentür), dann Tische: lange Tafeln mit Bänken,
// runde Tische mit Hockern, Nischen und Zweiertische an den Wänden (0,25–0,45 Sitze je Feld, gut die Hälfte frei).
// Oben Gästezimmer verschiedener Größe am Flur, unten ein Gewölbekeller. Plan in Feldern, Straße unten (Süden),
// Hof rechts (Osten); building.js dreht und spiegelt danach.
import { C, addRoom, innerWalls, cellDoor, obbHit, shuffle } from './building-core.js';
import { tableGroup, addWindows, reservePaths, roomDoorCells, fillRoom, onTable, seatSides, storageRows } from './building-furnish.js';
import { counterDims } from './building-dims.js';

/** Breiten (Felder) aufteilen: Summe total, jede zwischen lo und hi, möglichst nicht zweimal dieselbe nebeneinander. */
export function partition(P, total, lo, hi) {
  for (let tries = 0; tries < 60; tries++) {
    const out = [];
    let left = total;
    while (left > 0) {
      if (left <= hi && left >= lo && (out.length || P.R() < 0.3)) {
        out.push(left);
        left = 0;
        break;
      }
      const max = Math.min(hi, left - lo);
      if (max < lo) break;
      let w = lo + Math.floor(P.R() * (max - lo + 1));
      if (out.length && w === out[out.length - 1] && max > lo) w = w === max ? w - 1 : w + 1;
      out.push(w);
      left -= w;
    }
    if (left === 0 && out.length) return out;
  }
  return [total];
}

/** Abmessungen und Raumprogramm je Art und Größe. */
export function tavernDims(arch, size, P) {
  const r = (a, b) => a + Math.floor(P.R() * (b - a + 1));
  const S = size === 'S' ? 0 : size === 'M' ? 1 : 2;
  if (arch === 'inn') return { W: [r(12, 13), r(15, 16), r(18, 20)][S], D: [r(11, 12), r(13, 14), r(15, 16)][S], k: [4, 4, 5][S] };
  if (arch === 'city_tavern') return { W: [r(9, 10), r(10, 12), r(12, 13)][S], D: [r(13, 14), r(15, 16), r(17, 18)][S], k: [5, 5, 6][S] };
  if (arch === 'dock_tavern') return { W: [r(11, 12), r(13, 14), r(15, 17)][S], D: [r(11, 12), r(12, 13), r(14, 15)][S], k: [4, 5, 5][S] };
  return { W: [r(9, 10), r(11, 12), r(12, 14)][S], D: [r(10, 11), r(12, 13), r(13, 14)][S], k: [4, 5, 5][S] };
}


/**
 * Das Haus von innen planen und einrichten. G: Laufkontext (K, P, ground, ups, lows, cols, rows, params, arch);
 * B: { bx, by, W, D, k, yardSide (1 = Osten, Hof/Gasse), backOut (Nordseite liegt frei), sideOut (Westseite liegt
 * frei), porch, bay, cellarHatch: 'north'|'east'|'south'|null }. Liefert Angaben für das Gelände (Türen nach draußen …).
 */
export function tavernHouse(G, B) {
  const { K, P, params, arch } = G;
  const fl = G.ground;
  const uid = K.o.uid;
  const { bx, by, W, D, k } = B;
  const crowd = params.crowd;
  const wealth = params.wealth;
  const night = params.time !== 'day';
  const S = params.size === 'S' ? 0 : params.size === 'M' ? 1 : 2;
  const seedy = arch === 'seedy';
  const life = { empty: 0.12, some: 0.55, full: 0.9 }[crowd] ?? 0.5;
  const out = { doors: [], hatch: null };

  // --- 1. Wirtschaftsstreifen hinten (West → Ost, die Küche liegt am Hof) --------------------------------------------
  const kw = Math.min(W - 4, [5, 6, 7][S] + (W >= 15 ? 0 : -1) + (arch === 'city_tavern' && W <= 10 ? 1 : 0));
  const pw = W - kw >= 6 ? 3 : 2;
  let rest = W - kw - pw;
  const back = []; // [{ kind, w }]
  if (rest >= 3) {
    const kinds = seedy ? ['gaming', 'store'] : arch === 'inn' ? ['parlour', 'office'] : arch === 'dock_tavern' ? ['store', 'office'] : ['office', 'parlour'];
    if (rest >= 8) {
      const a = 4 + Math.floor(P.R() * (rest - 7));
      back.push({ kind: kinds[0], w: a }, { kind: kinds[1], w: rest - a });
    } else back.push({ kind: kinds[0], w: rest });
    rest = 0;
  }
  back.push({ kind: 'pantry', w: pw + rest }, { kind: 'kitchen', w: kw });
  const R = {}; // Räume nach Art
  let x = bx;
  for (const b of back) {
    const floor = b.kind === 'kitchen' || b.kind === 'pantry' || b.kind === 'store' ? (seedy ? 'earth' : 'stone') : b.kind === 'parlour' ? 'woodDark' : 'wood';
    R[b.kind] = addRoom(fl, uid, x, by, b.w, k, floor, { name: b.kind });
    R[b.kind].cells = { x, y: by, w: b.w, h: k };
    x += b.w;
  }
  // --- 2. Schankraum, dazu ggf. ein Nebenzimmer (Ecke) vorn am anderen Ende, ein Erker, eine Veranda ----------------
  const tapFloor = seedy ? (P.R() < 0.5 ? 'woodDark' : 'earth') : wealth > 0.65 ? 'woodLight' : P.R() < 0.5 ? 'wood' : 'woodDark';
  let tx0 = bx;
  let tw = W;
  if (S === 2 && W >= 16 && !seedy && P.R() < 0.6) {
    const sw = 4 + Math.floor(P.R() * 2);
    R.snug = addRoom(fl, uid, bx, by + k, sw, D - k, wealth > 0.5 ? 'woodDark' : tapFloor, { name: 'snug' });
    R.snug.cells = { x: bx, y: by + k, w: sw, h: D - k };
    tx0 = bx + sw;
    tw = W - sw;
  }
  const tap = addRoom(fl, uid, tx0, by + k, tw, D - k, tapFloor, { name: 'taproom' });
  R.tap = tap;
  const T = { x0: tx0, y0: by + k, x1: tx0 + tw, y1: by + D }; // Felder
  if (B.bay && tw >= 10) {
    const bw = 3 + Math.floor(P.R() * 2);
    const bxx = T.x0 + 1 + Math.floor(P.R() * 2);
    R.bay = addRoom(fl, uid, bxx, T.y1, bw, 2, tapFloor, { name: 'bay' });
    fl.noWall.push([tap, R.bay]);
    // die offene Seite zum Erker gilt als Öffnung (nichts an diese „Wand“) und bleibt samt einem Feld davor frei
    fl.spans.push({ x: (bxx + bw / 2) * C, y: T.y1 * C, a: 0, w: bw * C });
    K.reserveRect(fl, bxx, T.y1 - 1, bxx + bw, T.y1);
    K.reserve(fl, bxx, T.y1);
    K.reserve(fl, bxx + bw - 1, T.y1);
  }
  innerWalls(fl, uid, (a, b) => (a.floor === 'stone' && b.floor === 'stone' ? 'stone' : 'wood'));

  // --- 3. Türen ------------------------------------------------------------------------------------------------------
  const kc = R.kitchen.cells;
  const svc = T.y1 - T.y0 >= 10 && !seedy ? 2 : 1; // Gang hinter der Theke: mit Regalwand (2) oder ohne (1)
  const Lc = Math.min(kw - 1, [4, 5, 6][S] - (seedy ? 1 : 0));
  const bz0 = T.x1 - 1 - Lc; // Spalte der Thekenklappe
  const kdx = Math.max(kc.x, bz0 + 1) + Math.floor(P.R() * Math.max(1, Math.min(T.x1 - 2, kc.x + kc.w - 1) - Math.max(kc.x, bz0 + 1) + 1));
  cellDoor(K, fl, Math.min(kdx, T.x1 - 2), T.y0, 0); // Küche ↔ Thekengang
  const kitchenDoorX = Math.min(kdx, T.x1 - 2);
  // Hintertür der Küche: zum Hof (Osten) oder nach hinten
  const kback = B.yardSide === 1 && B.kitchenBack !== 'north' && P.R() < 0.75 ? cellDoor(K, fl, kc.x + kc.w - 1, by + 1 + Math.floor(P.R() * (k - 2)), 1) : cellDoor(K, fl, kc.x + 1 + Math.floor(P.R() * (kc.w - 2)), by, 0);
  out.doors.push(kback);
  // Speisekammer von der Küche aus
  const pc = R.pantry.cells;
  cellDoor(K, fl, pc.x + pc.w - 1, by + 1 + Math.floor(P.R() * (k - 2)), 1);
  // Treppe: an der Rückwand des Schankraums, westlich der Theke, mit Abstand
  const stairLen = 3;
  const sMax = bz0 - 1 - stairLen;
  const sMin = T.x0 + 1;
  const sx = sMax >= sMin ? sMin + Math.floor(P.R() * (sMax - sMin + 1)) : Math.max(T.x0, sMax);
  // übrige Hinterzimmer: Tür zum Schankraum (nicht über der Treppe) bzw. zum Nachbarn
  for (const b of back) {
    if (b.kind === 'kitchen' || b.kind === 'pantry') continue;
    const c = R[b.kind].cells;
    const cand = [];
    for (let i = c.x; i < c.x + c.w; i++) if (i >= T.x0 && i < T.x1 && (i < sx - 1 || i > sx + stairLen) && i !== bz0) cand.push(i);
    if (cand.length) cellDoor(K, fl, cand[Math.floor(P.R() * cand.length)], T.y0, 0);
    else if (R.snug && c.x < T.x0) cellDoor(K, fl, Math.min(c.x + 1, T.x0 - 1), by + k - 1, 2); // hinunter ins Nebenzimmer
    else cellDoor(K, fl, c.x + c.w - 1, by + 1, 1);
  }
  if (R.snug) {
    // offener Durchgang (Mauerbogen, zwei Felder) zwischen Schankraum und Nebenzimmer
    cellDoor(K, fl, T.x0 - 1, Math.min(T.y1 - 2, T.y0 + svc + 2), 1, 'gap', 140);
  }
  // Haupttür vorn: im mittleren Drittel, nicht im Erker
  let md = T.x0 + Math.floor(tw / 3) + Math.floor(P.R() * Math.max(1, Math.floor(tw / 3)));
  if (R.bay) {
    const b0 = R.bay.x / C;
    const b1 = b0 + R.bay.w / C;
    if (md >= b0 - 1 && md <= b1) md = Math.min(T.x1 - 2, b1 + 1);
  }
  const mainDoor = cellDoor(K, fl, md, T.y1 - 1, 2);
  out.doors.push(mainDoor);
  out.mainDoor = mainDoor;
  out.mainCell = [md, T.y1];
  // Seitentür zum Hof bzw. zur Gasse (vordere Hälfte der Seitenwand)
  // Gasse vor der Theke (vor den Hockern): dorthin öffnen sich die Seitentüren
  const ra = Math.min(T.y1 - 2, T.y0 + svc + 2);
  if (B.yardSide === 1) {
    out.sideDoor = cellDoor(K, fl, T.x1 - 1, ra, 1);
    out.doors.push(out.sideDoor);
  }
  if (B.sideOut && !R.snug && P.R() < 0.5) out.doors.push(cellDoor(K, fl, T.x0, ra, 3));

  // --- 4. Feste Stücke: Theke mit Gang, Treppe, Kamin ----------------------------------------------------------------
  const px = (i) => i * C;
  // Thekengang und Klappe freihalten, dahinter Regale/Fässer an der Wand
  const rs = T.y0 + svc - 1; // Zeile des Gangs
  const rc = T.y0 + svc; // Zeile der Theke
  K.reserveRect(fl, bz0, rs, T.x1, rs + 1);
  K.reserve(fl, bz0, rc);
  K.reserve(fl, bz0, rc + 1);
  K.reserve(fl, bz0 - 1, rc + 1);
  K.reserve(fl, kitchenDoorX, T.y0);
  const cv = Lc - 2;
  const counter = K.known('counter')
    ? K.put(fl, 'counter', px(bz0 + 1) + (Lc * C) / 2, px(rc) + 33 + 2, 0, { room: tap, v: cv, dims: counterDims(cv), anchor: true, walk: false, m: 4 })
    : K.put(fl, 'bar', px(bz0 + 1) + (Lc * C) / 2, px(rc) + 33, 0, { room: tap, s: Math.min(1, (Lc * C - 6) / 300), anchor: true, walk: false, m: 4 });
  if (svc === 2) {
    // Regalwand hinter dem Gang: Fässchen auf dem Bock, Regale mit Flaschen, ein Fass – nur nicht vor der Küchentür
    const wallItems = ['kegRack', 'shelf', 'kegRack', 'shelf', 'barrel'].filter((t) => K.known(t));
    let u = (bz0 - T.x0) * C + 12;
    for (const t of wallItems) {
      const [w] = K.sizeOf(t);
      while (u + w < tw * C - 8) {
        const mid = px(T.x0) + u + w / 2;
        if (Math.abs(mid - px(kitchenDoorX) - C / 2) < w / 2 + 40) {
          u += 35;
          continue;
        }
        if (K.against(fl, tap, 0, u + w / 2, t, { walk: false, low: true, avoid: [{ x: px(kitchenDoorX) + C / 2, y: px(T.y0) + C / 2, hw: 30, hh: 30, rot: 0 }] })) {
          u += w + 4;
          break;
        }
        u += 35;
      }
    }
  } else {
    // nur am Ende des Gangs ein paar Fässer
    K.put(fl, 'barrel', px(T.x1) - 36, px(rs) + 36, 0, { room: tap, walk: false });
  }
  // Hocker vor der Theke (einige zurückgeschoben)
  if (counter) {
    const n = Math.max(2, Lc - 1 - (crowd === 'empty' ? 1 : 0));
    for (let i = 0; i < n; i++) {
      const sxp = px(bz0 + 1) + ((i + 0.5) / n) * Lc * C + P.rnd(-6, 6);
      K.put(fl, 'stool', sxp, px(rc + 1) + 22 + (P.R() < 0.25 ? P.rnd(4, 14) : 0), P.rnd(0, 360), { room: tap });
    }
  }
  // Treppe nach oben (steigt nach Osten), Fußfeld frei
  const hasUp = G.ups.length > 0 || G.wantUp;
  if (hasUp) {
    K.put(fl, K.known('stairsWood') ? 'stairsWood' : 'stairs', px(sx) + (stairLen * C) / 2, px(T.y0) + C / 2, 90, { room: tap, walk: false, flat: true, v: 0, m: 2 });
    K.reserveRect(fl, sx, T.y0, sx + stairLen, T.y0 + 1);
    K.reserve(fl, sx - 1, T.y0);
    K.reserve(fl, sx, T.y0 + 1);
  }
  out.stairs = { x: sx, y: T.y0, len: stairLen };
  // Kamin: an der freien Stirnwand (Westen), an der Front oder (groß) frei stehend als Doppelkamin
  const hearthMode = R.snug ? 'snugwall' : tw >= 15 && D - k >= 9 && P.R() < 0.35 ? 'center' : P.R() < 0.62 ? 'side' : 'front';
  const hearth = placeHearth(G, fl, tap, T, hearthMode, { md, rc, bz0, svc });
  out.hearth = hearth;

  // Herd an die Außenwand der Küche, bevor Fenster kommen
  const kr = R.kitchen;
  for (const [side, u] of [[0, kr.w / 2 + P.rnd(-1, 1) * Math.max(0, kr.w / 2 - 90)], [0, 80], [0, kr.w - 80], [1, kr.h / 2], [3, kr.h / 2], [1, 80], [3, 80], [1, kr.h - 80], [3, kr.h - 80]]) {
    kr.stove = K.against(fl, kr, side, u, 'stove', { anchor: true });
    if (kr.stove) break;
  }

  // --- 5. Fenster -----------------------------------------------------------------------------------------------------
  const outside = (x2, y2) => !fl.rooms.some((r) => !r.open && x2 > r.x && x2 < r.x + r.w && y2 > r.y && y2 < r.y + r.h) && !roofAt(G, x2, y2);
  addWindows(K, fl, tap, [2, 3, 1], 3, outside);
  if (R.bay) addWindows(K, fl, R.bay, [2, 1, 3], 2, outside);
  if (R.snug) addWindows(K, fl, R.snug, [2, 3], 3, outside);
  for (const b of back) addWindows(K, fl, R[b.kind], b.kind === 'pantry' ? [0] : [0, 3, 1], b.kind === 'kitchen' ? 3 : 4, outside);

  // --- 6. Laufwege im Schankraum: alle Türen, Thekenfront, Treppe, Kamin, Küchentür ----------------------------------
  // Hauptwege zuerst: Gasse vor der Theke über die ganze Breite, Gang von der Haupttür dorthin; alles andere
  // schließt mit kurzen, geraden Wegen an
  const trunk = [];
  for (let i = Math.min(md, bz0); i <= (B.yardSide === 1 ? T.x1 - 1 : Math.max(md, bz0)); i++) trunk.push([i, ra]);
  for (let j = ra; j < T.y1; j++) trunk.push([md, j]);
  for (const c of trunk) K.reserve(fl, ...c);
  const keys = [[md, T.y1 - 1], [bz0, rc + 1], [bz0, rs], [kitchenDoorX, rs]];
  if (hasUp) keys.push([sx - 1, T.y0], [sx, T.y0 + 1]);
  if (hearth?.front) keys.push(hearth.front);
  if (R.bay) keys.push([Math.round(R.bay.x / C), T.y1 - 1]); // der Erker hängt am Wegenetz
  for (const c of roomDoorCells(fl, tap)) keys.push(c);
  reservePaths(K, fl, G.cols, G.rows, keys, { net: trunk });

  // --- 7. Tische ------------------------------------------------------------------------------------------------------
  const tables = [];
  if (R.bay) {
    // Fensterplatz im Erker: Bank unter dem Fenster, Tisch davor
    const bay = R.bay;
    // Tisch etwas kleiner: links und rechts davon bleibt je ein Feld begehbar
    const tb = K.put(fl, 'tableSquare', bay.x + bay.w / 2, bay.y + 62, 0, { s: 0.86, room: { x: bay.x, y: bay.y - 70, w: bay.w, h: bay.h + 70 } });
    if (tb) {
      const g = fl.fp[fl.fp.length - 1];
      g.group = K.group();
      K.against(fl, bay, 2, bay.w / 2, 'bench', { s: Math.min(1, (bay.w - 30) / 216), low: true, group: g.group });
      tables.push(tb);
    }
  }
  tables.push(...fillTaproom(G, fl, tap, T, { seedy, hearth, svc, rc, bz0 }));
  if (R.snug) {
    // kleines Nebenzimmer: Kamin an der Außenwand, eine Tafel
    const sn = R.snug;
    K.against(fl, sn, 3, sn.h / 2 + P.rnd(-35, 35), 'fireplace');
    const g = tableGroup(K, fl, sn, 'long', sn.x + sn.w / 2 + 20, sn.y + sn.h / 2, 90, { halo: 6 }) || tableGroup(K, fl, sn, 'big', sn.x + sn.w / 2 + 20, sn.y + sn.h / 2, 0, { halo: 6 });
    if (g) tables.push(g.table);
    if (wealth > 0.4) K.put(fl, 'rug', sn.x + sn.w / 2 + 20, sn.y + sn.h / 2, 90, { flat: true, room: sn, s: Math.min(1.2, (sn.h - 80) / 170) });
    K.against(fl, sn, 0, sn.w / 2, 'shelf');
  }

  // --- 8. Nebenräume ------------------------------------------------------------------------------------------------
  furnishKitchen(G, fl, R.kitchen);
  out.trap = furnishPantry(G, fl, R.pantry);
  for (const b of back) {
    const r = R[b.kind];
    if (b.kind === 'parlour') {
      reservePaths(K, fl, G.cols, G.rows, roomDoorCells(fl, r));
      fillRoom(K, fl, r, { rug: wealth > 0.35 ? 'rug' : null, wall: [['fireplace', 1], ['shelf', 1], ['candelabra', wealth > 0.5 ? 1 : 0]], corner: [['armchair', 1]], center: [['longTable', 1, { group: 'long', halo: 4 }]] });
    } else if (b.kind === 'office') {
      reservePaths(K, fl, G.cols, G.rows, roomDoorCells(fl, r));
      fillRoom(K, fl, r, { wall: [['desk', 1, { with: 'chair' }], ['shelf', 1], ['bookshelf', wealth > 0.5 ? 1 : 0]], corner: [['chest', 1], ['crate', 1]] });
    } else if (b.kind === 'store') {
      reservePaths(K, fl, G.cols, G.rows, roomDoorCells(fl, r));
      fillRoom(K, fl, r, { wall: [['shelf', 1], ['crateStack', 1], ['barrelRack', 1]], corner: [['barrel', 2], ['crate', 2], ['sack', 2], ['ropeCoil', arch === 'dock_tavern' ? 1 : 0]] });
    } else if (b.kind === 'gaming') {
      reservePaths(K, fl, G.cols, G.rows, roomDoorCells(fl, r));
      const g = tableGroup(K, fl, r, 'square', r.x + r.w / 2, r.y + r.h / 2, P.rnd(-8, 8), { ends: [-1, 1], halo: 4, messy: 0.4 });
      if (g) {
        onTable(K, fl, g.table, 'cardsDice');
        onTable(K, fl, g.table, 'tankards');
        if (night) onTable(K, fl, g.table, 'lantern');
      }
      fillRoom(K, fl, r, { wall: [['chest', 1], ['shelf', 1]], corner: [['crate', 1], ['barrel', 1]] });
    }
  }

  // --- 9. Lebenszeichen ---------------------------------------------------------------------------------------------
  life2(G, fl, tap, tables, { life, night, md, T, rc, bz0, hearth, counter });

  // --- 10. Obergeschoss(e) und Keller ---------------------------------------------------------------------------------
  if (hasUp) upperFloors(G, B, R, out);
  if (G.wantCellar) cellar(G, B, R, out);
  out.rooms = R;
  out.T = T;
  return out;
}

/** Steht an der Stelle (px) ein Nachbarhaus (Dach im Erdgeschoss)? Dort hinein gehen keine Fenster. */
const roofAt = (G, x, y) => G.ground.fp.some((f) => f.obj.t === 'roofBlock' && obbHit({ x, y, hw: 1, hh: 1, rot: 0 }, f));

/** Kamin mit Sitzplatz (Teppich, Sessel oder Bank, Holz, Hund). Liefert { front: [i, j] } oder null. */
function placeHearth(G, fl, tap, T, mode, { md, rc }) {
  const { K, P } = G;
  const life = G.params.crowd !== 'empty';
  let fire = null;
  let side = 3;
  if (mode === 'center') {
    // Doppelkamin mitten im Raum: zwei Feuerstellen Rücken an Rücken
    // in die Mitte der größeren Hälfte neben dem Hauptgang
    const west = md - T.x0 > T.x1 - md - 1;
    const cx = (west ? (T.x0 + md) / 2 : (md + 1 + T.x1) / 2) * C;
    const cy = (Math.max(rc + 4.5, (rc + 3 + T.y1) / 2)) * C;
    const a = K.put(fl, 'fireplace', cx, cy - 34, 180, { room: tap, anchor: true, m: 140 });
    const b = a && K.put(fl, 'fireplace', cx, cy + 34, 0, { room: tap, anchor: true, m: 140 });
    if (a && b) {
      for (const [dy, rot] of [[-1, 180], [1, 0]]) {
        K.reserve(fl, Math.floor(cx / C), Math.floor((cy + dy * 105) / C));
        for (const sg of [-1, 1]) K.put(fl, 'armchair', cx + sg * 72, cy + dy * 150, rot + 180 + sg * 20, { room: tap });
      }
      return { front: [Math.floor(cx / C), Math.floor((cy + 105) / C)], fire: a };
    }
    if (a) K.remove(fl, a);
    mode = 'side';
  }
  if (mode === 'side' || mode === 'snugwall') {
    side = 3;
    const free0 = rc + 3;
    const u = (Math.max(free0, T.y0 + 2) + (T.y1 - Math.max(free0, T.y0 + 2)) / 2 - T.y0) * C + P.rnd(-30, 30);
    fire = K.against(fl, tap, 3, u, 'fireplace', { anchor: true });
  }
  if (!fire) {
    side = 2;
    // an die Front, weit weg von der Haupttür
    const left = md - T.x0 > T.x1 - md;
    const u = left ? (md - T.x0) * C / 2 : (md + 1 - T.x0) * C + (T.x1 - md - 1) * C / 2;
    fire = K.against(fl, tap, 2, u, 'fireplace', { anchor: true });
  }
  if (!fire) return null;
  // vor dem Feuer zwei Felder frei, dann die Sitzecke
  const a = ((fire.rot || 0) * Math.PI) / 180;
  const [nx, ny] = [-Math.sin(a), Math.cos(a)];
  const fx = fire.x + nx * 70;
  const fy = fire.y + ny * 70;
  const front = [Math.floor(fx / C), Math.floor(fy / C)];
  K.reserve(fl, ...front);
  const sx = fire.x + nx * 165;
  const sy = fire.y + ny * 165;
  K.put(fl, P.R() < 0.5 ? 'rug' : 'rugRound', fire.x + nx * 120, fire.y + ny * 120, fire.rot || 0, { flat: true, room: tap, s: 0.9 });
  const [ux, uy] = [Math.cos(a), Math.sin(a)];
  if (P.R() < 0.55) {
    for (const sg of [-1, 1]) K.put(fl, 'armchair', sx + ux * sg * 62, sy + uy * sg * 62, (fire.rot || 0) + 180 - sg * 22, { room: tap });
  } else K.put(fl, 'bench', sx, sy, fire.rot || 0, { room: tap, s: 0.75 });
  // Holz neben dem Kamin
  const lx = fire.x + ux * (P.R() < 0.5 ? -1 : 1) * 128;
  const ly = fire.y + uy * 0;
  K.put(fl, 'logs', lx + nx * 6, ly + ny * 6, (fire.rot || 0) + 90, { room: tap }) || K.put(fl, 'logs', fire.x - ux * 128 + nx * 6, fire.y - uy * 128 + ny * 6, (fire.rot || 0) + 90, { room: tap });
  if (life && P.R() < 0.75) K.put(fl, 'sleepingDog', fire.x + nx * 105 + ux * P.rnd(-40, 40), fire.y + ny * 105 + uy * P.rnd(-40, 40), P.rnd(0, 360), { room: tap, walk: false });
  return { front, fire, side };
}

/**
 * Tische im Schankraum: an freien Wänden Nischen und Zweiertische, in der Mitte lange Tafeln (in Reihen) und runde
 * Tische in lockeren Gruppen, bis 0,25–0,45 Sitze je Feld erreicht sind. Liefert die Tische.
 */
function fillTaproom(G, fl, tap, T, { seedy }) {
  const { K, P, params } = G;
  const area = (T.x1 - T.x0) * (T.y1 - T.y0);
  const target = area * (seedy ? 0.28 : 0.3 + params.wealth * 0.08 + (params.crowd === 'full' ? 0.05 : 0));
  const messy = seedy ? 0.35 : params.crowd === 'full' ? 0.22 : 0.12;
  const tables = [];
  let seats = 0;
  // 1. an den Wänden: Nischen (Kirchenbänke als hohe Lehnen) oder Zweiertische, je nach Art
  const booths = seedy || G.arch === 'city_tavern' || P.R() < 0.35;
  for (const side of shuffle(P, [2, 3, 1])) {
    const len = K.sideLen(tap, side);
    for (let u = 110; u < len - 110; u += 35) {
      if (seats >= target * 0.45) break;
      const g = booths ? booth(G, fl, tap, side, u, seedy) : wallPair(G, fl, tap, side, u, messy);
      if (g) {
        const me = fl.fp.find((f) => f.obj === g.table);
        if (fl.fp.some((f) => f !== me && f.halo && obbHit(me.halo, f.halo, 36))) {
          K.remove(fl, g.table);
          continue;
        }
      }
      if (g) {
        tables.push(g.table);
        seats += g.seats;
        u += 150;
      }
    }
  }
  // 2. Tafeln in Reihen: zwei, drei lange Tische parallel zur langen Raumseite
  const along = T.x1 - T.x0 >= T.y1 - T.y0 ? 0 : 90;
  if (!seedy && area >= 70 && P.R() < 0.8) {
    const cx = (T.x0 + T.x1) / 2 * C + P.rnd(-1, 1) * C * 1.5;
    const cy = (T.y0 + T.y1) / 2 * C + C + P.rnd(-0.5, 0.5) * C;
    for (const off of [0, 1, -1, 2, -2]) {
      const dx = along ? off * 190 : P.rnd(-10, 10);
      const dy = along ? P.rnd(-10, 10) : off * 190;
      const g = tableGroup(K, fl, tap, 'long', cx + dx, cy + dy, along + P.rnd(-4, 4), { messy, halo: 34 });
      if (g) {
        tables.push(g.table);
        seats += g.seats;
      }
      if (seats >= target * 0.8) break;
    }
  }
  // 3. Rest: runde und große runde Tische, lockere Gruppen – Stellen weit weg von allem zuerst versuchen
  const solids = () => fl.fp.filter((f) => f.solid);
  for (let tries = 0; tries < 26 && seats < target; tries++) {
    const q = P.R();
    // Hafenkneipe: Fässer als Stehtische, grobe Tafeln mit Bänken; Spelunke: kleine Tische und Fässer
    const type = seedy ? (q < 0.55 ? 'round' : q < 0.75 ? 'barrel' : 'square') : G.arch === 'dock_tavern' ? (q < 0.3 ? 'barrel' : q < 0.55 ? 'long' : q < 0.82 ? 'round' : 'square') : q < 0.42 ? 'round' : q < 0.62 ? 'long' : q < 0.8 ? 'big' : 'square';
    const cand = [];
    const sol = solids();
    for (let k = 0; k < 40; k++) {
      const x = (Math.round(P.rnd(T.x0 + 1.2, T.x1 - 1.2) * 2) / 2) * C;
      const y = (Math.round(P.rnd(T.y0 + 1.2, T.y1 - 1.2) * 2) / 2) * C;
      const d = sol.reduce((m, f) => Math.min(m, Math.hypot(f.x - x, f.y - y) - Math.max(f.hw, f.hh)), 999);
      cand.push({ x, y, d: d + P.rnd(0, 25) });
    }
    cand.sort((a, b) => b.d - a.d);
    let g = null;
    for (const c of cand.slice(0, 14)) {
      g = tableGroup(K, fl, tap, type, c.x, c.y, type === 'long' ? along + P.rnd(-4, 4) : P.rnd(-12, 12), { messy, halo: seedy ? 40 : 34, seat: seedy && P.R() < 0.5 ? 'stool' : undefined, ends: type === 'square' && P.R() < 0.6 ? [-1, 1] : undefined });
      if (g) break;
    }
    if (g) {
      tables.push(g.table);
      seats += g.seats;
    }
  }
  // enger Schankraum: Lücken mit Fässern als Stehtischen (kleinste Gruppe) füllen, bis wenigstens drei Viertel der
  // Sitzplätze stehen
  for (let tries = 0; tries < 30 && seats < target * 0.75; tries++) {
    const x = (Math.round(P.rnd(T.x0 + 1, T.x1 - 1) * 2) / 2) * C;
    const y = (Math.round(P.rnd(T.y0 + 2, T.y1 - 1) * 2) / 2) * C;
    const g = tableGroup(K, fl, tap, 'barrel', x, y, P.rnd(0, 90), { messy, halo: 22, n: 2 });
    if (g) {
      tables.push(g.table);
      seats += g.seats;
    }
  }
  fl.stats = { ...(fl.stats || {}), taproomSeats: seats, taproomArea: area };
  return tables;
}

/** Nische an der Wand: Tisch mit zwei hohen Bänken quer zur Wand (Spelunke: mit Vorhang). */
function booth(G, fl, tap, side, u, seedy) {
  const { K, P } = G;
  if (!K.known('pew')) return null;
  const g = K.group();
  const tbl = K.against(fl, tap, side, u, 'tableSquare', { gap: 22, group: g, low: true, s: 0.85, pad: 4 });
  if (!tbl) return null;
  const a = ((tbl.rot || 0) * Math.PI) / 180;
  const [ux, uy, nx, ny] = [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a)];
  let n = 0;
  for (const sg of [-1, 1]) {
    // Bank quer zur Wand, Lehne außen
    const x = tbl.x + ux * sg * 66 + nx * 12;
    const y = tbl.y + uy * sg * 66 + ny * 12;
    if (K.put(fl, 'pew', x, y, (tbl.rot || 0) + (sg > 0 ? 90 : 270), { room: tap, group: g, pad: 1, s: 0.8 })) n += 2;
  }
  if (n < 4) {
    K.remove(fl, tbl);
    return null;
  }
  if (seedy && K.known('curtain')) K.put(fl, 'curtain', tbl.x + nx * 92, tbl.y + ny * 92, tbl.rot || 0, { top: true, force: true, s: 0.9, group: g });
  fl.fp.find((f) => f.obj === tbl).halo = { x: tbl.x + nx * 14, y: tbl.y + ny * 14, hw: 92, hh: 74, rot: tbl.rot || 0 };
  void P;
  return { table: tbl, seats: n };
}

/** Zweiertisch an der Wand: kleiner eckiger Tisch, Stühle an den Seiten. */
function wallPair(G, fl, tap, side, u, messy) {
  const { K } = G;
  const g = K.group();
  const tbl = K.against(fl, tap, side, u, 'tableSquare', { gap: 10, group: g, low: true, s: 0.8, pad: 26 });
  if (!tbl) return null;
  const n = seatSides(K, fl, tap, tbl, 'chair', 1, { group: g, messy, sides: [], ends: [-1, 1] });
  if (n < 2) {
    K.remove(fl, tbl);
    return null;
  }
  const a = ((tbl.rot || 0) * Math.PI) / 180;
  fl.fp.find((f) => f.obj === tbl).halo = { x: tbl.x - Math.sin(a) * 4, y: tbl.y + Math.cos(a) * 4, hw: 88, hh: 46, rot: tbl.rot || 0 };
  return { table: tbl, seats: n };
}

/** Küche: Herd an der Außenwand, Arbeitstisch, Regale, Vorräte, Holz; Wege zwischen den Türen frei. */
function furnishKitchen(G, fl, r) {
  const { K, P } = G;
  reservePaths(K, fl, G.cols, G.rows, roomDoorCells(fl, r));
  const stove = r.stove || K.against(fl, r, 3, r.h / 2, 'stove', { anchor: true }) || K.against(fl, r, 1, r.h / 2, 'stove', { anchor: true });
  if (stove && K.known('cauldron') && P.R() < 0.6) {
    const a = ((stove.rot || 0) * Math.PI) / 180;
    K.put(fl, 'cauldron', stove.x + Math.cos(a) * 100, stove.y + Math.sin(a) * 100, 0, { room: r });
  }
  fillRoom(K, fl, r, {
    wall: [['shelf', 2], ['barrelRack', P.R() < 0.4 ? 1 : 0], ['logs', 1, { low: true }]],
    corner: [['barrel', 1], ['sack', 2], ['baskets', 1], ['amphorae', P.R() < 0.5 ? 1 : 0]],
    center: [['kitchenTable', 1, { group: 'kitchen', halo: 6, min: 0 }]],
  });
  const tbl = fl.objects.find((q) => q.t === 'kitchenTable' && Math.abs(q.x - (r.x + r.w / 2)) < r.w && Math.abs(q.y - (r.y + r.h / 2)) < r.h);
  if (tbl && P.R() < 0.7) onTable(K, fl, tbl, 'platter');
}

/** Speisekammer: Regale, Säcke, Fässer, Körbe; Falltür in den Keller an einem freien Feld. Liefert [i, j] der Falltür. */
function furnishPantry(G, fl, r) {
  const { K, P } = G;
  const cells = roomDoorCells(fl, r);
  const ci = Math.round(r.x / C);
  const cj = Math.round(r.y / C);
  const w = Math.round(r.w / C);
  const h = Math.round(r.h / C);
  // Falltür: Feld mitten im Raum, das an den Türweg grenzt
  let trap = null;
  if (G.wantCellar) {
    const opts = [];
    for (let i = ci; i < ci + w; i++) for (let j = cj + 1; j < cj + h - 1; j++) if (!cells.some(([a, b]) => a === i && b === j)) opts.push([i, j]);
    // Schlüssel je Feld einmal würfeln (ein Vergleich mit Zufall wäre widersprüchlich und je Browser anders)
    const keyed = opts.map((c) => [Math.abs(c[1] - (cj + h / 2)) + P.R() - 0.5, c]);
    keyed.sort((a, b) => a[0] - b[0]);
    trap = keyed[0]?.[1] || null;
    if (trap) {
      // Falltür genau ein Feld groß (passt auch in ein Randfeld)
      K.put(fl, 'trapdoor', trap[0] * C + C / 2, trap[1] * C + C / 2, 0, { flat: true, room: r, m: 0, s: 0.76 });
      K.reserve(fl, ...trap);
      reservePaths(K, fl, G.cols, G.rows, [...cells, trap]);
    }
  } else reservePaths(K, fl, G.cols, G.rows, cells);
  fillRoom(K, fl, r, { wall: [['shelf', 2], ['barrelRack', 1]], corner: [['sack', 3], ['barrel', 2], ['baskets', 1], ['amphorae', 1], ['crate', 1]] }, { hot: 4 });
  return trap;
}

/** Lebenszeichen nach Betrieb und Tageszeit: Krüge, Essen, Würfel, Pfützen, Mäntel, Aushang, Licht. */
function life2(G, fl, tap, tables, { life, night, md, T, counter }) {
  const { K, P, params } = G;
  const used = tables.filter(() => P.R() < life);
  for (const t of used) {
    onTable(K, fl, t, 'tankards');
    if (P.R() < (params.time === 'evening' ? 0.55 : 0.25)) onTable(K, fl, t, 'platter');
  }
  if (used.length && params.crowd !== 'empty') onTable(K, fl, used[Math.floor(P.R() * used.length)], 'cardsDice');
  if (night) for (const t of tables.filter(() => P.R() < 0.3)) onTable(K, fl, t, 'lantern');
  if (counter) {
    for (let i = 0, n = params.crowd === 'full' ? 3 : params.crowd === 'some' ? 2 : 0; i < n; i++) onTable(K, fl, counter, 'tankards');
    // Pfütze vor der Theke
    if (params.crowd !== 'empty' || G.arch === 'seedy') K.put(fl, 'spill', counter.x + P.rnd(-80, 80), counter.y + 70 + P.rnd(0, 30), P.rnd(0, 360), { flat: true, room: tap });
  }
  if ((params.crowd === 'full' || G.arch === 'seedy') && K.known('chairTipped')) {
    for (let k = 0; k < 20; k++) if (K.put(fl, 'chairTipped', P.rnd(T.x0 + 1, T.x1 - 1) * C, P.rnd(T.y0 + 3, T.y1 - 1) * C, P.rnd(0, 360), { room: tap })) break;
  }
  // Mantelhaken und Aushang neben der Haupttür (innen)
  const du = (md - T.x0) * C + C / 2;
  const pegs = K.against(fl, tap, 2, du + (P.R() < 0.5 ? -1 : 1) * 105, 'coatPegs', { gap: 2, low: true, walk: false, v: params.crowd === 'full' ? 2 : params.crowd === 'some' ? 1 : 0 });
  if (!pegs) K.against(fl, tap, 2, du - 105, 'coatPegs', { gap: 2, low: true, walk: false });
  // Wandlichter: abends und nachts mehr
  const torches = night ? 3 + Math.floor(P.R() * 2) : 1;
  for (let i = 0, k = 0; i < torches && k < 30; k++) {
    const side = [2, 3, 1, 0][Math.floor(P.R() * 4)];
    if (K.against(fl, tap, side, P.rnd(60, K.sideLen(tap, side) - 60), 'wallTorch', { gap: 1, low: true, walk: false })) i++;
  }
  if (night) K.put(fl, 'candelabra', counter ? counter.x - 120 : tap.x + 60, counter ? counter.y - 70 : tap.y + 60, 0, { room: tap });
}

// --- Obergeschoss ----------------------------------------------------------------------------------------------------

/**
 * Gästezimmer am Flur: der Flur (zwei Felder breit) liegt über der Rückwand des Schankraums, darin der Treppenschacht;
 * nördlich und südlich Zimmer verschiedener Breite (3–5 Felder), ein bestes Zimmer, ein unordentliches, beim großen
 * Haus ein Schlafsaal und das Zimmer des Wirts. In der Stadt (groß) ein zweites Obergeschoss.
 */
function upperFloors(G, B, R, out) {
  const { K, P, params, arch } = G;
  const uid = K.o.uid;
  const { bx, by, W, D, k } = B;
  const S = params.size === 'S' ? 0 : params.size === 'M' ? 1 : 2;
  const st = out.stairs;
  const levels = G.ups.length;
  let arrive = st; // Treppe, die auf dieser Etage ankommt (EG → 1. OG: die Treppe im Schankraum)
  for (let lv = 0; lv < levels; lv++) {
    const fl = G.ups[lv];
    const cy = by + k; // Flur: Zeilen cy, cy + 1
    // Flur über die ganze Breite (Stirnfenster); beim zweiten Geschoss Treppe am anderen Ende weiter hoch
    const hall = addRoom(fl, uid, bx, cy, W, 2, 'wood', { name: 'hall' });
    const rooms = [];
    const north = partition(P, W, 3, S ? 5 : 4);
    const south = partition(P, W, 3, S === 2 && lv === 0 ? 6 : 5);
    let x = bx;
    for (const w of north) {
      rooms.push(addRoom(fl, uid, x, by, w, k, 'wood', { name: 'guest', band: 'n' }));
      x += w;
    }
    x = bx;
    for (const w of south) {
      rooms.push(addRoom(fl, uid, x, cy + 2, w, D - k - 2, 'wood', { name: 'guest', band: 's' }));
      x += w;
    }
    innerWalls(fl, uid);
    // ankommende Treppe (Schacht im Flur, Zeile cy), ggf. weiter nach oben am anderen Ende
    K.put(fl, K.known('stairsWood') ? 'stairsWood' : 'stairs', (arrive.x + arrive.len / 2) * C, cy * C + C / 2, 90, { flat: true, v: 1, m: 0, room: hall });
    K.reserveRect(fl, arrive.x, cy, arrive.x + arrive.len, cy + 1);
    K.reserve(fl, arrive.x + arrive.len, cy);
    K.reserve(fl, arrive.x + arrive.len - 1, cy + 1);
    let up2 = null;
    if (lv + 1 < levels) {
      const ux = arrive.x + arrive.len + 2 <= bx + W - 4 ? bx + W - 4 : bx + 1;
      up2 = { x: ux, y: cy, len: 3 };
      K.put(fl, 'stairsWood', (ux + 1.5) * C, cy * C + C / 2, 90, { flat: true, v: 0, m: 0, room: hall });
      K.reserveRect(fl, ux - 1, cy, ux + 3, cy + 1);
    }
    // Türen: jedes Zimmer zum Flur, nicht über einem Treppenschacht; wer keinen Platz am Flur hat, bekommt eine
    // Verbindungstür zu einem Nachbarzimmer derselben Reihe (bevorzugt einem mit Flurtür)
    const blockedCol = (i, band) => band === 'n' && ((i >= arrive.x - 1 && i <= arrive.x + arrive.len) || (up2 && i >= up2.x - 1 && i <= up2.x + 3));
    const linked = new Set();
    const lonely = [];
    for (const r of rooms) {
      const band = fl.info.get(r.id).band;
      const i0 = Math.round(r.x / C);
      const n = Math.round(r.w / C);
      const opts = [];
      for (let i = i0; i < i0 + n; i++) if (!blockedCol(i, band) && i !== i0 + Math.floor(n / 2)) opts.push(i);
      const all = opts.length ? opts : Array.from({ length: n }, (_, q) => i0 + q).filter((i) => !blockedCol(i, band));
      if (!all.length) {
        lonely.push(r);
        continue;
      }
      const i = all[Math.floor(P.R() * all.length)];
      if (band === 'n') cellDoor(K, fl, i, cy - 1, 2);
      else cellDoor(K, fl, i, cy + 2, 0);
      linked.add(r);
    }
    for (let pass = 0; pass < 4 && lonely.length; pass++) {
      for (const r of lonely.slice()) {
        const band = fl.info.get(r.id).band;
        const nbs = rooms.filter((q) => q !== r && fl.info.get(q.id).band === band && (Math.abs(q.x + q.w - r.x) < 1 || Math.abs(r.x + r.w - q.x) < 1));
        const nb = nbs.find((q) => linked.has(q)) || (pass === 3 ? nbs[0] : null);
        if (!nb) continue;
        const j = Math.round(r.y / C) + Math.floor(Math.round(r.h / C) / 2);
        if (nb.x < r.x) cellDoor(K, fl, Math.round(r.x / C), j, 3);
        else cellDoor(K, fl, Math.round((r.x + r.w) / C) - 1, j, 1);
        linked.add(r);
        lonely.splice(lonely.indexOf(r), 1);
      }
    }
    const outside = (x2, y2) => !fl.rooms.some((r) => x2 > r.x && x2 < r.x + r.w && y2 > r.y && y2 < r.y + r.h) && !roofAt(G, x2, y2);
    addWindows(K, fl, hall, [1, 3], 2, outside);
    for (const r of rooms) addWindows(K, fl, r, fl.info.get(r.id).band === 'n' ? [0, 1, 3] : [2, 1, 3], 3, outside);
    // Wandlichter im Flur
    for (let i = 0; i < Math.max(2, Math.round(W / 5)); i++) K.against(fl, hall, i % 2 ? 0 : 2, ((i + 0.5) / Math.max(2, Math.round(W / 5))) * hall.w, 'wallTorch', { gap: 1, low: true, walk: false });
    // Einrichtung: bestes Zimmer (größtes vorn), Wirt (wenn groß), Schlafsaal (breitestes, groß), sonst Gäste
    const byArea = rooms.slice().sort((a, b) => b.w * b.h - a.w * a.h);
    const roles = new Map();
    if (lv === 0) {
      roles.set(byArea.find((r) => fl.info.get(r.id).band === 's') || byArea[0], 'best');
      if (S === 2 && arch === 'inn') {
        const dorm = byArea.find((r) => !roles.has(r) && r.w >= 5 * C);
        if (dorm) roles.set(dorm, 'dorm');
      }
      const rest = rooms.filter((r) => !roles.has(r));
      if (rest.length > 2) roles.set(rest[Math.floor(P.R() * rest.length)], 'messy');
      const rest2 = rooms.filter((r) => !roles.has(r));
      if (rest2.length > 2) roles.set(rest2[Math.floor(P.R() * rest2.length)], S ? 'host' : 'linen');
    } else {
      // zweites Obergeschoss: Wohnung des Wirts und Lager
      rooms.forEach((r, i) => roles.set(r, i === 0 ? 'host' : i % 3 === 1 ? 'linen' : 'guest'));
    }
    const occupied = { empty: 0.2, some: 0.5, full: 0.85 }[params.crowd] ?? 0.5;
    for (const r of rooms) {
      reservePaths(K, fl, G.cols, G.rows, roomDoorCells(fl, r));
      guestRoom(G, fl, r, roles.get(r) || 'guest', P.R() < occupied);
    }
    // Heuboden über dem Stall (nur im ersten Obergeschoss)
    if (lv === 0 && G.hayloft) hayloft(G, fl, G.hayloft);
    if (up2) arrive = up2;
  }
}

/** Ein Gästezimmer einrichten. role: guest | best | messy | dorm | host | linen. */
function guestRoom(G, fl, r, role, occupied) {
  const { K, P } = G;
  const life = (t, n = 1) => (occupied ? [[t, n]] : []);
  if (role === 'dorm') {
    const n = Math.floor((r.w - 20) / 75);
    for (let i = 0; i < n; i++) K.against(fl, r, 0, 45 + i * 75, K.known('bunk') ? 'bunk' : 'bedroll', { low: true, gap: 6 });
    for (let i = 0; i < n; i++) K.against(fl, r, 2, 45 + i * 75, 'bedroll', { low: true, gap: 8 });
    fillRoom(K, fl, r, { corner: [['chest', 2]], wall: [['wallTorch', 1, { gap: 1 }]] });
    return;
  }
  if (role === 'linen') {
    fillRoom(K, fl, r, { wall: [['shelf', 2], ['wardrobe', 1]], corner: [['clothBolts', 1], ['chest', 2], ['baskets', 1]] });
    return;
  }
  const bed = role === 'best' && K.known('bedDouble') ? 'bedDouble' : 'bed';
  const spec = {
    rug: role === 'best' || (role === 'host' && P.R() < 0.6) ? 'rug' : null,
    wall: [[bed, 1, { low: true }], ['washstand', 1, { low: true }], ['wardrobe', role === 'best' || role === 'host' ? 1 : 0], ['desk', role === 'host' ? 1 : 0, { with: 'chair' }], ['fireplace', role === 'best' && P.R() < 0.5 ? 1 : 0]],
    corner: [['chest', 1], ...life('luggage'), ...(role === 'best' ? [['armchair', 1]] : []), ...(role === 'messy' ? [['clothesPile', 1], ['chairTipped', 1]] : [])],
    center: role === 'best' ? [['tableSquare', 1, { group: 'pair', halo: 4, min: 1, sides: [-1] }]] : [],
  };
  if (role === 'guest' && r.w * r.h >= 20 * C * C && P.R() < 0.5) spec.wall.push(['bed', 1, { low: true }]);
  fillRoom(K, fl, r, spec);
  if (role === 'messy') for (let i = 0; i < 2; i++) K.put(fl, 'spill', r.x + P.rnd(60, r.w - 60), r.y + P.rnd(60, r.h - 60), P.rnd(0, 360), { flat: true, room: r });
}

/** Heuboden: Heu, Ballen, eine Luke (Leiter nach unten). */
function hayloft(G, fl, h) {
  const { K, P } = G;
  const r = addRoom(fl, K.o.uid, h.x, h.y, h.w, h.h, 'wood', { name: 'hayloft', timber: true });
  r.timber = true;
  const ladder = K.put(fl, K.known('ladder') ? 'ladder' : 'hatch', h.lx * C + C / 2, h.ly * C + C / 2, h.lrot || 0, { flat: true, room: r, m: 0 });
  if (ladder) K.reserve(fl, h.lx, h.ly);
  if (h.door) cellDoor(K, fl, h.door[0], h.door[1], h.door[2], 'door');
  fillRoom(K, fl, r, { corner: [['hay', 4], ['haystack', 2], ['sack', 1]], wall: [['hay', 3, { low: true }]] }, { hot: 4 });
  for (let i = 0; i < 4; i++) K.put(fl, 'strawFloor', r.x + P.rnd(50, r.w - 50), r.y + P.rnd(50, r.h - 50), P.rnd(0, 360), { flat: true, room: r });
}

// --- Keller ----------------------------------------------------------------------------------------------------------

/**
 * Gewölbekeller unter dem Haus: großer Raum (bei großen Häusern mit Pfeilern), Weinkeller oder Kühlraum mit Zisterne;
 * Treppe unter der Falltür der Speisekammer, ggf. eine Kellerluke nach draußen (zweiter Weg) und in der Spelunke ein
 * Schmugglergang zum Kartenrand.
 */
function cellar(G, B, R, out) {
  const { K, P, params, arch } = G;
  const uid = K.o.uid;
  const fl = G.lows[0];
  const { bx, by, W, D } = B;
  const trap = out.trap;
  if (!trap) return;
  // Hauptgewölbe unter fast dem ganzen Haus; daneben ein zweiter Raum, ggf. ein Rampenraum unter der Kellerluke
  const cw = W;
  const ch = D - 1 - Math.floor(P.R() * 2);
  const split = cw >= 10 ? Math.floor(cw * (0.55 + P.R() * 0.15)) : cw;
  const main = addRoom(fl, uid, bx, by, split, ch, 'stone', { name: 'vault' });
  let second = null;
  if (split < cw) second = addRoom(fl, uid, bx + split, by, cw - split, ch, 'stone', { name: arch === 'seedy' ? 'den' : 'wine' });
  // Kellerausgang: Luke im Freien mit Treppe darunter – hinten am Haus (Gasthof, side 0, östlich des Gartens) oder
  // vorn an der Straße (Stadt, side 2); nie vor einer Tür. Erst die Luke im Erdgeschoss, nur wenn sie Platz hat die Rampe.
  const hs = B.cellarHatch?.side;
  let ramp = null;
  let hi = -1;
  if ((hs === 0 && by >= 3) || hs === 2) {
    const g0 = G.ground;
    const wallJ = hs === 0 ? by : by + D; // Linie der Hauswand (Felder)
    const doorCols = g0.openings.filter((q) => q.k !== 'window' && !q.a && Math.abs(q.y - wallJ * C) < 1).map((q) => q.x / C - 0.5);
    const cand = [];
    for (let i = hs === 0 ? bx + Math.min(W - 2, 6) + 2 : bx + 1; i <= bx + W - 2; i++) if (!doorCols.some((d) => Math.abs(d - i) < 2.6)) cand.push(i);
    for (const i of shuffle(P, cand)) {
      const hy = hs === 0 ? (by - 1) * C : (by + D) * C + C / 2 + 8;
      if (K.put(g0, K.known('cellarDoors') ? 'cellarDoors' : 'hatch', (i + 0.5) * C, hy, hs === 0 ? 90 : 0, { ghost: true, out: true, wallGap: 0, s: K.known('cellarDoors') ? 1 : 0.6, anchor: true })) {
        hi = i;
        if (hs === 0) K.reserveRect(g0, i, by - 2, i + 1, by);
        else K.reserve(g0, i, by + D);
        break;
      }
    }
  }
  if (hi >= 0) {
    const r0 = hs === 0 ? by - 2 : by + ch;
    const len = hs === 0 ? 2 : by + D - r0 + 1;
    ramp = addRoom(fl, uid, hi, r0, 1, len, 'stone', { name: 'ramp' });
  }
  innerWalls(fl, uid, () => 'stone');
  if (second) cellDoor(K, fl, bx + split - 1, by + 1 + Math.floor((ch - 2) / 2) + Math.floor(P.R() * 2), 1);
  if (ramp) {
    if (hs === 0) cellDoor(K, fl, hi, by, 0);
    else cellDoor(K, fl, hi, by + ch - 1, 2);
    // Treppe füllt die Rampe (ein Feld breit, zwei bis drei lang); oben liegt die Luke
    const rl = Math.round(ramp.h / C);
    K.put(fl, 'stairsWood', ramp.x + C / 2, ramp.y + ramp.h / 2, hs === 0 ? 0 : 180, { flat: true, v: 0, m: 0, s: rl >= 3 ? 0.95 : 0.66, room: ramp });
    K.reserveRect(fl, Math.round(ramp.x / C), Math.round(ramp.y / C), Math.round((ramp.x + ramp.w) / C), Math.round((ramp.y + ramp.h) / C));
  }
  // Treppe: die Falltür liegt in der Speisekammer; die Kellertreppe führt von dort nach Süden
  const [ti, tj] = trap;
  const host = [main, second].find((r) => r && ti * C >= r.x && ti * C < r.x + r.w) || main;
  let st = null;
  if (tj + 4 <= by + ch) {
    st = K.put(fl, K.known('stairsWood') ? 'stairsWood' : 'stairs', ti * C + C / 2, (tj + 1.5) * C, 0, { flat: true, v: 0, room: host, m: 0 });
    K.reserveRect(fl, ti, tj, ti + 1, tj + 4);
  }
  if (!st) K.put(fl, K.known('ladder') ? 'ladder' : 'trapdoor', ti * C + C / 2, tj * C + C / 2, 0, { flat: true, room: host, m: 0 });
  // Schmugglergang (Spelunke): Geheimtür, Gang durch den Fels zum Kartenrand
  if (arch === 'seedy' && second) {
    const r = second;
    const i = Math.round((r.x + r.w) / C) - 1;
    const j = Math.round(r.y / C) + 1 + Math.floor(P.R() * Math.max(1, r.h / C - 2));
    fl.openings.push({ id: uid(), k: 'secret', x: (i + 1) * C, y: j * C + C / 2, a: 1.571, w: 70 });
    const x0 = (i + 1) * C + 30;
    const pts = [[x0, j * C + C / 2]];
    let px2 = x0;
    let py2 = j * C + C / 2;
    while (px2 < G.cols * C + 60) {
      px2 += 140;
      py2 += P.rnd(-50, 50);
      pts.push([Math.round(px2), Math.round(Math.max(60, Math.min(G.rows * C - 60, py2)))]);
    }
    fl.cave.push({ pts, r: 44 });
  }
  // Einrichtung
  const cells = [];
  for (const r of fl.rooms) cells.push(...roomDoorCells(fl, r));
  if (st) cells.push([ti, tj + 3]);
  reservePaths(K, fl, G.cols, G.rows, cells);
  if (main.w >= 8 * C && main.h >= 6 * C) {
    // Pfeiler im Gewölbe
    for (let i = 1; i < Math.floor(main.w / C / 3.5); i++) for (const fy of [0.34, 0.66]) K.put(fl, 'pillar', main.x + (i * main.w) / Math.floor(main.w / C / 3.5), main.y + main.h * fy, 0, { room: main, s: 0.85 });
  }
  // Lagerreihen: Fassgestelle und Kistenstapel Rücken an Rücken, dazwischen Gänge
  for (const r of [main, second].filter(Boolean)) storageRows(K, fl, r);
  fillRoom(K, fl, main, { wall: [['barrelRack', 3], ['kegRack', 1], ['shelf', 1], ['crateStack', 1]], corner: [['barrel', 4], ['crate', 3], ['sack', 2]], center: [['barrel', 2]] }, { hot: 4 });
  if (second) {
    const nm = fl.info.get(second.id).name;
    if (nm === 'wine') fillRoom(K, fl, second, { wall: [['wineRack', 3], ['barrelRack', 1]], corner: [['amphorae', 1], ['crate', 1]], center: [['well', params.size === 'S' ? 0 : 1]] });
    else fillRoom(K, fl, second, { wall: [['chest', 1], ['crateStack', 1]], corner: [['crate', 3], ['barrel', 1], ['ropeCoil', 1]], center: [['tableSquare', 1, { group: 'pair', halo: 4, min: 1 }], ['lantern', 1]] });
  }
  for (let i = 0; i < 2; i++) K.against(fl, main, 0, main.w * (0.3 + i * 0.4), 'wallTorch', { gap: 1, low: true, walk: false });
}

