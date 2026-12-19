// Inhalte der Bereiche der Einstellungen (settings-ui.js baut Rahmen, Kopf und Navigation drumherum). Die Formulare sind
// die bisherigen Bausteine – sie sind nur umgezogen: Spieltisch-Maße (settings.js mit calibration-form.js), Geräteliste
// aus Kiosks und freigegebenen Anzeigen (device-list.js), LED-Streifen (wled-admin.js), Dienste (ai-admin.js), Konten
// (users.js), Regelseite (rules-access.js), Sicherung (backup.js). Neu sind „Dieses Gerät“ (mit Darstellung als Anzeige,
// render-form.js) und die Serverwerte.
//
// ctx (von settings-ui.js): { mode: 'page'|'sheet', st: Anmeldestatus, access: { open, admin }, live: Verbindung mit
// .socket (Meldungen kiosks/wled), campaignId, campaignName(), campaignSync(): Sync der Kampagne, go(section, sub),
// refresh(): Bereich neu aufbauen }
import { h, fill, api, toast } from './util.js';
import { icon } from './icons.js';
import { tr, languageSelect } from './i18n.js';
import { lockedNotice, adminOnlyNote, loadError } from './tech-access.js';
import { logout } from './account.js';
import { LAYOUTS, readLayout, saveLayout, getFlag, setFlag, getPlace, setPlace, announcePrefs, TOOLS_COMPACT_KEY, RULER_SHARE_KEY, getRender, setRender } from './device-prefs.js';
import { renderForm } from './render-form.js';

/** Bereiche: Symbol, Titel, Geltungsbereich („Gilt für: …“), Inhalt in Kürze (Übersicht), admin = Technik. */
export const SECTION_META = {
  device: { icon: 'laptop', title: () => tr('Dieses Gerät'), scope: () => tr('nur dieser Browser'), about: () => tr('Sprache, Aufteilung beim Spielen, Werkzeugleiste, Lineal, Kartenbauer, Darstellung als Anzeige') },
  account: { icon: 'user', title: () => tr('Mein Konto'), scope: (ctx) => tr('dein Konto „{name}“', { name: ctx.st?.me?.name || '' }), about: () => tr('Passwort, „Folgt mir“-Links mit QR-Code, API-Schlüssel für Sprachmodelle (MCP), Abmelden') },
  campaign: {
    icon: 'folder',
    title: (ctx) => (ctx.campaignName() ? tr('Kampagne „{name}“', { name: ctx.campaignName() }) : tr('Kampagne')),
    scope: () => tr('diese Kampagne'),
    about: () => tr('Name, Anzeigen, Regeln & Kampf, BasaltNotes, Sicherung'),
  },
  packs: { icon: 'image', title: () => tr('Asset-Packs'), scope: () => tr('alle Kampagnen'), about: () => tr('Zusätzliche Teile für den Kartenbauer: installieren, aktualisieren, ein- und ausschalten, eigene Teile') },
  displays: { icon: 'monitor', admin: true, title: () => tr('Anzeigen & Geräte'), scope: () => tr('alle Kampagnen · nur Admins'), about: () => tr('Spieltisch-Maße, Geräte (Kiosks und freigegebene Anzeigen), Kiosk-Updates, LED-Streifen') },
  services: { icon: 'sparkles', admin: true, title: () => tr('Dienste'), scope: () => tr('alle Kampagnen · nur Admins'), about: () => tr('Sprachmodell, Bildgenerator, BasaltNotes und Regelwerk') },
  system: { icon: 'server', admin: true, title: () => tr('System'), scope: () => tr('alle Kampagnen · nur Admins'), about: () => tr('Benutzer & Rollen, Regelseite für Spieler, Anmeldung, Version und Serverwerte') },
};

const field = (label, input, hint) => h('div.settings-field', h('label', label), input, hint ? h('div.small.muted', hint) : null);
const check = (input, label, hint) => h('div.settings-check', h('label.inline', input, h('span', label)), hint ? h('div.small.muted', hint) : null);
/** Abschnitt mit Sprungmarke (sub) – Überschrift nur, wenn der Baustein keine eigene hat. */
export const group = (sub, title, ...children) => h('section.settings-group', { dataset: { sub } }, title ? h('h3.settings-group-title', title) : null, ...children);
const card = (title, ...children) => h('section.card.settings-card', title ? h('h3', { style: { marginTop: 0 } }, title) : null, ...children);
/** Laden fehlgeschlagen: Hinweis in Fehlerfarbe mit „Erneut laden“ (tech-access.js, auch für die Dienste). */
export { loadError };
/** Link zu einem anderen Bereich (im Blatt bleibt man im Blatt). */
export const goLink = (ctx, label, section, sub = null) => h('button.small.settings-link', { type: 'button', onclick: () => ctx.go(section, sub) }, label, ' ', icon('chevronRight'));

// --- Dieses Gerät ----------------------------------------------------------------------------------------------

function deviceSection(ctx) {
  const lang = languageSelect(h);
  lang.style.width = '';
  const layout = h('select', Object.entries(LAYOUTS).map(([v, l]) => h('option', { value: v, selected: v === readLayout(ctx.campaignId) }, l)));
  layout.addEventListener('change', () => {
    saveLayout(layout.value);
    announcePrefs({ layout: layout.value });
    toast(tr('Gespeichert – gilt für alle Kampagnen auf diesem Gerät.'));
  });
  const flag = (key, label, hint) => {
    const input = h('input', { type: 'checkbox', checked: getFlag(key) });
    input.addEventListener('change', () => {
      setFlag(key, input.checked);
      announcePrefs({ [key]: input.checked });
    });
    return check(input, label, hint);
  };
  const place = getPlace();
  const vary = h('input', { type: 'checkbox', checked: place.vary });
  vary.addEventListener('change', () => setPlace({ vary: vary.checked }));
  const flip = h('input', { type: 'checkbox', checked: place.flipRand });
  flip.addEventListener('change', () => setPlace({ flipRand: flip.checked }));
  const rot = h(
    'select',
    [
      ['off', tr('Fest')],
      ['slight', tr('Leicht schief')],
      ['quarter', tr('In 90°-Schritten')],
      ['free', tr('Beliebig')],
    ].map(([v, l]) => h('option', { value: v, selected: v === place.rotMode }, l)),
  );
  rot.addEventListener('change', () => setPlace({ rotMode: rot.value }));
  // Darstellung, wenn dieser Browser Spieltisch oder Spieler-Display zeigt (Frage 3: je Gerät statt je Kampagne)
  const look = renderForm({
    value: getRender(),
    auto: tr('Spieltisch flüssig, Spieler-Display sparsam'),
    onChange: (r) => {
      setRender(r);
      toast(tr('Gespeichert – gilt beim nächsten Öffnen von Spieltisch oder Spieler-Display in diesem Browser.'));
    },
  });
  return h(
    'div',
    group(
      'language',
      null,
      card(
        tr('Sprache'),
        field(tr('Sprache der Oberfläche'), lang, tr('Die Seite lädt danach neu. Spieltisch und Spieler-Display zeigen die Sprache der Kampagne (Kampagne › Anzeigen).')),
      ),
    ),
    group(
      'play',
      null,
      card(
        tr('Spielen'),
        field(tr('Aufteilung beim Spielen'), layout, tr('Gilt für alle Kampagnen auf diesem Gerät. Mit „Begleit-Instanz“ nutzt du ein zweites Gerät (z.B. Tablet neben dem Laptop) für Initiative und Notizen – alles bleibt synchron.')),
        flag(TOOLS_COMPACT_KEY, tr('Werkzeugleiste kompakt (nur Symbole)'), tr('Lässt sich beim Spielen auch mit dem Pfeil unten in der Werkzeugleiste umschalten.')),
        flag(RULER_SHARE_KEY, tr('Lineal standardmäßig den Spielern zeigen'), tr('Die Messlinie erscheint dann auch auf Spieltisch und Spieler-Display. Beim Messen jederzeit umschaltbar.')),
      ),
    ),
    group(
      'display',
      null,
      card(
        tr('Darstellung als Anzeige'),
        h('p.small.muted', tr('Gilt, wenn dieser Browser Spieltisch oder Spieler-Display zeigt (z.B. ein Fernseher mit Browser). Für Kiosks und freigegebene Anzeigen stellt ein Admin das unter Anzeigen & Geräte ein – das geht dann vor.')),
        look,
        h('div.row', { style: { marginTop: '6px' } }, goLink(ctx, tr('Anzeigen & Geräte'), 'displays', 'devices')),
      ),
    ),
    group(
      'builder',
      null,
      card(
        tr('Kartenbauer'),
        h('p.small.muted', tr('Setz-Optionen des Werkzeugs „Gegenstand“ – im Kartenbauer genauso umschaltbar.')),
        check(vary, tr('Ausführung nach jedem Setzen wechseln')),
        field(tr('Drehung beim Setzen'), rot),
        check(flip, tr('Zufällig spiegeln')),
      ),
    ),
  );
}

// --- Mein Konto ------------------------------------------------------------------------------------------------

async function accountSection(ctx) {
  const st = ctx.st;
  if (!st?.active) {
    return card(null, h('p', tr('Ohne Anmeldung gibt es keine Konten.')), goLink(ctx, tr('Anmeldung einrichten'), 'system', 'login'));
  }
  const [{ ownAccountCard, signedInLine }, { followLinks }, { apiKeysCard }] = await Promise.all([import('./users.js'), import('./screens.js'), import('./api-keys-ui.js')]);
  return h(
    'div',
    signedInLine(st),
    group('password', null, ownAccountCard(st, { onChange: ctx.refresh })),
    group('follow', null, card(tr('„Folgt mir“-Links'), followLinks({ sync: ctx.live }))),
    group('keys', null, apiKeysCard()),
    group('logout', null, card(tr('Abmelden'), h('p.small.muted', tr('Meldet dieses Gerät ab. Andere Geräte bleiben angemeldet.')), h('button', { onclick: logout }, icon('user'), tr(' Abmelden')))),
  );
}

// --- Anzeigen & Geräte -----------------------------------------------------------------------------------------

async function displaysSection(ctx) {
  const [{ calibrationSection }, { createDeviceList }, { createWledCard }] = await Promise.all([import('./settings.js'), import('./device-list.js'), import('./wled-admin.js')]);
  // EINE Geräteliste: Kiosks und freigegebene Browser-Anzeigen (ein Kiosk mit Freigabe nur einmal), dazu „Code eingeben“
  const list = createDeviceList(ctx.live, ctx.campaignId, { accounts: !!ctx.st?.active });
  // Gleichrangige Abschnitte mit derselben Überschrift (die Bausteine bringen eigene Titel mit – in den Einstellungen
  // blendet style.css sie aus) und oben eine Sprungliste, weil der Bereich lang ist
  const parts = [
    ['table', tr('Spieltisch-Maße')],
    ['devices', tr('Geräte')],
    ['updates', tr('Kiosk-Updates')],
    ['led', tr('LED-Streifen (WLED)')],
  ];
  const body = h(
    'div.settings-displays',
    jumpList(parts),
    group('table', parts[0][1], await calibrationSection()),
    // Ältere Links (#displays/kiosks) springen ebenfalls hierher
    group('devices', parts[1][1], h('span.settings-anchor', { dataset: { sub: 'kiosks' } }), list.el),
    group('updates', parts[2][1], list.updatesEl),
    group('led', parts[3][1], createWledCard(ctx.live)),
  );
  return body;
}

/** Sprungliste zu den Abschnitten eines langen Bereichs (scrollt nur, baut nichts neu auf). */
function jumpList(parts) {
  return h(
    'nav.settings-jump',
    { 'aria-label': tr('Abschnitte') },
    parts.map(([sub, label]) =>
      h('button.small.settings-jump-item', {
        type: 'button',
        onclick: (e) => e.currentTarget.closest('.settings-content')?.querySelector(`[data-sub="${sub}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }),
      }, label),
    ),
  );
}

// --- Dienste ---------------------------------------------------------------------------------------------------

async function servicesSection(ctx) {
  if (!ctx.access.admin) {
    // Spielleitung: die Einstellungen (Adressen, Schlüssel) bekommt sie nicht – nur, was eingerichtet ist
    const [ai, basalt] = await Promise.all([api('GET', '/api/ai').catch(() => ({})), api('GET', '/api/basalt').catch(() => ({}))]);
    const row = (label, on) => h('div.settings-kv', h('span', label), h('b', on ? tr('aktiv') : tr('aus')));
    return card(null, row(tr('Sprachmodell (Texte)'), ai.text), row(tr('Bildgenerator'), ai.image), row('BasaltNotes', basalt.enabled), row(tr('Regelwerk'), !!basalt.rulesVault));
  }
  const { servicesSection: build } = await import('./ai-admin.js');
  return build({
    // Offene Kampagne (Blatt): Knöpfe für KI und BasaltNotes erscheinen erst nach dem Neuladen
    onSaved: ctx.mode === 'sheet' ? () => toast(tr('Gespeichert. Lade die Seite neu, damit die Kampagne geänderte Dienste nutzt.'), 6000) : null,
  });
}

// --- System ----------------------------------------------------------------------------------------------------

async function serverCard(ctx) {
  const body = h('div', h('p.muted.small', tr('Lädt …')));
  const kv = (label, value, hint) => h('div.settings-kv', h('span', label), h('span.settings-kv-value', h('b', value), hint ? h('span.small.muted', ` ${hint}`) : null));
  const unset = tr('nicht gesetzt');
  (async () => {
    if (!ctx.access.admin) {
      const v = await api('GET', '/api/version').catch(() => null);
      return fill(body, kv(tr('Version'), v ? `v${v.version}` : '?'), h('p.small.muted', tr('Weitere Serverwerte sehen nur Admins.')));
    }
    try {
      const i = await api('GET', '/api/system/info');
      fill(
        body,
        kv(tr('Version'), `v${i.version}`, `(Node ${i.node})`),
        kv(tr('Port'), String(i.port), '(PORT)'),
        kv(tr('Datenordner'), i.dataDir, '(DATA_DIR)'),
        kv(tr('Upload-Grenze'), `${i.maxUploadMb} MB`, '(MAX_UPLOAD_MB)'),
        kv(tr('Import-Grenze für Sicherungen'), `${i.maxImportMb} MB`, '(MAX_IMPORT_MB)'),
        kv('TRUST_PROXY', i.trustProxy.value || unset, i.trustProxy.value ? '' : tr('– nur ein Proxy auf diesem Rechner')),
        i.trustProxy.warning ? h('div.small.pending-warn', icon('alert'), tr('Eine Zahl oder „true“ vertraut jedem, der den Server direkt erreicht. Besser die Adresse des Reverse-Proxys eintragen.')) : null,
        kv('ALLOWED_HOSTS', i.allowedHosts.value || unset, i.allowedHosts.active ? tr('– gilt, solange es kein Konto gibt') : tr('– ohne Wirkung, es gibt Konten')),
        kv('PUBLIC_URL', i.publicUrl || unset),
        kv(tr('Update-Schlüssel der Kiosks'), i.kioskUpdateKey ? tr('gesetzt') : unset, '(KIOSK_UPDATE_PUBKEY)'),
        h('p.small.muted', tr('Diese Werte kommen aus den Umgebungsvariablen des Servers. Ändern lassen sie sich nur dort, danach den Server neu starten.')),
      );
    } catch (err) {
      fill(body, loadError(err, ctx.refresh));
    }
  })();
  return card(tr('Version und Serverwerte'), body);
}

async function systemSection(ctx) {
  const st = ctx.st;
  let users;
  if (!st?.active) users = card(tr('Benutzer & Rollen'), h('p.small.muted', tr('Noch keine Konten. Lege unten unter „Anmeldung“ das erste an – es wird Admin.')));
  else if (!ctx.access.admin) {
    const { roleName } = await import('./users.js');
    users = card(tr('Benutzer & Rollen'), h('p', tr('Angemeldet als '), h('b', st.me.name), ` (${roleName(st, st.me.role)})`), adminOnlyNote(tr('Konten anlegen und Rollen ändern: nur Admins')));
  } else {
    const { usersCard } = await import('./users.js');
    users = await usersCard(st, { onChange: ctx.refresh }).catch((err) => card(tr('Benutzer & Rollen'), loadError(err, ctx.refresh)));
  }
  const { rulesAccessPanel } = await import('./rules-access.js');
  const rulesPanel = await rulesAccessPanel({ openNotice: false }).catch(() => null);
  const rules = card(
    tr('Regelseite für Spieler'),
    rulesPanel || [h('p.small.muted', tr('Die Regelseite gibt es, sobald unter Dienste › BasaltNotes ein Regelwerk-Vault eingetragen ist. Spieler suchen dann ohne Konto mit einem Code im Regelwerk.')), goLink(ctx, tr('Dienste'), 'services')],
    rulesPanel ? h('p.small.muted', tr('Der Code steht auch in der Kopfzeile der Kampagne (Chip „Regeln“).')) : null,
  );
  const login = st?.active
    ? card(tr('Anmeldung'), h('p.small.muted', tr('Die Anmeldung ist eingerichtet: Personen brauchen ein Konto, Anzeigen werden per QR-Code freigegeben, Technik ändern nur Admins.')))
    : card(
        tr('Anmeldung'),
        h('p', tr('Lege ein erstes Konto an, um die App zu schützen – Anzeigen werden dann per QR-Code freigegeben.')),
        h('p.small.muted', tr('Für das erste Konto brauchst du den Einrichtungscode aus dem Protokoll des Servers (oder SETUP_CODE).')),
        h('a.btn.primary', { href: `/login.html?next=${encodeURIComponent('/settings.html#system')}` }, icon('user'), tr(' Erstes Konto anlegen')),
      );
  return h('div', group('users', null, users), group('rules', null, rules), group('login', null, login), group('server', null, await serverCard(ctx)));
}

/** Inhalt eines Bereichs bauen. */
export async function buildSection(id, ctx) {
  switch (id) {
    case 'device':
      return deviceSection(ctx);
    case 'account':
      return accountSection(ctx);
    case 'campaign': {
      const { campaignSection } = await import('./settings-campaign.js');
      return campaignSection(ctx);
    }
    case 'packs': {
      const { packsSection } = await import('./packs-ui.js');
      return packsSection(ctx);
    }
    case 'displays':
      return displaysSection(ctx);
    case 'services':
      return servicesSection(ctx);
    case 'system':
      return systemSection(ctx);
    default:
      return h('div');
  }
}

/** Hinweis für Spielleitungen in Admin-Bereichen (Runde 1: Technik ändern nur Admins). */
export const lockedSectionNotice = () => {
  const n = lockedNotice(tr('Nur Admins ändern diesen Bereich – du siehst die aktuellen Werte und bedienst, was Spielleitungen dürfen.'));
  n.classList.add('settings-locked-top');
  return n;
};
