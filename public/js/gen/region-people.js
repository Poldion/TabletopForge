// Regionalkarte: Siedlungen, Burgen und Straßen. Orte nach Eignung (Wasser, flacher fruchtbarer Boden, Knoten wie
// Zusammenflüsse, Flussmündungen, Seeausflüsse, geschützte Buchten, Passfuß), Rangfolge mit etwa dreimal so vielen
// Orten je niedrigerem Rang und Mindestabständen nach Christaller; Grenzland in Gruppen, Wildnis fast leer.
// Straßen per A* auf dem Raster: Täler und Pässe statt Kämme, Flüsse nur an wenigen Stellen gequert, gemeinsame
// Stammstrecken; Dörfer bekommen Wege zum nächsten Weg. Siehe Forschungsnotiz zur Regionalkarte, Abschnitt 2.5–2.6.
import { chamfer } from '../mb-geom.js';
import { clamp, sstep, Heap, gabriel, dist, fbm } from './region-util.js';

const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DY = [0, 0, 1, -1, 1, -1, 1, -1];
const DL = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];

/** Gezeichnete Orte je Maßstab (Kernland): [Städte (groß), Städte, Marktflecken, Dörfer]. */
const COUNTS = {
  local: [0, [0, 1], [2, 4], [40, 64]],
  county: [[0, 1], [4, 7], [8, 13], [26, 40]],
  realm: [[1, 3], [8, 13], [8, 12], [14, 22]],
  continent: [[6, 9], [12, 18], [0, 0], [0, 0]],
};
const DENS = { settled: 1, frontier: 0.42, wild: 0.12 };

/** Höhenschwellen für Gebirge und Hügel (gemeinsam mit der Bodenbedeckung). */
export const MOUNT_H = 0.36;
export const HILL_H = 0.17;

/**
 * Siedlungen setzen. L: Gelände, rv: Flüsse, cfg: { scale, density, climate }. Liefert { towns: [{ x, y, c, rank,
 * port, river, coast, castle, conf }], dists: { dR, dS, dL } }.
 */
export function placeSettlements(L, rivers, cfg, P) {
  const { gw, gh, n, G, h, sea, lake, slope, wet, temp, X, Y } = L;
  const riverCell = new Uint8Array(n);
  const conf = new Uint8Array(n);
  const mouth = new Uint8Array(n);
  for (const rv of rivers) {
    for (const c of rv.cells) if (!sea[c] && lake[c] < 0) riverCell[c] = Math.max(riverCell[c], rv.A > 1500 ? 3 : rv.A > 500 ? 2 : 1);
    const last = rv.cells[rv.cells.length - 1];
    if (rv.mouth === 'sea') mouth[last] = 1;
    if (rv.parent >= 0) {
      // Zusammenfluss: Zelle des Hauptflusses, in die er mündet
      const pr = rivers[rv.parent];
      let best = pr.cells[0];
      let bd = Infinity;
      for (const c of pr.cells) {
        const d = Math.hypot((c % gw) - (last % gw), Math.floor(c / gw) - Math.floor(last / gw));
        if (d < bd) (bd = d), (best = c);
      }
      conf[best] = 1;
    }
  }
  const dR = chamfer(Uint8Array.from(riverCell, (v) => (v ? 0 : 1)), gw, gh);
  const dS = chamfer(Uint8Array.from(sea, (v) => (v ? 0 : 1)), gw, gh);
  const dLk = chamfer(Uint8Array.from(lake, (v) => (v >= 0 ? 0 : 1)), gw, gh);
  const hasSea = sea.some((v) => v);
  const hasLake = lake.some((v) => v >= 0);
  const big = (k) => (k === 0 ? 1e6 : k);
  // Lage im Schutz einer Bucht: Anteil Meer ringsum mäßig
  const shelter = (c) => {
    const i = c % gw;
    const j = (c - i) / gw;
    let s = 0;
    let m = 0;
    for (let dj = -5; dj <= 5; dj += 2) {
      for (let di = -5; di <= 5; di += 2) {
        const ni = i + di;
        const nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue;
        m++;
        if (sea[nj * gw + ni]) s++;
      }
    }
    return m ? s / m : 0;
  };
  const cluster = fbm(P.int(1e9), 3);
  const dens = DENS[cfg.density] ?? 1;
  const score = new Float32Array(n).fill(-99);
  for (let c = 0; c < n; c++) {
    if (sea[c] || lake[c] >= 0) continue;
    const i = c % gw;
    const j = (c - i) / gw;
    if (i < 3 || j < 3 || i >= gw - 3 || j >= gh - 3) continue;
    if (h[c] > MOUNT_H || slope[c] > 0.05) continue;
    let s = 1;
    const r = hasSea || hasLake || true ? dR[c] : 0;
    s += r <= 0.5 ? 1.1 : r <= 1.5 ? 1 : r <= 3 ? 0.45 : 0;
    if (hasSea) s += dS[c] <= 1.5 ? 0.9 : dS[c] <= 3 ? 0.3 : 0;
    if (hasLake) s += dLk[c] <= 1.5 ? 0.7 : 0;
    s -= slope[c] * 30;
    s -= Math.max(0, h[c] - 0.22) * 5;
    const w = wet[c];
    s += w > 0.25 && w < 1.1 ? 0.35 : w < 0.12 ? -0.6 : 0;
    s += temp[c] > 0.3 && temp[c] < 0.85 ? 0.3 : -0.4;
    // Knoten
    let node = 0;
    for (let k = 0; k < 8; k++) {
      const nc = c + DY[k] * gw + DX[k];
      if (conf[nc] || conf[c]) node = Math.max(node, 1.3);
      if (mouth[nc] || mouth[c]) node = Math.max(node, 1.6);
    }
    if (hasSea && dS[c] <= 1.5) {
      const sh = shelter(c);
      if (sh > 0.25 && sh < 0.55) node = Math.max(node, 1.1);
    }
    s += node;
    // Aue: nasser Talboden ohne Erhebung ist schlecht (außer als trockene Insel)
    if (riverCell[c] >= 2 && slope[c] < 0.004 && w > 1) s -= 0.6;
    // Grenzland: Orte in Gruppen mit Wildnis dazwischen
    if (dens < 1) s += (cluster((X(i)) / 1400, Y(j) / 1400) * 2.2 - (1 - dens) * 0.9) * 1.4;
    s += P.rnd(-0.35, 0.35);
    score[c] = s;
  }
  const cand = [];
  for (let c = 0; c < n; c++) if (score[c] > 0.4) cand.push(c);
  cand.sort((a, b) => score[b] - score[a] || a - b);
  const towns = [];
  const W = gw * G;
  const H = gh * G;
  const area = W * H * (1 - sea.reduce((a, v) => a + v, 0) / n);
  const C = COUNTS[cfg.scale] || COUNTS.realm;
  const pickN = (v) => (Array.isArray(v) ? v[0] + P.int(v[1] - v[0] + 1) : v);
  const want = C.map((v, k) => Math.round(pickN(v) * (k === 0 ? (dens < 0.5 ? (dens < 0.2 ? 0 : 0.4) : 1) : dens) * (area / (W * H)) ** 0.7));
  if (cfg.scale === 'continent') want[0] = Math.max(dens < 0.2 ? 2 : 4, want[0]);
  const ranks = ['city', 'town', 'market', 'village'];
  for (let k = 0; k < 4; k++) {
    const nwant = want[k];
    if (!nwant) continue;
    // Mindestabstand aus der Zahl: so dicht, dass die gewünschte Zahl aufs Land passt
    const r = Math.sqrt(area / (nwant * 1.15)) * (k === 3 ? 0.62 : 0.72);
    let got = 0;
    for (const c of cand) {
      if (got >= nwant) break;
      const x = X(c % gw);
      const y = Y(Math.floor(c / gw));
      if (towns.some((t) => Math.hypot(t.x - x, t.y - y) < (t.rank === ranks[k] ? r : k === 3 ? r * 0.55 : Math.max(r, t.r) * 0.6))) continue;
      // Rang-Zuschläge: große Städte an großen Flüssen, Mündungen und Buchten
      if (k <= 1 && score[c] < 1.6 && got < nwant * 0.7) continue;
      towns.push({ x, y, c, rank: ranks[k], r, score: score[c] });
      got++;
    }
  }
  for (const t of towns) {
    const c = t.c;
    t.river = dR[c] <= 1.5;
    t.coast = hasSea && dS[c] <= 1.6;
    t.port = t.coast && t.rank !== 'village';
    t.lake = hasLake && dLk[c] <= 1.6;
    t.conf = conf[c] === 1;
    t.mouth = false;
    for (let k = 0; k < 8; k++) if (mouth[c + DY[k] * gw + DX[k]]) t.mouth = true;
  }
  return { towns, riverCell, dR, dS, dLk, conf, mouth };
}

/** Kostenfeld für Straßen: steil, hoch, nass und Flussquerungen teuer; Wasser unpassierbar. */
export function roadCost(L, people) {
  const { n, h, sea, lake, slope, wet } = L;
  const cost = new Float32Array(n);
  for (let c = 0; c < n; c++) {
    if (sea[c] || lake[c] >= 0) {
      cost[c] = Infinity;
      continue;
    }
    let k = 1 + (slope[c] / 0.012) ** 2 * 0.8 + Math.max(0, h[c] - HILL_H) * 6 + Math.max(0, h[c] - MOUNT_H) * 30;
    if (wet[c] > 1.05 && slope[c] < 0.005) k *= 1.8;
    const rc = people.riverCell[c];
    if (rc) k += 4 + rc * 5;
    cost[c] = k;
  }
  return cost;
}

/** A* auf dem Raster von a nach b (Zellen); share: Kostenfaktor auf schon gebauten Straßen. Liefert Zellen oder null. */
export function astar(L, cost, a, b, road, share = 0.55) {
  const { gw, gh, n } = L;
  // Abstände doppelt genau: in Float32 gerundete Werte gälten beim nächsten Vergleich wieder als Verbesserung
  const g = new Float64Array(n).fill(Infinity);
  const from = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const heap = new Heap(1024);
  const bx = b % gw;
  const by = Math.floor(b / gw);
  const hfn = (c) => Math.hypot((c % gw) - bx, Math.floor(c / gw) - by) * share;
  g[a] = 0;
  heap.push(hfn(a), a);
  while (heap.n) {
    const c = heap.pop();
    if (c === b) break;
    if (closed[c]) continue;
    closed[c] = 1;
    const i = c % gw;
    const j = (c - i) / gw;
    for (let k = 0; k < 8; k++) {
      const ni = i + DX[k];
      const nj = j + DY[k];
      if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue;
      const nc = nj * gw + ni;
      if (closed[nc]) continue;
      let w = (cost[c] + cost[nc]) * 0.5 * DL[k];
      if (!Number.isFinite(w)) continue;
      if (road[nc]) w *= share;
      const ng = g[c] + w;
      if (ng < g[nc]) {
        g[nc] = ng;
        from[nc] = c;
        heap.push(ng + hfn(nc), nc);
      }
    }
  }
  if (from[b] < 0 && a !== b) return null;
  const path = [b];
  for (let c = b; c !== a; c = from[c]) path.push(from[c]);
  return path.reverse();
}

/** Wege von vielen Zielen zugleich (Dijkstra von allen Straßenzellen): Vorgänger zu jeder Zelle. */
export function nearestNet(L, cost, seeds) {
  const { gw, gh, n } = L;
  const g = new Float64Array(n).fill(Infinity);
  const from = new Int32Array(n).fill(-1);
  const heap = new Heap(4096);
  for (const c of seeds) {
    g[c] = 0;
    heap.push(0, c);
  }
  while (heap.n) {
    const d = heap.top();
    const c = heap.pop();
    if (d !== g[c]) continue; // veralteter Eintrag
    const i = c % gw;
    const j = (c - i) / gw;
    for (let k = 0; k < 8; k++) {
      const ni = i + DX[k];
      const nj = j + DY[k];
      if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue;
      const nc = nj * gw + ni;
      const w = (cost[c] + cost[nc]) * 0.5 * DL[k];
      if (!Number.isFinite(w)) continue;
      if (g[c] + w < g[nc]) {
        g[nc] = g[c] + w;
        from[nc] = c;
        heap.push(g[nc], nc);
      }
    }
  }
  return { g, from };
}

/**
 * Straßennetz: Gabriel-Graph der wichtigen Orte (mit ein paar Schleifen), Hauptstraßen zuerst; Dörfer, Klöster und
 * Burgen per Weg ans Netz; einige Straßen verlassen die Karte. Liefert { roads: [{ cells, main }], road (Zellmaske) }.
 */
export function buildRoads(L, people, places, cfg, P) {
  const { gw, gh, n, sea, lake } = L;
  const cost = roadCost(L, people);
  const road = new Uint8Array(n);
  const roads = [];
  const nodes = places.filter((t) => ['city', 'town', 'market'].includes(t.rank) || t.kind === 'castle' || t.kind === 'fort');
  const pts = nodes.map((t) => [t.x, t.y]);
  const edges = gabriel(pts).map(([a, b]) => ({ a, b, d: dist(pts[a], pts[b]) }));
  // Bedeutung: Städte untereinander zuerst, dann kürzere Strecken
  const w = (t) => ({ city: 0, town: 1, market: 2 }[t.rank] ?? 2);
  edges.sort((e, f) => w(nodes[e.a]) + w(nodes[e.b]) - (w(nodes[f.a]) + w(nodes[f.b])) || e.d - f.d);
  // zu lange Gabriel-Kanten (quer über die ganze Karte) fallen weg, wenn beide Orte schon verbunden sind
  const linked = new Set();
  const maxLen = Math.hypot(gw, gh) * L.G * 0.45;
  for (const e of edges) {
    if (e.d > maxLen && linked.has(e.a) && linked.has(e.b)) continue;
    const path = astar(L, cost, nodes[e.a].c, nodes[e.b].c, road);
    if (!path) continue;
    // zu großer Umweg (über Wasser nicht erreichbar): lieber weglassen
    const main = w(nodes[e.a]) + w(nodes[e.b]) <= 3 || nodes[e.a].kind === 'fort' || nodes[e.b].kind === 'fort';
    for (const c of path) road[c] = main ? 2 : Math.max(road[c], 1);
    roads.push({ cells: path, main, from: nodes[e.a], to: nodes[e.b] });
    linked.add(e.a);
    linked.add(e.b);
  }
  // Straßen über den Kartenrand: von Orten nahe am Rand nach außen (Land setzt sich fort)
  const exits = [];
  const sides = [0, 1, 2, 3];
  for (const s of sides) {
    let best = null;
    for (const t of nodes) {
      const d = [t.x, gw * L.G - t.x, t.y, gh * L.G - t.y][s];
      if (d > Math.max(gw, gh) * L.G * 0.28) continue;
      if (!best || d < best.d || (t.rank === 'city' && best.t.rank !== 'city')) best = { t, d };
    }
    if (!best) continue;
    const i0 = best.t.c % gw;
    const j0 = Math.floor(best.t.c / gw);
    // Randzelle in Richtung der Seite, auf Land
    let tgt = -1;
    for (let k = 0; k < 30 && tgt < 0; k++) {
      const off = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 2;
      const ii = s === 0 ? 0 : s === 1 ? gw - 1 : clamp(i0 + off, 0, gw - 1);
      const jj = s === 2 ? 0 : s === 3 ? gh - 1 : clamp(j0 + off, 0, gh - 1);
      const c = jj * gw + ii;
      if (!sea[c] && lake[c] < 0) tgt = c;
    }
    if (tgt < 0) continue;
    const path = astar(L, cost, best.t.c, tgt, road);
    if (!path) continue;
    for (const c of path) road[c] = Math.max(road[c], 2);
    roads.push({ cells: path, main: true, from: best.t, exit: s });
    exits.push(s);
  }
  // Dörfer, Klöster, abgelegene Burgen: Wege zum nächsten Weg oder Ort
  const small = places.filter((t) => !nodes.includes(t) && t.c >= 0 && t.track !== false);
  if (small.length) {
    const seeds = [];
    const isSeed = new Uint8Array(n);
    for (let c = 0; c < n; c++) if (road[c]) seeds.push(c);
    for (const t of nodes) seeds.push(t.c);
    if (!seeds.length && small.length) seeds.push(small[0].c);
    for (const c of seeds) isSeed[c] = 1;
    // nach und nach: jeder neue Weg wird Ziel für die nächsten (Dörfer reihen sich an Wege)
    const order = small.slice().sort((a, b) => a.c - b.c);
    let net = nearestNet(L, cost, seeds);
    let added = 0;
    for (const t of order) {
      if (road[t.c]) continue;
      const path = [];
      for (let c = t.c, k = 0; c >= 0 && k < n; c = net.from[c], k++) {
        path.push(c);
        if (road[c] || isSeed[c]) break;
      }
      if (path.length < 2 || net.from[t.c] < 0 && !road[path[path.length - 1]]) continue;
      for (const c of path) road[c] = Math.max(road[c], 1);
      roads.push({ cells: path, main: false, from: t });
      added++;
      if (added % 12 === 0) {
        const s2 = [];
        for (let c = 0; c < n; c++) if (road[c]) s2.push(c);
        for (const q of nodes) if (!road[q.c]) s2.push(q.c);
        for (const c of s2) isSeed[c] = 1;
        net = nearestNet(L, cost, s2);
      }
    }
    // Orte allein auf einer Insel (oder hinter einem See): ein Weg zur Anlegestelle am nächsten Ufer
    for (const t of [...nodes, ...small]) {
      if (road[t.c]) continue;
      const { from } = nearestNet(L, cost, [t.c]);
      let best = -1;
      let bd = Infinity;
      for (let c = 0; c < n; c++) {
        if (from[c] < 0 || road[c]) continue;
        const i = c % gw;
        const j = (c - i) / gw;
        let shore = false;
        for (let k = 0; k < 8 && !shore; k++) {
          const ni = i + DX[k];
          const nj = j + DY[k];
          if (ni >= 0 && nj >= 0 && ni < gw && nj < gh && (sea[nj * gw + ni] || lake[nj * gw + ni] >= 0)) shore = true;
        }
        if (!shore) continue;
        const d = Math.hypot(i - (t.c % gw), j - Math.floor(t.c / gw));
        if (d < bd) (bd = d), (best = c);
      }
      if (best < 0) continue;
      const path = [];
      for (let c = best; c >= 0; c = from[c]) {
        path.push(c);
        if (c === t.c) break;
      }
      if (path.length < 2) path.push(t.c);
      for (const c of path) road[c] = Math.max(road[c], 1);
      roads.push({ cells: path.reverse(), main: false, from: t, landing: true });
    }
  }
  return { roads, road, cost, exits };
}

/** Anzahl der Straßen an einem Ort (für die Tore der Stadtkarte). */
export function roadsAt(roads, c) {
  let k = 0;
  for (const r of roads) if (r.cells[0] === c || r.cells[r.cells.length - 1] === c) k++;
  return k;
}
