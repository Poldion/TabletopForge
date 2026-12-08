// Regionalkarten im Spiel: was der Kartenbauer beim Übernehmen einer Regionalkarte (scene.scale === 'region') an die
// Karte schreibt – Sechseckraster in Meilen, Gelände für das Reisewerkzeug und die Orte mit ihren Eckdaten. Ohne DOM.
//
// Vertrag mit dem Regionalgenerator:
//   scene.region = { scale, milesAcross, hexMiles, hexPx, orient: 'flat'|'pointy' }, scene.style = 'colour'|'parchment'
//   Siedlungen: Objekt mit o.settle = { name, size, site, castle, roads, wealth, biome } (Eckdaten des
//   Siedlungsgenerators, gen/index.js); Burgen, Ruinen und andere Orte: o.place = { name, kind }
//   regionTerrain(scene) aus gen/region-terrain.js → { step, cols, rows, codes } (travel.js)
//
// Ergebnis an der Karte:
//   map.grid    { type: 'hex', size: hexPx, orient, unit: 'mi', per: hexMiles, … }
//   map.terrain { step, cols, rows, codes }
//   map.places  { id: { id, x, y, name, settle?, place?, mapId? } } – mapId verknüpft den Ort mit einer eigenen Karte
//               (z. B. der erzeugten Stadtkarte) und bleibt beim erneuten Übernehmen erhalten, wie der Zustand der Türen.
import { tr } from './i18n.js';
import { travelRecord } from './travel.js';

/** Eckdaten einer Siedlung für den Siedlungsgenerator (nur bekannte Schlüssel). */
export function settleParams(s = {}) {
  const out = {};
  for (const k of ['name', 'size', 'site', 'castle', 'origin', 'roads', 'wealth', 'biome']) if (s?.[k] != null && s[k] !== '') out[k] = s[k];
  return out;
}

/** Orte einer Szene (Siedlungen und andere Orte) – Verknüpfungen der bisherigen Orte (prev) bleiben erhalten. */
export function placesOf(scene, prev = {}) {
  const out = {};
  for (const o of scene?.objects || []) {
    const settle = o?.settle && typeof o.settle === 'object' ? o.settle : null;
    const place = o?.place && typeof o.place === 'object' ? o.place : null;
    if (!o?.id || !(settle || place) || !Number.isFinite(o.x) || !Number.isFinite(o.y)) continue;
    const old = prev?.[o.id];
    const p = { id: o.id, x: Math.round(o.x), y: Math.round(o.y), name: String(settle?.name || place?.name || old?.name || '').trim() };
    if (settle) p.settle = settleParams(settle);
    if (place) p.place = { ...place };
    if (old?.mapId) p.mapId = old.mapId;
    out[o.id] = p;
  }
  return out;
}

/**
 * Raster einer Regionalkarte. Beim ersten Übernehmen (bisher kein Sechseckraster) wird es eingeblendet und auf
 * Pergament in Tintenbraun gezeichnet; danach bleiben Sichtbarkeit, Farbe und Deckkraft, wie die Spielleitung sie
 * eingestellt hat.
 */
export function regionGrid(scene, prev = {}) {
  const rg = scene?.region || {};
  const size = Number(rg.hexPx) > 0 ? Number(rg.hexPx) : 140;
  const per = Number(rg.hexMiles) > 0 ? Number(rg.hexMiles) : 6;
  const grid = { type: 'hex', size, orient: rg.orient === 'pointy' ? 'pointy' : 'flat', unit: 'mi', per, offsetX: 0, offsetY: 0, cols: 0, rows: 0 };
  if (prev?.type !== 'hex') Object.assign(grid, { show: true, color: scene?.style === 'parchment' ? '#4a3418' : '#000000', opacity: scene?.style === 'parchment' ? 0.3 : 0.25 });
  return grid;
}

/** Brauchbare Geländedaten? */
export const validTerrain = (t) => !!t && t.step > 0 && Number.isInteger(t.cols) && Number.isInteger(t.rows) && t.cols > 0 && t.rows > 0 && typeof t.codes === 'string' && t.codes.length === t.cols * t.rows;

/**
 * Spieldaten einer Regionalkarte für das Übernehmen im Kartenbauer – oder null für alle anderen Karten.
 * terrain fehlt, solange es das Gelände-Modul nicht gibt oder es nichts Brauchbares liefert (dann bleibt das alte).
 */
export async function regionPlayData(scene, map) {
  if (scene?.scale !== 'region') return null;
  const out = { grid: regionGrid(scene, map?.grid), places: placesOf(scene, map?.places) };
  try {
    const mod = await import('./gen/region-terrain.js');
    const t = mod.regionTerrain?.(scene);
    if (validTerrain(t)) out.terrain = { step: t.step, cols: t.cols, rows: t.rows, codes: t.codes };
  } catch {
    /* Gelände-Modul (noch) nicht vorhanden */
  }
  return out;
}

/**
 * Ops beim Übernehmen im Kartenbauer, nach dem üblichen Raster (size CELL …): region = regionPlayData(…).
 *  - Regionalkarte: Sechseckraster, Orte, Gelände; eine vorhandene Reiseroute wird mit den neuen Daten nachgerechnet.
 *  - War die Karte eine Regionalkarte und ist jetzt etwas anderes (anderes erzeugt): wieder Quadrate in Fuß, Orte,
 *    Gelände und Route fallen weg – sonst blieben Meilenraster und Reisewerkzeug an einem Dungeon hängen.
 *  - Sonst nichts.
 */
export function regionOps(mapId, map, region) {
  const p = ['maps', mapId];
  if (region) {
    const ops = [{ t: 'merge', p: [...p, 'grid'], v: region.grid }, { t: 'merge', p, v: { places: region.places, ...(region.terrain ? { terrain: region.terrain } : {}) } }];
    if (map?.travel) {
      const next = { ...map, terrain: region.terrain || map.terrain, places: region.places };
      const rec = travelRecord(next, { ...(map.grid || {}), ...region.grid }, map.travel);
      ops.push(rec ? { t: 'set', p: [...p, 'travel'], v: rec } : { t: 'del', p: [...p, 'travel'] });
    }
    return ops;
  }
  const wasRegion = !!(map?.places || map?.terrain || (map?.grid?.type === 'hex' && map.grid.unit === 'mi'));
  if (!wasRegion) return [];
  return [
    { t: 'merge', p: [...p, 'grid'], v: { type: 'square', unit: 'ft' } },
    ...['places', 'terrain', 'travel'].filter((k) => map[k] != null).map((k) => ({ t: 'del', p: [...p, k] })),
  ];
}

/**
 * Ops, die einen Ort einer Karte mit einer anderen Karte verknüpfen (targetId) oder die Verknüpfung lösen (null).
 * entry: der Ort (aus map.places oder, im Kartenbauer vor dem Übernehmen, aus dem Objekt der Szene).
 */
export function linkOps(map, entry, targetId) {
  const base = ['maps', map.id, 'places'];
  const v = { ...entry, mapId: targetId || null };
  if (!map.places) return [{ t: 'set', p: base, v: { [entry.id]: v } }];
  if (!map.places[entry.id]) return [{ t: 'set', p: [...base, entry.id], v }];
  return [{ t: 'set', p: [...base, entry.id, 'mapId'], v: targetId || null }];
}

/** Ort aus einem Objekt der Szene (Kartenbauer, noch nicht übernommen). */
export const placeFromObject = (o) => placesOf({ objects: [o] })[o?.id] || null;

/** Verknüpfte Karte eines Orts, wenn es sie noch gibt. */
export const linkedMap = (st, place) => (place?.mapId && st?.maps?.[place.mapId]) || null;

/** Beschreibung eines Orts: Größe der Siedlung bzw. Art des Orts. */
export function placeKindLabel(p) {
  if (p?.settle) return { village: tr('Dorf'), small: tr('Kleine Stadt'), medium: tr('Mittlere Stadt'), large: tr('Große Stadt') }[p.settle.size] || tr('Siedlung');
  const k = p?.place?.kind;
  const known = { castle: tr('Burg'), ruin: tr('Ruine'), monastery: tr('Kloster'), tower: tr('Turm'), cave: tr('Höhle'), lair: tr('Hort'), shrine: tr('Schrein'), stones: tr('Steinkreis'), mine: tr('Mine'), camp: tr('Lager'), inn: tr('Gasthaus'), battle: tr('Schlachtfeld'), bridge: tr('Brücke'), ford: tr('Furt'), ferry: tr('Fähre'), pass: tr('Pass'), dungeon: tr('Dungeon') };
  return known[k] || (k ? String(k) : tr('Ort'));
}
