// Kartengenerator „dungeon“, Art „sewer“ (Kanalisation). Regeln aus der Recherche (Cloaca Maxima, Paris, London, Wien,
// Zisternen in Byzanz) und guter Spielkarten:
//  - Breitenhierarchie: Hauptsammler 4–6 Felder (Rinne 2–4, Gehwege je 1), Sammler 3 (Rinne 1), Straßenkanal 2 (Rinne 1,
//    Gehweg auf einer Seite), alter Gang 2 (trocken, verschlammt). Die Breiten wachsen nur flussabwärts.
//  - Alles Wasser fließt zu einem Auslass am tiefen Kartenrand (Bogen mit Gitter, dahinter Ufersims und Fluss);
//    Seitenkanäle münden in Fließrichtung über eine Stufe, über den Gehweg führt dort ein Gitterrost.
//  - Kanäle folgen Straßen: gerade Strecken, rechtwinklige Kreuzungen; an den Knoten Kammern (Kreuzungskammer mit Becken
//    und Ringweg, Absetzbecken, Zisterne mit Säulenraster, Überlaufwehr in einen tieferen Entlastungskanal).
//  - Kaum Türen: Gitter und Schütze; eiserne Türen nur an Versteck, Zisterne und Pumpenraum.
//  - Bohlenstege über die Rinne alle 8–12 Felder, Einstiegsschächte mit Steigeisen an Knoten und Sackgassen,
//    Straßengitter mit Tageslicht alle 15–30 Felder; jede Sackgasse endet an Gitter, Schacht, Einsturz oder Kammer.
//  - 2–4 Zugänge am Kartenrand (Kanäle laufen hinaus, Ufersims am Auslass) und ungewöhnliche (Schächte, Versteck).
//  - Verfall: eingestürzte Gewölbe (Schuttkegel, Tageslicht), Schlammbänke, verbogene Gitter, abgetriebene Bohlen.
// Der Grundriss entsteht in einem Rahmen, in dem das Wasser nach rechts fließt; danach wird er gedreht bzw. gespiegelt,
// so dass der Auslass an der gewählten Kartenseite liegt.
import { C, DIRS, Plan, rng, shape, moveShape, clamp, shuffle, attach, connect, route, blockEdge, planToScene, Dresser, ownSize, sceneOk, sceneReachable, cropScene, vSewer, vPool, vPlank, vGrate, vSluice, vOutfall } from './dungeon-core.js';
import { mainRect, wallMid, farSide, cornerFill, strew, wallTorches } from './dungeon-dress.js';

const N8 = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
/** Kartengröße im Rahmen (Länge in Fließrichtung × Breite quer). */
const SIZE = { S: [42, 30], M: [56, 40], L: [72, 48] };
/** Breite des Hauptsammlers. */
const WMAIN = { S: 4, M: 5, L: 6 };
/** Uferstreifen hinter dem Auslass (Sims und Fluss). */
const BANK = 4;
/** Rundwege je Einstellung „Wege“ (S, M, L). */
const LOOPS = { linear: [0, 0, 0], branching: [1, 1, 1], looping: [1, 2, 3], hub: [1, 1, 2] };
/** Glanzstücke der Kanalisation, erkannt an Gegenständen oder Bereichen. */
const MARK = { sluice: (s) => has(s, 'sluiceGate'), outfall: (s) => has(s, 'outfall'), weir: (s) => has(s, 'weir'), settling_basin: (s, pl) => pl.regs.some((r) => r.purpose === 'settle'), hideout: (s, pl) => pl.regs.some((r) => r.purpose === 'hideout') && has(s, 'stairs'), cistern: (s, pl) => pl.regs.some((r) => r.purpose === 'scistern'), collapsed: (s) => has(s, 'rubbleHeap'), flooded_wing: (s) => has(s, 'sewerFlood'), pit_corridor: (s) => has(s, 'shaft'), chasm_bridge: (s) => has(s, 'chasm'), pillared_hall: (s) => has(s, 'pillar'), statue_gallery: (s) => has(s, 'statue'), forge: (s) => has(s, 'lavaChannel'), portal: (s) => has(s, 'portal'), fighting_pit: (s) => has(s, 'fightPit') };
const has = (scene, t) => scene.objects.some((ob) => ob.t === t);
/** Glanzstücke, die schon im Grundriss feststehen müssen (Raum bzw. Kanal), erkannt am Plan. */
const PLAN_MARK = { settling_basin: (pl) => pl.regs.some((r) => r.purpose === 'settle'), hideout: (pl) => pl.regs.some((r) => r.purpose === 'hideout'), cistern: (pl) => pl.regs.some((r) => r.purpose === 'scistern'), weir: (pl) => pl.regs.some((r) => r.purpose === 'relief') };

/**
 * Alte Gewölbe für die übrigen Glanzstücke (Einrichtung aus dungeon.js bzw. hier): Zweck, Form und Größe im Rahmen.
 * Die Säulenhalle ist in der Kanalisation eine trockene Zisternenhalle mit Säulenraster (wie die Binbirdirek-Zisterne),
 * die Kampfgrube eine alte Grube in einem trockenen Gewölbe, in dem heute Wetten laufen.
 */
const VAULT = {
  pillared_hall: (ctx) => ({ purpose: 'pvault', kind: 'rect', w: [9, 11, 13][ctx.si], h: [7, 9, 10][ctx.si], props: { set: 'pillared_hall', sewer: 'vault' } }),
  chasm_bridge: (ctx) => ({ purpose: 'chasm', kind: 'rect', w: Math.round((11 + ctx.R.int(3)) * ctx.scale), h: Math.round((10 + ctx.R.int(3)) * ctx.scale), props: { set: 'chasm_bridge' } }),
  statue_gallery: (ctx) => ({ purpose: 'gallery', kind: 'rect', w: 5, h: Math.round((12 + ctx.R.int(4)) * ctx.scale), props: { set: 'statue_gallery' } }),
  forge: (ctx) => ({ purpose: 'forge', kind: ctx.R.R() < 0.5 ? 'rect' : 'L', w: Math.round(10 * ctx.scale), h: Math.round(8 * ctx.scale), props: { set: 'forge' } }),
  portal: (ctx) => ({ purpose: 'portal', kind: 'circle', w: 9 + ctx.si, h: 9 + ctx.si, props: { set: 'portal' } }),
  pit_corridor: (ctx) => ({ purpose: 'pitcorr', kind: 'rect', w: 3, h: Math.round((10 + ctx.R.int(3)) * ctx.scale), props: { set: 'pit_corridor' } }),
  fighting_pit: (ctx) => ({ purpose: 'fightpit', kind: 'rect', w: 11 + 2 * ctx.si, h: 11 + 2 * ctx.si, props: { set: 'fighting_pit', pitN: 8 + ctx.si } }),
};
/** Glanzstücke, die einen eigenen Raum brauchen (die Karte wächst dafür etwas). */
const ROOMY = new Set([...Object.keys(VAULT), 'cistern', 'hideout']);

/**
 * Kanalisation erzeugen: höchstens 12 Versuche mit festen Startwerten (seedOf(Versuch)). Jeder Versuch legt zuerst
 * nur den Grundriss an; eingerichtet wird nur ein Grundriss, der alles Verlangte enthält (spart die meiste Zeit), sonst
 * am Ende der beste Grundriss. Keine Zeitgrenze: derselbe Startwert gibt auf jedem Gerät dieselbe Karte.
 */
export function generateSewer(p, o, ext, seedOf) {
  let best = null;
  let bestLay = null;
  for (let attempt = 0; attempt < 12; attempt++) {
    const lay = layoutSewer(p, o, rng(seedOf(attempt)), ext);
    if (!lay) continue;
    if (!lay.ok) {
      if (!bestLay || lay.score > bestLay.score) bestLay = lay;
      continue;
    }
    const res = finishSewer(lay);
    if (res.ok) return res;
    if (!best || res.score > best.score) best = res;
  }
  return best || (bestLay ? finishSewer(bestLay) : null);
}

/** Grundriss eines Versuchs (Kanalnetz, Kammern, Anbauten) oder null; ok, wenn alles Verlangte darin Platz fand. */
function layoutSewer(p, o, R, ext) {
  const si = { S: 0, M: 1, L: 2 }[p.size] ?? 1;
  let [L, Q] = SIZE[p.size] || SIZE.M;
  // Glanzstücke mit eigenem Raum brauchen Platz: kleine Karten wachsen etwas (höchstens 80 Felder, 3600 Felder)
  const more = p.set_pieces.filter((s) => ROOMY.has(s)).length + p.set_pieces.filter((s) => ['chasm_bridge', 'fighting_pit', 'portal'].includes(s)).length;
  for (let k = 0; k < more && (L + 6) * (Q + 4) <= 3600 && L + 6 <= 80; k++) (L += 6), (Q += 4);
  const plan = new Plan(L, Q, R);
  const sp = new Set(p.set_pieces);
  const lay = { strips: [], cross: [], feats: [], gaps: [], cave: [], water: [] };
  const ctx = { p, o, R, plan, si, sp, lay, A: ext.ARCH.sewer, scale: [0.85, 1, 1.12][si], dir: 1, floor: 'stone', ext };
  const net = layNet(ctx);
  if (!net) return null;
  ctx.net = net;
  layRooms(ctx);
  if (plan.components() !== 1) return null;
  const want = LOOPS[p.connectivity]?.[si] ?? 1;
  const miss = p.set_pieces.filter((s) => (PLAN_MARK[s] && !PLAN_MARK[s](plan)) || (VAULT[s] && !plan.regs.some((r) => r.set === s)));
  ctx.want = want;
  return { ctx, ok: !miss.length && plan.loops() >= want, score: plan.regs.length + Math.min(plan.loops(), want) * 3 - miss.length * 20 };
}

/** Grundriss auf die Karte drehen, in eine Szene übertragen, einrichten und prüfen: { ok, score, scene, plan }. */
function finishSewer({ ctx }) {
  const { p, o, R, plan, lay } = ctx;
  // Rahmen → Karte: Auslass an die gewählte Seite (meist links oder rechts, die lange Kartenseite)
  const out = R.R() < 0.7 ? (R.R() < 0.5 ? 1 : 3) : R.R() < 0.5 ? 0 : 2;
  const F = frame(plan.cols, plan.rows, out, R.R() < 0.5);
  const mp = mapPlan(plan, F, R);
  ctx.plan = mp;
  const scene = planToScene(mp, o);
  ctx.scene = scene;
  // Öffnungen am Kartenrand und am Ufer: Wanddurchbrüche ohne Tür (die Kanäle laufen weiter)
  for (const g of edgeGaps(mp)) scene.openings.push({ id: o.uid(), k: 'gap', ...g });
  for (const g of lay.gaps) scene.openings.push({ id: o.uid(), k: 'gap', ...F.at(g) });
  for (const s of lay.cave) scene.cave.push({ k: 'brush', r: Math.round(s.r * C), pts: s.pts.map(([x, y]) => F.pt(x, y).map((q) => Math.round(q * C))) });
  for (const s of lay.water) scene.water.push({ k: 'brush', r: Math.round(s.r * C), pts: s.pts.map(([x, y]) => F.pt(x, y).map((q) => Math.round(q * C))) });
  const sizeOf = (t, v = 0) => ownSize(t, v) || o.size(t) || [60, 60];
  ctx.sizeOf = sizeOf;
  ctx.d = new Dresser(mp, scene, o, R, sizeOf);
  ctx.F = F;
  // Rinnen, Becken und Einbauten in Kartenkoordinaten
  ctx.strips = lay.strips.map((s) => ({ ...s, rect: F.rect(s.rect), k: F.dir(s.k) }));
  ctx.cross = lay.cross.map((c) => ({ ...c, rect: F.rect(c.rect), k: F.dir(c.k) }));
  ctx.feats = lay.feats.map((f) => ({ ...f, x: F.pt(f.x, f.y)[0], y: F.pt(f.x, f.y)[1], k: f.k == null ? null : F.dir(f.k), rect: f.rect ? F.rect(f.rect) : null }));
  dress(ctx);
  cropScene(scene, 2);
  // Prüfen
  const spOk = p.set_pieces.every((s) => !MARK[s] || MARK[s](scene, mp));
  const ok = spOk && sceneOk(scene) && mp.components() === 1 && sceneReachable(scene) && mp.loops() >= ctx.want;
  return { ok, scene, plan: mp, score: mp.regs.length + mp.loops() * 3 + (spOk ? 20 : 0) };
}

// --- Rahmen ---------------------------------------------------------------------------------------------------------

/**
 * Abbildung Rahmen (Wasser fließt nach +x, Länge L, Breite Q) → Karte. out = Kartenseite des Auslasses (0 oben,
 * 1 rechts, 2 unten, 3 links), flipY spiegelt quer. pt in Feldern (stetig), rect für Feldrechtecke, dir für Richtungen.
 */
function frame(L, Q, out, flipY) {
  const mx = out === 3 || out === 0;
  const tr = out === 0 || out === 2;
  const pt = (x, y) => {
    const X = mx ? L - x : x;
    const Y = flipY ? Q - y : y;
    return tr ? [Y, X] : [X, Y];
  };
  const rect = (r) => {
    const [ax, ay] = pt(r.x, r.y);
    const [bx, by] = pt(r.x + r.w, r.y + r.h);
    return { x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay) };
  };
  const dir = (k) => {
    let [dx, dy] = DIRS[k];
    if (mx) dx = -dx;
    if (flipY) dy = -dy;
    if (tr) [dx, dy] = [dy, dx];
    return DIRS.findIndex(([a, b]) => a === dx && b === dy);
  };
  /** Türmitte { x, y, a, w } in Pixeln. */
  const at = (a) => {
    const [x, y] = pt(a.x / C, a.y / C);
    return { ...a, x: Math.round(x * C), y: Math.round(y * C), a: tr ? (a.a ? 0 : 1.571) : a.a };
  };
  return { pt, rect, dir, at, cols: tr ? Q : L, rows: tr ? L : Q, out };
}

/** Grundriss in Kartenkoordinaten übertragen (gleiche Kennungen, Verbindungen mit umgerechneten Türen). */
function mapPlan(plan, F, R) {
  const np = new Plan(F.cols, F.rows, R);
  np.margin = 0;
  for (const reg of plan.regs) {
    const { id, rects, cells, box, circle, kind, ...props } = reg;
    void id;
    void cells;
    void box;
    const cc = circle ? F.pt(circle.cx, circle.cy) : null;
    np.add(kind, { rects: rects.map(F.rect), circle: circle ? { cx: cc[0], cy: cc[1], r: circle.r } : null }, props);
  }
  np.margin = 1;
  const map = new Map();
  np.links = plan.links.map((l) => {
    const nl = { ...l, at: l.at ? F.at(l.at) : null };
    map.set(l, nl);
    return nl;
  });
  for (const reg of np.regs) if (reg.inLink) reg.inLink = map.get(reg.inLink) || null;
  return np;
}

/** Wanddurchbrüche, wo ein Bereich an den Kartenrand stößt (der Kanal läuft dort aus der Karte). */
function edgeGaps(plan) {
  const out = [];
  const { cols, rows } = plan;
  const runs = (cells, horiz, line) => {
    const list = [...cells].sort((a, b) => a - b);
    let s = null;
    let prev = null;
    const flush = () => {
      if (s == null) return;
      const len = prev - s + 1;
      out.push(horiz ? { x: Math.round((s + len / 2) * C), y: line * C, a: 0, w: len * C } : { x: line * C, y: Math.round((s + len / 2) * C), a: 1.571, w: len * C });
    };
    for (const c of list) {
      if (prev != null && c === prev + 1) prev = c;
      else (flush(), (s = c), (prev = c));
    }
    flush();
  };
  for (const reg of plan.regs) {
    const top = [];
    const bot = [];
    const lft = [];
    const rgt = [];
    for (const [x, y] of reg.cells) {
      if (y === 0) top.push(x);
      if (y === rows - 1) bot.push(x);
      if (x === 0) lft.push(y);
      if (x === cols - 1) rgt.push(y);
    }
    if (top.length) runs(top, true, 0);
    if (bot.length) runs(bot, true, rows);
    if (lft.length) runs(lft, false, 0);
    if (rgt.length) runs(rgt, false, cols);
  }
  return out;
}

/** Bereich anlegen, wenn die Felder frei sind und ringsum nur Fels, Kartenrand oder erlaubte Bereiche liegen. */
function tryAdd(plan, kind, rects, props, allow = []) {
  const cells = [];
  const seen = new Set();
  for (const r of rects) {
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        if (x < 0 || y < 0 || x >= plan.cols || y >= plan.rows) return null;
        const k = y * plan.cols + x;
        if (!seen.has(k)) (seen.add(k), cells.push([x, y]));
      }
    }
  }
  const al = new Set(allow.map((a) => a.id ?? a));
  for (const [x, y] of cells) {
    if (plan.own[y * plan.cols + x] !== -1) return null;
    for (const [dx, dy] of N8) {
      const v = plan.at(x + dx, y + dy);
      if (v >= 0 && !al.has(v)) return null;
    }
  }
  plan.margin = 0;
  const reg = plan.add(kind, { rects }, props);
  plan.margin = 1;
  return reg;
}

// --- Kanalnetz (im Rahmen: Wasser fließt nach +x) ------------------------------------------------------------------

/**
 * Hauptsammler mit Knoten (Kreuzungskammern, einfache Abzweige, Absetzbecken), Sammler zu den Rändern, Straßenkanäle
 * zwischen benachbarten Sammlern (Häuserblöcke → Rundwege). Liefert das Netz oder null.
 */
function layNet(ctx) {
  const { plan, R, si, p, sp, lay } = ctx;
  const L = plan.cols;
  const Q = plan.rows;
  const WM = WMAIN[p.size] || 5;
  const cM = WM - 2;
  const end = L - BANK;
  const conn = LOOPS[p.connectivity] ? p.connectivity : 'looping';
  let y = clamp(Math.round(Q / 2 - WM / 2) + R.int(5) - 2, 7, Q - 7 - WM);
  const wantBasin = sp.has('settling_basin') || (si > 0 && R.R() < 0.3);
  const Lb = wantBasin ? 8 + R.int(3) + (si > 1 ? 1 : 0) : 0;
  // Knoten unter den Straßenkreuzungen, über die ganze Länge verteilt
  const stops = [];
  // Abstand so, dass zwischen zwei Kammern immer ein Stück Sammler bleibt (Kammer bis WM + 4 Felder breit)
  for (let x = 7 + R.int(4); x < end - 6; x += Math.max(11, WM + 6) + R.int(5)) stops.push({ type: R.R() < 0.55 ? 'cham' : 'tee', x });
  if (!stops.length) return null;
  if (!stops.some((s) => s.type === 'cham')) stops[R.int(stops.length)].type = 'cham';
  if (sp.has('weir') && stops[stops.length - 1].type !== 'cham') stops[stops.length - 1].type = 'cham';
  for (const s of stops) {
    if (s.type !== 'cham') continue;
    s.w = WM + 3 + R.int(2);
    s.x0 = s.x - (s.w >> 1);
  }
  // Absetzbecken in einer Lücke zwischen zwei Knoten (bevorzugt flussabwärts); fehlt der Platz, entfällt ein Abzweig
  for (let tries = 0; Lb && tries < 4; tries++) {
    const span = (s) => (s.type === 'cham' ? [s.x0, s.x0 + s.w] : [s.x - 2, s.x + 2]);
    const cands = [];
    for (let i = 0; i <= stops.length; i++) {
      const lo = i ? span(stops[i - 1])[1] + 2 : 5;
      const hi = i < stops.length ? span(stops[i])[0] - 2 : end - 3;
      if (hi - lo >= Lb) cands.push([lo, hi, i]);
    }
    if (cands.length) {
      const [lo, hi, i] = cands[cands.length - 1 - (cands.length > 1 && R.R() < 0.35 ? 1 : 0)];
      stops.splice(i, 0, { type: 'settle', x0: lo + R.int(hi - lo - Lb + 1), w: Lb });
      break;
    }
    // kein Platz: ein Abzweig entfällt, notfalls eine Kammer (die letzte bleibt, wenn ein Überlaufwehr verlangt ist)
    const tees = stops.filter((q) => q.type === 'tee');
    const chams = stops.filter((q) => q.type === 'cham').slice(0, sp.has('weir') ? -1 : undefined);
    const drop = tees.length ? tees[tees.length - 1] : stops.filter((q) => q.type === 'cham').length > 1 ? chams[chams.length - 1] : null;
    if (!drop) break;
    stops.splice(stops.indexOf(drop), 1);
  }
  const mains = [];
  let x = 0;
  let prev = null;
  let pend = [];
  const addRun = (x1) => {
    if (x1 - x < 2) return false;
    const reg = tryAdd(plan, 'corr', [{ x, y, w: x1 - x, h: WM }], { purpose: 'tunnel', sewer: 'main', W: WM, c: cM, floor: 'stone' }, prev ? [prev] : []);
    if (!reg) return false;
    reg.y0 = y;
    if (prev) plan.link(prev, reg, 'open');
    mains.push(reg);
    for (const t of pend) (t.parent = reg), (t.y0 = y), (t.my = y);
    pend = [];
    prev = reg;
    return reg;
  };
  // Rinne des Hauptsammlers: gerade unter der Straße, nur das Absetzbecken unterbricht sie
  let chanFrom = 0;
  for (const s of stops) {
    if (s.type === 'tee') {
      pend.push(s);
      continue;
    }
    if (!addRun(s.x0)) return null;
    s.my = y;
    if (s.type === 'cham') {
      // Kreuzungskammer: breiter Ringweg um die durchlaufende Rinne
      const a = (s.w - WM) >> 1;
      s.y0 = y - a;
      const ch = tryAdd(plan, 'room', [{ x: s.x0, y: s.y0, w: s.w, h: s.w }], { purpose: 'junction', sewer: 'junction', floor: 'stone' }, [prev]);
      if (!ch) return null;
      plan.link(prev, ch, 'open');
      s.reg = ch;
      prev = ch;
    } else {
      // Absetzbecken: der Sammler weitet sich, das Becken ist tiefer, ringsum ein Gehweg
      const st = tryAdd(plan, 'room', [{ x: s.x0, y: y - 1, w: s.w, h: WM + 2 }], { purpose: 'settle', sewer: 'settle', floor: 'stone' }, [prev]);
      if (!st) return null;
      plan.link(prev, st, 'open');
      s.reg = st;
      lay.feats.push({ t: 'pool', x: s.x0 + 1, y, rect: { x: s.x0 + 1, y, w: s.w - 2, h: WM }, foul: true, reg: st.id, settle: true });
      lay.strips.push({ rect: { x: chanFrom, y: y + 1, w: s.x0 + 1.5 - chanFrom, h: cM }, k: 1, c: cM, cls: 'main', both: true, soft: [chanFrom > 0, true] });
      chanFrom = s.x0 + s.w - 1.5;
      prev = st;
    }
    x = s.x0 + s.w;
  }
  const last = addRun(end);
  if (!last) return null;
  lay.strips.push({ rect: { x: chanFrom, y: y + 1, w: end - chanFrom, h: cM }, k: 1, c: cM, cls: 'main', both: true, soft: [chanFrom > 0, false] });
  const mainY = y;
  // Auslass: Bogen in der Stirnwand, dahinter Ufersims und Fluss (über den Kartenrand hinaus)
  lay.gaps.push({ x: end * C, y: (mainY + WM / 2) * C, a: 1.571, w: WM * C });
  lay.feats.push({ t: 'outfall', x: end, y: mainY + WM / 2, k: 1, n: WM, c: cM });
  bank(ctx, end, mainY + 1, cM);

  // --- Sammler ------------------------------------------------------------------------------------------------------
  const secs = [];
  const joints = stops.filter((s) => s.type !== 'settle');
  let edgeN = 0;
  for (const [i, s] of joints.entries()) {
    // an der letzten Kammer bleibt bei verlangtem Überlaufwehr eine Seite frei für den Entlastungskanal
    const both = R.R() < (conn === 'linear' ? 0.15 : 0.5) && !(sp.has('weir') && s === joints[joints.length - 1]);
    const first = R.R() < 0.5 ? -1 : 1;
    for (const side of both ? [first, -first] : [first]) {
      const parent = s.type === 'cham' ? s.reg : s.parent;
      if (!parent) continue;
      const bx = s.type === 'cham' ? s.x0 + 1 + R.int(Math.max(1, s.w - 5)) : s.x - 1;
      const pTop = s.y0;
      const pBot = s.type === 'cham' ? s.y0 + s.w : s.y0 + WM;
      // zum Rand (Zugang) oder Sackgasse mit Ende im Fels
      const toEdge = R.R() < (edgeN < 1 ? 0.8 : 0.55) || (i === joints.length - 1 && edgeN === 0);
      let y0;
      let y1;
      if (side < 0) {
        y1 = pTop;
        y0 = toEdge ? 0 : 2 + R.int(Math.max(1, pTop - 9));
      } else {
        y0 = pBot;
        y1 = toEdge ? Q : Q - 2 - R.int(Math.max(1, Q - pBot - 9));
      }
      if (y1 - y0 < 4) continue;
      const reg = tryAdd(plan, 'corr', [{ x: bx, y: y0, w: 3, h: y1 - y0 }], { purpose: 'tunnel', sewer: 'coll', W: 3, c: 1, floor: 'stone', side, edge: toEdge, deadEnd: !toEdge }, [parent]);
      if (!reg) continue;
      plan.link(parent, reg, 'open');
      if (toEdge) edgeN++;
      reg.bx = bx;
      reg.y0 = y0;
      reg.y1 = y1;
      reg.joint = s;
      secs.push(reg);
      // Rinne: vom Rand bzw. Ende bis an die Rinne des Hauptsammlers (Mündung über eine Stufe), wo sie unter dem Gehweg
      // bzw. dem Ringweg der Kammer durchläuft, liegen Gitterroste
      const k = side < 0 ? 2 : 0;
      const ya = side < 0 ? y0 : s.my + WM - 1;
      const yb = side < 0 ? s.my + 1 : y1;
      lay.strips.push({ rect: { x: bx + 1, y: ya, w: 1, h: yb - ya }, k, c: 1, cls: 'coll', reg: reg.id, both: true, soft: [false, false], edge: toEdge, dead: !toEdge });
      const r0 = side < 0 ? pTop : s.my + WM - 1;
      const r1 = side < 0 ? s.my + 1 : pBot;
      for (let ry = r0; ry < r1; ry++) lay.cross.push({ rect: { x: bx + 1, y: ry, w: 1, h: 1 }, k, c: 1 });
      if (!toEdge) lay.feats.push({ t: 'deadEnd', x: bx + 1.5, y: side < 0 ? y0 : y1, k: side < 0 ? 0 : 2, reg: reg.id });
    }
  }
  if (!secs.length) return null;

  // --- Straßenkanäle zwischen benachbarten Sammlern (Häuserblöcke) -------------------------------------------------
  const wantLoops = LOOPS[conn][si];
  let loops = 0;
  const streets = [];
  for (const side of [-1, 1]) {
    const list = secs.filter((s) => s.side === side).sort((a, b) => a.bx - b.bx);
    for (let i = 0; i + 1 < list.length && loops < wantLoops + (conn === 'looping' ? 1 : 0); i++) {
      const a = list[i];
      const b = list[i + 1];
      if (b.bx - (a.bx + 3) < 3) continue;
      // gemeinsame Höhe, mindestens drei Felder Fels zum Hauptsammler
      const mainEdge = side < 0 ? Math.min(a.y1, b.y1) : Math.max(a.y0, b.y0);
      const lo = side < 0 ? Math.max(a.y0, b.y0) + 1 : mainEdge + 3;
      const hi = side < 0 ? mainEdge - 5 : Math.min(a.y1, b.y1) - 3;
      if (hi < lo) continue;
      const ys = lo + R.int(hi - lo + 1);
      const reg = tryAdd(plan, 'corr', [{ x: a.bx + 3, y: ys, w: b.bx - a.bx - 3, h: 2 }], { purpose: 'tunnel', sewer: 'street', W: 2, c: 1, floor: 'stone' }, [a, b]);
      if (!reg) continue;
      plan.link(a, reg, 'open');
      plan.link(reg, b, 'open');
      const row = ys + R.int(2);
      reg.chanRow = row;
      lay.strips.push({ rect: { x: a.bx + 3, y: row, w: b.bx + 1 - (a.bx + 3), h: 1 }, k: 1, c: 1, cls: 'street', reg: reg.id, both: false, soft: [false, false] });
      lay.cross.push({ rect: { x: b.bx, y: row, w: 1, h: 1 }, k: 1, c: 1 });
      streets.push(reg);
      loops++;
    }
  }
  // Straßenkanal vom Kartenrand (oberhalb) in den ersten Sammler: ein weiterer Zugang
  if (conn !== 'linear') {
    for (const s of shuffle(R, secs.filter((q) => q.bx >= 7))) {
      if (R.R() < 0.45) continue;
      const lo = s.side < 0 ? s.y0 + 1 : s.joint.type === 'cham' ? s.joint.y0 + s.joint.w + 3 : s.joint.y0 + WM + 3;
      const hi = s.side < 0 ? (s.joint.type === 'cham' ? s.joint.y0 : s.joint.y0) - 5 : s.y1 - 3;
      if (hi < lo) continue;
      // nur, wenn links davon kein anderer Sammler auf dieser Seite liegt
      if (secs.some((q) => q !== s && q.side === s.side && q.bx < s.bx)) continue;
      const ys = lo + R.int(hi - lo + 1);
      const reg = tryAdd(plan, 'corr', [{ x: 0, y: ys, w: s.bx, h: 2 }], { purpose: 'tunnel', sewer: 'street', W: 2, c: 1, floor: 'stone' }, [s]);
      if (!reg) continue;
      plan.link(reg, s, 'open');
      const row = ys + R.int(2);
      lay.strips.push({ rect: { x: 0, y: row, w: s.bx + 1, h: 1 }, k: 1, c: 1, cls: 'street', reg: reg.id, both: false, soft: [false, false], edge: true });
      lay.cross.push({ rect: { x: s.bx, y: row, w: 1, h: 1 }, k: 1, c: 1 });
      streets.push(reg);
      break;
    }
  }
  return { WM, cM, end, mainY, stops, mains, secs, streets, joints };
}

/** Ufersims und Fluss hinter dem Auslass (Höhlenboden mit Wasser, läuft über die Kartenränder). */
function bank(ctx, end, chanY, c) {
  const { R, plan, lay } = ctx;
  const Q = plan.rows;
  const L = plan.cols;
  const line = (x, r) => {
    const pts = [];
    for (let y = -1.5; y <= Q + 1.6; y += 2.2) pts.push([x + R.rnd(-0.18, 0.18), y]);
    return { r, pts };
  };
  lay.cave.push(line(end + 1.35, 1.4), line(L - 0.4, 1.6));
  lay.water.push(line(L - 0.15, 1.55));
  // das Abwasser fließt über den Sims in den Fluss
  lay.water.push({ r: c / 2, pts: [[end - 0.1, chanY + c / 2], [end + 1.2, chanY + c / 2 + R.rnd(-0.2, 0.2)], [L - 1.2, chanY + c / 2]] });
  ctx.bank = { end, chanY, c };
}

// --- Kammern und Anbauten -------------------------------------------------------------------------------------------

/** Zisterne, Versteck, Pumpenraum, Überlaufwehr, alte Gänge und die übrigen Glanzstücke an das Netz bauen. */
function layRooms(ctx) {
  const { plan, R, si, p, sp, lay, net } = ctx;
  const side = [...net.secs, ...net.streets];
  const pickParent = (filter = () => true) => shuffle(R, side.filter(filter));
  const conn = p.connectivity;
  // Überlaufwehr: an der letzten Kreuzungskammer in einen tieferen Entlastungskanal, der neben dem Hauptsammler zum
  // Fluss läuft
  if (sp.has('weir') || (si === 2 && R.R() < 0.3)) relief(ctx);
  // verlangte Glanzstücke zuerst (sie brauchen den meisten Platz): alte Gewölbe im Fels zwischen den Kanälen, über
  // alte Gänge angeschlossen, die großen zuerst
  const vaults = p.set_pieces.filter((k) => VAULT[k]).map((k) => [k, VAULT[k](ctx)]).sort((a, b) => b[1].w * b[1].h - a[1].w * a[1].h);
  for (const [, v] of vaults) {
    const spec = shapeOf(ctx, v.kind, v.w, v.h);
    placeFree(ctx, spec, { purpose: v.purpose, floor: 'stone', ...v.props }, 'arch', v.purpose === 'pitcorr' ? 'door' : R.R() < 0.5 ? 'door' : 'open') || placeFree(ctx, shapeOf(ctx, v.kind, v.h, v.w), { purpose: v.purpose, floor: 'stone', ...v.props }, 'arch', 'door');
  }
  // Zisterne mit Säulenraster: an einem Sammler oder Straßenkanal, hinter einer eisernen Tür
  if (sp.has('cistern') || conn === 'hub' || (si > 0 && R.R() < 0.45)) {
    const want = [[10, 8], [12, 9], [14, 10]][si];
    const mid = (q) => Math.hypot(q.box.cx - plan.cols / 2, q.box.cy - plan.rows / 2);
    let done = false;
    for (const parent of (conn === 'hub' ? pickParent().sort((a, b) => mid(a) - mid(b)) : pickParent()).slice(0, 6)) {
      const [w, h] = R.R() < 0.5 ? want : [want[1], want[0]];
      const res = attach(plan, parent, { rects: [{ x: 0, y: 0, w, h }], w, h }, { mode: 'corr', wid: 2, len: 2 + R.int(2), props: { purpose: 'scistern', sewer: 'cistern', floor: 'stone' } });
      if (!res) continue;
      done = true;
      res.conn.sewer = 'old';
      res.conn.purpose = 'passage';
      connect(plan, res, 'open', 'door');
      res.reg.inLink = plan.links[plan.links.length - 1];
      // Mitte des Netzes: weitere Zugänge zur Zisterne
      if (conn === 'hub') {
        const c = res.reg.box;
        const near = side.filter((q) => q !== parent).map((q) => [q, Math.hypot(q.box.cx - c.cx, q.box.cy - c.cy) + R.rnd(0, 3)]).sort((a, b) => a[1] - b[1]);
        let made = 0;
        for (const [q] of near.slice(0, 5)) if (made < 2 && oldPassage(ctx, res.reg, q, 'arch', 'open', 20)) made++;
      }
      break;
    }
    // kein Platz direkt an einem Kanal: in einer freien Stelle des Felses, über einen alten Gang angeschlossen
    if (!done && sp.has('cistern')) placeFree(ctx, shapeOf(ctx, 'rect', want[0], want[1]), { purpose: 'scistern', sewer: 'cistern', floor: 'stone' });
  }
  // Versteck (Diebe, Schmuggler): trockene Kammern eine Stufe über dem Wasser, eiserne Tür, Lager dahinter,
  // geheimer Ausgang
  if (sp.has('hideout') || p.inhabitants === 'thieves') {
    // am liebsten jenseits der Rinne eines Straßenkanals: hinüber kommt nur, wer die Bohle hat (die Diebe ziehen sie ein)
    const tries = [...pickParent((q) => q.chanRow != null).slice(0, 4).map((q) => [q, (c, k) => k % 2 === 0 && c[1] === q.chanRow]), ...pickParent().slice(0, 6).map((q) => [q, null])];
    let done = false;
    for (const [parent, pFilter] of tries) {
      const res = attach(plan, parent, { rects: [{ x: 0, y: 0, w: 6, h: 5 }], w: 6, h: 5 }, { mode: 'pass', wid: 1, pFilter, props: { purpose: 'hideout', sewer: 'hideout', floor: 'woodDark' } });
      if (!res) continue;
      done = true;
      if (pFilter) res.conn.plank = true;
      res.conn.purpose = 'stepsUp';
      connect(plan, res, 'open', 'locked');
      res.reg.inLink = plan.links[plan.links.length - 1];
      const den = res.reg;
      const st = attach(plan, den, { rects: [{ x: 0, y: 0, w: 4, h: 4 }], w: 4, h: 4 }, { mode: 'abut', wid: 1, props: { purpose: 'hstore', sewer: 'hideout', floor: 'wood' } });
      if (st) connect(plan, st, 'door');
      for (const q of pickParent((q) => q !== parent).slice(0, 6)) if (oldPassage(ctx, st ? st.reg : den, q, 'secret', 'open', 18)) break;
      break;
    }
    // sonst ein abgelegenes Versteck hinter einem alten Gang mit verschlossener Tür
    if (!done) {
      const den = placeFree(ctx, shapeOf(ctx, 'rect', 6, 5), { purpose: 'hideout', sewer: 'hideout', floor: 'woodDark' }, 'secret', 'locked');
      if (den) {
        const st = attach(plan, den, { rects: [{ x: 0, y: 0, w: 4, h: 4 }], w: 4, h: 4 }, { mode: 'abut', wid: 1, props: { purpose: 'hstore', sewer: 'hideout', floor: 'wood' } });
        if (st) connect(plan, st, 'door');
      }
    }
  }
  // Pumpenraum hinter einer Tür an einer Kreuzungskammer
  const chams = net.stops.filter((s) => s.type === 'cham' && s.reg).map((s) => s.reg);
  if (chams.length && (sp.has('sluice') || si > 0) && R.R() < 0.6) {
    for (const parent of shuffle(R, [...chams])) {
      const res = attach(plan, parent, { rects: [{ x: 0, y: 0, w: 5, h: 4 }], w: 5, h: 4 }, { mode: 'pass', wid: 1, props: { purpose: 'pump', sewer: 'pump', floor: 'stone' } });
      if (!res) continue;
      connect(plan, res, 'open', 'door');
      res.reg.inLink = plan.links[plan.links.length - 1];
      break;
    }
  }
  // alte Gänge (römisch, mittelalterlich): Abkürzungen zwischen Kanälen, die im Netz weit auseinander liegen
  const want = { linear: 0, branching: 0, looping: si > 0 ? 1 : R.int(2), hub: 1 }[conn] ?? 0;
  for (let k = 0, made = 0; k < 3 && made < want + (p.ruin >= 2 && conn !== 'linear' ? 1 : 0); k++) if (oldLoop(ctx)) made++;
}

/** Entlastungskanal vom Überlaufwehr der letzten Kreuzungskammer zum Fluss. */
function relief(ctx) {
  const { plan, R, lay, net } = ctx;
  const s = [...net.stops].reverse().find((q) => q.type === 'cham' && q.reg);
  if (!s) return false;
  const used = new Set(net.secs.filter((q) => q.joint === s).map((q) => q.side));
  for (const [side, vl] of shuffle(R, [-1, 1]).flatMap((sd) => [4, 5, 3, 6].map((l) => [sd, l]))) {
    if (used.has(side)) continue;
    const vx = s.x0 + ((s.w - 4) >> 1);
    const yEdge = side < 0 ? s.y0 : s.y0 + s.w;
    const yh = side < 0 ? yEdge - vl - 4 : yEdge + vl;
    if (yh < 2 || yh + 4 > plan.rows - 2) continue;
    const rects = side < 0 ? [{ x: vx, y: yh + 4, w: 4, h: vl }, { x: vx, y: yh, w: net.end - vx, h: 4 }] : [{ x: vx, y: yEdge, w: 4, h: vl }, { x: vx, y: yh, w: net.end - vx, h: 4 }];
    const reg = tryAdd(plan, 'corr', rects, { purpose: 'relief', sewer: 'relief', W: 4, c: 2, floor: 'stone' }, [s.reg]);
    if (!reg) continue;
    plan.link(s.reg, reg, 'open');
    const k = side < 0 ? 0 : 2;
    // senkrecht von der Rinne des Hauptsammlers bis an die waagrechte Rinne, dann zum Fluss
    const WM = net.WM;
    const ya = side < 0 ? yh + 3 : s.my + WM - 1;
    const yb = side < 0 ? s.my + 1 : yh + 1;
    lay.strips.push({ rect: { x: vx + 1, y: ya, w: 2, h: yb - ya }, k, c: 2, cls: 'relief', reg: reg.id, both: true, soft: [false, false] });
    lay.strips.push({ rect: { x: vx + 1, y: yh + 1, w: net.end - (vx + 1), h: 2 }, k: 1, c: 2, cls: 'relief', reg: reg.id, both: true, soft: [false, false] });
    const r0 = side < 0 ? s.y0 : s.my + WM - 1;
    const r1 = side < 0 ? s.my + 1 : s.y0 + s.w;
    for (let ry = r0; ry < r1; ry++) lay.cross.push({ rect: { x: vx + 1, y: ry, w: 2, h: 1 }, k, c: 2 });
    lay.feats.push({ t: 'weir', x: vx + 2, y: side < 0 ? s.y0 - 1.5 : s.y0 + s.w + 1.5, k, reg: reg.id });
    lay.gaps.push({ x: net.end * C, y: (yh + 2) * C, a: 1.571, w: 4 * C });
    lay.feats.push({ t: 'mouthGrate', x: net.end - 0.5, y: yh + 2, k: 1, c: 2 });
    if (level(ctx.p, 'relief') > 0) lay.water.push({ r: 1, pts: [[net.end - 0.1, yh + 2], [plan.cols - 1.2, yh + 2 + R.rnd(-0.2, 0.2)]] });
    return true;
  }
  return false;
}

/** Alter Gang zwischen zwei Bereichen (A* durch den Fels): Türen tA an a, tB an b. */
function oldPassage(ctx, a, b, tA, tB, maxLen = 24) {
  const { plan, p } = ctx;
  // Suche begrenzen: höchstens etwas länger als der Abstand der beiden (eine vergebliche Suche ist sonst teuer)
  const gap = Math.max(0, Math.max(a.box.x, b.box.x) - Math.min(a.box.x + a.box.w, b.box.x + b.box.w)) + Math.max(0, Math.max(a.box.y, b.box.y) - Math.min(a.box.y + a.box.h, b.box.y + b.box.h));
  maxLen = Math.min(maxLen, gap + 10);
  const rt = route(plan, a, b, { maxLen: maxLen + 2 });
  if (!rt || rt.len > maxLen) return null;
  const corr = plan.add('corr', { rects: rt.rects }, { purpose: 'passage', sewer: 'old', floor: 'earth', ruin: p.ruin >= 3 });
  plan.link(a, corr, tA, blockEdge(rt.first[0], rt.first[1], rt.startK));
  plan.link(corr, b, tB, blockEdge(rt.last[0], rt.last[1], rt.endK));
  return corr;
}

/** Rundweg aus einem alten Gang: zwei Kanäle, die auf der Karte nah, im Netz aber weit auseinander liegen. */
function oldLoop(ctx) {
  const { plan, R } = ctx;
  const regs = plan.regs.filter((r) => r.sewer && r.sewer !== 'main' && r.sewer !== 'old' && r.kind !== 'pass');
  const cands = [];
  for (const a of regs) {
    const hops = plan.hops(a.id);
    for (const b of regs) {
      if (b.id <= a.id || hops[b.id] < 3) continue;
      const gx = Math.max(0, Math.max(a.box.x, b.box.x) - Math.min(a.box.x + a.box.w, b.box.x + b.box.w));
      const gy = Math.max(0, Math.max(a.box.y, b.box.y) - Math.min(a.box.y + a.box.h, b.box.y + b.box.h));
      if (gx + gy < 2 || gx + gy > 14) continue;
      cands.push([a, b, gx + gy - hops[b.id] * 1.5 + R.rnd(0, 4)]);
    }
  }
  cands.sort((x, y) => x[2] - y[2]);
  for (const [a, b] of cands.slice(0, 6)) {
    const t = R.R() < 0.4 ? 'secret' : 'arch';
    if (oldPassage(ctx, a, b, t, 'arch', 22)) return true;
  }
  return false;
}

/** Raumform (Felder relativ) für placeFree; lange Formen zufällig quer oder längs. */
function shapeOf(ctx, kind, w, h) {
  const [a, b] = ctx.R.R() < 0.5 ? [w, h] : [h, w];
  return shape(ctx.R, kind, a, b, ctx.R.int(4));
}

/**
 * Raum an einer freien Stelle des Felses (mindestens drei Felder Fels zu allem anderen, möglichst nah an einem Kanal)
 * und über einen alten Gang an den nächsten Kanal anschließen: Tür tA am Kanal, tB am Raum. Liefert den Raum oder null.
 */
function placeFree(ctx, spec, props, tA = 'arch', tB = 'door') {
  const { plan, R } = ctx;
  const { cols, rows } = plan;
  // Abstand jedes Felds zum nächsten Bereich (Breitensuche über das Raster)
  const D = new Int16Array(cols * rows).fill(999);
  const q = [];
  for (let i = 0; i < cols * rows; i++) if (plan.own[i] >= 0) (D[i] = 0), q.push(i);
  for (let h = 0; h < q.length; h++) {
    const i = q[h];
    const x = i % cols;
    const y = (i - x) / cols;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const j = ny * cols + nx;
      if (D[j] > D[i] + 1) (D[j] = D[i] + 1), q.push(j);
    }
  }
  const rel = plan.cellsOfRel(spec);
  const cands = [];
  for (let oy = 2; oy + spec.h <= rows - 2; oy++) {
    for (let ox = 2; ox + spec.w <= cols - 2; ox++) {
      let mn = 999;
      for (const [x, y] of rel) {
        const d = D[(oy + y) * cols + ox + x];
        if (d < mn) mn = d;
        if (d < 3) break;
      }
      // drei Felder Fels ringsum (Platz für den Gang), zur Not zwei
      if (mn >= 3) cands.push([ox, oy, mn + (mn < 4 ? 4 : 0) + R.R() * 2]);
    }
  }
  cands.sort((a, b) => a[2] - b[2]);
  const tunnels = plan.regs.filter((r) => r.sewer && r.sewer !== 'old' && r.kind !== 'pass' && !['hideout', 'cistern', 'pump', 'vault'].includes(r.sewer));
  for (const [ox, oy] of cands.slice(0, 8)) {
    const reg = plan.add('room', moveShape(spec, ox, oy), props);
    const near = tunnels.map((t) => [t, Math.max(0, Math.max(t.box.x, reg.box.x) - Math.min(t.box.x + t.box.w, reg.box.x + reg.box.w)) + Math.max(0, Math.max(t.box.y, reg.box.y) - Math.min(t.box.y + t.box.h, reg.box.y + reg.box.h))]).sort((a, b) => a[1] - b[1]);
    for (const [t] of near.slice(0, 2)) {
      const corr = oldPassage(ctx, t, reg, tA, tB, 20);
      if (corr) {
        reg.inLink = plan.links[plan.links.length - 1];
        return reg;
      }
    }
    plan.pop();
  }
  return null;
}

// --- Einrichtung (Kartenkoordinaten) --------------------------------------------------------------------------------

/** Drehung eines Stücks, das nach rechts fließt, für Fließrichtung k. */
const flowRot = (k) => [270, 0, 90, 180][k];
/** Wasserstand je Kanalart und Einstellung „Wasser“. */
function level(p, cls) {
  const w = p.water;
  if (w === 'dry') return cls === 'main' ? 1 : 0;
  if (w === 'flooded') return 3;
  if (w === 'stream') return cls === 'street' || cls === 'relief' ? 1 : 2;
  return cls === 'main' ? 2 : cls === 'relief' ? 0 : 1;
}

function dress(ctx) {
  const { d, R, p, plan, scene, o } = ctx;
  const busy = [];
  const busyAt = (x, y, r = 1.6) => busy.some(([bx, by, br]) => Math.hypot(bx - x, by - y) < br + r);
  const push = (t, x, y, rot, v, s = 1) => {
    const ob = { id: o.uid(), t, x: Math.round(x * C), y: Math.round(y * C), rot: ((Math.round(rot) % 360) + 360) % 360, s, v };
    scene.objects.push(ob);
    return ob;
  };
  const solid = (rect, tag) => {
    const b = { x: (rect.x + rect.w / 2) * C, y: (rect.y + rect.h / 2) * C, hw: (rect.w * C) / 2 - 3, hh: (rect.h * C) / 2 - 3, rot: 0, t: tag };
    d.solid.push(b);
    d.flats.push(b);
  };
  // 1. Rinnen: Seitenkanäle zuerst, der Hauptsammler darüber (seine Bordkante wird zur Stufe der Mündung)
  const order = [...ctx.strips].sort((a, b) => (a.cls === 'main') - (b.cls === 'main'));
  for (const st of order) {
    placeStrip(ctx, st, push);
    solid(st.rect, 'water');
  }
  // 2. Becken (Kreuzungskammer, Absetzbecken)
  for (const f of ctx.feats.filter((q) => q.t === 'pool')) {
    const r = f.rect;
    const horiz = r.w >= r.h;
    push('deepPool', r.x + r.w / 2, r.y + r.h / 2, horiz ? 0 : 90, vPool(horiz ? r.w : r.h, horiz ? r.h : r.w, true));
    solid(r, 'pool');
    busy.push([r.x + r.w / 2, r.y + r.h / 2, Math.max(r.w, r.h) / 2]);
  }
  // 3. Gitterroste, wo eine Rinne unter einem Gehweg durchläuft
  for (const c of ctx.cross) {
    const r = c.rect;
    push('sewerGrate', r.x + r.w / 2, r.y + r.h / 2, flowRot(c.k) + 90, vGrate(1, c.c));
    busy.push([r.x + r.w / 2, r.y + r.h / 2, 1]);
  }
  // 4. Auslass, Wehr, Gitter am Ausfluss des Entlastungskanals
  for (const f of ctx.feats) {
    if (f.t === 'outfall') {
      push('outfall', f.x, f.y, [180, 270, 0, 90][f.k], vOutfall(f.n, f.c));
      busy.push([f.x, f.y, 2]);
    } else if (f.t === 'weir') {
      push('weir', f.x, f.y, [180, 270, 0, 90][f.k], R.int(100));
      busy.push([f.x, f.y, 2]);
      // die Gehwege steigen neben dem Wehr eine Stufe hinab
      const [dx, dy] = DIRS[f.k];
      for (const sg of [-1, 1]) {
        const sx = f.x - dy * sg * 1.5;
        const sy = f.y + dx * sg * 1.5;
        d.put(null, 'steps', sx * C, sy * C, [180, 270, 0, 90][f.k], { v: 0, rug: true, force: true });
      }
    } else if (f.t === 'mouthGrate') {
      push('sewerGrate', f.x, f.y, flowRot(f.k) + 90, vGrate(p.ruin >= 2 ? 2 : 0, f.c));
    }
  }
  // 5. Gitter an den Zuläufen vom Kartenrand, Schütz in einem Sammler nahe der Mündung
  for (const st of ctx.strips.filter((q) => q.edge)) {
    const a = stripAxis(st);
    const u = a.up + a.sgnUp * -1.5;
    const [x, y] = a.at(u);
    if (R.R() < 0.75) push('sewerGrate', x, y, flowRot(st.k) + 90, vGrate(p.ruin >= 2 && R.R() < 0.6 ? 2 : 0, st.c));
    busy.push([x, y, 1.2]);
  }
  const colls = shuffle(R, ctx.strips.filter((q) => q.cls === 'coll' && a2len(q) >= 7));
  const nSluice = ctx.sp.has('sluice') ? 1 + (ctx.si > 1 ? 1 : 0) : ctx.si > 0 && R.R() < 0.4 ? 1 : 0;
  for (const st of colls.slice(0, nSluice)) {
    const a = stripAxis(st);
    const u = a.down - a.sgnDown * (3.5 + R.int(2));
    const [x, y] = a.at(u);
    if (busyAt(x, y, 1)) continue;
    const ob = push('sluiceGate', x, y, flowRot(st.k) + 90, vSluice(st.c, R.R() < 0.4));
    d.solid.push({ x: ob.x, y: ob.y, hw: (st.c * C + 40) / 2, hh: 30, rot: ob.rot, t: 'sluice' });
    busy.push([x, y, 1.5]);
  }
  if (ctx.sp.has('sluice') && !has(scene, 'sluiceGate')) {
    // kein Sammler lang genug: das Schütz sitzt im Hauptsammler vor dem Auslass
    const st = ctx.strips.find((q) => q.cls === 'main' && a2len(q) >= 5);
    if (st) {
      const a = stripAxis(st);
      const [x, y] = a.at(a.down - a.sgnDown * 2.5);
      const ob = push('sluiceGate', x, y, flowRot(st.k) + 90, vSluice(Math.min(3, st.c), false));
      d.solid.push({ x: ob.x, y: ob.y, hw: (Math.min(3, st.c) * C + 40) / 2, hh: 30, rot: ob.rot, t: 'sluice' });
      busy.push([x, y, 1.5]);
    }
  }
  // 6. Bohlenstege über die Rinne alle 8–12 Felder (wo es auf beiden Seiten Gehwege gibt)
  for (const st of ctx.strips.filter((q) => q.both)) {
    const a = stripAxis(st);
    const len = a2len(st);
    for (let u = 3 + R.int(4); u < len - 2; u += 8 + R.int(5)) {
      const [x, y] = a.at(a.up + a.sgnDown * u);
      if (busyAt(x, y, 1.4)) continue;
      const fallen = p.ruin >= 2 && R.R() < 0.25;
      if (fallen) {
        // abgetrieben: liegt schräg in der Rinne
        push('plankBridge', x + R.rnd(-0.3, 0.3), y + R.rnd(-0.3, 0.3), flowRot(st.k) + R.rnd(-30, 30), vPlank(Math.max(1, st.c - 1), 1));
      } else push('plankBridge', x, y, flowRot(st.k) + 90 + R.rnd(-4, 4), vPlank(st.c, R.R() < 0.4 ? 1 : 0));
      busy.push([x, y, 1]);
    }
  }
  // 7. Straßengitter mit Tageslicht alle 15–30 Felder, Einstiegsschächte an Kreuzungen und Sackgassen
  for (const st of ctx.strips.filter((q) => q.cls !== 'relief')) {
    const a = stripAxis(st);
    const len = a2len(st);
    for (let u = 4 + R.int(8); u < len - 3; u += 15 + R.int(12)) {
      const [x, y] = a.at(a.up + a.sgnDown * u);
      if (busyAt(x, y, 1.2)) continue;
      push('streetGrate', x, y, R.int(4) * 90, R.int(1000));
      busy.push([x, y, 1]);
    }
  }
  const junctions = plan.regs.filter((r) => r.purpose === 'junction');
  for (const reg of junctions) {
    // Schacht in einer Ecke des Ringwegs, die Steigeisen an der Wand
    const spots = shuffle(R, d.wallSpots(reg).filter((s) => cornerish(plan, reg, s)));
    for (const s of spots) if (d.atWall(reg, 'manhole', s, { v: 0, rug: true, depth: 70, gap: -9 })) break;
    // Deckung auf dem Ringweg: Fässer, Kisten, Werkzeug der Kanalarbeiter in den Ecken
    cornerFill(ctx, reg, ['barrel', 'crate', 'ropeCoil', 'barrel', 'crate'], 1 + R.int(3));
  }
  for (const f of ctx.feats.filter((q) => q.t === 'deadEnd')) deadEnd(ctx, f, push, busy);
  // 8. Rohrmündungen an den Wänden der Sammler
  for (const reg of plan.regs.filter((r) => r.sewer === 'main' || r.sewer === 'coll')) {
    const n = Math.floor(reg.cells.length / 40 + R.R() * 0.8);
    if (n) d.alongWalls(reg, 'pipeMouth', n, { depth: 56, gap: -12, margin: -18 });
  }
  // 9. Räume
  for (const reg of plan.regs) {
    if (reg.purpose === 'scistern') cistern(ctx, reg);
    else if (reg.purpose === 'pvault') pillarVault(ctx, reg);
    else if (reg.purpose === 'settle') settle(ctx, reg);
    else if (reg.purpose === 'hideout') hideout(ctx, reg);
    else if (reg.purpose === 'hstore') (d.theme(reg, 'storage', 1), cornerFill(ctx, reg, ['chest', 'treasure'], 1));
    else if (reg.purpose === 'pump') pump(ctx, reg);
    else if (reg.purpose === 'stepsUp') stepsUp(ctx, reg);
    else if (reg.sewer === 'old') oldDress(ctx, reg);
    else if (!reg.sewer && reg.kind === 'room' && ctx.ext.DRESS[reg.purpose]) ctx.ext.DRESS[reg.purpose](ctx, reg);
  }
  // 10. Ufer am Auslass: Boot der Schmuggler, Geröll
  bankDress(ctx);
  // 11. Bewohner und Verfall
  inhabit(ctx);
  decay(ctx, busyAt);
}

/** Länge einer Rinne in Feldern. */
const a2len = (st) => (st.k % 2 ? st.rect.w : st.rect.h);
/** Achse einer Rinne: up/down = Lage der Enden (Felder) längs der Achse, at(u) → Punkt auf der Mittellinie. */
function stripAxis(st) {
  const r = st.rect;
  const horiz = st.k % 2 === 1;
  const lo = horiz ? r.x : r.y;
  const hi = horiz ? r.x + r.w : r.y + r.h;
  const plus = st.k === 1 || st.k === 2;
  const mid = horiz ? r.y + r.h / 2 : r.x + r.w / 2;
  return { up: plus ? lo : hi, down: plus ? hi : lo, sgnDown: plus ? 1 : -1, sgnUp: plus ? -1 : 1, at: (u) => (horiz ? [u, mid] : [mid, u]) };
}

/** Rinne als Folge von Stücken (höchstens 16 Felder), am festen Ende bündig, am weichen (unter dem Becken) überstehend. */
function placeStrip(ctx, st, push) {
  const r = st.rect;
  const horiz = st.k % 2 === 1;
  const len = horiz ? r.w : r.h;
  const lo = horiz ? r.x : r.y;
  const mid = horiz ? r.y + r.h / 2 : r.x + r.w / 2;
  const total = Math.max(2, Math.ceil(len - 1e-6));
  const n = Math.ceil(total / 16);
  const base = Math.floor(total / n);
  const extra = total % n;
  // weiches Ende auf der niedrigen Seite der Achse? (soft = [flussaufwärts, flussabwärts])
  const plus = st.k === 1 || st.k === 2;
  const lowSoft = plus ? st.soft?.[0] : st.soft?.[1];
  const highSoft = plus ? st.soft?.[1] : st.soft?.[0];
  let s = lowSoft && !highSoft ? lo + len - total : !lowSoft && !highSoft ? lo + (len - total) / 2 : lo;
  const lvl = level(ctx.p, st.cls);
  for (let i = 0; i < n; i++) {
    const L = base + (i < extra ? 1 : 0);
    const c = s + L / 2;
    push('sewerWater', horiz ? c : mid, horiz ? mid : c, flowRot(st.k), vSewer(L, st.c, lvl));
    s += L;
  }
}

/** Liegt ein Wandpunkt nahe einer Ecke des Bereichs (zwei Wände)? */
function cornerish(plan, reg, s) {
  const [x, y] = s.cell;
  const [ex, ey] = DIRS[(s.k + 1) % 4];
  return plan.at(x + ex, y + ey) !== reg.id || plan.at(x - ex, y - ey) !== reg.id;
}

/** Sackgasse: Rohr speist die Rinne, Schacht mit Steigeisen nach oben, manchmal ein Gitter oder Einsturz. */
function deadEnd(ctx, f, push, busy) {
  const { d, R, plan } = ctx;
  const reg = plan.regs[f.reg];
  const [dx, dy] = DIRS[f.k];
  // Stirnwand: Wandstellen, deren Fels in Richtung k liegt
  const spots = d.wallSpots(reg).filter((s) => s.k === f.k);
  if (!spots.length) return;
  const midS = spots.reduce((b, s) => (Math.hypot(s.x - f.x * C, s.y - f.y * C) < Math.hypot(b.x - f.x * C, b.y - f.y * C) ? s : b), spots[0]);
  d.atWall(reg, 'pipeMouth', midS, { depth: 56, gap: -12, margin: -18, v: R.int(10) });
  const side = spots.filter((s) => s !== midS);
  const q = R.R();
  if (q < 0.65 && side.length) d.atWall(reg, 'manhole', R.pick(side), { v: 0, rug: true, depth: 70, gap: -9 });
  else if (q < 0.85) push('sewerGrate', f.x - dx * 1.5, f.y - dy * 1.5, flowRot((f.k + 2) % 4) + 90, vGrate(R.R() < 0.5 ? 0 : 2, 1));
  else d.put(reg, 'rubbleHeap', (f.x - dx * 1.2) * C, (f.y - dy * 1.2) * C, f.k % 2 ? 0 : 90, { force: true });
  busy.push([f.x - dx, f.y - dy, 1.5]);
}

/** Zisterne: tiefes, klares Becken mit Säulen alle drei Felder, ringsum ein Gehweg, Licht nur am Eingang. */
function cistern(ctx, reg) {
  const { d, R, p } = ctx;
  const r = mainRect(reg);
  const pw = r.w / C - 2;
  const ph = r.h / C - 2;
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const horiz = pw >= ph;
  d.put(reg, 'deepPool', cx, cy, horiz ? 0 : 90, { v: vPool(horiz ? pw : ph, horiz ? ph : pw, false), rug: true, force: true });
  d.solid.push({ x: cx, y: cy, hw: (pw * C) / 2 - 4, hh: (ph * C) / 2 - 4, rot: 0, t: 'pool' });
  d.flats.push({ x: cx, y: cy, hw: (pw * C) / 2, hh: (ph * C) / 2, rot: 0, t: 'pool' });
  const nx = Math.max(1, Math.round(pw / 3));
  const ny = Math.max(1, Math.round(ph / 3));
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const x = r.x + C + ((i + 0.5) * pw * C) / nx;
      const y = r.y + C + ((j + 0.5) * ph * C) / ny;
      const broken = p.ruin >= 2 && R.R() < 0.12 * p.ruin;
      d.put(reg, broken ? 'pillarBroken' : 'pillar', x, y, broken ? R.int(360) : 0, { force: true, s: broken ? 0.8 : 1 });
    }
  }
  // Licht am Eingang, ein Boot (Schmuggler), Kerzen und Altar (Kult) auf dem Gehweg
  const inL = reg.inLink?.at;
  if (inL) d.near(reg, 'lantern', inL.x + (cx - inL.x) * 0.06, inL.y + (cy - inL.y) * 0.06, 0, { margin: 2 }, 90);
  if (p.inhabitants === 'thieves') {
    for (let k = 0; k < 10; k++) if (d.put(null, 'boat', cx + R.rnd(-0.4, 0.4) * pw * C, cy + R.rnd(-0.4, 0.4) * ph * C, (horiz ? 90 : 0) + R.rnd(-20, 20), { over: (b) => b.t === 'pool' })) break;
  }
  if (p.inhabitants === 'cult') d.alongWalls(reg, 'candles', 3, { rug: true, depth: 48, gap: 4 });
}

/**
 * Säulenhalle: trockene Zisterne mit Säulen alle drei Felder (Dreiviertel-Deckung), Schlamm und Pfützen am Boden;
 * Schmuggler lagern hier ihre Ware.
 */
function pillarVault(ctx, reg) {
  const { d, R, p } = ctx;
  const r = mainRect(reg);
  const W = r.w / C;
  const H = r.h / C;
  const nx = Math.max(1, Math.floor((W - 3) / 3) + 1);
  const ny = Math.max(1, Math.floor((H - 3) / 3) + 1);
  const ox = (W - 3 * (nx - 1)) / 2;
  const oy = (H - 3 * (ny - 1)) / 2;
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const broken = p.ruin >= 2 && R.R() < 0.1 * p.ruin;
      d.put(reg, broken ? 'pillarBroken' : 'pillar', r.x + (ox + 3 * i) * C, r.y + (oy + 3 * j) * C, broken ? R.int(360) : 0, { margin: 2, s: broken ? 0.8 : 1 });
    }
  }
  for (let i = 0; i < Math.round((W * H) / 30); i++) d.scatter(reg, 'silt', 1, { rug: true, v: R.int(100), s: R.rnd(0.5, 0.8) });
  strew(ctx, reg, 'puddle', 1 + R.int(2));
  if (p.ruin >= 1) strew(ctx, reg, 'rubble', p.ruin);
  if (p.inhabitants === 'thieves' || p.inhabitants === 'tribe') {
    cornerFill(ctx, reg, ['crateStack', 'crate', 'barrel', 'sack'], 3);
    wallTorches(ctx, reg, 12, 1);
  }
}

/** Absetzbecken: Schlammbänke am Rand, faulige Luft; eine Bestie haust hier. */
function settle(ctx, reg) {
  const { d, R, p } = ctx;
  const r = mainRect(reg);
  for (let i = 0; i < 3 + R.int(3); i++) d.put(null, 'silt', r.x + R.rnd(0.15, 0.85) * r.w, r.y + (R.R() < 0.5 ? C * 1.2 : r.h - C * 1.2), R.rnd(-15, 15), { v: R.int(100), rug: true, force: true, s: R.rnd(0.6, 0.9) });
  if (p.inhabitants === 'beast' || p.inhabitants === 'vermin') {
    d.near(reg, 'nest', r.x + r.w * 0.5, r.y + C * 0.6, R.int(360), { margin: -30, s: 0.7 }, 200);
    strew(ctx, reg, 'bones', 2);
  }
}

/** Stufen hinauf zum Versteck im Durchlass (Richtung: zum Nachbarfeld, das zum Versteck gehört). */
function stepsUp(ctx, reg) {
  const { plan, R } = ctx;
  const [x, y] = reg.cells[0];
  const k = Math.max(0, DIRS.findIndex(([dx, dy]) => plan.regs[plan.at(x + dx, y + dy)]?.purpose === 'hideout'));
  ctx.d.put(reg, 'steps', (x + 0.5) * C, (y + 0.5) * C, [180, 270, 0, 90][k], { v: 0, rug: true, force: true });
  if (!reg.plank) return;
  // die eingezogene Bohle liegt hinter der Tür im Versteck
  const [dx, dy] = DIRS[k];
  const den = plan.regs[plan.at(x + dx, y + dy)];
  ctx.d.put(den, 'plankBridge', (x + 0.5 + dx * 1.2 + dy * 1.2) * C, (y + 0.5 + dy * 1.2 + dx * 1.2) * C, (k % 2 ? 0 : 90) + R.rnd(-8, 8), { v: vPlank(1, 1), rug: true, margin: 0 });
}

/** Versteck: Tisch mit Hockern, Schlafplätze, Truhen, Waffen, Laternen, Treppe hinauf in einen Keller. */
function hideout(ctx, reg) {
  const { d, R } = ctx;
  const r = mainRect(reg);
  // Treppe hinauf in einen Keller (geheimer Ausgang zur Stadt): an der Wand gegenüber der Tür, sonst an einer anderen
  const k = farSide(ctx, reg);
  for (const kk of [k, (k + 1) % 4, (k + 3) % 4, (k + 2) % 4]) {
    const st = wallMid(ctx, reg, kk, 7 + 70);
    if (st && d.put(reg, 'stairs', st.x, st.y, st.rot, { margin: 2 })) break;
  }
  const t = d.near(reg, 'tableSquare', r.x + r.w / 2, r.y + r.h / 2, R.int(4) * 90, { margin: 6 }, 70);
  if (t) for (let i = 0; i < 3; i++) d.near(reg, 'stool', t.x + Math.cos(i * 2.1) * 72, t.y + Math.sin(i * 2.1) * 72, 0, { margin: 4 }, 20);
  d.alongWalls(reg, 'bedroll', 3);
  d.alongWalls(reg, 'weaponRack', 1);
  cornerFill(ctx, reg, ['chest', 'crateStack', 'barrel', 'chest'], 3);
  for (let i = 0; i < 2; i++) d.scatter(reg, 'lantern', 1, { margin: 10 });
}

/** Pumpenraum: Werkbank, Hebel, Fässer, eine Laterne. */
function pump(ctx, reg) {
  const { d } = ctx;
  d.alongWalls(reg, 'workbench', 1);
  d.alongWalls(reg, 'lever', 2);
  cornerFill(ctx, reg, ['barrel', 'crate', 'ropeCoil'], 2);
  d.scatter(reg, 'lantern', 1, { margin: 10 });
}

/** Alter Gang: trocken und verschlammt, Wurzeln und Schutt, manchmal ein Einbruch. */
function oldDress(ctx, reg) {
  const { d, R, p } = ctx;
  for (let i = 0; i < Math.round(reg.cells.length / 14); i++) d.scatter(reg, 'silt', 1, { rug: true, v: R.int(100), s: R.rnd(0.45, 0.7) });
  if (R.R() < 0.4 + p.ruin * 0.15) strew(ctx, reg, 'rubble', 1 + R.int(2));
  if (R.R() < 0.4) strew(ctx, reg, 'web', 1);
  if (R.R() < 0.3) strew(ctx, reg, 'puddle', 1);
}

/** Ufer am Auslass: Geröll auf dem Sims, das Boot der Schmuggler am Fluss. */
function bankDress(ctx) {
  const { d, R, p, F, bank: bk } = ctx;
  if (!bk) return;
  const L = F.out % 2 ? F.cols : F.rows;
  const Q = F.out % 2 ? F.rows : F.cols;
  for (let i = 0; i < 3; i++) {
    const yy = R.rnd(1, Q - 1);
    if (Math.abs(yy - (bk.chanY + bk.c / 2)) < bk.c / 2 + 1.5) continue;
    const [x, y] = F.pt(bk.end + R.rnd(0.5, 1.6), yy);
    d.put(null, R.R() < 0.5 ? 'rubble' : 'rock', x * C, y * C, R.int(360), { s: R.rnd(0.5, 0.8) });
  }
  if (p.inhabitants === 'thieves' || ctx.sp.has('outfall') || R.R() < 0.35) {
    for (let k = 0; k < 8; k++) {
      const yy = bk.chanY + bk.c / 2 + (R.R() < 0.5 ? -1 : 1) * R.rnd(2.2, 5);
      if (yy < 1.5 || yy > Q - 1.5) continue;
      const [x, y] = F.pt(L - 1, yy);
      if (d.put(null, 'boat', x * C, y * C, F.out % 2 ? R.rnd(-8, 8) : 90 + R.rnd(-8, 8), {})) break;
    }
  }
}

/** Bewohner: Ratten, Untote, eine Bestie, ein Kult, Goblins oder Diebe hinterlassen ihre Spuren. */
function inhabit(ctx) {
  const { R, p, plan, d } = ctx;
  const inh = p.inhabitants;
  const tunnels = plan.regs.filter((r) => r.sewer && r.kind !== 'pass');
  for (const reg of tunnels) {
    if (inh === 'vermin') {
      if (R.R() < 0.35) strew(ctx, reg, 'bones', 1);
      if (R.R() < 0.3) strew(ctx, reg, 'web', 1);
    } else if (inh === 'undead') {
      if (R.R() < 0.35) strew(ctx, reg, 'bones', 1 + R.int(2));
      if (R.R() < 0.12) strew(ctx, reg, 'skulls', 1);
    } else if (inh === 'beast' || inh === 'none') {
      if (R.R() < 0.2) strew(ctx, reg, 'bones', 1);
    } else if (inh === 'cult') {
      if (R.R() < 0.2) strew(ctx, reg, 'glyph', 1);
    } else if (inh === 'thieves') {
      if (R.R() < 0.15) strew(ctx, reg, 'sack', 1);
    }
  }
  const junctions = shuffle(R, plan.regs.filter((r) => r.purpose === 'junction'));
  if (inh === 'tribe' && junctions[0]) {
    // Lager auf dem Ringweg einer Kreuzungskammer: Schlafplätze, Kochfeuer, Vorräte
    const reg = junctions[0];
    d.alongWalls(reg, 'bedroll', 4);
    cornerFill(ctx, reg, ['cookfire', 'sack', 'crate'], 3);
  } else if (inh === 'cult') {
    const reg = junctions[0];
    if (reg) {
      d.alongWalls(reg, 'candles', 3, { rug: true, depth: 48, gap: 4 });
      strew(ctx, reg, 'glyph', 1);
    }
  } else if (inh === 'thieves') {
    // Wachposten mit Laterne an einer Kreuzung
    for (const reg of junctions.slice(0, 1)) cornerFill(ctx, reg, ['stool', 'lantern', 'crate'], 3);
  } else if (inh === 'beast' && !plan.regs.some((r) => r.purpose === 'settle') && junctions[0]) {
    const reg = junctions[0];
    cornerFill(ctx, reg, ['bonePile', 'skulls'], 2);
  }
}

/** Verfall: Schlamm in langsamen Rinnen, Schutt, Risse, ein eingestürztes Gewölbe, Hochwasser auf den Gehwegen. */
function decay(ctx, busyAt) {
  const { d, R, p, plan, scene } = ctx;
  const ruin = p.ruin + (ctx.sp.has('collapsed') ? 1 : 0);
  // Schlammbänke in der Rinne und am Rand
  for (const st of ctx.strips) {
    const lvl = level(p, st.cls);
    if (lvl >= 3) continue;
    const a = stripAxis(st);
    const len = a2len(st);
    const n = Math.round((len / 9) * (lvl <= 1 ? 1.2 : 0.5) * (0.6 + ruin * 0.3) + R.R() * 0.5);
    for (let i = 0; i < n; i++) {
      const [x, y] = a.at(a.up + a.sgnDown * R.rnd(1, Math.max(1.1, len - 1)));
      if (busyAt(x, y, 0.8)) continue;
      d.put(null, 'silt', x * C, y * C, flowRot(st.k) + R.rnd(-12, 12), { v: R.int(100), rug: true, force: true, s: clamp(st.c * 0.4 + 0.25, 0.5, 1.1) });
    }
  }
  for (const reg of plan.regs.filter((r) => r.sewer && r.kind !== 'pass')) {
    if (R.R() < 0.1 * ruin) strew(ctx, reg, 'rubble', 1 + R.int(ruin));
    if (R.R() < 0.08 * ruin) strew(ctx, reg, 'crack', 1);
  }
  // eingestürztes Gewölbe: in einem Straßenkanal oder alten Gang, ohne den das Netz zusammenhängt; Tageslicht fällt
  // durch das Loch, wenn darüber eine Straße liegt
  const n = ctx.sp.has('collapsed') ? 1 + (ruin >= 3 ? 1 : 0) : ruin >= 2 && R.R() < 0.6 ? 1 : 0;
  let done = 0;
  for (const reg of shuffle(R, plan.regs.filter((r) => (r.sewer === 'street' || r.sewer === 'old') && r.cells.length >= 8))) {
    if (done >= n) break;
    const keep = plan.links;
    plan.links = keep.filter((l) => l.a !== reg.id && l.b !== reg.id);
    const h = plan.hops(plan.regs[0].id);
    const okConn = plan.regs.every((r) => r === reg || h[r.id] < Infinity);
    plan.links = keep;
    if (!okConn) continue;
    // Mitte eines 2 × 2-Blocks des Gangs nahe seiner Mitte (auch in geknickten Gängen); quer zum Gang
    const own = (x, y) => plan.at(x, y) === reg.id;
    const cells = reg.cells.filter(([x, y]) => own(x + 1, y) && own(x, y + 1) && own(x + 1, y + 1));
    if (!cells.length) continue;
    const [cx, cy] = cells[Math.floor(cells.length / 2)];
    const long = own(cx + 2, cy) || own(cx - 1, cy);
    const x = (cx + 1) * C;
    const y = (cy + 1) * C;
    if (d.put(reg, 'rubbleHeap', x, y, long ? 90 : 0, { force: true })) {
      strew(ctx, reg, 'rubble', 2);
      if (R.R() < 0.6) d.put(null, 'lightShaft', x, y, 0, { rug: true, force: true, s: 0.8 });
      reg.blocked = true;
      done++;
    }
  }
  if (ctx.sp.has('collapsed') && !done) {
    // kein Straßenkanal entbehrlich (lineares Netz): das Gewölbe ist am Ende einer Sackgasse eingestürzt, sonst kurz vor
    // dem Kartenrand in einem Sammler – der Schutt sperrt dort nur das äußere Stück
    const f = ctx.feats.find((q) => q.t === 'deadEnd');
    let at = null;
    if (f) {
      const [dx, dy] = DIRS[f.k];
      at = { reg: plan.regs[f.reg], x: (f.x - dx * 2) * C, y: (f.y - dy * 2) * C, long: f.k % 2 === 1 };
    } else {
      for (const reg of plan.regs.filter((r) => r.sewer === 'coll' || r.sewer === 'street' || r.sewer === 'main')) {
        const own = (x, y) => plan.at(x, y) === reg.id;
        for (const [cx, cy] of reg.cells) {
          if (!own(cx + 1, cy) || !own(cx, cy + 1) || !own(cx + 1, cy + 1)) continue;
          const edge = Math.min(cx, cy, plan.cols - cx - 2, plan.rows - cy - 2);
          if (edge < 2) continue;
          if (!at || edge < at.edge) at = { reg, x: (cx + 1) * C, y: (cy + 1) * C, long: own(cx + 2, cy) || own(cx - 1, cy), edge };
        }
        if (at) break;
      }
    }
    if (at && d.put(at.reg, 'rubbleHeap', at.x, at.y, at.long ? 90 : 0, { force: true })) {
      for (const sg of [-1, 1]) d.put(null, 'rubble', at.x + (at.long ? 0 : sg * 70), at.y + (at.long ? sg * 70 : 0), R.int(360), { force: true, s: 0.7 });
      if (R.R() < 0.6) d.put(null, 'lightShaft', at.x, at.y, 0, { rug: true, force: true, s: 0.8 });
    }
  }
  // Hochwasser (Sturm): Abwasser tritt über die Bordkante und steht in Lachen auf den Gehwegen der tiefsten Kammern
  // und des letzten Sammlerstücks
  if (p.water === 'flooded' || ctx.sp.has('flooded_wing')) {
    const low = plan.regs.filter((r) => r.purpose === 'junction' || r.purpose === 'settle' || r.purpose === 'relief');
    const mains = plan.regs.filter((r) => r.sewer === 'main');
    for (const reg of [...low.slice(-2), mains[mains.length - 1]].filter(Boolean)) {
      for (const rr of reg.rects) {
        const horiz = rr.w >= rr.h;
        const L = horiz ? rr.w : rr.h;
        const B = horiz ? rr.h : rr.w;
        if (B < 3 || L < 3) continue;
        for (const side of [0, 1]) {
          for (let u = R.rnd(0, 2); u < L - 3; u += 4 + R.rnd(0, 3)) {
            if (R.R() < 0.25) continue;
            const len = Math.min(Math.round(L - u), 3 + R.int(4));
            const c = u + len / 2;
            const off = side ? B - 1.5 : 1.5;
            const x = horiz ? rr.x + c : rr.x + off;
            const y = horiz ? rr.y + off : rr.y + c;
            scene.objects.push({ id: ctx.o.uid(), t: 'sewerFlood', x: Math.round(x * C), y: Math.round(y * C), rot: horiz ? 0 : 90, s: 1, v: vPool(len, 3, false) });
            u += len;
          }
        }
      }
    }
  }
}

/** Für Tests und Fehlersuche: die beiden Abschnitte eines Versuchs. */
export const _test = { layoutSewer, finishSewer };
