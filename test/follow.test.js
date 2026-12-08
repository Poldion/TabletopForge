// „Folgt mir“-Anzeigen: Auflösung Link → Kampagne (offener Betrieb und Konten), Erneuern, gelöschte Konten und
// Kampagnen, unbekannte Links; dazu Ende-zu-Ende mit echtem Server: Rechte der Anzeigen, Kiosk-Zuweisung, Neustart.
import { test, before, after } from 'node:test';
import { freePort } from './free-port.js';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-follow-'));
process.env.SETUP_CODE = 'FOLLOW-TEST';
const store = await import('../server/store.js');
const auth = await import('../server/auth.js');
const follow = await import('../server/follow.js');
const kiosks = await import('../server/kiosks.js');

const campA = store.createCampaign('Kampagne A').id;
const campB = store.createCampaign('Kampagne B').id;
let openToken;
let pold; // erstes Konto (Admin)
let mia; // zweites Konto (Spielleitung)

test('offener Betrieb: ein gemeinsames Ziel – die zuletzt geöffnete Kampagne', () => {
  assert.equal(auth.active(), false);
  assert.equal(follow.ownerOf({ kind: 'open' }), follow.OPEN);
  assert.equal(follow.ownerOf({ kind: 'device', deviceId: 'x' }), null);
  assert.equal(follow.ownerOf(null), null);
  const link = follow.linkFor(follow.OPEN);
  openToken = link.token;
  assert.match(openToken, /^[\w-]{20,}$/);
  assert.equal(link.state, 'waiting');
  assert.equal(link.campaignId, null);
  assert.equal(link.account, null);
  // Öffnen setzt das Ziel; dieselbe Kampagne noch einmal ist keine Änderung
  assert.equal(follow.opened(follow.OPEN, campA), openToken);
  assert.equal(follow.opened(follow.OPEN, campA), null);
  assert.deepEqual(follow.resolve(openToken), { state: 'ok', campaignId: campA, campaign: 'Kampagne A', account: null });
  assert.equal(follow.opened(follow.OPEN, campB), openToken);
  assert.equal(follow.resolve(openToken).campaignId, campB);
  // Unbekannte Kampagne ändert nichts
  assert.equal(follow.opened(follow.OPEN, 'gibtsnicht1'), null);
  assert.equal(follow.resolve(openToken).campaignId, campB);
  // Ohne Konten gibt es nur das gemeinsame Ziel
  assert.deepEqual(follow.targets(), [{ owner: follow.OPEN, account: null }]);
  assert.equal(follow.isOwner('abcdef123456'), false);
  assert.equal(follow.linkFor('abcdef123456'), null);
});

test('unbekannte Links führen nirgendwohin', () => {
  for (const t of ['', 'gibtsnicht', undefined, null, 42, {}]) assert.equal(follow.resolve(t).state, 'unknown');
  assert.equal(follow.resolve('gibtsnicht').campaignId, null);
});

test('Ziel und Kennung überstehen einen Neustart', async () => {
  follow.flush();
  const raw = JSON.parse(fs.readFileSync(path.join(process.env.DATA_DIR, 'follow.json'), 'utf8'));
  assert.equal(raw.owners[follow.OPEN].campaignId, campB);
  // Modul frisch laden (wie nach einem Neustart) – liest follow.json
  const fresh = await import('../server/follow.js?neustart');
  assert.deepEqual(fresh.resolve(openToken), follow.resolve(openToken));
});

test('erstes Konto übernimmt das gemeinsame Ziel samt Kennung', () => {
  pold = auth.setupFirstUser({ code: process.env.SETUP_CODE, name: 'Pold', password: 'geheim123' });
  assert.equal(follow.adoptOpen(pold.id), true);
  assert.equal(follow.isOwner(follow.OPEN), false);
  assert.deepEqual(follow.resolve(openToken), { state: 'ok', campaignId: campB, campaign: 'Kampagne B', account: 'Pold' });
  assert.equal(follow.ownerOf({ kind: 'user', userId: pold.id }), pold.id);
  assert.equal(follow.linkFor(pold.id).token, openToken);
  // Mit Konten öffnet niemand mehr „offen“
  assert.equal(follow.opened(follow.OPEN, campA), null);
});

test('mehrere Konten: jedes hat sein eigenes Ziel', () => {
  mia = auth.createUser({ name: 'Mia', password: 'passwort1', role: 'dm' });
  const miaLink = follow.linkFor(mia.id);
  assert.notEqual(miaLink.token, openToken);
  assert.equal(miaLink.state, 'waiting');
  assert.equal(miaLink.account, 'Mia');
  assert.equal(follow.opened(mia.id, campA), miaLink.token);
  assert.equal(follow.resolve(miaLink.token).campaignId, campA);
  assert.equal(follow.resolve(openToken).campaignId, campB, 'Pold folgt weiter seiner Kampagne');
  assert.deepEqual(
    follow.targets().map((t) => t.account),
    ['Pold', 'Mia'],
  );
});

test('neuer Link: der alte gilt nicht mehr, das Ziel bleibt', () => {
  const r = follow.renew(pold.id);
  assert.equal(r.oldToken, openToken);
  assert.notEqual(r.token, openToken);
  assert.equal(follow.resolve(openToken).state, 'unknown');
  assert.equal(follow.resolve(r.token).campaignId, campB);
  assert.equal(follow.renew('abcdef123456'), null);
  openToken = r.token;
});

test('gelöschtes Konto: Link ungültig, Eintrag wird aufgeräumt', () => {
  const miaToken = follow.linkFor(mia.id).token;
  auth.deleteUser(mia.id, { userId: pold.id });
  assert.equal(follow.resolve(miaToken).state, 'unknown');
  assert.equal(follow.isOwner(mia.id), false);
  assert.equal(follow.opened(mia.id, campA), null);
  assert.equal(follow.linkFor(mia.id), null);
  assert.deepEqual(follow.prune(), [miaToken]);
  assert.deepEqual(follow.prune(), []);
  assert.equal(follow.resolve(openToken).state, 'ok', 'andere Konten bleiben');
});

test('gelöschte Kampagne: Anzeige wartet auf die nächste', () => {
  store.deleteCampaign(campB);
  assert.deepEqual(follow.resolve(openToken), { state: 'waiting', campaignId: null, campaign: null, account: 'Pold' });
  // Dieselbe Kampagne „wieder öffnen“ geht nicht, eine andere schon
  assert.equal(follow.opened(pold.id, campB), null);
  assert.equal(follow.opened(pold.id, campA), openToken);
  assert.equal(follow.resolve(openToken).state, 'ok');
});

test('Kiosk: folgt einem Konto statt einer festen Kampagne', () => {
  kiosks.setKeyHash('pi-follow01', 'x');
  let view = kiosks.update('pi-follow01', { display: { campaignId: campA, mode: 'player' } });
  assert.deepEqual(view.display, { campaignId: campA, mode: 'player', follow: null });
  view = kiosks.update('pi-follow01', { display: { campaignId: campA, follow: '*', mode: 'player' } });
  assert.deepEqual(view.display, { campaignId: null, mode: 'player', follow: '*' }, 'Folgen ersetzt die feste Kampagne');
  assert.equal(kiosks.update('pi-follow01', { display: { follow: '../x', mode: 'table' } }).display.follow, null);
  kiosks.update('pi-follow01', { display: { follow: '*', mode: 'table' } });
  assert.equal(kiosks.moveFollow('*', pold.id), 1);
  assert.equal(kiosks.get('pi-follow01').display.follow, pold.id);
});

after(() => {
  follow.flush();
  auth.flush();
  fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

// --- Ende zu Ende: echter Server -------------------------------------------------------------------------------------

let PORT;
let BASE;
const CODE = 'E2E-CODE';
let server;
let dataDir;

async function startServer() {
  server = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, SETUP_CODE: CODE, DEMO_CAMPAIGN: '0' }, stdio: 'ignore' });
  for (let i = 0; i < 80; i++) {
    try {
      await fetch(`${BASE}/api/version`);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  throw new Error('Server startet nicht');
}
async function stopServer() {
  if (server && server.exitCode === null && server.signalCode === null) {
    const exited = new Promise((r) => server.once('exit', r));
    server.kill('SIGTERM'); // speichert beim Beenden (follow.json, auth.json)
    await exited;
  }
}

before(async () => {
  PORT = await freePort();
  BASE = `http://127.0.0.1:${PORT}`;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-follow-e2e-'));
  await startServer();
});
after(async () => {
  await stopServer();
  fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

async function req(method, url, { body, cookie, headers = {} } = {}) {
  const res = await fetch(BASE + url, {
    method,
    redirect: 'manual',
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const set = res.headers.get('set-cookie');
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* kein JSON */
  }
  return { status: res.status, json, text, location: res.headers.get('location'), cookie: set ? set.split(';')[0] : null };
}

const KIOSK = 'pi-e2efollow';
const KEY = 'f'.repeat(43);
const e2e = {};

test('E2E offen: Link, Öffnen, Kiosk folgt der Spielleitung', async () => {
  e2e.a = (await req('POST', '/api/campaigns', { body: { name: 'Alpha' } })).json.id;
  e2e.b = (await req('POST', '/api/campaigns', { body: { name: 'Beta' } })).json.id;
  const link = (await req('GET', '/api/follow')).json;
  assert.equal(link.open, true);
  assert.equal(link.state, 'waiting');
  e2e.token = link.token;
  assert.equal((await req('POST', '/api/follow/opened', { body: { campaignId: e2e.a } })).status, 204);
  assert.deepEqual((await req('GET', `/api/follow/t/${e2e.token}`)).json, { state: 'ok', campaignId: e2e.a, campaign: 'Alpha', account: null });
  assert.equal((await req('GET', `/table.html?follow=${e2e.token}`)).status, 200);
  assert.match((await req('GET', '/api/follow/qr.svg?page=player')).text, /^<svg/);
  // Kiosk folgt der Spielleitung: bekommt den Link, nicht die interne Zuordnung
  await req('POST', '/api/kiosks/heartbeat', { body: { id: KIOSK, hostname: 'pi' }, headers: { 'x-kiosk-key': KEY } });
  assert.equal((await req('PUT', `/api/kiosks/${KIOSK}`, { body: { display: { follow: 'abcdef123456', mode: 'table' } } })).status, 400);
  assert.equal((await req('PUT', `/api/kiosks/${KIOSK}`, { body: { display: { follow: '*', mode: 'table' } } })).status, 200);
  const info = (await req('GET', `/api/kiosks/${KIOSK}/display`)).json;
  assert.deepEqual(info.display, { campaignId: null, mode: 'table' });
  assert.equal(info.follow.token, e2e.token);
  assert.equal(info.campaign, 'Alpha');
  const listed = (await req('GET', '/api/kiosks')).json.find((k) => k.id === KIOSK);
  assert.deepEqual(listed.following, { account: null, state: 'ok', campaign: 'Alpha' });
  assert.ok(!JSON.stringify(listed).includes(e2e.token), 'Kiosk-Liste ohne Link-Kennung');
  assert.deepEqual((await req('GET', '/api/follow/targets')).json, [{ owner: '*', account: null }]);
});

test('E2E Konten: Link wählt nur die Kampagne – Freigabe bleibt nötig', async () => {
  const setup = await req('POST', '/api/auth/setup', { body: { code: CODE, name: 'Pold', password: 'geheim123' } });
  e2e.admin = setup.cookie;
  // Erstes Konto übernimmt Link und Kiosk-Zuweisung
  const link = (await req('GET', '/api/follow', { cookie: e2e.admin })).json;
  assert.equal(link.token, e2e.token);
  assert.equal(link.account, 'Pold');
  assert.equal(link.open, false);
  assert.equal((await req('GET', `/api/kiosks/${KIOSK}/display`, { cookie: e2e.admin })).json.follow.account, 'Pold');
  // Ohne Freigabe: Kopplungsseite (der Link bleibt als Ziel erhalten), Schnittstellen gesperrt
  const page = await req('GET', `/player.html?follow=${e2e.token}`);
  assert.equal(page.status, 302);
  assert.equal(page.location, `/pair.html?next=${encodeURIComponent(`/player.html?follow=${e2e.token}`)}`);
  assert.equal((await req('GET', `/api/follow/t/${e2e.token}`)).status, 401);
  assert.equal((await req('GET', '/api/follow')).status, 401);
  // Auch nicht über eine andere Schreibweise der Adresse (Express unterschied früher nicht nach Groß/klein)
  for (const url of [`/API/follow/t/${e2e.token}`, `/Api/campaigns/${e2e.a}`, '/API/campaigns', '/Api/users', `/FILES/${e2e.a}/x.png`]) {
    assert.ok([401, 404].includes((await req('GET', url)).status), url);
  }
  assert.ok([401, 404].includes((await req('POST', '/API/users', { body: { name: 'Boese', password: 'passwort1', role: 'admin' } })).status));
  assert.equal((await req('POST', '/api/auth/login', { body: { name: 'Boese', password: 'passwort1' } })).status, 401);
  // Gekoppelte Anzeige: darf das Ziel lesen, aber nichts setzen und keine Links sehen
  const start = await req('POST', '/api/auth/pair/start', { body: {} });
  await req('POST', '/api/auth/pair/approve', { cookie: e2e.admin, body: { code: start.json.code, name: 'TV' } });
  const device = (await req('POST', '/api/auth/pair/poll', { body: { pairId: start.json.pairId } })).cookie;
  assert.equal((await req('GET', `/player.html?follow=${e2e.token}`, { cookie: device })).status, 200);
  assert.equal((await req('GET', `/api/follow/t/${e2e.token}`, { cookie: device })).json.campaignId, e2e.a);
  assert.equal((await req('GET', '/api/follow', { cookie: device })).status, 401);
  assert.equal((await req('GET', '/api/follow/targets', { cookie: device })).status, 401);
  assert.equal((await req('GET', '/api/follow/qr.svg', { cookie: device })).status, 401);
  assert.equal((await req('POST', '/api/follow/opened', { cookie: device, body: { campaignId: e2e.b } })).status, 401);
  assert.equal((await req('POST', '/api/follow/renew', { cookie: device })).status, 401);
  e2e.device = device;
});

test('E2E zwei Konten, Erneuern, Löschen', async () => {
  await req('POST', '/api/users', { cookie: e2e.admin, body: { name: 'Mia', password: 'passwort1', role: 'dm' } });
  const mia = (await req('POST', '/api/auth/login', { body: { name: 'Mia', password: 'passwort1' } })).cookie;
  const miaLink = (await req('GET', '/api/follow', { cookie: mia })).json;
  assert.notEqual(miaLink.token, e2e.token);
  assert.equal(miaLink.state, 'waiting');
  await req('POST', '/api/follow/opened', { cookie: mia, body: { campaignId: e2e.b } });
  assert.equal((await req('GET', `/api/follow/t/${miaLink.token}`, { cookie: e2e.device })).json.campaign, 'Beta');
  assert.equal((await req('GET', `/api/follow/t/${e2e.token}`, { cookie: e2e.device })).json.campaign, 'Alpha');
  assert.deepEqual(
    (await req('GET', '/api/follow/targets', { cookie: mia })).json.map((t) => t.account),
    ['Pold', 'Mia'],
  );
  // Pold öffnet Beta → sein Link zeigt Beta
  await req('POST', '/api/follow/opened', { cookie: e2e.admin, body: { campaignId: e2e.b } });
  assert.equal((await req('GET', `/api/follow/t/${e2e.token}`, { cookie: e2e.device })).json.campaign, 'Beta');
  // Neuer Link für Pold: alter ungültig, Kiosk bekommt den neuen
  const renewed = (await req('POST', '/api/follow/renew', { cookie: e2e.admin })).json;
  assert.notEqual(renewed.token, e2e.token);
  assert.equal((await req('GET', `/api/follow/t/${e2e.token}`, { cookie: e2e.device })).json.state, 'unknown');
  assert.equal((await req('GET', `/api/kiosks/${KIOSK}/display`, { cookie: e2e.admin })).json.follow.token, renewed.token);
  e2e.token = renewed.token;
  // Mia gelöscht: ihr Link führt nirgendwohin
  const users = (await req('GET', '/api/users', { cookie: e2e.admin })).json;
  await req('DELETE', `/api/users/${users.find((u) => u.name === 'Mia').id}`, { cookie: e2e.admin });
  assert.equal((await req('GET', `/api/follow/t/${miaLink.token}`, { cookie: e2e.device })).json.state, 'unknown');
});

test('E2E Neustart: Ziel und Link bleiben, feste Links unverändert', async () => {
  await stopServer();
  await startServer();
  assert.deepEqual((await req('GET', `/api/follow/t/${e2e.token}`, { cookie: e2e.device })).json, { state: 'ok', campaignId: e2e.b, campaign: 'Beta', account: 'Pold' });
  // Feste Links und feste Kiosk-Zuweisung wie bisher
  assert.equal((await req('GET', `/table.html?c=${e2e.a}`, { cookie: e2e.device })).status, 200);
  await req('PUT', `/api/kiosks/${KIOSK}`, { cookie: e2e.admin, body: { display: { campaignId: e2e.a, mode: 'player' } } });
  const info = (await req('GET', `/api/kiosks/${KIOSK}/display`, { cookie: e2e.admin })).json;
  assert.deepEqual(info.display, { campaignId: e2e.a, mode: 'player' });
  assert.equal(info.follow, null);
  assert.equal(info.campaign, 'Alpha');
});
