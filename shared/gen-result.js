// Ergebnis eines Pack-Generators prüfen, bevor es in den Kartenbauer geht (Browser und Tests). Ein Pack-Generator ist
// fremder Code: was er liefert, wird hier Feld für Feld nach dem Szenenformat (docs/mapbuilder-generators.md,
// docs/asset-packs.md) neu aufgebaut. Nur bekannte Felder mit gültigen Werten bleiben; Zahlen müssen endlich sein und
// in Grenzen liegen; Listen sind in der Länge begrenzt; Kennungen werden ersetzt, wenn sie ungültig oder doppelt
// sind; Gegenstände, die der Katalog nicht kennt, fallen weg (mit Hinweis); Texte (Beschriftungen) werden von
// Steuer- und Markup-Zeichen befreit und gekürzt. Das Ergebnis ist eine gewöhnliche Szene wie newScene() (mb-geom.js).

export const RESULT_LIMITS = {
  jsonChars: 8_000_000, // Antwort des Workers als JSON-Text
  objects: 12000, // Gegenstände über alle Stockwerke
  objectsPerFloor: 6000,
  rooms: 400,
  walls: 1500,
  openings: 800,
  labels: 300,
  strokes: 600, // je Pinselliste (Wasser, Wege …)
  points: 4000, // Punkte je Pinselstrich, Feld oder Vieleck
  fields: 200,
  fills: 200,
  furnish: 200,
  uppers: 4,
  lowers: 3,
  coord: 100000, // |x|, |y| in Kartenpixeln
};

// Erlaubte Werte (wie mb-assets.js BIOMES, mb-render.js FLOORS/GROUND_KINDS/CROPS, mb-geom.js FILL_KINDS)
export const BIOMES = ['meadow', 'shire', 'desert', 'tundra', 'swamp', 'magic', 'town', 'dungeon', 'cave', 'sky', 'hold'];
export const FLOORS = ['wood', 'woodDark', 'woodLight', 'stone', 'cobble', 'earth'];
export const GROUND_KINDS = ['forest', 'gravel', 'ruin', 'mud', 'leaves', 'ash', 'snow', 'gloom'];
export const CROPS = ['grain', 'young', 'plowed', 'meadow', 'fallow', 'beds', 'vineyard'];
export const FIELD_BORDERS = ['none', 'hedge', 'stone', 'fence'];
export const FILL_KINDS = ['trees', 'bushes', 'rocks', 'mixed', 'ruins', 'deadwood', 'graves', 'swamp', 'houses'];
export const WALL_KINDS = ['wood', 'stone', 'rampart', 'palisade', 'rail'];
export const OPENING_KINDS = ['door', 'window', 'secret', 'gate', 'gap'];
export const LABEL_SIZES = ['s', 'm', 'l', 'xl'];
export const TIMES = ['day', 'evening', 'night'];
const STROKE_LISTS = ['water', 'paths', 'roads', 'dirt', 'grounds', 'high'];

/** Meldungen (deutsch; englisch in public/i18n/en.js). */
export const RESULT_MSG = {
  notScene: 'Der Generator hat keine Szene geliefert (erwartet: { scene: { cols, rows, … } }).',
  tooBig: 'Das Ergebnis des Generators ist zu groß.',
  badJson: 'Das Ergebnis des Generators ist kein gültiges JSON.',
  empty: 'Der Generator hat eine leere Karte geliefert.',
  unknownPieces: '{n} unbekannte Teile ausgelassen ({list}).',
  cut: 'Zu viele Elemente – {n} ausgelassen.',
};

const fmt = (s, vars = {}) => s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/;
const T_RE = /^(?:[A-Za-z][A-Za-z0-9_]{0,39}|pack:[a-z0-9-]{1,40}\/[A-Za-z0-9_-]{1,40})$/;

/** Text aus fremder Quelle: nur Text, ohne Steuerzeichen und spitze Klammern, gekürzt. */
export function plainText(v, max = 80) {
  if (typeof v !== 'string' && typeof v !== 'number') return '';
  return String(v)
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩<>]/g, '')
    .trim()
    .slice(0, max);
}

/**
 * Ergebnis prüfen. raw: JSON-Text oder Objekt { scene, rooms? }. opts.known(t): gibt es das Teil im Katalog;
 * opts.uid(): neue Kennung. Liefert { ok: true, scene, rooms, warnings } oder { ok: false, error }.
 */
export function checkGenResult(raw, { known = () => true, uid } = {}) {
  let n = 0;
  const newId = uid || (() => `g${(++n).toString(36)}`);
  if (typeof raw === 'string') {
    if (raw.length > RESULT_LIMITS.jsonChars) return { ok: false, error: RESULT_MSG.tooBig };
    try {
      raw = JSON.parse(raw);
    } catch {
      return { ok: false, error: RESULT_MSG.badJson };
    }
  }
  const src = isObj(raw) && isObj(raw.scene) ? raw.scene : null;
  if (!src || !fin(src.cols) || !fin(src.rows) || src.cols <= 0 || src.rows <= 0) return { ok: false, error: RESULT_MSG.notScene };

  const unknown = new Map(); // Kennung → Anzahl
  let cut = 0;
  let objTotal = 0;
  const ids = new Set();
  // Kennung: gültig und eindeutig, sonst neu; map merkt alte → neue Kennung (für Verweise)
  const idOf = (v, map) => {
    let id = typeof v === 'string' && ID_RE.test(v) && !ids.has(v) ? v : null;
    if (!id) do id = String(newId()); while (ids.has(id));
    ids.add(id);
    if (map && typeof v === 'string') map.set(v, id);
    return id;
  };
  const coord = (v) => fin(v) && Math.abs(v) <= RESULT_LIMITS.coord;
  const pt = (p) => (Array.isArray(p) && p.length >= 2 && coord(p[0]) && coord(p[1]) ? [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10] : null);
  const pts = (list, min = 1) => {
    if (!Array.isArray(list)) return null;
    const out = [];
    for (const p of list.slice(0, RESULT_LIMITS.points)) {
      const q = pt(p);
      if (q) out.push(q);
    }
    cut += Math.max(0, list.length - RESULT_LIMITS.points);
    return out.length >= min ? out : null;
  };
  const list = (v, max) => {
    if (!Array.isArray(v)) return [];
    cut += Math.max(0, v.length - max);
    return v.slice(0, max).filter(isObj);
  };
  const bool = (o, src2, k) => {
    if (src2[k] === true) o[k] = true;
  };
  const range = (v, lo, hi) => (fin(v) ? clamp(v, lo, hi) : undefined);
  const enumOf = (v, vals) => (typeof v === 'string' && vals.includes(v) ? v : undefined);
  const put = (o, k, v) => {
    if (v !== undefined) o[k] = v;
  };

  const scene = { v: 1 };
  scene.cols = clamp(Math.round(src.cols), 6, 80);
  scene.rows = clamp(Math.round(src.rows), 6, 80);
  if (scene.cols * scene.rows > 3600) scene.rows = Math.floor(3600 / scene.cols);
  scene.biome = enumOf(src.biome, BIOMES) || 'meadow';
  if (src.scale === 'overview') scene.scale = 'overview';
  scene.seed = fin(src.seed) ? Math.abs(Math.round(src.seed)) % 1e9 : 1;
  put(scene, 'time', enumOf(src.time, TIMES));
  if (src.still === true) scene.still = true;

  // Gelände (nur Erdgeschoss; cave auch in Untergeschossen)
  const stroke = (s, kind) => {
    const q = { k: 'brush', r: range(s.r, 1, 400) ?? 40, pts: pts(s.pts) };
    if (!q.pts) return null;
    bool(q, s, 'sub');
    if (kind === 'grounds') {
      const g = enumOf(s.g, GROUND_KINDS);
      if (!g) return null;
      q.g = g;
    }
    if (kind === 'high') q.lvl = fin(s.lvl) ? clamp(Math.round(s.lvl), 1, 3) : 1;
    return q;
  };
  const strokes = (v, kind) => list(v, RESULT_LIMITS.strokes).map((s) => stroke(s, kind)).filter(Boolean);
  for (const k of STROKE_LISTS) scene[k] = strokes(src[k], k);
  scene.fields = list(src.fields, RESULT_LIMITS.fields)
    .map((f) => {
      const q = { id: idOf(f.id), pts: pts(f.pts, 3) };
      if (!q.pts) return null;
      put(q, 'crop', enumOf(f.crop, CROPS));
      put(q, 'border', enumOf(f.border, FIELD_BORDERS));
      put(q, 'dir', range(f.dir, -360, 360));
      bool(q, f, 'strip');
      q.seed = fin(f.seed) ? Math.abs(Math.round(f.seed)) % 1e9 : 1;
      return q;
    })
    .filter(Boolean);
  const fillIds = new Map();
  scene.fills = list(src.fills, RESULT_LIMITS.fills)
    .map((f) => {
      const kind = enumOf(f.kind, FILL_KINDS);
      const s = f.shape;
      if (!kind || !isObj(s)) return null;
      let shape = null;
      if (s.k === 'rect' && [s.x, s.y].every(coord) && fin(s.w) && fin(s.h) && s.w > 0 && s.h > 0) shape = { k: 'rect', x: s.x, y: s.y, w: Math.min(s.w, 6000), h: Math.min(s.h, 6000) };
      else if (s.k === 'ellipse' && [s.cx, s.cy].every(coord) && fin(s.rx) && fin(s.ry) && s.rx > 0 && s.ry > 0) shape = { k: 'ellipse', cx: s.cx, cy: s.cy, rx: Math.min(s.rx, 3000), ry: Math.min(s.ry, 3000) };
      else if (s.k === 'poly') {
        const p = pts(s.pts, 3);
        if (p) shape = { k: 'poly', pts: p };
      }
      if (!shape) return null;
      const q = { id: idOf(f.id, fillIds), kind, density: range(f.density, 0.2, 3) ?? 1, seed: fin(f.seed) ? Math.abs(Math.round(f.seed)) % 1e9 : 1, shape };
      if (kind === 'houses') put(q, 'size', range(f.size, 0.5, 2));
      return q;
    })
    .filter(Boolean);

  // Stockwerke: Räume, Wände, Öffnungen, Gegenstände, Beschriftungen
  const storey = (st, isGround, isLower) => {
    const roomIds = new Map();
    const out = {};
    out.rooms = list(st.rooms, RESULT_LIMITS.rooms)
      .map((r) => {
        let q;
        if (r.k === 'circle' && [r.cx, r.cy].every(coord) && fin(r.r) && r.r >= 10) q = { k: 'circle', cx: Math.round(r.cx), cy: Math.round(r.cy), r: Math.min(Math.round(r.r), 2800) };
        else if ((r.k === 'rect' || r.k === undefined) && [r.x, r.y].every(coord) && fin(r.w) && fin(r.h) && r.w >= 10 && r.h >= 10) q = { k: 'rect', x: Math.round(r.x), y: Math.round(r.y), w: Math.min(Math.round(r.w), 5600), h: Math.min(Math.round(r.h), 5600) };
        else return null;
        q.id = idOf(r.id, roomIds);
        put(q, 'floor', enumOf(r.floor, FLOORS));
        for (const k of ['open', 'ruin', 'timber', 'cren']) bool(q, r, k);
        put(q, 'thick', range(r.thick, 0, 560));
        if (r.wall === 'rail') q.wall = 'rail';
        put(q, 'mat', enumOf(r.mat, ['stone', 'wood']));
        return q;
      })
      .filter(Boolean);
    out.walls = list(st.walls, RESULT_LIMITS.walls)
      .map((w) => {
        if (![w.x1, w.y1, w.x2, w.y2].every(coord)) return null;
        const q = { id: idOf(w.id), x1: Math.round(w.x1), y1: Math.round(w.y1), x2: Math.round(w.x2), y2: Math.round(w.y2), kind: enumOf(w.kind, WALL_KINDS) || 'wood' };
        put(q, 'bend', range(w.bend, -5000, 5000));
        put(q, 'thick', range(w.thick, 0, 560));
        put(q, 'mat', enumOf(w.mat, ['stone', 'wood']));
        if (w.cren === 1 || w.cren === -1) q.cren = w.cren;
        return q;
      })
      .filter(Boolean);
    out.openings = list(st.openings, RESULT_LIMITS.openings)
      .map((o) => {
        const k = enumOf(o.k, OPENING_KINDS);
        if (!k || !coord(o.x) || !coord(o.y)) return null;
        const q = { id: idOf(o.id), k, x: Math.round(o.x), y: Math.round(o.y), a: fin(o.a) ? clamp(o.a, -Math.PI, Math.PI) : 0, w: range(o.w, 10, 420) ?? (k === 'gate' ? 140 : 70) };
        bool(q, o, 'locked');
        return q;
      })
      .filter(Boolean);
    const room = new Set(out.rooms.map((r) => r.id));
    out.objects = [];
    const objs = list(st.objects, RESULT_LIMITS.objectsPerFloor);
    for (const o of objs) {
      if (objTotal >= RESULT_LIMITS.objects) {
        cut++;
        continue;
      }
      // Namen wie „constructor“ oder „toString“ sind nie Teile (Object.prototype)
      if (typeof o.t !== 'string' || !T_RE.test(o.t) || o.t in Object.prototype || !known(o.t)) {
        const key = plainText(o.t, 40) || '?';
        unknown.set(key, (unknown.get(key) || 0) + 1);
        continue;
      }
      if (!coord(o.x) || !coord(o.y)) continue;
      const q = { id: idOf(o.id), t: o.t, x: Math.round(o.x), y: Math.round(o.y) };
      const rot = fin(o.rot) ? ((Math.round(o.rot) % 360) + 360) % 360 : 0;
      if (rot) q.rot = rot;
      q.s = fin(o.s) ? Math.round(clamp(o.s, 0.1, 10) * 100) / 100 : 1;
      q.v = fin(o.v) ? Math.abs(Math.round(o.v)) % 1e9 : 0;
      for (const k of ['flip', 'open']) bool(q, o, k);
      // Verweise: Füllbereich (nur Erdgeschoss) und Raum-Thema (Raum dieses Stockwerks)
      if (isGround && typeof o.fill === 'string' && fillIds.has(o.fill)) q.fill = fillIds.get(o.fill);
      if (typeof o.theme === 'string' && roomIds.has(o.theme) && room.has(roomIds.get(o.theme))) q.theme = roomIds.get(o.theme);
      out.objects.push(q);
      objTotal++;
    }
    out.labels = list(st.labels, RESULT_LIMITS.labels)
      .map((l) => {
        const text = plainText(l.text, 80);
        if (!text || !coord(l.x) || !coord(l.y)) return null;
        const q = { id: idOf(l.id), x: Math.round(l.x), y: Math.round(l.y), text, size: enumOf(l.size, LABEL_SIZES) || 'm', kind: l.kind === 'area' ? 'area' : 'place' };
        if (l.tone === 'ink') q.tone = 'ink';
        return q;
      })
      .filter(Boolean);
    if (isLower) out.cave = strokes(st.cave, 'cave').map((s) => ({ ...s, r: clamp(s.r, 46, 400) }));
    return { out, roomIds };
  };

  const ground = storey(src, true, false);
  Object.assign(scene, ground.out);
  // Höhlenboden im Erdgeschoss (Biome dungeon/cave)
  scene.cave = strokes(src.cave, 'cave').map((s) => ({ ...s, r: clamp(s.r, 46, 400) }));
  const uppers = list(src.uppers, RESULT_LIMITS.uppers).map((u) => storey(u, false, false).out);
  const lowers = list(src.lowers, RESULT_LIMITS.lowers).map((u) => storey(u, false, true).out);
  const hasAny = (st) => ['rooms', 'walls', 'openings', 'objects', 'labels', 'cave'].some((k) => st[k]?.length);
  while (uppers.length && !hasAny(uppers[uppers.length - 1])) uppers.pop();
  while (lowers.length && !hasAny(lowers[lowers.length - 1])) lowers.pop();
  if (uppers.length) scene.uppers = uppers;
  if (lowers.length) scene.lowers = lowers;

  // Räume, die der Kartenbauer nach einem Thema einrichten soll (nur Erdgeschoss)
  const rooms = list(raw.rooms, RESULT_LIMITS.furnish)
    .map((r) => (typeof r.id === 'string' && ground.roomIds.has(r.id) && typeof r.theme === 'string' && /^[a-z][a-zA-Z0-9_]{0,29}$/.test(r.theme) && !(r.theme in Object.prototype) ? { id: ground.roomIds.get(r.id), theme: r.theme } : null))
    .filter(Boolean);

  const content = hasAny(scene) || scene.fills.length || scene.fields.length || STROKE_LISTS.some((k) => scene[k].length) || scene.uppers || scene.lowers;
  if (!content) return { ok: false, error: RESULT_MSG.empty };
  const warnings = [];
  if (unknown.size) {
    const total = [...unknown.values()].reduce((a, b) => a + b, 0);
    warnings.push(fmt(RESULT_MSG.unknownPieces, { n: total, list: [...unknown.keys()].slice(0, 5).join(', ') }));
  }
  if (cut) warnings.push(fmt(RESULT_MSG.cut, { n: cut }));
  return { ok: true, scene, rooms, warnings };
}
