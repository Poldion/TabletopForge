// Kartenbauer, Generator „building“: Einrichten. Tischgruppen mit Sitzen (rund, lang mit Bänken, eckig, Nische),
// Laufwege zwischen Türen eines Raums freihalten, Fenster in Außenwände, ein allgemeiner Raumeinrichter (Wand, Ecken,
// Mitte) für Nebenräume und Lebenszeichen auf den Tischen. Alles über kit() aus building-core.js – also ohne Überlappung.
import { C, obbHit, box, insideRect, walkGrid, routeTo, doorCells, shuffle, WALL_HUNG } from './building-core.js';

const TALL = new Set(['fireplace', 'shelf', 'bookshelf', 'wardrobe', 'barrelRack', 'kegRack', 'wineRack', 'stove', 'crateStack', 'weaponRack', 'smithyForge', 'oven']);

/** Sitze im Kreis um einen runden Tisch. Liefert die Zahl der gestellten Sitze. */
export function seatRing(K, fl, room, tbl, seatT, n, opt = {}) {
  if (!K.known(seatT)) return 0;
  const [tw] = K.sizeOf(tbl.t);
  const [sw] = K.sizeOf(seatT);
  const R = (tw * (tbl.s || 1)) / 2 - 3 + sw / 2 + (seatT === 'chair' ? 3 : 1);
  const a0 = K.P.rnd(0, 6.283);
  let done = 0;
  for (let i = 0; i < n; i++) {
    for (const jit of [0, 0.35, -0.35]) {
      const a = a0 + (i / n) * 6.283 + K.P.rnd(-0.15, 0.15) + jit;
      // ab und zu ist ein Stuhl zurückgeschoben und verdreht
      const out = K.P.R() < (opt.messy ?? 0.15) ? K.P.rnd(6, 14) : 0;
      const turn = out ? K.P.rnd(-25, 25) : K.P.rnd(-6, 6);
      const x = tbl.x + Math.cos(a) * (R + out);
      const y = tbl.y + Math.sin(a) * (R + out);
      if (K.put(fl, seatT, x, y, (a * 180) / Math.PI + 90 + turn, { room, group: opt.group, pad: 1, walk: opt.walk })) {
        done++;
        break;
      }
    }
  }
  return done;
}

/**
 * Sitze an den Längsseiten eines rechteckigen Tisches: Bänke (eine je Seite) oder Stühle/Hocker (k je Seite, dazu an
 * den Stirnseiten ends). Liefert die Zahl der Sitzplätze.
 */
export function seatSides(K, fl, room, tbl, seatT, k, opt = {}) {
  if (!K.known(seatT)) return 0;
  const [tw, th] = K.sizeOf(tbl.t).map((q) => q * (tbl.s || 1));
  const [sw, sh] = K.sizeOf(seatT);
  const a = ((tbl.rot || 0) * Math.PI) / 180;
  const [ux, uy, vx, vy] = [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a)];
  let seats = 0;
  const at = (u, v, rot, t = seatT) => K.put(fl, t, tbl.x + ux * u + vx * v, tbl.y + uy * u + vy * v, rot, { room, group: opt.group, pad: 1, walk: opt.walk });
  for (const sg of opt.sides || [-1, 1]) {
    if (seatT === 'bench') {
      const v = sg * (th / 2 - 3 + sh / 2 + 2);
      if (at(K.P.rnd(-6, 6), v + sg * (K.P.R() < (opt.messy ?? 0.15) ? K.P.rnd(4, 10) : 0), tbl.rot || 0)) seats += Math.max(2, Math.round(tw / 75));
      continue;
    }
    for (let i = 0; i < k; i++) {
      const u = (i - (k - 1) / 2) * ((tw - 20) / Math.max(1, k));
      const out = K.P.R() < (opt.messy ?? 0.15) ? K.P.rnd(6, 14) : 0;
      const v = sg * (th / 2 - 3 + sw / 2 + 1 + out);
      if (at(u + K.P.rnd(-4, 4), v, (tbl.rot || 0) + (sg > 0 ? 180 : 0) + (out ? K.P.rnd(-25, 25) : K.P.rnd(-5, 5)))) seats++;
    }
  }
  for (const sg of opt.ends || []) {
    const u = sg * (tw / 2 - 3 + sw / 2 + 1);
    if (at(u, 0, (tbl.rot || 0) + (sg > 0 ? 90 : 270))) seats++;
  }
  return seats;
}

/**
 * Tischgruppe an (x, y): type 'round' | 'big' | 'long' | 'square' | 'pair' | 'kitchen'. Stellt Tisch und Sitze; bleiben
 * zu wenige Sitze, wird alles zurückgenommen. halo: Abstand zu anderen Gruppen (px). Liefert { seats, table } oder null.
 */
export function tableGroup(K, fl, room, type, x, y, rot, opt = {}) {
  const T = { round: 'tableRound', big: 'tableBig', long: 'longTable', square: 'tableSquare', pair: 'tableSquare', kitchen: 'kitchenTable', barrel: 'barrel' }[type];
  if (!K.known(T)) return null;
  const g = K.group();
  // Umriss der ganzen Gruppe samt Sitzen und Abstand: darf nichts anderes berühren
  const ts = opt.s ?? { round: 0.82, big: 0.86, square: 0.86, pair: 0.8 }[type] ?? 1;
  const [tw0, th0] = K.sizeOf(T);
  const [tw, th] = [tw0 * ts, th0 * ts];
  const halo = opt.halo ?? 30;
  const seatT = opt.seat || { round: 'stool', big: 'chair', long: 'bench', kitchen: 'stool', barrel: 'stool' }[type] || 'chair';
  const sd = seatT === 'bench' ? 28 : K.sizeOf(seatT)[0];
  const ring = tw / 2 - 3 + sd + 6;
  const ext = type === 'long' ? [tw / 2, th / 2 - 3 + sd + 8] : type === 'round' || type === 'big' || type === 'barrel' ? [ring, ring] : type === 'pair' ? [tw / 2 + sd + 6, th / 2 + 2] : type === 'kitchen' ? [tw / 2 + 2, th / 2 + sd + 6] : [tw / 2 - 3 + (opt.ends?.length ? sd + 6 : 2), th / 2 - 3 + sd + 6];
  // halo: Abstand zwischen den Umrissen zweier Gruppen (px); gespeichert wird der bloße Umriss
  const hq = { x, y, hw: ext[0], hh: ext[1], rot };
  const why = (k) => (K.dbg && (K.dbg[k] = (K.dbg[k] || 0) + 1), null);
  if (fl.fp.some((f) => f.solid && f.halo && obbHit(hq, f.halo, halo))) return why('halo');
  // auch nicht zu dicht an feste Stücke (Tresen, Kamin), damit man herumgehen kann
  if (!insideRect({ ...hq, hw: ext[0] + 4, hh: ext[1] + 4 }, room, 6)) return why('inside');
  const tbl = K.put(fl, T, x, y, rot, { room, group: g, pad: Math.min(20, halo / 2), m: 12, s: ts });
  if (!tbl) return why('table');
  const f = fl.fp[fl.fp.length - 1];
  f.halo = hq;
  let seats = 0;
  const messy = opt.messy;
  if (type === 'round') seats = seatRing(K, fl, room, tbl, seatT, opt.n ?? (K.P.R() < 0.4 ? 3 : 4), { group: g, messy });
  else if (type === 'big') seats = seatRing(K, fl, room, tbl, seatT, opt.n ?? 5, { group: g, messy });
  else if (type === 'barrel') seats = seatRing(K, fl, room, tbl, seatT, opt.n ?? (K.P.R() < 0.5 ? 2 : 3), { group: g, messy });
  else if (type === 'long') seats = seatSides(K, fl, room, tbl, opt.seat || 'bench', 1, { group: g, messy, sides: opt.sides });
  else if (type === 'square') seats = seatSides(K, fl, room, tbl, opt.seat || 'chair', 1, { group: g, messy, sides: opt.sides, ends: opt.ends ?? (K.P.R() < 0.5 ? [-1, 1] : []) });
  else if (type === 'pair') seats = seatSides(K, fl, room, tbl, opt.seat || 'chair', 1, { group: g, messy, sides: opt.sides });
  else if (type === 'kitchen') seats = seatSides(K, fl, room, tbl, opt.seat || 'stool', 1, { group: g, messy, sides: opt.sides ?? [K.P.R() < 0.5 ? -1 : 1], ends: [] });
  if (seats < (opt.min ?? 2)) {
    K.remove(fl, tbl);
    return why('seats');
  }
  return { seats, table: tbl, group: g };
}

/** Fenster in die Außenwände eines Raums: etwa alle step Felder, nicht in Ecken, nicht vor hohen Stücken oder Türen. */
export function addWindows(K, fl, room, sides, step = 3, isOutside = () => true) {
  for (const side of sides) {
    const n = Math.round(K.sideLen(room, side) / C);
    if (n < 2) continue;
    const off = Math.floor(K.P.R() * Math.min(step, Math.max(1, n - 2)));
    for (let k = 1 + off; k < n - 1 || (n <= 3 && k < n); k += step) {
      const u = k * C + C / 2;
      const [x, y] = K.wallPt(room, side, u, 0);
      const [ox, oy] = K.wallPt(room, side, u, -20);
      if (!isOutside(ox, oy)) continue;
      if (fl.openings.some((q) => Math.hypot(q.x - x, q.y - y) < 100)) continue;
      // nicht hinter hohen Stücken an dieser Wand
      const probe = { x, y, hw: 34, hh: 34, rot: 0 };
      if (fl.fp.some((f) => ((f.solid && TALL.has(f.obj.t)) || WALL_HUNG.has(f.obj.t)) && obbHit(probe, f, 0))) continue;
      fl.openings.push({ id: K.o.uid(), k: 'window', x: Math.round(x), y: Math.round(y), a: side % 2 ? 1.571 : 0, w: 56 });
    }
  }
}

/**
 * Laufwege freihalten: zwischen den gegebenen Feldern den kürzesten Weg (ohne Wände zu kreuzen, außer an Türen) suchen
 * und alle Felder darauf reservieren. Felder mit festen Stücken sind teuer, aber nicht verboten.
 */
export function reservePaths(K, fl, cols, rows, pts, { outside = false, net: start = [] } = {}) {
  if (pts.length + start.length < 2) return;
  // Wegenetz als Baum: jeder Punkt schließt auf dem günstigsten, möglichst geraden Weg an das schon bestehende Netz an
  const g = walkGrid(fl, cols, rows, { outside });
  const cost = (i, j) => (!g.open(i, j) ? 40 : fl.walk.has(`${i},${j}`) ? 0.55 : 1);
  const net = new Set([`${pts[0][0]},${pts[0][1]}`, ...start.map(([i, j]) => `${i},${j}`)]);
  const rest = pts.slice(1).sort((p, q) => Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]) - Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1]));
  K.reserve(fl, ...pts[0]);
  for (const b of rest) {
    if (net.has(`${b[0]},${b[1]}`)) continue;
    const path = routeTo(g, b, net, cost, 0.8);
    if (!path) continue;
    for (const [i, j] of path) {
      K.reserve(fl, i, j);
      net.add(`${i},${j}`);
    }
  }
}

/** Felder innen vor den Türen eines Raums (px-Raum, Öffnungen des Stockwerks). */
export function roomDoorCells(fl, room) {
  const out = [];
  for (const q of fl.openings) {
    if (q.k === 'window') continue;
    for (const [i, j] of doorCells(q)) {
      const x = i * C + C / 2;
      const y = j * C + C / 2;
      if (x > room.x && x < room.x + room.w && y > room.y && y < room.y + room.h) out.push([i, j]);
    }
  }
  return out;
}

/**
 * Allgemeiner Raumeinrichter. spec: { wall: [[t, n, opt]], corner: [[t, n]], center: [[t, n, opt]], rug: t } –
 * Wandstücke an freie Wandstellen (zufällig, verteilt), Eckstücke als Gruppen in Ecken, Mittelstücke frei. Vorher die
 * Wege zwischen den Türen freihalten.
 */
export function fillRoom(K, fl, room, spec, opt = {}) {
  const P = K.P;
  const placed = [];
  const sides = opt.sides || [0, 1, 2, 3];
  if (spec.rug && K.known(spec.rug)) {
    const [w, h] = K.sizeOf(spec.rug);
    const rot = room.w >= room.h ? 0 : 90;
    const fitW = rot ? room.h : room.w;
    const fitH = rot ? room.w : room.h;
    const s = Math.min(1, (fitW - 60) / w, (fitH - 60) / h);
    if (s > 0.55) K.put(fl, spec.rug, room.x + room.w / 2 + P.rnd(-10, 10), room.y + room.h / 2 + P.rnd(-10, 10), rot, { room, s, flat: true });
  }
  const wallTry = (t, o2 = {}) => {
    const [w] = K.sizeOf(t);
    for (let k = 0; k < 40; k++) {
      const side = o2.side ?? sides[Math.floor(P.R() * sides.length)];
      const len = K.sideLen(room, side);
      if (len < w * (o2.s ?? 1) + 20) continue;
      // auf halbe Felder gerastet: ruhiger
      const u = Math.round(P.rnd((w * (o2.s ?? 1)) / 2 + 10, len - (w * (o2.s ?? 1)) / 2 - 10) / 17.5) * 17.5;
      const obj = K.against(fl, room, side, u, t, { ...o2, low: o2.low ?? !TALL.has(t) });
      if (obj) return obj;
    }
    return null;
  };
  for (const [t, n, o2 = {}] of spec.wall || []) {
    for (let i = 0; i < n; i++) {
      // Begleiter (opt.with, Stuhl vor dem Schreibtisch) stellt K.against selbst
      const obj = wallTry(t, o2);
      if (!obj) break;
      placed.push(obj);
    }
  }
  const hot = shuffle(P, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  for (const [t, n] of spec.corner || []) {
    const [w, h] = K.sizeOf(t);
    for (let i = 0; i < n; i++) {
      let ok = null;
      for (let k = 0; k < 30 && !ok; k++) {
        const [cx, cy] = hot[(i + Math.floor(k / 6)) % (opt.hot ?? 3)];
        const reach = 10 + k * 5;
        const x = cx ? room.x + room.w - 9 - w / 2 - P.rnd(0, reach) : room.x + 9 + w / 2 + P.rnd(0, reach);
        const y = cy ? room.y + room.h - 9 - h / 2 - P.rnd(0, reach) : room.y + 9 + h / 2 + P.rnd(0, reach);
        ok = K.put(fl, t, x, y, Math.floor(P.R() * 4) * 90 + P.rnd(-10, 10), { room });
      }
      if (ok) placed.push(ok);
    }
  }
  for (const [t, n, o2 = {}] of spec.center || []) {
    for (let i = 0; i < n; i++) {
      let ok = null;
      for (let k = 0; k < 40 && !ok; k++) {
        const x = room.x + room.w / 2 + (k ? P.rnd(-0.35, 0.35) * room.w : 0);
        const y = room.y + room.h / 2 + (k ? P.rnd(-0.35, 0.35) * room.h : 0);
        if (o2.group) ok = tableGroup(K, fl, room, o2.group, x, y, (room.w >= room.h ? 0 : 90) + (k % 2 ? 90 : 0) + P.rnd(-5, 5), { ...o2, halo: o2.halo ?? 10, min: o2.min ?? 1, s: o2.s ?? (k > 20 ? 0.8 : undefined) })?.table;
        else ok = K.put(fl, t, x, y, (o2.rot ?? (room.w >= room.h ? 0 : 90)) + P.rnd(-6, 6), { room, m: 30 });
      }
      if (ok) placed.push(ok);
    }
  }
  return placed;
}

/** Kleinkram auf einen Tisch legen (Krüge, Teller, Würfel): an eine zufällige Stelle der Tischplatte. */
export function onTable(K, fl, tbl, t, opt = {}) {
  if (!K.known(t) || !tbl) return null;
  const [tw, th] = K.sizeOf(tbl.t);
  const [w, h] = K.sizeOf(t);
  const a = ((tbl.rot || 0) * Math.PI) / 180;
  const round = /Round|Big/.test(tbl.t);
  for (let k = 0; k < 8; k++) {
    let u;
    let v;
    if (round) {
      const rr = Math.max(0, (tw * (tbl.s || 1)) / 2 - Math.max(w, h) / 2 - 8) * Math.sqrt(K.P.R());
      const b = K.P.rnd(0, 6.283);
      [u, v] = [Math.cos(b) * rr, Math.sin(b) * rr];
    } else {
      u = K.P.rnd(-1, 1) * Math.max(0, (tw * (tbl.s || 1)) / 2 - w / 2 - 8);
      v = K.P.rnd(-1, 1) * Math.max(0, (th * (tbl.s || 1)) / 2 - h / 2 - 8);
    }
    const x = tbl.x + u * Math.cos(a) - v * Math.sin(a);
    const y = tbl.y + u * Math.sin(a) + v * Math.cos(a);
    const q = K.foot(t, x, y, 0, 1);
    if (fl.fp.some((f) => !f.solid && f.obj !== tbl && obbHit(q, f, 0) && f.top)) continue;
    const obj = K.put(fl, t, x, y, (tbl.rot || 0) + K.P.rnd(-40, 40), { top: true, force: true, ...opt });
    if (obj) fl.fp[fl.fp.length - 1].top = true;
    return obj;
  }
  return null;
}

/** Lagerreihen im Raum: Fassgestelle, Kistenstapel, Fässer Rücken an Rücken, dazwischen Gänge (Laufwege bleiben frei). */
export function storageRows(K, fl, r, types = ['barrelRack', 'crateStack', 'barrel']) {
  const P = K.P;
  const vertical = r.h > r.w;
  const n = Math.floor(((vertical ? r.w : r.h) / C - 2) / 3);
  for (let k = 0; k < n; k++) {
    const off = (k + 1) * ((vertical ? r.w : r.h) / (n + 1));
    for (let u = 1.6 * C; u < (vertical ? r.h : r.w) - 1.4 * C; u += 1.85 * C) {
      const q = P.R();
      const t = q < 0.55 ? types[0] : q < 0.85 ? types[1] : types[2];
      const [x, y] = vertical ? [r.x + off, r.y + u] : [r.x + u, r.y + off];
      K.put(fl, t, x, y, (vertical ? 90 : 0) + P.rnd(-4, 4), { room: r, pad: 2, m: 40 });
    }
  }
}

export { TALL, box };
