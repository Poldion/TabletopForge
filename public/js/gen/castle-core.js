// Kartenbauer, Generatoren „castle“ und „tower“: Grundbausteine. Stockwerke als Listen der Szene, Räume, Mauern und
// Öffnungen mit Kennung, Gegenstände stellen ohne Überlappung (gedrehte Rechtecke) in Rechteck- und Rundräumen, nie
// ins massive Mauerwerk, frei zu haltende Flächen (Laufwege, Treppen, Türen), Treppen und Leitern, die auf zwei
// Stockwerken an derselben Stelle liegen, und das Drehen der fertigen Szene. Reine Rechnung ohne DOM.
import { CELL, massPolys, inMass, buildingOutline, openingDepth, wallSegments, wallThick, wallPoints, roomThick as roomThickOf } from '../mb-geom.js';
import { castleSize } from './castle-dims.js';

export const C = CELL;
export const HC = CELL / 2;

/** Liegt flach unter allem (Treppe, Falltür, Teppich, Loch): zählt nie als Hindernis. */
export const FLAT = new Set(['rug', 'rugRound', 'runner', 'dais', 'spiral', 'stoneFlight', 'stairsWood', 'ladder', 'trapdoor', 'hatch', 'glyph', 'magicCircle', 'candles', 'chains', 'bones', 'web', 'strawFloor', 'mossPatch', 'floorHole', 'oubliette', 'murderHoles', 'drawbridgePit', 'drawbridge', 'roofPlane', 'roofCone', 'millSails', 'boneScatter', 'puddle', 'spill', 'scree', 'leafPile', 'flowers', 'lightShaft', 'grating', 'rnPaving', 'crack', 'guano', 'walkway']);
/** Stellen, an denen man zwischen Stockwerken wechselt – liegen auf beiden Stockwerken an derselben Stelle. */
export const LINKS = new Set(['spiral', 'stoneFlight', 'stairsWood', 'ladder', 'trapdoor', 'hatch', 'oubliette', 'ropeLadder', 'floorHole']);
/** Steht nicht im Weg: flach, an der Wand hängend, Feuer und Rauch, Fallgitter im Torweg. */
export const SOFT = new Set([...FLAT, 'torch', 'banner', 'wallBanner', 'wallTorch', 'arrowSlit', 'siegeLadder', 'portcullisGrid', 'deckFire', 'fireLarge', 'smoke', 'walkway']);
/** Hängt an der Wand (darf sie berühren). */
const WALL_HUNG = new Set(['wallTorch', 'banner', 'wallBanner', 'torch', 'garderobe', 'arrowSlit', 'siegeLadder', 'ballista']);

/** Liste zufällig mischen (Fisher–Yates) mit der Zufallsquelle des Laufs – nie mit zufälligem Vergleich sortieren. */
export function shuffle(P, a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(P.R() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const rad = (d) => (d * Math.PI) / 180;
export const cornersOf = (q, pad = 0) => {
  const c = Math.cos(rad(q.rot || 0));
  const s = Math.sin(rad(q.rot || 0));
  const hw = q.hw + pad;
  const hh = q.hh + pad;
  return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([u, v]) => [q.x + u * c - v * s, q.y + u * s + v * c]);
};

/** Überlappen sich zwei gedrehte Rechtecke { x, y, hw, hh, rot }? pad vergrößert beide (Abstand). */
export function obbHit(a, b, pad = 0) {
  if (Math.abs(a.x - b.x) > a.hw + a.hh + b.hw + b.hh + 2 * pad) return false;
  if (Math.abs(a.y - b.y) > a.hw + a.hh + b.hw + b.hh + 2 * pad) return false;
  const A = cornersOf(a, pad / 2);
  const B = cornersOf(b, pad / 2);
  for (const Q of [A, B]) {
    for (let i = 0; i < 2; i++) {
      const ax = Q[i + 1][0] - Q[i][0];
      const ay = Q[i + 1][1] - Q[i][1];
      let a0 = Infinity;
      let a1 = -Infinity;
      let b0 = Infinity;
      let b1 = -Infinity;
      for (const [x, y] of A) (a0 = Math.min(a0, x * ax + y * ay)), (a1 = Math.max(a1, x * ax + y * ay));
      for (const [x, y] of B) (b0 = Math.min(b0, x * ax + y * ay)), (b1 = Math.max(b1, x * ax + y * ay));
      if (a1 <= b0 || b1 <= a0) return false;
    }
  }
  return true;
}
/** Achsenparalleles Rechteck (px) als gedrehtes Rechteck. */
export const box = (x, y, w, h) => ({ x: x + w / 2, y: y + h / 2, hw: w / 2, hh: h / 2, rot: 0 });
/** Liegt der Punkt im Raum (Rechteck oder Kreis), mindestens m vom Rand? */
export const inside = (r, x, y, m = 0) => (r.k === 'circle' ? Math.hypot(x - r.cx, y - r.cy) <= r.r - m + 0.5 : x >= r.x + m - 0.5 && x <= r.x + r.w - m + 0.5 && y >= r.y + m - 0.5 && y <= r.y + r.h - m + 0.5);
/** Winkel einer Öffnung auf −π/2 … π/2 bringen (so liegt die Zeichnung richtig herum). */
export function normA(a) {
  while (a > Math.PI / 2 + 1e-9) a -= Math.PI;
  while (a <= -Math.PI / 2 + 1e-9) a += Math.PI;
  return Math.round(a * 1000) / 1000;
}

/** Neues Stockwerk: Listen der Szene plus Belegung (fp: Grundflächen, keep: frei zu halten, links: Treppen). */
export function newFloor(level) {
  return { level, rooms: [], walls: [], openings: [], objects: [], labels: [], cave: [], fp: [], keep: [], links: [] };
}

/**
 * Werkzeugkasten eines Laufs. o: { uid, size, known }, P: Zufallsquelle, dims() → [Breite, Höhe] der Karte in px,
 * lang: 'de' für deutsche Beschriftung (sonst Englisch).
 */
export function kit(o, P, dims, lang = 'en') {
  const known = o.known || (() => true);
  const K = { o, P, known, uid: o.uid, forced: new Set() };
  /** Text der Beschriftung in der Sprache der Oberfläche (Englisch zuerst). */
  K.t = (en, de) => (lang === 'de' ? de : en);
  /** Zeichengröße eines Gegenstands bei s = 1 (Teile mit Größe je Variante aus castle-dims.js). */
  K.size = (t, v = 0) => castleSize(t, v) || (known(t) ? o.size(t) : [60, 60]);
  K.room = (fl, r) => {
    const q = { id: o.uid(), ...r };
    fl.rooms.push(q);
    fl.massCache = null;
    if (fl.lineGrid) addLines(fl, roomLines(q));
    return q;
  };
  K.wall = (fl, w) => {
    const q = { id: o.uid(), ...w };
    for (const k of ['x1', 'y1', 'x2', 'y2']) q[k] = Math.round(q[k] * 10) / 10;
    fl.walls.push(q);
    fl.massCache = null;
    if (fl.lineGrid) addLines(fl, wallLines(q));
    return q;
  };
  K.open = (fl, k, x, y, a, w, extra = {}) => {
    const q = { id: o.uid(), k, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, a: normA(a), w: w ?? (k === 'gate' ? 140 : k === 'window' ? 40 : 70), ...extra };
    fl.openings.push(q);
    return q;
  };
  K.label = (fl, x, y, text, size = 's', kind = 'place') => fl.labels.push({ id: o.uid(), x: Math.round(x), y: Math.round(y), text, size, kind });
  /** Fläche frei halten (keine stehenden Gegenstände): Rechteck in px oder gedrehtes Rechteck. */
  K.keep = (fl, x, y, w, h) => fl.keep.push(typeof x === 'object' ? x : box(x, y, w, h));
  /** Massives Mauerwerk des Stockwerks (zwischengespeichert, bis sich Räume oder Mauern ändern). */
  K.mass = (fl) => (fl.massCache ||= massPolys(fl.rooms, fl.walls, [], { ruin: false }));
  /** Liegt (x, y) im Mauerwerk des Stockwerks? (mit Begrenzungsrechtecken der Vielecke – fits fragt das sehr oft) */
  K.inMass = (fl, x, y) => {
    const mass = K.mass(fl);
    if (!mass.length) return false;
    if (fl.massBox?.src !== mass) {
      fl.massBox = { src: mass, b: mass.map((q) => {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const [px, py] of q.pts) (x0 = Math.min(x0, px)), (y0 = Math.min(y0, py)), (x1 = Math.max(x1, px)), (y1 = Math.max(y1, py));
        return [x0, y0, x1, y1];
      }) };
    }
    const B = fl.massBox.b;
    for (let i = 0; i < mass.length; i++) {
      const b = B[i];
      if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
      if (inMass([mass[i]], x, y)) return true;
    }
    return false;
  };
  /**
   * Dünne Wandlinien des Stockwerks (Wände der Räume ohne massive Mauer, freistehende dünne Mauern) als Strecken in
   * einem Raster von zwei Feldern – neue Räume und Mauern kommen dazu, ohne alles neu zu rechnen. Je Raum seine eigenen
   * Kanten (überlappende Räume trennen so auch innen; Gegenstände bleiben ohnehin in ihrem Raum).
   */
  const GRID = 2 * C;
  const roomLines = (r) => {
    if (r.open || r.k === 'hull' || roomThickOf(r) > 0) return [];
    if (r.k === 'circle') {
      const n = Math.max(8, Math.ceil((6.2832 * r.r) / 24));
      return Array.from({ length: n }, (_, i) => [r.cx + Math.cos((i / n) * 6.2832) * r.r, r.cy + Math.sin((i / n) * 6.2832) * r.r, r.cx + Math.cos(((i + 1) / n) * 6.2832) * r.r, r.cy + Math.sin(((i + 1) / n) * 6.2832) * r.r]);
    }
    const [x0, y0, x1, y1] = [r.x, r.y, r.x + r.w, r.y + r.h];
    return [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
  };
  const wallLines = (w) => {
    if (wallThick(w)) return [];
    const pts = wallPoints(w, 24);
    return pts.slice(1).map((p, i) => [...pts[i], ...p]);
  };
  const addLines = (fl, segs) => {
    for (const g of segs) {
      for (let i = Math.floor(Math.min(g[0], g[2]) / GRID); i <= Math.floor(Math.max(g[0], g[2]) / GRID); i++) {
        for (let j = Math.floor(Math.min(g[1], g[3]) / GRID); j <= Math.floor(Math.max(g[1], g[3]) / GRID); j++) {
          const k = i * 4096 + j;
          const b = fl.lineGrid.get(k);
          if (b) b.push(g);
          else fl.lineGrid.set(k, [g]);
        }
      }
    }
  };
  K.lines = (fl) => {
    if (!fl.lineGrid) {
      fl.lineGrid = new Map();
      for (const r of fl.rooms) addLines(fl, roomLines(r));
      for (const w of fl.walls) addLines(fl, wallLines(w));
    }
    return fl.lineGrid;
  };
  const crossing = (a, b, c, d) => {
    const cr = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    return cr(c, d, a) * cr(c, d, b) < 0 && cr(a, b, c) * cr(a, b, d) < 0;
  };
  /** Liegt ein gedrehtes Rechteck quer über einer dünnen Wand (verkleinert, Anlehnen ist erlaubt)? */
  K.overWall = (fl, q) => {
    const grid = K.lines(fl);
    const cs = cornersOf({ ...q, hw: q.hw * 0.7, hh: q.hh * 0.7 });
    const R = Math.max(q.hw, q.hh) + 2;
    const seen = new Set();
    for (let i = Math.floor((q.x - R) / GRID); i <= Math.floor((q.x + R) / GRID); i++) {
      for (let j = Math.floor((q.y - R) / GRID); j <= Math.floor((q.y + R) / GRID); j++) {
        for (const g of grid.get(i * 4096 + j) || []) {
          if (seen.has(g)) continue;
          seen.add(g);
          if (cs.some((p, k) => crossing(p, cs[(k + 1) % 4], [g[0], g[1]], [g[2], g[3]]))) return true;
        }
      }
    }
    return false;
  };
  K.foot = (t, x, y, rot = 0, s = 1, v = 0) => {
    const [w, h] = K.size(t, v);
    return { x, y, hw: Math.max(2, (w * s) / 2 - 3), hh: Math.max(2, (h * s) / 2 - 3), rot };
  };
  /** Passt die Grundfläche q? opt: in (Raum oder Liste von Räumen, in einem davon), m (Abstand zum Rand), flat, pad. */
  K.fits = (fl, q, opt = {}) => {
    const [W, H] = dims();
    const cs = cornersOf(q);
    if (cs.some(([x, y]) => x < 2 || y < 2 || x > W - 2 || y > H - 2)) return false;
    const ins = opt.in ? (Array.isArray(opt.in) ? opt.in : [opt.in]) : null;
    if (ins && !ins.some((r) => cs.every(([x, y]) => inside(r, x, y, opt.m ?? 6)) && inside(r, q.x, q.y, opt.m ?? 6))) return false;
    if ([...cs, [q.x, q.y]].some(([x, y]) => K.inMass(fl, x, y))) return false;
    if (opt.flat) {
      if (opt.clear) for (const f of fl.fp) if (f.solid && obbHit(q, f, 0)) return false;
      return true;
    }
    for (const f of fl.fp) if ((f.solid || opt.noFlat) && obbHit(q, f, opt.pad ?? 3)) return false;
    for (const k of fl.keep) if (obbHit(q, k, 0)) return false;
    if (opt.avoid) for (const a of opt.avoid) if (obbHit(q, a, 0)) return false;
    if (!opt.wallHung && K.overWall(fl, q)) return false;
    return true;
  };
  /**
   * Gegenstand stellen. opt: s, v, in, m, flat, pad, force (ohne Prüfung), ghost (belegt nichts), flip.
   * Liefert das Objekt oder null.
   */
  K.put = (fl, t, x, y, rot = 0, opt = {}) => {
    if (!known(t)) return null;
    const s = opt.s ?? 1;
    rot = ((Math.round(rot) % 360) + 360) % 360;
    const v = opt.v ?? Math.floor(P.R() * 1e6);
    const q = K.foot(t, x, y, rot, s, v);
    const flat = opt.flat ?? FLAT.has(t);
    if (!opt.force && !K.fits(fl, q, { ...opt, flat })) return null;
    const obj = { id: o.uid(), t, x: Math.round(x), y: Math.round(y), rot, s: Math.round(s * 100) / 100, v };
    if (!obj.rot) delete obj.rot;
    if (opt.flip) obj.flip = true;
    if (opt.extra) Object.assign(obj, opt.extra);
    if (opt.force || opt.keepIt) K.forced.add(obj);
    fl.objects.push(obj);
    if (!opt.ghost) fl.fp.push({ ...q, obj, solid: !flat });
    return obj;
  };
  /** Mehrere Versuche: Kandidaten [[x, y, rot] …] der Reihe nach, der erste passende gewinnt. */
  K.tryPut = (fl, t, cands, opt = {}) => {
    for (const [x, y, rot] of cands) {
      const r = K.put(fl, t, x, y, rot, opt);
      if (r) return r;
    }
    return null;
  };
  /** Gegenstand an einer zufälligen Stelle im Raum (n Versuche). */
  K.scatter = (fl, t, room, opt = {}) => {
    const [bx, by, bw, bh] = room.k === 'circle' ? [room.cx - room.r, room.cy - room.r, 2 * room.r, 2 * room.r] : [room.x, room.y, room.w, room.h];
    for (let i = 0; i < (opt.tries ?? 24); i++) {
      const r = K.put(fl, t, bx + P.R() * bw, by + P.R() * bh, opt.rot ?? P.R() * 360, { in: room, ...opt });
      if (r) return r;
    }
    return null;
  };
  /**
   * Treppe, Leiter oder Luke, die zwei Stockwerke verbindet: auf beiden an derselben Stelle (unten va, oben vb).
   * Die Fläche bleibt auf beiden frei.
   */
  K.link = (lo, hi, t, x, y, rot = 0, opt = {}) => {
    // liegt dieselbe Treppe (Wendeltreppe, Luke) schon von der Etage darunter bzw. darüber dort, nicht doppelt
    const same = (fl, tt, v) => fl.objects.find((q) => q.t === tt && Math.hypot(q.x - x, q.y - y) < 2 && (q.v ?? 0) === (v ?? 0));
    const a = same(lo, opt.tLo || t, opt.va ?? opt.v) || K.put(lo, opt.tLo || t, x, y, rot, { ...opt, v: opt.va ?? opt.v, force: true });
    const b = same(hi, opt.tHi || t, opt.vb ?? opt.v) || K.put(hi, opt.tHi || t, x, y, rot, { ...opt, v: opt.vb ?? opt.v, force: true });
    const q = K.foot(t, x, y, rot, opt.s ?? 1, opt.va ?? opt.v ?? 0);
    lo.keep.push(q);
    hi.keep.push(q);
    lo.links.push({ to: hi.level, x, y, t });
    hi.links.push({ to: lo.level, x, y, t });
    return [a, b];
  };
  /**
   * Aufräumen zum Schluss (je Stockwerk): was trotz aller Prüfungen im Weg steht, fällt weg – feste Gegenstände vor
   * und hinter Türen, Toren und Lücken (auch durch die ganze Laibung), auf Treppen, Leitern und Luken, quer über
   * Wänden und deutlich übereinander. Gezielt gesetzte Stücke (force) bleiben.
   */
  K.tidy = (floors) => {
    for (const fl of floors) {
      const soft = (q) => SOFT.has(q.t) || K.forced.has(q);
      const foot = (q) => K.foot(q.t, q.x, q.y, q.rot || 0, q.s ?? 1, q.v ?? 0);
      const inQ = (q, x, y, k = 1) => {
        const c = Math.cos(rad(q.rot || 0));
        const sn = Math.sin(rad(q.rot || 0));
        const u = (x - q.x) * c + (y - q.y) * sn;
        const w = -(x - q.x) * sn + (y - q.y) * c;
        return Math.abs(u) < q.hw * k && Math.abs(w) < q.hh * k;
      };
      const pts = [];
      const outline = buildingOutline(fl.rooms);
      const ops = fl.openings.filter((q) => q.k === 'door' || q.k === 'gate' || q.k === 'secret' || q.k === 'gap');
      for (const q of ops) {
        const dep = openingDepth(outline, fl.walls, q) || { lo: 0, hi: 0 };
        const n = [-Math.sin(q.a), Math.cos(q.a)];
        for (const d of [dep.lo - 34, dep.lo - 12, (dep.lo + dep.hi) / 2, dep.hi + 12, dep.hi + 34]) for (const t of [-0.34, 0, 0.34]) pts.push([q.x + n[0] * d + Math.cos(q.a) * t * q.w, q.y + n[1] * d + Math.sin(q.a) * t * q.w]);
      }
      for (const q of fl.objects) if (LINKS.has(q.t)) pts.push([q.x, q.y]);
      const segs = wallSegments(fl.rooms, fl.walls, ops, [], [], { rails: true });
      const cross = (a, b, c, d) => {
        const cr = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
        return cr(c, d, a) * cr(c, d, b) < 0 && cr(a, b, c) * cr(a, b, d) < 0;
      };
      const kept = [];
      const drop = new Set();
      for (const q of fl.objects) {
        if (soft(q)) continue;
        const f = foot(q);
        if (pts.some(([x, y]) => inQ(f, x, y))) {
          drop.add(q);
          continue;
        }
        if (!WALL_HUNG.has(q.t)) {
          const cs = cornersOf({ ...f, hw: f.hw * 0.7, hh: f.hh * 0.7 });
          const R = Math.max(f.hw, f.hh) + 2;
          if (segs.some(([x1, y1, x2, y2]) => Math.min(x1, x2) < f.x + R && Math.max(x1, x2) > f.x - R && Math.min(y1, y2) < f.y + R && Math.max(y1, y2) > f.y - R && cs.some((p, i) => cross(p, cs[(i + 1) % 4], [x1, y1], [x2, y2])))) {
            drop.add(q);
            continue;
          }
        }
        const sf = { ...f, hw: f.hw * 0.6, hh: f.hh * 0.6 };
        if (kept.some((k) => Math.hypot(k.x - f.x, k.y - f.y) < 400 && obbHit(k, sf, 0))) {
          drop.add(q);
          continue;
        }
        kept.push(sf);
      }
      // gezielt gesetzte Stücke zählen beim Übereinander mit (sie verdrängen, was später kam)
      for (const q of fl.objects) {
        if (drop.has(q) || !K.forced.has(q) || SOFT.has(q.t)) continue;
        const f = foot(q);
        const sf = { ...f, hw: f.hw * 0.6, hh: f.hh * 0.6 };
        for (const r of fl.objects) {
          if (r === q || drop.has(r) || soft(r)) continue;
          const g = foot(r);
          if (Math.hypot(g.x - f.x, g.y - f.y) < 400 && obbHit(sf, { ...g, hw: g.hw * 0.6, hh: g.hh * 0.6 }, 0)) drop.add(r);
        }
      }
      if (drop.size) fl.objects = fl.objects.filter((q) => !drop.has(q));
    }
  };
  return K;
}

/**
 * Stelle an der Innenseite einer Rundwand: Winkel th (Grad), Tiefe d und Breite w des Gegenstands → [x, y, rot] (Rücken
 * zur Wand; ein gerades Möbel rückt so weit herein, dass seine Ecken die Rundung nicht schneiden).
 */
export const onRing = (room, th, d, m = 4, w = 0) => {
  const a = rad(th);
  const R = Math.sqrt(Math.max(0, (room.r - m) ** 2 - (w / 2) ** 2)) - d / 2;
  return [room.cx + Math.cos(a) * R, room.cy + Math.sin(a) * R, th + 90];
};

/**
 * Szene um ein Vielfaches von 90° drehen (im Uhrzeigersinn, k = 0…3): alle Stockwerke, Gelände, Füllbereiche. W, H:
 * Kartengröße in px vor dem Drehen. Liefert die neue Größe [W, H].
 */
export function rotateScene(scene, k, W, H) {
  k = ((k % 4) + 4) % 4;
  if (!k) return [W, H];
  let w = W;
  let h = H;
  for (let n = 0; n < k; n++) {
    const pt = (x, y) => [h - y, x];
    const turn = (sc) => {
      for (const r of sc.rooms || []) {
        if (r.k === 'circle') [r.cx, r.cy] = pt(r.cx, r.cy);
        else {
          const [x, y] = pt(r.x, r.y + r.h);
          Object.assign(r, { x, y, w: r.h, h: r.w });
        }
      }
      for (const q of sc.walls || []) [q.x1, q.y1, q.x2, q.y2] = [...pt(q.x1, q.y1), ...pt(q.x2, q.y2)];
      for (const q of sc.openings || []) {
        [q.x, q.y] = pt(q.x, q.y);
        q.a = normA(q.a + Math.PI / 2);
      }
      for (const q of sc.objects || []) {
        [q.x, q.y] = pt(q.x, q.y);
        q.rot = ((q.rot || 0) + 90) % 360;
        if (!q.rot) delete q.rot;
      }
      for (const q of sc.labels || []) [q.x, q.y] = pt(q.x, q.y);
      for (const key of ['water', 'paths', 'roads', 'dirt', 'grounds', 'high', 'cave', 'fields']) for (const s of sc[key] || []) if (s.pts) s.pts = s.pts.map(([x, y]) => pt(x, y).map(Math.round));
    };
    turn(scene);
    for (const f of [...(scene.uppers || []), ...(scene.lowers || [])]) turn(f);
    for (const f of scene.fills || []) {
      const s = f.shape;
      if (s.k === 'rect') {
        const [x, y] = pt(s.x, s.y + s.h);
        Object.assign(s, { x, y, w: s.h, h: s.w });
      } else if (s.k === 'poly') s.pts = s.pts.map(([x, y]) => pt(x, y));
      else {
        [s.cx, s.cy] = pt(s.cx, s.cy);
        [s.rx, s.ry] = [s.ry, s.rx];
      }
    }
    [w, h] = [h, w];
  }
  return [w, h];
}

/** Brush-Strich (Gelände): Kreis an einem Punkt oder Linienzug. */
export const brush = (r, pts, extra = {}) => ({ k: 'brush', r: Math.round(r), pts: pts.map(([x, y]) => [Math.round(x), Math.round(y)]), ...extra });
