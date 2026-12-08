// Kartenbauer: Siedlungsgenerator. Baut aus wenigen Eckdaten (Größe, Lage, Burg, Straßen, Wohlstand …) eine
// Übersichtskarte einer mittelalterlichen Stadt nach den Regeln echter Städte (siehe docs/settlements.md):
// Stadt am Flussübergang oder unter der Burg, Mauer als Vieleck, das dem Gelände folgt, Tore nur wo Straßen ankommen,
// Hauptstraße als alter Handelsweg von Tor zu Tor, Markt als Aufweitung abseits der Mitte, Gassen als T und Y,
// dichte Bebauung am Markt, Gärten zum Rand, Vorstädte vor den Toren, Gewannflur, Wald erst in einigem Abstand.
// Ergebnis ist eine gewöhnliche Szene: Füllbereiche (Häuser, Wald) füllt danach der Kartenbauer wie sonst auch.
import { CELL, newScene, rng, polyArea, inPoly, simplify, resample, chaikin, bendFor, wallLine, ringAround, marchingSquares } from './mb-geom.js';

/** Eckdaten, die eine KI oder der Dialog wählen kann (mit Voreinstellung). */
export const SETTLE_DEFAULTS = { size: 'medium', site: 'river', castle: 'corner', origin: 'organic', roads: 3, wealth: 0.6, biome: 'meadow' };
export const SETTLE_SIZES = ['village', 'small', 'medium', 'large'];
export const SETTLE_SITES = ['plain', 'river', 'spur'];
export const SETTLE_CASTLES = ['none', 'corner'];
export const SETTLE_ORIGINS = ['organic', 'planted'];

// Halbmesser der ummauerten Stadt (Kartenpixel) und Kartengröße in Feldern je Größe. Übersichtskarte: etwa 5,5 px je
// Meter – 850 px sind rund 150 m, also etwa 7 ha innerhalb der Mauer (kleine Stadt), 1150 px rund 13 ha.
const SIZES = {
  village: { R: 0, cols: 46, rows: 34 },
  small: { R: 820, cols: 56, rows: 42 },
  medium: { R: 1100, cols: 68, rows: 52 },
  large: { R: 1320, cols: 75, rows: 48 },
};

// --- kleine Vektorhelfer ------------------------------------------------------------------------------------------------
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const dirv = (t) => [Math.cos(t), Math.sin(t)];
const R0 = (p) => [Math.round(p[0]), Math.round(p[1])];
const angOf = (v) => Math.atan2(v[1], v[0]);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Nächster Punkt auf einem Linienzug: { p, d, i (Segment), t, tan (Richtung) }. */
function nearestOnLine(pts, q) {
  if (pts.length === 1) return { p: pts[0], d: dist(pts[0], q), i: 0, t: 0, tan: 0 };
  let best = null;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const d = sub(b, a);
    const L2 = d[0] * d[0] + d[1] * d[1] || 1;
    const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]) / L2));
    const p = add(a, mul(d, t));
    const dd = dist(p, q);
    if (!best || dd < best.d) best = { p, d: dd, i: i - 1, t, tan: angOf(d) };
  }
  return best;
}
/** Schnittpunkt zweier Strecken (oder null): { p, s (Anteil auf ab), t (auf cd) }. */
function cross(a, b, c, d) {
  const r = sub(b, a);
  const s = sub(d, c);
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const u = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
  const v = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? { p: add(a, mul(r, u)), s: u, t: v } : null;
}
/** Erster Schnitt eines Linienzugs mit einem (geschlossenen) Vieleck: { p, edge, t } oder null. */
function hitPoly(line, poly) {
  for (let i = 1; i < line.length; i++) {
    let best = null;
    for (let k = 0; k < poly.length; k++) {
      const h = cross(line[i - 1], line[i], poly[k], poly[(k + 1) % poly.length]);
      if (h && (!best || h.s < best.s)) best = { ...h, edge: k };
    }
    if (best) return { p: best.p, edge: best.edge, t: best.t, seg: i - 1 };
  }
  return null;
}
/** Vieleck um d nach außen (d > 0) oder innen (d < 0) versetzt; Ecken auf der Winkelhalbierenden, begrenzt. */
function offsetPoly(pts, d) {
  const n = pts.length;
  const sign = polyArea(pts) > 0 ? 1 : -1;
  return pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n];
    const b = pts[(i + 1) % n];
    const n1 = [(p[1] - a[1]), -(p[0] - a[0])];
    const n2 = [(b[1] - p[1]), -(b[0] - p[0])];
    const l1 = Math.hypot(...n1) || 1;
    const l2 = Math.hypot(...n2) || 1;
    const m = [n1[0] / l1 + n2[0] / l2, n1[1] / l1 + n2[1] / l2];
    const lm = Math.hypot(...m) || 1;
    const k = Math.min(2, 1 / Math.max(0.35, (m[0] / lm) * (n1[0] / l1) + (m[1] / lm) * (n1[1] / l1)));
    return [p[0] + (m[0] / lm) * d * k * sign, p[1] + (m[1] / lm) * d * k * sign];
  });
}
/** Leicht schwingender Linienzug von a nach b (wie ein Weg, der dem Gelände folgt). */
function wobblyLine(P, a, b, amp, n = 6) {
  const d = sub(b, a);
  const L = Math.hypot(...d) || 1;
  const nrm = [-d[1] / L, d[0] / L];
  const ph1 = P.rnd(0, 6.28);
  const ph2 = P.rnd(0, 6.28);
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const o = (i === 0 || i === n ? 0 : 1) * amp * L * (0.7 * Math.sin(Math.PI * t * 1.3 + ph1) + 0.3 * Math.sin(Math.PI * t * 3.1 + ph2)) * Math.sin(Math.PI * t);
    pts.push(add(add(a, mul(d, t)), mul(nrm, o)));
  }
  return chaikin(pts, false, 2);
}

/**
 * Siedlung erzeugen. p: Eckdaten (siehe SETTLE_DEFAULTS), o: { seed, uid(), mod: MODULES aus mb-assets.js }.
 * Liefert die Szene (Übersichtsmaßstab); Füllbereiche sind angelegt, aber noch leer.
 */
export function generateSettlement(params = {}, o = {}) {
  const p = { ...SETTLE_DEFAULTS, ...params };
  const size = SIZES[p.size] ? p.size : 'medium';
  const S = SIZES[size];
  const P = rng((o.seed ?? 1) >>> 0);
  const uid = o.uid || (() => `s${Math.floor(P.R() * 1e9).toString(36)}`);
  const MOD = o.mod || {};
  const scene = newScene(S.cols, S.rows, p.biome || 'meadow');
  scene.seed = (o.seed ?? 1) >>> 0;
  scene.scale = 'overview';
  const W = S.cols * CELL;
  const H = S.rows * CELL;
  const wealth = Math.max(0, Math.min(1, Number.isFinite(Number(p.wealth)) && p.wealth !== '' && p.wealth !== null ? Number(p.wealth) : 0.5));
  const nRoads = Math.max(2, Math.min(5, Math.round(Number(p.roads) || 3)));
  const village = size === 'village';
  const R = village ? 520 : S.R;
  const site = SETTLE_SITES.includes(p.site) ? p.site : 'river';
  const castle = !village && p.castle !== 'none';
  const planted = p.origin === 'planted';
  // Gebäude und ihr ungefährer Halbmesser (gegen Überlappung beim Platzieren)
  const FOOT = { church: 150, townHall: 115, marketHall: 125, keepGreat: 125, barn: 95, stable: 95, windmill: 75, houseThatch: 60, houseTile: 60, castleHall: 120, castleChapel: 85, castleStable: 115, castleKitchen: 75, castleBarracks: 110, castleSmithy: 70, gatehouse: 100, barbican: 95, shellTower: 60, postern: 35, wallStairs: 70, stoneBridge: 150 };
  const placed = []; // [x, y, Halbmesser]
  const put = (t, at, rot = 0, s = 1) => {
    if (FOOT[t]) placed.push([at[0], at[1], FOOT[t] * s]);
    scene.objects.push({ id: uid(), t, x: Math.round(at[0]), y: Math.round(at[1]), rot: Math.round(((rot % 360) + 360) % 360), s, v: Math.floor(P.R() * 1e6) });
  };
  const freeOf = (q, r) => placed.every(([x, y, pr]) => Math.hypot(x - q[0], y - q[1]) > pr + r);
  const usedWalls = new Set(); // Mauerstücke, auf denen schon ein Teil sitzt
  const faceRot = (out) => (Math.atan2(out[0], -out[1]) * 180) / Math.PI;

  // --- 1. Lage: Kern, Hauptachse, Burgseite, Fluss -------------------------------------------------------------------
  const A = [W * P.rnd(0.44, 0.56), H * P.rnd(0.44, 0.56)];
  const axis = P.rnd(-0.5, 0.5) + (W > H ? 0 : Math.PI / 2); // Hauptstraße eher längs der Karte
  // Burg und Fluss liegen auf derselben Seite quer zur Hauptachse (Burg am Fluss bzw. auf dem Sporn über der Schleife)
  const side = axis + (P.R() < 0.5 ? 1 : -1) * Math.PI / 2 + P.rnd(-0.45, 0.45);
  const C = castle ? add(A, mul(dirv(side), R * 0.9)) : null;
  const Rc = Math.max(260, R * P.rnd(0.24, 0.29)); // mindestens so groß, dass Torhaus und Burggebäude Platz haben
  let river = null;
  const riverR = 74;
  if (site === 'river' || site === 'spur') {
    const t = side + Math.PI / 2; // Flussrichtung
    const reach = Math.hypot(W, H);
    let pts;
    if (site === 'spur' && C) {
      // Schleife um den Burgsporn: der Fluss biegt außen um die Burg herum
      const loop = [];
      const rr = Rc * 2.1;
      for (let k = -3; k <= 3; k++) loop.push(add(C, mul(dirv(side + k * 0.48), rr * (1 + 0.06 * Math.sin(k * 1.7)))));
      pts = [add(loop[0], mul(dirv(side - Math.PI / 2 - 0.5), reach)), ...loop, add(loop.at(-1), mul(dirv(side + Math.PI / 2 + 0.5), reach))];
    } else {
      const mid = add(A, mul(dirv(side), R * (castle ? 1.32 : 1.18)));
      pts = [add(mid, mul(dirv(t), -reach)), mid, add(mid, mul(dirv(t), reach))];
    }
    // mäandern lassen
    const raw = resample(pts, 260, false).map((q, i) => add(q, mul(dirv(P.rnd(0, 6.28)), i ? P.rnd(0, 70) : 0)));
    river = chaikin(raw, false, 3).filter((q) => q[0] > -300 && q[1] > -300 && q[0] < W + 300 && q[1] < H + 300).map(R0);
    if (river.length > 1) scene.water.push({ k: 'brush', r: riverR, pts: river });
    else river = null;
  }
  const nearRiver = (q, m = 0) => river && nearestOnLine(river, q).d < riverR + m;

  // --- 2. Mauerring als Vieleck ----------------------------------------------------------------------------------------
  // Straßenrichtungen zuerst: dort braucht die Mauer ein Tor mitten in einem Mauerstück, keine Ecke
  const roadAng = [axis, axis + Math.PI + P.rnd(-0.35, 0.35)];
  for (let k = 0; roadAng.length < nRoads && k < 300; k++) {
    const a = P.rnd(0, 6.283);
    // nicht in die Burg und nicht zu dicht an eine andere Straße
    if (castle && Math.abs(wrap(a - side)) < 0.9) continue;
    if (roadAng.some((b) => Math.abs(wrap(a - b)) < 0.75)) continue;
    roadAng.push(a);
  }
  let townPoly = null;
  if (!village) {
    const ph = [P.rnd(0, 6.28), P.rnd(0, 6.28), P.rnd(0, 6.28)];
    const stretch = P.rnd(0.12, 0.3);
    const rad = (t) => R * (1 + stretch * Math.cos(t - axis) ** 2 - stretch / 2) * (1 + 0.08 * Math.sin(2 * t + ph[0]) + 0.05 * Math.sin(3 * t + ph[1]) + 0.035 * Math.sin(5 * t + ph[2]));
    const pts = [];
    let t = P.rnd(0, 6.28);
    const t0 = t;
    while (t < t0 + 2 * Math.PI - 0.05) {
      let a = t;
      // Ecken nicht vor einer Straße: dort soll mitten im Mauerstück das Tor sitzen
      for (const b of roadAng) {
        const w = 190 / rad(b);
        if (Math.abs(wrap(a - b)) < w) a = b + Math.sign(wrap(a - b) || 1) * w;
      }
      let q = add(A, mul(dirv(a), rad(a)));
      // am Fluss folgt die Mauer dem Ufer
      for (let k = 0; k < 12 && nearRiver(q, 90); k++) q = add(q, mul(sub(A, q), 0.06));
      pts.push(q);
      t += P.rnd(200, 520) / rad(t);
    }
    // Punkte, die beim Ausweichen vor Straßen und Fluss zusammengerückt sind, zusammenfassen (auch Ende an Anfang)
    townPoly = pts.filter((q, i) => dist(q, pts[(i + 1) % pts.length]) > 60);
    // sehr selten bleibt zu wenig übrig: dann ein schlichtes Vieleck
    if (townPoly.length < 6) townPoly = Array.from({ length: 10 }, (_, i) => add(A, mul(dirv(t0 + (i / 10) * 2 * Math.PI), rad(t0 + (i / 10) * 2 * Math.PI))));
    if (polyArea(townPoly) < 0) townPoly.reverse();
  }

  // --- 3. Burg an der Ecke: eigener Ring, die Stadtmauer schließt an ---------------------------------------------------
  let castlePoly = null;
  let townChain = townPoly ? [...townPoly, townPoly[0]] : null; // offener Zug der Stadtmauer
  let interior = townPoly;
  if (castle && townPoly) {
    const n = Rc < 300 ? 5 : P.int(2) + 5;
    castlePoly = Array.from({ length: n }, (_, i) => {
      const a = side + (i / n) * 2 * Math.PI + P.rnd(-0.18, 0.18);
      return R0(add(C, mul(dirv(a), Rc * P.rnd(0.85, 1.15))));
    });
    if (polyArea(castlePoly) < 0) castlePoly.reverse();
    // Stadtmauer-Ecken im Burgbereich fallen weg; die Lücke schließt die Burg
    const inside = townPoly.map((q) => dist(q, C) < Rc * 1.25 || inPoly(castlePoly, q[0], q[1]));
    if (!inside.some(Boolean)) {
      let k = 0;
      townPoly.forEach((q, i) => dist(q, C) < dist(townPoly[k], C) && (k = i));
      inside[k] = true;
    }
    const nT = townPoly.length;
    let start = inside.findIndex((v, i) => v && !inside[(i + 1) % nT]); // letzter Burgpunkt vor dem freien Stück
    start = (start + 1) % nT;
    const chain = [];
    for (let i = start; !inside[i % nT] && chain.length < nT; i++) chain.push(townPoly[i % nT]);
    const nearestC = (q) => castlePoly.reduce((bi, c, i) => (dist(c, q) < dist(castlePoly[bi], q) ? i : bi), 0);
    const ca = nearestC(chain[0]);
    let cb = nearestC(chain.at(-1));
    if (cb === ca) cb = (ca + 1) % castlePoly.length;
    townChain = [castlePoly[ca], ...chain, castlePoly[cb]];
    // Stadtfläche: Mauerzug plus die stadtseitigen Burgmauern
    const ringPath = (from, to, step) => {
      const out = [];
      for (let i = from; ; i = (i + step + castlePoly.length) % castlePoly.length) {
        out.push(castlePoly[i]);
        if (i === to || out.length > castlePoly.length) break;
      }
      return out;
    };
    const fwd = ringPath(cb, ca, 1);
    const back = ringPath(cb, ca, -1);
    const meanD = (l) => l.reduce((s, q) => s + dist(q, A), 0) / l.length;
    const inner = meanD(fwd) < meanD(back) ? fwd : back;
    interior = [...townChain, ...inner.slice(1, -1)];
  }

  // --- 4. Mauern, Tore, Türme ------------------------------------------------------------------------------------------
  const kind = wealth < 0.22 ? 'palisade' : 'rampart';
  const wallsOf = (pts, closed, k0) => {
    const out = [];
    const n = pts.length;
    for (let i = 0; i < n - (closed ? 0 : 1); i++) {
      const a = R0(pts[i]);
      const b = R0(pts[(i + 1) % n]);
      const w = { id: uid(), x1: a[0], y1: a[1], x2: b[0], y2: b[1], kind };
      // manche Mauerstücke sind leicht gebogen (dem Gelände nach), die meisten gerade
      if (k0 && P.R() < 0.4) {
        const prev = closed || i > 0 ? pts[(i - 1 + n) % n] : a;
        const bend = bendFor(a, b, angOf(sub(b, prev))) * k0;
        if (Math.abs(bend) >= 2) w.bend = Math.round(bend * 10) / 10;
      }
      out.push(w);
    }
    return out;
  };
  const town = townChain ? wallsOf(townChain.slice(0, castlePoly ? undefined : -1), !castlePoly, 0.35) : [];
  const keepWalls = castlePoly ? wallsOf(castlePoly, true, 0).map((w) => ({ ...w, kind: 'rampart' })) : [];
  scene.walls.push(...town, ...keepWalls);
  /** Punkt, Richtung und Feindseite (weg von center) auf einer Mauer an der Stelle frac. */
  const along = (w, frac, center) => {
    const pts = wallLine(w, 4);
    const len = [0];
    for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + dist(pts[i], pts[i - 1]));
    const s = Math.max(0, Math.min(1, frac)) * len.at(-1);
    const i = Math.max(1, len.findIndex((v) => v >= s));
    const q = pts[i];
    const d = sub(pts[i], pts[i - 1]);
    const L = Math.hypot(...d) || 1;
    let out = [-d[1] / L, d[0] / L];
    if ((q[0] - center[0]) * out[0] + (q[1] - center[1]) * out[1] < 0) out = [-out[0], -out[1]];
    return { p: q, tan: angOf(d), out, L: len.at(-1) };
  };
  const onWall = (t, w, frac, center, s = 1) => {
    usedWalls.add(w);
    const a = along(w, frac, center);
    const off = (MOD[t]?.off || 0) * s;
    put(t, add(a.p, mul(a.out, off)), faceRot(a.out), s);
    return a;
  };

  // Straßen von außen: vom Kartenrand zum Tor. Das Tor sitzt dort, wo die Straße die Mauer kreuzt.
  const edgePoint = (a) => {
    const d = dirv(a);
    const tx = d[0] > 0 ? (W + 60 - A[0]) / d[0] : d[0] < 0 ? (-60 - A[0]) / d[0] : 1e9;
    const ty = d[1] > 0 ? (H + 60 - A[1]) / d[1] : d[1] < 0 ? (-60 - A[1]) / d[1] : 1e9;
    return add(A, mul(d, Math.min(tx, ty)));
  };
  const gates = []; // { p, out, wall, main, road (äußerer Zug) }
  const roadsOut = [];
  roadAng.forEach((a, i) => {
    const E = edgePoint(a);
    const line = wobblyLine(P, E, A, 0.06, 8);
    if (village || !townPoly) {
      roadsOut.push({ pts: line, main: i < 2 });
      return;
    }
    const hit = hitPoly(line, interior);
    if (!hit) return;
    // Mauerstück der Stadtmauer, auf dem der Schnittpunkt liegt
    let w = null;
    let bd = Infinity;
    for (const q of town) {
      const nd = nearestOnLine(wallLine(q, 8), hit.p).d;
      if (nd < bd) (bd = nd), (w = q);
    }
    if (!w || bd > 40) return;
    const pts = wallLine(w, 4);
    const nn = nearestOnLine(pts, hit.p);
    const L = pts.slice(1).reduce((s, q, k) => s + dist(q, pts[k]), 0);
    let s = pts.slice(1, nn.i + 1).reduce((acc, q, k) => acc + dist(q, pts[k]), 0) + dist(pts[nn.i], nn.p);
    const margin = i < 2 && wealth > 0.35 ? 149 : 134;
    if (L < 2 * margin) return;
    s = Math.max(margin, Math.min(L - margin, s));
    const g = along(w, s / L, A);
    const outside = line.slice(0, hit.seg + 1).concat([g.p]);
    roadsOut.push({ pts: outside, main: i < 2 });
    gates.push({ p: g.p, out: g.out, tan: g.tan, wall: w, frac: s / L, main: i < 2, a });
  });
  // Tore: Hauptstraße mit Torhaus (wohlhabend auch mit Barbakane), sonst einfache Tore
  for (const g of gates) {
    if (g.main && wealth > 0.35) {
      onWall('gatehouse', g.wall, g.frac, A);
      if (g.main && wealth > 0.75 && g === gates[0] && MOD.barbican) {
        const k = 34 + (MOD.barbican.depth || 90) - 4;
        put('barbican', add(g.p, mul(g.out, k)), faceRot(g.out));
      }
    } else {
      let a = g.tan;
      while (a > Math.PI / 2) a -= Math.PI;
      while (a <= -Math.PI / 2) a += Math.PI;
      scene.openings.push({ id: uid(), k: 'gate', x: Math.round(g.p[0]), y: Math.round(g.p[1]), a: Math.round(a * 1000) / 1000, w: 140 });
    }
  }
  // Türme: an den Ecken stehen sie von selbst; dazu Schalentürme auf langen Stücken der offenen Feldseite, wenige zum
  // Fluss hin, große Rundtürme an ein paar Ecken
  for (const w of town) {
    const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
    const mid = along(w, 0.5, A);
    if (gates.some((g) => g.wall === w) || L < 380 || nearRiver(mid.p, 260)) continue;
    if (P.R() < 0.45 + wealth * 0.4) onWall('shellTower', w, P.rnd(0.4, 0.6), A, 0.85);
    else if (P.R() < 0.4) onWall('wallStairs', w, P.rnd(0.3, 0.7), A);
  }
  if (townPoly && wealth > 0.45) {
    const corners = (castlePoly ? townChain.slice(1, -1) : townPoly).filter((q) => !nearRiver(q, 200));
    for (let i = 0, n = Math.round(1 + wealth * 2); i < n && corners.length; i++) put('towerBig', corners.splice(P.int(corners.length), 1)[0], 0, 0.72);
  }
  // Pforte zum Fluss
  if (river && town.length) {
    const cand = town.filter((w) => !gates.some((g) => g.wall === w) && !usedWalls.has(w) && nearRiver(along(w, 0.5, A).p, 340) && Math.hypot(w.x2 - w.x1, w.y2 - w.y1) > 200);
    if (cand.length) onWall('postern', P.pick(cand), 0.5, A);
  }

  // --- 5. Hauptstraße, Markt, Nebenstraßen, Gassen ----------------------------------------------------------------------
  const roads = [];
  const lanes = [];
  const main = gates.filter((g) => g.main);
  // Markt: auf der Hauptachse, aus der Mitte zum Ursprung hin gerückt (Burg bzw. Fluss)
  const toward = castle ? C : river ? nearestOnLine(river, A).p : add(A, dirv(axis + 1));
  const M = add(A, mul(dirv(angOf(sub(toward, A))), R * P.rnd(0.18, 0.32)));
  const bend = (a, b, k = 0.05) => wobblyLine(P, a, b, k, 5);
  if (!village && main.length) {
    for (const g of main) roads.push({ r: 36, pts: [...bend(g.p, M, 0.06)] });
  } else if (village) {
    roadsOut.forEach((r) => (r.pts = r.pts.slice(0, -1).concat([M])));
  }
  // Flussquerungen: die Brücke folgt der Straße (schräg über den Fluss ist erlaubt, höchstens 35°); über der Brücke
  // läuft die Straße gerade, davor und danach schwenkt sie in weiten Bögen ein – keine Knicke
  if (river) {
    const HALF = 190; // halbe Brückenlänge samt Rampen
    const LEAD = 260; // gerade Anfahrt vor und hinter der Brücke
    for (const r of roadsOut) {
      let h = null;
      let seg = -1;
      for (let i = 1; i < r.pts.length && !h; i++) {
        for (let k = 1; k < river.length && !h; k++) h = cross(r.pts[i - 1], r.pts[i], river[k - 1], river[k]);
        if (h) seg = i - 1;
      }
      if (!h) continue;
      const d0 = angOf(sub(r.pts[seg + 1], r.pts[seg]));
      let nrm = nearestOnLine(river, h.p).tan + Math.PI / 2;
      if (Math.cos(nrm - d0) < 0) nrm += Math.PI;
      const dirA = nrm + Math.max(-0.6, Math.min(0.6, wrap(d0 - nrm)));
      const dv = dirv(dirA);
      const keep = (q) => dist(q, h.p) > HALF + LEAD + 160;
      const before = r.pts.slice(0, seg + 1).filter(keep);
      const after = r.pts.slice(seg + 1).filter(keep);
      if (!before.length) before.push(r.pts[0]);
      if (!after.length) after.push(r.pts.at(-1));
      const bridge = [sub(h.p, mul(dv, HALF + LEAD)), sub(h.p, mul(dv, HALF)), add(h.p, mul(dv, HALF)), add(h.p, mul(dv, HALF + LEAD))];
      // Bögen: die Übergänge glätten, das gerade Stück über die Brücke bleibt
      const lead = chaikin([...before, bridge[0], bridge[1]], false, 3);
      const tail = chaikin([bridge[2], bridge[3], ...after], false, 3);
      r.pts = [...lead.slice(0, -1), bridge[1], bridge[2], ...tail.slice(1)];
      put('stoneBridge', h.p, (dirA * 180) / Math.PI + 90, 1.2);
    }
  }
  // Marktform: gegründete Städte haben einen Platz, gewachsene eine Straßenaufweitung oder einen Trichter
  const mainTan = main.length >= 2 ? angOf(sub(main[1].p, main[0].p)) : axis;
  const marketShape = planted ? 'square' : P.R() < 0.6 ? 'street' : 'funnel';
  if (!village) {
    if (marketShape === 'square') roads.push({ r: 150, pts: [M] });
    else if (marketShape === 'street') {
      const half = R * P.rnd(0.16, 0.24);
      roads.push({ r: 95, pts: [add(M, mul(dirv(mainTan), -half)), add(M, mul(dirv(mainTan), half))] });
    } else roads.push({ r: 85, pts: [add(M, mul(dirv(mainTan), -R * 0.12)), add(M, mul(dirv(mainTan + 2.2), R * 0.12)), add(M, mul(dirv(mainTan - 2.2), R * 0.12)), add(M, mul(dirv(mainTan), -R * 0.12))] });
  }
  // übrige Tore münden als T in die Hauptstraße
  const mainLine = roads.length ? roads[0].pts.slice().reverse().concat(roads[1]?.pts || []) : [M];
  for (const g of gates.filter((q) => !q.main)) {
    const tgt = nearestOnLine(mainLine, add(g.p, mul(sub(M, g.p), 0.6))).p;
    roads.push({ r: 28, pts: bend(g.p, tgt, 0.07) });
  }
  // Burg: Tor zur Stadt, Zuweg zum Markt
  let castleGate = null;
  if (castlePoly) {
    let best = null;
    // stadtseitig (Mitte des Stücks näher an der Stadt als die Burgmitte), davon das längste
    for (const w of keepWalls) {
      const m = along(w, 0.5, C);
      const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
      if (dist(m.p, A) < dist(C, A) && L > 205 && (!best || L > best.L)) best = { w, L, m };
    }
    if (best) {
      castleGate = best;
      onWall('gatehouse', best.w, 0.5, C);
      const out = best.m.out;
      roads.push({ r: 28, pts: bend(add(best.m.p, mul(out, 40)), nearestOnLine(mainLine, add(best.m.p, mul(out, 300))).p, 0.12) });
    }
  }
  // Gassen: von den Straßen abzweigend, krumm, manche enden blind; gegründete Städte bekommen Parallelstraßen
  const inner = interior ? offsetPoly(interior, -95) : null;
  const inside = (q) => (inner ? inPoly(inner, q[0], q[1]) : dist(q, M) < R * 0.9);
  const grow = (from, a, maxLen, r) => {
    const pts = [from];
    let q = from;
    let ang = a;
    const step = 60;
    for (let L = 0; L < maxLen; L += step) {
      ang += P.rnd(-0.18, 0.18);
      const nq = add(q, mul(dirv(ang), step));
      if (!inside(nq) || (castlePoly && inPoly(offsetPoly(castlePoly, 110), nq[0], nq[1]))) break;
      pts.push(nq);
      q = nq;
    }
    if (pts.length > 2) lanes.push({ r, pts: chaikin(pts, false, 1) });
    return pts;
  };
  if (!village) {
    const trunks = roads.filter((r) => r.r <= 40 && r.pts.length > 1);
    if (planted) {
      // Parallelstraßen zur Hauptstraße und Querstraßen in regelmäßigem, aber nicht starrem Abstand
      for (const sgn of [1, -1]) {
        const off = sgn * P.rnd(230, 300);
        const base = add(M, mul(dirv(mainTan + Math.PI / 2), off));
        grow(base, mainTan, R * 1.6, 26);
        grow(base, mainTan + Math.PI, R * 1.6, 26);
      }
      for (let s = -R; s <= R; s += P.rnd(300, 420)) {
        const base = add(M, mul(dirv(mainTan), s));
        grow(base, mainTan + Math.PI / 2, R * 0.8, 20);
        grow(base, mainTan - Math.PI / 2, R * 0.8, 20);
      }
    } else {
      for (const tr of trunks) {
        const pts = resample(tr.pts, 20, false);
        const L = pts.length * 20;
        for (let s = P.rnd(140, 260); s < L - 120; s += P.rnd(180, 340)) {
          const i = Math.min(pts.length - 2, Math.floor(s / 20));
          const ta = angOf(sub(pts[i + 1], pts[i]));
          for (const sgn of [1, -1]) {
            if (P.R() < 0.35) continue;
            const q = pts[i];
            if (dist(q, M) < 140) continue; // nicht mitten aus dem Markt
            const len = R * P.rnd(0.25, 0.65) * (P.R() < 0.18 ? 0.4 : 1); // ab und zu eine Sackgasse
            grow(add(q, mul(dirv(ta + sgn * Math.PI / 2), tr.r + 6)), ta + sgn * (Math.PI / 2 + P.rnd(-0.55, 0.55)), len, P.R() < 0.3 ? 22 : 18);
          }
        }
      }
    }
    // Wallgasse: stückweise innen an der Mauer entlang
    if (inner) {
      const ring = resample([...offsetPoly(interior, -70), offsetPoly(interior, -70)[0]], 30, false);
      let run = [];
      const flush = () => (run.length > 6 && scene.paths.push({ k: 'brush', r: 11, pts: chaikin(run, false, 1).map(R0) }), (run = []));
      for (const q of ring) {
        if (P.R() < 0.04) flush();
        if (castlePoly && inPoly(offsetPoly(castlePoly, 90), q[0], q[1])) flush();
        else run.push(q);
      }
      flush();
    }
  }

  // --- 6. Besondere Gebäude ----------------------------------------------------------------------------------------------
  const allStreets = () => [...roads, ...lanes, ...roadsOut.map((r) => ({ r: r.main ? 34 : 26, pts: r.pts }))];
  const clear = (q, m) => allStreets().every((st) => st.pts.length < 2 ? dist(st.pts[0], q) > st.r + m : nearestOnLine(st.pts, q).d > st.r + m);
  // freie Stelle nahe from: erst eng, dann immer weiter ausgreifend und zuletzt mit weniger Abstand
  const spot = (from, around, m, tries = 60, r = 110) => {
    for (const [k0, mm, rr] of [[1, m, r], [2, m, r], [3.2, m * 0.6, r * 0.75]]) {
      for (let k = 0; k < tries; k++) {
        const q = add(from, mul(dirv(P.rnd(0, 6.28)), around * k0 * (0.6 + k / tries)));
        if (inside(q) && clear(q, mm) && freeOf(q, rr)) return q;
      }
    }
    return null;
  };
  if (!village) {
    // Markt: Rathaus am Rand des Platzes, Brunnen, Stände; Kirche einen Block abseits mit Kirchhof
    const hall = spot(M, 170, 40, 60, 115);
    if (hall) put('townHall', hall, (mainTan * 180) / Math.PI + P.rnd(-5, 5));
    put('well', add(M, mul(dirv(mainTan + 1.2), 40)), 0, 0.32);
    for (let i = 0, n = 4 + Math.round(wealth * 6); i < n; i++) put('stall', add(M, add(mul(dirv(mainTan), P.rnd(-120, 120)), mul(dirv(mainTan + Math.PI / 2), P.rnd(-45, 45)))), (mainTan * 180) / Math.PI + P.rnd(-12, 12), 0.32);
    const church = spot(add(M, mul(dirv(mainTan + Math.PI / 2 * (P.R() < 0.5 ? 1 : -1)), R * 0.25)), 120, 60, 60, 150);
    if (church) put('church', church, P.rnd(-8, 8));
    if (wealth > 0.55 && size !== 'small') {
      const mh = spot(M, 260, 50, 60, 125);
      if (mh) put('marketHall', mh, (mainTan * 180) / Math.PI);
    }
  } else {
    const ch = spot(M, 120, 50, 60, 115);
    if (ch) put('church', ch, P.rnd(-8, 8), 0.75);
    put('well', add(M, [30, 30]), 0, 0.32);
  }
  // Burg ausbauen: Bergfried auf der Feindseite, Gebäude innen an der Mauer
  if (castlePoly) {
    const away = dirv(angOf(sub(C, A)));
    put('keepGreat', add(C, mul(away, Rc * 0.28)), P.rnd(-10, 10), Rc > 300 ? 0.85 : 0.72);
    const free = keepWalls.filter((w) => w !== castleGate?.w).sort((a, b) => Math.hypot(b.x2 - b.x1, b.y2 - b.y1) - Math.hypot(a.x2 - a.x1, a.y2 - a.y1));
    const bld = ['castleHall', 'castleChapel', 'castleStable', 'castleKitchen', 'castleBarracks'];
    free.slice(0, bld.length).forEach((w, i) => {
      const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
      const s = Math.min(1, (L - 90) / 260);
      if (s > 0.55) onWall(bld[i], w, 0.5, C, Math.round(s * 100) / 100);
    });
    put('well', add(C, mul(away, -Rc * 0.25)), 0, 0.32);
    for (const q of castlePoly.filter(() => P.R() < 0.4)) put('towerBig', q, 0, 0.8);
    // Hügel unter der Burg (Sporn), Graben in der Ebene
    if (site === 'spur') {
      scene.high.push({ k: 'brush', r: 150, lvl: 1, pts: [...castlePoly, castlePoly[0]].map((q) => R0(add(C, mul(sub(q, C), 0.85)))) });
      scene.high.push({ k: 'brush', r: Rc * 0.9, lvl: 1, pts: [R0(C), R0(add(C, mul(away, Rc * 0.8)))] });
    } else if (wealth > 0.5 && !river) {
      // Wassergraben nur in der Ebene ohne Fluss (am Fluss schützt das Wasser selbst)
      const ring = ringAround(keepWalls, keepWalls[0], 120);
      if (ring) {
        // nur der Teil des Grabens außerhalb der Stadt
        const parts = [];
        let run = [];
        for (const q of ring) {
          if (inPoly(interior, q[0], q[1])) (run.length > 2 && parts.push(run), (run = []));
          else run.push(q);
        }
        if (run.length > 2) parts.push(run);
        for (const part of parts) scene.water.push({ k: 'brush', r: 42, pts: part.map(R0) });
      }
    }
  }

  // --- 7. Häuser: dicht am Markt, lockerer zum Rand ------------------------------------------------------------------------
  const fills = [];
  if (interior) {
    const inset = offsetPoly(interior, -40).map(R0);
    // Kern: Kreis um den Markt, an der Mauer abgeschnitten
    const core = [];
    for (let k = 0; k < 24; k++) {
      let q = add(M, mul(dirv((k / 24) * 2 * Math.PI), R * 0.55));
      for (let j = 0; j < 20 && !inPoly(inset, q[0], q[1]); j++) q = add(q, mul(sub(M, q), 0.08));
      core.push(R0(q));
    }
    fills.push({ kind: 'houses', density: 1.25 + wealth * 0.4, size: 1, angle: Math.round((mainTan * 180) / Math.PI), shape: { k: 'poly', pts: core } });
    fills.push({ kind: 'houses', density: 0.75 + wealth * 0.3, size: 1, angle: Math.round((mainTan * 180) / Math.PI + 90), shape: { k: 'poly', pts: inset } });
  } else {
    // Dorf: Höfe (Wohnhaus und Scheune) beiderseits der Hauptstraße (Straßendorf), bei mehreren Straßen auch an
    // deren Anfang (Haufendorf); in der Mitte Kirche und Dorfbrunnen
    const lines = roadsOut.slice(0, nRoads > 2 ? 3 : 2).map((r) => resample(r.pts, 20, false));
    const farmAt = []; // gesetzte Höfe: Abstand halten
    const wet = (q, m) => nearRiver(q, m) || (river && roadsOut.some((r) => r.pts.some((rp, k) => k && cross(r.pts[k - 1], rp, ...nearestOnLine(river, rp).d < 200 ? [river[nearestOnLine(river, rp).i], river[nearestOnLine(river, rp).i + 1]] : [[0, 0], [0, 0]]) && dist(rp, q) < 260)));
    for (const line of lines) {
      // vom Dorfkern aus nach außen
      const pts = dist(line[0], M) < dist(line.at(-1), M) ? line : line.slice().reverse();
      for (let s = P.rnd(130, 180); s < pts.length * 20 && s < 900; s += P.rnd(120, 170)) {
        const i = Math.min(pts.length - 2, Math.floor(s / 20));
        const t = angOf(sub(pts[i + 1], pts[i]));
        for (const sg of [1, -1]) {
          if (P.R() < 0.2) continue;
          const nrm = dirv(t + (sg * Math.PI) / 2);
          const house = add(pts[i], mul(nrm, 58));
          const barn = add(pts[i], mul(nrm, 128 + P.rnd(-8, 14)));
          if (wet(house, 150) || wet(barn, 160) || farmAt.some((q) => dist(q, house) < 115) || dist(house, M) < 90 || !freeOf(house, 50) || !freeOf(barn, 80)) continue;
          farmAt.push(house);
          // Giebel zur Straße, Scheune quer dahinter
          put(P.pick(['houseThatch', 'houseTile', 'houseThatch']), house, (t * 180) / Math.PI + 90 + P.rnd(-6, 6), 0.5);
          put(P.R() < 0.7 ? 'barn' : 'stable', barn, (t * 180) / Math.PI + P.rnd(-8, 8), 0.5);
          if (P.R() < 0.35) put('haystack', add(barn, mul(dirv(t), P.R() < 0.5 ? 70 : -70)), 0, 0.45);
        }
      }
    }
    // Gärten und Obstbäume zwischen den Höfen
    fills.push({ kind: 'trees', density: 0.35, shape: { k: 'ellipse', cx: Math.round(M[0]), cy: Math.round(M[1]), rx: 520, ry: 420 } });
  }
  // Vorstädte vor den Toren der Hauptstraßen
  for (const g of gates.filter((q) => q.main || P.R() < 0.4)) {
    const len = P.rnd(260, 480);
    const c = add(g.p, mul(g.out, 90 + len / 2));
    if (nearRiver(c, 200) || !(c[0] > 200 && c[1] > 200 && c[0] < W - 200 && c[1] < H - 200)) continue;
    const ang = (angOf(g.out) * 180) / Math.PI;
    fills.push({ kind: 'houses', density: 0.5, size: 0.95, angle: Math.round(ang), shape: { k: 'poly', pts: [[-len / 2, -150], [len / 2, -150], [len / 2, 150], [-len / 2, 150]].map(([x, y]) => R0(add(c, add(mul(g.out, x), mul([-g.out[1], g.out[0]], y))))) } });
  }

  // --- 8. Umland: Wald am Rand, Gewannflur, Höfe, Mühle ------------------------------------------------------------------
  const townOut = interior ? offsetPoly(interior, 210) : null;
  const inMap = (q, m = 0) => q[0] > m && q[1] > m && q[0] < W - m && q[1] < H - m;
  // Wald und Haine bleiben der Stadt, der Burg und dem Dorfkern fern (Gärten, Wiesen und Äcker liegen dazwischen)
  const nearTown = (q) => (interior && inPoly(offsetPoly(interior, 330), q[0], q[1])) || (C && dist(q, C) < Rc * 2.4) || (village && dist(q, M) < 760);
  const ellipseClear = (sh) => {
    for (let k = 0; k <= 16; k++) {
      const q = k === 16 ? [sh.cx, sh.cy] : [sh.cx + Math.cos((k / 16) * 6.283) * sh.rx, sh.cy + Math.sin((k / 16) * 6.283) * sh.ry];
      if (inMap(q, -1) && nearTown(q)) return false;
    }
    return true;
  };
  // Wald: an den Kartenrändern, nicht vor den Straßen
  const forests = [];
  for (let i = 0, n = 6 + P.int(4); i < n; i++) {
    const e = P.int(4);
    const t = P.rnd(0.05, 0.95);
    const q = [[t * W, -40], [W + 40, t * H], [t * W, H + 40], [-40, t * H]][e];
    if (roadsOut.some((r) => nearestOnLine(r.pts, q).d < 260)) continue;
    const along = e % 2 === 0;
    const sh = { k: 'ellipse', cx: Math.round(q[0]), cy: Math.round(q[1]), rx: Math.round(along ? P.rnd(450, 900) : P.rnd(260, 520)), ry: Math.round(along ? P.rnd(260, 520) : P.rnd(450, 900)) };
    if (!ellipseClear(sh)) continue;
    forests.push(sh);
    fills.push({ kind: P.R() < 0.3 ? 'mixed' : 'trees', density: P.rnd(1.05, 1.3), shape: sh });
  }
  // ein paar Haine in der Flur (vor dem Aufteilen in Gewanne, damit die Äcker um sie herum laufen)
  for (let i = 0, n = 2 + P.int(3), k = 0; i < n && k < 40; k++) {
    const q = [P.rnd(W * 0.08, W * 0.92), P.rnd(H * 0.08, H * 0.92)];
    if (nearRiver(q, 160) || roadsOut.some((r) => nearestOnLine(r.pts, q).d < 200)) continue;
    const sh = { k: 'ellipse', cx: Math.round(q[0]), cy: Math.round(q[1]), rx: Math.round(P.rnd(130, 240)), ry: Math.round(P.rnd(100, 190)) };
    if (!ellipseClear(sh)) continue;
    forests.push(sh);
    fills.push({ kind: P.R() < 0.5 ? 'trees' : 'mixed', density: 1, shape: sh });
    i++;
  }
  // Einzelhöfe in der Flur an einer Straße – nicht am Fluss, nicht auf Brücken, nicht dicht an anderen Gebäuden; vor
  // dem Aufteilen in Gewanne, damit kein Acker unter ihnen liegt
  for (let i = 0, n = 2 + P.int(3), k = 0; i < n && k < 30 && roadsOut.length; k++) {
    const r = P.pick(roadsOut);
    const q = r.pts[Math.floor(r.pts.length * P.rnd(0.2, 0.55))];
    if (!q || !inMap(q, 260) || (townOut && inPoly(townOut, q[0], q[1])) || (village && dist(q, M) < 1000) || nearRiver(q, 280)) continue;
    const tn = nearestOnLine(r.pts, q);
    const off = add(q, mul(dirv(tn.tan + Math.PI / 2 * (P.R() < 0.5 ? 1 : -1)), 100));
    if (nearRiver(off, 220) || !freeOf(off, 260) || forests.some((f) => ((off[0] - f.cx) / (f.rx + 80)) ** 2 + ((off[1] - f.cy) / (f.ry + 80)) ** 2 < 1)) continue;
    put('barn', off, (tn.tan * 180) / Math.PI + P.rnd(-10, 10), 0.55);
    put(P.pick(['houseThatch', 'houseTile']), add(off, mul(dirv(tn.tan), 105)), (tn.tan * 180) / Math.PI + 90, 0.5);
    put('haystack', add(off, mul(dirv(tn.tan), -95)), 0, 0.5);
    i++;
  }
  // Gewannflur: Ackerland zwischen Stadt und Wald in Blöcke (Gewanne) teilen – je Block eine eigene Richtung;
  // zwischen den Blöcken bleiben Raine und Feldwege frei
  const g = 30;
  const gw = Math.ceil(W / g);
  const gh = Math.ceil(H / g);
  const blocked = new Uint8Array(gw * gh);
  // Linien und Punkte direkt ins Raster stempeln (schneller als je Zelle alle Straßen zu prüfen)
  const stamp = (x, y, r) => {
    const i0 = Math.max(0, Math.floor((x - r) / g));
    const i1 = Math.min(gw - 1, Math.floor((x + r) / g));
    const j0 = Math.max(0, Math.floor((y - r) / g));
    const j1 = Math.min(gh - 1, Math.floor((y + r) / g));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (Math.hypot((i + 0.5) * g - x, (j + 0.5) * g - y) < r) blocked[j * gw + i] = 1;
  };
  const stampLine = (pts, r) => {
    if (pts.length < 2) return stamp(pts[0][0], pts[0][1], r);
    for (const [x, y] of resample(pts, g / 2, false)) stamp(x, y, r);
  };
  for (const st of allStreets()) stampLine(st.pts, st.r + 34);
  if (river) stampLine(river, riverR + 110);
  for (const [x, y, r] of placed) stamp(x, y, r + 40);
  for (const o of scene.objects) if (o.t === 'haystack') stamp(o.x, o.y, 50);
  const houseAreas = fills.filter((f) => f.kind === 'houses' && f.shape.k === 'poly');
  for (let j = 0; j < gh; j++) {
    for (let i = 0; i < gw; i++) {
      if (blocked[j * gw + i]) continue;
      const q = [(i + 0.5) * g, (j + 0.5) * g];
      let b = (townOut && inPoly(townOut, q[0], q[1])) || (village && dist(q, M) < 560) || (C && dist(q, C) < Rc * 2);
      if (!b) b = forests.some((f) => ((q[0] - f.cx) / (f.rx * 0.95)) ** 2 + ((q[1] - f.cy) / (f.ry * 0.95)) ** 2 < 1);
      if (!b) b = houseAreas.some((f) => inPoly(f.shape.pts, q[0], q[1]));
      if (b) blocked[j * gw + i] = 1;
    }
  }
  const seeds = [];
  for (let k = 0, want = Math.round((W * H) / (620 * 620)); k < want * 6 && seeds.length < want; k++) {
    const q = [P.rnd(0, W), P.rnd(0, H)];
    if (!blocked[Math.floor(q[1] / g) * gw + Math.floor(q[0] / g)] && seeds.every((s) => dist(s, q) > 380)) seeds.push(q);
  }
  if (seeds.length) {
    // Zellen den Gewannen zuordnen (nächster Keim, leicht verzerrt), Grenzzellen bleiben als Rain frei
    const owner = new Int16Array(gw * gh).fill(-1);
    const warp = [P.rnd(0, 9), P.rnd(0, 9)];
    for (let j = 0; j < gh; j++) {
      for (let i = 0; i < gw; i++) {
        if (blocked[j * gw + i]) continue;
        const q = [(i + 0.5) * g + 60 * Math.sin(j * 0.11 + warp[0]), (j + 0.5) * g + 60 * Math.sin(i * 0.09 + warp[1])];
        let bi = 0;
        for (let k = 1; k < seeds.length; k++) if (dist(seeds[k], q) < dist(seeds[bi], q)) bi = k;
        owner[j * gw + i] = bi;
      }
    }
    const fields = [];
    // was ein Acker nicht umschließen darf: Haine, Wälder und Gebäude (die längste Kontur hat keine Löcher)
    const islands = [...forests.map((f) => [f.cx, f.cy]), ...placed.map(([x, y]) => [x, y])];
    for (let k = 0; k < seeds.length; k++) {
      const F = new Float32Array(gw * gh);
      let n = 0;
      for (let j = 1; j < gh - 1; j++) {
        for (let i = 1; i < gw - 1; i++) {
          const id = j * gw + i;
          if (owner[id] !== k) continue;
          // Rain: am Rand zu einem Nachbargewann eine Zelle frei
          if (owner[id + 1] !== k && owner[id + 1] >= 0) continue;
          if (owner[id + gw] !== k && owner[id + gw] >= 0) continue;
          F[id] = 1;
          n++;
        }
      }
      if (n < 60) continue;
      const loops = marchingSquares(F, gw, gh, 0.5);
      const loop = loops.sort((a, b) => b.length - a.length)[0];
      if (!loop || loop.length < 6) continue;
      const pts = simplify(loop.map(([x, y]) => [x * g + g / 2, y * g + g / 2]), 14).map(R0);
      if (pts.length < 4 || Math.abs(polyArea(pts)) < 90000) continue;
      if (islands.some(([x, y]) => inPoly(pts, x, y))) continue;
      const nearW = river && nearestOnLine(river, seeds[k]).d < 420;
      // Gemeindeland und Weide bleiben Wiese (kein Feld); in der Aue Mähwiesen, sonst meist Gewanne
      if (!nearW && P.R() < 0.14) continue;
      const crop = nearW || P.R() < 0.1 ? 'meadow' : P.R() < 0.8 ? 'mixed' : P.pick(['grain', 'fallow', 'plowed']);
      fields.push({ id: uid(), pts, crop, border: P.R() < 0.18 ? 'hedge' : 'none', seed: Math.floor(P.R() * 1e9) });
    }
    scene.fields.push(...fields);
    // Windmühle am Rand eines Ackers, frei stehend
    const millAt = (q) => {
      // eine Ecke des Ackers, ein Stück nach außen gerückt (die Mühle steht am Feldrain, nicht im Acker)
      const c = q.pts.reduce((a, p) => add(a, mul(p, 1 / q.pts.length)), [0, 0]);
      return add(q.pts[0], mul(dirv(angOf(sub(q.pts[0], c))), 70));
    };
    const f = fields.find((q) => { const m = millAt(q); return inMap(m, 150) && !nearRiver(m, 250) && freeOf(m, 260) && !fields.some((o) => inPoly(o.pts, m[0], m[1])); });
    if (f) put('windmill', millAt(f), 0, 0.8);
  }
  // --- 9. Straßen in die Szene ------------------------------------------------------------------------------------------
  for (const r of roadsOut) scene.roads.push({ k: 'brush', r: r.main ? 34 : 26, pts: r.pts.map(R0) });
  for (const r of roads) scene.roads.push({ k: 'brush', r: r.r, pts: r.pts.map(R0) });
  for (const r of lanes) scene.roads.push({ k: 'brush', r: r.r, pts: r.pts.map(R0) });
  scene.fills = fills.map((f, i) => ({ id: uid(), seed: Math.floor(P.R() * 1e9) + i, ...f }));
  if (p.name) scene.labels.push({ id: uid(), x: Math.round(A[0]), y: Math.round(A[1] + R * 0.6), text: String(p.name).slice(0, 40), size: 'l', kind: 'area' });
  return scene;
}
