// Kartenbauer, Generator „building“: das Gelände um Schenke und Gasthof. Landgasthof an der Landstraße mit Hof
// (Brunnen, Tränke, Wagen, Holzplatz, Abort, Misthaufen, Hühner), Stall mit Boxen und Heuboden, Garten, Baumgruppen,
// manchmal ein Teich. Stadtschenke auf schmalem, tiefem Grundstück an der Gasse, Nachbarhäuser als Dächer, Hinterhof
// mit Mauer und Pforte. Hafenkneipe am Kai mit Lagerhaus (Hauptgang, Ladegut in Blöcken), Gasse auf dem Kai, Waren in
// Gruppen an Hauswand und Stegköpfen, Stege mit Pollern und Booten, beim großen Hafen ein Schiff längsseits und ein
// Fischstand. Spelunke in einer engen Gasse. Waren und Hofgerät bleiben in ihrem Bereich (Kai, Hof, Gasse).
// Straßen laufen in Bögen und S-Kurven über die Karte (vor Haus und Hof nur abwärts, etwa jede vierte fast gerade), Wege
// und Fahrwege münden geschwungen und schräg ein, Breiten wechseln leicht; am Hafen ist nur der Kai gerade, daneben ein
// unregelmäßiges Ufer mit Kiesstrand und Schilf.
// Alles in Feldern im Grundplan (Straße unten, Hof rechts); building.js dreht und spiegelt danach.
import { C, addRoom, innerWalls, cellDoor, shuffle } from './building-core.js';
import { fillRoom, reservePaths, roomDoorCells } from './building-furnish.js';
import { tavernDims, tavernHouse } from './building-tavern.js';
import { roofDims, roofV } from './building-dims.js';

const ri = (P, a, b) => a + Math.floor(P.R() * (b - a + 1));

/** Leicht geschwungene Linie von (x0, y) nach (x1, y) in px: alle ~3 Felder ein Punkt, Ausschlag amp. */
export function wavy(P, x0, x1, y, amp, step = 3 * C) {
  const pts = [];
  const ph = P.rnd(0, 6.283);
  const len = P.rnd(10, 16) * C;
  for (let x = x0; x <= x1 + 1; x += step) pts.push([Math.round(x), Math.round(y + Math.sin(ph + (x / len) * 6.283) * amp)]);
  if (pts[pts.length - 1][0] < x1) pts.push([Math.round(x1), Math.round(y + Math.sin(ph + (x1 / len) * 6.283) * amp)]);
  return pts;
}

/**
 * Verlauf einer Straße quer über die Karte (West → Ost) als Mittellinie y(x) in Feldern um die Grundlinie y0: ein großer
 * Bogen oder eine S-Kurve über die Kartenbreite, eine Schräge und kleine Wellen. up(x)/down(x): wie weit die Linie an der
 * Stelle x (Felder) höchstens nach oben (zu den Häusern hin) bzw. nach unten ausweichen darf (Felder, ≥ 0) – vor Haus,
 * Hof und Palisade wenig, daneben mehr. Etwa jede vierte Straße bleibt fast gerade (straight). Liefert at(x) in Feldern.
 */
export function curveLine(G, y0, { up = () => 0, down = () => 2, straight = 0.25, amp = 1 } = {}) {
  const { P } = G;
  const x0 = -3;
  const n = Math.ceil((G.cols + 6) * 2) + 1; // Stützstellen alle halbe Felder
  const xs = Array.from({ length: n }, (_, i) => x0 + i / 2);
  const flat = P.R() < straight;
  const A1 = flat ? P.rnd(0.1, 0.3) : P.rnd(1.2, 2.4) * amp;
  const L1 = P.rnd(0.8, 1.6) * G.cols; // ein Bogen (L1 > Breite) oder eine S-Kurve (L1 < Breite)
  const A2 = flat ? 0.06 : P.rnd(0.15, 0.4);
  const L2 = P.rnd(5, 9);
  const slant = flat ? P.rnd(-0.02, 0.02) : P.rnd(-0.09, 0.09);
  const f1 = P.rnd(0, 6.283);
  const f2 = P.rnd(0, 6.283);
  const raw = xs.map((x) => slant * (x - G.cols / 2) + A1 * Math.sin(f1 + (6.283 * x) / L1) + A2 * Math.sin(f2 + (6.283 * x) / L2));
  // in das erlaubte Band einpassen: wo es eng ist (vor den Häusern), bestimmt das Band Lage und Ausschlag
  const tight = xs.map((x, i) => [up(x), down(x), raw[i]]).filter(([u]) => u < 0.4);
  let scale = 1;
  let off = 0;
  if (tight.length) {
    const lo = Math.min(...tight.map((q) => q[2]));
    const hi = Math.max(...tight.map((q) => q[2]));
    const room = Math.min(...tight.map((q) => q[1] + q[0]));
    if (hi - lo > room) scale = room / (hi - lo);
    const minUp = Math.min(...tight.map((q) => q[0]));
    off = -lo * scale - minUp + P.rnd(0, Math.max(0, room - (hi - lo) * scale));
  }
  const clampAt = (d) => d.map((v, i) => Math.max(-up(xs[i]), Math.min(down(xs[i]), v)));
  let d = clampAt(raw.map((v) => v * scale + off));
  // glätten (Knicke an den Grenzen des Bands runden) und wieder ins Band
  for (let pass = 0; pass < 3; pass++) {
    d = d.map((v, i) => {
      let s = 0;
      let w = 0;
      for (let k = -3; k <= 3; k++) {
        const q = d[Math.max(0, Math.min(n - 1, i + k))];
        s += q * (4 - Math.abs(k));
        w += 4 - Math.abs(k);
      }
      return s / w;
    });
    d = clampAt(d);
  }
  return (x) => {
    const t = Math.max(0, Math.min(n - 1.001, (x - x0) * 2));
    const i = Math.floor(t);
    return y0 + d[i] + (d[i + 1] - d[i]) * (t - i);
  };
}

/**
 * Pinselstriche längs einer Linie at(x) (Felder) von West nach Ost: kurze Stücke, deren Breite langsam wechselt (r ± vary).
 * list: scene.roads, scene.paths … Liefert die Striche.
 */
export function strokeAlong(G, list, at, r, { vary = 0.12, x0 = -1.5, x1 = G.cols + 1.5, step = 1 } = {}) {
  const { P } = G;
  const ph = P.rnd(0, 6.283);
  const len = P.rnd(7, 13);
  const out = [];
  for (let x = x0; x < x1; x += step) {
    const xb = Math.min(x1, x + step);
    const k = 1 + vary * Math.sin(ph + (6.283 * (x + step / 2)) / len);
    out.push({ k: 'brush', r: Math.round(r * k), pts: [[Math.round(x * C), Math.round(at(x) * C)], [Math.round(xb * C), Math.round(at(xb) * C)]] });
  }
  list.push(...out);
  return out;
}

/**
 * Geschwungener Weg von a nach b (Felder) als Bézierkurve: er verlässt a in Richtung da (z. B. gerade aus der Tür) und
 * mündet in Richtung db (schräg in die Straße, wie ein Abzweig); dazwischen ein seitlicher Bogen (bend, Felder). Die
 * Breite wechselt leicht. Liefert die Punkte (Felder).
 */
export function curvePath(G, list, a, b, r, { da = [0, 1], db = null, bend = null, vary = 0.15 } = {}) {
  const { P } = G;
  const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (dist < 0.3) return [a, b];
  const dbn = db || [P.R() < 0.5 ? -0.7 : 0.7, 1];
  const nb = Math.hypot(...dbn);
  const k1 = Math.min(1.6, dist * 0.35);
  const k2 = Math.min(2.4, dist * 0.45);
  const c1 = [a[0] + da[0] * k1, a[1] + da[1] * k1];
  const c2 = [b[0] - (dbn[0] / nb) * k2, b[1] - (dbn[1] / nb) * k2];
  // seitlicher Bogen quer zur Verbindung
  const bd = bend ?? P.rnd(-0.6, 0.6) * Math.min(1.5, dist / 3);
  const nx = -(b[1] - a[1]) / dist;
  const ny = (b[0] - a[0]) / dist;
  c1[0] += nx * bd;
  c1[1] += ny * bd;
  c2[0] += nx * bd;
  c2[1] += ny * bd;
  const m = Math.max(2, Math.ceil(dist / 0.8));
  const pts = [];
  for (let i = 0; i <= m; i++) {
    const t = i / m;
    const u = 1 - t;
    pts.push([u * u * u * a[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * b[0], u * u * u * a[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * b[1]]);
  }
  const ph = P.rnd(0, 6.283);
  for (let i = 0; i < m; i++) {
    const k = 1 + vary * Math.sin(ph + i * 0.9);
    list.push({ k: 'brush', r: Math.round(r * k), pts: [pts[i], pts[i + 1]].map(([x, y]) => [Math.round(x * C), Math.round(y * C)]) });
  }
  return pts;
}

/** Liegt der Punkt (px) auf einer Straße oder im Wasser (mit Rand e px)? Für Dinge, die draußen gestellt werden. */
export function onWay(G, x, y, e = 0) {
  const near = (st) => {
    const p = st.pts;
    if (p.length === 1) return Math.hypot(p[0][0] - x, p[0][1] - y) < st.r + e;
    for (let i = 1; i < p.length; i++) if (distSeg(x, y, { x1: p[i - 1][0], y1: p[i - 1][1], x2: p[i][0], y2: p[i][1] }) < st.r + e) return true;
    return false;
  };
  return G.scene.roads.some(near) || G.scene.water.some((st) => !st.sub && near(st));
}

/** Stück Zaun von (x0, y0) nach (x1, y1) in px aus Zaunfeldern (214 px). */
export function fence(G, x0, y0, x1, y1, force = false) {
  const { K } = G;
  const len = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.max(1, Math.round(len / 205));
  const rot = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    K.put(G.ground, 'fence', x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, rot + G.P.rnd(-2, 2), { s: len / n / 205, out: true, pad: 0, wallGap: 4, force });
  }
}

/** Nachbarhäuser als Dächer im Rechteck (Felder) – Reihe von Häusern verschiedener Breite längs einer Seite. */
export function roofRow(G, x0, y0, x1, y1, alongX = true) {
  const { K, P } = G;
  if (!K.known('roofBlock')) {
    G.scene.fills.push({ id: K.o.uid(), kind: 'houses', density: 1, seed: Math.floor(P.R() * 1e9), shape: { k: 'rect', x: x0 * C, y: y0 * C, w: (x1 - x0) * C, h: (y1 - y0) * C } });
    return;
  }
  const depth = alongX ? y1 - y0 : x1 - x0;
  const len = alongX ? x1 - x0 : y1 - y0;
  let p = 0;
  while (p < len) {
    let w = Math.min(len - p, ri(P, 3, 7));
    if (len - p - w > 0 && len - p - w < 3) w = len - p;
    const d = Math.min(depth, ri(P, Math.max(3, depth - 2), Math.min(8, depth)));
    for (let q = 0; q < w; q += 8) {
      const ww = Math.min(8, w - q);
      if (ww < 3) break;
      const dd = Math.min(8, d);
      const v = roofV(alongX ? ww : dd, alongX ? dd : ww, ri(P, 0, 3));
      const [rw, rh] = roofDims(v);
      const cx = alongX ? (x0 + p + q) * C + rw / 2 : (x1 * C - rw / 2);
      const cy = alongX ? (y1 * C - rh / 2) : (y0 + p + q) * C + rh / 2;
      K.put(G.ground, 'roofBlock', cx, cy, 0, { v, dims: [rw, rh], force: true });
      // was hinter einem flachen Haus frei bleibt, füllt ein zweites dahinter
      if (depth - dd >= 3) {
        const v2 = roofV(alongX ? ww : depth - dd, alongX ? depth - dd : ww, ri(P, 0, 3));
        const [w2, h2] = roofDims(v2);
        K.put(G.ground, 'roofBlock', alongX ? (x0 + p + q) * C + w2 / 2 : x0 * C + w2 / 2, alongX ? y0 * C + h2 / 2 : (y0 + p + q) * C + h2 / 2, 0, { v: v2, dims: [w2, h2], force: true });
      }
    }
    p += w;
  }
}

/** Füllbereich (Bäume, Büsche …) als Ellipse in Feldern. */
export const fill = (G, kind, cx, cy, rx, ry, density = 1) => G.scene.fills.push({ id: G.K.o.uid(), kind, density, seed: Math.floor(G.P.R() * 1e9), shape: { k: 'ellipse', cx: Math.round(cx * C), cy: Math.round(cy * C), rx: Math.round(rx * C), ry: Math.round(ry * C) } });

/**
 * Deckung im Freien: wo ein großes Stück Wiese ohne alles liegt (kein Haus, kein Gegenstand, kein Weg, kein Wasser,
 * kein Füllbereich), kommt eine kleine Gruppe Büsche, Felsen oder Bäume dazu – freie Fläche bleibt trotzdem.
 */
export function coverPass(G) {
  const { P, scene } = G;
  const fl = G.ground;
  const near = (pts, x, y, r) => pts.some(([a, b]) => Math.hypot(a - x, b - y) < r);
  // e: Radius der geplanten Gruppe (px) – sie darf nichts davon berühren (Palisade, Mauer, Haus, Weg)
  const busy = (x, y, e) => (G.keep || []).some(([a, b, c, d]) => x > a * C - C / 2 - e && x < c * C + C / 2 + e && y > b * C - C / 2 - e && y < d * C + C / 2 + e)
    || fl.rooms.some((r) => x > r.x - C - e && x < r.x + r.w + C + e && y > r.y - C - e && y < r.y + r.h + C + e)
    || fl.walls.some((w) => distSeg(x, y, w) < e + C / 2)
    || fl.objects.some((q) => Math.hypot(q.x - x, q.y - y) < 2.4 * C)
    || [...scene.roads, ...scene.paths, ...scene.water, ...scene.dirt].some((w) => near(w.pts, x, y, w.r + e * 0.8))
    || scene.fields.some((f) => near(f.pts, x, y, 3 * C))
    || scene.fills.some((f) => f.shape.k === 'ellipse' && ((x - f.shape.cx) / (f.shape.rx + e)) ** 2 + ((y - f.shape.cy) / (f.shape.ry + e)) ** 2 < 1);
  const kinds = scene.biome === 'desert' ? ['rocks', 'rocks', 'bushes'] : scene.biome === 'swamp' ? ['swamp', 'bushes'] : scene.biome === 'town' ? ['bushes', 'rocks'] : ['bushes', 'bushes', 'rocks', 'trees', 'mixed'];
  let added = 0;
  for (let y = 1.5 * C; y < G.rows * C - C; y += 3 * C) {
    for (let x = 1.5 * C; x < G.cols * C - C; x += 3 * C) {
      const px = x + P.rnd(-0.8, 0.8) * C;
      const py = y + P.rnd(-0.8, 0.8) * C;
      const rx = P.rnd(1, 1.8) * C;
      if (P.R() < 0.45 || busy(px, py, rx)) continue;
      scene.fills.push({ id: G.K.o.uid(), kind: kinds[Math.floor(P.R() * kinds.length)], density: 1.3, seed: Math.floor(P.R() * 1e9), shape: { k: 'ellipse', cx: Math.round(px), cy: Math.round(py), rx: Math.round(rx), ry: Math.round(rx * P.rnd(0.6, 1)) } });
      if (++added >= 14) return;
    }
  }
}

/** Abstand eines Punkts zu einer Wand { x1, y1, x2, y2 } (px). */
function distSeg(x, y, w) {
  const dx = w.x2 - w.x1;
  const dy = w.y2 - w.y1;
  const l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((x - w.x1) * dx + (y - w.y1) * dy) / l2));
  return Math.hypot(x - w.x1 - t * dx, y - w.y1 - t * dy);
}

/** Einzelner Gegenstand draußen in Feldern, mehrere Versuche um die Stelle. */
export function outside(G, t, x, y, rot = 0, opt = {}) {
  const { K, P } = G;
  // nicht auf Straße oder ins Wasser (Schilf darf ans Ufer)
  const [sw, sh] = K.sizeOf(t);
  const e = opt.onWay ? -1e9 : (Math.min(sw, sh) * (opt.s ?? 1)) / 2;
  for (let k = 0; k < (opt.tries ?? 12); k++) {
    const r = k * (opt.spread ?? 0.4);
    const px = (x + (k ? P.rnd(-r, r) : 0)) * C;
    const py = (y + (k ? P.rnd(-r, r) : 0)) * C;
    const rot2 = rot + (k ? P.rnd(-15, 15) : 0);
    if (e > -1e8 && t !== 'reeds' && onWay(G, px, py, e)) continue;
    const o = K.put(G.ground, t, px, py, rot2, { out: true, ...opt });
    if (o) return o;
  }
  return null;
}

/** Abort (Häuschen) und Weg dahin. */
export function privy(G, x, y, rot, opt = {}) {
  return outside(G, G.K.known('privy') ? 'privy' : 'crate', x, y, rot, { spread: 0.5, tries: 20, ...opt });
}

/**
 * Stall mit Boxen (2×2), Gang (2) und Sattelkammer; Tor zum Hof. (x, y) linke obere Ecke, len = Länge in Feldern,
 * vertical: Boxen an der Ostwand, Tor in der Westwand. Liefert { room, gate, hay } – hay = Heuboden für oben.
 */
export function stable(G, x, y, len, vertical, horses) {
  const { K, P } = G;
  const fl = G.ground;
  const uid = K.o.uid;
  // Grundplan senkrecht: Breite 4 (Boxen 2 + Gang 2), Länge len (Sattelkammer 2 oben, dann Boxen)
  const w = vertical ? 4 : len;
  const h = vertical ? len : 4;
  const tack = addRoom(fl, uid, x, y, vertical ? 4 : 2, vertical ? 2 : 4, 'wood', { name: 'tack', timber: true });
  tack.timber = true;
  const main = addRoom(fl, uid, vertical ? x : x + 2, vertical ? y + 2 : y, vertical ? 4 : len - 2, vertical ? len - 2 : 4, 'earth', { name: 'stable', timber: true });
  main.timber = true;
  innerWalls(fl, uid);
  // Tor zum Hof (Westwand bzw. Südwand), Tür zur Sattelkammer
  const n = Math.floor((len - 2) / 2); // Boxen
  let gate;
  if (vertical) {
    gate = cellDoor(K, fl, x, y + 2 + Math.max(0, Math.floor((len - 2) / 2) - 1), 3, 'gate', 140);
    cellDoor(K, fl, x + 1, y + 1, 2);
  } else {
    gate = cellDoor(K, fl, x + 2 + Math.max(0, Math.floor((len - 2) / 2) - 1), y + 3, 2, 'gate', 140);
    cellDoor(K, fl, x + 1, y + 3, 1);
  }
  // Leiter zum Heuboden in der Sattelkammer
  const [lx, ly] = vertical ? [x + 3, y] : [x, y + 3];
  K.put(fl, K.known('ladder') ? 'ladder' : 'hatch', lx * C + C / 2, ly * C + C / 2, vertical ? 0 : 90, { flat: true, m: 0, s: K.known('ladder') ? 1 : 0.5 });
  K.reserve(fl, lx, ly);
  // Boxen: Trennwände aus Brettern, Pferde, Heu, Tränkeimer
  for (let i = 0; i < n; i++) {
    const [cx, cy] = vertical ? [(x + 3) * C, (y + 2 + i * 2 + 1) * C] : [(x + 2 + i * 2 + 1) * C, (y + 1) * C];
    if (i < n) {
      // Trennwand zwischen den Boxen (nach jeder Box außer der letzten)
      const [dx, dy] = vertical ? [cx, (y + 2 + i * 2 + 2) * C] : [(x + 2 + i * 2 + 2) * C, cy];
      if (i < n - 1) K.put(fl, K.known('stallDivider') ? 'stallDivider' : 'fence', dx, dy, vertical ? 0 : 90, { force: true, s: K.known('stallDivider') ? 1 : 0.62 });
    }
    // Pferd quer in der Box (Kopf zur Wand)
    if (i < horses && K.known('stableHorse')) K.put(fl, 'stableHorse', cx + (vertical ? 4 : 0), cy + (vertical ? 0 : -4), (vertical ? 90 : 0) + P.rnd(-12, 12), { room: main, force: true, v: Math.floor(P.R() * 1e6) });
    else K.put(fl, 'hay', cx + (vertical ? 24 : P.rnd(-20, 20)), cy + (vertical ? P.rnd(-20, 20) : -24), P.rnd(0, 360), { room: main, s: 0.8 });
    K.put(fl, 'strawFloor', cx + P.rnd(-10, 10), cy + P.rnd(-10, 10), P.rnd(0, 360), { flat: true });
  }
  // Gang freihalten
  if (vertical) K.reserveRect(fl, x, y + 2, x + 2, y + len);
  else K.reserveRect(fl, x + 2, y + 2, x + len, y + 4);
  // Sattelkammer: Sättel (Regal), Truhe, Seil, Heuballen
  const tk = tack;
  K.against(fl, tk, vertical ? 0 : 3, (vertical ? tk.w : tk.h) / 2, K.known('saddleRack') ? 'saddleRack' : 'weaponRack', { low: true });
  K.put(fl, 'chest', tk.x + 40, tk.y + tk.h - 32, 0, { room: tk });
  K.put(fl, 'ropeCoil', tk.x + tk.w - 38, tk.y + tk.h - 38, 0, { room: tk });
  // Heuboden: über dem ganzen Stall, Leiter in der Sattelkammer
  return { main, tack, gate, hay: { x, y, w, h, lx, ly, lrot: vertical ? 0 : 90 } };
}

// --- Landgasthof --------------------------------------------------------------------------------------------------------

/** Landgasthof an der Landstraße. */
export function siteInn(G) {
  const { K, P, params, scene } = G;
  const fl = G.ground;
  const S = params.size === 'S' ? 0 : params.size === 'M' ? 1 : 2;
  const dim = tavernDims('inn', params.size, P);
  const { W, D, k } = dim;
  const YW = [9, 10, 12][S] + ri(P, 0, 1); // Hofbreite samt Stall
  const bx = ri(P, 3, 4);
  const backM = ri(P, 4, 5);
  const by = backM;
  const roadY = by + D + 3.3; // höchste Lage der Straßenmitte vor Haus und Hof (Felder)
  const sag = 3.2; // so weit darf sie davor nach unten ausschwingen
  G.cols = Math.max([28, 34, 42][S], bx + W + 1 + YW + 3);
  const pond = S === 2 || P.R() < 0.4;
  G.rows = Math.max([20, 24, 28][S], Math.ceil(roadY + sag + (pond ? 7 : 3)));
  // Hof östlich des Hauses
  const yx0 = bx + W + 1;
  const yx1 = yx0 + YW;
  // Landstraße in Bögen über die ganze Breite: vor Haus und Hof nur nach unten, daneben darf sie auch steigen
  const front = (x) => Math.max(bx - 1.5 - x, x - yx1 - 1.5, 0);
  const road = curveLine(G, roadY, { up: (x) => Math.min(3.5, front(x) * 0.8), down: () => sag });
  G.roadAt = road;
  strokeAlong(G, scene.roads, road, 92);
  const yy0 = by - 1;
  const yy1 = by + D + 1;
  const sVert = P.R() < 0.6;
  const horses = { empty: ri(P, 0, 1), some: ri(P, 1, 3), full: 6 }[params.crowd] ?? 2;
  let st;
  const B = { bx, by, W, D, k, yardSide: 1, porch: P.R() < 0.55, bay: P.R() < 0.4 && S > 0 };
  // Kellerluke: hinten oder an der Hofseite
  B.cellarHatch = P.R() < 0.5 ? { side: 0 } : null; // Stelle wählt cellar() (nicht vor einer Tür)
  G.wantCellar = true;
  G.wantUp = true;
  if (sVert) {
    const len = Math.min(yy1 - yy0 - 1, [8, 10, 12][S]);
    st = stable(G, yx1 - 4, yy0, len, true, horses);
  } else {
    const len = Math.min(YW, [8, 10, 12][S]);
    st = stable(G, yx1 - len, yy0 - 1, len, false, horses);
  }
  G.hayloft = st.hay;
  G.keep = [[yx0, yy0, yx1, yy1]];
  const out = tavernHouse(G, B);
  // Hof: Boden (gepflastert oder festgetretene Erde)
  const ox0 = yx0 - 0.5;
  const oy1 = yy1 + 0.6;
  // Pflaster nur auf dem freien Hof: neben dem senkrechten bzw. unter dem waagrechten Stall (der reicht bis by + 2)
  if (params.wealth > 0.55) addRoom(fl, K.o.uid, Math.round(yx0), sVert ? by : by + 2, Math.round((sVert ? yx1 - 4 : yx1) - yx0), sVert ? D : D - 2, 'cobble', { open: true, name: 'yard' });
  // Einfahrt im Zaun längs der Straße (Lage hier schon gewählt: der Fahrweg führt hindurch)
  const gate0 = yx0 + 1 + ri(P, 0, 2);
  const gm = gate0 + 1.6; // Mitte der Einfahrt
  if (params.wealth <= 0.55) scene.dirt.push({ k: 'brush', r: 150, pts: [[(yx0 + 2) * C, (by + 2) * C], [(yx0 + YW / 2) * C, (by + D / 2) * C], [(yx0 + 2) * C, (by + D - 1) * C], [gm * C, (oy1 - 0.6) * C]] });
  // Fahrweg vom Hof durch die Einfahrt im Bogen auf die Straße, Fußweg von der Haupttür, beide münden schräg ein
  const gx2 = gm + P.rnd(-2, 2);
  curvePath(G, scene.dirt, [gm, oy1 - 0.8], [gx2, road(gx2)], 62, { db: [gx2 < gm ? -0.8 : 0.8, 1], bend: P.rnd(-0.4, 0.4) });
  const [mi, mj] = out.mainCell;
  const mx2 = mi + 0.5 + P.rnd(-1.8, 1.8);
  curvePath(G, scene.paths, [mi + 0.5, mj], [mx2, road(mx2)], 30, { db: [mx2 < mi + 0.5 ? -0.7 : 0.7, 1] });
  // Veranda vor der Tür
  if (B.porch) {
    const pw = ri(P, 4, 6);
    const px0 = Math.max(bx, Math.min(bx + W - pw, mi - Math.floor(pw / 2)));
    const blocked = out.rooms.bay && out.rooms.bay.x < (px0 + pw) * C && out.rooms.bay.x + out.rooms.bay.w > px0 * C;
    if (!blocked) {
      const porch = addRoom(fl, K.o.uid, px0, by + D, pw, 2, 'woodLight', { open: true, name: 'porch' });
      K.reserve(fl, mi, by + D);
      K.reserve(fl, mi, by + D + 1);
      const side = mi - px0 > px0 + pw - 1 - mi ? -1 : 1;
      const bxp = (side < 0 ? (px0 + mi) / 2 : (mi + 1 + px0 + pw) / 2) * C;
      K.put(fl, 'bench', bxp, (by + D) * C + 22, 0, { room: porch, s: Math.min(1, ((side < 0 ? mi - px0 : px0 + pw - mi - 1) * C - 20) / 216), m: 2 });
      K.put(fl, 'barrel', (side < 0 ? px0 + pw - 0.5 : px0 + 0.5) * C, (by + D + 1) * C, 0, { room: porch, m: 2 });
      if (K.known('planter')) K.put(fl, 'planter', bxp, (by + D + 1.55) * C, 0, { room: porch, m: 1 });
    }
  }
  // Wirtshausschild und Laterne an der Haupttür
  const sign = K.known('innSign') ? 'innSign' : 'signpost';
  K.put(fl, sign, mi * C + C / 2 + (P.R() < 0.5 ? -1 : 1) * 78, (by + D) * C + 16, 0, { out: true, wallGap: 0, force: true });
  if (params.time !== 'day') K.put(fl, 'lantern', mi * C + C / 2 + 60, (by + D) * C + 20, 0, { force: true });
  // Hof: Brunnen, Tränke am Stall, Wagen, Holzplatz mit Hackklotz an der Küchentür, Kisten, Misthaufen, Abort, Hühner
  const openX1 = sVert ? yx1 - 4 : yx1;
  const openY0 = sVert ? yy0 : yy0 + 4;
  outside(G, 'well', (yx0 + openX1) / 2 + P.rnd(-1, 1), (openY0 + yy1) / 2 + P.rnd(-1, 0.5), 0);
  if (sVert) outside(G, 'trough', openX1 - 0.9, st.gate.y / C + 2.2, 90, { spread: 0.3 });
  else outside(G, 'trough', st.gate.x / C - 2.4, openY0 + 0.9, 0, { spread: 0.3 });
  outside(G, P.R() < 0.5 ? 'wagon' : 'cart', yx0 + 1.6, openY0 + 2.4, P.rnd(-20, 20), { spread: 0.6 });
  const kb = out.doors[0];
  const kx = kb.x / C;
  const ky = kb.y / C;
  const nearKitchen = (t, dx, dy, rot = 0) => outside(G, t, kx + dx, ky + dy, rot, { spread: 0.5 });
  if (kb.a) {
    nearKitchen('logs', 1.5, -1.2, 90);
    nearKitchen('choppingBlock', 2.4, 0.2);
    nearKitchen('crate', 0.7, 1.2);
    nearKitchen('barrel', 0.7, -0.9);
  } else {
    nearKitchen('logs', -1.6, -0.8);
    nearKitchen('choppingBlock', 0.3, -2);
    nearKitchen('crate', 1.4, -0.7);
  }
  if (sVert) outside(G, 'dungHeap', openX1 - 1.3, yy0 + 1.4, 0, { spread: 0.5 });
  else outside(G, 'dungHeap', yx0 + 1.4, openY0 + 0.6, 0, { spread: 0.6 });
  privy(G, bx + W + 0.9, by - 1.7, 0);
  for (let i = 0; i < (params.crowd === 'empty' ? 1 : 2); i++) outside(G, 'chickens', (yx0 + openX1) / 2 + P.rnd(-2, 2), (openY0 + yy1) / 2 + P.rnd(-2, 2), P.rnd(0, 360), { spread: 0.8 });
  // Zaun längs der Straße mit breiter Einfahrt, Wegweiser am Straßenrand
  fence(G, ox0 * C, oy1 * C, gate0 * C, oy1 * C);
  fence(G, (gate0 + 3.2) * C, oy1 * C, (sVert ? yx1 : yx1) * C, oy1 * C);
  outside(G, 'signpost', gate0 + 3.8, road(gate0 + 3.8) - 1.75, 180, { spread: 0.3 });
  if (params.time !== 'day') outside(G, 'streetLamp', gate0 - 0.4, oy1 + 0.6, 0, { spread: 0.2 });
  // Garten hinter dem Haus, Bäume und Büsche am Rand, manchmal ein Teich
  if (K.known('field') || true) {
    const gw = Math.min(W - 2, 6);
    const gx = bx + 1;
    scene.fields.push({ id: K.o.uid(), pts: [[gx * C, 0.6 * C], [(gx + gw) * C, 0.6 * C], [(gx + gw) * C, (by - 1.4) * C], [gx * C, (by - 1.4) * C]], crop: 'veg', border: 'fence', seed: Math.floor(P.R() * 1e9) });
  }
  fill(G, 'trees', (bx - 0.8) / 2, G.rows / 2 - 2, Math.max(1.2, (bx - 0.8) / 2 + 0.6), G.rows / 3);
  fill(G, 'mixed', G.cols - 1.5, G.rows / 3, 2, G.rows / 3.5);
  fill(G, 'bushes', bx + W / 2, road(bx + W / 2) + 3, W / 2.5, 1.2, 0.7);
  const px1 = P.rnd(4, G.cols - 6);
  let py1 = 0;
  for (let x = px1 - 2; x <= px1 + 4; x += 0.5) py1 = Math.max(py1, road(x) + 3.4);
  if (pond && G.rows - py1 >= 2.4) {
    // Teich jenseits der Straße, mit Schilf
    scene.water.push({ k: 'brush', r: 120, pts: [[px1 * C, py1 * C], [(px1 + 2) * C, (py1 + 0.6) * C]] });
    outside(G, 'reeds', px1 - 1.6, py1 - 0.6, 0, { tries: 6 });
    outside(G, 'reeds', px1 + 3.4, py1 + 0.4, 0, { tries: 6 });
    fill(G, 'trees', px1 + 7, py1 + 1, 3, 1.6);
  }
  fill(G, 'trees', G.cols - 1, 2.2, 2.4, 1.8);
  coverPass(G);
  return { B, out };
}

// --- Stadtschenke und Spelunke ------------------------------------------------------------------------------------

/** Stadtschenke (schmal, tief, an der Gasse) bzw. Spelunke (enge Gasse, ärmlich). */
export function siteTown(G, seedy) {
  const { K, P, params, scene } = G;
  const fl = G.ground;
  const S = params.size === 'S' ? 0 : params.size === 'M' ? 1 : 2;
  const { W, D, k } = tavernDims(seedy ? 'seedy' : 'city_tavern', params.size, P);
  const alley = seedy ? 2 : ri(P, 1, 2); // Seitengasse (Osten) zum Hinterhof
  const yardD = ri(P, 3, 5);
  const street = seedy ? 3 : 4;
  G.cols = Math.max(seedy ? [22, 26, 30][S] : [24, 28, 32][S], W + alley + 10);
  G.rows = Math.max(seedy ? [18, 22, 26][S] : [20, 24, 28][S], D + yardD + street + 3);
  const bx = Math.max(4, Math.floor((G.cols - W - alley) / 2) + ri(P, -2, 1));
  const by = G.rows - street - D - 1; // eine Reihe mehr unten: dort darf die Straße ausschwingen
  const yy = by - yardD;
  // Straße bzw. Gasse vorn: liegt an den Hausfronten an, schwingt nach unten leicht aus, Breite wechselt
  const sr = seedy ? 78 : 112;
  const street0 = by + D + sr / C + 0.05;
  const streetAt = curveLine(G, street0, { up: () => 0, down: () => Math.min(1.1, G.rows - 0.4 - street0), amp: 0.6, straight: 0.35 });
  strokeAlong(G, scene.roads, streetAt, sr, { vary: 0.1 });
  // vor den Hausfronten bleibt die Straße gepflastert, auch wo sie ausschwingt
  strokeAlong(G, scene.roads, () => by + D + sr / C * 0.6, sr * 0.6, { vary: 0.05 });
  // Seitengasse vom Hof zur Straße
  const ax = bx + W + alley / 2;
  scene.paths.push({ k: 'brush', r: alley * 30, pts: [[ax * C, (yy - 1) * C], [ax * C + P.rnd(-10, 10), (by + D / 2) * C], [ax * C, (by + D + 1) * C]] });
  G.wantCellar = true;
  G.wantUp = true;
  const B = { bx, by, W, D, k, yardSide: 1, cellarHatch: { side: 2 } }; // Kellerluke an der Straße, Stelle wählt cellar()
  // Nachbarhäuser links und rechts, hinter dem Hof – vor dem Haus gesetzt, damit keine Fenster in sie hinein gehen
  roofRow(G, 0, by - 2, bx, by + D, false);
  if (bx + W + alley < G.cols) roofRow(G, bx + W + alley, by - 1, G.cols, by + D, false);
  if (yy - 2 >= 3) roofRow(G, 0, 0, G.cols, yy - 2, true);
  const out = tavernHouse(G, B);
  // Hinterhof mit Mauer, Pforte zur hinteren Gasse
  const yardOpen = addRoom(fl, K.o.uid, bx, yy, W, yardD, seedy ? 'earth' : 'cobble', { open: true, name: 'yard' });
  void yardOpen;
  const wall = (x1, y1, x2, y2) => fl.walls.push({ id: K.o.uid(), x1: x1 * C, y1: y1 * C, x2: x2 * C, y2: y2 * C, kind: 'stone' });
  const gx = bx + ri(P, 1, W - 3);
  wall(bx, yy, gx, yy);
  wall(gx + 1, yy, bx + W + alley, yy);
  cellDoor(K, fl, gx, yy, 0, 'door');
  wall(bx, yy, bx, by);
  // Durchgang vom Hof in die Seitengasse: Lücke
  wall(bx + W + alley, yy, bx + W + alley, by + 1);
  // Hinten eine schmale Gasse am oberen Rand
  if (yy >= 2) strokeAlong(G, scene.paths, curveLine(G, yy - 1, { up: () => 0.25, down: () => 0.25, amp: 0.3 }), 40, { vary: 0.18 });
  // Hof: Abort, Brunnen, Kisten und Fässer an der Küchentür, Holz – alles innerhalb der Hofmauer bzw. der Gasse
  const kb = out.doors[0];
  const yardR = { x: bx * C, y: yy * C, w: W * C, h: yardD * C };
  const alleyR = { x: (bx + W) * C, y: yy * C, w: alley * C, h: (by + D - yy) * C };
  const inYard = { room: yardR, m: 10 };
  const inAlley = { room: alleyR, m: 6 };
  privy(G, bx + (P.R() < 0.5 ? 0.9 : W - 0.9), yy + 1, 0, inYard);
  outside(G, 'well', bx + W / 2 + P.rnd(-1, 1), yy + yardD / 2, 0, { spread: 0.5, ...inYard });
  // die Küchentür führt in den Hof (Nordwand) oder in die Gasse (Ostwand)
  const kOpt = kb.a ? inAlley : inYard;
  cluster(G, kb.a ? bx + W + alley / 2 : kb.x / C + 1.6, kb.a ? kb.y / C - 1.3 : kb.y / C - 1, kb.a ? ['barrel', 'crate'] : ['crateStack', 'barrel', 'crate'], { ...kOpt, out: true, wallGap: 4 });
  outside(G, 'logs', bx + 1.2, by - 0.7, 0, { spread: 0.4, ...inYard });
  if (seedy) {
    for (let i = 0; i < 3; i++) outside(G, i ? 'crate' : 'brokenCrate', bx + W + alley / 2, by + 1 + P.rnd(0, D - 2), P.rnd(0, 360), { spread: 0.4, ...inAlley });
    for (let i = 0; i < 3; i++) {
      const x = P.rnd(1, G.cols - 1);
      K.put(fl, 'puddle', x * C, streetAt(x) * C + P.rnd(-40, 40), P.rnd(0, 360), { flat: true, s: 0.6 });
    }
  } else {
    outside(G, 'barrel', bx + W + alley / 2, by + D - 1.2, 0, { spread: 0.3, ...inAlley });
    outside(G, 'crate', bx + W + alley / 2, by + D - 2.2, 0, { spread: 0.3, ...inAlley });
  }
  // Wirtshausschild, Laternen
  const [mi] = out.mainCell;
  K.put(fl, K.known('innSign') ? 'innSign' : 'signpost', mi * C + C / 2 + 80, (by + D) * C + 16, 0, { force: true });
  if (params.time !== 'day') {
    K.put(fl, 'streetLamp', (mi - 2) * C, (by + D) * C + 40, 0, { out: true });
    if (!seedy) K.put(fl, 'streetLamp', (bx + W + alley + 3) * C, (by + D + 0.5) * C, 0, { out: true });
  }
  // Nachbarhäuser links und rechts, gegenüber der Straße
  return { B, out };
}

// --- Hafenkneipe ----------------------------------------------------------------------------------------------------

/**
 * Warengruppe: Stücke dicht beieinander um (x, y) in Feldern, gerade ausgerichtet (0/90/180/270° mit wenig Spiel) –
 * so stehen Waren auf einem Kai oder im Hof, nicht wie verstreut. opt wie K.put (room, out, m …), fl: Stockwerk.
 */
export function cluster(G, x, y, types, opt = {}) {
  const { K, P } = G;
  const fl = opt.fl || G.ground;
  const placed = [];
  for (const t of types) {
    let ok = null;
    for (let k = 0; k < 24 && !ok; k++) {
      const a = P.rnd(0, 6.283);
      const d = k ? P.rnd(0.45, 0.75 + k * 0.05) : 0;
      ok = K.put(fl, t, (x + Math.cos(a) * d) * C, (y + Math.sin(a) * d * (opt.flatY ?? 1)) * C, Math.floor(P.R() * 4) * 90 + P.rnd(-7, 7), { pad: 1, ...opt });
    }
    if (ok) placed.push(ok);
  }
  return placed;
}

/**
 * Lagerhaus füllen: Hauptgang (2 Felder) vom Tor zur Hintertür, Quergang zur Tür des Schankraums, links und rechts
 * davon Ladegut in Blöcken von zwei Feldern Tiefe mit einem Feld Gang dazwischen (jeder Block grenzt an einen Gang).
 * r: Raum, c: { i0, j0, w, h } in Feldern, aisle: erste Spalte des Hauptgangs, cross: Zeile des Quergangs (oder -1).
 */
function warehouseRows(G, fl, r, c, aisle, cross) {
  const { K, P } = G;
  const small = ['crate', 'crate', 'barrel', 'sack', 'crate', 'barrel']; // je ein Feld
  for (let j = c.j0; j < c.j0 + c.h; j++) {
    K.reserve(fl, aisle, j);
    K.reserve(fl, aisle + 1, j);
  }
  if (cross >= 0) for (let i = c.i0; i < aisle; i++) K.reserve(fl, i, cross);
  const one = (t, x, y) => K.put(fl, t, x * C + P.rnd(-3, 3), y * C + P.rnd(-3, 3), Math.floor(P.R() * 4) * 90 + P.rnd(-5, 5), { room: r, m: 2, pad: 1 });
  /** Block von 2 × 2 Feldern ab (i, j): Kistenstapel, vier Kisten (Palette), vier Fässer oder Fassbock mit Säcken. */
  const block = (i, j) => {
    const q = P.R();
    if (q < 0.4 && K.put(fl, 'crateStack', (i + 1) * C, (j + 1) * C, Math.floor(P.R() * 4) * 90 + P.rnd(-3, 3), { room: r, m: 3, pad: 1 })) return true;
    if (q >= 0.4 && q < 0.55 && K.put(fl, 'barrelRack', (i + 1) * C, (j + 0.72) * C, P.rnd(-3, 3), { room: r, m: 3, pad: 1 })) {
      one('sack', i + 0.5, j + 1.62);
      one('sack', i + 1.5, j + 1.62);
      return true;
    }
    const t = q < 0.8 ? 'crate' : 'barrel';
    let n = 0;
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (P.R() < 0.9 && one(t, i + a + 0.5, j + b + 0.5)) n++;
    return n > 0;
  };
  // Blöcke: Zeilen in Dreiergruppen (2 Ware, 1 Gang), am Tor beginnend (dort bleibt die erste Reihe frei)
  const rows = [];
  for (let j = c.j0 + c.h - 2; j >= c.j0; j -= 3) rows.push(j - 1 >= c.j0 ? j - 1 : j);
  for (const [i0, i1] of [[c.i0, aisle], [aisle + 2, c.i0 + c.w]]) {
    if (i1 - i0 < 1) continue;
    for (const j of rows) {
      for (let i = i0; i < i1; ) {
        // zwei Felder breit: ein Block, sonst Einzelstücke übereinander
        if (i + 1 < i1 && block(i, j)) {
          i += 2;
          continue;
        }
        for (const dj of [0, 1]) if (P.R() < 0.85) one(small[Math.floor(P.R() * small.length)], i + 0.5, j + dj + 0.5);
        i += 1;
      }
    }
  }
}

/**
 * Hafenkneipe am Kai: Wasser unten, Kai mit Gasse vor den Häusern, Steg(e) mit Booten, Lagerhaus angebaut (Tor zum Kai,
 * Tür zum Schankraum, Hintertür), Waren in Gruppen am Lagerhaus und an den Stegköpfen, beim großen Hafen ein Schiff
 * längsseits mit Laufplanke. Taverne mit Netz an der Wand, Fasstischen und einer Spielecke.
 */
export function siteDock(G) {
  const { K, P, params, scene } = G;
  const fl = G.ground;
  const uid = K.o.uid;
  const S = params.size === 'S' ? 0 : params.size === 'M' ? 1 : 2;
  const { W, D, k } = tavernDims('dock_tavern', params.size, P);
  const WH = [5, 6, 8][S]; // Lagerhaus
  const qd = S ? 4 : 3; // Kaitiefe
  G.cols = Math.max([26, 32, 38][S], W + WH + 8);
  G.rows = Math.max([20, 24, 28][S], D + qd + 9);
  const bx = ri(P, 2, Math.max(2, G.cols - W - WH - 4));
  const by = ri(P, 3, 4);
  const qy = by + D; // Kai beginnt an der Front
  const wy = qy + qd; // Wasserkante am Kai
  // Stege, dann der Kai: vor den Häusern und Stegen, manchmal über die ganze Breite; daneben natürliches Ufer
  const pierX = [bx + W + 1 + ri(P, 0, Math.max(0, WH - 3))];
  if (S === 2 && bx >= 5) pierX.push(ri(P, 1, bx - 3));
  const long = P.R() < 0.25;
  let qx0 = Math.min(bx, ...pierX) - ri(P, 1, 4);
  let qx1 = Math.max(bx + W + WH, ...pierX.map((x) => x + 2)) + ri(P, 1, 4);
  if (long || qx0 <= 2) qx0 = 0;
  if (long || qx1 >= G.cols - 2) qx1 = G.cols;
  // Uferlinie: am Kai gerade (knapp unter der Kaikante), daneben unregelmäßig mit Buchten und Landzungen; nahe am Kai
  // steigt das Wasser nicht über die Kaikante (sonst liefe es um die Kaiecke)
  const sh = curveLine(G, 0, { up: () => 0.9, down: () => 1.6, straight: 0, amp: 0.55 });
  const sh2 = [P.rnd(0, 6.283), P.rnd(2.5, 4)];
  const shore = (x) => {
    if (x >= qx0 && x <= qx1) return wy - 0.05;
    const dq = x < qx0 ? qx0 - x : x - qx1; // Abstand zum Kai
    let off = sh(x) + 0.3 * Math.sin(sh2[0] + (6.283 * x) / sh2[1]);
    if (dq < 2) off = Math.max(off, 0) * Math.min(1, dq / 1.2) + 0.15 * (1 - Math.min(1, dq / 1.2));
    return wy + Math.max(-0.9, Math.min(1.6, off));
  };
  for (let x = -2.5; x < G.cols + 2.5; x += 0.5) {
    scene.water.push({ k: 'brush', r: 52, pts: [[Math.round(x * C), Math.round((shore(x) + 0.75) * C)], [Math.round((x + 0.5) * C), Math.round((shore(x + 0.5) + 0.75) * C)]] });
  }
  for (let x = -2; x <= G.cols + 2; x += 1) scene.water.push({ k: 'brush', r: 72, pts: [[Math.round(x * C), Math.round((shore(x) + 1.25) * C)], [Math.round(x * C), Math.round((wy + 4.6) * C)]] });
  for (const yy of [wy + 5.2, G.rows + 1.5]) scene.water.push({ k: 'brush', r: 150, pts: wavy(P, -3 * C, (G.cols + 3) * C, yy * C, 0.15 * C) });
  // Kiesstrand am natürlichen Ufer
  for (let x = -1.5; x < G.cols + 1.5; x += 1) {
    if (x > qx0 - 0.8 && x < qx1 + 0.3) continue;
    scene.grounds.push({ k: 'brush', g: 'gravel', r: Math.round(P.rnd(38, 52)), pts: [[Math.round(x * C), Math.round((shore(x) - 0.3) * C)], [Math.round((x + 1) * C), Math.round((shore(x + 1) - 0.3) * C)]] });
  }
  // Kai (gepflastert, ohne Wände), Steg(e) aus Planken ins Wasser
  const quay = addRoom(fl, uid, qx0, qy, qx1 - qx0, qd, 'cobble', { open: true, name: 'quay' });
  const piers = [];
  const pierLen = () => Math.max(3, Math.min(G.rows - wy - 1, ri(P, 5, 7)));
  for (const x of pierX) piers.push(addRoom(fl, uid, x, wy, 2, pierLen(), 'wood', { open: true, name: 'pier' }));
  G.wantCellar = true;
  G.wantUp = true;
  const B = { bx, by, W, D, k, yardSide: 1, cellarHatch: null, kitchenBack: 'north' };
  // Lagerhaus östlich (vorher angelegt: die Trennwand und die Seitentür des Schankraums entstehen mit dem Haus)
  const wh = addRoom(fl, uid, bx + W, by + 1, WH, D - 1, 'wood', { name: 'warehouse', timber: true });
  wh.timber = true;
  const out = tavernHouse(G, B);
  // Lagerhaus: Tor zum Kai, Hintertür in derselben Spalte (ein gerader Hauptgang), Ware in Blöcken
  // schmales Lager: Hauptgang an der Wand zum Schankraum (dessen Seitentür öffnet direkt hinein), breites: in der Mitte
  const ga = bx + W + (WH <= 6 ? 0 : Math.floor(WH / 2) - (P.R() < 0.5 ? 1 : 0));
  const gate = cellDoor(K, fl, ga, by + D - 1, 2, 'gate', 140);
  cellDoor(K, fl, ga + (P.R() < 0.5 ? 0 : 1), by + 1, 0);
  const sideRow = out.sideDoor ? Math.floor(out.sideDoor.y / C) : -1;
  const whc = { i0: bx + W, j0: by + 1, w: WH, h: D - 1 };
  // Schreibpult des Lagerverwalters am Tor
  K.against(fl, wh, 1, wh.h - 110, 'desk', { with: 'chair' }) || K.against(fl, wh, 3, wh.h - 110, 'desk', { with: 'chair' });
  warehouseRows(G, fl, wh, whc, ga, sideRow);
  reservePaths(K, fl, G.cols, G.rows, roomDoorCells(fl, wh));
  fillRoom(K, fl, wh, { corner: [['ropeCoil', 1], ['net', 1], ['sack', 2]] }, { hot: 4 });
  const night = params.time !== 'day';
  if (night) K.put(fl, 'lantern', (ga + 1) * C, (by + D - 1.6) * C, 0, { room: wh, top: true });

  // Kai: Waren an den Häusern (vordere Reihen), dann eine freie Gasse, an der Kante Poller und Taue; von jeder Tür
  // ein gerader Weg zur Gasse
  const lane = qy + qd - 2;
  const band = lane - qy; // Reihen für Waren an den Häusern
  for (let i = qx0; i < qx1; i++) K.reserve(fl, i, lane);
  for (const q of fl.openings) {
    if (q.k === 'window' || q.a || Math.abs(q.y - qy * C) > 1) continue;
    const n = Math.max(1, Math.round(q.w / C));
    for (let a = 0; a < n; a++) for (let j = qy; j < lane; j++) K.reserve(fl, Math.floor((q.x - (n * C) / 2) / C) + a, j);
  }
  const onQuay = { room: quay, m: 6, out: true, wallGap: 6 };
  // Gruppe am Lagerhaus neben dem Tor (an der Hauswand)
  const gx = gate.x / C;
  const gs = P.R() < 0.5 ? -1 : 1;
  cluster(G, gx + gs * 2.6, qy + band / 2, band > 1 ? ['crateStack', 'crate', 'barrel', 'sack', 'crate', 'barrel'] : ['crate', 'barrel', 'crate', 'sack'], { ...onQuay, flatY: band > 1 ? 0.8 : 0.3 });
  // Stegköpfe: Taue, Netz, Fischkörbe; Steg selbst: Poller an den Seiten, eine Kiste am Ende
  for (const p of piers) {
    const pxc = p.x / C;
    const pl = p.h / C;
    const side = P.R() < 0.5 ? -1 : 1;
    cluster(G, side < 0 ? pxc - 1.2 : pxc + 3.2, wy - 0.6, ['ropeCoil', 'barrel', 'baskets'], { ...onQuay, flatY: 0.3 });
    K.put(fl, 'net', (side < 0 ? pxc + 3.4 : pxc - 1.4) * C, (wy - 0.7) * C, P.rnd(-10, 10), { room: quay, m: 2, flat: true, s: 0.8 });
    for (let j = 1; j < pl; j += 2.5) {
      for (const sg of [0, 2]) K.put(fl, 'bollard', (pxc + sg + (sg ? 0.05 : -0.05)) * C, (wy + j) * C, 90, { force: true, s: 0.5 });
      // Boot längs am Steg (ganz auf der Karte)
      const bxp = pxc + (P.R() < 0.5 ? -0.75 : 2.75);
      const byp = wy + j + 1.1;
      if (P.R() < 0.75 && bxp > 0.6 && bxp < G.cols - 0.6 && byp + 1.15 < G.rows) K.put(fl, 'boat', bxp * C, byp * C, P.rnd(-6, 6), { pad: 4 });
    }
    K.put(fl, 'crate', (pxc + 1) * C + P.rnd(-12, 12), (wy + pl - 0.6) * C, P.rnd(-10, 10), { room: p, m: 2 });
    if (night) K.put(fl, 'lantern', (pxc + 0.3) * C, (wy + pl - 0.3) * C, 0, { room: p, m: 0, top: true });
  }
  // großes Hafenbecken: Schiff längsseits am Kai, Laufplanke; sonst ein Boot längs an der Kaikante
  const pierAt = (x0, x1) => piers.some((p) => p.x / C < x1 + 0.5 && p.x / C + 2 > x0 - 0.5);
  let shipX = null;
  if (S === 2 && K.known('ship') && G.rows - wy >= 4) {
    for (let k2 = 0; k2 < 12 && shipX === null && qx1 - qx0 >= 7; k2++) {
      const x = P.rnd(qx0 + 3.2, qx1 - 3.2);
      if (!pierAt(x - 2.6, x + 2.6) && K.put(fl, 'ship', x * C, (wy + 1.55) * C, 90 + (P.R() < 0.5 ? 0 : 180), { pad: 6 })) shipX = x;
    }
    if (shipX !== null && K.known('boardwalk')) {
      K.put(fl, 'boardwalk', (shipX + P.rnd(-0.8, 0.8)) * C, (wy + 0.15) * C, 0, { flat: true, s: 0.5, force: true });
      cluster(G, shipX + 1.4, wy - 0.55, ['crate', 'barrel', 'sack'], { ...onQuay, flatY: 0.3 });
    }
  }
  for (let i = 0, n = shipX === null ? 1 + S : 1; i < n; i++) {
    for (let k2 = 0; k2 < 8; k2++) {
      const x = P.rnd(qx0 + 1.6, qx1 - 1.6);
      if (pierAt(x - 1.2, x + 1.2) || (shipX !== null && Math.abs(x - shipX) < 4)) continue;
      if (K.put(fl, 'boat', x * C, (wy + 0.6) * C, 90 + P.rnd(-4, 4), { pad: 4 })) break;
    }
  }
  // Poller entlang der Kante (nicht vor Stegen)
  for (let x = qx0 + 1.5 + P.rnd(0, 2); x < qx1 - 1; x += P.rnd(4, 6)) if (!pierAt(x, x)) K.put(fl, 'bollard', x * C, (wy - 0.28) * C, 0, { s: 0.6, ...onQuay, m: 2, walk: false });
  // am natürlichen Ufer Schilf und ein auf den Strand gezogenes Boot
  const wild = [];
  for (let x = 0.8; x < G.cols - 0.8; x += 0.5) if (x < qx0 - 1.5 || x > qx1 + 1.5) wild.push(x);
  for (const x of shuffle(P, wild).slice(0, 3 + S)) K.put(fl, 'reeds', x * C, (shore(x) - 0.05) * C, P.rnd(0, 360), { out: true, s: P.rnd(0.7, 1) });
  for (const x of shuffle(P, wild.filter((q) => q > 1.6 && q < G.cols - 1.6)).slice(0, 4)) {
    if (K.put(fl, 'boat', x * C, (shore(x) - 0.45) * C, 90 + P.rnd(-25, 25), { out: true, pad: 4 })) break;
  }
  // ein Anker an einer Hauswand, Fischkörbe, beim großen Kai ein Fischstand
  cluster(G, P.rnd(qx0 + 1.5, qx1 - 1.5), qy + band / 2, ['anchor'], { ...onQuay, flatY: 0.3 });
  if (band > 1 && K.known('stall')) {
    for (let k2 = 0; k2 < 14; k2++) {
      const x = P.rnd(qx0 + 2, qx1 - 2);
      if (Math.abs(x - gx) < 3.5) continue;
      if (K.put(fl, 'stall', x * C, (qy + 0.85) * C, 0, { ...onQuay, m: 4 })) {
        cluster(G, x + (P.R() < 0.5 ? -1.9 : 1.9), qy + 0.9, ['baskets', 'barrel', 'baskets'], { ...onQuay, flatY: 0.6 });
        break;
      }
    }
  }
  // hinten: Gasse und Nachbarhäuser
  if (by >= 2) strokeAlong(G, scene.paths, curveLine(G, by - 1.3, { up: () => 0.25, down: () => 0.25, amp: 0.3 }), 44, { vary: 0.18 });
  if (by - 2 >= 3) roofRow(G, 0, 0, G.cols, by - 2, true);
  if (bx >= 4) roofRow(G, 0, by, bx - 1, qy, false);
  if (bx + W + WH + 4 <= G.cols) roofRow(G, bx + W + WH + 1, by, G.cols, qy, false);
  const [mi] = out.mainCell;
  K.put(fl, K.known('innSign') ? 'innSign' : 'signpost', mi * C + C / 2 - 80, qy * C + 16, 0, { force: true });
  if (night) for (const x of [bx + 2, bx + W + 2]) K.put(fl, 'streetLamp', x * C, (qy + 0.45) * C, 0, { ...onQuay, walk: false });
  // Schankraum der Hafenkneipe: Netz und Tau an der Wand, Anker in einer Ecke
  const tap = out.rooms.tap;
  for (let k2 = 0; k2 < 6; k2++) if (K.against(fl, tap, [3, 1, 2][k2 % 3], P.rnd(90, K.sideLen(tap, [3, 1, 2][k2 % 3]) - 90), 'net', { gap: 2, s: 0.7, flat: true })) break;
  fillRoom(K, fl, tap, { corner: [['ropeCoil', 1], ['anchor', P.R() < 0.5 ? 1 : 0]] }, { hot: 4 });
  return { B, out };
}
