// Kartenbauer, Generator „town“: die Dachebene (scene.uppers[0], Regelwerk Abschnitt 3.8). Jedes Haus erscheint dort:
// begehbare Häuser mit ihrem Obergeschoss (Ausstieg aufs Nachbardach), alle anderen als begehbare Dächer (open: true –
// sie sperren nur im Erdgeschoss). Schornsteine sperren und geben Deckung. Gassen und Höfe liegen tiefer und werden
// abgedunkelt. Lücken nach Straßenklasse: Durchgänge und schmale Gassen springt man, über breitere Gassen liegen
// Bretter, über die Hauptstraße spannt sich eine Wäscheleine; Leitern, Gerüste, Mauertreppen und Schuppen kommen hier
// an. Auf Wunsch der Wehrgang auf der Stadtmauer.
import { C, S_MAIN } from './town-grid.js';
import { addRoom, obbHit } from './building-core.js';
import { shadeV, shadeDims } from './town-dims.js';
import { inConvex, rotToward, DEG, polyDist, bboxOf } from './town-geom.js';
import { roofPoly } from './town-walk.js';

/** Dachebene aufbauen (G.up hat schon die Obergeschosse der begehbaren Häuser). */
export function roofLayer(G) {
  const { K } = G;
  const up = G.up;
  // Wehrgang auf der Stadtmauer
  if (G.cityWall) G.wallWalk = addRoom(up, K.o.uid, 0, 0.5, G.cols, 1, 'stone', { open: true, name: 'wallwalk' });
  // Dächer und Schornsteine aus dem Erdgeschoss, hier begehbar
  for (const o of G.ground.objects) {
    if (o.t !== 'townRoof' && o.t !== 'chimney') continue;
    const c = { ...o, id: K.o.uid() };
    if (o.t === 'townRoof') c.open = true;
    up.objects.push(c);
  }
  // Wege aufs Dach kommen hier an (dasselbe Stück an derselben Stelle) – nur, was unten noch steht
  for (const w of G.upAt) if (!w.inside && w.obj.t !== 'townRoof' && G.ground.objects.includes(w.obj)) up.objects.push({ ...w.obj, id: K.o.uid() });
  bridges(G);
  ensureRoute(G);
  shade(G);
}

/**
 * Brett von einem Dach (Vieleck, Felder) zu einem Obergeschoss (Raum, px) quer zu dessen Wand, dort eine Tür (wie der
 * Ausstieg aufs Dach). Nur in einer Zeile bzw. Spalte, in der das Feld hinter der Tür frei ist und keine andere Öffnung
 * sitzt. Liefert das Brett oder null.
 */
function plankToRoom(G, poly, r) {
  const { K } = G;
  const up = G.up;
  const rx0 = r.x / C;
  const ry0 = r.y / C;
  const rx1 = (r.x + r.w) / C;
  const ry1 = (r.y + r.h) / C;
  const bb = bboxOf(poly);
  // Seite des Raums zum Dach: die mit dem kleinsten Abstand
  const sides = [
    { s: 3, gap: rx0 - bb[2], vert: true, wall: rx0, dir: 1 },
    { s: 1, gap: bb[0] - rx1, vert: true, wall: rx1, dir: -1 },
    { s: 0, gap: ry0 - bb[3], vert: false, wall: ry0, dir: 1 },
    { s: 2, gap: bb[1] - ry1, vert: false, wall: ry1, dir: -1 },
  ].filter((q) => q.gap > -0.5).sort((a, b) => a.gap - b.gap);
  for (const sd of sides.slice(0, 2)) {
    const [lo, hi] = sd.vert ? [Math.max(ry0, bb[1]), Math.min(ry1, bb[3])] : [Math.max(rx0, bb[0]), Math.min(rx1, bb[2])];
    for (let k = Math.floor(lo); k + 1 <= Math.ceil(hi); k++) {
      const c = k + 0.5;
      if (c < lo + 0.3 || c > hi - 0.3) continue;
      // Dachkante auf dieser Linie (vom Raum aus gesehen die nächste)
      let edge = null;
      for (let t = 0; t <= 6.5; t += 0.05) {
        const p = sd.wall - sd.dir * t;
        const [x, y] = sd.vert ? [p, c] : [c, p];
        if (inConvex(poly, x, y, 0.06)) {
          edge = p;
          break;
        }
      }
      if (edge == null) continue;
      // Ende im Raum 0,3 Felder hinter der Wand, auf dem Dach 0,3 Felder hinter der Kante
      const eRoom = sd.wall + sd.dir * 0.3;
      const eRoof = edge - sd.dir * 0.3;
      const len = Math.ceil(Math.abs(eRoom - eRoof) + 0.45);
      if (len > 8) continue;
      const mid = (eRoom + eRoof) / 2;
      const half = len / 2 - 15 / C;
      const endRoof = mid - sd.dir * half;
      const [rxp, ryp] = sd.vert ? [endRoof, c] : [c, endRoof];
      if (!inConvex(poly, rxp, ryp, 0.06)) continue;
      // Feld hinter der Tür frei, keine Öffnung daneben
      const [ci, cj] = sd.vert ? [sd.dir > 0 ? rx0 : rx1 - 1, k] : [k, sd.dir > 0 ? ry0 : ry1 - 1];
      const cell = { x: ci * C + C / 2, y: cj * C + C / 2, hw: C / 2 - 8, hh: C / 2 - 8, rot: 0 };
      // Treppe, Kamin und andere feste Einbauten bleiben; ein Möbelstück davor wird weggeräumt
      if (up.fp.some((f) => f.obj && (f.anchor || ['stairsWood', 'ladder'].includes(f.obj.t)) && cornersOfFree(f, cell))) continue;
      const [dx, dy] = sd.vert ? [sd.wall * C, c * C] : [c * C, sd.wall * C];
      // ein Fenster an der Stelle wird zur Tür; andere Öffnungen bleiben, wie sie sind
      const near = up.openings.filter((q) => Math.hypot(q.x - dx, q.y - dy) < 80);
      if (near.some((q) => q.k !== 'window')) continue;
      for (const q of near) up.openings.splice(up.openings.indexOf(q), 1);
      for (const f of up.fp.slice()) if (f.solid && up.objects.includes(f.obj) && cornersOfFree(f, cell)) K.remove(up, f.obj);
      const door = { id: K.o.uid(), k: 'door', x: Math.round(dx), y: Math.round(dy), a: sd.vert ? 1.571 : 0, w: 70 };
      up.openings.push(door);
      K.reserve(up, ci, cj);
      const o = { id: K.o.uid(), t: 'plank', x: Math.round((sd.vert ? mid : c) * C), y: Math.round((sd.vert ? c : mid) * C), v: len - 2, s: 1 };
      // Brett längs der Bildhöhe: waagrecht gedreht um 90°
      if (sd.vert) o.rot = 90;
      up.objects.push(o);
      G.planks.push({ obj: o, route: true, door });
      return o;
    }
  }
  return null;
}
/** Rechteck (vier Ecken, Felder) um m nach innen verkleinert. */
function inset(poly, m) {
  if (!m) return poly;
  const [p0, p1, , p3] = poly;
  const lu = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  const lv = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]);
  if (lu <= 2 * m + 0.1 || lv <= 2 * m + 0.1) return poly;
  const u = [(p1[0] - p0[0]) / lu, (p1[1] - p0[1]) / lu];
  const v = [(p3[0] - p0[0]) / lv, (p3[1] - p0[1]) / lv];
  const at = (a, b) => [p0[0] + u[0] * a + v[0] * b, p0[1] + u[1] * a + v[1] * b];
  return [at(m, m), at(lu - m, m), at(lu - m, lv - m), at(m, lv - m)];
}

/** Überlappen sich Gegenstand und Feld? */
const cornersOfFree = (f, cell) => Math.abs(f.x - cell.x) < f.hw + f.hh + cell.hw && Math.abs(f.y - cell.y) < f.hw + f.hh + cell.hh && obbHit(f, cell);

/**
 * Nächstgelegene Punkte zweier konvexer Vielecke (Felder): [pa, pb, d]. Stehen sich zwei Kanten parallel gegenüber,
 * die Mitte des gemeinsamen Stücks (nicht eine Ecke).
 */
function closest(A, B) {
  const onSeg = (p, a, b) => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return [a[0] + dx * t, a[1] + dy * t];
  };
  const all = [];
  for (const [P, Q, flip] of [[A, B, false], [B, A, true]]) {
    for (const p of P) {
      for (let k = 0; k < Q.length; k++) {
        const q = onSeg(p, Q[k], Q[(k + 1) % Q.length]);
        all.push(flip ? [q, p, Math.hypot(q[0] - p[0], q[1] - p[1])] : [p, q, Math.hypot(q[0] - p[0], q[1] - p[1])]);
      }
    }
  }
  const d = Math.min(...all.map((c) => c[2]));
  const near = all.filter((c) => c[2] < d + 0.05);
  const avg = (k) => [near.reduce((s, c) => s + c[k][0], 0) / near.length, near.reduce((s, c) => s + c[k][1], 0) / near.length];
  return [avg(0), avg(1), d];
}

/**
 * Dachroute quer über die Karte (M, L, nicht im Dorf): ist der Westrand über Dächer, Sprünge (bis zwei Felder),
 * Bretter und Obergeschosse nicht mit dem Ostrand verbunden, kommen Bretter über die kürzesten Lücken dazu (bis sechs
 * Felder) – je eines, bis der Weg durchgeht.
 */
function ensureRoute(G) {
  const { K, params } = G;
  if (params.size === 'S' || params.quarter === 'village_green') return;
  const up = G.up;
  const nodes = up.objects.filter((o) => o.t === 'townRoof').map((o) => ({ roof: true, poly: roofPoly(o).map(([x, y]) => [x / C, y / C]) }));
  const upRooms = up.rooms.filter((r) => !r.open);
  for (const r of upRooms) nodes.push({ roof: false, poly: [[r.x / C, r.y / C], [(r.x + r.w) / C, r.y / C], [(r.x + r.w) / C, (r.y + r.h) / C], [r.x / C, (r.y + r.h) / C]] });
  const n = nodes.length;
  const adj = Array.from({ length: n }, () => new Set());
  const gapOf = (a, b) => {
    const A = bboxOf(nodes[a].poly);
    const B = bboxOf(nodes[b].poly);
    if (Math.max(A[0] - B[2], B[0] - A[2], A[1] - B[3], B[1] - A[3]) > 6.5) return Infinity;
    return polyDist(nodes[a].poly, nodes[b].poly);
  };
  const dist = new Map();
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      const d = gapOf(a, b);
      if (d === Infinity) continue;
      dist.set(a * n + b, d);
      if (d <= 2) (adj[a].add(b), adj[b].add(a));
    }
  }
  const nodeAt = (x, y) => nodes.findIndex((q) => inConvex(q.poly, x, y));
  const link = (o) => {
    const [w, h] = o.t === 'plank' ? [36, (2 + o.v) * C] : [(2 + o.v) * C, 40];
    const L = o.t === 'plank' ? h : w;
    const a = ((o.rot || 0) * Math.PI) / 180;
    const [ux, uy] = o.t === 'plank' ? [-Math.sin(a), Math.cos(a)] : [Math.cos(a), Math.sin(a)];
    const [na, nb] = [-1, 1].map((sg) => nodeAt((o.x + ux * sg * (L / 2 - 15)) / C, (o.y + uy * sg * (L / 2 - 15)) / C));
    if (na >= 0 && nb >= 0) (adj[na].add(nb), adj[nb].add(na));
  };
  for (const o of up.objects) if (o.t === 'plank' || o.t === 'laundryLine') link(o);
  const minX = (k) => bboxOf(nodes[k].poly)[0];
  const maxX = (k) => bboxOf(nodes[k].poly)[2];
  const inUp = (x, y) => upRooms.some((r) => x * C > r.x - 6 && x * C < r.x + r.w + 6 && y * C > r.y - 6 && y * C < r.y + r.h + 6);
  for (let round = 0; round < 24; round++) {
    const seen = new Set();
    const q = [];
    for (let k = 0; k < n; k++) if (minX(k) <= 3) (seen.add(k), q.push(k));
    while (q.length) {
      const c = q.shift();
      for (const m of adj[c]) if (!seen.has(m)) (seen.add(m), q.push(m));
    }
    let far = 0;
    for (const k of seen) far = Math.max(far, maxX(k));
    if (far >= G.cols - 3) return;
    // kürzeste Lücke zu einem Dach, das weiter nach Osten reicht
    let best = null;
    for (const a of seen) {
      for (let b = 0; b < n; b++) {
        // höchstens eine Seite ein Obergeschoss (dort kommt eine Tür in die Wand)
        if (seen.has(b) || (!nodes[a].roof && !nodes[b].roof) || maxX(b) <= far - 0.5) continue;
        const d = dist.get(Math.min(a, b) * n + Math.max(a, b));
        if (d == null || d > 6 || (best && d >= best.d)) continue;
        best = { a, b, d };
      }
    }
    if (!best) return;
    if (!nodes[best.a].roof || !nodes[best.b].roof) {
      const room = nodes[best.a].roof ? best.b : best.a;
      const roof = room === best.a ? best.b : best.a;
      if (plankToRoom(G, nodes[roof].poly, upRooms[room - (n - upRooms.length)])) (adj[best.a].add(best.b), adj[best.b].add(best.a));
      dist.set(Math.min(best.a, best.b) * n + Math.max(best.a, best.b), Infinity);
      continue;
    }
    let done = false;
    // zwischen den nächsten Punkten der um ein halbes Feld verkleinerten Dächer (so liegen die Enden sicher darauf),
    // sonst zwischen den nächsten Punkten der Dächer selbst, auch ein Stück daneben
    const tries = [];
    for (const shrink of [0.45, 0]) {
      const [pa, pb, d0] = closest(inset(nodes[best.a].poly, shrink), inset(nodes[best.b].poly, shrink));
      const dir0 = [(pb[0] - pa[0]) / (d0 || 1), (pb[1] - pa[1]) / (d0 || 1)];
      for (const off of shrink ? [0] : [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05]) tries.push({ d: d0, dir: dir0, mid: [(pa[0] + pb[0]) / 2 - dir0[1] * off, (pa[1] + pb[1]) / 2 + dir0[0] * off] });
    }
    for (const { d, dir, mid } of tries) {
      for (let len = Math.max(2, Math.ceil(d + 0.7)); len <= 8 && !done; len++) {
        const e = len / 2 - 15 / C - 0.05;
        const ea = [mid[0] - dir[0] * e, mid[1] - dir[1] * e];
        const eb = [mid[0] + dir[0] * e, mid[1] + dir[1] * e];
        if (!inConvex(nodes[best.a].poly, ...ea, 0.06) || !inConvex(nodes[best.b].poly, ...eb, 0.06)) continue;
        // nicht über ein Obergeschoss hinweg
        let clash = false;
        for (let t = 0; t <= 1; t += 0.1) if (inUp(ea[0] + (eb[0] - ea[0]) * t, ea[1] + (eb[1] - ea[1]) * t)) clash = true;
        if (clash) break;
        const o = { id: K.o.uid(), t: 'plank', x: Math.round(mid[0] * C), y: Math.round(mid[1] * C), v: len - 2, s: 1 };
        const rot = rotToward(dir[0], dir[1]);
        if (rot) o.rot = rot;
        up.objects.push(o);
        G.planks.push({ obj: o, route: true });
        done = true;
      }
      if (done) break;
    }
    // ging nicht: diese Lücke nicht noch einmal versuchen
    dist.set(Math.min(best.a, best.b) * n + Math.max(best.a, best.b), Infinity);
    if (done) (adj[best.a].add(best.b), adj[best.b].add(best.a));
  }
}

/**
 * Bretter über Gassen und Durchgänge: wo sich zwei Dächer verschiedener Häuser quer über eine Gasse gegenüberstehen
 * (Lücke 1,9–5,6 Felder; bis zwei Felder meist ein Sprung ohne Brett), höchstens eines je Häuserpaar, quer zur
 * Gasse und an beiden Enden sicher auf dem Dach. Begehbare Häuser bleiben außen vor (ihr Obergeschoss hat Wände). Über
 * die Hauptstraße (M, L) eine Wäscheleine an der schmalsten Stelle.
 */
function bridges(G) {
  const { K, P, params } = G;
  const up = G.up;
  const roofs = [];
  for (const h of G.houses) {
    if (h.gone || h.enter) continue;
    for (const o of h.roofs || (h.roof ? [h.roof] : [])) if (o && G.ground.objects.includes(o)) roofs.push({ h, o, poly: roofPoly(o).map(([x, y]) => [x / C, y / C]) });
  }
  const upRooms = up.rooms.filter((r) => !r.open);
  const inUp = ([x, y]) => upRooms.some((r) => x * C > r.x - 6 && x * C < r.x + r.w + 6 && y * C > r.y - 6 && y * C < r.y + r.h + 6);
  const roofAt = (x, y) => roofs.find((r) => inConvex(r.poly, x, y));
  // Strahl von der Mitte der Straße quer nach einer Seite bis zum ersten Dach
  const hit = (st, p, n, sg) => {
    for (let d = Math.max(0, st.w / 2 - 0.3); d < st.w / 2 + 2.8; d += 0.1) {
      const x = p[0] + n[0] * sg * d;
      const y = p[1] + n[1] * sg * d;
      const r = roofAt(x, y);
      if (r) return { r, d, pt: [x, y] };
    }
    return null;
  };
  const pairs = new Map();
  const mainC = [];
  for (const st of G.streets) {
    if (st.quay) continue;
    for (const sg of st.segs) {
      for (let u = 0.5; u < sg.len; u += 0.5) {
        const p = [sg.a[0] + sg.t[0] * u, sg.a[1] + sg.t[1] * u];
        if (p[0] < 1 || p[1] < 1 || p[0] > G.cols - 1 || p[1] > G.rows - 1) continue;
        const A = hit(st, p, sg.n, 1);
        const B = hit(st, p, sg.n, -1);
        if (!A || !B || A.r.h === B.r.h) continue;
        const gap = Math.hypot(B.pt[0] - A.pt[0], B.pt[1] - A.pt[1]);
        const c = { A, B, gap };
        if (st.cls === S_MAIN) {
          if (gap >= 2 && gap <= 6.5) mainC.push(c);
          continue;
        }
        if (gap < 1.9 || gap > 5.6) continue;
        const key = A.r.h.id < B.r.h.id ? `${A.r.h.id}|${B.r.h.id}` : `${B.r.h.id}|${A.r.h.id}`;
        if (!pairs.has(key)) pairs.set(key, []);
        pairs.get(key).push(c);
      }
    }
  }
  G.planks = [];
  const span = (c, t, maxLen) => {
    const { A, B, gap } = c;
    const dir = [(B.pt[0] - A.pt[0]) / gap, (B.pt[1] - A.pt[1]) / gap];
    const mid = [(A.pt[0] + B.pt[0]) / 2, (A.pt[1] + B.pt[1]) / 2];
    for (let len = Math.ceil(gap + 0.6); len <= maxLen; len++) {
      const e = len / 2 - 15 / C - 0.05;
      const ea = [mid[0] - dir[0] * e, mid[1] - dir[1] * e];
      const eb = [mid[0] + dir[0] * e, mid[1] + dir[1] * e];
      if (!inConvex(A.r.poly, ...ea, 0.06) || !inConvex(B.r.poly, ...eb, 0.06) || inUp(ea) || inUp(eb)) continue;
      const v = len - 2;
      const o = { id: K.o.uid(), t, x: Math.round(mid[0] * C), y: Math.round(mid[1] * C), v, s: 1 };
      const rot = t === 'plank' ? rotToward(dir[0], dir[1]) : ((Math.round(Math.atan2(dir[1], dir[0]) * DEG * 10) / 10) % 360 + 360) % 360;
      if (rot) o.rot = rot;
      // nicht zu nah an einem anderen Brett
      // nicht zu dicht an einem anderen Brett (kein Gitter aus Brettern)
      if (G.planks.some((q) => Math.hypot(q.obj.x - o.x, q.obj.y - o.y) < 4.5 * C)) return null;
      up.objects.push(o);
      G.planks.push({ a: A.r.h.id, b: B.r.h.id, obj: o, line: t !== 'plank' });
      return o;
    }
    return null;
  };
  for (const list of pairs.values()) {
    // schmale Lücke (bis zwei Felder): man springt; sonst liegt nur über manchen Lücken ein Brett (fehlt eines auf
    // dem Weg quer über die Karte, legt ensureRoute es nach)
    const c = list[Math.floor(list.length / 2)];
    if (c.gap <= 2 && P.R() < 0.8) continue;
    if (P.R() < 0.35) continue;
    // die Stelle in der Mitte zuerst, dann die übrigen
    for (const q of [c, ...list.filter((x) => x !== c)]) if (span(q, 'plank', 8)) break;
  }
  if (params.size !== 'S' && mainC.length) {
    mainC.sort((a, b) => a.gap - b.gap);
    for (const c of mainC.slice(0, 12)) if (span(c, 'laundryLine', 8)) break;
  }
}

/**
 * Abdunkeln, was tiefer liegt: alle Felder, die weder unter einem Raum des Obergeschosses noch unter einem Raum des
 * Erdgeschosses liegen (die dunkelt der Kartenbauer selbst ab), in Rechtecke bis 24 × 24 Felder zerlegt.
 */
function shade(G) {
  const { K } = G;
  const { cols, rows } = G;
  const raised = new Uint8Array(cols * rows);
  for (const r of [...G.up.rooms, ...G.ground.rooms]) {
    for (let j = Math.floor(r.y / C + 0.01); j < Math.ceil((r.y + r.h) / C - 0.01); j++) {
      for (let i = Math.floor(r.x / C + 0.01); i < Math.ceil((r.x + r.w) / C - 0.01); i++) if (i >= 0 && j >= 0 && i < cols && j < rows) raised[j * cols + i] = 1;
    }
  }
  const list = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      if (raised[j * cols + i]) continue;
      let w = 0;
      while (i + w < cols && w < 24 && !raised[j * cols + i + w]) w++;
      let h = 1;
      while (j + h < rows && h < 24) {
        let ok = true;
        for (let k = 0; k < w; k++) if (raised[(j + h) * cols + i + k]) ok = false;
        if (!ok) break;
        h++;
      }
      for (let jj = j; jj < j + h; jj++) for (let k = 0; k < w; k++) raised[jj * cols + i + k] = 1;
      const v = shadeV(w, h);
      const [pw, ph] = shadeDims(v);
      list.push({ id: K.o.uid(), t: 'roofShade', x: Math.round(i * C + pw / 2), y: Math.round(j * C + ph / 2), v, s: 1 });
    }
  }
  // zuerst gezeichnet (unter allem anderen der Dachebene)
  G.up.objects.unshift(...list);
}
