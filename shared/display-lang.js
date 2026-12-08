// Anzeigesprache einer Kampagne (Spieltisch und Spieler-Display) – fest je Kampagne. Früher gab es die Wahl „wie die
// Spielleitung“: Dann zeigten die Anzeigen die Sprache dessen, der die Kampagne zuletzt in der Spielleitung geöffnet hatte
// (display.dmLang), und sprangen, wenn zwei Personen mit verschiedener Sprache dieselbe Kampagne öffneten.
// Ohne DOM (Server und Tests).
import { UNIT_SYSTEMS, unitsOf } from './units.js';

export const DISPLAY_LANGS = ['de', 'en'];

/**
 * Ältere Kampagne einmalig umstellen (beim Laden auf dem Server):
 * - Einheiten ohne eigene Wahl werden fest eingetragen, wie sie bisher angezeigt wurden (abgeleitet aus der
 *   Anzeigesprache, ohne sie Deutsch = metrisch) – damit nichts von Metern auf Fuß springt, wenn die Sprache fest wird.
 * - „Wie die Spielleitung“: die zuletzt tatsächlich genutzte Sprache (display.dmLang) wird fest eingetragen.
 * - display.dmLang entfällt, sobald die Kampagne eine feste Sprache hat.
 * Ohne Anzeigesprache und ohne dmLang (nie in der Spielleitung geöffnet, z.B. die Beispielkampagne) bleibt beides offen;
 * die Spielleitung trägt dann beim ersten Öffnen einmal ihre Sprache und die passenden Einheiten ein (dm.js).
 * Liefert true, wenn sich etwas geändert hat.
 */
export function migrateDisplayLang(st) {
  if (!st || typeof st !== 'object') return false;
  if (!st.display || typeof st.display !== 'object') return false;
  const d = st.display;
  const used = DISPLAY_LANGS.includes(d.lang) || DISPLAY_LANGS.includes(d.dmLang);
  let changed = false;
  if (used && !UNIT_SYSTEMS[st.units]) {
    st.units = unitsOf(st, DISPLAY_LANGS.includes(d.lang) ? d.lang : 'de');
    changed = true;
  }
  if (!DISPLAY_LANGS.includes(d.lang) && DISPLAY_LANGS.includes(d.dmLang)) {
    d.lang = d.dmLang;
    changed = true;
  }
  if (DISPLAY_LANGS.includes(d.lang) && 'dmLang' in d) {
    delete d.dmLang;
    changed = true;
  }
  return changed;
}
