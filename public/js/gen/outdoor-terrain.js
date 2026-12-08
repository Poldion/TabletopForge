// Kartenbauer, Generator „outdoor“: großes Gelände – Höhenzüge aus Felsstufen, Flüsse mit wechselnder Breite,
// Prall- und Gleithang, Wege per Wegsuche (A*) mit Kurven und Gabelungen, Waldfeld und Bodenzonen.
import { CELL, spline, chaikin, resample, simplify } from '../mb-geom.js';
import { Grid, astar, clamp, lerp, lineDist, maskStrokes, smoothstep, wave } from './outdoor-geo.js';

// --- Kartenränder ----------------------------------------------------------------------------------------------------
/** Punkt auf einer Kartenseite (0 = oben, 1 = rechts, 2 = unten, 3 = links) bei Anteil t, out px jenseits des Rands. */
export function edgePt(w, side, t, out = 0) {
  const { W, H } = w;
  if (side === 0) return [t * W, -out];
  if (side === 1) return [W + out, t * H];
  if (side === 2) return [t * W, H + out];
  return [-out, t * H];
}
/** Richtung ins Karteninnere von einer Seite aus. */
export const inward = (side) => [[0, 1], [-1, 0], [0, -1], [1, 0]][side];
export const opposite = (side) => (side + 2) % 4;

// --- Höhenstufen -----------------------------------------------------------------------------------------------------
/**
 * Felsstufe als Kette runder Flecken längs einer Linie: Halbmesser r(t) (t = 0…1 längs der Linie), dazu kleine
 * Ausbuchtungen, damit die Kante unregelmäßig wird. sub = ausschneiden.
 */
export function ridge(w, line, lvl, rFn, { step = 0.55, lumps = 0.5, sub = false } = {}) {
  const pts = resample(line.length > 2 ? spline(line, 10) : line, 20, false);
  let acc = 0;
  let last = null;
  const total = pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0) || 1;
  for (let i = 0; i < pts.length; i++) {
    if (i) acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const r = rFn(acc / total, pts[i]);
    if (r <= 0) continue;
    if (last && Math.hypot(pts[i][0] - last[0], pts[i][1] - last[1]) < r * step && i < pts.length - 1) continue;
    last = pts[i];
    w.high.push({ pts: [[pts[i][0], pts[i][1]]], r, lvl, ...(sub ? { sub: true } : {}) });
    // Ausbuchtung
    if (!sub && w.R() < lumps) {
      const a = w.R() * 6.283;
      const rr = r * w.rnd(0.35, 0.6);
      w.high.push({ pts: [[pts[i][0] + Math.cos(a) * r * 0.8, pts[i][1] + Math.sin(a) * r * 0.8]], r: rr, lvl });
    }
  }
}

/** Runde Kuppe (Hügel, Felsnase) aus ein paar überlappenden Flecken. */
export function knoll(w, cx, cy, r, lvl, n = 5) {
  w.high.push({ pts: [[cx, cy]], r: r * 0.8, lvl });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + w.rnd(-0.4, 0.4);
    const d = r * w.rnd(0.25, 0.5);
    w.high.push({ pts: [[cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.85]], r: r * w.rnd(0.45, 0.65), lvl });
  }
}

// --- Flüsse ------------------------------------------------------------------------------------------------------------
/**
 * Fluss oder Bach: durch die Stützpunkte (Ränder außerhalb der Karte), mit Mäandern (Weite amp, Wellenlänge lam in
 * px), Breite rBase ± 25 %. narrows: [{ s (Anteil), k (Faktor) }] verengt die Stelle. Liefert das Flussmodell
 * { pts, r[], curv[], len } und trägt die Wasserstriche ein.
 */
export function river(w, ctrl, rBase, { amp = 0.12, lam = 1.1, narrows = [], vary = 0.25, wiggle = 1 } = {}) {
  const base = resample(spline(ctrl, 16), 35, false);
  const L = base.length * 35;
  const A1 = amp * L * wiggle;
  const lam1 = lam * L;
  const p1 = w.R() * 6.283;
  const p2 = w.R() * 6.283;
  const wv = wave(w.R, 3, 1);
  const n = base.length;
  // Krümmung begrenzen: Weite nicht größer, als die Wellenlänge erlaubt (sonst knickt das Ufer)
  const cmax = 1 / (2.6 * rBase + 60);
  const a1 = Math.min(A1, (0.8 * cmax) / (6.283 / lam1) ** 2);
  const lam2 = lam1 / 2.6;
  const a2 = Math.min(a1 * 0.25, (0.2 * cmax) / (6.283 / lam2) ** 2);
  const pts = base.map(([x, y], i) => {
    const [ax, ay] = base[Math.max(0, i - 3)];
    const [bx, by] = base[Math.min(n - 1, i + 3)];
    const d = Math.hypot(bx - ax, by - ay) || 1;
    const nx = -(by - ay) / d;
    const ny = (bx - ax) / d;
    const s = i * 35;
    const ends = Math.min(1, s / (3 * CELL), (L - s) / (3 * CELL));
    const off = (a1 * Math.sin((6.283 * s) / lam1 + p1) + a2 * Math.sin((6.283 * s) / lam2 + p2)) * Math.max(0.35, ends);
    return [x + nx * off, y + ny * off];
  });
  const sm = resample(chaikin(pts, false, 2), 35, false);
  const m = sm.length;
  const r = sm.map((_, i) => {
    let k = 1 + vary * wv(i * 0.09);
    for (const q of narrows) k *= 1 - (1 - q.k) * Math.exp(-((((i / (m - 1) - q.s) * m * 35) / (2.2 * CELL)) ** 2));
    return rBase * k;
  });
  // Krümmung (vorzeichenbehaftet), geglättet
  const curv = sm.map((_, i) => {
    const a = sm[Math.max(0, i - 4)];
    const b = sm[i];
    const c = sm[Math.min(m - 1, i + 4)];
    const a1x = b[0] - a[0];
    const a1y = b[1] - a[1];
    const b1x = c[0] - b[0];
    const b1y = c[1] - b[1];
    const cr = a1x * b1y - a1y * b1x;
    const la = Math.hypot(a1x, a1y) || 1;
    const lb = Math.hypot(b1x, b1y) || 1;
    return cr / (la * lb * Math.max(1, (la + lb) / 2));
  });
  // Wasserstriche: Stücke zu je 5 Punkten mit eigenem Halbmesser, überlappend
  for (let i = 0; i < m - 1; i += 4) {
    const seg = sm.slice(i, Math.min(m, i + 6));
    const rr = seg.reduce((s, _, k) => s + r[i + k], 0) / seg.length;
    w.water.push({ pts: seg, r: rr });
  }
  const model = { pts: sm, r, curv, len: m * 35, rBase };
  w.rivers = w.rivers || [];
  w.rivers.push(model);
  return model;
}

/** Biegungen (Scheitel) und Wendepunkte eines Flusses innerhalb der Karte: { bends: [{ i, sign }], flips: [i] }. */
export function riverShape(w, rv) {
  const { pts, curv } = rv;
  const inside = (i) => w.inMap(pts[i][0], pts[i][1], 1.5 * CELL);
  const bends = [];
  const flips = [];
  for (let i = 6; i < pts.length - 6; i++) {
    if (!inside(i)) continue;
    const c = curv[i];
    if (Math.abs(c) > 0.0012 && Math.abs(c) >= Math.abs(curv[i - 1]) && Math.abs(c) >= Math.abs(curv[i + 1])) {
      if (!bends.length || i - bends[bends.length - 1].i > 8) bends.push({ i, sign: Math.sign(c) });
    }
    if (Math.sign(curv[i]) !== Math.sign(curv[i + 1]) && (!flips.length || i - flips[flips.length - 1] > 8)) flips.push(i);
  }
  return { bends, flips };
}

/** Linke Normale des Flusses an Stelle i (zeigt bei positiver Krümmung zum Innenrand der Biegung). */
export function riverNormal(rv, i) {
  const { pts } = rv;
  const a = pts[Math.max(0, i - 2)];
  const b = pts[Math.min(pts.length - 1, i + 2)];
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return { nx: -(b[1] - a[1]) / d, ny: (b[0] - a[0]) / d, a: Math.atan2(b[1] - a[1], b[0] - a[0]) };
}

// --- Wege --------------------------------------------------------------------------------------------------------------
/**
 * Kostenfeld für die Wegsuche (halbe Felder): Wald, Wasser (nur an erlaubten Querungen), Felskanten, Sperrflächen,
 * Kartenrand, etwas Rauschen für natürliche Schwünge. opt.cross: [{ x, y, r }] erlaubte Wasserquerungen,
 * opt.ramps: [{ x, y, r }] erlaubte Kantenquerungen, opt.allow: Sperrflächen-Kennungen, die durchquert werden dürfen.
 */
export function wayCost(w, opt = {}) {
  const g = new Grid(w.W, w.H, 35);
  const cost = new Float32Array(g.gw * g.gh);
  const lv = new Uint8Array(g.gw * g.gh);
  const near = (list, x, y) => (list || []).some((q) => Math.hypot(q.x - x, q.y - y) < q.r);
  g.forEach((x, y, p) => {
    let c = 1 + w.noise(x / 160, y / 160) * (opt.wiggle ?? 1.6);
    c += w.forest.sample(x, y) * (opt.forest ?? 5);
    const wd = w.wetD(x, y);
    if (wd < 12) c = near(opt.cross, x, y) ? c + 0.5 : opt.wade ? c + opt.wade : Infinity;
    if (w.reserved(x, y, 0, opt.allow)) c += opt.reserveCost ?? 40;
    const e = Math.min(x, y, w.W - x, w.H - y);
    if (e < 1.2 * CELL) c += 2.5;
    if (w.wayD(x, y) < 0) c *= opt.reuse ?? 0.45;
    if (opt.extra) c += opt.extra(x, y);
    cost[p] = c;
    lv[p] = w.level(x, y);
  });
  return { g, cost, lv, ramps: opt.ramps || [], climb: opt.climb ?? 45 };
}

/** Weg suchen und als Linienzug glätten (ohne Eintrag). Liefert Punkte oder null. */
export function findWay(w, C, from, to) {
  const { g, cost, lv, ramps, climb } = C;
  const step = (p, q) => {
    if (lv[p] === lv[q]) return 0;
    const x = ((q % g.gw) + 0.5) * g.res;
    const y = (((q / g.gw) | 0) + 0.5) * g.res;
    return ramps.some((r) => Math.hypot(r.x - x, r.y - y) < r.r) ? 2 : climb * Math.abs(lv[p] - lv[q]);
  };
  const pin = (p) => {
    const q = [clamp(p[0], 18, w.W - 18), clamp(p[1], 18, w.H - 18)];
    // liegt der Punkt in gesperrtem Gelände (Teich …), zur nächsten offenen Zelle ausweichen
    if (Number.isFinite(cost[g.iy(q[1]) * g.gw + g.ix(q[0])])) return q;
    for (let r = 35; r < 12 * CELL; r += 35) {
      for (let k = 0; k < 16; k++) {
        const x = clamp(q[0] + Math.cos((k / 16) * 6.283) * r, 18, w.W - 18);
        const y = clamp(q[1] + Math.sin((k / 16) * 6.283) * r, 18, w.H - 18);
        if (Number.isFinite(cost[g.iy(y) * g.gw + g.ix(x)])) return [x, y];
      }
    }
    return q;
  };
  const raw = astar(g, (p) => cost[p], pin(from), pin(to), step);
  if (!raw) return null;
  raw[0] = pin(from);
  raw[raw.length - 1] = pin(to);
  return raw;
}

/**
 * Weg durch Stützpunkte legen (Abschnitte per Wegsuche), geglättet; Enden außerhalb der Karte laufen über den Rand.
 * kind: 'path' (Trampelpfad) | 'road' (Fahrweg). Liefert die Route oder null.
 */
export function layWay(w, pts, { r = 30, kind = 'path', cost = null, smooth = 3, keep = false } = {}) {
  const C = cost || wayCost(w);
  let raw = [];
  for (let i = 1; i < pts.length; i++) {
    const part = findWay(w, C, pts[i - 1], pts[i]);
    if (!part) return null;
    raw = raw.length ? raw.concat(part.slice(1)) : part;
  }
  let line = simplify(raw, 14);
  line = resample(chaikin(line, false, smooth), 30, false);
  // über den Rand hinaus verlängern, wo ein Ende draußen liegt
  const ext = (p) => (w.inMap(p[0], p[1], 1) ? null : p);
  const a = ext(pts[0]);
  const b = ext(pts[pts.length - 1]);
  if (a) line.unshift(a);
  if (b) line.push(b);
  const route = { pts: line, r, kind, ends: [pts[0], pts[pts.length - 1]] };
  if (!keep) {
    w.paths.push({ pts: line, r });
    w.routes.push(route);
    w.way = null;
  }
  return route;
}

// --- Wald und Bodenzonen -------------------------------------------------------------------------------------------------
/**
 * Waldfeld füllen: base(x, y) liefert 0…1 (Wunsch der Vorlage), dazu Rauschen; dann so verschoben, dass ungefähr
 * share der Fläche Wald ist (Kanten bei 0.5). Wege, Wasser und Sperrflächen bleiben (fast) frei.
 */
export function forestField(w, base, share, { noise = 0.35, scale = 4.5 } = {}) {
  const F = w.forest;
  const vals = [];
  F.forEach((x, y, p) => {
    const n = w.noise(x / (scale * CELL), y / (scale * CELL)) - 0.5 + (w.noise2(x / (1.6 * CELL), y / (1.6 * CELL)) - 0.5) * 0.45;
    let v = base(x, y) + n * noise * 2;
    const wd = w.wetD(x, y);
    if (wd < 0) v -= 2;
    F.a[p] = v;
    vals.push(v);
  });
  // Schwelle so wählen, dass der gewünschte Anteil Wald ist
  const sorted = vals.slice().sort((a, b) => b - a);
  const thr = sorted[clamp(Math.floor(share * sorted.length), 0, sorted.length - 1)];
  for (let p = 0; p < F.a.length; p++) F.a[p] = clamp(0.5 + (F.a[p] - thr) * 1.6, 0, 1);
  F.thr = thr;
}

/** Bodenzone aus einer Maske (Grid) als Pinselstriche eintragen. */
export function groundFrom(w, mask, g, { rEdge = 42, rFill = 56, into = 'grounds' } = {}) {
  for (const s of maskStrokes(mask, rEdge, rFill)) (into === 'grounds' ? w.grounds : w[into]).push(into === 'grounds' ? { ...s, g } : s);
}

/**
 * Maske aus einer Bedingung; margin px über den Kartenrand hinaus (damit Flächen dort ohne Kante weiterlaufen).
 * fn liefert true/false oder eine Zahl (> 0 = drin, weich → glatte Umrisse).
 */
export function maskOf(w, fn, res = 35, margin = 0) {
  const m = new Grid(w.W, w.H, res, 0, -margin, -margin);
  m.forEach((x, y, p) => {
    const v = fn(x, y);
    m.a[p] = typeof v === 'number' ? clamp(0.5 + v, -1, 2) : v ? 1 : 0;
  });
  return m;
}

/** Höhenstufe aus einer Maske (läuft über den Kartenrand hinaus); fn wie bei maskOf. */
export function highFrom(w, fn, lvl, res = 35) {
  const m = maskOf(w, fn, res, 4 * CELL);
  for (const s of maskStrokes(m, 46, 60, 6)) w.high.push({ ...s, lvl });
}

/** Bodenfleck: weicher, unregelmäßiger Klecks aus ein paar Strichen. */
export function patch(w, g, cx, cy, r, n = 3, list = null) {
  const L = list || w.grounds;
  const a0 = w.R() * 6.283;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * 3.1 + w.rnd(-0.3, 0.3);
    pts.push([cx + Math.cos(a) * r * 0.5, cy + Math.sin(a) * r * 0.4]);
  }
  L.push(g ? { g, r: r * 0.6, pts } : { r: r * 0.6, pts });
}

export { smoothstep, lerp, lineDist };
