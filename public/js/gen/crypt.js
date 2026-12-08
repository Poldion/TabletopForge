// Kartengenerator „crypt“: Grabanlagen nach echten Vorbildern (Regelwerk der Recherche, Abschnitt 2B und 4.2).
//  - Hallenkrypta (mittelalterlich): eine Halle mit Säulenraster alle drei Felder, Treppen hinab zu beiden Seiten des
//    Chors, am Ende die Apsis mit dem Reliquiar; Seitenkapellen paarweise, Grabplatten im Boden.
//  - Grabachse (ägyptisch): absteigender Gang (Dromos) mit Stufen, Brunnenschacht quer zur Achse, Pfeilerhalle,
//    ein Knick, Vorkammer, Grabkammer am Ende mit dem Sarkophag nahe der Rückwand; Lagerkammern daneben. Mit
//    „Falsches Grab“ ist das offensichtliche Ende eine Falle, das echte Grab liegt hinter einer Geheimtür.
//  - Katakombe (römisch): Treppe in einen Hauptgang, Raster aus Galerien (2 Felder, stellenweise 1 Feld eng), an
//    allen Galeriewänden Grabnischen (Loculi), Grabkammern (Cubicula) an den Galerien, Lichtschächte an Kreuzungen,
//    ein älterer, natürlich gewundener Teil, Treppe zur nächsten Ebene.
//  - Rundgrab: Rotunde mit Zellen ringsum (je ein schmaler Durchgang), Vorhalle und Dromos auf der Achse.
//  - Mausoleum (etruskisch): Treppe → Vorraum → Halle → Kammern wie in einem Haus, Totenbetten an den Wänden.
//  - Beinhaus (Pariser Katakomben): unregelmäßige Steinbruchgänge, teils natürlich, Knochenwände an den Gängen,
//    Knochenpfeiler, Brunnen, eine Kapelle aus Schädeln.
// Status steigt mit der Tiefe: die wichtigsten Gräber am Ende der Wege. Sarkophage einer Kammer liegen gleich
// ausgerichtet. Verfall: Grabräubertunnel, aufgebrochene Sarkophage, eingestürzte Nischen, Höhlendurchbruch.
import { rng } from '../mb-geom.js';
import { sceneReachable, C, Plan, shape, attach, mirrorAttach, connect, route, blockEdge, planToScene, cropScene, Dresser, breach, weighted, shuffle, clamp, sceneOk, ownSize, vFor, vLen, rockClear, settleNatural, touching } from './dungeon-core.js';
import { mainRect, farSide, wallMid, focal, pillarRows, wallTorches, cornerFill, strew } from './dungeon-dress.js';

const CANVAS = { S: [34, 28], M: [46, 38], L: [60, 50] };
const ROOMS = { S: [4, 6], M: [7, 10], L: [11, 15] };
const SIZEIX = { S: 0, M: 1, L: 2 };
const even = (n) => Math.max(2, Math.round(n / 2) * 2);

export function generate(params = {}, o) {
  const p = {
    archetype: BUILD[params.archetype] ? params.archetype : 'catacomb',
    size: CANVAS[params.size] ? params.size : 'M',
    ruin: clamp(Number(params.ruin ?? 1) || 0, 0, 3),
    inhabitants: params.inhabitants || 'undead',
    set_pieces: Array.isArray(params.set_pieces) ? params.set_pieces.slice(0, 3) : [],
  };
  let best = null;
  for (let attempt = 0; attempt < 12; attempt++) {
    const R = rng((((o.seed >>> 0) * 37 + attempt * 7919 + 29) >>> 0) || 1);
    const res = build(p, o, R);
    if (!res) continue;
    if (res.ok) return withPlan({ scene: res.scene, rooms: [] }, res.plan);
    if (!best || res.score > best.score) best = res;
  }
  if (best) return withPlan({ scene: best.scene, rooms: [] }, best.plan);
  const plan = new Plan(16, 14, rng(1));
  plan.add('room', { rects: [{ x: 3, y: 3, w: 10, h: 8 }] }, { purpose: 'tomb' });
  return { scene: planToScene(plan, o), rooms: [] };
}

const SP_MARK = { well_shaft: 'shaft', bone_gallery: 'boneWall', flooded: 'floodWater', light_shaft: 'lightShaft', embalming: 'embalmingTable', false_tomb: 'sarcophagusRoyal' };

function build(p, o, R) {
  let [cols, rows] = CANVAS[p.size];
  const more = Math.min(p.set_pieces.length, 3);
  while (more && (cols + 4) * (rows + 4) <= 3600 && cols < CANVAS[p.size][0] + more * 4) (cols += 4), (rows += 4);
  const plan = new Plan(cols, rows, R);
  const si = SIZEIX[p.size];
  const ctx = { p, o, R, plan, dir: R.int(4), si, scale: [0.85, 1, 1.12][si], sp: new Set(p.set_pieces), floor: 'stone' };
  const core = BUILD[p.archetype](ctx);
  if (!core || !core.entry) return null;
  ctx.core = core;
  // weitere Kammern bis zur Zielzahl
  const target = ROOMS[p.size][0] + R.int(ROOMS[p.size][1] - ROOMS[p.size][0] + 1);
  extraRooms(ctx, target);
  if (ctx.sp.has('embalming') && !plan.regs.some((r) => r.purpose === 'embalm')) {
    const par = shuffle(R, plan.rooms().filter((r) => r !== core.goal));
    for (const q of par) if (room(ctx, q, 'embalm', shape(R, 'rect', 7, 6), { modes: [['pass', 2], ['corr', 1]], tries: 6 })) break;
  }
  if ((ctx.sp.has('false_tomb') || p.archetype === 'axial_tomb') && core.goal && !core.trueTomb) {
    // echtes Grab hinter einer Geheimtür an der Grabkammer (oder einem tiefen Raum)
    const hops = plan.hops(core.entry.id);
    const par = [core.goal, ...plan.rooms().filter((r) => r !== core.goal).sort((a, b) => hops[b.id] - hops[a.id])];
    for (const q of par.slice(0, 5)) {
      const t = room(ctx, q, 'truetomb', shape(R, 'rect', 6, 5), { mode: 'pass', type: 'secret', tries: 8 });
      if (t) {
        core.trueTomb = t;
        if (ctx.sp.has('false_tomb')) core.goal.falseTomb = true;
        break;
      }
    }
  }
  // Rundwege (Katakomben haben ihr Raster), ein Grabräubertunnel kommt später
  if (!['catacomb', 'ossuary'].includes(p.archetype)) addLoops(ctx, [0, 1, 1][si]);
  natural(ctx);
  const scene = planToScene(plan, o);
  const sizeOf = (t, v = 0) => ownSize(t, v) || o.size(t) || [60, 60];
  const d = new Dresser(plan, scene, o, R, sizeOf);
  Object.assign(ctx, { scene, d, sizeOf });
  if (ctx.sp.has('flooded')) markFlooded(ctx);
  for (const reg of plan.regs) {
    const f = DRESS[reg.purpose] || (reg.kind === 'room' ? DRESS.tomb : null);
    if (f) f(ctx, reg);
    inhabit(ctx, reg);
  }
  setPieces(ctx);
  ruinPass(ctx);
  waterAndLight(ctx);
  plan.crop = cropScene(scene, 2);
  const spOk = p.set_pieces.every((sp) => !SP_MARK[sp] || scene.objects.some((ob) => ob.t === SP_MARK[sp]));
  const ok = spOk && sceneOk(scene) && plan.components() === 1 && sceneReachable(scene) && plan.rooms().length >= ROOMS[p.size][0] - 1;
  return { ok, scene, plan, score: plan.rooms().length - (plan.components() - 1) * 50 + (spOk ? 20 : 0) };
}

// --- Grundriss-Bausteine --------------------------------------------------------------------------------------------

const axisSpec = (ctx, kind, across, along, side) => (ctx.dir % 2 === 0 ? shape(ctx.R, kind, across, along, side) : shape(ctx.R, kind, along, across, side));

function placeStart(ctx, spec, purpose, props = {}, inset = 2) {
  const { plan, R, dir } = ctx;
  for (let tries = 0; tries < 40; tries++) {
    const spread = tries / 40;
    const jx = Math.round((R.R() - 0.5) * plan.cols * (0.2 + spread * 0.5));
    const jy = Math.round((R.R() - 0.5) * plan.rows * (0.2 + spread * 0.5));
    let x;
    let y;
    if (dir === 0) (x = ((plan.cols - spec.w) >> 1) + jx), (y = plan.rows - inset - spec.h - R.int(2));
    else if (dir === 2) (x = ((plan.cols - spec.w) >> 1) + jx), (y = inset + R.int(2));
    else if (dir === 1) (x = inset + R.int(2)), (y = ((plan.rows - spec.h) >> 1) + jy);
    else (x = plan.cols - inset - spec.w - R.int(2)), (y = ((plan.rows - spec.h) >> 1) + jy);
    const sh = { rects: (spec.rects || []).map((r) => ({ ...r, x: r.x + x, y: r.y + y })), circle: spec.circle ? { ...spec.circle, cx: spec.circle.cx + x, cy: spec.circle.cy + y } : null };
    const cells = plan.cellsOf(sh);
    if (!cells || !plan.canPlace(cells)) continue;
    return plan.add('room', sh, { purpose, depth: 0, floor: ctx.floor, ...props });
  }
  return null;
}

/** Türart in einer Gruft: Bögen und schwere Steintüren, selten verschlossen. */
function doorType(ctx, where) {
  const { R } = ctx;
  if (where === 'end' && R.R() < 0.6) return 'open';
  const t = weighted(R, [['arch', 5], ['door', 4], ['locked', 1]]);
  return where === 'pass' && t === 'arch' ? 'open' : t;
}

/** Anbau mit Verbindung (wie im Dungeon): opts { mode, modes, dirs, center, wid, type, type2, len, jog, tries, pFilter } */
function room(ctx, parent, purpose, spec, opts = {}) {
  const { R, plan } = ctx;
  for (let tries = 0; tries < (opts.tries || 8); tries++) {
    let mode = opts.mode || weighted(R, opts.modes || [['pass', 4], ['abut', 2], ['corr', 3]]);
    if (mode === 'abut' && (spec.circle || parent.circle)) mode = 'pass';
    let type = opts.type || doorType(ctx, mode === 'abut' ? 'abut' : mode === 'pass' ? 'pass' : 'end');
    const wid = opts.wid || (mode === 'corr' ? 2 : type === 'gate' || type === 'wide' ? 2 : 1);
    if ((type === 'gate' || type === 'wide') && wid < 2) type = 'door';
    const res = attach(plan, parent, spec, {
      mode, wid, dirs: opts.dirs, center: opts.center, pFilter: opts.pFilter, depth: opts.depth,
      len: opts.len ?? (mode === 'corr' ? 2 + R.int(3 + ctx.si) : 1),
      jog: opts.jog ?? (mode === 'corr' && R.R() < 0.3 ? 2 + R.int(2) : 0),
      kind: opts.kind,
      props: { purpose, floor: ctx.floor },
    });
    if (!res) continue;
    res.reg.depth = (parent.depth ?? 0) + 1;
    res.reg.parent = parent.id;
    if (res.conn) (res.conn.depth = parent.depth ?? 0), (res.conn.purpose = opts.connPurpose || 'passage');
    let t1 = type;
    let t2 = opts.type2 || 'open';
    if (mode === 'corr') {
      if (t1 === 'arch' || t1 === 'wide') t1 = 'open';
      if (!opts.type2) t2 = doorType(ctx, 'end');
      if (t2 === 'arch' || t2 === 'wide') t2 = 'open';
    } else if (mode === 'pass' && R.R() < 0.5 && type !== 'secret') [t1, t2] = ['open', type];
    connect(plan, res, t1, t2);
    res.reg.inLink = plan.links[plan.links.length - 1];
    ctx.last = res;
    return res.reg;
  }
  return null;
}

/** Spiegelpaar quer zur Achse (Kapellen, Zellen, Lagerkammern). */
function pair(ctx, parent, purpose, spec, opts = {}) {
  const { plan, R, dir } = ctx;
  const side = opts.sides || (dir % 2 === 0 ? [1, 3] : [0, 2]);
  const a = room(ctx, parent, purpose, spec, { ...opts, dirs: [side[R.int(side.length)]] });
  if (!a) return [];
  const res = ctx.last;
  const vert = opts.vert ?? res.k % 2 === 1;
  const m = mirrorAttach(plan, res, vert ? parent.box.cx : parent.box.cy, vert);
  if (!m) return [a];
  Object.assign(m.reg, { purpose, depth: a.depth, parent: parent.id, floor: a.floor });
  if (m.conn) m.conn.purpose = res.conn.purpose;
  const ls = plan.links.slice(-(res.conn ? 2 : 1));
  connect(plan, m, ls[0].type, ls[1]?.type || 'open');
  m.reg.inLink = plan.links[plan.links.length - 1];
  a.twin = m.reg.id;
  m.reg.twin = a.id;
  return [a, m.reg];
}

/** Rundwege wie im Dungeon (wenige: Grüfte sind eher Bäume mit Abkürzungen). */
function addLoops(ctx, want) {
  const { plan, R } = ctx;
  let made = 0;
  const regs = plan.regs.filter((r) => r.kind === 'room');
  const cands = [];
  for (const a of regs) {
    const hops = plan.hops(a.id);
    for (const b of regs) {
      if (b.id <= a.id || hops[b.id] < 3) continue;
      const gx = Math.max(0, Math.max(a.box.x, b.box.x) - Math.min(a.box.x + a.box.w, b.box.x + b.box.w));
      const gy = Math.max(0, Math.max(a.box.y, b.box.y) - Math.min(a.box.y + a.box.h, b.box.y + b.box.h));
      if (gx + gy < 2 || gx + gy > 10) continue;
      cands.push([a, b, gx + gy - hops[b.id] + R.rnd(0, 3)]);
    }
  }
  cands.sort((x, y) => x[2] - y[2]);
  for (const [a, b] of cands.slice(0, 10)) {
    if (made >= want) break;
    const rt = route(plan, a, b, { maxLen: 22 });
    if (!rt) continue;
    const corr = plan.add('corr', { rects: rt.rects }, { floor: 'stone', loop: true, purpose: 'passage' });
    plan.link(a, corr, R.R() < 0.5 ? 'secret' : 'open', blockEdge(rt.first[0], rt.first[1], rt.startK));
    plan.link(corr, b, 'open', blockEdge(rt.last[0], rt.last[1], rt.endK));
    made++;
  }
}

/** Weitere Kammern an zufällige Räume und Galerien, bis die Zielzahl erreicht ist. */
function extraRooms(ctx, target) {
  const { plan, R, p, core } = ctx;
  const pool = {
    hall_crypt: [['chapel', 2], ['tomb', 3], ['ossuary', 1], ['store', 1]],
    axial_tomb: [['store', 3], ['tomb', 2], ['guard', 1]],
    catacomb: [['cubiculum', 5], ['chapel', 1], ['ossuary', 1]],
    radial_tomb: [['tomb', 3], ['store', 2], ['chapel', 1]],
    mausoleum: [['tomb', 3], ['store', 1], ['chapel', 1]],
    ossuary: [['bonechamber', 3], ['chapel', 1], ['well', 1]],
  }[p.archetype];
  let guard = 0;
  while (plan.rooms().length < target && guard++ < 60) {
    const purpose = weighted(R, pool);
    const parents = plan.regs.filter((r) => (r.kind === 'room' && r !== core.goal && r !== core.trueTomb) || (r.kind === 'corr' && r.cells.length >= 8));
    const parent = R.pick(parents);
    const [w, h] = purpose === 'cubiculum' ? [3 + R.int(3), 3 + R.int(3)] : purpose === 'store' ? [3 + R.int(2), 4 + R.int(2)] : [4 + R.int(3), 4 + R.int(3)];
    const kind = purpose === 'cubiculum' && R.R() < 0.25 ? 'circle' : R.R() < 0.2 ? 'chamfer' : 'rect';
    room(ctx, parent, purpose, shape(R, kind, w, h), { modes: parent.kind === 'corr' ? [['pass', 3], ['abut', 1]] : [['pass', 3], ['abut', 1], ['corr', 2]], tries: 3 });
  }
}

// --- Arten -----------------------------------------------------------------------------------------------------------

const BUILD = {
  hall_crypt(ctx) {
    const { R, dir, plan } = ctx;
    const s = ctx.scale;
    const across = even((10 + R.int(3)) * s);
    const along = Math.round((12 + R.int(4)) * s);
    const hall = placeStart(ctx, axisSpec(ctx, 'rect', across, along), 'hall', {}, 6);
    if (!hall) return null;
    // Treppen zu beiden Seiten des Chors (auf der Eingangsseite, an den Ecken)
    const back = (dir + 2) % 4;
    const vert = dir % 2 === 0;
    const near = (c) => {
      const u = vert ? c[0] : c[1];
      const lo = vert ? hall.box.x : hall.box.y;
      return u === lo + 1 || u === lo + 2;
    };
    const stairs = pair(ctx, hall, 'stairs', axisSpec(ctx, 'rect', 3, 4), { mode: 'pass', wid: 2, type: 'open', sides: [back], pFilter: near, vert: dir % 2 === 0 });
    if (!stairs.length) return null;
    stairs.forEach((r) => (r.depth = 0));
    const relic = room(ctx, hall, 'relic', axisSpec(ctx, 'apse', even(7 * s), 6, dir), { mode: 'abut', wid: 2, type: 'wide', dirs: [dir], center: true, tries: 6 }) || room(ctx, hall, 'relic', axisSpec(ctx, 'apse', 6, 5, dir), { mode: 'pass', wid: 2, type: 'wide', dirs: [dir], center: true, tries: 6 });
    if (!relic) hall.relicInside = true;
    pair(ctx, hall, 'chapel', axisSpec(ctx, 'rect', 4, 4), { mode: 'pass', type: 'arch' });
    if (ctx.si > 0) pair(ctx, hall, 'tomb', axisSpec(ctx, 'rect', 4, 5), { mode: 'pass', type: 'door' });
    return { entry: stairs[0], hub: hall, goal: relic || hall };
  },
  axial_tomb(ctx) {
    const { R, dir } = ctx;
    const s = ctx.scale;
    const dromos = placeStart(ctx, axisSpec(ctx, 'rect', 2, 6), 'dromos', {}, 2);
    if (!dromos) return null;
    const hall = room(ctx, dromos, 'pillared', axisSpec(ctx, 'rect', even(8 * s), even(8 * s)), { mode: 'corr', len: 5 + ctx.si * 2, jog: 0, dirs: [dir], center: true, type: 'door', type2: 'open', connPurpose: 'axis' });
    if (!hall) return null;
    // Knick: weiter quer zur Achse
    const turn = R.R() < 0.5 ? (dir + 1) % 4 : (dir + 3) % 4;
    const ante = room(ctx, hall, 'ante', shape(R, 'rect', 5, 5), { mode: 'corr', len: 3 + R.int(3), jog: 0, dirs: [turn, dir], center: true, type: 'door', connPurpose: 'axis' }) || room(ctx, hall, 'ante', shape(R, 'rect', 5, 5), { mode: 'pass', dirs: [dir], center: true });
    if (!ante) return null;
    const k2 = ctx.last.k;
    const burial = room(ctx, ante, 'burial', shape(R, 'rect', k2 % 2 ? 9 : 7, k2 % 2 ? 7 : 9), { mode: 'pass', wid: 2, type: 'locked', dirs: [k2], center: true, tries: 8 }) || room(ctx, ante, 'burial', shape(R, 'rect', 7, 7), { mode: 'pass', wid: 2, type: 'locked', tries: 8 });
    if (!burial) return null;
    pair(ctx, burial, 'store', shape(R, 'rect', 4, 3), { mode: 'pass', type: 'door', sides: k2 % 2 ? [0, 2] : [1, 3] });
    pair(ctx, hall, 'store', shape(R, 'rect', 3, 4), { mode: 'pass', type: 'door' });
    return { entry: dromos, hub: hall, goal: burial };
  },
  catacomb(ctx) {
    return grid(ctx, { S: 7, wide: [2, 2, 2, 1], keep: 0.72, nat: 0.25 });
  },
  ossuary(ctx) {
    return grid(ctx, { S: 8, wide: [2, 3, 2], keep: 0.6, nat: 0.55, ossuary: true });
  },
  radial_tomb(ctx) {
    const { R, dir, plan } = ctx;
    const s = ctx.scale;
    const dromos = placeStart(ctx, axisSpec(ctx, 'rect', 2, 5), 'dromos', {}, 2);
    if (!dromos) return null;
    const vest = room(ctx, dromos, 'ante', axisSpec(ctx, 'rect', 6, 4), { mode: 'abut', type: 'door', dirs: [dir], center: true });
    if (!vest) return null;
    const d = Math.round(11 * s) | 1;
    const rot = room(ctx, vest, 'rotunda', shape(R, 'circle', d, d), { mode: 'corr', wid: 2, len: 2, jog: 0, dirs: [dir], center: true, type: 'open', type2: 'gate', tries: 6 });
    if (!rot) return null;
    // Zellen ringsum: je Seite mittig und versetzt, durch schmale Gänge
    const c = rot.circle;
    for (let k = 0; k < 4; k++) {
      if (k === (dir + 2) % 4) continue;
      for (const off of shuffle(R, [0, -3, 3])) {
        const along = (cell) => (k % 2 ? cell[1] + 0.5 - c.cy : cell[0] + 0.5 - c.cx);
        room(ctx, rot, 'cell', k % 2 ? shape(R, 'rect', 3, 2) : shape(R, 'rect', 2, 3), {
          mode: 'corr', wid: 1, len: 1 + R.int(2) + (off ? 1 : 0), jog: 0, dirs: [k], type: R.R() < 0.6 ? 'door' : 'open', type2: 'open', tries: 2,
          pFilter: (cell) => Math.abs(along(cell) - off) < 0.6,
        });
      }
    }
    return { entry: dromos, hub: rot, goal: rot };
  },
  mausoleum(ctx) {
    const { R, dir } = ctx;
    const s = ctx.scale;
    const dromos = placeStart(ctx, axisSpec(ctx, 'rect', 4, 4), 'stairs', {}, 3);
    if (!dromos) return null;
    const vest = room(ctx, dromos, 'ante', axisSpec(ctx, 'rect', 6, 4), { mode: 'pass', wid: 2, type: 'gate', dirs: [dir], center: true });
    if (!vest) return null;
    const hall = room(ctx, vest, 'atrium', axisSpec(ctx, 'rect', even(8 * s), even(7 * s)), { mode: 'abut', wid: 2, type: 'wide', dirs: [dir], center: true });
    if (!hall) return null;
    pair(ctx, hall, 'tomb', axisSpec(ctx, 'rect', 4, 5), { mode: 'pass', type: 'door' });
    const main = room(ctx, hall, 'burial', axisSpec(ctx, 'rect', even(6 * s), 5), { mode: 'pass', wid: 2, type: 'gate', dirs: [dir], center: true, tries: 6 });
    if (ctx.si > 0) pair(ctx, vest, 'store', axisSpec(ctx, 'rect', 3, 3), { mode: 'abut', type: 'door' });
    return { entry: dromos, hub: hall, goal: main || hall };
  },
};

/**
 * Raster aus Galerien (Katakombe, Beinhaus): Kreuzungen im Abstand S, dazwischen Galerien; ein Spannbaum bleibt,
 * von den übrigen Kanten nur ein Teil (keep). Ein Teil ist natürlich (älterer, gewundener Teil bzw. Steinbruch).
 */
function grid(ctx, { S, wide, keep, nat, ossuary = false }) {
  const { plan, R, si } = ctx;
  const nx = [3, 4, 6][si] + (ossuary ? -1 : 0);
  const ny = [3, 4, 5][si] + (ossuary ? -1 : 0);
  const ox = Math.max(2, ((plan.cols - (nx - 1) * S - 2) >> 1) + R.int(3) - 1);
  const oy = Math.max(2, ((plan.rows - (ny - 1) * S - 2) >> 1) + R.int(3) - 1);
  if (ox + (nx - 1) * S + 4 > plan.cols || oy + (ny - 1) * S + 4 > plan.rows) return null;
  const J = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      // Kreuzungen leicht versetzt: das Raster ist nicht ganz regelmäßig
      const jx = ox + i * S + (i && i < nx - 1 ? R.int(2) : 0);
      const jy = oy + j * S + (j && j < ny - 1 ? R.int(2) : 0);
      J.push({ i, j, x: jx, y: jy });
    }
  }
  const at = (i, j) => J[j * nx + i];
  // Kanten: Spannbaum (zufällige Suche) plus ein Teil der übrigen
  const edges = [];
  for (const q of J) {
    if (q.i + 1 < nx) edges.push([q, at(q.i + 1, q.j)]);
    if (q.j + 1 < ny) edges.push([q, at(q.i, q.j + 1)]);
  }
  shuffle(R, edges);
  const par = new Map(J.map((q) => [q, q]));
  const find = (q) => (par.get(q) === q ? q : find(par.get(q)));
  const chosen = [];
  for (const e of edges) {
    const [a, b] = e.map(find);
    if (a !== b) (par.set(a, b), chosen.push(e));
  }
  for (const e of edges) if (!chosen.includes(e) && R.R() < keep) chosen.push(e);
  // Kreuzungen als 2×2-Bereiche, Galerien dazwischen
  const used = new Set(chosen.flat());
  for (const q of J) {
    if (!used.has(q)) continue;
    q.reg = plan.add('corr', { rects: [{ x: q.x, y: q.y, w: 2, h: 2 }] }, { purpose: 'junction', floor: 'stone' });
  }
  for (const [a, b] of chosen) {
    const w = R.pick(wide);
    const horiz = a.j === b.j;
    let rect;
    if (horiz) {
      const y0 = Math.min(a.y, b.y);
      // schmale Galerie: eine Zeile, die an beiden Kreuzungen anliegt (Überdeckung ihrer Zeilen)
      const lo = Math.max(a.y, b.y);
      const hi = Math.min(a.y, b.y) + 1;
      const y = w === 1 ? lo + R.int(hi - lo + 1) : w === 3 ? y0 - (R.R() < 0.5 ? 1 : 0) : y0;
      if (a.y !== b.y && w !== 1) {
        // versetzte Kreuzungen: Galerie mit Knick über zwei Rechtecke
        const mid = a.x + 2 + Math.floor((b.x - a.x - 2) / 2);
        const r1 = { x: a.x + 2, y: a.y, w: mid - a.x - 2 + 2, h: 2 };
        const r2 = { x: mid, y: b.y, w: b.x - mid, h: 2 };
        const yy = Math.min(a.y, b.y);
        const r3 = { x: mid, y: yy, w: 2, h: 3 };
        rect = [r1, r2, r3];
      } else rect = [{ x: a.x + 2, y, w: b.x - a.x - 2, h: w }];
    } else {
      const x0 = Math.min(a.x, b.x);
      const lo = Math.max(a.x, b.x);
      const hi = Math.min(a.x, b.x) + 1;
      const x = w === 1 ? lo + R.int(hi - lo + 1) : w === 3 ? x0 - (R.R() < 0.5 ? 1 : 0) : x0;
      if (a.x !== b.x && w !== 1) {
        const mid = a.y + 2 + Math.floor((b.y - a.y - 2) / 2);
        const xx = Math.min(a.x, b.x);
        rect = [{ x: a.x, y: a.y + 2, w: 2, h: mid - a.y - 2 + 2 }, { x: b.x, y: mid, w: 2, h: b.y - mid }, { x: xx, y: mid, w: 3, h: 2 }];
      } else rect = [{ x, y: a.y + 2, w, h: b.y - a.y - 2 }];
    }
    rect = rect.filter((r) => r.w > 0 && r.h > 0);
    const sh = { rects: rect };
    const cells = plan.cellsOf(sh);
    if (!cells || cells.some(([x, y]) => plan.at(x, y) !== -1)) continue;
    const g = plan.add('corr', sh, { purpose: 'gallery', floor: 'stone', narrow: w === 1 });
    // nur verbinden, was sich wirklich mit einer Kante berührt (nicht bloß an einer Ecke)
    if (touching(plan, a.reg, g)) plan.link(a.reg, g, 'open', null);
    if (touching(plan, g, b.reg)) plan.link(g, b.reg, 'open', null);
  }
  // Teile natürlich: eine Ecke des Rasters (älterer Teil bzw. Steinbruch)
  const cx = R.R() < 0.5 ? 0 : nx - 1;
  const cy = R.R() < 0.5 ? 0 : ny - 1;
  for (const reg of plan.regs) {
    if (reg.kind !== 'corr') continue;
    const q = J.find((z) => z.reg === reg);
    const b = reg.box;
    const di = Math.abs((b.cx - ox) / S - cx) + Math.abs((b.cy - oy) / S - cy);
    if (di < Math.max(nx, ny) * nat + 0.5) reg.oldZone = true;
  }
  // Eingang: Treppenraum außen an einer Randkreuzung
  const edgeJ = shuffle(R, J.filter((q) => q.reg && (q.i === 0 || q.j === 0 || q.i === nx - 1 || q.j === ny - 1)));
  let entry = null;
  for (const q of edgeJ) {
    const dirs = [q.j === 0 ? 0 : null, q.i === nx - 1 ? 1 : null, q.j === ny - 1 ? 2 : null, q.i === 0 ? 3 : null].filter((k) => k !== null);
    entry = room(ctx, q.reg, 'stairs', shape(R, 'rect', 4, 4), { mode: 'corr', len: 2, jog: 0, dirs, type: 'open', type2: 'open', tries: 3 });
    if (entry) {
      entry.depth = 0;
      ctx.last.conn.purpose = 'gallery';
      break;
    }
  }
  if (!entry) return null;
  // Tiefenwerte und Ziel: die vom Eingang am weitesten entfernte Galerie bekommt die Hauptkammer
  for (const r of plan.regs) r.depth = 0;
  const hops = plan.hops(entry.id);
  plan.regs.forEach((r) => (r.depth = hops[r.id] === Infinity ? 0 : hops[r.id]));
  const far = plan.regs.filter((r) => r.kind === 'corr').sort((a, b) => hops[b.id] - hops[a.id]);
  let goal = null;
  for (const g of far.slice(0, 8)) {
    goal = room(ctx, g, ossuary ? 'chapel' : 'cubiculum', shape(R, ossuary ? 'rect' : R.R() < 0.4 ? 'circle' : 'chamfer', 6, 6), { modes: [['pass', 2], ['corr', 1]], tries: 4 });
    if (goal) {
      goal.grand = true;
      break;
    }
  }
  // Lichtschächte an Kreuzungen
  const juncs = shuffle(R, J.filter((q) => q.reg));
  juncs.slice(0, ossuary ? 1 : 1 + si).forEach((q) => (q.reg.lightShaft = true));
  return { entry, hub: juncs[0]?.reg || entry, goal: goal || entry, grid: true };
}

/** Natürliche Teile: alte Zone des Rasters (gewundene Gänge) bzw. Steinbruch im Beinhaus. */
function natural(ctx) {
  const { plan } = ctx;
  for (const r of plan.regs) r.natural = !!r.oldZone && r.kind === 'corr';
  settleNatural(plan);
}

// --- Einrichtung -----------------------------------------------------------------------------------------------------

/** Sarkophage in Reihen gleicher Ausrichtung (die Ausnahme fällt auf). */
function sarcophagi(ctx, reg, t = 'sarcophagus', max = 6) {
  const { d, R } = ctx;
  const r = mainRect(reg);
  const k = farSide(ctx, reg);
  const vert = k % 2 === 0; // Kopfende zur Rückwand
  const [w0, h0] = ctx.sizeOf(t, 0);
  const sw = vert ? w0 : h0;
  const sh = vert ? h0 : w0;
  const gx = sw + 50;
  const gy = sh + 40;
  const cols = Math.max(1, Math.floor((r.w - 80) / gx));
  const rowsN = Math.max(1, Math.floor((r.h - 80) / gy));
  let n = 0;
  const odd = R.int(cols * rowsN);
  for (let j = 0; j < rowsN; j++) {
    for (let i = 0; i < cols; i++) {
      if (n >= max) return n;
      const x = r.x + r.w / 2 + (i - (cols - 1) / 2) * gx;
      const y = r.y + r.h / 2 + (j - (rowsN - 1) / 2) * gy;
      const rot = (vert ? (k === 0 ? 0 : 180) : k === 1 ? 90 : 270) + (i + j * cols === odd && R.R() < 0.3 ? R.rnd(-12, 12) : 0);
      const tt = ctx.p.inhabitants === 'robbers' && R.R() < 0.35 ? 'sarcophagusOpen' : t;
      if (d.put(reg, tt, x, y, rot, { margin: 10 })) n++;
    }
  }
  return n;
}

/** Grabnischen an allen Wänden eines Bereichs (Galerie, Cubiculum): Wandläufe der Reihe nach füllen. */
function loculiAll(ctx, reg, dens = 1) {
  const { d, R } = ctx;
  const spots = d.wallSpots(reg);
  const lines = new Map();
  for (const sp of spots) {
    const key = `${sp.k}|${sp.k % 2 ? sp.x : sp.y}`;
    if (!lines.has(key)) lines.set(key, []);
    lines.get(key).push(sp);
  }
  let n = 0;
  for (const list of lines.values()) {
    const k = list[0].k;
    list.sort((a, b) => (k % 2 ? a.y - b.y : a.x - b.x));
    // zusammenhängende Läufe
    const runs = [];
    let cur = [list[0]];
    for (let i = 1; i < list.length; i++) {
      if ((k % 2 ? list[i].y - list[i - 1].y : list[i].x - list[i - 1].x) > C + 1) (runs.push(cur), (cur = []));
      cur.push(list[i]);
    }
    runs.push(cur);
    for (const run of runs) {
      if (run.length < 2 || R.R() > dens) continue;
      // Stücke von 2–3 Feldern hintereinander, mit kleinen Lücken
      let i = 0;
      while (i + 2 <= run.length) {
        const len = Math.min(run.length - i, 2 + R.int(2));
        const a = run[i];
        const z = run[i + len - 1];
        const mid = { ...a, x: (a.x + z.x) / 2, y: (a.y + z.y) / 2 };
        if (d.atWall(reg, 'loculi', mid, { v: vLen('loculi', len), depth: 36, gap: -16, margin: -18 })) n++;
        i += len + (R.R() < 0.5 ? 1 : 0);
      }
    }
  }
  return n;
}

const DRESS = {
  stairs(ctx, reg) {
    const k = farSide(ctx, reg);
    const at = wallMid(ctx, reg, k, 7 + 70);
    if (at) ctx.d.put(reg, 'stairs', at.x, at.y, at.rot, { margin: 2 });
    cornerFill(ctx, reg, ['candles', 'urns'], 1);
  },
  dromos(ctx, reg) {
    // absteigender Gang: Stufen in Abständen
    const r = mainRect(reg);
    const long = r.h >= r.w;
    const L = (long ? r.h : r.w) / C;
    for (let u = 1; u < L - 0.5; u += 2) {
      const x = long ? r.x + r.w / 2 : r.x + (u + 0.5) * C;
      const y = long ? r.y + (u + 0.5) * C : r.y + r.h / 2;
      ctx.d.put(reg, 'steps', x, y, long ? (ctx.dir === 0 ? 0 : 180) : ctx.dir === 1 ? 270 : 90, { v: 1, rug: true, margin: -2, free: true });
    }
  },
  ante(ctx, reg) {
    const k = farSide(ctx, reg);
    const at = wallMid(ctx, reg, k, 60);
    if (at) for (const s of [-1, 1]) ctx.d.put(reg, 'statue', at.x - at.ny * s * 140, at.y + at.nx * s * 140, at.rot, { margin: 4 });
    ctx.d.alongWalls(reg, 'offeringTable', 1);
    cornerFill(ctx, reg, ['urns', 'candles', 'candelabra'], 3);
  },
  hall(ctx, reg) {
    // Säulenraster alle drei Felder, dazwischen Grabplatten
    const { d, R } = ctx;
    const r = mainRect(reg);
    const W = r.w / C;
    const H = r.h / C;
    const cxs = [];
    for (let u = 2.5; u < W - 1; u += 3) cxs.push(u);
    const cys = [];
    for (let u = 2.5; u < H - (reg.relicInside ? 3 : 1); u += 3) cys.push(u);
    if (reg.relicInside) focal(ctx, reg, 'sarcophagusRoyal', { flank: 'candelabra', extra: [['candles', -80, 30]] });
    const offx = (W - (cxs[cxs.length - 1] + cxs[0])) / 2;
    const offy = (H - (cys[cys.length - 1] + cys[0])) / 2;
    for (const u of cxs) for (const v of cys) d.put(reg, R.R() < ctx.p.ruin * 0.06 ? 'pillarBroken' : 'pillar', r.x + (u + offx) * C, r.y + (v + offy) * C, 0, { margin: 2 });
    for (let i = 0; i < cxs.length - 1; i++) {
      for (let j = 0; j < cys.length - 1; j++) {
        if (R.R() < 0.7) d.put(reg, 'burialSlab', r.x + ((cxs[i] + cxs[i + 1]) / 2 + offx) * C, r.y + ((cys[j] + cys[j + 1]) / 2 + offy) * C, ctx.dir % 2 ? 90 : 0, { v: R.int(6), flat: true, margin: 4 });
      }
    }
    ctx.d.alongWalls(reg, 'sarcophagus', 2, { gap: 4 });
    cornerFill(ctx, reg, ['candelabra', 'urns', 'candles'], 3);
    wallTorches(ctx, reg, 9, 4);
  },
  relic(ctx, reg) {
    const f = focal(ctx, reg, ctx.R.R() < 0.5 ? 'sarcophagusRoyal' : 'altar', { flank: 'candelabra', extra: [['candles', -70, 30], ['urns', 80, 10]] });
    if (!f) ctx.d.near(reg, 'altar', mainRect(reg).x + mainRect(reg).w / 2, mainRect(reg).y + mainRect(reg).h / 2, 0);
    strew(ctx, reg, 'candles', 2);
  },
  chapel(ctx, reg) {
    focal(ctx, reg, 'altar', { dais: reg.grand, flank: 'candelabra', extra: [['candles', 0, 40]] });
    if (ctx.p.archetype === 'ossuary' || ctx.sp.has('bone_gallery')) {
      ctx.d.alongWalls(reg, 'boneWall', 4, { depth: 40, gap: -6, v: ctx.R.int(3) });
      cornerFill(ctx, reg, ['skulls', 'skulls', 'bonePile'], 3);
    } else ctx.d.alongWalls(reg, 'urns', 2);
  },
  tomb(ctx, reg) {
    if (reg.cells.length >= 20) sarcophagi(ctx, reg, ctx.R.R() < 0.3 ? 'coffin' : 'sarcophagus', 4);
    else ctx.d.near(reg, ctx.R.pick(['sarcophagus', 'bier', 'coffin']), mainRect(reg).x + mainRect(reg).w / 2, mainRect(reg).y + mainRect(reg).h / 2, farSide(ctx, reg) % 2 ? 90 : 0);
    ctx.d.alongWalls(reg, 'loculi', 2, { depth: 36, gap: -16, v: ctx.R.int(3) });
    cornerFill(ctx, reg, ['urns', 'candles', 'skulls'], 2);
  },
  cell(ctx, reg) {
    const r = mainRect(reg);
    const long = r.h > r.w;
    ctx.d.near(reg, ctx.R.R() < 0.7 ? 'sarcophagus' : 'bier', r.x + r.w / 2, r.y + r.h / 2, long ? 0 : 90, { margin: 4 }, 30);
    strew(ctx, reg, ctx.R.R() < 0.5 ? 'candles' : 'skulls', 1);
  },
  burial(ctx, reg) {
    // Sarkophag nahe der Rückwand, leicht aus der Mitte; Grabbeigaben ringsum
    const { d, R } = ctx;
    const k = farSide(ctx, reg);
    const t = reg.falseTomb ? 'sarcophagus' : 'sarcophagusRoyal';
    const at = wallMid(ctx, reg, k, 140);
    if (at) {
      const off = (R.R() < 0.5 ? -1 : 1) * 50;
      d.put(reg, 'dais', at.x - at.ny * off, at.y + at.nx * off + 0, at.rot, { v: 7, rug: true, margin: 2 }) || null;
      d.near(reg, t, at.x - at.ny * off, at.y + at.nx * off, at.rot + (k % 2 ? 0 : 0), { margin: 6 }, 40);
    }
    cornerFill(ctx, reg, ['canopicJars', 'urns', 'treasure', 'chest', 'amphorae'], 4);
    if (reg.falseTomb) (strew(ctx, reg, 'plate', 2), strew(ctx, reg, 'glyph', 1));
    else strew(ctx, reg, 'candles', 2);
  },
  truetomb(ctx, reg) {
    const r = mainRect(reg);
    ctx.d.near(reg, 'sarcophagusRoyal', r.x + r.w / 2, r.y + r.h / 2, farSide(ctx, reg) % 2 ? 90 : 0, { margin: 6 });
    cornerFill(ctx, reg, ['treasure', 'chest', 'canopicJars', 'treasure'], 4);
  },
  store(ctx, reg) {
    cornerFill(ctx, reg, ['canopicJars', 'urns', 'amphorae', 'chest', 'baskets', 'treasure'], 4);
    ctx.d.alongWalls(reg, 'shelf', 1);
  },
  guard(ctx, reg) {
    ctx.d.alongWalls(reg, 'statue', 3);
    strew(ctx, reg, 'bones', 2);
  },
  pillared(ctx, reg) {
    // Pfeilerhalle: vier Pfeiler, Wandmalereien als Urnen und Opfertische
    const { d } = ctx;
    const r = mainRect(reg);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) d.put(reg, 'pillar', r.x + r.w / 2 + sx * r.w * 0.22, r.y + r.h / 2 + sy * r.h * 0.22, 0, { margin: 2, s: 1.15 });
    ctx.d.alongWalls(reg, 'offeringTable', 1);
    cornerFill(ctx, reg, ['urns', 'statue', 'canopicJars'], 3);
    wallTorches(ctx, reg, 9, 2);
  },
  rotunda(ctx, reg) {
    const { d } = ctx;
    const c = reg.circle;
    const cx = c.cx * C;
    const cy = c.cy * C;
    d.put(reg, 'dais', cx, cy, 0, { v: 7, rug: true });
    d.near(reg, ctx.R.R() < 0.6 ? 'sarcophagusRoyal' : 'altar', cx, cy, ctx.dir % 2 ? 90 : 0, {}, 30);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283 + 0.52;
      d.put(reg, i % 2 ? 'candelabra' : 'pillar', cx + Math.cos(a) * (c.r * C - 110), cy + Math.sin(a) * (c.r * C - 110), 0, { margin: 0 });
    }
    strew(ctx, reg, 'burialSlab', 2);
  },
  atrium(ctx, reg) {
    pillarRows(ctx, reg, { inset: 2, step: 3, skipEnd: 1 });
    ctx.d.alongWalls(reg, 'bier', 2, { gap: 4 });
    ctx.d.alongWalls(reg, 'offeringTable', 1);
    cornerFill(ctx, reg, ['urns', 'candelabra'], 2);
  },
  cubiculum(ctx, reg) {
    // Familienkammer: Arkosol (Sarkophag in der Rückwand), Nischen ringsum, Lampen
    const f = focal(ctx, reg, 'sarcophagus', { dais: false, flank: null });
    if (!f) ctx.d.near(reg, 'sarcophagus', mainRect(reg).x + mainRect(reg).w / 2, mainRect(reg).y + mainRect(reg).h / 2, 0, {}, 40);
    loculiAll(ctx, reg, 0.6);
    strew(ctx, reg, 'candles', 1);
    if (reg.grand) cornerFill(ctx, reg, ['urns', 'treasure', 'offeringTable'], 2);
  },
  gallery(ctx, reg) {
    if (ctx.p.archetype === 'ossuary' || reg.boneGallery) {
      ctx.d.alongWalls(reg, 'boneWall', Math.max(1, Math.round(reg.cells.length / 6)), { depth: 40, gap: -8, v: ctx.R.int(4) });
      if (ctx.R.R() < 0.3) strew(ctx, reg, 'bonePile', 1);
    } else loculiAll(ctx, reg, reg.natural ? 0 : 0.85);
    if (ctx.R.R() < 0.3) strew(ctx, reg, ctx.R.pick(['candles', 'bones', 'skulls', 'web']), 1);
  },
  junction(ctx, reg) {
    if (reg.lightShaft) {
      const b = reg.box;
      ctx.d.put(reg, 'lightShaft', (b.x + b.w / 2) * C, (b.y + b.h / 2) * C, 0, { rug: true, free: true, margin: -60 });
    } else if (ctx.R.R() < 0.25) strew(ctx, reg, 'candles', 1);
  },
  passage(ctx, reg) {
    if (ctx.p.archetype === 'catacomb' && !reg.natural) loculiAll(ctx, reg, 0.6);
    if (ctx.R.R() < 0.3) strew(ctx, reg, ctx.R.pick(['web', 'bones', 'candles']), 1);
  },
  axis(ctx, reg) {
    wallTorches(ctx, reg, 10, 2);
  },
  ossuary(ctx, reg) {
    ctx.d.alongWalls(reg, 'boneWall', 4, { depth: 40, gap: -6, v: ctx.R.int(3) });
    cornerFill(ctx, reg, ['skulls', 'bonePile', 'candles'], 3);
  },
  bonechamber(ctx, reg) {
    const { d } = ctx;
    const r = mainRect(reg);
    if (r.w >= 5 * C && r.h >= 5 * C) for (const sx of [-1, 1]) d.put(reg, 'ossuaryPillar', r.x + r.w / 2 + sx * r.w * 0.2, r.y + r.h / 2, 0, { margin: 4 });
    else d.near(reg, 'ossuaryPillar', r.x + r.w / 2, r.y + r.h / 2, 0);
    ctx.d.alongWalls(reg, 'boneWall', 5, { depth: 40, gap: -6, v: ctx.R.int(4) });
    cornerFill(ctx, reg, ['bonePile', 'skulls', 'candles'], 3);
    strew(ctx, reg, 'burialSlab', 1);
  },
  well(ctx, reg) {
    const r = mainRect(reg);
    ctx.d.near(reg, 'well', r.x + r.w / 2, r.y + r.h / 2, 0);
    ctx.d.alongWalls(reg, 'boneWall', 2, { depth: 40, gap: -6, v: ctx.R.int(3) });
  },
  embalm(ctx, reg) {
    const { d } = ctx;
    const r = mainRect(reg);
    const long = r.w >= r.h;
    const n = Math.max(1, Math.floor(((long ? r.w : r.h) - 120) / 150));
    for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * 150;
      d.put(reg, 'embalmingTable', r.x + r.w / 2 + (long ? u : 0), r.y + r.h / 2 + (long ? 0 : u), long ? 0 : 90, { margin: 6 });
    }
    ctx.d.alongWalls(reg, 'shelf', 2);
    cornerFill(ctx, reg, ['cauldron', 'canopicJars', 'amphorae', 'canopicJars', 'baskets'], 4);
    ctx.d.alongWalls(reg, 'alchemyTable', 1);
    wallTorches(ctx, reg, 9, 2);
  },
};

/** Bewohner: Untote (Knochen, offene Särge), Grabräuber (Lager, aufgebrochene Gräber), Kult (Kerzen, Glyphen). */
function inhabit(ctx, reg) {
  const { R, p } = ctx;
  if (reg.kind === 'pass') return;
  const inh = p.inhabitants;
  if (inh === 'undead') {
    if (R.R() < 0.35) strew(ctx, reg, 'bones', 1);
    if (R.R() < 0.3) strew(ctx, reg, 'web', 1);
    if (reg.kind === 'room' && !['stairs', 'dromos'].includes(reg.purpose) && R.R() < 0.15) strew(ctx, reg, 'coffin', 1);
  } else if (inh === 'robbers') {
    if (R.R() < 0.2) strew(ctx, reg, 'brokenDoor', 1);
    if (R.R() < 0.2) strew(ctx, reg, R.pick(['sack', 'ropeCoil', 'lantern']), 1);
  } else if (inh === 'cult') {
    if (R.R() < 0.4) strew(ctx, reg, 'candles', 1 + R.int(2));
    if (reg.kind === 'room' && R.R() < 0.3) strew(ctx, reg, 'glyph', 1);
  } else if (R.R() < 0.35) strew(ctx, reg, 'web', 1);
}

/** Glanzstücke: Brunnenschacht quer zur Achse, Knochengalerie, Lichtschacht; Grabräuberlager. */
function setPieces(ctx) {
  const { plan, R, d, p, core } = ctx;
  if (ctx.sp.has('well_shaft') || p.archetype === 'axial_tomb') {
    // Schacht quer über einen Gang auf dem Weg zum Ziel (2 breit, 3 lang)
    const hops = plan.hops(core.entry.id);
    const cands = plan.regs.filter((r) => r.kind === 'corr' && !r.natural && hops[r.id] < Infinity && r.rects.length === 1 && Math.min(r.box.w, r.box.h) === 2 && Math.max(r.box.w, r.box.h) >= 5).sort((a, b) => (b.purpose === 'axis') - (a.purpose === 'axis') || Math.max(b.box.w, b.box.h) - Math.max(a.box.w, a.box.h));
    for (const reg of cands) {
      const b = reg.box;
      const long = b.w >= b.h;
      const x = (b.x + b.w / 2) * C;
      const y = (b.y + b.h / 2) * C;
      if (d.put(reg, 'shaft', x, y, long ? 90 : 0, { v: 0, rug: true, margin: -3, free: true })) {
        d.alongWalls(reg, 'bones', 1, { rug: true });
        reg.shaft = true;
        break;
      }
    }
    if (!plan.regs.some((r) => r.shaft)) {
      // kein geeigneter Gang: Schacht im Raum vor dem Ziel, quer vor dessen Tür
      const l = core.goal?.inLink;
      const before = l && plan.regs[l.a === core.goal.id ? l.b : l.a];
      const host = before && before.kind === 'room' ? before : plan.rooms().filter((r) => r !== core.goal && r !== core.entry).sort((a, b) => b.cells.length - a.cells.length)[0];
      if (host) {
        const r = mainRect(host);
        d.near(host, 'shaft', r.x + r.w / 2, r.y + r.h / 2, R.int(2) * 90, { v: 1, rug: true, flat: true }, 160);
      }
    }
  }
  if (ctx.sp.has('bone_gallery')) {
    const g = plan.regs.filter((r) => ['gallery', 'passage', 'hall', 'axis', 'pillared', 'atrium', 'ante', 'rotunda', 'tomb', 'burial'].includes(r.purpose) && !r.natural && r.kind !== 'pass').sort((a, b) => b.cells.length - a.cells.length)[0];
    if (g) {
      g.boneGallery = true;
      d.alongWalls(g, 'boneWall', Math.max(2, Math.round(g.cells.length / 5)), { depth: 40, gap: -8, v: R.int(4) });
      strew(ctx, g, 'skulls', 2);
    }
  }
  if (ctx.sp.has('light_shaft')) {
    const rooms = plan.rooms().filter((r) => r.cells.length >= 16 && r !== core.entry).sort((a, b) => b.cells.length - a.cells.length);
    for (const reg of rooms.slice(0, 3)) {
      const r = mainRect(reg);
      if (d.near(reg, 'lightShaft', r.x + r.w / 2 + R.rnd(-40, 40), r.y + r.h / 2 + R.rnd(-40, 40), 0, { rug: true, free: true, margin: -60 }, 70)) {
        strew(ctx, reg, 'rubble', 1);
        break;
      }
    }
  }
  if (p.inhabitants === 'robbers') {
    // Lager in einem Raum nahe dem Eingang
    const hops = plan.hops(core.entry.id);
    const camp = plan.rooms().filter((r) => r !== core.entry && r.cells.length >= 16).sort((a, b) => hops[a.id] - hops[b.id])[0];
    if (camp) {
      const r = mainRect(camp);
      d.near(camp, 'campfire', r.x + r.w / 2, r.y + r.h / 2, 0);
      d.alongWalls(camp, 'bedroll', 2);
      cornerFill(ctx, camp, ['sack', 'crate', 'ropeCoil', 'lantern'], 3);
    }
  }
}

/** Überflutete Gruft: der tiefste Ast steht unter Wasser, Särge treiben darin. */
function markFlooded(ctx) {
  const { plan, core, scene, o, R } = ctx;
  const hops = plan.hops(core.entry.id);
  const deep = plan.regs.filter((r) => r !== core.entry && r.kind !== 'pass' && !r.natural && hops[r.id] < Infinity).sort((a, b) => hops[b.id] - hops[a.id]);
  const wing = new Set(deep.slice(0, Math.max(2, Math.round(deep.length * 0.3))).map((r) => r.id));
  for (const id of wing) {
    const reg = plan.regs[id];
    if (reg.purpose === 'junction') continue;
    for (const rr of reg.rects) {
      if (Math.max(rr.w, rr.h) < 3) continue;
      const v = vFor('floodWater', rr.w, rr.h);
      const [ww, hh] = ownSize('floodWater', v);
      const s = Math.min(1.5, (rr.w * C - 10) / ww, (rr.h * C - 10) / hh);
      if (s < 0.4) continue;
      scene.objects.unshift({ id: o.uid(), t: 'floodWater', x: Math.round((rr.x + rr.w / 2) * C), y: Math.round((rr.y + rr.h / 2) * C), rot: 0, s: Math.round(s * 100) / 100, v });
    }
    // im Rundraum ein quadratisches Stück, das ganz im Kreis liegt
    if (reg.circle) scene.objects.unshift({ id: o.uid(), t: 'floodWater', x: Math.round(reg.circle.cx * C), y: Math.round(reg.circle.cy * C), rot: 0, s: Math.round(((reg.circle.r * 2 * C * 0.74) / ownSize('floodWater', 0)[0]) * 100) / 100, v: 0 });
    // treibende Särge
    if (reg.kind === 'room' && R.R() < 0.7) reg.floatCoffins = true;
  }
  ctx.floodedIds = wing;
}

function ruinPass(ctx) {
  const { plan, scene, R, p, d, o, core } = ctx;
  const ruin = p.ruin;
  // eingestürzte Nischen: Knochen und Schutt quellen heraus
  for (const reg of plan.regs) {
    if (reg.kind === 'pass') continue;
    if (R.R() < 0.1 * ruin) strew(ctx, reg, 'rubble', 1 + R.int(ruin));
    if (R.R() < 0.08 * ruin) strew(ctx, reg, 'bonePile', 1);
    if (R.R() < 0.08 * ruin) strew(ctx, reg, 'crack', 1);
    if (reg.floatCoffins) for (let i = 0; i < 2; i++) d.scatter(reg, 'coffin', 1, { rot: R.rnd(0, 360), margin: 10 });
  }
  // aufgebrochene Sarkophage bei Verfall
  // (nur, wo der zur Seite geschobene Deckel Platz hat)
  for (const ob of scene.objects) {
    if (ob.t !== 'sarcophagus' || R.R() >= ruin * 0.12) continue;
    const i = d.solid.findIndex((b) => b.t === 'sarcophagus' && Math.abs(b.x - ob.x) < 1 && Math.abs(b.y - ob.y) < 1);
    const own = i >= 0 ? d.solid.splice(i, 1)[0] : null;
    const [w, h] = ctx.sizeOf('sarcophagusOpen', 0);
    const reg = plan.regs.find((r) => r.kind !== 'pass' && d.inReg(r, ob.x, ob.y, 0));
    if (reg && d.fits(reg, ob.x, ob.y, w, h, ob.rot, { margin: 4 })) {
      ob.t = 'sarcophagusOpen';
      d.solid.push({ x: ob.x, y: ob.y, hw: w / 2 + 3, hh: h / 2 + 3, rot: ob.rot, t: ob.t });
    } else if (own) d.solid.push(own);
  }
  // Durchbrüche: Höhle, bei Grabräubern ein Tunnel von außen zum Schatz
  const n = [0, R.int(2), 1, 2][ruin] + (p.inhabitants === 'robbers' ? 1 : 0);
  const made = [];
  const target = core.trueTomb || core.goal;
  const order = [target, ...shuffle(R, plan.rooms().filter((r) => r !== target && r !== core.entry))].filter((r) => r && !r.circle && !r.natural && r.cells.length >= 12);
  for (const reg of order) {
    if (made.length >= n) break;
    const b = breach(plan, scene, reg, R, o, { avoid: made.map((m) => [m.x, m.y, 400]) });
    if (b) made.push(b);
  }
  for (const [i, m] of made.entries()) {
    const out = (k) => [m.x + m.dx * k, m.y + m.dy * k];
    if (i === 0 && p.inhabitants === 'robbers') {
      // Räubertunnel bis an den Kartenrand
      const far = m.dx ? (m.dx > 0 ? plan.cols * C - m.x : m.x) : m.dy > 0 ? plan.rows * C - m.y : m.y;
      const pts = [];
      for (let t = 25; t <= far + 40; t += 100) pts.push([Math.round(m.x + m.dx * t + (t > 120 ? -m.dy * R.rnd(-30, 30) : 0)), Math.round(m.y + m.dy * t + (t > 120 ? m.dx * R.rnd(-30, 30) : 0))]);
      if (pts.slice(2).every(([x, y]) => rockClear(plan, x, y, 70))) {
        scene.cave.push({ k: 'brush', r: 46, pts });
        d.put(m.reg, 'ropeCoil', m.x - m.dx * 80, m.y - m.dy * 80, 0, { margin: 0, free: true });
        continue;
      }
    }
    const c = out(2.4 * C);
    if (rockClear(plan, c[0], c[1], 110)) {
      scene.cave.push({ k: 'brush', r: 48, pts: [out(25), out(100)].map(([x, y]) => [Math.round(x), Math.round(y)]) });
      scene.cave.push({ k: 'brush', r: 82, pts: [[Math.round(c[0]), Math.round(c[1])]] });
      scene.objects.push({ id: o.uid(), t: R.pick(['bonePile', 'skulls', 'coffin', 'treasure']), x: Math.round(c[0]), y: Math.round(c[1]), rot: R.int(360), s: 1, v: R.int(1e6) });
    } else scene.cave.push({ k: 'brush', r: 46, pts: [out(25), out(110)].map(([x, y]) => [Math.round(x), Math.round(y)]) });
    d.put(m.reg, 'rubble', m.x - m.dx * 60, m.y - m.dy * 60, R.rnd(0, 360), { margin: 0, free: true });
  }
  // Ruine: ein Raum verfällt ganz
  if (ruin >= 3) {
    const victim = R.pick(plan.rooms().filter((r) => r !== core.entry && r !== core.goal && !r.circle && !r.natural));
    if (victim) {
      for (const id of victim.roomIds || []) {
        const rm = scene.rooms.find((q) => q.id === id);
        if (rm) rm.ruin = true;
      }
      strew(ctx, victim, 'rubbleHeap', 1);
      strew(ctx, victim, 'rubble', 2);
    }
  }
}

function waterAndLight(ctx) {
  const { plan, R, p } = ctx;
  for (const reg of plan.rooms()) {
    const area = reg.cells.length;
    const lights = ctx.scene.objects.filter((ob) => ['wallTorch', 'torch', 'candelabra', 'candles', 'campfire', 'lightShaft', 'magicCircle', 'glyph', 'lantern'].includes(ob.t) && ctx.d.inReg(reg, ob.x, ob.y, -30)).length;
    const want = (area >= 100 ? 2 : area >= 30 ? 1 : 0) * (p.inhabitants === 'undead' ? 0.5 : 1);
    if (lights < Math.round(want)) strew(ctx, reg, R.R() < 0.5 ? 'candles' : 'torch', 1);
  }
  if (p.ruin >= 1) for (const reg of plan.regs) if (!ctx.floodedIds?.has(reg.id) && reg.kind !== 'pass' && R.R() < 0.08) strew(ctx, reg, 'puddle', 1);
}

export const _test = { BUILD, CANVAS };

/** Grundriss für Tests anhängen (nicht aufzählbar: gehört nicht zur Szene). */
function withPlan(out, plan) {
  Object.defineProperty(out, 'plan', { value: plan, enumerable: false });
  return out;
}
