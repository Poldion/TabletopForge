// Regionalkarte: Gelände malen (vom Renderer mb-render.js für scene.scale === 'region' aufgerufen). Zwei Stile:
// Farbe (gedeckte Töne auf Papier) und Tusche auf Pergament (Sepia, Flecken, Schraffur). Alles kommt aus dem Inhalt
// der Szene, damit Änderungen im Kartenbauer sofort sichtbar sind: Bodenflächen (grounds) als weiche Farbzonen,
// Füllbereiche als Farbe unter den Symbolen, Äcker als Flickenteppich, Flüsse als Tuschelinien mit Ufern, Meer und
// Seen mit Küstenlinie und Wasserlinien parallel zum Ufer, Straßen durchgezogen, Wege gestrichelt, Grenzen
// strichpunktiert, ein Kartenrahmen.
import { valueNoise, hashStr, rng } from '../mb-geom.js';

const PAL = {
  colour: {
    land: [224, 222, 190], stain: 0.06, vignette: 0.1, sea: '#a3c0b8', seaDeep: 'rgba(96,140,138,.38)', seaLine: '70,112,110', coast: '#3a2b1a', coastW: 1.9,
    river: '#8fb5b1', riverInk: '#3a2b1a', riverThin: '#4f7f80', bank: 1.4, road: '#8c4a2f', track: '#7a5636', border: '156,59,40', frame: '#3a2b1a',
    washes: { gravel: ['#c6b283', 0.3], ash: ['#b4a283', 0.48], snow: ['#f4f3ee', 0.85], leaves: ['#d9c483', 0.45], ruin: ['#e9cf8c', 0.7], mud: ['#a5ad79', 0.55], forest: ['#93a86c', 0.55] },
    fills: { rgForest: ['#9cb176', 0.62], rgPinewood: ['#86a073', 0.62], rgSwampland: ['#a9b07c', 0.6], rgDesert: ['#ebd291', 0.6], rgTundraland: ['#e3e6dc', 0.55], rgRange: ['#b4a283', 0.4], rgHills: ['#c6b283', 0.35] },
    crops: { grain: '#dcc77c', mixed: '#cfcc86', fallow: '#c9ba8e', meadow: '#b6c27c', plowed: '#c2a47a', young: '#b9c983' },
    fieldInk: '90,70,40', fieldAlpha: 0.5,
  },
  parchment: {
    land: [233, 216, 174], stain: 0.11, vignette: 0.22, sea: '#d3c096', seaDeep: 'rgba(150,120,75,.22)', seaLine: '92,68,40', coast: '#3a2816', coastW: 2.1,
    river: '#e4d2a7', riverInk: '#3a2816', riverThin: '#3a2816', bank: 1.8, road: '#4a3520', track: '#5a432a', border: '90,52,30', frame: '#3a2816',
    washes: { gravel: ['#d6bf8f', 0.32], ash: ['#c9b081', 0.32], snow: ['#f6eedb', 0.6], leaves: ['#e0c995', 0.28], ruin: ['#ead19c', 0.4], mud: ['#cdbb8b', 0.4], forest: ['#d4bf92', 0.3] },
    fills: { rgForest: ['#dcc596', 0.32], rgPinewood: ['#d6be8f', 0.32], rgSwampland: ['#cfbc8a', 0.4], rgDesert: ['#efd9a6', 0.4], rgTundraland: ['#f1e6cc', 0.4], rgRange: ['#c9b081', 0.3], rgHills: ['#d6bf8f', 0.25] },
    crops: null,
    fieldInk: '74,52,30', fieldAlpha: 0.34,
  },
};
// Stil „Bemalt“: warmes Wiesengrün, Ödnis ocker-oliv, Heide senfgelb, Schnee hellgrau, Wasser graublau mit Tiefenverlauf
PAL.illustrated = {
  land: [89, 109, 63], stain: 0.08, vignette: 0.03, sea: '#7aa0a8', seaDeep: 'rgba(52,82,94,.86)', seaLine: '230,240,238', coast: '#e6efec', coastW: 2.4,
  river: '#7fa2ad', riverInk: '#bdd6da', riverEdge: 'rgba(56,86,96,.55)', riverThin: '#7fa2ad', bank: 2.6, road: '#8b5e3c', track: '#8f6a45', border: '120,40,30', frame: null,
  washes: { gravel: ['#6f8048', 0.3], ash: ['#8e8c86', 0.6], snow: ['#e4e6e5', 0.96], leaves: ['#6b6420', 0.62], ruin: ['#9c9150', 0.8], mud: ['#6b6420', 0.72], forest: ['#4a5e34', 0.4] },
  fills: { rgForest: ['#43703a', 0.35], rgPinewood: ['#3d6838', 0.35], rgSwampland: ['#8f9238', 0.65], rgDesert: ['#c8ad72', 0.8], rgTundraland: ['#e4e8e8', 0.85], rgRange: ['#8e8c86', 0.35], rgHills: ['#6f8f42', 0.25] },
  crops: { grain: '#a8843f', mixed: '#8c6a3c', fallow: '#86704c', meadow: '#7a9446', plowed: '#6e4a2c', young: '#86963e' },
  fieldInk: '58,38,20', fieldAlpha: 0.95, painted: true,
};
const RIVER_MAX = 10; // Wasserstriche bis zu diesem Halbmesser sind Flüsse (Linien), breitere Flächen

/** Kennung für den Zwischenspeicher: alles, was das Gelände der Regionalkarte bestimmt. */
export function regionKey(scene) {
  return JSON.stringify(['region', scene.cols, scene.rows, scene.biome, scene.style, scene.seed, scene.water, scene.paths, scene.roads, scene.grounds, scene.fields, (scene.fills || []).map((f) => [f.kind, f.shape]), orcCamps(scene).map((o) => [o.x, o.y, o.s])]);
}
const orcCamps = (scene) => (scene.objects || []).filter((o) => o.t === 'rgOrcCamp');

/** Formen zeichnen; grow > 0 dehnt Wasser aus (Land schrumpft), grow < 0 umgekehrt. Radierer (sub) wirken mit. */
function shapes(m, list, grow = 0, col = '#fff') {
  m.fillStyle = m.strokeStyle = col;
  m.lineCap = m.lineJoin = 'round';
  for (const s of list) {
    const g = s.sub ? -grow : grow;
    m.globalCompositeOperation = s.sub ? 'destination-out' : 'source-over';
    m.beginPath();
    if (s.k === 'rect') m.rect(s.x - g, s.y - g, s.w + 2 * g, s.h + 2 * g);
    else if (s.k === 'ellipse') {
      if (s.rx + g <= 0.3 || s.ry + g <= 0.3) continue;
      m.ellipse(s.cx, s.cy, s.rx + g, s.ry + g, 0, 0, 7);
    } else if (s.k === 'poly') {
      s.pts.forEach(([x, y], i) => (i ? m.lineTo(x, y) : m.moveTo(x, y)));
      m.closePath();
      if (g) {
        m.lineWidth = 2 * Math.abs(g);
        if (g > 0) {
          m.fill();
          m.stroke();
        } else {
          m.fill();
          const op = m.globalCompositeOperation;
          m.globalCompositeOperation = s.sub ? 'source-over' : 'destination-out';
          m.stroke();
          m.globalCompositeOperation = op;
        }
        continue;
      }
    } else if (!s.pts?.length) continue;
    else if (s.pts.length === 1) {
      if (s.r + g <= 0.3) continue;
      m.arc(s.pts[0][0], s.pts[0][1], s.r + g, 0, 7);
    } else {
      if (s.r + g <= 0.3) continue;
      s.pts.forEach(([x, y], i) => (i ? m.lineTo(x, y) : m.moveTo(x, y)));
      m.lineWidth = 2 * (s.r + g);
      m.stroke();
      continue;
    }
    m.fill();
  }
  m.globalCompositeOperation = 'source-over';
}

/** Fläche aus Formen weich gezeichnet – in Viertelauflösung (weich ist sie ohnehin, und so viel schneller). */
function softLayer(canvas, W, H, list, blur, col, alpha) {
  const q = 4;
  const w = Math.ceil(W / q);
  const h = Math.ceil(H / q);
  const a = canvas(w, h);
  const m = a.getContext('2d');
  const b = canvas(w, h);
  const bx = b.getContext('2d');
  bx.scale(1 / q, 1 / q);
  shapes(bx, list, 0, '#fff');
  // Schatten-Trick: die Form weit daneben zeichnen, nur ihr weicher Schatten landet im Bild
  m.save();
  m.shadowColor = col;
  m.shadowBlur = Math.max(1, blur / q);
  m.shadowOffsetX = 30000;
  m.drawImage(b, -30000, 0);
  m.restore();
  b.width = b.height = 0;
  return { cv: a, alpha };
}

const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Bemalt: Weichzeichnung einer Farbzone ausfransen – der Rand wird mit Rauschen verschoben (innen bleibt sie voll,
 * außen leer), so verlaufen Wiese, Heide, Ödnis und Schnee wie mit dem Pinsel ineinander. nz: Rauschen je Pixel.
 */
function fray(cv, nz, k = 1) {
  const m = cv.getContext('2d');
  const img = m.getImageData(0, 0, cv.width, cv.height);
  const d = img.data;
  for (let i = 3, j = 0; i < d.length; i += 4, j++) {
    const t = d[i] / 255;
    if (t <= 0.002 || t >= 0.998) continue;
    const u = t + (nz[j] - 0.5) * 1.6 * k * t * (1 - t) * 4;
    d[i] = 255 * smooth(0.12, 0.88, u);
  }
  m.putImageData(img, 0, 0);
}

/** Rauschen in Viertelauflösung (zwei Oktaven) für die ausgefransten Ränder. */
function frayNoise(W, H, seed) {
  const q = 4;
  const w = Math.ceil(W / q);
  const h = Math.ceil(H / q);
  const a = valueNoise((seed ^ 0x77f3) >>> 0);
  const b = valueNoise((seed ^ 0x1c3d) >>> 0);
  const out = new Float32Array(w * h);
  for (let y = 0, j = 0; y < h; y++) for (let x = 0; x < w; x++, j++) out[j] = a((x * q) / 110, (y * q) / 110) * 0.65 + b((x * q) / 38, (y * q) / 38) * 0.35;
  return out;
}

/**
 * Bemalte Flüsse: Breite leicht schwankend, dunkler Außenrand, heller Saum, Wasser, innen zwei wellige helle Linien.
 * Jede Schicht für alle Striche zugleich (sonst zeichnet der nächste Strich seinen Rand über das Wasser des vorigen).
 */
function paintedRivers(r, strokes, rw, pal, nz) {
  const f = (p) => 1 + (nz(p[0] / 80, p[1] / 80) - 0.5) * 0.36;
  const list = strokes.map((s) => ({ w: rw(s), pts: s.pts.length > 1 ? s.pts : [s.pts[0], [s.pts[0][0] + 0.1, s.pts[0][1]]] }));
  // Breite leicht schwankend, das Ufer fein gezackt (Ausschlag ±1,5 px, Wellenlänge ~15 px)
  const ww = (w, a, b) => w * (f(a) + f(b)) * 0.5 + 3 * Math.sin((a[0] + a[1]) / 2.4);
  const pass = (extra, col) => {
    r.strokeStyle = col;
    for (const { w, pts } of list) {
      for (let i = 1; i < pts.length; i++) {
        r.lineWidth = ww(w, pts[i - 1], pts[i]) + extra;
        r.beginPath();
        r.moveTo(pts[i - 1][0], pts[i - 1][1]);
        r.lineTo(pts[i][0], pts[i][1]);
        r.stroke();
      }
    }
  };
  pass(2 * pal.bank + 2, pal.riverEdge);
  pass(2 * pal.bank, pal.riverInk);
  pass(0, pal.river);
  // je Ufer zwei helle Linien parallel zum Ufer (bei 6 und 12 px), dichter abgetastet
  r.strokeStyle = 'rgba(236,246,246,.7)';
  for (const { w, pts } of list) {
    if (w < 14) continue;
    const dense = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3));
      for (let q = 1; q <= m; q++) dense.push([a[0] + ((b[0] - a[0]) * q) / m, a[1] + ((b[1] - a[1]) * q) / m]);
    }
    const lines = w >= 30 ? [6, 12] : [Math.min(6, w * 0.22)];
    for (const side of [-1, 1]) {
      for (const [li, inset] of lines.entries()) {
        r.lineWidth = 2;
        r.beginPath();
        for (let i = 0; i < dense.length; i++) {
          const a = dense[Math.max(0, i - 2)];
          const b = dense[Math.min(dense.length - 1, i + 2)];
          const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          const p = dense[i];
          // folgt dem gezackten Ufer
          const wave = 1.5 * Math.sin((p[0] + p[1]) / 2.4) + Math.sin((p[0] - p[1]) / (30 + li * 9)) * 0.8;
          const off = side * (w * f(p) * 0.5 - inset + wave);
          const x = p[0] - ((b[1] - a[1]) / L) * off;
          const y = p[1] + ((b[0] - a[0]) / L) * off;
          if (i) r.lineTo(x, y);
          else r.moveTo(x, y);
        }
        r.stroke();
      }
    }
  }
}

/**
 * Bemalt: Acker als kleine Parzellen schräg von oben – das Viereck längs in zwei bis drei Stücke geteilt (je höchstens
 * hausgroß), jedes mit eigener Frucht, vier bis sechs gebogenen Furchen, Zaun mit Pfosten, hier und da Heuballen.
 */
function paintedField(c, f, pal, P) {
  let [p0, p1, p2, p3] = f.pts;
  if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < Math.hypot(p2[0] - p1[0], p2[1] - p1[1])) [p0, p1, p2, p3] = [p1, p2, p3, p0];
  const lp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const long = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  const n = Math.max(1, Math.min(3, Math.round(long / 48)));
  const kinds = Object.keys(pal.crops);
  for (let i = 0; i < n; i++) {
    const A = lp(p0, p1, i / n);
    const B = lp(p0, p1, (i + 1) / n);
    const C = lp(p3, p2, (i + 1) / n);
    const D = lp(p3, p2, i / n);
    const crop = i === 0 ? f.crop : kinds[P.int(kinds.length)];
    const quad = () => {
      c.beginPath();
      c.moveTo(A[0], A[1]);
      c.lineTo(B[0], B[1]);
      c.lineTo(C[0], C[1]);
      c.lineTo(D[0], D[1]);
      c.closePath();
    };
    quad();
    c.fillStyle = pal.crops[crop] || pal.crops.mixed;
    c.globalAlpha = pal.fieldAlpha;
    c.fill();
    c.globalAlpha = 1;
    // Furchen: gebogen, von der einen zur anderen Schmalseite
    c.save();
    quad();
    c.clip();
    const m = crop === 'meadow' ? 3 : 4 + P.int(3);
    const bend = (P.R() < 0.5 ? -1 : 1) * P.rnd(0.12, 0.22);
    // Furchen längs der längeren Seite der Parzelle, quer dazu gebogen
    const alongAB = Math.hypot(B[0] - A[0], B[1] - A[1]) >= Math.hypot(D[0] - A[0], D[1] - A[1]);
    const [s0, s1, e0, e1] = alongAB ? [A, D, B, C] : [A, B, D, C];
    const len = Math.hypot(e0[0] - s0[0], e0[1] - s0[1]);
    const cl = Math.hypot(s1[0] - s0[0], s1[1] - s0[1]) || 1;
    const ux = (s1[0] - s0[0]) / cl;
    const uy = (s1[1] - s0[1]) / cl;
    c.strokeStyle = `rgba(${pal.fieldInk},${crop === 'meadow' ? 0.25 : 0.62})`;
    c.lineWidth = 1.6;
    c.beginPath();
    for (let k = 1; k <= m; k++) {
      const a = lp(s0, s1, k / (m + 1));
      const b = lp(e0, e1, k / (m + 1));
      const mid = lp(a, b, 0.5);
      c.moveTo(a[0], a[1]);
      c.quadraticCurveTo(mid[0] + ux * len * bend, mid[1] + uy * len * bend, b[0], b[1]);
    }
    c.stroke();
    c.restore();
    // Zaun: Linie und Pfosten (kurze senkrechte Striche, schräg von oben gesehen)
    c.strokeStyle = 'rgba(74,50,28,.75)';
    c.lineWidth = 1.5;
    quad();
    c.stroke();
    c.strokeStyle = '#4a321c';
    c.lineWidth = 1.6;
    c.beginPath();
    for (const [a, b] of [[A, B], [B, C], [C, D], [D, A]]) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const q = Math.max(1, Math.round(L / 10));
      for (let k = 0; k < q; k++) {
        const pt = lp(a, b, k / q);
        c.moveTo(pt[0], pt[1] + 0.5);
        c.lineTo(pt[0], pt[1] - 3.5);
      }
    }
    c.stroke();
    // Heuballen
    if ((crop === 'grain' || crop === 'meadow' || crop === 'fallow') && P.R() < 0.55) {
      const nb = 1 + P.int(3);
      for (let k = 0; k < nb; k++) {
        const pt = lp(lp(A, B, P.rnd(0.25, 0.75)), lp(D, C, P.rnd(0.25, 0.75)), P.rnd(0.25, 0.75));
        c.fillStyle = 'rgba(16,20,12,.3)';
        c.beginPath();
        c.ellipse(pt[0] + 2.6, pt[1] + 3.4, 5.4, 2.2, 0, 0, 7);
        c.fill();
        c.fillStyle = '#d8b860';
        c.strokeStyle = '#5a4020';
        c.lineWidth = 1;
        c.beginPath();
        c.arc(pt[0], pt[1], 4.8, 0, 7);
        c.fill();
        c.stroke();
        c.beginPath();
        c.arc(pt[0] - 0.6, pt[1] - 0.3, 2.2, 0.5, 5.2);
        c.stroke();
      }
    }
  }
}

/** Papier: Grundton mit großen Flecken, feiner Körnung und dunklerem Rand. */
function paper(c, W, H, pal, seed, canvas) {
  const K = 4;
  const gw = Math.ceil(W / K);
  const gh = Math.ceil(H / K);
  const cv = canvas(gw, gh);
  const m = cv.getContext('2d');
  const img = m.createImageData(gw, gh);
  const d = img.data;
  const n1 = valueNoise((seed ^ 0x51ed) >>> 0);
  const n2 = valueNoise((seed ^ 0x2b7) >>> 0);
  const n3 = valueNoise((seed ^ 0x9a1) >>> 0);
  for (let y = 0, i = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++, i += 4) {
      const px = x * K;
      const py = y * K;
      const big = (n1(px / 700, py / 700) + n1(px / 260 + 40, py / 260 + 11) * 0.6) / 1.6 - 0.5;
      const fine = n2(px / 23, py / 23) - 0.5;
      const blot = Math.max(0, n3(px / 420 + 3, py / 420 + 7) - 0.72) * 2.2;
      const ex = Math.min(px, W - px) / W;
      const ey = Math.min(py, H - py) / H;
      const edge = Math.max(0, 1 - Math.min(ex * 7, ey * 5));
      let k = 1 + big * pal.stain * 2 + fine * 0.035 - blot * pal.stain - edge * edge * pal.vignette;
      let [r0, g0, b0] = pal.land;
      if (pal.painted) {
        // bemalt: große, weiche Hell-Dunkel-Flecken (±8 %) in zwei Größen, leicht ins Oliv und ins Helle verlaufend
        const a1 = n1(px / 580 + 17, py / 580 + 5) - 0.5;
        const a2 = n2(px / 150 + 9, py / 150 + 2) - 0.5;
        k = 1 + (a1 * 0.7 + a2 * 0.3) * 0.32 - edge * edge * pal.vignette;
        const lt = smooth(0.55, 0.9, n3(px / 460 + 21, py / 460 + 13)) * 0.35;
        [r0, g0, b0] = [mix(r0, 111, lt), mix(g0, 128, lt), mix(b0, 72, lt)];
      }
      d[i] = r0 * k;
      d[i + 1] = g0 * k;
      d[i + 2] = b0 * (k - blot * 0.04);
      d[i + 3] = 255;
    }
  }
  m.putImageData(img, 0, 0);
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';
  c.drawImage(cv, 0, 0, W, H);
}

/** Linie durch pts mit leicht zitternder Breite (Tusche). */
function inkLine(c, pts, w, col, seed = 1, dash = null) {
  if (pts.length < 2) return;
  c.strokeStyle = col;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.lineWidth = w;
  if (dash) c.setLineDash(dash);
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
  if (dash) c.setLineDash([]);
}

/**
 * Gelände der Regionalkarte malen. t: Werkzeuge aus mb-render.js ({ canvas, shapeField, gloomMask, biomeOf }).
 * Liefert das Geländeobjekt, das der Renderer erwartet (ground, water, shadow, wf, rf, pf, cf, loops …).
 */
export function paintRegion(scene, t) {
  const { canvas, shapeField, gloomMask, biomeOf } = t;
  const W = scene.cols * 70;
  const H = scene.rows * 70;
  const B = biomeOf(scene);
  const style = B.region || (scene.style === 'parchment' ? 'parchment' : 'colour');
  const pal = PAL[style] || PAL.colour;
  const seed = scene.seed | 0;
  const ground = canvas(W, H);
  const c = ground.getContext('2d');
  paper(c, W, H, pal, seed, canvas);
  const water = scene.water || [];
  const subs = water.filter((s) => s.sub);
  const wide = water.filter((s) => !s.sub && (s.k !== 'brush' || s.r > RIVER_MAX));
  const rivers = water.filter((s) => !s.sub && s.k === 'brush' && s.r <= RIVER_MAX);
  // Reihenfolge wahren: Radierer wirken auf das, was vor ihnen kam
  const wideList = water.filter((s) => s.sub || s.k !== 'brush' || s.r > RIVER_MAX);

  // --- Farbzonen (grounds) und Füllbereiche ---------------------------------------------------------------------------
  const nzFray = pal.painted ? frayNoise(W, H, seed) : null;
  const layer = (list, blur, col, alpha, smooth = false) => {
    if (!list.some((s) => !s.sub)) return;
    const L = softLayer(canvas, W, H, list, blur, col, alpha);
    if (nzFray && !smooth) fray(L.cv, nzFray);
    c.globalAlpha = alpha;
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.drawImage(L.cv, 0, 0, W, H);
    c.globalAlpha = 1;
    L.cv.width = L.cv.height = 0;
  };
  const grounds = scene.grounds || [];
  const soft = pal.painted ? 3.4 : 1; // bemalt: weite, weiche Übergänge
  for (const [g, [col, a]] of Object.entries(pal.washes)) layer(grounds.filter((s) => s.sub || s.g === g), (g === 'snow' ? 14 : 28) * soft * (pal.painted && g === 'snow' ? 2 : 1), col, a, g === 'snow');
  const fills = (scene.fills || []).filter((f) => pal.fills[f.kind]);
  for (const [kind, [col, a]] of Object.entries(pal.fills)) layer(fills.filter((f) => f.kind === kind).map((f) => f.shape), 18 * soft, col, a);
  // Sumpf: kurze waagrechte Wasserstriche in der Fläche
  for (const f of fills.filter((q) => q.kind === 'rgSwampland')) {
    c.save();
    c.beginPath();
    shapesPath(c, f.shape);
    c.clip();
    const P = rng(hashStr(`sw${f.id}`));
    const [x0, y0, x1, y1] = bbox(f.shape);
    c.strokeStyle = style === 'parchment' ? 'rgba(58,40,22,.45)' : 'rgba(70,110,112,.55)';
    c.lineWidth = 1.2;
    c.beginPath();
    for (let y = y0; y < y1; y += 9) for (let x = x0 + P.rnd(0, 20); x < x1; x += P.rnd(18, 34)) (c.moveTo(x, y + P.rnd(-2, 2)), c.lineTo(x + P.rnd(6, 12), y));
    c.stroke();
    c.restore();
  }

  // bemalt: rostbrauner Boden um Orklager (folgt dem Symbol, wenn es verschoben wird)
  if (pal.painted) {
    for (const o of orcCamps(scene)) {
      const R = 78 * (o.s || 1);
      const g = c.createRadialGradient(o.x, o.y + 10, R * 0.15, o.x, o.y + 10, R);
      g.addColorStop(0, 'rgba(128,82,52,.82)');
      g.addColorStop(0.6, 'rgba(132,88,58,.62)');
      g.addColorStop(1, 'rgba(136,94,62,0)');
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(o.x, o.y + 10, R, R * 0.72, 0, 0, 7);
      c.fill();
    }
  }

  // --- Äcker: Flickenteppich mit Furchen ------------------------------------------------------------------------------
  for (const f of scene.fields || []) {
    if (!f.pts || f.pts.length < 3) continue;
    const P = rng((f.seed | 0) + 3);
    if (pal.painted && f.pts.length === 4) {
      paintedField(c, f, pal, P);
      continue;
    }
    c.save();
    c.beginPath();
    f.pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    if (pal.crops) {
      c.fillStyle = pal.crops[f.crop] || pal.crops.mixed;
      c.globalAlpha = pal.fieldAlpha;
      c.fill();
      c.globalAlpha = 1;
    }
    c.clip();
    const [x0, y0, x1, y1] = bbox({ k: 'poly', pts: f.pts });
    const a = P.rnd(0, Math.PI);
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const R = Math.hypot(x1 - x0, y1 - y0) / 2 + 4;
    c.strokeStyle = `rgba(${pal.fieldInk},${(f.crop === 'meadow' ? 0.12 : 0.28) * (pal.painted ? 1.8 : 1)})`;
    c.lineWidth = 0.9;
    c.beginPath();
    for (let s = -R; s <= R; s += f.crop === 'meadow' ? 7 : 4) {
      const ox = Math.cos(a + Math.PI / 2) * s;
      const oy = Math.sin(a + Math.PI / 2) * s;
      c.moveTo(cx + ox - Math.cos(a) * R, cy + oy - Math.sin(a) * R);
      c.lineTo(cx + ox + Math.cos(a) * R, cy + oy + Math.sin(a) * R);
    }
    c.stroke();
    c.restore();
    c.strokeStyle = `rgba(${pal.fieldInk},${pal.painted ? 0.85 : 0.35})`;
    c.lineWidth = pal.painted ? 2 : 1;
    c.beginPath();
    f.pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.stroke();
    if (pal.painted) {
      // Holzzaun: Pfosten in kurzen Abständen
      c.strokeStyle = '#4a321c';
      c.lineWidth = 3.4;
      c.setLineDash([2, 6]);
      c.stroke();
      c.setLineDash([]);
    }
  }

  // bemalt: dunkler, weicher Saum an allen Ufern (liegt unter dem Wasser, nur außen sichtbar)
  if (pal.painted && water.some((s) => !s.sub)) {
    const halo = water.map((s) => (s.k === 'brush' && !s.sub && s.r <= RIVER_MAX ? { ...s, r: (s.r * 4.6 + 6) / 2 + pal.bank } : s));
    const L = softLayer(canvas, W, H, halo, 42, '#1b2a12', 0.35);
    c.globalAlpha = 0.35;
    c.imageSmoothingEnabled = true;
    c.drawImage(L.cv, 0, 0, W, H);
    c.globalAlpha = 1;
    L.cv.width = L.cv.height = 0;
  }

  // --- Flüsse: Ufer in Tusche, Wasser darin; dünne Bäche als einfache Linie ---------------------------------------------
  const rv = canvas(W, H);
  const r = rv.getContext('2d');
  r.lineCap = r.lineJoin = 'round';
  const thick = rivers.filter((s) => s.r >= 1.4);
  const thin = rivers.filter((s) => s.r < 1.4);
  // bemalt: Flüsse breiter gezeichnet, mit hellem, welligem Saum und einer hellen Mittellinie
  const rw = (s) => (pal.painted ? s.r * 4.6 + 6 : 2 * s.r);
  for (const s of thin) inkLine(r, s.pts, pal.painted ? Math.max(3, s.r * 3) : Math.max(1.6, s.r * 2), pal.riverThin);
  if (pal.painted) {
    const nzR = valueNoise((seed ^ 0x5a5a) >>> 0);
    paintedRivers(r, thick, rw, pal, nzR);
  } else {
    for (const s of thick) inkLine(r, s.pts.length > 1 ? s.pts : [s.pts[0], s.pts[0]], rw(s) + 2 * pal.bank, pal.riverInk);
    for (const s of thick) inkLine(r, s.pts.length > 1 ? s.pts : [s.pts[0], s.pts[0]], rw(s), pal.river);
  }
  if (subs.length) shapesErase(r, subs);
  // bemalt: etwas durchscheinend
  if (pal.painted) c.globalAlpha = 0.9;
  c.drawImage(rv, 0, 0);
  c.globalAlpha = 1;

  // --- Meer und Seen --------------------------------------------------------------------------------------------------
  if (wide.length) {
    // Masken in zwei wiederverwendeten Hilfsflächen; Komposition ausdrücklich (nicht über die Form-Zeichnung)
    const m1 = canvas(W, H);
    const m2 = canvas(W, H);
    const x1 = m1.getContext('2d');
    const x2 = m2.getContext('2d');
    const maskInto = (x, grow) => {
      x.globalCompositeOperation = 'source-over';
      x.clearRect(0, 0, W, H);
      shapes(x, wideList, grow, '#fff');
    };
    const tint = (x, col) => {
      x.globalCompositeOperation = 'source-in';
      x.fillStyle = col;
      x.fillRect(0, 0, W, H);
      x.globalCompositeOperation = 'source-over';
    };
    // Küstenlinie: Wasser um die Strichstärke gedehnt, in Tusche
    maskInto(x1, pal.coastW);
    tint(x1, pal.coast);
    c.drawImage(m1, 0, 0);
    // Wasserfläche
    const sea = canvas(W, H);
    const s = sea.getContext('2d');
    maskInto(s, 0);
    tint(s, pal.sea);
    // tieferes Wasser weiter draußen etwas dunkler (weich)
    {
      // nur weiter draußen: die um 55 px geschrumpfte Wasserfläche, weich
      const q = 4;
      const dm = canvas(Math.ceil(W / q), Math.ceil(H / q));
      const dx = dm.getContext('2d');
      dx.scale(1 / q, 1 / q);
      shapes(dx, wideList, pal.painted ? -40 : -55, '#fff');
      const deep = canvas(Math.ceil(W / q), Math.ceil(H / q));
      const dc = deep.getContext('2d');
      dc.save();
      dc.shadowColor = pal.seaDeep;
      dc.shadowBlur = (pal.painted ? 150 : 70) / q;
      dc.shadowOffsetX = 30000;
      dc.drawImage(dm, -30000, 0);
      dc.restore();
      dm.width = dm.height = 0;
      s.save();
      s.globalCompositeOperation = 'source-atop';
      s.imageSmoothingEnabled = true;
      s.drawImage(deep, 0, 0, W, H);
      s.restore();
      deep.width = deep.height = 0;
    }
    // Wasserlinien parallel zum Ufer, nach außen blasser
    const rings = style === 'parchment' ? [[6, 0.8], [13, 0.62], [21, 0.48], [30, 0.34], [41, 0.22], [54, 0.12]] : pal.painted ? [[5, 0.95], [13, 0.7], [23, 0.35]] : [[7, 0.7], [15, 0.5], [24, 0.34], [35, 0.2], [48, 0.1]];
    for (const [dd, a] of rings) {
      maskInto(x1, -dd);
      maskInto(x2, -(dd + 1.5));
      x1.globalCompositeOperation = 'destination-out';
      x1.drawImage(m2, 0, 0);
      tint(x1, `rgba(${pal.seaLine},${a})`);
      s.drawImage(m1, 0, 0);
    }
    // Pergament: das ganze Meer fein waagrecht schraffiert (wie ein Kupferstich), am Ufer frei
    if (style === 'parchment') {
      x2.globalCompositeOperation = 'source-over';
      x2.clearRect(0, 0, W, H);
      x2.strokeStyle = `rgba(${pal.seaLine},.2)`;
      x2.lineWidth = 1;
      x2.beginPath();
      for (let y = 4.5; y < H; y += 8) {
        x2.moveTo(0, y);
        for (let x = 0; x <= W; x += 140) x2.lineTo(x, y + Math.sin(x / 140 + y * 0.37) * 1.2);
      }
      x2.stroke();
      maskInto(x1, -62);
      x2.globalCompositeOperation = 'destination-in';
      x2.drawImage(m1, 0, 0);
      x2.globalCompositeOperation = 'source-over';
      s.drawImage(m2, 0, 0);
    }
    // Pergament: getüpfelter Saum am Ufer
    if (style === 'parchment') {
      // Band am Ufer als Maske, Punkte getrennt zeichnen und darauf beschneiden (source-in wirkt auf die ganze Fläche)
      maskInto(x1, 0);
      maskInto(x2, -24);
      x1.globalCompositeOperation = 'destination-out';
      x1.drawImage(m2, 0, 0);
      x2.globalCompositeOperation = 'source-over';
      x2.clearRect(0, 0, W, H);
      const P = rng(seed + 31);
      x2.fillStyle = `rgba(${pal.seaLine},.55)`;
      x2.beginPath();
      for (let i = 0, nn = (W * H) / 240; i < nn; i++) x2.rect(P.rnd(0, W), P.rnd(0, H), 1.5, 1.5);
      x2.fill();
      x2.globalCompositeOperation = 'destination-in';
      x2.drawImage(m1, 0, 0);
      x2.globalCompositeOperation = 'source-over';
      s.drawImage(m2, 0, 0);
    }
    c.drawImage(sea, 0, 0);
    sea.width = sea.height = 0;
    // Mündungen: das Flusswasser öffnet die Küstenlinie
    x2.globalCompositeOperation = 'source-over';
    x2.clearRect(0, 0, W, H);
    x2.lineCap = x2.lineJoin = 'round';
    for (const s2 of thick) inkLine(x2, s2.pts.length > 1 ? s2.pts : [s2.pts[0], s2.pts[0]], rw(s2), pal.river);
    maskInto(x1, pal.coastW + 1.5);
    x2.globalCompositeOperation = 'destination-in';
    x2.drawImage(m1, 0, 0);
    if (pal.painted) {
      // bemalt: nur die Küstenlinie öffnen, nicht ins offene Wasser malen (sonst heller Fleck vor der Mündung)
      maskInto(x1, -3);
      x2.globalCompositeOperation = 'destination-out';
      x2.filter = 'blur(4px)';
      x2.drawImage(m1, 0, 0);
      x2.filter = 'none';
    }
    x2.globalCompositeOperation = 'source-over';
    c.drawImage(m2, 0, 0);
    m1.width = m1.height = m2.width = m2.height = 0;
  }
  rv.width = rv.height = 0;

  // --- Straßen, Wege, Grenzen ----------------------------------------------------------------------------------------
  const paths = scene.paths || [];
  if (pal.painted) {
    // bemalt: breite, weiche Feldwege in Ockerbraun ohne Kontur (Wege schmaler), leicht verwischt
    const rl = canvas(W, H);
    const rc = rl.getContext('2d');
    for (const [list, wd, col] of [[paths.filter((q) => q.kind !== 'border'), (q) => Math.max(10, Math.min(18, q.r * 8)), pal.track], [scene.roads || [], (q) => Math.max(24, Math.min(40, q.r * 13)), pal.road]]) {
      for (const q of list) if (!q.sub && q.pts?.length > 1) inkLine(rc, q.pts, wd(q), col, 1);
    }
    c.save();
    c.globalAlpha = 0.8;
    c.filter = 'blur(1.5px)';
    c.drawImage(rl, 0, 0);
    c.restore();
    rl.width = rl.height = 0;
    for (const q of paths) if (!q.sub && q.kind === 'border' && q.pts?.length > 1) inkLine(c, q.pts, 3, `rgba(${pal.border},.7)`, 1, [16, 7, 3, 7]);
  } else {
    for (const s of scene.roads || []) if (!s.sub && s.pts?.length > 1) inkLine(c, s.pts, Math.max(2, Math.min(6, s.r * 1.15)), pal.road, 1);
    for (const s of paths) {
      if (s.sub || !(s.pts?.length > 1)) continue;
      if (s.kind === 'border') inkLine(c, s.pts, 2.6, `rgba(${pal.border},.75)`, 1, [14, 6, 3, 6]);
      else inkLine(c, s.pts, Math.max(1.4, Math.min(4, s.r * 1.1)), pal.track, 1, [7, 5]);
    }
  }

  // --- Rahmen -------------------------------------------------------------------------------------------------------
  if (pal.frame) {
    c.strokeStyle = pal.frame;
    c.lineWidth = 3;
    c.strokeRect(12, 12, W - 24, H - 24);
    c.lineWidth = 1.2;
    c.strokeRect(20, 20, W - 40, H - 40);
  }

  // --- Felder für Platzprüfung und Spiel (wie im übrigen Renderer, in Viertel-Auflösung) --------------------------------
  const grow = (list, k) => list.map((s) => (s.k === 'brush' && !s.sub ? { ...s, r: s.r + k } : s));
  const empty = shapeField([], W, H);
  return {
    ground,
    water: canvas(1, 1),
    shadow: canvas(1, 1),
    wf: shapeField(grow(water, 6), W, H),
    loops: [],
    levels: [],
    cf: empty,
    caveLoops: [],
    rf: shapeField(grow(scene.roads || [], 10), W, H),
    pf: shapeField(grow(paths.filter((s) => s.kind !== 'border'), 8), W, H, 0),
    gloom: gloomMask(scene.grounds || [], W, H),
  };
}

/** Radierer (sub) auf einer Ebene anwenden. */
function shapesErase(m, subs) {
  shapes(m, subs.map((s) => ({ ...s, sub: true })), 0, '#000');
}
function shapesPath(c, s) {
  if (s.k === 'rect') c.rect(s.x, s.y, s.w, s.h);
  else if (s.k === 'ellipse') c.ellipse(s.cx, s.cy, s.rx, s.ry, 0, 0, 7);
  else if (s.k === 'poly') {
    s.pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
  }
}
function bbox(s) {
  if (s.k === 'rect') return [s.x, s.y, s.x + s.w, s.y + s.h];
  if (s.k === 'ellipse') return [s.cx - s.rx, s.cy - s.ry, s.cx + s.rx, s.cy + s.ry];
  const xs = s.pts.map((p) => p[0]);
  const ys = s.pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
