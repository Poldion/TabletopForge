// Regionalkarte (gen/region.js): kleine Werkzeuge ohne DOM – Rauschen, Halde, Linien, Punktmengen. Läuft auch in
// den Tests unter Node.
import { valueNoise, mulberry } from '../mb-geom.js';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** Weicher Übergang von 0 (x ≤ a) nach 1 (x ≥ b). */
export const sstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const R0 = (p) => [Math.round(p[0]), Math.round(p[1])];
export const R1 = (p) => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10];

// Wenige feste Rauschtafeln für alles: neue Felder entstehen durch Verschieben (das Anlegen einer Tafel kostet Zeit)
const BANK = [];
const bank = (i) => (BANK[i] ||= valueNoise((0x9e3779b1 * (i + 3)) >>> 0));
const offsets = (seed, n) => {
  const r = mulberry(seed >>> 0);
  return Array.from({ length: n }, () => [r() * 256, r() * 256, Math.floor(r() * 8)]);
};

/** Fraktales Rauschen (Summe von Wertrauschen-Oktaven), Werte etwa −1…1; Koordinaten in Wellenlängen der Grundoktave. */
export function fbm(seed, oct = 5, gain = 0.5, lac = 2.03) {
  const o = offsets(seed, oct);
  const ns = o.map((q) => bank(q[2]));
  let tot = 0;
  for (let i = 0, a = 1; i < oct; i++, a *= gain) tot += a;
  return (x, y) => {
    let s = 0;
    let a = 1;
    let f = 1;
    for (let i = 0; i < oct; i++) {
      s += a * (ns[i](x * f + o[i][0], y * f + o[i][1]) * 2 - 1);
      a *= gain;
      f *= lac;
    }
    return s / tot;
  };
}
/** Grat-Rauschen: scharfe Kämme (1 auf dem Grat, 0 in den Tälern). */
export function ridged(seed, oct = 4) {
  const o = offsets(seed, oct);
  const ns = o.map((q) => bank(q[2]));
  let tot = 0;
  for (let i = 0, a = 1; i < oct; i++, a *= 0.5) tot += a;
  return (x, y) => {
    let s = 0;
    let a = 1;
    let f = 1;
    let w = 1;
    for (let i = 0; i < oct; i++) {
      let v = 1 - Math.abs(ns[i](x * f + o[i][0], y * f + o[i][1]) * 2 - 1);
      v *= v * w;
      w = clamp(v * 1.6, 0, 1);
      s += a * v;
      a *= 0.5;
      f *= 2.1;
    }
    return s / tot;
  };
}

/** Binäre Halde (kleinster Schlüssel zuerst) mit ganzzahligen Werten. */
export class Heap {
  constructor(cap = 1024) {
    this.k = new Float64Array(cap);
    this.v = new Int32Array(cap);
    this.n = 0;
  }
  push(key, val) {
    if (this.n >= this.k.length) {
      const k = new Float64Array(this.k.length * 2);
      const v = new Int32Array(this.v.length * 2);
      k.set(this.k);
      v.set(this.v);
      this.k = k;
      this.v = v;
    }
    let i = this.n++;
    const K = this.k;
    const V = this.v;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (K[p] <= key) break;
      K[i] = K[p];
      V[i] = V[p];
      i = p;
    }
    K[i] = key;
    V[i] = val;
  }
  /** Schlüssel des obersten Eintrags. */
  top() {
    return this.k[0];
  }
  pop() {
    const K = this.k;
    const V = this.v;
    const out = V[0];
    const n = --this.n;
    if (n > 0) {
      const key = K[n];
      const val = V[n];
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && K[c + 1] < K[c]) c++;
        if (K[c] >= key) break;
        K[i] = K[c];
        V[i] = V[c];
        i = c;
      }
      K[i] = key;
      V[i] = val;
    }
    return out;
  }
}

/** Abstand eines Punkts zu einem Linienzug: { d, i (Segment), t, p }. */
export function nearOnLine(pts, q) {
  let best = { d: Infinity, i: 0, t: 0, p: pts[0] };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L2 = dx * dx + dy * dy || 1;
    const t = clamp(((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2, 0, 1);
    const px = a[0] + dx * t;
    const py = a[1] + dy * t;
    const d = Math.hypot(q[0] - px, q[1] - py);
    if (d < best.d) best = { d, i: i - 1, t, p: [px, py] };
  }
  if (pts.length === 1) best.d = dist(pts[0], q);
  return best;
}
/** Länge eines Linienzugs. */
export const lineLen = (pts) => pts.slice(1).reduce((s, p, i) => s + dist(p, pts[i]), 0);
/** Schnittpunkt zweier Strecken oder null. */
export function segCross(a, b, c, d) {
  const rx = b[0] - a[0];
  const ry = b[1] - a[1];
  const sx = d[0] - c[0];
  const sy = d[1] - c[1];
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const u = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den;
  const v = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den;
  return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? { p: [a[0] + rx * u, a[1] + ry * u], u, v } : null;
}

/** Gabriel-Graph einer Punktmenge: Kanten [i, j], wenn kein anderer Punkt im Kreis über ij liegt. */
export function gabriel(pts) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const mx = (pts[i][0] + pts[j][0]) / 2;
      const my = (pts[i][1] + pts[j][1]) / 2;
      const r2 = ((pts[i][0] - pts[j][0]) ** 2 + (pts[i][1] - pts[j][1]) ** 2) / 4;
      let ok = true;
      for (let k = 0; k < pts.length && ok; k++) if (k !== i && k !== j && (pts[k][0] - mx) ** 2 + (pts[k][1] - my) ** 2 < r2) ok = false;
      if (ok) out.push([i, j]);
    }
  }
  return out;
}

/** Reihenfolge 0…n−1 zufällig gemischt (Fisher–Yates, mit der Zufallsquelle P). */
export function shuffle(P, arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = P.int(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Vieleck: Schwerpunkt der Eckpunkte. */
export const centroid = (pts) => pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);

/** Hauptachse einer Punktwolke (Winkel in Bogenmaß) und Ausdehnung längs/quer. */
export function principal(pts) {
  const [cx, cy] = centroid(pts);
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const [x, y] of pts) {
    sxx += (x - cx) ** 2;
    syy += (y - cy) ** 2;
    sxy += (x - cx) * (y - cy);
  }
  const a = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  let lo = Infinity;
  let hi = -Infinity;
  let lo2 = Infinity;
  let hi2 = -Infinity;
  for (const [x, y] of pts) {
    const u = (x - cx) * Math.cos(a) + (y - cy) * Math.sin(a);
    const v = -(x - cx) * Math.sin(a) + (y - cy) * Math.cos(a);
    lo = Math.min(lo, u);
    hi = Math.max(hi, u);
    lo2 = Math.min(lo2, v);
    hi2 = Math.max(hi2, v);
  }
  return { a, c: [cx, cy], len: hi - lo, wid: hi2 - lo2 };
}

/**
 * Feines Belegungsraster (s px je Zelle) mit Bits je Art – zum Freihalten beim Setzen von Symbolen: Wasser, Flüsse,
 * Straßen, Orte, Gebirge, Wald, Felder.
 */
export class Mask {
  constructor(W, H, s = 10) {
    this.s = s;
    this.w = Math.ceil(W / s);
    this.h = Math.ceil(H / s);
    this.a = new Uint8Array(this.w * this.h);
  }
  disc(x, y, r, bit) {
    const s = this.s;
    const i0 = Math.max(0, Math.floor((x - r) / s));
    const i1 = Math.min(this.w - 1, Math.floor((x + r) / s));
    const j0 = Math.max(0, Math.floor((y - r) / s));
    const j1 = Math.min(this.h - 1, Math.floor((y + r) / s));
    const r2 = (r + s * 0.5) ** 2;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (((i + 0.5) * s - x) ** 2 + ((j + 0.5) * s - y) ** 2 <= r2) this.a[j * this.w + i] |= bit;
  }
  /** Ellipse (Rahmen rx × ry) um (x, y). */
  ellipse(x, y, rx, ry, bit) {
    const s = this.s;
    const i0 = Math.max(0, Math.floor((x - rx) / s));
    const i1 = Math.min(this.w - 1, Math.floor((x + rx) / s));
    const j0 = Math.max(0, Math.floor((y - ry) / s));
    const j1 = Math.min(this.h - 1, Math.floor((y + ry) / s));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if ((((i + 0.5) * s - x) / rx) ** 2 + (((j + 0.5) * s - y) / ry) ** 2 <= 1) this.a[j * this.w + i] |= bit;
  }
  line(pts, r, bit) {
    for (let k = 0; k < pts.length; k++) {
      if (!k) {
        this.disc(pts[0][0], pts[0][1], r, bit);
        continue;
      }
      const a = pts[k - 1];
      const b = pts[k];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const m = Math.max(1, Math.ceil(L / (this.s * 0.7)));
      for (let q = 1; q <= m; q++) this.disc(a[0] + ((b[0] - a[0]) * q) / m, a[1] + ((b[1] - a[1]) * q) / m, r, bit);
    }
  }
  /** Vieleck füllen (gerade/ungerade), on = false löscht das Bit wieder. */
  poly(pts, bit, on = true) {
    const s = this.s;
    const n = pts.length;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const p of pts) (y0 = Math.min(y0, p[1])), (y1 = Math.max(y1, p[1]));
    const xs = [];
    for (let j = Math.max(0, Math.floor(y0 / s)); j <= Math.min(this.h - 1, Math.floor(y1 / s)); j++) {
      const y = (j + 0.5) * s;
      xs.length = 0;
      for (let k = 0; k < n; k++) {
        const a = pts[k];
        const b = pts[(k + 1) % n];
        if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil(xs[k] / s - 0.5));
        const i1 = Math.min(this.w - 1, Math.floor(xs[k + 1] / s - 0.5));
        for (let i = i0; i <= i1; i++) {
          if (on) this.a[j * this.w + i] |= bit;
          else this.a[j * this.w + i] &= ~bit;
        }
      }
    }
  }
  at(x, y) {
    const i = Math.floor(x / this.s);
    const j = Math.floor(y / this.s);
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? 0 : this.a[j * this.w + i];
  }
  /** Liegt in der Ellipse etwas mit einem der Bits? */
  any(x, y, rx, ry, bits) {
    const s = this.s;
    const i0 = Math.max(0, Math.floor((x - rx) / s));
    const i1 = Math.min(this.w - 1, Math.floor((x + rx) / s));
    const j0 = Math.max(0, Math.floor((y - ry) / s));
    const j1 = Math.min(this.h - 1, Math.floor((y + ry) / s));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        if (!(this.a[j * this.w + i] & bits)) continue;
        if ((((i + 0.5) * s - x) / (rx + s * 0.5)) ** 2 + (((j + 0.5) * s - y) / (ry + s * 0.5)) ** 2 <= 1) return true;
      }
    }
    return false;
  }
}

/** Zeichengrößen der Regionalsymbole (px bei s = 1) – gemeinsam für Generator und Zeichnungen (assets-region.js). */
export const RG_SIZE = {
  rgMountain: [124, 94], rgPeak: [160, 124], rgVolcano: [124, 100], rgHill: [86, 38],
  rgWood: [116, 82], rgPines: [108, 86], rgDeadWood: [80, 56], rgMarsh: [48, 26], rgDunes: [74, 32], rgTundra: [46, 22],
  rgCity: [96, 78], rgTown: [64, 56], rgMarket: [46, 40], rgVillage: [34, 30], rgHamlet: [22, 20],
  rgCastle: [48, 46], rgMonastery: [44, 38], rgTower: [30, 46], rgRuin: [42, 34], rgCave: [38, 30], rgLair: [42, 34],
  rgShrine: [30, 32], rgStones: [40, 26], rgMine: [36, 30], rgCamp: [40, 28], rgInn: [34, 30], rgBattle: [36, 36],
  rgBridge: [42, 18], rgFord: [32, 16], rgPass: [36, 24], rgShip: [86, 74], rgSeaMonster: [146, 74],
  rgCompass: [260, 260], rgScale: [860, 100], rgCartouche: [780, 230],
  rgTree: [34, 46], rgElfCity: [150, 120], rgDwarfHold: [150, 120], rgOrcCamp: [110, 80], rgCrater: [80, 56], rgWreck: [90, 60], rgDragon: [140, 110], rgBanner: [880, 110], rgMill: [40, 50], rgElfHome: [70, 60], rgFog: [1000, 260],
  rgFir: [34, 46], rgTreeDead: [34, 46], rgTreeSnow: [34, 46], rgField: [44, 30], rgCliff: [150, 64],
};

/**
 * Nebelband (rgFog): Unterkante als Anteil der Höhe an der Stelle t (0 links … 1 rechts) – drei große, weiche Bögen;
 * ungerade Spielart läuft nach links tiefer hinab.
 */
export function fogEdge(v, t) {
  const base = v % 2 ? 0.78 + (0.42 - 0.78) * t : 0.6;
  return base + 0.06 * Math.sin(t * Math.PI * 3 + (v % 4) * 0.7);
}

/**
 * Nebelband in die Zeichenreihenfolge einordnen: Was im dichten oberen Teil steht (und Gebirge, Höhlen, Drachen im
 * Nebelbereich), kommt über den Nebel; alles andere darunter und schimmert durch. Liefert die neue Liste.
 */
export function layerFog(objects, fog) {
  const [w0, h0] = RG_SIZE.rgFog;
  const s = fog.s || 1;
  const top = fog.y - (h0 * s) / 2;
  const left = fog.x - (w0 * s) / 2;
  const above = [];
  const under = [];
  for (const o of objects) {
    const e = h0 * s * fogEdge(fog.v || 0, clamp((o.x - left) / (w0 * s), 0, 1));
    const b = o.y + ((RG_SIZE[o.t] || [40, 40])[1] * (o.s || 1)) / 2 - top;
    const relief = o.t === 'rgMountain' || o.t === 'rgPeak' || o.t === 'rgDragon' || o.t === 'rgCave';
    (b < e * 0.45 || (relief && b < e * 1.15) ? above : under).push(o);
  }
  return [...under, fog, ...above];
}
