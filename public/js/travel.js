// Reisen auf Reise- und Regionalkarten: Entfernungen in Feldern, Meilen und Kilometern, Reisezeit nach den
// 5e-Reiseregeln und Routen über das Gelände der Karte (map.terrain). Ohne DOM – rechnet für die DM-Ansicht, das
// Lineal auf allen Anzeigen und die Tests.
//
// Einheit eines Rasters: map.grid.unit = 'mi' mit map.grid.per = Meilen je Feld (Reisekarten), sonst Fuß
// (map.grid.feet, Kampfkarten). 1 Meile = 1,5 km wie in shared/units.js (Umrechnung der deutschen Regelwerke).
//
// Gelände (map.terrain, vom Regionalgenerator): { step, cols, rows, codes } – step = Pixel je Zelle, codes zeilenweise
// ein Zeichen je Zelle: r Straße, o offenes Land, f Wald, h Hügel, m Gebirge, s Sumpf, d Wüste, t Schnee, w Wasser.
//
// Reiseregeln (Reisetag = 8 Stunden; Tempo schnell 30, normal 24, langsam 18 Meilen am Tag):
//  - '2014' (Spielerhandbuch 2014): Wald, Hügel, Gebirge, Sumpf und Schnee/Eis sind schwieriges Gelände – dort schafft
//    die Gruppe nur die halbe Strecke. Eine Straße zählt als normales Gelände, auch durch Wald und Gebirge.
//  - '2024' (Regeln 2024): jedes Gelände hat ein Höchsttempo – offenes Land schnell; Wald, Hügel, Wüste und Schnee
//    normal; Gebirge und Sumpf langsam. Eine gute Straße hebt das Höchsttempo um eine Stufe (das Gelände unter der
//    Straße ist das, was um sie herum am häufigsten vorkommt). Gereist wird mit dem gewählten Tempo, höchstens mit dem
//    Höchsttempo des Geländes. (Schnell im Schnee gilt nur mit Skiern – hier nicht angenommen.)
//  - Wasser ist unpassierbar, außer über eine Straße (Brücke) oder an einer Brücke, Furt oder Fähre der Karte
//    (Orte mit place.kind 'bridge', 'ford' oder 'ferry').
import { tr, lang } from './i18n.js';
import { units } from './units-ui.js';
import { isHex, hexSteps } from './hexgrid.js';

export const KM_PER_MI = 1.5;
export const FT_PER_MI = 5280;
/** Meilen je Reisetag (8 Stunden). */
export const PACE = { fast: 30, normal: 24, slow: 18 };
const ORDER = ['slow', 'normal', 'fast'];
const MAX_2024 = { o: 'fast', r: 'fast', d: 'normal', f: 'normal', h: 'normal', t: 'normal', m: 'slow', s: 'slow' };
const DIFFICULT = new Set(['f', 'h', 'm', 's', 't']);
export const TERRAIN_CODES = 'rofhmsdtw';
const CROSSINGS = { bridge: 'r', ford: 'o', ferry: 'o' };
/**
 * Nur für die Wegsuche (nicht für die Reisezeit): eine Straße gilt als etwas günstiger. Nach beiden Regelwerken ist sie
 * im offenen Land nicht schneller – ohne diesen Abschlag ginge „Straßen folgen“ dort gerade übers Feld. So folgt die
 * Route der Straße, solange der Umweg höchstens etwa 15 % beträgt (1 / 0,87).
 */
export const ROAD_BIAS = 0.87;
/** Kosten einer Etappe für die Wahl des Wegs: Reisetage, Tage auf der Straße mit Abschlag. */
const prefCost = (leg) => leg.days - (1 - ROAD_BIAS) * leg.roadDays;

/** Rechnet das Raster in Meilen (Reisekarte)? */
export const usesMiles = (g) => g?.unit === 'mi' && Number(g.per) > 0;

/** Meilen je Bildpixel. */
export const milesPerPx = (g) => (usesMiles(g) ? g.per : (Number(g?.feet) || 5) / FT_PER_MI) / (Number(g?.size) || 70);

/**
 * Messen zwischen zwei Bildpunkten. Liefert { cells, ft, mi } (mi nur bei Meilen).
 *  - Meilenkarten (Sechsecke und Quadrate): Strecke als Luftlinie – wie Reisewerkzeug, Maßstabsleiste und Breite der
 *    Karte; cells ist bei Sechsecken die Zahl der Felder von Feld zu Feld (nur als Zusatz, waagrecht über flache
 *    Sechsecke bis zu 15 % mehr als die Luftlinie), bei Quadraten die Luftlinie in Feldern.
 *  - Sechsecke in Fuß (Kampfkarte): Felder von Feld zu Feld.
 *  - Quadrate in Fuß: 5e-Diagonalregel (jedes Feld zählt, auch schräg – wie bisher).
 */
export function measure(g, x0, y0, x1, y1) {
  const miles = usesMiles(g);
  const feet = Number(g.feet) || 5;
  if (isHex(g)) {
    const cells = hexSteps(g, x0, y0, x1, y1);
    if (!miles) return { cells, ft: cells * feet, mi: null };
    const mi = Math.hypot(x1 - x0, y1 - y0) * milesPerPx(g);
    return { cells, ft: mi * FT_PER_MI, mi };
  }
  const sx = g.sizeX || g.size;
  const sy = g.sizeY || g.size;
  if (miles) {
    const d = Math.hypot((x1 - x0) / sx, (y1 - y0) / sy);
    return { cells: Math.round(d * 10) / 10, ft: d * g.per * FT_PER_MI, mi: d * g.per };
  }
  const cells = Math.round(Math.max(Math.abs(x1 - x0) / sx, Math.abs(y1 - y0) / sy));
  return { cells, ft: cells * feet, mi: null };
}

// --- Anzeige ------------------------------------------------------------------------------------------------------

const num = (n, digits = 1) => Number(n).toLocaleString(lang === 'de' ? 'de-DE' : 'en-US', { maximumFractionDigits: digits });

/** Meilen als Text mit Kilometern – in metrischen Kampagnen Kilometer zuerst. */
export function fmtMiles(mi) {
  const km = mi * KM_PER_MI;
  const m = `${num(mi, mi < 10 ? 1 : 0)} mi`;
  const k = `${num(km, km < 10 ? 1 : 0)} km`;
  return units() === 'metric' ? `${k} (${m})` : `${m} (${k})`;
}

/** Reisedauer in Tagen als Text – unter einem Tag in Stunden (Reisetag = 8 Stunden). */
export function fmtDays(days) {
  if (!Number.isFinite(days)) return tr('unpassierbar');
  if (days < 1) return tr('{n} Std.', { n: num(Math.max(0.5, Math.round(days * 16) / 2)) });
  const d = Math.round(days * 10) / 10;
  return d === 1 ? tr('1 Tag') : tr('{n} Tage', { n: num(d) });
}

/** Kurze Strecke in der Einheit der Kampagne (km bzw. mi), z. B. für die Aufschlüsselung nach Gelände. */
export const fmtShort = (mi) => (units() === 'metric' ? `${num(mi * KM_PER_MI, mi * KM_PER_MI < 10 ? 1 : 0)} km` : `${num(mi, mi < 10 ? 1 : 0)} mi`);

/** Tagesleistung eines Tempos, z. B. „36 km/Tag“. */
export const fmtPerDay = (mi) => tr('{d}/Tag', { d: fmtShort(mi) });

/** Anzahl Felder als Text. */
export const fmtCells = (n) => (n === 1 ? tr('1 Feld') : tr('{n} Felder', { n: num(n) }));

/**
 * Text des Lineals in Zeilen: bei Meilen Strecke (Luftlinie), darunter Reisezeit im normalen Tempo und ungefähre
 * Felderzahl; sonst die Entfernung (fmtFeet, z. B. dist aus units-ui.js). r: { ft, cells, mi }.
 */
export function rulerLines(r, fmtFeet) {
  if (r?.mi == null) return [fmtFeet(r?.ft || 0)];
  return [fmtMiles(r.mi), `${fmtDays(r.mi / PACE.normal)} · ≈ ${fmtCells(Math.round(r.cells))}`];
}

/** Text des Lineals in einer Zeile. */
export const rulerText = (r, fmtFeet) => rulerLines(r, fmtFeet).join(' · ');

/** Namen der Geländearten (für die Aufschlüsselung einer Route). */
export const terrainLabel = (c) =>
  ({ r: tr('Straße'), o: tr('Offenes Land'), f: tr('Wald'), h: tr('Hügel'), m: tr('Gebirge'), s: tr('Sumpf'), d: tr('Wüste'), t: tr('Schnee und Eis'), w: tr('Wasser') })[c] || c;

// --- Gelände ------------------------------------------------------------------------------------------------------

/** Geländecode an einem Bildpunkt ('o' ohne Geländedaten oder außerhalb). */
export function terrainCode(terrain, x, y) {
  if (!terrain?.codes || !(terrain.step > 0)) return 'o';
  const i = Math.floor(x / terrain.step);
  const j = Math.floor(y / terrain.step);
  if (i < 0 || j < 0 || i >= terrain.cols || j >= terrain.rows) return 'o';
  const c = terrain.codes[j * terrain.cols + i];
  return c && TERRAIN_CODES.includes(c) ? c : 'o';
}

/** Tempo eine Stufe höher (Straße, Regeln 2024). */
const stepUp = (p) => ORDER[Math.min(ORDER.length - 1, ORDER.indexOf(p) + 1)];
const slower = (a, b) => (ORDER.indexOf(a) <= ORDER.indexOf(b) ? a : b);

/**
 * Meilen je Tag in einem Gelände (0 = unpassierbar). base: Gelände unter einer Straße (nur Regeln 2024).
 */
export function speedOf(code, pace = 'normal', rule = '2014', base = 'o') {
  const p = PACE[pace] ? pace : 'normal';
  if (code === 'w') return 0;
  if (rule === '2024') {
    const cap = code === 'r' ? stepUp(MAX_2024[base] || 'fast') : MAX_2024[code] || 'fast';
    return PACE[slower(p, cap)];
  }
  return DIFFICULT.has(code) ? PACE[p] / 2 : PACE[p];
}

/**
 * Alles, was eine Reiseberechnung über eine Karte braucht: Gelände, Übergänge über Wasser, Maßstab und Regeln.
 * g: Raster (gridOf), opts: { pace, rule }.
 */
export function travelContext(map, g, { pace = 'normal', rule = '2014' } = {}) {
  const terrain = map?.terrain?.codes && map.terrain.step > 0 ? map.terrain : null;
  const crossings = [];
  for (const p of Object.values(map?.places || {})) {
    const kind = p?.place?.kind;
    if (CROSSINGS[kind] && Number.isFinite(p.x) && Number.isFinite(p.y)) crossings.push({ x: p.x, y: p.y, code: CROSSINGS[kind] });
  }
  const reach = Math.max((terrain?.step || 0) * 2, (Number(g?.size) || 70) * 0.25);
  const bases = new Map();
  const ctx = {
    map,
    g,
    terrain,
    pace: PACE[pace] ? pace : 'normal',
    rule: rule === '2024' ? '2024' : '2014',
    mpp: milesPerPx(g),
    /** Gelände an einem Punkt – Wasser an einer Brücke oder Furt wird zu Straße bzw. offenem Land. */
    code(x, y) {
      const c = terrainCode(terrain, x, y);
      if (c !== 'w') return c;
      for (const k of crossings) if (Math.hypot(k.x - x, k.y - y) <= reach) return k.code;
      return 'w';
    },
    /** Gelände unter einer Straße: was ringsum (5 × 5 Zellen) am häufigsten vorkommt. */
    base(x, y) {
      if (!terrain) return 'o';
      const i = Math.floor(x / terrain.step);
      const j = Math.floor(y / terrain.step);
      const key = j * terrain.cols + i;
      if (bases.has(key)) return bases.get(key);
      const count = {};
      for (let dj = -2; dj <= 2; dj++) {
        for (let di = -2; di <= 2; di++) {
          if (i + di < 0 || j + dj < 0 || i + di >= terrain.cols || j + dj >= terrain.rows) continue;
          const c = terrainCode(terrain, (i + di + 0.5) * terrain.step, (j + dj + 0.5) * terrain.step);
          if (c !== 'r' && c !== 'w') count[c] = (count[c] || 0) + 1;
        }
      }
      const best = Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0] || 'o';
      bases.set(key, best);
      return best;
    },
    /** Meilen je Tag an einem Punkt. */
    speedAt(x, y) {
      const c = this.code(x, y);
      return { c, v: speedOf(c, this.pace, this.rule, c === 'r' && this.rule === '2024' ? this.base(x, y) : 'o') };
    },
  };
  // schnellstes mögliches Tempo (für die Schätzung der Wegsuche) und Tempo im offenen Land
  ctx.vmax = Math.max(...TERRAIN_CODES.split('').map((c) => speedOf(c, ctx.pace, ctx.rule, 'o')));
  ctx.vopen = speedOf('o', ctx.pace, ctx.rule, 'o');
  // Ufer: liegt Anfang oder Ziel einer Etappe selbst im Wasser (ein auf die Feldmitte eingerasteter Wegpunkt einer
  // Hafenstadt), zählt Wasser so nah daran als Land – dort wird ein- bzw. ausgeschifft
  ctx.shore = Math.max((terrain?.step || 0) * 1.5, (Number(g?.size) || 70) * 0.5);
  return ctx;
}

// --- Strecken -----------------------------------------------------------------------------------------------------

/** Endpunkte einer Etappe, die selbst im Wasser liegen (nur dort gilt das Ufer, s. travelContext). */
const wetEnds = (ctx, ends) => ends.filter((e) => e && ctx.code(e[0], e[1]) === 'w');
/** Liegt ein Punkt am Ufer eines Endpunkts im Wasser? */
const nearEnd = (ctx, ends, x, y) => ends.some((e) => Math.hypot(e[0] - x, e[1] - y) <= ctx.shore);

/**
 * Eine Strecke (Punktliste [[x, y], …]) abgehen: Meilen, Tage, Meilen je Gelände, unpassierbar?, Tagesmarken.
 * opts: { days0: bis zum Anfang schon gereiste Tage, nextDay: nächste Tagesmarke (für „Ende Tag n“),
 * ends: Anfang und Ziel der Etappe (Ufer, s. travelContext) }. Liefert zusätzlich nextDay für die nächste Etappe.
 */
export function walkLeg(ctx, pts, opts = {}) {
  const sample = ctx.terrain ? ctx.terrain.step / 2 : Infinity;
  const ends = wetEnds(ctx, opts.ends || [pts[0], pts[pts.length - 1]]);
  const days0 = opts.days0 ?? 0;
  const leg = { mi: 0, days: 0, roadDays: 0, by: {}, blocked: false, marks: [] };
  // nach einer unpassierbaren Etappe gibt es keine Tagesmarken mehr
  const marking = Number.isFinite(days0);
  let days = marking ? days0 : 0;
  // gezählt wird die nächste Marke, nicht abgerundet – sonst entstünde sie an einer Etappengrenze doppelt
  let next = opts.nextDay ?? Math.floor(days) + 1;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    const len = Math.hypot(bx - ax, by - ay);
    if (!(len > 0)) continue;
    const n = Math.max(1, Math.ceil(len / sample));
    for (let k = 0; k < n; k++) {
      const t0 = k / n;
      const t1 = (k + 1) / n;
      const tm = (t0 + t1) / 2;
      const mx = ax + (bx - ax) * tm;
      const my = ay + (by - ay) * tm;
      let { c, v } = ctx.speedAt(mx, my);
      if (!v && c === 'w' && nearEnd(ctx, ends, mx, my)) {
        c = 'o';
        v = ctx.vopen;
      }
      const mi = (len / n) * ctx.mpp;
      leg.mi += mi;
      leg.by[c] = (leg.by[c] || 0) + mi;
      if (!v) {
        leg.blocked = true;
        continue;
      }
      const d = mi / v;
      if (c === 'r') leg.roadDays += d;
      // Tagesgrenzen in diesem Stück: dort endet ein Reisetag
      if (marking && !leg.blocked) {
        while (next <= days + d + 1e-9) {
          const f = Math.min(1, t0 + ((next - days) / d) * (t1 - t0));
          leg.marks.push([Math.round(ax + (bx - ax) * f), Math.round(ay + (by - ay) * f), next]);
          next++;
        }
        days += d;
      }
      leg.days += d;
    }
  }
  if (leg.blocked) leg.days = Infinity;
  leg.nextDay = next;
  return leg;
}

/** Kleiner Binärheap (Wegsuche). */
class Heap {
  constructor() {
    this.k = [];
    this.v = [];
  }
  get size() {
    return this.k.length;
  }
  push(key, val) {
    const k = this.k;
    const v = this.v;
    let i = k.length;
    k.push(key);
    v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p];
      v[i] = v[p];
      i = p;
    }
    k[i] = key;
    v[i] = val;
  }
  pop() {
    const k = this.k;
    const v = this.v;
    const top = v[0];
    const lk = k.pop();
    const lv = v.pop();
    if (k.length) {
      let i = 0;
      const n = k.length;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && k[c + 1] < k[c]) c++;
        if (k[c] >= lk) break;
        k[i] = k[c];
        v[i] = v[c];
        i = c;
      }
      k[i] = lk;
      v[i] = lv;
    }
    return top;
  }
}

/**
 * Schnellster Weg von a nach b über das Gelände (A* über die Geländezellen, acht Richtungen, ohne über Ecken von
 * Wasser zu schneiden). Folgt damit von selbst Straßen und meidet langsames Gelände. Liefert die Punktliste oder
 * null (kein Gelände oder kein Weg).
 */
export function findPath(ctx, a, b) {
  const T = ctx.terrain;
  if (!T) return null;
  // sehr große Raster gröber absuchen (höchstens etwa 400 000 Zellen)
  const f = Math.max(1, Math.ceil(Math.sqrt((T.cols * T.rows) / 400000)));
  const step = T.step * f;
  const cols = Math.ceil(T.cols / f);
  const rows = Math.ceil(T.rows / f);
  const N = cols * rows;
  const cell = (x, y) => [Math.max(0, Math.min(cols - 1, Math.floor(x / step))), Math.max(0, Math.min(rows - 1, Math.floor(y / step)))];
  const ends = wetEnds(ctx, [a, b]);
  const speed = new Float32Array(N).fill(-1);
  const isRoad = new Uint8Array(N);
  // grob: Punkt, über den der Weg durch einen Block führt (die Straßenzelle, sonst die Mitte)
  const anchor = new Map();
  const sp = (i) => {
    if (speed[i] < 0) {
      const cx = ((i % cols) + 0.5) * step;
      const cy = (Math.floor(i / cols) + 0.5) * step;
      const here = ctx.speedAt(cx, cy);
      let v = here.v;
      if (here.c === 'r') isRoad[i] = 1;
      if (f > 1) {
        // grob: eine Straße im Block (auch eine Brücke) zählt, sonst sperrt Wasser im Block – schmale Straßen und
        // Flüsse gehen so nicht verloren
        let road = 0;
        let wet = false;
        for (let dj = 0; dj < f; dj++) {
          for (let di = 0; di < f; di++) {
            const x = ((i % cols) * f + di + 0.5) * T.step;
            const y = (Math.floor(i / cols) * f + dj + 0.5) * T.step;
            const q = ctx.speedAt(x, y);
            if (q.c === 'r' && q.v > road) {
              road = q.v;
              anchor.set(i, [x, y]);
            } else if (!q.v) wet = true;
          }
        }
        v = road || (wet ? 0 : v);
        isRoad[i] = road ? 1 : 0;
      }
      // am Ufer von Anfang und Ziel: Wasser zählt als Land (wie in walkLeg)
      if (!v && nearEnd(ctx, ends, cx, cy)) v = ctx.vopen;
      speed[i] = v;
    }
    return speed[i];
  };
  const [si, sj] = cell(a[0], a[1]);
  const [gi, gj] = cell(b[0], b[1]);
  const start = sj * cols + si;
  const goal = gj * cols + gi;
  // Anfang und Ziel gelten immer als betretbar
  const passable = (i) => i === start || i === goal || sp(i) > 0;
  const cost = new Float64Array(N).fill(Infinity);
  const from = new Int32Array(N).fill(-1);
  const done = new Uint8Array(N);
  const per = step * ctx.mpp; // Meilen je Zelle (gerade)
  // Schätzung: so schnell wie möglich, auf einer Straße (mit Abschlag) – bleibt so eine Untergrenze
  const hx = (i) => (Math.hypot((i % cols) - gi, Math.floor(i / cols) - gj) * per * ROAD_BIAS) / ctx.vmax;
  // Zeit je Zelle (halbe Zelle beim Verlassen, halbe beim Betreten), Straßen mit Abschlag
  const tc = (i) => (isRoad[i] ? ROAD_BIAS : 1) / (sp(i) || ctx.vopen);
  const heap = new Heap();
  cost[start] = 0;
  heap.push(hx(start), start);
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  let found = false;
  while (heap.size) {
    const i = heap.pop();
    if (done[i]) continue;
    done[i] = 1;
    if (i === goal) {
      found = true;
      break;
    }
    const x = i % cols;
    const y = (i - x) / cols;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const j = ny * cols + nx;
      if (done[j] || !passable(j)) continue;
      // diagonal nur, wenn beide Nachbarn begehbar sind (nicht über die Ecke eines Sees)
      if (dx && dy && (!passable(y * cols + nx) || !passable(ny * cols + x))) continue;
      const c = cost[i] + (dx && dy ? Math.SQRT2 : 1) * per * 0.5 * (tc(i) + tc(j));
      if (c < cost[j]) {
        cost[j] = c;
        from[j] = i;
        heap.push(c + hx(j), j);
      }
    }
  }
  if (!found) return null;
  const cells = [];
  for (let i = goal; i !== -1; i = from[i]) cells.push(i);
  cells.reverse();
  // Von Zellmitte zu Zellmitte; nur gerade Läufe zusammenfassen (keine Abkürzungen über anderes Gelände)
  const pts = cells.map((i) => anchor.get(i) || [((i % cols) + 0.5) * step, (Math.floor(i / cols) + 0.5) * step]);
  const dir = (p, q) => `${Math.sign(q[0] - p[0])},${Math.sign(q[1] - p[1])}`;
  const out = [[a[0], a[1]], pts[0]];
  for (let k = 1; k < pts.length - 1; k++) if (dir(pts[k - 1], pts[k]) !== dir(pts[k], pts[k + 1])) out.push(pts[k]);
  if (pts.length > 1) out.push(pts[pts.length - 1]);
  out.push([b[0], b[1]]);
  return smoothPath(ctx, out, [a, b]);
}

/**
 * Treppen der Wegsuche glätten (acht Richtungen ergeben bei schrägem Verlauf Zickzack und bis zu 8 % zu viel Weg):
 * ein Zwischenpunkt fällt weg, wenn die gerade Strecke nicht teurer (Reisezeit, Straße mit Abschlag ROAD_BIAS) und
 * nicht gesperrt ist – über langsameres Gelände oder von der Straße weg wird also nicht abgekürzt. Höchstens 40 Punkte
 * voraus (Rechenzeit).
 */
export function smoothPath(ctx, pts, ends = [pts[0], pts[pts.length - 1]]) {
  if (pts.length <= 2) return pts;
  const time = (p) => walkLeg(ctx, p, { ends, days0: NaN });
  const cum = [0];
  for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + prefCost(time([pts[k - 1], pts[k]])));
  const out = [pts[0]];
  let i = 0;
  while (i < pts.length - 1) {
    let best = i + 1;
    for (let j = i + 2; j < pts.length && j <= i + 40; j++) {
      const leg = time([pts[i], pts[j]]);
      if (leg.blocked || prefCost(leg) > cum[j] - cum[i] + 1e-9) break;
      best = j;
    }
    out.push(pts[best]);
    i = best;
  }
  return out;
}

/**
 * Route über Wegpunkte planen. wps: [[x, y], …]; opts: { pace: 'fast'|'normal'|'slow', rule: '2014'|'2024',
 * roads: true = jede Etappe den schnellsten Weg über das Gelände (folgt Straßen), sonst gerade Linien }.
 * Liefert { legs: [{ mi, days, by, blocked, routed }], total: { mi, days, cells }, marks: [[x, y, Tag]], path: [[x, y]] }.
 */
export function planRoute(map, g, wps, opts = {}) {
  const ctx = travelContext(map, g, opts);
  const legs = [];
  const marks = [];
  const path = wps.length ? [[wps[0][0], wps[0][1]]] : [];
  let days = 0;
  let mi = 0;
  let next = 1;
  for (let i = 1; i < wps.length; i++) {
    const a = wps[i - 1];
    const b = wps[i];
    // Wegsuche ist teuer: Ergebnisse je Etappe merken (opts.cache, z. B. eine Map je Karte in der DM-Ansicht)
    const key = opts.roads && opts.cache ? `${a[0]},${a[1]}>${b[0]},${b[1]}|${ctx.pace}|${ctx.rule}|${ctx.terrain?.codes.length}|${ctx.mpp}` : null;
    let routed = key && opts.cache.has(key) ? opts.cache.get(key) : undefined;
    if (routed === undefined) {
      routed = opts.roads ? findPath(ctx, a, b) : null;
      if (key) opts.cache.set(key, routed);
    }
    let pts = routed || [a, b];
    // gerade Strecke, wenn sie nicht teurer ist (z. B. offenes Land ohne Straße in der Nähe; Straße mit Abschlag)
    if (routed) {
      const straight = walkLeg(ctx, [a, b], { days0: NaN });
      if (!straight.blocked && prefCost(straight) <= prefCost(walkLeg(ctx, routed, { days0: NaN })) + 1e-9) pts = [a, b];
    }
    const leg = walkLeg(ctx, pts, { days0: days, nextDay: next });
    next = leg.nextDay;
    delete leg.nextDay;
    leg.routed = pts === routed;
    for (const m of leg.marks) marks.push(m);
    delete leg.marks;
    legs.push(leg);
    days += leg.days;
    mi += leg.mi;
    for (let k = 1; k < pts.length; k++) path.push([Math.round(pts[k][0]), Math.round(pts[k][1])]);
  }
  const per = usesMiles(g) ? g.per : null;
  return { legs, total: { mi, days, cells: per ? Math.round((mi / per) * 10) / 10 : null }, marks, path };
}

/**
 * Gespeicherte Form einer Route (map.travel): Wegpunkte und Einstellungen samt gerundetem Ergebnis von planRoute
 * (Weg, Tagesmarken, Etappen, Summe) – so müssen Spieltisch und Spieler-Display nichts rechnen. cur: { wps, pace,
 * rule, roads, shown }; cache: Map für die Wegsuche (planRoute). Liefert null ohne Wegpunkte.
 */
export function travelRecord(map, g, cur, cache) {
  const wps = (cur?.wps || []).filter((q) => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1])).map((q) => [q[0], q[1]]);
  if (!wps.length) return null;
  const pace = PACE[cur.pace] ? cur.pace : 'normal';
  const rule = cur.rule === '2024' ? '2024' : '2014';
  const plan = planRoute(map, g, wps, { pace, rule, roads: !!cur.roads, cache });
  const r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
  return {
    wps,
    pace,
    rule,
    roads: !!cur.roads,
    shown: !!cur.shown,
    path: plan.path,
    marks: plan.marks,
    legs: plan.legs.map((l) => ({ mi: r2(l.mi), days: r2(l.days), blocked: l.blocked, routed: l.routed, by: Object.fromEntries(Object.entries(l.by).map(([c, v]) => [c, r2(v)])) })),
    total: { mi: r2(plan.total.mi), days: r2(plan.total.days), cells: plan.total.cells },
    blocked: plan.legs.some((l) => l.blocked),
  };
}
