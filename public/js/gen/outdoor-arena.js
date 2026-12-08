// Kartenbauer, Generator „outdoor“, Art „arena“. Regeln aus der Recherche (Amphitheater von Rom, Pompeji, Caerleon,
// Gladiatorenschulen):
// - Kampfplatz als Ellipse 1,4–1,8 : 1 (kleine Kampfgruben rund), Sandboden, eine Stufe unter dem Umland
// - Podiumsmauer zwei bis drei Felder hoch (Höhenstufe 2 über dem Sand, oben Brüstung), dahinter die Ränge (Stufe 2
//   und 3, steigend nach außen), Sitzstufen zwei Reihen je Feld, durch Treppen in Keile geteilt; Ehrenloge an der
//   kurzen Achse
// - zwei Haupttore an der langen Achse (Triumph- und Todestor, dahinter Gang mit Zellen bzw. Kapelle), Seitentore an der
//   kurzen Achse; in die Ränge nur über Treppen von außen
// - Boden: 4–8 Hindernisse symmetrisch (Säulen, niedrige Mauern, Gruben, Falltüren), mindestens 60 % frei, keins
//   näher als drei Felder an einem Tor; Glanzstücke: Falltüren mit Aufzügen und Untergeschoss, Tierkäfige,
//   Stachelgruben, Wassergraben
// - Klein (S): Kampfgrube im Hof – runde Grube, Geländer, Bänke ringsum, Käfige, Wetttisch, Palisade mit Tor
import { CELL } from '../mb-geom.js';
import { clamp, lerp, deg } from './outdoor-geo.js';
import { rockCluster, decorAt, F } from './outdoor-nature.js';
import { dusk, night } from './outdoor-arch.js';
import { HALF, snap, snapH, ellK, ellipsePts, walkLine, wallChain, zoneEllipse, levelFrom, groundFn, pathLine } from './outdoor-works.js';

const C = CELL;
const SZ = { S: 0, M: 1, L: 2 };

export const ARENA = {
  dims: { S: [[26, 22], [28, 22]], M: [[42, 34], [44, 33]], L: [[56, 44], [58, 42]] },
  // der Sandboden ist bewusst weit offen
  open: [0.3, 0.86],
  nature: { mesas: false, meadow: 0.25, cliffRocks: 0, rocks: 0.3, deadfall: 0.3, belt: 0.5, openCover: false },
  layout(w) {
    const sz = SZ[w.p.size] ?? 1;
    // Mitte auf dem Raster: die Achsen laufen genau durch die Mitten der Torgänge (3 bzw. 2 Felder breit), so passen
    // Ober- und Untergeschoss (Falltüren, Aufzugskammern, Treppen) aufeinander
    const A = { sz, cx: Math.round(w.W / 2 / C + w.rnd(-0.5, 0.5)) * C, cy: (Math.round(w.H / 2 / C + w.rnd(-0.4, 0.4)) + 0.5) * C };
    // Barrikade (Glanzstück) nur, wo man um sie herumkommt
    w.barricadeCheck = true;
    w.ar = A;
    if (sz === 0) {
      // Kampfgrube: fast rund, 9–12 Felder
      A.rx = w.rnd(4.6, 5.8) * C;
      A.ry = A.rx * w.rnd(0.78, 0.92);
      A.D = 0;
    } else {
      const ratio = w.rnd(1.45, 1.7);
      A.ry = (sz === 1 ? w.rnd(7.4, 8.4) : w.rnd(11, 12.4)) * C;
      A.rx = A.ry * ratio;
      A.D = (sz === 1 ? 5 : 7) * C;
      // Gänge der Tore (lange Achse: Haupttore mit Zellen, kurze Achse: Seitentore)
      A.mainHalf = 1.5 * C;
      A.sideHalf = 1 * C;
      A.cellBand = 3.5 * C;
    }
    const { cx, cy, rx, ry, D } = A;
    // Sandboden eine Stufe unter dem Umland (Grundstufe 1 überall sonst)
    const inGate = (x, y, m = 0) => sz > 0 && ((Math.abs(y - cy) < A.cellBand + m && Math.abs(x - cx) > rx * 0.86) || (Math.abs(x - cx) < A.sideHalf + m && Math.abs(y - cy) > ry * 0.86));
    levelFrom(w, (x, y) => {
      const k = ellK(x, y, cx, cy, rx, ry);
      let v = ((k - 1) * Math.min(rx, ry)) / 35;
      // Torgänge auf Höhe des Sandbodens (die Gänge sind Räume)
      if (inGate(x, y) && ellK(x, y, cx, cy, rx + D + 0.4 * C, ry + D + 0.4 * C) < 1) v = Math.min(v, -0.5);
      return v;
    }, 1);
    if (sz > 0) {
      // Ränge: Stufe 2 vom Podium bis zum äußeren Rand, Stufe 3 die äußere Hälfte
      const ring = (dIn) => (x, y) => {
        if (inGate(x, y, 0.15 * C)) return -1;
        const ko = ellK(x, y, cx, cy, rx + D, ry + D);
        const ki = ellK(x, y, cx, cy, rx + dIn, ry + dIn);
        return Math.min(((1 - ko) * (ry + D)) / 35, ((ki - 1) * (ry + dIn)) / 35);
      };
      levelFrom(w, ring(0), 2);
      levelFrom(w, ring(D / 2), 3);
    }
    // Sperrfläche: Arena samt Rängen (Wald und Streuzeug bleiben draußen)
    zoneEllipse(w, cx, cy, rx + D + (sz === 0 ? 3.4 : 0.8) * C, ry + D + (sz === 0 ? 3.4 : 0.8) * C, 'arena');
    w.forestBase = (x, y) => (ellK(x, y, cx, cy, rx + D + 4 * C, ry + D + 4 * C) < 1 ? -1 : 0.25 + (w.noise(x / 280, y / 280) - 0.5) * 0.8);
    w.forestShare = sz === 0 ? 0.18 : 0.1;
  },
  ways(w) {
    const A = w.ar;
    const { cx, cy, rx, ry, D, sz } = A;
    if (sz === 0) return pitWays(w, A);
    // Straße vor den Haupttoren bis an die Kartenränder, Ringweg um das Bauwerk
    for (const sg of [-1, 1]) {
      const x0 = cx + sg * (rx + D + 0.2 * C);
      const pts = [[x0, cy], [x0 + sg * 2.4 * C, cy + w.rnd(-0.6, 0.6) * C], [sg < 0 ? -80 : w.W + 80, cy + w.rnd(-2, 2) * C]];
      w.paths.push({ pts, r: 52 });
      w.routes.push({ pts, r: 52, kind: 'road', ends: [pts[0], pts[2]] });
    }
    const ring = ellipsePts(cx, cy, rx + D + 1.3 * C, ry + D + 1.3 * C, 72);
    w.paths.push({ pts: [...ring, ring[0]], r: 38 });
    // Seitentore: kurzer Weg hinaus
    for (const sg of [-1, 1]) {
      const y0 = cy + sg * (ry + D + 0.1 * C);
      pathLine(w, [[cx, y0], [cx, y0 + sg * 1.4 * C]], 34);
    }
    // Torgänge innen: Weg durch den Gang (damit die Stufenkanten an den Toren Rampen sind)
    for (const sg of [-1, 1]) pathLine(w, [[cx + sg * (rx - 0.6 * C), cy], [cx + sg * (rx + D + 0.6 * C), cy]], 46);
    for (const sg of [-1, 1]) pathLine(w, [[cx, cy + sg * (ry - 0.6 * C)], [cx, cy + sg * (ry + D + 0.6 * C)]], 30);
    w.way = null;
  },
  props(w) {
    const A = w.ar;
    if (A.sz === 0) return pitProps(w, A);
    const sp = new Set(w.p.set_pieces || []);
    sand(w, A);
    gates(w, A);
    stands(w, A);
    A.chan = sp.has('water_channel');
    floorDressing(w, A, sp);
    if (sp.has('beast_cages') || A.sz === 2) beastCages(w, A);
    if (A.chan) waterChannel(w, A);
    if (sp.has('hypogeum')) hypogeum(w, A);
    outside(w, A);
  },
  finish(w) {
    const A = w.ar;
    if (!dusk(w)) return;
    // Fackeln auf der Brüstung: hell am Rand, die Mitte bleibt im Halbdunkel
    const n = A.sz === 0 ? 4 : night(w) ? 10 : 6;
    for (let i = 0; i < n; i++) {
      const t = (i / n) * 6.2832 + 0.3;
      const x = A.cx + Math.cos(t) * (A.rx + 0.45 * C);
      const y = A.cy + Math.sin(t) * (A.ry + 0.45 * C);
      if (Math.abs(y - A.cy) < 2 * C || Math.abs(x - A.cx) < 1.6 * C) continue;
      w.put('torch', x, y, { s: 0.85, fn: {}, foot: [[x, y, 4]] });
    }
  },
};

// --- Amphitheater ---------------------------------------------------------------------------------------------------------
/** Sandboden: Trampelboden über die ganze Ellipse, ein paar Flecken (Blut, Spuren). */
function sand(w, A) {
  const { cx, cy, rx, ry } = A;
  groundFn(w, (x, y) => ((1 - ellK(x, y, cx, cy, rx - 4, ry - 4)) * ry) / 35, 'dirt');
  for (let i = 0; i < 3 + A.sz * 2; i++) {
    const t = w.R() * 6.283;
    const k = Math.sqrt(w.R()) * 0.7;
    const x = cx + Math.cos(t) * rx * k;
    const y = cy + Math.sin(t) * ry * k;
    if (w.has('spill') && w.R() < 0.5) w.put('spill', x, y, { s: w.rnd(0.8, 1.3), rot: w.int(360), foot: [[x, y, 6]], fn: {} });
  }
}

/** Torbauten: Gang durch die Ränge (Raum), Fallgitter zum Sand; an einem Haupttor Zellen, am anderen eine Kapelle. */
function gates(w, A) {
  const { cx, cy, rx, ry, D } = A;
  A.gateAt = [];
  for (const sg of [-1, 1]) {
    // Haupttor an der langen Achse
    const half = A.mainHalf;
    // auf ganze Felder gelegt (Türen sitzen dann mittig vor einem Feld)
    const xs = snap(cx + sg * rx * Math.sqrt(1 - (half / ry) ** 2));
    const xe = snap(cx + sg * (rx + D + 0.4 * C));
    const x0 = Math.min(xs, xe);
    const x1 = Math.max(xs, xe);
    const y0 = snap(cy - half);
    w.room(x0, y0, x1 - x0, 2 * half, 'stone');
    w.opening('gate', xs, y0 + half, HALF, 140);
    w.opening('gate', xe, y0 + half, HALF, 140);
    w.put('portcullis', xs - sg * 0.35 * C, y0 + half, { rot: 90, s: 1.55, foot: [[xs, y0 + half, 6]], fn: {} });
    A.gateAt.push([xs, y0 + half]);
    (A.mainG ||= {})[sg] = { xs, xe, y0, half };
    // Zellen (2 × 2) beiderseits des Gangs, an einem Tor die Kapelle (Todestor) und die Waffenkammer
    const death = sg > 0;
    const n = Math.max(1, Math.floor((x1 - x0 - 0.6 * C) / (2 * C)));
    for (const side of [-1, 1]) {
      for (let i = 0; i < n; i++) {
        const cxx = sg > 0 ? x0 + 0.5 * C + i * 2 * C : x1 - 0.5 * C - (i + 1) * 2 * C;
        const cyy = side < 0 ? y0 - 2 * C : y0 + 2 * half;
        w.room(cxx, cyy, 2 * C, 2 * C, 'stone');
        const dy = side < 0 ? y0 : y0 + 2 * half;
        const role = death && i === 0 && side < 0 ? 'shrine' : death && i === 0 ? 'armory' : 'cell';
        w.opening('door', cxx + (sg > 0 ? 0.5 : 1.5) * C, dy, 0, 70, role === 'cell' && w.R() < 0.5 ? { locked: true } : {});
        const mx = cxx + C;
        const my = cyy + C + side * 0.2 * C;
        if (role === 'shrine') {
          w.put('shrine', mx, my + side * 0.25 * C, { rot: side < 0 ? 0 : 180, s: 0.9, fn: { block: 1, cover: true } });
          w.put('candles', mx - 0.6 * C, my, { fn: {}, foot: [[mx, my, 4]] });
          w.put(w.any('bier', 'coffin'), mx + 0.55 * C, my, { rot: 0, s: 0.7, fn: { cover: true } });
        } else if (role === 'armory') {
          w.put('weaponRack', mx, cyy + (side < 0 ? 0.35 : 1.65) * C, { rot: side < 0 ? 0 : 180, s: 0.85, fn: { block: 1, cover: true } });
          w.put(w.any('armorStand', 'barrel'), mx - 0.5 * C, my, { fn: { block: 1, cover: true } });
        } else {
          w.put(w.R() < 0.5 ? 'bedroll' : 'chains', mx + w.rnd(-0.3, 0.3) * C, cyy + (side < 0 ? 0.55 : 1.45) * C, { rot: 90, s: 0.8, fn: {} });
          if (w.R() < 0.4) w.put('bones', mx + 0.5 * C, my, { s: 0.6, rot: w.int(360), fn: {} });
        }
      }
    }
    // Seitentor an der kurzen Achse (Gang ohne Zellen)
    const sh = A.sideHalf;
    const ys = snap(cy + sg * ry * Math.sqrt(1 - (sh / rx) ** 2));
    const ye = snap(cy + sg * (ry + D + 0.4 * C));
    const sx = snap(cx - sh);
    w.room(sx, Math.min(ys, ye), 2 * sh, Math.abs(ye - ys), 'stone');
    w.opening('gate', sx + sh, ys, 0, 140);
    w.opening('gate', sx + sh, ye, 0, 140);
    A.gateAt.push([sx + sh, ys]);
    (A.sideG ||= {})[sg] = { sx, ys, ye, sh };
  }
}

/** Ränge: Sitzstufen in Ringen (Stufe 2 und 3), Treppen als Gänge dazwischen, Brüstung am Podium, Ehrenloge. */
function stands(w, A) {
  const { cx, cy, rx, ry, D } = A;
  const gate = (x, y, m) => (Math.abs(y - cy) < A.cellBand + m && Math.abs(x - cx) > rx * 0.86) || (Math.abs(x - cx) < A.sideHalf + m && Math.abs(y - cy) > ry * 0.86);
  // Treppen (Gänge): in festen Winkeln, symmetrisch
  const nSt = A.sz === 2 ? 12 : 8;
  const stairA = Array.from({ length: nSt }, (_, i) => ((i + 0.5) / nSt) * 6.2832);
  const seat = w.any('seatRows', 'bench');
  const base = seat === 'seatRows' ? 140 : 216;
  const rows = Math.round(D / C);
  for (let r = 0; r < rows; r++) {
    const d = (r + 0.5) * C;
    const ex = rx + d;
    const ey = ry + d;
    const meanR = Math.sqrt(ex * ey);
    const taper = (meanR + 0.5 * C) / (meanR - 0.5 * C);
    const v = clamp(Math.round((taper - 1) / 0.04), 0, 7);
    // Ring fein abtasten, gesperrt: Torgänge und Treppengänge (je gut ein Feld breit); freie Bögen gleichmäßig füllen
    const N = 720;
    const pts = ellipsePts(cx, cy, ex, ey, N);
    const free = pts.map(([x, y], i) => !gate(x, y, 0.3 * C) && !stairA.some((a) => Math.abs(Math.atan2(Math.sin((i / N) * 6.2832 - a), Math.cos((i / N) * 6.2832 - a))) * meanR < 0.62 * C));
    let i0 = free.indexOf(false);
    if (i0 < 0) i0 = 0;
    for (let k = 0; k < N; ) {
      const i = (i0 + k) % N;
      if (!free[i]) {
        k++;
        continue;
      }
      let len = 0;
      while (len < N && free[(i + len) % N]) len++;
      const run = Array.from({ length: len + 1 }, (_, j) => pts[(i + j) % N]);
      const L = walkLine(run, C, false);
      const n = Math.max(1, Math.floor(L.total / (2 * C)) + (L.total / (2 * C) - Math.floor(L.total / (2 * C)) > 0.35 ? 1 : 0));
      const seg = L.total / n;
      if (L.total > 0.9 * C) {
        for (let j = 0; j < n; j++) {
          const q = L.at((j + 0.5) * seg);
          const sc = (seg + 4) / base;
          w.put(seat, q.x, q.y, { rot: deg(q.a), s: Math.round(sc * 100) / 100, v: seat === 'seatRows' ? v + 8 * (r % 2) : 0, foot: [[q.x, q.y, 6]], fn: { cover: true } });
        }
      }
      k += len;
    }
  }
  // Treppen radial vom Podium nach außen; außen eine Treppe hinab auf die Straße
  stairA.forEach((t, i) => {
    const ux = Math.cos(t);
    const uy = Math.sin(t);
    const at = (d) => [cx + ux * (rx + d), cy + uy * (ry + d)];
    const p0 = at(0.4 * C);
    if (gate(p0[0], p0[1], 0.8 * C)) return;
    // Steinstufen je Rang (ein Feld breit), Bildoberseite nach außen (bergauf)
    const st = w.any('steps', 'stairs');
    const n = Math.round(D / C);
    for (let k = 0; k < n; k++) {
      const [x, y] = at((k + 0.5) * C);
      w.put(st, x, y, { rot: deg(Math.atan2(uy * rx, ux * ry)) + 90, v: 0, s: st === 'steps' ? 1 : 0.6, foot: [[x, y, 8]], fn: {} });
    }
    const a = at(0.8 * C);
    const b = at(D + 1.1 * C);
    w.walkLinks.push([a[0], a[1], b[0], b[1], 34]);
    if (i % 2 === 0) {
      const [x, y] = at(D + 0.65 * C);
      w.put('stairs', x, y, { rot: deg(Math.atan2(uy * rx, ux * ry)) - 90, s: 0.75, foot: [[x, y, 8]], fn: {} });
    }
  });
  // Brüstung auf der Podiumsmauer und Außenmauer oben auf dem obersten Rang (unterbrochen an den Toren)
  const rim = ellipsePts(cx, cy, rx + 0.28 * C, ry + 0.28 * C, 120);
  const gaps = A.gateAt.map(([x, y]) => [x, y, (Math.abs(y - cy) < C ? A.cellBand : A.sideHalf + 0.5 * C) + 0.2 * C]);
  wallChain(w, rim, { t: w.any('lowWall', 'fence'), seg: 140, gaps, v: 1, thick: 24, fn: { cover: true } });
  const outer = ellipsePts(cx, cy, rx + D - 0.22 * C, ry + D - 0.22 * C, 160);
  const og = [];
  for (const sg of [-1, 1]) og.push([cx + sg * (rx + D), cy, A.cellBand + 0.3 * C], [cx, cy + sg * (ry + D), A.sideHalf + 0.6 * C]);
  stairA.forEach((t, i) => i % 2 === 0 && og.push([cx + Math.cos(t) * (rx + D), cy + Math.sin(t) * (ry + D), 0.55 * C]));
  wallChain(w, outer, { t: w.any('lowWall', 'fence'), seg: 140, gaps: og, v: 1, thick: 24, fn: { cover: true } });
  // Ehrenloge an der kurzen Achse (neben dem Seitentor), mit Baldachin
  const sgb = w.R() < 0.5 ? -1 : 1;
  const bx = cx + 3.2 * C * (w.R() < 0.5 ? -1 : 1);
  const by = cy + sgb * (ry * Math.sqrt(1 - ((bx - cx) / rx) ** 2) + 1.2 * C);
  const box = w.any('imperialBox', 'throne');
  w.put(box, bx, by, { rot: sgb < 0 ? 0 : 180, s: box === 'imperialBox' ? 1 : 1.2, fn: { block: 1, cover: true }, foot: [[bx, by, 1.2 * C]] });
  w.notes.focal = [bx, by];
}

/** Hindernisse auf dem Sand: symmetrisch zur kleinen Achse (und oft zur großen), frei vor den Toren. */
function floorDressing(w, A, sp) {
  const { cx, cy, rx, ry } = A;
  const kinds = [
    [w.any('rnColumn', 'pillar'), 1, { block: 1, cover: true }],
    [w.any('lowWall', 'rnWallLow', 'barricade'), w.has('lowWall') ? 1.5 : 1, { block: 1, cover: true }],
    ['pit', 1, { block: 1 }],
    [w.any('rnColumnStump', 'pillarBroken'), 1, { block: 1, cover: true }],
  ];
  if (sp.has('spike_pits')) kinds.push(['spikes', 1, { diff: 1 }], ['pit', 1, { block: 1 }]);
  const n = A.sz === 2 ? 4 : 3;
  const both = w.R() < 0.6;
  const placed = [];
  const rim = A.chan ? 3.1 * C : 0.9 * C;
  const okAt = (x, y, r) => ellK(x, y, cx, cy, rx - r - rim, ry - r - rim) < 1 && A.gateAt.every(([gx, gy]) => Math.hypot(gx - x, gy - y) > 3.4 * C) && placed.every(([px, py]) => Math.hypot(px - x, py - y) > 2.4 * C);
  // Mitte: ein Blickpunkt (Säule, Statue, Hügel mit Baum) – oder frei
  if (w.R() < 0.55) {
    const t = w.pick([w.any('statue', 'pillar'), w.any('rnColumn', 'pillar')]);
    w.put(t, cx, cy, { s: 1.1, fn: { block: 1, cover: true }, foot: [[cx, cy, 0.6 * C]] });
    placed.push([cx, cy]);
  }
  // Falltüren der Aufzüge (Hypogäum): genau über den Aufzugskammern unten (hypoPlan), spiegelbildlich
  if (sp.has('hypogeum')) {
    const t = w.any('liftTrapdoor', 'trapdoor');
    A.lifts = [];
    for (const [k, dy] of hypoLifts(A)) {
      const pts = [[cx - k, cy + dy], [cx + k, cy + dy]];
      if (!pts.every(([x, y]) => okAt(x, y, C))) continue;
      for (const [x, y] of pts) {
        w.put(t, x, y, { v: placed.length % 3 === 0 ? 1 : 0, fn: {}, foot: [[x, y, 0.7 * C]] });
        placed.push([x, y]);
        A.lifts.push([x, y]);
      }
    }
  }
  for (let k = 0, tries = 0; k < n && tries < 40; tries++) {
    const [t, s, fn] = kinds[w.int(kinds.length)];
    const px = cx + w.rnd(0.18, 0.72) * rx;
    const py = cy + (both ? w.rnd(0.2, 0.7) : w.rnd(-0.6, 0.6)) * ry;
    const rot = w.R() < 0.5 ? 0 : 90;
    const [bw, bh] = w.size(t);
    const r = (Math.max(bw, bh) * s) / 2;
    const mir = [[px, py], [2 * cx - px, py]];
    if (both) mir.push([px, 2 * cy - py], [2 * cx - px, 2 * cy - py]);
    if (!mir.every(([x, y]) => okAt(x, y, r))) continue;
    for (const [x, y] of mir) {
      w.put(t, x, y, { s, rot, v: w.int(4), fn, foot: [[x, y, r * 0.7]] });
      placed.push([x, y]);
    }
    k++;
  }
}

/** Tierkäfige auf dem Sand an der Podiumsmauer, Tür zur Mitte. */
function beastCages(w, A) {
  const { cx, cy, rx, ry } = A;
  const t = w.any('beastCage', 'cage');
  for (const sg of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const ang = Math.atan2(sy * 0.42, sg * 0.9);
      const x = cx + Math.cos(ang) * (rx - 1.15 * C);
      const y = cy + Math.sin(ang) * (ry - 1.15 * C);
      w.put(t, x, y, { rot: deg(ang) + 90, s: t === 'cage' ? 1.3 : 1, fn: { block: 1, cover: true }, foot: [[x, y, 0.9 * C]] });
    }
  }
}

/** Wassergraben: Rinne rund um den Sand nahe der Podiumsmauer, Bohlenbrücken vor den Toren. */
function waterChannel(w, A) {
  const { cx, cy, rx, ry } = A;
  const ring = ellipsePts(cx, cy, rx - 2.4 * C, ry - 2.4 * C, 80);
  w.water.push({ pts: [...ring, ring[0]], r: 0.42 * C });
  w.wet = null;
  w.terrain();
  for (const [gx, gy] of A.gateAt) {
    const t = Math.atan2((gy - cy) / ry, (gx - cx) / rx);
    const x = cx + Math.cos(t) * (rx - 2.4 * C);
    const y = cy + Math.sin(t) * (ry - 2.4 * C);
    const a = Math.atan2(gy - cy, gx - cx);
    w.put('bridge', x, y, { rot: deg(a) + 90, s: 0.5, fn: F.walk(), foot: [[x, y, 6]] });
    w.walkLinks.push([x - Math.cos(a) * 1.1 * C, y - Math.sin(a) * 1.1 * C, x + Math.cos(a) * 1.1 * C, y + Math.sin(a) * 1.1 * C, 40]);
  }
}

/** Lage der Aufzugskammern: [Abstand zur kleinen Achse, Versatz zur großen Achse] (auf halben Feldern). */
function hypoLifts(A) {
  return [[snapH(0.36 * A.rx), -2 * C], [snapH(0.62 * A.rx), 2 * C]];
}

/**
 * Untergeschoss (Hypogäum) als zweites Stockwerk (lowers): Mittelgang unter der großen Achse von Tor zu Tor,
 * Quergänge zu den Seitentoren, Aufzugskammern genau unter den Falltüren im Sand. An jedem Gangende eine Treppe
 * hinauf, oben im Torgang darüber eine Falltür. Alles auf halben Feldern, die Räume grenzen lückenlos aneinander.
 */
function hypogeum(w, A) {
  const { cx, cy } = A;
  const L = { rooms: [], walls: [], openings: [], objects: [], labels: [], cave: [] };
  const room = (x0, y0, x1, y1) => {
    const r = { id: w.uid(), k: 'rect', x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0), floor: 'stone' };
    L.rooms.push(r);
    return r;
  };
  const ob = (t, x, y, rot = 0, s = 1) => w.has(t) && L.objects.push({ id: w.uid(), t, x: Math.round(x), y: Math.round(y), rot: ((Math.round(rot) % 360) + 360) % 360, s, v: w.int(1000) });
  const up = (x, y) => w.put(w.any('trapdoor', 'liftTrapdoor'), x, y, { fn: {}, foot: [[x, y, 6]] });
  // Mittelgang: bis unter die Haupttorgänge, dort Treppen hinauf
  const xw = A.mainG[-1].xs - 1.5 * C;
  const xo = A.mainG[1].xs + 1.5 * C;
  const main = room(xw, cy - C, xo, cy + C);
  for (const sg of [-1, 1]) {
    const x = A.mainG[sg].xs + sg * 0.95 * C;
    ob('stairs', x, cy, sg < 0 ? 270 : 90, 0.8);
    up(x, cy);
  }
  // Quergänge zu den Seitentoren
  for (const sg of [-1, 1]) {
    const ys = A.sideG[sg].ys;
    room(cx - C, sg < 0 ? ys - 1.5 * C : cy + C, cx + C, sg < 0 ? cy - C : ys + 1.5 * C);
    const y = ys + sg * 0.95 * C;
    ob('stairs', cx, y, sg < 0 ? 0 : 180, 0.7);
    up(cx, y);
  }
  // Aufzugskammern unter den Falltüren: Käfig auf der Bühne, Seil, Winde
  for (const [x, y] of A.lifts || []) {
    const r = room(x - C, y - C, x + C, y + C);
    ob(w.any('cage', 'crate'), x, y, 0, 0.9);
    ob('ropeCoil', r.x + 0.35 * C, r.y + 0.35 * C, 0, 0.75);
  }
  ob('lever', cx - 0.6 * C, cy - 0.55 * C, 0, 0.9);
  ob('chains', cx + 2.2 * C, cy + 0.5 * C, 0, 0.8);
  ob('wallTorch', main.x + 2 * C, main.y + 10, 0, 1);
  ob('wallTorch', main.x + main.w - 2 * C, main.y + main.h - 10, 180, 1);
  w.lowers.push(L);
}

/** Draußen: Dächer der Stadt in den Ecken, Bäume, ein paar Stände an der Straße. */
function outside(w, A) {
  const { cx, cy, rx, ry, D } = A;
  if (w.has('roofBlock')) {
    for (const [ex, ey] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      if (w.R() < 0.35) continue;
      const x = ex ? w.W - 2.2 * C : 2.2 * C;
      const y = ey ? w.H - 2.2 * C : 2.2 * C;
      if (ellK(x, y, cx, cy, rx + D + 3.4 * C, ry + D + 3.4 * C) < 1) continue;
      if (!w.ok(x, y, 2 * C, { k: 1 })) continue;
      w.put('roofBlock', x, y, { v: 1 + w.int(2) + 6 * (1 + w.int(2)) + 36 * w.int(4), rot: w.int(4) * 90, fn: { block: 1, cover: true }, foot: [[x, y, 1.7 * C]] });
    }
  }
  for (const sg of [-1, 1]) {
    const x = cx + sg * (rx + D + 2.6 * C);
    const y = cy + (w.R() < 0.5 ? -1 : 1) * 2.4 * C;
    if (w.ok(x, y, 0.9 * C, { k: 1 })) w.put(w.any('stall', 'crate'), x, y, { rot: sg < 0 ? 90 : 270, s: 0.85, fn: { block: 1, cover: true } });
  }
  for (let i = 0; i < 4; i++) rockCluster(w, w.rnd(1, w.cols - 1) * C, w.rnd(1, w.rows - 1) * C, 0.7);
}

// --- Kampfgrube im Hof (S) -------------------------------------------------------------------------------------------------
function pitWays(w, A) {
  // Hof: Palisade rundum mit Tor an einer Seite, Weg hinaus
  const m = 1.4 * C;
  const yard = [m, m, w.W - m, w.H - m];
  A.yard = yard;
  const side = w.int(4);
  A.side = side;
  const g = [[(yard[0] + yard[2]) / 2, yard[1]], [yard[2], (yard[1] + yard[3]) / 2], [(yard[0] + yard[2]) / 2, yard[3]], [yard[0], (yard[1] + yard[3]) / 2]][side];
  const [ox, oy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][side];
  A.gate = { x: g[0], y: g[1], ox, oy };
  const out = [g[0] + ox * 3 * C, g[1] + oy * 3 * C];
  const pts = [[g[0] - ox * 1.5 * C, g[1] - oy * 1.5 * C], g, out];
  w.paths.push({ pts, r: 42 });
  w.routes.push({ pts, r: 42, kind: 'path', ends: [pts[0], out] });
  // Rampe in die Grube auf der Torseite
  const { cx, cy, rx, ry } = A;
  const ra = Math.atan2(oy, ox);
  A.ramp = ra;
  pathLine(w, [[cx + Math.cos(ra) * (rx - 1.6 * C), cy + Math.sin(ra) * (ry - 1.6 * C)], [cx + Math.cos(ra) * (rx + 1.2 * C), cy + Math.sin(ra) * (ry + 1.2 * C)], [g[0] - ox * 1.2 * C, g[1] - oy * 1.2 * C]], 38);
  // zweiter Ausgang: Hintertür auf der Gegenseite
  const b = [[(yard[0] + yard[2]) / 2 + 3 * C, yard[3]], [yard[0], (yard[1] + yard[3]) / 2 + 2 * C], [(yard[0] + yard[2]) / 2 - 3 * C, yard[1]], [yard[2], (yard[1] + yard[3]) / 2 - 2 * C]][side];
  A.back = { x: b[0], y: b[1], ox: -ox, oy: -oy };
  const bo = [b[0] - ox * 2.4 * C, b[1] - oy * 2.4 * C];
  w.paths.push({ pts: [b, bo], r: 26 });
  w.routes.push({ pts: [b, bo], r: 26, kind: 'path', ends: [b, bo] });
  w.way = null;
}

function pitProps(w, A) {
  const { cx, cy, rx, ry } = A;
  const [x0, y0, x1, y1] = A.yard;
  // Palisade um den Hof, Tor und Hintertür
  const g = A.gate;
  const b = A.back;
  const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = corners[i];
    const [bx, by] = corners[(i + 1) % 4];
    const L = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.round(L / (3 * C)));
    for (let k = 0; k < n; k++) w.wall(lerp(ax, bx, k / n), lerp(ay, by, k / n), lerp(ax, bx, (k + 1) / n), lerp(ay, by, (k + 1) / n), 'palisade');
  }
  w.opening('gate', g.x, g.y, g.ox ? HALF : 0, 140);
  w.opening('door', b.x, b.y, b.ox ? HALF : 0, 70);
  // Hofboden zertrampelt, Sand in der Grube
  groundFn(w, (x, y) => ((1 - ellK(x, y, cx, cy, rx + 2.6 * C, ry + 2.6 * C)) * ry) / 35, 'dirt');
  // Geländer am Grubenrand (Lücke an der Rampe), Bänke im Ring dahinter
  const rim = ellipsePts(cx, cy, rx + 0.3 * C, ry + 0.3 * C, 60);
  const ra = A.ramp;
  const gap = [cx + Math.cos(ra) * (rx + 0.3 * C), cy + Math.sin(ra) * (ry + 0.3 * C), 0.9 * C];
  wallChain(w, rim, { t: 'fence', seg: 1.6 * C, gaps: [gap], fn: { cover: true }, thick: 18 });
  for (const d of [1.35, 2.3]) {
    const ring = ellipsePts(cx, cy, rx + d * C, ry + d * C, 80);
    const L = walkLine(ring, 3.4 * C, true);
    for (const q of L.pts) {
      const t = Math.atan2(q.y - cy, q.x - cx);
      if (Math.abs(Math.atan2(Math.sin(t - ra), Math.cos(t - ra))) < 0.55) continue;
      if (w.R() < 0.15) continue;
      w.put('bench', q.x, q.y, { rot: deg(q.a), s: 0.95, foot: [[q.x, q.y, 18]], fn: { cover: true } });
    }
  }
  // Käfige neben der Rampe, Wetttisch nahe dem Tor, Fässer, Stand, Waffen
  const cage = w.any('beastCage', 'cage');
  for (const sg of [-1, 1]) {
    const a = ra + sg * 0.75;
    const x = cx + Math.cos(a) * (rx + 3.6 * C);
    const y = cy + Math.sin(a) * (ry + 3.6 * C);
    if (w.ok(x, y, 0.8 * C, { allow: ['arena'], k: 1, cliff: false })) w.put(cage, x, y, { rot: deg(a) - 90, s: cage === 'cage' ? 1.2 : 1, fn: { block: 1, cover: true } });
  }
  const tx = g.x - g.ox * 3 * C + g.oy * 3.4 * C;
  const ty = g.y - g.oy * 3 * C + g.ox * 3.4 * C;
  if (w.ok(tx, ty, 1.2 * C, { allow: ['arena'], k: 1 })) {
    w.put('tableSquare', tx, ty, { fn: { block: 1, cover: true } });
    for (const [dx, dy] of [[0.95, 0], [-0.95, 0], [0, 0.95]]) w.put('stool', tx + dx * C, ty + dy * C, { fn: {} });
    w.put(w.any('cardsDice', 'candles'), tx, ty, { fn: {}, foot: [[tx, ty, 4]] });
    w.put('chest', tx + 0.2 * C, ty - 0.95 * C, { fn: { block: 1, cover: true } });
  }
  for (const [px, py] of [[x0 + 1.2 * C, y0 + 1.2 * C], [x1 - 1.2 * C, y1 - 1.2 * C], [x1 - 1.2 * C, y0 + 1.2 * C], [x0 + 1.2 * C, y1 - 1.2 * C]]) {
    if (w.R() < 0.4) continue;
    for (let i = 0; i < 3; i++) {
      const x = px + w.rnd(-0.6, 0.6) * C;
      const y = py + w.rnd(-0.6, 0.6) * C;
      if (w.ok(x, y, 32, { allow: ['arena'], k: 1 })) w.put(w.pick(['barrel', 'crate', 'sack', 'hay']), x, y, { rot: w.int(360), fn: F.solid() });
    }
  }
  const wx = g.x - g.ox * 2 * C - g.oy * 3.4 * C;
  const wy = g.y - g.oy * 2 * C - g.ox * 3.4 * C;
  if (w.ok(wx, wy, 0.9 * C, { allow: ['arena'], k: 1 })) w.put('weaponRack', wx, wy, { rot: g.ox ? 90 : 0, fn: F.solid() });
  // in der Grube: Pfosten zum Anketten, ein Blutfleck
  w.put(w.any('rnColumnStump', 'stump'), cx + w.rnd(-0.3, 0.3) * C, cy + w.rnd(-0.3, 0.3) * C, { s: 0.8, fn: { block: 1, cover: true } });
  if (w.has('spill')) w.put('spill', cx + 1.4 * C, cy - 0.8 * C, { s: 1.2, rot: w.int(360), fn: {}, foot: [[cx, cy, 4]] });
  decorAt(w, 'tallGrass', x0 + 0.6 * C, y1 - 0.6 * C, 0.8);
}
