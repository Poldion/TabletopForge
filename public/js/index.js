// Startseite: Liste der Kampagnen. Oben die Kopfzeile wie überall (Zahnrad: Einstellungen, Konto, Handbuch,
// Abmelden), darunter – solange etwas fehlt – die Karte „Noch einzurichten“ (Anmeldung, Sprachmodell,
// Spieltisch-Maße). Sprache, Dienste und Spieltisch-Maße stehen in den Einstellungen.
import { $, h, clear, api, toast, prompt2 } from './util.js';
import { icon } from './icons.js';
import { tr, locale } from './i18n.js';
import { techAccess, loadPendingKiosks, pendingKiosksCard } from './tech-access.js';
import { importControl } from './backup.js';
import { authState } from './account.js';
import { mountTopbar, pickerSheet } from './topbar.js';
import { settingsHref } from './settings-center.js';
import { setupTodo, tableMeasured, SETUP_DISMISS_KEY } from './setup-todo.js';

mountTopbar($('header.topbar'));

/**
 * „Noch einzurichten“: Anmeldung (im offenen Betrieb deutlich als Warnung – darin ist der frühere große Hinweis
 * aufgegangen), Sprachmodell, Spieltisch-Maße. Erledigtes bleibt abgehakt stehen, bis alles fertig ist.
 */
function setupCard({ items, open, dismiss = () => {} }) {
  const meta = {
    login: {
      icon: 'user',
      title: open ? tr('Noch ohne Anmeldung: Jeder im Heimnetz kann alles lesen und ändern.') : tr('Anmeldung eingerichtet'),
      text: tr('Lege ein Konto an – dann brauchen Personen eine Anmeldung, Anzeigen werden per QR-Code freigegeben und Technik ändern nur Admins.'),
      detail: tr('Das betrifft alle Kampagnen, die Spieltisch-Maße, Kiosk-Geräte samt WLAN und Updates.'),
      action: [tr(' Anmeldung einrichten'), '/login.html'],
    },
    ai: {
      icon: 'sparkles',
      title: tr('Sprachmodell'),
      text: tr('Für Texte, Szenen, NSCs und Regelfragen per KI (optional).'),
      action: [tr(' Einrichten'), settingsHref('services')],
    },
    table: {
      icon: 'monitor',
      title: tr('Spieltisch-Maße'),
      text: tr('Auflösung und Größe des Fernsehers am Tisch, damit ein Feld genau 1 Zoll groß ist.'),
      action: [tr(' Eintragen'), settingsHref('displays', { sub: 'table' })],
    },
  };
  const card = h(
    'section.card.setup-todo',
    { role: 'region', 'aria-label': tr('Noch einzurichten') },
    h('h2', icon('settings'), tr('Noch einzurichten')),
    h('p.small.muted', tr('Diese Karte verschwindet, sobald alles erledigt ist. Alles Weitere unter Einstellungen (Zahnrad oben rechts).')),
    h(
      'div.setup-list',
      items.map((it) => {
        const m = meta[it.id];
        const warn = it.id === 'login' && !it.done;
        return h(
          'div.setup-item',
          { class: [it.done && 'done', warn && 'setup-warn'].filter(Boolean).join(' '), dataset: { setup: it.id } },
          h('span.setup-icon', icon(it.done ? 'check' : warn ? 'alert' : m.icon)),
          h(
            'div.setup-text',
            h('b', it.done && it.id !== 'login' ? `${m.title} ✓` : m.title),
            it.done ? null : h('span.small.muted', m.text),
            // Am Handy kompakt: die Erklärung zum offenen Betrieb hinter „Mehr“
            warn ? h('p.small.muted.notice-detail', m.detail) : null,
          ),
          it.done
            ? null
            : h(
                'div.setup-actions',
                h('a.btn.small', { class: warn ? 'primary' : '', href: m.action[1] }, icon(m.icon), m.action[0]),
                warn ? h('button.small.notice-more', { type: 'button', 'aria-expanded': 'false', onclick: (e) => (card.classList.add('expanded'), e.currentTarget.remove()) }, tr('Mehr')) : null,
                // am Handy nur als Symbol (Platz für Titel und Knopf in einer Zeile), Name im Tooltip und für Vorleser
                it.dismissable ? h('button.small.setup-dismiss', { type: 'button', title: tr('Nicht mehr erinnern (in diesem Browser)'), 'aria-label': tr('Ausblenden'), onclick: () => dismiss(it.id) }, icon('eyeOff'), h('span.setup-dismiss-label', tr('Ausblenden'))) : null,
              ),
        );
      }),
    ),
  );
  return card;
}

// Oben auf der Startseite: „Noch einzurichten“ (wer es einrichten darf) und für Admins die einmalige Rückfrage zu
// Kiosks, die sich vor dem ersten Konto gemeldet haben
async function notices() {
  const box = h('div.start-notices');
  $('main.page').prepend(box);
  const [access, st, ai, settings] = await Promise.all([
    techAccess(),
    authState().catch(() => null),
    api('GET', '/api/ai').catch(() => ({})),
    api('GET', '/api/settings').catch(() => null),
  ]);
  let dismissed = [];
  try {
    dismissed = JSON.parse(localStorage.getItem(SETUP_DISMISS_KEY) || '[]');
  } catch {
    dismissed = [];
  }
  const todo = setupTodo({ accounts: !!st?.active, admin: access.admin, aiText: !!ai?.text, tableSet: settings ? tableMeasured(settings) : true, dismissed });
  // „Ausblenden“ (Sprachmodell nicht gewünscht, Spieltisch hat genau die Vorgabemaße): in diesem Browser gemerkt
  const dismiss = (id) => {
    try {
      localStorage.setItem(SETUP_DISMISS_KEY, JSON.stringify([...new Set([...dismissed, id])]));
    } catch {
      /* Speicher nicht verfügbar: nur bis zum Neuladen */
    }
    box.querySelector('.setup-todo')?.remove();
    dismissed = [...dismissed, id];
    const next = setupTodo({ accounts: !!st?.active, admin: access.admin, aiText: !!ai?.text, tableSet: settings ? tableMeasured(settings) : true, dismissed });
    if (next.show) box.prepend(setupCard({ items: next.items, open: access.open, dismiss }));
  };
  if (todo.show) box.append(setupCard({ items: todo.items, open: access.open, dismiss }));
  if (access.open || !access.admin) return;
  const pending = await loadPendingKiosks();
  if (pending.length) box.append(pendingKiosksCard(pending, { locale }));
}
notices().catch(() => {});

/** Kampagne löschen: Namen eintippen (App-Dialog statt Browser-Fenster), sonst wird nichts gelöscht. */
async function removeCampaign(c) {
  const typed = await prompt2(tr('Zum Löschen den Namen „{name}“ eingeben. Alle Karten, Notizen und Dateien gehen verloren.', { name: c.name }), '', { ok: tr('Löschen'), danger: true, label: tr('Name der Kampagne'), placeholder: c.name.trim(), match: c.name.trim() });
  if (typed == null) return;
  if (typed !== c.name.trim()) return toast(tr('Der Name stimmt nicht – nichts gelöscht.'), 4000);
  try {
    await api('DELETE', `/api/campaigns/${encodeURIComponent(c.id)}`);
  } catch (err) {
    return toast(err.message, 5000);
  }
  toast(tr('Kampagne gelöscht'));
  load();
}

async function load() {
  const list = $('#list');
  const campaigns = await api('GET', '/api/campaigns');
  clear(list);
  if (!campaigns.length) {
    list.append(h('p.muted', tr('Noch keine Kampagnen vorhanden. Lege mit „Kampagne anlegen“ deine erste an.')));
    return;
  }
  for (const c of campaigns) {
    const q = `?c=${c.id}`;
    // Menü „…“: Einstellungen der Kampagne (auch ohne sie zu öffnen) und Löschen
    const more = h('button.campaign-more', { type: 'button', title: tr('Weitere Aktionen für „{name}“', { name: c.name }), 'aria-label': tr('Weitere Aktionen für „{name}“', { name: c.name }), 'aria-haspopup': 'menu' }, icon('more'));
    more.addEventListener('click', () =>
      pickerSheet(
        more,
        [
          {
            title: c.name,
            items: [
              { icon: 'settings', label: tr('Einstellungen'), sub: tr('Name, Anzeigen, Regeln & Kampf, BasaltNotes, Sicherung'), href: settingsHref('campaign', { campaignId: c.id }) },
              { icon: 'trash', label: tr('Kampagne löschen …'), danger: true, onclick: () => removeCampaign(c) },
            ],
          },
        ],
        { title: tr('Kampagne') },
      ),
    );
    list.append(
      h(
        'div.card.campaign',
        h('div.campaign-head', h('h2', c.name), more),
        c.description ? h('p.muted.small', c.description) : null,
        // Einzahl/Mehrzahl je Zahl (englisch „1 session“, „2 maps“)
        h('div.small.muted', [c.sessions === 1 ? tr('1 Session') : tr('{n} Sessions', { n: c.sessions }), c.maps === 1 ? tr('1 Karte') : tr('{n} Karten', { n: c.maps }), tr('zuletzt {when}', { when: new Date(c.updatedAt).toLocaleString(locale) })].join(' · ')),
        h('a.btn.primary', { href: `/dm.html${q}`, style: { width: '100%', marginTop: '12px', minHeight: '48px', fontSize: '16px' } }, icon('play'), tr(' Kampagne öffnen')),
        h(
          'div.links',
          h('a.btn.small', { href: `/table.html${q}`, target: '_blank', title: tr('Spieltisch in einem neuen Tab öffnen (Browser des Fernsehers am Tisch)') }, icon('monitor'), tr(' Spieltisch')),
          h('a.btn.small', { href: `/player.html${q}`, target: '_blank', title: tr('Spieler-Display in einem neuen Tab öffnen') }, icon('image'), tr(' Spieler-Display')),
        ),
      ),
    );
  }
}

$('#create').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('#name').value.trim();
  if (!name) return;
  const c = await api('POST', '/api/campaigns', { name });
  // Neue Kampagne: zur Übersicht mit „Erste Schritte“ (früher landete man auf der leeren Abenteuer-Liste)
  location.href = `/dm.html?c=${c.id}#overview`;
});

// Sicherung importieren (legt immer eine neue Kampagne an): Knopf neben „Kampagne anlegen“, Fortschritt darunter
const imp = importControl({ onDone: () => load().catch((err) => toast(err.message)) });
$('#create').append(imp.button);
$('#create').after(imp.status);

load().catch((err) => toast(err.message));
