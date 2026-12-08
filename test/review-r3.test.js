// Nachbesserungen nach der Gesamtprüfung von Runde 3: Englisch als Rückfallsprache (Oberfläche und Server), alte
// Protokollzeilen ohne Schadensart, Geländevorschlag aus englischen Kartennamen, „Gegner würfeln“ im Protokoll,
// Bauplan einer neuen Karte ohne 404, übersetzbare Texte, die bisher fest im Code standen.
import { test, before, after } from 'node:test';
import { freePort } from './free-port.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import accepts from 'accepts';
import en from '../public/i18n/en.js';
import { legacyTranslator } from '../public/js/i18n.js';
import { langOf } from '../server/i18n.js';
import { terrainFromText } from '../public/js/random-encounter.js';
import { applyOps } from '../shared/ops.js';
import { setRandom } from '../public/js/rules5e.js';
import * as C from '../public/js/combat.js';

const src = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

/** Anfrage-Attrappe wie bei Express: get(kopf) und acceptsLanguages(...) aus dem Paket „accepts“. */
const fakeReq = (headers = {}) => {
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return { headers: lower, get: (k) => lower[k.toLowerCase()], acceptsLanguages: (...a) => accepts({ headers: lower }).languages(...a) };
};

test('Server: Englisch, wenn der Browser weder Deutsch noch Englisch nennt; Deutsch nur, wenn er es vor Englisch nennt', () => {
  assert.equal(langOf(fakeReq({ 'accept-language': 'fr-FR,fr;q=0.9' })), 'en');
  assert.equal(langOf(fakeReq({ 'accept-language': 'es-ES,es;q=0.9' })), 'en');
  assert.equal(langOf(fakeReq({ 'accept-language': 'nl-NL' })), 'en');
  assert.equal(langOf(fakeReq({ 'accept-language': 'de-DE,de;q=0.9,en;q=0.8' })), 'de');
  assert.equal(langOf(fakeReq({ 'accept-language': 'en-US,en;q=0.9,de;q=0.8' })), 'en');
  assert.equal(langOf(fakeReq({ 'accept-language': 'fr-FR,de;q=0.7,en;q=0.5' })), 'de', 'die erste genannte von de/en zählt');
  assert.equal(langOf(fakeReq({ 'accept-language': 'fr-FR, *;q=0.5' })), 'en', '„*“ wählt nicht Deutsch');
  // ohne Angabe (Werkzeuge, Kiosk-Agent, Tests): wie bisher die Ausgangstexte
  assert.equal(langOf(fakeReq({})), 'de');
  assert.equal(langOf(fakeReq({ 'accept-language': '*' })), 'de');
  // die Oberfläche schickt ihre Sprache mit (X-Lang) – das geht vor
  assert.equal(langOf(fakeReq({ 'x-lang': 'de', 'accept-language': 'fr' })), 'de');
  assert.equal(langOf(fakeReq({ 'x-lang': 'en', 'accept-language': 'de' })), 'en');
});

test('Oberfläche: Englisch als Rückfall für fremde Browsersprachen (i18n.js und die Weiterleitungsseiten)', async () => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const hadWindow = 'window' in globalThis;
  const load = async (languages, n) => {
    Object.defineProperty(globalThis, 'navigator', { value: { languages, language: languages[0] }, configurable: true, writable: true });
    globalThis.window = globalThis;
    try {
      return (await import(`../public/js/i18n.js?r3=${n}`)).lang;
    } finally {
      if (!hadWindow) delete globalThis.window;
    }
  };
  try {
    assert.equal(await load(['fr-FR', 'fr'], 1), 'en');
    assert.equal(await load(['es-ES'], 2), 'en');
    assert.equal(await load(['de-DE', 'de', 'en'], 3), 'de');
    assert.equal(await load(['fr-FR', 'de'], 4), 'de');
    assert.equal(await load(['en-GB', 'de'], 5), 'en');
  } finally {
    if (saved) Object.defineProperty(globalThis, 'navigator', saved);
    else delete globalThis.navigator;
  }
  for (const f of ['public/users.html', 'public/ai.html']) {
    const s = src(f);
    assert.ok(s.includes("[0] || 'en';"), `${f}: Rückfall Englisch`);
    assert.ok(!s.includes("[0] || 'de';"), `${f}: kein Rückfall auf Deutsch`);
  }
});

test('Alte Protokollzeilen aus 0.63.0: Schaden ohne Art wird übersetzt', () => {
  const legacy = legacyTranslator(en);
  assert.equal(legacy('Mira erleidet 8-Schaden → 12/20 TP'), 'Mira takes 8 damage → 12/20 HP');
  assert.equal(legacy('Wolf erleidet 7 Feuer-Schaden → 4/11 TP'), 'Wolf takes 7 Fire damage → 4/11 HP', 'mit Art wie bisher');
});

test('Geländevorschlag: englische Kartennamen (Ortsname vorn) wie die deutschen', () => {
  assert.equal(terrainFromText('Mistmoor village square'), 'urban');
  assert.equal(terrainFromText('Dorfplatz von Nebelmoor'), 'urban');
  assert.equal(terrainFromText('Ravenmoor harbour'), 'coast');
  assert.equal(terrainFromText('Village by the moor'), 'urban', 'beide am Wortanfang: das vordere zählt');
  assert.equal(terrainFromText('Raven Moor'), 'swamp');
  assert.equal(terrainFromText('Dorfplatz am Wald'), 'urban', 'deutsche Wortstellung bleibt: das vordere Stichwort');
  assert.equal(terrainFromText('Herberge zum Hirsch'), 'any');
  assert.equal(terrainFromText('Reisekarte'), 'any');
  assert.equal(terrainFromText('Forest clearing'), 'forest');
});

test('„Gegner würfeln“: jeder neue Wurf steht im Protokoll, Spieler bleiben', () => {
  setRandom(() => 0.5);
  const st = { initiative: C.emptyCombat(), creatures: {}, maps: {} };
  const run = (fn) => {
    const tx = C.begin(st, { now: 1000 });
    fn(tx);
    applyOps(st, tx.ops);
  };
  let wolf;
  let mira;
  run((tx) => (wolf = C.addCombatant(tx, { name: 'Wolf 1', kind: 'enemy', init: 17 })));
  run((tx) => (mira = C.addCombatant(tx, { name: 'Mira', kind: 'pc', init: 12 })));
  const before = st.initiative.log.length;
  setRandom(() => 0.9);
  run((tx) => C.rollEnemyInitiative(tx));
  const w = st.initiative.entries[wolf];
  assert.notEqual(w.init, 17);
  assert.equal(st.initiative.entries[mira].init, 12, 'Spieler würfeln selbst');
  const added = st.initiative.log.slice(before);
  assert.equal(added.length, 1);
  assert.equal(added[0].m.k, '{name} würfelt Initiative: {roll} {mod} = {total}');
  assert.equal(added[0].m.v.total, w.init, 'Protokoll und Liste stimmen überein');
});

test('Texte, die bisher fest im Code standen, laufen über die Übersetzung', () => {
  assert.match(src('public/js/dm-map.js'), /token: \{ name: tr\('Gegner'\)/, 'Vorgabename neuer Tokens');
  assert.match(src('public/js/dm-panels.js'), /tr\('# Überschrift · \*\*fett\*\* · \*kursiv\* · - Liste'\)/, 'Markdown-Hinweis');
  assert.ok(!/`„\$\{/.test(src('public/js/device-list.js')), 'keine festen deutschen Anführungszeichen in der Geräteliste');
  assert.ok(!/`„\$\{/.test(src('public/js/combat-panel.js')), 'keine festen deutschen Anführungszeichen im Kampf-Panel');
  // Token-Fenster: ohne Stockwerke liefert floorSelect '' (Element.append(null) schriebe „null“)
  assert.match(src('public/js/dm-map.js'), /if \(!hasFloors\(raw\)\) return '';/);
  // Beschriftung des Tischausschnitts ohne „Spieltisch: Spieltisch“
  assert.ok(!src('public/js/dm-map.js').includes("tr('Spieltisch: {name} · {floor}"));
  for (const k of ['„{name}“', 'Spieltisch: {name}', '{name} · {floor} × {floor2} Felder{x}{x2}{x3}', 'Lager', 'Lagerraum', 'Spielen', 'Anlegen', 'Session beenden?', 'Dieses Abenteuer']) assert.ok(en[k], `englisch: ${k}`);
  assert.equal(en.Lager, 'Camp', 'Zeltlager, nicht Lagerraum');
  assert.equal(en.Lagerraum, 'Storeroom');
  assert.equal(en.Spielen, 'Play', 'Knopf „Spielen“ in der Suche');
  assert.equal(en['„{name}“'], '“{name}”');
});

test('Kiosk-Geräteseiten: Englisch als Grundsprache, Deutsch als Übersetzung', () => {
  const start = src('kiosk/files/rootfs/opt/kiosk/start.html');
  assert.match(start, /<html lang="en">/);
  assert.ok(start.includes("'Preparing the table …': 'Der Tisch wird vorbereitet …'"));
  const ap = src('kiosk/files/rootfs/opt/kiosk/setup_ap.py');
  assert.match(ap, /def pick_lang\(accept\)/);
  assert.ok(!ap.includes('<html lang="de">'));
  assert.ok(src('kiosk/splash/make-splash.mjs').includes("text('Preparing the table …'"));
});

// --- Gegen einen echten Server ---------------------------------------------------------------------------------------

let PORT;
let BASE;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let server;
let dataDir;
const logs = [];

before(async () => {
  PORT = await freePort();
  BASE = `http://127.0.0.1:${PORT}`;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-review-r3-'));
  server = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, DEMO_CAMPAIGN: '0', TRUST_PROXY: '', ALLOWED_HOSTS: '', PUBLIC_URL: '', SETUP_CODE: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', (d) => logs.push(String(d)));
  server.stderr.on('data', (d) => logs.push(String(d)));
  for (let i = 0; i < 80; i++) {
    try {
      await fetch(`${BASE}/api/version`);
      return;
    } catch {
      await sleep(100);
    }
  }
  throw new Error(`Server startet nicht:\n${logs.join('')}`);
});

after(async () => {
  if (server && server.exitCode === null && server.signalCode === null) {
    const exited = new Promise((r) => server.once('exit', r));
    server.kill();
    await exited;
  }
  fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

const call = (method, url, { body, headers = {} } = {}) =>
  fetch(BASE + url, { method, headers: { origin: BASE, ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers }, body: body !== undefined ? JSON.stringify(body) : undefined });

test('Server: Bauplan einer neuen Karte ist „leer“ (204) statt 404; Fehlermeldungen englisch für fremde Sprachen', async () => {
  const res = await call('POST', '/api/campaigns', { body: { name: 'Prüfung R3' } });
  assert.equal(res.status, 201);
  const { id } = await res.json();
  // gültige Kennung ohne Bauplan: 204 (auch wenn die Karte den Server noch nicht erreicht hat)
  assert.equal((await call('GET', `/api/campaigns/${id}/scenes/abcdef123456`)).status, 204);
  // ungültige Kennung und unbekannte Kampagne bleiben 404
  assert.equal((await call('GET', `/api/campaigns/${id}/scenes/x!`)).status, 404);
  assert.equal((await call('GET', '/api/campaigns/gibtesnicht/scenes/abcdef123456')).status, 404);
  // Sprache der Fehlermeldungen
  const fr = await call('GET', '/api/campaigns/gibtesnicht', { headers: { 'accept-language': 'fr-FR,fr;q=0.9' } });
  assert.equal(fr.status, 404);
  assert.equal((await fr.json()).error, en['Kampagne nicht gefunden']);
  const de = await call('GET', '/api/campaigns/gibtesnicht', { headers: { 'accept-language': 'de-DE,de;q=0.9' } });
  assert.equal((await de.json()).error, 'Kampagne nicht gefunden');
});
