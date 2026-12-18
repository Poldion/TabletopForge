// Zentrale Einstellungen (Runde 2): Adressen und sichtbare Bereiche, Aufteilung beim Spielen je Gerät (Übernahme des
// früher je Kampagne gemerkten Werts), Regelversion als Vorgabe der Kampagne (Frage 10), Serverwerte nur für Admins,
// alte Seiten leiten weiter. Der Server läuft echt (eigener Datenordner).
import { test, before, after } from 'node:test';
import { freePort } from './free-port.js';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { parseSettingsHash, settingsHash, settingsHref, visibleSections, LEGACY_DEFAULT } from '../public/js/settings-center.js';
import { migrateLayout, readLayout, saveLayout, getPlace, setPlace, getFlag, setFlag, LAYOUT_KEY } from '../public/js/device-prefs.js';
import { rulesVersionOf, migrateRulesVersion, RULES_VERSIONS } from '../shared/rules-version.js';
import { cleanCampaign } from '../server/backup-json.js';

// --- Adressen und Bereiche ------------------------------------------------------------------------------------------

test('Einstellungen: Adressen der Bereiche hin und zurück', () => {
  const cases = [
    { section: 'device', campaignId: null, sub: null },
    { section: 'account', campaignId: null, sub: null },
    { section: 'campaign', campaignId: 'abc123def456', sub: null },
    { section: 'campaign', campaignId: 'abc123def456', sub: 'rules' },
    { section: 'displays', campaignId: null, sub: 'table' },
    { section: 'services', campaignId: null, sub: null },
    { section: 'system', campaignId: null, sub: 'login' },
  ];
  for (const c of cases) assert.deepEqual(parseSettingsHash(settingsHash(c)), c, settingsHash(c));
  assert.equal(settingsHash({ section: 'displays', sub: 'table' }), '#displays/table');
  assert.equal(settingsHref('campaign', { campaignId: 'x1y2z3', sub: 'backup' }), '/settings.html#campaign/x1y2z3/backup');
  assert.equal(settingsHref(), '/settings.html#overview');
  // Ohne Bereich: null – die Seite öffnet dann wie früher die Spieltisch-Maße (alte Lesezeichen der TV-Kalibrierung)
  assert.equal(parseSettingsHash(''), null);
  assert.deepEqual(LEGACY_DEFAULT, { section: 'displays', sub: 'table' });
  // Übersicht und Unbekanntes
  assert.equal(parseSettingsHash('#overview').section, null);
  assert.equal(parseSettingsHash('#quatsch').section, null);
  // Kampagne ohne ID gibt es nicht als Ziel
  assert.equal(settingsHash({ section: 'campaign' }), '#overview');
});

test('Einstellungen: Konto nur mit Anmeldung, Kampagne nur mit gewählter Kampagne', () => {
  assert.deepEqual(visibleSections({ accounts: false }), ['device', 'packs', 'displays', 'services', 'system']);
  assert.deepEqual(visibleSections({ accounts: true }), ['device', 'account', 'packs', 'displays', 'services', 'system']);
  assert.deepEqual(visibleSections({ accounts: true, campaignId: 'c1' }), ['device', 'account', 'campaign', 'packs', 'displays', 'services', 'system']);
});

// --- Aufteilung beim Spielen: je Gerät für alle Kampagnen -----------------------------------------------------------

function fakeStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    get length() {
      return m.size;
    },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    dump: () => Object.fromEntries(m),
  };
}

test('Aufteilung: der zuletzt benutzte Wert (die geöffnete Kampagne) gilt danach für alle Kampagnen', () => {
  const s = fakeStorage({ 'dm:aaa111:layout': 'panels', 'dm:bbb222:layout': 'map', 'dm:ccc333:layout': 'map' });
  assert.equal(migrateLayout(s, 'aaa111'), 'panels');
  assert.equal(s.getItem(LAYOUT_KEY), 'panels');
  // Danach zählt nur noch der gemeinsame Wert – auch in einer Kampagne mit anderem altem Wert
  assert.equal(readLayout('bbb222', s), 'panels');
  // Die alten Einträge bleiben (Rückweg zu einer älteren Fassung)
  assert.equal(s.getItem('dm:bbb222:layout'), 'map');
  saveLayout('full', s);
  assert.equal(readLayout('ccc333', s), 'full');
  saveLayout('quatsch', s);
  assert.equal(readLayout(null, s), 'full', 'Unbekanntes wird nicht gespeichert');
});

test('Aufteilung: ohne Wert der Kampagne der häufigste, bei Gleichstand „Karte + Seitenpanel“; ohne alles die Vorgabe', () => {
  const s1 = fakeStorage({ 'dm:a:layout': 'map', 'dm:b:layout': 'map', 'dm:c:layout': 'panel', 'dm:d:layout': 'kaputt' });
  assert.equal(migrateLayout(s1, 'neu'), 'map');
  const s2 = fakeStorage({ 'dm:a:layout': 'map', 'dm:b:layout': 'full' });
  assert.equal(migrateLayout(s2, null), 'full');
  const s3 = fakeStorage({ 'dm:a:panel1': 'scene' });
  assert.equal(migrateLayout(s3, 'a'), null);
  assert.equal(s3.getItem(LAYOUT_KEY), null, 'nichts eingetragen');
  assert.equal(readLayout('a', s3), 'full');
  // Ohne Speicher (privates Fenster): Vorgabe
  assert.equal(readLayout('a', null), 'full');
});

test('Dieses Gerät: Schalter und Setz-Optionen des Kartenbauers (gleiche Schlüssel wie Werkzeugleiste und Kartenbauer)', () => {
  const s = fakeStorage({ 'mb:place': '{"vary":false,"rotMode":"quatsch"}' });
  assert.deepEqual(getPlace(s), { vary: false, rotMode: 'off', flipRand: false });
  setPlace({ rotMode: 'quarter' }, s);
  assert.deepEqual(JSON.parse(s.getItem('mb:place')), { vary: false, rotMode: 'quarter', flipRand: false });
  assert.equal(getFlag('dm:toolsCompact', s), false);
  setFlag('dm:toolsCompact', true, s);
  assert.equal(s.getItem('dm:toolsCompact'), '1');
  setFlag('dm:rulerShare', false, s);
  assert.equal(s.getItem('dm:rulerShare'), '0');
});

// --- Regelversion (Frage 10) ----------------------------------------------------------------------------------------

test('Regelversion: bestehende Kampagnen bleiben 2014, Unbekanntes wird 2014', () => {
  assert.deepEqual(RULES_VERSIONS, ['2014', '2024']);
  assert.equal(rulesVersionOf({}), '2014');
  assert.equal(rulesVersionOf({ rulesVersion: '2024' }), '2024');
  assert.equal(rulesVersionOf(null), '2014');
  const old = { name: 'Alt' };
  assert.equal(migrateRulesVersion(old), true);
  assert.equal(old.rulesVersion, '2014');
  assert.equal(migrateRulesVersion(old), false, 'nur einmal');
  const y24 = { rulesVersion: '2024' };
  assert.equal(migrateRulesVersion(y24), false);
  assert.equal(y24.rulesVersion, '2024');
  const bad = { rulesVersion: 5 };
  assert.equal(migrateRulesVersion(bad), true);
  assert.equal(bad.rulesVersion, '2014');
});

test('Regelversion überlebt die Sicherung; Unsinn fällt beim Import weg', () => {
  const roots = new Set(['name', 'description', 'units', 'rulesVersion']);
  assert.equal(cleanCampaign({ name: 'A', rulesVersion: '2024' }, roots).rulesVersion, '2024');
  assert.equal(cleanCampaign({ name: 'A', rulesVersion: '1999' }, roots).rulesVersion, undefined);
  assert.equal(cleanCampaign({ name: 'A', rulesVersion: { x: 1 } }, roots).rulesVersion, undefined);
});

// --- Gegen einen echten Server ---------------------------------------------------------------------------------------

let PORT;
let BASE;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let server;
let dataDir;
const logs = [];
const OLD = 'altregeln0001';
const Y24 = 'regeln2024000';
const camp = (id, extra = {}) => ({
  id, name: id, description: '', createdAt: 1, updatedAt: 1, scopeVersion: 1, units: 'metric',
  adventures: {}, sessions: {}, assets: {}, maps: {}, lore: {}, creatures: {}, encounters: {}, party: { members: [] },
  display: { sessionId: null, lang: 'de', table: {}, player: {} }, ...extra,
});

before(async () => {
  PORT = await freePort();
  BASE = `http://127.0.0.1:${PORT}`;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-settings-'));
  for (const [id, extra] of [[OLD, {}], [Y24, { rulesVersion: '2024' }]]) {
    fs.mkdirSync(path.join(dataDir, 'campaigns', id), { recursive: true });
    fs.writeFileSync(path.join(dataDir, 'campaigns', id, 'campaign.json'), JSON.stringify(camp(id, extra)));
  }
  server = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, SETUP_CODE: 'EINST-1234', DEMO_CAMPAIGN: '0', TRUST_PROXY: '', ALLOWED_HOSTS: '', PUBLIC_URL: '', MAX_UPLOAD_MB: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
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
  for (const s of sockets) s.close();
  if (server && server.exitCode === null && server.signalCode === null) {
    const exited = new Promise((r) => server.once('exit', r));
    server.kill();
    await exited;
  }
  fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

async function req(method, url, body, headers = {}) {
  const res = await fetch(BASE + url, { method, redirect: 'manual', headers: { origin: BASE, ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers }, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* kein JSON */
  }
  const set = res.headers.get('set-cookie');
  return { status: res.status, json, text, cookie: set ? set.split(';')[0] : null };
}

// Minimaler Socket.IO-Client (WebSocket, Protokoll v4) – wie in security.test.js
const sockets = [];
function sio({ cookie } = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/socket.io/?EIO=4&transport=websocket`, { headers: cookie ? { cookie } : {} });
    let ackId = 1;
    const acks = new Map();
    const s = {
      emit: (ev, ...args) => ws.send(`42${JSON.stringify([ev, ...args])}`),
      call: (ev, ...args) =>
        new Promise((res) => {
          const id = ackId++;
          acks.set(id, res);
          ws.send(`42${id}${JSON.stringify([ev, ...args])}`);
        }),
      close: () => ws.close(),
    };
    ws.on('message', (data, isBinary) => {
      if (isBinary) return;
      const m = data.toString();
      if (m[0] === '0') return ws.send('40');
      if (m === '2') return ws.send('3');
      if (m.startsWith('40')) {
        sockets.push(s);
        return resolve(s);
      }
      if (m.startsWith('44')) return reject(new Error(`connect_error ${m.slice(2)}`));
      if (m.startsWith('43')) {
        const mm = /^43(\d+)([\s\S]*)$/.exec(m);
        const fn = acks.get(Number(mm[1]));
        acks.delete(Number(mm[1]));
        return fn?.(JSON.parse(mm[2])[0]);
      }
    });
    ws.on('error', reject);
  });
}

test('Server: bestehende Kampagne ohne Regelversion bekommt 2014 (auch auf der Platte), 2024 bleibt, neue beginnen mit 2014', async () => {
  assert.equal((await req('GET', `/api/campaigns/${OLD}`)).json.rulesVersion, '2014');
  assert.equal((await req('GET', `/api/campaigns/${Y24}`)).json.rulesVersion, '2024');
  const created = await req('POST', '/api/campaigns', { name: 'Neu' });
  assert.equal(created.status, 201);
  assert.equal((await req('GET', `/api/campaigns/${created.json.id}`)).json.rulesVersion, '2014');
  await sleep(700); // gespeichert wird verzögert
  assert.equal(JSON.parse(fs.readFileSync(path.join(dataDir, 'campaigns', OLD, 'campaign.json'), 'utf8')).rulesVersion, '2014');
});

test('Server: Regelversion lässt sich per Op ändern – nur 2014/2024 als ganzer Wert', async () => {
  const s = await sio();
  const joined = await s.call('join', { campaignId: OLD, role: 'settings' });
  assert.equal(joined.state.rulesVersion, '2014');
  s.emit('ops', [{ t: 'set', p: ['rulesVersion'], v: '1999' }]);
  s.emit('ops', [{ t: 'set', p: ['rulesVersion', 'x'], v: '2024' }]);
  s.emit('ops', [{ t: 'merge', p: ['rulesVersion'], v: { a: 1 } }]);
  await sleep(200);
  assert.equal((await req('GET', `/api/campaigns/${OLD}`)).json.rulesVersion, '2014', 'Unsinn abgewiesen');
  s.emit('ops', [{ t: 'set', p: ['rulesVersion'], v: '2024' }]);
  await sleep(200);
  assert.equal((await req('GET', `/api/campaigns/${OLD}`)).json.rulesVersion, '2024');
  s.close();
});

test('Server: alte Seiten leiten in die Einstellungen weiter, settings.html ist die Einstellungen-Seite', async () => {
  const ai = await req('GET', '/ai.html');
  assert.equal(ai.status, 200);
  assert.match(ai.text, /\/settings\.html#services/);
  const users = await req('GET', '/users.html');
  assert.match(users.text, /system\/users/);
  assert.match(users.text, /settings\.html#/);
  const settings = await req('GET', '/settings.html');
  assert.match(settings.text, /initSettingsPage/);
  assert.match(settings.text, /socket\.io\.js/);
  // Spieltisch-Kalibrierung über die Adresse bleibt
  assert.equal((await req('GET', '/table.html?calibrate=1')).status, 200);
});

test('Server: Serverwerte im offenen Betrieb – ohne Geheimnisse', async () => {
  const r = await req('GET', '/api/system/info');
  assert.equal(r.status, 200);
  const i = r.json;
  assert.equal(i.port, PORT);
  assert.equal(path.basename(i.dataDir), path.basename(dataDir));
  assert.equal(i.maxUploadMb, 200);
  assert.ok(i.maxImportMb >= 200);
  assert.equal(i.trustProxy.effective, 'loopback');
  assert.equal(i.trustProxy.value, '');
  assert.equal(i.allowedHosts.active, true, 'ohne Konto gilt die Hostprüfung');
  assert.equal(i.accounts, false);
  assert.match(i.version, /^\d+\.\d+\.\d+/);
  assert.doesNotMatch(r.text, /EINST-1234/, 'der Einrichtungscode steht nie darin');
});

test('Server: Serverwerte mit Konten nur für Admins, Spielleitung 403', async () => {
  const setup = await req('POST', '/api/auth/setup', { code: 'EINST-1234', name: 'Admin', password: 'geheim123' });
  assert.equal(setup.status, 200, setup.text);
  const admin = setup.cookie;
  assert.ok(admin);
  assert.equal((await req('POST', '/api/users', { name: 'Mia', password: 'geheim456', role: 'dm' }, { cookie: admin })).status, 201);
  const dm = (await req('POST', '/api/auth/login', { name: 'Mia', password: 'geheim456' })).cookie;
  assert.ok(dm);
  const denied = await req('GET', '/api/system/info', undefined, { cookie: dm, 'x-lang': 'en' });
  assert.equal(denied.status, 403);
  assert.equal(denied.json.error, 'Admins only.');
  assert.equal((await req('GET', '/api/system/info/', undefined, { cookie: dm })).status, 403, 'auch mit Schrägstrich');
  assert.equal((await req('GET', '/api/system/info')).status, 401, 'ohne Anmeldung');
  const ok = await req('GET', '/api/system/info', undefined, { cookie: admin });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.accounts, true);
  assert.equal(ok.json.allowedHosts.active, false, 'mit Konto entfällt die Hostprüfung');
  // Die Einstellungen-Seite gibt es nur angemeldet; Version sehen alle
  assert.equal((await req('GET', '/settings.html')).status, 302);
  assert.equal((await req('GET', '/settings.html', undefined, { cookie: dm })).status, 200);
  assert.equal((await req('GET', '/api/version', undefined, { cookie: dm })).status, 200);
});
