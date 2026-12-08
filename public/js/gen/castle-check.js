// Kartenbauer, Generatoren „castle“ und „tower“: Prüfung der Spielbarkeit. Je Stockwerk ein Laufraster (halbe Felder):
// begehbar ist, was in einem Raum liegt (im Erdgeschoss auch alles draußen), nicht im massiven Mauerwerk; zwischen
// zwei Zellen darf keine Wand, Brüstung oder Laibung liegen (Türen, Tore, Durchgänge und Geheimtüren sind offen,
// Fenster nicht). Treppen, Leitern und Luken verbinden Stockwerke an derselben Stelle. Reine Rechnung ohne DOM.
import { CELL, wallSegments, massPolys, inMass, inRoom, buildingOutline, openingDepth } from '../mb-geom.js';
import { LINKS, cornersOf } from './castle-core.js';
import { castleSize } from './castle-dims.js';

/** Stockwerke einer Szene: [{ f, sc }] – Erdgeschoss 0, Obergeschosse 1…, Untergeschosse −1…. */
export function floorList(scene) {
  return [{ f: 0, sc: scene }, ...(scene.uppers || []).map((sc, i) => ({ f: i + 1, sc })), ...(scene.lowers || []).map((sc, i) => ({ f: -(i + 1), sc }))];
}

const PASS = new Set(['door', 'gate', 'gap', 'secret']);
/** Schneiden sich die Strecken p–q und a–b? */
function cross(px, py, qx, qy, ax, ay, bx, by) {
  const d = (qx - px) * (by - ay) - (qy - py) * (bx - ax);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((ax - px) * (by - ay) - (ay - py) * (bx - ax)) / d;
  const u = ((ax - px) * (qy - py) - (ay - py) * (qx - px)) / d;
  return t > 0 && t < 1 && u >= 0 && u <= 1;
}

/**
 * Laufraster eines Stockwerks. ground: draußen ist begehbar. Liefert { gw, gh, s, ok (begehbar), comp (Zusammenhang),
 * at(x, y) → Zellennummer }.
 */
export function walkGrid(sc, W, H, ground, s = CELL / 2) {
  const gw = Math.ceil(W / s);
  const gh = Math.ceil(H / s);
  const open = (sc.openings || []).filter((o) => PASS.has(o.k));
  const segs = wallSegments(sc.rooms || [], sc.walls || [], open, [], [], { rails: true });
  const mass = massPolys(sc.rooms || [], sc.walls || [], open, { windows: true });
  // Strecken nach Kacheln von zwei Feldern ablegen
  const B = 2 * CELL;
  const bw = Math.ceil(W / B) + 1;
  const buckets = new Map();
  for (const g of segs) {
    const [x1, y1, x2, y2] = g;
    for (let i = Math.floor(Math.min(x1, x2) / B); i <= Math.floor(Math.max(x1, x2) / B); i++) {
      for (let j = Math.floor(Math.min(y1, y2) / B); j <= Math.floor(Math.max(y1, y2) / B); j++) {
        const k = j * bw + i;
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k).push(g);
      }
    }
  }
  const ok = new Uint8Array(gw * gh);
  const cave = sc.cave || [];
  // Durchgänge durch massive Mauern sind begehbar, auch wo kein Raum liegt (Obergeschoss, Keller)
  const outline = buildingOutline(sc.rooms || []);
  const chans = open.map((o) => ({ o, d: openingDepth(outline, sc.walls || [], o) })).filter((q) => q.d);
  const inChan = (x, y) => chans.some(({ o, d }) => {
    const t = (x - o.x) * Math.cos(o.a) + (y - o.y) * Math.sin(o.a);
    const n = -(x - o.x) * Math.sin(o.a) + (y - o.y) * Math.cos(o.a);
    return Math.abs(t) < o.w / 2 && n > d.lo - 6 && n < d.hi + 6;
  });
  // Wehrgangpflaster auf schrägen Mauern (Obergeschoss) ist begehbar
  const pave = (sc.objects || []).filter((o) => o.t === 'walkway').map((o) => {
    const [w, h] = castleSize('walkway', o.v);
    return { o, hw: ((o.s ?? 1) * w) / 2, hh: ((o.s ?? 1) * h) / 2, c: Math.cos(((o.rot || 0) * Math.PI) / 180), sn: Math.sin(((o.rot || 0) * Math.PI) / 180) };
  });
  const onPave = (x, y) => pave.some((q) => Math.abs((x - q.o.x) * q.c + (y - q.o.y) * q.sn) < q.hw && Math.abs(-(x - q.o.x) * q.sn + (y - q.o.y) * q.c) < q.hh);
  void cornersOf;
  for (let j = 0; j < gh; j++) {
    for (let i = 0; i < gw; i++) {
      const x = (i + 0.5) * s;
      const y = (j + 0.5) * s;
      let walk = ground || (sc.rooms || []).some((r) => inRoom(r, x, y, 2)) || inChan(x, y) || (pave.length && onPave(x, y)) || cave.some((b) => b.pts.some(([px, py], k) => Math.hypot(px - x, py - y) < b.r || (k && segDist(b.pts[k - 1], [px, py], x, y) < b.r)));
      if (walk && mass.length && inMass(mass, x, y)) walk = false;
      ok[j * gw + i] = walk ? 1 : 0;
    }
  }
  const blocked = (x1, y1, x2, y2) => {
    const i = Math.floor((x1 + x2) / 2 / B);
    const j = Math.floor((y1 + y2) / 2 / B);
    for (const k of [j * bw + i, j * bw + i + 1, j * bw + i - 1, (j + 1) * bw + i, (j - 1) * bw + i]) {
      for (const g of buckets.get(k) || []) if (cross(x1, y1, x2, y2, g[0], g[1], g[2], g[3])) return true;
    }
    return false;
  };
  const comp = new Int32Array(gw * gh).fill(-1);
  let n = 0;
  for (let c = 0; c < gw * gh; c++) {
    if (!ok[c] || comp[c] >= 0) continue;
    const q = [c];
    comp[c] = n;
    for (let k = 0; k < q.length; k++) {
      const a = q[k];
      const ai = a % gw;
      const aj = (a - ai) / gw;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const bi = ai + di;
        const bj = aj + dj;
        if (bi < 0 || bj < 0 || bi >= gw || bj >= gh) continue;
        const b = bj * gw + bi;
        if (!ok[b] || comp[b] >= 0) continue;
        if (blocked((ai + 0.5) * s, (aj + 0.5) * s, (bi + 0.5) * s, (bj + 0.5) * s)) continue;
        comp[b] = n;
        q.push(b);
      }
    }
    n++;
  }
  const at = (x, y) => {
    const i = Math.floor(x / s);
    const j = Math.floor(y / s);
    return i < 0 || j < 0 || i >= gw || j >= gh ? -1 : j * gw + i;
  };
  return { gw, gh, s, ok, comp, n, at, mass };
}
function segDist(a, b, x, y) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y);
}

/** Begehbare Zelle nahe (x, y) im Raster (die Zelle selbst oder ein Nachbar im Umkreis r Zellen). */
function cellNear(g, x, y, r = 2) {
  const c0 = g.at(x, y);
  if (c0 >= 0 && g.ok[c0]) return c0;
  for (let d = 1; d <= r; d++) {
    for (let dj = -d; dj <= d; dj++) {
      for (let di = -d; di <= d; di++) {
        const c = g.at(x + di * g.s, y + dj * g.s);
        if (c >= 0 && g.ok[c]) return c;
      }
    }
  }
  return -1;
}

/**
 * Erreichbarkeit über alle Stockwerke: vom Kartenrand des Erdgeschosses aus, über Treppen, Leitern und Luken (LINKS)
 * an derselben Stelle zweier benachbarter Stockwerke. Liefert { grids, reached (Set "f:Komponente"), missing (Räume ohne
 * Zugang: [{ f, room }]), links (Paare), orphans (Treppen ohne Gegenstück) }.
 */
export function reach(scene) {
  const W = scene.cols * CELL;
  const H = scene.rows * CELL;
  const floors = floorList(scene);
  const grids = new Map(floors.map(({ f, sc }) => [f, walkGrid(sc, W, H, f === 0)]));
  const scOf = new Map(floors.map(({ f, sc }) => [f, sc]));
  // Verbindungen: Treppe/Leiter auf f mit Gegenstück auf f ± 1 (gleiche Stelle)
  const edges = [];
  const orphans = [];
  for (const { f, sc } of floors) {
    for (const o of sc.objects || []) {
      if (!LINKS.has(o.t)) continue;
      let found = false;
      for (const g of [f + 1, f - 1]) {
        const other = scOf.get(g);
        if (!other) continue;
        const mate = (other.objects || []).find((q) => LINKS.has(q.t) && Math.hypot(q.x - o.x, q.y - o.y) < 40);
        // Loch im Boden: darunter liegt ein Raum (Verlies, Stockwerk darunter) oder der Schutt des eingebrochenen Bodens
        const room = (o.t === 'floorHole' || o.t === 'oubliette') && g === f - 1 && ((other.rooms || []).some((r) => inRoom(r, o.x, o.y)) || (o.t === 'floorHole' && (other.objects || []).some((q) => Math.hypot(q.x - o.x, q.y - o.y) < 40)));
        if (mate || room) {
          found = true;
          edges.push([f, o, g, mate || o]);
        }
      }
      if (!found) orphans.push({ f, o });
    }
  }
  const key = (f, c) => `${f}:${c}`;
  const reached = new Set();
  const g0 = grids.get(0);
  const queue = [];
  for (let i = 0; i < g0.gw; i++) for (const j of [0, g0.gh - 1]) if (g0.ok[j * g0.gw + i]) queue.push(key(0, g0.comp[j * g0.gw + i]));
  for (let j = 0; j < g0.gh; j++) for (const i of [0, g0.gw - 1]) if (g0.ok[j * g0.gw + i]) queue.push(key(0, g0.comp[j * g0.gw + i]));
  for (const k of queue) reached.add(k);
  const comps = (f, o) => {
    const g = grids.get(f);
    // eine Treppe überdeckt mehrere Zellen: alle Komponenten unter ihr zählen
    const out = new Set();
    for (let dy = -45; dy <= 45; dy += 15) for (let dx = -45; dx <= 45; dx += 15) {
      const c = g.at(o.x + dx, o.y + dy);
      if (c >= 0 && g.ok[c]) out.add(g.comp[c]);
    }
    return [...out];
  };
  for (let changed = true; changed; ) {
    changed = false;
    for (const [f, o, g, q] of edges) {
      const a = comps(f, o);
      const b = comps(g, q);
      if (a.some((c) => reached.has(key(f, c)))) {
        for (const c of b) if (!reached.has(key(g, c))) (reached.add(key(g, c)), (changed = true));
      }
    }
  }
  const missing = [];
  for (const { f, sc } of floors) {
    const g = grids.get(f);
    for (const r of sc.rooms || []) {
      const [x, y] = r.k === 'circle' ? [r.cx, r.cy] : [r.x + r.w / 2, r.y + r.h / 2];
      // irgendeine begehbare Zelle im Raum, die erreicht ist
      let any = false;
      let seen = false;
      const [bx, by, bw, bh] = r.k === 'circle' ? [r.cx - r.r, r.cy - r.r, 2 * r.r, 2 * r.r] : [r.x, r.y, r.w, r.h];
      for (let yy = by + g.s / 2; yy < by + bh && !any; yy += g.s) {
        for (let xx = bx + g.s / 2; xx < bx + bw && !any; xx += g.s) {
          if (!inRoom(r, xx, yy, 4)) continue;
          const c = g.at(xx, yy);
          if (c < 0 || !g.ok[c]) continue;
          seen = true;
          if (reached.has(key(f, g.comp[c]))) any = true;
        }
      }
      if (!any) missing.push({ f, room: r, seen, at: [x, y], cell: cellNear(g, x, y) });
    }
  }
  return { grids, reached, missing, edges, orphans, key };
}

/** Gegenstände im massiven Mauerwerk (außer Dachflächen, Flügeln und Brüstungsteilen): [{ f, o }]. */
export function inMasonry(scene, skip = new Set(['roofPlane', 'roofCone', 'millSails', 'siegeLadder', 'banner', 'wallBanner', 'wallTorch'])) {
  const out = [];
  for (const { f, sc } of floorList(scene)) {
    const mass = massPolys(sc.rooms || [], sc.walls || [], (sc.openings || []).filter((o) => PASS.has(o.k)), {});
    if (!mass.length) continue;
    for (const o of sc.objects || []) if (!skip.has(o.t) && inMass(mass, o.x, o.y)) out.push({ f, o });
  }
  return out;
}
