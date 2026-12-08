// Kartenbauer: Generator „ship“ – Schiffe als Kampfkarten (ein Feld = 5 ft = 70 px).
//
// Regeln aus der Auswertung echter Schiffe (Gokstad, Skuldelev, Bremer Kogge, Mary Rose, Vasa, Batavia, Niña,
// Santa María, Galeeren, römische Flusskähne), der 5e-Fahrzeuge und der Regeln für Kämpfe an Bord:
// - Rumpf aus Bug + Mittelstücken (je zwei Felder) + Heck mit eigener Form je Art (Raum k: 'hull', mb-geom.js);
//   echte Breiten (3,5–8 Felder bei Segelschiffen, mindestens drei Felder freies Deck), eigenes Länge/Breite-Verhältnis.
// - Decks als Stockwerke: Hauptdeck im Erdgeschoss, Back, Achterdeck und Poop darüber, Batteriedeck und Laderaum
//   darunter (Laderaum eingerückt und kürzer). Unter den Aufbauten geschlossene Räume mit Schott und Tür(en), zwei
//   Leitern hinauf an jeder Kante, oben die Brüstung dort offen.
// - Masten an ihren echten Stellen (Fockmast der Karacke durch die Back), Luken auf der Mittellinie mit Abstand zum Mast,
//   Niedergänge mit Luke oben und Leiter unten an derselben Stelle, zwei Wege nach unten (vorn und achtern).
// - Steuer passend zur Art: Seitenruder (Wikinger), Pinne (Kogge, Karavelle, Galeere), Kolderstock (Karacke, Galeone),
//   Steuerrad nur bei der Galeone der Marine oder der Piraten und beim Luftschiff.
// - Kanonen erst ab der Karavelle, Pforten alle 2,5–3 Felder, Geschütze quer zur Bordwand; Galeere feuert nach vorn.
// - Kram an Reling, Masten und Aufbauten, die Seitengänge bleiben frei; Reling hält auf, Sicht bleibt frei.
// - Rundum Wasser (4–6 Felder), Licht unten nur durch Luken und Pforten, nachts Laternen; Pulverkammer ohne Licht.
// - Entern: Schiffe parallel, 0–1 Feld Abstand, versetzte Buge, 3–5 Übergänge mit mindestens vier Feldern Abstand.
// - Wrack: Masten liegen, Löcher, Wasser unten, Ladung verstreut, Bruch in der Bordwand als zweiter Zugang.
import { CELL, newScene, rng, hullDims, SHIP_TYPES, hullGeom, inRoom } from '../mb-geom.js';
import { Yard, HALF, snapH, normA } from './ship-yard.js';
import { buildShip, SPECS } from './ship-build.js';
import { sea, shore, crossings, pier, anchorage, reef, wreckDress, setPieces, towBoat } from './ship-site.js';

export const SHIP_KINDS = Object.keys(SPECS);
const ROLES = ['merchant', 'navy', 'pirate', 'noble', 'smuggler'];
const SETTINGS = ['sea', 'boarding', 'pier', 'anchor', 'wreck_reef', 'wreck_beach'];
const PIECES = ['kraken', 'fire', 'broken_mast', 'storm', 'brig', 'treasure', 'ghost_ship', 'rigging_fight', 'cargo_spill', 'battle_damage'];

/** Länge, die ein Schiff vorn und achtern über den Rumpf hinausragt (Bugspriet, Galion, Sporn, Ruder, Beiboot). */
function extents(type, size, L, B) {
  const bow = { cog: 0.22 * L - 70, caravel: 0.25 * L - 70, carrack: 0.33 * L - 70, galleon: Math.max(0.33 * L - 70, 175), galley: 0.9 * B, longship: 40, airship: 0, barge: 0, boat: 0 }[type] || 0;
  const tow = !['boat', 'galley', 'airship', 'barge', 'longship'].includes(type) && size !== 'S' && !(type === 'galleon' && size !== 'M');
  const stern = tow ? 3 * CELL + 50 + 90 : { barge: 140, airship: 80, longship: 40 }[type] || 70;
  return [Math.max(0, bow), stern];
}

/** Gegner beim Entern: wer wen angreift (Piraten entern Händler, die Marine stellt Piraten). */
function opponent(type, size, role, P) {
  if (type === 'airship') return ['airship', size === 'L' ? 'M' : 'S', role === 'pirate' ? 'merchant' : 'pirate'];
  if (type === 'boat') return [P.pick(['cog', 'caravel']), 'S', role === 'pirate' ? 'merchant' : 'pirate'];
  if (role === 'pirate') return [P.pick(['cog', 'caravel', 'carrack']), size === 'L' || size === 'XL' ? 'M' : size, 'merchant'];
  const t = type === 'longship' ? 'longship' : type === 'galley' ? 'galley' : P.pick(['caravel', 'galley', 'cog']);
  return [t, size === 'S' ? 'S' : 'M', 'pirate'];
}

/** Generator-Einstieg: params (gen/index.js), o: { seed, uid, size, known }. Liefert { scene, rooms, report }. */
export function generate(params = {}, o = {}) {
  const type = SPECS[params.type] ? params.type : 'galleon';
  let size = ['S', 'M', 'L', 'XL'].includes(params.size) ? params.size : 'M';
  if (size === 'XL' && type !== 'galleon') size = 'L';
  const role = ROLES.includes(params.role) ? params.role : 'merchant';
  let setting = SETTINGS.includes(params.setting) ? params.setting : 'sea';
  const decks = ['deck', 'below', 'all'].includes(params.decks) ? params.decks : 'below';
  const time = ['day', 'evening', 'night'].includes(params.time) ? params.time : 'day';
  const pieces = (Array.isArray(params.set_pieces) ? params.set_pieces : []).filter((p) => PIECES.includes(p)).slice(0, 3);
  const seed = (Number(o.seed) >>> 0) || 1;
  const P = rng(seed);
  const air = type === 'airship';
  const wreck = setting === 'wreck_reef' || setting === 'wreck_beach';
  if (air && setting === 'anchor') setting = 'sea';
  // Flusskahn: auf einem Fluss mit Ufern statt auf offener See
  const river = type === 'barge' && (setting === 'sea' || setting === 'anchor');

  // Maße der Schiffe und der Karte
  const T = SHIP_TYPES[type];
  const [B, n] = T.sizes[size] || T.sizes.L;
  const D = hullDims({ beam: B, n, bow: T.bow, stern: T.stern });
  const [bowX, sternX] = extents(type, size, D.L, B);
  let other = null;
  if (setting === 'boarding') {
    const [ot, os, orole] = opponent(type, size, role, P);
    const OT = SHIP_TYPES[ot];
    const [ob, on] = OT.sizes[os] || OT.sizes.M;
    const od = hullDims({ beam: ob, n: on, bow: OT.bow, stern: OT.stern });
    other = { type: ot, size: os, role: orole, B: ob, D: od, ext: extents(ot, os, od.L, ob), gap: P.R() < 0.5 ? HALF : CELL };
  }
  let m = size === 'S' ? 4 : 6;
  const land = setting === 'pier' && !air ? 4 * CELL : setting === 'anchor' ? 7 * CELL : setting === 'wreck_beach' ? 9 * CELL : 0;
  const dock = setting === 'pier' ? 4 * CELL : 0; // Steg samt Abstand
  const spanX = () => Math.max(D.L + bowX + sternX + (setting === 'wreck_reef' ? 2 * CELL : 0), other ? other.D.L + other.ext[0] + other.ext[1] + 0.25 * D.L : 0);
  // Land oben oder unten (Steg, Ankerplatz); von oben nach unten: Land, drei Felder Wasser, Steg, Schiff(e), Wasser
  const top = land && setting !== 'wreck_beach' ? (setting === 'anchor' ? 'top' : P.R() < 0.5 ? 'top' : 'bottom') : null;
  // ein gestrandetes Wrack liegt bis 16° schräg: entsprechend mehr Platz quer
  // auf dem Riff kann der Achterteil zusätzlich bis 12° abknicken (siehe breakBack)
  const stackH = B + (other ? other.B + other.gap : 0) + (wreck ? Math.ceil((D.L * (setting === 'wreck_reef' ? 0.55 : 0.3)) / CELL) * CELL : 0);
  const SIDE = 3 * CELL;
  /** [Oberkante des obersten Schiffs, Höhe der Karte] in px bei m Feldern Wasser rundum. */
  const layout = (mm) => {
    if (river) return [5 * CELL, 10 * CELL + stackH];
    if (setting === 'wreck_beach') return [mm * CELL, (2 * mm + 1) * CELL + stackH];
    if (air && setting === 'pier') return [2 * CELL + dock, 2 * CELL + dock + stackH + mm * CELL];
    if (top === 'top') return [land + SIDE + dock, land + SIDE + dock + stackH + mm * CELL];
    if (top === 'bottom') return [mm * CELL, mm * CELL + stackH + dock + SIDE + land];
    return [mm * CELL, 2 * mm * CELL + stackH];
  };
  let cols = 0;
  let rows = 0;
  for (; m >= 2; m--) {
    cols = Math.ceil(spanX() / CELL + 2 * m);
    rows = Math.ceil(layout(m)[1] / CELL);
    if (cols <= 80 && cols * rows <= 3600) break;
  }
  cols = Math.min(80, Math.max(12, cols));
  rows = Math.max(10, Math.min(Math.floor(3600 / cols), rows));
  const W = cols * CELL;
  const H = rows * CELL;
  const biome = air && !wreck ? 'sky' : setting === 'wreck_beach' ? 'desert' : 'meadow';
  const scene = newScene(cols, rows, biome);
  scene.seed = seed % 1000000007;
  scene.time = time;
  const Y = new Yard(o, P, W, H);
  Y.scene = scene;

  // Lage: waagrecht, Bug nach rechts oder links; Mittellinie so, dass die Reling auf halben Feldern liegt
  const rot = P.R() < 0.5 ? 90 : 270;
  const cyOf = (top, bb) => snapH(top) + bb / 2;
  const y0 = layout(m)[0];
  const xStem = (bx, ex) => snapH((W - (D.L + bowX + sternX)) / 2 + (rot === 90 ? ex + D.L : bx));
  const sh = { rooms: { brig: pieces.includes('brig'), treasure: pieces.includes('treasure') }, type, size, role, rot, lowers: decks === 'deck' || wreck && setting === 'wreck_beach' ? 0 : decks === 'below' ? 1 : 2, tops: !wreck && (decks === 'all' || pieces.includes('rigging_fight')), night: time !== 'day', wreck: wreck ? { beach: setting === 'wreck_beach' } : null };
  let A;
  let Bship = null;
  if (other) {
    // Gegner oben, Verteidiger (mit Untergeschossen) unten; versetzte Buge
    const yB = cyOf(y0, other.B);
    const yA = cyOf(yB + other.B / 2 + other.gap, B);
    const off = snapH((0.1 + P.R() * 0.2) * D.L) * (P.R() < 0.5 ? 1 : -1);
    const xa = xStem(bowX, sternX);
    const xb = snapH(xa + off + ((D.L - other.D.L) / 2) * (rot === 90 ? -1 : 1));
    // Riemen nur an der Außenseite (zur anderen Seite sind sie eingeholt)
    Bship = buildShip(Y, P, { type: other.type, size: other.size, role: other.role, rot, x: xb, y: yB, lowers: 0, tops: false, night: sh.night, noBoat: true, inboard: rot === 90 ? 1 : -1 });
    A = buildShip(Y, P, { ...sh, x: xa, y: yA, noBoat: true, inboard: rot === 90 ? -1 : 1 });
  } else {
    let yc = wreck ? cyOf(y0 + (stackH - B) / 2, B) : cyOf(y0, B);
    if (setting === 'sea' && !river) yc = cyOf((H - B) / 2, B);
    if (wreck) {
      // gestrandet: schräg (8–16°), Bruch im Rumpf möglich
      sh.rot = rot + (P.R() < 0.5 ? 1 : -1) * Math.round(P.rnd(8, 16));
    }
    A = buildShip(Y, P, { ...sh, x: xStem(bowX, sternX), y: yc });
  }

  // Wasser, Land, Steg
  const rooms = [];
  if (biome !== 'sky') sea(scene, W, H);
  if (river) {
    shore(scene, W, H, 3 * CELL, true, P);
    shore(scene, W, H, 3 * CELL, false, P);
    const ty = 3 * CELL - 70;
    scene.paths.push({ k: 'brush', r: 26, pts: Array.from({ length: Math.ceil(W / 140) + 2 }, (_, i) => [i * 140 - 70, ty + P.rnd(-8, 8)]) });
  }
  if (top) shore(scene, W, H, land, top === 'top', P);
  // Strand: die Wasserlinie läuft durch den unteren Teil des Wracks
  if (setting === 'wreck_beach') shore(scene, W, H, Math.round(A.main.g.mid[1] + B * 0.25), true, P);
  if (setting === 'pier') rooms.push(...pier(Y, P, scene, A, air ? 0 : land, air ? true : top === 'top', air));
  if (setting === 'anchor') anchorage(Y, P, scene, A, land, true);
  if (setting === 'wreck_reef') reef(Y, P, scene, A);
  let cross = 0;
  if (Bship) cross = crossings(Y, P, A, Bship);
  if (wreck) {
    Y.tag = A.main.room.id;
    wreckDress(Y, P, A);
    Y.tag = null;
  }
  Y.tag = A.main.room.id;
  setPieces(Y, P, A, pieces);
  Y.tag = null;
  // gebrochener Rumpf zuletzt: alles achtern (auch die Glanzstücke) wandert mit dem Achterteil
  if (setting === 'wreck_reef' && P.R() < 0.5 && A.L > 12 * CELL) breakBack(Y, P, A);
  const inWater = (x, y) => biome !== 'sky' && x > 0 && y > 0 && x < W && y < H && !(top === 'top' && y < land + 40) && !(top === 'bottom' && y > H - land - 40) && !(river && (y < 3 * CELL + 40 || y > H - 3 * CELL - 40));
  Y.tag = A.main.room.id;
  towBoat(Y, P, A, inWater);
  Y.tag = null;
  Y.apply(scene);
  clampInside(scene, W, H);
  const report = { type, size, role, setting, decks, ships: Bship ? 2 : 1, crossings: cross, L: Math.round((A.L / CELL) * 10) / 10, B: B / CELL };
  return { scene, rooms, report };
}

/**
 * Gebrochener Rumpf (Wrack auf dem Riff): der hintere Teil liegt ein, zwei Felder abgerückt und verdreht. Jedes Deck,
 * das über die Bruchstelle reicht, wird zu zwei Räumen (vorderer und hinterer Teil); alles achtern wandert mit.
 */
function breakBack(Y, P, S) {
  const g = S.main.g;
  // Bruchstelle mittschiffs, nicht an Luken, Leitern und Aufbauten
  const edges = [S.fore, S.aft && S.L - S.aft, S.poop && S.L - S.poop].filter(Boolean);
  const cand = [];
  for (let u = snapH(S.L * 0.42); u <= S.L * 0.6; u += HALF) if (!S.hatches.some((h) => Math.abs(h.u - u) < 140) && !edges.some((e) => Math.abs(e - u) < 210)) cand.push(u);
  if (!cand.length) return;
  const uB = cand[P.int(cand.length)];
  const gap = P.R() < 0.5 ? CELL : 1.5 * CELL;
  const da = (P.R() < 0.5 ? 1 : -1) * P.rnd(6, 12);
  const [px, py] = g.world(uB, 0);
  const a = (da * Math.PI) / 180;
  const T = (x, y) => {
    const dx = x - px;
    const dy = y - py;
    return [px + dx * Math.cos(a) - dy * Math.sin(a) - g.fwd[0] * gap, py + dx * Math.sin(a) + dy * Math.cos(a) - g.fwd[1] * gap];
  };
  const isShip = (r) => r.k === 'hull' && r.x === S.base.x && r.y === S.base.y && r.rot === S.main.room.rot;
  // der Achterteil ist ein eigenes Schiff (anderer Vorsteven): seine Teile bekommen die Kennung seines Hauptdecks
  const mainId = S.main.room.id;
  const aftId = Y.o.uid();
  for (const [f, F] of Y.fl) {
    const hulls = F.rooms.filter(isShip);
    if (!hulls.length) continue;
    const uOf = (x, y) => g.local(x, y)[0];
    // Gegenstände, Öffnungen und Wände achtern mitnehmen; was über der Bruchstelle liegt, fällt weg
    F.objects = F.objects.filter((o) => {
      const u = uOf(o.x, o.y);
      if (Math.abs(u - uB) < 30 && inRoom(S.main.room, o.x, o.y, -60)) return false;
      if (u > uB && (o.ship === mainId || hulls.some((r) => inRoom(r, o.x, o.y, -120)))) {
        [o.x, o.y] = T(o.x, o.y).map(Math.round);
        o.rot = Math.round(((o.rot || 0) + da + 360) % 360);
        if (o.ship === mainId) o.ship = aftId;
      }
      return true;
    });
    F.openings = F.openings.filter((o) => {
      const u = uOf(o.x, o.y);
      if (Math.abs(u - uB) < 40) return false;
      if (u > uB && hulls.some((r) => inRoom(r, o.x, o.y, -20))) {
        [o.x, o.y] = T(o.x, o.y).map(Math.round);
        o.a = normA(o.a + a);
      }
      return true;
    });
    F.walls = F.walls.filter((w) => {
      const u1 = uOf(w.x1, w.y1);
      const u2 = uOf(w.x2, w.y2);
      if ((u1 - uB) * (u2 - uB) < 0) return false;
      if (u1 > uB && u2 > uB) {
        [w.x1, w.y1] = T(w.x1, w.y1).map((v) => Math.round(v * 10) / 10);
        [w.x2, w.y2] = T(w.x2, w.y2).map((v) => Math.round(v * 10) / 10);
      }
      return true;
    });
    for (const r of hulls) {
      const gr = hullGeom(r);
      const aftOnly = gr.ua >= uB;
      if (gr.ub <= uB) continue;
      const moved = aftOnly ? r : { ...r, id: r === S.main.room ? aftId : Y.o.uid(), part: 'aft', len: S.L - uB };
      if (!aftOnly) {
        r.part = 'fore';
        r.len = uB;
        F.rooms.push(moved);
        // die Bruchkanten sind offen (kein Schott): über die ganze Breite eine Lücke
        const w = Math.max(70, Math.round(2 * gr.h(uB) - 20));
        const [cx, cy] = g.world(uB, 0);
        const ang = ((r.rot || 0) * Math.PI) / 180;
        F.openings.push({ id: Y.o.uid(), k: 'gap', x: Math.round(cx), y: Math.round(cy), a: normA(ang), w });
        const [mx, my] = T(cx, cy);
        F.openings.push({ id: Y.o.uid(), k: 'gap', x: Math.round(mx), y: Math.round(my), a: normA(ang + a), w });
      }
      const [nx, ny] = T(r.x, r.y);
      Object.assign(moved, { x: Math.round(nx * 10) / 10, y: Math.round(ny * 10) / 10, rot: Math.round((r.rot + da) * 10) / 10 });
    }
    // gebrochene Planken an beiden Bruchkanten (Hauptdeck)
    if (f === 0) {
      for (const side of [-0.5, 0.5]) {
        const [x1, y1] = g.world(uB - 40, side * g.h(uB));
        Y.put(0, 'brokenEdge', x1, y1, S.main.rot(90), P.int(9), { block: false });
        const [x2, y2] = T(...g.world(uB + 40, side * g.h(uB)));
        Y.put(0, 'brokenEdge', x2, y2, S.main.rot(-90 + da), P.int(9), { block: false });
      }
    }
  }
}

/** Gegenstände, Öffnungen und Namen auf die Karte begrenzen (ein Bugspriet darf nicht über den Rand ragen). */
function clampInside(scene, W, H) {
  const floors = [scene, ...(scene.uppers || []), ...(scene.lowers || [])];
  for (const F of floors) {
    F.objects = F.objects.filter((o) => o.x >= 0 && o.y >= 0 && o.x <= W && o.y <= H);
    F.openings = F.openings.filter((o) => o.x >= 0 && o.y >= 0 && o.x <= W && o.y <= H);
  }
}
