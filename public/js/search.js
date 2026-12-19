// Suche überall (Liste B 12): Strg+K (⌘K) bzw. die Lupe in der Kopfzeile – auf der Startseite, in den Einstellungen,
// in der Vorbereitung und beim Spielen. Sie findet
//  – Inhalte der Kampagne: Karten, Szenen, Sessions, Abenteuer, Kreaturen, Begegnungen, Lore, Handouts;
//  – Einstellungen: „Nebel“ → Karteneinstellungen, „WLAN“ → Geräte, „Regelversion“ → Kampagne › Regeln & Kampf,
//    „Passwort“ → Mein Konto – deutsch UND englisch, egal in welcher Sprache die Oberfläche läuft.
// Sie ist aus der Schnellsuche im Spiel entstanden: Beim Spielen hat jeder Treffer weiter seine Spiel-Aktionen (auf
// den Tisch, Spielern zeigen, zur Szene, Kampf – play-scenes.js), in der Vorbereitung führt er zur passenden Seite.
//
// Ohne DOM testbar (test/search.test.js): normalize, matchScore, SETTINGS_INDEX, searchSettings, findContent.
// Der Dialog (openSearch) bekommt von der Seite, was ein Treffer tut:
//   openSearch({ content(q, { all }) → Treffer mit actions, adventure: Name des Abenteuers (Umschalter „Nur dieses
//   Abenteuer / Ganze Kampagne“), settingActions(entry) → actions, accounts, hasCampaign, campaigns })
import { h, fill, byOrder, sortBy } from './util.js';
import { icon } from './icons.js';
import { tr } from './i18n.js';
import en from '../i18n/en.js';
import { MAP_KINDS, isHandout, characterImageIds, mapImageIds } from './components.js';

// --- Vergleich ---------------------------------------------------------------------------------------------------

/** Für den Vergleich: klein, ohne Akzente und Umlaut-Punkte (ä → a), ß → ss, ohne Anführungszeichen. */
export const normalize = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[„“”"'’‚‘«»]/g, '');

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordStart = (text, w) => new RegExp(`(^|[^a-z0-9])${esc(w)}`).test(text);

/**
 * Wie gut passt ein Treffer zur Suche? 0 = gar nicht. Jedes Wort der Suche muss im Titel oder in den weiteren Texten
 * (extra) vorkommen. Besser: ganzer Titel, Titelanfang, Wortanfänge im Titel, dann irgendwo im Titel, dann nur in den
 * weiteren Texten (Wortanfang vor Wortmitte). Leere Suche: 1 (alles passt).
 */
export function matchScore(query, title, extra = '') {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return 1;
  const t = normalize(title);
  const all = `${t} ${normalize(extra)}`;
  if (!words.every((w) => all.includes(w))) return 0;
  const q = words.join(' ');
  if (t === q) return 100;
  if (t.startsWith(q)) return 80;
  if (words.every((w) => wordStart(t, w))) return 60;
  if (words.every((w) => t.includes(w))) return 40;
  if (words.every((w) => wordStart(all, w))) return 25;
  return 10;
}

// --- Einstellungen -----------------------------------------------------------------------------------------------

// Bereiche für den Pfad eines Treffers (Schlüssel = deutscher Text, Übersetzung über tr bzw. en.js)
export const SETTING_AREAS = {
  device: 'Dieses Gerät',
  account: 'Mein Konto',
  campaign: 'Kampagne',
  displays: 'Anzeigen & Geräte',
  services: 'Dienste',
  system: 'System',
  map: 'Karteneinstellungen',
};

/**
 * Einstellungen, die die Suche findet: section/sub wie in settings-center.js (openSettings), map = Abschnitt der
 * Karteneinstellungen (je Karte, map-settings.js: grid, fog, light, mood, travel). label und group sind deutsche
 * Schlüssel (Übersetzung in en.js), group der Abschnitt im Bereich (für den Pfad); kw sind Suchwörter in beiden Sprachen (auch Begriffe, die nicht im Titel stehen).
 * accounts: nur mit Anmeldung (Mein Konto).
 */
export const SETTINGS_INDEX = [
  // Dieses Gerät
  { id: 'device-language', section: 'device', sub: 'language', label: 'Sprache der Oberfläche', kw: 'sprache deutsch englisch language english german interface ui' },
  { id: 'device-layout', section: 'device', sub: 'play', label: 'Aufteilung beim Spielen', group: 'Spielen', kw: 'layout panel begleit-instanz companion karte nur karte split tablet' },
  { id: 'device-toolbar', section: 'device', sub: 'play', label: 'Werkzeugleiste kompakt (nur Symbole)', group: 'Spielen', kw: 'toolbar compact icons werkzeuge tools' },
  { id: 'device-ruler', section: 'device', sub: 'play', label: 'Lineal standardmäßig den Spielern zeigen', group: 'Spielen', kw: 'ruler measure messen messlinie lineal' },
  { id: 'device-render', section: 'device', sub: 'display', label: 'Darstellung als Anzeige', kw: 'darstellung flüssig sparsam smooth economical render performance leistung bildrate fps frame rate zeichenauflösung resolution belebung animation experten expert' },
  { id: 'device-builder', section: 'device', sub: 'builder', label: 'Kartenbauer', kw: 'setz-optionen placement options map builder setzen place drehung rotation spiegeln mirror flip ausführung variant' },
  // Mein Konto
  { id: 'account-password', section: 'account', sub: 'password', label: 'Passwort ändern', kw: 'passwort password kennwort konto account', accounts: true },
  { id: 'account-follow', section: 'account', sub: 'follow', label: '„Folgt mir“-Links', kw: 'folgt mir follow me link qr qr-code anzeigen festhalten hold displays fernseher tv tablet', accounts: true },
  { id: 'account-keys', section: 'account', sub: 'keys', label: 'API-Schlüssel (MCP)', kw: 'api schlüssel key token mcp sprachmodell llm ki ai kartenbauer karten bauen', accounts: true },
  { id: 'account-logout', section: 'account', sub: 'logout', label: 'Abmelden', kw: 'abmelden log out logout sign out', accounts: true },
  // Kampagne
  { id: 'campaign-general', section: 'campaign', sub: 'general', label: 'Name und Pitch', group: 'Allgemein', kw: 'name pitch beschreibung description umbenennen rename kampagne campaign' },
  { id: 'campaign-lang', section: 'campaign', sub: 'displays', label: 'Sprache von Spieltisch und Spieler-Display', group: 'Anzeigen', kw: 'anzeigesprache display language sprache language spieltisch game table player display' },
  { id: 'campaign-units', section: 'campaign', sub: 'displays', label: 'Einheiten', group: 'Anzeigen', kw: 'units meter metres meters fuß fuss feet foot metrisch metric imperial' },
  { id: 'campaign-pause', section: 'campaign', sub: 'displays', label: 'Pausenbildschirm', group: 'Anzeigen', kw: 'pause screen pausentext pause text verdunkeln black out' },
  { id: 'campaign-rules', section: 'campaign', sub: 'rules', label: 'Regelversion', group: 'Regeln & Kampf', kw: 'regelversion rules version 2014 2024 edition regeln rules' },
  { id: 'campaign-hp', section: 'campaign', sub: 'rules', label: 'TP-Anzeige', group: 'Regeln & Kampf', kw: 'tp hp trefferpunkte hit points lebenspunkte health' },
  { id: 'campaign-bloodied', section: 'campaign', sub: 'rules', label: 'Blutend-Schwelle', group: 'Regeln & Kampf', kw: 'blutend bloodied schwelle threshold' },
  { id: 'campaign-conditions', section: 'campaign', sub: 'rules', label: 'Zustände', group: 'Regeln & Kampf', kw: 'zustände conditions spieler players verborgen hidden' },
  { id: 'campaign-dice', section: 'campaign', sub: 'rules', label: 'Würfel für Gegner', group: 'Regeln & Kampf', kw: 'würfel dice rolls würfe gegner enemies kampf combat' },
  { id: 'campaign-basalt', section: 'campaign', sub: 'basalt', label: 'BasaltNotes-Verknüpfung', kw: 'basaltnotes basalt vault notizen notes verknüpfung link' },
  { id: 'campaign-backup', section: 'campaign', sub: 'backup', label: 'Sicherung', kw: 'sicherung backup export import herunterladen download vorlage template duplizieren duplicate kopie copy' },
  { id: 'campaign-delete', section: 'campaign', sub: 'danger', label: 'Kampagne löschen', group: 'Gefahrenzone', kw: 'löschen delete gefahrenzone danger zone entfernen remove' },
  // Anzeigen & Geräte
  { id: 'displays-table', section: 'displays', sub: 'table', label: 'Spieltisch-Maße', kw: 'kalibrierung calibration tv fernseher monitor diagonale diagonal zoll inch auflösung resolution raster grid testmuster test pattern table measurements game table' },
  { id: 'displays-devices', section: 'displays', sub: 'devices', label: 'Geräte', kw: 'devices kiosk raspberry pi orange pi browser-anzeige display neu laden reload neu starten reboot restart hdmi monitor freigabe approval' },
  { id: 'displays-wifi', section: 'displays', sub: 'devices', label: 'Netz und WLAN', group: 'Geräte', kw: 'wlan wifi wi-fi netz network netzwerk server-adresse server address ssid hotspot' },
  { id: 'displays-pair', section: 'displays', sub: 'devices', label: 'Code eingeben', group: 'Geräte', kw: 'code koppeln pair pairing freigeben approve neue anzeige new display qr' },
  { id: 'displays-updates', section: 'displays', sub: 'updates', label: 'Kiosk-Updates', kw: 'update updates aktualisierung firmware ota system image paket package' },
  { id: 'displays-led', section: 'displays', sub: 'led', label: 'LED-Streifen (WLED)', kw: 'led wled streifen strip licht light stimmung mood' },
  // Dienste
  { id: 'services-ai', section: 'services', sub: null, label: 'Sprachmodell (Texte)', kw: 'ki ai llm sprachmodell language model ollama openai chat text' },
  { id: 'services-image', section: 'services', sub: null, label: 'Bildgenerator', kw: 'bild image generator comfyui stable diffusion porträt portrait bilder images' },
  { id: 'services-basalt', section: 'services', sub: null, label: 'BasaltNotes', kw: 'basalt basaltnotes vault notizen notes' },
  { id: 'services-rules', section: 'services', sub: null, label: 'Regelwerk', kw: 'regelwerk rulebook rules vault srd regeln' },
  // System
  { id: 'system-users', section: 'system', sub: 'users', label: 'Benutzer & Rollen', kw: 'benutzer users konten accounts rollen roles admin spielleitung dm' },
  { id: 'system-rules', section: 'system', sub: 'rules', label: 'Regelseite für Spieler', kw: 'regelseite rules page spieler players code gast guest' },
  { id: 'system-login', section: 'system', sub: 'login', label: 'Anmeldung', kw: 'anmeldung login konto anlegen create account einrichten setup erstes konto first account' },
  { id: 'system-server', section: 'system', sub: 'server', label: 'Version und Serverwerte', kw: 'version server port datenordner data dir upload trust_proxy allowed_hosts public_url' },
  // Karteneinstellungen (je Karte)
  { id: 'map-grid', map: 'grid', label: 'Raster', kw: 'raster grid feldgröße cell size sechsecke hex quadrate squares spalten columns' },
  { id: 'map-fog', map: 'fog', label: 'Nebel des Krieges', kw: 'nebel fog of war aufdecken reveal verdecken hide nebelstil fog style weicher rand soft edge türen doors' },
  { id: 'map-light', map: 'light', label: 'Dynamische Beleuchtung', kw: 'licht light beleuchtung lighting dunkel dark nacht night dämmerung dusk sicht vision fackel torch umgebungslicht ambient' },
  { id: 'map-mood', map: 'mood', label: 'LED-Stimmung', kw: 'led wled stimmung mood belebt animated animation' },
  { id: 'map-travel', map: 'travel', label: 'Reise', kw: 'reise travel tempo pace straßen roads reisekarte travel map' },
];

// Bereichs-Titel als Übersetzungs-Schlüssel (tr erst beim Anzeigen)
void [tr('Karteneinstellungen')];

/** Englischer Text eines Schlüssels (für die Suche auf Englisch, auch in der deutschen Oberfläche). */
const english = (key) => String(en[key] ?? '').trim();

/** Wo liegt die Einstellung? z.B. „Kampagne › Regeln & Kampf“ – in der Sprache der Oberfläche. */
export function settingPath(entry) {
  const area = tr(SETTING_AREAS[entry.map ? 'map' : entry.section]);
  return entry.group ? `${area} › ${tr(entry.group)}` : area;
}

/**
 * Einstellungen zur Suche, beste zuerst: [{ entry, score, label, path }]. accounts: mit Anmeldung (sonst ohne „Mein
 * Konto“). Leere Suche: keine (Einstellungen erscheinen erst beim Tippen).
 */
export function searchSettings(query, { accounts = false, limit = 8 } = {}) {
  if (!normalize(query).trim()) return [];
  const out = [];
  for (const e of SETTINGS_INDEX) {
    if (e.accounts && !accounts) continue;
    const area = SETTING_AREAS[e.map ? 'map' : e.section];
    const extra = [e.kw, area, english(area), e.group, e.group && english(e.group)].filter(Boolean).join(' ');
    const score = Math.max(matchScore(query, e.label, extra), matchScore(query, english(e.label) || e.label, extra));
    if (score) out.push({ entry: e, score, label: tr(e.label), path: settingPath(e) });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

// --- Inhalte -----------------------------------------------------------------------------------------------------

/** Arten von Treffern: Symbol und Bezeichnung (deutscher Schlüssel). Reihenfolge = Reihenfolge bei gleicher Güte. */
export const CONTENT_KINDS = {
  map: ['map', 'Karte'],
  scene: ['note', 'Szene'],
  session: ['calendar', 'Session'],
  adventure: ['flag', 'Abenteuer'],
  creature: ['skull', 'Kreatur'],
  encounter: ['swords', 'Begegnung'],
  lore: ['book', 'Lore'],
  handout: ['image', 'Handout'],
};
const KIND_ORDER = Object.keys(CONTENT_KINDS);

/**
 * Inhalte der Kampagne zur Suche, beste zuerst: [{ kind, id, item, title, sub, score, sessionId? }]. advId: nur was zu
 * diesem Abenteuer gehört (null = ganze Kampagne; Abenteuer selbst erscheinen immer). Leere Suche: alle Karten,
 * Handouts, Lore, Kreaturen und Begegnungen (wie die frühere Schnellsuche) – Szenen, Sessions und Abenteuer erst beim
 * Tippen. Bei der Suche zählt der Name; Lore auch Kategorie und Text, Kreaturen Typ und Rolle, Szenen ihr Vorlesetext.
 */
export function findContent(st, query, { advId = null, limit = 60 } = {}) {
  if (!st) return [];
  const typed = !!normalize(query).trim();
  const inAdv = (x) => !advId || !!x?.adventureIds?.includes(advId);
  const out = [];
  const add = (kind, item, title, extra, sub, more = {}) => {
    const score = matchScore(query, title, extra);
    if (score) out.push({ kind, id: item.id, item, title: title || '—', sub: sub || '', score, ...more });
  };
  const advName = (id) => st.adventures?.[id]?.name || '';
  for (const m of byOrder(st.maps)) if (inAdv(m)) add('map', m, m.name, '', MAP_KINDS[m.kind] || tr('Karte'));
  const mapAssets = mapImageIds(st);
  const charIds = characterImageIds(st);
  for (const a of byOrder(st.assets)) {
    if (mapAssets.has(a.id) || !inAdv(a) || !isHandout(st, a, charIds)) continue;
    add('handout', a, a.name, a.text || '', a.kind === 'image' ? tr('Bild') : tr('Dokument'));
  }
  for (const l of sortBy(Object.values(st.lore || {}), 'title')) if (inAdv(l)) add('lore', l, l.title, `${l.category || ''} ${l.content || ''}`, l.category || tr('Lore'));
  for (const c of sortBy(Object.values(st.creatures || {}), (c) => c.name || '')) {
    if (inAdv(c)) add('creature', c, c.name, `${c.type || ''} ${c.role || ''}`, c.kind === 'npc' ? c.role || tr('NSC') : tr('HG {cr}', { cr: c.cr || '–' }));
  }
  for (const e of sortBy(Object.values(st.encounters || {}), (e) => -(e.createdAt || 0))) if (inAdv(e)) add('encounter', e, e.name, '', tr('Begegnung'));
  if (typed) {
    const sessions = sortBy(Object.values(st.sessions || {}), (s) => `${String(st.adventures?.[s.adventureId]?.order ?? 0).padStart(12, '0')}|${String(s.order ?? 0).padStart(12, '0')}`).filter((s) => !advId || s.adventureId === advId);
    for (const s of sessions) add('session', s, s.name, '', advName(s.adventureId) || tr('Session'));
    for (const s of sessions) {
      for (const sc of sortBy(Object.values(s.scenes || {}), (x) => x.order ?? 0)) add('scene', sc, sc.title, `${sc.readAloud || ''}`, s.name, { sessionId: s.id });
    }
    for (const a of byOrder(st.adventures)) add('adventure', a, a.name, a.description || a.pitch || '', tr('Abenteuer'));
  }
  // Beste zuerst; bei gleicher Güte bleibt die Reihenfolge der Arten und innerhalb einer Art die Sortierung von oben
  const rank = (x) => KIND_ORDER.indexOf(x.kind);
  const idx = new Map(out.map((x, i) => [x, i]));
  out.sort((a, b) => b.score - a.score || (typed ? 0 : rank(a) - rank(b)) || idx.get(a) - idx.get(b));
  return out.slice(0, limit);
}

/** Symbol und Bezeichnung einer Treffer-Art (für die Anzeige). */
export const kindLabel = (kind) => tr(CONTENT_KINDS[kind]?.[1] || '');
export const kindIcon = (kind) => CONTENT_KINDS[kind]?.[0] || 'search';

// --- Dialog ------------------------------------------------------------------------------------------------------

/** Plattform-Kürzel für den Hinweis (⌘K am Mac, sonst Strg+K). */
export const shortcutLabel = () => (typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '') ? '⌘K' : tr('Strg+K'));

let openDlg = null;

/**
 * Suchdialog öffnen (ein zweiter Aufruf holt den offenen nach vorn). opts:
 *  content(q, { all }) → [{ kind, title, sub, score, actions: [{ label, run(close), keep, title }] }] (Inhalte; optional)
 *  adventure: Name des Abenteuers, auf das sich die Inhalte beschränken lassen (null = kein Umschalter)
 *  settingActions(entry) → [{ label, run(close), keep }] (leer: Treffer nur als Hinweis); accounts: mit Anmeldung
 *  hint: Text unter dem Feld, solange nichts eingegeben ist
 */
export function openSearch({ content = null, adventure = null, settingActions = () => [], accounts = false, hint = '', placeholder = '' } = {}) {
  if (openDlg?.isConnected) {
    openDlg.querySelector('input')?.focus();
    return openDlg;
  }
  let all = !adventure;
  let rows = []; // sichtbare Treffer (für Pfeiltasten und Enter)
  let active = 0;
  const input = h('input.search-input', { type: 'search', placeholder: placeholder || tr('Suchen … (Inhalte und Einstellungen)'), 'aria-label': tr('Suchen'), autocomplete: 'off', enterkeyhint: 'go' });
  // Suchbereich als sichtbarer Umschalter mit zwei Segmenten (die Wahl ist gefüllt, aria-pressed) – nicht als einzelner
  // Knopf, der den Zustand zeigt und die Aktion nur im Tooltip erklärt
  const scopeOne = adventure ? h('button.small', { type: 'button', title: tr('Nur im Abenteuer „{name}“ suchen', { name: adventure }), onclick: () => setAll(false) }, tr('Dieses Abenteuer')) : null;
  const scopeAll = adventure ? h('button.small', { type: 'button', title: tr('In der ganzen Kampagne suchen'), onclick: () => setAll(true) }, tr('Ganze Kampagne')) : null;
  const scopeBtn = adventure ? h('div.seg.search-scope', { role: 'group', 'aria-label': tr('Suchen in') }, scopeOne, scopeAll) : null;
  const setAll = (v) => {
    all = v;
    render();
    input.focus();
  };
  const list = h('div.search-list', { role: 'listbox', 'aria-label': tr('Treffer') });
  const dlg = h('dialog.modal.search-dialog', { 'aria-label': tr('Suchen') });
  const close = () => dlg.open && dlg.close();

  const rowEl = (r, i) => {
    const acts = r.actions || [];
    const run = (a) => {
      a.run?.(close);
      if (!a.keep) close();
    };
    const el = h(
      'div.search-row',
      { role: 'option', class: i === active ? 'active' : '', 'aria-selected': i === active ? 'true' : 'false', dataset: { kind: r.kind } },
      h('span.search-icon', icon(r.icon || kindIcon(r.kind))),
      h(
        acts.length ? 'button.search-main' : 'div.search-main',
        acts.length ? { type: 'button', title: acts[0].title || acts[0].label, onclick: () => run(acts[0]) } : {},
        h('span.search-title', r.title),
        h('span.search-sub', [r.kindLabel || kindLabel(r.kind), r.sub].filter(Boolean).join(' · ')),
      ),
      acts.length > 1 || (acts.length === 1 && r.showAction)
        ? h(
            'div.search-actions',
            acts.map((a, j) => h(j === 0 ? 'button.small.primary' : 'button.small', { type: 'button', title: a.title || null, onclick: () => run(a) }, a.label)),
          )
        : null,
    );
    el._run = acts.length ? () => run(acts[0]) : null;
    return el;
  };

  const render = () => {
    const q = input.value;
    if (scopeBtn) {
      for (const [b, on] of [[scopeOne, !all], [scopeAll, all]]) {
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
    const found = content ? content(q, { all }) : [];
    // Weitere Treffer außerhalb des Abenteuers (Hinweis mit Umschalter)
    const more = content && !all && q.trim() ? Math.max(0, content(q, { all: true }).length - found.length) : 0;
    const sets = searchSettings(q, { accounts }).map((s) => ({
      kind: 'setting',
      icon: s.entry.map ? 'map' : 'settings',
      title: s.label,
      sub: s.path,
      kindLabel: tr('Einstellung'),
      score: s.score,
      actions: settingActions(s.entry) || [],
      showAction: true,
    }));
    // Einstellungen zuerst, wenn sie besser passen (z.B. „Nebel“ vor „Dorfplatz von Nebelmoor“)
    const settingsFirst = sets.length && (!found.length || sets[0].score >= found[0].score);
    const groups = [
      [tr('Inhalte'), found],
      [tr('Einstellungen'), sets],
    ];
    if (settingsFirst) groups.reverse();
    rows = [];
    const parts = [];
    for (const [title, items] of groups) {
      if (!items.length) continue;
      parts.push(h('div.search-group', title));
      for (const r of items) {
        parts.push(rowEl(r, rows.length));
        rows.push(r);
      }
    }
    if (active >= rows.length) active = Math.max(0, rows.length - 1);
    fill(
      list,
      parts,
      more ? h('button.small.search-more', { type: 'button', onclick: () => ((all = true), render()) }, icon('search'), tr(' {n} weitere Treffer in der ganzen Kampagne', { n: more })) : null,
      rows.length ? null : h('p.muted.search-empty', q.trim() ? tr('Nichts gefunden.') : hint || tr('Tippe, um Inhalte und Einstellungen zu finden – z.B. „Nebel“, „WLAN“ oder „Passwort“.')),
    );
    paintActive(false);
  };
  const rowEls = () => [...list.querySelectorAll('.search-row')];
  const paintActive = (scroll = true) => {
    rowEls().forEach((el, i) => {
      el.classList.toggle('active', i === active);
      el.setAttribute('aria-selected', i === active ? 'true' : 'false');
      if (i === active && scroll) el.scrollIntoView({ block: 'nearest' });
    });
  };

  input.addEventListener('input', () => {
    active = 0;
    render();
  });
  input.addEventListener('keydown', (e) => {
    // Esc schließt (ein Suchfeld leerte sonst erst nur seinen Text)
    if (e.key === 'Escape') {
      e.preventDefault();
      return close();
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = rowEls().length;
      if (!n) return;
      active = (active + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
      paintActive();
    } else if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      rowEls()[active]?._run?.();
    }
  });
  // Tasten gehören dem Dialog (nicht der Karte bzw. dem Kartenbauer dahinter); Esc schließt (Standard des Dialogs)
  dlg.addEventListener('keydown', (e) => e.stopPropagation());
  // Tippen neben den Dialog schließt ihn (der Dialog selbst hat keinen Rand, der Inhalt liegt in .search-box)
  dlg.addEventListener('click', (e) => e.target === dlg && close());
  fill(
    dlg,
    h(
      'div.search-box',
      h(
        'div.search-head',
        h('h3', icon('search'), ' ', tr('Suchen')),
        h('span.search-key.small.muted', shortcutLabel()),
        h('button.search-close', { type: 'button', title: tr('Schließen'), 'aria-label': tr('Schließen'), onclick: close }, icon('x')),
      ),
      scopeBtn ? h('div.search-scope-row', h('span.small.muted', tr('Suchen in:')), scopeBtn) : null,
      input,
      list,
    ),
  );
  dlg.addEventListener('close', () => {
    dlg.remove();
    if (openDlg === dlg) openDlg = null;
  });
  document.body.append(dlg);
  openDlg = dlg;
  dlg.showModal();
  render();
  input.focus();
  return dlg;
}
