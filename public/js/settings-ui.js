// Rahmen der Einstellungen: links die Bereiche (am Handy eine Liste, die in den Bereich führt), rechts der Inhalt mit
// Kopf („Gilt für: …“) und den Hinweisen zu Rechten. Zwei Formen mit demselben Inhalt:
//  – Seite (settings.html, initSettingsPage): Bereich in der Adresse (#device, #campaign/<id> …)
//  – Blatt über der aktuellen Ansicht (dm.html, openSheet): Schließen führt genau dorthin zurück, wo man war; die Adresse
//    der Kampagne bleibt unverändert (der Zurück-Knopf des Handys schließt das Blatt).
// Einstieg für andere Teile: settings-center.js (openSettings, settingsHref).
import { $, h, fill, api } from './util.js';
import { icon } from './icons.js';
import { tr } from './i18n.js';
import { authState } from './account.js';
import { mountTopbar, socketDot, pageSearch } from './topbar.js';
import { techAccess, openModeNotice } from './tech-access.js';
import { visibleSections, parseSettingsHash, settingsHash, LEGACY_DEFAULT } from './settings-center.js';
import { SECTION_META, buildSection, lockedSectionNotice, loadError } from './settings-sections.js';
import { Sync } from './sync.js';

const narrow = () => matchMedia('(max-width: 800px), (pointer: coarse) and (max-height: 500px)').matches;

/**
 * Rahmen bauen. opts: { mode, st, access, live, campaign: () => ({ id, name }) , campaignSync(), navigate(section, sub) }.
 * Liefert { el, show(section, sub), renderNav() }.
 */
function createShell(opts) {
  const { mode, st, access } = opts;
  let cur = { section: null, sub: null };
  let token = 0;
  const nav = h('nav.settings-nav', { 'aria-label': tr('Bereiche der Einstellungen') });
  const content = h('div.settings-content');
  const main = h('div.settings-main', content);
  const el = h('div.settings-shell', { class: `mode-${mode}` }, nav, main);

  const ctx = {
    mode,
    st,
    access,
    live: opts.live,
    get campaignId() {
      return opts.campaign().id;
    },
    campaignName: () => opts.campaign().name,
    campaignSync: () => opts.campaignSync(),
    go: (section, sub = null) => opts.navigate(section, sub),
    refresh: () => show(cur.section, cur.sub, { keepScroll: true }),
  };
  const sections = () => visibleSections({ accounts: !!st?.active, campaignId: opts.campaign().id });

  function renderNav() {
    fill(
      nav,
      h('button.settings-nav-item', { type: 'button', class: !cur.section ? 'active' : '', onclick: () => opts.navigate(null) }, icon('home'), h('span.settings-nav-label', tr('Übersicht'))),
      sections().map((s) =>
        h(
          'button.settings-nav-item',
          { type: 'button', dataset: { section: s }, class: cur.section === s ? 'active' : '', 'aria-current': cur.section === s ? 'page' : null, onclick: () => opts.navigate(s) },
          icon(SECTION_META[s].icon),
          h('span.settings-nav-label', SECTION_META[s].title(ctx)),
          SECTION_META[s].admin && !access.admin ? icon('lock', { className: 'settings-nav-lock' }) : null,
        ),
      ),
    );
  }

  /** Übersicht: alle Bereiche mit Inhalt und Geltungsbereich (am Handy die Liste der Einstellungen). */
  function overview() {
    return h(
      'div.settings-overview',
      // Im Blatt steht „Einstellungen“ schon in der Leiste oben – keine zweite Überschrift
      mode === 'sheet' ? null : h('h2.settings-title', icon('settings'), ' ', tr('Einstellungen')),
      access.open ? openModeNotice() : null,
      h(
        'div.settings-list',
        sections().map((s) => {
          const m = SECTION_META[s];
          return h(
            'button.settings-list-item',
            { type: 'button', dataset: { section: s }, onclick: () => opts.navigate(s) },
            h('span.settings-list-icon', icon(m.icon)),
            h('span.settings-list-text', h('b', m.title(ctx)), h('span.small.muted', m.about()), h('span.small.settings-list-scope', `${tr('Gilt für:')} ${m.scope(ctx)}`)),
            icon('chevronRight'),
          );
        }),
      ),
    );
  }

  function scrollTo(sub) {
    const target = sub ? content.querySelector(`[data-sub="${CSS.escape(sub)}"]`) : null;
    // Der erste Abschnitt steht ohnehin oben – nicht scrollen, damit Kopf und „Gilt für“ sichtbar bleiben
    if (target && target !== content.querySelector('[data-sub]')) target.scrollIntoView({ block: 'start' });
    else if (target && mode === 'sheet') main.scrollTop = 0;
    else if (target) window.scrollTo(0, 0);
    else if (mode === 'sheet') main.scrollTop = 0;
    else window.scrollTo(0, 0);
  }

  async function show(section, sub = null, { keepScroll = false } = {}) {
    if (section && !sections().includes(section)) section = null;
    cur = { section, sub };
    const my = ++token;
    el.classList.toggle('show-list', !section);
    renderNav();
    if (!section) {
      fill(content, overview());
      if (!keepScroll) scrollTo(null);
      return;
    }
    const m = SECTION_META[section];
    const head = h(
      'div.settings-head',
      h('button.small.settings-back', { type: 'button', onclick: () => opts.navigate(null) }, icon('chevronLeft'), tr(' Alle Einstellungen')),
      h('h2.settings-title', icon(m.icon), ' ', h('span', m.title(ctx))),
      h('div.settings-scope', icon(m.admin ? 'lock' : section === 'device' ? 'laptop' : section === 'account' ? 'user' : 'folder'), h('span', tr('Gilt für:')), h('b', m.scope(ctx))),
    );
    // Technik-Bereiche: ohne Konten darf jeder alles (deutlich sagen), Spielleitungen sehen die Werte (Runde 1)
    const notice = m.admin ? (access.open ? openModeNotice() : !access.admin ? lockedSectionNotice() : null) : null;
    const scroll = mode === 'sheet' ? main.scrollTop : window.scrollY;
    const loading = h('p.muted', tr('Lädt …'));
    fill(content, head, notice, loading);
    let body;
    try {
      body = await buildSection(section, ctx);
    } catch (err) {
      body = loadError(err, () => show(section, sub));
    }
    if (my !== token) return;
    loading.replaceWith(body);
    if (keepScroll) {
      if (mode === 'sheet') main.scrollTop = scroll;
      else window.scrollTo(0, scroll);
    } else scrollTo(sub);
  }

  return { el, show, renderNav, get current() {
    return cur;
  } };
}

// --- Seite (settings.html) ---------------------------------------------------------------------------------------

export async function initSettingsPage() {
  const root = $('#settings');
  // Meldungen für die Kiosk-Liste und die LED-Streifen (wie in der Spielleitung)
  // eslint-disable-next-line no-undef
  const live = typeof io === 'function' ? { socket: io({ transports: ['websocket', 'polling'] }), campaignId: null } : { socket: { on() {}, off() {}, emit() {} }, campaignId: null };
  // Kopfzeile wie auf allen Seiten (topbar.js): Suche, Regel-Code, Verbindungspunkt an diesem Socket, Zahnrad. Die Suche
  // öffnet Einstellungen hier ohne Neuladen; Einstellungen einer Kampagne gelten für die gewählte (bzw. fragen nach).
  const search = () =>
    pageSearch({
      campaign: campaign.id ? { id: campaign.id, name: campaign.name } : null,
      onSetting: (entry, campaignId = null) => {
        const hash = settingsHash({ section: entry.section, campaignId: campaignId || campaign.id, sub: entry.sub });
        if (location.hash === hash) route();
        else location.hash = hash;
      },
    });
  mountTopbar($('header.topbar'), { conn: socketDot(live.socket), search });
  const [st, access] = await Promise.all([authState().catch(() => null), techAccess()]);
  const campaign = { id: null, name: null };
  const syncs = new Map();
  const campaignSync = async () => {
    if (!campaign.id) throw new Error(tr('Kampagne nicht gefunden'));
    if (!syncs.has(campaign.id)) {
      const s = new Sync(campaign.id, 'settings');
      syncs.set(campaign.id, s.connect().then(() => s));
    }
    return syncs.get(campaign.id);
  };
  const navigate = (section, sub = null) => {
    const hash = settingsHash({ section, campaignId: section === 'campaign' ? campaign.id : null, sub });
    if (location.hash === hash) route();
    else location.hash = hash;
  };
  const shell = createShell({ mode: 'page', st, access, live, campaign: () => campaign, campaignSync, navigate });
  fill(root, shell.el);
  // Ohne Bereich (alte Lesezeichen der TV-Kalibrierung): Anzeigen & Geräte › Spieltisch-Maße
  if (!location.hash) history.replaceState(null, '', settingsHash(LEGACY_DEFAULT));
  async function route() {
    const r = parseSettingsHash(location.hash) || LEGACY_DEFAULT;
    if (r.section === 'campaign' && r.campaignId && r.campaignId !== campaign.id) {
      campaign.id = r.campaignId;
      campaign.name = null;
      const list = await api('GET', '/api/campaigns').catch(() => []);
      campaign.name = list.find((c) => c.id === campaign.id)?.name || null;
      if (!campaign.name) campaign.id = null; // unbekannt: Bereich gibt es nicht, Übersicht
    }
    document.title = `${r.section ? SECTION_META[r.section]?.title({ campaignName: () => campaign.name }) || tr('Einstellungen') : tr('Einstellungen')} – Tabletop Forge`;
    await shell.show(r.section === 'campaign' && !campaign.id ? null : r.section, r.sub);
  }
  window.addEventListener('hashchange', route);
  route();
}

// --- Blatt über der Spielleitung (dm.html) -----------------------------------------------------------------------

let sheet = null;

/** Einstellungen als Blatt öffnen (bzw. im offenen Blatt den Bereich wechseln). */
export async function openSheet({ campaignId, sync, section = null, sub = null }) {
  if (sheet) {
    sheet.shell.show(section, sub);
    return sheet;
  }
  const [st, access] = await Promise.all([authState().catch(() => null), techAccess()]);
  if (sheet) {
    // zweimal schnell hintereinander geöffnet
    sheet.shell.show(section, sub);
    return sheet;
  }
  const before = document.activeElement;
  const campaign = { id: campaignId, get name() {
    return sync?.state?.name || null;
  } };
  let shell = null;
  const navigate = (s, sb = null) => shell.show(s, sb);
  shell = createShell({ mode: 'sheet', st, access, live: sync, campaign: () => campaign, campaignSync: async () => sync, navigate });
  const closeBtn = h('button.settings-close', { type: 'button', title: tr('Schließen'), 'aria-label': tr('Schließen') }, icon('x'));
  const panel = h(
    'div.settings-sheet-panel',
    h('div.settings-sheet-bar', h('h2', icon('settings'), ' ', tr('Einstellungen')), h('span.spacer'), closeBtn),
    shell.el,
  );
  const overlay = h('div.settings-sheet', { role: 'dialog', 'aria-modal': 'true', 'aria-label': tr('Einstellungen') }, panel);
  let closed = false;
  const onKey = (e) => {
    // Escape schließt zuerst einen offenen Dialog (Rückfrage), erst dann das Blatt. Die Taste endet hier: die Karte
    // dahinter (Listener am window) setzt sonst nach dem Schließen ihr Werkzeug auf „Auswahl“ zurück.
    if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
      e.stopPropagation();
      close();
    }
  };
  const onPop = () => close({ fromHistory: true });
  function close({ fromHistory = false } = {}) {
    if (closed) return;
    closed = true;
    sheet = null;
    overlay.remove();
    document.body.classList.remove('settings-open');
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('popstate', onPop);
    if (!fromHistory && history.state?.tfSettings) history.back();
    if (before?.isConnected) before.focus?.({ preventScroll: true });
  }
  closeBtn.addEventListener('click', () => close());
  // Klick neben das Blatt (Desktop) schließt es
  overlay.addEventListener('mousedown', (e) => e.target === overlay && close());
  document.addEventListener('keydown', onKey);
  // Zurück (Handy, Browser) schließt das Blatt statt die Kampagne zu verlassen – die Adresse bleibt dieselbe
  history.pushState({ ...(history.state || {}), tfSettings: true }, '', location.href);
  window.addEventListener('popstate', onPop);
  document.body.append(overlay);
  document.body.classList.add('settings-open');
  sheet = { shell, close };
  closeBtn.focus({ preventScroll: true });
  await shell.show(section, sub);
  return sheet;
}

/** Offenes Blatt schließen (z.B. vor einem Seitenwechsel). */
export const closeSheet = () => sheet?.close();
export const sheetOpen = () => !!sheet;
export { narrow as isNarrow };
