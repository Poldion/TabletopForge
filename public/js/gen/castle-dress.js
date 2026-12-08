// Kartenbauer, Generator „castle“: Gebäude im Hof (Saalbau mit Küche, Anrichte und Kemenate, Kapelle, Stall,
// Schmiede, Unterkunft, Vorräte, Backhaus), Bergfried, Keller und Verlies, Einrichtung, Hof, Gelände (Graben,
// Plateau, Wasser), Zustände und Glanzstücke. Maße in px; Gebäude auf dem Feldraster.
import { C, HC, shuffle, box, inside, obbHit } from './castle-core.js';
import { inMass } from '../mb-geom.js';
import { roofV, flightV } from './castle-dims.js';
import { wallSpots, midSpots } from './tower-rooms.js';
import { naturalMoat, naturalHill } from './castle-shape.js';
import { brush } from './castle-core.js';

const DEG = Math.PI / 180;

// --- Belegung des Hofs (ganze Felder) ----------------------------------------------------------------------------------
/** Höfe der Burg mit Belegungsraster: [{ w (Rechteck px), occ (Set "i,j" belegter Felder) }]. */
function yards(G) {
  if (G.yardList) return G.yardList;
  const list = G.twoWards ? [{ w: G.inner, name: 'inner' }, { w: G.outer, name: 'outer' }] : [{ w: G.ward, name: 'inner' }];
  for (const y of list) {
    y.occ = new Set();
    y.cols = Math.round((y.w.x1 - y.w.x0) / C);
    y.rows = Math.round((y.w.y1 - y.w.y0) / C);
  }
  G.yardList = list;
  // was schon steht: Türme (mit dem Feld vor der Hoftür), Torbauten, Treppen
  for (const t of G.towers) {
    markCircle(G, t.cx, t.cy, t.r + t.T + 0.1 * C);
    if (t.yardDoor) {
      const ex = t.yardDoor[0] + (t.yardDoor[0] - t.cx) / (t.r || 1) * (t.T + HC);
      const ey = t.yardDoor[1] + (t.yardDoor[1] - t.cy) / (t.r || 1) * (t.T + HC);
      markCircle(G, ex, ey, 1.2 * C);
    }
  }
  for (const g of [G.gate, G.gate2].filter(Boolean)) {
    markRect(G, g.x0 - 2 * C, g.y0 - C, g.x1 - g.x0 + 4 * C, g.y1 - g.y0 + 2 * C);
    // vor dem inneren Tor bleibt ein Platz frei (Weg in den Hof)
    markRect(G, (g.x0 + g.x1) / 2 - 1.5 * C, g.y0 - 5 * C, 3 * C, 5 * C);
  }
  for (const s of G.stairs) markRect(G, s.s.box.x - C, s.s.box.y - C, s.s.box.w + 2 * C, s.s.box.h + 2 * C);
  return list;
}
function markRect(G, x, y, w, h) {
  for (const Y of G.yardList) {
    for (let j = 0; j < Y.rows; j++) {
      for (let i = 0; i < Y.cols; i++) {
        const cx = Y.w.x0 + (i + 0.5) * C;
        const cy = Y.w.y0 + (j + 0.5) * C;
        if (cx > x && cx < x + w && cy > y && cy < y + h) Y.occ.add(`${i},${j}`);
      }
    }
  }
}
function markCircle(G, cx0, cy0, R) {
  for (const Y of G.yardList || []) {
    for (let j = 0; j < Y.rows; j++) {
      for (let i = 0; i < Y.cols; i++) {
        const cx = Y.w.x0 + (i + 0.5) * C;
        const cy = Y.w.y0 + (j + 0.5) * C;
        if (Math.hypot(cx - cx0, cy - cy0) < R) Y.occ.add(`${i},${j}`);
      }
    }
  }
}
const freeRect = (Y, i0, j0, w, h) => {
  if (i0 < 0 || j0 < 0 || i0 + w > Y.cols || j0 + h > Y.rows) return false;
  for (let j = j0; j < j0 + h; j++) for (let i = i0; i < i0 + w; i++) if (Y.occ.has(`${i},${j}`)) return false;
  return true;
};
const occRect = (Y, i0, j0, w, h) => {
  for (let j = j0; j < j0 + h; j++) for (let i = i0; i < i0 + w; i++) Y.occ.add(`${i},${j}`);
};

// --- Gebäude an der Mauer --------------------------------------------------------------------------------------------
/**
 * Freie Stelle für einen Bau der Länge L und Tiefe D an einer Seite des Hofs (Rückwand an der Mauer). Liefert
 * { side, rect (px), door edge } oder null. prefer: bevorzugte Seiten.
 */
function slot(G, Y, L, D, prefer, P, tight = false) {
  const cands = [];
  for (const sd of prefer) {
    // an einer vorspringenden (schrägen, gebogenen) Seite stehen keine Bauten mit gerader Rückwand
    if (G.noRange?.has(`${Y.name}:${sd}`)) continue;
    const along = sd === 'n' || sd === 's' ? Y.cols : Y.rows;
    const starts = shuffle(P, Array.from({ length: Math.max(0, along - L + 1) }, (_, k) => k));
    for (const a of starts) {
      // ein Feld Abstand zu anderen Gebäuden an derselben Mauer (außer bei Anbauten)
      const [i0, j0, w, h] = sd === 'n' ? [a, 0, L, D] : sd === 's' ? [a, Y.rows - D, L, D] : sd === 'w' ? [0, a, D, L] : [Y.cols - D, a, D, L];
      if (!freeRect(Y, i0, j0, w, h)) continue;
      // Abstand: an den Enden und zum Hof ein freies Feld (Weg vor der Tür)
      const e = tight ? 0 : 1;
      const [ei, ej, ew, eh] = sd === 'n' ? [i0 - e, j0, w + 2 * e, h + 1] : sd === 's' ? [i0 - e, j0 - 1, w + 2 * e, h + 1] : sd === 'w' ? [i0, j0 - e, w + 1, h + 2 * e] : [i0 - 1, j0 - e, w + 1, h + 2 * e];
      let ok = true;
      for (let j = Math.max(0, ej); j < Math.min(Y.rows, ej + eh); j++) for (let i = Math.max(0, ei); i < Math.min(Y.cols, ei + ew); i++) if (Y.occ.has(`${i},${j}`)) ok = false;
      if (!ok) continue;
      cands.push({ sd, i0, j0, w, h });
      break;
    }
    if (cands.length) break;
  }
  if (!cands.length) return null;
  const c = cands[0];
  occRect(Y, c.i0, c.j0, c.w, c.h);
  // die Reihe vor dem Gebäude bleibt Weg
  if (c.sd === 'n') occRect(Y, c.i0, c.j0 + c.h, c.w, 1);
  if (c.sd === 's') occRect(Y, c.i0, c.j0 - 1, c.w, 1);
  if (c.sd === 'w') occRect(Y, c.i0 + c.w, c.j0, 1, c.h);
  if (c.sd === 'e') occRect(Y, c.i0 - 1, c.j0, 1, c.h);
  // Feld vor dem Gebäude (Hofseite) bleibt Weg
  return { side: c.sd, x: Y.w.x0 + c.i0 * C, y: Y.w.y0 + c.j0 * C, w: c.w * C, h: c.h * C, Y, i0: c.i0, j0: c.j0, iw: c.w, ih: c.h };
}

/** Stelle (Mitte entlang der Mauer) für eine Treppe der Länge L auf den Wehrgang: frei im Hof, nicht im Mauerwerk. */
export function stairSpot(G, c, L, force = false) {
  const { K, P } = G;
  yards(G);
  const hor = c.side === 'n' || c.side === 's';
  const inSign = -c.outSign;
  const cands = [];
  for (let a = Math.ceil(c.lo / C) * C + HC + (L / 2) * C; a + (L / 2) * C <= c.hi - HC; a += C) cands.push(a);
  const mass = K.mass(G.fl(0));
  for (const at of shuffle(P, cands)) {
    const bx = hor ? at - (L / 2) * C - C : Math.min(c.inner, c.inner + inSign * 2 * C);
    const by = hor ? Math.min(c.inner, c.inner + inSign * 2 * C) : at - (L / 2) * C - C;
    const bw = hor ? (L + 2) * C : 2 * C;
    const bh = hor ? 2 * C : (L + 2) * C;
    // im Hof frei (Belegung), kein Mauerwerk und kein Gegenstand im Weg
    let ok = true;
    for (const Y of G.yardList) {
      for (let j = 0; j < Y.rows && ok; j++) for (let i = 0; i < Y.cols && ok; i++) {
        const cx = Y.w.x0 + (i + 0.5) * C;
        const cy = Y.w.y0 + (j + 0.5) * C;
        if (!force && cx > bx && cx < bx + bw && cy > by && cy < by + bh && Y.occ.has(`${i},${j}`)) ok = false;
      }
    }
    if (!ok) continue;
    for (let y = by + 10; y < by + bh && ok; y += 30) for (let x = bx + 10; x < bx + bw && ok; x += 30) if (mass.length && inMass(mass, x, y)) ok = false;
    if (!ok) continue;
    if (G.fl(0).fp.some((f) => f.solid && obbHit(f, box(bx, by, bw, bh), 0))) continue;
    return at;
  }
  return null;
}
/** Belegung für eine Treppe zum Wehrgang eintragen. */
export function markStair(G, s) {
  yards(G);
  markRect(G, s.box.x - C, s.box.y - C, s.box.w + 2 * C, s.box.h + 2 * C);
}

/** Raum-Teile eines Baus entlang der Mauer: parts [{ kind, len }] → Räume, Trennwände mit Türen, Hoftür, Fenster. */
function range(G, s, parts, opt = {}) {
  const { K, P } = G;
  const fl = G.fl(0);
  const hor = s.side === 'n' || s.side === 's';
  const yard = s.side === 'n' ? [0, 1] : s.side === 's' ? [0, -1] : s.side === 'w' ? [1, 0] : [-1, 0];
  const out = [];
  let a = 0;
  // Teile der Reihe nach entlang der Mauer (Richtung zufällig)
  const list = P.R() < 0.5 ? parts : [...parts].reverse();
  for (const part of list) {
    const r = hor ? { x: s.x + a * C, y: s.y, w: part.len * C, h: s.h } : { x: s.x, y: s.y + a * C, w: s.w, h: part.len * C };
    const room = K.room(fl, { k: 'rect', ...r, floor: part.floor || 'stone', ...(G.ruined || opt.ruin ? { ruin: true } : {}), ...(part.timber ? { timber: true } : {}) });
    out.push({ ...part, room, r });
    a += part.len;
  }
  // Trennwände zwischen den Teilen, mit Tür
  for (let i = 0; i < out.length - 1; i++) {
    const A = out[i].r;
    const e = hor ? A.x + A.w : A.y + A.h;
    const w = hor ? { x1: e, y1: A.y, x2: e, y2: A.y + A.h } : { x1: A.x, y1: e, x2: A.x + A.w, y2: e };
    K.wall(fl, { ...w, kind: 'stone' });
    if (!out[i].noDoor && !out[i + 1].noDoor) {
      const along = hor ? A.y + A.h - (yard[1] > 0 ? 1.5 * C : A.h - 1.5 * C) : A.x + A.w - (yard[0] > 0 ? 1.5 * C : A.w - 1.5 * C);
      K.open(fl, 'door', hor ? e : along, hor ? along : e, hor ? Math.PI / 2 : 0, C);
      // beiderseits der Tür ein Feld frei (kein Thron, kein Schrank davor)
      K.keep(fl, (hor ? e : along) - (hor ? C : HC), (hor ? along : e) - (hor ? HC : C), hor ? 2 * C : C, hor ? C : 2 * C);
    }
  }
  // Hoftür und Fenster zum Hof
  for (const q of out) {
    const R = q.r;
    const edge = (f) => (hor ? [R.x + R.w * f, yard[1] > 0 ? R.y + R.h : R.y, 0] : [yard[0] > 0 ? R.x + R.w : R.x, R.y + R.h * f, Math.PI / 2]);
    const len = hor ? R.w : R.h;
    if (q.yardDoor !== false) {
      const f = q.doorAt ?? (len >= 4 * C ? P.pick([0.3, 0.5, 0.7]) : 0.5);
      const [x, y, aa] = edge(Math.round((f * len) / C - 0.5) * C / len + C / 2 / len);
      K.open(fl, q.wide ? 'gate' : 'door', x, y, aa, q.wide ? 2 * C : C);
      q.door = [x, y];
      K.keep(fl, x - HC + yard[0] * HC - (hor ? 0 : 0), y - HC + yard[1] * HC, C, C);
      K.keep(fl, x - HC - yard[0] * HC, y - HC - yard[1] * HC, C, C);
    }
    const nw = Math.floor(len / (3 * C));
    for (let k = 0; k < nw; k++) {
      const f = (k + 0.5) / nw;
      const [x, y, aa] = edge(f);
      if (q.door && Math.hypot(x - q.door[0], y - q.door[1]) < 1.2 * C) continue;
      K.open(fl, 'window', x, y, aa, q.kind === 'chapel' || q.kind === 'hall' ? 56 : 42);
    }
  }
  return out;
}

/**
 * Gebäude auf die Höfe verteilen. part 'hall': nur der Saalbau (vor den Treppen zum Wehrgang, damit er Platz findet),
 * 'rest': die übrigen Bauten und die Einrichtung aller.
 */
export function placeRanges(G, part = 'all') {
  const { K, P, S } = G;
  const Ys = yards(G);
  const inner = Ys.find((y) => y.name === 'inner');
  const outer = Ys.find((y) => y.name === 'outer') || inner;
  const deep = S === 'S' ? 4 : 5;
  G.buildings ||= [];
  const add = (Y, prefer, parts, depth, opt) => {
    const L = parts.reduce((s, q) => s + q.len, 0);
    const s = slot(G, Y, L, depth, prefer, P, !!opt?.tight);
    if (!s) return null;
    const b = { s, parts: range(G, s, parts, opt) };
    G.buildings.push(b);
    return b;
  };
  if (part !== 'rest') placeHall();
  if (part === 'hall') return;
  function placeHall() {
  // Saalbau: Küche – Anrichte – Saal – Kemenate (klein: Küche und Saal)
  const hallLen = S === 'S' ? 7 : S === 'M' ? 8 + P.int(3) : 9 + P.int(3);
  const hallParts = S === 'S' ? [{ kind: 'kitchen', len: 4 }, { kind: 'hall', len: hallLen, floor: 'woodDark' }] : [{ kind: 'kitchen', len: 4 + P.int(2) }, { kind: 'buttery', len: 2, yardDoor: false }, { kind: 'hall', len: hallLen, floor: 'woodDark' }, { kind: 'chamber', len: 3 + P.int(2), floor: 'wood' }];
  const hallSides = [G.hallSide, ...shuffle(P, ['n', 'w', 'e'].filter((q) => q !== G.hallSide))];
  let hall = add(inner, hallSides, hallParts, deep);
  // passt der ganze Saalbau nirgends: kürzer (Kemenate entfällt bzw. kürzerer Saal)
  if (!hall && S !== 'S') hall = add(inner, ['n', 'w', 'e', 's'], [hallParts[0], hallParts[1], { ...hallParts[2], len: 7 }, { ...hallParts[3], len: 3 }], deep);
  if (!hall && S !== 'S') hall = add(inner, ['n', 'w', 'e', 's'], [{ kind: 'kitchen', len: 4 }, { kind: 'buttery', len: 2, yardDoor: false }, { kind: 'hall', len: 7, floor: 'woodDark' }], deep);
  if (!hall) hall = add(inner, ['n', 'w', 'e', 's'], [{ kind: 'kitchen', len: 3 }, { kind: 'hall', len: 6, floor: 'woodDark' }], 4);
  // kleine Burg: notfalls ohne Abstand an den Enden (an den Turm gelehnt) und etwas kürzer
  if (!hall) hall = add(inner, ['n', 'w', 'e', 's'], [{ kind: 'kitchen', len: 3 }, { kind: 'hall', len: 6, floor: 'woodDark' }], 4, { tight: true });
  if (!hall) hall = add(inner, ['n', 'w', 'e', 's'], [{ kind: 'kitchen', len: 3 }, { kind: 'hall', len: 5, floor: 'woodDark' }], 4, { tight: true });
  G.hall = hall;
  }
  // weitere Bauten (Vorburg: Stall, Schmiede, Unterkunft, Backhaus, Speicher; Kernburg: Kapelle, Vorräte)
  const near = ['s', ...shuffle(P, ['w', 'e'])];
  const others = S === 'S'
    ? [[outer, near, [{ kind: 'stable', len: 5, floor: 'earth', timber: P.R() < 0.5, wide: true }], 3], [inner, shuffle(P, ['w', 'e', 'n']), [{ kind: 'store', len: 3, floor: 'woodDark' }], 3]]
    : [
        [inner, shuffle(P, ['e', 'w', 'n']), [{ kind: 'chapel', len: 6 + P.int(2) }], 4],
        [outer, near, [{ kind: 'stable', len: 8, floor: 'earth', wide: true }], 4],
        [outer, near, [{ kind: 'smithy', len: 5, floor: 'earth' }], 4],
        [outer, shuffle(P, ['w', 'e', 'n', 's']), [{ kind: 'barracks', len: 7, floor: 'wood' }], 4],
        [outer, shuffle(P, ['w', 'e', 'n', 's']), [{ kind: 'bakehouse', len: 4 }], 4],
        [inner, shuffle(P, ['w', 'e', 'n', 's']), [{ kind: 'store', len: 4, floor: 'woodDark' }], 4],
        [outer, shuffle(P, ['w', 'e', 'n', 's']), [{ kind: 'granary', len: 5, floor: 'woodDark' }], 4],
        ...(S === 'L' ? [[inner, shuffle(P, ['w', 'e', 'n']), [{ kind: 'barracks', len: 6, floor: 'wood' }], 4]] : []),
      ];
  for (const [Y, prefer, parts, d] of others) {
    // passt ein Bau nicht, noch einmal kürzer (mindestens drei Felder)
    if (!add(Y, prefer, parts, d) && parts[0].len > 4) if (!add(Y, prefer, [{ ...parts[0], len: parts[0].len - 2 }], d) && parts[0].len > 5) add(Y, prefer, [{ ...parts[0], len: 4 }], d);
  }
  // Einrichtung, Beschriftung, Kemenate im ersten Stock, Dächer von oben
  for (const b of G.buildings) {
    for (const q of b.parts) {
      furnishRoom(G, G.fl(0), q.room, q.kind, b.s);
      const [lx, ly] = [q.r.x + q.r.w / 2, q.r.y + q.r.h / 2];
      K.label(G.fl(0), lx, ly, roomName(G, q.kind));
    }
    roofs(G, b);
  }
}

/** Name eines Raums für die Beschriftung. */
function roomName(G, kind) {
  const t = G.K.t;
  return {
    hall: t('Great hall', 'Rittersaal'), kitchen: t('Kitchen', 'Küche'), buttery: t('Buttery', 'Anrichte'), chamber: t('Parlour', 'Kammer'), chapel: t('Chapel', 'Kapelle'),
    stable: t('Stable', 'Stall'), smithy: t('Smithy', 'Schmiede'), barracks: t('Barracks', 'Unterkunft'), bakehouse: t('Bakehouse', 'Backhaus'), granary: t('Granary', 'Speicher'), store: t('Store', 'Vorratsraum'),
  }[kind] || kind;
}

/**
 * Dächer der Hofgebäude im ersten Stock (vom Wehrgang aus sichtbar, nicht begehbar) und die Kemenate über der Kammer
 * (Holztreppe von der Kammer hinauf). Beim Festsaal statt des Dachs eine Galerie über dem Saal.
 */
function roofs(G, b) {
  const { K, P } = G;
  const up = G.fl(1);
  const mat = G.p.wealth > 0.6 ? 1 : P.R() < 0.7 ? 0 : 3;
  for (const q of b.parts) {
    const R = q.r;
    if (q.kind === 'chamber' && !G.ruined) {
      // Kemenate im ersten Stock über der Kammer, Holztreppe hinauf
      const solar = K.room(up, { k: 'rect', ...R, floor: 'wood' });
      const hor = b.s.side === 'n' || b.s.side === 's';
      const sx = hor ? R.x + R.w / 2 : R.x + (b.s.side === 'w' ? HC + 4 : R.w - HC - 4);
      const sy = hor ? R.y + (b.s.side === 'n' ? HC + 4 : R.h - HC - 4) : R.y + R.h / 2;
      K.link(G.fl(0), up, 'stairsWood', hor ? sx : sx, hor ? sy : sy, hor ? 90 : 0, { va: 0, vb: 1 });
      furnishRoom(G, up, solar, 'solar', b.s);
      K.label(up, R.x + R.w / 2, R.y + R.h / 2, K.t('Solar (+15 ft)', 'Kemenate (+15 ft)'));
      // Fenster zum Hof
      const yd = b.s.side;
      K.open(up, 'window', yd === 'n' || yd === 's' ? R.x + R.w / 2 : yd === 'w' ? R.x + R.w : R.x, yd === 'n' ? R.y + R.h : yd === 's' ? R.y : R.y + R.h / 2, yd === 'n' || yd === 's' ? 0 : Math.PI / 2, 56);
      continue;
    }
    if (q.kind === 'hall' && G.sets.has('feast') && !G.ruined && b.parts.some((z) => z.kind === 'chamber')) {
      // Galerie: schmaler Gang im ersten Stock entlang der Rückwand über dem Saal, Brüstung zum Saal
      const hor = b.s.side === 'n' || b.s.side === 's';
      const gw = C;
      const gr = hor ? { x: R.x, y: b.s.side === 'n' ? R.y : R.y + R.h - gw, w: R.w, h: gw } : { x: b.s.side === 'w' ? R.x : R.x + R.w - gw, y: R.y, w: gw, h: R.h };
      K.room(up, { k: 'rect', ...gr, floor: 'wood', open: true });
      const e = hor ? (b.s.side === 'n' ? gr.y + gw : gr.y) : b.s.side === 'w' ? gr.x + gw : gr.x;
      K.wall(up, hor ? { x1: gr.x, y1: e, x2: gr.x + gr.w, y2: e, kind: 'rail', mat: 'wood' } : { x1: e, y1: gr.y, x2: e, y2: gr.y + gr.h, kind: 'rail', mat: 'wood' });
      K.label(up, gr.x + gr.w / 2, gr.y + gr.h / 2 + (hor ? (b.s.side === 'n' ? C : -C) : 0), K.t('Minstrels’ gallery over the hall (+15 ft)', 'Galerie über dem Saal (+15 ft)'));
      // Tür von der Kemenate auf die Galerie (an der Rückwand)
      const ch = b.parts.find((z) => z.kind === 'chamber').r;
      const ex = hor ? (ch.x > R.x ? ch.x : ch.x + ch.w) : gr.x + gw / 2;
      const ey = hor ? gr.y + gw / 2 : ch.y > R.y ? ch.y : ch.y + ch.h;
      G.galleryDoor = { up, x: ex, y: ey, a: hor ? Math.PI / 2 : 0 };
      continue;
    }
    if (G.ruined) continue;
    if (q.kind === 'hall' && G.sets.has('feast') && b.parts.some((z) => z.kind === 'chamber')) continue;
    const wq = Math.round(R.w / C);
    const hq = Math.round(R.h / C);
    K.put(up, 'roofPlane', R.x + R.w / 2, R.y + R.h / 2, 0, { force: true, ghost: true, extra: { open: true }, v: roofV(wq, hq, q.kind === 'stable' || q.kind === 'barracks' ? (mat === 1 ? 1 : 3) : mat) });
  }
  if (G.galleryDoor) {
    const d = G.galleryDoor;
    K.open(d.up, 'door', d.x, d.y, d.a, C);
    G.galleryDoor = null;
  }
}

// --- Einrichtung -----------------------------------------------------------------------------------------------------
/** Einen Raum nach Art einrichten (Rechteck- oder Rundraum). s: Lage des Baus an der Mauer (Rückwand). */
export function furnishRoom(G, fl, room, kind, s) {
  const { K, P } = G;
  const back = s ? { n: 0, s: 180, w: 270, e: 90 }[s.side] : null; // Drehung „Rücken an der Mauer“
  const spots = (d, w) => wallSpots(P, room, d, 15, w);
  const backSpots = (d) => {
    if (back == null || room.k === 'circle') return spots(d, 0);
    const out = [];
    const m = d / 2 + 6;
    const R = room;
    for (let t = HC; t < (back % 180 ? R.h : R.w) - HC; t += HC) {
      if (back === 0) out.push([R.x + t, R.y + m, 0]);
      if (back === 180) out.push([R.x + t, R.y + R.h - m, 180]);
      if (back === 270) out.push([R.x + m, R.y + t, 270]);
      if (back === 90) out.push([R.x + R.w - m, R.y + t, 90]);
    }
    return shuffle(P, out);
  };
  const wall = (t, n = 1, opt = {}) => {
    const [w, h] = K.size(t, opt.v ?? 0);
    let k = 0;
    for (let i = 0; i < n; i++) if (K.tryPut(fl, t, opt.back ? backSpots(h) : spots(h * (opt.s ?? 1), w * (opt.s ?? 1)), { in: room, m: 4, ...opt })) k++;
    return k;
  };
  const mid = (t, n = 1, opt = {}) => {
    let k = 0;
    const R = room.k === 'circle' ? room.r : Math.min(room.w, room.h) / 2;
    for (let i = 0; i < n; i++) if (K.tryPut(fl, t, midSpots(P, room, Math.max(35, R * 1.4)), { in: room, m: 8, ...opt })) k++;
    return k;
  };
  const any = (t, n = 1, opt = {}) => {
    let k = 0;
    for (let i = 0; i < n; i++) if (K.scatter(fl, t, room, opt)) k++;
    return k;
  };
  const lit = G.lit && (G.p.time !== 'day' || fl.level !== 0);
  const torch = (n = 1) => lit && wall('wallTorch', n, { s: 1 });
  const longAxis = room.k === 'circle' ? 0 : room.w >= room.h ? 0 : 90;
  switch (kind) {
    case 'hall': {
      // Saal: Kamin an der Rückwand, lange Tafeln mit Bänken in der Längsachse, Podest mit Thron an einem Ende
      wall('fireplace', 1, { back: true });
      // erst das Podest mit dem Thron (an einem Ende, nicht vor einer Tür, nicht am Kamin), dann die Tafeln
      const ends = longAxis === 0 ? [[room.x + room.w - 1.3 * C, room.y + room.h / 2, 90, 12, 0], [room.x + 1.3 * C, room.y + room.h / 2, 270, -12, 0]] : [[room.x + room.w / 2, room.y + room.h - 1.3 * C, 180, 0, 12], [room.x + room.w / 2, room.y + 1.3 * C, 0, 0, -12]];
      for (const [ex, ey, er, ox, oy] of ends) {
        if (!K.fits(fl, K.foot('throne', ex + ox, ey + oy, er), { in: room, m: 4 })) continue;
        K.put(fl, 'dais', ex, ey, er, { in: room, m: 4, flat: true, clear: true });
        K.put(fl, 'throne', ex + ox, ey + oy, er, { force: true });
        break;
      }
      const n = Math.max(1, Math.floor((Math.max(room.w, room.h) - 3 * C) / (3.4 * C)));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const [x, y] = longAxis === 0 ? [room.x + 1.5 * C + t * (room.w - 4 * C), room.y + room.h / 2] : [room.x + room.w / 2, room.y + 1.5 * C + t * (room.h - 4 * C)];
        const tbl = K.put(fl, 'longTable', x, y, longAxis, { in: room, m: 30 });
        if (tbl) for (const sgn of [-1, 1]) K.put(fl, 'bench', x + (longAxis ? sgn * 58 : 0), y + (longAxis ? 0 : sgn * 58), longAxis, { in: room, m: 4, pad: 0 });
      }
      wall('banner', 2, { back: true, s: 0.8 });
      wall('candelabra', 2);
      if (G.sets.has('feast')) for (const t of shuffle(P, ['platter', 'tankards', 'platter', 'tankards', 'candles'])) any(t, 1, { flat: true });
      torch(2);
      break;
    }
    case 'kitchen':
      wall('kitchenHearth', 1, { back: true });
      mid('kitchenTable');
      wall('barrel', 2);
      wall('shelf');
      any('sack', 2);
      wall('cauldron');
      torch(1);
      break;
    case 'buttery':
      wall('barrelRack');
      any('barrel', 2);
      wall('wineRack');
      break;
    case 'chamber':
      wall('chest');
      wall('chair', 2);
      mid('rug', 1, { flat: true });
      wall('bookshelf');
      break;
    case 'solar':
      wall('bedDouble', 1, { back: true });
      wall('wardrobe');
      wall('desk') && any('chair');
      wall('chest');
      mid('rug', 1, { flat: true });
      wall('garderobe', 1, { back: true });
      break;
    case 'chapel': {
      // Altar an der Stirnseite (Osten bzw. das schmale Ende), Bänke in Reihen
      const R = room;
      const along = R.w >= R.h;
      const alt = along ? [R.x + R.w - 0.9 * C, R.y + R.h / 2, 90] : [R.x + R.w / 2, R.y + 0.9 * C, 0];
      K.put(fl, 'altar', alt[0], alt[1], alt[2], { in: R, m: 4 });
      K.put(fl, 'candles', alt[0] + (along ? -40 : 30), alt[1] + (along ? 30 : 40), 0, { flat: true, in: R });
      const rows = Math.floor(((along ? R.w : R.h) - 2.4 * C) / (0.9 * C));
      for (let i = 0; i < rows; i++) {
        const d = 0.6 * C + i * 0.9 * C;
        const [x, y] = along ? [R.x + d + 20, R.y + R.h / 2] : [R.x + R.w / 2, R.y + R.h - d - 20];
        K.put(fl, 'pew', x, y, along ? 90 : 0, { in: R, m: 4, s: Math.min(1, ((along ? R.h : R.w) - 30) / 160) });
      }
      torch(1);
      break;
    }
    case 'stable': {
      // Pferdestände an der Rückwand, Heu, Sattelzeug, Tränke
      const R = room;
      const hor = s.side === 'n' || s.side === 's';
      const n = Math.floor((hor ? R.w : R.h) / C) - 1;
      for (let i = 0; i < n; i++) {
        const along = (i + 1) * C;
        const depth = 1.15 * C;
        const pos = hor ? [R.x + along, s.side === 'n' ? R.y + depth : R.y + R.h - depth] : [s.side === 'w' ? R.x + depth : R.x + R.w - depth, R.y + along];
        const rot = hor ? 90 : 0;
        K.put(fl, 'stallDivider', pos[0] + (hor ? 0 : 0), pos[1], rot, { force: true, s: 0.85 });
        if (i < n - 1 && P.R() < (G.p.state === 'abandoned' || G.ruined ? 0.15 : 0.7)) {
          const hx = hor ? R.x + along + HC : pos[0];
          const hy = hor ? pos[1] : R.y + along + HC;
          K.put(fl, 'stableHorse', hx, hy, back + 180, { in: R, m: 2, force: true });
        }
      }
      any('hay', 2);
      wall('saddleRack');
      any('strawFloor', 2, { flat: true });
      break;
    }
    case 'smithy':
      wall('smithyForge', 1, { back: true });
      mid('anvil');
      wall('grindstone');
      wall('coalPile');
      wall('weaponRack');
      wall('smithTools');
      break;
    case 'barracks':
      wall('bunk', 4, { back: true });
      wall('chest', 2);
      wall('weaponRack');
      mid('tableSquare') && any('stool', 2);
      torch(1);
      break;
    case 'bakehouse':
      wall('bakeOven', 1, { back: true });
      mid('kitchenTable');
      any('sack', 2);
      wall('logs');
      break;
    case 'granary':
    case 'store':
      wall('crateStack', 2);
      wall('barrelRack');
      any('sack', 4);
      any('barrel', 2);
      any('crate', 2);
      break;
    case 'guard':
      wall('weaponRack');
      mid('tableSquare') && any('stool', 3);
      wall('bunk', 2);
      wall('chest');
      torch(1);
      break;
    case 'towerStore':
      any('barrel', 2);
      any('crate', 2);
      any('sack', 2);
      break;
    case 'towerRoom':
      wall('bed');
      wall('chest');
      wall('weaponRack');
      any('stool', 2);
      torch(1);
      break;
    case 'cellar':
      wall('barrelRack', 2);
      wall('wineRack', 2);
      any('barrel', 4);
      any('kegRack');
      any('crate', 2);
      break;
    default:
      break;
  }
  if (G.p.state === 'abandoned' || G.ruined) {
    any('web', 1 + P.int(2), { flat: true });
    if (P.R() < 0.5) any('brokenCrate');
  }
}

// --- Bergfried -------------------------------------------------------------------------------------------------------
/**
 * Bergfried bzw. Wohnturm im Hof: unten Vorräte ohne Außentür, Eingang im ersten Stock über eine Freitreppe mit Podest,
 * darüber Saal, Kemenate, Dach mit Zinnen und Bleidach; Wendeltreppen in zwei gegenüberliegenden Ecken.
 */
export function buildKeep(G) {
  const { K, P, S } = G;
  const Ys = yards(G);
  const Y = Ys.find((y) => y.name === 'inner');
  const small = S === 'S';
  const T = (small ? 1 : 1.5) * C;
  const tq = T / C;
  // Platz im Hof: frei, ein Feld Weg rundum (darin auch die Freitreppe) – Spornburg: an der Angriffsseite (beim Tor).
  // Passt der Bergfried nicht, wird er etwas kleiner.
  const deepH = (S === 'S' ? 4 : 5) + 1;
  const hs = G.hallSide;
  let inQ = null;
  let need = null;
  let cands = [];
  for (const base of small ? [[6, 5], [5, 5], [5, 4], [4, 4]] : S === 'M' ? [[7, 7], [6, 6], [6, 5], [5, 5]] : [[8, 7], [7, 7], [6, 6], [6, 5]]) {
    need = [base[0] + 2 * Math.ceil(tq) + 2, base[1] + 2 * Math.ceil(tq) + 2];
    // der Streifen an der Seite des Saalbaus bleibt möglichst frei
    const clearOfHall = (i, j) => (hs === 'n' ? j >= deepH : hs === 's' ? j + need[1] <= Y.rows - deepH : hs === 'w' ? i >= deepH : hs === 'e' ? i + need[0] <= Y.cols - deepH : true);
    for (const strict of [true, false]) {
      // der Rand (ein Feld Weg) darf außerhalb des Hofs liegen: dann lehnt der Bergfried an der Mauer
      const freeIn = (i0, j0) => {
        for (let j = j0; j < j0 + need[1]; j++) for (let i = i0; i < i0 + need[0]; i++) if (i >= 0 && j >= 0 && i < Y.cols && j < Y.rows && Y.occ.has(`${i},${j}`)) return false;
        return i0 >= -1 && j0 >= -1 && i0 + need[0] <= Y.cols + 1 && j0 + need[1] <= Y.rows + 1;
      };
      for (let j = -1; j + need[1] <= Y.rows + 1; j++) for (let i = -1; i + need[0] <= Y.cols + 1; i++) if (freeIn(i, j) && (!strict || clearOfHall(i, j))) cands.push([i, j]);
      if (cands.length) break;
    }
    if (cands.length) {
      inQ = base;
      break;
    }
  }
  if (!inQ) return;
  const spur = G.p.plan === 'spur';
  // Kernburg: lieber im hinteren Teil (Norden), versetzt zur Torachse; Sporn: nahe der Angriffsseite
  const score = ([i, j]) => (spur ? -j : j) * 2 + Math.abs(i + need[0] / 2 - (G.gx - Y.w.x0) / C) * -0.4 + P.R() * 3;
  cands.sort((a, b) => score(a) - score(b) || a[0] - b[0] || a[1] - b[1]);
  const [ci, cj] = cands[0];
  occRect(Y, ci, cj, need[0], need[1]);
  const x = Y.w.x0 + (ci + 1) * C + Math.ceil(tq) * C;
  const y = Y.w.y0 + (cj + 1) * C + Math.ceil(tq) * C;
  const r = { x, y, w: inQ[0] * C, h: inQ[1] * C };
  const top = small ? 3 : 4; // Dach
  const names = small ? [K.t('Vaulted store', 'Gewölbekeller'), K.t('Hall and entrance (+13 ft)', 'Saal mit Eingang (+13 ft)'), K.t('Chamber (+26 ft)', 'Kammer (+26 ft)')] : [K.t('Keep – stores', 'Bergfried – Vorräte'), K.t('Keep – entrance and guard hall (+13 ft)', 'Bergfried – Eingang und Wachhalle (+13 ft)'), K.t('Keep – great hall (+26 ft)', 'Bergfried – Saal (+26 ft)'), K.t('Keep – solar (+39 ft)', 'Bergfried – Kemenate (+39 ft)')];
  const kinds = small ? ['towerStore', 'hallKeep', 'solar'] : ['towerStore', 'guard', 'hallKeep', 'solar'];
  const ruin = G.ruined;
  const levels = ruin ? Math.min(top, 2) : top;
  const rooms = [];
  for (let lv = 0; lv < levels; lv++) rooms.push(K.room(G.fl(lv), { k: 'rect', ...r, floor: lv ? 'wood' : 'stone', thick: Math.max(C, T - Math.floor(lv / 2) * HC), ...(ruin && lv === levels - 1 ? { ruin: true } : {}) }));
  // Wendeltreppen: zwei gegenüberliegende Ecken (klein: eine)
  const sp = [[r.x + C, r.y + C], [r.x + r.w - C, r.y + r.h - C]].slice(0, small ? 1 : 2);
  for (const [sx, sy] of sp) for (let lv = 0; lv < Math.min(levels, top) - (ruin ? 1 : 0) + (ruin ? 0 : 0); lv++) K.link(G.fl(lv), G.fl(lv + 1), 'spiral', sx, sy, 0, { v: 0 });
  // Freitreppe zum Eingang im ersten Stock: an der Seite zur Hofmitte, die Mauer entlang; oben ein Podest vor der Tür
  const cx = (Y.w.x0 + Y.w.x1) / 2;
  const cy = (Y.w.y0 + Y.w.y1) / 2;
  const kx = r.x + r.w / 2;
  const ky = r.y + r.h / 2;
  const face = Math.abs(kx - cx) / (Y.w.x1 - Y.w.x0) > Math.abs(ky - cy) / (Y.w.y1 - Y.w.y0) ? (kx < cx ? 'e' : 'w') : ky < cy ? 's' : 'n';
  const fl = small ? 4 : 6;
  // örtliche Lage an der Seite: u entlang (von der Ecke an), v nach außen
  const at = (u, v) => (face === 's' ? [r.x + u, r.y + r.h + v] : face === 'n' ? [r.x + r.w - u, r.y - v] : face === 'e' ? [r.x + r.w + v, r.y + r.h - u] : [r.x - v, r.y + u]);
  const rotTop = { s: 270, n: 90, e: 0, w: 180 }[face]; // oberes Ende zeigt zum Podest (Anfang der Seite)
  const [sxp, syp] = at(2 * C + (fl * C) / 2, T + HC);
  K.link(G.fl(0), G.fl(1), 'stoneFlight', sxp, syp, rotTop, { va: flightV(fl), vb: flightV(fl, true) });
  const [ax, ay] = at(C, T);
  const [bx, by] = at(2 * C + fl * C, T + C);
  K.room(G.fl(1), { k: 'rect', x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay), floor: 'stone', open: true });
  const [r1x, r1y] = at(C, T + C);
  const [r2x, r2y] = at(2 * C + fl * C, T + C);
  K.wall(G.fl(1), { x1: r1x, y1: r1y, x2: r2x, y2: r2y, kind: 'rail', mat: 'stone' });
  const [dxp, dyp] = at(1.5 * C, 0);
  const door = K.open(G.fl(1), 'door', dxp, dyp, face === 's' || face === 'n' ? 0 : Math.PI / 2, C, G.locks ? { locked: true } : {});
  const [kx0, ky0] = at(C, T);
  const [kx1, ky1] = at(2 * C + fl * C, T + C);
  K.keep(G.fl(0), Math.min(kx0, kx1), Math.min(ky0, ky1), Math.abs(kx1 - kx0), Math.abs(ky1 - ky0));
  markRect(G, Math.min(kx0, kx1) - C, Math.min(ky0, ky1) - C, Math.abs(kx1 - kx0) + 2 * C, Math.abs(ky1 - ky0) + 2 * C);
  const [lx, ly] = at(2 * C + (fl * C) / 2, T + 1.7 * C);
  K.label(G.fl(0), lx, ly, K.t('Forebuilding stair (+13 ft)', 'Freitreppe zum Eingang (+13 ft)'));
  // Scharten unten, Fenster oben
  for (let lv = 0; lv < levels; lv++) {
    for (const [fx, fy, a] of [[r.x + r.w / 2, r.y, 0], [r.x + r.w / 2, r.y + r.h, 0], [r.x, r.y + r.h / 2, Math.PI / 2], [r.x + r.w, r.y + r.h / 2, Math.PI / 2]]) {
      if (door && Math.hypot(fx - door.x, fy - door.y) < 2 * C && lv === 1) continue;
      if (P.R() < 0.25) continue;
      K.open(G.fl(lv), 'window', fx, fy, a, lv < 2 ? 24 : 42);
    }
  }
  for (let lv = 0; lv < levels; lv++) {
    furnishRoom(G, G.fl(lv), rooms[lv], kinds[lv] === 'hallKeep' ? 'hall' : kinds[lv], null);
    K.label(G.fl(lv), r.x + r.w / 2, r.y + r.h / 2 + (lv === 0 ? C : 0), names[lv]);
  }
  // Dach: Wehrgang mit Zinnen um ein Bleidach
  if (!ruin) {
    const R = { x: r.x - T + 4, y: r.y - T + 4, w: r.w + 2 * T - 8, h: r.h + 2 * T - 8 };
    K.room(G.fl(top), { k: 'rect', ...R, floor: 'stone', wall: 'rail', mat: 'stone', cren: true });
    const iw = Math.round(r.w / C) - 2;
    const ih = Math.round(r.h / C) - 2;
    if (iw >= 2 && ih >= 2) K.put(G.fl(top), 'roofPlane', r.x + r.w / 2 + (small ? 0 : 0), r.y + r.h / 2, 0, { force: true, ghost: true, extra: { open: true }, v: roofV(iw, ih, 2) });
    K.label(G.fl(top), r.x + r.w / 2, r.y - T / 2, K.t(`Keep roof (+${top * 13} ft)`, `Dach des Bergfrieds (+${top * 13} ft)`));
    if (G.lit) K.put(G.fl(top), 'banner', r.x + r.w / 2, r.y + 10, 0, { force: true });
  }
  G.keep = { r, T, rooms, levels, spirals: sp };
}

// --- Keller, Verlies, Angstloch ----------------------------------------------------------------------------------------
/** Untergeschoss: Keller unter dem Saalbau, Verlies unter dem Gefängnisturm, Angstloch, Fluchttunnel. */
export function below(G) {
  const { K, P } = G;
  const low = G.fl(-1);
  // Keller unter Saal und Anrichte, Treppe aus der Anrichte (bzw. der Küche)
  const hall = G.hall;
  if (hall) {
    const parts = hall.parts.filter((q) => q.kind === 'hall' || q.kind === 'buttery' || (q.kind === 'kitchen' && !hall.parts.some((z) => z.kind === 'buttery')));
    for (const q of parts) K.room(low, { k: 'rect', ...q.r, floor: 'stone' });
    for (let i = 0; i < parts.length - 1; i++) {
      const A = parts[i].r;
      const B = parts[i + 1].r;
      const hor = hall.s.side === 'n' || hall.s.side === 's';
      const e = hor ? (A.x < B.x ? A.x + A.w : A.x) : A.y < B.y ? A.y + A.h : A.y;
      if (hor) K.wall(low, { x1: e, y1: A.y, x2: e, y2: A.y + A.h, kind: 'stone' });
      else K.wall(low, { x1: A.x, y1: e, x2: A.x + A.w, y2: e, kind: 'stone' });
      K.open(low, 'door', hor ? e : A.x + A.w / 2, hor ? A.y + A.h / 2 : e, hor ? Math.PI / 2 : 0, C);
    }
    const from = parts.find((q) => q.kind === 'buttery') || parts[0];
    const R = from.r;
    const hor = hall.s.side === 'n' || hall.s.side === 's';
    // Treppe (3 Felder) quer zur Mauer an einer Seitenwand der Anrichte, das obere Ende zum Hof
    const len = 3;
    const sx = hor ? R.x + HC : R.x + R.w / 2;
    const sy = hor ? R.y + R.h / 2 : R.y + HC;
    const rot = hor ? (hall.s.side === 'n' ? 180 : 0) : hall.s.side === 'w' ? 90 : 270;
    K.link(low, G.fl(0), 'stoneFlight', sx, sy, rot, { va: flightV(len), vb: flightV(len, true) });
    for (const q of parts) furnishRoom(G, low, low.rooms.find((z) => z.x === q.r.x && z.y === q.r.y), 'cellar', hall.s);
    K.label(low, parts[0].r.x + parts[0].r.w / 2, parts[0].r.y + parts[0].r.h / 2, K.t('Cellar (−12 ft)', 'Keller (−12 ft)'));
  }
  // Keller unter dem Bergfried: Zisterne, über die Wendeltreppen erreichbar
  if (G.keep) {
    const { r } = G.keep;
    const room = K.room(low, { k: 'rect', ...r, floor: 'stone' });
    for (const [sx, sy] of G.keep.spirals) K.link(low, G.fl(0), 'spiral', sx, sy, 0, { v: 0 });
    K.tryPut(low, 'well', midSpots(P, room, 100), { in: room, m: 10, s: 0.9 });
    furnishRoom(G, low, room, 'cellar', null);
    K.label(low, r.x + r.w / 2, r.y + r.h / 2 + C, K.t('Keep cellar and cistern (−12 ft)', 'Keller und Zisterne des Bergfrieds (−12 ft)'));
  }
  // Verlies unter dem Gefängnisturm: Wachstube, Gang, Zellen
  const t = G.prisonTower;
  if (t) prison(G, low, t);
  // Angstloch: Loch im Boden einer Wachstube (Torhaus) bzw. eines Turms, darunter eine Zelle ohne Tür
  const gh = G.gate?.guard?.[0];
  let hole = null;
  if (gh) hole = [gh.x + 1.5 * C, gh.y + gh.h - 1.5 * C];
  else {
    const tw = G.towers.find((q) => !q.collapsed && q !== t && q.kind === 'corner' && !q.outer);
    if (tw) hole = [tw.cx + Math.cos(tw.gorge * DEG) * (tw.r - HC) * 0.1 - Math.cos(tw.out * DEG) * 0, tw.cy];
  }
  if (hole) {
    const [hx, hy] = hole.map((v) => Math.round(v / HC) * HC);
    K.put(G.fl(0), 'oubliette', hx, hy, 0, { force: true, v: G.sets.has('prison_break') ? 1 : 0 });
    K.keep(G.fl(0), hx - HC, hy - HC, C, C);
    const cell = K.room(low, { k: 'rect', x: hx - C, y: hy - C, w: 2 * C, h: 2 * C, floor: 'earth' });
    K.put(low, 'bones', hx + 20, hy + 15, P.rnd(0, 360), { force: true });
    if (G.sets.has('prison_break')) K.put(low, 'ropeLadder', hx, hy, 0, { force: true });
    K.label(low, hx, hy - HC, K.t('Oubliette (20 ft drop)', 'Angstloch (20 ft tief)'));
    K.label(G.fl(0), hx, hy + C, K.t('Oubliette', 'Angstloch'));
    void cell;
  }
}

/** Verlies unter einem Turm: Wachstube im Turmfuß, Gang zum Hof hin, Zellen beiderseits, Fluchttunnel (Glanzstück). */
function prison(G, low, t) {
  const { K, P } = G;
  const room = K.room(low, t.round ? { k: 'circle', cx: t.cx, cy: t.cy, r: t.r, floor: 'stone' } : { k: 'rect', x: t.cx - t.r, y: t.cy - t.r, w: 2 * t.r, h: 2 * t.r, floor: 'stone' });
  // Gang in Richtung Hof (Kehle), auf dem Raster – waagrecht oder senkrecht, je nachdem, wo unten noch nichts liegt
  // (der Keller unter dem Saalbau)
  const ux = Math.round(Math.cos(t.gorge * DEG));
  const uy = Math.round(Math.sin(t.gorge * DEG));
  const len = 7 * C;
  const hits = (ddx, ddy) => {
    const x0 = t.cx + ddx * t.r;
    const y0 = t.cy + ddy * t.r;
    const R = ddx ? [Math.min(x0, x0 + ddx * len), t.cy - 2.5 * C, len, 5 * C] : [t.cx - 2.5 * C, Math.min(y0, y0 + ddy * len), 5 * C, len];
    return low.rooms.filter((q) => q !== room && q.k === 'rect' && q.x < R[0] + R[2] && q.x + q.w > R[0] && q.y < R[1] + R[3] && q.y + q.h > R[1]).length;
  };
  const opts = [[ux || 0, ux ? 0 : uy], [uy ? 0 : ux, uy || 0]].filter(([a2, b2]) => a2 || b2);
  const [dx, dy] = opts.find(([a2, b2]) => !hits(a2, b2)) || opts[0];
  const sx = Math.round((t.cx + dx * (t.r - 10)) / HC) * HC;
  const sy = Math.round((t.cy + dy * (t.r - 10)) / HC) * HC;
  const corr = dx ? { k: 'rect', x: dx > 0 ? sx : sx - len, y: Math.round(t.cy / HC) * HC - HC, w: len, h: C, floor: 'stone' } : { k: 'rect', x: Math.round(t.cx / HC) * HC - HC, y: dy > 0 ? sy : sy - len, w: C, h: len, floor: 'stone' };
  K.room(low, corr);
  K.open(low, 'door', dx ? t.cx + dx * t.r : corr.x + HC, dx ? corr.y + HC : t.cy + dy * t.r, dx ? Math.PI / 2 : 0, C, { locked: !G.sets.has('prison_break') && G.locks });
  // Gang und Turmfuß verschmelzen sonst zu einem Raum: die Tür sitzt in einer kurzen Wand quer zum Gang
  K.wall(low, dx ? { x1: t.cx + dx * t.r, y1: corr.y, x2: t.cx + dx * t.r, y2: corr.y + C, kind: 'stone' } : { x1: corr.x, y1: t.cy + dy * t.r, x2: corr.x + C, y2: t.cy + dy * t.r, kind: 'stone' });
  const unlocked = G.sets.has('prison_break');
  for (let k = 0; k < 3; k++) {
    for (const s of [-1, 1]) {
      const a = (dx ? Math.abs(corr.x - (dx > 0 ? sx : sx - len)) : 0) + C + k * 2 * C;
      const c = dx ? { x: dx > 0 ? sx + a : sx - a - 2 * C, y: s < 0 ? corr.y - 2 * C : corr.y + C, w: 2 * C, h: 2 * C } : { x: s < 0 ? corr.x - 2 * C : corr.x + C, y: dy > 0 ? sy + a : sy - a - 2 * C, w: 2 * C, h: 2 * C };
      if (k === 2 && P.R() < 0.4) continue;
      // nicht in den Keller hinein (oder in andere Räume darunter)
      if (low.rooms.some((q) => q.k === 'rect' && q.x < c.x + c.w - 1 && q.x + q.w > c.x + 1 && q.y < c.y + c.h - 1 && q.y + q.h > c.y + 1)) continue;
      K.room(low, { k: 'rect', ...c, floor: 'stone' });
      // Zelle und Gang stoßen aneinander: Trennwand zum Gang und zur nächsten Zelle (sonst verschmelzen die Räume)
      K.wall(low, dx ? { x1: c.x, y1: s < 0 ? c.y + c.h : c.y, x2: c.x + c.w, y2: s < 0 ? c.y + c.h : c.y, kind: 'stone' } : { x1: s < 0 ? c.x + c.w : c.x, y1: c.y, x2: s < 0 ? c.x + c.w : c.x, y2: c.y + c.h, kind: 'stone' });
      K.wall(low, dx ? { x1: c.x + c.w, y1: c.y, x2: c.x + c.w, y2: c.y + c.h, kind: 'stone' } : { x1: c.x, y1: c.y + c.h, x2: c.x + c.w, y2: c.y + c.h, kind: 'stone' });
      K.wall(low, dx ? { x1: c.x, y1: c.y, x2: c.x, y2: c.y + c.h, kind: 'stone' } : { x1: c.x, y1: c.y, x2: c.x + c.w, y2: c.y, kind: 'stone' });
      const doorAt = dx ? [c.x + C, s < 0 ? c.y + c.h : c.y] : [s < 0 ? c.x + c.w : c.x, c.y + C];
      K.open(low, 'door', doorAt[0], doorAt[1], dx ? 0 : Math.PI / 2, C, { locked: !unlocked });
      K.put(low, 'chains', c.x + C, c.y + C, P.rnd(0, 360), { force: true, flat: true });
      if (P.R() < 0.5) K.put(low, P.pick(['bones', 'bedroll', 'bones']), c.x + C + P.rnd(-18, 18), c.y + C + P.rnd(-18, 18), P.rnd(0, 360), { force: true });
    }
  }
  furnishRoom(G, low, room, 'guard', null);
  K.label(low, t.cx, t.cy + t.r * 0.5, K.t('Prison guard room (−12 ft)', 'Wachstube des Verlieses (−12 ft)'));
  K.label(low, corr.x + corr.w / 2, corr.y + corr.h / 2, K.t('Cells', 'Zellen'));
  // Fluchttunnel: Geheimtür am Ende des Gangs, Tunnel nach außen bis zum Kartenrand
  if (G.sets.has('escape_tunnel')) {
    const end = dx ? [dx > 0 ? corr.x + corr.w : corr.x, corr.y + HC] : [corr.x + HC, dy > 0 ? corr.y + corr.h : corr.y];
    K.open(low, 'secret', end[0], end[1], dx ? Math.PI / 2 : 0, C);
    // Tunnel: erst weiter, dann nach außen zum nächsten Kartenrand
    const pts = [end];
    let [x, y] = end;
    const tx = t.cx < G.W / 2 ? -1 : 1;
    for (let i = 0; i < 60; i++) {
      x += (i < 2 ? dx : tx) * C * 0.9 + P.rnd(-10, 10);
      y += (i < 2 ? dy : 0) * C * 0.9 + Math.sin(i * 0.6) * 18;
      pts.push([x, y]);
      if (x < 20 || x > G.W - 20) break;
    }
    low.cave.push(brush(44, pts));
    K.label(low, pts.at(-2)[0], pts.at(-2)[1] - C, K.t('Escape tunnel', 'Fluchttunnel'));
  }
}

// --- Hof -------------------------------------------------------------------------------------------------------------
/** Hof: Brunnen frei im Hof, Wagen, Stapel, Übungsplatz; Deckung alle paar Felder, freie Fläche bleibt. */
export function dressYard(G) {
  const { K, P } = G;
  const fl = G.fl(0);
  for (const Y of yards(G)) {
    const yard = { k: 'rect', x: Y.w.x0, y: Y.w.y0, w: Y.w.x1 - Y.w.x0, h: Y.w.y1 - Y.w.y0 };
    const freeAt = (x, y, m) => {
      const i = Math.floor((x - Y.w.x0) / C);
      const j = Math.floor((y - Y.w.y0) / C);
      for (let dj = -m; dj <= m; dj++) for (let di = -m; di <= m; di++) if (Y.occ.has(`${i + di},${j + dj}`) || i + di < 0 || j + dj < 0 || i + di >= Y.cols || j + dj >= Y.rows) return false;
      return true;
    };
    const putFree = (t, m = 1, opt = {}) => {
      for (let k = 0; k < 40; k++) {
        const x = Y.w.x0 + (1 + P.int(Y.cols - 2)) * C + HC;
        const y = Y.w.y0 + (1 + P.int(Y.rows - 2)) * C + HC;
        if (!freeAt(x, y, m)) continue;
        const o = K.put(fl, t, x, y, opt.rot ?? P.pick([0, 90, 180, 270]) + P.rnd(-8, 8), { in: yard, m: 10, ...opt });
        if (o) {
          markRect(G, x - C, y - C, 2 * C, 2 * C);
          return o;
        }
      }
      return null;
    };
    // Brunnen (mindestens vier Felder von den Mauern) im Kernhof
    if (Y.name === 'inner' && !G.keep) {
      for (let k = 0; k < 60; k++) {
        const x = Y.w.x0 + (4 + P.int(Math.max(1, Y.cols - 8))) * C;
        const y = Y.w.y0 + (4 + P.int(Math.max(1, Y.rows - 8))) * C;
        if (!freeAt(x, y, 2)) continue;
        if (K.put(fl, 'well', x, y, 0, { in: yard, m: 20 })) {
          markRect(G, x - 1.5 * C, y - 1.5 * C, 3 * C, 3 * C);
          K.label(fl, x, y + 1.4 * C, K.t('Well', 'Brunnen'));
          break;
        }
      }
    }
    const busy = G.p.state === 'garrisoned' || G.p.state === 'besieged';
    const things = busy ? ['cart', 'crateStack', 'barrel', 'hay', 'logPile', 'trough', 'wagon', 'barrel', 'crate', 'sack', 'chickens'] : ['brokenCrate', 'cart', 'barrel', 'rnRubble', 'logPile', 'crate'];
    const n = Math.round((Y.cols * Y.rows) / (busy ? 38 : 50));
    for (let i = 0; i < n; i++) putFree(things[i % things.length], 1);
    if (busy && G.p.state === 'garrisoned' && Y.name === (G.twoWards ? 'outer' : 'inner')) {
      putFree('targetButt', 1);
      putFree('dummy', 1);
      putFree('weaponRack', 1);
    }
  }
}

// --- Gelände ---------------------------------------------------------------------------------------------------------
/** Gelände: Graben, Plateau, Wasser, Zufahrt, Bäume; Brücke bzw. Zugbrücke vor dem Tor. */
export function terrain(G, scene) {
  const { K, P, p, W, H } = G;
  const fl = G.fl(0);
  // Umriss aller Türme und Mauern (für Graben und Plateau)
  const xs = G.towers.flatMap((t) => [t.cx - t.r - t.T, t.cx + t.r + t.T]);
  const ys = G.towers.flatMap((t) => [t.cy - t.r - t.T, t.cy + t.r + t.T]);
  // vorspringende, gebogene Mauern reichen weiter hinaus
  for (const b of G.bulges || []) for (const [x, y] of b.pts) xs.push(x - G.Tc, x + G.Tc), ys.push(y - G.Tc, y + G.Tc);
  const gates = [G.outerGate || G.gate].filter(Boolean);
  const gf = gates[0];
  const bx0 = Math.min(...xs) - C;
  const by0 = Math.min(...ys) - C;
  const bx1 = Math.max(...xs) + C;
  const by1 = Math.max(gf.front, Math.max(...ys)) + C;
  const gxx = (gf.x0 + gf.x1) / 2;
  const water = p.site === 'water';
  const hill = p.site === 'hill' || p.plan === 'spur';
  if (hill) {
    // Burgfelsen: Plateau, dessen Kante der Mauer in wechselndem Abstand folgt, Halsgraben im Bogen, Brücke vor dem Tor
    naturalHill(G, scene, gf, gxx);
  } else if (!water || P.R() < 0.6) {
    // Wassergraben in wechselndem Abstand (runde, unregelmäßige Ecken, breitere Stellen, Bach oder Teich), Zugbrücke
    naturalMoat(G, scene, gf, gxx);
    K.put(fl, 'drawbridge', gxx, gf.front + 2.3 * C, 0, { force: true, s: 1.55, v: G.p.state === 'besieged' ? 1 : 0 });
    K.label(fl, gxx + 1.6 * C, gf.front + 2.3 * C, K.t('Drawbridge', 'Zugbrücke'));
  }
  if (water) {
    // Wasser hinter der Burg (Norden) und an einer Flanke
    const side = P.R() < 0.5 ? -1 : 1;
    scene.water.push(brush(4 * C, [[-C, by0 - 4.5 * C], [W + C, by0 - 4.5 * C]]));
    scene.water.push(brush(3 * C, side < 0 ? [[bx0 - 5 * C, -C], [bx0 - 5 * C, H * 0.7]] : [[bx1 + 5 * C, -C], [bx1 + 5 * C, H * 0.7]]));
    G.waterSide = side;
  }
  // Zufahrt: vom unteren Kartenrand zum Tor, mit Knick
  const gy = gf.front + (hill ? 2.4 * C : 3.5 * C);
  const bend = P.rnd(-4, 4) * C;
  const road = [[gxx, gf.front + C], [gxx, gy + 2 * C], [gxx + bend * 0.5, gy + 4 * C], [gxx + bend, H + C]];
  scene.dirt.push(brush(1.1 * C, road));
  scene.paths.push(brush(0.7 * C, road));
  // Bäume und Büsche außerhalb (Füllbereiche füllt der Kartenbauer)
  const spots = shuffle(P, [[0, 0], [W, 0], [0, H], [W, H], [W / 2, 0], [0, H / 2], [W, H / 2]]);
  for (const [fx, fy] of spots.slice(0, 4)) {
    if (fx > bx0 - 4 * C && fx < bx1 + 4 * C && fy > by0 - 4 * C && fy < by1 + 4 * C) continue;
    scene.fills.push({ id: K.uid(), kind: P.pick(['trees', 'mixed', 'bushes', 'rocks']), density: P.rnd(0.5, 0.9), seed: P.int(1e9), shape: { k: 'ellipse', cx: fx, cy: fy, rx: P.rnd(4, 7) * C, ry: P.rnd(4, 7) * C } });
  }
  // Hof: festgetretene Erde, ein gepflasterter Weg vom Tor zum Saal (mit Knick), Erde vor den Türen
  for (const Y of yards(G)) {
    const pts = [];
    for (let y = Y.w.y0 + 1.5 * C; y < Y.w.y1 - C; y += 2.2 * C) pts.push(brush(1.6 * C, [[Y.w.x0 + 1.5 * C + P.rnd(-20, 20), y], [Y.w.x1 - 1.5 * C + P.rnd(-20, 20), y + P.rnd(-30, 30)]]));
    scene.dirt.push(...pts);
  }
  const doorOf = G.hall?.parts.find((q) => q.kind === 'hall')?.door;
  for (const g of [G.gate, G.gate2].filter(Boolean)) {
    const from = [(g.x0 + g.x1) / 2, g.y0 - C];
    const to = g === G.gate && G.gate2 ? [(G.gate2.x0 + G.gate2.x1) / 2, G.gate2.y1 + C] : doorOf || [from[0], G.ward.y0 + 3 * C];
    scene.roads.push(brush(0.85 * C, [from, [from[0], (from[1] + to[1]) / 2], [to[0], (from[1] + to[1]) / 2], to]));
  }
  // Bewuchs im Hof (verlassen, verfallen)
  for (const [x, y, r] of G.extraGrounds || []) scene.grounds.push(brush(r, [[x, y]], { g: G.ruined ? 'ruin' : 'forest' }));
  G.bounds = { bx0, by0, bx1, by1 };
}

// --- Zustand und Glanzstücke ----------------------------------------------------------------------------------------
/** Zustand: Fackeln und Feuerschalen, Banner; belagert: Sturmleitern, Barrikaden, Pechkessel; verlassen und verfallen. */
export function stateDress(G) {
  const { K, P, p } = G;
  const g0 = G.fl(0);
  const g1 = G.fl(1);
  const night = p.time !== 'day';
  // Feuerschalen am Tor und auf dem Wehrgang (besetzt, belagert); bei Tag nur am Tor
  if (G.lit) {
    const g = G.gate;
    for (const sx of [-1, 1]) K.put(g0, 'torch', (g.x0 + g.x1) / 2 + sx * 1.8 * C, g.front + 0.8 * C, 0, { s: 0.8 });
    if (night) for (const c of G.curtains.filter((q) => q.walk)) {
      const hor = c.side === 'n' || c.side === 's';
      for (let a = c.lo + 3 * C; a < c.hi - 2 * C; a += 7 * C) {
        const ac = c.inner + c.outSign * (G.Tc / 2) * 0.5;
        K.put(g1, 'torch', hor ? a : ac, hor ? ac : a, 0, { in: c.walk, m: 4, s: 0.7 });
      }
    }
  }
  if (p.state === 'besieged') {
    // Sturmleitern an der Außenseite der Mauern, Pechkessel und Pfeile auf dem Wehrgang, Barrikade hinter dem Tor
    for (const c of shuffle(P, G.curtains.filter((q) => q.walk)).slice(0, 4)) {
      const hor = c.side === 'n' || c.side === 's';
      const a = c.lo + (c.hi - c.lo) * P.rnd(0.25, 0.75);
      const outer = c.inner + c.outSign * c.T;
      const x = hor ? a : outer + c.outSign * 140;
      const y = hor ? outer + c.outSign * 140 : a;
      const rot = c.side === 'n' ? 180 : c.side === 's' ? 0 : c.side === 'w' ? 90 : 270;
      K.put(g0, 'siegeLadder', x, y, rot + P.rnd(-8, 8), { force: true });
      const ac = c.inner + c.outSign * (c.T / 2);
      K.put(g1, 'arrows', hor ? a + C : ac, hor ? ac : a + C, P.rnd(0, 360), { in: c.walk, m: 2 });
      K.put(g1, 'cauldron', hor ? a - C : ac, hor ? ac : a - C, 0, { in: c.walk, m: 2, s: 0.8 });
    }
    const g = G.gate;
    K.put(g0, 'logBarricade', (g.x0 + g.x1) / 2, g.y0 - 2.2 * C, 0, { force: true });
    for (let i = 0; i < 3; i++) K.put(g0, 'campfire', G.ward.x0 + P.rnd(3, 8) * C, G.ward.y0 + P.rnd(3, 8) * C, 0, {});
    // Belagerungslager vor der Burg
    const yb = (G.bounds?.by1 ?? G.H - 6 * C) + 6 * C;
    for (let i = 0; i < 5; i++) K.put(g0, P.pick(['mantlet', 'mantlet', 'chevalDeFrise', 'tent']), P.rnd(4, G.W / C - 4) * C, yb + P.rnd(0, 3) * C, P.rnd(-10, 10), {});
  }
  if (p.state === 'abandoned' || G.ruined) {
    // Bewuchs im Hof, Schutt
    for (const Y of yards(G)) {
      for (let i = 0; i < 4; i++) G.extraGrounds = [...(G.extraGrounds || []), [Y.w.x0 + P.rnd(0.2, 0.8) * (Y.w.x1 - Y.w.x0), Y.w.y0 + P.rnd(0.2, 0.8) * (Y.w.y1 - Y.w.y0), P.rnd(1.5, 3) * C]];
    }
  }
  if (G.ruined) {
    // Schutt an den Mauern, Breschen in ein bis zwei Mauerstücken
    for (const c of shuffle(P, G.curtains.filter((q) => q.hi - q.lo > 6 * C && q.side !== 's')).slice(0, 1 + P.int(2))) breach(G, c);
    for (const t of G.towers.filter((q) => q.collapsed)) {
      for (let i = 0; i < 4; i++) {
        const a = P.rnd(0, 6.283);
        const d = P.rnd(0, t.r * 0.45);
        K.put(g0, 'rubbleHeap', t.cx + Math.cos(a) * d, t.cy + Math.sin(a) * d, P.rnd(0, 360), { force: true, s: P.rnd(0.7, 1) });
      }
      K.label(g0, t.cx, t.cy + t.r * 0.7, G.K.t('Collapsed tower (rubble, difficult terrain)', 'Eingestürzter Turm (Schutt, schwieriges Gelände)'));
    }
  }
}

/** Bresche in einem Mauerstück: Lücke durch die Mauer, Schutthalden innen und außen, der Wehrgang endet dort. */
function breach(G, c) {
  const { K, P } = G;
  const hor = c.side === 'n' || c.side === 's';
  // Stelle: beiderseits frei (kein Mauerwerk, kein Gebäude dahinter)
  const mass = K.mass(G.fl(0));
  const d = c.T / 2 + C;
  const free = (a) => [-1, 1].every((s) => {
    const [x, y] = hor ? [a, c.mid + s * d] : [c.mid + s * d, a];
    return !inMass(mass, x, y, 30) && !G.fl(0).rooms.some((r) => inside(r, x, y, -40));
  });
  const cands = [];
  for (let a = Math.ceil((c.lo + 2.5 * C) / C) * C; a <= c.hi - 2.5 * C; a += C) if (free(a)) cands.push(a);
  if (!cands.length) return false;
  const at = cands[Math.floor(cands.length / 2 + P.rnd(-0.4, 0.4) * cands.length) % cands.length];
  const w = 3 * C;
  K.open(G.fl(0), 'gap', hor ? at : c.mid, hor ? c.mid : at, hor ? 0 : Math.PI / 2, w);
  for (const s of [-1, 1]) {
    K.put(G.fl(0), 'rubbleHeap', hor ? at + P.rnd(-30, 30) : c.mid + s * d, hor ? c.mid + s * d : at + P.rnd(-30, 30), P.rnd(0, 360), { s: 1.3 });
    K.put(G.fl(0), 'rnRubble', hor ? at + P.rnd(-60, 60) : c.mid + s * (d + 40), hor ? c.mid + s * (d + 40) : at + P.rnd(-60, 60), P.rnd(0, 360), {});
  }
  // Wehrgang: in der Lücke kein Boden (die Brüstungen bekommen dort Lücken, der Gang ein Loch)
  if (c.walk) {
    // genau darunter liegt der Schutt der Bresche
    K.put(G.fl(1), 'floorHole', hor ? at : c.mid, hor ? c.mid : at, hor ? 0 : 90, { force: true, s: Math.min(1.3, c.T / 140) });
    K.put(G.fl(0), 'rubbleHeap', hor ? at : c.mid, hor ? c.mid : at, P.rnd(0, 360), { force: true, s: 1.1 });
    for (const q of [c.parapet, c.rear]) if (q) K.open(G.fl(1), 'gap', hor ? at : q.x1, hor ? q.y1 : at, hor ? 0 : Math.PI / 2, w);
  }
  K.label(G.fl(0), hor ? at : c.mid, hor ? c.mid - c.outSign * (c.T / 2 + 1.6 * C) : at, G.K.t('Breach (rubble slope, difficult terrain)', 'Bresche (Schutthang, schwieriges Gelände)'));
}

/** Glanzstücke: Bresche, Festsaal, Gefangenenbefreiung, Stallbrand, Wurfmaschine, Wassertor, Fallgitter-Falle. */
export function setPieces(G) {
  const { K, P, sets } = G;
  if (sets.has('breach') && !G.ruined) {
    for (const c of shuffle(P, G.curtains.filter((q) => q.hi - q.lo > 6 * C && q.side !== 's'))) if (breach(G, c) !== false) break;
  }
  if (sets.has('stable_fire')) {
    const st = G.buildings.flatMap((b) => b.parts).find((q) => q.kind === 'stable');
    // ohne Stall brennt ein anderer Nebenbau (Scheune, Speicher, Schmiede, Unterkunft) bzw. ein Schuppen an der Mauer
    const alt = st || G.buildings.flatMap((b) => b.parts).find((q) => ['granary', 'bakehouse', 'smithy', 'barracks', 'store'].includes(q.kind));
    const shed = !alt && G.fl(0).objects.find((o) => o.t === 'roofPlane');
    if (shed) {
      let n = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (n < 2 && K.put(G.fl(0), 'deckFire', shed.x + dx * 1.2 * C, shed.y + dy * 1.2 * C, 0, { flat: true, s: 0.7, keepIt: true })) n++;
      if (n) K.label(G.fl(0), shed.x, shed.y + 1.6 * C, K.t('Fire!', 'Feuer!'));
    }
    // gar kein Nebenbau: Heu oder Holz im Hof fängt Feuer
    if (!alt && !shed) {
      const fuel = G.fl(0).objects.find((o) => ['hay', 'haystack', 'logPile', 'cart', 'wagon'].includes(o.t));
      const at = fuel ? [fuel.x, fuel.y] : [(G.ward.x0 + G.ward.x1) / 2, (G.ward.y0 + G.ward.y1) / 2];
      let n = 0;
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) if (n < 2 && K.put(G.fl(0), 'deckFire', at[0] + dx * C, at[1] + dy * C, 0, { flat: true, s: 0.7, keepIt: true })) n++;
      if (n) K.label(G.fl(0), at[0], at[1] + 1.2 * C, K.t('Fire!', 'Feuer!'));
    }
    if (alt && !st) {
      for (let i = 0; i < 2; i++) K.scatter(G.fl(0), 'deckFire', alt.room, { m: 10, s: 0.7, flat: true, tries: 40, keepIt: true });
      if (G.fl(0).objects.some((o) => o.t === 'deckFire')) K.label(G.fl(0), alt.r.x + alt.r.w / 2, alt.r.y + alt.r.h / 2 + C, K.t('Fire!', 'Feuer!'));
    }
    if (st) {
      let fires = 0;
      for (let i = 0; i < 2; i++) if (K.scatter(G.fl(0), 'deckFire', st.room, { m: 10, s: 0.7, flat: true, tries: 40, keepIt: true })) fires++;
      if (!fires && st.door) if (K.put(G.fl(0), 'deckFire', st.door[0], st.door[1], 0, { flat: true, s: 0.7, keepIt: true })) fires++;
      if (fires) {
        K.label(G.fl(0), st.r.x + st.r.w / 2, st.r.y + st.r.h / 2 + C, K.t('Fire!', 'Feuer!'));
      }
    }
  }
  if (sets.has('siege_engine')) {
    let n = 0;
    for (const t of shuffle(P, G.towers.filter((q) => q.roof && !q.outer))) {
      if (n >= 2) break;
      const R = t.roof.r ?? t.roof.w / 2;
      const cands = [];
      for (const f of [0, 0.3, 0.45]) for (const da of [180, 135, 225, 90, 270, 45, 315, 0]) cands.push([t.cx + Math.cos((t.out + da) * DEG) * R * f, t.cy + Math.sin((t.out + da) * DEG) * R * f, t.out + 90]);
      if (K.tryPut(G.fl(2), 'ballista', cands, { in: t.roof, m: 6, keepIt: true })) n++;
    }
    if (n) K.label(G.fl(2), G.ward.x0 + 2 * C, G.ward.y0 - 2 * C, K.t('Ballistae on the tower roofs', 'Wurfgeschütze auf den Turmdächern'));
    // ohne Turmdächer (Ruine): auf dem Wehrgang, sonst im Hof
    if (!n) for (const c of shuffle(P, G.curtains.filter((q) => q.walk))) if (K.scatter(G.fl(1), 'ballista', c.walk, { m: 2, tries: 12, keepIt: true })) {
      n++;
      break;
    }
    if (!n) for (const Y of yards(G)) if (!n && K.scatter(G.fl(0), 'ballista', { k: 'rect', x: Y.w.x0, y: Y.w.y0, w: Y.w.x1 - Y.w.x0, h: Y.w.y1 - Y.w.y0 }, { m: 2 * C, tries: 30, keepIt: true })) n++;
  }
  if (sets.has('water_gate')) {
    // Pforte in der Mauer abseits des Tors, außen eine Treppe hinab und ein Anleger
    // Nordmauer nach draußen (nicht die Quermauer zwischen zwei Höfen); beim doppelten Ring die äußere
    // (beim doppelten Ring liegt die Nordseite der Kernburg frei – der äußere Ring umschließt nur die Angriffsseite);
    // findet sich dort nichts, eine Flanke
    const outward = (q) => !q.slant && !q.outer && q.hi - q.lo > 5 * C && (q.side === 'n' ? Math.abs(q.inner - G.ward.y0) < 1 : q.side === 'w' ? Math.abs(q.inner - G.ward.x0) < 1 && !G.concentric : q.side === 'e' ? Math.abs(q.inner - G.ward.x1) < 1 && !G.concentric : false);
    const top = [...shuffle(P, G.curtains.filter((q) => outward(q) && q.side === 'n')), ...shuffle(P, G.curtains.filter((q) => outward(q) && q.side !== 'n'))];
    const g0 = G.fl(0);
    let done = false;
    const mass = K.mass(g0);
    for (const c of top) {
      const hor = c.side === 'n' || c.side === 's';
      const outer = c.inner + c.outSign * c.T;
      const d = outer + c.outSign * 2.5 * C;
      const pt = (along, across) => (hor ? [along, across] : [across, along]);
      const rot = c.side === 'n' ? 180 : c.side === 'w' ? 90 : 270;
      const ats = [];
      for (let a = Math.ceil((c.lo + 2 * C) / C) * C + HC; a < c.hi - 2 * C; a += C) ats.push(a);
      // lieber in den Hof; sonst in einen Bau an der Mauer (Keller, Küche)
      for (const at of [...shuffle(P, [...ats]), ...ats.map((a) => -a)]) {
        const yardOnly = at > 0;
        const a = Math.abs(at);
        // innen kein Mauerwerk hinter der Pforte, außen Platz für die Treppe (und den Anleger)
        const [ix, iy] = pt(a, c.inner - c.outSign * HC);
        if (inMass(mass, ix, iy, 6) || (yardOnly && g0.rooms.some((r) => inside(r, ix, iy, -6)))) continue;
        const [sx, sy] = pt(a, d);
        if (!K.fits(g0, K.foot('stairs', sx, sy, rot), {})) continue;
        const [px, py] = pt(a, d + c.outSign * 2.5 * C);
        const pier = G.p.site === 'water' ? K.foot('pier', px, py, hor ? 0 : 90, 1.3) : null;
        K.put(g0, 'stairs', sx, sy, rot, { keepIt: true });
        if (pier && K.fits(g0, pier, {})) K.put(g0, 'pier', px, py, hor ? 0 : 90, { s: 1.3, keepIt: true });
        const [dx, dy] = pt(a, c.mid);
        K.open(g0, 'door', dx, dy, hor ? 0 : Math.PI / 2, C, { locked: true });
        const [lx, ly] = pt(a, d + c.outSign * C);
        K.label(g0, lx, ly, K.t('Water gate (postern)', 'Wassertor (Pforte)'));
        done = true;
        break;
      }
      if (done) break;
    }
  }
  if (sets.has('portcullis_trap')) {
    const g = G.gate;
    K.label(G.fl(0), (g.x0 + g.x1) / 2 + 1.6 * C, (g.y0 + g.y1) / 2 - C, K.t('Portcullis trap: both grilles drop, murder holes above', 'Fallgitter-Falle: beide Gitter fallen, Mordlöcher darüber'));
  }
  if (sets.has('prison_break')) {
    const t = G.prisonTower;
    if (t) K.label(G.fl(0), t.cx, t.cy, K.t('Guard room – keys in the chest', 'Wachstube – Schlüssel in der Truhe'));
  }
  void box;
  void inside;
}
