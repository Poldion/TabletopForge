// Kartenbauer, Generator „town“: Ausstattung (Regelwerk Abschnitte 3.3, 3.5–3.7, 4, 5). Die Bühne je Viertel – Markt
// mit Standreihen Rücken an Rücken und Gängen von zwei Feldern, Brunnen oder Marktkreuz abseits der Mitte auf der Linie
// der belebtesten Zugänge, Pranger am Rand, Karren beim Abladen; Handwerkerplatz mit Waren vor den Werkstätten;
// Brunnen oder Standbild mit Bänken im reichen Viertel; Schlamm, Pfützen und Unrat im Elendsviertel; Kai mit Kran,
// Pollern, Stegen, Booten und Ladegut; Anger mit Teich, großem Baum und Kirche. An den Häusern Klappläden,
// Zunftzeichen, Kellerluken, Fässer; in den Höfen Holz, Fässer, Brunnen, Abort, Tiere, Gärten, Schuppen. Leitern alle
// 10–15 Felder als Weg aufs Dach, Menschenmengen, Laternen am Abend, Deckung auf großen freien Flächen.
import { C, K_STREET, K_SQUARE, K_WATER, K_QUAY, K_GREEN, K_HOUSE, K_YARD, S_MAIN, ri, at, inGrid } from './town-grid.js';
import { cornersOf, obbHit, addRoom, shuffle } from './building-core.js';
import { townRoofV, townRoofDims, crowdDims, lineDims } from './town-dims.js';
import { roofFor } from './town-build.js';
import { frame as mkFrame, inConvex, rotToward, DEG } from './town-geom.js';

/** Richtung (Grad) eines Vektors wie die x-Achse eines Bildes. */
const angOf = (t) => Math.round(Math.atan2(t[1], t[0]) * DEG * 100) / 100;
/** Liegt der Punkt (Felder) unter dem Dach des Hauses (Hofhaus: unter einem Flügel)? */
const underHouse = (h, x, y) => (h.wings ? h.wings.some((w) => inConvex(w.poly, x, y)) : !!h.poly && inConvex(h.poly, x, y));

const PUB = new Set([K_STREET, K_SQUARE, K_QUAY, K_GREEN]);
const YARD = new Set([K_YARD]);
const ANY_OUT = new Set([K_STREET, K_SQUARE, K_QUAY, K_GREEN, K_YARD]);
// vor einer Hausfront: auch das halbe Feld vor einer zurückgesetzten Front (zählt im Raster zum Haus; das Dach selbst
// verhindert die Überlappung mit dem Haus)
const FRONT = new Set([...PUB, K_HOUSE]);
const BACK = new Set([...ANY_OUT, K_HOUSE]);

/** Liegt die Grundfläche ganz auf Feldern der erlaubten Arten? */
function onKinds(G, q, kinds) {
  const pts = [...cornersOf(q, -6), [q.x, q.y]];
  return pts.every(([x, y]) => kinds.has(at(G.grid, Math.floor(x / C), Math.floor(y / C))));
}
/** Berührt die Grundfläche eine freistehende Mauer? */
function onWall(G, q, pad = 6) {
  for (const w of G.ground.walls) {
    const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
    const wb = { x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2, hw: len / 2 + 4, hh: 7 + pad, rot: (Math.atan2(w.y2 - w.y1, w.x2 - w.x1) * 180) / Math.PI };
    if (obbHit(q, wb)) return true;
  }
  return false;
}

/**
 * Gegenstand draußen setzen (Lage in Feldern): nicht ins Wasser, nur auf erlaubte Feldarten (kinds, Voreinstellung
 * öffentlich), nicht auf Mauern; tries Versuche mit Streuung spread. Liefert das Objekt oder null.
 */
export function place(G, t, x, y, rot = 0, opt = {}) {
  const { K, P } = G;
  if (!K.known(t)) return null;
  const kinds = opt.kinds || PUB;
  for (let k = 0; k < (opt.tries ?? 1); k++) {
    const r = k * (opt.spread ?? 0.4);
    const px = (x + (k ? P.rnd(-r, r) : 0)) * C;
    const py = (y + (k ? P.rnd(-r, r) : 0)) * C;
    const a = rot + (k && opt.turn !== false ? P.rnd(-12, 12) : 0);
    const q = K.foot(t, px, py, a, opt.s ?? 1, opt.dims);
    if (!opt.anyKind && !onKinds(G, q, kinds)) continue;
    if (!opt.overWall && onWall(G, q)) continue;
    const o = K.put(G.ground, t, px, py, a, { out: true, wallGap: 4, ...opt });
    if (o) return o;
  }
  return null;
}

/** Warengruppe dicht beieinander (wie cluster im Generator „building“). */
export function group(G, x, y, types, opt = {}) {
  const { P } = G;
  const placed = [];
  for (const t of types) {
    let ok = null;
    for (let k = 0; k < 16 && !ok; k++) {
      const a = P.rnd(0, 6.283);
      const d = k ? P.rnd(0.45, 0.8 + k * 0.05) : 0;
      ok = place(G, t, x + Math.cos(a) * d, y + Math.sin(a) * d, Math.floor(P.R() * 4) * 90 + P.rnd(-8, 8), { pad: 1, ...opt });
    }
    if (ok) placed.push(ok);
  }
  return placed;
}

// --- Bühne -----------------------------------------------------------------------------------------------------------------

/** Mitte der Hauptstraße an Spalte i (Felder). */
const mainMid = (G, i) => {
  const b = G.main.band.get(Math.max(0, Math.min(G.cols - 1, Math.floor(i))));
  return b ? (b[0] + b[1]) / 2 : G.rows / 2;
};

/** Freie Gasse von zwei Feldern längs der Hauptstraße (Durchgangsverkehr). */
export function clearLane(G) {
  let pm = null;
  for (let i = 0; i < G.cols; i++) {
    const b = G.main.band.get(i);
    if (!b) continue;
    const m = Math.floor((b[0] + b[1]) / 2);
    G.K.reserve(G.ground, i, m);
    if (b[1] - b[0] >= 4) G.K.reserve(G.ground, i, m - 1);
    // die Straße springt um eine Reihe: an der Stelle beide Reihen in beiden Spalten frei (kein Weg über Eck)
    if (pm != null && pm !== m) {
      for (const r of [pm, m]) {
        G.K.reserve(G.ground, i, r);
        G.K.reserve(G.ground, i - 1, r);
      }
    }
    pm = m;
  }
  // alle übrigen Straßen und Gassen (im Dorf auch die Feldwege hinter den Höfen), nicht die schmalen Durchgänge
  for (const st of G.streets) {
    if (st === G.main || st.alley) continue;
    let prev = null;
    const res = (k, m) => (st.dir === 'h' ? G.K.reserve(G.ground, k, m) : G.K.reserve(G.ground, m, k));
    for (const [k, b] of st.band) {
      // schmaler Kai am Fluss: alles außer der Kante (Poller) frei; sonst die mittlere Reihe – an einem Versprung der
      // Gasse die gemeinsame Reihe beider Abschnitte (in beiden Spalten), damit der freie Weg nicht über Eck geht
      const rows = st.quay && b[1] - b[0] <= 3 ? Array.from({ length: b[1] - b[0] - 1 }, (_, t) => b[0] + t) : st.quay ? [b[0] + 1, b[0] + 2] : [Math.floor((b[0] + b[1]) / 2)];
      for (const m of rows) res(k, m);
      if (prev && !rows.includes(prev.rows[0])) {
        for (let m = Math.max(prev.b[0], b[0]); m < Math.min(prev.b[1], b[1]); m++) {
          res(k, m);
          res(prev.k, m);
        }
      }
      prev = { k, b, rows };
    }
  }
}

/** Standreihen auf dem Platz: Paare Rücken an Rücken, Gänge von zwei Feldern, Lücke alle 4–6 Stände. */
function stallRows(G, s, laneTop) {
  const { P, params } = G;
  const empty = params.crowd === 'empty';
  const rows = [];
  for (let y = s.y0 + 1.6; y + 1.6 <= laneTop - 0.4; y += 4) rows.push(y);
  let n = 0;
  rows.forEach((y, ri0) => {
    // Fisch und Fleisch in einer eigenen Reihe
    const perish = ri0 === rows.length - 1 && rows.length > 1;
    for (const [dy, rot] of [[0, 180], [1.15, 0]]) {
      let x = s.x0 + 1.6 + P.rnd(0, 0.6);
      let k = 0;
      const brk = ri(P, 4, 6);
      while (x < s.x1 - 1.4) {
        if (k === brk) {
          x += 1.6;
          k = 0;
          continue;
        }
        const booth = !perish && P.R() < 0.3;
        const t = booth ? 'stall' : 'stallTable';
        const v = booth ? ri(P, 0, 99) : empty && P.R() < 0.6 ? 7 : perish ? (P.R() < 0.5 ? 3 : 6) : [0, 1, 2, 4, 5][ri(P, 0, 4)];
        const o = place(G, t, x + (booth ? 0.5 : 0.25), y + dy + (booth ? (rot ? 0.25 : -0.25) : 0), rot + P.rnd(-3, 3), { v, tries: 2, spread: 0.15, kinds: new Set([K_SQUARE]) });
        x += booth ? 2.7 : 2.15;
        if (o) n++;
        k++;
      }
    }
  });
  return n;
}

/** Bühne je Viertel ausstatten. */
export function stage(G) {
  const { P, params } = G;
  const q = params.quarter;
  const s = G.stage;
  if (!s) return;
  if (s.quay) return quay(G);
  if (s.green) return green(G);
  const midY = mainMid(G, (s.x0 + s.x1) / 2);
  const laneTop = Math.floor(midY) - 1; // oberste Zeile der freien Fahrgasse
  const busy = { empty: 0, some: 1, full: 2 }[params.crowd] ?? 1;
  // Brunnen, Marktkreuz oder Brunnenstock: abseits der Mitte auf der Linie zwischen westlichem Zugang und NO-Ecke
  const t0 = P.rnd(0.3, 0.42);
  const ax = s.x0;
  const ay = midY;
  const bx = s.x1 - 1;
  const by = s.y0 + 1;
  const fx = ax + (bx - ax) * t0;
  const fy = Math.min(laneTop - 0.9, ay + (by - ay) * t0);
  const focal = q === 'market' ? (P.R() < 0.5 ? 'marketCross' : 'well') : q === 'rich' ? (P.R() < 0.6 ? 'fountain' : 'statue') : q === 'slum' ? 'pump' : P.R() < 0.5 ? 'well' : 'pump';
  const fo = place(G, focal, fx, fy, 0, { tries: 14, spread: 0.6, kinds: new Set([K_SQUARE, K_STREET]), anchor: true, s: focal === 'fountain' ? 1.1 : 1 });
  if (fo && focal !== 'marketCross') G.K.put(G.ground, 'bench', fo.x + 150 * (P.R() < 0.5 ? -1 : 1), fo.y, 90, { out: true, s: 0.6 });
  if (q === 'market') {
    stallRows(G, s, laneTop);
    place(G, 'stocks', s.x1 - 1.6, s.y0 + 0.8, 0, { tries: 12, spread: 0.5, kinds: new Set([K_SQUARE]) });
    // Karren beim Abladen am Rand, Pferd
    const cart = place(G, P.R() < 0.5 ? 'cart' : 'wagon', s.x0 + 1.2, s.y0 + 1.8, P.rnd(-15, 15), { tries: 12, spread: 0.6, kinds: new Set([K_SQUARE]) });
    if (cart && busy) group(G, cart.x / C + 1.2, cart.y / C + 0.4, ['crate', 'sack', 'barrel'], { kinds: new Set([K_SQUARE]) });
    for (let i = 0; i < 1 + busy; i++) place(G, 'handcart', P.rnd(s.x0 + 1, s.x1 - 1), P.rnd(s.y0 + 1, laneTop), P.rnd(0, 360), { tries: 10, spread: 1, kinds: new Set([K_SQUARE]), v: ri(P, 0, 3) });
  } else if (q === 'craftsmen') {
    // Waren und Werkstoff der Werkstätten am Platzrand
    for (let k = 0; k < 3 + busy; k++) group(G, P.rnd(s.x0 + 1, s.x1 - 1), P.rnd(s.y0 + 0.8, laneTop), shuffle(P, ['logs', 'barrel', 'crate', 'logPile', 'sack']).slice(0, 2), { kinds: new Set([K_SQUARE]) });
    if (P.R() < 0.7) place(G, 'vats', P.rnd(s.x0 + 1.5, s.x1 - 1.5), s.y0 + 1.2, 0, { tries: 14, spread: 0.6, kinds: new Set([K_SQUARE]) });
    place(G, 'grindstone', P.rnd(s.x0 + 1, s.x1 - 1), P.rnd(s.y0 + 1, laneTop), P.rnd(0, 360), { tries: 10, spread: 0.8, kinds: new Set([K_SQUARE]) });
    place(G, 'handcart', P.rnd(s.x0 + 1, s.x1 - 1), P.rnd(s.y0 + 1, laneTop), P.rnd(0, 360), { tries: 10, spread: 1, kinds: new Set([K_SQUARE]), v: 3 });
    if (busy) place(G, 'stallTable', P.rnd(s.x0 + 1.5, s.x1 - 1.5), s.y0 + 1, 0, { tries: 10, spread: 0.8, kinds: new Set([K_SQUARE]), v: 2 });
    // kleiner Platz: Bauholz und Fässer dann eben an der Straße
    for (let k = 0; k < 30 && !G.ground.objects.some((o) => o.t === 'logs' || o.t === 'logPile'); k++) place(G, P.R() < 0.5 ? 'logs' : 'logPile', P.rnd(1, G.cols - 1), P.rnd(1, G.rows - 1), P.R() < 0.5 ? 0 : 90, { kinds: PUB });
  } else if (q === 'rich') {
    // Bänke und Pflanzkübel um die Mitte, Bäume in einer Reihe, eine Kutsche
    for (let k = 0; k < 4; k++) place(G, k % 2 ? 'planter' : 'bench', P.rnd(s.x0 + 1, s.x1 - 1), s.y0 + 0.6, 0, { tries: 10, spread: 0.6, kinds: new Set([K_SQUARE]), s: k % 2 ? 1 : 0.7 });
    for (let x = s.x0 + 1.5; x < s.x1 - 1; x += P.rnd(3.2, 4.2)) place(G, 'tree', x, s.y0 + 1.4, P.rnd(0, 360), { s: P.rnd(0.42, 0.52), tries: 3, spread: 0.2, kinds: new Set([K_SQUARE]) });
    const cart = place(G, 'wagon', s.x1 - 2, (s.y0 + laneTop) / 2 + 0.5, 90 + P.rnd(-10, 10), { tries: 10, spread: 0.6, kinds: new Set([K_SQUARE]) });
    if (cart) place(G, 'horse', cart.x / C - 2.2, cart.y / C, 90, { tries: 6, spread: 0.3, kinds: new Set([K_SQUARE, K_STREET]) });
    if (busy) place(G, 'stallTable', P.rnd(s.x0 + 2, s.x1 - 2), s.y0 + 1.2, 0, { tries: 10, spread: 0.6, kinds: new Set([K_SQUARE]), v: 4 });
  } else {
    // Elendsviertel: Unrat, Pfützen, Feuer in der Tonne, Kisten
    for (let k = 0; k < 4; k++) G.K.put(G.ground, 'puddle', P.rnd(s.x0 + 1, s.x1 - 1) * C, P.rnd(s.y0 + 1, s.y1 - 1) * C, P.rnd(0, 360), { flat: true, s: P.rnd(0.5, 0.8) });
    group(G, P.rnd(s.x0 + 1, s.x1 - 1), s.y0 + 0.8, ['rubble', 'brokenCrate', 'crate'], { kinds: new Set([K_SQUARE]) });
    const fire = place(G, 'firePit', P.rnd(s.x0 + 1.5, s.x1 - 1.5), (s.y0 + laneTop) / 2, 0, { tries: 12, spread: 0.6, kinds: new Set([K_SQUARE]) });
    if (fire && busy) place(G, 'crowdKnot', fire.x / C + 1.6, fire.y / C, 0, { ghost: true, v: 0, dims: crowdDims(0), tries: 6, spread: 0.3, kinds: new Set([K_SQUARE, K_STREET]) });
  }
}

/** Kai: Poller an der Kante, Kran, Ladegut vor den Speichern, Stege mit Booten, ein Schiff längsseits (L), Fischstand. */
function quay(G) {
  const { K, P, params } = G;
  const S = params.size === 'S' ? 0 : params.size === 'M' ? 1 : 2;
  const { y0, y1 } = G.quay || { y0: G.water.y0 - 2, y1: G.water.y0 };
  const edge = y1;
  const qk = new Set([K_QUAY]);
  // Stege (offene Räume aus Planken) ins Wasser
  const piers = [];
  for (let k = 0; k < 1 + S; k++) {
    for (let tries = 0; tries < 10; tries++) {
      const x = ri(P, 2, G.cols - 4);
      if (piers.some((p) => Math.abs(p - x) < 6)) continue;
      const len = Math.min(G.rows - edge - 1, ri(P, 3, 5));
      if (len < 2) break;
      addRoom(G.ground, K.o.uid, x, edge, 2, len, 'wood', { open: true, name: 'pier' });
      for (let j = 0; j < len; j++) for (const i of [x, x + 1]) G.grid.kind[(edge + j) * G.cols + i] = K_QUAY;
      piers.push(x);
      for (let j = 1; j < len; j += 2.5) {
        for (const sg of [0, 2]) K.put(G.ground, 'bollard', (x + sg) * C, (edge + j) * C, 90, { force: true, s: 0.5 });
        const bxp = x + (P.R() < 0.5 ? -0.75 : 2.75);
        if (P.R() < 0.8 && bxp > 0.6 && bxp < G.cols - 0.6 && edge + j + 1.2 < G.rows) K.put(G.ground, 'boat', bxp * C, (edge + j + 1.1) * C, P.rnd(-6, 6), { pad: 4 });
      }
      break;
    }
  }
  G.piers = piers;
  const pierAt = (x0, x1) => piers.some((p) => p < x1 + 0.5 && p + 2 > x0 - 0.5);
  // Kran an der Kante
  for (let k = 0; k < 10; k++) {
    const x = P.rnd(3, G.cols - 3);
    if (pierAt(x - 2, x + 2)) continue;
    // der Ausleger ragt über das Wasser, der Sockel steht an der Kante
    if (at(G.grid, Math.floor(x), edge - 1) !== K_QUAY) continue;
    if (place(G, 'quayCrane', x, edge - 1.1, 0, { anyKind: true, anchor: true, walk: false })) break;
  }
  // Schiff längsseits (groß) bzw. Boote an der Kante
  if (S === 2 && G.rows - edge >= 3) {
    for (let k = 0; k < 10; k++) {
      const x = P.rnd(4, G.cols - 4);
      if (pierAt(x - 3, x + 3)) continue;
      if (K.put(G.ground, 'ship', x * C, (edge + 1.45) * C, 90 + (P.R() < 0.5 ? 0 : 180), { pad: 6 })) break;
    }
  }
  for (let k = 0; k < 2 + S; k++) {
    for (let t = 0; t < 8; t++) {
      const x = P.rnd(1.6, G.cols - 1.6);
      if (pierAt(x - 1.2, x + 1.2)) continue;
      if (K.put(G.ground, 'boat', x * C, (edge + 0.6) * C, 90 + P.rnd(-4, 4), { pad: 4 })) break;
    }
  }
  for (let x = 1.5 + P.rnd(0, 2); x < G.cols - 1; x += P.rnd(4, 6)) if (!pierAt(x, x)) place(G, 'bollard', x, edge - 0.3, 0, { s: 0.6, kinds: qk, walk: false });
  // Ladegut vor den Speichern (an den Hauswänden), Netze, Anker, Fischstand
  for (const h of G.houses.filter((q2) => q2.warehouse && !q2.enter)) {
    if (P.R() < 0.6) group(G, h.rect.x + h.rect.w / 2 + P.rnd(-1, 1), y0 + 0.6, shuffle(P, ['crate', 'barrel', 'sack', 'crateStack', 'crate']).slice(0, 3), { kinds: qk });
  }
  for (let k = 0; k < 2; k++) K.put(G.ground, 'net', P.rnd(2, G.cols - 2) * C, (y0 + 0.9) * C, P.rnd(-10, 10), { flat: true, s: 0.8 });
  place(G, 'anchor', P.rnd(2, G.cols - 2), y0 + 0.7, P.rnd(-20, 20), { tries: 10, spread: 1, kinds: qk });
  place(G, 'stallTable', P.rnd(3, G.cols - 3), y0 + 0.8, 0, { tries: 12, spread: 1.5, kinds: qk, v: 3 });
  place(G, 'handcart', P.rnd(3, G.cols - 3), (y0 + y1) / 2, 90, { tries: 12, spread: 1.5, kinds: qk, v: 0 });
}

/** Anger: Teich mit Schilf, großer Baum mit Bank, Brunnen, Gänse und Kühe, ein Heuwagen. */
function green(G) {
  const { K, P, params, scene } = G;
  const s = G.stage;
  const gk = new Set([K_GREEN]);
  const cy = (s.y0 + s.y1) / 2;
  // Teich an einem Ende der Linse
  const left = P.R() < 0.5;
  const px = left ? s.cx - s.half * 0.45 : s.cx + s.half * 0.45;
  const pr = Math.min(1.6, (s.y1 - s.y0) / 4);
  if (!G.church || Math.abs(G.church.cx - px) > 8) {
    scene.water.push({ k: 'brush', r: Math.round(pr * C), pts: [[(px - 1) * C, cy * C], [(px + 1) * C, (cy + 0.3) * C]] });
    for (let j = Math.floor(cy - pr); j <= Math.ceil(cy + pr); j++) for (let i = Math.floor(px - 1 - pr); i <= Math.ceil(px + 1 + pr); i++) if (Math.hypot(Math.max(0, Math.abs(i + 0.5 - px) - 1), j + 0.5 - cy) < pr + 0.3 && at(G.grid, i, j) === K_GREEN) G.grid.kind[j * G.cols + i] = K_WATER;
    place(G, 'reeds', px - pr - 1.2, cy - 0.4, 0, { tries: 6, spread: 0.4, kinds: gk });
    place(G, 'reeds', px + pr + 1, cy + 0.5, 0, { tries: 6, spread: 0.4, kinds: gk });
  }
  // großer Baum mit Bank am anderen Ende, Brunnen in der Mitte
  // großer Baum: am anderen Ende, sonst irgendwo auf dem Anger, wo Platz ist
  let tree = null;
  for (const t of [0.4, 0.55, 0.25, 0.7, -0.4, -0.55, -0.25, 0]) {
    const tx = s.cx + (left ? 1 : -1) * s.half * t;
    tree = place(G, 'tree', tx, cy, P.rnd(0, 360), { s: t === 0.4 ? 1.05 : 0.85, tries: 4, spread: 0.6, kinds: gk });
    if (tree) break;
  }
  if (tree) K.put(G.ground, 'bench', tree.x, tree.y + 110, 0, { out: true, s: 0.75 });
  if (!place(G, 'well', s.cx + P.rnd(-2, 2), cy + P.rnd(-1, 1), 0, { tries: 12, spread: 0.8, kinds: gk, anchor: true })) {
    // kein Platz auf dem Anger (Kirche, Teich): ein Brunnen in einem der Höfe
    for (let k = 0; k < 40; k++) if (place(G, 'well', P.rnd(1, G.cols - 1), P.rnd(1, G.rows - 1), 0, { kinds: YARD, anchor: true })) break;
  }
  for (let k = 0; k < 2; k++) place(G, 'chickens', P.rnd(s.cx - s.half * 0.6, s.cx + s.half * 0.6), cy + P.rnd(-1.5, 1.5), P.rnd(0, 360), { tries: 8, spread: 1, kinds: gk });
  if (params.crowd !== 'empty') for (let k = 0; k < 2; k++) place(G, 'cow', P.rnd(s.cx - s.half * 0.7, s.cx + s.half * 0.7), cy + P.rnd(-1.2, 1.2), P.rnd(0, 360), { tries: 8, spread: 1, kinds: gk });
  place(G, 'haystack', P.rnd(s.cx - s.half * 0.6, s.cx + s.half * 0.6), cy + P.rnd(-1.5, 1.5), 0, { tries: 8, spread: 1, kinds: gk });
  if (params.crowd === 'full') place(G, 'cart', P.rnd(s.cx - s.half * 0.5, s.cx + s.half * 0.5), cy, 90, { tries: 10, spread: 1, kinds: new Set([K_GREEN, K_STREET]) });
}

// --- an den Häusern -----------------------------------------------------------------------------------------------------

/**
 * Punkt vor der Front eines Hauses (in seinem eigenen, leicht schiefen Rahmen): u längs (0…1), d Abstand vor der
 * Front (Felder). Liefert [x, y, rot] – rot dreht die Oberkante eines Bildes zur Hauswand.
 */
export function frontPt(h, u, d) {
  const [x, y] = h.fr.at(u * h.along, -d);
  return [x, y, rotToward(h.n[0], h.n[1])];
}
/** Punkt hinter dem Haus (Hofseite); rot dreht die Oberkante zur Rückwand. */
function backPt(h, u, d) {
  const [x, y] = h.fr.at(u * h.along, h.depth + d);
  return [x, y, rotToward(-h.n[0], -h.n[1])];
}

/** Vor den Häusern: Klappläden, Zunftzeichen, Wirtshausschild, Kellerluken, Fässer, Bänke. */
export function fronts(G) {
  const { K, P, params } = G;
  const q = params.quarter;
  let inn = false;
  let cellar = 0;
  for (const h of G.houses) {
    if (h.gone || h.church || h.barn) continue;
    const main = h.cls === S_MAIN || h.stage;
    const ex = h.enter ? h.plan?.front : null;
    const du = ex ? null : h.door ? doorU(h) : null;
    // Ladenhaus und Werkstatt: Klappladen bzw. Ware vor dem Tor, Zunftzeichen über der Tür
    if (h.enter === 'shop' || (main && !h.enter && (q === 'market' || q === 'craftsmen') && P.R() < 0.35)) {
      const u = du != null ? (du < 0.5 ? du + 0.28 : du - 0.28) : P.rnd(0.25, 0.75);
      const [x, y, rot] = frontPt(h, Math.max(0.15, Math.min(0.85, u)), 0.27);
      place(G, 'stallboard', x, y, rot, { v: ri(P, 0, 9), kinds: FRONT });
    }
    if ((h.enter === 'workshop' || (q === 'craftsmen' && !h.enter && P.R() < 0.4)) && K.known('tradeSign')) {
      const [x, y, rot] = frontPt(h, P.rnd(0.2, 0.8), 0.3);
      K.put(G.ground, 'tradeSign', x * C, y * C, rot, { force: true, ghost: true, v: tradeV(h.trade, P) });
    }
    if (!inn && main && !h.enter && h.along >= 5 && (q === 'market' || q === 'harbour' || q === 'village_green')) {
      const [x, y, rot] = frontPt(h, P.rnd(0.3, 0.7), 0.32);
      if (K.put(G.ground, 'innSign', x * C, y * C, rot, { force: true, ghost: true, v: ri(P, 0, 3) })) inn = h;
    }
    // Kellerluke vor jedem 2.–3. Haus an der Hauptstraße
    if (main && q !== 'slum' && q !== 'village_green' && !h.enter && ++cellar % ri(P, 2, 3) === 0) {
      const [x, y, rot] = frontPt(h, P.R() < 0.5 ? 0.22 : 0.78, 0.62);
      place(G, 'cellarDoors', x, y, rot, { s: 0.7, ghost: true, kinds: FRONT });
    }
    // Fässer, Kisten, Bänke an den Türen
    if (P.R() < (q === 'slum' ? 0.5 : 0.3)) {
      const [x, y] = frontPt(h, P.R() < 0.5 ? 0.12 : 0.88, 0.45);
      group(G, x, y, q === 'slum' ? ['brokenCrate', 'barrel'] : P.R() < 0.5 ? ['barrel'] : ['crate', 'barrel'], { kinds: FRONT });
    } else if (q === 'rich' && P.R() < 0.4) {
      const [x, y, rot] = frontPt(h, P.rnd(0.2, 0.8), 0.25);
      place(G, 'planter', x, y, rot, { kinds: FRONT });
    }
  }
  G.inn = inn;
}
/** Lage der Haustür längs der Front (0…1). */
const doorU = (h) => (h.doorU != null ? h.doorU / h.along : null);
/** Zunftzeichen passend zum Handwerk. */
const tradeV = (t, P) => ({ cobbler: 0, smith: 4, carpenter: 7, cooper: 7, weaver: 3, potter: 5 }[t] ?? ri(P, 0, 7));

// --- Höfe -----------------------------------------------------------------------------------------------------------------

/** Höfe: Holz, Fässer, Abort, Brunnen (geteilt), Tiere, Wäsche, Garten, Schuppen. */
export function backyards(G) {
  const { K, P, params, scene } = G;
  const q = params.quarter;
  const poor = q === 'slum' || q === 'village_green';
  let wellIn = ri(P, 0, 2);
  for (const h of G.houses) {
    if (h.gone || h.church || h.barn) continue;
    const cells = yardCells(G, h.id);
    if (cells.length < 3) continue;
    const d = yardDepth(G, h);
    const pick = () => cells[Math.floor(P.R() * cells.length)];
    // an der Hauswand: Holzstapel, Fässer, Kisten
    const [bx, by] = backPt(h, P.rnd(0.2, 0.8), 0.6);
    group(G, bx, by, P.R() < 0.5 ? ['logs', 'barrel'] : ['crate', 'barrel', 'sack'], { kinds: YARD });
    if (--wellIn < 0 && cells.length >= 6) {
      const [i, j] = pick();
      if (place(G, P.R() < 0.6 ? 'well' : 'pump', i + 0.5, j + 0.5, 0, { kinds: YARD, tries: 8, spread: 0.6, anchor: true })) wellIn = ri(P, 2, 3);
    }
    if (cells.length >= 5 && P.R() < 0.6) {
      const [i, j] = farthest(cells, backPt(h, 0.5, 0));
      place(G, 'privy', i + 0.5, j + 0.5, P.R() < 0.5 ? 0 : 90, { kinds: YARD, tries: 8, spread: 0.4 });
    }
    if (poor && P.R() < 0.5) {
      const [i, j] = pick();
      place(G, P.R() < 0.6 ? 'chickens' : 'pigs', i + 0.5, j + 0.5, P.rnd(0, 360), { kinds: YARD, tries: 6, spread: 0.5 });
    }
    if (P.R() < (q === 'slum' ? 0.4 : 0.18) && K.known('laundryLine')) {
      const v = Math.min(2, Math.max(0, Math.round(h.along) - 3));
      const [x, y] = backPt(h, 0.5, 1.4);
      place(G, 'laundryLine', x, y, angOf(h.t), { kinds: YARD, v, dims: lineDims(v), ghost: true, tries: 4, spread: 0.3 });
    }
    // Garten mit Beeten (nur wenn der Hof tief genug ist), Obstbaum
    if (d >= 5 && q !== 'slum' && P.R() < (q === 'rich' ? 0.8 : 0.5)) garden(G, h, d);
    else if (d >= 4 && P.R() < (q === 'village_green' ? 0.75 : 0.3)) {
      const [i, j] = farthest(cells, backPt(h, 0.5, 0));
      place(G, 'tree', i + 0.5, j + 0.5, P.rnd(0, 360), { s: P.rnd(0.42, 0.55), kinds: YARD, tries: 4, spread: 0.4 });
    }
    // Innenhof eines Hofhauses: Baum oder Brunnen in der Mitte, eine Bank
    if (h.court) {
      const [u0, v0, u1, v1] = h.court.box;
      const [cx, cy] = h.fr.at((u0 + u1) / 2, (v0 + v1) / 2);
      if (!place(G, P.R() < 0.5 ? 'well' : 'tree', cx, cy, P.rnd(0, 360), { kinds: YARD, s: 0.55, tries: 4, spread: 0.3 })) place(G, 'planter', cx, cy, 0, { kinds: YARD, tries: 4, spread: 0.4 });
      const [bx2, by2] = h.fr.at((u0 + u1) / 2, v1 - v0 > 2.5 ? v1 - 0.4 : (v0 + v1) / 2 + 0.8);
      place(G, 'bench', bx2, by2, rotToward(h.n[0], h.n[1]), { kinds: YARD, s: 0.5, tries: 4, spread: 0.3 });
    }
    // Schuppen mit Pultdach an der Hauswand (begehbar über das Dach: niedriger Aufstieg)
    if (d >= 3 && !h.enter && P.R() < (poor ? 0.4 : 0.25)) shed(G, h);
    // im Dorf ein Obstbaum in fast jedem Hof (zuletzt, wo noch Platz ist)
    if (q === 'village_green' && P.R() < 0.8) {
      for (const c of shuffle(P, cells.slice()).slice(0, 6)) if (place(G, 'tree', c[0] + 0.5, c[1] + 0.5, P.rnd(0, 360), { s: P.rnd(0.45, 0.6), kinds: YARD })) break;
    }
  }
  void scene;
}

/** Felder eines Hofs. */
function yardCells(G, id) {
  const out = [];
  for (let j = 0; j < G.rows; j++) for (let i = 0; i < G.cols; i++) if (G.grid.kind[j * G.cols + i] === K_YARD && G.grid.plot[j * G.cols + i] === id) out.push([i, j]);
  return out;
}
/** Tiefe des Hofs hinter dem Haus (Felder). */
const yardDepth = (G, h) => (h.lot ? Math.floor(h.lot.v1 - h.lot.v0) : 0);
/** Liegen alle Felder, deren Mitte im Vieleck liegt, im eigenen Hof? (Und ist es mindestens ein Feld?) */
function ownYard(G, h, poly) {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  let n = 0;
  for (let j = Math.floor(Math.min(...ys)); j <= Math.floor(Math.max(...ys)); j++) {
    for (let i = Math.floor(Math.min(...xs)); i <= Math.floor(Math.max(...xs)); i++) {
      if (!inConvex(poly, i + 0.5, j + 0.5)) continue;
      if (at(G.grid, i, j) !== K_YARD || G.grid.plot[j * G.cols + i] !== h.id) return false;
      n++;
    }
  }
  return n > 0;
}
const farthest = (cells, [x, y]) => cells.reduce((a, c) => (Math.hypot(c[0] + 0.5 - x, c[1] + 0.5 - y) > Math.hypot(a[0] + 0.5 - x, a[1] + 0.5 - y) ? c : a), cells[0]);

/** Gemüsegarten hinten im Hof (Beete in Reihen längs des Grundstücks, so schräg wie das Grundstück). */
function garden(G, h, d) {
  const { K, P, scene, params } = G;
  const lot = h.lot;
  if (!lot) return;
  const { fr, w, v1 } = lot;
  const gd = Math.min(d - 2, 4);
  const inset = 0.6;
  if (gd < 2 || w - 2 * inset < 1.6 || gd - inset < 1.4) return;
  const poly = fr.quad(inset, v1 - gd, w - inset, v1 - inset);
  if (!ownYard(G, h, poly)) return;
  const [cx, cy] = fr.at(w / 2, v1 - (gd + inset) / 2);
  const box = { x: cx * C, y: cy * C, hw: ((w - 2 * inset) / 2) * C, hh: ((gd - inset) / 2) * C, rot: angOf(fr.t) };
  if (G.ground.fp.some((f) => f.solid && obbHit(f, box))) return;
  const dir = Math.round(((Math.atan2(fr.n[1], fr.n[0]) * DEG) % 180 + 180) % 180);
  scene.fields.push({ id: K.o.uid(), pts: poly.map(([a, b]) => [Math.round(a * C), Math.round(b * C)]), crop: params.quarter === 'rich' && P.R() < 0.5 ? 'flowers' : 'veg', border: 'none', dir, seed: Math.floor(P.R() * 1e9) });
  G.ground.fp.push({ ...box, solid: false, obj: { t: 'field' } });
}

/** Schuppen (Pultdach) an der Rückwand eines Hauses: zwei bis drei Felder breit, zwei bis zweieinhalb tief. */
function shed(G, h) {
  const { K, P } = G;
  // mindestens zwei Felder (kleiner wird kein Dach gezeichnet)
  const w = Math.min(Math.floor(h.along - 1), ri(P, 2, 3));
  const dd = P.R() < 0.5 ? 2 : 2.5;
  const u0 = P.R() < 0.5 ? 0.5 : h.along - w - 0.5;
  if (w < 2) return null;
  const poly = h.fr.quad(u0, h.depth, u0 + w, h.depth + dd);
  if (!ownYard(G, h, poly)) return null;
  // Pultdach fällt von der Hauswand weg (Oberkante des Bildes an der Wand)
  const rot = rotToward(-h.n[0], -h.n[1]);
  const v = townRoofV(w, dd, 4, 3, ri(P, 0, 19));
  const [cx, cy] = h.fr.at(u0 + w / 2, h.depth + dd / 2);
  const q = K.foot('townRoof', cx * C, cy * C, rot, 1, townRoofDims(v));
  if (onWall(G, q, 0)) return null;
  const o = K.put(G.ground, 'townRoof', cx * C, cy * C, rot, { v, dims: townRoofDims(v), out: true, wallGap: 0, pad: 0 });
  if (o) {
    G.sheds.push({ obj: o, poly, house: h });
    // die Felder unter dem Schuppen gehören nicht mehr zum Hof
    for (let j = 0; j < G.rows; j++) for (let i = 0; i < G.cols; i++) if (G.grid.plot[j * G.cols + i] === h.id && G.grid.kind[j * G.cols + i] === K_YARD && inConvex(poly, i + 0.5, j + 0.5)) G.grid.kind[j * G.cols + i] = K_HOUSE;
  }
  return o;
}

// --- Nebengebäude (Dorf) ----------------------------------------------------------------------------------------------------

/** Scheune hinter dem Bauernhaus am Ende des Hofs (Dreiseithof), als Dach; Hofgerät dazwischen. */
export function barns(G) {
  const { K, P } = G;
  for (const h of G.houses.slice()) {
    if (!h.farm || h.gone || !h.lot) continue;
    const { fr, w, v0, v1 } = h.lot;
    const d = v1 - v0;
    if (d < 5) continue;
    const bd = Math.min(4, Math.floor(d - 2));
    const bw = Math.min(Math.floor(w - 1), ri(P, 5, 8));
    if (bw < 4) continue;
    const u0 = w - bw > 0.6 ? P.rnd(0.3, w - bw - 0.3) : (w - bw) / 2;
    const va = v1 - bd - 0.1;
    const poly = fr.quad(u0, va, u0 + bw, v1 - 0.1);
    if (!ownYard(G, h, poly)) continue;
    const [cx, cy] = fr.at(u0 + bw / 2, va + bd / 2);
    const rot = angOf(fr.t);
    const q = K.foot('townRoof', cx * C, cy * C, rot, 1, [bw * C, bd * C]);
    if (K.blocked(G.ground, q, { pad: -2 }) || onWall(G, q, -4)) continue;
    const xs = poly.map((p) => p[0]);
    const ys = poly.map((p) => p[1]);
    const barn = {
      id: G.houses.length, barn: true, farm: true, front: h.front, u0: h.u0 + u0, fr: mkFrame(fr.at(u0, va), fr.t, fr.n), t: fr.t, n: fr.n,
      along: bw, depth: bd, poly, obb: { x: cx, y: cy, hw: bw / 2, hh: bd / 2, rot },
      rect: { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) },
    };
    G.houses.push(barn);
    barn.roof = roofFor(G, barn, P.R() < 0.7 ? 2 : 4, ri(P, 0, 19), { form: 0 });
    for (let j = 0; j < G.rows; j++) for (let i = 0; i < G.cols; i++) if (G.grid.plot[j * G.cols + i] === h.id && G.grid.kind[j * G.cols + i] === K_YARD && inConvex(poly, i + 0.5, j + 0.5)) {
      G.grid.kind[j * G.cols + i] = K_HOUSE;
      G.grid.plot[j * G.cols + i] = barn.id;
    }
    // Hof zwischen Haus und Scheune: Misthaufen
    const [mx, my] = fr.at(P.rnd(0.3, 0.7) * w, (v0 + va) / 2);
    place(G, 'dungHeap', mx, my, 0, { kinds: YARD, tries: 6, spread: 0.6 });
    void K;
  }
}

// --- Wege aufs Dach ---------------------------------------------------------------------------------------------------------

/**
 * Leitern an den Hausfronten alle 10–15 Felder (an jeder Straße), dazu je Block eine im Hof. Merkt sich die Stellen in
 * G.ups (Gegenstand im Erdgeschoss, der auf der Dachebene noch einmal steht).
 */
export function waysUp(G) {
  const { P, params } = G;
  const roofed = G.houses.filter((h) => h.roof && !h.gone && !h.church && h.along >= 2);
  // je Front in Reihenfolge längs der Straße
  const byFront = new Map();
  for (const h of roofed) {
    if (!byFront.has(h.front)) byFront.set(h.front, []);
    byFront.get(h.front).push(h);
  }
  for (const list of byFront.values()) {
    list.sort((a, b) => (a.u0 ?? 0) - (b.u0 ?? 0));
    let acc = ri(P, 4, 9);
    for (const h of list) {
      acc += h.along;
      if (acc < ri(P, 10, 15)) continue;
      if (ladder(G, h, true)) acc = 0;
    }
  }
  // im Hof: Leitern an der Rückseite einiger Häuser, Schuppen als niedrige Stufe
  for (const h of shuffle(P, roofed.slice()).slice(0, Math.ceil(roofed.length / 6))) ladder(G, h, false);
  for (const sh of G.sheds) G.upAt.push({ obj: sh.obj, kind: 'shed' });
  // begehbare Häuser mit Ausstieg aufs Dach: die Treppe im Haus ist ein Weg hinauf
  for (const h of G.houses) {
    if (!h.plan?.roof || !h.rect) continue;
    const r = h.rect;
    const st = G.ground.objects.find((o) => (o.t === 'stairsWood' || o.t === 'ladder') && o.x > r.x * C && o.x < (r.x + r.w) * C && o.y > r.y * C && o.y < (r.y + r.h) * C);
    if (st) G.upAt.push({ obj: st, kind: 'stairs', house: h, inside: true });
  }
  // mindestens zwei (S) bzw. drei Wege hinauf: weitere Leitern, wo noch Platz ist
  const need = params.size === 'S' ? 2 : 3;
  for (const h of shuffle(P, roofed.slice())) {
    if (G.upAt.length >= need + 1) break;
    if (G.upAt.some((w) => w.house === h)) continue;
    ladder(G, h, true) || ladder(G, h, false);
  }
}

/**
 * Leiter an die Front (oder Rückseite) eines Hauses lehnen: oben an der Traufe, nicht vor der Haustür oder der
 * Torfahrt, nur wo dahinter wirklich Dach ist. Leitern bleiben beim Nachbessern stehen (anchor).
 */
function ladder(G, h, front) {
  const { P } = G;
  if (h.scaffold && front) return null;
  // Stellen längs der Wand in zufälliger Reihenfolge (ganze Felder, nicht an den Ecken)
  const n = Math.max(1, Math.floor(h.along));
  const us = shuffle(P, Array.from({ length: n }, (_, k) => (k + 0.5) / h.along)).filter((u) => u > 0.08 && u < 0.92);
  for (const u of us.slice(0, 10)) {
    const uu = u * h.along;
    if (front && h.doorU != null && Math.abs(uu - h.doorU) < 1.4) continue;
    if (front && h.gate && uu > h.gate.u0 - 0.7 && uu < h.gate.u1 + 0.7) continue;
    // oberes Bildende zur Wand (frontPt und backPt liefern die passende Drehung)
    const [x, y, rot] = front ? frontPt(h, u, 0.5) : backPt(h, u, 0.5);
    const [wx, wy] = front ? frontPt(h, u, -0.6) : backPt(h, u, -0.6);
    if (!underHouse(h, wx, wy)) continue;
    const o = place(G, 'wallLadder', x, y, rot, { kinds: front ? FRONT : BACK, turn: false, anchor: true });
    if (o) {
      G.upAt.push({ obj: o, kind: 'ladder', house: h });
      return o;
    }
  }
  return null;
}

// --- Leben, Licht, Deckung ------------------------------------------------------------------------------------------------

/**
 * Leben auf den Straßen: abgestellte Handkarren und Karren, Fässer und Kisten, ein schlafender Hund; im Elendsviertel
 * und bei geringem Wohlstand Pfützen, Unrat, Hühner; im reichen Viertel Bänke und Bäume in Kübeln; im Dorf Heu und Gänse.
 * Die freie Fahrgasse bleibt frei.
 */
export function streetLife(G) {
  const { K, P, params } = G;
  const q = params.quarter;
  const busy = { empty: 0.5, some: 1, full: 1.6 }[params.crowd] ?? 1;
  const cells = [];
  for (let j = 0; j < G.rows; j++) for (let i = 0; i < G.cols; i++) if (at(G.grid, i, j) === K_STREET && G.grid.cls[j * G.cols + i] !== 3) cells.push([i, j]);
  if (!cells.length) return;
  const pick = () => cells[Math.floor(P.R() * cells.length)];
  const n = Math.round((cells.length / 70) * busy);
  const poor = q === 'slum' || params.wealth < 0.35;
  const kit2 = q === 'village_green' ? ['haystack', 'hay', 'cart', 'chickens', 'logs', 'barrel']
    : q === 'harbour' ? ['crate', 'barrel', 'handcart', 'sack', 'crateStack', 'net']
      : q === 'rich' ? ['bench', 'planter', 'handcart', 'barrel']
        : poor ? ['brokenCrate', 'rubble', 'barrel', 'chickens', 'crate', 'handcart']
          : ['handcart', 'barrel', 'crate', 'sack', 'cart', 'barrel'];
  for (let k = 0; k < n; k++) {
    const [i, j] = pick();
    const t = kit2[Math.floor(P.R() * kit2.length)];
    place(G, t, i + 0.5, j + 0.5, Math.floor(P.R() * 4) * 90 + P.rnd(-20, 20), { tries: 3, spread: 0.4, v: t === 'handcart' ? ri(P, 0, 3) : undefined, s: t === 'rubble' ? 0.7 : undefined });
  }
  // vor den Türen: Ware, Fässer, eine Bank, ein Karren – dort, wo gearbeitet wird
  const door = q === 'rich' ? ['bench', 'planter', 'barrel'] : q === 'slum' ? ['brokenCrate', 'barrel', 'crate', 'chickens'] : q === 'harbour' ? ['crate', 'barrel', 'sack', 'net', 'crateStack'] : q === 'village_green' ? ['logs', 'barrel', 'hay', 'chickens'] : ['barrel', 'crate', 'sack', 'bench', 'handcart', 'baskets'];
  const pDoor = { market: 0.45, craftsmen: 0.5, rich: 0.3, slum: 0.5, harbour: 0.45, village_green: 0.4 }[q] * busy;
  for (const h of G.houses) {
    if (!h.roof || h.gone || h.church || h.barn || P.R() > pDoor) continue;
    const t = door[Math.floor(P.R() * door.length)];
    const [x, y, rot] = frontPt(h, P.R() < 0.5 ? P.rnd(0.1, 0.3) : P.rnd(0.7, 0.9), t === 'bench' ? 0.3 : 0.55);
    place(G, t, x, y, t === 'bench' ? rot : Math.floor(P.R() * 4) * 90 + P.rnd(-10, 10), { kinds: FRONT, tries: 3, spread: 0.3, s: t === 'bench' ? 0.6 : undefined, v: t === 'handcart' ? ri(P, 0, 3) : undefined });
  }
  if (P.R() < 0.7) {
    const [i, j] = pick();
    place(G, 'sleepingDog', i + 0.5, j + 0.5, P.rnd(0, 360), { tries: 6, spread: 1 });
  }
  if (poor) for (let k = 0; k < Math.round(cells.length / 45); k++) {
    const [i, j] = pick();
    K.put(G.ground, 'puddle', (i + 0.5) * C, (j + 0.5) * C, P.rnd(0, 360), { flat: true, s: P.rnd(0.45, 0.75) });
  }
  if (q === 'rich') for (let k = 0; k < 3; k++) {
    const [i, j] = pick();
    place(G, 'tree', i + 0.5, j + 0.5, P.rnd(0, 360), { s: P.rnd(0.45, 0.55), tries: 4, spread: 0.6 });
  }
}

/** Menschentrauben auf Platz und Hauptstraße (nie in einer schmalen Gasse), höchstens ein Drittel der Fläche. */
export function crowds(G) {
  const { P, params } = G;
  const n = { empty: 0, some: 2, full: 5 }[params.crowd] ?? 2;
  const s = G.stage;
  if (!n || !s) return;
  const kinds = new Set([K_SQUARE, K_STREET, K_QUAY, K_GREEN]);
  for (let k = 0, placed = 0; k < 40 && placed < n * (params.size === 'L' ? 1.5 : 1); k++) {
    const onStage = k % 3 !== 2;
    const x = onStage ? P.rnd(s.x0 + 1, s.x1 - 1) : P.rnd(2, G.cols - 2);
    const y = onStage ? P.rnd(s.y0 + 1, s.y1 - 1) : mainMid(G, x) + P.rnd(-1, 1);
    const v = P.R() < 0.4 && onStage ? 1 : 0;
    // nur wo die Straße breit ist: alle Felder ringsum öffentlich
    const R = v ? 2 : 1.5;
    let wide = true;
    for (let dj = -R; dj <= R && wide; dj += 0.5) for (let di = -R; di <= R && wide; di += 0.5) if (!kinds.has(at(G.grid, Math.floor(x + di), Math.floor(y + dj)))) wide = false;
    if (!wide) continue;
    if (place(G, 'crowdKnot', x, y, P.rnd(0, 360), { kinds, ghost: true, v: v + 2 * ri(P, 0, 40), dims: crowdDims(v), walk: false })) placed++;
  }
}

/** Laternen am Abend und in der Nacht: an Einmündungen, am Platz, an den Türen der begehbaren Häuser. */
export function lights(G) {
  const { K, P, params } = G;
  if (params.time === 'day') return;
  const s = G.stage;
  if (s && !s.green) for (const [x, y] of [[s.x0 + 0.6, s.y0 + 0.6], [s.x1 - 0.6, s.y0 + 0.6]]) place(G, 'streetLamp', x, y, 0, { tries: 8, spread: 0.6, kinds: new Set([K_SQUARE, K_STREET, K_QUAY]) });
  for (const st of G.lanes || []) {
    const b = G.main.band;
    for (const [j, [a]] of st.band) {
      const mb = b.get(a);
      if (mb && (j === mb[0] - 1 || j === mb[1])) {
        place(G, 'streetLamp', a - 0.3, j + 0.5, 0, { tries: 8, spread: 0.5 });
        break;
      }
    }
  }
  const every = params.quarter === 'rich' ? 7 : params.quarter === 'slum' ? 99 : 12;
  for (let x = ri(P, 3, 6); x < G.cols - 2; x += every) {
    const b = G.main.band.get(x);
    if (b) place(G, 'streetLamp', x + 0.5, b[0] + 0.4, 0, { tries: 6, spread: 0.4 });
  }
  // an der Tür eines begehbaren Hauses: neben der Tür, eine Handbreit vor der Wand (auf der Straßenseite)
  const roofed = G.houses.filter((h) => h.roof && !h.gone);
  const inRoof = (x, y) => roofed.some((h) => underHouse(h, x, y));
  for (const h of G.houses) {
    const d = h.plan?.front;
    if (!d || !h.fr) continue;
    const u = (d.x / C - h.fr.p[0]) * h.t[0] + (d.y / C - h.fr.p[1]) * h.t[1];
    for (const du of P.R() < 0.5 ? [0.85, -0.85] : [-0.85, 0.85]) {
      const uu = u + du;
      if (uu < 0.3 || uu > h.along - 0.3) continue;
      const [x, y] = h.fr.at(uu, -0.22);
      if (x < 0.3 || y < 0.3 || x > G.cols - 0.3 || y > G.rows - 0.3 || inRoof(x, y)) continue;
      K.put(G.ground, 'lantern', x * C, y * C, 0, { force: true, ghost: true });
      break;
    }
  }
  if (G.inn) {
    const [x, y] = frontPt(G.inn, 0.5, 0.5);
    K.put(G.ground, 'lantern', x * C, y * C, 0, { force: true, ghost: true });
  }
}

/**
 * Was flach liegt oder nicht sperrt (Pfütze, Netz, Zaun, Strohschütte …) und doch unter ein Dach geraten ist, fällt
 * weg – man sähe es ohnehin nicht. Was zum Haus gehört (Tür, Schild, Leiter, Laterne, Kellerluke, Gerüst), bleibt.
 */
export function clearUnderRoofs(G) {
  const { K } = G;
  const KEEP = new Set(['townRoof', 'chimney', 'houseDoor', 'tradeSign', 'innSign', 'lantern', 'wallLadder', 'scaffold', 'stallboard', 'cellarDoors', 'roofShade']);
  const roofs = G.ground.fp.filter((f) => f.obj?.t === 'townRoof').map((f) => ({ ...f, hw: f.hw - 5, hh: f.hh - 5 }));
  for (const f of G.ground.fp.slice()) {
    if (f.solid || !f.obj || KEEP.has(f.obj.t) || !G.ground.objects.includes(f.obj)) continue;
    const q = { ...f, hw: Math.max(1, f.hw - 5), hh: Math.max(1, f.hh - 5) };
    if (roofs.some((r) => obbHit(q, r))) K.remove(G.ground, f.obj);
  }
}

/**
 * Deckung: kein freies Fleckchen größer als 8 × 8 Felder auf Platz, Straßen, Kai und Anger – wo eins ist, kommt in
 * seine Mitte eine Gruppe Fässer, Kisten, ein Karren oder eine Bank.
 */
export function cover(G) {
  const { P, params } = G;
  const kinds = new Set([K_SQUARE, K_STREET, K_QUAY, K_GREEN]);
  const sets = params.quarter === 'village_green' ? [['haystack'], ['logs', 'barrel'], ['cart'], ['bush']] : params.quarter === 'harbour' ? [['crateStack', 'barrel'], ['crate', 'sack', 'barrel'], ['barrel', 'barrel']] : [['barrel', 'crate'], ['crate', 'sack'], ['handcart'], ['bench']];
  for (let round = 0; round < 12; round++) {
    const spot = openPatch(G, kinds, 9);
    if (!spot) return;
    const [x, y] = spot;
    const set0 = sets[ri(P, 0, sets.length - 1)];
    let done = group(G, x, y, set0.map((t) => (t === 'bush' && !G.K.known('bush') ? 'barrel' : t)), { kinds, v: 3 }).length;
    if (!done) done = group(G, x + P.rnd(-1, 1), y + P.rnd(-1, 1), ['barrel'], { kinds }).length;
    if (!done) G.coverGiven = (G.coverGiven || 0) + 1;
    if (G.coverGiven > 3) return;
  }
}

/** Mitte eines freien Fensters n × n (alle Felder öffentlich, kein fester Gegenstand) oder null. */
export function openPatch(G, kinds, n) {
  const free = new Uint8Array(G.cols * G.rows);
  for (let j = 0; j < G.rows; j++) for (let i = 0; i < G.cols; i++) free[j * G.cols + i] = kinds.has(at(G.grid, i, j)) ? 1 : 0;
  for (const f of G.ground.fp) {
    if (!f.solid && f.obj?.t !== 'crowdKnot') continue;
    const cs = cornersOf(f);
    const xs = cs.map((c) => c[0]);
    const ys = cs.map((c) => c[1]);
    for (let i = Math.max(0, Math.floor(Math.min(...xs) / C)); i <= Math.min(G.cols - 1, Math.floor(Math.max(...xs) / C)); i++) for (let j = Math.max(0, Math.floor(Math.min(...ys) / C)); j <= Math.min(G.rows - 1, Math.floor(Math.max(...ys) / C)); j++) free[j * G.cols + i] = 0;
  }
  for (const r of G.ground.rooms) if (!r.open) for (let j = Math.round(r.y / C); j < Math.round((r.y + r.h) / C); j++) for (let i = Math.round(r.x / C); i < Math.round((r.x + r.w) / C); i++) if (inGrid(G.grid, i, j)) free[j * G.cols + i] = 0;
  // Summen-Tabelle
  const W = G.cols + 1;
  const S = new Int32Array(W * (G.rows + 1));
  for (let j = 0; j < G.rows; j++) for (let i = 0; i < G.cols; i++) S[(j + 1) * W + i + 1] = free[j * G.cols + i] + S[j * W + i + 1] + S[(j + 1) * W + i] - S[j * W + i];
  let best = null;
  for (let j = 0; j + n <= G.rows; j++) {
    for (let i = 0; i + n <= G.cols; i++) {
      const sum = S[(j + n) * W + i + n] - S[j * W + i + n] - S[(j + n) * W + i] + S[j * W + i];
      if (sum === n * n) {
        best = [i + n / 2, j + n / 2];
        return best;
      }
    }
  }
  return best;
}

