// Kartenbauer, Generator „outdoor“: Rechenhilfen – Raster, Abstandsfelder von Pinselstrichen, Wegsuche (A*),
// Flächen als Pinselstriche, Linienzüge. Reine Rechnung ohne DOM (läuft auch in den Node-Tests).
import { chaikin, resample, marchingSquares, chamfer, simplify } from '../mb-geom.js';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
export const rad2deg = (a) => (a * 180) / Math.PI;
/** Winkel in Grad auf 0…359 (ganzzahlig). */
export const deg = (a) => ((Math.round(rad2deg(a)) % 360) + 360) % 360;
export const round = (v) => Math.round(v);
export const r2 = (v) => Math.round(v * 100) / 100;

/** Abstand Punkt – Strecke; liefert auch die Lage t (0…1) auf der Strecke. */
export function segDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const L2 = dx * dx + dy * dy;
  const t = L2 ? clamp(((px - x1) * dx + (py - y1) * dy) / L2, 0, 1) : 0;
  const x = x1 + dx * t;
  const y = y1 + dy * t;
  return { d: Math.hypot(px - x, py - y), t, x, y };
}

/** Nur der Abstand Punkt – Strecke (ohne Hilfsobjekt; für heiße Schleifen). */
export function segD(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const L2 = dx * dx + dy * dy;
  let t = L2 ? ((px - x1) * dx + (py - y1) * dy) / L2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = x1 + dx * t - px;
  const ey = y1 + dy * t - py;
  return Math.sqrt(ex * ex + ey * ey);
}

/** Nächste Stelle auf einem Linienzug: { d, i (Strecke), t, x, y, a (Richtung) }. Rechnet ohne Zwischenobjekte. */
export function lineDist(pts, px, py) {
  const n = pts.length;
  if (n === 1) return { d: Math.hypot(px - pts[0][0], py - pts[0][1]), i: 0, t: 0, x: pts[0][0], y: pts[0][1], a: 0 };
  let bd = Infinity;
  let bi = 0;
  let bt = 0;
  for (let i = 1; i < n; i++) {
    const x1 = pts[i - 1][0];
    const y1 = pts[i - 1][1];
    const dx = pts[i][0] - x1;
    const dy = pts[i][1] - y1;
    const L2 = dx * dx + dy * dy;
    let t = L2 ? ((px - x1) * dx + (py - y1) * dy) / L2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = x1 + dx * t - px;
    const ey = y1 + dy * t - py;
    const d2 = ex * ex + ey * ey;
    if (d2 < bd) (bd = d2), (bi = i - 1), (bt = t);
  }
  const [x1, y1] = pts[bi];
  const [x2, y2] = pts[bi + 1];
  return { d: Math.sqrt(bd), i: bi, t: bt, x: x1 + (x2 - x1) * bt, y: y1 + (y2 - y1) * bt, a: Math.atan2(y2 - y1, x2 - x1) };
}

/** Länge eines Linienzugs. */
export const lineLen = (pts) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);

/** Punkt und Richtung bei Bogenlänge s auf einem Linienzug. */
export function along(pts, s) {
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (acc + L >= s || i === pts.length - 1) {
      const t = L ? clamp((s - acc) / L, 0, 1) : 0;
      return { x: lerp(pts[i - 1][0], pts[i][0], t), y: lerp(pts[i - 1][1], pts[i][1], t), a: Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]), i: i - 1 };
    }
    acc += L;
  }
  return { x: pts[0][0], y: pts[0][1], a: 0, i: 0 };
}

/** Linienzug gleichmäßig glätten und neu abtasten (offen). */
export const smoothLine = (pts, step = 35, iter = 3) => resample(chaikin(pts, false, iter), step, false);

/** Raster über die Karte: gw × gh Zellen zu res px, Werte Float32 (Zellmitte bei (i + 0.5) · res). */
export class Grid {
  /** ox, oy: Lage der linken oberen Ecke (negativ = das Raster reicht über den Kartenrand hinaus). */
  constructor(W, H, res, init = 0, ox = 0, oy = 0) {
    this.W = W;
    this.H = H;
    this.res = res;
    this.ox = ox;
    this.oy = oy;
    this.gw = Math.ceil((W - 2 * ox) / res);
    this.gh = Math.ceil((H - 2 * oy) / res);
    this.a = new Float32Array(this.gw * this.gh);
    if (init) this.a.fill(init);
  }
  ix(x) {
    return clamp(Math.floor((x - this.ox) / this.res), 0, this.gw - 1);
  }
  iy(y) {
    return clamp(Math.floor((y - this.oy) / this.res), 0, this.gh - 1);
  }
  at(x, y) {
    return this.a[this.iy(y) * this.gw + this.ix(x)];
  }
  /** weich zwischen den Zellmitten */
  sample(x, y) {
    const gx = clamp((x - this.ox) / this.res - 0.5, 0, this.gw - 1.001);
    const gy = clamp((y - this.oy) / this.res - 0.5, 0, this.gh - 1.001);
    const i = Math.floor(gx);
    const j = Math.floor(gy);
    const fx = gx - i;
    const fy = gy - j;
    const p = j * this.gw + i;
    const q = Math.min(this.gw - 1, i + 1) - i;
    const r = j + 1 < this.gh ? this.gw : 0;
    const a = this.a[p];
    const b = this.a[p + q];
    const c = this.a[p + r];
    const d = this.a[p + q + r];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  cx(i) {
    return this.ox + (i + 0.5) * this.res;
  }
  forEach(fn) {
    for (let j = 0, p = 0; j < this.gh; j++) for (let i = 0; i < this.gw; i++, p++) fn(this.ox + (i + 0.5) * this.res, this.oy + (j + 0.5) * this.res, p, i, j);
  }
}

/**
 * Abstandsfeld von Pinselstrichen ({ pts, r, sub? }): je Zelle min(Abstand zur Linie − r), nur bis margin px um die
 * Striche genau, sonst margin. Negativ = innerhalb der Fläche.
 */
export function strokeField(strokes, W, H, res, margin = 400) {
  const g = new Grid(W, H, res, margin);
  for (const s of strokes) {
    if (s.sub || !s.pts?.length) continue;
    const pts = s.pts;
    for (let k = 0; k < Math.max(1, pts.length - 1); k++) {
      const [x1, y1] = pts[k];
      const [x2, y2] = pts[Math.min(k + 1, pts.length - 1)];
      const m = s.r + margin;
      const i0 = g.ix(Math.min(x1, x2) - m);
      const i1 = g.ix(Math.max(x1, x2) + m);
      const j0 = g.iy(Math.min(y1, y2) - m);
      const j1 = g.iy(Math.max(y1, y2) + m);
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const v = segD((i + 0.5) * res, (j + 0.5) * res, x1, y1, x2, y2) - s.r;
          const p = j * g.gw + i;
          if (v < g.a[p]) g.a[p] = v;
        }
      }
    }
  }
  // Radierstriche: dort wieder außen
  for (const s of strokes) {
    if (!s.sub || !s.pts?.length) continue;
    const pts = s.pts;
    for (let k = 0; k < Math.max(1, pts.length - 1); k++) {
      const [x1, y1] = pts[k];
      const [x2, y2] = pts[Math.min(k + 1, pts.length - 1)];
      const i0 = g.ix(Math.min(x1, x2) - s.r);
      const i1 = g.ix(Math.max(x1, x2) + s.r);
      const j0 = g.iy(Math.min(y1, y2) - s.r);
      const j1 = g.iy(Math.max(y1, y2) + s.r);
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const v = s.r - segD((i + 0.5) * res, (j + 0.5) * res, x1, y1, x2, y2);
          const p = j * g.gw + i;
          if (v > g.a[p]) g.a[p] = v;
        }
      }
    }
  }
  return g;
}

/**
 * Fläche (Maske im Raster, 1 = drin) als Pinselstriche: Umrisslinie etwas nach innen versetzt mit Halbmesser rEdge,
 * dazu Füllstriche zeilenweise. Liefert [{ pts, r }]. Der Kartenbauer zeichnet daraus eine weiche Fläche.
 */
export function maskStrokes(mask, rEdge = 40, rFill = 52, minCells = 3, thr = 0.5) {
  const { gw, gh, res } = mask;
  const ox = mask.ox || 0;
  const oy = mask.oy || 0;
  const pad = 1;
  const pw = gw + 2 * pad;
  const ph = gh + 2 * pad;
  // F: Werte (weich, für glatte Umrisse), I: drin/draußen (für die Tiefe der Füllstriche)
  const F = new Float32Array(pw * ph).fill(Math.min(0, thr - 1));
  const I = new Uint8Array(pw * ph);
  let count = 0;
  for (let j = 0; j < gh; j++) {
    for (let i = 0; i < gw; i++) {
      const v = mask.a[j * gw + i];
      F[(j + pad) * pw + i + pad] = v;
      if (v >= thr) (I[(j + pad) * pw + i + pad] = 1), count++;
    }
  }
  const out = [];
  if (count < minCells) return out;
  const D = chamfer(I, pw, ph);
  // Umrisse
  for (const raw of marchingSquares(F, pw, ph, thr)) {
    if (raw.length < 4) continue;
    let pts = raw.map(([x, y]) => [ox + (x - pad + 0.5) * res, oy + (y - pad + 0.5) * res]);
    pts = resample(chaikin(pts, true, 2), 30, true);
    if (pts.length < 4) continue;
    // nach innen versetzen: Richtung, in der das Feld zunimmt
    const n = pts.length;
    let area = 0;
    for (let i = 0; i < n; i++) area += pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1];
    const inner = pts.map((p, i) => {
      const a = pts[(i - 1 + n) % n];
      const b = pts[(i + 1) % n];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const L = Math.hypot(dx, dy) || 1;
      // Normale nach links; je nach Umlaufsinn innen oder außen – an der Maske prüfen
      let nx = -dy / L;
      let ny = dx / L;
      const test = (sg) => {
        const gx = Math.floor((p[0] - ox + nx * sg * res * 0.6) / res) + pad;
        const gy = Math.floor((p[1] - oy + ny * sg * res * 0.6) / res) + pad;
        return gx >= 0 && gy >= 0 && gx < pw && gy < ph ? I[gy * pw + gx] : 0;
      };
      if (test(1) < test(-1) || (test(1) === test(-1) && area < 0)) (nx = -nx), (ny = -ny);
      return [p[0] + nx * rEdge * 0.85, p[1] + ny * rEdge * 0.85];
    });
    // geschlossen: erster Punkt am Ende wiederholt (vereinfacht wird je Hälfte, sonst fällt der Ring zusammen)
    const h = inner.length >> 1;
    const poly = [...simplify(inner.slice(0, h + 1), 2.5), ...simplify([...inner.slice(h), inner[0]], 2.5).slice(1)];
    if (poly.length >= 4) out.push({ pts: poly.map(([x, y]) => [Math.round(x), Math.round(y)]), r: rEdge });
  }
  // Füllung: Zeilen im Abstand ~1.4 · rFill, Läufe von Zellen, die tief genug innen liegen
  const stepRows = Math.max(1, Math.round((rFill * 1.35) / res));
  // nur Zellen, deren Füllstrich ganz innen bleibt (der Rand gehört der Umrisslinie)
  const deep = (rFill + 10) / res;
  for (let j = Math.floor(stepRows / 2); j < gh; j += stepRows) {
    let start = -1;
    for (let i = 0; i <= gw; i++) {
      const inside = i < gw && D[(j + pad) * pw + i + pad] >= deep;
      if (inside && start < 0) start = i;
      if (!inside && start >= 0) {
        const x0 = ox + (start + 0.5) * res;
        const x1 = ox + (i - 0.5) * res;
        const y = oy + (j + 0.5) * res;
        out.push({ pts: x1 - x0 < 4 ? [[Math.round(x0), Math.round(y)]] : [[Math.round(x0), Math.round(y)], [Math.round(x1), Math.round(y)]], r: rFill });
        start = -1;
      }
    }
  }
  return out;
}

/** Binärer Heap für die Wegsuche. */
class Heap {
  constructor() {
    this.k = [];
    this.v = [];
  }
  push(key, val) {
    const { k, v } = this;
    k.push(key);
    v.push(val);
    let i = k.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= k[i]) break;
      [k[p], k[i]] = [k[i], k[p]];
      [v[p], v[i]] = [v[i], v[p]];
      i = p;
    }
  }
  pop() {
    const { k, v } = this;
    const top = v[0];
    const lk = k.pop();
    const lv = v.pop();
    if (k.length) {
      k[0] = lk;
      v[0] = lv;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < k.length && k[l] < k[m]) m = l;
        if (r < k.length && k[r] < k[m]) m = r;
        if (m === i) break;
        [k[m], k[i]] = [k[i], k[m]];
        [v[m], v[i]] = [v[i], v[m]];
        i = m;
      }
    }
    return top;
  }
  get size() {
    return this.k.length;
  }
}

/**
 * Wegsuche (A*) auf einem Raster: cost(p) = Kosten je Zelle (Infinity = gesperrt), step(p, q) optional für
 * Übergänge (z. B. Höhenstufe). Liefert die Zellfolge als Punkte (Zellmitten) oder null.
 */
export function astar(grid, cost, from, to, step = null) {
  const { gw, gh, res } = grid;
  const s = grid.iy(from[1]) * gw + grid.ix(from[0]);
  const t = grid.iy(to[1]) * gw + grid.ix(to[0]);
  const g = new Float32Array(gw * gh).fill(Infinity);
  const came = new Int32Array(gw * gh).fill(-1);
  const closed = new Uint8Array(gw * gh);
  const tx = t % gw;
  const ty = (t / gw) | 0;
  const h = (p) => Math.hypot((p % gw) - tx, ((p / gw) | 0) - ty) * 0.9;
  const heap = new Heap();
  g[s] = 0;
  heap.push(h(s), s);
  const N = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
  while (heap.size) {
    const p = heap.pop();
    if (closed[p]) continue;
    closed[p] = 1;
    if (p === t) break;
    const px = p % gw;
    const py = (p / gw) | 0;
    for (const [dx, dy, len] of N) {
      const qx = px + dx;
      const qy = py + dy;
      if (qx < 0 || qy < 0 || qx >= gw || qy >= gh) continue;
      const q = qy * gw + qx;
      if (closed[q]) continue;
      const c = cost(q);
      if (!Number.isFinite(c)) continue;
      const ng = g[p] + len * c + (step ? step(p, q) : 0);
      if (ng < g[q]) {
        g[q] = ng;
        came[q] = p;
        heap.push(ng + h(q), q);
      }
    }
  }
  if (came[t] < 0 && s !== t) return null;
  const out = [];
  for (let p = t; p >= 0; p = came[p]) {
    out.push([((p % gw) + 0.5) * res, (((p / gw) | 0) + 0.5) * res]);
    if (p === s) break;
  }
  return out.reverse();
}

/** Poisson-Scheibe (Bridson) mit ortsabhängigem Mindestabstand rad(x, y) (≤ 0 = hier nichts) in [x0,x1]×[y0,y1]. */
export function poisson(R, x0, y0, x1, y1, rad, k = 18, seeds = []) {
  const pts = [];
  const cell = 24;
  const gw = Math.ceil((x1 - x0) / cell) + 1;
  const gh = Math.ceil((y1 - y0) / cell) + 1;
  const buckets = new Map();
  const key = (x, y) => clamp(Math.floor((y - y0) / cell), 0, gh - 1) * gw + clamp(Math.floor((x - x0) / cell), 0, gw - 1);
  const ok = (x, y, r) => {
    if (x < x0 || y < y0 || x > x1 || y > y1) return false;
    const reach = Math.ceil(r / cell) + 1;
    const ci = Math.floor((x - x0) / cell);
    const cj = Math.floor((y - y0) / cell);
    for (let j = cj - reach; j <= cj + reach; j++) {
      for (let i = ci - reach; i <= ci + reach; i++) {
        if (i < 0 || j < 0 || i >= gw || j >= gh) continue;
        for (const q of buckets.get(j * gw + i) || []) if (Math.hypot(q[0] - x, q[1] - y) < Math.min(r, q[2])) return false;
      }
    }
    return true;
  };
  const add = (x, y, r) => {
    const p = [x, y, r];
    pts.push(p);
    const kk = key(x, y);
    if (!buckets.has(kk)) buckets.set(kk, []);
    buckets.get(kk).push(p);
    return p;
  };
  const active = [];
  for (const [x, y] of seeds) {
    const r = rad(x, y);
    if (r > 0 && ok(x, y, r)) active.push(add(x, y, r));
  }
  // Startpunkte gleichmäßig über die Fläche, damit getrennte Bereiche alle erreicht werden
  const tries = Math.ceil(((x1 - x0) * (y1 - y0)) / (140 * 140));
  for (let n = 0; n < tries; n++) {
    const x = x0 + R() * (x1 - x0);
    const y = y0 + R() * (y1 - y0);
    const r = rad(x, y);
    if (r > 0 && ok(x, y, r)) active.push(add(x, y, r));
    while (active.length) {
      const idx = Math.floor(R() * active.length);
      const [ax, ay, ar] = active[idx];
      let found = false;
      for (let t = 0; t < k; t++) {
        const a = R() * 6.283;
        const d = ar * (1 + R());
        const qx = ax + Math.cos(a) * d;
        const qy = ay + Math.sin(a) * d;
        const qr = rad(qx, qy);
        if (qr > 0 && ok(qx, qy, qr)) {
          active.push(add(qx, qy, qr));
          found = true;
          break;
        }
      }
      if (!found) active.splice(idx, 1);
    }
  }
  return pts;
}

/** Glatte 1D-Rauschfunktion aus Sinuswellen mit zufälliger Phase (für Uferbreite, Waldrand …). */
export function wave(R, n = 3, base = 1) {
  const ks = Array.from({ length: n }, (_, i) => [base * (1 + i * 1.7 + R() * 0.6), R() * 6.283, 1 / (i + 1)]);
  const tot = ks.reduce((s, k) => s + k[2], 0);
  return (t) => ks.reduce((s, [f, p, a]) => s + Math.sin(t * f + p) * a, 0) / tot;
}
