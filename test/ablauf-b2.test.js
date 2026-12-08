// Abläufe B, Teil 2 (Umbau Runde 3, Etappe 6, Liste B 11–13):
//  11 „Anzeigen festhalten“ (Frage 9) – Zustand beim Folge-Ziel (server/follow.js), Oberfläche (follow-state.js)
//  12 Suche überall – Einstellungen und Inhalte, deutsch und englisch (search.js)
//  13 eigene Rückfragen der App – kein alert/confirm/prompt des Browsers mehr in public/js
import { test, before, after } from 'node:test';
import { freePort } from './free-port.js';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-ablauf-b2-'));
process.env.SETUP_CODE = 'B2-TEST';
const store = await import('../server/store.js');
const auth = await import('../server/auth.js');
const follow = await import('../server/follow.js');
const { holdState } = await import('../public/js/follow-state.js');
const { normalize, matchScore, SETTINGS_INDEX, SETTING_AREAS, searchSettings, findContent, CONTENT_KINDS, settingPath } = await import('../public/js/search.js');
const { SECTION_IDS } = await import('../public/js/settings-center.js');
const en = (await import('../public/i18n/en.js')).default;

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

// --- 11: Anzeigen festhalten (Server) -------------------------------------------------------------------------------

const campA = store.createCampaign('Kampagne A').id;
const campB = store.createCampaign('Kampagne B').id;
const campC = store.createCampaign('Kampagne C').id;

test('festhalten: andere Kampagne öffnen ändert das Ziel nicht, „hierher holen“ schon', () => {
  const O = follow.OPEN;
  const token = follow.linkFor(O).token;
  assert.equal(follow.linkFor(O).held, false, 'anfangs nicht festgehalten');
  follow.opened(O, campA);
  assert.equal(follow.resolve(token).campaignId, campA);
  // Ein: bleibt bei A
  assert.deepEqual(follow.setHeld(O, true), { token, changed: false });
  assert.equal(follow.linkFor(O).held, true);
  assert.equal(follow.opened(O, campB), null, 'Öffnen von B meldet keinen Wechsel');
  assert.equal(follow.resolve(token).campaignId, campA);
  // resolve() bleibt wie bisher (Anzeigen brauchen „held“ nicht)
  assert.deepEqual(Object.keys(follow.resolve(token)).sort(), ['account', 'campaign', 'campaignId', 'state']);
  // „Hierher holen“: ausdrücklich B, bleibt festgehalten
  assert.deepEqual(follow.setHeld(O, true, campB), { token, changed: true });
  assert.equal(follow.resolve(token).campaignId, campB);
  assert.equal(follow.opened(O, campA), null);
  // Unbekannte Kampagne beim Holen ändert nichts
  assert.equal(follow.setHeld(O, true, 'gibtsnicht').changed, false);
  assert.equal(follow.resolve(token).campaignId, campB);
  // Aus: wie bisher – das nächste Öffnen wechselt
  assert.equal(follow.setHeld(O, false).changed, false);
  assert.equal(follow.opened(O, campA), token);
  assert.equal(follow.resolve(token).campaignId, campA);
  // Aus mit Kampagne: folgt sofort dorthin
  assert.deepEqual(follow.setHeld(O, false, campC), { token, changed: true });
  assert.equal(follow.resolve(token).campaignId, campC);
});

test('festhalten: gelöschte festgehaltene Kampagne – das nächste Öffnen gilt wieder', () => {
  const O = follow.OPEN;
  const tmp = store.createCampaign('Vergänglich').id;
  follow.setHeld(O, true, tmp);
  assert.equal(follow.opened(O, campA), null);
  store.deleteCampaign(tmp);
  assert.equal(follow.resolve(follow.linkFor(O).token).state, 'waiting');
  assert.ok(follow.opened(O, campA), 'nach dem Löschen wechselt das Öffnen wieder');
  assert.equal(follow.linkFor(O).held, true, 'der Schalter bleibt an – jetzt bei A');
  assert.equal(follow.opened(O, campB), null);
  follow.setHeld(O, false);
});

test('festhalten: übersteht Neustart, neuen Link und das erste Konto', async () => {
  const O = follow.OPEN;
  follow.setHeld(O, true, campB);
  const before = follow.linkFor(O).token;
  follow.flush();
  const fresh = await import('../server/follow.js?neustart-b2');
  assert.equal(fresh.linkFor(O).held, true);
  assert.equal(fresh.linkFor(O).campaignId, campB);
  // Neuer Link: Zustand bleibt
  const r = follow.renew(O);
  assert.equal(r.oldToken, before);
  assert.equal(follow.linkFor(O).held, true);
  // Erstes Konto übernimmt das gemeinsame Ziel samt Festhalten
  const pold = auth.setupFirstUser({ code: process.env.SETUP_CODE, name: 'Pold', password: 'geheim123' });
  assert.equal(follow.adoptOpen(pold.id), true);
  assert.equal(follow.linkFor(pold.id).held, true);
  assert.equal(follow.opened(pold.id, campA), null, 'Konto hält weiter fest');
  // Jedes Konto für sich: ein zweites Konto ist nicht festgehalten
  const mia = auth.createUser({ name: 'Mia', password: 'passwort1', role: 'dm' });
  assert.equal(follow.linkFor(mia.id).held, false);
  assert.ok(follow.opened(mia.id, campA));
  assert.equal(follow.setHeld('abcdef123456', true), null, 'unbekannter Besitzer');
});

// --- 11: Oberfläche ------------------------------------------------------------------------------------------------

test('holdState: Schloss, „zeigen gerade“, „Hierher holen“', () => {
  assert.deepEqual(holdState(null, 'a'), { held: false, shows: '', here: false, pull: false });
  assert.deepEqual(holdState({ held: false, state: 'ok', campaignId: 'a', campaign: 'A' }, 'a'), { held: false, shows: 'A', here: true, pull: false });
  assert.deepEqual(holdState({ held: true, state: 'ok', campaignId: 'a', campaign: 'A' }, 'a'), { held: true, shows: 'A', here: true, pull: false });
  assert.deepEqual(holdState({ held: true, state: 'ok', campaignId: 'a', campaign: 'A' }, 'b'), { held: true, shows: 'A', here: false, pull: true });
  // Festgehalten, aber die Anzeigen warten: hierher holen bietet sich an
  assert.deepEqual(holdState({ held: true, state: 'waiting', campaignId: null, campaign: null }, 'b'), { held: true, shows: '', here: false, pull: true });
  // Einstellungen-Seite (keine Kampagne): nie „hierher“
  assert.equal(holdState({ held: true, state: 'ok', campaignId: 'a', campaign: 'A' }).pull, false);
});

test('Schnellmenü „Anzeigen“ und Mein Konto: Schalter, Schloss, Texte übersetzt', () => {
  const menu = read('public/js/displays-menu.js');
  assert.match(menu, /tr\('Anzeigen festhalten'\)/);
  assert.match(menu, /displays-hold/, 'Schloss am Chip');
  assert.match(menu, /'follow-state'/, 'folgt Meldungen anderer Geräte');
  assert.match(read('public/js/screens.js'), /holdRow\(\)/, 'Schalter auch unter Mein Konto bzw. „Anzeigen“');
  for (const k of ['Anzeigen festhalten', 'Festgehalten bei: {name}', ' Hierher holen', '„Folgt mir“-Anzeigen festgehalten bei: {name}', 'Anzeigen festgehalten']) assert.ok(k in en, `Übersetzung fehlt: ${k}`);
});

// --- 12: Suche ------------------------------------------------------------------------------------------------------

test('normalize und matchScore: Umlaute, ß, Wortanfänge, alle Wörter nötig', () => {
  assert.equal(normalize('Größe „Maße“'), 'grosse masse');
  assert.equal(normalize('Ärger'), 'arger');
  assert.equal(matchScore('', 'x'), 1);
  assert.equal(matchScore('nebel', 'Nebel'), 100);
  assert.ok(matchScore('nebel', 'Nebel des Krieges') > matchScore('nebel', 'Dorfplatz von Nebelmoor'));
  assert.ok(matchScore('moor', 'Dorfplatz von Nebelmoor') > 0);
  assert.equal(matchScore('nebel wald', 'Nebelmoor'), 0, 'jedes Wort muss vorkommen');
  assert.ok(matchScore('wald', 'Lichtung', 'Ein Wald voller Nebel') > 0, 'auch in weiteren Texten');
  assert.ok(matchScore('mase', 'Spieltisch-Maße') === 0 && matchScore('masse', 'Spieltisch-Maße') > 0);
});

const top = (q, opts) => searchSettings(q, opts)[0]?.entry.id;

test('Einstellungen finden – Beispiele aus dem Auftrag, deutsch und englisch', () => {
  assert.equal(top('Nebel'), 'map-fog');
  assert.equal(top('fog'), 'map-fog');
  assert.equal(top('WLAN'), 'displays-wifi');
  assert.equal(top('wifi'), 'displays-wifi');
  assert.equal(top('Regelversion'), 'campaign-rules');
  assert.equal(top('rules version'), 'campaign-rules');
  assert.equal(top('Passwort', { accounts: true }), 'account-password');
  assert.equal(top('password', { accounts: true }), 'account-password');
  assert.equal(searchSettings('Passwort', { accounts: false }).some((x) => x.entry.section === 'account'), false, 'ohne Konten kein Mein Konto');
  assert.equal(top('Kalibrierung'), 'displays-table');
  assert.equal(top('Sicherung'), 'campaign-backup');
  assert.equal(top('backup'), 'campaign-backup');
  assert.equal(top('Sprachmodell'), 'services-ai');
  assert.equal(top('Raster'), 'map-grid');
  assert.deepEqual(searchSettings(''), [], 'Einstellungen erst beim Tippen');
  assert.equal(searchSettings('xyzzy').length, 0);
  // Pfad wie in den Einstellungen
  assert.equal(settingPath(SETTINGS_INDEX.find((e) => e.id === 'campaign-rules')), 'Kampagne › Regeln & Kampf');
  assert.equal(settingPath(SETTINGS_INDEX.find((e) => e.id === 'map-fog')), 'Karteneinstellungen');
});

test('Einstellungen der Suche: Bereiche und Abschnitte gibt es, alles übersetzt', () => {
  const sections = [read('public/js/settings-sections.js'), read('public/js/settings-campaign.js')].join('\n');
  const mapSecs = read('public/js/map-settings.js');
  const ids = new Set();
  for (const e of SETTINGS_INDEX) {
    assert.ok(!ids.has(e.id), `doppelt: ${e.id}`);
    ids.add(e.id);
    for (const k of [e.label, e.group].filter(Boolean)) assert.ok(k in en, `Übersetzung fehlt: ${k}`);
    assert.ok(e.kw && e.kw === e.kw.toLowerCase(), `Suchwörter klein: ${e.id}`);
    if (e.map) {
      assert.match(mapSecs, new RegExp(`sec\\(\\s*'${e.map}'`), `Abschnitt der Karteneinstellungen: ${e.map}`);
      continue;
    }
    assert.ok(SECTION_IDS.includes(e.section), `Bereich: ${e.section}`);
    if (e.sub) assert.match(sections, new RegExp(`group\\(\\s*'${e.sub}'`), `Abschnitt ${e.section}/${e.sub}`);
  }
  for (const v of Object.values(SETTING_AREAS)) assert.ok(v in en, `Übersetzung fehlt: ${v}`);
  for (const [, l] of Object.values(CONTENT_KINDS)) assert.ok(l in en, `Übersetzung fehlt: ${l}`);
});

function sample() {
  return {
    adventures: { a1: { id: 'a1', name: 'Der vergiftete Brunnen', order: 1 }, a2: { id: 'a2', name: 'Die Gruft', order: 2 } },
    sessions: {
      s1: { id: 's1', adventureId: 'a1', name: 'Ankunft in Nebelmoor', order: 1, scenes: { x1: { id: 'x1', order: 1, title: 'Am Brunnen', readAloud: 'Nebel liegt über dem Dorf.' }, x2: { id: 'x2', order: 2, title: 'Hinterhalt', readAloud: 'Goblins im Schilf' } } },
      s2: { id: 's2', adventureId: 'a2', name: 'In die Gruft', order: 1, scenes: {} },
    },
    maps: { m1: { id: 'm1', name: 'Dorfplatz von Nebelmoor', kind: 'battle', assetId: 'f1', adventureIds: ['a1'] }, m2: { id: 'm2', name: 'Gruft', kind: 'location', assetId: 'f2', adventureIds: ['a2'] } },
    assets: {
      f1: { id: 'f1', name: 'dorfplatz.webp', kind: 'image', adventureIds: ['a1'] },
      f2: { id: 'f2', name: 'gruft.webp', kind: 'image', adventureIds: ['a2'] },
      h1: { id: 'h1', name: 'Brief der Hexe', kind: 'image', adventureIds: ['a1'] },
      p1: { id: 'p1', name: 'Porträt Hilde', kind: 'image', adventureIds: ['a1'] },
    },
    lore: { l1: { id: 'l1', title: 'Das Nebelmoor', category: 'Ort', content: 'Sumpf voller Irrlichter', adventureIds: ['a1'] }, l2: { id: 'l2', title: 'Die Götter', category: 'Welt', content: '', adventureIds: [] } },
    creatures: { c1: { id: 'c1', name: 'Hilde Grünwald', kind: 'npc', role: 'Kräuterfrau', portraitAssetId: 'p1', adventureIds: ['a1'] }, c2: { id: 'c2', name: 'Goblin', kind: 'monster', cr: '1/4', type: 'humanoid', adventureIds: ['a1', 'a2'] } },
    encounters: { e1: { id: 'e1', name: 'Goblin-Hinterhalt', adventureIds: ['a1'], createdAt: 2 } },
    party: { members: [] },
  };
}

test('Inhalte finden: Karten, Szenen, Sessions, Abenteuer, Kreaturen, Begegnungen, Lore, Handouts', () => {
  const st = sample();
  const kinds = (q, o) => findContent(st, q, o).map((x) => `${x.kind}:${x.id}`);
  assert.deepEqual(kinds('Dorfplatz'), ['map:m1']);
  assert.ok(kinds('Brunnen').includes('adventure:a1') && kinds('Brunnen').includes('scene:x1'));
  assert.equal(findContent(st, 'Brunnen').find((x) => x.kind === 'scene').sessionId, 's1');
  assert.ok(kinds('Goblins').includes('scene:x2'), 'Szene über den Vorlesetext');
  for (const k of ['map:m2', 'session:s2', 'adventure:a2']) assert.ok(kinds('Gruft').includes(k), k);
  assert.ok(kinds('Hilde').includes('creature:c1'));
  assert.ok(kinds('Kräuterfrau').includes('creature:c1'), 'NSC über die Rolle');
  assert.ok(kinds('Hinterhalt').includes('encounter:e1'));
  assert.ok(kinds('Irrlichter').includes('lore:l1'), 'Lore über den Text');
  assert.ok(kinds('Brief').includes('handout:h1'));
  assert.ok(!kinds('webp').length, 'Kartenbilder sind keine Handouts');
  assert.ok(!kinds('Porträt').length, 'Porträts gehören zur Figur, nicht zu den Handouts');
  // Nur dieses Abenteuer
  assert.deepEqual(kinds('Gruft', { advId: 'a1' }).filter((k) => !k.startsWith('adventure:')), []);
  assert.ok(kinds('Goblin', { advId: 'a2' }).includes('creature:c2'), 'Kreatur in mehreren Abenteuern');
  assert.ok(!kinds('Götter', { advId: 'a1' }).length, 'Lore ohne Abenteuer nur in der ganzen Kampagne');
  assert.ok(kinds('Götter').includes('lore:l2'));
  // Leere Suche: wie die frühere Schnellsuche (ohne Szenen, Sessions, Abenteuer)
  const empty = kinds('');
  assert.ok(empty.includes('map:m1') && empty.includes('creature:c1') && empty.includes('handout:h1'));
  assert.ok(!empty.some((k) => /^(scene|session|adventure):/.test(k)));
  // Bester Treffer zuerst: ganzer Name vor Teilwort
  assert.equal(findContent(st, 'Goblin')[0].id, 'c2');
  assert.deepEqual(findContent(null, 'x'), []);
});

test('Suche überall: Lupe und Strg+K in der Kopfzeile, Vorbereitung, Spiel, Einstellungen-Seite', () => {
  const topbar = read('public/js/topbar.js');
  assert.match(topbar, /topbar-search/);
  assert.match(topbar, /e\.key\?\.toLowerCase\(\) !== 'k'/, 'Strg+K / ⌘K');
  assert.match(read('public/js/dm.js'), /search: searchOptions/, 'Spielleitung: Inhalte und Einstellungen');
  assert.match(read('public/js/settings-ui.js'), /pageSearch\(/, 'Einstellungen-Seite');
  assert.doesNotMatch(read('public/js/dm.js'), /currentRoute === 'play' && \(e\.ctrlKey/, 'Strg+K nicht mehr nur im Spiel');
  assert.match(read('public/js/play-scenes.js'), /export function playActions/, 'Spiel-Aktionen der früheren Schnellsuche');
});

// --- 13: eigene Rückfragen ------------------------------------------------------------------------------------------

/** Quelltext ohne Kommentare und Zeichenketten (damit ein Wort in einem Text nicht zählt). */
function code(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/.*$/gm, '$1')
    .replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g, "''");
}

function jsFiles(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? jsFiles(path.join(dir, d.name)) : d.name.endsWith('.js') ? [path.join(dir, d.name)] : []));
}

test('keine Browser-Fenster: kein alert(, confirm(, prompt( in public/js', () => {
  const found = [];
  for (const f of jsFiles('public/js')) {
    const src = code(read(f));
    // Ausnahme: eine eigene Funktion gleichen Namens in derselben Datei (combat.js: prompt = Rückfrage an einen
    // Spieler im Kampfzustand, kein Browser-Fenster)
    const own = new Set([...src.matchAll(/\bfunction\s+(alert|confirm|prompt)\s*\(/g)].map((m) => m[1]));
    for (const m of src.matchAll(/(?<![\w$.])(alert|confirm|prompt)\s*\(/g)) if (!own.has(m[1])) found.push(`${f}: ${m[1]}(`);
    for (const m of src.matchAll(/\b(?:window|globalThis|self)\s*\.\s*(alert|confirm|prompt)\b/g)) found.push(`${f}: window.${m[1]}`);
  }
  assert.deepEqual(found, []);
  // Die Ausnahme ist wirklich lokal
  assert.match(read('public/js/combat.js'), /^function prompt\(tx,/m);
  // Auch die Seiten selbst (Inline-Skripte) nicht
  for (const f of fs.readdirSync(path.join(ROOT, 'public')).filter((x) => x.endsWith('.html'))) {
    assert.doesNotMatch(code(read(path.join('public', f))), /(?<![\w$.])(alert|confirm|prompt)\s*\(/, f);
  }
});

test('App-Dialog: confirm2/alert2/prompt2/copyText – Esc bricht ab, Enter bestätigt, Gefahr mit eigenem Knopf', () => {
  const util = read('public/js/util.js');
  assert.match(util, /export function confirm2\(message, \{ title = '', ok = '', cancel = '', danger = false \} = \{\}\)/);
  assert.match(util, /export async function alert2\(/);
  assert.match(util, /export async function prompt2\(/);
  assert.match(util, /export async function copyText\(/);
  assert.doesNotMatch(code(util), /window\.confirm/);
  assert.match(util, /e\.key !== 'Enter'/, 'Enter bestätigt');
  assert.match(util, /e\.stopPropagation\(\)/, 'Tasten erreichen die Karte dahinter nicht');
  // Gefährliches mit deutlichem Knopf
  for (const f of ['public/js/session-views.js', 'public/js/prep-views.js', 'public/js/dm-map.js', 'public/js/users.js', 'public/js/library-view.js']) {
    assert.match(read(f), /confirm2\([^;]*\{ ok: tr\('Löschen'\), danger: true \}/, f);
  }
  // Kartenbauer: „Nicht übernehmen“ verlässt wie bisher ohne neues Kartenbild
  assert.match(read('public/js/mb-editor.js'), /cancel: tr\('Nicht übernehmen'\)/);
  for (const k of ['OK', 'Abbrechen', 'Löschen', 'Entfernen', 'Leeren', 'Verdecken', 'Übernehmen', 'Nicht übernehmen', 'Weiterschieben', 'Neu starten', 'Entziehen', 'Verwerfen', 'Adresse kopieren:', 'Schließen']) assert.ok(k in en, `Übersetzung fehlt: ${k}`);
});

// --- Ende zu Ende: echter Server -------------------------------------------------------------------------------------

let PORT;
let BASE;
let server;
let dataDir;

async function req(method, url, { body, cookie, headers = {} } = {}) {
  const res = await fetch(BASE + url, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  const set = res.headers.get('set-cookie');
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* kein JSON */
  }
  return { status: res.status, json, cookie: set ? set.split(';')[0] : null };
}

before(async () => {
  PORT = await freePort();
  BASE = `http://127.0.0.1:${PORT}`;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-ablauf-b2-e2e-'));
  server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, SETUP_CODE: 'B2-E2E', DEMO_CAMPAIGN: '0' }, stdio: 'ignore' });
  for (let i = 0; i < 80; i++) {
    try {
      await fetch(`${BASE}/api/version`);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  throw new Error('Server startet nicht');
});
after(async () => {
  if (server && server.exitCode === null) {
    const exited = new Promise((r) => server.once('exit', r));
    server.kill('SIGTERM');
    await exited;
  }
  fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  follow.flush();
  auth.flush();
  fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

test('E2E: /api/follow/hold – offen, Kiosk hält fest, Konten je für sich, Anzeigen dürfen nicht', async () => {
  const a = (await req('POST', '/api/campaigns', { body: { name: 'Alpha' } })).json.id;
  const b = (await req('POST', '/api/campaigns', { body: { name: 'Beta' } })).json.id;
  await req('POST', '/api/follow/opened', { body: { campaignId: a } });
  let link = (await req('GET', '/api/follow')).json;
  assert.equal(link.held, false);
  assert.equal((await req('POST', '/api/follow/hold', { body: {} })).status, 400);
  assert.equal((await req('POST', '/api/follow/hold', { body: { held: 'ja' } })).status, 400);
  link = (await req('POST', '/api/follow/hold', { body: { held: true } })).json;
  assert.equal(link.held, true);
  assert.equal(link.campaignId, a);
  // Kiosk, der dem gemeinsamen Ziel folgt
  const KIOSK = 'pi-b2hold';
  await req('POST', '/api/kiosks/heartbeat', { body: { id: KIOSK, hostname: 'pi' }, headers: { 'x-kiosk-key': 'h'.repeat(43) } });
  assert.equal((await req('PUT', `/api/kiosks/${KIOSK}`, { body: { display: { follow: '*', mode: 'table' } } })).status, 200);
  assert.equal((await req('GET', `/api/kiosks/${KIOSK}/display`)).json.campaign, 'Alpha');
  await req('POST', '/api/follow/opened', { body: { campaignId: b } });
  assert.equal((await req('GET', `/api/follow/t/${link.token}`)).json.campaignId, a, 'festgehalten: Öffnen von Beta ändert nichts');
  assert.equal((await req('GET', `/api/kiosks/${KIOSK}/display`)).json.campaign, 'Alpha', 'der Kiosk hält ebenfalls fest');
  // Anzeige-Antwort unverändert (kein „held“)
  assert.deepEqual((await req('GET', `/api/follow/t/${link.token}`)).json, { state: 'ok', campaignId: a, campaign: 'Alpha', account: null });
  // Hierher holen
  link = (await req('POST', '/api/follow/hold', { body: { held: true, campaignId: b } })).json;
  assert.equal(link.campaignId, b);
  assert.equal((await req('GET', `/api/kiosks/${KIOSK}/display`)).json.campaign, 'Beta');
  // Aus: das nächste Öffnen wechselt wieder
  await req('POST', '/api/follow/hold', { body: { held: false } });
  await req('POST', '/api/follow/opened', { body: { campaignId: a } });
  assert.equal((await req('GET', `/api/kiosks/${KIOSK}/display`)).json.campaign, 'Alpha');
  // Mit Konten: je Konto; Anzeigen (gekoppelte Geräte) dürfen nichts schalten
  const admin = (await req('POST', '/api/auth/setup', { body: { code: 'B2-E2E', name: 'Pold', password: 'geheim123' } })).cookie;
  assert.equal((await req('POST', '/api/follow/hold', { body: { held: true } })).status, 401, 'ohne Anmeldung nicht');
  assert.equal((await req('POST', '/api/follow/hold', { cookie: admin, body: { held: true } })).json.held, true);
  await req('POST', '/api/users', { cookie: admin, body: { name: 'Mia', password: 'passwort1', role: 'dm' } });
  const mia = (await req('POST', '/api/auth/login', { body: { name: 'Mia', password: 'passwort1' } })).cookie;
  assert.equal((await req('GET', '/api/follow', { cookie: mia })).json.held, false, 'Mia hat ihr eigenes Ziel');
  await req('POST', '/api/follow/opened', { cookie: mia, body: { campaignId: b } });
  await req('POST', '/api/follow/opened', { cookie: admin, body: { campaignId: b } });
  assert.equal((await req('GET', '/api/follow', { cookie: admin })).json.campaignId, a, 'Pold hält weiter fest');
  const start = await req('POST', '/api/auth/pair/start', { body: {} });
  await req('POST', '/api/auth/pair/approve', { cookie: admin, body: { code: start.json.code, name: 'TV' } });
  const device = (await req('POST', '/api/auth/pair/poll', { body: { pairId: start.json.pairId } })).cookie;
  assert.equal((await req('POST', '/api/follow/hold', { cookie: device, body: { held: false } })).status, 401);
  assert.equal((await req('GET', '/api/follow', { cookie: admin })).json.held, true);
});
