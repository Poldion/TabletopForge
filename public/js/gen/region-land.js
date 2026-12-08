// Regionalkarte: Gelände auf einem groben Raster (G px je Zelle, rund 255 × 144 Zellen) – Großform (Küste, Halbinsel,
// Inseln), Gebirgsketten mit Pässen und Vorbergen, Hügelland, Hochland, dann Abtragung (Stream-Power nach Braun &
// Willett: Flüsse graben Täler, die Kämme bleiben), Seen mit genau einem Abfluss (Salzseen ohne Abfluss nur im
// Trockenen), Abflussnetz und Klima (Regen auf der Luvseite, Trockenheit im Lee, Kälte mit Höhe und nach Norden).
// Siehe /docs zur Regionalkarte (Forschungsnotiz) für die Zahlen.
import { rng } from '../mb-geom.js';
import { fbm, ridged, clamp, sstep, Heap, nearOnLine } from './region-util.js';

/** Kantenlänge einer Rasterzelle in Kartenpixeln. */
export const G = 25;
const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DY = [0, 0, 1, -1, 1, -1, 1, -1];
const DL = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];

/** Glatte Kurve durch Stützpunkte (für Gebirgsachsen, Flusströge). */
function curve(P, pts, n = 60) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[i];
    const c = pts[i + 1];
    const d = pts[Math.min(pts.length - 1, i + 2)];
    const m = Math.ceil(n / (pts.length - 1));
    for (let k = 0; k < m; k++) {
      const t = k / m;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/**
 * Abstand zu einer Linie als grobes Feld (alle step px ein Stützpunkt, dazwischen linear): schneller als für jede
 * Zelle die ganze Linie abzusuchen. Liefert (x, y) → { d (Abstand), t (Lage längs 0…1), s (Seite ±1) }.
 */
function lineField(pts, W, H, step = 75, margin = 500) {
  const fw = Math.ceil((W + 2 * margin) / step) + 2;
  const fh = Math.ceil((H + 2 * margin) / step) + 2;
  const D = new Float32Array(fw * fh);
  const T = new Float32Array(fw * fh);
  const S = new Int8Array(fw * fh);
  const m = pts.length - 1;
  const px = Float64Array.from(pts, (p) => p[0]);
  const py = Float64Array.from(pts, (p) => p[1]);
  for (let j = 0; j < fh; j++) {
    for (let i = 0; i < fw; i++) {
      const qx = i * step - margin;
      const qy = j * step - margin;
      let bd = Infinity;
      let bi = 0;
      let bt = 0;
      for (let k = 0; k < m; k++) {
        const ax = px[k];
        const ay = py[k];
        const dx = px[k + 1] - ax;
        const dy = py[k + 1] - ay;
        const L2 = dx * dx + dy * dy || 1;
        let t = ((qx - ax) * dx + (qy - ay) * dy) / L2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = ax + dx * t - qx;
        const ey = ay + dy * t - qy;
        const d2 = ex * ex + ey * ey;
        if (d2 < bd) (bd = d2), (bi = k), (bt = t);
      }
      const k = j * fw + i;
      D[k] = Math.sqrt(bd);
      T[k] = (bi + bt) / m;
      S[k] = (px[bi + 1] - px[bi]) * (qy - py[bi]) - (py[bi + 1] - py[bi]) * (qx - px[bi]) >= 0 ? 1 : -1;
    }
  }
  const out = { d: 0, t: 0, s: 1 };
  return (x, y) => {
    const gx = clamp((x + margin) / step, 0, fw - 1.001);
    const gy = clamp((y + margin) / step, 0, fh - 1.001);
    const xi = Math.floor(gx);
    const yi = Math.floor(gy);
    const fx = gx - xi;
    const fy = gy - yi;
    const k = yi * fw + xi;
    const w00 = (1 - fx) * (1 - fy);
    const w10 = fx * (1 - fy);
    const w01 = (1 - fx) * fy;
    const w11 = fx * fy;
    out.d = D[k] * w00 + D[k + 1] * w10 + D[k + fw] * w01 + D[k + fw + 1] * w11;
    out.t = T[k] * w00 + T[k + 1] * w10 + T[k + fw] * w01 + T[k + fw + 1] * w11;
    out.s = S[fx < 0.5 ? (fy < 0.5 ? k : k + fw) : fy < 0.5 ? k + 1 : k + fw + 1];
    return out;
  };
}

/** Punkt am Kartenrand: side 0 = West, 1 = Ost, 2 = Nord, 3 = Süd; t = Lage längs des Rands (0…1). */
const edgePt = (W, H, side, t, out = 0) => [[-out, t * H], [W + out, t * H], [t * W, -out], [t * W, H + out]][side];

/**
 * Gelände bauen. cfg: { W, H, seed, scale (local|county|realm|continent), land (inland|coast|bay|peninsula|islands|lakes),
 * relief (lowland|hills|range_edge|range|highland|continent), climate (temperate|cold|dry|wet), wet (0…1 Feuchte-Zuschlag) }.
 * Liefert das Rastermodell, das die übrigen Schritte lesen.
 */
export function buildLand(cfg) {
  const { W, H, seed, scale, land, relief, climate } = cfg;
  const P = rng((seed ^ 0x2f6b1d3) >>> 0);
  const gw = Math.ceil(W / G);
  const gh = Math.ceil(H / G);
  const n = gw * gh;
  const X = (i) => (i + 0.5) * G;
  const Y = (j) => (j + 0.5) * G;
  const cont = scale === 'continent';

  // --- Rauschen (Wellenlängen relativ zur Karte, damit alle Maßstäbe gleich dicht wirken) ---------------------------
  const warp = fbm(P.int(1e9), 2);
  const coastN = fbm(P.int(1e9), 4, 0.62);
  const hillN = fbm(P.int(1e9), 3, 0.5);
  const detN = fbm(P.int(1e9), 3, 0.5);
  const ridgeN = ridged(P.int(1e9), 4);
  const edgeN = fbm(P.int(1e9), 3);
  const plateauN = fbm(P.int(1e9), 3, 0.5);
  const lw = W / 2.4; // Wellenlänge der Verzerrung
  const warpAmp = W * 0.06;

  // --- Großform: Land (> 0) und Meer (< 0) ----------------------------------------------------------------------------
  const side = P.pick(cont ? [0, 1, 2, 3] : [0, 0, 1, 3, 3, 2]); // Meer eher im Westen und Süden
  const along = side < 2; // Küste läuft senkrecht (West/Ost) oder waagrecht
  const ext = along ? W : H; // Ausdehnung quer zur Küste
  const ext2 = along ? H : W;
  const inward = [[1, 0], [-1, 0], [0, 1], [0, -1]][side];
  const layout = { side, islands: [], gulf: null, tongue: null };
  /** Achse vom Rand aus ins Land (für Golf und Landzunge). */
  const axisFrom = (lenK, sway) => {
    const t0 = P.rnd(0.35, 0.65);
    const a = edgePt(W, H, side, t0, 300);
    const len = ext * lenK;
    const pts = [a];
    for (let k = 1; k <= 4; k++) {
      const p = [a[0] + inward[0] * len * (k / 4), a[1] + inward[1] * len * (k / 4)];
      const sw = ext2 * P.rnd(-sway, sway);
      pts.push([p[0] + (along ? 0 : sw), p[1] + (along ? sw : 0)]);
    }
    return curve(P, pts, 40);
  };
  if (land === 'coast') layout.depth = P.rnd(0.2, 0.3);
  if (land === 'bay') {
    layout.depth = P.rnd(0.08, 0.14);
    layout.gulf = { pts: axisFrom(P.rnd(0.55, 0.7), 0.08), w: ext2 * P.rnd(0.11, 0.16) };
  }
  if (land === 'peninsula') layout.tongue = { pts: axisFrom(P.rnd(0.74, 0.86), 0.1), w: ext2 * P.rnd(0.2, 0.27) };
  if (land === 'islands') {
    const big = { c: [W * P.rnd(0.35, 0.65), H * P.rnd(0.4, 0.6)], r: H * P.rnd(0.3, 0.38), sx: P.rnd(1.2, 1.8) };
    layout.islands.push(big);
    for (let k = 0, m = 4 + P.int(4), g = 0; k < m && g < 300; g++) {
      const c = [W * P.rnd(0.05, 0.95), H * P.rnd(0.06, 0.94)];
      const r = H * P.rnd(0.06, 0.15);
      const sx = P.rnd(0.9, 1.7);
      if (layout.islands.some((q) => Math.hypot((q.c[0] - c[0]) / Math.max(q.sx, sx), q.c[1] - c[1]) < q.r + r + H * 0.05)) continue;
      layout.islands.push({ c, r, sx });
      k++;
    }
  }
  if (cont && (land === 'coast' || land === 'bay')) {
    // Erdteil: weitere Meeresarme und Binnenmeere
    layout.extra = [];
    for (let k = 0, m = 1 + P.int(2); k < m; k++) layout.extra.push({ c: [W * P.rnd(0.15, 0.85), H * P.rnd(0.15, 0.85)], r: H * P.rnd(0.12, 0.2), sx: P.rnd(1, 2.2) });
  }
  const gulfF = layout.gulf ? lineField(layout.gulf.pts, W, H) : null;
  const tongueF = layout.tongue ? lineField(layout.tongue.pts, W, H) : null;
  const coastAmp = cont ? 0.95 : 0.75;
  // Landmaß: Grundform (−1 … 1, Küste bei 0) plus verzerrtes Rauschen – gibt Buchten, Kaps und vorgelagerte Inseln
  const landness = (x, y) => {
    if (land === 'inland' || land === 'lakes') return 1;
    const wx = x + warpAmp * warp(x / lw, y / lw);
    const wy = y + warpAmp * warp(x / lw + 31.7, y / lw + 7.3);
    const N = coastN(wx / (W / 3.2), wy / (W / 3.2)) * 2;
    let base;
    if (land === 'coast' || land === 'bay') {
      base = 2.6 * ([wx, W - wx, wy, H - wy][side] / ext - layout.depth);
      if (gulfF) {
        const g = gulfF(wx, wy);
        base = Math.min(base, (2.6 * (g.d - layout.gulf.w * (1 - 0.8 * g.t))) / ext2);
      }
      for (const e of layout.extra || []) base = Math.min(base, 2.2 * ((Math.hypot((wx - e.c[0]) / e.sx, wy - e.c[1]) - e.r) / H));
    } else if (land === 'peninsula') {
      const g = tongueF(wx, wy);
      const ww = layout.tongue.w * (1 - 0.5 * g.t) * sstep(1.03, 0.88, g.t);
      const root = 2.6 * (0.08 - [wx, W - wx, wy, H - wy][side] / ext);
      base = Math.max(Math.max(-0.9, (1.6 * (ww - g.d)) / Math.max(ww, 60)), root);
    } else {
      base = -0.7;
      for (const isl of layout.islands) {
        const d = Math.hypot((wx - isl.c[0]) / isl.sx, wy - isl.c[1]) / isl.r;
        base = Math.max(base, 1.1 - 1.2 * d);
      }
    }
    return base + coastAmp * N;
  };

  // --- Gebirge: Achsen, Kammhöhe mit Sätteln (Pässen), Vorberge ------------------------------------------------------
  const ranges = [];
  const addRange = (pts, w, crest = 0.62) => {
    const cpts = curve(P, pts, 80);
    // Pässe: Sättel im Kamm, an denen später Straßen queren
    const passes = [];
    for (let k = 0, m = 1 + P.int(cont ? 2 : 3); k < m; k++) passes.push(P.rnd(0.15, 0.85));
    const cn = fbm(P.int(1e9), 3);
    const ph = P.rnd(0, 50);
    // Kammhöhe und Gürtelbreite längs der Achse vorab als Tafel (0…1 in 256 Schritten)
    const crestT = new Float32Array(257);
    const widthT = new Float32Array(257);
    for (let k = 0; k <= 256; k++) {
      const tt = k / 256;
      let cr = crest * (0.75 + 0.4 * (cn(tt * 5, ph) * 0.5 + 0.5));
      for (const tp of passes) cr *= 1 - 0.45 * Math.exp(-(((tt - tp) / 0.03) ** 2));
      crestT[k] = cr * sstep(0, 0.1, tt) * sstep(0, 0.1, 1 - tt);
      widthT[k] = 0.8 + 0.4 * (cn(tt * 4 + 7, ph) * 0.5 + 0.5);
    }
    ranges.push({ pts: cpts, f: lineField(cpts, W, H), w, crest, passes, crestT, widthT, steep: P.R() < 0.5 ? 1 : -1 });
  };
  const rel = relief;
  if (rel === 'range_edge') {
    const s = P.pick([0, 1, 2, 3].filter((k) => !(land !== 'inland' && land !== 'lakes' && k === side)));
    const inset = P.rnd(0.1, 0.15);
    const lo = s < 2 ? H : W;
    const mk = (t) => {
      const off = inset + P.rnd(-0.03, 0.03);
      return s === 0 ? [W * off, t * lo] : s === 1 ? [W * (1 - off), t * lo] : s === 2 ? [t * lo, H * off * 1.6] : [t * lo, H * (1 - off * 1.6)];
    };
    addRange([-0.15, 0.22, 0.5, 0.78, 1.15].map(mk), H * P.rnd(0.13, 0.18), P.rnd(0.66, 0.76));
  } else if (rel === 'range') {
    // quer über die Karte, leicht gebogen
    const horiz = P.R() < 0.6;
    const pts = [];
    const c0 = P.rnd(0.38, 0.62);
    for (let k = 0; k <= 4; k++) {
      const t = -0.12 + k * 0.31;
      const off = c0 + P.rnd(-0.1, 0.1);
      pts.push(horiz ? [t * W, off * H] : [off * W, t * H]);
    }
    addRange(pts, H * P.rnd(0.11, 0.15), P.rnd(0.66, 0.76));
  } else if (rel === 'continent') {
    for (let k = 0, m = 2 + P.int(3); k < m; k++) {
      const c = [W * P.rnd(0.12, 0.88), H * P.rnd(0.15, 0.85)];
      const a = P.rnd(0, Math.PI);
      const len = W * P.rnd(0.3, 0.55);
      const pts = [];
      for (let j = 0; j <= 4; j++) {
        const t = (j / 4 - 0.5) * len;
        const bend = Math.sin((j / 4) * Math.PI) * len * P.rnd(-0.18, 0.18);
        pts.push([c[0] + Math.cos(a) * t - Math.sin(a) * bend, c[1] + Math.sin(a) * t + Math.cos(a) * bend]);
      }
      addRange(pts, H * P.rnd(0.055, 0.085), P.rnd(0.62, 0.76));
    }
  }
  const hillAmp = { lowland: 0.04, hills: 0.16, range_edge: 0.1, range: 0.09, highland: 0.11, continent: 0.1 }[rel] ?? 0.1;
  const hasPlateau = rel === 'highland' || (rel === 'continent' && P.R() < 0.5);
  const plateauPh = [P.rnd(0, 40), P.rnd(0, 40)];

  // Durchlaufender Flusstrog im Binnenland: ein großer Fluss quert die Karte von Rand zu Rand
  let trough = null;
  if (land === 'inland' || land === 'lakes' || (land === 'coast' && P.R() < 0.4)) {
    const horiz = P.R() < 0.6;
    const pts = [];
    const c0 = P.rnd(0.3, 0.7);
    for (let k = 0; k <= 5; k++) {
      const t = -0.05 + k * 0.22;
      const off = c0 + P.rnd(-0.12, 0.12);
      pts.push(horiz ? [t * W, off * H] : [off * W, t * H]);
    }
    if (P.R() < 0.5) pts.reverse();
    // an der Küste läuft der Trog vom Binnenrand zum Meer
    if (land === 'coast') {
      const t0 = P.rnd(0.3, 0.7);
      const a = edgePt(W, H, side, t0, 0);
      pts.length = 0;
      for (let k = 5; k >= 0; k--) {
        const s = k / 5;
        const p = [a[0] + inward[0] * ext * s, a[1] + inward[1] * ext * s];
        const sway = ext2 * P.rnd(-0.1, 0.1) * (k > 0 && k < 5 ? 1 : 0.2);
        pts.push([p[0] + (along ? 0 : sway), p[1] + (along ? sway : 0)]);
      }
    }
    const cp = curve(P, pts, 60);
    trough = { pts: cp, f: lineField(cp, W, H), w: H * 0.12 };
  }

  // --- Höhe ---------------------------------------------------------------------------------------------------------
  const h = new Float32Array(n);
  const Lm = new Float32Array(n);
  // Meeresanteil festlegen: Landmaß so verschieben, dass etwa der gewünschte Anteil unter 0 liegt
  const seaShare = { coast: P.rnd(0.22, 0.32), bay: P.rnd(0.32, 0.42), peninsula: P.rnd(0.44, 0.54), islands: P.rnd(0.58, 0.68) }[land];
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) Lm[j * gw + i] = landness(X(i), Y(j));
  let shift = 0;
  if (seaShare !== undefined) {
    const sorted = Float32Array.from(Lm).sort();
    shift = -sorted[Math.floor(seaShare * (n - 1))];
    for (let c = 0; c < n; c++) Lm[c] += shift;
  }
  const rangeMask = new Float32Array(n); // 0…1: wie sehr die Zelle zum Gebirge gehört
  for (let j = 0; j < gh; j++) {
    for (let i = 0; i < gw; i++) {
      const c = j * gw + i;
      const x = X(i);
      const y = Y(j);
      const L = Lm[c];
      let v = L >= 0 ? 0.03 + 0.12 * sstep(0, 0.9, L) : Math.max(-0.4, L * 0.6);
      // Hügel
      const fadeH = sstep(-0.05, 0.25, L);
      const hn = hillN(x / (W / 6), y / (W / 6)) * 1.6 + 0.5;
      const dn = detN(x / (W / 24), y / (W / 24));
      v += fadeH * hillAmp * (clamp(hn, 0, 1.4) ** 2 * 0.9 + 0.25 * dn);
      // Gebirge
      let rm = 0;
      for (const R of ranges) {
        const q = R.f(x, y);
        const tt = q.t;
        // Seite: steil (schmal) oder sanft (breit, mit Vorbergen); Rand des Gürtels unregelmäßig
        const sgn = q.s * R.steep;
        const kt = Math.round(clamp(tt, 0, 1) * 256);
        const w = R.w * (sgn > 0 ? 0.8 : 1.25) * R.widthT[kt];
        if (q.d > w * 2.6) continue;
        const dd = Math.max(0, q.d + R.w * 0.35 * edgeN(x / (W / 9), y / (W / 9)));
        const crest = R.crestT[kt];
        const z = dd / w;
        const core = Math.exp(-z * z * 1.7);
        const rid = ridgeN(x / (W / 9), y / (W / 9));
        const fadeR = sstep(-0.15, 0.05, L);
        v += fadeR * crest * (core * (0.25 + 0.95 * rid) + 0.16 * Math.exp(-z * z * 0.45) * (0.5 + rid));
        rm = Math.max(rm, core * sstep(0, 0.1, tt) * sstep(0, 0.1, 1 - tt));
      }
      rangeMask[c] = rm;
      // Hochland: Hochfläche mit steilem Rand
      if (hasPlateau) {
        const pn = plateauN(x / (W / 3) + plateauPh[0], y / (W / 3) + plateauPh[1]);
        v += sstep(0, 0.2, L) * 0.28 * sstep(-0.02, 0.1, pn);
      }
      // Flusstrog
      if (trough) {
        const q = trough.f(x, y);
        v -= 0.09 * Math.exp(-((q.d / trough.w) ** 2)) * (0.5 + 0.5 * q.t);
        v -= 0.05 * q.t; // Gefälle zum Auslass
      }
      h[c] = v;
    }
  }

  // --- Meer: unter 0 und mit dem offenen Meer (Kartenrand) verbunden ------------------------------------------------
  const sea = new Uint8Array(n);
  if (land !== 'inland' && land !== 'lakes') {
    const q = [];
    for (let i = 0; i < gw; i++) for (const j of [0, gh - 1]) if (h[j * gw + i] < 0) (sea[j * gw + i] = 1), q.push(j * gw + i);
    for (let j = 0; j < gh; j++) for (const i of [0, gw - 1]) if (h[j * gw + i] < 0 && !sea[j * gw + i]) (sea[j * gw + i] = 1), q.push(j * gw + i);
    // Inseln liegen ganz im Meer: dort auch tiefe Stellen innen als Meer zählen
    while (q.length) {
      const c = q.pop();
      const i = c % gw;
      const j = (c - i) / gw;
      for (let k = 0; k < 4; k++) {
        const ni = i + DX[k];
        const nj = j + DY[k];
        if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue;
        const nc = nj * gw + ni;
        if (!sea[nc] && h[nc] < 0) (sea[nc] = 1), q.push(nc);
      }
    }
  }
  // abgeschlossene Senken unter 0 im Land: flaches Tiefland
  for (let c = 0; c < n; c++) if (!sea[c] && h[c] < 0.02) h[c] = 0.02 + (h[c] < 0 ? 0.004 * (h[c] + 0.4) : h[c] * 0.1);

  // --- Klima: Wind, Regen, Temperatur --------------------------------------------------------------------------------
  const windA = P.pick([0, 0, 0, 0.5, -0.5, Math.PI / 2]) + P.rnd(-0.2, 0.2); // Wind weht aus Westen (Richtung +x)
  const wv = [Math.cos(windA), Math.sin(windA)];
  const q0 = { temperate: 1, cold: 0.85, dry: 0.42, wet: 1.35 }[climate] ?? 1;
  const moist = new Float32Array(n);
  {
    // Zellen in Windrichtung abarbeiten: überwiegt die waagrechte Komponente spaltenweise, sonst zeilenweise
    const qv = new Float32Array(n);
    const byCol = Math.abs(wv[0]) >= Math.abs(wv[1]);
    const n1 = byCol ? gw : gh;
    const n2 = byCol ? gh : gw;
    const s1 = byCol ? Math.sign(wv[0]) || 1 : Math.sign(wv[1]) || 1;
    const slope2 = byCol ? wv[1] / Math.abs(wv[0]) : wv[0] / Math.abs(wv[1]);
    for (let a1 = 0; a1 < n1; a1++) {
      const u = s1 > 0 ? a1 : n1 - 1 - a1;
      for (let v = 0; v < n2; v++) {
        const i = byCol ? u : v;
        const j = byCol ? v : u;
        const c = j * gw + i;
        const pu = u - s1;
        const pv = Math.round(v - slope2);
        const ok = pu >= 0 && pu < n1 && pv >= 0 && pv < n2;
        const up = ok ? (byCol ? pv * gw + pu : pu * gw + pv) : -1;
        let q = up >= 0 ? qv[up] : q0;
        const hp = up >= 0 ? h[up] : h[c];
        if (sea[c]) {
          q = Math.min(q0 * 1.15, q + 0.06);
          moist[c] = q;
        } else {
          const rise = Math.max(0, h[c] - hp);
          const rain = q * (0.006 + 2.2 * rise);
          q = Math.max(0, q - rain + 0.002 * q0);
          moist[c] = q * 0.55 + rain * 18;
        }
        qv[c] = q;
      }
    }
  }

  // --- Abtragung: Flüsse graben Täler ---------------------------------------------------------------------------------
  const fill = new Float32Array(n);
  const rec = new Int32Array(n);
  const outlet = new Uint8Array(n);
  const border = (c) => {
    const i = c % gw;
    const j = (c - i) / gw;
    return i === 0 || j === 0 || i === gw - 1 || j === gh - 1;
  };
  for (let c = 0; c < n; c++) outlet[c] = sea[c] || border(c) ? 1 : 0;
  const order = new Int32Array(n);
  const A = new Float32Array(n);
  const rain = new Float32Array(n);
  for (let c = 0; c < n; c++) rain[c] = 0.35 + clamp(moist[c], 0, 2);
  // Der Fluss im Trog kommt von jenseits des Kartenrands: dort fließt das Wasser seines oberen Laufs zu
  let inflow = -1;
  if (trough) {
    const p = trough.pts[0];
    const i0 = clamp(Math.round(p[0] / G - 0.5), 0, gw - 1);
    const j0 = clamp(Math.round(p[1] / G - 0.5), 0, gh - 1);
    // auf den nächsten Randpunkt schieben
    const dl = [i0, gw - 1 - i0, j0, gh - 1 - j0];
    const m = dl.indexOf(Math.min(...dl));
    const ii = m === 0 ? 0 : m === 1 ? gw - 1 : i0;
    const jj = m === 2 ? 0 : m === 3 ? gh - 1 : j0;
    inflow = jj * gw + ii;
    if (!sea[inflow]) {
      outlet[inflow] = 0;
      rain[inflow] += n * 0.1;
      for (let d = -4; d <= 4; d++) {
        if (!d) continue;
        const ni = m < 2 ? ii : ii + d;
        const nj = m < 2 ? jj + d : jj;
        if (ni >= 0 && nj >= 0 && ni < gw && nj < gh && !sea[nj * gw + ni]) h[nj * gw + ni] += 0.06 * (1 - Math.abs(d) / 6);
      }
    } else inflow = -1;
  }

  /** Senken auffüllen (Priority-Flood), mit eps leichtes Gefälle über Flächen. */
  // Eimer-Warteschlange statt Halde (O(n)): Reihenfolge auf 1/4096 des Höhenbereichs genau – für das Gefälle über
  // Flächen genügt das, denn jede Zelle liegt immer um eps über der Zelle, von der aus sie erreicht wurde
  const NB = 4096;
  const nextQ = new Int32Array(n);
  const headQ = new Int32Array(NB + 1);
  const tailQ = new Int32Array(NB + 1);
  const floodFast = (eps) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (let c = 0; c < n; c++) (lo = Math.min(lo, h[c])), (hi = Math.max(hi, h[c]));
    hi += eps * n + 1e-3;
    const k = NB / (hi - lo);
    headQ.fill(-1);
    tailQ.fill(-1);
    const push = (v, c) => {
      const b = Math.min(NB, Math.max(0, Math.floor((v - lo) * k)));
      nextQ[c] = -1;
      if (headQ[b] < 0) headQ[b] = c;
      else nextQ[tailQ[b]] = c;
      tailQ[b] = c;
      return b;
    };
    const closed = new Uint8Array(n);
    for (let c = 0; c < n; c++) {
      if (!outlet[c]) continue;
      fill[c] = h[c];
      closed[c] = 1;
      push(h[c], c);
    }
    for (let b = 0; b <= NB; b++) {
      while (headQ[b] >= 0) {
        const c = headQ[b];
        headQ[b] = nextQ[c];
        const i = c % gw;
        const j = (c - i) / gw;
        const fc = fill[c];
        for (let q = 0; q < 8; q++) {
          const ni = i + DX[q];
          const nj = j + DY[q];
          if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue;
          const nc = nj * gw + ni;
          if (closed[nc]) continue;
          closed[nc] = 1;
          const v = h[nc] > fc + eps ? h[nc] : fc + eps;
          fill[nc] = v;
          const nb = push(v, nc);
          if (nb < b) b = nb; // (kommt nicht vor, sicherheitshalber)
        }
      }
    }
  };
  const flood = (eps) => {
    if (eps > 0) return floodFast(eps);
    const closed = new Uint8Array(n);
    const heap = new Heap(4096);
    for (let c = 0; c < n; c++) {
      if (!outlet[c]) continue;
      fill[c] = h[c];
      closed[c] = 1;
      heap.push(h[c], c);
    }
    while (heap.n) {
      const c = heap.pop();
      const i = c % gw;
      const j = (c - i) / gw;
      const fc = fill[c];
      for (let k = 0; k < 8; k++) {
        const ni = i + DX[k];
        const nj = j + DY[k];
        if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue;
        const nc = nj * gw + ni;
        if (closed[nc]) continue;
        closed[nc] = 1;
        const v = h[nc] > fc + eps ? h[nc] : fc + eps;
        fill[nc] = v;
        heap.push(v, nc);
      }
    }
  };
  /** Abfluss: steilster Nachbar auf der aufgefüllten Fläche, Reihenfolge vom Auslass aufwärts, Einzugsgebiet. */
  const drain = (fix) => {
    const ndon = new Int32Array(n + 1);
    for (let c = 0; c < n; c++) {
      if (outlet[c]) {
        rec[c] = c;
        continue;
      }
      const i = c % gw;
      const j = (c - i) / gw;
      let best = -1;
      let bs = 0;
      for (let k = 0; k < 8; k++) {
        const ni = i + DX[k];
        const nj = j + DY[k];
        if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue;
        const nc = nj * gw + ni;
        const s = (fill[c] - fill[nc]) / DL[k];
        if (s > bs) (bs = s), (best = nc);
      }
      rec[c] = best < 0 ? c : best;
      if (best < 0) outlet[c] = 1;
    }
    if (fix) fix();
    for (let c = 0; c < n; c++) if (rec[c] !== c) ndon[rec[c] + 1]++;
    for (let c = 0; c < n; c++) ndon[c + 1] += ndon[c];
    const don = new Int32Array(n);
    const pos = ndon.slice(0, n);
    for (let c = 0; c < n; c++) if (rec[c] !== c) don[pos[rec[c]]++] = c;
    let head = 0;
    let tail = 0;
    for (let c = 0; c < n; c++) if (rec[c] === c) order[tail++] = c;
    while (head < tail) {
      const c = order[head++];
      for (let k = ndon[c]; k < ndon[c + 1]; k++) order[tail++] = don[k];
    }
    for (let c = 0; c < n; c++) A[c] = rain[c];
    for (let k = n - 1; k >= 0; k--) {
      const c = order[k];
      if (rec[c] !== c) A[rec[c]] += A[c];
    }
    return { ndon, don };
  };
  const iters = 4;
  const Kc = 0.02;
  for (let it = 0; it < iters; it++) {
    // Abflusswege ändern sich von Schritt zu Schritt kaum: nur jedes zweite Mal neu berechnen
    if (it % 2 === 0) {
      flood(1e-5);
      drain();
    }
    for (let k = 0; k < n; k++) {
      const c = order[k];
      if (rec[c] === c || sea[c]) continue;
      const r = rec[c];
      const i = c % gw;
      const dl = Math.abs((r % gw) - i) + Math.abs(Math.floor(r / gw) - Math.floor(c / gw)) > 1 ? Math.SQRT2 : 1;
      const f = (Kc * Math.sqrt(A[c])) / dl;
      const nh = (h[c] + f * Math.max(0.02, h[r])) / (1 + f);
      // Gebirge hebt sich nach: Kämme bleiben stehen, Täler werden tiefer
      h[c] = Math.max(0.02, nh + 0.25 * (h[c] - nh) * rangeMask[c]);
    }
  }
  // Hänge etwas glätten (Hügelland statt Nadeln)
  {
    const t = new Float32Array(h);
    for (let j = 1; j < gh - 1; j++) {
      for (let i = 1; i < gw - 1; i++) {
        const c = j * gw + i;
        if (sea[c]) continue;
        let s = 0;
        let m = 0;
        for (let k = 0; k < 8; k++) {
          const nc = c + DY[k] * gw + DX[k];
          if (sea[nc]) continue;
          s += t[nc];
          m++;
        }
        if (m) h[c] = t[c] * 0.6 + (s / m) * 0.4;
      }
    }
  }

  // --- Seen: Becken in Tälern und am Gebirgsfuß; jeder See hat einen Abfluss (im Trockenen auch abflusslose) ---------
  flood(1e-5);
  drain();
  const lakeWant = { lakes: 14 + P.int(10) }[land] ?? ({ wet: 4, cold: 5, dry: 2, temperate: 3 }[climate] ?? 3) + P.int(3) - (scale === 'local' ? 1 : 0);
  const lakeSites = [];
  {
    const cand = [];
    for (let j = 6; j < gh - 6; j++) {
      for (let i = 6; i < gw - 6; i++) {
        const c = j * gw + i;
        if (sea[c] || h[c] > 0.55 || A[c] < 25 || rangeMask[c] > 0.7) continue;
        let nearSea = false;
        for (let dj = -6; dj <= 6 && !nearSea; dj += 3) for (let di = -6; di <= 6 && !nearSea; di += 3) if (sea[(j + dj) * gw + i + di]) nearSea = true;
        if (nearSea) continue;
        // bevorzugt: Gebirgsfuß (Zungenbeckenseen), Hochtäler, im Seenland überall
        const score = (land === 'lakes' ? 1 : 0.3) + rangeMask[c] * 1.4 * (1 - rangeMask[c]) * 2 + (h[c] > 0.2 ? 0.3 : 0) + P.R() * 0.8;
        cand.push([score, c]);
      }
    }
    cand.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    const minD = (land === 'lakes' ? 16 : 30) * (W / 5600);
    for (const [, c] of cand) {
      if (lakeSites.length >= lakeWant) break;
      const i = c % gw;
      const j = (c - i) / gw;
      if (lakeSites.some((s) => Math.hypot(s[0] - i, s[1] - j) < minD)) continue;
      lakeSites.push([i, j, c]);
    }
  }
  for (const [i, j, c] of lakeSites) {
    // längs des Tals gestreckt (Richtung des Abflusses)
    const r = rec[c];
    let ax = (r % gw) - i;
    let ay = Math.floor(r / gw) - j;
    const L = Math.hypot(ax, ay) || 1;
    ax /= L;
    ay /= L;
    const ra = (land === 'lakes' ? P.rnd(3, 7) : P.rnd(3, 6)) * (scale === 'continent' ? 1.2 : 1);
    const rb = ra / P.rnd(1.4, 2.6);
    const depth = P.rnd(0.035, 0.07);
    for (let dj = -Math.ceil(ra) - 1; dj <= Math.ceil(ra) + 1; dj++) {
      for (let di = -Math.ceil(ra) - 1; di <= Math.ceil(ra) + 1; di++) {
        const ni = i + di;
        const nj = j + dj;
        if (ni < 1 || nj < 1 || ni >= gw - 1 || nj >= gh - 1) continue;
        const u = (di * ax + dj * ay) / ra;
        const v = (-di * ay + dj * ax) / rb;
        const d2 = u * u + v * v;
        if (d2 < 1) h[nj * gw + ni] -= depth * (1 - d2) * (1 - d2);
      }
    }
  }
  // Senken finden (ohne Gefälle aufgefüllt): Wasserfläche bis zur Überlaufhöhe
  flood(0);
  const siteSet = new Set(lakeSites.map((s) => s[2]));
  let natural = 0;
  const lake = new Int16Array(n).fill(-1);
  const lakes = [];
  {
    const dep = new Uint8Array(n);
    // ganze Senke (auch der flache Saum), sonst läge der Rand tiefer als der Seespiegel
    for (let c = 0; c < n; c++) if (!sea[c] && fill[c] > h[c] + 1e-6) dep[c] = 1;
    const seen = new Uint8Array(n);
    for (let c0 = 0; c0 < n; c0++) {
      if (!dep[c0] || seen[c0]) continue;
      const cells = [];
      const st = [c0];
      seen[c0] = 1;
      while (st.length) {
        const c = st.pop();
        cells.push(c);
        const i = c % gw;
        const j = (c - i) / gw;
        for (let k = 0; k < 8; k++) {
          const ni = i + DX[k];
          const nj = j + DY[k];
          if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue;
          const nc = nj * gw + ni;
          if (dep[nc] && !seen[nc]) (seen[nc] = 1), st.push(nc);
        }
      }
      let deep = 0;
      for (const c of cells) deep = Math.max(deep, fill[c] - h[c]);
      // nur gewollte Becken werden Seen (dazu höchstens eine große natürliche Senke); der Rest wird aufgefüllt
      const wanted = cells.some((c) => siteSet.has(c)) || (natural < 1 && cells.length >= 40);
      if (!cells.some((c) => siteSet.has(c)) && wanted) natural++;
      const raise = (c) => (h[c] = fill[c] + 0.0015 * (((c * 2654435761) >>> 0) / 4294967296));
      // Wasser nur, wo die Senke tief genug ist (flache Säume werden Ufer) – davon das größte zusammenhängende Stück
      let lakeCells = [];
      // große flache Becken nicht ganz fluten: Schwelle anheben, bis der See eine vernünftige Größe hat
      const maxCells = land === 'lakes' ? 260 : 200;
      for (let thr = 0.004; thr < 0.06 && (thr === 0.004 || lakeCells.length > maxCells); thr *= 1.5) {
        lakeCells = [];
        if (!(cells.length >= 6 && deep > 0.01 && wanted)) break;
        const deepSet = new Set(cells.filter((c) => fill[c] - h[c] > thr));
        const done = new Set();
        for (const c0 of deepSet) {
          if (done.has(c0)) continue;
          const piece = [];
          const st = [c0];
          done.add(c0);
          while (st.length) {
            const c = st.pop();
            piece.push(c);
            const i = c % gw;
            const j = (c - i) / gw;
            for (let k = 0; k < 8; k++) {
              const nc = (j + DY[k]) * gw + i + DX[k];
              if (deepSet.has(nc) && !done.has(nc)) (done.add(nc), st.push(nc));
            }
          }
          if (piece.length > lakeCells.length) lakeCells = piece;
        }
      }
      if (lakeCells.length >= 6) {
        const id = lakes.length;
        const inLake = new Set(lakeCells);
        for (const c of lakeCells) lake[c] = id;
        for (const c of cells) if (!inLake.has(c)) raise(c);
        let low = lakeCells[0];
        for (const c of lakeCells) if (h[c] < h[low]) low = c;
        lakes.push({ id, cells: lakeCells, level: fill[lakeCells[0]], low, salt: false });
      } else for (const c of cells) raise(c); // kleine Mulden: auffüllen (mit Spur von Unebenheit, sonst laufen Bäche schnurgerade)
    }
  }
  // Salzseen (nur trocken): kein Abfluss – der tiefste Punkt wird zur Senke
  if (climate === 'dry') {
    for (const lk of lakes) {
      if (P.R() < 0.55) {
        lk.salt = true;
        outlet[lk.low] = 1;
      }
    }
  }
  // Seeflächen eben (Höhe = Spiegel), danach Abfluss mit leichtem Gefälle zum Auslass
  for (const lk of lakes) for (const c of lk.cells) h[c] = lk.salt ? Math.min(h[c], lk.level) : lk.level;
  flood(1e-6);
  // Jeder See entwässert über genau eine Stelle: die Zelle, über die die Flut ihn zuerst erreicht hat; innerhalb des
  // Sees läuft alles dorthin (sonst gäbe es bei gleich hohen Sätteln zwei Abflüsse)
  const lakeFix = () => {
    for (const lk of lakes) {
      if (lk.salt) continue;
      let entry = lk.cells[0];
      for (const c of lk.cells) if (fill[c] < fill[entry]) entry = c;
      // Auslass: der tiefste Nachbar außerhalb
      const ei = entry % gw;
      const ej = (entry - ei) / gw;
      let out = -1;
      for (let k = 0; k < 8; k++) {
        const ni = ei + DX[k];
        const nj = ej + DY[k];
        if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue;
        const nc = nj * gw + ni;
        if (lake[nc] !== lk.id && (out < 0 || fill[nc] < fill[out])) out = nc;
      }
      if (out < 0) continue;
      rec[entry] = out;
      const seen = new Set([entry]);
      const q = [entry];
      while (q.length) {
        const c = q.shift();
        const i = c % gw;
        const j = (c - i) / gw;
        for (let k = 0; k < 8; k++) {
          const ni = i + DX[k];
          const nj = j + DY[k];
          if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue;
          const nc = nj * gw + ni;
          if (lake[nc] !== lk.id || seen.has(nc)) continue;
          seen.add(nc);
          rec[nc] = c;
          q.push(nc);
        }
      }
    }
  };
  const { ndon, don } = drain(lakeFix);
  // Auslass je See: die erste Zelle außerhalb, in die der See entwässert
  for (const lk of lakes) {
    lk.outlet = -1;
    if (lk.salt) continue;
    for (const c of lk.cells) {
      const r = rec[c];
      if (r !== c && lake[r] !== lk.id) {
        lk.outlet = r;
        break;
      }
    }
  }

  // Hangneigung (für Siedlungen, Straßen, Symbole)
  const slope = new Float32Array(n);
  for (let j = 0; j < gh; j++) {
    for (let i = 0; i < gw; i++) {
      const c = j * gw + i;
      const l = h[j * gw + Math.max(0, i - 1)];
      const r = h[j * gw + Math.min(gw - 1, i + 1)];
      const u = h[Math.max(0, j - 1) * gw + i];
      const d = h[Math.min(gh - 1, j + 1) * gw + i];
      slope[c] = Math.hypot(r - l, d - u) / 2;
    }
  }
  // Temperatur 0 (eisig) … 1 (heiß): Klima, Höhe, Norden kälter
  const temp = new Float32Array(n);
  const t0 = { temperate: 0.62, cold: 0.32, dry: 0.78, wet: 0.66 }[climate] ?? 0.62;
  for (let c = 0; c < n; c++) {
    const j = Math.floor(c / gw);
    temp[c] = clamp(t0 - 0.6 * Math.max(0, h[c]) - (cont ? 0.28 : 0.08) * (1 - j / gh) + 0.04 * (j / gh), 0, 1);
  }
  // Feuchte mitteln und an Gewässern anheben
  const wet = new Float32Array(n);
  for (let j = 0; j < gh; j++) {
    for (let i = 0; i < gw; i++) {
      let s = 0;
      let m = 0;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const ni = i + di;
          const nj = j + dj;
          if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue;
          s += moist[nj * gw + ni];
          m++;
        }
      }
      const c = j * gw + i;
      wet[c] = clamp((s / m) * 0.62 + (cfg.wet || 0), 0, 1.6);
    }
  }
  return { gw, gh, n, G, W, H, h, sea, lake, lakes, rec, order, A, ndon, don, slope, temp, wet, rangeMask, ranges, trough, layout, Lm, outlet, X, Y, wind: wv };
}
