// Kartenbauer: Generator „Höhle“ – natürliche Höhlen als Kampfkarte (5-ft-Felder, 70 px). Regeln aus der Recherche
// (Spielbarkeit + Höhlenkunde, siehe docs/mapbuilder-generators.md):
// - Kammern 6–14 Felder (große Halle bis 30), Gänge mit Breitenhierarchie: Engstelle 1 Feld, Gang 2–3, Hauptgang 4–6;
//   Breite schwankt ±25 % und die Gänge mäandern. Kammern liegen an Kreuzungen und Versturzstellen.
// - Rundwege vor allem um große Felsinseln; wenige echte Sackgassen, jede mit Belohnung; Eingänge am Kartenrand.
// - Die Höhle füllt das Rechteck nie: 30–50 % Boden, viel Fels dazwischen.
// - Große Kammern sind in Terrassen gestuft (Höhenlinien, Rampen); Wasser folgt dem tiefsten Weg (Bach mit Furten),
//   Tümpel in Senken, ein See höchstens ein Viertel des Bodens.
// - Deckung 10–20 % (Tropfsteingruppen, Säulen, Versturzblöcke am Kammerrand), Lichtquellen in großen Kammern.
// Aufbau: cave-layout.js (Grundriss), cave-relief.js (Inseln, Terrassen, Wasser), cave-dress.js (Ausstattung);
// das Unterreich (riesige Halle mit Abgrund, Stufen und Felsensiedlung) baut cave-underdark.js für sich.
import { newScene, rng } from '../mb-geom.js';
import { layout, floorStrokes, SQ } from './cave-layout.js';
import { Grid, paint, regions, distField } from './cave-util.js';
import { carve, walkCheck } from './cave-relief.js';
import { dress } from './cave-dress.js';
import { buildUnderdark } from './cave-underdark.js';

/** Grenzen des Bodenanteils je Muster. */
const FRACTION = { maze: [0.26, 0.52], great_cavern: [0.28, 0.56], lava_tube: [0.22, 0.52], breakdown: [0.22, 0.52], default: [0.26, 0.54] };

/**
 * Zahl der Versuche je Karte – fest, ohne Zeitgrenze: derselbe Startwert ergibt auf jedem Gerät dieselbe Karte (eine
 * Zeitgrenze hinge von der Rechengeschwindigkeit ab). Gültige Versuche kommen fast immer im ersten bis dritten.
 */
const ATTEMPTS = { underdark: 5, default: 6 };

export function generate(params, o) {
  const p = { pattern: 'branchwork', size: 'M', water: 'pools', inhabitants: 'beasts', set_pieces: [], ...params };
  let best = null;
  for (let k = 0, n = ATTEMPTS[p.pattern] || ATTEMPTS.default; k < n; k++) {
    const seed = ((o.seed | 0) * 7919 + k * 104729 + 17) >>> 0;
    const res = build(p, o, seed);
    if (res.ok) return finish(res, o);
    if (!best || res.score > best.score) best = res;
  }
  return finish(best, o);
}

/** Ergebnis in eine Szene mit frischen Kennungen übertragen. */
function finish(res, o) {
  const scene = res.scene;
  for (const ob of scene.objects) {
    ob.id = o.uid ? o.uid() : ob.id;
    // Drehung immer 0–359
    ob.rot = ((Math.round(ob.rot || 0) % 360) + 360) % 360;
  }
  for (const k of ['rooms', 'walls', 'openings', 'labels']) for (const x of scene[k] || []) x.id = o.uid ? o.uid() : x.id;
  return { scene, rooms: [] };
}

/** Ein Versuch mit festem Startwert: { ok, score, scene, info }. */
export function build(params, o, seed) {
  // Unterreich: eigener Aufbau (riesige Halle mit Abgrund, Stufen und Felsensiedlung)
  if (params.pattern === 'underdark') return buildUnderdark(params, o, seed);
  const P = rng(seed);
  const plan = layout(params, P, seed);
  const { W, H } = plan;
  const floor = floorStrokes(plan);
  const grid = paint(new Grid(W, H, SQ / 4), floor);
  const relief = carve(plan, grid, P, params, seed);
  const dec = dress(plan, relief, P, params, o);
  const strokes = [...floor, ...dec.cave, ...relief.subs];
  const g2 = paint(new Grid(W, H, SQ / 4), strokes);
  for (const rm of dec.rooms) paint(g2, [{ r: SQ * 0.25, pts: [[rm.x + SQ * 0.25, rm.y + SQ * 0.25], [rm.x + rm.w - SQ * 0.25, rm.y + SQ * 0.25], [rm.x + rm.w - SQ * 0.25, rm.y + rm.h - SQ * 0.25], [rm.x + SQ * 0.25, rm.y + rm.h - SQ * 0.25], [rm.x + SQ * 0.25, rm.y + SQ * 0.25]] }, ...rectFill(rm)]);
  const info = checkFloor(plan, g2);
  const scene = newScene(plan.cols, plan.rows, 'cave');
  scene.seed = seed % 1000000;
  scene.cave = strokes.map((s) => ({ k: 'brush', r: s.r, pts: s.pts, ...(s.sub ? { sub: true } : {}) }));
  scene.water = relief.water || [];
  scene.high = relief.high || [];
  scene.paths = relief.paths || [];
  scene.grounds = dec.grounds || [];
  scene.objects = dec.objects;
  scene.rooms = dec.rooms;
  scene.openings = dec.openings;
  // Begehbarkeit samt Gegenständen: ein mittelgroßes Wesen (1 Feld) kommt überall hin
  const objOk = objectsOk(plan, relief, dec, o);
  // Felsrand ohne Höhle abschneiden (nicht an Seiten mit Eingang, Röhre oder Meer): die Höhle füllt die Karte
  // besser, behält aber ringsum mindestens zwei Felder Fels
  info.fraction = crop(scene, plan, g2);
  const [f0, f1] = FRACTION[plan.pattern] || FRACTION.default;
  const walkOk = relief.okWalk ? relief.okWalk.ok : true;
  const ok = info.connected && info.fraction >= f0 && info.fraction <= f1 && info.edgeOk && walkOk && objOk;
  const score = (info.connected ? 2 : 0) + (info.edgeOk ? 1 : 0) - Math.abs(info.fraction - (f0 + f1) / 2) * 4 + (walkOk ? 2 : 0) + (objOk ? 1 : 0);
  return { ok, score, scene, info: { ...info, walkOk, objOk }, plan };
}

/** Karte auf die Höhle zuschneiden; liefert den neuen Bodenanteil. */
function crop(scene, plan, grid) {
  const { nx, ny, a, g } = grid;
  let i0 = nx;
  let j0 = ny;
  let i1 = -1;
  let j1 = -1;
  for (let p = 0; p < a.length; p++) {
    if (!a[p]) continue;
    const i = p % nx;
    const j = (p - i) / nx;
    i0 = Math.min(i0, i);
    j0 = Math.min(j0, j);
    i1 = Math.max(i1, i);
    j1 = Math.max(j1, j);
  }
  if (i1 < 0) return 0;
  const k = SQ / g;
  const open = { n: false, s: false, w: false, e: false };
  for (const e of plan.entrances) open[e.side] = true;
  if (plan.sea) open[plan.sea.dx > 0 ? 'e' : plan.sea.dx < 0 ? 'w' : plan.sea.dy > 0 ? 's' : 'n'] = true;
  const c0 = open.w ? 0 : Math.max(0, Math.floor(i0 / k) - 2);
  const r0 = open.n ? 0 : Math.max(0, Math.floor(j0 / k) - 2);
  const c1 = open.e ? plan.cols : Math.min(plan.cols, Math.ceil((i1 + 1) / k) + 2);
  const r1 = open.s ? plan.rows : Math.min(plan.rows, Math.ceil((j1 + 1) / k) + 2);
  const dx = -c0 * SQ;
  const dy = -r0 * SQ;
  if (c0 || r0 || c1 < plan.cols || r1 < plan.rows) {
    scene.cols = c1 - c0;
    scene.rows = r1 - r0;
    const mv = (list) => {
      for (const s of list) s.pts = s.pts.map(([x, y]) => [x + dx, y + dy]);
    };
    mv(scene.cave);
    mv(scene.water);
    mv(scene.high);
    mv(scene.paths);
    mv(scene.grounds);
    for (const ob of scene.objects) (ob.x += dx), (ob.y += dy);
    for (const r of scene.rooms) (r.x += dx), (r.y += dy);
    for (const op of scene.openings) (op.x += dx), (op.y += dy);
  }
  let n = 0;
  for (let p = 0; p < a.length; p++) n += a[p] ? 1 : 0;
  return n / (scene.cols * scene.rows * k * k);
}

/** Rechteck eines Raums als Zeilenstriche (für die Prüfmaske). */
function rectFill(rm) {
  const out = [];
  for (let y = rm.y + SQ * 0.25; y < rm.y + rm.h; y += SQ * 0.4) out.push({ r: SQ * 0.25, pts: [[rm.x + SQ * 0.25, y], [rm.x + rm.w - SQ * 0.25, y]] });
  return out;
}

/**
 * Gegenstände versperren keinen Weg: Auf dem begehbaren Boden ohne Gegenstände (um ein halbes Feld geschrumpft: ein
 * mittelgroßes Wesen passt durch) hängen alle Gangmitten zusammen, und abgeschnitten bleiben höchstens kleine Nischen
 * (unter 3 Feldern). Sonst werden Gegenstände an der größten abgeschnittenen Stelle entfernt.
 */
function objectsOk(plan, rel, dec, o) {
  const { F, lvl, rampMask } = rel;
  const walk = new Grid(F.W, F.H, F.g);
  for (let p = 0; p < walk.a.length; p++) walk.a[p] = F.a[p] && !rel.deep.a[p] ? 1 : 0;
  const foot = (ob) => {
    const s = o.size ? o.size(ob.t) : [60, 60];
    const w = ob.t === 'tree' ? 120 : ob.t === 'bush' || ob.t === 'rock' ? 90 : s[0];
    const h = ob.t === 'tree' ? 120 : ob.t === 'bush' || ob.t === 'rock' ? 90 : s[1];
    return { r: Math.min(w, h) * (ob.s || 1) * 0.4, pts: [[ob.x, ob.y]], sub: true };
  };
  const base = walkCheck(F, erodeHalf(walk), lvl, rampMask);
  const test = () => {
    const wk = walk.clone();
    paint(wk, dec.objects.filter((ob) => !RUG.has(ob.t)).map(foot));
    const ew = erodeHalf(wk);
    const r = walkCheck(F, ew, lvl, rampMask);
    // Gangmitten, die vorher erreichbar waren, müssen es bleiben; übrige Lücken nur klein
    let lost = 0;
    for (let p = 0; p < ew.a.length; p++) if (dec.lanes.a[p] && base.seen?.[p] && ew.a[p] && !r.seen[p]) lost++;
    // abgeschnittene Stellen: jetzt begehbar, aber nicht erreicht (vorher erreichbar) – als Gebiete gezählt
    const cut = new Grid(F.W, F.H, F.g);
    for (let p = 0; p < ew.a.length; p++) cut.a[p] = ew.a[p] && !r.seen[p] && base.seen?.[p] ? 1 : 0;
    const { lab, sizes } = regions(cut);
    let worst = -1;
    for (let i = 0; i < sizes.length; i++) if (worst < 0 || sizes[i] > sizes[worst]) worst = i;
    return { ok: lost === 0 && (worst < 0 || sizes[worst] < 48), lab, worst, lost };
  };
  let t = test();
  for (let k = 0; k < 10 && !t.ok; k++) {
    // Gegenstände am Rand der größten abgeschnittenen Stelle (oder auf einer Gangmitte) entfernen
    const cands = [];
    for (const ob of dec.objects) {
      if (RUG.has(ob.t)) continue;
      const f = foot(ob);
      let touch = 0;
      for (let a = 0; a < 8; a++) {
        const q = F.idx(ob.x + Math.cos(a * 0.785) * (f.r + SQ * 0.6), ob.y + Math.sin(a * 0.785) * (f.r + SQ * 0.6));
        if (q >= 0 && t.worst >= 0 && t.lab[q] === t.worst) touch++;
        if (q >= 0 && t.lost && dec.lanes.a[q]) touch += 0.5;
      }
      if (touch) cands.push([ob, touch]);
    }
    if (!cands.length) break;
    // je Runde die drei Gegenstände, die die Stelle am stärksten umschließen
    for (const [ob] of cands.sort((p, q) => q[1] - p[1]).slice(0, 3)) dec.objects.splice(dec.objects.indexOf(ob), 1);
    t = test();
  }
  return t.ok;
}
/** Begehbar für ein Wesen von einem Feld: Zellen mit mindestens einem halben Feld Abstand zu Wand und Hindernis. */
function erodeHalf(grid) {
  const D = distField(grid);
  const out = new Grid(grid.W, grid.H, grid.g);
  for (let p = 0; p < D.length; p++) out.a[p] = D[p] * grid.g >= SQ * 0.42 ? 1 : 0;
  return out;
}
/** Flach liegende Gegenstände (versperren nichts). */
const RUG = new Set(['bones', 'magicCircle', 'puddle', 'crack', 'guano', 'glowFungus', 'flowstone', 'rimstone', 'caveRift', 'naturalBridge', 'sinkholeLight', 'caveNest', 'boneScatter', 'steppingStones', 'web', 'mossPatch', 'leafPile', 'seaweed', 'ropyLava', 'glyph', 'bedroll', 'candles', 'caveFall', 'ropeLadder', 'fern', 'pebbles']);

/** Boden prüfen: zusammenhängend, Anteil, berührt den Rand nur an Eingängen. */
export function checkFloor(plan, grid) {
  const { lab, sizes } = regions(grid);
  void lab;
  const total = sizes.reduce((s, n) => s + n, 0);
  const big = Math.max(0, ...sizes);
  const connected = total > 0 && big >= total - 6;
  const fraction = total / (grid.nx * grid.ny);
  // Randzellen mit Boden müssen in der Nähe eines Eingangs (oder der Röhre bzw. des Meers) liegen
  let edgeOk = true;
  const { nx, ny, a, g } = grid;
  for (let p = 0; p < a.length && edgeOk; p++) {
    if (!a[p]) continue;
    const i = p % nx;
    const j = (p - i) / nx;
    if (i > 1 && j > 1 && i < nx - 2 && j < ny - 2) continue;
    const x = (i + 0.5) * g;
    const y = (j + 0.5) * g;
    const near = plan.entrances.some((e) => Math.hypot(e.x - x, e.y - y) < SQ * 4.5) || plan.tube || plan.sea;
    if (!near) edgeOk = false;
  }
  return { connected, fraction, edgeOk, total, big };
}

