// Chip „Anzeigen“ in der Kopfzeile der Spielleitung: zwei Punkte (Spieltisch, Spieler-Display) zeigen, ob die Anzeigen
// verbunden sind. Ein Tipp öffnet ein Schnellmenü – das Spiel bzw. die aktuelle Seite bleibt offen (früher sprang der
// Chip nach „Bildschirme“): was Spieltisch und Spieler-Display zeigen, Verdunkeln, Kiosk-Geräte neu laden, Links und
// QR-Codes. Mehr unter „Anzeigen“ (Seitenleiste), eingerichtet wird unter Einstellungen › Anzeigen & Geräte.
// „Anzeigen festhalten“ (Frage 9): Die „Folgt mir“-Anzeigen des Kontos (ohne Konten die gemeinsamen, dazu Kiosks, die
// ihm folgen) bleiben bei ihrer Kampagne, auch wenn eine andere geöffnet oder angeklickt wird. Der Zustand liegt auf
// dem Server (follow.js) und gilt auf allen Geräten des Kontos; am Chip zeigt ihn ein Schloss.
import { h, byOrder, api, toast } from './util.js';
import { icon } from './icons.js';
import { tr } from './i18n.js';
import { popover } from './topbar.js';
import { putOnTable } from './table-view.js';
import { playerSummary, tableSummary, followLinks } from './screens.js';
import { openSettings } from './settings-center.js';
import { holdState, setHold as postHold } from './follow-state.js';

/** Zustand der beiden Punkte (ohne DOM, zum Testen): verbunden = mindestens eine Anzeige dieser Art online. */
export function displayDots(presence = {}) {
  return { table: (presence.table || 0) > 0, player: (presence.player || 0) > 0 };
}


/**
 * @param {{ sync: import('./sync.js').Sync, cid: string, go: (route: string) => void }} ctx
 * Liefert { el, refresh } – refresh() nach jeder Änderung (Kopfzeile) aktualisiert Punkte und offenes Menü.
 */
export function displaysChip({ sync, cid, go }) {
  const S = () => sync.state;
  const tableDot = h('span.status-dot');
  const playerDot = h('span.status-dot');
  // Schloss: „Anzeigen festhalten“ ist an (auf allen Geräten des Kontos sichtbar)
  const holdMark = h('span.displays-hold', { hidden: true }, icon('lock'));
  const el = h(
    'button.status-chip.displays-chip',
    { type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' },
    h('span.displays-dots', tableDot, playerDot),
    icon('monitor'),
    h('span.chip-label', tr('Anzeigen')),
    holdMark,
  );
  let menu = null;
  let kiosks = null; // Kiosk-Geräte (beim Öffnen geladen)
  let followOpen = false;
  let follow = null; // „Folgt mir“-Links (bleiben beim Neuaufbau erhalten)
  let followState = null; // { held, state, campaignId, campaign } (GET /api/follow, Meldung „follow-state“)
  let holdBusy = false;

  const loadFollow = async () => {
    try {
      followState = await api('GET', '/api/follow');
    } catch {
      followState = null; // z.B. Konto ohne „Folgt mir“ – dann gibt es den Schalter nicht
    }
    refresh();
  };
  /** Festhalten ein/aus; campaignId: zugleich diese Kampagne zeigen („Hierher holen“, beim Ausschalten: folgt wieder hier). */
  const setHold = async (held, campaignId = null) => {
    if (holdBusy) return;
    holdBusy = true;
    try {
      followState = await postHold(held, campaignId);
      toast(held ? (campaignId ? tr('Die Anzeigen zeigen jetzt diese Kampagne und bleiben dabei.') : tr('Anzeigen festgehalten')) : tr('Die Anzeigen folgen wieder der geöffneten Kampagne.'));
    } catch (err) {
      toast(err.message);
    } finally {
      holdBusy = false;
      refresh();
    }
  };

  const loadKiosks = async () => {
    try {
      kiosks = await api('GET', '/api/kiosks');
    } catch {
      kiosks = [];
    }
    menu?.refresh();
  };
  const command = async (id, cmd, msg) => {
    try {
      await api('POST', `/api/kiosks/${id}/command`, { cmd });
      toast(msg);
    } catch (err) {
      toast(err.message);
    }
  };

  const mapSelect = (value, onPick, emptyLabel) => {
    const sel = h('select', { onchange: (e) => onPick(e.target.value) }, h('option', { value: '' }, emptyLabel), byOrder(S().maps).map((m) => h('option', { value: m.id, selected: m.id === value }, m.name)));
    return sel;
  };

  const build = (close) => {
    const st = S();
    const t = st.display.table;
    const p = st.display.player;
    const dots = displayDots(sync.presence || {});
    const state = (on, text) => h('div.dq-state', h('span.status-dot', { class: on ? 'on' : '' }), h('span', on ? tr('verbunden') : tr('nicht verbunden')), h('span.muted', '·'), h('span.dq-shows', text));
    const kioskRows = (kiosks || []).filter((k) => k.online);
    // Festgehalten bei einer anderen Kampagne: „Festgehalten bei …“ und „Hierher holen“ zuerst – Spieltisch und
    // Spieler-Display darunter gehören zu dieser Kampagne und wirken auf die festgehaltenen Anzeigen nicht
    const pullFirst = !!followState && holdState(followState, cid).pull;
    return [
      pullFirst ? followCard() : null,
      h(
        'section.dq-card',
        h('h4', icon('monitor'), tr(' Spieltisch')),
        state(dots.table, tr('zeigt: {x}', { x: tableSummary(st) })),
        h(
          'div.dq-row',
          h('button.small', { type: 'button', class: t.blackout ? 'active' : '', disabled: !t.mapId, onclick: () => sync.set(['display', 'table', 'blackout'], !t.blackout) }, t.blackout ? [icon('sun'), tr(' Einblenden')] : [icon('moon'), tr(' Verdunkeln')]),
          h('button.small', { type: 'button', class: t.fit ? 'active' : '', disabled: !t.mapId, onclick: () => sync.merge(['display', 'table'], { fit: !t.fit }) }, icon('maximize'), tr(' Ganze Karte')),
        ),
        h('label.dq-label', tr('Karte auf dem Spieltisch')),
        mapSelect(t.mapId, (id) => putOnTable(sync, id || null, id ? { blackout: false } : {}), tr('– keine –')),
      ),
      h(
        'section.dq-card',
        h('h4', icon('image'), tr(' Spieler-Display')),
        state(dots.player, tr('zeigt: {x}', { x: playerSummary(st) })),
        h(
          'div.dq-row',
          h('button.small', { type: 'button', class: p.mode === 'blank' ? 'active' : '', onclick: () => sync.merge(['display', 'player'], { mode: 'blank' }) }, icon('x'), tr(' Leer')),
          t.mapId ? h('button.small', { type: 'button', class: p.mode === 'map' && p.mapId === t.mapId ? 'active' : '', onclick: () => sync.merge(['display', 'player'], { mode: 'map', mapId: t.mapId, rect: null }) }, icon('map'), tr(' Karte vom Spieltisch')) : null,
        ),
        h('label.dq-label', tr('Karte auf dem Spieler-Display')),
        mapSelect(p.mode === 'map' ? p.mapId : '', (id) => sync.merge(['display', 'player'], id ? { mode: 'map', mapId: id, rect: null } : { mode: 'blank' }), tr('– keine –')),
      ),
      pullFirst ? null : followCard(),
      kioskRows.length
        ? h(
            'section.dq-card',
            h('h4', icon('monitor'), tr(' Kiosk-Geräte')),
            kioskRows.map((k) =>
              h(
                'div.dq-kiosk',
                h('span.status-dot.on'),
                h('span.dq-kiosk-name', h('b', k.name), h('span.small.muted', k.display?.mode === 'player' ? tr('Spieler-Display') : k.display?.mode === 'calibrate' ? tr('Testmuster (Kalibrierung)') : tr('Spieltisch'))),
                h('button.small', { type: 'button', title: tr('Anzeige auf „{name}“ neu laden', { name: k.name }), onclick: () => command(k.id, 'reload', tr('Anzeige wird neu geladen')) }, icon('rotateRight'), tr(' Neu laden')),
              ),
            ),
          )
        : null,
      h(
        'section.dq-card',
        h('h4', icon('external'), tr(' Links')),
        h(
          'div.dq-row',
          h('a.btn.small', { href: `/table.html?c=${encodeURIComponent(cid)}`, target: '_blank', rel: 'noopener' }, icon('monitor'), tr(' Spieltisch öffnen')),
          h('a.btn.small', { href: `/player.html?c=${encodeURIComponent(cid)}`, target: '_blank', rel: 'noopener' }, icon('image'), tr(' Spieler-Display öffnen')),
        ),
      ),
      h(
        'div.dq-foot',
        h('button.small', { type: 'button', onclick: () => (close(), go('screens')) }, icon('monitor'), tr(' Alle Anzeigen')),
        h('button.small', { type: 'button', title: tr('Spieltisch-Maße, Kiosk-Geräte, LED-Streifen und Updates in den Einstellungen'), onclick: () => (close(), openSettings('displays')) }, icon('settings'), tr(' Einrichten …')),
      ),
    ];
  };

  /** „Folgt mir“: Schalter „Anzeigen festhalten“, was die Anzeigen zeigen, „Hierher holen“, Links und QR-Codes. */
  function followCard() {
    if (!followState) return null;
    const hs = holdState(followState, cid);
    const sw = h('input', { type: 'checkbox', role: 'switch', checked: hs.held, disabled: holdBusy, 'aria-describedby': 'dq-hold-hint' });
    // Ausschalten in dieser Kampagne: die Anzeigen folgen sofort wieder hierher (wie beim nächsten Anklicken)
    sw.addEventListener('change', () => setHold(sw.checked, sw.checked ? null : cid));
    return h(
      'section.dq-card.dq-follow',
      h('h4', icon('pin'), tr(' „Folgt mir“-Anzeigen')),
      h('label.dq-hold', sw, h('span.dq-hold-text', h('b', tr('Anzeigen festhalten')), hs.held ? icon('lock') : null)),
      h(
        'div.dq-state',
        { id: 'dq-hold-hint' },
        h('span.dq-shows', hs.shows ? (hs.held ? tr('Festgehalten bei: {name}', { name: hs.shows }) : tr('Zeigen gerade: {name}', { name: hs.shows })) : tr('Zeigen gerade nichts – sie warten auf eine Kampagne.')),
      ),
      h('p.small.muted.dq-hold-about', hs.held ? tr('Öffnest du eine andere Kampagne, bleiben die Anzeigen, wo sie sind.') : tr('Die Anzeigen wechseln mit, wenn du eine andere Kampagne öffnest oder anklickst.')),
      hs.pull
        ? h('div.dq-row', h('button.small.primary', { type: 'button', disabled: holdBusy, title: tr('Die festgehaltenen Anzeigen zeigen ab jetzt diese Kampagne'), onclick: () => setHold(true, cid) }, icon('chevronRight'), tr(' Hierher holen')))
        : null,
      h(
        'button.small.dq-follow-toggle',
        { type: 'button', 'aria-expanded': followOpen ? 'true' : 'false', onclick: () => ((followOpen = !followOpen), menu?.refresh()) },
        icon(followOpen ? 'chevronDown' : 'chevronRight'),
        tr(' „Folgt mir“-Links und QR-Codes'),
      ),
      followOpen ? (follow ||= followLinks({ sync, hold: false })) : null,
    );
  }

  el.addEventListener('click', () => {
    menu = popover(el, build, { title: tr('Anzeigen'), cls: 'displays-menu', onClose: () => (menu = null) });
    if (menu) loadKiosks();
  });

  const refresh = () => {
    const st = S();
    const dots = displayDots(sync.presence || {});
    tableDot.classList.toggle('on', dots.table);
    playerDot.classList.toggle('on', dots.player);
    const tableText = `${tr('Spieltisch')}: ${dots.table ? tableSummary(st) : tr('nicht verbunden')}`;
    const playerText = `${tr('Spieler-Display')}: ${dots.player ? playerSummary(st) : tr('nicht verbunden')}`;
    const hs = holdState(followState, cid);
    holdMark.hidden = !hs.held;
    el.classList.toggle('held', hs.held);
    const holdText = hs.held ? (hs.shows ? tr('„Folgt mir“-Anzeigen festgehalten bei: {name}', { name: hs.shows }) : tr('„Folgt mir“-Anzeigen festgehalten')) : '';
    el.title = [tableText, playerText, holdText].filter(Boolean).join('\n');
    el.setAttribute('aria-label', [`${tr('Anzeigen')} – ${tableText} · ${playerText}`, holdText].filter(Boolean).join(' · '));
    menu?.refresh();
  };
  // Kiosk-Geräte melden sich über den Socket („kiosks“) – offene Liste aktuell halten
  sync.socket?.on?.('kiosks', () => menu && loadKiosks());
  // „Anzeigen festhalten“ und Ziel der „Folgt mir“-Anzeigen: von jedem Gerät des Kontos (Server meldet „follow-state“);
  // nach einer Wiederverbindung neu laden (Meldungen in der Zwischenzeit fehlen sonst)
  sync.socket?.on?.('follow-state', (f) => {
    followState = { ...(followState || {}), ...f };
    refresh();
  });
  sync.socket?.on?.('connect', loadFollow);
  loadFollow();
  refresh();
  return { el, refresh };
}
