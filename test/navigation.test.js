// Navigation und Handy (Umbau Runde 2, Etappe 3): Seiten je Ebene, untere Leiste am Handy mit höchstens 5 Einträgen,
// Panel-Reiter beim Spielen, alte Adressen, hochziehbares Panel, Zahnrad-Menü, „Noch einzurichten“ auf der Startseite,
// Material der Session im Ablauf (Frage 7) und einheitliche Begriffe (Frage 8).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { navEntries, phoneBar, splitPanels, legacyRoute, sheetSnap, PANEL_MAIN, PHONE_MAX, NAV_ACTIVE } from '../public/js/nav-model.js';
import { setupTodo, tableMeasured } from '../public/js/setup-todo.js';
import { sessionMaterial } from '../public/js/session-material.js';
import { gearItems, manualUrl } from '../public/js/topbar.js';
import { DEFAULT_SETTINGS } from '../shared/calibration.js';
import en from '../public/i18n/en.js';

const routes = (level, opts) => navEntries(level, opts).map((e) => e.route);
const labels = (level, opts) => navEntries(level, opts).map((e) => e.label);

test('Seitenleiste: Kampagne, Abenteuer, Session wie im Vorschlag (ohne Konto und Material)', () => {
  assert.deepEqual(labels('campaign'), ['Übersicht', 'Abenteuer', 'Gruppe', 'Lore', 'Kreaturen', 'Mediathek', 'Anzeigen', 'Einstellungen']);
  assert.deepEqual(labels('campaign', { rulesEnabled: true }), ['Übersicht', 'Abenteuer', 'Gruppe', 'Lore', 'Kreaturen', 'Mediathek', 'Anzeigen', 'Regeln', 'Einstellungen']);
  assert.deepEqual(labels('adventure'), ['Übersicht', 'Karten', 'Handouts', 'Lore', 'Kreaturen & Begegnungen']);
  assert.deepEqual(labels('session'), ['Ablauf', 'Bereit?', 'Nachbereitung']);
  // Routen bleiben (Lesezeichen): Lore und Kreaturen der Kampagne heißen intern weiter world/bestiary
  assert.ok(routes('campaign').includes('world') && routes('campaign').includes('bestiary'));
  assert.ok(!routes('campaign').includes('account'));
  assert.ok(!routes('session').includes('material'));
  // Kartenbauer: „Karten“ markiert
  assert.equal(NAV_ACTIVE.builder, 'maps');
});

test('untere Leiste am Handy: höchstens 5 Einträge (4 wichtigste + „Mehr“)', () => {
  for (const level of ['campaign', 'adventure', 'session']) {
    for (const rulesEnabled of [false, true]) {
      const bar = phoneBar(navEntries(level, { rulesEnabled }));
      assert.ok(bar.count <= PHONE_MAX, `${level}: ${bar.count}`);
      // Nichts geht verloren: was nicht in der Leiste steht, steht unter „Mehr“
      assert.equal(bar.visible.length + bar.more.length, navEntries(level, { rulesEnabled }).length);
    }
  }
  const campaign = phoneBar(navEntries('campaign', { rulesEnabled: true }));
  assert.deepEqual(campaign.visible.map((e) => e.route), ['overview', 'adventures', 'party', 'bestiary']);
  assert.deepEqual(campaign.more.map((e) => e.route), ['world', 'library', 'screens', 'rules', 'campaign']);
  // Abenteuer: 5 Einträge passen ohne „Mehr“; lange Beschriftung hat eine kurze für die Leiste
  const adv = phoneBar(navEntries('adventure'));
  assert.equal(adv.more.length, 0);
  assert.equal(navEntries('adventure').find((e) => e.route === 'creatures').short, 'Kreaturen');
});

test('Panel-Reiter beim Spielen: Ablauf · Kampf · Kreaturen · Notizen, der Rest unter „Mehr“', () => {
  assert.deepEqual(PANEL_MAIN, ['scene', 'init', 'creatures', 'notes']);
  const { main, extra } = splitPanels(['scene', 'map', 'init', 'creatures', 'notes', 'lore', 'rules']);
  assert.deepEqual(main, ['scene', 'init', 'creatures', 'notes']);
  assert.deepEqual(extra, ['map', 'lore', 'rules']);
  assert.deepEqual(splitPanels(['scene', 'map', 'init', 'creatures', 'notes', 'lore']).extra, ['map', 'lore']);
});

test('alte Adressen: #material und #sessions führen in den Ablauf', () => {
  assert.equal(legacyRoute('material', 'abc'), 'session/abc/material');
  assert.equal(legacyRoute('material', null), 'adventure');
  assert.equal(legacyRoute('sessions', 'abc'), 'session/abc');
  assert.equal(legacyRoute('sessions', null), 'adventure');
  for (const r of ['play', 'overview', 'session', 'maps', 'builder', 'world', 'bestiary', 'screens']) assert.equal(legacyRoute(r, 'x'), null);
});

test('hochziehbares Panel am Handy: Höhe → eingeklappt, halb, fast ganz', () => {
  assert.equal(sheetSnap(0), 'min');
  assert.equal(sheetSnap(0.1), 'min');
  assert.equal(sheetSnap(0.3), 'half');
  assert.equal(sheetSnap(0.5), 'half');
  assert.equal(sheetSnap(0.7), 'full');
  assert.equal(sheetSnap(0.95), 'full');
  assert.equal(sheetSnap(NaN), 'min');
});

test('Zahnrad-Menü: Einstellungen · Mein Konto · Handbuch · Abmelden; ohne Konten „Anmeldung einrichten“', () => {
  assert.deepEqual(gearItems({ accounts: true }).map((i) => i.id), ['settings', 'account', 'manual', 'logout']);
  assert.deepEqual(gearItems({ accounts: false }).map((i) => i.id), ['settings', 'login', 'manual']);
  for (const i of [...gearItems({ accounts: true }), ...gearItems()]) assert.ok(i.label in en, `Übersetzung fehlt: ${i.label}`);
  assert.match(manualUrl('de'), /handbuch\.md$/);
  assert.match(manualUrl('en'), /manual\.md$/);
});

test('Startseite: „Noch einzurichten“ – wer es darf, solange etwas fehlt', () => {
  // offener Betrieb: Anmeldung fehlt immer
  let t = setupTodo({ accounts: false, admin: true, aiText: true, tableSet: true });
  assert.equal(t.show, true);
  assert.deepEqual(t.items.filter((i) => !i.done).map((i) => i.id), ['login']);
  // alles erledigt: Karte verschwindet
  assert.equal(setupTodo({ accounts: true, admin: true, aiText: true, tableSet: true }).show, false);
  // Admin, Sprachmodell fehlt
  t = setupTodo({ accounts: true, admin: true, aiText: false, tableSet: true });
  assert.deepEqual(t.items.filter((i) => !i.done).map((i) => i.id), ['ai']);
  // Spielleitung ohne Adminrecht richtet nichts ein: keine Karte
  assert.equal(setupTodo({ accounts: true, admin: false, aiText: false, tableSet: false }).show, false);
  // Spieltisch-Maße: eingetragen, sobald sie von der Vorgabe abweichen
  assert.equal(tableMeasured({ table: { ...DEFAULT_SETTINGS.table } }), false);
  const k = Object.keys(DEFAULT_SETTINGS.table)[0];
  assert.equal(tableMeasured({ table: { ...DEFAULT_SETTINGS.table, [k]: typeof DEFAULT_SETTINGS.table[k] === 'number' ? DEFAULT_SETTINGS.table[k] + 1 : 'x' } }), true);
  assert.equal(tableMeasured(null), false);
  // Sprachmodell und Spieltisch-Maße lassen sich ausblenden, die Anmeldung nicht
  t = setupTodo({ accounts: true, admin: true, aiText: false, tableSet: false, dismissed: ['ai', 'table'] });
  assert.equal(t.show, false);
  t = setupTodo({ accounts: false, admin: true, aiText: false, tableSet: false, dismissed: ['ai', 'table', 'login'] });
  assert.deepEqual(t.items.filter((i) => !i.done).map((i) => i.id), ['login']);
  assert.equal(setupTodo({ accounts: true, aiText: false, tableSet: true, dismissed: 'kaputt' }).show, true);
});

test('Material der Session: aus den Szenen und das Fach „ohne Szene“', () => {
  const st = {
    maps: { m1: { id: 'm1' }, m2: { id: 'm2' }, m3: { id: 'm3' } },
    assets: { a1: { id: 'a1' }, a2: { id: 'a2' } },
    lore: { l1: { id: 'l1' }, l2: { id: 'l2' } },
    creatures: { c1: { id: 'c1' } },
    encounters: { e1: { id: 'e1' } },
  };
  const session = {
    mapIds: ['m1', 'm2', 'gone'],
    assetIds: ['a1', 'a2'],
    loreIds: ['l2'],
    scenes: {
      s2: { id: 's2', order: 2, mapId: 'm1', assetIds: ['a1'], creatureIds: ['c1'], loreIds: [], encounterId: 'e1' },
      s1: { id: 's1', order: 1, mapId: 'm1', assetIds: [], creatureIds: ['c1', 'weg'], loreIds: ['l1'], encounterId: null },
    },
  };
  const m = sessionMaterial(st, session);
  assert.deepEqual(m.fromScenes.maps, [{ id: 'm1', scenes: [1, 2] }]);
  assert.deepEqual(m.fromScenes.assets, [{ id: 'a1', scenes: [2] }]);
  assert.deepEqual(m.fromScenes.lore, [{ id: 'l1', scenes: [1] }]);
  assert.deepEqual(m.fromScenes.creatures, [{ id: 'c1', scenes: [1, 2] }]);
  assert.deepEqual(m.fromScenes.encounters, [{ id: 'e1', scenes: [2] }]);
  // ohne Szene: was zur Session gehört, aber in keiner Szene steht; Gelöschtes fällt weg
  assert.deepEqual(m.loose, { maps: ['m2'], assets: ['a2'], lore: ['l2'] });
  // alte Session ohne Szenen und ohne Felder
  assert.deepEqual(sessionMaterial(st, { mapIds: ['m3'] }).loose, { maps: ['m3'], assets: [], lore: [] });
  assert.deepEqual(sessionMaterial(st, {}).fromScenes.maps, []);
});

// --- Begriffe (Frage 8): alte Bezeichnungen kommen in Oberflächentexten nicht mehr vor ---------------------------------

const unquote = (q, s) => (q === "'" ? s.replace(/\\'/g, "'") : s.replace(/\\"/g, '"'));
function uiTexts() {
  const keys = new Set();
  for (const f of fs.readdirSync('public/js', { recursive: true })) {
    if (!f.endsWith('.js')) continue;
    const src = fs.readFileSync(path.join('public/js', f), 'utf8');
    for (const m of src.matchAll(/(?<![\w.$])tr\((['"])((?:\\.|(?!\1).)*)\1/g)) keys.add(unquote(m[1], m[2]));
  }
  for (const f of fs.readdirSync('public').filter((x) => x.endsWith('.html'))) {
    const src = fs.readFileSync(path.join('public', f), 'utf8');
    for (const m of src.matchAll(/<(\w+)[^>]*\sdata-t>([^<]+)</g)) keys.add(m[2].trim());
  }
  return [...keys];
}

test('einheitliche Begriffe in der Oberfläche (deutsch)', () => {
  const OLD = [/Bestiarium/, /Spontan/i, /\bBildschirme\b/, /NSCs & /, /Spieler-Anzeige/, /Spieltisch-Anzeige/, /Tischanzeige/, /liegende[nr]? TV/, /Szene sichern/, /Szene laden/, /\bEncounter/, /Spieler-Bildschirm/, /Spieleransicht/];
  const bad = uiTexts().filter((k) => OLD.some((re) => re.test(k)));
  assert.deepEqual(bad, []);
});

test('einheitliche Begriffe in der Oberfläche (englisch)', () => {
  const OLD = [/Bestiary/, /Spontaneous/i, /\bScreens\b/, /Save scene/i, /Load scene/i, /\bTable display\b/i, /player screen/i];
  const bad = uiTexts()
    .filter((k) => k in en)
    .map((k) => en[k])
    .filter((v) => OLD.some((re) => re.test(v)));
  assert.deepEqual(bad, []);
  // Kernbegriffe
  for (const [de, eng] of [['Spieltisch', 'Game table'], ['Spieler-Display', 'Player display'], ['Begegnung', 'Encounter'], ['Kreaturen', 'Creatures'], ['Lore', 'Lore'], ['Anzeigen', 'Displays'], [' Bauplan sichern', ' Save blueprint'], [' Stegreif', ' Improvise']]) assert.equal(en[de], eng, de);
});

// --- Seiten ---------------------------------------------------------------------------------------------------------

test('Seiten: Vergrößern erlaubt, Logo „Kampagnen“ beschriftet, eine Kopfzeile', () => {
  const dm = fs.readFileSync('public/dm.html', 'utf8');
  assert.doesNotMatch(dm, /user-scalable=no/);
  for (const f of ['dm.html', 'index.html', 'settings.html']) {
    const src = fs.readFileSync(path.join('public', f), 'utf8');
    assert.match(src, /class="brand"[^>]*>.*<span class="brand-text" data-t>Kampagnen<\/span><\/a>/, f);
  }
  // Startseite: Sprache, Dienste, TV-Kalibrierung und „Anmeldung einrichten“ stecken im Zahnrad (topbar.js)
  const index = fs.readFileSync('public/index.html', 'utf8');
  assert.doesNotMatch(index, /settings\.html#overview|TV-Kalibrierung|id="account"/);
  // Chips „Tisch“/„Spieler“, die das Spiel verließen, gibt es nicht mehr – dafür das Schnellmenü „Anzeigen“
  assert.doesNotMatch(dm, /tableChip|playerChip|mobileBack/);
  const js = fs.readFileSync('public/js/dm.js', 'utf8');
  assert.doesNotMatch(js, /go\('screens'\)\);?\s*\n?.*Chip/);
  assert.match(js, /displaysChip\(/);
});
