// Kartengenerator „dungeon“: gemauerte Anlage im Fels (Tempel, Festung, Versteck, Schatzkammer, Mine, Herrscherhalle).
// Ablauf nach dem Regelwerk der Recherche (handgezeichnete Dungeonkarten, DMG Anhang A, Roguelike-Generatoren,
// Ratgeber zum Dungeon-Entwurf):
//  1. Kern nach Art: Achse Eingang → Vorhalle → Säulenschiff → Allerheiligstes (Tempel), Torhaus mit Wachstuben und Hof
//     (Festung), Höhle des Anführers (Versteck), gesicherter Kern hinter Fallengang (Schatzkammer), Stollen mit
//     Kreuzung (Mine), Vorsaal und Thronhalle mit Flügeln (Herrscherhalle). Planmäßige Teile paarweise gespiegelt.
//  2. Anbau (wie in Roguelike-Generatoren): weitere Räume nach Zweck – gemeinsame Wand, dicke Wand mit Durchlass oder kurzer Gang
//     (2 Felder breit, manchmal versetzt); Größen schwer verteilt (Nische … Halle), Formen Rechteck, L, T, Kreuz,
//     abgestufte Ecken, Rund nur für besondere Räume.
//  3. Ziel (Schatz, Hort, Erz) am weitesten vom Eingang; Rundwege durch Gänge zwischen Räumen, die im Graphen weit
//     auseinander, auf der Karte aber nah liegen (Zahl nach „Wege“); Geheimtüren vor allem als Abkürzung.
//  4. Glanzstücke, Einrichtung nach Zweck (Anker an Wänden und Ecken, Türvorplätze frei, Deckung, Podeste, Licht),
//     Bewohner richten um, Verfall (Schutt, eingestürzte Gänge, Durchbrüche in Höhlen, zerbrochene Türen), Wasser.
//  5. Prüfen (alles erreichbar, Rundwege) und sonst mit neuem Zufall wiederholen.
import { rng } from '../mb-geom.js';
import { mainRect, doorsOf, farSide, wallMid, focal, pillarRows, rows, wallTorches, cornerFill, strew, runner } from './dungeon-dress.js';
import { sceneReachable, C, DIRS, Plan, shape, attach, mirrorAttach, connect, route, blockEdge, planToScene, planWalls, cropScene, settleNatural, Dresser, breach, tunnel, weighted, shuffle, clamp, sceneOk, ownSize, vFor, vLen, vChasm, vPit, rockClear } from './dungeon-core.js';
import { generateSewer } from './dungeon-sewer.js';

const CANVAS = { S: [40, 32], M: [56, 44], L: [72, 50] };
const ROOMS = { S: [6, 8], M: [11, 14], L: [17, 22] };
const LOOPS = { linear: [0, 0, 0], branching: [0, 1, 1], looping: [1, 2, 4], hub: [1, 1, 2] };
const SECRETS = { S: [0, 1], M: [1, 2], L: [2, 4] };
const SIZEIX = { S: 0, M: 1, L: 2 };

/** Größenklassen in Feldern: [[min, max] Breite, [min, max] Tiefe]. */
const SIZES = { tiny: [[3, 4], [3, 4]], small: [[4, 6], [4, 6]], med: [[6, 9], [6, 9]], large: [[9, 12], [8, 11]], huge: [[12, 15], [11, 15]] };

/** Zweck eines Raums: Größe, Formen, Boden. */
const PURPOSE = {
  entry: { size: 'small', shapes: [['rect', 3], ['chamfer', 1]] },
  narthex: { size: 'small' },
  guard: { size: 'small', shapes: [['rect', 4], ['L', 1]] },
  barracks: { size: 'med', shapes: [['rect', 4], ['L', 1]] },
  storage: { size: 'small', shapes: [['rect', 3], ['L', 1]] },
  armory: { size: 'small' },
  mess: { size: 'med' },
  kitchen: { size: 'small' },
  library: { size: 'med', shapes: [['rect', 3], ['L', 1], ['T', 1]], floor: 'woodDark' },
  quarters: { size: 'small', floor: 'woodDark' },
  chapel: { size: 'small', shapes: [['rect', 3], ['apse', 2], ['circle', 1]] },
  sacristy: { size: 'tiny' },
  refectory: { size: 'med' },
  crypt: { size: 'med', shapes: [['rect', 3], ['cross', 1]] },
  ossuary: { size: 'small' },
  treasury: { size: 'tiny', shapes: [['rect', 3], ['circle', 1]] },
  hoard: { size: 'small', shapes: [['chamfer', 2], ['circle', 1]] },
  cells: { size: 'med' },
  torture: { size: 'small' },
  well: { size: 'small', shapes: [['rect', 2], ['circle', 2], ['chamfer', 1]] },
  lab: { size: 'small' },
  war: { size: 'small' },
  den: { size: 'med', shapes: [['chamfer', 3], ['L', 1], ['rect', 1]], floor: 'earth' },
  larder: { size: 'small', floor: 'earth' },
  midden: { size: 'small', floor: 'earth' },
  idol: { size: 'small', shapes: [['circle', 1], ['apse', 1], ['rect', 1]] },
  ore: { size: 'med', shapes: [['chamfer', 3], ['L', 1], ['rect', 1]], floor: 'earth' },
  bunks: { size: 'small', floor: 'woodDark' },
  workshop: { size: 'small', floor: 'stone' },
  office: { size: 'tiny', floor: 'woodDark' },
  feast: { size: 'large', shapes: [['rect', 4], ['T', 1]] },
  bath: { size: 'med' },
  audience: { size: 'med' },
  gallery: { size: 'med' },
  counting: { size: 'small', floor: 'woodDark' },
  golem: { size: 'med', shapes: [['rect', 2], ['chamfer', 1]] },
  puzzle: { size: 'small', shapes: [['rect', 2], ['circle', 1]] },
  junction: { size: 'small', floor: 'earth' },
};

/** Arten: Anschlussarten (gemeinsame Wand / Durchlass / Gang), Türarten, Kern, Ziel, Raumprogramm, Licht. */
const ARCH = {
  temple: {
    modes: [['abut', 3], ['pass', 4], ['corr', 3]], doors: [['arch', 4], ['door', 4], ['locked', 1]], light: 1,
    program: ['chapel', 'quarters', 'library', 'sacristy', 'refectory', 'crypt', 'well', 'storage', 'ossuary', 'guard', 'quarters', 'lab', 'cells', 'storage', 'chapel', 'kitchen', 'quarters', 'storage'],
  },
  fortress: {
    modes: [['abut', 4], ['pass', 3], ['corr', 3]], doors: [['door', 5], ['locked', 2], ['arch', 2]], light: 1, goal: 'treasury',
    program: ['barracks', 'armory', 'mess', 'kitchen', 'cells', 'storage', 'quarters', 'war', 'barracks', 'well', 'torture', 'chapel', 'storage', 'guard', 'quarters', 'storage', 'armory'],
  },
  lair: {
    modes: [['abut', 1], ['pass', 2], ['corr', 5]], doors: [['arch', 6], ['door', 2], ['locked', 0.5]], light: 0.5, goal: 'hoard',
    program: ['den', 'larder', 'idol', 'midden', 'den', 'guard', 'storage', 'chapel', 'den', 'well', 'cells', 'den', 'storage', 'larder', 'den'],
  },
  vault: {
    modes: [['abut', 3], ['pass', 4], ['corr', 3]], doors: [['locked', 4], ['door', 3], ['arch', 1]], light: 0.8,
    program: ['counting', 'golem', 'guard', 'puzzle', 'storage', 'quarters', 'treasury', 'guard', 'lab', 'storage', 'treasury', 'quarters', 'well', 'storage'],
  },
  mine: {
    modes: [['abut', 1], ['pass', 1], ['corr', 6]], doors: [['arch', 6], ['door', 3]], light: 0.7, goal: 'ore', floor: 'earth',
    program: ['ore', 'storage', 'bunks', 'workshop', 'office', 'ore', 'storage', 'idol', 'ore', 'well', 'bunks', 'ore', 'storage', 'ore'],
    roomFloor: 'stone',
  },
  palace: {
    modes: [['abut', 5], ['pass', 3], ['corr', 2]], doors: [['door', 4], ['arch', 3], ['locked', 1]], light: 1.2, goal: 'treasury',
    program: ['feast', 'kitchen', 'library', 'chapel', 'bath', 'guard', 'storage', 'quarters', 'gallery', 'storage', 'quarters', 'war', 'well', 'quarters', 'storage'],
  },
  // Kanalisation: eigener Grundriss (dungeon-sewer.js); Anschlussarten und Türen gelten für angebaute alte Räume
  sewer: { modes: [['corr', 3], ['pass', 2]], doors: [['door', 3], ['arch', 2], ['locked', 1]], light: 0.3, program: [] },
};
/** Arten, in denen eine Kampfgrube Platz findet (Versteck, Festung, Herrscherhalle). */
const PIT_ARCH = new Set(['lair', 'fortress', 'palace']);

const pickSize = (R, cls, scale = 1) => {
  const [[a, b], [c, d]] = SIZES[cls];
  return [Math.round((a + R.int(b - a + 1)) * scale), Math.round((c + R.int(d - c + 1)) * scale)];
};

// --- Hauptfunktion --------------------------------------------------------------------------------------------------

export function generate(params = {}, o) {
  const p = {
    archetype: ARCH[params.archetype] ? params.archetype : 'temple',
    size: CANVAS[params.size] ? params.size : 'M',
    ruin: clamp(Number(params.ruin ?? 1) || 0, 0, 3),
    inhabitants: params.inhabitants || 'tribe',
    connectivity: LOOPS[params.connectivity] ? params.connectivity : 'looping',
    water: params.water || 'damp',
    set_pieces: Array.isArray(params.set_pieces) ? params.set_pieces.slice(0, 3) : [],
  };
  const seedOf = (attempt) => (((o.seed >>> 0) * 31 + attempt * 7919 + 17) >>> 0) || 1;
  if (p.archetype === 'sewer') {
    // Kanalisation: eigener Ablauf (Grundriss zuerst, eingerichtet wird nur ein passender)
    const res = generateSewer(p, o, { ARCH, SPECIAL, DRESS }, seedOf);
    if (res) return withPlan({ scene: res.scene, rooms: [] }, res.plan);
  }
  let best = null;
  for (let attempt = 0; attempt < 12 && p.archetype !== 'sewer'; attempt++) {
    const R = rng(seedOf(attempt));
    const res = build(p, o, R);
    if (!res) continue;
    if (res.ok) return withPlan({ scene: res.scene, rooms: [] }, res.plan);
    if (!best || res.score > best.score) best = res;
  }
  if (best) return withPlan({ scene: best.scene, rooms: [] }, best.plan);
  // Notfall: ein einzelner Raum
  const plan = new Plan(16, 14, rng(1));
  plan.add('room', { rects: [{ x: 3, y: 3, w: 10, h: 8 }] }, { purpose: 'hall' });
  return { scene: planToScene(plan, o), rooms: [] };
}

/** Zeichen, an denen man ein gesetztes Glanzstück in der Szene erkennt (Prüfung, Wiederholung). */
const SP_MARK = { chasm_bridge: 'chasm', pillared_hall: 'pillar', flooded_wing: 'floodWater', collapsed: 'rubbleHeap', statue_gallery: 'statue', pit_corridor: 'shaft', cistern: 'basin', forge: 'lavaChannel', portal: 'portal', fighting_pit: 'fightPit' };

function build(p, o, R) {
  // Glanzstücke brauchen Platz: kleine Karten wachsen etwas (höchstens 80 Felder je Seite, 3600 Felder)
  let [cols, rows] = CANVAS[p.size];
  const more = Math.min(p.set_pieces.length, 3);
  while (more && (cols + 6) * (rows + 4) <= 3600 && cols < CANVAS[p.size][0] + more * 6) (cols += 6), (rows += 4);
  const plan = new Plan(cols, rows, R);
  const A = ARCH[p.archetype];
  const si = SIZEIX[p.size];
  const ctx = { p, o, R, plan, A, dir: R.int(4), si, scale: [0.85, 1, 1.12][si], sp: new Set(p.set_pieces) };
  ctx.floor = A.floor || 'stone';
  const core = CORES[p.archetype](ctx);
  if (!core) return null;
  ctx.core = core;
  // Raumprogramm: Glanzstücke zuerst, dann nach Art
  const target = ROOMS[p.size][0] + R.int(ROOMS[p.size][1] - ROOMS[p.size][0] + 1);
  const program = [];
  if (ctx.sp.has('pillared_hall') && !core.grand) program.push('pillared');
  if (ctx.sp.has('chasm_bridge')) program.push('chasm');
  if (ctx.sp.has('statue_gallery')) program.push('statues');
  if (ctx.sp.has('cistern')) program.push('cistern');
  if (ctx.sp.has('forge')) program.push('forge');
  if (ctx.sp.has('portal')) program.push('portal');
  if (ctx.sp.has('pit_corridor')) program.push('pitcorr');
  if (ctx.sp.has('fighting_pit') && PIT_ARCH.has(p.archetype)) program.push('fightpit');
  for (const q of A.program) program.push(q);
  grow(ctx, program, target);
  for (const sp of ['pillared', 'chasm', 'statues', 'cistern', 'forge', 'portal', 'pitcorr', 'fightpit']) {
    if (!program.includes(sp) || plan.regs.some((r) => r.set === { pillared: 'pillared_hall', chasm: 'chasm_bridge', statues: 'statue_gallery', pitcorr: 'pit_corridor', fightpit: 'fighting_pit' }[sp] || r.set === sp)) continue;
    for (const parent of shuffle(R, plan.rooms().filter((r) => r !== core.goal))) if (SPECIAL[sp](ctx, parent)) break;
  }
  // Ziel am weitesten vom Eingang
  if (A.goal && !core.goal) {
    const hops = plan.hops(core.entry.id);
    const deep = plan.rooms().filter((r) => r.purpose !== 'entry').sort((a, b) => hops[b.id] - hops[a.id]);
    for (const parent of deep.slice(0, 6)) {
      const g = addRoom(ctx, parent, A.goal, { modes: [['pass', 2], ['abut', 1], ['corr', 1]] });
      if (g) {
        core.goal = g;
        break;
      }
    }
  }
  // Rundwege und Geheimtüren
  const [lo, mid, hi] = LOOPS[p.connectivity];
  const wantLoops = [lo, mid, hi][si] + (ctx.sp.has('chasm_bridge') || ctx.sp.has('pit_corridor') ? 1 : 0);
  addLoops(ctx, wantLoops);
  addSecrets(ctx);
  naturalize(ctx);
  // Szene
  const scene = planToScene(plan, o);
  if (core.entry.natural) ctx.caveMouth = caveMouth(ctx, scene);
  const sizeOf = (t, v = 0) => ownSize(t, v) || o.size(t) || [60, 60];
  const d = new Dresser(plan, scene, o, R, sizeOf);
  ctx.scene = scene;
  ctx.d = d;
  ctx.sizeOf = sizeOf;
  // Bereiche, die später Wasser bekommen (überfluteter Flügel), vor dem Einrichten festlegen
  if (ctx.sp.has('flooded_wing') || p.water === 'flooded') markFlooded(ctx);
  dressAll(ctx);
  ruinPass(ctx);
  waterPass(ctx);
  lightPass(ctx);
  plan.crop = cropScene(scene, 2);
  // Prüfen
  const spOk = p.set_pieces.every((sp) => !SP_MARK[sp] || (sp === 'fighting_pit' && !PIT_ARCH.has(p.archetype)) || scene.objects.some((ob) => ob.t === SP_MARK[sp]));
  const ok = spOk && sceneOk(scene) && plan.components() === 1 && sceneReachable(scene) && plan.rooms().length >= ROOMS[p.size][0] - 1 && plan.loops() >= (p.connectivity === 'looping' ? Math.max(1, wantLoops - 1) : p.connectivity === 'hub' ? 1 : 0);
  return { ok, scene, plan, score: plan.rooms().length + plan.loops() * 2 - (plan.components() - 1) * 50 + (spOk ? 20 : 0) };
}

// --- Bausteine des Grundrisses ---------------------------------------------------------------------------------------

/** Form längs/quer zur Achse dir: across = quer, along = längs. */
const axisSpec = (ctx, kind, across, along, side) => (ctx.dir % 2 === 0 ? shape(ctx.R, kind, across, along, side) : shape(ctx.R, kind, along, across, side));

/** Ersten Raum an den Rand gegenüber der Laufrichtung setzen. */
function placeStart(ctx, spec, purpose, props = {}) {
  const { plan, R, dir } = ctx;
  for (let tries = 0; tries < 40; tries++) {
    const spread = tries / 40;
    let x;
    let y;
    const jx = Math.round((R.R() - 0.5) * plan.cols * (0.3 + spread * 0.5));
    const jy = Math.round((R.R() - 0.5) * plan.rows * (0.3 + spread * 0.5));
    if (dir === 0) (x = ((plan.cols - spec.w) >> 1) + jx), (y = plan.rows - 2 - spec.h - R.int(3));
    else if (dir === 2) (x = ((plan.cols - spec.w) >> 1) + jx), (y = 2 + R.int(3));
    else if (dir === 1) (x = 2 + R.int(3)), (y = ((plan.rows - spec.h) >> 1) + jy);
    else (x = plan.cols - 2 - spec.w - R.int(3)), (y = ((plan.rows - spec.h) >> 1) + jy);
    const sh = { rects: (spec.rects || []).map((r) => ({ ...r, x: r.x + x, y: r.y + y })), circle: spec.circle ? { ...spec.circle, cx: spec.circle.cx + x, cy: spec.circle.cy + y } : null };
    const cells = plan.cellsOf(sh);
    if (!cells || !plan.canPlace(cells)) continue;
    return plan.add('room', sh, { purpose, depth: 0, floor: PURPOSE[purpose]?.floor || ctx.floor, ...props });
  }
  return null;
}

/** Türart für eine Verbindung: where = abut | end (Gangende) | pass. */
function doorType(ctx, where) {
  const { R, A } = ctx;
  if (where === 'end' && R.R() < (ctx.p.archetype === 'mine' || ctx.p.archetype === 'lair' ? 0.8 : 0.55)) return 'open';
  const t = weighted(R, A.doors);
  if (where === 'pass' && t === 'arch') return 'open';
  return t;
}

/** Anbau mit Verbindung: Raum mit Zweck purpose an parent; opts: { modes, dirs, center, spec, wid, type, len, jog } */
function addRoom(ctx, parent, purpose, opts = {}) {
  const { R, plan } = ctx;
  const P = PURPOSE[purpose] || { size: 'small' };
  for (let tries = 0; tries < (opts.tries || 10); tries++) {
    const shrink = 1 - tries * 0.06;
    const [w, h] = opts.size ? opts.size : pickSize(R, P.size, ctx.scale * shrink);
    const kinds = !P.shapes || R.R() < 0.3 ? [['rect', 5], ['L', 2], ['T', 1], ['cross', 0.6], ['chamfer', 1]] : P.shapes;
    const spec = opts.spec || shape(R, opts.shape || weighted(R, kinds), w, h, R.int(4));
    let mode = opts.mode || weighted(R, opts.modes || ctx.A.modes);
    // Rundräume grenzen nie direkt an: der Bogen träfe die gerade Wand nicht
    if (mode === 'abut' && (spec.circle || parent.circle)) mode = 'pass';
    let type = opts.type || (mode === 'abut' ? doorType(ctx, 'abut') : mode === 'pass' ? doorType(ctx, 'pass') : doorType(ctx, 'end'));
    let wid = opts.wid || (mode === 'corr' ? 2 : type === 'gate' || type === 'wide' ? 2 : 1);
    if (type === 'gate' && wid < 2) type = 'door';
    const res = attach(plan, parent, spec, {
      mode, wid, dirs: opts.dirs, center: opts.center,
      len: opts.len ?? (mode === 'corr' ? 2 + R.int(3 + ctx.si * 2) : 1),
      jog: opts.jog ?? (mode === 'corr' && R.R() < 0.35 ? 2 + R.int(3) : 0),
      props: { purpose, floor: P.floor || ctx.A.roomFloor || ctx.floor },
    });
    if (!res) continue;
    res.reg.depth = (parent.depth ?? 0) + 1;
    res.reg.parent = parent.id;
    if (res.conn) (res.conn.depth = parent.depth ?? 0), (res.conn.floor = parent.kind === 'room' ? (ctx.floor === 'earth' ? 'earth' : 'stone') : parent.floor);
    // Gang: je Ende eigene Tür; Durchlass: eine Tür, das andere Ende offen
    let t1 = type;
    let t2 = 'open';
    if (mode === 'corr') {
      t1 = type;
      t2 = opts.type2 || doorType(ctx, 'end');
      if (t1 === 'gate' && wid !== 2) t1 = 'door';
    } else if (mode === 'pass' && R.R() < 0.5) [t1, t2] = ['open', type];
    if (mode === 'corr' && (t1 === 'arch' || t1 === 'wide')) t1 = 'open';
    if (mode === 'corr' && (t2 === 'arch' || t2 === 'wide')) t2 = 'open';
    connect(plan, res, t1, t2);
    res.reg.inLink = plan.links[plan.links.length - 1];
    res.reg.mode = mode;
    ctx.last = res;
    return res.reg;
  }
  return null;
}

/** Spiegelpaar: Raum purpose an parent quer zur Achse, dann gespiegelt auf der anderen Seite. */
function pair(ctx, parent, purpose, opts = {}) {
  const { plan, R, dir } = ctx;
  const side = dir % 2 === 0 ? [1, 3] : [0, 2];
  const a = addRoom(ctx, parent, purpose, { ...opts, dirs: [side[R.int(2)]] });
  if (!a) return [];
  const res = ctx.last;
  const vert = dir % 2 === 0;
  const m = mirrorAttach(plan, res, vert ? parent.box.cx : parent.box.cy, vert);
  if (!m) return [a];
  m.reg.purpose = purpose;
  m.reg.depth = a.depth;
  m.reg.parent = parent.id;
  m.reg.floor = a.floor;
  if (m.conn) m.conn.floor = res.conn.floor;
  const ls = plan.links.slice(-(res.conn ? 2 : 1));
  connect(plan, m, ls[0].type, ls[1]?.type || 'open');
  m.reg.inLink = plan.links[plan.links.length - 1];
  m.reg.mode = a.mode;
  a.twin = m.reg.id;
  m.reg.twin = a.id;
  return [a, m.reg];
}

// --- Kerne je Art ----------------------------------------------------------------------------------------------------

const even = (n) => Math.max(2, Math.round(n / 2) * 2);
const CORES = {
  temple(ctx) {
    const { R, dir } = ctx;
    const s = ctx.scale;
    const entry = placeStart(ctx, axisSpec(ctx, 'rect', even(6 * s), 5), 'entry');
    if (!entry) return null;
    const across = even((8 + R.int(3)) * s);
    const narthex = addRoom(ctx, entry, 'narthex', { dirs: [dir], center: true, spec: axisSpec(ctx, 'rect', across + 2, 4), mode: R.R() < 0.5 ? 'pass' : 'corr', len: 3, wid: 2, type: 'gate' });
    if (!narthex) return null;
    const grand = ctx.sp.has('pillared_hall');
    const nave = addRoom(ctx, narthex, 'nave', { dirs: [dir], center: true, spec: axisSpec(ctx, 'rect', across + (grand ? 2 : 0), Math.round((13 + R.int(4)) * s) + (grand ? 3 : 0)), mode: 'abut', wid: 2, type: R.R() < 0.6 ? 'gate' : 'wide' });
    if (!nave) return null;
    nave.grand = grand;
    const sanctum = addRoom(ctx, nave, 'sanctum', { dirs: [dir], center: true, spec: axisSpec(ctx, 'apse', even(7 * s), Math.round(7 * s), dir), mode: R.R() < 0.6 ? 'pass' : 'abut', wid: 2, type: R.R() < 0.5 ? 'wide' : 'gate' });
    pair(ctx, nave, 'chapel', { mode: R.R() < 0.5 ? 'pass' : 'abut', size: [4 + R.int(2), 4 + R.int(2)], shape: 'rect' });
    if (ctx.si > 0) pair(ctx, narthex, R.R() < 0.5 ? 'guard' : 'sacristy', { mode: 'abut', size: [4, 4], shape: 'rect' });
    return { entry, goal: sanctum, hub: nave, grand };
  },
  fortress(ctx) {
    const { R, dir } = ctx;
    const s = ctx.scale;
    const entry = placeStart(ctx, axisSpec(ctx, 'rect', 6, 5), 'entry', { gate: true });
    if (!entry) return null;
    // Torweg mit Wachstuben links und rechts, dahinter der Hof bzw. die große Halle
    const hall = addRoom(ctx, entry, 'hall', { dirs: [dir], center: true, spec: axisSpec(ctx, 'rect', even((12 + R.int(3)) * s), Math.round((10 + R.int(3)) * s)), mode: 'corr', len: 5, jog: 0, wid: 2, type: 'gate', type2: 'door' });
    if (!hall) return null;
    const gateway = ctx.last.conn;
    gateway.purpose = 'gateway';
    gateway.floor = 'cobble';
    pair(ctx, gateway, 'guard', { mode: 'abut', size: [4, 4], shape: 'rect', type: 'door' });
    if (ctx.si > 0) pair(ctx, hall, 'barracks', { mode: R.R() < 0.5 ? 'abut' : 'pass' });
    return { entry, hub: hall, grand: ctx.sp.has('pillared_hall') && (hall.grand = true) };
  },
  lair(ctx) {
    const { R, dir } = ctx;
    const s = ctx.scale;
    const entry = placeStart(ctx, shape(R, 'chamfer', 6, 6), 'entry', { floor: 'earth' });
    if (!entry) return null;
    const den = addRoom(ctx, entry, 'den', { dirs: [dir, (dir + 1) % 4, (dir + 3) % 4], spec: shape(R, R.R() < 0.6 ? 'chamfer' : 'circle', Math.round((11 + R.int(3)) * s), Math.round((10 + R.int(3)) * s)), mode: 'corr', len: 4 + R.int(4), jog: 2 + R.int(3) });
    if (!den) return null;
    den.great = true;
    return { entry, hub: den };
  },
  vault(ctx) {
    const { R, dir } = ctx;
    const s = ctx.scale;
    const entry = placeStart(ctx, axisSpec(ctx, 'rect', 6, 5), 'entry');
    if (!entry) return null;
    const hall = addRoom(ctx, entry, 'guardhall', { dirs: [dir], center: true, spec: axisSpec(ctx, 'chamfer', even(9 * s), Math.round(8 * s)), mode: 'pass', wid: 2, type: 'locked' });
    if (!hall) return null;
    const traps = addRoom(ctx, hall, 'traps', { dirs: [dir], center: true, spec: axisSpec(ctx, 'rect', 3, Math.round((9 + R.int(3)) * s)), mode: 'abut', wid: 1, type: 'door' });
    if (!traps) return null;
    const ante = addRoom(ctx, traps, 'ante', { dirs: [dir], center: true, spec: axisSpec(ctx, 'rect', 6, 4), mode: 'abut', wid: 1, type: 'door' });
    if (!ante) return null;
    const vault = addRoom(ctx, ante, 'vault', { dirs: [dir], center: true, spec: R.R() < 0.5 ? shape(R, 'circle', 8, 8) : axisSpec(ctx, 'chamfer', 8, 8), mode: 'pass', wid: 2, type: 'gate', tries: 14 });
    if (!vault) return null;
    pair(ctx, hall, 'guard', { mode: 'abut', size: [4, 5], shape: 'rect', type: 'door' });
    return { entry, goal: vault, hub: hall };
  },
  mine(ctx) {
    const { R, dir } = ctx;
    const s = ctx.scale;
    const entry = placeStart(ctx, shape(R, 'rect', 6, 6), 'lift', { floor: 'earth' });
    if (!entry) return null;
    const junction = addRoom(ctx, entry, 'junction', { dirs: [dir], spec: shape(R, 'chamfer', 7, 7), mode: 'corr', len: Math.round((8 + R.int(5)) * s), jog: R.R() < 0.6 ? 2 + R.int(3) : 0, type: 'open', type2: 'open' });
    if (!junction) return null;
    const ls = ctx.last.conn;
    ls.purpose = 'gallery';
    return { entry, hub: junction };
  },
  palace(ctx) {
    const { R, dir } = ctx;
    const s = ctx.scale;
    const entry = placeStart(ctx, axisSpec(ctx, 'rect', 8, 5), 'entry');
    if (!entry) return null;
    const across = even((10 + R.int(3)) * s);
    const ante = addRoom(ctx, entry, 'audience', { dirs: [dir], center: true, spec: axisSpec(ctx, 'rect', across - 2, 6), mode: 'corr', len: 3, wid: 2, type: 'gate', type2: 'open' });
    if (!ante) return null;
    const throne = addRoom(ctx, ante, 'throne', { dirs: [dir], center: true, spec: axisSpec(ctx, R.R() < 0.4 ? 'apse' : 'rect', across + 2, Math.round((14 + R.int(4)) * s), dir), mode: 'abut', wid: 2, type: 'gate' });
    if (!throne) return null;
    throne.grand = true;
    // hinter dem Thron: Gemach des Herrschers, durch eine Geheimtür
    const priv = addRoom(ctx, throne, 'quarters', { dirs: [dir, (dir + 1) % 4, (dir + 3) % 4], size: [6, 5], shape: 'rect', mode: 'pass', type: 'secret', tries: 6 });
    if (priv) priv.royal = true;
    pair(ctx, ante, 'guard', { mode: 'abut', size: [4, 4], shape: 'rect', type: 'door' });
    pair(ctx, throne, 'quarters', { mode: 'abut', size: [5, 5], shape: 'rect', type: 'door' });
    return { entry, goal: throne, hub: throne, grand: true };
  },
};

/** Anbauen bis zur Zielzahl: Elternraum nach Art der Wege. */
function grow(ctx, program, target) {
  const { plan, R, p, core } = ctx;
  const queue = [...program];
  let chain = core.goal || core.hub || core.entry;
  let guard = 0;
  while (plan.rooms().length < target && guard++ < 160) {
    const purpose = queue.length ? queue.shift() : weighted(R, [['storage', 2], ['guard', 1], ['quarters', 1], ['cells', 0.5]]);
    const rooms = plan.rooms();
    const corrs = plan.regs.filter((r) => r.kind === 'corr' && r.cells.length >= 6);
    let placed = null;
    for (let tries = 0; tries < 8 && !placed; tries++) {
      let parent;
      if (p.connectivity === 'linear') parent = R.R() < 0.8 && chain !== core.goal ? chain : R.pick(rooms.filter((r) => r !== core.goal));
      else if (p.connectivity === 'hub' && core.hub && plan.neighbours(core.hub.id).length < 6 && R.R() < 0.65) parent = core.hub;
      else if (corrs.length && R.R() < 0.22) parent = R.pick(corrs);
      else {
        // tiefere Räume etwas bevorzugt, Eingang selten
        const w = rooms.map((r) => [r, r === core.goal ? 0.05 : r.purpose === 'entry' ? 0.3 : 1 + (r.depth || 0) * 0.3 + (r === core.hub ? 1 : 0)]);
        parent = weighted(R, w);
      }
      if (!parent) continue;
      placed = SPECIAL[purpose] ? SPECIAL[purpose](ctx, parent) : addRoom(ctx, parent, purpose);
    }
    if (placed) {
      if (p.connectivity === 'linear' && (placed.depth || 0) >= (chain.depth || 0)) chain = placed;
    }
  }
}

/** Glanzstücke als Räume besonderer Form. */
const SPECIAL = {
  pillared: (ctx, parent) => {
    const r = addRoom(ctx, parent, 'hall', { spec: shape(ctx.R, 'rect', even(10 * ctx.scale), Math.round(15 * ctx.scale)), modes: [['pass', 2], ['abut', 1]], wid: 2, type: 'gate', tries: 6 });
    if (r) (r.grand = true), (r.set = 'pillared_hall');
    return r;
  },
  chasm: (ctx, parent) => {
    const r = addRoom(ctx, parent, 'chasm', { spec: shape(ctx.R, 'rect', Math.round((11 + ctx.R.int(3)) * ctx.scale), Math.round((10 + ctx.R.int(3)) * ctx.scale)), modes: [['pass', 2], ['corr', 1]], tries: 6 });
    if (r) r.set = 'chasm_bridge';
    return r;
  },
  statues: (ctx, parent) => {
    const len = Math.round((12 + ctx.R.int(4)) * ctx.scale);
    const r = addRoom(ctx, parent, 'gallery', { spec: ctx.R.R() < 0.5 ? shape(ctx.R, 'rect', 5, len) : shape(ctx.R, 'rect', len, 5), modes: [['pass', 2], ['abut', 1]], tries: 6 });
    if (r) r.set = 'statue_gallery';
    return r;
  },
  cistern: (ctx, parent) => {
    const r = addRoom(ctx, parent, 'cistern', { spec: shape(ctx.R, 'rect', even(11 * ctx.scale), even(10 * ctx.scale)), modes: [['pass', 2], ['corr', 1]], tries: 6 });
    if (r) r.set = 'cistern';
    return r;
  },
  forge: (ctx, parent) => {
    const r = addRoom(ctx, parent, 'forge', { spec: shape(ctx.R, ctx.R.R() < 0.5 ? 'rect' : 'L', Math.round(10 * ctx.scale), Math.round(8 * ctx.scale)), tries: 6 });
    if (r) r.set = 'forge';
    return r;
  },
  portal: (ctx, parent) => {
    const r = addRoom(ctx, parent, 'portal', { spec: shape(ctx.R, 'circle', 9 + ctx.si, 9 + ctx.si), modes: [['corr', 2], ['pass', 1]], tries: 6 });
    if (r) r.set = 'portal';
    return r;
  },
  pitcorr: (ctx, parent) => {
    const len = Math.round((10 + ctx.R.int(3)) * ctx.scale);
    const r = addRoom(ctx, parent, 'pitcorr', { spec: ctx.R.R() < 0.5 ? shape(ctx.R, 'rect', 3, len) : shape(ctx.R, 'rect', len, 3), modes: [['abut', 1], ['pass', 2]], wid: 1, type: 'door', tries: 12 });
    if (r) (r.set = 'pit_corridor'), (r.floor = 'stone');
    return r;
  },
  fightpit: (ctx, parent) => {
    // Kampfgrube 8–10 Felder, ringsum zwei Felder für Zuschauer, Wetttisch und Käfige
    const n = [8, 9, 10][ctx.si];
    const sz = n + 4 + ctx.R.int(2);
    const r = addRoom(ctx, parent, 'fightpit', { spec: shape(ctx.R, 'rect', sz, sz), modes: [['pass', 2], ['corr', 1]], wid: 2, type: 'gate', tries: 8 });
    if (r) (r.set = 'fighting_pit'), (r.pitN = n);
    return r;
  },
};

/** Rundwege: Gänge zwischen Räumen, die im Graphen weit, auf der Karte nah liegen. */
function addLoops(ctx, want) {
  const { plan, R } = ctx;
  let made = 0;
  const tried = new Set();
  for (let round = 0; round < 3 && made < want; round++) {
    const regs = plan.regs.filter((r) => r.kind === 'room' || (r.kind === 'corr' && r.cells.length >= 6));
    const cands = [];
    for (const a of regs) {
      const hops = plan.hops(a.id);
      for (const b of regs) {
        if (b.id <= a.id || hops[b.id] < 3 || tried.has(`${a.id}-${b.id}`)) continue;
        const gx = Math.max(0, Math.max(a.box.x, b.box.x) - Math.min(a.box.x + a.box.w, b.box.x + b.box.w));
        const gy = Math.max(0, Math.max(a.box.y, b.box.y) - Math.min(a.box.y + a.box.h, b.box.y + b.box.h));
        const gap = gx + gy;
        if (gap > 14 || gap < 2) continue;
        // Glanzstücke mit zwei Seiten (Schlucht, Fallengang) zuerst
        const bonus = (a.set === 'chasm_bridge' || a.set === 'pit_corridor' || b.set === 'chasm_bridge' || b.set === 'pit_corridor') && plan.neighbours(a.set ? a.id : b.id).length < 2 ? -20 : 0;
        cands.push([a, b, gap - hops[b.id] * 1.5 + bonus + R.rnd(0, 4)]);
      }
    }
    cands.sort((x, y) => x[2] - y[2]);
    for (const [a, b] of cands.slice(0, 16)) {
      if (made >= want) break;
      tried.add(`${a.id}-${b.id}`);
      const rt = route(plan, a, b, { maxLen: 30 });
      if (!rt || rt.len > 26) continue;
      const corr = plan.add('corr', { rects: rt.rects }, { floor: a.floor === 'earth' || b.floor === 'earth' ? 'earth' : 'stone', loop: true, depth: Math.min(a.depth ?? 0, b.depth ?? 0) });
      const t1 = doorType(ctx, 'end');
      const t2 = doorType(ctx, 'end');
      plan.link(a, corr, t1 === 'arch' || t1 === 'wide' ? 'open' : t1, blockEdge(rt.first[0], rt.first[1], rt.startK));
      plan.link(corr, b, t2 === 'arch' || t2 === 'wide' ? 'open' : t2, blockEdge(rt.last[0], rt.last[1], rt.endK));
      made++;
    }
  }
  return made;
}

/** Geheimtüren: bevorzugt an Abkürzungen (Rundwegen) und vor Schatzräumen. */
function addSecrets(ctx) {
  const { plan, R, p } = ctx;
  const [a, b] = SECRETS[p.size];
  let n = a + R.int(b - a + 1) + (p.archetype === 'vault' ? 1 : 0);
  n -= plan.links.filter((l) => l.type === 'secret').length;
  const loopLinks = shuffle(R, plan.links.filter((l) => plan.regs[l.b].loop || plan.regs[l.a].loop));
  const treasure = shuffle(R, plan.links.filter((l) => ['treasury', 'hoard', 'counting'].includes(plan.regs[l.b].purpose) && l.at));
  for (const l of [...loopLinks.slice(0, Math.ceil(n / 2) + 1), ...treasure]) {
    if (n <= 0) break;
    if (l.type === 'secret' || !l.at) continue;
    // nur eine Geheimtür je Gang
    const other = plan.links.find((q) => q !== l && q.type === 'secret' && (q.a === l.a || q.b === l.b || q.a === l.b || q.b === l.a));
    if (other) continue;
    l.type = 'secret';
    l.at = { ...l.at, w: 70 };
    n--;
  }
}

/**
 * Mine und Versteck: Stollen und Höhlenkammern sind natürlich (Höhlenboden statt Mauern). Wo sie an gebaute Räume
 * grenzen, braucht die Mauer eine Tür.
 */
function naturalize(ctx) {
  const { plan, p, R, core } = ctx;
  const nat = (r) => {
    if (p.archetype === 'mine') return r.kind !== 'room' || ['ore', 'junction'].includes(r.purpose);
    if (p.archetype === 'lair') return r.kind === 'room' ? ['den', 'midden', 'hoard', 'entry'].includes(r.purpose) : null;
    return false;
  };
  for (const r of plan.regs) r.natural = nat(r);
  if (p.archetype === 'lair') {
    // Gänge zwischen Höhlen sind Höhle; sonst meist gemauert
    for (const r of plan.regs) {
      if (r.natural !== null) continue;
      const nb = plan.neighbours(r.id).map((j) => plan.regs[j]);
      r.natural = nb.every((q) => q.natural === true || q.kind !== 'room') ? true : nb.some((q) => q.natural === true) && R.R() < 0.5;
    }
  }
  for (const r of plan.regs) r.natural = !!r.natural;
  settleNatural(plan);
}

/** Höhlenmund: Tunnel vom natürlichen Eingang bis an den Kartenrand (gegen die Laufrichtung). */
function caveMouth(ctx, scene) {
  const { plan, core, dir, R } = ctx;
  const b = core.entry.box;
  const [dx, dy] = DIRS[(dir + 2) % 4];
  const sx = b.cx * C;
  const sy = b.cy * C;
  const far = dx ? (dx > 0 ? plan.cols * C - sx : sx) : dy > 0 ? plan.rows * C - sy : sy;
  const pts = [];
  for (let t = 0; t <= far + 40; t += 110) pts.push([Math.round(sx + dx * t + (t > 0 ? -dy * R.rnd(-25, 25) : 0)), Math.round(sy + dy * t + (t > 0 ? dx * R.rnd(-25, 25) : 0))]);
  const reach = Math.max(b.w, b.h) * C * 0.5 + 60;
  if (!pts.every(([x, y]) => Math.hypot(x - sx, y - sy) < reach || rockClear(plan, x, y, 80))) return false;
  scene.cave.push({ k: 'brush', r: 62, pts });
  return true;
}

// --- Einrichtung -----------------------------------------------------------------------------------------------------

/** Wandstellen einer Seite, nach Nähe zur Mitte der Seite sortiert. */
function sideSpots(ctx, reg, k) {
  const r = mainRect(reg);
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  return ctx.d.wallSpots(reg).filter((s) => s.k === k).sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy));
}

/** Einrichtung je Zweck: f(ctx, reg). */
const DRESS = {
  entry(ctx, reg) {
    const { d } = ctx;
    const k = farSide(ctx, reg);
    // Treppe nach oben (zur Oberfläche) an die Wand gegenüber dem Ausgang
    const st = ctx.p.archetype === 'mine' || (reg.natural && ctx.caveMouth) ? null : wallMid(ctx, reg, k, 7 + 70);
    if (st && !d.put(reg, 'stairs', st.x, st.y, st.rot, { margin: 2 })) d.put(reg, 'spiral', st.x, st.y, 0, { margin: 2 });
    if (ctx.p.archetype !== 'lair') cornerFill(ctx, reg, ['statue', 'urns', 'torch'], 2);
    if (reg.gate) cornerFill(ctx, reg, ['barrel', 'crate', 'weaponRack'], 2);
  },
  lift(ctx, reg) {
    const { d } = ctx;
    const r = mainRect(reg);
    d.near(reg, 'shaft', r.x + r.w / 2, r.y + r.h / 2, 0, { v: 1, rug: true, flat: true });
    d.put(reg, 'ropeCoil', r.x + r.w / 2 + 95, r.y + r.h / 2 - 60, 0);
    cornerFill(ctx, reg, ['crate', 'barrel', 'mineCart', 'lantern', 'sack'], 4);
  },
  narthex(ctx, reg) {
    const { d } = ctx;
    const r = mainRect(reg);
    // Weihwasserbecken seitlich, Statuen in die Ecken, Bänke an die Wände
    const long = r.w >= r.h;
    for (const s of [-1, 1]) d.put(reg, 'fountain', r.x + r.w / 2 + (long ? s * r.w * 0.3 : 0), r.y + r.h / 2 + (long ? 0 : s * r.h * 0.3), 0, { s: 0.5 });
    cornerFill(ctx, reg, ['statue', 'statue', 'candelabra', 'urns'], 4);
    d.alongWalls(reg, 'bench', 2);
    wallTorches(ctx, reg, 8, 2);
  },
  nave(ctx, reg) {
    if (!focal(ctx, reg, 'altar', { extra: [['candelabra', -95, 0], ['candelabra', 95, 0]] })) {
      // Durchgang zum Chor: Statuen und Feuerschalen zu beiden Seiten
      const k = farSide(ctx, reg);
      const at = wallMid(ctx, reg, k, 60);
      if (at) for (const s of [-1, 1]) (ctx.d.put(reg, 'statue', at.x - at.ny * s * 150, at.y + at.nx * s * 150, at.rot), ctx.d.put(reg, 'torch', at.x - at.ny * s * 100 + at.nx * 60, at.y + at.nx * s * 100 + at.ny * 60, 0));
    }
    pillarRows(ctx, reg, { inset: 2, step: reg.grand ? 3 : 4, skipEnd: 3, broken: ctx.p.ruin * 0.08 });
    if (reg.grand && ctx.R.R() < 0.6) runner(ctx, reg, 4);
    else rows(ctx, reg, 'pew', { gapY: 34, margin: 175, max: 10 });
    ctx.d.alongWalls(reg, 'statue', 2);
    wallTorches(ctx, reg, 8, 6);
  },
  sanctum(ctx, reg) {
    const f = focal(ctx, reg, 'altar', { extra: [['candles', -50, 18], ['urns', 80, 2]] });
    const r = mainRect(reg);
    if (!f) {
      const dz = ctx.d.near(reg, 'dais', r.x + r.w / 2, r.y + r.h / 2, 0, { v: 7, rug: true });
      if (dz) ctx.d.near(reg, 'altar', dz.x, dz.y, ctx.dir % 2 ? 90 : 0, {}, 60);
      for (const s of [-1, 1]) ctx.d.put(reg, 'candelabra', r.x + r.w / 2 + s * 120, r.y + r.h / 2 + s * 40, 0);
    }
    if (ctx.p.inhabitants === 'cult') ctx.d.put(reg, 'magicCircle', r.x + r.w / 2, r.y + r.h / 2, 0, { rug: true });
    else ctx.d.put(reg, 'glyph', r.x + r.w / 2, r.y + r.h / 2, 0, { rug: true });
    ctx.d.alongWalls(reg, 'statue', 2);
  },
  chapel(ctx, reg) {
    focal(ctx, reg, ctx.R.R() < 0.5 ? 'altar' : 'shrine', { dais: false, flank: 'candelabra' });
    ctx.d.theme(reg, { wall: [['urns', 0.3]], corner: [['candles', 0.4]], center: [['pew', 0.6, { max: 4 }]] });
  },
  hall(ctx, reg) {
    if (reg.grand) {
      focal(ctx, reg, 'throne', { extra: [['wallBanner', -120, -40], ['wallBanner', 120, -40]] });
      runner(ctx, reg, 5);
      pillarRows(ctx, reg, { inset: 2, step: 3, skipEnd: 3, broken: ctx.p.ruin * 0.08 });
      ctx.d.alongWalls(reg, 'wallBanner', 4, { depth: 22, gap: -8 });
    } else {
      rows(ctx, reg, 'longTable', { margin: 150, gapX: 60, gapY: 90, max: 3, with: ['bench', 2] });
      ctx.d.alongWalls(reg, 'wallBanner', 3, { depth: 22, gap: -8 });
      ctx.d.alongWalls(reg, 'weaponRack', 2);
      cornerFill(ctx, reg, ['barrel', 'crate', 'torch'], 3);
    }
    wallTorches(ctx, reg, 8, 6);
  },
  throne(ctx, reg) {
    focal(ctx, reg, 'throne', { extra: [['wallBanner', -130, -40], ['wallBanner', 130, -40], ['chest', 120, 10]] });
    runner(ctx, reg, 5);
    pillarRows(ctx, reg, { inset: 2, step: 3, skipEnd: 3, broken: ctx.p.ruin * 0.08 });
    ctx.d.alongWalls(reg, 'wallBanner', 4, { depth: 22, gap: -8 });
    ctx.d.alongWalls(reg, 'statue', 2);
    wallTorches(ctx, reg, 8, 6);
  },
  audience(ctx, reg) {
    runner(ctx, reg, 1);
    pillarRows(ctx, reg, { inset: 1, step: 3, skipEnd: 0 });
    ctx.d.alongWalls(reg, 'bench', 3);
    ctx.d.alongWalls(reg, 'statue', 2);
    cornerFill(ctx, reg, ['candelabra', 'urns', 'torch'], 3);
  },
  guard(ctx, reg) {
    ctx.d.theme(reg, { wall: [['weaponRack', 0.5, { min: 1, max: 2 }], ['bunk', 0.3, { max: 2 }]], corner: [['barrel', 0.4], ['crate', 0.3]], center: [['tableSquare', 0.3, { min: 1, max: 1, with: ['stool', 3] }], ['torch', 0.1, { max: 1 }]] });
  },
  guardhall(ctx, reg) {
    DRESS.guard(ctx, reg);
    pillarRows(ctx, reg, { inset: 2, step: 4 });
    ctx.d.alongWalls(reg, 'statue', 2);
  },
  barracks(ctx, reg) {
    if (ctx.p.inhabitants === 'tribe') ctx.d.theme(reg, { wall: [['bedroll', 1.4, { min: 3 }], ['weaponRack', 0.3]], corner: [['crate', 0.4], ['sack', 0.4]], center: [['cookfire', 0.1, { max: 1 }]] });
    else ctx.d.theme(reg, 'barracks');
  },
  storage(ctx, reg) {
    ctx.d.theme(reg, 'storage', 0.8);
  },
  sacristy(ctx, reg) {
    ctx.d.theme(reg, { wall: [['wardrobe', 0.6, { max: 2 }], ['shelf', 0.5]], corner: [['chest', 0.6], ['candles', 0.3]], center: [] });
  },
  armory(ctx, reg) {
    ctx.d.theme(reg, { wall: [['weaponRack', 1.2, { min: 2 }], ['shelf', 0.3]], corner: [['crate', 0.6], ['chest', 0.4], ['barrel', 0.3]], center: [['dummy', 0.15, { max: 1 }], ['tableSquare', 0.1, { max: 1 }]] });
  },
  mess(ctx, reg) {
    rows(ctx, reg, 'longTable', { margin: 120, gapX: 60, gapY: 80, max: 4, with: ['bench', 2] });
    ctx.d.theme(reg, { wall: [['fireplace', 0, { fix: 1 }], ['barrelRack', 0.3]], corner: [['barrel', 0.4]], center: [] });
  },
  refectory(ctx, reg) {
    DRESS.mess(ctx, reg);
  },
  feast(ctx, reg) {
    focal(ctx, reg, 'throne', { dais: true, flank: 'torch' });
    rows(ctx, reg, 'longTable', { margin: 140, gapX: 70, gapY: 90, max: 4, with: ['bench', 2] });
    ctx.d.alongWalls(reg, 'wallBanner', 4, { depth: 22, gap: -8 });
    ctx.d.theme(reg, { wall: [['fireplace', 0, { fix: 1 }]], corner: [['barrel', 0.3]], center: [] });
  },
  kitchen(ctx, reg) {
    ctx.d.theme(reg, 'kitchen');
  },
  library(ctx, reg) {
    ctx.d.theme(reg, 'library');
  },
  quarters(ctx, reg) {
    ctx.d.theme(reg, reg.royal ? { wall: [['bed', 0, { fix: 1 }], ['wardrobe', 0.4, { max: 2 }], ['desk', 0, { fix: 1, with: ['chair', 1] }], ['candelabra', 0.3, { max: 2 }]], corner: [['chest', 0.6], ['armchair', 0.3]], center: [], rug: [['rug', 0, { fix: 1 }]] } : 'bedroom');
    if (reg.royal) cornerFill(ctx, reg, ['treasure', 'chest'], 2);
  },
  crypt(ctx, reg) {
    ctx.d.theme(reg, 'crypt');
    ctx.d.alongWalls(reg, 'loculi', 3, { depth: 36, gap: -16, v: ctx.R.int(3) });
  },
  ossuary(ctx, reg) {
    ctx.d.alongWalls(reg, 'boneWall', 4, { depth: 40, gap: -6, v: ctx.R.int(3) });
    cornerFill(ctx, reg, ['skulls', 'bonePile', 'candles'], 3);
  },
  treasury(ctx, reg) {
    const r = mainRect(reg);
    ctx.d.near(reg, 'treasure', r.x + r.w / 2, r.y + r.h / 2, 0);
    cornerFill(ctx, reg, ['chest', 'chest', 'urns', 'treasure', 'amphorae'], 4);
    strew(ctx, reg, 'plate', 1);
  },
  vault(ctx, reg) {
    const r = mainRect(reg);
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    ctx.d.put(reg, 'dais', cx, cy, 0, { v: 7, rug: true });
    ctx.d.put(reg, 'treasure', cx, cy, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283 + 0.4;
      ctx.d.put(reg, i % 3 === 2 ? 'urns' : 'chest', cx + Math.cos(a) * 165, cy + Math.sin(a) * 165, (a * 180) / Math.PI + 90);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.283 + 0.785;
      ctx.d.put(reg, 'statue', cx + Math.cos(a) * (Math.min(r.w, r.h) / 2 - 60), cy + Math.sin(a) * (Math.min(r.w, r.h) / 2 - 60), (a * 180) / Math.PI + 90);
    }
  },
  hoard(ctx, reg) {
    const r = mainRect(reg);
    // Diebe horten ihre Beute in Truhen, sonst liegt hier das Nest der Bestie
    ctx.d.near(reg, ctx.p.inhabitants === 'thieves' ? 'chest' : 'nest', r.x + r.w / 2 + 40, r.y + r.h / 2 + 30, ctx.R.rnd(0, 360));
    ctx.d.near(reg, 'treasure', r.x + r.w / 2, r.y + r.h / 2, 0);
    cornerFill(ctx, reg, ['chest', 'treasure', 'skulls', 'bonePile'], 4);
  },
  ante(ctx, reg) {
    ctx.d.alongWalls(reg, 'statue', 2);
    strew(ctx, reg, 'glyph', 1);
    cornerFill(ctx, reg, ['urns', 'candelabra'], 2);
  },
  traps(ctx, reg) {
    trapRun(ctx, reg);
  },
  pitcorr(ctx, reg) {
    trapRun(ctx, reg, true);
  },
  cells(ctx, reg) {
    prisonBlock(ctx, reg);
  },
  torture(ctx, reg) {
    ctx.d.theme(reg, { wall: [['chains', 0.8, { min: 1 }], ['weaponRack', 0.2, { max: 1 }]], corner: [['bones', 0.3], ['cage', 0.3, { max: 1 }]], center: [['rack', 0, { fix: 1 }], ['torch', 0, { fix: 1 }]], rug: [['puddle', 0.1, { max: 1 }]] });
  },
  well(ctx, reg) {
    const r = mainRect(reg);
    ctx.d.near(reg, ctx.p.archetype === 'palace' || ctx.p.archetype === 'temple' ? 'fountain' : 'well', r.x + r.w / 2, r.y + r.h / 2, 0);
    cornerFill(ctx, reg, ['barrel', 'amphorae', 'baskets'], 2);
  },
  lab(ctx, reg) {
    ctx.d.theme(reg, { wall: [['alchemyTable', 0, { fix: 1 }], ['bookshelf', 0.5, { min: 1 }], ['shelf', 0.4]], corner: [['amphorae', 0.3], ['candles', 0.4]], center: [['cauldron', 0, { fix: 1 }]], rug: [['magicCircle', 0.1, { max: 1 }]] });
  },
  war(ctx, reg) {
    ctx.d.theme(reg, { wall: [['bookshelf', 0.4], ['weaponRack', 0.3], ['wallBanner', 0.3]], corner: [['chest', 0.4]], center: [['mapTable', 0, { fix: 1 }]] });
  },
  den(ctx, reg) {
    const inh = ctx.p.inhabitants;
    const r = mainRect(reg);
    if (inh === 'beast') {
      ctx.d.near(reg, 'nest', r.x + r.w / 2, r.y + r.h / 2, ctx.R.rnd(0, 360));
      cornerFill(ctx, reg, ['bonePile', 'skulls', 'rubble'], 4);
      strew(ctx, reg, 'bones', 3);
    } else if (inh === 'thieves') {
      // Diebesversteck: Tisch mit Hockern (Würfelrunde), Schlafplätze, Beute in Truhen, Laternen statt Feuer
      const t = ctx.d.near(reg, 'tableSquare', r.x + r.w / 2, r.y + r.h / 2, 0, {}, 120);
      if (t) for (let i = 0; i < 3; i++) ctx.d.near(reg, 'stool', t.x + Math.cos(i * 2.1) * 72, t.y + Math.sin(i * 2.1) * 72, 0, { margin: 4 }, 24);
      const beds = ctx.d.alongWalls(reg, 'bedroll', reg.great ? 4 : 2);
      if (beds.length < 2) ctx.d.scatter(reg, 'bedroll', 2 - beds.length, { margin: 10 });
      cornerFill(ctx, reg, ['chest', 'crateStack', 'barrel', 'sack'], 3);
      ctx.d.scatter(reg, 'lantern', 1, { margin: 20 });
      if (reg.great) ctx.d.alongWalls(reg, 'weaponRack', 1);
    } else {
      ctx.d.near(reg, reg.great ? 'campfire' : 'cookfire', r.x + r.w / 2, r.y + r.h / 2, 0);
      if (reg.great && inh === 'tribe') for (let i = 0; i < 2; i++) ctx.d.alongWalls(reg, 'tent', 1, { gap: 10 });
      ctx.d.alongWalls(reg, 'bedroll', reg.great ? 5 : 3);
      if (inh === 'tribe' && reg.inLink?.at) {
        const l = reg.inLink;
        const nx = -Math.sin(l.at.a);
        const ny = Math.cos(l.at.a);
        for (const sg of [1, -1]) if (ctx.d.inReg(reg, l.at.x + nx * sg * 110, l.at.y + ny * sg * 110, 20)) ctx.d.put(reg, 'barricade', l.at.x + nx * sg * 110 + ny * 60, l.at.y + ny * sg * 110 + nx * 60, (l.at.a * 180) / Math.PI, { margin: 4, free: true });
      }
      cornerFill(ctx, reg, ['sack', 'crate', 'bonePile', 'barrel'], 3);
      if (reg.great) focal(ctx, reg, 'throne', { dais: false, flank: null });
    }
  },
  larder(ctx, reg) {
    cornerFill(ctx, reg, ['sack', 'barrel', 'crate', 'bonePile', 'baskets'], 5);
    ctx.d.alongWalls(reg, 'chains', 2, { rug: true });
  },
  midden(ctx, reg) {
    strew(ctx, reg, 'bonePile', 2);
    strew(ctx, reg, 'rubble', 2);
    strew(ctx, reg, 'bones', 2);
    strew(ctx, reg, 'puddle', 1);
  },
  idol(ctx, reg) {
    focal(ctx, reg, 'statue', { dais: true, flank: 'torch', extra: [['candles', -55, 50], ['skulls', 60, 50]] });
    strew(ctx, reg, 'glyph', 1);
  },
  ore(ctx, reg) {
    cornerFill(ctx, reg, ['crystal', 'crystal', 'rubble', 'mineCart', 'stalagmite'], 5);
    ctx.d.alongWalls(reg, 'mineProps', 2, { depth: 26, gap: -4 });
    strew(ctx, reg, 'crystal', 2);
    cornerFill(ctx, reg, ['lantern', 'ropeCoil', 'barrel'], 2);
  },
  bunks(ctx, reg) {
    ctx.d.theme(reg, { wall: [['bunk', 1.2, { min: 2 }], ['shelf', 0.2]], corner: [['chest', 0.5], ['barrel', 0.3]], center: [['tableSquare', 0.2, { max: 1, with: ['stool', 2] }], ['lantern', 0, { fix: 1 }]] });
  },
  workshop(ctx, reg) {
    ctx.d.theme(reg, { wall: [['workbench', 0.8, { min: 1 }], ['shelf', 0.4]], corner: [['crate', 0.4], ['barrel', 0.3], ['ropeCoil', 0.2]], center: [['anvil', 0.2, { max: 1 }], ['mineCart', 0.2, { max: 1 }]] });
  },
  junction(ctx, reg) {
    cornerFill(ctx, reg, ['mineCart', 'crate', 'lantern', 'barrel', 'ropeCoil'], 3);
  },
  office(ctx, reg) {
    ctx.d.theme(reg, { wall: [['desk', 0, { fix: 1, with: ['chair', 1] }], ['shelf', 0.5], ['bookshelf', 0.3]], corner: [['chest', 0.6]], center: [['lantern', 0, { fix: 1 }]] });
  },
  bath(ctx, reg) {
    const r = mainRect(reg);
    const v = vFor('basin', r.w / C - 3, r.h / C - 3);
    ctx.d.put(reg, 'basin', r.x + r.w / 2, r.y + r.h / 2, 0, { v, rug: true });
    ctx.d.alongWalls(reg, 'bench', 2);
    cornerFill(ctx, reg, ['amphorae', 'baskets', 'candelabra'], 3);
  },
  gallery(ctx, reg) {
    statueGallery(ctx, reg);
  },
  counting(ctx, reg) {
    ctx.d.theme(reg, { wall: [['desk', 0, { fix: 1, with: ['chair', 1] }], ['shelf', 0.6], ['bookshelf', 0.4]], corner: [['chest', 0.8], ['urns', 0.3]], center: [['tableSquare', 0.2, { max: 1 }]] });
  },
  golem(ctx, reg) {
    pillarRows(ctx, reg, { inset: 2, step: 4 });
    ctx.d.alongWalls(reg, 'statue', 4);
    strew(ctx, reg, 'glyph', 2);
  },
  puzzle(ctx, reg) {
    const r = mainRect(reg);
    ctx.d.near(reg, 'magicCircle', r.x + r.w / 2, r.y + r.h / 2, 0, { rug: true, s: 0.8 });
    ctx.d.alongWalls(reg, 'lever', 2);
    strew(ctx, reg, 'plate', 3);
    ctx.d.alongWalls(reg, 'statue', 2);
  },
  // Glanzstücke
  chasm(ctx, reg) {
    chasmRoom(ctx, reg);
  },
  cistern(ctx, reg) {
    cisternRoom(ctx, reg);
  },
  forge(ctx, reg) {
    forgeRoom(ctx, reg);
  },
  portal(ctx, reg) {
    portalRoom(ctx, reg);
  },
  fightpit(ctx, reg) {
    fightPitRoom(ctx, reg);
  },
};

/**
 * Kampfgrube: die Grube (zwei Stufen tief, Rampe mit Fallgitter auf der Seite gegenüber dem Eingang) in der Mitte,
 * Bänke der Zuschauer rings am Rand, Wetttisch in einer Ecke, Käfige und Waffen an den Wänden, Fackeln.
 */
function fightPitRoom(ctx, reg) {
  const { d, R } = ctx;
  const r = mainRect(reg);
  const n = Math.min(reg.pitN || 8, Math.floor(Math.min(r.w, r.h) / C) - 3);
  if (n < 8) return;
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const k = farSide(ctx, reg);
  const pit = d.put(reg, 'fightPit', cx, cy, [180, 270, 0, 90][k], { v: vPit(n, R.R() < 0.35), rug: true, margin: 0, free: true });
  if (!pit) return;
  const half = (n * C) / 2;
  d.solid.push({ x: cx, y: cy, hw: half + 4, hh: half + 4, rot: 0, t: 'pit' });
  // Bänke parallel zu den Grubenseiten, nicht vor der Rampe
  for (let s = 0; s < 4; s++) {
    if (s === k) continue;
    const [dx, dy] = DIRS[s];
    for (const u of n >= 10 ? [-0.5, 0.5] : [0]) {
      const along = u * half;
      d.put(reg, 'bench', cx + dx * (half + 36) - dy * along, cy + dy * (half + 36) + dx * along, s % 2 ? 90 : 0, { margin: 2 });
    }
  }
  const t = d.inCorner(reg, 'tableSquare', { rot: 0 });
  if (t) for (let i = 0; i < 2; i++) d.near(reg, 'stool', t.x + (i ? 70 : -70), t.y + (i ? -40 : 40), 0, { margin: 2 }, 40);
  d.alongWalls(reg, 'cage', 2);
  d.alongWalls(reg, 'weaponRack', 1);
  cornerFill(ctx, reg, ['barrel', 'chest', 'crate'], 2);
  wallTorches(ctx, reg, 6, 4);
}

/** Fallengang: Gruben, Druckplatten, Stacheln; am Rand ein schmaler Sims zum Umgehen. */
function trapRun(ctx, reg, pits = false) {
  const { d, R } = ctx;
  const r = mainRect(reg);
  const long = r.w >= r.h;
  const L = (long ? r.w : r.h) / C;
  const W = (long ? r.h : r.w) / C;
  let side = R.R() < 0.5 ? 0 : 1;
  for (let u = 2; u < L - 2; u += pits ? 3 : 2.5) {
    const along = (long ? r.x : r.y) + u * C + 35;
    const kind = pits ? (R.R() < 0.7 ? 'shaft' : 'spikes') : R.pick(['plate', 'spikes', 'plate', 'trapdoor']);
    // Grube nimmt die Breite bis auf einen Sims von einem Feld ein, der Sims wechselt die Seite
    const lo = long ? r.y : r.x;
    // 2×2-Grube an eine Wand, der Sims (ein Feld) bleibt an der anderen
    const mid = W >= 3 ? lo + (side ? C : (W - 1) * C) : lo + (W * C) / 2;
    const x = long ? along : mid;
    const y = long ? mid : along;
    if (kind === 'shaft') d.put(reg, 'shaft', x, y, long ? 90 : 0, { v: 1, rug: true, margin: -3, free: true });
    else d.put(reg, kind, x, y, 0, { rug: true, margin: 2, free: true });
    side = 1 - side;
  }
  // Hebel in der Nähe des Eingangs, eine Skelettspur
  d.alongWalls(reg, 'lever', 1);
  strew(ctx, reg, 'bones', 2);
}

/** Zellentrakt: an der Wand gegenüber dem Eingang Zellen mit Trennwänden und Gittern, davor der Wärtergang. */
function prisonBlock(ctx, reg) {
  const { d, R, plan } = ctx;
  const r = mainRect(reg);
  const k = farSide(ctx, reg);
  const vert = k % 2 === 1;
  const span = vert ? r.h : r.w;
  const deepAll = vert ? r.w : r.h;
  const depth = (deepAll >= 7 * C ? 3 : 2) * C;
  const wallPos = k === 0 ? r.y : k === 2 ? r.y + r.h : k === 3 ? r.x : r.x + r.w;
  const inward = k === 0 || k === 3 ? 1 : -1;
  const front = wallPos + inward * depth;
  // nur, wo die ganze Rückwand Fels ist und keine Tür im Zellenstreifen liegt
  const [dx, dy] = DIRS[k];
  let ok = !r.round && deepAll >= depth + 2 * C && span >= 4 * C;
  for (let u = 0.5; ok && u < span / C; u++) {
    const cx = vert ? Math.floor((wallPos + inward * 35) / C) : Math.floor((r.x + u * C) / C);
    const cy = vert ? Math.floor((r.y + u * C) / C) : Math.floor((wallPos + inward * 35) / C);
    ok = plan.at(cx, cy) === reg.id && plan.at(cx + dx, cy + dy) === -1;
  }
  if (ok) ok = !doorsOf(ctx, reg).some((l) => (vert ? Math.abs(l.at.x - (wallPos + front) / 2) : Math.abs(l.at.y - (wallPos + front) / 2)) < depth / 2 + 40);
  if (!ok) return ctx.d.theme(reg, 'cell');
  const n = Math.max(1, Math.round(span / C / 3));
  const cw = span / n;
  for (let i = 0; i < n; i++) {
    const u0 = (vert ? r.y : r.x) + cw * i;
    const u = u0 + cw / 2;
    if (i > 0) (vert ? d.wall(wallPos, u0, front, u0) : d.wall(u0, wallPos, u0, front));
    const bs = Math.min(1, (cw - 16) / 210);
    const bars = d.put(reg, 'cellBars', vert ? front : u, vert ? u : front, vert ? 90 : 0, { s: bs, force: true, pad: 0 });
    if (bars) d.solid.push({ x: bars.x, y: bars.y, hw: vert ? 12 : (210 * bs) / 2, hh: vert ? (210 * bs) / 2 : 12, rot: 0, t: 'bars' });
    // Inhalt der Zelle: Pritsche oder Strohlager, Ketten an der Rückwand, Knochen
    const cx = vert ? wallPos + inward * (depth / 2) : u;
    const cy = vert ? u : wallPos + inward * (depth / 2);
    const rot = [0, 90, 180, 270][k];
    const side = R.R() < 0.5 ? -1 : 1;
    const ox = vert ? 0 : side * (cw / 2 - 40);
    const oy = vert ? side * (cw / 2 - 40) : 0;
    d.put(reg, R.R() < 0.5 ? 'bunk' : 'bedroll', cx + ox, cy + oy, rot + 90, { margin: 4 });
    if (R.R() < 0.7) d.put(reg, 'chains', vert ? wallPos + inward * 30 : u - side * 20, vert ? u - side * 20 : wallPos + inward * 30, rot, { rug: true, margin: -10 });
    if (R.R() < 0.4) { const lt = R.pick(['bones', 'puddle', 'skulls']); d.put(reg, lt, cx - ox * 0.4, cy - oy * 0.4, R.int(360), { rug: lt !== 'skulls', margin: 4 }); }
  }
  // Wärtergang: Tisch, Schlüsselbrett, Fackeln
  d.theme(reg, { wall: [['weaponRack', 0.2, { max: 1 }]], corner: [['barrel', 0.3], ['chest', 0.2]], center: [['tableSquare', 0.2, { max: 1, with: ['stool', 2] }]] });
  wallTorches(ctx, reg, 6, 3);
}

/** Statuengalerie: Statuen paarweise an beiden Langseiten, einige gestürzt. */
function statueGallery(ctx, reg) {
  const { d, R } = ctx;
  const r = mainRect(reg);
  const long = r.w >= r.h;
  const L = (long ? r.w : r.h) / C;
  for (let u = 2; u < L - 1; u += 2.5) {
    for (const s of [0, 1]) {
      const along = (long ? r.x : r.y) + u * C;
      const across = s ? (long ? r.y + r.h - 50 : r.x + r.w - 50) : (long ? r.y + 50 : r.x + 50);
      const x = long ? along : across;
      const y = long ? across : along;
      const fallen = R.R() < 0.12 + ctx.p.ruin * 0.06;
      d.put(reg, fallen ? 'fallenStatue' : 'statue', x + (fallen ? (long ? 0 : s ? -40 : 40) : 0), y + (fallen ? (long ? (s ? -40 : 40) : 0) : 0), fallen ? R.rnd(0, 360) : long ? (s ? 0 : 180) : s ? 270 : 90, { margin: 2 });
    }
  }
  const k = farSide(ctx, reg);
  const at = wallMid(ctx, reg, k, 60);
  if (at) d.put(reg, 'statue', at.x, at.y, at.rot, { s: 1.3, margin: 2 });
  wallTorches(ctx, reg, 7, 4);
}

/** Schlucht mit Brücke: Spalt quer durch den Raum, der die Eingänge trennt; die Brücke nicht vor den Türen. */
function chasmRoom(ctx, reg) {
  const { d, R } = ctx;
  const r = mainRect(reg);
  const ds = doorsOf(ctx, reg);
  // Richtung: trennt die Türen am besten (sonst quer zur langen Seite)
  let horiz = r.w < r.h;
  if (ds.length >= 2) {
    const [a, b] = [ds[0].at, ds[ds.length - 1].at];
    horiz = Math.abs(a.y - b.y) > Math.abs(a.x - b.x);
  }
  const span = (horiz ? r.w : r.h) / C;
  const wid = span >= 11 ? 3 : 2;
  const v = vChasm(span + 2, wid);
  const [cw, ch] = ownSize('chasm', v);
  // Lage quer: mittig zwischen den Türen
  let pos = horiz ? r.y + r.h / 2 : r.x + r.w / 2;
  if (ds.length >= 2) pos = horiz ? (ds[0].at.y + ds[ds.length - 1].at.y) / 2 : (ds[0].at.x + ds[ds.length - 1].at.x) / 2;
  const lo = horiz ? r.y : r.x;
  const len2 = horiz ? r.h : r.w;
  pos = clamp(pos, lo + Math.max(ch / 2 + 70, len2 * 0.35), lo + len2 - Math.max(ch / 2 + 70, len2 * 0.35));
  const x = horiz ? r.x + r.w / 2 : pos;
  const y = horiz ? pos : r.y + r.h / 2;
  d.put(reg, 'chasm', x, y, horiz ? 0 : 90, { v, rug: true, force: true });
  d.solid.push({ x, y, hw: (horiz ? cw : ch) / 2, hh: (horiz ? ch : cw) / 2, rot: 0, t: 'chasm' });
  // Brücke abseits der Türachsen
  const along = (horiz ? r.x : r.y) + C * (1.5 + R.int(Math.max(1, span - 3)));
  const bx = horiz ? clamp(along, r.x + 90, r.x + r.w - 90) : x;
  const by = horiz ? y : clamp(along, r.y + 90, r.y + r.h - 90);
  d.put(reg, 'stoneBridge', bx, by, horiz ? 0 : 90, { s: (ch + 70) / 290, force: true });
  // Rand: Schutt, eine Leiche, die es nicht geschafft hat
  strew(ctx, reg, 'rubble', 2);
  strew(ctx, reg, 'bones', 1);
  wallTorches(ctx, reg, 8, 4);
}

/** Zisterne: vier Becken, dazwischen ein Kreuz aus Stegen (ein Feld breit), ringsum ein Umgang; Säulen im Wasser. */
function cisternRoom(ctx, reg) {
  const { d } = ctx;
  const r = mainRect(reg);
  const W = r.w / C;
  const H = r.h / C;
  // Becken: Rand 1 Feld Umgang, in der Mitte 1 Feld Steg
  const bw = Math.floor((W - 3) / 2);
  const bh = Math.floor((H - 3) / 2);
  const mx = r.x + r.w / 2;
  const my = r.y + r.h / 2;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const v = vFor('basin', bw, bh);
      const [pw, ph] = ownSize('basin', v);
      const cx = mx + sx * (35 + pw / 2);
      const cy = my + sy * (35 + ph / 2);
      if (!d.put(reg, 'basin', cx, cy, 0, { v, rug: true, margin: 0 })) continue;
      d.solid.push({ x: cx, y: cy, hw: pw / 2 - 4, hh: ph / 2 - 4, rot: 0, t: 'basin' });
      // eine Säule mitten im Becken
      if (pw >= 4 * C || ph >= 4 * C) ctx.scene.objects.push({ id: ctx.o.uid(), t: 'pillar', x: Math.round(cx), y: Math.round(cy), rot: 0, s: 0.9, v: 0 });
    }
  }
  d.near(reg, 'well', mx, my, 0, { s: 0.6 }, 20);
  wallTorches(ctx, reg, 8, 4);
}

/** Schmiede mit Lavarinne längs einer Wand, Essen, Ambosse. */
function forgeRoom(ctx, reg) {
  const { d } = ctx;
  const r = mainRect(reg);
  const k = farSide(ctx, reg);
  const at = wallMid(ctx, reg, k, 7 + 35 + 4);
  if (at) d.put(reg, 'lavaChannel', at.x, at.y, at.rot, { v: vLen('lavaChannel', at.len / C - 1), rug: true, margin: 0 });
  const at2 = wallMid(ctx, reg, k, 7 + 70 + 55);
  if (at2) {
    d.put(reg, 'forge', at2.x, at2.y, at2.rot, { margin: 4 });
    for (const s of [-1, 1]) d.put(reg, 'anvil', at2.x - at2.ny * s * 170 + at2.nx * 40, at2.y + at2.nx * s * 170 + at2.ny * 40, at2.rot + 90, { margin: 4 });
  }
  ctx.d.theme(reg, { wall: [['workbench', 0.4, { min: 1 }], ['weaponRack', 0.3]], corner: [['barrel', 0.5], ['crate', 0.3], ['sack', 0.3]], center: [['mineCart', 0.1, { max: 1 }], ['trough', 0.1, { max: 1 }]] });
}

/** Portal oder Zauberkreis im Rundraum: Kreis in der Mitte, Portal an der Wand, Glyphen, Säulenring. */
function portalRoom(ctx, reg) {
  const { d } = ctx;
  const c = reg.circle;
  const cx = c.cx * C;
  const cy = c.cy * C;
  const R0 = c.r * C;
  d.put(reg, 'magicCircle', cx, cy, 0, { rug: true, s: Math.min(1.3, (R0 * 1.1) / 220) });
  const k = farSide(ctx, reg);
  const [dx, dy] = DIRS[k];
  d.put(reg, 'portal', cx + dx * (R0 - 50), cy + dy * (R0 - 50), [0, 90, 180, 270][k], { margin: 0, force: true });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.283 + 0.39;
    if (Math.abs(Math.cos(a) * dx + Math.sin(a) * dy) > 0.85) continue;
    d.put(reg, i % 2 ? 'pillar' : 'candelabra', cx + Math.cos(a) * (R0 - 70), cy + Math.sin(a) * (R0 - 70), 0, { margin: 0 });
  }
  strew(ctx, reg, 'candles', 2);
}

/** Gänge: Fackeln, Schutt, Spinnweben, Ausbau in Minen. */
function dressCorr(ctx, reg) {
  const { d, R, p } = ctx;
  const n = reg.cells.length;
  if (p.archetype === 'mine' || reg.floor === 'earth') {
    // Grubenausbau quer zum Gang, alle paar Felder
    const b = reg.box;
    const long = b.w >= b.h;
    if (Math.min(b.w, b.h) === 2) {
      for (let u = 1; u < (long ? b.w : b.h) - 1; u += 3 + R.int(2)) {
        const x = long ? (b.x + u + 0.5) * C : (b.x + 1) * C;
        const y = long ? (b.y + 1) * C : (b.y + u + 0.5) * C;
        d.put(reg, 'mineProps', x, y, long ? 90 : 0, { margin: -10, free: true });
      }
      if (p.archetype === 'mine' && R.R() < 0.6) {
        const len = (long ? b.w : b.h) - 1;
        d.put(reg, 'rails', long ? (b.x + b.w / 2) * C : (b.x + 1) * C, long ? (b.y + 1) * C : (b.y + b.h / 2) * C, long ? 0 : 90, { v: vLen('rails', len), rug: true, margin: 0 });
      }
    }
  }
  const b = reg.box;
  const narrow = Math.min(b.w, b.h) === 2 && reg.rects.length === 1;
  if (reg.purpose === 'gateway' && narrow) {
    const long = b.w >= b.h;
    const [cx, cy] = [(b.x + b.w / 2) * C, (b.y + b.h / 2) * C];
    d.put(reg, 'portcullis', cx, cy, long ? 90 : 0, { s: 1.6, force: true });
    d.alongWalls(reg, 'wallTorch', 2, { depth: 30, gap: -10 });
  } else if (narrow && n >= 6 && R.R() < 0.3 && p.archetype !== 'mine') {
    // Stufen: der Gang wechselt die Höhe
    const long = b.w >= b.h;
    const u = 1 + R.int(Math.max(1, (long ? b.w : b.h) - 3));
    const x = long ? (b.x + u + 0.5) * C : (b.x + 1) * C;
    const y = long ? (b.y + 1) * C : (b.y + u + 0.5) * C;
    d.put(reg, 'steps', x, y, long ? (R.R() < 0.5 ? 90 : 270) : R.R() < 0.5 ? 0 : 180, { v: 1, rug: true, margin: -4, free: true });
  }
  if (ctx.A.light >= 0.8 && n >= 8 && R.R() < 0.8) d.alongWalls(reg, 'wallTorch', Math.max(1, Math.round(n / 14)), { depth: 30, gap: -10 });
  if (p.ruin >= 1 && R.R() < 0.25 * p.ruin) strew(ctx, reg, 'rubble', 1);
  if (R.R() < 0.3) strew(ctx, reg, 'web', 1);
}

function dressAll(ctx) {
  const { plan } = ctx;
  for (const reg of plan.regs) {
    if (reg.kind === 'room') {
      const f = DRESS[reg.purpose];
      if (f) f(ctx, reg);
      inhabit(ctx, reg);
    } else if (reg.kind === 'corr') dressCorr(ctx, reg);
  }
}

/** Bewohner richten um: Lagerplätze, Barrikaden, Knochen, Kerzen, Netze. */
function inhabit(ctx, reg) {
  const { R, p } = ctx;
  const inh = p.inhabitants;
  const area = reg.cells.length;
  if (inh === 'vermin') {
    if (R.R() < 0.6) strew(ctx, reg, 'web', 1 + R.int(2));
    if (R.R() < 0.3) strew(ctx, reg, 'bones', 1);
  } else if (inh === 'tribe') {
    if (area > 50 && R.R() < 0.25 && reg.purpose !== 'den' && !reg.set && !reg.grand) strew(ctx, reg, 'bedroll', 2);
    if (R.R() < 0.25) strew(ctx, reg, 'bones', 1);
  } else if (inh === 'undead') {
    if (R.R() < 0.4) strew(ctx, reg, 'bones', 1 + R.int(2));
    if (R.R() < 0.4) strew(ctx, reg, 'web', 1);
    if (R.R() < 0.15) strew(ctx, reg, 'coffin', 1);
  } else if (inh === 'beast') {
    if (R.R() < 0.4) strew(ctx, reg, 'bones', 1 + R.int(2));
    if (R.R() < 0.3) strew(ctx, reg, 'crack', 1);
  } else if (inh === 'cult') {
    if (R.R() < 0.4) strew(ctx, reg, 'candles', 1 + R.int(2));
    if (R.R() < 0.25) strew(ctx, reg, 'glyph', 1);
  } else if (inh === 'thieves') {
    // Diebe oder Schmuggler: Beute und Vorräte, hier und da eine Laterne
    if (area > 30 && R.R() < 0.3 && !reg.set && reg.purpose !== 'den') strew(ctx, reg, R.R() < 0.5 ? 'sack' : 'crate', 1);
    if (R.R() < 0.15) strew(ctx, reg, 'lantern', 1);
  } else if (inh === 'none' && p.ruin >= 1 && R.R() < 0.5) strew(ctx, reg, 'web', 1);
}

// --- Verfall, Wasser, Licht ------------------------------------------------------------------------------------------

/** Überfluteter Flügel: die tiefsten zusammenhängenden Räume (ein Ast) bekommen Wasser. */
function markFlooded(ctx) {
  const { plan, core } = ctx;
  const hops = plan.hops(core.entry.id);
  const deep = plan.rooms().filter((r) => r !== core.entry && r !== core.goal && r !== core.hub && !r.set).sort((a, b) => hops[b.id] - hops[a.id]);
  if (!deep.length) return;
  const seed = deep[0];
  const wing = new Set([seed.id]);
  const q = [seed.id];
  while (q.length && wing.size < 5) {
    for (const j of plan.neighbours(q.shift())) {
      const r = plan.regs[j];
      if (wing.has(j) || r === core.entry || r === core.hub || r === core.goal || r.set || hops[j] < hops[seed.id] - 3) continue;
      wing.add(j);
      q.push(j);
    }
  }
  for (const id of wing) plan.regs[id].flooded = true;
}

function ruinPass(ctx) {
  const { plan, scene, R, p, d, o } = ctx;
  const ruin = p.ruin + (ctx.sp.has('collapsed') ? 1 : 0);
  // zerbrochene Türen: Holztüren werden zu Lücken, ein paar Bretter liegen davor
  const brokenShare = [0, 0.2, 0.5, 0.8][clamp(p.ruin, 0, 3)];
  for (const l of plan.links) {
    if (l.type !== 'door' || !l.opening || l.natural || R.R() >= brokenShare) continue;
    scene.openings.splice(scene.openings.indexOf(l.opening), 1);
    // die Wand bleibt offen: Lücke wie ein Bogen
    l.type = 'arch';
    const nx = -Math.sin(l.at.a);
    const ny = Math.cos(l.at.a);
    const s = R.R() < 0.5 ? -1 : 1;
    const reg = plan.regs[l.a];
    d.put(null, 'brokenDoor', l.at.x + nx * s * 50, l.at.y + ny * s * 50, R.rnd(0, 360), { rug: true, force: true });
  }
  if (brokenShare) rebuildWalls(ctx);
  // Schutt in Räumen und Gängen
  const regs = plan.regs.filter((r) => r.kind !== 'pass');
  for (const reg of regs) {
    if (R.R() < 0.12 * ruin) strew(ctx, reg, 'rubble', 1 + R.int(ruin));
    if (R.R() < 0.1 * ruin) strew(ctx, reg, 'crack', 1);
    if (ruin >= 2 && R.R() < 0.06 * ruin) strew(ctx, reg, 'pillarBroken', 1);
  }
  // eingestürzter Gang: Schuttkegel sperrt einen Gang, der keine Brücke im Graphen ist
  const collapses = ctx.sp.has('collapsed') ? 1 + (ruin >= 3 ? 1 : 0) : ruin >= 2 ? (R.R() < 0.5 ? 1 : 0) : 0;
  let done = 0;
  const nearEntry = new Set(plan.neighbours(ctx.core.entry.id));
  for (const reg of shuffle(R, plan.regs.filter((r) => r.kind === 'corr' && r.cells.length >= 6 && r.purpose !== 'gateway' && !nearEntry.has(r.id) && !r.natural))) {
    if (done >= collapses) break;
    // ohne diesen Gang noch alles verbunden?
    const keep = plan.links;
    plan.links = keep.filter((l) => l.a !== reg.id && l.b !== reg.id);
    const h = plan.hops(ctx.core.entry.id);
    const okConn = plan.regs.every((r) => r === reg || h[r.id] < Infinity);
    plan.links = keep;
    if (!okConn) continue;
    const b = reg.box;
    const [x, y] = reg.cells[Math.floor(reg.cells.length / 2)];
    const long = b.w >= b.h;
    const ob = d.put(reg, 'rubbleHeap', (x + (long ? 0.5 : b.w === 2 && x === b.x ? 1 : 0)) * C, (y + (long ? (b.h === 2 && y === b.y ? 1 : 0) : 0.5)) * C, long ? 90 : 0, { force: true });
    if (ob) {
      reg.blocked = true;
      strew(ctx, reg, 'rubble', 2);
      done++;
    }
  }
  // Durchbrüche in natürliche Höhlen (Tunnel der Bewohner, Höhlentaschen)
  const nBreach = [0, R.int(2), 1 + R.int(2), 2 + R.int(2)][clamp(ruin, 0, 3)] + (p.archetype === 'lair' ? 1 : 0) + (p.archetype === 'mine' ? 2 : 0) + (p.inhabitants === 'thieves' && p.archetype === 'vault' ? 1 : 0);
  const made = [];
  const rooms = shuffle(R, plan.rooms().filter((r) => r !== ctx.core.entry && !r.circle && !r.natural && r.cells.length >= 16));
  for (const reg of rooms) {
    if (made.length >= nBreach) break;
    const b = breach(plan, scene, reg, R, o, { avoid: made.map((m) => [m.x, m.y, 500]) });
    if (b) made.push(b);
  }
  // Tunnel: je zwei Durchbrüche verbinden (Rundweg), sonst Höhlentasche mit Fund
  const used = new Set();
  for (let i = 0; i < made.length; i++) {
    if (used.has(i)) continue;
    const a = made[i];
    const out = (m, k = 60) => [m.x + m.dx * k, m.y + m.dy * k];
    let joined = false;
    for (let j = i + 1; j < made.length && !joined; j++) {
      if (used.has(j) || made[j].reg === a.reg) continue;
      const b = made[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) > 1400) continue;
      const pts = tunnel(plan, out(a, 120), out(b, 120), R, 50, { ends: 0 });
      if (!pts) continue;
      scene.cave.push({ k: 'brush', r: 50, pts: [out(a, 25), ...pts, out(b, 25)].map(([x, y]) => [Math.round(x), Math.round(y)]) });
      plan.link(a.reg, b.reg, 'none');
      used.add(i);
      used.add(j);
      joined = true;
    }
    if (joined) continue;
    // Höhlentasche: rundliche Kammer hinter dem Bruch
    const len = 2.2 + R.rnd(0, 1.5);
    const c = out(a, len * C);
    if (!rockClear(plan, c[0], c[1], 120)) {
      scene.cave.push({ k: 'brush', r: 48, pts: [out(a, 25), out(a, 110)].map(([x, y]) => [Math.round(x), Math.round(y)]) });
      continue;
    }
    const side = [-a.dy, a.dx];
    scene.cave.push({ k: 'brush', r: 50, pts: [out(a, 25), out(a, 90), [c[0] + side[0] * 30, c[1] + side[1] * 30]].map(([x, y]) => [Math.round(x), Math.round(y)]) });
    scene.cave.push({ k: 'brush', r: 88 + R.int(25), pts: [[Math.round(c[0]), Math.round(c[1])], [Math.round(c[0] - side[0] * 60), Math.round(c[1] - side[1] * 60)]] });
    a.pocket = c;
    const loot = R.pick(['treasure', 'bones', 'crystal', 'chest', 'skulls']);
    scene.objects.push({ id: o.uid(), t: loot, x: Math.round(c[0] + side[0] * 20), y: Math.round(c[1] + side[1] * 20), rot: R.int(360), s: 1, v: R.int(1e6) });
    if (R.R() < 0.6) scene.objects.push({ id: o.uid(), t: 'rubble', x: Math.round(c[0] - side[0] * 85), y: Math.round(c[1] - side[1] * 85), rot: R.int(360), s: 0.7, v: R.int(1e6) });
    if (ctx.p.water !== 'dry' && R.R() < 0.4) scene.water.push({ k: 'brush', r: 40, pts: [[Math.round(c[0] - side[0] * 50), Math.round(c[1] - side[1] * 50)]] });
  }
  for (const m of made) {
    // Geröll am Bruch im Raum
    d.put(m.reg, 'rubble', m.x - m.dx * 60, m.y - m.dy * 60, R.rnd(0, 360), { margin: 0, free: true });
  }
  if (p.inhabitants === 'thieves' && made.length) {
    // die Diebe sind durch den ersten Bruch eingestiegen: Seil, Laterne und ein Sack am Durchbruch
    const m = made[0];
    for (const [t, side] of [['ropeCoil', 1], ['lantern', -1], ['sack', 1.8]]) d.near(m.reg, t, m.x - m.dx * 130 - m.dy * side * 70, m.y - m.dy * 130 + m.dx * side * 70, R.rnd(0, 360), { margin: 4 }, 60);
  }
  if (ctx.sp.has('collapsed') && !done) {
    const any = shuffle(R, plan.rooms().filter((r) => r !== ctx.core.entry && r.cells.length >= 12));
    for (const reg of any) if (strew(ctx, reg, 'rubbleHeap', 1).length) break;
  }
  // Ruine 3 und eingestürzter Teil: ein ganzer Raum verfällt
  if (ruin >= 3 || ctx.sp.has('collapsed')) {
    const cand = plan.rooms().filter((r) => r !== ctx.core.entry && r !== ctx.core.goal && !r.set && !r.circle && !r.natural);
    const victim = cand.length ? R.pick(cand) : null;
    if (victim) {
      for (const id of victim.roomIds || []) {
        const room = scene.rooms.find((q) => q.id === id);
        if (room) room.ruin = true;
      }
      strew(ctx, victim, 'rubbleHeap', 2);
      strew(ctx, victim, 'rubble', 3);
      strew(ctx, victim, 'pillarBroken', 1);
    }
  }
}

/** Wände nach dem Umbau der Türen neu setzen (Bögen statt Türen). */
function rebuildWalls(ctx) {
  const { plan, scene, o } = ctx;
  scene.walls = planWalls(plan, o);
  const keep = new Set(plan.links.filter((l) => l.opening && l.type !== 'arch').map((l) => l.opening));
  scene.openings = scene.openings.filter((op) => keep.has(op));
}

function waterPass(ctx) {
  const { plan, scene, R, p, d, o } = ctx;
  // Pfützen (feucht), mehr bei Überflutung
  if (p.water !== 'dry') {
    for (const reg of plan.regs) {
      if (reg.kind === 'pass' || reg.flooded) continue;
      if (R.R() < (p.water === 'damp' ? 0.25 : 0.15)) strew(ctx, reg, 'puddle', 1);
    }
  }
  // Überflutet: Wasserfläche über die Böden des Flügels, Stufen hinab am Zugang
  for (const reg of plan.regs) {
    if (!reg.flooded) continue;
    const r = mainRect(reg);
    const v = vFor('floodWater', r.w / C, r.h / C);
    const [fw, fh] = ownSize('floodWater', v);
    // so groß wie möglich, aber innerhalb der Wände (das Wasser liegt über den Mauern)
    const s = Math.min((r.w - 10) / fw, (r.h - 10) / fh);
    scene.objects.unshift({ id: o.uid(), t: 'floodWater', x: Math.round(r.x + r.w / 2), y: Math.round(r.y + r.h / 2), rot: 0, s: Math.round(Math.min(1.5, Math.max(0.5, s)) * 100) / 100, v });
    if (reg.circle && r.round) continue;
    for (const rr of reg.rects) {
      if (rr.w * rr.h === (r.w * r.h) / (C * C)) continue;
      const vv = vFor('floodWater', rr.w, rr.h);
      const [ww, hh] = ownSize('floodWater', vv);
      const ss = Math.min(1.5, (rr.w * C - 10) / ww, (rr.h * C - 10) / hh);
      if (ss >= 0.5) scene.objects.unshift({ id: o.uid(), t: 'floodWater', x: Math.round((rr.x + rr.w / 2) * C), y: Math.round((rr.y + rr.h / 2) * C), rot: 0, s: Math.round(ss * 100) / 100, v: vv });
    }
  }
  // Bach: eine Rinne durch einen langen Raum oder Gang, dazu eine Höhle mit Wasser hinter einem Durchbruch
  if (p.water === 'stream') {
    const cands = plan.regs.filter((r) => r.kind !== 'pass' && !r.circle && r.purpose !== 'entry' && Math.max(r.box.w, r.box.h) >= 6).sort((a, b) => Math.max(b.box.w, b.box.h) - Math.max(a.box.w, a.box.h));
    for (const reg of cands.slice(0, 4)) {
      const b = reg.box;
      const long = b.w >= b.h;
      const len = (long ? b.w : b.h) - 1;
      const off = R.R() < 0.5 ? 0.6 : (long ? b.h : b.w) - 0.6;
      const x = long ? (b.x + b.w / 2) * C : (b.x + off) * C;
      const y = long ? (b.y + off) * C : (b.y + b.h / 2) * C;
      if (d.put(reg, 'channel', x, y, long ? 0 : 90, { v: vLen('channel', len), flat: true, margin: 0 })) break;
    }
    const rooms = shuffle(R, plan.rooms().filter((r) => r.cells.length >= 20 && !r.circle && !r.natural));
    for (const reg of rooms) {
      const b = breach(plan, scene, reg, R, o, {});
      if (!b) continue;
      const end = [b.x + b.dx * 400, b.y + b.dy * 400];
      const side = [-b.dy, b.dx];
      const pts = [[b.x + b.dx * 25, b.y + b.dy * 25], [b.x + b.dx * 150 + side[0] * 40, b.y + b.dy * 150 + side[1] * 40], [end[0] - side[0] * 50, end[1] - side[1] * 50], [end[0] + side[0] * 160, end[1] + side[1] * 160]].map(([x, y]) => [Math.round(x), Math.round(y)]);
      if (!pts.slice(1).every(([x, y]) => rockClear(plan, x, y, 120))) continue;
      scene.cave.push({ k: 'brush', r: 70, pts });
      scene.water.push({ k: 'brush', r: 34, pts: pts.slice(1).map(([x, y], i) => [x + side[0] * (i % 2 ? 12 : -12), y + side[1] * (i % 2 ? 12 : -12)]) });
      break;
    }
  }
}

function lightPass(ctx) {
  const { plan, R, A } = ctx;
  for (const reg of plan.rooms()) {
    const area = reg.cells.length;
    const lights = ctx.scene.objects.filter((ob) => ['wallTorch', 'torch', 'candelabra', 'candles', 'campfire', 'cookfire', 'crystal', 'magicCircle', 'lantern', 'forge', 'lavaChannel', 'fireplace', 'portal', 'glyph'].includes(ob.t) && ctx.d.inReg(reg, ob.x, ob.y, -30));
    const want = area >= 150 ? 3 : area >= 60 ? 2 : area >= 20 ? 1 : 0;
    const dark = ctx.p.inhabitants === 'undead' || ctx.p.inhabitants === 'beast' || ctx.p.inhabitants === 'vermin';
    const need = Math.round(want * A.light * (dark ? 0.5 : 1)) - lights.length;
    if (need > 0) {
      if (ctx.p.archetype === 'mine') ctx.d.scatter(reg, R.R() < 0.5 ? 'lantern' : 'crystal', need, { margin: 20 });
      else if (ctx.p.archetype === 'lair') ctx.d.scatter(reg, ctx.p.inhabitants === 'thieves' ? 'lantern' : 'cookfire', 1, { margin: 30 });
      else wallTorches(ctx, reg, Math.max(4, Math.round(ctx.d.wallSpots(reg).length / need)), need);
    }
  }
}

export const _test = { ARCH, PURPOSE, CANVAS, build, SPECIAL, DRESS };


/** Grundriss für Tests anhängen (nicht aufzählbar: gehört nicht zur Szene). */
function withPlan(out, plan) {
  Object.defineProperty(out, 'plan', { value: plan, enumerable: false });
  return out;
}
