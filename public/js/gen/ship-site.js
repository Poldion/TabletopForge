// Kartenbauer, Generator „ship“: Umgebung und Glanzstücke – Wasser rundum, Steg mit Lagerhaus, Ankerplatz an der Küste,
// Riff und Strand fürs Wrack, Himmel fürs Luftschiff, Entern (zwei Schiffe Bord an Bord mit Planken und Enterhaken) und
// die Glanzstücke (Krake, Feuer, gebrochener Mast, Sturm, Arrestzelle, Schatzkammer, Geisterschiff, Kampf in der
// Takelage, verrutschte Ladung, Gefechtsschäden).
import { CELL, hullGeom, hullOutRot, inRoom } from '../mb-geom.js';
import { lenV } from './ship-dims.js';
import { HALF, snapH, shuffle } from './ship-yard.js';

// --- Wasser und Land -----------------------------------------------------------------------------------------------------
/** Wasser über die ganze Karte (breite Striche, die über den Rand hinausreichen). */
export function sea(scene, W, H) {
  const r = 420;
  for (let y = -r / 2; y < H + r; y += r * 1.2) scene.water.push({ k: 'brush', r, pts: [[-r, y], [W + r, y]] });
}
/** Land am oberen oder unteren Kartenrand bis zur Tiefe depth (px), mit welligem Ufer: Wasser dort wegradieren. */
export function shore(scene, W, H, depth, top, P) {
  const pts = [];
  for (let x = -100; x <= W + 100; x += 60) pts.push([x, top ? depth - 50 + P.rnd(-22, 22) : H - depth + 50 + P.rnd(-22, 22)]);
  const r = 260;
  // radieren: Mittellinie um r vom Ufer weg ins Land, dann in Streifen bis über den Kartenrand
  const off = top ? -r : r;
  scene.water.push({ k: 'brush', r, sub: true, pts: pts.map(([x, y]) => [x, y + off]) });
  const edge = top ? -r : H + r;
  for (let y = (top ? depth : H - depth) + 2 * off; top ? y > edge - r : y < edge + r; y += off * 1.6) scene.water.push({ k: 'brush', r, sub: true, pts: [[-r, y], [W + r, y]] });
}

// --- Entern -----------------------------------------------------------------------------------------------------------
/**
 * Übergänge zwischen zwei Schiffen Bord an Bord: Planken (mit Lücken in beiden Relings) nur zwischen Back und
 * Achterdeck beider Schiffe, dazu Enterhaken über die ganze Überlappung – zusammen 3–5, gut drei Felder auseinander,
 * bei sehr kurzer Überlappung (Ruderboot) wenigstens einer. Liefert die Zahl der Übergänge.
 */
export function crossings(Y, P, A, Bs) {
  const gA = A.main.g;
  const gB = Bs.main.g;
  const xs = (S, u0, u1) => {
    const a = S.main.at(u0, 0)[0];
    const b = S.main.at(u1, 0)[0];
    return [Math.min(a, b), Math.max(a, b)];
  };
  // ganze Überlappung (beide liegen waagrecht und parallel) und gemeinsames Mitteldeck
  const ov = [Math.max(gA.box[0], gB.box[0]), Math.min(gA.box[0] + gA.box[2], gB.box[0] + gB.box[2])];
  // wo die Seite Reling ist (nicht Bordwand unter Back und Achterdeck), mit einem halben Feld Abstand
  const railX = (S) => xs(S, Math.max(S.fore, S.G.bowLen * 0.25) + CELL, S.L - Math.max(S.aft, S.G.sternLen * 0.25) - CELL);
  const wa = railX(A);
  const wb = railX(Bs);
  const pw = [Math.max(wa[0], wb[0]), Math.min(wa[1], wb[1])];
  const dy = gB.mid[1] - gA.mid[1];
  const sa = Math.sign(dy * gA.stb[1]) || 1; // Seite (v) von A, die zu B zeigt
  const sb = Math.sign(-dy * gB.stb[1]) || 1;
  const edges = (x) => {
    const ua = gA.local(x, gA.stem[1])[0];
    const ub = gB.local(x, gB.stem[1])[0];
    const ya = gA.world(ua, sa * gA.h(ua))[1];
    const yb = gB.world(ub, sb * gB.h(ub))[1];
    return { ua, ub, ya, yb, gap: Math.abs(ya - yb), ym: (ya + yb) / 2 };
  };
  const spots = [];
  if (pw[1] >= pw[0]) {
    const n = Math.max(1, Math.min(3, Math.floor((pw[1] - pw[0]) / (4 * CELL)) + 1));
    for (let i = 0; i < n; i++) spots.push({ x: snapH(n === 1 ? (pw[0] + pw[1]) / 2 : pw[0] + ((pw[1] - pw[0]) * i) / (n - 1)), plank: true });
  }
  // Enterhaken dazwischen und daneben, bis drei bis fünf Übergänge da sind
  const hooks = [];
  for (let x = snapH(ov[0] + CELL); x <= ov[1] - CELL; x += HALF) hooks.push(x);
  for (const gapMin of [3 * CELL, 2 * CELL, CELL]) {
    for (const x of shuffle(hooks, P.R)) {
      if (spots.length >= 5 || (spots.length >= 3 && P.R() < 0.5)) break;
      if (spots.some((q) => Math.abs(q.x - x) < gapMin)) continue;
      spots.push({ x, plank: false });
    }
    if (spots.length >= 3) break;
  }
  if (!spots.length && ov[1] > ov[0]) spots.push({ x: snapH((ov[0] + ov[1]) / 2), plank: false });
  for (const { x, plank } of spots) {
    const e = edges(x);
    if (plank) {
      // Planke quer über die Lücke, ein halbes Feld auf jedes Deck; die Reling ist dort offen
      Y.put(0, 'gangplank', x, e.ym, 0, lenV('gangplank', e.gap + 2 * CELL), { solid: false, block: false });
      A.main.edgeOpening(e.ua, sa, 'gap', 70);
      Bs.main.edgeOpening(e.ub, sb, 'gap', 70);
      A.main.keep(e.ua, sa * (gA.h(e.ua) - 40), 35);
      Bs.main.keep(e.ub, sb * (gB.h(e.ub) - 40), 35);
    } else {
      // Enterhaken: Haken auf dem Schiff des Gegners, Tau straff hinüber
      Y.put(0, 'grapple', x + P.rnd(-10, 10), e.ym, e.ya > e.yb ? 0 : 180, lenV('grapple', e.gap + 3 * CELL), { block: false });
    }
  }
  return spots.length;
}

// --- Steg, Ankerplatz ------------------------------------------------------------------------------------------------
/** Steg parallel zum Schiff mit Stichsteg zum Land, Pollern, Fendern, Laufplanke, Leinen, Lagerhaus und Kran. */
export function pier(Y, P, scene, S, land, top, sky = false) {
  const g = S.main.g;
  const M = S.main;
  const [bx, by, bw, bh] = g.box;
  const pw = 3 * CELL; // Breite des Stegs
  const gapY = HALF; // Abstand Bordwand – Steg
  const py = top ? snapH(by - gapY - pw) : snapH(by + bh + gapY);
  const px0 = snapH(Math.max(CELL, bx - 2 * CELL));
  const px1 = snapH(Math.min(scene.cols * CELL - CELL, bx + bw + 2 * CELL));
  Y.room(0, { k: 'rect', x: px0, y: py, w: px1 - px0, h: pw, floor: 'wood', open: true });
  // Stichsteg zum Land
  const jx = snapH(px0 + (px1 - px0) * (0.25 + P.R() * 0.5));
  const jy0 = top ? Math.max(0, land - 40) : py + pw;
  const jy1 = top ? py : Math.min(scene.rows * CELL, scene.rows * CELL - land + 40);
  Y.room(0, { k: 'rect', x: jx - pw / 2, y: snapH(Math.min(jy0, jy1)), w: pw, h: snapH(Math.abs(jy1 - jy0)), floor: 'wood', open: true });
  // Poller alle 4–6 Felder an der Wasserkante zum Schiff
  const edgeY = top ? py + pw - 18 : py + 18;
  const bollards = [];
  for (let x = px0 + CELL; x < px1 - CELL / 2; x += snapH(P.rnd(4, 6) * CELL)) {
    if (Y.tryPut(0, 'bollard', x, edgeY, top ? 0 : 180, 0, { keep: false })) bollards.push([x, edgeY]);
  }
  // Fender außen an der Bordwand zum Steg
  const side = (M.at(10, 1)[1] - M.at(10, 0)[1]) * (top ? -1 : 1) > 0 ? 1 : -1; // Seite (v), die zum Steg zeigt
  for (let u = snapH(g.bowLen); u < g.L - g.sternLen; u += 3 * CELL) {
    const [x, y] = M.at(u, side * (M.h(u) + 30));
    Y.put(0, 'fender', x, y, hullOutRot(g, u, side), 0, { block: false });
  }
  // Laufplanke an der niedrigsten Stelle (Mitte) mit Lücke in der Reling
  // im Mitteldeck (nicht unter Back oder Achterdeck, wo die Seite Bordwand ist)
  const um = snapH(Math.max(S.waist[0] + HALF, Math.min(S.waist[1] - HALF, g.bowLen + g.midLen / 2 + (P.R() < 0.5 ? CELL : -CELL))));
  const [ex, ey] = M.at(um, side * M.h(um));
  const reach = Math.abs(ey - (top ? py + pw : py));
  const v = lenV('gangplank', reach + 2 * CELL);
  const ny = (ey + (top ? py + pw : py)) / 2;
  Y.put(0, 'gangplank', ex, ny, top ? 0 : 180, v, { solid: false, block: false });
  M.edgeOpening(um, side, 'gap', 70);
  M.keep(um, side * (M.h(um) - 50), 40);
  // Leinen vom Bug und Heck zu den äußersten Pollern
  const line = (from, to) => {
    const L = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (L < 2 * CELL) return;
    const vv = lenV('mooringLine', L);
    Y.put(0, 'mooringLine', (from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (Math.atan2(to[0] - from[0], -(to[1] - from[1])) * 180) / Math.PI, vv, { block: false });
  };
  if (bollards.length >= 2) {
    const bowPt = M.at(g.bowLen * 0.4, side * M.h(g.bowLen * 0.4));
    const sternPt = M.at(g.L - g.sternLen * 0.4, side * M.h(g.L - g.sternLen * 0.4));
    const near = (p) => bollards.reduce((a, b) => (Math.hypot(b[0] - p[0], b[1] - p[1]) < Math.hypot(a[0] - p[0], a[1] - p[1]) ? b : a));
    const far = (p, dir) => bollards.filter((b) => (b[0] - p[0]) * dir > 0).sort((a, b) => Math.abs(b[0] - p[0]) - Math.abs(a[0] - p[0]))[0] || near(p);
    line(bowPt, far(bowPt, Math.sign(bowPt[0] - g.mid[0]) || 1));
    line(sternPt, far(sternPt, Math.sign(sternPt[0] - g.mid[0]) || -1));
  }
  // Ware auf dem Steg: Kisten, Fässer, Säcke, Netze; bei großen Schiffen ein Tretradkran
  const goods = ['crate', 'barrel', 'sack', 'crateStack', 'barrelRack', 'net', 'ropeCoil'];
  const spots = [];
  for (let x = px0 + CELL; x < px1 - CELL; x += HALF) spots.push(x);
  let n = 0;
  for (const x of shuffle(spots, P.R)) {
    if (n >= 7) break;
    const yy = top ? py + pw * 0.38 : py + pw * 0.62;
    if (Y.tryPut(0, P.pick(goods), x, yy + P.rnd(-12, 12), P.rnd(0, 360), P.int(9), { pad: 8 })) n++;
  }
  if (S.L > 15 * CELL) Y.tryPut(0, 'treadCrane', snapH(jx + (P.R() < 0.5 ? 1 : -1) * 3 * CELL), top ? py + pw / 2 : py + pw / 2, 0, 0, { pad: 4 });
  if (sky) return [];
  // Lagerhaus am Kartenrand: Raum, den der Kartenbauer als Lager einrichtet; Tür zum Steg hin
  const ww = snapH(Math.min(8 * CELL, (px1 - px0) / 3));
  const wx = snapH(jx + (jx < (px0 + px1) / 2 ? 2 * CELL : -2 * CELL - ww));
  const wh = 3 * CELL;
  const wy = top ? 0 : scene.rows * CELL - wh;
  const wroom = Y.room(0, { k: 'rect', x: Math.max(0, wx), y: wy, w: ww, h: wh, floor: 'wood', timber: true });
  Y.opening(0, 'door', wroom.x + ww / 2, top ? wh : wy, 0, 70);
  // Boote am Steg
  if (Y.known('boat')) Y.tryPut(0, 'boat', snapH(px1 - CELL), top ? py + pw + 60 : py - 60, 90 + P.rnd(-8, 8), 0, { keep: false });
  return [{ id: wroom.id, theme: 'storage' }];
}

/** Ankerplatz: Küste mit Strand am Rand, Ankertau vom Bug, Beiboot am Strand, ein Lagerfeuer. */
export function anchorage(Y, P, scene, S, land, top) {
  const g = S.main.g;
  const M = S.main;
  // Ankertau schräg vom Bug ins Wasser
  const [sx, sy] = g.stem;
  const dir = g.fwd;
  const L = 3 * CELL;
  Y.put(0, 'mooringLine', sx + (dir[0] * L) / 2, sy + (dir[1] * L) / 2 + 20, (Math.atan2(dir[0], -dir[1]) * 180) / Math.PI + 12, lenV('mooringLine', L), { block: false });
  // Strand: Erde längs des Ufers, Wald dahinter (füllt der Kartenbauer)
  const H = scene.rows * CELL;
  const W = scene.cols * CELL;
  const yb = top ? land - 30 : H - land + 30;
  scene.dirt.push({ k: 'brush', r: 70, pts: Array.from({ length: Math.ceil(W / 80) + 3 }, (_, i) => [i * 80 - 80, yb + (top ? -40 : 40) + P.rnd(-10, 10)]) });
  const fy = top ? 0 : H - land + 160;
  if (land > 260) scene.fills.push({ id: Y.o.uid(), kind: 'mixed', density: 0.9, seed: P.int(1e9), shape: { k: 'rect', x: 0, y: fy, w: W, h: Math.max(80, land - 170) } });
  // Beiboot an den Strand gezogen, ein Lagerfeuer und Kisten
  const bx = snapH(g.mid[0] + P.rnd(-4, 4) * CELL);
  Y.tryPut(0, 'boat', bx, top ? land - 60 : H - land + 60, top ? 160 : -20, 0, { keep: false });
  if (Y.known('campfire')) Y.tryPut(0, 'campfire', bx + 3 * CELL, top ? land - 150 : H - land + 150, 0, 0, { keep: false });
  Y.tryPut(0, 'crate', bx + 4.5 * CELL, top ? land - 120 : H - land + 120, P.rnd(0, 90), 0, { keep: false });
  Y.tryPut(0, 'barrel', bx + 4.5 * CELL + 50, top ? land - 160 : H - land + 160, 0, P.int(9), { keep: false });
  void M;
}

/** Riff: Felsen und kleine Sandbänke ums Wrack, Treibgut im Wasser. */
export function reef(Y, P, scene, S) {
  const g = S.main.g;
  const [bx, by, bw, bh] = g.box;
  const W = scene.cols * CELL;
  const H = scene.rows * CELL;
  // Sandbänke: Wasser stellenweise wegradieren, dort Sand (Erde) statt Gras; Felsen in Gruppen um die Bänke und das Wrack
  const isles = [];
  for (let i = 0; i < 12 && isles.length < 4; i++) {
    const x = P.rnd(CELL, W - CELL);
    const y = P.rnd(CELL, H - CELL);
    if (x > bx - 2 * CELL && x < bx + bw + 2 * CELL && y > by - 2 * CELL && y < by + bh + 2 * CELL) continue;
    if (isles.some(([ix, iy]) => Math.hypot(ix - x, iy - y) < 5 * CELL)) continue;
    const r = P.rnd(45, 95);
    const pts = [[x, y], [x + P.rnd(-90, 90), y + P.rnd(-50, 50)]];
    isles.push([x, y, r]);
    scene.water.push({ k: 'brush', r, sub: true, pts });
    scene.dirt.push({ k: 'brush', r: r + 30, pts });
  }
  const groups = [...isles.map(([x, y, r]) => [x, y, r + 40]), [bx, by + bh / 2, 120], [bx + bw, by + bh / 2, 120]];
  for (const [gx, gy, gr] of groups) {
    for (let k = 0, n = 3 + P.int(4); k < n; k++) {
      const a = P.rnd(0, 6.283);
      const d = gr + P.rnd(0, 90);
      const x = gx + Math.cos(a) * d;
      const y = gy + Math.sin(a) * d;
      if (x < CELL / 2 || y < CELL / 2 || x > W - CELL / 2 || y > H - CELL / 2 || inRoom(S.main.room, x, y, -50)) continue;
      Y.tryPut(0, 'rock', x, y, 0, P.int(1e6), { s: P.rnd(0.45, 1.1), keep: false, pad: 4 });
    }
  }
  for (let i = 0; i < 5; i++) Y.tryPut(0, 'flotsam', P.rnd(CELL, W - CELL), P.rnd(CELL, H - CELL), 0, P.int(9), { keep: false, pad: 4 });
  return isles;
}

// --- Wrack -----------------------------------------------------------------------------------------------------------
/**
 * Wrack: Masten liegen (einer quer übers Deck oder ins Wasser), zerrissene Segel, Löcher ins Deck darunter, Wasser im
 * Unterdeck, verstreute Ladung; ein zweiter Zugang durch einen Bruch in der Bordwand.
 */
export function wreckDress(Y, P, S) {
  const M = S.main;
  const L = S.L;
  // Mast(stümpfe) und umgestürzte Masten
  S.masts.forEach((m, i) => {
    const d = m.deck;
    d.put('mastTrunk', m.u, 0);
    for (const low of S.lows) if (low.has(m.u)) low.put('mastTrunk', m.u, 0);
    if (i === 0 || (S.masts.length > 1 && i === S.masts.length - 1) || P.R() < 0.5) {
      // quer übers Deck und darüber hinaus
      const len = Math.min(S.B * 2.2, 10 * CELL);
      const v = lenV('fallenMast', len);
      const ang = d.rot(90 + P.rnd(-25, 25));
      const [x, y] = d.at(m.u + P.rnd(-40, 40), (P.R() < 0.5 ? 1 : -1) * len * 0.25);
      Y.put(d.f, 'fallenMast', x, y, ang, v, { block: false });
    }
  });
  // zerrissene Segel, Löcher, verstreute Ladung
  const u0 = (S.fore || S.G.bowLen * 0.5) + HALF;
  const u1 = L - (S.aft || S.G.sternLen * 0.5) - HALF;
  for (let k = 0; k < 2; k++) M.tryPut('tornSail', snapH(P.rnd(u0, u1)), P.rnd(-1, 1) * M.h(L / 2) * 0.4, P.rnd(0, 360), P.int(9), { solid: false, keep: false, inset: -40 });
  const holes = [];
  for (let k = 0; k < 3; k++) {
    const u = snapH(P.rnd(u0, u1));
    const v = snapH(P.rnd(-0.5, 0.5) * M.h(u));
    const o = M.tryPut('shotHole', u, v, P.rnd(0, 360), k ? 0 : 1, { solid: false, keep: false });
    if (o) holes.push([u, v]);
  }
  for (const d of S.lows) {
    // Wasser im Unterdeck: Pfützen und Treibgut
    for (let k = 0; k < 6; k++) d.tryPut('puddle', snapH(P.rnd(d.g.ua + CELL, d.g.ub - CELL)), P.rnd(-0.5, 0.5) * d.h(L / 2), P.rnd(0, 360), P.int(9), { solid: false, keep: false });
    for (let k = 0; k < 3; k++) d.tryPut('flotsam', snapH(P.rnd(d.g.ua + CELL, d.g.ub - CELL)), P.rnd(-0.4, 0.4) * d.h(L / 2), P.rnd(0, 360), P.int(9), { solid: false, keep: false });
  }
  for (let k = 0; k < 6; k++) M.tryPut(P.pick(['crate', 'barrel', 'sack', 'brokenEdge']), snapH(P.rnd(u0, u1)), P.rnd(-0.7, 0.7) * M.h(L / 2), P.rnd(0, 360), P.int(9), { keep: false });
  // Strand: Spanten ragen an einer Seite aus dem Sand, Tümpel im Rumpf
  if (S.wreck?.beach) {
    const side = P.R() < 0.5 ? 1 : -1;
    for (let u = snapH(S.G.bowLen * 0.6); u < L - S.G.sternLen * 0.5; u += 2 * CELL) {
      const v = lenV('hullRibs', S.B * 0.45);
      const [x, y] = M.at(u, side * (M.h(u) + (v * HALF) / 2 - 20));
      Y.put(0, 'hullRibs', x, y, M.rot(side > 0 ? 180 : 0), v, { block: false });
    }
    for (let k = 0; k < 3; k++) M.tryPut('puddle', snapH(P.rnd(L * 0.25, L * 0.8)), P.rnd(-0.4, 0.4) * M.h(L / 2), P.rnd(0, 360), P.int(9), { solid: false, keep: false });
  }
  // Bruch in der Bordwand des Unterdecks als zweiter Zugang
  if (S.lows[0]) {
    const d = S.lows[0];
    const u = snapH(L * 0.55);
    if (d.has(u)) d.edgeOpening(u, P.R() < 0.5 ? 1 : -1, 'gap', 2 * CELL);
  }
  // Bruch in der Reling des Hauptdecks (im Mitteldeck)
  const ub = snapH(Math.max(S.waist[0] + CELL, Math.min(S.waist[1] - CELL, L * (0.4 + P.R() * 0.2))));
  M.edgeOpening(ub, P.R() < 0.5 ? 1 : -1, 'gap', 2 * CELL);
  void holes;
}

// --- Glanzstücke -------------------------------------------------------------------------------------------------------
/** Glanzstücke auf einem Schiff (höchstens drei). */
export function setPieces(Y, P, S, list) {
  const M = S.main;
  const L = S.L;
  // Lücken in der Reling nur im Mitteldeck (unter Back und Achterdeck ist die Seite Bordwand)
  const [u0, u1] = S.waist;
  const at = () => snapH(P.rnd(u0, u1));
  for (const p of list) {
    if (p === 'kraken') {
      // Fangarme über die Reling einer Seite, dort Lücken und Löcher
      const side = P.R() < 0.5 ? 1 : -1;
      for (let k = 0; k < 4; k++) {
        const u = snapH(u0 + ((u1 - u0) * (k + 0.5)) / 4 + P.rnd(-30, 30));
        const len = (P.R() < 0.5 ? 7 : 9) * HALF;
        const v = lenV('tentacle', len);
        const [x, y] = M.at(u, side * (M.h(u) - len * 0.15));
        Y.put(0, 'tentacle', x, y, hullOutRot(M.g, u, side) + 180 + P.rnd(-20, 20), v, { block: false });
        if (k % 2 === 0) M.edgeOpening(u, side, 'gap', 70);
      }
      M.tryPut('shotHole', at(), side * M.h(L / 2) * 0.3, P.rnd(0, 360), 1, { solid: false, keep: false });
    } else if (p === 'fire') {
      const u = at();
      M.tryPut('deckFire', u, P.rnd(-0.3, 0.3) * M.h(u), P.rnd(0, 360), P.int(9), { solid: false, keep: false });
      M.tryPut('shotHole', u + 140, 0, P.rnd(0, 360), 0, { solid: false, keep: false });
      for (const d of S.lows.slice(0, 1)) d.tryPut('deckFire', u, 0, P.rnd(0, 360), P.int(9), { solid: false, keep: false });
    } else if (p === 'broken_mast') {
      const m = S.mainMast || S.masts[0];
      if (!m) continue;
      // Mast quer über die Reling bis ins Wasser (Brücke oder Hindernis)
      const len = Math.min(S.B * 2.6, 12 * CELL);
      const v = lenV('fallenMast', len);
      const side = P.R() < 0.5 ? 1 : -1;
      const [x, y] = m.deck.at(m.u + 70, side * len * 0.3);
      Y.put(m.deck.f, 'fallenMast', x, y, m.deck.rot(90 + side * 20), v, { block: false });
      m.deck.tryPut('tornSail', m.u - 140, -side * M.h(m.u) * 0.3, P.rnd(0, 360), P.int(9), { solid: false, keep: false, inset: -60 });
      m.deck.edgeOpening(m.u + 70, side, 'gap', 2 * CELL);
    } else if (p === 'storm') {
      // nasses Deck, Wasser im Mitteldeck, losgerissene Fässer
      for (let k = 0; k < 6; k++) M.tryPut('puddle', at(), P.rnd(-0.6, 0.6) * M.h(L / 2), P.rnd(0, 360), P.int(9), { solid: false, keep: false });
      for (let k = 0; k < 3; k++) M.tryPut('barrel', at(), P.rnd(-0.6, 0.6) * M.h(L / 2), 0, P.int(9), { keep: false });
    } else if (p === 'brig') {
      // Arrestzelle unten vorn (Wände und verschlossene Tür siehe layout in ship-build.js): Gitter, Ketten, Gefangene
      const d = S.lows.find((q) => q.brig);
      if (!d) continue;
      const [ua, ub] = d.brig;
      const um = (ua + ub) / 2;
      const [bx, by] = d.at(ub - 22, 0);
      Y.put(d.f, 'cellBars', bx, by, d.rot(), 0, { s: Math.min(1, (2 * d.h(ub) - 30) / 210), block: false });
      d.tryPut('chains', um, -d.h(um) * 0.35, 90, 0, { solid: false, keep: false });
      if (Y.known('bones')) d.tryPut('bones', um - 15, d.h(um) * 0.3, P.rnd(0, 360), 0, { solid: false, keep: false });
      if (Y.known('bedroll')) d.tryPut('bedroll', um, 0, 90, P.int(4), { keep: false });
    } else if (p === 'treasure') {
      // Schatzkammer im Laderaum (Wände und verschlossene Tür siehe layout): Truhen und Schatz
      const d = S.lows.find((q) => q.treasure);
      if (!d) continue;
      const [ua] = d.treasure;
      d.tryPut('chest', ua + 70, d.h(ua + 70) * 0.5, 0, 0, { keep: false });
      d.tryPut('chest', ua + 70, -d.h(ua + 70) * 0.5, 0, 0, { keep: false });
      if (Y.known('treasure')) d.tryPut('treasure', ua + 105, 0, 0, P.int(9), { keep: false });
    } else if (p === 'ghost_ship') {
      // Nebel und Düsternis über dem Schiff, zerrissene Segel, Irrlichter
      const g = M.g;
      Y.scene.grounds.push({ k: 'brush', r: Math.max(140, S.B * 0.9), g: 'gloom', pts: [g.world(0, 0), g.world(L, 0)] });
      for (let k = 0; k < 2; k++) M.tryPut('tornSail', at(), P.rnd(-0.4, 0.4) * M.h(L / 2), P.rnd(0, 360), P.int(9), { solid: false, keep: false, inset: -60 });
      for (let k = 0; k < 3; k++) if (Y.known('wisps')) M.tryPut('wisps', at(), P.rnd(-0.6, 0.6) * M.h(L / 2), 0, P.int(9), { solid: false, keep: false });
      if (Y.known('web')) M.tryPut('web', at(), M.h(L / 2) * 0.6, P.rnd(0, 360), 0, { solid: false, keep: false });
    } else if (p === 'rigging_fight') {
      // Schwingtaue von den Rahen übers Mitteldeck
      for (const m of S.masts) {
        if (m.lateen) continue;
        for (const side of [1, -1]) {
          const [x, y] = m.deck.at(m.u + 50, side * m.deck.h(m.u) * 0.45);
          Y.put(m.deck.f, 'swingLine', x, y, m.deck.rot(side * 70), P.int(9), { block: false });
        }
      }
    } else if (p === 'cargo_spill') {
      for (let k = 0; k < 9; k++) M.tryPut(P.pick(['crate', 'barrel', 'sack', 'crate']), at(), P.rnd(-0.75, 0.75) * M.h(L / 2), P.rnd(0, 360), P.int(9), { keep: false, inset: 6 });
      for (const d of S.lows) for (let k = 0; k < 4; k++) d.tryPut(P.pick(['crate', 'barrel', 'sack']), snapH(P.rnd(d.g.ua + CELL, d.g.ub - CELL)), P.rnd(-0.5, 0.5) * d.h(L / 2), P.rnd(0, 360), P.int(9), { keep: false });
    } else if (p === 'battle_damage') {
      // Einschusslöcher, zerschossene Reling, ein umgestürztes Geschütz, Splitter
      for (let k = 0; k < 3; k++) M.tryPut('shotHole', at(), P.rnd(-0.5, 0.5) * M.h(L / 2), P.rnd(0, 360), k ? 0 : 1, { solid: false, keep: false });
      for (let k = 0; k < 2; k++) M.edgeOpening(at(), P.R() < 0.5 ? 1 : -1, 'gap', 70);
      M.tryPut('cannon', at(), P.rnd(-0.3, 0.3) * M.h(L / 2), P.rnd(30, 150), 0, { keep: false });
      for (let k = 0; k < 3; k++) M.tryPut('brokenEdge', at(), P.rnd(-0.6, 0.6) * M.h(L / 2), P.rnd(0, 360), P.int(9), { keep: false });
    }
  }
}

/** Geschlepptes Beiboot achtern (an einer Leine), wenn dort Wasser ist. */
export function towBoat(Y, P, S, water) {
  if (!S.tow) return;
  const M = S.main;
  const L = S.L;
  const [x, y] = M.at(S.tow.u, 0);
  if (!water(x, y)) return;
  if (!Y.tryPut(0, 'shipBoat', x, y, M.rot(), 0, { keep: false })) return;
  const [lx, ly] = M.at(L + 60, 0);
  const len = Math.hypot(x - lx, y - ly) - 80;
  if (len > 30) {
    const [mx, my] = M.at(L + 60 + len / 2, 0);
    Y.put(0, 'mooringLine', mx, my, M.rot(), lenV('mooringLine', len), { block: false });
  }
  void hullGeom;
}
