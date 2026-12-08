// Kartenbauer, Generator „ship“: Werft – Stockwerke einer Schiffskarte sammeln (Räume, Wände, Öffnungen, Gegenstände)
// und Gegenstände so setzen, dass sie sich nicht überlappen, auf ihrem Deck bleiben und Türen und Leitern frei lassen.
import { CELL, inRoom, hullGeom } from '../mb-geom.js';
import { shipSize } from './ship-dims.js';

export const HALF = CELL / 2;
export const snapH = (v) => Math.round(v / HALF) * HALF;
const r1 = (v) => Math.round(v * 10) / 10;
/** Winkel einer Wand auf −π/2 … π/2 (wie Öffnungen ihn speichern). */
export const normA = (a) => {
  while (a > Math.PI / 2) a -= Math.PI;
  while (a <= -Math.PI / 2) a += Math.PI;
  return Math.round(a * 1000) / 1000;
};
/** Zufällige Reihenfolge (Fisher–Yates) mit der Zufallsquelle R. */
export function shuffle(list, R) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(R() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Überlappen sich zwei gedrehte Rechtecke { x, y, hw, hh, rot (Grad) }? (Trennachsen) */
export function obbHit(a, b) {
  const ax = [(a.rot * Math.PI) / 180, (a.rot * Math.PI) / 180 + Math.PI / 2].map((t) => [Math.cos(t), Math.sin(t)]);
  const bx = [(b.rot * Math.PI) / 180, (b.rot * Math.PI) / 180 + Math.PI / 2].map((t) => [Math.cos(t), Math.sin(t)]);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  for (const [nx, ny] of [...ax, ...bx]) {
    const ra = a.hw * Math.abs(ax[0][0] * nx + ax[0][1] * ny) + a.hh * Math.abs(ax[1][0] * nx + ax[1][1] * ny);
    const rb = b.hw * Math.abs(bx[0][0] * nx + bx[0][1] * ny) + b.hh * Math.abs(bx[1][0] * nx + bx[1][1] * ny);
    if (Math.abs(dx * nx + dy * ny) >= ra + rb) return false;
  }
  return true;
}
/** Ecken eines gedrehten Rechtecks. */
export const corners = (x, y, w, h, rot) => {
  const a = (rot * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => [x + ((p * w) / 2) * c - ((q * h) / 2) * s, y + ((p * w) / 2) * s + ((q * h) / 2) * c]);
};

/** Sammelt die Stockwerke einer Schiffskarte: 0 = Hauptdeck, 1, 2 … darüber, −1, −2 … darunter. */
export class Yard {
  constructor(o, P, W, H) {
    this.o = o;
    this.P = P;
    this.W = W;
    this.H = H;
    this.fl = new Map();
    this.tag = null; // Kennung des Schiffs, dessen Teile gerade gesetzt werden (o.ship)
  }
  floor(f) {
    if (!this.fl.has(f)) this.fl.set(f, { rooms: [], walls: [], openings: [], objects: [], labels: [], boxes: [], keep: [] });
    return this.fl.get(f);
  }
  /** Zeichengröße eines Gegenstands (Schiffsteile aus ship-dims.js, sonst aus dem Katalog). */
  dims(t, v = 0) {
    return shipSize(t, v) || this.o.size?.(t) || [60, 60];
  }
  known(t) {
    return !this.o.known || this.o.known(t);
  }
  /** Raum anlegen (mit neuer Kennung). */
  room(f, r) {
    const q = { id: this.o.uid(), ...r };
    this.floor(f).rooms.push(q);
    return q;
  }
  /** Wand; ihr Streifen (gut eine Wandstärke) ist danach belegt – nichts wird mehr hineingestellt. */
  wall(f, x1, y1, x2, y2, kind = 'wood', extra = {}) {
    const w = { id: this.o.uid(), x1: r1(x1), y1: r1(y1), x2: r1(x2), y2: r1(y2), kind, ...extra };
    this.floor(f).walls.push(w);
    const L = Math.hypot(x2 - x1, y2 - y1);
    if (L > 1) this.floor(f).boxes.push({ x: (x1 + x2) / 2, y: (y1 + y2) / 2, hw: L / 2, hh: 9, rot: (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI, t: 'wall' });
    return w;
  }
  /** Öffnung; eine Tür, Lücke oder Leiter hält den Platz davor frei (keep). */
  opening(f, k, x, y, a, w = 70, extra = {}) {
    const o = { id: this.o.uid(), k, x: Math.round(x), y: Math.round(y), a: normA(a), w, ...extra };
    this.floor(f).openings.push(o);
    if (k !== 'window') this.floor(f).keep.push({ x, y, r: w / 2 + 40, door: true });
    return o;
  }
  /** Platz freihalten (Laufweg, Leiterfuß). */
  keep(f, x, y, r) {
    this.floor(f).keep.push({ x, y, r });
  }
  /** Ist der Platz frei? deck: Raum, in dem das Stück ganz liegen muss (mit Abstand inset zur Kante). */
  free(f, t, x, y, rot = 0, v = 0, { s = 1, deck = null, inset = 4, pad = 2, keep = true } = {}) {
    const [w, h] = this.dims(t, v).map((q) => q * s);
    const F = this.floor(f);
    if (deck && !corners(x, y, w, h, rot).every(([px, py]) => inRoom(deck, px, py, inset))) return false;
    const box = { x, y, hw: w / 2 + pad, hh: h / 2 + pad, rot };
    if (F.boxes.some((b) => obbHit(b, box))) return false;
    // keep: alle frei zu haltenden Plätze; 'doors': nur die Durchgänge vor Türen und Lücken
    if (keep && F.keep.some((k) => (keep !== 'doors' || k.door) && obbHit(box, { x: k.x, y: k.y, hw: k.r * 0.8, hh: k.r * 0.8, rot: 0 }))) return false;
    return true;
  }
  /**
   * Gegenstand setzen. solid: belegt seinen Platz (sonst liegt er flach darunter, z. B. Luke, Teppich, Ballast).
   * Liefert den Gegenstand.
   */
  put(f, t, x, y, rot = 0, v = 0, { s = 1, solid = true, flip = false, block = solid } = {}) {
    if (!this.known(t)) return null;
    const o = { id: this.o.uid(), t, x: Math.round(x), y: Math.round(y), rot: ((Math.round(rot) % 360) + 360) % 360, s: Math.round(s * 100) / 100, v };
    if (flip) o.flip = true;
    if (this.tag) o.ship = this.tag;
    this.floor(f).objects.push(o);
    if (block) {
      const [w, h] = this.dims(t, v).map((q) => q * s);
      this.floor(f).boxes.push({ x, y, hw: w / 2, hh: h / 2, rot, t });
    }
    return o;
  }
  /** Setzen, wenn frei (siehe free); liefert den Gegenstand oder null. */
  tryPut(f, t, x, y, rot = 0, v = 0, opt = {}) {
    if (!this.free(f, t, x, y, rot, v, opt)) return null;
    return this.put(f, t, x, y, rot, v, opt);
  }
  /** Fläche belegen, ohne etwas zu setzen (z. B. der Schwenkbereich eines Gangspills). */
  block(f, x, y, w, h, rot = 0) {
    this.floor(f).boxes.push({ x, y, hw: w / 2, hh: h / 2, rot });
  }
  /** Alle Stockwerke als Szene: Erdgeschoss in scene, darüber uppers, darunter lowers. */
  apply(scene) {
    const g = this.floor(0);
    for (const k of ['rooms', 'walls', 'openings', 'objects', 'labels']) scene[k].push(...g[k]);
    const ups = [];
    const lows = [];
    for (let f = 1; this.fl.has(f); f++) ups.push(this.fl.get(f));
    for (let f = -1; this.fl.has(f); f--) lows.push(this.fl.get(f));
    const strip = (F, cave) => ({ rooms: F.rooms, walls: F.walls, openings: F.openings, objects: F.objects, labels: F.labels, ...(cave ? { cave: [] } : {}) });
    if (ups.length) scene.uppers = ups.map((F) => strip(F));
    if (lows.length) scene.lowers = lows.map((F) => strip(F, true));
    return scene;
  }
}

/**
 * Ein Deck eines Schiffs: Raum (Rumpf) samt Geometrie und Hilfen für örtliche Koordinaten (u längs vom Vorsteven,
 * v quer, Steuerbord positiv).
 */
export class Deck {
  constructor(yard, f, room) {
    this.y = yard;
    this.f = f;
    this.room = room;
    this.g = hullGeom(room);
  }
  at(u, v) {
    return this.g.world(u, v);
  }
  /** halbe Breite des Decks an der Stelle u. */
  h(u) {
    return Math.max(0, this.g.h(u));
  }
  has(u) {
    return u > this.g.ua + 1 && u < this.g.ub - 1;
  }
  /** Drehung eines Stücks, das längs liegt (Oberseite nach vorn); turn: zusätzlich (Grad). */
  rot(turn = 0) {
    return (this.room.rot || 0) + turn;
  }
  put(t, u, v, turn = 0, val = 0, opt = {}) {
    const [x, y] = this.at(u, v);
    return this.y.put(this.f, t, x, y, this.rot(turn), val, opt);
  }
  tryPut(t, u, v, turn = 0, val = 0, opt = {}) {
    const [x, y] = this.at(u, v);
    return this.y.tryPut(this.f, t, x, y, this.rot(turn), val, { deck: this.room, ...opt });
  }
  free(t, u, v, turn = 0, val = 0, opt = {}) {
    const [x, y] = this.at(u, v);
    return this.y.free(this.f, t, x, y, this.rot(turn), val, { deck: this.room, ...opt });
  }
  /** Wand quer übers Deck bei u (Schott) von Kante zu Kante oder zwischen v0 und v1. */
  across(u, v0 = -this.h(u), v1 = this.h(u), kind = 'wood') {
    const [x1, y1] = this.at(u, v0);
    const [x2, y2] = this.at(u, v1);
    return this.y.wall(this.f, x1, y1, x2, y2, kind);
  }
  /** Wand längs (parallel zum Kiel) bei v zwischen u0 und u1. */
  along(v, u0, u1, kind = 'wood') {
    const [x1, y1] = this.at(u0, v);
    const [x2, y2] = this.at(u1, v);
    return this.y.wall(this.f, x1, y1, x2, y2, kind);
  }
  /** Tür (oder k) in einer Querwand bei (u, v). */
  doorAcross(u, v, k = 'door', w = 70) {
    const [x, y] = this.at(u, v);
    const r = ((this.room.rot || 0) * Math.PI) / 180;
    return this.y.opening(this.f, k, x, y, r, w); // quer zum Kiel = Richtung Steuerbord (rot)
  }
  /** Tür in einer Längswand bei (u, v). */
  doorAlong(u, v, k = 'door', w = 70) {
    const [x, y] = this.at(u, v);
    const r = ((this.room.rot || 0) * Math.PI) / 180 - Math.PI / 2;
    return this.y.opening(this.f, k, x, y, r, w);
  }
  /** Öffnung in der Bordwand bzw. Reling bei u auf der Seite side (±1). */
  edgeOpening(u, side, k = 'window', w = 42) {
    const [x, y] = this.at(u, side * this.h(u));
    const [xa, ya] = this.at(u - 3, side * this.h(u - 3));
    const [xb, yb] = this.at(u + 3, side * this.h(u + 3));
    return this.y.opening(this.f, k, x, y, Math.atan2(yb - ya, xb - xa), w);
  }
  /** Öffnung in der Querkante (Bruch einer Back / eines Achterdecks, Heckspiegel) bei (u, v). */
  capOpening(u, v, k = 'gap', w = 70) {
    const [x, y] = this.at(u, v);
    const r = ((this.room.rot || 0) * Math.PI) / 180;
    return this.y.opening(this.f, k, x, y, r, w);
  }
  keep(u, v, r) {
    const [x, y] = this.at(u, v);
    this.y.keep(this.f, x, y, r);
  }
  block(u, v, w, h, turn = 0) {
    const [x, y] = this.at(u, v);
    this.y.block(this.f, x, y, w, h, this.rot(turn));
  }
}
