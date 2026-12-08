// Kartenbauer, Generator „ruin“: Hilfen – Belegung (was steht wo), Rauschen, Poisson-Streuung, Wegeführung.
import { CELL, valueNoise } from '../mb-geom.js';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

/** Abstand eines Punkts zur Strecke. */
export function segDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const u = clamp(((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(x1 + dx * u - px, y1 + dy * u - py);
}

/** Abstand zum Linienzug. */
export function lineDist(pts, x, y) {
  let d = Infinity;
  for (let i = 1; i < pts.length; i++) d = Math.min(d, segDist(x, y, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]));
  if (pts.length === 1) d = Math.hypot(pts[0][0] - x, pts[0][1] - y);
  return d;
}

/** Glattes Rauschen 0 … 1 mit Wellenlänge lam (px). */
export function noiseField(seed, lam) {
  const n = valueNoise(seed >>> 0);
  return (x, y) => n(x / lam + 17.3, y / lam + 41.7);
}

/**
 * Belegung der Karte: gedrehte Rechtecke (Mauern, Gegenstände) in einem groben Eimerraster. hit(x, y, r) sagt, ob ein
 * Kreis etwas Festes berührt; kind trennt harte Hindernisse (Mauer, Säule) von weichem Kram (Schutt, Busch).
 */
export class Occ {
  constructor(W, H) {
    this.W = W;
    this.H = H;
    this.B = 140;
    this.nx = Math.ceil(W / this.B) + 2;
    this.ny = Math.ceil(H / this.B) + 2;
    this.cells = new Map();
    this.items = [];
  }
  add(x, y, w, h, rot = 0, kind = 'hard', tag = '') {
    const a = (rot * Math.PI) / 180;
    const it = { x, y, hw: w / 2, hh: h / 2, c: Math.cos(a), s: Math.sin(a), kind, tag };
    const R = Math.hypot(w, h) / 2;
    const i0 = Math.floor((x - R) / this.B);
    const i1 = Math.floor((x + R) / this.B);
    const j0 = Math.floor((y - R) / this.B);
    const j1 = Math.floor((y + R) / this.B);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const k = j * 10007 + i;
        if (!this.cells.has(k)) this.cells.set(k, []);
        this.cells.get(k).push(it);
      }
    }
    this.items.push(it);
    return it;
  }
  /** Abstand vom Punkt zum Rechteck (0 innen). */
  static d(it, x, y) {
    const dx = x - it.x;
    const dy = y - it.y;
    const lx = Math.abs(dx * it.c + dy * it.s) - it.hw;
    const ly = Math.abs(-dx * it.s + dy * it.c) - it.hh;
    return Math.hypot(Math.max(lx, 0), Math.max(ly, 0));
  }
  near(x, y, r) {
    const out = new Set();
    const i0 = Math.floor((x - r) / this.B);
    const i1 = Math.floor((x + r) / this.B);
    const j0 = Math.floor((y - r) / this.B);
    const j1 = Math.floor((y + r) / this.B);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const it of this.cells.get(j * 10007 + i) || []) out.add(it);
    return out;
  }
  /** Berührt ein Kreis (x, y, r) etwas der Arten kinds? */
  hit(x, y, r, kinds = null) {
    for (const it of this.near(x, y, r + 200)) {
      if (kinds && !kinds.includes(it.kind)) continue;
      if (Occ.d(it, x, y) < r) return true;
    }
    return false;
  }
  /** Kleinster Abstand zu etwas der Arten kinds (höchstens max). */
  gap(x, y, max, kinds = null) {
    let d = max;
    for (const it of this.near(x, y, max + 200)) {
      if (kinds && !kinds.includes(it.kind)) continue;
      d = Math.min(d, Occ.d(it, x, y));
    }
    return d;
  }
}

/** Poisson-Scheibe: Punkte im Rechteck mit Mindestabstand r, die ok(x, y) erfüllen. */
export function poisson(R, x0, y0, w, h, r, ok, max = 400) {
  const pts = [];
  const tries = Math.max(30, Math.round((w * h) / (r * r)) * 6);
  for (let t = 0; t < tries && pts.length < max; t++) {
    const x = x0 + R() * w;
    const y = y0 + R() * h;
    if (!ok(x, y)) continue;
    if (pts.some((p) => Math.hypot(p[0] - x, p[1] - y) < r)) continue;
    pts.push([x, y]);
  }
  return pts;
}

/**
 * Weg mit Biegungen: von a nach b, quer ausgelenkt (Biegung alle 8–15 Felder), an beiden Enden ohne Auslenkung.
 * avoid(x, y) → Strafe (> 0 meidet die Stelle); der Weg weicht seitlich aus.
 */
export function meanderPath(R, a, b, { amp = 1.4 * CELL, avoid = null } = {}) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(2, Math.round(L / 35));
  const ux = (b[0] - a[0]) / (L || 1);
  const uy = (b[1] - a[1]) / (L || 1);
  const nx = -uy;
  const ny = ux;
  const l1 = (8 + R() * 7) * CELL;
  const p1 = R() * 6.283;
  const l2 = (4 + R() * 3) * CELL;
  const p2 = R() * 6.283;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * L;
    const ends = Math.min(1, t / (2.5 * CELL), (L - t) / (2.5 * CELL));
    let off = (amp * Math.sin((6.283 * t) / l1 + p1) + amp * 0.3 * Math.sin((6.283 * t) / l2 + p2)) * ends;
    let x = a[0] + ux * t + nx * off;
    let y = a[1] + uy * t + ny * off;
    if (avoid && ends > 0.3) {
      // seitlich ausweichen, wo etwas im Weg steht
      for (let k = 0; k < 6 && avoid(x, y) > 0; k++) {
        const s = k % 2 ? -1 : 1;
        off += s * (k + 1) * 0.5 * CELL;
        x = a[0] + ux * t + nx * off;
        y = a[1] + uy * t + ny * off;
      }
    }
    pts.push([Math.round(x), Math.round(y)]);
  }
  return pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1);
}

/** Linienzug glätten (Chaikin, offen). */
export function smoothLine(pts, iter = 2) {
  let p = pts;
  for (let k = 0; k < iter; k++) {
    if (p.length < 3) return p;
    const out = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const [x1, y1] = p[i];
      const [x2, y2] = p[i + 1];
      out.push([x1 * 0.75 + x2 * 0.25, y1 * 0.75 + y2 * 0.25], [x1 * 0.25 + x2 * 0.75, y1 * 0.25 + y2 * 0.75]);
    }
    out.push(p[p.length - 1]);
    p = out;
  }
  return p.map(([x, y]) => [Math.round(x), Math.round(y)]);
}
