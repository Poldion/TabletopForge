// Kartenbauer, Generator „outdoor“, Art „graveyard“ (Friedhof). Regeln aus der Recherche (echte Kirchhöfe, Friedhöfe
// des 19. Jahrhunderts, Spielbarkeit):
// - Gräber Ost–West, Kopf im Westen; Reihen 3 Felder auseinander (2 Felder Grab + 1 Feld Gang), eine Reihenachse je
//   Abschnitt (±7°), alle 6–10 Gräber ein Quergang; schiefe Steine und verrutschte Reihen nur in alten Teilen
// - Abschnitte um die Kirche: Süden alt und dicht (gemischte Steine, Tischgräber), Osten reich (Tischgräber, Gitter,
//   Mausoleum), Westen neu und regelmäßig, Norden spärlich und schlicht (namenlose Hügel, Armengrab)
// - niedrige Mauer ringsum (halbe Deckung), Friedhofstor mit Dach an der Straße gegenüber dem Portal, ein bis zwei
//   Mauerstiegen; der Kirchhof liegt oft eine Stufe über der Straße (Stufen am Tor)
// - Weg vom Tor zur Vorhalle im Süden, geschwungen, mit Eiben; Kalvarienkreuz südöstlich der Vorhalle
// - Kirche als Räume: Schiff West–Ost, Turm im Westen, Vorhalle im Süden, Chor im Osten (Altar, Bänke, Taufstein);
//   großer Friedhof (L): Kapelle an der Kreuzung zweier Alleen, Mausoleen an den Alleen, gewundene Seitenwege
// - Totengräberhütte mit offenen Gräbern am Ende der neuesten Reihe, Beinhaus an der Mauer, Wachhäuschen am Tor,
//   Gruftabgang in einem offenen Mausoleum (sonst Falltür im Chor)
import { CELL, chaikin, resample } from '../mb-geom.js';
import { clamp, lerp, smoothstep, deg, lineDist } from './outdoor-geo.js';
import { layWay, wayCost, edgePt } from './outdoor-terrain.js';
import { shrub, decorAt } from './outdoor-nature.js';
import { dusk, night } from './outdoor-arch.js';
import { HALF, roundRect, polySD, wallChain, zonePoly, levelFrom, pathLine, walkLine, cellMid } from './outdoor-works.js';

const C = CELL;
const SZ = { S: 0, M: 1, L: 2 };

export const GRAVEYARD = {
  dims: { S: [[28, 22], [30, 21]], M: [[39, 28], [40, 27]], L: [[50, 36], [52, 34]] },
  // Gräber geben überall halbe Deckung, sind aber kein schwieriges Gelände: der Friedhof zählt als offen
  open: [0.3, 0.86],
  nature: { mesas: false, meadow: 0, cliffRocks: 0, rocks: 0.25, deadfall: 0.6, belt: 0.7, openCover: { hard: 1, soft: 1 } },
  layout(w) {
    const sz = SZ[w.p.size] ?? 1;
    const G = { sz, cem: sz === 2 };
    // Barrikade (Glanzstück) nur, wo man um sie herumkommt
    w.barricadeCheck = true;
    w.gy = G;
    // Straße meist im Süden (Portal und Tor auf der Sonnenseite), sonst an einer anderen Seite
    const q = w.R();
    G.road = q < 0.55 ? 2 : q < 0.72 ? 3 : q < 0.86 ? 1 : 0;
    const far = (G.road + 2) % 4;
    const marg = [0, 1, 2, 3].map((s) => (s === G.road ? 3.7 * C : s === far && G.cem && w.R() < 0.5 ? -1.6 * C : w.rnd(1.4, 2.6) * C));
    G.box = [marg[3], marg[0], w.W - marg[1], w.H - marg[2]];
    // Mauerlinie: abgerundetes Rechteck, Seiten leicht unregelmäßig (gewachsene Grenze)
    const base = roundRect(G.box[0], G.box[1], G.box[2], G.box[3], w.rnd(1.3, 2.6) * C, 4);
    const poly = [];
    for (let i = 0; i < base.length; i++) {
      const a = base[i];
      const b = base[(i + 1) % base.length];
      poly.push(a);
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 4 * C) continue;
      const nx = -(b[1] - a[1]) / L;
      const ny = (b[0] - a[0]) / L;
      const k = Math.max(1, Math.round(L / (7 * C)));
      for (let j = 1; j <= k; j++) {
        const t = j / (k + 1) + w.rnd(-0.08, 0.08);
        const off = w.rnd(-12, 12);
        poly.push([lerp(a[0], b[0], t) + nx * off, lerp(a[1], b[1], t) + ny * off]);
      }
    }
    G.poly = poly;
    G.cx = (G.box[0] + G.box[2]) / 2;
    G.cy = (G.box[1] + G.box[3]) / 2;
    // Kirche (S/M) bzw. Kapelle an der Alleenkreuzung (L), auf ganze Felder gelegt
    planChurch(w, G);
    // Kirchhof eine Stufe über der Straße (nicht beim großen Friedhof)
    G.raised = !G.cem && w.R() < 0.5;
    if (G.raised) levelFrom(w, (x, y) => -polySD(G.poly, x, y) / 35, 1);
    zonePoly(w, G.poly, 'yard', 0);
    // Wald hinter dem Friedhof, nicht an der Straße
    const roadD = (x, y) => [y, w.W - x, w.H - y, x][G.road];
    w.forestBase = (x, y) => {
      const d = polySD(G.poly, x, y);
      if (d < 0) return -1;
      return smoothstep(1.4 * C, 4.5 * C, d) * 1.05 - smoothstep(5 * C, 2.5 * C, roadD(x, y)) * 1.2 + (w.noise(x / 300, y / 300) - 0.5) * 0.3;
    };
    w.forestShare = G.cem ? 0.12 : 0.2;
  },
  ways(w) {
    const G = w.gy;
    // Straße längs der Straßenseite, über beide Ränder hinaus
    const off = w.rnd(1.3, 1.9) * C;
    const roadPt = (t, out) => {
      if (G.road === 2) return [t * w.W, w.H - off + out];
      if (G.road === 0) return [t * w.W, off - out];
      if (G.road === 1) return [w.W - off + out, t * w.H];
      return [off - out, t * w.H];
    };
    const a = G.road % 2 ? [roadPt(0, 0)[0], -80] : [-80, roadPt(0, 0)[1]];
    const b = G.road % 2 ? [roadPt(1, 0)[0], w.H + 80] : [w.W + 80, roadPt(1, 0)[1]];
    const mid = roadPt(w.rnd(0.35, 0.65), w.rnd(-0.3, 0.3) * C);
    layWay(w, [a, mid, b], { r: w.rnd(42, 50), kind: 'road', cost: wayCost(w, { forest: 3 }) });
    // Tor auf der Mauerlinie zur Straße hin, auf Höhe des Portals (etwas versetzt: der Weg schwingt)
    const porch = G.porchFront;
    const L = walkLine(G.poly, 35, true);
    let best = null;
    for (const p of L.pts) {
      const toRoad = [p.y < G.box[1] + 40, p.x > G.box[2] - 40, p.y > G.box[3] - 40, p.x < G.box[0] + 40][G.road];
      if (!toRoad) continue;
      const along = G.road % 2 ? p.y : p.x;
      const want = (G.road % 2 ? porch[1] : porch[0]) + G.gateShift;
      const d = Math.abs(along - want);
      if (!best || d < best.d) best = { ...p, d };
    }
    const [ix, iy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][G.road];
    G.gate = { x: best.x, y: best.y, a: best.a, ox: ix, oy: iy };
    // Zugang von der Straße zum Tor
    const rd = w.routes[0];
    const j = rd ? lineDist(rd.pts, best.x + ix * 2 * C, best.y + iy * 2 * C) : { x: best.x + ix * 2 * C, y: best.y + iy * 2 * C };
    pathLine(w, [[best.x - ix * 0.6 * C, best.y - iy * 0.6 * C], [best.x + ix * C, best.y + iy * C], [j.x, j.y]], G.cem ? 66 : 44);
    // Hauptweg Tor → Vorhalle (geschwungen, um die Kirche herum, wenn das Tor nicht vor dem Portal liegt)
    const g0 = [best.x - ix * 0.9 * C, best.y - iy * 0.9 * C];
    G.mainPath = mainPath(w, G, g0, G.porchFront);
    pathLine(w, G.mainPath, G.cem ? 66 : G.sz ? 46 : 38);
    // Seitenwege: um die Kirche (Süd- und Ostseite), zu den Mauerstiegen, beim großen Friedhof Alleen und Rundweg
    if (G.cem) avenues(w, G);
    else aroundChurch(w, G);
    stiles(w, G);
  },
  props(w) {
    const G = w.gy;
    church(w, G);
    gateWorks(w, G);
    setPieces(w, G);
    graves(w, G);
    yardGreen(w, G);
  },
  finish(w) {
    lights(w, w.gy);
  },
};

// --- Kirche ---------------------------------------------------------------------------------------------------------
/** Lage und Maße der Kirche (in Feldern) festlegen; G.ch, G.chBox (px, mit Rand), G.porchFront. */
function planChurch(w, G) {
  const sz = G.sz;
  // kleiner Kirchhof mit Mausoleum: Kapelle ohne Turm, damit das Mausoleum Platz findet
  const small = sz === 0 && (w.p.set_pieces || []).includes('mausoleum');
  const Wn = sz === 0 ? 5 : sz === 1 ? 6 + w.int(2) : 5;
  const Ln = sz === 0 ? (small ? 7 : 8) + w.int(2) : sz === 1 ? 11 + w.int(3) : 7 + w.int(2);
  const Lc = sz === 0 ? 3 + (small ? 0 : w.int(2)) : sz === 1 ? 4 + w.int(2) : 3;
  const Lt = sz === 1 ? Wn - 2 : sz === 0 && !small && w.R() < 0.45 ? 3 : 0;
  const total = Lt + Ln + Lc;
  const bx0 = Math.ceil(G.box[0] / C);
  const by0 = Math.ceil(G.box[1] / C);
  const bx1 = Math.floor(G.box[2] / C);
  const by1 = Math.floor(G.box[3] / C);
  const wInner = bx1 - bx0;
  const hInner = by1 - by0;
  // waagerecht: etwa mittig; senkrecht: mittleres oder nördliches Drittel (Süden für die alten Gräber)
  let x0 = bx0 + Lt + Math.round((wInner - total) * (G.cem ? 0.5 : w.rnd(0.38, 0.62)));
  let yFrac = G.road === 2 ? w.rnd(0.28, 0.4) : G.road === 0 ? w.rnd(0.45, 0.55) : w.rnd(0.36, 0.48);
  if (G.cem) yFrac = 0.5;
  let y0 = by0 + Math.round((hInner - Wn - 2) * yFrac);
  x0 = clamp(x0, bx0 + Lt + 3, bx1 - Ln - Lc - 3);
  y0 = clamp(y0, by0 + 3, by1 - Wn - 5);
  const pOff = Lt ? 1 + w.int(2) : 1 + w.int(2);
  G.ch = { x0, y0, Lt, Ln, Wn, Lc, pOff, pw: 3, pd: 2 };
  const px = (x0 + pOff + 1.5) * C;
  const py = (y0 + Wn + 2) * C;
  G.porchFront = [px, py + 0.8 * C];
  G.chBox = { x0: (x0 - Lt) * C - 1.2 * C, y0: y0 * C - 1.2 * C, x1: (x0 + Ln + Lc) * C + 1.2 * C, y1: (y0 + Wn + 2) * C + 0.6 * C };
  // Tor nicht genau vor dem Portal: der Weg schwingt
  G.gateShift = (w.R() < 0.5 ? -1 : 1) * w.rnd(1, 3.5) * C;
}

/** Kirche als Räume mit Türen, Fenstern, Innenwänden und Ausstattung. */
function church(w, G) {
  const { x0, y0, Lt, Ln, Wn, Lc, pOff, pw, pd } = G.ch;
  const X = (i) => i * C;
  const nave = w.room(X(x0), X(y0), X(Ln), X(Wn), 'stone');
  const chan = w.room(X(x0 + Ln), X(y0 + 1), X(Lc), X(Wn - 2), 'stone');
  const tower = Lt ? w.room(X(x0 - Lt), X(y0 + (Wn - Lt) / 2), X(Lt), X(Lt), 'stone') : null;
  const porch = w.room(X(x0 + pOff), X(y0 + Wn), X(pw), X(pd), 'cobble');
  G.rooms = { nave, chan, tower, porch };
  // Innenwände: Chorbogen, Turmtür, Portal
  const ya = X(y0 + 1);
  const yb = X(y0 + Wn - 1);
  w.wall(X(x0 + Ln), ya, X(x0 + Ln), yb, 'stone');
  w.opening('gap', X(x0 + Ln), (ya + yb) / 2, HALF, Math.min(2 * C, yb - ya - C));
  if (tower) {
    w.wall(X(x0), tower.y, X(x0), tower.y + tower.h, 'stone');
    w.opening('door', X(x0), cellMid(tower.y, tower.h), HALF, 70);
    w.opening('door', tower.x, cellMid(tower.y, tower.h), HALF, 70);
  } else {
    // Westportal ohne Turm
    w.opening('door', X(x0), cellMid(X(y0), X(Wn)), HALF, 70);
  }
  w.wall(porch.x, porch.y, porch.x + porch.w, porch.y, 'stone');
  w.opening('gate', porch.x + porch.w / 2, porch.y, 0, 140);
  w.opening('gap', porch.x + porch.w / 2, porch.y + porch.h, 0, 140);
  // Priesterpforte im Chor (Süden), Nordtür meist zugemauert (verschlossen)
  w.opening('door', cellMid(X(x0 + Ln), X(Lc)), chan.y + chan.h, 0, 70);
  // Nordtür (oft zugemauert, hier verschlossen) gegenüber dem Portal: dazwischen ein Quergang ohne Bänke
  const crossX = porch.x + porch.w / 2;
  if (w.R() < 0.4) w.opening('door', crossX, X(y0), 0, 70, { locked: true });
  // Fenster: Schiff Nord und Süd alle 2–3 Felder, Chor Ost, Turm West
  for (let i = 1.5; i < Ln - 0.5; i += 2.5) {
    const x = X(x0 + i);
    if (Math.abs(x - (porch.x + porch.w / 2)) > X(pw) / 2 + 30) w.opening('window', x, X(y0 + Wn), 0, 60);
    if (!w.openings.some((o) => Math.abs(o.x - x) < 80 && Math.abs(o.y - X(y0)) < 4)) w.opening('window', x, X(y0), 0, 60);
  }
  w.opening('window', X(x0 + Ln + Lc), chan.y + chan.h / 2, HALF, 70);
  if (Lc >= 4) w.opening('window', X(x0 + Ln + 1), chan.y, 0, 60);
  // Ausstattung
  const solid = { block: 1, cover: true };
  const cyN = X(y0) + X(Wn) / 2;
  // Altar an der Ostwand (Bildoberseite zur Wand), Leuchter daneben, Stufe am Chorbogen
  const ax = X(x0 + Ln + Lc) - 7 - 46;
  w.put('altar', ax, cyN, { rot: 90, s: Lc >= 4 ? 1 : 0.85, fn: solid });
  for (const sg of [-1, 1]) w.put('candelabra', ax - 40, cyN + sg * (Lc >= 4 ? 112 : 96), { fn: { cover: true } });
  if (w.has('steps')) w.put('steps', X(x0 + Ln) + 35, cyN, { rot: 90, v: 1, foot: [[X(x0 + Ln) + 35, cyN, 8]], fn: {} });
  // Bänke in zwei Blöcken mit Mittelgang, Blick nach Osten
  const aisle = 84;
  const blockW = (X(Wn) - aisle) / 2 - 20;
  const pewS = Math.min(1, blockW / 160);
  for (let x = X(x0) + 1.9 * C; x < X(x0 + Ln) - 1.1 * C; x += 72) {
    if (Math.abs(x - crossX) < 60) continue;
    for (const sg of [-1, 1]) {
      const y = cyN + sg * (aisle / 2 + blockW / 2 + 10);
      w.put('pew', x, y, { rot: 90, s: pewS, foot: [[x, y, 20]], fn: { cover: true } });
    }
  }
  if (w.has('runner')) w.put('runner', (X(x0) + 1.2 * C + X(x0 + Ln)) / 2, cyN, { v: clamp(Math.round(Ln - 1.4) - 3, 0, 11), foot: [[X(x0) + 2 * C, cyN, 8]], fn: {} });
  // Taufstein am Westende, Lesepult am Chorbogen
  w.put(w.any('fountain', 'well'), X(x0) + 0.85 * C, cyN + X(Wn) / 2 - 0.85 * C, { s: 0.42, fn: solid });
  w.put('lectern', X(x0 + Ln) - 0.6 * C, cyN - X(Wn) / 2 + 1.25 * C, { rot: 90, fn: { cover: true } });
  if (tower) {
    w.put('spiral', tower.x + 0.95 * C, tower.y + 0.95 * C, { s: 0.85, foot: [[tower.x + C, tower.y + C, 40]], fn: { block: 1 } });
    // Glockenstube oben im Turm (Obergeschoss): Wendeltreppe an derselben Stelle, Glocke, Schalllöcher
    const up = { rooms: [{ id: w.uid(), k: 'rect', x: tower.x, y: tower.y, w: tower.w, h: tower.h, floor: 'wood' }], walls: [], openings: [], objects: [], labels: [] };
    const uo = (t, x, y, rot = 0, sc = 1) => w.has(t) && up.objects.push({ id: w.uid(), t, x: Math.round(x), y: Math.round(y), rot, s: sc, v: w.int(1000) });
    uo('spiral', tower.x + 0.95 * C, tower.y + 0.95 * C, 0, 0.85);
    uo('bell', tower.x + tower.w / 2 + 0.25 * C, tower.y + tower.h / 2 + 0.25 * C, 0, 0.9);
    for (const [ox, oy, a] of [[tower.w / 2, 0, 0], [tower.w / 2, tower.h, 0], [0, tower.h / 2, HALF], [tower.w, tower.h / 2, HALF]]) up.openings.push({ id: w.uid(), k: 'window', x: Math.round(tower.x + ox), y: Math.round(tower.y + oy), a: Math.round(a * 1000) / 1000, w: 70 });
    w.uppers.push(up);
    w.put('ropeCoil', tower.x + tower.w / 2 + 25, tower.y + tower.h / 2 + 25, { s: 0.8, fn: {} });
  }
  // Grabplatten im Boden der Vorhalle und des Chors (alte Bestattungen in der Kirche)
  if (w.has('burialSlab')) w.put('burialSlab', X(x0 + Ln) + 1.1 * C, cyN + X(Wn - 2) / 2 - 0.9 * C, { rot: 90, v: w.int(4), foot: [[X(x0 + Ln) + C, cyN, 8]], fn: {} });
  if (w.has('wallBanner')) for (const sg of [-1, 1]) w.put('wallBanner', X(x0) + X(Ln) * 0.55 + sg * 1.5 * C, X(y0) + 16, { v: w.int(5), foot: [[0, 0, 1]], fn: {} });
  w.notes.focal = w.notes.focal || [ax, cyN];
}

/** Hauptweg vom Tor zur Vorhalle: an der Kirche vorbei (Eckpunkte des Kirchrahmens), dann geglättet. */
function mainPath(w, G, a, b) {
  const box = G.chBox;
  const hits = (p, q) => {
    for (let t = 0; t <= 1; t += 0.05) {
      const x = lerp(p[0], q[0], t);
      const y = lerp(p[1], q[1], t);
      if (x > box.x0 && x < box.x1 && y > box.y0 && y < box.y1 - 0.4 * C) return true;
    }
    return false;
  };
  const m = 0.7 * C;
  const corners = [[box.x0 - m, box.y0 - m], [box.x1 + m, box.y0 - m], [box.x1 + m, box.y1 + m], [box.x0 - m, box.y1 + m]];
  let pts = [a, b];
  if (hits(a, b)) {
    let best = null;
    for (const c of corners) {
      if (hits(a, c) || hits(c, b)) continue;
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]) + Math.hypot(b[0] - c[0], b[1] - c[1]);
      if (!best || L < best.L) best = { L, pts: [a, c, b] };
    }
    for (const c1 of corners) {
      for (const c2 of corners) {
        if (best || c1 === c2 || hits(a, c1) || hits(c1, c2) || hits(c2, b)) continue;
        best = { pts: [a, c1, c2, b] };
      }
    }
    if (best) pts = best.pts;
  } else {
    // gerade Strecke leicht schwingen lassen
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / L;
    const ny = (b[0] - a[0]) / L;
    const sg = w.R() < 0.5 ? 1 : -1;
    pts = [a, [lerp(a[0], b[0], 0.4) + nx * sg * 0.9 * C, lerp(a[1], b[1], 0.4) + ny * sg * 0.9 * C], [lerp(a[0], b[0], 0.75) - nx * sg * 0.4 * C, lerp(a[1], b[1], 0.75) - ny * sg * 0.4 * C], b];
  }
  return resample(chaikin(pts, false, 3), 30, false);
}

/** Pfad um die Kirche (Süd-, Ost- und Nordseite) – dort gehen Leute zu den Gräbern hinter der Kirche. */
function aroundChurch(w, G) {
  const b = G.chBox;
  const k = 0.35 * C;
  const pts = [[G.porchFront[0] + 1.2 * C, b.y1 - k], [b.x1 - k, b.y1 - k], [b.x1 - k, b.y0 + k], [lerp(b.x0, b.x1, 0.55), b.y0 + k]];
  if (w.R() < 0.6) pts.push([b.x0 + k, b.y0 + k], [b.x0 + k, b.y1 - k], [G.porchFront[0] - 1.2 * C, b.y1 - k]);
  pathLine(w, resample(chaikin(pts, false, 3), 30, false), 26);
}

/** Großer Friedhof: Hauptallee vom Tor durch die Kapelle, Querallee, Rundweg um die Kapelle, gewundene Seitenwege. */
function avenues(w, G) {
  const b = G.chBox;
  const cx = (b.x0 + b.x1) / 2;
  const cy = (b.y0 + b.y1) / 2;
  // Rundweg gut ein Feld vor den Kapellenwänden (der Rahmen hat 1,2 Felder Rand)
  const rx = (b.x1 - b.x0) / 2 + 0.3 * C;
  const ry = (b.y1 - b.y0) / 2 + 0.3 * C;
  G.ring = { cx, cy, rx, ry };
  pathLine(w, Array.from({ length: 41 }, (_, i) => [cx + Math.cos((i / 40) * 6.2832) * rx, cy + Math.sin((i / 40) * 6.2832) * ry]), 44);
  // Alleen: von der Rundung bis an die Mauer (die Allee zum Tor deckt sich mit dem Hauptweg)
  const ends = [[G.box[0] + 0.4 * C, cy], [G.box[2] - 0.4 * C, cy], [cx, G.box[1] + 0.4 * C], [cx, G.box[3] - 0.4 * C]];
  G.avenues = [];
  for (const e of ends) {
    const d = Math.hypot((e[0] - cx) / rx, (e[1] - cy) / ry) || 1;
    const s = [cx + (e[0] - cx) / d, cy + (e[1] - cy) / d];
    const line = resample([s, e], 30, false);
    pathLine(w, line, 56);
    G.avenues.push(line);
  }
  // gewundene Seitenwege in zwei Vierteln (folgen keiner Achse)
  for (let k = 0; k < 2; k++) {
    const qx = k ? 1 : -1;
    const qy = w.R() < 0.5 ? 1 : -1;
    const p0 = [cx + qx * (rx + 2.5 * C), cy];
    const p1 = [cx + qx * (rx + w.rnd(4, 7) * C), cy + qy * w.rnd(3, 5) * C];
    const p2 = [cx + qx * w.rnd(2, 4) * C, cy + qy * (ry + w.rnd(4, 6) * C)];
    const p3 = [cx, cy + qy * (ry + w.rnd(6, 8) * C)];
    const pts = resample(chaikin([p0, p1, p2, p3], false, 3), 30, false).filter(([x, y]) => polySD(G.poly, x, y) < -0.8 * C);
    if (pts.length > 4) pathLine(w, pts, 24);
  }
}

/** Mauerstiegen (1–2) an anderen Seiten; davor ein Trampelpfad über den Kartenrand. */
function stiles(w, G) {
  G.stiles = [];
  const L = walkLine(G.poly, 35, true);
  // nur Seiten, deren Mauer auf der Karte liegt
  const sides = [0, 1, 2, 3].filter((s) => s !== G.road && [G.box[1] > 0, G.box[2] < w.W, G.box[3] < w.H, G.box[0] > 0][s]);
  const n = 1 + (G.sz > 0 && w.R() < 0.6 ? 1 : 0);
  for (let k = 0; k < n && sides.length; k++) {
    const side = sides.splice(w.int(sides.length), 1)[0];
    const onSide = L.pts.filter((p) => [p.y < G.box[1] + 30, p.x > G.box[2] - 30, p.y > G.box[3] - 30, p.x < G.box[0] + 30][side] && w.inMap(p.x, p.y, 2 * C));
    if (!onSide.length) continue;
    const p = onSide[w.int(onSide.length)];
    if (Math.hypot(p.x - G.gate.x, p.y - G.gate.y) < 6 * C) continue;
    const [ox, oy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][side];
    G.stiles.push({ x: p.x, y: p.y, a: p.a, ox, oy });
    // Trampelpfad hinaus (über den Rand) und ein Stück hinein
    const e = edgePt(w, side, side % 2 ? clamp(p.y / w.H + w.rnd(-0.12, 0.12), 0.1, 0.9) : clamp(p.x / w.W + w.rnd(-0.12, 0.12), 0.1, 0.9), 80);
    layWay(w, [[p.x + ox * 0.8 * C, p.y + oy * 0.8 * C], e], { r: 22, cost: wayCost(w, { forest: 1.2, allow: [] }) });
    pathLine(w, [[p.x + ox * 0.9 * C, p.y + oy * 0.9 * C], [p.x - ox * 1.6 * C, p.y - oy * 1.6 * C]], 22);
  }
}

// --- Tor, Mauer ------------------------------------------------------------------------------------------------------
function gateWorks(w, G) {
  const g = G.gate;
  const gaps = [[g.x, g.y, 1.45 * C], ...G.stiles.map((s) => [s.x, s.y, 0.42 * C])];
  // Friedhofstor mit Dach (Bild: First längs der Mauer, Durchgang quer)
  const lt = w.any('lychgate', 'ruinArch');
  const it = w.put(lt, g.x, g.y, { rot: deg(g.a), foot: [[g.x + Math.cos(g.a) * 1.2 * C, g.y + Math.sin(g.a) * 1.2 * C, 18], [g.x - Math.cos(g.a) * 1.2 * C, g.y - Math.sin(g.a) * 1.2 * C, 18]], fn: { cover: true } });
  if (it && lt === 'ruinArch') it.o.s = 0.95;
  for (const s of G.stiles) w.put(w.any('stile', 'steps'), s.x, s.y, { rot: deg(s.a), v: 0, foot: [[s.x, s.y, 10]], fn: {} });
  // Mauer (Mauerstücke folgen der Linie; Stücke außerhalb der Karte entfallen)
  const t = w.any('lowWall', 'fence');
  const st = w.int(3);
  wallChain(w, G.poly, { t, seg: t === 'lowWall' ? 140 : 210, gaps, fn: { cover: true, diff: 1 }, v: st, thick: 28 });
  // Torpfosten-Laternen und ein Sargstein (Leichenstein) unter dem Dach kommen mit dem Tor
  w.reserve.push({ x: g.x, y: g.y, r: 2 * C, tag: 'gate' });
  w.reserve.push({ x: g.x - g.ox * 1.8 * C, y: g.y - g.oy * 1.8 * C, r: 1.6 * C, tag: 'gate' });
}

// --- Glanzstücke ------------------------------------------------------------------------------------------------------
/** Freie Stelle in der Nähe suchen: Kreis r (px) im Friedhof, mit Abstand zu Wegen, Kirche und Gesetztem. */
function yardSpot(w, G, x, y, r, { reach = 3 * C, tries = 40, edge = 0.4 * C, onWay = false } = {}) {
  for (let k = 0; k < tries; k++) {
    const a = w.R() * 6.283;
    const d = k ? w.rnd(0, reach) : 0;
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d;
    if (polySD(G.poly, px, py) > -(r + edge)) continue;
    if (inBox(G.chBox, px, py, r)) continue;
    if (!onWay && w.wayD(px, py) < r + 10) continue;
    if (w.reserved(px, py, r * 0.8, ['yard', 'decor'])) continue;
    if (!w.flat(px, py, r * 0.7)) continue;
    if (!w.clear(px, py, r, 1)) continue;
    return [px, py];
  }
  return null;
}
const inBox = (b, x, y, r = 0) => x > b.x0 - r && x < b.x1 + r && y > b.y0 - r && y < b.y1 + r;

/** Glanzstück-Gebäude (geschlossen): Mausoleum, Beinhaus, Wachhaus, Totengräberhütte – Fußabdruck aus der Größe. */
function building(w, t, x, y, rot, s = 1) {
  const [bw, bh] = w.size(t);
  const hw = (bw * s) / 2;
  const hh = (bh * s) / 2;
  const a = (rot * Math.PI) / 180;
  const foot = [];
  const n = Math.max(1, Math.round(Math.max(hw, hh) / Math.min(hw, hh)));
  for (let i = 0; i < n; i++) {
    const u = n > 1 ? -1 + (2 * i) / (n - 1) : 0;
    const long = hw >= hh ? [u * (hw - hh), 0] : [0, u * (hh - hw)];
    foot.push([x + long[0] * Math.cos(a) - long[1] * Math.sin(a), y + long[0] * Math.sin(a) + long[1] * Math.cos(a), Math.min(hw, hh) * 1.05]);
  }
  return w.put(t, x, y, { rot, s, foot, fn: { block: 1, cover: true } });
}

function setPieces(w, G) {
  const sp = new Set(w.p.set_pieces || []);
  const g = G.gate;
  const pf = G.porchFront;
  // Kalvarienkreuz südöstlich der Vorhalle
  const cal = yardSpot(w, G, pf[0] + 2.6 * C, pf[1] + 0.6 * C, 0.85 * C, { reach: 2.2 * C, edge: 0.6 * C });
  if (cal) {
    w.put(w.any('calvary', 'statue'), cal[0], cal[1], { rot: 0, foot: [[cal[0], cal[1], 0.9 * C]], fn: { block: 1, cover: true } });
    w.reserve.push({ x: cal[0], y: cal[1], r: 1.3 * C, tag: 'calvary' });
    G.calvary = cal;
  }
  // Eiben am Tor und südöstlich der Vorhalle (Krone 4–6 Felder)
  const yt = w.any('yew', 'tree');
  const yews = [];
  const tryYew = (x, y, s) => {
    let at = null;
    // die Krone überdeckt das Kalvarienkreuz nicht
    for (let k = 0; k < 6 && !at; k++) {
      const q = yardSpot(w, G, x, y, 0.9 * C, { reach: 1.8 * C + k * 0.3 * C, edge: 0.8 * C });
      if (q && (!G.calvary || Math.hypot(q[0] - G.calvary[0], q[1] - G.calvary[1]) > 3.4 * C)) at = q;
    }
    if (!at) return;
    const trunk = 22 * s;
    yews.push(w.put(yt, at[0], at[1], { s, rot: w.int(360), foot: [[at[0], at[1], trunk + 14]], fn: { block: trunk, cover: true, canopy: 72 * s }, v: w.int(1000) }));
    w.reserve.push({ x: at[0], y: at[1], r: 1.3 * C, tag: 'yew' });
  };
  const side = Math.sign(G.gateShift) || 1;
  const along = [Math.cos(g.a), Math.sin(g.a)];
  tryYew(g.x - g.ox * 2.4 * C + along[0] * side * 2.6 * C, g.y - g.oy * 2.4 * C + along[1] * side * 2.6 * C, w.rnd(1.4, 1.75));
  if (G.sz > 0 || w.R() < 0.5) tryYew(pf[0] + 3.6 * C, pf[1] + 1.2 * C, w.rnd(1.6, 2));
  G.yews = yews;
  // Wachhäuschen am Tor (Glanzstück; beim großen Friedhof immer)
  if (sp.has('watch_house') || (G.cem && w.R() < 0.6)) {
    const x = g.x - g.ox * 1.7 * C - along[0] * side * 3 * C;
    const y = g.y - g.oy * 1.7 * C - along[1] * side * 3 * C;
    const at = yardSpot(w, G, x, y, 1.2 * C, { reach: 1.6 * C, edge: 0.15 * C });
    if (at) {
      building(w, w.any('watchHouse', 'ruinCorner'), at[0], at[1], deg(g.a) + 180);
      w.reserve.push({ x: at[0], y: at[1], r: 1.6 * C, tag: 'house' });
      G.watch = at;
    }
  }
  // Beinhaus: an der Mauer im Norden oder Osten, sonst neben der Kirche
  if (sp.has('ossuary') || (G.sz > 0 && w.R() < 0.55)) {
    const cands = [[G.chBox.x1 + 2.2 * C, G.chBox.y0 + 0.6 * C], [G.cx, G.box[1] + 2 * C], [G.box[2] - 2 * C, G.cy]];
    for (const [x, y] of cands) {
      const at = yardSpot(w, G, x, y, 1.45 * C, { reach: 2.5 * C, edge: 0.2 * C });
      if (!at) continue;
      building(w, w.any('charnelHouse', 'ruinCorner'), at[0], at[1], w.int(4) * 90);
      w.reserve.push({ x: at[0], y: at[1], r: 1.9 * C, tag: 'house' });
      G.ossuary = at;
      break;
    }
  }
  // Mausoleum (offen, mit Gruftabgang): im Osten (reicher Teil) oder an einer Allee; sonst Falltür im Chor
  if (sp.has('mausoleum') || G.cem) openMausoleum(w, G);
  if (!G.mausoleum) {
    const ch = G.rooms.chan;
    if (w.has('trapdoor')) w.put('trapdoor', ch.x + ch.w / 2 - 0.2 * C, ch.y + 0.75 * C, { rot: 0, foot: [[ch.x + ch.w / 2, ch.y + C, 8]], fn: {} });
    G.hatch = [ch.x + ch.w / 2 - 0.2 * C, ch.y + 0.75 * C];
  }
  crypt(w, G);
  // Totengräberhütte im Westen oder Norden an der Mauer, davor offene Gräber (am Ende der neuesten Reihe)
  {
    const cands = [[G.box[0] + 2 * C, G.chBox.y0 - 1.5 * C], [G.chBox.x0 - 2 * C, G.box[1] + 2 * C], [G.box[0] + 2 * C, G.cy + 3 * C], [G.box[2] - 2.2 * C, G.box[1] + 2.2 * C]];
    // weitere Stellen an der Mauer innen (kleiner Kirchhof), Westen und Norden zuerst
    const Lw = walkLine(G.poly, 2 * C, true);
    const more = Lw.pts.map((p) => [p.x - Math.sin(p.a) * 1.6 * C, p.y + Math.cos(p.a) * 1.6 * C]).sort((p, q) => p[0] + p[1] * 0.6 - (q[0] + q[1] * 0.6));
    cands.push(...more);
    for (const [x, y] of cands) {
      const at = yardSpot(w, G, x, y, 1.3 * C, { reach: 2.5 * C, edge: 0.2 * C });
      if (!at) continue;
      building(w, w.any('gravediggerHut', 'leanTo'), at[0], at[1], at[0] < G.cx ? 90 : 270);
      w.reserve.push({ x: at[0], y: at[1], r: 1.7 * C, tag: 'house' });
      G.hut = at;
      break;
    }
    const nOpen = sp.has('open_graves') ? 2 + w.int(2) : 1;
    G.open = [];
    if (G.hut) {
      const dir = G.hut[0] < G.cx ? 1 : -1;
      for (let k = 0, tries = 0; k < nOpen && tries < 40; tries++) {
        // erst neben der Hütte (zur Mitte hin), dann ringsum
        const side = tries < 16 ? dir : tries % 2 ? 1 : -1;
        const x = G.hut[0] + side * (2.4 + (k % 2) * 0.2 + (tries >= 16 ? w.rnd(0, 2) : 0)) * C + w.rnd(-0.3, 0.3) * C;
        const y = G.hut[1] + (k - (nOpen - 1) / 2) * 1.6 * C + w.rnd(-0.5, 0.5) * C + (tries >= 24 ? w.rnd(-2.5, 2.5) * C : 0);
        const at = yardSpot(w, G, x, y, 1.05 * C, { reach: 1.4 * C, edge: 0.4 * C });
        if (!at) continue;
        const ob = w.put(w.any('openGrave', 'pit'), at[0], at[1], { rot: 270, v: k, foot: [[at[0] - 0.5 * C, at[1], 0.5 * C], [at[0] + 0.5 * C, at[1], 0.5 * C]], fn: { block: 1, cover: true } });
        if (ob) G.open.push(at);
        k++;
      }
    }
    // Ersatz: am Ende einer Reihe irgendwo im Kirchhof (Westen zuerst), wenn neben der Hütte kein Platz ist
    for (let tries = 0; G.open.length < nOpen && tries < 80; tries++) {
      const x = lerp(G.box[0], G.box[2], tries < 40 ? w.rnd(0.05, 0.45) : w.rnd(0.05, 0.95));
      const y = lerp(G.box[1], G.box[3], w.rnd(0.1, 0.9));
      const at = yardSpot(w, G, x, y, 1.05 * C, { reach: 0, tries: 1, edge: 0.3 * C });
      if (!at) continue;
      if (w.put(w.any('openGrave', 'pit'), at[0], at[1], { rot: 270, v: G.open.length, foot: [[at[0] - 0.5 * C, at[1], 0.5 * C], [at[0] + 0.5 * C, at[1], 0.5 * C]], fn: { block: 1, cover: true } })) G.open.push(at);
    }
  }
  // Großer Friedhof: geschlossene Familiengrüfte an den Alleen
  if (G.cem) {
    const mt = w.any('mausoleum', 'ruinCorner');
    let n = 0;
    for (const line of G.avenues || []) {
      for (let i = 3; i < line.length - 3 && n < 7; i += 3 + w.int(3)) {
        const [x, y] = line[i];
        const [x2, y2] = line[Math.min(line.length - 1, i + 1)];
        const a = Math.atan2(y2 - y, x2 - x);
        const sg = w.R() < 0.5 ? 1 : -1;
        const px = x + Math.cos(a + HALF) * sg * 2.3 * C;
        const py = y + Math.sin(a + HALF) * sg * 2.3 * C;
        const at = yardSpot(w, G, px, py, 1.35 * C, { reach: 0.3 * C, tries: 4, edge: 0.3 * C });
        if (!at) continue;
        // Tür (Bildunterseite) zur Allee
        const it = building(w, mt, at[0], at[1], deg(a + HALF * sg) + 90, w.rnd(0.9, 1.05));
        if (it) it.o.v = w.int(3);
        w.reserve.push({ x: at[0], y: at[1], r: 1.7 * C, tag: 'house' });
        n++;
      }
    }
  }
}

/**
 * Gruft (Untergeschoss): unter dem offenen Mausoleum eine Kammer, einen Rand größer, mit der Treppe hinauf an derselben
 * Stelle wie der Abgang oben; sonst unter dem Chor, mit Leiter unter der Falltür. Särge in Reihen, Grabnischen an den
 * Wänden, ein Sarkophag, Urnen, Kerzen, Knochen.
 */
function crypt(w, G) {
  const L = { rooms: [], walls: [], openings: [], objects: [], labels: [], cave: [] };
  const ob = (t, x, y, rot = 0, s = 1, v = null) => w.has(t) && L.objects.push({ id: w.uid(), t, x: Math.round(x), y: Math.round(y), rot: ((Math.round(rot) % 360) + 360) % 360, s, v: v ?? w.int(1000) });
  let r;
  if (G.mausoleum) {
    const m = G.mausoleum;
    r = { x: m.x0 - C, y: m.y0 - C, w: m.rw + 2 * C, h: m.rh + 2 * C };
    ob('stairs', m.back[0], m.back[1], m.rot, 0.9);
  } else if (G.hatch) {
    const ch = G.rooms.chan;
    r = { x: ch.x - 2 * C, y: ch.y, w: ch.w + 2 * C, h: ch.h };
    ob(w.any('ladder', 'stairs'), G.hatch[0], G.hatch[1], 0, 1);
  } else return;
  // auf der Karte halten
  r.x = clamp(r.x, 0.5 * C, w.W - 0.5 * C - r.w);
  r.y = clamp(r.y, 0.5 * C, w.H - 0.5 * C - r.h);
  L.rooms.push({ id: w.uid(), k: 'rect', ...r, floor: 'stone' });
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  // Grabnischen an den Langseiten (oben und unten), Särge in zwei Reihen in der Mitte, Sarkophag am Ende
  const long = r.w >= r.h;
  if (w.has('loculi')) {
    const n = Math.max(2, Math.min(5, Math.floor((long ? r.w : r.h) / C) - 2));
    for (const sg of [-1, 1]) ob('loculi', long ? cx : cx + sg * (r.w / 2 - 25), long ? cy + sg * (r.h / 2 - 25) : cy, long ? (sg < 0 ? 0 : 180) : sg < 0 ? 270 : 90, 1, n - 2);
  }
  const busy = L.objects.map((o) => [o.x, o.y]);
  const free = (x, y, d) => busy.every(([bx, by]) => Math.hypot(bx - x, by - y) > d);
  for (let i = 0; i < 4; i++) {
    const u = (i % 2 ? 1 : -1) * 0.75 * C;
    const v = (i < 2 ? -1 : 1) * 0.55 * C;
    const x = cx + (long ? v * 1.6 : u);
    const y = cy + (long ? u : v * 1.6);
    if (!free(x, y, 1.3 * C)) continue;
    ob(w.R() < 0.7 ? 'coffin' : 'bier', x, y, long ? 90 : 0, 0.85);
    busy.push([x, y]);
  }
  for (const [t, s] of [['urns', 0.7], ['candles', 1], ['bones', 0.8], ['skulls', 0.6], ['candles', 1]]) {
    for (let k = 0; k < 8; k++) {
      const x = r.x + w.rnd(0.6, r.w / C - 0.6) * C;
      const y = r.y + w.rnd(0.6, r.h / C - 0.6) * C;
      if (!free(x, y, 0.9 * C)) continue;
      ob(t, x, y, w.int(360), s);
      busy.push([x, y]);
      break;
    }
  }
  w.lowers.push(L);
}

/** Offenes Mausoleum als Raum: Säulen vor der Tür, innen Sarkophag und die Treppe in die Gruft. */
function openMausoleum(w, G) {
  const tries = G.cem && G.avenues?.length ? G.avenues.map((l) => l[Math.floor(l.length * 0.55)]) : [[G.chBox.x1 + 3.5 * C, G.chBox.y1 + 1 * C], [G.chBox.x1 + 3.5 * C, G.cy], [G.chBox.x1 + 2.5 * C, G.chBox.y0 - 1.5 * C]];
  // danach irgendwo im Friedhof (kleine Karten), zuletzt etwas kleiner (3 × 4)
  for (let k = 0; k < 30; k++) tries.push([w.rnd(G.box[0], G.box[2]), w.rnd(G.box[1], G.box[3])]);
  for (const [i, [tx, ty]] of tries.entries()) {
    const small = i >= tries.length - 20;
    for (let k = 0; k < 18; k++) {
      const rw = (small ? 3 : 4) * C;
      const rh = 4 * C;
      const x0 = Math.round((tx + w.rnd(-2, 2) * C) / C) * C - rw / 2 - (small ? 0.5 * C : 0);
      const y0 = Math.round((ty + w.rnd(-2, 2) * C) / C) * C - 2 * C;
      // Platz: ganz im Friedhof, frei von Wegen, Kirche und Gesetztem; Tür zum nächsten Weg
      const cx = x0 + rw / 2;
      const cy = y0 + rh / 2;
      // Rand: knapp ein Feld zur Mauer, gut ein Feld zur Kirche (deren Rahmen hat schon 1,2 Felder Rand)
      // Rand: knapp ein Feld zur Mauer, ein Feld zur Kirche (deren Rahmen hat schon 1,2 Felder Rand)
      if (polySD(G.poly, cx, cy) > -(Math.max(rw, rh) / 2 + 0.75 * C)) continue;
      // ganz auf der Karte, mit Platz für die Gruft darunter (ein Feld größer)
      if (!w.inMap(cx, cy, Math.max(rw, rh) / 2 + 1.5 * C)) continue;
      if (inBox(G.chBox, cx, cy, Math.max(rw, rh) / 2 - 0.3 * C)) continue;
      let bad = false;
      for (let yy = y0 - 35; yy <= y0 + rh + 35 && !bad; yy += 35) for (let xx = x0 - 35; xx <= x0 + rw + 35 && !bad; xx += 35) bad = w.wayD(xx, yy) < 6 || w.reserved(xx, yy, 0, ['yard', 'decor']) || !w.clear(xx, yy, 20, 1);
      if (bad) continue;
      // Tür auf der Seite zum nächsten Weg
      // schmales Mausoleum: Tür an einer Langseite (innen ist sonst kein Platz für Treppe und Sarkophag)
      const mx = cellMid(x0, rw);
      const my = cellMid(y0, rh);
      const sides = (small ? [[x0 + rw, my, 1, 0], [x0, my, -1, 0]] : [[mx, y0, 0, -1], [x0 + rw, my, 1, 0], [mx, y0 + rh, 0, 1], [x0, my, -1, 0]]).map(([x, y, ox, oy]) => ({ x, y, ox, oy, d: w.wayD(x + ox * 1.5 * C, y + oy * 1.5 * C) }));
      sides.sort((p, q) => p.d - q.d);
      const d = sides[0];
      w.room(x0, y0, rw, rh, 'stone');
      w.opening('door', d.x, d.y, d.ox ? HALF : 0, 70, { locked: w.R() < 0.4 });
      // Säulen beiderseits der Tür, ein kurzer Weg zur Tür
      for (const sg of [-1, 1]) w.put('pillar', d.x + d.ox * 0.45 * C + d.oy * sg * 0.95 * C, d.y + d.oy * 0.45 * C + d.ox * sg * 0.95 * C, { s: 0.7, fn: { block: 1, cover: true } });
      pathLine(w, [[d.x + d.ox * 0.3 * C, d.y + d.oy * 0.3 * C], [d.x + d.ox * 1.7 * C, d.y + d.oy * 1.7 * C]], 24);
      // innen: Treppe in die Gruft an der Rückwand, Sarkophag, Urnen, Kerzen
      const back = [cx - d.ox * (small ? 0.75 : 1.15) * C, cy - d.oy * 1.15 * C];
      const rot = (Math.atan2(-d.oy, -d.ox) * 180) / Math.PI + 90;
      w.put('stairsDown', back[0], back[1], { rot, s: 0.62, foot: [[back[0], back[1], 50]], fn: {} });
      w.put('sarcophagus', cx + d.oy * 1.25 * C + d.ox * 0.4 * C, cy + d.ox * 1.25 * C + d.oy * 0.4 * C, { rot: d.ox ? 90 : 0, s: 0.8, fn: { block: 1, cover: true } });
      w.put('urns', cx - d.oy * 1.3 * C + d.ox * 0.9 * C, cy - d.ox * 1.3 * C + d.oy * 0.9 * C, { s: 0.7, rot: rot + 180, fn: { cover: true } });
      w.put('candles', cx - d.oy * 1.25 * C - d.ox * 0.2 * C, cy - d.ox * 1.25 * C - d.oy * 0.2 * C, { fn: {} });
      w.reserve.push({ x: cx, y: cy, r: 3.2 * C, tag: 'mausoleum' });
      G.mausoleum = { x: cx, y: cy, door: d, x0, y0, rw, rh, back, rot };
      w.notes.objective = [back[0], back[1]];
      return;
    }
  }
}

// --- Gräber --------------------------------------------------------------------------------------------------------------
/** Mischung je Abschnitt: [Art, Gewicht] mit Art = graveMound-Variante (0 Stein, 1 schief, 2 Kreuz, 3 Holztafel, 4 namenlos), 'table', 'old' (alter Grabstein), 'safe' (Grabgitter). */
const MIX = {
  S: { fill: 0.93, pitch: 1.0, jit: 9, rj: 7, lean: 1, kinds: [[0, 34], [1, 18], ['old', 12], [2, 10], ['table', 13], [4, 7], ['safe', 6]] },
  E: { fill: 0.8, pitch: 1.25, jit: 4, rj: 3, lean: 0.4, kinds: [['table', 30], [2, 20], [0, 30], ['safe', 10], ['old', 10]] },
  W: { fill: 0.9, pitch: 1.04, jit: 2, rj: 1.5, lean: 0, kinds: [[0, 52], [2, 22], [3, 18], [4, 8]] },
  N: { fill: 0.6, pitch: 1.15, jit: 7, rj: 5, lean: 0.6, kinds: [[4, 48], [3, 32], [2, 12], [1, 8]] },
};
const pickW = (w, list) => {
  const sum = list.reduce((s, [, x]) => s + x, 0);
  let t = w.R() * sum;
  for (const [v, x] of list) if ((t -= x) <= 0) return v;
  return list[list.length - 1][0];
};

function graves(w, G) {
  const ch = G.chBox;
  const mx = (ch.x0 + ch.x1) / 2;
  const my = (ch.y0 + ch.y1) / 2;
  // Abschnitt eines Punkts: nach Lage zur Kirche (großer Friedhof: nach Vierteln der Alleenkreuzung)
  const quad = G.cem ? [['S', 'E', 'W', 'N'], ['W', 'S', 'N', 'E'], ['S', 'N', 'E', 'W']][w.int(3)] : null;
  const section = (x, y) => {
    if (quad) return quad[(x > mx ? 1 : 0) + (y > my ? 2 : 0)];
    const dx = (x - mx) / ((ch.x1 - ch.x0) / 2 + 2 * C);
    const dy = (y - my) / ((ch.y1 - ch.y0) / 2 + 2 * C);
    if (Math.abs(dy) >= Math.abs(dx) * 0.8) return dy > 0 ? 'S' : 'N';
    return dx > 0 ? 'E' : 'W';
  };
  const gm = w.has('graveMound');
  const kindT = (k) => (k === 'table' ? w.any('tableTomb', 'sarcophagus') : k === 'safe' ? w.any('mortsafe', 'gravestone') : k === 'old' || !gm ? 'gravestone' : 'graveMound');
  // ein Rahmen je Abschnitt: Reihenrichtung leicht gedreht, Reihen und Quergänge versetzt
  const frames = {};
  for (const s of ['S', 'E', 'W', 'N']) frames[s] = { th: w.rnd(-1, 1) * (s === 'S' || s === 'N' ? 0.1 : 0.05), u0: w.rnd(0, 3 * C), v0: w.rnd(0, 8 * C), cross: (7 + w.int(4)) * MIX[s].pitch * C };
  let placed = 0;
  for (const s of ['S', 'E', 'W', 'N']) {
    const M = MIX[s];
    const f = frames[s];
    const cos = Math.cos(f.th);
    const sin = Math.sin(f.th);
    const span = Math.hypot(w.W, w.H);
    for (let u = -span / 2 + f.u0; u < span / 2; u += 2.85 * C) {
      // Reihe: Gräber längs v (Nord–Süd), jedes 2 Felder lang in u (Ost–West)
      let drift = 0;
      for (let v = -span / 2 + (f.v0 % (M.pitch * C)); v < span / 2; v += M.pitch * C) {
        // Quergang alle 7–10 Gräber
        const cv = ((v - f.v0) % f.cross + f.cross) % f.cross;
        if (cv < 0.9 * C) continue;
        drift += M.lean ? w.rnd(-1, 1) * M.jit * 0.3 : 0;
        const lu = u + C + w.rnd(-1, 1) * M.jit * 0.4 + drift;
        const lv = v + w.rnd(-1, 1) * M.jit * 0.3;
        const x = G.cx + lu * cos - lv * sin;
        const y = G.cy + lu * sin + lv * cos;
        if (section(x, y) !== s || w.R() > M.fill) continue;
        if (graveAt(w, G, x, y, f.th, s, kindT, M)) placed++;
      }
    }
  }
  // Armengrab im Norden (M/L): ein langer eingesunkener Streifen mit namenlosen Hügeln
  if (G.sz > 0 && w.R() < 0.7) {
    const y = lerp(G.box[1], ch.y0, 0.45);
    const x = lerp(ch.x0, ch.x1, w.rnd(0.3, 0.7));
    if (polySD(G.poly, x, y) < -1.2 * C) w.dirt.push({ r: 0.55 * C, pts: [[x - 3 * C, y], [x + 3 * C, y + w.rnd(-10, 10)]] });
  }
  G.placed = placed;
}

/** Ein Grab setzen, wenn Platz ist (Fuß: zwei Kreise längs der Ost–West-Achse). */
function graveAt(w, G, x, y, th, s, kindT, M) {
  const ux = Math.cos(th);
  const uy = Math.sin(th);
  const a = [x - ux * 0.5 * C, y - uy * 0.5 * C];
  const b = [x + ux * 0.5 * C, y + uy * 0.5 * C];
  for (const [px, py] of [a, b]) {
    if (polySD(G.poly, px, py) > -0.82 * C) return null;
    if (inBox(G.chBox, px, py, -0.35 * C)) return null;
    if (w.wayD(px, py) < 30) return null;
    if (w.reserved(px, py, 26, ['yard', 'decor'])) return null;
    if (!w.clear(px, py, 30, 1)) return null;
    if (!w.flat(px, py, 22)) return null;
  }
  const k = pickW(w, M.kinds);
  const t = kindT(k);
  let v = 0;
  if (t === 'graveMound') v = (typeof k === 'number' ? k : 0) + 5 * w.int(4);
  else if (t === 'gravestone') v = w.int(3);
  else v = w.int(4);
  // alte Teile: schiefe Steine (Variante 1) und verdrehte Hügel
  const rot = 270 + (th * 180) / Math.PI + w.rnd(-1, 1) * M.rj;
  const fn = t === 'tableTomb' || t === 'sarcophagus' || t === 'mortsafe' ? { block: 1, cover: true } : { cover: true };
  return w.put(t, x, y, { rot, v, s: t === 'sarcophagus' ? 0.8 : 1, foot: [[a[0], a[1], 0.42 * C], [b[0], b[1], 0.42 * C]], fn });
}

// --- Grün, Licht ---------------------------------------------------------------------------------------------------------
/** Ein paar Bäume und Büsche an der Mauer innen, Blumen am Tor, Gras an den Steinen. */
function yardGreen(w, G) {
  const L = walkLine(G.poly, 35, true);
  const n = Math.round(L.total / (9 * C));
  for (let k = 0; k < n; k++) {
    const p = L.pts[w.int(L.pts.length)];
    const nx = -Math.sin(p.a);
    const ny = Math.cos(p.a);
    // nach innen (Vieleck im Uhrzeigersinn: Normale rechts zeigt hinein)
    const x = p.x + nx * w.rnd(0.9, 1.4) * C;
    const y = p.y + ny * w.rnd(0.9, 1.4) * C;
    if (polySD(G.poly, x, y) > -0.6 * C || !w.inMap(x, y, 30)) continue;
    if (w.R() < 0.45) {
      const at = yardSpot(w, G, x, y, 0.6 * C, { reach: 0.6 * C, tries: 6, edge: 0.2 * C });
      if (at) w.put('tree', at[0], at[1], { s: w.rnd(0.8, 1.1), foot: [[at[0], at[1], 20]], fn: { block: 16, cover: true, canopy: 60 } });
    } else shrub(w, 'bush', x, y, w.rnd(0.7, 1), { allow: ['yard'], k: 0.8 });
  }
  // Blumen und Gras zwischen den Gräbern (klein, überlappt nichts Großes)
  for (let k = 0, m = Math.round((w.cols * w.rows) / 30); k < m; k++) {
    const x = w.rnd(G.box[0], G.box[2]);
    const y = w.rnd(G.box[1], G.box[3]);
    if (polySD(G.poly, x, y) > -C) continue;
    decorAt(w, w.R() < 0.3 ? 'flowers' : 'tallGrass', x, y, w.rnd(0.5, 0.8));
  }
  // Bank am Weg zur Kirche
  const mp = G.mainPath;
  if (mp && mp.length > 6) {
    const i = Math.floor(mp.length * 0.6);
    const [x, y] = mp[i];
    const [x2, y2] = mp[Math.min(mp.length - 1, i + 1)];
    const a = Math.atan2(y2 - y, x2 - x);
    for (const sg of [1, -1]) {
      const bx = x + Math.cos(a + HALF) * sg * 1.25 * C;
      const by = y + Math.sin(a + HALF) * sg * 1.25 * C;
      if (yardSpot(w, G, bx, by, 0.5 * C, { reach: 0, tries: 1, edge: 0.3 * C })) {
        w.put('bench', bx, by, { rot: deg(a), s: 0.75, foot: [[bx, by, 30]], fn: { cover: true } });
        break;
      }
    }
  }
}

/** Abends Laternen am Tor, an der Hütte und an der Vorhalle, nachts Irrlichter über den alten Gräbern. */
function lights(w, G) {
  if (!dusk(w)) return;
  const g = G.gate;
  const along = [Math.cos(g.a), Math.sin(g.a)];
  for (const sg of night(w) ? [-1, 1] : [1]) w.put('lantern', g.x - g.ox * 0.7 * C + along[0] * sg * 1.6 * C, g.y - g.oy * 0.7 * C + along[1] * sg * 1.6 * C, { foot: [[g.x, g.y, 4]], fn: {} });
  if (G.hut) w.put('lantern', G.hut[0] + (G.hut[0] < G.cx ? 1 : -1) * 1.2 * C, G.hut[1] + 0.9 * C, { foot: [[G.hut[0], G.hut[1], 4]], fn: {} });
  const pr = G.rooms.porch;
  w.put('lantern', pr.x + pr.w / 2 + 0.9 * C, pr.y + pr.h + 0.25 * C, { foot: [[pr.x, pr.y, 4]], fn: {} });
  if (G.calvary) w.put('candles', G.calvary[0] + 0.7 * C, G.calvary[1] + 0.55 * C, { foot: [[G.calvary[0], G.calvary[1], 4]], fn: {} });
  if (night(w) && w.has('wisps')) {
    for (let k = 0, n = 0; k < 30 && n < 1 + G.sz; k++) {
      const x = w.rnd(G.box[0], G.box[2]);
      const y = w.rnd(G.box[1], G.box[3]);
      if (polySD(G.poly, x, y) > -2 * C || inBox(G.chBox, x, y, C)) continue;
      w.put('wisps', x, y, { s: w.rnd(0.8, 1.1), foot: [[x, y, 4]], fn: {} });
      n++;
    }
  }
}
