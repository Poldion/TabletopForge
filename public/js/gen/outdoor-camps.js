// Kartenbauer, Generator „outdoor“: Heerlager („army_camp“, römisches Marschlager, Ausschnitt am Tor) und
// Belagerungslager („siege_camp“). Regeln aus der Recherche (Pseudo-Hyginus, Polybios, Alesia, Neuss 1474/75):
// - Heerlager: Graben (Spitzgraben) und Wall mit Palisade an einer Kartenseite, eine abgerundete Ecke; Tor mit
//   Vorgraben (titulum) davor und eingebogenem Wallarm (clavicula) dahinter, Türme am Tor; innen ein freier Streifen
//   (intervallum) und die Lagerringstraße, dann Zeltreihen paarweise an 2–3 Felder breiten Gassen, quer zur
//   Hauptstraße vom Tor; große Karten: Kreuzung mit der Querstraße und dem Feldherrenzelt mit den Feldzeichen.
//   Pferdereihen und Tross an einer Seite, Latrine in der Wallecke, Kochfeuer in den Gassen.
// - Belagerungslager: eine Kartenseite ist die belagerte Mauer (Burgmauer mit Türmen und Tor, ggf. Graben davor),
//   dazwischen Niemandsland; vorn Graben mit Pfahlreihe, Batterien (Tribok, Ballisten hinter Setzschilden mit
//   Steinkugeln); in der Mitte Haufen von Zelten um den Pavillon ihres Herrn, Feldherrnzelt auf einer Anhöhe;
//   hinten Pferde, Wagenpark, Schmiede, Marketender, Latrinen, die Straße hinaus. L: Umwallung gegen Entsatz hinten.
// - Spiel: Zelte sperren Sicht, Wagen, Kisten und Wall geben Deckung, der Graben ist eine Stufe tiefer, Tore sind
//   Engstellen; im Vorfeld etwas Deckung für Angreifer (Stümpfe, Steine, ein Wrack).
import { CELL, resample } from '../mb-geom.js';
import { clamp, lerp, smoothstep, deg, segD } from './outdoor-geo.js';
import { knoll, patch } from './outdoor-terrain.js';
import { rockCluster, stumpAt, decorAt, shrubCluster, F } from './outdoor-nature.js';
import { dusk, night } from './outdoor-arch.js';
import { HALF, frame, levelFrom, pathLine, walkLine, zonePoly, roundRect } from './outdoor-works.js';

const C = CELL;
const SZ = { S: 0, M: 1, L: 2 };

/** Abstand zu einem Linienzug. */
const lineD = (pts, x, y) => {
  let d = Infinity;
  for (let i = 1; i < pts.length; i++) d = Math.min(d, segD(x, y, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]));
  return d;
};
/** Linienzug um d nach links (bezogen auf die Laufrichtung, Bildschirm) versetzen. */
const offsetLine = (pts, d) => pts.map((p, i) => {
  const a = pts[Math.max(0, i - 1)];
  const b = pts[Math.min(pts.length - 1, i + 1)];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [p[0] + ((b[1] - a[1]) / L) * d, p[1] - ((b[0] - a[0]) / L) * d];
});

/** Gegenstand setzen, wenn der Platz frei ist (eigene Sperrflächen erlaubt). */
function place(w, t, x, y, rot, { s = 1, fn = F.solid(), allow = ['camp'], k = 0.92, tight = 0.8, v, water = 'no', way = false, cliff = true } = {}) {
  if (!w.has(t)) return null;
  const [bw, bh] = w.size(t);
  const r = (Math.min(bw, bh) / 2) * s * tight;
  if (!w.ok(x, y, r, { k, allow, water, way, cliff })) return null;
  // längliche Stücke: Kreise längs der langen Seite prüfen
  if (Math.max(bw, bh) > Math.min(bw, bh) * 1.5) {
    const a = (rot * Math.PI) / 180 + (bw >= bh ? 0 : HALF);
    const L = (Math.max(bw, bh) / 2) * s - r;
    for (const u of [-L, L]) if (!w.ok(x + Math.cos(a) * u, y + Math.sin(a) * u, r, { k, allow, water, way, cliff })) return null;
  }
  return w.put(t, x, y, { s, rot, fn: { ...fn, block: fn.block ? r : 0 }, tight, v });
}
/** In der Nähe versuchen. */
function placeNear(w, t, x, y, rot, reach, opt = {}, tries = 12) {
  for (let k = 0; k < tries; k++) {
    const a = w.R() * 6.283;
    const d = k ? w.rnd(0, reach) : 0;
    const it = place(w, t, x + Math.cos(a) * d, y + Math.sin(a) * d, typeof rot === 'function' ? rot() : rot, opt);
    if (it) return it;
  }
  return null;
}

/** Grundstufe 1 über die ganze Karte, Gräben (Liste von Linienzügen mit Halbbreite) eine Stufe tiefer. */
function baseWithTrenches(w, trenches) {
  levelFrom(w, (x, y) => {
    let d = Infinity;
    for (const t of trenches) d = Math.min(d, (lineD(t.pts, x, y) - t.half) / 35);
    return d;
  }, 1);
}

/** Palisade längs eines Linienzugs (Stücke von etwa zwei Feldern), mit Toröffnung an den angegebenen Stellen. */
function palisade(w, pts, gates = []) {
  const L = walkLine(pts, 2 * C, false);
  for (const q of L.pts) {
    const x1 = q.x - (Math.cos(q.a) * q.len) / 2;
    const y1 = q.y - (Math.sin(q.a) * q.len) / 2;
    const x2 = q.x + (Math.cos(q.a) * q.len) / 2;
    const y2 = q.y + (Math.sin(q.a) * q.len) / 2;
    if (Math.max(x1, x2) < -C || Math.min(x1, x2) > w.W + C || Math.max(y1, y2) < -C || Math.min(y1, y2) > w.H + C) continue;
    w.wall(x1, y1, x2, y2, 'palisade');
  }
  for (const g of gates) w.opening('gate', g.x, g.y, g.a, g.w || 140);
}

// --- Heerlager -----------------------------------------------------------------------------------------------------------
export const ARMY_CAMP = {
  dims: { S: [[30, 24], [32, 23]], M: [[38, 30], [40, 29]], L: [[48, 38], [50, 36]] },
  open: [0.3, 0.78],
  nature: { mesas: false, meadow: 0.35, cliffRocks: 0, rocks: 0.4, deadfall: 0.4, belt: 0.6, openCover: false },
  layout(w) {
    const sz = SZ[w.p.size] ?? 1;
    const K = { sz };
    // Barrikade (Glanzstück) nur, wo man um sie herumkommt
    w.barricadeCheck = true;
    w.ac = K;
    const T = frame(w, w.R() < 0.5, w.R() < 0.35);
    K.T = T;
    // in fester Lage: Torseite unten, abgerundete Ecke links (gespiegelt über T)
    const H = w.H;
    const yR = H - (sz === 0 ? 6.5 : 7.5) * C;
    const corner = sz > 0 || w.R() < 0.5;
    const xC = corner ? w.rnd(5, 6.5) * C : -3 * C;
    const rc = w.rnd(3, 4.2) * C;
    K.corner = corner;
    const line = [];
    if (corner) {
      line.push([xC, -2 * C]);
      for (let k = 0; k <= 8; k++) {
        const a = Math.PI - (k / 8) * HALF;
        line.push([xC + rc + Math.cos(a) * rc, yR - rc + Math.sin(a) * rc]);
      }
      line[line.length - 1][1] = yR;
      line.splice(1, 0, [xC, yR - rc]);
    } else line.push([-2 * C, yR]);
    line.push([w.W + 2 * C, yR]);
    // Wallmitte, Graben davor (außen = unten/links), Tor in der Mitte der unteren Seite (etwas versetzt)
    K.wall = line.map(T.P);
    const gx = lerp(corner ? xC + rc + 3 * C : 4 * C, w.W - 5 * C, w.rnd(0.3, 0.55));
    K.gate = { x: gx, y: yR, half: 1.5 * C };
    K.ditch = offsetLine(line, -2.3 * C);
    // Graben mit Lücke am Tor (Damm), Vorgraben davor
    const ditchParts = [];
    const cut = (pts, x0, x1) => pts.filter(([x, y]) => !(y > yR && x > x0 && x < x1));
    const left = [];
    const right = [];
    for (const p of K.ditch) (p[0] < gx ? left : right).push(p);
    ditchParts.push(cut(left, gx - 2 * C, gx + 2 * C), cut(right, gx - 2 * C, gx + 2 * C));
    const ty = yR + 2.3 * C + 3.4 * C;
    K.titulum = [[gx - 2.4 * C, ty], [gx + 2.4 * C, ty]];
    K.trenches = [...ditchParts.filter((p) => p.length > 1).map((pts) => ({ pts: pts.map(T.P), half: 0.85 * C })), { pts: K.titulum.map(T.P), half: 0.7 * C }];
    baseWithTrenches(w, K.trenches);
    // Wall: Stufe 2, Halbbreite ~0.9 Felder, Lücke am Tor; Clavicula: Bogen nach innen an einer Torseite
    const sg = w.R() < 0.5 ? 1 : -1;
    K.clav = [];
    for (let k = 0; k <= 7; k++) {
      const a = (k / 7) * HALF;
      K.clav.push([gx + sg * (K.gate.half + 0.9 * C) - sg * (1 - Math.cos(a)) * 3.6 * C, yR - Math.sin(a) * 3.6 * C]);
    }
    K.clavSide = sg;
    const wallFn = (x, y) => {
      const [lx, ly] = T.P([x, y]);
      let d = lineD(line, lx, ly);
      if (Math.abs(lx - gx) < K.gate.half && ly > yR - 1.6 * C) d = 99 * C;
      d = Math.min(d, lineD(K.clav, lx, ly) + 0.15 * C);
      return (0.95 * C - d) / 35;
    };
    levelFrom(w, wallFn, 2);
    K.line = line;
    K.yR = yR;
    K.xC = xC;
    K.rc = rc;
    // Lager innen: Sperrfläche (Wald und Streuzeug bleiben draußen)
    const inner = corner ? roundRect(xC, -4 * C, w.W + 4 * C, yR, rc, 4) : [[-4 * C, -4 * C], [w.W + 4 * C, -4 * C], [w.W + 4 * C, yR], [-4 * C, yR]];
    zonePoly(w, inner.map(T.P), 'camp', 0.6 * C);
    // Vorfeld: gerodet (Stümpfe), weiter draußen Wald
    w.forestBase = (x, y) => {
      const [lx, ly] = T.P([x, y]);
      const out = corner && lx < xC ? xC - lx : ly - yR;
      return out > 0 ? smoothstep(6 * C, 9 * C, out + (lx < xC ? 2 * C : 0)) * 1.2 - 0.1 : -1;
    };
    w.forestShare = 0.12;
  },
  ways(w) {
    const K = w.ac;
    const T = K.T;
    const { gate, yR } = K;
    const H = w.H;
    // Straße vom Rand zum Tor, um den Vorgraben herum
    const side = w.R() < 0.5 ? -1 : 1;
    const road = [[gate.x + side * 3 * C, H + 2 * C], [gate.x + side * 3.6 * C, yR + 5.7 * C], [gate.x + side * 1.4 * C, yR + 3.6 * C], [gate.x, yR + 1.8 * C], [gate.x, yR - 1.2 * C]];
    const rp = road.map(T.P);
    w.paths.push({ pts: rp, r: 50 });
    w.routes.push({ pts: rp, r: 50, kind: 'road', ends: [rp[0], rp[rp.length - 1]] });
    // Hauptstraße vom Tor ins Lager (bis an den oberen Rand), Lagerringstraße hinter dem Wall
    const vw = (K.sz === 0 ? 1.35 : 1.6) * C;
    K.viaHalf = vw;
    const via = [[gate.x, yR - 6.2 * C], [gate.x, -2 * C]];
    w.paths.push({ pts: via.map(T.P), r: vw });
    w.routes.push({ pts: via.map(T.P), r: vw, kind: 'road', ends: via.map(T.P) });
    // vom Tor um das Ende der Clavicula herum (der Angreifer muss wenden)
    const sg = K.clavSide;
    const turn = [[gate.x, yR - 0.6 * C], [gate.x - sg * 1.5 * C, yR - 1.5 * C], [gate.x - sg * 3.1 * C, yR - 2.5 * C], [gate.x - sg * 3.2 * C, yR - 4.4 * C], [gate.x - sg * 1.4 * C, yR - 6 * C], [gate.x, yR - 6.8 * C]];
    w.paths.push({ pts: turn.map(T.P), r: 46 });
    // Lagerringstraße hinter dem Wall, an der Clavicula unterbrochen
    const sag = resample(offsetLine(K.line, 3.4 * C), 35, false).filter(([x, y]) => y < yR - 1.5 * C || !K.corner || x > K.xC + K.rc);
    let run = [];
    for (const p of sag) {
      if (Math.abs(p[0] - gate.x) < 5 * C && p[1] > yR - 5 * C) {
        if (run.length > 1) w.paths.push({ pts: run.map(T.P), r: 0.9 * C });
        run = [];
      } else run.push(p);
    }
    if (run.length > 1) w.paths.push({ pts: run.map(T.P), r: 0.9 * C });
    // Querstraße (via principalis) auf großen Karten (oder mit Feldherrenzelt)
    if (K.sz === 2 || (K.sz === 1 && (w.p.set_pieces || []).includes('command_tent'))) {
      K.yP = K.sz === 2 ? Math.max(6.5 * C, yR - 17.5 * C) : 6.2 * C;
      const pr = [[K.corner ? K.xC - 2 * C : -2 * C, K.yP], [w.W + 2 * C, K.yP]];
      w.paths.push({ pts: pr.map(T.P), r: vw * 0.9 });
      w.routes.push({ pts: pr.map(T.P), r: vw * 0.9, kind: 'road', ends: pr.map(T.P) });
    }
    // Rampen auf den Wall (von der Ringstraße), am Tor beiderseits
    const L = walkLine(K.line, 9 * C, false);
    for (const q of L.pts) {
      const nx = Math.sin(q.a);
      const ny = -Math.cos(q.a);
      if (q.y > w.H || q.x < -C || q.x > w.W + C || q.y < C) continue;
      if (Math.abs(q.x - gate.x) < 4 * C && q.y > yR - 2 * C) continue;
      const a = [q.x + nx * 0.2 * C, q.y + ny * 0.2 * C];
      const b = [q.x + nx * 2.7 * C, q.y + ny * 2.7 * C];
      pathLine(w, [T.P(a), T.P(b)], 30);
    }
    for (const sg of [-1, 1]) pathLine(w, [T.P([gate.x + sg * (gate.half + 1.6 * C), yR - 0.2 * C]), T.P([gate.x + sg * (gate.half + 2.4 * C), yR - 2.6 * C])], 30);
    w.way = null;
  },
  props(w) {
    const K = w.ac;
    const T = K.T;
    const { gate, yR } = K;
    const sp = new Set(w.p.set_pieces || []);
    // Palisade auf der Außenkante des Walls, mit Tor; Clavicula ebenso
    const crest = offsetLine(K.line, -0.55 * C);
    const gl = [];
    const gr = [];
    for (const p of crest) (p[0] < gate.x ? gl : gr).push(p);
    const cutG = (pts) => pts.filter(([x, y]) => !(Math.abs(x - gate.x) < gate.half + 0.2 * C && y > yR - 2 * C));
    palisade(w, [...cutG(gl), [gate.x - gate.half - 0.2 * C, yR + 0.55 * C]].map(T.P));
    palisade(w, [[gate.x + gate.half + 0.2 * C, yR + 0.55 * C], ...cutG(gr)].map(T.P));
    // Torflügel über die Lücke
    const ga = T.A(0);
    const gp = T.P([gate.x, yR + 0.55 * C]);
    w.wall(...T.P([gate.x - gate.half - 0.2 * C, yR + 0.55 * C]), ...T.P([gate.x + gate.half + 0.2 * C, yR + 0.55 * C]), 'palisade');
    w.opening('gate', gp[0], gp[1], ga, 2 * gate.half);
    palisade(w, offsetLine(K.clav, K.clavSide * 0.55 * C).map(T.P));
    // Tortürme beiderseits auf dem Wall, Wachtürme (Glanzstück) längs des Walls
    const tower = w.any('lookout', 'crateStack');
    for (const sg of [-1, 1]) {
      const p = T.P([gate.x + sg * (gate.half + 1.1 * C), yR - 0.1 * C]);
      w.put(tower, p[0], p[1], { rot: T.D(0), s: 0.82, fn: F.solid(), foot: [[p[0], p[1], 0.75 * C]] });
    }
    if (sp.has('watchtower') || K.sz === 2) {
      const L = walkLine(K.line, 11 * C, false);
      for (const q of L.pts) {
        if (Math.abs(q.x - gate.x) < 6 * C && q.y > yR - 3 * C) continue;
        if (q.x < -C || q.x > w.W - C || q.y < 2 * C || q.y > w.H) continue;
        const nx = Math.sin(q.a);
        const ny = -Math.cos(q.a);
        const p = T.P([q.x + nx * 0.1 * C, q.y + ny * 0.1 * C]);
        if (w.clear(p[0], p[1], 0.7 * C, 1)) w.put(tower, p[0], p[1], { rot: T.D(deg(q.a)), s: 0.78, fn: F.solid(), foot: [[p[0], p[1], 0.7 * C]] });
      }
    }
    // Zeltreihen
    tentLines(w, K);
    // Feldherrenzelt an der Kreuzung (oder Glanzstück) mit Feldzeichen und Wachzelten
    if (K.yP != null || sp.has('command_tent')) principia(w, K);
    // Pferdereihen und Tross an einer Seite, Latrine in der Wallecke
    if (sp.has('horse_lines') || K.sz > 0) horseLines(w, K);
    baggage(w, K);
    latrine(w, K);
    // Wagenburg vor dem Lager neben der Straße (Vorposten des Trosses)
    if (sp.has('wagon_fort')) wagonFort(w, K, [clamp(K.gate.x + (w.R() < 0.5 ? -1 : 1) * 8 * C, 4 * C, w.W - 4 * C), K.yR + 4.6 * C]);
    if (sp.has('stake_field')) stakeField(w, K.T, K.ditch.filter(([, y]) => y > K.yR), 1.7 * C, -1);
    // Vorfeld: Baumstümpfe, ein paar Steine, Gebüsch (Deckung für Angreifer)
    approach(w, K);
  },
  finish(w) {
    campLights(w, w.ac);
  },
  coverFill: (w, x, y) => supplyHeap(w, x, y),
};

/** Nachbessern der Deckung im Lager: ein kleiner Haufen Vorräte (Kisten, Fässer, Säcke, Heu). */
function supplyHeap(w, x, y) {
  const kinds = ['crate', 'barrel', 'sack', 'crateStack', 'hay', 'barrel', w.any('logPile', 'logs')];
  let n = 0;
  for (let i = 0; i < 6 && n < 3; i++) if (place(w, kinds[w.int(kinds.length)], x + w.rnd(-50, 50), y + w.rnd(-50, 50), w.int(4) * 90 + w.rnd(-15, 15), { s: w.rnd(0.85, 1), allow: ['camp', 'front'], way: true })) n++;
  return n > 0;
}

/** Zeltreihen: Doppelreihen an Gassen, quer zur Hauptstraße, beiderseits; Kochfeuer in den Gassen. */
function tentLines(w, K) {
  const T = K.T;
  const t = w.any('tentSquare', 'tent');
  const sq = t === 'tentSquare';
  const pitch = 2.45 * C;
  const top = K.yP != null ? K.yP + K.viaHalf * 0.9 + 0.4 * C : -0.6 * C;
  const bottom = K.yR - 4.4 * C;
  // Doppelstreifen: Lasttiere/Waffen 1.5 | Zelte 2 | Gasse 2.2 | Zelte 2 | Lasttiere/Waffen 1.5 = 9.2 Felder; der
  // letzte darf am Kartenrand oder an der Querstraße angeschnitten sein (Kern: Zelte – Gasse – Zelte, 6.2 Felder)
  const strip = 9.2 * C;
  const pairs = [];
  for (let y = bottom; y - 7.2 * C > top; y -= strip) pairs.push(y);
  K.lanes = [];
  // Rest über dem letzten Doppelstreifen: eine einzelne Reihe, Eingang zur Straße hin
  const lastTop = pairs.length ? pairs[pairs.length - 1] - strip + 1.5 * C : bottom;
  if (lastTop - top >= 2.6 * C) singleRow(w, K, t, sq, lastTop - 1.3 * C, pitch);
  for (const yb of pairs) {
    const laneY = yb - 4.6 * C;
    K.lanes.push(laneY);
    for (const side of [-1, 1]) {
      // vom Rand der Hauptstraße nach außen
      const x0 = K.gate.x + side * (K.viaHalf + 1.4 * C);
      const xEnd = side < 0 ? (K.corner ? K.xC + 3.4 * C : 1.2 * C) : w.W - 1.2 * C;
      const n = Math.floor(Math.abs(xEnd - x0) / pitch);
      for (let i = 0; i < n; i++) {
        const x = x0 + side * (i + 0.5) * pitch;
        for (const row of [-1, 1]) {
          const y = laneY + row * (1.1 * C + C);
          const [px, py] = T.P([x, y]);
          // Eingang zur Gasse: oberes Zelt schaut nach unten (180°), unteres nach oben (0°)
          const rot = T.D(row < 0 ? 180 : 0);
          // am Ende zur Straße hin: das Zelt des Zenturio (größer)
          const big = i === 0 && row < 0 && w.has('tent');
          if (y - C < top || y + C > bottom) continue;
        const it = place(w, big ? 'tent' : t, px, py, big ? T.D(row < 0 ? 0 : 180) : rot, { s: big ? 0.95 : sq ? 1 : 0.74, tight: 0.85, k: 0.97, fn: { block: 1, cover: true } });
          if (!it) continue;
          // hinter dem Zelt: Waffen und Lasttiere
          if (w.R() < 0.28) {
            const by0 = y + row * 1.9 * C;
            if (by0 < top + 0.3 * C) continue;
            const [bx, by] = T.P([x + w.rnd(-0.4, 0.4) * C, by0]);
            if (w.R() < 0.55) place(w, 'weaponRack', bx, by, T.D(90 + (row < 0 ? 0 : 180) - 90), { s: 0.7, fn: F.solid() });
            else place(w, w.any('horse', 'hay'), bx, by, T.D(90 + w.rnd(-12, 12)), { s: 0.9, tight: 0.7, fn: { block: 1, cover: true }, v: w.int(1000) });
          } else if (w.R() < 0.2) {
            const [bx, by] = T.P([x + w.rnd(-0.5, 0.5) * C, y + row * 1.8 * C]);
            place(w, w.pick(['crate', 'barrel', 'sack']), bx, by, w.int(360), { s: 0.9, fn: F.solid() });
          }
        }
        // Kochfeuer in der Gasse alle paar Zelte
        if (i % 4 === 2) {
          const [fx, fy] = T.P([x + w.rnd(-0.3, 0.3) * C, laneY + w.rnd(-0.2, 0.2) * C]);
          place(w, w.any('cookfire', 'campfire'), fx, fy, 0, { s: 0.8, fn: { block: 1 }, k: 1 });
        }
      }
      // Gasse als Trampelpfad
      const lane = [[x0, laneY], [xEnd, laneY]].map(T.P);
      w.paths.push({ pts: lane, r: 0.9 * C });
    }
  }
  w.way = null;
}

/** Einzelne Zeltreihe (Rest eines Streifens), Eingänge nach oben zur Querstraße oder zum Kartenrand. */
function singleRow(w, K, t, sq, y, pitch) {
  const T = K.T;
  for (const side of [-1, 1]) {
    const x0 = K.gate.x + side * (K.viaHalf + 1.4 * C);
    const xEnd = side < 0 ? (K.corner ? K.xC + 3.4 * C : 1.2 * C) : w.W - 1.2 * C;
    const n = Math.floor(Math.abs(xEnd - x0) / pitch);
    for (let i = 0; i < n; i++) {
      const [px, py] = T.P([x0 + side * (i + 0.5) * pitch, y]);
      place(w, t, px, py, T.D(180), { s: sq ? 1 : 0.74, tight: 0.85, k: 0.97, fn: { block: 1, cover: true } });
    }
  }
}

/** Feldherrenzelt (praetorium) jenseits der Querstraße, Feldzeichen davor, Wachzelte daneben. */
function principia(w, K) {
  const T = K.T;
  const y = (K.yP ?? K.yR - 12 * C) - (K.viaHalf + 3 * C);
  const x = K.gate.x;
  const ct = w.any('commandTent', 'tentRound');
  const [px, py] = T.P([x, Math.max(2.4 * C, y)]);
  const it = w.put(ct, px, py, { rot: T.D(180), s: ct === 'commandTent' ? 1 : 1.3, fn: { block: 1, cover: true }, foot: [[px, py, 1.9 * C]] });
  w.reserve.push({ x: px, y: py, r: 2.6 * C, tag: 'principia' });
  const [sx, sy] = T.P([x, Math.max(2.4 * C, y) + 2.4 * C]);
  w.put(w.any('standards', 'banner'), sx, sy, { rot: T.D(180), fn: { block: 1, cover: true }, foot: [[sx, sy, 0.45 * C]] });
  for (const sg of [-1, 1]) {
    const [bx, by] = T.P([x + sg * 1.4 * C, Math.max(2.4 * C, y) + 2.4 * C]);
    w.put('banner', bx, by, { rot: T.D(90), fn: {}, foot: [[bx, by, 10]], v: 0 });
    const [gx, gy] = T.P([x + sg * 4.4 * C, Math.max(2.4 * C, y)]);
    placeNear(w, w.any('tentRound', 'tent'), gx, gy, T.D(sg < 0 ? 90 : 270), 0.8 * C, { s: 0.9, allow: ['camp', 'principia'], fn: { block: 1, cover: true } });
  }
  if (it) w.notes.objective = [px, py];
  // Zelte der Tribunen säumen die Querstraße auf der Seite des Feldherrenzelts
  if (K.yP != null) {
    const ty = K.yP - K.viaHalf * 0.9 - 1.6 * C;
    const pav = w.any('pavilion', 'tentRound');
    for (let tx = (K.corner ? K.xC + 2.6 * C : 2 * C); tx < w.W - 1.6 * C; tx += 3.5 * C) {
      if (Math.abs(tx - x) < 5.4 * C) continue;
      const [qx, qy] = T.P([tx, ty]);
      place(w, pav, qx, qy, T.D(0), { s: pav === 'pavilion' ? 0.75 : 0.85, v: 2 * w.int(4), allow: ['camp'], fn: { block: 1, cover: true } });
    }
  }
}

/** Pferdereihen: Seil mit Pferden zu beiden Seiten, Tränke, Heu. */
function horseLines(w, K) {
  const T = K.T;
  const side = w.R() < 0.5 ? -1 : 1;
  const x = side < 0 ? (K.corner ? K.xC + 2.2 * C : 1.6 * C) : w.W - 1.8 * C;
  const y0 = (K.yP ?? 2 * C) + (K.yP != null ? K.viaHalf + 1.6 * C : 0);
  const y1 = Math.min(y0 + 9 * C, K.yR - 4.6 * C);
  if (y1 - y0 < 4 * C || !w.has('picketLine')) return;
  for (let y = y0; y < y1; y += 4.3 * C) {
    const [px, py] = T.P([x, y + 2 * C]);
    // Seil längs (senkrecht), Pferde beiderseits mit dem Kopf zum Seil
    if (!w.clear(px, py, 1.6 * C, 0.8)) continue;
    w.put('picketLine', px, py, { rot: T.D(0) + 90, foot: [[px, py, 10]], fn: F.decor() });
    for (let i = -1; i <= 1; i++) {
      for (const sg of [-1, 1]) {
        const [hx, hy] = T.P([x + sg * 0.95 * C, y + 2 * C + i * 1.05 * C]);
        w.put(w.any('horse', 'hay'), hx, hy, { rot: T.D(sg < 0 ? 90 : 270) + w.rnd(-10, 10), v: w.int(1000), fn: { block: 1, cover: true }, tight: 0.7, foot: [[hx, hy, 0.5 * C]] });
      }
    }
  }
  const [tx, ty] = T.P([x + side * -2.3 * C, y0 + 0.8 * C]);
  placeNear(w, 'trough', tx, ty, T.D(0), 0.6 * C, { s: 0.85 });
  const [hx, hy] = T.P([x + side * -2.2 * C, y1 - 0.6 * C]);
  placeNear(w, w.any('hay', 'sack'), hx, hy, w.int(360), 0.6 * C, { s: 1 });
}

/** Tross: Wagen, Karren, Kisten, Fässer im freien Streifen hinter dem Wall nahe der Ecke. */
function baggage(w, K) {
  const T = K.T;
  const left = K.corner ? K.xC + K.rc + 1 * C : 2 * C;
  const xs = K.gate.x - left > w.W - 3 * C - K.gate.x ? [left + 1.4 * C, K.gate.x - K.viaHalf - 3 * C] : [K.gate.x + K.viaHalf + 3 * C, w.W - 2 * C];
  const y = K.yR - 2.4 * C;
  let n = 0;
  for (let x = xs[0]; x < xs[1] && n < 3 + K.sz * 2; x += 2.6 * C) {
    const [px, py] = T.P([x, y]);
    const t = w.R() < 0.5 ? 'wagon' : 'cart';
    if (place(w, t, px, py, T.D(90) + w.rnd(-8, 8), { s: 0.95, tight: 0.7 })) n++;
    else {
      const [qx, qy] = T.P([x, y + w.rnd(-0.5, 0.5) * C]);
      place(w, w.pick(['crate', 'barrel', 'crateStack', 'sack']), qx, qy, w.int(360), { s: 0.95 });
    }
  }
}

/** Latrine in einer Ecke hinter dem Wall (weit weg von den Zelten). */
function latrine(w, K) {
  const T = K.T;
  const x = K.corner ? K.xC + 2.4 * C : w.R() < 0.5 ? 2.4 * C : w.W - 2.4 * C;
  const y = K.corner ? 4 * C : K.yR - 2.3 * C;
  const [px, py] = T.P([x, y]);
  placeNear(w, w.any('latrine', 'privy'), px, py, T.D(K.corner ? 0 : 90), 1.2 * C, { s: 1 });
}

/** Vorfeld: gerodet (Stümpfe), ein paar Steine und Büsche, ein umgestürzter Karren. */
function approach(w, K) {
  const T = K.T;
  for (let i = 0; i < 6 + K.sz * 3; i++) {
    const lx = w.rnd(1, w.W / C - 1) * C;
    const ly = K.yR + w.rnd(3.5, (w.H - K.yR) / C - 0.6) * C;
    const [x, y] = T.P([lx, ly]);
    if (w.R() < 0.55) stumpAt(w, x, y, w.rnd(0.9, 1.3));
    else if (w.R() < 0.6) rockCluster(w, x, y, w.rnd(0.6, 0.85));
    else shrubCluster(w, x, y, 0.9);
  }
  if (w.R() < 0.6) {
    const [x, y] = T.P([K.gate.x + (w.R() < 0.5 ? -1 : 1) * w.rnd(5, 9) * C, K.yR + 5 * C]);
    placeNear(w, w.any('wagonWreck', 'cart'), x, y, w.int(360), C, { s: 0.9, allow: [], tight: 0.7 });
  }
}

/** Wagenburg: Ring aus Wagen um einen Platz (Lücke zum Durchgang). */
function wagonFort(w, K, at) {
  const T = K.T;
  const [cx, cy] = T.P(at);
  const R = 2.9 * C;
  // Platz in der Mitte bleibt frei (Bäume und Streuzeug halten Abstand), ein Feuer darin
  w.reserve.push({ x: cx, y: cy, r: R + 0.6 * C, tag: 'wagons' });
  const allow = ['camp', 'front', 'wagons'];
  for (let i = 1; i < 9; i++) {
    const a = (i / 9) * 6.283;
    const x = cx + Math.cos(a) * R;
    const y = cy + Math.sin(a) * R * 0.8;
    placeNear(w, w.R() < 0.6 ? 'wagon' : 'cart', x, y, deg(a), 0.4 * C, { s: 0.9, tight: 0.7, allow, cliff: false }, 6);
  }
  place(w, 'campfire', cx, cy, 0, { s: 0.9, allow, fn: { block: 1 } });
}

/**
 * Pfahlfeld: versetzte Reihen aus Spanischen Reitern und Fallgruben längs einer Linie, auf der Feindseite (side = +1:
 * links der Laufrichtung, −1: rechts), im Abstand depth.
 */
function stakeField(w, T, line, depth, side = 1) {
  if (!line || line.length < 2) return;
  const L = walkLine(line, 1.6 * C, false);
  let k = 0;
  for (const q of L.pts) {
    const nx = Math.sin(q.a) * side;
    const ny = -Math.cos(q.a) * side;
    for (let r = 0; r < 2; r++) {
      const d = depth + r * 1.3 * C;
      const off = (k + r) % 2 ? 0.8 * C : 0;
      const p = T.P([q.x + nx * d + Math.cos(q.a) * off, q.y + ny * d + Math.sin(q.a) * off]);
      // Wege bleiben offen (Gasse durch das Pfahlfeld)
      if (!w.inMap(p[0], p[1], 20) || w.wayD(p[0], p[1]) < 60) continue;
      if (r === 0) place(w, w.any('chevalDeFrise', 'barricade'), p[0], p[1], T.D(deg(q.a)), { s: 0.9, allow: ['camp', 'front'], fn: { block: 1, cover: true }, cliff: false });
      else place(w, w.any('stakePit', 'spikes'), p[0], p[1], w.int(4) * 90, { s: 0.9, allow: ['camp', 'front'], fn: { block: 1 }, cliff: false });
    }
    k++;
  }
}

/** Licht: abends Wachfeuer an den Gassen, Fackeln am Tor; dazwischen dunkle Gassen. */
function campLights(w, K) {
  if (!dusk(w)) return;
  const T = K.T;
  for (const sg of [-1, 1]) {
    const [x, y] = T.P([K.gate.x + sg * (K.gate.half + 0.4 * C), K.yR - 1.4 * C]);
    w.put('torch', x, y, { s: 0.9, fn: {}, foot: [[x, y, 4]] });
  }
  if (night(w)) {
    for (let i = 0; i < 3 + K.sz * 2; i++) {
      const [x, y] = T.P([K.gate.x + (w.R() < 0.5 ? -1 : 1) * (K.viaHalf + 0.5 * C), w.rnd(2, K.yR / C - 2) * C]);
      placeNear(w, 'torch', x, y, 0, 0.6 * C, { s: 0.85, fn: {} });
    }
  }
}

// --- Belagerungslager -----------------------------------------------------------------------------------------------------
export const SIEGE_CAMP = {
  dims: { S: [[32, 24], [30, 25]], M: [[40, 32], [42, 30]], L: [[50, 40], [52, 38]] },
  // Niemandsland und Gassen sind offen
  open: [0.3, 0.82],
  nature: { mesas: false, meadow: 0.3, cliffRocks: 0, rocks: 0.5, deadfall: 0.5, belt: 0.5, openCover: false },
  layout(w) {
    const sz = SZ[w.p.size] ?? 1;
    const S = { sz };
    // Barrikade (Glanzstück) nur, wo man um sie herumkommt
    w.barricadeCheck = true;
    w.sc = S;
    const T = frame(w, w.R() < 0.5, w.R() < 0.3);
    S.T = T;
    // in fester Lage: belagerte Mauer oben (S: knapp jenseits des Rands), Front darunter
    S.wallY = sz === 0 ? -1.5 * C : w.rnd(2.6, 3) * C;
    S.frontY = sz === 0 ? 5 * C : S.wallY + (sz === 1 ? 10.5 : 12) * C;
    const wob = (k) => w.rnd(-0.35, 0.35) * C * k;
    S.front = [];
    for (let x = -2 * C; x <= w.W + 2 * C; x += 3 * C) S.front.push([x, S.frontY + wob(1)]);
    const trenches = [{ pts: S.front.map(T.P), half: 0.75 * C }];
    // L: Umwallung gegen Entsatz am hinteren Rand
    if (sz === 2) {
      S.rearY = w.H - 2.6 * C;
      S.rear = [];
      for (let x = -2 * C; x <= w.W + 2 * C; x += 3 * C) S.rear.push([x, S.rearY + wob(1)]);
      trenches.push({ pts: S.rear.map(T.P), half: 0.7 * C });
    }
    // Wasser: Stadtgraben vor der Mauer (M/L, oft) – liegt eine Stufe tiefer, sonst deckte ihn die Grundstufe zu
    if (sz > 0 && w.R() < 0.65) {
      S.moatY = S.wallY + 2.1 * C;
      const moat = [];
      for (let x = -2 * C; x <= w.W + 2 * C; x += 2.5 * C) moat.push([x, S.moatY + wob(0.4)]);
      S.moat = moat;
      w.water.push({ pts: moat.map(T.P), r: 0.55 * C });
      trenches.push({ pts: moat.map(T.P), half: 0.95 * C });
    }
    baseWithTrenches(w, trenches);
    // Feldherrnhügel (Stufe 2) im mittleren Teil
    S.hill = [w.W * w.rnd(0.28, 0.72), lerp(S.frontY, w.H, sz === 0 ? 0.62 : 0.55)];
    const [hx, hy] = T.P(S.hill);
    knoll(w, hx, hy, (sz === 0 ? 2.4 : 3) * C, 2, 5);
    // Lager (hinter der Front): Sperrfläche; Niemandsland bleibt offen
    const camp = [[-4 * C, S.frontY + 1.2 * C], [w.W + 4 * C, S.frontY + 1.2 * C], [w.W + 4 * C, w.H + 4 * C], [-4 * C, w.H + 4 * C]];
    zonePoly(w, camp.map(T.P), 'camp', 0);
    const front = [[-4 * C, S.wallY], [w.W + 4 * C, S.wallY], [w.W + 4 * C, S.frontY + 1.2 * C], [-4 * C, S.frontY + 1.2 * C]];
    zonePoly(w, front.map(T.P), 'front', 0);
    // gerodet: kaum Wald, nur an den Seiten hinten
    w.forestBase = (x, y) => {
      const [lx, ly] = T.P([x, y]);
      return ly > S.frontY + 3 * C ? smoothstep(2.5 * C, 0.5 * C, Math.min(lx, w.W - lx)) * 1.1 - 0.3 : -1;
    };
    w.forestShare = 0.06;
  },
  ways(w) {
    const S = w.sc;
    const T = S.T;
    // Straße vom hinteren Rand durchs Lager zur Front (Mittelgasse), Querweg hinter den Batterien
    // die Straße läuft am Feldherrnhügel vorbei (Zelt samt Rand bleibt frei)
    let x0 = w.W * w.rnd(0.35, 0.65);
    const away = 5.6 * C;
    if (Math.abs(x0 - S.hill[0]) < away) {
      const l = S.hill[0] - away;
      const r = S.hill[0] + away;
      x0 = l > 3 * C && (r > w.W - 3 * C || w.R() < 0.5) ? l : r;
    }
    S.roadX = x0;
    const jig = () => w.rnd(-1, 1) * C * (Math.abs(x0 - S.hill[0]) < away + 2 * C ? 0.3 : 1.5);
    const road = [[x0 + jig(), w.H + 2 * C], [x0, lerp(S.frontY, w.H, 0.6)], [x0 + jig(), S.frontY + 3 * C]].map(T.P);
    w.paths.push({ pts: road, r: 46 });
    w.routes.push({ pts: road, r: 46, kind: 'road', ends: [road[0], road[road.length - 1]] });
    S.crossY = S.frontY + (S.sz === 0 ? 4.5 : 5.6) * C;
    const cross = [[-2 * C, S.crossY + w.rnd(-0.4, 0.4) * C], [w.W * 0.5, S.crossY], [w.W + 2 * C, S.crossY + w.rnd(-0.4, 0.4) * C]].map(T.P);
    w.paths.push({ pts: cross, r: 34 });
    w.routes.push({ pts: cross, r: 34, kind: 'path', ends: [cross[0], cross[2]] });
    // Ausfallgassen durch die Front (zwei Lücken im Pfahlfeld): Pfad über den Graben (Rampe)
    S.sally = [w.W * w.rnd(0.18, 0.32), w.W * w.rnd(0.68, 0.82)];
    for (const sx of S.sally) pathLine(w, [[sx, S.frontY + 2 * C], [sx + w.rnd(-0.5, 0.5) * C, S.frontY - 2.4 * C]].map(T.P), 34);
    // Weg auf den Feldherrnhügel
    const [hx, hy] = S.hill;
    pathLine(w, [[hx + 3.2 * C, hy + 2.4 * C], [hx + 1.4 * C, hy + 0.8 * C], [hx, hy]].map(T.P), 30);
    if (S.sz === 2) for (const rx of [w.W * 0.3, w.W * 0.7]) pathLine(w, [[rx, S.rearY - 2 * C], [rx, w.H + C]].map(T.P), 30);
    w.way = null;
  },
  props(w) {
    const S = w.sc;
    const T = S.T;
    const sp = new Set(w.p.set_pieces || []);
    if (S.sz > 0) townWall(w, S);
    // Front: Pfahlreihe vor dem Graben (Lücken an den Ausfallgassen), Batterien dahinter
    const runs = [];
    let cur = [];
    for (let x = -1 * C; x <= w.W + C; x += 0.5 * C) {
      if (S.sally.some((sx) => Math.abs(x - sx) < 1.7 * C)) {
        if (cur.length > 1) runs.push(cur);
        cur = [];
        continue;
      }
      cur.push([x, S.frontY]);
    }
    if (cur.length > 1) runs.push(cur);
    for (const run of runs) stakeField(w, T, run, 1.6 * C, 1);
    batteries(w, S, sp.has('siege_engines') || S.sz > 0);
    // Mitte: Haufen von Zelten um Pavillons, Feldherrnzelt auf dem Hügel
    commandHill(w, S);
    siegeHorses(w, S, sp);
    contingents(w, S);
    // hinten: Pferde, Wagenpark, Schmiede, Marketender, Latrinen
    rear(w, S, sp);
    siegeLatrine(w, S);
    if (S.sz === 2) stakeField(w, T, S.rear, 1.5 * C, -1);
    if (sp.has('wagon_fort')) wagonFort(w, { T }, [w.W * (S.roadX / w.W < 0.5 ? 0.75 : 0.25), lerp(S.crossY, w.H, 0.55)]);
    supplies(w, S);
    noMansLand(w, S);
  },
  coverFill: (w, x, y) => supplyHeap(w, x, y),
  finish(w) {
    const S = w.sc;
    if (!dusk(w)) return;
    const T = S.T;
    for (const x of S.sally) {
      const [px, py] = T.P([x + 1.4 * C, S.frontY + 1.8 * C]);
      w.put('torch', px, py, { s: 0.9, fn: {}, foot: [[px, py, 4]] });
    }
  },
};

/** Belagerte Mauer: Burgmauer mit Türmen an den Knicken und einem Tor, dahinter Dächer der Stadt. */
function townWall(w, S) {
  const T = S.T;
  const pts = [];
  const step = w.rnd(11, 13) * C;
  for (let x = -1.5 * C; x <= w.W + step; x += step) pts.push([Math.min(x, w.W + 1.5 * C), S.wallY + w.rnd(-0.3, 0.3) * C]);
  for (let i = 1; i < pts.length; i++) w.wall(...T.P(pts[i - 1]), ...T.P(pts[i]), 'rampart');
  // Tor im mittleren Abschnitt
  const i = Math.max(1, Math.floor(pts.length / 2));
  const a = pts[i - 1];
  const b = pts[i];
  const g = [lerp(a[0], b[0], 0.5), lerp(a[1], b[1], 0.5)];
  const gp = T.P(g);
  w.opening('gate', gp[0], gp[1], T.A(Math.atan2(b[1] - a[1], b[0] - a[0])), 140);
  S.gate = g;
  // Brücke über den Graben vor dem Tor
  if (S.moat) {
    const [bx, by] = T.P([g[0], S.moatY]);
    w.put(w.any('stoneBridge', 'bridge'), bx, by, { rot: T.D(0), s: 0.55, foot: [[bx, by, 10]], fn: F.walk() });
    w.walkLinks.push([...T.P([g[0], S.moatY - 0.9 * C]), ...T.P([g[0], S.moatY + 0.9 * C]), 40]);
  }
  // Dächer der Stadt hinter der Mauer (über den Rand hinaus)
  if (w.has('roofBlock')) {
    // Dächer hängen über den Kartenrand hinaus (Mitte auf dem Rand, drei Felder tief)
    for (let x = w.rnd(0, 2) * C; x < w.W; x += w.rnd(5, 7) * C) {
      const v = 1 + w.int(3) + 36 * w.int(4);
      const [px, py] = T.P([x + 2 * C, 0]);
      w.put('roofBlock', px, py, { v, rot: T.D(0), foot: [[px, py, 10]], fn: {} });
    }
  }
}

/** Batterien: Tribok und Ballisten hinter Setzschilden, Steinkugeln daneben – mit Abstand zur Mauer. */
function batteries(w, S, many) {
  const T = S.T;
  const by = S.frontY + 2.6 * C;
  const xs = S.sz === 0 ? [w.W * w.rnd(0.35, 0.65)] : [w.W * w.rnd(0.22, 0.35), w.W * w.rnd(0.62, 0.78)];
  S.engines = [];
  xs.forEach((x, k) => {
    // Tribok (lang, Wurfarm zur Mauer) auf größeren Karten, sonst Balliste
    const heavy = (many && k === 0 && S.sz > 0) || (S.sz === 2 && k === 1);
    if (heavy && w.has('trebuchet')) {
      const [px, py] = T.P([x, by + 3.4 * C]);
      if (place(w, 'trebuchet', px, py, T.D(0), { s: S.sz === 2 ? 0.85 : 0.75, tight: 0.7, allow: ['camp'], v: w.int(2), fn: { block: 1, cover: true } })) {
        S.engines.push([x, by + 3.4 * C]);
        for (const sg of [-1, 1]) {
          const [ax, ay] = T.P([x + sg * 2.4 * C, by + 4.2 * C]);
          placeNear(w, w.any('ammoPile', 'rubble'), ax, ay, w.int(360), 0.5 * C, { s: 0.95 });
        }
      }
    } else {
      for (const sg of [-1, 1]) {
        const [px, py] = T.P([x + sg * 1.6 * C, by + 0.6 * C]);
        if (place(w, 'ballista', px, py, T.D(0), { s: 0.9, allow: ['camp'] })) S.engines.push([x + sg * 1.6 * C, by + 0.6 * C]);
      }
      const [ax, ay] = T.P([x, by + 1.9 * C]);
      placeNear(w, w.any('ammoPile', 'crate'), ax, ay, w.int(360), 0.6 * C, { s: 0.9 });
    }
    // Setzschilde vor der Batterie (zur Mauer hin)
    for (let i = -2; i <= 2; i++) {
      const [mx, my] = T.P([x + i * 1.2 * C, by - 0.75 * C + Math.abs(i) * 0.15 * C]);
      place(w, w.any('mantlet', 'barricade'), mx, my, T.D(0), { s: 0.95, allow: ['camp'], fn: { block: 1, cover: true } });
    }
  });
}

/** Feldherrnzelt auf dem Hügel, Feldzeichen und Banner, Wachen. */
function commandHill(w, S) {
  const T = S.T;
  const [hx, hy] = S.hill;
  const ct = w.any('commandTent', 'pavilion', 'tentRound');
  const [px, py] = T.P([hx, hy - 0.3 * C]);
  w.put(ct, px, py, { rot: T.D(180), s: ct === 'commandTent' ? 0.85 : 1.2, fn: { block: 1, cover: true }, foot: [[px, py, 1.6 * C]] });
  w.reserve.push({ x: px, y: py, r: 2.4 * C, tag: 'principia' });
  const [sx, sy] = T.P([hx + 0.2 * C, hy + 1.9 * C]);
  w.put(w.any('standards', 'banner'), sx, sy, { rot: T.D(180), fn: { block: 1, cover: true }, foot: [[sx, sy, 0.45 * C]] });
  for (const sg of [-1, 1]) {
    const [bx, by] = T.P([hx + sg * 2.4 * C, hy + 1.2 * C]);
    w.put('banner', bx, by, { rot: T.D(90), v: w.int(4), fn: {}, foot: [[bx, by, 10]] });
  }
  w.notes.objective = [px, py];
}

/** Haufen: Pavillon des Herrn mit Banner, darum 4–8 Zelte an einem kleinen Platz mit Kochfeuer. */
function contingents(w, S) {
  const T = S.T;
  const n = [3, 4, 6][S.sz];
  const y0 = S.crossY + 1.8 * C;
  const y1 = w.H - (S.sz === 2 ? 6.4 : 4.2) * C;
  const pals = [w.any('pavilion', 'tentRound'), w.any('tentRound', 'tent')];
  const tents = [w.any('tentSquare', 'tent'), 'tent', w.any('tentRound', 'tent')];
  S.clusters = [];
  for (let k = 0, tries = 0; k < n && tries < 120; tries++) {
    const x = w.rnd(3.4, w.W / C - 3.4) * C;
    const y = w.rnd(y0 / C + 2.4, y1 / C - 2.4) * C;
    if (Math.abs(x - S.roadX) < 3.6 * C) continue;
    if (Math.hypot(x - S.hill[0], y - S.hill[1]) < 5.6 * C) continue;
    if (S.clusters.some(([cx, cy]) => Math.hypot(cx - x, cy - y) < 6.4 * C)) continue;
    const [px, py] = T.P([x, y]);
    const lord = place(w, pals[0], px, py, T.D(180 + w.rnd(-15, 15)), { s: pals[0] === 'pavilion' ? 1 : 1.15, v: k, fn: { block: 1, cover: true } });
    if (!lord) continue;
    S.clusters.push([x, y]);
    k++;
    const [bx, by] = T.P([x + 1.6 * C, y + 1.7 * C]);
    w.put('banner', bx, by, { rot: T.D(90), v: k % 4, fn: {}, foot: [[bx, by, 10]] });
    // Zelte im Bogen um den Platz vor dem Pavillon, Eingang zum Feuer
    const fx = x + w.rnd(-0.4, 0.4) * C;
    const fy = y + 3 * C;
    const [fpx, fpy] = T.P([fx, fy]);
    place(w, 'cookfire', fpx, fpy, 0, { s: 0.85, fn: { block: 1 } });
    const m = 4 + w.int(4);
    for (let i = 0; i < m; i++) {
      const a = -0.35 + (i / Math.max(1, m - 1)) * (Math.PI + 0.7) + w.rnd(-0.1, 0.1);
      const d = w.rnd(2.5, 2.9) * C;
      const tx = fx + Math.cos(a) * d * 1.15;
      const ty = fy + Math.sin(a) * d;
      const [qx, qy] = T.P([tx, ty]);
      const t = tents[w.int(tents.length)];
      // Eingang (Bildunterseite) zum Feuer
      place(w, t, qx, qy, T.D(deg(a) - 90), { s: t === 'tentSquare' ? 0.95 : 0.78, tight: 0.78, fn: { block: 1, cover: true } });
    }
    // Vorräte und Waffen am Rand des Haufens
    for (let i = 0; i < 2; i++) {
      const [gx, gy] = T.P([x + w.rnd(-3, 3) * C, y + w.rnd(-1.5, -0.5) * C]);
      placeNear(w, w.pick(['crate', 'barrel', 'sack', 'weaponRack', 'crateStack']), gx, gy, w.int(360), 0.6 * C, { s: 0.9 });
    }
  }
}

/** Hinten: Pferdereihen, Wagenpark, Schmiede, Marketenderstände, Latrinen am Rand. */
function rear(w, S, sp) {
  const T = S.T;
  const yR = w.H - (S.sz === 2 ? 4.6 : 2.4) * C;
  const left = S.roadX > w.W / 2;
  // Wagenpark an der Straße
  for (let i = 0; i < 3 + S.sz * 2; i++) {
    const x = S.roadX + (left ? -1 : 1) * (2.4 + (i % 4) * 1.9) * C;
    const y = yR - Math.floor(i / 4) * 3.4 * C - w.rnd(0, 0.4) * C;
    const [px, py] = T.P([x, y]);
    placeNear(w, w.R() < 0.6 ? 'wagon' : 'cart', px, py, () => T.D(w.rnd(-10, 10)), 0.9 * C, { s: 0.92, tight: 0.7 }, 8);
  }
  // Schmiede und Marketender auf der anderen Straßenseite
  const sx = S.roadX + (left ? 1 : -1) * 3.2 * C;
  const [fx, fy] = T.P([sx, yR - 0.8 * C]);
  if (placeNear(w, w.any('smithyForge', 'forge'), fx, fy, T.D(0), 0.8 * C, { s: 0.85 })) {
    const [ax, ay] = T.P([sx + (left ? 1.8 : -1.8) * C, yR - 0.6 * C]);
    placeNear(w, 'anvil', ax, ay, w.int(360), 0.5 * C, { s: 0.9 });
    const [cx, cy] = T.P([sx, yR - 2.3 * C]);
    placeNear(w, w.any('coalPile', 'sack'), cx, cy, w.int(360), 0.5 * C, { s: 0.9 });
  }
  for (let i = 0; i < 1 + S.sz; i++) {
    const [px, py] = T.P([sx + (left ? 1 : -1) * (4.5 + i * 3) * C, yR - 0.9 * C]);
    placeNear(w, w.any('stall', 'tent'), px, py, T.D(180), 0.8 * C, { s: 0.85 });
  }
}

/** Latrinen ganz hinten am Rand, weg von den Zelten. */
function siegeLatrine(w, S) {
  const T = S.T;
  const left = S.roadX > w.W / 2;
  const [lx, ly] = T.P([left ? 2.4 * C : w.W - 2.4 * C, w.H - 1.3 * C]);
  placeNear(w, w.any('latrine', 'privy'), lx, ly, T.D(90), 1.2 * C, { s: 1 });
}

/** Pferdereihen (Glanzstück oder M/L) an einer Seite hinten – vor den Zelthaufen gesetzt, damit sie Platz finden. */
function siegeHorses(w, S, sp) {
  const T = S.T;
  const yR = w.H - (S.sz === 2 ? 4.6 : 2.4) * C;
  const left = S.roadX > w.W / 2;
  if ((sp.has('horse_lines') || S.sz > 0) && w.has('picketLine')) {
    // erst am Rand gegenüber der Straße, dann am anderen Rand, dann etwas weiter innen
    const xs = left ? [w.W - 3 * C, 3 * C, w.W - 5.5 * C, 5.5 * C] : [3 * C, w.W - 3 * C, 5.5 * C, w.W - 5.5 * C];
    const spots = [];
    for (const x of xs) for (let y = S.crossY + 3 * C; y < yR - 2 * C; y += 2.2 * C) spots.push([x, y]);
    for (const [x, y] of spots) {
      const [px, py] = T.P([x, y]);
      if (!w.clear(px, py, 1.5 * C, 0.8) || w.reserved(px, py, C, ['camp']) || w.wayD(px, py) < 1.4 * C || !w.flat(px, py, 1.4 * C)) continue;
      w.put('picketLine', px, py, { rot: T.D(0) + 90, foot: [[px, py, 10]], fn: F.decor() });
      for (let i = -1; i <= 1; i++) {
        for (const sg of [-1, 1]) {
          const [hx, hy] = T.P([x + sg * 0.95 * C, y + i * 1.05 * C]);
          w.put(w.any('horse', 'hay'), hx, hy, { rot: T.D(sg < 0 ? 90 : 270) + w.rnd(-10, 10), v: w.int(1000), fn: { block: 1, cover: true }, tight: 0.7, foot: [[hx, hy, 0.5 * C]] });
        }
      }
      break;
    }
  }
}

/** Vorratsplätze zwischen den Haufen: Kistenstapel, Fässer, Säcke, Brennholz, Heu. */
function supplies(w, S) {
  const T = S.T;
  const kinds = ['crateStack', 'barrelRack', 'crate', 'barrel', 'sack', w.any('logPile', 'logs'), 'hay', 'crate'];
  for (let k = 0, made = 0; k < 40 && made < 3 + S.sz * 2; k++) {
    const x = w.rnd(2, w.W / C - 2) * C;
    const y = w.rnd(S.crossY / C + 1.5, w.H / C - 2.5) * C;
    const [px, py] = T.P([x, y]);
    if (!w.ok(px, py, 1.1 * C, { allow: ['camp'], k: 1 })) continue;
    made++;
    for (let i = 0; i < 4 + w.int(3); i++) placeNear(w, kinds[w.int(kinds.length)], px + w.rnd(-0.9, 0.9) * C, py + w.rnd(-0.7, 0.7) * C, w.int(4) * 90 + w.rnd(-12, 12), 0.4 * C, { s: w.rnd(0.85, 1) }, 4);
  }
}

/** Niemandsland: Pfeile, Trümmer, ein verbrannter Wagen, Stümpfe gefällter Bäume, eine Leiter vor der Mauer. */
function noMansLand(w, S) {
  const T = S.T;
  const top = S.moatY != null ? S.moatY + 1.4 * C : S.wallY + 1.6 * C;
  const bottom = S.frontY - 2.2 * C;
  if (bottom - top < 2 * C) return;
  // verbrannte und zerwühlte Flecken (Feuer, Einschläge)
  for (let i = 0; i < 3 + S.sz * 2; i++) {
    const [x, y] = T.P([w.rnd(1, w.W / C - 1) * C, w.rnd(top / C + 0.5, bottom / C) * C]);
    patch(w, w.R() < 0.6 ? 'ash' : 'mud', x, y, w.rnd(1.2, 2.2) * C, 3);
  }
  for (let i = 0; i < 6 + S.sz * 4; i++) {
    const [x, y] = T.P([w.rnd(1, w.W / C - 1) * C, w.rnd(top / C, bottom / C) * C]);
    const q = w.R();
    if (q < 0.3) stumpAt(w, x, y, w.rnd(0.9, 1.25));
    else if (q < 0.5) decorAt(w, w.any('arrows', 'pebbles'), x, y, 1, { onWay: true });
    else if (q < 0.7) {
      if (w.ok(x, y, 40, { allow: ['front'] })) w.put('rubble', x, y, { s: w.rnd(0.6, 0.9), rot: w.int(360), fn: F.diff() });
    } else if (q < 0.8) {
      if (w.ok(x, y, 30, { allow: ['front'] })) w.put('bones', x, y, { s: 0.8, rot: w.int(360), fn: {} });
    }
    else rockCluster(w, x, y, 0.7, { allow: ['front'] });
  }
  if (w.R() < 0.7) {
    const [x, y] = T.P([w.W * w.rnd(0.2, 0.8), lerp(top, bottom, 0.5)]);
    placeNear(w, w.any('wagonWreck', 'cart'), x, y, w.int(360), C, { s: 0.85, allow: ['front'], tight: 0.7 });
  }
  if (S.sz > 0 && w.has('ladder')) {
    const [x, y] = T.P([w.W * w.rnd(0.2, 0.8), top + 0.6 * C]);
    placeNear(w, 'ladder', x, y, T.D(0), 0.6 * C, { s: 1.4, allow: ['front'], fn: {} });
  }
  // Mantelschilde vorgeschoben (Deckung für Angreifer im Vorfeld)
  for (let i = 0; i < 2 + S.sz; i++) {
    const [x, y] = T.P([w.W * w.rnd(0.15, 0.85), lerp(top, bottom, w.rnd(0.45, 0.9))]);
    placeNear(w, w.any('mantlet', 'barricade'), x, y, T.D(0), 0.8 * C, { s: 0.95, allow: ['front'] });
  }
}

