// Kartenbauer, Generator „castle“: Bauteile – Türme (rund oder eckig, Wendeltreppe, Türen zum Hof und auf den
// Wehrgang), Ringmauer als massive Mauer zwischen den Türmen, Wehrgang mit Zinnenbrüstung im ersten Stock, Torturm bzw.
// Torhaus mit Torweg, Fallgittern, Mordlöchern, Wachstuben und Windenstube, Treppen zum Wehrgang. Maße in px.
import { C, HC } from './castle-core.js';
import { furnishRoom } from './castle-dress.js';

const DEG = Math.PI / 180;
const round = (v) => Math.round(v * 10) / 10;

/**
 * Turm anlegen (Erdgeschoss bis Dach). t: { cx, cy, r (Innenhalbmesser), T (Mauer), round, kind ('corner' | 'mid'),
 * gorge (Richtung zum Hof, Grad), walks (Richtungen zu den Wehrgängen), out (Feindrichtung), spiral? }.
 */
export function buildTower(G, t) {
  const { K, P } = G;
  const room = (fl, extra = {}) =>
    K.room(fl, t.round ? { k: 'circle', cx: t.cx, cy: t.cy, r: t.r, floor: 'stone', thick: t.T, ...extra } : { k: 'rect', x: t.cx - t.r, y: t.cy - t.r, w: 2 * t.r, h: 2 * t.r, floor: 'stone', thick: t.T, ...extra });
  const ruin = G.ruined && t.ruin;
  t.rooms = {};
  t.rooms[0] = room(G.fl(0), ruin ? { ruin: true } : {});
  if (!t.collapsed) t.rooms[1] = room(G.fl(1), { floor: 'wood', ...(ruin ? { ruin: true } : {}) });
  // Türen: zum Hof (Kehle), auf die Wehrgänge
  const edge = (deg, along = 0) => towerEdge(t, deg, along);
  if (t.round || t.gorge % 90 === 0) {
    const [x, y, a] = edge(t.gorge);
    K.open(G.fl(0), 'door', x, y, a, C, G.locks ? { locked: P.R() < 0.4 } : {});
    t.yardDoor = [x, y];
  } else {
    // eckiger Eckturm: Tür in der Seite zum Hof, so weit zum Hof hin wie möglich
    const dx = Math.sign(Math.cos(t.gorge * DEG));
    const dy = Math.sign(Math.sin(t.gorge * DEG));
    const x = t.cx + dx * (t.r - HC);
    const y = t.cy + dy * t.r;
    K.open(G.fl(0), 'door', x, y, 0, C);
    t.yardDoor = [x, y];
  }
  if (t.rooms[1]) for (const d of t.walks) {
    const e = edge(d);
    if (e) K.open(G.fl(1), 'door', ...e, C, G.locks ? { locked: P.R() < 0.25 } : {});
  }
  // Scharten zur Feldseite (unten schmal), oben etwas breiter
  for (const lv of [0, 1]) {
    if (!t.rooms[lv]) continue;
    for (const d of [t.out - 45, t.out, t.out + 45]) {
      if (!t.round && d % 90) continue;
      // nicht neben einer Tür: zwischen Scharte und Tür bleibt ein Stück Mauer
      if (t.walks.some((w) => Math.abs(((d - w + 540) % 360) - 180) < 32) || Math.abs(((d - t.gorge + 540) % 360) - 180) < 32) continue;
      const e = edge(d);
      if (e) K.open(G.fl(lv), 'window', ...e, lv ? 34 : 24);
    }
  }
  // Dach: Plattform mit Zinnen (große Burgen: noch eine Turmstube darunter wäre +2 – hier liegt das Dach auf +2)
  if (!t.collapsed && !ruin) {
    const R = t.r + t.T - 4;
    t.roof = K.room(G.fl(2), t.round ? { k: 'circle', cx: t.cx, cy: t.cy, r: R, floor: 'stone', wall: 'rail', mat: 'stone', cren: true } : { k: 'rect', x: t.cx - R, y: t.cy - R, w: 2 * R, h: 2 * R, floor: 'stone', wall: 'rail', mat: 'stone', cren: true });
  }
  // Treppe: Wendeltreppe zur Feldseite hin (mittlere und große Burgen), sonst Leiter von der Turmstube aufs Dach
  const sp = t.spiralAt;
  if (sp && t.rooms[1]) {
    K.link(G.fl(0), G.fl(1), 'spiral', sp[0], sp[1], 0, { v: 0 });
    if (t.roof) K.link(G.fl(1), G.fl(2), 'spiral', sp[0], sp[1], 0, { v: 0 });
    if (t.prison) K.link(G.fl(-1), G.fl(0), 'spiral', sp[0], sp[1], 0, { v: 0 });
  } else if (t.roof && t.rooms[1] && t.ladderAt) K.link(G.fl(1), G.fl(2), 'ladder', t.ladderAt[0], t.ladderAt[1], t.out + 90, { v: 0 });
  // Tür zum Hof frei halten (innen davor)
  const [yx, yy] = t.yardDoor;
  K.keep(G.fl(0), yx - HC + (t.cx - yx) * 0.25, yy - HC + (t.cy - yy) * 0.25, C, C);
  // Einrichtung: unten Vorräte oder Wachstube, oben die Turmstube
  if (!t.collapsed && t.r >= 2 * C) {
    furnishRoom(G, G.fl(0), t.rooms[0], P.R() < 0.5 ? 'towerStore' : 'guard', null);
    if (t.rooms[1]) furnishRoom(G, G.fl(1), t.rooms[1], 'towerRoom', null);
  }
  return t;
}

/**
 * Stelle in der Wand eines Turms in Richtung deg (Grad): [x, y, Richtung der Wand] – rund auf dem Kreis, eckig auf der
 * Seite, die der Strahl trifft (schräg: so nah an der Ecke, wie eine Tür passt); null, wenn eine Achse genau diagonal
 * träfe.
 */
export function towerEdge(t, deg, along = 0) {
  const a = deg * DEG;
  if (t.round) return [t.cx + Math.cos(a) * t.r, t.cy + Math.sin(a) * t.r, a + Math.PI / 2];
  const c = Math.cos(a);
  const s = Math.sin(a);
  const ux = Math.round(c);
  const uy = Math.round(s);
  if (!(ux && uy)) return [t.cx + ux * t.r - uy * along, t.cy + uy * t.r + ux * along, ux ? Math.PI / 2 : 0];
  if (Math.abs(Math.abs(c) - Math.abs(s)) < 0.02) return null;
  // schräg: auf der Seite, die der Strahl zuerst trifft, die Tür mindestens ein halbes Feld vor der Ecke
  const k = t.r / Math.max(Math.abs(c), Math.abs(s));
  const lim = t.r - HC - 4;
  if (Math.abs(c) > Math.abs(s)) return [t.cx + Math.sign(c) * t.r, t.cy + Math.max(-lim, Math.min(lim, s * k)), Math.PI / 2];
  return [t.cx + Math.max(-lim, Math.min(lim, c * k)), t.cy + Math.sign(s) * t.r, 0];
}

/**
 * Ringmauer zwischen zwei Knoten (Turm oder Torbau) auf einer Seite: massive Mauer (Erdgeschoss), darauf der Wehrgang
 * (Obergeschoss 1) als offene Fläche mit Zinnenbrüstung außen und niedriger Brüstung zum Hof. side: 'n' | 's' | 'w' | 'e'
 * (Lage der Mauer am Hof), a, b: Lage entlang der Seite (px) der Enden im Mauerwerk der Knoten.
 */
export function buildCurtain(G, side, a, b, opt = {}) {
  const { K } = G;
  const { x0, y0, x1, y1 } = opt.ward || G.ward;
  const T = opt.T ?? G.Tc;
  const hor = side === 'n' || side === 's';
  // Innenseite der Mauer liegt am Hof; die Mauer reicht nach außen
  const inner = side === 'n' ? y0 : side === 's' ? y1 : side === 'w' ? x0 : x1;
  const outSign = side === 'n' || side === 'w' ? -1 : 1;
  const mid = inner + (outSign * T) / 2;
  const [lo, hi] = a < b ? [a, b] : [b, a];
  const w = K.wall(G.fl(0), hor ? { x1: lo, y1: mid, x2: hi, y2: mid, kind: 'stone', thick: T } : { x1: mid, y1: lo, x2: mid, y2: hi, kind: 'stone', thick: T });
  const seg = { side, lo, hi, inner, outSign, T, w, mid };
  if (opt.noWalk) return seg;
  // Wehrgang: offene Fläche über der Mauerkrone, Zinnenbrüstung an der Außenseite, niedrige Brüstung zum Hof
  const outer = inner + outSign * T;
  const [p0, p1] = [Math.min(inner, outer), Math.max(inner, outer)];
  const up = G.fl(1);
  seg.walk = K.room(up, hor ? { k: 'rect', x: round(lo), y: p0, w: round(hi - lo), h: p1 - p0, floor: 'stone', open: true } : { k: 'rect', x: p0, y: round(lo), w: p1 - p0, h: round(hi - lo), floor: 'stone', open: true });
  // Brüstungen laufen bis ins Mauerwerk der Türme; Zinnen auf der Feindseite (cren: Seite links (+1)/rechts (−1) der Richtung)
  const crenSide = hor ? (outSign < 0 ? -1 : 1) : outSign < 0 ? 1 : -1;
  const par = hor ? { x1: lo, y1: outer, x2: hi, y2: outer } : { x1: outer, y1: lo, x2: outer, y2: hi };
  seg.parapet = K.wall(up, { ...par, kind: 'rail', mat: 'stone', cren: crenSide });
  seg.rear = K.wall(up, hor ? { x1: lo, y1: inner, x2: hi, y2: inner, kind: 'rail', mat: 'stone' } : { x1: inner, y1: lo, x2: inner, y2: hi, kind: 'rail', mat: 'stone' });
  return seg;
}

/**
 * Treppe vom Hof auf den Wehrgang: gerade Steintreppe an der Innenseite der Mauer (oben das höhere Ende), oben eine
 * Lücke in der Hofbrüstung. seg: Mauerstück aus buildCurtain, at: Lage entlang der Seite (Mitte der Treppe).
 */
export function walkStair(G, seg, at, len, dir = 1) {
  const { K } = G;
  const hor = seg.side === 'n' || seg.side === 's';
  const inSign = -seg.outSign;
  const across = seg.inner + (inSign * C) / 2; // Mitte der Treppe quer zur Mauer
  const x = hor ? at : across;
  const y = hor ? across : at;
  // Drehung: das obere Ende (Bildoberkante) zeigt in Richtung dir entlang der Mauer
  const rot = hor ? (dir > 0 ? 90 : 270) : dir > 0 ? 180 : 0;
  const L = len * C;
  K.link(G.fl(0), G.fl(1), 'stoneFlight', x, y, rot, { va: [3, 4, 6].indexOf(len), vb: [3, 4, 6].indexOf(len) + 3 });
  const box = hor ? { x: at - L / 2, y: Math.min(seg.inner, seg.inner + inSign * C), w: L, h: C } : { x: Math.min(seg.inner, seg.inner + inSign * C), y: at - L / 2, w: C, h: L };
  K.keep(G.fl(0), box.x - (hor ? 0 : 0), box.y, box.w, box.h);
  // oben: Fläche über der Treppe, Brüstung zur Hofseite, Lücke in der Hofbrüstung des Wehrgangs am oberen Ende
  const up = G.fl(1);
  K.room(up, { k: 'rect', ...box, floor: 'stone', open: true });
  const top = at + (dir * (L - C)) / 2;
  K.open(up, 'gap', hor ? top : seg.inner, hor ? seg.inner : top, hor ? 0 : Math.PI / 2, C);
  const edge = seg.inner + inSign * C;
  K.wall(up, hor ? { x1: box.x, y1: edge, x2: box.x + L, y2: edge, kind: 'rail', mat: 'stone' } : { x1: edge, y1: box.y, x2: edge, y2: box.y + L, kind: 'rail', mat: 'stone' });
  // Fußende auf dem Hof frei halten
  const foot = at - (dir * (L + C)) / 2;
  K.keep(G.fl(0), hor ? foot - HC : box.x, hor ? box.y : foot - HC, C, C);
  return { x, y, rot, box, top };
}

/**
 * Torturm (kleine Burg): quadratischer Turm über dem Torweg in der Ringmauer, Wendeltreppe neben dem Torweg,
 * Fallgitter, oben die Windenstube mit Mordlöchern und Türen auf den Wehrgang, darüber die Plattform.
 * gx: Mitte des Torwegs (px), side 's'. Liefert { x0, x1 (Innenraum), trimL, trimR, passage }.
 */
export function gateTower(G, gx, opt = {}) {
  const { K, P } = G;
  const y1 = opt.y1 ?? G.ward.y1;
  const Tc = opt.Tc ?? G.Tc;
  const T = C;
  const r = { x: gx - C, y: y1 - C, w: 5 * C, h: 5 * C };
  const g0 = G.fl(0);
  const g1 = G.fl(1);
  K.room(g0, { k: 'rect', ...r, floor: 'cobble', thick: T, ...(G.ruined ? { ruin: true } : {}) });
  K.room(g1, { k: 'rect', ...r, floor: 'wood', thick: T });
  // Torweg: Tor außen und innen, Fallgitter außen, Mordlöcher darüber
  const outer = K.open(g0, 'gate', gx, r.y + r.h, 0, 2 * C, { locked: G.p.state === 'besieged' });
  K.open(g0, 'gate', gx, r.y, 0, 2 * C);
  K.put(g0, 'portcullisGrid', gx, r.y + r.h - 22, 0, { force: true, v: G.p.state === 'besieged' || G.trap ? 0 : 1, s: 1 });
  K.put(g0, 'murderHoles', gx, r.y + r.h - 1.6 * C, 0, { force: true, v: 1 });
  K.keep(g0, gx - C, r.y, 2 * C, r.h);
  // Wendeltreppe neben dem Torweg (Hofseite), Bank des Pförtners an der Feldseite
  const sp = [gx + 2 * C, r.y + C];
  K.link(g0, g1, 'spiral', sp[0], sp[1], 0, { v: 0 });
  K.put(g0, 'bench', gx + 2 * C, r.y + r.h - 18, 0, { s: 0.6 });
  // oben: Windenstube
  K.put(g1, 'murderHoles', gx, r.y + r.h - 1.6 * C, 0, { force: true, v: 0 });
  K.put(g1, 'winch', gx, r.y + r.h - 0.6 * C, 0, { force: true });
  K.keep(g1, gx - C, r.y + r.h - 2.2 * C, 2 * C, 2.2 * C);
  for (const sx of [r.x, r.x + r.w]) K.open(g1, 'door', sx, y1 + Tc / 2, Math.PI / 2, C);
  K.open(g0, 'window', r.x + r.w, r.y + r.h - C, Math.PI / 2, 24);
  K.open(g1, 'window', gx + 1.5 * C, r.y + r.h, 0, 34);
  // Dach mit Zinnen; Wendeltreppe bis hinauf
  const R = { x: r.x - T + 4, y: r.y - T + 4, w: r.w + 2 * T - 8, h: r.h + 2 * T - 8 };
  K.room(G.fl(2), { k: 'rect', ...R, floor: 'stone', wall: 'rail', mat: 'stone', cren: true });
  K.link(g1, G.fl(2), 'spiral', sp[0], sp[1], 0, { v: 0 });
  K.label(g0, gx, r.y + r.h / 2, K.t('Gate passage', 'Torweg'));
  K.label(g1, gx + C, r.y + 1.2 * C, K.t('Winding room (+13 ft)', 'Windenstube (+13 ft)'));
  void P;
  return { x0: r.x, x1: r.x + r.w, y0: r.y, y1: r.y + r.h, T, trimL: r.x - T / 2, trimR: r.x + r.w + T / 2, outer, front: r.y + r.h + T };
}

/**
 * Torhaus (mittlere und große Burg): Block über der Ringmauer, vorn zwei halbrunde Tortürme, dazwischen der Torweg
 * (zwei Felder breit) zwischen massiven Wänden; links und rechts Wachstuben mit Türen und Scharten zum Torweg,
 * Wendeltreppen in den hinteren Ecken. Fallgitter außen und innen, Mordlöcher dazwischen. Oben die Windenstube über
 * dem Torweg und die Stuben des Burgvogts, darüber (je nach Burg) der große Saal und das Dach.
 */
export function gatehouse(G, gx, opt = {}) {
  const { K, P } = G;
  const { y1 } = opt.ward || G.ward;
  const T = C;
  const big = G.p.size === 'L';
  const depth = (big ? 8 : 7) * C;
  const r = { x: gx - 5 * C, y: y1 - 2 * C, w: 10 * C, h: depth };
  const front = r.y + r.h;
  const dr = 1.5 * C;
  const drums = [[r.x + dr, front], [r.x + r.w - dr, front]];
  const levels = opt.levels ?? 3; // Stockwerke mit Räumen (0, 1, 2) – darüber das Dach
  const ruin = G.ruined ? { ruin: true } : {};
  const rooms = {};
  for (let lv = 0; lv < levels; lv++) {
    const fl = G.fl(lv);
    rooms[lv] = K.room(fl, { k: 'rect', ...r, floor: lv ? 'wood' : 'cobble', thick: T, ...(lv === 0 ? ruin : {}) });
    for (const [cx, cy] of drums) K.room(fl, { k: 'circle', cx, cy, r: dr, floor: lv ? 'wood' : 'cobble', thick: T, ...(lv === 0 ? ruin : {}) });
    // Wände des Torwegs (unten und in der Windenstube); im Saal darüber nicht
    if (lv < 2) for (const sx of [gx - 1.5 * C, gx + 1.5 * C]) K.wall(fl, { x1: sx, y1: r.y, x2: sx, y2: front, kind: 'stone', thick: C });
  }
  const g0 = G.fl(0);
  const g1 = G.fl(1);
  // Torweg
  const outer = K.open(g0, 'gate', gx, front, 0, 2 * C, { locked: G.p.state === 'besieged' });
  K.open(g0, 'gate', gx, r.y, 0, 2 * C, G.trap ? { locked: true } : {});
  const down = G.p.state === 'besieged' || G.trap;
  K.put(g0, 'portcullisGrid', gx, front - 22, 0, { force: true, v: down ? 0 : 1 });
  K.put(g0, 'portcullisGrid', gx, r.y + 22, 0, { force: true, v: G.trap ? 0 : 1 });
  K.put(g0, 'murderHoles', gx, front - 2.2 * C, 0, { force: true, v: 1 });
  K.put(g0, 'murderHoles', gx, r.y + 2 * C, 0, { force: true, v: 1 });
  K.keep(g0, gx - C, r.y, 2 * C, r.h);
  // Wachstuben: Türen zum Torweg, Scharten in den Torweg und nach vorn
  for (const s of [-1, 1]) {
    const wx = gx + s * 1.5 * C;
    K.open(g0, 'door', wx, r.y + 1.5 * C, Math.PI / 2, C, G.locks ? { locked: P.R() < 0.5 } : {});
    K.open(g0, 'window', wx, front - 2.5 * C, Math.PI / 2, 24);
    K.open(g1, 'door', wx, r.y + 2 * C, Math.PI / 2, C);
    // Scharte im Tortrum nach vorn
    const [dx, dy] = drums[s < 0 ? 0 : 1];
    const ang = (s < 0 ? 135 : 45) * DEG;
    K.open(g0, 'window', dx + Math.cos(ang) * dr, dy + Math.sin(ang) * dr, ang + Math.PI / 2, 24);
    K.open(g0, 'window', dx, dy + dr, 0, 24);
  }
  // Wendeltreppen in den hinteren Ecken der Wachstuben (alle Stockwerke bis aufs Dach)
  const spirals = [[r.x + C, r.y + C], [r.x + r.w - C, r.y + C]];
  for (const [sx, sy] of spirals) for (let lv = 0; lv < levels; lv++) K.link(G.fl(lv), G.fl(lv + 1), 'spiral', sx, sy, 0, { v: 0 });
  // Obergeschoss: Windenstube über dem Torweg, Türen auf die Wehrgänge
  K.put(g1, 'murderHoles', gx, front - 2.2 * C, 0, { force: true, v: 0 });
  K.put(g1, 'murderHoles', gx, r.y + 2 * C, 0, { force: true, v: 0 });
  K.put(g1, 'winch', gx, front - 0.7 * C, 0, { force: true });
  K.put(g1, 'winch', gx, r.y + 0.7 * C, 180, { force: true });
  K.keep(g1, gx - C, r.y, 2 * C, r.h);
  for (const sx of [r.x, r.x + r.w]) K.open(g1, 'door', sx, y1 + G.Tc / 2, Math.PI / 2, C, G.locks ? { locked: P.R() < 0.3 } : {});
  for (const s of [-1, 1]) K.open(g1, 'window', drums[s < 0 ? 0 : 1][0], front + dr, 0, 34);
  K.open(g1, 'window', gx + 3 * C, r.y, 0, 42);
  K.open(g1, 'window', gx - 3 * C, r.y, 0, 42);
  // Dach mit Zinnen über allem
  const roofFl = G.fl(levels);
  const R = { x: r.x - T + 4, y: r.y - T + 4, w: r.w + 2 * T - 8, h: r.h + 2 * T - 8 };
  if (!G.ruined) {
    K.room(roofFl, { k: 'rect', ...R, floor: 'stone', wall: 'rail', mat: 'stone', cren: true });
    for (const [cx, cy] of drums) K.room(roofFl, { k: 'circle', cx, cy, r: dr + T - 4, floor: 'stone', wall: 'rail', mat: 'stone', cren: true });
  }
  K.label(g0, gx, r.y + r.h / 2, K.t('Gate passage', 'Torweg'));
  K.label(g0, r.x + 1.5 * C, r.y + 3.4 * C, K.t('Guard room', 'Wachstube'));
  K.label(g0, r.x + r.w - 1.5 * C, r.y + 3.4 * C, K.t('Guard room', 'Wachstube'));
  K.label(g1, gx, r.y + r.h / 2, K.t('Winding room (+13 ft)', 'Windenstube (+13 ft)'));
  // Einrichtung: Wachstuben, oben die Stuben des Burgvogts, darüber der große Saal
  const sideR = (s) => ({ k: 'rect', x: s < 0 ? r.x : r.x + r.w - 3 * C, y: r.y, w: 3 * C, h: r.h });
  for (const s of [-1, 1]) {
    furnishRoom(G, g0, sideR(s), 'guard', null);
    furnishRoom(G, g1, sideR(s), 'towerRoom', null);
    K.label(g1, sideR(s).x + 1.5 * C, r.y + 3.4 * C, K.t("Constable's chamber", 'Stube des Burgvogts'));
  }
  if (levels >= 3) {
    const g2 = G.fl(2);
    furnishRoom(G, g2, { k: 'rect', ...r }, 'hall', null);
    K.label(g2, gx, r.y + r.h / 2 - C, K.t('Great chamber of the gatehouse (+26 ft)', 'Großer Saal im Torhaus (+26 ft)'));
    for (const f of [0.25, 0.75]) K.open(g2, 'window', r.x + r.w * f, r.y, 0, 56);
    for (const s of [-1, 1]) K.open(g2, 'window', drums[s < 0 ? 0 : 1][0], front + dr, 0, 34);
  }
  if (!G.ruined) K.label(roofFl, gx, r.y + C, K.t(`Gatehouse roof (+${levels * 13} ft)`, `Dach des Torhauses (+${levels * 13} ft)`));
  return { x0: r.x, x1: r.x + r.w, y0: r.y, y1: front, T, trimL: r.x - T / 2, trimR: r.x + r.w + T / 2, outer, front: front + dr + T, rooms, levels, spirals, drums, r, guard: [{ x: r.x, y: r.y, w: 3 * C, h: r.h }, { x: r.x + r.w - 3 * C, y: r.y, w: 3 * C, h: r.h }] };
}
