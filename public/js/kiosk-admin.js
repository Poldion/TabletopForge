// Kiosk-Geräte zum Bedienen unter „Anzeigen“ der Kampagne: was ein Gerät zeigt, neu laden, Browser bzw. Gerät neu
// starten. Eingerichtet wird in der gemeinsamen Geräteliste unter Einstellungen › Anzeigen & Geräte (device-list.js) –
// die Helfer (Auswahl „Zeigt“, Befehle) kommen von dort.
import { h, fill, api, toast, confirm2 } from './util.js';
import { icon } from './icons.js';
import { tr } from './i18n.js';
import { showsControls, kioskCommand, commandLabel, ago } from './device-list.js';

/**
 * sync: Verbindung mit .socket (Meldung „kiosks“), cid: offene Kampagne (für „Diese Kampagne“, sonst null).
 * Liefert { el, refresh }. (Die Option compact stammt aus der Zeit, als hier auch eingerichtet wurde; es gibt nur noch
 * die kompakte Form.)
 */
export function createKioskAdmin(sync, cid) {
  const el = h('div');
  let kiosks = [];
  let campaigns = [];
  let followTargets = []; // wem ein Kiosk folgen kann: Konten (ohne Konten: das gemeinsame Ziel „*“)

  const put = async (id, body) => {
    try {
      await api('PUT', `/api/kiosks/${id}`, body);
    } catch (err) {
      toast(err.message);
    }
    await load();
  };

  const card = (k) => {
    const { row, info } = showsControls(k, { campaigns, followTargets, cid, put });
    return h(
      'div.card.kiosk-card',
      h('div.row', h('span.status-dot', { class: k.online ? 'on' : '' }), h('b', k.name), h('span.small.muted', k.online ? tr('online') : tr('offline · {ago}', { ago: ago(k.lastSeen) }))),
      k.paired === false ? h('div.small', { style: { color: 'var(--accent)', margin: '4px 0' } }, tr('Noch nicht freigegeben – unter Einstellungen › Anzeigen & Geräte.')) : null,
      row,
      info,
      h(
        'div.row',
        { style: { marginTop: '8px' } },
        h('button.small', { type: 'button', onclick: () => kioskCommand(k.id, 'reload', tr('Anzeige wird neu geladen')) }, icon('rotateRight'), tr(' Neu laden')),
        h('button.small', { type: 'button', onclick: () => kioskCommand(k.id, 'restart-browser', tr('Browser wird neu gestartet')) }, icon('monitor'), tr(' Browser neu starten')),
        h('button.small', { type: 'button', onclick: async () => (await confirm2(tr('„{name}“ neu starten?', { name: k.name }), { ok: tr('Neu starten') })) && kioskCommand(k.id, 'reboot', tr('Gerät startet neu')) }, icon('rotateLeft'), tr(' Gerät neu starten')),
      ),
      k.pendingCommands.length ? h('div.small.muted', tr('Ausstehend: {join}', { join: k.pendingCommands.map(commandLabel).join(', ') })) : null,
    );
  };

  const render = () => {
    // Nicht neu aufbauen, solange eine Auswahl offen ist
    if (el.contains(document.activeElement) && document.activeElement.matches('input, select')) return;
    fill(el, kiosks.length ? kiosks.map(card) : h('p.small.muted', tr('Keine Kiosk-Geräte. Einrichten unter Einstellungen › Anzeigen & Geräte.')));
  };

  const load = async () => {
    try {
      [kiosks, campaigns, followTargets] = await Promise.all([api('GET', '/api/kiosks'), api('GET', '/api/campaigns'), api('GET', '/api/follow/targets').catch(() => [])]);
      render();
    } catch {
      /* Server kurz nicht erreichbar */
    }
  };

  sync.socket.on('kiosks', () => el.isConnected && load());
  const timer = setInterval(() => (el.isConnected ? load() : clearInterval(timer)), 15000);
  load();
  return { el, refresh: render };
}
