// Kartenbauer, Generator „town“: Glanzstücke (Regelwerk Abschnitt 3.9 und 6). Kirche am Platz bzw. auf dem Anger im
// ummauerten Kirchhof mit Gräbern; Stadtmauer am oberen Rand mit Türmen, Tor, Mauertreppen und Wehrgang auf der
// Dachebene; Fluss mit Kai, Brücke und Wassertreppe; Brandstelle (Lücke in der Häuserzeile, Schutt, Abkürzung zum
// Hof und zur Hintergasse); Haus im Bau mit Gerüst (Kletterweg aufs Dach).
import { C, K_FREE, K_STREET, K_GREEN, K_HOUSE, K_KEEP, S_ALLEY, ri, at, set, inGrid, fillRect } from './town-grid.js';
import { addRoom, shuffle } from './building-core.js';
import { townRoofV, townRoofDims, scaffoldDims } from './town-dims.js';
import { place, group, frontPt } from './town-dress.js';
import { doorOnWall } from './town-build.js';

/** Rechteck (Felder) als Vieleck. */
const rectPoly = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** Platz für den Kirchhof vormerken (vor den Häusern): Stadt nördlich des Platzes, Dorf auf dem Anger. */
export function reserveChurch(G) {
  const { P, params } = G;
  const S = params.size === 'S' ? 0 : params.size === 'M' ? 1 : 2;
  const s = G.stage;
  const g = G.grid;
  let box = null;
  if (s.green) {
    // auf dem Anger, in einer Hälfte der Linse
    const len = [11, 12, 14][S];
    const left = P.R() < 0.5;
    const x0 = Math.round(left ? s.cx - s.half * 0.7 : s.cx + s.half * 0.7 - len);
    const top = Math.max(...Array.from({ length: len }, (_, k) => firstRow(g, x0 + k, K_GREEN, 1)));
    const bot = Math.min(...Array.from({ length: len }, (_, k) => firstRow(g, x0 + k, K_GREEN, -1))) + 1;
    if (bot - top >= 6) box = { x0, y0: top, x1: x0 + len, y1: bot, green: true };
  } else {
    // ein freies Stück Bauland nahe dem Platz: nördlich der Hauptstraße bis zur Hintergasse oder südlich bis zur
    // Südgasse (am Hafen nur nördlich), so lang wie möglich, am liebsten gegenüber der Mitte des Platzes
    const want = [12, 15, 19][S];
    const mid = s.quay ? G.cols / 2 : (s.x0 + s.x1) / 2;
    const bands = [];
    for (let i = 0; i < G.cols; i++) {
      const bk = G.back.band.get(i);
      const mn = G.main.band.get(i);
      const so = G.south.band.get(i);
      if (bk && mn) bands.push(['n', i, bk[1], s.quay ? mn[0] : Math.min(mn[0], i >= s.x0 && i < s.x1 ? s.y0 : 99)]);
      if (mn && so && !s.quay) bands.push(['s', i, mn[1], so[0]]);
    }
    let best = null;
    for (const side of ['n', 's']) {
      for (let len = want; len >= (S ? 11 : 10) && !best; len--) {
        for (let x0 = 1; x0 + len < G.cols; x0++) {
          const cols = bands.filter(([sd, i]) => sd === side && i >= x0 && i < x0 + len);
          if (cols.length < len) continue;
          const y0 = Math.max(...cols.map((c) => c[2]));
          const y1 = Math.min(...cols.map((c) => c[3]));
          if (y1 - y0 < 6) continue;
          let ok = true;
          for (let j = y0; j < y1 && ok; j++) for (let i = x0; i < x0 + len && ok; i++) if (at(g, i, j) !== K_FREE) ok = false;
          if (!ok) continue;
          const d = Math.abs(x0 + len / 2 - mid) + (side === 's' ? 2 : 0);
          if (!best || d < best.d) best = { d, box: { x0, y0, x1: x0 + len, y1, north: side === 'n' } };
        }
      }
      if (best) break;
    }
    box = best?.box || null;
  }
  if (!box) return null;
  for (let j = box.y0; j < box.y1; j++) for (let i = box.x0; i < box.x1; i++) {
    const k = at(g, i, j);
    if (k === K_FREE || k === K_GREEN) set(g, i, j, K_KEEP);
  }
  G.church = { ...box, cx: (box.x0 + box.x1) / 2 };
  // keine Häuser auf dem Kirchhof
  G.obst.push({ poly: rectPoly(box.x0, box.y0, box.x1, box.y1), church: true });
  return box;
}
/** Erste Zeile (von oben dir = 1, von unten dir = -1) der Art k in Spalte i. */
function firstRow(g, i, k, dir) {
  if (dir > 0) {
    for (let j = 0; j < g.rows; j++) if (at(g, i, j) === k) return j;
    return g.rows;
  }
  for (let j = g.rows - 1; j >= 0; j--) if (at(g, i, j) === k) return j;
  return -1;
}

/** Kirche (Dächer: Schiff, Chor, Turm), Kirchhofmauer mit Toren, Gräber, ein großer Baum. */
export function church(G) {
  const c = G.church;
  if (!c) return;
  const { K, P, params } = G;
  const S = params.size === 'S' ? 0 : params.size === 'M' ? 1 : 2;
  const W = c.x1 - c.x0;
  const H = c.y1 - c.y0;
  // Turm, Schiff und Chor müssen mit einem Feld Rand in den Kirchhof passen; bei wenig Platz nur eine Kapelle
  let tw = W >= 15 && S ? 4 : 3;
  const nw = Math.min(H - 2, S === 2 ? 6 : 5);
  let cl = W >= 13 ? 3 : 2;
  let nl = Math.min(W - tw - cl - 2, [8, 10, 13][S]);
  if (nl < 4) [tw, cl, nl] = [0, 0, W - 2];
  const bx = c.x0 + Math.max(1, Math.floor((W - tw - nl - cl) / 2));
  const by = c.y0 + Math.max(1, Math.floor((H - nw) / 2));
  const roofAt = (x, y, w, h, form) => {
    const v = townRoofV(w, h, 3, form, ri(P, 0, 19));
    const o = K.put(G.ground, 'townRoof', (x + w / 2) * C, (y + h / 2) * C, 0, { v, dims: townRoofDims(v), force: true, anchor: true });
    G.houses.push({ id: G.houses.length, church: true, roof: o, rect: { x, y, w, h }, poly: rectPoly(x, y, x + w, y + h), obb: { x: x + w / 2, y: y + h / 2, hw: w / 2, hh: h / 2, rot: 0 }, along: w, depth: h });
    for (let j = Math.floor(y); j < Math.ceil(y + h); j++) for (let i = Math.floor(x); i < Math.ceil(x + w); i++) if (inGrid(G.grid, i, j)) G.grid.kind[j * G.cols + i] = K_HOUSE;
    return o;
  };
  // Chor zuerst (das Schiff überdeckt die Fuge), dann Schiff, dann Turm
  if (cl) roofAt(bx + tw + nl, by + 1, cl, nw - 2, 0);
  roofAt(bx + tw, by, nl, nw, 0);
  if (tw) roofAt(bx, by + (nw - tw) / 2, tw, tw, 2);
  // Portal im Westen (im Turm), Seitentür zum Platz
  K.put(G.ground, 'houseDoor', (bx - 0.2) * C, (by + nw / 2) * C, 90, { force: true, ghost: true, v: 1 });
  const sideX = bx + tw + 1 + ri(P, 0, Math.max(0, nl - 3));
  K.put(G.ground, 'houseDoor', (sideX + 0.5) * C, (by + nw + 0.2) * C, 0, { force: true, ghost: true, v: 1 });
  // Kirchhofmauer mit Tor zum Platz (Süden) und Pforte nach Norden bzw. zur Straße
  const fl = G.ground;
  const wall = (x1, y1, x2, y2) => {
    const w = { id: K.o.uid(), x1: x1 * C, y1: y1 * C, x2: x2 * C, y2: y2 * C, kind: 'stone' };
    fl.walls.push(w);
    return { x1, y1, x2, y2, wall: w, len: Math.abs(x2 - x1) + Math.abs(y2 - y1) };
  };
  const segs = [wall(c.x0, c.y0, c.x1, c.y0), wall(c.x0, c.y1, c.x1, c.y1), wall(c.x0, c.y0, c.x0, c.y1), wall(c.x1, c.y0, c.x1, c.y1)];
  // Tor bzw. Pforte etwa in der Mitte der Mauer (auf einem Schritt zwischen zwei Feldmitten)
  const gate = (sg, w) => {
    for (const f of [0.5, 0.35, 0.65, 0.2, 0.8]) if (doorOnWall(G, sg.wall, sg.x1 + (sg.x2 - sg.x1) * f, sg.y1 + (sg.y2 - sg.y1) * f, w)) return;
  };
  gate(segs[c.north || c.green ? 1 : 0], 140);
  gate(segs[c.north || c.green ? 0 : 1], 70);
  if (c.green) gate(segs[P.R() < 0.5 ? 2 : 3], 70);
  G.churchSegs = segs;
  // Gräber in lockeren Ost-West-Reihen um die Kirche, ein großer Baum, ein Bildstock
  const keep = new Set([K_KEEP]);
  // Gräber auf den freien Feldern des Kirchhofs (Feldmitte, leicht versetzt), Reihen mit Lücken
  let graves = 0;
  const grave = (i, j) => place(G, 'gravestone', i + 0.5 + P.rnd(-0.12, 0.12), j + 0.5 + P.rnd(-0.06, 0.06), 270 + P.rnd(-6, 6), { kinds: keep, s: P.rnd(0.62, 0.74), pad: 2 });
  for (let j = Math.floor(c.y0); j < c.y1; j += P.R() < 0.6 ? 1 : 2) {
    for (let i = Math.floor(c.x0) + ri(P, 0, 1); i < c.x1; i += ri(P, 2, 3)) {
      if (at(G.grid, i, j) !== K_KEEP || P.R() < 0.25) continue;
      if (grave(i, j)) graves++;
    }
  }
  // sehr kleiner Kirchhof: wenigstens ein Grab
  for (let j = Math.floor(c.y0); j < c.y1 && !graves; j++) for (let i = Math.floor(c.x0); i < c.x1 && !graves; i++) if (at(G.grid, i, j) === K_KEEP && grave(i, j)) graves++;
  const corners = shuffle(P, [[c.x0 + 1.4, c.y0 + 1.4], [c.x1 - 1.4, c.y0 + 1.4], [c.x0 + 1.4, c.y1 - 1.4], [c.x1 - 1.4, c.y1 - 1.4]]);
  for (const [x, y] of corners) if (place(G, 'tree', x, y, P.rnd(0, 360), { s: 0.7, kinds: keep, tries: 3, spread: 0.3 })) break;
  place(G, 'shrine', (c.x0 + c.x1) / 2, c.y1 - 0.8, 0, { kinds: keep, tries: 10, spread: 1 });
}

/** Stadtmauer am oberen Rand: Mauerzug mit Türmen alle 25–45 Felder, ein Tor an der ersten Gasse, Mauertreppen. */
export function cityWall(G) {
  if (!G.cityWall) return;
  const { K, P } = G;
  const fl = G.ground;
  // Tor dort, wo die erste Gasse auf die Mauer trifft
  const lane = (G.lanes || [])[0];
  const gb = lane?.band.get(1);
  const gx = gb ? (gb[0] + gb[1]) / 2 : null;
  if (gb) for (let i = gb[0]; i < gb[1]; i++) set(G.grid, i, 0, K_STREET, 2);
  const cuts = [0];
  for (let x = ri(P, 18, 30); x < G.cols - 8; x += ri(P, 25, 40)) if (gx == null || Math.abs(x - gx) > 4) cuts.push(x);
  cuts.push(G.cols);
  for (let k = 1; k < cuts.length; k++) fl.walls.push({ id: K.o.uid(), x1: cuts[k - 1] * C, y1: C, x2: cuts[k] * C, y2: C, kind: 'rampart' });
  if (gx != null) {
    fl.openings.push({ id: K.o.uid(), k: 'gap', x: Math.round(gx * C), y: C, a: 0, w: 140 });
    K.put(fl, 'gatehouse', gx * C, C, 0, { force: true, ghost: true });
  }
  // Mauertreppen alle ≈ 20 Felder (an der Innenseite), auf der Dachebene noch einmal (Ankunft auf dem Wehrgang)
  for (let x = ri(P, 4, 10); x < G.cols - 3; x += ri(P, 17, 23)) {
    if (gx != null && Math.abs(x - gx) < 4) continue;
    const o = K.put(fl, 'wallStairs', x * C, C + 33, 0, { out: true, wallGap: 0, pad: 0 });
    if (o) G.upAt.push({ obj: o, kind: 'wallStairs' });
  }
}

/** Fluss: Brücke von der ersten Gasse über das Wasser zum Rand, Wassertreppe, Boote und Poller am Kai. */
export function river(G) {
  if (!G.water?.river) return;
  const { K, P } = G;
  const fl = G.ground;
  const { y0, y1 } = G.water;
  const lane = (G.lanes || [])[0];
  const lb = lane?.band.get(y0 - 3) || lane?.band.get(y0 - 4);
  const bw = 4;
  const bx = lb ? Math.round((lb[0] + lb[1]) / 2 - bw / 2) : Math.round(G.cols / 2 - 2);
  addRoom(fl, K.o.uid, bx, y0, bw, y1 - y0, 'stone', { open: true, name: 'bridge' });
  fillRect(G.grid, bx, y0, bx + bw, y1, K_STREET, 2, true);
  for (const x of [bx, bx + bw]) fl.walls.push({ id: K.o.uid(), x1: x * C, y1: y0 * C, x2: x * C, y2: y1 * C, kind: 'stone' });
  G.bridge = { x0: bx, x1: bx + bw };
  // Wassertreppe abseits der Brücke, Boote an der Kaikante, Poller
  const qk = new Set([4]);
  for (let k = 0; k < 8; k++) {
    const x = P.rnd(2, G.cols - 2);
    if (Math.abs(x - bx - 2) < 5) continue;
    if (K.put(fl, 'stairs', x * C, (y0 + 0.9) * C, 0, { flat: true, s: 0.7, force: true })) break;
  }
  for (let k = 0; k < 3; k++) {
    for (let t = 0; t < 8; t++) {
      const x = P.rnd(1.6, G.cols - 1.6);
      if (Math.abs(x - bx - 2) < 4) continue;
      if (K.put(fl, 'boat', x * C, (y0 + 0.7) * C, 90 + P.rnd(-5, 5), { pad: 4 })) break;
    }
  }
  for (let x = 1.5 + P.rnd(0, 2); x < G.cols - 1; x += P.rnd(5, 7)) if (Math.abs(x - bx - 2) > 3) place(G, 'bollard', x, y0 - 0.3, 0, { s: 0.55, kinds: qk, walk: false });
}

/**
 * Brandstelle: ein Haus an der Hauptstraße oder einer Gasse ist abgebrannt – Schutt, verkohlte Balken. Sein Grund wird
 * zum Durchgang; was dahinter frei bleibt, verbindet yards() mit der Straße (Abkürzung zum Hof und zur Hintergasse).
 */
export function burntPlot(G) {
  const { P } = G;
  const cand = G.houses.filter((h) => !h.enter && !h.stage && !h.church && !h.warehouse && h.along >= 4 && h.along <= 8 && h.depth >= 4);
  if (!cand.length) return null;
  const h = cand[ri(P, 0, cand.length - 1)];
  h.gone = true;
  h.burnt = true;
  const g = G.grid;
  for (let k = 0; k < G.cols * G.rows; k++) {
    if (g.plot[k] !== h.id || g.kind[k] !== K_HOUSE) continue;
    g.kind[k] = K_STREET;
    g.cls[k] = S_ALLEY;
  }
  G.burnt = h;
  return h;
}

/** Brandstelle ausstatten: Asche, Schutt, verkohlte Balken, Mauerstümpfe an den hinteren Ecken. */
export function burntDress(G) {
  const h = G.burnt;
  if (!h) return;
  const { K, P, scene } = G;
  const { fr, along: w, depth: d } = h;
  const a = fr.at(Math.min(1, w / 2), Math.min(1, d / 2));
  const b = fr.at(Math.max(w - 1, w / 2), Math.max(d - 1, d / 2));
  scene.grounds.push({ k: 'brush', r: Math.round(Math.min(w, d) * 0.45 * C), g: 'ash', pts: [[Math.round(a[0] * C), Math.round(a[1] * C)], [Math.round(b[0] * C), Math.round(b[1] * C)]] });
  const kinds = new Set([K_STREET]);
  for (let k = 0; k < 4; k++) place(G, P.R() < 0.6 ? 'rubble' : 'fallenLog', ...fr.at(P.rnd(0.8, w - 0.8), P.rnd(0.8, d - 0.8)), P.rnd(0, 360), { kinds, tries: 6, spread: 0.5, s: P.rnd(0.7, 1) });
  group(G, ...fr.at(w / 2, d / 2), ['logs', 'brokenCrate'], { kinds });
  // Mauerstümpfe: kurze Stücke an den beiden hinteren Ecken, längs der Seiten zur Straße hin
  const fl = G.ground;
  for (const u of [0, w]) {
    const [x1, y1] = fr.at(u, d);
    const [x2, y2] = fr.at(u, d - 1);
    fl.walls.push({ id: K.o.uid(), x1: Math.round(x1 * C), y1: Math.round(y1 * C), x2: Math.round(x2 * C), y2: Math.round(y2 * C), kind: 'stone' });
  }
}

/** Haus im Bau: Gerüst an der Front (Kletterweg aufs Dach), Bauholz, Karren. */
export function scaffoldHouse(G) {
  const { P } = G;
  const cand = G.houses.filter((h) => h.roof && !h.enter && !h.church && !h.barn && !h.gone && !h.wings && h.along >= 3 && h.front?.st);
  for (const h of shuffle(P, cand)) {
    // fast über die ganze Front; man geht darunter hindurch (auch zur Haustür), es sperrt nicht
    const len = Math.max(2, Math.min(6, Math.floor(h.along) - (h.along >= 4 ? 1 : 0)));
    const v = len - 2;
    const [x, y, rot] = frontPt(h, 0.5, 0.5);
    const o = place(G, 'scaffold', x, y, rot, { v, dims: scaffoldDims(v), turn: false, kinds: new Set([1, 2, 4, 5, 6, 10]), anchor: true, ghost: true, walk: false });
    if (!o) continue;
    // was später kommt, stellt sich nicht hinein (für das Laufraster zählt es nicht: placeOnly)
    G.ground.fp.push({ ...G.K.foot('scaffold', o.x, o.y, o.rot || 0, 1, scaffoldDims(v)), solid: true, placeOnly: true, obj: { t: 'scaffold' } });
    G.upAt.push({ obj: o, kind: 'scaffold', house: h });
    const [lx, ly] = frontPt(h, P.R() < 0.5 ? -0.2 : 1.2, 1.4);
    group(G, lx, ly, ['logPile', 'logs', 'handcart']);
    h.scaffold = o;
    return h;
  }
  return null;
}

