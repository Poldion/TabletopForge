// Asset-Packs für den Kartenbauer: Schema von pack.json, Prüfung und Normalform (Server und Browser).
// Ein Pack ist eine ZIP-Datei mit pack.json und Bildern (SVG, PNG, WebP). Bild-Packs sind nur Daten; ein Pack darf
// zusätzlich Kartengeneratoren (generators, JavaScript) enthalten – die installieren nur Admins, und sie laufen
// abgeschottet in einem Web Worker (public/js/pack-gen.js, public/js/pack-worker.js). Die Prüfung sammelt
// alle Fehler mit genauer Stelle („Teil castingBed: …“); die Meldungen sind deutsch und werden wie alle Server-Meldungen
// über public/i18n/en.js übersetzt. Die Normalform (normalizePack) ist selbst wieder gültiges pack.json.

export const PACK_FORMAT = 1;
/** Kategorien des eingebauten Katalogs (CATEGORIES in public/js/mb-assets.js – ein Test hält beides gleich). */
export const BUILTIN_CATEGORIES = ['furniture', 'goods', 'dungeon', 'building', 'fortress', 'outdoor', 'nature', 'ship', 'region'];
/** Pixel je Feld im Kartenbauer. */
export const CELL_PX = 70;
export const LAYERS = ['rug', 'normal', 'roof'];
export const EFFECTS = ['sway', 'glow', 'pulse', 'spin', 'bob', 'smoke'];
/** Pack der Einzelteile, die man im Kartenbauer hochlädt („Eigene Teile“). */
export const OWN_PACK = 'eigene';
export const LIMITS = { pieces: 500, images: 16, categories: 40, tags: 20, generators: 20, params: 12, options: 30, uses: 300 };
/** Version der Schnittstelle für Pack-Generatoren (api im Worker, docs/asset-packs.md). */
export const GEN_API_VERSION = 1;
export const PARAM_TYPES = ['select', 'number', 'bool', 'text'];

const ID_RE = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
const PIECE_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/;
// Bildpfad im Archiv: bis zu drei Ordner, nur Buchstaben, Ziffern, _ . - (kein führender Punkt)
const FILE_RE = /^(?:[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}\/){0,3}[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}\.(?:svg|png|webp)$/i;
// Skript eines Generators: wie Bildpfade, aber .js
const SCRIPT_RE = /^(?:[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}\/){0,3}[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}\.js$/;
// Kennung einer Eckdate (kein führender Unterstrich – __proto__ & Co. bleiben draußen)
const PARAM_RE = /^[A-Za-z][A-Za-z0-9_]{0,29}$/;
const VALUE_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/;
// Katalog-Kennung in „uses“: eingebautes Teil oder pack:<Pack>/<Teil>
const USE_RE = /^(?:[A-Za-z][A-Za-z0-9_]{0,39}|pack:[a-z0-9-]{1,40}\/[A-Za-z0-9_-]{1,40})$/;
const SEMVER = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})(?:-([0-9A-Za-z.-]{1,30}))?$/;
const COLOR = /^#[0-9a-fA-F]{6}$/;

const PACK_KEYS = ['packFormat', 'id', 'name', 'version', 'author', 'description', 'license', 'categories', 'pieces', 'generators'];
const PIECE_KEYS = ['id', 'name', 'category', 'tags', 'size', 'sizePx', 'scalable', 'images', 'variants', 'layer', 'height', 'blocksSight', 'wallMount', 'noFlip', 'light', 'animation'];
const VARIANT_KEYS = ['image', 'name', 'light'];
const LIGHT_KEYS = ['bright', 'dim', 'color', 'flicker', 'at'];
const ANIM_KEYS = ['effect', 'speed', 'at', 'color', 'image'];
const GEN_KEYS = ['id', 'name', 'description', 'script', 'apiVersion', 'params', 'uses'];
const PARAM_KEYS = ['id', 'type', 'label', 'options', 'min', 'max', 'step', 'default'];

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const fmt = (s, vars = {}) => s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

/** Ist das eine gültige Pack-Kennung? */
export const isPackId = (id) => typeof id === 'string' && ID_RE.test(id);
/** Gültiger Bildpfad im Pack (relativ, ohne „..“). */
export const isPackFile = (f) => typeof f === 'string' && FILE_RE.test(f) && !f.split('/').some((p) => p === '.' || p === '..');
/** Gültiger Skriptpfad eines Generators (relativ, .js, ohne „..“). */
export const isPackScript = (f) => typeof f === 'string' && SCRIPT_RE.test(f) && !f.split('/').some((p) => p === '.' || p === '..');
/** Dateiendung in Kleinbuchstaben. */
export const extOf = (f) => String(f).split('.').pop().toLowerCase();

/** Versionen vergleichen (SemVer ohne Build-Angabe): <0, 0, >0. */
export function compareVersions(a, b) {
  const pa = SEMVER.exec(a);
  const pb = SEMVER.exec(b);
  if (!pa || !pb) return 0;
  for (let i = 1; i <= 3; i++) if (Number(pa[i]) !== Number(pb[i])) return Number(pa[i]) - Number(pb[i]);
  // 1.0.0-beta < 1.0.0
  if (pa[4] && !pb[4]) return -1;
  if (!pa[4] && pb[4]) return 1;
  return String(pa[4] || '').localeCompare(String(pb[4] || ''));
}
export const isVersion = (v) => typeof v === 'string' && SEMVER.test(v);
/** Nächste Patch-Version (für „Eigene Teile“). */
export const bumpPatch = (v) => {
  const m = SEMVER.exec(v);
  return m ? `${m[1]}.${m[2]}.${Number(m[3]) + 1}` : '1.0.0';
};

/**
 * Meldungen der Prüfung (deutsch, Platzhalter in geschweiften Klammern). Die englische Fassung steht in
 * public/i18n/en.js; ein Test prüft, dass es zu jeder eine gibt.
 */
export const MSG = {
  notObject: 'pack.json muss ein Objekt sein.',
  unknownField: 'pack.json: unbekanntes Feld „{field}“.',
  format: 'pack.json: unbekanntes Packformat {format} – bitte Tabletop Forge aktualisieren.',
  id: 'pack.json: Kennung (id) fehlt oder ist ungültig – erlaubt sind Kleinbuchstaben, Ziffern und Bindestriche, höchstens 40 Zeichen.',
  reserved: 'pack.json: Die Kennung „{id}“ ist reserviert.',
  name: 'pack.json: Name (name) fehlt – Text oder Objekt mit de und en.',
  version: 'pack.json: Version (version) fehlt oder ist keine Versionsnummer wie 1.0.0.',
  author: 'pack.json: Autor (author) fehlt.',
  tooLong: 'pack.json: {field} ist zu lang (höchstens {max} Zeichen).',
  generators: 'Dieses Pack enthält Kartengeneratoren (Programmcode) – nur Admins dürfen es installieren.',
  noPieces: 'pack.json: Teile (pieces) fehlen – mindestens ein Teil oder ein Generator.',
  genList: 'pack.json: generators muss eine Liste sein (höchstens {max}).',
  genObj: 'Generator {gen}: muss ein Objekt sein.',
  genId: 'Generator {gen}: Kennung (id) fehlt oder ist ungültig – Buchstaben, Ziffern, _ und -, höchstens 40 Zeichen.',
  genDup: 'Generator {gen}: Kennung doppelt.',
  genField: 'Generator {gen}: unbekanntes Feld „{field}“.',
  genName: 'Generator {gen}: Name fehlt oder ist zu lang (höchstens 60 Zeichen).',
  genDesc: 'Generator {gen}: description ist zu lang (höchstens 300 Zeichen).',
  genScript: 'Generator {gen}: script fehlt oder ist ungültig – ein .js-Pfad im Pack ohne Sonderzeichen.',
  genApi: 'Generator {gen}: apiVersion {version} wird nicht unterstützt (diese Version kennt {supported}) – bitte Tabletop Forge aktualisieren.',
  genUses: 'Generator {gen}: uses muss eine Liste von Teile-Kennungen sein (höchstens {max}).',
  genParams: 'Generator {gen}: params muss eine Liste sein (höchstens {max}).',
  paramObj: 'Generator {gen}, Eckdate {n}: muss ein Objekt sein.',
  paramId: 'Generator {gen}, Eckdate {n}: Kennung (id) fehlt oder ist ungültig – Buchstabe zuerst, dann Buchstaben, Ziffern und _, höchstens 30 Zeichen.',
  paramDup: 'Generator {gen}: Eckdate {param} doppelt.',
  paramField: 'Generator {gen}, Eckdate {param}: unbekanntes Feld „{field}“.',
  paramType: 'Generator {gen}, Eckdate {param}: type muss select, number, bool oder text sein.',
  paramLabel: 'Generator {gen}, Eckdate {param}: label fehlt oder ist zu lang (höchstens 60 Zeichen).',
  paramOptions: 'Generator {gen}, Eckdate {param}: options muss eine Liste von 1 bis {max} Einträgen { value, label } sein.',
  paramOption: 'Generator {gen}, Eckdate {param}: Auswahl {n} ist ungültig – value (Kennung oder Zahl) und label.',
  paramRange: 'Generator {gen}, Eckdate {param}: min, max und step müssen Zahlen sein (min < max, step > 0).',
  paramDefault: 'Generator {gen}, Eckdate {param}: default passt nicht zum Typ bzw. zur Auswahl.',
  genScriptMissing: 'Generator {gen}: Skript {file} fehlt.',
  genScriptBig: 'Skript {file} ist zu groß (höchstens {kb} KB).',
  genScriptText: 'Skript {file} ist keine Textdatei (UTF-8).',
  tooManyPieces: 'pack.json: zu viele Teile (höchstens {max}).',
  categories: 'pack.json: categories muss eine Liste sein (höchstens {max}).',
  catId: 'Kategorie {n}: Kennung (id) fehlt oder ist ungültig.',
  catDup: 'Kategorie {id}: gibt es schon im Katalog oder doppelt.',
  catName: 'Kategorie {id}: Name fehlt.',
  catField: 'Kategorie {id}: unbekanntes Feld „{field}“.',
  pieceObj: 'Teil {piece}: muss ein Objekt sein.',
  pieceId: 'Teil {piece}: Kennung (id) fehlt oder ist ungültig – Buchstaben, Ziffern, _ und -, höchstens 40 Zeichen.',
  pieceDup: 'Teil {piece}: Kennung doppelt.',
  pieceField: 'Teil {piece}: unbekanntes Feld „{field}“.',
  pieceName: 'Teil {piece}: Name fehlt.',
  pieceNameLong: 'Teil {piece}: Name ist zu lang (höchstens {max} Zeichen).',
  category: 'Teil {piece}: unbekannte Kategorie „{category}“.',
  tags: 'Teil {piece}: tags muss eine Liste kurzer Wörter sein (höchstens 20).',
  noSize: 'Teil {piece}: Größe fehlt – size (Felder) oder sizePx (Pixel) als [Breite, Höhe].',
  bothSize: 'Teil {piece}: entweder size oder sizePx angeben, nicht beides.',
  size: 'Teil {piece}: size muss [Breite, Höhe] in Feldern sein (0,1 bis 40).',
  sizePx: 'Teil {piece}: sizePx muss [Breite, Höhe] in Pixeln sein (4 bis 2800).',
  noImages: 'Teil {piece}: Bilder fehlen – images oder variants.',
  bothImages: 'Teil {piece}: entweder images oder variants angeben, nicht beides.',
  tooManyImages: 'Teil {piece}: höchstens {max} Bilder.',
  file: 'Teil {piece}: Bildname „{file}“ ist ungültig – erlaubt sind .svg, .png und .webp ohne Sonderzeichen.',
  variant: 'Teil {piece}: Ausführung {n} ist ungültig.',
  variantField: 'Teil {piece}: Ausführung {n}: unbekanntes Feld „{field}“.',
  layer: 'Teil {piece}: Ebene (layer) muss rug, normal oder roof sein.',
  height: 'Teil {piece}: height muss eine Zahl von 0 bis 120 sein.',
  bool: 'Teil {piece}: {field} muss true oder false sein.',
  wallMount: 'Teil {piece}: wallMount muss true, false oder eine Zahl von 0 bis 140 sein.',
  lightObj: 'Teil {piece}: Licht muss ein Objekt sein.',
  lightField: 'Teil {piece}: Licht: unbekanntes Feld „{field}“.',
  lightRange: 'Teil {piece}: Licht: bright und dim müssen Zahlen von 0 bis 200 sein (Fuß).',
  lightColor: 'Teil {piece}: Licht: color muss eine Farbe wie #ffaa33 sein.',
  lightAt: 'Teil {piece}: Licht: at muss [x, y] in Pixeln sein.',
  animObj: 'Teil {piece}: animation muss ein Objekt sein.',
  animField: 'Teil {piece}: Animation: unbekanntes Feld „{field}“.',
  animEither: 'Teil {piece}: Animation: entweder effect oder image angeben.',
  animEffect: 'Teil {piece}: Animation: unbekannter Effekt „{effect}“ – sway, glow, pulse, spin, bob oder smoke.',
  animSpeed: 'Teil {piece}: Animation: speed muss eine Zahl von 0,25 bis 4 sein.',
  animAt: 'Teil {piece}: Animation: at muss [x, y] in Pixeln sein.',
  animColor: 'Teil {piece}: Animation: color muss eine Farbe wie #ffaa33 sein.',
  animImage: 'Teil {piece}: Animation: Bild „{file}“ muss .webp oder .png sein.',
  // Prüfung der Dateien (server/packs.js)
  missing: 'Teil {piece}: Bild {file} fehlt.',
  tooBig: 'Bild {file} ist zu groß (höchstens {mb} MB).',
  badImage: 'Bild {file} ist kein gültiges {kind}-Bild.',
  tooManyPx: 'Bild {file} ist zu groß ({w}×{h} Pixel, höchstens {max} je Seite).',
  cleaned: 'Bild {file}: {n} unerlaubte Bestandteile entfernt (Skripte, Ereignisse oder externe Verweise).',
  moreErrors: '… und {n} weitere Fehler.',
  // Rechte und Gesamtgrenzen (server/packs.js)
  adminPack: 'Dieses Pack hat ein Admin installiert (oder es enthält Programmcode) – nur Admins dürfen es aktualisieren, ein- und ausschalten oder entfernen.',
  tooManyPacks: 'Es sind schon {max} Packs installiert – bitte erst ein Pack entfernen.',
  storageFull: 'Kein Platz mehr für Packs: alle Packs zusammen dürfen höchstens {mb} MB belegen – bitte erst ein Pack entfernen.',
  svgComplex: 'Bild {file} ist zu aufwendig (mehr als {max} Elemente).',
  svgUse: 'Bild {file}: {n} <use>-Verweise entfernt (verschachtelt oder mehr als {max}) – die Darstellung wäre zu aufwendig.',
};

/** Text in beiden Sprachen: Zeichenkette oder { de, en } (mindestens eins). Liefert { de, en } oder null. */
function localText(v, max) {
  if (typeof v === 'string') v = { de: v, en: v };
  if (!isObj(v)) return null;
  const de = typeof v.de === 'string' ? v.de.trim() : '';
  const en = typeof v.en === 'string' ? v.en.trim() : '';
  if (!de && !en) return null;
  const out = { de: de || en, en: en || de };
  if (out.de.length > max || out.en.length > max) return { tooLong: true };
  return out;
}

const pair = (v, lo, hi) => Array.isArray(v) && v.length === 2 && num(v[0], lo, hi) && num(v[1], lo, hi);

/**
 * pack.json prüfen. opts.reserved: Kennungen, die ein hochgeladenes Pack nicht tragen darf; opts.allowGenerators
 * (Phase 2): „generators“ nicht ablehnen. Liefert { ok, errors: [Meldung], pack (Normalform, nur bei ok), files:
 * [{ piece, file, anim }] (alle Bilder, die das Pack braucht) }.
 */
export function validatePack(raw, { reserved = [], allowGenerators = false } = {}) {
  const errors = [];
  const err = (key, vars) => errors.push(fmt(MSG[key], vars));
  const files = [];
  if (!isObj(raw)) return { ok: false, errors: [MSG.notObject], files };
  for (const k of Object.keys(raw)) if (!PACK_KEYS.includes(k)) err('unknownField', { field: k.slice(0, 40) });
  const pack = { packFormat: PACK_FORMAT };
  if (raw.packFormat !== undefined && raw.packFormat !== PACK_FORMAT) err('format', { format: String(raw.packFormat).slice(0, 20) });
  if (!isPackId(raw.id)) err('id');
  else if (reserved.includes(raw.id)) err('reserved', { id: raw.id });
  else pack.id = raw.id;
  const name = localText(raw.name, 80);
  if (!name) err('name');
  else if (name.tooLong) err('tooLong', { field: 'name', max: 80 });
  else pack.name = name;
  if (!isVersion(raw.version)) err('version');
  else pack.version = raw.version;
  if (typeof raw.author !== 'string' || !raw.author.trim()) err('author');
  else if (raw.author.trim().length > 80) err('tooLong', { field: 'author', max: 80 });
  else pack.author = raw.author.trim();
  if (raw.description !== undefined) {
    const d = localText(raw.description, 500);
    if (d?.tooLong) err('tooLong', { field: 'description', max: 500 });
    else if (d) pack.description = d;
  }
  if (raw.license !== undefined) {
    if (typeof raw.license !== 'string' || raw.license.length > 80) err('tooLong', { field: 'license', max: 80 });
    else if (raw.license.trim()) pack.license = raw.license.trim();
  }
  if (raw.generators !== undefined && !allowGenerators) err('generators');
  const scripts = [];
  const gens = raw.generators !== undefined && allowGenerators ? generators(raw.generators, err, scripts) : null;
  if (gens?.length) pack.generators = gens;

  // eigene Kategorien
  const ownCats = new Set();
  pack.categories = [];
  if (raw.categories !== undefined) {
    if (!Array.isArray(raw.categories) || raw.categories.length > LIMITS.categories) err('categories', { max: LIMITS.categories });
    else {
      raw.categories.forEach((c, i) => {
        if (!isObj(c) || !PIECE_RE.test(c.id ?? '')) return err('catId', { n: i + 1 });
        for (const k of Object.keys(c)) if (!['id', 'name'].includes(k)) err('catField', { id: c.id, field: k.slice(0, 40) });
        if (BUILTIN_CATEGORIES.includes(c.id) || ownCats.has(c.id)) return err('catDup', { id: c.id });
        const n = localText(c.name, 60);
        if (!n || n.tooLong) return err('catName', { id: c.id });
        ownCats.add(c.id);
        pack.categories.push({ id: c.id, name: n });
      });
    }
  }

  // Teile
  pack.pieces = [];
  // ein reines Generator-Pack braucht keine eigenen Teile
  if (raw.pieces === undefined && gens?.length) {
    /* keine Teile */
  } else if (!Array.isArray(raw.pieces) || (!raw.pieces.length && !gens?.length)) err('noPieces');
  else if (raw.pieces.length > LIMITS.pieces) err('tooManyPieces', { max: LIMITS.pieces });
  else {
    const seen = new Set();
    raw.pieces.forEach((p, i) => {
      const label = isObj(p) && typeof p.id === 'string' && p.id ? p.id.slice(0, 40) : `#${i + 1}`;
      const before = errors.length;
      const e = (key, vars = {}) => err(key, { piece: label, ...vars });
      if (!isObj(p)) return e('pieceObj');
      for (const k of Object.keys(p)) if (!PIECE_KEYS.includes(k)) e('pieceField', { field: k.slice(0, 40) });
      if (!PIECE_RE.test(p.id ?? '')) e('pieceId');
      else if (seen.has(p.id)) e('pieceDup');
      seen.add(p.id);
      const out = { id: p.id };
      const n = localText(p.name, 60);
      if (!n) e('pieceName');
      else if (n.tooLong) e('pieceNameLong', { max: 60 });
      else out.name = n;
      if (typeof p.category !== 'string' || !(BUILTIN_CATEGORIES.includes(p.category) || ownCats.has(p.category))) e('category', { category: String(p.category ?? '').slice(0, 40) });
      else out.category = p.category;
      if (p.tags !== undefined && (!Array.isArray(p.tags) || p.tags.length > LIMITS.tags || p.tags.some((t) => typeof t !== 'string' || !t.trim() || t.length > 30))) e('tags');
      else out.tags = (p.tags || []).map((t) => t.trim());
      // Größe
      if (p.size === undefined && p.sizePx === undefined) e('noSize');
      else if (p.size !== undefined && p.sizePx !== undefined) e('bothSize');
      else if (p.size !== undefined) {
        if (!pair(p.size, 0.1, 40)) e('size');
        else out.sizePx = [Math.round(p.size[0] * CELL_PX), Math.round(p.size[1] * CELL_PX)];
      } else if (!pair(p.sizePx, 4, 2800)) e('sizePx');
      else out.sizePx = [Math.round(p.sizePx[0]), Math.round(p.sizePx[1])];
      for (const k of ['scalable', 'blocksSight', 'noFlip']) {
        if (p[k] !== undefined && typeof p[k] !== 'boolean') e('bool', { field: k });
        else out[k] = !!p[k];
      }
      // Bilder bzw. Ausführungen
      const file = (f) => {
        if (!isPackFile(f)) {
          e('file', { file: String(f ?? '').slice(0, 80) });
          return null;
        }
        files.push({ piece: label, file: f });
        return f;
      };
      out.variants = [];
      if (p.images === undefined && p.variants === undefined) e('noImages');
      else if (p.images !== undefined && p.variants !== undefined) e('bothImages');
      else if (p.images !== undefined) {
        if (!Array.isArray(p.images) || !p.images.length) e('noImages');
        else if (p.images.length > LIMITS.images) e('tooManyImages', { max: LIMITS.images });
        else for (const f of p.images) if (file(f)) out.variants.push({ image: f });
      } else if (!Array.isArray(p.variants) || !p.variants.length) e('noImages');
      else if (p.variants.length > LIMITS.images) e('tooManyImages', { max: LIMITS.images });
      else {
        p.variants.forEach((v, k) => {
          if (!isObj(v)) return e('variant', { n: k + 1 });
          for (const key of Object.keys(v)) if (!VARIANT_KEYS.includes(key)) e('variantField', { n: k + 1, field: key.slice(0, 40) });
          const f = file(v.image);
          if (!f) return;
          const vo = { image: f };
          if (v.name !== undefined) {
            const vn = localText(v.name, 60);
            if (!vn || vn.tooLong) e('variant', { n: k + 1 });
            else vo.name = vn;
          }
          if (v.light === null) vo.light = null;
          else if (v.light !== undefined) {
            const l = light(v.light, (key, vars) => err(key, { piece: `${label}#${k + 1}`, ...vars }));
            if (l) vo.light = l;
          }
          out.variants.push(vo);
        });
      }
      if (p.layer !== undefined && !LAYERS.includes(p.layer)) e('layer');
      else out.layer = p.layer || 'normal';
      if (p.height !== undefined && !num(p.height, 0, 120)) e('height');
      else out.height = p.height !== undefined ? round(p.height, 1) : out.layer === 'rug' ? 0 : 10;
      if (p.wallMount !== undefined && typeof p.wallMount !== 'boolean' && !num(p.wallMount, 0, 140)) e('wallMount');
      else if (p.wallMount === true) out.wallMount = true;
      else out.wallMount = typeof p.wallMount === 'number' ? Math.round(p.wallMount) : false;
      if (p.light !== undefined) {
        const l = light(p.light, (key, vars) => e(key, vars));
        if (l) out.light = l;
      }
      if (p.animation !== undefined) {
        const a = anim(p.animation, e, files, label);
        if (a) out.animation = a;
      }
      if (errors.length === before) pack.pieces.push(out);
    });
  }
  return errors.length ? { ok: false, errors, files, scripts } : { ok: true, errors, pack, files, scripts };
}

/**
 * Generatoren eines Packs prüfen (Normalform: Texte als { de, en }, Vorgaben ergänzt). scripts sammelt
 * { gen, file } aller Skripte.
 */
function generators(list, err, scripts) {
  if (!Array.isArray(list) || list.length > LIMITS.generators) return err('genList', { max: LIMITS.generators }), null;
  const out = [];
  const seen = new Set();
  list.forEach((g, i) => {
    const label = isObj(g) && typeof g.id === 'string' && g.id ? g.id.slice(0, 40) : `#${i + 1}`;
    const e = (key, vars = {}) => err(key, { gen: label, ...vars });
    let ok = true;
    const fail = (key, vars) => ((ok = false), e(key, vars));
    if (!isObj(g)) return e('genObj');
    for (const k of Object.keys(g)) if (!GEN_KEYS.includes(k)) fail('genField', { field: k.slice(0, 40) });
    if (!PIECE_RE.test(g.id ?? '')) fail('genId');
    else if (seen.has(g.id)) fail('genDup');
    seen.add(g.id);
    const o = { id: g.id };
    const n = localText(g.name, 60);
    if (!n || n.tooLong) fail('genName');
    else o.name = n;
    if (g.description !== undefined) {
      const d = localText(g.description, 300);
      if (!d || d.tooLong) fail('genDesc');
      else o.description = d;
    }
    if (!isPackScript(g.script)) fail('genScript');
    else o.script = g.script;
    if (g.apiVersion !== GEN_API_VERSION) fail('genApi', { version: String(g.apiVersion ?? '–').slice(0, 20), supported: GEN_API_VERSION });
    o.apiVersion = GEN_API_VERSION;
    if (g.uses !== undefined && (!Array.isArray(g.uses) || g.uses.length > LIMITS.uses || g.uses.some((t) => typeof t !== 'string' || !USE_RE.test(t)))) fail('genUses', { max: LIMITS.uses });
    else o.uses = [...new Set(g.uses || [])];
    o.params = [];
    if (g.params !== undefined && (!Array.isArray(g.params) || g.params.length > LIMITS.params)) fail('genParams', { max: LIMITS.params });
    else {
      const ids = new Set();
      (g.params || []).forEach((p, k) => {
        const q = param(p, k, ids, (key, vars) => fail(key, vars), label);
        if (q) o.params.push(q);
      });
    }
    if (ok) {
      out.push(o);
      scripts.push({ gen: label, file: o.script });
    }
  });
  return out;
}

/** Eine Eckdate prüfen und in Normalform bringen (oder null). */
function param(p, k, ids, fail, gen) {
  if (!isObj(p)) return fail('paramObj', { n: k + 1 }), null;
  if (!PARAM_RE.test(p.id ?? '')) return fail('paramId', { n: k + 1 }), null;
  if (ids.has(p.id)) return fail('paramDup', { param: p.id }), null;
  ids.add(p.id);
  let ok = true;
  const e = (key, vars = {}) => ((ok = false), fail(key, { param: p.id, ...vars }));
  for (const key of Object.keys(p)) if (!PARAM_KEYS.includes(key)) e('paramField', { field: key.slice(0, 40) });
  if (!PARAM_TYPES.includes(p.type)) return e('paramType'), null;
  const label = localText(p.label, 60);
  if (!label || label.tooLong) e('paramLabel');
  const q = { id: p.id, type: p.type, label };
  if (p.type === 'select') {
    if (!Array.isArray(p.options) || !p.options.length || p.options.length > LIMITS.options) e('paramOptions', { max: LIMITS.options });
    else {
      q.options = [];
      p.options.forEach((opt, n) => {
        const l = isObj(opt) ? localText(opt.label, 60) : null;
        const value = isObj(opt) ? opt.value : undefined;
        const goodValue = (typeof value === 'string' && VALUE_RE.test(value)) || num(value, -1e6, 1e6);
        if (!goodValue || !l || l.tooLong || Object.keys(opt).some((x) => !['value', 'label'].includes(x)) || q.options.some((x) => x.value === value)) return e('paramOption', { n: n + 1 });
        q.options.push({ value, label: l });
      });
      if (p.default !== undefined && !q.options.some((x) => x.value === p.default)) e('paramDefault');
      else q.default = p.default ?? q.options[0]?.value;
    }
  } else if (p.type === 'number') {
    const step = p.step ?? 1;
    if (!num(p.min, -1e6, 1e6) || !num(p.max, -1e6, 1e6) || !(p.min < p.max) || !num(step, 1e-6, 1e6)) e('paramRange');
    else {
      Object.assign(q, { min: p.min, max: p.max, step });
      if (p.default !== undefined && !num(p.default, p.min, p.max)) e('paramDefault');
      else q.default = p.default ?? p.min;
    }
  } else if (p.type === 'bool') {
    if (p.default !== undefined && typeof p.default !== 'boolean') e('paramDefault');
    else q.default = !!p.default;
  } else if (p.default !== undefined && (typeof p.default !== 'string' || p.default.length > 60)) e('paramDefault');
  else q.default = p.default ?? '';
  if (p.type !== 'select' && p.options !== undefined) e('paramField', { field: 'options' });
  if (p.type !== 'number' && (p.min !== undefined || p.max !== undefined || p.step !== undefined)) e('paramField', { field: 'min/max/step' });
  return ok ? q : null;
}

/**
 * Werte für die Eckdaten eines Pack-Generators: gegebene Werte, wenn sie passen, sonst die Vorgabe. Zahlen werden auf
 * min…max begrenzt, Text auf 60 Zeichen. params: Normalform aus validatePack.
 */
export function genValues(params = [], given = {}) {
  const out = {};
  for (const p of params) {
    const v = given && Object.prototype.hasOwnProperty.call(given, p.id) ? given[p.id] : undefined;
    if (p.type === 'select') out[p.id] = p.options.find((o) => String(o.value) === String(v))?.value ?? p.default;
    else if (p.type === 'number') {
      const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
      out[p.id] = Number.isFinite(n) ? Math.max(p.min, Math.min(p.max, n)) : p.default;
    } else if (p.type === 'bool') out[p.id] = typeof v === 'boolean' ? v : v === 'true' ? true : v === 'false' ? false : p.default;
    else out[p.id] = typeof v === 'string' ? v.slice(0, 60) : p.default;
  }
  return out;
}

function light(l, e) {
  if (!isObj(l)) return e('lightObj'), null;
  let ok = true;
  const fail = (k, v) => ((ok = false), e(k, v));
  for (const k of Object.keys(l)) if (!LIGHT_KEYS.includes(k)) fail('lightField', { field: k.slice(0, 40) });
  if (!num(l.bright ?? 0, 0, 200) || !num(l.dim ?? 0, 0, 200) || (l.bright === undefined && l.dim === undefined)) fail('lightRange');
  if (l.color !== undefined && !(typeof l.color === 'string' && COLOR.test(l.color))) fail('lightColor');
  if (l.flicker !== undefined && typeof l.flicker !== 'boolean') fail('bool', { field: 'light.flicker' });
  if (l.at !== undefined && !pair(l.at, -1400, 1400)) fail('lightAt');
  if (!ok) return null;
  return { bright: round(l.bright ?? 0, 1), dim: round(l.dim ?? 0, 1), color: (l.color || '#ffd9a0').toLowerCase(), flicker: !!l.flicker, ...(l.at ? { at: [Math.round(l.at[0]), Math.round(l.at[1])] } : {}) };
}

function anim(a, e, files, label) {
  if (!isObj(a)) return e('animObj'), null;
  let ok = true;
  const fail = (k, v) => ((ok = false), e(k, v));
  for (const k of Object.keys(a)) if (!ANIM_KEYS.includes(k)) fail('animField', { field: k.slice(0, 40) });
  if ((a.effect === undefined) === (a.image === undefined)) return fail('animEither'), null;
  const out = {};
  if (a.image !== undefined) {
    if (!isPackFile(a.image) || !['webp', 'png'].includes(extOf(a.image))) fail('animImage', { file: String(a.image).slice(0, 80) });
    else {
      out.image = a.image;
      files.push({ piece: label, file: a.image, anim: true });
    }
  } else if (!EFFECTS.includes(a.effect)) fail('animEffect', { effect: String(a.effect).slice(0, 30) });
  else out.effect = a.effect === 'pulse' ? 'glow' : a.effect; // pulse = glow (Leuchten pulsiert)
  if (a.speed !== undefined && !num(a.speed, 0.25, 4)) fail('animSpeed');
  else if (a.speed !== undefined) out.speed = round(a.speed, 2);
  if (a.at !== undefined && !pair(a.at, -1400, 1400)) fail('animAt');
  else if (a.at) out.at = [Math.round(a.at[0]), Math.round(a.at[1])];
  if (a.color !== undefined && !(typeof a.color === 'string' && COLOR.test(a.color))) fail('animColor');
  else if (a.color) out.color = a.color.toLowerCase();
  return ok ? out : null;
}

/** Fehlerliste kürzen (die ersten max, dazu „… und n weitere“). */
export function trimErrors(errors, max = 40) {
  return errors.length > max ? [...errors.slice(0, max), fmt(MSG.moreErrors, { n: errors.length - max })] : errors;
}

/** Kennung eines Pack-Teils im Katalog des Kartenbauers. */
export const pieceKey = (packId, pieceId) => `pack:${packId}/${pieceId}`;
/** Kennung → { pack, piece } oder null. */
export function parsePieceKey(t) {
  const m = /^pack:([a-z0-9-]+)\/([A-Za-z0-9_-]+)$/.exec(String(t));
  return m ? { pack: m[1], piece: m[2] } : null;
}
