// Kartenbauer: Generator „Begegnung im Freien“ (outdoor) – Kampfkarten draußen (5-Fuß-Felder, 70 px).
//
// Regeln aus der Auswertung guter Spielkarten (regelwerk-ruinen-gebaeude-freiland.md, §1, §4, §5C, §6):
// - 2–3 Zonen verschiedenen Charakters (Wald, Lichtung, Ufer, Höhenzug, Sumpf), Waldrand mit 1–3 Felder breitem
//   Strauchgürtel; Bäume in drei Schichten (große mit Mindestabstand, Gruppen junger Bäume/Büsche, ein Wahrzeichen).
// - Höhe auf den meisten Karten (Felsstufen mit Rampen, wo Wege queren); Felsgruppen an Hangkanten und Ufern.
// - Flüsse 2–6 Felder breit, Breite ± 30 %, Prallhang außen, Kiesbank innen, Furt am Wendepunkt, Brücke an der
//   Engstelle, Trittsteine oder Baumstamm als dritte Querung; Wege per A* mit Kurven, versetzten Enden, Y-Gabeln.
// - Wald, Flüsse, Felsen laufen über den Kartenrand hinaus; Kleinzeug in Gruppen statt gleichmäßig gestreut.
// - Prüfung: ≥ 85 % der begehbaren Felder höchstens 3 Felder von Deckung, 40–65 % freie Fläche, mindestens zwei
//   (meist drei) verbundene Ausgänge am Rand; sonst Nachbessern oder ein neuer Versuch.
import { CELL, buildingOutline, wallPieces, arcPieces, wallArc } from '../mb-geom.js';
import { Grid, clamp, segD } from './outdoor-geo.js';
import { World } from './outdoor-world.js';
import { forestField, groundFrom, maskOf, patch, highFrom } from './outdoor-terrain.js';
import { plantForest, edgeBelt, meadowTrees, landmarkTree, cliffRocks, scatterRocks, deadfall, banks, decor, decorAt, forestDistance, rockCluster, shrubCluster, stumpAt, fallenTree, openCover } from './outdoor-nature.js';
import { ARCH, setPiecesTerrain, setPiecesProps, waterfallSite } from './outdoor-arch.js';
import { GRAVEYARD } from './outdoor-graveyard.js';
import { ARMY_CAMP, SIEGE_CAMP } from './outdoor-camps.js';
import { ARENA } from './outdoor-arena.js';

/** Alle Arten: die sechs Grundarten und Friedhof, Heerlager, Belagerungslager, Arena (eigene Dateien). */
const KINDS = { ...ARCH, graveyard: GRAVEYARD, army_camp: ARMY_CAMP, siege_camp: SIEGE_CAMP, arena: ARENA };

/** Höchstzahl der Versuche (feste Zahl, keine Zeitgrenze). */
const TRIES = 4;
const DIMS = { S: [[22, 16], [24, 16], [23, 17]], M: [[30, 22], [32, 21], [31, 22]], L: [[42, 30], [44, 30], [40, 32]] };

/** Generator-Einstieg: params (gen/index.js), o: { seed, uid, size, known }. */
export function generate(params = {}, o = {}) {
  const p = {
    archetype: KINDS[params.archetype] ? params.archetype : 'clearing',
    size: DIMS[params.size] ? params.size : 'M',
    biome: params.biome || 'meadow',
    time: params.time || 'day',
    set_pieces: Array.isArray(params.set_pieces) ? params.set_pieces.slice(0, 3) : [],
  };
  const seed = (Number(o.seed) >>> 0) || 1;
  // Neue Versuche nur, solange die Prüfung scheitert – höchstens TRIES, dann gilt der beste Versuch. Bewusst ohne
  // Zeitgrenze: der gleiche Startwert muss auf jedem Gerät dieselbe Karte geben
  let best = null;
  let tries = 0;
  for (let k = 0; k < TRIES; k++) {
    tries++;
    const w = new World(p, o, (seed + k * 7919) >>> 0);
    build(w);
    let v = validate(w);
    if (!v.ok) {
      repair(w);
      v = validate(w);
    }
    const score = v.score;
    if (!best || score > best.score) best = { w, v, score };
    if (v.ok) break;
  }
  const scene = best.w.scene();
  // Prüfwerte (für Tests und Fehlersuche) ohne die Raster
  const { ok, cover, open, exits, wayEnds, wayOk, oLo, oHi, roomsOk, roomsN } = best.v;
  return { scene, rooms: [], report: { ok, cover, open, exits, wayEnds, wayOk, oLo, oHi, roomsOk, roomsN, tries } };
}

/** Eine Karte bauen. */
export function build(w) {
  const p = w.p;
  const A = KINDS[p.archetype];
  const opts = (A.dims || DIMS)[p.size] || DIMS.M;
  const [cols, rows] = opts[w.int(opts.length)];
  w.setSize(cols, rows);
  A.layout(w);
  setPiecesTerrain(w);
  w.terrain();
  if (p.set_pieces.includes('waterfall')) {
    waterfallSite(w);
    w.terrain();
  }
  forestField(w, w.forestBase || (() => 0.3), clamp((w.forestShare ?? 0.4) * w.bio.forest, 0.08, 0.6));
  // Natur-Durchgänge: die Grundarten wie bisher, neue Arten stimmen sie über A.nature ab (Friedhof, Lager, Arena)
  const nat = A.nature || {};
  if (w.biome === 'desert' && !['swamp', 'mountain_pass'].includes(p.archetype) && nat.mesas !== false) mesas(w);
  A.ways(w);
  w.terrain();
  A.props(w);
  setPiecesProps(w, p.set_pieces);
  forestDistance(w);
  grounds(w);
  // Bewuchs: Wahrzeichen zuerst (freier Platz), dann Wald, Gürtel, Einzelbäume
  if (w.landmark) landmarkTree(w, w.landmark[0], w.landmark[1], w.rnd(1.7, 2.05));
  plantForest(w);
  edgeBelt(w, nat.belt ?? (p.archetype === 'mountain_pass' ? 0.6 : 1));
  if (nat.meadow !== 0) meadowTrees(w, nat.meadow ?? w.bio.meadowTrees);
  // Steine
  if (nat.cliffRocks !== 0) cliffRocks(w, nat.cliffRocks ?? (p.archetype === 'mountain_pass' ? 2.4 : 1.5));
  scatterRocks(w, Math.round(((w.cols * w.rows) / 220) * w.bio.rocks * (nat.rocks ?? 1)));
  deadfall(w, nat.deadfall ?? (p.archetype === 'swamp' ? 1 : 2));
  banks(w);
  if (nat.openCover !== false) openCover(w, nat.openCover || (p.archetype === 'mountain_pass' ? { hard: 2, soft: 1 } : p.archetype === 'swamp' ? { hard: 1, soft: 1 } : {}));
  for (const [t, x, y] of w.pendingDecor || []) decorAt(w, t, x, y, w.rnd(0.8, 1.2));
  decor(w);
  if (A.finish) A.finish(w);
  return w;
}

/**
 * Wüste: Wo sonst Wald stünde, ragen Tafelberge auf (Felsstufe, oben ein paar Palmen und Büsche) – die Wüstenkarte
 * bekommt so Form und Deckung statt gleichmäßig verstreutem Gestrüpp.
 */
function mesas(w) {
  const fd = w.forest;
  // Waldfeld etwas ausdehnen: der Tafelberg ist größer als der Hain
  highFrom(w, (x, y) => (fd.sample(clamp(x, 1, w.W - 1), clamp(y, 1, w.H - 1)) - 0.58) * 3 + (w.noise2(x / 140, y / 140) - 0.5) * 0.4, 1);
  w.terrain();
}

/** Bodenzonen: Waldboden unter dem Wald, Laub, Kies in der Wüste, Düsternis im Zauberwald. */
function grounds(w) {
  const fd = w.forest;
  const floor = w.bio.floor;
  const m = maskOf(w, (x, y) => fd.sample(x, y) >= 0.46 && w.level(x, y) === 0, 35, 0);
  // über den Rand hinaus: Randzellen im Wald gelten außen weiter (Maske mit Rand)
  const mm = new Grid(w.W, w.H, 35, 0, -2 * CELL, -2 * CELL);
  mm.forEach((x, y, q) => {
    const cx = clamp(x, 1, w.W - 1);
    const cy = clamp(y, 1, w.H - 1);
    mm.a[q] = m.at(cx, cy);
  });
  if (floor) groundFrom(w, mm, floor === 'mud' ? 'forest' : floor, { rEdge: 44, rFill: 58 });
  // Laub- und Moosflecken im Wald
  const n = Math.round(((w.cols * w.rows) / 120) * w.bio.leaves);
  for (let i = 0, t = 0; i < n && t < n * 20; t++) {
    const x = w.rnd(0, w.W);
    const y = w.rnd(0, w.H);
    if (fd.sample(x, y) < 0.55) continue;
    patch(w, 'leaves', x, y, w.rnd(1.2, 2.2) * CELL, 3);
    i++;
  }
  if (w.biome === 'desert') {
    for (let i = 0; i < Math.round((w.cols * w.rows) / 160); i++) patch(w, 'gravel', w.rnd(0, w.W), w.rnd(0, w.H), w.rnd(1.5, 3) * CELL, 3);
  }
  if (w.bio.magic) {
    for (let i = 0, t = 0; i < 2 && t < 60; t++) {
      const x = w.rnd(0, w.W);
      const y = w.rnd(0, w.H);
      if (fd.sample(x, y) < 0.8) continue;
      patch(w, 'gloom', x, y, w.rnd(2, 3) * CELL, 3);
      i++;
    }
  }
  if (w.biome === 'tundra') {
    for (let i = 0; i < Math.round((w.cols * w.rows) / 200); i++) patch(w, 'snow', w.rnd(0, w.W), w.rnd(0, w.H), w.rnd(1.5, 3) * CELL, 3);
  }
}

// --- Prüfung ------------------------------------------------------------------------------------------------------------
/**
 * Spielwerte auf dem Feldraster: begehbar, blockiert, Wasser (tief/flach), Kante, Deckung, Sichtschutz, schwierig,
 * Kronendach. Liefert { ok, score, cover, open, exits, connected, … }.
 */
export function analyse(w) {
  const { cols, rows } = w;
  const N = cols * rows;
  const block = new Uint8Array(N);
  const cover = new Uint8Array(N);
  const diff = new Uint8Array(N);
  const canopy = new Uint8Array(N);
  const water = new Uint8Array(N); // 1 flach, 2 tief
  const cliff = new Uint8Array(N);
  const walkOver = new Uint8Array(N);
  const onWay = new Uint8Array(N);
  const idx = (i, j) => j * cols + i;
  const cellsIn = (x, y, r, fn) => {
    const i0 = Math.max(0, Math.floor((x - r) / CELL));
    const i1 = Math.min(cols - 1, Math.floor((x + r) / CELL));
    const j0 = Math.max(0, Math.floor((y - r) / CELL));
    const j1 = Math.min(rows - 1, Math.floor((y + r) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const cx = (i + 0.5) * CELL;
      const cy = (j + 0.5) * CELL;
      // Feld zählt, wenn der Kreis die Feldmitte erreicht oder der Kreis im Feld liegt
      if (Math.hypot(cx - x, cy - y) < r + 6 || (Math.floor(x / CELL) === i && Math.floor(y / CELL) === j)) fn(idx(i, j));
    }
  };
  // Gelände
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = (i + 0.5) * CELL;
      const y = (j + 0.5) * CELL;
      const p = idx(i, j);
      const wd = w.wetD(x, y);
      if (wd < 0) water[p] = wd < -62 ? 2 : 1;
      if (w.wayD(x, y) < 8) onWay[p] = 1;
      const l0 = w.level(x, y);
      let lo = l0;
      let hi = l0;
      for (const [dx, dy] of [[-28, -28], [28, -28], [-28, 28], [28, 28], [0, 0]]) {
        const l = w.level(x + dx, y + dy);
        lo = Math.min(lo, l);
        hi = Math.max(hi, l);
      }
      if (hi !== lo && !onWay[p]) cliff[p] = 1;
    }
  }
  for (const [x1, y1, x2, y2, r] of w.walkLinks) {
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      if (segD((i + 0.5) * CELL, (j + 0.5) * CELL, x1, y1, x2, y2) < r + 20) (walkOver[idx(i, j)] = 1), (cliff[idx(i, j)] = 0);
    }
  }
  // Räume (Kirche, Torbau): begehbar, unabhängig von Höhenstufen und Wasser darunter
  const inRoom = new Uint8Array(N);
  if (w.rooms.length) {
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      if (!w.roomAt((i + 0.5) * CELL, (j + 0.5) * CELL, 4)) continue;
      const p = idx(i, j);
      inRoom[p] = 1;
      cliff[p] = 0;
      water[p] = 0;
    }
  }
  // Wände (Raumumrisse ohne Türen, freistehende Wände): sperren den Schritt zwischen zwei Feldern und geben Deckung
  const wallCut = wallEdges(w, cols, rows);
  // Schlamm im Sumpf: schwierig
  if (w.swampField) {
    const [, tm] = w.swampT;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (w.swampField.sample((i + 0.5) * CELL, (j + 0.5) * CELL) >= tm) diff[idx(i, j)] = 1;
  }
  // Gegenstände
  for (const it of w.items) {
    const f = it.fn;
    for (const [x, y, r] of it.circles) {
      if (f.block) cellsIn(x, y, Math.min(r, f.block > 1 ? f.block : r) * 0.85, (p) => (block[p] = 1));
      if (f.cover) cellsIn(x, y, r * 0.8, (p) => (cover[p] = 2));
      if (f.soft) cellsIn(x, y, r * 0.7, (p) => (cover[p] = Math.max(cover[p], 1)));
      if (f.diff) cellsIn(x, y, Math.min(f.diff, r * 1.2) * 0.8, (p) => (diff[p] = 1));
      if (f.canopy) cellsIn(it.o.x, it.o.y, f.canopy * 0.82, (p) => (canopy[p] = 1));
    }
  }
  const walk = new Uint8Array(N);
  for (let p = 0; p < N; p++) walk[p] = !block[p] && !cliff[p] && (water[p] !== 2 || walkOver[p]) ? 1 : 0;
  // Deckung: Abstand (Felder, Schachbrett) zur nächsten Deckung; Kanten und Wände zählen als Deckung
  const D = new Int16Array(N).fill(99);
  const q = [];
  for (let p = 0; p < N; p++) if (cover[p] || cliff[p] || block[p] || wallCut.near[p]) (D[p] = 0), q.push(p);
  for (let h = 0; h < q.length; h++) {
    const p = q[h];
    const i = p % cols;
    const j = (p / cols) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = i + di;
      const jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= cols || jj >= rows) continue;
      const r = idx(ii, jj);
      if (D[r] > D[p] + 1) (D[r] = D[p] + 1), q.push(r);
    }
  }
  let land = 0;
  let near = 0;
  let open = 0;
  for (let p = 0; p < N; p++) {
    if (walk[p] && !water[p]) {
      land++;
      if (D[p] <= 3) near++;
    }
    if (walk[p] && !water[p] && !diff[p] && !canopy[p]) open++;
  }
  // Zusammenhang und Ausgänge
  const comp = new Int32Array(N).fill(-1);
  const sizes = [];
  for (let s = 0; s < N; s++) {
    if (!walk[s] || comp[s] >= 0) continue;
    const id = sizes.length;
    let n = 0;
    const st = [s];
    comp[s] = id;
    while (st.length) {
      const p = st.pop();
      n++;
      const i = p % cols;
      const j = (p / cols) | 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + di;
        const jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= cols || jj >= rows) continue;
        const r = idx(ii, jj);
        if (wallCut.any && (di ? wallCut.R[di > 0 ? p : r] : wallCut.Dn[dj > 0 ? p : r])) continue;
        if (walk[r] && comp[r] < 0) (comp[r] = id), st.push(r);
      }
    }
    sizes.push(n);
  }
  const main = sizes.indexOf(Math.max(...sizes, 0));
  // Ausgänge: zusammenhängende begehbare Randstücke der Hauptfläche (mindestens 2 Felder)
  const edge = [];
  for (let i = 0; i < cols; i++) edge.push(idx(i, 0));
  for (let j = 0; j < rows; j++) edge.push(idx(cols - 1, j));
  for (let i = cols - 1; i >= 0; i--) edge.push(idx(i, rows - 1));
  for (let j = rows - 1; j >= 0; j--) edge.push(idx(0, j));
  let exits = 0;
  let run = 0;
  for (let k = 0; k <= edge.length; k++) {
    const p = edge[k % edge.length];
    const on = k < edge.length && comp[p] === main;
    if (on) run++;
    else {
      if (run >= 2) exits++;
      run = 0;
    }
  }
  // Wegenden am Rand müssen zur Hauptfläche gehören
  let wayEnds = 0;
  let wayOk = 0;
  for (const rt of w.routes) {
    for (const e of [rt.pts[0], rt.pts[rt.pts.length - 1]]) {
      if (w.inMap(e[0], e[1], 1)) continue;
      wayEnds++;
      const i = clamp(Math.floor(e[0] / CELL), 0, cols - 1);
      const j = clamp(Math.floor(e[1] / CELL), 0, rows - 1);
      let hit = false;
      for (let dj = -1; dj <= 1 && !hit; dj++) for (let di = -1; di <= 1 && !hit; di++) {
        const ii = clamp(i + di, 0, cols - 1);
        const jj = clamp(j + dj, 0, rows - 1);
        if (comp[idx(ii, jj)] === main) hit = true;
      }
      if (hit) wayOk++;
    }
  }
  // Räume (Kirche, Mausoleum, Torbauten): ihre Mitte gehört zur Hauptfläche
  let roomsOk = 0;
  for (const rm of w.rooms) {
    // irgendein Feld im Raum (die Mitte kann ein Altar oder Schrein belegen)
    let hit = false;
    for (let j = Math.floor(rm.y / CELL); j < Math.ceil((rm.y + rm.h) / CELL) && !hit; j++) {
      for (let i = Math.floor(rm.x / CELL); i < Math.ceil((rm.x + rm.w) / CELL) && !hit; i++) {
        if (i < 0 || j < 0 || i >= cols || j >= rows) continue;
        if (!w.roomAt((i + 0.5) * CELL, (j + 0.5) * CELL, 4)) continue;
        hit = comp[idx(i, j)] === main;
      }
    }
    if (hit) roomsOk++;
  }
  const coverShare = land ? near / land : 0;
  const openShare = open / N;
  const swamp = w.p.archetype === 'swamp';
  // Freie Fläche: Wüste und Pass sind von Natur aus offener (Sand, Felsterrassen), der Sumpf ist meist nass; neue
  // Arten bringen eigene Grenzen mit (Arena: der Sandboden ist bewusst offen)
  const wide = w.biome === 'desert' || w.p.archetype === 'mountain_pass';
  const own = KINDS[w.p.archetype]?.open;
  const [oLo, oHi] = own || (swamp ? [0.15, 0.5] : w.p.archetype === 'mountain_pass' ? [0.3, 0.72] : [0.4, wide ? 0.72 : 0.65]);
  const ok = coverShare >= 0.85 && openShare >= oLo && openShare <= oHi && exits >= 2 && wayOk >= Math.min(2, wayEnds) && roomsOk === w.rooms.length;
  const score = (ok ? 10 : 0) - (w.rooms.length - roomsOk) * 3 + Math.min(coverShare, 0.85) * 4 - Math.max(0, oLo - openShare) * 6 - Math.max(0, openShare - oHi) * 6 + Math.min(exits, 3) + wayOk * 0.5;
  return { ok, score, cover: coverShare, open: openShare, exits, wayEnds, wayOk, D, walk, water, diff, canopy, block, cliff, oLo, oHi, land, comp, main, inRoom, wallCut, roomsOk, roomsN: w.rooms.length };
}
export const validate = analyse;

/**
 * Wände als Sperren zwischen Nachbarfeldern: R[p] = Schritt von p nach rechts gesperrt, Dn[p] = nach unten; near[p] =
 * eine Wand verläuft durchs Feld (Deckung). Raumumrisse samt Türen wie im Kartenbauer, dazu freistehende Wände.
 */
function wallEdges(w, cols, rows) {
  const N = cols * rows;
  const out = { R: new Uint8Array(N), Dn: new Uint8Array(N), near: new Uint8Array(N), any: false };
  if (!w.rooms.length && !w.walls.length) return out;
  const pieces = [];
  const ops = w.openings.map((o) => ({ ...o, k: o.k === 'secret' ? 'door' : o.k }));
  const outline = buildingOutline(w.rooms);
  for (const s of outline.segs) pieces.push(...wallPieces(s, ops));
  const arcLines = (c) => {
    const n = Math.max(2, Math.ceil(((c.a1 - c.a0) * c.r) / 20));
    for (let i = 0; i < n; i++) {
      const t0 = c.a0 + ((c.a1 - c.a0) * i) / n;
      const t1 = c.a0 + ((c.a1 - c.a0) * (i + 1)) / n;
      pieces.push({ x1: c.cx + Math.cos(t0) * c.r, y1: c.cy + Math.sin(t0) * c.r, x2: c.cx + Math.cos(t1) * c.r, y2: c.cy + Math.sin(t1) * c.r });
    }
  };
  for (const a of outline.arcs) for (const q of arcPieces(a, ops)) arcLines(q);
  for (const q of w.walls) {
    const arc = wallArc(q);
    if (arc) for (const z of arcPieces(arc, ops)) arcLines(z);
    else pieces.push(...wallPieces(q, ops));
  }
  const cross = (ax, ay, bx, by, p) => {
    const d1 = (p.x2 - p.x1) * (ay - p.y1) - (p.y2 - p.y1) * (ax - p.x1);
    const d2 = (p.x2 - p.x1) * (by - p.y1) - (p.y2 - p.y1) * (bx - p.x1);
    const d3 = (bx - ax) * (p.y1 - ay) - (by - ay) * (p.x1 - ax);
    const d4 = (bx - ax) * (p.y2 - ay) - (by - ay) * (p.x2 - ax);
    return d1 * d2 < 0 && d3 * d4 < 0;
  };
  for (const p of pieces) {
    const i0 = clamp(Math.floor(Math.min(p.x1, p.x2) / CELL) - 1, 0, cols - 1);
    const i1 = clamp(Math.floor(Math.max(p.x1, p.x2) / CELL) + 1, 0, cols - 1);
    const j0 = clamp(Math.floor(Math.min(p.y1, p.y2) / CELL) - 1, 0, rows - 1);
    const j1 = clamp(Math.floor(Math.max(p.y1, p.y2) / CELL) + 1, 0, rows - 1);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const k = j * cols + i;
        const x = (i + 0.5) * CELL;
        const y = (j + 0.5) * CELL;
        if (segD(x, y, p.x1, p.y1, p.x2, p.y2) < 40) out.near[k] = 1;
        if (i + 1 < cols && cross(x, y, x + CELL, y, p)) out.R[k] = 1;
        if (j + 1 < rows && cross(x, y, x, y + CELL, p)) out.Dn[k] = 1;
      }
    }
  }
  out.any = true;
  return out;
}

/** Nachbessern: fehlende Deckung ergänzen (Felsen, Büsche, Stämme, Stümpfe), zu viel freie Fläche auflockern. */
function repair(w) {
  const { cols, rows } = w;
  const hardBiome = w.biome === 'desert' || w.biome === 'tundra' || w.p.archetype === 'mountain_pass';
  for (let round = 0; round < 40; round++) {
    const a = analyse(w);
    if (a.cover >= 0.86) break;
    // am weitesten von Deckung entfernte begehbare Stelle
    let far = -1;
    let fd = 3;
    for (let p = 0; p < cols * rows; p++) {
      if (!a.walk[p] || a.water[p]) continue;
      const d = a.D[p] + (w.R() * 0.9);
      if (d > fd) (fd = d), (far = p);
    }
    if (far < 0) break;
    const x = ((far % cols) + 0.5) * CELL;
    const y = (((far / cols) | 0) + 0.5) * CELL;
    let done = false;
    const fill = KINDS[w.p.archetype]?.coverFill;
    for (let k = 0; k < 8 && !done; k++) {
      const px = x + (k ? w.rnd(-60, 60) : 0);
      const py = y + (k ? w.rnd(-60, 60) : 0);
      // neue Arten setzen passende Deckung (Vorräte im Lager, Gräber auf dem Friedhof)
      if (fill && fill(w, px, py)) {
        done = true;
        break;
      }
      const q = w.R();
      if (hardBiome || q < 0.4) done = !!rockCluster(w, px, py, w.rnd(0.75, 1));
      else if (q < 0.75) done = !!shrubCluster(w, px, py, 1.05);
      else if (q < 0.9) done = !!fallenTree(w, px, py, w.wind + w.rnd(-0.5, 0.5), w.rnd(0.6, 0.85));
      else done = !!stumpAt(w, px, py, w.rnd(1, 1.3));
    }
    if (!done) {
      // Platz war nicht frei: wenigstens ein kleiner Fels daneben
      rockCluster(w, x + w.rnd(-90, 90), y + w.rnd(-90, 90), 0.7);
    }
  }
  // zu viel freie Fläche: Büsche in die größten offenen Stellen
  for (let round = 0, added = 0; round < 40 && added < 14; round++) {
    if (added % 3 === 0) {
      const a = analyse(w);
      if (a.open <= a.oHi - 0.01) break;
    }
    const x = w.rnd(2, cols - 2) * CELL;
    const y = w.rnd(2, rows - 2) * CELL;
    if (w.forest.sample(x, y) > 0.4) continue;
    if (hardBiome ? rockCluster(w, x, y, w.rnd(0.8, 1.1)) : shrubCluster(w, x, y, 1.1) || rockCluster(w, x, y, 0.9)) added++;
  }
  // zu wenig freie Fläche: Unterholz am Waldrand lichten
  const a = analyse(w);
  if (a.open < a.oLo) {
    const soft = w.items.filter((it) => ['bush', 'fern', 'thornBush', 'undergrowth'].includes(it.o.t) && w.forest.sample(it.o.x, it.o.y) < 0.5);
    for (let i = 0; i < soft.length * 0.5; i++) w.drop(soft.splice(w.int(soft.length), 1)[0]);
  }
}
