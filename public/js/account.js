// Konto-Anzeige für Kopfzeilen: angemeldeter Name (führt zu Einstellungen › Mein Konto) und Abmelden.
// Ohne eingerichtete Anmeldung ein Hinweis-Link zur Einrichtung (Einstellungen › System › Anmeldung).
// Sprache, Dienste und Benutzer stehen in den Einstellungen (settings-center.js).
import { h, fill, api } from './util.js';
import { icon } from './icons.js';
import { tr } from './i18n.js';

let statePromise = null;
/** Anmeldestatus (einmal pro Seite geladen). */
export const authState = () => (statePromise ||= api('GET', '/api/auth/state'));

export async function logout() {
  await api('POST', '/api/auth/logout');
  location.href = '/login.html';
}

/** Füllt ein Element mit Name + Abmelden (für die Kopfzeile). setupLink: ohne Konten auf die Einrichtung hinweisen. */
export async function accountMenu(el, { setupLink = true } = {}) {
  const st = await authState().catch(() => null);
  if (!st) return;
  if (!st.active) {
    fill(el, setupLink ? h('a.btn.small', { href: '/settings.html#system/login', title: tr('Konten anlegen, damit nicht jeder im Netz zugreifen kann') }, icon('user'), tr(' Anmeldung einrichten')) : null);
    return;
  }
  fill(
    el,
    h(
      'span.account-menu',
      h('a.btn.small', { href: '/settings.html#account', title: tr('Mein Konto: Passwort, „Folgt mir“-Links') }, icon('user'), h('span.account-name', ` ${st.me?.name || ''}`)),
      h('button.small', { onclick: logout, title: tr('Abmelden') }, tr('Abmelden')),
    ),
  );
}
