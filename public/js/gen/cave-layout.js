// Kartenbauer, Höhlengenerator: Grundriss. Kammern (Ellipsen aus mehreren Pinseltupfen, an Kreuzungen und
// Versturzstellen), Gänge mit Breitenhierarchie (Engstelle 1 Feld, Gang 2–3, Hauptgang 4–6) und Mäandern, die per A*
// um andere Kammern herum geführt werden, Rundwege um Felsinseln, Säulen und Eingänge am Kartenrand.
// Muster nach der Höhlenkunde: verzweigt (Nebenarme münden flussabwärts in einen Hauptgang), Labyrinth aus Klüften
// (zwei Kluftrichtungen, „Häuserblöcke“), große Halle mit Inseln, Lavaröhre (lange, gleichmäßig breite Röhre mit
// Zopfstücken und Lichtlöchern), Meeresgrotte (Meer dringt vom Rand ein), Versturzhöhle (eckige Kammern, viel Schutt).
import { spline, resample } from '../mb-geom.js';
import { Grid, paint, astar, gabriel, noise1, fbm, lineDist, UF } from './cave-util.js';

export const SQ = 70;

/** Kartengröße in Feldern je Größe und Muster. */
export function dims(size, pattern, P) {
  const base = { S: [31, 23], M: [42, 31], L: [56, 40] }[size] || [42, 31];
  let [c, r] = base;
  if (pattern === 'lava_tube') (c = Math.round(c * 1.15)), (r = Math.round(r * 0.88));
  c += P.int(3) - 1;
  r += P.int(3) - 1;
  return [c, r];
}

/** Ramer-Douglas-Peucker: Linienzug vereinfachen. */
function rdp(pts, tol) {
  if (pts.length < 3) return pts;
  let best = -1;
  let dmax = 0;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  for (let i = 1; i < pts.length - 1; i++) {
    const d = lineDist(pts[i][0], pts[i][1], [a, b]);
    if (d > dmax) (dmax = d), (best = i);
  }
  if (dmax <= tol) return [a, b];
  return [...rdp(pts.slice(0, best + 1), tol).slice(0, -1), ...rdp(pts.slice(best), tol)];
}

/**
 * Kammer als Pinselstriche: ein (leicht gebogener) Kern längs der Kluftrichtung, dazu Ausbuchtungen und Nischen.
 * a, b = Halbachsen (px), ang = Richtung der langen Achse.
 */
function chamberStrokes(ch, P) {
  const { x, y, a, b, ang } = ch;
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  const out = [];
  const half = Math.max(0, a - b);
  if (half > 8) {
    const bend = P.rnd(-0.3, 0.3) * b;
    const mid = [x - uy * bend, y + ux * bend];
    out.push({ k: 'brush', r: Math.round(b * P.rnd(0.86, 0.96)), pts: [[x - ux * half, y - uy * half], mid, [x + ux * half, y + uy * half]] });
  } else out.push({ k: 'brush', r: Math.round(b * 0.94), pts: [[x, y]] });
  // zweiter, versetzter Kern: aus der Ellipse wird eine Doppelkammer mit Einschnürung
  if (!ch.node && P.R() < 0.55) {
    const t = P.rnd(-0.35, 0.35) * a;
    const sgn = P.R() < 0.5 ? 1 : -1;
    const off = sgn * P.rnd(0.35, 0.6) * b;
    out.push({ k: 'brush', r: Math.round(b * P.rnd(0.55, 0.75)), pts: [[x + ux * t - uy * off, y + uy * t + ux * off]] });
  }
  // Ausbuchtungen am Rand: machen aus der Ellipse eine unregelmäßige Kammer mit flachen Nischen
  const n = 3 + P.int(ch.big ? 5 : 3);
  const a0 = P.rnd(0, 6.283);
  for (let i = 0; i < n; i++) {
    const t = a0 + (i / n) * 6.283 + P.rnd(-0.4, 0.4);
    const ex = Math.cos(t) * a;
    const ey = Math.sin(t) * b;
    const R = Math.hypot(ex, ey);
    const k = P.rnd(0.5, 0.82);
    const rr = Math.min(b, R) * P.rnd(0.3, 0.55);
    const px = x + (ux * ex - uy * ey) * k;
    const py = y + (uy * ex + ux * ey) * k;
    out.push({ k: 'brush', r: Math.round(rr), pts: [[Math.round(px), Math.round(py)]] });
  }
  for (const s of out) s.pts = s.pts.map(([px, py]) => [Math.round(px), Math.round(py)]);
  return out;
}

/** Eckige Versturzkammer: Vieleck mit 5–7 Ecken als Zeilenstriche. */
function angularStrokes(ch, P, W, H) {
  const { x, y, a, b, ang } = ch;
  const n = 5 + P.int(3);
  const poly = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * 6.283 + P.rnd(-0.3, 0.3);
    const k = P.rnd(0.78, 1.08);
    const ex = Math.cos(t) * a * k;
    const ey = Math.sin(t) * b * k;
    poly.push([x + Math.cos(ang) * ex - Math.sin(ang) * ey, y + Math.sin(ang) * ex + Math.cos(ang) * ey]);
  }
  const g = new Grid(W, H, SQ / 4);
  const { nx, ny } = g;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const px = (i + 0.5) * g.g;
      const py = (j + 0.5) * g.g;
      if (Math.abs(px - x) > a * 1.2 || Math.abs(py - y) > a * 1.2) continue;
      let inside = false;
      for (let k = 0, m = n - 1; k < n; m = k++) {
        const [xi, yi] = poly[k];
        const [xj, yj] = poly[m];
        if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) g.a[j * nx + i] = 1;
    }
  }
  const out = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; ) {
      if (!g.a[j * nx + i]) {
        i++;
        continue;
      }
      let k = i;
      while (k + 1 < nx && g.a[j * nx + k + 1]) k++;
      const yy = Math.round((j + 0.5) * g.g);
      out.push({ k: 'brush', r: 14, pts: k > i ? [[Math.round((i + 0.5) * g.g), yy], [Math.round((k + 0.5) * g.g), yy]] : [[Math.round((i + 0.5) * g.g), yy]] });
      i = k + 1;
    }
  }
  ch.poly = poly;
  return out;
}

/** Muster-Eigenschaften: Mäander, Zahl der Rundwege, Anteil Engstellen, Inseln, Kammerformen. */
const PAT = {
  branchwork: { meander: 0.9, wiggle: 2.2, loops: 0.18, squeeze: 0.14, island: 0.5, elong: [1.2, 1.9], count: 1 },
  maze: { meander: 0.25, wiggle: 0.6, loops: 0.45, squeeze: 0.12, island: 0.1, elong: [1, 1.4], count: 1 },
  great_cavern: { meander: 0.6, wiggle: 1.8, loops: 0.25, squeeze: 0.1, island: 0.3, elong: [1.1, 1.6], count: 0.75 },
  lava_tube: { meander: 0.4, wiggle: 0.8, loops: 0.15, squeeze: 0.05, island: 0.2, elong: [1.3, 2.2], count: 0.7 },
  sea_grotto: { meander: 0.8, wiggle: 2, loops: 0.2, squeeze: 0.12, island: 0.35, elong: [1.1, 1.7], count: 0.9 },
  breakdown: { meander: 0.5, wiggle: 2.6, loops: 0.22, squeeze: 0.25, island: 0.15, elong: [1, 1.5], count: 0.9 },
};

/**
 * Grundriss erzeugen: { W, H, cols, rows, flow, chambers, edges, entrances, strokes (Höhlenboden), subs (Inseln,
 * Säulen), tube (Hauptröhre der Lavaröhre), sea (Meeresseite) }.
 */
export function layout(params, P, seed) {
  const pattern = PAT[params.pattern] ? params.pattern : 'branchwork';
  const pp = PAT[pattern];
  const [cols, rows] = dims(params.size, pattern, P);
  const W = cols * SQ;
  const H = rows * SQ;
  const sz = { S: 0, M: 1, L: 2 }[params.size] ?? 1;
  const plan = { pattern, W, H, cols, rows, chambers: [], edges: [], entrances: [], strokes: [], subs: [], extra: [], seed, sz };
  // Fließrichtung (bergab): meist längs der langen Kartenachse
  const flowAng = (P.R() < 0.5 ? 0 : Math.PI) + P.rnd(-0.45, 0.45);
  plan.flow = [Math.cos(flowAng), Math.sin(flowAng)];
  // Kluftrichtungen: Gänge und Kammern folgen ihnen (gibt der Höhle eine Maserung)
  plan.joint = flowAng + P.rnd(-0.35, 0.35);
  plan.joint2 = plan.joint + Math.PI / 2 + P.rnd(-0.25, 0.25);
  const M = SQ * 2.3; // Rand ohne Höhle (außer an Eingängen)
  const ch = (x, y, d, opts = {}) => {
    const e = opts.elong ?? P.rnd(...pp.elong);
    const a = (d * SQ) / 2;
    const c = { id: plan.chambers.length, x, y, a, b: a / e, ang: opts.ang ?? (P.R() < 0.7 ? plan.joint : plan.joint2) + P.rnd(-0.3, 0.3), d, big: d >= 12, ...opts };
    plan.chambers.push(c);
    return c;
  };
  const inside = (x, y, R) => x - R > M && y - R > M && x + R < W - M && y + R < H - M;
  const free = (x, y, R, gap) => plan.chambers.every((c) => Math.hypot(c.x - x, c.y - y) > R + Math.max(c.a, c.b) * 0.92 + gap);
  const edge = (a, b, kind = 'passage', opts = {}) => {
    if (a === b || plan.edges.some((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a))) return null;
    const e = { a, b, kind, ...opts };
    plan.edges.push(e);
    return e;
  };
  const sizeD = () => {
    const q = P.R();
    return q < 0.25 ? P.rnd(5, 7) : q < 0.75 ? P.rnd(7.5, 10.5) : P.rnd(11, 14);
  };
  /**
   * Kammern über die ganze Karte verteilen: Kandidaten auf einem verwackelten Raster in zufälliger Reihenfolge, jede
   * Kammer so groß wie gewürfelt, höchstens so groß, wie die Lücke zu den Nachbarn und zum Rand es zulässt.
   */
  const scatter = (n, dFn = sizeD, gapSq = 3) => {
    const step = Math.sqrt(((W - 2 * M) * (H - 2 * M)) / Math.max(1, n * 1.5 + plan.chambers.length));
    const cand = [];
    for (let y = M + step / 2; y < H - M; y += step) for (let x = M + step / 2; x < W - M; x += step) cand.push([x + P.rnd(-0.4, 0.4) * step, y + P.rnd(-0.4, 0.4) * step, P.R()]);
    cand.sort((a, b) => a[2] - b[2]);
    for (let k = 0, i = 0; k < n && i < cand.length * 2; i++) {
      const [x0, y0] = cand[i % cand.length];
      const x = i >= cand.length ? x0 + P.rnd(-0.5, 0.5) * step : x0;
      const y = i >= cand.length ? y0 + P.rnd(-0.5, 0.5) * step : y0;
      let room = Math.min(x - M, y - M, W - M - x, H - M - y);
      for (const c of plan.chambers) room = Math.min(room, Math.hypot(c.x - x, c.y - y) - Math.max(c.a, c.b) * 0.92 - gapSq * SQ);
      if (room < SQ * 2.4) continue;
      const d = Math.min(dFn(), (2 * room) / SQ / 0.95);
      ch(x, y, Math.max(4.8, d));
      k++;
    }
  };
  const target = Math.round([6, 10, 15][sz] * pp.count + P.rnd(-0.6, 0.6));

  // --- Muster: Grundgerüst ----------------------------------------------------------------------------------------
  const [fx, fy] = plan.flow;
  const cx = W / 2;
  const cy = H / 2;
  // Ausdehnung längs und quer zur Fließrichtung
  const ext = (dx, dy) => Math.abs(dx) * W / 2 + Math.abs(dy) * H / 2;
  const L = ext(fx, fy) - M - SQ * 3;
  const Q = ext(-fy, fx) - M - SQ * 3;
  if (pattern === 'branchwork') {
    // Hauptgang mit Kammern an Knicken und Mündungen, flussabwärts die größte (Becken, See oder Siphon)
    const n = [3, 4, 5][sz];
    let prev = null;
    const side = P.R() < 0.5 ? 1 : -1;
    for (let k = 0; k < n; k++) {
      const t = -1 + (2 * (k + 0.5)) / n;
      const lat = side * (k % 2 ? 1 : -1) * Q * P.rnd(0.15, 0.5);
      const d = k === n - 1 ? P.rnd(11, 14) : P.rnd(8, 12);
      const R = (d * SQ) / 2;
      let x = cx + fx * L * t * 0.92 - fy * lat;
      let y = cy + fy * L * t * 0.92 + fx * lat;
      x = Math.max(M + R, Math.min(W - M - R, x));
      y = Math.max(M + R, Math.min(H - M - R, y));
      const c = ch(x, y, d, { trunk: true, ang: Math.atan2(fy, fx) + P.rnd(-0.4, 0.4), elong: P.rnd(1.3, 1.9), low: k === n - 1 });
      if (prev) edge(prev.id, c.id, 'trunk', { flow: true });
      prev = c;
    }
    plan.chambers[0].up = true;
    // Nebenarme: zweigen flussaufwärts schräg ab und enden in kleineren Kammern
    for (const t of plan.chambers.filter((c) => c.trunk)) {
      for (let s = 0; s < 2; s++) {
        if (P.R() < 0.3) continue;
        const sg = P.R() < 0.5 ? 1 : -1;
        const ang = Math.atan2(-fy, -fx) + sg * P.rnd(0.7, 1.35);
        const d = P.rnd(6, 11);
        const dist = Math.max(t.a, t.b) + (d * SQ) / 2 + P.rnd(3, 6) * SQ;
        const x = t.x + Math.cos(ang) * dist;
        const y = t.y + Math.sin(ang) * dist;
        const R = (d * SQ) / 2;
        if (!inside(x, y, R) || !free(x, y, R, 2.5 * SQ)) continue;
        const c = ch(x, y, d, { ang: ang + P.rnd(-0.3, 0.3) });
        edge(t.id, c.id, P.R() < pp.squeeze ? 'squeeze' : 'passage', { trib: true });
        // Seitenarm zweiter Ordnung
        if (P.R() < 0.45) {
          const a2 = ang + P.rnd(-0.8, 0.8);
          const d2 = P.rnd(5, 8.5);
          const dist2 = Math.max(c.a, c.b) + (d2 * SQ) / 2 + P.rnd(2.5, 5) * SQ;
          const x2 = c.x + Math.cos(a2) * dist2;
          const y2 = c.y + Math.sin(a2) * dist2;
          if (inside(x2, y2, (d2 * SQ) / 2) && free(x2, y2, (d2 * SQ) / 2, 2.5 * SQ)) edge(c.id, ch(x2, y2, d2).id, P.R() < pp.squeeze * 1.5 ? 'squeeze' : 'passage', { trib: true });
        }
      }
    }
  } else if (pattern === 'great_cavern') {
    // eine große Halle (Mittelpunkt etwas aus der Mitte), ringsum kleinere Kammern
    const d = [15, 19, 25][sz] * P.rnd(0.92, 1.08);
    const R = (d * SQ) / 2;
    const gx = cx + P.rnd(-0.12, 0.12) * W;
    const gy = cy + P.rnd(-0.1, 0.1) * H;
    const g = ch(Math.max(M + R, Math.min(W - M - R, gx)), Math.max(M + R / 1.4, Math.min(H - M - R / 1.4, gy)), d, { great: true, big: true, elong: P.rnd(1.25, 1.5), ang: P.rnd(-0.25, 0.25) });
    g.low = true;
  } else if (pattern === 'lava_tube') {
    // eine lange Röhre quer über die Karte, an den Seiten Ausbuchtungen und Lichtlöcher
    const n = [5, 7, 9][sz];
    const lat0 = P.rnd(-0.3, 0.3) * Q;
    const amp = Q * P.rnd(0.35, 0.6);
    const ph = P.rnd(0, 6.28);
    const wl = P.rnd(0.9, 1.4);
    const pts = [];
    for (let k = 0; k <= n * 4; k++) {
      const t = -1.25 + (2.5 * k) / (n * 4);
      const lat = lat0 + Math.sin(t * Math.PI * wl + ph) * amp;
      pts.push([cx + fx * L * t - fy * lat, cy + fy * L * t + fx * lat]);
    }
    plan.tube = { pts, r: [1.9, 2.2, 2.5][sz] * SQ * P.rnd(0.9, 1.1) };
  } else if (pattern === 'sea_grotto') {
    // Meer am Kartenrand (flussabwärts): eine große Grotte öffnet sich dorthin
    const sideAng = Math.abs(fx) > Math.abs(fy) ? (fx > 0 ? 0 : Math.PI) : fy > 0 ? Math.PI / 2 : -Math.PI / 2;
    plan.sea = { ang: sideAng, dx: Math.round(Math.cos(sideAng)), dy: Math.round(Math.sin(sideAng)) };
    const d = [13, 16, 20][sz];
    const R = (d * SQ) / 2;
    const gx = plan.sea.dx ? (plan.sea.dx > 0 ? W - M - R * 0.7 : M + R * 0.7) : cx + P.rnd(-0.2, 0.2) * W;
    const gy = plan.sea.dy ? (plan.sea.dy > 0 ? H - M - R * 0.6 : M + R * 0.6) : cy + P.rnd(-0.2, 0.2) * H;
    ch(gx, gy, d, { grotto: true, big: true, low: true, elong: 1.35, ang: plan.sea.dx ? Math.PI / 2 : 0 });
  } else if (pattern === 'maze') {
    plan.maze = true;
  }

  if (plan.sea) {
    // Grottenmund: der Boden läuft bis über den Kartenrand ins Meer
    const gr = plan.chambers.find((c) => c.grotto);
    const ex = plan.sea.dx ? (plan.sea.dx > 0 ? W + SQ * 2 : -SQ * 2) : gr.x + P.rnd(-2, 2) * SQ;
    const ey = plan.sea.dy ? (plan.sea.dy > 0 ? H + SQ * 2 : -SQ * 2) : gr.y + P.rnd(-2, 2) * SQ;
    // mehrere versetzte Tupfen statt eines geraden Schlauchs: die Grottenöffnung bekommt Buchten und Felsnasen
    for (let k = 0; k <= 5; k++) {
      const t = k / 5;
      const lat = P.rnd(-0.5, 0.5) * gr.b;
      const x = gr.x + (ex - gr.x) * t + plan.sea.dy * lat;
      const y = gr.y + (ey - gr.y) * t + plan.sea.dx * lat;
      plan.extra.push({ k: 'brush', r: Math.round(gr.b * P.rnd(0.55, 0.95)), pts: [[Math.round(x), Math.round(y)]] });
    }
  }
  // Ausgebaute Halle: Platz im Fels freihalten (der Raum selbst entsteht bei der Ausstattung)
  if ((params.set_pieces || []).includes('worked_hall')) {
    for (let t = 0; t < 400; t++) {
      const along = P.R() < 0.5;
      const wq = Math.round(P.rnd(9, 12) * (t > 200 ? 0.8 : 1));
      const hq = Math.round(P.rnd(6, 8) * (t > 200 ? 0.85 : 1));
      const w = (along ? wq : hq) * SQ;
      const h = (along ? hq : wq) * SQ;
      const x = Math.round(P.rnd(SQ * 1.6, W - SQ * 1.6 - w) / 35) * 35;
      const y = Math.round(P.rnd(SQ * 1.6, H - SQ * 1.6 - h) / 35) * 35;
      const R = Math.hypot(w, h) / 2;
      if (!free(x + w / 2, y + h / 2, R * 0.85, SQ * 2.2)) continue;
      if (plan.tube && plan.tube.pts.some(([px, py]) => Math.hypot(px - x - w / 2, py - y - h / 2) < R + plan.tube.r + SQ * 1.5)) continue;
      ch(x + w / 2, y + h / 2, (2 * R * 0.85) / SQ, { hall: true, rect: { x, y, w, h }, elong: 1, ang: 0 });
      break;
    }
  }

  // --- Weitere Kammern auffüllen ---------------------------------------------------------------------------------
  if (pattern === 'maze') mazeLayout(plan, P, ch, edge, M);
  else if (pattern === 'lava_tube') tubeLayout(plan, P, ch, edge, M, sz);
  else {
    const have = plan.chambers.length;
    scatter(Math.max(0, target - have), pattern === 'breakdown' ? () => P.rnd(9, 15) : sizeD, pattern === 'breakdown' ? 1.9 : 2.2);
    // Verbindungen: Gabriel-Graph → Spannbaum (vorhandene Kanten zuerst), dazu Rundwege
    const nodes = plan.chambers;
    const gab = gabriel(nodes);
    const uf = new UF(nodes.length);
    for (const e of plan.edges) uf.join(e.a, e.b);
    for (const e of [...gab].sort((p, q) => p[2] - q[2])) {
      if (uf.join(e[0], e[1])) edge(e[0], e[1], P.R() < pp.squeeze ? 'squeeze' : nodes[e[0]].great || nodes[e[1]].great ? 'trunk' : 'passage');
    }
    // Rundwege: unter den übrigen kurzen Kanten jene, deren Umweg im Graphen am längsten ist
    const want = Math.max(1, Math.round(nodes.length * pp.loops));
    const has = (e) => plan.edges.some((f) => (f.a === e[0] && f.b === e[1]) || (f.a === e[1] && f.b === e[0]));
    const cand = gab
      .filter((e) => !has(e))
      .filter((e) => e[2] < SQ * (pattern === 'great_cavern' ? 26 : 20))
      .map((e) => [e, graphDist(plan, e[0], e[1]) / Math.max(1, e[2] / SQ)])
      .sort((p, q) => q[1] - p[1]);
    for (const [e] of cand.slice(0, want)) edge(e[0], e[1], P.R() < pp.squeeze * 1.6 ? 'squeeze' : 'passage', { loop: true });
  }

  // Zusammenhang sichern: getrennte Teile über das nächste Kammerpaar verbinden
  for (let guard = 0; guard < 20; guard++) {
    const uf = new UF(plan.chambers.length);
    for (const e of plan.edges) if (e.b >= 0) uf.join(e.a, e.b);
    if (plan.tube) {
      // an der Röhre hängende Kammern gehören zusammen
      const t = plan.edges.filter((e) => e.b === -100).map((e) => e.a);
      for (let i = 1; i < t.length; i++) uf.join(t[0], t[i]);
      for (const c of plan.chambers) if (c.onTube && t.length) uf.join(c.id, t[0]);
      if (!t.length) {
        const on = plan.chambers.filter((c) => c.onTube);
        for (let i = 1; i < on.length; i++) uf.join(on[0].id, on[i].id);
      }
    }
    const roots = new Set(plan.chambers.map((c) => uf.find(c.id)));
    if (roots.size <= 1) break;
    let best = null;
    for (const a of plan.chambers) {
      for (const b of plan.chambers) {
        if (a.id >= b.id || uf.find(a.id) === uf.find(b.id)) continue;
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (!best || d < best[2]) best = [a.id, b.id, d];
      }
    }
    if (!best) break;
    edge(best[0], best[1], 'passage');
  }
  // Halle ohne Verbindung: an die nächste Kammer anschließen
  for (const hc of plan.chambers.filter((c) => c.hall)) {
    if (plan.edges.some((e) => e.a === hc.id || e.b === hc.id)) continue;
    const near = plan.chambers.filter((c) => c !== hc && !c.hall).sort((p, q) => Math.hypot(p.x - hc.x, p.y - hc.y) - Math.hypot(q.x - hc.x, q.y - hc.y))[0];
    if (near) edge(near.id, hc.id, 'passage');
  }
  for (const e of plan.edges) if ((plan.chambers[e.a]?.hall || plan.chambers[e.b]?.hall) && e.kind === 'squeeze') e.kind = 'passage';

  // --- Eingänge am Kartenrand ------------------------------------------------------------------------------------
  const nEnt = pattern === 'sea_grotto' ? 1 + (P.R() < 0.5 ? 1 : 0) : [1, 2, 2 + P.int(2)][sz];
  const used = [];
  const entrance = (c, want) => {
    // nächster Randpunkt in Richtung want (Winkel) von der Kammer aus
    let best = null;
    for (const [ex, ey, side] of [[c.x, 0, 'n'], [c.x, H, 's'], [0, c.y, 'w'], [W, c.y, 'e']]) {
      if (used.includes(side) && used.length < 3) continue;
      const da = Math.abs(Math.atan2(Math.sin(Math.atan2(ey - c.y, ex - c.x) - want), Math.cos(Math.atan2(ey - c.y, ex - c.x) - want)));
      const dd = Math.hypot(ex - c.x, ey - c.y);
      const score = dd / SQ + da * 8;
      if (!best || score < best.score) best = { score, side, ex, ey };
    }
    if (!best) return;
    used.push(best.side);
    const shift = P.rnd(-2, 2) * SQ;
    const ex = best.side === 'n' || best.side === 's' ? Math.max(4 * SQ, Math.min(W - 4 * SQ, best.ex + shift)) : best.ex;
    const ey = best.side === 'w' || best.side === 'e' ? Math.max(4 * SQ, Math.min(H - 4 * SQ, best.ey + shift)) : best.ey;
    const inX = best.side === 'w' ? SQ * 1.2 : best.side === 'e' ? W - SQ * 1.2 : ex;
    const inY = best.side === 'n' ? SQ * 1.2 : best.side === 's' ? H - SQ * 1.2 : ey;
    const outX = best.side === 'w' ? -SQ * 1.5 : best.side === 'e' ? W + SQ * 1.5 : ex;
    const outY = best.side === 'n' ? -SQ * 1.5 : best.side === 's' ? H + SQ * 1.5 : ey;
    const id = plan.entrances.length;
    plan.entrances.push({ id, x: inX, y: inY, ox: outX, oy: outY, side: best.side, chamber: c.id });
    plan.edges.push({ a: c.id, b: -1 - id, kind: plan.tube ? 'trunk' : c.trunk || c.great ? 'trunk' : 'passage', entrance: true });
  };
  if (pattern === 'lava_tube') {
    // die Röhre selbst läuft an beiden Enden aus der Karte
  } else {
    // erster Eingang: flussaufwärts (dort tritt auch der Bach ein); weitere an anderen Seiten
    const upC = plan.chambers.find((c) => c.up) || [...plan.chambers].filter((c) => !c.hall).sort((p, q) => (p.x * fx + p.y * fy) - (q.x * fx + q.y * fy))[0];
    if (pattern !== 'sea_grotto') entrance(upC, Math.atan2(-fy, -fx));
    for (let k = pattern === 'sea_grotto' ? 0 : 1; k < nEnt; k++) {
      const far = [...plan.chambers].filter((c) => !c.grotto && !c.hall && !c.node).sort((p, q) => {
        const dp = Math.min(p.x, W - p.x, p.y, H - p.y);
        const dq = Math.min(q.x, W - q.x, q.y, H - q.y);
        return dp - dq;
      });
      const c = far[k % Math.max(1, far.length)] || plan.chambers[0];
      entrance(c, Math.atan2(c.y - cy, c.x - cx));
    }
  }

  // --- Striche: Kammern, Gänge, Röhre ----------------------------------------------------------------------------
  for (const c of plan.chambers) c.strokes = c.hall ? [] : pattern === 'breakdown' && !c.great ? angularStrokes(c, P, W, H) : chamberStrokes(c, P);
  route(plan, P, pp, seed);
  if (plan.tube) tubeSegments(plan, P);
  return plan;
}

/**
 * Lavaröhre in Abschnitte von etwa sieben Feldern teilen: jeder Abschnitt zählt als längliche Kammer (bekommt Simse,
 * Versturz, Stricklava wie eine Kammer); die Röhrenenden am Kartenrand gelten als Eingänge.
 */
function tubeSegments(plan, P) {
  const { W, H } = plan;
  const tp = plan.tube.pts;
  const inMap = (p) => p[0] > -SQ && p[1] > -SQ && p[0] < W + SQ && p[1] < H + SQ;
  const segLen = Math.round((SQ * P.rnd(6, 8)) / 30);
  const segs = [];
  let first = tp.findIndex(inMap);
  let last = tp.length - 1;
  while (last > 0 && !inMap(tp[last])) last--;
  for (let i = first; i < last; i += segLen) {
    const j = Math.min(last, i + segLen);
    const mid = tp[Math.floor((i + j) / 2)];
    const a = Math.atan2(tp[j][1] - tp[i][1], tp[j][0] - tp[i][0]);
    const c = { id: plan.chambers.length, x: mid[0], y: mid[1], a: (Math.hypot(tp[j][0] - tp[i][0], tp[j][1] - tp[i][1]) / 2) + plan.tube.r * 0.3, b: plan.tube.r, ang: a, d: 6, tubeSeg: true, i0: i, i1: j, strokes: [] };
    plan.chambers.push(c);
    segs.push(c);
  }
  // Röhrenstriche den Abschnitten zuordnen (Striche beginnen alle zwei Punkte)
  for (const [k, st] of plan.tube.strokes.entries()) {
    const i = k * 2;
    const c = segs.find((q) => i >= q.i0 && i < q.i1) || (i < segs[0].i0 ? segs[0] : segs[segs.length - 1]);
    c.strokes.push(st);
  }
  plan.tube.strokes = [];
  for (let k = 1; k < segs.length; k++) {
    const pts = tp.slice(segs[k - 1].i0, segs[k].i1 + 1);
    plan.edges.push({ a: segs[k - 1].id, b: segs[k].id, kind: 'trunk', tubeLink: true, pts, rs: pts.map(() => plan.tube.r), strokes: [] });
  }
  const nearest = (x, y) => segs.reduce((b, c) => (Math.hypot(c.x - x, c.y - y) < Math.hypot(b.x - x, b.y - y) ? c : b), segs[0]);
  for (const e of plan.edges) if (e.b === -100) e.b = nearest(e.pts ? e.pts[e.pts.length - 1][0] : plan.chambers[e.a].x, e.pts ? e.pts[e.pts.length - 1][1] : plan.chambers[e.a].y).id;
  for (const c of plan.chambers) if (c.onTube) plan.edges.push({ a: c.id, b: nearest(c.x, c.y).id, kind: 'trunk', tubeLink: true });
  // Eingänge: wo die Röhre den Kartenrand schneidet
  for (const [pt, c] of [[tp[first], segs[0]], [tp[last], segs[segs.length - 1]]]) {
    const [x, y] = pt;
    const side = [['w', x], ['e', W - x], ['n', y], ['s', H - y]].sort((p, q) => p[1] - q[1])[0][0];
    plan.entrances.push({ id: plan.entrances.length, x: Math.max(SQ, Math.min(W - SQ, x)), y: Math.max(SQ, Math.min(H - SQ, y)), ox: x, oy: y, side, chamber: c.id });
  }
}

/** Wegabstand zweier Kammern im Graphen (Zahl der Kanten; unverbunden = 99). */
function graphDist(plan, a, b) {
  const adj = new Map();
  for (const e of plan.edges) {
    if (e.b < 0) continue;
    (adj.get(e.a) || adj.set(e.a, []).get(e.a)).push(e.b);
    (adj.get(e.b) || adj.set(e.b, []).get(e.b)).push(e.a);
  }
  const seen = new Map([[a, 0]]);
  const q = [a];
  while (q.length) {
    const v = q.shift();
    if (v === b) return seen.get(v);
    for (const w of adj.get(v) || []) if (!seen.has(w)) (seen.set(w, seen.get(v) + 1), q.push(w));
  }
  return 99;
}

/** Labyrinth aus Klüften: Gitter in zwei Kluftrichtungen, ein Teil der Kanten fehlt, Kammern an einigen Kreuzungen. */
function mazeLayout(plan, P, ch, edge, M) {
  const { W, H } = plan;
  const a1 = plan.joint;
  const a2 = a1 + Math.PI / 2 + P.rnd(-0.22, 0.22);
  const s1 = P.rnd(5.5, 7.5) * SQ;
  const s2 = P.rnd(5.5, 7.5) * SQ;
  const u = [Math.cos(a1), Math.sin(a1)];
  const v = [Math.cos(a2), Math.sin(a2)];
  const ox = W / 2 + P.rnd(-1, 1) * SQ;
  const oy = H / 2 + P.rnd(-1, 1) * SQ;
  const nodes = new Map();
  const R = Math.hypot(W, H);
  for (let i = -Math.ceil(R / s1); i <= Math.ceil(R / s1); i++) {
    for (let j = -Math.ceil(R / s2); j <= Math.ceil(R / s2); j++) {
      const x = ox + u[0] * i * s1 + v[0] * j * s2 + P.rnd(-0.7, 0.7) * SQ;
      const y = oy + u[1] * i * s1 + v[1] * j * s2 + P.rnd(-0.7, 0.7) * SQ;
      if (x < M + SQ || y < M + SQ || x > W - M - SQ || y > H - M - SQ) continue;
      if (plan.chambers.some((c) => c.hall && x > c.rect.x - SQ * 3 && y > c.rect.y - SQ * 3 && x < c.rect.x + c.rect.w + SQ * 3 && y < c.rect.y + c.rect.h + SQ * 3)) continue;
      nodes.set(`${i},${j}`, { i, j, x, y });
    }
  }
  // Knoten: kleine Aufweitungen an den Kreuzungen, einige echte Kammern
  const list = [...nodes.values()];
  // einige Kreuzungen sind echte Kammern (mindestens zwei bis vier, nicht zu nah beieinander)
  const minBig = [2, 3, 4][plan.sz] ?? 3;
  const bigAt = new Set();
  const order = list.map((n, i) => [i, P.R()]).sort((a, b) => a[1] - b[1]).map(([i]) => i);
  for (const i of order) {
    const n = list[i];
    const room = Math.min(n.x, n.y, W - n.x, H - n.y) - SQ * 1.2;
    if (room <= SQ * 4.2 || [...bigAt].some((j) => Math.hypot(list[j].x - n.x, list[j].y - n.y) < SQ * 9)) continue;
    if (bigAt.size < minBig || P.R() < 0.12) bigAt.add(i);
  }
  for (const [i, n] of list.entries()) {
    const big = bigAt.has(i);
    const room = Math.min(n.x, n.y, W - n.x, H - n.y) - SQ * 1.2;
    const c = ch(n.x, n.y, big ? Math.min(P.rnd(7, 10), (2 * room) / SQ) : P.rnd(2.6, 3.6), { ang: P.R() < 0.5 ? a1 : a2, elong: big ? P.rnd(1.1, 1.5) : P.rnd(1, 1.3), node: !big });
    n.c = c.id;
  }
  const cand = [];
  for (const n of list) {
    for (const [di, dj] of [[1, 0], [0, 1]]) {
      const m = nodes.get(`${n.i + di},${n.j + dj}`);
      if (m) cand.push([n.c, m.c, P.R()]);
    }
  }
  // zufälliger Spannbaum, dann ein Teil der übrigen Kanten (Kluftlabyrinth hat viele Schleifen)
  const uf = new UF(plan.chambers.length);
  const rest = [];
  for (const e of cand.sort((p, q) => p[2] - q[2])) (uf.join(e[0], e[1]) ? edge(e[0], e[1], P.R() < 0.12 ? 'squeeze' : 'passage', { joint: true }) : rest.push(e));
  for (const e of rest) if (P.R() < 0.32) edge(e[0], e[1], P.R() < 0.2 ? 'squeeze' : 'passage', { joint: true, loop: true });
  // Sackgassen-Stummel: Klüfte, die sich im Fels verlieren
  for (const n of list) {
    if (P.R() > 0.18) continue;
    const ang = P.R() < 0.5 ? a1 : a2;
    const sg = P.R() < 0.5 ? 1 : -1;
    const len = P.rnd(2, 3.5) * SQ;
    const x = n.x + Math.cos(ang) * len * sg;
    const y = n.y + Math.sin(ang) * len * sg;
    if (x < M || y < M || x > W - M || y > H - M) continue;
    plan.extra.push({ k: 'brush', r: Math.round(P.rnd(0.85, 1.1) * SQ), pts: [[Math.round(n.x), Math.round(n.y)], [Math.round(x), Math.round(y)]] });
  }
}

/** Lavaröhre: die Röhre ist der Hauptgang; Kammern sitzen als Ausbuchtungen und Einsturzhallen daran. */
function tubeLayout(plan, P, ch, edge, M, sz) {
  const { W, H } = plan;
  const pts = plan.tube.pts;
  const inMap = pts.filter(([x, y]) => x > M && y > M && x < W - M && y < H - M);
  // Einsturzhallen und Seitenkammern entlang der Röhre
  const n = [3, 5, 7][sz];
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5 + P.rnd(-0.25, 0.25)) / n;
    const p = inMap[Math.floor(t * (inMap.length - 1))];
    if (!p) continue;
    const i = pts.indexOf(p);
    const q = pts[Math.min(pts.length - 1, i + 1)];
    const ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
    if (P.R() < 0.55) {
      // Einsturzhalle auf der Röhre
      const d = P.rnd(9, 13);
      const c = ch(p[0], p[1], d, { ang, elong: P.rnd(1.2, 1.6), onTube: true, collapse: true });
      c.tubeI = i;
    } else {
      // Seitenkammer neben der Röhre
      const sg = P.R() < 0.5 ? 1 : -1;
      const d = P.rnd(6, 10);
      const off = plan.tube.r + (d * SQ) / 2 + P.rnd(1.5, 3.5) * SQ;
      const x = p[0] - Math.sin(ang) * off * sg;
      const y = p[1] + Math.cos(ang) * off * sg;
      const R = (d * SQ) / 2;
      if (x - R < M || y - R < M || x + R > W - M || y + R > H - M) continue;
      const c = ch(x, y, d, { ang: ang + P.rnd(-0.5, 0.5) });
      c.tubeI = i;
      c.side = true;
    }
  }
  // Zopfstück: ein zweiter Röhrenast läuft ein Stück neben der Hauptröhre und mündet wieder ein
  plan.braids = [];
  const nb = sz >= 1 ? 1 + (sz === 2 && P.R() < 0.6 ? 1 : 0) : P.R() < 0.6 ? 1 : 0;
  for (let k = 0; k < nb; k++) {
    const i0 = Math.floor(inMap.length * P.rnd(0.15, 0.55));
    const len = Math.floor(inMap.length * P.rnd(0.18, 0.28));
    const seg = inMap.slice(i0, i0 + len);
    if (seg.length < 4) continue;
    const sg = P.R() < 0.5 ? 1 : -1;
    const off = plan.tube.r * P.rnd(1.9, 2.4);
    const bp = seg.map(([x, y], j) => {
      const a = seg[Math.min(seg.length - 1, j + 1)];
      const b = seg[Math.max(0, j - 1)];
      const ang = Math.atan2(a[1] - b[1], a[0] - b[0]);
      const w = Math.sin((j / (seg.length - 1)) * Math.PI);
      return [x - Math.sin(ang) * off * sg * w, y + Math.cos(ang) * off * sg * w];
    });
    if (bp.some(([x, y]) => x < M || y < M || x > W - M || y > H - M)) continue;
    plan.braids.push({ pts: bp, r: plan.tube.r * P.rnd(0.5, 0.7) });
  }
  // Seitenkammern über kurze Gänge an die Röhre (Kante zur Röhre = b: -100)
  for (const c of plan.chambers) if (c.side) plan.edges.push({ a: c.id, b: -100, kind: P.R() < 0.2 ? 'squeeze' : 'passage', tube: true });
}

/**
 * Gänge führen: A* über ein Raster (halbes Feld) mit Kosten für Rauschen (Mäander), Nähe zu fremden Kammern und
 * Gängen (keine dünnen Felswände) und zum Kartenrand. Danach glätten, schlängeln und in Striche mit wechselnder
 * Breite zerlegen.
 */
function route(plan, P, pp, seed) {
  const { W, H } = plan;
  const gr = SQ / 2;
  const grid = new Grid(W, H, gr);
  const { nx, ny } = grid;
  const owner = new Int32Array(nx * ny).fill(-1);
  const mark = (strokes, id, grow = 0) => {
    const tmp = new Grid(W, H, gr);
    paint(tmp, strokes, grow);
    for (let p = 0; p < tmp.a.length; p++) if (tmp.a[p] && owner[p] < 0) owner[p] = id;
  };
  for (const c of plan.chambers) {
    if (c.hall) {
      const { x, y, w, h } = c.rect;
      mark([{ r: SQ * 0.5, pts: [[x, y + h / 2], [x + w, y + h / 2]] }, ...Array.from({ length: Math.ceil(h / 35) + 1 }, (_, k) => ({ r: SQ * 0.5, pts: [[x, y + k * 35], [x + w, y + k * 35]] }))], c.id);
    } else mark(c.strokes, c.id);
  }
  if (plan.tube) mark([{ r: plan.tube.r, pts: plan.tube.pts }], -100);
  for (const b of plan.braids || []) mark([{ r: b.r, pts: b.pts }], -100);
  const nz = fbm(seed + 77, SQ * 4.5, 2);
  // Abstand zur nächsten fremden Fläche: Mehrquellen-Breitensuche, die den Eigentümer mitführt
  const near = () => {
    const D = new Float32Array(nx * ny).fill(1e9);
    const O = new Int32Array(nx * ny).fill(-1);
    let q = [];
    for (let p = 0; p < owner.length; p++) if (owner[p] !== -1) (D[p] = 0), (O[p] = owner[p]), q.push(p);
    for (let d = 1; q.length && d < 8; d++) {
      const nq = [];
      for (const p of q) {
        const i = p % nx;
        const j = (p - i) / nx;
        for (const r of [i > 0 ? p - 1 : -1, i < nx - 1 ? p + 1 : -1, j > 0 ? p - nx : -1, j < ny - 1 ? p + nx : -1]) {
          if (r >= 0 && D[r] > d) (D[r] = d), (O[r] = O[p]), nq.push(r);
        }
      }
      q = nq;
    }
    return { D, O };
  };
  const tubeId = -100;
  const order = [...plan.edges].sort((e, f) => (e.kind === 'trunk' ? 0 : 1) - (f.kind === 'trunk' ? 0 : 1) || (e.loop ? 1 : 0) - (f.loop ? 1 : 0));
  for (const e of order) {
    // zur Halle wird immer hin geführt (bis vor ihr Tor)
    if (plan.chambers[e.a]?.hall && e.b >= 0) [e.a, e.b] = [e.b, e.a];
    const A = plan.chambers[e.a];
    const ent = e.b < 0 && e.b !== tubeId ? plan.entrances[-1 - e.b] : null;
    const B = e.b >= 0 ? plan.chambers[e.b] : null;
    let tx;
    let ty;
    if (B?.hall) {
      // Tor in der Hallenwand, die zur Kammer zeigt (nicht an den Ecken)
      const { x, y, w, h } = B.rect;
      const ax = Math.max(x + SQ * 1.5, Math.min(x + w - SQ * 1.5, A.x));
      const ay = Math.max(y + SQ * 1.5, Math.min(y + h - SQ * 1.5, A.y));
      const cand = [[ax, y, 0, -1], [ax, y + h, 0, 1], [x, ay, -1, 0], [x + w, ay, 1, 0]].sort((p, q) => Math.hypot(p[0] - A.x, p[1] - A.y) - Math.hypot(q[0] - A.x, q[1] - A.y));
      const [dx, dy, ox, oy] = cand[0];
      e.door = { x: Math.round(dx / 35) * 35, y: Math.round(dy / 35) * 35, a: ox ? Math.PI / 2 : 0 };
      tx = e.door.x + ox * SQ * 0.9;
      ty = e.door.y + oy * SQ * 0.9;
      // der Gang endet bündig an der Hallenwand (sonst fiele Höhlenschatten auf den Hallenboden)
      e.doorOut = [e.door.x + ox * SQ * 0.95, e.door.y + oy * SQ * 0.95];
    } else if (B) (tx = B.x), (ty = B.y);
    else if (ent) (tx = ent.x), (ty = ent.y);
    else {
      // zur Röhre: nächster Röhrenpunkt
      let best = null;
      for (const [x, y] of plan.tube.pts) {
        const d = Math.hypot(x - A.x, y - A.y);
        if (!best || d < best[2]) best = [x, y, d];
      }
      [tx, ty] = best;
    }
    const { D, O } = near();
    const own = new Set([e.a, e.b]);
    const cost = new Float32Array(nx * ny);
    for (let p = 0; p < cost.length; p++) {
      const x = grid.cx(p);
      const y = grid.cy(p);
      const bd = Math.min(x, y, W - x, H - y);
      const nearEnt = ent && Math.hypot(x - ent.x, y - ent.y) < SQ * 3.5;
      let c = 1 + Math.max(0, nz(x, y) + 0.3) * pp.wiggle;
      if (!nearEnt) {
        if (bd < SQ * 2.1) c = Infinity;
        else if (bd < SQ * 3.2) c += 25;
      }
      if (c !== Infinity && owner[p] !== -1 && !own.has(owner[p])) c += owner[p] >= 1000 ? 6 : 30;
      else if (c !== Infinity && D[p] < 5 && O[p] !== -1 && !own.has(O[p])) c += (5 - D[p]) * (O[p] >= 1000 ? 2.2 : 4);
      cost[p] = c;
    }
    const s = grid.idx(A.x, A.y);
    const t = grid.idx(Math.max(1, Math.min(W - 1, tx)), Math.max(1, Math.min(H - 1, ty)));
    cost[s] = cost[t] = 1;
    const path = astar(cost, nx, ny, s, t, 1);
    if (!path) continue;
    let pts = rdp(path.map((p) => [grid.cx(p), grid.cy(p)]), gr * 0.9);
    if (ent) pts.push([ent.ox, ent.oy]);
    if (e.doorOut) pts.push(e.doorOut);
    pts = resample(spline(pts, 8), 26);
    // Mäander: seitliches Schlängeln, an den Enden auslaufend
    const len = pts.length;
    const m1 = noise1(seed + plan.edges.indexOf(e) * 13 + 5, 5);
    const amp = SQ * pp.meander * (e.kind === 'trunk' ? 0.9 : e.kind === 'squeeze' ? 0.35 : 0.65);
    pts = pts.map((p, i) => {
      const a = pts[Math.min(len - 1, i + 1)];
      const b = pts[Math.max(0, i - 1)];
      const ang = Math.atan2(a[1] - b[1], a[0] - b[0]);
      const taper = Math.min(1, i / 6, (len - 1 - i) / 6);
      const off = (m1(i) - 0.5) * 2 * amp * Math.max(0, taper);
      return [p[0] - Math.sin(ang) * off, p[1] + Math.cos(ang) * off];
    });
    pts = resample(pts, 30);
    // nicht an den Kartenrand schlängeln (außer am Eingang)
    pts = pts.map(([x, y]) => {
      if (ent && Math.hypot(x - ent.x, y - ent.y) < SQ * 4) return [x, y];
      const m = SQ * 2.3;
      return [Math.max(m, Math.min(W - m, x)), Math.max(m, Math.min(H - m, y))];
    });
    e.pts = pts;
    const n = pts.length;
    // Breite: Hauptgang 4–6 Felder, Gang 2–3, Engstelle 1 (nur auf einem kurzen Stück) – ±25 % längs des Gangs
    const base = e.kind === 'trunk' ? P.rnd(1.6, 2.3) * SQ : P.rnd(1.05, 1.45) * SQ;
    const wv = noise1(seed + plan.edges.indexOf(e) * 7 + 3, 4.5);
    const sq0 = e.kind === 'squeeze' ? P.rnd(0.3, 0.7) : -1;
    e.rs = pts.map((_, i) => {
      const t = i / Math.max(1, n - 1);
      let r = base * (0.78 + 0.44 * wv(i));
      if (sq0 >= 0 && Math.abs(t - sq0) < 0.12) r = SQ * 0.62;
      return Math.max(SQ * 0.6, r);
    });
    if (ent) e.rs = e.rs.map((r) => Math.max(r, SQ * 0.9));
    if (e.door) e.rs = e.rs.map((r, i) => (i > n - 6 ? SQ * 1.05 : r));
    e.strokes = [];
    for (let i = 0; i < n - 1; i += 2) {
      const seg = pts.slice(i, Math.min(n, i + 3));
      const r = seg.reduce((s, _, k) => s + e.rs[i + k], 0) / seg.length;
      e.strokes.push({ k: 'brush', r: Math.round(r), pts: seg.map(([x, y]) => [Math.round(x), Math.round(y)]) });
    }
    mark(e.strokes, 1000 + plan.edges.indexOf(e));
  }
  // Röhre und Zopfstücke als Striche mit leicht wechselnder Breite
  if (plan.tube) {
    const tp = resample(spline(plan.tube.pts, 6), 30);
    plan.tube.pts = tp;
    const wv = noise1(seed + 9, 9);
    plan.tube.strokes = [];
    for (let i = 0; i < tp.length - 1; i += 2) {
      const seg = tp.slice(i, Math.min(tp.length, i + 3));
      plan.tube.strokes.push({ k: 'brush', r: Math.round(plan.tube.r * (0.85 + 0.3 * wv(i))), pts: seg.map(([x, y]) => [Math.round(x), Math.round(y)]) });
    }
    for (const b of plan.braids || []) {
      const bp = resample(spline(b.pts, 6), 30);
      b.strokes = [];
      for (let i = 0; i < bp.length - 1; i += 2) {
        const seg = bp.slice(i, Math.min(bp.length, i + 3));
        b.strokes.push({ k: 'brush', r: Math.round(b.r * (0.85 + 0.3 * wv(i + 40))), pts: seg.map(([x, y]) => [Math.round(x), Math.round(y)]) });
      }
    }
  }
}

/** Alle Bodenstriche des Grundrisses (ohne Inseln). */
export function floorStrokes(plan) {
  const out = [];
  if (plan.tube) out.push(...plan.tube.strokes);
  for (const b of plan.braids || []) out.push(...b.strokes);
  for (const c of plan.chambers) out.push(...c.strokes);
  for (const e of plan.edges) out.push(...(e.strokes || []));
  out.push(...plan.extra);
  return out;
}
