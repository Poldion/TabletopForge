// Kartenbauer, Generator „town“: Begehbarkeit des Erdgeschosses in ganzen Feldern und Nachbesserung. Gegangen wird
// von Feldmitte zu Feldmitte (wie im Spiel): ein Schritt ist gesperrt, wenn er eine Wand kreuzt (auch schräge Hofmauern,
// außer in einer Tür) oder den Rand eines Dachs (Häuser sind im Spiel Wände); ein Feld ist gesperrt, wenn seine Mitte
// unter einem Dach liegt, ein fester Gegenstand darauf steht oder es Wasser ist. Nachbessern: jede Tür, jeder
// Straßenausgang und jeder Hof muss zu Fuß erreichbar sein; verstellende Kleinigkeiten fallen weg, abgeschnittene
// Höfe bekommen eine Pforte. Dazu die Zählung der Wege zwischen den Ausgängen (mehrere deutlich verschiedene Wege).
import { C, K_WATER, K_YARD, K_STREET, K_VOID, S_SPARE, isPublic, at, inGrid } from './town-grid.js';
import { walkGrid, reach, routeTo, obbHit, cornersOf, WALL_HUNG } from './building-core.js';
import { wallPieces } from '../mb-geom.js';
import { segX, distPtSeg } from './town-geom.js';
import { doorOnWall } from './town-build.js';
import { townRoofDims } from './town-dims.js';

const onGrid = (v) => Math.abs(v / C - Math.round(v / C)) < 0.02;
/** Öffnung auf einer Feldgrenze (waagrecht oder senkrecht). */
const gridOpening = (q) => (!q.a && onGrid(q.y)) || (Math.abs((q.a || 0) - 1.571) < 0.002 && onGrid(q.x));

/** Umriss (px) eines Dachs als Vieleck in voller Zeichengröße (so sperrt es im Spiel). */
export function roofPoly(o) {
  const [w, h] = townRoofDims(o.v);
  return cornersOf({ x: o.x, y: o.y, hw: (w * (o.s || 1)) / 2, hh: (h * (o.s || 1)) / 2, rot: o.rot || 0 });
}
const inPoly = (poly, x, y) => {
  let sign = 0;
  for (let k = 0; k < poly.length; k++) {
    const [ax, ay] = poly[k];
    const [bx, by] = poly[(k + 1) % poly.length];
    const cr = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    const sg = cr > 0 ? 1 : -1;
    if (!sign) sign = sg;
    else if (sg !== sign) return false;
  }
  return true;
};

/** Länge des Stücks der Strecke a–b, das im konvexen Vieleck liegt. */
function clipLen(poly, ax, ay, bx, by) {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dy = by - ay;
  // Umlaufsinn des Vielecks
  let area = 0;
  for (let k = 0; k < poly.length; k++) {
    const [px, py] = poly[k];
    const [qx, qy] = poly[(k + 1) % poly.length];
    area += px * qy - qx * py;
  }
  const sg = area > 0 ? 1 : -1;
  for (let k = 0; k < poly.length; k++) {
    const [px, py] = poly[k];
    const [qx, qy] = poly[(k + 1) % poly.length];
    // Innenseite: sg * cross(q - p, x - p) >= 0
    const ex = qx - px;
    const ey = qy - py;
    const num = sg * (ex * (ay - py) - ey * (ax - px));
    const den = sg * (ex * dy - ey * dx);
    if (Math.abs(den) < 1e-12) {
      if (num < 0) return 0;
      continue;
    }
    const t = -num / den;
    if (den > 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 >= t1) return 0;
  }
  return (t1 - t0) * Math.hypot(dx, dy);
}

/**
 * Die beiden Felder einer Tür, eines Tors oder einer Lücke, auch auf einer schrägen Mauer: die Felder, deren Mitten
 * der Schritt durch die Öffnung verbindet (bei einem Tor die Hälfte am Mittelpunkt).
 */
export function openingCells(q) {
  const a = q.a || 0;
  const x = q.x / C;
  const y = q.y / C;
  if (Math.abs(Math.sin(a)) > Math.abs(Math.cos(a))) {
    const j = Math.floor(y);
    const i = Math.floor(x - 0.5);
    return [[i, j], [i + 1, j]];
  }
  const i = Math.floor(x);
  const j = Math.floor(y - 0.5);
  return [[i, j], [i, j + 1]];
}

/**
 * Laufraster des Erdgeschosses. opt.ignore(f): feste Gegenstände, die nicht zählen. Liefert { cols, rows, open(i, j),
 * pass(i, j, di, dj), wallAt(i, j, di, dj) (Mauer, die den Schritt sperrt), clear(i, j) (Feld freigeben), unblock(…) }.
 */
export function groundGrid(G, opt = {}) {
  const fl = G.ground;
  const { cols, rows } = G;
  const isRoof = (f) => f.obj?.t === 'townRoof';
  // Raumgrenzen (begehbare Häuser) prüft das Raster des Generators „building“, alle Mauern und Trennwände der Schnitt
  // der Schritte (auch eine Wand, die nur ein Stück in ein Feld hineinragt, sperrt nur, was sie wirklich kreuzt)
  const base = walkGrid(
    { ...fl, walls: [], openings: fl.openings.filter(gridOpening) },
    cols,
    rows,
    { outside: true, ignore: (f) => isRoof(f) || f.placeOnly || WALL_HUNG.has(f.obj?.t) || (opt.ignore ? opt.ignore(f) : false) },
  );
  const n = cols * rows;
  const blocked = new Uint8Array(n);
  // Wasser (Brücken, Stege und Kai sind offene Räume darüber)
  const deck = (i, j) => fl.rooms.some((r) => r.open && i * C + C / 2 > r.x && i * C + C / 2 < r.x + r.w && j * C + C / 2 > r.y && j * C + C / 2 < r.y + r.h);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (at(G.grid, i, j) === K_WATER && !deck(i, j)) blocked[j * cols + i] = 1;
  // gesperrte Schritte: nach rechts (R) und nach unten (D)
  const blkR = new Uint8Array(n);
  const blkD = new Uint8Array(n);
  const wallR = new Map();
  const wallD = new Map();
  const mark = (x1, y1, x2, y2, wall) => {
    const i0 = Math.max(0, Math.floor(Math.min(x1, x2) - 1));
    const i1 = Math.min(cols - 1, Math.ceil(Math.max(x1, x2)));
    const j0 = Math.max(0, Math.floor(Math.min(y1, y2) - 1));
    const j1 = Math.min(rows - 1, Math.ceil(Math.max(y1, y2)));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const k = j * cols + i;
        if (i + 1 < cols && segX(i + 0.5, j + 0.5, i + 1.5, j + 0.5, x1, y1, x2, y2)) {
          blkR[k] = 1;
          if (wall) wallR.set(k, wall);
        }
        if (j + 1 < rows && segX(i + 0.5, j + 0.5, i + 0.5, j + 1.5, x1, y1, x2, y2)) {
          blkD[k] = 1;
          if (wall) wallD.set(k, wall);
        }
      }
    }
  };
  // Mauern und Trennwände, ohne ihre Türen und Tore
  const doors = fl.openings.filter((q) => q.k !== 'window');
  for (const w of fl.walls) for (const p of wallPieces(w, doors)) mark(p.x1 / C, p.y1 / C, p.x2 / C, p.y2 / C, w);
  // Dächer: Mitte darunter gesperrt; ein Schritt ist gesperrt, wenn mehr als ein Fünftel davon unter dem Dach liegt
  // (eine Dachecke, die den Weg nur streift, lässt einen vorbei)
  for (const f of fl.fp) {
    if (!isRoof(f) || (opt.ignore && opt.ignore(f))) continue;
    const poly = roofPoly(f.obj).map(([x, y]) => [x / C, y / C]);
    const xs = poly.map((p) => p[0]);
    const ys = poly.map((p) => p[1]);
    const i0 = Math.max(0, Math.floor(Math.min(...xs) - 1));
    const i1 = Math.min(cols - 1, Math.floor(Math.max(...xs)));
    const j0 = Math.max(0, Math.floor(Math.min(...ys) - 1));
    const j1 = Math.min(rows - 1, Math.floor(Math.max(...ys)));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const k = j * cols + i;
        if (inPoly(poly, i + 0.5, j + 0.5)) blocked[k] = 1;
        if (i + 1 < cols && clipLen(poly, i + 0.5, j + 0.5, i + 1.5, j + 0.5) > 0.2) blkR[k] = 1;
        if (j + 1 < rows && clipLen(poly, i + 0.5, j + 0.5, i + 0.5, j + 1.5) > 0.2) blkD[k] = 1;
      }
    }
  }
  const open = (i, j) => i >= 0 && j >= 0 && i < cols && j < rows && !blocked[j * cols + i] && base.open(i, j);
  const edge = (i, j, di, dj) => (di > 0 ? [blkR, wallR, j * cols + i] : di < 0 ? [blkR, wallR, j * cols + i - 1] : dj > 0 ? [blkD, wallD, j * cols + i] : [blkD, wallD, (j - 1) * cols + i]);
  const pass = (i, j, di, dj) => {
    const [arr, , k] = edge(i, j, di, dj);
    return !arr[k] && base.pass(i, j, di, dj);
  };
  const wallAt = (i, j, di, dj) => {
    const [, m, k] = edge(i, j, di, dj);
    return m.get(k) || null;
  };
  const unblock = (i, j, di, dj) => {
    const [arr, , k] = edge(i, j, di, dj);
    arr[k] = 0;
  };
  const clear = (i, j) => {
    if (inGrid(G.grid, i, j)) base.blockedCell[j * cols + i] = 0;
  };
  return { cols, rows, open, pass, wallAt, unblock, clear, owner: base.owner };
}

/** Ausgänge: je Straße, Platz, Kai oder Anger, die den Kartenrand erreichen, das mittlere Randfeld. */
export function exits(G) {
  const out = [];
  const { cols, rows } = G;
  const g = G.grid;
  // übriges Bauland zählt nicht (eine Ecke davon am Rand ist kein Weg aus der Karte)
  const isP = ([i, j]) => isPublic(at(g, i, j)) && !(at(g, i, j) === K_STREET && g.cls[j * cols + i] === S_SPARE);
  const sides = [
    Array.from({ length: cols }, (_, i) => [i, 0]),
    Array.from({ length: cols }, (_, i) => [i, rows - 1]),
    Array.from({ length: rows }, (_, j) => [0, j]),
    Array.from({ length: rows }, (_, j) => [cols - 1, j]),
  ];
  for (const side of sides) {
    let run = [];
    for (const c of [...side, null]) {
      if (c && isP(c)) {
        run.push(c);
        continue;
      }
      if (run.length >= 1) out.push(run[Math.floor(run.length / 2)]);
      run = [];
    }
  }
  return out;
}

/** Je Hof und je abgeschnittenem Stück davon (mindestens drei offene Felder) ein Feld. */
function yardSeeds(G, g, seen) {
  const out = [];
  const done = new Set();
  for (let j = 0; j < G.rows; j++) {
    for (let i = 0; i < G.cols; i++) {
      const key = `${i},${j}`;
      if (done.has(key) || seen.has(key) || at(G.grid, i, j) !== K_YARD || !g.open(i, j)) continue;
      const part = reach(g, i, j);
      let n = 0;
      for (const k of part) {
        done.add(k);
        const [a, b] = k.split(',').map(Number);
        if (at(G.grid, a, b) === K_YARD) n++;
      }
      if (n >= 3) out.push([i, j]);
    }
  }
  return out;
}

/**
 * Nachbessern: jede Tür (außer geheimen), jeder Ausgang und jeder Hof erreichbar. Was nicht erreicht wird, bekommt einen
 * Weg, auf dem lose Gegenstände (nicht Dächer, Brunnen, Kran, Leitern …) wegfallen, oder eine Pforte in der Mauer zum
 * erreichten Gebiet.
 */
export function repair(G) {
  const fl = G.ground;
  const K = G.K;
  G.given = G.given || new Set();
  for (let pass = 0; pass < 4; pass++) {
    const g = groundGrid(G);
    const ex = exits(G).filter(([i, j]) => g.open(i, j));
    if (!ex.length) return;
    let seen = reach(g, ...ex[0]);
    const targets = [...ex];
    for (const q of fl.openings) if (q.k !== 'window' && q.k !== 'secret') for (const c of openingCells(q)) if (inGrid(G.grid, ...c)) targets.push(c);
    // vor jeder Haustür (Dachhäuser): das Feld davor
    for (const h of G.houses) {
      if (!h.door || h.gone || !fl.objects.includes(h.door)) continue;
      const [x, y] = h.fr.at(h.doorU, -50 / C);
      if (inGrid(G.grid, Math.floor(x), Math.floor(y))) targets.push([Math.floor(x), Math.floor(y)]);
    }
    targets.push(...yardSeeds(G, g, seen));
    let todo = 0;
    // Weg suchen: lose Gegenstände teuer, aber erlaubt (Mauern und Dächer wie im echten Raster)
    const loose = groundGrid(G, { ignore: (f) => !f.anchor && f.obj?.t !== 'townRoof' });
    for (const miss of targets) {
      const key = `${miss[0]},${miss[1]}`;
      if (!g.open(...miss) || seen.has(key) || G.given.has(key)) continue;
      todo++;
      let fixed = 0;
      const cost = (i, j) => (g.open(i, j) ? 1 : loose.open(i, j) ? 25 : Infinity);
      const path = routeTo(loose, miss, seen, cost, 0);
      if (path) {
        for (const [i, j] of path) {
          if (g.open(i, j)) continue;
          const cell = { x: i * C + C / 2, y: j * C + C / 2, hw: C / 2 - 8, hh: C / 2 - 8, rot: 0 };
          for (const f of fl.fp.slice()) {
            if (f.solid && !f.anchor && f.obj?.t !== 'townRoof' && fl.objects.includes(f.obj) && obbHit(f, cell)) fixed += K.remove(fl, f.obj);
          }
          g.clear(i, j);
        }
        // ein Schritt des Wegs könnte noch an einer Mauer hängen (der lose Weg kennt dieselben Mauern): dann Pforte
      }
      if (!fixed || !reach(g, ...miss).has(`${ex[0][0]},${ex[0][1]}`)) fixed = yardDoor(G, g, seen, miss) || fixed;
      const now = reach(g, ...miss);
      if (now.has(`${ex[0][0]},${ex[0][1]}`)) seen = new Set([...seen, ...now]);
      else G.given.add(key);
    }
    if (!todo) break;
  }
  // was dann noch abgeschnitten ist, ist kein Hof, sondern Zwischenraum (eine Tasche zwischen Dächern ohne Mauer, in
  // die keine Pforte passt)
  {
    const g = groundGrid(G);
    const ex = exits(G).filter(([i, j]) => g.open(i, j));
    if (ex.length) {
      const seen = reach(g, ...ex[0]);
      for (const [i, j] of yardSeeds(G, g, seen)) for (const k of reach(g, i, j)) {
        const [a, b] = k.split(',').map(Number);
        if (at(G.grid, a, b) === K_YARD) G.grid.kind[b * G.cols + a] = K_VOID;
      }
      // eine Pforte in einer Hofmauer, die nur in eine solche Tasche führt, bleibt zu (die Mauer läuft durch)
      const onYardWall = (q) => (G.yardWalls || []).some((w) => distPtSeg(q.x / C, q.y / C, w.x1 / C, w.y1 / C, w.x2 / C, w.y2 / C) < 0.12);
      for (const q of fl.openings.slice()) {
        if (q.k === 'window' || !onYardWall(q)) continue;
        if (openingCells(q).some(([i, j]) => inGrid(G.grid, i, j) && g.open(i, j) && !seen.has(`${i},${j}`))) fl.openings.splice(fl.openings.indexOf(q), 1);
      }
    }
  }
  // zuletzt: lose Gegenstände auf den Feldern an Türen und Toren fallen weg
  const g = groundGrid(G);
  for (const q of fl.openings) {
    if (q.k === 'window' || q.k === 'secret') continue;
    for (const [i, j] of openingCells(q)) {
      if (!inGrid(G.grid, i, j) || g.open(i, j)) continue;
      const cell = { x: i * C + C / 2, y: j * C + C / 2, hw: C / 2 - 8, hh: C / 2 - 8, rot: 0 };
      for (const f of fl.fp.slice()) if (f.solid && !f.anchor && f.obj?.t !== 'townRoof' && fl.objects.includes(f.obj) && obbHit(f, cell)) K.remove(fl, f.obj);
    }
  }
}

/** Pforte in einer Mauer zwischen dem abgeschnittenen Gebiet um miss und dem erreichten Gebiet seen. */
function yardDoor(G, g, seen, miss) {
  const cut = reach(g, miss[0], miss[1]);
  for (const key of cut) {
    const [i, j] = key.split(',').map(Number);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di;
      const nj = j + dj;
      if (!g.open(ni, nj) || !seen.has(`${ni},${nj}`)) continue;
      const wall = g.wallAt(i, j, di, dj);
      if (!wall) continue;
      // eine Tür nur bei einem Schritt quer durch die Mauer (bei einer flachen Mauer ein senkrechter und umgekehrt)
      const flat = Math.abs(wall.x2 - wall.x1) >= Math.abs(wall.y2 - wall.y1);
      const across = flat ? !!dj : !!di;
      // Kreuzungspunkt des Schritts mit der Mauer
      const x1 = wall.x1 / C;
      const y1 = wall.y1 / C;
      const x2 = wall.x2 / C;
      const y2 = wall.y2 / C;
      const hit = segX(i + 0.5, j + 0.5, ni + 0.5, nj + 0.5, x1, y1, x2, y2);
      if (!hit || hit[0] < 0.08 || hit[0] > 0.92) continue;
      const x = i + 0.5 + di * hit[0];
      const y = j + 0.5 + dj * hit[0];
      if (across && doorOnWall(G, wall, x, y, 70, true)) {
        g.unblock(i, j, di, dj);
        return 1;
      }
      // die Mauer streift den Schritt nur mit ihrem freien Ende: das Ende ein Stück zurücknehmen
      const L = Math.hypot(x2 - x1, y2 - y1);
      for (const end of [0, 1]) {
        const d = (end ? 1 - hit[1] : hit[1]) * L;
        if (d > 0.35 || L - d - 0.45 < 0.5) continue;
        const [ex, ey] = end ? [x2, y2] : [x1, y1];
        const joined = G.ground.walls.some((w) => w !== wall && distPtSeg(ex, ey, w.x1 / C, w.y1 / C, w.x2 / C, w.y2 / C) < 0.08);
        if (joined) continue;
        const k = (d + 0.12) / L;
        if (end) [wall.x2, wall.y2] = [Math.round((x2 - (x2 - x1) * k) * C), Math.round((y2 - (y2 - y1) * k) * C)];
        else [wall.x1, wall.y1] = [Math.round((x1 + (x2 - x1) * k) * C), Math.round((y1 + (y2 - y1) * k) * C)];
        g.unblock(i, j, di, dj);
        return 1;
      }
    }
  }
  return 0;
}

/**
 * Zahl unabhängiger Wege zwischen zwei Feldern a und b, gemessen an einer senkrechten Schnittlinie in Spalte x: jeder
 * zusammenhängende begehbare Abschnitt der Spalte ist ein Übergang (eine Straße, eine Gasse, ein Hof, ein Haus mit
 * zwei Türen). Gezählt wird, wie viele Übergänge man mindestens sperren muss, damit b von a aus nicht mehr erreichbar
 * ist (nach Menger so viele Wege, die sich an der Linie nicht teilen). Liefert 0 … max.
 */
export function routes(g, a, b, max = 3, x = Math.round(g.cols / 2)) {
  const runs = columnRuns(g, x);
  const reachable = (blocked) => {
    const gg = { ...g, open: (i, j) => g.open(i, j) && !(i === x && blocked.has(j)) };
    return reach(gg, a[0], a[1]).has(`${b[0]},${b[1]}`);
  };
  if (!reachable(new Set())) return 0;
  // kleinste Zahl von Abschnitten, deren Sperrung trennt
  const pick = (k, from, chosen) => {
    if (chosen.length === k) return !reachable(new Set(chosen.flat()));
    for (let t = from; t < runs.length; t++) if (pick(k, t + 1, [...chosen, runs[t]])) return true;
    return false;
  };
  for (let k = 1; k < max; k++) if (pick(k, 0, [])) return k;
  return max;
}

/** Zusammenhängende begehbare Abschnitte einer Spalte (Listen von Zeilen). */
function columnRuns(g, x) {
  const runs = [];
  let cur = null;
  for (let j = 0; j < g.rows; j++) {
    if (!g.open(x, j)) {
      cur = null;
      continue;
    }
    if (cur && g.pass(x, j - 1, 0, 1)) cur.push(j);
    else {
      cur = [j];
      runs.push(cur);
    }
  }
  return runs;
}

/**
 * Schnittlinie für routes(): eine Spalte im Bereich [x0, x1], die möglichst wenig längs einer Gasse läuft (lane(i, j):
 * liegt das Feld in einer Quergasse? – eine schräge Gasse verbände dort die Querstraßen zu einem Abschnitt), dann die
 * mit den meisten Abschnitten; bei Gleichstand die mittlere.
 */
export function cutColumn(g, x0, x1, lane = () => false) {
  let best = null;
  for (let x = Math.max(1, Math.round(x0)); x <= Math.min(g.cols - 2, Math.round(x1)); x++) {
    let l = 0;
    for (let j = 0; j < g.rows; j++) if (lane(x, j)) l++;
    const n = columnRuns(g, x).length;
    const d = Math.abs(x - (x0 + x1) / 2);
    if (!best || l < best.l || (l === best.l && (n > best.n || (n === best.n && d < best.d)))) best = { x, l, n, d };
  }
  return best?.x ?? Math.round((x0 + x1) / 2);
}
