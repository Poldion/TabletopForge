// Einstellungen › Mein Konto › API-Schlüssel: Schlüssel für die MCP-Schnittstelle (server/mcp.js) anlegen, benennen,
// widerrufen. Ein Schlüssel wird nur beim Anlegen einmal gezeigt (der Server kennt danach nur seinen Hash).
import { h, api, toast, confirm2, copyText } from './util.js';
import { icon } from './icons.js';
import { tr, locale } from './i18n.js';

const when = (t) => (t ? new Date(t).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }) : tr('noch nie'));

/** In die Zwischenablage; geht das nicht (kein HTTPS), den Text zum Kopieren zeigen. */
async function copy(title, text) {
  try {
    await navigator.clipboard.writeText(text);
    toast(tr('Kopiert'));
  } catch {
    await copyText(title, text);
  }
}

/** Karte „API-Schlüssel (MCP)“. */
export function apiKeysCard() {
  const url = `${location.origin}/mcp`;
  const list = h('div.api-keys', h('p.small.muted', tr('Lädt …')));
  const fresh = h('div');
  const name = h('input', { type: 'text', maxLength: 40, placeholder: tr('Name, z. B. „Sprachmodell am Laptop“'), 'aria-label': tr('Name des Schlüssels') });
  const create = h('button.primary', { type: 'button' }, icon('plus'), tr(' Schlüssel erzeugen'));

  async function load() {
    let keys;
    try {
      keys = await api('GET', '/api/account/keys');
    } catch (err) {
      list.replaceChildren(h('p.small.error', err.message));
      return;
    }
    if (!keys.length) return list.replaceChildren(h('p.small.muted', tr('Noch keine Schlüssel.')));
    list.replaceChildren(
      ...keys.map((k) =>
        h(
          'div.row.api-key',
          { style: { alignItems: 'center', gap: '8px', margin: '6px 0' } },
          h('div.grow', h('b', k.name), h('span.small.muted', ` …${k.hint}`), h('div.small.muted', tr('angelegt {when} · zuletzt benutzt {when2}', { when: when(k.createdAt), when2: when(k.lastUsed) }))),
          h(
            'button.small.danger',
            {
              type: 'button',
              onclick: async () => {
                if (!(await confirm2(tr('Schlüssel „{name}“ widerrufen? Programme, die ihn nutzen, verlieren sofort den Zugang.', { name: k.name }), { ok: tr('Widerrufen'), danger: true }))) return;
                try {
                  await api('DELETE', `/api/account/keys/${encodeURIComponent(k.id)}`);
                  toast(tr('Schlüssel widerrufen'));
                  load();
                } catch (err) {
                  toast(err.message, 4000);
                }
              },
            },
            icon('trash'),
            tr(' Widerrufen'),
          ),
        ),
      ),
    );
  }

  create.addEventListener('click', async () => {
    create.disabled = true;
    try {
      const { key, info } = await api('POST', '/api/account/keys', { name: name.value });
      name.value = '';
      const cmd = JSON.stringify({ mcpServers: { 'tabletop-forge': { type: 'http', url, headers: { Authorization: `Bearer ${key}` } } } }, null, 2);
      fresh.replaceChildren(
        h(
          'div.card.api-key-new',
          { style: { margin: '10px 0', padding: '10px' } },
          h('p', h('b', tr('Neuer Schlüssel „{name}“ – jetzt kopieren, er wird nur dieses eine Mal angezeigt:', { name: info.name }))),
          h('div.row', { style: { gap: '6px', alignItems: 'center' } }, h('code.grow', { style: { wordBreak: 'break-all' } }, key), h('button.small', { type: 'button', onclick: () => copy(tr('API-Schlüssel'), key) }, icon('copy'), tr(' Kopieren'))),
          h('p.small.muted', tr('Einstellung für MCP-Clients (z. B. in .mcp.json):')),
          h('div.row', { style: { gap: '6px', alignItems: 'center' } }, h('pre.grow.small', { style: { whiteSpace: 'pre-wrap', wordBreak: 'break-all', margin: 0 } }, cmd), h('button.small', { type: 'button', onclick: () => copy(tr('Befehl'), cmd) }, icon('copy'), tr(' Kopieren'))),
        ),
      );
      load();
    } catch (err) {
      toast(err.message, 4000);
    } finally {
      create.disabled = false;
    }
  });
  name.addEventListener('keydown', (e) => e.key === 'Enter' && create.click());
  load();

  return h(
    'section.card.settings-card',
    h('h3', { style: { marginTop: 0 } }, tr('API-Schlüssel (MCP)')),
    h('p.small.muted', tr('Mit einem API-Schlüssel können Sprachmodelle über die MCP-Schnittstelle Karten im Kartenbauer lesen und bauen – in allen Kampagnen. Sie können keine Karten löschen und nichts anderes ändern. Das Kartenbild übernimmst du danach selbst im Kartenbauer.')),
    h('div.row', { style: { gap: '6px', alignItems: 'center' } }, h('span.small', tr('Adresse:')), h('code.grow', url), h('button.small', { type: 'button', onclick: () => copy(tr('Adresse'), url) }, icon('copy'), tr(' Kopieren'))),
    fresh,
    list,
    h('div.row', { style: { gap: '6px', marginTop: '8px' } }, name, create),
    h('p.small.muted', tr('Anleitung: docs/mcp.de.md im Projekt (Werkzeuge, Beispiele, Sicherheit).')),
  );
}
