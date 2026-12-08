// Regionalkarte: Wasser als Vektorlinien – Flüsse aus dem Abflussnetz (nur Zusammenflüsse, Breite wächst mit der
// Wurzel des Einzugsgebiets, Mäander nur im Flachen, spitze Mündungswinkel), Küsten als Höhenlinie des Rasters mit
// fraktalem Saum (rau an hoher Küste, glatt an flacher) und Seen als eigene Vielecke.
import { marchingSquares, simplify, polyArea, hashStr } from '../mb-geom.js';
import { clamp, sstep, nearOnLine, fbm, dist } from './region-util.js';

/** Chaikin für Punkte mit Zusatzwerten ([x, y, …]); Endpunkte bleiben. */
function chaikinN(pts, iter = 2) {
  let p = pts;
  for (let k = 0; k < iter; k++) {
    const q = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i];
      const b = p[i + 1];
      q.push(a.map((v, j) => v * 0.75 + b[j] * 0.25), a.map((v, j) => v * 0.25 + b[j] * 0.75));
    }
    q.push(p[p.length - 1]);
    p = q;
  }
  return p;
}
/** Gleichmäßig neu abtasten (Zusatzwerte linear mitgeführt). */
function resampleN(pts, step) {
  const out = [pts[0]];
  let carry = step;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-9) continue;
    let t = carry;
    for (; t < L; t += step) out.push(a.map((v, j) => v + ((b[j] - v) * t) / L));
    carry = t - L;
  }
  const last = pts[pts.length - 1];
  if (dist(out[out.length - 1], last) > step * 0.3) out.push(last);
  else out[out.length - 1] = last;
  return out;
}

/**
 * Flüsse aus dem Rastermodell. Liefert [{ pts: [[x, y, r] …] von der Quelle zur Mündung, parent (Index oder −1),
 * mouth: 'sea'|'lake'|'edge'|'river', A (Einzugsgebiet an der Mündung), cells, lakeIn (See-Id, aus dem er kommt) }].
 */
export function traceRivers(L, P, opt = {}) {
  const { gw, gh, n, G, A, rec, sea, lake, ndon, don, X, Y, h, slope } = L;
  // Gezeichnet werden Flüsse ab einem Mindesteinzugsgebiet (Kartenbreite / 15, zum Quadrat)
  let Ad = opt.Ad ?? (gw / 15) ** 2 * 0.9;
  const isLand = (c) => !sea[c] && lake[c] < 0;
  let Amax = 0;
  for (let c = 0; c < n; c++) if (isLand(c) && A[c] > Amax) Amax = A[c];
  // nicht zu viele und nicht zu wenige Flusszellen
  for (let k = 0; k < 6; k++) {
    let cnt = 0;
    for (let c = 0; c < n; c++) if (isLand(c) && A[c] >= Ad) cnt++;
    const share = cnt / n;
    if (share > 0.035) Ad *= 1.5;
    else if (share < 0.012 && Ad > 40) Ad /= 1.4;
    else break;
  }
  const drawn = (c) => isLand(c) && A[c] >= Ad;
  const rOf = (a) => clamp(0.75 + 5.9 * Math.sqrt(a / Math.max(Amax, 1)), 0.75, 6.8);
  // Zufällige, aber je Zelle feste Verschiebung: Linien laufen nicht durch Zellmitten (kein Raster sichtbar)
  const jit = (c) => {
    const s = hashStr(`rv${c}`);
    return [(((s & 1023) / 1023) - 0.5) * G * 0.62, ((((s >> 10) & 1023) / 1023) - 0.5) * G * 0.62];
  };
  const pos = (c) => {
    const i = c % gw;
    const j = (c - i) / gw;
    const d = jit(c);
    return [X(i) + d[0], Y(j) + d[1]];
  };
  const mouths = [];
  for (let c = 0; c < n; c++) {
    if (!drawn(c)) continue;
    const r = rec[c];
    if (r === c) mouths.push([c, 'edge']);
    else if (sea[r]) mouths.push([c, 'sea']);
    else if (lake[r] >= 0) mouths.push([c, 'lake']);
  }
  mouths.sort((a, b) => A[b[0]] - A[a[0]] || a[0] - b[0]);
  const rivers = [];
  const todo = mouths.map(([c, kind]) => ({ c, kind, parent: -1, at: -1 }));
  while (todo.length) {
    const t = todo.shift();
    const cells = [];
    let c = t.c;
    let lakeIn = -1;
    for (let guard = 0; guard < n; guard++) {
      cells.push(c);
      let best = -1;
      for (let k = ndon[c]; k < ndon[c + 1]; k++) {
        const d = don[k];
        if (sea[d]) continue;
        if ((drawn(d) || (lake[d] >= 0 && A[d] >= Ad)) && (best < 0 || A[d] > A[best])) best = d;
      }
      for (let k = ndon[c]; k < ndon[c + 1]; k++) {
        const d = don[k];
        if (d !== best && drawn(d)) todo.push({ c: d, kind: 'river', parent: rivers.length, at: c });
      }
      if (best < 0) break;
      if (lake[best] >= 0) {
        lakeIn = lake[best];
        cells.push(best);
        break;
      }
      c = best;
    }
    cells.reverse();
    // Punkte: Quelle … Mündung; dazu die Mündungszelle im Meer/See bzw. die Anschlussstelle am Hauptfluss
    const raw = cells.map((q, k) => {
      const p = lake[q] >= 0 ? [X(q % gw), Y(Math.floor(q / gw))] : pos(q);
      return [p[0], p[1], rOf(A[q]), slope[q]];
    });
    const last = cells[cells.length - 1];
    const tail = t.kind === 'river' ? t.at : t.kind === 'edge' ? -2 : rec[last];
    if (tail >= 0) {
      const p = t.kind === 'river' ? pos(tail) : [X(tail % gw), Y(Math.floor(tail / gw))];
      raw.push([p[0], p[1], rOf(A[last]), 0]);
    } else if (tail === -2) {
      // am Kartenrand: über den Rand hinaus verlängern
      const i = last % gw;
      const j = (last - i) / gw;
      const out = i === 0 ? [-1, 0] : i === gw - 1 ? [1, 0] : j === 0 ? [0, -1] : [0, 1];
      const p = raw[raw.length - 1];
      raw.push([p[0] + out[0] * G * 2.5, p[1] + out[1] * G * 2.5, p[2], 0]);
    }
    if (raw.length < 2) continue;
    rivers.push({ raw, parent: t.parent, mouth: t.kind, A: A[last], cells, lakeIn, src: cells[0] });
  }
  // Glätten, Mäander, spitze Einmündung
  const mean = fbm(P.int(1e9), 2);
  for (const rv of rivers) {
    let pts = chaikinN(rv.raw, 2);
    pts = resampleN(pts, 6);
    // Mäander: Ausschlag mit der Breite, nur wo es flach ist; an den Enden null
    const Ltot = pts.length * 6;
    const ph = P.rnd(0, 100);
    let s = 0;
    const out = pts.map((p, k) => {
      if (k) s += dist(p, pts[k - 1]);
      const a = pts[Math.max(0, k - 1)];
      const b = pts[Math.min(pts.length - 1, k + 1)];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const l = Math.hypot(dx, dy) || 1;
      const flat = 1 - sstep(0.006, 0.03, p[3]);
      const amp = Math.min(G * 0.34, 1.5 * p[2] + 2.2) * flat * sstep(0, 40, s) * sstep(0, 40, Ltot - s);
      const lam = clamp(26 * p[2], 70, 220);
      const w = Math.sin((s / lam) * 6.283 + ph) * 0.65 + mean(s / (lam * 2.3), ph) * 0.7;
      return [p[0] + (-dy / l) * amp * w, p[1] + (dx / l) * amp * w, p[2]];
    });
    rv.pts = chaikinN(out, 1);
  }
  // Nebenflüsse treffen den Hauptfluss in Fließrichtung (spitzer Winkel), genau auf seiner Linie
  for (const rv of rivers) {
    if (rv.parent < 0) continue;
    const par = rivers[rv.parent].pts;
    const end = rv.pts[rv.pts.length - 1];
    const q = nearOnLine(par, end);
    // ein Stück stromab auf dem Hauptfluss
    let k = q.i + 1;
    let acc = 0;
    const want = G * 0.9;
    while (k < par.length - 1 && acc < want) {
      acc += dist(par[k], par[k + 1]);
      k++;
    }
    const J = par[Math.min(k, par.length - 1)];
    // die letzten Punkte des Nebenflusses sanft auf J biegen
    const m = rv.pts.length;
    const span = Math.min(m - 1, 8);
    for (let i = 1; i <= span; i++) {
      const p = rv.pts[m - 1 - span + i];
      const t = sstep(0, 1, i / span);
      p[0] += (J[0] - end[0]) * t;
      p[1] += (J[1] - end[1]) * t;
    }
    rv.pts[m - 1] = [J[0], J[1], rv.pts[m - 1][2]];
  }
  return { rivers, Ad, Amax };
}

/** Fluss als Pinselstriche gleicher Breite (Breite steigt stromab in Stufen). */
export function riverStrokes(rv) {
  const out = [];
  let run = [];
  let r0 = null;
  const q = (r) => Math.max(0.8, Math.round(r * 2) / 2);
  for (const p of rv.pts) {
    const r = q(p[2]);
    if (r0 !== null && r !== r0 && run.length > 1) {
      out.push({ k: 'brush', r: r0, pts: run.map((a) => [Math.round(a[0] * 10) / 10, Math.round(a[1] * 10) / 10]) });
      run = [run[run.length - 1]];
    }
    r0 = r;
    run.push(p);
  }
  if (run.length > 1) out.push({ k: 'brush', r: r0, pts: run.map((a) => [Math.round(a[0] * 10) / 10, Math.round(a[1] * 10) / 10]) });
  return out;
}

/**
 * Küste und Seen als Vielecke. sea: Meer-Maske des Rasters, h: Höhen. Liefert { seas, islands, lakes } – jeweils
 * Listen von Punktlisten in Kartenpixeln. seas sind Meeresflächen, islands die Inseln darin (zum Ausschneiden).
 */
export function waterPolys(L, P) {
  const { gw, gh, G, sea, h, lake, lakes } = L;
  const pw = gw + 4;
  const ph = gh + 4;
  const F = new Float32Array(pw * ph);
  for (let j = 0; j < ph; j++) {
    for (let i = 0; i < pw; i++) {
      if (i === 0 || j === 0 || i === pw - 1 || j === ph - 1) continue;
      const ci = clamp(i - 2, 0, gw - 1);
      const cj = clamp(j - 2, 0, gh - 1);
      const c = cj * gw + ci;
      F[j * pw + i] = sea[c] ? 0.5 + clamp(-h[c] * 6, 0.02, 0.5) : 0.5 - clamp((h[c] - 0.005) * 6, 0.02, 0.5);
    }
  }
  const toPx = (p) => [(p[0] - 2 + 0.5) * G, (p[1] - 2 + 0.5) * G];
  const rough = fbm(P.int(1e9), 4);
  const hAt = (x, y) => h[clamp(Math.floor(y / G), 0, gh - 1) * gw + clamp(Math.floor(x / G), 0, gw - 1)];
  // Saum: an hoher Küste rau (Kaps, Buchten), an flacher glatt
  const fray = (pts, amp0, closed = true) => {
    let p = chaikinClosed(pts, 2);
    p = resampleClosed(p, 6);
    const nn = p.length;
    const ph0 = P.rnd(0, 200);
    let s = 0;
    const out = p.map((q, k) => {
      if (k) s += dist(q, p[k - 1]);
      const a = p[(k - 1 + nn) % nn];
      const b = p[(k + 1) % nn];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const l = Math.hypot(dx, dy) || 1;
      let hl = 0;
      for (const [ox, oy] of [[G, 0], [-G, 0], [0, G], [0, -G]]) hl = Math.max(hl, hAt(q[0] + ox * 1.5, q[1] + oy * 1.5));
      const amp = amp0 * (0.35 + 1.4 * sstep(0.08, 0.5, hl));
      const v = rough(s / 140 + ph0, 0.5) * 0.65 + rough(s / 38 + ph0, 3.7) * 0.35;
      return [q[0] + (-dy / l) * amp * v, q[1] + (dx / l) * amp * v];
    });
    return simplify(chaikinClosed(out, 1), 0.7).map((q) => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]);
  };
  const seas = [];
  const islands = [];
  if (sea.some((v) => v)) {
    for (const raw of marchingSquares(F, pw, ph, 0.5)) {
      if (raw.length < 4) continue;
      const pts = raw.map(toPx);
      const area = Math.abs(polyArea(pts));
      if (area < G * G * 3) continue;
      // innen Meer (Außenrand eines Meeres) oder innen Land (Insel)? Abstimmung an mehreren Stellen
      const sgn = Math.sign(polyArea(raw));
      let vote = 0;
      for (let k = 0; k < raw.length; k += Math.max(1, Math.floor(raw.length / 16))) {
        const a = raw[k];
        const b = raw[(k + 1) % raw.length];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const l = Math.hypot(dx, dy) || 1;
        // rechte Seite bei Umlauf im Uhrzeigersinn (positive Fläche) ist innen
        const ix = clamp((a[0] + b[0]) / 2 - (dy / l) * 0.5 * sgn, 0, pw - 1.001);
        const iy = clamp((a[1] + b[1]) / 2 + (dx / l) * 0.5 * sgn, 0, ph - 1.001);
        const x0 = Math.floor(ix);
        const y0 = Math.floor(iy);
        const fx = ix - x0;
        const fy = iy - y0;
        const f00 = F[y0 * pw + x0];
        const f10 = F[y0 * pw + x0 + 1];
        const f01 = F[(y0 + 1) * pw + x0];
        const f11 = F[(y0 + 1) * pw + x0 + 1];
        const fi = f00 * (1 - fx) * (1 - fy) + f10 * fx * (1 - fy) + f01 * (1 - fx) * fy + f11 * fx * fy;
        vote += fi >= 0.5 ? 1 : -1;
      }
      const poly = fray(pts, 7.5);
      if (poly.length < 4) continue;
      (vote >= 0 ? seas : islands).push(poly);
    }
  }
  const lakePolys = [];
  for (const lk of lakes) {
    const Fl = new Float32Array(pw * ph);
    for (const c of lk.cells) {
      const i = c % gw;
      const j = (c - i) / gw;
      Fl[(j + 2) * pw + i + 2] = 1;
    }
    // leicht weichzeichnen: rundere Ufer
    const Fb = new Float32Array(Fl);
    for (let j = 1; j < ph - 1; j++) for (let i = 1; i < pw - 1; i++) Fb[j * pw + i] = (Fl[j * pw + i] * 4 + Fl[j * pw + i - 1] + Fl[j * pw + i + 1] + Fl[(j - 1) * pw + i] + Fl[(j + 1) * pw + i]) / 8;
    const loops = marchingSquares(Fb, pw, ph, 0.45).sort((a, b) => Math.abs(polyArea(b)) - Math.abs(polyArea(a)));
    if (!loops.length) continue;
    const poly = fray(loops[0].map(toPx), 4);
    if (poly.length >= 4) {
      lk.poly = poly;
      lakePolys.push(poly);
    }
  }
  return { seas, islands, lakes: lakePolys };
}

function chaikinClosed(pts, iter) {
  let p = pts;
  for (let k = 0; k < iter; k++) {
    const q = [];
    for (let i = 0; i < p.length; i++) {
      const a = p[i];
      const b = p[(i + 1) % p.length];
      q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    p = q;
  }
  return p;
}
function resampleClosed(pts, step) {
  const src = [...pts, pts[0]];
  const out = [];
  let carry = 0;
  for (let i = 0; i < src.length - 1; i++) {
    const [x0, y0] = src[i];
    const [x1, y1] = src[i + 1];
    const L = Math.hypot(x1 - x0, y1 - y0);
    if (L < 1e-9) continue;
    let t = carry;
    for (; t < L; t += step) out.push([x0 + ((x1 - x0) * t) / L, y0 + ((y1 - y0) * t) / L]);
    carry = t - L;
  }
  return out.length >= 3 ? out : pts;
}
