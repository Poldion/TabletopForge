// Aufbau der Navigation in der Spielleitung – ohne DOM, damit er sich testen lässt (test/navigation.test.js).
//  - Seiten je Ebene (Kampagne › Abenteuer › Session) für Seitenleiste und untere Leiste am Handy
//  - untere Leiste am Handy: höchstens 5 Einträge (die 4 wichtigsten + „Mehr“), jeweils mit voller Beschriftung
//  - Panel-Reiter beim Spielen: Ablauf · Kampf · Kreaturen · Notizen, die übrigen unter „Mehr“
//  - alte Adressen (#material, #sessions, #campaign) und das hochziehbare Panel am Handy
import { tr } from './i18n.js';

/**
 * Seiten je Ebene: [Route, Symbol, Beschriftung, kurze Beschriftung (untere Leiste am Handy)]. Die Routen bleiben wie
 * bisher (world = Lore der Kampagne, bestiary = Kreaturen der Kampagne), damit Lesezeichen weiter gelten.
 */
export const NAV_LEVELS = {
  campaign: [
    ['overview', 'home', 'Übersicht'],
    // Liste aller Abenteuer: „ Abenteuer“ ist der Schlüssel der Mehrzahl (englisch „Adventures“, „Abenteuer“ allein ist
    // die Einzahl „Adventure“); das Leerzeichen entfernt T()
    ['adventures', 'flag', ' Abenteuer'],
    ['party', 'user', 'Gruppe'],
    ['world', 'book', 'Lore'],
    ['bestiary', 'skull', 'Kreaturen'],
    ['library', 'folder', 'Mediathek'],
    ['screens', 'monitor', 'Anzeigen'],
    ['rules', 'scale', 'Regeln'],
    ['campaign', 'settings', 'Einstellungen'],
  ],
  adventure: [
    ['adventure', 'flag', 'Übersicht'],
    ['maps', 'map', 'Karten'],
    ['assets', 'image', 'Handouts'],
    ['lore', 'book', 'Lore'],
    ['creatures', 'skull', 'Kreaturen & Begegnungen', 'Kreaturen'],
  ],
  session: [
    ['session', 'calendar', 'Ablauf'],
    ['ready', 'check', 'Bereit?'],
    ['wrapup', 'book', 'Nachbereitung'],
  ],
};

/** Die 4 wichtigsten Seiten je Ebene für die untere Leiste am Handy (der Rest steht unter „Mehr“). */
export const PHONE_MAIN = {
  campaign: ['overview', 'adventures', 'party', 'bestiary'],
};
export const PHONE_MAX = 5;

/** Unterseiten, die in der Navigation unter einer anderen Seite markiert werden (Kartenbauer gehört zu „Karten“). */
export const NAV_ACTIVE = { builder: 'maps' };

// Die Beschriftungen stehen als deutsche Schlüssel oben; tr() erst beim Abruf (die Sprache steht beim Laden fest)
const T = (s) => tr(s).trim();
void [tr('Übersicht'), tr(' Abenteuer'),tr('Gruppe'), tr('Lore'), tr('Kreaturen'), tr('Mediathek'), tr('Anzeigen'), tr('Regeln'), tr('Einstellungen'), tr('Karten'), tr('Handouts'), tr('Kreaturen & Begegnungen'), tr('Ablauf'), tr('Bereit?'), tr('Nachbereitung')];

/**
 * Einträge einer Ebene: [{ route, icon, label, short, extra }]. extra = am Handy unter „Mehr“ (nur wenn es mehr als
 * PHONE_MAX Einträge gibt). rulesEnabled: „Regeln“ nur mit eingerichtetem Regelwerk.
 */
export function navEntries(level, { rulesEnabled = false } = {}) {
  const list = (NAV_LEVELS[level] || []).filter(([r]) => r !== 'rules' || rulesEnabled);
  const main = PHONE_MAIN[level];
  const tooMany = list.length > PHONE_MAX;
  return list.map(([route, icon, label, short]) => ({
    route,
    icon,
    label: T(label),
    short: short ? T(short) : null,
    extra: tooMany && !!main && !main.includes(route),
  }));
}

/** Untere Leiste am Handy: sichtbare Einträge und Inhalt von „Mehr“ (leer, wenn alles passt). */
export function phoneBar(entries) {
  const visible = entries.filter((e) => !e.extra);
  const more = entries.filter((e) => e.extra);
  return { visible, more, count: visible.length + (more.length ? 1 : 0) };
}

/** Panel-Reiter beim Spielen: diese vier stehen immer da (in dieser Reihenfolge), die übrigen (Notizen, Lore, Regeln) unter „Mehr“. */
export const PANEL_MAIN = ['scene', 'init', 'creatures', 'map'];

/** Verfügbare Panels → { main (Reihenfolge von PANEL_MAIN), extra (Reihenfolge von PANELS) }. */
export function splitPanels(available) {
  return { main: PANEL_MAIN.filter((p) => available.includes(p)), extra: available.filter((p) => !PANEL_MAIN.includes(p)) };
}

/**
 * Alte Adressen der Spielleitung → neue. Liefert die neue Route (ohne #) oder null, wenn die Adresse gilt.
 *   #material/<id>  → #session/<id>/material (Material ist im Ablauf aufgegangen, Frage 7)
 *   #sessions[/<id>] → #session/<id> bzw. #adventure (frühere Sessions-Seite)
 */
export function legacyRoute(name, id) {
  if (name === 'material') return id ? `session/${id}/material` : 'adventure';
  if (name === 'sessions') return id ? `session/${id}` : 'adventure';
  return null;
}

/** Hochziehbares Panel am Handy: Anteil der Höhe → Zustand (eingeklappt, halb, fast ganz). */
export const SHEET_STATES = ['min', 'half', 'full'];
export const SHEET_HEIGHT = { half: 0.45, full: 0.82 };
export function sheetSnap(ratio) {
  if (!(ratio > 0.22)) return 'min';
  return ratio < 0.64 ? 'half' : 'full';
}
