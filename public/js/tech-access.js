// Rechte in der Oberfläche: Technik (Kiosk-Netz und -Updates, Spieltisch-Maße, LED-Streifen einrichten, Regelseite
// einrichten, Anzeigen freigeben oder entziehen) ändern nur Admins; Spielleitungen sehen die Werte und bedienen nur
// (was Tisch und Spieler-Display zeigen, neu laden, LED-Stimmung, Testmuster, neuer Regel-Code). Ohne Konten darf
// jeder alles – das sagen die betroffenen Seiten deutlich. Der Server prüft dasselbe selbst (auth-routes.js, index.js).
import { h, api, toast } from './util.js';
import { icon } from './icons.js';
import { tr } from './i18n.js';
import { authState } from './account.js';

/**
 * Wer schaut zu? { open: noch kein Konto (alles offen), admin: darf Technik ändern }.
 * Ist der Server gerade nicht erreichbar: nichts sperren – er prüft beim Speichern ohnehin selbst.
 */
export async function techAccess() {
  const st = await authState().catch(() => null);
  if (!st) return { open: false, admin: true };
  return { open: !st.active, admin: !st.active || st.me?.role === 'admin' };
}

/**
 * Deutlicher Hinweis im offenen Betrieb (noch kein Konto) mit Knopf zum Einrichten der Anmeldung (action: false = ohne
 * Knopf, wenn die Seite selbst einen hat).
 */
export function openModeNotice({ action = true } = {}) {
  const back = encodeURIComponent(location.pathname + location.search + location.hash);
  return h(
    'div.notice',
    { role: 'note' },
    icon('alert'),
    h(
      'div',
      h('b', tr('Ohne Anmeldung kann jeder im Heimnetz alles ändern.')),
      ' ',
      tr('Mit Konten ändern nur Admins die Technik, Spielleitungen bedienen nur.'),
      ' ',
      // Als kleiner Knopf (am Handy mit voller Tippfläche), nicht als 16 px hoher Textlink
      action ? h('a.btn.small.notice-action', { href: `/login.html?next=${back}` }, icon('user'), tr(' Anmeldung einrichten')) : null,
    ),
  );
}

/** Kurzer Hinweis an gesperrten Bedienelementen („Nur Admins“ bzw. genauer). */
// title: in den Einstellungen steht der Hinweis einmal oben, an den Stellen selbst bleibt nur das Schloss (Text im Tooltip)
export const adminOnlyNote = (text) => h('span.small.admin-only', { title: text || tr('Nur Admins') }, icon('lock'), h('span.admin-only-text', text || tr('Nur Admins')));

/**
 * Laden fehlgeschlagen (Einstellungen, Dienste): Hinweis in Fehlerfarbe mit Satz, Servertext und „Erneut laden“ statt
 * eines nackten Texts.
 */
export const loadError = (err, retry) =>
  h(
    'div.notice.settings-error',
    { role: 'alert' },
    icon('alert'),
    h('div.grow', h('b', tr('Konnte nicht geladen werden.')), err?.message ? h('div.small', err.message) : null),
    retry ? h('button.small', { type: 'button', onclick: retry }, tr('Erneut laden')) : null,
  );

/** Deutliche Leiste über einem ganz gesperrten Formular (Spielleitung sieht die Werte, ändert sie aber nicht). */
export const lockedNotice = (text) => h('div.notice.notice-locked', { role: 'note' }, icon('lock'), h('div', text));

/** Alle Eingaben in el sperren: Die Spielleitung sieht die Werte, ändert sie aber nicht. */
export function lockInputs(el) {
  for (const x of el.querySelectorAll('input, select, textarea, button')) x.disabled = true;
}

// --- Kiosks aus der Zeit ohne Anmeldung (nach dem ersten Konto einmal bestätigen) ---------------------------------

const when = (ts, locale) => (ts ? new Date(ts).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }) : tr('nie'));

/** Kiosks, die sich vor dem ersten Konto gemeldet haben und noch auf die Bestätigung warten (nur für Admins). */
export const loadPendingKiosks = () => api('GET', '/api/kiosks-pending').catch(() => []);

/**
 * Karte „Diese Geräte freigeben?“: Name, vom Gerät gemeldete Adresse, tatsächliche Absenderadresse, zuletzt gesehen;
 * Freigeben je Gerät oder alle, „Keins/Übrige nicht freigeben“ verwirft die Liste. onDone(): Liste ist erledigt (alle
 * bearbeitet oder verworfen). later: Ziel für „Später entscheiden“ (Anmeldeseite; die Startseite fragt dann erneut).
 * locale: Datumsformat, plain: ohne eigenen Kartenrahmen (innerhalb einer anderen Karte).
 */
export function pendingKiosksCard(list, { onDone = () => {}, locale, plain = false, later = null } = {}) {
  let items = [...list];
  let approved = 0;
  const el = h(plain ? 'section.pending-kiosks' : 'section.card.pending-kiosks');
  const status = h('div.small.pending-status', { role: 'status', 'aria-live': 'polite' });
  const say = (text, ok) => {
    status.textContent = text;
    status.classList.toggle('ok', !!ok);
  };
  const finish = () => {
    el.remove();
    onDone();
  };
  const approve = async (ids) => {
    let last = null;
    const done = [];
    say('');
    for (const id of ids) {
      try {
        last = await api('POST', `/api/kiosks-pending/${encodeURIComponent(id)}`);
        done.push(items.find((k) => k.id === id)?.name || id);
      } catch (err) {
        say(err.message);
      }
      items = items.filter((k) => k.id !== id);
    }
    approved += done.length;
    if (last?.pending) items = last.pending;
    if (!items.length) {
      // Liste auf dem Server leeren (falls dort noch Einträge stehen, die hier nicht mehr angezeigt wurden)
      await api('DELETE', '/api/kiosks-pending').catch(() => {});
      if (done.length) toast(done.length === 1 ? tr('„{name}“ freigegeben', { name: done[0] }) : tr('{n} Geräte freigegeben', { n: done.length }));
      return finish();
    }
    render();
    if (done.length) say(done.length === 1 ? tr('„{name}“ freigegeben', { name: done[0] }) : tr('{n} Geräte freigegeben', { n: done.length }), true);
  };
  const dismiss = async () => {
    await api('DELETE', '/api/kiosks-pending').catch(() => {});
    finish();
  };
  // Adresse: was das Gerät selbst meldet (kann erfunden sein) und von wo die Meldung tatsächlich kam
  const addr = (k) => {
    const reported = [k.ip, k.hostname].filter(Boolean).join(', ');
    const parts = [];
    if (reported) parts.push(tr('vom Gerät gemeldet: {what}', { what: reported }));
    if (k.from) parts.push(tr('gesendet von {ip}', { ip: k.from }));
    return parts.join(' · ');
  };
  const differs = (k) => k.from && k.ip && k.from !== k.ip;
  const render = () => {
    el.replaceChildren(
      h('h2', { style: { marginTop: 0 } }, tr('Diese Geräte freigeben?')),
      h('p.small.muted', tr('Diese Kiosks haben sich gemeldet, bevor es ein Konto gab. Damals konnte sich jeder im Netz als Kiosk eintragen – gib nur Geräte frei, die du kennst. Nicht freigegebene zeigen wie gewohnt ihren QR-Code zum Koppeln.')),
      h(
        'div.pending-list',
        items.map((k) =>
          h(
            'div.pending-item',
            h(
              'div.grow',
              h('b', k.name),
              addr(k) ? h('div.small.muted', addr(k)) : null,
              differs(k) ? h('div.small.pending-warn', icon('alert'), tr('Die Meldung kam von einer anderen Adresse, als das Gerät angibt.')) : null,
              h('div.small.muted', [tr('zuletzt gesehen {when}', { when: when(k.lastSeen, locale) }), k.online ? tr('online') : null].filter(Boolean).join(' · ')),
            ),
            h('button.small', { onclick: () => approve([k.id]) }, icon('check'), tr(' Freigeben')),
          ),
        ),
      ),
      status,
      h(
        'div.pending-actions',
        items.length > 1 ? h('button.small', { onclick: () => approve(items.map((k) => k.id)) }, icon('check'), tr(' Alle freigeben')) : null,
        h('button.small', { onclick: dismiss, title: tr('Die übrigen Geräte bleiben gesperrt und zeigen ihren QR-Code') }, approved ? tr('Übrige nicht freigeben') : tr('Keins freigeben')),
        later ? h('a.btn.small', { href: later, title: tr('Die Startseite fragt beim nächsten Mal erneut') }, tr('Später entscheiden')) : null,
      ),
    );
  };
  render();
  return el;
}
