// Kartenbauer, Generator „tower“: Turm als Kampfkarte mit Stockwerken – Zauberturm, Wachturm, Leuchtturm, Glockenturm,
// Turmwindmühle, auf Wunsch verfallen. Regeln (Recherche zu Bergfrieden, Wohntürmen, Martellotürmen, Leuchttürmen,
// Glockentürmen und Turmmühlen):
// - Außenmaß klein 6, mittel 8, groß 10 Felder; massive Mauer unten 1–1½ Felder, alle zwei Etagen ½ dünner (Räume
//   oben etwas weiter), Leuchttürme verjüngen sich außen; Kampfetagen mit mindestens 4 × 4 freien Feldern.
// - Eine Wendeltreppe (2 × 2) liegt auf jeder Etage an derselben Stelle – im Turm an der Wand oder in einem
//   Treppentürmchen; Mühle und Glockenturm mit steilen Holztreppen, die die Seite wechseln.
// - Jeder Turm hat einen zweiten Weg: übereinanderliegende Luken (Sackluken, Glockenluke, Aufzugluke), Leiter, beim
//   Wachturm die Holztreppe außen zum Eingang im ersten Stock, beim Zauberturm Teleportkreise.
// - Unten Scharten, oben Fenster; jede Etage hat ihr eigenes Programm (tower-rooms.js); das Dach kennzeichnet die Art
//   (Plattform mit Zinnen, Leuchtfeuer, Laterne mit Umgang, Glockenstube, Mühlenhaube mit Flügeln).
// - Verfallen: oberste ein bis zwei Etagen und das Dach fehlen, Böden zur Hälfte eingebrochen (darunter Schutt),
//   Mauern mit Lücken, Schuttkegel am Fuß, Bewuchs und Nester.
// - Umgebung 18–24 Felder (eng um Turm und Umfeld): Weg zur Tür mit Felsen und Büschen, Hof mit Palisade (Wachturm),
//   Küste mit Klippe, Steg, Boot, Netz und Haus des Wärters (Leuchtturm), Äcker beiderseits des Wegs, Scheune und
//   Vogelscheuche (Mühle), Kirchhof mit Mauer, Gräbern, Eibe und Bank (Glockenturm), Kräutergarten, Schuppen und
//   Steinkreis (Zauberturm), Wald- und Buschgruppen in den Ecken.
// Höhen stehen in den Beschriftungen (für Stürze). Gleicher Startwert ergibt dieselbe Karte.
import { newScene, rng, inPoly, polyDist } from '../mb-geom.js';
import { C, HC, kit, newFloor, shuffle, rotateScene, brush, box } from './castle-core.js';
import { furnish, programme, wallSpots, midSpots } from './tower-rooms.js';

const TYPES = ['wizard', 'watch', 'lighthouse', 'bell', 'mill'];
const DEG = Math.PI / 180;

/** Szene erzeugen (Vertrag siehe docs/mapbuilder-generators.md). */
export function generate(params = {}, o = {}) {
  const p = {
    type: TYPES.includes(params.type) ? params.type : 'wizard',
    shape: ['round', 'square'].includes(params.shape) ? params.shape : null,
    size: ['S', 'M', 'L'].includes(params.size) ? params.size : 'M',
    floors: Math.max(3, Math.min(5, Math.round(Number(params.floors)) || 4)),
    below: ['none', 'cellar', 'dungeon'].includes(params.below) ? params.below : 'cellar',
    site: ['open', 'yard', 'coast'].includes(params.site) ? params.site : null,
    state: ['intact', 'inhabited', 'abandoned', 'ruined'].includes(params.state) ? params.state : 'intact',
  };
  const seed = (Number(o.seed) || 1) >>> 0;
  let n = 0;
  const uid = o.uid || (() => `t${(n++).toString(36)}`);
  const oo = { ...o, uid, size: o.size || (() => [60, 60]), known: o.known || (() => true) };
  const P = rng((seed * 2654435761 + 4049) >>> 0);
  const shape = p.shape || (p.type === 'bell' ? 'square' : p.type === 'mill' || p.type === 'lighthouse' ? 'round' : P.R() < 0.65 ? 'round' : 'square');
  const site = p.site || (p.type === 'lighthouse' ? 'coast' : p.type === 'watch' ? 'yard' : 'open');
  const N = { S: 18, M: 21, L: 24 }[p.size];
  const W = N * C;
  const H = N * C;
  const K = kit(oo, P, () => [W, H], o.lang);
  const ruined = p.state === 'ruined';
  const lit = p.state === 'intact' || p.state === 'inhabited';

  // --- Maße -------------------------------------------------------------------------------------------------------------
  const D = { S: 6, M: 8, L: 10 }[p.size]; // Außenmaß in Feldern
  const Tb = { S: 1, M: 1.5, L: 1.5 }[p.size] * C; // Mauerstärke unten
  // Mitte auf einem Gitterpunkt; an der Küste etwas zur Landseite hin
  const cx = Math.round(N / 2 + (site === 'coast' ? -2 : P.int(3) - 1)) * C;
  const cy = Math.round(N / 2 + (site === 'coast' ? 0 : P.int(3) - 1)) * C;
  const outerR = () => (D / 2) * C;
  const thickAt = (lv) => Math.max(C, Tb - Math.floor(lv / 2) * HC);
  // Etagen: alle bis auf die oberste sind Räume; die oberste ist das Dach (Plattform, Laterne) – außer bei der Mühle
  let levels = p.floors;
  if (ruined) levels = Math.max(2, levels - 1 - P.int(2)); // oberste Etagen und Dach fehlen
  const hasRoof = !ruined && p.type !== 'mill';
  const rooms = hasRoof ? levels - 1 : levels;
  const prog = programme(p.type, rooms);
  const storey = p.type === 'bell' || p.type === 'mill' ? 12 : 13; // Fuß je Etage
  const ft = (lv) => lv * storey;

  // Treppe: Wendeltreppe an fester Stelle (im Turm oder im Treppentürmchen); Mühle und Glockenturm mit Holztreppen
  const spiralTower = p.type !== 'mill' && p.type !== 'bell';
  // klein und mittel: Treppe im Türmchen (im Turm nähme sie die Mitte ein); groß: an der Wand oder im Türmchen
  const turret = spiralTower && p.type !== 'lighthouse' && (p.size !== 'L' || P.R() < 0.4);
  const dirs = shuffle(P, [0, 90, 180, 270]);
  const sDir = dirs[0]; // Richtung der Treppe vom Mittelpunkt aus
  const doorDir = dirs[1] === (sDir + 180) % 360 ? dirs[2] : dirs[1]; // Eingang, nicht gegenüber der Treppe
  const ux = (d) => Math.round(Math.cos(d * DEG));
  const uy = (d) => Math.round(Math.sin(d * DEG));
  // Treppenmitte: im Türmchen (Innenraum 3 Felder, überlappt den Turm, Mitte auf dem Raster), sonst so weit an der Wand,
  // wie die Wendeltreppe auf jeder Etage in den Raum passt
  const rIn0 = outerR(0) - thickAt(0);
  let sOff = 0;
  if (turret) sOff = Math.floor((rIn0 + 1.5 * C - HC) / C) * C;
  else while ((sOff + HC + C) ** 2 + C * C <= (rIn0 - 6) ** 2) sOff += HC;
  const spiral = [cx + ux(sDir) * sOff, cy + uy(sDir) * sOff];

  // --- Stockwerke -------------------------------------------------------------------------------------------------------
  const ground = newFloor(0);
  const ups = [];
  for (let i = 1; i < levels; i++) ups.push(newFloor(i));
  const lows = p.below !== 'none' ? [newFloor(-1)] : [];
  const floorOf = (lv) => (lv === 0 ? ground : lv > 0 ? ups[lv - 1] : lows[-lv - 1]);
  const G = { p, K, P, cx, cy, W, H, N, lit, ruined, shape, site, spiral, sDir, doorDir, turret, spiralTower, ground, ups, lows, rooms: [], main: [] };

  /** Grundriss einer Etage: Hauptraum (Kreis oder Quadrat) samt Treppentürmchen, mit Mauerstärke. */
  const shell = (lv, opt = {}) => {
    const fl = floorOf(lv);
    const R = outerR(Math.max(0, lv));
    const T = opt.thin ? 0 : opt.thick ?? thickAt(Math.max(0, lv));
    const r = R - (opt.thin ? 0 : T);
    const base = { floor: opt.floor || (lv <= 0 ? 'stone' : 'wood'), ...(T > 0 ? { thick: T } : {}), ...(opt.ruin ? { ruin: true } : {}), ...(opt.extra || {}) };
    const room = K.room(fl, shape === 'round' ? { k: 'circle', cx, cy, r, ...base } : { k: 'rect', x: cx - r, y: cy - r, w: 2 * r, h: 2 * r, ...base });
    let tur = null;
    if (turret && !opt.noTurret) {
      // Treppentürmchen: Innenraum 3 Felder Durchmesser, überlappt den Hauptraum (ein Gebäude), auf jeder Etage gleich
      tur = K.room(fl, { k: 'circle', cx: spiral[0], cy: spiral[1], r: 1.5 * C, floor: base.floor, ...(T > 0 ? { thick: HC } : {}), ...(opt.ruin ? { ruin: true } : {}) });
    }
    G.main[lv] = room;
    return { fl, room, tur, r, R, T };
  };

  // Erdgeschoss
  const levelInfo = [];
  for (let lv = 0; lv < rooms; lv++) {
    const top = lv === rooms - 1;
    const kind = prog[lv];
    const sh = shell(lv, {
      ruin: ruined && top,
      floor: kind === 'cap' ? 'woodDark' : undefined,
      extra: p.type === 'mill' && kind === 'cap' ? { timber: true } : {},
      thick: p.type === 'mill' && kind === 'cap' ? 0 : undefined,
    });
    levelInfo.push({ lv, kind, ...sh });
  }
  // Untergeschoss: im Fels unter dem Turm (dünne Wände)
  if (lows.length) {
    const lf = lows[0];
    const r = outerR(0) - thickAt(0);
    const room = K.room(lf, shape === 'round' ? { k: 'circle', cx, cy, r, floor: 'stone' } : { k: 'rect', x: cx - r, y: cy - r, w: 2 * r, h: 2 * r, floor: 'stone' });
    // die Wendeltreppe im Türmchen reicht bis in den Keller
    if (turret) K.room(lf, { k: 'circle', cx: spiral[0], cy: spiral[1], r: 1.5 * C, floor: 'stone' });
    G.main[-1] = room;
    levelInfo.push({ lv: -1, kind: p.below === 'dungeon' ? 'cells' : p.type === 'watch' ? 'cistern' : 'vault', fl: lf, room, r });
    if (p.below === 'dungeon') dungeonBelow(G, lf, room);
  }

  // --- Treppen und Luken ----------------------------------------------------------------------------------------------
  const linkPairs = [];
  for (let lv = lows.length ? -1 : 0; lv < levels - 1; lv++) linkPairs.push([lv, lv + 1]);
  const [sx, sy] = G.spiral;
  // zweiter Weg: Luke in der Mitte (Glocke, Mühle, Leuchtturm) bzw. Leiter mit Luke gegenüber der Treppe
  const hatchAt = p.type === 'bell' || p.type === 'mill' || p.type === 'lighthouse' ? [cx + (shape === 'round' && p.size !== 'S' ? -HC : 0), cy] : null;
  const ladderDir = (sDir + 180) % 360;
  const rMin = Math.min(...levelInfo.filter((q) => q.lv >= 0).map((q) => q.r));
  const ladderAt = [cx + ux(ladderDir) * Math.max(C, rMin - C) - (uy(ladderDir) ? HC : 0), cy + uy(ladderDir) * Math.max(C, rMin - C) - (ux(ladderDir) ? HC : 0)];
  const woodSide = [0, 1].map((k) => (k ? sDir : (sDir + 180) % 360));
  const lantern = p.type === 'lighthouse' && hasRoof;
  for (const [a, b] of linkPairs) {
    const lo = floorOf(a);
    const hi = floorOf(b);
    if (lantern && b === levels - 1) {
      // Leuchtturm: von der Dienststube führt eine Leiter auf den Umgang (die Laterne steht in der Mitte)
      const rr = levelInfo.find((q) => q.lv === a).r;
      const d = (sDir + 180) * DEG;
      K.link(lo, hi, 'ladder', cx + Math.cos(d) * (rr - 38), cy + Math.sin(d) * (rr - 38), sDir + 270, { v: 0 });
    } else if (spiralTower) K.link(lo, hi, 'spiral', sx, sy, 0, { s: 1, v: 0 });
    else {
      // steile Holztreppe an der Wand, abwechselnd links und rechts
      const d = woodSide[(a + 2) % 2];
      const r = Math.min(levelInfo.find((q) => q.lv === Math.max(0, a))?.r ?? rMin, levelInfo.find((q) => q.lv === b)?.r ?? rMin);
      const off = shape === 'round' ? Math.floor((Math.sqrt(Math.max(0, (r - 6) ** 2 - (1.5 * C) ** 2)) - HC) / HC) * HC : r - HC - 4;
      const x = cx + ux(d) * off + uy(d) * HC * 0.2;
      const y = cy + uy(d) * off + ux(d) * HC * 0.2;
      K.link(lo, hi, 'stairsWood', x, y, d === 0 || d === 180 ? 0 : 90, { va: 0, vb: 1 });
    }
    if (hatchAt && (a >= 0 || p.type !== 'bell') && !(lantern && b === levels - 1)) K.link(lo, hi, p.type === 'bell' ? 'hatch' : 'trapdoor', hatchAt[0], hatchAt[1], 0, { s: p.type === 'bell' ? 0.95 : 0.76, v: 0 });
    else if (!hatchAt && (p.type === 'watch' || (a < 0 && p.type !== 'wizard'))) K.link(lo, hi, 'ladder', ladderAt[0], ladderAt[1], ladderDir + 90, { v: 0 });
  }

  // --- Türen, Scharten, Fenster -----------------------------------------------------------------------------------------
  const onEdge = (room, deg, extra = 0) => (room.k === 'circle' ? [room.cx + Math.cos(deg * DEG) * (room.r + extra), room.cy + Math.sin(deg * DEG) * (room.r + extra), deg * DEG + Math.PI / 2] : [room.x + room.w / 2 + ux(deg) * (room.w / 2 + extra), room.y + room.h / 2 + uy(deg) * (room.h / 2 + extra), ux(deg) ? Math.PI / 2 : 0]);
  const entryLevel = p.type === 'watch' ? Math.min(1, levels - 1) : 0;
  for (const L of levelInfo) {
    if (L.lv < 0) continue;
    const { fl, room } = L;
    // Tür nach draußen (Wachturm: im ersten Stock, Holztreppe außen)
    if (L.lv === entryLevel) {
      const [x, y, a] = onEdge(room, doorDir);
      const w = p.type === 'mill' && L.lv === 0 ? 2 * C : C;
      K.open(fl, w > C ? 'gate' : 'door', x, y, a, w, p.state === 'abandoned' ? {} : { locked: p.type === 'watch' || p.type === 'wizard' });
      // Eingang frei halten: innen und außen ein Feld tief, so breit wie die Tür
      for (const sg of [-1, 1]) K.keep(fl, { x: x + sg * ux(doorDir) * (HC + 4), y: y + sg * uy(doorDir) * (HC + 4), hw: (ux(doorDir) ? HC + 6 : w / 2 + 6), hh: (ux(doorDir) ? w / 2 + 6 : HC + 6), rot: 0 });
    }
    // Fenster: unten Scharten (schmal), oben breiter; nie in Richtung der Treppe und der Tür
    const top = L.lv === rooms - 1;
    const nWin = p.type === 'bell' && L.kind === 'belfry' ? 4 : L.lv === 0 ? 2 : 3;
    const angs = shuffle(P, [45, 135, 225, 315, 0, 90, 180, 270].filter((d) => d !== sDir && !(L.lv === entryLevel && d === doorDir) && (room.k === 'circle' || d % 90 === 0)));
    if (L.kind === 'summoning') continue; // ohne Fenster
    for (const d of angs.slice(0, nWin)) {
      const [x, y, a] = onEdge(room, d);
      K.open(fl, 'window', x, y, a, L.lv === 0 ? 28 : top || p.type === 'bell' ? 56 : 42);
    }
  }
  // Wachturm: Holztreppe außen zum Eingang im ersten Stock, oben ein Podest
  if (p.type === 'watch' && levels > 1) outerStair(G, floorOf(1), outerR(1));
  // Verborgener Weg: Geheimtür im Keller (Zauberturm, Kerker) – siehe dungeonBelow

  // --- Einrichtung ----------------------------------------------------------------------------------------------------
  for (const L of levelInfo) {
    // Treppen, Luken und die Fläche davor freihalten
    const name = furnish({ K, P, fl: L.fl, room: L.room, kind: L.lv < 0 && p.state === 'inhabited' ? 'lair' : L.kind, state: p.state, lit: lit && (L.lv < 0 || L.lv > 0 || p.type !== 'mill') });
    const [lx, ly] = L.room.k === 'circle' ? [L.room.cx, L.room.cy - L.room.r * 0.55] : [L.room.x + L.room.w / 2, L.room.y + L.room.h * 0.22];
    K.label(L.fl, lx, ly, L.lv > 0 ? `${name} (+${ft(L.lv)} ft)` : L.lv < 0 ? `${name} (−${storey} ft)` : name);
  }
  // Zauberturm: Teleportkreise zwischen Eingangshalle und oberster Etage
  if (p.type === 'wizard' && rooms > 1) {
    const top = levelInfo.find((q) => q.lv === rooms - 1);
    const bot = levelInfo.find((q) => q.lv === 0);
    const gl = [bot, top].map((q) => K.tryPut(q.fl, 'glyph', wallSpots(P, q.room, 70, 20, 70), { in: q.room, m: 6, flat: true, clear: true, v: 3 }));
    if (gl[0] && gl[1]) for (const [q, g] of [[bot, gl[0]], [top, gl[1]]]) K.label(q.fl, g.x, g.y + 50, q === bot ? K.t('Teleport circle (to the top floor)', 'Teleportkreis (zur obersten Etage)') : K.t('Teleport circle (to the entrance hall)', 'Teleportkreis (zur Eingangshalle)'));
  }

  // --- Dach -------------------------------------------------------------------------------------------------------------
  if (hasRoof) roof(G, ups[levels - 2], levels - 1, outerR(levels - 1), ft(levels - 1));
  if (p.type === 'mill') millCap(G, levels - 1 > 0 ? ups[levels - 2] : ground, levels - 1);
  if (ruined) ruin(G, levelInfo, levels);

  // --- Umgebung --------------------------------------------------------------------------------------------------------
  const scene = newScene(N, N, site === 'coast' ? 'meadow' : p.type === 'wizard' && P.R() < 0.4 ? 'magic' : P.pick(['meadow', 'meadow', 'shire']));
  scene.seed = seed;
  surroundings(G, scene);

  // zum Schluss: was im Weg steht, fällt weg (vor Türen, auf Treppen, quer über Wänden, übereinander)
  K.tidy([ground, ...ups, ...lows]);
  // Szene zusammensetzen
  const lists = (fl, cave = false) => ({ rooms: fl.rooms, walls: fl.walls, openings: fl.openings, objects: fl.objects, labels: fl.labels, ...(cave ? { cave: fl.cave } : {}) });
  for (const k of ['rooms', 'walls', 'openings', 'objects', 'labels']) scene[k].push(...ground[k]);
  if (ups.length) scene.uppers = ups.map((f) => lists(f));
  if (lows.length) scene.lowers = lows.map((f) => lists(f, true));
  if (p.state !== 'intact' || p.type === 'lighthouse') scene.time = p.type === 'lighthouse' && lit ? 'evening' : undefined;
  if (!scene.time) delete scene.time;
  // zufällig gedreht (Küste und Weg drehen mit)
  const [W2, H2] = rotateScene(scene, P.int(4), W, H);
  scene.cols = Math.round(W2 / C);
  scene.rows = Math.round(H2 / C);
  return { scene, rooms: [] };
}

/** Holztreppe außen an der Turmwand zum Eingang im ersten Stock, oben ein Podest mit Geländer (Wachturm). */
function outerStair(G, up, R) {
  const { K, cx, cy, doorDir, ground } = G;
  const ux = Math.round(Math.cos(doorDir * DEG));
  const uy = Math.round(Math.sin(doorDir * DEG));
  // Podest 2 × 2 vor der Tür, Treppe (3 Felder) seitlich davon die Wand entlang
  // das Podest reicht ein halbes Feld ins Mauerwerk; in seiner Brüstung eine Lücke vor der Tür
  const px = cx + ux * (R + HC);
  const py = cy + uy * (R + HC);
  const land = K.room(up, { k: 'rect', x: Math.round(px - C), y: Math.round(py - C), w: 2 * C, h: 2 * C, floor: 'woodLight', wall: 'rail' });
  K.open(up, 'gap', cx + ux * (R - HC), cy + uy * (R - HC), ux ? Math.PI / 2 : 0, C);
  // Seite der Treppe: rechtwinklig zur Türrichtung
  const side = [-uy, ux];
  const sx = px + side[0] * 2.5 * C;
  const sy = py + side[1] * 2.5 * C;
  const rot = side[0] > 0 ? 270 : side[0] < 0 ? 90 : side[1] > 0 ? 0 : 180;
  // oben (Bildoberkante) liegt am Podest
  const sr = (rot + 180) % 360;
  K.room(up, side[0] ? { k: 'rect', x: Math.round(Math.min(px + side[0] * C, sx + side[0] * 1.5 * C)), y: Math.round(py - HC), w: 3 * C, h: C, floor: 'woodLight', wall: 'rail' } : { k: 'rect', x: Math.round(px - HC), y: Math.round(Math.min(py + side[1] * C, sy + side[1] * 1.5 * C)), w: C, h: 3 * C, floor: 'woodLight', wall: 'rail' });
  K.link(ground, up, 'stairsWood', sx, sy, sr, { va: 0, vb: 1, s: 1 });
  K.label(ground, sx + side[0] * 0.2 * C, sy + side[1] * 0.2 * C + 2 * C, K.t('Wooden stair to the entrance (+13 ft)', 'Holztreppe zum Eingang (+13 ft)'));
  void land;
}

/** Dach: Plattform mit Zinnen, Leuchtfeuer, Laterne mit Umgang oder offene Glockenplattform. */
function roof(G, fl, lv, R, height) {
  const { K, P, p, cx, cy, shape, turret } = G;
  const r = R - 4;
  const name = (en, de) => K.label(fl, cx, cy - r * 0.62, `${K.t(en, de)} (+${height} ft)`);
  if (p.type === 'lighthouse') {
    // Umgang (Brüstung) rund um den Laternenraum; Laterne verglast, mit vielen Fenstern
    const gal = K.room(fl, { k: 'circle', cx, cy, r, floor: 'stone', wall: 'rail', mat: 'stone' });
    const below = G.main[lv - 1];
    const lr = Math.max(105, (below.r ?? below.w / 2) - 75);
    const lan = K.room(fl, { k: 'circle', cx, cy, r: lr, floor: 'stone' });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 360 + 22.5;
      if (Math.abs(((a - G.sDir + 540) % 360) - 180) < 30) continue;
      K.open(fl, 'window', cx + Math.cos(a * DEG) * lr, cy + Math.sin(a * DEG) * lr, a * DEG + Math.PI / 2, 46);
    }
    const da = G.sDir * DEG + Math.PI;
    K.open(fl, 'door', cx + Math.cos(da) * lr, cy + Math.sin(da) * lr, da + Math.PI / 2, C);
    K.put(fl, 'lighthouseLamp', cx, cy, 0, { force: true, s: Math.min(1, (lr * 2 - 70) / 210) });
    name('Lantern and gallery', 'Laterne und Umgang');
    void gal;
    return;
  }
  const plain = p.type === 'bell';
  const room = K.room(fl, shape === 'round' ? { k: 'circle', cx, cy, r, floor: 'stone', wall: 'rail', mat: 'stone', ...(plain ? {} : { cren: true }) } : { k: 'rect', x: cx - r, y: cy - r, w: 2 * r, h: 2 * r, floor: 'stone', wall: 'rail', mat: 'stone', ...(plain ? {} : { cren: true }) });
  if (turret) {
    const [tx, ty] = G.spiral;
    K.room(fl, { k: 'circle', cx: tx, cy: ty, r: 1.5 * C + HC - 4, floor: 'stone', wall: 'rail', mat: 'stone', ...(plain ? {} : { cren: true }) });
  }
  if (p.type === 'watch') {
    K.tryPut(fl, 'beacon', midSpots(P, room, r - 110), { in: room, m: 30 });
    K.tryPut(fl, 'ballista', wallSpots(P, room, 150, 15, 150), { in: room, m: 24 });
    if (G.lit) K.tryPut(fl, 'torch', wallSpots(P, room, 54, 15, 54), { in: room, m: 22 });
    K.tryPut(fl, 'ammoPile', wallSpots(P, room, 70, 15, 70), { in: room, m: 24 });
    name('Roof platform', 'Dachplattform');
  } else if (p.type === 'wizard') {
    K.tryPut(fl, 'orrery', midSpots(P, room, r - 100), { in: room, m: 30 });
    K.tryPut(fl, 'telescope', wallSpots(P, room, 140, 15, 70), { in: room, m: 30 });
    K.tryPut(fl, 'chair', wallSpots(P, room, 40, 15, 40), { in: room, m: 30 });
    K.tryPut(fl, 'chest', wallSpots(P, room, 46, 15, 66), { in: room, m: 30 });
    name('Observatory roof', 'Sternwarte auf dem Dach');
  } else {
    // Glockenturm: offene Plattform über der Glockenstube
    K.tryPut(fl, 'bell', midSpots(P, room, r - 90), { in: room, m: 30 });
    name('Bell platform', 'Glockenplattform');
  }
}

/** Mühlenhaube: Flügel außen, Umgang (Reffbühne) in halber Höhe. */
function millCap(G, fl, lv) {
  const { K, P, cx, cy, ups } = G;
  // Flügel an der Front der Haube, weit über den Turm hinaus (von oben als Kreuz)
  const d = P.pick([0, 90, 180, 270].filter((q) => q !== G.doorDir));
  const R = G.main[lv]?.r || 3 * C;
  K.put(fl, 'millSails', cx + Math.cos(d * DEG) * (R + 30), cy + Math.sin(d * DEG) * (R + 30), d + 45, { force: true, ghost: true, s: Math.max(1, (R * 1.7) / 280) });
  // Reffbühne: hölzerner Umgang auf mittlerer Höhe
  const mid = ups[Math.max(0, Math.floor((lv - 1) / 2))];
  if (mid && lv > 1) {
    const mr = G.main[mid.level];
    const R = (mr.r ?? mr.w / 2) + (mr.thick || 0);
    // vor den Turmraum in die Liste, damit dessen Boden über dem Umgang liegt
    mid.rooms.unshift({ id: K.uid(), k: 'circle', cx, cy, r: R + C, floor: 'woodLight', wall: 'rail' });
    const [x, y, a] = [cx + Math.cos(G.doorDir * DEG) * (mr.r ?? mr.w / 2), cy + Math.sin(G.doorDir * DEG) * (mr.r ?? mr.w / 2), mr.r ? G.doorDir * DEG + Math.PI / 2 : Math.round(Math.cos(G.doorDir * DEG)) ? Math.PI / 2 : 0];
    K.open(mid, 'door', x, y, a, C);
    K.label(mid, cx, cy + R + HC, K.t('Reefing stage', 'Reffbühne'));
  }
}

/** Verfall: eingebrochene Böden (darunter Schutt), Schutt auf der Treppe, Nester oben. */
function ruin(G, info, levels) {
  const { K, P, cx, cy } = G;
  for (const L of info) {
    if (L.lv <= 0) continue;
    const room = L.room;
    const holes = 1 + P.int(L.lv === levels - 1 ? 3 : 2);
    for (let i = 0; i < holes; i++) {
      const spots = shuffle(P, Array.from({ length: 16 }, (_, k) => {
        const a = (k / 16) * 360;
        const rr = (room.r || room.w / 2) * P.rnd(0.15, 0.55);
        return [cx + Math.cos(a * DEG) * rr, cy + Math.sin(a * DEG) * rr, P.rnd(0, 360)];
      }));
      const h = K.tryPut(L.fl, 'floorHole', spots, { in: room, m: 20, flat: false, s: P.rnd(0.85, 1.25) });
      if (h) {
        // darunter: Schutt und Balken genau unter dem Loch
        const below = L.lv === 1 ? G.ground : G.ups[L.lv - 2];
        K.put(below, 'rubbleHeap', h.x, h.y, P.rnd(0, 360), { force: true, s: h.s * 0.85 });
        K.put(below, 'rnBeam', h.x + P.rnd(-20, 20), h.y + P.rnd(-20, 20), P.rnd(0, 360), { force: true });
      }
    }
    if (L.lv === levels - 1) {
      K.scatter(L.fl, 'rnNest', room, { m: 20 });
      K.scatter(L.fl, 'mossPatch', room, { m: 10, flat: true });
      K.label(L.fl, cx, cy + (room.r || room.h / 2) * 0.82, K.t('Open to the sky – upper floors collapsed', 'Offen – die oberen Etagen sind eingestürzt'));
    }
  }
  // Wendeltreppe: auf einer Etage zur Hälfte verschüttet (Lücke zum Springen)
  const mid = info.find((q) => q.lv === 1);
  const st = mid && (G.spiralTower ? mid.fl.objects.find((q) => q.t === 'spiral') : mid.fl.objects.find((q) => q.t === 'stairsWood'));
  if (st) {
    K.put(mid.fl, 'rnRubble', st.x + 20, st.y - 10, P.rnd(0, 360), { force: true, s: 0.8 });
    K.label(mid.fl, st.x, st.y + 80, K.t('Stair broken (2-square gap, DC 10 jump)', 'Treppe gebrochen (Lücke 2 Felder, Sprung SG 10)'));
  }
}

/** Kerker unter dem Turm: Wachstube im Turmfuß, Gang mit Zellen, Fluchttunnel mit Geheimtür. */
function dungeonBelow(G, lf, room) {
  const { K, P, cx, cy, shape } = G;
  const r = room.r || room.w / 2;
  // Gang zur Seite mit dem meisten Platz bis zum Kartenrand (nicht zur Treppe, an der Küste nicht zum Meer), Zellen
  // beiderseits; der Gang ist so lang, wie Platz ist (dahinter noch der Fluchttunnel)
  const room0 = (q) => (q === 0 ? G.W - cx : q === 180 ? cx : q === 90 ? G.H - cy : cy);
  const dirs = shuffle(P, [90, 180, 270, 0].map((q) => (G.sDir + q) % 360).filter((q) => q !== G.sDir && !(G.site === 'coast' && q === 0)));
  const d = dirs.reduce((a, b) => (room0(b) > room0(a) + 1 ? b : a));
  const ux = Math.round(Math.cos(d * DEG));
  const uy = Math.round(Math.sin(d * DEG));
  const len = Math.max(3, Math.min(7, Math.floor((room0(d) - r - 3 * C) / C))) * C;
  const nCells = Math.max(1, Math.floor((len - C) / (2 * C)));
  const x0 = cx + ux * (r - 4);
  const y0 = cy + uy * (r - 4);
  const corr = ux ? { k: 'rect', x: Math.round(ux > 0 ? x0 : x0 - len), y: Math.round(cy - HC), w: len, h: C, floor: 'stone' } : { k: 'rect', x: Math.round(cx - HC), y: Math.round(uy > 0 ? y0 : y0 - len), w: C, h: len, floor: 'stone' };
  K.room(lf, corr);
  const [ex, ey] = shape === 'round' ? [cx + ux * r, cy + uy * r] : [cx + ux * r, cy + uy * r];
  K.open(lf, 'door', ex, ey, ux ? Math.PI / 2 : 0, C, { locked: true });
  // Gang und Turmfuß verschmelzen sonst zu einem Raum: die Tür sitzt in einer kurzen Wand quer zum Gang
  K.wall(lf, ux ? { x1: ex, y1: corr.y, x2: ex, y2: corr.y + C, kind: 'stone' } : { x1: corr.x, y1: ey, x2: corr.x + C, y2: ey, kind: 'stone' });
  const cells = [];
  for (let k = 0; k < nCells; k++) {
    for (const s of [-1, 1]) {
      const along = (r + C + k * 2 * C) - 4;
      const c = ux ? { k: 'rect', x: Math.round(cx + ux * along - (ux > 0 ? 0 : 2 * C)), y: Math.round(cy + s * HC + (s > 0 ? 0 : -2 * C)), w: 2 * C, h: 2 * C, floor: 'stone' } : { k: 'rect', x: Math.round(cx + s * HC + (s > 0 ? 0 : -2 * C)), y: Math.round(cy + uy * along - (uy > 0 ? 0 : 2 * C)), w: 2 * C, h: 2 * C, floor: 'stone' };
      if (P.R() < 0.25 && cells.length >= 2) continue;
      K.room(lf, c);
      cells.push(c);
      // Trennwände zum Gang und zu den Nachbarzellen (aneinanderstoßende Räume verschmelzen sonst)
      const e = ux ? (s > 0 ? c.y : c.y + c.h) : s > 0 ? c.x : c.x + c.w;
      K.wall(lf, ux ? { x1: c.x, y1: e, x2: c.x + c.w, y2: e, kind: 'stone' } : { x1: e, y1: c.y, x2: e, y2: c.y + c.h, kind: 'stone' });
      for (const q of [0, 1]) K.wall(lf, ux ? { x1: c.x + q * c.w, y1: c.y, x2: c.x + q * c.w, y2: c.y + c.h, kind: 'stone' } : { x1: c.x, y1: c.y + q * c.h, x2: c.x + c.w, y2: c.y + q * c.h, kind: 'stone' });
      const dx = ux ? c.x + C : cx + s * HC;
      const dy = ux ? cy + s * HC : c.y + C;
      K.open(lf, 'door', dx, dy, ux ? 0 : Math.PI / 2, C, { locked: true });
      K.put(lf, 'chains', c.x + C, c.y + C, P.rnd(0, 360), { force: true, flat: true });
      if (P.R() < 0.5) K.put(lf, 'bones', c.x + C + P.rnd(-20, 20), c.y + C + P.rnd(-20, 20), P.rnd(0, 360), { force: true, flat: true });
    }
  }
  K.label(lf, ux ? cx + ux * (r + 3.5 * C) : cx, ux ? cy : cy + uy * (r + 3.5 * C), K.t('Cells', 'Zellen'));
  // Fluchttunnel am Ende des Gangs, hinter einer Geheimtür, bis zum Kartenrand
  const endX = ux ? (ux > 0 ? corr.x + corr.w : corr.x) : cx;
  const endY = ux ? cy : uy > 0 ? corr.y + corr.h : corr.y;
  const pts = [];
  for (let k = 0; k <= 12; k++) {
    const x = endX + ux * (k * 1.3 * C + 30) + (uy ? Math.sin(k * 0.7) * 40 : 0);
    const y = endY + uy * (k * 1.3 * C + 30) + (ux ? Math.sin(k * 0.7) * 40 : 0);
    if (x < 30 || y < 30 || x > G.W - 30 || y > G.H - 30) break;
    pts.push([x, y]);
  }
  // Geheimtür und Tunnel nur, wenn der Tunnel bis an den Kartenrand reicht
  if (pts.length > 1) {
    K.open(lf, 'secret', endX, endY, ux ? Math.PI / 2 : 0, C);
    // bis über den Rand hinaus (der Tunnel führt weiter)
    pts.push([pts.at(-1)[0] + ux * 1.5 * C, pts.at(-1)[1] + uy * 1.5 * C]);
    lf.cave.push(brush(48, pts));
    const [lx, ly] = pts.at(-3) || pts[0];
    K.label(lf, lx, ly, K.t('Escape tunnel', 'Fluchttunnel'));
  }
  void box;
}

/**
 * Hof- bzw. Kirchhofmauer um den Turm: ein Vieleck mit fünf bis sieben ungleichen Seiten (Abstand zum Turm zwischen r0
 * und r1, in der Karte), eine Seite gern gebogen; Palisaden und Zäune etwas krumm. Das Tor liegt mitten auf der
 * Seite, die der Weg kreuzt. Liefert die Ecken (für Prüfungen „im Hof“).
 */
function enclosure(G, r0, r1, kind) {
  const { K, P, cx, cy, W, H, doorDir } = G;
  const n = 5 + P.int(3);
  const step = 360 / n;
  // die Seite mit dem Tor liegt quer zum Weg: ihre Ecken beiderseits der Wegrichtung
  const angs = Array.from({ length: n }, (_, i) => doorDir + step / 2 + i * step + (i && i < n - 1 ? P.rnd(-0.22, 0.22) * step : P.rnd(-0.06, 0.06) * step));
  const m = 0.8 * C;
  const pts = angs.map((a, i) => {
    // die beiden Torecken im gleichen Abstand (das Tor sitzt sonst schief)
    const r = i === 0 || i === n - 1 ? (r0 + r1) / 2 : P.rnd(r0, r1);
    // an der Küste bleibt die Mauer an Land (Steg und Ufer frei)
    const xr = G.site === 'coast' ? W - 7 * C : W - m;
    return [Math.round(Math.max(m, Math.min(xr, cx + Math.cos(a * DEG) * r))), Math.round(Math.max(m, Math.min(H - m, cy + Math.sin(a * DEG) * r)))];
  });
  // Torseite: von der letzten zur ersten Ecke (um die Wegrichtung herum)
  const curved = 1 + P.int(n - 2);
  const palisade = kind === 'palisade';
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const gateSide = i === n - 1;
    // nach außen gewölbt (die Ecken laufen im Uhrzeigersinn, links ist innen), Palisade krumm in beide Richtungen
    const bend = gateSide ? 0 : i === curved && !palisade ? -Math.round(L * P.rnd(0.16, 0.28)) : palisade ? Math.round(L * P.rnd(-0.05, 0.05)) : 0;
    K.wall(G.ground, { x1: a[0], y1: a[1], x2: b[0], y2: b[1], kind, ...(Math.abs(bend) >= 4 ? { bend } : {}) });
  }
  const [a, b] = [pts[n - 1], pts[0]];
  K.open(G.ground, 'gate', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.atan2(b[1] - a[1], b[0] - a[0]), 2 * C);
  return pts;
}

/** Umgebung des Turms: Weg zur Tür, Hof, Küste, Felder, Friedhof, Garten; beim Verfall ein Schuttkegel. */
function surroundings(G, scene) {
  const { K, P, p, cx, cy, W, H, ground, site, doorDir } = G;
  const R = (({ S: 6, M: 8, L: 10 })[p.size] / 2) * C;
  const ux = Math.round(Math.cos(doorDir * DEG));
  const uy = Math.round(Math.sin(doorDir * DEG));
  // Küste: Meer auf der Seite gegenüber, Klippe (Plateau) unter dem Turm
  if (site === 'coast') {
    const sea = [];
    for (let y = -200; y <= H + 200; y += 140) sea.push([W - 3 * C + Math.sin(y / 260) * 90 + P.rnd(-30, 30), y]);
    scene.water.push(brush(5 * C, sea));
    scene.water.push(brush(9 * C, sea.map(([x, y]) => [x + 6 * C, y])));
    scene.high.push({ k: 'brush', r: R + 3 * C, pts: [[cx, cy], [cx + 2 * C, cy + C], [cx - C, cy + 2 * C]], lvl: 1 });
    // Haus des Wärters (der Steg kommt zum Schluss, wo er keine Mauer kreuzt)
    // Haus des Wärters (beim Leuchtturm) landeinwärts unter dem Turm (im engeren Ausschnitt so weit herein, wie nötig)
    const hx = cx - 5 * C;
    const hy = Math.min(cy + R + 3 * C, H - 3.6 * C);
    if (p.type === 'lighthouse' && hy >= cy + R + 1.2 * C && hx >= 0.4 * C) {
      const hut = K.room(ground, { k: 'rect', x: hx, y: hy, w: 4 * C, h: 3 * C, floor: 'wood' });
      K.open(ground, 'door', hx + 2 * C, hy, 0, C);
      K.open(ground, 'window', hx, hy + 1.5 * C, Math.PI / 2, 42);
      K.tryPut(ground, 'bed', [[hx + 3.4 * C, hy + 1.6 * C, 90]], { in: hut });
      K.tryPut(ground, 'stove', [[hx + 1.2 * C, hy + 2.5 * C, 180]], { in: hut });
      K.label(ground, hx + 2 * C, hy + 1.5 * C, K.t("Keeper's cottage", 'Haus des Wärters'));
    }
  }
  // Weg von der Tür (bzw. der Außentreppe) zum Kartenrand
  const door = [cx + ux * (R + C), cy + uy * (R + C)];
  const pts = [door];
  let [x, y] = door;
  for (let k = 0; k < 40; k++) {
    x += ux * 1.5 * C + (uy ? P.rnd(-30, 30) : 0);
    y += uy * 1.5 * C + (ux ? P.rnd(-30, 30) : 0);
    pts.push([x, y]);
    if (x < -C || y < -C || x > W + C || y > H + C) break;
  }
  scene.paths.push(brush(46, pts));
  // Hof mit Palisade (Wachturm) bzw. niedriger Mauer
  if (site === 'yard') {
    const kind = p.type === 'watch' ? 'palisade' : 'stone';
    const poly = enclosure(G, R + 3.2 * C, R + 5.2 * C, kind);
    const tower = box(cx - R - 20, cy - R - 20, 2 * R + 40, 2 * R + 40);
    const pathBox = { x: door[0], y: door[1], hw: Math.abs(ux) * 3 * C + C, hh: Math.abs(uy) * 3 * C + C, rot: 0 };
    // beim Zauberturm bleibt hinter dem Turm Platz für den Steinkreis
    const circle = p.type === 'wizard' ? [box(cx - ux * (R + 2.3 * C) - 1.9 * C, cy - uy * (R + 2.3 * C) - 1.9 * C, 3.8 * C, 3.8 * C)] : [];
    // Gegenstände im Hof: im Vieleck, nicht an der Mauer, nicht auf dem Weg
    const xs = poly.map((q) => q[0]);
    const ys = poly.map((q) => q[1]);
    for (const t of ['well', 'leanTo', 'logPile', 'cart', 'chickens', 'trough', 'hay', 'targetButt']) {
      for (let k = 0; k < 30; k++) {
        const x = Math.min(...xs) + P.R() * (Math.max(...xs) - Math.min(...xs));
        const y = Math.min(...ys) + P.R() * (Math.max(...ys) - Math.min(...ys));
        if (!inPoly(poly, x, y) || polyDist(poly, x, y) < 1.1 * C) continue;
        if (K.put(ground, t, x, y, P.pick([0, 90, 180, 270]) + P.rnd(-12, 12), { avoid: [tower, pathBox, ...circle] })) break;
      }
    }
    const lx = cx - ux * (R + 1.6 * C) + uy * 1.5 * C;
    const ly = cy - uy * (R + 1.6 * C) + ux * 1.5 * C;
    K.label(ground, lx, ly, K.t('Yard', 'Hof'));
  }
  // Mühle: Felder rundum, Säcke und Karren vor dem Tor
  if (p.type === 'mill') {
    // Äcker in Streifen beiderseits des Wegs (quer zu ihm), außerhalb eines Rings um die Mühle, je Streifen zwei Äcker
    const m = R + 2 * C;
    const j = () => P.rnd(-14, 14);
    const bands = ux ? [[0.4 * C, 0.4 * C, W - 0.4 * C, cy - m], [0.4 * C, cy + m, W - 0.4 * C, H - 0.4 * C]] : [[0.4 * C, 0.4 * C, cx - m, H - 0.4 * C], [cx + m, 0.4 * C, W - 0.4 * C, H - 0.4 * C]];
    for (const [ax, ay, bx, by] of bands) {
      if (bx - ax < 3 * C || by - ay < 3 * C) continue;
      // längs geteilt, mit einem Feldweg dazwischen
      const cut = (ux ? ax + bx : ay + by) / 2 + P.rnd(-2, 2) * C;
      const parts = ux ? [[ax, ay, cut - 0.3 * C, by], [cut + 0.3 * C, ay, bx, by]] : [[ax, ay, bx, cut - 0.3 * C], [ax, cut + 0.3 * C, bx, by]];
      for (const [px0, py0, px1, py1] of parts) {
        scene.fields.push({ id: K.uid(), pts: [[px0 + j(), py0 + j()], [px1 + j(), py0 + j()], [px1 + j(), py1 + j()], [px0 + j(), py1 + j()]].map(([a2, b2]) => [Math.round(a2), Math.round(b2)]), crop: P.pick(['grain', 'grain', 'young', 'fallow', 'plowed']), border: P.pick(['none', 'none', 'hedge']), seed: P.int(1e6) });
      }
      if (P.R() < 0.6) K.put(ground, 'scarecrow', (ax + bx) / 2 + P.rnd(-2, 2) * C, (ay + by) / 2 + P.rnd(-30, 30), P.rnd(0, 360), {});
    }
    K.tryPut(ground, 'haystack', [[cx - ux * (R + 1.5 * C) + uy * C, cy - uy * (R + 1.5 * C) + ux * C, 0]], {});
    // Scheune neben dem Weg
    const side = [-uy, ux];
    K.tryPut(ground, 'barn', [2.5, 3.5].map((k) => [cx + ux * (R + 3 * C) + side[0] * k * C, cy + uy * (R + 3 * C) + side[1] * k * C, doorDir + 90]), {});
    K.tryPut(ground, 'cart', [[door[0] + uy * 2 * C, door[1] + ux * 2 * C, doorDir]], {});
    for (let i = 0; i < 4; i++) K.put(ground, 'sack', door[0] + uy * (1 + i * 0.4) * C - ux * 20, door[1] + ux * (1 + i * 0.4) * C - uy * 20, P.rnd(0, 360), {});
  }
  // Glockenturm: Kirchhof mit Gräbern
  if (p.type === 'bell') {
    // Kirchhofmauer (niedrig, Stein, unregelmäßig) mit Tor am Weg, Eibe und Bank
    const yardPoly = enclosure(G, R + 5 * C, R + 7 * C, 'stone');
    const back = [-ux, -uy];
    K.tryPut(ground, 'yew', [[cx + back[0] * (R + 3 * C) + back[1] * 3 * C, cy + back[1] * (R + 3 * C) + back[0] * 3 * C, 0], [cx + back[0] * (R + 3 * C) - back[1] * 3 * C, cy + back[1] * (R + 3 * C) - back[0] * 3 * C, 0]], {});
    K.tryPut(ground, 'bench', [[door[0] + uy * 1.6 * C + ux * C, door[1] + ux * 1.6 * C + uy * C, doorDir + 90]], {});
    K.label(ground, cx - ux * (R + 2.2 * C) + uy * 2.5 * C, cy - uy * (R + 2.2 * C) + ux * 2.5 * C, K.t('Churchyard', 'Kirchhof'));
    // Gräber in lockeren Reihen, Kopf nach Westen, nicht auf dem Weg
    const avoid = [{ x: door[0] + ux * 4 * C, y: door[1] + uy * 4 * C, hw: C + Math.abs(ux) * 5 * C, hh: C + Math.abs(uy) * 5 * C, rot: 0 }, box(cx - R - C, cy - R - C, 2 * R + 2 * C, 2 * R + 2 * C)];
    for (let gy = cy - R - 5 * C; gy <= cy + R + 5 * C; gy += 2.6 * C) {
      for (let gx = cx - R - 6 * C; gx <= cx + R + 6 * C; gx += 1.4 * C) {
        if (P.R() < 0.3 || !inPoly(yardPoly, gx, gy) || polyDist(yardPoly, gx, gy) < 0.8 * C) continue;
        K.put(ground, 'gravestone', gx + P.rnd(-8, 8), gy + P.rnd(-10, 10), 270 + P.rnd(-6, 6), { avoid, s: P.rnd(0.85, 1) });
      }
    }
  }
  // Zauberturm: Steinkreis oder Garten
  if (p.type === 'wizard') {
    const a = ((doorDir + 180) * DEG);
    // im Hof enger hinter dem Turm (sonst schnitte die Hofmauer den Kreis)
    const inYard = site === 'yard';
    const sd = R + (inYard ? 2.3 : 4) * C;
    const sr = (inYard ? 1.15 : 1.6) * C;
    const sx = cx + Math.cos(a) * sd;
    const sy = cy + Math.sin(a) * sd;
    for (let i = 0; i < 6; i++) K.put(ground, 'runestone', sx + Math.cos(i * 1.047) * sr, sy + Math.sin(i * 1.047) * sr, i * 60, inYard ? { s: 0.8 } : {});
    K.put(ground, 'glyph', sx, sy, 0, { flat: true });
    // Kräutergarten seitlich vom Weg (Beete mit Hecke), Blumen, ein Schuppen
    // Kräutergarten (Beete mit Hecke) neben dem Turm, nicht auf dem Weg, nicht über Mauern; daneben ein Schuppen
    const gw = 4 * C;
    const gh = 3 * C;
    const pathBox = { x: cx + ux * (R + 5 * C), y: cy + uy * (R + 5 * C), hw: C + Math.abs(ux) * 5 * C, hh: C + Math.abs(uy) * 5 * C, rot: 0 };
    let bed = null;
    for (const [sa, d] of shuffle(P, [[1, 1.2], [-1, 1.2], [1, 2.5], [-1, 2.5], [0, 1.5]]).map(([k, d]) => [k, d])) {
      const dir = sa === 0 ? [-ux, -uy] : [uy * sa, ux * sa];
      const mx = cx + dir[0] * (R + d * C + gw / 2);
      const my = cy + dir[1] * (R + d * C + gh / 2);
      const q = box(mx - gw / 2, my - gh / 2, gw, gh);
      if (mx - gw / 2 < 0.4 * C || my - gh / 2 < 0.4 * C || mx + gw / 2 > W - 0.4 * C || my + gh / 2 > H - 0.4 * C) continue;
      if (!K.fits(ground, q, { avoid: [pathBox] })) continue;
      bed = [mx - gw / 2, my - gh / 2];
      break;
    }
    if (bed) {
      const [ax, ay] = bed;
      scene.fields.push({ id: K.uid(), pts: [[ax, ay], [ax + gw, ay], [ax + gw, ay + gh], [ax, ay + gh]].map(([a, b]) => [Math.round(a), Math.round(b)]), crop: 'beds', border: 'hedge', seed: P.int(1e6) });
      K.keep(ground, ax, ay, gw, gh);
      K.tryPut(ground, 'leanTo', [[ax + gw + 1.2 * C, ay + C, 90], [ax - 1.2 * C, ay + C, 270], [ax + gw / 2, ay - 1.2 * C, 0]], {});
    }
    for (let i = 0; i < 4; i++) K.put(ground, 'flowers', cx + Math.cos(i * 1.7 + 0.4) * (R + 1.1 * C), cy + Math.sin(i * 1.7 + 0.4) * (R + 1.1 * C), P.rnd(0, 360), { flat: true });
  }
  // Leuchtturm: Felsen am Ufer
  if (site === 'coast') {
    K.tryPut(ground, 'pier', [4, 6, 2, -3, -5, 8].map((k) => [W - 5 * C, cy + k * C, 90]), { s: 1.2, keepIt: true });
    for (let i = 0; i < 8; i++) K.put(ground, 'rock', W - P.rnd(3, 8) * C, P.rnd(C, H - C), 0, { s: P.rnd(0.8, 1.6) });
    K.tryPut(ground, 'boat', [[W - 4.2 * C, cy + 6 * C, 80], [W - 4.2 * C, cy - 3 * C, 100]], {});
    K.tryPut(ground, 'net', [[W - 6.5 * C, cy + 5 * C, 20], [W - 6.5 * C, cy + 2.5 * C, 0]], {});
    K.tryPut(ground, 'anchor', [[W - 6.5 * C, cy + 7 * C, 30]], {});
  }
  // Verfall: Schuttkegel am Fuß, Bewuchs
  if (G.ruined || p.state === 'abandoned') {
    for (let i = 0; i < (G.ruined ? 10 : 3); i++) {
      const a = P.rnd(0, 6.283);
      const rr = P.rnd(R + 10, R + 2.2 * C);
      K.put(ground, P.pick(['rubbleHeap', 'rnRubble', 'rnRubble', 'rnBeam']), cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, P.rnd(0, 360), {});
    }
    scene.grounds.push(brush(R + 2 * C, [[cx, cy]], { g: 'ruin' }));
  }
  // Bäume und Büsche abseits (Füllbereiche füllt der Kartenbauer)
  const kinds = site === 'coast' ? ['bushes', 'rocks'] : p.type === 'wizard' ? ['trees', 'mixed', 'bushes'] : p.type === 'mill' ? ['bushes', 'mixed'] : ['trees', 'mixed', 'bushes', 'rocks'];
  const corners = shuffle(P, [[0, 0], [W, 0], [0, H], [W, H]]).filter(([fx, fy]) => !(site === 'coast' && fx > 0) && !((ux && Math.sign(fx - cx) === ux) && (uy === 0)) && !((uy && Math.sign(fy - cy) === uy) && ux === 0));
  for (const [fx, fy] of corners.slice(0, p.type === 'mill' ? 1 : 3)) {
    if (Math.hypot(fx - cx, fy - cy) < R + 5 * C) continue;
    scene.fills.push({ id: K.uid(), kind: P.pick(kinds), density: P.rnd(0.6, 1), seed: P.int(1e9), shape: { k: 'ellipse', cx: fx, cy: fy, rx: P.rnd(3, 5) * C, ry: P.rnd(3, 5) * C } });
  }
  // einzelne Felsen und Büsche am Weg
  for (let i = 0; i < 5; i++) {
    const k = 2 + P.int(Math.max(1, pts.length - 2));
    const q = pts[Math.min(pts.length - 1, k)];
    if (!q) break;
    const off = (P.R() < 0.5 ? -1 : 1) * P.rnd(1.2, 2.2) * C;
    K.put(ground, P.pick(['rock', 'bush', 'bush', 'boulders']), q[0] + uy * off, q[1] + ux * off, P.rnd(0, 360), { s: P.rnd(0.6, 1) });
  }
}
