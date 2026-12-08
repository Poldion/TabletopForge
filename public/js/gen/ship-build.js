// Kartenbauer, Generator „ship“: ein Schiff bauen – Rumpf aus Bug, Mittelstücken und Heck auf jedem Deck, Aufbauten
// (Back, Achterdeck, Poop) als Obergeschosse, Batteriedeck und Laderaum als Untergeschosse, dazu Masten, Luken, Leitern,
// Steuer, Geschütze, Kajüten, Ladung und Licht nach den Regeln echter Schiffe (siehe Kopf von ship.js).
import { CELL, hullGeom, hullOutRot, SHIP_TYPES } from '../mb-geom.js';
import { mastV, lenV } from './ship-dims.js';
import { Deck, HALF, snapH, shuffle } from './ship-yard.js';

/**
 * Bauart je Schiffsart: Deckton, Aufbauten (Anteil der Länge: fore = Back, aft = Achterdeck, poop), Einzug der Aufbauten
 * (tumble, px), Masten [t, 'square' | 'lateen', Rahlänge (Rah: × Breite, Latein: × Länge)], Zahl der Untergeschosse,
 * Steuer, Kochstelle.
 */
export const SPECS = {
  boat: { floor: 'wood', masts: [], lowers: 0, helm: 'none' },
  barge: { floor: 'woodDark', masts: [[0.28, 'square', 0.75]], lowers: 1, helm: 'sweep', cook: 'stove' },
  longship: { floor: 'wood', masts: [[0.47, 'square', 1.05]], lowers: 0, helm: 'oar' },
  cog: { floor: 'wood', aft: 0.22, masts: [[0.45, 'square', 1.15]], lowers: 1, helm: 'tiller', cook: 'firebox' },
  caravel: { floor: 'woodLight', aft: 0.3, poop: 0.12, masts: [[0.38, 'lateen', 0.46], [0.65, 'lateen', 0.32]], lowers: 1, helm: 'tiller', cook: 'firebox' },
  carrack: { floor: 'woodLight', fore: 0.17, aft: 0.33, poop: 0.15, tumble: HALF, masts: [[0.12, 'square', 0.85], [0.47, 'square', 1.2], [0.72, 'lateen', 0.3]], lowers: 2, helm: 'whipstaff', cook: 'hearth', guns: true },
  galleon: { floor: 'woodLight', fore: 0.14, aft: 0.38, poop: 0.18, tumble: HALF, masts: [[0.2, 'square', 1.0], [0.5, 'square', 1.25], [0.76, 'lateen', 0.3]], lowers: 2, helm: 'whipstaff', cook: 'stove', guns: true },
  galley: { floor: 'wood', fore: 0.11, aft: 0.14, masts: [[0.13, 'lateen', 0.22], [0.37, 'lateen', 0.34]], lowers: 0, helm: 'tiller', cook: 'firebox', oars: true },
  airship: { floor: 'woodLight', aft: 0.25, masts: [], lowers: 1, helm: 'wheel', core: true },
};

const q35 = (v) => Math.round(v / HALF) * HALF;

/**
 * Ein Schiff aufs Wasser legen. sh: { type, size, role, x, y (Vorsteven), rot, lowers (Zahl der Untergeschosse, die
 * gebaut werden), tops (Mastkörbe), night, wreck ({ heel }), noBoat }. Liefert das Schiff mit seinen Decks.
 */
export function buildShip(Y, P, sh) {
  const spec = SPECS[sh.type] || SPECS.caravel;
  const T = SHIP_TYPES[sh.type] || SHIP_TYPES.caravel;
  const [B, n] = T.sizes[sh.size] || T.sizes.L || T.sizes.M;
  const base = { k: 'hull', x: sh.x, y: sh.y, rot: sh.rot, beam: B, n, bow: T.bow, stern: T.stern, ...(T.taper === false ? { taper: false } : {}), ship: sh.type };
  const G = hullGeom({ ...base, wall: 'rail' });
  const L = G.L;
  const big = sh.size === 'L' || sh.size === 'XL';
  const small = sh.size === 'S';
  // Aufbauten (px, auf halbe Felder): Achterdeck mindestens Heck + ein Feld
  const fore = spec.fore ? Math.max(2 * CELL, q35(spec.fore * L)) : 0;
  let aft = spec.aft ? Math.max(G.sternLen + CELL, q35(spec.aft * L)) : 0;
  if (sh.type === 'airship' && small) aft = 0;
  let poop = spec.poop && aft ? Math.max(2 * CELL, q35(spec.poop * L)) : 0;
  if (poop && aft - poop < 2 * CELL) poop = 0;
  // altes Wrack am Strand: Deck und Aufbauten sind fort, gespielt wird im Laderaum
  const beach = !!sh.wreck?.beach;
  const tumble = spec.tumble || 0;
  const S = { inboard: sh.inboard || 0, spec, type: sh.type, role: sh.role, size: sh.size, big, small, base, G, L, B, fore: beach ? 0 : q35(fore), aft: beach ? 0 : aft, poop: beach ? 0 : poop, tumble, rot: sh.rot, night: !!sh.night, wreck: sh.wreck || null, masts: [], hatches: [], lows: [], ups: {} };
  const deckRoom = (f, extra) => Y.room(f, { ...base, floor: spec.floor, ...extra });
  S.main = new Deck(Y, 0, deckRoom(0, { wall: beach ? 'hull' : 'rail', ...(beach ? { floor: 'woodDark' } : {}), ...(S.fore || S.aft ? { encl: [S.fore, S.aft] } : {}), ...(S.wreck ? { ruin: true } : {}) }));
  if (S.fore) S.ups.fore = new Deck(Y, 1, deckRoom(1, { wall: 'rail', part: 'fore', len: S.fore, ...(tumble ? { inset: tumble } : {}), ...(S.wreck ? { ruin: true } : {}) }));
  if (S.aft) S.ups.aft = new Deck(Y, 1, deckRoom(1, { wall: 'rail', part: 'aft', len: S.aft, ...(tumble ? { inset: tumble } : {}), ...(S.wreck ? { ruin: true } : {}) }));
  if (S.poop) S.ups.poop = new Deck(Y, 2, deckRoom(2, { wall: 'rail', part: 'aft', len: S.poop, ...(tumble ? { inset: 2 * tumble } : {}), ...(S.wreck ? { ruin: true } : {}) }));
  // Untergeschosse: Batteriedeck in voller Breite (Karacke, Galeone), Laderaum eingerückt und kürzer
  const nLow = Math.min(spec.lowers || 0, sh.lowers || 0);
  for (let i = 0; i < nLow; i++) {
    const hold = !(spec.guns && i === 0);
    const inset = hold ? (big ? CELL : HALF) : 0;
    S.lows.push(new Deck(Y, -1 - i, deckRoom(-1 - i, { wall: 'hull', floor: hold ? 'woodDark' : 'wood', ...(inset ? { inset } : {}), ...(S.wreck ? { ruin: true } : {}) })));
    S.lows[i].hold = hold;
  }
  // Teile, die dieses Schiff setzt, tragen seine Kennung (der Kartenbauer bewegt sie damit zusammen)
  const tag0 = Y.tag;
  Y.tag = S.main.room.id;
  S.waist = [Math.max(S.fore, G.bowLen * 0.3) + CELL, L - Math.max(S.aft, G.sternLen * 0.3) - CELL];
  // erst die Masten festlegen, dann alle Schotten und Türen (als belegte Streifen), erst danach ausstatten
  planMasts(S);
  layout(Y, P, S, sh.rooms || {});
  masts(Y, P, S);
  breaks(Y, P, S);
  hatches(Y, P, S);
  steering(Y, P, S);
  ends(Y, P, S);
  if (spec.oars) galleyBenches(Y, P, S);
  if (sh.type === 'longship') longshipDeck(Y, P, S);
  if (sh.type === 'barge') bargeDeck(Y, P, S);
  if (sh.type === 'boat') boatDeck(Y, P, S);
  if (spec.core) airshipDeck(Y, P, S);
  guns(Y, P, S);
  cabins(Y, P, S);
  for (const d of S.lows) (d.hold ? holdDeck : gunDeck)(Y, P, S, d);
  if (sh.tops) tops(Y, P, S);
  waistDress(Y, P, S);
  lights(Y, P, S);
  if (!sh.noBoat && !S.wreck) shipBoat(Y, P, S);
  Y.tag = tag0;
  return S;
}

/** Oberstes Deck an der Stelle u (dort steht der Mast mit Rah): Poop, Achterdeck/Back oder Hauptdeck. */
function topDeck(S, u) {
  if (S.ups.poop?.has(u)) return S.ups.poop;
  if (S.ups.aft?.has(u)) return S.ups.aft;
  if (S.ups.fore?.has(u)) return S.ups.fore;
  return S.main;
}
/** Alle Decks, durch die ein Mast bei u läuft (vom obersten nach unten). */
const decksAt = (S, u) => [S.ups.poop, S.ups.aft, S.ups.fore, S.main, ...S.lows].filter((d) => d?.has(u));

// --- Masten ---------------------------------------------------------------------------------------------------------
function planMasts(S) {
  let list = S.spec.masts.slice();
  if (S.type === 'carrack' && S.big) list.push([0.86, 'lateen', 0.28]); // Besan-Bonaventura (Mary Rose)
  if (S.type === 'caravel' && S.big) list.push([0.85, 'lateen', 0.3]);
  if (S.type === 'barge' && S.small) list = [];
  // Kanten der Aufbauten, von denen Masten Abstand halten (sonst stünde der Mast im Schott oder auf der Leiter)
  const edges = [S.fore, S.aft && S.L - S.aft, S.poop && S.L - S.poop].filter(Boolean);
  for (const [t, rig, k] of list) {
    let u = snapH(t * S.L);
    for (const e of edges) {
      if (Math.abs(u - e) >= CELL) continue;
      // ein Feld in den Aufbau hinein (das Mitteldeck bleibt frei), wenn er dafür lang genug ist
      const into = e > S.L / 2 ? e + CELL : e - CELL;
      u = into > CELL && into < S.L - CELL ? into : e > S.L / 2 ? e - CELL : e + CELL;
    }
    const lateen = rig === 'lateen';
    const len = lateen ? k * S.L : k * S.B;
    S.masts.push({ u, lateen, len, main: false, deck: topDeck(S, u) });
  }
  // Großmast: der mit der längsten Rah (bei Lateinern der vordere)
  const main = S.masts.reduce((a, m) => (!a || (!m.lateen && a.lateen) || (m.lateen === a.lateen && m.len > a.len) ? m : a), null);
  if (main) main.main = true;
  S.mainMast = main;
}
/** Schotten und Kammerwände nicht auf einen Mast setzen: so lange um halbe Felder in Richtung dir rücken. */
function clearOfMasts(S, d, u, dir) {
  for (let k = 0; k < 6 && S.masts.some((m) => d.has(m.u) && Math.abs(m.u - u) < 50); k++) u += dir * HALF;
  return u;
}
function masts(Y, P, S) {
  for (const m of S.masts) {
    if (S.wreck) continue; // Wrack: Masten liegen (siehe Wrack in ship-site.js)
    // die Rah hängt hoch über dem Deck: belegt wird nur der Fuß des Masts
    m.deck.put('shipMast', m.u, 0, 0, mastV(Math.min(m.len, 1000), m.lateen), { block: false });
    m.deck.block(m.u, 0, 40, 40);
    for (const d of decksAt(S, m.u)) if (d !== m.deck) d.put('mastTrunk', m.u, 0);
  }
  for (const m of S.masts) {
    if (S.wreck) continue;
    // Wanten beiderseits: vom halben Feld vor dem Mast bis 1,5–3 Felder dahinter
    const span = m.main ? 3 : m.lateen ? 1.5 : 2.5;
    const sl = span * CELL + HALF;
    // auf kurzen Aufbauten kürzer (mindestens ein Feld)
    const v = Math.min(lenV('shrouds', sl), Math.max(2, Math.floor((m.deck.g.ub - m.deck.g.ua - 30) / HALF)));
    const uc = m.u - HALF + (v * HALF) / 2;
    const d = m.deck;
    // auf einem kurzen Aufbau so weit verschieben, dass die Wanten ganz auf seinem Deck stehen
    const half = (v * HALF) / 2;
    const ucc = Math.max(d.g.ua + half + 10, Math.min(d.g.ub - half - 10, uc));
    for (const side of [1, -1]) {
      if (!d.has(ucc - half) || !d.has(ucc + half)) continue;
      const [x, y] = d.at(ucc, side * (d.h(ucc) - (34 - 32)));
      Y.put(d.f, 'shrouds', x, y, hullOutRot(d.g, ucc, side), v, { block: false });
    }
    // Nagelbank am Großmast (und am Fockmast großer Schiffe) auf dem Hauptdeck
    if ((m.main || S.big) && d === S.main && S.L > 10 * CELL) d.put('fifeRail', m.u, 0, 0, S.small ? 1 : 0, { solid: false, block: false });
  }
}

// --- Aufbauten: Schotten, Türen, Leitern ----------------------------------------------------------------------------
/** Leiterstellen quer an einer Kante: zwei an den Seiten, bei schmalen Schiffen eine. */
function ladderVs(S, d, uEdge, inset) {
  const hu = d.h(uEdge) - inset;
  if (hu < 120) return [Math.max(0, hu - 45)];
  return [hu - 50, -(hu - 50)];
}
/**
 * Alle Wände vor dem Ausstatten: Schotten an Back und Achterdeck mit Tür(en), Kajütenschott und Offizierskajüten,
 * Deckshaus des Flusskahns, Konstablerkammer und Bootsmannslast (bzw. Arrestzelle) unten, Pulverkammer, Schatzkammer
 * und Schmugglerversteck im Laderaum. Jede Wand belegt ihren Streifen (Yard.wall), Türen halten ihren Durchgang frei.
 * rooms: Glanzstücke mit eigenem Raum ({ brig, treasure }).
 */
function layout(Y, P, S, rooms) {
  const M = S.main;
  const L = S.L;
  // Doppeltüren nur, wenn beide neben die Leitern passen
  const doorsAt = (hu, vs) => {
    if (hu < 120 || S.small) return [vs.length > 1 ? 0 : -Math.min(hu - 45, hu / 2 + 10)];
    const dv = Math.round((hu - 130) / 2);
    if ((S.type === 'carrack' || S.type === 'galleon') && dv >= 50) return [-dv, dv];
    return [0];
  };
  S.breakV = {};
  if (S.aft) {
    const u = L - S.aft;
    M.across(u);
    S.breakV.aft = ladderVs(S, M, u, S.tumble);
    for (const v of doorsAt(M.h(u), S.breakV.aft)) M.doorAcross(u, v);
  }
  if (S.fore) {
    const u = S.fore;
    M.across(u);
    S.breakV.fore = ladderVs(S, M, u, S.tumble);
    for (const v of doorsAt(M.h(u), S.breakV.fore)) M.doorAcross(u, v);
  }
  // Große Kajüte achtern (Karacke, Galeone: mit Schott davor, Steuerplatz/Kolderstock vorn) und Offizierskajüten
  S.cab0 = S.aft ? L - S.aft : L;
  if (S.aft && (S.type === 'galleon' || S.type === 'carrack') && S.aft >= 5 * CELL) {
    const gc = snapH(Math.max(2 * CELL, Math.min(3.5 * CELL, S.G.sternLen * 0.8)));
    const cab0 = clearOfMasts(S, M, L - gc, 1);
    if (cab0 < L - CELL) {
      S.cab0 = cab0;
      M.across(cab0);
      M.doorAcross(cab0, 0);
      if (S.big && M.h(cab0) > 175) {
        const a = snapH(L - S.aft + CELL * 1.5);
        if (cab0 - a >= 2 * CELL) {
          S.officers = [];
          for (const side of [1, -1]) {
            const v = side * (M.h(cab0) - 105);
            M.along(v, a, cab0);
            M.across(a, v, side * M.h(a));
            M.doorAlong(a + (cab0 - a) / 2, v);
            S.officers.push({ side, a, v });
          }
        }
      }
    }
  }
  // Deckshaus des Flusskahns achtern; an beiden Seiten mindestens ein Feld Laufgang
  if (S.type === 'barge') {
    const hu = M.h(L * 0.7);
    const dw = Math.max(45, hu - CELL);
    const dl = snapH(Math.min(3 * CELL + 2 * hu * 0.6, L * 0.28));
    const ua = snapH(L - HALF - dl - 70);
    const ub = ua + dl;
    M.across(ua, -dw, dw);
    M.across(ub, -dw, dw);
    M.along(-dw, ua, ub);
    M.along(dw, ua, ub);
    M.doorAcross(ua, 0);
    S.house = { ua, ub, dw, dl };
  }
  // Unterdecks
  const first = S.lows[0];
  for (const d of S.lows) {
    d.closed = [];
    if (!d.hold) {
      // Konstablerkammer achtern, Bootsmannslast vorn
      const gr = snapH(Math.max(2 * CELL, Math.min(3 * CELL, S.G.sternLen * 0.8)));
      d.ug = clearOfMasts(S, d, L - gr, 1);
      d.across(d.ug);
      d.doorAcross(d.ug, 0);
      d.uf = clearOfMasts(S, d, snapH(Math.max(S.G.bowLen * 0.75, 2 * CELL)), -1);
      d.across(d.uf);
      d.forward = { u: d.uf, door: d.doorAcross(d.uf, 0) };
    } else {
      const { ua, ub } = d.g;
      // Pulverkammer achtern (Kriegsschiffe, Piraten, große Schiffe) – geschlossen, ohne Licht
      if ((S.role === 'navy' || S.role === 'pirate' || S.type === 'galleon' || S.type === 'carrack') && ub - ua > 12 * CELL) {
        const um = clearOfMasts(S, d, snapH(ub - 2 * CELL), 1);
        if (um < ub - CELL) {
          d.across(um);
          d.doorAcross(um, 0);
          d.magazine = [um, ub];
          d.closed.push(d.magazine);
        }
      }
      // Schmuggler: verborgene Kammer vorn hinter einer Geheimtür
      if (S.role === 'smuggler' && ub - ua > 9 * CELL) {
        const us = clearOfMasts(S, d, snapH(ua + Math.max(2 * CELL, (d.g.bowLen - ua) * 0.9)), 1);
        d.across(us);
        d.doorAcross(us, 0, 'secret');
        d.secret = [ua, us];
        d.closed.push(d.secret);
      }
    }
  }
  // Arrestzelle: die vordere Kammer des ersten Unterdecks, verschlossen
  if (rooms.brig && first) {
    if (first.forward) first.forward.door.locked = true;
    else if (!first.secret) {
      const uf = clearOfMasts(S, first, snapH(Math.max(first.g.ua + 2 * CELL, first.g.bowLen * 0.75)), -1);
      if (first.has(uf)) {
        first.across(uf);
        first.forward = { u: uf, door: first.doorAcross(uf, 0) };
        first.forward.door.locked = true;
      }
    }
    if (first.forward) {
      first.brig = [first.g.ua, first.forward.u];
      first.closed.push(first.brig);
    }
  }
  // Schatzkammer im untersten Laderaum: bis zum Ende bzw. bis an die Pulverkammer, verschlossen
  const last = S.lows[S.lows.length - 1];
  if (rooms.treasure && last) {
    const ub = last.magazine ? last.magazine[0] : last.g.ub;
    const ua = clearOfMasts(S, last, snapH(ub - 2 * CELL), -1);
    if (last.has(ua - 10) && ub - ua >= CELL && !(last.secret && ua < last.secret[1] + CELL)) {
      last.across(ua);
      last.doorAcross(ua, 0).locked = true;
      last.treasure = [ua, ub];
      last.closed.push(last.treasure);
    }
  }
}
function breaks(Y, P, S) {
  const M = S.main;
  // Achterdeck: Leitern hinauf, Lücken in der Brüstung oben
  if (S.aft) {
    const u = S.L - S.aft;
    const vs = S.breakV.aft;
    for (const v of vs) {
      M.put('shipLadder', u - CELL, v, 180, 0, { solid: false });
      M.block(u - CELL, v, 70, 140);
      M.keep(u - 2 * CELL - 10, v, 40);
      S.ups.aft.capOpening(u, v, 'gap', 70);
    }
  }
  if (S.fore) {
    const u = S.fore;
    const vs = S.breakV.fore;
    for (const v of vs) {
      M.put('shipLadder', u + CELL, v, 0, 0, { solid: false });
      M.block(u + CELL, v, 70, 140);
      M.keep(u + 2 * CELL + 10, v, 40);
      S.ups.fore.capOpening(u, v, 'gap', 70);
    }
  }
  if (S.poop) {
    const A = S.ups.aft;
    const u = S.L - S.poop;
    const vs = ladderVs(S, A, u, S.tumble);
    for (const v of vs) {
      A.put('shipLadder', u - CELL, v, 180, 0, { solid: false });
      A.block(u - CELL, v, 70, 140);
      S.ups.poop.capOpening(u, v, 'gap', 70);
    }
  }
}

// --- Luken: Großluke (Ladung), Niedergänge mit Leiter nach unten ------------------------------------------------------
function hatches(Y, P, S) {
  const M = S.main;
  const mainU = S.mainMast?.u ?? snapH(S.L * 0.45);
  const waist0 = (S.fore || 0) + HALF;
  const waist1 = S.L - (S.aft || 0) - HALF;
  // Großluke vor dem Großmast (Handel 2 × 3, sonst 2 × 2), mindestens ein Feld Abstand zum Mast
  if (!['boat', 'longship', 'galley'].includes(S.type) && !S.wreck) {
    const v = S.role === 'merchant' || S.role === 'smuggler' ? 2 : 1;
    const len = v === 2 ? 210 : 140;
    for (const u of [mainU - 13 - CELL - len / 2, mainU + 13 + CELL + len / 2]) {
      const uu = snapH(u);
      if (uu - len / 2 < waist0 || uu + len / 2 > waist1) continue;
      if (M.h(uu) < 90) continue;
      M.put('cargoHatch', uu, 0, 0, v, { solid: false });
      M.block(uu, 0, 140, len);
      S.hatches.push({ u: uu, deck: M, kind: 'cargo', len });
      break;
    }
  }
  // Niedergänge: zu jedem Untergeschoss vorn und achtern (kleine Schiffe nur einer); oben offene Luke, unten Leiter
  const decks = [M, ...S.lows];
  for (let i = 0; i < S.lows.length; i++) {
    const up = decks[i];
    const low = decks[i + 1];
    const want = S.small || S.L < 13 * CELL ? 1 : 2;
    const cand = [];
    const lo = Math.max(low.g.ua + 2 * CELL, i === 0 ? waist0 : 0);
    const hi = Math.min(low.g.ub - 2 * CELL, i === 0 ? S.L - HALF : S.L);
    for (let u = snapH(lo); u <= hi; u += HALF) cand.push(u);
    // vorn und hinten bevorzugt, weg von Masten, anderen Luken und Leitern
    const score = (u) => Math.min(Math.abs(u - S.L * 0.3), Math.abs(u - S.L * 0.68));
    cand.sort((a, b) => score(a) - score(b));
    let made = 0;
    const used = [];
    // erst mit allen Abständen, dann (kleine Schiffe) nur noch mit dem Nötigsten
    for (const relax of [false, true]) for (const u of cand) for (const v of relax ? [0, HALF, -HALF] : [0]) {
      if (made >= want || (relax && made)) break;
      if (used.some((w) => Math.abs(w - u) < 4 * CELL)) continue;
      if (S.masts.some((m) => Math.abs(m.u - u) < (relax ? 45 : 70))) continue;
      // nicht in Pulverkammer, Arrestzelle, Schatzkammer oder Versteck
      if ((low.closed || []).some(([a, b]) => u > a - CELL && u < b + CELL)) continue;
      if (low.h(u) < (relax ? 45 : 70) + Math.abs(v) || up.h(u) < (relax ? 45 : 70) + Math.abs(v)) continue;
      const opt = { pad: relax ? -2 : 2, keep: relax ? 'doors' : true };
      if (!up.free('cargoHatch', u, v, 0, 4, { inset: relax ? 8 : 20, ...opt }) || !low.free('shipLadder', u, v, 0, 0, { inset: relax ? 0 : 10, ...opt })) continue;
      up.put('cargoHatch', u, v, 0, 4, { solid: false });
      up.block(u, v, 70, 70);
      low.put('shipLadder', u, v, 0, 0, { solid: false });
      low.block(u, v, 70, 140);
      low.keep(u + 105, v, 35);
      S.hatches.push({ u, deck: up, kind: 'access', to: low });
      used.push(u);
      made++;
    }
    if (made) continue;
    // kein Platz für einen eigenen Niedergang (kleines, volles Deck): die Großluke steht offen, darunter die Leiter
    const cargo = i === 0 && S.hatches.find((q) => q.kind === 'cargo');
    const hatchObj = cargo && Y.floor(0).objects.find((o) => o.t === 'cargoHatch' && Math.hypot(o.x - up.at(cargo.u, 0)[0], o.y - up.at(cargo.u, 0)[1]) < 2);
    // sonst eine Stelle außerhalb der abgeschlossenen Kammern, möglichst mit Platz für Luke und Leiter
    const open = (q) => !(low.closed || []).some(([a, b]) => q > a - CELL && q < b + CELL) && !S.masts.some((m) => Math.abs(m.u - q) < 45);
    const ladderFree = (q) => low.free('shipLadder', q, 0, 0, 0, { inset: 0, pad: -4, keep: false });
    // (die Luke nie auf einer Wand des Decks darüber)
    const noWall = (q) => !Y.floor(up.f).walls.some((w) => {
      const a = up.g.local(w.x1, w.y1)[0];
      const b = up.g.local(w.x2, w.y2)[0];
      return Math.min(a, b) < q + 40 && Math.max(a, b) > q - 40;
    });
    const tests = [(q) => open(q) && ladderFree(q) && up.free('cargoHatch', q, 0, 0, 4, { inset: 8, pad: -2, keep: 'doors' }), (q) => open(q) && ladderFree(q) && noWall(q), (q) => open(q) && noWall(q), open];
    const u = cargo ? cargo.u : tests.reduce((r, test) => r ?? cand.find(test), undefined) ?? cand[0];
    if (u == null) continue;
    if (hatchObj) hatchObj.v = 3;
    else up.put('cargoHatch', u, 0, 0, 4, { solid: false });
    // Leiter unter der Luke, notfalls ein Stück verschoben (nicht durch ein Schott)
    const du = [0, HALF, -HALF, CELL, -CELL, 3 * HALF, -3 * HALF, 2 * CELL, -2 * CELL].find((k) => ladderFree(u + k)) ?? 0;
    low.put('shipLadder', u + du, 0, 0, 0, { solid: false });
    low.block(u + du, 0, 70, 140);
    S.hatches.push({ u, deck: up, kind: 'access', to: low });
  }
}

// --- Steuer ------------------------------------------------------------------------------------------------------------
function steering(Y, P, S) {
  const M = S.main;
  const L = S.L;
  const helm = S.spec.helm;
  // Ruderblatt hinter dem Heck (nicht beim Langschiff, Boot und Luftschiff)
  if (['cog', 'caravel', 'carrack', 'galleon', 'galley'].includes(S.type) && !S.wreck) M.put('rudder', L + 70 - 16, 0, 0, 0, { block: false });
  if (S.wreck) return;
  /** Steuer an der ersten freien Stelle zwischen u0 und u1 (Mittellinie, dann leicht seitlich); zuletzt erzwungen. */
  const place = (d, t, u0, u1, force = true) => {
    for (const dv of [0, HALF, -HALF]) for (let u = snapH(u0); u <= u1; u += HALF) {
      const o = d.tryPut(t, u, dv);
      if (o) return [o, u, dv];
    }
    if (!force) return null;
    const u = snapH(Math.max(d.g.ua + CELL, Math.min(d.g.ub - CELL, u0)));
    return [d.put(t, u, 0), u, 0];
  };
  if (helm === 'tiller') {
    // Pinne vom Ruderkopf nach vorn: unter dem Achterdeck (Kogge, Karavelle), bei der Galeere auf der Heckplattform;
    // in einer kurzen Kajüte kürzer, damit sie nicht durchs Schott ragt
    const d = S.type === 'galley' && S.ups.aft ? S.ups.aft : M;
    const room = S.aft && d === M ? S.aft - 40 : d.g.ub - d.g.ua - 60;
    const s = Math.max(0.45, Math.min(1, room / 210));
    const u = L - 25 - (210 * s) / 2;
    if (!d.tryPut('tiller', u, 0, 0, 0, { s, keep: false })) d.put('tiller', u, 0, 0, 0, { s });
  } else if (helm === 'whipstaff') {
    const navyWheel = S.type === 'galleon' && (S.role === 'navy' || S.role === 'pirate');
    const A = S.ups.aft;
    // Steuerrad auf dem Achterdeck zwischen Brüstung und Poop (nicht auf den Leitern), Kompasshaus davor
    const wheel = navyWheel && A ? place(A, 'shipWheel', L - S.aft + CELL, (S.poop ? L - S.poop - 2 * CELL : L - CELL), false) : null;
    if (wheel) A.tryPut('binnacle', wheel[1] - CELL, wheel[2]);
    else {
      // Kolderstock unter dem Achterdeck, gleich vor der Kajüte
      const ws = place(M, 'whipstaff', L - S.aft + 105, Math.max(L - S.aft + 105, S.cab0 - CELL));
      M.tryPut('binnacle', ws[1] + CELL, ws[2]) || M.tryPut('binnacle', ws[1] - CELL, ws[2]);
    }
  } else if (helm === 'wheel') {
    const d = S.ups.aft || M;
    const u0 = S.ups.aft ? L - S.aft + 140 : L - 175;
    const w = place(d, 'shipWheel', u0, d.g.ub - CELL);
    d.tryPut('binnacle', w[1] - CELL, w[2]);
  } else if (helm === 'oar') {
    // Seitenruder an Steuerbord achtern, außen
    const u = snapH(L * 0.86);
    M.put('steeringOar', u, M.h(u) + 30, 0, 0, { block: false });
  } else if (helm === 'sweep') {
    M.put('steeringOar', L + 80, 0, 0, 0, { block: false });
  }
}

// --- Bug und Heck --------------------------------------------------------------------------------------------------
function ends(Y, P, S) {
  const M = S.main;
  const L = S.L;
  if (S.wreck) return;
  const bowTop = S.ups.fore || M;
  if (S.type === 'longship') {
    M.put('stemPost', -(55 - 22), 0, 0, 0, { block: false });
    M.put('sternPost', L + 55 - 22, 0, 0, 0, { block: false });
    return;
  }
  if (S.type === 'galley') {
    const v = lenV('galleySpur', 0.9 * S.B);
    M.put('galleySpur', -((v * HALF) / 2 - 10), 0, 0, v, { block: false });
    return;
  }
  if (S.type === 'galleon') {
    // Galion vor dem Steven, darüber das Bugspriet
    const bv = lenV('beakhead', 0.4 * S.B * 1.6);
    M.put('beakhead', -(70 - 8), 0, 0, bv, { block: false });
    M.put('figurehead', -(55 - 14) - 105, 0, 0, P.int(3), { block: false });
  } else if (S.type === 'carrack') M.put('figurehead', -(55 - 14), 0, 0, P.int(3), { block: false });
  if (['cog', 'caravel', 'carrack', 'galleon'].includes(S.type)) {
    const len = S.type === 'cog' ? 0.22 * L : S.type === 'caravel' ? 0.25 * L : 0.33 * L;
    const v = lenV('bowsprit', len);
    bowTop.put('bowsprit', -((v * HALF) / 2 - 70), 0, 0, v, { block: false });
  }
  // Abortkasten der Kogge an Steuerbord des Achterdecks
  if (S.type === 'cog' && S.ups.aft) {
    const u = snapH(L - S.aft / 2);
    S.ups.aft.put('privy', u, S.ups.aft.h(u) + 28, 0, 0, { block: false });
  }
}

// --- Besondere Decks -------------------------------------------------------------------------------------------------
function galleyBenches(Y, P, S) {
  const M = S.main;
  const L = S.L;
  // Bänke von der Mittelgang-Kante (Corsia, ein Feld frei) zur Bordwand, je Feld eine, dazu der Riemen nach außen
  const u0 = snapH(Math.max(S.fore + CELL, S.G.bowLen * 0.8));
  const u1 = snapH(L - (S.aft || S.G.sternLen) - CELL);
  const oarV = lenV('oar', S.small ? 280 : 350);
  for (let u = u0; u <= u1; u += CELL) {
    const hu = M.h(u);
    if (hu < 70) continue;
    const len = hu - HALF;
    const s = len / 175;
    for (const side of [1, -1]) {
      const rot = hullOutRot(M.g, u, side);
      const [x, y] = M.at(u, side * (HALF + len / 2));
      Y.put(0, 'rowingBench', x, y, rot, 0, { s, solid: true });
      if (side === S.inboard) continue; // eingeholt: zur Bordwand des Gegners hin
      const [ox, oy] = M.at(u, side * (hu - (56 - (oarV * HALF) / 2)));
      Y.put(0, 'oar', ox, oy, rot, oarV, { block: false });
    }
  }
  // Mittelgang frei halten
  for (let u = u0; u <= u1; u += 2 * CELL) M.keep(u, 0, 30);
  // Feuerkiste an Backbord mittschiffs
  const uf = snapH(L * 0.55);
  if (!S.wreck) M.tryPut('firebox', uf, -(M.h(uf) - 45), 0, 0, { keep: false });
}
function longshipDeck(Y, P, S) {
  const M = S.main;
  const L = S.L;
  M.put('mastFish', S.mainMast?.u ?? snapH(L * 0.47), 0, 0, 0, { solid: false, block: false });
  // Seekisten als Ruderbänke beiderseits, Schilde außen an der Reling, Riemen auf der Mittellinie
  const u0 = snapH(L * 0.18);
  const u1 = snapH(L * 0.84);
  for (let u = u0; u <= u1; u += 47) {
    if (Math.abs(u - (S.mainMast?.u ?? -999)) < 60) continue;
    for (const side of [1, -1]) {
      const rot = hullOutRot(M.g, u, side);
      const [x, y] = M.at(u, side * (M.h(u) - 30));
      Y.tryPut(0, 'seaChest', x, y, rot, P.int(3), { deck: M.room, inset: 2, keep: false });
    }
  }
  for (let u = u0 + 35; u <= u1 - 35; u += 140) {
    for (const side of [1, -1]) {
      const [x, y] = M.at(u, side * (M.h(u) + 6));
      Y.put(0, 'shieldRow', x, y, hullOutRot(M.g, u, side), P.int(5), { block: false });
    }
  }
  if (!S.wreck) {
    const ov = lenV('oar', 0.45 * L);
    for (const v of [-18, 18]) M.put('oar', snapH(L * 0.3), v, 0, ov, { block: false });
  }
}
function bargeDeck(Y, P, S) {
  const M = S.main;
  const L = S.L;
  // Deckshaus achtern (Wände siehe layout), ein Feld Laufgang an beiden Seiten frei
  const { ua, ub, dw, dl } = S.house;
  for (let u = snapH(ua - CELL); u < ub + CELL; u += HALF) for (const side of [1, -1]) M.keep(u, side * (dw + (M.h(u) - dw) / 2), Math.max(10, (M.h(u) - dw) / 2));
  M.tryPut('bunk', ua + dl / 2, dw - 35, 0, 0, { keep: false });
  M.tryPut(S.spec.cook === 'stove' ? 'stove' : 'firebox', ub - 50, -(dw - 45), 90, 0, { keep: false });
  M.tryPut('tableSquare', ua + dl / 2, -10, 0, 0);
  if (Y.known('lantern')) M.put('lantern', ua + dl / 2 + 40, dw - 80, 0, 0, { block: false });
  for (let u = ua - CELL; u > S.G.bowLen; u -= 2 * CELL) M.keep(u, 0, 10);
  // Ladung mittschiffs unter Persenningen
  const roleCargo = S.role === 'smuggler' ? 'crateStack' : 'tarpCargo';
  for (let u = snapH(S.G.bowLen + 140); u + 105 < ua - 70; u += 245) M.tryPut(roleCargo, u, 0, 0, P.int(3), { inset: 70 });
}
function boatDeck(Y, P, S) {
  const M = S.main;
  const L = S.L;
  // Duchten quer, je Feld eine; Riemen auf den Dollborden
  for (let u = snapH(L * 0.3); u < L * 0.85; u += CELL) {
    const hu = M.h(u);
    if (hu < 20) continue;
    M.put('bench', u, 0, 0, 0, { s: Math.max(0.2, (2 * hu) / 216), solid: false });
  }
  const ov = lenV('oar', Math.min(280, 2.4 * S.B));
  for (const side of [1, -1]) {
    const u = snapH(L * 0.5);
    M.put('oar', u, side * (M.h(u) + 10), side > 0 ? 180 : 0, ov, { block: false });
  }
  if (!S.wreck) M.tryPut('barrel', L * 0.82, 0, 0, P.int(9), { s: 0.6, keep: false, inset: 0 });
}
function airshipDeck(Y, P, S) {
  const M = S.main;
  const L = S.L;
  const u = snapH(L * 0.48);
  M.put('arcaneCore', u, 0);
  // Flossen außen bei t 0,25 und 0,85, Luftschraube achtern
  for (const t of [0.25, 0.82]) {
    const uu = snapH(t * L);
    for (const side of [1, -1]) {
      const [x, y] = M.at(uu, side * (M.h(uu) + 24));
      Y.put(0, 'fin', x, y, hullOutRot(M.g, uu, side), 0, { block: false });
    }
  }
  if (!S.wreck) M.put('propeller', L + 40 - 6, 0, 0, 0, { block: false });
}

// --- Geschütze -------------------------------------------------------------------------------------------------------
function guns(Y, P, S) {
  const M = S.main;
  if (S.wreck && P.R() < 0.4) return;
  const armed = S.role === 'navy' || S.role === 'pirate';
  const gunpowder = ['carrack', 'galleon', 'caravel', 'airship'].includes(S.type);
  // Mitteldeck: zwei bis vier Kanonen je Seite (Handel und Adel wenige), mit Abstand zu Wanten und Leitern
  if (gunpowder && S.type !== 'airship') {
    const want = armed ? (S.small ? 2 : S.big ? 4 : 3) : S.role === 'merchant' ? 1 : 0;
    const u0 = (S.fore || S.G.bowLen * 0.6) + CELL;
    const u1 = S.L - (S.aft || S.G.sternLen) - CELL;
    const cand = [];
    for (let u = snapH(u0); u <= u1; u += HALF) cand.push(u);
    for (const side of [1, -1]) {
      let made = 0;
      let last = -1e9;
      for (const u of cand) {
        if (made >= want) break;
        if (u - last < 2.5 * CELL) continue;
        const rot = hullOutRot(M.g, u, side);
        const [x, y] = M.at(u, side * (M.h(u) - 46));
        if (Y.tryPut(0, 'cannon', x, y, rot, 0, { deck: M.room, inset: -30, pad: 6 })) {
          made++;
          last = u;
        }
      }
    }
  }
  // Drehbassen auf den Brüstungen der Aufbauten (alle zwei Felder)
  if (armed && gunpowder) {
    for (const d of [S.ups.fore, S.ups.aft, S.ups.poop].filter(Boolean)) {
      for (let u = snapH(d.g.ua + CELL); u < d.g.ub - CELL; u += 2 * CELL) {
        for (const side of [1, -1]) {
          const [x, y] = d.at(u, side * (d.h(u) - 22));
          Y.tryPut(d.f, 'swivelGun', x, y, hullOutRot(d.g, u, side), 0, { deck: d.room, inset: -40 });
        }
      }
    }
  }
  // Galeere: schweres Buggeschütz und zwei leichte auf der Rambade, alle nach vorn
  if (S.type === 'galley' && S.ups.fore) {
    const d = S.ups.fore;
    const u = snapH(d.g.ub - 110);
    d.tryPut('galleyGun', u, 0, 0, 0, { inset: 0, keep: false });
    for (const side of [1, -1]) d.tryPut('cannon', u + 20, side * Math.max(40, d.h(u) - 40), 0, 0, { inset: -10, keep: false });
  }
  // Balliste: Kogge und Langschiff (Fantasie), Luftschiff an der Reling
  if (armed && (S.type === 'cog' || S.type === 'airship') && Y.known('ballista')) {
    const d = S.type === 'cog' ? S.ups.aft || M : M;
    for (const side of S.type === 'airship' ? [1, -1] : [1]) {
      const u = snapH(S.type === 'airship' ? S.L * 0.32 : d.g.ua + (d.g.ub - d.g.ua) / 2);
      const [x, y] = d.at(u, side * (d.h(u) - 72));
      Y.tryPut(d.f, 'ballista', x, y, hullOutRot(d.g, u, side), 0, { deck: d.room, inset: -20 });
    }
  }
}

// --- Kajüten unter den Aufbauten -------------------------------------------------------------------------------------
function cabins(Y, P, S) {
  const M = S.main;
  const L = S.L;
  const rich = S.role === 'noble';
  if (S.aft) {
    // Große Kajüte achtern (Schotten siehe layout), Offizierskajüten an den Seiten des Steuerraums
    const cab0 = S.cab0;
    for (const { side, a } of S.officers || []) {
      const [x, y] = M.at(a + (cab0 - a) / 2, side * (M.h(cab0) - 50));
      Y.tryPut(0, 'cot', x, y, M.rot(), P.int(3), { deck: M.room, inset: 10 });
    }
    // Heckfenster in der Kajüte (Spiegel)
    const hL = M.h(L - 1);
    if (hL > 50) for (const v of hL > 140 ? [-hL * 0.55, 0, hL * 0.55] : [0]) M.capOpening(L, v, 'window', 42);
    const cab = (t, u, v, turn = 0, val = 0, opt = {}) => M.tryPut(t, u, v, turn, val, { inset: 14, ...opt });
    const mid = (cab0 + L) / 2;
    const hw = M.h(mid);
    if (hL > 80) cab('sternBench', L - 40, 0, 180, lenV('sternBench', Math.min(2 * hL - 70, 420)), { keep: false });
    if (rich) {
      cab('rug', mid, 0, 90, P.int(4), { solid: false, block: false });
      cab('bed', mid, hw - 60, 0, P.int(4)) || cab('cot', mid, hw - 45, 0, P.int(3));
      cab('desk', mid - 20, -(hw - 50), 90) || cab('chest', mid, -(hw - 40), 90);
      cab('bookshelf', cab0 + 30, -(hw - 30), 0);
    } else {
      cab('mapTable', mid, 0, 90) || cab('tableSquare', mid, 0, 0);
      cab('chair', mid - 70, 0, -90);
      cab(S.role === 'pirate' ? 'treasure' : 'chest', mid, hw - 45, 90, P.int(9)) || cab('chest', mid + 40, hw - 50, 90);
      cab('cot', mid, -(hw - 45), 0, P.int(3)) || cab('bunk', mid, -(hw - 40), 0);
    }
    cab('lantern', mid + 50, hw * 0.4, 0, 0, { solid: false, block: false });
  }
  if (S.fore) {
    // Raum unter der Back: Ankerwinde, Hängematten der Mannschaft oder Vorräte; Kombüse auf der Galeone
    const u1 = S.fore;
    const g0 = Math.max(S.G.bowLen * 0.35, 70);
    const room = (t, u, v, turn = 0, val = 0, opt = {}) => M.tryPut(t, u, v, turn, val, { inset: 12, ...opt });
    if (S.type !== 'galley' && S.role !== 'navy') room('windlass', snapH(g0 + 40), 0) || room('windlass', snapH((g0 + u1) / 2), 0);
    if (S.spec.cook === 'stove' && S.type === 'galleon') room('galleyStove', u1 - 80, -(M.h(u1) - 70), 90);
    for (let u = u1 - 90; u > g0; u -= 70) {
      if (S.night) room('hammock', u, M.h(u) * 0.45, 0, P.int(3), { keep: false }) && room('hammock', u, -M.h(u) * 0.45, 0, P.int(3), { keep: false });
      else room(P.pick(['barrel', 'crate', 'sack']), u, (P.R() < 0.5 ? 1 : -1) * (M.h(u) - 34), 0, P.int(9));
    }
  }
}

// --- Untergeschosse ----------------------------------------------------------------------------------------------------
/** Batteriedeck: Geschütze hinter Pforten, Hängematten, Backschaften, Pumpen, Konstabler- und Vorratskammer. */
function gunDeck(Y, P, S, d) {
  const L = S.L;
  const armed = S.role === 'navy' || S.role === 'pirate';
  // Konstablerkammer achtern mit zwei Heckgeschützen
  const ug = d.ug;
  const hL = d.h(L - 1);
  if (hL > 70) {
    for (const v of [-hL * 0.5, hL * 0.5]) {
      d.capOpening(L, v, 'window', 42);
      d.tryPut('cannon', L - 60, v, 180, 0, { inset: -40, keep: false });
    }
  }
  // Bootsmannslast vorn (oder die Arrestzelle, siehe Glanzstück „brig“ in ship-site.js)
  const uf = d.uf;
  if (!d.brig) for (let u = uf - 50; u > 50; u -= 75) d.tryPut(P.pick(['crate', 'ropeCoil', 'barrel']), u, (P.R() < 0.5 ? 1 : -1) * Math.max(0, d.h(u) - 40), 0, P.int(9), { inset: 10 });
  // Geschütze an beiden Seiten alle 2,5–3 Felder zwischen t 0,12 und 0,9, mit Stückpforten
  const step = S.big ? 2.5 * CELL : 3 * CELL;
  const want = armed ? 99 : 2;
  const u0 = Math.max(uf + CELL, 0.12 * L);
  for (const side of [1, -1]) {
    let made = 0;
    for (let u = snapH(u0 + (side > 0 ? 0 : HALF)); u < Math.min(ug - CELL, 0.9 * L) && made < want; u += step) {
      if (S.masts.some((m) => Math.abs(m.u - u) < 50)) u += HALF;
      const rot = hullOutRot(d.g, u, side);
      const [x, y] = d.at(u, side * (d.h(u) - 46));
      if (!Y.tryPut(d.f, 'cannon', x, y, rot, 0, { deck: d.room, inset: -30, pad: 6 })) continue;
      d.edgeOpening(u, side, 'window', 42);
      made++;
    }
  }
  // Pumpen am Großmast, Gangspill (Galeone) unter dem oberen
  if (S.mainMast) d.tryPut('shipPumps', S.mainMast.u + 70, 0, 0, 0, { inset: 10 });
  if (S.type === 'galleon') d.tryPut('capstan', snapH(L - S.aft - 70), 0, 0, 0, { inset: 10 });
  // Hängematten (nachts) oder Backschaften zwischen den Geschützen
  for (let u = snapH(u0 + CELL); u < ug - CELL; u += S.night ? 70 : 210) {
    for (const side of [1, -1]) {
      const v = side * d.h(u) * 0.42;
      if (S.night) d.tryPut('hammock', u, v, 0, P.int(3));
      else if (d.tryPut('tableSquare', u, v, 0, 0, { inset: 30 })) d.tryPut('stool', u + 62, v, 0, 0) && d.tryPut('stool', u - 62, v, 0, 0);
    }
  }
  // Kajüte der Konstabler: Pulverfässchen und Kugeln
  d.tryPut('shotRack', ug + 60, d.h(ug) - 50, 90, 0, { inset: 8 });
}

/** Laderaum: Ballast, Fässer und Ballen nach Rolle, Kabelgatt vorn, Pulverkammer, Brotraum, Herd am Großmast. */
function holdDeck(Y, P, S, d) {
  const L = S.L;
  const ua = d.g.ua;
  const ub = d.g.ub;
  const armed = S.role === 'navy' || S.role === 'pirate';
  void armed;
  // Pulverkammer achtern (Wand siehe layout) – ohne Licht
  if (d.magazine) {
    const um = d.magazine[0];
    d.tryPut('powderKegs', um + 60, d.h(um + 60) * 0.4, 0, P.int(9), { inset: 8, keep: false });
    d.tryPut('powderKegs', um + 60, -d.h(um + 60) * 0.4, 0, P.int(9), { inset: 8, keep: false });
  }
  // Kabelgatt vorn
  const uc = snapH(ua + Math.max(90, (d.g.bowLen - ua) * 0.8));
  if (d.h(uc) > 70) d.tryPut('cableCoil', uc, 0, 0, 0, { inset: 0 });
  // Herd am Großmast (Karacke, Vasa)
  if (S.spec.cook === 'hearth' && S.mainMast) d.tryPut('brickHearth', S.mainMast.u - 140, 0, 0, 0, { inset: 6 }) || d.tryPut('brickHearth', S.mainMast.u + 140, 0, 0, 0, { inset: 6 });
  // Ballast längs des Kiels, Ladung an beiden Seiten
  for (let u = snapH(ua + 3 * CELL); u < ub - 3 * CELL; u += 245) d.tryPut('ballast', u, 0, 0, P.int(9), { solid: false, inset: 0 });
  const cargo = {
    merchant: ['caskTier', 'bales', 'tarpCargo', 'crateStack', 'barrelRack'],
    navy: ['caskTier', 'caskTier', 'barrelRack', 'sack', 'shotRack'],
    pirate: ['crateStack', 'caskTier', 'barrelRack', 'chest', 'bales'],
    noble: ['barrelRack', 'chest', 'crateStack', 'bales'],
    smuggler: ['crateStack', 'bales', 'caskTier', 'barrelRack'],
  }[S.role] || ['caskTier', 'bales', 'crateStack'];
  for (const side of [1, -1]) {
    for (let u = snapH(ua + 2 * CELL); u < ub - CELL; u += HALF) {
      if (d.closed.some(([a, b]) => u > a - HALF && u < b + HALF)) continue;
      const t = P.pick(cargo);
      const [w, hh] = Y.dims(t, 0);
      const across = w > hh; // breite Stücke quer
      const half = across ? w / 2 : Math.max(w, 0) / 2;
      const v = side * (d.h(u) - half - 10);
      if (Math.abs(v) < half + 20) continue;
      if (d.tryPut(t, u + hh / 2, v, across ? 90 : 0, P.int(9), { inset: 6 })) u += hh;
    }
  }
  // Schmuggler: verborgene Kammer vorn hinter einer Geheimtür (Wand siehe layout)
  if (d.secret) {
    const us = d.secret[1];
    d.tryPut('crateStack', (ua + us) / 2 + 20, 0, 0, 0, { inset: 4, keep: false }) || d.tryPut('crate', (ua + us) / 2 + 20, 0, 0, 0, { inset: 4, keep: false });
  }
}

// --- Mastkörbe -------------------------------------------------------------------------------------------------------
function tops(Y, P, S) {
  for (const m of S.masts) {
    if (m.lateen && !m.main) continue;
    const f = m.deck.f + 1;
    const dd = m.main ? Math.max(3, Math.min(8, Math.round((0.3 * S.B) / HALF))) : Math.max(3, Math.min(7, Math.round((0.25 * S.B) / HALF)));
    const [x, y] = m.deck.at(m.u, 0);
    const r = (dd * HALF) / 2;
    // Mastkorb ein Stockwerk über dem Deck des Masts, nur über die Wanten zu erreichen
    if (S.type === 'carrack' || S.type === 'galleon') {
      Y.room(f, { k: 'circle', cx: snapH(x), cy: snapH(y), r: Math.max(HALF, snapH(r)), floor: 'wood', wall: 'rail' });
      Y.put(f, 'fightingTop', snapH(x), snapH(y), S.rot, dd, { solid: false });
    } else {
      Y.room(f, { k: 'circle', cx: snapH(x), cy: snapH(y), r: HALF, floor: 'wood', wall: 'rail' });
      Y.put(f, 'crowsNest', snapH(x), snapH(y), 0, 0, { solid: false });
    }
  }
}

// --- Mitteldeck: Gangspill, Pumpen, Feuerstelle, Kram an Reling und Masten -----------------------------------------------
function waistDress(Y, P, S) {
  const M = S.main;
  const L = S.L;
  if (['boat'].includes(S.type)) return;
  const u0 = (S.fore || S.G.bowLen * 0.5) + HALF;
  const u1 = L - (S.aft || S.G.sternLen * 0.5) - HALF;
  if (!S.wreck) {
    if (S.type === 'galleon' || S.type === 'carrack') M.tryPut('capstan', snapH(L - S.aft - 105), 0, 0, 0, { inset: 30 }) && M.block(snapH(L - S.aft - 105), 0, 150, 150);
    if (S.type === 'cog' && S.ups.aft) S.ups.aft.tryPut('capstan', snapH(L - S.aft / 2 + 35), 0, 0, 0, { inset: 20 });
    if (S.mainMast && S.mainMast.deck === M && !['longship', 'galley', 'barge'].includes(S.type)) M.tryPut('shipPumps', S.mainMast.u + 70, 0, 0, 0, { inset: 20 });
    if (S.spec.cook === 'firebox' && S.type !== 'galley') M.tryPut('firebox', snapH(u0 + 70), 0, 0, 0, { inset: 30 }) || M.tryPut('firebox', snapH(u0 + 140), 0, 0, 0, { inset: 30 });
    if (S.spec.cook === 'hearth' && !S.lows.some((d) => d.hold)) M.tryPut('firebox', snapH(u0 + 70), 0, 0, 0, { inset: 30 });
  }
  // Kram in Gruppen an der Reling und am Mast: Fässer, Kisten, Taurollen – die Seitengänge bleiben frei
  const role = S.role;
  const kinds = role === 'merchant' ? ['crate', 'barrel', 'sack', 'crateStack', 'ropeCoil'] : role === 'navy' ? ['shotRack', 'ropeCoil', 'barrel', 'waterButt'] : role === 'pirate' ? ['barrel', 'crate', 'ropeCoil', 'chest', 'net'] : role === 'noble' ? ['ropeCoil', 'barrel', 'henCoop'] : ['crate', 'barrel', 'sack', 'net'];
  const groups = S.small ? 2 : S.big ? 5 : 3;
  const spots = [];
  for (let u = snapH(u0); u <= u1; u += HALF) for (const side of [1, -1]) spots.push([u, side]);
  let made = 0;
  for (const [u, side] of shuffle(spots, P.R)) {
    if (made >= groups) break;
    const t = P.pick(kinds);
    const [w, hh] = Y.dims(t, 0);
    const v = side * (M.h(u) - Math.max(w, hh) / 2 - 12);
    if (Math.abs(v) < 60) continue;
    if (!M.tryPut(t, u, v, P.int(4) * 90 + P.rnd(-8, 8), P.int(9), { inset: 10 })) continue;
    made++;
    // ein, zwei kleine Stücke daneben
    for (let k = 0; k < 2; k++) {
      const t2 = P.pick(['barrel', 'crate', 'sack', 'ropeCoil']);
      M.tryPut(t2, u + (k ? 1 : -1) * P.rnd(55, 75), v + P.rnd(-10, 10) - side * P.rnd(0, 20), P.rnd(0, 360), P.int(9), { inset: 10 });
    }
  }
  // Deckladung beim Händler
  if (role === 'merchant' && !S.small && !S.wreck) {
    const u = snapH(u0 + (u1 - u0) * 0.3);
    M.tryPut('tarpCargo', u, 0, 90, P.int(3), { inset: 40 }) || M.tryPut('crateStack', u, 0, 0, 0, { inset: 30 });
  }
}

// --- Licht -------------------------------------------------------------------------------------------------------------
function lights(Y, P, S) {
  if (S.wreck) return;
  const L = S.L;
  // Hecklaternen: nachts und abends; die Galeone trägt drei auf der Poop
  if (S.night && !['boat'].includes(S.type)) {
    const d = S.ups.poop || S.ups.aft || S.main;
    const n = S.type === 'galleon' && S.ups.poop ? 3 : 1;
    const hL = d.h(L - 1);
    for (let i = 0; i < n; i++) d.put('shipLantern', L + 38 - 34, n === 1 ? 0 : (i - 1) * Math.max(40, hL * 0.7), 0, 0, { block: false });
    // Laternen an den Aufbauten
    if (S.aft) S.main.put('hangingLantern', L - S.aft - 25, 0, 0, 0, { block: false });
    if (S.fore) S.main.put('hangingLantern', S.fore + 25, 0, 0, 0, { block: false });
  }
  // Unter Deck: Hängelaternen auf der Mittellinie (nachts etwa alle 6 Felder, tagsüber alle 10), nicht in der Pulverkammer
  for (const d of S.lows) {
    const step = (S.night ? 6 : 10) * CELL;
    for (let u = d.g.ua + step / 2; u < d.g.ub - CELL; u += step) {
      if (d.magazine && u > d.magazine[0] - 20) continue;
      const uu = snapH(u);
      if (S.masts.some((m) => Math.abs(m.u - uu) < 40) || S.hatches.some((q) => Math.abs(q.u - uu) < 80)) continue;
      d.put('hangingLantern', uu, 0, 0, 0, { block: false });
    }
  }
}

// --- Beiboot ---------------------------------------------------------------------------------------------------------
function shipBoat(Y, P, S) {
  const M = S.main;
  S.tow = null;
  if (['boat', 'galley', 'airship', 'barge', 'longship'].includes(S.type)) return;
  // große Galeone: Großboot auf Klampen im Mitteldeck zwischen Fock- und Großmast; sonst geschleppt achtern
  if (S.type === 'galleon' && S.big) {
    const fm = S.masts[0];
    const mm = S.mainMast;
    if (fm && mm && mm.u - fm.u > 6 * CELL) {
      const u = snapH((fm.u + mm.u) / 2);
      if (M.tryPut('shipBoat', u, 0, 0, 1, { inset: 20 })) return;
    }
  }
  if (S.small) return;
  S.tow = { u: S.L + 3 * CELL + 50 }; // in ship-site.js gesetzt, sobald klar ist, ob dort Wasser ist
}
