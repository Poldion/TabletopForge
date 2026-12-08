// Kartenbauer: Generator „Regional- und Reisekarte“ – Landschaft von 30 bis gut 700 Meilen Breite für Reisen in Tagen
// statt Feldern, im Stil alter Landkarten (Berge im Profil, Baumsymbole, Ortssymbole nach Rang, Kompass, Maßstab,
// Kartusche) in Farbe oder als Tusche auf Pergament. Ablauf nach der Forschungsnotiz zur Regionalkarte:
// Gelände mit Abtragung (region-land.js) → Flüsse, Küsten, Seen (region-water.js) → Orte, Burgen, Straßen
// (region-people.js) → Wald, Sumpf, Wüste, Farbzonen (region-cover.js) → Symbole, Felder, Brücken, besondere Orte,
// Kartenschmuck → Namen (region-names.js, region-labels.js). Ergebnis ist eine gewöhnliche, frei bearbeitbare Szene
// (scale 'region'); Spielraster und Reisewerkzeug lesen scene.region und regionTerrain() (region-terrain.js).
import { CELL, newScene, rng, hashStr, chamfer, marchingSquares } from '../mb-geom.js';
import { buildLand } from './region-land.js';
import { traceRivers, riverStrokes, waterPolys } from './region-water.js';
import { placeSettlements, buildRoads, MOUNT_H, HILL_H } from './region-people.js';
import { landCover, groundZones, components, cellsPoly } from './region-cover.js';
import { makeNamer } from './region-names.js';
import { Labeler } from './region-labels.js';
import { WIDE_RIVER } from './region-terrain.js';
import { Mask, clamp, sstep, dist, nearOnLine, segCross, RG_SIZE, fbm, layerFog } from './region-util.js';

/** Maßstäbe: Meilen je Feld des Sechseckrasters (Reisetempo 5e: 24 Meilen am Tag, 6-Meilen-Feld = Vierteltag). */
export const REGION_SCALES = { local: { hexMiles: 1 }, county: { hexMiles: 3 }, realm: { hexMiles: 6 }, continent: { hexMiles: 24 } };
/** Kartengröße in Feldern zu 70 px (5600 × 3150 px) und Größe eines Sechsecks (Abstand gegenüberliegender Seiten). */
export const REGION_COLS = 80;
export const REGION_ROWS = 45;
export const HEX_PX = 186;
export const REGION_DEFAULTS = { scale: 'realm', style: 'colour', climate: 'temperate', land: 'coast', settlement: 'settled', wildness: 0.5, name: '', relief: 'auto' };

// Bits im feinen Belegungsraster
const WATER = 1;
const RIVER = 2;
const ROAD = 4;
const PLACE = 8;
const RELIEF = 16;
const WOOD = 32;
const FIELD = 64;
const FURN = 128;

const sz = (t) => RG_SIZE[t] || [40, 40];
/** Orte und besondere Orte sind auf Karten mit kleinem Ausschnitt größer gezeichnet. */
const SYM = { local: 1.45, county: 1.2, realm: 1, continent: 1.1 };
// halbe Breite der Ortssymbole (wie SETTLE_R in region-terrain.js)
const SETTLE_HALF = { rgCity: 48, rgTown: 32, rgMarket: 23, rgVillage: 17, rgHamlet: 11 };

/** Eckdaten prüfen und ergänzen. */
function norm(params = {}) {
  const p = { ...REGION_DEFAULTS, ...params };
  const one = (v, list, d) => (list.includes(v) ? v : d);
  p.scale = one(p.scale, Object.keys(REGION_SCALES), 'realm');
  p.style = one(p.style, ['colour', 'parchment', 'illustrated'], 'colour');
  p.climate = one(p.climate, ['temperate', 'cold', 'dry', 'wet'], 'temperate');
  p.land = one(p.land, ['inland', 'coast', 'bay', 'peninsula', 'islands', 'lakes'], 'coast');
  p.settlement = one(p.settlement, ['settled', 'frontier', 'wild'], 'settled');
  p.relief = one(p.relief, ['auto', 'lowland', 'hills', 'range_edge', 'range', 'highland'], 'auto');
  const w = Number(p.wildness);
  p.wildness = Number.isFinite(w) ? clamp(w, 0, 1) : 0.5;
  p.name = typeof p.name === 'string' ? p.name.trim().slice(0, 40) : '';
  return p;
}

/** Gelände je Maßstab, wenn nichts gewählt ist. */
function autoRelief(P, scale, land) {
  if (scale === 'continent') return 'continent';
  const opts = {
    local: [['lowland', 25], ['hills', 45], ['range_edge', 20], ['highland', 10]],
    county: [['lowland', 15], ['hills', 35], ['range_edge', 30], ['range', 10], ['highland', 10]],
    realm: [['hills', 20], ['range_edge', 40], ['range', 30], ['highland', 10]],
  }[scale];
  let r = P.R() * opts.reduce((s, o) => s + o[1], 0);
  for (const [k, w] of opts) if ((r -= w) <= 0) return land === 'islands' && k === 'range_edge' ? 'range' : k;
  return 'hills';
}

/**
 * Regionalkarte erzeugen. params: siehe REGION_DEFAULTS; o: { seed, uid(), lang ('de'|'en': Sprache der Namen) }.
 * Liefert { scene, rooms: [] }.
 */
export function generate(params = {}, o = {}) {
  const p = norm(params);
  const TT = [];
  let t0 = performance.now();
  const tm = (k) => {
    const t = performance.now();
    TT.push(`${k} ${Math.round(t - t0)}`);
    t0 = t;
  };
  const seed = (o.seed ?? 1) >>> 0;
  const P = rng(seed);
  let nid = 0;
  const uid = o.uid || (() => `rg${(nid++).toString(36)}`);
  const lang = o.lang === 'de' || p.lang === 'de' ? 'de' : 'en';
  const W = REGION_COLS * CELL;
  const H = REGION_ROWS * CELL;
  const hexMiles = REGION_SCALES[p.scale].hexMiles;
  const pxPerMile = HEX_PX / hexMiles;
  const ill = p.style === 'illustrated';
  // bemalt: Orte als große, farbige Bilder
  const K = (SYM[p.scale] || 1) * (ill ? 1.75 : 1);
  const relief = p.relief === 'auto' ? autoRelief(rng(seed + 7), p.scale, p.land) : p.relief;
  const cfg = { W, H, seed, scale: p.scale, land: p.land, relief, climate: p.climate, density: p.settlement, wildness: p.wildness, pxPerMile, ill };

  tm('start');
  // --- Gelände, Wasser --------------------------------------------------------------------------------------------
  const L = buildLand(cfg);
  const { gw, gh, n, G, h, sea, lake, X, Y } = L;
  tm('land');
  const { rivers } = traceRivers(L, rng(seed + 11));
  tm('rivers');
  const wp = waterPolys(L, rng(seed + 12));
  tm('polys');
  const names = makeNamer(seed, lang);
  const mask = new Mask(W, H, 10);
  for (const s of wp.seas) mask.poly(s, WATER);
  for (const s of wp.islands) mask.poly(s, WATER, false);
  for (const s of wp.lakes) mask.poly(s, WATER);
  for (const rv of rivers) mask.line(rv.pts, Math.max(...rv.pts.map((q) => q[2])) + 5, RIVER);
  const inWater = (x, y, r = 6) => mask.any(x, y, r, r, WATER);

  // --- Orte -------------------------------------------------------------------------------------------------------
  const PP = rng(seed + 13);
  const ppl = placeSettlements(L, rivers, cfg, PP);
  const towns = ppl.towns;
  // Orte nicht ins Wasser; Dörfer an das Ufer statt auf den Fluss
  for (const t of towns) {
    const [sw, shh] = sz(t.rank === 'village' ? 'rgVillage' : 'rgTown');
    if ((t.rank === 'village' || t.rank === 'market') && mask.any(t.x, t.y, sw * 0.7, sw * 0.7, RIVER)) {
      for (const rv of rivers) {
        const q = nearOnLine(rv.pts, [t.x, t.y]);
        const need = q.p && (rv.pts[q.i]?.[2] || 2) + sw * 0.55;
        if (q.d < need) {
          const ax = t.x - q.p[0];
          const ay = t.y - q.p[1];
          const l = Math.hypot(ax, ay) || 1;
          t.x = q.p[0] + (ax / l) * need;
          t.y = q.p[1] + (ay / l) * need;
        }
      }
    }
    if (inWater(t.x, t.y, shh * 0.3)) {
      // auf festen Boden rücken
      let best = null;
      for (let k = 1; k <= 8 && !best; k++) {
        for (let a = 0; a < 12; a++) {
          const x = t.x + Math.cos((a / 12) * 6.283) * k * 10;
          const y = t.y + Math.sin((a / 12) * 6.283) * k * 10;
          if (!inWater(x, y, shh * 0.35)) {
            best = [x, y];
            break;
          }
        }
      }
      if (best) [t.x, t.y] = best;
      else t.drop = true;
    }
  }
  for (let i = towns.length - 1; i >= 0; i--) if (towns[i].drop) towns.splice(i, 1);
  tm('towns');
  // Burgen, Klöster, Passfesten
  const holds = placeHolds(L, ppl, towns, cfg, rng(seed + 14), mask);
  // bemalt: eine Elfenstadt im Wald, eine Zwergenstadt am Gebirge, ein Orklager in der Wildnis
  if (ill) cultureSites(L, ppl, towns, holds, mask, cfg, rng(seed + 27));
  const places = [...towns, ...holds];

  tm('holds');
  // --- Straßen ----------------------------------------------------------------------------------------------------
  const net = buildRoads(L, ppl, places, cfg, rng(seed + 15));
  const roadLines = roadGraph(L, net, places, rng(seed + 16));
  for (const r of roadLines) mask.line(r.pts, r.main ? 7 : 5, ROAD);

  tm('roads');
  // --- Bodenbedeckung ---------------------------------------------------------------------------------------------
  const cov = landCover(L, ppl, places, cfg, rng(seed + 17));
  const grounds = groundZones(L, cov, cfg);

  tm('cover');
  // --- Objekte ----------------------------------------------------------------------------------------------------
  const objects = [];
  const add = (t, x, y, extra = {}, s = 1, v = 0, rot = 0) => {
    const ob = { id: uid(), t, x: Math.round(x), y: Math.round(y), rot: Math.round(rot), s: Math.round(s * 100) / 100, v, ...extra };
    objects.push(ob);
    return ob;
  };
  const SET = { city: 'rgCity', town: 'rgTown', market: 'rgMarket', village: 'rgVillage' };
  // bemalt: Häuser überall gleich groß – kleinere Orte haben weniger Häuser, ihr Symbol ist dafür stärker vergrößert
  const TF = ill ? { rgTown: 1.25, rgMarket: 1.5, rgVillage: 1.8, rgHamlet: 1.8 } : {};
  const kOf = (t) => K * (TF[t] || 1);
  const SIZE = { city: 'large', town: 'medium', market: 'small', village: 'village' };
  const castleShare = { city: 0.7, town: 0.4, market: 0.15, village: 0 };
  const PN = rng(seed + 18);
  for (const t of towns) {
    t.castle = PN.R() < castleShare[t.rank];
    if (t.culture === 'dwarf') t.castle = true;
    if (t.culture === 'elf') t.castle = false;
    const ty = t.t || (t.rank === 'village' && p.scale === 'local' && PN.R() < 0.3 ? 'rgHamlet' : SET[t.rank]);
    t.t = ty;
    t.k = kOf(ty);
    const [w0, h0] = sz(ty);
    mask.ellipse(t.x, t.y, w0 * 0.55 * t.k, h0 * 0.55 * t.k, PLACE);
  }
  for (const t of holds) {
    t.k = K;
    const [w0, h0] = sz(t.t);
    mask.ellipse(t.x, t.y, w0 * 0.55 * K, h0 * 0.55 * K, PLACE);
  }

  // Kartenschmuck (Kompass, Maßstab, Kartusche) in ruhige Ecken – vor den kleinen Symbolen, die ihm ausweichen
  const furn = furniture(W, H, mask, p, rng(seed + 19));

  tm('furn');
  // Besondere Orte (Ruinen, Höhlen, Horte, Schreine …)
  const pois = placePOIs(L, ppl, cov, net, places, mask, cfg, rng(seed + 20));
  for (const q of pois) {
    q.k = K;
    const [w0, h0] = sz(q.t);
    mask.ellipse(q.x, q.y, w0 * 0.55 * K, h0 * 0.55 * K, PLACE);
  }

  // Schiffe und Seeungeheuer auf offener See (Schmuck)
  const deco = seaDeco(L, mask, p, rng(seed + 25));
  if (ill) deco.push(...landDeco(L, mask, towns, cfg, rng(seed + 28)));
  // Reiche auf dem Erdteil: Gebiete um die Hauptstädte, Grenzen über Kämme und Flüsse
  const realms = p.scale === 'continent' ? continentRealms(L, ppl, towns, rng(seed + 26)) : null;
  tm('pois');
  // Berge und Hügel
  const relief2 = reliefSymbols(L, cov, mask, cfg, rng(seed + 21));
  tm('relief');
  // Äcker um die Orte
  const fields = farmland(L, towns, mask, cfg, uid, rng(seed + 22));
  tm('fields');
  // Wald, Sumpf, Wüste, Tundra als Füllbereiche samt Symbolen
  const { fills, symbols } = coverFills(L, cov, mask, cfg, uid, rng(seed + 23));
  // bemalt: einzelne Bäume über das ganze Land gestreut (verschneit im Schnee, kahl in der Ödnis)
  if (ill) symbols.push(...scatterTrees(L, cov, mask, cfg, rng(seed + 29)));
  tm('fills');
  // Brücken, Furten, Pässe
  const marks = crossings(L, roadLines, rivers, places, cfg);

  tm('marks');
  // --- Namen ------------------------------------------------------------------------------------------------------
  const lab = new Labeler(W, H, uid, 60);
  for (const f of furn) {
    const [w0, h0] = sz(f.t);
    lab.block(f.x - (w0 * f.s) / 2, f.y - (h0 * f.s) / 2, f.x + (w0 * f.s) / 2, f.y + (h0 * f.s) / 2);
  }
  for (const t of [...places, ...pois, ...deco]) {
    const [w0, h0] = sz(t.t);
    const kk = kOf(t.t);
    lab.block(t.x - w0 * 0.45 * kk, t.y - h0 * 0.45 * kk, t.x + w0 * 0.45 * kk, t.y + h0 * 0.45 * kk);
  }
  // Ortsnamen und Daten für die Stadtkarte
  const PW = rng(seed + 24);
  const roadDeg = (c) => {
    let k = 0;
    const i = c % gw;
    const j = (c - i) / gw;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if ((di || dj) && net.road[(j + dj) * gw + i + di]) k++;
    return k;
  };
  const near = (mk, c, r) => {
    const i = c % gw;
    const j = (c - i) / gw;
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const ni = i + di;
      const nj = j + dj;
      if (ni >= 0 && nj >= 0 && ni < gw && nj < gh && mk[nj * gw + ni]) return true;
    }
    return false;
  };
  for (const t of towns) {
    const site = t.mouth ? 'mouth' : t.coast ? 'coast' : t.river ? (t.rank === 'village' || t.rank === 'market' ? 'ford' : 'bridge') : h[t.c] > HILL_H ? 'hill' : 'plain';
    t.name = t.culture ? names.culture(t.culture) : names.settlement(t.rank === 'city' || t.rank === 'town' ? (t.rank === 'city' ? 'large' : 'medium') : t.t === 'rgHamlet' ? 'hamlet' : 'village', site);
    const biome = t.culture === 'elf' ? 'magic' : near(cov.desert, t.c, 3) ? 'desert' : near(cov.swamp, t.c, 2) ? 'swamp' : p.climate === 'cold' || near(cov.snow, t.c, 2) || cov.tundra[t.c] ? 'tundra' : h[t.c] > HILL_H * 0.9 ? 'shire' : 'meadow';
    const wealth = clamp({ city: 0.8, town: 0.62, market: 0.45, village: 0.3 }[t.rank] + (t.port || t.conf ? 0.08 : 0) - (p.settlement === 'frontier' ? 0.1 : p.settlement === 'wild' ? 0.2 : 0) + PW.rnd(-0.08, 0.08), 0, 1);
    const spur = (t.castle && h[t.c] > HILL_H * 0.8 && (t.river || PW.R() < 0.5)) || t.culture === 'dwarf';
    t.settle = {
      name: t.name,
      size: SIZE[t.rank],
      site: spur ? 'spur' : t.river || t.coast || t.lake ? 'river' : 'plain',
      castle: t.castle ? 'corner' : 'none',
      roads: clamp(roadDeg(t.c) || 2, 2, 5),
      wealth: Math.round(wealth * 20) / 20,
      biome,
    };
    // Spielart des Symbols: Burg (1), Hafen (2), Form (×4)
    const v = (t.castle ? 1 : 0) + (t.port ? 2 : 0) + 4 * PW.int(4);
    add(t.t, t.x, t.y, { settle: t.settle, ...(t.culture ? { culture: t.culture } : {}) }, kOf(t.t), v);
  }
  for (const t of holds) {
    t.name = t.kind === 'orc_camp' ? names.culture('orc') : names.place(t.kind, null);
    add(t.t, t.x, t.y, { place: { name: t.name, kind: t.kind } }, K, t.v || 0);
  }
  for (const q of pois) {
    q.name = names.place(q.kind, null);
    add(q.t, q.x, q.y, { place: { name: q.name, kind: q.kind } }, K, q.v || 0);
  }
  for (const d of deco) add(d.t, d.x, d.y, {}, d.s || 1, d.v || 0, 0);
  for (const r of relief2) add(r.t, r.x, r.y, {}, r.s, r.v, 0);
  for (const s of symbols) add(s.t, s.x, s.y, s.fill ? { fill: s.fill } : {}, s.s, s.v, 0);
  // Brücken, Furten: als Übergang markiert (das Reisewerkzeug lässt dort das Wasser queren)
  for (const m of marks) add(m.t, m.x, m.y, m.t === 'rgPass' ? {} : { place: { name: '', kind: m.t === 'rgFord' ? 'ford' : 'bridge' } }, ill && m.t === 'rgBridge' ? 1.5 : 1, m.v || 0, m.rot);

  // Namen: Städte zuerst, dann Landstriche, Meere, Gebirge, Wälder, Flüsse, kleinere Orte
  const landPts = [];
  for (let c = 0; c < n; c += 7) if (!sea[c] && lake[c] < 0) landPts.push([X(c % gw), Y(Math.floor(c / gw))]);
  const regionName = p.scale === 'continent' ? names.land() : names.region(p.scale === 'local' ? 'local' : p.scale === 'county' ? 'county' : 'realm');
  const title = p.name || regionName;
  const cart = furn.find((f) => f.t === 'rgCartouche');
  if (cart) lab.labels.push({ id: uid(), x: cart.x, y: Math.round(cart.y + 4 * cart.s), text: title, size: p.scale === 'continent' ? 'l' : 'm', kind: 'place' });
  // Städte zuerst: ihre Namen müssen auf die Karte, Flächennamen weichen ihnen aus
  // bemalt: Namen der wichtigen Orte auf einem Spruchband (Rahmen um das Band größer)
  const bannered = [];
  const lbl = (t, size, force) => {
    if (!t.name) return null;
    const banner = ill && (t.rank === 'city' || t.rank === 'town' || t.culture || t.kind === 'orc_camp' || t.kind === 'castle');
    // bemalt: Name in normaler Schreibweise auf dem Band (Rahmen um das Band vergrößert); die Bandschrift (font 'banner',
    // IM Fell English SC) setzt ihn in Kapitälchen mit dunkler Tinte
    const l = banner ? lab.point(t.name, 'm', t.x, t.y, sz(t.t)[0] * 0.5 * kOf(t.t), force, [t.name.length * 4 + 100, 12]) : lab.point(t.name, size, t.x, t.y, sz(t.t)[0] * 0.5 * kOf(t.t), force);
    if (l && banner) {
      l.font = 'banner';
      bannered.push(l);
    }
    return l;
  };
  for (const t of towns.filter((q) => q.rank === 'city' || q.culture)) lbl(t, 'l', true);
  for (const t of towns.filter((q) => q.rank === 'town' && !q.culture)) lbl(t, 'm', true);
  if (ill) for (const t of holds.filter((q) => q.kind === 'orc_camp')) lbl(t, 'm', true);
  // Reiche auf dem Erdteil
  if (realms) {
    for (const rm of realms.list) {
      const pts = [];
      for (let k = 0; k < rm.cells.length; k += 5) {
        const c = rm.cells[k];
        pts.push([X(c % gw), Y(Math.floor(c / gw))]);
      }
      if (pts.length > 20) lab.area(names.region(rm.kind), 'l', pts, { inside: (x, y) => !inWater(x, y, 20) });
    }
  } else if (p.scale === 'realm' && landPts.length > 40) {
    // Landesteile des Reichs (der Name des Reichs steht in der Kartusche)
    const parts = towns.filter((q) => q.rank === 'city' || q.rank === 'town').slice(0, 3);
    for (const t of parts.slice(0, parts.length > 2 ? 3 : 2)) {
      const pts = landPts.filter((q) => parts.every((o) => dist(q, [t.x, t.y]) <= dist(q, [o.x, o.y])));
      if (pts.length > 25) lab.area(names.region(PW.pick(['duchy', 'march', 'county'])), 'l', pts, { inside: (x, y) => !inWater(x, y, 30) });
    }
  }
  // Meere und Buchten
  const seaPts = [];
  for (let c = 0; c < n; c += 5) if (sea[c]) seaPts.push([X(c % gw), Y(Math.floor(c / gw))]);
  if (seaPts.length > 40) lab.area(names.sea(p.land === 'bay' ? 'bay' : 'sea'), 'l', seaPts, { inside: (x, y) => mask.at(x, y) & WATER && !mask.any(x, y, 40, 40, ~WATER & 255) });
  // Gebirge
  // Gebirge: Name längs der Kette, nur wo dort wirklich Berge stehen
  for (const rg of L.ranges) {
    const pts = rg.pts.filter((q) => q[0] > 0 && q[1] > 0 && q[0] < W && q[1] < H && relief2.some((m) => m.t !== 'rgHill' && Math.abs(m.x - q[0]) < 160 && Math.abs(m.y - q[1]) < 160));
    if (pts.length > 10) lab.area(names.range(), 'm', pts);
  }
  // große Wälder, Sümpfe, Wüsten
  const bigFills = fills.filter((f) => f.cells > 90).sort((a, b) => b.cells - a.cells).slice(0, 4);
  for (const f of bigFills) {
    const nm = f.kind === 'rgSwampland' ? names.marsh() : f.kind === 'rgDesert' ? names.desert() : names.forest();
    lab.area(nm, 'm', f.shape.pts, { inside: (x, y) => true });
  }
  // Flüsse (die längsten)
  const mains = rivers.filter((rv) => rv.parent < 0 || rv.A > 1500).sort((a, b) => b.A - a.A).slice(0, p.scale === 'local' ? 3 : 5);
  for (const rv of mains) lab.river(names.river(rv.A > 800), 's', rv.pts, Math.max(...rv.pts.map((q) => q[2])));
  // Seen
  for (const lk of L.lakes.filter((q) => q.poly && q.cells.length > 30).slice(0, 3)) lab.area(names.lake(), 's', lk.poly, { flat: true });
  for (const t of towns.filter((q) => q.rank === 'market')) lbl(t, 's');
  for (const t of holds) if (t.kind !== 'orc_camp') lbl(t, 's');
  for (const q of pois) lbl(q, 's');
  for (const t of towns.filter((q) => q.rank === 'village')) lbl(t, 's');

  tm('labels');
  // --- Szene ------------------------------------------------------------------------------------------------------
  const biome = { parchment: 'parchment', illustrated: 'regionArt' }[p.style] || 'region';
  const scene = newScene(REGION_COLS, REGION_ROWS, biome);
  scene.seed = seed;
  scene.scale = 'region';
  scene.style = p.style;
  scene.still = true; // keine Wasserbelebung: auf der Reisekarte wäre sie zu unruhig
  scene.region = { scale: p.scale, milesAcross: Math.round((W / HEX_PX) * hexMiles * 10) / 10, hexMiles, hexPx: HEX_PX, orient: 'flat' };
  for (const s of wp.seas) scene.water.push({ k: 'poly', pts: s });
  for (const s of wp.islands) scene.water.push({ k: 'poly', pts: s, sub: true });
  for (const s of wp.lakes) scene.water.push({ k: 'poly', pts: s });
  for (const rv of rivers) scene.water.push(...riverStrokes(rv));
  if (realms) for (const b of realms.borders) scene.paths.push({ k: 'brush', r: 1.4, kind: 'border', pts: b.map((q) => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]) });
  for (const r of roadLines) (r.main ? scene.roads : scene.paths).push({ k: 'brush', r: r.main ? 2.4 : 1.6, pts: r.pts.map((q) => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]) });
  scene.grounds = grounds;
  scene.fields = fields;
  scene.fills = fills.map(({ cells, ...f }) => f);
  // hintere Symbole zuerst (Fußpunkt weiter oben), Kartenschmuck zuletzt
  const base = (ob) => ob.y + (sz(ob.t)[1] * (ob.s || 1)) / 2;
  objects.sort((a, b) => base(a) - base(b) || (a.id < b.id ? -1 : 1));
  // bemalt: liegt am oberen Rand überwiegend Schnee, zieht dort ein Nebelband auf (die Landschaft schimmert durch)
  if (ill) {
    let cold = 0;
    let all = 0;
    for (let j = 0; j < Math.floor(gh * 0.15); j++) {
      for (let i = 0; i < gw; i += 2) {
        const c = j * gw + i;
        if (sea[c] || lake[c] >= 0) continue;
        all++;
        if (cov.snow[c] || (cov.tundra[c] && p.climate === 'cold')) cold++;
      }
    }
    if (all > 50 && cold / all > 0.45) {
      const s = W / RG_SIZE.rgFog[0];
      const fog = { id: uid(), t: 'rgFog', x: Math.round(W / 2), y: Math.round((RG_SIZE.rgFog[1] * s) / 2 - RG_SIZE.rgFog[1] * s * 0.22), rot: 0, s: Math.round(s * 100) / 100, v: 0 };
      const re = layerFog(objects, fog);
      objects.length = 0;
      objects.push(...re);
    }
  }
  // Kartenschmuck über allem
  for (const f of furn) objects.push({ id: uid(), t: f.t, x: Math.round(f.x), y: Math.round(f.y), rot: 0, s: f.s, v: f.v });
  // Spruchbänder unter den Namen (über allen Symbolen)
  for (const l of bannered) objects.push({ id: uid(), t: 'rgBanner', x: l.x, y: l.y + 1, rot: l.rot || 0, s: 0.9, v: bannerV(l.text, l.size, 0.9, 0.72) });
  scene.objects = objects;
  scene.labels = lab.labels;
  tm('scene');
  return { scene, rooms: [], timing: TT.join(' '), ...(o.debug ? { model: { L, rivers, towns, holds, net } } : {}) };
}

// --- Burgen, Klöster, Passfesten -------------------------------------------------------------------------------------
function placeHolds(L, ppl, towns, cfg, P, mask) {
  const { gw, gh, n, G, h, sea, lake, slope, X, Y, rangeMask } = L;
  const out = [];
  const dens = { settled: 1, frontier: 1.15, wild: 0.6 }[cfg.density] ?? 1;
  const pick = (a, b) => a + P.int(b - a + 1);
  const nCastle = Math.round({ local: pick(1, 2), county: pick(3, 5), realm: pick(4, 7), continent: pick(4, 7) }[cfg.scale] * dens);
  const nMon = Math.round({ local: pick(0, 1), county: pick(1, 3), realm: pick(2, 3), continent: pick(1, 2) }[cfg.scale] * (cfg.density === 'wild' ? 0.5 : 1));
  const tc = new Uint8Array(n).fill(1);
  for (const t of towns) tc[t.c] = 0;
  const dT = chamfer(tc, gw, gh);
  const ok = (c) => !sea[c] && lake[c] < 0 && h[c] < MOUNT_H + 0.02;
  const inner = (c) => {
    const i = c % gw;
    const j = (c - i) / gw;
    return i > 4 && j > 4 && i < gw - 5 && j < gh - 5;
  };
  const far = (c, r) => out.every((q) => Math.hypot(q.x - X(c % gw), q.y - Y(Math.floor(c / gw))) > r) && towns.every((q) => Math.hypot(q.x - X(c % gw), q.y - Y(Math.floor(c / gw))) > 46);
  // nicht ins Wasser (auch nicht auf ein zu kleines, nicht gezeichnetes Inselchen) und nicht auf einen Fluss
  const dry = (c, t) => {
    const [w0, h0] = sz(t);
    return !mask.any(X(c % gw), Y(Math.floor(c / gw)), w0 * 0.48, h0 * 0.45, WATER | RIVER);
  };
  // Passfesten: Sättel der Gebirgsketten
  for (const rg of L.ranges) {
    for (const tp of rg.passes) {
      const q = rg.pts[Math.round(tp * (rg.pts.length - 1))];
      if (!q || q[0] < 200 || q[1] < 200 || q[0] > L.W - 200 || q[1] > L.H - 200) continue;
      const ci = Math.floor(q[0] / G);
      const cj = Math.floor(q[1] / G);
      let best = -1;
      for (let dj = -4; dj <= 4; dj++) for (let di = -4; di <= 4; di++) {
        const ni = ci + di;
        const nj = cj + dj;
        if (ni < 1 || nj < 1 || ni >= gw - 1 || nj >= gh - 1) continue;
        const c = nj * gw + ni;
        if (!sea[c] && lake[c] < 0 && dry(c, 'rgCastle') && (best < 0 || h[c] < h[best])) best = c;
      }
      if (best < 0 || h[best] > MOUNT_H + 0.15 || !far(best, 200)) continue;
      out.push({ x: X(best % gw), y: Y(Math.floor(best / gw)), c: best, kind: 'fort', t: 'rgCastle', v: 3 });
    }
  }
  // Burgen: auf Anhöhen nahe den Orten, an Flussübergängen, auf Kaps
  const cand = [];
  for (let c = 0; c < n; c++) {
    if (!ok(c) || !inner(c)) continue;
    let s = h[c] > HILL_H ? 1.2 : 0.3;
    s += dT[c] >= 2 && dT[c] <= 7 ? 0.9 : dT[c] > 12 ? -0.5 : 0;
    s += ppl.dR[c] <= 1.5 ? 0.4 : 0;
    s += ppl.dS[c] <= 1.5 ? 0.3 : 0;
    s -= slope[c] > 0.04 ? 1 : 0;
    s += rangeMask[c] > 0.2 && rangeMask[c] < 0.6 ? 0.4 : 0;
    s += P.rnd(0, 0.8);
    cand.push([s, c]);
  }
  cand.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const rC = Math.sqrt((L.W * L.H) / Math.max(1, nCastle)) * 0.55;
  let got = 0;
  for (const [, c] of cand) {
    if (got >= nCastle) break;
    if (!far(c, rC) || !dry(c, 'rgCastle')) continue;
    out.push({ x: X(c % gw), y: Y(Math.floor(c / gw)), c, kind: 'castle', t: 'rgCastle', v: P.int(3) });
    got++;
  }
  // Klöster: abgeschieden, am Wasser, einen halben bis ganzen Tag von der Stadt
  const halfDay = clamp((12 * cfg.pxPerMile) / G, 4, 12);
  const mc = [];
  for (let c = 0; c < n; c++) {
    if (!ok(c) || !inner(c) || h[c] > MOUNT_H - 0.04) continue;
    if (dT[c] < halfDay * 0.5) continue;
    let s = ppl.dR[c] <= 2 || ppl.dLk[c] <= 2 ? 1 : 0;
    s += dT[c] < halfDay * 2 ? 0.6 : 0;
    s += P.rnd(0, 0.9);
    mc.push([s, c]);
  }
  mc.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  got = 0;
  for (const [, c] of mc) {
    if (got >= nMon) break;
    if (!far(c, rC * 0.8) || !dry(c, 'rgMonastery')) continue;
    out.push({ x: X(c % gw), y: Y(Math.floor(c / gw)), c, kind: 'monastery', t: 'rgMonastery', v: P.int(2) });
    got++;
  }
  return out;
}

// --- Straßennetz als Linien: gemeinsame Stammstrecken nur einmal, Knoten an Kreuzungen und Orten ----------------------
function roadGraph(L, net, places, P) {
  const { gw, gh, G, X, Y } = L;
  const adj = new Map(); // Zelle → Map(Nachbar → main)
  const link = (a, b, main) => {
    if (!adj.has(a)) adj.set(a, new Map());
    if (!adj.has(b)) adj.set(b, new Map());
    adj.get(a).set(b, adj.get(a).get(b) || main);
    adj.get(b).set(a, adj.get(b).get(a) || main);
  };
  const exitCells = new Set();
  for (const r of net.roads) {
    for (let k = 1; k < r.cells.length; k++) link(r.cells[k - 1], r.cells[k], r.main);
    if (r.exit !== undefined) exitCells.add(r.cells[r.cells.length - 1]);
  }
  const placeAt = new Map(places.map((t) => [t.c, t]));
  const isNode = (c) => adj.get(c).size !== 2 || placeAt.has(c) || exitCells.has(c) || (() => {
    const [a, b] = [...adj.get(c).values()];
    return a !== b;
  })();
  const jit = (c) => {
    const s = hashStr(`rd${c}`);
    return [(((s & 1023) / 1023) - 0.5) * G * 0.5, ((((s >> 10) & 1023) / 1023) - 0.5) * G * 0.5];
  };
  const pos = (c) => {
    const t = placeAt.get(c);
    if (t) return [t.x, t.y];
    const d = jit(c);
    return [X(c % gw) + d[0], Y(Math.floor(c / gw)) + d[1]];
  };
  const seen = new Set();
  const key = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const lines = [];
  const walk = (a, b) => {
    const cells = [a, b];
    let main = adj.get(a).get(b);
    seen.add(key(a, b));
    let prev = a;
    let cur = b;
    while (!isNode(cur)) {
      const nx = [...adj.get(cur).keys()].find((q) => q !== prev);
      if (nx === undefined || seen.has(key(cur, nx))) break;
      seen.add(key(cur, nx));
      main = main && adj.get(cur).get(nx);
      cells.push(nx);
      prev = cur;
      cur = nx;
    }
    let pts = cells.map(pos);
    // über den Kartenrand hinaus verlängern
    for (const [end, other] of [[cells[cells.length - 1], cells[cells.length - 2]], [cells[0], cells[1]]]) {
      if (!exitCells.has(end)) continue;
      const i = end % gw;
      const j = (end - i) / gw;
      const out = i === 0 ? [-1, 0] : i === gw - 1 ? [1, 0] : j === 0 ? [0, -1] : [0, 1];
      const q = pos(end);
      const ext = [q[0] + out[0] * G * 3, q[1] + out[1] * G * 3];
      if (end === cells[0]) pts.unshift(ext);
      else pts.push(ext);
    }
    // glätten, Enden fest
    for (let it = 0; it < 2; it++) {
      const q = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const a2 = pts[i];
        const b2 = pts[i + 1];
        if (i > 0) q.push([a2[0] * 0.75 + b2[0] * 0.25, a2[1] * 0.75 + b2[1] * 0.25]);
        if (i < pts.length - 2) q.push([a2[0] * 0.25 + b2[0] * 0.75, a2[1] * 0.25 + b2[1] * 0.75]);
      }
      q.push(pts[pts.length - 1]);
      pts = q;
    }
    lines.push({ pts, main: !!main, cells });
  };
  const keys = [...adj.keys()].sort((a, b) => a - b);
  for (const a of keys) {
    if (!isNode(a)) continue;
    for (const b of [...adj.get(a).keys()].sort((x, y) => x - y)) if (!seen.has(key(a, b))) walk(a, b);
  }
  // reine Ringe ohne Knoten
  for (const a of keys) for (const b of adj.get(a).keys()) if (!seen.has(key(a, b))) walk(a, b);
  return lines.filter((r) => r.pts.length >= 2);
}

// --- Kartenschmuck ------------------------------------------------------------------------------------------------------
function furniture(W, H, mask, p, P) {
  const out = [];
  const m = 34;
  const cost = (x0, y0, x1, y1) => {
    let imp = 0;
    let minor = 0;
    let water = 0;
    let all = 0;
    for (let y = y0; y < y1; y += 10) {
      for (let x = x0; x < x1; x += 10) {
        const v = mask.at(x, y);
        all++;
        if (v & (PLACE | FURN)) imp++;
        if (v & (ROAD | RIVER)) minor += 2;
        if (v & WATER) water++;
      }
    }
    return imp * 1000 + minor - (water / Math.max(1, all)) * 30;
  };
  const putRect = (t, cands, s = 1, v = 0) => {
    const [w0, h0] = sz(t);
    const w = w0 * s;
    const hh = h0 * s;
    let best = null;
    for (const [cx, cy] of cands) {
      const x0 = clamp(cx, m + w / 2, W - m - w / 2) - w / 2;
      const y0 = clamp(cy, m + hh / 2, H - m - hh / 2) - hh / 2;
      const c = cost(x0, y0, x0 + w, y0 + hh);
      if (!best || c < best.c) best = { c, x: x0 + w / 2, y: y0 + hh / 2 };
    }
    mask.ellipse(best.x, best.y, w * 0.56, hh * 0.62, FURN);
    out.push({ t, x: best.x, y: best.y, s, v });
    return best;
  };
  const corners = [[0, 0], [W, 0], [0, H], [W, H]];
  // Kartusche oben, Kompass in einer anderen Ecke (gern über dem Meer), Maßstab unten
  const cart = putRect('rgCartouche', [[0, 0], [W, 0], [W / 2, 0], [0, H], [W, H]], 1, p.style === 'parchment' ? 0 : 1);
  const left = cart.x < W / 2;
  const cc = corners.filter(([x, y]) => !(y === 0 && (x === 0) === left));
  putRect('rgCompass', cc.map(([x, y]) => [x + (x ? -120 : 120), y + (y ? -120 : 120)]), 0.92);
  putRect('rgScale', [[0, H], [W, H], [W / 2, H], [0, 0]], 1, ['local', 'county', 'realm', 'continent'].indexOf(p.scale));
  return out;
}

// --- Besondere Orte: Ruinen, Türme, Höhlen, Horte, Schreine, Steinkreise, Minen, Lager, Gasthäuser, Schlachtfelder ---
function placePOIs(L, ppl, cov, net, places, mask, cfg, P) {
  const { gw, gh, n, G, h, sea, lake, X, Y } = L;
  const w = cfg.wildness;
  const base = { local: 6, county: 10, realm: 12, continent: 10 }[cfg.scale] ?? 10;
  const N = Math.round(base * (0.45 + w * 1.1) * (cfg.density === 'wild' ? 1.25 : 1));
  const tc = new Uint8Array(n).fill(1);
  for (const t of places) tc[t.c] = 0;
  const dT = chamfer(tc, gw, gh);
  const rd = new Uint8Array(n).fill(1);
  for (let c = 0; c < n; c++) if (net.road[c]) rd[c] = 0;
  const dRd = chamfer(rd, gw, gh);
  const far0 = clamp((12 * cfg.pxPerMile) / G, 3, 9);
  const kinds = [
    ['dungeon', 2 + w * 2], ['lair', 0.5 + w * 2.5], ['ruin', 2.2], ['tower', 1.2], ['shrine', 1.2], ['stones', 0.9],
    ['mine', 0.9], ['camp', 0.6 + w], ['inn', cfg.density === 'wild' ? 0.2 : 1.1], ['battle', 0.5],
  ];
  if (sea.some((v) => v)) kinds.push(['lighthouse', 0.7]);
  // bemalt: Krater und Mühlen am Bach
  if (cfg.ill) kinds.push(['crater', 0.4 + w * 0.8], ['mill', cfg.density === 'wild' ? 0.2 : 0.8]);
  const tot = kinds.reduce((s, k) => s + k[1], 0);
  const want = kinds.map(([k, wt]) => [k, Math.max(0, Math.round((N * wt) / tot + P.rnd(-0.4, 0.4)))]);
  const T = { dungeon: 'rgCave', lair: 'rgLair', ruin: 'rgRuin', tower: 'rgTower', lighthouse: 'rgTower', shrine: 'rgShrine', stones: 'rgStones', mine: 'rgMine', camp: 'rgCamp', inn: 'rgInn', battle: 'rgBattle', crater: 'rgCrater', mill: 'rgMill' };
  const out = [];
  const ok = (c) => !sea[c] && lake[c] < 0;
  const wild = (c) => cov.forest[c] || cov.mountain[c] || cov.swamp[c] || cov.desert[c];
  const score = {
    dungeon: (c) => (cov.mountain[c] || cov.hill[c] || cov.forest[c] ? 1 : 0) + sstep(far0 * 0.6, far0 * 1.5, dT[c]),
    lair: (c) => (wild(c) ? 1 : 0) + sstep(far0, far0 * 2, dT[c]) + (dRd[c] > 3 ? 0.5 : -1),
    ruin: (c) => (cov.hill[c] ? 0.8 : 0.2) + sstep(far0 * 0.4, far0, dT[c]) + (wild(c) ? 0.3 : 0),
    tower: (c) => (cov.hill[c] || cov.mountain[c] ? 0.9 : 0) + sstep(far0 * 0.5, far0 * 1.2, dT[c]),
    shrine: (c) => (ppl.dR[c] <= 1 ? 0.6 : 0) + (dRd[c] <= 1 ? 0.5 : 0) + sstep(2, far0, dT[c]) * 0.5,
    stones: (c) => (cov.hill[c] && !cov.forest[c] ? 1 : cov.steppe[c] ? 0.6 : 0) + sstep(2, far0, dT[c]) * 0.6,
    mine: (c) => (h[c] > HILL_H && h[c] < MOUNT_H + 0.06 ? 1 : 0) + (dRd[c] <= 3 && dRd[c] >= 1 ? 0.6 : -0.5),
    camp: (c) => (cov.forest[c] ? 1 : 0) + (dRd[c] >= 1 && dRd[c] <= 4 ? 0.5 : 0) + sstep(2, far0, dT[c]) * 0.5,
    inn: (c) => (net.road[c] === 2 ? 1.2 : -2) + sstep(far0 * 0.3, far0 * 0.8, dT[c]),
    battle: (c) => (!cov.forest[c] && !cov.hill[c] && !cov.mountain[c] ? 0.8 : -1) + (dRd[c] <= 3 ? 0.4 : 0) + sstep(far0 * 0.4, far0, dT[c]) * 0.5,
    lighthouse: (c) => (ppl.dS[c] <= 1 ? 1.2 : -3) + (dT[c] < far0 ? 0.4 : 0),
    crater: (c) => (!cov.forest[c] && !cov.mountain[c] && !cov.swamp[c] ? 0.7 : -1) + sstep(far0 * 0.6, far0 * 1.4, dT[c]),
    mill: (c) => (ppl.dR[c] <= 1.6 ? 0.9 : -2) + (dT[c] >= 1.5 && dT[c] < far0 ? 0.4 : -0.6),
  };
  const minSep = Math.max(220, Math.sqrt((L.W * L.H) / Math.max(1, N)) * 0.45);
  // Kandidaten: jede zweite Zelle in beiden Richtungen genügt
  const sample = [];
  for (let j = 4; j < gh - 4; j += 2) for (let i = 4 + (j % 4 ? 1 : 0); i < gw - 4; i += 2) if (ok(j * gw + i)) sample.push(j * gw + i);
  for (const [k, m] of want) {
    if (!m) continue;
    const cand = [];
    for (const c of sample) {
      const s = score[k](c) + P.rnd(0, 0.6);
      if (s > 0.9) cand.push([s, c]);
    }
    cand.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    let got = 0;
    for (const [, c] of cand) {
      if (got >= m) break;
      let x = X(c % gw);
      let y = Y(Math.floor(c / gw));
      // das Gasthaus steht neben der Straße
      if (k === 'inn') x += 22;
      const [w0, h0] = sz(T[k]);
      if (out.some((q) => Math.hypot(q.x - x, q.y - y) < minSep) || places.some((q) => Math.hypot(q.x - x, q.y - y) < 90)) continue;
      if (mask.any(x, y, w0 * 0.5, h0 * 0.5, WATER | RIVER | PLACE | FURN | (k === 'inn' ? 0 : ROAD))) continue;
      out.push({ x, y, c, kind: k, t: T[k], v: k === 'lighthouse' ? 2 : k === 'tower' ? P.int(2) : k === 'lair' ? P.int(2) : P.int(3) });
      got++;
    }
  }
  return out;
}

// --- Berge und Hügel ----------------------------------------------------------------------------------------------------
function reliefSymbols(L, cov, mask, cfg, P) {
  const { gw, gh, G, h, sea, lake } = L;
  const W = L.W;
  const H = L.H;
  const hAt = (x, y) => {
    const gx = clamp(x / G - 0.5, 0, gw - 1.001);
    const gy = clamp(y / G - 0.5, 0, gh - 1.001);
    const i = Math.floor(gx);
    const j = Math.floor(gy);
    const fx = gx - i;
    const fy = gy - j;
    const c = j * gw + i;
    return h[c] * (1 - fx) * (1 - fy) + h[c + 1] * fx * (1 - fy) + h[c + gw] * (1 - fx) * fy + h[c + gw + 1] * fx * fy;
  };
  const wetCell = (x, y) => {
    const c = clamp(Math.floor(y / G), 0, gh - 1) * gw + clamp(Math.floor(x / G), 0, gw - 1);
    return sea[c] || lake[c] >= 0;
  };
  const out = [];
  const cold = cfg.climate === 'cold';
  const snowH = cold ? 0.47 : 0.6;
  const noise = fbm(P.int(1e9), 2);
  const block = WATER | RIVER | ROAD | PLACE | FURN;
  const cellOf = (x, y) => clamp(Math.floor(y / G), 0, gh - 1) * gw + clamp(Math.floor(x / G), 0, gw - 1);
  const mtn = (x, y) => cov.mountain[cellOf(x, y)];
  // Rauheit: Hügel stehen an Hängen und auf Kuppen, nicht auf ebenen Hochflächen
  const rough = (x, y) => sstep(0.004, 0.02, L.slope[cellOf(x, y)]);
  // höchste Gipfel zuerst
  const peaks = [];
  for (let j = 2; j < gh - 2; j++) {
    for (let i = 2; i < gw - 2; i++) {
      const c = j * gw + i;
      if (h[c] < 0.68) continue;
      let top = true;
      for (let dj = -3; dj <= 3 && top; dj++) for (let di = -3; di <= 3 && top; di++) if ((di || dj) && h[(j + dj) * gw + i + di] > h[c]) top = false;
      if (top) peaks.push([h[c], (i + 0.5) * G, (j + 0.5) * G]);
    }
  }
  peaks.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, x, y] of peaks.slice(0, cfg.scale === 'continent' ? 6 : 3)) {
    const [w0, h0] = sz('rgPeak');
    const by = y + h0 * 0.3;
    if (mask.any(x, by - 10, w0 * 0.42, 14, block) || out.some((q) => Math.hypot(q.x - x, q.y - y) < 160)) continue;
    out.push({ t: 'rgPeak', x, y: by - h0 / 2, s: 1, v: P.int(3) + (cold || hAt(x, y) > snowH ? 3 : 0) });
    mask.ellipse(x, by - h0 * 0.35, w0 * 0.42, h0 * 0.4, RELIEF);
  }
  // Vulkan als seltenes Glanzstück
  if ((cfg.scale === 'continent' || cfg.scale === 'realm') && P.R() < 0.18 && peaks.length > 3) {
    const [, x, y] = peaks[3];
    const [w0, h0] = sz('rgVolcano');
    if (!mask.any(x, y, w0 * 0.42, 14, block)) {
      out.push({ t: 'rgVolcano', x, y: y - h0 * 0.2, s: 1, v: 0 });
      mask.ellipse(x, y - h0 * 0.2, w0 * 0.42, h0 * 0.4, RELIEF);
    }
  }
  // Berge: dicht gepackt, aber ohne Raster (Würfe in zufälliger Reihenfolge), Größe mit der Höhe
  const [mw, mh] = sz('rgMountain');
  const cand = [];
  for (let y = 20; y < H + 30; y += 22) {
    for (let x = 8; x < W; x += 22) {
      const q = [x + P.rnd(-10, 10), y + P.rnd(-10, 10)];
      if (mtn(q[0], q[1])) cand.push(q);
    }
  }
  for (let i = cand.length - 1; i > 0; i--) {
    const j = P.int(i + 1);
    [cand[i], cand[j]] = [cand[j], cand[i]];
  }
  const placedM = [];
  const grid = new Map();
  const gk = (x, y) => `${Math.floor(x / 120)}|${Math.floor(y / 120)}`;
  for (const [jx, jy] of cand) {
    const hb = hAt(jx, jy) + noise(jx / 300, jy / 300) * 0.025;
    if (hb < MOUNT_H + 0.01 || wetCell(jx, jy) || !mtn(jx, jy)) continue;
    const s = (0.66 + 0.6 * sstep(MOUNT_H, 0.85, hb) + P.rnd(-0.08, 0.08)) * (cfg.ill ? 1.45 : 1);
    // Abstand zu schon gesetzten Bergen: elliptisch (Reihen überlappen in der Höhe stärker als in der Breite)
    let clash = false;
    const ci = Math.floor(jx / 120);
    const cj = Math.floor(jy / 120);
    for (let dj = -1; dj <= 1 && !clash; dj++) {
      for (let di = -1; di <= 1 && !clash; di++) {
        for (const q of grid.get(`${ci + di}|${cj + dj}`) || []) {
          const rx = mw * 0.31 * (s + q[2]);
          const ry = mh * 0.2 * (s + q[2]);
          if (((jx - q[0]) / rx) ** 2 + ((jy - q[1]) / ry) ** 2 < 1) {
            clash = true;
            break;
          }
        }
      }
    }
    if (clash) continue;
    if (mask.any(jx, jy - 8 * s, mw * 0.4 * s, 12 * s, block) || mask.any(jx, jy - mh * 0.45 * s, mw * 0.4 * s, mh * 0.45 * s, FURN)) continue;
    const snowy = hb > snowH || (cold && hb > MOUNT_H + 0.06);
    out.push({ t: 'rgMountain', x: jx, y: jy - (mh * s) / 2, s, v: P.int(6) + (snowy ? 6 : 0) });
    placedM.push([jx, jy, s]);
    const key = gk(jx, jy);
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push([jx, jy, s]);
  }
  for (const [jx, jy, s] of placedM) mask.ellipse(jx, jy - mh * 0.4 * s, mw * 0.42 * s, mh * 0.45 * s, RELIEF);
  // Hügel: in Gruppen an Hängen und auf Kuppen, nicht gleichmäßig verstreut
  const [hw, hh] = sz('rgHill');
  const clump = fbm(P.int(1e9), 2);
  let row = 0;
  for (let y = 30; y < H; y += 56, row++) {
    for (let x = (row % 2) * 60 + 20 + P.rnd(0, 60); x < W; x += P.rnd(95, 145)) {
      const jx = x + P.rnd(-40, 40);
      const jy = y + P.rnd(-22, 22);
      const hb = hAt(jx, jy) + noise(jx / 200 + 9, jy / 200) * 0.02;
      if (hb < HILL_H + 0.015 || wetCell(jx, jy) || mtn(jx, jy)) continue;
      const k = clump(jx / 700, jy / 700) * 1.6 + 0.2 + sstep(HILL_H, MOUNT_H, hb) * 0.5 + rough(jx, jy) * 0.4;
      if (P.R() > k * 0.55 * (cfg.ill ? 0.3 : 1)) continue;
      const s = 0.8 + sstep(HILL_H, MOUNT_H, hb) * 0.35 + P.rnd(-0.06, 0.06);
      if (mask.any(jx, jy - hh * 0.3 * s, hw * 0.5 * s, hh * 0.45 * s, block | RELIEF)) continue;
      out.push({ t: 'rgHill', x: jx, y: jy - (hh * s) / 2, s, v: P.int(6) });
      mask.ellipse(jx, jy - hh * 0.4 * s, hw * 0.5 * s, hh * 0.5 * s, RELIEF);
    }
  }
  return out;
}

// --- Äcker -----------------------------------------------------------------------------------------------------------
function farmland(L, towns, mask, cfg, uid, P) {
  if (cfg.scale === 'continent' && !cfg.ill) return [];
  const pxKm = cfg.pxPerMile / 1.609;
  const R = { village: 1.5, market: 3.2, town: 4.6, city: 8 };
  const b = cfg.ill ? { local: 70, county: 52, realm: 44, continent: 40 }[cfg.scale] : { local: 82, county: 62, realm: 48 }[cfg.scale];
  const out = [];
  const crops = ['grain', 'grain', 'mixed', 'mixed', 'fallow', 'meadow', 'plowed', 'young'];
  const block = WATER | RIVER | ROAD | PLACE | RELIEF | FURN | FIELD;
  // Gewanne: Blöcke in Reihen um den Ort, jeder Block mit eigener Frucht, schmale Raine dazwischen
  for (const t of towns) {
    if (t.culture === 'elf') continue;
    const r = Math.max(R[t.rank] * pxKm, cfg.ill && t.rank !== 'village' ? 150 : 0);
    if (r < 50) continue;
    const ang0 = P.rnd(0, Math.PI);
    const ca = Math.cos(ang0);
    const sa = Math.sin(ang0);
    for (let v = -r; v <= r; v += b * 0.8) {
      for (let u = -r + P.rnd(0, b * 0.5); u <= r; u += b * P.rnd(0.95, 1.15)) {
        if (out.length >= 420) return out;
        const d = Math.hypot(u, v);
        if (d > r || d < b * 0.5) continue;
        if (P.R() < 0.03 + (d / r) ** 2 * 0.4) continue; // nach außen lockerer
        const cx = t.x + u * ca - v * sa;
        const cy = t.y + u * sa + v * ca;
        const a = ang0 + P.rnd(-0.18, 0.18);
        const hx = b * P.rnd(0.42, 0.5);
        const hy = b * P.rnd(0.32, 0.38);
        const pts = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([x, y]) => [cx + x * Math.cos(a) - y * Math.sin(a) + P.rnd(-b * 0.05, b * 0.05), cy + x * Math.sin(a) + y * Math.cos(a) + P.rnd(-b * 0.05, b * 0.05)]);
        if (pts.some((q) => mask.any(q[0], q[1], 3, 3, block)) || mask.any(cx, cy, hx * 0.7, hy * 0.7, block)) continue;
        const c = clamp(Math.floor(cy / L.G), 0, L.gh - 1) * L.gw + clamp(Math.floor(cx / L.G), 0, L.gw - 1);
        if (L.h[c] > HILL_H + 0.08 || L.slope[c] > 0.03) continue;
        out.push({ id: uid(), pts: pts.map((q) => [Math.round(q[0]), Math.round(q[1])]), crop: P.pick(crops), border: P.R() < 0.15 ? 'hedge' : 'none', seed: P.int(1e9) });
        mask.poly(pts, FIELD);
      }
    }
  }
  return out;
}

// --- Wald, Sumpf, Wüste, Tundra ------------------------------------------------------------------------------------------
function coverFills(L, cov, mask, cfg, uid, P) {
  const { gw, gh, n, G } = L;
  const fills = [];
  const symbols = [];
  const block = WATER | RIVER | ROAD | PLACE | RELIEF | FURN | FIELD | WOOD;
  const defs = [
    { kind: 'rgForest', t: 'rgWood', m: Uint8Array.from(cov.forest, (v) => (v === 1 ? 1 : 0)), col: 84, row: 50, prob: 1, min: 5 },
    { kind: 'rgPinewood', t: 'rgPines', m: Uint8Array.from(cov.forest, (v) => (v === 2 ? 1 : 0)), col: 80, row: 52, prob: 1, min: 5 },
    { kind: 'rgSwampland', t: 'rgMarsh', m: cov.swamp, col: 62, row: 40, prob: 0.6, min: 6 },
    { kind: 'rgDesert', t: 'rgDunes', m: cov.desert, col: 130, row: 70, prob: 0.45, min: 10 },
  ];
  if (cfg.climate === 'cold') defs.push({ kind: 'rgTundraland', t: 'rgTundra', m: Uint8Array.from(cov.tundra, (v, c) => (v && !cov.forest[c] && !cov.mountain[c] && !cov.swamp[c] ? 1 : 0)), col: 96, row: 58, prob: 0.35, min: 14 });
  for (const d of defs) {
    const comp = new Int32Array(n).fill(-1);
    const list = components(d.m, gw, gh, d.min);
    for (const cells of list) {
      const pts = cellsPoly(cells, gw, gh, G, 2, 3);
      if (!pts) continue;
      const f = { id: uid(), kind: d.kind, density: 1, seed: P.int(1e9), shape: { k: 'poly', pts }, cells: cells.length };
      fills.push(f);
      for (const c of cells) comp[c] = fills.length - 1;
      // Symbole auf versetztem Raster, hintere zuerst
      let i0 = Infinity;
      let j0 = Infinity;
      let i1 = -Infinity;
      let j1 = -Infinity;
      for (const c of cells) {
        const i = c % gw;
        const j = (c - i) / gw;
        i0 = Math.min(i0, i);
        j0 = Math.min(j0, j);
        i1 = Math.max(i1, i);
        j1 = Math.max(j1, j);
      }
      const [w0, h0] = sz(d.t);
      let row = 0;
      for (let y = j0 * G; y <= (j1 + 1) * G; y += d.row, row++) {
        for (let x = i0 * G + (row % 2) * d.col * 0.5; x <= (i1 + 1) * G; x += d.col) {
          const jx = x + P.rnd(-d.col * 0.16, d.col * 0.16);
          const jy = y + P.rnd(-d.row * 0.16, d.row * 0.16);
          const ci = Math.floor(jx / G);
          const cj = Math.floor(jy / G);
          if (ci < 0 || cj < 0 || ci >= gw || cj >= gh || comp[cj * gw + ci] !== fills.length - 1) continue;
          if (d.prob < 1 && P.R() > d.prob) continue;
          const s = P.rnd(0.9, 1.08);
          if (mask.any(jx, jy + h0 * 0.12, w0 * 0.4 * s, h0 * 0.3 * s, block)) continue;
          symbols.push({ t: d.t, x: jx, y: jy, s, v: P.int(6), fill: f.id });
          mask.ellipse(jx, jy + h0 * 0.1, w0 * 0.34 * s, h0 * 0.22 * s, WOOD);
        }
      }
    }
  }
  return { fills, symbols };
}

// --- Brücken, Furten, Pässe ---------------------------------------------------------------------------------------------
function crossings(L, roads, rivers, places, cfg) {
  const out = [];
  const B = 140;
  const buckets = new Map();
  const bkey = (x, y) => `${Math.floor(x / B)}|${Math.floor(y / B)}`;
  rivers.forEach((rv, ri) => {
    for (let k = 1; k < rv.pts.length; k++) {
      const a = rv.pts[k - 1];
      const b = rv.pts[k];
      for (const key of new Set([bkey(a[0], a[1]), bkey(b[0], b[1])])) {
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push([ri, k]);
      }
    }
  });
  for (const r of roads) {
    let last = null;
    for (let k = 1; k < r.pts.length; k++) {
      const a = r.pts[k - 1];
      const b = r.pts[k];
      const cand = new Set([...(buckets.get(bkey(a[0], a[1])) || []), ...(buckets.get(bkey(b[0], b[1])) || [])]);
      for (const [ri, rk] of cand) {
        const rv = rivers[ri];
        const hit = segCross(a, b, rv.pts[rk - 1], rv.pts[rk]);
        if (!hit) continue;
        const [x, y] = hit.p;
        if (last && Math.hypot(last[0] - x, last[1] - y) < 28) continue;
        // in einem Ort quert die Straße auf der Stadtbrücke (regionTerrain zählt den Ort als Übergang)
        if (places.some((t) => t.rank && Math.hypot(t.x - x, t.y - y) < Math.max(HEX_PX * 0.19, (SETTLE_HALF[t.t] || 30) * (t.k || 1)) * 0.85)) continue;
        if (out.some((q) => Math.hypot(q.x - x, q.y - y) < 30)) continue;
        last = [x, y];
        const rr = rv.pts[rk][2];
        // Bäche unter WIDE_RIVER sind ohne Übergang querbar (regionTerrain): dort kein Symbol
        if (rr < WIDE_RIVER) continue;
        const rot = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
        if (r.main) out.push({ t: 'rgBridge', x, y, rot, v: 0 });
        else if (rr < 4.5) out.push({ t: 'rgFord', x, y, rot, v: 0 });
        else out.push({ t: 'rgBridge', x, y, rot, v: 1 });
      }
    }
  }
  // Pässe: höchster Punkt einer Hauptstraße im Gebirge
  const { gw, gh, G, h, rangeMask } = L;
  for (const r of roads) {
    if (!r.main) continue;
    let best = -1;
    let bh = MOUNT_H - 0.04;
    for (let k = 1; k < r.pts.length - 1; k++) {
      const [x, y] = r.pts[k];
      const c = clamp(Math.floor(y / G), 0, gh - 1) * gw + clamp(Math.floor(x / G), 0, gw - 1);
      if (rangeMask[c] > 0.35 && h[c] > bh) (bh = h[c]), (best = k);
    }
    if (best < 0) continue;
    const [x, y] = r.pts[best];
    if (out.some((q) => q.t === 'rgPass' && Math.hypot(q.x - x, q.y - y) < 300) || places.some((t) => Math.hypot(t.x - x, t.y - y) < 60)) continue;
    const a = r.pts[best - 1];
    const b = r.pts[best + 1];
    out.push({ t: 'rgPass', x, y, rot: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI, v: 0 });
  }
  return out;
}

// --- Schmuck auf See ------------------------------------------------------------------------------------------------------
function seaDeco(L, mask, p, P) {
  const { gw, gh, sea, X, Y } = L;
  const D = chamfer(sea, gw, gh); // Abstand zum Land (in Zellen), nur im Meer > 0
  const want = [['rgShip', p.scale === 'continent' ? 2 : 1]];
  const out = [];
  // bemalt: die Seeschlange lieber im großen See
  let inLake = false;
  if (p.style === 'illustrated' && p.wildness >= 0.2) {
    const lk = L.lakes.filter((q) => q.cells.length >= 60).sort((a, b) => b.cells.length - a.cells.length)[0];
    if (lk) {
      const cx = lk.cells.reduce((a, c) => a + X(c % gw), 0) / lk.cells.length;
      const cy = lk.cells.reduce((a, c) => a + Y(Math.floor(c / gw)), 0) / lk.cells.length;
      let best = lk.cells[0];
      const dc = (c) => Math.hypot(X(c % gw) - cx, Y(Math.floor(c / gw)) - cy);
      for (const c of lk.cells) if (dc(c) < dc(best)) best = c;
      const x = X(best % gw);
      const y = Y(Math.floor(best / gw));
      if (!mask.any(x, y, 60, 30, ~WATER & 255)) {
        mask.ellipse(x, y, 80, 40, PLACE);
        out.push({ t: 'rgSeaMonster', x, y, v: 0, s: 1.4 });
        inLake = true;
      }
    }
  }
  if (!inLake && p.wildness >= 0.35 && (p.scale === 'realm' || p.scale === 'continent' || p.style === 'illustrated')) want.push(['rgSeaMonster', 1]);
  const cand = [];
  for (let j = 6; j < gh - 6; j += 2) for (let i = 6; i < gw - 6; i += 2) if (D[j * gw + i] >= 9) cand.push(j * gw + i);
  for (const [t, m] of want) {
    for (let k = 0, got = 0; k < 60 && got < m && cand.length; k++) {
      const c = cand[P.int(cand.length)];
      const x = X(c % gw);
      const y = Y(Math.floor(c / gw));
      const [w0, h0] = sz(t);
      if (mask.any(x, y, w0, h0, ~WATER & 255) || out.some((q) => Math.hypot(q.x - x, q.y - y) < 700)) continue;
      out.push({ t, x, y, v: 0 });
      mask.ellipse(x, y, w0 * 0.6, h0 * 0.6, PLACE);
      got++;
    }
  }
  return out;
}

// --- Stil „Bemalt“: Kulturorte, Schmuck an Land, gestreute Bäume, Spruchbänder ------------------------------------------
/** Breitenstufe des Spruchbands für einen Ortsnamen (Größe size, k: Breite je Zeichen in Schriftgrößen, Band um s gestreckt). */
export function bannerV(text, size = 'm', s = 1, k = 0.9) {
  const px = { s: 26, m: 40, l: 62, xl: 96 }[size] || 40;
  return clamp(Math.ceil(((text.length * px * k + 40) / s - 160) / 36), 0, 13);
}

/** Elfenstadt (feuchtes, flaches Land fern der Orte – dort wächst Wald), Zwergenstadt (Gebirgsrand), Orklager (Wildnis). */
function cultureSites(L, ppl, towns, holds, mask, cfg, P) {
  const { gw, gh, n, h, sea, lake, slope, wet, X, Y, rangeMask } = L;
  const tc = new Uint8Array(n).fill(1);
  for (const t of [...towns, ...holds]) tc[t.c] = 0;
  const dT = chamfer(tc, gw, gh);
  const k = (SYM[cfg.scale] || 1) * 1.75;
  const ok = (c, t) => {
    const i = c % gw;
    const j = (c - i) / gw;
    if (i < 6 || j < 6 || i >= gw - 6 || j >= gh - 6 || sea[c] || lake[c] >= 0) return false;
    const [w0, h0] = sz(t);
    return !mask.any(X(i), Y(j), w0 * 0.6 * k, h0 * 0.6 * k, WATER | RIVER | PLACE);
  };
  const best = (t, score) => {
    let b = -1;
    let bs = -Infinity;
    for (let c = 0; c < n; c += 2) {
      const s = score(c);
      if (s > bs && ok(c, t)) (bs = s), (b = c);
    }
    return b;
  };
  const town = (c, t, culture) => {
    const x = X(c % gw);
    const y = Y(Math.floor(c / gw));
    const [w0, h0] = sz(t);
    mask.ellipse(x, y, w0 * 0.55 * k, h0 * 0.55 * k, PLACE);
    return { x, y, c, rank: 'town', t, culture, score: 1, river: ppl.dR[c] <= 1.5, coast: ppl.dS[c] <= 1.6, port: false, lake: ppl.dLk[c] <= 1.6, conf: false, mouth: false };
  };
  const ce = best('rgElfCity', (c) => (h[c] < HILL_H + 0.06 && slope[c] < 0.03 && wet[c] > 0.35 ? 1 + Math.min(dT[c], 16) / 16 + Math.min(wet[c], 1.2) * 0.5 + P.R() * 0.3 : -Infinity));
  if (ce >= 0 && dT[ce] >= 5) towns.push(town(ce, 'rgElfCity', 'elf'));
  const cd = best('rgDwarfHold', (c) => (h[c] > MOUNT_H - 0.03 && h[c] < MOUNT_H + 0.12 && rangeMask[c] > 0.25 && dT[c] >= 4 ? 2 - Math.min(dT[c], 30) / 30 + P.R() * 0.3 : -Infinity));
  if (cd >= 0) towns.push(town(cd, 'rgDwarfHold', 'dwarf'));
  const co = best('rgOrcCamp', (c) => (h[c] < MOUNT_H && dT[c] >= 7 ? Math.min(dT[c], 25) / 25 + (wet[c] < 0.45 ? 0.5 : 0) + h[c] + P.R() * 0.3 : -Infinity));
  if (co >= 0) {
    const x = X(co % gw);
    const y = Y(Math.floor(co / gw));
    const [w0, h0] = sz('rgOrcCamp');
    mask.ellipse(x, y, w0 * 0.55 * k, h0 * 0.55 * k, PLACE);
    holds.push({ x, y, c: co, kind: 'orc_camp', t: 'rgOrcCamp', v: 0 });
  }
}

/** Drache über dem Gebirge, Schiffswrack an der Küste. */
function landDeco(L, mask, towns, cfg, P) {
  const { gw, gh, n, h, sea, X, Y, rangeMask } = L;
  const out = [];
  const mt = [];
  for (let c = 0; c < n; c += 3) if (h[c] > MOUNT_H + 0.05 && rangeMask[c] > 0.3) mt.push(c);
  for (let k = 0; k < 40 && mt.length && !out.length; k++) {
    const c = mt[P.int(mt.length)];
    const x = X(c % gw);
    const y = Y(Math.floor(c / gw)) - 140;
    if (y < 140 || x < 200 || x > L.W - 200 || mask.any(x, y, 120, 90, PLACE | FURN)) continue;
    out.push({ t: 'rgDragon', x, y, v: 0, s: 1.7 });
    mask.ellipse(x, y, 120, 90, PLACE);
  }
  const coast = [];
  for (let j = 4; j < gh - 4; j++) {
    for (let i = 4; i < gw - 4; i++) {
      const c = j * gw + i;
      if (!sea[c]) continue;
      if (!sea[c - 1] || !sea[c + 1] || !sea[c - gw] || !sea[c + gw]) coast.push(c);
    }
  }
  for (let k = 0; k < 60 && coast.length; k++) {
    const c = coast[P.int(coast.length)];
    const x = X(c % gw);
    const y = Y(Math.floor(c / gw));
    if (towns.some((t) => Math.hypot(t.x - x, t.y - y) < 260) || mask.any(x, y, 50, 34, PLACE | FURN)) continue;
    out.push({ t: 'rgWreck', x, y, v: 0 });
    mask.ellipse(x, y, 50, 34, PLACE);
    break;
  }
  return out;
}

/** Einzelne Bäume über das Land: Nadel- und Laubbäume, verschneit im Schnee, kahl in Steppe und Ödnis. */
function scatterTrees(L, cov, mask, cfg, P) {
  const { gw, gh, G, sea, lake, temp } = L;
  const out = [];
  // Dichte aus einem Rauschfeld: Haine dicht und sich überdeckend, offene Wiese mit wenigen Einzelbäumen
  const sp = 46;
  const block = WATER | RIVER | ROAD | PLACE | RELIEF | FURN | FIELD;
  const f1n = fbm(cfg.seed + 41, 3);
  const f2n = fbm(cfg.seed + 43, 2);
  const nz = (x, y) => 0.5 + 0.5 * (f1n(x / 900, y / 900) * 0.75 + f2n(x / 220, y / 220) * 0.25) * 1.6;
  let row = 0;
  for (let y = 40; y < L.H - 10; y += sp * 0.8, row++) {
    for (let x = (row % 2) * sp * 0.5 + 20; x < L.W - 10; x += sp) {
      const jx = x + P.rnd(-sp * 0.42, sp * 0.42);
      const jy = y + P.rnd(-sp * 0.32, sp * 0.32);
      const c = clamp(Math.floor(jy / G), 0, gh - 1) * gw + clamp(Math.floor(jx / G), 0, gw - 1);
      if (sea[c] || lake[c] >= 0 || cov.mountain[c] || cov.forest[c]) continue;
      const g = nz(jx, jy);
      const snow = cov.snow[c] || temp[c] < 0.16 || (cfg.climate === 'cold' && cov.tundra[c]);
      const waste = cov.desert[c] || (cov.tundra[c] && !snow);
      let prob = g > 0.62 ? 0.8 : g > 0.57 ? 0.3 : 0.035;
      if (waste) prob = g > 0.6 ? 0.25 : 0.07;
      else if (cov.clear[c] || cov.swamp[c]) prob *= 0.4;
      if (P.R() > prob) continue;
      if (mask.any(jx, jy - 8, 12, 10, block)) continue;
      const v = snow ? 12 + P.int(4) : waste ? 8 + P.int(4) : cov.steppe[c] ? P.pick([4, 7, 7, 5]) : temp[c] < 0.42 || P.R() < 0.55 ? P.int(4) : P.pick([4, 4, 5, 7, 7, 5, 4, 7, 6]);
      const s = Math.round(P.rnd(1.1, 1.4) * 100) / 100;
      out.push({ t: 'rgTree', x: jx, y: jy - 20 * s, s, v });
      mask.ellipse(jx, jy - 6, 8, 6, WOOD);
      if (out.length >= 2200) return out;
    }
  }
  return out;
}

// --- Reiche auf dem Erdteil ----------------------------------------------------------------------------------------------
function continentRealms(L, ppl, towns, P) {
  const { gw, gh, n, G, h, sea, lake, X, Y } = L;
  const cities = towns.filter((t) => t.rank === 'city').sort((a, b) => b.score - a.score || a.c - b.c);
  const caps = [];
  for (const t of cities) if (caps.length < 6 && caps.every((q) => Math.hypot(q.x - t.x, q.y - t.y) > L.W * 0.2)) caps.push(t);
  const owner = new Int16Array(n).fill(-1);
  const g = new Float64Array(n).fill(Infinity);
  const done = new Uint8Array(n);
  // Dijkstra über Eimer (Kosten in halben Schritten) – genau genug für Grenzen
  // etwas Unruhe, damit Grenzen auf freiem Land nicht schnurgerade laufen
  const wig = fbm(P.int(1e9), 3);
  const costA = new Float64Array(n);
  for (let c = 0; c < n; c++) costA[c] = sea[c] || lake[c] >= 0 ? Infinity : 1 + (h[c] > MOUNT_H ? 9 : h[c] > HILL_H ? 1.5 : 0) + (ppl.riverCell[c] >= 2 ? 6 : 0) + 0.9 * (wig(X(c % gw) / 500, Y(Math.floor(c / gw)) / 500) + 0.5);
  const cost = (c) => costA[c];
  const buckets = [];
  const push = (d, c) => {
    const b = Math.floor(d * 2);
    (buckets[b] ||= []).push(c);
  };
  caps.forEach((t, k) => {
    owner[t.c] = k;
    g[t.c] = 0;
    push(0, t.c);
  });
  for (let b = 0; b < buckets.length; b++) {
    const list = buckets[b];
    if (!list) continue;
    for (let q = 0; q < list.length; q++) {
      const c = list[q];
      // veraltete Einträge und schon erledigte Zellen überspringen
      if (done[c] || Math.floor(g[c] * 2) !== b) continue;
      done[c] = 1;
      const i = c % gw;
      const j = (c - i) / gw;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const ni = i + di;
          const nj = j + dj;
          if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue;
          const nc = nj * gw + ni;
          const w = cost(nc) * (di && dj ? 1.414 : 1);
          if (!Number.isFinite(w)) continue;
          if (!done[nc] && g[c] + w < g[nc]) {
            g[nc] = g[c] + w;
            owner[nc] = owner[c];
            push(g[nc], nc);
          }
        }
      }
    }
  }
  const list = caps.map((t, k) => ({ cap: t, kind: P.pick(['realm', 'realm', 'duchy', 'march', 'free']), cells: [] }));
  for (let c = 0; c < n; c++) if (owner[c] >= 0) list[owner[c]].cells.push(c);
  // Grenzen: Umriss je Reich, nur wo auf der anderen Seite ein Reich mit höherer Nummer liegt
  const borders = [];
  const ownAt = (x, y) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    return i < 0 || j < 0 || i >= gw || j >= gh ? -2 : sea[j * gw + i] || lake[j * gw + i] >= 0 ? -2 : owner[j * gw + i];
  };
  for (let k = 0; k < caps.length; k++) {
    const F = new Float32Array((gw + 2) * (gh + 2));
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) if (owner[j * gw + i] === k) F[(j + 1) * (gw + 2) + i + 1] = 1;
    for (const loop of marchingSquares(F, gw + 2, gh + 2, 0.5)) {
      let run = [];
      const flush = () => {
        if (run.length >= 4) borders.push(chaikinOpen(run, 2).map(([x, y]) => [x * G, y * G]));
        run = [];
      };
      for (let q = 0; q < loop.length; q++) {
        const a = loop[(q - 1 + loop.length) % loop.length];
        const b = loop[(q + 1) % loop.length];
        const p0 = loop[q];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const l = Math.hypot(dx, dy) || 1;
        // Zellmitten liegen bei +0,5 im Rand-Gitter um eins verschoben
        const sx = p0[0] - 1 + 0.5;
        const sy = p0[1] - 1 + 0.5;
        const o1 = ownAt(sx - 0.5 + (-dy / l) * 0.7, sy - 0.5 + (dx / l) * 0.7);
        const o2 = ownAt(sx - 0.5 + (dy / l) * 0.7, sy - 0.5 + (-dx / l) * 0.7);
        const other = o1 === k ? o2 : o2 === k ? o1 : -2;
        if (other > k) run.push([sx, sy]);
        else flush();
      }
      flush();
    }
  }
  return { owner, list, borders };
}

function chaikinOpen(pts, iter) {
  let p = pts;
  for (let k = 0; k < iter; k++) {
    const q = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i];
      const b = p[i + 1];
      q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    q.push(p[p.length - 1]);
    p = q;
  }
  return p;
}
