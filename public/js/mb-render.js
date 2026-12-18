// Kartenbauer: zeichnet aus einer Szene (Gelände, Räume, Gegenstände) das Kartenbild.
// Aufbau in Stufen, die einzeln zwischengespeichert werden: Gelände (langsam, Bildpunkt für Bildpunkt gemalt) →
// Gebäude (Böden, Wände, deren Schatten) → Zusammensetzen mit Gegenständen und einem gemeinsamen Schattenwurf.
import { CELL, rng, hashStr, valueNoise, tileField, boxBlur, chamfer, marchingSquares, chaikin, resample, normals, buildingOutline, wallPieces, arcPieces, inRoom, isRuinWall, isTimberWall, ruinPieces, ruinArcPieces, ringOutsides, wallArc, wallDist, wallPoints, fieldDir, inPoly, hullGeom, hullPieces, edgeNearest, massPolys, inMass, openingDepth, roomThick, wallThick, hasThick, endTowerR } from './mb-geom.js';
import { INK, LIGHT, SHAPES, biomeOf, sprite, moduleOpenings, moduleEnds, MODULES, CATALOG, packVariant } from './mb-assets.js';
import { drawDoor } from './doors.js';
import { ink, rockRingPts } from './mb-ink.js';
import { paintRegion, regionKey } from './gen/region-paint.js';

const WT = 14; // Wandstärke Stein
const BT = 8; // Balkenstärke Holz
const RT = 30; // Stärke einer Burgmauer
const TR = 38; // Halbmesser der Türme an den Enden einer Burgmauer
const PT = 15; // Stärke einer Palisade
const RAMP = 135; // so weit beiderseits der Felskante wird für eine Rampe ausgespart (Felsband samt Schlagschatten)
const K = 4; // Geländefelder in Viertel-Auflösung
const PAD = 10; // Rand der Geländefelder (Zellen), damit Ufer über den Kartenrand hinauslaufen
const TS = 1024; // Kantenlänge der kachelbaren Rauschfelder
const TM = TS - 1;

let FA = null; // Ausfransen der Ränder
let FB = null; // Spritzer am Rand
function tiles() {
  if (!FA) {
    FA = tileField(5, TS, 22, 2);
    FB = tileField(8, TS, 93, 2);
  }
}
const n1src = valueNoise(21);
const coarseSrc = valueNoise(3);
/** Große, ruhige Farbzonen (0…1). */
const coarse = (x, y, s = 0) => {
  const v = ((coarseSrc(x / 380 + s, y / 380 + s * 1.3) * 2 + coarseSrc(x / 190 + 17.3 + s, y / 190 + 9.1)) / 3 - 0.5) * 1.7 + 0.5;
  return v < 0 ? 0 : v > 1 ? 1 : v;
};

const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgb = (h) => hx(h).join(',');
function mix3(a, b, t, out) {
  const a0 = a[0];
  const a1 = a[1];
  const a2 = a[2];
  out[0] = a0 + (b[0] - a0) * t;
  out[1] = a1 + (b[1] - a1) * t;
  out[2] = a2 + (b[2] - a2) * t;
  return out;
}
function ramp(cols, t, out) {
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const f = t * (cols.length - 1);
  const i = Math.min(cols.length - 2, Math.floor(f));
  return mix3(cols[i], cols[i + 1], f - i, out);
}
const css = (c) => `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;
function canvas(w, h) {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(w));
  cv.height = Math.max(1, Math.round(h));
  return cv;
}
function soft(c, x, y, r, col, a = 1, core = 0.45) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${col},${a})`);
  g.addColorStop(core, `rgba(${col},${a * 0.9})`);
  g.addColorStop(1, `rgba(${col},0)`);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function trace(c, pts, closed = true) {
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  if (closed) c.closePath();
}
function poly(c, pts) {
  c.beginPath();
  trace(c, pts);
}
// Tuschelinie wie von Hand (ink) und der Schaumring um Steine (rockRingPts) liegen in mb-ink.js, damit die
// Belebungsebene sie genauso zeichnen kann.

// --- Flächen aus Formen ------------------------------------------------------------------------------------------------
/** Gezeichnete Formen (Pinselstriche, Rechtecke, Ellipsen) als weiße Fläche; „sub“ radiert. */
function drawShapes(m, shapes, grow = 0) {
  m.fillStyle = m.strokeStyle = '#fff';
  m.lineCap = m.lineJoin = 'round';
  for (const s of shapes) {
    m.globalCompositeOperation = s.sub ? 'destination-out' : 'source-over';
    m.beginPath();
    if (s.k === 'rect') m.rect(s.x - grow, s.y - grow, s.w + 2 * grow, s.h + 2 * grow);
    else if (s.k === 'ellipse') m.ellipse(s.cx, s.cy, s.rx + grow, s.ry + grow, 0, 0, 7);
    else if (s.k === 'poly') {
      // Vieleck (Fläche innerhalb einer Mauer): füllen und um grow ausdehnen bzw. einziehen
      s.pts.forEach(([x, y], i) => (i ? m.lineTo(x, y) : m.moveTo(x, y)));
      m.closePath();
      if (grow) {
        m.lineWidth = 2 * Math.abs(grow);
        m.fill();
        if (grow > 0) m.stroke();
        else {
          // einziehen: den Randstreifen wieder wegnehmen
          m.save();
          m.globalCompositeOperation = 'destination-out';
          m.stroke();
          m.restore();
        }
        continue;
      }
    } else if (s.pts.length === 1) m.arc(s.pts[0][0], s.pts[0][1], s.r + grow, 0, 7);
    else {
      trace(m, s.pts, false);
      m.lineWidth = 2 * (s.r + grow);
      m.stroke();
      continue;
    }
    m.fill();
  }
  m.globalCompositeOperation = 'source-over';
}
function shapesBox(shapes, margin, W, H) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const add = (x, y, r) => {
    x0 = Math.min(x0, x - r);
    y0 = Math.min(y0, y - r);
    x1 = Math.max(x1, x + r);
    y1 = Math.max(y1, y + r);
  };
  for (const s of shapes) {
    if (s.sub) continue;
    if (s.k === 'rect') (add(s.x, s.y, 0), add(s.x + s.w, s.y + s.h, 0));
    else if (s.k === 'ellipse') (add(s.cx - s.rx, s.cy - s.ry, 0), add(s.cx + s.rx, s.cy + s.ry, 0));
    else if (s.k === 'poly') for (const p of s.pts) add(p[0], p[1], 0);
    else for (const p of s.pts) add(p[0], p[1], s.r);
  }
  x0 = Math.max(0, Math.floor(x0 - margin));
  y0 = Math.max(0, Math.floor(y0 - margin));
  x1 = Math.min(W, Math.ceil(x1 + margin));
  y1 = Math.min(H, Math.ceil(y1 + margin));
  return x1 > x0 && y1 > y0 ? [x0, y0, x1 - x0, y1 - y0] : null;
}
/** Formen als geglättetes Feld in Viertel-Auflösung (mit Rand); der äußerste Ring ist leer, damit Umrisse schließen. */
function shapeField(shapes, W, H, blur = 2) {
  const gw = Math.ceil(W / K) + 2 * PAD;
  const gh = Math.ceil(H / K) + 2 * PAD;
  const cv = canvas(gw, gh);
  const m = cv.getContext('2d', { willReadFrequently: true });
  m.scale(1 / K, 1 / K);
  m.translate(PAD * K, PAD * K);
  drawShapes(m, shapes);
  const d = m.getImageData(0, 0, gw, gh).data;
  const F = new Float32Array(gw * gh);
  for (let p = 0; p < F.length; p++) F[p] = d[p * 4 + 3] / 255;
  if (blur) boxBlur(F, gw, gh, blur, 2);
  for (let x = 0; x < gw; x++) F[x] = F[(gh - 1) * gw + x] = 0;
  for (let y = 0; y < gh; y++) F[y * gw] = F[y * gw + gw - 1] = 0;
  return { F, gw, gh };
}
function fieldAt(f, x, y) {
  const gx = Math.min(f.gw - 1.001, Math.max(0, x / K + PAD));
  const gy = Math.min(f.gh - 1.001, Math.max(0, y / K + PAD));
  const xi = Math.floor(gx);
  const yi = Math.floor(gy);
  const fx = gx - xi;
  const fy = gy - yi;
  const p = yi * f.gw + xi;
  const a = f.F[p];
  const b = f.F[p + 1];
  const c = f.F[p + f.gw];
  const d = f.F[p + f.gw + 1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
/** Umrisse eines Felds in Kartenpixeln: geglättet, gleichmäßig abgetastet, Normalen zeigen aus der Fläche heraus. */
function contours(f) {
  const out = [];
  for (const raw of marchingSquares(f.F, f.gw, f.gh, 0.5)) {
    let pts = resample(chaikin(raw.map(([x, y]) => [(x - PAD) * K, (y - PAD) * K]), true, 2), 6, true);
    if (pts.length < 8) continue;
    let nrm = normals(pts, true);
    let vote = 0;
    for (let i = 0; i < pts.length; i += Math.max(1, Math.floor(pts.length / 12))) {
      vote += fieldAt(f, pts[i][0] + nrm[i][0] * 6, pts[i][1] + nrm[i][1] * 6) < fieldAt(f, pts[i][0] - nrm[i][0] * 6, pts[i][1] - nrm[i][1] * 6) ? 1 : -1;
    }
    if (vote < 0) {
      pts = pts.reverse();
      nrm = normals(pts, true);
    }
    out.push({ pts, nrm, seed: (pts[0][0] * 7.3 + pts[0][1] * 3.1) % 500 });
  }
  return out;
}
/** Weiche Fläche für eine Maske (Weichzeichnen über den Schatten-Trick – läuft in jedem Browser). */
function blurShapes(m, shapes, grow, blur) {
  const cv = canvas(m.canvas.width, m.canvas.height);
  const t = cv.getContext('2d');
  t.setTransform(m.getTransform());
  drawShapes(t, shapes, grow);
  m.save();
  m.setTransform(1, 0, 0, 1, 0, 0);
  m.shadowColor = '#fff';
  m.shadowBlur = blur;
  m.shadowOffsetX = 30000;
  m.drawImage(cv, -30000, 0);
  m.restore();
  cv.width = cv.height = 0; // große Hilfsfläche gleich wieder freigeben
}
/**
 * Gemalte Geländeschicht im Ausschnitt box: drawMask zeichnet die Fläche weich (Deckkraft = Dichte). Der Rand entsteht
 * per Schwelle aus Dichte plus Rauschen – hart und ausgefranst mit abgesprengten Flecken (edge klein) oder weich
 * auslaufend (edge groß). shade(v, x, y, out) liefert die Farbe; v = Abstand zur Schwelle (0 = Rand).
 */
function paintMask(c, box, drawMask, shade, o = {}) {
  if (!box) return;
  tiles();
  const [bx, by, bw, bh] = box;
  const cv = canvas(bw, bh);
  const m = cv.getContext('2d', { willReadFrequently: true });
  m.translate(-bx, -by);
  drawMask(m);
  m.setTransform(1, 0, 0, 1, 0, 0);
  const img = m.getImageData(0, 0, bw, bh);
  const d = img.data;
  const thr = o.thr ?? 0.42;
  const edge = o.edge ?? 0.05;
  const warp = (o.warp ?? 0.45) / 255;
  const fine = (o.fine ?? 0.3) / 255;
  const amax = (o.alpha ?? 1) * 255;
  const ox = o.ox | 0;
  const oy = o.oy | 0;
  const out = [0, 0, 0];
  for (let y = 0, i = 0; y < bh; y++) {
    const ra = ((y + by + oy) & TM) * TS;
    const rb = ((y + by + oy * 3 + 517) & TM) * TS;
    for (let x = 0; x < bw; x++, i += 4) {
      const a = d[i + 3];
      if (a < 3) {
        d[i + 3] = 0;
        continue;
      }
      const v = a / 255 + (FA[ra + ((x + bx + ox) & TM)] - 127.5) * warp + (FB[rb + ((x + bx + ox * 3 + 211) & TM)] - 127.5) * fine - thr;
      if (v <= 0) {
        d[i + 3] = 0;
        continue;
      }
      shade(v, x + bx, y + by, out);
      d[i] = out[0] > 255 ? 255 : out[0];
      d[i + 1] = out[1] > 255 ? 255 : out[1];
      d[i + 2] = out[2] > 255 ? 255 : out[2];
      d[i + 3] = (v >= edge ? 1 : v / edge) * amax;
    }
  }
  m.putImageData(img, 0, 0);
  c.drawImage(cv, bx, by);
}
const fa = (x, y) => FA[((y & TM) * TS) + (x & TM)] / 255;

// --- Gelände ----------------------------------------------------------------------------------------------------------
function groundColors(B) {
  const g = B.ground.map(hx);
  return [g[0], g[1], g[1], g[2], g[2], g[3]];
}
function drawGround(c, W, H, B, P, seed) {
  if (B.sky) return drawSky(c, W, H, B, seed);
  const GR = groundColors(B);
  const s = (seed % 97) * 0.731;
  const gw = Math.ceil(W / K);
  const gh = Math.ceil(H / K);
  const cv = canvas(gw, gh);
  const m = cv.getContext('2d');
  const img = m.createImageData(gw, gh);
  const d = img.data;
  const o = [0, 0, 0];
  for (let y = 0, i = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++, i += 4) {
      // Farbzonen je Umgebung unterschiedlich stark (Pflaster ruhiger als Wiese)
      ramp(GR, 0.5 + (coarse(x * K, y * K, s) - 0.5) * (B.zones ?? 1), o);
      const k = 1 + (coarse(x * K + 5000, y * K + 3000, s) - 0.5) * 0.1;
      d[i] = o[0] * k;
      d[i + 1] = o[1] * k;
      d[i + 2] = o[2] * k;
      d[i + 3] = 255;
    }
  }
  m.putImageData(img, 0, 0);
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';
  c.drawImage(cv, 0, 0, gw * K, gh * K);
  // Feinstruktur: kurze Pinselstriche, kaum sichtbar. Richtung je Umgebung: Halme (aufrecht), Rippel (liegend),
  // Fels (je Feld von rund 250 px eine eigene Richtung) oder regellos (Pflaster)
  const [la, da] = B.strokeAlpha || [0.08, 0.08];
  const dir = B.strokeDir || 'up';
  const [l0, l1] = B.strokeLen || [6, 14];
  // Regellose Striche halten Abstand voneinander – sonst kreuzen sie sich zu kleinen Figuren
  const spaced = dir === 'any';
  const gw2 = Math.ceil(W / 9);
  const taken = spaced ? new Uint8Array(gw2 * Math.ceil(H / 9)) : null;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (let i = 0, n = W * H * 0.0058; i < n; i++) {
    const x = P.rnd(0, W);
    const y = P.rnd(0, H);
    const len = P.rnd(l0, l1);
    const base = dir === 'up' ? -1.5708 : dir === 'flat' ? 0 : P.rnd(0, 6.283);
    const a = base + P.rnd(-0.35, 0.35);
    const light = P.R() < 0.5;
    const kind = P.R();
    if (taken) {
      const k = Math.floor((y + (Math.sin(a) * len) / 2) / 9) * gw2 + Math.floor((x + (Math.cos(a) * len) / 2) / 9);
      if (taken[k]) continue;
      taken[k] = 1;
    }
    c.strokeStyle = c.fillStyle = `rgba(${B.strokes[light ? 0 : 1]},${((light ? la : da) * P.rnd(0.65, 1.35)).toFixed(3)})`;
    c.lineWidth = P.rnd(1, 1.6);
    c.beginPath();
    if (kind < (B.pebbles || 0)) {
      // Kiesel statt Strich
      c.arc(x, y, P.rnd(1, 1.9), 0, 7);
      c.fill();
      continue;
    }
    c.moveTo(x, y);
    if (kind > 1 - (B.cracks || 0)) {
      // feiner Riss: zwei, drei kurze Glieder
      c.lineWidth = 1;
      let px = x;
      let py = y;
      for (let g = 0, m = 2 + P.int(2); g < m; g++) {
        const ag = a + P.rnd(-0.9, 0.9);
        px += Math.cos(ag) * P.rnd(3, 4.5);
        py += Math.sin(ag) * P.rnd(3, 4.5);
        c.lineTo(px, py);
      }
    } else c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    c.stroke();
  }
  // Blütenpunkte in kleinen Grüppchen
  for (let g = 0; g < (W * H) / 15000; g++) {
    const gx = P.rnd(0, W);
    const gy = P.rnd(0, H);
    c.fillStyle = P.pick(B.dots);
    c.globalAlpha = P.rnd(0.55, 0.9);
    for (let i = 0, n = 2 + P.int(4); i < n; i++) {
      c.beginPath();
      c.arc(gx + P.rnd(-13, 13), gy + P.rnd(-13, 13), P.rnd(0.9, 1.6), 0, 7);
      c.fill();
    }
  }
  c.globalAlpha = 1;
}

// --- Bodenzonen --------------------------------------------------------------------------------------------------------
/**
 * Bodenarten, die sich als Zonen über die Grundfläche legen und weich in sie übergehen: base = Grundtöne (werden mit
 * dem Boden der Umgebung leicht vermischt, damit es zusammenpasst), detail = was darauf liegt. „gloom“ malt keinen
 * Boden, sondern dunkelt beim Zusammensetzen alles darin ab (auch Bäume und Gegenstände).
 */
export const GROUNDS = {
  forest: { base: ['#3d5530', '#475f35', '#52683a'], mix: 0.18 },
  gravel: { base: ['#8d8777', '#978f7e', '#a29a88'], mix: 0.12 },
  ruin: { base: ['#7e7a6e', '#878274', '#918b7c'], mix: 0.08 },
  mud: { base: ['#4e4330', '#584b35', '#61533a'], mix: 0.1 },
  leaves: { base: ['#7d6236', '#8a6c3b', '#967642'], mix: 0.15 },
  ash: { base: ['#45403b', '#4d4842', '#57514a'], mix: 0.06 },
  snow: { base: ['#dde5ec', '#e5ecf2', '#edf2f6'], mix: 0.04 },
  gloom: { overlay: true },
};
export const GROUND_KINDS = Object.keys(GROUNDS);

/** Weiche, ausgefranste Maske der Striche einer Bodenart im Ausschnitt box (Kanal Alpha, 0…255). */
function groundMask(shapes, box, soft = 0.45, smooth = false, blur = 0) {
  const [bx, by, bw, bh] = box;
  const mk = canvas(bw, bh);
  const m = mk.getContext('2d', { willReadFrequently: true });
  m.translate(-bx, -by);
  const o = smooth ? { thr: 0.06, edge: soft, warp: 0.12, fine: 0.02 } : { thr: 0.24, edge: soft, warp: 0.6, fine: 0.12 };
  paintMask(m, box, (q) => blurShapes(q, shapes, 0, blur || (smooth ? 170 : 100)), (v, x, y, out) => ((out[0] = out[1] = out[2] = 255), out), { ...o, ox: (bx * 7) % 400, oy: (by * 3) % 400 });
  m.setTransform(1, 0, 0, 1, 0, 0);
  const d = m.getImageData(0, 0, bw, bh).data;
  const A = new Uint8Array(bw * bh);
  for (let i = 0; i < A.length; i++) A[i] = d[i * 4 + 3];
  return { mk, A, at: (x, y) => {
    const ix = Math.round(x - bx);
    const iy = Math.round(y - by);
    return ix < 0 || iy < 0 || ix >= bw || iy >= bh ? 0 : A[iy * bw + ix] / 255;
  } };
}

/** Bodenzonen auf das Gelände malen. strokes: scene.grounds ({ g: Art, pts, r } bzw. { sub } zum Radieren). */
function drawGrounds(c, W, H, B, P, strokes) {
  const ground = B.ground.map(hx);
  for (const kind of GROUND_KINDS) {
    const G = GROUNDS[kind];
    if (G.overlay) continue;
    const shapes = strokes.filter((s) => s.sub || s.g === kind);
    if (!shapes.some((s) => !s.sub)) continue;
    const box = shapesBox(shapes, 280, W, H);
    if (!box) continue;
    const [bx, by, bw, bh] = box;
    const mask = groundMask(shapes, box, 0.6, false, 140);
    const base = G.base.map((h) => mix3(hx(h), ground[1], G.mix, [0, 0, 0]));
    // breiter, weicher Übergang: ein Hauch der Bodenfarbe läuft weit in die Umgebung aus, bevor die eigentliche
    // Zone mit ihrem ausgefransten Rand beginnt
    const halo = groundMask(shapes, box, 0.95, true, 300);
    const haloAt = halo.at;
    const hc = halo.mk.getContext('2d');
    hc.globalCompositeOperation = 'source-in';
    hc.fillStyle = css(mix3(base[1], ground[1], 0.25, [0, 0, 0]));
    hc.fillRect(0, 0, bw, bh);
    c.globalAlpha = 0.7;
    c.drawImage(halo.mk, bx, by);
    c.globalAlpha = 1;
    halo.mk.width = halo.mk.height = 0;
    // Grundfläche: ruhige Tonflecken, dann auf die Maske beschnitten (weicher Rand)
    const tx = canvas(bw, bh);
    const t = tx.getContext('2d');
    t.fillStyle = css(base[1]);
    t.fillRect(0, 0, bw, bh);
    for (let i = 0, n = (bw * bh) / 9000; i < n; i++) soft(t, P.rnd(0, bw), P.rnd(0, bh), P.rnd(50, 140), base[P.R() < 0.5 ? 0 : 2].map(Math.round).join(','), P.rnd(0.35, 0.7));
    t.globalCompositeOperation = 'destination-in';
    t.drawImage(mask.mk, 0, 0);
    c.drawImage(tx, bx, by);
    tx.width = tx.height = mask.mk.width = mask.mk.height = 0;
    // Was darauf liegt: dichter, wo die Zone voll ist, zum Rand hin verstreut
    // Kleinteile werden zum Rand hin seltener und laufen verstreut bis in den Saum hinaus
    const here = (x, y, pow = 1.4) => P.R() < Math.max(mask.at(x, y), haloAt(x, y) * 0.45) ** pow;
    const spots = (perPx) => Math.round(bw * bh * perPx);
    c.save();
    c.lineCap = c.lineJoin = 'round';
    if (kind === 'forest') {
      // Moospolster, dunkle Laubreste, kleine Zweige
      for (let i = 0, n = spots(1 / 2600); i < n; i++) {
        const x = bx + P.rnd(0, bw);
        const y = by + P.rnd(0, bh);
        if (here(x, y)) soft(c, x, y, P.rnd(14, 34), P.R() < 0.5 ? '78,104,52' : '44,62,34', P.rnd(0.25, 0.5));
      }
      for (let i = 0, n = spots(1 / 700); i < n; i++) {
        const x = bx + P.rnd(0, bw);
        const y = by + P.rnd(0, bh);
        if (!here(x, y)) continue;
        if (P.R() < 0.3) {
          const a = P.rnd(0, 6.283);
          const l = P.rnd(7, 16);
          c.strokeStyle = 'rgba(70,50,30,.55)';
          c.lineWidth = P.rnd(1, 1.8);
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
          c.lineTo(x + Math.cos(a + 0.5) * l * 1.3, y + Math.sin(a + 0.5) * l * 1.3);
          c.stroke();
        } else {
          c.fillStyle = P.pick(['rgba(96,82,44,.5)', 'rgba(40,58,30,.55)', 'rgba(120,104,58,.4)']);
          c.beginPath();
          c.ellipse(x, y, P.rnd(1.6, 3.2), P.rnd(1, 2), P.rnd(0, 3.14), 0, 7);
          c.fill();
        }
      }
    } else if (kind === 'gravel' || kind === 'ash') {
      // Kiesel und Steine; größere mit Kontur und kleinem Schatten
      const cols = kind === 'ash' ? ['#5b5650', '#3a3633', '#6a645d', '#2e2b29'] : [rk(B, 'top'), rk(B, 'side'), rk(B, 'cell'), '#7d776a'];
      for (let i = 0, n = spots(kind === 'ash' ? 1 / 900 : 1 / 260); i < n; i++) {
        const x = bx + P.rnd(0, bw);
        const y = by + P.rnd(0, bh);
        if (!here(x, y, 1.8)) continue;
        const big = P.R() < 0.07;
        const r = big ? P.rnd(6, 11) : P.rnd(1.6, 4.2);
        const pts = Array.from({ length: 7 }, (_, k) => {
          const a = (k / 7) * 6.283 + P.rnd(-0.3, 0.3);
          const rr = r * P.rnd(0.7, 1.15);
          return [x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8];
        });
        if (big) {
          c.fillStyle = 'rgba(40,36,30,.28)';
          poly(c, pts.map(([px, py]) => [px + 2.5, py + 3]));
          c.fill();
        }
        c.fillStyle = P.pick(cols);
        poly(c, pts);
        c.fill();
        if (big || r > 3.2) {
          c.strokeStyle = 'rgba(42,30,16,.75)';
          c.lineWidth = big ? 1.4 : 0.9;
          c.stroke();
        }
      }
      if (kind === 'ash') {
        // verkohlte Striche und helle Ascheflecken
        for (let i = 0, n = spots(1 / 1500); i < n; i++) {
          const x = bx + P.rnd(0, bw);
          const y = by + P.rnd(0, bh);
          if (!here(x, y)) continue;
          if (P.R() < 0.4) soft(c, x, y, P.rnd(12, 30), '150,144,136', P.rnd(0.15, 0.3));
          else {
            const a = P.rnd(0, 6.283);
            const l = P.rnd(10, 26);
            c.strokeStyle = 'rgba(22,18,16,.6)';
            c.lineWidth = P.rnd(2, 4);
            c.beginPath();
            c.moveTo(x, y);
            c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
            c.stroke();
          }
        }
      }
    } else if (kind === 'ruin') {
      // Zerbrochene Bodenplatten: ein verzogenes Gitter, je Platte eigener Ton und Tuschekontur. Ganze Gruppen fehlen
      // (dort liegt Geröll), und zum Rand der Zone werden es immer weniger – der Boden darunter schaut durch.
      const S = 42;
      const gx0 = Math.floor(bx / S) - 1;
      const gy0 = Math.floor(by / S) - 1;
      const nx = Math.ceil(bw / S) + 3;
      const ny = Math.ceil(bh / S) + 3;
      const J = (i, j) => {
        const h1 = (((gx0 + i) * 73856093) ^ ((gy0 + j) * 19349663)) >>> 0;
        return [(gx0 + i) * S + ((h1 % 1000) / 1000 - 0.5) * S * 0.5, (gy0 + j) * S + (((h1 >>> 10) % 1000) / 1000 - 0.5) * S * 0.5];
      };
      const st = hx(rk(B, 'top'));
      const sd = hx(rk(B, 'side'));
      const tone = () => css(mix3(sd, st, P.rnd(0.25, 0.85), [0, 0, 0]));
      // Geröll unter und zwischen den Platten
      for (let i = 0, n = spots(1 / 500); i < n; i++) {
        const x = bx + P.rnd(0, bw);
        const y = by + P.rnd(0, bh);
        if (!here(x, y, 1.3)) continue;
        const r = P.rnd(1.6, 3.8);
        c.fillStyle = tone();
        c.beginPath();
        c.ellipse(x, y, r, r * 0.8, P.rnd(0, 3), 0, 7);
        c.fill();
      }
      for (let j = 0; j < ny - 1; j++) {
        for (let i = 0; i < nx - 1; i++) {
          const q = [J(i, j), J(i + 1, j), J(i + 1, j + 1), J(i, j + 1)];
          const mx = (q[0][0] + q[2][0]) / 2;
          const my = (q[0][1] + q[2][1]) / 2;
          const a = mask.at(mx, my);
          if (a < 0.08) continue;
          // fehlende Gruppen (Rauschfeld) und ausgedünnter Rand
          const hole = coarse(mx * 2.2, my * 2.2, 3.7);
          if (hole < 0.36 || P.R() > a ** 1.6 * 1.1 - 0.12 || P.R() < 0.07) continue;
          const ins = q.map(([px, py]) => [px + (mx - px) * 0.09, py + (my - py) * 0.09]);
          // manche Platten nur als Bruchstück: eine Ecke fehlt
          const piece = P.R() < 0.18 ? [ins[0], ins[1], [(ins[1][0] + ins[2][0]) / 2, (ins[1][1] + ins[2][1]) / 2], [mx, my], ins[3]] : ins;
          c.fillStyle = 'rgba(30,26,20,.22)';
          poly(c, piece.map(([px, py]) => [px + 1.5, py + 2]));
          c.fill();
          c.fillStyle = tone();
          poly(c, piece);
          c.fill();
          c.strokeStyle = 'rgba(42,30,16,.72)';
          c.lineWidth = 1.2;
          c.stroke();
          if (P.R() < 0.2) {
            c.strokeStyle = 'rgba(42,30,16,.5)';
            c.lineWidth = 0.9;
            c.beginPath();
            c.moveTo(...piece[0]);
            c.lineTo(mx + P.rnd(-6, 6), my + P.rnd(-6, 6));
            c.lineTo(...piece[2]);
            c.stroke();
          }
          if (P.R() < 0.15) soft(c, mx + P.rnd(-10, 10), my + P.rnd(-10, 10), P.rnd(8, 16), '84,104,58', 0.4); // Moos
        }
      }
      const tones = [css(st), css(mix3(sd, st, 0.5, [0, 0, 0]))];
      // Bruchstücke dazwischen
      for (let i = 0, n = spots(1 / 1400); i < n; i++) {
        const x = bx + P.rnd(0, bw);
        const y = by + P.rnd(0, bh);
        if (!here(x, y, 1)) continue;
        const r = P.rnd(3, 7);
        const pts = Array.from({ length: 5 }, (_, k) => [x + Math.cos(k * 1.257 + P.rnd(-0.3, 0.3)) * r, y + Math.sin(k * 1.257) * r * 0.8]);
        c.fillStyle = P.pick(tones);
        poly(c, pts);
        c.fill();
        c.strokeStyle = 'rgba(42,30,16,.7)';
        c.lineWidth = 1;
        c.stroke();
      }
    } else if (kind === 'mud') {
      // Nasse Pfützen mit hellem Rand und Glanzstrichen
      for (let i = 0, n = spots(1 / 9000); i < n; i++) {
        const x = bx + P.rnd(0, bw);
        const y = by + P.rnd(0, bh);
        if (!here(x, y, 2.2)) continue;
        const rx = P.rnd(14, 40);
        const ry = rx * P.rnd(0.45, 0.8);
        const a = P.rnd(0, 3.14);
        c.fillStyle = 'rgba(46,52,40,.75)';
        c.beginPath();
        c.ellipse(x, y, rx, ry, a, 0, 7);
        c.fill();
        c.strokeStyle = 'rgba(150,140,104,.45)';
        c.lineWidth = 1.4;
        c.stroke();
        c.strokeStyle = 'rgba(200,210,190,.35)';
        c.beginPath();
        c.ellipse(x - rx * 0.2, y - ry * 0.25, rx * 0.45, ry * 0.3, a, 3.6, 5.2);
        c.stroke();
      }
      for (let i = 0, n = spots(1 / 1200); i < n; i++) {
        const x = bx + P.rnd(0, bw);
        const y = by + P.rnd(0, bh);
        if (!here(x, y)) continue;
        c.strokeStyle = P.R() < 0.5 ? 'rgba(170,160,120,.22)' : 'rgba(30,26,18,.35)';
        c.lineWidth = P.rnd(1.2, 2.4);
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x + P.rnd(-8, 8), y + P.rnd(-4, 4), x + P.rnd(10, 22), y + P.rnd(-4, 4));
        c.stroke();
      }
    } else if (kind === 'leaves') {
      for (let i = 0, n = spots(1 / 120); i < n; i++) {
        const x = bx + P.rnd(0, bw);
        const y = by + P.rnd(0, bh);
        if (!here(x, y)) continue;
        c.fillStyle = P.pick(['rgba(181,117,47,.85)', 'rgba(201,154,62,.8)', 'rgba(143,90,42,.85)', 'rgba(160,102,44,.8)', 'rgba(110,80,40,.7)']);
        c.beginPath();
        c.ellipse(x, y, P.rnd(2.2, 4), P.rnd(1.2, 2), P.rnd(0, 3.14), 0, 7);
        c.fill();
      }
    } else if (kind === 'snow') {
      for (let i = 0, n = spots(1 / 1800); i < n; i++) {
        const x = bx + P.rnd(0, bw);
        const y = by + P.rnd(0, bh);
        if (!here(x, y)) continue;
        c.strokeStyle = 'rgba(150,170,190,.25)';
        c.lineWidth = P.rnd(1.5, 3);
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x + 10, y - 4, x + P.rnd(18, 34), y + P.rnd(-3, 3));
        c.stroke();
      }
    }
    c.restore();
  }
}
const ROCK_FALLBACK = { top: '#b6b893', side: '#8b8a6c', cell: '#c6c8a8' };
const rk = (B, k) => (B.rock || ROCK_FALLBACK)[k] || ROCK_FALLBACK[k];

/** Maske der düsteren Bereiche (oder null). */
function gloomMask(strokes, W, H) {
  const shapes = strokes.filter((s) => s.sub || s.g === 'gloom');
  if (!shapes.some((s) => !s.sub)) return null;
  const box = shapesBox(shapes, 300, W, H);
  if (!box) return null;
  const m = groundMask(shapes, box, 0.95, true, 210);
  return { img: m.mk, x: box[0], y: box[1] };
}

/** Festgetretene Erde: weich auslaufend, mit hellem, gelblichem Hof. */
function drawDirt(c, W, H, B, shapes) {
  if (!shapes.length) return;
  const col = hx(B.dirt);
  const halo = hx(B.ground[3]);
  paintMask(c, shapesBox(shapes, 150, W, H), (m) => blurShapes(m, shapes, 26, 80), (v, x, y, out) => mix3(halo, halo, 0, out), { thr: 0.12, edge: 0.55, warp: 0.3, fine: 0.06, alpha: 0.55 * (B.dirtAlpha ?? 1), ox: 300, oy: 120 });
  paintMask(c, shapesBox(shapes, 110, W, H), (m) => blurShapes(m, shapes, 0, 60), (v, x, y, out) => {
    const k = 0.94 + fa(x, y) * 0.12;
    out[0] = col[0] * k;
    out[1] = col[1] * k;
    out[2] = col[2] * k;
  }, { thr: 0.2, edge: 0.5, warp: 0.4, fine: 0.1, alpha: 0.86 * (B.dirtAlpha ?? 1) });
}
/**
 * Festgetretener Boden unter einem Häuserviertel: weich auslaufend, gedeckter als der Trampelpfad – so steht ein
 * Viertel nicht auf dem Rasen.
 */
function drawYards(c, W, H, B, shapes) {
  if (!shapes.length) return;
  const d = hx(B.dirt);
  const gray = (d[0] + d[1] + d[2]) / 3;
  const col = d.map((v) => v * 0.62 + gray * 0.38);
  paintMask(c, shapesBox(shapes, 90, W, H), (m) => blurShapes(m, shapes, -14, 56), (v, x, y, out) => {
    const k = 0.95 + fa(x, y) * 0.1;
    out[0] = col[0] * k;
    out[1] = col[1] * k;
    out[2] = col[2] * k;
  }, { thr: 0.3, edge: 0.45, warp: 0.72, fine: 0.14, alpha: 0.6, ox: 211, oy: 641 });
}
// --- Felder (Gewanne) -------------------------------------------------------------------------------------------------
// Feldarten: Töne der Streifen und wie stark die Furchen zeichnen. „mixed“ ist die mittelalterliche Gewannflur: jeder
// Streifen gehört einem anderen Bauern und trägt seine eigene Frucht.
const CROPS = {
  grain: { tones: ['#c9b56e', '#c2ad64', '#cfbc78', '#bcab62'], furrow: 0.07 },
  young: { tones: ['#a7b263', '#9fae5c', '#b0b86b'], furrow: 0.06 }, // junge Saat (nur im Gewann)
  plowed: { tones: ['#9a7b56', '#8f714d', '#a3835d', '#957652'], furrow: 0.16 },
  meadow: { tones: ['#93b35c', '#88aa53', '#9cba66', '#8bab58'], furrow: 0.04 },
  fallow: { tones: ['#a5a666', '#999a5b', '#ada975', '#9fa063'], furrow: 0.05 },
  beds: { tones: ['#6f9a48', '#8a6c48', '#7fa552', '#93734d'], furrow: 0.14 },
  vineyard: { tones: ['#9d8b5e', '#958457'], furrow: 0 },
};
// Gewann: überwiegend Getreide in leicht verschiedenen Reifegraden, dazwischen junge Saat, Brache, selten ein
// frisch gepflügter Streifen – kräftige Wechsel wirken wie ein Zebra
const MIXED = ['grain', 'grain', 'grain', 'grain', 'young', 'young', 'fallow', 'plowed'];
export const FIELD_KINDS = [...Object.keys(CROPS).filter((k) => k !== 'young'), 'mixed'];
/**
 * Felder malen: je Feld lange Streifen (Gewann) quer zur Längsrichtung gestapelt, leicht S-förmig geschwungen (so
 * wendete der Ochsenpflug), mit Furchen längs der Streifen und einem Vorgewende rundum, auf dem die Furchen quer
 * laufen. Der Rand franst weich in die Wiese aus; auf Wunsch säumt ihn eine Hecke, eine Feldsteinmauer oder ein Zaun.
 * overview: Übersichtskarte (schmalere Streifen und feinere Furchen).
 */
function drawFields(c, W, H, B, fields, overview) {
  for (const f of fields) {
    if (!f?.pts || f.pts.length < 3) continue;
    const P = rng((f.seed >>> 0) || hashStr(f.id || 'f'));
    const th = (fieldDir(f) * Math.PI) / 180;
    const [ax, ay] = [Math.cos(th), Math.sin(th)]; // längs
    const [qx, qy] = [-ay, ax]; // quer
    const pts = f.pts;
    const n = pts.length;
    const cx = pts.reduce((a, p) => a + p[0], 0) / n;
    const cy = pts.reduce((a, p) => a + p[1], 0) / n;
    const us = pts.map(([x, y]) => (x - cx) * qx + (y - cy) * qy);
    const vs = pts.map(([x, y]) => (x - cx) * ax + (y - cy) * ay);
    const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
    const len = Math.max(1, v1 - v0); // Länge längs der Streifen
    // Streifen: mindestens zehnmal so lang wie breit (Gewann), Breite um den Grundwert gestreut, jeder mit eigener
    // Frucht und eigenem Ton
    const base = Math.max(overview ? 8 : 36, Math.min(overview ? 40 : 140, len / 22)) * (f.strip || 1);
    const bounds = [u0 - 2];
    while (bounds.at(-1) < u1 + 2) bounds.push(bounds.at(-1) + base * P.rnd(0.65, 1.4));
    const kind = CROPS[f.crop] ? f.crop : 'mixed';
    const strips = bounds.slice(1).map(() => {
      const k = kind === 'mixed' ? P.pick(MIXED) : kind;
      const cr = CROPS[k];
      return { col: hx(P.pick(cr.tones)).map((v) => v * P.rnd(0.95, 1.05)), furrow: cr.furrow, vine: k === 'vineyard' };
    });
    const amp = Math.min(base * 0.6, len * 0.025); // leichter S-Schwung
    const sp = overview ? 4.2 : 8; // Furchenabstand
    const head = overview ? 0.09 : 0.08; // Breite des Vorgewendes (in Maskenwerten)
    const box = (() => {
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const x0 = Math.max(0, Math.floor(Math.min(...xs) - 30));
      const y0 = Math.max(0, Math.floor(Math.min(...ys) - 30));
      const x1 = Math.min(W, Math.ceil(Math.max(...xs) + 30));
      const y1 = Math.min(H, Math.ceil(Math.max(...ys) + 30));
      return x1 > x0 && y1 > y0 ? [x0, y0, x1 - x0, y1 - y0] : null;
    })();
    paintMask(c, box, (m) => {
      // Umriss weich: Unschärfe per Schatten, damit die Rauschschwelle einen ausgefransten Rand ergibt
      m.save();
      m.shadowColor = '#fff';
      m.shadowBlur = overview ? 10 : 18;
      m.shadowOffsetX = 30000;
      m.translate(-30000, 0);
      m.fillStyle = '#fff';
      m.beginPath();
      pts.forEach(([x, y], i) => (i ? m.lineTo(x, y) : m.moveTo(x, y)));
      m.closePath();
      m.fill();
      m.restore();
    }, (v, x, y, out) => {
      const dx = x - cx;
      const dy = y - cy;
      const along = dx * ax + dy * ay;
      const t = (along - v0) / len;
      const u = dx * qx + dy * qy - amp * Math.sin(2 * Math.PI * t);
      let i = 1;
      while (i < bounds.length - 1 && bounds[i] < u) i++;
      const st = strips[i - 1];
      const inU = u - bounds[i - 1];
      const wU = bounds[i] - bounds[i - 1];
      let k = 0.94 + fa(x, y) * 0.12;
      if (v < head) {
        // Vorgewende: grasiger Saum, Furchen quer zum Streifen
        const fr = (((along % sp) + sp) % sp) / sp;
        k *= 1 - 0.06 * (0.5 + 0.5 * Math.cos(2 * Math.PI * fr));
        const g = 0.55 + (v / head) * 0.45;
        out[0] = (st.col[0] * g + 140 * (1 - g)) * k;
        out[1] = (st.col[1] * g + 168 * (1 - g)) * k;
        out[2] = (st.col[2] * g + 92 * (1 - g)) * k;
        return;
      }
      if (st.vine) {
        // Weinberg: Reihen aus Rebstöcken
        const rowU = (((inU % 9) + 9) % 9) - 4.5;
        const rowV = (((along % 7) + 7) % 7) - 3.5;
        const d = Math.hypot(rowU, rowV * 0.8);
        if (d < 2.6) {
          out[0] = 78 * k;
          out[1] = 104 * k;
          out[2] = 52 * k;
          return;
        }
        k *= Math.abs(rowU) < 1.2 ? 0.9 : 1;
      } else if (st.furrow) {
        const fr = ((inU % sp) + sp) % sp / sp;
        k *= 1 - st.furrow * (0.5 + 0.5 * Math.cos(2 * Math.PI * fr));
      }
      // Rain zwischen zwei Streifen: eine schmale, dunklere Grenzfurche
      if (inU < 1 || wU - inU < 1) k *= 0.9;
      out[0] = st.col[0] * k;
      out[1] = st.col[1] * k;
      out[2] = st.col[2] * k;
    }, { thr: 0.34, edge: 0.2, warp: 0.55, fine: 0.25, alpha: 0.93, ox: (f.seed | 0) % 400, oy: 91 });
    drawFieldBorder(c, f, P, overview);
  }
}
/** Feldrand: Hecke (lockere Büsche), Feldsteinmauer (Lesesteine) oder Zaun (Pfosten mit Latte). */
function drawFieldBorder(c, f, P, overview) {
  if (!f.border || f.border === 'none') return;
  const k = overview ? 1 : 2.2;
  const ring = resample([...f.pts, f.pts[0]], (f.border === 'hedge' ? 6 : f.border === 'stone' ? 6 : 14) * k, false);
  if (f.border === 'hedge') {
    // Hecke: dicht überlappende Büsche wie die Baumkronen – erst Schatten, dann die gemeinsame Tuschekontur, darauf
    // die Büsche selbst mit Lichtkante; ab und zu eine Lücke, selten ein Baum, der herausragt
    const blobs = [];
    let gap = 0;
    for (const [x, y] of ring) {
      if (gap > 0 || P.R() < 0.02) {
        gap = gap > 0 ? gap - 1 : 1 + P.int(3);
        continue;
      }
      blobs.push([x + P.rnd(-2.5, 2.5) * k, y + P.rnd(-2.5, 2.5) * k, (P.R() < 0.04 ? P.rnd(9, 12) : P.rnd(4.5, 7)) * k, P.pick(['#567f3b', '#5f8a40', '#4f7836', '#66903f'])]);
    }
    c.fillStyle = 'rgba(0,0,0,.2)';
    for (const [x, y, r] of blobs) (c.beginPath(), c.arc(x + 3 * k, y + 3 * k, r, 0, 7), c.fill());
    c.fillStyle = 'rgba(42,30,16,.62)';
    for (const [x, y, r] of blobs) (c.beginPath(), c.arc(x, y, r + 1.3, 0, 7), c.fill());
    for (const [x, y, r, col] of blobs) (c.fillStyle = col, c.beginPath(), c.arc(x, y, r, 0, 7), c.fill());
    c.fillStyle = 'rgba(255,255,210,.14)';
    for (const [x, y, r] of blobs) (c.beginPath(), c.arc(x - r * 0.3, y - r * 0.35, r * 0.5, 0, 7), c.fill());
  } else if (f.border === 'stone') {
    for (const [x, y] of ring) {
      const r = P.rnd(2.2, 3.6) * k;
      c.fillStyle = P.pick(['#b9b49e', '#a9a48c', '#c4bfa8']);
      c.strokeStyle = 'rgba(42,30,16,.6)';
      c.lineWidth = 0.9;
      c.beginPath();
      c.ellipse(x + P.rnd(-1, 1) * k, y + P.rnd(-1, 1) * k, r * 1.25, r, P.rnd(0, 3), 0, 7);
      c.fill();
      c.stroke();
    }
  } else if (f.border === 'fence') {
    c.strokeStyle = 'rgba(92,70,42,.85)';
    c.lineWidth = 1.4 * k;
    c.beginPath();
    ring.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
    c.fillStyle = '#5b452b';
    for (const [x, y] of ring) (c.beginPath(), c.arc(x, y, 1.8 * k, 0, 7), c.fill());
  }
}
/**
 * Gepflasterte Straße oder Platz: ruhige, helle Fläche mit sauberem Rand und dunkler Randlinie, dazu locker verteilte
 * Fugen – genug, um als Pflaster zu lesen, ohne auf Übersichtskarten zu flimmern. f: Dichtefeld der Fläche.
 */
function drawRoads(c, W, H, B, P, shapes, f) {
  if (!shapes.length) return;
  const core = hx(B.road || '#b9ae90');
  const box = shapesBox(shapes, 40, W, H);
  paintMask(c, box, (m) => blurShapes(m, shapes, 0, 10), (v, x, y, out) => {
    // zum Rand hin eine Spur dunkler (Rinnstein)
    const k = 0.95 + fa(x, y) * 0.1 - (v < 0.08 ? 0.07 * (1 - v / 0.08) : 0);
    out[0] = core[0] * k;
    out[1] = core[1] * k;
    out[2] = core[2] * k;
  }, { thr: 0.5, edge: 0.03, warp: 0.1, fine: 0.08, ox: 513, oy: 77 });
  const dark = (k, a) => `rgba(${core.map((v) => Math.round(v * k)).join(',')},${a})`;
  // Randstein: eine ruhige, etwas dunklere Linie – keine Tuschekontur (der Trampelpfad hat auch keine)
  for (const L of contours(f)) ink(c, P, L.pts, 2, dark(0.8, 0.62), true, 0.06);
  if (!box) return;
  const [bx, by, bw, bh] = box;
  c.lineWidth = 1;
  c.lineCap = 'round';
  // Steinkürzel: kleine Gruppen aus ein paar Bögen, locker verteilt – kein Einzelpflaster
  for (let i = 0, n = (bw * bh) / 2400; i < n; i++) {
    const gx = bx + P.R() * bw;
    const gy = by + P.R() * bh;
    const m = 3 + P.int(3);
    const arcs = Array.from({ length: m }, () => [gx + P.rnd(-9, 9), gy + P.rnd(-9, 9), P.rnd(3, 5.5), P.rnd(0, 6.283), P.rnd(1.3, 2.6)]);
    if (fieldAt(f, gx, gy) < 0.75) continue;
    c.strokeStyle = dark(0.8, 0.5);
    for (const [x, y, r, a, da] of arcs) {
      c.beginPath();
      c.arc(x, y, r, a, a + da);
      c.stroke();
    }
  }
}
/** Trampelpfad: innen fast flach, Rand hart und ausgefranst mit abgesprengten Flecken. */
function drawPaths(c, W, H, B, P, shapes, ruts = false) {
  if (!shapes.length) return;
  const core = hx(B.path);
  const rim = hx(B.pathEdge);
  paintMask(c, shapesBox(shapes, 60, W, H), (m) => blurShapes(m, shapes, 0, 26), (v, x, y, out) => {
    mix3(rim, core, v > 0.14 ? 1 : v / 0.14, out);
    const k = 0.97 + fa(x, y) * 0.06;
    out[0] *= k;
    out[1] *= k;
    out[2] *= k;
  }, { thr: 0.44, edge: 0.04, warp: 0.5, fine: 0.36, ox: 77, oy: 411 });
  // Übersichtskarte: Wege sind Fahrwege – zwei unterbrochene Radspuren entlang der Mitte
  if (ruts) {
    const dark = `rgba(${hx(B.pathEdge).map((v) => Math.round(v * 0.62)).join(',')},.6)`;
    for (const s of shapes) {
      if (s.sub || !s.pts || s.pts.length < 2) continue;
      const pts = resample(chaikin(s.pts, false, 2), 8, false);
      const nrm = normals(pts, false);
      for (const sgn of [-1, 1]) ink(c, P, pts.map((q, i) => [q[0] + nrm[i][0] * sgn * s.r * 0.36, q[1] + nrm[i][1] * sgn * s.r * 0.36]), 1.3, dark, false, 0.3);
    }
  }
  // wenige Kiesel, ohne Kontur
  for (const s of shapes) {
    if (s.sub || !s.pts) continue;
    for (let i = 0; i < s.pts.length; i += 1 + P.int(9)) {
      if (P.R() < 0.6) continue;
      const [gx, gy] = s.pts[i];
      for (let k = 0, n = 1 + P.int(3); k < n; k++) {
        c.fillStyle = P.R() < 0.5 ? B.sandShade : B.sand;
        c.beginPath();
        c.ellipse(gx + P.rnd(-s.r, s.r) * 0.6, gy + P.rnd(-s.r, s.r) * 0.6, P.rnd(1.6, 3.4), P.rnd(1.2, 2.4), P.rnd(0, 3), 0, 7);
        c.fill();
      }
    }
  }
}

/** Wasser: Sandsaum mit gezacktem Halmrand, Ausschnitt fürs Wasser, Uferstriche und Tuschelinie. */
function drawShore(c, B, P, loops) {
  const water = new Path2D();
  for (const L of loops) {
    const { pts, nrm } = L;
    const n = pts.length;
    const loopPath = new Path2D();
    trace(loopPath, pts);
    water.addPath(loopPath);
    const rw = (i) => 9 + 13 * n1src(i * 0.085 + L.seed, 4.2);
    const ring = new Path2D();
    trace(ring, pts.map((p, i) => [p[0] - nrm[i][0] * 4, p[1] - nrm[i][1] * 4]));
    for (let s = 0, k = 0; s < n; s += P.rnd(0.25, 0.9), k++) {
      const i = Math.floor(s);
      const t = s - i;
      const a = pts[i];
      const b = pts[(i + 1) % n];
      const na = nrm[i];
      const nb = nrm[(i + 1) % n];
      const off = rw(s) - (k % 2 ? P.rnd(1.5, 8) : P.rnd(0, 2)) * (B.blades === false ? 0.3 : 1);
      const x = a[0] + (b[0] - a[0]) * t + (na[0] + (nb[0] - na[0]) * t) * off;
      const y = a[1] + (b[1] - a[1]) * t + (na[1] + (nb[1] - na[1]) * t) * off;
      if (k) ring.lineTo(x, y);
      else ring.moveTo(x, y);
    }
    ring.closePath();
    c.fillStyle = B.sand;
    c.fill(ring, 'evenodd');
    c.save();
    c.clip(ring, 'evenodd');
    for (let i = P.int(14); i < n; i += 8 + P.int(18)) soft(c, pts[i][0] + nrm[i][0] * P.rnd(4, 14), pts[i][1] + nrm[i][1] * P.rnd(4, 14), P.rnd(16, 40), rgb(B.sandShade), P.rnd(0.3, 0.55), 0.4);
    c.strokeStyle = `rgba(${rgb(B.sandShade)},.55)`;
    c.lineWidth = 10;
    c.stroke(loopPath);
    c.lineWidth = 1;
    for (let i = P.int(6); i < n - 6; i += 3 + P.int(12)) {
      const dy = P.rnd(4, 12);
      c.strokeStyle = `rgba(${rgb(B.rock.line)},${P.rnd(0.18, 0.35)})`;
      c.beginPath();
      for (let k = 0, len = 2 + P.int(4); k <= len; k++) {
        const q = pts[(i + k) % n];
        const nn = nrm[(i + k) % n];
        c.lineTo(q[0] + nn[0] * (dy + P.rnd(-1, 1)), q[1] + nn[1] * (dy + P.rnd(-1, 1)));
      }
      c.stroke();
    }
    c.restore();
  }
  // Wasser ausschneiden: darunter liegt die Wasser-Ebene
  c.save();
  c.globalCompositeOperation = 'destination-out';
  c.fillStyle = '#000';
  c.fill(water, 'evenodd');
  c.restore();
  for (const L of loops) {
    const { pts, nrm } = L;
    const n = pts.length;
    c.lineCap = 'round';
    for (let i = P.int(10); i < n; i += 7 + P.int(16)) {
      if (P.R() < 0.35) continue;
      const dy = P.rnd(4, 11);
      c.strokeStyle = `rgba(${rgb(B.foam)},${P.rnd(0.6, 0.9)})`;
      c.lineWidth = P.rnd(1.5, 2.2);
      c.beginPath();
      for (let k = 0, len = 3 + P.int(5); k <= len; k++) {
        const q = pts[(i + k) % n];
        const nn = nrm[(i + k) % n];
        c.lineTo(q[0] - nn[0] * dy, q[1] - nn[1] * dy);
      }
      c.stroke();
    }
    ink(c, P, pts, 1.9, B.shoreLine, true, 0.04);
  }
  return water;
}
/** Wasserfläche: ruhiger Verlauf nach Abstand zum Ufer, dazu Glitzerpunkte und weiche dunklere Zonen. */
function drawWaterBase(W, H, B, P, f) {
  const cv = canvas(W, H);
  const c = cv.getContext('2d');
  c.fillStyle = B.water[0];
  c.fillRect(0, 0, W, H);
  const inside = new Uint8Array(f.F.length);
  let any = false;
  for (let p = 0; p < inside.length; p++) if (f.F[p] >= 0.5) (inside[p] = 1), (any = true);
  if (!any) return cv;
  // Wasser, das über den Kartenrand hinausreicht, geht dort weiter: der leere Außenring des Felds ist kein Ufer
  // (sonst würde offene See am Kartenrand flach)
  const { gw, gh } = f;
  for (let x = 0; x < gw; x++) {
    if (inside[gw + x]) inside[x] = 1;
    if (inside[(gh - 2) * gw + x]) inside[(gh - 1) * gw + x] = 1;
  }
  for (let y = 0; y < gh; y++) {
    if (inside[y * gw + 1]) inside[y * gw] = 1;
    if (inside[y * gw + gw - 2]) inside[y * gw + gw - 1] = 1;
  }
  const D = chamfer(inside, f.gw, f.gh);
  const small = canvas(f.gw, f.gh);
  const m = small.getContext('2d');
  const img = m.createImageData(f.gw, f.gh);
  const d = img.data;
  const cols = [hx(B.foam), hx(B.water[3]), hx(B.water[2]), hx(B.water[1]), hx(B.water[0]), hx(B.water[0])];
  const o = [0, 0, 0];
  for (let y = 0, p = 0, i = 0; y < f.gh; y++) {
    for (let x = 0; x < f.gw; x++, p++, i += 4) {
      const dist = D[p] * K + (f.F[p] - 0.5) * 8 + (coarse(x * K, y * K, 7) - 0.5) * 46;
      // Stufen: 0 Schaum, 10 Uferband, 34, 80, 150 tief
      const t = dist < 10 ? (dist / 10) * 0.2 : dist < 34 ? 0.2 + ((dist - 10) / 24) * 0.2 : dist < 80 ? 0.4 + ((dist - 34) / 46) * 0.2 : 0.6 + ((dist - 80) / 70) * 0.2;
      ramp(cols, t, o);
      d[i] = o[0];
      d[i + 1] = o[1];
      d[i + 2] = o[2];
      d[i + 3] = 255;
    }
  }
  m.putImageData(img, 0, 0);
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';
  c.drawImage(small, -PAD * K, -PAD * K, f.gw * K, f.gh * K);
  for (let i = 0, n = (W * H) / 26000; i < n; i++) {
    const x = P.rnd(0, W);
    const y = P.rnd(0, H);
    if (fieldAt(f, x, y) < 0.6) continue;
    if (P.R() < 0.4) soft(c, x, y, P.rnd(40, 120), '6,34,44', 0.13, 0.3);
    else {
      for (let k = 0, g = 2 + P.int(3); k < g; k++) {
        c.fillStyle = `rgba(215,245,240,${P.rnd(0.4, 0.85)})`;
        c.beginPath();
        c.arc(x + P.rnd(-11, 11), y + P.rnd(-11, 11), P.rnd(0.7, 1.4), 0, 7);
        c.fill();
      }
    }
  }
  return cv;
}

/** Rauschen entlang eines geschlossenen Linienzugs (Wellenlänge wl in Pixeln) – ohne Sprung am Anfang/Ende. */
function loopNoise(L, i, wl, s = 0) {
  const n = L.pts.length;
  const a = (i / n) * 6.2832;
  const r = (n * 6) / wl / 6.2832;
  const v = (n1src(Math.cos(a) * r + L.seed + s, Math.sin(a) * r + s * 1.7 + 3.1) - 0.5) * 2.3 + 0.5;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
/** Felskante aufrauen: große Buchten, mittlere Ausbuchtungen und kleine Zacken statt einer glatten Linie. */
function roughen(L, amp = 1) {
  const pts = L.pts.map((p, i) => {
    const d = ((loopNoise(L, i, 130) - 0.5) * 24 + (loopNoise(L, i, 42, 9) - 0.5) * 13 + (loopNoise(L, i, 14, 21) - 0.5) * 6 + (n1src(i * 7.31 + L.seed, 0.7) - 0.5) * 5) * amp;
    return [p[0] + L.nrm[i][0] * d, p[1] + L.nrm[i][1] * d];
  });
  return { pts, nrm: normals(pts, true), seed: L.seed };
}
/**
 * Felsband zwischen Kante und Außenlinie: unregelmäßig breit und in Facetten gebrochen – jede Facette etwas anders
 * getönt, mit shade = true zum Licht heller und auf der Schattenseite dunkler. Liefert die Außenlinie.
 */
function rockBand(c, B, P, L, shade) {
  const n = L.pts.length;
  const side = hx(B.rock.side);
  const lit = hx(B.rock.cell);
  const dark = [30, 28, 14];
  const tmp = [0, 0, 0];
  const outer = L.pts.map((p, i) => {
    const w = 5 + 34 * loopNoise(L, i, 95, 40) ** 1.6 + 10 * loopNoise(L, i, 24, 55) + 4 * n1src(i * 5.17 + L.seed, 8.3);
    return [p[0] + L.nrm[i][0] * w, p[1] + L.nrm[i][1] * w];
  });
  const band = new Path2D();
  trace(band, L.pts);
  trace(band, outer);
  c.fillStyle = B.rock.side;
  c.fill(band, 'evenodd');
  const cuts = [];
  for (let i = 0; i < n; ) {
    const j = Math.min(n, i + 2 + P.int(P.R() < 0.3 ? 14 : 6));
    const m = (i + j) >> 1;
    const dot = shade ? (L.nrm[m % n][0] * LIGHT[0] + L.nrm[m % n][1] * LIGHT[1]) * (shade === -1 ? -1 : 1) : 0;
    const base = dot < 0 ? mix3(side, lit, -dot * 0.75, tmp) : mix3(side, dark, dot * 0.38, tmp);
    const k = P.rnd(0.9, 1.1);
    c.fillStyle = css(base.map((v) => Math.min(255, v * k)));
    c.beginPath();
    for (let q = i; q <= j; q++) c.lineTo(L.pts[q % n][0], L.pts[q % n][1]);
    for (let q = j; q >= i; q--) c.lineTo(outer[q % n][0], outer[q % n][1]);
    c.closePath();
    c.fill();
    if (P.R() < 0.55) cuts.push(i);
    i = j;
  }
  // Bruchlinien zwischen den Facetten
  c.strokeStyle = `rgba(${rgb(B.rock.line)},.6)`;
  c.lineWidth = 1;
  c.lineCap = 'round';
  c.beginPath();
  for (const i of cuts) {
    const t = P.rnd(0.45, 1);
    const k = (i + P.int(5) - 2 + n) % n; // schräg zum Nachbarn hinüber
    c.moveTo(L.pts[i][0], L.pts[i][1]);
    c.lineTo(L.pts[i][0] + (outer[k][0] - L.pts[i][0]) * t + P.rnd(-2, 2), L.pts[i][1] + (outer[k][1] - L.pts[i][1]) * t + P.rnd(-2, 2));
  }
  c.stroke();
  return outer;
}
/** Loses Geröll entlang einer Linie: kleine Steine in Grüppchen, um off (Bereich) in Richtung der Normalen versetzt. */
function pebbles(c, B, P, pts, nrm, off0, off1) {
  const n = pts.length;
  for (let i = P.int(10); i < n; i += 5 + P.int(18)) {
    if (P.R() < 0.35) continue;
    for (let k = 0, m = 1 + P.int(3); k < m; k++) {
      const q = (i + P.int(4)) % n;
      const off = P.rnd(off0, off1);
      const x = pts[q][0] + nrm[q][0] * off + P.rnd(-5, 5);
      const y = pts[q][1] + nrm[q][1] * off + P.rnd(-5, 5);
      const s = P.rnd(2.6, 6.5);
      const a0 = P.rnd(0, 6.28);
      c.beginPath();
      for (let j = 0; j < 6; j++) {
        const a = a0 + (j / 6) * 6.283;
        const rr = s * P.rnd(0.7, 1.1);
        c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.82);
      }
      c.closePath();
      c.fillStyle = P.R() < 0.5 ? B.rock.top : B.rock.side;
      c.fill();
      c.strokeStyle = B.rock.line;
      c.lineWidth = 1;
      c.stroke();
    }
  }
}

/**
 * Höhle bzw. Senke: begehbarer Boden, umgeben von einer zackigen Felswand. Die Wand ringsum ist höher – sie wirft
 * einen Schatten in die Höhle und einen dunklen Saum entlang der Kante; am Fuß liegt Geröll.
 * Liefert die aufgerauten Umrisse (für die Lichtberechnung).
 */
function drawCave(c, W, H, B, P, f, loops0, shadow) {
  const line = B.rock.line;
  const loops = loops0.map((L) => roughen(L, 0.85));
  const path = new Path2D();
  for (const L of loops) trace(path, L.pts);
  const rims = loops.map((L) => rockBand(c, B, P, L, -1));
  c.save();
  c.fillStyle = B.cave || B.dirt;
  c.fill(path, 'evenodd');
  c.clip(path, 'evenodd');
  // Boden in der Malweise der Wiese: weiche Wolken, kurze Striche, Kieselgrüppchen
  let bx0 = W;
  let by0 = H;
  let bx1 = 0;
  let by1 = 0;
  for (const L of loops) {
    for (const [x, y] of L.pts) {
      bx0 = Math.min(bx0, x);
      by0 = Math.min(by0, y);
      bx1 = Math.max(bx1, x);
      by1 = Math.max(by1, y);
    }
  }
  bx0 = Math.max(0, bx0);
  by0 = Math.max(0, by0);
  bx1 = Math.min(W, bx1);
  by1 = Math.min(H, by1);
  const area = Math.max(1, (bx1 - bx0) * (by1 - by0));
  for (let i = 0, n = area / 22000; i < n; i++) soft(c, P.rnd(bx0, bx1), P.rnd(by0, by1), P.rnd(120, 260), P.R() < 0.5 ? '108,98,80' : '158,146,116', 0.4, 0.2);
  c.lineCap = 'round';
  for (let i = 0, n = area * 0.0038; i < n; i++) {
    const x = P.rnd(bx0, bx1);
    const y = P.rnd(by0, by1);
    const len = P.rnd(6, 12);
    const a = n1src(Math.floor(x / 250) * 3.1 + 17, Math.floor(y / 250) * 1.7) * 6.283 + P.rnd(-0.35, 0.35);
    const light = P.R() < 0.43;
    c.strokeStyle = light ? `rgba(185,173,142,${P.rnd(0.06, 0.11).toFixed(3)})` : `rgba(85,73,58,${P.rnd(0.09, 0.16).toFixed(3)})`;
    c.lineWidth = P.rnd(1, 1.5);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    c.stroke();
  }
  for (let g = 0, n = area / 15000; g < n; g++) {
    const gx = P.rnd(bx0, bx1);
    const gy = P.rnd(by0, by1);
    c.fillStyle = P.R() < 0.5 ? '#5d5443' : '#b0a487';
    c.globalAlpha = P.rnd(0.5, 0.85);
    for (let i = 0, m = 2 + P.int(5); i < m; i++) {
      c.beginPath();
      c.arc(gx + P.rnd(-12, 12), gy + P.rnd(-12, 12), P.rnd(0.9, 1.7), 0, 7);
      c.fill();
    }
  }
  c.globalAlpha = 1;
  // Die Wand wirft einen weich auslaufenden Schatten auf den Boden, nach rechts unten etwas breiter
  c.save();
  c.translate(3, 3);
  c.lineJoin = 'round';
  c.strokeStyle = 'rgba(32,24,15,0.045)';
  for (let k = 0; k < 10; k++) {
    c.lineWidth = 6 + k * 5;
    c.stroke(path);
  }
  c.restore();
  for (const L of loops) pebbles(c, B, P, L.pts, L.nrm, -24, -7);
  for (let i = 0, n = (W * H) / 26000; i < n; i++) {
    const x = P.rnd(0, W);
    const y = P.rnd(0, H);
    const sz = P.rnd(1.8, 4.6);
    const a = P.rnd(0, 3);
    if (fieldAt(f, x, y) < 0.7) continue;
    c.fillStyle = P.R() < 0.5 ? B.rock.top : B.rock.side;
    c.strokeStyle = `rgba(${rgb(line)},.7)`;
    c.lineWidth = 0.9;
    c.beginPath();
    c.ellipse(x, y, sz, sz * 0.72, a, 0, 7);
    c.fill();
    c.stroke();
  }
  c.restore();
  // Schlagschatten der Wand: der Teil der Höhle, den die in Lichtrichtung verschobene Höhle nicht mehr deckt
  const tmp = canvas(W, H);
  const t = tmp.getContext('2d');
  t.fill(path, 'evenodd');
  t.globalCompositeOperation = 'destination-out';
  t.translate(LIGHT[0] * 30, LIGHT[1] * 30);
  t.fill(path, 'evenodd');
  shadow.getContext('2d').drawImage(tmp, 0, 0);
  loops.forEach((L, li) => {
    ink(c, P, rims[li], 1.3, `rgba(${rgb(line)},.7)`, true, 0.22);
    ink(c, P, L.pts, 2.2, line, true, 0.02);
  });
  return loops;
}

/**
 * Erhöhung: Felsplateau mit zackiger Kante und in Facetten gebrochener Felswand, an deren Fuß Geröll liegt. Oben
 * wächst Gras mit ausgefranstem Rand über den Fels; ein Streifen Fels bleibt an der Kante frei.
 */
function drawPlateau(c, W, H, B, P, f, loops0, grass, shadow) {
  const line = B.rock.line;
  const loops = loops0.map((L) => roughen(L));
  const feet = loops.map((L) => rockBand(c, B, P, L, true));
  // Schlagschatten auf den tieferen Boden
  const s = shadow.getContext('2d');
  s.fillStyle = '#000';
  for (let k = 0; k <= 46; k += 1.5) {
    s.save();
    s.translate(LIGHT[0] * k, LIGHT[1] * k);
    for (const ft of feet) {
      poly(s, ft);
      s.fill();
    }
    s.restore();
  }
  // Oberseite: Fels mit rundlichem Zellmuster nur über Hell/Dunkel, ohne Linien
  const top = new Path2D();
  for (const L of loops) trace(top, L.pts);
  c.save();
  c.fillStyle = B.rock.plateau;
  c.fill(top, 'evenodd');
  c.clip(top, 'evenodd');
  for (let gy = -20, row = 0; gy < H + 20; gy += 19, row++) {
    for (let gx = -20 + (row % 2 ? 10 : 0); gx < W + 20; gx += 20) {
      const x = gx + P.rnd(-6, 6);
      const y = gy + P.rnd(-6, 6);
      const rad = P.rnd(8, 14);
      const a0 = P.rnd(0, 6.28);
      const tone = P.R() < 0.75 ? `rgba(${rgb(B.rock.cell)},${P.rnd(0.25, 0.6)})` : 'rgba(60,58,36,.12)';
      const rr = [0, 0, 0, 0, 0, 0].map(() => rad * P.rnd(0.66, 1.12));
      if (fieldAt(f, x, y) < 0.2) continue;
      c.beginPath();
      for (let j = 0; j <= 6; j++) {
        const a = a0 + (j / 6) * 6.283;
        const b = a0 + ((j + 1) / 6) * 6.283;
        const px = x + Math.cos(a) * rr[j % 6];
        const py = y + Math.sin(a) * rr[j % 6];
        const mx = (px + x + Math.cos(b) * rr[(j + 1) % 6]) / 2;
        const my = (py + y + Math.sin(b) * rr[(j + 1) % 6]) / 2;
        if (j) c.quadraticCurveTo(px, py, mx, my);
        else c.moveTo(mx, my);
      }
      c.fillStyle = tone;
      c.fill();
    }
  }
  // Schichtlinien dicht an der Kante: unterbrochen und unruhig
  for (const L of loops) {
    ink(c, P, L.pts.map((p, i) => [p[0] - L.nrm[i][0] * (6 + 5 * loopNoise(L, i, 30, 70)), p[1] - L.nrm[i][1] * (6 + 5 * loopNoise(L, i, 30, 70))]), 1.1, `rgba(${rgb(line)},.75)`, true, 0.4);
    ink(c, P, L.pts.map((p, i) => [p[0] - L.nrm[i][0] * (14 + 10 * loopNoise(L, i, 50, 90)), p[1] - L.nrm[i][1] * (14 + 10 * loopNoise(L, i, 50, 90))]), 1, `rgba(${rgb(line)},.45)`, true, 0.6);
  }
  // Gras wächst von der Mitte her über den Fels – mit hartem, ausgefranstem Rand und abgesprengten Flecken
  {
    const inside = new Uint8Array(f.F.length);
    for (let p = 0; p < inside.length; p++) inside[p] = f.F[p] >= 0.5 ? 1 : 0;
    const D = chamfer(inside, f.gw, f.gh);
    const small = canvas(f.gw, f.gh);
    const m = small.getContext('2d');
    const img = m.createImageData(f.gw, f.gh);
    for (let p = 0; p < D.length; p++) {
      const t = (D[p] * K - 12) / 64;
      img.data[p * 4] = img.data[p * 4 + 1] = img.data[p * 4 + 2] = 255;
      img.data[p * 4 + 3] = (t < 0 ? 0 : t > 1 ? 1 : t) * 255;
    }
    m.putImageData(img, 0, 0);
    let x0 = W;
    let y0 = H;
    let x1 = 0;
    let y1 = 0;
    for (const L of loops) {
      for (const [x, y] of L.pts) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
    x0 = Math.max(0, Math.floor(x0));
    y0 = Math.max(0, Math.floor(y0));
    x1 = Math.min(W, Math.ceil(x1));
    y1 = Math.min(H, Math.ceil(y1));
    if (x1 > x0 && y1 > y0) {
      const over = canvas(W, H);
      const o = over.getContext('2d');
      paintMask(o, [x0, y0, x1 - x0, y1 - y0], (mm) => {
        mm.imageSmoothingEnabled = true;
        mm.drawImage(small, -PAD * K, -PAD * K, f.gw * K, f.gh * K);
      }, (v, x, y, out) => {
        out[0] = out[1] = out[2] = 255;
      }, { thr: 0.36, edge: 0.34, warp: 0.6, fine: 0.34, alpha: 0.95, ox: 150, oy: 420 });
      o.globalCompositeOperation = 'source-in';
      o.drawImage(grass, 0, 0);
      c.drawImage(over, 0, 0);
    }
  }
  c.restore();
  // Der eigene Schatten liegt nicht auf der Oberseite
  s.save();
  s.globalCompositeOperation = 'destination-out';
  for (const ft of feet) {
    poly(s, ft);
    s.fill();
  }
  s.restore();
  loops.forEach((L, li) => {
    const ft = feet[li];
    pebbles(c, B, P, ft, L.nrm, 4, 16);
    // Zwischenstufe: eine unterbrochene Linie auf halber Höhe der Wand
    ink(c, P, L.pts.map((q, i) => [(q[0] * 0.55 + ft[i][0] * 0.45), (q[1] * 0.55 + ft[i][1] * 0.45)]), 1.1, `rgba(${rgb(line)},.6)`, true, 0.45);
    ink(c, P, ft, 1.9, line, true);
    ink(c, P, L.pts, 1.8, line, true, 0.04);
  });
}

// --- Gebäude ----------------------------------------------------------------------------------------------------------
export const FLOORS = ['wood', 'woodDark', 'woodLight', 'stone', 'cobble', 'earth'];
/** Holzboden: schmale, lange Dielen, kaum sichtbare Fugen, leichte Tonwechsel. */
function woodFloor(c, P, x, y, w, h, base) {
  c.fillStyle = `rgb(${base})`;
  c.fillRect(x, y, w, h);
  for (let py = y; py < y + h; ) {
    const ph = P.rnd(7, 9.5);
    for (let px = x - P.rnd(0, 300); px < x + w; ) {
      const len = P.rnd(160, 520);
      const t = P.rnd(-1, 1);
      c.fillStyle = t > 0 ? `rgba(255,225,170,${t * 0.07})` : `rgba(20,10,0,${-t * 0.08})`;
      c.fillRect(px, py, len, ph);
      c.fillStyle = 'rgba(40,25,10,.3)';
      c.fillRect(px + len - 1, py, 1, ph);
      px += len;
    }
    c.fillStyle = `rgba(40,25,10,${P.rnd(0.18, 0.3)})`;
    c.fillRect(x, py, w, 1);
    py += ph;
  }
  for (let i = 0; i < (w * h) / 60000; i++) {
    const bx = x + P.rnd(0, w);
    const by = y + P.rnd(0, h);
    for (let k = 0, n = 2 + P.int(3); k < n; k++) soft(c, bx + P.rnd(-30, 30), by + P.rnd(-20, 20), P.rnd(20, 60), '30,16,4', P.rnd(0.04, 0.09), 0.4);
  }
}
/** Steinboden: kleine Platten im Läuferverband, helle warme Töne, kontrastarme Fugen. */
function stoneFloor(c, P, x, y, w, h) {
  c.fillStyle = '#b9b28a';
  c.fillRect(x, y, w, h);
  for (let ty = y; ty < y + h; ) {
    const th = P.rnd(22, 28);
    for (let tx = x - P.rnd(4, 34); tx < x + w; ) {
      const tw = P.rnd(28, 44);
      const t = P.rnd(-1, 1);
      c.fillStyle = t > 0 ? `rgba(215,208,170,${t * 0.5})` : `rgba(150,141,104,${-t * 0.45})`;
      c.fillRect(tx, ty, tw, th);
      c.fillStyle = 'rgba(120,112,84,.55)';
      c.fillRect(tx + tw - 1, ty, 1, th);
      tx += tw;
    }
    c.fillStyle = 'rgba(120,112,84,.55)';
    c.fillRect(x, ty, w, 1);
    ty += th;
  }
  for (let i = 0; i < (w * h) / 40000; i++) soft(c, x + P.rnd(0, w), y + P.rnd(0, h), P.rnd(30, 70), '90,80,50', P.rnd(0.06, 0.12), 0.4);
}
/** Kopfsteinpflaster: rundliche Steine in wechselnden Grautönen. */
function cobbleFloor(c, P, x, y, w, h) {
  c.fillStyle = '#7f7b68';
  c.fillRect(x, y, w, h);
  for (let gy = y - 6, row = 0; gy < y + h + 8; gy += 13, row++) {
    for (let gx = x - 6 + (row % 2 ? 8 : 0); gx < x + w + 8; gx += 16) {
      const t = P.rnd(0, 1);
      c.fillStyle = css([150 + t * 40, 147 + t * 38, 124 + t * 34]);
      c.beginPath();
      c.ellipse(gx + P.rnd(-2, 2), gy + P.rnd(-2, 2), P.rnd(5.5, 7.6), P.rnd(4.4, 5.8), P.rnd(-0.4, 0.4), 0, 7);
      c.fill();
    }
  }
  for (let i = 0; i < (w * h) / 40000; i++) soft(c, x + P.rnd(0, w), y + P.rnd(0, h), P.rnd(30, 80), '50,46,30', P.rnd(0.08, 0.16), 0.4);
}
/** Gestampfte Erde. */
function earthFloor(c, P, x, y, w, h, B) {
  const col = hx(B.dirt);
  c.fillStyle = css(col.map((v) => v * 0.86));
  c.fillRect(x, y, w, h);
  for (let i = 0; i < (w * h) / 5000; i++) soft(c, x + P.rnd(0, w), y + P.rnd(0, h), P.rnd(20, 70), P.R() < 0.5 ? '40,26,10' : '255,230,170', P.rnd(0.04, 0.1), 0.4);
  for (let i = 0; i < (w * h) / 900; i++) {
    c.fillStyle = `rgba(40,26,10,${P.rnd(0.1, 0.25)})`;
    c.fillRect(x + P.rnd(0, w), y + P.rnd(0, h), P.rnd(1, 2.4), P.rnd(1, 2));
  }
}
function drawFloor(c, P, kind, x, y, w, h, B) {
  if (kind === 'stone') stoneFloor(c, P, x, y, w, h);
  else if (kind === 'cobble') cobbleFloor(c, P, x, y, w, h);
  else if (kind === 'earth') earthFloor(c, P, x, y, w, h, B);
  else woodFloor(c, P, x, y, w, h, kind === 'woodDark' ? [100, 82, 58] : kind === 'woodLight' ? [158, 132, 92] : [123, 99, 65]);
}
/** Vorschau eines Bodens (für die Auswahl im Editor). */
export function floorSwatch(kind, B, size = 56) {
  const cv = canvas(size, size);
  drawFloor(cv.getContext('2d'), rng(7), kind, 0, 0, size, size, B);
  return cv;
}
const roomPath = (r) => {
  const p = new Path2D();
  if (r.k === 'circle') p.arc(r.cx, r.cy, r.r, 0, 7);
  else if (r.k === 'hull') trace(p, hullGeom(r).poly);
  else p.rect(r.x, r.y, r.w, r.h);
  return p;
};
const roomBox = (r) => (r.k === 'circle' ? [r.cx - r.r, r.cy - r.r, 2 * r.r, 2 * r.r] : r.k === 'hull' ? hullGeom(r).box : [r.x, r.y, r.w, r.h]);

/** Einzelner Block mit eigener, dünner Kontur: leicht schiefes Viereck mit runden Ecken. */
function block(c, P, x, y, w, h, fill, r = 2.6, lw = 1.5) {
  const j = () => P.rnd(-0.9, 0.9);
  const p = [[x + j(), y + j()], [x + w + j(), y + j()], [x + w + j(), y + h + j()], [x + j(), y + h + j()]];
  c.beginPath();
  c.moveTo((p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2);
  for (let i = 1; i <= 4; i++) c.arcTo(p[i % 4][0], p[i % 4][1], p[(i + 1) % 4][0], p[(i + 1) % 4][1], r);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = lw * P.rnd(0.85, 1.2);
  c.lineJoin = 'round';
  c.stroke();
}
const STONES = ['#bfbda0', '#c9c7aa', '#b3b194', '#bfbda0', '#c4c1a4'];
const STONES_DEEP = ['#a8a48d', '#b6b29a', '#96917b', '#a8a48d', '#aeaa92']; // Dungeon und Höhle
let stones = STONES;
function stoneBlock(c, P, x, l) {
  const ins = P.rnd(0, 1.2);
  block(c, P, x, -WT / 2 + ins, l - P.rnd(0, 1), WT - ins, P.pick(stones), P.rnd(2, 3.4));
  if (P.R() < 0.25) {
    c.strokeStyle = 'rgba(42,30,16,.55)';
    c.lineWidth = 1;
    c.beginPath();
    const cx = x + l * P.rnd(0.25, 0.75);
    const cy = P.rnd(-WT / 4, WT / 4);
    c.moveTo(cx, cy);
    c.lineTo(cx + P.rnd(-4, 4), cy + P.rnd(-4, 4));
    c.lineTo(cx + P.rnd(-6, 6), cy + P.rnd(-6, 6));
    c.stroke();
  }
}
/** Steinwand: Reihe einzelner Blöcke mit eigener Kontur – kein durchgehendes dunkles Band. */
function stoneWall(c, s) {
  const P = rng(hashStr(`${s.x1}|${s.y1}|${s.x2}|${s.y2}`));
  const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
  c.save();
  c.translate(s.x1, s.y1);
  c.rotate(Math.atan2(s.y2 - s.y1, s.x2 - s.x1));
  c.fillStyle = '#6e6a55';
  c.fillRect(0, -WT / 2 + 3, len, WT - 6);
  for (let p = 0; p < len; ) {
    let l = P.rnd(12, 34);
    if (len - p - l < 9) l = len - p;
    stoneBlock(c, P, p, l);
    p += l;
  }
  c.restore();
}
function stoneArc(c, a) {
  const P = rng(hashStr(`${a.cx}|${a.cy}|${a.r}|${a.a0.toFixed(2)}`));
  const len = (a.a1 - a.a0) * a.r;
  c.save();
  c.strokeStyle = '#6e6a55';
  c.lineWidth = WT - 6;
  c.beginPath();
  c.arc(a.cx, a.cy, a.r, a.a0, a.a1);
  c.stroke();
  c.restore();
  for (let p = 0; p < len; ) {
    let l = P.rnd(12, 26);
    if (len - p - l < 9) l = len - p;
    const ang = a.a0 + (p + l / 2) / a.r;
    c.save();
    c.translate(a.cx + Math.cos(ang) * a.r, a.cy + Math.sin(ang) * a.r);
    c.rotate(ang + Math.PI / 2);
    stoneBlock(c, P, -l / 2, l);
    c.restore();
    p += l;
  }
}
function woodWall(c, s) {
  const P = rng(hashStr(`w${s.x1}|${s.y1}|${s.x2}|${s.y2}`));
  const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
  c.save();
  c.translate(s.x1, s.y1);
  c.rotate(Math.atan2(s.y2 - s.y1, s.x2 - s.x1));
  block(c, P, 0, -BT / 2, len, BT, '#8a6c44', 1.5);
  c.strokeStyle = 'rgba(60,40,18,.5)';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(4, 0);
  c.lineTo(len - 4, P.rnd(-0.6, 0.6));
  c.stroke();
  c.restore();
}
const TIMBER = ['#6f5334', '#765939', '#684d30', '#72563a'];
/** Ein Balken der Holz-Außenwand: Block in Wandstärke mit zwei feinen Maserlinien. */
function timberBeam(c, P, x, l) {
  block(c, P, x, -WT / 2, l - P.rnd(0, 0.8), WT, P.pick(TIMBER), 1.6, 2.3);
  if (l < 12) return;
  // helle Oberkante zum Licht hin
  c.strokeStyle = 'rgba(160,130,88,.8)';
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(x + 3, -WT / 2 + 2.6);
  c.lineTo(x + l - 4, -WT / 2 + 2.6 + P.rnd(-0.4, 0.4));
  c.stroke();
  c.strokeStyle = 'rgba(40,26,12,.45)';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(x + 4, 1 + P.rnd(-1, 1));
  c.lineTo(x + l - 5, 1 + P.rnd(-1, 1));
  c.stroke();
}
/** Holz-Außenwand (Blockhaus, Scheune, Hütte): kräftige Balken in Wandstärke, in langen Stücken gestoßen. */
function timberWall(c, s) {
  const P = rng(hashStr(`t${s.x1}|${s.y1}|${s.x2}|${s.y2}`));
  const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
  c.save();
  c.translate(s.x1, s.y1);
  c.rotate(Math.atan2(s.y2 - s.y1, s.x2 - s.x1));
  c.fillStyle = '#3c2c18';
  c.fillRect(0, -WT / 2 + 3, len, WT - 6);
  for (let p = 0; p < len; ) {
    let l = P.rnd(70, 105);
    if (len - p - l < 30) l = len - p;
    timberBeam(c, P, p, l);
    p += l;
  }
  c.restore();
}
/** Runde Holzwand (Turm, Jurte): kurze Bohlen entlang des Bogens. */
function timberArc(c, a) {
  const P = rng(hashStr(`t${a.cx}|${a.cy}|${a.r}|${a.a0.toFixed(2)}`));
  const len = (a.a1 - a.a0) * a.r;
  c.save();
  c.strokeStyle = '#3c2c18';
  c.lineWidth = WT - 6;
  c.beginPath();
  c.arc(a.cx, a.cy, a.r, a.a0, a.a1);
  c.stroke();
  c.restore();
  for (let p = 0; p < len; ) {
    let l = P.rnd(18, 30);
    if (len - p - l < 10) l = len - p;
    const ang = a.a0 + (p + l / 2) / a.r;
    c.save();
    c.translate(a.cx + Math.cos(ang) * a.r, a.cy + Math.sin(ang) * a.r);
    c.rotate(ang + Math.PI / 2);
    timberBeam(c, P, -l / 2, l);
    c.restore();
    p += l;
  }
}
// --- Mauern von Hand gebaut ------------------------------------------------------------------------------------------
// Mittelalterliche Mauern laufen nie ganz gerade oder ganz rund: die Mittellinie wellt sich um wenige Pixel, die Stärke
// schwankt, Zinnen und Steine sitzen ungleichmäßig. Die Enden bleiben genau an Ort und Stelle (dort stehen Türme und
// Pfosten); Licht und Sichtlinien rechnen weiter mit der sauberen Linie – die paar Pixel sieht man dabei nicht.
const WALLN = valueNoise(4242);
/** Dicht abgetastete Mittellinie eines geraden Stücks ({x1..y2}) oder Bogens ({cx, cy, r, a0, a1}). */
function pieceLine(p, step = 8) {
  if (p.r) {
    const n = Math.max(2, Math.ceil(((p.a1 - p.a0) * p.r) / step));
    return Array.from({ length: n + 1 }, (_, i) => {
      const t = p.a0 + ((p.a1 - p.a0) * i) / n;
      return [p.cx + Math.cos(t) * p.r, p.cy + Math.sin(t) * p.r];
    });
  }
  const n = Math.max(2, Math.ceil(Math.hypot(p.x2 - p.x1, p.y2 - p.y1) / step));
  return Array.from({ length: n + 1 }, (_, i) => [p.x1 + ((p.x2 - p.x1) * i) / n, p.y1 + ((p.y2 - p.y1) * i) / n]);
}
/**
 * Mittellinie von Hand: seitlich um bis zu amp versetzt (lange sanfte Wellen und kleine Dellen), zu den Enden hin
 * auslaufend. Liefert { pts, nrm (linke Normale), len (Bogenlänge je Punkt), k (Rauschversatz) }.
 */
function handLine(line, seed, amp) {
  const k = (seed % 997) * 0.37;
  const len = [0];
  for (let i = 1; i < line.length; i++) len.push(len[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const L = len.at(-1) || 1;
  const nrm0 = line.map((_, i) => {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / d, (b[0] - a[0]) / d];
  });
  const pts = line.map(([x, y], i) => {
    const env = Math.min(1, len[i] / 45, (L - len[i]) / 45);
    const o = amp * env * ((WALLN(len[i] / 140 + k, 0.3 + k) - 0.5) * 2 + 0.4 * (WALLN(len[i] / 30 + k, 5.1) - 0.5) * 2);
    return [x + nrm0[i][0] * o, y + nrm0[i][1] * o];
  });
  const nrm = pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / d, (b[0] - a[0]) / d];
  });
  return { pts, nrm, len, k };
}
/** Punkt und Drehwinkel an der Bogenlänge s einer handLine. */
function alongLine(H, s) {
  let i = 1;
  while (i < H.len.length - 1 && H.len[i] < s) i++;
  const t = Math.max(0, Math.min(1, (s - H.len[i - 1]) / (H.len[i] - H.len[i - 1] || 1)));
  const a = H.pts[i - 1];
  const b = H.pts[i];
  return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, rot: Math.atan2(b[1] - a[1], b[0] - a[0]), n: H.nrm[i] };
}
/** Fläche zwischen den seitlichen Abständen lo(i) und hi(i) entlang einer handLine als Pfad. */
function bandPath(c, H, lo, hi) {
  c.beginPath();
  H.pts.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x + H.nrm[i][0] * hi(i), y + H.nrm[i][1] * hi(i)));
  for (let i = H.pts.length - 1; i >= 0; i--) c.lineTo(H.pts[i][0] + H.nrm[i][0] * lo(i), H.pts[i][1] + H.nrm[i][1] * lo(i));
  c.closePath();
}
/**
 * Burgmauer von Hand (gerades Stück oder Bogen): Steinband mit Wehrgang und Zinnen. side: Feindseite relativ zur
 * linken Normale der Linie (+1/−1), 0 = unbekannt (Zinnen beidseits, keine Brüstung).
 */
function rampartHand(c, p, side, seed) {
  const P = rng(seed);
  const H = handLine(pieceLine(p), seed, 5.5);
  const L = H.len.at(-1);
  const half = H.len.map((s) => RT / 2 + (WALLN(s / 55 + H.k, 9.7) - 0.5) * 3);
  bandPath(c, H, (i) => -half[i], (i) => half[i]);
  c.fillStyle = '#a9a88a';
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 1.5 * P.rnd(0.85, 1.2);
  c.lineJoin = 'round';
  c.stroke();
  bandPath(c, H, (i) => -half[i] + 8, (i) => half[i] - 8);
  c.fillStyle = '#9a9a82';
  c.fill();
  // Fugen quer über den Wehrgang
  c.strokeStyle = 'rgba(42,30,16,.4)';
  c.lineWidth = 1;
  c.beginPath();
  for (let s = P.rnd(20, 50); s < L - 10; s += P.rnd(30, 60)) {
    const q = alongLine(H, s);
    const h2 = RT / 2 - 8;
    c.moveTo(q.x + q.n[0] * h2, q.y + q.n[1] * h2);
    c.lineTo(q.x - q.n[0] * h2 + P.rnd(-1, 1), q.y - q.n[1] * h2 + P.rnd(-1, 1));
  }
  c.stroke();
  // Zinnen: ungleich breit, leicht verdreht, hier und da abgebröckelt
  const n = Math.max(1, Math.round((L - 12) / 19));
  for (let i = 0; i <= n; i++) {
    const q = alongLine(H, 6 + ((L - 12) * i) / n + (i && i < n ? P.rnd(-2, 2) : 0));
    for (const sd of [1, -1]) {
      if (side && side !== sd) continue;
      if (P.R() < 0.04) continue;
      const d = sd * (RT / 2 - 3.5 + P.rnd(-0.6, 0.6));
      c.save();
      c.translate(q.x + q.n[0] * d, q.y + q.n[1] * d);
      c.rotate(q.rot + P.rnd(-0.08, 0.08));
      const bw = P.rnd(8.5, 11);
      block(c, P, -bw / 2, -4.5, bw, P.rnd(8, 9.5), P.pick(['#cfcdae', '#c9c7a8', '#d4d2b4']), 1.2, 1.3);
      c.restore();
    }
  }
  if (side) {
    // Brüstung zur Hofseite, Schattenkante zum Wehrgang
    const a = (i) => -side * (half[i] - 1.5);
    const b = (i) => -side * (half[i] - 5.5);
    bandPath(c, H, (i) => Math.min(a(i), b(i)), (i) => Math.max(a(i), b(i)));
    c.fillStyle = '#c4c2a4';
    c.fill();
    c.strokeStyle = 'rgba(42,30,16,.45)';
    c.lineWidth = 1;
    c.beginPath();
    H.pts.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x + H.nrm[i][0] * b(i), y + H.nrm[i][1] * b(i)));
    c.stroke();
  }
}
/** Freistehende Steinmauer von Hand: Blöcke entlang einer leicht gewellten Linie. */
function stoneHand(c, p, seed) {
  const P = rng(seed);
  const H = handLine(pieceLine(p), seed, 3);
  const L = H.len.at(-1);
  c.strokeStyle = '#6e6a55';
  c.lineWidth = WT - 6;
  c.lineJoin = 'round';
  c.beginPath();
  H.pts.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y));
  c.stroke();
  for (let s = 0; s < L; ) {
    let l = P.rnd(12, 30);
    if (L - s - l < 9) l = L - s;
    const q = alongLine(H, s + l / 2);
    c.save();
    c.translate(q.x, q.y);
    c.rotate(q.rot + P.rnd(-0.05, 0.05));
    stoneBlock(c, P, -l / 2, l);
    c.restore();
    s += l;
  }
}
/** Palisade von Hand: Stämme entlang einer gewellten Linie, ungleich dick und nicht ganz in Reihe. */
function palisadeHand(c, p, seed) {
  const P = rng(seed);
  const H = handLine(pieceLine(p), seed, 3);
  const L = H.len.at(-1);
  const n = Math.max(1, Math.round(L / 13));
  const logs = Array.from({ length: n + 1 }, (_, i) => {
    const q = alongLine(H, (L * i) / n);
    const o = P.rnd(-1.8, 1.8);
    return [q.x + q.n[0] * o, q.y + q.n[1] * o, P.rnd(6.3, 8.3)];
  });
  c.fillStyle = INK;
  for (const [x, y, r] of logs) (c.beginPath(), c.arc(x, y, r + 2, 0, 7), c.fill());
  for (const [x, y, r] of logs) {
    c.fillStyle = P.pick(['#7a6242', '#836a48', '#6f5a3c']);
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
    c.fillStyle = '#b89a6a';
    c.beginPath();
    c.arc(x - 0.8, y - 0.8, 1.7, 0, 7);
    c.fill();
  }
}
/** Pfosten bzw. Türme beiderseits eines Tors: in der Burgmauer zwei Tortürme, sonst kräftige Pfosten. */
function gatePosts(o, inner) {
  const at = inner.find((q) => wallDist(q, o.x, o.y) < 8);
  const rampart = at?.kind === 'rampart' && !wallThick(at);
  const off = o.w / 2 + (rampart ? TR - 12 : 0);
  return { rampart, pts: [-1, 1].map((d) => [o.x + Math.cos(o.a) * d * off, o.y + Math.sin(o.a) * d * off]) };
}
/** Runder Holzpfosten, Eckstein oder (an Burgmauern) Mauerturm an Wandenden. */
function post(c, x, y, kind, tr = TR) {
  const P = rng(hashStr(`p${Math.round(x)}|${Math.round(y)}`));
  if (kind === 'rail' || kind === 'railStone') {
    // Pfosten einer Brüstung: kaum breiter als die Leiste
    block(c, P, x - 6.5, y - 6.5, 13, 13, kind === 'rail' ? '#7d613d' : '#b3af96', 2.4, 1.6);
    return;
  }
  if (kind === 'rampart') {
    // von Hand gemauert: etwas unterschiedlich groß und nicht ganz kreisrund
    const k = P.rnd(0, 300);
    const R = tr + P.rnd(-2.5, 1.5);
    const rr = (a, r) => r * (1 + 0.06 * (WALLN(Math.cos(a) * 1.6 + k, Math.sin(a) * 1.6 + k) - 0.5) * 2);
    const round = (r) => {
      c.beginPath();
      for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * 2 * Math.PI;
        c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr(a, r), y + Math.sin(a) * rr(a, r));
      }
      c.closePath();
    };
    c.fillStyle = '#a9a88a';
    round(R);
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 2.5;
    c.lineJoin = 'round';
    c.stroke();
    c.fillStyle = '#9a9a82';
    round(R - 12);
    c.fill();
    c.strokeStyle = 'rgba(42,30,16,.5)';
    c.lineWidth = 1.2;
    c.stroke();
    // Brüstungsschatten an der Lichtseite, damit die Plattform tiefer liegt als der Zinnenkranz
    c.strokeStyle = 'rgba(0,0,0,.16)';
    c.lineWidth = 5;
    c.beginPath();
    c.arc(x, y, R - 15, 3.3, 5.2);
    c.stroke();
    const a0 = P.rnd(0, 0.45);
    const nm = Math.max(14, Math.round((14 * tr) / TR));
    for (let i = 0; i < nm; i++) {
      if (P.R() < 0.04) continue;
      const a = a0 + (i / nm) * 6.283 + P.rnd(-0.05, 0.05);
      c.save();
      c.translate(x + Math.cos(a) * rr(a, R - 5.5), y + Math.sin(a) * rr(a, R - 5.5));
      c.rotate(a + P.rnd(-0.08, 0.08));
      block(c, P, -4.5, -5, P.rnd(8, 10), 10, P.pick(['#cfcdae', '#c9c7a8', '#d4d2b4']), 1.2, 1.3);
      c.restore();
    }
    return;
  }
  if (kind === 'palisade') {
    c.fillStyle = INK;
    c.beginPath();
    c.arc(x, y, 12.5, 0, 7);
    c.fill();
    c.fillStyle = '#6f5a3c';
    c.beginPath();
    c.arc(x, y, 10.5, 0, 7);
    c.fill();
    c.fillStyle = '#b89a6a';
    c.beginPath();
    c.arc(x - 1, y - 1, 2.4, 0, 7);
    c.fill();
    return;
  }
  if (kind === 'wood') {
    c.fillStyle = '#96784c';
    c.beginPath();
    c.ellipse(x, y, 10 + P.rnd(-0.6, 0.6), 10 + P.rnd(-0.6, 0.6), 0, 0, 7);
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 1.7;
    c.stroke();
    c.strokeStyle = 'rgba(70,46,20,.7)';
    c.lineWidth = 1;
    c.beginPath();
    c.arc(x + P.rnd(-0.5, 0.5), y + P.rnd(-0.5, 0.5), 5.5, P.rnd(0, 1), P.rnd(5, 6.2));
    c.stroke();
    c.beginPath();
    c.arc(x, y, 2, 0, 7);
    c.stroke();
  } else {
    block(c, P, x - 12, y - 12, 24, 24, stones[1], 3, 1.7);
    c.strokeStyle = 'rgba(42,30,16,.45)';
    c.lineWidth = 1;
    c.strokeRect(x - 6 + P.rnd(-0.5, 0.5), y - 6 + P.rnd(-0.5, 0.5), 12, 12);
  }
}
/** Tür (Holzblatt in der Wandöffnung) oder Fenster (Holzrahmen, breiter als die Wand, mit Glasstreifen). */
export function drawOpening(c, o) {
  if (o.k === 'door') return drawDoor(c, o);
  if (o.k === 'gate') return drawDoor(c, { ...o, gate: true });
  if (o.k === 'secret') return drawDoor(c, { ...o, secret: true }, { dm: true }); // nur im Kartenbauer zu sehen
  const P = rng(hashStr(`o${o.id}`));
  c.save();
  c.translate(o.x, o.y);
  c.rotate(o.a);
  const w = o.w;
  {
    block(c, P, -w / 2, -10, w, 20, '#896c44', 1.5, 1.7);
    block(c, P, -w / 2 - 2, -12, 8, 24, '#5e452c', 1.2);
    block(c, P, w / 2 - 6, -12, 8, 24, '#5e452c', 1.2);
    c.fillStyle = INK;
    c.fillRect(-w / 2 + 8, -2.6, w - 16, 5.2);
    c.fillStyle = '#8fd6cf';
    c.fillRect(-w / 2 + 9, -1.5, w - 18, 3);
  }
  c.restore();
}

// --- Massives Mauerwerk -----------------------------------------------------------------------------------------------
// Burg- und Turmmauern von oben (massPolys in mb-geom.js): kräftige Tuschekante um das ganze Mauerwerk, darin Lagen aus
// Quadern mit feinen Fugen, an jeder Mauerseite eine Reihe einzeln umrissener Steine wie bei der dünnen Steinwand. Die
// Seiten laufen von Hand leicht gewellt; zum Raum hin nur in den Raum hinein, damit kein Spalt zum Boden bleibt.
const MASS_CORE = '#9d9b80';
const MASS_TONES = ['#a9a78b', '#b2b094', '#a3a185', '#adab8f', '#b6b499'];
/** Zeichenform eines Mauerstücks: dicht abgetastet, Seiten gewellt; liefert { path, faces: [[pts, nrm, room?] …] }. */
function massShape(q, seed) {
  if (q.joint) {
    const path = new Path2D();
    trace(path, q.pts);
    return { path, faces: [] };
  }
  const m = q.line.length;
  // dichter abtasten (gerade Stücke haben nur zwei Punkte)
  const line = [];
  const nrm = [];
  for (let i = 0; i < m - 1; i++) {
    const [x0, y0] = q.line[i];
    const [x1, y1] = q.line[i + 1];
    const k = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8));
    for (let j = 0; j < k; j++) {
      const t = j / k;
      line.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
      const a = q.nrm[i];
      const b = q.nrm[i + 1];
      const nx = a[0] + (b[0] - a[0]) * t;
      const ny = a[1] + (b[1] - a[1]) * t;
      const L = Math.hypot(nx, ny) || 1;
      nrm.push([nx / L, ny / L]);
    }
  }
  line.push(q.line[m - 1]);
  nrm.push(q.nrm[m - 1]);
  const len = [0];
  for (let i = 1; i < line.length; i++) len.push(len[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const L = len.at(-1) || 1;
  const k = (seed % 997) * 0.37;
  const room = q.kind === 'room';
  // die wirklichen Mauerseiten (Gehrung und Laibung genau), dicht abgetastet und von Hand gewellt
  const face = (F, f, other) => {
    const roomSide = room && f === 0;
    const sgn = Math.sign(other - f); // vom Rand ins Mauerwerk (entlang der linken Normale)
    const dense = [F[0]];
    for (let i = 1; i < F.length; i++) {
      const [x0, y0] = F[i - 1];
      const [x1, y1] = F[i];
      const kk = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8));
      for (let j = 1; j <= kk; j++) dense.push([x0 + ((x1 - x0) * j) / kk, y0 + ((y1 - y0) * j) / kk]);
    }
    const fl = [0];
    for (let i = 1; i < dense.length; i++) fl.push(fl[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
    const FL = fl.at(-1) || 1;
    const pts = dense.map((p, i) => {
      if (i === 0 || i === dense.length - 1) return p;
      const a = dense[i - 1];
      const b = dense[i + 1];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nl = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d];
      const env = Math.min(1, fl[i] / 28, (FL - fl[i]) / 28);
      const nz = (WALLN(fl[i] / 90 + k + f * 0.01, 2.3 + f * 0.013) - 0.5) * 2 + 0.45 * (WALLN(fl[i] / 22 + k, 7.7 + f * 0.02) - 0.5) * 2;
      // zum Raum hin nur in den Raum (über den Boden), sonst beidseits
      const o = roomSide ? -sgn * (1.6 + 1.1 * nz) * env : 2.3 * env * nz;
      return [p[0] + nl[0] * o, p[1] + nl[1] * o];
    });
    return pts;
  };
  const hi = face(q.hiF, q.hi, q.lo);
  const lo = face(q.loF, q.lo, q.hi);
  const path = new Path2D();
  trace(path, [...hi, ...[...lo].reverse()]);
  return { path, line, nrm, len, hi, lo, faces: [[hi, q.hi, -1], [lo, q.lo, 1]] };
}
/**
 * Massives Mauerwerk zeichnen. polys: aus massPolys; opts.merlons(q) → Seiten (+1 hi, −1 lo) mit Zinnen (Burgmauer).
 * Zuerst die Tuschekante aller Stücke, dann die Füllung darüber – so bleibt die Kante nur außen um das Ganze stehen.
 */
function drawMasonry(c, polys, opts = {}) {
  if (!polys.length) return;
  const shapes = polys.map((q, i) => ({ q, ...massShape(q, hashStr(`m${i}|${Math.round(q.pts[0][0])}|${Math.round(q.pts[0][1])}`)) }));
  c.save();
  c.lineJoin = 'round';
  c.strokeStyle = INK;
  c.lineWidth = 3.4;
  for (const s of shapes) c.stroke(s.path);
  c.fillStyle = MASS_CORE;
  for (const s of shapes) c.fill(s.path);
  c.restore();
  /** Punkt auf der Bezugslinie eines Stücks bei Bogenlänge d (auch über die Enden hinaus) mit Versatz f. */
  const along = (s, d, f) => {
    const { line, nrm, len } = s;
    let i = 1;
    while (i < len.length - 1 && len[i] < d) i++;
    const t = (d - len[i - 1]) / (len[i] - len[i - 1] || 1);
    const n = nrm[Math.max(0, Math.min(nrm.length - 1, t < 0 ? i - 1 : i))];
    return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t + n[0] * f, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t + n[1] * f];
  };
  const quad = (pts) => {
    c.beginPath();
    pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
    c.closePath();
  };
  for (const s of shapes) {
    if (s.q.joint) continue;
    const { q, len } = s;
    const P = rng(hashStr(`mj${Math.round(q.pts[0][0])}|${Math.round(q.pts[0][1])}|${Math.round(q.a || 0)}`));
    const L = len.at(-1);
    const T = q.hi - q.lo;
    // Lagen im Kern: getönte Quader, feine Fugen (Lagerfugen längs, Stoßfugen versetzt) – über die Enden hinaus, damit
    // die Gehrungsecken mit ausgefüllt sind, aber nur im eigenen Stück
    c.save();
    c.clip(s.path);
    const rows = Math.max(1, Math.round((T - 4) / 15));
    const rh = T / rows;
    for (let r = 0; r < rows; r++) {
      const f0 = q.lo + r * rh;
      const f1 = f0 + rh;
      for (let d = -T - P.rnd(0, 30); d < L + T; ) {
        const l = P.rnd(20, 44);
        const j = () => P.rnd(-1.3, 1.3);
        quad([along(s, d + 1 + j(), f0 + 1 + j()), along(s, d + l - 1 + j(), f0 + 1 + j()), along(s, d + l - 1 + j(), f1 - 1 + j()), along(s, d + 1 + j(), f1 - 1 + j())]);
        c.fillStyle = P.pick(MASS_TONES);
        c.globalAlpha = P.rnd(0.5, 0.95);
        c.fill();
        c.globalAlpha = 1;
        c.strokeStyle = 'rgba(42,30,16,.34)';
        c.lineWidth = 1;
        c.stroke();
        if (P.R() < 0.09) {
          // Riss oder Abplatzung
          const m = along(s, d + l / 2, (f0 + f1) / 2 + P.rnd(-3, 3));
          c.strokeStyle = 'rgba(42,30,16,.45)';
          c.beginPath();
          c.moveTo(...m);
          c.lineTo(m[0] + P.rnd(-6, 6), m[1] + P.rnd(-6, 6));
          c.lineTo(m[0] + P.rnd(-8, 8), m[1] + P.rnd(-8, 8));
          c.stroke();
        }
        d += l;
      }
    }
    // gedeckte Flecken: Moos, Wetter, ausgewaschener Mörtel
    for (let i = 0, n = Math.round((L * T) / 9000); i < n; i++) soft(c, ...along(s, P.rnd(0, L), P.rnd(q.lo, q.hi)), P.rnd(14, 34), P.R() < 0.3 ? '86,98,60' : '60,54,40', P.rnd(0.08, 0.16), 0.3);
    c.restore();
  }
  // Steinreihe an jeder Mauerseite: einzeln umrissene Blöcke (nicht im Inneren anderer Stücke); auf der Feindseite einer
  // Burgmauer stattdessen Zinnen
  const merl = new Map(shapes.map((s) => [s, s.q.joint ? [] : opts.merlons?.(s.q) || []]));
  for (const s of shapes) {
    if (s.q.joint) continue;
    const { q } = s;
    const P = rng(hashStr(`mf${Math.round(q.pts[0][0])}|${Math.round(q.pts[0][1])}|${Math.round(q.a || 0)}`));
    for (const [pts, f] of s.faces) {
      const isHi = f === q.hi;
      const sgn = isHi ? -1 : 1; // vom Rand ins Mauerwerk
      const crenel = merl.get(s).includes(isHi ? 1 : -1);
      const lens = [0];
      for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const L = lens.at(-1);
      for (let d = crenel ? P.rnd(4, 10) : 0; d < L - 4; ) {
        let l = crenel ? P.rnd(14, 17) : P.rnd(14, 32);
        if (!crenel && L - d - l < 9) l = L - d;
        if (crenel && d + l > L - 3) break;
        const mid = d + l / 2;
        let i = 1;
        while (i < lens.length - 1 && lens[i] < mid) i++;
        const t = (mid - lens[i - 1]) / (lens[i] - lens[i - 1] || 1);
        const x = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t;
        const y = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t;
        const rot = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]);
        const nx = -Math.sin(rot) * sgn;
        const ny = Math.cos(rot) * sgn;
        // liegt der Stein im Mauerwerk eines anderen Stücks (Stoß, Kreuzung), entfällt er
        const dep = crenel ? 8 : 7;
        if (!shapes.some((o) => o !== s && inPoly(o.q.pts, x - nx * 3, y - ny * 3))) {
          c.save();
          c.translate(x + nx * dep, y + ny * dep);
          c.rotate(rot + P.rnd(-0.04, 0.04));
          if (crenel) block(c, P, -l / 2, -8, l, 16, P.pick(['#d2d0b2', '#cac8a9', '#d6d4b7']), 1.8, 1.5);
          else block(c, P, -l / 2, -6.5 + P.rnd(-0.6, 0.6), l - P.rnd(0.5, 1.5), 13 - P.rnd(0, 1.5), P.pick(stones), P.rnd(2, 3.2), 1.4);
          c.restore();
        }
        d += crenel ? l + P.rnd(10, 13) : l;
      }
      if (crenel) {
        // Wehrgang hinter den Zinnen etwas tiefer: Schattenkante
        c.save();
        c.clip(s.path);
        c.strokeStyle = 'rgba(0,0,0,.16)';
        c.lineWidth = 5;
        c.beginPath();
        pts.forEach(([x, y], i) => {
          const a = pts[Math.max(0, i - 1)];
          const b = pts[Math.min(pts.length - 1, i + 1)];
          const r = Math.atan2(b[1] - a[1], b[0] - a[0]);
          c[i ? 'lineTo' : 'moveTo'](x - Math.sin(r) * sgn * 19, y + Math.cos(r) * sgn * 19);
        });
        c.stroke();
        c.restore();
      }
    }
  }
}
/** Boden im Durchgang durch massives Mauerwerk: Steinplatten quer, eine Schwelle an der Tür. */
function passageFloor(c, o, d) {
  const P = rng(hashStr(`pf${o.id}`));
  const nx = -Math.sin(o.a);
  const ny = Math.cos(o.a);
  c.save();
  c.translate(o.x, o.y);
  c.rotate(o.a);
  const w = o.w + 10;
  c.fillStyle = '#a7a28a';
  c.fillRect(-w / 2, d.lo - 3, w, d.hi - d.lo + 6);
  // Platten in Reihen quer zum Durchgang
  c.strokeStyle = 'rgba(42,30,16,.35)';
  c.lineWidth = 1;
  for (let y = d.lo; y < d.hi; ) {
    const h = P.rnd(16, 26);
    c.beginPath();
    c.moveTo(-w / 2, y + h);
    c.lineTo(w / 2, y + h + P.rnd(-1, 1));
    for (let x = -w / 2 + P.rnd(10, 30); x < w / 2 - 6; x += P.rnd(22, 40)) (c.moveTo(x, y), c.lineTo(x + P.rnd(-1, 1), Math.min(d.hi, y + h)));
    c.stroke();
    y += h;
  }
  c.restore();
  return [nx, ny];
}
/**
 * Laibung einer Öffnung in massivem Mauerwerk: Tür mit Anschlag und Schwelle; Tor mit Falzen für das Fallgitter an
 * den Enden des Torwegs und Riegellöchern; Fenster als Schießscharte (innen weit, außen ein schmaler Schlitz – ohne
 * bekannte Innenseite doppelt geschrägt).
 */
function drawReveal(c, o, d, inSide) {
  const P = rng(hashStr(`rv${o.id}`));
  c.save();
  c.translate(o.x, o.y);
  c.rotate(o.a);
  const w = o.w;
  const depth = d.hi - d.lo;
  if (o.k === 'door' || o.k === 'secret') {
    // Anschlag: zwei Steine ragen an der Türlinie in den Durchgang, davor die Schwelle
    if (o.k === 'door') {
      block(c, P, -w / 2 - 3, -6, 8, 12, stones[2], 2, 1.3);
      block(c, P, w / 2 - 5, -6, 8, 12, stones[2], 2, 1.3);
      block(c, P, -w / 2 + 4, -4, w - 8, 8, '#b9b59b', 1.6, 1.1);
    }
  } else if (o.k === 'gate') {
    // Fallgitter-Falze nahe der Außen- und (bei tiefem Torweg) der Innenseite, dazu ein dunkler Schlitz im Boden
    const at = depth > 120 ? [d.lo + 22, d.hi - 22] : [(d.lo + d.hi) / 2 + (inSide ? -inSide * depth * 0.25 : 0)];
    for (const y of at) {
      c.fillStyle = '#2b2520';
      c.strokeStyle = INK;
      c.lineWidth = 1.2;
      for (const sx of [-1, 1]) {
        c.beginPath();
        c.rect(sx * w / 2 - (sx > 0 ? 0 : 7), y - 4, 7, 8);
        c.fill();
        c.stroke();
      }
      c.setLineDash([4, 5]);
      c.strokeStyle = 'rgba(30,22,14,.55)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-w / 2 + 3, y);
      c.lineTo(w / 2 - 3, y);
      c.stroke();
      c.setLineDash([]);
    }
    // Riegellöcher in der Laibung
    for (const sx of [-1, 1]) {
      c.fillStyle = '#2b2520';
      c.fillRect(sx * w / 2 - (sx > 0 ? 0 : 4), -9, 4, 5);
    }
  } else if (o.k === 'window') {
    // Schießscharte: Nische mit schrägen Wangen, Schlitz zur Außenseite
    const wide = Math.min(w, 60) * 0.9;
    const slit = 3.6;
    const fill = (pts) => {
      c.beginPath();
      pts.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y));
      c.closePath();
      c.fillStyle = '#8e8a72';
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = 1.5;
      c.lineJoin = 'round';
      c.stroke();
    };
    if (inSide) {
      // innen (inSide = Seite der Normale, auf der der Raum liegt) weit, außen schmal
      const yi = inSide > 0 ? d.hi + 1.5 : d.lo - 1.5;
      const yo = inSide > 0 ? d.lo + 5 : d.hi - 5;
      fill([[-wide / 2, yi], [wide / 2, yi], [slit, yo], [-slit, yo]]);
      c.fillStyle = '#1e1a16';
      c.fillRect(-slit / 2 - 0.3, Math.min(yo, inSide > 0 ? d.lo - 1 : d.hi + 1), slit + 0.6, Math.abs(yo - (inSide > 0 ? d.lo - 1 : d.hi + 1)));
    } else {
      const ym = (d.lo + d.hi) / 2;
      fill([[-wide / 2, d.lo - 1.5], [wide / 2, d.lo - 1.5], [slit, ym], [-slit, ym]]);
      fill([[-wide / 2, d.hi + 1.5], [wide / 2, d.hi + 1.5], [slit, ym], [-slit, ym]]);
      c.fillStyle = '#1e1a16';
      c.fillRect(-slit / 2, ym - 3, slit, 6);
    }
  }
  c.restore();
}

// --- Schiffsrumpf, Reling und Brüstung --------------------------------------------------------------------------------
// Ein Rumpf von oben: außen ein schmales Band der Bordwand (Barkholz), darin das Deck mit Planken längs zum Kiel und
// dunklen, gepichten Nähten; an der Kante die Reling (helle Deckleiste mit Tuschelinie) oder – unter Deck – die dicke
// Bordwand mit den Spanten innen. Brüstungen (Wandart rail) sind dieselbe Leiste, auf Stein als Steinbrüstung.
const DECK = { wood: [126, 101, 66], woodDark: [100, 82, 58], woodLight: [150, 124, 86] };
const HULL_BAND = 10; // sichtbare Breite der Bordwand außen am offenen Deck
/** Deckplanken im örtlichen Rahmen (u längs, v quer): lange Planken, gestaffelte Stöße, dunkle Nähte, Holznägel. */
function deckPlanks(c, P, x, y, w, h, base, below) {
  c.fillStyle = css(base);
  c.fillRect(x, y, w, h);
  for (let py = y; py < y + h; ) {
    const ph = P.rnd(10, 12);
    for (let px = x - P.rnd(0, 400); px < x + w; ) {
      const len = P.rnd(260, 560);
      const t = P.rnd(-1, 1);
      c.fillStyle = t > 0 ? `rgba(255,228,175,${t * 0.08})` : `rgba(20,10,0,${-t * 0.09})`;
      c.fillRect(px, py, len, ph);
      // Stoß mit zwei Holznägeln
      c.fillStyle = 'rgba(35,22,8,.5)';
      c.fillRect(px + len - 1, py, 1.2, ph);
      c.fillStyle = 'rgba(35,22,8,.35)';
      c.fillRect(px + len - 5, py + ph * 0.3 - 0.8, 1.6, 1.6);
      c.fillRect(px + len - 5, py + ph * 0.7 - 0.8, 1.6, 1.6);
      px += len;
    }
    c.fillStyle = `rgba(28,18,6,${P.rnd(0.32, 0.45)})`;
    c.fillRect(x, py, w, 1.2);
    py += ph;
  }
  for (let i = 0; i < (w * h) / 50000; i++) soft(c, x + P.rnd(0, w), y + P.rnd(0, h), P.rnd(30, 80), '30,16,4', P.rnd(0.04, 0.09) * (below ? 1.6 : 1), 0.4);
}
/** Deck eines Rumpfs auf die Bodenebene: Bordwand außen (offene Decks), Planken längs, Schandeck an der Kante. */
function hullDeck(c, r, B) {
  const g = hullGeom(r);
  if (g.poly.length < 3) return;
  const path = new Path2D();
  trace(path, g.poly);
  const open = r.wall !== 'hull';
  const P = rng(hashStr(`deck${r.id}`));
  c.save();
  c.lineJoin = 'round';
  if (open) {
    // Bordwand von oben: Tuschekante, Band, eine Plankennaht, dunkles Barkholz am Deck
    c.strokeStyle = INK;
    c.lineWidth = 2 * HULL_BAND + 3;
    c.stroke(path);
    c.strokeStyle = '#6b5336';
    c.lineWidth = 2 * HULL_BAND;
    c.stroke(path);
    c.strokeStyle = 'rgba(25,15,5,.45)';
    c.lineWidth = 2 * (HULL_BAND - 4) + 1.2;
    c.stroke(path);
    c.strokeStyle = '#5f4930';
    c.lineWidth = 2 * (HULL_BAND - 4) - 1.2;
    c.stroke(path);
  }
  c.clip(path);
  c.save();
  c.transform(-g.fwd[0], -g.fwd[1], g.stb[0], g.stb[1], r.x, r.y);
  const base = DECK[r.floor] || (r.floor === 'stone' || r.floor === 'cobble' ? [150, 146, 120] : r.floor === 'earth' ? hx(B.dirt) : DECK.wood);
  deckPlanks(c, P, g.ua - 12, -g.B / 2 - 12, g.ub - g.ua + 24, g.B + 24, open ? base : base.map((v) => v * 0.9), !open);
  c.restore();
  // Schandeck: eine Planke folgt der Kante (deckt die Enden der Längsplanken ab)
  c.strokeStyle = 'rgba(28,18,6,.5)';
  c.lineWidth = 2 * 9 + 1.4;
  c.stroke(path);
  c.strokeStyle = css(base.map((v) => Math.min(255, v * 1.06)));
  c.lineWidth = 2 * 9 - 1.4;
  c.stroke(path);
  if (!open) {
    // unter Deck: zur Bordwand hin dunkler
    for (const [lw, al] of [[60, 0.05], [40, 0.06], [24, 0.08]]) {
      c.strokeStyle = `rgba(20,12,4,${al})`;
      c.lineWidth = lw;
      c.stroke(path);
    }
  }
  c.restore();
}
/** Linienzug als Pfad. */
function linePath(pts) {
  const p = new Path2D();
  trace(p, pts, false);
  return p;
}
/** Reling bzw. Brüstung entlang eines Linienzugs: Tuschekante, Deckleiste, Glanzlinie; mat 'stone' = Steinbrüstung. */
function railLine(c, pts, mat = 'wood', seed = 1) {
  if (pts.length < 2) return;
  const path = linePath(pts);
  c.save();
  c.lineJoin = c.lineCap = 'round';
  if (mat === 'stone') {
    c.strokeStyle = INK;
    c.lineWidth = 12;
    c.stroke(path);
    c.strokeStyle = '#bdb9a0';
    c.lineWidth = 9;
    c.stroke(path);
    // Fugen quer über die Abdeckplatten
    const P = rng(seed);
    c.strokeStyle = 'rgba(42,30,16,.55)';
    c.lineWidth = 1;
    c.beginPath();
    let carry = P.rnd(4, 16);
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1];
      const L = Math.hypot(pts[i][0] - x0, pts[i][1] - y0);
      if (L < 0.01) continue;
      const ux = (pts[i][0] - x0) / L;
      const uy = (pts[i][1] - y0) / L;
      for (; carry < L; carry += P.rnd(14, 22)) {
        const x = x0 + ux * carry;
        const y = y0 + uy * carry;
        c.moveTo(x - uy * 4.5, y + ux * 4.5);
        c.lineTo(x + uy * 4.5, y - ux * 4.5);
      }
      carry -= L;
    }
    c.stroke();
  } else {
    c.strokeStyle = INK;
    c.lineWidth = 9.5;
    c.stroke(path);
    c.strokeStyle = '#8c6d45';
    c.lineWidth = 6.5;
    c.stroke(path);
    c.strokeStyle = 'rgba(232,206,150,.55)';
    c.lineWidth = 1.6;
    c.stroke(path);
  }
  c.restore();
}
/**
 * Zinnen auf einer Steinbrüstung (Wehrgang, Turmplattform): ungleich breite Mauerzähne im Wechsel mit Scharten, auf
 * der Seite side (+1 links der Laufrichtung, −1 rechts) – dort ist der Feind.
 */
function crenels(c, pts, side, seed = 1) {
  if (pts.length < 2) return;
  const P = rng(seed);
  // Brüstung als kräftiges Steinband knapp innerhalb der Kante, zum Wehrgang hin eine Schattenkante
  const off = (d) =>
    pts.map(([x, y], i) => {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [x - ((b[1] - a[1]) / L) * d * side, y + ((b[0] - a[0]) / L) * d * side];
    });
  c.save();
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const band = linePath(off(-5));
  c.strokeStyle = INK;
  c.lineWidth = 19;
  c.stroke(band);
  c.strokeStyle = '#8e8b73';
  c.lineWidth = 15.5;
  c.stroke(band);
  c.strokeStyle = 'rgba(0,0,0,.22)';
  c.lineWidth = 5;
  c.stroke(linePath(off(-16)));
  // Zinnen: helle Mauerzähne, dazwischen die dunklen Scharten (der Blick hinab)
  let carry = P.rnd(3, 12);
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const L = Math.hypot(pts[i][0] - x0, pts[i][1] - y0);
    if (L < 0.01) continue;
    const ux = (pts[i][0] - x0) / L;
    const uy = (pts[i][1] - y0) / L;
    const nx = -uy * side;
    const ny = ux * side;
    for (; carry < L; carry += P.rnd(26, 31)) {
      const ml = Math.min(P.rnd(15, 18), L - carry + 6);
      if (ml < 6) break;
      c.save();
      c.translate(x0 + ux * (carry + ml / 2) - nx * 4.5, y0 + uy * (carry + ml / 2) - ny * 4.5);
      c.rotate(Math.atan2(uy, ux) + P.rnd(-0.05, 0.05));
      block(c, P, -ml / 2, -8.5, ml, 17, P.pick(['#dcdabd', '#d3d1b3', '#e0dec2']), 1.8, 1.6);
      // Lichtkante oben links
      c.strokeStyle = 'rgba(255,255,240,.5)';
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(-ml / 2 + 2.5, -6);
      c.lineTo(ml / 2 - 2.5, -6);
      c.stroke();
      c.restore();
      // Scharte danach: dunkle Lücke im äußeren Teil der Brüstung
      const g = carry + ml + 1.5;
      if (g + 8 < L) {
        c.save();
        c.translate(x0 + ux * (g + 4.5) - nx * 0.5, y0 + uy * (g + 4.5) - ny * 0.5);
        c.rotate(Math.atan2(uy, ux));
        c.fillStyle = '#2f2b25';
        c.fillRect(-4, -4.5, 8, 9);
        c.restore();
      }
    }
    carry -= L;
  }
  c.restore();
}
/** Bordwand unter Deck: dicke Planken mit Nähten, innen die Spanten in regelmäßigem Abstand. */
function hullWallLine(c, r, pts, seed) {
  if (pts.length < 2) return;
  const path = linePath(pts);
  c.save();
  c.lineJoin = 'round';
  c.lineCap = 'butt';
  c.strokeStyle = INK;
  c.lineWidth = 17;
  c.stroke(path);
  c.strokeStyle = '#5c4730';
  c.lineWidth = 14;
  c.stroke(path);
  c.strokeStyle = 'rgba(25,15,5,.55)';
  c.lineWidth = 6;
  c.stroke(path);
  c.strokeStyle = '#6a5338';
  c.lineWidth = 4.2;
  c.stroke(path);
  // Spanten: kurze Hölzer quer zur Wand auf der Innenseite
  const P = rng(seed);
  let carry = P.rnd(8, 30);
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const L = Math.hypot(pts[i][0] - x0, pts[i][1] - y0);
    if (L < 0.01) continue;
    const ux = (pts[i][0] - x0) / L;
    const uy = (pts[i][1] - y0) / L;
    for (; carry < L; carry += 35) {
      const x = x0 + ux * carry;
      const y = y0 + uy * carry;
      const side = inRoom(r, x - uy * 14, y + ux * 14) ? 1 : -1;
      c.save();
      c.translate(x - uy * side * 11, y + ux * side * 11);
      c.rotate(Math.atan2(uy, ux));
      block(c, P, -2.6, -4.5, 5.2, 9, '#4f3d28', 1, 1.1);
      c.restore();
    }
    carry -= L;
  }
  c.restore();
}
/** Stückpforte in der Bordwand: dunkle Öffnung, außen die hochgeklappte Pfortklappe. */
function drawPort(c, o, outSide) {
  const P = rng(hashStr(`port${o.id}`));
  c.save();
  c.translate(o.x, o.y);
  c.rotate(o.a);
  if (outSide < 0) c.scale(1, -1);
  const w = Math.min(o.w, 46);
  block(c, P, -w / 2, -9, w, 18, '#2a2119', 1.4, 1.5);
  block(c, P, -w / 2 - 2, 10, w + 4, 6, '#6b5336', 1.2, 1.4);
  c.restore();
}

// --- Himmel unter dem Luftschiff --------------------------------------------------------------------------------------
/**
 * Boden der Umgebung „Himmel“: tief unten eine dunstige Landschaft aus Feldern, Wäldern und einem Fluss, darüber
 * Wolkenbänke mit heller Oberseite (Licht von links oben) und ihr Schatten auf dem Land.
 */
function drawSky(c, W, H, B, seed) {
  const k = 4;
  const gw = Math.ceil(W / k);
  const gh = Math.ceil(H / k);
  const cv = canvas(gw, gh);
  const m = cv.getContext('2d');
  const img = m.createImageData(gw, gh);
  const d = img.data;
  const N = valueNoise((seed | 0) + 101);
  const N2 = valueNoise((seed | 0) + 202);
  const R = mulberryLike((seed | 0) + 7);
  const land = B.land.map(hx);
  const haze = hx(B.haze);
  const cloud = hx(B.cloud);
  const cshade = hx(B.cloudShade);
  const forest = hx(B.forest);
  const river = hx(B.river);
  // Felder: Zellen eines verzerrten Rasters (rund 150 px), je Zelle eine Frucht
  const CS = 150;
  const cols = Math.ceil(W / CS) + 3;
  const rows = Math.ceil(H / CS) + 3;
  const pts = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) pts.push([(i - 1 + 0.15 + R() * 0.7) * CS, (j - 1 + 0.15 + R() * 0.7) * CS, Math.floor(R() * land.length), R()]);
  const cloudAt = (x, y) => {
    const v = (N(x / 760, y / 760) * 2 + N(x / 300 + 9.1, y / 300 + 3.7) + N2(x / 120, y / 120) * 0.45) / 3.45;
    const t = (v - 0.47) / 0.17;
    return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
  };
  const o = [0, 0, 0];
  for (let y = 0, i = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++, i += 4) {
      const wx = x * k;
      const wy = y * k;
      // nächste und zweitnächste Feldmitte (für Hecken an den Grenzen)
      const ci = Math.floor(wx / CS) + 1;
      const cj = Math.floor(wy / CS) + 1;
      let b1 = Infinity;
      let b2 = Infinity;
      let f = null;
      for (let jj = cj - 1; jj <= cj + 1; jj++) {
        for (let ii = ci - 1; ii <= ci + 1; ii++) {
          if (ii < 0 || jj < 0 || ii >= cols || jj >= rows) continue;
          const p = pts[jj * cols + ii];
          const dd = (p[0] - wx) ** 2 + (p[1] - wy) ** 2;
          if (dd < b1) (b2 = b1), (b1 = dd), (f = p);
          else if (dd < b2) b2 = dd;
        }
      }
      const base = land[f[2]];
      const tone = 0.92 + N2(wx / 60, wy / 60) * 0.16;
      o[0] = base[0] * tone;
      o[1] = base[1] * tone;
      o[2] = base[2] * tone;
      // Furchen in Richtung der Zelle
      const fa = f[3] * 3.14;
      if (((wx * Math.cos(fa) + wy * Math.sin(fa)) / 7) % 2 < 0.7) mix3(o, [o[0] * 0.9, o[1] * 0.9, o[2] * 0.9], 0.6, o);
      // Hecken und Wege an den Feldgrenzen
      if (Math.sqrt(b2) - Math.sqrt(b1) < 6) mix3(o, forest, 0.55, o);
      // Wälder
      const wv = N(wx / 340 + 40, wy / 340 + 12);
      if (wv > 0.6) mix3(o, forest, Math.min(1, (wv - 0.6) * 8) * (0.75 + N2(wx / 25, wy / 25) * 0.25), o);
      // Fluss: schmales Band entlang einer Höhenlinie
      const rv = Math.abs(N(wx / 900 + 70, wy / 900 + 5) - 0.5);
      if (rv < 0.012) mix3(o, river, Math.min(1, (0.012 - rv) * 160), o);
      // Wolkenschatten auf dem Land, dann Dunst
      const sh = cloudAt(wx - 220, wy - 290);
      mix3(o, [o[0] * 0.62, o[1] * 0.66, o[2] * 0.74], sh * 0.8, o);
      mix3(o, haze, 0.42, o);
      // Wolken: Dichte mit heller Oberseite und bläulicher Unterseite
      const cd = cloudAt(wx, wy);
      if (cd > 0) {
        const lit = cloudAt(wx - 24, wy - 32);
        const t = Math.max(0, Math.min(1, 0.55 + (cd - lit) * 2.2));
        const cc = [cshade[0] + (cloud[0] - cshade[0]) * (1 - t), cshade[1] + (cloud[1] - cshade[1]) * (1 - t), cshade[2] + (cloud[2] - cshade[2]) * (1 - t)];
        mix3(o, cc, Math.min(1, cd * 1.15), o);
      }
      d[i] = o[0];
      d[i + 1] = o[1];
      d[i + 2] = o[2];
      d[i + 3] = 255;
    }
  }
  m.putImageData(img, 0, 0);
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';
  c.drawImage(cv, 0, 0, gw * k, gh * k);
  cv.width = cv.height = 0;
}
/** Einfache Zufallsquelle mit Startwert (wie mulberry in mb-geom.js). */
function mulberryLike(seed) {
  return rng(seed).R;
}

// --- Szene → Bild ------------------------------------------------------------------------------------------------------
export const sceneSize = (scene) => ({ W: scene.cols * CELL, H: scene.rows * CELL });

/**
 * Belebte Teile aus Asset-Packs (animation in pack.json) für map.anim.pieces: je Teil Lage, Größe, Drehung, Spiegelung,
 * Bild und Effekt – mapanim.js legt daraus Elemente über die Karte (das Kartenbild enthält das Teil unbewegt).
 * fx: sway | glow | spin | bob | smoke | img (eigene Animation: animiertes WebP/PNG). Höchstens 300 Teile.
 */
export function packAnim(scene, B) {
  const out = [];
  for (const o of scene.objects || []) {
    const def = CATALOG[o.t];
    const a = def?.anim;
    if (!a || def.missing || out.length >= 300) continue;
    const sp = sprite(o, B, 1);
    if (!sp) continue;
    const rot = Math.round(o.rot || 0);
    const p = { x: Math.round(o.x), y: Math.round(o.y), w: Math.round(sp.w), h: Math.round(sp.h), r: rot, fx: a.image ? 'img' : a.effect, src: a.src || def.imgs[packVariant(def, o.v)] };
    if (o.flip) p.f = 1;
    if (a.speed && a.speed !== 1) p.sp = a.speed;
    if (p.fx === 'glow' || p.fx === 'smoke') {
      // Punkt im Teil (at, sonst Lichtpunkt bzw. Mitte), mitgedreht und mitgespiegelt
      const [ax0, ay] = a.at || def.lightAt || [0, 0];
      const k = o.s || 1;
      const ax = (o.flip ? -ax0 : ax0) * k;
      const ra = (rot * Math.PI) / 180;
      p.at = [Math.round(o.x + ax * Math.cos(ra) - ay * k * Math.sin(ra)), Math.round(o.y + ax * Math.sin(ra) + ay * k * Math.cos(ra))];
      const l = typeof def.light === 'function' ? def.light(o.v || 0) : def.light;
      if (p.fx === 'glow') {
        p.c = a.color || l?.color || '#ffd27a';
        p.rad = Math.round(Math.max(sp.w, sp.h) * 0.75);
      } else if (a.color) p.c = a.color;
    }
    out.push(p);
  }
  return out;
}

export class SceneRenderer {
  constructor() {
    this.out = canvas(1, 1);
    this.sh = canvas(1, 1);
    this.terrain = null;
    this.build = null;
    this.keys = {};
    this.onLoad = null; // wird gerufen, wenn nachgeladene Bilder fertig sind
    this.loading = new Set();
  }

  /** Gelände neu malen, falls sich daran etwas geändert hat. */
  renderTerrain(scene) {
    // Regionalkarte: eigener Malweg (gen/region-paint.js) – Papier, Farbzonen, Küsten mit Wasserlinien, Flüsse, Straßen
    if (scene.scale === 'region') {
      const rk = regionKey(scene);
      if (this.keys.terrain === rk) return;
      this.keys.terrain = rk;
      this.terrain = paintRegion(scene, { canvas, shapeField, gloomMask, biomeOf });
      return;
    }
    const key = JSON.stringify([scene.cols, scene.rows, scene.biome, scene.seed, scene.scale, scene.water, scene.paths, scene.roads, scene.dirt, scene.grounds, scene.high, scene.cave, scene.fields, (scene.fills || []).filter((f) => f.kind === 'houses').map((f) => f.shape)]);
    if (this.keys.terrain === key) return;
    this.keys.terrain = key;
    const { W, H } = sceneSize(scene);
    const B = biomeOf(scene);
    const P = rng((scene.seed | 0) + 11);
    tiles();
    // Die Wiese selbst hängt nur von Größe, Stil und Startwert ab
    const gkey = JSON.stringify([W, H, scene.biome, scene.seed]);
    if (this.keys.grass !== gkey) {
      this.keys.grass = gkey;
      this.grass = canvas(W, H);
      drawGround(this.grass.getContext('2d'), W, H, B, rng((scene.seed | 0) + 5), scene.seed | 0);
    }
    const ground = canvas(W, H);
    const c = ground.getContext('2d');
    c.drawImage(this.grass, 0, 0);
    const shadow = canvas(W, H);
    const cf = shapeField(scene.cave || [], W, H);
    let caveLoops = contours(cf);
    if (caveLoops.length) caveLoops = drawCave(c, W, H, B, P, cf, caveLoops, shadow);
    drawGrounds(c, W, H, B, rng((scene.seed | 0) + 21), scene.grounds || []);
    drawYards(c, W, H, B, (scene.fills || []).filter((f) => f.kind === 'houses').map((f) => f.shape));
    drawFields(c, W, H, B, scene.fields || [], scene.scale === 'overview');
    drawDirt(c, W, H, B, scene.dirt || []);
    drawPaths(c, W, H, B, P, scene.paths || [], scene.scale === 'overview');
    const rf = shapeField(scene.roads || [], W, H);
    drawRoads(c, W, H, B, P, scene.roads || [], rf);
    const wf = shapeField(scene.water || [], W, H);
    const loops = contours(wf);
    drawShore(c, B, P, loops);
    const water = drawWaterBase(W, H, B, P, wf);
    const levels = [];
    const rims = [];
    const ways = [...(scene.paths || []), ...(scene.roads || [])];
    const pf = shapeField(scene.paths || [], W, H, 0);
    let keep = null;
    let topSrc = null; // Oberseite der Terrassen unter der Erde (siehe unten)
    for (const lvl of [1, 2, 3]) {
      const shapes = (scene.high || []).filter((s) => (s.lvl || 1) === lvl);
      if (!shapes.length) continue;
      const f = shapeField(shapes, W, H);
      const rim = contours(f);
      if (rim.length) {
        // Rampe: wo ein Weg oder eine Straße die Felskante quert, ist die Kante auf Wegbreite ausgespart und läuft
        // beiderseits weich aus. Dazu den Boden dort vor dem Malen der Felsstufe merken und danach zurücklegen.
        // Ausgespart wird nur um Kantenstücke, die selbst auf einem Weg liegen – eine Straße am Fuß des Hügels
        // behält Felswand und Schlagschatten.
        let notch = false;
        if (ways.length) {
          const spokes = [];
          const edge = new Path2D();
          for (const L of rim) {
            let run = false;
            L.pts.forEach((pt, i) => {
              const on = fieldAt(rf, pt[0], pt[1]) > 0.3 || fieldAt(pf, pt[0], pt[1]) > 0.3;
              if (on) {
                // läuft der Weg an der Kante entlang, fällt dort das ganze Felsband weg – sonst blieben Reste stehen
                spokes.push({ pts: [pt, [pt[0] + L.nrm[i][0] * RAMP, pt[1] + L.nrm[i][1] * RAMP]], r: 6 });
                if (run) edge.lineTo(pt[0], pt[1]);
                else (edge.moveTo(pt[0], pt[1]), edge.lineTo(pt[0] + 0.1, pt[1]));
              }
              run = on;
            });
          }
          if (spokes.length) {
            notch = true;
            keep ||= canvas(W, H);
            const q = keep.getContext('2d');
            q.globalCompositeOperation = 'source-over';
            q.clearRect(0, 0, W, H);
            blurShapes(q, [...ways, ...spokes], 16, 12);
            q.globalCompositeOperation = 'destination-in';
            q.strokeStyle = '#fff';
            q.lineJoin = q.lineCap = 'round';
            q.lineWidth = 2 * RAMP;
            q.stroke(edge);
            q.globalCompositeOperation = 'source-in';
            q.drawImage(ground, 0, 0);
          }
        }
        // Oberseite: draußen wächst Gras darüber; in Höhle und Dungeon ist sie Höhlenboden (das bisher gemalte Bild),
        // sonst sähe eine Terrasse wie ein Krater aus dunklem Fels aus
        if (B.solid && !topSrc) {
          topSrc = canvas(W, H);
          topSrc.getContext('2d').drawImage(ground, 0, 0);
        }
        drawPlateau(c, W, H, B, P, f, rim, B.solid ? topSrc : this.grass, shadow);
        if (notch) {
          c.drawImage(keep, 0, 0);
          // auch der Schlagschatten der Kante fehlt auf der Rampe
          const sh = shadow.getContext('2d');
          sh.save();
          sh.globalCompositeOperation = 'destination-out';
          sh.drawImage(keep, 0, 0);
          sh.restore();
        }
      }
      levels.push(f);
      rims.push(rim);
    }
    // große Hilfsflächen gleich wieder freigeben
    if (topSrc) topSrc.width = topSrc.height = 0;
    if (keep) keep.width = keep.height = 0;
    if (levels.length && ((scene.dirt || []).length || ways.length || (scene.fields || []).length || (scene.grounds || []).length)) {
      // Zufahrt und Burghof liegen auf dem Hügel: dort noch einmal malen, beschnitten auf die Hochfläche
      const top = canvas(W, H);
      const t = top.getContext('2d');
      // Bodenzonen (Geröll, Schnee, Schlamm …) auch auf der Hochfläche – sonst bliebe sie reines Gras. Unter der
      // Erde trägt die Oberseite schon das fertige Bodenbild (topSrc) – dort nicht doppelt malen
      if (!B.solid) {
        drawGrounds(t, W, H, B, rng((scene.seed | 0) + 21), scene.grounds || []);
        drawFields(t, W, H, B, scene.fields || [], scene.scale === 'overview');
        drawDirt(t, W, H, B, scene.dirt || []);
        drawPaths(t, W, H, B, rng((scene.seed | 0) + 12), scene.paths || [], scene.scale === 'overview');
        drawRoads(t, W, H, B, rng((scene.seed | 0) + 13), scene.roads || [], rf);
      }
      t.globalCompositeOperation = 'destination-in';
      // Maske: alle Stufen zusammen (eine obere Stufe kann über die untere hinausragen)
      const mk = canvas(W, H);
      const m = mk.getContext('2d');
      for (const rim of rims) {
        const one = new Path2D();
        for (const L of rim) trace(one, L.pts);
        m.fill(one, 'evenodd');
      }
      t.drawImage(mk, 0, 0);
      c.drawImage(top, 0, 0);
      // große Hilfsflächen gleich wieder freigeben
      mk.width = mk.height = top.width = top.height = 0;
      // Rampe: an jeder Stelle, an der ein Weg die Kante quert, ein paar Stufen quer zum Weg (dunkle Linie, darunter
      // eine helle Trittkante) und beiderseits ein schmaler Böschungsschatten – daran liest man das Gefälle
      const PR = rng((scene.seed | 0) + 14);
      const steps = (base, x, y, dx, dy, r) => {
        const col = hx(base);
        const nx = -dy;
        const ny = dx;
        c.save();
        c.lineCap = 'round';
        c.strokeStyle = 'rgba(30,24,12,.17)';
        c.lineWidth = 7;
        c.beginPath();
        for (const sd of [-1, 1]) {
          c.moveTo(x + nx * sd * (r - 1) - dx * 34, y + ny * sd * (r - 1) - dy * 34);
          c.lineTo(x + nx * sd * (r - 1) + dx * 34, y + ny * sd * (r - 1) + dy * 34);
        }
        c.stroke();
        const half = Math.max(8, r - 7);
        for (let k = -2; k <= 2; k++) {
          const px = x + dx * k * 11 + PR.rnd(-1, 1);
          const py = y + dy * k * 11 + PR.rnd(-1, 1);
          const h0 = half * PR.rnd(0.86, 1);
          const h1 = half * PR.rnd(0.86, 1);
          // helle Trittkante talwärts, direkt unter der dunklen Stufenlinie
          c.strokeStyle = `rgba(${col.map((v) => Math.min(255, Math.round(v * 1.13))).join(',')},.55)`;
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(px - nx * h0 - dx * 1.8, py - ny * h0 - dy * 1.8);
          c.lineTo(px + nx * h1 - dx * 1.8, py + ny * h1 - dy * 1.8);
          c.stroke();
          c.strokeStyle = `rgba(${col.map((v) => Math.round(v * 0.76)).join(',')},.62)`;
          c.lineWidth = 1.5;
          c.beginPath();
          c.moveTo(px - nx * h0, py - ny * h0);
          c.lineTo(px + nx * h1, py + ny * h1);
          c.stroke();
        }
        c.restore();
      };
      for (const [list, base] of [[scene.paths || [], B.path], [scene.roads || [], B.road || '#b9ae90']]) {
        for (const st of list) {
          if (!st.pts || st.pts.length < 2) continue;
          for (const f of levels) {
            let last = null; // letzte Querung dieses Wegs an dieser Stufe
            let was = fieldAt(f, st.pts[0][0], st.pts[0][1]) >= 0.5;
            for (let i = 1; i < st.pts.length; i++) {
              const [x0, y0] = st.pts[i - 1];
              const L = Math.hypot(st.pts[i][0] - x0, st.pts[i][1] - y0);
              if (!L) continue;
              const dx = (st.pts[i][0] - x0) / L;
              const dy = (st.pts[i][1] - y0) / L;
              for (let d = Math.min(8, L); d <= L; d += 8) {
                const x = x0 + dx * d;
                const y = y0 + dy * d;
                const is = fieldAt(f, x, y) >= 0.5;
                if (is === was) continue;
                was = is;
                // ein Weg, der an der Kante entlangläuft, quert sie dauernd – dort nur einmal Stufen
                if (last && Math.hypot(x - last[0], y - last[1]) < 150) continue;
                last = [x, y];
                // Stufen bergauf ausrichten: die Trittkante liegt talwärts
                steps(base, x - dx * 4, y - dy * 4, is ? dx : -dx, is ? dy : -dy, st.r);
              }
            }
          }
        }
      }
    }
    if (keep) keep.width = keep.height = 0;
    this.terrain = { ground, water, shadow, wf, loops, levels, cf, caveLoops, rf, pf, gloom: gloomMask(scene.grounds || [], W, H) };
  }

  isWater(x, y) {
    return fieldAt(this.terrain.wf, x, y) >= 0.5;
  }
  /** Liegt die Stelle auf Höhlenboden? */
  isCave(x, y) {
    return fieldAt(this.terrain.cf, x, y) >= 0.5;
  }
  levelAt(x, y) {
    let l = 0;
    this.terrain.levels.forEach((f, i) => {
      if (fieldAt(f, x, y) >= 0.5) l = i + 1;
    });
    return l;
  }
  /** Darf hier ein Baum/Busch/Fels stehen? (Wasser, Gebäude, Wege und Felskanten bleiben frei.) */
  blocked(scene, x, y, r, t, foot) {
    const { W, H } = sceneSize(scene);
    if (x < -r || y < -r || x > W + r || y > H + r) return true;
    const lvl = this.levelAt(x, y);
    const k = t === 'rock' ? 0.5 : 1;
    const solid = biomeOf(scene).solid;
    // Häuser prüfen ihre Grundfläche (foot) und dürfen bis an den Straßenrand; alles andere einen Kreis um die Mitte
    const road = foot ? 0.55 : 0.4;
    const wallBoxes = this.wallBoxes(scene);
    const fieldBoxes = this.fieldBoxes(scene);
    for (let i = 0; i < 9; i++) {
      const px = foot ? foot[i][0] : i ? x + Math.cos(i * 0.785) * r * k : x;
      const py = foot ? foot[i][1] : i ? y + Math.sin(i * 0.785) * r * k : y;
      // Seerosen nur aufs Wasser, Schilf darf ins Flachwasser, Felsen ragen heraus – alles andere bleibt an Land
      if (t === 'lilypads') {
        if (!this.isWater(px, py)) return true;
        continue;
      }
      if (this.isWater(px, py) && t !== 'rock' && t !== 'reeds') return true;
      // In Dungeon und Höhle ist nur der Höhlenboden frei – der Rest ist massiver Fels
      if (solid && fieldAt(this.terrain.cf, px, py) < 0.5) return true;
      if (fieldAt(this.terrain.pf, px, py) > 0.3 || fieldAt(this.terrain.rf, px, py) > road) return true;
      if (this.levelAt(px, py) !== lvl) return true;
      if ((scene.rooms || []).some((rm) => inRoom(rm, px, py, -(roomThick(rm) || WT)))) return true;
      // Äcker bleiben frei (keine Bäume, Felsen oder Häuser mitten im Feld)
      for (const [fd, x0, y0, x1, y1] of fieldBoxes) if (px >= x0 && px <= x1 && py >= y0 && py <= y1 && inPoly(fd.pts, px, py)) return true;
      // Mauern, Palisaden und ihre Türme bleiben frei (Häuser mit etwas mehr Abstand); grob vorab über den Rahmen
      // jeder Mauer, damit große Wälder schnell gefüllt bleiben
      for (const [w, x0, y0, x1, y1] of wallBoxes) {
        if (px < x0 || px > x1 || py < y0 || py > y1) continue;
        const d = wallDist(w, px, py);
        if (d < (w.kind === 'rampart' ? RT / 2 + (foot ? 8 : 3) : foot ? 14 : 9)) return true;
        if (w.kind === 'rampart' && (Math.hypot(w.x1 - px, w.y1 - py) < TR + (foot ? 6 : 2) || Math.hypot(w.x2 - px, w.y2 - py) < TR + (foot ? 6 : 2))) return true;
      }
    }
    return false;
  }
  /** Freistehende Mauern mit ihrem Rahmen (samt Türmen und Abstand) – zwischengespeichert, solange die Mauern gleich sind. */
  wallBoxes(scene) {
    const walls = scene.walls || [];
    // billige Kennung statt JSON: wird bei jedem blocked() geprüft
    let key = walls.length;
    for (const w of walls) key = (key * 31 + w.x1 * 3 + w.y1 * 7 + w.x2 * 11 + w.y2 * 13 + (w.bend || 0) * 17 + (w.kind === 'rampart' ? 19 : 0)) % 1e12;
    if (this.wallBoxCache?.walls !== walls || this.wallBoxCache.key !== key) {
      const m = TR + 12;
      this.wallBoxCache = {
        walls,
        key,
        list: walls.map((w) => {
          const pts = wallPoints(w, 24);
          const xs = pts.map((q) => q[0]);
          const ys = pts.map((q) => q[1]);
          return [w, Math.min(...xs) - m, Math.min(...ys) - m, Math.max(...xs) + m, Math.max(...ys) + m];
        }),
      };
    }
    return this.wallBoxCache.list;
  }
  /** Felder mit ihrem Rahmen – zwischengespeichert wie wallBoxes. */
  fieldBoxes(scene) {
    const fields = (scene.fields || []).filter((f) => f.pts?.length > 2);
    let key = fields.length;
    for (const f of fields) for (const [x, y] of f.pts) key = (key * 31 + x * 3 + y * 7) % 1e12;
    if (this.fieldBoxCache?.key !== key) {
      this.fieldBoxCache = {
        key,
        list: fields.map((f) => {
          const xs = f.pts.map((q) => q[0]);
          const ys = f.pts.map((q) => q[1]);
          return [f, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
        }),
      };
    }
    return this.fieldBoxCache.list;
  }

  /** Böden, Wände und deren Schatten neu zeichnen, falls sich am Gebäude etwas geändert hat. */
  renderBuild(scene) {
    // Burgteile an der Mauer: Torhaus und Pforte öffnen sie, eingerastete Türme ersetzen den Standardturm am Ende
    const cuts = moduleOpenings(scene.objects);
    const modEnds = moduleEnds(scene.objects).map(([x, y, off, rot]) => {
      const a = (rot * Math.PI) / 180;
      return [x - Math.sin(a) * off, y + Math.cos(a) * off];
    });
    const replaced = (x, y) => modEnds.some(([mx, my]) => Math.hypot(mx - x, my - y) < 8);
    const key = JSON.stringify([scene.cols, scene.rows, scene.biome, scene.seed, scene.rooms, scene.walls, scene.openings, cuts, modEnds]);
    if (this.keys.build === key) return;
    this.keys.build = key;
    const { W, H } = sceneSize(scene);
    const B = biomeOf(scene);
    const rooms = scene.rooms || [];
    const inner = scene.walls || [];
    const openings = scene.openings || [];
    const floors = canvas(W, H);
    const f = floors.getContext('2d');
    stones = B.solid ? STONES_DEEP : STONES;
    if (B.solid) {
      // Mauerfuß: der Fels wird zur Mauer hin weich dunkler – die Räume sitzen im Gestein statt wie ausgeschnitten
      const foot = buildingOutline(rooms);
      f.lineCap = 'round';
      for (const [lw, al] of [[66, 0.07], [46, 0.09], [28, 0.12]]) {
        f.strokeStyle = `rgba(20,19,17,${al})`;
        f.lineWidth = lw;
        f.beginPath();
        for (const q of foot.segs) (f.moveTo(q.x1, q.y1), f.lineTo(q.x2, q.y2));
        for (const q of foot.arcs) (f.moveTo(q.cx + Math.cos(q.a0) * q.r, q.cy + Math.sin(q.a0) * q.r), f.arc(q.cx, q.cy, q.r, q.a0, q.a1));
        f.stroke();
      }
    }
    // Je Bodenart ein durchgehendes Muster über alle Räume dieser Art – verschmolzene Räume haben so keine Naht
    const patterns = new Map();
    const pattern = (kind) => {
      if (!patterns.has(kind)) {
        const boxes = rooms.filter((r) => r.k !== 'hull' && (r.floor || 'wood') === kind).map(roomBox);
        const x0 = Math.floor(Math.min(...boxes.map((b) => b[0])));
        const y0 = Math.floor(Math.min(...boxes.map((b) => b[1])));
        const x1 = Math.ceil(Math.max(...boxes.map((b) => b[0] + b[2])));
        const y1 = Math.ceil(Math.max(...boxes.map((b) => b[1] + b[3])));
        const cv = canvas(x1 - x0, y1 - y0);
        const p = cv.getContext('2d');
        p.translate(-x0, -y0);
        drawFloor(p, rng(hashStr(kind)), kind, x0, y0, x1 - x0, y1 - y0, B);
        patterns.set(kind, [cv, x0, y0]);
      }
      return patterns.get(kind);
    };
    for (const r of rooms) {
      // Schiffsrumpf: eigenes Deck mit Planken längs zum Kiel
      if (r.k === 'hull') {
        hullDeck(f, r, B);
        continue;
      }
      const path = roomPath(r);
      if (r.ruin) {
        const [bx, by, bw, bh] = roomBox(r);
        const x0 = Math.max(0, Math.floor(bx - 20));
        const y0 = Math.max(0, Math.floor(by - 20));
        const x1 = Math.min(W, Math.ceil(bx + bw + 20));
        const y1 = Math.min(H, Math.ceil(by + bh + 20));
        if (x1 <= x0 || y1 <= y0) continue;
        const tmp = canvas(x1 - x0, y1 - y0);
        const t = tmp.getContext('2d');
        t.translate(-x0, -y0);
        paintMask(t, [x0, y0, x1 - x0, y1 - y0], (m) => {
          // Raumfläche mit weichem Rand: die Schwelle mit Rauschen macht daraus eine ausgebrochene Kante
          m.shadowColor = '#fff';
          m.shadowBlur = 22;
          m.shadowOffsetX = 30000;
          m.translate(-30000, 0);
          m.fillStyle = '#fff';
          m.fill(path);
        }, (v, x, y, out) => {
          out[0] = out[1] = out[2] = 255;
        }, { thr: 0.5, edge: 0.05, warp: 0.55, fine: 0.42, ox: 91, oy: 300 });
        t.globalCompositeOperation = 'source-in';
        t.drawImage(...pattern(r.floor || 'wood'));
        f.drawImage(tmp, x0, y0);
        continue;
      }
      f.save();
      f.clip(path);
      f.drawImage(...pattern(r.floor || 'wood'));
      f.restore();
      if (r.open) {
        f.strokeStyle = INK;
        f.lineWidth = 1.6;
        f.stroke(path);
      }
    }
    if (B.solid) {
      // unter der Erde: Böden gedämpfter, mit weichen Schmutzwolken
      const PD = rng(hashStr(`deep${scene.seed}`));
      f.save();
      f.globalCompositeOperation = 'source-atop';
      f.fillStyle = 'rgba(38,32,24,.14)';
      f.fillRect(0, 0, W, H);
      for (let i = 0, n = (W * H) / 90000; i < n; i++) soft(f, PD.rnd(0, W), PD.rnd(0, H), PD.rnd(120, 260), '58,52,43', PD.rnd(0.18, 0.28), 0.25);
      f.restore();
    }
    // Ruinen: Gras wächst stellenweise über den Boden – weich auslaufend, über alle Ruinenräume hinweg
    const ruins = rooms.filter((r) => r.ruin && r.k !== 'hull');
    if (ruins.length && this.grass) {
      const boxes = ruins.map(roomBox);
      const x0 = Math.max(0, Math.floor(Math.min(...boxes.map((b) => b[0]))));
      const y0 = Math.max(0, Math.floor(Math.min(...boxes.map((b) => b[1]))));
      const x1 = Math.min(W, Math.ceil(Math.max(...boxes.map((b) => b[0] + b[2]))));
      const y1 = Math.min(H, Math.ceil(Math.max(...boxes.map((b) => b[1] + b[3]))));
      if (x1 > x0 && y1 > y0) {
        const PR = rng(hashStr(`ruin${ruins[0].id}`));
        const over = canvas(x1 - x0, y1 - y0);
        const o = over.getContext('2d');
        o.translate(-x0, -y0);
        paintMask(o, [x0, y0, x1 - x0, y1 - y0], (m) => {
          for (let i = 0, n = Math.max(3, ((x1 - x0) * (y1 - y0)) / 12000); i < n; i++) soft(m, PR.rnd(x0, x1), PR.rnd(y0, y1), PR.rnd(40, 120), '255,255,255', PR.rnd(0.5, 0.9), 0.4);
        }, (v, x, y, out) => {
          out[0] = out[1] = out[2] = 255;
        }, { thr: 0.42, edge: 0.14, warp: 0.5, fine: 0.2 });
        o.globalCompositeOperation = 'source-in';
        o.drawImage(this.grass, 0, 0);
        const all = new Path2D();
        for (const r of ruins) all.addPath(roomPath(r));
        f.save();
        f.clip(all);
        f.drawImage(over, x0, y0);
        f.restore();
      }
    }
    const outline = buildingOutline(rooms);
    const closed = rooms.filter((r) => !r.open);
    // Massives Mauerwerk (Räume und Mauern mit thick): eigene Vielecke (massPolys); die dünnen Stücke entfallen dort
    const thickOn = hasThick(rooms, inner);
    const mass = thickOn ? massPolys(rooms, inner, openings, { cuts, outline }) : [];
    const thickSeg = (q) => q.thick > 0;
    const thickOuts = thickOn ? ringOutsides(inner.filter((q) => wallThick(q))) : new Map();
    // Schatten: der Grundriss wirft einen langen Schatten nach außen; innen bleibt es hell, dort werfen nur die Wände
    const shadow = canvas(W, H);
    const s = shadow.getContext('2d');
    s.fillStyle = s.strokeStyle = '#000';
    const sweep = (len, draw) => {
      for (let k = 0; ; k += 1.5) {
        const t = Math.min(k, len);
        s.save();
        s.translate(LIGHT[0] * t, LIGHT[1] * t);
        draw();
        s.restore();
        if (k >= len) break;
      }
    };
    const grown = new Path2D();
    const inside = new Path2D();
    const hulls = new Path2D(); // Rümpfe offener Decks: werfen einen kurzen Schatten aufs Wasser
    for (const r of closed) {
      if (r.k === 'hull') {
        const hp = roomPath(r);
        inside.addPath(hp);
        if (r.wall !== 'hull') hulls.addPath(hp);
        continue;
      }
      // Ruinen haben kein Dach mehr, und im massiven Fels gibt es kein Außen: dort entfällt der lange Hausschatten;
      // Balkone und Plattformen mit Brüstung sind offen
      const tall = !r.ruin && !B.solid && r.wall !== 'rail';
      const gr = roomThick(r) || WT / 2; // massive Mauer: der Schatten beginnt außen an der Mauer
      if (r.k === 'circle') (tall && (grown.moveTo(r.cx + r.r + gr, r.cy), grown.arc(r.cx, r.cy, r.r + gr, 0, 7)), inside.moveTo(r.cx + r.r, r.cy), inside.arc(r.cx, r.cy, r.r, 0, 7));
      else (tall && grown.rect(r.x - gr, r.y - gr, r.w + 2 * gr, r.h + 2 * gr), inside.rect(r.x, r.y, r.w, r.h));
    }
    sweep(112, () => s.fill(grown));
    // Unter dem Luftschiff liegt die Landschaft weit unten: dort kein Schatten des Rumpfs
    if (!B.sky) {
      sweep(18, () => {
        s.lineJoin = 'round';
        s.lineWidth = 2 * HULL_BAND;
        s.stroke(hulls);
        s.fill(hulls);
      });
    }
    s.save();
    s.globalCompositeOperation = 'destination-out';
    s.fill(inside);
    s.lineJoin = 'round';
    s.lineWidth = 2 * HULL_BAND + 3;
    s.stroke(hulls);
    s.restore();
    // Verfallene Mauern: nur Teile bleiben stehen; an den Bruchstellen liegen lose Steine
    const rubble = [];
    // Schiffsrümpfe zeichnen ihre Kanten selbst (siehe unten); Brüstungen (rail) behalten ihre Kennung
    const pieces = outline.segs.filter((sg) => !sg.hull && !thickSeg(sg)).flatMap((sg) => wallPieces(sg, openings).map((p) => (sg.rail ? { ...p, rail: true } : p))).flatMap((p) => {
      if (!isRuinWall(rooms, (p.x1 + p.x2) / 2, (p.y1 + p.y2) / 2)) return [p];
      const parts = ruinPieces(p);
      for (const q of parts) rubble.push([q.x1, q.y1], [q.x2, q.y2]);
      return parts;
    });
    const arcs = outline.arcs.filter((a) => !thickSeg(a)).flatMap((a) => arcPieces(a, openings).map((q) => (a.rail ? { ...q, rail: true } : q))).flatMap((a) => {
      const mid = (a.a0 + a.a1) / 2;
      if (!isRuinWall(rooms, a.cx + Math.cos(mid) * a.r, a.cy + Math.sin(mid) * a.r)) return [a];
      const parts = ruinArcPieces(a);
      for (const q of parts) rubble.push([q.cx + Math.cos(q.a0) * q.r, q.cy + Math.sin(q.a0) * q.r], [q.cx + Math.cos(q.a1) * q.r, q.cy + Math.sin(q.a1) * q.r]);
      return parts;
    });
    const posts = outline.posts.filter(([x, y]) => (!isRuinWall(rooms, x, y) || rng(hashStr(`rp${Math.round(x)}|${Math.round(y)}`)).R() < 0.6) && !(mass.length && inMass(mass, x, y, 4)));
    // Geschlossene Burgmauer-Ringe kennen ihre Außenseite (dort stehen die Zinnen)
    const outs = ringOutsides(inner.filter((w) => w.kind === 'rampart'));
    const innerPieces = inner.filter((w) => !wallArc(w) && !wallThick(w)).flatMap((w) => wallPieces(w, [...openings, ...cuts]).map((p) => ({ ...p, kind: w.kind || 'wood', out: outs.get(w), mat: w.mat, cren: w.cren })));
    // Gebogene Mauern: Teilbögen ohne die Tore; side sagt, ob die Feindseite außen (vom Kreismittelpunkt weg) liegt
    const innerArcs = inner.flatMap((w) => {
      const a = wallArc(w);
      if (!a || wallThick(w)) return [];
      const out = outs.get(w);
      const m = (a.a0 + a.a1) / 2;
      const side = out ? Math.sign(out[0] * Math.cos(m) + out[1] * Math.sin(m)) : 0;
      return arcPieces(a, [...openings, ...cuts]).map((q) => ({ ...q, kind: w.kind || 'wood', side, mat: w.mat, cren: w.cren, w }));
    });
    // Der Boden wird zu den Wänden hin weich dunkler (Schmutz in den Ecken, weniger Licht)
    f.save();
    f.clip(inside);
    f.lineCap = 'round';
    for (const [lw, al] of [[56, 0.022], [50, 0.024], [44, 0.026], [38, 0.028], [32, 0.03], [26, 0.032], [20, 0.034], [15, 0.04]]) {
      f.strokeStyle = `rgba(30,22,10,${al})`;
      f.lineWidth = lw;
      f.beginPath();
      for (const q of [...pieces, ...innerPieces]) if (!q.rail && q.kind !== 'rail') (f.moveTo(q.x1, q.y1), f.lineTo(q.x2, q.y2));
      for (const q of [...arcs, ...innerArcs]) if (!q.rail && q.kind !== 'rail') (f.moveTo(q.cx + Math.cos(q.a0) * q.r, q.cy + Math.sin(q.a0) * q.r), f.arc(q.cx, q.cy, q.r, q.a0, q.a1));
      for (const q of mass) trace(f, q.pts);
      f.stroke();
    }
    f.restore();
    const arcLine = (a, w) => {
      s.lineWidth = w;
      s.lineCap = 'butt';
      s.beginPath();
      s.arc(a.cx, a.cy, a.r, a.a0, a.a1);
      s.stroke();
    };
    const line = (p, w) => {
      s.lineWidth = w;
      s.lineCap = 'butt';
      s.beginPath();
      s.moveTo(p.x1, p.y1);
      s.lineTo(p.x2, p.y2);
      s.stroke();
    };
    sweep(16, () => {
      for (const p of pieces) if (!p.rail) line(p, WT);
      for (const a of arcs) {
        if (a.rail) continue;
        s.lineWidth = WT;
        s.beginPath();
        s.arc(a.cx, a.cy, a.r, a.a0, a.a1);
        s.stroke();
      }
      for (const [x, y] of posts) s.fillRect(x - 12, y - 12, 24, 24);
    });
    sweep(12, () => {
      for (const p of [...innerPieces, ...innerArcs]) if (p.kind !== 'rampart' && p.kind !== 'rail') (p.r ? arcLine : line)(p, p.kind === 'stone' ? WT : p.kind === 'palisade' ? PT : BT);
    });
    // Massives Mauerwerk ist hoch: längerer Schatten, auch in die Räume
    if (mass.length) {
      const mp = new Path2D();
      for (const q of mass) trace(mp, q.pts);
      sweep(28, () => s.fill(mp));
    }
    // Brüstungen und Relings sind niedrig: kurzer Schatten; die Bordwand unter Deck etwas mehr
    const hullRooms = rooms.filter((r) => r.k === 'hull');
    const hullLines = hullRooms.flatMap((r) => hullGeom(r).edges.map((e, ei) => ({ r, e, ei, pieces: hullPieces(r, e, openings) })));
    sweep(6, () => {
      for (const p of [...pieces, ...innerPieces]) if (p.rail || p.kind === 'rail') line(p, 9);
      for (const p of [...arcs, ...innerArcs]) if (p.rail || p.kind === 'rail') arcLine(p, 9);
      s.lineJoin = 'round';
      s.lineWidth = 9;
      for (const q of hullLines) if (q.e.kind === 'rail') for (const pl of q.pieces) s.stroke(linePath(pl));
    });
    sweep(10, () => {
      s.lineJoin = 'round';
      s.lineWidth = 16;
      for (const q of hullLines) if (q.e.kind === 'hull' && q.r.wall === 'hull') for (const pl of q.pieces) s.stroke(linePath(pl));
    });
    const towers = [];
    // an einer massiven Burgmauer sind die Türme entsprechend größer
    const towerR = (x, y) => endTowerR(inner, x, y, TR);
    for (const p of inner) if (p.kind === 'rampart') for (const q of [[p.x1, p.y1], [p.x2, p.y2]]) if (!replaced(...q)) towers.push([...q, towerR(...q)]);
    for (const o of openings) {
      if (o.k !== 'gate') continue;
      const g = gatePosts(o, inner);
      if (g.rampart) towers.push(...g.pts);
    }
    // Schatten nach Höhe: die Türme überragen die Mauer
    sweep(30, () => {
      for (const p of [...innerPieces, ...innerArcs]) if (p.kind === 'rampart') (p.r ? arcLine : line)(p, RT);
    });
    sweep(46, () => {
      for (const [x, y, tr] of towers) (s.beginPath(), s.arc(x, y, tr || TR, 0, 7), s.fill());
    });
    // Wände
    const walls = canvas(W, H);
    const w = walls.getContext('2d');
    // Räume mit Holzwänden (Blockhaus, Scheune): Balken statt Mauersteine, an den Ecken Pfosten
    const timberRooms = rooms.filter((r) => r.timber && !r.open);
    const timber = timberRooms.length > 0;
    const isTimber = (x, y) => timber && isTimberWall(timberRooms, x, y);
    // Ein Wandstück kann an Räumen mit Holz- und mit Steinwand entlanglaufen: an den Wechseln teilen
    const byKind = (p) => {
      if (!timber) return [p];
      const n = Math.max(1, Math.round(Math.hypot(p.x2 - p.x1, p.y2 - p.y1) / 5));
      const at = (i) => [p.x1 + ((p.x2 - p.x1) * i) / n, p.y1 + ((p.y2 - p.y1) * i) / n];
      const out = [];
      let from = 0;
      let kind = isTimber(...at(0.5));
      for (let i = 1; i <= n; i++) {
        const next = i < n ? isTimber(...at(i + 0.5)) : null;
        if (next === kind) continue;
        const [x1, y1] = at(from);
        const [x2, y2] = at(i);
        out.push({ ...p, x1, y1, x2, y2, timber: kind });
        from = i;
        kind = next;
      }
      return out;
    };
    // Brüstung an Räumen (Balkon, Plattform): aus Stein auf Steinboden, sonst aus Holz (oder wie mat am Raum)
    const railRooms = rooms.filter((r) => r.wall === 'rail' && r.k !== 'hull' && !r.open);
    const railMat = (x, y) => {
      const r = railRooms.find((q) => inRoom(q, x, y, -4) && !inRoom(q, x, y, 4));
      return r?.mat || (r && (r.floor === 'stone' || r.floor === 'cobble') ? 'stone' : 'wood');
    };
    // Zinnenbrüstung (cren am Raum): Zinnen auf der Außenseite der Brüstung
    const crenSide = (pts) => {
      const i = pts.length >> 1;
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const [mx, my] = pts.length % 2 ? pts[i] : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const r = railRooms.find((q) => q.cren && inRoom(q, mx, my, -4) && !inRoom(q, mx, my, 4));
      if (!r) return 0;
      const nx = -(b[1] - a[1]) / L;
      const ny = (b[0] - a[0]) / L;
      return inRoom(r, mx + nx * 8, my + ny * 8) ? -1 : 1;
    };
    for (const p of pieces.flatMap((q) => (q.rail ? [q] : byKind(q)))) {
      if (p.rail) {
        const pts = [[p.x1, p.y1], [p.x2, p.y2]];
        const sd = crenSide(pts);
        railLine(w, pts, sd ? 'stone' : railMat((p.x1 + p.x2) / 2, (p.y1 + p.y2) / 2), hashStr(`rl${Math.round(p.x1)}|${Math.round(p.y1)}`));
        if (sd) crenels(w, pts, sd, hashStr(`cr${Math.round(p.x1)}|${Math.round(p.y1)}`));
      } else (p.timber ? timberWall : stoneWall)(w, p);
    }
    for (const a of arcs) {
      const mx = a.cx + Math.cos((a.a0 + a.a1) / 2) * a.r;
      const my = a.cy + Math.sin((a.a0 + a.a1) / 2) * a.r;
      if (a.rail) {
        const pts = pieceLine(a);
        const sd = crenSide(pts);
        railLine(w, pts, sd ? 'stone' : railMat(mx, my), hashStr(`ra${Math.round(mx)}|${Math.round(my)}`));
        if (sd) crenels(w, pts, sd, hashStr(`ca${Math.round(mx)}|${Math.round(my)}`));
      } else (isTimber(mx, my) ? timberArc : stoneArc)(w, a);
    }
    // Freistehende Mauern von Hand gebaut (siehe rampartHand); Holzwände bleiben wie gezimmert
    const seedOf = (p) => hashStr(p.r ? `a${Math.round(p.cx)}|${Math.round(p.cy)}|${Math.round(p.r)}|${p.a0.toFixed(2)}` : `s${Math.round(p.x1)}|${Math.round(p.y1)}|${Math.round(p.x2)}|${Math.round(p.y2)}`);
    for (const p of [...innerPieces, ...innerArcs]) {
      if (p.kind === 'rampart') {
        // Feindseite relativ zur linken Normale: gerade Stücke aus p.out, Bögen laufen im Uhrzeigersinn (Normale nach innen)
        const side = p.r ? -p.side : p.out ? Math.sign(p.out[0] * -(p.y2 - p.y1) + p.out[1] * (p.x2 - p.x1)) : 0;
        rampartHand(w, p, side, seedOf(p));
      } else if (p.kind === 'stone') stoneHand(w, p, seedOf(p));
      else if (p.kind === 'rail') {
        railLine(w, pieceLine(p), p.cren ? 'stone' : p.mat || 'wood', seedOf(p));
        // Zinnen einer freistehenden Brüstung: cren = Seite (+1 links der Mauerrichtung x1 → x2, −1 rechts)
        if (p.cren) {
          let pts = pieceLine(p);
          const A = p.r && wallArc(p.w);
          if (A && Math.hypot(A.cx + Math.cos(A.a0) * A.r - p.w.x1, A.cy + Math.sin(A.a0) * A.r - p.w.y1) > 1) pts = pts.reverse();
          crenels(w, pts, Math.sign(p.cren), seedOf(p));
        }
      }
      else if (p.kind === 'palisade') palisadeHand(w, p, seedOf(p));
      else (p.r ? timberArc : woodWall)(w, p);
    }
    drawMasonry(w, mass, {
      // Burgmauer mit Stärke: Zinnen auf der Feindseite (geschlossener Ring), sonst auf beiden Seiten
      merlons: (q) => {
        if (q.kind !== 'wall' || q.w?.kind !== 'rampart') return [];
        const out = thickOuts.get(q.w);
        if (!out) return [1, -1];
        const n = q.nrm[q.nrm.length >> 1];
        return [out[0] * n[0] + out[1] * n[1] > 0 ? 1 : -1];
      },
    });
    for (const [x, y] of posts) post(w, x, y, isTimber(x, y) ? 'wood' : 'stone');
    for (const [x, y] of outline.railPosts) if (!(mass.length && inMass(mass, x, y, 2))) post(w, x, y, railMat(x, y) === 'stone' ? 'railStone' : 'rail');
    // Schiffsrümpfe: Reling oder Bordwand entlang der Kanten, ohne Türen, Lücken und (beim Wrack) Bruchstellen
    for (const q of hullLines) {
      for (const pl of q.pieces) {
        if (q.e.kind === 'rail') railLine(w, pl, 'wood');
        else hullWallLine(w, q.r, pl, hashStr(`hw${q.r.id}|${q.ei}`));
      }
    }
    for (const [x, y] of rubble) {
      const P = rng(hashStr(`rb${Math.round(x)}|${Math.round(y)}`));
      const wood = isTimber(x, y); // eingestürzte Holzwand: Balkenstücke statt Steine
      for (let i = 0, n = 2 + P.int(4); i < n; i++) {
        const sz = P.rnd(7, 15);
        w.save();
        w.translate(x + P.rnd(-24, 24), y + P.rnd(-24, 24));
        w.rotate(P.rnd(0, 3));
        if (wood) block(w, P, -sz * 0.95, -2.6, sz * 1.9, 5.2, P.pick(TIMBER), 1.3, 1.3);
        else block(w, P, -sz / 2, -sz * 0.36, sz, sz * 0.72, P.pick(stones), 2, 1.3);
        w.restore();
      }
    }
    const ends = new Map();
    for (const p of inner) {
      for (const [x, y] of [[p.x1, p.y1], [p.x2, p.y2]]) {
        const k = `${Math.round(x)}|${Math.round(y)}`;
        if (ends.get(k)?.[2] !== 'rampart') ends.set(k, [x, y, p.kind === 'rail' ? (p.mat === 'stone' ? 'railStone' : 'rail') : p.kind || 'wood']);
      }
    }
    for (const [x, y, kind] of ends.values()) {
      if (replaced(x, y)) continue;
      if (kind === 'rampart') post(w, x, y, kind, towerR(x, y));
      // Enden im Mauerwerk brauchen keinen Pfosten
      else if (!posts.some((q) => Math.hypot(q[0] - x, q[1] - y) < 6) && !(mass.length && inMass(mass, x, y, 3))) post(w, x, y, kind);
    }
    // Türblätter auf eigener Ebene: im Kartenbild fehlen sie, im Spiel werden sie darüber gezeichnet (auf und zu)
    const doors = canvas(W, H);
    const dc = doors.getContext('2d');
    for (const o of openings) {
      // Öffnung in massivem Mauerwerk: Durchgang mit Boden und Laibung statt Pfosten bzw. Fensterrahmen
      const dep = thickOn ? openingDepth(outline, inner, o) : null;
      if (dep) {
        const n = [-Math.sin(o.a), Math.cos(o.a)];
        let inSide = dep.lo === 0 ? -1 : dep.hi === 0 ? 1 : 0;
        if (!inSide && dep.wall && thickOuts.get(dep.wall)) {
          const out = thickOuts.get(dep.wall);
          inSide = out[0] * n[0] + out[1] * n[1] > 0 ? -1 : 1;
        }
        if (o.k === 'door' || o.k === 'gate' || o.k === 'gap') passageFloor(f, o, dep);
        drawReveal(w, o, dep, inSide);
        if (o.k === 'door' || o.k === 'gate' || o.k === 'secret') drawOpening(dc, o);
        continue;
      }
      if (o.k === 'door') {
        for (const d of [-1, 1]) post(w, o.x + Math.cos(o.a) * d * (o.w / 2), o.y + Math.sin(o.a) * d * (o.w / 2), 'wood');
      }
      if (o.k === 'gate') {
        // Tor in der Burgmauer: zwei Tortürme; in anderen Wänden kräftige Pfosten
        const g = gatePosts(o, inner);
        if (g.rampart) {
          // Schwelle in Mauerbreite: die Mauer läuft als Torbau durch, darin sitzen die Flügel
          const P2 = rng(hashStr(`gt${o.id}`));
          w.save();
          w.translate(o.x, o.y);
          w.rotate(o.a);
          block(w, P2, -o.w / 2, -RT / 2, o.w, RT, '#a3a38b', 1.5, 2.4);
          w.strokeStyle = 'rgba(42,30,16,.35)';
          w.lineWidth = 1;
          w.beginPath();
          for (const x of [-o.w / 4, 0, o.w / 4]) (w.moveTo(x, -RT / 2 + 3), w.lineTo(x, RT / 2 - 3));
          w.stroke();
          w.restore();
        }
        for (const [x, y] of g.pts) post(w, x, y, g.rampart ? 'rampart' : 'palisade');
      }
      // Stückpforte: Fenster in der Bordwand eines Schiffs
      if (o.k === 'window') {
        const on = hullLines.find((q) => q.e.kind === 'hull' && edgeNearest(q.e, o.x, o.y).d < 8);
        if (on) {
          const nx = -Math.sin(o.a);
          const ny = Math.cos(o.a);
          drawPort(w, o, inRoom(on.r, o.x + nx * 14, o.y + ny * 14) ? -1 : 1);
          continue;
        }
      }
      // Wandlücke (gap): nur ein Durchbruch – nichts zu zeichnen
      if (o.k !== 'gap') drawOpening(o.k === 'window' ? w : dc, o);
    }
    this.build = { floors, walls, shadow, doors };
  }

  /**
   * Daten für die belebte Karte auf Spieltisch und Spieler-Display: Baumkronen zum Wiegen, auf dem Wasser Stellen
   * für treibende dunklere Zonen, Glitzern und Wellen, die ans Ufer laufen. Alles steht auch unbewegt im Kartenbild.
   */
  animData(scene) {
    this.renderTerrain(scene);
    const { W, H } = sceneSize(scene);
    const B = biomeOf(scene);
    const P = rng((scene.seed | 0) + 77);
    // Pilze (Höhle, Dungeon) wiegen sich nicht
    let trees = B.tree === 'shroom' ? [] : (scene.objects || []).filter((o) => o.t === 'tree').map((o) => [o.x, o.y, Math.round(sprite(o, B, 1).w), (o.v | 0) % SHAPES]);
    // Welche Kronen sich bewegen, entscheidet die Anzeige nach Ausschnitt und Zoom (mapanim.js, LOD); hier nur eine
    // Obergrenze gegen riesige Datenmengen bei sehr großen Wäldern, gleichmäßig verteilt
    if (trees.length > 600) trees = trees.filter((_, k) => Math.floor((k * 600) / trees.length) !== Math.floor(((k - 1) * 600) / trees.length));
    const f = this.terrain.wf;
    const inside = new Uint8Array(f.F.length);
    let any = false;
    for (let p = 0; p < inside.length; p++) if (f.F[p] >= 0.5) (inside[p] = 1), (any = true);
    const water = { blobs: [], glints: [], waves: [], rings: [] };
    if (any) {
      const D = chamfer(inside, f.gw, f.gh);
      const depth = (x, y) => D[Math.min(f.gh - 1, Math.max(0, Math.round(y / K) + PAD)) * f.gw + Math.min(f.gw - 1, Math.max(0, Math.round(x / K) + PAD))] * K;
      // Freies Wasser: Wasser, auf dem weder Gebäude (Böden, Wände) noch Gegenstände (Boot, Brücke, Steine …) liegen.
      // Die Belebung liegt über dem Kartenbild – was nicht ganz im freien Wasser bleibt, läge sichtbar auf Ufer,
      // Steg oder Haus. Raster von 8 px, einmal beim Übernehmen der Karte berechnet.
      this.renderBuild(scene);
      const G = 8;
      const gw = Math.ceil(W / G);
      const gh = Math.ceil(H / G);
      const freeGrid = new Uint8Array(gw * gh);
      // Böden und Wände verkleinert auf das Raster lesen – das volle Bild wären bei großen Karten über 100 MB
      const small = canvas(gw, gh);
      const sc = small.getContext('2d', { willReadFrequently: true });
      sc.drawImage(this.build.floors, 0, 0, gw, gh);
      sc.drawImage(this.build.walls, 0, 0, gw, gh);
      const occ = sc.getImageData(0, 0, gw, gh).data;
      small.width = small.height = 0;
      for (let gy = 0; gy < gh; gy++) {
        for (let gx = 0; gx < gw; gx++) {
          const x = Math.min(W - 1, gx * G + G / 2);
          const y = Math.min(H - 1, gy * G + G / 2);
          freeGrid[gy * gw + gx] = this.isWater(x, y) && occ[(gy * gw + gx) * 4 + 3] < 24 ? 1 : 0;
        }
      }
      for (const o of scene.objects || []) {
        const sp = sprite(o, B, 1);
        if (!sp) continue;
        // Steine etwas knapper: ihr eigener Ring (siehe unten) beginnt gleich außerhalb
        const rad = Math.max(sp.w, sp.h) * (o.t === 'rock' ? 0.45 : 0.55);
        for (let gy = Math.max(0, Math.floor((o.y - rad) / G)); gy <= Math.min(gh - 1, Math.floor((o.y + rad) / G)); gy++) {
          for (let gx = Math.max(0, Math.floor((o.x - rad) / G)); gx <= Math.min(gw - 1, Math.floor((o.x + rad) / G)); gx++) {
            if (Math.hypot(gx * G + G / 2 - o.x, gy * G + G / 2 - o.y) <= rad) freeGrid[gy * gw + gx] = 0;
          }
        }
      }
      const free = (x, y) => x >= 0 && y >= 0 && x < W && y < H && freeGrid[Math.floor(y / G) * gw + Math.floor(x / G)] === 1;
      const freeDisk = (x, y, r) => {
        if (!free(x, y)) return false;
        for (let i = 0; i < 12; i++) if (!free(x + Math.cos(i * 0.5236) * r, y + Math.sin(i * 0.5236) * r)) return false;
        return true;
      };
      for (let i = 0, n = (W * H) / 9000; i < n; i++) {
        const x = Math.round(P.rnd(0, W));
        const y = Math.round(P.rnd(0, H));
        const d = depth(x, y);
        if (d > 60 && P.R() < 0.3 && water.blobs.length < 60) {
          // dunkle Zone: wandert ±10 % und wächst auf 108 % – der ganze Weg muss im freien Wasser liegen, sonst kleiner
          for (let rad = Math.round(Math.min((d - 10) * 0.7, P.rnd(60, 150))); rad >= 40; rad = Math.round(rad * 0.75)) {
            if (freeDisk(x, y, rad * 1.3)) {
              water.blobs.push([x, y, rad]);
              break;
            }
          }
        } else if (d > 16 && P.R() < 0.5 && water.glints.length < 120 && freeDisk(x, y, 14)) water.glints.push([x, y]);
      }
      for (const L of this.terrain.loops) {
        for (let i = P.int(10); i < L.pts.length; i += 10 + P.int(12)) {
          const off = P.rnd(14, 26);
          const [nx, ny] = L.nrm[i];
          const x = Math.round(L.pts[i][0] - nx * off);
          const y = Math.round(L.pts[i][1] - ny * off);
          if (water.waves.length >= 160) break;
          // Schaumbogen: 48 px breit entlang des Ufers, wandert dabei rund 12 px quer – alles muss freies Wasser sein
          const ok = [[0, 0], [24, 0], [-24, 0], [0, 13], [0, -13], [17, 9], [-17, 9], [17, -9], [-17, -9]].every(([t, s]) => free(x - ny * t + nx * s, y + nx * t + ny * s));
          if (ok) water.waves.push([x, y, Math.round((Math.atan2(ny, nx) * 180) / Math.PI)]);
        }
      }
      // Steine im Wasser: Ihr gebackener Schaumring (siehe compose) bekommt auf der Anzeige einen beweglichen
      // Bruder, der sich vom Stein löst und ausläuft – [x, y, Radius wie im Bild, Startwert, Wassermaske].
      // Die Maske sagt für jeden der 40 Ringpunkte (beim größten Auslauf), ob dort freies Wasser ist: Am Ufer oder
      // neben Steg und Gebäude läuft der Ring sonst darüber. Fehlt sie, liegt der ganze Ring im freien Wasser.
      for (const o of scene.objects || []) {
        if (o.t !== 'rock' || water.rings.length >= 60 || !this.isWater(o.x, o.y)) continue;
        const sp = sprite(o, B, 1);
        if (!sp) continue;
        const r = Math.round(sp.w * 0.42);
        let mask = '';
        for (let i = 0; i < 40; i++) {
          const a = (i / 40) * 6.283;
          const ok = [1.25, 1.5, 1.75].every((k) => free(o.x + Math.cos(a) * r * k, o.y + Math.sin(a) * r * k * 0.86));
          mask += ok ? '1' : '0';
        }
        if (!mask.includes('1')) continue;
        water.rings.push([Math.round(o.x), Math.round(o.y), r, hashStr(o.id), mask.includes('0') ? mask : null]);
      }
    }
    const pieces = packAnim(scene, B);
    const extra = pieces.length ? { pieces } : {};
    // Unter der Erde ziehen weder Wolken noch Vögel; ohne Wasser (und ohne belebte Pack-Teile) gibt es dort nichts zu bewegen
    if (B.solid) return any || pieces.length ? { v: 1, biome: scene.biome, trees, water, birds: false, clouds: false, ...extra } : null;
    return { v: 1, biome: scene.biome, trees, water, ...extra };
  }

  /** Bild eines Gegenstands; lädt es noch, wird nach dem Laden onLoad gerufen. */
  spriteOf(scene, o) {
    const sp = sprite(o, biomeOf(scene), 1);
    if (sp && !sp.img && !this.loading.has(sp.promise)) {
      this.loading.add(sp.promise);
      sp.promise.then(() => {
        this.loading.delete(sp.promise);
        if (!this.loading.size) this.onLoad?.();
      });
    }
    return sp;
  }
  /** Wartet, bis alle Bilder der Szene geladen sind. */
  async ready(scene) {
    await Promise.all((scene.objects || []).map((o) => sprite(o, biomeOf(scene), 1)?.promise));
  }

  /** Alles zusammensetzen. hide: IDs von Gegenständen, die fehlen sollen (z. B. der gerade gezogene). */
  /**
   * Szene zum Kartenbild zusammensetzen. under = { img, dim } zeichnet ein Obergeschoss: statt des Geländes liegt das
   * fertige Bild des Erdgeschosses (img) darunter, dessen Räume (Pfad dim) abgedunkelt werden – so liest man, dass
   * sie tiefer liegen. Der Schatten des Obergeschosses fällt nur auf diese tieferen Räume.
   */
  compose(scene, { hide, noDoors, under } = {}) {
    if (!under) this.renderTerrain(scene);
    this.renderBuild(scene);
    const { W, H } = sceneSize(scene);
    const B = biomeOf(scene);
    for (const cv of [this.out, this.sh]) {
      if (cv.width !== W || cv.height !== H) {
        cv.width = W;
        cv.height = H;
      }
    }
    const c = this.out.getContext('2d');
    c.globalCompositeOperation = 'source-over';
    if (under) {
      c.drawImage(under.img, 0, 0);
      c.fillStyle = 'rgba(12,10,18,.44)';
      c.fill(under.dim);
    } else {
      c.drawImage(this.terrain.water, 0, 0);
      c.drawImage(this.terrain.ground, 0, 0);
    }
    c.drawImage(this.build.floors, 0, 0);
    const list = [];
    for (const o of scene.objects || []) {
      if (hide?.has(o.id)) continue;
      // Platzhalter fehlender Pack-Teile nur im Kartenbauer, nie im gebackenen Kartenbild
      if (noDoors && CATALOG[o.t]?.missing) continue;
      const sp = this.spriteOf(scene, o);
      if (sp?.img) list.push([o, sp]);
    }
    const draw = (ctx, o, sp) => {
      ctx.translate(o.x, o.y);
      if (o.rot) ctx.rotate((o.rot * Math.PI) / 180);
      if (o.flip) ctx.scale(-1, 1);
      ctx.drawImage(sp.img, -sp.w / 2, -sp.h / 2, sp.w, sp.h);
    };
    for (const [o, sp] of list) {
      if (sp.layer !== 'rug') continue;
      c.save();
      draw(c, o, sp);
      c.restore();
    }
    // Steine im Wasser: heller Hof und unterbrochene Ringe
    for (const [o, sp] of list) {
      if (under || o.t !== 'rock' || !this.isWater(o.x, o.y)) continue;
      const P = rng(hashStr(o.id));
      const r = sp.w * 0.42;
      soft(c, o.x, o.y, r * 1.9, rgb(B.foam), 0.3, 0.5);
      for (const [k, w, br] of [[1.14, 2.6, 0.12], [1.42, 2, 0.3]]) {
        ink(c, P, rockRingPts(o.x, o.y, r, k, P.rnd(0, 50)), w, `rgba(${rgb(B.foam)},.95)`, true, br);
      }
    }
    // Ein Schattenwurf für alles: Silhouetten in Lichtrichtung, einmal als harte, leicht kühle Abdunklung aufgetragen
    const s = this.sh.getContext('2d');
    s.globalCompositeOperation = 'source-over';
    s.clearRect(0, 0, W, H);
    if (!under) s.drawImage(this.terrain.shadow, 0, 0);
    s.drawImage(this.build.shadow, 0, 0);
    for (const [o, sp] of list) {
      if (!sp.shadow) continue;
      // lange Schatten in größeren Schritten: der weiche Rand glättet die Stufen, und es spart viele Stempel
      const step = sp.shadow > 30 ? 4 : sp.shadow > 14 ? 3 : 2;
      for (let k = 0; ; k += step) {
        const t = Math.min(k, sp.shadow);
        s.save();
        s.translate(LIGHT[0] * t, LIGHT[1] * t);
        draw(s, o, sp);
        s.restore();
        if (k >= sp.shadow) break;
      }
    }
    if (under) {
      // nur auf die tieferen Räume – draußen liegt der Hausschatten schon im Bild des Erdgeschosses
      s.globalCompositeOperation = 'destination-in';
      s.fillStyle = '#000';
      s.fill(under.dim);
    }
    s.globalCompositeOperation = 'source-in';
    s.fillStyle = B.shadow;
    s.fillRect(0, 0, W, H);
    // Fünf leicht versetzte Lagen: zusammen die volle Abdunklung, am Rand ein weicher Übergang von wenigen Pixeln
    c.globalCompositeOperation = 'multiply';
    c.globalAlpha = 0.24;
    for (const [dx, dy] of [[0, 0], [2.2, 0], [-2.2, 0], [0, 2.2], [0, -2.2]]) c.drawImage(this.sh, dx, dy);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    c.drawImage(this.build.walls, 0, 0);
    if (!noDoors) c.drawImage(this.build.doors, 0, 0);
    // Hohe Gebäude (Kirche, Bergfried, Türme, Hallen) werfen ihren Schatten auch auf die Dächer niedrigerer Nachbarn:
    // erst die niedrigen zeichnen, dann je hohem Gebäude den Schatten nur dort auftragen, wo ein niedriges steht
    const TALL = 30;
    // was unter die Nachbarn läuft (Barbakane unter die Tortürme), zuerst
    const objs = list.filter(([, sp]) => sp.layer === 'obj').sort(([a], [b]) => (MODULES[b.t]?.below ? 1 : 0) - (MODULES[a.t]?.below ? 1 : 0));
    const tall = objs.filter(([, sp]) => sp.shadow >= TALL);
    // bei sehr vielen hohen Gebäuden werfen nur die höchsten ihren Schatten auf Dächer
    const casters = tall.length > 80 ? [...tall].sort((p, q) => q[1].shadow - p[1].shadow).slice(0, 80) : tall;
    const low = tall.length ? objs.filter(([, sp]) => sp.shadow < TALL && sp.shadow > 0) : [];
    for (const [o, sp] of objs) {
      if (low.length && sp.shadow >= TALL) continue;
      c.save();
      draw(c, o, sp);
      c.restore();
    }
    if (low.length) {
      const reach = (sp) => Math.hypot(sp.w, sp.h) / 2;
      for (const [o, sp] of casters) {
        // Ausschnitt, den Gebäude und Schatten überdecken
        const r0 = reach(sp);
        const x0 = Math.floor(Math.min(o.x, o.x + LIGHT[0] * sp.shadow) - r0);
        const y0 = Math.floor(Math.min(o.y, o.y + LIGHT[1] * sp.shadow) - r0);
        const bw = Math.ceil(2 * r0 + Math.abs(LIGHT[0]) * sp.shadow) + 2;
        const bh = Math.ceil(2 * r0 + Math.abs(LIGHT[1]) * sp.shadow) + 2;
        const near = low.filter(([q, qs]) => Math.abs(q.x - (x0 + bw / 2)) < bw / 2 + reach(qs) && Math.abs(q.y - (y0 + bh / 2)) < bh / 2 + reach(qs));
        if (!near.length) continue;
        // zwei Arbeitsflächen, die für alle Gebäude wiederverwendet werden
        const [a, m] = (this.work ||= [canvas(1, 1), canvas(1, 1)]);
        for (const cv of [a, m]) {
          if (cv.width < bw || cv.height < bh) (cv.width = Math.max(cv.width, bw)), (cv.height = Math.max(cv.height, bh));
        }
        const ac = a.getContext('2d');
        ac.setTransform(1, 0, 0, 1, 0, 0);
        ac.globalCompositeOperation = 'source-over';
        ac.clearRect(0, 0, a.width, a.height);
        ac.translate(-x0, -y0);
        const step = sp.shadow > 30 ? 4 : 3;
        for (let k = 0; ; k += step) {
          const t = Math.min(k, sp.shadow);
          ac.save();
          ac.translate(LIGHT[0] * t, LIGHT[1] * t);
          draw(ac, o, sp);
          ac.restore();
          if (k >= sp.shadow) break;
        }
        ac.setTransform(1, 0, 0, 1, 0, 0);
        ac.globalCompositeOperation = 'source-in';
        ac.fillStyle = B.shadow;
        ac.fillRect(0, 0, bw, bh);
        // Maske: die niedrigen Nachbarn in diesem Ausschnitt
        const mc = m.getContext('2d');
        mc.setTransform(1, 0, 0, 1, 0, 0);
        mc.clearRect(0, 0, m.width, m.height);
        mc.translate(-x0, -y0);
        for (const [q, qs] of near) {
          mc.save();
          draw(mc, q, qs);
          mc.restore();
        }
        ac.globalCompositeOperation = 'destination-in';
        ac.drawImage(m, 0, 0);
        c.globalCompositeOperation = 'multiply';
        c.globalAlpha = 0.72;
        c.drawImage(a, 0, 0, bw, bh, x0, y0, bw, bh);
        c.globalAlpha = 1;
        c.globalCompositeOperation = 'source-over';
      }
      for (const [o, sp] of tall) {
        c.save();
        draw(c, o, sp);
        c.restore();
      }
    }
    for (const [o, sp] of list) {
      if (sp.layer !== 'top') continue;
      c.save();
      draw(c, o, sp);
      c.restore();
    }
    // Düstere Bereiche: alles darin dunkler, kühler und blasser – Boden, Bäume und Gegenstände gleichermaßen
    const gl = !under && this.terrain.gloom;
    if (gl) {
      const t = (this.gloomWork ||= canvas(1, 1));
      t.width = gl.img.width;
      t.height = gl.img.height;
      const g = t.getContext('2d');
      for (const [op, col, a] of [['multiply', '#6c6874', 0.8], ['saturation', '#808080', 0.4]]) {
        g.globalCompositeOperation = 'source-over';
        g.clearRect(0, 0, t.width, t.height);
        g.drawImage(gl.img, 0, 0);
        g.globalCompositeOperation = 'source-in';
        g.fillStyle = col;
        g.fillRect(0, 0, t.width, t.height);
        c.globalCompositeOperation = op;
        c.globalAlpha = a;
        c.drawImage(t, gl.x, gl.y);
      }
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 1;
    }
    return this.out;
  }
}
