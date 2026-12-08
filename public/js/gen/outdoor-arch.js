// Kartenbauer, Generator „outdoor“: die sechs Arten (Waldlichtung, Hinterhalt an der Straße, Flussübergang, Lager,
// Sumpf, Bergpass) – jeweils das große Gelände (layout) und die eigenen Aufbauten (props) – sowie die Glanzstücke.
// Regeln nach Vorbild guter Spielkarten (regelwerk §4): 2–3 Zonen, Waldrand mit Strauchgürtel, Wege mit Kurven alle
// 8–15 Felder und versetzten Enden, Furt am Wendepunkt zwischen zwei Biegungen, Brücke an der Engstelle, Lager mit
// Zeltbogen um das Feuer, Deckungslinien 3–8 Felder neben der Straße, Bulten und Bohlenweg im Sumpf, Kehren am Pass.
import { CELL } from '../mb-geom.js';
import { clamp, lerp, smoothstep, lineDist, along, lineLen, deg, wave, Grid, maskStrokes } from './outdoor-geo.js';
import { edgePt, inward, ridge, knoll, river, riverShape, riverNormal, wayCost, layWay, groundFrom, highFrom, patch } from './outdoor-terrain.js';
import { tree, shrub, rockAt, rockCluster, fallenTree, stumpAt, decorAt, shrubCluster, F } from './outdoor-nature.js';

const HALF = Math.PI / 2;

// --- kleine Hilfen -----------------------------------------------------------------------------------------------------
/** Punkt im Drittel der Karte (nicht in der Mitte): Brennpunkt. */
function thirds(w, jx = 0.05, jy = 0.08) {
  return [w.W * (w.R() < 0.5 ? 0.36 : 0.64) + w.rnd(-jx, jx) * w.W, w.H * w.rnd(0.5 - jy - 0.04, 0.5 + jy + 0.04)];
}
/** Unregelmäßiger Ellipsenabstand: < 1 innen. */
function ell(w, x, y, cx, cy, rx, ry, rag = 0.16) {
  const a = Math.atan2(y - cy, x - cx);
  const k = 1 + rag * (w.noise(Math.cos(a) * 1.6 + 11, Math.sin(a) * 1.6 + 5) - 0.5) * 2 + rag * 0.5 * (w.noise2(Math.cos(a) * 3.2 + 2, Math.sin(a) * 3.2 + 8) - 0.5) * 2;
  return Math.hypot((x - cx) / rx, (y - cy) / ry) / k;
}
/** Nähe zum Kartenrand: 1 am Rand, 0 ab d px. */
const edgeNear = (w, x, y, d) => 1 - smoothstep(0, d, Math.min(x, y, w.W - x, w.H - y));
/** Seitenpaar mit Versatz: Einstieg auf Seite a bei t, Ausstieg auf Seite b, mindestens ¼ Kante neben „gegenüber“. */
function offsetEnds(w, a, b, out = 80) {
  const t1 = w.rnd(0.22, 0.78);
  let t2 = w.rnd(0.18, 0.82);
  if (b === (a + 2) % 4) {
    // gegenüber: gespiegelte Lage meiden (die gegenüberliegende Seite läuft gleichsinnig: oben/unten → x, links/rechts → y)
    for (let k = 0; k < 20 && Math.abs(t2 - t1) < 0.26; k++) t2 = w.rnd(0.15, 0.85);
  }
  return [edgePt(w, a, t1, out), edgePt(w, b, t2, out)];
}
/** Zwischenpunkte für Kurven alle 8–15 Felder: abwechselnd quer versetzt. */
function bends(w, a, b, amp = 3) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(0, Math.round(L / (w.rnd(9, 13) * CELL)) - 1);
  const nx = -(b[1] - a[1]) / L;
  const ny = (b[0] - a[0]) / L;
  const out = [];
  let sg = w.R() < 0.5 ? 1 : -1;
  for (let i = 1; i <= n; i++) {
    const t = i / (n + 1) + w.rnd(-0.06, 0.06);
    const off = sg * w.rnd(0.5, 1) * amp * CELL;
    sg = -sg;
    const x = clamp(lerp(a[0], b[0], t) + nx * off, 2 * CELL, w.W - 2 * CELL);
    const y = clamp(lerp(a[1], b[1], t) + ny * off, 2 * CELL, w.H - 2 * CELL);
    out.push([x, y]);
  }
  return out;
}
const sideOf = (w, x, y) => {
  const d = [y, w.W - x, w.H - y, x];
  return d.indexOf(Math.min(...d));
};
/** Vorhandener Gegenstand mit Zeichengröße als Fußabdruck (länglich: Kapsel). */
function prop(w, t, x, y, rot, s = 1, fn = F.solid(), opt = {}) {
  if (!w.has(t)) return null;
  const [bw, bh] = w.size(t);
  const r = (Math.min(bw, bh) / 2) * s * (opt.tight ?? 0.8);
  if (opt.check !== false && !w.ok(x, y, r, { k: opt.k ?? 0.9, allow: opt.allow, water: opt.water || 'no', way: opt.way ?? true, cliff: opt.cliff ?? true })) return null;
  const it = w.put(t, x, y, { s, rot, fn: { ...fn, block: fn.block ? r : 0 }, tight: opt.tight ?? 0.8, v: opt.v });
  if (it && opt.tag) it.tag = opt.tag;
  return it;
}
/** Gegenstand in der Nähe versuchen (Ring um x, y). */
function propNear(w, t, x, y, rot, s, fn, rMax = 70, tries = 14, opt = {}) {
  for (let k = 0; k < tries; k++) {
    const a = w.R() * 6.283;
    const d = k ? w.rnd(0, rMax) : 0;
    const it = prop(w, t, x + Math.cos(a) * d, y + Math.sin(a) * d, typeof rot === 'function' ? rot() : rot, s, fn, opt);
    if (it) return it;
  }
  return null;
}
/** Ladung, Vorräte: ein Grüppchen aus Kisten, Fässern, Säcken. */
function goods(w, x, y, n = 3, spread = 70, allow = null) {
  const kinds = ['crate', 'barrel', 'sack', 'crate', 'barrel', w.any('crateStack', 'crate')];
  let made = 0;
  for (let i = 0; i < n * 3 && made < n; i++) {
    const t = kinds[w.int(kinds.length)];
    if (propNear(w, t, x + w.rnd(-spread, spread), y + w.rnd(-spread, spread), w.rnd(-20, 20) + (w.R() < 0.5 ? 0 : 90), w.rnd(0.9, 1.05), F.solid(), 10, 3, { allow, k: 0.95 })) made++;
  }
  return made;
}
/** Licht bei Abend und Nacht. */
const dusk = (w) => w.p.time === 'evening' || w.p.time === 'night';
const night = (w) => w.p.time === 'night';

// --- Wasserläufe ------------------------------------------------------------------------------------------------------
/**
 * Flussufer gestalten: Prallhang (Felsstufe am Außenufer, wo sie bis zum Kartenrand reicht), Gleithang (Kiesbank
 * innen), Treibholz am Außenufer. Liefert die Wendepunkte (für die Furt).
 */
function shapeBanks(w, rv, { cut = 0.7 } = {}) {
  const { bends: bs, flips } = riverShape(w, rv);
  for (const b of bs) {
    const { nx, ny } = riverNormal(rv, b.i);
    const inner = b.sign; // positive Krümmung: Innenseite links (Normale)
    const [x, y] = rv.pts[b.i];
    const r = rv.r[b.i];
    // Kiesbank innen
    const gx = x + nx * inner * (r + 22);
    const gy = y + ny * inner * (r + 22);
    const a0 = Math.max(0, b.i - 5);
    const a1 = Math.min(rv.pts.length - 1, b.i + 5);
    const line = [];
    for (let i = a0; i <= a1; i += 2) {
      const q = riverNormal(rv, i);
      line.push([rv.pts[i][0] + q.nx * inner * (rv.r[i] + 24), rv.pts[i][1] + q.ny * inner * (rv.r[i] + 24)]);
    }
    w.grounds.push({ g: 'gravel', r: w.rnd(40, 58), pts: line });
    for (let k = 0; k < 3; k++) w.pendingDecor = (w.pendingDecor || []).concat([['pebbles', gx + w.rnd(-60, 60), gy + w.rnd(-60, 60)]]);
    // Prallhang außen: Felsstufe, wenn das Außenufer nah am Kartenrand liegt (läuft dann über den Rand hinaus)
    const ox = -nx * inner;
    const oy = -ny * inner;
    let edge = 0;
    for (let d = r; d < 9 * CELL; d += 35) {
      if (!w.inMap(x + ox * d, y + oy * d)) {
        edge = d;
        break;
      }
    }
    if (edge && w.R() < cut) {
      const bl = [];
      for (let i = Math.max(0, b.i - 7); i <= Math.min(rv.pts.length - 1, b.i + 7); i++) {
        const q = riverNormal(rv, i);
        bl.push([rv.pts[i][0] - q.nx * inner * (rv.r[i] + 58), rv.pts[i][1] - q.ny * inner * (rv.r[i] + 58)]);
      }
      // vom Ufer bis über den Kartenrand: Kette von Flecken längs des Ufers und ein breiter Streifen dahinter
      const R0 = 1.7 * CELL;
      const shifted = bl.map(([px, py]) => [px - nx * inner * R0, py - ny * inner * R0]);
      ridge(w, shifted, 1, (t) => R0 * (0.75 + 0.35 * Math.sin(t * Math.PI)), { lumps: 0.3 });
      const back = bl.map(([px, py]) => [px - nx * inner * (R0 + edge * 0.6), py - ny * inner * (R0 + edge * 0.6)]);
      ridge(w, back, 1, () => Math.max(R0, edge * 0.6), { lumps: 0 });
      w.cutBanks = (w.cutBanks || []).concat([{ i: b.i, inner, rv }]);
    }
  }
  return flips;
}

/** Bach (schmal) mit Kiesel und Schilf; Querungen werden von den Wegen genommen. */
function brook(w, pts, r = 36, opt = {}) {
  return river(w, pts, r, { amp: 0.09, lam: 0.7, vary: 0.22, ...opt });
}

/** Stelle i am Fluss, die einem Punkt am nächsten liegt. */
const riverIndex = (rv, x, y) => {
  let best = 0;
  let bd = Infinity;
  rv.pts.forEach(([px, py], i) => {
    const d = Math.hypot(px - x, py - y);
    if (d < bd) (bd = d), (best = i);
  });
  return best;
};

/** Furt: flache Stelle quer über den Fluss (Kiesbank im Wasser), Kiesel und Trittsteine; Weg darf queren. */
function ford(w, rv, i) {
  const [x, y] = rv.pts[i];
  const { a } = riverNormal(rv, i);
  const r = rv.r[i];
  const t = w.any('fordShallows', 'steppingStones');
  if (t === 'fordShallows') {
    const [, fh] = w.size(t);
    w.put(t, x, y, { s: clamp((2 * r + 60) / fh, 0.7, 1.8), rot: deg(a), foot: [[x, y, 10]], fn: F.walk() });
  } else w.put(t, x, y, { s: clamp((2 * r) / 200, 0.8, 1.6), rot: deg(a + HALF), foot: [[x, y, 10]], fn: F.walk() });
  w.walkLinks.push([x - Math.cos(a + HALF) * (r + 30), y - Math.sin(a + HALF) * (r + 30), x + Math.cos(a + HALF) * (r + 30), y + Math.sin(a + HALF) * (r + 30), 50]);
  return { x, y, r: r + 40, a };
}

/** Brücke an der Engstelle i (Holz für Pfade, Stein für Straßen). */
function bridge(w, rv, i, road = false) {
  const [x, y] = rv.pts[i];
  const { a } = riverNormal(rv, i);
  const r = rv.r[i];
  const t = road ? w.any('stoneBridge', 'bridge') : 'bridge';
  const [, bh] = w.size(t);
  const s = clamp((2 * r + 110) / bh, 0.7, 1.7);
  w.put(t, x, y, { s, rot: deg(a), foot: [[x, y, 10]], fn: F.walk() });
  const half = (bh * s) / 2;
  const ux = Math.cos(a + HALF);
  const uy = Math.sin(a + HALF);
  w.walkLinks.push([x - ux * half, y - uy * half, x + ux * half, y + uy * half, 40]);
  return { x, y, r: half + 10, a, ux, uy, half };
}

// --- Glanzstücke -------------------------------------------------------------------------------------------------------
/** Freie, ebene Stelle suchen (offene Fläche, weg vom Weg), bewertet durch score(x, y). */
function spot(w, r, score = () => 0, tries = 160, opt = {}) {
  let best = null;
  for (let k = 0; k < tries; k++) {
    const x = w.rnd(1.5, w.cols - 1.5) * CELL;
    const y = w.rnd(1.5, w.rows - 1.5) * CELL;
    if (!w.ok(x, y, r, { k: 1, way: true, ...opt })) continue;
    const s = score(x, y) + w.R() * 0.3;
    if (!best || s > best[2]) best = [x, y, s];
  }
  return best;
}

/** Mauerreste: zwei, drei Mauerstücke in L-Form, Ecke, Säulenstumpf, Geröll; Boden aus altem Pflaster und Kies. */
function ruinFragment(w) {
  const at = spot(w, 2.2 * CELL, (x, y) => {
    const d = w.fdist ? w.fdist.sample(x, y) : 0;
    return -Math.abs(d - 40) / 100 + (w.level(x, y) > 0 ? 0.4 : 0);
  });
  if (!at) return;
  const [x, y] = at;
  const a = w.R() * 6.283;
  w.grounds.push({ g: 'ruin', r: 1.6 * CELL, pts: [[x - Math.cos(a) * 50, y - Math.sin(a) * 50], [x + Math.cos(a) * 60, y + Math.sin(a) * 60]] });
  w.grounds.push({ g: 'gravel', r: 1.1 * CELL, pts: [[x + w.rnd(-60, 60), y + w.rnd(-60, 60)]] });
  w.reserve.push({ x, y, r: 2.4 * CELL, tag: 'ruin' });
  const allow = ['ruin'];
  prop(w, 'ruinCorner', x, y, deg(a), 1, F.solid(), { allow });
  prop(w, 'ruinWall', x + Math.cos(a) * 160, y + Math.sin(a) * 160, deg(a), w.rnd(0.9, 1.1), F.solid(), { allow, k: 0.6 });
  prop(w, 'ruinWall', x + Math.cos(a + HALF) * 150, y + Math.sin(a + HALF) * 150, deg(a + HALF), w.rnd(0.85, 1), F.solid(), { allow, k: 0.6 });
  if (w.R() < 0.5) prop(w, 'ruinArch', x + Math.cos(a + 0.6) * 260, y + Math.sin(a + 0.6) * 260, deg(a), 1, F.solid(), { allow, k: 0.7 });
  for (let i = 0; i < 2; i++) propNear(w, 'pillarBroken', x + Math.cos(a + 0.8 + i) * 190, y + Math.sin(a + 0.8 + i) * 190, Math.floor(w.R() * 360), w.rnd(0.8, 1), F.solid(), 60, 8, { allow });
  for (let i = 0; i < 3; i++) propNear(w, 'rubble', x + w.rnd(-150, 150), y + w.rnd(-150, 150), Math.floor(w.R() * 360), w.rnd(0.7, 1), F.diff(), 50, 6, { allow, k: 0.6 });
  if (w.R() < 0.4) propNear(w, 'fallenStatue', x + w.rnd(-200, 200), y + w.rnd(-200, 200), Math.floor(w.R() * 360), 0.9, F.solid(), 80, 8, { allow });
  w.notes.focal = w.notes.focal || [x, y];
}

/** Schrein am Weg: Wegschrein mit Opfergaben, Blumen; im Zauberwald ein leuchtender Runenstein dazu. */
function shrineSite(w) {
  const rt = w.routes[0];
  let at = null;
  if (rt) {
    for (let k = 0; k < 40 && !at; k++) {
      const p = along(rt.pts, lineLen(rt.pts) * w.rnd(0.25, 0.75));
      const sg = w.R() < 0.5 ? 1 : -1;
      const d = rt.r + w.rnd(55, 85);
      const x = p.x + Math.cos(p.a + HALF) * d * sg;
      const y = p.y + Math.sin(p.a + HALF) * d * sg;
      if (w.ok(x, y, 50, { k: 1 })) at = [x, y, p.a + (sg > 0 ? -HALF : HALF)];
    }
  }
  if (!at) {
    const s = spot(w, 60);
    if (!s) return;
    at = [s[0], s[1], w.R() * 6.283];
  }
  const [x, y, face] = at;
  w.reserve.push({ x, y, r: 1.4 * CELL, tag: 'shrine' });
  // Vorderseite (Opferschale unten im Bild) zeigt zum Weg
  prop(w, w.any('shrine', 'runestone'), x, y, deg(face) - 90, 1, F.solid(), { allow: ['shrine'], check: false });
  const fx = x + Math.cos(face) * 62;
  const fy = y + Math.sin(face) * 62;
  if (w.has('offerings')) w.put('offerings', fx, fy, { s: 0.8, rot: deg(face) - 90, foot: [[fx, fy, 10]], fn: F.decor() });
  for (let i = 0; i < 3; i++) decorAt(w, 'flowers', x + w.rnd(-90, 90), y + w.rnd(-90, 90), w.rnd(0.7, 1));
  if (w.bio.magic || w.R() < 0.3) propNear(w, w.any('runestone', 'menhir'), x + w.rnd(-130, 130), y + w.rnd(-130, 130), Math.floor(w.R() * 360), 1, F.solid(), 60, 10, { allow: ['shrine'] });
  w.notes.objective = w.notes.objective || [x, y];
}

/** Barrikade aus Stämmen quer über einen Weg (an einer Stelle mit Deckung daneben). */
function logBarricade(w) {
  const rt0 = w.routes.find((r) => r.kind === 'road') || w.routes[0];
  if (!rt0) return;
  // gebaute Anlagen: alle Wege der Reihe nach (Straßen zuerst), bis eine Stelle passt
  const list = w.barricadeCheck ? [...w.routes.filter((r) => r.kind === 'road'), ...w.routes.filter((r) => r.kind !== 'road'), ...w.paths.filter((q) => q.pts.length > 1 && q.r >= 26)] : [rt0];
  for (let k = 0; k < 30 * list.length; k++) {
    const rt = list[Math.floor(k / 30)];
    const L = lineLen(rt.pts);
    const p = along(rt.pts, L * w.rnd(0.3, 0.7));
    if (!w.inMap(p.x, p.y, (w.barricadeCheck ? 1.2 : 3) * CELL)) continue;
    const t = w.any('logBarricade', 'barricade');
    const [bw] = w.size(t);
    const s = clamp((rt.r * 2 + 40) / bw, 0.8, 1.5);
    const ux = Math.cos(p.a + HALF);
    const uy = Math.sin(p.a + HALF);
    const off = w.rnd(-0.3, 0.3) * rt.r;
    const x = p.x + ux * off;
    const y = p.y + uy * off;
    if (!w.clear(x, y, 60, 1)) continue;
    // Gebaute Anlagen (Lager, Friedhof, Arena): nur, wo man auf einer Seite um die Sperre herumkommt – nicht auf dem
    // Damm vor dem Tor oder in einer Gasse zwischen Zelten; diese Seite bleibt frei
    let open = 0;
    if (w.barricadeCheck) {
      const endFree = (sg) => [0.9, 1.9, 2.6].every((k) => {
        const ex = x + ux * sg * ((bw * s) / 2 + k * CELL);
        const ey = y + uy * sg * ((bw * s) / 2 + k * CELL);
        return w.inMap(ex, ey, 20) && w.flat(ex, ey, 30) && w.wetD(ex, ey) > 30 && w.clear(ex, ey, 30, 1) && !w.reserved(ex, ey, 20, ['decor', 'camp', 'front', 'yard', 'arena']);
      });
      open = endFree(1) ? 1 : endFree(-1) ? -1 : 0;
      if (!open) continue;
    }
    const it = w.put(t, x, y, { s, rot: deg(p.a + HALF) + w.rnd(-12, 12), fn: F.solid() });
    if (!it) continue;
    // Spanische Reiter oder Kisten an den Seiten
    for (const sg of [-1, 1]) {
      if (sg === open) continue;
      const d = (bw * s) / 2 + 60;
      if (w.R() < 0.6) propNear(w, w.any('barricade', 'crate'), x + ux * sg * d, y + uy * sg * d, deg(p.a + HALF) + w.rnd(-20, 20), 0.9, F.solid(), 30, 6);
      else goods(w, x + ux * sg * d, y + uy * sg * d, 2, 30);
    }
    w.notes.hazard = w.notes.hazard || [x, y];
    return;
  }
  // gebaute Anlagen: notfalls an einer freien Stelle (eine Sperre ohne Weg, Deckung im Gelände)
  if (w.barricadeCheck) {
    const at = spot(w, 1.4 * CELL, () => 0, 160, { allow: ['camp', 'front', 'yard', 'arena'] });
    if (at) w.put(w.any('logBarricade', 'barricade'), at[0], at[1], { rot: Math.floor(w.R() * 180), fn: F.solid() });
  }
}

/** Umgestürzter Wagen am oder auf dem Weg: Wrack, loses Rad, verstreute Ladung, zertrampelter Boden. */
function wagonWreck(w, onRoad = true) {
  const rt = w.routes.find((r) => r.kind === 'road') || w.routes[0];
  let at = null;
  if (rt) {
    const L = lineLen(rt.pts);
    for (let k = 0; k < 40 && !at; k++) {
      const p = along(rt.pts, L * w.rnd(0.35, 0.65));
      if (!w.inMap(p.x, p.y, 3 * CELL)) continue;
      const sg = w.R() < 0.5 ? 1 : -1;
      const off = onRoad ? sg * rt.r * w.rnd(0.1, 0.5) : sg * (rt.r + w.rnd(70, 110));
      const x = p.x + Math.cos(p.a + HALF) * off;
      const y = p.y + Math.sin(p.a + HALF) * off;
      if (w.clear(x, y, 110, 1) && w.flat(x, y, 90) && w.wetD(x, y) > 100) at = [x, y, p.a];
    }
  }
  if (!at) {
    const s = spot(w, 110);
    if (!s) return null;
    at = [s[0], s[1], w.R() * 6.283];
  }
  const [x, y, a] = at;
  w.dirt.push({ r: 1.5 * CELL, pts: [[x - Math.cos(a) * 60, y - Math.sin(a) * 60], [x + Math.cos(a) * 80, y + Math.sin(a) * 80]] });
  const t = w.any('wagonWreck', 'wagon');
  const it = w.put(t, x, y, { s: 1, rot: deg(a) + w.rnd(-35, 35) + (t === 'wagon' ? 90 : 0), fn: F.solid(), tight: 0.75 });
  w.reserve.push({ x, y, r: 2.2 * CELL, tag: 'wreck' });
  const allow = ['wreck'];
  if (w.has('wagonWheel')) propNear(w, 'wagonWheel', x + w.rnd(-150, 150), y + w.rnd(-150, 150), Math.floor(w.R() * 360), 1, F.decor(), 40, 10, { allow, way: false, k: 0.7 });
  goods(w, x + w.rnd(-120, 120), y + w.rnd(-120, 120), 3 + w.int(3), 110, allow);
  for (let i = 0; i < 2; i++) decorAt(w, w.any('arrows', 'pebbles'), x + w.rnd(-160, 160), y + w.rnd(-160, 160), 1, { onWay: true });
  if (dusk(w) && w.has('lantern')) w.put('lantern', x + w.rnd(-90, 90), y + w.rnd(-90, 90), { s: 1, fn: F.decor() });
  w.notes.objective = w.notes.objective || [x, y];
  return it;
}

/**
 * Wasserfall: an einer Felsstufe, deren Fuß Platz hat – Fallbecken unten, Bach läuft davon zum Kartenrand oder
 * in den Fluss. Ohne Felsstufe entsteht vorher eine Felsnase am Kartenrand (siehe setPiecesTerrain).
 */
function waterfallSite(w) {
  const L = w.lvl;
  let best = null;
  for (let k = 0; k < 900; k++) {
    // um die eigene Felsnase herum suchen, sonst überall
    const i = w.fallAt && k < 600 ? clamp(L.ix(w.fallAt.x + w.rnd(-2.5, 2.5) * CELL), 1, L.gw - 2) : 1 + w.int(L.gw - 2);
    const j = w.fallAt && k < 600 ? clamp(L.iy(w.fallAt.y + w.rnd(-2.5, 2.5) * CELL), 1, L.gh - 2) : 1 + w.int(L.gh - 2);
    const p = j * L.gw + i;
    const v = L.a[p];
    if (!v) continue;
    // Kante: Nachbar tiefer
    let dir = null;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (L.a[p + dy * L.gw + dx] < v) dir = [dx, dy];
    if (!dir) continue;
    const x = (i + 0.5) * L.res;
    const y = (j + 0.5) * L.res;
    if (!w.inMap(x, y, 2.5 * CELL)) continue;
    // unten Platz für das Becken, nicht auf Wegen, weg von anderem Wasser
    const bx = x + dir[0] * 150;
    const by = y + dir[1] * 150;
    if (w.level(bx, by) >= v || w.wayD(bx, by) < 70 || w.wetD(bx, by) < 40 || w.reserved(bx, by, 60)) continue;
    const near = w.fallAt ? Math.hypot(x - w.fallAt.x, y - w.fallAt.y) / CELL : 0;
    const sc = -Math.abs(w.level(x - dir[0] * 120, y - dir[1] * 120) - v) + w.R() - near * 0.5;
    if (!best || sc > best.sc) best = { x, y, dir, sc, v };
  }
  if (!best) return null;
  const { x, y, dir } = best;
  const a = Math.atan2(dir[1], dir[0]);
  const px = x + dir[0] * 140;
  const py = y + dir[1] * 140;
  // Fallbecken und Abfluss
  w.water.push({ pts: [[px, py]], r: 1.25 * CELL });
  const ctrl = [[px, py]];
  let cx = px;
  let cy = py;
  let ca = a;
  for (let k = 0; k < 40; k++) {
    ca += w.rnd(-0.35, 0.35);
    cx += Math.cos(ca) * 90;
    cy += Math.sin(ca) * 90;
    ctrl.push([cx, cy]);
    if (!w.inMap(cx, cy, -60) || w.wetD(cx, cy) < 0) break;
  }
  if (ctrl.length > 2) river(w, ctrl, 30, { amp: 0.05, lam: 0.6, vary: 0.2 });
  w.waterfall = { x, y, a, px, py };
  w.reserve.push({ x: px, y: py, r: 1.9 * CELL, tag: 'fall' });
  return w.waterfall;
}
function waterfallProps(w) {
  const f = w.waterfall;
  if (!f) return;
  const t = w.any('waterfall', 'rubble');
  const [, fh] = w.size(t);
  // Fall von der Kante bis ins Becken: oberes Ende auf der Hochfläche, unteres im Becken
  const s = clamp(210 / fh, 0.6, 1.3);
  const mx = (f.x + f.px) / 2 - Math.cos(f.a) * 20;
  const my = (f.y + f.py) / 2 - Math.sin(f.a) * 20;
  w.put(t, mx, my, { s, rot: deg(f.a) - 90, foot: [[mx, my, 40]], fn: F.solid() });
  for (let i = 0; i < 5; i++) {
    const a = f.a + w.rnd(-1.4, 1.4);
    rockAt(w, f.px + Math.cos(a) * w.rnd(80, 120), f.py + Math.sin(a) * w.rnd(80, 120), w.rnd(0.45, 0.9), { water: 'any', allow: ['fall'] });
  }
  w.notes.focal = w.notes.focal || [f.px, f.py];
}

/**
 * Glanzstücke, die das Gelände ändern (vor dem Berechnen der Felder): der Wasserfall bekommt eine eigene Felsnase am
 * Kartenrand (eine Stufe höher als das Gelände dort), über deren Kante er fällt.
 */
export function setPiecesTerrain(w) {
  if (!w.p.set_pieces?.includes('waterfall')) return;
  w.terrain();
  let best = null;
  for (let k = 0; k < 12; k++) {
    const side = w.int(4);
    const t = w.rnd(0.22, 0.78);
    const [ex, ey] = edgePt(w, side, t, 0);
    const [ix, iy] = inward(side);
    const fx = ex + ix * 3.4 * CELL;
    const fy = ey + iy * 3.4 * CELL;
    // gut: wenig Wasser und keine Felsstufe direkt davor
    const sc = (w.wetD(fx, fy) > 150 ? 1 : 0) + (w.level(fx + ix * 2 * CELL, fy + iy * 2 * CELL) === w.level(fx, fy) ? 1 : 0) + w.R() * 0.5;
    if (!best || sc > best.sc) best = { side, t, ex, ey, ix, iy, sc };
  }
  const { ex, ey, ix, iy } = best;
  const lv = Math.min(3, w.level(ex + ix * 2 * CELL, ey + iy * 2 * CELL) + 1);
  const along = [-iy, ix];
  const line = [-1.6, -0.5, 0.5, 1.6].map((u) => [ex + along[0] * u * CELL * 1.6 + ix * 0.6 * CELL, ey + along[1] * u * CELL * 1.6 + iy * 0.6 * CELL]);
  ridge(w, line, lv, () => w.rnd(2.2, 2.7) * CELL, { lumps: 0.5 });
  w.fallAt = { x: ex + ix * 2.9 * CELL, y: ey + iy * 2.9 * CELL, ix, iy, lv };
}

/** Glanzstücke mit Aufbauten (nach den Wegen). */
export function setPiecesProps(w, chosen) {
  for (const sp of chosen) {
    if (sp === 'landmark_tree' && !w.landmark) {
      const at = spot(w, 1.8 * CELL, (x, y) => -Math.hypot(x - (w.notes.focal?.[0] ?? w.W / 2), y - (w.notes.focal?.[1] ?? w.H / 2)) / w.W + (w.forest.sample(x, y) < 0.3 ? 0.5 : 0));
      if (at) {
        w.reserve.push({ x: at[0], y: at[1], r: 2 * CELL, tag: 'landmark' });
        w.landmark = [at[0], at[1]];
      }
    } else if (sp === 'ruin_fragment') ruinFragment(w);
    else if (sp === 'shrine') shrineSite(w);
    else if (sp === 'barricade') logBarricade(w);
    else if (sp === 'waterfall') waterfallProps(w);
    else if (sp === 'wagon_wreck' && !w.wreck) w.wreck = wagonWreck(w, w.p.archetype === 'road_ambush');
  }
}

// --- Arten -------------------------------------------------------------------------------------------------------------
/**
 * Jede Art: dims (Seitenverhältnis), layout(w) legt Höhen, Wasser und Waldwunsch fest (vor den Feldern), ways(w)
 * die Wege, props(w) die eigenen Aufbauten. forestShare: Anteil Wald.
 */
export const ARCH = {
  clearing: {
    layout(w) {
      const [cx, cy] = thirds(w);
      const rx = w.W * w.rnd(0.3, 0.37);
      const ry = w.H * w.rnd(0.33, 0.42);
      w.clear0 = { cx, cy, rx, ry };
      const openSide = w.R() < 0.5 ? w.int(4) : -1;
      w.forestBase = (x, y) => {
        let v = smoothstep(0.78, 1.3, ell(w, x, y, cx, cy, rx, ry, 0.2)) * 1.1 + edgeNear(w, x, y, 4 * CELL) * 0.35;
        if (openSide >= 0) v -= (1 - smoothstep(0, 0.45, [y / w.H, 1 - x / w.W, 1 - y / w.H, x / w.W][openSide])) * 0.7;
        return v;
      };
      w.forestShare = 0.44;
      // dritte Zone: Felskuppe am Rand der Lichtung oder Höhenzug am Kartenrand, sonst ein Bach
      const q = w.R();
      if (q < 0.42 * w.bio.hills) {
        const a = w.R() * 6.283;
        knoll(w, cx + Math.cos(a) * rx * 0.75, cy + Math.sin(a) * ry * 0.75, w.rnd(2.2, 3.2) * CELL, 1, 5);
        w.knoll = [cx + Math.cos(a) * rx * 0.75, cy + Math.sin(a) * ry * 0.75];
      } else if (q < 0.7) {
        const side = w.int(4);
        // Höhenzug an Seite side: Linie längs der Seite außerhalb, Flecken reichen 3–5 Felder herein
        const [ix, iy] = inward(side);
        const l2 = [0, 1, 2, 3, 4].map((k) => {
          const t = k / 4;
          const [ex, ey] = edgePt(w, side, t, 0);
          return [ex - ix * CELL, ey - iy * CELL];
        });
        ridge(w, l2, 1, () => w.rnd(3.2, 4.8) * CELL, { lumps: 0.6 });
      } else {
        const s1 = w.int(4);
        const s2 = (s1 + 1 + w.int(2)) % 4;
        const [a, b] = offsetEnds(w, s1, s2, 120);
        // nicht mitten durch die Lichtung: an ihrem Rand entlang
        const m = [lerp(a[0], b[0], 0.5), lerp(a[1], b[1], 0.5)];
        const pull = Math.hypot(m[0] - cx, m[1] - cy) < Math.min(rx, ry) ? [cx + (m[0] - cx) * 2.2, cy + (m[1] - cy) * 2.2] : m;
        w.brook = river(w, [a, pull, b], w.rnd(30, 42), { amp: 0.08, lam: 0.7, vary: 0.25 });
      }
      w.focalKind = w.pick(['tree', 'tree', 'tree', 'pond', 'stones', 'stump']);
      if (w.focalKind === 'pond' && !w.brook) {
        const px = cx + w.rnd(-0.3, 0.3) * rx;
        const py = cy + w.rnd(-0.3, 0.3) * ry;
        w.water.push({ pts: [[px - 50, py], [px + 60, py + 20]], r: w.rnd(1.1, 1.5) * CELL });
        w.water.push({ pts: [[px + w.rnd(-60, 60), py + w.rnd(30, 60)]], r: w.rnd(0.8, 1.1) * CELL });
        w.notes.focal = [px, py];
      }
    },
    ways(w) {
      const { cx, cy, rx, ry } = w.clear0;
      const s1 = w.int(4);
      const s2 = (s1 + 2 + (w.R() < 0.4 ? (w.R() < 0.5 ? 1 : -1) : 0) + 4) % 4;
      const [a, b] = offsetEnds(w, s1, s2);
      // durch die Lichtung, aber nicht durch ihre Mitte
      const ang = w.R() * 6.283;
      const mid = [cx + Math.cos(ang) * rx * 0.4, cy + Math.sin(ang) * ry * 0.4];
      const C = wayCost(w, { cross: crossings(w) });
      const main = layWay(w, [a, ...bends(w, a, mid, 2), mid, ...bends(w, mid, b, 2), b], { r: w.rnd(26, 34), cost: C });
      // Abzweig zu einer dritten Seite (Y-Gabel)
      if (main && w.R() < 0.75) {
        const s3 = [0, 1, 2, 3].find((s) => s !== s1 && s !== s2 && w.R() < 0.7) ?? [0, 1, 2, 3].find((s) => s !== s1 && s !== s2);
        const e = edgePt(w, s3, w.rnd(0.25, 0.75), 80);
        const p = along(main.pts, lineLen(main.pts) * w.rnd(0.35, 0.65));
        layWay(w, [[p.x, p.y], e], { r: w.rnd(20, 26), cost: wayCost(w, { cross: crossings(w) }) });
      }
    },
    props(w) {
      const { cx, cy } = w.clear0;
      if (w.focalKind === 'tree' || w.p.set_pieces?.includes('landmark_tree')) {
        // Wahrzeichen: allein auf der Lichtung, abseits des Wegs
        const at = spot(w, 1.9 * CELL, (x, y) => -Math.hypot(x - cx, y - cy) / (2 * CELL) + Math.min(3, w.wayD(x, y) / CELL) * 0.3, 200);
        if (at) {
          w.reserve.push({ x: at[0], y: at[1], r: 2.2 * CELL, tag: 'landmark' });
          w.landmark = [at[0], at[1]];
        }
      } else if (w.focalKind === 'stones') {
        const at = spot(w, 2.4 * CELL, (x, y) => -Math.hypot(x - cx, y - cy) / (3 * CELL), 200);
        if (at) {
          const n = 5 + w.int(4);
          const rr = w.rnd(1.6, 2.2) * CELL;
          for (let i = 0; i < n; i++) {
            if (w.R() < 0.15) continue;
            const a = (i / n) * 6.283;
            prop(w, w.any('menhir', 'runestone'), at[0] + Math.cos(a) * rr, at[1] + Math.sin(a) * rr, deg(a) + 90, w.rnd(0.85, 1.1), F.solid(), { k: 0.8 });
          }
          if (w.bio.magic) prop(w, 'runestone', at[0], at[1], 0, 1, F.solid());
          w.reserve.push({ x: at[0], y: at[1], r: rr + 40, tag: 'stones' });
          w.notes.focal = [at[0], at[1]];
        }
      } else if (w.focalKind === 'stump') {
        const at = spot(w, 1.6 * CELL, (x, y) => -Math.hypot(x - cx, y - cy) / (3 * CELL), 200);
        if (at) {
          stumpAt(w, at[0], at[1], 2.2);
          decorAt(w, 'fairyRing', at[0], at[1], 1.6);
          decorAt(w, 'roots', at[0] + 10, at[1] + 10, 1.1);
          w.reserve.push({ x: at[0], y: at[1], r: 1.6 * CELL, tag: 'stump' });
          w.notes.focal = [at[0], at[1]];
        }
      }
      if (w.knoll) {
        // Felskuppe: Felsen oben am Rand, ein Baum
        for (let i = 0; i < 2; i++) rockCluster(w, w.knoll[0] + w.rnd(-90, 90), w.knoll[1] + w.rnd(-90, 90), 0.8);
      }
    },
  },

  road_ambush: {
    dims: { S: [[24, 16], [24, 15]], M: [[34, 20], [32, 21]], L: [[44, 28], [44, 30]] },
    layout(w) {
      // Straße längs der langen Seite, Höhenzug auf einer Seite, Dickicht auf der anderen
      const flip = w.R() < 0.5;
      const [a, b] = offsetEnds(w, flip ? 1 : 3, flip ? 3 : 1, 80);
      const pts = [a, ...bends(w, a, b, 2.2), b];
      w.roadPlan = pts;
      w.ridgeSide = w.R() < 0.5 ? 1 : -1;
      // Linie der Straße grob (für Höhenzug und Wald): Spline durch die Stützpunkte
      const L = pts;
      const off = (d, sg) => {
        const out = [];
        for (let i = 0; i <= 24; i++) {
          const t = i / 24;
          const k = Math.min(L.length - 2, Math.floor(t * (L.length - 1)));
          const u = t * (L.length - 1) - k;
          const x = lerp(L[k][0], L[k + 1][0], u);
          const y = lerp(L[k][1], L[k + 1][1], u);
          const ang = Math.atan2(L[k + 1][1] - L[k][1], L[k + 1][0] - L[k][0]);
          out.push([x + Math.cos(ang + HALF) * d(t) * sg, y + Math.sin(ang + HALF) * d(t) * sg]);
        }
        return out;
      };
      const wv = wave(w.R, 2, 4);
      const dEdge = (t) => (4.2 + 1.6 * wv(t)) * CELL;
      // Höhenzug: Kante 3–6 Felder neben der Straße, reicht bis über den Kartenrand
      const sg = w.ridgeSide;
      const start = w.R() < 0.5 ? w.rnd(0, 0.2) : 0;
      const end = w.R() < 0.5 ? w.rnd(0.75, 1) : 1;
      const R1 = 1.7 * CELL;
      const l1 = off((t) => dEdge(t) + R1, sg).filter((_, i) => i / 24 >= start && i / 24 <= end);
      ridge(w, l1, 1, () => R1 * w.rnd(0.85, 1.15), { lumps: 0.4 });
      for (const extra of [2.6, 4.6, 6.8]) ridge(w, off((t) => dEdge(t) + R1 * extra, sg).filter((_, i) => i / 24 >= start && i / 24 <= end), 1, () => R1 * 1.5, { lumps: 0 });
      // Felskamm oben (Stufe 2) bei großen Karten
      if (w.rows >= 20 && w.R() < 0.5) ridge(w, off((t) => dEdge(t) + R1 * 4.2, sg).filter((_, i) => i / 24 >= start + 0.2 && i / 24 <= end - 0.25), 2, () => R1 * 0.95, { lumps: 0.5 });
      w.ridgeLine = off(dEdge, sg);
      // Wald: auf dem Höhenzug und jenseits des Dickichts auf der anderen Seite; Straße frei
      w.forestBase = (x, y) => {
        const q = lineDist(L, x, y);
        const side = Math.sign((x - q.x) * Math.cos(q.a + HALF) + (y - q.y) * Math.sin(q.a + HALF)) || 1;
        const d = q.d / CELL;
        const near = smoothstep(2.5, 1, d) * 1.5;
        if (side === sg) return smoothstep(3.5, 6.5, d) * 1.1 - near;
        return smoothstep(5, 8, d) * 1.05 - near;
      };
      w.forestShare = 0.4;
      // Bach unter der Straße hindurch (Hinterhalt an der Brücke)
      if (w.R() < 0.35) {
        const t = w.rnd(0.25, 0.4) * (w.R() < 0.5 ? 1 : -1) + (w.R() < 0.5 ? 0.3 : 0.7);
        const k = Math.min(L.length - 2, Math.floor(clamp(t, 0.1, 0.9) * (L.length - 1)));
        const c = [lerp(L[k][0], L[k + 1][0], 0.5), lerp(L[k][1], L[k + 1][1], 0.5)];
        const ang = Math.atan2(L[k + 1][1] - L[k][1], L[k + 1][0] - L[k][0]) + HALF + w.rnd(-0.3, 0.3);
        const far = Math.max(w.W, w.H);
        const p1 = [c[0] - Math.cos(ang) * far, c[1] - Math.sin(ang) * far];
        const p2 = [c[0] + Math.cos(ang) * far, c[1] + Math.sin(ang) * far];
        const clip = (p) => [clamp(p[0], -80, w.W + 80), clamp(p[1], -80, w.H + 80)];
        // nicht durch den Höhenzug: Bach endet an seiner Kante (er kommt unter der Felsstufe hervor)
        w.brookCross = c;
        w.brook = brook(w, [clip(p1), c, clip(p2)], w.rnd(30, 40));
        // Höhenzug dort einschneiden (Klinge)
        w.high.push({ pts: [clip(p1), c, clip(p2)], r: 72, lvl: 1, sub: true });
        w.high.push({ pts: [clip(p1), c, clip(p2)], r: 72, lvl: 2, sub: true });
      }
    },
    ways(w) {
      const cross = crossings(w);
      if (w.brookCross) cross.push({ x: w.brookCross[0], y: w.brookCross[1], r: 2 * CELL });
      const C = wayCost(w, { cross, forest: 1.5, climb: 80, wiggle: 0.8 });
      const road = layWay(w, w.roadPlan, { r: w.rnd(58, 68), kind: 'road', cost: C });
      if (!road) return;
      if (w.brook) {
        const i = riverIndex(w.brook, w.brookCross[0], w.brookCross[1]);
        bridge(w, w.brook, i, true);
      }
      // Pfad hinauf auf den Höhenzug (Rampe), zur Seite des Höhenzugs hinaus
      const p = along(road.pts, lineLen(road.pts) * w.rnd(0.2, 0.8));
      const sg = w.ridgeSide;
      const far = [p.x + Math.cos(p.a + HALF) * sg * 40 * CELL, p.y + Math.sin(p.a + HALF) * sg * 40 * CELL];
      const side = sideOf(w, clamp(far[0], 0, w.W), clamp(far[1], 0, w.H));
      const e = edgePt(w, side, side % 2 ? clamp(p.y / w.H + w.rnd(-0.25, 0.25), 0.1, 0.9) : clamp(p.x / w.W + w.rnd(-0.25, 0.25), 0.1, 0.9), 80);
      const ramp = { x: lerp(p.x, e[0], 0.35), y: lerp(p.y, e[1], 0.35), r: 4 * CELL };
      const st = [p.x + Math.cos(p.a + HALF) * sg * (road.r - 12), p.y + Math.sin(p.a + HALF) * sg * (road.r - 12)];
      const nxt = [p.x + Math.cos(p.a + HALF) * sg * (road.r + 70) + Math.cos(p.a) * 60, p.y + Math.sin(p.a + HALF) * sg * (road.r + 70) + Math.sin(p.a) * 60];
      layWay(w, [st, nxt, e], { r: w.rnd(22, 28), cost: wayCost(w, { ramps: [ramp], cross, forest: 1.5, reuse: 3, climb: 6 }) });
    },
    props(w) {
      const road = w.routes[0];
      if (!road) return;
      const L = lineLen(road.pts);
      // Sperre auf der Straße in der Todeszone: umgestürzter Baum quer (Wurzelteller neben der Straße) oder Wagen
      if (!w.p.set_pieces?.includes('wagon_wreck')) {
        for (let k = 0; k < 30; k++) {
          const p = along(road.pts, L * w.rnd(0.4, 0.62));
          if (!w.inMap(p.x, p.y, 3 * CELL)) continue;
          const t = w.any('fallenTree', 'fallenLog');
          const [tw] = w.size(t);
          const s = clamp((road.r * 2 + 170) / (tw * 0.8), 0.85, 1.25);
          const sg = w.R() < 0.5 ? 1 : -1;
          // Stamm quer, Mitte etwas zur Seite versetzt, so dass der Wurzelteller jenseits des Rands liegt
          const a = p.a + HALF * sg + w.rnd(-0.3, 0.3);
          const x = p.x + Math.cos(a) * tw * s * 0.12;
          const y = p.y + Math.sin(a) * tw * s * 0.12;
          if (fallenTree(w, x, y, a + Math.PI, s, { any: true, k: 0.6 })) {
            w.notes.hazard = [x, y];
            w.blocker = [x, y];
            break;
          }
        }
      }
      // Deckungslinien parallel zur Straße: Felsen und Stämme am Rand des Höhenzugs, Dickicht gegenüber
      const sg = w.ridgeSide;
      for (let k = 0; k < Math.round(L / (3.2 * CELL)); k++) {
        const p = along(road.pts, L * w.rnd(0.12, 0.88));
        for (const side of [sg, -sg]) {
          const d = side === sg ? w.rnd(3.6, 5.4) * CELL : w.rnd(3, 6) * CELL;
          const x = p.x + Math.cos(p.a + HALF) * side * d;
          const y = p.y + Math.sin(p.a + HALF) * side * d;
          if (!w.inMap(x, y, CELL)) continue;
          const q = w.R();
          if (side === sg && q < 0.45) rockCluster(w, x, y, w.rnd(0.7, 1));
          else if (q < 0.65) shrubCluster(w, x, y, 1.1);
          else if (q < 0.8) fallenTree(w, x, y, p.a + w.rnd(-0.4, 0.4), w.rnd(0.7, 0.9));
          else shrub(w, w.any('thornBush', 'bush'), x, y, w.rnd(0.9, 1.2));
        }
      }
      // Wegweiser an der Abzweigung
      const fork = w.routes[1];
      if (fork) {
        const [fx, fy] = fork.pts[0];
        propNear(w, 'signpost', fx + w.rnd(-1, 1) * (road.r + 40), fy + w.rnd(-1, 1) * (road.r + 40), Math.floor(w.R() * 360), 1, F.solid(), 60, 12);
      }
      // Spuren: Radspuren-Kiesel, Pfeile im Boden nahe der Sperre
      if (w.blocker) for (let i = 0; i < 3; i++) decorAt(w, w.any('arrows', 'pebbles'), w.blocker[0] + w.rnd(-200, 200), w.blocker[1] + w.rnd(-200, 200), 1, { onWay: true });
    },
  },

  river_crossing: {
    layout(w) {
      const across = w.R() < 0.55; // Fluss quer (von oben nach unten) oder längs
      const sA = across ? (w.R() < 0.5 ? 0 : 2) : w.R() < 0.5 ? 3 : 1;
      const sB = (sA + 2) % 4;
      const [a, b] = offsetEnds(w, sA, sB, 2.5 * CELL);
      const rBase = { S: w.rnd(62, 78), M: w.rnd(78, 100), L: w.rnd(95, 125) }[w.p.size] || 85;
      const sBridge = w.rnd(0.17, 0.28) * (w.R() < 0.5 ? 1 : -1) + 0.5;
      const mid = [lerp(a[0], b[0], 0.5) + w.rnd(-1.5, 1.5) * CELL, lerp(a[1], b[1], 0.5) + w.rnd(-1.5, 1.5) * CELL];
      w.river = river(w, [a, mid, b], rBase, { amp: w.rnd(0.09, 0.15), lam: w.rnd(0.9, 1.25), narrows: [{ s: sBridge, k: 0.66 }] });
      w.sBridge = sBridge;
      w.flips = shapeBanks(w, w.river, { cut: 0.75 * w.bio.hills });
      // Wald fern vom Fluss, an einer oder beiden Seiten; Bäume am Ufer kommen über die Uferpflanzung
      const rv = w.river;
      const sideW = w.R() < 0.5 ? 1 : -1;
      w.forestBase = (x, y) => {
        const q = lineDist(rv.pts, x, y);
        const d = q.d / CELL;
        const side = Math.sign((x - q.x) * -Math.sin(q.a) + (y - q.y) * Math.cos(q.a)) || 1;
        return smoothstep(4, 9, d) * (side === sideW ? 1.15 : 0.75) + edgeNear(w, x, y, 3 * CELL) * 0.3 + smoothstep(2.2, 0.8, d) * 0.25;
      };
      w.forestShare = 0.36;
    },
    ways(w) {
      const rv = w.river;
      const inside = (i) => w.inMap(rv.pts[i][0], rv.pts[i][1], 3 * CELL);
      // Furt am Wendepunkt zwischen zwei Biegungen nahe der Mitte, Brücke an der Engstelle
      const mids = (w.flips || []).filter(inside);
      const iMid = Math.round(rv.pts.length / 2);
      const iFord = mids.length ? mids.sort((p, q) => Math.abs(p - iMid) - Math.abs(q - iMid))[0] : iMid;
      // Brücke: schmalste Stelle in der Karte, mit Abstand zur Furt
      let iBridge = -1;
      for (let i = 6; i < rv.pts.length - 6; i++) {
        if (!inside(i) || Math.abs(i - iFord) < 12) continue;
        if (iBridge < 0 || rv.r[i] < rv.r[iBridge] - 2) iBridge = i;
      }
      if (iBridge < 0) iBridge = clamp(iFord + (iFord < rv.pts.length / 2 ? 14 : -14), 6, rv.pts.length - 7);
      const fd = ford(w, rv, iFord);
      const br = bridge(w, rv, iBridge, false);
      w.crossFord = fd;
      w.crossBridge = br;
      // Hauptweg: von einer Uferseite über die Furt zur anderen (Ränder quer zum Fluss)
      const { nx, ny } = riverNormal(rv, iFord);
      const toEdge = (x, y, dx, dy) => {
        const t = Math.min(dx < -0.01 ? -x / dx : dx > 0.01 ? (w.W - x) / dx : 1e9, dy < -0.01 ? -y / dy : dy > 0.01 ? (w.H - y) / dy : 1e9);
        const side = sideOf(w, clamp(x + dx * t, 0, w.W), clamp(y + dy * t, 0, w.H));
        const tt = side % 2 ? clamp((y + dy * t) / w.H + w.rnd(-0.2, 0.2), 0.12, 0.88) : clamp((x + dx * t) / w.W + w.rnd(-0.2, 0.2), 0.12, 0.88);
        return edgePt(w, side, tt, 80);
      };
      const e1 = toEdge(fd.x, fd.y, nx, ny);
      const e2 = toEdge(fd.x, fd.y, -nx, -ny);
      const f1 = [fd.x + nx * (fd.r + 30), fd.y + ny * (fd.r + 30)];
      const f2 = [fd.x - nx * (fd.r + 30), fd.y - ny * (fd.r + 30)];
      const cross = [{ x: fd.x, y: fd.y, r: fd.r + 20 }, { x: br.x, y: br.y, r: br.half + 20 }];
      const C = wayCost(w, { cross, forest: 3 });
      layWay(w, [e1, ...bends(w, e1, f1, 1.5), f1, [fd.x, fd.y], f2, ...bends(w, f2, e2, 1.5), e2], { r: w.rnd(28, 36), cost: C });
      // Weg über die Brücke: auf einer Seite Y-Gabel zum Hauptweg, auf der anderen zum Kartenrand
      const b1 = [br.x - br.ux * (br.half + 10), br.y - br.uy * (br.half + 10)];
      const b2 = [br.x + br.ux * (br.half + 10), br.y + br.uy * (br.half + 10)];
      const main = w.routes[0];
      const sideMain = (p) => Math.sign((p[0] - fd.x) * nx + (p[1] - fd.y) * ny);
      const C2 = wayCost(w, { cross, forest: 3 });
      if (main) {
        // die Brückenseite, die zu e1 gehört, mündet in den Hauptweg; die andere läuft zu einem eigenen Rand
        const [joinEnd, freeEnd] = sideMain(b1) === sideMain(e1) ? [b1, b2] : [b2, b1];
        const j = lineDist(main.pts.slice(0, Math.floor(main.pts.length / 2)), joinEnd[0], joinEnd[1]);
        const ex = toEdge(freeEnd[0], freeEnd[1], freeEnd[0] - br.x, freeEnd[1] - br.y);
        layWay(w, [[j.x, j.y], joinEnd, [br.x, br.y], freeEnd, ex], { r: w.rnd(22, 28), cost: C2 });
      }
      // dritte Querung: Trittsteine oder ein Baumstamm an einer schmalen Stelle
      const iThird = clamp(iBridge + (iBridge > iFord ? 10 : -10), 6, rv.pts.length - 7);
      if (inside(iThird) && Math.abs(iThird - iFord) > 8 && rv.r[iThird] < 115) w.third = iThird;
    },
    props(w) {
      const rv = w.river;
      if (w.third != null) {
        const i = w.third;
        const [x, y] = rv.pts[i];
        const { a } = riverNormal(rv, i);
        if (w.R() < 0.5 && w.has('steppingStones')) {
          const s = clamp((2 * rv.r[i] + 50) / 200, 0.8, 1.5);
          w.put('steppingStones', x, y, { s, rot: deg(a + HALF), foot: [[x, y, 10]], fn: F.walk() });
        } else fallenTree(w, x, y, a + HALF + w.rnd(-0.25, 0.25), clamp((2 * rv.r[i] + 160) / 420, 0.75, 1.2), { allowWater: true, any: true, k: 0.5 });
        w.walkLinks.push([x - Math.cos(a + HALF) * (rv.r[i] + 30), y - Math.sin(a + HALF) * (rv.r[i] + 30), x + Math.cos(a + HALF) * (rv.r[i] + 30), y + Math.sin(a + HALF) * (rv.r[i] + 30), 30]);
      }
      // Treibholz und Felsen am Prallhang, Kiesel an der Furt
      for (const cb of w.cutBanks || []) {
        const { nx, ny } = riverNormal(cb.rv, cb.i);
        const [x, y] = cb.rv.pts[cb.i];
        const r = cb.rv.r[cb.i];
        for (let k = 0; k < 3; k++) rockAt(w, x - nx * cb.inner * (r - w.rnd(5, 25)) + w.rnd(-70, 70), y - ny * cb.inner * (r - w.rnd(5, 25)) + w.rnd(-70, 70), w.rnd(0.5, 0.95), { water: 'any', way: true });
        if (w.R() < 0.6) fallenTree(w, x - nx * cb.inner * (r - 20), y - ny * cb.inner * (r - 20), Math.atan2(ny, nx) + w.rnd(-0.8, 0.8), 0.7, { allowWater: true, k: 0.5 });
      }
      const fd = w.crossFord;
      if (fd) {
        for (let k = 0; k < 4; k++) decorAt(w, 'pebbles', fd.x + w.rnd(-1, 1) * fd.r, fd.y + w.rnd(-1, 1) * fd.r, w.rnd(0.8, 1.2), { onWay: true, water: 'any' });
        w.notes.objective = [fd.x, fd.y];
      }
      // ein paar Felsen mitten im Fluss (Stromschnelle) und am Ufer
      for (let k = 0; k < Math.round(w.cols / 10); k++) {
        const i = 6 + w.int(rv.pts.length - 12);
        const [x, y] = rv.pts[i];
        if (!w.inMap(x, y, CELL) || Math.hypot(x - (fd?.x ?? -999), y - (fd?.y ?? -999)) < 3 * CELL) continue;
        rockAt(w, x + w.rnd(-0.6, 0.6) * rv.r[i], y + w.rnd(-0.6, 0.6) * rv.r[i], w.rnd(0.45, 0.85), { water: 'any', way: false });
      }
      // Uferbäume: Erlen und Weiden in lockeren Gruppen an beiden Ufern
      for (let k = 0; k < Math.round(rv.len / (4 * CELL)); k++) {
        const i = w.int(rv.pts.length);
        const { nx, ny } = riverNormal(rv, i);
        const sg = w.R() < 0.5 ? 1 : -1;
        const d = rv.r[i] + w.rnd(40, 110);
        const x = rv.pts[i][0] + nx * sg * d;
        const y = rv.pts[i][1] + ny * sg * d;
        if (w.R() < 0.55) tree(w, x, y, w.rnd(0.8, 1.2), { way: 25 });
        else shrubCluster(w, x, y, 0.95);
      }
    },
  },

  camp: {
    layout(w) {
      const [cx, cy] = thirds(w, 0.04, 0.06);
      const rc = { S: 3.7, M: 4.7, L: 5.9 }[w.p.size] * CELL || 4 * CELL;
      w.camp = { cx, cy, rx: rc * w.rnd(1.05, 1.25), ry: rc * w.rnd(0.85, 1) };
      const crx = w.camp.rx + w.rnd(3, 4.5) * CELL;
      const cry = w.camp.ry + w.rnd(2.5, 4) * CELL;
      w.forestBase = (x, y) => smoothstep(0.85, 1.35, ell(w, x, y, cx, cy, crx, cry, 0.22)) * 1.1 + edgeNear(w, x, y, 3.5 * CELL) * 0.3;
      w.forestShare = 0.42;
      w.reserve.push({ x: cx, y: cy, r: Math.max(w.camp.rx, w.camp.ry) + 0.4 * CELL, tag: 'camp' });
      // Wache auf einer Felskuppe am Lagerrand oder ein Bach hinter dem Lager
      const away = w.R() * 6.283;
      w.campAway = away;
      if (w.R() < 0.7 * w.bio.hills) {
        const d = Math.max(w.camp.rx, w.camp.ry) + w.rnd(3.3, 3.9) * CELL;
        const kx = clamp(cx + Math.cos(away) * d, 2.5 * CELL, w.W - 2.5 * CELL);
        const ky = clamp(cy + Math.sin(away) * d, 2.5 * CELL, w.H - 2.5 * CELL);
        knoll(w, kx, ky, w.rnd(2, 2.6) * CELL, 1, 5);
        w.sentry = [kx, ky];
      }
      if (w.R() < 0.5) {
        const a2 = away + Math.PI * w.rnd(0.6, 1.4);
        const d = Math.max(w.camp.rx, w.camp.ry) + w.rnd(4, 6) * CELL;
        const p = [cx + Math.cos(a2) * d, cy + Math.sin(a2) * d];
        const t = a2 + HALF;
        const far = Math.max(w.W, w.H) * 1.2;
        const clip = (q) => [clamp(q[0], -100, w.W + 100), clamp(q[1], -100, w.H + 100)];
        w.brook = brook(w, [clip([p[0] - Math.cos(t) * far, p[1] - Math.sin(t) * far]), p, clip([p[0] + Math.cos(t) * far, p[1] + Math.sin(t) * far])], w.rnd(28, 38));
      }
    },
    ways(w) {
      const { cx, cy, rx, ry } = w.camp;
      // Straße am Lager vorbei (Fuhrwerke stehen auf der Straßenseite)
      const s1 = w.int(4);
      const s2 = (s1 + 2) % 4;
      const [a, b] = offsetEnds(w, s1, s2);
      const roadAng = Math.atan2(b[1] - a[1], b[0] - a[0]);
      let sg = Math.sign(Math.cos(roadAng + HALF) * Math.cos(w.campAway + Math.PI) + Math.sin(roadAng + HALF) * Math.sin(w.campAway + Math.PI)) || 1;
      const d = Math.max(rx, ry) + 1.7 * CELL;
      let via = [cx + Math.cos(roadAng + HALF) * sg * d, cy + Math.sin(roadAng + HALF) * sg * d];
      if (!w.inMap(via[0], via[1], 1.5 * CELL)) {
        sg = -sg;
        via = [cx + Math.cos(roadAng + HALF) * sg * d, cy + Math.sin(roadAng + HALF) * sg * d];
      }
      w.roadSide = Math.atan2(via[1] - cy, via[0] - cx);
      const cross = crossings(w);
      const C = wayCost(w, { cross, allow: [], reserveCost: 200, forest: 2.5 });
      const rd = layWay(w, [a, ...bends(w, a, via, 1.5), via, ...bends(w, via, b, 1.5), b], { r: w.rnd(42, 52), kind: 'road', cost: C });
      // Zufahrt vom Weg ins Lager
      const ent = [cx + Math.cos(w.roadSide) * (Math.max(rx, ry) - 0.6 * CELL), cy + Math.sin(w.roadSide) * (Math.max(rx, ry) - 0.6 * CELL)];
      if (rd) {
        const j = lineDist(rd.pts, ent[0], ent[1]);
        w.paths.push({ pts: [[j.x, j.y], ent], r: 30 });
        w.way = null;
      }
      // Trampelpfad zur Wache hinauf (Rampe an der Kuppe)
      if (w.sentry) {
        const [kx, ky] = w.sentry;
        const from = [cx + (kx - cx) * 0.45, cy + (ky - cy) * 0.45];
        w.paths.push({ pts: [from, [lerp(from[0], kx, 0.5), lerp(from[1], ky, 0.5) + 20], [kx, ky]], r: 22 });
        w.way = null;
      }
      // ein zweiter Pfad aus dem Lager in den Wald zu einer dritten Seite
      const s3 = [0, 1, 2, 3].filter((s) => s !== s1 && s !== s2)[w.int(2)];
      const e = edgePt(w, s3, w.rnd(0.25, 0.75), 80);
      layWay(w, [[cx, cy], e], { r: w.rnd(20, 26), cost: wayCost(w, { cross, allow: ['camp'], forest: 2.5 }) });
    },
    props(w) {
      campProps(w);
    },
  },

  swamp: {
    layout(w) {
      // fester Grund an einer Seite (Waldrand, oft eine Stufe höher), sonst Wasser, Schlamm und Bulten
      const dry = w.int(4);
      w.drySide = dry;
      const dryW = w.rnd(0.18, 0.26);
      const frac = (x, y) => [y / w.H, 1 - x / w.W, 1 - y / w.H, x / w.W][dry];
      const wet = (x, y) => w.noise(x / (2.1 * CELL) + 40, y / (2.1 * CELL)) * 0.6 + w.noise2(x / (0.95 * CELL), y / (0.95 * CELL) + 20) * 0.4 + smoothstep(dryW + 0.12, dryW - 0.05, frac(x, y)) * -0.8;
      // Schwellen so, dass ~45 % Wasser, ~25 % Schlamm, Rest Bulten
      const vals = [];
      const G = new Grid(w.W, w.H, 35, 0, -3 * CELL, -3 * CELL);
      G.forEach((x, y, p) => {
        G.a[p] = wet(x, y);
        if (w.inMap(x, y)) vals.push(G.a[p]);
      });
      vals.sort((a, b) => b - a);
      const tw = vals[Math.floor(vals.length * 0.3)];
      const tm = vals[Math.floor(vals.length * 0.5)];
      w.swampField = G;
      w.swampT = [tw, tm];
      // weiche Werte: Umrisse folgen dem Rauschen statt dem Raster
      const water = new Grid(w.W, w.H, 35, 0, -3 * CELL, -3 * CELL);
      for (let p = 0; p < G.a.length; p++) water.a[p] = 0.5 + (G.a[p] - tw) * 6;
      for (const s of maskStrokes(water, 36, 48)) w.water.push(s);
      const mud = new Grid(w.W, w.H, 35, 0, -3 * CELL, -3 * CELL);
      for (let p = 0; p < G.a.length; p++) mud.a[p] = 0.5 + (G.a[p] - tm - 0.02) * 6;
      groundFrom(w, mud, 'mud', { rEdge: 40, rFill: 55 });
      if (w.R() < 0.55) {
        // trockener Rand eine Stufe höher (Böschung)
        highFrom(w, (x, y) => frac(x, y) < dryW * 0.75 + (w.noise(x / 200, y / 200) - 0.5) * 0.08, 1);
      }
      w.forestBase = (x, y) => smoothstep(dryW + 0.1, dryW - 0.1, frac(x, y)) * 1.2 + (wet(x, y) < tm - 0.05 ? 0.45 : 0);
      w.forestShare = 0.3;
    },
    ways(w) {
      // Bohlenweg von Rand zu Rand über Wasser und Bulten; auf festem Grund ein Pfad
      const dry = w.drySide;
      const sA = (dry + 1) % 4;
      const sB = (dry + 3) % 4;
      const [a, b] = offsetEnds(w, sA, sB);
      const C = wayCost(w, { wade: 2.5, forest: 1.2, wiggle: 1.2 });
      const rt = layWay(w, [a, ...bends(w, a, b, 2), b], { r: 22, cost: C, keep: true });
      if (rt) boardwalk(w, rt);
      // Pfad vom festen Rand in den Sumpf, mündet in den Bohlenweg
      const e = edgePt(w, dry, w.rnd(0.3, 0.7), 80);
      if (rt) {
        const j = along(rt.pts, lineLen(rt.pts) * w.rnd(0.35, 0.65));
        const C2 = wayCost(w, { wade: 3, forest: 1.5 });
        const r2 = layWay(w, [e, [j.x, j.y]], { r: 20, cost: C2, keep: true });
        if (r2) boardwalk(w, r2);
      }
    },
    props(w) {
      // Senklöcher als Gefahr, Pfützen, tote Bäume, Irrlichter bei Nacht
      const G = w.swampField;
      const [tw, tm] = w.swampT;
      let holes = 0;
      for (let k = 0; k < 300 && holes < 2 + w.int(2); k++) {
        const x = w.rnd(2, w.cols - 2) * CELL;
        const y = w.rnd(2, w.rows - 2) * CELL;
        const v = G.sample(x, y);
        if (v < tm || v >= tw || w.wetD(x, y) < 40) continue;
        const t = w.any('sinkhole', 'pit');
        if (prop(w, t, x, y, Math.floor(w.R() * 360), w.rnd(0.85, 1.1), { block: 1 })) {
          holes++;
          w.notes.hazard = w.notes.hazard || [x, y];
        }
      }
      for (let k = 0; k < Math.round(w.cols * w.rows / 60); k++) {
        const x = w.rnd(1, w.cols - 1) * CELL;
        const y = w.rnd(1, w.rows - 1) * CELL;
        const v = G.sample(x, y);
        if (v >= tm - 0.04 && v < tw && w.wetD(x, y) > 30) decorAt(w, 'puddle', x, y, w.rnd(0.6, 1));
      }
      // tote Bäume am Wasser
      for (let k = 0; k < Math.round(w.cols * w.rows / 50); k++) {
        const x = w.rnd(1, w.cols - 1) * CELL;
        const y = w.rnd(1, w.rows - 1) * CELL;
        const d = w.wetD(x, y);
        if (d < 20 || d > 120) continue;
        tree(w, x, y, w.rnd(0.6, 0.95), { kind: w.R() < 0.6 ? 'deadTree' : 'tree' });
      }
      // versunkene Truhe oder Götzenbild auf einer Bulte (Ziel)
      const at = spot(w, 50, (x, y) => -w.forest.sample(x, y) + (w.wetD(x, y) < 140 ? 0.5 : 0));
      if (at) {
        prop(w, w.any('idol', 'statue'), at[0], at[1], Math.floor(w.R() * 40) - 20, 0.9, F.solid());
        w.notes.objective = [at[0], at[1]];
      }
      if (dusk(w) && w.has('wisps')) {
        for (let k = 0; k < 2 + w.int(3); k++) {
          const x = w.rnd(2, w.cols - 2) * CELL;
          const y = w.rnd(2, w.rows - 2) * CELL;
          if (w.wetD(x, y) < 0) w.put('wisps', x, y, { s: w.rnd(0.8, 1.2), rot: Math.floor(w.R() * 360), foot: [[x, y, 10]], fn: F.decor() });
        }
      }
    },
  },

  mountain_pass: {
    dims: { S: [[24, 16], [24, 17]], M: [[34, 21], [32, 22]], L: [[44, 30], [44, 32]] },
    layout(w) {
      // Felsmassiv auf einer Seite (Stufe 2, Gipfel Stufe 3), Passterrasse (Stufe 1), Absturz zur Talseite (Stufe 0)
      const up = w.R() < 0.5 ? 1 : -1; // 1: Massiv oben
      w.up = up;
      const H = w.H;
      const wt = wave(w.R, 3, 5);
      const wb = wave(w.R, 3, 4);
      const xc = w.W * w.rnd(0.35, 0.65); // Engstelle
      w.chokeX = xc;
      const narrow = (x) => 1 - 0.55 * Math.exp(-(((x - xc) / (3.5 * CELL)) ** 2));
      const band = (x) => Math.max(5, w.rows * 0.36) * CELL * narrow(x);
      const yt = (x) => H * 0.3 + wt(x / w.W) * 0.06 * H; // Fuß des Massivs (von der Massivseite gemessen)
      const yb = (x) => yt(x) + band(x) + wb(x / w.W) * 0.6 * CELL;
      const Y = (v) => (up > 0 ? v : H - v); // Massivseite oben oder unten
      w.passY = (x) => Y((yt(x) + yb(x)) / 2);
      w.passBand = band;
      const n = (x, y, k = 1) => (w.noise(x / 150, y / 150) - 0.5) * 0.9 * CELL * k;
      const soft = (x, y, lim) => ((up > 0 ? lim - y : y - (H - lim)) / CELL) * 0.5;
      highFrom(w, (x, y) => soft(x, y, yb(x) + n(x, y)), 1);
      highFrom(w, (x, y) => soft(x, y, yt(x) + n(x, y + 300, 1.3)), 2);
      // Gipfel und Felsbänder auf dem Massiv
      for (let k = 0; k < 2 + w.int(2); k++) {
        const x = w.rnd(0.1, 0.9) * w.W;
        const yy = yt(x) - w.rnd(2.6, 4) * CELL;
        if (yy > 1.5 * CELL || w.R() < 0.5) knoll(w, x, Y(Math.max(yy, -CELL)), w.rnd(1.4, 2.2) * CELL, 3, 4);
      }
      // Schlucht mit Bach quer über den Pass (Engstelle mit Brücke)
      if (w.R() < 0.45) {
        const gx = xc + w.rnd(-2, 2) * CELL;
        const line = [[gx + w.rnd(-1, 1) * CELL, Y(-100)], [gx, Y(yt(gx) + band(gx) * 0.5)], [gx + w.rnd(-1.5, 1.5) * CELL, Y(H + 100)]];
        for (const lv of [1, 2, 3]) w.high.push({ pts: line, r: 1.25 * CELL, lvl: lv, sub: true });
        w.gorge = river(w, line, 30, { amp: 0.02, lam: 0.5, vary: 0.15 });
        w.gorgeX = gx;
      }
      // Wald nur unten im Tal und vereinzelt oben
      w.forestBase = (x, y) => {
        const v = up > 0 ? y : H - y;
        return smoothstep(yb(x) + 2.5 * CELL, yb(x) + 5 * CELL, v) * 1.1 + (v < yt(x) - 3 * CELL ? 0.55 : 0);
      };
      w.forestShare = 0.18 * w.bio.forest;
      w.Y = Y;
      w.yt = yt;
      w.yb = yb;
    },
    ways(w) {
      const { Y, yt, yb } = w;
      const H = w.H;
      const mid = (x) => Y((yt(x) + yb(x)) / 2);
      const a = [-80, mid(0)];
      const b = [w.W + 80, mid(w.W)];
      const ramps = [];
      const cross = crossings(w);
      if (w.gorge) {
        // Brücke über die Schlucht: Weg endet an beiden Kanten (keine Rampe hinunter)
        const i = riverIndex(w.gorge, w.gorgeX, mid(w.gorgeX));
        const [gx, gy] = w.gorge.pts[i];
        const t = w.any('bridge');
        const [, bh] = w.size(t);
        const span = 3.3 * CELL;
        const s = clamp(span / bh, 0.8, 1.2);
        w.put(t, gx, gy, { s, rot: 90, foot: [[gx, gy, 10]], fn: F.walk() });
        const half = (bh * s) / 2;
        w.walkLinks.push([gx - half, gy, gx + half, gy, 40]);
        w.reserve.push({ x: gx, y: gy, r: 1.8 * CELL, tag: 'bridge' });
        const C = wayCost(w, { cross, climb: 400, forest: 1 });
        layWay(w, [a, ...bends(w, a, [gx - half + 20, gy], 1).filter((p) => p[0] < gx - 3 * CELL), [gx - half + 20, gy]], { r: w.rnd(44, 52), cost: C });
        layWay(w, [[gx + half - 20, gy], ...bends(w, [gx + half - 20, gy], b, 1).filter((p) => p[0] > gx + 3 * CELL), b], { r: w.rnd(44, 52), cost: C });
        w.notes.hazard = [gx, gy];
      } else {
        const C = wayCost(w, { cross, climb: 400, forest: 1 });
        const wp = [[w.W * 0.33, mid(w.W * 0.33)], [w.W * 0.66, mid(w.W * 0.66)]];
        layWay(w, [a, wp[0], wp[1], b], { r: w.rnd(44, 52), cost: C });
      }
      // Kehren hinab ins Tal: vom Pass über die Kante (Rampe), dann im Zickzack über Geröll zum Talrand
      const main = w.routes[0];
      if (main) {
        const xs = w.W * (w.R() < 0.5 ? w.rnd(0.18, 0.3) : w.rnd(0.7, 0.82));
        const top = [xs, mid(xs)];
        const edgeY = Y(yb(xs));
        const dir = w.up; // talwärts: +y wenn Massiv oben
        const legs = [];
        let x = xs;
        let y = edgeY + dir * 1.3 * CELL;
        let sg = w.R() < 0.5 ? 1 : -1;
        legs.push([x, y]);
        while (dir > 0 ? y < H - 1.2 * CELL : y > 1.2 * CELL) {
          x = clamp(x + sg * w.rnd(2.4, 3.4) * CELL, 1.5 * CELL, w.W - 1.5 * CELL);
          y += dir * w.rnd(1.3, 1.8) * CELL;
          legs.push([x, y]);
          sg = -sg;
        }
        const end = [x, dir > 0 ? H + 80 : -80];
        const pts = [top, [xs, edgeY - dir * 0.6 * CELL], ...legs, end];
        // Zickzack direkt legen (ohne Wegsuche), Kehren abgerundet
        w.paths.push({ pts: smoothZig(pts), r: 26 });
        w.routes.push({ pts: smoothZig(pts), r: 26, kind: 'path', ends: [top, end] });
        w.way = null;
        // Geröll unter dem Kehrenweg
        w.grounds.push({ g: 'gravel', r: 1.6 * CELL, pts: legs.slice(0, -1) });
        w.switchback = legs;
        ramps.push({ x: xs, y: edgeY, r: CELL });
      }
      // Ziegenpfad hinauf auf ein Felsband (Stufe 2) – Ausguck für Bogenschützen
      const gx = w.W * w.rnd(0.4, 0.6);
      if (!w.gorge || Math.abs(gx - w.gorgeX) > 4 * CELL) {
        const from = [gx, mid(gx)];
        const to = [gx + w.rnd(-1.5, 1.5) * CELL, Y(yt(gx) - 2 * CELL)];
        w.paths.push({ pts: [from, [lerp(from[0], to[0], 0.5) + 30, lerp(from[1], to[1], 0.5)], to], r: 20 });
        w.way = null;
        w.ledge = to;
      }
    },
    props(w) {
      const { Y, yt, yb } = w;
      // Geröllhalden am Fuß der Felswände (unterhalb des Massivs auf der Passterrasse und unter der Absturzkante)
      for (let k = 0; k < Math.round(w.cols / 3.5); k++) {
        const x = w.rnd(0.05, 0.95) * w.W;
        const below = w.R() < 0.4;
        const y = below ? Y(yb(x) + w.rnd(1.4, 2.4) * CELL) : Y(yt(x) + w.rnd(1.5, 2.1) * CELL);
        if (w.wayD(x, y) < 50) continue;
        if (below) w.grounds.push({ g: 'gravel', r: w.rnd(0.9, 1.4) * CELL, pts: [[x - 40, y], [x + 40, y + w.rnd(-20, 20)]] });
        if (w.has('scree')) prop(w, 'scree', x, y, Math.floor(w.R() * 360), w.rnd(0.65, 1), F.diff(), { k: 0.5, cliff: false });
        for (let i = 0; i < 4; i++) rockAt(w, x + w.rnd(-90, 90), y + w.rnd(-70, 70), w.rnd(0.35, 0.6));
        decorAt(w, 'pebbles', x + w.rnd(-80, 80), y + w.rnd(-60, 60), w.rnd(0.8, 1.2));
      }
      // Findlinge als Deckung auf der Terrasse
      for (let k = 0; k < Math.round(w.cols / 5); k++) {
        const x = w.rnd(0.08, 0.92) * w.W;
        const y = w.passY(x) + w.rnd(-1, 1) * w.passBand(x) * 0.35;
        rockCluster(w, x, y, w.rnd(0.8, 1.1));
      }
      // Felsblöcke und Kiesel auf dem Massiv (oben ist es steinig)
      for (let k = 0; k < Math.round(w.cols / 3); k++) {
        const x = w.rnd(0.04, 0.96) * w.W;
        const y = Y(yt(x) - w.rnd(1.2, 5) * CELL);
        if (!w.inMap(x, y, 30)) continue;
        if (w.R() < 0.5) rockCluster(w, x, y, w.rnd(0.6, 0.95));
        else for (let i = 0; i < 3; i++) rockAt(w, x + w.rnd(-80, 80), y + w.rnd(-80, 80), w.rnd(0.3, 0.55));
        decorAt(w, 'pebbles', x + w.rnd(-60, 60), y + w.rnd(-60, 60), w.rnd(0.8, 1.2));
      }
      // Steinmann am höchsten Punkt des Wegs, Wegschrein manchmal
      const cx = w.chokeX + w.rnd(-3, 3) * CELL;
      propNear(w, w.any('cairn', 'rubble'), cx, w.passY(cx) + w.rnd(-1, 1) * CELL, Math.floor(w.R() * 360), 1, F.solid(), 1.5 * CELL, 20);
      if (w.ledge) {
        rockCluster(w, w.ledge[0] + w.rnd(-60, 60), w.ledge[1] + w.rnd(-60, 60), 0.8);
        if (dusk(w)) propNear(w, 'torch', w.ledge[0], w.ledge[1], 0, 1, F.solid(), 60, 10);
      }
      // Schnee auf den Gipfeln (Schneeland überall heller)
      if (w.biome !== 'desert') {
        for (let k = 0; k < 3 + w.int(3); k++) {
          const x = w.rnd(0.05, 0.95) * w.W;
          const y = Y(yt(x) - w.rnd(1.5, 4) * CELL);
          if (w.level(x, y) >= 2) patchAt(w, 'snow', x, y, w.rnd(1.2, 2) * CELL);
        }
      }
      w.notes.focal = w.notes.focal || [w.chokeX, w.passY(w.chokeX)];
    },
  },
};

/** Bodenfleck bestimmter Art. */
function patchAt(w, g, x, y, r) {
  patch(w, g, x, y, r, 3);
}

/** Zickzackweg: Kehren rund, Strecken gerade. */
function smoothZig(pts) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1];
    const [x, y] = pts[i];
    const [nx, ny] = pts[i + 1];
    out.push([lerp(px, x, 0.75), lerp(py, y, 0.75)], [x, y], [lerp(x, nx, 0.25), lerp(y, ny, 0.25)]);
  }
  out.push(pts[pts.length - 1]);
  const sm = [];
  for (let i = 0; i < out.length; i++) sm.push(out[i]);
  return sm;
}

/** Erlaubte Wasserquerungen der Wege (Bäche: überall flach genug; Flüsse nur an Furt und Brücke). */
function crossings(w) {
  const out = [];
  for (const rv of w.rivers || []) {
    if (rv.rBase > 50) continue;
    rv.pts.forEach(([x, y], i) => {
      if (i % 3 === 0) out.push({ x, y, r: rv.r[i] + 30 });
    });
  }
  return out;
}

/**
 * Bohlenweg längs einer Route: über Wasser Bohlenstücke (einige fehlen oder hängen schief), auf festem Grund ein
 * Trampelpfad. Die Route wird nicht als Pfad gezeichnet, wo Bohlen liegen.
 */
function boardwalk(w, rt) {
  const pts = rt.pts;
  const t = w.any('boardwalk', 'bridge');
  const [, bh] = w.size(t);
  const seg = bh * (t === 'boardwalk' ? 1 : 0.5);
  const L = lineLen(pts);
  let land = [];
  const flush = () => {
    if (land.length > 1) w.paths.push({ pts: land, r: rt.r });
    land = [];
  };
  let lastWet = false;
  for (let s = 0; s < L; s += 18) {
    const p = along(pts, s);
    const wet = w.wetD(p.x, p.y) < 18;
    if (!wet) {
      if (lastWet) land = [];
      land.push([p.x, p.y]);
    } else if (!lastWet) flush();
    lastWet = wet;
  }
  flush();
  // Bohlen: Stücke entlang der nassen Abschnitte
  for (let s = 0; s < L; ) {
    const p = along(pts, s);
    const q = along(pts, Math.min(L, s + seg));
    const mx = (p.x + q.x) / 2;
    const my = (p.y + q.y) / 2;
    const wetHere = [p, q, { x: mx, y: my }].some((u) => w.wetD(u.x, u.y) < 10);
    if (wetHere && w.inMap(mx, my, -40)) {
      const a = Math.atan2(q.y - p.y, q.x - p.x);
      const broken = w.R() < 0.12;
      if (!broken || s === 0) w.put(t, mx, my, { s: t === 'boardwalk' ? 1 : 0.5, rot: deg(a) - 90 + w.rnd(-4, 4), v: w.int(1000), foot: [[mx, my, 10]], fn: F.walk() });
      w.walkLinks.push([p.x, p.y, q.x, q.y, 30]);
      s += seg * 0.97;
    } else s += 18;
  }
  w.routes.push(rt);
  w.way = null;
}

// --- Lager -------------------------------------------------------------------------------------------------------------
/**
 * Lager (2MT Roadside/Forest Camp): Feuerstelle in der Mitte, 2–5 Zelte im Bogen 2–4 Felder entfernt mit dem
 * Eingang zum Feuer, Sitzstämme, Schlafrollen, Vorräte neben den Zelten, Kochstelle, Wagen auf der Straßenseite,
 * Pferde am Seil am Rand, Wache auf der Anhöhe, Brennholz.
 */
function campProps(w) {
  const { cx, cy, rx, ry } = w.camp;
  const allow = ['camp'];
  const R = Math.max(rx, ry);
  // zertrampelter Boden: Ellipse um Feuer und Zeltring, ein Ausläufer zur Straße
  w.dirt.push({ r: Math.min(rx, ry) * 0.82, pts: [[cx - (rx - ry) * 0.6, cy], [cx + (rx - ry) * 0.6, cy]] });
  w.dirt.push({ r: Math.min(rx, ry) * 0.5, pts: [[cx + Math.cos(w.roadSide) * R * 0.5, cy + Math.sin(w.roadSide) * R * 0.5]] });
  // Feuer
  const fireT = dusk(w) ? 'campfire' : w.R() < 0.5 ? 'cookfire' : w.any('firePit', 'campfire');
  w.put(fireT, cx, cy, { s: 1.15, rot: Math.floor(w.R() * 360), foot: [[cx, cy, 40]], fn: { block: 30, cover: false } });
  w.notes.hazard = w.notes.hazard || [cx, cy];
  // Sitzstämme und Stümpfe ums Feuer
  const nSeat = 3 + w.int(2);
  const seatA = w.R() * 6.283;
  for (let i = 0; i < nSeat; i++) {
    const a = seatA + (i / nSeat) * 6.283 + w.rnd(-0.25, 0.25);
    const d = w.rnd(1.3, 1.55) * CELL;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    if (w.R() < 0.7) prop(w, 'fallenLog', x, y, deg(a + HALF) + w.rnd(-10, 10), w.rnd(0.45, 0.55), F.log(), { allow, k: 0.7, way: false });
    else stumpAt(w, x, y, w.rnd(0.7, 0.9));
  }
  // Zeltring um das Feuer, offen zur Straße; Eingang (unten im Bild) zum Feuer
  const n = { S: 3, M: 4, L: 5 }[w.p.size] + (w.R() < 0.4 ? 1 : 0);
  const gap = 1.1; // Lücke zur Straße (Bogenmaß)
  const span = 6.283 - gap;
  const a0 = w.roadSide + gap / 2;
  const tents = [];
  const kinds = ['tent', 'tent', w.any('tentRound', 'tent'), w.any('leanTo', 'tent')];
  for (let i = 0; i < n; i++) {
    const t = i === 0 ? 'tent' : kinds[w.int(kinds.length)];
    const [tw, th] = w.size(t);
    const half = Math.max(tw, th) / 2;
    let done = null;
    for (const da of [0, 0.18, -0.18, 0.36, -0.36]) {
      const a = a0 + (span * (i + 0.5)) / n + da + w.rnd(-0.08, 0.08);
      for (const extra of [0, 30, 60, -20]) {
        const d = R * 0.6 + half * 0.55 + extra;
        const x = cx + Math.cos(a) * d * (rx / R);
        const y = cy + Math.sin(a) * d * (ry / R);
        const it = prop(w, t, x, y, deg(a + Math.PI) - 90, w.rnd(0.95, 1.05), F.solid(), { allow, k: 0.82, way: false, tight: 0.72 });
        if (it) {
          done = { x, y, a, t, it, half };
          break;
        }
      }
      if (done) break;
    }
    if (done) tents.push(done);
  }
  // Schlafrolle vor dem Zelteingang (Fußende zum Feuer), Vorräte zwischen den Zelten
  tents.forEach((tn, i) => {
    const d = Math.hypot(tn.x - cx, tn.y - cy) - tn.half - 0.62 * CELL;
    const ba = tn.a + w.rnd(-0.18, 0.18);
    if (d > 1.75 * CELL && w.R() < 0.75) prop(w, 'bedroll', cx + Math.cos(ba) * d, cy + Math.sin(ba) * d, deg(ba) + 90 + w.rnd(-12, 12), 1, F.decor(), { allow, k: 0.55, way: false });
    const nx = tents[(i + 1) % tents.length];
    if (nx !== tn && (i < tents.length - 1 || tents.length > 2) && w.R() < 0.8) {
      const am = Math.atan2(Math.sin(tn.a) + Math.sin(nx.a), Math.cos(tn.a) + Math.cos(nx.a));
      const dm = (Math.hypot(tn.x - cx, tn.y - cy) + Math.hypot(nx.x - cx, nx.y - cy)) / 2;
      goods(w, cx + Math.cos(am) * dm, cy + Math.sin(am) * dm, 2 + w.int(3), 45, allow);
    }
  });
  // Truhe vor dem ersten Zelt (Ziel)
  if (tents[0]) {
    const t0 = tents[0];
    const d = Math.hypot(t0.x - cx, t0.y - cy) - t0.half * 0.55;
    propNear(w, 'chest', cx + Math.cos(t0.a + 0.4) * d, cy + Math.sin(t0.a + 0.4) * d, deg(t0.a) - 90, 1, F.solid(), 30, 8, { allow, way: false });
    w.notes.objective = [t0.x, t0.y];
  }
  // Brennholz neben dem Feuer, Kochstelle, Waffenständer neben einem Zelt (quer zum Ring)
  const fa = w.R() * 6.283;
  propNear(w, 'logs', cx + Math.cos(fa) * 1.25 * CELL, cy + Math.sin(fa) * 1.25 * CELL, deg(fa + HALF), 0.85, F.solid(), 30, 10, { allow, way: false, k: 0.8 });
  if (fireT === 'campfire' && w.R() < 0.65) propNear(w, 'cookfire', cx + Math.cos(fa + 2.4) * 2.1 * CELL, cy + Math.sin(fa + 2.4) * 2.1 * CELL, 0, 0.9, { block: 1 }, 30, 10, { allow, way: false });
  const rack = tents[1] || tents[0];
  if (rack && w.R() < 0.75) {
    const a = rack.a + (w.R() < 0.5 ? 1 : -1) * 0.42;
    const d = Math.hypot(rack.x - cx, rack.y - cy);
    propNear(w, 'weaponRack', cx + Math.cos(a) * d, cy + Math.sin(a) * d, deg(a) + 90, 0.9, F.solid(), 25, 8, { allow, way: false });
  }
  // Eingang zur Straße: Banner, bei Dunkelheit Feuerschalen beiderseits
  const ea = w.roadSide;
  const ex = cx + Math.cos(ea) * R * 0.92;
  const ey = cy + Math.sin(ea) * R * 0.92;
  if (w.R() < 0.55) propNear(w, 'banner', ex + Math.cos(ea + HALF) * 1.2 * CELL, ey + Math.sin(ea + HALF) * 1.2 * CELL, deg(ea), 1, F.decor(), 30, 8, { allow, way: false });
  if (dusk(w)) {
    for (const sg of night(w) ? [-1, 1] : [1]) propNear(w, 'torch', ex + Math.cos(ea + HALF) * sg * 1.6 * CELL, ey + Math.sin(ea + HALF) * sg * 1.6 * CELL, 0, 0.9, F.solid(), 30, 10, { allow, way: false });
    propNear(w, 'lantern', cx + Math.cos(fa + 1.2) * 2 * CELL, cy + Math.sin(fa + 1.2) * 2 * CELL, 0, 1, F.decor(), 30, 10, { allow, way: false });
  }
  // Holzstoß am Rand
  if (w.has('logPile') && w.R() < 0.7) {
    const a = w.roadSide + Math.PI + w.rnd(-1.4, 1.4);
    propNear(w, 'logPile', cx + Math.cos(a) * (R + 0.9 * CELL), cy + Math.sin(a) * (R + 0.9 * CELL), deg(a) + 90, 1, F.solid(), 70, 12);
  }
  // Wagen am Straßenrand, Pferde am Seil am Rand
  const rd = w.routes[0];
  if (rd) {
    const j = lineDist(rd.pts, cx, cy);
    const ux = Math.cos(w.roadSide);
    const uy = Math.sin(w.roadSide);
    const off = R * 0.95;
    const t = w.R() < 0.6 ? 'wagon' : 'cart';
    const sg = w.R() < 0.5 ? 1 : -1;
    propNear(w, t, cx + ux * off + Math.cos(j.a) * CELL * sg * w.rnd(1.6, 2.4), cy + uy * off + Math.sin(j.a) * CELL * sg * w.rnd(1.6, 2.4), deg(j.a) - 90 + w.rnd(-15, 15), 1, F.solid(), 60, 16, { allow, way: false, tight: 0.7 });
    if (w.has('picketLine') && w.has('horse')) {
      for (let k = 0; k < 10; k++) {
        const pa = w.roadSide + (k % 2 ? 1 : -1) * (1.2 + k * 0.12);
        const pd = R + 0.9 * CELL;
        const px = cx + Math.cos(pa) * pd;
        const py = cy + Math.sin(pa) * pd;
        const ra = pa + HALF;
        if (!w.ok(px, py, 1.1 * CELL, { k: 1, allow }) || !w.ok(px + Math.cos(pa) * CELL, py + Math.sin(pa) * CELL, 1.1 * CELL, { k: 1, allow })) continue;
        w.reserve.push({ x: px + Math.cos(pa) * 0.6 * CELL, y: py + Math.sin(pa) * 0.6 * CELL, r: 1.9 * CELL, tag: 'horses' });
        w.put('picketLine', px, py, { rot: deg(ra), foot: [[px, py, 12]], fn: F.decor() });
        const nh = 2 + w.int(2);
        for (let i = 0; i < nh; i++) {
          const u = (i - (nh - 1) / 2) * 0.95 * CELL;
          const hx = px + Math.cos(ra) * u + Math.cos(pa) * 0.95 * CELL;
          const hy = py + Math.sin(ra) * u + Math.sin(pa) * 0.95 * CELL;
          // Kopf zum Seil
          w.put('horse', hx, hy, { s: w.rnd(0.95, 1.05), rot: deg(pa) - 90 + w.rnd(-12, 12), v: w.int(1000), fn: { block: 1, cover: true }, tight: 0.7 });
        }
        propNear(w, 'trough', px + Math.cos(pa) * 2.1 * CELL, py + Math.sin(pa) * 2.1 * CELL, deg(ra), 0.8, F.solid(), 40, 8);
        break;
      }
    }
  }
  // Wache auf der Anhöhe
  if (w.sentry) {
    const [kx, ky] = w.sentry;
    if (w.has('lookout')) prop(w, 'lookout', kx, ky, Math.floor(w.R() * 360), 0.85, F.solid(), { check: false });
    w.reserve.push({ x: kx, y: ky, r: 1.3 * CELL, tag: 'sentry' });
    if (dusk(w)) propNear(w, 'torch', kx + 60, ky + 60, 0, 0.9, F.solid(), 50, 10, { cliff: false });
    rockCluster(w, kx + w.rnd(-80, 80), ky + w.rnd(-80, 80), 0.75);
  }
}

export { thirds, spot, prop, propNear, goods, dusk, night, crossings, waterfallSite };
