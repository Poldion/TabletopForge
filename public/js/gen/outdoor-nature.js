// Kartenbauer, Generator „outdoor“: Bewuchs und Steine in drei Schichten nach dem Vorbild echter Wälder –
// große Bäume mit Mindestabstand (Poisson), Gruppen aus Büschen und jungen Bäumen am Waldrand (Strauchgürtel), ein
// einzelner mächtiger Baum; Felsgruppen an Hangkanten und Ufern, Windwurf in einer Richtung, Kleinzeug in Gruppen.
import { CELL, chamfer } from '../mb-geom.js';
import { Grid, clamp, lerp, poisson, deg } from './outdoor-geo.js';

// Spielfunktionen der Gegenstände (siehe World.put)
export const F = {
  deadTree: (s) => ({ block: 14 * s, cover: true }),
  thorn: (s) => ({ diff: 44 * s, soft: true }),
  under: (s) => ({ diff: 62 * s, soft: true }),
  reeds: (s) => ({ diff: 36 * s, soft: s >= 0.8 }),
  decor: () => ({}),
  log: () => ({ block: 1, cover: true }),
  stump: (s) => ({ cover: true, diff: 22 * s }),
  solid: () => ({ block: 1, cover: true }),
  walk: () => ({ walk: true }),
  diff: () => ({ diff: 1 }),
};

/** Größe mit schiefer Verteilung: meist klein, ab und zu groß (wie bei echten Beständen). */
const skew = (w, a, b, p = 2) => a + (b - a) * w.R() ** p;

/** Baumart dieser Umgebung (der Kartenbauer zeichnet Palmen, Nadelbäume oder Laubbäume je nach Umgebung). */
function treeScale(w, s) {
  if (w.bio.palms) return s * 0.82;
  return s;
}

/** Ein Baum, wenn Platz ist. kind 'tree' | 'deadTree'. */
export function tree(w, x, y, s, { kind = 'tree', way = 12, k = 1, any = false } = {}) {
  s = treeScale(w, s);
  const trunk = (kind === 'tree' ? 16 : 14) * s;
  if (!w.inMap(x, y)) return null;
  if (w.wetD(x, y) < trunk + 10) return null;
  if (w.wayD(x, y) < trunk + way) return null;
  if (!w.flat(x, y, trunk)) return null;
  if (!any && w.reserved(x, y, trunk)) return null;
  if (!w.clear(x, y, trunk + 8, k)) return null;
  return w.put(kind, x, y, { s, rot: kind === 'tree' ? 0 : Math.floor(w.R() * 360), foot: [[x, y, trunk]], fn: kind === 'tree' ? { block: trunk, cover: true, canopy: 72 * s } : F.deadTree(s) });
}

/** Busch, Dornen, Farn … an einer Stelle, wenn Platz ist. */
export function shrub(w, t, x, y, s, opt = {}) {
  const [bw, bh] = t === 'bush' ? [90, 90] : w.size(t);
  const r = (Math.min(bw, bh) / 2) * s * 0.8;
  if (!w.ok(x, y, r, { water: opt.water || 'no', k: opt.k ?? 0.8, allow: opt.allow, reserve: opt.reserve ?? true })) return null;
  const fn = t === 'bush' ? { diff: 30 * s, soft: s >= 0.75 } : t === 'thornBush' ? F.thorn(s) : t === 'undergrowth' ? F.under(s) : t === 'reeds' || t === 'reedBed' ? F.reeds(s) : F.decor();
  return w.put(t, x, y, { s, rot: t === 'bush' ? 0 : Math.floor(w.R() * 360), foot: [[x, y, r]], fn });
}

// --- Schicht 1: große Bäume ------------------------------------------------------------------------------------------
/** Wald: große Bäume per Poisson-Scheibe, dicht im Kern, lichter zum Rand; ab und zu ein toter Baum. */
export function plantForest(w, { spacing = [150, 112], sizes = [0.82, 1.38], dead = null } = {}) {
  const fd = w.forest;
  const pts = poisson(w.R, 0, 0, w.W, w.H, (x, y) => {
    const v = fd.sample(x, y);
    return v < 0.5 ? 0 : lerp(spacing[0], spacing[1], clamp((v - 0.5) * 2.2, 0, 1));
  });
  const pDead = dead ?? w.bio.dead * 0.07;
  let n = 0;
  for (const [x, y] of pts) {
    const v = fd.sample(x, y);
    const s = skew(w, sizes[0], sizes[1], 1.7) * lerp(0.85, 1, clamp((v - 0.5) * 2, 0, 1));
    if (w.R() < pDead) {
      if (tree(w, x, y, w.rnd(0.6, 0.9), { kind: 'deadTree' })) n++;
    } else if (tree(w, x, y, s)) n++;
  }
  return n;
}

/** Einzelne Bäume auf offener Fläche (Abstand 4–7 Felder), oft mit ein paar Büschen am Fuß. */
export function meadowTrees(w, density = w.bio.meadowTrees, { min = 0.0, max = 0.32 } = {}) {
  if (density <= 0) return;
  const fd = w.forest;
  const pts = poisson(w.R, 0, 0, w.W, w.H, (x, y) => {
    const v = fd.sample(x, y);
    return v >= min && v < max ? lerp(7, 4.2, clamp(density, 0, 1)) * CELL : 0;
  });
  for (const [x, y] of pts) {
    if (w.R() > 0.45 + density * 0.4) continue;
    const t = tree(w, x, y, skew(w, 0.8, 1.3, 1.5), { way: 30 });
    if (!t) continue;
    // ein paar Büsche oder ein Stein am Stamm
    const n = w.int(4);
    for (let i = 0; i < n; i++) {
      const a = w.R() * 6.283;
      const d = w.rnd(60, 115) * t.o.s;
      if (w.R() < 0.2) rockAt(w, x + Math.cos(a) * d, y + Math.sin(a) * d, w.rnd(0.45, 0.8));
      else shrub(w, 'bush', x + Math.cos(a) * d, y + Math.sin(a) * d, w.rnd(0.6, 1));
    }
  }
}

/** Mächtiger Einzelbaum mit freiem Platz darum (Wahrzeichen der Lichtung). */
export function landmarkTree(w, x, y, s = 1.85) {
  // Bäume und Büsche, die im Weg stehen, weichen
  for (const it of w.near(x, y, 80 * s)) if (['tree', 'bush', 'deadTree'].includes(it.o.t)) w.drop(it);
  const t = tree(w, x, y, s, { way: 40, any: true, k: 0.5 });
  if (!t) return null;
  t.tag = 'landmark';
  t.fn.cover = true;
  t.fn.block = 34 * s;
  t.circles = [[x, y, 34 * s]];
  // Wurzeln, Moos und Blumen am Fuß – unter der Krone verborgen, zum Rand hin sichtbar
  for (let i = 0; i < 3; i++) {
    const a = w.R() * 6.283;
    const d = w.rnd(95, 130) * s;
    decorAt(w, w.pick(['flowers', 'tallGrass', 'fern']), x + Math.cos(a) * d, y + Math.sin(a) * d, w.rnd(0.8, 1.1));
  }
  w.notes.focal = w.notes.focal || [x, y];
  return t;
}

// --- Schicht 2: Strauchgürtel und Unterholz ----------------------------------------------------------------------------
/** Abstand zum Wald (in px) für offene Zellen und Tiefe im Wald für Waldzellen. */
export function forestDistance(w) {
  const fd = w.forest;
  const inF = new Uint8Array(fd.a.length);
  const outF = new Uint8Array(fd.a.length);
  for (let p = 0; p < fd.a.length; p++) (inF[p] = fd.a[p] >= 0.5 ? 1 : 0), (outF[p] = 1 - inF[p]);
  const Din = chamfer(inF, fd.gw, fd.gh);
  const Dout = chamfer(outF, fd.gw, fd.gh);
  const g = new Grid(w.W, w.H, fd.res);
  // positiv: Abstand außerhalb zum Wald; negativ: Tiefe im Wald
  for (let p = 0; p < g.a.length; p++) g.a[p] = inF[p] ? -Din[p] * fd.res : Dout[p] * fd.res;
  w.fdist = g;
  return g;
}

/**
 * Strauchgürtel: Gruppen aus 2–6 Büschen und jungen Bäumen in 0–2.5 Feldern vor dem Waldrand, lückig (dort
 * verstecken sich Leute). Dazu Farn und Dornen.
 */
export function edgeBelt(w, density = 1) {
  const D = w.fdist || forestDistance(w);
  const cells = [];
  D.forEach((x, y, p) => {
    if (D.a[p] > -40 && D.a[p] < 2.6 * CELL) cells.push([x, y, D.a[p]]);
  });
  const n = Math.round(cells.length * 0.05 * density * w.bio.bushes);
  for (let i = 0; i < n; i++) {
    const [cx, cy, d] = cells[w.int(cells.length)];
    // lückig: Rauschen entscheidet, wo der Gürtel dicht ist
    if (w.noise2(cx / 220, cy / 220) < 0.42) continue;
    const x = cx + w.rnd(-17, 17);
    const y = cy + w.rnd(-17, 17);
    shrubCluster(w, x, y, d < 70 ? 1.1 : 0.85);
  }
}

/** Gruppe: ein größerer Busch (oder junger Baum), 1–4 kleinere, manchmal Dornen, Farn, Unterholz. */
export function shrubCluster(w, x, y, k = 1, { water = 'no', allow = null } = {}) {
  const desert = w.biome === 'desert';
  const q = w.R();
  let main;
  if (q < 0.2 && !desert) main = tree(w, x, y, w.rnd(0.5, 0.72), { way: 20 });
  else if ((desert && q < 0.4) || (!desert && q < 0.26 && w.R() < 0.35)) main = shrub(w, w.any('thornBush', 'bush'), x, y, w.rnd(0.8, 1.1) * k, { water, allow });
  else if (q < 0.34 && w.has('undergrowth')) main = shrub(w, 'undergrowth', x, y, w.rnd(0.8, 1.1) * k, { water, allow });
  else main = shrub(w, 'bush', x, y, w.rnd(0.9, 1.3) * k, { water, allow });
  if (!main) return null;
  if (w.R() < 0.18) shrub(w, w.any('undergrowth', 'fern'), x + w.rnd(-30, 30), y + w.rnd(-30, 30), w.rnd(0.8, 1.1), { k: 0.3, water, allow });
  const m = 1 + w.int(4);
  for (let i = 0; i < m; i++) {
    const a = w.R() * 6.283;
    const d = w.rnd(45, 105) * k;
    const t = w.R() < 0.22 ? (desert ? 'bush' : 'fern') : desert && w.R() < 0.15 ? 'deadwood' : 'bush';
    shrub(w, t, x + Math.cos(a) * d, y + Math.sin(a) * d, t === 'bush' ? w.rnd(0.55, 0.9) * k : w.rnd(0.8, 1.1), { k: 0.75, water, allow });
  }
  return main;
}

// --- Felsen ----------------------------------------------------------------------------------------------------------
/** Einzelner Fels (frei skaliert), wenn Platz ist. water: wie World.ok. */
export function rockAt(w, x, y, s, { water = 'no', way = true, k = 0.9, allow = null } = {}) {
  const r = 36 * s;
  if (!w.ok(x, y, r, { water, way, k, allow })) return null;
  return w.put('rock', x, y, { s, rot: Math.floor(w.R() * 360), foot: [[x, y, r]], fn: { block: s >= 0.7 ? r * 0.85 : 0, cover: s >= 0.5, diff: s < 0.7 ? r : 0 } });
}

/** Felsgruppe: ein großer (oder eine Felsgruppe), 2–4 kleine, ein paar Kiesel. */
export function rockCluster(w, x, y, k = 1, opt = {}) {
  let main;
  if (w.R() < 0.28 && k >= 0.9) {
    const s = w.rnd(0.85, 1.15) * k;
    main = w.ok(x, y, 62 * s, { water: opt.water || 'no', k: 0.9, allow: opt.allow }) ? w.put('boulders', x, y, { s, rot: Math.floor(w.R() * 360), foot: [[x, y, 62 * s]], fn: { block: 55 * s, cover: true } }) : null;
  } else main = rockAt(w, x, y, w.rnd(1.05, 1.6) * k, opt);
  if (!main) return null;
  const n = 2 + w.int(3);
  for (let i = 0; i < n; i++) {
    const a = w.R() * 6.283;
    const d = w.rnd(55, 110) * k;
    rockAt(w, x + Math.cos(a) * d, y + Math.sin(a) * d, w.rnd(0.38, 0.75) * Math.sqrt(k), { ...opt, k: 0.8 });
  }
  if (w.R() < 0.6) decorAt(w, 'pebbles', x + w.rnd(-70, 70), y + w.rnd(-70, 70), w.rnd(0.8, 1.2));
  if (w.R() < 0.3 && w.biome !== 'desert') decorAt(w, w.pick(['fern', 'tallGrass', 'tallGrass']), x + w.rnd(-80, 80), y + w.rnd(-80, 80), w.rnd(0.8, 1.1));
  return main;
}

/** Stellen an Höhenkanten: [{ x, y, nx, ny }] – (nx, ny) zeigt bergab. */
export function cliffEdges(w, step = 2) {
  const L = w.lvl;
  const out = [];
  for (let j = 1; j < L.gh - 1; j += step) {
    for (let i = 1; i < L.gw - 1; i += step) {
      const p = j * L.gw + i;
      const v = L.a[p];
      let nx = 0;
      let ny = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const u = L.a[p + dy * L.gw + dx];
        if (u < v) (nx += dx), (ny += dy);
      }
      if (!nx && !ny) continue;
      const d = Math.hypot(nx, ny);
      out.push({ x: (i + 0.5) * L.res, y: (j + 0.5) * L.res, nx: nx / d, ny: ny / d, lvl: v });
    }
  }
  return out;
}

/** Felsgruppen an Hangkanten (unten am Fuß und oben am Rand), gehäuft statt gleichmäßig. */
export function cliffRocks(w, per100 = 1.6) {
  const edges = cliffEdges(w);
  if (!edges.length) return;
  const n = Math.round((edges.length / 50) * per100 * w.bio.rocks);
  for (let i = 0; i < n; i++) {
    const e = edges[w.int(edges.length)];
    if (!w.inMap(e.x, e.y, 30)) continue;
    const below = w.R() < 0.65;
    const d = below ? w.rnd(85, 130) : -w.rnd(50, 85);
    rockCluster(w, e.x + e.nx * d, e.y + e.ny * d, w.rnd(0.7, 1.05));
  }
}

/** Felsgruppen verstreut auf offener Fläche (wenige, gehäuft). */
export function scatterRocks(w, count) {
  for (let i = 0, tries = 0; i < count && tries < count * 20; tries++) {
    const x = w.rnd(1, w.cols - 1) * CELL;
    const y = w.rnd(1, w.rows - 1) * CELL;
    if (w.forest.sample(x, y) > 0.6) continue;
    if (rockCluster(w, x, y, w.rnd(0.75, 1.1))) i++;
  }
}

// --- Totholz ---------------------------------------------------------------------------------------------------------
/** Umgestürzter Baum mit Wurzelteller (Ersatz: Stamm), Richtung a (rad), Länge über s. */
export function fallenTree(w, x, y, a, s = 1, { allowWater = false, allow = null, k = 0.8, any = false } = {}) {
  const t = w.any('fallenTree', 'fallenLog');
  const [tw, th] = w.size(t);
  const len = tw * s;
  const r = th * s * 0.32;
  const foot = [];
  const n = Math.max(3, Math.ceil(len / (r * 1.6)));
  for (let i = 0; i < n; i++) {
    const u = -len / 2 + r + ((len - 2 * r) * i) / (n - 1);
    foot.push([x + Math.cos(a) * u, y + Math.sin(a) * u, r]);
  }
  for (const [fx, fy, fr] of foot) {
    if (!w.inMap(fx, fy, -20)) return null;
    if (!allowWater && w.wetD(fx, fy) < fr * 0.3) return null;
    if (w.wayD(fx, fy) < fr * 0.5 && !any) return null;
    if (!w.flat(fx, fy, fr * 0.6)) return null;
    if (!any && w.reserved(fx, fy, fr, allow)) return null;
    if (!w.clear(fx, fy, fr, k, (it) => it.o.t === 'tree' && Math.hypot(it.o.x - fx, it.o.y - fy) > 30)) return null;
  }
  return w.put(t, x, y, { s, rot: deg(a), foot, fn: { block: r, cover: true } });
}

/** Windwurf: 1–3 Stämme je 20 × 20 Felder Wald, alle etwa in Windrichtung (± 30°), dazu Stümpfe. */
export function deadfall(w, per400 = 2) {
  let forest = 0;
  for (const v of w.forest.a) if (v >= 0.5) forest++;
  const sq = (forest * w.forest.res * w.forest.res) / (CELL * CELL);
  const n = Math.max(1, Math.round((sq / 400) * per400 * w.rnd(0.7, 1.3)));
  const D = w.fdist || forestDistance(w);
  for (let i = 0, tries = 0; i < n && tries < n * 60; tries++) {
    const x = w.rnd(0.5, w.cols - 0.5) * CELL;
    const y = w.rnd(0.5, w.rows - 0.5) * CELL;
    const d = D.sample(x, y);
    // am Waldrand und in Lücken gut sichtbar, nicht tief unter dem Kronendach
    if (d < -2.2 * CELL || d > 2 * CELL) continue;
    const a = w.wind + w.rnd(-0.52, 0.52);
    if (fallenTree(w, x, y, a, w.rnd(0.75, 1.1))) {
      i++;
      if (w.R() < 0.5) stumpAt(w, x + w.rnd(-160, 160), y + w.rnd(-160, 160));
    }
  }
}

export function stumpAt(w, x, y, s = null) {
  s = s ?? w.rnd(0.8, 1.25);
  const r = 26 * s;
  if (!w.ok(x, y, r, { k: 0.9 })) return null;
  return w.put('stump', x, y, { s, rot: Math.floor(w.R() * 360), foot: [[x, y, r]], fn: F.stump(s) });
}

// --- Kleinzeug ----------------------------------------------------------------------------------------------------------
/** Kleinteil ohne Spielfunktion (Blumen, Moos, Kiesel, Laub, hohes Gras), darf fast alles überlappen außer Wege. */
export function decorAt(w, t, x, y, s = 1, { onWay = false, water = 'no' } = {}) {
  if (!w.has(t)) return null;
  const [bw, bh] = w.size(t);
  const r = (Math.min(bw, bh) / 2) * s * 0.6;
  if (!w.inMap(x, y, 4)) return null;
  const wd = w.wetD(x, y);
  if (water === 'no' && wd < r * 0.6) return null;
  if (water === 'in' && wd > -r) return null;
  if (!onWay && w.wayD(x, y) < r * 0.6) return null;
  if (!w.flat(x, y, r * 0.5)) return null;
  if (w.reserved(x, y, 0, ['decor']) || w.onWalk(x, y, r * 0.4)) return null;
  // nicht über größere Gegenstände (außer Bäume: unter der Krone darf es liegen)
  if (!w.clear(x, y, r * 0.6, 0.8, (it) => it.o.t === 'tree' && Math.hypot(it.o.x - x, it.o.y - y) > it.fn.block + r * 0.5)) return null;
  return w.put(t, x, y, { s, rot: Math.floor(w.R() * 360), foot: [[x, y, r * 0.6]], fn: F.decor() });
}

/** Kleinzeug in Gruppen: Blumenwiesen, Grasbüschel an Wegrändern, Farn am Waldrand, Moos, Laub, Kiesel, Pilze. */
export function decor(w) {
  const area = w.cols * w.rows;
  const D = w.fdist || forestDistance(w);
  const b = w.bio;
  const groups = (count, fn) => {
    for (let i = 0, tries = 0; i < count && tries < count * 30; tries++) if (fn()) i++;
  };
  // Blumenwiesen: Gruppen von 2–5 Flecken auf offener Fläche
  groups(Math.round((area / 90) * b.flowers), () => {
    const x = w.rnd(0, w.W);
    const y = w.rnd(0, w.H);
    if (D.sample(x, y) < 1.5 * CELL || w.noise(x / 300 + 9, y / 300) < 0.45) return false;
    const n = 2 + w.int(4);
    let ok = 0;
    for (let k = 0; k < n; k++) if (decorAt(w, 'flowers', x + w.rnd(-90, 90), y + w.rnd(-70, 70), w.rnd(0.8, 1.25), {})) ok++;
    return ok > 0;
  });
  // Grasbüschel: an Wegrändern, Felsen und Waldrändern
  if (w.has('tallGrass')) {
    groups(Math.round((area / 26) * b.grass), () => {
      const x = w.rnd(0, w.W);
      const y = w.rnd(0, w.H);
      const wd = w.wayD(x, y);
      const fdv = D.sample(x, y);
      if (!(wd > 6 && wd < 60) && !(fdv > 0 && fdv < 110) && w.R() > 0.25) return false;
      const n = 1 + w.int(3);
      for (let k = 0; k < n; k++) decorAt(w, 'tallGrass', x + w.rnd(-45, 45), y + w.rnd(-45, 45), w.rnd(0.7, 1.15));
      return true;
    });
  }
  // Farn am Waldrand und in Lücken
  if (b.leaves > 0 || w.biome === 'tundra') {
    groups(Math.round((area / 60) * (w.biome === 'desert' ? 0.2 : 1)), () => {
      const x = w.rnd(0, w.W);
      const y = w.rnd(0, w.H);
      const fdv = D.sample(x, y);
      if (fdv > 80 || fdv < -150) return false;
      const n = 2 + w.int(3);
      for (let k = 0; k < n; k++) decorAt(w, 'fern', x + w.rnd(-60, 60), y + w.rnd(-60, 60), w.rnd(0.8, 1.3));
      return true;
    });
  }
  // Moos, Laub, Pilze im Wald (in Lücken sichtbar)
  groups(Math.round(area / 110), () => {
    const x = w.rnd(0, w.W);
    const y = w.rnd(0, w.H);
    const dd = D.sample(x, y);
    if (dd > 40) return false;
    const cold = w.biome === 'tundra' || w.biome === 'desert';
    const t = cold ? 'pebbles' : w.R() < b.leaves * 0.6 ? 'leafPile' : (w.R() < 0.45 || dd > -60) && w.has('mushrooms') ? 'mushrooms' : 'mossPatch';
    return !!decorAt(w, t, x, y, w.rnd(0.8, 1.2));
  });
  // Kiesel an Wegrändern
  groups(Math.round(area / 120), () => {
    const rt = w.routes[w.int(Math.max(1, w.routes.length))];
    if (!rt) return true;
    const p = rt.pts[w.int(rt.pts.length)];
    const a = w.R() * 6.283;
    return !!decorAt(w, 'pebbles', p[0] + Math.cos(a) * (rt.r + 22), p[1] + Math.sin(a) * (rt.r + 22), w.rnd(0.7, 1.1));
  });
  // Zauberwald: Pilzkreise, leuchtende Runensteine
  if (b.magic) {
    groups(2 + w.int(2), () => !!decorAt(w, 'fairyRing', w.rnd(2, w.cols - 2) * CELL, w.rnd(2, w.rows - 2) * CELL, w.rnd(0.9, 1.3)));
  } else if (w.biome !== 'desert' && w.R() < 0.35) {
    groups(1, () => !!decorAt(w, 'fairyRing', w.rnd(2, w.cols - 2) * CELL, w.rnd(2, w.rows - 2) * CELL, w.rnd(0.8, 1)));
  }
}

/** Ufer: Schilfgürtel an ruhigen Stellen, Seerosen, Steine am Prallhang. */
export function banks(w, { reeds = 1, lilies = 1 } = {}) {
  const b = w.bio;
  const L = w.wet;
  if (!L) return;
  const shore = [];
  L.forEach((x, y, p) => {
    const v = L.a[p];
    if (v > -26 && v < 8 && w.inMap(x, y, 10)) shore.push([x, y]);
  });
  if (!shore.length) return;
  const nReeds = Math.round((shore.length / 32) * reeds * b.reeds);
  for (let i = 0; i < nReeds; i++) {
    const [x, y] = shore[w.int(shore.length)];
    if (w.noise(x / 260 + 3, y / 260) < 0.48) continue;
    const n = 2 + w.int(4);
    for (let k = 0; k < n; k++) {
      const t = k === 0 && w.has('reedBed') && w.R() < 0.5 ? 'reedBed' : 'reeds';
      const px = x + w.rnd(-60, 60);
      const py = y + w.rnd(-60, 60);
      const wd = w.wetD(px, py);
      if (wd < -45 || wd > 20) continue;
      shrub(w, t, px, py, w.rnd(0.75, 1.2), { water: 'any', k: 0.6 });
    }
  }
  // Seerosen auf ruhigem, nicht zu tiefem Wasser
  const calm = [];
  L.forEach((x, y, p) => {
    const v = L.a[p];
    if (v < -40 && v > -150 && w.inMap(x, y, 30)) calm.push([x, y]);
  });
  const nLily = ['desert', 'tundra'].includes(w.biome) ? 0 : Math.round((calm.length / 220) * lilies * (w.biome === 'swamp' ? 2 : 1));
  for (let i = 0; i < nLily && calm.length; i++) {
    const [x, y] = calm[w.int(calm.length)];
    if (w.noise2(x / 200, y / 200 + 7) < 0.5) continue;
    for (let k = 0, n = 1 + w.int(3); k < n; k++) decorAt(w, 'lilypads', x + w.rnd(-60, 60), y + w.rnd(-60, 60), w.rnd(0.7, 1.1), { water: 'in', onWay: true });
  }
}

// --- Dichteziele ---------------------------------------------------------------------------------------------------------
const HARD = new Set(['rock', 'boulders', 'fallenTree', 'fallenLog', 'stump', 'logPile', 'ruinWall', 'ruinCorner', 'pillarBroken', 'cairn', 'wagon', 'cart', 'wagonWreck', 'tent', 'tentRound', 'crate', 'barrel', 'logBarricade', 'barricade']);
const SOFT = new Set(['bush', 'thornBush', 'undergrowth', 'reedBed', 'reeds']);
/**
 * Dichteziel je 10 × 10 Felder auf offener Fläche (regelwerk §4): 1–3 harte Deckungen und 2–5 weiche; fehlt etwas,
 * kommen Gruppen dazu (Felsgruppe, Stamm oder Stumpf; Buschgruppe). Ein Block bleibt bewusst frei (offene Fläche).
 */
export function openCover(w, { hard = 1, soft = 2, skip = 1 } = {}) {
  const S = 10 * CELL;
  const ox = -w.rnd(0, S * 0.5);
  const oy = -w.rnd(0, S * 0.5);
  const blocks = [];
  for (let by = oy; by < w.H; by += S) for (let bx = ox; bx < w.W; bx += S) blocks.push([bx, by]);
  const free = new Set();
  for (let i = 0; i < skip && blocks.length > 4; i++) free.add(w.int(blocks.length));
  blocks.forEach(([bx, by], bi) => {
    if (free.has(bi)) return;
    const x0 = Math.max(0, bx);
    const y0 = Math.max(0, by);
    const x1 = Math.min(w.W, bx + S);
    const y1 = Math.min(w.H, by + S);
    const frac = ((x1 - x0) * (y1 - y0)) / (S * S);
    if (frac < 0.35) return;
    // nur offene Blöcke
    let fo = 0;
    let n = 0;
    for (let y = y0 + 35; y < y1; y += 70) for (let x = x0 + 35; x < x1; x += 70) (n++), (fo += w.forest.sample(x, y) >= 0.5 || w.wetD(x, y) < 0 ? 1 : 0);
    if (!n || fo / n > 0.55) return;
    let h = 0;
    let s = 0;
    for (const it of w.near((x0 + x1) / 2, (y0 + y1) / 2, Math.hypot(x1 - x0, y1 - y0) / 2)) {
      if (it.o.x < x0 || it.o.x > x1 || it.o.y < y0 || it.o.y > y1) continue;
      if (HARD.has(it.o.t) && (it.o.t !== 'rock' || it.o.s >= 0.5)) h++;
      if (SOFT.has(it.o.t)) s++;
    }
    const want = (k) => Math.round(k * frac * (1 - fo / n) + w.rnd(-0.3, 0.8));
    for (let k = 0, t = 0; h < want(hard) && t < 12; t++) {
      const x = w.rnd(x0 + 40, x1 - 40);
      const y = w.rnd(y0 + 40, y1 - 40);
      const q = w.R();
      const made = q < 0.55 || w.biome === 'desert' ? rockCluster(w, x, y, w.rnd(0.7, 1)) : q < 0.8 ? fallenTree(w, x, y, w.wind + w.rnd(-0.5, 0.5), w.rnd(0.6, 0.85)) : stumpAt(w, x, y, w.rnd(1, 1.35));
      if (made) (h++), k++;
    }
    for (let t = 0; s < want(soft) && t < 12; t++) {
      const x = w.rnd(x0 + 40, x1 - 40);
      const y = w.rnd(y0 + 40, y1 - 40);
      if (shrubCluster(w, x, y, w.rnd(0.85, 1.1))) s += 2;
    }
  });
}
