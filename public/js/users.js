// Konten als Bausteine der Einstellungen (früher eigene Seite „Benutzer & Geräte“, users.html): eigenes Passwort (Mein
// Konto), Konten und Rollen (System, nur Admins). Freigegebene Anzeigen stehen in der Geräteliste (device-list.js).
// onChange(): nach einer Änderung neu aufbauen (der Bereich lädt dann frisch vom Server).
import { h, api, toast, prompt2, confirm2 } from './util.js';
import { icon } from './icons.js';
import { tr, locale } from './i18n.js';

const when = (t) => (t ? new Date(t).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }) : '–');
const card = (title, ...children) => h('section.card', h('h3', { style: { marginTop: 0 } }, title), ...children);
// Rollennamen kommen deutsch vom Server (ROLES in server/auth.js) – hier übersetzen
export const roleName = (st, role) => tr(st.roles?.[role] || role);

async function guarded(fn, ok, onChange) {
  try {
    await fn();
    if (ok) toast(ok);
    onChange?.();
  } catch (err) {
    toast(err.message);
  }
}

/** Mein Konto: angemeldet als …, Passwort ändern. */
export function ownAccountCard(st, { onChange = null } = {}) {
  const old = h('input', { type: 'password', placeholder: tr('Bisheriges Passwort'), autocomplete: 'current-password', required: true });
  const pw = h('input', { type: 'password', placeholder: tr('Neues Passwort (mind. 8 Zeichen)'), autocomplete: 'new-password', minlength: 8, required: true });
  // Felder mit sichtbarer Beschriftung (der Platzhalter verschwindet beim Tippen und wird am Handy abgeschnitten)
  const lab = (text, input) => h('label.acc-field', h('span.small.muted', text), input);
  const form = h('form.acc-form.acc-form-labeled', lab(tr('Bisheriges Passwort'), old), lab(tr('Neues Passwort (mind. 8 Zeichen)'), pw), h('button', { type: 'submit' }, tr('Passwort ändern')));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    guarded(() => api('POST', '/api/auth/password', { oldPassword: old.value, newPassword: pw.value }), tr('Passwort geändert – andere Sitzungen wurden abgemeldet'), onChange);
  });
  return card(tr('Passwort'), form);
}

/** „Angemeldet als …“ – steht im Bereich „Mein Konto“ über den Karten. */
export const signedInLine = (st) => h('p.settings-signed-in', icon('user'), ' ', tr('Angemeldet als '), h('b', st.me.name), ` (${roleName(st, st.me.role)})`);

/** Konten und Rollen (nur Admins: GET /api/users ist sonst gesperrt). */
export async function usersCard(st, { onChange = null } = {}) {
  const users = await api('GET', '/api/users');
  const roleSel = (value, onchange) => h('select', { onchange }, ...Object.keys(st.roles).map((k) => h('option', { value: k, selected: k === value }, roleName(st, k))));
  const list = users.map((u) =>
    h(
      'div.acc-item',
      h('div.grow', h('b', u.name), h('div.small.muted', tr('angelegt {when} · zuletzt angemeldet {when2}', { when: when(u.createdAt), when2: when(u.lastLogin) }))),
      roleSel(u.role, (e) => guarded(() => api('PUT', `/api/users/${u.id}`, { role: e.target.value }), tr('Rolle geändert'), onChange)),
      h('button.small', {
        onclick: async () => {
          const pw = await prompt2(tr('Neues Passwort für {name} (mind. 8 Zeichen)', { name: u.name }), '', { ok: tr('Passwort setzen') });
          if (pw) guarded(() => api('PUT', `/api/users/${u.id}`, { password: pw }), tr('Passwort gesetzt – das Konto wurde überall abgemeldet'), onChange);
        },
      }, tr('Passwort setzen')),
      u.name === st.me.name ? null : h('button.small.danger', { title: tr('Konto löschen'), 'aria-label': tr('Konto löschen'), onclick: async () => (await confirm2(tr('Konto „{name}“ löschen?', { name: u.name }), { ok: tr('Löschen'), danger: true })) && guarded(() => api('DELETE', `/api/users/${u.id}`), tr('Konto gelöscht'), onChange) }, icon('trash')),
    ),
  );
  const name = h('input', { placeholder: tr('Name'), required: true, maxlength: 40, autocomplete: 'off' });
  const pw = h('input', { type: 'password', placeholder: tr('Passwort (mind. 8 Zeichen)'), minlength: 8, required: true, autocomplete: 'new-password' });
  const role = roleSel('dm');
  const form = h('form.acc-form', name, pw, role, h('button.primary', { type: 'submit' }, icon('plus'), tr(' Konto anlegen')));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    guarded(() => api('POST', '/api/users', { name: name.value, password: pw.value, role: role.value }), tr('Konto angelegt'), onChange);
  });
  return card(
    tr('Benutzer & Rollen'),
    h('p.small.muted', tr('Spielleitung: Kampagnen vorbereiten und spielen, Anzeigen bedienen (was sie zeigen, neu laden, LED-Stimmung, Regel-Code). Admin: zusätzlich Konten, Dienste und Technik – Anzeigen freigeben, Kiosk-Geräte und Updates, Spieltisch-Maße, LED-Streifen, Regelseite einrichten.')),
    h('div.acc-list', list),
    form,
  );
}
