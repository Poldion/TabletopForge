// Kartenbauer, Generator „town“: aus dem Plan werden Szene und Bauten. Straßenbeläge als Pinselstriche längs der
// (leicht schrägen, geknickten) Straßenlinien – Hauptstraße gepflastert, Gassen festgetreten, Durchgänge Erde –, der
// Platz als Pinselstriche über sein Trapez, der Kai als offener Raum, Wasser. Hofmauern längs der Grundstücksgrenzen
// (so schräg wie die Front), je Hof ein Tor zur Gasse; Dächer der Häuser, die man nicht betritt, als gedrehte Rechtecke
// (Deckung in Reihen von 2–4 Häusern gleich, Giebel zur Straße bei schmalen, Traufe bei breiten Grundstücken, dazwischen
// Walm, Pultdach und umgedrehte Firste, kleine Anbauten hinten), Schornsteine und Haustüren; begehbare Häuser werden im
// Generator „building“ geplant (building-house.js) und an ihren Platz gedreht.
import { C, K_STREET, K_YARD, K_HOUSE, K_WATER, S_MAIN, S_ALLEY, S_ROAD, S_SPARE, ri, at, isPublic, strokes } from './town-grid.js';
import { plotHouse, placePlan, planMapper, TRADES } from './building-house.js';
import { addRoom, cornersOf } from './building-core.js';
import { townRoofV, townRoofDims } from './town-dims.js';
import { mergeSegs, wallAng, rotToward, inConvex, distPtSeg, convexHit } from './town-geom.js';

/** Beläge: Straßen, Platz, Kai, Wasser. */
export function surfaces(G) {
  const { scene, params, K, P } = G;
  const q = params.quarter;
  const slum = q === 'slum';
  for (const st of G.streets) {
    const list = strokes(st, st.cls === S_ALLEY ? 0.05 : 0.18);
    let layer = 'paths';
    if (st.quay) continue;
    if (st.cls === S_MAIN) layer = slum ? 'dirt' : 'roads';
    else if (st.cls === S_ROAD) layer = 'roads';
    else if (st.cls === S_ALLEY || st.dirt || (slum && st.cls !== S_MAIN)) layer = 'dirt';
    scene[layer].push(...list);
  }
  // schmale Durchgänge zwischen den Häusern (übriges Bauland, links und rechts bzw. oben und unten kein öffentlicher
  // Grund): festgetretene Erde in kleinen Flecken; breitere Vorplätze bleiben, wie der Boden ist
  const g = G.grid;
  const pub = (i, j) => i < 0 || j < 0 || i >= G.cols || j >= G.rows || isPublic(at(g, i, j));
  if (q !== 'village_green') {
    for (let j = 0; j < G.rows; j++) {
      for (let i = 0; i < G.cols; i++) {
        if (at(g, i, j) !== K_STREET || g.cls[j * G.cols + i] !== S_SPARE) continue;
        if ((pub(i - 1, j) || pub(i + 1, j)) && (pub(i, j - 1) || pub(i, j + 1))) continue;
        scene.dirt.push({ k: 'brush', r: 40, pts: [[(i + 0.5) * C, (j + 0.5) * C]] });
      }
    }
  }
  // Platz (Trapez): gepflastert (Elendsviertel: Schlamm) – Pinselstriche quer über das Vieleck, Zeile für Zeile
  const s = G.stage;
  if (s && !s.quay && !s.green && s.poly) {
    const ys = s.poly.map((p) => p[1]);
    for (let y = Math.min(...ys) + 0.35; y < Math.max(...ys); y += 0.6) {
      const xs = [];
      for (let k = 0; k < s.poly.length; k++) {
        const [ax, ay] = s.poly[k];
        const [bx, by] = s.poly[(k + 1) % s.poly.length];
        if ((ay - y) * (by - y) <= 0 && ay !== by) xs.push(ax + ((bx - ax) * (y - ay)) / (by - ay));
      }
      if (xs.length < 2) continue;
      const x0 = Math.min(...xs) + 0.3;
      const x1 = Math.max(...xs) - 0.3;
      if (x1 <= x0) continue;
      scene[slum ? 'dirt' : 'roads'].push({ k: 'brush', r: Math.round(0.5 * C), pts: [[Math.round(x0 * C), Math.round(y * C)], [Math.round(x1 * C), Math.round(y * C)]] });
    }
  }
  // Kai: gepflastert über die ganze Breite
  if (G.water) {
    const qs = G.south;
    if (qs?.quay) {
      const [j0, j1] = qs.band.get(0);
      G.quayRoom = addRoom(G.ground, K.o.uid, 0, j0, G.cols, j1 - j0, 'cobble', { open: true, name: 'quay' });
    }
    const { y0, y1 } = G.water;
    for (let y = y0 + 1.2; y < y1 + 1.5; y += 2.6) {
      const pts = [];
      for (let x = -2; x <= G.cols + 2; x += 3) pts.push([Math.round(x * C), Math.round((y + Math.sin(x * 0.4 + y) * 0.12) * C)]);
      scene.water.push({ k: 'brush', r: 150, pts });
    }
    void P;
  }
}

/**
 * Mauern der Höfe: je Grundstück die beiden Seitenlinien (quer zur Straße, so schräg wie die Front) und das Ende –
 * an einer Gasse, am Platz oder am Wasser; gemeinsame Grenzen nur einmal. Ein Tor je Hof: im Ende zur Gasse, sonst in
 * einer Seite, die an eine Straße grenzt. Im Dorf Zäune (sperren nicht) mit Lücke als Hoftor, im Elendsviertel
 * Bretterzäune, von denen manche fehlen. Hofhäuser bekommen ein Tor in der Torfahrt.
 */
export function yardWalls(G) {
  const { K, P, params } = G;
  const q = params.quarter;
  const fl = G.ground;
  const village = q === 'village_green';
  const kind = q === 'slum' ? 'wood' : 'stone';
  const segs = [];
  const gates = [];
  const pub = (x, y) => isPublic(at(G.grid, Math.floor(x), Math.floor(y)));
  for (const lot of G.lots || []) {
    const { fr, w, v0, v1, h } = lot;
    // Mauern beginnen schon unter dem Dach (kein Spalt), Zäune im Dorf erst hinter dem Haus (sie lägen sonst auf dem Dach)
    const vs = village ? v0 + 0.05 : lot.vw;
    const side = (u) => ({ x1: fr.at(u, vs)[0], y1: fr.at(u, vs)[1], x2: fr.at(u, v1)[0], y2: fr.at(u, v1)[1] });
    segs.push(side(0), side(w));
    const endPub = ['street', 'square'].includes(lot.reason);
    if (['street', 'square', 'water', 'poly', 'max'].includes(lot.reason)) segs.push({ x1: fr.at(0, v1)[0], y1: fr.at(0, v1)[1], x2: fr.at(w, v1)[0], y2: fr.at(w, v1)[1] });
    // Tor: am Ende zur Straße, sonst an einer Seite, hinter der öffentlicher Grund liegt
    const wide = (q === 'rich' || h.farm) && w >= 4;
    if (endPub && w >= 1.5) gates.push({ a: fr.at(0, v1), b: fr.at(w, v1), w: wide ? 140 : 70, h });
    else {
      for (const [u, out] of [[0, -0.45], [w, w + 0.45]]) {
        const mid = (v0 + v1) / 2;
        const [x, y] = fr.at(out, mid);
        if (v1 - v0 >= 1.6 && pub(x, y)) {
          gates.push({ a: fr.at(u, v0), b: fr.at(u, v1), w: 70, h });
          break;
        }
      }
    }
  }
  // Hofhäuser: Tor in der Torfahrt (an der Front)
  for (const h of G.houses) {
    if (!h.gate || h.gone) continue;
    const a = h.fr.at(h.gate.u0, 0.05);
    const b = h.fr.at(h.gate.u1, 0.05);
    segs.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
    gates.push({ a, b, w: 140, h, exact: true });
  }
  // eine achsparallele Mauer genau auf der Mitte einer Feldreihe ein wenig verschieben (dort fände keine Tür Platz)
  for (const sg of segs) {
    for (const [a, b] of [['x1', 'x2'], ['y1', 'y2']]) {
      if (Math.abs(sg[a] - sg[b]) > 0.02) continue;
      const off = sg[a] - Math.floor(sg[a]) - 0.5;
      if (Math.abs(off) < 0.06) {
        const d = (off >= 0 ? 0.07 : -0.07) - off;
        sg[a] += d;
        sg[b] += d;
      }
    }
  }
  // fast deckungsgleiche Grenzen zweier Grundstücke (bis 0,35 Felder auseinander) werden eine Mauer – sonst bliebe
  // ein Schlitz dazwischen
  const merged = dropTwins(mergeSegs(segs.flatMap((sg) => clipWall(G, sg)).filter((sg) => Math.hypot(sg.x2 - sg.x1, sg.y2 - sg.y1) > 0.3), 0.35));
  G.yardWalls = [];
  for (const sg of merged) {
    const len = Math.hypot(sg.x2 - sg.x1, sg.y2 - sg.y1);
    if (village) {
      if (len >= 1.5) fencesOn(G, sg, gates);
      continue;
    }
    // im Elendsviertel fehlen manche Bretterzäune zwischen den Höfen ganz
    if (q === 'slum' && len < 6 && P.R() < 0.25) continue;
    const wall = { id: K.o.uid(), x1: Math.round(sg.x1 * C), y1: Math.round(sg.y1 * C), x2: Math.round(sg.x2 * C), y2: Math.round(sg.y2 * C), kind };
    fl.walls.push(wall);
    G.yardWalls.push(wall);
  }
  if (village) return;
  // Tore: auf der Mauer, die auf der Linie des Tors liegt (bei zu kurzer Strecke ein Tor von einem Feld)
  for (const g0 of gates) {
    const wall = G.yardWalls.find((w) => onLine(w, g0.a, g0.b));
    if (!wall) continue;
    const L = Math.hypot(g0.b[0] - g0.a[0], g0.b[1] - g0.a[1]);
    const at0 = (s0) => [g0.a[0] + ((g0.b[0] - g0.a[0]) * s0) / L, g0.a[1] + ((g0.b[1] - g0.a[1]) * s0) / L];
    if (g0.exact) {
      if (L >= g0.w / C - 0.05) doorOnWall(G, wall, ...at0(L / 2), g0.w, true);
      continue;
    }
    for (const w of g0.w > 100 ? [g0.w, 70] : [70]) {
      const n = w / C;
      if (L < n + 0.4) continue;
      // ein paar Stellen längs der Strecke, die erste zufällig
      const s1 = P.rnd(0.3 + n / 2, Math.max(0.3 + n / 2, L - 0.3 - n / 2));
      let q = null;
      for (const s0 of [s1, L / 2, 0.3 + n / 2 + 0.5, L - 0.8 - n / 2]) if (!q && s0 > 0 && s0 < L) q = doorOnWall(G, wall, ...at0(s0), w);
      if (q) break;
    }
  }
}

/**
 * Mauerlinie (Felder) ohne die Stücke, die über eine Straße, den Platz, Wasser oder aus der Karte laufen würden (ein
 * Grundstück ist ein Streifen quer zur Straße – eine schräge Gasse kann ihn seitlich anschneiden). Liefert die Teile.
 */
function clipWall(G, sg) {
  const L = Math.hypot(sg.x2 - sg.x1, sg.y2 - sg.y1);
  if (L < 0.05) return [];
  const bad = (x, y) => {
    if (x < 0.15 || y < 0.15 || x > G.cols - 0.15 || y > G.rows - 0.15) return true;
    // etwas Abstand zur Straßenkante: das Feld, dessen Mitte genau auf der Kante liegt, bleibt längs begehbar
    for (const st of G.streets) for (const q of st.segs) if (distPtSeg(x, y, q.a[0], q.a[1], q.b[0], q.b[1]) < st.w / 2 + 0.12) return true;
    for (const o of G.obst) if ((o.square || o.water) && inConvex(o.poly, x, y, 0.05)) return true;
    // längs des Kirchhofs genügt dessen Mauer (zwei Mauern dicht nebeneinander ließen einen Schlitz)
    const c = G.church;
    if (c && x > c.x0 - 0.6 && x < c.x1 + 0.6 && y > c.y0 - 0.6 && y < c.y1 + 0.6) return true;
    return false;
  };
  const n = Math.max(2, Math.ceil(L / 0.1));
  const out = [];
  let a = null;
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const ok = !bad(sg.x1 + (sg.x2 - sg.x1) * t, sg.y1 + (sg.y2 - sg.y1) * t);
    if (ok && a == null) a = t;
    if ((!ok || k === n) && a != null) {
      const b = ok ? t : (k - 1) / n;
      if (b > a) out.push({ ...sg, x1: sg.x1 + (sg.x2 - sg.x1) * a, y1: sg.y1 + (sg.y2 - sg.y1) * a, x2: sg.x1 + (sg.x2 - sg.x1) * b, y2: sg.y1 + (sg.y2 - sg.y1) * b });
      a = null;
    }
  }
  return out;
}

/**
 * Zwei fast parallele Mauern dicht nebeneinander (Grundstücke verschiedener Straßen, leicht schräg zueinander): die
 * kürzere fällt weg, wenn sie zum größten Teil neben der anderen läuft – sonst bliebe ein Schlitz, in den eine Pforte
 * führen könnte.
 */
function dropTwins(segs) {
  const len = (s) => Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
  const order = segs.slice().sort((a, b) => len(b) - len(a));
  const keep = [];
  for (const s of order) {
    const L = len(s);
    const t = [(s.x2 - s.x1) / L, (s.y2 - s.y1) / L];
    const twin = keep.some((k) => {
      const Lk = len(k);
      const tk = [(k.x2 - k.x1) / Lk, (k.y2 - k.y1) / Lk];
      if (Math.abs(t[0] * tk[1] - t[1] * tk[0]) > 0.2) return false;
      // Anteil von s, der höchstens 0,6 Felder neben k liegt
      let near = 0;
      for (let f = 0.05; f < 1; f += 0.1) if (distPtSeg(s.x1 + (s.x2 - s.x1) * f, s.y1 + (s.y2 - s.y1) * f, k.x1, k.y1, k.x2, k.y2) < 0.6) near++;
      return near >= 7;
    });
    if (!twin) keep.push(s);
  }
  return keep;
}

/** Liegt die Strecke a–b (Felder) auf der Linie der Mauer (px)? */
function onLine(w, a, b) {
  const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1;
  const off = ([x, y]) => Math.abs(((x * C - w.x1) * (w.y2 - w.y1) - (y * C - w.y1) * (w.x2 - w.x1)) / L);
  const along = ([x, y]) => ((x * C - w.x1) * (w.x2 - w.x1) + (y * C - w.y1) * (w.y2 - w.y1)) / L;
  return off(a) < 6 && off(b) < 6 && Math.min(along(a), along(b)) > -6 && Math.max(along(a), along(b)) < L + 6;
}

/**
 * Tür (w px; ab 100 ein Tor) auf einer Mauer an der Stelle (x, y) in Feldern. Ohne exact rückt sie auf den nächsten
 * Schritt zwischen zwei Feldmitten (eine Tür auf die Zeilen- bzw. Spaltenmitte, ein Tor auf die Feldgrenze), damit man
 * im Raster hindurchkommt. Hält die Felder beidseits frei. Liefert die Öffnung (oder null: zu nah am Mauerende oder an
 * einer anderen Öffnung).
 */
export function doorOnWall(G, wall, x, y, w = 70, exact = false) {
  const { K } = G;
  const x1 = wall.x1 / C;
  const y1 = wall.y1 / C;
  const x2 = wall.x2 / C;
  const y2 = wall.y2 / C;
  const L = Math.hypot(x2 - x1, y2 - y1);
  if (L < 0.5) return null;
  const t = [(x2 - x1) / L, (y2 - y1) / L];
  const vert = Math.abs(t[1]) > Math.abs(t[0]);
  if (!exact) {
    if (vert) {
      const yy = w > 100 ? Math.round(y) : Math.floor(y) + 0.5;
      x = x1 + (t[0] / t[1]) * (yy - y1);
      y = yy;
    } else {
      const xx = w > 100 ? Math.round(x) : Math.floor(x) + 0.5;
      y = y1 + (t[1] / t[0]) * (xx - x1);
      x = xx;
    }
  }
  const half = w / C / 2;
  const s = (x - x1) * t[0] + (y - y1) * t[1];
  if (s < half - 0.08 || s > L - half + 0.08) return null;
  // nicht dort, wo die Mauer genau durch die Mitte eines Felds läuft (der Schritt begänne auf der Mauer)
  const cross = vert ? x : y;
  if (Math.abs(cross - Math.floor(cross) - 0.5) < 0.06) return null;
  const px = x * C;
  const py = y * C;
  if (G.ground.openings.some((q) => Math.hypot(q.x - px, q.y - py) < (q.w + w) / 2)) return null;
  // beide Felder am Mittelpunkt: nicht unter einem Haus, nicht im Wasser, in der Karte
  const cells = vert ? [[Math.floor(x - 0.5), Math.floor(y)], [Math.floor(x - 0.5) + 1, Math.floor(y)]] : [[Math.floor(x), Math.floor(y - 0.5)], [Math.floor(x), Math.floor(y - 0.5) + 1]];
  if (w <= 100 && cells.some(([i, j]) => i < 0 || j < 0 || i >= G.cols || j >= G.rows || at(G.grid, i, j) === K_WATER || underRoof(G, i + 0.5, j + 0.5, 0.1))) return null;
  const q = { id: K.o.uid(), k: w > 100 ? 'gate' : 'door', x: Math.round(px), y: Math.round(py), a: wallAng(x2 - x1, y2 - y1), w };
  G.ground.openings.push(q);
  // die Felder beidseits jedes Schritts, der durch die Öffnung führt
  for (let d = -half + 0.05; d <= half - 0.05 + 1e-9; d += 0.1) {
    const cx = x + t[0] * d;
    const cy = y + t[1] * d;
    if (vert) {
      if (Math.abs(cy - Math.floor(cy) - 0.5) > 0.05) continue;
      const i = Math.floor(cx - 0.5);
      K.reserve(G.ground, i, Math.floor(cy));
      K.reserve(G.ground, i + 1, Math.floor(cy));
    } else {
      if (Math.abs(cx - Math.floor(cx) - 0.5) > 0.05) continue;
      const j = Math.floor(cy - 0.5);
      K.reserve(G.ground, Math.floor(cx), j);
      K.reserve(G.ground, Math.floor(cx), j + 1);
    }
  }
  for (const c of cells) K.reserve(G.ground, ...c);
  return q;
}

/** Liegt der Punkt (Felder) unter einem Haus (Dach oder begehbares Haus, Flügel eines Hofhauses) oder näher als m daran? */
export function underRoof(G, x, y, m = 0) {
  const near = (poly) => inConvex(poly, x, y) || (m > 0 && poly.some((p, k) => distPtSeg(x, y, ...p, ...poly[(k + 1) % poly.length]) < m));
  for (const h of G.houses) {
    if (h.gone || !h.poly) continue;
    if (h.wings ? h.wings.some((w) => near(w.poly)) : near(h.poly)) return true;
    if (h.annex && near(h.annex.poly)) return true;
  }
  return false;
}

/** Zaun längs einer Strecke (Felder, Dorf); auf der Linie eines Hoftors eine Lücke von zwei Feldern. */
function fencesOn(G, sg, gates) {
  const { K, P } = G;
  const L = Math.hypot(sg.x2 - sg.x1, sg.y2 - sg.y1);
  const t = [(sg.x2 - sg.x1) / L, (sg.y2 - sg.y1) / L];
  const rot = (Math.atan2(t[1], t[0]) * 180) / Math.PI;
  let gap = -1;
  if (L >= 3 && gates.some((g0) => onLine({ x1: sg.x1 * C, y1: sg.y1 * C, x2: sg.x2 * C, y2: sg.y2 * C }, g0.a, g0.b))) gap = P.rnd(0.3, L - 2.3);
  const put = (a, b) => {
    if (b - a < 0.6) return;
    const len = (b - a) * C;
    const nn = Math.max(1, Math.round(len / 205));
    for (let k = 0; k < nn; k++) {
      const f = a + ((k + 0.5) / nn) * (b - a);
      K.put(G.ground, 'fence', (sg.x1 + t[0] * f) * C, (sg.y1 + t[1] * f) * C, rot, { s: len / nn / 205, force: true, ghost: true });
    }
  };
  if (gap < 0) put(0, L);
  else {
    put(0, gap);
    put(gap + 2, L);
  }
}

// --- Dächer -------------------------------------------------------------------------------------------------------------

/** Deckungen je Viertel (Wahrscheinlichkeiten in der Reihenfolge Ziegel rot, Ziegel braun, Stroh, Schiefer, Schindeln). */
const STYLE_MIX = {
  market: [0.36, 0.24, 0, 0.26, 0.14],
  craftsmen: [0.3, 0.26, 0.06, 0.1, 0.28],
  rich: [0.34, 0.16, 0, 0.44, 0.06],
  slum: [0.08, 0.1, 0.36, 0, 0.46],
  harbour: [0.3, 0.2, 0.04, 0.24, 0.22],
  village_green: [0.06, 0.1, 0.66, 0, 0.18],
};
const pickStyle = (P, mix) => {
  let r = P.R();
  for (let k = 0; k < mix.length; k++) {
    if (r < mix[k]) return k;
    r -= mix[k];
  }
  return 4;
};

/**
 * Dach eines Hauses oder Flügels (h: { obb, along, depth, farm, warehouse, small }). Im Bild liegt die Breite längs der
 * Front: Form 0 = First längs der Front (Traufe zur Straße), 1 = Giebel zur Straße, 2 = Walm, 3 = Pultdach (fällt zur
 * Straße ab). Liefert das Objekt.
 */
export function roofFor(G, h, style, seed, extra = {}) {
  const { K, P, params } = G;
  const narrow = h.along < 6 && !h.farm;
  let form = narrow ? 1 : 0;
  if (h.warehouse) form = 1;
  if (!h.warehouse && P.R() < (params.quarter === 'rich' ? 0.4 : h.farm ? 0.25 : 0.12)) form = 2;
  // ab und zu die andere Firstrichtung (alte Häuser, umgebaut)
  if (!h.warehouse && extra.form == null && P.R() < 0.18) form = form === 0 ? 1 : 0;
  // Häuschen in den Lücken: oft ein Pultdach (fällt zur Straße ab)
  if (h.small && extra.form == null && P.R() < 0.5) form = 3;
  if (extra.form != null) form = extra.form;
  const v = townRoofV(h.along, h.depth, style, form, seed);
  const o = h.obb;
  return K.put(G.ground, 'townRoof', o.x * C, o.y * C, o.rot || 0, { v, dims: townRoofDims(v), force: true, anchor: true });
}

/** Schornstein auf dem Dach (auf dem First bzw. nahe der Mitte), im Rahmen des Hauses. */
function chimneyOn(G, part, roof, fr, box) {
  const { K, P } = G;
  const [u0, v0, u1, v1] = box;
  if (u1 - u0 < 2.5 || v1 - v0 < 2.5) return null;
  const form = Math.floor(roof.v / 12005) % 4;
  const t = P.R() < 0.5 ? P.rnd(0.18, 0.32) : P.rnd(0.68, 0.82);
  let u;
  let v;
  if (form === 0) [u, v] = [u0 + (u1 - u0) * t, (v0 + v1) / 2];
  else if (form === 1) [u, v] = [(u0 + u1) / 2, v0 + (v1 - v0) * t];
  else [u, v] = [(u0 + u1) / 2 + P.rnd(-0.6, 0.6), (v0 + v1) / 2 + P.rnd(-0.6, 0.6)];
  const [x, y] = fr.at(u, v);
  void part;
  return K.put(G.ground, 'chimney', x * C, y * C, roof.rot || 0, { force: true, ghost: true, v: ri(P, 0, 9) });
}

/**
 * Dächer, Schornsteine und Haustüren aller Häuser, die man nicht betritt. Deckung und Farbton meist in Reihen von 2–4
 * Häusern gleich, dazwischen einzelne abweichende Häuser. Merkt sich je Haus roof und chimney (für die Dachebene).
 */
export function roofs(G) {
  const { P, params } = G;
  // Wohlstand verschiebt die Deckung: reich mehr Schiefer und Ziegel, arm mehr Stroh und Schindeln
  const w = params.wealth - 0.5;
  const base = STYLE_MIX[params.quarter];
  const raw = base.map((p, k) => Math.max(0, p * (k === 2 || k === 4 ? 1 - w : 1 + w)));
  const sum = raw.reduce((a, b) => a + b, 0) || 1;
  const mix = raw.map((p) => p / sum);
  let run = 0;
  let style = pickStyle(P, mix);
  let seed = ri(P, 0, 19);
  let lastFront = null;
  for (const h of G.houses) {
    if (h.enter || h.gone || h.church) continue;
    if (run <= 0 || h.front !== lastFront) {
      run = ri(P, 2, 4);
      const ns = pickStyle(P, mix);
      style = ns === style && P.R() < 0.5 ? pickStyle(P, mix) : ns;
      seed = (seed + ri(P, 1, 6)) % 20;
    }
    lastFront = h.front;
    run--;
    // jedes fünfte Haus tanzt aus der Reihe (andere Deckung oder anderer Ton)
    const st = P.R() < 0.2 ? pickStyle(P, mix) : style;
    const sd = P.R() < 0.25 ? ri(P, 0, 19) : seed;
    if (h.wings) {
      // Hofhaus: ein Dach je Flügel (Vorderhaus traufständig, Seitenflügel mit First nach hinten)
      h.roofs = h.wings.map((wg, k) => roofFor(G, { ...wg, farm: h.farm }, st, sd, { form: k < 2 ? 0 : 1 }));
      h.roof = h.roofs[0];
    } else h.roof = roofFor(G, h, h.warehouse && P.R() < 0.5 ? 3 : st, sd);
    const box = h.wings ? h.wings[0].box : [0, 0, h.along, h.depth];
    if (P.R() < (h.warehouse ? 0.15 : 0.7)) h.chimney = chimneyOn(G, h, h.roof, h.fr, box);
    annex(G, h, st, sd);
    doorMarker(G, h);
  }
}

/**
 * Kleiner Anbau an der Rückseite (Abort, Kammer, Treppenturm): ein Pultdach von 2–3 Feldern, wo Platz ist. Bricht die
 * Reihe gleich großer Blöcke auf.
 */
function annex(G, h, style, seed) {
  const { K, P, params } = G;
  if (h.warehouse || h.along < 4 || P.R() > (params.quarter === 'rich' ? 0.2 : 0.32)) return;
  // in halben Feldern, mindestens zwei (so groß, wie das Dach gezeichnet wird)
  const aw = Math.round(P.rnd(2, Math.max(2, Math.min(3, h.along - 1.5))) * 2) / 2;
  const ad = P.R() < 0.6 ? 2 : 2.5;
  const u0 = P.R() < 0.5 ? P.rnd(0.3, 1) : h.along - aw - P.rnd(0.3, 1);
  // hinten am Haus (zum Hof), das Pultdach fällt vom Haus weg
  const box = h.fr.quad(u0, h.depth, u0 + aw, h.depth + ad);
  if (box.some(([x, y]) => x < 0.05 || y < 0.05 || x > G.cols - 0.05 || y > G.rows - 0.05)) return;
  // nicht in ein anderes Haus (dessen Dach kommt vielleicht erst später)
  if (G.houses.some((o) => o !== h && !o.gone && o.poly && convexHit(box, o.poly, -0.05))) return;
  // nur auf eigenem Hof (Felder, deren Mitte im Anbau liegt) und nicht über anderem
  for (let j = Math.floor(Math.min(...box.map((p) => p[1]))); j <= Math.ceil(Math.max(...box.map((p) => p[1]))); j++) {
    for (let i = Math.floor(Math.min(...box.map((p) => p[0]))); i <= Math.ceil(Math.max(...box.map((p) => p[0]))); i++) {
      if (!inConvex(box, i + 0.5, j + 0.5)) continue;
      if (at(G.grid, i, j) !== K_YARD || G.grid.plot[j * G.cols + i] !== h.id) return;
    }
  }
  const c = h.fr.at(u0 + aw / 2, h.depth + ad / 2);
  const rot = rotToward(-h.n[0], -h.n[1]);
  const v = townRoofV(aw, ad, P.R() < 0.6 ? style : 4, 3, seed);
  const q = K.foot('townRoof', c[0] * C, c[1] * C, rot, 1, townRoofDims(v));
  // nicht über Freigehaltenem (Tor, Tür, Weg), nicht über einem anderen Stück oder einer Mauer
  if (K.blocked(G.ground, q, { pad: -3 })) return;
  if (G.ground.walls.some((w) => segHitsBox(w, q))) return;
  const o = K.put(G.ground, 'townRoof', c[0] * C, c[1] * C, rot, { v, dims: townRoofDims(v), force: true, anchor: true });
  h.annex = { obj: o, poly: box };
  for (let j = 0; j < G.rows; j++) for (let i = 0; i < G.cols; i++) if (G.grid.plot[j * G.cols + i] === h.id && G.grid.kind[j * G.cols + i] === K_YARD && inConvex(box, i + 0.5, j + 0.5)) G.grid.kind[j * G.cols + i] = K_HOUSE;
}

/** Schneidet die Wand (px) das gedrehte Rechteck? */
function segHitsBox(w, q) {
  const poly = cornersOf(q);
  for (let k = 0; k < 4; k++) {
    const [ax, ay] = poly[k];
    const [bx, by] = poly[(k + 1) % 4];
    const den = (bx - ax) * (w.y2 - w.y1) - (by - ay) * (w.x2 - w.x1);
    if (Math.abs(den) < 1e-9) continue;
    const s = ((w.x1 - ax) * (w.y2 - w.y1) - (w.y1 - ay) * (w.x2 - w.x1)) / den;
    const t = ((w.x1 - ax) * (by - ay) - (w.y1 - ay) * (bx - ax)) / den;
    if (s >= 0 && s <= 1 && t >= 0 && t <= 1) return true;
  }
  return false;
}

/** Haustür eines Hauses ohne Inneres: an der Front, nicht an den Ecken; das Feld davor bleibt frei. */
function doorMarker(G, h) {
  const { K, P } = G;
  if (h.along < 2) return null;
  // nicht in der Torfahrt eines Hofhauses, ganz auf der Karte
  const ok = (uu) => {
    if (h.gate && uu > h.gate.u0 - 0.5 && uu < h.gate.u1 + 0.5) return false;
    if (uu < 0.5 || uu > h.along - 0.5) return false;
    return [[-0.55, -0.45], [0.55, -0.45], [-0.55, 0.05], [0.55, 0.05]].every(([du, dv]) => {
      const [x, y] = h.fr.at(uu + du, dv);
      return x > 0.05 && y > 0.05 && x < G.cols - 0.05 && y < G.rows - 0.05;
    });
  };
  const u0 = Math.floor(P.rnd(0.25, 0.75) * h.along) + 0.5;
  const u = [u0, u0 - 1, u0 + 1, u0 - 2, u0 + 2].find(ok);
  if (u == null) return null;
  const [x, y] = h.fr.at(u, -15 / C);
  h.doorU = u;
  h.door = K.put(G.ground, 'houseDoor', x * C, y * C, rotToward(h.n[0], h.n[1]), { force: true, ghost: true, v: ri(P, 0, 7) });
  // das Feld vor der Tür (und eins weiter) frei von Kram halten
  for (const d of [0.5, 1.2]) {
    const [fx, fy] = h.fr.at(u, -d);
    K.reserve(G.ground, Math.floor(fx), Math.floor(fy));
  }
  return h.door;
}

// --- begehbare Häuser ----------------------------------------------------------------------------------------------------

/** Drehung des Hausplans je Front: Straße unten (S), oben (N), rechts (E), links (W). */
const ROT = { S: 0, N: 180, E: 270, W: 90 };

/** Begehbare Häuser planen, einrichten und an ihren Platz drehen. */
export function interiors(G) {
  const { P, params } = G;
  const roofHouses = G.houses.filter((q) => !q.enter && !q.gone && q.poly);
  const roofAt = (x, y) => roofHouses.some((q) => (q.wings ? q.wings.some((w) => inConvex(w.poly, x, y, 0.08)) : inConvex(q.poly, x, y, 0.08)));
  const houseAt = (x, y) => G.houses.some((q) => !q.gone && q.poly && inConvex(q.poly, x, y));
  for (const h of G.houses) {
    if (!h.enter || h.gone) continue;
    const W = Math.round(h.along);
    const D = Math.round(h.depth);
    const rot = ROT[h.face];
    const pt = planMapper(W + 2, D + 2, (h.rect.x - 1) * C, (h.rect.y - 1) * C, rot);
    // Punkt im Rahmen des Hausplans (Felder) → Karte (Felder)
    const glob = (lx, ly) => pt(lx * C, ly * C).map((v) => v / C);
    // freie Seitenwände (Fenster) und Dachausstieg: nur dort, wo oben wirklich ein Nachbardach anschließt
    const free = (lx) => [0.3, 0.5, 0.7].every((f) => !houseAt(...glob(lx, 1 + D * f)));
    const B = {
      type: h.enter, W, D, left: free(0.6), right: free(W + 1.4),
      trade: params.quarter === 'harbour' ? 'cooper' : params.quarter === 'village_green' ? 'smith' : TRADES[ri(P, 0, TRADES.length - 1)],
      // Liegt der Punkt (lx, ly) im Rahmen des Hausplans auf dem Dach eines Nachbarhauses?
      roofAt: (lx, ly) => roofAt(...glob(lx, ly)),
    };
    B.roofExit = P.R() < 0.5 ? 'left' : 'right';
    const plan = plotHouse(G.K.o, P, params, B);
    placePlan(plan, (h.rect.x - 1) * C, (h.rect.y - 1) * C, rot, { ground: G.ground, up: G.up });
    h.plan = plan;
    h.trade = plan.trade || B.trade;
  }
}

