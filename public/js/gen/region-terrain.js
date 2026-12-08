// Regionalkarte: grobes Reisegelände aus dem INHALT der Szene (nicht aus dem Generator), damit Änderungen im
// Kartenbauer mitzählen. Je Zelle (etwa ein Viertel Sechseck) ein Buchstabe:
//   r Straße/Weg  o offen/Ackerland  f Wald  h Hügel  m Gebirge  s Sumpf  d Wüste  t Schnee/Tundra
//   w Wasser (Meer, See, breiter Fluss) – eine Straße überquert Wasser nur an Brücke, Furt, Fähre oder in einem Ort
// Reine Funktion ohne DOM, schnell (< 50 ms), in Node testbar.

const FOREST_FILLS = new Set(['rgForest', 'rgPinewood', 'trees', 'mixed', 'deadwood']);
const MOUNT_OBJ = new Set(['rgMountain', 'rgPeak', 'rgVolcano']);
const FOREST_OBJ = new Set(['rgWood', 'rgPines', 'rgDeadWood']);
// Zeichengrößen (px bei s = 1) der Symbole, aus denen Gelände folgt (wie RG_SIZE in region-util.js)
/** Halbe Breite der Ortssymbole (px bei s = 1): so weit reicht die Querung in einem Ort. */
const SETTLE_R = { rgCity: 48, rgTown: 32, rgMarket: 23, rgVillage: 17, rgHamlet: 11 };
const SIZE = { rgMountain: [124, 94], rgPeak: [160, 124], rgVolcano: [124, 100], rgHill: [86, 38], rgWood: [116, 82], rgPines: [108, 86], rgDeadWood: [80, 56], rgMarsh: [48, 26], rgDunes: [74, 32], rgTundra: [46, 22], rgBridge: [42, 18], rgFord: [32, 16] };
/**
 * Wasserstriche ab diesem Halbmesser (px) gelten als breiter Fluss: nur an Brücke, Furt, Fähre oder in einem Ort
 * querbar. Der Generator setzt genau ab dieser Breite Brücken und Furten (darunter ist der Bach ohnehin querbar).
 */
export const WIDE_RIVER = 2.6;

const BIT = { r: 1, w: 2, m: 4, s: 8, f: 16, h: 32, d: 64, t: 128 };
const ORDER = [['m', 4], ['s', 8], ['f', 16], ['t', 128], ['d', 64], ['h', 32]];

/**
 * Reisegelände der Szene. Liefert { step (px je Zelle), cols, rows, codes (Zeichenkette, zeilenweise) }.
 */
export function regionTerrain(scene) {
  const W = (scene.cols || 0) * 70;
  const H = (scene.rows || 0) * 70;
  const hexPx = Number(scene.region?.hexPx) || 186;
  const step = Math.max(8, Math.round(hexPx / 4));
  const cols = Math.max(1, Math.ceil(W / step));
  const rows = Math.max(1, Math.ceil(H / step));
  const n = cols * rows;
  const bits = new Uint8Array(n);
  const water = new Uint8Array(n);
  const cx = (i) => (i + 0.5) * step;
  const cy = (j) => (j + 0.5) * step;

  /** Vieleck auf die Zellmitten legen (gerade/ungerade); fn(Zelle). */
  const poly = (pts, fn) => {
    if (!pts || pts.length < 3) return;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const p of pts) (y0 = Math.min(y0, p[1])), (y1 = Math.max(y1, p[1]));
    const xs = [];
    const m = pts.length;
    for (let j = Math.max(0, Math.floor(y0 / step - 0.5)); j <= Math.min(rows - 1, Math.ceil(y1 / step)); j++) {
      const y = cy(j);
      xs.length = 0;
      for (let k = 0; k < m; k++) {
        const a = pts[k];
        const b = pts[(k + 1) % m];
        if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil(xs[k] / step - 0.5));
        const i1 = Math.min(cols - 1, Math.floor(xs[k + 1] / step - 0.5));
        for (let i = i0; i <= i1; i++) fn(j * cols + i);
      }
    }
  };
  /** Zellen, deren Mitte höchstens r vom Linienzug entfernt liegt. */
  const line = (pts, r, fn) => {
    if (!pts?.length) return;
    const seg = pts.length === 1 ? [[pts[0], pts[0]]] : pts.slice(1).map((p, k) => [pts[k], p]);
    for (const [a, b] of seg) {
      const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - r) / step));
      const i1 = Math.min(cols - 1, Math.floor((Math.max(a[0], b[0]) + r) / step));
      const j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - r) / step));
      const j1 = Math.min(rows - 1, Math.floor((Math.max(a[1], b[1]) + r) / step));
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const L2 = dx * dx + dy * dy || 1;
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const px = cx(i);
          const py = cy(j);
          let t = ((px - a[0]) * dx + (py - a[1]) * dy) / L2;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ex = a[0] + dx * t - px;
          const ey = a[1] + dy * t - py;
          if (ex * ex + ey * ey <= r * r) fn(j * cols + i);
        }
      }
    }
  };
  /** Ellipse um (x, y). */
  const ellipse = (x, y, rx, ry, fn) => {
    for (let j = Math.max(0, Math.floor((y - ry) / step)); j <= Math.min(rows - 1, Math.floor((y + ry) / step)); j++) {
      for (let i = Math.max(0, Math.floor((x - rx) / step)); i <= Math.min(cols - 1, Math.floor((x + rx) / step)); i++) {
        if (((cx(i) - x) / rx) ** 2 + ((cy(j) - y) / ry) ** 2 <= 1) fn(j * cols + i);
      }
    }
  };
  /** Beliebige Form (Füllbereich, Bodenfläche, Wasser). */
  const shape = (s, fn, rMin = 0) => {
    if (!s) return;
    if (s.k === 'poly') poly(s.pts, fn);
    else if (s.k === 'rect') poly([[s.x, s.y], [s.x + s.w, s.y], [s.x + s.w, s.y + s.h], [s.x, s.y + s.h]], fn);
    else if (s.k === 'ellipse') ellipse(s.cx, s.cy, Math.max(1, s.rx), Math.max(1, s.ry), fn);
    else if (s.pts) line(s.pts, Math.max(rMin, s.r || 0), fn);
  };
  /** Zellen, durch die der Linienzug läuft (dicht abgetastet). */
  const trace = (pts, fn) => {
    if (!pts?.length) return;
    const put = (x, y) => {
      const i = Math.floor(x / step);
      const j = Math.floor(y / step);
      if (i >= 0 && j >= 0 && i < cols && j < rows) fn(j * cols + i);
    };
    put(pts[0][0], pts[0][1]);
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1];
      const b = pts[k];
      const m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (step / 4)));
      for (let q = 1; q <= m; q++) put(a[0] + ((b[0] - a[0]) * q) / m, a[1] + ((b[1] - a[1]) * q) / m);
    }
  };
  /** Wie trace, aber lückenlos über Kanten verbunden: bei diagonalem Schritt auch eine Nachbarzelle (sonst ließe sich
   * der Fluss schräg zwischen zwei Zellen hindurch queren). */
  const traceTight = (pts, fn) => {
    let pi = -1;
    let pj = -1;
    const put = (x, y) => {
      const i = Math.floor(x / step);
      const j = Math.floor(y / step);
      if (i === pi && j === pj) return;
      if (pi >= 0 && i !== pi && j !== pj) {
        const si = Math.min(cols - 1, Math.max(0, i));
        const sj = Math.min(rows - 1, Math.max(0, pj));
        fn(sj * cols + si);
      }
      pi = i;
      pj = j;
      if (i >= 0 && j >= 0 && i < cols && j < rows) fn(j * cols + i);
    };
    if (!pts?.length) return;
    put(pts[0][0], pts[0][1]);
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1];
      const b = pts[k];
      const m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (step / 6)));
      for (let q = 1; q <= m; q++) put(a[0] + ((b[0] - a[0]) * q) / m, a[1] + ((b[1] - a[1]) * q) / m);
    }
  };
  const set = (b) => (c) => (bits[c] |= b);
  const clr = (b) => (c) => (bits[c] &= ~b);

  // Wasser in Reihenfolge (Radierer nehmen weg, was vor ihnen kam); schmale Flüsse zählen nicht
  for (const s of scene.water || []) {
    const wide = s.k !== 'brush' || (s.r || 0) >= WIDE_RIVER;
    if (s.sub) shape(s, (c) => (water[c] = 0));
    else if (wide) {
      shape(s, (c) => (water[c] = 1));
      // Fluss: jede Zelle, durch die er läuft (dicht abgetastet, lückenlos)
      if (s.k === 'brush' && s.pts?.length > 1) traceTight(s.pts, (c) => (water[c] = 1));
    }
  }
  for (let c = 0; c < n; c++) if (water[c]) bits[c] |= BIT.w;
  // Bodenflächen (Farbzonen) in Reihenfolge
  const G = { snow: BIT.t, ruin: BIT.d, mud: BIT.s, gravel: BIT.h };
  for (const s of scene.grounds || []) {
    if (s.sub) {
      shape(s, clr(BIT.t | BIT.d | BIT.s | BIT.h));
      continue;
    }
    if (G[s.g]) shape(s, set(G[s.g]));
  }
  // Füllbereiche
  for (const f of scene.fills || []) {
    const b = FOREST_FILLS.has(f.kind) ? BIT.f : f.kind === 'rgSwampland' || f.kind === 'swamp' ? BIT.s : f.kind === 'rgDesert' ? BIT.d : f.kind === 'rgTundraland' ? BIT.t : f.kind === 'rgRange' ? BIT.m : f.kind === 'rgHills' ? BIT.h : 0;
    if (b) shape(f.shape, set(b));
  }
  // Symbole
  for (const o of scene.objects || []) {
    const sz = SIZE[o.t];
    if (!sz) continue;
    const s = o.s || 1;
    // um eine halbe Zelle größer: jede Zelle, die das Symbol berührt, zählt
    const w = sz[0] * s + step * 0.7;
    const h = sz[1] * s + step * 0.7;
    if (MOUNT_OBJ.has(o.t)) ellipse(o.x, o.y + h * 0.15, w * 0.46, h * 0.46, set(BIT.m));
    else if (o.t === 'rgHill') ellipse(o.x, o.y, w * 0.7, h * 1.4, set(BIT.h));
    else if (FOREST_OBJ.has(o.t)) ellipse(o.x, o.y, w * 0.5, h * 0.55, set(BIT.f));
    else if (o.t === 'rgMarsh') ellipse(o.x, o.y, w * 0.8, h * 1.2, set(BIT.s));
    else if (o.t === 'rgDunes') ellipse(o.x, o.y, w * 0.7, h * 1.2, set(BIT.d));
    else if (o.t === 'rgTundra') ellipse(o.x, o.y, w * 0.8, h * 1.4, set(BIT.t));
  }
  // Straßen und Wege (Grenzen sind keine Wege); Brücken, Furten, Fähren
  for (const s of [...(scene.roads || []), ...(scene.paths || []).filter((p) => p.kind !== 'border')]) {
    if (s.sub) line(s.pts, Math.max(step * 0.5, s.r || 0), clr(BIT.r));
    else trace(s.pts, set(BIT.r));
  }
  // Übergänge: Brücke, Furt, Fähre – und Orte (die Straße quert den Fluss in der Stadt)
  const cross = new Uint8Array(n);
  for (const o of scene.objects || []) {
    const k = o.place?.kind;
    if (k === 'bridge' || k === 'ford' || k === 'ferry' || o.t === 'rgBridge' || o.t === 'rgFord') ellipse(o.x, o.y, step * 0.75, step * 0.75, (c) => (cross[c] = 1));
    else if (o.settle) {
      // jede Zelle, die den Ort (und seine Stadtbrücke) berührt
      const r = Math.max(step * 0.75, (SETTLE_R[o.t] || 30) * (o.s || 1)) + step * 0.71;
      ellipse(o.x, o.y, r, r, (c) => (cross[c] = 1));
    }
  }
  let codes = '';
  for (let c = 0; c < n; c++) {
    const b = bits[c];
    let ch = 'o';
    if (b & BIT.w) ch = b & BIT.r && cross[c] ? 'r' : 'w';
    else if (b & BIT.r) ch = 'r';
    else {
      for (const [k, v] of ORDER) {
        if (b & v) {
          ch = k;
          break;
        }
      }
    }
    codes += ch;
  }
  return { step, cols, rows, codes };
}
