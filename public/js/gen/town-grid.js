// Kartenbauer, Generator „town“: Raster der Stadtkarte. Jedes Feld hat eine Art (Bauland, Straße, Platz, Wasser, Kai,
// Anger, Haus, Hof, Mauer, vorgemerkt, Zwischenraum) und – bei Häusern und Höfen – das Grundstück, zu dem es gehört.
// Straßen sind Polylinien mit Breite (leicht schräg, mit Knicken); ins Raster kommen sie als Band (je Spalte bzw. Zeile
// die Felder, deren Mitte darin liegt), gemalt werden sie als Pinselstrich derselben Linie. Reine Rechnung.
import { CELL } from '../mb-geom.js';
import { yAt, xAt, segsOf } from './town-geom.js';

export const C = CELL;
/** Feldarten. */
export const K_FREE = 0;
export const K_STREET = 1;
export const K_SQUARE = 2;
export const K_WATER = 3;
export const K_QUAY = 4;
export const K_GREEN = 5;
export const K_HOUSE = 6;
export const K_YARD = 7;
export const K_WALL = 8;
export const K_KEEP = 9; // vorgemerkt (Kirchhof, Brandstelle …): keine Häuser
export const K_VOID = 10; // Zwischenraum zwischen schräg aufeinandertreffenden Grundstücken (niemandes Land)

/** Straßenklassen. */
export const S_MAIN = 1;
export const S_LANE = 2;
export const S_ALLEY = 3;
export const S_BACK = 4;
export const S_ROAD = 5; // Dorfstraße
export const S_SPARE = 6; // übriges Bauland an der Straße (Vorplatz, Lücke zwischen Häusern): öffentlich, aber kein Weg

export const ri = (P, a, b) => a + Math.floor(P.R() * (b - a + 1));

/** Leeres Raster. */
export function newGrid(cols, rows) {
  const n = cols * rows;
  return { cols, rows, kind: new Uint8Array(n), cls: new Uint8Array(n), plot: new Int32Array(n).fill(-1) };
}

export const inGrid = (g, i, j) => i >= 0 && j >= 0 && i < g.cols && j < g.rows;
export const at = (g, i, j) => (inGrid(g, i, j) ? g.kind[j * g.cols + i] : -1);
export const set = (g, i, j, k, cls = 0) => {
  if (!inGrid(g, i, j)) return;
  g.kind[j * g.cols + i] = k;
  if (cls) g.cls[j * g.cols + i] = cls;
};
/** Straße, Platz, Kai oder Anger: draußen begehbar und öffentlich. */
export const isPublic = (k) => k === K_STREET || k === K_SQUARE || k === K_QUAY || k === K_GREEN;

/**
 * Waagrechte Straße entlang einer Polylinie line (x aufsteigend, Felder, reicht über den Kartenrand) mit Breite w.
 * Markiert je Spalte die Felder, deren Mitte im Band liegt (nur freie oder schon öffentliche, Wasser bleibt), und
 * liefert die Straße { cls, dir: 'h', line, w, segs, band: Map(i → [j0, j1]) }.
 */
export function hStreet(g, cls, line, w, kind = K_STREET) {
  const band = new Map();
  for (let i = 0; i < g.cols; i++) {
    const cy = yAt(line, i + 0.5);
    const top = Math.round(cy - w / 2);
    band.set(i, [top, top + w]);
    for (let j = top; j < top + w; j++) {
      const k = at(g, i, j);
      if (k === K_FREE || k === K_STREET || k === K_GREEN) set(g, i, j, kind, cls);
    }
  }
  return { cls, dir: 'h', line, w, segs: segsOf(line), band, i0: 0, i1: g.cols };
}

/** Senkrechte Gasse entlang einer Polylinie line (y aufsteigend) von Zeile j0 bis j1 (ausschließlich). Wie hStreet. */
export function vStreet(g, cls, line, w, j0 = 0, j1 = g.rows, kind = K_STREET) {
  const band = new Map();
  for (let j = j0; j < j1; j++) {
    const cx = xAt(line, j + 0.5);
    const left = Math.round(cx - w / 2);
    band.set(j, [left, left + w]);
    for (let i = left; i < left + w; i++) {
      const k = at(g, i, j);
      if (k === K_FREE || k === K_STREET || k === K_GREEN) set(g, i, j, kind, cls);
    }
  }
  // die Polylinie auf die Länge der Gasse kürzen (für Fronten und Pinsel)
  const cut = [[xAt(line, j0 - 0.4), j0 - 0.4], ...line.filter(([, y]) => y > j0 && y < j1), [xAt(line, j1 + 0.4), j1 + 0.4]];
  return { cls, dir: 'v', line: cut, w, segs: segsOf(cut), band, j0, j1 };
}

/** Pinselstrich einer Straße entlang ihrer Polylinie (etwas breiter, damit kein Spalt zur Hausfront bleibt). */
export function strokes(st, extra = 0.18) {
  const pts = [];
  for (let k = 0; k < st.line.length; k++) {
    const [x, y] = st.line[k];
    if (k) {
      // Zwischenpunkte alle drei Felder: der Strich bleibt auch über lange Strecken gleichmäßig
      const [px, py] = st.line[k - 1];
      const n = Math.floor(Math.hypot(x - px, y - py) / 3);
      for (let t = 1; t <= n; t++) pts.push([Math.round((px + ((x - px) * t) / (n + 1)) * C), Math.round((py + ((y - py) * t) / (n + 1)) * C)]);
    }
    pts.push([Math.round(x * C), Math.round(y * C)]);
  }
  return [{ k: 'brush', r: Math.round((st.w / 2 + extra) * C), pts }];
}

/** Rechteck (Felder) mit einer Art markieren (nur freie Felder, außer force). */
export function fillRect(g, i0, j0, i1, j1, kind, cls = 0, force = false) {
  for (let j = Math.max(0, j0); j < Math.min(g.rows, j1); j++) {
    for (let i = Math.max(0, i0); i < Math.min(g.cols, i1); i++) {
      if (force || g.kind[j * g.cols + i] === K_FREE) set(g, i, j, kind, cls);
    }
  }
}

/** Zusammenhängende Gebiete einer Art (4er-Nachbarschaft). Liefert [[idx …] …]. */
export function regions(g, test) {
  const seen = new Uint8Array(g.cols * g.rows);
  const out = [];
  for (let s = 0; s < g.cols * g.rows; s++) {
    if (seen[s] || !test(s)) continue;
    const q = [s];
    seen[s] = 1;
    const reg = [];
    while (q.length) {
      const c = q.pop();
      reg.push(c);
      const i = c % g.cols;
      const j = (c - i) / g.cols;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = i + di;
        const nj = j + dj;
        if (!inGrid(g, ni, nj)) continue;
        const n = nj * g.cols + ni;
        if (!seen[n] && test(n)) {
          seen[n] = 1;
          q.push(n);
        }
      }
    }
    out.push(reg);
  }
  return out;
}
