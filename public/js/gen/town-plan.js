// Kartenbauer, Generator „town“: Gerüst des Viertels (Regelwerk Abschnitte 3.1–3.6). Mittelalterlich ist nichts ganz
// gerade: die Hauptstraße läuft in leicht schrägen Abschnitten mit ein, zwei Knicken quer über die Karte, die Gassen
// münden schräg (etwa 65–115°) und knicken an der Hauptstraße, der Platz ist ein Trapez oder Trichter, an den Ecken
// betreten; Hintergasse und Südgasse laufen fast parallel. Häuser stehen als gedrehte Rechtecke an der Straßenkante,
// auf jedem Straßenabschnitt in dessen Richtung (an den Knicken fächern sie auf), jedes ein wenig schief, die Fronten
// springen vor und zurück. Grundstücke sind Vierecke quer zur Straße; der Hof dahinter reicht bis zur nächsten Gasse,
// zum nächsten Haus oder zum Hof des Nachbarblocks. Begehbare Häuser bleiben achsparallel im Raster.
// Raster (town-grid.js): Straßen, Platz, Häuser und Höfe als Feldarten – für Ausstattung, Wege und Prüfungen.
import { K_FREE, K_STREET, K_SQUARE, K_WATER, K_QUAY, K_GREEN, K_HOUSE, K_YARD, K_WALL, K_KEEP, K_VOID, S_MAIN, S_LANE, S_ALLEY, S_BACK, S_ROAD, S_SPARE, ri, newGrid, inGrid, at, set, isPublic, hStreet, vStreet, fillRect } from './town-grid.js';
import { yAt, frame as mkFrame, convexHit, polySegDist, inConvex, turn, DEG, distPtSeg, bboxOf } from './town-geom.js';
import { HOUSE_DIMS } from './building-house.js';

/** Kartengröße je Art und Größe (Felder). */
export function mapSize(q, size) {
  const S = size === 'S' ? 0 : size === 'M' ? 1 : 2;
  if (q === 'village_green') return [[34, 26], [42, 34], [52, 40]][S];
  if (q === 'harbour') return [[32, 24], [42, 32], [52, 38]][S];
  return [[32, 22], [42, 30], [52, 36]][S];
}

/** Grundmaß der Grundstücksbreite, Haustiefe und Mindestbreite je Viertel. */
const MOD = {
  market: { mod: [7, 9], depth: [6, 8], min: 4 },
  craftsmen: { mod: [6, 8], depth: [5, 7], min: 4 },
  rich: { mod: [10, 13], depth: [7, 9], min: 5 },
  slum: { mod: [4, 5], depth: [4, 6], min: 3 },
  harbour: { mod: [6, 8], depth: [5, 7], min: 4 },
  village_green: { mod: [9, 12], depth: [4, 5], min: 5 },
};

const tanD = (d) => Math.tan(d / DEG);
/** Zufälliges Vorzeichen. */
const sgn = (P) => (P.R() < 0.5 ? -1 : 1);

/**
 * Gerüst anlegen: Raster, Straßen, Platz, Wasser. Setzt G.grid, G.streets, G.front, G.stage, G.water, G.obst
 * (Flächen, auf denen keine Häuser stehen dürfen), G.cols, G.rows.
 */
export function frame(G) {
  const q = G.params.quarter;
  [G.cols, G.rows] = mapSize(q, G.params.size);
  // Fluss und Stadtmauer brauchen Platz: die Karte wird etwas höher, damit die Grundstücke tief genug bleiben
  const sp = new Set(G.params.set_pieces || []);
  const S = G.params.size === 'S' ? 0 : G.params.size === 'M' ? 1 : 2;
  if (q !== 'village_green' && q !== 'harbour' && sp.has('river')) G.rows += [5, 4, 3][S];
  if (q !== 'village_green' && sp.has('city_wall')) G.rows += 1;
  // Kirche am Hafen bzw. auf einer kleinen Karte: etwas mehr Platz
  if (sp.has('church_square') && q === 'harbour') G.rows += 3;
  if (sp.has('church_square') && S === 0) G.rows += 2;
  G.grid = newGrid(G.cols, G.rows);
  G.streets = [];
  G.front = [];
  G.obst = [];
  G.houses = [];
  if (q === 'village_green') frameVillage(G);
  else if (q === 'harbour') frameHarbour(G);
  else frameTown(G);
}

/** Rechteck (Felder) als Vieleck. */
const rectPoly = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/**
 * Hauptstraße: flach (achsparallel, auf ganzen Feldern) im Bereich [a, b] – dort liegt der Platz –, links und rechts
 * davon schräg (4–11°), im längeren Außenstück mit einem weiteren leichten Knick. Liefert die Polylinie.
 */
function mainLine(G, yMid, a, b, maxRise) {
  const { P, cols } = G;
  const lim = (s, len) => Math.max(-maxRise / len, Math.min(maxRise / len, s));
  const s1 = lim(sgn(P) * tanD(P.rnd(4, 11)), a + 3);
  const s2 = lim(sgn(P) * tanD(P.rnd(4, 10)), cols + 3 - b);
  const pts = [[-3, yMid - s1 * (a + 3)], [a, yMid], [b, yMid], [cols + 3, yMid + s2 * (cols + 3 - b)]];
  // weiterer Knick im längeren Außenstück
  const left = a + 3 > cols + 3 - b;
  const [p, q] = left ? [pts[0], pts[1]] : [pts[2], pts[3]];
  const mx = (p[0] + q[0]) / 2 + P.rnd(-2, 2);
  const my = yAt([p, q], mx) + P.rnd(-0.6, 0.6);
  pts.splice(left ? 1 : 3, 0, [mx, my]);
  return pts;
}

/** Fast gerade Gasse längs x um y: ein oder zwei kleine Knicke (bis ±dy, nur in Richtung dir, wenn gesetzt). */
function wobbleLine(G, y, dy, dir = 0) {
  const { P, cols } = G;
  const pts = [[-3, y]];
  const n = ri(P, 1, 2);
  for (let k = 1; k <= n; k++) pts.push([(cols * k) / (n + 1) + P.rnd(-3, 3), y + (dir || sgn(P)) * P.rnd(0, dy)]);
  pts.push([cols + 3, y + (dir || sgn(P)) * P.rnd(0, dy)]);
  return pts;
}

/**
 * Quergasse von oben nach unten mit Knick bei yb (an der Hauptstraße): oberes Stück um a1°, unteres um a2° gegen die
 * Senkrechte geneigt. Liefert die Polylinie.
 */
function laneLine(G, xb, yb, a1, a2) {
  return [[xb - tanD(a1) * (yb + 3), -3], [xb, yb], [xb + tanD(a2) * (G.rows + 3 - yb), G.rows + 3]];
}

function frameTown(G) {
  const { P, params } = G;
  const g = G.grid;
  const q = params.quarter;
  const S = params.size === 'S' ? 0 : params.size === 'M' ? 1 : 2;
  const sp = new Set(params.set_pieces || []);
  const wall = sp.has('city_wall');
  const river = sp.has('river');
  const wM = { market: [5, 5, 6], craftsmen: [4, 4, 5], rich: [4, 5, 5], slum: [3, 3, 4] }[q][S];
  const wB = q === 'rich' && S ? 3 : 2;
  // Bänder von oben nach unten: oben eine Häuserzeile jenseits der Hintergasse (bzw. die Stadtmauer), unten eine
  // jenseits der Südgasse bzw. der Fluss
  const top = wall ? 1 : [0, 3, ri(P, 3, 4)][S];
  const waterW = river ? [5, 6, 7][S] : 0;
  const bottom = river ? waterW + 2 : 2 + [0, 3, 3][S];
  const blocks = G.rows - top - wB - wM - bottom;
  const dN = Math.round(blocks * P.rnd(0.48, 0.56));
  const yBack = top + wB / 2;
  // Mitte der Hauptstraße so, dass ihre Kanten im flachen Stück auf Feldgrenzen liegen
  const yMid = top + wB + dN + wM / 2;
  // Platz: Trapez über der Hauptstraße
  const sw = { market: [10, 14, 17], craftsmen: [7, 9, 11], rich: [9, 11, 13], slum: [6, 7, 8] }[q][S] + ri(P, 0, 2);
  const ext = { market: [3, 4, 5], craftsmen: [2, 3, 3], rich: [3, 3, 4], slum: [2, 2, 3] }[q][S];
  const sx0 = Math.round(G.cols * P.rnd(0.4, 0.58) - sw / 2);
  const sx1 = sx0 + sw;
  if (wall) {
    fillRect(g, 0, 0, G.cols, 1, K_WALL, 0, true);
    G.cityWall = { y: 0 };
    G.obst.push({ poly: rectPoly(0, 0, G.cols, 1) });
  }
  const main = hStreet(g, S_MAIN, mainLine(G, yMid, sx0 - 1, sx1 + 1, Math.min(2.6, dN / 3)), wM);
  G.streets.push(main);
  const back = hStreet(g, S_BACK, wall || !S ? [[-3, yBack], [G.cols + 3, yBack]] : wobbleLine(G, yBack, 0.7, 1), wB);
  G.streets.push(back);
  let south;
  if (river) {
    const qy = G.rows - waterW - 2;
    south = hStreet(g, S_BACK, [[-3, qy + 1], [G.cols + 3, qy + 1]], 2, K_QUAY);
    south.quay = true;
    fillRect(g, 0, qy + 2, G.cols, G.rows, K_WATER, 0, true);
    G.water = { y0: qy + 2, y1: G.rows, river: true };
    G.obst.push({ poly: rectPoly(-1, qy + 2, G.cols + 1, G.rows + 1), water: true });
  } else {
    const yS = G.rows - bottom + 1;
    south = hStreet(g, S_BACK, S ? wobbleLine(G, yS, 0.7, -1) : [[-3, yS], [G.cols + 3, yS]], 2);
  }
  G.streets.push(south);
  // Platz: Südkante an der Nordkante der Hauptstraße, Nordkante um ext versetzt; die Seiten laufen schräg (Trichter),
  // die Nordkante ist leicht geneigt
  const yEdge = yMid - wM / 2;
  const ySouth = yMid + wM / 2;
  const e0 = P.rnd(0, Math.min(2.5, sw * 0.15));
  const e1 = P.rnd(0, Math.min(2.5, sw * 0.15));
  const f0 = P.rnd(-0.5, 0.5);
  const f1 = P.rnd(-0.5, 0.5);
  const NW = [sx0 + e0, yEdge - ext + f0];
  const NE = [sx1 - e1, yEdge - ext + f1];
  const poly = [[sx0, ySouth], [sx1, ySouth], NE, NW];
  G.stage = { x0: sx0, y0: Math.min(NW[1], NE[1]), x1: sx1, y1: ySouth, poly, edge: yEdge };
  for (let j = 0; j < G.rows; j++) for (let i = 0; i < G.cols; i++) if (inConvex(poly, i + 0.5, j + 0.5)) set(g, i, j, K_SQUARE);
  G.obst.push({ poly: [[sx0, yEdge + 0.05], [sx1, yEdge + 0.05], NE, NW], square: true });
  // Quergassen an den Ecken des Platzes (bei L eine dritte), oben bzw. unten schräg; die westliche oben senkrecht und
  // auf Feldgrenzen (dort finden begehbare Häuser Platz)
  const lanes = [];
  const wL = q === 'craftsmen' ? 3 : 2;
  const xw = sx0 - wL / 2 - ri(P, 0, 2);
  const xe = sx1 + wL / 2 + ri(P, 0, 2);
  const specs = [[xw, 0, sgn(P) * P.rnd(6, 20)], [xe, P.rnd(8, 22), sgn(P) * P.rnd(5, 18)]];
  if (S === 2) {
    const x3 = xw > G.cols - xe ? Math.round(xw / 2) + ri(P, -2, 2) : Math.round((xe + G.cols) / 2) + ri(P, -2, 2);
    specs.push([x3, sgn(P) * P.rnd(10, 24), sgn(P) * P.rnd(10, 24)]);
  }
  specs.forEach(([x, a1, a2], k) => {
    const jTop = wall ? 1 : 0;
    const jBot = river ? G.rows - waterW - 2 : G.rows;
    // die dritte mündet als T in die Hauptstraße (von oben oder von unten)
    const north = P.R() < 0.5;
    const j0 = k < 2 || north ? jTop : Math.round(yMid);
    const j1 = k < 2 || !north ? jBot : Math.round(yMid);
    const xb = Math.max(wL + 1, Math.min(G.cols - wL - 1, x));
    const st = vStreet(g, S_LANE, laneLine(G, xb, yMid, a1, a2), wL, j0, j1);
    lanes.push(st);
    G.streets.push(st);
  });
  // Durchgänge (ein Feld) zwischen Hauptstraße und Hintergasse bzw. Südgasse, abseits der Gassen, leicht schräg
  const alleys = S === 0 ? 1 : 2;
  for (let k = 0; k < alleys; k++) {
    for (let tries = 0; tries < 20; tries++) {
      const x = ri(P, 3, G.cols - 4);
      if (specs.some(([l]) => Math.abs(l - x) < 6) || (x > sx0 - 3 && x < sx1 + 3)) continue;
      const north = k % 2 === 0;
      const ja = north ? back.band.get(x)[1] : main.band.get(x)[1];
      const jb = north ? main.band.get(x)[0] : south.band.get(x)[0];
      if (jb - ja < 4) continue;
      const tilt = sgn(P) * tanD(P.rnd(0, 10));
      const st = vStreet(g, S_ALLEY, [[x + 0.5 - tilt * (ja + 1), -1], [x + 0.5 + tilt * (G.rows + 1 - ja), G.rows + 1]], 1, ja, jb);
      st.alley = true;
      G.streets.push(st);
      break;
    }
  }
  G.lanes = lanes;
  G.main = main;
  G.back = back;
  G.south = south;
  // Fronten: Platz, Hauptstraße, Gassen; Tiefen
  const m = MOD[q];
  G.front.push(...squareFronts(G, m));
  G.front.push(...frontsOf(G, main, ['L', 'R'], m.depth, 1));
  for (const st of lanes) G.front.push(...frontsOf(G, st, ['L', 'R'], [Math.max(4, m.depth[0] - 1), m.depth[1] - 1], 2));
  G.front.push(...frontsOf(G, back, top >= 3 ? ['L', 'R'] : ['R'], [4, Math.max(4, m.depth[1] - 2)], 3));
  if (!river) G.front.push(...frontsOf(G, south, G.rows - south.band.get(0)[1] >= 3 ? ['L', 'R'] : ['L'], [4, Math.max(4, m.depth[1] - 2)], 3));
  else G.front.push(...frontsOf(G, south, ['L'], [4, m.depth[1]], 3));
}

function frameHarbour(G) {
  const { P, params } = G;
  const g = G.grid;
  const S = params.size === 'S' ? 0 : params.size === 'M' ? 1 : 2;
  const sp = new Set(params.set_pieces || []);
  const wall = sp.has('city_wall');
  const top = wall ? 1 : [0, 3, 3][S];
  const wB = 2;
  const wM = [3, 4, 4][S];
  const wQ = 5; // Kai: Ladegut an den Speichern, eine freie Fahrgasse, Kran und Poller an der Kante
  const wW = [4, 5, 6][S];
  const dW = [6, 8, 9][S]; // Speicher
  const dN = G.rows - top - wB - wM - dW - wQ - wW;
  const yMid = top + wB + dN + wM / 2;
  if (wall) {
    fillRect(g, 0, 0, G.cols, 1, K_WALL, 0, true);
    G.cityWall = { y: 0 };
    G.obst.push({ poly: rectPoly(0, 0, G.cols, 1) });
  }
  const main = hStreet(g, S_MAIN, mainLine(G, yMid, Math.round(G.cols * 0.3), Math.round(G.cols * 0.7), Math.min(1.6, dN / 3)), wM);
  const back = hStreet(g, S_BACK, wall ? [[-3, top + wB / 2], [G.cols + 3, top + wB / 2]] : wobbleLine(G, top + wB / 2, 0.6, 1), wB);
  const qy = G.rows - wW - wQ;
  const quay = hStreet(g, S_BACK, [[-3, qy + wQ / 2], [G.cols + 3, qy + wQ / 2]], wQ, K_QUAY);
  quay.quay = true;
  fillRect(g, 0, qy + wQ, G.cols, G.rows, K_WATER, 0, true);
  G.water = { y0: qy + wQ, y1: G.rows, harbour: true };
  G.quay = { y0: qy, y1: qy + wQ };
  G.obst.push({ poly: rectPoly(-1, qy + wQ, G.cols + 1, G.rows + 1), water: true });
  G.streets.push(main, back, quay);
  // Gassen: zwei durchgehende von oben bis zum Kai (schräg), eine schmale Passage zwischen den Speichern
  const lanes = [];
  const xs = [ri(P, Math.round(G.cols * 0.2), Math.round(G.cols * 0.32)), ri(P, Math.round(G.cols * 0.62), Math.round(G.cols * 0.78))];
  xs.forEach((x, k) => {
    // die erste senkrecht und auf Feldgrenzen, die zweite schräg
    const st = vStreet(g, S_LANE, laneLine(G, x, yMid, k ? sgn(P) * P.rnd(6, 18) : 0, k ? sgn(P) * P.rnd(4, 12) : 0), 2, wall ? 1 : 0, qy);
    lanes.push(st);
    G.streets.push(st);
  });
  const px = ri(P, xs[0] + 6, xs[1] - 6);
  const pass = vStreet(g, S_ALLEY, [[px + 0.5, -1], [px + 0.5, G.rows + 1]], 1, main.band.get(px)[1], qy);
  pass.alley = true;
  G.streets.push(pass);
  G.lanes = lanes;
  G.main = main;
  G.back = back;
  G.south = quay;
  // Bühne: der Kai (die ganze Breite), Kran und Stege daran
  G.stage = { x0: 0, y0: qy, x1: G.cols, y1: qy + wQ, quay: true };
  const m = MOD.harbour;
  // Speicher giebelständig zum Kai (Front nach Süden), dahinter (Nordseite) die Hauptstraße
  G.front.push(...frontsOf(G, quay, ['L'], [dW - 1, dW], 0, { warehouse: true, mod: [5, 6], min: 4 }));
  G.front.push(...frontsOf(G, main, ['L'], m.depth, 1));
  for (const st of lanes) G.front.push(...frontsOf(G, st, ['L', 'R'], [4, 6], 2));
  G.front.push(...frontsOf(G, back, top >= 3 ? ['L', 'R'] : ['R'], [4, 5], 3));
}

function frameVillage(G) {
  const { P, params } = G;
  const g = G.grid;
  const S = params.size === 'S' ? 0 : params.size === 'M' ? 1 : 2;
  // Feldwege hinter den Höfen oben und unten, dazwischen die Höfe, die beiden Straßen und der Anger
  const track = 2;
  const dF = [6, 8, 9][S];
  const gw = G.rows - 2 * track - 2 * dF - 4;
  const yN = track + dF + 1; // Mitte der Nordstraße am breitesten Punkt
  const yS = yN + 2 + gw; // Mitte der Südstraße
  const cx = G.cols * P.rnd(0.45, 0.55);
  const half = G.cols * P.rnd(0.4, 0.46);
  const lens = (x) => {
    const t = (x - cx) / half;
    return Math.abs(t) >= 1 ? 0 : Math.sqrt(1 - t * t);
  };
  const yMid = (yN + yS) / 2;
  // beide Straßen laufen außerhalb der Linse zusammen; als Polylinien mit wenigen Knicken (lange Abschnitte: dort
  // finden die breiten Höfe Platz), die Mitte leicht geneigt
  const knots = [-3, cx - half * 1.05, cx - half * P.rnd(0.4, 0.5), cx + P.rnd(-2, 2), cx + half * P.rnd(0.4, 0.5), cx + half * 1.05, G.cols + 3];
  const wob = () => P.rnd(-0.25, 0.25);
  const north = knots.map((x) => [x, yMid - (yMid - yN) * Math.min(1, lens(x) * 1.6) + wob()]);
  const south = knots.map((x) => [x, yMid + (yS - yMid) * Math.min(1, lens(x) * 1.6) + wob()]);
  south[0][1] = north[0][1];
  south[south.length - 1][1] = north[north.length - 1][1];
  const tr = hStreet(g, S_BACK, wobbleLine(G, 1, 0.4, 1), track);
  tr.dirt = true;
  const tb = hStreet(g, S_BACK, wobbleLine(G, G.rows - 1, 0.4, -1), track);
  tb.dirt = true;
  G.streets.push(tb);
  const rn = hStreet(g, S_ROAD, north, 2);
  const rs = hStreet(g, S_ROAD, south, 2);
  // Anger zwischen den beiden Straßen
  for (let i = 0; i < G.cols; i++) {
    const a = rn.band.get(i)[1];
    const b = rs.band.get(i)[0];
    for (let j = a; j < b; j++) if (at(g, i, j) === K_FREE) set(g, i, j, K_GREEN);
  }
  G.streets.push(tr, rn, rs);
  const gx0 = Math.ceil(cx - half * 0.85);
  const gx1 = Math.floor(cx + half * 0.85);
  G.stage = { x0: gx0, y0: Math.round(yN + 1), x1: gx1, y1: Math.round(yS - 1), green: true, cx, half };
  // der Anger selbst bleibt frei
  const lensPoly = [...north.slice(1, -1).map(([x, y]) => [x, y + 1]), ...south.slice(1, -1).reverse().map(([x, y]) => [x, y - 1])];
  G.obstGreen = lensPoly;
  // Wege zu den anderen Rändern: zwei nach Norden (zum Feldweg hinter den Höfen), einer oder zwei nach Süden, schräg
  const lanes = [];
  const xn = [ri(P, Math.round(G.cols * 0.18), Math.round(G.cols * 0.32)), ri(P, Math.round(G.cols * 0.66), Math.round(G.cols * 0.82))];
  const xs = [ri(P, Math.round(G.cols * 0.55), Math.round(G.cols * 0.75))];
  if (S === 2) xs.push(ri(P, Math.round(G.cols * 0.2), Math.round(G.cols * 0.38)));
  for (const x of xn) lanes.push(vStreet(g, S_LANE, laneLine(G, x, yN, sgn(P) * P.rnd(4, 18), 0), 2, 0, rn.band.get(x)[0] + 1));
  for (const x of xs) lanes.push(vStreet(g, S_LANE, laneLine(G, x, yS, 0, sgn(P) * P.rnd(4, 18)), 2, rs.band.get(x)[1] - 1, G.rows));
  for (const l of lanes) l.dirt = true;
  G.streets.push(...lanes);
  G.lanes = lanes;
  G.main = rn;
  G.back = tr;
  G.south = rs;
  G.front.push(...frontsOf(G, rn, ['L'], [4, 5], 1, { farm: true }));
  G.front.push(...frontsOf(G, rs, ['R'], [4, 5], 1, { farm: true }));
  for (const st of lanes) G.front.push(...frontsOf(G, st, ['L', 'R'], [4, 5], 2, { farm: true }));
}

// --- Fronten ---------------------------------------------------------------------------------------------------------------

/**
 * Fronten einer Straße: je Abschnitt ihrer Polylinie und Seite eine gerade Straßenkante. Seite 'L' liegt links der
 * Laufrichtung (bei waagrechten Straßen nördlich, bei Gassen von oben nach unten östlich), 'R' rechts. Eine Front ist
 * { st, p (Anfang der Kante), t (längs), n (ins Bauland), u0, u1 (Stück auf der Karte), depth, prio, axis … }.
 */
function frontsOf(G, st, sides, depth, prio, extra = {}) {
  const out = [];
  for (const sg of st.segs) {
    for (const side of sides) {
      const n = side === 'L' ? sg.n : [-sg.n[0], -sg.n[1]];
      const p = [sg.a[0] + n[0] * (st.w / 2), sg.a[1] + n[1] * (st.w / 2)];
      const [u0, u1] = clipLine(p, sg.t, sg.len, G.cols, G.rows);
      if (u1 - u0 < 2) continue;
      out.push({ st, seg: sg, side, p, t: sg.t, n, u0, u1, depth, prio, axis: axisAligned(p, sg.t), ...extra });
    }
  }
  return out;
}

/** Stück [u0, u1] einer Geraden p + t·u (0 ≤ u ≤ len), das auf der Karte liegt. */
function clipLine(p, t, len, W, H) {
  let lo = 0;
  let hi = len;
  for (const [pp, tt, max] of [[p[0], t[0], W], [p[1], t[1], H]]) {
    if (Math.abs(tt) < 1e-9) {
      if (pp < 0 || pp > max) return [0, 0];
      continue;
    }
    const a = (0 - pp) / tt;
    const b = (max - pp) / tt;
    lo = Math.max(lo, Math.min(a, b));
    hi = Math.min(hi, Math.max(a, b));
  }
  return [lo, Math.max(lo, hi)];
}

/** Liegt die Kante achsparallel und auf einer Feldgrenze (dort passen begehbare Häuser ins Raster)? */
function axisAligned(p, t) {
  const near = (v) => Math.abs(v - Math.round(v)) < 0.01;
  if (Math.abs(t[1]) < 1e-6) return near(p[1]);
  if (Math.abs(t[0]) < 1e-6) return near(p[0]);
  return false;
}

/** Fronten um den Platz: Nordkante und die beiden schrägen Seiten (Häuser mit der Front zum Platz). */
function squareFronts(G, m) {
  const s = G.stage;
  const [SW, SE, NE, NW] = s.poly;
  const out = [];
  // Ecken der Seiten an der Nordkante der Hauptstraße
  const W0 = [SW[0], s.edge];
  const E0 = [SE[0], s.edge];
  for (const [a, b, depth] of [[NW, NE, [m.depth[0], m.depth[1] + 1]], [W0, NW, [m.depth[0] - 1, m.depth[1]]], [NE, E0, [m.depth[0] - 1, m.depth[1]]]]) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 2) continue;
    const t = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    // nach außen (vom Platz weg): Mittelpunkt des Platzes liegt auf der anderen Seite
    const cx = (SW[0] + SE[0] + NE[0] + NW[0]) / 4;
    const cy = (SW[1] + SE[1] + NE[1] + NW[1]) / 4;
    let n = [t[1], -t[0]];
    if ((cx - a[0]) * n[0] + (cy - a[1]) * n[1] > 0) n = [-n[0], -n[1]];
    out.push({ st: null, seg: { a, b, t, len }, side: 'S', p: a, t, n, u0: 0, u1: len, depth, prio: 0, stage: true, axis: axisAligned(a, t) });
  }
  return out;
}

// --- Häuser ----------------------------------------------------------------------------------------------------------------

/** Nächste Grundstücksbreite aus dem Grundmaß (ganz, halb, Drittel), nicht gleich der vorigen. */
function nextWidth(P, mod, min, prev, rich = false) {
  const r = P.R();
  let w;
  // im reichen Viertel bleiben die meisten Grundstücke ungeteilt (Hofhäuser)
  if (rich) w = r < 0.55 ? mod : r < 0.8 ? Math.round((2 * mod) / 3) : Math.round(mod / 2);
  else w = r < 0.25 ? mod : r < 0.75 ? (P.R() < 0.5 ? Math.round(mod / 2) : mod - Math.round(mod / 2)) : P.R() < 0.6 ? Math.round(mod / 3) : Math.round((2 * mod) / 3);
  w = Math.max(min, w);
  if (w === prev) w += P.R() < 0.5 && w > min ? -1 : 1;
  return w;
}

/**
 * Haus an einer Front: Grundstück ab u (Breite w), Front um jit zurückgesetzt (negativ: vorspringend), Tiefe d,
 * um rj Grad schief. Liefert { fr (Rahmen des Hauses), poly, obb, along, depth, … } – noch nicht eingetragen.
 */
function shapeHouse(f, u, w, d, jit, rj = 0) {
  const fc = [f.p[0] + f.t[0] * (u + w / 2) + f.n[0] * jit, f.p[1] + f.t[1] * (u + w / 2) + f.n[1] * jit];
  const t = turn(f.t, rj);
  const n = turn(f.n, rj);
  const p0 = [fc[0] - (t[0] * w) / 2, fc[1] - (t[1] * w) / 2];
  const fr = mkFrame(p0, t, n);
  const c = fr.at(w / 2, d / 2);
  const rot = Math.round(Math.atan2(t[1], t[0]) * DEG * 100) / 100;
  return { fr, poly: fr.quad(0, 0, w, d), obb: { x: c[0], y: c[1], hw: w / 2, hh: d / 2, rot }, along: w, depth: d, jit, rj, u0: u, front: f, t, n };
}

/**
 * Passt das Haus (Vieleck) dorthin? Auf der Karte, nicht in einer Straße (außer um prot vorspringend an der eigenen),
 * nicht auf Platz, Wasser, Kirchhof oder fremden Freihalteflächen, nicht in einem anderen Haus.
 */
function fits(G, poly, own = null, prot = 0, self = -1) {
  for (const [x, y] of poly) if (x < -0.01 || y < -0.01 || x > G.cols + 0.01 || y > G.rows + 0.01) return false;
  for (const st of G.streets) {
    for (const sg of st.segs) {
      // an der eigenen Straße bis an die Kante (vorspringend um prot), an fremden schrägen Abschnitten etwas Abstand:
      // die Mitte jedes Straßenfelds bleibt so außerhalb der Häuser
      const ax = Math.abs(sg.t[0]) < 1e-6 || Math.abs(sg.t[1]) < 1e-6;
      const r = st === own ? st.w / 2 - 0.04 - prot : st.w / 2 + (ax ? -0.04 : 0.04);
      if (polySegDist(poly, sg.a[0], sg.a[1], sg.b[0], sg.b[1]) < r) return false;
    }
  }
  for (const o of G.obst) if (o.owner !== self && convexHit(poly, o.poly, -0.03)) return false;
  if (G.obstGreen) for (const [x, y] of poly) if (inPoly(G.obstGreen, x, y)) return false;
  for (const h of G.houses) if (!h.gone && h.poly && convexHit(poly, h.poly, -0.04)) return false;
  return true;
}

/**
 * Ist der Streifen hinter einem begehbaren Haus frei (dorthin führt die Hintertür)? Eine Straße darf dort liegen,
 * kein Haus, kein fremder Hof, kein Platz und kein Wasser; mindestens das erste Feld liegt in der Karte.
 */
function stripOk(G, s, W, d, self = -1) {
  const first = s.fr.quad(0, d, W, d + 1);
  for (const [x, y] of first) if (x < -0.01 || y < -0.01 || x > G.cols + 0.01 || y > G.rows + 0.01) return false;
  const strip = s.fr.quad(0, d, W, d + 2);
  for (const o of G.obst) if (o.owner !== self && convexHit(strip, o.poly, -0.03)) return false;
  for (const h of G.houses) if (!h.gone && h.poly && h.id !== self && convexHit(strip, h.poly, -0.04)) return false;
  return true;
}

/** Punkt in einem (auch nicht konvexen) Vieleck. */
function inPoly(pts, x, y) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Himmelsrichtung der Front eines achsparallelen Hauses aus der Normalen ins Grundstück. */
const faceOf = (n) => (Math.abs(n[1]) >= Math.abs(n[0]) ? (n[1] < 0 ? 'S' : 'N') : n[0] < 0 ? 'E' : 'W');

/** Haus eintragen: Liste, Raster (Felder, deren Mitte darin liegt), Rechteck der Umgebung. */
function addHouse(G, s, extra = {}) {
  const id = G.houses.length;
  const xs = s.poly.map((p) => p[0]);
  const ys = s.poly.map((p) => p[1]);
  const rect = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  const h = { id, ...s, rect, face: faceOf(s.n), hor: Math.abs(s.t[0]) >= Math.abs(s.t[1]), stage: !!s.front?.stage, cls: s.front?.st?.cls || (s.front?.stage ? S_MAIN : S_LANE), ...extra };
  G.houses.push(h);
  markHouse(G, h);
  return h;
}
/** Felder unter einem Haus als Haus markieren (auch Randfelder der Straße, die das Haus überdeckt). */
function markHouse(G, h) {
  const r = h.rect;
  for (let j = Math.max(0, Math.floor(r.y)); j < Math.min(G.rows, Math.ceil(r.y + r.h)); j++) {
    for (let i = Math.max(0, Math.floor(r.x)); i < Math.min(G.cols, Math.ceil(r.x + r.w)); i++) {
      if (!inConvex(h.poly, i + 0.5, j + 0.5)) continue;
      const k = j * G.cols + i;
      if (G.grid.kind[k] === K_WATER || G.grid.kind[k] === K_WALL) continue;
      G.grid.kind[k] = K_HOUSE;
      G.grid.plot[k] = h.id;
    }
  }
}

/**
 * Alle Fronten in Reihenfolge ihres Rangs mit Häusern besetzen. want: Arten begehbarer Häuser (z. B. ['shop',
 * 'workshop']) – die erste kommt an die Bühne, die übrigen an Gassen und Straßen; begehbare Häuser nur an achsparallelen
 * Kanten (ihre Räume liegen im Raster) und mit zwei Feldern freiem Hof dahinter.
 */
export function placeHouses(G, want) {
  const { P, params } = G;
  const q = params.quarter;
  const m = MOD[q];
  const fronts = G.front.slice().sort((a, b) => a.prio - b.prio);
  const todo = want.slice();
  // Rathaus am Platz: gegenüber auf der Südseite der Hauptstraße, sonst an der Nordkante des Platzes
  if (todo.includes('townhall') && G.stage && !G.stage.quay && !G.stage.green) {
    const s = G.stage;
    const cands = [...G.front.filter((f) => f.st === G.main && f.side === 'R' && nearAxis(f) != null), ...G.front.filter((f) => f.stage && nearAxis(f) != null)];
    for (const f of cands) {
      const along = (pt) => (pt[0] - f.p[0]) * f.t[0] + (pt[1] - f.p[1]) * f.t[1];
      const mid = along([(s.x0 + s.x1) / 2, f.p[1]]);
      const [wr, dr] = HOUSE_DIMS.townhall;
      const W = Math.max(wr[0], Math.min(wr[1], s.x1 - s.x0 - 2));
      if (placeEnter(G, f, mid - W / 2, 'townhall', W, dr)) {
        todo.splice(todo.indexOf('townhall'), 1);
        break;
      }
    }
  }
  let mod = ri(P, m.mod[0], m.mod[1]);
  for (const f of fronts) {
    const fm = f.mod ? ri(P, f.mod[0], f.mod[1]) : mod;
    // Mindesttiefe des Hofs hinter den Häusern an Platz, Hauptstraße und Gassen; nur ein Teil der Höfe bleibt frei
    // (in die übrigen bauen die Häuser der Seitengassen hinein – dicht wie in einer gewachsenen Stadt)
    const yardMin = f.prio <= 2 && !f.warehouse ? (q === 'slum' ? 1.5 : q === 'village_green' ? 3 : 2) : 0;
    const keepYard = { market: 0.45, craftsmen: 0.5, rich: 0.9, slum: 0.2, harbour: 0.45, village_green: 1 }[q];
    const min = f.min ?? m.min;
    let u = f.u0 + (P.R() < 0.4 ? P.rnd(0, 1) : 0);
    let prev = 0;
    let since = 0;
    // je Front höchstens ein begehbares Haus
    let slot = todo.length && nearAxis(f) != null && (f.prio > 0 || f.stage || f.warehouse) ? todo : null;
    const slotAt = slot ? ri(P, 0, 2) : -1;
    let n = 0;
    let misses = 0;
    while (u < f.u1 - 1.5 && misses < 160) {
      // Durchgang (ein Feld) oder Einfahrt (zwei Felder) zum Hof alle 3–5 Grundstücke
      const gapEvery = q === 'slum' ? 3 : q === 'rich' ? 4 : 5;
      if (since >= gapEvery && f.u1 - u >= 8 && !f.stage && !f.warehouse && f.prio === 1 && P.R() < 0.6) {
        u += q === 'rich' || q === 'village_green' ? 2 : P.R() < 0.6 ? 1 : 2;
        since = 0;
        continue;
      }
      // begehbares Haus: die erste noch offene Art, die hier passt
      if (slot && n >= slotAt) {
        let done = false;
        for (const t of slot) {
          const [wr, dr] = HOUSE_DIMS[t];
          const W = ri(P, wr[0], Math.min(wr[1], wr[0] + 3));
          if (u + W > f.u1 + 0.3) continue;
          const he = placeEnter(G, f, u + 0.5, t, W, dr);
          if (he) {
            todo.splice(todo.indexOf(t), 1);
            u = he.u0 + W;
            prev = W;
            done = true;
            break;
          }
        }
        if (done) {
          slot = null;
          n++;
          since++;
          continue;
        }
      }
      let w = nextWidth(P, fm, min, prev, q === 'rich' && f.prio <= 1);
      const rest = f.u1 - u - w;
      if (rest > 0 && rest < min) w = f.u1 - u <= fm + min - 1 ? Math.floor(f.u1 - u + 1) : w;
      // das letzte Haus darf über einen Knick der Straße hinausragen (fits() prüft, ob dort Platz ist)
      w = Math.min(w, Math.floor(f.u1 - u + 1.2));
      if (w < Math.min(min, 3)) break;
      // Front: meist bündig, oft ein halbes Feld zurück, an breiten Straßen manchmal vorspringend (Engstelle)
      const r0 = P.R();
      const jit = f.warehouse ? 0 : r0 < 0.4 ? 0 : r0 < 0.75 ? P.rnd(0.15, 0.5) : (f.st?.w || 0) >= 4 && r0 < 0.85 ? -P.rnd(0.2, 0.45) : P.rnd(0.1, 0.3);
      const rj = f.warehouse || P.R() < 0.45 ? 0 : sgn(P) * P.rnd(0.8, 2.6);
      const dr = f.depth;
      const dTarget = ri(P, dr[0], dr[1]);
      let s = null;
      let avail = 0;
      // dieser Hof bleibt sicher frei (sonst bauen vielleicht die Häuser der Hintergasse hinein)
      const keep = yardMin > 0 && P.R() < keepYard;
      for (const [ww, rr] of [[w, rj], [w, 0], [w - 1, 0]]) {
        if (ww < Math.min(min, 3)) continue;
        // ein schiefes Haus rückt so weit zurück, dass seine vordere Ecke an der Straßenkante bleibt
        const jj = rr && jit >= 0 ? Math.max(jit, Math.abs(Math.sin(rr / DEG)) * (ww / 2) + 0.02) : jit;
        // hinter dem Haus bleibt ein Hof (wo der Block tief genug ist)
        avail = depthAt(G, f, u, ww, jj);
        const dMax = keep && avail - yardMin >= 3 ? Math.min(dTarget, avail - yardMin) : Math.min(dTarget, avail);
        for (let d = Math.floor(dMax * 2) / 2; d >= 3 && !s; d -= 0.5) {
          const c = shapeHouse(f, u, ww, d, jj, rr);
          if (fits(G, c.poly, f.st, Math.max(0, -jj))) s = c;
        }
        if (s) break;
      }
      if (!s) {
        // in kleinen Schritten weiter: das nächste Haus beginnt so dicht wie möglich hinter dem Hindernis (Gasse, Platz)
        u += 0.25;
        misses++;
        continue;
      }
      const h = addHouse(G, s, { warehouse: !!f.warehouse, farm: !!f.farm });
      // den Hof vormerken: dort baut kein Nachbar von der Seitengasse her
      if (keep && avail - s.depth >= 1) G.obst.push({ poly: s.fr.quad(0, s.depth, s.along, Math.min(avail, s.depth + yardMin)), owner: h.id, yard: true });
      prev = s.along;
      u += s.along;
      since++;
      n++;
    }
    if (f.prio === 1) mod = ri(P, m.mod[0], m.mod[1]);
  }
  // Lücken füllen: kleine Häuser (Buden, Häuschen, Anbauten) in die Reste der Fronten, wo noch zweieinhalb Felder
  // frei sind – so bleibt kaum Bauland ungenutzt (gewachsene Stadt)
  for (const f of fronts) {
    if (f.warehouse) continue;
    for (let u = f.u0; u < f.u1 - 2.4; u += 0.5) {
      for (const w of [4, 3.5, 3, 2.5]) {
        if (u + w > f.u1 + 0.8) continue;
        const jit = P.R() < 0.5 ? 0 : P.rnd(0.1, 0.35);
        const avail = depthAt(G, f, u, w, jit);
        if (avail < 2.5) continue;
        const d = Math.min(Math.floor(Math.min(avail, w + 1.5, f.depth[1]) * 2) / 2, 5);
        const c = shapeHouse(f, u, w, d, jit, 0);
        if (!fits(G, c.poly, f.st, 0)) continue;
        addHouse(G, c, { small: true, farm: !!f.farm });
        u += w - 0.5;
        break;
      }
    }
  }
  // kein begehbares Haus untergekommen bzw. das gewünschte Rathaus fehlt: ein passendes achsparalleles Dachhaus
  // umwidmen (Tiefe notfalls kürzen) – nur, wenn dahinter Platz für den Hof ist
  const nEnter = () => G.houses.filter((h) => h.enter).length;
  for (const t of todo.includes('townhall') ? ['townhall'] : []) convert(G, t, todo);
  if (!nEnter()) for (const t of [...want, 'shop', 'tenement', 'workshop']) if (convert(G, t, todo)) break;
  // zur Not mit geringerer Tiefe (vier Felder) und etwas Spiel längs der Front
  if (!nEnter()) for (const t of [...want, 'tenement', 'shop', 'workshop', 'farmstead']) if (convert(G, t, todo, true)) break;
  G.missing = todo;
}

/**
 * Freie Tiefe hinter einer Front an der Stelle u (Breite w, Front um jit zurück): bis zur nächsten fremden Straße, zum
 * Platz, zu einer Freihaltefläche, einem Haus oder zum Kartenrand (an drei Stellen gemessen, das Kleinste).
 */
function depthAt(G, f, u, w, jit) {
  // Straßenabschnitte mit umgebendem Rechteck (einmal je Karte)
  if (!G.segBox || G.segBox.n !== G.streets.length) {
    G.segBox = G.streets.flatMap((st) => st.segs.map((sg) => {
      const r = st.w / 2;
      return { st, sg, r, x0: Math.min(sg.a[0], sg.b[0]) - r, x1: Math.max(sg.a[0], sg.b[0]) + r, y0: Math.min(sg.a[1], sg.b[1]) - r, y1: Math.max(sg.a[1], sg.b[1]) + r };
    }));
    G.segBox.n = G.streets.length;
  }
  const blocked = (x, y) => {
    for (const q of G.segBox) if (q.st !== f.st && x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1 && distPtSeg(x, y, q.sg.a[0], q.sg.a[1], q.sg.b[0], q.sg.b[1]) < q.r) return true;
    const inside = (poly) => {
      const bb = bboxOf(poly);
      return x >= bb[0] && x <= bb[2] && y >= bb[1] && y <= bb[3] && inConvex(poly, x, y);
    };
    for (const o of G.obst) if (inside(o.poly)) return true;
    if (G.obstGreen && inPoly(G.obstGreen, x, y)) return true;
    for (const h of G.houses) if (!h.gone && h.poly && inside(h.poly)) return true;
    return false;
  };
  let best = 24;
  for (const a of [0.08, 0.5, 0.92]) {
    const px = f.p[0] + f.t[0] * (u + a * w) + f.n[0] * jit;
    const py = f.p[1] + f.t[1] * (u + a * w) + f.n[1] * jit;
    for (let d = 0.25; d < best; d += 0.25) {
      const x = px + f.n[0] * d;
      const y = py + f.n[1] * d;
      if (x < 0 || y < 0 || x > G.cols || y > G.rows) {
        best = Math.min(best, d);
        break;
      }
      if (blocked(x, y)) {
        best = Math.min(best, d - 0.25);
        break;
      }
    }
  }
  return Math.max(0, best);
}

/** Winkel (Grad), um den die Front gedreht werden muss, damit sie achsparallel liegt – höchstens 12°, sonst null. */
function nearAxis(f) {
  const ang = Math.atan2(f.t[1], f.t[0]) * DEG;
  const rj = Math.round(ang / 90) * 90 - ang;
  return Math.abs(rj) <= 12 ? rj : null;
}

/**
 * Lage eines begehbaren Hauses (W × d, achsparallel, Ecken auf ganzen Feldern) an der Front f, die linke vordere Ecke
 * nahe f.p + f.t · u. An einer schrägen Straße rückt es so weit zurück, dass keine Ecke in die Straße ragt (höchstens
 * 1,8 Felder, sonst null). Liefert die Form wie shapeHouse (mit u0, jit, rj im Rahmen der Front).
 */
function enterShape(f, u, W, d) {
  const rj = nearAxis(f);
  if (rj == null) return null;
  const t = turn(f.t, rj).map(Math.round);
  const n = turn(f.n, rj).map(Math.round);
  const behind = (pt) => (pt[0] - f.p[0]) * f.n[0] + (pt[1] - f.p[1]) * f.n[1];
  let q0 = [Math.round(f.p[0] + f.t[0] * u), Math.round(f.p[1] + f.t[1] * u)];
  const q1 = () => [q0[0] + t[0] * W, q0[1] + t[1] * W];
  const need = Math.min(behind(q0), behind(q1()));
  if (need < -0.03) {
    const k = Math.ceil(-need - 0.03);
    q0 = [q0[0] + n[0] * k, q0[1] + n[1] * k];
  }
  if (Math.max(behind(q0), behind(q1())) > Math.max(1.8, 0.22 * W)) return null;
  const c = [q0[0] + (t[0] * W) / 2, q0[1] + (t[1] * W) / 2];
  const u0 = (c[0] - f.p[0]) * f.t[0] + (c[1] - f.p[1]) * f.t[1] - W / 2;
  if (u0 < f.u0 - 0.6 || u0 + W > f.u1 + 0.6) return null;
  const s = shapeHouse(f, u0, W, d, behind(c), rj);
  // Ecken genau auf Feldgrenzen
  s.poly = s.poly.map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]);
  if (s.poly.some(([x, y]) => Math.abs(x - Math.round(x)) > 0.01 || Math.abs(y - Math.round(y)) > 0.01)) return null;
  return s;
}

/**
 * Begehbares Haus an einer (fast) achsparallelen Front nahe u mit Breite W; Tiefe aus dr, dahinter zwei Felder Hof
 * frei (die Hintertür führt hinein, nicht ins Nachbarhaus). Liefert das Haus oder null.
 */
function placeEnter(G, f, u, type, W, dr) {
  for (let d = dr[1]; d >= dr[0]; d--) {
    const s = enterShape(f, u, W, d);
    if (!s) return null;
    const strip = s.fr.quad(0, d, W, d + 2);
    if (!fits(G, s.poly, f.st, 0) || !stripOk(G, s, W, d)) continue;
    const h = addHouse(G, s, { enter: type, warehouse: !!f.warehouse, farm: !!f.farm });
    G.obst.push({ poly: strip, owner: h.id });
    h.strip = strip;
    return h;
  }
  return null;
}

/**
 * Dachhaus zur Art t umwidmen (an fast achsparalleler Front, auf Feldgrenzen gerückt, passende Breite; Tiefe kürzen).
 * relax: auch nur vier Felder tief, weiter längs der Front verschoben.
 */
function convert(G, t, todo, relax = false) {
  const [wr, dr0] = HOUSE_DIMS[t];
  const dr = relax ? [4, dr0[1]] : dr0;
  for (const h of G.houses) {
    if (h.enter || h.gone || h.wings || h.warehouse !== (t === 'warehouse') || !h.front || nearAxis(h.front) == null) continue;
    // Breite der Art; ein etwas zu schmales Haus darf zur Seite wachsen, wenn dort Platz ist
    const W = Math.max(wr[0], Math.min(wr[1], Math.floor(h.along)));
    if (W > h.along + 2 || h.depth < 3) continue;
    // vorübergehend austragen und prüfen
    h.gone = true;
    let s = null;
    let strip = null;
    // das Haus darf dabei in seinen eigenen Hof hinein wachsen
    for (let d = dr[1]; d >= dr[0] && !s; d--) {
      for (const du of relax ? [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2, (h.along - W) / 2] : [0, 0.5, -0.5, 1, -1, (h.along - W) / 2]) {
        const c = enterShape(h.front, h.u0 + du, W, d);
        if (!c) continue;
        const st = c.fr.quad(0, d, W, d + 2);
        if (fits(G, c.poly, h.front.st, 0, h.id) && stripOk(G, c, W, d, h.id)) {
          s = c;
          strip = st;
          break;
        }
      }
    }
    h.gone = false;
    if (!s) continue;
    unmark(G, h);
    Object.assign(h, s, { enter: t });
    const xs = s.poly.map((p) => p[0]);
    const ys = s.poly.map((p) => p[1]);
    h.rect = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    h.face = faceOf(s.n);
    markHouse(G, h);
    G.obst.push({ poly: strip, owner: h.id });
    h.strip = strip;
    if (todo.includes(t)) todo.splice(todo.indexOf(t), 1);
    return h;
  }
  return null;
}

/** Felder eines Hauses wieder freigeben. */
function unmark(G, h) {
  for (let k = 0; k < G.cols * G.rows; k++) {
    if (G.grid.plot[k] === h.id && G.grid.kind[k] === K_HOUSE) {
      G.grid.kind[k] = K_FREE;
      G.grid.plot[k] = -1;
    }
  }
}

// --- Hofhäuser ----------------------------------------------------------------------------------------------------------

/**
 * Hofhäuser im reichen Viertel (und große Häuser am Markt): statt eines Blocks ein Vorderhaus über die ganze Breite mit
 * Torfahrt (zwei Felder) und zwei Seitenflügeln nach hinten, dazwischen ein Innenhof, der in den Hof dahinter übergeht.
 * Setzt h.wings (Dächer im Rahmen des Hauses), h.court, h.gate (Torfahrt) und macht Torfahrt und Innenhof zu Hof.
 */
export function courtyards(G) {
  const { P, params } = G;
  const q = params.quarter;
  const share = q === 'rich' ? 0.85 : q === 'market' ? 0.3 : q === 'harbour' ? 0.15 : 0;
  if (!share) return;
  for (const h of G.houses) {
    if (h.enter || h.gone || h.warehouse || h.along < 9 || h.depth < 5.5 || P.R() > share) continue;
    const fw = h.depth >= 9 ? 4 : h.depth >= 6.5 ? 3 : 2.5; // Tiefe des Vorderhauses
    const ww = h.along >= 12 ? 4 : 3; // Breite der Seitenflügel
    const gate = Math.floor(h.along / 2) - 1 + (P.R() < 0.5 ? 0 : 1); // Torfahrt: gate … gate + 2 (längs)
    const boxes = [[0, 0, gate, fw], [gate + 2, 0, h.along, fw], [0, fw, ww, h.depth], [h.along - ww, fw, h.along, h.depth]];
    h.wings = boxes.filter(([u0, v0, u1, v1]) => u1 - u0 >= 1.5 && v1 - v0 >= 1.5).map(([u0, v0, u1, v1]) => {
      const c = h.fr.at((u0 + u1) / 2, (v0 + v1) / 2);
      return { box: [u0, v0, u1, v1], poly: h.fr.quad(u0, v0, u1, v1), obb: { x: c[0], y: c[1], hw: (u1 - u0) / 2, hh: (v1 - v0) / 2, rot: h.obb.rot }, along: u1 - u0, depth: v1 - v0 };
    });
    h.court = { box: [ww, fw, h.along - ww, h.depth], poly: h.fr.quad(ww, fw, h.along - ww, h.depth) };
    h.gate = { u0: gate, u1: gate + 2 };
    const inWing = (x, y) => h.wings.some((w) => inConvex(w.poly, x, y));
    const r = h.rect;
    for (let j = Math.max(0, Math.floor(r.y)); j < Math.min(G.rows, Math.ceil(r.y + r.h)); j++) {
      for (let i = Math.max(0, Math.floor(r.x)); i < Math.min(G.cols, Math.ceil(r.x + r.w)); i++) {
        const k = j * G.cols + i;
        if (G.grid.plot[k] === h.id && G.grid.kind[k] === K_HOUSE && !inWing(i + 0.5, j + 0.5)) G.grid.kind[k] = K_YARD;
      }
    }
  }
}

// --- Höfe ------------------------------------------------------------------------------------------------------------------

/**
 * Grundstücke hinter den Häusern (Rang der Fronten): ein Viereck im Rahmen der Front, von der Rückseite des Hauses so
 * weit nach hinten, bis eine Gasse, ein anderes Haus, ein schon vergebener Hof, Wasser, Platz oder der Kartenrand kommt
 * (höchstens 16 Felder). Danach im Raster: Hof-Felder; übriges Bauland wird öffentlich (Vorplätze, Durchgänge), wenn es
 * an eine Straße grenzt, sonst Zwischenraum.
 */
export function yards(G) {
  const lots = [];
  for (const h of G.houses) {
    if (h.gone || h.church || h.barn) continue;
    const lot = makeLot(G, h, lots);
    if (lot) {
      h.lot = lot;
      lots.push(lot);
    }
  }
  G.lots = lots;
  const g = G.grid;
  for (const lot of lots) {
    const xs = lot.quad.map((p) => p[0]);
    const ys = lot.quad.map((p) => p[1]);
    for (let j = Math.max(0, Math.floor(Math.min(...ys))); j < Math.min(G.rows, Math.ceil(Math.max(...ys))); j++) {
      for (let i = Math.max(0, Math.floor(Math.min(...xs))); i < Math.min(G.cols, Math.ceil(Math.max(...xs))); i++) {
        const k = j * G.cols + i;
        if ((g.kind[k] === K_FREE || g.kind[k] === K_KEEP && g.plot[k] === lot.h.id) && inConvex(lot.quad, i + 0.5, j + 0.5)) {
          g.kind[k] = K_YARD;
          g.plot[k] = lot.h.id;
        }
      }
    }
  }
  // übriges Bauland: an der Straße öffentlich, sonst Zwischenraum
  const { cols, rows } = G;
  const q = [];
  for (let k = 0; k < cols * rows; k++) if (isPublic(g.kind[k])) q.push(k);
  while (q.length) {
    const k = q.pop();
    const i = k % cols;
    const j = (k - i) / cols;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di;
      const nj = j + dj;
      if (!inGrid(g, ni, nj)) continue;
      const n = nj * cols + ni;
      if (g.kind[n] !== K_FREE) continue;
      g.kind[n] = K_STREET;
      g.cls[n] = S_SPARE;
      q.push(n);
    }
  }
  for (let k = 0; k < cols * rows; k++) if (g.kind[k] === K_FREE) g.kind[k] = K_VOID;
}

/**
 * Hof eines Hauses (siehe yards). Liefert { h, fr, w, v0, v1, vw, quad, reason } – vw: dort beginnen die Seitenmauern
 * (bei Dachhäusern schon hinter der Front, unter dem Dach verborgen, damit kein Spalt zwischen Haus und Hof bleibt).
 * Begehbare Häuser haben den Hof in ihrem eigenen, achsparallelen Rahmen (wie der freie Streifen hinter ihnen).
 */
function makeLot(G, h, lots) {
  const f = h.front;
  if (!f) return null;
  const w = h.along;
  let fr;
  let v0;
  let vw;
  if (h.enter) {
    fr = h.fr;
    v0 = h.depth + 0.02;
    vw = h.depth;
  } else {
    fr = mkFrame([f.p[0] + f.t[0] * h.u0, f.p[1] + f.t[1] * h.u0], f.t, f.n);
    // ein schiefes Haus: Rückseite an einer Ecke tiefer, Front an einer Ecke weiter zurück
    const sk = Math.abs(Math.sin(h.rj / DEG)) * (w / 2);
    v0 = h.jit + h.depth - sk - 0.05;
    vw = Math.max(0, h.jit) + sk + 0.1;
  }
  let best = { d: 16, reason: 'max' };
  for (const u of [0.06 * w, 0.5 * w, 0.94 * w]) {
    for (let d = 0.1; d < 16; d += 0.25) {
      const [x, y] = fr.at(u, v0 + d);
      const why = blockedAt(G, h, x, y, lots);
      if (why) {
        if (d - 0.1 < best.d) best = { d: Math.max(0, d - 0.1), reason: why };
        break;
      }
    }
  }
  const D = Math.floor(best.d * 4) / 4;
  if (D < 0.9) return null;
  return { h, fr, w, v0, v1: v0 + D, vw, quad: fr.quad(0, v0, w, v0 + D), reason: best.reason };
}

/** Was liegt am Punkt (Felder)? 'edge' | 'street' | 'house' | 'water' | 'square' | 'poly' | 'yard' | null. */
function blockedAt(G, h, x, y, lots) {
  if (x < 0 || y < 0 || x > G.cols || y > G.rows) return 'edge';
  for (const st of G.streets) for (const sg of st.segs) if (distPtSeg(x, y, sg.a[0], sg.a[1], sg.b[0], sg.b[1]) < st.w / 2) return 'street';
  for (const o of G.obst) if (o.owner !== h.id && inConvex(o.poly, x, y)) return o.water ? 'water' : o.square ? 'square' : 'poly';
  if (G.obstGreen && inPoly(G.obstGreen, x, y)) return 'square';
  for (const q of G.houses) if (q !== h && !q.gone && q.poly && inConvex(q.poly, x, y)) return 'house';
  for (const l of lots) if (inConvex(l.quad, x, y)) return 'yard';
  const k = at(G.grid, Math.floor(x), Math.floor(y));
  if (k === K_WATER || k === K_WALL) return 'water';
  if (k === K_KEEP && G.grid.plot[Math.floor(y) * G.cols + Math.floor(x)] !== h.id) return 'poly';
  return null;
}

export { K_FREE, K_STREET, K_SQUARE, K_WATER, K_QUAY, K_GREEN, K_HOUSE, K_YARD, K_WALL, K_KEEP, K_VOID, S_LANE, S_BACK, S_ALLEY, S_ROAD };
