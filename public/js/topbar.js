// Eine Kopfzeile für alle Seiten (Startseite, Einstellungen, Spielleitung in Vorbereitung und Spiel, Kartenbauer,
// Regelseite der Spielleitung):
//   Logo „Kampagnen“ · Pfad (je Seite) · Lupe · [Anzeigen] · [Regel-Code] · Verbindungspunkt · Zahnrad
// Die Lupe (und Strg+K bzw. ⌘K) öffnet die Suche über Inhalte und Einstellungen (search.js). Am Handy ist in der
// Spielleitung kein Platz für sie – dort steht „Suchen …“ oben im Zahnrad-Menü.
// Das Zahnrad öffnet ein Menü: Einstellungen · Mein Konto · Handbuch · Abmelden (ohne Konten statt Konto und Abmelden
// „Anmeldung einrichten“). Der Chip „Anzeigen“ (nur in einer Kampagne) steht in displays-menu.js.
//
// Dazu kleine Bausteine, die mehrere Teile nutzen:
//   popover(anchor, build, opts)  Aufklappmenü unter einem Knopf, am Handy als Blatt von unten
//   pickerSheet(anchor, sections) Auswahlliste (Pfad-Blatt, „Mehr“ der unteren Leiste und der Panel-Reiter)
//   infoTip(text)                 antippbares (i) statt einer Erklärung, die nur beim Überfahren mit der Maus erscheint
import { h, fill, api } from './util.js';
import { icon } from './icons.js';
import { tr, lang } from './i18n.js';
import { authState, logout } from './account.js';
import { openSettings, settingsHref } from './settings-center.js';
import { bindRulesChip } from './rules-access.js';

/** Handbuch (öffentliches Repository): deutsch bzw. englisch nach der Sprache der Oberfläche. */
export const MANUAL_URLS = {
  de: 'https://github.com/Poldion/TabletopForge/blob/main/docs/handbuch.md',
  en: 'https://github.com/Poldion/TabletopForge/blob/main/docs/manual.md',
};
export const manualUrl = (l = lang) => MANUAL_URLS[l] || MANUAL_URLS.en;

/** Schmal (Handy): Menüs öffnen als Blatt von unten. */
export const isNarrow = () => typeof matchMedia === 'function' && matchMedia('(max-width: 800px), (pointer: coarse) and (max-height: 500px)').matches;

/**
 * Einträge des Zahnrad-Menüs (ohne DOM, zum Testen): Einstellungen immer; mit Konten Mein Konto und Abmelden,
 * ohne Konten „Anmeldung einrichten“ (nur wer es darf: offen ist jeder Admin); Handbuch immer.
 */
// Beschriftungen als Schlüssel für die Übersetzung (tr() erst beim Öffnen des Menüs)
void [tr('Einstellungen'), tr('Mein Konto'), tr('Anmeldung einrichten'), tr('Handbuch'), tr('Abmelden')];
export function gearItems({ accounts = false } = {}) {
  return [
    { id: 'settings', icon: 'settings', label: 'Einstellungen' },
    accounts ? { id: 'account', icon: 'user', label: 'Mein Konto' } : { id: 'login', icon: 'user', label: 'Anmeldung einrichten' },
    { id: 'manual', icon: 'book', label: 'Handbuch' },
    accounts ? { id: 'logout', icon: 'logout', label: 'Abmelden' } : null,
  ].filter(Boolean);
}

// --- Aufklappmenü / Blatt ------------------------------------------------------------------------------------------

let current = null; // { close } – immer nur ein Menü offen

/** Offenes Menü schließen (z.B. vor einem Seitenwechsel). */
export const closePopover = () => current?.close();

/** Alles, was über der Karte liegt und Tasten für sich beansprucht: Dialoge, das Einstellungen-Blatt, Menüs/Blätter. */
export const KEY_OVERLAYS = 'dialog[open], .settings-sheet, .tf-pop';

/**
 * Gehört ein Tastendruck einem offenen Dialog, Blatt oder Menü? Dann darf er die Karte bzw. den Kartenbauer dahinter
 * nicht erreichen (Entf/Rücktaste löschten sonst das gewählte Token, Esc setzte das Werkzeug zurück). Gilt auch, wenn
 * der Fokus gerade außerhalb liegt (z.B. auf dem Chip, der das Menü „Anzeigen“ geöffnet hat).
 */
export function keyForOverlay(e) {
  if (e?.target?.closest?.(KEY_OVERLAYS)) return true;
  return typeof document !== 'undefined' && !!document.querySelector?.(KEY_OVERLAYS);
}

/**
 * Aufklappmenü unter anchor. build(close) liefert den Inhalt (Element oder Liste) und wird bei refresh() neu gerufen.
 * Am Handy (bzw. mit sheet: true) als Blatt von unten über einer Abdunklung. Schließt mit Esc, Tipp daneben, × oder
 * erneutem Tipp auf den Knopf. Liefert { el, close, refresh } bzw. null, wenn dasselbe Menü gerade offen war.
 */
export function popover(anchor, build, { title = '', cls = '', sheet = null, align = 'end', onClose = null } = {}) {
  if (current?.anchor === anchor) {
    current.close();
    return null;
  }
  current?.close();
  const asSheet = sheet ?? isNarrow();
  const body = h('div.tf-pop-body');
  const closeBtn = h('button.small.tf-pop-close', { type: 'button', title: tr('Schließen'), 'aria-label': tr('Schließen') }, icon('x'));
  const head = title || asSheet ? h('div.tf-pop-head', h('b.tf-pop-title', title), closeBtn) : null;
  const el = h('div.tf-pop', { class: [cls, asSheet ? 'as-sheet' : 'as-menu'].filter(Boolean).join(' '), role: 'dialog', 'aria-label': title || null }, asSheet ? h('div.tf-pop-grip') : null, head, body);
  const backdrop = asSheet ? h('div.tf-pop-backdrop') : null;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    el.remove();
    backdrop?.remove();
    anchor?.setAttribute?.('aria-expanded', 'false');
    document.removeEventListener('pointerdown', onDown, true);
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', place);
    if (current?.el === el) current = null;
    onClose?.();
  };
  const refresh = () => {
    // Nicht neu aufbauen, solange in einem Feld getippt wird
    const a = document.activeElement;
    if (a && body.contains(a) && a.matches('input:not([type=checkbox]):not([type=range]), textarea')) return;
    const keep = body.scrollTop;
    fill(body, build(close));
    body.scrollTop = keep;
  };
  function place() {
    if (asSheet || !anchor?.getBoundingClientRect) return;
    const r = anchor.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    el.style.top = `${Math.round(r.bottom + 6)}px`;
    el.style.maxHeight = `${Math.max(160, window.innerHeight - r.bottom - 16)}px`;
    const w = el.offsetWidth;
    let left = align === 'start' ? r.left : r.right - w;
    left = Math.max(8, Math.min(left, vw - w - 8));
    el.style.left = `${Math.round(left)}px`;
  }
  function onDown(e) {
    if (el.contains(e.target) || anchor?.contains?.(e.target)) return;
    // Rückfragen (Dialoge) über dem Menü schließen es nicht
    if (e.target.closest?.('dialog')) return;
    close();
  }
  function onKey(e) {
    if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    e.stopPropagation();
    close();
    anchor?.focus?.({ preventScroll: true });
  }
  closeBtn.addEventListener('click', close);
  backdrop?.addEventListener('click', close);
  refresh();
  if (backdrop) document.body.append(backdrop);
  document.body.append(el);
  anchor?.setAttribute?.('aria-expanded', 'true');
  place();
  // Erst nach dem auslösenden Tipp lauschen (sonst schließt er das Menü gleich wieder)
  setTimeout(() => {
    if (closed) return;
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
  }, 0);
  window.addEventListener('resize', place);
  current = { anchor, el, close, refresh };
  return current;
}

/**
 * Auswahlliste als Menü bzw. Blatt: sections = [{ title, items: [{ label, sub, icon, current, href, onclick, danger }] }].
 * Ein Eintrag mit href ist ein Link, sonst ein Knopf; nach dem Tipp schließt sich die Liste.
 */
export function pickerSheet(anchor, sections, opts = {}) {
  return popover(
    anchor,
    (close) =>
      sections
        .filter((s) => s && s.items?.length)
        .map((s) =>
          h(
            'div.tf-pick-group',
            s.title ? h('div.tf-pick-title', s.title) : null,
            s.items.map((it) => {
              const inner = [it.icon ? h('span.tf-pick-icon', typeof it.icon === 'string' ? icon(it.icon) : it.icon) : null, h('span.tf-pick-text', h('span.tf-pick-label', it.label), it.sub ? h('span.tf-pick-sub', it.sub) : null), it.current ? icon('check', { className: 'tf-pick-check' }) : null];
              const attrs = { class: [it.current && 'current', it.danger && 'danger'].filter(Boolean).join(' '), 'aria-current': it.current ? 'true' : null, title: it.title || null };
              if (it.href) return h('a.tf-pick-item', { ...attrs, href: it.href, target: it.target || null, rel: it.target ? 'noopener' : null, onclick: () => close() }, inner);
              return h('button.tf-pick-item', { ...attrs, type: 'button', onclick: () => (close(), it.onclick?.()) }, inner);
            }),
          ),
        ),
    { cls: 'tf-picker', ...opts },
  );
}

// --- (i): Erklärung zum Antippen --------------------------------------------------------------------------------

/**
 * Kleines (i) neben einem Bedienelement: Tipp bzw. Klick zeigt die Erklärung (am Handy gibt es kein Überfahren mit der
 * Maus). Der Text steht zusätzlich im Tooltip und für Vorleseprogramme im aria-label.
 */
export function infoTip(text, { label = '' } = {}) {
  const btn = h('button.info-tip', { type: 'button', title: text, 'aria-label': label ? `${label}: ${text}` : text }, icon('info'));
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    popover(btn, () => h('p.info-tip-text', text), { cls: 'info-tip-pop', align: 'start', title: label || '' });
  });
  return btn;
}

// --- Zahnrad-Menü -----------------------------------------------------------------------------------------------

let versionPromise = null;
const version = () => (versionPromise ||= api('GET', '/api/version').then((v) => v.version).catch(() => ''));

/**
 * Zahnrad mit Menü. settings(): eigene Aktion für „Einstellungen“ (sonst openSettings – in einer Kampagne als Blatt).
 * search: { button, open } – ist die Lupe der Kopfzeile ausgeblendet (Handy), steht „Suchen …“ oben im Menü.
 */
export function gearButton({ settings = null, search = null } = {}) {
  const btn = h('button.topbar-gear', { type: 'button', title: tr('Einstellungen, Konto, Handbuch'), 'aria-label': tr('Menü: Einstellungen, Konto, Handbuch'), 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, icon('gear'));
  btn.addEventListener('click', async () => {
    const [st, v] = await Promise.all([authState().catch(() => null), version()]);
    const accounts = !!st?.active;
    const action = {
      settings: () => (settings ? settings() : openSettings()),
      account: () => openSettings('account'),
    };
    const items = gearItems({ accounts }).map((it) => {
      const label = tr(it.label);
      if (it.id === 'manual') return { icon: it.icon, label, href: manualUrl(), target: '_blank', sub: tr('öffnet sich in einem neuen Tab') };
      if (it.id === 'login') return { icon: it.icon, label, href: settingsHref('system', { sub: 'login' }), sub: tr('Ohne Anmeldung kann jeder im Heimnetz alles ändern.') };
      if (it.id === 'logout') return { icon: it.icon, label, onclick: logout };
      return { icon: it.icon, label, onclick: action[it.id] };
    });
    // Lupe ausgeblendet (Spielleitung am Handy): Suche über das Menü
    if (search && !search.button?.getClientRects().length) items.unshift({ icon: 'search', label: tr('Suchen …'), sub: tr('Inhalte und Einstellungen'), onclick: search.open });
    pickerSheet(btn, [{ title: accounts && st.me ? tr('Angemeldet als {name}', { name: st.me.name }) : null, items }], { cls: 'tf-gear-menu', sheet: false });
    // Version unten im Menü
    if (current?.anchor === btn && v) current.el.append(h('div.tf-pop-foot', `Tabletop Forge v${v}`));
  });
  return btn;
}

// --- Verbindungspunkt ---------------------------------------------------------------------------------------------

/** Verbindungspunkt: im Normalfall nur ein grüner Punkt, Text nur bei Störung. set(connected) aktualisiert ihn. */
export function connectionDot() {
  const el = h('span.topbar-conn', { role: 'status' });
  const set = (ok) => {
    el.classList.toggle('ok', !!ok);
    el.title = ok ? tr('Mit dem Server verbunden') : tr('Keine Verbindung zum Server');
    fill(el, h('span.status-dot', { class: ok ? 'on' : '' }), ok ? null : h('span.chip-label', tr('offline')));
  };
  set(true);
  return { el, set };
}

/** Verbindungspunkt für Seiten ohne eigene Verbindung (Startseite): fragt gelegentlich beim Server nach. */
function pollingDot() {
  const dot = connectionDot();
  const check = () =>
    document.visibilityState === 'visible' &&
    fetch('/api/version', { cache: 'no-store' })
      .then((r) => dot.set(r.ok))
      .catch(() => dot.set(false));
  check();
  setInterval(check, 30_000);
  window.addEventListener('online', check);
  window.addEventListener('offline', () => dot.set(false));
  document.addEventListener('visibilitychange', check);
  return dot;
}

/** Verbindungspunkt an einem Socket (Einstellungen-Seite). */
export function socketDot(socket) {
  const dot = connectionDot();
  dot.set(socket?.connected ?? true);
  socket?.on?.('connect', () => dot.set(true));
  socket?.on?.('disconnect', () => dot.set(false));
  return dot;
}

// --- Aufbau ---------------------------------------------------------------------------------------------------------

// --- Suche ---------------------------------------------------------------------------------------------------------

/**
 * Lupe der Kopfzeile und Strg+K (⌘K) auf der ganzen Seite. search(): Optionen für openSearch (search.js) – die Seite
 * sagt, was gefunden wird und was ein Treffer tut (darf ein Promise liefern). Liefert { button, open }.
 */
export function searchButton(search) {
  const open = async () => {
    const [{ openSearch }, opts] = await Promise.all([import('./search.js'), Promise.resolve(search())]);
    return openSearch(opts || {});
  };
  const key = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '') ? '⌘K' : tr('Strg+K');
  const button = h('button.topbar-search', { type: 'button', title: `${tr('Suchen: Inhalte und Einstellungen')} (${key})`, 'aria-label': tr('Suchen: Inhalte und Einstellungen'), 'aria-haspopup': 'dialog' }, icon('search'));
  button.addEventListener('click', () => (closePopover(), open()));
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key?.toLowerCase() !== 'k') return;
    // In einem anderen Dialog (z.B. Rückfrage) nicht dazwischenfunken – der offene Suchdialog holt sich den Fokus
    const other = document.querySelector('dialog[open]:not(.search-dialog)');
    if (other) return;
    e.preventDefault();
    closePopover();
    open();
  });
  return { button, open };
}

/**
 * Rechte Seite der Kopfzeile anhängen: Lupe · [extra …] · Regel-Code (nur wenn die Regelseite an ist) ·
 * Verbindungspunkt · Zahnrad. header: die <header class="topbar">; path: Element für den Pfad (wird hinter dem Logo
 * eingesetzt); conn: eigener Verbindungspunkt ({ el }) oder 'poll' (fragt selbst nach); extra: weitere Elemente vor dem
 * Regel-Code; search(): Optionen der Suche (siehe searchButton; ohne: nur Einstellungen und Kampagnen, Seitenwechsel).
 */
export function mountTopbar(header, { path = null, conn = 'poll', extra = [], settings = null, search = null } = {}) {
  header.classList.add('tf-topbar');
  const brand = header.querySelector('.brand');
  if (path && brand) brand.after(path);
  const right = h('div.topbar-right');
  const rules = h('button.status-chip.rules-chip', { type: 'button', hidden: true });
  bindRulesChip(rules);
  const dot = conn === 'poll' ? pollingDot() : conn;
  const find = searchButton(search || pageSearch);
  right.append(find.button, ...extra.filter(Boolean), rules, dot?.el || null, gearButton({ settings, search: find }));
  header.append(right);
  return { right, rules, dot, search: find };
}

/**
 * Suche auf Seiten ohne offene Kampagne (Startseite; Einstellungen ohne Kampagne): Einstellungen öffnen die
 * Einstellungen-Seite, Einstellungen einer Kampagne und Karteneinstellungen fragen, welche Kampagne; dazu die Kampagnen
 * selbst als Treffer. onSetting(entry, campaignId): eigene Aktion (Einstellungen-Seite: ohne Neuladen).
 */
export async function pageSearch({ onSetting = null, campaign = null } = {}) {
  const [st, list, { matchScore }] = await Promise.all([authState().catch(() => null), api('GET', '/api/campaigns').catch(() => []), import('./search.js')]);
  const go = (entry, campaignId = null) => {
    if (onSetting) return onSetting(entry, campaignId);
    location.href = settingsHref(entry.section, { campaignId, sub: entry.sub });
  };
  const perCampaign = (entry, label) =>
    (campaign ? [campaign] : list).slice(0, 4).map((c) => ({
      label: campaign ? label : c.name,
      title: label,
      run: () => (entry.map ? (location.href = `/dm.html?c=${encodeURIComponent(c.id)}#maps`) : go(entry, c.id)),
    }));
  return {
    accounts: !!st?.active,
    hint: tr('Tippe, um Kampagnen und Einstellungen zu finden – z.B. „Nebel“, „WLAN“ oder „Passwort“.'),
    content: (q) =>
      q.trim()
        ? list
            .map((c) => ({ c, score: matchScore(q, c.name, c.description) }))
            .filter((x) => x.score)
            .sort((a, b) => b.score - a.score)
            .map(({ c, score }) => ({ kind: 'campaign', icon: 'folder', kindLabel: tr('Kampagne'), title: c.name, sub: '', score, actions: [{ label: tr('Öffnen'), run: () => (location.href = `/dm.html?c=${encodeURIComponent(c.id)}`) }] }))
        : [],
    settingActions: (entry) => {
      // Karteneinstellungen gelten je Karte: in der Kampagne unter Karten (bzw. beim Spielen Panel Karte) einstellen
      if (entry.map) return perCampaign(entry, tr('Karten öffnen'));
      if (entry.section === 'campaign') return perCampaign(entry, tr('Öffnen'));
      return [{ label: tr('Öffnen'), run: () => go(entry) }];
    },
  };
}
