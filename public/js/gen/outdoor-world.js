// Kartenbauer, Generator „outdoor“: die entstehende Karte als Modell – Höhenstufen, Wasser, Wege, Waldfeld,
// Sperrflächen und alle gesetzten Gegenstände samt ihrer Spielfunktion (blockiert, Deckung, Sichtschutz, schwieriges
// Gelände). Daraus entsteht am Ende die Szene; die Prüfung (outdoor.js) rechnet auf denselben Daten.
import { CELL, rng, valueNoise, newScene } from '../mb-geom.js';
import { Grid, strokeField, clamp, lineDist, r2, segD } from './outdoor-geo.js';

/** Eigenheiten der Umgebungen: wie viel Wald, Wiesenbäume, Blumen, Felsen … (1 = üblich). */
export const BIOMES = {
  meadow: { forest: 1, meadowTrees: 0.55, bushes: 1, flowers: 1, grass: 1, rocks: 1, reeds: 1, hills: 1, floor: 'forest', leaves: 0.6, dead: 0.15 },
  shire: { forest: 0.8, meadowTrees: 0.9, bushes: 1.2, flowers: 1.7, grass: 1.2, rocks: 0.7, reeds: 1, hills: 1.5, floor: 'forest', leaves: 0.7, dead: 0.08 },
  desert: { forest: 0.4, meadowTrees: 0.25, bushes: 0.5, flowers: 0.05, grass: 0.35, rocks: 2.2, reeds: 0.5, hills: 1.4, floor: 'gravel', leaves: 0, dead: 0.6, palms: true },
  tundra: { forest: 0.95, meadowTrees: 0.35, bushes: 0.6, flowers: 0, grass: 0.5, rocks: 1.6, reeds: 0.6, hills: 1.2, floor: null, leaves: 0, dead: 0.35, firs: true },
  swamp: { forest: 0.9, meadowTrees: 0.6, bushes: 1.1, flowers: 0.25, grass: 1.1, rocks: 0.5, reeds: 2, hills: 0.6, floor: 'mud', leaves: 0.3, dead: 0.6 },
  magic: { forest: 1.05, meadowTrees: 0.5, bushes: 1, flowers: 0.8, grass: 0.8, rocks: 0.9, reeds: 1, hills: 1, floor: 'forest', leaves: 0.5, dead: 0.1, magic: true },
};

/**
 * Spielfunktion eines Gegenstands: block (Halbmesser, der Felder sperrt), cover (Deckung), soft (Sichtschutz, zählt
 * als leichte Deckung), diff (schwieriges Gelände), canopy (Kronenhalbmesser), walk (macht Wasser begehbar).
 */
const FN = {
  tree: (s) => ({ block: 16 * s, cover: true, canopy: 72 * s }),
  bush: (s) => ({ diff: 30 * s, soft: s >= 0.75 }),
  rock: (s) => ({ block: s >= 0.7 ? 30 * s : 0, cover: s >= 0.5, diff: s < 0.7 ? 26 * s : 0 }),
};

export class World {
  constructor(params, o, seed) {
    this.p = params;
    this.o = o;
    this.seed = seed >>> 0;
    const g = rng(this.seed || 1);
    this.R = g.R;
    this.rnd = g.rnd;
    this.pick = g.pick;
    this.int = g.int;
    this.noise = valueNoise((this.seed * 7 + 13) >>> 0);
    this.noise2 = valueNoise((this.seed * 13 + 101) >>> 0);
    this.biome = BIOMES[params.biome] ? params.biome : 'meadow';
    this.bio = BIOMES[this.biome];
    this.high = [];
    this.water = [];
    this.paths = [];
    this.grounds = [];
    this.dirt = [];
    this.items = []; // { o (Szenenobjekt), fn, circles: [[x, y, r]] }
    this.reserve = []; // { x, y, r, tag }
    this.routes = []; // gelegte Wege: { pts, r, kind, ends: [[x, y]…] }
    this.walkLinks = []; // Brücken, Stege: [[x1, y1, x2, y2, r]]
    this.notes = { exits: [], focal: null, hazard: null, objective: null };
    // Bauten (Friedhofskirche, Torbau der Arena, Palisade): Räume, freistehende Wände, Türen, Beschriftungen und ein
    // Untergeschoss – wie in der Szene; die Prüfung rechnet Räume als begehbar und Wände als Sperre
    this.rooms = [];
    this.walls = [];
    this.openings = [];
    this.labels = [];
    this.lowers = [];
    this.uppers = [];
    this.zones = [];
    this.buckets = new Map();
    this.uidN = 0;
    this.wind = this.R() * Math.PI * 2;
  }

  setSize(cols, rows) {
    this.cols = cols;
    this.rows = rows;
    this.W = cols * CELL;
    this.H = rows * CELL;
    this.forest = new Grid(this.W, this.H, 35);
  }

  /** Gibt es den Gegenstand? (Neue Teile aus assets-outdoor.js fallen sonst auf Ersatz zurück.) */
  has(t) {
    return this.o.known ? !!this.o.known(t) : true;
  }
  /** Erster vorhandener Gegenstand aus der Liste. */
  any(...ts) {
    return ts.find((t) => this.has(t)) || ts[ts.length - 1];
  }
  size(t) {
    const s = this.o.size ? this.o.size(t) : null;
    return Array.isArray(s) && Number.isFinite(s[0]) ? s : [70, 70];
  }

  // --- Gelände -------------------------------------------------------------------------------------------------------
  /** Felder für Höhenstufen, Wasser und Wege neu rechnen (nach Änderungen an den Strichen). */
  terrain() {
    const res = 17.5;
    this.lvl = new Grid(this.W, this.H, res);
    for (const lv of [1, 2, 3]) {
      const sh = this.high.filter((s) => (s.lvl || 1) === lv);
      if (!sh.some((s) => !s.sub)) continue;
      const f = strokeField(sh, this.W, this.H, res, 60);
      for (let p = 0; p < f.a.length; p++) if (f.a[p] < 0) this.lvl.a[p] = lv;
    }
    this.wet = strokeField(this.water, this.W, this.H, res, 300);
    this.way = strokeField(this.paths, this.W, this.H, res, 300);
  }
  level(x, y) {
    return this.lvl ? this.lvl.at(x, y) : 0;
  }
  /** Abstand zum Ufer (negativ = im Wasser). */
  wetD(x, y) {
    return this.wet ? this.wet.sample(x, y) : 300;
  }
  /** Abstand zum Wegrand (negativ = auf dem Weg). */
  wayD(x, y) {
    if (!this.way) this.way = strokeField(this.paths, this.W, this.H, 17.5, 300);
    return this.way.sample(x, y);
  }
  /** Liegt der Kreis ganz auf einer Höhenstufe, mit Abstand zur Felskante (auch ihrem Felsband unten)? */
  flat(x, y, r) {
    const L = this.level(x, y);
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      if (this.level(x + Math.cos(a) * (r + 14), y + Math.sin(a) * (r + 14)) !== L) return false;
      if (this.level(x + Math.cos(a) * (r + 52), y + Math.sin(a) * (r + 52)) > L) return false;
    }
    return true;
  }
  inMap(x, y, m = 0) {
    return x >= m && y >= m && x <= this.W - m && y <= this.H - m;
  }
  /** Liegt die Stelle auf einer Brücke, einem Steg oder einer Furt? */
  onWalk(x, y, m = 0) {
    return this.walkLinks.some(([x1, y1, x2, y2, r]) => segD(x, y, x1, y1, x2, y2) < r + m);
  }
  reserved(x, y, r = 0, allow = null) {
    if (this.reserve.some((q) => (!allow || !allow.includes(q.tag)) && Math.hypot(q.x - x, q.y - y) < q.r + r)) return true;
    // Sperrflächen beliebiger Form (Friedhof innerhalb der Mauer, Lager, Arena): { tag, inside(x, y, r) }
    if (this.zones.length && this.zones.some((z) => (!allow || !allow.includes(z.tag)) && z.inside(x, y, r))) return true;
    // Räume und freistehende Wände halten Bewuchs und Streuzeug fern (außer für Einrichtung, die sie ausdrücklich erlaubt)
    if ((!allow || !allow.includes('room')) && this.roomAt(x, y, -r)) return true;
    if ((!allow || !allow.includes('wall')) && this.walls.length && this.wallD(x, y) < r + 24) return true;
    return false;
  }
  /** Raum an der Stelle (m > 0: mit Abstand m zum Rand innen, m < 0: um |m| vergrößert) oder null. */
  roomAt(x, y, m = 0) {
    for (const rm of this.rooms) if (x > rm.x + m && y > rm.y + m && x < rm.x + rm.w - m && y < rm.y + rm.h - m) return rm;
    return null;
  }
  /** Abstand zur nächsten freistehenden Wand (gerade Stücke; gebogene als Sehne gerechnet, reicht für Abstände). */
  wallD(x, y) {
    let d = Infinity;
    for (const q of this.walls) d = Math.min(d, segD(x, y, q.x1, q.y1, q.x2, q.y2) - (q.bend ? Math.abs(q.bend) : 0));
    return d;
  }
  /** Raum (Rechteck in px, auf ganze Felder gelegt). floor: wood | stone | cobble | earth …; extra: open, ruin, timber. */
  room(x, y, w, h, floor = 'stone', extra = {}) {
    const rm = { id: this.uid(), k: 'rect', x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), floor, ...extra };
    this.rooms.push(rm);
    return rm;
  }
  /** Freistehende Wand: kind stone | wood | rampart | palisade, bend = Pfeilhöhe (gebogene Wand). */
  wall(x1, y1, x2, y2, kind = 'stone', bend = 0) {
    const q = { id: this.uid(), x1: Math.round(x1), y1: Math.round(y1), x2: Math.round(x2), y2: Math.round(y2), kind };
    if (bend) q.bend = Math.round(bend);
    this.walls.push(q);
    return q;
  }
  /** Öffnung auf einer Raumkante oder Wand: k door | gate | gap | window | secret; a = Wandrichtung (rad). */
  opening(k, x, y, a, wd = 70, extra = {}) {
    let an = a % Math.PI;
    if (an > Math.PI / 2) an -= Math.PI;
    if (an < -Math.PI / 2) an += Math.PI;
    const o = { id: this.uid(), k, x: Math.round(x), y: Math.round(y), a: Math.round(an * 1000) / 1000, w: Math.round(wd), ...extra };
    this.openings.push(o);
    return o;
  }
  /** Beschriftung (nicht Teil des Bildes). */
  label(x, y, text, size = 'm', kind = 'place') {
    this.labels.push({ id: this.uid(), x: Math.round(x), y: Math.round(y), text, size, kind });
  }

  // --- Gegenstände -----------------------------------------------------------------------------------------------------
  bucketKeys(x, y, r) {
    const out = [];
    const c = 140;
    for (let j = Math.floor((y - r) / c); j <= Math.floor((y + r) / c); j++) for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) out.push(`${i},${j}`);
    return out;
  }
  /** Gegenstände, deren Kreise den Kreis (x, y, r) berühren. */
  near(x, y, r) {
    const seen = new Set();
    const out = [];
    for (const k of this.bucketKeys(x, y, r)) {
      for (const it of this.buckets.get(k) || []) {
        if (seen.has(it)) continue;
        seen.add(it);
        if (it.circles.some(([cx, cy, cr]) => Math.hypot(cx - x, cy - y) < cr + r)) out.push(it);
      }
    }
    return out;
  }
  /** Platz frei von anderen Gegenständen? k < 1 erlaubt Überlappen, skip(it) nimmt Gegenstände aus. */
  clear(x, y, r, k = 1, skip = null) {
    for (const it of this.near(x, y, r + 260)) {
      if (skip && skip(it)) continue;
      for (const [cx, cy, cr] of it.circles) if (Math.hypot(cx - x, cy - y) < (cr + r) * k) return false;
    }
    return true;
  }
  /**
   * Prüft einen Stellplatz: in der Karte, nicht im Wasser (water: 'no' | 'edge' | 'in' | 'any'), nicht auf Wegen,
   * nicht an Felskanten, nicht in Sperrflächen, frei von anderen Gegenständen.
   */
  ok(x, y, r, { water = 'no', way = true, cliff = true, reserve = true, allow = null, k = 1, skip = null, margin = 0 } = {}) {
    if (!this.inMap(x, y, margin)) return false;
    const wd = this.wetD(x, y);
    if (water === 'no' && wd < r * 0.55 + 8) return false;
    if (water === 'edge' && (wd < -r * 0.6 || wd > r * 0.9 + 24)) return false;
    if (water === 'in' && wd > -r * 0.4) return false;
    if (way && this.wayD(x, y) < r * 0.75 + 6) return false;
    if (this.walkLinks.length && this.onWalk(x, y, r * 0.5)) return false;
    if (cliff && !this.flat(x, y, r)) return false;
    if (reserve && this.reserved(x, y, r * 0.5, allow)) return false;
    return this.clear(x, y, r, k, skip);
  }
  /**
   * Gegenstand setzen. opt: s, rot, v, fn (Spielfunktion), foot ([[x, y, r]…] Kreise für Abstand und Prüfung;
   * sonst ein Kreis aus der Zeichengröße), flip, extra Felder fürs Szenenobjekt.
   */
  put(t, x, y, opt = {}) {
    if (!this.has(t)) return null;
    const s = opt.s ?? 1;
    const rot = ((Math.round(opt.rot ?? 0) % 360) + 360) % 360;
    const v = opt.v ?? Math.floor(this.R() * 1e6);
    const o = { id: this.uid(), t, x: Math.round(clamp(x, 0, this.W)), y: Math.round(clamp(y, 0, this.H)), rot, s: r2(s), v };
    if (opt.flip) o.flip = true;
    let circles = opt.foot;
    if (!circles) {
      const [w, h] = this.size(t);
      const r = (Math.min(w, h) / 2) * s * (opt.tight ?? 0.85);
      if (Math.max(w, h) > Math.min(w, h) * 1.6) {
        // länglich: Kreise längs der langen Seite
        const L = (Math.max(w, h) / 2) * s - r;
        const a = (rot * Math.PI) / 180 + (w >= h ? 0 : Math.PI / 2);
        const n = Math.max(2, Math.ceil(L / r) + 1);
        circles = Array.from({ length: n }, (_, i) => {
          const u = -L + (2 * L * i) / (n - 1);
          return [x + Math.cos(a) * u, y + Math.sin(a) * u, r];
        });
      } else circles = [[x, y, r]];
    }
    const fn = opt.fn || (FN[t] ? FN[t](s) : {});
    const it = { o, fn, circles, tag: opt.tag || t };
    this.items.push(it);
    for (const c of circles) for (const k of this.bucketKeys(c[0], c[1], c[2])) {
      if (!this.buckets.has(k)) this.buckets.set(k, []);
      if (!this.buckets.get(k).includes(it)) this.buckets.get(k).push(it);
    }
    return it;
  }
  /** Gegenstand wieder entfernen. */
  drop(it) {
    if (!it) return;
    const i = this.items.indexOf(it);
    if (i < 0) return;
    this.items.splice(i, 1);
    for (const c of it.circles) for (const k of this.bucketKeys(c[0], c[1], c[2])) {
      const b = this.buckets.get(k);
      const j = b ? b.indexOf(it) : -1;
      if (j >= 0) b.splice(j, 1);
    }
  }
  uid() {
    if (this.o.uid) return this.o.uid();
    this.uidN += 1;
    return `od${this.uidN}`;
  }

  /** Nächster Weg zu einem Punkt: { route, x, y, a, d }. */
  nearestRoute(x, y, filter = null) {
    let best = null;
    for (const rt of this.routes) {
      if (filter && !filter(rt)) continue;
      const q = lineDist(rt.pts, x, y);
      if (!best || q.d < best.d) best = { route: rt, ...q };
    }
    return best;
  }

  /** Fertige Szene. */
  scene() {
    const sc = newScene(this.cols, this.rows, this.biome);
    sc.seed = this.seed % 1000000007;
    const R2 = (pts) => pts.map(([x, y]) => [Math.round(x), Math.round(y)]);
    sc.high = this.high.map((s) => ({ k: 'brush', r: Math.round(s.r), lvl: s.lvl || 1, pts: R2(s.pts), ...(s.sub ? { sub: true } : {}) }));
    sc.water = this.water.map((s) => ({ k: 'brush', r: Math.round(s.r), pts: R2(s.pts), ...(s.sub ? { sub: true } : {}) }));
    sc.paths = this.paths.map((s) => ({ k: 'brush', r: Math.round(s.r), pts: R2(s.pts) }));
    sc.grounds = this.grounds.map((s) => ({ k: 'brush', g: s.g, r: Math.round(s.r), pts: R2(s.pts), ...(s.sub ? { sub: true } : {}) }));
    sc.dirt = this.dirt.map((s) => ({ k: 'brush', r: Math.round(s.r), pts: R2(s.pts) }));
    // Teppichartiges zuerst, dann der Rest (Bäume zeichnet der Kartenbauer ohnehin obenauf)
    sc.objects = this.items.map((it) => it.o);
    sc.rooms = this.rooms.map((r) => ({ ...r }));
    sc.walls = this.walls.map((q) => ({ ...q }));
    sc.openings = this.openings.map((q) => ({ ...q }));
    sc.labels = this.labels.map((q) => ({ ...q }));
    if (this.lowers.length) sc.lowers = this.lowers;
    if (this.uppers.length) sc.uppers = this.uppers;
    return sc;
  }
}
