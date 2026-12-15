// App-Oberfläche einer Kampagne. Spielen ist ein eigener Modus; die Vorbereitung hat zwei Bereiche:
// das gewählte Abenteuer (Sessions, Karten, Handouts, Lore, Kreaturen – nur was dazugehört) und die Kampagne
// (Mediathek mit allem, Gruppe, Bildschirme, Einstellungen).
// Funktioniert eigenständig auf Laptop oder Tablet; weitere Geräte laufen synchron mit.
import { $, h, clear, fill, param, byOrder, sortBy, getImage, fileUrl, preloadImage, toast, apiContext, uid, prompt2, alert2 } from './util.js';
import { Sync } from './sync.js';
import { createMapEditor, TV_ZOOM_MIN, TV_ZOOM_MAX } from './dm-map.js';
import { createPanel, PANELS } from './dm-panels.js';
import { createPrepViews } from './prep-views.js';
import { createScreensView, playerSummary } from './screens.js';
import { LAYOUTS, readLayout, saveLayout, PREFS_EVENT } from './device-prefs.js';
import { useSettingsSheet, openSettings } from './settings-center.js';
import { createCreaturesView, tokenPreset } from './creatures-view.js';
import { icon } from './icons.js';
import { createMoodSelect } from './wled-admin.js';
import { putOnTable } from './table-view.js';
import { mountTopbar, connectionDot, pickerSheet, closePopover, infoTip } from './topbar.js';
import { displaysChip } from './displays-menu.js';
import { navEntries, phoneBar, splitPanels, sheetSnap, legacyRoute, NAV_ACTIVE, SHEET_HEIGHT } from './nav-model.js';
import { tr, lang, LANGUAGES } from './i18n.js';
import { useCampaignUnits } from './units-ui.js';
import { UNIT_SYSTEMS, unitsOf } from '../../shared/units.js';
import { loadAi } from './ai.js';
import { loadBasalt } from './basalt.js';
import { rules, loadRules, createRulesView } from './rules.js';
import { createPartyView } from './party-view.js';
import { createLibraryView } from './library-view.js';
import { createBuilderView } from './mb-editor.js';
import { createAdventuresView } from './adventure-view.js';
import { createCampaignOverview, createAdventureOverview, newAdventure } from './overview-views.js';
import { createScenesView, createReadyView } from './session-views.js';
import { sceneBar, currentScene, mapToScene, playActions } from './play-scenes.js';
import { authState } from './account.js';
import { ENC_PREFIX } from './encounter-view.js';
import { createWrapupView } from './wrapup-view.js';
import { scope, inScope } from './scope-ui.js';
import { SCOPED, adventureOfSession } from '../../shared/scope.js';

const cid = param('c');
if (!cid) location.href = '/';

const store = {
  get(k, d) {
    try {
      return localStorage.getItem(`dm:${cid}:${k}`) ?? d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(`dm:${cid}:${k}`, v);
    } catch {
      /* Speicher nicht verfügbar */
    }
  },
};

const sync = new Sync(cid, 'dm');
// Bis die Kampagne über die Live-Verbindung da ist, keine leere Fläche: nach kurzer Zeit ein Hinweis, nach längerer
// ein Knopf zum Neuladen. Hängt der WebSocket-Aufbau (statt sofort zu scheitern, z.B. durch Virenscanner oder
// Proxy-Software am Rechner), wartete Socket.IO bis zu 20 s – deshalb nach 4 s mit HTTP zuerst neu verbinden.
const bootMain = document.getElementById('main');
let bootHint = null;
const bootTimers = [
  setTimeout(() => bootMain?.append((bootHint = h('div.boot-wait', h('p.muted', tr('Verbinde mit dem Server …'))))), 1500),
  setTimeout(() => {
    const manager = sync.socket.io;
    if (sync.connected || !manager?.opts || manager.opts.transports?.[0] === 'polling') return;
    manager.opts.transports = ['polling', 'websocket'];
    sync.socket.disconnect();
    sync.socket.connect();
  }, 4000),
  setTimeout(() => bootHint?.append(h('p.muted', tr('Das dauert ungewöhnlich lange.')), h('button', { onclick: () => location.reload() }, tr('Neu laden'))), 10000),
];
try {
  await sync.connect();
} catch (err) {
  await alert2(err.message);
  location.href = '/';
} finally {
  bootTimers.forEach(clearTimeout);
  bootHint?.remove();
}
// Einstellungen öffnen sich hier als Blatt über der aktuellen Ansicht – mit dieser Kampagne (settings-center.js)
useSettingsSheet({ campaignId: cid, sync });
// Spieltisch und Spieler-Display zeigen fest die Sprache der Kampagne (Kampagne › Einstellungen) – die Sprache, in der
// jemand die Kampagne öffnet, ändert sie nicht mehr. Nur eine Kampagne ganz ohne Anzeigesprache (vor dem Umbau nie in der
// Spielleitung geöffnet) bekommt einmal die Sprache dieses Geräts fest eingetragen; ohne eigene Einheiten auch die dazu
// passenden, damit beim Spielen nichts von Metern auf Fuß springt.
if (sync.state.display && !LANGUAGES[sync.state.display.lang]) {
  const ops = [{ t: 'set', p: ['display', 'lang'], v: lang }];
  if (!UNIT_SYSTEMS[sync.state.units]) ops.push({ t: 'set', p: ['units'], v: unitsOf(null, lang) });
  sync.do(ops);
}
// „Folgt mir“-Anzeigen (Bildschirme): dem Server melden, welche Kampagne hier offen ist – beim Öffnen, wenn Tab oder
// Fenster wieder nach vorn kommen und (höchstens alle 10 s) wenn hier geklickt oder getippt wird: So kehren die Anzeigen
// nach einem kurzen Blick in eine andere Kampagne (anderer Tab, anderes Fenster, Handy) zurück, sobald hier weitergearbeitet
// wird. Der Server meldet nur echte Wechsel weiter – und keine, solange „Anzeigen festhalten“ an ist (Schnellmenü
// „Anzeigen“, server/follow.js).
{
  let last = 0;
  const announce = (minGap) => {
    if (document.visibilityState !== 'visible' || Date.now() - last < minGap) return;
    last = Date.now();
    fetch('/api/follow/opened', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ campaignId: cid }) }).catch(() => {});
  };
  announce(0);
  document.addEventListener('visibilitychange', () => announce(1000));
  window.addEventListener('focus', () => announce(1000));
  for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => announce(10_000), { capture: true, passive: true });
}
// Eingerichtete Dienste (ohne Einrichtung erscheinen keine KI- bzw. Basalt-Knöpfe, ohne Regelwerk kein Regeltab)
await Promise.all([loadAi(), loadBasalt().then(loadRules)]);
const S = () => sync.state;

// Ebenen der Vorbereitung: Kampagne › Abenteuer › Session. Die Seitenleiste zeigt nur die Seiten der aktuellen
// Ebene, die Pfadleiste oben, wo man gerade ist. Spielen ist ein eigener Modus (oben umschalten).
// Begriffe auf beiden Ebenen gleich (Lore, Kreaturen) – welche Ebene es ist, zeigt der Pfad. „Material“ der Session ist
// im Ablauf aufgegangen (Frage 7); „Konto“ steht im Zahnrad der Kopfzeile. Aufbau: nav-model.js.
const LEVELS = {
  campaign: navEntries('campaign', { rulesEnabled: rules.enabled }),
  adventure: navEntries('adventure'),
  session: navEntries('session'),
};
const LEVEL_OF = Object.fromEntries(Object.entries(LEVELS).flatMap(([lvl, items]) => items.map((e) => [e.route, lvl])));
LEVEL_OF.play = 'play';
LEVEL_OF.builder = 'adventure'; // Kartenbauer: gehört zu den Karten des Abenteuers
// Seiten der Kampagne arbeiten ohne Abenteuer-Filter (Lore und Kreaturen der Kampagne zeigen alles)
const CAMPAIGN_ROUTES = new Set(LEVELS.campaign.map((e) => e.route));
// Welt und Bestiarium nutzen die Seiten Lore und Kreaturen – deren interne Links bleiben auf der Kampagnen-Ebene
const ALIAS = { world: { lore: 'world' }, bestiary: { creatures: 'bestiary' } };

// URL-Parameter: ?session=… setzt die aktive Session, ?map=… öffnet eine Karte
if (param('session') && S().sessions[param('session')] && S().display.sessionId !== param('session')) {
  sync.set(['display', 'sessionId'], param('session'));
}

// ?layout=panel o.ä. legt das Layout dieses Geräts fest (z.B. für eine reine DM-Anzeige) – für alle Kampagnen
if (LAYOUTS[param('layout')]) saveLayout(param('layout'));
// Ohne eigene Wahl überall Karte + Panel – am Handy liegt das Panel unter der Karte (früher war dort „Nur Karte“ Vorgabe,
// dann fehlten beim Spielen Ablauf, Kampf, Kreaturen und Notizen). Eine gespeicherte Wahl bleibt.
// Aufteilung gilt je Gerät für alle Kampagnen (Einstellungen › Dieses Gerät); der früher je Kampagne gemerkte Wert wird
// beim ersten Öffnen übernommen (device-prefs.js)
let layout = readLayout(cid);
// Handy (Frage 5): Karte oben, die Panels darunter als hochziehbares Blatt – eingeklappt (nur die Reiter), halb oder
// fast ganz hoch. Ohne eigene Wahl startet es am Handy eingeklappt (die Karte bleibt groß, die Reiter zeigen, was es
// gibt); ein Tipp auf einen Reiter, eine Szene, ein Stegreif-NSC oder ein Kampfbeginn zieht es halb hoch. Ziehen an der
// Reiterleiste ändert die Höhe. Am Desktop steht das Panel daneben, dort hat das Blatt keine Wirkung.
const narrow = () => matchMedia('(max-width: 800px), (pointer: coarse) and (max-height: 500px)').matches;
const foldSaved = store.get('panelFolded', null);
let sheetState = store.get('panelSheet', null);
if (!['min', 'half', 'full'].includes(sheetState)) sheetState = foldSaved === null ? (narrow() ? 'min' : 'half') : foldSaved === '1' ? 'min' : 'half';
let panelFolded = sheetState === 'min';
// remember: nur Ziehen und der Knopf ⌄ merken sich die Wahl; automatisches Aufklappen (Reiter, Szene, Kampf) gilt nur
// bis zum Neuladen
function setSheet(state, remember = false) {
  sheetState = state;
  panelFolded = state === 'min';
  if (remember) {
    store.set('panelSheet', state);
    store.set('panelFolded', panelFolded ? '1' : '');
  }
  const el = document.querySelector('.play');
  el?.classList.toggle('panel-folded', panelFolded);
  el?.classList.toggle('sheet-full', state === 'full');
}
function foldPanel(on, remember = false) {
  setSheet(on ? 'min' : sheetState === 'min' ? 'half' : sheetState, remember);
}
let localMapId = param('map') || store.get('map', null);
let current = null; // aktuell angezeigter Bereich { el, refresh }
let currentRoute = null;
let currentId = null; // Auswahl der Seite (z.B. Session-ID auf der Session-Ebene)

// --- Abenteuer als Arbeitsbereich ---------------------------------------------------
// Gewähltes Abenteuer (je Gerät gemerkt). Gibt es das gemerkte nicht mehr: das der aktiven Session, sonst das erste.
let adventureId = store.get('adventure', '') || null;
function currentAdventure() {
  const st = S();
  if (adventureId && st.adventures[adventureId]) return adventureId;
  return adventureOfSession(st, st.display.sessionId) || byOrder(st.adventures)[0]?.id || null;
}
function setAdventure(id) {
  adventureId = id || null;
  store.set('adventure', id || '');
  renderCrumbs();
}
/** Abenteuer, in dem gerade gearbeitet wird: beim Spielen das der aktiven Session, auf Kampagnen-Seiten keines. */
function contextAdventure() {
  if (currentRoute === 'play') return adventureOfSession(S(), S().display.sessionId) || currentAdventure();
  if (CAMPAIGN_ROUTES.has(currentRoute)) return null;
  return currentAdventure();
}
scope.current = contextAdventure;
apiContext.adventure = contextAdventure; // Uploads, KI- und Basalt-Bilder landen im Abenteuer
// Neu angelegte Karten, Lore, Kreaturen, Encounter gehören zum Abenteuer, in dem gerade gearbeitet wird
{
  const doOps = sync.do.bind(sync);
  const isNew = (op) => op.t === 'set' && op.p.length === 2 && SCOPED.includes(op.p[0]) && op.v && typeof op.v === 'object' && !op.v.adventureIds && !S()[op.p[0]]?.[op.p[1]];
  sync.do = (...ops) => {
    const adv = contextAdventure();
    const list = ops.flat().filter(Boolean);
    return doOps(adv ? list.map((op) => (isNew(op) ? { ...op, v: { ...op.v, adventureIds: [adv] } } : op)) : list);
  };
}

// --- Navigation ------------------------------------------------------------------

function go(route) {
  let [r, ...rest] = String(route).split('/');
  if (r === 'sessions') r = rest.length ? 'session' : 'adventure'; // frühere Sessions-Seite
  r = ALIAS[currentRoute]?.[r] || r;
  const target = [r, ...rest].join('/');
  if (location.hash === `#${target}`) render();
  else location.hash = target;
}

function play({ mapId, sessionId } = {}) {
  if (sessionId && S().display.sessionId !== sessionId) setSession(sessionId);
  if (mapId) localMapId = mapId;
  go('play');
  if (mapId) openMap(mapId);
}

const prepViews = createPrepViews({ sync, cid, go, play, adventure: currentAdventure, setAdventure });
prepViews.adventures = createAdventuresView({ sync, go, current: currentAdventure, setAdventure });
prepViews.library = createLibraryView({ sync, cid, go, setAdventure });
prepViews.creatures = createCreaturesView({ sync, cid, go, placeCreature: (c) => placeCreature(c) });
prepViews.party = createPartyView({ sync, cid, go });
prepViews.overview = createCampaignOverview({ sync, cid, go, setAdventure, play });
prepViews.adventure = createAdventureOverview({ sync, go, adventure: currentAdventure, setAdventure, play });
prepViews.world = (id) => prepViews.lore(id);
prepViews.bestiary = (id) => prepViews.creatures(id);
prepViews.session = createScenesView({ sync, cid, go, play });
prepViews.ready = createReadyView({ sync, cid, go, play });
prepViews.wrapup = createWrapupView({ sync, cid, go });
prepViews.rules = () => createRulesView({ page: true });
prepViews.builder = createBuilderView({ sync, cid, go, play });

// --- Modus: Vorbereiten | Spielen ------------------------------------------------------
// Vorbereiten = Verwaltung (Sessions, Karten, Lore …) mit Seitenleiste; Spielen = Karte + Panels, ohne Seitenleiste.
// Beim Wechsel zurück in die Vorbereitung öffnet sich die zuletzt genutzte Seite.
const modeEl = $('#modeSwitch');
const prepBtn = h('button', { role: 'tab', title: tr('Vorbereiten: Sessions, Karten, Handouts, Lore, Kreaturen'), onclick: () => go(store.get('lastPrep', 'overview')) }, icon('calendar'), h('span.mode-label', tr(' Vorbereiten')));
const playBtn = h('button', { role: 'tab', title: tr('Spielen: Karte, Szene, Kampf'), onclick: () => go('play') }, icon('play'), h('span.mode-label', tr(' Spielen')));
modeEl.append(prepBtn, playBtn);

const navEl = $('#sidenav');
const navItems = h('div.nav-items');
navEl.append(navItems, h('div.nav-spacer'));

const LEVEL_NAME = () => ({ campaign: tr('Kampagne'), adventure: tr('Abenteuer'), session: tr('Session') });

/**
 * Seitenleiste der Ebene: oben „zurück“ zur übergeordneten Ebene, darunter ihre Seiten. Am Handy ist sie die untere
 * Leiste mit höchstens 5 Einträgen (die 4 wichtigsten + „Mehr“); „zurück“ übernimmt dort der Pfad-Knopf oben.
 */
function renderNav(level, route) {
  const active = NAV_ACTIVE[route] || route;
  const entries = LEVELS[level] || [];
  const { more } = phoneBar(entries);
  // „Einstellungen“ der Kampagne öffnen sich als Blatt über der aktuellen Seite (settings-center.js)
  const open = (r) => (r === 'campaign' ? openSettings('campaign') : go(level === 'session' ? `${r}/${currentId}` : r));
  const up =
    level === 'adventure'
      ? h('button.nav-up', { title: tr('Zur Kampagne'), onclick: () => go('overview') }, h('span.nav-icon', icon('chevronLeft')), h('span.nav-label', tr('Kampagne')))
      : level === 'session'
        ? h('button.nav-up', { title: tr('Zum Abenteuer'), onclick: () => go('adventure') }, h('span.nav-icon', icon('chevronLeft')), h('span.nav-label', tr('Abenteuer')))
        : null;
  const moreBtn = more.length
    ? h(
        'button.nav-more',
        {
          type: 'button',
          class: more.some((e) => e.route === active) ? 'active' : '',
          title: more.map((e) => e.label).join(' · '),
          'aria-haspopup': 'dialog',
          onclick: (ev) => pickerSheet(ev.currentTarget, [{ title: LEVEL_NAME()[level], items: more.map((e) => ({ icon: e.icon, label: e.label, current: e.route === active, onclick: () => open(e.route) })) }], { title: tr('Mehr') }),
        },
        h('span.nav-icon', icon('more')),
        h('span.nav-label', tr('Mehr')),
      )
    : null;
  // Lore und Kreaturen gibt es auf beiden Ebenen: im Abenteuer mit Zusatz, dass nur dessen Einträge gemeint sind
  const scoped = level === 'adventure' ? { lore: tr('Lore dieses Abenteuers – alles der Kampagne unter Kampagne › Lore'), creatures: tr('Kreaturen und Begegnungen dieses Abenteuers – alle der Kampagne unter Kampagne › Kreaturen') } : {};
  fill(
    navItems,
    up,
    h('div.nav-section', { class: `lvl-${level}` }, LEVEL_NAME()[level] || ''),
    entries.map((e) =>
      h(
        'button',
        { dataset: { route: e.route }, class: [e.route === active && 'active', e.extra && 'nav-extra', e.short && 'has-short'].filter(Boolean).join(' '), title: scoped[e.route] || e.label, 'aria-current': e.route === active ? 'page' : null, onclick: () => open(e.route) },
        h('span.nav-icon', icon(e.icon)),
        h('span.nav-label', h('span.nav-label-long', e.label), e.short ? h('span.nav-label-short', e.short) : null, scoped[e.route] ? h('span.nav-sub', tr('im Abenteuer')) : null),
      ),
    ),
    moreBtn,
  );
  navEl.dataset.level = level;
}

// --- Pfadleiste: Kampagne › Abenteuer › Session ---------------------------------------
// Am Desktop die Leiste mit Auswahllisten, am Handy ein Knopf mit dem Namen der aktuellen Ebene, der ein Auswahlblatt
// mit allen Ebenen öffnet (Kampagnen, Kampagne, Abenteuer, Session; beim Spielen die aktive Session).
const crumbsEl = h('nav.crumbs', { 'aria-label': tr('Wo du gerade bist') });
const pathBtn = h('button.path-btn', { type: 'button', 'aria-haspopup': 'dialog', title: tr('Ebene wechseln: Kampagnen, Kampagne, Abenteuer, Session') });
const pathWrap = h('div.topbar-path', crumbsEl, pathBtn);
$('#campaignName').replaceWith(pathWrap);
pathBtn.addEventListener('click', () => openPathSheet());

/** Inhalt des Pfad-Blatts (Handy): alle Ebenen, die aktuelle markiert. */
function openPathSheet() {
  const st = S();
  const level = LEVEL_OF[currentRoute] || 'campaign';
  const adv = level === 'play' ? adventureOfSession(st, st.display.sessionId) || currentAdventure() : currentAdventure();
  const sid = level === 'session' ? currentId : null;
  const sessions = sortBy(Object.values(st.sessions).filter((x) => x.adventureId === adv), (x) => x.order);
  const sections = [
    { title: tr('Kampagnen'), items: [{ icon: 'home', label: tr('Alle Kampagnen'), href: '/' }] },
    { title: tr('Kampagne'), items: [{ icon: 'folder', label: st.name, current: level === 'campaign', onclick: () => go('overview') }] },
    {
      title: tr('Abenteuer'),
      items: [
        ...byOrder(st.adventures).map((a) => ({ icon: 'flag', label: a.name, current: level === 'adventure' && a.id === adv, onclick: () => (setAdventure(a.id), go('adventure')) })),
        { icon: 'plus', label: tr('Neues Abenteuer …'), onclick: async () => {
          const id = await newAdventure(sync);
          if (id) (setAdventure(id), go('adventure'));
        } },
      ],
    },
  ];
  if (level === 'play') {
    // Beim Spielen: welche Session läuft (gilt für alle Geräte) – statt der kleinen Auswahl in der Kopfzeile
    const pad = (n) => String(n ?? 0).padStart(15, '0');
    const all = sortBy(Object.values(st.sessions), (x) => `${pad(st.adventures[x.adventureId]?.order)}|${pad(x.order)}`);
    sections.push({
      title: tr('Aktive Session (für alle Geräte)'),
      items: [
        { icon: 'x', label: tr('– keine –'), current: !st.sessions[st.display.sessionId], onclick: () => setSession('') },
        ...all.map((x) => ({ icon: 'play', label: x.name, sub: st.adventures[x.adventureId]?.name || '', current: x.id === st.display.sessionId, onclick: () => setSession(x.id) })),
      ],
    });
  } else if (adv) {
    sections.push({ title: tr('Session'), items: sessions.map((x) => ({ icon: 'calendar', label: x.name, current: x.id === sid, onclick: () => go(`session/${x.id}`) })) });
  }
  pickerSheet(pathBtn, sections, { title: tr('Wo du gerade bist') });
}

let crumbSig = '';
function renderCrumbs(force = false) {
  const st = S();
  const level = LEVEL_OF[currentRoute] || 'campaign';
  const adv = currentAdventure();
  const sid = level === 'session' ? currentId : null;
  const advs = byOrder(st.adventures);
  const sessions = sortBy(Object.values(st.sessions).filter((x) => x.adventureId === adv), (x) => x.order);
  const active = st.sessions[st.display.sessionId];
  const sig = JSON.stringify([level, adv, sid, st.name, advs.map((a) => [a.id, a.name]), sessions.map((x) => [x.id, x.name]), active?.id, active?.name]);
  if (sig === crumbSig && !force) return;
  crumbSig = sig;
  // Handy: Knopf mit dem Namen der aktuellen Ebene (zweizeilig statt mitten im Wort gekürzt)
  const here =
    level === 'session' ? [ 'calendar', st.sessions[sid]?.name || tr('Session')] : level === 'adventure' ? ['flag', st.adventures[adv]?.name || tr('Abenteuer')] : level === 'play' ? ['play', active?.name || st.name] : ['folder', st.name];
  fill(pathBtn, icon(here[0]), h('span.path-text', h('span.path-level', level === 'play' ? (active ? tr('Aktive Session') : tr('Kampagne')) : LEVEL_NAME()[level]), h('span.path-name', here[1])), icon('chevronDown', { className: 'path-chevron' }));
  pathBtn.setAttribute('aria-label', `${tr('Wo du gerade bist')}: ${here[1]}`);
  const sep = () => h('span.crumb-sep', '›');
  const home = h('button.crumb', { class: level === 'campaign' ? 'here' : '', title: tr('Kampagnen-Übersicht'), onclick: () => go('overview') }, icon('folder'), h('span.crumb-text', ` ${st.name}`));
  if (level === 'play') return fill(crumbsEl, home);
  const advSel = h(
    'select.crumb-select',
    { class: level === 'adventure' ? 'here' : '', title: tr('Abenteuer öffnen oder wechseln') },
    level === 'campaign' ? h('option', { value: '' }, tr('Abenteuer öffnen …')) : null,
    advs.map((a) => h('option', { value: a.id, selected: level !== 'campaign' && a.id === adv }, a.name)),
    h('option', { value: '__new' }, tr('+ Neues Abenteuer …')),
  );
  advSel.addEventListener('change', async () => {
    let id = advSel.value;
    if (id === '__new') id = await newAdventure(sync);
    if (!id) return renderCrumbs(true);
    setAdventure(id);
    go(level === 'adventure' && currentRoute !== 'adventure' ? currentRoute : 'adventure');
  });
  const parts = [home, sep(), advSel];
  if (level === 'session') {
    const sesSel = h('select.crumb-select.here', { title: tr('Session wechseln') }, sessions.map((x) => h('option', { value: x.id, selected: x.id === sid }, x.name)));
    sesSel.addEventListener('change', () => go(`${currentRoute}/${sesSel.value}`));
    parts.push(sep(), sesSel);
  }
  fill(crumbsEl, ...parts);
}
// „Konto“ unten in der Seitenleiste ist entfallen: Mein Konto steht im Zahnrad-Menü der Kopfzeile

function render() {
  closePopover();
  let [name = 'play', id = null, sub = null] = location.hash.slice(1).split('/');
  // Alte Links: #sessions (frühere Sessions-Seite), #material (im Ablauf aufgegangen) – Adresse ersetzen, nicht stapeln
  const moved = legacyRoute(name, id);
  if (moved) {
    history.replaceState(history.state, '', `#${moved}`);
    return render();
  }
  // Alte Links auf Kampagne › Einstellungen: Übersicht zeigen, Einstellungen als Blatt darüber
  if (name === 'campaign') {
    openSettings('campaign', { sub: id || null });
    return go('overview');
  }
  let route = LEVEL_OF[name] ? name : 'overview';
  // Session-Ebene: deren Abenteuer gilt; Abenteuer-Ebene ohne Abenteuer → Abenteuer-Liste der Kampagne
  if (LEVEL_OF[route] === 'session') {
    const sess = S().sessions[id];
    if (!sess) return go('adventure');
    if (sess.adventureId && S().adventures[sess.adventureId] && sess.adventureId !== adventureId) {
      adventureId = sess.adventureId;
      store.set('adventure', adventureId);
    }
  }
  if (LEVEL_OF[route] === 'adventure' && !currentAdventure()) route = 'adventures';
  currentRoute = route;
  currentId = id;
  const playing = route === 'play';
  if (!playing) renderNav(LEVEL_OF[route], route);
  document.body.classList.toggle('mode-play', playing);
  prepBtn.classList.toggle('active', !playing);
  playBtn.classList.toggle('active', playing);
  if (!playing) store.set('lastPrep', location.hash.slice(1) || route);
  if (route === 'play') {
    current = playView;
  } else if (route === 'screens') {
    current = createScreensView({ sync, cid, centerTv });
  } else {
    const fn = prepViews[route] || prepViews.sessions;
    current = fn(id || null);
  }
  fill($('#main'), current.el);
  renderCrumbs();
  // Handy: Listen-/Detail-Seiten zeigen entweder die Liste oder (mit Auswahl) nur die Details + „Zurück“
  const split = current.el.matches?.('.split') ? current.el : null;
  if (split) {
    // Erste Spalte = Übersicht (Liste bzw. bei den Handouts die Bildersammlung), zweite = Details
    const [master, detail] = split.children;
    master?.classList.add('master');
    detail?.classList.add('detail');
  }
  const hasDetail = !!(split && id && id !== 'encounters');
  document.body.classList.toggle('has-detail', hasDetail);
  // Handy, Detailansicht: „Zurück zur Liste“ über dem Inhalt (früher als „‹ Übersicht“ in der Kopfzeile)
  fill($('#detailBar'), hasDetail ? h('button.small.detail-back', { type: 'button', onclick: () => go(route) }, icon('chevronLeft'), tr(' Zurück zur Liste')) : null);
  // Kartenbauer: Seitenleiste eingeklappt (mehr Platz für die Karte), „Karten“ bleibt markiert
  document.body.classList.toggle('nav-collapsed', route === 'builder');
  // #session/<id>/material: zum Material der Session (früher eigene Seite „Material“)
  if (sub && LEVEL_OF[route] === 'session') requestAnimationFrame(() => current.el.querySelector?.(`[data-anchor="${CSS.escape(sub)}"]`)?.scrollIntoView({ block: 'start' }));
  if (route === 'play') playView.refresh(new Set(['*']));
}
window.addEventListener('hashchange', render);

function setLayout(l) {
  layout = l;
  saveLayout(l);
  playView = buildPlay();
  if (currentRoute === 'play') render();
}
// Einstellungen › Dieses Gerät (Blatt): Aufteilung, Werkzeugleiste oder Lineal geändert → Spielansicht neu aufbauen
window.addEventListener(PREFS_EVENT, (e) => {
  if (LAYOUTS[e.detail?.layout]) return setLayout(e.detail.layout);
  playView = buildPlay();
  if (currentRoute === 'play') render();
});

// --- Spielen ---------------------------------------------------------------------

let editor = null;

const currentMapId = () => {
  const id = editor ? editor.mapId : localMapId;
  if (id && S().maps[id]) return id;
  // Begleit-Instanz ohne eigene Karte folgt dem Spieltisch
  return S().display.table.mapId || null;
};

function openMap(id) {
  localMapId = id;
  store.set('map', id || '');
  editor?.setMap(id);
  // Beim Kartenwechsel alles zur Karte (Notizen, Handouts, Lore) direkt anzeigen – außer man spielt gerade nach
  // Drehbuch (Panel „Ablauf“): dann bleibt die Szene vorn
  const first = playView.panels[0];
  if (id && first && first.current !== 'map' && first.current !== 'scene') first.show('map');
  playView.refresh(new Set(['maps']));
}

function centerTv() {
  if (editor) editor.centerTvHere();
  else {
    const m = S().maps[currentMapId()];
    if (m) putOnTable(sync, m.id, { cx: (m.width || 0) / 2, cy: (m.height || 0) / 2 });
  }
}

/** Kreatur als Token setzen: ins Spiel wechseln und das Token-Werkzeug vorbereiten. */
function placeCreature(c) {
  if (layout === 'panel' || layout === 'panels') return toast(tr('In diesem Layout gibt es keine Karte – auf dem Gerät mit der Karte setzen.'));
  if (currentRoute !== 'play') go('play');
  editor?.armToken(tokenPreset(c));
}

/** Werte einer Kreatur im Panel „Kreaturen“ aufklappen. */
function showCreature(id) {
  if (currentRoute !== 'play') go('play');
  if (panelFolded) foldPanel(false);
  const target = playView.panels.find((p) => p.current === 'creatures') || playView.panels[0];
  if (target.current !== 'creatures') target.show('creatures');
  setTimeout(() => window.dispatchEvent(new CustomEvent('show-creature', { detail: id })), 0);
}

/** Panel im Spiel nach vorn holen (z.B. „Ablauf“ nach dem Wechsel der Szene). */
function showPanel(name) {
  if (currentRoute !== 'play') go('play');
  if (panelFolded) foldPanel(false);
  const target = playView.panels.find((p) => p.current === name) || playView.panels[0];
  if (target && target.current !== name) target.show(name);
}

// openSearch: Suche (Stegreif › „Schnellsuche“) – über die Kopfzeile (topbar, siehe unten)
let topbar = null;
const panelCtx = { sync, cid, openMap, currentMapId, centerTv, placeCreature, showCreature, go, showPanel, menuButton, setSession, adventure: currentAdventure, openSearch: () => topbar?.search.open() };

// --- Suche: Strg+K (⌘K) bzw. Lupe in der Kopfzeile, in Vorbereitung und Spiel (search.js) -------------------------
// Findet Inhalte (Karten, Szenen, Sessions, Abenteuer, Kreaturen, Begegnungen, Lore, Handouts) und Einstellungen.
// Beim Spielen behält jeder Treffer die Aktionen der früheren Schnellsuche (play-scenes.js), in der Vorbereitung führt
// er zur passenden Seite; beides lässt sich auf das Abenteuer beschränken, an dem gerade gearbeitet wird.
async function searchOptions() {
  const [st, { findContent }] = await Promise.all([authState().catch(() => null), import('./search.js')]);
  const adv = contextAdventure();
  return {
    accounts: !!st?.active,
    adventure: adv ? S().adventures[adv]?.name || null : null,
    content: (q, { all }) =>
      findContent(S(), q, { advId: all ? null : adv }).map((hit) => ({ ...hit, actions: currentRoute === 'play' && hit.kind !== 'adventure' ? playActions(panelCtx, hit) : prepActions(hit) })),
    settingActions,
  };
}

/** Treffer in der Vorbereitung: zur Seite des Elements – in seinem Abenteuer, ohne Abenteuer auf der Kampagnen-Ebene. */
function prepActions(hit) {
  const x = hit.item;
  const open = (advRoute, campaignRoute) => () => {
    const st = S();
    const cur = currentAdventure();
    const a = x.adventureIds?.includes(cur) ? cur : x.adventureIds?.find((id) => st.adventures[id]) || null;
    if (!a) return go(campaignRoute);
    if (a !== cur) setAdventure(a);
    go(advRoute);
  };
  const OPEN = tr('Öffnen');
  switch (hit.kind) {
    case 'map':
      return [{ label: OPEN, run: open(`maps/${x.id}`, `library/maps:${x.id}`) }, { label: tr('Spielen'), title: tr('Karte im Spiel öffnen'), run: () => play({ mapId: x.id }) }];
    case 'handout':
      return [{ label: OPEN, run: open(`assets/${x.id}`, `library/assets:${x.id}`) }];
    case 'lore':
      return [{ label: OPEN, run: open(`lore/${x.id}`, `world/${x.id}`) }];
    case 'creature':
      return [{ label: OPEN, run: open(`creatures/${x.id}`, `bestiary/${x.id}`) }];
    case 'encounter':
      return [{ label: OPEN, run: open(`creatures/${ENC_PREFIX}${x.id}`, `bestiary/${ENC_PREFIX}${x.id}`) }];
    case 'session':
      return [{ label: OPEN, run: () => go(`session/${x.id}`) }, { label: tr('Spielen'), title: tr('Diese Session spielen (wird für alle Geräte die aktive Session)'), run: () => play({ sessionId: x.id }) }];
    case 'scene':
      return [{ label: OPEN, run: () => go(`session/${hit.sessionId}/scene-${x.id}`) }];
    case 'adventure':
      return [{ label: OPEN, run: () => (setAdventure(x.id), go('adventure')) }];
    default:
      return [];
  }
}

/**
 * Treffer „Einstellung“: Bereich der Einstellungen als Blatt öffnen. Karteneinstellungen gelten je Karte: die offene
 * Karte (beim Spielen bzw. im Kartenbauer), sonst die auf dem Spieltisch – dazu „Karten“ zum Auswählen.
 */
function settingActions(entry) {
  if (!entry.map) return [{ label: tr('Öffnen'), run: () => openSettings(entry.section, { sub: entry.sub }) }];
  const st = S();
  const here = currentRoute === 'play' ? currentMapId() : currentRoute === 'maps' || currentRoute === 'builder' ? currentId : null;
  const mapId = st.maps[here] ? here : st.maps[st.display.table.mapId] ? st.display.table.mapId : null;
  return [
    mapId ? { label: tr('Karte „{name}“ einstellen', { name: st.maps[mapId].name }), run: () => openMapSection(mapId, entry.map) } : null,
    { label: tr('Karten'), title: tr('Karte wählen und dort „Karte einstellen“'), run: () => go('maps') },
  ].filter(Boolean);
}

/** Karteneinstellungen einer Karte öffnen und zum Abschnitt springen (Raster, Nebel, Licht, Stimmung, Reise). */
async function openMapSection(mapId, sec) {
  const { openMapSettings } = await import('./map-settings.js');
  const dlg = openMapSettings(sync, mapId);
  const part = dlg?.querySelector(`[data-sec="${CSS.escape(sec)}"]`);
  if (!part) return;
  part.open = true;
  part.scrollIntoView({ block: 'start' });
}

/** Aufteilung beim Spielen direkt im Spiel umschalten (gilt für dieses Gerät, wie unter Einstellungen › Dieses Gerät). */
const layoutItems = () => Object.entries(LAYOUTS).map(([k, label]) => ({ icon: k === 'map' ? 'map' : k === 'full' ? 'layout' : 'note', label, current: k === layout, onclick: () => k !== layout && setLayout(k) }));

/**
 * Handy: Reiterleiste als Griff des hochziehbaren Blatts – nach oben ziehen zeigt mehr Panel, nach unten mehr Karte.
 * Ein kurzer Tipp bleibt ein Tipp auf den Reiter; erst ab 8 px Bewegung wird gezogen.
 */
function sheetDrag(handle) {
  let start = null;
  let dragging = false;
  let swallow = false;
  // Bewegung und Loslassen am ganzen Fenster verfolgen (der Finger bzw. die Maus verlässt die Leiste beim Ziehen)
  const move = (e) => {
    if (!start || e.pointerId !== start.id) return;
    const dy = e.clientY - start.y;
    if (!dragging && Math.abs(dy) < 8) return;
    if (!dragging) {
      dragging = true;
      start.playEl.classList.add('sheet-dragging');
    }
    const px = Math.max(56, Math.min(start.total * 0.9, start.h - dy));
    start.playEl.style.setProperty('--sheet-drag', `${Math.round(px)}px`);
  };
  const end = (e) => {
    if (!start || e.pointerId !== start.id) return;
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    if (dragging) {
      const ratio = start.col.getBoundingClientRect().height / start.total;
      start.playEl.classList.remove('sheet-dragging');
      start.playEl.style.removeProperty('--sheet-drag');
      setSheet(sheetSnap(ratio), true);
      swallow = true;
      setTimeout(() => (swallow = false), 0);
    }
    start = null;
    dragging = false;
  };
  handle.addEventListener('pointerdown', (e) => {
    if (!narrow() || e.button > 0) return;
    const playEl = handle.closest('.play');
    const col = handle.closest('.panel-col');
    if (!playEl || !col) return;
    start = { y: e.clientY, h: col.getBoundingClientRect().height, total: playEl.getBoundingClientRect().height, id: e.pointerId, playEl, col };
    dragging = false;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  });
  // Nach dem Ziehen keinen Reiter auslösen
  handle.addEventListener('click', (e) => swallow && (e.stopPropagation(), e.preventDefault()), true);
}

/**
 * Spalte mit Panel-Reitern. Ablauf · Kampf · Kreaturen · Notizen stehen immer da; Karte, Lore und Regeln stehen unter
 * „Mehr“, wenn die Spalte schmal ist (Handy, Tablet, Panel neben der Karte) – sonst als eigene Reiter. „Mehr“ enthält
 * außerdem die Aufteilung beim Spielen (Umschalter direkt im Spiel).
 */
function panelColumn(key, fallback) {
  let cur = store.get(key, fallback);
  const available = Object.keys(PANELS).filter((p) => p !== 'rules' || rules.enabled);
  if (!available.includes(cur)) cur = fallback;
  const { main, extra } = splitPanels(available);
  const body = h('div.panel-body');
  const tabs = h('div.tabs', { role: 'tablist' });
  const moreBtn = h('button.tab-more', { type: 'button', 'aria-haspopup': 'dialog', title: tr('Weitere Panels und Aufteilung') });
  let panel = null;
  const paintMore = () => {
    const x = extra.includes(cur) ? cur : null;
    moreBtn.classList.toggle('active', !!x);
    fill(moreBtn, h('span.tab-icon', icon(x ? PANELS[x][0] : 'more')), h('span.tab-label', x ? PANELS[x][1] : tr('Mehr')));
  };
  const show = (name) => {
    cur = name;
    store.set(key, name);
    for (const b of tabs.querySelectorAll('[data-p]')) b.classList.toggle('active', b.dataset.p === name);
    paintMore();
    panel = createPanel(name, panelCtx);
    fill(body, panel.el);
  };
  for (const name of [...main, ...extra]) {
    const [iconName, label] = PANELS[name];
    // Am Handy: Reiter tippen klappt ein eingeklapptes Panel wieder auf
    tabs.append(h('button', { dataset: { p: name }, class: extra.includes(name) ? 'tab-extra' : '', role: 'tab', onclick: () => (panelFolded && foldPanel(false), show(name)), title: label }, h('span.tab-icon', icon(iconName)), h('span.tab-label', label)));
  }
  moreBtn.addEventListener('click', () => {
    // Stehen die übrigen Panels schon als Reiter da (breite Spalte), zeigt „Mehr“ nur die Aufteilung
    const hidden = [...tabs.querySelectorAll('.tab-extra')].some((b) => getComputedStyle(b).display === 'none');
    pickerSheet(
      moreBtn,
      [
        hidden ? { title: tr('Weitere Panels'), items: extra.map((p) => ({ icon: PANELS[p][0], label: PANELS[p][1], current: p === cur, onclick: () => (panelFolded && foldPanel(false), show(p)) })) } : null,
        { title: tr('Aufteilung auf diesem Gerät'), items: layoutItems() },
      ],
      { title: tr('Mehr') },
    );
  });
  tabs.append(moreBtn);
  if (key === 'panel1' && layout === 'full') {
    tabs.append(h('button.tab-fold', { type: 'button', title: tr('Panel ein- oder ausklappen (mehr Platz für die Karte)'), 'aria-label': tr('Panel ein- oder ausklappen (mehr Platz für die Karte)'), onclick: () => (sheetState === 'min' ? setSheet('half', true) : setSheet('min', true)) }, h('span.tab-icon', icon('chevronDown'))));
    sheetDrag(tabs);
  }
  show(cur);
  return {
    el: h('div.panel-col', tabs, body),
    api: {
      refresh: (changed) => panel?.refresh(changed),
      show,
      get current() {
        return cur;
      },
    },
  };
}

/**
 * Kartenleiste: bei aktiver Session nur die Karten der aktiven Szene (Szenenkarte und Übersichtskarte fürs
 * Spieler-Display aus ihrer Einrichtung), ohne Session alle – ein Tipp wechselt. Andere Karten kommen im Spiel über
 * eine Stegreif-Szene dazu. Die gerade offene Karte steht immer darin, auch wenn sie nicht zur Szene gehört, z.B. frisch
 * aus dem Kartenbauer – mit „Zur Szene“.
 */
function mapStrip() {
  // Links fest die Aktionen für die offene Karte (bleiben am Handy und Tablet sichtbar), rechts die Liste zum Wischen
  const actions = h('div.mapstrip-actions');
  const scroller = h('div.mapstrip-scroll');
  const el = h('div.mapstrip', actions, scroller);
  let sig = '';
  const render = () => {
    const st = S();
    const session = st.sessions[st.display.sessionId];
    const scene = session ? currentScene(st) : null;
    const pl = scene?.setup?.player;
    // Karten der aktiven Szene: ihre Karte und die Übersichtskarte fürs Spieler-Display (je nur einmal)
    const sceneIds = [...new Set([scene?.mapId, pl?.mode === 'map' ? pl.mapId : null].filter((id) => id && st.maps[id]))];
    // Nur neu aufbauen, wenn sich Karten, Session, Szene oder Anzeigen geändert haben
    const next = JSON.stringify([currentMapId(), st.display.sessionId, session?.mapIds, scene?.id, sceneIds, Object.values(st.maps).map((m) => [m.id, m.name, m.assetId, m.adventureIds]), st.display.table.mapId, st.display.table.blackout, st.display.player.mode, st.display.player.mapId]);
    if (next === sig) return;
    sig = next;
    const sceneMaps = sceneIds.map((id) => st.maps[id]);
    const all = byOrder(st.maps).filter(inScope); // ohne Session: die Karten des Abenteuers
    // Mit aktiver Session nur die Karten der Szene – auch wenn sie keine hat (dann ein Hinweis statt aller)
    const onlySession = !!session;
    const active = currentMapId();
    const open = st.maps[active] || null;
    let list = onlySession ? sceneMaps : all;
    // Offene Karte, die nicht in der Liste steht: vorn anzeigen (gestrichelt), damit man sieht, was offen ist
    const outside = !!open && !list.some((m) => m.id === open.id);
    if (outside) list = [open, ...list];
    const items = list.map((m) => {
      const live = [
        st.display.table.mapId === m.id && !st.display.table.blackout && icon('monitor', { title: tr('auf dem Tisch') }),
        st.display.player.mode === 'map' && st.display.player.mapId === m.id && icon('image', { title: tr('beim Spieler-Display') }),
      ].filter(Boolean);
      const extra = outside && m.id === open.id;
      return h(
        'button.mapstrip-item',
        { class: [m.id === active && 'current', extra && 'outside'].filter(Boolean).join(' '), title: extra ? tr('{name} – offen, gehört nicht zu dieser Liste', { name: m.name }) : m.name, onclick: () => openMap(m.id) },
        // ohne Kartenbild (im Kartenbauer nicht übernommen): Platzhalter statt eines kaputten Bildes
        st.assets[m.assetId] ? h('img', { src: fileUrl(cid, st.assets[m.assetId]), alt: '', loading: 'lazy' }) : h('span.mapstrip-noimg', { title: tr('Noch kein Kartenbild') }, icon('map')),
        h('span.name', m.name),
        live.length ? h('span.live', live) : null,
      );
    });
    // Offene Karte der aktuellen Szene zuordnen (bei geplanten Szenen als Stegreif-Szene)
    const toScene = session && open && !sceneIds.includes(open.id);
    // Langer Text am Desktop, kurzer am Handy (CSS)
    const label = (long, short) => [h('span.lbl-long', long), h('span.lbl-short', short)];
    fill(
      actions,
      toScene
        ? h(
            'button.small',
            {
              // Hat die Szene schon eine andere Karte, entsteht dahinter eine Stegreif-Szene (die Planung bleibt)
              title: scene && !scene.mapId && scene.improvised ? tr('Offene Karte „{name}“ der Szene „{scene}“ zuordnen', { name: open.name, scene: scene.title }) : tr('Offene Karte „{name}“ als neue Stegreif-Szene', { name: open.name }),
              onclick: () => mapToScene(sync, open.id),
            },
            icon('calendar'),
            label(tr(' Zur Szene'), tr(' Szene')),
          )
        : null,
    );
    actions.hidden = !toScene;
    fill(
      scroller,
      h('span.strip-label', onlySession ? tr('Karten der Szene') : tr('Alle Karten')),
      items.length
        ? items
        : onlySession
          ? h('span.small.muted', tr('Diese Szene hat keine Karte – andere Karten über „Stegreif“ › „Stegreif-Szene“.'))
          : h('span.small.muted', tr('Noch keine Karten – unter „Karten“ hochladen.')),
      onlySession ? null : h('button.small', { onclick: () => go('maps'), title: tr('Karte hochladen oder bearbeiten') }, icon('plus'), tr(' Karte')),
    );
    // Die offene Karte in den sichtbaren Bereich der Liste holen
    requestAnimationFrame(() => {
      const cur = scroller.querySelector('.mapstrip-item.current');
      if (!cur) return;
      const left = cur.offsetLeft - scroller.offsetLeft;
      if (left < scroller.scrollLeft || left + cur.offsetWidth > scroller.scrollLeft + scroller.clientWidth) scroller.scrollLeft = Math.max(0, left - 8);
    });
  };
  render();
  return { el, render };
}

/** Größe des Tischausschnitts: kleiner = mehr Karte (z.B. Weltkarten), 100 % = 1 Feld je Zoll. */
function tvZoomControls(zoom) {
  const set = (z) => sync.set(['display', 'table', 'zoom'], Math.round(Math.max(TV_ZOOM_MIN, Math.min(TV_ZOOM_MAX, z)) * 100) / 100);
  return h(
    'span.quick-zoom',
    { style: { display: 'inline-flex', alignItems: 'center', gap: '2px' } },
    h('button.small', { title: tr('Mehr Karte auf dem Tisch (Ausschnitt größer)'), onclick: () => set(zoom / 1.25) }, '−'),
    h('span.small', { style: { minWidth: '3.4em', textAlign: 'center' }, title: tr('Maßstab auf dem Tisch – 100 % = 1 Feld je Zoll') }, `${Math.round(zoom * 100)} %`),
    h('button.small', { title: tr('Weniger Karte auf dem Tisch (Ausschnitt kleiner)'), onclick: () => set(zoom * 1.25) }, '+'),
    zoom !== 1 ? h('button.small', { title: tr('Maßstabsgetreu: 1 Feld = 1 Zoll'), onclick: () => set(1) }, '1:1') : null,
  );
}

/**
 * Kleines Aufklappmenü über einem Knopf (öffnet nach oben – die Leiste steht unten). Bleibt nach einem Neuaufbau
 * der Leiste offen, solange es nicht geschlossen wurde.
 */
let openMenu = null;
function menuButton(key, label, buildContent, attrs = {}) {
  const wrap = h('span.quick-menu');
  const toggle = (on) => {
    openMenu = on ? key : null;
    wrap.classList.toggle('open', on);
  };
  const btn = h('button.small', { ...attrs, onclick: (e) => (e.stopPropagation(), toggle(openMenu !== key)) }, label, ' ', icon('chevronDown'));
  const panel = h('div.quick-menu-panel', { onclick: (e) => e.stopPropagation() }, buildContent());
  wrap.append(btn, panel);
  if (openMenu === key) wrap.classList.add('open');
  return wrap;
}
document.addEventListener('click', () => {
  if (!openMenu) return;
  openMenu = null;
  for (const m of document.querySelectorAll('.quick-menu.open')) m.classList.remove('open');
});

/** Leiste unter der Karte: was zeigen Spieltisch und Spieler-Display? Eine Zeile, Seltenes im Menü „Ausschnitt“. */
function quickBar() {
  const el = h('div.map-quick');
  const mood = createMoodSelect(sync); // LED-Stimmung (nur sichtbar, wenn WLED eingerichtet ist)
  let sig = '';
  const render = () => {
    const st = S();
    const id = editor?.mapId;
    const d = st.display;
    const next = JSON.stringify([id, d.table.mapId, d.table.blackout, d.table.fit, d.table.zoom, d.player, !!st.maps[id]]);
    if (next === sig) return;
    sig = next;
    const m = st.maps[id];
    if (!m) return fill(el, h('span.quick-label', tr('Wähle oben eine Karte.')), h('span.grow'), layoutMenu());
    const onTable = d.table.mapId === id;
    const toPlayers = d.player.mode === 'map' && d.player.mapId === id;
    const zoom = d.table.zoom || 1;
    const viewLabel = d.table.fit ? tr('Ganze Karte') : tr('Ausschnitt {round} %', { round: Math.round(zoom * 100) });
    fill(
      el,
      h(
        'span.quick-group',
        h('span.quick-label', icon('monitor'), h('span.ql-text', tr(' Spieltisch'))),
        onTable
          ? [
              h('span.quick-state', { title: tr('Diese Karte liegt auf dem Spieltisch') }, icon('check'), h('span.qs-text', tr(' diese Karte'))),
              h('button.small', { class: d.table.blackout ? 'active' : '', title: tr('Tisch abdunkeln (Pausenbildschirm)'), onclick: () => sync.set(['display', 'table', 'blackout'], !d.table.blackout) }, d.table.blackout ? [icon('sun'), h('span.qs-text', tr(' Einblenden'))] : [icon('moon'), h('span.qs-text', tr(' Verdunkeln'))]),
              menuButton('view', [h('span.qs-icon', icon(d.table.fit ? 'maximize' : 'crosshair')), h('span.qs-text', ` ${viewLabel}`)], () => [
                h('button.small', { onclick: centerTv, title: tr('Ausschnitt des Spieltischs auf die aktuelle Ansicht setzen') }, icon('crosshair'), tr(' Spieltisch hierher')),
                h(
                  'button.small',
                  { class: d.table.fit ? 'active' : '', title: tr('Ganze Karte auf dem Tisch (z.B. Reise-/Weltkarten)'), onclick: () => sync.merge(['display', 'table'], { fit: !d.table.fit }) },
                  icon('maximize'),
                  tr(' Ganze Karte'),
                ),
                !d.table.fit ? h('div.row', { style: { gap: '4px' } }, h('span.small.muted', tr('Größe')), tvZoomControls(zoom), infoTip(tr('Maßstab auf dem Tisch – 100 % = 1 Feld je Zoll'), { label: tr('Größe') })) : null,
                h('div.small.muted', { style: { maxWidth: '230px' } }, tr('Tipp: Mit dem Werkzeug „Tischausschnitt“ den Rahmen auf der Karte verschieben oder an den Ecken größer ziehen.')),
              ]),
            ]
          : h('button.small.primary', { onclick: () => putOnTable(sync, id, { blackout: false }) }, tr('Auf den Tisch')),
      ),
      h(
        'span.quick-group',
        h('span.quick-label', icon('image'), h('span.ql-text', tr(' Spieler-Display'))),
        toPlayers
          ? h(
              'span.quick-state',
              icon('check'),
              h('span.qs-text', d.player.rect ? tr(' Ausschnitt') : tr(' diese Karte')),
              // Ausschnitt fürs Spieler-Display: Rahmen auf der Karte aufziehen (auch am Handy)
              m.assetId ? h('button.small.icon-only', { class: d.player.rect ? 'active' : '', title: tr('Ausschnitt für das Spieler-Display wählen'), onclick: () => pickPlayerRect(id) }, icon('crosshair')) : null,
              h('button.small.icon-only', { title: tr('Spieler-Display leeren'), onclick: () => sync.merge(['display', 'player'], { mode: 'blank' }) }, icon('x')),
            )
          : [
              h('button.small', { title: tr('Karte zeigen'), onclick: () => sync.merge(['display', 'player'], { mode: 'map', mapId: id, rect: null }) }, h('span.qs-icon', icon('eye')), h('span.qs-text', tr(' Karte zeigen'))),
              d.player.mode !== 'blank'
                ? h('span.quick-state.other', { title: `${tr('Das zeigt das Spieler-Display gerade')}: ${playerSummary(st)}` }, h('span.qs-text', playerSummary(st)), h('button.small.icon-only', { title: tr('Spieler-Display leeren'), onclick: () => sync.merge(['display', 'player'], { mode: 'blank' }) }, icon('x')))
                : null,
            ],
      ),
      h('span.grow'),
      mood,
      layoutMenu(),
    );
  };
  render();
  return { el, render };
}

/** Ausschnitt des Spieler-Displays auf der gezeigten Karte wählen (ganze Karte: ohne Rahmen). */
async function pickPlayerRect(mapId) {
  const { pickRect } = await import('./scene-setup-ui.js');
  const p = S().display.player;
  const res = await pickRect({ cid, st: S(), mapId, rect: p.mapId === mapId ? p.rect : null, title: tr('Ausschnitt für das Spieler-Display'), hint: tr('Rahmen aufziehen: Das Spieler-Display zeigt nur diesen Teil der Karte (Nebel wie gewohnt).') });
  if (res && S().display.player.mapId === mapId) sync.merge(['display', 'player'], { rect: res.rect });
}

/** Umschalter der Aufteilung in der Leiste unter der Karte (öffnet nach oben, rechtsbündig). */
function layoutMenu() {
  const m = menuButton('layout', [icon('layout'), h('span.quick-layout-label', tr(' Aufteilung'))], () => [h('div.small.muted', tr('Aufteilung auf diesem Gerät')), ...layoutItems().map((it) => h('button.small.quick-layout-item', { type: 'button', class: it.current ? 'active' : '', onclick: it.onclick }, it.label))], { title: tr('Aufteilung auf diesem Gerät'), 'aria-label': tr('Aufteilung auf diesem Gerät') });
  m.classList.add('align-end');
  return m;
}

function buildPlay() {
  editor = null;
  const panels = [];
  const el = h('div.play', { class: `layout-${layout}${panelFolded ? ' panel-folded' : ''}${sheetState === 'full' ? ' sheet-full' : ''}` });
  let strip = null;
  let quick = null;
  let scenes = null;
  if (layout === 'full' || layout === 'map') {
    // openMap/go: Orte einer Regionalkarte öffnen ihre Stadtkarte bzw. erzeugen sie im Kartenbauer
    editor = createMapEditor(sync, cid, { onShowCreature: showCreature, openMap, go });
    scenes = sceneBar(panelCtx); // Szenen der Session + Werkzeugkasten für Spontanes
    strip = mapStrip();
    quick = quickBar();
    el.append(h('div.play-main', scenes.el, strip.el, editor.el, quick.el));
    const first = localMapId && S().maps[localMapId] ? localMapId : S().display.table.mapId || byOrder(S().maps)[0]?.id || null;
    editor.setMap(first);
    localMapId = first;
  }
  const col1 = panelColumn('panel1', 'scene');
  el.append(col1.el);
  panels.push(col1.api);
  if (layout === 'panels') {
    const col2 = panelColumn('panel2', 'init');
    el.append(col2.el);
    panels.push(col2.api);
  }
  return {
    el,
    panels,
    refresh(changed) {
      editor?.refresh(changed);
      panels.forEach((p) => p.refresh(changed));
      strip?.render();
      quick?.render();
      scenes?.render();
    },
  };
}

let playView = buildPlay();

// --- Kopfzeile -------------------------------------------------------------------

const sessionSel = $('#sessionSel');

function setSession(id) {
  const ops = [{ t: 'set', p: ['display', 'sessionId'], v: id || null }];
  if (id && S().sessions[id]?.status === 'planned') ops.push({ t: 'set', p: ['sessions', id, 'status'], v: 'active' });
  sync.do(ops);
}
sessionSel.addEventListener('change', () => setSession(sessionSel.value));

function refreshHeader() {
  const st = S();
  renderCrumbs();
  document.title = st.name;
  const pad = (n) => String(n ?? 0).padStart(15, '0');
  const sessions = sortBy(Object.values(st.sessions), (s) => `${pad(st.adventures[s.adventureId]?.order)}|${pad(s.order)}`);
  // Nach Abenteuer gruppiert: in der Auswahl steht nur der Session-Name (vorher „Abenteuer · Session“ – bei langen
  // Abenteuernamen war die Session selbst nicht mehr zu sehen)
  const opt = (s) => h('option', { value: s.id, selected: s.id === st.display.sessionId }, s.name);
  const groups = [];
  for (const s of sessions) {
    const adv = st.adventures[s.adventureId]?.name || '';
    if (groups.at(-1)?.adv !== adv) groups.push({ adv, list: [] });
    groups.at(-1).list.push(s);
  }
  clear(sessionSel).append(h('option', { value: '' }, tr('– keine –')), ...groups.flatMap((g) => (g.adv ? [h('optgroup', { label: g.adv }, g.list.map(opt))] : g.list.map(opt))));
  const active = st.sessions[st.display.sessionId];
  const activeAdv = active && st.adventures[active.adventureId]?.name;
  sessionSel.title = active ? `${tr('Aktive Session')}: ${activeAdv ? `${activeAdv} · ` : ''}${active.name}` : tr('Aktive Session');
  displays.refresh();
}

// Rechte Seite der Kopfzeile (wie auf allen Seiten): Anzeigen (Schnellmenü, das Spiel bleibt offen) · Regel-Code (nur
// wenn die Regelseite an ist) · Verbindungspunkt (Text nur bei Störung) · Zahnrad (Einstellungen als Blatt, Konto …)
const displays = displaysChip({ sync, cid, go });
const conn = connectionDot();
// Lupe und Strg+K: Suche über Inhalte und Einstellungen (searchOptions)
topbar = mountTopbar(document.querySelector('header.topbar'), { conn, extra: [displays.el], search: searchOptions });
// Am Handy ist die Kopfzeile der Spielleitung voll: die Lupe weicht, „Suchen …“ steht dann im Zahnrad-Menü
topbar.search.button.classList.add('narrow-hide');
sync.onStatus((s) => {
  conn.set(!!s.connected);
  if (s.state) refreshHeader();
});

// Karten der aktiven Session vorladen (fliegender Wechsel)
function preload() {
  const st = S();
  for (const id of st.sessions[st.display.sessionId]?.mapIds || []) {
    const m = st.maps[id];
    if (m) preloadImage(fileUrl(cid, st.assets[m.assetId]));
  }
}

let combatRunning = !!S().initiative?.started;
useCampaignUnits(S());
sync.on((changed) => {
  if (changed.has('*') || changed.has('units')) useCampaignUnits(S());
  refreshHeader();
  current?.refresh?.(changed);
  // Kampf hat gerade begonnen: das Kampf-Panel nach vorn holen (im zweiten Panel steht es ohnehin)
  const running = !!S().initiative?.started;
  if (running && !combatRunning && currentRoute === 'play' && layout !== 'panels') {
    playView.panels[0]?.show('init');
    if (panelFolded && narrow()) foldPanel(false);
  }
  combatRunning = running;
  if (changed.has('*') || changed.has('display')) preload();
  // Bildmaße nachtragen, falls noch unbekannt
  const m = S().maps[currentMapId()];
  if (m && !m.width) {
    const img = getImage(fileUrl(cid, S().assets[m.assetId]));
    if (img) sync.merge(['maps', m.id], { width: img.naturalWidth, height: img.naturalHeight });
  }
});
sync.onFx((fx) => {
  if (fx.type === 'ping') editor?.renderer.addPing(fx);
  if (fx.type === 'spell') editor?.renderer.addSpell(fx);
});

refreshHeader();
render();
preload();
