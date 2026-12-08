// Kartenbauer, Generator „outdoor“: Hilfen für gebaute Anlagen im Freien (Friedhof, Heer- und Belagerungslager, Arena) –
// Vielecke und Ellipsen, Mauerketten aus Einzelstücken, Sperrflächen beliebiger Form, Gräben als Höhenstufen,
// gespiegelte Lage (Kartenrahmen) und Gebäude aus Räumen.
import { CELL } from '../mb-geom.js';
import { clamp, segD, Grid, maskStrokes } from './outdoor-geo.js';

export const HALF = Math.PI / 2;
/** Auf ganze Felder runden (px). */
export const snap = (v) => Math.round(v / CELL) * CELL;
/** Auf halbe Felder runden (px). */
export const snapH = (v) => Math.round(v / (CELL / 2)) * (CELL / 2);

/** Punkt im Vieleck? */
export function inPolyPts(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-9) + xi) inside = !inside;
  }
  return inside;
}
/** Abstand zum Rand eines geschlossenen Vielecks. */
export function polyEdgeD(pts, x, y) {
  let d = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) d = Math.min(d, segD(x, y, pts[j][0], pts[j][1], pts[i][0], pts[i][1]));
  return d;
}
/** Vorzeichenbehafteter Abstand: negativ innen. */
export const polySD = (pts, x, y) => (inPolyPts(pts, x, y) ? -1 : 1) * polyEdgeD(pts, x, y);

/** Abgerundetes Rechteck als Vieleck (Ecken mit Halbmesser rad, n Punkte je Ecke), im Uhrzeigersinn ab oben links. */
export function roundRect(x0, y0, x1, y1, rad, n = 5) {
  const out = [];
  const r = Math.min(rad, (x1 - x0) / 2, (y1 - y0) / 2);
  const corner = (cx, cy, a0) => {
    for (let k = 0; k <= n; k++) {
      const a = a0 + (k / n) * HALF;
      out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  };
  corner(x1 - r, y0 + r, -HALF);
  corner(x1 - r, y1 - r, 0);
  corner(x0 + r, y1 - r, HALF);
  corner(x0 + r, y0 + r, Math.PI);
  return out;
}
/** Ellipse als Punktfolge. */
export function ellipsePts(cx, cy, rx, ry, n = 64, a0 = 0) {
  return Array.from({ length: n }, (_, i) => {
    const a = a0 + (i / n) * 6.2832;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });
}
/** Ellipsenmaß: < 1 innen. */
export const ellK = (x, y, cx, cy, rx, ry) => Math.hypot((x - cx) / rx, (y - cy) / ry);

/** Geschlossenen Linienzug in Abschnitte gleicher Länge teilen: [{ x, y, a, s }] (Mitte, Richtung, Bogenlänge). */
export function walkLine(pts, step, closed = true) {
  const segs = [];
  const n = closed ? pts.length : pts.length - 1;
  let total = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push({ a, b, L, s0: total });
    total += L;
  }
  const at = (s) => {
    s = ((s % total) + total) % total;
    for (const q of segs) {
      if (s <= q.s0 + q.L || q === segs[segs.length - 1]) {
        const t = q.L ? clamp((s - q.s0) / q.L, 0, 1) : 0;
        return { x: q.a[0] + (q.b[0] - q.a[0]) * t, y: q.a[1] + (q.b[1] - q.a[1]) * t, a: Math.atan2(q.b[1] - q.a[1], q.b[0] - q.a[0]) };
      }
    }
    return { x: pts[0][0], y: pts[0][1], a: 0 };
  };
  const out = [];
  const k = Math.max(1, Math.round(total / step));
  const st = total / k;
  for (let i = 0; i < k; i++) out.push({ ...at((i + 0.5) * st), s: (i + 0.5) * st, len: st });
  return { pts: out, total, at };
}

/**
 * Mauerkette aus Einzelstücken (niedrige Mauer, Zaun) längs eines Linienzugs. gaps: [[x, y, r]] – dort bleibt eine
 * Lücke (Tor, Mauerstiege). t: Katalogstück (Länge = Zeichenbreite bei s = 1), fn: Spielfunktion. Liefert die Stücke.
 */
export function wallChain(w, pts, { t, seg = 140, closed = true, gaps = [], fn = { cover: true }, v = 0, thick = 26, inMap = 30 } = {}) {
  if (!w.has(t)) return [];
  const [bw] = w.size(t);
  const L = walkLine(pts, seg, closed);
  const out = [];
  for (const q of L.pts) {
    if (!w.inMap(q.x, q.y, -inMap)) continue;
    if (gaps.some(([gx, gy, gr]) => Math.hypot(gx - q.x, gy - q.y) < gr + q.len * 0.45)) continue;
    const s = (q.len + 6) / bw;
    const n = Math.max(2, Math.round(q.len / thick));
    const foot = Array.from({ length: n }, (_, i) => {
      const u = -q.len / 2 + (q.len * (i + 0.5)) / n;
      return [q.x + Math.cos(q.a) * u, q.y + Math.sin(q.a) * u, thick * 0.55];
    });
    out.push(w.put(t, q.x, q.y, { s: Math.round(s * 100) / 100, rot: (q.a * 180) / Math.PI, v: v + w.int(6) * 3, foot, fn }));
  }
  return out;
}

/** Sperrfläche aus einem Vieleck (innen, mit Rand r) eintragen. */
export function zonePoly(w, pts, tag, grow = 0) {
  const box = pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
  w.zones.push({
    tag,
    inside: (x, y, r = 0) => x > box[0] - r - grow && y > box[1] - r - grow && x < box[2] + r + grow && y < box[3] + r + grow && polySD(pts, x, y) < r + grow,
  });
}
/** Sperrfläche Ellipse. */
export function zoneEllipse(w, cx, cy, rx, ry, tag) {
  w.zones.push({ tag, inside: (x, y, r = 0) => ellK(x, y, cx, cy, rx + r, ry + r) < 1 });
}

/**
 * Höhenstufe aus einer weichen Bedingung fn(x, y) (Zahl: > 0 = drin, in Feldbruchteilen weich) – wie highFrom, aber
 * mit feinerem Raster für Gräben und Ränge.
 */
export function levelFrom(w, fn, lvl, res = 35) {
  const m = new Grid(w.W, w.H, res, 0, -4 * CELL, -4 * CELL);
  m.forEach((x, y, p) => {
    m.a[p] = clamp(0.5 + fn(x, y), -1, 2);
  });
  for (const s of maskStrokes(m, 40, 56, 4)) w.high.push({ ...s, lvl });
}
/** Bodenart (grounds) oder Trampelboden (dirt) aus einer Bedingung. */
export function groundFn(w, fn, g, res = 35, rEdge = 40, rFill = 54) {
  const m = new Grid(w.W, w.H, res, 0, -2 * CELL, -2 * CELL);
  m.forEach((x, y, p) => {
    m.a[p] = clamp(0.5 + fn(x, y), -1, 2);
  });
  for (const s of maskStrokes(m, rEdge, rFill, 3)) (g === 'dirt' ? w.dirt : w.grounds).push(g === 'dirt' ? s : { ...s, g });
}

/**
 * Kartenrahmen: Aufbau in einer festen Lage (Gefahrenseite unten usw.), dann gespiegelt. P([x, y]) → Kartenpunkt,
 * A(a) → Richtung (rad), D(deg) → Drehung eines Gegenstands (Grad).
 */
export function frame(w, flipX, flipY) {
  const P = ([x, y]) => [flipX ? w.W - x : x, flipY ? w.H - y : y];
  const A = (a) => {
    let x = Math.cos(a);
    let y = Math.sin(a);
    if (flipX) x = -x;
    if (flipY) y = -y;
    return Math.atan2(y, x);
  };
  // Drehung eines Bildes: Bildoberseite zeigt bei rot = 0 nach oben (−y); gespiegelt wird die Richtung der Oberseite
  const D = (deg) => {
    const a = A(((deg - 90) * Math.PI) / 180);
    return (((a * 180) / Math.PI + 90) % 360 + 360) % 360;
  };
  return { P, A, D, flipX, flipY };
}

/** Kleiner Weg (Trampelpfad) direkt als Strich, ohne Wegsuche. */
export function pathLine(w, pts, r = 28) {
  w.paths.push({ pts, r });
  w.way = null;
}

/** Mitte des Feldes, das der Mitte einer Strecke von n Feldern ab a am nächsten liegt (Türen nie auf einer Feldgrenze). */
export const cellMid = (a, len) => {
  const n = Math.round(len / CELL);
  return a + (n % 2 ? n / 2 : n / 2 - 0.5) * CELL;
};
/** Feldmitte in px. */
export const cc = (i) => (i + 0.5) * CELL;
