// MCP-Schnittstelle: Arbeit am Bauplan einer Kartenbauer-Karte ohne Browser. Katalog (Metadaten der Teile), kompakte
// Sicht auf den Bauplan, Bearbeitungs-Operationen (atomar: alles oder nichts) und die eingebauten Generatoren.
// Alles in Feldern (1 Feld = 70 px = 5 ft) nach außen, intern in Kartenpixeln wie die Szene (docs/asset-packs.md
// „Szenenformat“). Das Kartenbild backt weiter der Browser („Karte übernehmen“ im Kartenbauer).
// Meldungen sind Englisch: sie gehen an ein Sprachmodell (MCP), nicht an die Oberfläche.
import { CELL, newScene, buildingOutline, nearestWall, wallPoints, inRoom, roomBox, roomMid, resample, UPPER_LISTS, LOWER_LISTS } from '../public/js/mb-geom.js';
import { THEMES, furnish } from '../public/js/mb-themes.js';
import { themeFromPlan } from '../public/js/mb-plan.js';
import { FLAT, ON_TOP, WALL_HUNG } from '../public/js/gen/building-core.js';
import { RESULT_LIMITS, BIOMES, FLOORS, GROUND_KINDS, CROPS, FIELD_BORDERS, FILL_KINDS, WALL_KINDS, OPENING_KINDS, LABEL_SIZES, TIMES, plainText } from '../shared/gen-result.js';
import { randomUUID } from 'node:crypto';
import en from '../public/i18n/en.js';

export { CELL };
export const MAX_UP = 4;
export const MAX_DOWN = 3;
export const MAX_OPS = 500;
export const THEME_KEYS = Object.keys(THEMES);
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/;

/** Fehler einer Operation oder eines Werkzeugs (Text geht so an das Sprachmodell). */
export class PlanError extends Error {}
const fail = (msg) => {
  throw new PlanError(msg);
};

// --- Katalog -----------------------------------------------------------------------------------------------------------
// Eingebaute Teile kommen direkt aus dem Katalog des Kartenbauers (public/js/mb-assets.js läuft ohne DOM): so sind
// Kennungen, Kategorien, Licht und Ebenen immer aktuell. Die Zeichengröße liest sich aus dem erzeugten SVG (wie
// sprite() im Browser). Englische Namen aus dem Sprachpaket der Oberfläche.

let builtin = null;
/** Eingebauter Katalog als Metadaten (einmal je Prozess berechnet, ~0,3 s). */
export async function builtinCatalog() {
  if (builtin) return builtin;
  const m = await import('../public/js/mb-assets.js');
  const B = m.BIOMES.meadow;
  const pieces = new Map();
  for (const [id, d] of Object.entries(m.CATALOG)) {
    if (d.imgs) continue; // Pack-Teile (nur im Browser eingetragen)
    let w = 60;
    let h = 60;
    if (d.size) w = h = d.size;
    else {
      try {
        const r = /width="([\d.]+)" height="([\d.]+)"/.exec(d.make(0, B, 0, 0));
        if (r) [w, h] = [Number(r[1]), Number(r[2])];
      } catch {
        /* Zeichnung braucht etwas anderes: Standardgröße */
      }
    }
    pieces.set(id, {
      id,
      de: d.label,
      en: en[d.label] || d.label,
      cat: d.cat,
      w,
      h,
      light: !!d.light,
      layer: d.layer === 'rug' ? 'rug' : d.layer === 'top' ? 'top' : 'normal',
      wallMount: d.wallMount || 0,
      scalable: !!d.size,
      block: !!d.block,
      tags: d.tags || '',
      snap: d.snap || null,
    });
  }
  const categories = {};
  for (const [k, v] of Object.entries(m.CATEGORIES)) categories[k] = { de: v, en: en[v] || v };
  builtin = { pieces, categories, biomes: m.BIOMES };
  return builtin;
}

/**
 * Ganzer Katalog: eingebaute Teile plus Teile eingeschalteter Asset-Packs (packs: Liste wie activePacks() in
 * server/packs.js). Liefert { pieces: Map, categories, biomes, known(t), size(t) → [w, h] px }.
 */
export async function catalogWith(packs = []) {
  const b = await builtinCatalog();
  const pieces = new Map(b.pieces);
  const categories = { ...b.categories };
  for (const p of packs) {
    const L = (t, l) => (t ? t[l] || t.en || t.de || '' : '');
    for (const c of p.categories || []) categories[`pack:${p.id}/${c.id}`] = { de: `${L(c.name, 'de')} · ${L(p.name, 'de')}`, en: `${L(c.name, 'en')} · ${L(p.name, 'en')}` };
    for (const q of p.pieces || []) {
      const id = `pack:${p.id}/${q.id}`;
      const [w, h] = q.sizePx || [70, 70];
      pieces.set(id, {
        id,
        de: L(q.name, 'de'),
        en: L(q.name, 'en'),
        cat: b.categories[q.category] ? q.category : `pack:${p.id}/${q.category}`,
        w,
        h,
        light: !!q.light || (q.variants || []).some((v) => v.light),
        layer: q.layer === 'rug' ? 'rug' : q.layer === 'roof' ? 'top' : 'normal',
        wallMount: q.wallMount === true ? Math.max(0, Math.round(h / 2) - 5) : q.wallMount || 0,
        scalable: !!q.scalable,
        block: !!q.blocksSight,
        tags: [...(q.tags || []), L(p.name, 'en')].join(' '),
        variants: (q.variants || []).length,
        pack: p.id,
      });
    }
  }
  return {
    pieces,
    categories,
    biomes: b.biomes,
    known: (t) => typeof t === 'string' && pieces.has(t),
    size: (t) => {
      const p = pieces.get(t);
      return p ? [p.w, p.h] : [60, 60];
    },
  };
}

/** Teil für das Sprachmodell (Größe in Feldern). */
const pieceInfo = (p) => {
  const out = { id: p.id, name: p.en, name_de: p.de, size: [round2(p.w / CELL), round2(p.h / CELL)], category: p.cat };
  if (p.light) out.light = true;
  if (p.layer !== 'normal') out.layer = p.layer === 'rug' ? 'floor' : 'above';
  if (p.wallMount) out.wall_mounted = true;
  if (p.scalable) out.scalable = true;
  if (p.block) out.blocks_sight = true;
  if (p.variants > 1) out.variants = p.variants;
  if (p.pack) out.pack = p.pack;
  return out;
};

/** Katalog durchsuchen: Wörter in Kennung, Namen (de/en), Kategorie und Schlagwörtern. */
export function searchCatalog(cat, { query = '', category = '', limit = 50, offset = 0 } = {}) {
  const words = String(query || '')
    .toLowerCase()
    .split(/[\s,]+/)
    .filter(Boolean)
    .slice(0, 8);
  const c = String(category || '');
  if (c && !cat.categories[c]) fail(`Unknown category "${c}". Categories: ${Object.keys(cat.categories).join(', ')}.`);
  const hits = [];
  for (const p of cat.pieces.values()) {
    if (c && p.cat !== c) continue;
    if (words.length) {
      const hay = `${p.id} ${p.en} ${p.de} ${p.cat} ${p.tags}`.toLowerCase();
      let score = 0;
      for (const w of words) {
        if (!hay.includes(w)) {
          score = -1;
          break;
        }
        score += p.id.toLowerCase() === w || p.en.toLowerCase() === w ? 3 : p.id.toLowerCase().startsWith(w) || p.en.toLowerCase().startsWith(w) ? 2 : 1;
      }
      if (score < 0) continue;
      hits.push([score, p]);
    } else hits.push([0, p]);
  }
  hits.sort((a, b) => b[0] - a[0] || a[1].id.localeCompare(b[1].id));
  const lim = clampInt(limit, 1, 200, 50);
  const off = clampInt(offset, 0, 1e6, 0);
  const counts = {};
  for (const p of cat.pieces.values()) counts[p.cat] = (counts[p.cat] || 0) + 1;
  return {
    total: hits.length,
    offset: off,
    pieces: hits.slice(off, off + lim).map(([, p]) => pieceInfo(p)),
    ...(!words.length && !c ? { categories: Object.fromEntries(Object.entries(cat.categories).map(([k, v]) => [k, { name: v.en, pieces: counts[k] || 0 }])) } : {}),
    room_themes: THEME_KEYS,
  };
}

/** Ähnliche Kennungen (für Fehlermeldungen bei Tippfehlern). */
function similar(cat, t, n = 5) {
  const s = String(t || '').toLowerCase();
  const dist = (a, b) => {
    const d = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let prev = d[0];
      d[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const tmp = d[j];
        d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = tmp;
      }
    }
    return d[b.length];
  };
  const score = (p) => {
    const id = p.id.toLowerCase();
    const words = [id, id.slice(0, s.length), ...p.en.toLowerCase().split(/[^a-z0-9]+/), ...p.de.toLowerCase().split(/[^a-zäöüß0-9]+/)].filter(Boolean);
    return Math.min(...words.map((w) => dist(s, w) + (w === id ? 0 : 0.5)), id.includes(s) || p.en.toLowerCase().includes(s) ? 0.8 : 99);
  };
  return [...cat.pieces.values()]
    .map((p) => [score(p), p.id])
    .sort((a, b) => a[0] - b[0] || a[1].length - b[1].length)
    .slice(0, n)
    .map((x) => x[1]);
}

// --- Hilfen ------------------------------------------------------------------------------------------------------------

const round2 = (v) => Math.round(v * 100) / 100;
const sq = (px) => round2(px / CELL);
const clampInt = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Math.round(Number(v)))) : d);
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const SIDES = { north: 0, east: 1, south: 2, west: 3, n: 0, e: 1, s: 2, w: 3, top: 0, right: 1, bottom: 2, left: 3 };
const SIDE_NAMES = ['north', 'east', 'south', 'west'];
const TERRAIN = {
  water: { key: 'water', width: 1.7 },
  path: { key: 'paths', width: 0.5 },
  road: { key: 'roads', width: 0.8 },
  dirt: { key: 'dirt', width: 1.4 },
  ground: { key: 'grounds', width: 3.7 },
  high: { key: 'high', width: 2 },
  cave: { key: 'cave', width: 2.3 },
};
export const TERRAIN_KINDS = Object.keys(TERRAIN);
const STROKE_KEYS = ['water', 'paths', 'roads', 'dirt', 'grounds', 'high'];
const TERRAIN_OF_KEY = Object.fromEntries(Object.entries(TERRAIN).map(([k, v]) => [v.key, k]));

/** Neue Kennung (wie uid() im Browser: 12 Hex-Zeichen). */
const uid = () => randomUUID().replace(/-/g, '').slice(0, 12);

/** Fehlende Listen ergänzen (wie link() im Kartenbauer, ohne die Verknüpfungen). */
export function normalizeScene(root) {
  for (const k of ['water', 'paths', 'roads', 'dirt', 'grounds', 'high', 'cave', 'fields', 'rooms', 'walls', 'openings', 'objects', 'fills', 'labels']) if (!Array.isArray(root[k])) root[k] = [];
  if (root.upper && typeof root.upper === 'object') root.uppers = [root.upper, ...(Array.isArray(root.uppers) ? root.uppers : [])];
  delete root.upper;
  for (const [key, max, lists] of [['uppers', MAX_UP, UPPER_LISTS], ['lowers', MAX_DOWN, LOWER_LISTS]]) {
    if (!Array.isArray(root[key]) || !root[key].length) delete root[key];
    else
      root[key] = root[key].slice(0, max).map((u) => {
        const st = isObj(u) ? u : {};
        for (const k of lists) if (!Array.isArray(st[k])) st[k] = [];
        return st;
      });
  }
  return root;
}

/** Leere Szene für eine neue Karte (wie newScene() im Kartenbauer). */
export function emptyScene(cols, rows, biome = 'meadow') {
  return newScene(cols, rows, BIOMES.includes(biome) ? biome : 'meadow');
}

/** Stockwerk: 0 Erdgeschoss, 1…4 Obergeschosse, −1…−3 Untergeschosse. */
export function storeyOf(root, f = 0) {
  const n = Number(f);
  if (!Number.isInteger(n)) fail(`floor must be an integer (0 = ground floor, 1… = upper floors, -1… = basements), got ${JSON.stringify(f)}.`);
  if (n === 0) return root;
  const list = n > 0 ? root.uppers : root.lowers;
  const st = list?.[Math.abs(n) - 1];
  if (!st) fail(`Floor ${n} does not exist. This map has ${root.uppers?.length || 0} upper floor(s) and ${root.lowers?.length || 0} basement(s). Use the operation add_floor first.`);
  return st;
}

/** Alle Kennungen der Szene (alle Stockwerke). */
function allIds(root) {
  const ids = new Set();
  for (const st of [root, ...(root.uppers || []), ...(root.lowers || [])]) for (const k of ['rooms', 'walls', 'openings', 'objects', 'labels', 'fills', 'fields']) for (const e of st[k] || []) if (e?.id) ids.add(e.id);
  return ids;
}

/** Wie viele Gegenstände über alle Stockwerke. */
const objectTotal = (root) => [root, ...(root.uppers || []), ...(root.lowers || [])].reduce((n, st) => n + (st.objects?.length || 0), 0);

// --- Kompakte Sicht ------------------------------------------------------------------------------------------------------

const roomView = (r) => {
  const out = { id: r.id };
  if (r.k === 'circle') Object.assign(out, { shape: 'circle', cx: sq(r.cx), cy: sq(r.cy), r: sq(r.r) });
  else if (r.k === 'hull') {
    const [x, y, w, h] = roomBox(r);
    Object.assign(out, { shape: 'ship_hull', ship: r.ship || null, bounds: { x: sq(x), y: sq(y), w: sq(w), h: sq(h) }, note: 'ship hull from the generator – can only be removed, not edited here' });
  } else Object.assign(out, { shape: 'rect', x: sq(r.x), y: sq(r.y), w: sq(r.w), h: sq(r.h) });
  if (r.floor) out.surface = r.floor;
  if (r.theme) out.theme = r.theme === 'custom' ? `custom: ${r.themeName || ''}`.trim() : r.theme;
  for (const k of ['open', 'ruin', 'timber']) if (r[k]) out[k] = true;
  if (r.wall === 'rail') out.rail = true;
  if (r.thick) out.wall_thickness = sq(r.thick);
  return out;
};
const openingView = (o) => {
  const out = { id: o.id, kind: o.k, x: sq(o.x), y: sq(o.y) };
  const a = Math.abs(((o.a || 0) % Math.PI) + Math.PI) % Math.PI;
  if (Math.abs(a) < 0.01 || Math.abs(a - Math.PI) < 0.01) out.orientation = 'horizontal';
  else if (Math.abs(a - Math.PI / 2) < 0.01) out.orientation = 'vertical';
  else out.angle = Math.round(((o.a || 0) * 180) / Math.PI);
  if (o.w && o.w !== 70) out.width = sq(o.w);
  if (o.locked) out.locked = true;
  return out;
};
const objectView = (o) => {
  const out = { id: o.id, piece: o.t, x: sq(o.x), y: sq(o.y) };
  if (o.rot) out.rot = o.rot;
  if (o.s && o.s !== 1) out.scale = o.s;
  if (o.v) out.variant = o.v;
  if (o.flip) out.flip = true;
  if (o.open) out.open = true;
  if (o.theme) out.room = o.theme;
  if (o.fill) out.fill = o.fill;
  return out;
};
const wallView = (w) => {
  const out = { id: w.id, x1: sq(w.x1), y1: sq(w.y1), x2: sq(w.x2), y2: sq(w.y2), kind: w.kind || 'wood' };
  if (w.thick) out.thickness = sq(w.thick);
  if (w.bend) out.bend = sq(w.bend);
  return out;
};
const labelView = (l) => ({ id: l.id, text: l.text, x: sq(l.x), y: sq(l.y), size: l.size || 'm', kind: l.kind || 'place', ...(l.tone ? { tone: l.tone } : {}) });
const strokeView = (kind, s, i) => {
  const out = { ref: `${kind}#${i}`, width: sq(2 * s.r), points: s.pts.length > 40 ? `${s.pts.length} points from (${sq(s.pts[0][0])}, ${sq(s.pts[0][1])}) to (${sq(s.pts.at(-1)[0])}, ${sq(s.pts.at(-1)[1])})` : s.pts.map(([x, y]) => [sq(x), sq(y)]) };
  if (s.sub) out.erase = true;
  if (s.g) out.ground = s.g;
  if (s.lvl) out.level = s.lvl;
  return out;
};
const shapeView = (s) =>
  s.k === 'rect' ? { shape: 'rect', x: sq(s.x), y: sq(s.y), w: sq(s.w), h: sq(s.h) } : s.k === 'ellipse' ? { shape: 'ellipse', cx: sq(s.cx), cy: sq(s.cy), rx: sq(s.rx), ry: sq(s.ry) } : { shape: 'polygon', points: (s.pts || []).map(([x, y]) => [sq(x), sq(y)]) };

/**
 * Kompakte Sicht auf ein Stockwerk. opts: floor, region { x, y, w, h } (Felder; nur Gegenstände darin),
 * limit (Gegenstände), detail 'full' | 'summary'.
 */
export function planView(root, map, cat, { floor = 0, region = null, limit = 400, detail = 'full' } = {}) {
  const st = storeyOf(root, floor);
  const ground = st === root;
  const out = {
    map: { id: map.id, name: map.name },
    size: { cols: root.cols, rows: root.rows, unit: 'squares (1 square = 5 ft = 70 px)' },
    biome: root.biome || 'meadow',
    ...(root.scale ? { scale: root.scale } : {}),
    ...(root.time ? { time: root.time } : {}),
    floor: Number(floor),
    floors: { ground: 0, uppers: root.uppers?.length || 0, basements: root.lowers?.length || 0 },
    image_status: root.unbaked ? 'plan changed – open the map builder and press “Apply map” to update the map image' : map.assetId ? 'map image is up to date' : 'no map image yet – open the map builder and press “Apply map”',
  };
  const objs = st.objects || [];
  if (detail === 'summary') {
    const counts = {};
    for (const o of objs) counts[o.t] = (counts[o.t] || 0) + 1;
    out.counts = { rooms: st.rooms.length, walls: st.walls.length, openings: st.openings.length, objects: objs.length, labels: st.labels.length };
    out.rooms = st.rooms.map(roomView);
    out.objects_by_piece = counts;
    return out;
  }
  out.rooms = st.rooms.map(roomView);
  out.walls = st.walls.map(wallView);
  out.openings = st.openings.map(openingView);
  let list = objs;
  if (isObj(region)) {
    const [x, y, w, h] = ['x', 'y', 'w', 'h'].map((k) => Number(region[k]) * CELL);
    if ([x, y, w, h].every(Number.isFinite)) list = list.filter((o) => o.x >= x && o.x <= x + w && o.y >= y && o.y <= y + h);
  }
  const lim = clampInt(limit, 1, 6000, 400);
  out.objects = list.slice(0, lim).map(objectView);
  if (list.length > lim) out.objects_note = `${list.length - lim} more objects not shown – use region or a higher limit.`;
  const used = new Set(out.objects.map((o) => o.piece));
  out.pieces = Object.fromEntries([...used].sort().map((t) => [t, cat.pieces.get(t)?.en || '(unknown piece – pack switched off or removed?)']));
  out.labels = st.labels.map(labelView);
  if (ground) {
    out.terrain = {};
    for (const key of STROKE_KEYS) if (root[key]?.length) out.terrain[TERRAIN_OF_KEY[key]] = root[key].map((s, i) => strokeView(TERRAIN_OF_KEY[key], s, i));
    if (root.cave?.length) out.terrain.cave = root.cave.map((s, i) => strokeView('cave', s, i));
    out.fills = root.fills.map((f) => ({ id: f.id, kind: f.kind, density: f.density, ...shapeView(f.shape), filled: objs.some((o) => o.fill === f.id) }));
    out.fields = root.fields.map((f) => ({ id: f.id, crop: f.crop || 'mixed', border: f.border || 'none', points: f.pts.map(([x, y]) => [sq(x), sq(y)]) }));
  } else if (st.cave?.length) out.terrain = { cave: st.cave.map((s, i) => strokeView('cave', s, i)) };
  return out;
}

// --- Bearbeiten ----------------------------------------------------------------------------------------------------------

/** Zahl in Feldern aus einer Operation lesen (Pflicht, wenn d undefined). */
function num(op, k, { min = -1e4, max = 1e4, d } = {}) {
  const v = op[k];
  if (v === undefined || v === null) {
    if (d !== undefined) return d;
    fail(`"${k}" is required (a number).`);
  }
  const n = Number(v);
  if (typeof v === 'boolean' || !Number.isFinite(n)) fail(`"${k}" must be a number, got ${JSON.stringify(v)}.`);
  if (n < min || n > max) fail(`"${k}" must be between ${min} and ${max}, got ${n}.`);
  return n;
}
const choice = (op, k, vals, d) => {
  const v = op[k];
  if (v === undefined || v === null) {
    if (d !== undefined) return d;
    fail(`"${k}" is required. Allowed: ${vals.join(', ')}.`);
  }
  if (!vals.includes(v)) fail(`"${k}" must be one of ${vals.join(', ')}, got ${JSON.stringify(v)}.`);
  return v;
};
const flag = (op, k) => {
  if (op[k] === undefined || op[k] === null) return undefined;
  if (typeof op[k] !== 'boolean') fail(`"${k}" must be true or false.`);
  return op[k];
};
const setFlag = (o, k, v) => {
  if (v === true) o[k] = true;
  else if (v === false) delete o[k];
};

/** Punkte [[x, y], …] in Feldern → px, mit Grenzen. */
function points(op, k, min, { cols, rows }) {
  const v = op[k];
  if (!Array.isArray(v) || v.length < min) fail(`"${k}" must be a list of at least ${min} points like [[x, y], …] (in squares).`);
  if (v.length > RESULT_LIMITS.points) fail(`"${k}" has too many points (at most ${RESULT_LIMITS.points}).`);
  return v.map((p, i) => {
    const x = Array.isArray(p) ? Number(p[0]) : Number(p?.x);
    const y = Array.isArray(p) ? Number(p[1]) : Number(p?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) fail(`"${k}"[${i}] is not a point [x, y].`);
    if (x < -1 || y < -1 || x > cols + 1 || y > rows + 1) fail(`"${k}"[${i}] (${x}, ${y}) lies outside the map (0…${cols} × 0…${rows}).`);
    return [Math.round(x * CELL * 10) / 10, Math.round(y * CELL * 10) / 10];
  });
}

/** Kennung für ein neues Element: eigene (gültig, frei) oder neu. */
function newIdFor(op, ids) {
  if (op.id !== undefined) {
    if (typeof op.id !== 'string' || !ID_RE.test(op.id)) fail(`"id" must match ${ID_RE} (letters, digits, _ and -; at most 40 characters).`);
    if (ids.has(op.id)) fail(`The id "${op.id}" is already used in this map.`);
    ids.add(op.id);
    return op.id;
  }
  let id;
  do id = uid();
  while (ids.has(id));
  ids.add(id);
  return id;
}

/** Element eines Stockwerks zu einer Kennung: { type, list, item } oder null. */
function findIn(st, id) {
  for (const [type, k] of [['room', 'rooms'], ['wall', 'walls'], ['opening', 'openings'], ['object', 'objects'], ['label', 'labels'], ['fill', 'fills'], ['field', 'fields']]) {
    const list = st[k];
    const item = list?.find((e) => e.id === id);
    if (item) return { type, list, item };
  }
  return null;
}
function need(st, id, type, floorNo) {
  if (typeof id !== 'string' || !id) fail(`"id" of the ${type || 'element'} is required.`);
  const f = findIn(st, id);
  if (!f) fail(`No element with id "${id}" on floor ${floorNo}${type ? ` (expected a ${type})` : ''}. Use get_plan to see the ids.`);
  if (type && f.type !== type) fail(`"${id}" is a ${f.type}, not a ${type}.`);
  return f;
}

/** Steht die Öffnung auf einer Wand (Raumrand oder freie Wand)? */
function onWall(st, x, y) {
  for (const r of st.rooms) {
    if (r.open) continue;
    if (r.k === 'rect') {
      const inX = x >= r.x - 3 && x <= r.x + r.w + 3;
      const inY = y >= r.y - 3 && y <= r.y + r.h + 3;
      if ((inX && (Math.abs(y - r.y) < 4 || Math.abs(y - r.y - r.h) < 4)) || (inY && (Math.abs(x - r.x) < 4 || Math.abs(x - r.x - r.w) < 4))) return true;
    } else if (r.k === 'circle' && Math.abs(Math.hypot(x - r.cx, y - r.cy) - r.r) < 6) return true;
    else if (r.k === 'hull' && inRoom(r, x, y, -8) && !inRoom(r, x, y, 8)) return true;
  }
  for (const w of st.walls) {
    const pts = wallPoints(w, 12);
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1];
      const [bx, by] = pts[i];
      const L2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L2));
      if (Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) < 5 + (w.thick || 0) / 2) return true;
    }
  }
  return false;
}

/** Punkt an der Innenseite einer Raumwand: side 0 Nord … 3 West, u = Lage längs der Wand (px), d = Abstand nach innen. */
function wallPt(room, side, u, d) {
  if (room.k === 'circle') {
    const a = [-Math.PI / 2, 0, Math.PI / 2, Math.PI][side] + (u - room.r) / room.r; // u um die Mitte der Seite
    return [room.cx + Math.cos(a) * (room.r - d), room.cy + Math.sin(a) * (room.r - d), a];
  }
  if (side === 0) return [room.x + u, room.y + d];
  if (side === 2) return [room.x + u, room.y + room.h - d];
  if (side === 1) return [room.x + room.w - d, room.y + u];
  return [room.x + d, room.y + u];
}
const sideLen = (room, side) => (room.k === 'circle' ? 2 * room.r : side % 2 ? room.h : room.w);
const sideOf = (op, k = 'side') => {
  const v = String(op[k] ?? '').toLowerCase();
  if (!Object.hasOwn(SIDES, v)) fail(`"${k}" must be one of north, east, south, west.`);
  return SIDES[v];
};

/** Raum eines Stockwerks für Einrichtung/Platzierung (nur Rechteck und Kreis). */
function roomFor(st, id, floorNo) {
  const { item } = need(st, id, 'room', floorNo);
  if (item.k === 'hull') fail(`Room "${id}" is a ship hull – use explicit coordinates instead.`);
  return item;
}

/** Grundfläche (gedrehtes Rechteck) eines Gegenstands. */
const footOf = (cat, o) => {
  const [w, h] = cat.size(o.t);
  const s = o.s || 1;
  return { x: o.x, y: o.y, hw: Math.max(2, (w * s) / 2 - 3), hh: Math.max(2, (h * s) / 2 - 3), rot: o.rot || 0 };
};
/** Überlappen zwei gedrehte Rechtecke (Trennachsen)? */
function obbHit(a, b) {
  const axes = [a.rot, a.rot + 90, b.rot, b.rot + 90].map((d) => [Math.cos((d * Math.PI) / 180), Math.sin((d * Math.PI) / 180)]);
  const proj = (q, [ax, ay]) => {
    const r = (q.rot * Math.PI) / 180;
    const ux = [Math.cos(r), Math.sin(r)];
    const uy = [-Math.sin(r), Math.cos(r)];
    const c = q.x * ax + q.y * ay;
    const e = q.hw * Math.abs(ux[0] * ax + ux[1] * ay) + q.hh * Math.abs(uy[0] * ax + uy[1] * ay);
    return [c - e, c + e];
  };
  return axes.every((ax) => {
    const [a0, a1] = proj(a, ax);
    const [b0, b1] = proj(b, ax);
    return a1 > b0 + 1 && b1 > a0 + 1;
  });
}
const solid = (cat, t) => {
  const p = cat.pieces.get(t);
  return !!p && p.layer === 'normal' && !FLAT.has(t) && !ON_TOP.has(t) && !WALL_HUNG.has(t) && !p.scalable;
};

/** Raum nach Thema oder eigener Liste einrichten (wie furnishRoom im Kartenbauer). Liefert die Zahl der Stücke. */
export function furnishRoom(st, room, theme, cat, seed = Math.floor(Math.random() * 1e9)) {
  st.objects = st.objects.filter((o) => o.theme !== room.id);
  if (!theme) {
    delete room.theme;
    delete room.themeDef;
    delete room.themeName;
    delete room.themeSeed;
    return 0;
  }
  room.themeSeed = seed;
  if (typeof theme === 'object') room.theme = 'custom';
  else {
    room.theme = theme;
    delete room.themeDef;
    delete room.themeName;
  }
  const outline = buildingOutline(st.rooms);
  const taken = st.objects
    .filter((o) => inRoom(room, o.x, o.y) && cat.known(o.t) && cat.pieces.get(o.t).layer !== 'rug')
    .map((o) => {
      const [w, h] = cat.size(o.t);
      return { x: o.x, y: o.y, hw: w / 2 + 4, hh: h / 2 + 4, rot: o.rot || 0 };
    });
  const isKitchen = (r) => r !== room && (r.theme === 'kitchen' || (r.theme === 'custom' && ['wall', 'center'].some((k) => (r.themeDef?.[k] || []).some((e) => e[0] === 'stove'))));
  const [cx, cy] = roomMid(room);
  const toward = st.rooms.filter(isKitchen).map(roomMid).sort((p, q) => Math.hypot(p[0] - cx, p[1] - cy) - Math.hypot(q[0] - cx, q[1] - cy))[0] || null;
  const made = furnish(room, theme, seed, {
    size: cat.size,
    known: (t) => cat.known(t) && !cat.pieces.get(t).scalable,
    openings: st.openings,
    walls: st.walls.flatMap((w) => {
      const t = w.kind === 'rampart' ? 15 : w.kind === 'stone' ? 7 : w.kind === 'palisade' ? 8 : 4;
      const pts = wallPoints(w);
      return pts.slice(1).map((q, i) => [...pts[i], ...q, t]);
    }),
    isWall: (x, y) => (nearestWall(outline, st.walls, x, y)?.d ?? 99) < 6,
    taken,
    toward,
  });
  for (const o of made) st.objects.push({ id: uid(), s: 1, ...o, theme: room.id });
  return made.length;
}

/**
 * Operationen auf eine Kopie des Bauplans anwenden – alles oder nichts. root: Szene (wird nicht verändert).
 * Liefert { scene, results, warnings } oder wirft PlanError mit „Operation n (art): …“.
 */
export function applyOps(root0, ops, cat, { floor: floor0 = 0 } = {}) {
  if (!Array.isArray(ops) || !ops.length) fail('"operations" must be a non-empty list.');
  if (ops.length > MAX_OPS) fail(`Too many operations in one call (at most ${MAX_OPS}).`);
  const root = normalizeScene(structuredClone(root0));
  const ids = allIds(root);
  const results = [];
  const warnings = [];
  const furnishLater = []; // [Stockwerk, Raum, Thema, Saat, Ergebnis]
  const bounds = () => ({ cols: root.cols, rows: root.rows });
  ops.forEach((op, i) => {
    const kind = isObj(op) ? op.op : undefined;
    try {
      if (!isObj(op)) fail('each operation must be an object like { "op": "add_room", … }.');
      if (typeof kind !== 'string' || !Object.hasOwn(OPS, kind)) fail(`unknown op ${JSON.stringify(kind)}. Known ops: ${Object.keys(OPS).join(', ')}.`);
      const fNo = op.floor === undefined ? floor0 : op.floor;
      const st = storeyOf(root, fNo);
      const entry = { op: i + 1, kind };
      const ctx = { root, st, floor: Number(fNo), cat, ids, bounds: bounds(), warn: (m) => warnings.push(`Operation ${i + 1} (${kind}): ${m}`), furnishLater, entry };
      Object.assign(entry, OPS[kind](op, ctx) || {});
      results.push(entry);
    } catch (err) {
      if (err instanceof PlanError) throw new PlanError(`Operation ${i + 1} (${kind ?? '?'}): ${err.message} Nothing was changed.`);
      throw err;
    }
  });
  for (const [st, room, theme, seed, res] of furnishLater) {
    if (!st.rooms.includes(room)) continue; // später im selben Aufruf entfernt
    res.furnished = furnishRoom(st, room, theme, cat, seed);
    if (!res.furnished && theme) warnings.push(`Room ${room.id}: nothing fitted for theme ${typeof theme === 'string' ? theme : 'custom'} (room too small or too full).`);
  }
  // Grenzen des Szenenformats (shared/gen-result.js)
  for (const st of [root, ...(root.uppers || []), ...(root.lowers || [])]) {
    for (const [k, max] of [['rooms', RESULT_LIMITS.rooms], ['walls', RESULT_LIMITS.walls], ['openings', RESULT_LIMITS.openings], ['labels', RESULT_LIMITS.labels], ['objects', RESULT_LIMITS.objectsPerFloor]]) {
      if ((st[k]?.length || 0) > max) fail(`Too many ${k} on one floor (at most ${max}). Nothing was changed.`);
    }
  }
  if (objectTotal(root) > RESULT_LIMITS.objects) fail(`Too many objects in the map (at most ${RESULT_LIMITS.objects}). Nothing was changed.`);
  for (const k of [...STROKE_KEYS, 'cave']) if (root[k].length > RESULT_LIMITS.strokes) fail(`Too many ${k} strokes (at most ${RESULT_LIMITS.strokes}). Nothing was changed.`);
  if (root.fills.length > RESULT_LIMITS.fills || root.fields.length > RESULT_LIMITS.fields) fail('Too many fill areas or fields. Nothing was changed.');
  delete root._innerRuns;
  if (root.fills.some((f) => !root.objects.some((o) => o.fill === f.id))) root._populate = true;
  return { scene: root, results, warnings };
}

const inMap = (ctx, x, y, what = 'point', m = 0) => {
  const { cols, rows } = ctx.bounds;
  if (!Number.isFinite(x) || !Number.isFinite(y)) fail(`${what} is not a valid position.`);
  if (x < -m || y < -m || x > cols * CELL + m || y > rows * CELL + m) fail(`${what} (${sq(x)}, ${sq(y)}) lies outside the map (0…${cols} × 0…${rows} squares).`);
};

const OPS = {
  set_map(op, ctx) {
    const { root } = ctx;
    if (ctx.floor !== 0) fail('set_map applies to the whole map – leave "floor" out.');
    let cols = root.cols;
    let rows = root.rows;
    if (op.cols !== undefined) cols = num(op, 'cols', { min: 6, max: 80 });
    if (op.rows !== undefined) rows = num(op, 'rows', { min: 6, max: 80 });
    if (!Number.isInteger(cols) || !Number.isInteger(rows)) fail('cols and rows must be whole numbers.');
    if (cols * rows > 3600) fail(`cols × rows must be at most 3600 (got ${cols} × ${rows} = ${cols * rows}).`);
    if (cols < root.cols || rows < root.rows) {
      const out = [root, ...(root.uppers || []), ...(root.lowers || [])].reduce((n, st) => n + st.objects.filter((o) => o.x > cols * CELL || o.y > rows * CELL).length + st.rooms.filter((r) => { const [x, y, w, h] = roomBox(r); return x + w > cols * CELL || y + h > rows * CELL; }).length, 0);
      if (out) ctx.warn(`${out} rooms/objects now lie (partly) outside the smaller map.`);
    }
    root.cols = cols;
    root.rows = rows;
    if (op.biome !== undefined) root.biome = choice(op, 'biome', BIOMES);
    if (op.time !== undefined) {
      if (op.time === null || op.time === 'none') delete root.time;
      else root.time = choice(op, 'time', TIMES);
    }
    if (op.scale !== undefined) {
      const s = choice(op, 'scale', ['battle', 'overview']);
      if (s === 'overview') root.scale = 'overview';
      else delete root.scale;
    }
    const still = flag(op, 'still');
    if (still !== undefined) setFlag(root, 'still', still);
    return { cols, rows, biome: root.biome };
  },

  add_floor(op, ctx) {
    const { root } = ctx;
    const which = choice(op, 'which', ['upper', 'basement', 'lower']);
    const key = which === 'upper' ? 'uppers' : 'lowers';
    const max = key === 'uppers' ? MAX_UP : MAX_DOWN;
    root[key] ||= [];
    if (root[key].length >= max) fail(`At most ${max} ${key === 'uppers' ? 'upper floors' : 'basements'}.`);
    const st = {};
    for (const k of key === 'uppers' ? UPPER_LISTS : LOWER_LISTS) st[k] = [];
    root[key].push(st);
    return { floor: key === 'uppers' ? root[key].length : -root[key].length };
  },

  add_room(op, ctx) {
    const shape = choice(op, 'shape', ['rect', 'circle'], 'rect');
    const r = {};
    if (shape === 'circle') {
      const cx = num(op, 'cx') * CELL;
      const cy = num(op, 'cy') * CELL;
      const rad = num(op, 'r', { min: 0.5, max: 40 }) * CELL;
      inMap(ctx, cx - rad, cy - rad, 'Room edge');
      inMap(ctx, cx + rad, cy + rad, 'Room edge');
      Object.assign(r, { k: 'circle', cx: Math.round(cx), cy: Math.round(cy), r: Math.round(rad) });
    } else {
      const x = num(op, 'x') * CELL;
      const y = num(op, 'y') * CELL;
      const w = num(op, 'w', { min: 0.5, max: 80 }) * CELL;
      const h = num(op, 'h', { min: 0.5, max: 80 }) * CELL;
      inMap(ctx, x, y, 'Room corner');
      inMap(ctx, x + w, y + h, 'Room corner');
      Object.assign(r, { k: 'rect', x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });
    }
    r.id = newIdFor(op, ctx.ids);
    roomProps(r, op);
    ctx.st.rooms.push(r);
    if (op.theme !== undefined || op.items !== undefined) queueFurnish(op, ctx, r);
    return { id: r.id };
  },

  update_room(op, ctx) {
    const { item: r } = need(ctx.st, op.id, 'room', ctx.floor);
    if (r.k === 'hull') fail('Ship hulls cannot be edited here (only removed).');
    const before = { ...r };
    if (r.k === 'circle') {
      if (op.cx !== undefined) r.cx = Math.round(num(op, 'cx') * CELL);
      if (op.cy !== undefined) r.cy = Math.round(num(op, 'cy') * CELL);
      if (op.r !== undefined) r.r = Math.round(num(op, 'r', { min: 0.5, max: 40 }) * CELL);
      inMap(ctx, r.cx - r.r, r.cy - r.r, 'Room edge');
      inMap(ctx, r.cx + r.r, r.cy + r.r, 'Room edge');
    } else {
      for (const k of ['x', 'y']) if (op[k] !== undefined) r[k] = Math.round(num(op, k) * CELL);
      for (const k of ['w', 'h']) if (op[k] !== undefined) r[k] = Math.round(num(op, k, { min: 0.5, max: 80 }) * CELL);
      inMap(ctx, r.x, r.y, 'Room corner');
      inMap(ctx, r.x + r.w, r.y + r.h, 'Room corner');
    }
    roomProps(r, op);
    // Verschoben (gleiche Größe): Inhalt, Türen und Fenster am Rand wandern mit
    const dx = (r.k === 'circle' ? r.cx - before.cx : r.x - before.x) || 0;
    const dy = (r.k === 'circle' ? r.cy - before.cy : r.y - before.y) || 0;
    let moved = 0;
    if ((dx || dy) && op.move_contents !== false) moved = shiftContents(ctx.st, before, dx, dy, r);
    if (op.theme !== undefined || op.items !== undefined) queueFurnish(op, ctx, r);
    return { id: r.id, ...(moved ? { moved_with_room: moved } : {}) };
  },

  furnish_room(op, ctx) {
    const r = roomFor(ctx.st, op.id ?? op.room, ctx.floor);
    queueFurnish(op, ctx, r);
    return { id: r.id };
  },

  inner_walls(op, ctx) {
    ctx.root._innerRuns = (ctx.root._innerRuns || 0) + 1;
    if (ctx.root._innerRuns > 8) fail('inner_walls at most 8 times per call.');
    const kind = choice(op, 'kind', ['wood', 'stone'], 'wood');
    const rooms = ctx.st.rooms.filter((r) => !r.open && r.k === 'rect');
    const made = [];
    const same = (w, e) => [[w.x1, w.y1, w.x2, w.y2], [w.x2, w.y2, w.x1, w.y1]].some(([a, b, c, d]) => Math.abs(a - e.x1) < 2 && Math.abs(b - e.y1) < 2 && Math.abs(c - e.x2) < 2 && Math.abs(d - e.y2) < 2);
    for (let i = 0; i < rooms.length; i++) {
      for (let j = i + 1; j < rooms.length; j++) {
        const e = sharedEdge(rooms[i], rooms[j]);
        if (!e || ctx.st.walls.some((w) => same(w, e))) continue;
        const w = { id: newIdFor({}, ctx.ids), ...e, kind };
        ctx.st.walls.push(w);
        made.push(w.id);
      }
    }
    if (!made.length) ctx.warn('no touching closed rectangular rooms without a wall between them.');
    return { ids: made };
  },

  add_wall(op, ctx) {
    const kind = choice(op, 'kind', WALL_KINDS, 'wood');
    const pts = op.points !== undefined ? points(op, 'points', 2, ctx.bounds) : [[num(op, 'x1') * CELL, num(op, 'y1') * CELL], [num(op, 'x2') * CELL, num(op, 'y2') * CELL]];
    pts.forEach(([x, y]) => inMap(ctx, x, y, 'Wall point'));
    const thick = op.thickness !== undefined ? Math.round(num(op, 'thickness', { min: 0, max: 8 }) * CELL) : 0;
    const mat = op.material !== undefined ? choice(op, 'material', ['stone', 'wood']) : undefined;
    const made = [];
    for (let i = 1; i < pts.length; i++) {
      const [x1, y1] = pts[i - 1];
      const [x2, y2] = pts[i];
      if (Math.hypot(x2 - x1, y2 - y1) < 5) continue;
      const w = { id: made.length || op.id === undefined ? newIdFor({}, ctx.ids) : newIdFor(op, ctx.ids), x1: Math.round(x1), y1: Math.round(y1), x2: Math.round(x2), y2: Math.round(y2), kind };
      if (thick) w.thick = thick;
      if (mat) w.mat = mat;
      ctx.st.walls.push(w);
      made.push(w.id);
    }
    if (!made.length) fail('the wall has no length.');
    return { ids: made };
  },

  add_opening(op, ctx) {
    const kind = choice(op, 'kind', OPENING_KINDS, 'door');
    const w = Math.round(num(op, 'width', { min: 0.2, max: 6, d: kind === 'gate' ? 2 : 1 }) * CELL);
    let x;
    let y;
    let a;
    if (op.room !== undefined) {
      const room = roomFor(ctx.st, op.room, ctx.floor);
      const side = sideOf(op);
      const len = sideLen(room, side);
      const u = op.at === undefined ? len / 2 : num(op, 'at', { min: 0, max: 80 }) * CELL;
      if (u < w / 2 - 1 || u > len - w / 2 + 1) fail(`"at" must keep the ${kind} on the ${SIDE_NAMES[side]} wall: between ${sq(w / 2)} and ${sq(len - w / 2)} squares from the ${side % 2 ? 'north' : 'west'} end (wall length ${sq(len)}).`);
      if (room.k === 'circle') {
        const [px, py, ang] = wallPt(room, side, u, 0);
        [x, y, a] = [px, py, ang + Math.PI / 2];
        a = Math.atan2(Math.sin(a), Math.cos(a));
      } else {
        [x, y] = wallPt(room, side, u, 0);
        a = side % 2 ? Math.PI / 2 : 0;
      }
    } else {
      x = num(op, 'x') * CELL;
      y = num(op, 'y') * CELL;
      if (op.angle !== undefined) a = (num(op, 'angle', { min: -360, max: 360 }) * Math.PI) / 180;
      else a = choice(op, 'orientation', ['horizontal', 'vertical']) === 'vertical' ? Math.PI / 2 : 0;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      inMap(ctx, x, y, 'Opening');
      if (!onWall(ctx.st, x, y)) fail(`there is no wall at (${sq(x)}, ${sq(y)}). Doors and windows must sit on the edge of a closed room or on a wall line (e.g. y = room.y for the north wall). Tip: use { "room": id, "side": "north", "at": … } instead.`);
    }
    const o = { id: newIdFor(op, ctx.ids), k: kind, x: Math.round(x), y: Math.round(y), a: Math.round(a * 1000) / 1000, w };
    if (flag(op, 'locked')) o.locked = true;
    if (ctx.st.openings.some((q) => Math.hypot(q.x - o.x, q.y - o.y) < Math.max(20, (q.w + o.w) / 2 - 10))) ctx.warn(`overlaps another door or window near (${sq(o.x)}, ${sq(o.y)}).`);
    ctx.st.openings.push(o);
    return { id: o.id, x: sq(o.x), y: sq(o.y) };
  },

  place(op, ctx) {
    const { cat } = ctx;
    const t = op.piece;
    if (typeof t !== 'string' || !cat.known(t)) fail(`unknown piece ${JSON.stringify(t)}.${typeof t === 'string' ? ` Similar: ${similar(cat, t).join(', ')}.` : ''} Use the catalog tool to find piece ids.`);
    const p = cat.pieces.get(t);
    const s = op.scale === undefined ? 1 : num(op, 'scale', { min: 0.1, max: 10 });
    let rot = op.rot === undefined ? 0 : num(op, 'rot', { min: -3600, max: 3600 });
    let x;
    let y;
    if (op.room !== undefined && (op.against !== undefined || op.at_center)) {
      const room = roomFor(ctx.st, op.room, ctx.floor);
      if (op.against !== undefined) {
        const side = sideOf(op, 'against');
        const len = sideLen(room, side);
        const u = op.at === undefined ? len / 2 : num(op, 'at', { min: 0, max: 80 }) * CELL;
        if (u < 0 || u > len) fail(`"at" must lie on the wall (0…${sq(len)} squares).`);
        const d = p.wallMount ? p.wallMount + 5 : 8 + (p.h * s) / 2 - 3;
        const [px, py, ang] = wallPt(room, side, u, d);
        [x, y] = [px, py];
        // Rücken zur Wand (im Bild ist oben hinten), zusätzliche Drehung aus rot
        const base = room.k === 'circle' ? (ang * 180) / Math.PI + 90 : [0, 90, 180, 270][side];
        rot = base + (op.rot === undefined ? 0 : rot);
      } else [x, y] = roomMid(room);
    } else {
      x = num(op, 'x') * CELL;
      y = num(op, 'y') * CELL;
    }
    inMap(ctx, x, y, 'Object centre');
    const o = { id: newIdFor(op, ctx.ids), t, x: Math.round(x), y: Math.round(y) };
    rot = ((Math.round(rot) % 360) + 360) % 360;
    if (rot) o.rot = rot;
    o.s = Math.round(s * 100) / 100;
    o.v = op.variant === undefined ? Math.floor(Math.random() * 1e6) : clampInt(num(op, 'variant', { min: 0, max: 1e9 }), 0, 1e9, 0);
    if (flag(op, 'flip')) o.flip = true;
    if (flag(op, 'open')) o.open = true;
    if (s !== 1 && !p.scalable && !p.pack && (s < 0.5 || s > 2)) ctx.warn(`scale ${s} is unusual for ${t} (normally 1).`);
    if (solid(cat, t)) {
      const me = footOf(cat, o);
      const hit = ctx.st.objects.find((q) => solid(cat, q.t) && obbHit(me, footOf(cat, q)));
      if (hit) ctx.warn(`${t} overlaps ${hit.t} (${hit.id}) at (${sq(hit.x)}, ${sq(hit.y)}).`);
    }
    ctx.st.objects.push(o);
    return { id: o.id, x: sq(o.x), y: sq(o.y), ...(o.rot ? { rot: o.rot } : {}), footprint: [round2((p.w * o.s) / CELL), round2((p.h * o.s) / CELL)] };
  },

  move(op, ctx) {
    const f = need(ctx.st, op.id, null, ctx.floor);
    const e = f.item;
    const hasAbs = op.x !== undefined || op.y !== undefined;
    const dx = op.dx !== undefined ? num(op, 'dx') * CELL : 0;
    const dy = op.dy !== undefined ? num(op, 'dy') * CELL : 0;
    if (f.type === 'object' || f.type === 'label' || f.type === 'opening') {
      const nx = op.x !== undefined ? num(op, 'x') * CELL : e.x + dx;
      const ny = op.y !== undefined ? num(op, 'y') * CELL : e.y + dy;
      inMap(ctx, nx, ny, 'New position');
      if (f.type === 'opening' && (hasAbs || dx || dy) && !onWall(ctx.st, nx, ny)) fail(`no wall at (${sq(nx)}, ${sq(ny)}) for the ${e.k}.`);
      e.x = Math.round(nx);
      e.y = Math.round(ny);
      if (f.type === 'object') {
        if (op.rot !== undefined) e.rot = ((Math.round(num(op, 'rot', { min: -3600, max: 3600 })) % 360) + 360) % 360;
        if (op.turn !== undefined) e.rot = ((Math.round((e.rot || 0) + num(op, 'turn', { min: -3600, max: 3600 })) % 360) + 360) % 360;
        if (!e.rot) delete e.rot;
        if (op.scale !== undefined) e.s = Math.round(num(op, 'scale', { min: 0.1, max: 10 }) * 100) / 100;
        if (op.variant !== undefined) e.v = clampInt(num(op, 'variant', { min: 0, max: 1e9 }), 0, 1e9, 0);
        setFlag(e, 'flip', flag(op, 'flip'));
        setFlag(e, 'open', flag(op, 'open'));
      }
      if (f.type === 'opening') {
        if (op.width !== undefined) e.w = Math.round(num(op, 'width', { min: 0.2, max: 6 }) * CELL);
        setFlag(e, 'locked', flag(op, 'locked'));
      }
      if (f.type === 'label' && op.text !== undefined) e.text = labelText(op);
      return { id: e.id, x: sq(e.x), y: sq(e.y) };
    }
    if (hasAbs) fail(`a ${f.type} is moved with dx/dy (squares), not x/y${f.type === 'room' ? ' – or use update_room' : ''}.`);
    if (f.type === 'wall') {
      Object.assign(e, { x1: Math.round(e.x1 + dx), y1: Math.round(e.y1 + dy), x2: Math.round(e.x2 + dx), y2: Math.round(e.y2 + dy) });
      inMap(ctx, e.x1, e.y1, 'Wall point');
      inMap(ctx, e.x2, e.y2, 'Wall point');
    } else if (f.type === 'room') {
      if (e.k === 'hull') fail('ship hulls cannot be moved here.');
      const before = { ...e };
      if (e.k === 'circle') Object.assign(e, { cx: Math.round(e.cx + dx), cy: Math.round(e.cy + dy) });
      else Object.assign(e, { x: Math.round(e.x + dx), y: Math.round(e.y + dy) });
      const [bx, by, bw, bh] = roomBox(e);
      inMap(ctx, bx, by, 'Room edge');
      inMap(ctx, bx + bw, by + bh, 'Room edge');
      if (op.move_contents !== false) shiftContents(ctx.st, before, dx, dy, e);
    } else if (f.type === 'fill') {
      const s = e.shape;
      if (s.k === 'rect') Object.assign(s, { x: s.x + dx, y: s.y + dy });
      else if (s.k === 'ellipse') Object.assign(s, { cx: s.cx + dx, cy: s.cy + dy });
      else s.pts = s.pts.map(([x, y]) => [x + dx, y + dy]);
      for (const o of ctx.st.objects) if (o.fill === e.id) Object.assign(o, { x: Math.round(o.x + dx), y: Math.round(o.y + dy) });
    } else if (f.type === 'field') e.pts = e.pts.map(([x, y]) => [x + dx, y + dy]);
    return { id: e.id };
  },

  remove(op, ctx) {
    const f = need(ctx.st, op.id, null, ctx.floor);
    f.list.splice(f.list.indexOf(f.item), 1);
    let extra = 0;
    // Mit dem Raum geht seine Einrichtung (wie im Kartenbauer), mit dem Füllbereich seine Bäume
    if (f.type === 'room' && op.keep_furniture !== true) {
      const n = ctx.st.objects.length;
      ctx.st.objects = ctx.st.objects.filter((o) => o.theme !== f.item.id);
      extra = n - ctx.st.objects.length;
    } else if (f.type === 'room') for (const o of ctx.st.objects) if (o.theme === f.item.id) delete o.theme;
    if (f.type === 'fill') {
      const n = ctx.st.objects.length;
      ctx.st.objects = ctx.st.objects.filter((o) => o.fill !== f.item.id);
      extra = n - ctx.st.objects.length;
    }
    return { removed: f.item.id, type: f.type, ...(extra ? { also_removed_objects: extra } : {}) };
  },

  add_terrain(op, ctx) {
    const kind = choice(op, 'kind', TERRAIN_KINDS);
    const def = TERRAIN[kind];
    const st = kind === 'cave' ? ctx.st : ctx.root;
    if (kind !== 'cave' && ctx.floor !== 0) fail(`${kind} exists only on the ground floor (floor 0).`);
    if (kind === 'cave' && ctx.floor > 0) fail('cave floor exists only on the ground floor (biome dungeon/cave) and in basements.');
    const width = num(op, 'width', { min: 0.05, max: 11, d: def.width });
    let r = Math.round((width * CELL) / 2);
    if (kind === 'cave') r = Math.max(46, Math.min(400, r));
    r = Math.max(1, Math.min(400, r));
    let pts = points(op, 'points', 1, ctx.bounds);
    // Länge vorab begrenzen: dichtes Nachrechnen eines riesigen Zickzacks kostete sonst viel Speicher
    let len = 0;
    for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    if (len / Math.max(6, Math.min(40, r / 3)) > RESULT_LIMITS.points) fail('the stroke is too long – split it into several strokes.');
    // dichte Punkte wie ein gemalter Strich (Verzierungen am Ufer und am Weg greifen auf einzelne Punkte zu)
    if (pts.length > 1) pts = resample(pts, Math.max(6, Math.min(40, r / 3)), false).map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
    if (pts.length > RESULT_LIMITS.points) fail('the stroke is too long – split it.');
    const s = { k: 'brush', r, pts };
    if (flag(op, 'erase')) s.sub = true;
    if (kind === 'ground' && !s.sub) s.g = choice(op, 'ground', GROUND_KINDS, 'forest');
    if (kind === 'high') s.lvl = clampInt(num(op, 'level', { min: 1, max: 3, d: 1 }), 1, 3, 1);
    st[def.key] ||= [];
    st[def.key].push(s);
    if (kind === 'cave' && ctx.floor === 0 && !['dungeon', 'cave'].includes(ctx.root.biome)) ctx.warn('cave floor on the ground floor only shows with biome dungeon or cave (set_map biome).');
    return { ref: `${kind}#${st[def.key].length - 1}` };
  },

  remove_terrain(op, ctx) {
    const m = /^([a-z]+)#(\d+)$/.exec(String(op.ref || ''));
    if (!m || !TERRAIN[m[1]]) fail('"ref" must look like "water#0" (kind#index from get_plan).');
    const st = m[1] === 'cave' ? ctx.st : ctx.root;
    const list = st[TERRAIN[m[1]].key] || [];
    const i = Number(m[2]);
    if (!list[i]) fail(`there is no ${op.ref} (only ${list.length} ${m[1]} strokes). Indexes shift after a removal.`);
    list.splice(i, 1);
    return { removed: op.ref };
  },

  add_fill(op, ctx) {
    if (ctx.floor !== 0) fail('fill areas exist only on the ground floor.');
    const kind = choice(op, 'kind', FILL_KINDS);
    const shape = choice(op, 'shape', ['rect', 'ellipse', 'polygon'], 'rect');
    let sh;
    if (shape === 'rect') {
      const [x, y, w, h] = [num(op, 'x') * CELL, num(op, 'y') * CELL, num(op, 'w', { min: 0.5, max: 80 }) * CELL, num(op, 'h', { min: 0.5, max: 80 }) * CELL];
      inMap(ctx, x, y, 'Fill corner', CELL);
      inMap(ctx, x + w, y + h, 'Fill corner', CELL);
      sh = { k: 'rect', x, y, w, h };
    } else if (shape === 'ellipse') {
      const [cx, cy, rx, ry] = [num(op, 'cx') * CELL, num(op, 'cy') * CELL, num(op, 'rx', { min: 0.3, max: 40 }) * CELL, num(op, 'ry', { min: 0.3, max: 40 }) * CELL];
      inMap(ctx, cx, cy, 'Fill centre');
      sh = { k: 'ellipse', cx, cy, rx, ry };
    } else sh = { k: 'poly', pts: points(op, 'points', 3, ctx.bounds) };
    const f = { id: newIdFor(op, ctx.ids), kind, density: num(op, 'density', { min: 0.2, max: 3, d: 1 }), seed: Math.floor(Math.random() * 1e9), shape: sh };
    if (kind === 'houses' && op.house_size !== undefined) f.size = num(op, 'house_size', { min: 0.5, max: 2 });
    ctx.root.fills.push(f);
    return { id: f.id, note: 'the map builder fills this area (trees, rocks, houses …) the next time the map is opened in the browser' };
  },

  add_field(op, ctx) {
    if (ctx.floor !== 0) fail('fields exist only on the ground floor.');
    const f = { id: newIdFor(op, ctx.ids), pts: points(op, 'points', 3, ctx.bounds), seed: Math.floor(Math.random() * 1e9) };
    if (op.crop !== undefined && op.crop !== 'mixed') f.crop = choice(op, 'crop', CROPS);
    if (op.border !== undefined) f.border = choice(op, 'border', FIELD_BORDERS);
    ctx.root.fields.push(f);
    return { id: f.id };
  },

  add_label(op, ctx) {
    const x = num(op, 'x') * CELL;
    const y = num(op, 'y') * CELL;
    inMap(ctx, x, y, 'Label');
    const l = { id: newIdFor(op, ctx.ids), x: Math.round(x), y: Math.round(y), text: labelText(op), size: choice(op, 'size', LABEL_SIZES, 'm'), kind: choice(op, 'kind', ['place', 'area'], 'place') };
    if (op.tone !== undefined && choice(op, 'tone', ['ink', 'light']) === 'ink') l.tone = 'ink';
    ctx.st.labels.push(l);
    return { id: l.id };
  },
};
export const OP_NAMES = Object.keys(OPS);

function labelText(op) {
  const t = plainText(op.text, 80);
  if (!t) fail('"text" is required (1–80 characters, plain text).');
  return t;
}

function roomProps(r, op) {
  if (op.surface !== undefined) r.floor = choice(op, 'surface', FLOORS);
  else if (!r.floor) r.floor = 'wood';
  for (const k of ['open', 'ruin', 'timber']) setFlag(r, k, flag(op, k));
  const rail = flag(op, 'rail');
  if (rail === true) r.wall = 'rail';
  else if (rail === false) delete r.wall;
  if (op.wall_thickness !== undefined) {
    const t = Math.round(num(op, 'wall_thickness', { min: 0, max: 8 }) * CELL);
    if (t) r.thick = t;
    else delete r.thick;
  }
  if (op.material !== undefined) r.mat = choice(op, 'material', ['stone', 'wood']);
}

function queueFurnish(op, ctx, room) {
  let theme;
  if (op.items !== undefined) {
    if (!Array.isArray(op.items) || !op.items.length) fail('"items" must be a list like [{ "piece": "bed", "count": 2, "at": "wall" }].');
    const list = op.items.map((it, i) => {
      if (!isObj(it) || typeof it.piece !== 'string') fail(`items[${i}] needs "piece".`);
      if (!ctx.cat.known(it.piece)) fail(`items[${i}]: unknown piece "${it.piece}". Similar: ${similar(ctx.cat, it.piece).join(', ')}.`);
      if (it.at !== undefined && !['wall', 'corner', 'center', 'floor'].includes(it.at)) fail(`items[${i}].at must be wall, corner, center or floor.`);
      return { t: it.piece, n: it.count ?? 1, at: it.at, seats: it.seats, seatCount: it.seat_count };
    });
    theme = themeFromPlan(list, (t) => ctx.cat.known(t) && !ctx.cat.pieces.get(t).scalable);
    if (!theme) fail('none of the items can be placed indoors.');
    room.themeDef = theme;
    room.themeName = plainText(op.name || 'MCP', 80);
  } else if (op.theme === '' || op.theme === null || op.theme === 'none') theme = '';
  else theme = choice(op, 'theme', THEME_KEYS);
  const seed = op.seed === undefined ? Math.floor(Math.random() * 1e9) : clampInt(num(op, 'seed', { min: 0, max: 1e9 }), 0, 1e9, 1);
  ctx.furnishLater.push([ctx.st, room, theme, seed, ctx.entry]);
}

/** Gemeinsame Kante zweier Rechteckräume (wie gen/building-core.js sharedEdge). */
function sharedEdge(a, b) {
  const near = (u, v) => Math.abs(u - v) < 1;
  const y0 = Math.max(a.y, b.y);
  const y1 = Math.min(a.y + a.h, b.y + b.h);
  const x0 = Math.max(a.x, b.x);
  const x1 = Math.min(a.x + a.w, b.x + b.w);
  if ((near(a.x + a.w, b.x) || near(b.x + b.w, a.x)) && y1 - y0 >= CELL / 2) {
    const x = near(a.x + a.w, b.x) ? b.x : a.x;
    return { x1: x, y1: y0, x2: x, y2: y1 };
  }
  if ((near(a.y + a.h, b.y) || near(b.y + b.h, a.y)) && x1 - x0 >= CELL / 2) {
    const y = near(a.y + a.h, b.y) ? b.y : a.y;
    return { x1: x0, y1: y, x2: x1, y2: y };
  }
  return null;
}

/** Inhalt eines verschobenen Raums mitnehmen: Gegenstände darin, Türen/Fenster auf seinem Rand, Beschriftungen. */
function shiftContents(st, before, dx, dy, room) {
  let n = 0;
  const inside = (x, y) => inRoom(before, x, y, -4);
  for (const o of st.objects) if (o.theme === room.id || inside(o.x, o.y)) (Object.assign(o, { x: Math.round(o.x + dx), y: Math.round(o.y + dy) }), n++);
  for (const o of [...st.openings, ...st.labels]) if (inside(o.x, o.y)) (Object.assign(o, { x: Math.round(o.x + dx), y: Math.round(o.y + dy) }), n++);
  return n;
}

// --- Generatoren -----------------------------------------------------------------------------------------------------------
// Die eingebauten Generatoren (public/js/gen) rechnen ohne DOM. Generatoren mit Namen auf der Karte bekommen die Sprache.
const LANG_GEN = { castle: '../public/js/gen/castle.js', tower: '../public/js/gen/tower.js', region: '../public/js/gen/region.js' };

/** Verzeichnis der Generatoren für das Sprachmodell (Kennung, Name, Eckdaten mit Werten). */
export async function generatorList() {
  const { GENERATORS } = await import('../public/js/gen/index.js');
  const L = (s) => en[s] || s;
  return Object.entries(GENERATORS).map(([kind, g]) => ({
    kind,
    name: L(g.label()),
    description: L(g.hint()),
    params: g.params.map((p) => ({
      key: p.key,
      label: L(p.label()),
      type: p.type,
      default: p.def,
      ...(p.options ? { options: p.options().map(([v, l]) => ({ value: v, label: L(l) })) } : {}),
      ...(p.type === 'range' ? { min: p.min, max: p.max } : {}),
    })),
  }));
}

/** Szene mit einem eingebauten Generator erzeugen (wie generateScene() im Kartenbauer). */
export async function runGenerator(kind, params, seed, cat, lang = 'en') {
  const { GENERATORS, genParams } = await import('../public/js/gen/index.js');
  const g = Object.hasOwn(GENERATORS, kind) ? GENERATORS[kind] : null;
  if (!g) fail(`Unknown generator "${kind}". Known: ${Object.keys(GENERATORS).join(', ')}.`);
  const p = genParams(kind, isObj(params) ? params : {});
  const mods = await import('../public/js/mb-assets.js');
  const o = { seed, uid, mod: mods.MODULES, size: cat.size, known: cat.known };
  let made;
  if (LANG_GEN[kind]) made = await (await import(LANG_GEN[kind])).generate(p, { ...o, lang });
  else made = await (await g.load()).generate(p, o);
  const scene = normalizeScene(made.scene);
  if (['day', 'evening', 'night'].includes(p.time)) scene.time = p.time;
  // Räume nach Thema einrichten (wie populate() im Kartenbauer); Füllbereiche füllt der Kartenbauer beim Öffnen
  let furnished = 0;
  for (const t of made.rooms || []) {
    const room = scene.rooms.find((r) => r.id === t.id);
    if (room && THEMES[t.theme]) furnished += furnishRoom(scene, room, t.theme, cat, Math.floor(Math.random() * 1e9));
  }
  if (scene.fills.some((f) => !scene.objects.some((x) => x.fill === f.id))) scene._populate = true;
  return { scene, params: p, furnished };
}
