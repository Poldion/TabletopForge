// Asset-Packs im Kartenbauer: Teile der eingeschalteten Packs als Einträge im Katalog (CATALOG) unter der Kennung
// „pack:<Pack>/<Teil>“, eigene Kategorien der Packs in CATEGORIES. Fehlt ein Pack (aus oder entfernt), zeigt der
// Kartenbauer seine gesetzten Teile als Platzhalter (gestrichelter Rahmen mit Namen) – nie ein Fehler. Gebackene
// Karten bleiben, wie sie sind; beim erneuten Übernehmen fehlen die Platzhalter im Kartenbild (mb-render.js).
// Schema der Packs: shared/pack-schema.js, Server: server/packs.js.
import { CATALOG, CATEGORIES } from './mb-assets.js';
import { lang, tr } from './i18n.js';
import { registerPackGenerators } from './pack-gen.js';

const PREFIX = 'pack:';
const CELL = 70;
const BUILTIN = new Set(Object.keys(CATEGORIES));
const META = 'mb:packmeta'; // je Gerät: zuletzt bekannte Größe und Name der Pack-Teile (für Platzhalter)

export const isPackPiece = (t) => typeof t === 'string' && t.startsWith(PREFIX);
export const pieceKey = (packId, pieceId) => `${PREFIX}${packId}/${pieceId}`;
/** Text in der Sprache der Oberfläche ({ de, en }). */
const L = (t) => (t ? t[lang] || t.en || t.de || '' : '');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Katalog-Eintrag eines Pack-Teils (pack: wie GET /api/packs/active, mit base und rev). */
export function pieceDef(pack, piece) {
  const url = (file) => `${pack.base}${file.split('/').map(encodeURIComponent).join('/')}?v=${encodeURIComponent(pack.rev)}`;
  const imgs = piece.variants.map((v) => url(v.image));
  const plain = (l) => (l ? { bright: l.bright, dim: l.dim, color: l.color, flicker: !!l.flicker } : null);
  // Licht je Ausführung: eigene Angabe der Ausführung (null = kein Licht), sonst das des Teils
  const lights = piece.variants.map((v) => (v.light === null ? null : plain(v.light || piece.light)));
  const perVariant = piece.variants.some((v) => v.light !== undefined);
  const at = piece.light?.at || piece.variants.find((v) => v.light?.at)?.light.at;
  const [w, h] = piece.sizePx;
  const n = imgs.length;
  const def = {
    cat: BUILTIN.has(piece.category) ? piece.category : `${PREFIX}${pack.id}/${piece.category}`,
    label: L(piece.name),
    tags: [...(piece.tags || []), L(pack.name)].join(' '),
    h: piece.height || 0,
    layer: piece.layer === 'rug' ? 'rug' : piece.layer === 'roof' ? 'top' : 'obj',
    imgs,
    vnames: piece.variants.map((v) => (v.name ? L(v.name) : null)),
    px: [w, h],
    pack: { id: pack.id, name: L(pack.name), version: pack.version },
    // Notbehelf für Stellen, die make() erwarten: dieselbe Zeichnung wie der Platzhalter
    make: () => frame(w, h, L(piece.name)),
  };
  if (piece.scalable) def.scalable = true;
  if (piece.blocksSight) def.block = true;
  // Rücken an der Wand: wallMount ist der Abstand der Mitte von der Wand (true: halbe Bildhöhe, die Oberkante liegt an)
  if (piece.wallMount) def.wallMount = piece.wallMount === true ? Math.max(0, Math.round(h / 2) - 5) : piece.wallMount;
  // Bild mit fester Licht- und Schattenseite: nicht spiegeln (wie Dächer im eingebauten Katalog)
  if (piece.noFlip) def.lit = true;
  if (perVariant) def.light = (v) => lights[(((v | 0) % n) + n) % n];
  else if (lights[0]) def.light = lights[0];
  if (at) def.lightAt = at;
  if (piece.animation) def.anim = { ...piece.animation, ...(piece.animation.image ? { src: url(piece.animation.image) } : {}) };
  return def;
}

/** Gestrichelter Rahmen mit Namen (Platzhalter für ein fehlendes Teil). */
function frame(w, h, label) {
  const fs = Math.max(9, Math.min(18, Math.min(w, h) / 4));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="6" fill="rgba(120,110,140,.18)" stroke="#8a2be2" stroke-width="2.5" stroke-dasharray="8 6"/><text x="${w / 2}" y="${h / 2}" font-family="sans-serif" font-size="${fs.toFixed(1)}" fill="#4b2a6e" text-anchor="middle" dominant-baseline="middle">${esc(label.length > 28 ? `${label.slice(0, 27)}…` : label)}</text></svg>`;
}

function readMeta() {
  try {
    const m = JSON.parse(localStorage.getItem(META) || '{}');
    return m && typeof m === 'object' ? m : {};
  } catch {
    return {};
  }
}

/**
 * Packs in den Katalog übernehmen: vorhandene Pack-Einträge und -Kategorien ersetzen. Liefert die Zahl der Teile.
 * Platzhalter für Teile, die es wieder gibt, werden dabei durch die echten Einträge ersetzt.
 */
export function registerPacks(packs = []) {
  // Kartengeneratoren der Packs (Dialog „Karte erzeugen“)
  try {
    registerPackGenerators(packs);
  } catch {
    /* ein kaputter Generator-Eintrag darf den Katalog nicht anhalten */
  }
  for (const t of Object.keys(CATALOG)) if (isPackPiece(t)) delete CATALOG[t];
  for (const c of Object.keys(CATEGORIES)) if (c.startsWith(PREFIX)) delete CATEGORIES[c];
  const meta = readMeta();
  let count = 0;
  for (const pack of packs) {
    for (const c of pack.categories || []) CATEGORIES[`${PREFIX}${pack.id}/${c.id}`] = `${L(c.name)} · ${L(pack.name)}`;
    for (const piece of pack.pieces || []) {
      const t = pieceKey(pack.id, piece.id);
      try {
        CATALOG[t] = pieceDef(pack, piece);
        meta[t] = [...piece.sizePx, L(piece.name)];
        count++;
      } catch {
        /* ein kaputtes Teil darf den Katalog nicht anhalten */
      }
    }
  }
  try {
    const keys = Object.keys(meta);
    for (const k of keys.slice(0, Math.max(0, keys.length - 3000))) delete meta[k];
    localStorage.setItem(META, JSON.stringify(meta));
  } catch {
    /* ohne Speicher: Platzhalter in Standardgröße */
  }
  return count;
}

/** Platzhalter-Eintrag für ein Teil, das der Katalog nicht (mehr) kennt. */
export function placeholderDef(t) {
  const known = readMeta()[t];
  const name = known?.[2] || String(t).split('/').pop() || String(t);
  const [w, h] = known ? [known[0], known[1]] : [CELL, CELL];
  return { cat: '_missing', missing: true, label: tr('{name} (Pack fehlt)', { name }), h: 0, layer: 'obj', make: () => frame(w, h, name) };
}

/** Für alle Gegenstände einer Szene (mit Stockwerken), die der Katalog nicht kennt, einen Platzhalter anlegen. */
export function ensurePieces(scene) {
  const lists = [scene?.objects, ...(scene?.uppers || []).map((u) => u?.objects), ...(scene?.lowers || []).map((u) => u?.objects)];
  let n = 0;
  for (const list of lists) {
    for (const o of Array.isArray(list) ? list : []) {
      if (!o || typeof o.t !== 'string' || CATALOG[o.t]) continue;
      CATALOG[o.t] = placeholderDef(o.t);
      n++;
    }
  }
  return n;
}

/** Zahl der Platzhalter in einer Szene (für den Hinweis beim Übernehmen). */
export const missingIn = (objects = []) => objects.filter((o) => CATALOG[o.t]?.missing).length;

let loading = null;
/** Eingeschaltete Packs vom Server holen und einbauen (ohne Verbindung: Katalog wie bisher). */
export function loadPacks({ fresh = false } = {}) {
  if (loading && !fresh) return loading;
  loading = (async () => {
    try {
      const { api } = await import('./util.js');
      const { packs } = await api('GET', '/api/packs/active');
      return registerPacks(packs);
    } catch {
      loading = null;
      return 0;
    }
  })();
  return loading;
}
