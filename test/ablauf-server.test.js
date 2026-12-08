// Abläufe gegen einen echten Server (eigener Datenordner, offener Betrieb): Spieltisch-Maße werden geprüft, ältere
// Kampagnen bekommen beim Laden eine feste Anzeigesprache, neue Kampagnen eine feste Sprache und Einheiten.
import { test, before, after } from 'node:test';
import { freePort } from './free-port.js';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let PORT;
let BASE;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let server;
let dataDir;
const logs = [];

// Ältere Kampagne: Anzeigesprache „wie die Spielleitung“, zuletzt englisch geöffnet, keine eigenen Einheiten
const OLD_ID = 'altkampagne01';
const oldCampaign = {
  id: OLD_ID, name: 'Alt', description: '', createdAt: 1, updatedAt: 1, scopeVersion: 1,
  adventures: {}, sessions: {}, assets: {}, maps: {}, lore: {}, creatures: {}, encounters: {}, party: { members: [] },
  display: { sessionId: null, lang: null, dmLang: 'en', table: {}, player: {} },
};

before(async () => {
  PORT = await freePort();
  BASE = `http://127.0.0.1:${PORT}`;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-ablauf-'));
  fs.mkdirSync(path.join(dataDir, 'campaigns', OLD_ID), { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'campaigns', OLD_ID, 'campaign.json'), JSON.stringify(oldCampaign));
  server = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, SETUP_CODE: 'ABLAUF', DEMO_CAMPAIGN: '0', TRUST_PROXY: '', ALLOWED_HOSTS: '', PUBLIC_URL: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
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

const req = async (method, url, body, headers = {}) => {
  const res = await fetch(BASE + url, { method, headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers }, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* kein JSON */
  }
  return { status: res.status, json };
};

test('Spieltisch-Maße: unsinnige Werte → 400 mit Meldung (auch englisch), nichts gespeichert', async () => {
  const before = (await req('GET', '/api/settings')).json;
  const r = await req('PUT', '/api/settings', { table: { ...before.table, resW: 'abc', foo: 1 } }, { 'x-lang': 'de' });
  assert.equal(r.status, 400);
  assert.match(r.json.error, /Auflösung Breite/);
  const en = await req('PUT', '/api/settings', { table: { ...before.table, rotation: 45 } }, { 'x-lang': 'en' });
  assert.equal(en.status, 400);
  assert.equal(en.json.error, 'Rotation: only 0°, 90°, 180° or 270°.');
  assert.equal((await req('PUT', '/api/settings', {}, { 'x-lang': 'de' })).status, 400, 'ohne table');
  assert.deepEqual((await req('GET', '/api/settings')).json, before, 'abgewiesene Werte erreichen keine Anzeige');
});

test('Spieltisch-Maße: gültige Werte werden gespeichert, unbekannte Felder fallen weg', async () => {
  const cur = (await req('GET', '/api/settings')).json;
  const r = await req('PUT', '/api/settings', { table: { ...cur.table, resW: 1920, resH: 1080, diagonalIn: 43, foo: 'x' } });
  assert.equal(r.status, 200);
  assert.equal(r.json.table.resW, 1920);
  assert.equal(r.json.table.diagonalIn, 43);
  assert.equal('foo' in r.json.table, false);
  assert.equal((await req('GET', '/api/settings')).json.table.resH, 1080);
});

test('ältere Kampagne: zuletzt genutzte Anzeigesprache fest, Einheiten wie bisher, dmLang entfällt', async () => {
  const st = (await req('GET', `/api/campaigns/${OLD_ID}`)).json;
  assert.equal(st.display.lang, 'en');
  assert.equal(st.display.dmLang, undefined);
  assert.equal(st.units, 'metric', 'bisher abgeleitet aus „keine Anzeigesprache“ = metrisch – springt nicht auf Fuß');
  // auch auf der Platte (gesichert, sobald der Server speichert)
  for (let i = 0; i < 30; i++) {
    const disk = JSON.parse(fs.readFileSync(path.join(dataDir, 'campaigns', OLD_ID, 'campaign.json'), 'utf8'));
    if (disk.display.lang === 'en') return assert.equal(disk.display.dmLang, undefined);
    await sleep(100);
  }
  assert.fail('Umstellung wurde nicht gespeichert');
});

test('neue Kampagne: feste Anzeigesprache und Einheiten der anlegenden Person', async () => {
  const c = (await req('POST', '/api/campaigns', { name: 'Neu' }, { 'x-lang': 'en' })).json;
  const st = (await req('GET', `/api/campaigns/${c.id}`)).json;
  assert.equal(st.display.lang, 'en');
  assert.equal(st.units, 'imperial');
});
