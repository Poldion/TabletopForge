// Kartenbauer, Generator „castle“: unregelmäßige Ringmauer. Nicht jede Burg ist ein Rechteck – die Mauer folgt dem
// Gelände: vorspringende Ecken mit einem Turm an der Spitze, gebogene Mauerstücke, schräge Anbauten an der Mauer, ein
// äußerer Mauerring, der nur die Angriffsseite umschließt und schräg an die Ecktürme der Kernburg anschließt, und ein
// Zwinger mit Leben (Garten, Schießstand, Hütte, Hühner), ein Graben bzw. eine Hangkante, die der Mauer in wechselndem
// Abstand folgt. Schräge und gebogene Mauern sind massive freistehende
// Mauern; ihr Wehrgang ist Pflaster (walkway) zwischen Zinnenbrüstung und Hofbrüstung. Maße in px.
import { wallArc, wallPoints, valueNoise, chaikin, moatStrokes } from '../mb-geom.js';
import { C, HC, shuffle, box } from './castle-core.js';
import { walkwayV, roofV } from './castle-dims.js';
import { towerEdge, buildTower, buildCurtain, gateTower } from './castle-parts.js';

const DEG = Math.PI / 180;
const deg = (a) => Math.round(((a / DEG) % 360 + 360) % 360);

/** Liegt (x, y) innerhalb der Mauermitte eines Turms (rund: Kreis, eckig: Quadrat)? k: Anteil der Mauerstärke. */
const inTower = (t, x, y, k = 0.5) => {
  const m = t.r + t.T * k;
  return t.round ? Math.hypot(x - t.cx, y - t.cy) <= m : Math.max(Math.abs(x - t.cx), Math.abs(y - t.cy)) <= m;
};

/**
 * Linie vom Mittelpunkt von A zu dem von B, gerade oder als Bogen (Pfeilhöhe bend, positiv zur linken Seite der
 * Richtung A → B), seitlich um f versetzt (zur linken Seite): Punkt bei u ∈ [0, 1].
 */
function path(A, B, bend, f = 0) {
  const L = Math.hypot(B.cx - A.cx, B.cy - A.cy) || 1;
  const arc = bend ? wallArc({ x1: A.cx, y1: A.cy, x2: B.cx, y2: B.cy, bend }) : null;
  if (!arc) {
    const nx = -(B.cy - A.cy) / L;
    const ny = (B.cx - A.cx) / L;
    return { at: (u) => [A.cx + (B.cx - A.cx) * u + nx * f, A.cy + (B.cy - A.cy) * u + ny * f], arc: null };
  }
  // wallArc läuft im Uhrzeigersinn von a0 nach a1; von A aus in die richtige Richtung
  const P0 = [arc.cx + Math.cos(arc.a0) * arc.r, arc.cy + Math.sin(arc.a0) * arc.r];
  const fromA = Math.hypot(P0[0] - A.cx, P0[1] - A.cy) < 1;
  const [s0, s1] = fromA ? [arc.a0, arc.a1] : [arc.a1, arc.a0];
  // links der Laufrichtung: im Uhrzeigersinn (s1 > s0) zeigt links zur Mitte hin
  const R = arc.r + (s1 > s0 ? -f : f);
  return { at: (u) => [arc.cx + Math.cos(s0 + (s1 - s0) * u) * R, arc.cy + Math.sin(s0 + (s1 - s0) * u) * R], arc: { ...arc, R } };
}

/** Wo verlässt die Linie den Turm? u am Anfang (vom Turm A weg) bzw. am Ende (zum Turm B hin). */
function trimU(p, A, B, k = 0.5) {
  const out = (t, u) => !inTower(t, ...p.at(u), k);
  let lo = 0;
  let hi = 0.5;
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2;
    if (out(A, m)) hi = m;
    else lo = m;
  }
  const u0 = hi;
  lo = 0.5;
  hi = 1;
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2;
    if (out(B, m)) lo = m;
    else hi = m;
  }
  return [u0, lo];
}

/** Mauerstück (Anfang, Ende, Pfeilhöhe) zwischen u0 und u1 einer Linie: gerade oder Teilbogen mit demselben Kreis. */
function piece(p, u0, u1, sign) {
  const [x1, y1] = p.at(u0);
  const [x2, y2] = p.at(u1);
  if (!p.arc) return { x1, y1, x2, y2 };
  const L = Math.hypot(x2 - x1, y2 - y1);
  const R = p.arc.R;
  const s = R - Math.sqrt(Math.max(0, R * R - (L / 2) ** 2));
  return { x1, y1, x2, y2, bend: Math.round(sign * s * 10) / 10 };
}

/**
 * Schräge oder gebogene Ringmauer zwischen zwei Türmen A und B: massive Mauer im Erdgeschoss (Mitte auf der Linie der
 * Turmmitten), im ersten Stock Wehrgang als Pflaster mit Zinnenbrüstung zur Feindseite und Brüstung zum Hof, Türen in
 * beiden Türmen. out: Punkt im Hof (die Feindseite liegt gegenüber). opt: T (Stärke), bend, noWalk.
 */
export function slantWall(G, A, B, yard, opt = {}) {
  const { K } = G;
  const T = opt.T ?? G.Tc;
  const bend = opt.bend || 0;
  const mid = path(A, B, bend);
  const [u0, u1] = trimU(mid, A, B);
  const sign = Math.sign(bend) || 1;
  const w = K.wall(G.fl(0), { ...piece(mid, u0, u1, sign), kind: 'stone', thick: T });
  // Feindseite: links oder rechts der Laufrichtung (gegenüber dem Hof)
  const [mx, my] = mid.at(0.5);
  const [ax, ay] = mid.at(0.49);
  const [bx, by] = mid.at(0.51);
  const nL = [-(by - ay), bx - ax];
  const outLeft = nL[0] * (mx - yard[0]) + nL[1] * (my - yard[1]) > 0;
  const seg = { side: opt.side || 'x', slant: true, lo: 0, hi: 0, T, w, ends: [A, B], walk: null, outLeft, mid: null, pts: [mid.at(u0), mid.at(u1)], bend: w.bend || 0, path: mid, u: [u0, u1] };
  G.curtains.push(seg);
  if (opt.noWalk) return seg;
  const up = G.fl(1);
  // Wehrgang: Pflaster in Stücken (gebogen: höchstens 1½ Felder lang), etwas länger, damit sie lückenlos aneinanderstoßen;
  // es beginnt an der Außenseite der Turmmauer (durch die Mauer führt der Türdurchgang)
  const [p0, p1] = trimU(mid, A, B, 0.95);
  const len = Math.hypot(...[0, 1].map((k) => mid.at(p1)[k] - mid.at(p0)[k]));
  const arcLen = mid.arc ? Math.abs(mid.arc.a1 - mid.arc.a0) * mid.arc.r * (p1 - p0) : len;
  const n = mid.arc ? Math.max(2, Math.ceil(arcLen / (1.5 * C))) : 1;
  for (let i = 0; i < n; i++) {
    const a = p0 + ((p1 - p0) * i) / n;
    const b = p0 + ((p1 - p0) * (i + 1)) / n;
    const [x1, y1] = mid.at(a);
    const [x2, y2] = mid.at(b);
    const [cx, cy] = mid.at((a + b) / 2);
    const L = Math.hypot(x2 - x1, y2 - y1) + (n > 1 ? 10 : 0);
    K.put(up, 'walkway', cx, cy, deg(Math.atan2(y2 - y1, x2 - x1)), { force: true, v: walkwayV(L, T - 6) });
  }
  // Brüstungen an beiden Seiten, bis in die Mauern der Türme
  for (const f of [T / 2, -T / 2]) {
    const p = path(A, B, bend, f);
    const [v0, v1] = trimU(p, A, B, 0.5);
    const isOut = (f > 0) === outLeft;
    K.wall(up, { ...piece(p, v0, v1, sign), kind: 'rail', mat: 'stone', ...(isOut ? { cren: f > 0 ? 1 : -1 } : {}) });
  }
  // Türen auf den Wehrgang in beiden Türmen (schon gebaute bekommen sie hier, die anderen beim Bauen)
  for (const [t, u] of [[A, u0], [B, u1]]) {
    const [px, py] = mid.at(u);
    const d = deg(Math.atan2(py - t.cy, px - t.cx));
    if (!t.rooms) t.walks.push(d);
    else if (t.rooms[1]) {
      const e = towerEdge(t, d);
      if (e) {
        // eine Scharte zu nah an der neuen Tür fällt weg (zwischen beiden bliebe kaum Mauerwerk)
        const f1 = G.fl(1);
        f1.openings = f1.openings.filter((o) => !(o.k === 'window' && Math.hypot(o.x - e[0], o.y - e[1]) < C + 40));
        K.open(f1, 'door', ...e, C, G.locks ? { locked: G.P.R() < 0.25 } : {});
      }
    }
  }
  return seg;
}

/**
 * Vorspringende Seite des Hofs (sd 'w' oder 'e') zwischen den Ecktürmen A (Norden) und B (Süden): entweder ein Turm an
 * der Spitze mit zwei schrägen Mauern oder eine gebogene Mauer. Im neuen Hofstück schräge Schuppen an der Mauer.
 * Liefert die Spitze (Turm oder Scheitel).
 */
export function bulge(G, sd, A, B, mkTower, yardName = 'inner') {
  const { P, ward } = G;
  const s = sd === 'w' ? -1 : 1;
  const edgeX = sd === 'w' ? ward.x0 : ward.x1;
  const yc = (ward.y0 + ward.y1) / 2;
  const span = B.cy - A.cy;
  const k = (G.S === 'S' ? P.rnd(1.5, 2.5) : P.rnd(2, 3.5)) * C;
  const yard = [(ward.x0 + ward.x1) / 2, yc];
  G.noRange = G.noRange || new Set();
  G.noRange.add(`${yardName}:${sd}`);
  // die Ecktürme haben dort keinen geraden Wehrgang mehr (der schräge bringt seine eigenen Türen); sie werden rund –
  // an einer eckigen Turmecke fände die schräge Mauer keinen guten Anschluss
  A.round = true;
  B.round = true;
  A.walks = A.walks.filter((d) => d !== 90);
  B.walks = B.walks.filter((d) => d !== 270);
  if (P.R() < 0.55) {
    // Turm an der Spitze, nicht in der Mitte der Seite
    const vy = Math.round((A.cy + span * P.rnd(0.35, 0.65)) / HC) * HC;
    const vx = Math.round((edgeX + s * (G.tc + k)) / HC) * HC;
    const gorge = deg(Math.atan2(yc - vy, yard[0] - vx));
    const V = mkTower(vx, vy, 'salient', gorge, (gorge + 180) % 360, []);
    V.round = true;
    V.r = Math.max(2 * C, G.tr - HC);
    // eigene Wendeltreppe (auch in der kleinen Burg): fallen die Ecktürme, bleibt der Turm an der Spitze erreichbar
    V.spiralAt = [vx + Math.sign(vx - yard[0]) * HC, vy];
    delete V.ladderAt;
    slantWall(G, A, V, yard, { side: sd });
    slantWall(G, V, B, yard, { side: sd });
    G.bulges = [...(G.bulges || []), { sd, pts: [[A.cx, A.cy], [vx, vy], [B.cx, B.cy]], tip: V }];
    return V;
  }
  // gebogene Mauer: Scheitel k vor der Linie der Ecktürme (A liegt nördlich von B: links der Richtung ist Westen)
  const bend = sd === 'w' ? k + G.tc * 0.5 : -(k + G.tc * 0.5);
  slantWall(G, A, B, yard, { side: sd, bend });
  const p = path(A, B, bend);
  G.bulges = [...(G.bulges || []), { sd, pts: Array.from({ length: 9 }, (_, i) => p.at(i / 8)), arc: true }];
  return null;
}

/**
 * Leben im neuen Hofstück vor einer vorspringenden Seite: schräge Schuppen mit dem Rücken zur Mauer (Dachfläche, im Spiel
 * ein Hindernis), Holz, Heu, Hühner, Erde. Nach dem Bau der Türme aufrufen.
 */
export function bulgeLife(G, scene) {
  const { K, P } = G;
  const g0 = G.fl(0);
  for (const b of G.bulges || []) {
    const segs = G.curtains.filter((q) => q.slant && q.side === b.sd && q.path);
    // Erde im neuen Hofstück: Striche zwischen der Hofkante (Linie der Ecktürme) und der Innenseite der Mauer
    for (const c of segs) {
      for (const f of [0.35, 0.7, 1.05]) {
        const pts = [];
        for (let i = 0; i <= 8; i++) {
          const u = c.u[0] + ((c.u[1] - c.u[0]) * i) / 8;
          const [x, y] = c.path.at(u);
          const [x2, y2] = c.path.at(Math.min(1, u + 0.01));
          const L = Math.hypot(x2 - x, y2 - y) || 1;
          const nIn = c.outLeft ? [(y2 - y) / L, -(x2 - x) / L] : [-(y2 - y) / L, (x2 - x) / L];
          const d = c.T / 2 + f * 1.6 * C;
          pts.push([Math.round(x + nIn[0] * d), Math.round(y + nIn[1] * d)]);
        }
        scene.dirt.push({ k: 'brush', r: Math.round(1.1 * C), pts });
      }
    }
    // schräge Schuppen mit dem Rücken an der Mauer (der Mauer entlang gedreht), davor Holz, Heu oder Hühner
    for (const c of segs) {
      const [[x1, y1], [x2, y2]] = c.pts;
      if (Math.hypot(x2 - x1, y2 - y1) < 5 * C) continue;
      const R = c.path.arc ? c.path.arc.R : Infinity;
      for (const lq of [5, 4, 3]) {
        const dq = P.pick([2, 3]);
        const f = P.rnd(0.35, 0.65);
        const u = c.u[0] + (c.u[1] - c.u[0]) * f;
        const [px, py] = c.path.at(u);
        const [qx, qy] = c.path.at(Math.min(1, u + 0.01));
        const L = Math.hypot(qx - px, qy - py) || 1;
        const t = [(qx - px) / L, (qy - py) / L];
        const nIn = c.outLeft ? [t[1], -t[0]] : [-t[1], t[0]];
        // an der gebogenen Mauer: so weit herein, dass die Ecken des geraden Schuppens die Rundung nicht berühren
        const sag = Number.isFinite(R) ? R - Math.sqrt(Math.max(0, R * R - ((lq * C) / 2) ** 2)) : 0;
        const d = c.T / 2 + (dq * C) / 2 + 6 + sag;
        const x = px + nIn[0] * d;
        const y = py + nIn[1] * d;
        // ein Gebäude: wie ein fester Gegenstand prüfen (Türen, Treppen, Wände frei)
        const o = K.put(g0, 'roofPlane', x, y, deg(Math.atan2(t[1], t[0])), { v: roofV(lq, dq, P.pick([0, 3, 3])), keepIt: true, flat: false, noFlat: true });
        if (!o) continue;
        K.label(g0, x, y, K.t('Shed', 'Schuppen'));
        const k = (dq * C) / 2 + 0.9 * C;
        K.put(g0, P.pick(['logPile', 'haystack', 'henCoop', 'handcart']), x + nIn[0] * k, y + nIn[1] * k, deg(Math.atan2(t[1], t[0])) + P.rnd(-10, 10), {});
        break;
      }
    }
  }
}

/**
 * Äußerer Mauerring (doppelte Burg) nur um die Angriffsseite: niedrigere Mauer mit kleinen Rundtürmen im Westen,
 * Süden und Osten, das äußere Tor seitlich versetzt; im Norden laufen die Schenkel schräg an die Ecktürme der Kernburg
 * heran. Abstand zur Kernburg je Seite verschieden. nw, ne: Ecktürme der Kernburg.
 */
export function outerRing(G, Z, nw, ne) {
  const { K, P, ward, Tc } = G;
  const zW = Z + P.int(3) - 1;
  const zE = Z + P.int(3) - 1;
  const zS = Z + P.int(2);
  const w = { x0: ward.x0 - Tc - zW * C, y0: ward.y0 - Tc - Z * C, x1: ward.x1 + Tc + zE * C, y1: ward.y1 + Tc + zS * C };
  const T = 1.5 * C;
  const save = { ward: G.ward, Tc: G.Tc };
  G.ward = w;
  G.Tc = T;
  const towers = [];
  const tw = (cx, cy, out, walks, r = 1.5 * C) => {
    const t = { cx, cy, r, T: C, round: true, kind: 'corner', gorge: (out + 180) % 360, out, walks, ladderAt: [cx, cy], outer: true };
    towers.push(t);
    return t;
  };
  const c = C;
  // Schenkel im Westen und Osten enden auf verschiedener Höhe (ein bis vier Felder unter der Nordkante der Kernburg)
  const yW = Math.round((ward.y0 + P.rnd(1, 4) * C) / HC) * HC;
  const yE = Math.round((ward.y0 + P.rnd(1, 4) * C) / HC) * HC;
  const tW = tw(w.x0 - c, yW, 225, [90], P.pick([1.5, 2]) * C);
  const tE = tw(w.x1 + c, yE, 315, [90], P.pick([1.5, 2]) * C);
  const tSW = tw(w.x0 - c, w.y1 + c, 135, [0, 270]);
  const tSE = tw(w.x1 + c, w.y1 + c, 45, [180, 270]);
  // äußeres Tor seitlich versetzt, so weit, dass es nicht vor dem Torhaus steht
  let gx = G.gx + (G.gx < (ward.x0 + ward.x1) / 2 ? 1 : -1) * P.rnd(G.S === 'S' ? 6 : 9.5, G.S === 'S' ? 8 : 11.5) * C;
  gx = Math.round(Math.max(w.x0 + 4 * C, Math.min(w.x1 - 6 * C, gx)) / C) * C;
  // Schräge Anschlüsse an die Kernburg (vor dem Bau der kleinen Türme, damit sie ihre Türen bekommen)
  const yard = [(ward.x0 + ward.x1) / 2, ward.y1 + Tc + 2 * C];
  const g = gateTower(G, gx, { y1: w.y1, Tc: T });
  G.outerGate = g;
  for (const t of towers) buildTower(G, t);
  slantWall(G, tW, nw, [w.x0 + 3 * C, yW + 3 * C], { T, side: 'w' });
  slantWall(G, tE, ne, [w.x1 - 3 * C, yE + 3 * C], { T, side: 'e' });
  void yard;
  const trimC = (q, sd, toward) => {
    const mid = sd === 'n' ? w.y0 - T / 2 : sd === 's' ? w.y1 + T / 2 : sd === 'w' ? w.x0 - T / 2 : w.x1 + T / 2;
    const hor = sd === 'n' || sd === 's';
    const rm = q.r + q.T / 2;
    const e = Math.abs(mid - (hor ? q.cy : q.cx));
    return (hor ? q.cx : q.cy) + toward * Math.sqrt(Math.max(0, rm * rm - e * e));
  };
  const add = (sd, a, b, ends) => {
    if (b - a <= C) return;
    const seg = buildCurtain(G, sd, a, b, { ward: w, T });
    seg.ends = ends;
    seg.outer = true;
    G.curtains.push(seg);
  };
  add('w', trimC(tW, 'w', 1), trimC(tSW, 'w', -1), [tW, tSW]);
  add('e', trimC(tE, 'e', 1), trimC(tSE, 'e', -1), [tE, tSE]);
  add('s', trimC(tSW, 's', 1), g.trimL, [tSW, g]);
  add('s', g.trimR, trimC(tSE, 's', -1), [g, tSE]);
  G.towers.push(...towers);
  G.outerWard = w;
  G.zwinger = { w, ward, Tc, T, yW, yE };
  G.ward = save.ward;
  G.Tc = save.Tc;
  K.label(G.fl(0), (w.x0 + ward.x0) / 2, (ward.y0 + ward.y1) / 2, K.t('Outer ward', 'Zwinger'));
}

/**
 * Leben im Zwinger: Gemüsegarten mit Zaun, Schießstand mit Scheiben, Hütte, Hühner, Wäscheleine, ein paar Obstbäume.
 * Der Weg vom äußeren zum inneren Tor bleibt frei. Felder kommen in G.fields (die Szene gibt es noch nicht).
 */
export function zwingerLife(G) {
  const z = G.zwinger;
  if (!z) return;
  const { K, P } = G;
  const g0 = G.fl(0);
  const { w, ward, Tc, T } = z;
  // Weg zwischen den Toren frei halten, ein Erdweg verbindet sie
  const og = G.outerGate;
  const ig = G.gate;
  if (og && ig) {
    const xa = Math.min(og.x0, ig.x0) - C;
    const xb = Math.max(og.x1, ig.x1) + C;
    K.keep(g0, xa, ig.front - C, xb - xa, og.y0 - ig.front + 2 * C);
    const ox = (og.x0 + og.x1) / 2;
    const ix = (ig.x0 + ig.x1) / 2;
    const ym = (ig.front + og.y0) / 2;
    G.dirt = [...(G.dirt || []), { k: 'brush', r: Math.round(0.9 * C), pts: [[ox, og.y0 + 10], [ox, ym], [ix, ym], [ix, ig.front - 10]].map(([a, b]) => [Math.round(a), Math.round(b)]) }];
  }
  // Streifen: Westen, Osten, Süden (zwischen den Mauern, mit Abstand)
  const strips = shuffle(P, [
    { k: 'w', x0: w.x0 + T / 2 + 0.6 * C, x1: ward.x0 - Tc - 2.2 * C, y0: Math.max(z.yW, ward.y0) + 3 * C, y1: w.y1 - 1.5 * C },
    { k: 'e', x0: ward.x1 + Tc + 2.2 * C, x1: w.x1 - T / 2 - 0.6 * C, y0: Math.max(z.yE, ward.y0) + 3 * C, y1: w.y1 - 1.5 * C },
    { k: 's', x0: w.x0 + 2 * C, x1: w.x1 - 2 * C, y0: ward.y1 + Tc + 2.2 * C, y1: w.y1 - T / 2 - 0.6 * C },
  ]).filter((s) => s.x1 - s.x0 >= 2 * C && s.y1 - s.y0 >= 2 * C);
  const free = (x, y, wq, hq) => K.fits(g0, box(x, y, wq, hq), {});
  const plans = ['garden', 'archery', 'yard'];
  for (let i = 0; i < strips.length; i++) {
    const s = strips[i];
    const plan = plans[i % plans.length];
    const vert = s.k !== 's';
    const L0 = vert ? s.y0 : s.x0;
    const L1 = vert ? s.y1 : s.x1;
    const a0 = vert ? s.x0 : s.y0;
    const a1 = vert ? s.x1 : s.y1;
    const at = (along, across) => (vert ? [across, along] : [along, across]);
    if (plan === 'garden') {
      // Gemüsegarten: Beete mit Zaun, etwa sechs mal drei Felder
      const wid = Math.min(a1 - a0, 3 * C);
      let spot = null;
      for (let k = 0; k < 8 && !spot; k++) {
        const len = Math.min(L1 - L0, P.rnd(4, 7) * C);
        const st = L0 + P.R() * Math.max(0, L1 - L0 - len);
        const [gx, gy] = at(st, a0 + (a1 - a0 - wid) / 2);
        const [gw, gh] = vert ? [wid, len] : [len, wid];
        if (free(gx, gy, gw, gh)) spot = { gx, gy, gw, gh, len, st };
      }
      if (spot) {
        const { gx, gy, gw, gh, len, st } = spot;
        G.fields = [...(G.fields || []), { id: K.uid(), pts: [[gx, gy], [gx + gw, gy], [gx + gw, gy + gh], [gx, gy + gh]].map(([a, b]) => [Math.round(a), Math.round(b)]), crop: 'beds', border: 'fence', seed: P.int(1e6) }];
        K.keep(g0, gx, gy, gw, gh);
        K.label(g0, gx + gw / 2, gy + gh / 2, K.t('Kitchen garden', 'Gemüsegarten'));
        const [sx, sy] = at(st + len + 0.8 * C, (a0 + a1) / 2);
        K.put(g0, P.pick(['scarecrow', 'waterButt', 'handcart']), sx, sy, P.rnd(0, 360), {});
      }
    } else if (plan === 'archery') {
      // Schießstand: drei Scheiben am Ende, Bank und Waffengestell am anderen
      const mid = (a0 + a1) / 2;
      let n = 0;
      for (let k = -1; k <= 1; k++) {
        const [x, y] = at(L0 + 0.8 * C, mid + k * 1.2 * C);
        if (K.put(g0, 'targetButt', x, y, vert ? 180 : 90, {})) n++;
      }
      if (n) {
        const [bx, by] = at(Math.min(L1 - 0.8 * C, L0 + 8 * C), mid);
        K.put(g0, 'weaponRack', bx, by, vert ? 0 : 270, {});
        const [lx, ly] = at(L0 + 3 * C, mid);
        K.label(g0, lx, ly, K.t('Archery range', 'Schießstand'));
      }
    } else {
      // Hütte (Dachfläche), Hühner, Heu, Wäscheleine, Obstbäume
      const [hx, hy] = at(L0 + 2 * C, (a0 + a1) / 2);
      if (K.put(g0, 'roofPlane', hx, hy, P.rnd(-8, 8) + (vert ? 90 : 0), { v: roofV(3, 2, 3), keepIt: true, flat: false, noFlat: true })) K.label(g0, hx, hy, K.t('Hut', 'Hütte'));
      for (const t of ['henCoop', 'chickens', 'haystack', 'laundryLine', 'tree', 'tree']) {
        for (let k = 0; k < 6; k++) {
          const [x, y] = at(L0 + P.R() * (L1 - L0), a0 + P.R() * (a1 - a0));
          if (K.put(g0, t, x, y, P.rnd(0, 360), t === 'tree' ? { s: P.rnd(0.7, 1) } : {})) break;
        }
      }
    }
  }
}

// --- Graben und Hangkante ----------------------------------------------------------------------------------------------
/** Punkte am Außenrand der Burg: Türme, Mauern, Torbauten. */
function castlePoints(G) {
  const pts = [];
  for (const t of G.towers) {
    const R = t.r + t.T;
    if (t.round) for (let k = 0; k < 16; k++) pts.push([t.cx + Math.cos(k * 0.3927) * R, t.cy + Math.sin(k * 0.3927) * R]);
    else for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pts.push([t.cx + sx * R, t.cy + sy * R]);
  }
  for (const c of G.curtains) {
    if (!c.w) continue;
    const h = (c.T || G.Tc) / 2;
    for (const [x, y] of wallPoints(c.w, 70)) pts.push([x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h]);
  }
  for (const g of [G.gate, G.gate2, G.outerGate]) if (g) pts.push([g.x0 - C, g.y0], [g.x1 + C, g.y0], [g.x1 + C, g.front], [g.x0 - C, g.front]);
  return pts;
}

/** Konvexe Hülle (monotone Kette). */
function hullOf(P) {
  const pts = P.map((p) => [p[0], p[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [];
  for (const p of pts) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop();
    lo.push(p);
  }
  const up = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], pts[i]) <= 0) up.pop();
    up.push(pts[i]);
  }
  return [...lo.slice(0, -1), ...up.slice(0, -1)];
}

/**
 * Linie um die Burg im Abstand gap(s) von ihrer Hülle (s: Weg entlang der Hülle), mit runden Ecken. gate: Punkt vor dem
 * Tor und der Abstand, den die Linie dort haben muss (Zugbrücke, Brücke). Liefert den geglätteten Linienzug.
 */
function around(G, gap, gate) {
  const H = hullOf(castlePoints(G));
  const n = H.length;
  const cx = H.reduce((a, p) => a + p[0], 0) / n;
  const cy = H.reduce((a, p) => a + p[1], 0) / n;
  const edges = H.map((a, i) => {
    const b = H[(i + 1) % n];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let nx = -(b[1] - a[1]) / L;
    let ny = (b[0] - a[0]) / L;
    if (nx * ((a[0] + b[0]) / 2 - cx) + ny * ((a[1] + b[1]) / 2 - cy) < 0) (nx = -nx), (ny = -ny);
    return { a, b, L, nx, ny };
  });
  const base = [];
  let s = 0;
  for (let i = 0; i < n; i++) {
    const e = edges[i];
    const pr = edges[(i + n - 1) % n];
    // Ecke: Bogen von der Normalen der vorigen Kante zu dieser
    const a0 = Math.atan2(pr.ny, pr.nx);
    let d = Math.atan2(e.ny, e.nx) - a0;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    const k = Math.max(1, Math.ceil(Math.abs(d) / 0.2));
    for (let j = 0; j < k; j++) base.push([e.a[0], e.a[1], Math.cos(a0 + (d * j) / k), Math.sin(a0 + (d * j) / k), s]);
    const m = Math.max(1, Math.ceil(e.L / (0.8 * C)));
    for (let j = 0; j < m; j++) base.push([e.a[0] + ((e.b[0] - e.a[0]) * j) / m, e.a[1] + ((e.b[1] - e.a[1]) * j) / m, e.nx, e.ny, s + (e.L * j) / m]);
    s += e.L;
  }
  const L = s;
  // vor dem Tor ein fester Abstand, daneben weich in den freien über
  let sg = -1;
  let need = 0;
  if (gate) {
    let best = Infinity;
    for (const q of base) {
      const dd = Math.hypot(q[0] - gate[0], q[1] - gate[1]);
      if (dd < best && q[3] > 0.5) (best = dd), (sg = q[4]), (need = (gate[1] + gate[2] - q[1]) / q[3]);
    }
  }
  const at = ([x, y, nx, ny, ss]) => {
    let g = gap(ss, L);
    if (sg >= 0) {
      const ds = Math.min(Math.abs(ss - sg), L - Math.abs(ss - sg));
      const w = Math.exp(-((ds / (2.8 * C)) ** 2));
      g = (1 - w) * g + w * need;
    }
    return [x + nx * g, y + ny * g];
  };
  const out = chaikin(base.map(at), true, 2);
  const m = 1.2 * C;
  return { pts: out.map(([x, y]) => [Math.round(Math.max(m, Math.min(G.W - m, x))), Math.round(Math.max(m, Math.min(G.H - m, y)))]), cx, cy };
}

/** Rauschen entlang eines geschlossenen Wegs der Länge L (Anfang und Ende passen zusammen), Werte 0…1. */
function loopNoise(P, period) {
  const N = valueNoise(P.int(1e6));
  const y = P.rnd(0, 50);
  return (s, L) => (1 - s / L) * N(s / period, y) + (s / L) * N((s - L) / period, y);
}

/**
 * Wassergraben, der der Mauer in wechselndem Abstand folgt: runde, unregelmäßige Ecken, mal breiter (kleine Weiher),
 * vor dem Tor genau unter der Zugbrücke; an einer Seite gern ein Bach zum Kartenrand oder ein Teich daneben.
 */
export function naturalMoat(G, scene, gf, gxx) {
  const { P, W, H } = G;
  const nz = loopNoise(P, P.rnd(7, 12) * C);
  const lo = P.rnd(1.9, 2.4) * C;
  const span = P.rnd(1.8, 3) * C;
  const ring = around(G, (s, L) => lo + nz(s, L) * span, [gxx, gf.front, 2.3 * C]);
  const pts = ring.pts;
  const r = 1.3 * C;
  scene.water.push(...moatStrokes([...pts, pts[0]], r, P.int(1e6)));
  // breitere Stellen (nicht vor dem Tor), nach außen ausgebeult
  const bridge = [gxx, gf.front + 2.3 * C];
  const out = (p) => {
    const L = Math.hypot(p[0] - ring.cx, p[1] - ring.cy) || 1;
    return [(p[0] - ring.cx) / L, (p[1] - ring.cy) / L];
  };
  const n = pts.length;
  for (let k = 0, tries = 0; k < 2 + P.int(2) && tries < 20; tries++) {
    const i = P.int(n);
    const len = 6 + P.int(10);
    const seg = Array.from({ length: len }, (_, j) => pts[(i + j) % n]);
    if (seg.some((p) => Math.hypot(p[0] - bridge[0], p[1] - bridge[1]) < 4.5 * C)) continue;
    const rr = r * P.rnd(1.35, 1.9);
    const sh = (rr - r) * 0.7;
    scene.water.push({ k: 'brush', r: Math.round(rr), pts: seg.map((p, j) => {
      const o = out(p);
      const f = Math.sin((Math.PI * (j + 0.5)) / len);
      return [Math.round(p[0] + o[0] * sh * f), Math.round(p[1] + o[1] * sh * f)];
    }) });
    k++;
  }
  if (G.p.site === 'water') return;
  // Bach oder Teich an der Seite, die am weitesten vom Tor weg liegt
  let far = 0;
  for (let i = 1; i < n; i++) if (Math.hypot(pts[i][0] - bridge[0], pts[i][1] - bridge[1]) > Math.hypot(pts[far][0] - bridge[0], pts[far][1] - bridge[1])) far = i;
  // nicht genau gegenüber: ein Stück zur Seite
  const p0 = pts[(far + Math.round(P.rnd(-0.18, 0.18) * n) + n) % n];
  const o = out(p0);
  const roll = P.R();
  if (roll < 0.5) {
    // Bach: schlängelt nach außen bis zum Kartenrand
    const turn = P.rnd(-0.5, 0.5);
    let dir = Math.atan2(o[1], o[0]) + turn;
    const line = [p0];
    let [x, y] = p0;
    for (let i = 0; i < 60; i++) {
      dir += Math.sin(i * 0.9 + turn * 5) * 0.18;
      x += Math.cos(dir) * 1.1 * C;
      y += Math.sin(dir) * 1.1 * C;
      line.push([Math.round(x), Math.round(y)]);
      if (x < -C || y < -C || x > W + C || y > H + C) break;
    }
    scene.water.push({ k: 'brush', r: Math.round(P.rnd(0.7, 0.95) * C), pts: line });
  } else if (roll < 0.85) {
    // Teich neben dem Graben, mit ihm verbunden
    const rp = P.rnd(2.2, 3.4) * C;
    const px = Math.max(rp, Math.min(W - rp, p0[0] + o[0] * (rp + 0.4 * C)));
    const py = Math.max(rp, Math.min(H - rp, p0[1] + o[1] * (rp + 0.4 * C)));
    scene.water.push({ k: 'brush', r: Math.round(rp), pts: [[Math.round(px), Math.round(py)]] });
    for (let i = 0; i < 3; i++) {
      const a = P.rnd(0, 6.283);
      scene.water.push({ k: 'brush', r: Math.round(rp * P.rnd(0.5, 0.75)), pts: [[Math.round(px + Math.cos(a) * rp * 0.6), Math.round(py + Math.sin(a) * rp * 0.6)]] });
    }
    scene.water.push({ k: 'brush', r: Math.round(0.9 * C), pts: [p0, [Math.round(px), Math.round(py)]] });
  }
}

/**
 * Burgfelsen: Plateau, dessen Kante der Mauer in wechselndem Abstand folgt (runde, unregelmäßige Ecken), davor auf der
 * Angriffsseite ein trockener Halsgraben in einem Bogen; die Brücke liegt vor dem Tor über dem Graben.
 */
export function naturalHill(G, scene, gf, gxx) {
  const { K, P } = G;
  const nz = loopNoise(P, P.rnd(6, 10) * C);
  const lo = P.rnd(1.1, 1.5) * C;
  const span = P.rnd(1.2, 2.4) * C;
  const edge = around(G, (s, L) => lo + nz(s, L) * span, [gxx, gf.front, 1.9 * C]);
  const pts = edge.pts;
  // Fläche: waagrechte Striche zwischen den Kanten, dazu ein Strich die Kante entlang (etwas nach innen)
  const ys = pts.map((p) => p[1]);
  for (let y = Math.min(...ys) + 0.8 * C; y <= Math.max(...ys) - 0.8 * C; y += 1.3 * C) {
    const xs = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % pts.length];
      if (y1 > y !== y2 > y) xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
    }
    if (xs.length < 2) continue;
    const a = Math.min(...xs) + 1.1 * C;
    const b = Math.max(...xs) - 1.1 * C;
    if (b - a > C) scene.high.push({ k: 'brush', r: Math.round(1.35 * C), pts: [[Math.round(a), Math.round(y)], [Math.round(b), Math.round(y)]], lvl: 1 });
  }
  const inset = pts.map(([x, y]) => {
    const L = Math.hypot(x - edge.cx, y - edge.cy) || 1;
    return [Math.round(x - ((x - edge.cx) / L) * 1.05 * C), Math.round(y - ((y - edge.cy) / L) * 1.05 * C)];
  });
  scene.high.push({ k: 'brush', r: Math.round(1.1 * C), pts: [...inset, inset[0]], lvl: 1 });
  // Halsgraben: weiter draußen, nur auf der Angriffsseite (unten), vor dem Tor in festem Abstand
  const ditch = around(G, (s, L) => lo + 1.9 * C + nz(s, L) * span * 0.6, [gxx, gf.front, 3.4 * C]);
  const dp = ditch.pts;
  const wide = P.rnd(0.95, 1.25);
  const front = (p) => p[1] > ditch.cy && Math.abs(Math.atan2(p[0] - ditch.cx, p[1] - ditch.cy)) < wide;
  // zusammenhängendes Stück: ab der obersten Stelle umlaufen
  let top = 0;
  for (let i = 1; i < dp.length; i++) if (dp[i][1] < dp[top][1]) top = i;
  const run = [];
  for (let k = 0; k < dp.length; k++) {
    const p = dp[(top + k) % dp.length];
    if (front(p)) run.push(p);
    else if (run.length) break;
  }
  if (run.length > 2) {
    scene.dirt.push({ k: 'brush', r: Math.round(1.3 * C), pts: run });
    scene.grounds.push({ k: 'brush', r: Math.round(1.1 * C), pts: run, g: 'gravel' });
  }
  // Brücke über den Graben vor dem Tor
  let by = gf.front + 3.2 * C;
  let rot = 0;
  for (let i = 0; i < run.length - 1; i++) {
    const [x1, y1] = run[i];
    const [x2, y2] = run[i + 1];
    if ((x1 - gxx) * (x2 - gxx) <= 0 && x1 !== x2) {
      by = y1 + ((gxx - x1) * (y2 - y1)) / (x2 - x1);
      rot = Math.round((Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI);
      rot = ((rot % 180) + 180) % 180;
      if (rot > 90) rot -= 180;
      break;
    }
  }
  K.put(G.fl(0), 'bridge', gxx, by - 0.2 * C, rot, { force: true, s: 1.1 });
  return by;
}
