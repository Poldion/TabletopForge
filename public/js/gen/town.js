// Kartenbauer, Generator „town“: Stadtviertel oder Dorfmitte als Kampfkarte (5-Fuß-Felder). Regelwerk nach echten
// Stadtplänen, Grabungen und Bauaufnahmen mittelalterlicher Städte (Notiz „town quarter“, zusammengefasst):
// - Hauptstraße quer über die Karte, ein- bis zweimal geknickt, Breite wechselt; Platz in der Mitte, an den Ecken
//   betreten; Hintergasse und Südgasse parallel, Quergassen zu den anderen Rändern; 3–5 Ausgänge an verschiedenen
//   Rändern; schmale Durchgänge und Einfahrten alle 3–5 Grundstücke.
// - Nichts ist ganz gerade: Straßen und Gassen laufen leicht schräg mit sanften Knicken, Gassen münden schräg, der
//   Platz ist ein Trapez; Häuser stehen als gedrehte Rechtecke an der Straßenkante (an Knicken fächern sie auf), jedes
//   ein wenig schief, die Fronten springen vor und zurück, kleine Häuschen füllen die Lücken. Begehbare Häuser bleiben
//   achsparallel im Raster (an einer schrägen Straße etwas zurückgesetzt).
// - Grundstücke quer zur Straße, Breiten aus einem Grundmaß und seinen Hälften/Dritteln (reich 10–13, normal 6–9, arm
//   3–5), Hof dahinter mit Mauern und einem Tor zur Gasse, Holz, Fässer, Brunnen, Abort, Garten.
// - Häuser, die man nicht betritt, zeigen ihr Dach (sperrt im Spiel Bewegung und Sicht); Deckung in Reihen von 2–4
//   Häusern gleich; Giebel zur Straße bei schmalen, Traufe bei breiten Grundstücken; an jeder Front eine Haustür.
// - 1–4 Häuser sind begehbar und eingerichtet (Laden, Werkstatt, Kaufmannshaus, Mietshaus, Hofstelle, Speicher,
//   Rathaus – building-house.js) mit Tür zur Straße, Tür zum Hof und oben einem Ausstieg aufs Nachbardach.
// - Dachebene (uppers[0]): Dächer begehbar, Gassen tiefer und abgedunkelt, Sprünge über Durchgänge, Bretter über
//   Gassen, eine Leine über die Hauptstraße, Wege hinauf alle 10–15 Felder (Leitern, Gerüst, Schuppen, Mauertreppen).
// - Spielbarkeit: jede Tür und jeder Ausgang erreichbar, mehrere deutlich verschiedene Wege zwischen den Ausgängen,
//   eine freie Fahrgasse auf der Hauptstraße, Deckung alle paar Felder (keine freie Fläche über 8 × 8), Menschenmengen
//   als schwieriges Gelände, Laternen nur an Einmündungen, Türen und am Platz.
// Viertel: Markt, Handwerker, reiches Viertel, Elendsviertel, Hafen, Dorfanger. Glanzstücke: Kirche am Platz,
// Stadtmauer, Fluss mit Brücke, Rathaus mit Laube, Brandstelle, Haus im Bau.
import { rng, newScene } from '../mb-geom.js';
import { C, kit, newFloor } from './building-core.js';
import { transform } from './building.js';
import { frame, placeHouses, courtyards, yards } from './town-plan.js';
import { surfaces, yardWalls, roofs, interiors } from './town-build.js';
import { stage, fronts, backyards, barns, waysUp, crowds, lights, cover, clearLane, streetLife, clearUnderRoofs } from './town-dress.js';
import { reserveChurch, church, cityWall, river, burntPlot, burntDress, scaffoldHouse } from './town-sets.js';
import { repair } from './town-walk.js';
import { roofLayer } from './town-roof.js';

export const QUARTERS = ['market', 'craftsmen', 'rich', 'slum', 'harbour', 'village_green'];
export const SET_PIECES = ['church_square', 'city_wall', 'river', 'town_hall', 'burnt_plot', 'scaffold'];

/** Begehbare Häuser je Viertel in der Reihenfolge, in der sie gesetzt werden (das erste an der Bühne). */
const WANT = {
  market: ['shop', 'merchant', 'tenement', 'workshop'],
  craftsmen: ['workshop', 'workshop', 'shop', 'tenement'],
  rich: ['merchant', 'shop', 'merchant', 'workshop'],
  slum: ['tenement', 'tenement', 'workshop', 'tenement'],
  harbour: ['warehouse', 'shop', 'tenement', 'workshop'],
  village_green: ['farmstead', 'workshop', 'farmstead', 'tenement'],
};

/** Eckdaten lesen (unbekannte Werte fallen auf die Voreinstellung). */
export function townParams(params = {}) {
  const q = QUARTERS.includes(params.quarter) ? params.quarter : 'market';
  let sets = (Array.isArray(params.set_pieces) ? params.set_pieces : []).filter((s) => SET_PIECES.includes(s));
  // was zum Viertel nicht passt, fällt weg (der Hafen hat sein Wasser, das Dorf keine Mauer und kein Rathaus)
  if (q === 'harbour') sets = sets.filter((s) => s !== 'river');
  if (q === 'village_green') sets = sets.filter((s) => !['city_wall', 'river', 'town_hall'].includes(s));
  return {
    quarter: q,
    size: ['S', 'M', 'L'].includes(params.size) ? params.size : 'M',
    wealth: Number.isFinite(Number(params.wealth)) && params.wealth !== '' && params.wealth !== null ? Math.max(0, Math.min(1, Number(params.wealth))) : 0.5,
    crowd: ['empty', 'some', 'full'].includes(params.crowd) ? params.crowd : 'some',
    time: ['day', 'evening', 'night'].includes(params.time) ? params.time : 'day',
    set_pieces: [...new Set(sets)].slice(0, 3),
    biome: params.biome || 'meadow',
  };
}

/** Szene erzeugen (Vertrag siehe docs/mapbuilder-generators.md). */
export function generate(params = {}, o = {}) {
  const p = townParams(params);
  const seed = (Number(o.seed) || 1) >>> 0;
  let n = 0;
  const uid = o.uid || (() => `t${(n++).toString(36)}`);
  const oo = { ...o, uid, size: o.size || (() => [60, 60]), known: o.known || (() => true) };
  const P = rng((seed * 2654435761 + 131) >>> 0);
  const sp = new Set(p.set_pieces);
  const G = { params: p, P, upAt: [], sheds: [], houses: [] };
  frame(G);
  G.K = kit(oo, P, () => [G.cols * C, G.rows * C]);
  G.ground = newFloor(0);
  G.up = newFloor(1);
  const village = p.quarter === 'village_green';
  const biome = village
    ? (['meadow', 'shire', 'desert', 'tundra', 'swamp'].includes(p.biome) ? p.biome : 'meadow')
    : (['desert', 'tundra'].includes(p.biome) ? p.biome : 'town');
  G.scene = newScene(G.cols, G.rows, biome);
  G.scene.seed = seed;
  // Tageszeit: der Kartenbauer setzt danach die Beleuchtung (Abend, Nacht)
  G.scene.time = p.time;
  // Plan: Kirchhof vormerken, Häuser an den Fronten, Brandstelle, Höfe
  if (sp.has('church_square')) reserveChurch(G);
  const S = p.size === 'S' ? 0 : p.size === 'M' ? 1 : 2;
  const count = [1, 2, 3][S] + (P.R() < 0.5 ? 1 : 0);
  const want = WANT[p.quarter].slice(0, count);
  if (sp.has('town_hall')) want.splice(0, want.length === 4 ? 1 : 0, 'townhall');
  placeHouses(G, want);
  if (sp.has('burnt_plot')) burntPlot(G);
  courtyards(G);
  yards(G);
  // Bauen: Beläge, Hofmauern, begehbare Häuser, Dächer, Glanzstücke
  surfaces(G);
  yardWalls(G);
  interiors(G);
  roofs(G);
  // freie Fahrgassen auf allen Straßen, bevor etwas auf die Straße kommt
  clearLane(G);
  church(G);
  cityWall(G);
  river(G);
  burntDress(G);
  // Ausstatten: Bühne, Nebengebäude, Fronten, Wege aufs Dach, Höfe
  stage(G);
  barns(G);
  if (sp.has('scaffold')) scaffoldHouse(G);
  fronts(G);
  backyards(G);
  waysUp(G);
  streetLife(G);
  lights(G);
  cover(G);
  repair(G);
  crowds(G);
  clearUnderRoofs(G);
  roofLayer(G);

  // Szene zusammensetzen
  const scene = G.scene;
  scene.cols = G.cols;
  scene.rows = G.rows;
  const lists = (fl) => ({ rooms: fl.rooms, walls: fl.walls, openings: fl.openings, objects: fl.objects, labels: fl.labels });
  Object.assign(scene, lists(G.ground));
  scene.uppers = [lists(G.up)];
  const KEEP = new Set(['id', 'k', 'x', 'y', 'w', 'h', 'cx', 'cy', 'r', 'floor', 'open', 'ruin', 'timber']);
  for (const fl of [scene, ...scene.uppers]) fl.rooms = fl.rooms.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => KEEP.has(k))));
  const mirror = P.R() < 0.5;
  const turn = P.R() < 0.4;
  if (!o.debug) transform(scene, mirror, turn);
  const stats = {
    enter: G.houses.filter((h) => h.enter && h.plan).map((h) => h.enter),
    missing: G.missing,
    houses: G.houses.filter((h) => h.roof && !h.gone).length,
    upAt: G.upAt.length,
    planks: G.planks?.length || 0,
  };
  const res = { scene, rooms: [], stats };
  if (o.debug) res.G = G;
  return res;
}
