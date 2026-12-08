// Kartengeneratoren „dungeon“ und „crypt“: gemeinsamer Kern. Der Grundriss entsteht auf einem Raster aus 5-Fuß-Feldern
// (CELL = 70 px): jeder Raum, Gang und Durchlass ist ein „Bereich“ aus Rechtecken (oder einem Kreis), der Fels liegt
// dazwischen. Daraus werden Räume, Trennwände und Türen der Szene, danach die Einrichtung.
// Regeln aus der Recherche (handgezeichnete Dungeonkarten, DMG Anhang A, Ratgeber zum Dungeon-Entwurf):
//  - Gänge 2 Felder breit (der 5e-Maßstab: 1 Feld nur für Durchlässe durch dicke Wände), Türen 1 Feld (Engstelle)
//  - Räume grenzen oft direkt aneinander (gemeinsame Wand) oder liegen eine dicke Wand auseinander; Gänge sind kurz
//  - Türen nicht mittig, Mischung aus offenen Bögen, Holztüren, verschlossenen Türen, Toren und Geheimtüren
//  - Rundwege (Zahl der unabhängigen Schleifen = Kanten − Knoten + 1) statt Räumen an der Schnur
//  - Möbel an Wänden und in Ecken in Gruppen, ein Feld vor jeder Tür bleibt frei, Deckung 10–20 % der Fläche
import { CELL, newScene, rng, ruinPieces, buildingOutline, wallPieces, arcPieces, isRuinWall, ruinArcPieces } from '../mb-geom.js';
import { furnish } from '../mb-themes.js';

export const C = CELL;
/** Richtungen: 0 oben, 1 rechts, 2 unten, 3 links. */
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const N8 = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Gewichtete Auswahl: list = [[Wert, Gewicht], …]. */
export function weighted(R, list) {
  const sum = list.reduce((s, [, w]) => s + w, 0);
  let t = R.R() * sum;
  for (const [v, w] of list) if ((t -= w) <= 0) return v;
  return list[list.length - 1][0];
}
export function shuffle(R, a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = R.int(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// --- Größen der eigenen Katalogstücke mit Varianten (müssen zu assets-dungeon.js / assets-crypt.js passen) ------------

/** Maße in Feldern je Variante v (v % Länge der Liste). */
export const VSIZE = {
  dais: [[3, 2], [4, 2], [5, 3], [4, 3], [6, 3], [7, 3], [8, 4], [3, 3]],
  basin: [[4, 3], [5, 4], [6, 4], [7, 5], [8, 5], [9, 6], [10, 6], [6, 6]],
  floodWater: [[3, 3], [4, 3], [5, 4], [6, 5], [8, 5], [9, 7], [11, 8], [13, 9]],
  shaft: [[2, 3], [2, 2], [3, 3], [2, 4]],
};
/** Länge in Feldern je Variante für Rinnen, Gleise, Grabnischen, Knochenwände. */
export const VLEN = { channel: [2, 13], lavaChannel: [2, 13], rails: [2, 9], loculi: [2, 5], boneWall: [2, 5], runner: [3, 14] };
/** Variante für ein Stück mit der Größe [w, h] in Feldern (die nächstkleinere, die passt; sonst die kleinste). */
export function vFor(t, w, h) {
  const list = VSIZE[t];
  let best = 0;
  let area = -1;
  list.forEach(([a, b], i) => {
    if (a <= w && b <= h && a * b > area) (best = i), (area = a * b);
  });
  return best;
}
/** Variante für eine Länge in Feldern (Rinne, Gleis, Nischen, Knochenwand) bzw. Erdspalte (Länge, Breite). */
export const vLen = (t, n) => clamp(Math.round(n), VLEN[t][0], VLEN[t][1]) - VLEN[t][0];
export const vChasm = (len, wid) => (clamp(Math.round(len), 4, 16) - 4) + 13 * (clamp(Math.round(wid), 2, 4) - 2);
/** Zeichengröße [w, h] in Pixeln eines eigenen Stücks, sonst null. */
export function ownSize(t, v = 0) {
  if (VSIZE[t]) {
    const [a, b] = VSIZE[t][v % VSIZE[t].length];
    return [a * C, b * C];
  }
  if (VLEN[t]) {
    const n = VLEN[t][0] + (v % (VLEN[t][1] - VLEN[t][0] + 1));
    if (t === 'loculi') return [n * C, 36];
    if (t === 'boneWall') return [n * C, 40];
    if (t === 'runner') return [n * C, 100];
    return [n * C, C];
  }
  if (t === 'chasm') return [(4 + (v % 13)) * C, (2 + (Math.floor(v / 13) % 3)) * C];
  if (t === 'steps') return [(1 + (v % 3)) * C, C];
  // Kanalisation und Kampfgrube (assets-dungeon.js)
  if (t === 'sewerWater') return [(2 + (v % 15)) * C, (1 + (Math.floor(v / 15) % 4)) * C];
  if (t === 'deepPool' || t === 'sewerFlood') return [(3 + (v % 14)) * C, (3 + (Math.floor(v / 14) % 10)) * C];
  if (t === 'plankBridge') return [(1 + (v % 4)) * C + 28, 50];
  if (t === 'sewerGrate') return [(1 + (Math.floor(v / 3) % 4)) * C, C];
  if (t === 'sluiceGate') return [(1 + (v % 3)) * C + 40, 64];
  if (t === 'outfall') return [(3 + (v % 4)) * C, 110];
  if (t === 'fightPit') return [(8 + (v % 5)) * C, (8 + (v % 5)) * C];
  return null;
}
/** Varianten der Kanalisationsstücke (müssen zu assets-dungeon.js passen). lvl: 0 trocken, 1 wenig, 2 normal, 3 hoch. */
export const vSewer = (len, wid, lvl) => (clamp(Math.round(len), 2, 16) - 2) + 15 * (clamp(Math.round(wid), 1, 4) - 1) + 60 * clamp(lvl, 0, 3);
/** Becken w × h Felder (3–16 × 3–12), foul = Abwasser statt klarem Wasser. */
export const vPool = (w, h, foul) => (clamp(Math.round(w), 3, 16) - 3) + 14 * (clamp(Math.round(h), 3, 12) - 3) + (foul ? 140 : 0);
/** Bohlensteg über n Felder Rinne; k = 0 drei Bohlen, 1 zwei. */
export const vPlank = (n, k = 0) => (clamp(Math.round(n), 1, 4) - 1) + 4 * (k ? 1 : 0);
/** Gitter: kind 0 Stabgitter quer über die Rinne, 1 Gitterrost im Gehweg, 2 verbogen; n Felder breit. */
export const vGrate = (kind, n) => kind + 3 * (clamp(Math.round(n), 1, 4) - 1);
export const vSluice = (n, open) => (clamp(Math.round(n), 1, 3) - 1) + (open ? 3 : 0);
/** Auslassbogen: n Felder breit (Kanal), Gitter über c Felder Rinne. */
export const vOutfall = (n, c) => (clamp(Math.round(n), 3, 6) - 3) + 4 * (clamp(Math.round(c), 1, 4) - 1);
export const vPit = (n, round) => (clamp(Math.round(n), 8, 12) - 8) + (round ? 5 : 0);

// --- Formen ---------------------------------------------------------------------------------------------------------

/**
 * Raumform in Feldern relativ zur linken oberen Ecke: { rects, circle?, w, h }.
 * kind: rect, L, T, cross, chamfer (abgestufte Ecken, wie ein Achteck), circle, apse (Rechteck mit Rundung an einem
 * Ende: side = Richtung der Rundung), long (wie rect).
 */
export function shape(R, kind, w, h, side = 0) {
  w = Math.max(2, Math.round(w));
  h = Math.max(2, Math.round(h));
  const flipX = (rs) => rs.map((r) => ({ ...r, x: w - r.x - r.w }));
  const flipY = (rs) => rs.map((r) => ({ ...r, y: h - r.y - r.h }));
  let rects;
  if (kind === 'circle') {
    const d = Math.max(4, w, h);
    return { rects: [], circle: { cx: d / 2, cy: d / 2, r: d / 2 }, w: d, h: d };
  }
  if (kind === 'apse' && Math.min(w, h) < 5) kind = 'rect';
  if (kind === 'apse') {
    // Rechteck, an der Seite side eine halbrunde Nische (Chor, Apsis)
    const horiz = side % 2 === 1;
    const len = horiz ? w : h;
    const wid = horiz ? h : w;
    const r = Math.max(2, Math.floor(wid / 2) - (wid > 7 ? 1 : 0));
    const body = len - r;
    if (horiz) {
      const bx = side === 1 ? 0 : r;
      const cx = side === 1 ? body : r;
      return { rects: [{ x: bx, y: 0, w: body, h: wid }], circle: { cx, cy: wid / 2, r }, w: len, h: wid };
    }
    const by = side === 2 ? 0 : r;
    const cy = side === 2 ? body : r;
    return { rects: [{ x: 0, y: by, w: wid, h: body }], circle: { cx: wid / 2, cy, r }, w: wid, h: len };
  }
  if (kind === 'L' && w >= 5 && h >= 5) {
    const a = clamp(Math.round(h * (0.4 + R.R() * 0.2)), 2, h - 2);
    const b = clamp(Math.round(w * (0.4 + R.R() * 0.2)), 2, w - 2);
    rects = [{ x: 0, y: 0, w, h: a }, { x: 0, y: 0, w: b, h }];
    if (R.R() < 0.5) rects = flipX(rects);
    if (R.R() < 0.5) rects = flipY(rects);
  } else if (kind === 'T' && w >= 6 && h >= 5) {
    const vert = R.R() < 0.5;
    if (vert) {
      const a = clamp(Math.round(h * 0.45), 2, h - 2);
      const b = clamp(Math.round(w * 0.4) & ~1 || 2, 2, w - 2);
      rects = [{ x: 0, y: 0, w, h: a }, { x: (w - b) >> 1, y: 0, w: b, h }];
      if (R.R() < 0.5) rects = flipY(rects);
    } else {
      const a = clamp(Math.round(w * 0.45), 2, w - 2);
      const b = clamp(Math.round(h * 0.4), 2, h - 2);
      rects = [{ x: 0, y: 0, w: a, h }, { x: 0, y: (h - b) >> 1, w, h: b }];
      if (R.R() < 0.5) rects = flipX(rects);
    }
  } else if (kind === 'cross' && w >= 7 && h >= 7) {
    const a = clamp(Math.round(h * 0.42), 3, h - 2);
    const b = clamp(Math.round(w * 0.42), 3, w - 2);
    rects = [{ x: 0, y: (h - a) >> 1, w, h: a }, { x: (w - b) >> 1, y: 0, w: b, h }];
  } else if (kind === 'chamfer' && w >= 6 && h >= 6) {
    const c = Math.max(1, Math.round(Math.min(w, h) * 0.2));
    rects = [{ x: 0, y: c, w, h: h - 2 * c }, { x: c, y: 0, w: w - 2 * c, h }];
  } else rects = [{ x: 0, y: 0, w, h }];
  return { rects, w, h };
}

// --- Plan: Raster, Bereiche, Verbindungen --------------------------------------------------------------------------

export class Plan {
  constructor(cols, rows, R) {
    this.cols = cols;
    this.rows = rows;
    this.R = R;
    this.own = new Int16Array(cols * rows).fill(-1);
    this.regs = [];
    this.links = [];
    // Abstand zum Kartenrand, den Bereiche halten müssen (Kanalisation: 0 – Kanäle laufen über den Rand hinaus)
    this.margin = 1;
  }
  inside(x, y, m = this.margin) {
    return x >= m && y >= m && x < this.cols - m && y < this.rows - m;
  }
  at(x, y) {
    return x >= 0 && y >= 0 && x < this.cols && y < this.rows ? this.own[y * this.cols + x] : -2;
  }
  /** Felder einer Form an der Stelle (ox, oy) als [[x, y] …] oder null, wenn sie über den Rand (mit Abstand 1) ragt. */
  cellsOf(sh, ox = 0, oy = 0) {
    const out = [];
    const seen = new Set();
    const add = (x, y) => {
      const k = y * this.cols + x;
      if (!seen.has(k)) (seen.add(k), out.push([x, y]));
    };
    for (const r of sh.rects || []) {
      if (!this.inside(ox + r.x, oy + r.y) || !this.inside(ox + r.x + r.w - 1, oy + r.y + r.h - 1)) return null;
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) add(ox + x, oy + y);
    }
    if (sh.circle) {
      const { cx, cy, r } = sh.circle;
      for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
        for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
          if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > r - 0.25) continue;
          if (!this.inside(ox + x, oy + y)) return null;
          add(ox + x, oy + y);
        }
      }
    }
    return out;
  }
  /** Passen die Felder? Frei, und ringsum nur Fels oder erlaubte Bereiche (allow: Set der Kennungen). */
  canPlace(cells, allow = new Set()) {
    if (!cells || !cells.length) return false;
    const mine = new Set(cells.map(([x, y]) => y * this.cols + x));
    for (const [x, y] of cells) {
      if (!this.inside(x, y) || this.own[y * this.cols + x] !== -1) return false;
      for (const [dx, dy] of N8) {
        const k = (y + dy) * this.cols + x + dx;
        if (mine.has(k)) continue;
        const v = this.at(x + dx, y + dy);
        if (v !== -1 && !allow.has(v)) return false;
      }
    }
    return true;
  }
  /** Neuen Bereich anlegen: kind room | corr | pass; sh = Form in absoluten Feldern. */
  add(kind, sh, props = {}) {
    const cells = this.cellsOf(sh);
    const reg = { id: this.regs.length, kind, rects: sh.rects || [], circle: sh.circle || null, cells, floor: 'stone', tags: new Set(), ...props };
    for (const [x, y] of cells) this.own[y * this.cols + x] = reg.id;
    this.regs.push(reg);
    reg.box = boxOf(cells);
    return reg;
  }
  /** Bereich wieder entfernen (nur der zuletzt angelegte, beim Zurücknehmen eines Anbaus). */
  pop() {
    const reg = this.regs.pop();
    for (const [x, y] of reg.cells) this.own[y * this.cols + x] = -1;
    this.links = this.links.filter((l) => l.a !== reg.id && l.b !== reg.id);
  }
  /**
   * Verbindung zweier Bereiche. type: open (keine Wand dazwischen), arch (Wand mit Lücke), door, locked, secret,
   * gate (Doppeltür, 2 Felder). at: Türmitte { x, y, a, w } in Pixeln (bei open unnötig).
   */
  link(a, b, type, at = null, extra = {}) {
    const l = { a: a.id ?? a, b: b.id ?? b, type, at, ...extra };
    this.links.push(l);
    return l;
  }
  neighbours(id) {
    const out = [];
    for (const l of this.links) {
      if (l.a === id) out.push(l.b);
      else if (l.b === id) out.push(l.a);
    }
    return out;
  }
  /** Abstände im Verbindungsgraphen von einem Bereich aus (Zahl der Übergänge). */
  hops(from) {
    const d = new Array(this.regs.length).fill(Infinity);
    d[from] = 0;
    const q = [from];
    while (q.length) {
      const i = q.shift();
      for (const j of this.neighbours(i)) if (d[j] === Infinity) (d[j] = d[i] + 1), q.push(j);
    }
    return d;
  }
  /** Unabhängige Schleifen: Kanten − Knoten + Zusammenhangskomponenten (Durchlässe zählen nicht doppelt). */
  loops() {
    const pairs = new Set(this.links.map((l) => (l.a < l.b ? `${l.a}-${l.b}` : `${l.b}-${l.a}`)));
    return pairs.size - this.regs.length + this.components();
  }
  components() {
    const seen = new Set();
    let n = 0;
    for (const r of this.regs) {
      if (seen.has(r.id)) continue;
      n++;
      const q = [r.id];
      seen.add(r.id);
      while (q.length) for (const j of this.neighbours(q.shift())) if (!seen.has(j)) (seen.add(j), q.push(j));
    }
    return n;
  }
  rooms() {
    return this.regs.filter((r) => r.kind === 'room');
  }
  /** Randfelder eines Bereichs, deren Nachbar in Richtung k frei ist (für Anbauten), in zufälliger Reihenfolge. */
  edgeCells(reg, k, wid = 1) {
    const [dx, dy] = DIRS[k];
    const [ex, ey] = DIRS[(k + 1) % 4];
    const out = [];
    for (const [x, y] of reg.cells) {
      let ok = true;
      for (let i = 0; i < wid && ok; i++) {
        const cx = x + ex * i;
        const cy = y + ey * i;
        ok = this.at(cx, cy) === reg.id && this.at(cx + dx, cy + dy) === -1;
      }
      if (ok) out.push([x, y]);
    }
    return shuffle(this.R, out);
  }
}

export const boxOf = (cells) => {
  let x0 = 1e9;
  let y0 = 1e9;
  let x1 = -1e9;
  let y1 = -1e9;
  for (const [x, y] of cells) (x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y));
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, cx: (x0 + x1 + 1) / 2, cy: (y0 + y1 + 1) / 2 };
};
/** Form um (ox, oy) verschieben. */
export const moveShape = (sh, ox, oy) => ({
  rects: (sh.rects || []).map((r) => ({ x: r.x + ox, y: r.y + oy, w: r.w, h: r.h })),
  circle: sh.circle ? { cx: sh.circle.cx + ox, cy: sh.circle.cy + oy, r: sh.circle.r } : null,
  w: sh.w,
  h: sh.h,
});

/**
 * Türmitte auf dem Rand eines Streifens aus wid Feldern, der bei Feld (x, y) beginnt (das linke bzw. obere Feld) und
 * in Richtung k an den Nachbarn grenzt.
 */
export function edgeAt(x, y, k, wid = 1, w = 70) {
  if (k % 2 === 0) return { x: Math.round((x + wid / 2) * C), y: (k === 0 ? y : y + 1) * C, a: 0, w };
  return { x: (k === 3 ? x : x + 1) * C, y: Math.round((y + wid / 2) * C), a: 1.571, w };
}
/** Linkes/oberes Feld eines Streifens, der bei P beginnt und wid Felder in Richtung (k + 1) läuft. */
export function stripMin([x, y], k, wid) {
  const [ex, ey] = DIRS[(k + 1) % 4];
  return [Math.min(x, x + ex * (wid - 1)), Math.min(y, y + ey * (wid - 1))];
}

/**
 * Anbauen: neuen Raum (Form spec relativ) an parent setzen. opts:
 *   mode: 'abut' (gemeinsame Wand), 'pass' (dicke Wand mit Durchlass, 1 Feld lang), 'corr' (Gang)
 *   dirs: erlaubte Richtungen, len: Ganglänge, jog: seitlicher Versatz des Gangs, wid: Breite der Verbindung
 * Liefert { reg, conn, k, P, Q } oder null. Legt Bereiche an, aber noch keine Verbindungen (die setzt der Aufrufer).
 */
export function attach(plan, parent, spec, opts = {}) {
  const R = plan.R;
  const dirs = shuffle(R, [...(opts.dirs || [0, 1, 2, 3])]);
  const mode = opts.mode || 'abut';
  const wid = opts.wid || (mode === 'corr' ? 2 : 1);
  for (const k of dirs) {
    const [dx, dy] = DIRS[k];
    const e = (k + 1) % 4;
    const [ex, ey] = DIRS[e];
    // Streifenmitte quer zur Richtung (in Feldern): für mittige Anschlüsse (Achse)
    const mid = (c) => (k % 2 ? stripMin(c, k, wid)[1] : stripMin(c, k, wid)[0]) + wid / 2;
    let P = plan.edgeCells(parent, k, wid);
    if (opts.pFilter) P = P.filter((c) => opts.pFilter(c, k));
    if (opts.center) {
      const c0 = k % 2 ? parent.box.cy : parent.box.cx;
      P = P.sort((a, b) => Math.abs(mid(a) - c0) - Math.abs(mid(b) - c0)).slice(0, 2);
    } else P = P.slice(0, opts.tries || 8);
    // Felder des neuen Raums, die zum Elternraum zeigen
    const rel = plan.cellsOfRel(spec);
    const relSet = new Set(rel.map(([x, y]) => `${x},${y}`));
    const faces = shuffle(R, rel.filter(([x, y]) => {
      for (let i = 0; i < wid; i++) {
        const qx = x + ex * i;
        const qy = y + ey * i;
        if (!relSet.has(`${qx},${qy}`) || relSet.has(`${qx - dx},${qy - dy}`)) return false;
      }
      return true;
    })).slice(0, opts.center ? 1e9 : 6);
    if (opts.center) {
      const c1 = k % 2 ? spec.h / 2 : spec.w / 2;
      faces.sort((a, b) => Math.abs(mid(a) - c1) - Math.abs(mid(b) - c1));
      faces.length = Math.min(faces.length, 1);
    }
    for (const [px, py] of P) {
      for (const [qx, qy] of faces) {
        let conn = null;
        let front = [px, py];
        if (mode === 'pass') {
          conn = sweepBlock([px + dx, py + dy], [], k, wid, opts.depth || 1);
          front = conn.front;
        } else if (mode === 'corr') {
          const len = Math.max(wid, opts.len ?? 2 + R.int(5));
          const jog = opts.jog ?? 0;
          const run = len - wid;
          let steps;
          if (jog) {
            const a = Math.floor(run / 2);
            const side = R.R() < 0.5 ? e : (e + 2) % 4;
            steps = [[k, a], [side, Math.abs(jog)], [k, run - a]];
          } else steps = [[k, run]];
          conn = sweepBlock([px + dx, py + dy], steps, k, wid, wid);
          front = conn.front;
        }
        // Raum so setzen, dass seine Zugangsfelder direkt vor dem Ende liegen
        const ax = front[0] + dx;
        const ay = front[1] + dy;
        const ox = ax - qx;
        const oy = ay - qy;
        const sh = moveShape(spec, ox, oy);
        const cells = plan.cellsOf(sh);
        if (!cells) continue;
        const connCells = conn ? plan.cellsOf({ rects: conn.rects }) : [];
        if (conn && !connCells) continue;
        // Raum und Gang dürfen sich nicht überdecken (Gang mit Versatz neben einem L-förmigen Raum)
        const connSet = new Set(connCells.map(([x, y]) => y * plan.cols + x));
        if (cells.some(([x, y]) => connSet.has(y * plan.cols + x))) continue;
        const all = [...cells, ...connCells];
        if (!plan.canPlace(all, new Set([parent.id]))) continue;
        // ohne gemeinsame Wand berührt der neue Raum den Elternraum nicht
        if (mode !== 'abut' && cells.some(([x, y]) => N8.some(([ux, uy]) => plan.at(x + ux, y + uy) === parent.id))) continue;
        let cr = null;
        if (conn) cr = plan.add(mode === 'pass' ? 'pass' : 'corr', { rects: conn.rects }, { floor: parent.floor });
        const reg = plan.add(opts.kind || 'room', sh, opts.props || {});
        return { reg, conn: cr, parent, k, wid, stripP: stripMin([px, py], k, wid), stripF: stripMin(front, k, wid), mode };
      }
    }
  }
  return null;
}
/**
 * Gespiegelter Anbau (Kapellen, Wachstuben, Zellen paarweise): res = Ergebnis von attach, a = Spiegelachse in Feldern
 * (Kante, z. B. box.cx), vert = senkrechte Achse (x wird gespiegelt). Liefert das neue Ergebnis oder null.
 */
export function mirrorAttach(plan, res, a, vert) {
  const mr = (r) => (vert ? { x: 2 * a - r.x - r.w, y: r.y, w: r.w, h: r.h } : { x: r.x, y: 2 * a - r.y - r.h, w: r.w, h: r.h });
  const mc = (c) => c && (vert ? { cx: 2 * a - c.cx, cy: c.cy, r: c.r } : { cx: c.cx, cy: 2 * a - c.cy, r: c.r });
  const sh = { rects: res.reg.rects.map(mr), circle: mc(res.reg.circle) };
  const csh = res.conn ? { rects: res.conn.rects.map(mr) } : null;
  const cells = plan.cellsOf(sh);
  const cc = csh ? plan.cellsOf(csh) : [];
  if (!cells || (csh && !cc)) return null;
  const ccSet = new Set(cc.map(([x, y]) => y * plan.cols + x));
  if (cells.some(([x, y]) => ccSet.has(y * plan.cols + x))) return null;
  if (!plan.canPlace([...cells, ...cc], new Set([res.parent.id]))) return null;
  if (res.mode !== 'abut' && cells.some(([x, y]) => N8.some(([ux, uy]) => plan.at(x + ux, y + uy) === res.parent.id))) return null;
  const conn = csh ? plan.add(res.conn.kind, csh, { floor: res.conn.floor }) : null;
  const reg = plan.add(res.reg.kind, sh, { floor: res.reg.floor });
  const k = vert ? (res.k % 2 ? (res.k + 2) % 4 : res.k) : res.k % 2 ? res.k : (res.k + 2) % 4;
  const ext = vert ? (res.k % 2 ? 1 : res.wid) : res.k % 2 ? res.wid : 1;
  const ms = ([x, y]) => (vert ? [2 * a - x - ext, y] : [x, 2 * a - y - ext]);
  return { reg, conn, parent: res.parent, k, wid: res.wid, stripP: ms(res.stripP), stripF: ms(res.stripF), mode: res.mode, mirror: res.reg };
}

/** Verbindungen eines Anbaus anlegen: tP am Elternraum, tC am neuen Raum (nur bei Gang oder Durchlass). */
export function connect(plan, res, tP, tC = 'open') {
  const { parent, reg, conn, k, wid } = res;
  const at = (strip, type) => edgeAt(strip[0], strip[1], k, wid, type === 'gate' || type === 'wide' ? Math.max(140, wid * 70) : 70);
  if (!conn) return [plan.link(parent, reg, tP, at(res.stripP, tP))];
  return [plan.link(parent, conn, tP, at(res.stripP, tP)), plan.link(conn, reg, tC, at(res.stripF, tC))];
}

/**
 * Block (wid Felder quer zu Richtung k, depth Felder tief) vom Startfeld aus durch die Schritte schieben (Gang,
 * Durchlass). Liefert { rects, end (Blockposition), front (erstes Feld der vordersten Reihe) }.
 */
function sweepBlock(start, steps, k, wid, depth) {
  const [ex, ey] = DIRS[(k + 1) % 4];
  const [dx, dy] = DIRS[k];
  const block = (x, y) => {
    const out = [];
    for (let j = 0; j < depth; j++) for (let i = 0; i < wid; i++) out.push([x + ex * i + dx * j, y + ey * i + dy * j]);
    return out;
  };
  let [x, y] = start;
  const all = [...block(x, y)];
  for (const [kk, n] of steps) {
    const [sx, sy] = DIRS[kk];
    for (let i = 0; i < n; i++) {
      x += sx;
      y += sy;
      all.push(...block(x, y));
    }
  }
  return { rects: cellsToRects(all), end: [x, y], front: [x + dx * (depth - 1), y + dy * (depth - 1)] };
}
/** Zellen zu wenigen Rechtecken zusammenfassen (Zeilen gierig zu Blöcken). */
export function cellsToRects(cells) {
  const set = new Set(cells.map(([x, y]) => `${x},${y}`));
  const done = new Set();
  const rects = [];
  const sorted = [...cells].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  for (const [x, y] of sorted) {
    if (done.has(`${x},${y}`)) continue;
    let w = 1;
    while (set.has(`${x + w},${y}`) && !done.has(`${x + w},${y}`)) w++;
    let h = 1;
    for (;;) {
      let ok = true;
      for (let i = 0; i < w && ok; i++) ok = set.has(`${x + i},${y + h}`) && !done.has(`${x + i},${y + h}`);
      if (!ok) break;
      h++;
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) done.add(`${x + i},${y + j}`);
    rects.push({ x, y, w, h });
  }
  return rects;
}
Plan.prototype.cellsOfRel = function cellsOfRel(spec) {
  const out = [];
  const seen = new Set();
  for (const r of spec.rects || []) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (!seen.has(`${x},${y}`)) (seen.add(`${x},${y}`), out.push([x, y]));
  if (spec.circle) {
    const { cx, cy, r } = spec.circle;
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > r - 0.25 || seen.has(`${x},${y}`)) continue;
        seen.add(`${x},${y}`);
        out.push([x, y]);
      }
    }
  }
  return out;
};

/**
 * Gang zwischen zwei bestehenden Bereichen suchen (für Rundwege): A* über 2×2-Blöcke durch den Fels, mit Abstand zu
 * allen anderen Bereichen. Liefert { cells, rects, sa: [Block, Richtung] am Anfang, sb am Ende, len } oder null.
 */
export function route(plan, A, B, { maxLen = 40, wid = 2 } = {}) {
  const { cols, rows } = plan;
  const okBlock = (x, y) => {
    for (let j = 0; j < wid; j++) for (let i = 0; i < wid; i++) if (!plan.inside(x + i, y + j) || plan.at(x + i, y + j) !== -1) return false;
    // Ring um den Block: nur Fels oder A/B
    for (let j = -1; j <= wid; j++) {
      for (let i = -1; i <= wid; i++) {
        const v = plan.at(x + i, y + j);
        if (v !== -1 && v !== A.id && v !== B.id) return false;
      }
    }
    return true;
  };
  /** Berührt der Block den Bereich reg mit einer ganzen Seite? Liefert die Richtung dorthin oder −1. */
  const touches = (x, y, reg) => {
    for (let k = 0; k < 4; k++) {
      const [dx, dy] = DIRS[k];
      let all = true;
      for (let i = 0; i < wid && all; i++) {
        const cx = k === 0 || k === 2 ? x + i : k === 1 ? x + wid : x - 1;
        const cy = k === 1 || k === 3 ? y + i : k === 2 ? y + wid : y - 1;
        all = plan.at(cx, cy) === reg.id;
      }
      if (all) return k;
    }
    return -1;
  };
  /** Liegt der Block seitlich an A oder B (ohne Zugang)? Dann liefe der Gang an deren Wand entlang. */
  const hugs = (x, y) => {
    for (let i = -1; i <= wid; i++) {
      for (const [cx, cy] of [[x + i, y - 1], [x + i, y + wid], [x - 1, y + i], [x + wid, y + i]]) {
        if (i === -1 || i === wid) continue;
        const v = plan.at(cx, cy);
        if (v === A.id || v === B.id) return true;
      }
    }
    return false;
  };
  const key = (x, y, d) => (y * cols + x) * 4 + d;
  const g = new Map();
  const from = new Map();
  const open = [];
  const tx = B.box.cx;
  const ty = B.box.cy;
  const hfun = (x, y) => Math.abs(x + wid / 2 - tx) + Math.abs(y + wid / 2 - ty);
  const push = (n) => {
    open.push(n);
    let i = open.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (open[p].f <= open[i].f) break;
      [open[p], open[i]] = [open[i], open[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = open[0];
    const last = open.pop();
    if (open.length) {
      open[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < open.length && open[l].f < open[m].f) m = l;
        if (r < open.length && open[r].f < open[m].f) m = r;
        if (m === i) break;
        [open[m], open[i]] = [open[i], open[m]];
        i = m;
      }
    }
    return top;
  };
  // Startblöcke: berühren A mit einer ganzen Seite, Richtung weg von A
  for (let y = A.box.y - wid - 1; y <= A.box.y + A.box.h + 1; y++) {
    for (let x = A.box.x - wid - 1; x <= A.box.x + A.box.w + 1; x++) {
      if (!okBlock(x, y)) continue;
      const k = touches(x, y, A);
      if (k < 0 || touches(x, y, B) >= 0) continue;
      const d = (k + 2) % 4;
      const kk = key(x, y, d);
      g.set(kk, 0);
      from.set(kk, null);
      push({ x, y, d, g: 0, f: hfun(x, y), k: kk, start: k });
    }
  }
  let found = null;
  let guard = 0;
  while (open.length && guard++ < 40000) {
    const n = pop();
    if (n.g > (g.get(n.k) ?? Infinity)) continue;
    const kb = touches(n.x, n.y, B);
    if (kb >= 0 && n.g > 0) {
      found = { ...n, endK: kb };
      break;
    }
    if (n.g >= maxLen) continue;
    for (let d = 0; d < 4; d++) {
      if (d === (n.d + 2) % 4) continue;
      const [dx, dy] = DIRS[d];
      const x = n.x + dx;
      const y = n.y + dy;
      if (!okBlock(x, y)) continue;
      const tB = touches(x, y, B);
      if (touches(x, y, A) >= 0 && n.g > 1) continue;
      const cost = 1 + (d !== n.d ? 3 : 0) + (tB < 0 && hugs(x, y) ? 6 : 0);
      const ng = n.g + cost;
      const kk = key(x, y, d);
      if (ng >= (g.get(kk) ?? Infinity)) continue;
      g.set(kk, ng);
      from.set(kk, n);
      push({ x, y, d, g: ng, f: ng + hfun(x, y), k: kk, start: n.start });
    }
  }
  if (!found) return null;
  const path = [];
  for (let n = found; n; n = from.get(n.k)) path.push([n.x, n.y]);
  path.reverse();
  const cells = [];
  for (const [x, y] of path) for (let j = 0; j < wid; j++) for (let i = 0; i < wid; i++) cells.push([x + i, y + j]);
  const uniq = [...new Map(cells.map((c) => [`${c[0]},${c[1]}`, c])).values()];
  return { cells: uniq, rects: cellsToRects(uniq), first: path[0], last: path[path.length - 1], startK: found.start, endK: found.endK, len: path.length };
}

/** Türmitte zwischen einem Block (wid × wid) und dem Nachbarbereich in Richtung k. */
export function blockEdge(bx, by, k, wid = 2, w = 70) {
  const cx = k === 1 ? bx + wid - 1 : bx;
  const cy = k === 2 ? by + wid - 1 : by;
  return edgeAt(cx, cy, k, wid, w);
}

// --- Szene ----------------------------------------------------------------------------------------------------------

/**
 * Grenzen zwischen je zwei Bereichen als gerade Strecken in Pixeln: Map „a-b“ → [{ x1, y1, x2, y2 }].
 */
export function boundaries(plan) {
  const { cols, rows, own } = plan;
  const edges = new Map();
  const put = (a, b, line, h, s) => {
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (!edges.has(key)) edges.set(key, []);
    edges.get(key).push([h, line, s]);
  };
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const a = own[y * cols + x];
      if (a < 0) continue;
      if (x + 1 < cols) {
        const b = own[y * cols + x + 1];
        if (b >= 0 && b !== a) put(a, b, x + 1, false, y);
      }
      if (y + 1 < rows) {
        const b = own[(y + 1) * cols + x];
        if (b >= 0 && b !== a) put(a, b, y + 1, true, x);
      }
    }
  }
  const out = new Map();
  for (const [key, list] of edges) {
    list.sort((p, q) => (p[0] === q[0] ? 0 : p[0] ? 1 : -1) || p[1] - q[1] || p[2] - q[2]);
    const runs = [];
    for (const [h, line, s] of list) {
      const last = runs[runs.length - 1];
      if (last && last.h === h && last.line === line && last.e === s) last.e = s + 1;
      else runs.push({ h, line, s, e: s + 1 });
    }
    out.set(key, runs.map((r) => (r.h ? { x1: r.s * C, y1: r.line * C, x2: r.e * C, y2: r.line * C } : { x1: r.line * C, y1: r.s * C, x2: r.line * C, y2: r.e * C })));
  }
  return out;
}

/** Türmitte auf der längsten gemeinsamen Grenze zweier Bereiche (für Verbindungen ohne eigene Lage) oder null. */
export function sharedEdge(plan, a, b, w = 70) {
  const key = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`;
  const runs = boundaries(plan).get(key);
  if (!runs || !runs.length) return null;
  const s = runs.sort((p, q) => Math.hypot(q.x2 - q.x1, q.y2 - q.y1) - Math.hypot(p.x2 - p.x1, p.y2 - p.y1))[0];
  return { x: Math.round((s.x1 + s.x2) / 2), y: Math.round((s.y1 + s.y2) / 2), a: s.x1 === s.x2 ? 1.571 : 0, w, len: Math.hypot(s.x2 - s.x1, s.y2 - s.y1) };
}
/** Berühren sich zwei Bereiche mit einer Kante (nicht nur an einer Ecke)? */
export function touching(plan, a, b) {
  return a.cells.some(([x, y]) => DIRS.some(([dx, dy]) => plan.at(x + dx, y + dy) === b.id));
}

/** Strecke ohne die Lücken [[von, bis] …] (entlang der Strecke gemessen). */
function cutRun(s, gaps) {
  const L = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
  const ux = (s.x2 - s.x1) / L;
  const uy = (s.y2 - s.y1) / L;
  let keep = [[0, L]];
  for (const [a, b] of gaps) {
    const next = [];
    for (const [p, q] of keep) {
      if (b <= p || a >= q) next.push([p, q]);
      else {
        if (a - p > 4) next.push([p, a]);
        if (q - b > 4) next.push([b, q]);
      }
    }
    keep = next;
  }
  return keep.map(([p, q]) => ({ x1: Math.round(s.x1 + ux * p), y1: Math.round(s.y1 + uy * p), x2: Math.round(s.x1 + ux * q), y2: Math.round(s.y1 + uy * q) }));
}

/**
 * Natürlicher Bereich (Stollen, Höhlenkammer) als Höhlenpinsel: je Rechteck ein Strich längs der Mitte, leicht
 * gewunden; Kammern bekommen zusätzliche Ausbuchtungen. Wo ein gebauter Raum angrenzt, reicht der Strich bis an
 * dessen Wand (dort sitzt die Tür).
 */
export function caveStrokes(plan, reg, seed) {
  const R = rng(((seed >>> 0) + reg.id * 7919 + 3) >>> 0);
  const out = [];
  // an jedem Nachbarbereich (gebaut oder Höhle) reicht der Strich ein Stück hinein: keine engen Hälse an den Übergängen
  const built = (x, y) => {
    const v = plan.at(x, y);
    return v >= 0 && v !== reg.id;
  };
  const room = reg.kind === 'room';
  for (const r of reg.rects) {
    const long = r.w >= r.h;
    const L = (long ? r.w : r.h) * C;
    const rr = Math.max(46, ((long ? r.h : r.w) * C) / 2);
    const mid = long ? (r.y + r.h / 2) * C : (r.x + r.w / 2) * C;
    const s0 = (long ? r.x : r.y) * C;
    let a = s0 + Math.min(rr, L / 2);
    let b = s0 + L - Math.min(rr, L / 2);
    // Enden an gebauten Nachbarn bis an deren Wand ziehen
    const endBuilt = (atStart) => {
      for (let i = 0; i < (long ? r.h : r.w); i++) {
        const x = long ? (atStart ? r.x - 1 : r.x + r.w) : r.x + i;
        const y = long ? r.y + i : atStart ? r.y - 1 : r.y + r.h;
        if (built(x, y)) return true;
      }
      return false;
    };
    if (endBuilt(true)) a -= rr * 0.5;
    if (endBuilt(false)) b += rr * 0.5;
    const pts = [];
    const n = Math.max(1, Math.round((b - a) / 110));
    for (let i = 0; i <= n; i++) {
      const t = a + ((b - a) * i) / n;
      const j = i > 0 && i < n ? R.rnd(-1, 1) * Math.min(12, rr * 0.18) : 0;
      pts.push(long ? [Math.round(t), Math.round(mid + j)] : [Math.round(mid + j), Math.round(t)]);
    }
    out.push({ k: 'brush', r: Math.round(rr), pts: b - a < 4 ? [pts[0]] : pts });
  }
  if (reg.circle) out.push({ k: 'brush', r: Math.round(reg.circle.r * C * 0.94), pts: [[Math.round(reg.circle.cx * C), Math.round(reg.circle.cy * C)]] });
  if (room && reg.cells.length >= 16) {
    // Ausbuchtungen an Feldern, die tief genug im Bereich liegen
    const inner = reg.cells.filter(([x, y]) => [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [1, -1], [-1, 1]].every(([dx, dy]) => plan.at(x + dx, y + dy) === reg.id));
    for (let i = 0; i < Math.min(3, Math.floor(inner.length / 6)); i++) {
      const [x, y] = inner[R.int(inner.length)];
      out.push({ k: 'brush', r: Math.round(R.rnd(56, 84)), pts: [[Math.round((x + 0.5) * C + R.rnd(-20, 20)), Math.round((y + 0.5) * C + R.rnd(-20, 20))]] });
    }
  }
  return out;
}

/**
 * Übergänge zwischen Höhle (natürlich) und Mauerwerk festlegen: ein natürlicher Gang an einem Rundraum wird gemauert
 * (die Tür säße sonst hinter dem Bogen), und jede Verbindung Höhle ↔ Mauerwerk braucht eine Tür in der Mauer.
 */
export function settleNatural(plan) {
  for (let pass = 0; pass < 3; pass++) {
    for (const l of plan.links) {
      const a = plan.regs[l.a];
      const b = plan.regs[l.b];
      if (a.natural && !b.natural && b.circle) a.natural = false;
      if (b.natural && !a.natural && a.circle) b.natural = false;
    }
  }
  for (const l of plan.links) {
    const a = plan.regs[l.a];
    const b = plan.regs[l.b];
    if (a.natural === b.natural) continue;
    const edge = sharedEdge(plan, a, b);
    if (!l.at) l.at = edge;
    if (!l.at) continue;
    l.natural = true;
    // offen geplante Übergänge werden ein Wanddurchbruch (Lücke ohne Tür), Türen bleiben Türen
    if (['open', 'arch', 'wide', 'none'].includes(l.type)) {
      l.type = 'gap';
      l.at = { ...l.at, w: edge && edge.len >= 140 && Math.hypot(edge.x - l.at.x, edge.y - l.at.y) < 1 ? 140 : 70 };
    }
    if (l.type === 'gate' && l.at.w > 140) l.type = 'door';
  }
}

/** Trennwände an allen Grenzen zwischen Bereichen, außer offenen Verbindungen; Bögen lassen eine Lücke. */
export function planWalls(plan, o) {
  const out = [];
  const bounds = boundaries(plan);
  for (const [key, runs] of bounds) {
    const [a, b] = key.split('-').map(Number);
    // an natürlichen Bereichen (Höhle) steht keine Trennwand – die Wand des gebauten Raums genügt
    if (plan.regs[a].natural || plan.regs[b].natural) continue;
    const ls = plan.links.filter((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a));
    if (ls.some((l) => l.type === 'open')) continue;
    for (const s of runs) {
      const L = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
      const ux = (s.x2 - s.x1) / L;
      const uy = (s.y2 - s.y1) / L;
      const gaps = [];
      for (const l of ls) {
        if ((l.type !== 'arch' && l.type !== 'wide') || !l.at) continue;
        const t = (l.at.x - s.x1) * ux + (l.at.y - s.y1) * uy;
        const d = Math.abs((l.at.x - s.x1) * -uy + (l.at.y - s.y1) * ux);
        if (d < 4 && t > -1 && t < L + 1) gaps.push([t - l.at.w / 2, t + l.at.w / 2]);
      }
      for (const p of cutRun(s, gaps)) out.push({ id: o.uid(), ...p, kind: 'stone' });
    }
  }
  return out;
}

/**
 * Plan → Szene: Räume (Rechtecke in Pixeln, Kreise), Trennwände an allen Grenzen zwischen Bereichen (außer offenen
 * Verbindungen und Bögen), Türen. Liefert die Szene.
 */
export function planToScene(plan, o, biome = 'dungeon') {
  const scene = newScene(plan.cols, plan.rows, biome);
  scene.seed = o.seed >>> 0;
  const idOf = new Map();
  for (const reg of plan.regs) {
    if (reg.natural) {
      for (const b of caveStrokes(plan, reg, scene.seed)) scene.cave.push(b);
      reg.roomIds = [];
      idOf.set(reg.id, []);
      continue;
    }
    const ids = [];
    for (const r of reg.rects) {
      const room = { id: o.uid(), k: 'rect', x: r.x * C, y: r.y * C, w: r.w * C, h: r.h * C, floor: reg.floor || 'stone' };
      if (reg.ruin) room.ruin = true;
      scene.rooms.push(room);
      ids.push(room.id);
    }
    if (reg.circle) {
      const c = reg.circle;
      const room = { id: o.uid(), k: 'circle', cx: c.cx * C, cy: c.cy * C, r: c.r * C, floor: reg.floor || 'stone' };
      scene.rooms.push(room);
      ids.push(room.id);
    }
    idOf.set(reg.id, ids);
    reg.roomIds = ids;
  }
  // An jeder Tür zwischen Höhle und gebautem Raum ein Stück Höhlenboden vor der Tür: abgerundete Enden der Striche
  // erreichen die Ecken eines Bereichs nicht
  for (const l of plan.links) {
    if (!l.at) continue;
    const a = plan.regs[l.a];
    const b = plan.regs[l.b];
    if (!a.natural && !b.natural) continue;
    const nx = -Math.sin(l.at.a);
    const ny = Math.cos(l.at.a);
    for (const sgn of [-1, 1]) {
      const px = l.at.x + nx * sgn * 35;
      const py = l.at.y + ny * sgn * 35;
      const v = plan.at(Math.floor(px / C), Math.floor(py / C));
      if (v < 0 || !plan.regs[v].natural) continue;
      // bis zum nächsten Feld tief im Bereich (alle Nachbarn gehören dazu) – dort liegt sicher Höhlenboden
      const reg = plan.regs[v];
      const deep = reg.cells.filter(([cx, cy]) => DIRS.every(([ex, ey]) => plan.at(cx + ex, cy + ey) === v));
      const pool = deep.length ? deep : reg.cells;
      let best = pool[0];
      for (const c of pool) if (Math.hypot((c[0] + 0.5) * C - px, (c[1] + 0.5) * C - py) < Math.hypot((best[0] + 0.5) * C - px, (best[1] + 0.5) * C - py)) best = c;
      scene.cave.push({ k: 'brush', r: 44, pts: [[Math.round(l.at.x + nx * sgn * 22), Math.round(l.at.y + ny * sgn * 22)], [Math.round(l.at.x + nx * sgn * 70), Math.round(l.at.y + ny * sgn * 70)], [Math.round((best[0] + 0.5) * C), Math.round((best[1] + 0.5) * C)]] });
    }
  }
  // Gänge und Durchlässe reichen ein Feld in runde Räume hinein, damit die Böden verschmelzen
  for (const l of plan.links) {
    const a = plan.regs[l.a];
    const b = plan.regs[l.b];
    for (const [p, q] of [[a, b], [b, a]]) {
      if (!q.circle || p.kind === 'room' || p.natural || q.natural) continue;
      for (const [x, y] of p.cells) {
        for (let k = 0; k < 4; k++) {
          const [dx, dy] = DIRS[k];
          if (plan.at(x + dx, y + dy) !== q.id) continue;
          // das Feld im Kreis, ein halbes Feld in den Gang zurückgezogen (sonst bliebe ein Bogen genau auf der Fuge)
          const ext = { x: (x + dx) * C, y: (y + dy) * C, w: C, h: C };
          if (dx === 1) (ext.x -= 35), (ext.w += 35);
          else if (dx === -1) ext.w += 35;
          else if (dy === 1) (ext.y -= 35), (ext.h += 35);
          else ext.h += 35;
          scene.rooms.push({ id: o.uid(), k: 'rect', ...ext, floor: p.floor || 'stone' });
        }
      }
    }
  }
  scene.walls = planWalls(plan, o);
  // Türen
  for (const l of plan.links) {
    if (!l.at || l.type === 'open' || l.type === 'arch' || l.type === 'wide' || l.type === 'none') continue;
    const k = l.type === 'secret' ? 'secret' : l.type === 'gate' ? 'gate' : l.type === 'gap' ? 'gap' : 'door';
    const op = { id: o.uid(), k, x: l.at.x, y: l.at.y, a: l.at.a, w: l.type === 'gate' ? 140 : l.at.w };
    if (l.type === 'locked') op.locked = true;
    scene.openings.push(op);
    l.opening = op;
  }
  return scene;
}

/** Szene auf den genutzten Bereich zuschneiden (Rand m Felder). Verschiebt alles. */
export function cropScene(scene, m = 2) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const take = (x, y, r = 0) => ((x0 = Math.min(x0, x - r)), (y0 = Math.min(y0, y - r)), (x1 = Math.max(x1, x + r)), (y1 = Math.max(y1, y + r)));
  for (const r of scene.rooms) r.k === 'circle' ? take(r.cx, r.cy, r.r) : (take(r.x, r.y), take(r.x + r.w, r.y + r.h));
  for (const s of [...scene.cave, ...scene.water]) for (const [x, y] of s.pts) take(x, y, s.r);
  if (!Number.isFinite(x0)) return scene;
  const cx0 = Math.max(0, Math.floor(x0 / C) - m);
  const cy0 = Math.max(0, Math.floor(y0 / C) - m);
  const cx1 = Math.min(scene.cols, Math.ceil(x1 / C) + m);
  const cy1 = Math.min(scene.rows, Math.ceil(y1 / C) + m);
  const dx = -cx0 * C;
  const dy = -cy0 * C;
  scene.cols = cx1 - cx0;
  scene.rows = cy1 - cy0;
  for (const r of scene.rooms) r.k === 'circle' ? ((r.cx += dx), (r.cy += dy)) : ((r.x += dx), (r.y += dy));
  for (const w of scene.walls) (w.x1 += dx), (w.x2 += dx), (w.y1 += dy), (w.y2 += dy);
  for (const q of [...scene.openings, ...scene.objects, ...scene.labels]) (q.x += dx), (q.y += dy);
  for (const k of ['water', 'paths', 'roads', 'dirt', 'grounds', 'high', 'cave']) for (const s of scene[k]) s.pts = s.pts.map(([x, y]) => [x + dx, y + dy]);
  return { dx, dy };
}

// --- Einrichten -----------------------------------------------------------------------------------------------------

/** Ecken eines gedrehten Rechtecks. */
export function corners(x, y, w, h, rot) {
  const a = (rot * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => [x + (p * w * c) / 2 - (q * h * s) / 2, y + (p * w * s) / 2 + (q * h * c) / 2]);
}
/** Überlappen sich zwei gedrehte Rechtecke { x, y, hw, hh, rot }? (Trennachsen-Test, genau auch für schmale Stücke.) */
export function boxesHit(a, b) {
  const ca = corners(a.x, a.y, a.hw * 2, a.hh * 2, a.rot);
  const cb = corners(b.x, b.y, b.hw * 2, b.hh * 2, b.rot);
  for (const r of [a.rot, a.rot + 90, b.rot, b.rot + 90]) {
    const ax = Math.cos((r * Math.PI) / 180);
    const ay = Math.sin((r * Math.PI) / 180);
    let a0 = Infinity;
    let a1 = -Infinity;
    let b0 = Infinity;
    let b1 = -Infinity;
    for (const [x, y] of ca) (a0 = Math.min(a0, x * ax + y * ay)), (a1 = Math.max(a1, x * ax + y * ay));
    for (const [x, y] of cb) (b0 = Math.min(b0, x * ax + y * ay)), (b1 = Math.max(b1, x * ax + y * ay));
    if (a1 <= b0 || b1 <= a0) return false;
  }
  return true;
}

/**
 * Einrichtung mit Buchführung: was steht wo (Grundflächen), was muss frei bleiben (vor Türen). sizeOf(t, v) → [w, h].
 */
/** Große flache Stücke, auf die kein anderes flaches Stück kommt. */
const BIGRUG = new Set(['dais', 'basin', 'chasm', 'channel', 'lavaChannel', 'shaft', 'stairs', 'steps', 'runner', 'floodWater', 'stairsDown', 'spiral', 'trapdoor', 'pit', 'sewerWater', 'deepPool', 'sewerFlood', 'weir', 'fightPit']);

export class Dresser {
  constructor(plan, scene, o, R, sizeOf) {
    this.plan = plan;
    this.scene = scene;
    this.o = o;
    this.R = R;
    this.sizeOf = sizeOf;
    this.solid = []; // { x, y, hw, hh, rot, t }
    this.clear = []; // [x, y, r] – Türvorplätze
    this.flats = []; // große flache Stücke (Podest, Becken, Spalte, Läufer)
    for (const op of scene.openings) this.keepDoor(op.x, op.y, op.a, op.w);
  }
  /** Vor und hinter einer Tür ein Feld freihalten. */
  keepDoor(x, y, a, w = 70) {
    const nx = -Math.sin(a);
    const ny = Math.cos(a);
    for (const s of [-1, 1]) this.clear.push([x + nx * s * 40, y + ny * s * 40, Math.max(44, w / 2 + 12)]);
  }
  /** Liegt der Punkt im Bereich, mit Abstand m zu dessen Rand? */
  inReg(reg, x, y, m = 0) {
    if (reg.circle) {
      const c = reg.circle;
      if (Math.hypot(x - c.cx * C, y - c.cy * C) < c.r * C - m) return true;
      return reg.rects.some((r) => x > r.x * C + m && x < (r.x + r.w) * C - m && y > r.y * C + m && y < (r.y + r.h) * C - m);
    }
    const p = this.plan;
    const own = (px, py) => p.at(Math.floor(px / C), Math.floor(py / C)) === reg.id;
    // Höhlenboden füllt die Felder nicht bis an den Rand: mehr Abstand, nichts hängt an der Felswand
    if (reg.natural) m = Math.max(0, m) + 26;
    // negativer Rand: der Punkt darf bis |m| über den Bereich hinaus liegen (an der Wand hängende Stücke)
    if (m < 0) return own(x, y) || own(x + m, y) || own(x - m, y) || own(x, y + m) || own(x, y - m);
    return own(x - m, y - m) && own(x + m, y - m) && own(x - m, y + m) && own(x + m, y + m) && own(x, y);
  }
  /** Passt ein Gegenstand (w × h, gedreht) an die Stelle? opts: { rug, margin, free (Türvorplätze egal), over } */
  fits(reg, x, y, w, h, rot, opts = {}) {
    const m = opts.margin ?? 8;
    const cs = corners(x, y, w, h, rot);
    const pts = [[x, y], ...cs, ...cs.map((c, i) => [(c[0] + cs[(i + 1) % 4][0]) / 2, (c[1] + cs[(i + 1) % 4][1]) / 2])];
    if (reg && !pts.every(([px, py]) => this.inReg(reg, px, py, m))) return false;
    if (opts.rug) return true;
    const box = { x, y, hw: w / 2, hh: h / 2, rot };
    if (this.solid.some((b) => (!opts.over || !opts.over(b)) && boxesHit(box, b))) return false;
    if (!opts.free && this.clear.some(([cx, cy, r]) => pts.some(([px, py]) => Math.hypot(px - cx, py - cy) < r * 0.75) || Math.hypot(x - cx, y - cy) < r + Math.min(w, h) / 2 - 10)) return false;
    return true;
  }
  /** Gegenstand setzen, wenn er passt. opts: { v, s, rug (zählt nicht als Hindernis), force, flip } – liefert ihn oder null. */
  put(reg, t, x, y, rot = 0, opts = {}) {
    if (!this.o.known(t)) return null;
    const v = opts.v ?? this.R.int(1e6);
    const s = opts.s ?? 1;
    const [w0, h0] = this.sizeOf(t, v);
    const w = w0 * s;
    const h = h0 * s;
    if (!opts.force && !this.fits(reg, x, y, w, h, rot, opts.flat ? { ...opts, rug: false } : opts)) return null;
    // flache Stücke (Pfütze, Glyphe) und Teppiche nicht auf Podeste, Becken, Spalten
    if (!opts.force && (opts.flat || /^(rug|runner|puddle|glyph|magicCircle|bones|crack|web)/.test(t)) && !BIGRUG.has(t) && this.flats.some((b) => boxesHit({ x, y, hw: w / 2, hh: h / 2, rot }, b))) return null;
    const ob = { id: this.o.uid(), t, x: Math.round(x), y: Math.round(y), rot: ((Math.round(rot) % 360) + 360) % 360, s, v };
    if (opts.flip) ob.flip = true;
    this.scene.objects.push(ob);
    if (!opts.rug && !opts.flat) this.solid.push({ x, y, hw: w / 2 + (opts.pad ?? 3), hh: h / 2 + (opts.pad ?? 3), rot, t, reg: reg?.id });
    if (opts.rug && BIGRUG.has(t)) this.flats.push({ x, y, hw: w / 2, hh: h / 2, rot, t });
    return ob;
  }
  /** Wie put, aber in der Nähe suchen (Ringe bis reach Pixel), wenn die Stelle selbst nicht frei ist. */
  near(reg, t, x, y, rot = 0, opts = {}, reach = 140) {
    for (let d = 0; d <= reach; d += 17.5) {
      const n = d ? Math.max(6, Math.round(d / 9)) : 1;
      const a0 = this.R.rnd(0, 6.283);
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * 6.283;
        const ob = this.put(reg, t, x + Math.cos(a) * d, y + Math.sin(a) * d, rot, opts);
        if (ob) return ob;
      }
    }
    return null;
  }
  /**
   * Wandstücke eines Bereichs: [{ x, y (Wandpunkt, Mitte eines Feldrands), nx, ny (nach innen), rot, k, cell }]. Nur
   * echte Wand zum Fels (nicht zu Nachbarräumen, außer wall: 'all').
   */
  wallSpots(reg, all = false) {
    if (reg._spots && !all) return reg._spots;
    const out = [];
    const p = this.plan;
    for (const [x, y] of reg.cells) {
      for (let k = 0; k < 4; k++) {
        const [dx, dy] = DIRS[k];
        const v = p.at(x + dx, y + dy);
        if (v === reg.id || (!all && v >= 0)) continue;
        const wx = (x + 0.5 + dx * 0.5) * C;
        const wy = (y + 0.5 + dy * 0.5) * C;
        out.push({ x: wx, y: wy, nx: -dx, ny: -dy, rot: [0, 90, 180, 270][k], k, cell: [x, y] });
      }
    }
    if (!all) reg._spots = out;
    return out;
  }
  /** An der Wand setzen: Rücken zur Wand (Bildoberseite = Wand). gap = Abstand zur Wand. */
  atWall(reg, t, spot, opts = {}) {
    const v = opts.v ?? this.R.int(1e6);
    const [w, h] = this.sizeOf(t, v);
    const s = opts.s ?? 1;
    const off = (opts.depth ?? h * s) / 2 + 7 + (opts.gap ?? 2);
    const along = opts.along ?? 0;
    const tx = -spot.ny;
    const ty = spot.nx;
    const x = spot.x + spot.nx * off + tx * along;
    const y = spot.y + spot.ny * off + ty * along;
    // Wand muss hinter dem ganzen Stück stehen
    if (!opts.noWallCheck) {
      const half = (w * s) / 2 - 6;
      for (const u of [-half, 0, half]) {
        const bx = spot.x + tx * (along + u) - spot.nx * 20;
        const by = spot.y + ty * (along + u) - spot.ny * 20;
        const v2 = this.plan.at(Math.floor(bx / C), Math.floor(by / C));
        if (v2 === reg.id || (v2 >= 0 && !opts.anyWall)) return null;
      }
    }
    const hang = off < (h * s) / 2 + 6;
    return this.put(reg, t, x, y, spot.rot + (opts.turn || 0), { margin: hang ? -18 : 3, ...opts, v });
  }
  /** Freistehende Trennwand im Raum (Zellen, Nischen): Szene und Hindernis. */
  wall(x1, y1, x2, y2) {
    this.scene.walls.push({ id: this.o.uid(), x1: Math.round(x1), y1: Math.round(y1), x2: Math.round(x2), y2: Math.round(y2), kind: 'stone' });
    const L = Math.hypot(x2 - x1, y2 - y1);
    this.solid.push({ x: (x1 + x2) / 2, y: (y1 + y2) / 2, hw: L / 2 + 4, hh: 11, rot: (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI, t: 'wall' });
  }
  /** n Stück an zufällige Wandstellen, gleichmäßig verteilt (weit weg von Gleichartigen). */
  alongWalls(reg, t, n, opts = {}) {
    const out = [];
    const spots = shuffle(this.R, [...this.wallSpots(reg)]).filter(opts.filter || (() => true));
    for (let i = 0; i < n; i++) {
      let best = null;
      for (const sp of spots.slice(0, 40)) {
        const far = out.reduce((m, q) => Math.min(m, Math.hypot(q.x - sp.x, q.y - sp.y)), 1e9);
        if (!best || far > best.far) best = { sp, far };
        if (far > 400) break;
      }
      if (!best) break;
      spots.splice(spots.indexOf(best.sp), 1);
      const ob = this.atWall(reg, t, best.sp, opts);
      if (ob) out.push(ob);
      else i -= spots.length > 0 && out.length + spots.length > n ? 1 : 0;
      if (!spots.length) break;
    }
    return out;
  }
  /** In die Nähe innerer Ecken (zwei Wände treffen sich). */
  cornerSpots(reg) {
    const p = this.plan;
    const out = [];
    for (const [x, y] of reg.cells) {
      for (let k = 0; k < 4; k++) {
        const [dx, dy] = DIRS[k];
        const [ex, ey] = DIRS[(k + 1) % 4];
        if (p.at(x + dx, y + dy) === reg.id || p.at(x + ex, y + ey) === reg.id) continue;
        if (p.at(x + dx, y + dy) >= 0 || p.at(x + ex, y + ey) >= 0) continue;
        out.push({ x: (x + 0.5) * C, y: (y + 0.5) * C, dx: dx + ex, dy: dy + ey, cell: [x, y] });
      }
    }
    return shuffle(this.R, out);
  }
  inCorner(reg, t, opts = {}) {
    for (const c of this.cornerSpots(reg)) {
      const v = opts.v ?? this.R.int(1e6);
      const [w, h] = this.sizeOf(t, v);
      // Abstand zu beiden Wänden: halbe Größe plus Luft (die Feldmitte liegt 35 px von den Wänden)
      const off = 35 - Math.max(w, h) / 2 - 11;
      const ob = this.put(reg, t, c.x + c.dx * off, c.y + c.dy * off, opts.rot ?? this.R.int(4) * 90 + this.R.rnd(-10, 10), { ...opts, v });
      if (ob) return ob;
    }
    return null;
  }
  /** Frei im Bereich verteilen: n Stück, möglichst weit auseinander. */
  scatter(reg, t, n, opts = {}) {
    const out = [];
    const cells = reg.cells;
    for (let i = 0; i < n; i++) {
      for (let tries = 0; tries < 25; tries++) {
        const [cx, cy] = cells[this.R.int(cells.length)];
        const x = (cx + this.R.rnd(0.15, 0.85)) * C;
        const y = (cy + this.R.rnd(0.15, 0.85)) * C;
        const ob = this.put(reg, t, x, y, opts.rot ?? this.R.rnd(0, 360), opts);
        if (ob) {
          out.push(ob);
          break;
        }
      }
    }
    return out;
  }
  /** Themen-Einrichtung aus mb-themes.js im größten Rechteck des Bereichs. */
  theme(reg, theme, density = 1) {
    const big = [...reg.rects].sort((a, b) => b.w * b.h - a.w * a.h)[0];
    const room = reg.circle && (!big || big.w * big.h < Math.PI * reg.circle.r ** 2) ? { k: 'circle', cx: reg.circle.cx * C, cy: reg.circle.cy * C, r: reg.circle.r * C } : { k: 'rect', x: big.x * C, y: big.y * C, w: big.w * C, h: big.h * C };
    const p = this.plan;
    const isWall = (x, y) => {
      // Wandpunkt: ein Stück dahinter liegt Fels
      for (const [dx, dy] of [[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12]]) {
        const v = p.at(Math.floor((x + dx) / C), Math.floor((y + dy) / C));
        if (v === -1 || v === -2) return true;
      }
      return false;
    };
    const items = furnish(room, theme, this.R.int(1e9), {
      size: (t) => this.sizeOf(t, 0),
      known: this.o.known,
      openings: this.scene.openings,
      isWall,
      taken: this.solid.map((b) => ({ x: b.x, y: b.y, hw: b.hw, hh: b.hh, rot: b.rot })),
      density,
    });
    const out = [];
    for (const it of items) {
      const ob = this.put(reg, it.t, it.x, it.y, it.rot, { v: it.v, rug: /^(rug|glyph|magicCircle|puddle|web|crack|candles|bones|spikes|plate|trapdoor|pit)$/.test(it.t), margin: 4 });
      if (ob) out.push(ob);
    }
    return out;
  }
}

// --- Verfall ----------------------------------------------------------------------------------------------------------

/**
 * Durchbruch in den Fels: kleiner verfallener Raum (Ruine), der über die Wand eines Raums hinausragt, und davor ein
 * Stück Höhle. Prüft mit ruinPieces (wie der Kartenbauer die Mauer bricht), dass eine Lücke zum Durchgehen bleibt.
 * Liefert { x, y, dir } (Punkt draußen vor dem Bruch, Richtung) oder null.
 */
export function breach(plan, scene, reg, R, o, { avoid = [] } = {}) {
  const spots = [];
  for (const [x, y] of reg.cells) {
    for (let k = 0; k < 4; k++) {
      const [dx, dy] = DIRS[k];
      const [ex, ey] = DIRS[(k + 1) % 4];
      // zwei Wandfelder nebeneinander, dahinter drei Felder Fels
      let ok = true;
      for (let i = 0; i < 2 && ok; i++) {
        const cx = x + ex * i;
        const cy = y + ey * i;
        ok = plan.at(cx, cy) === reg.id;
        for (let j = 1; j <= 3 && ok; j++) ok = plan.at(cx + dx * j, cy + dy * j) === -1;
        for (const s2 of [-1, 2]) if (ok) ok = plan.at(x + ex * s2 + dx, y + ey * s2 + dy) === -1;
      }
      if (ok) spots.push([x, y, k]);
    }
  }
  shuffle(R, spots);
  for (const [x, y, k] of spots) {
    const [dx, dy] = DIRS[k];
    const [ex, ey] = DIRS[(k + 1) % 4];
    const wx = (x + 0.5 + dx * 0.5) * C;
    const wy = (y + 0.5 + dy * 0.5) * C;
    if (avoid.some(([ax, ay, ar]) => Math.hypot(ax - wx, ay - wy) < ar)) continue;
    if (scene.openings.some((op) => Math.hypot(op.x - wx, op.y - wy) < 150)) continue;
    // Ruinenstück: zwei Felder breit, ragt ein Feld hinaus und ein halbes Feld in den Raum; die Mauer bricht,
    // in der Mitte der äußeren Kante sicher ein Wanddurchbruch (Lücke), daneben stehen Mauerreste
    const x0 = Math.min(x, x + ex) * C;
    const y0 = Math.min(y, y + ey) * C;
    let rect;
    if (k % 2 === 0) rect = { x: x0, y: k === 0 ? y * C - C : (y + 1) * C - 35, w: 2 * C, h: C + 35 };
    else rect = { x: k === 3 ? x * C - C : (x + 1) * C - 35, y: y0, w: C + 35, h: 2 * C };
    const gx = k % 2 === 0 ? rect.x + C : k === 1 ? rect.x + rect.w : rect.x;
    const gy = k % 2 === 1 ? rect.y + C : k === 2 ? rect.y + rect.h : rect.y;
    scene.rooms.push({ id: o.uid(), k: 'rect', ...rect, floor: reg.floor || 'stone', ruin: true });
    scene.openings.push({ id: o.uid(), k: 'gap', x: gx, y: gy, a: k % 2 ? 1.571 : 0, w: 70 });
    plan.breaches = plan.breaches || [];
    plan.breaches.push({ reg: reg.id, x: gx, y: gy, k });
    return { x: gx, y: gy, k, dx, dy, reg };
  }
  return null;
}

/** Ist ein Punkt (px) frei von allen Bereichen, mit Abstand m (px)? */
export function rockClear(plan, x, y, m) {
  for (let yy = Math.floor((y - m) / C); yy <= Math.floor((y + m) / C); yy++) {
    for (let xx = Math.floor((x - m) / C); xx <= Math.floor((x + m) / C); xx++) {
      const v = plan.at(xx, yy);
      if (v >= 0 || v === -2) {
        // Abstand zum Feld
        const cx = Math.max(xx * C, Math.min(x, (xx + 1) * C));
        const cy = Math.max(yy * C, Math.min(y, (yy + 1) * C));
        if (Math.hypot(cx - x, cy - y) < m) return false;
      }
    }
  }
  return true;
}

/**
 * Natürlicher Tunnel durch den Fels von Punkt a nach b (Höhlenpinsel), leicht gewunden, mit Abstand zu allen
 * Bereichen. Liefert die Punkte oder null, wenn er einen Raum streifen würde.
 */
export function tunnel(plan, a, b, R, r = 52, { ends = 0 } = {}) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(2, Math.round(L / 90));
  const nx = -(b[1] - a[1]) / L;
  const ny = (b[0] - a[0]) / L;
  const ph = R.rnd(0, 6.28);
  const amp = Math.min(90, L * 0.12) * R.rnd(0.5, 1);
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const w = Math.sin(t * Math.PI) * Math.sin(ph + t * 5.5) * amp;
    pts.push([Math.round(a[0] + (b[0] - a[0]) * t + nx * w), Math.round(a[1] + (b[1] - a[1]) * t + ny * w)]);
  }
  // Abstand prüfen (die Enden dürfen an ihre Durchbrüche heran)
  for (let i = 0; i < pts.length; i++) {
    const t = Math.min(i, pts.length - 1 - i) * (L / n);
    if (t < ends) continue;
    if (!rockClear(plan, pts[i][0], pts[i][1], r + 22)) return null;
  }
  return pts;
}

/** Räume eines Bereichs in Pixeln (für Tests und Platzierungen). */
export function regPx(reg) {
  return reg.rects.map((r) => ({ x: r.x * C, y: r.y * C, w: r.w * C, h: r.h * C }));
}

/**
 * Begehbarkeit der fertigen Szene (für Tests und Prüfungen): Raster mit halben Feldern; begehbar ist, was in einem
 * Raum oder auf Höhlenboden liegt; Wände (Umriss, Trennwände, verfallene Mauern mit ihren Lücken) sperren, Türen,
 * Tore und Geheimtüren öffnen. Liefert { reach(x, y) → erreichbar vom Startpunkt?, count } für einen Startpunkt.
 */
export function walkable(scene, sx, sy) {
  const g = C / 2;
  const gw = Math.ceil((scene.cols * C) / g);
  const gh = Math.ceil((scene.rows * C) / g);
  const inRoom = (x, y) => scene.rooms.some((r) => (r.k === 'circle' ? Math.hypot(x - r.cx, y - r.cy) < r.r - 4 : x > r.x + 4 && x < r.x + r.w - 4 && y > r.y + 4 && y < r.y + r.h - 4));
  const segDist = (px, py, ax, ay, bx, by) => {
    const dx = bx - ax;
    const dy = by - ay;
    const L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2));
    return Math.hypot(px - ax - dx * t, py - ay - dy * t);
  };
  const caves = scene.cave.filter((b) => !b.sub);
  const inCave = (x, y) => caves.some((b) => (b.pts.length === 1 ? Math.hypot(x - b.pts[0][0], y - b.pts[0][1]) < b.r * 0.92 : b.pts.some((p, i) => i > 0 && segDist(x, y, b.pts[i - 1][0], b.pts[i - 1][1], p[0], p[1]) < b.r * 0.92)));
  const open = new Uint8Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) open[j * gw + i] = inRoom((i + 0.5) * g, (j + 0.5) * g) || inCave((i + 0.5) * g, (j + 0.5) * g) ? 1 : 0;
  // Wandstücke wie im Kartenbauer (alle Öffnungen schneiden, auch Geheimtüren), in Eimer je Feld
  const ops = scene.openings.map((o) => ({ ...o, k: o.k === 'secret' ? 'door' : o.k }));
  const outline = buildingOutline(scene.rooms);
  const pieces = [];
  for (const sg of outline.segs) for (const p of wallPieces(sg, ops)) (isRuinWall(scene.rooms, (p.x1 + p.x2) / 2, (p.y1 + p.y2) / 2) ? ruinPieces(p) : [p]).forEach((q) => pieces.push(q));
  for (const a of outline.arcs) {
    for (const q of arcPieces(a, ops).flatMap((z) => (isRuinWall(scene.rooms, z.cx + Math.cos((z.a0 + z.a1) / 2) * z.r, z.cy + Math.sin((z.a0 + z.a1) / 2) * z.r) ? ruinArcPieces(z) : [z]))) {
      const n = Math.max(2, Math.ceil(((q.a1 - q.a0) * q.r) / 20));
      for (let i = 0; i < n; i++) {
        const t0 = q.a0 + ((q.a1 - q.a0) * i) / n;
        const t1 = q.a0 + ((q.a1 - q.a0) * (i + 1)) / n;
        pieces.push({ x1: q.cx + Math.cos(t0) * q.r, y1: q.cy + Math.sin(t0) * q.r, x2: q.cx + Math.cos(t1) * q.r, y2: q.cy + Math.sin(t1) * q.r });
      }
    }
  }
  for (const w of scene.walls) for (const p of wallPieces(w, ops)) pieces.push(p);
  const buckets = new Map();
  for (const p of pieces) {
    for (let y = Math.floor(Math.min(p.y1, p.y2) / C) - 1; y <= Math.floor(Math.max(p.y1, p.y2) / C) + 1; y++) {
      for (let x = Math.floor(Math.min(p.x1, p.x2) / C) - 1; x <= Math.floor(Math.max(p.x1, p.x2) / C) + 1; x++) {
        const k = y * 1000 + x;
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k).push(p);
      }
    }
  }
  const cross = (ax, ay, bx, by, p) => {
    const d1 = (p.x2 - p.x1) * (ay - p.y1) - (p.y2 - p.y1) * (ax - p.x1);
    const d2 = (p.x2 - p.x1) * (by - p.y1) - (p.y2 - p.y1) * (bx - p.x1);
    const d3 = (bx - ax) * (p.y1 - ay) - (by - ay) * (p.x1 - ax);
    const d4 = (bx - ax) * (p.y2 - ay) - (by - ay) * (p.x2 - ax);
    return d1 * d2 < 0 && d3 * d4 < 0;
  };
  const blocked = (ax, ay, bx, by) => (buckets.get(Math.floor((ay + by) / 2 / C) * 1000 + Math.floor((ax + bx) / 2 / C)) || []).some((p) => cross(ax, ay, bx, by, p));
  const seen = new Uint8Array(gw * gh);
  const si = Math.floor(sx / g);
  const sj = Math.floor(sy / g);
  const q = [];
  if (si >= 0 && sj >= 0 && si < gw && sj < gh && open[sj * gw + si]) (seen[sj * gw + si] = 1), q.push(sj * gw + si);
  while (q.length) {
    const k = q.pop();
    const i = k % gw;
    const j = (k - i) / gw;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue;
      const nk = nj * gw + ni;
      if (seen[nk] || !open[nk]) continue;
      if (blocked((i + 0.5) * g, (j + 0.5) * g, (ni + 0.5) * g, (nj + 0.5) * g)) continue;
      seen[nk] = 1;
      q.push(nk);
    }
  }
  return {
    reach: (x, y) => {
      // ein Punkt gilt als erreicht, wenn ein Rasterfeld in seiner Nähe erreicht ist
      for (const [dx, dy] of [[0, 0], [-g, 0], [g, 0], [0, -g], [0, g]]) {
        const i = Math.floor((x + dx) / g);
        const j = Math.floor((y + dy) / g);
        if (i >= 0 && j >= 0 && i < gw && j < gh && seen[j * gw + i]) return true;
      }
      return false;
    },
    count: seen.reduce((a, b) => a + b, 0),
    open: open.reduce((a, b) => a + b, 0),
  };
}

/** Sind alle Räume und Höhlenstriche vom ersten Raum aus begehbar erreichbar? (Prüfung der fertigen Szene) */
export function sceneReachable(scene) {
  const r0 = scene.rooms[0];
  const c0 = scene.cave.find((b) => !b.sub);
  if (!r0 && !c0) return false;
  // Start im ersten Raum, bei einer reinen Höhle am ersten Höhlenstrich
  const w = r0 ? walkable(scene, r0.k === 'circle' ? r0.cx : r0.x + r0.w / 2, r0.k === 'circle' ? r0.cy : r0.y + r0.h / 2) : walkable(scene, ...c0.pts[0]);
  return scene.rooms.every((r) => w.reach(r.k === 'circle' ? r.cx : r.x + r.w / 2, r.k === 'circle' ? r.cy : r.y + r.h / 2)) && scene.cave.every((b) => b.sub || b.pts.some(([x, y]) => w.reach(x, y)));
}

/** Prüft die Szene grob (für Tests und Wiederholungen): keine NaN, alle Bereiche verbunden. */
export function sceneOk(scene) {
  const bad = (v) => !Number.isFinite(v);
  for (const r of scene.rooms) if ((r.k === 'circle' ? [r.cx, r.cy, r.r] : [r.x, r.y, r.w, r.h]).some(bad)) return false;
  for (const w of scene.walls) if ([w.x1, w.y1, w.x2, w.y2].some(bad)) return false;
  for (const q of [...scene.openings, ...scene.objects]) if ([q.x, q.y].some(bad)) return false;
  return true;
}

export { rng };
