// Kartenbauer, Höhlengenerator: Ausstattung. Glanzstücke (Felsbrücke über einer Spalte, Kristallgrotte, Pilzwald,
// Tropfsteinwald, Wasserfall, Einsturzloch mit Tageslicht, ausgebaute Halle), Bewohner (Tierlager, Goblinlager,
// Banditenversteck, Kultstätte), dann die Natur: Versturzblöcke am Kammerrand und unter Terrassenkanten,
// Tropfsteingruppen als Deckung (10–20 % der Kammer), Sinter an Wänden und Wasser, Pilze im Feuchten, Belohnungen in
// Sackgassen und Lichtquellen in großen Kammern. Gänge (Mittellinien) und Rampen bleiben frei.
import { Grid, paint } from './cave-util.js';
import { SQ } from './cave-layout.js';

const rad = (a) => (a * 180) / Math.PI;

/**
 * Ausstattung platzieren. Liefert { objects, rooms, openings, cave (zusätzliche Bodenstriche), grounds, ok }.
 */
export function dress(plan, rel, P, params, o) {
  const { W, H } = plan;
  const { F, D, CL, lvl } = rel;
  const g = F.g;
  const N = F.a.length;
  const known = (t) => (o.known ? o.known(t) : true);
  const objects = [];
  const occ = new Grid(W, H, g);
  const rugOcc = new Grid(W, H, g);
  const lanes = new Grid(W, H, g);
  const extra = { cave: [], rooms: [], openings: [], grounds: [], water: [] };
  const deep = rel.deep;
  const shallow = rel.shallow;
  // Gangmitten (von Kammermitte zu Kammermitte) und Rampen bleiben frei: so bleibt jeder Weg mindestens 1,5 Felder breit
  for (const e of plan.edges) if (e.pts) paint(lanes, [{ r: SQ * 0.72, pts: e.pts }]);
  if (plan.tube) paint(lanes, [{ r: SQ * 0.8, pts: plan.tube.pts }]);
  for (const b of plan.braids || []) paint(lanes, [{ r: SQ * 0.7, pts: b.pts }]);
  for (const r of rel.ramps) paint(lanes, [{ r: SQ * 0.75, pts: [r.a, r.b] }]);

  /** Zeichengröße eines Gegenstands bei s = 1 (Bäume sind in der Höhle Riesenpilze und kleiner). */
  const sizeOf = (t) => {
    if (t === 'tree') return [120, 120];
    if (t === 'bush' || t === 'rock') return [90, 90];
    const s = o.size ? o.size(t) : null;
    return s && s[0] > 0 ? s : [60, 60];
  };
  /**
   * Prüfen, ob ein Gegenstand an (x, y) mit Radius r passt. opt: rug (liegt flach, blockiert nicht), water (darf
   * ins tiefe Wasser) / wet (darf in den Bach), lane (darf auf Gangmitten), anyLevel, room (in der Halle).
   */
  const fits = (x, y, r, opt = {}) => {
    const p0 = F.idx(x, y);
    if (p0 < 0) return false;
    const inRoom = extra.rooms.some((rm) => x > rm.x + 20 && y > rm.y + 20 && x < rm.x + rm.w - 20 && y < rm.y + rm.h - 20);
    if (opt.room) return inRoom && !occ.a[p0];
    if (!F.a[p0] || inRoom) return false;
    const L = lvl[p0];
    for (let k = 0; k < 9; k++) {
      const a = (k / 8) * 6.283;
      const rr = k === 8 ? 0 : r * 0.85;
      const q = F.idx(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      if (q < 0 || !F.a[q]) return false;
      if (opt.water === 'only' ? !deep.a[q] && !shallow.a[q] : !opt.water && deep.a[q]) return false;
      if (!opt.wet && !opt.water && shallow.a[q]) return false;
      if (!opt.anyLevel && lvl[q] !== L) return false;
      if (rel.rampMask.a[q]) return false;
      if (opt.rug ? rugOcc.a[q] : occ.a[q]) return false;
      if (!opt.rug && !opt.lane && lanes.a[q]) return false;
    }
    return true;
  };
  const mark = (grid, x, y, r) => paint(grid, [{ r, pts: [[x, y]] }]);
  /** Gegenstand setzen, falls er passt. opt.s = Maßstab, opt.rot, opt.v, opt.fp = Anteil der Zeichengröße als Fuß. */
  const place = (t, x, y, opt = {}) => {
    if (!known(t)) return null;
    const s = opt.s ?? 1;
    const [w, h] = sizeOf(t);
    const r = (Math.max(w, h) * s * (opt.fp ?? 0.42));
    if (!opt.force && !fits(x, y, r, opt)) return null;
    const ob = { id: '', t, x: Math.round(x), y: Math.round(y), rot: ((Math.round(opt.rot ?? P.rnd(0, 360)) % 360) + 360) % 360, s: Math.round(s * 100) / 100, v: opt.v ?? P.int(1000) };
    if (opt.flip) ob.flip = true;
    objects.push(ob);
    if (opt.rug) mark(rugOcc, x, y, r * 0.9);
    else mark(occ, x, y, r * (opt.solid === false ? 0.5 : 0.95) + (opt.pad || 0));
    return ob;
  };
  /** Versuche, t um (x, y) im Umkreis rad zu setzen. */
  const near = (t, x, y, radius, opt = {}, tries = 14) => {
    for (let k = 0; k < tries; k++) {
      const a = P.rnd(0, 6.283);
      const d = radius * Math.sqrt(P.R());
      const ob = place(t, x + Math.cos(a) * d, y + Math.sin(a) * d, typeof opt === 'function' ? opt() : opt);
      if (ob) return ob;
    }
    return null;
  };
  /** Richtung zur nächsten Wand (Gefälle des Wandabstands) an einer Stelle. */
  const wallDir = (x, y) => {
    const e = g * 1.5;
    const at = (px, py) => {
      const p = F.idx(px, py);
      return p < 0 ? 0 : D[p];
    };
    const gx = at(x + e, y) - at(x - e, y);
    const gy = at(x, y + e) - at(x, y - e);
    return Math.atan2(-gy, -gx);
  };
  /** Zellen einer Kammer (optional nur mit Wandabstand dmin…dmax in Feldern). */
  const byChamber = new Map();
  for (let p = 0; p < N; p++) {
    if (CL[p] < 0 || !F.a[p] || deep.a[p] || shallow.a[p]) continue;
    if (!byChamber.has(CL[p])) byChamber.set(CL[p], []);
    byChamber.get(CL[p]).push(p);
  }
  const cellsOf = (cid, dmin = 0, dmax = 99, filter = null) => {
    const out = [];
    for (const p of byChamber.get(cid) || []) {
      const d = (D[p] * g) / SQ;
      if (d < dmin || d > dmax) continue;
      if (filter && !filter(p)) continue;
      out.push(p);
    }
    return out;
  };
  const pickCell = (list) => (list.length ? list[P.int(list.length)] : -1);
  const area = (c) => (Math.PI * c.a * c.b) / (SQ * SQ);
  /** t auf eine der Zellen setzen (mehrere Versuche); opt darf eine Funktion (x, y) → Optionen sein. */
  const placeIn = (t, cells, opt = {}, tries = 16) => {
    for (let k = 0; k < tries && cells.length; k++) {
      const p = cells[P.int(cells.length)];
      const x = F.cx(p) + P.rnd(-4, 4);
      const y = F.cy(p) + P.rnd(-4, 4);
      const ob = place(t, x, y, typeof opt === 'function' ? opt(x, y) : opt);
      if (ob) return ob;
    }
    return null;
  };
  /** Drehung so, dass die Bildoberseite zur nächsten Wand zeigt (Grad). */
  const toWall = (x, y) => rad(wallDir(x, y)) + 90;

  // --- Kammerrollen: Eingang, Weg dorthin, Lager (weit weg vom Eingang) ---------------------------------------------
  const chambers = plan.chambers.filter((c) => !c.node && !c.hall);
  const adj = new Map();
  for (const e of plan.edges) {
    if (e.b < 0) continue;
    (adj.get(e.a) || adj.set(e.a, []).get(e.a)).push(e.b);
    (adj.get(e.b) || adj.set(e.b, []).get(e.b)).push(e.a);
  }
  const entC = plan.entrances[0] ? plan.chambers[plan.entrances[0].chamber] : chambers[0];
  const hop = new Map([[entC?.id, 0]]);
  for (const q = [entC?.id]; q.length; ) {
    const v = q.shift();
    for (const w of adj.get(v) || []) if (!hop.has(w)) (hop.set(w, hop.get(v) + 1), q.push(w));
  }
  const deg = (c) => (adj.get(c.id) || []).length + plan.edges.filter((e) => e.a === c.id && e.b < 0).length;
  const used = new Set();
  const claim = (c, role) => {
    if (c) (used.add(c.id), (c.role = role));
    return c;
  };
  const pick = (score, minArea = 0, share = true) => {
    const rank = (list) => list.map((c) => [c, score(c) + P.R() * 0.5]).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    return rank(chambers.filter((c) => !used.has(c.id) && area(c) >= minArea && !c.grotto)) || rank(chambers.filter((c) => !used.has(c.id) && area(c) >= minArea * 0.5 && !c.grotto)) || (share ? rank(chambers.filter((c) => c.role !== 'hallGate' && area(c) >= minArea * 0.5 && !c.grotto)) : null);
  };
  const sp = params.set_pieces || [];
  const inh = params.inhabitants || 'none';
  const lights = [];
  const addLight = (ob) => ob && lights.push(ob);

  // --- Glanzstücke ------------------------------------------------------------------------------------------------
  // Ausgebaute Halle zuerst (braucht freien Fels neben einer Kammer)
  if (sp.includes('worked_hall')) workedHall();
  // --- Bewohner (vor den übrigen Glanzstücken: das Lager liegt tief in der Höhle) --------------------------------
  const far = (c) => (hop.get(c.id) ?? 0) + area(c) / 80;
  if (inh === 'beasts') {
    const lair = claim(pick((c) => far(c) + (deg(c) === 1 ? 1.5 : 0), 35), 'lair');
    if (lair) {
      const nest = placeIn('caveNest', cellsOf(lair.id, 1.2, 3), { s: P.rnd(0.9, 1.2), rug: true }, 30) || placeIn('skulls', cellsOf(lair.id, 0.8, 99), { s: 0.8 }, 30);
      if (nest) {
        const { x, y } = nest;
        for (let k = 0; k < 3; k++) near('bones', x, y, SQ * 2.5, () => ({ rug: true, s: P.rnd(0.8, 1) }));
        near('skulls', x, y, SQ * 2.5, () => ({ s: P.rnd(0.6, 0.85) }));
        for (let k = 0; k < 2; k++) near('boneScatter', x, y, SQ * 3, () => ({ rug: true, s: P.rnd(0.8, 1.1) }));
      }
    }
    // Fledermäuse: Guano unter dem Hangplatz in einer hohen Kammer
    const bats = claim(pick((c) => area(c) / 50, 40), 'bats');
    if (bats) {
      placeIn('guano', cellsOf(bats.id, 1.4, 99), { rug: true, s: P.rnd(0.9, 1.3) });
    }
    // Spinnweben in engen Sackgassen
    for (const c of chambers.filter((c) => deg(c) === 1 && !used.has(c.id)).slice(0, 2)) {
      placeIn('web', cellsOf(c.id, 0.4, 1), { rug: true, s: P.rnd(0.8, 1.1) });
    }
  } else if (inh === 'goblins') camp('goblins');
  else if (inh === 'bandits') camp('bandits');
  else if (inh === 'underfolk') camp('underfolk');
  else if (inh === 'cult') cult();

  if (sp.includes('waterfall') && rel.spring) {
    const s0 = rel.spring;
    const a = wallDir(s0.x, s0.y);
    place('caveFall', s0.x + Math.cos(a) * SQ * 0.3, s0.y + Math.sin(a) * SQ * 0.3, { rot: rad(a) - 90, force: true, rug: true });
    for (let k = 0; k < 3; k++) near('rock', s0.x - Math.cos(a) * SQ, s0.y - Math.sin(a) * SQ, SQ * 1.2, { s: P.rnd(0.35, 0.6), water: true, anyLevel: true });
    used.add(s0.c);
  }
  if (sp.includes('natural_bridge')) naturalBridge();
  /** Kammern für ein Glanzstück der Reihe nach (beste zuerst) füllen, bis genug Stücke stehen. */
  const fillBest = (score, minArea, role, fill, enough) => {
    const list = chambers.filter((c) => c.role !== 'hall' && !c.grotto && area(c) >= minArea * 0.5).map((c) => [c, score(c) - (used.has(c.id) ? 3 : 0) + P.R() * 0.5]).sort((p, q) => q[1] - p[1]);
    let n = 0;
    for (const [c] of list.slice(0, 3)) {
      if (!used.has(c.id)) claim(c, role);
      n += fill(c);
      if (n >= enough) break;
    }
  };
  if (sp.includes('crystal_grotto')) {
    fillBest((c) => (deg(c) <= 2 ? 2 : 0) + (hop.get(c.id) || 0) * 0.5 - Math.abs(area(c) - 70) / 60 - (c.tubeSeg ? 1 : 0), 30, 'crystal', (c) => {
      // Kristallgruppen dicht an den Wänden, einige frei im Raum; sie leuchten
      let n = 0;
      for (let k = 0, m = Math.round(area(c) / 9) + 4; k < m; k++) {
        const big = P.R() < 0.55;
        const ob = placeIn(big ? 'crystalCluster' : 'crystal', cellsOf(c.id, 0.5, 1.8), { s: big ? P.rnd(0.6, 1.1) : P.rnd(0.7, 1.2), v: P.int(4), fp: 0.34 }, 8);
        if (ob) n++;
        if (ob && (k < 3 || P.R() < 0.3)) addLight(ob);
      }
      for (let k = 0; k < 4; k++) {
        const ob = placeIn('crystalCluster', cellsOf(c.id, 1.6, 99), { s: P.rnd(0.45, 0.8), v: P.int(4), fp: 0.34 }, 8);
        if (ob) (n++, addLight(ob));
      }
      return n;
    }, 6);
  }
  if (sp.includes('fungus_forest')) {
    const wetScore = (c) => (rel.pools.some((q) => q.c === c.id) ? 2 : 0) + (rel.stream?.pts.some(([x, y]) => CL[F.idx(x, y)] === c.id) ? 1 : 0);
    fillBest((c) => area(c) / 40 + wetScore(c), 45, 'fungus', (c) => {
      // Riesenpilze (Bäume werden in der Höhle zu Pilzen), kleine Pilze dazwischen, Leuchtpilze am Boden
      let n = 0;
      for (let k = 0, m = Math.round(area(c) / 10) + 3; k < m; k++) if (placeIn('tree', cellsOf(c.id, 1, 99), { s: P.rnd(0.7, 1.35), fp: 0.36 }, 8)) n++;
      for (let k = 0, m = Math.round(area(c) / 8) + 3; k < m; k++) placeIn('bush', cellsOf(c.id, 0.5, 99), { s: P.rnd(0.5, 0.95), fp: 0.36 }, 6);
      for (let k = 0, m = 3 + P.int(4); k < m; k++) addLight(placeIn('glowFungus', cellsOf(c.id, 0.5, 99), { s: P.rnd(0.8, 1.3), rug: true, v: P.int(4) }, 6));
      return n;
    }, 4);
  }
  if (sp.includes('stalagmite_forest')) {
    fillBest((c) => area(c) / 35 + (c.great ? 3 : 0), 50, 'stalagmites', (c) => {
      // dicht an dicht Tropfsteine in Gruppen, dazwischen Säulen; die Gänge durch die Kammer bleiben frei
      // jedes Stück hält gut ein halbes Feld Abstand (pad): zwischen den Tropfsteinen bleibt immer ein Durchschlupf
      let n = 0;
      const pad = SQ * 0.6;
      for (let k = 0, m = 2 + Math.round(area(c) / 60); k < m; k++) placeIn('caveColumn', cellsOf(c.id, 1.6, 99), { s: P.rnd(0.85, 1.2), fp: 0.42, pad }, 10);
      for (let k = 0, m = Math.round(area(c) / 9) + 3; k < m; k++) if (placeIn('caveStalagmites', cellsOf(c.id, 0.9, 99), { s: P.rnd(0.75, 1.1), fp: 0.4, pad }, 6)) n++;
      for (let k = 0, m = Math.round(area(c) / 5); k < m; k++) if (placeIn('stalagmite', cellsOf(c.id, 0.6, 99), { s: P.rnd(0.45, 0.95), fp: 0.45, pad }, 4)) n++;
      for (let k = 0; k < 3; k++) placeIn('flowstone', cellsOf(c.id, 0.3, 0.9), (x, y) => ({ rot: toWall(x, y), rug: true, s: P.rnd(0.8, 1.2) }), 8);
      if (params.water !== 'dry') placeIn('rimstone', cellsOf(c.id, 1, 99), { rug: true, s: P.rnd(0.7, 1) }, 10);
      return n;
    }, 14);
  }
  if (sp.includes('sinkhole')) {
    const c = claim(pick((c) => area(c) / 40 + (c.collapse ? 3 : 0) + (plan.pattern === 'breakdown' ? 1 : 0), 40), 'sinkhole');
    if (c) {
      const sl = placeIn('sinkholeLight', cellsOf(c.id, 2.2, 99), { rug: true, rot: P.rnd(0, 360), s: P.rnd(0.85, 1.1), lane: true, fp: 0.3 }, 30) || placeIn('sinkholeLight', cellsOf(c.id, 1.2, 99), { rug: true, rot: P.rnd(0, 360), s: 0.8, lane: true, fp: 0.2 }, 30);
      if (sl) {
        const { x, y } = sl;
        addLight(sl);
        // Schuttkegel unter dem Loch: Blöcke, Laub, Äste, Farne und Moos im Licht
        near('rubble', x, y, SQ * 0.8, () => ({ s: P.rnd(0.8, 1.1) }));
        for (let k = 0; k < 3; k++) near('rock', x, y, SQ * 1.6, () => ({ s: P.rnd(0.4, 0.8) }));
        near('fallenLog', x, y, SQ * 1.5, () => ({ s: P.rnd(0.6, 0.8) }));
        near('leafPile', x, y, SQ * 1.4, { rug: true, s: 0.9 });
        for (let k = 0; k < 2; k++) near('mossPatch', x, y, SQ * 1.8, { rug: true, s: P.rnd(0.8, 1.2) });
        for (let k = 0; k < 4; k++) near('fern', x, y, SQ * 2, () => ({ s: P.rnd(0.5, 0.8), solid: false }));
        near('deadwood', x, y, SQ * 2, () => ({ s: P.rnd(0.6, 0.9) }));
        c.sink = { x, y };
      }
    }
  }

  // --- Natur: Versturz am Rand, Tropfsteingruppen als Deckung, Sinter, Kies ------------------------------------------
  const dry = params.water === 'dry';
  const lava = plan.pattern === 'lava_tube';
  const brk = plan.pattern === 'breakdown';
  /** Bodenzellen im Umkreis rad um (x, y) mit Wandabstand dmin…dmax (Felder); nur Gänge, wenn passage. */
  const cellsNear = (x, y, radius, dmin, dmax, passage = false) => {
    const out = [];
    const i0 = Math.max(0, Math.floor((x - radius) / g));
    const i1 = Math.min(F.nx - 1, Math.floor((x + radius) / g));
    const j0 = Math.max(0, Math.floor((y - radius) / g));
    const j1 = Math.min(F.ny - 1, Math.floor((y + radius) / g));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const p = j * F.nx + i;
        if (!F.a[p] || deep.a[p] || shallow.a[p] || (passage && CL[p] >= 0)) continue;
        const d = (D[p] * g) / SQ;
        if (d >= dmin && d <= dmax && Math.hypot(F.cx(p) - x, F.cy(p) - y) <= radius) out.push(p);
      }
    }
    return out;
  };
  const rubbleKind = () => {
    const q = P.R();
    if (brk) return q < 0.42 ? 'breakdownSlabs' : q < 0.72 ? 'rubble' : q < 0.9 ? 'boulders' : 'rock';
    if (lava) return q < 0.5 ? 'rubble' : q < 0.8 ? 'rock' : 'boulders';
    return q < 0.4 ? 'rubble' : q < 0.62 ? 'rock' : q < 0.82 ? 'boulders' : 'breakdownSlabs';
  };
  const rubbleOpt = (t) => ({ s: t === 'rock' ? P.rnd(0.45, 1) : t === 'boulders' ? P.rnd(0.4, 0.62) : t === 'breakdownSlabs' ? P.rnd(0.55, 0.9) : P.rnd(0.55, 0.95), fp: t === 'rock' ? 0.45 : 0.36 });
  for (const c of chambers) {
    const A = area(c);
    if (c.role === 'hall') continue;
    const wild = !c.role || ['bats', 'sinkhole', 'lair', 'payoff', 'guard'].includes(c.role);
    // Versturzblöcke und Geröll am Kammerrand
    const walls = cellsOf(c.id, 0.7, 1.5);
    const nR = Math.round((brk ? 1.7 : 1) * Math.sqrt(A) * 0.6 + P.R());
    for (let k = 0; k < nR; k++) {
      const t = rubbleKind();
      const ob = placeIn(t, walls, rubbleOpt(t), 6);
      if (ob && P.R() < 0.6) near('pebbles', ob.x, ob.y, SQ * 1.3, () => ({ s: P.rnd(0.7, 1.1), solid: false, fp: 0.3 }), 6);
    }
    if (!wild) continue;
    // Deckung im freien Boden: Tropfsteingruppen (nicht in der Lavaröhre), dort Blöcke und Stricklava
    if (!lava) {
      const nC = Math.min(5, Math.round(A / 28 + P.R() * 0.8));
      for (let k = 0; k < nC; k++) {
        const open = cellsOf(c.id, 1.4, 99);
        const anchor = placeIn('caveStalagmites', open, { s: P.rnd(0.7, 1.05), fp: 0.42 }, 8);
        const at = anchor || (open.length ? { x: F.cx(pickCell(open)), y: F.cy(pickCell(open)) } : null);
        if (!at) break;
        for (let j = 0, m = anchor ? 1 + P.int(3) : 3 + P.int(3); j < m; j++) near('stalagmite', at.x, at.y, SQ * 1.5, () => ({ s: P.rnd(0.4, 0.75), fp: 0.45 }), 6);
      }
      if (A >= 70 && P.R() < 0.65) placeIn('caveColumn', cellsOf(c.id, 1.8, 99), { s: P.rnd(0.8, 1.1), fp: 0.42 }, 10);
    } else {
      for (let k = 0, n = 1 + P.int(2); k < n; k++) placeIn(P.R() < 0.5 ? 'boulders' : 'rock', cellsOf(c.id, 1.5, 99), { s: P.rnd(0.45, 0.7), fp: 0.4 }, 8);
      for (let k = 0, n = P.int(2); k < n; k++) placeIn('ropyLava', cellsOf(c.id, 1, 99), { rug: true, s: P.rnd(0.7, 1.1) }, 8);
    }
    if (brk) {
      placeIn('breakdownSlabs', cellsOf(c.id, 1.6, 99), { s: P.rnd(0.7, 1), fp: 0.4 }, 8);
      placeIn('crack', cellsOf(c.id, 1, 99), { rug: true, s: P.rnd(0.7, 1.1) }, 6);
    }
    // Sinterfahnen an den Wänden (nicht in Lavaröhren, nicht trocken)
    if (!dry && !lava) for (let k = 0, n = P.R() < 0.6 ? 1 + P.int(2) : 0; k < n; k++) placeIn('flowstone', cellsOf(c.id, 0.35, 0.8), (x, y) => ({ rot: toWall(x, y), rug: true, s: P.rnd(0.7, 1.1) }), 8);
    // Kies unter dem Versturz (Bodenart, liegt im Boden)
    if ((brk || P.R() < 0.3) && A > 30) {
      const p = pickCell(cellsOf(c.id, 1.9, 99));
      if (p >= 0) extra.grounds.push({ k: 'brush', r: Math.round(SQ * P.rnd(0.8, 1.1)), g: 'gravel', pts: [[F.cx(p), F.cy(p)], [F.cx(p) + P.rnd(-40, 40), F.cy(p) + P.rnd(-40, 40)]].map(([x, y]) => [Math.round(x), Math.round(y)]) });
    }
  }
  // Gänge: ab und zu Geröll und Steine an der Wand, Pfützen im Feuchten
  for (const e of plan.edges) {
    if (!e.pts) continue;
    for (let i = 4; i < e.pts.length - 4; i += 5 + P.int(5)) {
      const [x, y] = e.pts[i];
      const q = P.R();
      if (q < 0.45) placeIn(P.R() < 0.6 ? 'pebbles' : P.R() < 0.5 ? 'rubble' : 'rock', cellsNear(x, y, SQ * 2.5, 0.4, 1, true), { s: P.rnd(0.45, 0.75), fp: 0.3 }, 5);
      else if (q < 0.55 && !dry && !lava) placeIn('puddle', cellsNear(x, y, SQ * 2, 0.6, 99, true), { rug: true, s: P.rnd(0.45, 0.7) }, 4);
      else if (q < 0.62 && (lava || brk)) placeIn('crack', cellsNear(x, y, SQ * 2, 0.5, 99, true), { rug: true, s: P.rnd(0.6, 0.9) }, 4);
    }
  }
  // Talus unter Terrassenkanten: Steine am Fuß der Felsstufe
  {
    const foot = [];
    for (let p = 0; p < N; p++) {
      if (!F.a[p] || lvl[p] !== 0 || deep.a[p]) continue;
      const i = p % F.nx;
      const j = (p - i) / F.nx;
      let up = false;
      for (const [di, dj] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) {
        const q = (j + dj) * F.nx + i + di;
        if (q >= 0 && q < N && lvl[q] > 0) up = true;
      }
      if (up) foot.push(p);
    }
    for (let k = 0, n = Math.round(foot.length / 160); k < n; k++) {
      const p = pickCell(foot);
      if (p >= 0) place(P.R() < 0.5 ? 'rubble' : 'pebbles', F.cx(p), F.cy(p), { s: P.rnd(0.5, 0.8), fp: 0.3 });
    }
  }
  // Wasser: Steine mit Gischt im Bach und in Tümpeln, Sinterbecken und Pilze am Ufer, Trittsteine als Furt
  if (rel.stream) {
    const st = rel.stream.pts;
    for (let k = 0, n = Math.round(st.length / 22); k < n; k++) {
      const [x, y] = st[P.int(st.length)];
      place('rock', x + P.rnd(-12, 12), y + P.rnd(-12, 12), { s: P.rnd(0.3, 0.5), wet: true, water: true, lane: true, anyLevel: true });
    }
    // Furten: wo der Bach eine Gangmitte kreuzt
    let lastF = null;
    for (let i = 3; i < st.length - 3; i++) {
      const p = F.idx(st[i][0], st[i][1]);
      if (p < 0 || !lanes.a[p]) continue;
      if (lastF && Math.hypot(lastF[0] - st[i][0], lastF[1] - st[i][1]) < SQ * 8) continue;
      const a = Math.atan2(st[i + 1][1] - st[i - 1][1], st[i + 1][0] - st[i - 1][0]);
      if (place('steppingStones', st[i][0], st[i][1], { rot: rad(a) + 90, s: 0.62, rug: true, wet: true, water: true, lane: true, anyLevel: true })) lastF = st[i];
    }
  }
  for (const pool of rel.pools) {
    for (let k = 0; k < 2; k++) near('rock', pool.x, pool.y, pool.r * 0.7, () => ({ s: P.rnd(0.3, 0.55), water: 'only' }), 8);
    if (!dry && P.R() < 0.6) near('rimstone', pool.x, pool.y, pool.r + SQ * 1.5, () => ({ rug: true, s: P.rnd(0.7, 1) }), 10);
    if (!dry && P.R() < 0.45) near('glowFungus', pool.x, pool.y, pool.r + SQ * 1.6, () => ({ rug: true, s: P.rnd(0.6, 0.9), v: P.int(4) }), 8);
  }
  if (rel.lake) {
    const lk = rel.lake.mask;
    const cells = [];
    for (let p = 0; p < N; p++) if (lk.a[p]) cells.push(p);
    for (let k = 0, n = Math.round(cells.length / 220) + 1; k < n; k++) {
      const p = pickCell(cells);
      if (p >= 0) place('rock', F.cx(p), F.cy(p), { s: P.rnd(0.4, 0.9), water: 'only' });
    }
    if (rel.lake.isle) {
      const { x, y } = rel.lake.isle;
      place(inh === 'cult' ? 'altar' : P.R() < 0.5 ? 'treasure' : 'crystalCluster', x, y, { s: 0.7, force: true, rot: P.rnd(0, 360) });
    }
  }
  if (rel.sea) {
    const cells = [];
    for (let p = 0; p < N; p++) if (rel.sea.a[p] && D[p] > 2) cells.push(p);
    for (let k = 0, n = Math.round(cells.length / 160) + 2; k < n; k++) {
      const p = pickCell(cells);
      if (p >= 0) place('rock', F.cx(p), F.cy(p), { s: P.rnd(0.45, 1.1), water: 'only' });
    }
    // Tang und Treibholz an der Flutlinie
    const shore = [];
    for (let p = 0; p < N; p++) {
      if (!F.a[p] || rel.sea.a[p]) continue;
      const i = p % F.nx;
      const j = (p - i) / F.nx;
      if ([[2, 0], [-2, 0], [0, 2], [0, -2]].some(([di, dj]) => rel.sea.a[(j + dj) * F.nx + i + di])) shore.push(p);
    }
    for (let k = 0, n = Math.round(shore.length / 60) + 2; k < n; k++) {
      const p = pickCell(shore);
      if (p >= 0) place(P.R() < 0.65 ? 'seaweed' : 'deadwood', F.cx(p), F.cy(p), { rug: P.R() < 0.65, s: P.rnd(0.6, 1), rot: P.rnd(0, 360) });
    }
  }
  // feuchte Höhle: ein paar Leuchtpilze an den Wänden (auch Lichtquellen)
  if (!dry && !lava) {
    for (let k = 0, n = chambers.length ? 1 + plan.sz + P.int(2) : 0; k < n; k++) {
      const c = chambers[P.int(chambers.length)];
      if (c.role === 'hall') continue;
      addLight(placeIn('glowFungus', cellsOf(c.id, 0.5, 1.2), { rug: true, s: P.rnd(0.6, 1), v: P.int(4) }, 6));
    }
  }
  // Kies auf den Bachbänken in Biegungen
  if (rel.stream) {
    const st = rel.stream.pts;
    for (let k = 0, n = 2 + plan.sz; k < n; k++) {
      const i = 4 + P.int(Math.max(1, st.length - 8));
      const [x, y] = st[i];
      const cells = cellsNear(x, y, SQ * 1.6, 1.3, 99);
      const p = pickCell(cells);
      if (p >= 0) extra.grounds.push({ k: 'brush', r: Math.round(SQ * P.rnd(0.6, 0.85)), g: 'gravel', pts: [[Math.round(F.cx(p)), Math.round(F.cy(p))]] });
    }
  }
  // --- Sackgassen: jede bekommt etwas (Schatz mit Skelett, Kristall, Schrein) -----------------------------------------
  for (const c of chambers.filter((c) => deg(c) === 1 && !c.role)) {
    const p = pickCell(cellsOf(c.id, 0.8, 1.8));
    if (p < 0) continue;
    const x = F.cx(p);
    const y = F.cy(p);
    const q = P.R();
    if (q < 0.45) {
      place('bones', x, y, { rug: true, s: 0.95 });
      near('treasure', x, y, SQ * 1.4, () => ({ s: P.rnd(0.55, 0.8) }));
    } else if (q < 0.75) addLight(place('crystalCluster', x, y, { s: P.rnd(0.6, 0.9), v: P.int(4), fp: 0.36 }));
    else place('chest', x, y, { s: 0.85, rot: toWall(x, y) });
    c.role = 'payoff';
  }
  // --- Licht: große Kammern ohne Lichtquelle bekommen Leuchtpilze oder Kristalle ------------------------------------
  for (const c of chambers) {
    if (area(c) < 110) continue;
    const lit = lights.some((l) => CL[F.idx(l.x, l.y)] === c.id) || (c.sink && true);
    if (lit) continue;
    const p = pickCell(cellsOf(c.id, 0.7, 1.6));
    if (p < 0) continue;
    addLight(P.R() < 0.5 ? place('glowFungus', F.cx(p), F.cy(p), { rug: true, s: P.rnd(0.9, 1.3), v: P.int(5) }) : place('crystal', F.cx(p), F.cy(p), { s: P.rnd(0.7, 1), v: P.int(4), fp: 0.36 }));
  }

  // jede Höhle hat ein paar Lichtpunkte (Kristalle, im Feuchten Leuchtpilze)
  for (let k = 0, want = 1 + plan.sz; lights.length < want && k < 12 && chambers.length; k++) {
    const c = chambers[P.int(chambers.length)];
    if (c.role === 'hall') continue;
    addLight(!dry && !lava && P.R() < 0.5 ? placeIn('glowFungus', cellsOf(c.id, 0.5, 1.3), { rug: true, s: P.rnd(0.7, 1), v: P.int(4) }, 8) : placeIn(P.R() < 0.5 ? 'crystal' : 'crystalCluster', cellsOf(c.id, 0.7, 1.5), { s: P.rnd(0.5, 0.8), v: P.int(4), fp: 0.36 }, 8));
  }
  return { objects, ...extra, lights, lanes };

  // --- Teilaufgaben (Funktionsdeklarationen, nutzen den Zustand oben) ---------------------------------------------
  /** Lager von Goblins oder Banditen: Feuer in der Mitte, Schlafplätze im Kreis, Vorräte an der Wand, Wache am Eingang. */
  function camp(kind) {
    const gob = kind === 'goblins';
    // Unterreichvolk: Leuchtkristall statt Feuer, Pilzbeete statt Tisch
    const dweller = kind === 'underfolk';
    // Lagerkammer: die bestbewertete, in der das Feuer Platz findet
    const score = (c) => (gob || dweller ? far(c) : 2 - Math.abs((hop.get(c.id) ?? 0) - 1.5)) + area(c) / 60;
    const ft = gob ? 'cookfire' : dweller ? 'crystalCluster' : 'campfire';
    let c = null;
    let fire = null;
    for (const cand of chambers.filter((q) => q.role !== 'hall' && !q.grotto && area(q) >= 18).sort((a, b) => score(b) - score(a))) {
      if (used.has(cand.id) && chambers.some((q) => !used.has(q.id) && area(q) >= 30)) continue;
      fire = placeIn(ft, cellsOf(cand.id, 2, 99), { s: 0.9 }, 30) || placeIn(ft, cellsOf(cand.id, 1, 99), { s: 0.85 }, 40);
      if (fire) {
        c = claim(cand, 'camp');
        break;
      }
    }
    if (!c) return;
    if (fire) {
      const { x, y } = fire;
      addLight(fire);
      const n = 3 + P.int(4);
      const a0 = P.rnd(0, 6.283);
      for (let k = 0; k < n; k++) {
        const a = a0 + (k / n) * 6.283 + P.rnd(-0.25, 0.25);
        const d = SQ * P.rnd(1.9, 2.6);
        place('bedroll', x + Math.cos(a) * d, y + Math.sin(a) * d, { rot: rad(a) + 90, s: 0.85, rug: true });
      }
      if (!gob) {
        near(dweller ? 'fungusBeds' : 'tableSquare', x, y, SQ * 4, () => ({ s: 0.85 }));
        near('tent', x, y, SQ * 5, () => ({ s: 0.8, rot: P.rnd(0, 360) }));
        for (let k = 0; k < 2; k++) addLight(near(dweller ? 'glowFungus' : 'lantern', x, y, SQ * 4, dweller ? { s: 0.9, rug: true } : { s: 1 }));
      } else {
        for (let k = 0; k < 2; k++) near('goblinTotem', x, y, SQ * 4, () => ({ s: P.rnd(0.85, 1.1) }));
        near('skulls', x, y, SQ * 3.5, () => ({ s: 0.7 }));
        near('boneScatter', x, y, SQ * 3.5, () => ({ rug: true, s: 0.9 }));
      }
    }
    // Vorräte an der Wand
    const wall = cellsOf(c.id, 0.8, 1.6);
    const goods = gob ? ['sack', 'crate', 'barrel', 'sack', 'cage', 'weaponRack'] : ['crateStack', 'barrelRack', 'crate', 'sack', 'barrel', 'chest', 'weaponRack', 'ropeCoil'];
    for (const t of goods) {
      const p = pickCell(wall);
      if (p < 0) break;
      place(t, F.cx(p), F.cy(p), { s: t === 'cage' ? 0.9 : 0.85, rot: rad(wallDir(F.cx(p), F.cy(p))) + 90 + (t === 'crate' ? P.rnd(-20, 20) : 0) });
    }
    // Schatz des Anführers: auf einer Terrasse, wenn es eine gibt
    const top = cellsOf(c.id, 1, 99, (p) => lvl[p] > 0);
    const ch = placeIn('chest', top, { s: 0.85 }, 20) || placeIn('chest', cellsOf(c.id, 0.9, 2), (x, y) => ({ s: 0.85, rot: toWall(x, y) }), 20);
    if (ch) near('treasure', ch.x, ch.y, SQ * 1.3, { s: 0.6 });
    // Wachposten in der Kammer am Eingang
    const gc = entC && !used.has(entC.id) ? claim(entC, 'guard') : null;
    if (gc) {
      const tch = placeIn('torch', cellsOf(gc.id, 1.1, 2.6), { s: 0.9 }, 30);
      if (tch) {
        const { x, y } = tch;
        addLight(tch);
        near(gob ? 'barricade' : 'crate', x, y, SQ * 1.6, () => ({ s: 0.7, rot: P.rnd(0, 360) }));
        near('stool', x, y, SQ * 1.2, { s: 0.9 });
      }
    }
    // Banditen: Beute in einer Sackgasse
    if (!gob) {
      const st = pick((c) => (deg(c) === 1 ? 3 : 0) - area(c) / 100, 15);
      if (st) {
        claim(st, 'stash');
        const cst = placeIn('chest', cellsOf(st.id, 0.8, 1.8), (x, y) => ({ s: 0.9, rot: toWall(x, y) }), 30);
        if (cst) for (const t of ['crate', 'treasure', 'sack', 'crate']) near(t, cst.x, cst.y, SQ * 2, { s: 0.8 });
      }
      if (plan.sea && rel.sea) {
        // Schmuggler: Boot am Ufer
        const cells = [];
        for (let p = 0; p < N; p++) if (rel.sea.a[p] && D[p] > 3 && D[p] < 7) cells.push(p);
        for (let k = 0; k < 6; k++) {
          const p = pickCell(cells);
          if (p >= 0 && place('boat', F.cx(p), F.cy(p), { water: 'only', s: 0.9, rot: P.rnd(0, 360) })) break;
        }
      }
    }
  }

  /** Kultstätte: Zauberkreis in der Mitte, Altar auf der Terrasse, Kerzen, Feuerschalen, Banner; Schlafplätze nebenan. */
  function cult() {
    const c = claim(pick((c) => far(c) + area(c) / 50 + (c.great ? 2 : 0), 50), 'ritual');
    if (!c) return;
    const circ = placeIn('magicCircle', cellsOf(c.id, 2.2, 99), { rug: true, s: 0.72, lane: true, v: P.int(4), fp: 0.4 }, 40) || placeIn('glyph', cellsOf(c.id, 1.2, 99), { rug: true, s: 1.2, lane: true }, 30);
    if (circ) {
      const { x, y } = circ;
      addLight(circ);
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * 6.283 + 0.3;
        place('candles', x + Math.cos(a) * SQ * 1.75, y + Math.sin(a) * SQ * 1.75, { s: 0.8, lane: true, rug: true });
      }
    }
    const top = cellsOf(c.id, 1.2, 99, (p) => lvl[p] > 0);
    const alt = placeIn('altar', top, (x, y) => ({ s: 0.85, rot: toWall(x, y) }), 30) || placeIn('altar', cellsOf(c.id, 1, 2.4), (x, y) => ({ s: 0.85, rot: toWall(x, y) }), 30);
    if (alt) {
      const { x, y } = alt;
      for (let k = 0; k < 2; k++) addLight(near('torch', x, y, SQ * 2, { s: 0.85 }));
      near('skulls', x, y, SQ * 2, { s: 0.6 });
    }
    for (let k = 0; k < 2; k++) {
      placeIn('banner', cellsOf(c.id, 0.5, 1), (x, y) => ({ s: 0.9, rot: toWall(x, y) }));
    }
    for (let k = 0; k < 3; k++) {
      placeIn('glyph', cellsOf(c.id, 1.2, 99), { rug: true, s: 0.9, lane: true });
    }
    // Quartier der Kultisten und ein Gefangener in Ketten
    const q = claim(pick((c2) => 3 - Math.abs((hop.get(c2.id) ?? 0) - (hop.get(c.id) ?? 0) + 1), 25), 'quarters');
    if (q) {
      const wall = cellsOf(q.id, 0.9, 1.7);
      for (let k = 0; k < 4; k++) {
        const p = pickCell(wall);
        if (p >= 0) place('bedroll', F.cx(p), F.cy(p), { rug: true, s: 0.85, rot: rad(wallDir(F.cx(p), F.cy(p))) });
      }
      const p = pickCell(wall);
      if (p >= 0) place(P.R() < 0.5 ? 'chains' : 'cage', F.cx(p), F.cy(p), { s: 0.85, rot: rad(wallDir(F.cx(p), F.cy(p))) + 90 });
      addLight(placeIn('cauldron', cellsOf(q.id, 1.5, 99), { s: 0.85 }));
      const p3 = pickCell(wall);
      if (p3 >= 0) addLight(place('torch', F.cx(p3), F.cy(p3), { s: 0.8 }));
    }
  }

  /** Felsbrücke: eine Spalte quert einen Gang auf einem Rundweg, darüber spannt sich ein Felsbogen. */
  function naturalBridge() {
    const cand = plan.edges.filter((e) => e.pts && e.b >= 0 && e.kind !== 'squeeze').map((e) => [e, (e.loop ? 3 : 0) + (e.kind === 'trunk' ? 1 : 0) + P.R()]).sort((a, b) => b[1] - a[1]);
    for (const [e] of cand) {
      const n = e.pts.length;
      for (let tries = 0; tries < 8; tries++) {
        const i = Math.floor(n * P.rnd(0.35, 0.65));
        const [x, y] = e.pts[i];
        const p = F.idx(x, y);
        if (p < 0 || !F.a[p] || (CL[p] >= 0 && !plan.chambers[CL[p]].tubeSeg) || deep.a[p] || shallow.a[p] || lvl[p] !== 0) continue;
        const w = D[p] * g * 2;
        if (w < SQ * 1.6 || w > SQ * 6) continue;
        const a = Math.atan2(e.pts[Math.min(n - 1, i + 1)][1] - e.pts[Math.max(0, i - 1)][1], e.pts[Math.min(n - 1, i + 1)][0] - e.pts[Math.max(0, i - 1)][0]);
        // Spalte quer zum Gang, über die Wände hinaus; Brücke längs des Gangs
        const [rw] = sizeOf('caveRift');
        const sR = Math.min(1.6, (w + SQ * 1.6) / rw);
        place('caveRift', x, y, { rot: rad(a) + 90, s: sR, rug: true, force: true });
        place('naturalBridge', x + Math.cos(a + 1.57) * P.rnd(-0.2, 0.2) * w * 0.3, y + Math.sin(a + 1.57) * P.rnd(-0.2, 0.2) * w * 0.3, { rot: rad(a) + 90, s: 0.95, force: true, rug: true });
        mark(occ, x, y, w / 2 + SQ * 0.5);
        mark(rugOcc, x, y, w / 2 + SQ * 0.5);
        return;
      }
    }
  }

  /** Ausgebaute Halle: rechteckiger Raum mit Steinboden im freigehaltenen Fels, Tor zum Höhlengang, Säulenreihen, Thron oder Statue. */
  function workedHall() {
    const hc = plan.chambers.find((c) => c.hall);
    if (!hc) return;
    const { x, y, w, h } = hc.rect;
    const room = { id: '', k: 'rect', x, y, w, h, floor: 'stone' };
    extra.rooms.push(room);
    hc.role = 'hall';
    const doors = plan.edges.filter((e) => e.door && (e.a === hc.id || e.b === hc.id));
    for (const e of doors) extra.openings.push({ id: '', k: 'door', x: e.door.x, y: e.door.y, a: e.door.a, w: 140 });
    // Säulenreihen längs der langen Achse
    const long = w >= h;
    const L = long ? w : h;
    const S = long ? h : w;
    const cols = Math.max(2, Math.floor((L - SQ * 3) / (SQ * 2.5)));
    const inner = [];
    for (let k = 0; k < cols; k++) {
      const t = (k + 0.5) / cols;
      for (const sg of [-1, 1]) {
        const u = SQ * 1.5 + t * (L - SQ * 3);
        const v = S / 2 + sg * (S / 2 - SQ * 1.6);
        const px = long ? x + u : x + v;
        const py = long ? y + v : y + u;
        // nicht vor ein Tor
        if (doors.some((e) => Math.hypot(e.door.x - px, e.door.y - py) < SQ * 2.2)) continue;
        objects.push({ id: '', t: P.R() < 0.15 ? 'pillarBroken' : 'pillar', x: Math.round(px), y: Math.round(py), rot: 0, s: 0.9, v: P.int(100) });
        inner.push([px, py]);
      }
    }
    // Ende der Halle gegenüber dem (ersten) Tor: Thron oder Statue zwischen Feuerschalen
    const d0 = doors[0]?.door || { x, y };
    const doorAtStart = long ? d0.x - x < w / 2 : d0.y - y < h / 2;
    const eu = doorAtStart ? L - SQ * 1.2 : SQ * 1.2;
    const ecx = long ? x + eu : x + S / 2;
    const ecy = long ? y + S / 2 : y + eu;
    const rot = long ? (doorAtStart ? 90 : -90) : doorAtStart ? 180 : 0;
    const seat = inh === 'cult' ? 'altar' : P.R() < 0.6 ? 'throne' : 'statue';
    objects.push({ id: '', t: seat, x: Math.round(ecx), y: Math.round(ecy), rot, s: 1, v: P.int(100) });
    for (const sg of [-1, 1]) {
      const tx = long ? ecx : ecx + sg * SQ * 1.9;
      const ty = long ? ecy + sg * SQ * 1.9 : ecy;
      const ob = { id: '', t: 'torch', x: Math.round(tx), y: Math.round(ty), rot: 0, s: 0.9, v: 0 };
      objects.push(ob);
      lights.push(ob);
    }
    // Spuren der Zeit: Schutt und ein umgestürzter Säulenrest
    if (P.R() < 0.7) objects.push({ id: '', t: 'rubble', x: Math.round(x + w * P.rnd(0.3, 0.7)), y: Math.round(y + h * P.rnd(0.3, 0.7)), rot: P.int(360), s: 0.6, v: P.int(100) });
    if (P.R() < 0.5) objects.push({ id: '', t: 'chest', x: Math.round(long ? ecx + (doorAtStart ? -SQ : SQ) * 0.2 : ecx + SQ * 1.9), y: Math.round(long ? ecy + SQ * 1.9 : ecy), rot, s: 0.8, v: 0 });
  }
}

