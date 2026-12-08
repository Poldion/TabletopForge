// Kartenbauer, Höhlengenerator (gen/cave.js): Hilfsfunktionen ohne DOM – Prüfraster aus Pinselstrichen, Abstände,
// Zusammenhang, Wegsuche (A*), Gabriel-Graph, Mengenvereinigung und weiches Rauschen.

/** Raster über der Karte: nx × ny Zellen der Weite g (px); a = Belegung je Zelle. */
export class Grid {
  constructor(W, H, g) {
    this.g = g;
    this.W = W;
    this.H = H;
    this.nx = Math.ceil(W / g);
    this.ny = Math.ceil(H / g);
    this.a = new Uint8Array(this.nx * this.ny);
  }
  /** Zelle zu einer Kartenstelle (oder -1 außerhalb). */
  idx(x, y) {
    const i = Math.floor(x / this.g);
    const j = Math.floor(y / this.g);
    return i < 0 || j < 0 || i >= this.nx || j >= this.ny ? -1 : j * this.nx + i;
  }
  /** Mitte einer Zelle in Kartenpixeln. */
  cx(p) {
    return ((p % this.nx) + 0.5) * this.g;
  }
  cy(p) {
    return (Math.floor(p / this.nx) + 0.5) * this.g;
  }
  at(x, y) {
    const p = this.idx(x, y);
    return p < 0 ? 0 : this.a[p];
  }
  clone() {
    const c = new Grid(this.W, this.H, this.g);
    c.a.set(this.a);
    return c;
  }
  count() {
    let n = 0;
    for (let p = 0; p < this.a.length; p++) n += this.a[p] ? 1 : 0;
    return n;
  }
}

/** Abstand eines Punkts zu einer Strecke. */
export function segDist(x, y, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / L)) : 0;
  return Math.hypot(x - x1 - dx * t, y - y1 - dy * t);
}
/** Abstand zu einem Linienzug. */
export function lineDist(x, y, pts) {
  if (pts.length === 1) return Math.hypot(x - pts[0][0], y - pts[0][1]);
  let d = Infinity;
  for (let i = 1; i < pts.length; i++) d = Math.min(d, segDist(x, y, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]));
  return d;
}

/**
 * Pinselstriche ins Raster malen wie der Kartenbauer: Kapseln um die Linienzüge mit Radius r; sub-Striche löschen.
 * grow verbreitert alle Striche (negativ: schmaler). val = Wert für gemalte Zellen. Jede Teilstrecke wird nur in
 * ihrem eigenen Rahmen geprüft (lange Linienzüge bleiben billig).
 */
export function paint(grid, strokes, grow = 0, val = 1) {
  const { g, nx, ny, a } = grid;
  for (const s of strokes) {
    const r = s.r + grow;
    if (!(r > 0) || !s.pts.length) continue;
    const r2 = r * r;
    const v = s.sub ? 0 : val;
    const pts = s.pts;
    for (let k = pts.length === 1 ? 0 : 1; k < pts.length; k++) {
      const [x1, y1] = pts[k === 0 ? 0 : k - 1];
      const [x2, y2] = pts[k];
      const dx = x2 - x1;
      const dy = y2 - y1;
      const L = dx * dx + dy * dy;
      const i0 = Math.max(0, Math.floor((Math.min(x1, x2) - r) / g));
      const i1 = Math.min(nx - 1, Math.floor((Math.max(x1, x2) + r) / g));
      const j0 = Math.max(0, Math.floor((Math.min(y1, y2) - r) / g));
      const j1 = Math.min(ny - 1, Math.floor((Math.max(y1, y2) + r) / g));
      for (let j = j0; j <= j1; j++) {
        const y = (j + 0.5) * g;
        const row = j * nx;
        for (let i = i0; i <= i1; i++) {
          const x = (i + 0.5) * g;
          let t = L ? ((x - x1) * dx + (y - y1) * dy) / L : 0;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ex = x - x1 - dx * t;
          const ey = y - y1 - dy * t;
          if (ex * ex + ey * ey <= r2) a[row + i] = v;
        }
      }
    }
  }
  return grid;
}

/** Abstand (in Zellen) jeder belegten Zelle zur nächsten freien bzw. zum Rand (Fasenabstand 1 / 1,41). */
export function distField(grid, edgeFree = true) {
  const { nx, ny, a } = grid;
  const N = nx * ny;
  const D = new Float32Array(N);
  const BIG = 1e6;
  const out = edgeFree ? 0 : BIG; // Wert außerhalb der Karte
  for (let p = 0; p < N; p++) D[p] = a[p] ? BIG : 0;
  // vorwärts: links, oben, links oben, rechts oben
  for (let j = 0; j < ny; j++) {
    const row = j * nx;
    for (let i = 0; i < nx; i++) {
      const p = row + i;
      let d = D[p];
      if (!d) continue;
      const l = i > 0 ? D[p - 1] : out;
      const u = j > 0 ? D[p - nx] : out;
      const lu = i > 0 && j > 0 ? D[p - nx - 1] : out;
      const ru = i < nx - 1 && j > 0 ? D[p - nx + 1] : out;
      if (l + 1 < d) d = l + 1;
      if (u + 1 < d) d = u + 1;
      if (lu + 1.414 < d) d = lu + 1.414;
      if (ru + 1.414 < d) d = ru + 1.414;
      D[p] = d;
    }
  }
  // rückwärts: rechts, unten, rechts unten, links unten
  for (let j = ny - 1; j >= 0; j--) {
    const row = j * nx;
    for (let i = nx - 1; i >= 0; i--) {
      const p = row + i;
      let d = D[p];
      if (!d) continue;
      const r = i < nx - 1 ? D[p + 1] : out;
      const b = j < ny - 1 ? D[p + nx] : out;
      const rb = i < nx - 1 && j < ny - 1 ? D[p + nx + 1] : out;
      const lb = i > 0 && j < ny - 1 ? D[p + nx - 1] : out;
      if (r + 1 < d) d = r + 1;
      if (b + 1 < d) d = b + 1;
      if (rb + 1.414 < d) d = rb + 1.414;
      if (lb + 1.414 < d) d = lb + 1.414;
      D[p] = d;
    }
  }
  return D;
}

/** Zusammenhängende Gebiete (4er-Nachbarschaft): { lab (Kennung je Zelle, -1 = frei), sizes }. */
export function regions(grid) {
  const { nx, ny, a } = grid;
  const lab = new Int32Array(nx * ny).fill(-1);
  const sizes = [];
  const stack = [];
  for (let p0 = 0; p0 < a.length; p0++) {
    if (!a[p0] || lab[p0] >= 0) continue;
    const id = sizes.length;
    let n = 0;
    lab[p0] = id;
    stack.push(p0);
    while (stack.length) {
      const p = stack.pop();
      n++;
      const i = p % nx;
      const j = (p - i) / nx;
      if (i > 0 && a[p - 1] && lab[p - 1] < 0) (lab[p - 1] = id), stack.push(p - 1);
      if (i < nx - 1 && a[p + 1] && lab[p + 1] < 0) (lab[p + 1] = id), stack.push(p + 1);
      if (j > 0 && a[p - nx] && lab[p - nx] < 0) (lab[p - nx] = id), stack.push(p - nx);
      if (j < ny - 1 && a[p + nx] && lab[p + nx] < 0) (lab[p + nx] = id), stack.push(p + nx);
    }
    sizes.push(n);
  }
  return { lab, sizes };
}

/** Wegabstand (Zellen, 4er-Nachbarschaft) von den Startzellen aus über belegte Zellen; -1 = nicht erreichbar. */
export function bfs(grid, starts) {
  const { nx, ny, a } = grid;
  const D = new Int32Array(nx * ny).fill(-1);
  let q = [];
  for (const p of starts) if (p >= 0 && a[p] && D[p] < 0) (D[p] = 0), q.push(p);
  for (let d = 1; q.length; d++) {
    const nq = [];
    for (const p of q) {
      const i = p % nx;
      const j = (p - i) / nx;
      const nb = [i > 0 ? p - 1 : -1, i < nx - 1 ? p + 1 : -1, j > 0 ? p - nx : -1, j < ny - 1 ? p + nx : -1];
      for (const r of nb) if (r >= 0 && a[r] && D[r] < 0) (D[r] = d), nq.push(r);
    }
    q = nq;
  }
  return D;
}

/** Binärer Haufen (kleinster Schlüssel zuerst). */
class Heap {
  constructor() {
    this.k = [];
    this.v = [];
  }
  get size() {
    return this.k.length;
  }
  push(key, val) {
    const { k, v } = this;
    let i = k.length;
    k.push(key);
    v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p];
      v[i] = v[p];
      i = p;
    }
    k[i] = key;
    v[i] = val;
  }
  pop() {
    const { k, v } = this;
    const top = v[0];
    const lk = k.pop();
    const lv = v.pop();
    if (k.length) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= k.length) break;
        if (c + 1 < k.length && k[c + 1] < k[c]) c++;
        if (k[c] >= lk) break;
        k[i] = k[c];
        v[i] = v[c];
        i = c;
      }
      k[i] = lk;
      v[i] = lv;
    }
    return top;
  }
}

/**
 * Günstigster Weg (8er-Nachbarschaft) von s nach t über ein Kostenfeld cost (je Zelle ≥ minCost, Infinity = gesperrt).
 * Liefert die Zellfolge oder null.
 */
export function astar(cost, nx, ny, s, t, minCost = 1) {
  const N = nx * ny;
  const gsc = new Float64Array(N).fill(Infinity);
  const from = new Int32Array(N).fill(-1);
  const done = new Uint8Array(N);
  const tx = t % nx;
  const ty = (t - tx) / nx;
  const h = (p) => {
    const x = p % nx;
    const y = (p - x) / nx;
    return Math.hypot(x - tx, y - ty) * minCost;
  };
  const heap = new Heap();
  gsc[s] = 0;
  heap.push(h(s), s);
  const DX = [1, -1, 0, 0, 1, 1, -1, -1];
  const DY = [0, 0, 1, -1, 1, -1, 1, -1];
  while (heap.size) {
    const p = heap.pop();
    if (done[p]) continue;
    if (p === t) break;
    done[p] = 1;
    const x = p % nx;
    const y = (p - x) / nx;
    for (let k = 0; k < 8; k++) {
      const X = x + DX[k];
      const Y = y + DY[k];
      if (X < 0 || Y < 0 || X >= nx || Y >= ny) continue;
      const q = Y * nx + X;
      if (done[q] || cost[q] === Infinity) continue;
      const w = (k < 4 ? 1 : 1.4142) * (cost[p] + cost[q]) * 0.5;
      const ng = gsc[p] + w;
      if (ng < gsc[q]) {
        gsc[q] = ng;
        from[q] = p;
        heap.push(ng + h(q), q);
      }
    }
  }
  if (from[t] < 0 && s !== t) return null;
  const path = [t];
  for (let p = t; p !== s; ) {
    p = from[p];
    path.push(p);
  }
  return path.reverse();
}

/** Mengen vereinigen (für den Spannbaum und Zusammenhangsprüfungen). */
export class UF {
  constructor(n) {
    this.p = Array.from({ length: n }, (_, i) => i);
  }
  find(i) {
    while (this.p[i] !== i) i = this.p[i] = this.p[this.p[i]];
    return i;
  }
  join(i, j) {
    const a = this.find(i);
    const b = this.find(j);
    if (a === b) return false;
    this.p[a] = b;
    return true;
  }
}

/** Gabriel-Graph: Kante i–j, wenn kein anderer Punkt im Kreis über der Strecke liegt (Teilgraph der Delaunay-Triangulierung). */
export function gabriel(pts) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const mx = (pts[i].x + pts[j].x) / 2;
      const my = (pts[i].y + pts[j].y) / 2;
      const r2 = ((pts[i].x - pts[j].x) ** 2 + (pts[i].y - pts[j].y) ** 2) / 4;
      if (pts.every((q, k) => k === i || k === j || (q.x - mx) ** 2 + (q.y - my) ** 2 > r2 * 0.92)) out.push([i, j, Math.sqrt(r2) * 2]);
    }
  }
  return out;
}

/** Gitterwert 0…1 aus ganzzahligen Koordinaten und Startwert (ohne Tabelle, daher billig anzulegen). */
function hash2(ix, iy, seed) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(seed | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
/** Wertrauschen in zwei Dimensionen (0…1), weich interpoliert. */
function vnoise(seed) {
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const a = hash2(xi, yi, seed);
    const b = hash2(xi + 1, yi, seed);
    const c = hash2(xi, yi + 1, seed);
    const d = hash2(xi + 1, yi + 1, seed);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
/** Weiches Rauschen in einer Dimension (0…1), Wellenlänge wl. */
export function noise1(seed, wl) {
  const n = vnoise(seed);
  return (t) => n(t / wl, 7.3);
}
/** Weiches Rauschen in zwei Dimensionen aus mehreren Lagen (etwa −1…1), Wellenlänge wl der gröbsten Lage. */
export function fbm(seed, wl, oct = 3) {
  const n = vnoise(seed);
  return (x, y) => {
    let s = 0;
    let amp = 1;
    let tot = 0;
    let f = 1 / wl;
    for (let o = 0; o < oct; o++) {
      s += amp * (n(x * f + o * 31.7, y * f - o * 17.3) - 0.5);
      tot += amp;
      amp *= 0.5;
      f *= 2.03;
    }
    return (s / tot) * 2.4;
  };
}

/**
 * Belegte Zellen eines Rasters als Pinselstriche (Zeilenläufe): so lässt sich jede Fläche als Strich abgeben,
 * auch mit Löchern. r = Strichradius (etwas mehr als die halbe Zellweite, damit die Zeilen verschmelzen).
 */
export function maskStrokes(grid, r = grid.g * 0.78, extra = {}) {
  const { g, nx, ny, a } = grid;
  const out = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; ) {
      if (!a[j * nx + i]) {
        i++;
        continue;
      }
      let k = i;
      while (k + 1 < nx && a[j * nx + k + 1]) k++;
      const y = Math.round((j + 0.5) * g);
      const x0 = Math.round((i + 0.5) * g);
      const x1 = Math.round((k + 0.5) * g);
      out.push({ k: 'brush', r: Math.round(r), pts: k > i ? [[x0, y], [x1, y]] : [[x0, y]], ...extra });
      i = k + 1;
    }
  }
  return out;
}
