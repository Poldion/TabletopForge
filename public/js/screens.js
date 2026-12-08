// Bereich „Bildschirme“: Spieltisch und Spieler-Display an einer Stelle steuern.
import { h, fill, byOrder, bindInput, toast, api, confirm2 } from './util.js';
import { icon } from './icons.js';
import { createKioskAdmin } from './kiosk-admin.js';
import { createWledCard } from './wled-admin.js';
import { putOnTable } from './table-view.js';
import { tr } from './i18n.js';
import { t } from './i18n.js';

export const LAYOUTS = {
  full: tr('Karte + Seitenpanel (ein Gerät)'),
  map: tr('Nur Karte (z.B. kleines Tablet)'),
  panel: tr('Nur Panel – reine DM-Anzeige (Initiative, Kreaturen, Notizen …)'),
  panels: tr('Begleit-Instanz: zwei Panels nebeneinander (zweites Gerät)'),
};

/** Kurzbeschreibung, was gerade auf dem Spieler-Display läuft. */
export function playerSummary(st) {
  const p = st.display.player;
  switch (p.mode) {
    case 'image':
      return st.assets[p.assetId]?.name || tr('Bild');
    case 'map':
      return tr('Karte „{x}“', { x: st.maps[p.mapId]?.name || '?' });
    case 'lore':
      return tr('Lore „{x}“', { x: st.lore[p.loreId]?.title || '?' });
    case 'text':
      return tr('Text');
    default:
      return tr('leer');
  }
}

export function tableSummary(st) {
  const t = st.display.table;
  if (!t.mapId || !st.maps[t.mapId]) return tr('keine Karte');
  return `${st.maps[t.mapId].name}${t.blackout ? tr(' (verdunkelt)') : ''}`;
}

/** Zeile mit Link: Öffnen, Adresse, Kopieren (und weitere Knöpfe, z.B. QR-Code). */
function linkRow(path, label, ...extra) {
  const url = location.origin + path;
  return h(
    'div.row',
    { style: { marginTop: '6px' } },
    h('a.btn.small.primary', { href: path, target: '_blank' }, icon('external'), ' ', label),
    h('code.small', { style: { flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, url),
    h('button.small', {
      onclick: async () => {
        try {
          await navigator.clipboard.writeText(url);
          toast(tr('Adresse kopiert'));
        } catch {
          prompt(tr('Adresse kopieren:'), url);
        }
      },
    }, icon('copy'), tr(' Kopieren')),
    ...extra,
  );
}

/**
 * „Folgt mir“-Links: Spieltisch bzw. Spieler-Display zeigen damit immer die Kampagne, die du (dein Konto) gerade in der
 * Spielleitung geöffnet hast – öffnest du eine andere, wechseln sie mit. Baut sich auf, sobald der Server antwortet.
 * compact: nur die beiden Adressen (Einstellungen der Kampagne); sonst mit QR-Code, Erklärung und „Neue Links“.
 * sync: hält „Zeigt gerade“ aktuell (Wechsel in einem anderen Tab oder auf einem anderen Gerät).
 */
export function followLinks({ compact = false, sync = null } = {}) {
  const el = h('div');
  let info = null;
  let failed = false;
  let qrFor = null; // 'table' | 'player': aufgeklappter QR-Code
  const path = (page) => `/${page}.html?follow=${encodeURIComponent(info.token)}`;
  const render = () => {
    if (!info) return fill(el, failed ? h('p.small.muted', tr('„Folgt mir“-Links sind gerade nicht verfügbar.')) : null);
    if (compact) {
      const rows = [
        ['table', tr('Spieltisch – folgt mir')],
        ['player', tr('Spieler-Display – folgt mir')],
      ];
      return fill(el, rows.map(([page, label]) => h('div.row', h('span', { style: { width: '220px' } }, label), h('a', { href: path(page), target: '_blank' }, location.origin + path(page)))));
    }
    const qrButton = (page) => h('button.small', { class: qrFor === page ? 'active' : '', title: tr('QR-Code zum Öffnen auf einem Tablet oder Handy'), onclick: () => ((qrFor = qrFor === page ? null : page), render()) }, tr('QR-Code'));
    const renew = async () => {
      if (!(await confirm2(tr('Neue „folgt mir“-Links erzeugen? Die bisherigen gelten dann sofort nicht mehr – Anzeigen, die sie nutzen, brauchen den neuen Link. Kiosk-Geräte, die dir folgen, übernehmen ihn von selbst.')))) return;
      try {
        info = await api('POST', '/api/follow/renew');
        subscribe();
        render();
        toast(tr('Neue Links erzeugt'));
      } catch (err) {
        toast(err.message);
      }
    };
    fill(
      el,
      h('p.small.muted', tr('Diese Links zeigen immer die Kampagne, die du gerade in der Spielleitung geöffnet hast – öffnest du eine andere, wechseln die Anzeigen mit. Ideal für fest eingerichtete Bildschirme.')),
      [
        ['table', tr('Spieltisch (liegender TV)')],
        ['player', tr('Spieler-Display')],
      ].map(([page, label]) => [h('div.small', { style: { marginTop: '10px' } }, label), linkRow(path(page), tr('Öffnen'), qrButton(page))]),
      qrFor
        ? h(
            'div.rules-access',
            h('img.rules-access-qr', { src: `/api/follow/qr.svg?page=${qrFor}&t=${encodeURIComponent(info.token)}`, alt: tr('QR-Code') }),
            h('div.small.muted', { style: { flex: 1, minWidth: '160px' } }, tr('Mit dem Gerät scannen, das die Anzeige zeigen soll (z.B. ein Tablet als Spieler-Display).')),
          )
        : null,
      h(
        'div.small',
        { style: { marginTop: '8px' } },
        info.state === 'ok' ? tr('Zeigt gerade: {campaign}', { campaign: info.campaign }) : tr('Zeigt gerade nichts – die Anzeigen warten, bis eine Kampagne geöffnet wird.'),
      ),
      h(
        'p.small.muted',
        info.open
          ? tr('Ohne Konten gibt es einen gemeinsamen Link: Er folgt der Kampagne, die zuletzt jemand in der Spielleitung geöffnet hat.')
          : tr('Links deines Kontos „{name}“. Ein neues Gerät muss trotzdem einmal per QR-Code freigegeben werden.', { name: info.account || '' }),
      ),
      h('div.row', h('button.small', { onclick: renew, title: tr('Bisherige „folgt mir“-Links ungültig machen') }, icon('rotateRight'), tr(' Neue Links erzeugen'))),
    );
  };
  // „Zeigt gerade“ live: der Socket dieser Seite meldet sich wie eine Anzeige für Wechsel an
  const onTarget = (r) => {
    if (!el.isConnected) return sync.socket.off('follow-target', onTarget);
    if (!info || r.state === 'unknown') return;
    Object.assign(info, { state: r.state, campaignId: r.campaignId, campaign: r.campaign });
    render();
  };
  const subscribe = () => {
    if (!sync || !info) return;
    sync.socket.off('follow-target', onTarget).on('follow-target', onTarget);
    sync.socket.emit('follow', info.token, onTarget);
  };
  // Nach einer Wiederverbindung neu anmelden (der Server kennt die alte Verbindung nicht mehr)
  const onConnect = () => (el.isConnected ? subscribe() : sync.socket.off('connect', onConnect));
  sync?.socket.on('connect', onConnect);
  api('GET', '/api/follow')
    .then((r) => {
      info = r;
      subscribe();
    })
    .catch(() => (failed = true))
    .finally(render);
  return el;
}

/**
 * @param {{ sync: import('./sync.js').Sync, cid: string, getLayout: () => string, setLayout: (l: string) => void, centerTv: () => void }} ctx
 */
export function createScreensView({ sync, cid, getLayout, setLayout, centerTv }) {
  const S = () => sync.state;
  const el = h('div.scroll', { style: { width: '100%' } });
  const kioskAdmin = createKioskAdmin(sync, cid);
  const wledCard = createWledCard(sync);
  const text = h('textarea', { rows: 5, placeholder: tr('Vorlesetext, Inschrift, Brief … (Markdown)') });
  bindInput(text, () => S().display.player.text, (v) => sync.set(['display', 'player', 'text'], v), { debounceMs: 300 });

  const link = linkRow;
  // Bleibt beim Neuaufbau der Seite erhalten (lädt einmal vom Server)
  const follow = followLinks({ sync });

  const statusDot = (on) => h('span.status-dot', { class: on ? 'on' : '' });

  const render = () => {
    if (el.contains(document.activeElement) && document.activeElement.matches('input:not([type=checkbox]):not([type=range]), textarea')) return;
    const st = S();
    const t = st.display.table;
    const p = st.display.player;
    const presence = sync.presence || {};
    const mapOptions = (sel) => [h('option', { value: '' }, tr('– keine –')), ...byOrder(st.maps).map((m) => h('option', { value: m.id, selected: m.id === sel }, m.name))];
    const layoutSel = h('select', ...Object.entries(LAYOUTS).map(([v, l]) => h('option', { value: v, selected: v === getLayout() }, l)));
    layoutSel.addEventListener('change', () => setLayout(layoutSel.value));

    el.replaceChildren(
      h(
        'div.page',
        h('h2', icon('monitor'), tr(' Bildschirme')),
        h('p.muted', tr('Hier steuerst du, was auf dem Spieltisch und dem Spieler-Display zu sehen ist. Beim Spielen geht das auch direkt über die Leiste unten auf der Karte.')),

        h(
          'div.screens',
          h(
            'div.card',
            h('h3.row', statusDot(presence.table > 0), tr('Spieltisch (liegender TV)')),
            h('div.small.muted', presence.table > 0 ? tr('verbunden · zeigt: {tableSummary}', { tableSummary: tableSummary(st) }) : tr('nicht verbunden – Adresse unten im Browser des TVs öffnen')),
            h('label', tr('Karte auf dem Tisch')),
            h('select', {
              onchange: (e) => {
                const m = st.maps[e.target.value];
                putOnTable(sync, m ? m.id : null, m ? { blackout: false } : {});
              },
            }, mapOptions(t.mapId)),
            h(
              'div.row',
              { style: { marginTop: '10px' } },
              h('button', { class: t.blackout ? 'active' : '', onclick: () => sync.set(['display', 'table', 'blackout'], !t.blackout) }, t.blackout ? [icon('sun'), tr(' Wieder einblenden')] : [icon('moon'), tr(' Verdunkeln')]),
              h('button', { class: t.fit ? 'active' : '', onclick: () => sync.set(['display', 'table', 'fit'], !t.fit) }, t.fit ? [icon('check'), tr(' Ganze Karte')] : tr('Ganze Karte zeigen')),
              h('button', { onclick: centerTv }, icon('crosshair'), tr(' Auf meine Ansicht zentrieren')),
            ),
            // Verdunkeln: Pausenbildschirm mit Sprüchen oder eigener Nachricht statt schwarzem Bild
            h(
              'div.row',
              { style: { marginTop: '8px', gap: '6px' } },
              h('label.inline', h('input', { type: 'checkbox', checked: t.pauseScreen !== false, onchange: (e) => sync.set(['display', 'table', 'pauseScreen'], e.target.checked) }), tr('Beim Verdunkeln Pausenbildschirm zeigen')),
              h('input', {
                value: t.pauseText || '',
                placeholder: tr('Eigene Nachricht – leer = wechselnde Sprüche'),
                style: { flex: 1, minWidth: '180px' },
                title: tr('Erscheint auf dem verdunkelten Tisch, z.B. „5 Minuten Pause – Pizza ist da!“'),
                onchange: (e) => sync.set(['display', 'table', 'pauseText'], e.target.value.trim()),
              }),
            ),
            h(
              'div.row',
              { style: { marginTop: '10px' } },
              h('span.small.muted', tr('Zoom')),
              h('input', { type: 'range', min: 0.1, max: 4, step: 0.05, value: t.zoom || 1, disabled: t.fit, style: { flex: 1 }, oninput: (e) => sync.set(['display', 'table', 'zoom'], Number(e.target.value)) }),
              h('button.small', { disabled: t.fit, onclick: () => sync.set(['display', 'table', 'zoom'], 1), title: tr('Maßstabsgetreu: 1 Feld = 1 Zoll') }, '1:1'),
            ),
            (t.zoom || 1) !== 1 && !t.fit ? h('div.small', { style: { color: '#e0a030' } }, tr('Achtung: Bei Zoom ≠ 1:1 sind die Felder nicht 1″ groß.')) : null,
            // Darstellung: flüssig (60 Bilder/s, Nebel folgt dem Pinsel) oder sparsam für schwache Geräte (Pi Zero)
            h(
              'div.row',
              { style: { marginTop: '10px' } },
              h('span.small.muted', tr('Darstellung')),
              h(
                'select',
                {
                  title: tr('Automatisch: Kiosk-Geräte je nach Hardware (Pi Zero sparsam), alle anderen Anzeigen flüssig'),
                  onchange: (e) => sync.set(['display', 'table', 'perf'], e.target.value === 'auto' ? null : e.target.value),
                },
                ['auto', 'high', 'low'].map((v) =>
                  h('option', { value: v, selected: (t.perf || 'auto') === v }, { auto: tr('Automatisch'), high: tr('Flüssig'), low: tr('Sparsam (schwache Geräte)') }[v]),
                ),
              ),
            ),
            link(`/table.html?c=${cid}`, tr('Tischanzeige öffnen')),
            h('div.row', { style: { marginTop: '8px' } }, h('a.btn.small', { href: '/settings.html', target: '_blank' }, icon('settings'), tr(' TV-Kalibrierung (Größe, Auflösung, Drehung)'))),
          ),

          h(
            'div.card',
            h('h3.row', statusDot(presence.player > 0), tr('Spieler-Display')),
            h('div.small.muted', presence.player > 0 ? tr('verbunden · zeigt: {playerSummary}', { playerSummary: playerSummary(st) }) : tr('nicht verbunden · würde zeigen: {playerSummary}', { playerSummary: playerSummary(st) })),
            h(
              'div.row',
              { style: { marginTop: '10px' } },
              h('button', { class: p.mode === 'blank' ? 'active' : '', onclick: () => sync.merge(['display', 'player'], { mode: 'blank' }) }, tr('Leer')),
              h('button', { class: p.mode === 'text' ? 'active' : '', onclick: () => sync.merge(['display', 'player'], { mode: 'text' }) }, tr('Text unten zeigen')),
            ),
            h('label', tr('Karte zeigen')),
            h('select', { onchange: (e) => e.target.value && sync.merge(['display', 'player'], { mode: 'map', mapId: e.target.value }) }, mapOptions(p.mode === 'map' ? p.mapId : '')),
            h('label', tr('Text für das Spieler-Display')),
            text,
            h('div.small.muted', tr('Bilder und Lore zeigst du am schnellsten im Spiel über das Karten-Panel.')),
            link(`/player.html?c=${cid}`, tr('Spieler-Display öffnen')),
          ),

          h('div.card', h('h3', icon('user'), tr(' Folgt mir')), follow),

          h(
            'div.card',
            h('h3', tr('Dieses Gerät')),
            h('label', tr('Aufteilung beim Spielen')),
            layoutSel,
            h('p.small.muted', tr('Mit „Begleit-Instanz“ nutzt du ein zweites Gerät (z.B. Tablet neben dem Laptop) für Initiative und Notizen – alles bleibt synchron.')),
            link(`/dm.html?c=${cid}`, tr('Spielleitung auf weiterem Gerät öffnen')),
            link(`/dm.html?c=${cid}&layout=panel`, tr('Reine DM-Anzeige (nur Panel) öffnen')),
          ),
        ),
        h('h3.section-title', icon('monitor'), tr(' Kiosk-Geräte (z.B. Raspberry Pi am Tisch)')),
        kioskAdmin.el,
        h('h3.section-title', icon('bulb'), tr(' LED-Beleuchtung')),
        wledCard,
      ),
    );
    text.value = S().display.player.text || '';
  };

  render();
  sync.onStatus(() => el.isConnected && render());
  return { el, refresh: render };
}
