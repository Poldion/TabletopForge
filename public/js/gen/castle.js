// Kartenbauer, Generator „castle“: Burghof als Kampfkarte mit Stockwerken (Recherche zu Harlech, Beaumaris, Conwy,
// Bodiam, Tonbridge, Rochester, Dover, Marksburg, Smailholm; Regeln in der Kopfnotiz von castle-parts.js und hier):
// - Ringmauer als massive Mauer (klein 1½, mittel und groß 2½ Felder), Türme an jeder Ecke und auf langen Seiten,
//   die um gut die Hälfte vor die Mauer treten (Flankenschutz), mit Wendeltreppe, Tür zum Hof und Türen auf den
//   Wehrgang; der Wehrgang läuft im ersten Stock als Ring durch die Türme (abschließbare Türen), mit Zinnenbrüstung
//   außen, vom Hof aus über mindestens zwei Treppen erreichbar.
// - Tor nie in der Achse: kleiner Torturm oder Torhaus mit Tortürmen, Torweg mit Fallgittern, Mordlöchern, Toren,
//   Wachstuben mit Scharten; darüber die Windenstube mit Winden und Mordlöchern im Boden.
// - Gebäude lehnen an der Mauer (Rückwand = Ringmauer), Türen und Fenster zum Hof: Saalbau mit Küche, Anrichte und
//   Kemenate, Kapelle, Stall und Schmiede nahe dem Tor, Unterkunft, Vorräte; Brunnen frei im Hof; mindestens 40 % Hof
//   bleiben frei; vom Tor zum Saal kein gerader Weg.
// - Bergfried (Anlage „Bergfried im Burghof“, Spornburg): Eingang im ersten Stock über eine Freitreppe, unten Vorräte
//   ohne Außentür, darüber Saal, Kemenate, Dach mit Zinnen; zwei Wendeltreppen in gegenüberliegenden Ecken.
// - Unten: Keller unter dem Saal (Treppe in der Anrichte), Verlies unter einem Turm (über dessen Wendeltreppe) mit
//   Zellen und dem Angstloch aus der Wachstube, Fluchttunnel als Glanzstück.
// - Große Burg: zwei Höfe hintereinander (Vorburg mit Ställen und Werkstätten, Kernburg mit Saal und Bergfried) mit
//   einem zweiten Tor in der Quermauer; doppelter Mauerring: niedrigere äußere Mauer mit Ecktürmchen, äußeres Tor
//   seitlich versetzt.
// - Nicht jede Burg ist ein Rechteck (castle-shape.js): eine Flanke springt vor – Turm an der Spitze mit zwei schrägen
//   Mauern oder eine gebogene Mauer –, am Hang und auf dem Sporn auch beide; schräge Schuppen lehnen dort an der Mauer.
//   Türme verschieden groß, Mauertürme kleiner und nicht in der Mitte, hier und da ein eckiger zwischen runden.
//   Der äußere Ring der doppelten Burg umschließt nur die Angriffsseite und läuft schräg an die Kernburg heran, im
//   Zwinger Garten, Schießstand, Hütte und Hühner.
// - Gelände: Wassergraben mit Zugbrücke (Ebene), Plateau mit Trockengraben und Brücke (Hügel, Sporn), Wasser auf
//   einer Seite mit Anleger (am Wasser). Zustände: besetzt, belagert (Sturmleitern, Barrikaden, Feuer), verlassen
//   (Spinnweben, Unrat, Bewuchs), Ruine (eingestürzte Türme und Dächer, Breschen, Schutt).
// Höhen stehen in den Beschriftungen; gleicher Startwert ergibt dieselbe Karte.
import { newScene, rng } from '../mb-geom.js';
import { C, HC, kit, newFloor, shuffle, rotateScene } from './castle-core.js';
import { buildTower, buildCurtain, walkStair, gateTower, gatehouse } from './castle-parts.js';
import { placeRanges, buildKeep, dressYard, terrain, stateDress, setPieces, below, stairSpot, markStair } from './castle-dress.js';
import { bulge, bulgeLife, outerRing, zwingerLife } from './castle-shape.js';

const PLANS = ['enclosure', 'keep', 'spur', 'concentric'];
const SETS = ['breach', 'feast', 'prison_break', 'stable_fire', 'siege_engine', 'water_gate', 'escape_tunnel', 'portcullis_trap'];

/** Szene erzeugen (Vertrag siehe docs/mapbuilder-generators.md). */
export function generate(params = {}, o = {}) {
  const p = {
    size: ['S', 'M', 'L'].includes(params.size) ? params.size : 'M',
    plan: PLANS.includes(params.plan) ? params.plan : 'enclosure',
    site: ['plain', 'hill', 'water'].includes(params.site) ? params.site : 'plain',
    state: ['garrisoned', 'besieged', 'abandoned', 'ruined'].includes(params.state) ? params.state : 'garrisoned',
    wealth: Number.isFinite(Number(params.wealth)) ? Math.max(0, Math.min(1, Number(params.wealth))) : 0.5,
    time: ['day', 'evening', 'night'].includes(params.time) ? params.time : 'day',
    set_pieces: (Array.isArray(params.set_pieces) ? params.set_pieces : []).filter((s) => SETS.includes(s)).slice(0, 3),
  };
  const seed = (Number(o.seed) || 1) >>> 0;
  let n = 0;
  const uid = o.uid || (() => `c${(n++).toString(36)}`);
  const oo = { ...o, uid, size: o.size || (() => [60, 60]), known: o.known || (() => true) };
  const P = rng((seed * 2654435761 + 7919) >>> 0);
  const sets = new Set(p.set_pieces);
  if (p.site === 'water' && P.R() < 0.6) sets.add('water_gate');
  const S = p.size;
  const concentric = p.plan === 'concentric';
  const twoWards = S === 'L' && !concentric;
  const keepPlan = p.plan === 'keep' || p.plan === 'spur';

  // --- Maße (Felder) ---------------------------------------------------------------------------------------------------
  const Tc = (S === 'S' ? 1.5 : 2.5) * C;
  const tr = (S === 'S' ? 2 : 2.5) * C; // Innenhalbmesser der Türme
  const tT = (S === 'L' ? 1.5 : 1) * C; // Mauer der Türme
  const tc = (S === 'S' ? 1 : 1.5) * C; // Turmmitte so weit vor der Innenseite der Mauer
  const span = (a, b) => a + P.int(b - a + 1);
  let wW;
  let wH;
  if (concentric) [wW, wH] = S === 'L' ? [span(22, 24), span(18, 19)] : S === 'M' ? [span(19, 21), span(15, 17)] : [span(14, 16), span(12, 13)];
  else if (twoWards) [wW, wH] = [span(22, 25), span(16, 18)]; // je Hof
  else if (p.plan === 'spur') [wW, wH] = S === 'S' ? [span(14, 16), span(17, 19)] : [span(20, 23), span(26, 30)];
  else if (keepPlan) [wW, wH] = S === 'S' ? [span(17, 19), span(14, 16)] : [span(24, 28), span(20, 23)];
  else [wW, wH] = S === 'S' ? [span(17, 19), span(13, 15)] : [span(24, 28), span(19, 23)];
  const Z = concentric ? 7 : 0; // Zwinger (Felder) zwischen innerer und äußerer Mauer
  const pad = concentric ? Math.round(Tc / C + Z + 1.5 + 1 + 3 + 1.5) + 1 : S === 'S' ? 11 : 13;
  const cross = twoWards ? Math.round(Tc / C) + 1 : 0; // Quermauer zwischen den Höfen (Felder)
  const totalH = twoWards ? 2 * wH + cross : wH;
  const cols = wW + 2 * pad;
  let rows = totalH + 2 * pad + 3;
  if (cols * rows > 3600) rows = Math.floor(3600 / cols);
  const W = cols * C;
  const H = rows * C;
  const x0 = pad * C;
  const y0 = (pad - 1) * C;
  const ward = { x0, y0, x1: x0 + wW * C, y1: y0 + totalH * C };

  // --- Stockwerke ----------------------------------------------------------------------------------------------------
  const floors = new Map();
  const G = {
    p, P, sets, ward, W, H, Tc, tr, tT, tc, S, concentric, twoWards, keepPlan,
    ruined: p.state === 'ruined',
    locks: p.state === 'garrisoned' || p.state === 'besieged',
    lit: p.state === 'garrisoned' || p.state === 'besieged',
    trap: sets.has('portcullis_trap'),
    towers: [],
    curtains: [],
    stairs: [],
    yardOcc: null,
    fl: (lv) => {
      if (!floors.has(lv)) floors.set(lv, newFloor(lv));
      return floors.get(lv);
    },
  };
  G.K = kit(oo, P, () => [W, H], o.lang);
  const { K } = G;

  // --- Türme, Tor, Ringmauer -------------------------------------------------------------------------------------------
  const roundTowers = p.plan === 'spur' ? P.R() < 0.35 : S === 'S' ? P.R() < 0.5 : P.R() < 0.8;
  /**
   * Turm an Stelle (cx, cy) mit Hofrichtung gorge, Feindrichtung out und Wehrgängen walks. Nicht alle gleich: Ecktürme
   * etwas größer oder kleiner, Mauertürme kleiner, hier und da ein eckiger zwischen runden (und umgekehrt).
   */
  const tower = (cx, cy, kind, gorge, out, walks) => {
    const r = kind === 'mid' ? Math.max(2 * C, tr - HC) : Math.max(2 * C, tr + P.pick([-HC, 0, 0, HC]));
    const round = kind === 'mid' ? P.R() < (roundTowers ? 0.7 : 0.3) : P.R() < (roundTowers ? 0.88 : 0.12);
    const t = { cx, cy, r, T: tT, round, kind, gorge, out, walks };
    if (S !== 'S') {
      // Wendeltreppe zur Feldseite hin, auf dem Raster: Ecktürme diagonal, Mauertürme gerade nach außen
      const ox = Math.round(Math.cos((out * Math.PI) / 180));
      const oy = Math.round(Math.sin((out * Math.PI) / 180));
      t.spiralAt = kind === 'corner' ? [cx + ox * HC, cy + oy * HC] : [cx + (ox ? ox * HC : 0), cy + (oy ? oy * HC : 0)];
    } else {
      const ox = Math.sign(Math.cos((out * Math.PI) / 180));
      const oy = Math.sign(Math.sin((out * Math.PI) / 180));
      t.ladderAt = [cx + (ox || 1) * HC, cy + (oy || -1) * HC];
    }
    G.towers.push(t);
    return t;
  };
  /** Ring aus Mauern und Türmen um einen Hof; gx: Lage des Tors (Südseite) oder null; south: Südseite bauen. */
  const ring = (w, opt = {}) => {
    const { x0: X0, y0: Y0, x1: X1, y1: Y1 } = w;
    const ts = [];
    const nw = tower(X0 - tc, Y0 - tc, 'corner', 45, 225, [0, 90]);
    const ne = tower(X1 + tc, Y0 - tc, 'corner', 135, 315, [180, 90]);
    const se = opt.south === false ? null : tower(X1 + tc, Y1 + tc, 'corner', 225, 45, [180, 270]);
    const sw = opt.south === false ? null : tower(X0 - tc, Y1 + tc, 'corner', 315, 135, [0, 270]);
    ts.push(nw, ne, se, sw);
    // Mauertürme auf langen Seiten (mittlere und große Burgen) – nicht an der Seite, an der der Saalbau lehnt
    const hs = opt.hall ? G.hallSide : null;
    // Mauertürme nicht in der Mitte, nicht auf jeder Seite (die vorspringende Seite hat ihren eigenen)
    const at = (a, b) => Math.round((a + (b - a) * P.rnd(0.32, 0.68)) / C) * C;
    const midN = S !== 'S' && X1 - X0 >= 22 * C && !opt.noNorthMid && hs !== 'n' && !(keepPlan && opt.hall) && P.R() < 0.85 ? tower(at(X0, X1), Y0 - tc, 'mid', 90, 270, [0, 180]) : null;
    const sideLen = Y1 - Y0;
    const midW = S !== 'S' && sideLen >= 20 * C && hs !== 'w' && !opt.bulge?.('w') && P.R() < 0.85 ? tower(X0 - tc, at(Y0, Y1), 'mid', 0, 180, [90, 270]) : null;
    const midE = S !== 'S' && sideLen >= 20 * C && hs !== 'e' && !opt.bulge?.('e') && P.R() < 0.85 ? tower(X1 + tc, at(Y0, Y1), 'mid', 180, 0, [90, 270]) : null;
    return { nw, ne, se, sw, midN, midW, midE };
  };
  // Lage entlang der Mauer, an der ein Turm das Mauerstück aufnimmt (Mitte seiner Mauer)
  const trim = (t, side, toward) => {
    const w = G.ward;
    const mid = side === 'n' ? w.y0 - Tc / 2 : side === 's' ? w.y1 + Tc / 2 : side === 'w' ? w.x0 - Tc / 2 : w.x1 + Tc / 2;
    const rm = t.r + t.T / 2;
    const hor = side === 'n' || side === 's';
    const c0 = hor ? t.cx : t.cy;
    const e = Math.abs(mid - (hor ? t.cy : t.cx));
    const d = t.round ? Math.sqrt(Math.max(0, rm * rm - e * e)) : rm;
    return c0 + toward * d;
  };
  /** Mauerstücke zwischen Knoten einer Seite ([pos, node] – Turm oder Tor mit lo/hi). */
  const side = (sd, nodes, w = ward, opt = {}) => {
    const hor = sd === 'n' || sd === 's';
    const list = nodes.filter(Boolean).map((q) => (q.cx !== undefined ? { at: hor ? q.cx : q.cy, t: q } : q)).sort((a, b) => a.at - b.at);
    for (let i = 0; i < list.length - 1; i++) {
      const A = list[i];
      const B = list[i + 1];
      const a = A.t ? trimFor(A.t, sd, 1, w) : A.hi;
      const b = B.t ? trimFor(B.t, sd, -1, w) : B.lo;
      if (b - a < C) continue;
      const seg = buildCurtain(G, sd, a, b, { ward: w, ...opt });
      seg.ends = [A.t || A.node || 'gate', B.t || B.node || 'gate'];
      G.curtains.push(seg);
    }
  };
  const trimFor = (t, sd, toward, w) => {
    const saved = G.ward;
    G.ward = w;
    const v = trim(t, sd, toward);
    G.ward = saved;
    return v;
  };
  void trim;

  // Seite des Saalbaus (dort kein Mauerturm): gegenüber dem Tor, beim Bergfried an einer Flanke
  G.hallSide = keepPlan ? P.pick(['w', 'e']) : P.R() < 0.7 ? 'n' : P.pick(['w', 'e']);
  // Eine Flanke springt vor (Turm an der Spitze oder gebogene Mauer) – nicht beim doppelten Mauerring
  const bulgeSide = !concentric && P.R() < 0.8 ? P.pick(['w', 'e'].filter((q) => q !== G.hallSide)) : null;
  // am Hang und auf dem Sporn folgt die Mauer auch auf der anderen Flanke der Geländekante
  const bulge2 = bulgeSide && G.hallSide === 'n' && (p.site === 'hill' || p.plan === 'spur') && P.R() < 0.6 ? (bulgeSide === 'w' ? 'e' : 'w') : null;
  const bulgeAt = (sd) => sd === bulgeSide || sd === bulge2;
  // Tor: nie in der Achse, Abstand zu den Ecktürmen
  const wardOf = twoWards ? { x0, y0: ward.y1 - wH * C, x1: ward.x1, y1: ward.y1 } : ward;
  const gMin = x0 + (S === 'S' ? 4 : 8) * C;
  const gMax = ward.x1 - (S === 'S' ? 7 : 8) * C;
  const centre = (x0 + ward.x1) / 2;
  let gx = Math.round((centre + (P.R() < 0.5 ? -1 : 1) * P.rnd(2.5, 4.5) * C) / C) * C;
  gx = Math.max(gMin, Math.min(gMax, gx));
  G.gx = gx;

  if (twoWards) {
    // Kernburg im Norden, Vorburg mit dem Haupttor im Süden, Quermauer mit eigenem Torhaus dazwischen
    const inner = { x0, y0, x1: ward.x1, y1: y0 + wH * C };
    const outer = { x0, y0: inner.y1 + cross * C, x1: ward.x1, y1: ward.y1 };
    G.inner = inner;
    G.outer = outer;
    G.ward = outer;
    const T1 = ring(outer, { noNorthMid: true, bulge: bulgeAt }); // in der Quermauer steht der Torturm
    const gate = gatehouse(G, gx, { levels: 2 });
    G.gate = gate;
    side('s', [T1.sw, { at: gx, lo: gate.trimL, hi: gate.trimR, node: gate }, T1.se], outer);
    if (bulgeAt('w')) bulge(G, 'w', T1.nw, T1.sw, tower, 'outer');
    else side('w', [T1.nw, T1.midW, T1.sw], outer);
    if (bulgeAt('e')) bulge(G, 'e', T1.ne, T1.se, tower, 'outer');
    else side('e', [T1.ne, T1.midE, T1.se], outer);
    // Quermauer = Nordseite der Vorburg; ihr Tor (Torturm) versetzt zum Haupttor
    const gx2 = Math.max(x0 + 5 * C, Math.min(ward.x1 - 7 * C, gx + (gx < centre ? 1 : -1) * 6 * C));
    // der Torturm steht in der Quermauer (Innenseite zur Kernburg, die Mauer liegt südlich davon)
    const g2 = gateTower(G, gx2, { y1: outer.y0 - Tc, Tc });
    G.gate2 = g2;
    side('n', [T1.nw, T1.midN, { at: gx2, lo: g2.trimL, hi: g2.trimR, node: g2 }, T1.ne], outer);
    G.ward = inner;
    const T2 = ring(inner, { south: false, hall: true });
    // die Ecktürme der Quermauer nehmen auch die Wehrgänge der Kernburg auf (von Norden)
    T1.nw.walks.push(270);
    T1.ne.walks.push(270);
    side('n', [T2.nw, T2.midN, T2.ne], inner);
    side('w', [T2.nw, T2.midW, T1.nw], inner);
    side('e', [T2.ne, T2.midE, T1.ne], inner);
    G.ward = ward;
  } else {
    const T1 = ring(ward, { hall: true, bulge: bulgeAt });
    G.T1 = T1;
    // an diese Ecktürme läuft der äußere Ring schräg heran: rund
    if (concentric) T1.nw.round = T1.ne.round = true;
    const gate = S === 'S' ? gateTower(G, gx) : gatehouse(G, gx, { levels: keepPlan || concentric ? 2 : 3 });
    G.gate = gate;
    side('s', [T1.sw, { at: gx, lo: gate.trimL, hi: gate.trimR, node: gate }, T1.se]);
    side('n', [T1.nw, T1.midN, T1.ne]);
    if (bulgeAt('w')) bulge(G, 'w', T1.nw, T1.sw, tower);
    else side('w', [T1.nw, T1.midW, T1.sw]);
    if (bulgeAt('e')) bulge(G, 'e', T1.ne, T1.se, tower);
    else side('e', [T1.ne, T1.midE, T1.se]);
  }
  void wardOf;

  // Zustand Ruine: ein Eckturm eingestürzt, in großen Burgen auch der gegenüberliegende; die übrigen ohne Dach
  if (G.ruined) {
    const corners = G.towers.filter((t) => t.kind === 'corner');
    const first = corners[P.int(corners.length)];
    first.collapsed = true;
    if (S !== 'S' && P.R() < 0.6) {
      const opp = corners.filter((t) => t !== first && Math.abs(t.cx - first.cx) > C && Math.abs(t.cy - first.cy) > C).sort((a, b) => Math.hypot(b.cx - first.cx, b.cy - first.cy) - Math.hypot(a.cx - first.cx, a.cy - first.cy))[0];
      if (opp) opp.collapsed = true;
    }
    for (const t of G.towers) t.ruin = true;
  }
  if (S === 'S') {
    const pt = shuffle(P, G.towers.filter((t) => t.kind === 'corner' && !t.collapsed && t.cy < G.ward.y0)).find(Boolean);
    if (pt) {
      const ox = Math.sign(Math.cos((pt.out * Math.PI) / 180));
      const oy = Math.sign(Math.sin((pt.out * Math.PI) / 180));
      pt.spiralAt = [pt.cx + ox * HC, pt.cy + oy * HC];
      delete pt.ladderAt;
    }
  }
  for (const t of G.towers) buildTower(G, t);
  // Gefängnisturm: der Turm über dem Verlies (nicht am Tor)
  G.prisonTower = shuffle(P, G.towers.filter((t) => t.kind === 'corner' && t.spiralAt && !t.collapsed)).find((t) => t.cy < (G.inner || ward).y1) || null;
  if (G.prisonTower) {
    G.prisonTower.prison = true;
    K.link(G.fl(-1), G.fl(0), 'spiral', G.prisonTower.spiralAt[0], G.prisonTower.spiralAt[1], 0, { v: 0 });
  }

  // Doppelter Mauerring: äußere Mauer (1½ Felder, kleine Türme) um die Angriffsseite, schräg an die Kernburg angeschlossen
  if (concentric) outerRing(G, Z, G.T1.nw, G.T1.ne);

  // --- Bergfried, Gebäude, Hof ----------------------------------------------------------------------------------------
  if (keepPlan) buildKeep(G);
  placeRanges(G, 'hall');
  // Treppen auf den Wehrgang vor den Gebäuden (die halten dann Abstand): mindestens zwei, auf verschiedenen Seiten,
  // lieber nicht an der Seite des Saalbaus
  const stairSides = shuffle(P, G.curtains.filter((c) => c.walk && c.side !== 's' && c.hi - c.lo >= 7 * C)).sort((a, b) => (a.side === G.hallSide) - (b.side === G.hallSide));
  const len = S === 'S' ? 3 : 4;
  const stair = (c, L, force = false) => {
    const at = stairSpot(G, c, L, force);
    if (at == null) return false;
    const s = walkStair(G, c, at, L, P.R() < 0.5 ? 1 : -1);
    markStair(G, s);
    G.stairs.push({ c, at, s });
    return true;
  };
  let placed = 0;
  for (const c of stairSides) if (placed < (S === 'S' ? 2 : 3) && stair(c, len)) placed++;
  // Jeder Abschnitt des Wehrgangs (über stehende Türme und Torbauten verbunden) braucht mindestens eine Treppe
  const walks = G.curtains.filter((c) => c.walk);
  const root = new Map(walks.map((c) => [c, c]));
  const find = (c) => (root.get(c) === c ? c : find(root.get(c)));
  for (const a of walks) for (const b of walks) {
    if (a === b) continue;
    const shared = a.ends.filter((e) => b.ends.includes(e) && (e.cx === undefined ? true : !e.collapsed && !(G.ruined && e.ruin && !e.rooms?.[1])));
    if (shared.length) root.set(find(a), find(b));
  }
  for (const c of walks) {
    const comp = walks.filter((q) => find(q) === find(c));
    if (comp.some((q) => G.stairs.some((s) => s.c === q))) continue;
    const order = [...comp].sort((p1, p2) => p2.hi - p2.lo - (p1.hi - p1.lo));
    if (!order.some((q) => stair(q, len) || stair(q, 3))) order.some((q) => stair(q, 3, true));
  }
  // mindestens zwei Wege hinauf (ein zweiter Treppenlauf, notfalls an der Torseite)
  for (const c of shuffle(P, walks.filter((q) => !G.stairs.some((s) => s.c === q)))) {
    if (G.stairs.length >= 2) break;
    stair(c, 3);
  }
  for (const c of shuffle(P, walks)) {
    if (G.stairs.length >= 2) break;
    stair(c, 3, true);
  }
  placeRanges(G, 'rest');

  below(G);
  zwingerLife(G);
  dressYard(G);
  stateDress(G);
  setPieces(G);

  // Beschriftung: Wehrgang
  const walk = G.curtains.find((c) => c.walk);
  if (walk) {
    const hor = walk.side === 'n' || walk.side === 's';
    const m = (walk.lo + walk.hi) / 2;
    const ac = walk.inner + walk.outSign * (Tc / 2);
    K.label(G.fl(1), hor ? m : ac, hor ? ac : m, K.t('Wall-walk (30 ft above the yard)', 'Wehrgang (30 ft über dem Hof)'));
  }

  // --- Gelände und Szene --------------------------------------------------------------------------------------------
  const scene = newScene(cols, rows, p.site === 'hill' || p.plan === 'spur' ? P.pick(['meadow', 'shire']) : 'meadow');
  scene.seed = seed;
  terrain(G, scene);
  bulgeLife(G, scene);
  if (G.fields) scene.fields.push(...G.fields);
  if (G.dirt) scene.dirt.push(...G.dirt);
  if (p.time !== 'day') scene.time = p.time;
  // zum Schluss: was im Weg steht, fällt weg (vor Türen, auf Treppen, quer über Wänden, übereinander)
  K.tidy([...floors.values()]);
  const ups = [1, 2, 3, 4].map((lv) => floors.get(lv)).filter(Boolean);
  const lists = (fl, cave = false) => ({ rooms: fl.rooms, walls: fl.walls, openings: fl.openings, objects: fl.objects, labels: fl.labels, ...(cave ? { cave: fl.cave } : {}) });
  const g0 = G.fl(0);
  for (const k of ['rooms', 'walls', 'openings', 'objects', 'labels']) scene[k].push(...g0[k]);
  // Obergeschosse lückenlos von unten nach oben (ein leeres Stockwerk dazwischen gibt es nicht)
  if (ups.length) scene.uppers = ups.map((f) => lists(f));
  if (floors.get(-1)) scene.lowers = [lists(floors.get(-1), true)];
  const [W2, H2] = rotateScene(scene, P.int(4), W, H);
  scene.cols = Math.round(W2 / C);
  scene.rows = Math.round(H2 / C);
  return { scene, rooms: [] };
}
