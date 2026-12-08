// Kartenbauer, Höhlengenerator: Relief – Felsinseln und Säulen (Löschstriche im Höhlenboden), Wasser (Bach auf dem
// tiefsten Weg, Tümpel in Senken, See bis ein Viertel des Bodens, Meer bei der Grotte) und Terrassen (Hochflächen
// nach Höhenlinien in großen Kammern, jede über Rampen erreichbar). Alle Flächen werden auf einem Raster (Viertelfeld)
// bestimmt und als Zeilenstriche abgegeben.
import { spline, resample } from '../mb-geom.js';
import { Grid, paint, distField, regions, astar, fbm, noise1, maskStrokes } from './cave-util.js';
import { SQ } from './cave-layout.js';

/** Löcher im Raster b aus a: Zellen, die in a belegt sind und in b nicht. */
const minus = (a, b) => {
  const c = a.clone();
  for (let p = 0; p < c.a.length; p++) if (b.a[p]) c.a[p] = 0;
  return c;
};
/** Zellen mit Abstand > d (px) zur nächsten freien Zelle (Erosion). */
function erode(grid, d) {
  const D = distField(grid);
  const out = new Grid(grid.W, grid.H, grid.g);
  const k = d / grid.g;
  for (let p = 0; p < D.length; p++) out.a[p] = D[p] > k ? 1 : 0;
  return out;
}
/** Dilatation um d (px). */
function dilate(grid, d) {
  const inv = new Grid(grid.W, grid.H, grid.g);
  for (let p = 0; p < inv.a.length; p++) inv.a[p] = grid.a[p] ? 0 : 1;
  const D = distField(inv, false);
  const out = new Grid(grid.W, grid.H, grid.g);
  const k = d / grid.g;
  for (let p = 0; p < D.length; p++) out.a[p] = grid.a[p] || D[p] <= k ? 1 : 0;
  return out;
}
/** Öffnen: schmale Zipfel unter 2·d Breite fallen weg. */
const open = (grid, d) => dilate(erode(grid, d), d);
/** Kleine Inseln (unter min Zellen) entfernen. */
function dropSmall(grid, min) {
  const { lab, sizes } = regions(grid);
  for (let p = 0; p < lab.length; p++) if (lab[p] >= 0 && sizes[lab[p]] < min) grid.a[p] = 0;
  return grid;
}

/**
 * Relief erzeugen. grid0 = Boden aus dem Grundriss (Viertelfeld-Raster).
 * Liefert Striche (subs, water, high, paths) und die Raster für die Ausstattung.
 */
export function carve(plan, grid0, P, params, seed) {
  const subs = islands(plan, grid0, P);
  const F = paint(grid0.clone(), subs);
  const g = F.g;
  const cell = SQ / g; // Zellen je Feld
  const N = F.a.length;
  const D = distField(F);
  // Kammerzugehörigkeit je Zelle
  const CL = new Int16Array(N).fill(-1);
  for (const c of plan.chambers) {
    const t = paint(new Grid(plan.W, plan.H, g), c.strokes);
    for (let p = 0; p < N; p++) if (t.a[p] && F.a[p] && CL[p] < 0) CL[p] = c.id;
  }
  // Mündungen der Gänge in die Kammern: dort keine Terrassenkante und kein See
  const mouths = [];
  for (const e of plan.edges) {
    if (!e.pts || e.tubeLink) continue;
    for (const [cid, fromStart] of [[e.a, true], [e.b, false]]) {
      if (cid < 0) continue;
      const pts = fromStart ? e.pts : [...e.pts].reverse();
      const rs = fromStart ? e.rs : [...e.rs].reverse();
      for (let i = 0; i < pts.length; i++) {
        const p = F.idx(pts[i][0], pts[i][1]);
        if (p >= 0 && CL[p] !== cid) {
          mouths.push({ x: pts[i][0], y: pts[i][1], r: rs[i], c: cid, e });
          break;
        }
      }
    }
  }
  const mouthZone = new Grid(plan.W, plan.H, g);
  paint(mouthZone, mouths.map((m) => ({ r: m.r + SQ * 1.4, pts: [[m.x, m.y]] })));
  const water = waterPlan(plan, F, D, CL, mouthZone, P, params, seed);
  const terr = terraces(plan, F, D, CL, mouthZone, water, P, params, seed);
  return { subs, F, D, CL, mouths, ...water, ...terr, cell };
}

/** Felsinseln in großen Kammern (Rundweg ringsum mindestens 2 Felder breit) und einzelne Felssäulen. */
function islands(plan, grid, P) {
  const subs = [];
  const D = distField(grid);
  const g = grid.g;
  const clear = (x, y) => {
    const p = grid.idx(x, y);
    return p < 0 ? 0 : D[p] * g;
  };
  const prob = { branchwork: 0.55, maze: 0.15, great_cavern: 1, lava_tube: 0.4, sea_grotto: 0.4, breakdown: 0.25 }[plan.pattern] ?? 0.4;
  const taken = [];
  for (const c of plan.chambers) {
    if (c.node || c.hall || c.b < SQ * 3.9 || c.grotto) continue;
    const n = c.great ? 1 + P.int(2) + (plan.sz > 1 ? 1 : 0) : P.R() < prob ? 1 : 0;
    for (let k = 0, tries = 0; k < n && tries < 40; tries++) {
      const ux = Math.cos(c.ang);
      const uy = Math.sin(c.ang);
      const t = c.great ? P.rnd(-0.6, 0.6) : P.rnd(-0.25, 0.25);
      const s = c.great ? P.rnd(-0.45, 0.45) : P.rnd(-0.15, 0.15);
      const x = c.x + ux * c.a * t - uy * c.b * s;
      const y = c.y + uy * c.a * t + ux * c.b * s;
      const ri = Math.max(SQ * 0.9, Math.min(SQ * (c.great ? 1.6 : 2.2), clear(x, y) - SQ * 2.4));
      if (clear(x, y) < ri + SQ * 2.2) continue;
      if (taken.some(([tx, ty, tr]) => Math.hypot(tx - x, ty - y) < tr + ri + SQ * 2.6)) continue;
      const half = Math.min(ri * 1.2, SQ * P.rnd(0.3, c.great ? 1.1 : 1.6));
      const a = c.ang + P.rnd(-0.5, 0.5);
      const p1 = [x - Math.cos(a) * half, y - Math.sin(a) * half];
      const p2 = [x + Math.cos(a) * half, y + Math.sin(a) * half];
      // Ring muss ringsum frei bleiben: an den Enden nachprüfen
      if (clear(...p1) < ri + SQ * 2.1 || clear(...p2) < ri + SQ * 2.1) continue;
      subs.push({ k: 'brush', r: Math.round(ri), pts: [p1, p2].map(([px, py]) => [Math.round(px), Math.round(py)]), sub: true });
      // zwei kleine Buckel machen die Insel unregelmäßig
      for (let j = 0; j < 2; j++) {
        const q = P.rnd(0, 6.283);
        const rr = ri * P.rnd(0.45, 0.7);
        const px = x + Math.cos(q) * (ri * 0.55 + half * 0.5);
        const py = y + Math.sin(q) * (ri * 0.55 + half * 0.5);
        if (clear(px, py) > rr + SQ * 2.1) subs.push({ k: 'brush', r: Math.round(rr), pts: [[Math.round(px), Math.round(py)]], sub: true });
      }
      taken.push([x, y, ri + half, 'island']);
      c.island = (c.island || 0) + 1;
      k++;
    }
  }
  // Felssäulen: einzeln stehende Pfeiler (1 Feld) mitten im freien Boden großer Kammern
  for (const c of plan.chambers) {
    if (c.node || c.hall || c.b < SQ * 3 || c.grotto) continue;
    const area = (Math.PI * c.a * c.b) / (SQ * SQ);
    const n = Math.min(c.great ? 6 : 3, Math.floor(area / (plan.pattern === 'great_cavern' ? 45 : 70) + P.R()));
    for (let k = 0, tries = 0; k < n && tries < 30; tries++) {
      const q = P.rnd(0, 6.283);
      const k2 = Math.sqrt(P.R()) * 0.75;
      const x = c.x + Math.cos(q) * c.a * k2;
      const y = c.y + Math.sin(q) * c.b * k2;
      if (clear(x, y) < SQ * 2.3) continue;
      if (taken.some(([tx, ty, tr]) => Math.hypot(tx - x, ty - y) < tr + SQ * 2.8)) continue;
      const r = Math.round(SQ * P.rnd(0.42, 0.58));
      subs.push({ k: 'brush', r, pts: [[Math.round(x), Math.round(y)]], sub: true });
      taken.push([x, y, r, 'pillar']);
      k++;
    }
  }
  plan.taken = taken;
  return subs;
}

/** Ein Linienzug glätten (Douglas-Peucker grob über die Zellfolge, dann Spline). */
function smoothCells(grid, path, step = 20) {
  const pts = path.map((p) => [grid.cx(p), grid.cy(p)]);
  const keep = [pts[0]];
  for (let i = 3; i < pts.length - 1; i += 3) keep.push(pts[i]);
  keep.push(pts[pts.length - 1]);
  return resample(spline(keep, 6), step);
}

/**
 * Wasser: Bach (flach, durchwatbar) vom Eingang flussaufwärts zur tiefsten Kammer, Tümpel in Sackgassen und Senken,
 * See im tiefsten Teil, Meer an der Grottenseite. deep = nicht begehbares Wasser.
 */
function waterPlan(plan, F, D, CL, mouthZone, P, params, seed) {
  const { W, H } = plan;
  const g = F.g;
  const N = F.a.length;
  const deep = new Grid(W, H, g);
  const shallow = new Grid(W, H, g);
  const strokes = [];
  const out = { deep, shallow, stream: null, pools: [], lake: null, sea: null, fords: [], wet: [] };
  const mode = params.water;
  const sp = params.set_pieces || [];
  const [fx, fy] = plan.flow;
  const inner = erode(F, g * 1.05);
  const low = plan.chambers.find((c) => c.low) || [...plan.chambers].filter((c) => !c.node && !c.hall).sort((a, b) => (b.x * fx + b.y * fy) - (a.x * fx + a.y * fy))[0];
  out.low = low;
  /** Fläche (Maske) als Wasserstriche; am Kartenrand über den Rand hinaus verlängert. */
  const emit = (mask, beyond = false) => {
    for (const s of maskStrokes(mask, g * 0.8)) {
      if (beyond) {
        const [a, b] = [s.pts[0], s.pts[s.pts.length - 1]];
        if (a[0] < g * 1.5) a[0] = -SQ * 2;
        if (b[0] > W - g * 1.5) (s.pts.length === 1 ? s.pts.push([W + SQ * 2, b[1]]) : (b[0] = W + SQ * 2));
      }
      strokes.push(s);
    }
  };

  // --- Meer (Grotte): vom Rand her bis zu einer unregelmäßigen Uferlinie ------------------------------------------
  if (plan.sea) {
    const { dx, dy } = plan.sea;
    const n1 = noise1(seed + 41, SQ * 5);
    const sn = fbm(seed + 43, SQ * 3, 2);
    const base = cutOff(F);
    for (let k = 1; k > 0.3; k -= 0.2) {
      const sea = new Grid(W, H, g);
      for (let p = 0; p < N; p++) {
        if (!F.a[p]) continue;
        const x = F.cx(p);
        const y = F.cy(p);
        const q = dx > 0 ? W - x : dx < 0 ? x : dy > 0 ? H - y : y;
        const lat = dx ? y : x;
        const c = CL[p] >= 0 ? plan.chambers[CL[p]] : null;
        const depth = SQ * ((c?.grotto ? 7 : 3.5) + 4 * n1(lat)) * k;
        if (q + SQ * 2.2 * sn(x, y) < depth) sea.a[p] = 1;
      }
      // nur, was mit dem Rand zusammenhängt
      const { lab } = regions(sea);
      const keep = new Set();
      for (let p = 0; p < N; p++) {
        if (lab[p] < 0) continue;
        const i = p % F.nx;
        const j = (p - i) / F.nx;
        if (i < 2 || j < 2 || i >= F.nx - 2 || j >= F.ny - 2) keep.add(lab[p]);
      }
      for (let p = 0; p < N; p++) sea.a[p] = lab[p] >= 0 && keep.has(lab[p]) ? 1 : 0;
      // der Strand darf keinen Teil der Höhle abschneiden
      if (cutOff(minus(F, sea)) > base + 24 && k > 0.4) continue;
      for (let p = 0; p < N; p++) if (sea.a[p]) deep.a[p] = 1;
      out.sea = sea;
      emit(sea, true);
      break;
    }
  }

  // --- Bach: vom Eingang flussaufwärts (oder Quelle/Wasserfall) zur tiefsten Kammer --------------------------------
  const fall = sp.includes('waterfall');
  const wantStream = mode === 'stream' || (fall && mode !== 'dry');
  const ent0 = plan.entrances[0];
  if ((wantStream || fall) && low) {
    let src;
    if (fall || !ent0 || plan.pattern === 'sea_grotto') {
      // Quelle an der Wand der obersten Kammer (bergauf)
      const up = [...plan.chambers].filter((c) => !c.node && !c.hall && c !== low).sort((a, b) => (a.x * fx + a.y * fy) - (b.x * fx + b.y * fy))[0] || low;
      let best = -1;
      let bs = -Infinity;
      for (let p = 0; p < N; p++) {
        if (CL[p] !== up.id || D[p] < 2 || D[p] > 3.5) continue;
        const s = -(F.cx(p) * fx + F.cy(p) * fy) + (mouthZone.a[p] ? -1e5 : 0);
        if (s > bs) (bs = s), (best = p);
      }
      src = best >= 0 ? best : F.idx(up.x, up.y);
      out.spring = { x: F.cx(src), y: F.cy(src), c: up.id };
      if (fall) {
        // Becken unter dem Wasserfall
        const pool = new Grid(W, H, g);
        const rr = SQ * P.rnd(1.1, 1.5);
        paint(pool, [{ r: rr, pts: [[out.spring.x, out.spring.y]] }]);
        for (let p = 0; p < N; p++) pool.a[p] = pool.a[p] && F.a[p] && D[p] > 0.8 && !mouthZone.a[p] ? 1 : 0;
        for (let p = 0; p < N; p++) if (pool.a[p]) deep.a[p] = 1;
        out.pools.push({ x: out.spring.x, y: out.spring.y, r: rr, c: up.id, fall: true });
        emit(pool);
      }
    } else src = nearestFloor(F, D, ent0.x, ent0.y, 2);
    const dst = out.sea ? (() => {
      let best = -1;
      let bd = Infinity;
      for (let p = 0; p < N; p++) if (out.sea.a[p] && D[p] > 1) {
        const d = Math.hypot(F.cx(p) - low.x, F.cy(p) - low.y);
        if (d < bd) (bd = d), (best = p);
      }
      return best;
    })() : nearestFloor(F, D, low.x + fx * low.a * 0.35, low.y + fy * low.a * 0.35, 3);
    const nz = fbm(seed + 51, SQ * 3, 2);
    const cost = new Float32Array(N);
    for (let p = 0; p < N; p++) cost[p] = F.a[p] ? 1 + 7 / (1 + D[p] * 0.5) + (nz(F.cx(p), F.cy(p)) + 1) * 0.7 : Infinity;
    const path = wantStream && src >= 0 && dst >= 0 && F.a[src] && F.a[dst] ? astar(cost, F.nx, F.ny, src, dst, 1) : null;
    if (path && path.length > 8) {
      let pts = smoothCells(F, path, 18);
      if (!out.spring && ent0) pts = [[ent0.ox, ent0.oy], ...pts];
      // schlängeln, so weit der Boden es zulässt
      const m1 = noise1(seed + 61, 9);
      const base = SQ * P.rnd(0.34, 0.44);
      pts = pts.map((p, i) => {
        const a = pts[Math.min(pts.length - 1, i + 1)];
        const b = pts[Math.max(0, i - 1)];
        const ang = Math.atan2(a[1] - b[1], a[0] - b[0]);
        const q = F.idx(p[0], p[1]);
        const room = q >= 0 ? Math.max(0, D[q] * g - base - SQ * 0.8) : 0;
        const off = (m1(i) - 0.5) * 2 * Math.min(room, SQ * 1.6);
        return [p[0] - Math.sin(ang) * off, p[1] + Math.cos(ang) * off];
      });
      pts = resample(pts, 18);
      const wv = noise1(seed + 71, 7);
      const rs = pts.map((_, i) => base * (0.7 + 0.55 * wv(i)));
      out.stream = { pts, rs };
      for (let i = 0; i < pts.length - 1; i += 2) {
        const seg = pts.slice(i, Math.min(pts.length, i + 3));
        strokes.push({ k: 'brush', r: Math.round(seg.reduce((s, _, k) => s + rs[i + k], 0) / seg.length), pts: seg.map(([x, y]) => [Math.round(x), Math.round(y)]) });
      }
      paint(shallow, strokes.slice(-Math.ceil(pts.length / 2)));
      // Becken am Ende (Siphon): dort verschwindet der Bach im Fels
      if (!out.sea) {
        const end = pts[pts.length - 1];
        const pool = new Grid(W, H, g);
        const rr = SQ * P.rnd(1.2, 1.8);
        paint(pool, [{ r: rr, pts: [end] }, { r: rr * 0.7, pts: [[end[0] + fx * rr * 0.6 + P.rnd(-20, 20), end[1] + fy * rr * 0.6 + P.rnd(-20, 20)]] }]);
        for (let p = 0; p < N; p++) pool.a[p] = pool.a[p] && inner.a[p] && !mouthZone.a[p] ? 1 : 0;
        for (let p = 0; p < N; p++) if (pool.a[p]) deep.a[p] = 1;
        out.pools.push({ x: end[0], y: end[1], r: rr, sump: true });
        emit(pool);
      }
    }
  }

  // --- See im tiefsten Teil der tiefsten Kammer -----------------------------------------------------------------
  if (mode === 'lake' && !plan.sea && low) {
    const total = F.count();
    const nz = fbm(seed + 81, SQ * 4, 2);
    const R = Math.max(low.a, low.b);
    const tv = new Float32Array(N).fill(NaN);
    let start = -1;
    let n0 = 0;
    for (let p = 0; p < N; p++) {
      if (CL[p] !== low.id || !inner.a[p] || mouthZone.a[p] || deep.a[p]) continue;
      const x = F.cx(p);
      const y = F.cy(p);
      tv[p] = ((x - low.x) * fx + (y - low.y) * fy) / R + 0.45 * nz(x, y);
      n0++;
      if (start < 0 || tv[p] > tv[start]) start = p;
    }
    const base = cutOff(minus(F, deep));
    let want = Math.min(n0 * 0.6, total * 0.2);
    for (let tries = 0; tries < 6 && start >= 0; tries++, want *= 0.78) {
      // Becken vom tiefsten Punkt aus füllen: immer die tiefste angrenzende Zelle zuerst (wie steigendes Wasser)
      const lake = new Grid(W, H, g);
      const seen = new Uint8Array(N);
      const front = [[tv[start], start]];
      seen[start] = 1;
      for (let k = 0; k < want && front.length; k++) {
        let bi = 0;
        for (let i = 1; i < front.length; i++) if (front[i][0] > front[bi][0]) bi = i;
        const [, p] = front.splice(bi, 1)[0];
        lake.a[p] = 1;
        const i = p % F.nx;
        const j = (p - i) / F.nx;
        for (const q of [i > 0 ? p - 1 : -1, i < F.nx - 1 ? p + 1 : -1, j > 0 ? p - F.nx : -1, j < F.ny - 1 ? p + F.nx : -1]) {
          if (q < 0 || seen[q] || Number.isNaN(tv[q])) continue;
          seen[q] = 1;
          front.push([tv[q], q]);
        }
      }
      const lk = open(lake, g * 2);
      for (let p = 0; p < N; p++) lk.a[p] = lk.a[p] && lake.a[p] ? 1 : 0;
      dropSmall(lk, 16);
      // trockene Insel im See (Schatz, Schrein …)
      let isle = null;
      const LD = distField(lk);
      let bi = -1;
      for (let p = 0; p < N; p++) if (lk.a[p] && (bi < 0 || LD[p] > LD[bi])) bi = p;
      if (bi >= 0 && LD[bi] * g > SQ * 2.6 && P.R() < 0.6) {
        isle = { x: F.cx(bi), y: F.cy(bi), r: Math.min(SQ * 1.5, LD[bi] * g - SQ * 1.2) };
        for (let p = 0; p < N; p++) if (lk.a[p] && Math.hypot(F.cx(p) - isle.x, F.cy(p) - isle.y) < isle.r) lk.a[p] = 0;
      }
      // trockener Boden muss zusammenhängen (die Insel ausgenommen)
      const dry = minus(F, deep);
      for (let p = 0; p < N; p++) if (lk.a[p] || (isle && Math.hypot(F.cx(p) - isle.x, F.cy(p) - isle.y) < isle.r + g)) dry.a[p] = 0;
      // schmale Uferstreifen, die der See vom übrigen Boden abschneidet, gehören zum See
      {
        const { lab, sizes } = regions(dry);
        const big = sizes.indexOf(Math.max(0, ...sizes));
        for (let p = 0; p < N; p++) if (lab[p] >= 0 && lab[p] !== big && sizes[lab[p]] < 72 && CL[p] === low.id && !(isle && Math.hypot(F.cx(p) - isle.x, F.cy(p) - isle.y) < isle.r + SQ)) (lk.a[p] = 1), (dry.a[p] = 0);
      }
      if (cutOff(dry) > base + 12) continue;
      for (let p = 0; p < N; p++) if (lk.a[p]) deep.a[p] = 1;
      out.lake = { mask: lk, isle, c: low.id };
      emit(lk);
      break;
    }
  }

  // --- Tümpel in Sackgassen und Senken ----------------------------------------------------------------------------
  const nPools = mode === 'pools' ? 2 + P.int(2) + plan.sz : mode === 'lake' ? 1 : mode === 'stream' ? P.int(2) : 0;
  const deg = new Map();
  for (const e of plan.edges) for (const id of [e.a, e.b]) deg.set(id, (deg.get(id) || 0) + 1);
  const cand = plan.chambers.filter((c) => !c.node && !c.hall && c.id !== out.lake?.c && !(out.stream && c === low)).map((c) => [c, (deg.get(c.id) === 1 ? 2 : 0) + ((c.x - plan.W / 2) * fx + (c.y - plan.H / 2) * fy) / plan.W + P.R()]).sort((a, b) => b[1] - a[1]);
  for (const [c] of cand) {
    if (out.pools.filter((q) => !q.sump).length >= nPools) break;
    // tiefster Punkt der Kammer: bergab, mit Platz ringsum
    let best = -1;
    let bs = -Infinity;
    for (let p = 0; p < F.a.length; p++) {
      if (CL[p] !== c.id || D[p] < cell2(1.3) || mouthZone.a[p] || shallow.a[p] || deep.a[p]) continue;
      const s = F.cx(p) * fx + F.cy(p) * fy + P.R() * SQ * 2;
      if (s > bs) (bs = s), (best = p);
    }
    if (best < 0) continue;
    const x = F.cx(best);
    const y = F.cy(best);
    const rr = Math.min(D[best] * g - SQ * 0.6, SQ * P.rnd(0.9, 1.7));
    if (rr < SQ * 0.7) continue;
    const pool = new Grid(W, H, g);
    const lobes = [{ r: rr, pts: [[x, y]] }];
    for (let k = 0; k < 2; k++) lobes.push({ r: rr * P.rnd(0.5, 0.75), pts: [[x + P.rnd(-1, 1) * rr * 0.7, y + P.rnd(-1, 1) * rr * 0.7]] });
    paint(pool, lobes);
    for (let p = 0; p < N; p++) pool.a[p] = pool.a[p] && inner.a[p] && !mouthZone.a[p] && !shallow.a[p] ? 1 : 0;
    const dry = minus(F, deep);
    const base = cutOff(dry);
    for (let p = 0; p < N; p++) if (pool.a[p]) dry.a[p] = 0;
    if (cutOff(dry) > base + 12) continue;
    for (let p = 0; p < N; p++) if (pool.a[p]) deep.a[p] = 1;
    out.pools.push({ x, y, r: rr, c: c.id });
    emit(pool);
  }
  out.water = strokes;
  return out;
}
/** Nächste Bodenzelle mit Wandabstand ≥ dmin (Zellen) zu einer Stelle, oder -1. */
function nearestFloor(F, D, x, y, dmin) {
  let best = -1;
  let bd = Infinity;
  for (let p = 0; p < F.a.length; p++) {
    if (!F.a[p] || D[p] < dmin) continue;
    const d = (F.cx(p) - x) ** 2 + (F.cy(p) - y) ** 2;
    if (d < bd) (bd = d), (best = p);
  }
  return best;
}
/** Zellen (Viertelfeld) für eine Länge in Feldern. */
const cell2 = (sq) => sq * 4;
/** Abgeschnittene Zellen: alles außerhalb des größten Gebiets. */
function cutOff(grid) {
  const { sizes } = regions(grid);
  return sizes.reduce((a, n) => a + n, 0) - Math.max(0, ...sizes);
}

/**
 * Terrassen: in großen Kammern ein- bis zweistufige Hochflächen nach Höhenlinien (Seitenstufe bergauf oder
 * Schuttkegel in der Mitte), nie über Wasser oder Gangmündungen; jede Fläche bekommt Rampen zu allen angrenzenden
 * tieferen Flächen. Liefert high-Striche, Rampen und Belag der Hochflächen als Wege und das Höhenraster.
 */
function terraces(plan, F, D, CL, mouthZone, water, P, params, seed) {
  const { W, H } = plan;
  const g = F.g;
  const N = F.a.length;
  const lvl = new Uint8Array(N);
  const wetZone = dilate(water.deep, SQ * 1.1);
  const shZone = dilate(water.shallow, SQ * 0.9);
  // Durchgangswege (Gangmitten bis zur Kammermitte) bleiben auf dem Boden: Terrassen liegen daneben
  const laneZone = new Grid(W, H, g);
  for (const e of plan.edges) if (e.pts) paint(laneZone, [{ r: SQ * 0.95, pts: e.pts }]);
  if (plan.tube) paint(laneZone, [{ r: SQ * 1, pts: plan.tube.pts }]);
  for (const c of plan.chambers) if (!c.hall) paint(laneZone, [{ r: SQ * 1.2, pts: [[c.x, c.y]] }]);
  for (let p = 0; p < N; p++) if (laneZone.a[p]) mouthZone.a[p] = mouthZone.a[p] || 2;
  const nz = fbm(seed + 91, SQ * 3.5, 2);
  const [fx, fy] = plan.flow;
  const prob = { branchwork: 0.8, maze: 0.35, great_cavern: 1, lava_tube: 0.5, sea_grotto: 0.7, breakdown: 0.85 }[plan.pattern] ?? 0.6;
  for (const c of plan.chambers) {
    const area = (Math.PI * c.a * c.b) / (SQ * SQ);
    if (c.node || c.hall || area < 26 || P.R() > (c.great ? 1 : prob)) continue;
    const mound = (plan.pattern === 'breakdown' && P.R() < 0.6) || (!c.great && P.R() < 0.12);
    const two = c.great || (area > 75 && P.R() < 0.6);
    // bergauf: vom Wasser weg, sonst gegen die Fließrichtung
    let wx = 0;
    let wy = 0;
    let wn = 0;
    const cells = [];
    for (let p = 0; p < N; p++) {
      if (CL[p] !== c.id) continue;
      cells.push(p);
      if (water.deep.a[p] || water.shallow.a[p]) (wx += F.cx(p)), (wy += F.cy(p)), wn++;
    }
    let va = Math.atan2(-fy, -fx) + P.rnd(-1, 1);
    if (wn > 8) {
      const dx = c.x - wx / wn;
      const dy = c.y - wy / wn;
      va = Math.hypot(dx, dy) > SQ ? Math.atan2(dy, dx) + P.rnd(-0.4, 0.4) : c.ang + (P.R() < 0.5 ? 1.57 : -1.57);
    }
    const vx = Math.cos(va);
    const vy = Math.sin(va);
    const R = Math.max(c.a, c.b);
    const mx = c.x + P.rnd(-0.25, 0.25) * c.a;
    const my = c.y + P.rnd(-0.25, 0.25) * c.b;
    const ok = [];
    for (const p of cells) {
      if (mouthZone.a[p] || wetZone.a[p] || shZone.a[p]) continue;
      const x = F.cx(p);
      const y = F.cy(p);
      const t = mound ? 1 - Math.hypot((x - mx) / c.a, (y - my) / c.b) + 0.22 * nz(x, y) : ((x - c.x) * vx + (y - c.y) * vy) / R + 0.32 * nz(x, y);
      ok.push([p, t]);
    }
    // Anteil der Kammer statt fester Höhe: so entsteht in jeder gewählten Kammer eine Stufe
    ok.sort((a, b) => b[1] - a[1]);
    const n1 = Math.round(cells.length * (mound ? P.rnd(0.24, 0.34) : P.rnd(0.32, 0.5)));
    const n2 = two ? Math.round(n1 * P.rnd(0.35, 0.5)) : 0;
    for (let k = 0; k < Math.min(n1, ok.length); k++) lvl[ok[k][0]] = k < n2 ? 2 : 1;
  }
  // Simse: in breiten Hauptgängen (und der Lavaröhre) ein schmaler, erhöhter Absatz an einer Wand
  const bench = new Uint8Array(N);
  const benchP = { branchwork: 0.55, lava_tube: 0.9, great_cavern: 0.4, sea_grotto: 0.4, breakdown: 0.3, maze: 0 }[plan.pattern] ?? 0.3;
  const runs = plan.edges.filter((e) => e.pts && e.kind === 'trunk').map((e) => ({ pts: e.pts, rs: e.rs }));
  if (plan.tube) runs.push({ pts: plan.tube.pts, rs: plan.tube.pts.map(() => plan.tube.r) }, { pts: plan.tube.pts, rs: plan.tube.pts.map(() => plan.tube.r) });
  for (const run of runs) {
    if (P.R() > benchP || run.pts.length < 12) continue;
    const len = Math.round(P.rnd(5, 10) * (SQ / 30));
    const i0 = Math.floor(P.rnd(0.15, 0.85) * (run.pts.length - len));
    const side = P.R() < 0.5 ? 1 : -1;
    const bw = SQ * P.rnd(1.1, 1.5);
    for (let i = Math.max(1, i0); i < Math.min(run.pts.length - 1, i0 + len); i++) {
      const [x, y] = run.pts[i];
      const a = Math.atan2(run.pts[i + 1][1] - run.pts[i - 1][1], run.pts[i + 1][0] - run.pts[i - 1][0]);
      const nx = -Math.sin(a) * side;
      const ny = Math.cos(a) * side;
      if (run.rs[i] < SQ * 1.45) continue;
      // Zellen quer zum Gang auf dieser Seite, nahe der Wand
      for (let d = run.rs[i] - bw; d < run.rs[i] + SQ; d += g * 0.7) {
        for (let t = -18; t <= 18; t += g * 0.7) {
          const p = F.idx(x + nx * d - ny * t, y + ny * d + nx * t);
          if (p < 0 || !F.a[p] || (CL[p] >= 0 && !plan.chambers[CL[p]].tubeSeg) || mouthZone.a[p] || wetZone.a[p] || shZone.a[p] || lvl[p]) continue;
          bench[p] = 1;
        }
      }
    }
  }
  for (let p = 0; p < N; p++) if (bench[p] && D[p] * g < SQ * 1.6) lvl[p] = 1;
  // Aufräumen: schmale Zipfel und kleine Flächen weg (Simse ausgenommen); Stufe 2 liegt mit Rand in Stufe 1
  const tidy = () => {
    const L1 = new Grid(W, H, g);
    const L2 = new Grid(W, H, g);
    for (let p = 0; p < N; p++) (L1.a[p] = lvl[p] >= 1 && !bench[p] ? 1 : 0), (L2.a[p] = lvl[p] >= 2 ? 1 : 0);
    const A1 = open(L1, SQ * 0.9);
    for (let p = 0; p < N; p++) A1.a[p] = A1.a[p] && L1.a[p] ? 1 : 0;
    const B1 = new Grid(W, H, g);
    for (let p = 0; p < N; p++) B1.a[p] = bench[p] && lvl[p] >= 1 ? 1 : 0;
    const Bo = open(B1, SQ * 0.4);
    for (let p = 0; p < N; p++) if (Bo.a[p] && B1.a[p]) A1.a[p] = 1;
    dropSmall(A1, 16 * 8);
    const in1 = erode(A1, SQ * 1.1);
    const A2 = open(L2, SQ * 0.8);
    for (let p = 0; p < N; p++) A2.a[p] = A2.a[p] && L2.a[p] && in1.a[p] ? 1 : 0;
    dropSmall(A2, 16 * 5);
    for (let p = 0; p < N; p++) lvl[p] = A2.a[p] ? 2 : A1.a[p] ? 1 : 0;
  };
  tidy();

  // --- Rampen: jede Hochfläche zu jeder angrenzenden tieferen Fläche -------------------------------------------------
  const walk = minus(F, water.deep);
  const nb4 = (p) => {
    const i = p % F.nx;
    const j = (p - i) / F.nx;
    return [i > 0 ? p - 1 : -1, i < F.nx - 1 ? p + 1 : -1, j > 0 ? p - F.nx : -1, j < F.ny - 1 ? p + F.nx : -1];
  };
  let ramps = [];
  let rampMask = new Grid(W, H, g);
  let okWalk = null;
  for (let iter = 0; iter < 5; iter++) {
    ramps = [];
    rampMask = new Grid(W, H, g);
    for (const k of [1, 2]) {
      const up = new Grid(W, H, g);
      const lowG = new Grid(W, H, g);
      for (let p = 0; p < N; p++) (up.a[p] = walk.a[p] && lvl[p] === k ? 1 : 0), (lowG.a[p] = walk.a[p] && lvl[p] === k - 1 ? 1 : 0);
      const U = regions(up);
      const Lw = regions(lowG);
      const pairs = new Map();
      for (let p = 0; p < N; p++) {
        if (U.lab[p] < 0) continue;
        for (const q of nb4(p)) {
          if (q < 0 || Lw.lab[q] < 0) continue;
          const key = `${U.lab[p]}:${Lw.lab[q]}`;
          if (!pairs.has(key)) pairs.set(key, []);
          pairs.get(key).push([p, q]);
        }
      }
      for (const [key, list] of pairs) {
        const [ul, ll] = key.split(':').map(Number);
        if (list.length < 6 || Lw.sizes[ll] < 24) continue;
        const big = U.sizes[ul] > 16 * 70;
        const chosen = [];
        // Bewertung: Platz zu beiden Seiten, eher zur Kammermitte hin
        const scored = list.map(([p, q]) => {
          const x = (F.cx(p) + F.cx(q)) / 2;
          const y = (F.cy(p) + F.cy(q)) / 2;
          const c = CL[p] >= 0 ? plan.chambers[CL[p]] : null;
          const sc = Math.min(D[p], D[q], cell2(3)) * 2 - (c ? Math.hypot(x - c.x, y - c.y) / SQ : 0) * 0.5 + P.R() * 2;
          return { p, q, x, y, s: sc };
        }).sort((a, b) => b.s - a.s);
        for (const minD of [1.2, 0.85, 0.55]) {
          for (const cnd of scored) {
            if (chosen.length >= (big ? 2 : 1)) break;
            if (Math.min(D[cnd.p], D[cnd.q]) < cell2(minD)) continue;
            if (chosen.some((r) => Math.hypot(r.x - cnd.x, r.y - cnd.y) < SQ * 7)) continue;
            // Richtung bergauf: aus der Umgebung der Stufe gemittelt
            let nx = 0;
            let ny = 0;
            const i0 = cnd.p % F.nx;
            const j0 = (cnd.p - i0) / F.nx;
            for (let dj = -4; dj <= 4; dj++) {
              for (let di = -4; di <= 4; di++) {
                const i = i0 + di;
                const j = j0 + dj;
                if (i < 0 || j < 0 || i >= F.nx || j >= F.ny) continue;
                const v = lvl[j * F.nx + i] >= k ? 1 : -1;
                nx += di * v;
                ny += dj * v;
              }
            }
            const L = Math.hypot(nx, ny) || 1;
            nx /= L;
            ny /= L;
            const len = SQ * 1.35;
            const a = [cnd.x - nx * len, cnd.y - ny * len];
            const b = [cnd.x + nx * len, cnd.y + ny * len];
            const pa = F.idx(...a);
            const pb = F.idx(...b);
            if (pa < 0 || pb < 0 || !walk.a[pa] || !walk.a[pb] || lvl[pa] !== k - 1 || lvl[pb] !== k) continue;
            const r = { x: cnd.x, y: cnd.y, a, b, lvl: k, nx, ny };
            chosen.push(r);
            ramps.push(r);
            paint(rampMask, [{ r: SQ * 0.55, pts: [a, b] }]);
          }
          if (chosen.length) break;
        }
      }
    }
    // Begehbarkeit: Stufenwechsel nur über Rampen; der Bach ist durchwatbar, tiefes Wasser nicht
    okWalk = walkCheck(F, walk, lvl, rampMask);
    if (okWalk.ok) break;
    // Hochflächen, die nicht erreichbar sind oder an Unerreichtes grenzen, fallen eine Stufe tiefer
    const up = new Grid(W, H, g);
    for (let p = 0; p < N; p++) up.a[p] = lvl[p] >= 1 ? 1 : 0;
    const U = regions(up);
    const bad = new Set();
    for (let p = 0; p < N; p++) {
      if (!walk.a[p] || okWalk.seen[p]) continue;
      if (U.lab[p] >= 0) bad.add(U.lab[p]);
      for (const q of nb4(p)) if (q >= 0 && U.lab[q] >= 0) bad.add(U.lab[q]);
    }
    if (!bad.size) break;
    for (let p = 0; p < N; p++) if (U.lab[p] >= 0 && bad.has(U.lab[p])) lvl[p] = 0;
    tidy();
  }
  // --- Striche -----------------------------------------------------------------------------------------------------
  // Jede Stufe als ganze Fläche (Stufe 1 schließt Stufe 2 ein); etwas über den Höhlenrand hinaus, damit die Stufe an
  // der Wand bündig abschließt. Rampen sind Wege, die die Kante queren (der Kartenbauer spart dort die Kante aus).
  const high = [];
  const paths = [];
  for (const k of [1, 2]) {
    const m = new Grid(W, H, g);
    for (let p = 0; p < N; p++) m.a[p] = lvl[p] >= k ? 1 : 0;
    if (!m.count()) continue;
    const d = dilate(m, SQ * 0.22);
    for (let p = 0; p < N; p++) d.a[p] = m.a[p] || (d.a[p] && !F.a[p]) ? 1 : 0;
    for (const s of maskStrokes(d, g * 0.8)) high.push({ ...s, lvl: k });
  }
  for (const r of ramps) paths.push({ k: 'brush', r: Math.round(SQ * 0.52), pts: [r.a, r.b].map(([x, y]) => [Math.round(x), Math.round(y)]) });
  return { lvl, ramps, rampMask, high, paths, okWalk, walk };
}

/** Alles Begehbare zusammenhängend? Stufenwechsel nur auf Rampen. Inseln im See zählen nicht. */
export function walkCheck(F, walk, lvl, rampMask) {
  const { nx, ny } = F;
  const N = walk.a.length;
  const seen = new Uint8Array(N);
  let total = 0;
  // Start im größten zusammenhängenden Stück (Inseln im See und kleine Nischen zählen dann als abgeschnitten)
  const { lab, sizes } = regions(walk);
  const bigId = sizes.indexOf(Math.max(0, ...sizes));
  let start = -1;
  for (let p = 0; p < N; p++) if (walk.a[p]) (total++, start < 0 && lab[p] === bigId && (start = p));
  if (start < 0) return { ok: false, total: 0, reached: 0, seen };
  const stack = [start];
  seen[start] = 1;
  let reached = 0;
  while (stack.length) {
    const p = stack.pop();
    reached++;
    const i = p % nx;
    const j = (p - i) / nx;
    for (const q of [i > 0 ? p - 1 : -1, i < nx - 1 ? p + 1 : -1, j > 0 ? p - nx : -1, j < ny - 1 ? p + nx : -1]) {
      if (q < 0 || seen[q] || !walk.a[q]) continue;
      if (lvl[q] !== lvl[p] && !rampMask.a[p] && !rampMask.a[q]) continue;
      seen[q] = 1;
      stack.push(q);
    }
  }
  return { ok: reached >= total * 0.985, total, reached, seen };
}

