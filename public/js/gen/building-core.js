// Kartenbauer, Generator „building“: Grundbausteine. Räume im Feldraster, Türen und Fenster genau auf Feldkanten,
// Trennwände zwischen aneinanderstoßenden Räumen, Gegenstände stellen ohne Überlappung (gedrehte Rechtecke), frei zu
// haltende Laufwege (ganze Felder) und die Prüfung, ob alle Türen zu Fuß erreichbar sind. Reine Rechnung ohne DOM.
import { CELL } from '../mb-geom.js';

export const C = CELL;
/** Liegt flach unter allem (Teppich, Falltür, Pfütze): zählt nie als Hindernis. */
export const FLAT = new Set(['rug', 'rugRound', 'trapdoor', 'candles', 'hatch', 'puddle', 'net', 'spill', 'stairs', 'stairsWood', 'spiral', 'glyph', 'magicCircle', 'chains', 'web', 'bones', 'flowers', 'field', 'mossPatch', 'bridge', 'crack', 'strawFloor', 'ladder', 'runner', 'dais', 'burialSlab', 'boardwalk']);
/** Kleinkram, der auf Tischen und Theken liegt: darf dort überlappen. */
export const ON_TOP = new Set(['tankards', 'platter', 'cardsDice', 'lantern']);
/** Gegenstände an der Wand, die durch die Wand hindurch nicht stören (ragen nicht in den Raum). */
export const WALL_THIN = new Set(['wallTorch', 'coatPegs', 'noticeBoard', 'innSign', 'curtain', 'wallBanner']);
/** Hängt an der Wand bzw. liegt an ihr (Netz): nie vor einem Fenster, einer Tür oder einem Durchgang. */
export const WALL_HUNG = new Set([...WALL_THIN, 'smithTools', 'net']);

/**
 * Liste zufällig mischen (Fisher–Yates, in place) mit der Zufallsquelle des Laufs. Nie mit einem zufälligen Vergleich
 * sortieren: das Ergebnis hinge vom Sortierverfahren des Browsers ab, derselbe Startwert gäbe je Browser eine andere Karte.
 */
export function shuffle(P, a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(P.R() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const rad = (d) => (d * Math.PI) / 180;
const cornersOf = (q, pad = 0) => {
  const c = Math.cos(rad(q.rot || 0));
  const s = Math.sin(rad(q.rot || 0));
  const hw = q.hw + pad;
  const hh = q.hh + pad;
  return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([u, v]) => [q.x + u * c - v * s, q.y + u * s + v * c]);
};
export { cornersOf };

/** Überlappen sich zwei gedrehte Rechtecke { x, y, hw, hh, rot }? pad vergrößert beide (Abstand). */
export function obbHit(a, b, pad = 0) {
  if (Math.abs(a.x - b.x) > a.hw + a.hh + b.hw + b.hh + 2 * pad) return false;
  if (Math.abs(a.y - b.y) > a.hw + a.hh + b.hw + b.hh + 2 * pad) return false;
  const A = cornersOf(a, pad / 2);
  const P = cornersOf(b, pad / 2);
  for (const Q of [A, P]) {
    for (let i = 0; i < 2; i++) {
      const ax = Q[i + 1][0] - Q[i][0];
      const ay = Q[i + 1][1] - Q[i][1];
      let a0 = Infinity;
      let a1 = -Infinity;
      let b0 = Infinity;
      let b1 = -Infinity;
      for (const [x, y] of A) {
        const d = x * ax + y * ay;
        a0 = Math.min(a0, d);
        a1 = Math.max(a1, d);
      }
      for (const [x, y] of P) {
        const d = x * ax + y * ay;
        b0 = Math.min(b0, d);
        b1 = Math.max(b1, d);
      }
      if (a1 <= b0 || b1 <= a0) return false;
    }
  }
  return true;
}

/** Achsenparalleles Rechteck (Pixel) als gedrehtes Rechteck. */
export const box = (x, y, w, h) => ({ x: x + w / 2, y: y + h / 2, hw: w / 2, hh: h / 2, rot: 0 });
/** Liegen alle Ecken im Rechteck r (Pixel), m Abstand zum Rand? */
export const insideRect = (q, r, m = 0) => cornersOf(q).every(([x, y]) => x >= r.x + m - 0.5 && x <= r.x + r.w - m + 0.5 && y >= r.y + m - 0.5 && y <= r.y + r.h - m + 0.5);

/** Neues Stockwerk: Listen der Szene plus Belegung (fp), freie Laufwege (walk) und Raumangaben (info). */
export function newFloor(level) {
  return { level, rooms: [], walls: [], openings: [], objects: [], labels: [], cave: [], fp: [], walk: new Set(), info: new Map(), noWall: [], spans: [] };
}

/**
 * Werkzeugkasten für einen Generatorlauf. o: { uid, size, known }, P: Zufallsquelle aus rng(), dims() → [Breite,
 * Höhe] der Karte in px (steht erst fest, wenn das Gelände geplant ist).
 */
export function kit(o, P, dims) {
  const known = o.known || (() => true);
  const sizeOf = (t) => (known(t) ? o.size(t) : [60, 60]);
  const K = { o, P, known, sizeOf };
  let group = 0;
  K.group = () => ++group;
  /** Grundfläche eines Gegenstands (die Zeichnungen haben 3 px Rand). */
  K.foot = (t, x, y, rot = 0, s = 1, dims) => {
    const [w, h] = dims || sizeOf(t);
    return { x, y, hw: Math.max(2, (w * s) / 2 - 3), hh: Math.max(2, (h * s) / 2 - 3), rot };
  };
  /** Kollidiert die Grundfläche mit Belegtem, mit freizuhaltenden Feldern oder liegt sie nicht im Raum? */
  K.blocked = (fl, q, opt = {}) => {
    const [W, H] = dims();
    if (opt.room && !insideRect(q, opt.room, opt.m ?? 9)) return 'room';
    if (!opt.room && !insideRect(q, { x: 0, y: 0, w: W, h: H }, opt.edge ?? 6)) return 'map';
    if (opt.out) {
      // draußen: nicht in einem Gebäude (mit etwas Abstand zur Wand)
      for (const r of fl.rooms) if (!r.open && obbHit(q, box(r.x, r.y, r.w, r.h), 2 * (opt.wallGap ?? 12))) return 'house';
    }
    for (const f of fl.fp) if (f.solid && obbHit(q, f, opt.pad ?? 2)) return 'obj';
    if (opt.walk !== false) {
      const cs = cornersOf(q);
      const xs = cs.map((c) => c[0]);
      const ys = cs.map((c) => c[1]);
      for (let i = Math.floor(Math.min(...xs) / C); i <= Math.floor(Math.max(...xs) / C); i++) {
        for (let j = Math.floor(Math.min(...ys) / C); j <= Math.floor(Math.max(...ys) / C); j++) {
          if (fl.walk.has(`${i},${j}`) && obbHit(q, { x: i * C + C / 2, y: j * C + C / 2, hw: C / 2 - 7, hh: C / 2 - 7, rot: 0 })) return 'walk';
        }
      }
    }
    if (opt.avoid) for (const a of opt.avoid) if (obbHit(q, a, 0)) return 'avoid';
    return null;
  };
  /**
   * Gegenstand stellen. opt: s, v, room (Rechteck, in dem er stehen muss), m (Abstand zum Raumrand), out (draußen),
   * flat (liegt flach, prüft nur den Raum), top (liegt auf etwas), walk:false (darf auf Laufwege), pad, group, anchor,
   * dims ([w, h] statt der Katalog-Größe), force (ohne jede Prüfung). Liefert das Objekt oder null.
   */
  K.put = (fl, t, x, y, rot = 0, opt = {}) => {
    if (!known(t)) return null;
    const s = opt.s ?? 1;
    rot = ((Math.round(rot) % 360) + 360) % 360;
    const q = K.foot(t, x, y, rot, s, opt.dims);
    const [W, H] = dims();
    const flat = opt.flat ?? FLAT.has(t);
    const top = opt.top ?? ON_TOP.has(t);
    if (!opt.force) {
      if (flat || top) {
        if (opt.room && !insideRect(q, opt.room, opt.m ?? 8)) return null;
        if (!opt.room && !insideRect(q, { x: 0, y: 0, w: W, h: H }, 4)) return null;
        if (flat && opt.clear) for (const f of fl.fp) if (f.solid && obbHit(q, f, 0)) return null;
      } else if (K.blocked(fl, q, opt)) return null;
    }
    const obj = { id: o.uid(), t, x: Math.round(x), y: Math.round(y), rot, s: Math.round(s * 100) / 100, v: opt.v ?? Math.floor(P.R() * 1e6) };
    if (!obj.rot) delete obj.rot;
    fl.objects.push(obj);
    fl.fp.push({ ...q, obj, solid: !(flat || top) && !opt.ghost, group: opt.group || 0, anchor: !!opt.anchor });
    return obj;
  };
  /** Gegenstand wieder entfernen (mit allen seines Gruppenstücks, wenn group). */
  K.remove = (fl, obj) => {
    const f = fl.fp.find((q) => q.obj === obj);
    const gone = f?.group ? fl.fp.filter((q) => q.group === f.group) : [f].filter(Boolean);
    // was auf einem entfernten Tisch lag (Krüge, Teller, Würfel, Laterne), geht mit
    for (const g of gone.slice()) {
      if (!g.solid) continue;
      for (const q of fl.fp) if (q.top && !gone.includes(q) && obbHit({ x: q.x, y: q.y, hw: 1, hh: 1, rot: 0 }, g)) gone.push(q);
    }
    for (const g of gone) {
      fl.fp.splice(fl.fp.indexOf(g), 1);
      const i = fl.objects.indexOf(g.obj);
      if (i >= 0) fl.objects.splice(i, 1);
    }
    return gone.length;
  };
  /** Drehung eines Wandstücks: Rücken zur Wand. Seiten 0 oben, 1 rechts, 2 unten, 3 links. */
  K.sideRot = (side) => [0, 90, 180, 270][side];
  /** Punkt an der Innenseite einer Wand: u = Lage längs der Wand (px ab Raumecke), d = Abstand in den Raum. */
  K.wallPt = (room, side, u, d) => {
    if (side === 0) return [room.x + u, room.y + d];
    if (side === 2) return [room.x + u, room.y + room.h - d];
    if (side === 1) return [room.x + room.w - d, room.y + u];
    return [room.x + d, room.y + u];
  };
  K.sideLen = (room, side) => (side % 2 ? room.h : room.w);
  /**
   * Stück mit dem Rücken an die Wand stellen. u = Mitte längs der Wand (px ab Raumecke), gap = Abstand zur Wandlinie.
   * Hohe Stücke nicht vor Fenster (opt.low erlaubt es). Liefert das Objekt oder null.
   */
  K.against = (fl, room, side, u, t, opt = {}) => {
    if (!known(t)) return null;
    const [w, h] = opt.dims || sizeOf(t);
    const s = opt.s ?? 1;
    const gap = opt.gap ?? 8;
    const d = gap + (h * s) / 2 - 3;
    const [x, y] = K.wallPt(room, side, u, d);
    const [wx, wy] = K.wallPt(room, side, u, 0);
    if (WALL_HUNG.has(t) || opt.hung) {
      // Wandstück: die Öffnungen auf derselben Wandlinie dürfen sich längs der Wand nicht mit ihm überschneiden
      const along = side % 2 ? 1 : 0;
      for (const q of [...fl.openings, ...(fl.spans || [])]) {
        if ((side % 2 ? 1 : 0) !== (q.a ? 1 : 0) || Math.abs(along ? q.x - wx : q.y - wy) > 4) continue;
        if (Math.abs(along ? q.y - wy : q.x - wx) < (w * s) / 2 + q.w / 2 + 4) return null;
      }
    } else if (!opt.low) {
      for (const q of fl.openings) if (q.k === 'window' && Math.hypot(q.x - wx, q.y - wy) < (w * s) / 2 + 30) return null;
    }
    const obj = K.put(fl, t, x, y, K.sideRot(side) + (opt.turn || 0), { ...opt, room: opt.room ?? room, m: opt.m ?? Math.min(gap, 6) });
    if (obj && opt.with) {
      // Begleiter vor dem Stück (Stuhl vor dem Schreibtisch)
      const a = ((obj.rot || 0) * Math.PI) / 180;
      const dd = h / 2 + 22;
      K.put(fl, opt.with, obj.x - Math.sin(a) * dd, obj.y + Math.cos(a) * dd, (obj.rot || 0) + 180 + P.rnd(-15, 15), { room: opt.room ?? room });
    }
    return obj;
  };
  /** Feld (i, j) als Laufweg freihalten. */
  K.reserve = (fl, i, j) => fl.walk.add(`${i},${j}`);
  K.reserveRect = (fl, i0, j0, i1, j1) => {
    for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) K.reserve(fl, i, j);
  };
  /** Ist das Feld frei von festen Gegenständen? */
  K.cellFree = (fl, i, j, shrink = 8) => {
    const q = { x: i * C + C / 2, y: j * C + C / 2, hw: C / 2 - shrink, hh: C / 2 - shrink, rot: 0 };
    return !fl.fp.some((f) => f.solid && obbHit(q, f));
  };
  return K;
}

// --- Räume, Wände, Öffnungen (alle Maße der Pläne in Feldern) ---------------------------------------------------------

/** Rechteckiger Raum in Feldern. extra: { open, timber, ruin, name }. */
export function addRoom(fl, uid, x, y, w, h, floor, extra = {}) {
  const r = { id: uid(), k: 'rect', x: x * C, y: y * C, w: w * C, h: h * C, floor };
  if (extra.open) r.open = true;
  if (extra.timber) r.timber = true;
  fl.rooms.push(r);
  fl.info.set(r.id, { name: extra.name || '', ...extra });
  return r;
}

/** Runder Raum (Mittelpunkt und Radius in Feldern). */
export function addRound(fl, uid, cx, cy, r, floor, extra = {}) {
  const q = { id: uid(), k: 'circle', cx: cx * C, cy: cy * C, r: r * C, floor };
  fl.rooms.push(q);
  fl.info.set(q.id, { name: extra.name || '', ...extra });
  return q;
}

/** Gemeinsame Kante zweier Rechteckräume (px) oder null. */
export function sharedEdge(a, b) {
  if (a.k !== 'rect' || b.k !== 'rect') return null;
  const near = (u, v) => Math.abs(u - v) < 1;
  const y0 = Math.max(a.y, b.y);
  const y1 = Math.min(a.y + a.h, b.y + b.h);
  const x0 = Math.max(a.x, b.x);
  const x1 = Math.min(a.x + a.w, b.x + b.w);
  if ((near(a.x + a.w, b.x) || near(b.x + b.w, a.x)) && y1 - y0 >= C - 1) {
    const x = near(a.x + a.w, b.x) ? b.x : a.x;
    return { x1: x, y1: y0, x2: x, y2: y1 };
  }
  if ((near(a.y + a.h, b.y) || near(b.y + b.h, a.y)) && x1 - x0 >= C - 1) {
    const y = near(a.y + a.h, b.y) ? b.y : a.y;
    return { x1: x0, y1: y, x2: x1, y2: y };
  }
  return null;
}

/**
 * Trennwände zwischen allen sich berührenden geschlossenen Räumen eines Stockwerks. fl.noWall: Paare [a, b] ohne Wand
 * (offener Übergang, z. B. Erker zum Schankraum). kind(a, b) → 'wood' | 'stone'.
 */
export function innerWalls(fl, uid, kind = () => 'wood') {
  const rooms = fl.rooms.filter((r) => !r.open && r.k === 'rect');
  const open = (a, b) => fl.noWall.some(([p, q]) => (p === a && q === b) || (p === b && q === a));
  fl.walled ||= new Set();
  for (let i = 0; i < rooms.length; i++) {
    for (let j = i + 1; j < rooms.length; j++) {
      const key = [rooms[i].id, rooms[j].id].sort().join('|');
      if (open(rooms[i], rooms[j]) || fl.walled.has(key)) continue;
      fl.walled.add(key);
      const e = sharedEdge(rooms[i], rooms[j]);
      if (e) fl.walls.push({ id: uid(), ...e, kind: kind(rooms[i], rooms[j]) });
    }
  }
}

/** Raum eines Stockwerks, in dem der Punkt liegt (geschlossene zuerst). */
export function roomAtPt(fl, x, y, m = 0) {
  return fl.rooms.find((r) => !r.open && (r.k === 'rect' ? x > r.x + m && x < r.x + r.w - m && y > r.y + m && y < r.y + r.h - m : Math.hypot(x - r.cx, y - r.cy) < r.r - m)) || null;
}

/**
 * Tür auf einer Feldkante: (i, j) = Feld innen, side = Wandseite dieses Feldes (0 oben …). Hält die Felder davor und
 * dahinter als Laufweg frei. k: 'door' | 'secret' | 'gate' | 'window'. Gibt die Öffnung zurück.
 */
export function cellDoor(K, fl, i, j, side, k = 'door', w = 70) {
  const [x, y] = side === 0 ? [i * C + C / 2, j * C] : side === 2 ? [i * C + C / 2, (j + 1) * C] : side === 1 ? [(i + 1) * C, j * C + C / 2] : [i * C, j * C + C / 2];
  const q = { id: K.o.uid(), k, x, y, a: side % 2 ? 1.571 : 0, w };
  // ein Tor (zwei Felder) sitzt auf der Feldgrenze zum Nachbarn längs der Wand
  if (w > 100) {
    if (side % 2) q.y += C / 2;
    else q.x += C / 2;
  }
  fl.openings.push(q);
  if (k !== 'window') {
    const [di, dj] = [[0, -1], [1, 0], [0, 1], [-1, 0]][side];
    const along = w > 100 ? (side % 2 ? [[0, 0], [0, 1]] : [[0, 0], [1, 0]]) : [[0, 0]];
    for (const [ai, aj] of along) {
      K.reserve(fl, i + ai, j + aj);
      K.reserve(fl, i + ai + di, j + aj + dj);
    }
  }
  return q;
}

/** Steht an der Stelle (px) schon eine Öffnung (näher als min)? */
export const openingNear = (fl, x, y, min = 84) => fl.openings.some((q) => Math.hypot(q.x - x, q.y - y) < min);

// --- Laufwege -----------------------------------------------------------------------------------------------------------

/**
 * Raster der Begehbarkeit eines Stockwerks in ganzen Feldern: Wände (Raumränder, Trennwände) sperren Übergänge außer
 * an Türen; feste Gegenstände sperren Felder. outside: draußen begehbar (Erdgeschoss). Liefert { cols, rows, open(i, j),
 * pass(i, j, di, dj) }.
 */
export function walkGrid(fl, cols, rows, { outside = true, ignore = null } = {}) {
  const owner = new Int32Array(cols * rows).fill(-1);
  const closed = fl.rooms.filter((r) => !r.open);
  closed.forEach((r, k) => {
    if (r.k === 'circle') {
      for (let j = Math.floor((r.cy - r.r) / C); j <= Math.floor((r.cy + r.r) / C); j++) {
        for (let i = Math.floor((r.cx - r.r) / C); i <= Math.floor((r.cx + r.r) / C); i++) {
          if (i >= 0 && j >= 0 && i < cols && j < rows && Math.hypot(i * C + C / 2 - r.cx, j * C + C / 2 - r.cy) < r.r) owner[j * cols + i] = k;
        }
      }
      return;
    }
    for (let j = Math.round(r.y / C); j < Math.round((r.y + r.h) / C); j++) for (let i = Math.round(r.x / C); i < Math.round((r.x + r.w) / C); i++) if (i >= 0 && j >= 0 && i < cols && j < rows) owner[j * cols + i] = k;
  });
  // Wandkanten: 'h,i,j' = waagrechte Kante oberhalb von Feld (i, j); 'v,i,j' = senkrechte Kante links davon
  const wallE = new Set();
  for (const w of fl.walls) {
    if (Math.abs(w.x1 - w.x2) < 1) {
      const i = Math.round(w.x1 / C);
      for (let j = Math.floor(Math.min(w.y1, w.y2) / C + 0.01); j < Math.ceil(Math.max(w.y1, w.y2) / C - 0.01); j++) wallE.add(`v,${i},${j}`);
    } else if (Math.abs(w.y1 - w.y2) < 1) {
      const j = Math.round(w.y1 / C);
      for (let i = Math.floor(Math.min(w.x1, w.x2) / C + 0.01); i < Math.ceil(Math.max(w.x1, w.x2) / C - 0.01); i++) wallE.add(`h,${i},${j}`);
    }
  }
  const doorE = new Set();
  for (const q of fl.openings) {
    if (q.k === 'window') continue;
    const n = Math.max(1, Math.round(q.w / C));
    for (let k = 0; k < n; k++) {
      const off = (k - (n - 1) / 2) * C;
      if (q.a) doorE.add(`v,${Math.round(q.x / C)},${Math.floor((q.y + off) / C)}`);
      else doorE.add(`h,${Math.floor((q.x + off) / C)},${Math.round(q.y / C)}`);
    }
  }
  const blockedCell = new Uint8Array(cols * rows);
  for (const f of fl.fp) {
    if (!f.solid || (ignore && ignore(f))) continue;
    const cs = cornersOf(f);
    const xs = cs.map((c) => c[0]);
    const ys = cs.map((c) => c[1]);
    for (let i = Math.max(0, Math.floor(Math.min(...xs) / C)); i <= Math.min(cols - 1, Math.floor(Math.max(...xs) / C)); i++) {
      for (let j = Math.max(0, Math.floor(Math.min(...ys) / C)); j <= Math.min(rows - 1, Math.floor(Math.max(...ys) / C)); j++) {
        if (obbHit(f, { x: i * C + C / 2, y: j * C + C / 2, hw: C / 2 - 8, hh: C / 2 - 8, rot: 0 })) blockedCell[j * cols + i] = 1;
      }
    }
  }
  const inMap = (i, j) => i >= 0 && j >= 0 && i < cols && j < rows;
  const open = (i, j) => inMap(i, j) && !blockedCell[j * cols + i] && (outside || owner[j * cols + i] >= 0);
  const pass = (i, j, di, dj) => {
    const a = owner[j * cols + i];
    const b = owner[(j + dj) * cols + (i + di)];
    const key = di ? `v,${i + Math.max(0, di)},${j}` : `h,${i},${j + Math.max(0, dj)}`;
    if (doorE.has(key)) return true;
    if (wallE.has(key)) return false;
    if (a !== b && (a < 0 || b < 0)) return false; // Außenwand
    return true;
  };
  return { cols, rows, open, pass, owner, blockedCell };
}

/** Breitensuche ab Feld (i0, j0): Menge der erreichbaren Felder ('i,j'). */
export function reach(g, i0, j0) {
  const seen = new Set([`${i0},${j0}`]);
  const q = [[i0, j0]];
  while (q.length) {
    const [i, j] = q.shift();
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di;
      const nj = j + dj;
      const k = `${ni},${nj}`;
      if (seen.has(k) || !g.open(ni, nj) || !g.pass(i, j, di, dj)) continue;
      seen.add(k);
      q.push([ni, nj]);
    }
  }
  return seen;
}

/** Kleiner Binärheap (Kosten, Wert) für die Wegsuche. */
function heap() {
  const k = [];
  const v = [];
  return {
    get size() {
      return k.length;
    },
    push(c, x) {
      let i = k.length;
      k.push(c);
      v.push(x);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (k[p] <= c) break;
        k[i] = k[p];
        v[i] = v[p];
        i = p;
      }
      k[i] = c;
      v[i] = x;
    },
    pop() {
      const c0 = k[0];
      const x0 = v[0];
      const c = k.pop();
      const x = v.pop();
      if (k.length) {
        let i = 0;
        for (;;) {
          let m = 2 * i + 1;
          if (m >= k.length) break;
          if (m + 1 < k.length && k[m + 1] < k[m]) m++;
          if (k[m] >= c) break;
          k[i] = k[m];
          v[i] = v[m];
          i = m;
        }
        k[i] = c;
        v[i] = x;
      }
      return [c0, x0];
    },
  };
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/**
 * Günstigster Weg (Felder) von a zu einem der Ziele (Menge 'i,j'); cost(i, j) > 1 macht Felder teurer, Infinity sperrt.
 * turn: Aufschlag je Richtungswechsel (gerade Wege mit wenigen Knicken). Liefert [[i, j] …] oder null.
 */
export function routeTo(g, a, targets, cost = () => 1, turn = 0.6) {
  const n = g.cols * g.rows * 5;
  const dist = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const h = heap();
  const s0 = (a[1] * g.cols + a[0]) * 5 + 4;
  dist[s0] = 0;
  h.push(0, s0);
  while (h.size) {
    const [d, st] = h.pop();
    if (d > dist[st]) continue;
    const c = Math.floor(st / 5);
    const dir = st % 5;
    const i = c % g.cols;
    const j = (c - i) / g.cols;
    if (targets.has(`${i},${j}`)) {
      const out = [];
      for (let q = st; q >= 0; q = prev[q]) {
        const cc = Math.floor(q / 5);
        out.unshift([cc % g.cols, Math.floor(cc / g.cols)]);
      }
      return out;
    }
    for (let k = 0; k < 4; k++) {
      const [di, dj] = DIRS[k];
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= g.cols || nj >= g.rows || !g.pass(i, j, di, dj)) continue;
      const cc = cost(ni, nj);
      if (!Number.isFinite(cc)) continue;
      const nd = d + cc + (dir !== 4 && dir !== k ? turn : 0);
      const ns = (nj * g.cols + ni) * 5 + k;
      if (nd < dist[ns]) {
        dist[ns] = nd;
        prev[ns] = st;
        h.push(nd, ns);
      }
    }
  }
  return null;
}

/** Kürzester Weg (Felder) von a nach b im Raster; cost(i, j) > 1 macht Felder teurer. Liefert [[i, j] …] oder null. */
export function route(g, a, b, cost = () => 1) {
  return routeTo(g, a, new Set([`${b[0]},${b[1]}`]), cost, 0);
}

/** Die beiden Felder einer Tür (innen/außen bzw. beidseits). */
export function doorCells(q) {
  if (q.a) {
    const i = Math.round(q.x / C);
    const j = Math.floor(q.y / C);
    return [[i - 1, j], [i, j]];
  }
  const i = Math.floor(q.x / C);
  const j = Math.round(q.y / C);
  return [[i, j - 1], [i, j]];
}
