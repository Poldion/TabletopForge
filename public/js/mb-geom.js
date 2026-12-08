// Kartenbauer: Zufall, Rauschen und Geometrie – ohne DOM, damit es sich ohne Browser testen lässt.

/** Pixel je Feld im Kartenbauer: alle Maße der Szene beziehen sich darauf. */
export const CELL = 70;

/** Leere Szene: Größe in Feldern, Umgebung, Startwert für alles Zufällige (Wiese, Streuung). */
export function newScene(cols = 30, rows = 20, biome = 'meadow') {
  return { v: 1, cols, rows, biome, seed: Math.floor(Math.random() * 1e9), water: [], paths: [], roads: [], dirt: [], grounds: [], high: [], cave: [], fields: [], rooms: [], walls: [], openings: [], objects: [], fills: [], labels: [] };
}

export function mulberry(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Zufallsquelle mit festem Startwert: gleiche Szene ergibt immer dasselbe Bild. */
export function rng(seed) {
  const R = mulberry(seed);
  return {
    R,
    rnd: (a, b) => a + R() * (b - a),
    pick: (arr) => arr[Math.floor(R() * arr.length)],
    int: (n) => Math.floor(R() * n),
  };
}

/** Zeichenketten (IDs) in einen Startwert für die Zufallsquelle umrechnen. */
export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function valueNoise(seed) {
  const r = mulberry(seed);
  const g = new Float32Array(65536);
  for (let i = 0; i < 65536; i++) g[i] = r();
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const x0 = xi & 255;
    const x1 = (xi + 1) & 255;
    const y0 = (yi & 255) << 8;
    const y1 = ((yi + 1) & 255) << 8;
    const a = g[y0 + x0];
    const b = g[y0 + x1];
    const c = g[y1 + x0];
    return a + (b - a) * u + (c - a) * v + (a - b - c + g[y1 + x1]) * u * v;
  };
}

/**
 * Kachelbares Rauschfeld (size × size, Werte 0…255): wiederholt sich nahtlos, deshalb ohne Nähte auf beliebig
 * große Karten anwendbar. cells = Gitterzellen der gröbsten Oktave je Kachel.
 */
export function tileField(seed, size, cells, oct) {
  const r = mulberry(seed);
  const acc = new Float32Array(size * size);
  let amp = 0.5;
  let total = 0;
  for (let o = 0, n = cells; o < oct; o++, n *= 2, amp *= 0.5) {
    const g = new Float32Array(n * n);
    for (let i = 0; i < g.length; i++) g[i] = r();
    const k = n / size;
    for (let y = 0, p = 0; y < size; y++) {
      const fy0 = y * k;
      const yi = Math.floor(fy0);
      const fy = fy0 - yi;
      const v = fy * fy * (3 - 2 * fy);
      const r0 = (yi % n) * n;
      const r1 = ((yi + 1) % n) * n;
      for (let x = 0; x < size; x++, p++) {
        const fx0 = x * k;
        const xi = Math.floor(fx0);
        const fx = fx0 - xi;
        const u = fx * fx * (3 - 2 * fx);
        const x0 = xi % n;
        const x1 = (xi + 1) % n;
        const a = g[r0 + x0];
        const b = g[r0 + x1];
        const c = g[r1 + x0];
        acc[p] += amp * (a + (b - a) * u + (c - a) * v + (a - b - c + g[r1 + x1]) * u * v);
      }
    }
    total += amp;
  }
  const out = new Uint8Array(size * size);
  for (let p = 0; p < out.length; p++) {
    const v = (acc[p] / total - 0.5) * 1.7 + 0.5;
    out[p] = v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255);
  }
  return out;
}

/** Mehrfacher Kastenfilter (nähert eine Gauß-Unschärfe an) auf einem Feld gw × gh. */
export function boxBlur(F, gw, gh, r, passes = 2) {
  const tmp = new Float32Array(F.length);
  const n = 2 * r + 1;
  for (let pass = 0; pass < passes; pass++) {
    for (let y = 0; y < gh; y++) {
      const row = y * gw;
      let s = 0;
      for (let x = -r; x <= r; x++) s += F[row + Math.min(gw - 1, Math.max(0, x))];
      for (let x = 0; x < gw; x++) {
        tmp[row + x] = s / n;
        s += F[row + Math.min(gw - 1, x + r + 1)] - F[row + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < gw; x++) {
      let s = 0;
      for (let y = -r; y <= r; y++) s += tmp[Math.min(gh - 1, Math.max(0, y)) * gw + x];
      for (let y = 0; y < gh; y++) {
        F[y * gw + x] = s / n;
        s += tmp[Math.min(gh - 1, y + r + 1) * gw + x] - tmp[Math.max(0, y - r) * gw + x];
      }
    }
  }
  return F;
}

/**
 * Abstand jeder „inneren“ Zelle (inside[p] ≠ 0) zur nächsten äußeren, in Zellen (Chamfer 3-4). Der Rand des Felds
 * zählt nicht als außen.
 */
export function chamfer(inside, gw, gh) {
  const D = new Float32Array(gw * gh);
  const BIG = 1e6;
  for (let p = 0; p < D.length; p++) D[p] = inside[p] ? BIG : 0;
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const p = y * gw + x;
      let d = D[p];
      if (!d) continue;
      if (x > 0) d = Math.min(d, D[p - 1] + 1);
      if (y > 0) {
        d = Math.min(d, D[p - gw] + 1);
        if (x > 0) d = Math.min(d, D[p - gw - 1] + 1.4142);
        if (x < gw - 1) d = Math.min(d, D[p - gw + 1] + 1.4142);
      }
      D[p] = d;
    }
  }
  for (let y = gh - 1; y >= 0; y--) {
    for (let x = gw - 1; x >= 0; x--) {
      const p = y * gw + x;
      let d = D[p];
      if (!d) continue;
      if (x < gw - 1) d = Math.min(d, D[p + 1] + 1);
      if (y < gh - 1) {
        d = Math.min(d, D[p + gw] + 1);
        if (x < gw - 1) d = Math.min(d, D[p + gw + 1] + 1.4142);
        if (x > 0) d = Math.min(d, D[p + gw - 1] + 1.4142);
      }
      D[p] = d;
    }
  }
  return D;
}

/**
 * Höhenlinien eines Felds bei thr als geschlossene Linienzüge (Gitterkoordinaten, linear interpoliert).
 * Der äußerste Ring des Felds muss unter thr liegen, sonst bleiben Linien offen.
 */
export function marchingSquares(F, gw, gh, thr = 0.5) {
  const n = gw * gh * 2;
  const a0 = new Int32Array(n).fill(-1);
  const a1 = new Int32Array(n).fill(-1);
  const px = new Float32Array(n);
  const py = new Float32Array(n);
  const link = (a, b) => {
    if (a0[a] < 0) a0[a] = b;
    else a1[a] = b;
    if (a0[b] < 0) a0[b] = a;
    else a1[b] = a;
  };
  const H = (i, j) => {
    const id = 2 * (j * gw + i);
    const v0 = F[j * gw + i];
    const v1 = F[j * gw + i + 1];
    px[id] = i + (thr - v0) / (v1 - v0);
    py[id] = j;
    return id;
  };
  const V = (i, j) => {
    const id = 2 * (j * gw + i) + 1;
    const v0 = F[j * gw + i];
    const v1 = F[(j + 1) * gw + i];
    px[id] = i;
    py[id] = j + (thr - v0) / (v1 - v0);
    return id;
  };
  for (let j = 0; j < gh - 1; j++) {
    for (let i = 0; i < gw - 1; i++) {
      const tl = F[j * gw + i] >= thr;
      const tr = F[j * gw + i + 1] >= thr;
      const br = F[(j + 1) * gw + i + 1] >= thr;
      const bl = F[(j + 1) * gw + i] >= thr;
      const c = (tl ? 8 : 0) | (tr ? 4 : 0) | (br ? 2 : 0) | (bl ? 1 : 0);
      if (c === 0 || c === 15) continue;
      const T = () => H(i, j);
      const B = () => H(i, j + 1);
      const L = () => V(i, j);
      const Rr = () => V(i + 1, j);
      const mid = () => (F[j * gw + i] + F[j * gw + i + 1] + F[(j + 1) * gw + i + 1] + F[(j + 1) * gw + i]) / 4 >= thr;
      switch (c) {
        case 1: case 14: link(L(), B()); break;
        case 2: case 13: link(B(), Rr()); break;
        case 3: case 12: link(L(), Rr()); break;
        case 4: case 11: link(T(), Rr()); break;
        case 6: case 9: link(T(), B()); break;
        case 7: case 8: link(T(), L()); break;
        case 5:
          if (mid()) (link(T(), L()), link(B(), Rr()));
          else (link(T(), Rr()), link(L(), B()));
          break;
        case 10:
          if (mid()) (link(T(), Rr()), link(L(), B()));
          else (link(T(), L()), link(B(), Rr()));
          break;
      }
    }
  }
  const seen = new Uint8Array(n);
  const loops = [];
  for (let s = 0; s < n; s++) {
    if (a0[s] < 0 || seen[s]) continue;
    const loop = [];
    let prev = -1;
    let cur = s;
    for (let guard = 0; guard < n; guard++) {
      seen[cur] = 1;
      loop.push([px[cur], py[cur]]);
      const next = a0[cur] !== prev ? a0[cur] : a1[cur];
      prev = cur;
      cur = next;
      if (cur < 0 || cur === s) break;
    }
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

/** Ecken abrunden (Chaikin). */
export function chaikin(pts, closed = true, iter = 2) {
  let p = pts;
  for (let k = 0; k < iter; k++) {
    const q = [];
    const n = p.length;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = p[i];
      const b = p[(i + 1) % n];
      q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    if (!closed) (q.unshift(p[0]), q.push(p[n - 1]));
    p = q;
  }
  return p;
}

/** Linienzug in gleichmäßigen Abständen neu abtasten. */
export function resample(pts, step, closed = false) {
  const src = closed ? [...pts, pts[0]] : pts;
  const out = [];
  let carry = 0;
  for (let i = 0; i < src.length - 1; i++) {
    const [x0, y0] = src[i];
    const [x1, y1] = src[i + 1];
    const L = Math.hypot(x1 - x0, y1 - y0);
    if (L < 1e-9) continue;
    let t = carry;
    for (; t < L; t += step) out.push([x0 + ((x1 - x0) * t) / L, y0 + ((y1 - y0) * t) / L]);
    carry = t - L;
  }
  if (!closed && src.length) out.push(src[src.length - 1]);
  return out;
}

/** Einheitsnormalen je Punkt (aus den Nachbarn gemittelt); zeigen bei Umlauf im Uhrzeigersinn (Bildschirm) nach außen. */
export function normals(pts, closed = true) {
  const n = pts.length;
  return pts.map((p, i) => {
    const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L = Math.hypot(dx, dy) || 1;
    return [dy / L, -dx / L];
  });
}

/** Vorzeichenbehaftete Fläche (Bildschirmkoordinaten: positiv = im Uhrzeigersinn). */
export function polyArea(pts) {
  let s = 0;
  for (let i = 0, n = pts.length; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

/** Kurve durch Stützpunkte (Catmull-Rom) als dichte Punktfolge. */
export function spline(pts, seg = 12, closed = false) {
  const n = pts.length;
  if (n < 3) return pts.slice();
  const out = [];
  const P = (i) => (closed ? pts[((i % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  for (let i = 0, m = closed ? n : n - 1; i < m; i++) {
    const p0 = P(i - 1);
    const p1 = P(i);
    const p2 = P(i + 1);
    const p3 = P(i + 2);
    for (let k = 0; k < seg; k++) {
      const t = k / seg;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}

/** Freihand-Linie ausdünnen: Punkte, die näher als minDist am Vorgänger liegen, entfallen. */
export function thin(pts, minDist) {
  const out = [];
  for (const p of pts) {
    const q = out[out.length - 1];
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) >= minDist) out.push([Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]);
  }
  const last = pts[pts.length - 1];
  if (out.length && last && out[out.length - 1] !== last && Math.hypot(last[0] - out[out.length - 1][0], last[1] - out[out.length - 1][1]) > 1) out.push([Math.round(last[0] * 10) / 10, Math.round(last[1] * 10) / 10]);
  return out;
}

// --- Gebäude ----------------------------------------------------------------------------------------------------------

const inRect = (r, x, y, m = 0) => x > r.x + m && x < r.x + r.w - m && y > r.y + m && y < r.y + r.h - m;
const inCircle = (c, x, y, m = 0) => Math.hypot(x - c.cx, y - c.cy) < c.r - m;
/** Liegt (x, y) im Raum? m > 0 schrumpft den Raum um m, m < 0 vergrößert ihn. Räume: Rechteck, Kreis, Schiffsrumpf. */
export const inRoom = (r, x, y, m = 0) => (r.k === 'circle' ? inCircle(r, x, y, m) : r.k === 'hull' ? inHull(r, x, y, m) : inRect(r, x, y, m));
/** Rahmen eines Raums [x, y, w, h]. */
export const roomBox = (r) => (r.k === 'circle' ? [r.cx - r.r, r.cy - r.r, 2 * r.r, 2 * r.r] : r.k === 'hull' ? hullGeom(r).box : [r.x, r.y, r.w, r.h]);
/** Mitte eines Raums [x, y] (beim Rumpf: Mitte des Decks auf der Mittellinie). */
export const roomMid = (r) => (r.k === 'circle' ? [r.cx, r.cy] : r.k === 'hull' ? hullGeom(r).mid : [r.x + r.w / 2, r.y + r.h / 2]);
/** Raum verschieben (alle Formen). */
export function moveRoom(r, dx, dy) {
  if (r.k === 'circle') Object.assign(r, { cx: r.cx + dx, cy: r.cy + dy });
  else Object.assign(r, { x: r.x + dx, y: r.y + dy });
}
/** Umriss eines Raums als Form ({ k: 'ellipse' | 'rect' | 'poly' }) – zum Zeichnen von Auswahl und Vorschau. */
export const roomShape = (r) => (r.k === 'circle' ? { k: 'ellipse', cx: r.cx, cy: r.cy, rx: r.r, ry: r.r } : r.k === 'hull' ? { k: 'poly', pts: hullGeom(r).poly } : { k: 'rect', x: r.x, y: r.y, w: r.w, h: r.h });
/** Ist der Raum an der Stelle überdacht (für „nur innen dunkel“)? Brüstungen, offene Räume, Ruinen und offene Decks nicht. */
export const roomRoofed = (r, x, y) => (r.k === 'hull' ? hullCovered(r, x, y) : !r.open && !r.ruin && r.wall !== 'rail');
/** Oberster Raum an einer Stelle (später gezeichnete liegen oben) oder null. */
export function roomAt(rooms, x, y) {
  for (let i = rooms.length - 1; i >= 0; i--) if (inRoom(rooms[i], x, y)) return rooms[i];
  return null;
}

/** Zieht von [0, len] die Abschnitte cuts = [[a, b], …] ab und liefert die verbleibenden Stücke. */
export function cutSpans(len, cuts, min = 2) {
  let keep = [[0, len]];
  for (const [a, b] of cuts) {
    const next = [];
    for (const [s, e] of keep) {
      if (b <= s || a >= e) next.push([s, e]);
      else {
        if (a - s > min) next.push([s, a]);
        if (e - b > min) next.push([b, e]);
      }
    }
    keep = next;
  }
  return keep.filter(([s, e]) => e - s > min);
}

/**
 * Außenwände eines Gebäudes aus seinen Räumen: Rechtecke und Kreise verschmelzen, die Wand läuft nur um den äußeren
 * Umriss. Offene Räume (Veranda, Steg) bekommen keine Wand. Räume mit Brüstung (wall: 'rail', z. B. Balkon,
 * Turmplattform) verschmelzen untereinander; ihre Kante ist eine Brüstung (Stücke mit rail: true) und entfällt dort, wo
 * sie an einem gemauerten Raum liegt – dort steht dessen Wand. Schiffsrümpfe (k: 'hull') verschmelzen mit nichts: ihre
 * Kanten (Reling, Bordwand) kommen als kurze Stücke mit hull: 'rail' | 'hull' und dem Kantenzug (edge) dazu.
 * Liefert gerade Stücke, Bögen, die Stellen für Eckpfosten (posts) und für Pfosten der Brüstungen (railPosts).
 */
export function buildingOutline(rooms) {
  const flat = rooms.filter((r) => r.k !== 'hull' && !r.open);
  const walled = flat.filter((r) => r.wall !== 'rail');
  const railed = flat.filter((r) => r.wall === 'rail');
  const o = plainOutline(walled, []);
  // Massive Mauern (Raum mit thick): Stücke tragen Stärke und Außenseite (siehe thickOutline)
  if (walled.some((r) => roomThick(r) > 0)) thickOutline(o, walled);
  o.railPosts = [];
  if (railed.length) {
    const q = plainOutline(railed, walled);
    for (const sg of q.segs) o.segs.push({ ...sg, rail: true });
    for (const a of q.arcs) o.arcs.push({ ...a, rail: true });
    o.railPosts = q.posts;
  }
  for (const r of rooms) {
    if (r.k !== 'hull') continue;
    for (const e of hullGeom(r).edges) {
      for (let i = 0; i < e.pts.length - 1; i++) o.segs.push({ x1: e.pts[i][0], y1: e.pts[i][1], x2: e.pts[i + 1][0], y2: e.pts[i + 1][1], hull: e.kind, edge: e, room: r.id });
    }
  }
  return o;
}

/**
 * Massive Mauer eines Raums (Burgturm, Bergfried, Torbau): r.thick px, nach außen an den Raum angesetzt – die
 * Raumfläche bleibt der Boden, die Mauer liegt rundherum davor. Gilt nur für gemauerte Räume (nicht offen, keine
 * Brüstung, keine Holzwände, kein Rumpf); 0 = gewöhnliche dünne Wand.
 */
export const roomThick = (r) => (r && r.thick > 0 && r.k !== 'hull' && !r.open && r.wall !== 'rail' && !r.timber ? Math.min(560, r.thick) : 0);
/** Stärke einer freistehenden Mauer (Stein oder Burgmauer mit thick, mittig auf der Linie); 0 = dünn. */
export const wallThick = (w) => (w && w.thick > 0 && (w.kind === 'stone' || w.kind === 'rampart') ? Math.min(560, w.thick) : 0);

/**
 * Umriss mit massiven Mauern: gerade Stücke werden dort geteilt, wo die Stärke wechselt (Räume verschiedener Stärke
 * an einer Linie); Stücke und Bögen mit Stärke bekommen thick und – gerade – die Außenseite out (Einheitsvektor).
 */
function thickOutline(o, walled) {
  const thick = walled.filter((r) => roomThick(r) > 0);
  const tAt = (x, y) => thick.reduce((t, r) => (onRoomEdge(r, x, y, 2) ? Math.max(t, roomThick(r)) : t), 0);
  const inside = (x, y) => walled.some((r) => inRoom(r, x, y));
  const segs = [];
  for (const s of o.segs) {
    const L = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
    const n = Math.max(1, Math.round(L / 5));
    const at = (i) => [s.x1 + ((s.x2 - s.x1) * i) / n, s.y1 + ((s.y2 - s.y1) * i) / n];
    let from = 0;
    let t = tAt(...at(0.5));
    for (let i = 1; i <= n; i++) {
      const next = i < n ? tAt(...at(i + 0.5)) : null;
      if (next === t) continue;
      const [x1, y1] = at(from);
      const [x2, y2] = at(i);
      const p = from === 0 && i === n ? { ...s } : { ...s, x1, y1, x2, y2 };
      if (t > 0) {
        const ux = (s.x2 - s.x1) / L;
        const uy = (s.y2 - s.y1) / L;
        const mx = (p.x1 + p.x2) / 2;
        const my = (p.y1 + p.y2) / 2;
        // Außen ist die Seite, auf der kein Raum liegt
        const left = inside(mx - uy * 3, my + ux * 3);
        p.thick = t;
        p.out = left ? [uy, -ux] : [-uy, ux];
      }
      segs.push(p);
      from = i;
      t = next;
    }
  }
  o.segs = segs;
  for (const a of o.arcs) {
    const c = thick.find((r) => r.k === 'circle' && Math.abs(r.cx - a.cx) < 0.5 && Math.abs(r.cy - a.cy) < 0.5 && Math.abs(r.r - a.r) < 0.5);
    if (c) a.thick = roomThick(c);
  }
}

/** Strecken-Abschnitte [a, b] (Länge entlang s), die im Raum q liegen (um grow vergrößert). */
function spansInRoom(s, q, grow) {
  const L = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
  if (L < 1e-9) return [];
  const ux = (s.x2 - s.x1) / L;
  const uy = (s.y2 - s.y1) / L;
  if (q.k === 'circle') {
    const fx = s.x1 - q.cx;
    const fy = s.y1 - q.cy;
    const b = fx * ux + fy * uy;
    const disc = b * b - (fx * fx + fy * fy - (q.r + grow) ** 2);
    return disc > 0 ? [[-b - Math.sqrt(disc), -b + Math.sqrt(disc)]] : [];
  }
  // Rechteck: Liang–Barsky
  let t0 = 0;
  let t1 = L;
  for (const [p, d] of [[-ux, s.x1 - (q.x - grow)], [ux, q.x + q.w + grow - s.x1], [-uy, s.y1 - (q.y - grow)], [uy, q.y + q.h + grow - s.y1]]) {
    if (Math.abs(p) < 1e-12) {
      if (d < 0) return [];
      continue;
    }
    const t = d / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
  }
  return t1 > t0 ? [[t0, t1]] : [];
}

/** Umriss verschmolzener Rechtecke und Kreise; was in einem der blockers (oder auf seinem Rand) liegt, entfällt. */
function plainOutline(rooms, blockers) {
  const rects = rooms.filter((r) => r.k !== 'circle');
  const circles = rooms.filter((r) => r.k === 'circle');
  const segs = [];
  if (rects.length) {
    const uniq = (a) => [...new Set(a)].sort((p, q) => p - q);
    const xs = uniq(rects.flatMap((r) => [r.x, r.x + r.w]));
    const ys = uniq(rects.flatMap((r) => [r.y, r.y + r.h]));
    const nx = xs.length - 1;
    const ny = ys.length - 1;
    const occ = new Uint8Array(nx * ny);
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const cx = (xs[i] + xs[i + 1]) / 2;
        const cy = (ys[j] + ys[j + 1]) / 2;
        if (rects.some((r) => inRect(r, cx, cy))) occ[j * nx + i] = 1;
      }
    }
    const at = (i, j) => (i >= 0 && j >= 0 && i < nx && j < ny ? occ[j * nx + i] : 0);
    for (let j = 0; j <= ny; j++) {
      let start = null;
      let side = 0;
      for (let i = 0; i <= nx; i++) {
        const s = i < nx ? at(i, j) - at(i, j - 1) : 0; // +1: innen liegt unterhalb der Linie
        if (s !== side) {
          if (side) segs.push({ x1: xs[start], y1: ys[j], x2: xs[i], y2: ys[j] });
          start = i;
          side = s;
        }
      }
    }
    for (let i = 0; i <= nx; i++) {
      let start = null;
      let side = 0;
      for (let j = 0; j <= ny; j++) {
        const s = j < ny ? at(i, j) - at(i - 1, j) : 0;
        if (s !== side) {
          if (side) segs.push({ x1: xs[i], y1: ys[start], x2: xs[i], y2: ys[j] });
          start = j;
          side = s;
        }
      }
    }
  }
  // Gerade Stücke, die in einem Rundraum verschwinden, kürzen
  const clipped = [];
  for (const s of segs) {
    const L = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
    const ux = (s.x2 - s.x1) / L;
    const uy = (s.y2 - s.y1) / L;
    const cuts = [];
    for (const c of circles) {
      const fx = s.x1 - c.cx;
      const fy = s.y1 - c.cy;
      const b = fx * ux + fy * uy;
      const disc = b * b - (fx * fx + fy * fy - c.r * c.r);
      if (disc > 0) cuts.push([-b - Math.sqrt(disc), -b + Math.sqrt(disc)]);
    }
    for (const q of blockers) cuts.push(...spansInRoom(s, q, 0.5));
    for (const [a, b] of cutSpans(L, cuts)) clipped.push({ x1: s.x1 + ux * a, y1: s.y1 + uy * a, x2: s.x1 + ux * b, y2: s.y1 + uy * b });
  }
  // Bögen: der Teil jedes Kreises, der in keinem anderen Raum liegt
  const arcs = [];
  for (const c of circles) {
    const n = Math.max(48, Math.ceil((6.2832 * c.r) / 3));
    const free = new Uint8Array(n);
    let any = false;
    let all = true;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832;
      const x = c.cx + Math.cos(a) * c.r;
      const y = c.cy + Math.sin(a) * c.r;
      free[i] = rects.some((r) => inRect(r, x, y, 0.5)) || circles.some((o) => o !== c && inCircle(o, x, y, 0.5)) || blockers.some((q) => inRoom(q, x, y, -0.5)) ? 0 : 1;
      any = any || !!free[i];
      all = all && !!free[i];
    }
    if (all) arcs.push({ cx: c.cx, cy: c.cy, r: c.r, a0: 0, a1: 6.2832, full: true });
    else if (any) {
      // Bogenenden genau auf den Schnitt mit dem Nachbarraum legen (Halbierung zwischen den Abtastpunkten) – sonst
      // bliebe zur anschließenden Wand ein Spalt von bis zu drei Pixeln, durch den Licht fällt
      const freeAt = (a) => {
        const x = c.cx + Math.cos(a) * c.r;
        const y = c.cy + Math.sin(a) * c.r;
        return !(rects.some((r) => inRect(r, x, y, 1e-6)) || circles.some((o) => o !== c && inCircle(o, x, y, 1e-6)) || blockers.some((q) => inRoom(q, x, y, -0.5)));
      };
      const edge = (aIn, aOut) => {
        for (let k = 0; k < 30; k++) {
          const m = (aIn + aOut) / 2;
          if (freeAt(m)) aIn = m;
          else aOut = m;
        }
        return aIn;
      };
      let i0 = 0;
      while (free[i0]) i0++; // an einer verdeckten Stelle beginnen, damit kein Bogen über den Anfang hinausläuft
      for (let k = 0; k < n; ) {
        const i = (i0 + k) % n;
        if (!free[i]) {
          k++;
          continue;
        }
        let len = 0;
        while (len < n && free[(i + len) % n]) len++;
        const s0 = ((i0 + k) / n) * 6.2832;
        const s1 = ((i0 + k + len - 1) / n) * 6.2832;
        arcs.push({ cx: c.cx, cy: c.cy, r: c.r, a0: edge(s0, s0 - 6.2832 / n), a1: edge(s1, s1 + 6.2832 / n) });
        k += len;
      }
    }
  }
  const posts = [];
  const addPost = (x, y) => {
    if (!posts.some((p) => Math.hypot(p[0] - x, p[1] - y) < 3)) posts.push([x, y]);
  };
  for (const s of clipped) (addPost(s.x1, s.y1), addPost(s.x2, s.y2));
  for (const a of arcs) {
    if (a.full) continue;
    addPost(a.cx + Math.cos(a.a0) * a.r, a.cy + Math.sin(a.a0) * a.r);
    addPost(a.cx + Math.cos(a.a1) * a.r, a.cy + Math.sin(a.a1) * a.r);
  }
  return { segs: clipped, arcs, posts };
}

/**
 * Nächste Stelle auf einer Wand (Außenwand gerade/rund oder Innenwand) zu einem Punkt.
 * Liefert { x, y, a (Richtung der Wand), d (Abstand) } oder null.
 */
/**
 * Gebogene Wand: w.bend ist die Pfeilhöhe in Kartenpixeln – so weit wölbt sich die Mitte aus der Geraden x1/y1 → x2/y2,
 * positiv zur Seite (−dy, dx). Liefert den Kreisbogen { cx, cy, r, a0, a1 } (a0 < a1, im Uhrzeigersinn auf dem
 * Bildschirm) oder null für eine gerade Wand. Höchstens ein Halbkreis.
 */
export function wallArc(w) {
  const dx = w.x2 - w.x1;
  const dy = w.y2 - w.y1;
  const L = Math.hypot(dx, dy);
  if (!(Math.abs(w.bend || 0) >= 1) || L < 2) return null;
  const s = Math.sign(w.bend) * Math.min(Math.abs(w.bend), L / 2);
  const r = ((L / 2) ** 2 + s * s) / (2 * Math.abs(s));
  const nx = -dy / L;
  const ny = dx / L;
  const ax = (w.x1 + w.x2) / 2 + nx * s; // Scheitel
  const ay = (w.y1 + w.y2) / 2 + ny * s;
  const cx = ax - nx * Math.sign(s) * r;
  const cy = ay - ny * Math.sign(s) * r;
  const ang = (x, y) => Math.atan2(y - cy, x - cx);
  const up = (a, from) => {
    while (a < from) a += 2 * Math.PI;
    while (a >= from + 2 * Math.PI) a -= 2 * Math.PI;
    return a;
  };
  let a0 = ang(w.x1, w.y1);
  let a1 = up(ang(w.x2, w.y2), a0);
  // Läuft der Bogen von x1 aus im Uhrzeigersinn über den Scheitel? Sonst ist es der Bogen von x2 nach x1.
  if (up(ang(ax, ay), a0) > a1) {
    a0 = ang(w.x2, w.y2);
    a1 = up(ang(w.x1, w.y1), a0);
  }
  return { cx, cy, r, a0, a1 };
}

/**
 * Pfeilhöhe für eine Wand von p nach q, die in Richtung dir (Winkel) losläuft – so schließt ein Bogen glatt an die
 * vorige Wand an. Am Ende läuft er dann in Richtung endDir weiter.
 */
export function bendFor(p, q, dir) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const chord = Math.atan2(q[1] - p[1], q[0] - p[0]);
  let th = dir - chord;
  th = Math.atan2(Math.sin(th), Math.cos(th));
  th = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, th)); // höchstens ein Halbkreis
  return Math.round((L / 2) * Math.tan(th / 2) * 10) / 10;
}

/** Laufrichtung (Winkel) einer Wand an ihrem Ende x2/y2; mit atStart an x1/y1, dann von der Wand weg zeigend. */
export function wallEndDir(w, atStart = false) {
  const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1;
  const chord = Math.atan2(w.y2 - w.y1, w.x2 - w.x1);
  const s = Math.sign(w.bend || 0) * Math.min(Math.abs(w.bend || 0), L / 2);
  const th = 2 * Math.atan((2 * s) / L);
  return atStart ? chord + th + Math.PI : chord - th;
}

/** Punkte entlang einer (auch gebogenen) Wand, etwa alle step Kartenpixel, mit Anfang und Ende. */
export function wallPoints(w, step = 24) {
  const a = wallArc(w);
  if (!a) return [[w.x1, w.y1], [w.x2, w.y2]];
  const n = Math.max(2, Math.ceil(((a.a1 - a.a0) * a.r) / step));
  const pts = Array.from({ length: n + 1 }, (_, i) => {
    const t = a.a0 + ((a.a1 - a.a0) * i) / n;
    return [a.cx + Math.cos(t) * a.r, a.cy + Math.sin(t) * a.r];
  });
  // in Wandrichtung (x1 → x2) und mit genau den Endpunkten
  if (Math.hypot(pts[0][0] - w.x1, pts[0][1] - w.y1) > Math.hypot(pts[n][0] - w.x1, pts[n][1] - w.y1)) pts.reverse();
  pts[0] = [w.x1, w.y1];
  pts[n] = [w.x2, w.y2];
  return pts;
}

/** Wie wallPoints, aber auch gerade Wände dicht abgetastet (etwa alle step Kartenpixel). */
export function wallLine(w, step = 8) {
  if (wallArc(w)) return wallPoints(w, step);
  const n = Math.max(1, Math.ceil(Math.hypot(w.x2 - w.x1, w.y2 - w.y1) / step));
  return Array.from({ length: n + 1 }, (_, i) => [w.x1 + ((w.x2 - w.x1) * i) / n, w.y1 + ((w.y2 - w.y1) * i) / n]);
}

/** Liegt (x, y) im Vieleck pts (geschlossen gedacht)? */
export function inPoly(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-9) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Feld (Gewann): Längsrichtung der Streifen in Grad – f.dir, sonst die lange Achse des Umrisses (Hauptachse der
 * Eckpunkte), so laufen die Streifen wie im Mittelalter längs des Ackers.
 */
export function fieldDir(f) {
  if (Number.isFinite(f.dir)) return f.dir;
  const pts = resample(f.pts, 20, true);
  const n = pts.length || 1;
  const mx = pts.reduce((a, p) => a + p[0], 0) / n;
  const my = pts.reduce((a, p) => a + p[1], 0) / n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const [x, y] of pts) (sxx += (x - mx) ** 2), (syy += (y - my) ** 2), (sxy += (x - mx) * (y - my));
  return Math.round(((0.5 * Math.atan2(2 * sxy, sxx - syy)) * 180) / Math.PI);
}

/** Abstand eines Punkts zu einer (auch gebogenen) Wand. */
export const wallDist = (w, x, y) => nearestWall({ segs: [], arcs: [] }, [w], x, y)?.d ?? Infinity;

export function nearestWall(outline, inner, x, y) {
  let best = null;
  const take = (px, py, a, d = Math.hypot(px - x, py - y)) => {
    if (!best || d < best.d) best = { x: px, y: py, a, d };
  };
  const arcs = [...outline.arcs];
  for (const s of [...outline.segs, ...inner]) {
    const arc = s.bend && wallArc(s);
    if (arc) {
      // gebogene massive Mauer: Band beiderseits des Bogens
      const t = s.x1 !== undefined && !s.rail && !s.hull ? wallThick(s) : 0;
      arcs.push(t ? { ...arc, band: [-t / 2, t / 2] } : arc);
      continue;
    }
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    const L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - s.x1) * dx + (y - s.y1) * dy) / L2));
    // Massive Mauer: der Abstand zählt bis zum Mauerband (innerhalb der Mauer 0), die Stelle bleibt auf der Linie
    const th = s.thick > 0 && s.out ? s.thick : wallThick(s);
    if (th) {
      const L = Math.sqrt(L2);
      const lat = ((x - s.x1) * -dy + (y - s.y1) * dx) / L;
      const along = ((x - s.x1) * dx + (y - s.y1) * dy) / L;
      const [lo, hi] = s.out ? (s.out[0] * -dy + s.out[1] * dx > 0 ? [0, th] : [-th, 0]) : [-th / 2, th / 2];
      take(s.x1 + dx * t, s.y1 + dy * t, Math.atan2(dy, dx), Math.hypot(lat < lo ? lo - lat : lat > hi ? lat - hi : 0, along < 0 ? -along : along > L ? along - L : 0));
      continue;
    }
    take(s.x1 + dx * t, s.y1 + dy * t, Math.atan2(dy, dx));
  }
  for (const c of arcs) {
    let a = Math.atan2(y - c.cy, x - c.cx);
    let over = 0; // so weit liegt die Stelle (im Bogenmaß) jenseits der Bogenenden
    if (!c.full) {
      while (a < c.a0) a += 6.2832;
      if (a > c.a1) {
        const end = a - c.a1 < c.a0 + 6.2832 - a ? c.a1 : c.a0;
        over = Math.min(a - c.a1, c.a0 + 6.2832 - a);
        a = end;
      }
    }
    // Rundraum mit massiver Mauer: Band vom Raumrand nach außen; gebogene freistehende: beiderseits
    const band = c.band || (c.thick > 0 ? [0, c.thick] : null);
    if (band) {
      const rr = Math.hypot(x - c.cx, y - c.cy) - c.r;
      const dr = rr < band[0] ? band[0] - rr : rr > band[1] ? rr - band[1] : 0;
      take(c.cx + Math.cos(a) * c.r, c.cy + Math.sin(a) * c.r, a + 1.5708, Math.hypot(dr, over * (c.r + Math.max(0, Math.min(rr, band[1])))));
      continue;
    }
    take(c.cx + Math.cos(a) * c.r, c.cy + Math.sin(a) * c.r, a + 1.5708);
  }
  return best;
}

/**
 * Abschnitte eines geraden Wandstücks, die stehen bleiben: Türen öffnen die Wand; mit windows = true zählen auch
 * Fenster als Öffnung (für das Licht).
 */
export function wallPieces(s, openings, windows = false) {
  const L = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
  if (L < 1) return [];
  const ux = (s.x2 - s.x1) / L;
  const uy = (s.y2 - s.y1) / L;
  const cuts = [];
  for (const o of openings) {
    if (o.k !== 'door' && o.k !== 'gate' && o.k !== 'cut' && o.k !== 'gap' && !windows) continue;
    const t = (o.x - s.x1) * ux + (o.y - s.y1) * uy;
    const d = Math.abs((o.x - s.x1) * -uy + (o.y - s.y1) * ux);
    if (d < 8 && t > -o.w / 2 && t < L + o.w / 2) cuts.push([t - o.w / 2, t + o.w / 2]);
  }
  return cutSpans(L, cuts).map(([a, b]) => ({ x1: s.x1 + ux * a, y1: s.y1 + uy * a, x2: s.x1 + ux * b, y2: s.y1 + uy * b }));
}

/** Wie wallPieces, für einen Bogen: liefert Teilbögen ohne die Öffnungen. */
export function arcPieces(c, openings, windows = false) {
  const cuts = [];
  for (const o of openings) {
    if ((o.k !== 'door' && o.k !== 'gate' && o.k !== 'cut' && o.k !== 'gap' && !windows) || Math.abs(Math.hypot(o.x - c.cx, o.y - c.cy) - c.r) > 8) continue;
    let a = Math.atan2(o.y - c.cy, o.x - c.cx);
    while (a < c.a0) a += 6.2832;
    const half = o.w / 2 / c.r;
    cuts.push([(a - c.a0 - half) * c.r, (a - c.a0 + half) * c.r]);
    // Öffnung auf der Fuge zum vorigen Bogen: ihr Anfang liegt vor a0
    if (!c.full && a - 6.2832 + half > c.a0) cuts.push([(a - 6.2832 - c.a0 - half) * c.r, (a - 6.2832 - c.a0 + half) * c.r]);
    if (c.full) cuts.push([(a - c.a0 - half - 6.2832) * c.r, (a - c.a0 + half - 6.2832) * c.r]);
  }
  return cutSpans((c.a1 - c.a0) * c.r, cuts).map(([a, b]) => ({ cx: c.cx, cy: c.cy, r: c.r, a0: c.a0 + a / c.r, a1: c.a0 + b / c.r }));
}

/** Liegt der Punkt auf dem Rand eines Raums? */
const onRoomEdge = (r, x, y, tol = 3) =>
  r.k === 'circle' ? Math.abs(Math.hypot(x - r.cx, y - r.cy) - r.r) < tol : r.k === 'hull' ? polyDist(hullGeom(r).poly, x, y) < tol : inRect(r, x, y, -tol) && !inRect(r, x, y, tol);
/** Gehört die Wandstelle zu einem verfallenen Raum (Ruine)? (Schiffsrümpfe zerbrechen auf eigene Art, siehe hullPieces.) */
export const isRuinWall = (rooms, x, y) => rooms.some((r) => r.ruin && r.k !== 'hull' && onRoomEdge(r, x, y));
/** Gehört die Wandstelle zu einem Raum mit Holzwänden (Blockhaus, Scheune)? */
export const isTimberWall = (rooms, x, y) => rooms.some((r) => r.timber && !r.open && r.k !== 'hull' && r.wall !== 'rail' && onRoomEdge(r, x, y));

/**
 * Verfallene Mauer: von einem Wandstück bleiben nur Teile stehen, dazwischen klaffen Lücken. Der Zufall hängt fest
 * an der Lage des Stücks – Zeichnung und Lichtberechnung kommen so auf dieselben Lücken.
 */
export function ruinPieces(s) {
  const L = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
  if (L < 1) return [];
  const { R, rnd } = rng(hashStr(`r${Math.round(s.x1)}|${Math.round(s.y1)}|${Math.round(s.x2)}|${Math.round(s.y2)}`));
  const ux = (s.x2 - s.x1) / L;
  const uy = (s.y2 - s.y1) / L;
  const out = [];
  for (let t = R() < 0.5 ? 0 : rnd(14, 40); t < L; ) {
    const e = Math.min(L, t + rnd(44, 150));
    if (e - t > 12) out.push({ x1: s.x1 + ux * t, y1: s.y1 + uy * t, x2: s.x1 + ux * e, y2: s.y1 + uy * e });
    t = e + rnd(24, 70);
  }
  return out;
}
/** Wie ruinPieces, für einen Bogen. */
export function ruinArcPieces(c) {
  const L = (c.a1 - c.a0) * c.r;
  const { R, rnd } = rng(hashStr(`ra${Math.round(c.cx)}|${Math.round(c.cy)}|${Math.round(c.r)}|${c.a0.toFixed(2)}`));
  const out = [];
  for (let t = R() < 0.5 ? 0 : rnd(14, 40); t < L; ) {
    const e = Math.min(L, t + rnd(44, 130));
    if (e - t > 12) out.push({ cx: c.cx, cy: c.cy, r: c.r, a0: c.a0 + t / c.r, a1: c.a0 + e / c.r });
    t = e + rnd(24, 70);
  }
  return out;
}

/** Linienzug vereinfachen (Douglas-Peucker): Punkte, die weniger als tol von der Verbindung abweichen, entfallen. */
export function simplify(pts, tol) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [x1, y1] = pts[a];
    const [x2, y2] = pts[b];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const L = Math.hypot(dx, dy) || 1;
    let far = -1;
    let max = tol;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((pts[i][0] - x1) * dy - (pts[i][1] - y1) * dx) / L;
      if (d > max) {
        max = d;
        far = i;
      }
    }
    if (far > 0) (keep[far] = 1), stack.push([a, far], [far, b]);
  }
  return pts.filter((_, i) => keep[i]);
}

// --- Massive Mauern ------------------------------------------------------------------------------------------------------
// Burgmauern, Turm- und Bergfriedmauern sind Mauerwerk von ein bis vier Feldern Stärke, keine Striche. Eine Mauer mit
// thick (px) ist ein Band: freistehend mittig auf ihrer Linie (auch gebogen), am Raum vom Raumrand nach außen. Bänder,
// die an einem Punkt zusammenstoßen, werden auf Gehrung geschnitten (Ecken voll gemauert); Türen, Tore und Durchgänge
// schneiden das Band ganz durch (Laibungen), fürs Licht auch Fenster und Geheimtüren. Licht und Sicht enden an beiden
// Seiten, im Inneren der Mauer liegt kein Raum.

/** Ist in den Räumen oder Mauern irgendwo massives Mauerwerk? */
export const hasThick = (rooms, inner) => (rooms || []).some((r) => roomThick(r) > 0) || (inner || []).some((w) => wallThick(w) > 0);

/** Punkte entlang eines geraden Stücks oder Bogens samt linker Normale (zur Laufrichtung) und Bogenlänge. */
function bandLine(src, step = 16) {
  if (src.r) {
    const n = Math.max(2, Math.ceil(((src.a1 - src.a0) * src.r) / step));
    const pts = [];
    const nrm = [];
    for (let i = 0; i <= n; i++) {
      const t = src.a0 + ((src.a1 - src.a0) * i) / n;
      pts.push([src.cx + Math.cos(t) * src.r, src.cy + Math.sin(t) * src.r]);
      nrm.push([-Math.cos(t), -Math.sin(t)]); // im Uhrzeigersinn: links ist innen
    }
    return { pts, nrm, len: (src.a1 - src.a0) * src.r };
  }
  const L = Math.hypot(src.x2 - src.x1, src.y2 - src.y1) || 1;
  const nl = [-(src.y2 - src.y1) / L, (src.x2 - src.x1) / L];
  return { pts: [[src.x1, src.y1], [src.x2, src.y2]], nrm: [nl, nl], len: L };
}

/** Seite eines Mauerbands im Abstand f (zur linken Normale der Quelle): Gerade { px, py, ux, uy } oder Kreis { cx, cy, R }. */
function faceGeom(src, f) {
  if (src.r) return { cx: src.cx, cy: src.cy, R: src.r - f };
  const L = Math.hypot(src.x2 - src.x1, src.y2 - src.y1) || 1;
  const ux = (src.x2 - src.x1) / L;
  const uy = (src.y2 - src.y1) / L;
  return { px: src.x1 - uy * f, py: src.y1 + ux * f, ux, uy };
}
/** Schnittpunkte einer Geraden mit einem Kreis oder zweier Seiten (faceGeom); liefert den Punkt nächst P (höchstens lim entfernt). */
function meetFaces(F, H, P, lim) {
  const pts = [];
  const lineCircle = (l, c) => {
    const fx = l.px - c.cx;
    const fy = l.py - c.cy;
    const b = fx * l.ux + fy * l.uy;
    const disc = b * b - (fx * fx + fy * fy - c.R * c.R);
    if (disc < 0) return;
    for (const t of [-b - Math.sqrt(disc), -b + Math.sqrt(disc)]) pts.push([l.px + l.ux * t, l.py + l.uy * t]);
  };
  if (F.R === undefined && H.R === undefined) {
    const cr = F.ux * H.uy - F.uy * H.ux;
    if (Math.abs(cr) < 1e-9) return null;
    const t = ((H.px - F.px) * H.uy - (H.py - F.py) * H.ux) / cr;
    pts.push([F.px + F.ux * t, F.py + F.uy * t]);
  } else if (F.R === undefined) lineCircle(F, H);
  else if (H.R === undefined) lineCircle(H, F);
  else {
    const dx = H.cx - F.cx;
    const dy = H.cy - F.cy;
    const d = Math.hypot(dx, dy);
    if (d < 1e-9 || d > F.R + H.R || d < Math.abs(F.R - H.R)) return null;
    const a = (F.R * F.R - H.R * H.R + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, F.R * F.R - a * a));
    const mx = F.cx + (dx * a) / d;
    const my = F.cy + (dy * a) / d;
    pts.push([mx - (dy * h) / d, my + (dx * h) / d], [mx + (dy * h) / d, my - (dx * h) / d]);
  }
  let best = null;
  for (const q of pts) {
    const dd = Math.hypot(q[0] - P[0], q[1] - P[1]);
    if (dd < lim && (!best || dd < best.d)) best = { d: dd, q };
  }
  return best ? best.q : null;
}

/**
 * Bänder der massiven Mauern vor dem Zuschnitt: { src (gerades Stück oder Bogen), lo, hi (seitliche Grenzen zur linken
 * Normale), kind: 'room' | 'wall', w (freistehende Mauer), ruin, cut (Öffnungen, die das Band schneiden dürfen),
 * ends: [Anfang, Ende] – je { s: [Versatz der lo-Seite, der hi-Seite] } entlang der Laufrichtung (Gehrung) }.
 */
function thickBands(rooms, inner, outline = buildingOutline(rooms)) {
  const bands = [];
  for (const s of outline.segs) {
    if (!(s.thick > 0) || !s.out || s.hull || s.rail) continue;
    const L = Math.hypot(s.x2 - s.x1, s.y2 - s.y1) || 1;
    const left = s.out[0] * (-(s.y2 - s.y1) / L) + s.out[1] * ((s.x2 - s.x1) / L) > 0;
    bands.push({ src: s, lo: left ? 0 : -s.thick, hi: left ? s.thick : 0, kind: 'room' });
  }
  // voller Kreis: die Naht schräg legen (nicht auf einer Achse, wo Punkt-im-Vieleck-Tests genau auf Ecken träfen)
  for (const a of outline.arcs) if (a.thick > 0 && !a.rail) bands.push({ src: a.full ? { ...a, a0: 0.1234, a1: 0.1234 + 6.2832 } : a, lo: -a.thick, hi: 0, kind: 'room', full: !!a.full });
  for (const w of inner) {
    const t = wallThick(w);
    if (!t) continue;
    const arc = wallArc(w);
    bands.push({ src: arc || w, lo: -t / 2, hi: t / 2, kind: 'wall', w });
  }
  // Enden: Punkt, Richtung ins Band hinein, Seiten (lo, hi) in diesem Rahmen
  const ends = [];
  for (const b of bands) {
    b.ends = [{ s: [0, 0] }, { s: [0, 0] }];
    if (b.full) continue;
    const { pts } = bandLine(b.src, 1e9);
    const dir = (p, q) => {
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      return [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
    };
    const ta = b.src.r ? [-Math.sin(b.src.a0), Math.cos(b.src.a0)] : dir(pts[0], pts[1]);
    const tb = b.src.r ? [Math.sin(b.src.a1), -Math.cos(b.src.a1)] : dir(pts[1], pts[0]);
    const pa = b.src.r ? [b.src.cx + Math.cos(b.src.a0) * b.src.r, b.src.cy + Math.sin(b.src.a0) * b.src.r] : pts[0];
    const pb = b.src.r ? [b.src.cx + Math.cos(b.src.a1) * b.src.r, b.src.cy + Math.sin(b.src.a1) * b.src.r] : pts[1];
    // am Ende läuft die Richtung zurück: die linke Seite wird zur rechten
    ends.push({ b, k: 0, p: pa, d: ta, f: [b.lo, b.hi] }, { b, k: 1, p: pb, d: tb, f: [-b.hi, -b.lo] });
  }
  // Stoßstellen: zwei Bänder auf Gehrung, mehr als zwei stumpf mit einem Füllstück
  const joints = [];
  const used = new Set();
  for (const e of ends) {
    if (used.has(e)) continue;
    const grp = ends.filter((q) => !used.has(q) && Math.hypot(q.p[0] - e.p[0], q.p[1] - e.p[1]) < 4);
    grp.forEach((q) => used.add(q));
    if (grp.length < 2) continue;
    if (grp.length === 2) {
      const [A, B] = grp;
      const cr = A.d[0] * B.d[1] - A.d[1] * B.d[0];
      const dot = A.d[0] * B.d[0] + A.d[1] * B.d[1];
      // gerade weiter (oder auf demselben Kreis weiter): stumpf
      const sameCircle = A.b.src.r && B.b.src.r && Math.abs(A.b.src.cx - B.b.src.cx) < 0.5 && Math.abs(A.b.src.cy - B.b.src.cy) < 0.5 && Math.abs(A.b.src.r - B.b.src.r) < 0.5;
      if (Math.abs(cr) < 0.05 && (sameCircle || !(A.b.src.r || B.b.src.r))) continue;
      const nA = [-A.d[1], A.d[0]];
      const nB = [-B.d[1], B.d[0]];
      const sideB = nA[0] * B.d[0] + nA[1] * B.d[1] > 0; // B liegt auf der linken Seite von A
      const sideA = nB[0] * A.d[0] + nB[1] * A.d[1] > 0;
      const aIn = sideB ? 1 : 0; // Index der zu B gewandten Seite von A
      const bIn = sideA ? 1 : 0;
      // Gehrung: Schnitt der wirklichen Mauerseiten (Geraden oder Kreise), nicht nur ihrer Tangenten – so schließen
      // auch Bögen verschiedener Stärke dicht aneinander. Seiten im Rahmen der Quelle: Anfang [lo, hi], Ende [hi, lo]
      const srcF = (E, i) => (E.k ? [E.b.hi, E.b.lo] : [E.b.lo, E.b.hi])[i];
      const lim = 2.5 * Math.max(A.f[1] - A.f[0], B.f[1] - B.f[0]);
      const q1 = meetFaces(faceGeom(A.b.src, srcF(A, aIn)), faceGeom(B.b.src, srcF(B, bIn)), A.p, lim);
      const q2 = meetFaces(faceGeom(A.b.src, srcF(A, 1 - aIn)), faceGeom(B.b.src, srcF(B, 1 - bIn)), A.p, lim);
      if (dot > -0.999 && q1 && q2) {
        // Punkte je Seite der Quelle: q[0] für lo, q[1] für hi
        const qa = [null, null];
        const qb = [null, null];
        qa[srcF(A, aIn) === A.b.lo ? 0 : 1] = q1;
        qa[srcF(A, 1 - aIn) === A.b.lo ? 0 : 1] = q2;
        qb[srcF(B, bIn) === B.b.lo ? 0 : 1] = q1;
        qb[srcF(B, 1 - bIn) === B.b.lo ? 0 : 1] = q2;
        A.b.ends[A.k].q = qa;
        B.b.ends[B.k].q = qb;
        continue;
      }
    }
    // stumpf, die Lücke füllt ein Vieleck aus den Ecken aller Bänder an diesem Punkt
    const pts = [];
    for (const q of grp) for (const f of q.f) pts.push([q.p[0] - q.d[1] * f, q.p[1] + q.d[0] * f]);
    joints.push(hull2d([...pts, e.p]));
  }
  return { bands, joints };
}

/** Konvexe Hülle (monotone Kette). */
function hull2d(P) {
  const pts = P.map((p) => [p[0], p[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [];
  for (const p of pts) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop();
    lo.push(p);
  }
  const up = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop();
    up.push(p);
  }
  return [...lo.slice(0, -1), ...up.slice(0, -1)];
}

/** Teilstücke eines Bands nach dem Zuschnitt (Öffnungen, verfallene Stellen) als Abschnitte [a, b] seiner Länge. */
function bandSpans(b, openings, rooms, ruin) {
  const src = b.src;
  const pieces = src.r ? arcPieces(src, openings, true) : wallPieces(src, openings, true);
  const out = [];
  for (const p of pieces) {
    const parts = !ruin || b.kind !== 'room' ? [p] : src.r ? (isRuinWall(rooms, p.cx + Math.cos((p.a0 + p.a1) / 2) * p.r, p.cy + Math.sin((p.a0 + p.a1) / 2) * p.r) ? ruinArcPieces(p) : [p]) : isRuinWall(rooms, (p.x1 + p.x2) / 2, (p.y1 + p.y2) / 2) ? ruinPieces(p) : [p];
    for (const q of parts) {
      if (src.r) out.push([(q.a0 - src.a0) * src.r, (q.a1 - src.a0) * src.r]);
      else {
        const L = Math.hypot(src.x2 - src.x1, src.y2 - src.y1) || 1;
        const t = (x, y) => ((x - src.x1) * (src.x2 - src.x1) + (y - src.y1) * (src.y2 - src.y1)) / L;
        out.push([t(q.x1, q.y1), t(q.x2, q.y2)].sort((m, n) => m - n));
      }
    }
  }
  return out;
}

/**
 * Massive Mauern als Vielecke, an Öffnungen zugeschnitten. openings: Türen, Tore, Durchgänge (und mit windows auch
 * Fenster und Geheimtüren) schneiden das Band ganz durch; cuts: Durchlässe der Burgteile (nur freistehende Mauern);
 * ruin: verfallene Räume bekommen Lücken wie ihre dünnen Wände. Liefert [{ pts, line (Bezugslinie des Stücks),
 * nrm (linke Normalen dazu), lo, hi, kind, w?, cut: [Anfang geschnitten, Ende geschnitten], joint? }].
 */
export function massPolys(rooms, inner, openings = [], { windows = false, cuts = [], ruin = true, step = 16, outline } = {}) {
  if (!hasThick(rooms, inner)) return [];
  const { bands, joints } = thickBands(rooms, inner, outline);
  const open = openings.filter((o) => windows || o.k === 'door' || o.k === 'gate' || o.k === 'gap' || o.k === 'cut');
  const out = [];
  for (const b of bands) {
    const { src } = b;
    const L = src.r ? (src.a1 - src.a0) * src.r : Math.hypot(src.x2 - src.x1, src.y2 - src.y1);
    const ops = b.kind === 'wall' ? [...open, ...cuts] : open;
    const spans = bandSpans(b, ops, rooms, ruin);
    const ux = src.r ? 0 : (src.x2 - src.x1) / L;
    const uy = src.r ? 0 : (src.y2 - src.y1) / L;
    // Laibung an einem Schnitt: Kante der Öffnung (parallel zu deren Normale) nächst dem Bandpunkt p
    const jamb = (p) => {
      let best = null;
      for (const o of ops) {
        const ou = [Math.cos(o.a), Math.sin(o.a)];
        for (const sg of [-1, 1]) {
          const J = [o.x + (ou[0] * sg * o.w) / 2, o.y + (ou[1] * sg * o.w) / 2];
          const d = Math.hypot(J[0] - p[0], J[1] - p[1]);
          if (d < 30 && (!best || d < best.d)) best = { d, J, n: [-ou[1], ou[0]] };
        }
      }
      return best;
    };
    for (const [a0, a1] of spans) {
      const n = src.r ? Math.max(1, Math.ceil((a1 - a0) / step)) : 1;
      const line = [];
      const nrm = [];
      for (let i = 0; i <= n; i++) {
        const s = a0 + ((a1 - a0) * i) / n;
        if (src.r) {
          const t = src.a0 + s / src.r;
          line.push([src.cx + Math.cos(t) * src.r, src.cy + Math.sin(t) * src.r]);
          nrm.push([-Math.cos(t), -Math.sin(t)]);
        } else {
          line.push([src.x1 + ux * s, src.y1 + uy * s]);
          nrm.push([-uy, ux]);
        }
      }
      const startCut = a0 > 0.5 || !!b.full;
      const endCut = a1 < L - 0.5 || !!b.full;
      // Laibungen an Öffnungen: Schnitt parallel zur Öffnung (bei runden Mauern nicht keilförmig)
      const J0 = startCut ? jamb(line[0]) : null;
      const J1 = endCut ? jamb(line[n]) : null;
      // Gehrungspunkte (Schnitt der Mauerseiten) nur an den echten Enden des Bands
      const Q0 = startCut ? null : b.ends[0].q;
      const Q1 = endCut ? null : b.ends[1].q;
      const face = (f, k) => {
        if (!src.r) {
          let p = [line[0][0] - uy * f, line[0][1] + ux * f];
          let q = [line[n][0] - uy * f, line[n][1] + ux * f];
          if (Q0?.[k]) p = Q0[k];
          if (Q1?.[k]) q = Q1[k];
          return [p, q];
        }
        const R = src.r - f;
        const angOf = (pt, near) => {
          let t = Math.atan2(pt[1] - src.cy, pt[0] - src.cx);
          while (t < near - Math.PI) t += 2 * Math.PI;
          while (t > near + Math.PI) t -= 2 * Math.PI;
          return t;
        };
        const onJamb = (J, near) => {
          const c = { cx: src.cx, cy: src.cy, R };
          const P = [src.cx + Math.cos(near) * R, src.cy + Math.sin(near) * R];
          const q = meetFaces({ px: J.J[0], py: J.J[1], ux: J.n[0], uy: J.n[1] }, c, P, 3 * C_THICK_LIM);
          return q ? angOf(q, near) : near;
        };
        let t0 = src.a0 + a0 / src.r;
        let t1 = src.a0 + a1 / src.r;
        if (J0) t0 = onJamb(J0, t0);
        else if (Q0?.[k]) t0 = angOf(Q0[k], t0);
        if (J1) t1 = onJamb(J1, t1);
        else if (Q1?.[k]) t1 = angOf(Q1[k], t1);
        if (t1 < t0 + 1e-4) t1 = t0 + 1e-4;
        const m = Math.max(1, Math.ceil(((t1 - t0) * Math.max(R, 1)) / step));
        const pts = Array.from({ length: m + 1 }, (_, i) => {
          const t = t0 + ((t1 - t0) * i) / m;
          return [src.cx + Math.cos(t) * R, src.cy + Math.sin(t) * R];
        });
        // Gehrungspunkte genau übernehmen
        if (!J0 && Q0?.[k]) pts[0] = Q0[k];
        if (!J1 && Q1?.[k]) pts[m] = Q1[k];
        return pts;
      };
      const hiF = face(b.hi, 1);
      const loF = face(b.lo, 0);
      // Teilpunkt der Stirnseite (dort sitzt die Tür einer freistehenden Mauer): an der Laibung, sonst auf der Linie
      const mid0 = J0 ? J0.J : line[0];
      const mid1 = J1 ? J1.J : line[n];
      out.push({ pts: [...hiF, ...[...loF].reverse()], hiF, loF, line, nrm, lo: b.lo, hi: b.hi, kind: b.kind, ...(b.w ? { w: b.w } : {}), cut: [startCut, endCut], mid: [mid0, mid1], a: a0, b: a1, len: L });
    }
  }
  for (const j of joints) if (j.length >= 3) out.push({ pts: j, joint: true, kind: 'joint' });
  return out;
}
const C_THICK_LIM = 200;

/**
 * Halbmesser des Turms auf einem Ende oder Stoß freistehender Burgmauern bei (x, y): base bei dünnen Mauern, bei
 * massiven so groß, dass er auch die äußere Gehrungsecke deckt.
 */
export function endTowerR(walls, x, y, base = 38) {
  const at = [];
  for (const q of walls) {
    if (q.kind !== 'rampart') continue;
    if (Math.hypot(q.x1 - x, q.y1 - y) < 1) at.push([wallThick(q), wallEndDir(q, true) + Math.PI]);
    else if (Math.hypot(q.x2 - x, q.y2 - y) < 1) at.push([wallThick(q), wallEndDir(q) + Math.PI]);
  }
  const T = Math.max(0, ...at.map((e) => e[0]));
  if (!T) return base;
  let k = 1;
  for (let i = 0; i < at.length; i++) {
    for (let j = i + 1; j < at.length; j++) {
      const phi = Math.abs(Math.atan2(Math.sin(at[i][1] - at[j][1]), Math.cos(at[i][1] - at[j][1])));
      k = Math.max(k, 1 / Math.max(0.45, Math.sin(phi / 2)));
    }
  }
  return Math.max(base, (T / 2) * k + 18);
}

/** Liegt (x, y) im Mauerwerk (Vielecke aus massPolys)? m > 0 zählt einen Saum dieser Breite außen dazu. */
export function inMass(polys, x, y, m = 0) {
  for (const q of polys) {
    if (inPoly(q.pts, x, y)) return true;
    if (m > 0 && polyDist(q.pts, x, y) < m) return true;
  }
  return false;
}

/**
 * Laibung einer Öffnung in einer massiven Mauer: { lo, hi } – so weit reicht die Mauer zu beiden Seiten der Öffnung,
 * entlang ihrer Normale (−sin a, cos a); null in einer dünnen Wand.
 */
export function openingDepth(outline, inner, o) {
  const n = [-Math.sin(o.a), Math.cos(o.a)];
  for (const w of inner) {
    const t = wallThick(w);
    if (t && wallDist({ ...w, thick: 0 }, o.x, o.y) < 8) return { lo: -t / 2, hi: t / 2, wall: w };
  }
  for (const s of outline.segs) {
    if (!(s.thick > 0) || !s.out) continue;
    if (nearestWall({ segs: [{ x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2 }], arcs: [] }, [], o.x, o.y).d >= 8) continue;
    return n[0] * s.out[0] + n[1] * s.out[1] > 0 ? { lo: 0, hi: s.thick } : { lo: -s.thick, hi: 0 };
  }
  for (const a of outline.arcs) {
    if (!(a.thick > 0) || Math.abs(Math.hypot(o.x - a.cx, o.y - a.cy) - a.r) > 8) continue;
    if (nearestWall({ segs: [], arcs: [{ ...a, thick: 0 }] }, [], o.x, o.y).d >= 8) continue;
    const out = [o.x - a.cx, o.y - a.cy];
    return n[0] * out[0] + n[1] * out[1] > 0 ? { lo: 0, hi: a.thick } : { lo: -a.thick, hi: 0 };
  }
  return null;
}

/** Kanten der Mauer-Vielecke als Strecken fürs Licht; Laibungen an der Bezugslinie geteilt (dort sitzt die Tür). */
function massEdges(polys, add) {
  for (const q of polys) {
    const P = q.pts;
    const n = P.length;
    if (q.joint) {
      for (let i = 0; i < n; i++) add({ x1: P[i][0], y1: P[i][1], x2: P[(i + 1) % n][0], y2: P[(i + 1) % n][1] });
      continue;
    }
    const { hiF, loF } = q;
    for (const F of [hiF, loF]) for (let i = 0; i < F.length - 1; i++) add({ x1: F[i][0], y1: F[i][1], x2: F[i + 1][0], y2: F[i + 1][1] });
    // Stirnseiten: Ende hi → lo, Anfang lo → hi; an Öffnungen einer freistehenden Mauer am Teilpunkt (Türlinie) geteilt
    for (const [p, r, c, cut] of [[hiF.at(-1), loF.at(-1), q.mid[1], q.cut[1]], [loF[0], hiF[0], q.mid[0], q.cut[0]]]) {
      if (cut && q.lo < 0 && q.hi > 0) {
        add({ x1: p[0], y1: p[1], x2: c[0], y2: c[1] });
        add({ x1: c[0], y1: c[1], x2: r[0], y2: r[1] });
      } else add({ x1: p[0], y1: p[1], x2: r[0], y2: r[1] });
    }
  }
}

/**
 * Alle Wände als Strecken für die Lichtberechnung (Bögen als Vieleck). Türen, Fenster und die Lücken verfallener
 * Mauern lassen Licht durch. loops: zusätzliche geschlossene Linienzüge (Höhlenwände), werden vereinfacht übernommen.
 * Brüstungen und Relings (Wandart rail: freistehend, als Raumkante oder Kante eines Decks) halten Figuren auf, aber
 * nicht Licht und Sicht – sie fehlen hier, außer mit opts.rails (für die Räume zum Aufdecken).
 * Massive Mauern (thick) gehen als beide Mauerseiten samt Laibungen ein.
 */
export function wallSegments(rooms, inner, openings, loops = [], innerCuts = [], opts = {}) {
  const o = buildingOutline(rooms);
  const out = [];
  const add = (s) => out.push([s.x1, s.y1, s.x2, s.y2].map((v) => Math.round(v * 10) / 10));
  const ruin = (p) => isRuinWall(rooms, (p.x1 + p.x2) / 2, (p.y1 + p.y2) / 2);
  // massive Mauern kommen unten als Vielecke dazu: Umrissstücke mit thick und Außenseite, Bögen mit thick, freistehende
  const thickPiece = (w) => (w.out || w.r ? w.thick > 0 : wallThick(w) > 0);
  const keep = (w) => (opts.rails || !(w.rail || w.kind === 'rail')) && !thickPiece(w);
  for (const s of o.segs) if (!s.hull && keep(s)) for (const p of wallPieces(s, openings, true)) (ruin(p) ? ruinPieces(p) : [p]).forEach(add);
  // Durchgänge der Burgteile (Torhaus, Pforte) öffnen nur freistehende Mauern
  const innerOpen = innerCuts.length ? [...openings, ...innerCuts] : openings;
  for (const s of inner) if (!wallArc(s) && keep(s)) wallPieces(s, innerOpen, true).forEach(add);
  if (hasThick(rooms, inner)) massEdges(massPolys(rooms, inner, openings, { windows: true, cuts: innerCuts, ruin: opts.ruin !== false, outline: o }), add);
  // Schiffsrümpfe: Bordwand (und mit opts.rails die Reling) als dichter Linienzug, ohne Pforten, Türen und Lücken
  for (const r of rooms) {
    if (r.k !== 'hull') continue;
    for (const e of hullGeom(r).edges) {
      if (e.kind === 'rail' && !opts.rails) continue;
      for (const pl of hullPieces(r, e, openings, true)) {
        // geschlossener Zug (Anfang = Ende): in zwei Hälften vereinfachen, sonst fiele er zu einem Punkt zusammen
        const m = pl.length >> 1;
        const ring = pl.length > 3 && Math.hypot(pl[0][0] - pl.at(-1)[0], pl[0][1] - pl.at(-1)[1]) < 0.5;
        const pts = ring ? [...simplify(pl.slice(0, m + 1), 1.2), ...simplify(pl.slice(m), 1.2).slice(1)] : simplify(pl, 1.2);
        for (let i = 0; i < pts.length - 1; i++) add({ x1: pts[i][0], y1: pts[i][1], x2: pts[i + 1][0], y2: pts[i + 1][1] });
      }
    }
  }
  const straight = out.flatMap(([x1, y1, x2, y2]) => [[x1, y1], [x2, y2]]);
  const heft = new Set(); // Stoßpunkte gerade Wand – Bogen
  // gebogene Mauern wie runde Räume: in kurze Stücke zerlegt (verfallen können sie nicht)
  const bent = inner.filter(keep).map(wallArc).filter(Boolean);
  for (const c of [...o.arcs.filter(keep), ...bent]) {
    const own = bent.includes(c);
    for (const a of arcPieces(c, own ? innerOpen : openings, true).flatMap((q) => (!own && isRuinWall(rooms, q.cx + Math.cos((q.a0 + q.a1) / 2) * q.r, q.cy + Math.sin((q.a0 + q.a1) / 2) * q.r) ? ruinArcPieces(q) : [q]))) {
      const n = Math.max(2, Math.ceil(((a.a1 - a.a0) * a.r) / 24));
      // Bogenenden an die anschließende gerade Wand heften – sonst bliebe ein Spalt, durch den Licht fällt
      const at = (t, end) => {
        const p = [a.cx + Math.cos(t) * a.r, a.cy + Math.sin(t) * a.r];
        if (!end) return p;
        let best = null;
        for (const q of straight) {
          const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if (d < 12 && (!best || d < best.d)) best = { d, q };
        }
        if (best) heft.add(best.q.join());
        return best ? best.q : p;
      };
      for (let i = 0; i < n; i++) {
        const p0 = at(a.a0 + ((a.a1 - a.a0) * i) / n, i === 0);
        const p1 = at(a.a0 + ((a.a1 - a.a0) * (i + 1)) / n, i === n - 1);
        // An den Enden ein halbes Pixel über die Fuge hinaus: ein Strahl genau durch den Stoßpunkt zweier Bögen (spitze
        // Ecke) träfe sonst nur Endpunkte und schlüpfte hindurch
        const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
        const ex = ((p1[0] - p0[0]) / L) * 0.6;
        const ey = ((p1[1] - p0[1]) / L) * 0.6;
        const s0 = i === 0 && !a.full && !heft.has(p0.join()) ? [p0[0] - ex, p0[1] - ey] : p0;
        const s1 = i === n - 1 && !a.full && !heft.has(p1.join()) ? [p1[0] + ex, p1[1] + ey] : p1;
        add({ x1: s0[0], y1: s0[1], x2: s1[0], y2: s1[1] });
      }
    }
  }
  // Stoß gerade Wand – Bogen: ein winziges Dreieck um den Stoßpunkt. Ein Strahl fast längs des Bogens glitte sonst
  // (gerundet) genau am Stoßpunkt zwischen beiden Enden hindurch; die Enden selbst bleiben gemeinsam.
  for (const key of heft) {
    const [px, py] = key.split(',').map(Number);
    const v = [0.4, 2.494, 4.588].map((t) => [Math.round((px + Math.cos(t) * 0.7) * 10) / 10, Math.round((py + Math.sin(t) * 0.7) * 10) / 10]);
    for (let i = 0; i < 3; i++) add({ x1: v[i][0], y1: v[i][1], x2: v[(i + 1) % 3][0], y2: v[(i + 1) % 3][1] });
  }
  for (const loop of loops) {
    // Geschlossener Zug: in zwei Hälften vereinfachen (Anfang = Ende ergäbe sonst eine Strecke der Länge null)
    const m = loop.length >> 1;
    const pts = [...simplify(loop.slice(0, m + 1), 5), ...simplify([...loop.slice(m), loop[0]], 5).slice(1)];
    for (let i = 0; i < pts.length - 1; i++) add({ x1: pts[i][0], y1: pts[i][1], x2: pts[i + 1][0], y2: pts[i + 1][1] });
  }
  return out;
}

/**
 * Räume zum raumweisen Aufdecken: Flächen, die von Wänden rundum eingeschlossen sind (Türen und Fenster gelten als zu,
 * verfallene Mauern als ganz). Jede Fläche reicht etwas über ihre Wände hinaus, damit Mauer und Türrahmen mit erscheinen.
 * Liefert [{ id, pts: [x, y, …] }]; das Freie rund um die Gebäude ist kein Raum.
 */
export function roomZones(rooms, inner, loops, W, H, g = 10) {
  // Brüstungen und Relings begrenzen Räume (ein Deck, ein Balkon), auch wenn sie das Licht durchlassen
  const flat = rooms.map((r) => ({ ...r, ruin: false }));
  // Massive Mauern sind voll: in ihnen liegt kein Raum, ihr Mauerwerk gehört je zur Hälfte zu den Räumen daneben
  const solid = hasThick(flat, inner) ? massPolys(flat, inner, [], { ruin: false }) : [];
  return zonesFromSegments(wallSegments(flat, inner, [], loops, [], { rails: true }), W, H, g, CELL, 0.3, solid);
}

/**
 * Wie roomZones, aus fertigen Wandstrecken [[x1, y1, x2, y2], …] – etwa einer eingelesenen Karte; cell = Pixel je Feld.
 * solid: Vielecke aus massivem Mauerwerk ({ pts }) – dort liegt kein Raum; jede Mauerzelle geht an die nächste Fläche
 * (Räume decken so ihre Hälfte der Mauer mit auf).
 */
export function zonesFromSegments(segs, W, H, g = 10, cell = CELL, minCells = 0.3, solid = []) {
  const gw = Math.ceil(W / g) + 2;
  const gh = Math.ceil(H / g) + 2;
  const wall = new Uint8Array(gw * gh);
  for (const [x1, y1, x2, y2] of segs) {
    const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / (g / 3)));
    for (let i = 0; i <= n; i++) {
      const x = x1 + ((x2 - x1) * i) / n;
      const y = y1 + ((y2 - y1) * i) / n;
      // Die Wand liegt auf der Gitterlinie: beide angrenzenden Zellen sperren, sonst sickert die Füllung schräg durch
      for (const [ox, oy] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) {
        const cx = Math.floor(x / g + ox) + 1;
        const cy = Math.floor(y / g + oy) + 1;
        if (cx >= 0 && cy >= 0 && cx < gw && cy < gh) wall[cy * gw + cx] = 1;
      }
    }
  }
  // Mauerwerk: Zellen, deren Mitte (oder ein Punkt knapp daneben) im Vieleck liegt
  const mass = solid.length ? new Uint8Array(gw * gh) : null;
  for (const q of solid) {
    const xs = q.pts.map((p) => p[0]);
    const ys = q.pts.map((p) => p[1]);
    const i0 = Math.max(-1, Math.floor(Math.min(...xs) / g) - 1);
    const i1 = Math.min(gw - 2, Math.ceil(Math.max(...xs) / g) + 1);
    const j0 = Math.max(-1, Math.floor(Math.min(...ys) / g) - 1);
    const j1 = Math.min(gh - 2, Math.ceil(Math.max(...ys) / g) + 1);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5) * g;
        const y = (j + 0.5) * g;
        if (inPoly(q.pts, x, y) || inPoly(q.pts, x - 0.7 * g, y) || inPoly(q.pts, x + 0.7 * g, y) || inPoly(q.pts, x, y - 0.7 * g) || inPoly(q.pts, x, y + 0.7 * g)) {
          const c = (j + 1) * gw + i + 1;
          mass[c] = 1;
          if (inPoly(q.pts, x, y)) wall[c] = 1;
        }
      }
    }
  }
  const label = new Int32Array(gw * gh);
  const regions = [];
  let next = 0;
  for (let start = 0; start < gw * gh; start++) {
    if (wall[start] || label[start]) continue;
    const id = ++next;
    const cells = [start];
    label[start] = id;
    let outside = false;
    for (let k = 0; k < cells.length; k++) {
      const c = cells[k];
      const x = c % gw;
      const y = (c - x) / gw;
      if (x === 0 || y === 0 || x === gw - 1 || y === gh - 1) outside = true;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        const q = ny * gw + nx;
        if (wall[q] || label[q]) continue;
        label[q] = id;
        cells.push(q);
      }
    }
    regions.push({ cells, outside, n0: cells.length });
  }
  if (mass) {
    // Mauerzellen an die nächste Fläche verteilen (Breitensuche von allen Flächen zugleich)
    const queue = [];
    for (let c = 0; c < gw * gh; c++) if (label[c]) queue.push(c);
    for (let k = 0; k < queue.length; k++) {
      const c = queue[k];
      const x = c % gw;
      const y = (c - x) / gw;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        const q = ny * gw + nx;
        if (!mass[q] || label[q]) continue;
        label[q] = label[c];
        regions[label[c] - 1].cells.push(q);
        queue.push(q);
      }
    }
  }
  const zones = [];
  for (const { cells, outside, n0 } of regions) {
    // auch ein Raum von einem Feld (Zelle, Wandschrank) zählt: seine Wände sperren schon die Hälfte seiner Fläche
    if (outside || n0 * g * g < cell * cell * minCells) continue;
    // Fläche wachsen lassen und als Umriss fassen: weit (über die Wand hinaus, zum Aufdecken) und knapp (bis zur
    // Wandmitte, für „nur innen dunkel“)
    const pad = 4;
    const fw = gw + 2 * pad;
    const outline = (grow) => {
      const F = new Float32Array(fw * (gh + 2 * pad));
      for (const c of cells) {
        const x = c % gw;
        const y = (c - x) / gw;
        for (let dy = -grow; dy <= grow; dy++) for (let dx = -grow; dx <= grow; dx++) F[(y + dy + pad) * fw + x + dx + pad] = 1;
      }
      const rings = marchingSquares(F, fw, gh + 2 * pad, 0.5).sort((a, b) => Math.abs(polyArea(b)) - Math.abs(polyArea(a)));
      const flat = (ring0) => {
        const ring = ring0.map(([x, y]) => [(x - pad - 1 + 0.5) * g, (y - pad - 1 + 0.5) * g]);
        const m = ring.length >> 1;
        const pts = [...simplify(ring.slice(0, m + 1), g * 0.45), ...simplify([...ring.slice(m), ring[0]], g * 0.45).slice(1, -1)];
        return pts.length >= 3 ? pts.flatMap(([x, y]) => [Math.round(Math.max(0, Math.min(W, x))), Math.round(Math.max(0, Math.min(H, y)))]) : null;
      };
      const pts = rings.length ? flat(rings[0]) : null;
      if (!pts) return null;
      // Weitere Ringe sind Löcher: ein Gang rund um eine Kammer deckt die Kammer nicht mit auf
      const holes = rings.slice(1).filter((r) => Math.abs(polyArea(r)) * g * g > cell * cell * 0.2).map(flat).filter(Boolean);
      return { pts, holes };
    };
    // weit: über die Wand hinaus (zum Aufdecken); knapp: bis zur Wandmitte (Treffer und „nur innen dunkel“)
    const wide = outline(2);
    if (wide) zones.push({ id: `z${zones.length + 1}`, pts: wide.pts, ...(wide.holes.length ? { holes: wide.holes } : {}), in: outline(1)?.pts || wide.pts });
  }
  return zones;
}

// --- Schiffsrumpf -------------------------------------------------------------------------------------------------------
// Ein Rumpf (Raum k: 'hull') setzt sich aus Bug + n Mittelstücken (je zwei Felder, gleiche Breite) + Heck zusammen.
// Bug und Heck wachsen mit der Breite, nicht mit der Länge – länger wird ein Schiff nur durch weitere Mittelstücke, so
// wirken die Enden nie gestreckt. Die Form des Umrisses folgt Draufsichten echter Schiffe (halbe Breite an fünf
// Stationen je Ende). Felder des Raums:
//   x, y   Vorsteven (Bugspitze auf der Mittellinie), rot   Richtung des Bugs in Grad (0 = nach oben, 90 = nach rechts)
//   beam   größte Breite in px (halbe Felder), n   Zahl der Mittelstücke, bow / stern   Form (HULL_BOWS / HULL_STERNS)
//   taper  false: Mittelstücke ganz parallel (Lastkahn, Galeere); sonst laufen die äußeren ab drei Stück leicht ein
//   wall   Kante: 'rail' (Reling – hält auf, Sicht frei), 'hull' (Bordwand – sperrt auch Licht), 'none'
//   part   'fore' | 'aft' mit len (px): nur der vordere bzw. hintere Teil (Back, Achterdeck, Poop)
//   inset  px: Deck an allen Seiten eingerückt (Einzug des Rumpfs nach oben, schmalerer Laderaum)
//   encl   [vorn, hinten] px: so weit von Bug und Heck ist die Seite geschlossene Bordwand und das Deck überdacht
//          (Raum unter der Back bzw. dem Achterdeck)
//   ruin   Wrack: Reling und Bordwand mit Lücken

const HALF_CELL = CELL / 2;
/** Bugformen: k = Länge in Breiten, st = halbe Breite (Anteil) an fünf Stationen vom Steven zur Mitte. */
export const HULL_BOWS = {
  pointed: { k: 1.5, st: [0, 0.45, 0.75, 0.93, 1] }, // Doppelender: Langschiff, Knorr
  cog: { k: 0.95, st: [0, 0.55, 0.8, 0.94, 1] }, // gerader, geneigter Steven
  fine: { k: 1.1, st: [0, 0.5, 0.78, 0.93, 1] }, // Karavelle
  bluff: { k: 0.9, st: [0, 0.6, 0.85, 0.96, 1] }, // Karacke, Nao: runder, völliger Bug
  galleon: { k: 1.1, st: [0, 0.5, 0.8, 0.94, 1] },
  full: { k: 0.8, st: [0.2, 0.62, 0.86, 0.96, 1] }, // Linienschiff: stumpfer Bug mit flachem Schott
  ram: { k: 1.5, st: [0, 0.5, 0.8, 0.95, 1] }, // Galeere
  pram: { k: 0.5, st: [0.7, 0.86, 0.95, 0.99, 1] }, // Prahm: eckig, schräg
  barge: { k: 1, st: [0.15, 0.6, 0.85, 0.97, 1] }, // römischer Flusskahn
  airship: { k: 1.2, st: [0, 0.5, 0.8, 0.95, 1] },
  boat: { k: 1.3, st: [0, 0.5, 0.8, 0.95, 1] }, // Ruderboot
};
/** Heckformen: wie HULL_BOWS, Stationen vom Heckende zur Mitte. */
export const HULL_STERNS = {
  pointed: { k: 1.5, st: [0, 0.45, 0.75, 0.93, 1] },
  post: { k: 0.75, st: [0.2, 0.6, 0.82, 0.95, 1] }, // Kogge: gerader Achtersteven mit Ruder
  transom: { k: 0.9, st: [0.5, 0.72, 0.87, 0.96, 1] }, // flacher Spiegel
  round: { k: 1, st: [0.6, 0.78, 0.9, 0.97, 1] }, // Karacke
  galleon: { k: 1, st: [0.6, 0.76, 0.88, 0.96, 1] },
  full: { k: 1.2, st: [0.55, 0.72, 0.86, 0.95, 1] },
  galley: { k: 1.2, st: [0.2, 0.55, 0.8, 0.95, 1] },
  pram: { k: 0.5, st: [0.7, 0.86, 0.95, 0.99, 1] },
  barge: { k: 1, st: [0.15, 0.6, 0.85, 0.97, 1] },
  airship: { k: 0.8, st: [0.3, 0.6, 0.82, 0.95, 1] },
  boat: { k: 0.9, st: [0.55, 0.75, 0.9, 0.97, 1] },
};
/**
 * Schiffsarten: Bug, Heck, ob die Mittelstücke einlaufen, und spielbare Größen [Breite in px, Mittelstücke]
 * (echte Breiten, sehr schmale Rümpfe auf mindestens drei Felder Deck verbreitert).
 */
export const SHIP_TYPES = {
  boat: { bow: 'boat', stern: 'boat', taper: false, sizes: { S: [70, 0], M: [105, 1], L: [105, 2] } },
  barge: { bow: 'pram', stern: 'pram', taper: false, sizes: { S: [210, 4], M: [245, 6], L: [280, 8] } },
  longship: { bow: 'pointed', stern: 'pointed', sizes: { S: [210, 1], M: [245, 3], L: [245, 5] } },
  cog: { bow: 'cog', stern: 'post', sizes: { S: [280, 2], M: [350, 3], L: [420, 4] } },
  caravel: { bow: 'fine', stern: 'transom', sizes: { S: [210, 2], M: [245, 3], L: [315, 3] } },
  carrack: { bow: 'bluff', stern: 'round', sizes: { S: [280, 3], M: [385, 4], L: [525, 6] } },
  galleon: { bow: 'galleon', stern: 'galleon', sizes: { S: [315, 5], M: [455, 6], L: [525, 7], XL: [735, 8] } },
  galley: { bow: 'ram', stern: 'galley', taper: false, sizes: { S: [210, 5], M: [245, 10], L: [280, 14] } },
  airship: { bow: 'airship', stern: 'airship', sizes: { S: [245, 3], M: [280, 4], L: [385, 5] } },
};

/** Monotone kubische Kurve durch (xs, ys) (Fritsch–Carlson): kein Überschwingen über die Stützwerte. */
function monotone(xs, ys) {
  const n = xs.length;
  if (n === 1) return () => ys[0];
  const m = [];
  for (let i = 0; i < n - 1; i++) m.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  const t = new Array(n);
  t[0] = m[0];
  t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = t[i + 1] = 0;
      continue;
    }
    const a = t[i] / m[i];
    const b = t[i + 1] / m[i];
    const q = a * a + b * b;
    if (q > 9) {
      const k = 3 / Math.sqrt(q);
      t[i] = k * a * m[i];
      t[i + 1] = k * b * m[i];
    }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const s = (x - xs[i]) / h;
    const s2 = s * s;
    const s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * ys[i] + (s3 - 2 * s2 + s) * h * t[i] + (-2 * s3 + 3 * s2) * ys[i + 1] + (s3 - s2) * h * t[i + 1];
  };
}

/** Maße eines Rumpfs: Breite B, Mittelstücke n, Längen von Bug, Mitte und Heck, Gesamtlänge L (alles px). */
export function hullDims(r) {
  const B = Math.max(CELL, Math.min(40 * CELL, Math.round(hullNum(r.beam, 4 * CELL) / HALF_CELL) * HALF_CELL));
  const n = Math.max(0, Math.min(40, Math.round(hullNum(r.n, 3))));
  const bf = Object.hasOwn(HULL_BOWS, r.bow) ? HULL_BOWS[r.bow] : HULL_BOWS.fine;
  const sf = Object.hasOwn(HULL_STERNS, r.stern) ? HULL_STERNS[r.stern] : HULL_STERNS.transom;
  const q = (v) => Math.max(HALF_CELL, Math.round(v / HALF_CELL) * HALF_CELL);
  const bowLen = q(bf.k * B);
  const sternLen = q(sf.k * B);
  const midLen = n * 2 * CELL;
  return { B, n, bf, sf, bowLen, midLen, sternLen, L: bowLen + midLen + sternLen };
}

/** Zahl aus einem Rumpffeld (fremde Dateien: Text, null …), sonst def. */
const hullNum = (v, def) => (typeof v === 'number' && Number.isFinite(v) ? v : def);
/**
 * Rumpf aus einer fremden Szene bereinigen: bekannte Formen, Zahlen begrenzt, unbekannte Kanten- und Teilangaben
 * entfernt. Liefert den Raum (andere Raumformen unverändert) oder null, wenn er keine Lage hat.
 */
export function cleanHullRoom(r) {
  if (r?.k !== 'hull') return r;
  if (!Number.isFinite(r.x) || !Number.isFinite(r.y)) return null;
  const q = { ...r };
  q.rot = ((hullNum(r.rot, 0) % 360) + 360) % 360;
  q.beam = Math.max(CELL, Math.min(40 * CELL, hullNum(r.beam, 4 * CELL)));
  q.n = Math.max(0, Math.min(40, Math.round(hullNum(r.n, 3))));
  if (!Object.hasOwn(HULL_BOWS, r.bow)) q.bow = 'fine';
  if (!Object.hasOwn(HULL_STERNS, r.stern)) q.stern = 'transom';
  if (r.taper !== false) delete q.taper;
  if (!['rail', 'hull', 'none'].includes(r.wall)) delete q.wall;
  if (r.part !== 'fore' && r.part !== 'aft') (delete q.part, delete q.len);
  else q.len = Math.max(HALF_CELL, Math.min(200 * CELL, hullNum(r.len, 4 * CELL)));
  if (r.inset != null) q.inset = Math.max(0, Math.min(q.beam / 2, hullNum(r.inset, 0)));
  if (r.encl != null) {
    const e = Array.isArray(r.encl) ? r.encl.slice(0, 2).map((v) => Math.max(0, Math.min(200 * CELL, hullNum(v, 0)))) : [];
    if (e.length === 2 && (e[0] || e[1])) q.encl = e;
    else delete q.encl;
  }
  if (typeof r.ship !== 'string' || !Object.hasOwn(SHIP_TYPES, r.ship)) delete q.ship;
  return q;
}

/** Abstand eines Punkts zum Rand eines Vielecks. */
export function polyDist(pts, x, y) {
  let d = Infinity;
  for (let i = 0, n = pts.length; i < n; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % n];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const u = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
    d = Math.min(d, Math.hypot(x1 + dx * u - x, y1 + dy * u - y));
  }
  return d;
}

/** Kantenzug mit Bogenlängen: { pts, kind, closed, len: [0, …], L }. */
function edgeOf(pts, kind, closed) {
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, kind, closed, len, L: len[len.length - 1] };
}

function buildHull(r) {
  const D = hullDims(r);
  const { B, n, bf, sf, bowLen, midLen, sternLen, L } = D;
  const tf = r.taper !== false && n >= 3 ? 0.98 : 1;
  const us = [];
  const fs = [];
  const push = (u, f) => {
    if (us.length && Math.abs(u - us[us.length - 1]) < 0.5) return;
    us.push(u);
    fs.push(f);
  };
  for (let i = 0; i <= 4; i++) push((bowLen * i) / 4, bf.st[i] * tf);
  for (let j = 1; j < 2 * n; j++) push(bowLen + j * CELL, tf < 1 ? Math.min(1, tf + ((1 - tf) * Math.min(j, 2 * n - j)) / 2) : 1);
  for (let i = 4; i >= 0; i--) push(L - (sternLen * i) / 4, sf.st[i] * tf);
  const frac = monotone(us, fs);
  const hb = (u) => (frac(u) * B) / 2;
  const inset = Math.max(0, Math.min(B / 2, hullNum(r.inset, 0)));
  const h = (u) => hb(u) - inset;
  const len = Math.max(HALF_CELL, Math.min(L, hullNum(r.len, L) || L));
  let ua = r.part === 'aft' ? L - len : 0;
  let ub = r.part === 'fore' ? len : L;
  // Enden mit zu wenig Breite (eingerücktes Deck an einem spitzen Ende) nach innen schieben
  const MIN = 6;
  const okEnd = (u, real) => h(u) >= MIN || (real && !inset && h(u) >= 0);
  const refine = (bad, good) => {
    for (let k = 0; k < 24; k++) {
      const m = (bad + good) / 2;
      if (h(m) >= MIN) good = m;
      else bad = m;
    }
    return good;
  };
  if (!okEnd(ua, ua === 0)) {
    let u = ua;
    while (u < ub && h(u) < MIN) u += 4;
    ua = u >= ub ? ub : refine(u - 4, u);
  }
  if (!okEnd(ub, ub === L)) {
    let u = ub;
    while (u > ua && h(u) < MIN) u -= 4;
    ub = u <= ua ? ua : refine(u + 4, u);
  }
  const rad = (hullNum(r.rot, 0) * Math.PI) / 180;
  const fx = Math.round(Math.sin(rad) * 1e9) / 1e9; // Richtung des Bugs
  const fy = Math.round(-Math.cos(rad) * 1e9) / 1e9;
  const sx = -fy; // Steuerbord (rechts, mit Blick nach vorn)
  const sy = fx;
  const r1 = (v) => Math.round(v * 10) / 10;
  const X0 = hullNum(r.x, 0);
  const Y0 = hullNum(r.y, 0);
  const world = (u, v) => [r1(X0 - u * fx + v * sx), r1(Y0 - u * fy + v * sy)];
  const local = (x, y) => {
    const dx = x - X0;
    const dy = y - Y0;
    return [-(dx * fx + dy * fy), dx * sx + dy * sy];
  };
  const [ef, ea] = Array.isArray(r.encl) ? [0, 1].map((i) => Math.max(0, hullNum(r.encl[i], 0))) : [0, 0];
  const g = { r, ...D, hb, h, inset, ua, ub, ef, ea, world, local, fwd: [fx, fy], stb: [sx, sy], stem: world(0, 0), sternPt: world(L, 0), mid: world((ua + ub) / 2, 0), poly: [], edges: [], box: [X0, Y0, 0, 0] };
  if (ub - ua < 2) return g;
  // Stützstellen entlang des Kiels: an den gekrümmten Enden dicht, in der Mitte je halbes Feld
  const set = new Set([ua, ub]);
  const add = (u) => u > ua + 0.5 && u < ub - 0.5 && set.add(Math.round(u * 10) / 10);
  for (let u = 0, st = Math.max(6, bowLen / 22); u < bowLen; u += st) add(u);
  for (let u = bowLen; u <= L - sternLen + 0.1; u += HALF_CELL) add(u);
  for (let u = L - sternLen, st = Math.max(6, sternLen / 22); u <= L; u += st) add(u);
  if (ef) add(ef);
  if (ea) add(L - ea);
  const ul = [...set].sort((a, b) => a - b);
  const hw = ul.map((u) => Math.max(0, h(u)));
  // Umriss: Steuerbord vom Bug zum Heck, Backbord zurück; spitze Enden haben nur einen Punkt
  const verts = [];
  ul.forEach((u, i) => verts.push({ u, side: 1, p: world(u, hw[i]) }));
  for (let i = ul.length - 1; i >= 0; i--) {
    if (hw[i] < 0.5 && (i === 0 || i === ul.length - 1)) continue; // Spitze schon auf Steuerbord
    verts.push({ u: ul[i], side: -1, p: world(ul[i], -hw[i]) });
  }
  g.poly = verts.map((q) => q.p);
  const xs = g.poly.map((p) => p[0]);
  const ys = g.poly.map((p) => p[1]);
  g.box = [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  // Art jedes Kantenstücks: Seiten nach wall, unter Back und Achterdeck (encl) Bordwand
  const wall = r.wall === 'hull' ? 'hull' : r.wall === 'none' ? null : 'rail';
  const kindAt = (u) => (u < ef - 0.01 || u > L - ea + 0.01 ? 'hull' : wall);
  const nv = verts.length;
  const kinds = verts.map((a, i) => {
    const b = verts[(i + 1) % nv];
    return kindAt((a.u + b.u) / 2);
  });
  const runs = [];
  const startAt = kinds.findIndex((k, i) => k !== kinds[(i - 1 + nv) % nv]);
  if (startAt < 0) {
    if (kinds[0]) runs.push(edgeOf([...g.poly, g.poly[0]], kinds[0], true));
  } else {
    let cur = null;
    for (let k = 0; k < nv; k++) {
      const i = (startAt + k) % nv;
      if (!cur || kinds[i] !== cur.kind) {
        if (cur?.kind) runs.push(edgeOf(cur.pts, cur.kind, false));
        cur = { kind: kinds[i], pts: [verts[i].p] };
      }
      cur.pts.push(verts[(i + 1) % nv].p);
    }
    if (cur?.kind) runs.push(edgeOf(cur.pts, cur.kind, false));
  }
  g.edges = runs;
  return g;
}

const hullCache = new WeakMap();
/**
 * Geometrie eines Rumpfs (zwischengespeichert): Maße (hullDims), hb(u) halbe Rumpfbreite und h(u) halbe Deckbreite
 * an der Stelle u (px vom Vorsteven nach achtern), Deck von ua bis ub, world(u, v) / local(x, y) (v > 0 = Steuerbord),
 * poly (Umriss des Decks), edges (Kantenzüge { pts, kind: 'rail' | 'hull', closed, len, L }), box, mid, stem, sternPt.
 */
export function hullGeom(r) {
  const key = `${r.x}|${r.y}|${r.rot || 0}|${r.beam}|${r.n}|${r.bow}|${r.stern}|${r.taper}|${r.part}|${r.len}|${r.inset}|${r.encl}|${r.wall}`;
  const c = hullCache.get(r);
  if (c && c.key === key) return c.g;
  const g = buildHull(r);
  hullCache.set(r, { key, g });
  return g;
}

function inHull(r, x, y, m = 0) {
  const g = hullGeom(r);
  const [bx, by, bw, bh] = g.box;
  const grow = Math.max(0, -m);
  if (x < bx - grow || y < by - grow || x > bx + bw + grow || y > by + bh + grow || g.poly.length < 3) return false;
  const inside = inPoly(g.poly, x, y);
  if (!m) return inside;
  const d = polyDist(g.poly, x, y);
  return m > 0 ? inside && d > m : inside || d < -m;
}

/** Ist das Deck an der Stelle überdacht? Unterdecks (Bordwand) ganz, offene Decks nur unter Back und Achterdeck. */
export function hullCovered(r, x, y) {
  if (r.wall === 'hull') return true;
  const g = hullGeom(r);
  const [u] = g.local(x, y);
  return (g.ef > 0 && u < g.ef) || (g.ea > 0 && u > g.L - g.ea);
}

/** Nächste Stelle eines Kantenzugs zu (x, y): { s (Bogenlänge), d (Abstand), x, y, i (Stück) }. */
export function edgeNearest(e, x, y) {
  let best = { s: 0, d: Infinity, x: e.pts[0][0], y: e.pts[0][1], i: 0 };
  for (let i = 0; i < e.pts.length - 1; i++) {
    const [x1, y1] = e.pts[i];
    const dx = e.pts[i + 1][0] - x1;
    const dy = e.pts[i + 1][1] - y1;
    const L2 = dx * dx + dy * dy;
    const t = L2 ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / L2)) : 0;
    const px = x1 + dx * t;
    const py = y1 + dy * t;
    const d = Math.hypot(px - x, py - y);
    if (d < best.d) best = { s: e.len[i] + Math.sqrt(L2) * t, d, x: px, y: py, i };
  }
  return best;
}
/** Punkt und Richtung (Winkel) eines Kantenzugs bei der Bogenlänge s. */
export function edgeAt(e, s) {
  s = Math.max(0, Math.min(e.L, s));
  let i = 1;
  while (i < e.len.length - 1 && e.len[i] < s) i++;
  const a = e.pts[i - 1];
  const b = e.pts[i];
  const t = (s - e.len[i - 1]) / (e.len[i] - e.len[i - 1] || 1);
  return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, a: Math.atan2(b[1] - a[1], b[0] - a[0]) };
}
/** Teilzüge eines Kantenzugs zwischen den Bogenlängen spans = [[a, b], …]. */
function subLines(e, spans) {
  return spans.map(([a, b]) => {
    const out = [[edgeAt(e, a).x, edgeAt(e, a).y]];
    for (let i = 1; i < e.pts.length - 1; i++) if (e.len[i] > a && e.len[i] < b) out.push(e.pts[i]);
    const q = edgeAt(e, b);
    out.push([q.x, q.y]);
    return out;
  });
}
/** Lücken eines zerbrochenen Kantenzugs (Wrack) – fest an Raum und Kante, damit Bild und Licht dieselben haben. */
function hullBreaks(r, e, ei) {
  const { R, rnd } = rng(hashStr(`hr${r.id}|${ei}|${Math.round(e.L)}`));
  const out = [];
  for (let s = rnd(40, 160); s < e.L - 20; s += rnd(130, 320)) {
    const w = rnd(35, 100) * (R() < 0.25 ? 1.6 : 1);
    out.push([s, s + w]);
    s += w;
  }
  return out;
}
/**
 * Was von einem Kantenzug stehen bleibt: Türen, Tore und Lücken (gap) öffnen ihn, mit windows = true auch Fenster
 * (Stückpforten, fürs Licht); ein Wrack (ruin) hat dazu Bruchstellen. Liefert Linienzüge [[x, y], …].
 */
export function hullPieces(r, e, openings = [], windows = false) {
  const cuts = [];
  for (const o of openings) {
    if (o.k !== 'door' && o.k !== 'gate' && o.k !== 'cut' && o.k !== 'gap' && !windows) continue;
    const p = edgeNearest(e, o.x, o.y);
    if (p.d >= 8) continue;
    cuts.push([p.s - o.w / 2, p.s + o.w / 2]);
    if (e.closed) cuts.push([p.s - o.w / 2 - e.L, p.s + o.w / 2 - e.L], [p.s - o.w / 2 + e.L, p.s + o.w / 2 + e.L]);
  }
  if (r.ruin) cuts.push(...hullBreaks(r, e, hullGeom(r).edges.indexOf(e)));
  return subLines(e, cuts.length ? cutSpans(e.L, cuts) : [[0, e.L]]);
}

/**
 * Lage eines Punkts relativ zum Rumpf, so dass er beim Ändern von Breite, Länge oder Form mitwandert: Abschnitt (Bug,
 * Mitte – vordere oder hintere Hälfte –, Heck, vor oder hinter dem Schiff) und quer dazu Abstand zur Kante (nahe der
 * Kante) oder Anteil an der halben Breite.
 */
export function hullAnchor(g, x, y) {
  const [u, v] = g.local(x, y);
  let a;
  if (u < 0) a = { s: 'B', d: u };
  else if (u < g.bowLen) a = { s: 'b', d: u / g.bowLen };
  else if (u <= g.bowLen + g.midLen) a = u - g.bowLen <= g.midLen / 2 ? { s: 'm', d: u - g.bowLen } : { s: 'n', d: g.bowLen + g.midLen - u };
  else if (u <= g.L) a = { s: 's', d: (g.L - u) / g.sternLen };
  else a = { s: 'S', d: u - g.L };
  const hu = Math.max(1, g.h(Math.max(0, Math.min(g.L, u))));
  // an der Kante (nur die äußere Hälfte; bei schmalen Rümpfen sonst jeder Punkt): Abstand zur Kante, sonst Anteil
  if (Math.abs(v) > Math.max(hu - CELL, hu / 2)) Object.assign(a, { side: Math.sign(v) || 1, e: hu - Math.abs(v) });
  else a.f = v / hu;
  return a;
}
/** Punkt zu einem Anker (hullAnchor) in einem (geänderten) Rumpf. */
export function hullPlace(g, a) {
  const u = a.s === 'B' ? a.d : a.s === 'b' ? a.d * g.bowLen : a.s === 'm' ? g.bowLen + Math.min(a.d, g.midLen) : a.s === 'n' ? g.bowLen + Math.max(0, g.midLen - a.d) : a.s === 's' ? g.L - a.d * g.sternLen : g.L + a.d;
  const hu = Math.max(1, g.h(Math.max(0, Math.min(g.L, u))));
  const v = a.side ? a.side * Math.max(0, hu - a.e) : a.f * hu;
  return g.world(u, v);
}
/** Drehwinkel (Grad) eines Teils, das an der Kante bei u auf der Seite side (±1) nach außen zeigt. */
export function hullOutRot(g, u, side) {
  const du = 2;
  let dh = (g.h(Math.min(g.L, u + du)) - g.h(Math.max(0, u - du))) / (2 * du);
  if (Math.abs(dh) < 0.06) dh = 0; // die leicht einlaufenden Mittelstücke zählen als gerade

  // örtliche Normale nach außen: (−h', 1) in (u, v), v auf der Seite side
  const nu = -dh;
  const nv = 1;
  const L = Math.hypot(nu, nv);
  const wx = (-nu * g.fwd[0] + side * nv * g.stb[0]) / L;
  const wy = (-nu * g.fwd[1] + side * nv * g.stb[1]) / L;
  return Math.round(((Math.atan2(wx, -wy) * 180) / Math.PI + 360) % 360);
}

// --- Szenen aus Vorlagen und Dateien ------------------------------------------------------------------------------------

const LISTS = ['water', 'paths', 'roads', 'dirt', 'grounds', 'high', 'cave', 'fields', 'rooms', 'walls', 'openings', 'objects', 'fills', 'labels'];
/** Was ein Obergeschoss (Eintrag in scene.uppers) enthält – Gelände, Größe und Umgebung gehören dem Erdgeschoss. */
export const UPPER_LISTS = ['rooms', 'walls', 'openings', 'objects', 'labels'];
/** Ein Untergeschoss (Eintrag in scene.lowers) liegt im Fels: dazu kommt Höhlenboden für Gänge und Kavernen. */
export const LOWER_LISTS = [...UPPER_LISTS, 'cave'];

/**
 * Wände im Spiel um Gegenstände, die wie ein geschlossenes Gebäude sperren (Katalogeintrag mit block, z. B. das Dach
 * eines Hauses, das man nicht betritt): der gedrehte Umriss sperrt Bewegung und Sicht. Ein Gegenstand mit open: true
 * sperrt nicht (etwa dasselbe Dach auf der Dachebene, auf der man läuft). size(o) → { w, h } in Kartenpixeln,
 * blocks(t) → sperrt dieser Katalogeintrag.
 * Liefert Wandstücke [x1, y1, x2, y2].
 */
export function blockWalls(objects, size, blocks) {
  const out = [];
  for (const o of objects || []) {
    if (o.open || !blocks(o.t)) continue;
    const sp = size(o);
    if (!sp?.w || !sp?.h) continue;
    // genau auf der Traufe: aneinanderstoßende Dächer lassen so keinen Spalt, durch den Licht in den Hof fällt
    const hw = Math.max(10, sp.w / 2);
    const hh = Math.max(10, sp.h / 2);
    const r = ((o.rot || 0) * Math.PI) / 180;
    const c = Math.cos(r);
    const s = Math.sin(r);
    const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => [o.x + x * c - y * s, o.y + x * s + y * c]);
    for (let k = 0; k < 4; k++) out.push([...pts[k], ...pts[(k + 1) % 4]].map((v) => Math.round(v * 10) / 10));
  }
  return out;
}
/** Beleuchtung einer neuen Karte (wie newMap in components.js). */
export const LIGHT_START = { enabled: false, ambient: 0.15 };
const lightSig = (l) => `${!!l?.enabled}|${l?.ambient ?? ''}`;

/**
 * Beleuchtung, die der Kartenbauer beim Übernehmen von selbst setzt (Dungeon und Höhle dunkel, Abend, Nacht).
 * cur: jetzige Beleuchtung, want: gewünschte Werte { enabled, ambient? }, first: erstes Übernehmen der Karte.
 * Gesetzt wird beim ersten Übernehmen, solange die Beleuchtung noch auf dem Startwert steht, und später, solange sie
 * so ist, wie sie von selbst gesetzt wurde (Signatur in auto). Liefert die neue Beleuchtung oder null (nichts ändern –
 * eine von Hand gesetzte Beleuchtung bleibt).
 */
export function autoLight(cur, want, first) {
  const fresh = first && (!cur || (!cur.auto && lightSig(cur) === lightSig(LIGHT_START)));
  const auto = !!cur?.auto && cur.auto === lightSig(cur);
  if (!fresh && !auto) return null;
  const next = { ...(cur || {}), ...want };
  if (!fresh && lightSig(next) === lightSig(cur)) return null;
  return { ...next, auto: lightSig(next) };
}

/**
 * Kartenart einer gebauten Karte nach dem Maßstab im Kartenbauer: Regionalkarte → Reise-/Weltkarte, Übersichtskarte
 * (Stadt, Dorf, Burg von außen) → Ortskarte, sonst Kampfkarte.
 */
export const builtMapKind = (scale) => (scale === 'region' ? 'world' : scale === 'overview' ? 'location' : 'battle');

/**
 * Kartenart beim Übernehmen im Kartenbauer: beim ersten Übernehmen und später, solange die Kartenart noch die ist, die
 * der Kartenbauer selbst gesetzt hat (autoKind). Hat die Spielleitung sie von Hand geändert, bleibt sie. Ältere gebaute
 * Karten (ohne autoKind, schon übernommen) bleiben ebenfalls, wie sie sind. Liefert { kind, autoKind } oder null.
 */
export function autoMapKind(map, scale, first) {
  const want = builtMapKind(scale);
  const auto = !!map?.autoKind && map.autoKind === map.kind;
  if (!first && !auto) return null;
  if (map?.kind === want && map?.autoKind === want) return null;
  return { kind: want, autoKind: want };
}

/**
 * Fremde Szene prüfen und bereinigen: Listen ergänzen, Größe begrenzen, unbekannte Gegenstände weglassen
 * (known(t) sagt, ob es den Katalogeintrag gibt). Liefert null, wenn es keine Szene ist.
 */
export function cleanScene(raw, known = () => true) {
  if (!raw || typeof raw !== 'object' || !(raw.cols > 0) || !(raw.rows > 0)) return null;
  const scene = JSON.parse(JSON.stringify(raw));
  scene.v = 1;
  scene.cols = Math.max(6, Math.min(80, Math.round(scene.cols)));
  scene.rows = Math.max(6, Math.min(80, Math.round(scene.rows)));
  if (scene.cols * scene.rows > 3600) scene.rows = Math.floor(3600 / scene.cols);
  for (const k of LISTS) scene[k] = Array.isArray(scene[k]) ? scene[k].filter((x) => x && typeof x === 'object') : [];
  scene.objects = scene.objects.filter((o) => known(o.t) && Number.isFinite(o.x) && Number.isFinite(o.y));
  // Obergeschosse von unten nach oben (höchstens vier), Untergeschosse von oben nach unten (höchstens drei); ein
  // einzelnes „upper“ älterer Stände zählt als erstes Obergeschoss
  const storeys = (raws, lists, max) => {
    const out = raws.slice(0, max).map((u) => {
      const st = {};
      for (const k of lists) st[k] = Array.isArray(u?.[k]) ? u[k].filter((x) => x && typeof x === 'object') : [];
      st.objects = st.objects.filter((o) => known(o.t) && Number.isFinite(o.x) && Number.isFinite(o.y));
      return st;
    });
    // leere Stockwerke am äußeren Ende fallen weg
    while (out.length && !lists.some((k) => out[out.length - 1][k].length)) out.pop();
    return out;
  };
  const uppers = storeys([...(scene.upper && typeof scene.upper === 'object' ? [scene.upper] : []), ...(Array.isArray(scene.uppers) ? scene.uppers : [])], UPPER_LISTS, 4);
  const lowers = storeys(Array.isArray(scene.lowers) ? scene.lowers : [], LOWER_LISTS, 3);
  delete scene.upper;
  if (uppers.length) scene.uppers = uppers;
  else delete scene.uppers;
  if (lowers.length) scene.lowers = lowers;
  else delete scene.lowers;
  scene.seed = Number.isFinite(scene.seed) ? scene.seed : 1;
  for (const st of [scene, ...(scene.uppers || []), ...(scene.lowers || [])]) st.rooms = st.rooms.map(cleanHullRoom).filter(Boolean);
  delete scene.meta;
  return scene;
}

/** Neue Kennungen für alles in der Szene (Verweise auf Füllbereiche bleiben stimmig) und ein neuer Zufallsstart. */
export function freshIds(scene, uid, random = Math.random) {
  const fills = new Map();
  for (const f of scene.fills) {
    const id = uid();
    fills.set(f.id, id);
    f.id = id;
  }
  // Räume merken ihre alte Kennung: eingerichtete Räume finden ihre Möbel darüber wieder
  const rooms = new Map();
  for (const r of scene.rooms) {
    const id = uid();
    rooms.set(r.id, id);
    r.id = id;
  }
  for (const k of ['walls', 'openings', 'labels', 'fields']) for (const x of scene[k] || []) x.id = uid();
  for (const o of scene.objects) {
    o.id = uid();
    if (o.theme) {
      if (rooms.has(o.theme)) o.theme = rooms.get(o.theme);
      else delete o.theme;
    }
    if (o.fill) {
      if (fills.has(o.fill)) o.fill = fills.get(o.fill);
      else delete o.fill;
    }
  }
  for (const floor of [...(scene.uppers || []), ...(scene.lowers || [])]) {
    // weiteres Stockwerk: eigene Räume und Möbel, keine Füllbereiche
    const up = new Map();
    for (const r of floor.rooms || []) {
      const id = uid();
      up.set(r.id, id);
      r.id = id;
    }
    for (const k of ['walls', 'openings', 'labels']) for (const x of floor[k] || []) x.id = uid();
    for (const o of floor.objects || []) {
      o.id = uid();
      delete o.fill;
      if (o.theme) {
        if (up.has(o.theme)) o.theme = up.get(o.theme);
        else delete o.theme;
      }
    }
    for (const [a, b] of up) rooms.set(a, b);
  }
  // Schiffsteile kennen ihr Schiff (o.ship = Kennung eines Rumpfs, auch auf einem anderen Stockwerk)
  for (const st of [scene, ...(scene.uppers || []), ...(scene.lowers || [])]) {
    for (const o of st.objects || []) {
      if (o.ship == null) continue;
      if (rooms.has(o.ship)) o.ship = rooms.get(o.ship);
      else delete o.ship;
    }
  }
  scene.seed = Math.floor(random() * 1e9);
  return scene;
}

// --- Füllbereiche -----------------------------------------------------------------------------------------------------

// Formen eines Füllbereichs: Rechteck { k: 'rect', x, y, w, h }, Ellipse { k: 'ellipse', cx, cy, rx, ry } oder Vieleck
// { k: 'poly', pts } (z. B. die Fläche innerhalb einer Stadtmauer)
const inShape = (s, x, y) => (s.k === 'rect' ? x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h : s.k === 'poly' ? inPoly(s.pts, x, y) : ((x - s.cx) / s.rx) ** 2 + ((y - s.cy) / s.ry) ** 2 <= 1);
export const shapeBox = (s) => {
  if (s.k === 'rect') return [s.x, s.y, s.w, s.h];
  if (s.k === 'poly') {
    const xs = s.pts.map((p) => p[0]);
    const ys = s.pts.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  }
  return [s.cx - s.rx, s.cy - s.ry, 2 * s.rx, 2 * s.ry];
};
/** Form eines Füllbereichs verschieben (alle Arten). */
export function moveShape(s, dx, dy) {
  if (s.k === 'rect') Object.assign(s, { x: s.x + dx, y: s.y + dy });
  else if (s.k === 'poly') s.pts = s.pts.map(([x, y]) => [x + dx, y + dy]);
  else Object.assign(s, { cx: s.cx + dx, cy: s.cy + dy });
}
/** Fläche einer Form. */
export const shapeArea = (s) => (s.k === 'rect' ? s.w * s.h : s.k === 'poly' ? Math.abs(polyArea(s.pts)) : Math.PI * s.rx * s.ry);

/** Was ein Füllbereich streut: Grunddurchmesser (bei 70 px je Feld), Größenstreuung, Abstand, Anteil je Sorte. */
export const FILL_KINDS = {
  trees: [['tree', 200, [0.75, 1.35], 0.36, 1]],
  bushes: [['bush', 90, [0.8, 1.2], 0.55, 1]],
  rocks: [['rock', 90, [0.5, 1.25], 0.9, 1]],
  mixed: [['tree', 200, [0.75, 1.35], 0.36, 1], ['bush', 90, [0.8, 1.2], 0.55, 0.45], ['rock', 90, [0.5, 1.1], 0.9, 0.2]],
  // Ruine: Mauerreste, Ecken, Säulenstümpfe, Geröll und Steine
  ruins: [['ruinWall', 210, [0.85, 1.1], 1.1, 0.45], ['ruinCorner', 170, [0.85, 1.05], 1.2, 0.22], ['pillarBroken', 110, [0.9, 1.1], 1.1, 0.25], ['rubble', 100, [0.8, 1.2], 0.9, 0.3], ['pebbles', 70, [0.8, 1.2], 0.8, 0.45]],
  // Totholz: kahle Bäume, Stämme, Stümpfe, Äste, Wurzeln, Farn
  deadwood: [['deadTree', 200, [0.6, 1], 0.8, 0.2], ['fallenLog', 170, [0.8, 1.2], 1, 0.3], ['stump', 150, [0.8, 1.3], 1, 0.3], ['deadwood', 180, [0.8, 1.1], 1, 0.3], ['roots', 200, [0.7, 1], 1, 0.25], ['fern', 120, [0.8, 1.3], 0.8, 0.5], ['leafPile', 170, [0.8, 1.2], 1, 0.2]],
  // Gräber: Grabsteine in lockeren Reihen, dazu Steine und Moos
  graves: [['gravestone', 90, [0.9, 1.1], 1.1, 1.4], ['pebbles', 70, [0.8, 1.1], 0.8, 0.3], ['mossPatch', 100, [0.7, 1.1], 0.9, 0.25]],
  // Sumpf: knorrige Bäume, kahle Bäume, Schilf, Pfützen, Seerosen auf dem Wasser
  swamp: [['tree', 200, [0.6, 1.05], 0.7, 0.16], ['deadTree', 200, [0.6, 0.95], 0.8, 0.12], ['bush', 90, [0.7, 1.1], 0.8, 0.18], ['reeds', 90, [0.7, 1.2], 0.6, 0.7], ['puddle', 130, [0.6, 1.2], 0.9, 0.5], ['lilypads', 110, [0.7, 1.1], 0.8, 0.6]],
};

/**
 * Außenseite geschlossener Mauerringe: Für jede Strecke, die zu einem geschlossenen Zug gehört, die Richtung nach außen
 * (Einheitsvektor). Offene Züge und Verzweigungen bleiben ohne Eintrag – dort stehen Zinnen auf beiden Seiten.
 * walls: [{ x1, y1, x2, y2 }], liefert Map(Strecke → [nx, ny]).
 */
export function ringOutsides(walls) {
  const key = (x, y) => `${Math.round(x)}|${Math.round(y)}`;
  const at = new Map();
  for (const w of walls) for (const k of [key(w.x1, w.y1), key(w.x2, w.y2)]) at.set(k, [...(at.get(k) || []), w]);
  const out = new Map();
  const seen = new Set();
  for (const first of walls) {
    if (seen.has(first)) continue;
    // dem Zug folgen, solange es an jedem Punkt genau eine Fortsetzung gibt
    const loop = [];
    let w = first;
    let from = key(first.x1, first.y1);
    let closed = false;
    for (let guard = 0; guard <= walls.length; guard++) {
      const a = key(w.x1, w.y1);
      const fwd = a === from;
      loop.push([w, fwd]);
      seen.add(w);
      const end = fwd ? key(w.x2, w.y2) : a;
      const next = (at.get(end) || []).filter((q) => q !== w);
      if (next.length !== 1) break;
      if (next[0] === first) {
        closed = (at.get(key(first.x1, first.y1)) || []).length === 2;
        break;
      }
      if (seen.has(next[0])) break;
      from = end;
      w = next[0];
    }
    if (!closed || loop.length < 3) continue;
    const pts = loop.map(([q, fwd]) => (fwd ? [q.x1, q.y1] : [q.x2, q.y2]));
    const cw = polyArea(pts) > 0;
    for (const [q, fwd] of loop) {
      const dx = (fwd ? 1 : -1) * (q.x2 - q.x1);
      const dy = (fwd ? 1 : -1) * (q.y2 - q.y1);
      const L = Math.hypot(dx, dy) || 1;
      out.set(q, cw ? [dy / L, -dx / L] : [-dy / L, dx / L]);
    }
  }
  return out;
}

/**
 * Linie rund um einen geschlossenen Mauerring, um dist nach außen versetzt (für einen Graben): Punkte des Zugs, zu dem
 * die Strecke seg gehört – oder null, wenn der Zug offen ist oder sich verzweigt.
 */
export function ringAround(walls, seg, dist) {
  const outs = ringOutsides(walls);
  if (!outs.has(seg)) return null;
  const key = (x, y) => `${Math.round(x)}|${Math.round(y)}`;
  // Ecken des Rings in Umlaufrichtung
  const pts = wallPoints(seg, 60);
  const used = new Set([seg]);
  for (let guard = 0; guard < walls.length; guard++) {
    const end = pts[pts.length - 1];
    const next = walls.find((w) => !used.has(w) && outs.has(w) && (key(w.x1, w.y1) === key(end[0], end[1]) || key(w.x2, w.y2) === key(end[0], end[1])));
    if (!next) break;
    used.add(next);
    const fwd = key(next.x1, next.y1) === key(end[0], end[1]);
    // gebogene Mauer: Zwischenpunkte mitnehmen, damit der Graben dem Bogen folgt
    const mid = wallPoints(next, 60).slice(1, -1);
    pts.push(...(fwd ? mid : mid.reverse()), fwd ? [next.x2, next.y2] : [next.x1, next.y1]);
  }
  pts.pop(); // der letzte Punkt ist wieder der erste
  if (pts.length < 3) return null;
  const sign = polyArea(pts) > 0 ? 1 : -1;
  const n = pts.length;
  const ring = pts.map((p, i) => {
    // an der Ecke entlang der Winkelhalbierenden hinaus – so bleibt der Abstand zu beiden Mauern gleich
    const a = pts[(i - 1 + n) % n];
    const b = pts[(i + 1) % n];
    const n1 = [(p[1] - a[1]) / (Math.hypot(p[0] - a[0], p[1] - a[1]) || 1), -(p[0] - a[0]) / (Math.hypot(p[0] - a[0], p[1] - a[1]) || 1)];
    const n2 = [(b[1] - p[1]) / (Math.hypot(b[0] - p[0], b[1] - p[1]) || 1), -(b[0] - p[0]) / (Math.hypot(b[0] - p[0], b[1] - p[1]) || 1)];
    const mx = n1[0] + n2[0];
    const my = n1[1] + n2[1];
    const L = Math.hypot(mx, my) || 1;
    const k = Math.min(2.2, 1 / Math.max(0.3, (mx / L) * n1[0] + (my / L) * n1[1]));
    return [p[0] + (mx / L) * dist * k * sign, p[1] + (my / L) * dist * k * sign];
  });
  // dichter abtasten, damit der Pinsel die Ecken weich nimmt
  const out = [];
  for (let i = 0; i <= n; i++) {
    const p = ring[i % n];
    const q = ring[(i + 1) % n];
    const steps = i === n ? 1 : Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 60));
    for (let j = 0; j < steps; j++) out.push([Math.round(p[0] + ((q[0] - p[0]) * j) / steps), Math.round(p[1] + ((q[1] - p[1]) * j) / steps)]);
    if (i === n) break;
  }
  return out;
}

/**
 * Wassergraben entlang eines Rings (aus ringAround) als mehrere Pinselstriche, damit er nicht wie mit dem Lineal
 * gezogen aussieht: die Mittellinie schlängelt sich leicht, dazu breitere Stellen und Ausbuchtungen nach außen. Zur
 * Mauer hin bleibt Abstand, damit die Türme nicht im Wasser stehen. r: mittlere Breite (Halbmesser des Pinsels).
 */
export function moatStrokes(ring, r = 44, seed = 1) {
  const P = rng(seed);
  const N = valueNoise(seed + 7);
  const closed = ring.length > 2 && ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1];
  const pts = resample(closed ? ring.slice(0, -1) : ring, 24, true);
  const n = pts.length;
  if (n < 4) return [{ k: 'brush', r, pts: ring }];
  const cx = pts.reduce((a, p) => a + p[0], 0) / n;
  const cy = pts.reduce((a, p) => a + p[1], 0) / n;
  const nr = normals(pts, true);
  // Normalen nach außen (vom Ring weg) drehen
  const out = nr.reduce((a, q, i) => a + q[0] * (pts[i][0] - cx) + q[1] * (pts[i][1] - cy), 0) < 0 ? -1 : 1;
  const off = pts.map((_, i) => ((N((i * 24) / 170, 3.1) - 0.5) * 2 * 16 + 6) * out);
  const at = (i, d) => [Math.round(pts[i][0] + nr[i][0] * d), Math.round(pts[i][1] + nr[i][1] * d)];
  const main = pts.map((_, i) => at(i, off[i]));
  main.push(main[0]);
  const strokes = [{ k: 'brush', r: Math.round(r * 0.85), pts: main }];
  for (let i = P.int(8); i < n; i += 6 + P.int(10)) {
    if (P.R() < 0.35) continue;
    const span = 2 + P.int(4);
    const bulge = P.rnd(8, 26) * out;
    const seg = [];
    for (let k = 0; k <= span; k++) {
      const j = (i + k) % n;
      seg.push(at(j, off[j] + bulge * Math.sin((Math.PI * k) / span)));
    }
    strokes.push({ k: 'brush', r: Math.round(r * P.rnd(0.9, 1.3)), pts: seg });
  }
  return strokes;
}

/** Abstand einer Stelle im Inneren zum Rand der Form (Rechteck: zur nächsten Kante; Ellipse: genähert). */
function edgeDepth(sh, x, y) {
  if (sh.k === 'rect') return Math.min(x - sh.x, sh.x + sh.w - x, y - sh.y, sh.y + sh.h - y);
  if (sh.k === 'poly') {
    let d = Infinity;
    for (let i = 0, n = sh.pts.length; i < n; i++) {
      const [x1, y1] = sh.pts[i];
      const [x2, y2] = sh.pts[(i + 1) % n];
      const dx = x2 - x1;
      const dy = y2 - y1;
      const u = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
      d = Math.min(d, Math.hypot(x1 + dx * u - x, y1 + dy * u - y));
    }
    return inPoly(sh.pts, x, y) ? d : -d;
  }
  const q = Math.hypot((x - sh.cx) / sh.rx, (y - sh.cy) / sh.ry);
  return (1 - q) * Math.min(sh.rx, sh.ry);
}

/**
 * Liegt ein Punkt in einem gedrehten Rechteck? rects: [{ x, y, hw, hh, rot (Grad) }] – z. B. die Grundflächen schon
 * gesetzter Gebäude, um die ein Häuserviertel herumgebaut wird.
 */
export function inRects(rects, px, py) {
  for (const q of rects) {
    const a = (-q.rot * Math.PI) / 180;
    const dx = (px - q.x) * Math.cos(a) - (py - q.y) * Math.sin(a);
    const dy = (px - q.x) * Math.sin(a) + (py - q.y) * Math.cos(a);
    if (Math.abs(dx) < q.hw && Math.abs(dy) < q.hh) return true;
  }
  return false;
}

/**
 * Stadthäuser (Katalog „Stadthaus“): Grundfläche je Form – 0–2 Satteldach in drei Größen, 3 Walmdach, 4 Satteldach
 * mit Anbau, 5 Winkelhaus. Die Variante eines Hauses steckt in einer Zahl: Dachton (0–6), Form, Kleinigkeiten.
 */
export const TOWN_SHAPES = [[84, 58], [98, 64], [116, 66], [104, 72], [108, 78], [104, 96]];
export const TOWN_TONES = 7;
export const townVariant = (v) => ({ tone: v % TOWN_TONES, shape: Math.floor(v / TOWN_TONES) % TOWN_SHAPES.length, seed: Math.floor(v / (TOWN_TONES * TOWN_SHAPES.length)) % 4 });
// Anteile: Ziegel altrot, orange, braunrot, ocker, Holzschindel, heller Schiefer, Stroh
const TONE_SHARE = [0.25, 0.21, 0.14, 0.07, 0.13, 0.11, 0.09];
const SHAPE_SHARE = [0.2, 0.27, 0.16, 0.22, 0.08, 0.07];
const weighted = (shares, q) => {
  for (let i = 0; i < shares.length; i++) if ((q -= shares[i]) < 0) return i;
  return 0;
};

/**
 * Straßen oder Wege so, wie sie nach dem Radieren noch daliegen: Pinselstriche einer Geländeliste (in Malreihenfolge),
 * zerlegt an den Stellen, die ein späterer Radierstrich (sub) überdeckt. Liefert [{ pts, r }].
 */
export function cutStreets(list) {
  const out = [];
  const covers = (e, x, y) => {
    if (e.k === 'rect' || e.k === 'ellipse' || e.k === 'poly') return inShape(e, x, y);
    const pts = e.pts || [];
    if (pts.length === 1) return Math.hypot(pts[0][0] - x, pts[0][1] - y) <= e.r;
    for (let i = 1; i < pts.length; i++) {
      const [x1, y1] = pts[i - 1];
      const dx = pts[i][0] - x1;
      const dy = pts[i][1] - y1;
      const u = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
      if (Math.hypot(x1 + dx * u - x, y1 + dy * u - y) <= e.r) return true;
    }
    return false;
  };
  list.forEach((st, i) => {
    if (st.sub || !st.pts || st.pts.length < 2) return;
    const erasers = list.slice(i + 1).filter((e) => e.sub);
    if (!erasers.length) return out.push({ pts: st.pts, r: st.r });
    // dicht abtasten, damit auch ein Radierstrich mitten auf einer langen Geraden trennt
    let run = [];
    for (const [x, y] of resample(st.pts, 16, false)) {
      if (erasers.some((e) => covers(e, x, y))) {
        if (run.length > 1) out.push({ pts: run, r: st.r });
        run = [];
      } else run.push([x, y]);
    }
    if (run.length > 1) out.push({ pts: run, r: st.r });
  });
  return out;
}

/**
 * Häuserviertel: füllt die Fläche mit Stadthäusern. Zuerst entlang der Straßen und Wege (streets: [{ pts, r }]) –
 * beiderseits dicht an der Kante, Front zur Straße –, dahinter in Zeilen: je zwei teilen sich einen Hof, zwischen den
 * Doppelzeilen bleibt eine Gasse; die Häuser stehen mit der Front an der Gasse, der First läuft meist mit der Zeile.
 * Nachbarn haben oft denselben Dachton – sonst wirkt ein Viertel wie Konfetti. fill.angle dreht das Viertel,
 * fill.size ist die Hausgröße, fill.density rückt alles enger zusammen. Wo blocked(x, y, r, 'house') etwas einzuwenden
 * hat (Wasser, Straße, Weg, Mauer, Geländestufe), bleibt eine Lücke. Gleicher Startwert ergibt dasselbe Viertel.
 * opts.tree (Größe der Natur im Kartenmaßstab, z. B. 0.4): in Restflächen zwischen den Häusern, in die kein Haus
 * mehr passt, wachsen Bäume – Höfe und Gärten statt kahler Zwickel.
 */
export function scatterHouses(fill, blocked = () => false, streets = [], opts = {}) {
  const { R, rnd } = rng(fill.seed >>> 0);
  const s = fill.size ?? 1;
  const dens = Math.max(0.3, fill.density ?? 1);
  const deg = fill.angle || 0;
  const ang = (deg * Math.PI) / 180;
  const [bx, by, bw, bh] = shapeBox(fill.shape);
  const cx = bx + bw / 2;
  const cy = by + bh / 2;
  const half = Math.hypot(bw, bh) / 2;
  const depth = 84 * s; // Tiefe einer Zeile; das tiefere Winkelhaus ragt in den Hof
  const lane = (18 * s) / dens + 6;
  const yard = (3 * s) / dens + 13 * s; // Platz für Anbauten und die Flügel der Winkelhäuser
  const out = [];
  const placed = []; // Grundflächen der schon gesetzten Häuser
  // Deckel: mehr Häuser in einem Bereich machen den Kartenbauer träge
  const MAX = 600;
  /**
   * Haus setzen, wenn es passt: Mitte (x, y), Grundfläche fw × fd im um frame Grad gedrehten Rahmen. Geprüft wird die
   * Grundfläche selbst (Mitte, Ecken, Kantenmitten) – so rücken Häuser bis an den Straßenrand.
   */
  const put = (x, y, frame, fw, fd, rot, v) => {
    const a = (frame * Math.PI) / 180;
    const at = (u, w) => [x + u * Math.cos(a) - w * Math.sin(a), y + u * Math.sin(a) + w * Math.cos(a)];
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => at((p * fw) / 2, (q * fd) / 2));
    if (!inShape(fill.shape, x, y) || corners.some(([px, py]) => !inShape(fill.shape, px, py))) return false;
    const foot = [[x, y], ...corners, ...corners.map((c, i) => [(c[0] + corners[(i + 1) % 4][0]) / 2, (c[1] + corners[(i + 1) % 4][1]) / 2])];
    if (placed.length && (foot.some(([px, py]) => inRects(placed, px, py)) || placed.some((q) => Math.hypot(q.x - x, q.y - y) < 130 * s && inRects([{ x, y, hw: fw / 2, hh: fd / 2, rot: frame }], q.x, q.y)))) return false;
    if (blocked(x, y, Math.max(fw, fd) * 0.5, 'house', foot)) return false;
    out.push({ t: 'townHouse', x: Math.round(x), y: Math.round(y), rot: Math.round(((rot % 360) + 360) % 360), s: Math.round(s * 100) / 100, v });
    placed.push({ x, y, hw: fw / 2 + 2, hh: fd / 2 + 2, rot: frame });
    return true;
  };
  const variant = (tone, shape) => tone + TOWN_TONES * shape + TOWN_TONES * TOWN_SHAPES.length * Math.floor(R() * 4);

  // So tief reichen die Zeilen, die sich an einer Straße ausrichten: zwei Doppelzeilen
  const ROWS = 4;
  const reach = (ROWS / 2) * (2 * depth + yard + lane);
  // Straßen und Wege als Linien mit Lauflängen. Gemalte Striche haben alle paar Pixel einen Punkt: ausdünnen, und
  // nur Straßen nehmen, die in die Nähe der Fläche kommen – sonst rechnet ein großes Viertel sekundenlang.
  const far = reach + 140 * s;
  const close = ([x, y]) => x > bx - far && x < bx + bw + far && y > by - far && y < by + bh + far;
  const lines = streets.filter((st) => (st.pts || []).length >= 2 && st.r <= 64 && st.pts.some(close)).map((st) => {
    const pts = simplify(st.pts, 2);
    const len = [0];
    for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = len[len.length - 1];
    const along = (d) => {
      let i = 1;
      while (i < len.length - 1 && len[i] < d) i++;
      const t = (d - len[i - 1]) / (len[i] - len[i - 1] || 1);
      const a = pts[i - 1];
      const b = pts[i];
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[1] - a[1], b[0] - a[0])];
    };
    return { r: st.r, pts, total, along };
  }).filter((st) => st.total > 0);
  /** Nächste Straße zu einem Punkt: Abstand zur Straßenkante, Richtung der Straße dort und die Seite (±1). */
  const nearest = (x, y) => {
    let best = null;
    for (const st of lines) {
      for (let i = 1; i < st.pts.length; i++) {
        const [x1, y1] = st.pts[i - 1];
        const dx = st.pts[i][0] - x1;
        const dy = st.pts[i][1] - y1;
        const L2 = dx * dx + dy * dy;
        if (!L2) continue;
        const u = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / L2));
        const d = Math.hypot(x1 + dx * u - x, y1 + dy * u - y) - st.r;
        if (!best || d < best.d) best = { d, st, ang: Math.atan2(dy, dx), side: dx * (y - y1) - dy * (x - x1) > 0 ? 1 : -1 };
      }
    }
    return best;
  };

  // 1. Entlang jeder Straße und jedes Wegs: vorn die Häuserfront dicht an der Kante, Front zur Straße – so wird aus
  //    der Straße eine Häuserzeile statt eines Wegs über die Wiese. Dahinter folgen weitere Zeilen in derselben
  //    Richtung (Rücken an Rücken über einen Hof, dann eine Gasse): ein Baublock zwischen zwei Straßen hat so nur
  //    die Richtungen seiner Straßen. Erst alle Fronten, dann Zeile um Zeile nach hinten.
  for (let k = 0; k < ROWS; k++) {
    const base = Math.floor(k / 2) * (2 * depth + yard + lane) + (k % 2 ? depth + yard : 0);
    for (const st of lines) {
      for (const side of [1, -1]) {
        let tone = weighted(TONE_SHARE, R());
        for (let d = rnd(4, 40) * s; d < st.total && out.length < MAX; ) {
          if (R() > 0.6) tone = weighted(TONE_SHARE, R());
          const shape = weighted(SHAPE_SHARE.slice(0, 5), R() * 0.93);
          const turned = shape === 0 && R() < 0.3;
          const [w0, d0] = TOWN_SHAPES[shape];
          const fw = (turned ? d0 : w0) * s;
          const fd = (turned ? w0 : d0) * s;
          const [px, py, ta] = st.along(Math.min(st.total, d + fw / 2));
          // gerade Zeilen stehen mit der Front zur Straße hin, ungerade mit der Front an der Gasse dahinter
          const off = st.r + 3 + base + (k % 2 ? depth - fd / 2 : fd / 2);
          const frame = (ta * 180) / Math.PI;
          const x = px - Math.sin(ta) * side * off;
          const y = py + Math.cos(ta) * side * off;
          const face = (side > 0) === !(k % 2) ? 180 : 0;
          const jitter = rnd(-2, 2);
          const vi = variant(tone, shape);
          // hintere Zeilen nur dort, wo keine andere Straße näher liegt – deren Zeilen stehen dort
          const ok = inShape(fill.shape, x, y) && (k === 0 || !((nearest(x, y)?.d ?? 1e9) < off - st.r - fd / 2 - 14)) && put(x, y, frame, fw, fd, frame + face + (turned ? 90 : 0) + jitter, vi);
          d += ok ? fw + (R() < 0.4 ? 1 : (rnd(4, 9) * s) / dens) : 24 * s;
        }
      }
    }
  }

  // 2. Abseits der Straßen Zeile um Zeile: je zwei Zeilen teilen sich einen Hof, zwischen den Doppelzeilen bleibt
  //    eine Gasse
  const world = (u, v) => [cx + u * Math.cos(ang) - v * Math.sin(ang), cy + u * Math.sin(ang) + v * Math.cos(ang)];
  let row = 0;
  for (let v = -half + rnd(0, depth * 0.5); v < half && out.length < MAX; row++) {
    let tone = weighted(TONE_SHARE, R());
    for (let u = -half + rnd(0, 60) * s; u < half && out.length < MAX; ) {
      if (R() > 0.6) tone = weighted(TONE_SHARE, R());
      let shape = weighted(SHAPE_SHARE, R());
      // Winkelhäuser nur in jeder zweiten Zeile – sonst stießen zwei mit den Flügeln im Hof zusammen
      if (shape === 5 && row % 2) shape = 3;
      // manche einfachen Häuser stehen mit dem Giebel zur Gasse
      const turned = shape === 0 && R() < 0.5;
      const [w0, d0] = TOWN_SHAPES[shape];
      const fw = (turned ? d0 : w0) * s;
      const fd = (turned ? w0 : d0) * s;
      const lu = u + fw / 2;
      // Front an der Gasse: gerade Zeilen stehen an der oberen, ungerade an der unteren Kante ihres Streifens
      const lv = row % 2 ? v + depth - fd / 2 : v + fd / 2;
      u += fw + (R() < 0.35 ? 1 : (rnd(4, 9) * s) / dens);
      const jitter = rnd(-3, 3);
      const vi = variant(tone, shape);
      if (R() < 0.04) continue; // freies Grundstück
      const [x, y] = world(lu, lv);
      // nahe einer Straße gilt deren Richtung – dort stehen schon ihre Zeilen, Reste füllt Schritt 3
      if (lines.length && inShape(fill.shape, x, y) && (nearest(x, y)?.d ?? 1e9) < reach) continue;
      // Anbau und Flügel zeigen in den Hof
      put(x, y, deg, fw, fd, deg + (row % 2 ? 0 : 180) + (turned ? 90 : 0) + jitter, vi);
    }
    v += depth + (row % 2 ? lane : yard);
  }

  // 3. Lücken schließen: zwischen den Zeilen bleiben Restflächen – dort passen noch kleine Häuser hinein. Sie
  //    übernehmen exakt die Richtung der nächsten Zeile (keine Zwischenwinkel) und schauen zur Straße hin.
  const rows = placed.slice();
  const neighbour = (x, y) => {
    let best = null;
    let bd = (320 * s) ** 2;
    for (const q of rows) {
      const d = (q.x - x) ** 2 + (q.y - y) ** 2;
      if (d < bd) (bd = d), (best = q);
    }
    return best;
  };
  const small = TOWN_SHAPES[0];
  const sw = small[0] * s;
  const sd = small[1] * s;
  // In halben Schritten abtasten: die Häuser stehen gedreht zum Raster, da passt oft erst die versetzte Stelle. Mit
  // etwas Luft ringsum (gw, gd), damit sich Lückenhäuser nicht an die Zeilen quetschen.
  const gw = sw + 7 * s;
  const gd = sd + 7 * s;
  for (let v = -half + sd / 2; v < half && out.length < MAX; v += (sd + 10 * s) / 2) {
    let tone = weighted(TONE_SHARE, R());
    for (let u = -half + rnd(0, sw); u < half && out.length < MAX; u += (sw + 6 * s) / 2) {
      if (R() > 0.8) tone = weighted(TONE_SHARE, R());
      const [x, y] = world(u, v);
      const flip = R() < 0.5;
      const jitter = rnd(-3, 3);
      const vi = variant(tone, 0);
      if (!inShape(fill.shape, x, y)) continue;
      const near = lines.length ? nearest(x, y) : null;
      const nb = near && near.d < reach + 60 * s ? neighbour(x, y) : null;
      if (nb) {
        // Front zur Straße: die Seite des Rahmens wählen, die der Straße zugewandt ist
        const fa = (nb.rot * Math.PI) / 180;
        const toward = Math.cos(fa - near.ang) * near.side > 0 ? 180 : 0;
        put(x, y, nb.rot, gw, gd, nb.rot + toward + jitter, vi);
      } else if (near && near.d < reach + 60 * s) {
        const frame = (near.ang * 180) / Math.PI;
        put(x, y, frame, gw, gd, frame + (near.side > 0 ? 180 : 0) + jitter, vi);
      } else put(x, y, deg, gw, gd, deg + (flip ? 180 : 0) + jitter, vi);
    }
  }

  // 4. Was jetzt noch frei ist, ist für ein Haus zu klein oder zu schief: dort stehen Bäume (Hof, Garten)
  const trees = [];
  if (opts.tree > 0 && placed.length) {
    const z = opts.tree;
    const step = 46 * s;
    for (let v = -half + step / 2; v < half && trees.length < 160; v += step) {
      for (let u = -half + rnd(0, step); u < half && trees.length < 160; u += step) {
        const [x, y] = world(u + rnd(-12, 12) * s, v + rnd(-12, 12) * s);
        // Hofbäume sind kleiner als Waldbäume; wo auch die nicht passen, wächst ein Busch
        const kinds = [['tree', 200, rnd(0.55, 0.9)], ['bush', 90, rnd(0.8, 1.2)]];
        const vv = Math.floor(R() * 1e6);
        const keep = R() < 0.75;
        if (!keep || !inShape(fill.shape, x, y) || edgeDepth(fill.shape, x, y) < 40 * s) continue;
        // nur zwischen Häusern, nicht auf der Wiese neben dem Viertel
        let nearHouse = false;
        for (const q of placed) {
          if ((q.x - x) ** 2 + (q.y - y) ** 2 < (150 * s) ** 2) {
            nearHouse = true;
            break;
          }
        }
        if (!nearHouse) continue;
        for (const [t, base, ts] of kinds) {
          const d = base * z * ts;
          const rr = d * 0.56; // die Krone ist breiter als der Stamm: etwas Luft zu den Dächern
          const ring = [[x, y]];
          for (let k = 0; k < 8; k++) ring.push([x + Math.cos(k * 0.785) * rr, y + Math.sin(k * 0.785) * rr]);
          if (ring.some(([px, py]) => inRects(placed, px, py)) || trees.some((o) => Math.hypot(o.x - x, o.y - y) < (o.d + d) * 0.45)) continue;
          // wie ein Haus geprüft (mit Grundfläche): so bleibt Abstand zu Mauern und gesetzten Gebäuden
          if (blocked(x, y, rr, t, ring)) continue;
          trees.push({ t, x: Math.round(x), y: Math.round(y), s: Math.round(ts * z * 100) / 100, v: vv, rot: 0, d });
          break;
        }
      }
    }
  }
  for (const { d, ...o } of trees) out.push(o);
  return out.map((o, i) => ({ id: `${fill.id}-${i}`, ...o, fill: fill.id }));
}

/**
 * Inhalt eines Füllbereichs erzeugen: Bäume, Büsche oder Felsen locker verteilt – nur dort, wo blocked(x, y, r, t)
 * nichts einzuwenden hat (Wasser, Gebäude, Wege, Felskanten). Gleicher Startwert ergibt dieselbe Verteilung.
 */
export function scatter(fill, cell, blocked = () => false) {
  const { R, rnd } = rng(fill.seed >>> 0);
  const cs = cell / 70;
  const [bx, by, bw, bh] = shapeBox(fill.shape);
  const area = shapeArea(fill.shape);
  const out = [];
  for (const [t, base, [s0, s1], gap, share] of FILL_KINDS[fill.kind] || FILL_KINDS.trees) {
    const mean = base * cs * ((s0 + s1) / 2);
    const want = Math.max(1, Math.round(((area / (mean * mean * (t === 'tree' ? 0.5 : 1.6))) * (fill.density ?? 1) * share)));
    let placed = 0;
    for (let guard = 0; placed < want && guard < want * 60; guard++) {
      const s = rnd(s0, s1);
      const d = base * cs * s;
      const x = bx + R() * bw;
      const y = by + R() * bh;
      if (!inShape(fill.shape, x, y)) continue;
      // Zum Rand hin dünner: so endet ein Wald nicht an einer geraden Kante
      const edge = edgeDepth(fill.shape, x, y);
      const fade = 55 * cs + d * 0.3;
      if (edge < fade && R() > 0.25 + (0.75 * edge) / fade) continue;
      if (blocked(x, y, d * 0.42, t)) continue;
      if (out.some((o) => Math.hypot(o.x - x, o.y - y) < (o.d + d) * (o.t === t ? gap : 0.3))) continue;
      out.push({ t, x: Math.round(x), y: Math.round(y), s: Math.round(s * 100) / 100, v: Math.floor(R() * 1e6), rot: t === 'tree' || t === 'bush' ? 0 : t === 'gravestone' ? Math.round(rnd(-6, 6) + 360) % 360 : Math.round(rnd(0, 360)), d });
      placed++;
    }
  }
  return out.map(({ d, ...o }, i) => ({ id: `${fill.id}-${i}`, ...o, fill: fill.id }));
}
