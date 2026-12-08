// Kartenbauer, Höhlengenerator: Muster „Unterreich“ – ein Ausschnitt einer riesigen Höhle (die echte Halle ist größer
// als jede Karte). Regeln aus der Recherche (Riesenkammern, unterirdische Schluchten, in den Fels gehauene Städte,
// Pilzwälder; siehe docs/mapbuilder-generators.md):
// - Boden auf 55–75 % der Karte, die Leere läuft an 2–3 Kartenrändern hinaus; Höhlenwand an 1–2 Seiten. Fels steht als
//   Felstürme (hohe Stufe ohne Aufgang) und Tropfsteinsäulen frei im Raum.
// - Abgrund quer über die Karte (3–8 Felder breit, an einer Stelle eingeschnürt, vor der Wand spitz auslaufend):
//   Seilbrücke, Felsbogen an der Engstelle und der Umweg um das Ende – mindestens drei Wege hinüber.
// - Höhenstufen: Abgrund, Seebecken, Tümpel (Stufe 0), Hauptboden (1), Terrassen und Hügel (2), Wachsimse (3); jede
//   begehbare Stufe hat Rampen, Treppen oder Leitern. Wasser liegt immer auf Stufe 0 (Becken, See, Fluss im Abgrund).
// - 1–3 Pilzhaine: Riesenpilze 3–5 Felder auseinander, kleine Pilze dazwischen, Leuchtpilze am Rand.
// - Licht als Inseln auf 15–30 % des Bodens, dazwischen Dunkel.
// - Felsensiedlung (Unterreichvolk oder Glanzstück): Räume in der Wand hinter einer Terrasse, ein einziger Aufgang mit
//   Rollstein-Tor, Wachsimse an den Enden (Leitern), Seilaufzug, Pilzbeete und ein Becken unten.
// Alles wird auf einem Raster (Viertelfeld) mit Rand über die Karte hinaus bestimmt und als Pinselstriche abgegeben;
// danach werden die Striche zurückgemalt, so dass Prüfung und Einrichtung genau das sehen, was gezeichnet wird.
import { rng, spline, resample } from '../mb-geom.js';
import { Grid, paint, distField, regions, astar, fbm, noise1, maskStrokes } from './cave-util.js';
import { SQ } from './cave-layout.js';

/** Kartengröße in Feldern. */
const DIMS = { S: [34, 25], M: [46, 33], L: [62, 44] };
/** Länge einer Seilbrücke in Feldern je Variante (muss zu assets-cave.js passen). */
export const ropeBridgeLen = (v) => 4 + (((v % 9) + 9) % 9);
/** Größen eigener Stücke mit Varianten (Breite, Höhe in px); sonst Katalog. */
const OWN = {
  ropeBridge: (v) => [ropeBridgeLen(v) * SQ, 70],
  rollingStone: () => [140, 44],
  rockFacade: () => [70, 30],
};
/** Flach liegende Stücke (versperren nichts). */
const FLAT = new Set(['voidShade', 'glowLichen', 'glowWater', 'sporeCloud', 'glowFungus', 'bones', 'boneScatter', 'web', 'puddle', 'crack', 'flowstone', 'rimstone', 'caveFall', 'ropeLadder', 'stairs', 'magicCircle', 'glyph', 'bedroll', 'candles', 'caveNest', 'guano', 'pebbles', 'mossPatch', 'ropeBridge', 'naturalBridge', 'rug', 'sinkholeLight', 'shaft']);
/** Ganz flach: darf auf einem Türvorplatz liegen (alles andere hält ihn frei). */
const DOOR_OK = new Set(['glyph', 'web', 'bones', 'boneScatter', 'candles', 'pebbles', 'crack', 'mossPatch', 'glowLichen', 'glowFungus', 'puddle', 'voidShade', 'sporeCloud', 'flowstone']);
/** Lichtquellen: Reichweite (hell + schwach) in Feldern. */
const LIGHT = { glowLichen: 2, glowFungus: 3, giantMushroomGlow: 3, glowWater: 4, crystal: 3, crystalCluster: 5, candles: 3, lantern: 6, torch: 8, campfire: 8, cookfire: 7, forge: 6, magicCircle: 3, sinkholeLight: 8 };

const rad = (a) => (a * 180) / Math.PI;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const snap = (v) => Math.round(v / 35) * 35;
const N4 = (p, nx, ny) => {
  const i = p % nx;
  const j = (p - i) / nx;
  return [i > 0 ? p - 1 : -1, i < nx - 1 ? p + 1 : -1, j > 0 ? p - nx : -1, j < ny - 1 ? p + nx : -1];
};

/**
 * Ein Versuch mit festem Startwert: { ok, score, scene, info }. params wie beim Höhlengenerator (size, water,
 * inhabitants, set_pieces); o: { size, known }.
 */
export function buildUnderdark(params, o, seed) {
  const P = rng(seed);
  const sz = { S: 0, M: 1, L: 2 }[params.size] ?? 1;
  const sp = new Set(params.set_pieces || []);
  const inh = params.inhabitants || 'none';
  const waterMode = sp.has('glow_lake') ? 'lake' : params.water || 'pools';
  const known = (t) => (o.known ? o.known(t) : true);
  const [bc, br] = DIMS[params.size] || DIMS.M;
  const cols = bc + P.int(3) - 1;
  const rows = br + P.int(3) - 1;
  const W = cols * SQ;
  const H = rows * SQ;
  const pad = 2 * SQ;
  const g = SQ / 4;
  const Wp = W + 2 * pad;
  const Hp = H + 2 * pad;
  const mk = () => new Grid(Wp, Hp, g);
  const F0 = mk();
  const { nx, ny } = F0;
  const N = F0.a.length;
  const at = (x, y) => F0.idx(x + pad, y + pad);
  // Ausrichtung: die Höhlenwand liegt an einer langen Seite (kanonisch oben: v = Abstand von der Wand), u längs der Wand
  const south = P.R() < 0.5;
  const flip = P.R() < 0.5;
  const U = W;
  const V = H;
  const toMap = (u, v) => [flip ? W - u : u, south ? H - v : v];
  const toCan = (x, y) => [flip ? W - x : x, south ? H - y : y];
  /** Richtung (kanonisch) → Winkel auf der Karte. */
  const angMap = (du, dv) => Math.atan2(south ? -dv : dv, flip ? -du : du);
  const gp = ([u, v]) => {
    const [x, y] = toMap(u, v);
    return [x + pad, y + pad];
  };
  const canon = (strokes) => strokes.map((s) => ({ ...s, pts: s.pts.map(gp) }));
  // je Zelle: Kartenlage, kanonische Lage (u hängt nur von der Spalte, v nur von der Zeile ab), in der Karte?
  const Xa = new Float32Array(N);
  const Ya = new Float32Array(N);
  const cu = new Float32Array(N);
  const cv = new Float32Array(N);
  const inMap = new Uint8Array(N);
  const colU = new Float32Array(nx);
  const rowV = new Float32Array(ny);
  for (let i = 0; i < nx; i++) colU[i] = toCan((i + 0.5) * g - pad, 0)[0];
  for (let j = 0; j < ny; j++) rowV[j] = toCan(0, (j + 0.5) * g - pad)[1];
  for (let j = 0, p = 0; j < ny; j++) {
    const y = (j + 0.5) * g - pad;
    for (let i = 0; i < nx; i++, p++) {
      const x = (i + 0.5) * g - pad;
      Xa[p] = x;
      Ya[p] = y;
      cu[p] = colU[i];
      cv[p] = rowV[j];
      inMap[p] = x > 0 && y > 0 && x < W && y < H ? 1 : 0;
    }
  }
  const X = (p) => Xa[p];
  const Y = (p) => Ya[p];
  /** Zellen im Rechteck um eine kanonische Lage (Halbmesser R) aufzählen. */
  const boxCells = (u, v, R, fn) => {
    const [x1, y1] = toMap(u - R, v - R);
    const [x2, y2] = toMap(u + R, v + R);
    const i0 = Math.max(0, Math.floor((Math.min(x1, x2) + pad) / g));
    const i1 = Math.min(nx - 1, Math.floor((Math.max(x1, x2) + pad) / g));
    const j0 = Math.max(0, Math.floor((Math.min(y1, y2) + pad) / g));
    const j1 = Math.min(ny - 1, Math.floor((Math.max(y1, y2) + pad) / g));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * nx + i);
  };
  /** Zellen im Rechteck (Kartenpixel) aufzählen. */
  const boxMap = (xa, ya, xb, yb, fn) => {
    const i0 = Math.max(0, Math.floor((Math.min(xa, xb) + pad) / g));
    const i1 = Math.min(nx - 1, Math.floor((Math.max(xa, xb) + pad) / g));
    const j0 = Math.max(0, Math.floor((Math.min(ya, yb) + pad) / g));
    const j1 = Math.min(ny - 1, Math.floor((Math.max(ya, yb) + pad) / g));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * nx + i);
  };
  /** Zellen im Abstand r um einen Linienzug (Rasterkoordinaten, mit Rand) aufzählen; Zellen können mehrfach kommen. */
  const forStroke = (pts, r, fn) => {
    for (let k = pts.length === 1 ? 0 : 1; k < pts.length; k++) {
      const [x1, y1] = pts[k === 0 ? 0 : k - 1];
      const [x2, y2] = pts[k];
      const dx = x2 - x1;
      const dy = y2 - y1;
      const L = dx * dx + dy * dy;
      const i0 = Math.max(0, Math.floor((Math.min(x1, x2) - r) / g));
      const i1 = Math.min(nx - 1, Math.floor((Math.max(x1, x2) + r) / g));
      const j0 = Math.max(0, Math.floor((Math.min(y1, y2) - r) / g));
      const j1 = Math.min(ny - 1, Math.floor((Math.max(y1, y2) + r) / g));
      for (let j = j0; j <= j1; j++) {
        const y = (j + 0.5) * g;
        for (let i = i0; i <= i1; i++) {
          const x = (i + 0.5) * g;
          let t = L ? ((x - x1) * dx + (y - y1) * dy) / L : 0;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ex = x - x1 - dx * t;
          const ey = y - y1 - dy * t;
          if (ex * ex + ey * ey <= r * r) fn(j * nx + i);
        }
      }
    }
  };
  /** Spalte des Rasters zu einer kanonischen Lage u. */
  const colOf = (u) => Math.floor(((flip ? W - u : u) + pad) / g);

  // --- Siedlung: Lage festlegen (die Wand weicht dort zurück) -----------------------------------------------------
  const town = sp.has('rock_town') || inh === 'underfolk';
  const hallOnly = !town && sp.has('worked_hall');
  const sideWall = P.R() < [0.7, 0.7, 0.9][sz];
  let T = null;
  if (town || hallOnly) {
    const Tw = town ? [15, 20, 25][sz] + P.int(3) : 12 + P.int(3);
    const ut0 = snap(SQ * ((sideWall ? 3.5 : 2) + P.rnd(0, 2)));
    const d1 = town ? 3 + P.int(2) : 6;
    const d2 = town && (sz > 0 || P.R() < 0.5) ? 3 : 0;
    const dT = snap(SQ * (1.2 + d1 + d2));
    T = { ut0, ut1: ut0 + Tw * SQ, d1, d2, dT, tdep: snap(SQ * P.rnd(3.6, 4.6)), ledgeW: town ? 2.5 * SQ : 0 };
    T.front = T.dT + T.tdep;
  }
  // Höhlenwand (Abstand vom Kartenrand), an der Siedlung gerade und tiefer
  const nW = noise1(seed + 11, SQ * 7);
  // Felszungen: die Wand springt an 1–3 Stellen weit in die Halle vor (nicht an der Siedlung)
  const spurs = [];
  for (let k = 0, n = 1 + P.int(sz + 2); k < n; k++) {
    const u = P.rnd(0.1, 0.9) * U;
    if (T && u > T.ut0 - 5 * SQ && u < T.ut1 + 5 * SQ) continue;
    spurs.push([u, SQ * P.rnd(1.1, 1.8), SQ * P.rnd(2.5, 4.5)]);
  }
  const spurAt = (u) => spurs.reduce((m, [c, w, d]) => Math.max(m, (d / SQ) * Math.max(0, 1 - ((u - c) / w) ** 2)), 0);
  const nW2 = noise1(seed + 12, SQ * 2.4);
  const wk = [1.18, 1.18, 1.3][sz];
  let extraW = 0; // zusätzliche Wandtiefe, damit genug Fels bleibt (siehe unten)
  const baseWall = (u) => SQ * ((2.4 + 4.2 * nW(u) + 1.4 * nW2(u)) * wk + spurAt(u)) + extraW;
  const blendT = (u) => (T ? sstep(T.ut0 - 3 * SQ, T.ut0 - 0.5 * SQ, u) * (1 - sstep(T.ut1 + 0.5 * SQ, T.ut1 + 3 * SQ, u)) : 0);
  const wallAt = (u) => {
    const k = blendT(u);
    return baseWall(u) * (1 - k) + (T ? T.dT - 0.3 * SQ : 0) * k;
  };
  const nS = noise1(seed + 13, SQ * 6);
  const sideAt = (v) => {
    if (!sideWall) return -1e9;
    let d = SQ * (2.4 + 3.8 * nS(v)) * [1, 1, 1.3][sz] * (1 - sstep(V * 0.6, V * 0.95, v));
    if (T && v > T.dT - 3 * SQ && v < T.front + 2 * SQ) d = Math.min(d, T.ut0 - 0.6 * SQ);
    return d;
  };
  const ledges = T && town ? [[T.ut0, T.ut0 + T.ledgeW], [T.ut1 - T.ledgeW, T.ut1]] : [];
  const inLedge = (u, v) => ledges.some(([a, b]) => u >= a && u <= b && v >= T.dT - 2 * SQ && v <= T.dT + 1.6 * SQ);
  const nF = noise1(seed + 14, SQ * 3);
  const frontAt = (u) => (T ? T.front + (nF(u) - 0.5) * 0.7 * SQ : 0);
  // Wand, Seitenwand und Terrassenkante je Spalte bzw. Zeile vorab (die Zellen teilen sie)
  const wallCol = Float32Array.from(colU, (u) => wallAt(u));
  const frontCol = Float32Array.from(colU, (u) => frontAt(u));
  const sideRow = Float32Array.from(rowV, (v) => sideAt(v));
  // Fels an den Wänden: mindestens etwa ein Fünftel der Karte (mit Felsinseln und Siedlung bleibt der Boden so unter
  // drei Vierteln); sonst rückt die Wand gleichmäßig vor
  for (let round = 0; round < 3; round++) {
    let rock = 0;
    let all = 0;
    for (let j = 0; j < ny; j++) {
      const v = rowV[j];
      if (v < 0 || v > V) continue;
      for (let i = 0; i < nx; i++) {
        const u = colU[i];
        if (u < 0 || u > U) continue;
        all++;
        if (v < wallCol[i] || u < sideRow[j]) rock++;
      }
    }
    const want = [0.26, 0.22, 0.22][sz];
    if (rock / all >= want) break;
    const open = 1 - (T ? (T.ut1 - T.ut0 + 4 * SQ) / U : 0);
    extraW += ((want - rock / all) * V * 1.08) / Math.max(0.4, open);
    for (let i = 0; i < nx; i++) wallCol[i] = wallAt(colU[i]);
  }
  const inTerraceC = (i, u, v) => T && u >= T.ut0 && u <= T.ut1 && v >= T.dT - 0.35 * SQ && v <= frontCol[i];
  const rockCell = (p) => {
    const i = p % nx;
    const j = (p - i) / nx;
    const u = colU[i];
    const v = rowV[j];
    return (v < wallCol[i] || u < sideRow[j]) && !inLedge(u, v) && !inTerraceC(i, u, v);
  };

  // --- Räume der Siedlung (kanonisch: u, v, w, h) ---------------------------------------------------------------------
  const rooms = [];
  if (T) {
    const a = T.ut0 + T.ledgeW + (town ? 0.5 * SQ : 0);
    const b = T.ut1 - T.ledgeW - (town ? 0.5 * SQ : 0);
    if (hallOnly) {
      const w = Math.min(b - a, 9 * SQ);
      rooms.push({ u: snap(a + (b - a - w) / 2), v: T.dT - T.d1 * SQ, w: snap(w), h: T.d1 * SQ, row: 0, purpose: 'hall' });
    } else {
      for (let u = a; b - u >= 3 * SQ; ) {
        let w = Math.min(b - u, SQ * (3 + P.int(3)));
        const rest = b - u - w - SQ;
        if (rest > 0 && rest < 3 * SQ && w + rest + SQ <= 7 * SQ) w = b - u;
        w = snap(w);
        rooms.push({ u: snap(u), v: T.dT - T.d1 * SQ, w, h: T.d1 * SQ, row: 0 });
        u += w + SQ;
      }
      for (const fr of [...rooms]) {
        if (!T.d2 || P.R() > 0.7) continue;
        const cut = fr.w >= 5 * SQ && P.R() < 0.5 ? SQ : 0;
        rooms.push({ u: fr.u + (P.R() < 0.5 ? 0 : cut), v: fr.v - T.d2 * SQ, w: fr.w - cut, h: T.d2 * SQ, row: 1, parent: fr });
      }
      // Zwecke: der breiteste vordere Raum ist die Halle
      const front = rooms.filter((r) => r.row === 0).sort((p, q) => q.w - p.w);
      const fp = shuffle(P, ['barracks', 'store', 'shrine', 'forge', 'barracks', 'store']);
      front.forEach((r, i) => (r.purpose = i === 0 ? 'hall' : fp[i - 1]));
      const bp = shuffle(P, ['quarters', 'cellar', 'quarters', 'store', 'quarters']);
      rooms.filter((r) => r.row === 1).forEach((r, i) => (r.purpose = bp[i % bp.length]));
    }
    if (!rooms.length) T = null;
  }
  // Aufgang zur Terrasse: im mittleren Drittel, zwischen zwei Raumtüren
  if (T) {
    const lo = T.ut0 + (T.ut1 - T.ut0) * 0.3;
    const hi = T.ut0 + (T.ut1 - T.ut0) * 0.7;
    T.ur = snap(P.rnd(lo, hi));
  }

  // --- Abgrund ---------------------------------------------------------------------------------------------------------
  const lakeOn = waterMode === 'lake';
  const lakeR = SQ * [5.5, 6.5, 8][sz] * P.rnd(0.92, 1.08);
  const uMaxCh = lakeOn ? U - lakeR - 5.5 * SQ : U * 0.85;
  const w0 = SQ * ([4.2, 5, 5.8][sz] + (sp.has('chasm') ? 1.2 : 0) + P.rnd(-0.5, 0.6));
  let uc1 = T ? P.rnd(Math.min(T.ut1 + 4 * SQ + w0 * 0.3, uMaxCh - SQ), Math.min(uMaxCh, T.ut1 + 9 * SQ)) : U * P.rnd(0.38, 0.62);
  uc1 = clamp(uc1, U * 0.25, uMaxCh);
  const uc0 = clamp(uc1 + P.rnd(-0.2, 0.2) * U, T ? Math.max(U * 0.3, T.ut0 + 6 * SQ) : U * 0.25, uMaxCh);
  const vEnd = wallAt(uc1) + SQ * P.rnd(3.4, 4.4);
  const ctrl = [];
  for (let k = 0; k <= 5; k++) {
    const t = k / 5;
    ctrl.push([lerp(uc0, uc1, t) + (k > 0 && k < 5 ? P.rnd(-1, 1) * SQ * 2.2 : 0), lerp(V + pad + SQ, vEnd, t)]);
  }
  const axis = resample(spline(ctrl, 10), g);
  axis.push(ctrl[ctrl.length - 1]);
  const arcS = [0];
  for (let i = 1; i < axis.length; i++) arcS.push(arcS[i - 1] + Math.hypot(axis[i][0] - axis[i - 1][0], axis[i][1] - axis[i - 1][1]));
  const iIn = Math.max(0, axis.findIndex(([, v]) => v <= V));
  const sIn = arcS[iIn];
  const sEnd = arcS[arcS.length - 1];
  const tOf = (i) => clamp((arcS[i] - sIn) / Math.max(1, sEnd - sIn), 0, 1);
  const tp = P.rnd(0.2, 0.34);
  const tb = P.rnd(0.5, 0.6);
  const nWd = noise1(seed + 21, SQ * 4);
  const widths = axis.map((_, i) => {
    const t = tOf(i);
    const pinch = 1 - 0.5 * Math.exp(-(((t - tp) / 0.07) ** 2));
    const taper = t < 0.68 ? 1 : Math.max(0.07, 1 - (t - 0.68) / 0.32) ** 0.85;
    return w0 * (0.86 + 0.28 * nWd(arcS[i])) * pinch * taper;
  });
  const chasmDist = (u, v) => {
    let d = Infinity;
    for (let i = 0; i < axis.length; i += 2) d = Math.min(d, Math.hypot(u - axis[i][0], v - axis[i][1]) - widths[i] / 2);
    return d;
  };
  const Cm = mk();
  const chStrokes = [];
  for (let i = 0; i < axis.length - 1; i++) chStrokes.push({ r: widths[i] / 2, pts: [axis[i], axis[i + 1]] });
  paint(Cm, canon(chStrokes));

  // --- See, Tümpel, Hügel, Felstürme ---------------------------------------------------------------------------------
  const blobs = []; // { u, v, r, kind } – für Abstände
  const far = (u, v, r, gap, kinds = null) => blobs.every((b) => (kinds && !kinds.includes(b.kind)) || Math.hypot(b.u - u, b.v - v) > b.r + r + gap);
  const nearTown = (u, v, r) => T && u > T.ut0 - r - 3 * SQ && u < T.ut1 + r + 3 * SQ && v < T.front + r + 3.2 * SQ;
  const Lb = mk();
  const Lw = mk();
  let lake = null;
  if (lakeOn) {
    // Mitte am Kartenrand (kleine Karten etwas weiter herein, damit genug See auf der Karte liegt)
    const lu = U + P.rnd(...[[-0.8, 0.2], [0, 1], [0.3, 1.4]][sz]) * SQ;
    const lv = V * P.rnd(0.5, 0.72);
    const shelf = SQ * P.rnd(1.5, 2.1);
    const nL = fbm(seed + 31, SQ * 3, 2);
    boxCells(lu, lv, lakeR + SQ, (p) => {
      const d = Math.hypot(cu[p] - lu, cv[p] - lv);
      const e = d + nL(cu[p], cv[p]) * SQ * 0.7;
      if (e < lakeR) Lb.a[p] = 1;
      if (Math.hypot(cu[p] - lu - shelf, cv[p] - lv) + nL(cu[p] + 300, cv[p]) * SQ * 0.4 < lakeR - 0.3 * SQ && e < lakeR + 0.3 * SQ) Lw.a[p] = 1;
    });
    lake = { u: lu, v: lv, r: lakeR, shelf };
    blobs.push({ u: lu, v: lv, r: lakeR, kind: 'lake' });
  }
  /** Freie Stelle für ein rundes Gebilde (kanonisch), Abstände zu Abgrund, Siedlung, Wand und anderen Gebilden. */
  const site = (r, gap, opt = {}) => {
    for (let k = 0; k < 160; k++) {
      const u = P.rnd(opt.u0 ?? r + SQ, opt.u1 ?? U - r - SQ);
      const v = P.rnd(opt.v0 ?? r + SQ, opt.v1 ?? V - r - SQ);
      if (chasmDist(u, v) < r + (opt.chGap ?? gap)) continue;
      if (nearTown(u, v, r)) continue;
      if (v - wallAt(u) < r + gap || u - sideAt(v) < r + gap) continue;
      if (!far(u, v, r, gap)) continue;
      if (opt.test && !opt.test(u, v)) continue;
      return [u, v];
    }
    return null;
  };
  const blobMask = (grid, u, v, r, el, ang, nz, val = 1) => {
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    boxCells(u, v, r * el + SQ, (p) => {
      const du = cu[p] - u;
      const dv = cv[p] - v;
      const a = du * ca + dv * sa;
      const b = -du * sa + dv * ca;
      if (Math.hypot(a / el, b) + nz(cu[p], cv[p]) * r * 0.22 < r) grid.a[p] = val;
    });
  };
  // Hügel (Stufe 2) auf dem Hauptboden
  const Mm = mk();
  const mesas = [];
  for (let k = 0, n = [2, 1 + P.int(2), 2 + P.int(2)][sz]; k < n; k++) {
    let r = SQ * P.rnd(2.8, 4.2);
    let at2 = site(r, 3 * SQ);
    if (!at2) at2 = site((r *= 0.75), 2.6 * SQ);
    if (!at2) continue;
    blobMask(Mm, at2[0], at2[1], r, P.rnd(1, 1.5), P.rnd(0, 3.14), fbm(seed + 41 + k, SQ * 2.5, 2), 1);
    mesas.push({ u: at2[0], v: at2[1], r });
    blobs.push({ u: at2[0], v: at2[1], r: r * 1.3, kind: 'mesa' });
  }
  // Pilzbeete unter der Siedlung brauchen Platz (vor den Tümpeln reservieren)
  if (T && town) blobs.push({ u: (T.ut0 + T.ut1) / 2, v: T.front + 3.4 * SQ, r: 2.2 * SQ, kind: 'beds' });
  // Tümpel: Becken auf Stufe 0 (Wasser liegt nie auf einer Stufe)
  const Pb = mk();
  const pools = [];
  const nPools = waterMode === 'dry' ? 0 : waterMode === 'pools' ? 2 + (sz > 1 ? 1 : P.int(2)) : 1;
  for (let k = 0; k < nPools; k++) {
    const r = SQ * P.rnd(1.3, 1.9);
    const at2 = site(r, 2.6 * SQ);
    if (!at2) continue;
    blobMask(Pb, at2[0], at2[1], r, P.rnd(1, 1.4), P.rnd(0, 3.14), fbm(seed + 51 + k, SQ * 1.6, 2), 1);
    pools.push({ u: at2[0], v: at2[1], r });
    blobs.push({ u: at2[0], v: at2[1], r, kind: 'pool' });
  }
  // Becken bei den Pilzbeeten
  if (T && town && waterMode !== 'dry') {
    const bed = blobs.find((b) => b.kind === 'beds');
    const u = clamp(T.ur + (P.R() < 0.5 ? -1 : 1) * SQ * P.rnd(3.5, 5), T.ut0 + 2 * SQ, T.ut1 - 2 * SQ);
    const v = T.front + 4.2 * SQ;
    if (chasmDist(u, v) > 3.5 * SQ && (!lake || Math.hypot(u - lake.u, v - lake.v) > lake.r + 3 * SQ)) {
      blobMask(Pb, u, v, SQ * 1.35, 1.2, 0, fbm(seed + 59, SQ * 1.6, 2), 1);
      pools.push({ u, v, r: SQ * 1.35, beds: true });
      blobs.push({ u, v, r: SQ * 1.35, kind: 'pool' });
      if (bed) bed.u = clamp(2 * T.ur - u, T.ut0 + 2 * SQ, T.ut1 - 2 * SQ);
    }
  }
  // Felsinseln: freistehender Fels (2–5 Felder dick) mitten in der Halle; dazu Säulen als Gegenstände
  const Tm = mk();
  const towers = [];
  for (let k = 0, n = [3, 4, 7][sz] + P.int(2); k < n; k++) {
    const r = SQ * P.rnd(1.3, sz === 2 ? 2.7 : 2.4);
    const at2 = site(r, 2.7 * SQ, { chGap: 2.4 * SQ });
    if (!at2) continue;
    blobMask(Tm, at2[0], at2[1], r, P.rnd(1, 1.7), P.rnd(0, 3.14), fbm(seed + 61 + k, SQ * 1.5, 2), 1);
    towers.push({ u: at2[0], v: at2[1], r });
    blobs.push({ u: at2[0], v: at2[1], r: r * 1.3, kind: 'tower' });
  }

  // Simse an der Höhlenwand (Stufe 2): ein Band vor der Wand, abseits von Siedlung und Abgrundspitze
  const ledgeBands = [];
  for (let k = 0, n = sz === 2 ? 2 : 1; k < n; k++) {
    const len = SQ * P.rnd(8, 13);
    for (let tries = 0; tries < 30; tries++) {
      const ua = P.rnd(SQ, U - len - SQ);
      const ub = ua + len;
      if (T && ub > T.ut0 - 3 * SQ && ua < T.ut1 + 3 * SQ) continue;
      if (Math.abs((ua + ub) / 2 - uc1) < len / 2 + w0 / 2 + 3 * SQ) continue;
      if (ledgeBands.some(([a, b]) => ub > a - 3 * SQ && ua < b + 3 * SQ)) continue;
      ledgeBands.push([ua, ub, SQ * P.rnd(2.4, 3.4)]);
      break;
    }
  }
  const nLd = noise1(seed + 17, SQ * 2.5);
  // je Spalte: bis wohin (v) reicht ein Sims (−∞ = keiner)
  const bandCol = Float32Array.from(colU, (u) => {
    let m = -1e9;
    for (const [a, b, d] of ledgeBands) {
      if (u < a || u > b) continue;
      const taper = Math.min(1, (u - a) / (1.5 * SQ), (b - u) / (1.5 * SQ));
      m = Math.max(m, wallCol[Math.max(0, Math.min(nx - 1, colOf(u)))] + d * (0.55 + 0.45 * taper) + (nLd(u) - 0.5) * 0.5 * SQ);
    }
    return m;
  });

  // --- Boden und Stufen (vor dem Zeichnen) ------------------------------------------------------------------------------
  const lv0 = new Uint8Array(N);
  for (let p = 0; p < N; p++) {
    if (rockCell(p)) continue;
    const i = p % nx;
    const u = cu[p];
    const v = cv[p];
    F0.a[p] = 1;
    let l = 1;
    if (Cm.a[p] || Lb.a[p] || Pb.a[p]) l = 0;
    else if (Tm.a[p] || inLedge(u, v)) l = 3;
    else if (inTerraceC(i, u, v) || Mm.a[p] || v < bandCol[i]) l = 2;
    lv0[p] = l;
  }

  // --- Striche abgeben: grob (halbes Feld) für große Flächen ------------------------------------------------------------
  const gc = 35;
  const coarse = (pred) => {
    const G2 = new Grid(Wp, Hp, gc);
    for (let J = 0; J < G2.ny; J++) {
      for (let I = 0; I < G2.nx; I++) {
        let n = 0;
        for (let dj = 0; dj < 2; dj++) for (let di = 0; di < 2; di++) {
          const i = 2 * I + di;
          const j = 2 * J + dj;
          if (i < nx && j < ny && pred(j * nx + i)) n++;
        }
        G2.a[J * G2.nx + I] = n >= 2 ? 1 : 0;
      }
    }
    return G2;
  };
  const shift = (s) => ({ ...s, pts: s.pts.map(([x, y]) => [Math.round(x - pad), Math.round(y - pad)]) });
  // nur das größte zusammenhängende Bodenstück (kleine abgetrennte Reste an der Wand fallen weg)
  {
    const { lab, sizes } = regions(F0);
    const big = sizes.indexOf(Math.max(0, ...sizes));
    for (let p = 0; p < N; p++) if (lab[p] >= 0 && lab[p] !== big) (F0.a[p] = 0), (lv0[p] = 0);
  }
  const Fc = coarse((p) => F0.a[p]);
  {
    // grob gerastert kann ein schmaler Hals reißen: auch dort nur das größte Stück
    const { lab, sizes } = regions(Fc);
    const big = sizes.indexOf(Math.max(0, ...sizes));
    for (let q = 0; q < Fc.a.length; q++) {
      if (lab[q] < 0 || lab[q] === big) continue;
      Fc.a[q] = 0;
      const I = q % Fc.nx;
      const J = (q - I) / Fc.nx;
      for (let dj = 0; dj < 2; dj++) for (let di = 0; di < 2; di++) {
        const i = 2 * I + di;
        const j = 2 * J + dj;
        if (i < nx && j < ny) (F0.a[j * nx + i] = 0), (lv0[j * nx + i] = 0);
      }
    }
  }
  const caveStrokes = maskStrokes(Fc, gc * 0.78).map(shift);
  const high = [];
  for (const k of [1, 2, 3]) {
    const Mk = coarse((p) => F0.a[p] && lv0[p] >= k);
    // in den Fels hinein verbreitern: die Stufe schließt bündig an die Höhlenwand an
    const D = new Uint8Array(Mk.a.length);
    for (let J = 0; J < Mk.ny; J++) for (let I = 0; I < Mk.nx; I++) {
      const q = J * Mk.nx + I;
      if (Mk.a[q] || Fc.a[q]) continue;
      for (let dj = -1; dj <= 1 && !D[q]; dj++) for (let di = -1; di <= 1; di++) {
        const ii = I + di;
        const jj = J + dj;
        if (ii >= 0 && jj >= 0 && ii < Mk.nx && jj < Mk.ny && Mk.a[jj * Mk.nx + ii]) {
          D[q] = 1;
          break;
        }
      }
    }
    for (let q = 0; q < D.length; q++) if (D[q]) Mk.a[q] = 1;
    for (const s of maskStrokes(Mk, gc * 0.78)) high.push({ ...shift(s), lvl: k });
  }
  // zurückmalen: so sieht der Kartenbauer Boden und Stufen
  const F = paint(mk(), caveStrokes.map((s) => ({ ...s, pts: s.pts.map(([x, y]) => [x + pad, y + pad]) })));
  const lvl = new Uint8Array(N);
  for (const k of [1, 2, 3]) {
    const t = paint(mk(), high.filter((s) => s.lvl === k).map((s) => ({ ...s, pts: s.pts.map(([x, y]) => [x + pad, y + pad]) })));
    for (let p = 0; p < N; p++) if (t.a[p] && F.a[p]) lvl[p] = k;
  }
  const D = distField(F);

  // --- Wasser ----------------------------------------------------------------------------------------------------------
  const waterG = mk();
  const waterStrokes = [];
  const emitWater = (mask, gWide = false) => {
    const src = gWide ? coarse((p) => mask.a[p]) : mask;
    for (const s of maskStrokes(src, src.g * 0.8)) waterStrokes.push(shift(s));
  };
  // Tümpel: Wasser reicht unter die Felskante (die Stufe darüber deckt den Rand)
  if (pools.length) {
    const pw = mk();
    for (let p = 0; p < N; p++) if (Pb.a[p] && F.a[p]) pw.a[p] = 1;
    const grow = mk();
    paint(grow, canon(pools.map((q) => ({ r: q.r + 0.35 * SQ, pts: [[q.u, q.v]] }))));
    for (let p = 0; p < N; p++) if (grow.a[p] && F.a[p] && lvl[p] === 0 && Pb.a[p]) pw.a[p] = 1;
    emitWater(pw);
  }
  if (lake) {
    const lw = mk();
    for (let p = 0; p < N; p++) if (Lw.a[p] && F.a[p] && lvl[p] === 0) lw.a[p] = 1;
    emitWater(lw, true);
  }
  // Fluss am Grund des Abgrunds
  if (waterMode === 'stream') {
    const pts = [];
    const rs = [];
    for (let i = 0; i < axis.length; i += 3) {
      const r = Math.min(widths[i] / 2 - 0.75 * SQ, 0.95 * SQ);
      if (r < 0.25 * SQ) break;
      pts.push(gp(axis[i]));
      rs.push(r);
    }
    for (let i = 0; i + 1 < pts.length; i += 2) {
      const seg = pts.slice(i, i + 3);
      waterStrokes.push(shift({ k: 'brush', r: Math.round(rs[i]), pts: seg }));
    }
  }
  for (const s of waterStrokes) paint(waterG, [{ ...s, pts: s.pts.map(([x, y]) => [x + pad, y + pad]) }]);
  const deepW = waterG;

  // --- Begehbarkeit ----------------------------------------------------------------------------------------------------
  // wl: Stufe für die Begehung (−1 = nicht begehbar); trans: hier darf die Stufe wechseln (Rampe, Leiter, Tür)
  const wl = new Int8Array(N).fill(-1);
  const trans = mk();
  const ledgeG = mk();
  for (let p = 0; p < N; p++) {
    if (!F.a[p] || !inMap[p]) continue;
    if (deepW.a[p]) continue;
    const l = lvl[p];
    if (l === 0) {
      if (Lb.a[p] && !Lw.a[p]) wl[p] = 0;
      continue;
    }
    if (l === 3) {
      // Wachsims (begehbar, Leiter) oder Felsturm (nicht begehbar)
      if (T && cv[p] < T.dT + 2.1 * SQ && ledges.some(([a, b]) => cu[p] > a - 0.5 * SQ && cu[p] < b + 0.5 * SQ)) (wl[p] = 3), (ledgeG.a[p] = 1);
      continue;
    }
    wl[p] = l;
  }
  const scene = { cave: caveStrokes, high, water: waterStrokes, paths: [], grounds: [], objects: [], rooms: [], walls: [], openings: [] };
  const rampList = [];
  /** Rampe (kanonisch a unten → b oben) als Weg; Stufenwechsel dort erlaubt. */
  const addRamp = (a, b, r = 0.52 * SQ) => {
    const pa = gp(a);
    const pb = gp(b);
    scene.paths.push({ k: 'brush', r: Math.round(r), pts: [pa, pb].map(([x, y]) => [Math.round(x - pad), Math.round(y - pad)]) });
    paint(trans, [{ r: r + 4, pts: [pa, pb] }]);
    rampList.push({ a, b });
  };

  // Brücken: begehbar über dem Abgrund (Stufe 1)
  const bridges = [];
  const crossAt = (i) => {
    const a = axis[Math.max(0, i - 3)];
    const b = axis[Math.min(axis.length - 1, i + 3)];
    const da = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const nu = -Math.sin(da);
    const nv = Math.cos(da);
    const [u0, v0] = axis[i];
    const hit = (sg) => {
      for (let d = 0; d < 12 * SQ; d += g / 2) {
        const u = u0 + nu * d * sg;
        const v = v0 + nv * d * sg;
        const [x, y] = toMap(u, v);
        const q = at(x, y);
        if (q < 0) return null;
        if (F.a[q] && lvl[q] >= 1) return d;
      }
      return null;
    };
    const d1 = hit(1);
    const d2 = hit(-1);
    if (d1 == null || d2 == null) return null;
    return { u0, v0, nu, nv, d1, d2 };
  };
  const idxAtT = (t) => {
    let best = iIn;
    for (let i = iIn; i < axis.length; i++) if (Math.abs(tOf(i) - t) < Math.abs(tOf(best) - t)) best = i;
    return best;
  };
  const addBridge = (kind, i) => {
    const c = crossAt(i);
    if (!c) return null;
    const anchor = kind === 'rope' ? 0.75 * SQ : 0.95 * SQ;
    const a = [c.u0 - c.nu * (c.d2 + anchor), c.v0 - c.nv * (c.d2 + anchor)];
    const b = [c.u0 + c.nu * (c.d1 + anchor), c.v0 + c.nv * (c.d1 + anchor)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len > 12.5 * SQ || len < 2 * SQ) return null;
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const br = { kind, a, b, mid, len, ang: angMap(b[0] - a[0], b[1] - a[1]), t: tOf(i) };
    bridges.push(br);
    const ga = gp(a);
    const gb = gp(b);
    forStroke([ga, gb], kind === 'rope' ? 0.5 * SQ : 0.62 * SQ, (p) => {
      if (inMap[p]) wl[p] = 1;
    });
    return br;
  };
  addBridge('arch', idxAtT(tp));
  addBridge('rope', idxAtT(tb));
  if (sp.has('chasm') || sz === 2) {
    // zweite Seilbrücke: nahe dem Kartenrand oder zwischen Felsbogen und erster Brücke
    let i = iIn;
    while (i < axis.length - 1 && axis[i][1] > V - 2.5 * SQ) i++;
    const tries = [tOf(i), (tp + tb) / 2, Math.min(0.66, tb + 0.12), 0.06, 0.12, 0.42, 0.68, 0.72];
    for (const t of tries) if (bridges.every((b) => Math.abs(b.t - t) > 0.08) && addBridge('rope', idxAtT(t))) break;
  }

  // Rampen: Siedlung (ein Aufgang mit Tor), Hügel, Seeufer; Leitern zu den Wachsimsen
  const ladders = [];
  if (T) {
    const f = frontAt(T.ur);
    addRamp([T.ur, f + 1.45 * SQ], [T.ur, f - 1.3 * SQ], 0.55 * SQ);
    T.rampTop = [T.ur, f - 1.3 * SQ];
    T.rampBot = [T.ur, f + 1.45 * SQ];
    for (const [a, b] of ledges) {
      const inner = a === T.ut0 ? b : a;
      const dir = a === T.ut0 ? 1 : -1;
      const c = [inner, T.dT + 0.55 * SQ];
      ladders.push({ c, dir });
      paint(trans, canon([{ r: 0.5 * SQ, pts: [[inner - dir * 1.05 * SQ, c[1]], [inner + dir * 1.05 * SQ, c[1]]] }]));
    }
  }
  /** Rampen für eine Fläche höherer Stufe: Kandidaten an der Kante, möglichst zur Mitte der Karte. */
  const rampsFor = (cells, k, n, toward, gap = 4.5 * SQ) => {
    const cand = [];
    for (const p of cells) {
      if (!inMap[p] || lvl[p] !== k || p % 3) continue;
      for (const q of N4(p, nx, ny)) {
        if (q < 0 || lvl[q] !== k - 1 || !F.a[q]) continue;
        cand.push([p, q]);
        break;
      }
    }
    const chosen = [];
    const scored = cand.map(([p, q]) => {
      // Richtung bergauf aus der Umgebung
      let gx = 0;
      let gy = 0;
      const i0 = p % nx;
      const j0 = (p - i0) / nx;
      for (let dj = -5; dj <= 5; dj++) for (let di = -5; di <= 5; di++) {
        const i = i0 + di;
        const j = j0 + dj;
        if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
        const s = lvl[j * nx + i] >= k ? 1 : -1;
        gx += di * s;
        gy += dj * s;
      }
      const L = Math.hypot(gx, gy) || 1;
      const ux = gx / L;
      const uy = gy / L;
      const x = (X(p) + X(q)) / 2;
      const y = (Y(p) + Y(q)) / 2;
      const len = 1.4 * SQ;
      const a = [x - ux * len, y - uy * len];
      const b = [x + ux * len, y + uy * len];
      const pa = at(...a);
      const pb = at(...b);
      const ok = pa >= 0 && pb >= 0 && inMap[pa] && inMap[pb] && wl[pa] === k - 1 && wl[pb] === k && D[pa] * g > SQ * 0.6 && D[pb] * g > SQ * 0.6 && !deepW.a[pa];
      const s = ok ? -Math.hypot(x - toward[0], y - toward[1]) / SQ + P.R() * 6 : -1e9;
      return { x, y, a, b, s };
    }).filter((c) => c.s > -1e8).sort((p, q) => q.s - p.s);
    for (const c of scored) {
      if (chosen.length >= n) break;
      if (chosen.some((r) => Math.hypot(r.x - c.x, r.y - c.y) < gap)) continue;
      chosen.push(c);
      scene.paths.push({ k: 'brush', r: Math.round(0.52 * SQ), pts: [c.a, c.b].map(([x, y]) => [Math.round(x), Math.round(y)]) });
      paint(trans, [{ r: 0.52 * SQ + 4, pts: [[c.a[0] + pad, c.a[1] + pad], [c.b[0] + pad, c.b[1] + pad]] }]);
      rampList.push({ map: true, a: c.a, b: c.b });
    }
    return chosen.length;
  };
  const [cxm, cym] = toMap(U / 2, V * 0.6);
  // Flächen auf Stufe 2 mit Rampen: Hügel und Wandsimse (ohne Aufgang sind sie Fels, auf den man nicht kommt)
  const upper = [];
  for (const m of mesas) {
    const cells = [];
    boxCells(m.u, m.v, m.r * 1.7, (p) => {
      if (Mm.a[p] && Math.hypot(cu[p] - m.u, cv[p] - m.v) < m.r * 1.7) cells.push(p);
    });
    upper.push(cells);
  }
  for (const [a, b] of ledgeBands) {
    const cells = [];
    boxCells((a + b) / 2, 0, Math.max((b - a) / 2 + 0.5 * SQ, Math.max(...wallCol) + 5 * SQ), (p) => {
      if (lvl[p] === 2 && cu[p] >= a - 0.5 * SQ && cu[p] <= b + 0.5 * SQ && cv[p] < wallCol[p % nx] + 5 * SQ) cells.push(p);
    });
    upper.push(cells);
  }
  const nUp = upper.map((cells) => rampsFor(cells, 2, 2, [cxm, cym]));
  // mindestens zwei Rampen auf der Karte (Höhenwechsel): sonst an den Hochflächen enger gesetzt noch einmal
  for (let k = 0; k < upper.length && rampList.length < 2; k++) nUp[k] += rampsFor(upper[k], 2, 3 - nUp[k], [cxm, cym], 2.6 * SQ);
  upper.forEach((cells, k) => {
    if (!nUp[k]) for (const p of cells) if (lvl[p] === 2) wl[p] = -1;
  });
  if (lake) {
    // Ufer: vom Hauptboden hinab auf den Uferstreifen
    // Rampe von oben (Stufe 1) nach unten: Kandidaten auf Stufe 1 neben dem Uferstreifen
    const cand = [];
    boxCells(lake.u, lake.v, lake.r + SQ, (p) => {
      if (p % 2 || lvl[p] !== 1 || !inMap[p]) return;
      for (const q of N4(p, nx, ny)) if (q >= 0 && Lb.a[q] && !Lw.a[q]) return void cand.push(p);
    });
    let done = false;
    for (const p of shuffle(P, cand).slice(0, 80)) {
      const [u, v] = [cu[p], cv[p]];
      const du = lake.u - u;
      const dv = lake.v - v;
      const L = Math.hypot(du, dv) || 1;
      const a = [u - (du / L) * 1.4 * SQ, v - (dv / L) * 1.4 * SQ];
      const b = [u + (du / L) * 1.4 * SQ, v + (dv / L) * 1.4 * SQ];
      const pa = at(...toMap(...a));
      const pb = at(...toMap(...b));
      if (pa < 0 || pb < 0 || wl[pa] !== 1 || wl[pb] !== 0 || D[pa] * g < SQ) continue;
      addRamp(b, a);
      done = true;
      break;
    }
    if (!done) boxCells(lake.u, lake.v, lake.r + SQ, (p) => {
      if (Lb.a[p] && !Lw.a[p]) wl[p] = -1;
    });
  }

  // Räume der Siedlung: Szene, begehbar auf Stufe 2; die Mauern sperren (außer an Türen)
  const doors = [];
  const roomRects = [];
  const doorClear = mk();
  for (const r of rooms) {
    const [x1, y1] = toMap(r.u, r.v);
    const [x2, y2] = toMap(r.u + r.w, r.v + r.h);
    const rect = { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
    r.rect = rect;
    roomRects.push(rect);
    scene.rooms.push({ id: '', k: 'rect', ...rect, floor: r.purpose === 'forge' || r.purpose === 'cellar' ? 'earth' : 'stone' });
  }
  for (const rect of roomRects) {
    boxMap(rect.x - 10, rect.y - 10, rect.x + rect.w + 10, rect.y + rect.h + 10, (p) => {
      const x = X(p);
      const y = Y(p);
      if (x > rect.x + 22 && x < rect.x + rect.w - 22 && y > rect.y + 22 && y < rect.y + rect.h - 22) wl[p] = 2;
      else if (!roomRects.some((q) => x > q.x + 22 && x < q.x + q.w - 22 && y > q.y + 22 && y < q.y + q.h - 22)) wl[p] = -1;
    });
  }
  const doorAt = (u, v, horiz, kind = 'door') => {
    const [x, y] = toMap(u, v);
    const op = { id: '', k: kind, x: Math.round(x), y: Math.round(y), a: horiz ? 0 : 1.571, w: kind === 'window' ? 56 : 70 };
    scene.openings.push(op);
    if (kind !== 'window') {
      doors.push(op);
      const across = horiz ? [[x + pad, y + pad - 0.75 * SQ], [x + pad, y + pad + 0.75 * SQ]] : [[x + pad - 0.75 * SQ, y + pad], [x + pad + 0.75 * SQ, y + pad]];
      // Durchgang ein Feld tief zu beiden Seiten; davor bleibt beiderseits gut ein Feld frei (Türvorplatz)
      paint(trans, [{ r: 0.45 * SQ, pts: horiz ? [[x + pad, y + pad - 0.5 * SQ], [x + pad, y + pad + 0.5 * SQ]] : [[x + pad - 0.5 * SQ, y + pad], [x + pad + 0.5 * SQ, y + pad]] }]);
      paint(doorClear, [{ r: 0.62 * SQ, pts: horiz ? [[x + pad, y + pad - 0.95 * SQ], [x + pad, y + pad + 0.95 * SQ]] : [[x + pad - 0.95 * SQ, y + pad], [x + pad + 0.95 * SQ, y + pad]] }]);
      forStroke(across, 0.48 * SQ, (p) => {
        if (wl[p] < 0) wl[p] = 2;
      });
    }
    return op;
  };
  /** Mitte eines Felds (halbes Feld vom Rand) in einer Spanne a…b, möglichst nicht in der Mitte. */
  const slot = (a, b, avoid = null) => {
    const n = Math.max(1, Math.round((b - a) / SQ));
    const ks = [];
    for (let k = 0; k < n; k++) if (n < 3 || (k > 0 && k < n - 1) || n === 3) ks.push(k);
    const fine = ks.filter((k) => avoid == null || Math.abs(a + (k + 0.5) * SQ - avoid) > 1.2 * SQ);
    const list = fine.length ? fine : ks;
    return a + (list[P.int(list.length)] + 0.5) * SQ;
  };
  for (const r of rooms) {
    if (r.row === 0) {
      // Tür zur Terrasse, daneben ein Fenster
      const du = slot(r.u, r.u + r.w);
      r.door = doorAt(du, T.dT, true);
      if (r.w >= 3 * SQ) doorAt(slot(r.u, r.u + r.w, du), T.dT, true, 'window');
    } else {
      // hinterer Raum: Trennwand mit Tür zum vorderen Raum
      const a = Math.max(r.u, r.parent.u);
      const b = Math.min(r.u + r.w, r.parent.u + r.parent.w);
      const [x1, y1] = toMap(a, r.v + r.h);
      const [x2, y2] = toMap(b, r.v + r.h);
      scene.walls.push({ id: '', x1: Math.round(x1), y1: Math.round(y1), x2: Math.round(x2), y2: Math.round(y2), kind: 'stone' });
      doorAt(slot(a, b), r.v + r.h, true);
    }
  }
  // Tor: drei Mauern um das obere Ende des Aufgangs, in der hinteren eine Lücke mit dem Rollstein daneben
  let gate = null;
  if (T && town) {
    const f = frontAt(T.ur);
    const half = 1.25 * SQ;
    const back = f - 1.6 * SQ;
    const wallC = (a, b) => {
      const [x1, y1] = toMap(...a);
      const [x2, y2] = toMap(...b);
      scene.walls.push({ id: '', x1: Math.round(x1), y1: Math.round(y1), x2: Math.round(x2), y2: Math.round(y2), kind: 'stone' });
      return [[x1 + pad, y1 + pad], [x2 + pad, y2 + pad]];
    };
    const blockers = [wallC([T.ur - half, f + 0.35 * SQ], [T.ur - half, back]), wallC([T.ur + half, f + 0.35 * SQ], [T.ur + half, back]), wallC([T.ur - half, back], [T.ur + half, back])];
    const gapOp = doorAt(T.ur, back, true, 'gap');
    for (const seg of blockers) forStroke(seg, 12, (p) => {
      if (!(Math.hypot(X(p) - gapOp.x, Y(p) - gapOp.y) < 0.5 * SQ)) wl[p] = -1;
    });
    gate = { u: T.ur, v: back, op: gapOp };
  }

  // Reste einer Stufe ohne Rampe, Leiter oder Tür (Säume um Felstürme, Ufer ohne Abgang) zählen nicht als begehbar
  for (const k of [0, 1, 2, 3]) {
    const z = mk();
    for (let p = 0; p < N; p++) z.a[p] = wl[p] === k ? 1 : 0;
    const { lab, sizes } = regions(z);
    const hasT = new Uint8Array(sizes.length);
    for (let p = 0; p < N; p++) if (lab[p] >= 0 && trans.a[p]) hasT[lab[p]] = 1;
    const big = sizes.indexOf(Math.max(0, ...sizes));
    for (let p = 0; p < N; p++) {
      const l = lab[p];
      if (l < 0 || (k === 1 && l === big)) continue;
      if (!hasT[l] || sizes[l] < 60) wl[p] = -1;
    }
  }

  // --- Prüfraster: erreichbar? --------------------------------------------------------------------------------------
  const walkFrom = (block = null) => {
    const ok = (p) => wl[p] >= 0 && (!block || !block.a[p]);
    const { lab, sizes } = (() => {
      const z = mk();
      for (let p = 0; p < N; p++) z.a[p] = ok(p) ? 1 : 0;
      return regions(z);
    })();
    const big = sizes.indexOf(Math.max(0, ...sizes));
    let start = -1;
    let total = 0;
    for (let p = 0; p < N; p++) if (ok(p)) (total++, start < 0 && lab[p] === big && (start = p));
    const seen = new Uint8Array(N);
    if (start < 0) return { seen, total: 0, reached: 0 };
    const st = [start];
    seen[start] = 1;
    let reached = 0;
    while (st.length) {
      const p = st.pop();
      reached++;
      for (const q of N4(p, nx, ny)) {
        if (q < 0 || seen[q] || !ok(q)) continue;
        if (wl[q] !== wl[p] && !trans.a[p] && !trans.a[q]) continue;
        seen[q] = 1;
        st.push(q);
      }
    }
    return { seen, total, reached };
  };
  const base = walkFrom();
  const connected = base.total > 0 && base.reached >= base.total * 0.985;

  // --- Wege, die frei bleiben: Ausgänge, Brückenköpfe, Rampen, Tor ----------------------------------------------------------
  const lanes = mk();
  const keys = [];
  // Ausgänge: begehbare Stücke an den Kartenrändern (Stufe 1)
  const edgeSides = [];
  {
    const sides = [
      (k) => at(k * g + 1, g * 1.5),
      (k) => at(W - g * 1.5, k * g + 1),
      (k) => at(k * g + 1, H - g * 1.5),
      (k) => at(g * 1.5, k * g + 1),
    ];
    for (let s = 0; s < 4; s++) {
      const n = s % 2 ? Math.floor(H / g) : Math.floor(W / g);
      let run = [];
      const runs = [];
      for (let k = 0; k <= n; k++) {
        const p = k < n ? sides[s](k) : -1;
        if (p >= 0 && wl[p] >= 1 && base.seen[p]) run.push(p);
        else {
          if (run.length * g >= 3 * SQ) runs.push(run);
          run = [];
        }
      }
      if (runs.length) edgeSides.push(s);
      for (const r of runs) {
        const parts = r.length * g > 16 * SQ ? [0.25, 0.75] : [0.5];
        for (const t of parts) keys.push({ p: r[Math.floor((r.length - 1) * t)], kind: 'exit' });
      }
    }
  }
  const keyAt = (x, y, kind) => {
    const p = at(x, y);
    if (p >= 0 && wl[p] >= 0) keys.push({ p, kind });
  };
  for (const b of bridges) {
    const ux = Math.cos(b.ang);
    const uy = Math.sin(b.ang);
    const [ax, ay] = toMap(...b.a);
    const [bx, by] = toMap(...b.b);
    keyAt(ax - ux * 0.6 * SQ, ay - uy * 0.6 * SQ, 'bridge');
    keyAt(bx + ux * 0.6 * SQ, by + uy * 0.6 * SQ, 'bridge');
  }
  {
    // Umweg um das Ende des Abgrunds
    const [x, y] = toMap(axis[axis.length - 1][0], (vEnd + wallAt(uc1)) / 2);
    keyAt(x, y, 'detour');
  }
  for (const r of rampList) {
    const a = r.map ? r.a : toMap(...r.a);
    const b = r.map ? r.b : toMap(...r.b);
    keyAt(...a, 'ramp');
    keyAt(...b, 'ramp');
  }
  for (const d of doors) {
    // nur die Seite draußen (die Räume richtet furnishRoom ein, die Türvorplätze bleiben dort frei)
    for (const sg of [-1, 1]) {
      const x = d.x - Math.sin(d.a) * sg * 0.7 * SQ;
      const y = d.y + Math.cos(d.a) * sg * 0.7 * SQ;
      if (!roomRects.some((q) => x > q.x && x < q.x + q.w && y > q.y && y < q.y + q.h)) keyAt(x, y, 'door');
    }
  }
  {
    // Kosten: Kanten zwischen Stufen (ohne Rampe) gesperrt, Nähe zur Wand teurer
    const cost = new Float32Array(N);
    for (let p = 0; p < N; p++) {
      if (wl[p] < 0) {
        cost[p] = Infinity;
        continue;
      }
      let edge = false;
      for (const q of N4(p, nx, ny)) if (q >= 0 && wl[q] >= 0 && wl[q] !== wl[p] && !trans.a[p] && !trans.a[q]) edge = true;
      cost[p] = edge ? Infinity : 1 + Math.max(0, 3 - D[p] * 0.5) * 0.6;
    }
    const conn = [];
    const ks = keys.filter((k) => base.seen[k.p]);
    if (ks.length) conn.push(ks[0]);
    const rest = ks.slice(1);
    while (rest.length) {
      // nächster Schlüsselpunkt zum verbundenen Netz
      let bi = 0;
      let bj = 0;
      let bd = Infinity;
      for (let i = 0; i < rest.length; i++) {
        for (let j = 0; j < conn.length; j++) {
          const d = Math.hypot(F.cx(rest[i].p) - F.cx(conn[j].p), F.cy(rest[i].p) - F.cy(conn[j].p));
          if (d < bd) (bd = d), (bi = i), (bj = j);
        }
      }
      const a = rest.splice(bi, 1)[0];
      const keep = [cost[a.p], cost[conn[bj].p]];
      cost[a.p] = cost[conn[bj].p] = 1;
      const path = astar(cost, nx, ny, a.p, conn[bj].p, 1);
      [cost[a.p], cost[conn[bj].p]] = keep;
      if (path) paint(lanes, [{ r: 0.72 * SQ, pts: path.filter((_, i) => i % 3 === 0 || i === path.length - 1).map((p) => [F.cx(p), F.cy(p)]) }]);
      conn.push(a);
    }
  }
  for (const r of rampList) {
    const a = r.map ? r.a : toMap(...r.a);
    const b = r.map ? r.b : toMap(...r.b);
    paint(lanes, [{ r: 0.75 * SQ, pts: [[a[0] + pad, a[1] + pad], [b[0] + pad, b[1] + pad]] }]);
  }
  for (const b of bridges) paint(lanes, canon([{ r: 0.7 * SQ, pts: [b.a, b.b] }]));

  // --- Einrichten --------------------------------------------------------------------------------------------------------
  const objects = [];
  const occ = mk();
  const rugOcc = mk();
  const sizeOf = (t, v = 0) => {
    if (OWN[t]) return OWN[t](v);
    if (t === 'tree') return [120, 120];
    if (t === 'bush' || t === 'rock') return [90, 90];
    const s = o.size ? o.size(t) : null;
    return s && s[0] > 0 ? s : [60, 60];
  };
  const inRoom = (x, y, m = 20) => roomRects.find((rm) => x > rm.x + m && y > rm.y + m && x < rm.x + rm.w - m && y < rm.y + rm.h - m);
  /**
   * Passt ein Gegenstand (Radius r) an (x, y)? opt: rug, room (im Raum), lane (darf auf Wege), anyLevel, level (nur auf
   * dieser Stufe), void (über den Abgrund), water (ins Wasser), edge (Abstand zum Kartenrand).
   */
  const fits = (x, y, r, opt = {}) => {
    const m = opt.edge ?? r * 0.6;
    if (x < m || y < m || x > W - m || y > H - m) return false;
    const p0 = at(x, y);
    if (p0 < 0) return false;
    if (opt.room) {
      const rm = inRoom(x, y, Math.min(r * 0.8, 30));
      if (!rm) return false;
      for (let k = 0; k < 17; k++) {
        const rr = k === 16 ? 0 : k < 8 ? r * 0.85 : r * 0.45;
        const q = at(x + Math.cos(k * 0.785 + (k >= 8 ? 0.39 : 0)) * rr, y + Math.sin(k * 0.785 + (k >= 8 ? 0.39 : 0)) * rr);
        if (q < 0 || (opt.rug ? rugOcc.a[q] : occ.a[q]) || !inRoom(X(q), Y(q), 8)) return false;
        if (opt.keepDoor && (doorClear.a[q] || trans.a[q])) return false;
      }
      return true;
    }
    if (inRoom(x, y, -24)) return false;
    if (opt.free) {
      // auf Fels ohne Aufgang (Felsinsel): nur Boden und Platz prüfen
      for (let k = 0; k < 9; k++) {
        const rr = k === 8 ? 0 : r * 0.85;
        const q = at(x + Math.cos(k * 0.785) * rr, y + Math.sin(k * 0.785) * rr);
        if (q < 0 || !F.a[q] || occ.a[q]) return false;
      }
      return true;
    }
    const L = wl[p0];
    if (!opt.void && !opt.water && L < 0 && !opt.anyLevel) return false;
    for (let k = 0; k < 17; k++) {
      // zwei Ringe und die Mitte: auch kleine Nachbarn werden bemerkt
      const rr = k === 16 ? 0 : k < 8 ? r * 0.85 : r * 0.45;
      const q = at(x + Math.cos(k * 0.785 + (k >= 8 ? 0.39 : 0)) * rr, y + Math.sin(k * 0.785 + (k >= 8 ? 0.39 : 0)) * rr);
      if (q < 0 || !F.a[q] || !inMap[q]) return false;
      if (inRoom(X(q), Y(q), -24)) return false;
      if (opt.water === 'only' ? !deepW.a[q] : !opt.water && deepW.a[q]) return false;
      if (!opt.void && !opt.water && wl[q] < 0) return false;
      if (!opt.anyLevel && !opt.void && !opt.water && wl[q] !== L) return false;
      if (opt.level != null && wl[q] !== opt.level) return false;
      if (trans.a[q] && !opt.onTrans) return false;
      if (opt.keepDoor && doorClear.a[q]) return false;
      if (opt.rug ? rugOcc.a[q] : occ.a[q]) return false;
      if (!opt.rug && !opt.lane && lanes.a[q]) return false;
    }
    return true;
  };
  const mark = (grid, x, y, r) => paint(grid, [{ r, pts: [[x + pad, y + pad]] }]);
  const place = (t, x, y, opt = {}) => {
    if (!known(t)) return null;
    const s = opt.s ?? 1;
    const v = opt.v ?? P.int(1000);
    const [w, h] = sizeOf(t, v);
    const r = Math.max(w, h) * s * (opt.fp ?? 0.42);
    if (!opt.force && !fits(x, y, r, { ...opt, keepDoor: !DOOR_OK.has(t) })) return null;
    const ob = { id: '', t, x: Math.round(x), y: Math.round(y), rot: ((Math.round(opt.rot ?? P.rnd(0, 360)) % 360) + 360) % 360, s: Math.round(s * 100) / 100, v };
    if (opt.front) objects.unshift(ob);
    else objects.push(ob);
    if (opt.rug || FLAT.has(t)) mark(rugOcc, x, y, r * 0.9);
    else mark(occ, x, y, (opt.foot ?? r * 0.95) + (opt.pad || 0));
    return ob;
  };
  const near = (t, x, y, radius, opt = {}, tries = 14) => {
    for (let k = 0; k < tries; k++) {
      const a = P.rnd(0, 6.283);
      const d = radius * Math.sqrt(P.R());
      const ob = place(t, x + Math.cos(a) * d, y + Math.sin(a) * d, typeof opt === 'function' ? opt() : opt);
      if (ob) return ob;
    }
    return null;
  };
  /** Begehbare Zellen (Stichprobe) mit Wandabstand dmin…dmax (Felder) und Filter. */
  const cellsWhere = (dmin, dmax, filter = null, step = 3) => {
    const out = [];
    for (let p = 0; p < N; p += step) {
      if (wl[p] < 0 || !inMap[p] || !F.a[p]) continue;
      const d = (D[p] * g) / SQ;
      if (d < dmin || d > dmax) continue;
      if (filter && !filter(p)) continue;
      out.push(p);
    }
    return out;
  };
  const placeIn = (t, cells, opt = {}, tries = 16) => {
    for (let k = 0; k < tries && cells.length; k++) {
      const p = cells[P.int(cells.length)];
      const x = X(p) + P.rnd(-5, 5);
      const y = Y(p) + P.rnd(-5, 5);
      const ob = place(t, x, y, typeof opt === 'function' ? opt(x, y) : opt);
      if (ob) return ob;
    }
    return null;
  };
  /** Richtung zur nächsten Wand (Bildoberseite zur Wand: + 90°). */
  const wallDir = (x, y) => {
    const e = g * 1.5;
    const dd = (px, py) => {
      const p = at(px, py);
      return p < 0 ? 0 : D[p];
    };
    return Math.atan2(-(dd(x, y + e) - dd(x, y - e)), -(dd(x + e, y) - dd(x - e, y)));
  };
  const toWall = (x, y) => rad(wallDir(x, y)) + 90;
  const lights = [];
  const lit = (ob, opt = true) => {
    if (ob) lights.push({ ob, optional: opt });
    return ob;
  };

  // Abgrund: Tiefe als dunkle Flecken längs der Achse, Asche am Grund
  {
    const stream = waterMode === 'stream';
    const grounds = [];
    let run = [];
    for (let i = 0; i < axis.length; i += 3) {
      const [x, y] = toMap(...axis[i]);
      if (x < 0 || y < 0 || x > W || y > H) continue;
      run.push([Math.round(x), Math.round(y), widths[i]]);
    }
    for (let i = 0; i + 1 < run.length; i += 4) {
      const seg = run.slice(i, i + 5);
      grounds.push({ k: 'brush', g: 'ash', r: Math.round(Math.max(20, (seg.reduce((s, q) => s + q[2], 0) / seg.length) * 0.42)), pts: seg.map(([x, y]) => [x, y]) });
    }
    if (!stream) scene.grounds.push(...grounds);
    const [vs] = sizeOf('voidShade');
    for (let i = 0; i < run.length; i += 4) {
      const [x, y, w] = run[i];
      if (w < 0.9 * SQ) continue;
      const ob = { id: '', t: 'voidShade', x, y, rot: P.int(360), s: Math.round(((w * (stream ? 0.7 : 0.98)) / (vs || 140)) * 100) / 100, v: stream ? 1 : 0 };
      if (known('voidShade')) objects.unshift(ob);
    }
  }
  // Brücken
  for (const b of bridges) {
    const [x, y] = toMap(...b.mid);
    if (b.kind === 'rope') {
      const n = clamp(Math.ceil(b.len / SQ), 4, 12);
      place('ropeBridge', x, y, { v: n - 4, rot: rad(b.ang), force: true, s: Math.round((b.len / (n * SQ)) * 100) / 100 });
      // Pfosten-Fackeln oder Leuchtflechten an den Brückenköpfen
      const [ax, ay] = toMap(...b.a);
      lit(near(P.R() < 0.5 ? 'glowLichen' : 'glowFungus', ax, ay, SQ * 1.4, { rug: true, s: P.rnd(0.7, 1), v: P.int(4), lane: true }, 10));
    } else {
      const [, bh] = sizeOf('naturalBridge');
      place('naturalBridge', x, y, { rot: rad(b.ang) - 90, force: true, s: clamp((b.len + 0.4 * SQ) / bh, 0.9, 2.7) });
    }
  }
  // Rampen der Siedlung als gehauene Treppe
  if (T && town) {
    const [x1, y1] = toMap(...T.rampBot);
    const [x2, y2] = toMap(...T.rampTop);
    const a = Math.atan2(y2 - y1, x2 - x1);
    const [, sh] = sizeOf('stairs');
    place('stairs', (x1 + x2) / 2, (y1 + y2) / 2, { rot: rad(a) - 90, force: true, rug: true, s: clamp(Math.hypot(x2 - x1, y2 - y1) / (sh || 140), 0.8, 1.6) });
  }

  // --- Siedlung einrichten ----------------------------------------------------------------------------------------------
  const live = inh === 'underfolk';
  if (T) {
    for (const r of rooms) furnishRoom(r);
    if (gate) {
      // Rollstein in seiner Rille neben der Torlücke (innen), daneben Wache mit Licht
      const [x, y] = toMap(gate.u + 1.05 * SQ, gate.v - 0.42 * SQ);
      place('rollingStone', x, y, { rot: rad(angMap(1, 0)), v: live ? 0 : 1, force: true });
      if (live) {
        const [lx, ly] = toMap(gate.u - 1.6 * SQ, gate.v - 0.9 * SQ);
        lit(place('lantern', lx, ly, { s: 0.9, anyLevel: true }) || near('lantern', lx, ly, SQ, { s: 0.9 }), false);
        const [cx, cy] = toMap(gate.u + 1.9 * SQ, gate.v - 1.1 * SQ);
        near('weaponRack', cx, cy, SQ, { rot: rad(angMap(0, -1)) + 90, s: 0.8 });
      }
    }
    // Wachsimse: Leiter, Brüstung, Kisten, Licht
    for (const ld of ladders) {
      const [x, y] = toMap(...ld.c);
      // Bildoberseite (Haken) zum Sims
      place('ropeLadder', x, y, { rot: rad(angMap(ld.dir, 0)) - 90, force: true, rug: true });
      const lu = ld.dir > 0 ? T.ut0 + 1.2 * SQ : T.ut1 - 1.2 * SQ;
      const [bx, by] = toMap(lu, T.dT + 1.25 * SQ);
      place('barricade', bx, by, { rot: rad(angMap(0, 1)) + 90, s: 0.7, level: 3, force: true });
      const [kx, ky] = toMap(lu - ld.dir * 0.3 * SQ, T.dT - 1.1 * SQ);
      if (live) {
        near(P.R() < 0.5 ? 'crate' : 'barrel', kx, ky, 0.6 * SQ, { s: 0.8, level: 3 });
        lit(near('glowFungus', kx, ky, SQ, { rug: true, s: 0.7, v: 2, level: 3 }), false);
      } else near('web', kx, ky, SQ, { rug: true, s: 0.8, level: 3 });
    }
    // Seilaufzug über der Terrassenkante (zweiter Weg hinauf, von oben bedient)
    if (town) {
      const cands = [];
      for (let u = T.ut0 + T.ledgeW + 1.5 * SQ; u < T.ut1 - T.ledgeW - 1.5 * SQ; u += 0.5 * SQ) if (Math.abs(u - T.ur) > 3.2 * SQ) cands.push(u);
      for (const u of shuffle(P, cands).slice(0, 6)) {
        const [x, y] = toMap(u, frontAt(u) - 0.15 * SQ);
        const ob = place('pulleyLift', x, y, { rot: rad(angMap(0, 1)) - 90, force: !lanes.a[at(x, y)], s: 1, anyLevel: true, fp: 0.4 });
        if (ob) break;
      }
      // Pilzbeete unten vor der Terrasse, daneben das Becken
      const bed = live ? blobs.find((b) => b.kind === 'beds') : null;
      if (bed) {
        let n = 0;
        for (let k = 0; k < 12 && n < 2 + sz; k++) {
          const u = bed.u + (k - 5.5) * 0.55 * SQ * (k % 2 ? 1 : -1);
          const [x, y] = toMap(u, T.front + P.rnd(2.8, 3.6) * SQ);
          if (place('fungusBeds', x, y, { rot: rad(angMap(0, 1)) - 90 + P.rnd(-6, 6), s: 1, fp: 0.4, level: 1 })) n++;
        }
        const [bx, by] = toMap(bed.u, T.front + 3.2 * SQ);
        if (live) near('baskets', bx, by, 2.5 * SQ, { s: 0.8, level: 1 });
        lit(near('glowLichen', bx, by, 2.5 * SQ, { rug: true, s: 0.9, level: 1 }));
      }
      // Fassade: gehauene Pfeiler zwischen Türen und Fenstern
      for (const r of rooms.filter((q) => q.row === 0)) {
        for (let u = r.u + 0.5 * SQ; u < r.u + r.w - 0.4 * SQ; u += SQ) {
          const [x, y] = toMap(u, T.dT + 15);
          if (scene.openings.some((op) => Math.hypot(op.x - x, op.y - y) < 0.95 * SQ)) continue;
          if (P.R() < 0.45) continue;
          place('rockFacade', x, y, { v: P.int(4) * 2, rot: rad(angMap(0, -1)) + 90, force: true, fp: 0.3 });
        }
      }
      if (!live) {
        // verlassen: Schutt, Netze, Knochen auf der Terrasse
        const [tx, ty] = toMap((T.ut0 + T.ut1) / 2, T.dT + T.tdep / 2);
        for (let k = 0; k < 3 + sz; k++) near(P.R() < 0.5 ? 'rubble' : 'web', tx, ty, (T.ut1 - T.ut0) / 2, () => ({ s: P.rnd(0.6, 0.9), level: 2, rug: P.R() < 0.4 }), 10);
        near('bones', tx, ty, (T.ut1 - T.ut0) / 2, { rug: true, s: 0.9, level: 2 });
      } else {
        // Licht und Leben auf der Terrasse
        for (let k = 0; k < 1 + sz; k++) {
          const u = lerp(T.ut0 + T.ledgeW, T.ut1 - T.ledgeW, (k + 0.5) / (1 + sz)) + P.rnd(-1, 1) * SQ;
          const [x, y] = toMap(u, T.dT + 0.8 * SQ);
          lit(near(k % 2 ? 'glowFungus' : 'crystal', x, y, 0.8 * SQ, { s: k % 2 ? 0.8 : 0.6, rug: !(k % 2 === 0), v: P.int(4), level: 2 }, 10), false);
        }
        const [gx, gy] = toMap(T.ur + (P.R() < 0.5 ? -3 : 3) * SQ, T.dT + 1.7 * SQ);
        near(P.R() < 0.5 ? 'crate' : 'barrel', gx, gy, SQ, { s: 0.85, level: 2 });
      }
    }
  }

  // --- Pilzhaine --------------------------------------------------------------------------------------------------------
  const groves = [];
  {
    const nG = (sp.has('fungus_forest') ? 2 : 1) + (sz >= 1 ? 1 : 0) - (sp.has('fungus_forest') ? 0 : P.R() < 0.4 ? 1 : 0);
    for (let k = 0; k < Math.max(1, Math.min(3, nG)); k++) {
      const r = SQ * P.rnd(4, sz === 0 ? 5 : 7) * (sp.has('fungus_forest') ? 1.2 : 1);
      let best = null;
      for (let tries = 0; tries < 60; tries++) {
        const p = P.int(N);
        if (!inMap[p] || wl[p] < 1 || wl[p] > 2 || D[p] * g < SQ * 2.5) continue;
        const x = X(p);
        const y = Y(p);
        if (groves.some((q) => Math.hypot(q.x - x, q.y - y) < q.r + r + 2 * SQ)) continue;
        if (chasmDist(...toCan(x, y)) < r * 0.7 + SQ) continue;
        if (T && toCan(x, y)[1] < T.front + 2.5 * SQ && toCan(x, y)[0] < T.ut1 + 2 * SQ) continue;
        // feucht: nahe Wasser bevorzugt
        const wet = pools.some((q) => Math.hypot(...toMap(q.u, q.v).map((c, i) => c - [x, y][i])) < q.r + r + 2 * SQ) || (lake && Math.hypot(...toMap(lake.u, lake.v).map((c, i) => c - [x, y][i])) < lake.r + r + 3 * SQ);
        const s = (wet ? 2 : 0) + P.R() + (D[p] * g) / SQ / 6 + (wl[p] === 2 ? 1.5 : 0) - (lanes.a[p] ? 1.2 : 0);
        if (!best || s > best.s) best = { x, y, r, s };
      }
      if (best) groves.push(best);
    }
    let gi = 0;
    for (const gr of groves) {
      const pal = P.int(3);
      // Riesenpilze im Poisson-Abstand 3–5 Felder
      const pts = [];
      for (let k = 0; k < 140 && pts.length < Math.round((gr.r * gr.r) / (SQ * SQ * 5.5)) + 2; k++) {
        const a = P.rnd(0, 6.283);
        const d = gr.r * Math.sqrt(P.R());
        const x = gr.x + Math.cos(a) * d;
        const y = gr.y + Math.sin(a) * d;
        if (pts.some(([px, py]) => Math.hypot(px - x, py - y) < SQ * P.rnd(3, 4.2))) continue;
        const edge = d > gr.r * 0.72;
        const glow = edge && P.R() < 0.55;
        const t = glow ? 'giantMushroomGlow' : 'giantMushroom';
        const s = P.rnd(0.85, 1.4) * [0.82, 0.95, 1][sz];
        // die Hüte überdecken den Abgrund und seine Brücken nicht
        if (chasmDist(...toCan(x, y)) < 120 * s + 0.3 * SQ || bridges.some((b) => Math.hypot(...toMap(...b.mid).map((c, i) => c - [x, y][i])) < b.len / 2 + 120 * s)) continue;
        // der Hut darf über alles ragen, nur der Stiel steht im Weg
        const ob = place(t, x, y, { s, v: (P.R() < 0.7 ? pal : (pal + 1) % 3) * 6 + P.int(6), fp: 0.14, foot: SQ * 0.45, rot: P.rnd(0, 360), lane: true });
        if (ob) {
          pts.push([x, y]);
          if (glow) lit(ob);
        }
      }
      // kleine Pilze dazwischen, Leuchtpilze am Rand
      for (let k = 0; k < Math.round(gr.r / SQ) * 3 + 3; k++) near(P.R() < 0.55 ? 'bush' : 'mushrooms', gr.x, gr.y, gr.r, () => ({ s: P.rnd(0.5, 0.9), fp: 0.36 }), 6);
      // Moder und Pilzgeflecht am Boden
      for (let k = 0; k < 2; k++) {
        const a = P.rnd(0, 6.283);
        const d = gr.r * P.rnd(0, 0.5);
        scene.grounds.push({ k: 'brush', g: 'mud', r: Math.round(gr.r * P.rnd(0.22, 0.32)), pts: [[Math.round(gr.x + Math.cos(a) * d), Math.round(gr.y + Math.sin(a) * d)]] });
      }
      for (let k = 0; k < 2 + P.int(2); k++) {
        const a = P.rnd(0, 6.283);
        lit(place('glowFungus', gr.x + Math.cos(a) * gr.r * 0.9, gr.y + Math.sin(a) * gr.r * 0.9, { rug: true, s: P.rnd(0.7, 1.1), v: P.int(4) }));
      }
      if (gi === 0 && sp.has('spore_field')) sporeField(gr);
      gi++;
    }
    if (sp.has('spore_field') && !groves.length) sporeField(null);
    // jede Halle hat Riesenpilze: fehlen sie (kein Platz für einen Hain), ein paar einzeln an freien Stellen
    const giants = () => objects.filter((ob) => ob.t === 'giantMushroom' || ob.t === 'giantMushroomGlow').length;
    const free = cellsWhere(2, 99, (p) => wl[p] >= 1 && wl[p] <= 2 && chasmDist(cu[p], cv[p]) > 2.2 * SQ);
    for (let k = 0; k < 40 && giants() < 3; k++) {
      const p = free.length ? free[P.int(free.length)] : -1;
      if (p < 0) break;
      const t = P.R() < 0.4 ? 'giantMushroomGlow' : 'giantMushroom';
      const ob = place(t, X(p), Y(p), { s: P.rnd(0.75, 1.05) * [0.82, 0.95, 1][sz], v: P.int(18), fp: 0.14, foot: SQ * 0.45, lane: true });
      if (ob && t === 'giantMushroomGlow') lit(ob);
    }
  }
  function sporeField(gr) {
    const cells = cellsWhere(1.6, 99, (p) => wl[p] === 1 && !lanes.a[p]);
    let anchor = null;
    let n = 0;
    // am Rand des Hains, sonst (oder wenn dort kein Platz ist) an freien Stellen
    for (let a = 0; a < 6 && n < 2; a++) {
      anchor = a === 0 && gr ? { x: gr.x + gr.r * 0.6, y: gr.y } : cells.length ? { x: X(cells[P.int(cells.length)]), y: Y(cells[P.int(cells.length)]) } : null;
      if (!anchor) return;
      for (let k = 0; k < 20 && n < 3 + sz; k++) if (near('sporeCloud', anchor.x, anchor.y, SQ * 4, { rug: true, s: P.rnd(0.8, 1.15), lane: true }, 4)) n++;
    }
    for (let k = 0; k < 2; k++) near('boneScatter', anchor.x, anchor.y, SQ * 3, { rug: true, s: 0.9 });
    near('bones', anchor.x, anchor.y, SQ * 3, { rug: true, s: 0.9 });
  }

  // --- See, Tümpel, Wasserfall -----------------------------------------------------------------------------------------
  if (lake) {
    const glow = sp.has('glow_lake');
    const cells = [];
    for (let p = 0; p < N; p += 2) if (deepW.a[p] && Lw.a[p] && inMap[p] && D[p] * g > SQ) cells.push(p);
    for (let k = 0, n = glow ? 4 + sz * 2 : 1 + sz; k < n; k++) {
      const p = cells.length ? cells[P.int(cells.length)] : -1;
      if (p < 0) break;
      if (glow) lit(place('glowWater', X(p), Y(p), { water: 'only', rug: true, s: P.rnd(0.8, 1.3), v: P.int(4), fp: 0.3 }), false);
      else place('rock', X(p), Y(p), { water: 'only', s: P.rnd(0.4, 0.9) });
    }
    if (glow && !objects.some((ob) => ob.t === 'glowWater')) glowFallback();
    // Ufer: Kies auf dem Uferstreifen, Leuchtflechten
    const shore = [];
    for (let p = 0; p < N; p += 3) if (wl[p] === 0 && inMap[p]) shore.push(p);
    for (let k = 0, n = Math.min(4, Math.round(shore.length / 120) + 1); k < n; k++) {
      const p = shore.length ? shore[P.int(shore.length)] : -1;
      if (p >= 0) scene.grounds.push({ k: 'brush', g: 'gravel', r: Math.round(SQ * P.rnd(0.7, 1)), pts: [[Math.round(X(p)), Math.round(Y(p))]] });
    }
    for (let k = 0; k < (glow ? 4 : 2); k++) lit(placeIn('glowLichen', shore, { rug: true, s: P.rnd(0.8, 1.1), v: P.int(4), level: 0 }, 8));
    if (glow) {
      const bank = cellsWhere(1, 99, (p) => wl[p] === 1 && Math.hypot(cu[p] - lake.u, cv[p] - lake.v) < lake.r + 3 * SQ);
      for (let k = 0; k < 3; k++) lit(placeIn('giantMushroomGlow', bank, { s: P.rnd(0.7, 1), fp: 0.14, foot: SQ * 0.45, v: P.int(18) }, 12));
    }
    placeIn('boat', cells.filter((p) => Lw.a[p]), { water: 'only', s: 0.9, rot: P.rnd(0, 360) }, 6);
  }
  for (const q of pools) {
    const [x, y] = toMap(q.u, q.v);
    if (params.water !== 'dry' && P.R() < 0.7) near('rimstone', x, y, q.r + SQ * 1.4, () => ({ rug: true, s: P.rnd(0.7, 1), level: 1 }), 10);
    if (P.R() < 0.6) lit(near('glowLichen', x, y, q.r + SQ * 1.5, () => ({ rug: true, s: P.rnd(0.7, 1), v: P.int(4), level: 1 }), 10));
  }
  if (sp.has('waterfall')) {
    // Wasser stürzt über die Kante: in den See oder in den Abgrund
    const nearBridge = (p) => bridges.some((b) => {
      const [bx, by] = toMap(...b.mid);
      return Math.hypot(X(p) - bx, Y(p) - by) < b.len / 2 + 1.5 * SQ;
    });
    const rimTo = (mask) => {
      const cand = [];
      for (let p = 0; p < N; p += 2) {
        if (lvl[p] !== 1 || !inMap[p] || trans.a[p]) continue;
        for (const q of N4(p, nx, ny)) if (q >= 0 && mask(q) && !nearBridge(p)) cand.push([p, q]);
      }
      return cand;
    };
    // der Reihe nach: in den See, in den Abgrund, in einen Tümpel – bis eine Stelle ganz auf der Karte liegt
    const groups = [lake ? rimTo((q) => Lw.a[q] && lvl[q] === 0) : [], rimTo((q) => Cm.a[q] && lvl[q] === 0), rimTo((q) => Pb.a[q] && lvl[q] === 0)];
    const cand = groups.flatMap((list) => shuffle(P, list).slice(0, 30));
    for (const [p, q] of cand) {
      const a = Math.atan2(Y(q) - Y(p), X(q) - X(p));
      const x = X(p) + Math.cos(a) * 60;
      const y = Y(p) + Math.sin(a) * 60;
      // ganz auf der Karte (Bild etwa 140 × 170 px)
      if (x < 95 || y < 95 || x > W - 95 || y > H - 95) continue;
      if (place('caveFall', x, y, { rot: rad(a) - 90, rug: true, force: true })) break;
    }
  }

  // --- Bewohner (außer der Siedlung) und Glanzstücke ----------------------------------------------------------------------
  /** Freier Platz auf Stufe 1 (oder 2), weit weg von der Siedlung und anderen Lagern. */
  const spots = [];
  const openSpot = (minD, avoid = []) => {
    const cells = cellsWhere(minD, 99, (p) => wl[p] >= 1 && wl[p] <= 2 && !lanes.a[p] && !occ.a[p]);
    let best = null;
    for (let k = 0; k < 40 && cells.length; k++) {
      const p = cells[P.int(cells.length)];
      const x = X(p);
      const y = Y(p);
      let s = P.R() * 2 + (D[p] * g) / SQ / 4;
      for (const [ax, ay, w] of avoid) s += Math.min(12, Math.hypot(ax - x, ay - y) / SQ) * w;
      if (spots.some(([sx, sy]) => Math.hypot(sx - x, sy - y) < 8 * SQ)) continue;
      if (!best || s > best.s) best = { x, y, s };
    }
    if (best) spots.push([best.x, best.y]);
    return best;
  };
  const townAt = T ? toMap((T.ut0 + T.ut1) / 2, T.dT) : null;
  const avoidTown = townAt ? [[townAt[0], townAt[1], 1]] : [];
  if (inh === 'beasts') {
    let s = null;
    for (let k = 0; k < 6 && !s; k++) {
      const at2 = openSpot(k < 3 ? 2 : 1.4, avoidTown);
      if (at2) s = near('caveNest', at2.x, at2.y, SQ * 1.5, () => ({ rug: true, s: P.rnd(0.85, 1.1), lane: true, fp: 0.34 }), 20);
    }
    if (s) {
      for (let k = 0; k < 3; k++) near('bones', s.x, s.y, SQ * 2.5, () => ({ rug: true, s: P.rnd(0.8, 1) }));
      near('skulls', s.x, s.y, SQ * 2.5, { s: 0.7 });
      // Riesenspinnen: Netze an den Wänden ringsum
      for (let k = 0; k < 4; k++) near('web', s.x, s.y, SQ * 5, () => ({ rug: true, s: P.rnd(0.9, 1.3) }));
    }
  } else if (inh === 'goblins' || inh === 'bandits') {
    let fire = null;
    let s = null;
    for (let k = 0; k < 6 && !fire; k++) {
      s = openSpot(k < 3 ? 2.2 : 1.4, avoidTown);
      if (s) fire = lit(near(inh === 'goblins' ? 'cookfire' : 'campfire', s.x, s.y, SQ * 1.5, { s: 0.9 }), false);
    }
    if (fire) {
      {
        for (let k = 0, n = 3 + P.int(3); k < n; k++) {
          const a = (k / n) * 6.283 + P.rnd(-0.2, 0.2);
          place('bedroll', fire.x + Math.cos(a) * SQ * 2.1, fire.y + Math.sin(a) * SQ * 2.1, { rot: rad(a) + 90, rug: true, s: 0.85 });
        }
        for (const t of inh === 'goblins' ? ['goblinTotem', 'sack', 'crate', 'cage'] : ['tent', 'crateStack', 'barrel', 'chest']) near(t, fire.x, fire.y, SQ * 4, () => ({ s: 0.85 }));
      }
    }
  } else if (inh === 'cult') {
    // Kreis am Rand des Abgrunds
    const cand = [];
    for (let p = 0; p < N; p += 4) if (wl[p] === 1 && Math.abs(chasmDistMap(p) - 2.6 * SQ) < 0.6 * SQ && !lanes.a[p]) cand.push(p);
    let circ = null;
    for (let k = 0; k < 8 && !circ; k++) {
      const p = cand.length && k < 5 ? cand[P.int(cand.length)] : -1;
      const sp2 = p >= 0 ? { x: X(p), y: Y(p) } : openSpot(2);
      if (sp2) circ = lit(near('magicCircle', sp2.x, sp2.y, SQ * 0.8, { rug: true, s: 0.7, v: P.int(4), lane: true }, 8), false);
    }
    if (circ) {
      near('altar', circ.x, circ.y, SQ * 2.5, () => ({ s: 0.85, rot: P.rnd(0, 360) }));
      for (let k = 0; k < 4; k++) near('candles', circ.x, circ.y, SQ * 2, { rug: true, s: 0.8 });
    }
  }
  if (sp.has('crystal_grotto')) {
    // Kristallgruppen an einer Wand (oder um eine Felsinsel)
    const wallC = cellsWhere(1, 2.4, (p) => wl[p] >= 1 && wl[p] <= 2 && !lanes.a[p] && !occ.a[p] && (!townAt || Math.hypot(X(p) - townAt[0], Y(p) - townAt[1]) > 10 * SQ));
    let n = 0;
    for (let spot = 0; spot < 6 && n < 5; spot++) {
      const p0 = wallC.length ? wallC[P.int(wallC.length)] : -1;
      const s = p0 >= 0 ? { x: X(p0), y: Y(p0) } : openSpot(1, avoidTown);
      if (!s) break;
      for (let k = 0; k < 7 && n < 7; k++) {
        const ob = near(P.R() < 0.6 ? 'crystalCluster' : 'crystal', s.x, s.y, SQ * 3.5, () => ({ s: P.rnd(0.55, 1), v: P.int(4), fp: 0.34 }));
        if (ob) n++;
        if (ob && n <= 3) lit(ob, false);
      }
    }
  }
  if (sp.has('sinkhole')) {
    let s = null;
    for (let k = 0; k < 6 && !s; k++) {
      const at2 = openSpot(k < 3 ? 2.5 : 1.6);
      const ob = at2 && lit(near('sinkholeLight', at2.x, at2.y, SQ, { rug: true, s: 0.9, lane: true, fp: 0.25 }, 10), false);
      if (ob) s = ob;
    }
    if (s) {
      for (let k = 0; k < 3; k++) near('rock', s.x, s.y, SQ * 1.6, () => ({ s: P.rnd(0.4, 0.8) }));
      near('rubble', s.x, s.y, SQ, { s: 0.9 });
      for (let k = 0; k < 2; k++) near('mossPatch', s.x, s.y, SQ * 1.8, { rug: true, s: P.rnd(0.8, 1.1) });
    }
  }
  if (sp.has('stalagmite_forest')) {
    let n = 0;
    for (let spot = 0; spot < 4 && n < 12; spot++) {
      const s = openSpot(spot < 2 ? 1.5 : 1, avoidTown);
      if (!s) break;
      for (let k = 0; k < 16; k++) if (near(P.R() < 0.4 ? 'caveStalagmites' : 'stalagmite', s.x, s.y, SQ * 4.5, () => ({ s: P.rnd(0.5, 1), fp: 0.42, pad: SQ * 0.5 }))) n++;
    }
  }
  if (sp.has('natural_bridge')) {
    // eine kleine Felsspalte mit Bogen im Hauptboden
    const s = openSpot(2.4, avoidTown) || openSpot(1.5, avoidTown);
    if (s) {
      const a = P.rnd(0, 3.14);
      place('caveRift', s.x, s.y, { rot: rad(a), s: 0.9, rug: true, force: true });
      place('naturalBridge', s.x, s.y, { rot: rad(a), s: 0.9, force: true });
    }
  }
  if (sp.has('worked_hall') && town) {
    // die Halle der Siedlung bekommt Säulen
    const h = rooms.find((r) => r.purpose === 'hall');
    if (h && h.w >= 5 * SQ) for (const t of [0.25, 0.75]) place('pillar', h.rect.x + h.rect.w * t, h.rect.y + h.rect.h / 2, { room: true, s: 0.8, force: true, rot: 0 });
  }

  // --- Natur: Säulen, Tropfsteine, Versturz, Felsfuß --------------------------------------------------------------------
  // Zelllisten einmal bestimmen (placeIn prüft den Platz ohnehin)
  const open1 = cellsWhere(2.2, 99, (p) => wl[p] === 1);
  const open12 = cellsWhere(1.4, 99, (p) => wl[p] >= 1 && wl[p] <= 2);
  const open16 = open12.filter((p) => D[p] * g >= 1.6 * SQ);
  for (let k = 0, n = [4, 6, 9][sz]; k < n; k++) placeIn('caveColumn', open1, { s: P.rnd(0.85, 1.25), fp: 0.42, pad: SQ * 0.6 }, 10);
  // Felsinseln: obenauf schroffer Fels (ein großer Block und Trümmer), sie ragen bis unter die Decke
  for (const q of towers) {
    const [x, y] = toMap(q.u, q.v);
    scene.grounds.push({ k: 'brush', g: 'gravel', r: Math.round(q.r * 0.85), pts: [[Math.round(x), Math.round(y)]] });
    place('rock', x + P.rnd(-0.15, 0.15) * q.r, y + P.rnd(-0.15, 0.15) * q.r, { s: clamp(q.r / 90, 0.9, 2.2), free: true, fp: 0.3, rot: P.rnd(0, 360), v: P.int(18) });
    const a0 = P.rnd(0, 6.283);
    for (let k = 0; k < 3; k++) {
      const a = a0 + (k / 3) * 6.283;
      place(k ? 'rock' : P.R() < 0.5 ? 'breakdownSlabs' : 'boulders', x + Math.cos(a) * q.r * 0.7, y + Math.sin(a) * q.r * 0.7, { s: k ? P.rnd(0.4, 0.65) : P.rnd(0.4, 0.55), free: true, fp: 0.3, rot: P.rnd(0, 360), v: P.int(18) });
    }
  }
  // Hügel ohne Hain: Tropfsteine und Brocken obenauf
  for (const m of mesas) {
    const [x, y] = toMap(m.u, m.v);
    if (groves.some((q) => Math.hypot(q.x - x, q.y - y) < q.r + m.r * 0.5)) continue;
    for (let k = 0; k < 2; k++) {
      const ob = near('caveStalagmites', x, y, m.r * 0.8, () => ({ s: P.rnd(0.7, 1), fp: 0.42, level: 2 }), 10);
      if (ob) near('stalagmite', ob.x, ob.y, SQ * 1.4, () => ({ s: P.rnd(0.4, 0.7), fp: 0.45 }), 6);
    }
    near(P.R() < 0.5 ? 'breakdownSlabs' : 'boulders', x, y, m.r * 0.8, () => ({ s: P.rnd(0.45, 0.7), fp: 0.38, level: 2 }), 10);
    scene.grounds.push({ k: 'brush', g: 'gravel', r: Math.round(m.r * 0.45), pts: [[Math.round(x), Math.round(y)]] });
  }
  // Bodenflecken: Kies an Wänden und Inseln, Schlamm an Tümpeln, auf der Terrasse altes Pflaster
  const gravelC = cellsWhere(0.8, 3.5, (p) => wl[p] >= 1, 7);
  for (let k = 0, n = Math.round(((cols * rows) / 1500) * 9); k < n; k++) {
    const p = gravelC.length ? gravelC[P.int(gravelC.length)] : -1;
    if (p >= 0) scene.grounds.push({ k: 'brush', g: 'gravel', r: Math.round(SQ * P.rnd(0.9, 1.5)), pts: [[Math.round(X(p)), Math.round(Y(p))], [Math.round(X(p) + P.rnd(-50, 50)), Math.round(Y(p) + P.rnd(-50, 50))]] });
  }
  for (const q of pools) {
    const [x, y] = toMap(q.u, q.v);
    scene.grounds.push({ k: 'brush', g: 'mud', r: Math.round(q.r + 0.9 * SQ), pts: [[Math.round(x), Math.round(y)]] });
  }
  if (T && town) {
    const [a1, b1] = toMap(T.ut0 + T.ledgeW, T.dT + T.tdep * 0.45);
    const [a2, b2] = toMap(T.ut1 - T.ledgeW, T.dT + T.tdep * 0.45);
    scene.grounds.push({ k: 'brush', g: 'ruin', r: Math.round(T.tdep * 0.42), pts: [[Math.round(a1), Math.round(b1)], [Math.round(a2), Math.round(b2)]] });
  }
  // Geröll, Steine und einzelne Tropfsteine frei im Raum
  const area = (cols * rows) / 1500; // 1 = mittlere Karte
  for (let k = 0, n = Math.round(11 * area); k < n; k++) {
    const q = P.R();
    const t = q < 0.35 ? 'rubble' : q < 0.6 ? 'rock' : q < 0.8 ? 'stalagmite' : 'boulders';
    placeIn(t, open12, { s: t === 'boulders' ? P.rnd(0.4, 0.6) : P.rnd(0.45, 0.85), fp: 0.4 }, 6);
  }
  // Geröll an der Wand
  {
    const wallCells = cellsWhere(0.7, 1.5, (p) => wl[p] >= 1 && wl[p] <= 2);
    const n = Math.round(wallCells.length / 55);
    for (let k = 0; k < n; k++) {
      const q = P.R();
      const t = q < 0.35 ? 'rubble' : q < 0.6 ? 'boulders' : q < 0.8 ? 'breakdownSlabs' : 'rock';
      const ob = placeIn(t, wallCells, { s: t === 'rock' ? P.rnd(0.45, 0.9) : t === 'boulders' ? P.rnd(0.4, 0.6) : P.rnd(0.55, 0.85), fp: 0.38 }, 6);
      if (ob && P.R() < 0.5) near('pebbles', ob.x, ob.y, SQ * 1.2, { s: P.rnd(0.7, 1), fp: 0.3 });
    }
    const wallNear = cellsWhere(0.35, 0.8, (p) => wl[p] >= 1);
    for (let k = 0, m = Math.round(n / 3); k < m; k++) placeIn('flowstone', wallNear, (x, y) => ({ rot: toWall(x, y), rug: true, s: P.rnd(0.7, 1.1) }), 8);
  }
  // Felsfuß: Brocken unter Terrassen, Hügeln und Felstürmen
  {
    const foot = [];
    for (let p = 0; p < N; p += 2) {
      if (wl[p] !== 1 || !inMap[p]) continue;
      const i = p % nx;
      const j = (p - i) / nx;
      for (const [di, dj] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) {
        const q = (j + dj) * nx + i + di;
        if (q >= 0 && q < N && lvl[q] > 1) {
          foot.push(p);
          break;
        }
      }
    }
    for (let k = 0, n = Math.round(foot.length / 90); k < n; k++) placeIn(P.R() < 0.5 ? 'rubble' : 'boulders', foot, { s: P.rnd(0.4, 0.7), fp: 0.35 }, 4);
  }
  // Deckung: Tropfsteingruppen, bis fast jedes Feld höchstens 3 Felder von Deckung liegt
  const coverFix = () => {
    const sq = SQ / g;
    // Grunddeckung: Fels, Wasser, Abgrund und Stufenkanten (ändern sich nicht mehr)
    const base0 = new Uint8Array(N);
    for (let p = 0; p < N; p++) {
      if (!inMap[p]) continue;
      if (wl[p] < 0) base0[p] = 1;
      else for (const q of N4(p, nx, ny)) if (q >= 0 && wl[q] >= 0 && wl[q] !== wl[p]) base0[p] = 1;
    }
    const inv = mk();
    let share = 0;
    for (let round = 0; round < 10; round++) {
      for (let p = 0; p < N; p++) inv.a[p] = base0[p] || occ.a[p] ? 0 : 1;
      const Dc = distField(inv, false);
      let tot = 0;
      let ok = 0;
      const far = [];
      for (let p = 0; p < N; p += 3) {
        if (wl[p] < 0 || !inMap[p]) continue;
        tot++;
        if (Dc[p] <= 3 * sq) ok++;
        else if (!lanes.a[p]) far.push([p, Dc[p] + P.R() * sq]);
      }
      share = tot ? ok / tot : 1;
      if (share >= 0.86 || !far.length) return share;
      // bis zu drei Stellen je Runde, weit auseinander, die entlegensten zuerst
      far.sort((a, b) => b[1] - a[1]);
      const picks = [];
      for (const [p] of far) {
        if (picks.length >= 5) break;
        if (picks.some((q) => Math.hypot(X(q) - X(p), Y(q) - Y(p)) < 5 * SQ)) continue;
        picks.push(p);
      }
      for (const w of picks) {
        const x = X(w);
        const y = Y(w);
        const t = P.R() < 0.6 ? 'caveStalagmites' : 'boulders';
        if (!place(t, x, y, { s: t === 'boulders' ? P.rnd(0.45, 0.6) : P.rnd(0.75, 1.05), fp: 0.42 })) near(P.R() < 0.5 ? 'stalagmite' : 'rock', x, y, SQ * 1.5, () => ({ s: P.rnd(0.5, 0.8), fp: 0.42 }), 10);
        else for (let j = 0; j < 2; j++) near('stalagmite', x, y, SQ * 1.4, () => ({ s: P.rnd(0.4, 0.7), fp: 0.45 }), 6);
      }
    }
    return share;
  };
  for (let k = 0, n = Math.round(8 * area); k < n; k++) {
    const ob = placeIn('caveStalagmites', open16, { s: P.rnd(0.7, 1.05), fp: 0.42 }, 8);
    if (ob) for (let j = 0; j < 1 + P.int(3); j++) near('stalagmite', ob.x, ob.y, SQ * 1.5, () => ({ s: P.rnd(0.4, 0.75), fp: 0.45 }), 6);
  }
  const coverShare = coverFix();
  // Kleinkram im Gang der Zeit: Kiesel, Pfützen, Knochen
  const open10 = cellsWhere(1, 99, (p) => wl[p] >= 1);
  for (let k = 0; k < 8 + sz * 5; k++) placeIn(P.R() < 0.6 ? 'pebbles' : 'crack', open10, { rug: true, s: P.rnd(0.6, 0.9), fp: 0.3 }, 4);

  // --- Licht: Inseln auf 15–30 % des Bodens ------------------------------------------------------------------------------
  const litShare = () => {
    const L = new Uint8Array(N);
    for (const { ob } of lights) {
      const rr = (LIGHT[ob.t] ?? 3) * SQ * (ob.t === 'glowLichen' || ob.t === 'glowFungus' ? Math.max(0.7, ob.s) : 1);
      const i0 = Math.max(0, Math.floor((ob.x + pad - rr) / g));
      const i1 = Math.min(nx - 1, Math.floor((ob.x + pad + rr) / g));
      const j0 = Math.max(0, Math.floor((ob.y + pad - rr) / g));
      const j1 = Math.min(ny - 1, Math.floor((ob.y + pad + rr) / g));
      for (let j = j0 - (j0 % 2); j <= j1; j += 2) for (let i = i0 - (i0 % 2); i <= i1; i += 2) if (Math.hypot((i + 0.5) * g - pad - ob.x, (j + 0.5) * g - pad - ob.y) < rr) L[j * nx + i] = 1;
    }
    let tot = 0;
    let n = 0;
    for (let j = 0; j < ny; j += 2) for (let i = 0; i < nx; i += 2) {
      const p = j * nx + i;
      if (wl[p] < 0 || !inMap[p]) continue;
      tot++;
      if (L[p]) n++;
    }
    return { share: tot ? n / tot : 0, L };
  };
  let ls = litShare();
  for (let k = 0; k < 30 && ls.share < 0.17; k++) {
    // dunkle Stelle an einer Wand, weit von den übrigen Lichtern: Kristallgruppe (große Lichtinsel) oder Leuchtpilze
    const dark = mk();
    for (let p = 0; p < N; p++) dark.a[p] = ls.L[p] ? 0 : 1;
    const Dd = distField(dark, false);
    const cand = cellsWhere(0.5, 2.4, (p) => wl[p] >= 1 && Dd[p] * g > 3.5 * SQ, 5);
    const big = ls.share < 0.11;
    const ob = big ? placeIn('crystalCluster', cand, { s: P.rnd(0.6, 0.9), v: P.int(4), fp: 0.34 }, 12) : placeIn(P.R() < 0.6 ? 'glowFungus' : 'glowLichen', cand, { rug: true, s: P.rnd(0.9, 1.25), v: P.int(4) }, 12);
    if (!ob) {
      if (k > 3) break;
      continue;
    }
    lit(ob);
    ls = litShare();
  }
  for (let k = 0; k < 20 && ls.share > 0.3 && lights.length > 3; k++) {
    const opt = lights.filter((l) => l.optional);
    if (!opt.length) break;
    const l = opt[P.int(opt.length)];
    lights.splice(lights.indexOf(l), 1);
    if (l.ob.t === 'giantMushroomGlow') l.ob.t = 'giantMushroom';
    else objects.splice(objects.indexOf(l.ob), 1);
    ls = litShare();
  }

  // --- Gegenstände versperren keine Wege ------------------------------------------------------------------------------
  const objOk = clearWays();
  // mindestens drei Lichtquellen (schwache Leuchtflechten an der Wand)
  {
    const wallNear2 = cellsWhere(0.4, 1.4, (p) => wl[p] >= 1);
    for (let k = 0; k < 30 && objects.filter((ob) => LIGHT[ob.t] && ob.t !== 'sinkholeLight').length < 3; k++) lit(placeIn('glowLichen', wallNear2, { rug: true, s: P.rnd(0.8, 1.1), v: P.int(4) }, 6));
  }
  function clearWays() {
    const foot = (ob) => {
      const [w, h] = sizeOf(ob.t, ob.v);
      if (ob.t === 'giantMushroom' || ob.t === 'giantMushroomGlow') return SQ * 0.4 * ob.s;
      return Math.min(w, h) * (ob.s || 1) * 0.4;
    };
    const erode = (blockSet) => {
      const z = mk();
      for (let p = 0; p < N; p++) z.a[p] = wl[p] >= 0 && (!blockSet || !blockSet.a[p]) ? 1 : 0;
      const Dz = distField(z);
      const out = mk();
      for (let p = 0; p < N; p++) out.a[p] = z.a[p] && (Dz[p] * g >= SQ * 0.36 || trans.a[p]) ? 0 : 1;
      return out;
    };
    const baseW = walkFrom(erode(null));
    const test = () => {
      const bl = mk();
      paint(bl, objects.filter((ob) => !FLAT.has(ob.t) && !ob.room).map((ob) => ({ r: foot(ob), pts: [[ob.x + pad, ob.y + pad]] })));
      const ebl = erode(bl);
      const r = walkFrom(ebl);
      let lost = 0;
      const cut = mk();
      // abgeschnitten: frei (auch für ein Wesen von einem Feld), vorher erreichbar, jetzt nicht
      for (let p = 0; p < N; p++) {
        if (!baseW.seen[p] || r.seen[p] || ebl.a[p]) continue;
        if (lanes.a[p]) lost++;
        cut.a[p] = 1;
      }
      const { lab, sizes } = regions(cut);
      let worst = -1;
      for (let i = 0; i < sizes.length; i++) if (worst < 0 || sizes[i] > sizes[worst]) worst = i;
      return { ok: lost < 8 && (worst < 0 || sizes[worst] < 48), lab, worst, lost };
    };
    let t = test();
    for (let k = 0; k < 14 && !t.ok; k++) {
      const cands = [];
      for (const ob of objects) {
        if (FLAT.has(ob.t) || ob.room || ['ropeBridge', 'naturalBridge', 'rollingStone', 'pulleyLift', 'rockFacade'].includes(ob.t)) continue;
        const f = foot(ob) + SQ * 0.75;
        let touch = 0;
        for (let a = 0; a < 16; a++) {
          for (const k2 of [0.55, 1]) {
            const q = at(ob.x + Math.cos(a * 0.393) * f * k2, ob.y + Math.sin(a * 0.393) * f * k2);
            if (q >= 0 && t.worst >= 0 && t.lab[q] === t.worst) touch++;
          }
        }
        if (touch) cands.push([ob, touch]);
      }
      if (!cands.length) break;
      for (const [ob] of cands.sort((p, q) => q[1] - p[1]).slice(0, 2)) {
        objects.splice(objects.indexOf(ob), 1);
        const li = lights.findIndex((l) => l.ob === ob);
        if (li >= 0) lights.splice(li, 1);
      }
      t = test();
    }
    return t.ok;
  }

  // --- Szene ---------------------------------------------------------------------------------------------------------------
  const out = { v: 1, cols, rows, biome: 'cave', seed: seed % 1000000, water: scene.water, paths: scene.paths, roads: [], dirt: [], grounds: scene.grounds, high: scene.high, cave: scene.cave, fields: [], rooms: scene.rooms, walls: scene.walls, openings: scene.openings, objects: objects.map(({ room, ...ob }) => ob), fills: [], labels: [] };
  // Prüfwerte
  let floorN = 0;
  let mapN = 0;
  for (let p = 0; p < N; p++) {
    if (!inMap[p]) continue;
    mapN++;
    if (F.a[p] && !(lvl[p] === 3 && !ledgeG.a[p])) floorN++;
  }
  const fraction = floorN / Math.max(1, mapN);
  const levels = new Set(high.map((h) => h.lvl));
  const lightShare = litShare().share;
  const info = { connected, fraction, edges: edgeSides.length, bridges: bridges.length, objOk, cover: coverShare, light: lightShare, levels: levels.size, town: !!(T && town), rooms: rooms.length };
  // jedes gewählte Glanzstück muss auf der Karte sein (sonst ein neuer Versuch)
  const nOf = (...ts) => objects.filter((ob) => ts.includes(ob.t)).length;
  const SPOK = {
    chasm: () => bridges.length >= 3,
    rock_town: () => !!T && town,
    worked_hall: () => !!T,
    glow_lake: () => nOf('glowWater') > 0,
    spore_field: () => nOf('sporeCloud') > 0,
    fungus_forest: () => nOf('giantMushroom', 'giantMushroomGlow') >= 6,
    crystal_grotto: () => nOf('crystalCluster', 'crystal') >= 4,
    stalagmite_forest: () => nOf('stalagmite', 'caveStalagmites') >= 10,
    waterfall: () => nOf('caveFall') > 0,
    sinkhole: () => nOf('sinkholeLight') > 0,
    natural_bridge: () => nOf('caveRift') > 0,
  };
  const spMiss = [...sp].filter((k) => SPOK[k] && !SPOK[k]());
  const basics = nOf('giantMushroom', 'giantMushroomGlow') >= 3 && scene.paths.length >= 2 && nOf(...Object.keys(LIGHT)) >= 3;
  info.spMiss = spMiss;
  info.basics = basics;
  const ok = connected && fraction >= 0.55 && fraction <= 0.78 && edgeSides.length >= 2 && bridges.length >= 2 && objOk && (!(town || hallOnly) || !!T) && !spMiss.length && basics;
  const score = (connected ? 3 : 0) + (objOk ? 1 : 0) + Math.min(2, bridges.length) + (edgeSides.length >= 2 ? 1 : 0) - Math.abs(fraction - 0.66) * 4 + (T || !(town || hallOnly) ? 1 : 0) + (spMiss.length ? 0 : 2) + (basics ? 1 : 0);
  return { ok, score, scene: out, info };

  /**
   * Leuchtender See ohne Platz im offenen Wasser (der See liegt fast ganz jenseits des Kartenrands): das Leuchtwasser
   * kommt an die tiefste Stelle des Wassers auf der Karte (See, sonst Tümpel), notfalls kleiner.
   */
  function glowFallback() {
    const wet = mk();
    for (let p = 0; p < N; p++) wet.a[p] = deepW.a[p] && inMap[p] ? 1 : 0;
    const Dw = distField(wet);
    const best = [];
    for (let p = 0; p < N; p++) if (wet.a[p]) best.push([p, Dw[p] + (Lw.a[p] ? 2 : 0)]);
    best.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    for (const [p] of best.slice(0, 12)) {
      const room = Dw[p] * g;
      const sc = clamp(room / (180 * 0.36), 0.45, 1.1);
      if (lit(place('glowWater', X(p), Y(p), { water: 'only', rug: true, s: sc, v: P.int(4), fp: 0.25, edge: 0 }), false)) return;
    }
    if (best.length) lit(place('glowWater', X(best[0][0]), Y(best[0][0]), { rug: true, s: 0.5, v: P.int(4), force: true }), false);
  }

  /** Abstand einer Zelle zum Abgrundrand (px, kanonisch gerechnet). */
  function chasmDistMap(p) {
    return chasmDist(cu[p], cv[p]);
  }

  /** Raum der Siedlung einrichten (Rückwand = Fels, Tür zur Terrasse). */
  function furnishRoom(r) {
    const rect = r.rect;
    const back = angMap(0, -1); // Richtung zur Rückwand
    const bx = Math.cos(back);
    const by = Math.sin(back);
    const cx = rect.x + rect.w / 2;
    const cy = rect.y + rect.h / 2;
    const deep = r.h;
    const span = r.w;
    const rotBack = rad(back) + 90; // Bildoberseite zur Rückwand
    const tx = -by;
    const ty = bx;
    const backPt = (along, off) => [cx + bx * (deep / 2 - off) + tx * along, cy + by * (deep / 2 - off) + ty * along];
    const put = (t, x, y, opt = {}) => {
      const ob = place(t, x, y, { room: true, ...opt });
      if (ob) ob.room = true;
      return ob;
    };
    /** An der Rückwand bei along; ist dort ein Türvorplatz (Tür zum hinteren Raum), seitlich ausweichen. */
    const putB = (t, al, off, opt = {}) => {
      for (const d of [0, 0.9, -0.9, 1.8, -1.8, 2.7, -2.7]) {
        const a2 = al + d * SQ;
        if (Math.abs(a2) > span / 2 - 0.4 * SQ) continue;
        const ob = put(t, ...backPt(a2, off), opt);
        if (ob) return ob;
      }
      return null;
    };
    /** Vor der Rückwand mittig (Tisch, Amboss): bei Bedarf seitlich. */
    const putM = (t, al, off, opt = {}) => putB(t, al, off, opt);
    const live2 = live;
    if (r.purpose === 'hall' && hallOnly) {
      // ausgebaute Halle: zwei Säulenreihen, am Ende Thron oder Statue zwischen Feuerschalen
      const n = Math.max(2, Math.floor((span - 2 * SQ) / (2.2 * SQ)) + 1);
      for (let k = 0; k < n; k++) {
        for (const off of [1.4 * SQ, deep - 1.4 * SQ]) {
          const [px, py] = backPt(lerp(-span / 2 + 1.4 * SQ, span / 2 - 1.4 * SQ, n > 1 ? k / (n - 1) : 0.5), off);
          const ob = place(!live2 && P.R() < 0.25 ? 'pillarBroken' : 'pillar', px, py, { room: true, s: 0.9, force: true, rot: P.rnd(0, 360) });
          if (ob) ob.room = true;
        }
      }
      putB(inh === 'cult' ? 'altar' : P.R() < 0.6 ? 'throne' : 'statue', 0, 0.75 * SQ, { rot: rotBack + 180, s: 0.95 });
      for (const sg of [-1, 1]) lit(putB('torch', sg * 1.3 * SQ, 0.7 * SQ, { s: 0.85 }), false);
      if (!live2) for (let k = 0; k < 3; k++) put(k ? 'rubble' : 'web', cx + P.rnd(-0.35, 0.35) * rect.w, cy + P.rnd(-0.2, 0.2) * rect.h, { s: 0.7, rug: k === 0 });
      return;
    }
    if (!live2) {
      for (let k = 0; k < 2; k++) put(P.R() < 0.5 ? 'rubble' : 'brokenCrate', cx + P.rnd(-0.3, 0.3) * rect.w, cy + P.rnd(-0.3, 0.3) * rect.h, { s: 0.7 });
      put('web', cx + P.rnd(-0.3, 0.3) * rect.w, cy + P.rnd(-0.3, 0.3) * rect.h, { rug: true, s: 0.8 });
      put('bones', cx, cy, { rug: true, s: 0.8 });
      return;
    }
    const along = (k, n) => (n > 1 ? lerp(-span / 2 + 0.7 * SQ, span / 2 - 0.7 * SQ, k / (n - 1)) : 0);
    if (r.purpose === 'hall') {
      putB(sp.has('worked_hall') ? 'throne' : 'statue', 0, 0.75 * SQ, { rot: rotBack + 180, s: 0.9 });
      const tb2 = putM('tableSquare', 0, deep / 2 + 0.3 * SQ, { s: 0.9 });
      if (tb2) for (const sg of [-1, 1]) put('stool', tb2.x + tx * sg * 1.1 * SQ, tb2.y + ty * sg * 1.1 * SQ, { s: 0.9 });
      lit(putB('candles', span / 2 - 0.6 * SQ, 0.6 * SQ, { rug: true, s: 0.8 }), false);
    } else if (r.purpose === 'barracks') {
      const n = Math.max(2, Math.floor(span / (0.95 * SQ)));
      for (let k = 0; k < n; k++) putB('bedroll', along(k, n), 0.95 * SQ, { rot: rotBack, rug: true, s: 0.85 });
      putB('weaponRack', 0, deep - 0.45 * SQ, { rot: rotBack + 180, s: 0.75 });
    } else if (r.purpose === 'store' || r.purpose === 'cellar') {
      const goods = r.purpose === 'cellar' ? ['barrel', 'barrelRack', 'sack', 'barrel'] : ['crateStack', 'crate', 'sack', 'barrel', 'crate'];
      const n = Math.max(2, Math.floor(span / SQ));
      for (let k = 0; k < n; k++) putB(goods[k % goods.length], along(k, n), 0.5 * SQ, { rot: rotBack + P.rnd(-10, 10), s: 0.85 });
      if (r.purpose === 'cellar') put('well', cx, cy + 0, { s: 0.7 });
    } else if (r.purpose === 'shrine') {
      putB('altar', 0, 0.6 * SQ, { rot: rotBack, s: 0.8 });
      lit(putB('candles', span / 2 - 0.5 * SQ, 0.5 * SQ, { rug: true, s: 0.8 }), false);
      put('glyph', cx - bx * 0.4 * SQ, cy - by * 0.4 * SQ, { rug: true, s: 0.9 });
      putB('statue', -span / 2 + 0.6 * SQ, 0.6 * SQ, { rot: rotBack + 180, s: 0.75 });
    } else if (r.purpose === 'forge') {
      lit(putB('forge', 0, 0.8 * SQ, { rot: rotBack, s: 0.85 }), false);
      putM('anvil', 0, deep / 2 + 0.5 * SQ, { rot: rotBack + 90, s: 0.85 });
      putB('coalPile', span / 2 - 0.6 * SQ, 0.6 * SQ, { s: 0.8 });
    } else if (r.purpose === 'quarters') {
      putB('bed', -span / 2 + 0.75 * SQ, 1.15 * SQ, { rot: rotBack, s: 0.85 });
      putB('chest', span / 2 - 0.6 * SQ, 0.45 * SQ, { rot: rotBack, s: 0.85 });
      if (span >= 4 * SQ) putB('wardrobe', 0.4 * SQ, 0.45 * SQ, { rot: rotBack, s: 0.75 });
    }
  }
}

/** Fisher-Yates mit der Zufallsquelle des Generators. */
function shuffle(P, a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = P.int(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
