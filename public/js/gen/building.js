// Kartenbauer, Generator „building“: Kampfkarte eines Gebäudes mit echtem Raumprogramm (Regelwerk Abschnitt 3).
// Schenken und Gasthöfe: Schankraum zur Straße, Theke vor der Küche mit Gang und Regalwand, Kamin mit Sitzecke, Treppe
// in Sichtweite der Theke, Küche mit Hintertür, Speisekammer mit Falltür, Gästezimmer verschiedener Größe am Flur,
// Gewölbekeller, Stall mit Boxen und Heuboden, Hof mit Brunnen, Tränke, Wagen, Holzplatz, Abort. Stadtschenke schmal
// und tief zwischen Nachbarhäusern, Hafenkneipe mit Lagerhaus am Kai, Spelunke mit Nischen, Spielzimmer und
// Schmugglergang. Dazu kürzer: Schmiede, Kapelle, Wachposten, Bauernhaus (building-other.js).
// Regeln: erst Laufwege (jede Tür, Thekenfront, Treppe, Kamin, Küchentür), dann Möbel; 0,25–0,45 Sitze je Feld im
// Schankraum; mindestens zwei Außentüren und ein weiterer Weg (Kellerluke, Seitengasse, Lagerhaus, Fenster); Zeichen
// von Leben nach Betrieb und Tageszeit. Zum Schluss Prüfung: alle Türen zu Fuß erreichbar (sonst wird ausgeräumt), und
// der ganze Plan wird zufällig gespiegelt bzw. gedreht.
import { rng, newScene } from '../mb-geom.js';
import { C, kit, newFloor, walkGrid, reach, routeTo, doorCells, obbHit } from './building-core.js';
import { siteInn, siteTown, siteDock } from './building-site.js';
import { siteOther } from './building-other.js';

const ARCH = ['inn', 'city_tavern', 'dock_tavern', 'seedy', 'smithy', 'chapel', 'guardpost', 'farmhouse'];

/** Szene erzeugen (Vertrag siehe docs/mapbuilder-generators.md). */
export function generate(params = {}, o = {}) {
  const p = {
    archetype: ARCH.includes(params.archetype) ? params.archetype : 'inn',
    size: ['S', 'M', 'L'].includes(params.size) ? params.size : 'M',
    time: ['day', 'evening', 'night'].includes(params.time) ? params.time : 'day',
    crowd: ['empty', 'some', 'full'].includes(params.crowd) ? params.crowd : 'some',
    wealth: Number.isFinite(Number(params.wealth)) ? Math.max(0, Math.min(1, Number(params.wealth))) : 0.5,
    biome: params.biome || 'meadow',
  };
  const seed = (Number(o.seed) || 1) >>> 0;
  let n = 0;
  const uid = o.uid || (() => `b${(n++).toString(36)}`);
  const oo = { ...o, uid, size: o.size || (() => [60, 60]), known: o.known || (() => true) };
  const P = rng((seed * 2654435761 + 97) >>> 0);
  const G = { params: p, arch: p.archetype, P, cols: 30, rows: 22, ups: [], lows: [] };
  G.K = kit(oo, P, () => [G.cols * C, G.rows * C]);
  G.ground = newFloor(0);
  const town = ['city_tavern', 'seedy', 'dock_tavern'].includes(p.archetype);
  const biome = town && ['meadow', 'shire', 'magic'].includes(p.biome) ? 'town' : ['meadow', 'shire', 'desert', 'tundra', 'swamp', 'magic', 'town'].includes(p.biome) ? p.biome : 'meadow';
  G.scene = newScene(30, 22, biome);
  G.scene.seed = seed;
  // Stockwerke: Gasthöfe und Schenken haben ein Obergeschoss (große Stadtschenke zwei) und einen Keller
  if (['inn', 'city_tavern', 'dock_tavern', 'seedy'].includes(p.archetype)) {
    G.ups.push(newFloor(1));
    if (p.archetype === 'city_tavern' && p.size === 'L') G.ups.push(newFloor(2));
    G.lows.push(newFloor(-1));
  }
  if (p.archetype === 'inn') siteInn(G);
  else if (p.archetype === 'city_tavern') siteTown(G, false);
  else if (p.archetype === 'seedy') siteTown(G, true);
  else if (p.archetype === 'dock_tavern') siteDock(G);
  else siteOther(G);

  // Prüfen und nachbessern: jede Tür muss zu Fuß erreichbar sein
  const floors = [[G.ground, true], ...G.ups.map((f) => [f, false]), ...G.lows.map((f) => [f, false])];
  for (const [fl, outside] of floors) repair(G, fl, outside);

  // Szene zusammensetzen, dann zufällig spiegeln und/oder um 180° drehen
  const scene = G.scene;
  scene.cols = G.cols;
  scene.rows = G.rows;
  const lists = (fl, extra = []) => {
    const out = {};
    for (const k of ['rooms', 'walls', 'openings', 'objects', 'labels', ...extra]) out[k] = fl[k];
    return out;
  };
  Object.assign(scene, lists(G.ground));
  const uppers = G.ups.filter((f) => f.rooms.length).map((f) => lists(f));
  const lowers = G.lows.filter((f) => f.rooms.length).map((f) => lists(f, ['cave']));
  if (uppers.length) scene.uppers = uppers;
  if (lowers.length) scene.lowers = lowers;
  // nur die Raumangaben des Szenenformats behalten (cells, stove … sind Planungsdaten)
  const KEEP = new Set(['id', 'k', 'x', 'y', 'w', 'h', 'cx', 'cy', 'r', 'floor', 'open', 'ruin', 'timber']);
  const clean = (fl) => {
    fl.rooms = fl.rooms.map((r) => Object.fromEntries(Object.entries(r).filter(([k2]) => KEEP.has(k2))));
  };
  for (const fl of [scene, ...uppers, ...lowers]) clean(fl);
  if (!o.debug) transform(scene, P.R() < 0.5, P.R() < 0.4);
  // Kennzahlen für Tests und Fehlersuche (nicht Teil der Szene)
  const stats = { ...(G.ground.stats || {}), doors: G.ground.openings.filter((q) => q.k !== 'window').length };
  const res = { scene, rooms: [], stats };
  if (o.debug) res.G = G; // nur für Fehlersuche (Belegung, Laufwege)
  return res;
}

/**
 * Alle Türen eines Stockwerks erreichbar machen: von der ersten Tür aus suchen; was nicht erreicht wird, bekommt einen
 * Weg, auf dem verstellende Möbel (keine festen Stücke wie Theke oder Kamin) wegfallen. Lässt sich eine Tür so nicht
 * anschließen (nur feste Stücke im Weg), kommt die nächste dran.
 */
function repair(G, fl, outside) {
  const doors = fl.openings.filter((q) => q.k !== 'window' && q.k !== 'secret');
  if (doors.length < 2) return;
  const given = new Set(); // Felder, die sich nicht anschließen ließen
  for (let round = 0; round < 24; round++) {
    const g = walkGrid(fl, G.cols, G.rows, { outside });
    const start = doors.flatMap((q) => doorCells(q)).find(([i, j]) => g.open(i, j) && (outside || g.owner[j * G.cols + i] >= 0));
    if (!start) return;
    const seen = reach(g, ...start);
    const miss = doors.flatMap((q) => doorCells(q)).find(([i, j]) => i >= 0 && j >= 0 && i < G.cols && j < G.rows && (outside || g.owner[j * G.cols + i] >= 0) && !seen.has(`${i},${j}`) && !given.has(`${i},${j}`));
    if (!miss) return;
    // Weg suchen, auf dem Möbel teuer, aber erlaubt sind
    const loose = walkGrid(fl, G.cols, G.rows, { outside, ignore: () => true });
    const cost = (i, j) => (outside || loose.owner[j * G.cols + i] >= 0 ? (g.open(i, j) ? 1 : 25) : Infinity);
    const path = routeTo(loose, miss, seen, cost, 0);
    let removed = 0;
    for (const [i, j] of path || []) {
      if (g.open(i, j)) continue;
      // dieselbe Prüfung wie im Laufraster: gedrehtes Rechteck gegen das um 8 px verkleinerte Feld
      const cell = { x: i * C + C / 2, y: j * C + C / 2, hw: C / 2 - 8, hh: C / 2 - 8, rot: 0 };
      for (const f of fl.fp.slice()) {
        if (!f.solid || f.anchor || !fl.objects.includes(f.obj)) continue;
        if (obbHit(f, cell)) removed += G.K.remove(fl, f.obj);
      }
    }
    if (!removed) given.add(`${miss[0]},${miss[1]}`);
  }
}

/** Ganze Szene (alle Stockwerke) spiegeln (links ↔ rechts) und/oder um 180° drehen. */
export function transform(scene, mirror, turn) {
  if (!mirror && !turn) return scene;
  const W = scene.cols * C;
  const H = scene.rows * C;
  const fx = (x) => (mirror !== turn ? W - x : x);
  const fy = (y) => (turn ? H - y : y);
  const pt = ([x, y]) => [Math.round(fx(x)), Math.round(fy(y))];
  const rot = (r = 0) => {
    let q = mirror ? -r : r;
    if (turn) q += 180;
    return ((Math.round(q) % 360) + 360) % 360;
  };
  const flipX = mirror !== turn;
  const floor = (fl) => {
    for (const r of fl.rooms || []) {
      if (r.k === 'circle') [r.cx, r.cy] = pt([r.cx, r.cy]);
      else {
        if (flipX) r.x = W - r.x - r.w;
        if (turn) r.y = H - r.y - r.h;
      }
    }
    for (const w of fl.walls || []) {
      [w.x1, w.y1] = pt([w.x1, w.y1]);
      [w.x2, w.y2] = pt([w.x2, w.y2]);
    }
    for (const q of [...(fl.openings || []), ...(fl.labels || [])]) [q.x, q.y] = pt([q.x, q.y]);
    for (const q of fl.objects || []) {
      [q.x, q.y] = pt([q.x, q.y]);
      const r2 = rot(q.rot);
      if (r2) q.rot = r2;
      else delete q.rot;
    }
    for (const st of fl.cave || []) st.pts = st.pts.map(pt);
  };
  floor(scene);
  for (const fl of [...(scene.uppers || []), ...(scene.lowers || [])]) floor(fl);
  for (const k of ['water', 'paths', 'roads', 'dirt', 'grounds', 'high']) for (const st of scene[k] || []) st.pts = st.pts.map(pt);
  for (const f of scene.fields || []) f.pts = f.pts.map(pt);
  for (const f of scene.fills || []) {
    const s = f.shape;
    if (s.k === 'ellipse') [s.cx, s.cy] = pt([s.cx, s.cy]);
    else if (s.k === 'rect') {
      if (flipX) s.x = W - s.x - s.w;
      if (turn) s.y = H - s.y - s.h;
    } else if (s.pts) s.pts = s.pts.map(pt);
  }
  return scene;
}
