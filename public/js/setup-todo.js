// Startseite: Karte „Noch einzurichten“ – was für den Betrieb noch fehlt. Ohne DOM, damit es sich testen lässt.
// Anmeldung (sonst kann jeder im Heimnetz alles ändern), Sprachmodell, Spieltisch-Maße. Die Karte sieht nur, wer das
// einrichten darf (ohne Konten jeder, sonst Admins), und sie verschwindet, sobald alles erledigt ist.
import { DEFAULT_SETTINGS } from '../../shared/calibration.js';

/** Spieltisch-Maße eingetragen? (weicht von der Vorgabe ab – wie „Erste Schritte“ der Kampagnen-Übersicht) */
export const tableMeasured = (settings) => !!settings?.table && Object.keys(DEFAULT_SETTINGS.table).some((k) => settings.table[k] !== DEFAULT_SETTINGS.table[k]);

/**
 * { show, items: [{ id, done }] } – id: 'login' | 'ai' | 'table'.
 * accounts: Anmeldung eingerichtet; admin: darf Technik einrichten (ohne Konten immer); aiText: Sprachmodell da;
 * tableSet: Spieltisch-Maße eingetragen; dismissed: ausgeblendete Punkte ('ai', 'table', je Browser gemerkt).
 */
export const SETUP_DISMISS_KEY = 'tf:setupDismissed';
export function setupTodo({ accounts = false, admin = true, aiText = false, tableSet = false, dismissed = [] } = {}) {
  // Sprachmodell und Spieltisch-Maße lassen sich ausblenden (kein Sprachmodell gewünscht, Fernseher hat genau die
  // Vorgabemaße); die Anmeldung nicht – sie ist die Warnung zum offenen Betrieb
  const skip = (id) => Array.isArray(dismissed) && dismissed.includes(id);
  const items = [
    { id: 'login', done: !!accounts },
    { id: 'ai', done: !!aiText || skip('ai'), dismissable: true },
    { id: 'table', done: !!tableSet || skip('table'), dismissable: true },
  ];
  const mayAct = !accounts || !!admin;
  return { show: mayAct && items.some((i) => !i.done), items };
}
