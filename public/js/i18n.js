// Übersetzung der Oberfläche. Ausgangssprache ist Deutsch: t('Kampf beginnen') liefert in einer anderen Sprache den
// Eintrag aus deren Sprachpaket (public/i18n/<sprache>.js) – fehlt er, bleibt der deutsche Text stehen. Platzhalter in
// geschweiften Klammern: t('Runde {n}', { n: 3 }).
//
// Sprache: je Gerät/Person (localStorage), sonst die Sprache des Browsers (ohne Deutsch/Englisch darin: Englisch). Spieltisch und Spieler-Display folgen der
// Sprache der Kampagne (siehe followCampaignLanguage).
import en from '../i18n/en.js';

export const LANGUAGES = { de: 'Deutsch', en: 'English' };
const PACKS = { en };
const KEY = 'dnd:lang';

function detect() {
  if (typeof window === 'undefined') return 'de'; // Tests unter Node: Ausgangstexte
  try {
    const saved = localStorage.getItem(KEY);
    if (LANGUAGES[saved]) return saved;
  } catch {
    /* nicht verfügbar */
  }
  // Englisch ist Grundsprache und Rückfall: Deutsch nur, wenn der Browser es vor Englisch nennt (fr, es … → Englisch)
  const nav = (navigator.languages || [navigator.language || 'en']).map((l) => String(l).slice(0, 2).toLowerCase());
  return nav.find((l) => LANGUAGES[l]) || 'en';
}

export const lang = detect();
if (typeof document !== 'undefined') document.documentElement.lang = lang;
const pack = PACKS[lang] || null;

// Einträge mit Platzhaltern zusätzlich als Muster, damit auch fertig zusammengesetzte Meldungen (z.B. vom Server)
// erkannt werden: „Noch {n} Versuche“ passt auf „Noch 3 Versuche“
const patterns = pack
  ? Object.entries(pack)
      .filter(([k]) => /\{\w+\}/.test(k))
      .map(([k, v]) => {
        const names = [];
        const re = new RegExp(`^${k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\\?\{(\w+)\\?\}/g, (_, n) => (names.push(n), '(.+?)'))}$`);
        return { re, names, v, fixed: k.replace(/\{\w+\}/g, '').length };
      })
      // das genaueste Muster zuerst (mehr feste Zeichen), damit allgemeine wie „{name}: {cond}“ nichts verschlucken
      .sort((a, b) => b.fixed - a.fixed)
  : [];

const fill = (s, params) => (params ? String(s).replace(/\{(\w+)\}/g, (m, k) => (params[k] ?? m)) : s);

/** Text in der eingestellten Sprache. */
export function t(s, params) {
  if (!pack) return fill(s, params);
  return fill(pack[s] ?? s, params);
}

/** Kurzform für die Oberfläche (kollidiert nicht mit den vielen lokalen Variablen „t“ für Token/Tisch/Ziel). */
export const tr = t;

/** Fertigen Text übersetzen (z.B. Meldung des Servers mit eingesetzten Werten). */
export function tMsg(s) {
  if (!pack || s == null) return s;
  if (pack[s]) return pack[s];
  for (const p of patterns) {
    const m = p.re.exec(s);
    if (m) return fill(p.v, Object.fromEntries(p.names.map((n, i) => [n, m[i + 1]])));
  }
  return s;
}

/**
 * Übersetzer für ältere, fertig zusammengesetzte Sätze (z.B. Kampfprotokoll aus der Zeit vor den Meldungen). Strenger
 * als tMsg, damit nie ein Satz verstümmelt erscheint:
 *  - von allen passenden Mustern gewinnt das, das den Text am weitesten erklärt (feste Zeichen des Musters plus das,
 *    was in den eingesetzten Werten bekannt ist) – nicht das erste passende;
 *  - Muster mit angeklebten Platzhaltern („{rounds} Runde{x}“) und Übersetzungen, die einen Platzhalter weglassen,
 *    zählen nicht – sie zerschneiden Wörter bzw. verlieren Werte;
 *  - eingesetzte Werte werden ihrerseits übersetzt („Vergiftet“ → „Poisoned“, „2 Runden, RW KO SG 13 am Zugende“);
 *  - Sätze aus mehreren Teilen („… erleidet 7 Feuer-Schaden → 4/11 TP“) werden Teil für Teil übersetzt, aber nur, wenn
 *    jeder Teil bekannt ist.
 * Passt nichts, bleibt der Text, wie er ist. p: Sprachpaket (für Tests), ohne Paket (Deutsch) unverändert.
 */
export function legacyTranslator(p) {
  if (!p) return (s) => s;
  const own = (s) => (Object.prototype.hasOwnProperty.call(p, s) ? p[s] : null);
  const holes = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
  const len = (s) => String(s).replace(/\s/g, '').length;
  const pats = Object.entries(p)
    .filter(([k, v]) => /\{\w+\}/.test(k) && !/[\p{L}\p{N}}]\{\w+\}|\{\w+\}[\p{L}\p{N}]/u.test(k) && holes(k).every((n) => holes(v).includes(n)))
    .map(([k, v]) => {
      const names = [];
      const re = new RegExp(`^${k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\\?\{(\w+)\\?\}/g, (_, n) => (names.push(n), '(.+?)'))}$`, 's');
      // längstes festes Stück: schneller Vorab-Test, ob das Muster überhaupt passen kann
      const needle = k.split(/\{\w+\}/).sort((a, b) => b.length - a.length)[0];
      return { re, names, v, needle, lit: len(k.replace(/\{\w+\}/g, '')) };
    })
    .filter((x) => x.lit >= 1);
  const memo = new Map();
  // Bester Treffer für den ganzen Text: { text, cov } (cov = erklärte Zeichen) oder null
  function best(s, depth) {
    const exact = own(s);
    if (exact != null) return { text: exact, cov: len(s) };
    if (depth > 3) return null;
    if (memo.has(s)) return memo.get(s);
    let top = null;
    for (const x of pats) {
      if (!s.includes(x.needle)) continue;
      const m = x.re.exec(s);
      if (!m) continue;
      let cov = x.lit;
      const vals = {};
      x.names.forEach((n, i) => {
        const r = value(m[i + 1], depth + 1);
        vals[n] = r.text;
        cov += r.cov;
      });
      if (!top || cov > top.cov) top = { text: fill(x.v, vals), cov };
    }
    if (memo.size > 3000) memo.clear();
    memo.set(s, top);
    return top;
  }
  // eingesetzter Wert: Zahlen bleiben, Bekanntes wird übersetzt (auch Aufzählungen mit Komma), sonst wie er ist (Namen)
  function value(s, depth) {
    if (/^[\d\s.,:+\-–−/×=?%]*$/.test(s)) return { text: s, cov: len(s) };
    let r = best(s, depth) || { text: s, cov: 0 };
    if (s.includes(', ')) {
      const parts = s.split(', ').map((x) => value(x, depth));
      const cov = parts.reduce((a, x) => a + x.cov, 0);
      if (cov > r.cov) r = { text: parts.map((x) => x.text).join(', '), cov };
    }
    return r;
  }
  return (s) => {
    if (s == null) return s;
    const str = String(s);
    let pick = best(str, 0);
    const segs = str.split(/ (?=→ |– |\()/);
    if (segs.length > 1) {
      const out = segs.map((x) => best(x, 0));
      const cov = out.reduce((a, x) => a + (x?.cov || 0), 0);
      if (out.every(Boolean) && (!pick || cov > pick.cov)) pick = { text: out.map((x) => x.text).join(' '), cov };
    }
    return pick ? pick.text : str;
  };
}

/** Älteren, fertig zusammengesetzten Satz übersetzen (siehe legacyTranslator) – in der Sprache der Oberfläche. */
export const tLegacy = legacyTranslator(pack);

/** Sprache dieses Geräts wechseln (lädt die Seite neu). */
export function setLang(l) {
  if (!LANGUAGES[l] || l === lang) return;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* nicht verfügbar */
  }
  location.reload();
}

/**
 * Anzeigen (Spieltisch, Spieler-Display) folgen der Sprache der Kampagne: weicht sie ab, einmal umstellen und neu laden.
 * Übergeben wird der display-Zweig des Zustands. Die Sprache ist fest je Kampagne (Kampagne › Einstellungen) – nicht
 * die Browsersprache des Anzeigegeräts (ein Kiosk steht meist auf Englisch). dmLang stammt aus älteren Ständen („wie die
 * Spielleitung“, beim Laden auf dem Server in display.lang übernommen) und dient nur noch als Rückfall.
 */
export function followCampaignLanguage(display) {
  const target = display?.lang || display?.dmLang;
  if (LANGUAGES[target] && target !== lang) setLang(target);
}

/** Gebietsschema für Datum und Zahlen. */
export const locale = lang === 'de' ? 'de-DE' : 'en-US';

/** Zahl im Format der Sprache (Komma bzw. Punkt). */
export const fmtNumber = (n, digits = 1) => Number(n).toLocaleString(locale, { maximumFractionDigits: digits });

/**
 * Feste Texte in HTML-Seiten übersetzen: data-t (Inhalt), data-t-title, data-t-placeholder, data-t-value.
 * Ohne Wert gilt der vorhandene Text als Schlüssel (Leerraum und Zeilenumbrüche zusammengefasst).
 */
const normKey = (s) => String(s || '').replace(/\s+/g, ' ').trim();
export function translateDom(root = document) {
  if (!pack) return;
  for (const el of root.querySelectorAll('[data-t]')) el.textContent = t(normKey(el.dataset.t || el.textContent));
  for (const attr of ['title', 'placeholder', 'aria-label', 'value']) {
    for (const el of root.querySelectorAll(`[data-t-${attr}]`)) el.setAttribute(attr, t(normKey(el.getAttribute(`data-t-${attr}`) || el.getAttribute(attr))));
  }
  if (root === document && document.title) document.title = t(normKey(document.title));
}
// Seiten übersetzen sich beim Laden selbst (Module laufen erst nach dem Aufbau der Seite)
if (typeof document !== 'undefined') translateDom();

/** Auswahlfeld für die Sprache (z.B. in der Kopfzeile oder unter „Konto“). */
export function languageSelect(h) {
  const sel = h('select', { title: t('Sprache'), style: { width: 'auto' } }, ...Object.entries(LANGUAGES).map(([k, l]) => h('option', { value: k, selected: k === lang }, l)));
  sel.addEventListener('change', () => setLang(sel.value));
  return sel;
}
