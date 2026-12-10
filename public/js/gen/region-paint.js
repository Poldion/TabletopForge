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
// Stil „Bemalt“: mittleres warmes Wiesengrün mit gemalter Fleckigkeit und Körnung, Ödnis gelblich-oliv, Heide senfgelb,
// Schnee/Nebel fast weiß, Wasser graublau-petrol (am Ufer heller, in der Mitte dunkel) mit hellen Uferlinien
PAL.illustrated = {
  land: [91, 114, 64], stain: 0.08, vignette: 0.02, sea: '#8cadb0', seaDeep: 'rgba(78,102,109,.97)', seaDeepRgb: [78, 102, 109], strait: '#627f82', straitDeep: '#516d70', lakeMid: 'rgba(78,102,109,.5)', lakeDeep: 'rgba(56,82,90,.92)', seaLine: '176,208,208', coast: 'rgba(58,66,40,.8)', coastW: 1.6,
  river: '#688e98', riverInk: '#4e6458', riverEdge: 'rgba(38,56,44,.55)', riverLine: 'rgba(170,206,208,.95)', riverThin: '#688a8d', bank: 1.7, road: '#7b6039', track: '#7e633d', border: '120,40,30', frame: null,
  fog: [228, 231, 232],
  washes: { gravel: ['#6f8048', 0.3], ash: ['#8e8c86', 0.6], snow: ['#e4e8e9', 0.98], leaves: ['#6b6420', 0.62], ruin: ['#968a50', 0.92], mud: ['#686115', 0.88], forest: ['#48602f', 0.35] },
  fills: { rgForest: ['#43703a', 0.1], rgPinewood: ['#3d6838', 0.1], rgSwampland: ['#8f9238', 0.65], rgDesert: ['#c8ad72', 0.8], rgTundraland: ['#e4e8e8', 0.85], rgRange: ['#8e8c86', 0.35], rgHills: ['#6f8f42', 0.25] },
  crops: { grain: '#a8843f', mixed: '#8c6a3c', fallow: '#86704c', meadow: '#7a9446', plowed: '#6e4a2c', young: '#86963e' },
  fieldInk: '58,38,20', fieldAlpha: 0.95, painted: true,
};
const RIVER_MAX = 10; // Wasserstriche bis zu diesem Halbmesser sind Flüsse (Linien), breitere Flächen

/** Kennung für den Zwischenspeicher: alles, was das Gelände der Regionalkarte bestimmt. */
export function regionKey(scene) {
  return JSON.stringify(['region', scene.cols, scene.rows, scene.biome, scene.style, paintSeed(scene), scene.water, scene.paths, scene.roads, scene.grounds, scene.fields, (scene.fills || []).map((f) => [f.kind, f.shape]), orcCamps(scene).map((o) => [o.x, o.y, o.s])]);
}
const orcCamps = (scene) => (scene.objects || []).filter((o) => o.t === 'rgOrcCamp');
const paintSeed = (scene) => (Number.isFinite(scene.region?.look) ? scene.region.look : scene.seed) | 0;

/** Formen zeichnen; grow > 0 dehnt Wasser aus (Land schrumpft), grow < 0 umgekehrt. Radierer (sub) wirken mit. */
function shapes(m, list, grow = 0, col = '#fff') {
  m.fillStyle = m.strokeStyle = col;
  m.lineCap = m.lineJoin = 'round';
  // Flächen mit runs (shoreRuns): ihr Ufer wird erst abgetragen, wenn alle gefüllt sind
  const later = [];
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
          if (s.runs && !s.sub) {
            later.push(s);
            continue;
          }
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
  if (later.length) {
    m.globalCompositeOperation = 'destination-out';
    m.lineWidth = 2 * Math.abs(grow);
    m.beginPath();
    for (const s of later) for (const run of s.runs) run.forEach(([x, y], i) => (i ? m.lineTo(x, y) : m.moveTo(x, y)));
    m.stroke();
  }
  m.globalCompositeOperation = 'source-over';
}

/**
 * Wasserflächen, die einander überlappen (See, breiter Fluss, Meer), als eine Fläche behandeln: die Stücke eines
 * Umrisses, die in einer anderen Fläche liegen, sind kein Ufer. runs = die übrigen Stücke; shapes() trägt beim
 * Schrumpfen nur an ihnen ab. So laufen die Uferlinien von der einen Fläche in die andere, statt jede zu umranden.
 */
function shoreRuns(list) {
  const polys = list.filter((s) => s.k === 'poly' && !s.sub && s.pts?.length > 2);
  if (polys.length < 2) return list;
  const boxes = new Map(polys.map((s) => [s, bbox(s)]));
  const inside = (pts, x, y) => {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i];
      const [xj, yj] = pts[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  return list.map((s) => {
    if (!boxes.has(s)) return s;
    const [ax0, ay0, ax1, ay1] = boxes.get(s);
    const others = polys.filter((o) => {
      if (o === s) return false;
      const [bx0, by0, bx1, by1] = boxes.get(o);
      return bx0 < ax1 && bx1 > ax0 && by0 < ay1 && by1 > ay0;
    });
    if (!others.length) return s;
    const n = s.pts.length;
    const keep = s.pts.map((p, i) => {
      const q = s.pts[(i + 1) % n];
      const mx = (p[0] + q[0]) / 2;
      const my = (p[1] + q[1]) / 2;
      return !others.some((o) => inside(o.pts, mx, my));
    });
    const first = keep.indexOf(false);
    if (first < 0) return s;
    const runs = [];
    let cur = null;
    for (let j = 1; j <= n; j++) {
      const i = (first + j) % n;
      if (keep[i]) {
        if (!cur) cur = [s.pts[i]];
        cur.push(s.pts[(i + 1) % n]);
      } else if (cur) {
        runs.push(cur);
        cur = null;
      }
    }
    if (cur) runs.push(cur);
    return { ...s, runs };
  });
}

/** Fläche aus Formen weich gezeichnet – in Viertelauflösung (weich ist sie ohnehin, und so viel schneller). */
function softLayer(canvas, W, H, list, blur, col, alpha, grow = 0, edge = false) {
  const q = 4;
  const w = Math.ceil(W / q);
  const h = Math.ceil(H / q);
  // mit Rand rechnen: Formen, die über die Karte hinausreichen, bleiben am Kartenrand voll deckend
  const pad = Math.ceil((blur * 1.5) / q) + 2;
  const a = canvas(w + 2 * pad, h + 2 * pad);
  const m = a.getContext('2d');
  const b = canvas(w + 2 * pad, h + 2 * pad);
  const bx = b.getContext('2d');
  bx.translate(pad, pad);
  bx.scale(1 / q, 1 / q);
  shapes(bx, list, grow, '#fff');
  // Kartenrand nach außen fortsetzen (die Randzeile in den Rand gedehnt): was am Rand deckt, deckt dort voll – gleich,
  // wie weit die Form über die Karte hinausreicht
  bx.setTransform(1, 0, 0, 1, 0, 0);
  bx.globalCompositeOperation = 'copy';
  bx.imageSmoothingEnabled = false;
  const e = 1; // eine Zeile innerhalb des Rands abgreifen (die äußerste ist bei gebrochenen Maßen nur halb gedeckt)
  for (const [sx, sy, sw, sh, dx, dy, dw, dh] of edge ? [
    [pad, pad + e, w, 1, pad, 0, w, pad], [pad, pad + h - 1 - e, w, 1, pad, pad + h, w, pad],
  ] : []) {
    bx.save();
    bx.beginPath();
    bx.rect(dx, dy, dw, dh);
    bx.clip();
    bx.drawImage(b, sx, sy, sw, sh, dx, dy, dw, dh);
    bx.restore();
  }
  for (const [sx, dx] of edge ? [[pad + e, 0], [pad + w - 1 - e, pad + w]] : []) {
    bx.save();
    bx.beginPath();
    bx.rect(dx, 0, pad, h + 2 * pad);
    bx.clip();
    bx.drawImage(b, sx, 0, 1, h + 2 * pad, dx, 0, pad, h + 2 * pad);
    bx.restore();
  }
  bx.globalCompositeOperation = 'source-over';
  // Schatten-Trick: die Form weit daneben zeichnen, nur ihr weicher Schatten landet im Bild
  m.save();
  m.shadowColor = col;
  m.shadowBlur = Math.max(1, blur / q);
  m.shadowOffsetX = 30000;
  m.drawImage(b, -30000, 0);
  m.restore();
  b.width = b.height = 0;
  const out = canvas(w, h);
  out.getContext('2d').drawImage(a, -pad, -pad);
  a.width = a.height = 0;
  return { cv: out, alpha };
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
function fray(cv, nz, k = 1, patch = 0) {
  const m = cv.getContext('2d');
  const img = m.getImageData(0, 0, cv.width, cv.height);
  const d = img.data;
  for (let i = 3, j = 0; i < d.length; i += 4, j++) {
    const t = d[i] / 255;
    if (t <= 0.002) continue;
    // patch: im Inneren scheint der Untergrund fleckig durch (Ödnis und Heide sind nicht einfarbig gestrichen)
    const thin = patch ? 1 - patch * smooth(0.42, 0.8, nz[j]) : 1;
    if (t >= 0.998) {
      if (patch) d[i] = 255 * thin;
      continue;
    }
    const u = t + (nz[j] - 0.5) * 1.6 * k * t * (1 - t) * 4;
    d[i] = 255 * smooth(0.12, 0.88, u) * thin;
  }
  m.putImageData(img, 0, 0);
}

/** Bemalt: Fläche nur in Streifen und Flecken stehen lassen (Deckkraft × Rauschen) – Pinselspuren in zweiter Farbe. */
function streak(cv, nz, lo, hi) {
  const m = cv.getContext('2d');
  const img = m.getImageData(0, 0, cv.width, cv.height);
  const d = img.data;
  for (let i = 3, j = 0; i < d.length; i += 4, j++) {
    if (d[i]) d[i] *= smooth(lo, hi, nz[j]);
  }
  m.putImageData(img, 0, 0);
}

/** Rauschen in Viertelauflösung (zwei Oktaven) für die ausgefransten Ränder. */
function frayNoise(W, H, seed, l1 = 110, l2 = 38, flat = 1) {
  const q = 4;
  const w = Math.ceil(W / q);
  const h = Math.ceil(H / q);
  const a = valueNoise((seed ^ 0x77f3) >>> 0);
  const b = valueNoise((seed ^ 0x1c3d) >>> 0);
  const out = new Float32Array(w * h);
  for (let y = 0, j = 0; y < h; y++) for (let x = 0; x < w; x++, j++) out[j] = a((x * q) / l1, (y * q * flat) / l1) * 0.65 + b((x * q) / l2, (y * q * flat) / l2) * 0.35;
  return out;
}

/** Linienzug glätten (Catmull-Rom durch die Punkte) und gleichmäßig etwa alle step px abtasten. */
function resample(pts, step = 5, src = null) {
  if (pts.length < 2) return pts.slice();
  if (src) src.push(0);
  const P = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  const out = [pts[0]];
  let acc = 0;
  let prev = pts[0];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = P(i - 1);
    const p1 = P(i);
    const p2 = P(i + 1);
    const p3 = P(i + 2);
    const m = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 2));
    for (let q = 1; q <= m; q++) {
      const t = q / m;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (2 * p1[0] + (p2[0] - p0[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * t3);
      const y = 0.5 * (2 * p1[1] + (p2[1] - p0[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * t3);
      acc += Math.hypot(x - prev[0], y - prev[1]);
      prev = [x, y];
      if (acc >= step) {
        out.push(prev);
        if (src) src.push(i + t);
        acc = 0;
      }
    }
  }
  const e = pts[pts.length - 1];
  const l = out[out.length - 1];
  if (Math.hypot(e[0] - l[0], e[1] - l[1]) > 0.5) {
    out.push(e);
    if (src) src.push(pts.length - 1);
  }
  return out;
}

/**
 * Bemalt: Uferlinie eines Vielecks wie mit dem Pinsel gezogen – lange Kanten werden unterteilt und wellig versetzt
 * (kleine Buchten und Nasen, Ausschlag rund 3 px); die Ecken bleiben, wo sie sind, dichte Vielecke unverändert.
 */
function scallop(pts) {
  const out = [];
  let arc = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 0.01) continue;
    const nx = -(b[1] - a[1]) / L;
    const ny = (b[0] - a[0]) / L;
    const m = Math.max(1, Math.round(L / 7));
    for (let q = 0; q < m; q++) {
      const t = q / m;
      const u = arc + L * t;
      const k = (2.2 * Math.sin(u / 5.6) + 1.2 * Math.sin(u / 2.3 + 1.7) + 1.4 * Math.sin(u / 13.1 + 0.6)) * Math.min(1, q, m - q);
      out.push([a[0] + (b[0] - a[0]) * t + nx * k, a[1] + (b[1] - a[1]) * t + ny * k]);
    }
    arc += L;
  }
  return out;
}

/**
 * Bemalte Flüsse: der Lauf geglättet, die Ufer wellig (kleine Buchten im Abstand von rund 23 px, beide Ufer verschieden),
 * schmaler grauerer Rand, graublau-petrolfarbenes Wasser, innen je Ufer ein bis zwei helle, wellige Linien.
 * Jede Schicht für alle Striche zugleich (sonst zeichnet der nächste Strich seinen Rand über das Wasser des vorigen).
 */
function paintedRivers(r, strokes, rw, pal, nz) {
  // gezackte Ufer: Stützwerte in unregelmäßigem Abstand (im Mittel alle 12 px) mit zufälligem Ausschlag, dazwischen
  // gerade – kleine Nasen und Buchten mit Ecken, wie mit dem Pinsel gesetzt
  const hsh = (k, salt) => {
    let x = (Math.imul(k, 374761393) + Math.imul(salt, 668265263)) | 0;
    x = Math.imul(x ^ (x >>> 13), 1274126177);
    return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
  };
  const CELL = 13;
  const knot = (k, salt) => [(k + 0.12 + 0.76 * hsh(k, salt)) * CELL, hsh(k, salt + 77) * 2 - 1];
  const jag = (u, salt) => {
    const i = Math.floor(u / CELL);
    let a = knot(i - 1, salt);
    let b = knot(i, salt);
    if (u > b[0]) {
      a = b;
      b = knot(i + 1, salt);
    }
    return a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0] || 1);
  };
  // Striche, die aneinander anschließen (ein Fluss besteht oft aus vielen kurzen Stücken mit wachsender Breite), zu
  // Läufen verketten – sonst hätte jedes Stück eigene Buchten und die Linien rissen ab
  const chains = [];
  for (const s of strokes) {
    const pts = s.pts.length > 1 ? s.pts : [s.pts[0], [s.pts[0][0] + 0.1, s.pts[0][1]]];
    const w = rw(s);
    const last = chains[chains.length - 1];
    const e = last && last.pts[last.pts.length - 1];
    if (e && Math.hypot(e[0] - pts[0][0], e[1] - pts[0][1]) < 1.5) {
      for (let i = 1; i < pts.length; i++) {
        last.pts.push(pts[i]);
        last.w.push(w);
      }
    } else chains.push({ pts: pts.slice(), w: pts.map(() => w) });
  }
  const list = chains.map((ch) => {
    const src = [];
    const base = resample(ch.pts, 3, src);
    const salt = Math.round(ch.pts[0][0] * 7 + ch.pts[0][1] * 13) | 0;
    const n = base.length;
    const nrm = new Array(n);
    // halbe Breite je Ufer (links, rechts): Grundbreite schwankt langsam, dazu Buchten und Nasen je Ufer für sich
    const hl = new Float32Array(n);
    const hr = new Float32Array(n);
    const wd = new Float32Array(n);
    const arcs = new Float32Array(n);
    let arc = 0;
    let mean = 0;
    for (let i = 0; i < n; i++) {
      // Richtung über einen weiten Abstand (ruhige Normalen, sonst falten sich die Ufer)
      const a = base[Math.max(0, i - 4)];
      const b = base[Math.min(n - 1, i + 4)];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      nrm[i] = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
      if (i) arc += Math.hypot(base[i][0] - base[i - 1][0], base[i][1] - base[i - 1][1]);
      arcs[i] = arc;
      const k = Math.min(ch.w.length - 1, Math.floor(src[i]));
      const w0 = ch.w[k] + (ch.w[Math.min(ch.w.length - 1, k + 1)] - ch.w[k]) * (src[i] - k);
      wd[i] = w0;
      mean += w0 / n;
      const amp = Math.min(8.6, w0 * 0.185);
      const x = base[i][0];
      const y = base[i][1];
      const half = (w0 / 2) * (1 + (nz(x / 85 + 9, y / 85 + 4) - 0.5) * 0.24);
      const bl = 0.55 + 0.9 * nz(x / 60 + 2, y / 60 + 6);
      const br = 0.55 + 0.9 * nz(x / 57 + 40, y / 57 + 17);
      hl[i] = half + amp * bl * (jag(arc, salt) * 0.8 + jag(arc * 0.43 + 50, salt + 5) * 0.45);
      hr[i] = half + amp * br * (jag(arc * 1.07 + 30, salt + 11) * 0.8 + jag(arc * 0.47 + 90, salt + 17) * 0.45);
    }
    return { mean, base, nrm, hl, hr, wd, arcs };
  });
  // Fläche zwischen den beiden Ufern als Kette von Vierecken (verträgt enge Bögen), runde Enden
  const pass = (extra, col) => {
    r.fillStyle = r.strokeStyle = col;
    r.lineWidth = 1;
    for (const { base, nrm, hl, hr } of list) {
      const n = base.length;
      r.beginPath();
      for (let i = 1; i < n; i++) {
        const a = base[i - 1];
        const b = base[i];
        const [ax, ay] = nrm[i - 1];
        const [bx, by] = nrm[i];
        const q = [
          [a[0] + ax * (hl[i - 1] + extra), a[1] + ay * (hl[i - 1] + extra)],
          [b[0] + bx * (hl[i] + extra), b[1] + by * (hl[i] + extra)],
          [b[0] - bx * (hr[i] + extra), b[1] - by * (hr[i] + extra)],
          [a[0] - ax * (hr[i - 1] + extra), a[1] - ay * (hr[i - 1] + extra)],
        ];
        // alle Vierecke im selben Drehsinn (sonst heben sich überlappende beim Füllen auf und es bleiben Lücken)
        let area = 0;
        for (let k = 0; k < 4; k++) area += q[k][0] * q[(k + 1) % 4][1] - q[(k + 1) % 4][0] * q[k][1];
        if (area < 0) q.reverse();
        r.moveTo(q[0][0], q[0][1]);
        r.lineTo(q[1][0], q[1][1]);
        r.lineTo(q[2][0], q[2][1]);
        r.lineTo(q[3][0], q[3][1]);
        r.closePath();
      }
      r.fill();
      // Nähte zwischen den Vierecken schließen
      r.stroke();
      // runde Enden, für sich gefüllt
      r.beginPath();
      for (const k of [0, n - 1]) {
        const rad = Math.max(0.5, (hl[k] + hr[k]) / 2 + extra);
        r.moveTo(base[k][0] + rad, base[k][1]);
        r.arc(base[k][0], base[k][1], rad, 0, 7);
      }
      r.fill();
    }
  };
  pass(pal.bank, pal.riverInk);
  pass(0, pal.river);
  // helle Linien parallel zum Ufer: breite Flüsse je Ufer zwei, schmalere eine, Bäche eine in der Mitte
  // (wie Höhenlinien: die äußere zeichnet die Zacken des Ufers nach, die innere etwas ruhiger)
  r.strokeStyle = pal.riverLine;
  r.lineWidth = 1.9;
  r.lineJoin = r.lineCap = 'round';
  for (const { mean, base, nrm, hl, hr, wd, arcs } of list) {
    if (mean < 11) continue;
    const insets = mean >= 38 ? [5.6, 11.6] : mean >= 20 ? [5.4] : [mean / 2];
    const n = base.length;
    for (const side of mean >= 20 ? [-1, 1] : [1]) {
      const hw = side > 0 ? hl : hr;
      for (const [li, inset] of insets.entries()) {
        r.beginPath();
        r.globalAlpha = li ? 0.8 : 1;
        for (let i = 0; i < n; i++) {
          const h3 = (hw[Math.max(0, i - 1)] + 2 * hw[i] + hw[Math.min(n - 1, i + 1)]) / 4;
          const wave = 0.5 * Math.sin(arcs[i] / 7 + li * 2.1 + side);
          const off = side * Math.max(0.6, (li ? h3 * 0.75 + (wd[i] / 2) * 0.25 : h3) - inset + wave);
          const x = base[i][0] + nrm[i][0] * off;
          const y = base[i][1] + nrm[i][1] * off;
          if (i) r.lineTo(x, y);
          else r.moveTo(x, y);
        }
        r.stroke();
      }
    }
  }
  r.globalAlpha = 1;
}

/** Bemalt: Kachel mit feiner Körnung (Grauwerte um 128) – als „overlay“ über den Boden gelegt wirkt er gemalt statt glatt. */
function grainTile(canvas, seed, size = 384) {
  const cv = canvas(size, size);
  const m = cv.getContext('2d');
  const img = m.createImageData(size, size);
  const d = img.data;
  const R = rng((seed ^ 0x3c6e) >>> 0);
  const a = valueNoise((seed ^ 0x6d2b) >>> 0);
  const b = valueNoise((seed ^ 0x1b87) >>> 0);
  const f = (x, y) => (a(x / 3.6, y / 3.6) - 0.5) * 0.06 + (b(x / 9.5, y / 9.5) - 0.5) * 0.06;
  // nahtlos: zum Rand hin mit dem um eine Kachel verschobenen Muster überblenden
  const E = 48;
  const fade = (v) => (v < size - E ? 0 : (v - (size - E)) / E);
  for (let y = 0, i = 0; y < size; y++) {
    const fy = fade(y);
    for (let x = 0; x < size; x++, i += 4) {
      const fx = fade(x);
      let g = f(x, y);
      if (fx || fy) g = (g * (1 - fx) + f(x - size, y) * fx) * (1 - fy) + (f(x, y - size) * (1 - fx) + f(x - size, y - size) * fx) * fy;
      const v = 128 + 255 * ((R.R() - 0.5) * 0.058 + g);
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = 255;
    }
  }
  m.putImageData(img, 0, 0);
  return cv;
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
        // bemalt: weiche Hell-Dunkel-Wolken in vier Größen (zusammen rund ±6 %), dazu gelblichere helle Stellen –
        // die feine Körnung kommt später als Kachel darüber (grainTile)
        const a1 = n1(px / 580 + 17, py / 580 + 5) - 0.5;
        const a2 = n2(px / 150 + 9, py / 150 + 2) - 0.5;
        const a3 = n3(px / 52 + 3, py / 52 + 8) - 0.5;
        const a4 = n1(px / 19 + 31, py / 19 + 47) - 0.5;
        k = 1 + a1 * 0.17 + a2 * 0.14 + a3 * 0.06 + a4 * 0.035 - edge * edge * pal.vignette;
        const lt = smooth(0.5, 0.9, n3(px / 460 + 21, py / 460 + 13)) * 0.22 + smooth(0.55, 0.9, n2(px / 88 + 5, py / 88 + 1)) * 0.1;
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

/**
 * Bemalt: Schnee und Nebel als weicher Dunst. Die Zone ist die Linie, an der er fast ausgelaufen ist (rund ein Fünftel
 * Deckung); nach innen wird er über mehrere hundert Pixel dichter, nach außen verliert er sich – ohne Kante, der
 * Boden schimmert durch. Wie weit, richtet sich nach der Größe der Fläche: ein kleiner Schneefleck bleibt ein Fleck,
 * eine große Fläche läuft weit aus. Eine Fläche mit dens < 1 bleibt auch innen dünn (der Boden schimmert durch); mit
 * densTo und densAt wird sie von West nach Ost dünner oder dichter. put(Fläche, Deckung) legt die Schicht auf. Liefert
 * die Deckung (Viertelauflösung) für das Wasser darunter.
 */
function paintFog(put, canvas, W, H, list, col, nz) {
  const subs = list.filter((q) => q.sub);
  const cls = new Map();
  for (const q of list) {
    if (q.sub) continue;
    let size;
    if (q.k === 'poly') {
      let a = 0;
      for (let i = 0; i < q.pts.length; i++) {
        const p = q.pts[i];
        const n = q.pts[(i + 1) % q.pts.length];
        // nur der Teil auf der Karte zählt
        const cx = (v) => Math.max(0, Math.min(W, v));
        const cy = (v) => Math.max(0, Math.min(H, v));
        a += cx(p[0]) * cy(n[1]) - cx(n[0]) * cy(p[1]);
      }
      size = Math.sqrt(Math.abs(a) / 2);
    } else {
      const [x0, y0, x1, y1] = bbox(q);
      size = Math.sqrt((x1 - x0 + 2 * (q.r || 0)) * (y1 - y0 + 2 * (q.r || 0)));
    }
    const sg = size > 1100 ? 120 : size > 420 ? 72 : 36;
    // dens (0,2 … 1, sonst 1): dünnerer Dunst, durch den der Boden schimmert; mit densTo und densAt = [x0, x1] ändert
    // sich die Dichte von dens (bis x0) gleichmäßig auf densTo (ab x1)
    const cl = (v) => Math.max(0.2, Math.min(1, v));
    const dens = Number.isFinite(q.dens) ? cl(q.dens) : 1;
    const ramp = Number.isFinite(q.densTo) && Array.isArray(q.densAt) && q.densAt[1] > q.densAt[0] ? [cl(q.densTo), q.densAt[0], q.densAt[1]] : null;
    const key = JSON.stringify([sg, dens, ramp]);
    if (!cls.has(key)) cls.set(key, { sg, dens, ramp, list: [] });
    cls.get(key).list.push(q);
  }
  let keep = null;
  for (const { sg, dens, ramp, list: shapesOf } of [...cls.values()].sort((a, b) => a.sg - b.sg)) {
    const L = softLayer(canvas, W, H, [...shapesOf, ...subs], 2 * sg, '#fff', 1, 0, true);
    const m = L.cv.getContext('2d');
    const img = m.getImageData(0, 0, L.cv.width, L.cv.height);
    const d = img.data;
    const [r0, g0, b0] = col;
    const GREY = [134, 129, 127];
    const lw = L.cv.width;
    for (let i = 0, j = 0; i < d.length; i += 4, j++) {
      const t = d[i + 3] / 255;
      if (t <= 0.004) {
        d[i + 3] = 0;
        continue;
      }
      const dn = ramp ? dens + (ramp[0] - dens) * Math.max(0, Math.min(1, ((j % lw) * 4 - ramp[1]) / (ramp[2] - ramp[1]))) : dens;
      // Deckung: die weiche Kante um 0,77 Breiten nach innen versetzt, in Schwaden und Ballen (Rauschen) verschoben
      const a = dn * (t >= 0.996 ? 1 : 1 / (1 + ((1 - t) / t) * Math.exp(1.31 - (nz[j] - 0.5) * 3.6)));
      // wo der Dunst dünn ist, liegt er grau über dem Boden (die Farbe darunter verblasst), erst dichter wird er weiß:
      // graue Schicht (Deckung ag) und weiße darüber in einem Zug verrechnet
      const ag = Math.min(0.85, 2.1 * a) * (1 - a);
      const A = ag + a;
      d[i] = (GREY[0] * ag + r0 * a) / A;
      d[i + 1] = (GREY[1] * ag + g0 * a) / A;
      d[i + 2] = (GREY[2] * ag + b0 * a) / A;
      d[i + 3] = 255 * A * (dn < 1 ? Math.sqrt(dn) : 1);
    }
    m.putImageData(img, 0, 0);
    put(L.cv, 1);
    if (keep) {
      keep.getContext('2d').drawImage(L.cv, 0, 0);
      L.cv.width = L.cv.height = 0;
    } else keep = L.cv;
  }
  return keep;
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
  // Zufallsstart der Malweise: der der Szene – außer region.look hält ihn fest (ein geladener Bauplan bekommt einen
  // neuen Szenen-Zufallsstart, soll aber gemalt aussehen wie gespeichert)
  const seed = paintSeed(scene);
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
  // Nebel und Schnee fransen in großen, weichen Schwaden aus
  const nzFog = pal.painted ? frayNoise(W, H, seed ^ 0x51, 430, 140) : null;
  let snowCv = null;
  // bemalt: die weichen Farbschichten (Zonen, Pinselspuren, Ufersaum, Nebel, Füllbereiche) erst in Viertelauflösung
  // übereinanderlegen und dann in einem Zug vergrößern – acht einzelne Vergrößerungen der ganzen Karte kosteten Sekunden
  const acc = pal.painted ? canvas(Math.ceil(W / 4), Math.ceil(H / 4)) : null;
  const ax = acc ? acc.getContext('2d') : null;
  const put = (cv, alpha) => {
    const t = ax || c;
    t.globalAlpha = alpha;
    if (ax) ax.drawImage(cv, 0, 0);
    else {
      c.imageSmoothingEnabled = true;
      c.imageSmoothingQuality = 'high';
      c.drawImage(cv, 0, 0, W, H);
    }
    t.globalAlpha = 1;
  };
  const flush = () => {
    if (!acc || !acc.width) return;
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.drawImage(acc, 0, 0, W, H);
    acc.width = acc.height = 0;
  };
  const layer = (list, blur, col, alpha, o = {}) => {
    if (!list.some((s) => !s.sub)) return;
    const L = softLayer(canvas, W, H, list, blur, col, alpha, 0, !!pal.painted);
    if (o.streak) streak(L.cv, o.streak, o.lo ?? 0.5, o.hi ?? 0.72);
    else if (nzFray && !o.smooth) fray(L.cv, o.fog ? nzFog : nzFray, o.k ?? 1, o.patch || 0);
    put(L.cv, alpha);
    if (o.keep) snowCv = L.cv;
    else L.cv.width = L.cv.height = 0;
  };
  const grounds = scene.grounds || [];
  const soft = pal.painted ? 3.4 : 1; // bemalt: weite, weiche Übergänge
  const zone = (g) => grounds.filter((s) => s.sub || s.g === g);
  if (pal.painted) {
    // bemalt: Ödnis und Heide fleckig (der Boden scheint durch), Schnee und Nebel zuletzt – sie liegen über allem
    // und laufen in weiten Schwaden aus
    const PATCH = { ruin: 0.2, mud: 0.2, leaves: 0.2 };
    // (die Heide geht doppelt so weit in die Wiese über wie die anderen Zonen)
    for (const [g, [col, a]] of Object.entries(pal.washes)) if (g !== 'snow') layer(zone(g), (g === 'mud' ? 56 : 28) * soft, col, a, { patch: PATCH[g] || 0 });
    // Heide: dunklere olivbraune Wolken
    if (zone('mud').some((q) => !q.sub)) layer(zone('mud'), 56 * soft, '#4f4c12', 0.5, { streak: frayNoise(W, H, seed ^ 0x6a7, 170, 52), lo: 0.5, hi: 0.78 });
    // Ödnis: getupft – rundliche Flecken in Rostbraun, fahlem Olivgrün und Ocker
    if (zone('ruin').some((q) => !q.sub)) {
      layer(zone('ruin'), 28 * soft, '#946a40', 0.46, { streak: frayNoise(W, H, seed ^ 0x2f1, 120, 44, 1.4), lo: 0.5, hi: 0.7 });
      layer(zone('ruin'), 28 * soft, '#747638', 0.46, { streak: frayNoise(W, H, seed ^ 0x8d3, 150, 52, 1.3), lo: 0.52, hi: 0.72 });
      layer(zone('ruin'), 28 * soft, '#b49c58', 0.4, { streak: frayNoise(W, H, seed ^ 0x3b5, 90, 34, 1.5), lo: 0.54, hi: 0.74 });
    }
    // dunkler, weicher Saum an allen Ufern (liegt unter dem Wasser, nur außen sichtbar) – vor Schnee und Nebel, die ihn
    // bis auf einen grauen Hauch zudecken
    if (water.some((q) => !q.sub)) {
      const halo = water.map((q) => (q.k === 'brush' && !q.sub && q.r <= RIVER_MAX ? { ...q, r: (q.r * 4.6 + 6) / 2 + pal.bank } : q));
      const L = softLayer(canvas, W, H, halo, 34, '#1c2a0c', 0.5, 9, true);
      put(L.cv, 0.5);
      L.cv.width = L.cv.height = 0;
    }
    if (zone('snow').some((q) => !q.sub)) snowCv = paintFog(put, canvas, W, H, zone('snow'), pal.fog, nzFog);
  } else {
    for (const [g, [col, a]] of Object.entries(pal.washes)) layer(zone(g), g === 'snow' ? 14 : 28, col, a, { smooth: g === 'snow' });
  }
  const fills = (scene.fills || []).filter((f) => pal.fills[f.kind]);
  for (const [kind, [col, a]] of Object.entries(pal.fills)) layer(fills.filter((f) => f.kind === kind).map((f) => f.shape), 18 * soft, col, a);
  flush();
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
      // Ellipse 136·s × 80·s (Halbachsen), Mitte 18·s unter dem Lager; innen deckend, nach außen weich auslaufend
      const k = o.s || 1;
      const R = 136 * k;
      c.save();
      c.translate(o.x, o.y + 18 * k);
      c.scale(1, 80 / 136);
      const g = c.createRadialGradient(0, 0, R * 0.2, 0, 0, R);
      g.addColorStop(0, 'rgba(146,114,86,.96)');
      g.addColorStop(0.62, 'rgba(144,112,84,.9)');
      g.addColorStop(0.86, 'rgba(142,112,82,.45)');
      g.addColorStop(1, 'rgba(140,110,80,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, R, 0, 7);
      c.fill();
      c.restore();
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

  const paths = scene.paths || [];
  if (pal.painted) {
    // bemalt: weiche Feldwege in Ockerbraun ohne Kontur (Pfade schmaler), geglättet und leicht verwischt – unter dem
    // Wasser (Brücken sind Symbole), damit die Körnung auch auf ihnen liegt
    // (in halber Auflösung: weich sind sie ohnehin, und der Weichzeichner über die ganze Karte kostete eine halbe Sekunde)
    const rl = canvas(Math.ceil(W / 2), Math.ceil(H / 2));
    const rc = rl.getContext('2d');
    rc.scale(0.5, 0.5);
    for (const [list, wd, col] of [[paths.filter((q) => q.kind !== 'border'), (q) => Math.max(10, Math.min(18, q.r * 8)), pal.track], [scene.roads || [], (q) => Math.max(24, Math.min(40, q.r * 13)), pal.road]]) {
      for (const q of list) if (!q.sub && q.pts?.length > 1) inkLine(rc, resample(q.pts, 8), wd(q), col, 1);
    }
    c.save();
    c.globalAlpha = 0.92;
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.filter = 'blur(1.6px)';
    c.drawImage(rl, 0, 0, rl.width * 2, rl.height * 2);
    c.restore();
    rl.width = rl.height = 0;
    // feine Körnung über Boden, Farbzonen und Wegen
    const gt = grainTile(canvas, seed);
    if (snowCv) {
      // Schnee und Nebel bleiben glatt: die Körnung dort ausnehmen, wo der Dunst deckt
      const gl = canvas(W, H);
      const gx = gl.getContext('2d');
      gx.fillStyle = gx.createPattern(gt, 'repeat');
      gx.fillRect(0, 0, W, H);
      gx.globalCompositeOperation = 'destination-out';
      gx.imageSmoothingEnabled = true;
      gx.drawImage(snowCv, 0, 0, W, H);
      c.save();
      c.globalCompositeOperation = 'overlay';
      c.drawImage(gl, 0, 0);
      c.restore();
      gl.width = gl.height = 0;
    } else {
      c.save();
      c.globalCompositeOperation = 'overlay';
      c.fillStyle = c.createPattern(gt, 'repeat');
      c.fillRect(0, 0, W, H);
      c.restore();
    }
    gt.width = gt.height = 0;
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
  if (pal.painted) c.globalAlpha = 0.97;
  c.drawImage(rv, 0, 0);
  c.globalAlpha = 1;

  // --- Meer und Seen --------------------------------------------------------------------------------------------------
  // bemalt: Ufer der Flächen wellig wie gemalt (lange Kanten werden unterteilt und versetzt)
  const wideP = pal.painted ? shoreRuns(wideList.map((q) => (q.k === 'poly' && q.pts?.length > 2 ? { ...q, pts: scallop(q.pts) } : q))) : wideList;
  if (wide.length) {
    // Masken in zwei wiederverwendeten Hilfsflächen; Komposition ausdrücklich (nicht über die Form-Zeichnung)
    const m1 = canvas(W, H);
    const m2 = canvas(W, H);
    const x1 = m1.getContext('2d');
    const x2 = m2.getContext('2d');
    const maskInto = (x, grow) => {
      x.globalCompositeOperation = 'source-over';
      x.clearRect(0, 0, W, H);
      shapes(x, wideP, grow, '#fff');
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
      const q = 4;
      const dm = canvas(Math.ceil(W / q), Math.ceil(H / q));
      const deep = canvas(Math.ceil(W / q), Math.ceil(H / q));
      const dc = deep.getContext('2d');
      if (pal.painted) {
        /** Deckung einer weichen Schicht umrechnen (f: 0 … 1 → 0 … 1), auf Wunsch neu einfärben. */
        const remap = (cv, f, rgb = null) => {
          const x = cv.getContext('2d');
          const im = x.getImageData(0, 0, cv.width, cv.height);
          const d = im.data;
          for (let i = 0; i < d.length; i += 4) {
            d[i + 3] = 255 * f(d[i + 3] / 255);
            if (rgb) [d[i], d[i + 1], d[i + 2]] = rgb;
          }
          x.putImageData(im, 0, 0);
        };
        // schmales Wasser (Flussarme, Buchten unter rund 140 px Breite) ist kein offenes Meer: es bekommt den dunkleren Ton
        // der Flüsse, zur Mitte noch etwas dunkler. Offen = die um 70 px geschrumpfte Fläche, wieder aufgeweitet.
        // (Flächen, die über den Kartenrand reichen, vorher weit hinausziehen: der Kartenrand ist kein Ufer)
        const far = (v, max) => (v <= 2 ? v - 600 : v >= max - 2 ? v + 600 : v);
        const wideO = wideP.map((w) => (w.k === 'poly' && w.pts ? { ...w, pts: w.pts.map(([x, y]) => [far(x, W), far(y, H)]), runs: w.runs?.map((run) => run.map(([x, y]) => [far(x, W), far(y, H)])) } : w));
        const open = softLayer(canvas, W, H, wideO, 100, '#000', 1, -70, true).cv;
        remap(open, (v) => Math.max(0, Math.min(1, (v - 0.02) * 30)));
        for (const [grow, blur, col, alpha] of [[6, 8, pal.strait, 1], [-15, 34, pal.straitDeep, 0.9]]) {
          const L = softLayer(canvas, W, H, wideO, blur, col, 1, grow, true).cv;
          const lx = L.getContext('2d');
          lx.globalCompositeOperation = 'destination-out';
          lx.drawImage(open, 0, 0);
          dc.globalAlpha = alpha;
          dc.drawImage(L, 0, 0);
          dc.globalAlpha = 1;
          L.width = L.height = 0;
        }
        open.width = open.height = 0;
        // offenes Wasser: je mehr Land ringsum, desto heller – ein breiter heller Schelf vor der Küste und in Buchten,
        // dunkel erst weit draußen (der Kartenrand zählt nicht als Ufer)
        const broad = softLayer(canvas, W, H, wideO, 464, '#000', 1, 0, true).cv;
        remap(broad, (v) => 0.97 * smooth(0.47, 0.92, v), pal.seaDeepRgb);
        dc.drawImage(broad, 0, 0);
        broad.width = broad.height = 0;
        // Seen (Flächen, die den Kartenrand nicht berühren): zur Mitte hin noch dunkler
        const lakes = wideP.filter((w) => {
          if (w.sub) return true;
          const [bx0, by0, bx1, by1] = w.k === 'brush' ? [0, 0, W, H] : bbox(w);
          return bx0 > 2 && by0 > 2 && bx1 < W - 2 && by1 < H - 2;
        });
        if (lakes.some((w) => !w.sub)) {
          for (const [blur, col, grow] of [[90, pal.lakeMid, -34], [230, pal.lakeDeep, -120]]) {
            const L = softLayer(canvas, W, H, lakes, blur, col, 1, grow, false).cv;
            dc.drawImage(L, 0, 0);
            L.width = L.height = 0;
          }
        }
      } else {
        // nur weiter draußen: die um 55 px geschrumpfte Wasserfläche, weich
        const dx = dm.getContext('2d');
        dx.scale(1 / q, 1 / q);
        shapes(dx, wideP, -55, '#fff');
        dc.save();
        dc.shadowColor = pal.seaDeep;
        dc.shadowBlur = 70 / q;
        dc.shadowOffsetX = 30000;
        dc.drawImage(dm, -30000, 0);
        dc.restore();
      }
      dm.width = dm.height = 0;
      s.save();
      s.globalCompositeOperation = 'source-atop';
      s.imageSmoothingEnabled = true;
      s.drawImage(deep, 0, 0, W, H);
      if (pal.painted) {
        // gemalt: große, weiche hellere und dunklere Wolken im Wasser
        const cq = 8;
        const cw = Math.ceil(W / cq);
        const ch = Math.ceil(H / cq);
        const dc2 = deep.getContext('2d');
        deep.width = cw;
        deep.height = ch;
        const im = dc2.createImageData(cw, ch);
        const na = valueNoise((seed ^ 0x4e1) >>> 0);
        const nb = valueNoise((seed ^ 0x9c3) >>> 0);
        for (let y = 0, i = 0; y < ch; y++) {
          for (let x = 0; x < cw; x++, i += 4) {
            const v = na((x * cq) / 340, (y * cq) / 340) * 0.6 + nb((x * cq) / 120, (y * cq) / 120) * 0.4 - 0.5;
            im.data[i] = im.data[i + 1] = im.data[i + 2] = v > 0 ? 235 : 12;
            im.data[i + 3] = Math.min(255, Math.abs(v) * 255 * 0.36);
          }
        }
        dc2.putImageData(im, 0, 0);
        s.drawImage(deep, 0, 0, W, H);
      }
      s.restore();
      deep.width = deep.height = 0;
    }
    // Wasserlinien parallel zum Ufer, nach außen blasser
    const rings = style === 'parchment' ? [[6, 0.8], [13, 0.62], [21, 0.48], [30, 0.34], [41, 0.22], [54, 0.12]] : pal.painted ? [[5.5, 0.85], [12.5, 0.7], [20, 0.5]] : [[7, 0.7], [15, 0.5], [24, 0.34], [35, 0.2], [48, 0.1]];
    for (const [dd, a] of rings) {
      maskInto(x1, -dd);
      maskInto(x2, -(dd + (pal.painted ? 1.9 : 1.5)));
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
  // bemalt: Wasser unter Schnee und Nebel wird blass-türkis (Bergsee, Flüsse im Norden)
  if (pal.painted && snowCv && water.some((q) => !q.sub)) {
    const m = canvas(W, H);
    const x = m.getContext('2d');
    if (wide.length) shapes(x, wideP, 0, '#fff');
    x.drawImage(rv, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.imageSmoothingEnabled = true;
    x.drawImage(snowCv, 0, 0, W, H);
    x.fillStyle = '#c2e2dd';
    x.fillRect(0, 0, W, H);
    c.globalAlpha = 0.3;
    c.drawImage(m, 0, 0);
    c.globalAlpha = 1;
    m.width = m.height = 0;
  }
  if (snowCv) snowCv.width = snowCv.height = 0;
  rv.width = rv.height = 0;

  // --- Straßen, Wege, Grenzen ----------------------------------------------------------------------------------------
  if (pal.painted) {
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
