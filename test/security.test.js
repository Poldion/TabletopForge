// Sicherheit: Nachstellungen bekannter Angriffe gegen einen echten Server (leerer Datenordner) – erst ohne Konten
// (offener Betrieb), dann mit Anmeldung – sowie Prüfungen einzelner Module (Kiosk-Liste, DOM-Helfer h()).
import { test, before, after } from 'node:test';
import { freePort } from './free-port.js';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';

let PORT;
let BASE;
const CODE = 'SEC-TEST';
let server;
let dataDir;
const logs = [];

async function startServer() {
  server = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, SETUP_CODE: CODE, DEMO_CAMPAIGN: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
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
  throw new Error('Server startet nicht');
}

before(async () => {
  PORT = await freePort();
  BASE = `http://127.0.0.1:${PORT}`;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-sec-'));
  await startServer();
});

after(async () => {
  for (const s of sockets) s.close();
  for (const c of catchers) c.close();
  if (server && server.exitCode === null && server.signalCode === null) {
    const exited = new Promise((r) => server.once('exit', r));
    server.kill();
    await exited;
  }
  fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = async () => (await fetch(`${BASE}/api/version`)).status === 200;

async function req(method, url, { body, cookie, headers = {}, raw } = {}) {
  const res = await fetch(BASE + url, {
    method,
    redirect: 'manual',
    headers: { ...(body !== undefined || raw !== undefined ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
    body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const set = res.headers.get('set-cookie');
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* kein JSON */
  }
  return { status: res.status, json, text, headers: res.headers, cookie: set ? set.split(';')[0] : null };
}

// --- Minimaler Socket.IO-Client (WebSocket, Protokoll v4) --------------------------------------------------------------
const sockets = [];
function sio({ cookie, origin } = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/socket.io/?EIO=4&transport=websocket`, { headers: cookie ? { cookie } : {}, ...(origin ? { origin } : {}) });
    let ackId = 1;
    const acks = new Map();
    const s = {
      id: null,
      events: [],
      emit: (ev, ...args) => ws.send(`42${JSON.stringify([ev, ...args])}`),
      raw: (m) => ws.send(m),
      call: (ev, ...args) =>
        new Promise((res) => {
          const id = ackId++;
          acks.set(id, res);
          ws.send(`42${id}${JSON.stringify([ev, ...args])}`);
        }),
      // Ereignis mit Binäranhängen (Buffer an Stelle von { _placeholder: true, num: i })
      emitBinary: (ev, payload, buffers) => {
        ws.send(`45${buffers.length}-${JSON.stringify([ev, payload])}`);
        for (const b of buffers) ws.send(b);
      },
      got: (ev) => s.events.filter((e) => e[0] === ev).map((e) => e[1]),
      close: () => ws.close(),
    };
    ws.on('message', (data, isBinary) => {
      if (isBinary) return;
      const m = data.toString();
      if (m[0] === '0') return ws.send('40');
      if (m === '2') return ws.send('3');
      if (m.startsWith('40')) {
        s.id = JSON.parse(m.slice(2) || '{}').sid;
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
      if (m.startsWith('42')) s.events.push(JSON.parse(m.slice(2)));
    });
    ws.on('error', reject);
    ws.on('unexpected-response', (_, res) => reject(new Error(`HTTP ${res.statusCode}`)));
  });
}

// --- Fangserver: zeichnet Anfragen auf (für KI-Dienst, BasaltNotes, Bild-App) -------------------------------------------
const catchers = [];
async function catcher(handler = () => ({ data: [] })) {
  const seen = [];
  const srv = http.createServer((rq, rs) => {
    let body = '';
    rq.on('data', (c) => (body += c));
    rq.on('end', () => {
      seen.push({ method: rq.method, url: rq.url, auth: rq.headers.authorization || '', body });
      const out = handler(rq, body);
      if (out?.raw) {
        rs.writeHead(200, { 'content-type': out.type });
        return rs.end(out.raw);
      }
      rs.writeHead(200, { 'content-type': 'application/json' });
      rs.end(JSON.stringify(out));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  catchers.push(srv);
  return { url: `http://127.0.0.1:${srv.address().port}`, seen };
}

// --- Ohne Konten (offener Betrieb) --------------------------------------------------------------------------------------

test('offener Betrieb: Konten entstehen nur über den Einrichtungscode (kein Admin über /api/users)', async () => {
  const r = await req('POST', '/api/users', { body: { name: 'mallory', password: 'passwort123', role: 'admin' } });
  assert.equal(r.status, 403);
  assert.equal((await req('PUT', '/api/users/abc', { body: { role: 'admin' } })).status, 403);
  assert.equal((await req('DELETE', '/api/users/abc')).status, 403);
  assert.equal((await req('GET', '/api/auth/state')).json.active, false, 'Anmeldung bleibt uneingerichtet');
});

test('kaputt kodiertes Cookie: kein Absturz, kein Stacktrace (HTTP und Socket-Verbindungsaufbau)', async () => {
  const bad = 'dnd_auth=%E0%A4%A';
  const v = await req('GET', '/api/version', { cookie: bad });
  assert.equal(v.status, 200);
  assert.equal((await req('GET', '/api/guest/state', { cookie: 'tf_guest=%E0%A4%A' })).status, 200);
  const s = await sio({ cookie: bad }); // offener Betrieb: Cookie zählt nicht, Verbindung klappt
  s.close();
  await sleep(200);
  assert.ok(await alive(), 'Server läuft weiter');
});

test('offener Betrieb: fremde Webseiten kommen weder per WebSocket noch per Formular hinein', async () => {
  await assert.rejects(sio({ origin: 'https://evil.example' }), /connect_error/);
  const own = await sio({ origin: BASE });
  own.close();
  assert.equal((await req('POST', '/api/campaigns', { body: { name: 'X' }, headers: { origin: 'https://evil.example' } })).status, 403);
  assert.equal((await req('POST', '/api/campaigns', { body: { name: 'Eigene' }, headers: { origin: BASE } })).status, 201);
});

test('Fehler beim Lesen der Anfrage: kurze Meldung ohne Stacktrace und ohne X-Powered-By', async () => {
  const r = await req('POST', '/api/campaigns', { raw: '{kaputt' });
  assert.equal(r.status, 400);
  assert.equal(r.json?.error, 'Ungültiges JSON');
  assert.doesNotMatch(r.text, /node_modules|at |SyntaxError/);
  assert.equal(r.headers.get('x-powered-by'), null);
  assert.equal((await req('GET', '/api/version')).headers.get('x-powered-by'), null);
});

test('unsinnige Socket-Ereignisse beenden den Server nicht', async () => {
  const s = await sio();
  s.raw('42["join",null]');
  s.raw('421["join",null]');
  s.emit('ops', [null, { p: null }, 7]);
  s.emit('fx', null);
  s.raw('42["follow",{"x":1}]');
  await sleep(300);
  assert.ok(await alive());
  s.close();
});

// Älterer Kiosk (Software ohne Geräteschlüssel) im offenen Betrieb mit eingetragenem WLAN – für den Test unten
const LEGACY = 'pi-legacy001';
test('Vorbereitung: alter Kiosk ohne Schlüssel mit WLAN-Passwort', async () => {
  assert.equal((await req('POST', '/api/kiosks/heartbeat', { body: { id: LEGACY, hostname: 'alt' } })).status, 200);
  const put = await req('PUT', `/api/kiosks/${LEGACY}`, { body: { desired: { wifi: [{ ssid: 'HeimWLAN', psk: 'GeheimesWlanPasswort' }] } } });
  assert.equal(put.status, 200);
});

// --- Mit Anmeldung --------------------------------------------------------------------------------------------------------

let admin;
let dm;
let device;
let cid;

async function pairDisplay(name, kiosk) {
  const start = await req('POST', '/api/auth/pair/start', { body: kiosk ? { kiosk } : {} });
  const ok = await req('POST', '/api/auth/pair/approve', { cookie: admin, body: { code: start.json.code, name } });
  assert.equal(ok.status, 200);
  return (await req('POST', '/api/auth/pair/poll', { body: { pairId: start.json.pairId } })).cookie;
}

test('Einrichtung, Spielleitungs-Konto, gekoppelte Anzeige', async () => {
  admin = (await req('POST', '/api/auth/setup', { body: { code: CODE, name: 'Admin', password: 'geheim123' } })).cookie;
  assert.ok(admin);
  assert.equal((await req('POST', '/api/users', { cookie: admin, body: { name: 'Spielleitung', password: 'passwort1', role: 'dm' } })).status, 201);
  dm = (await req('POST', '/api/auth/login', { body: { name: 'Spielleitung', password: 'passwort1' } })).cookie;
  assert.ok(dm);
  device = await pairDisplay('Spieler-Tablet');
  assert.ok(device);
  cid = (await req('POST', '/api/campaigns', { cookie: dm, body: { name: 'Geheime Kampagne' } })).json.id;
});

test('mit Anmeldung: kaputtes Cookie beim Socket-Verbindungsaufbau wird abgelehnt, Server läuft weiter', async () => {
  await assert.rejects(sio({ cookie: 'dnd_auth=%E0%A4%A' }), /connect_error/);
  assert.ok(await alive());
});

test('alter, per QR-Code freigegebener Kiosk lässt sich nicht mit fremdem Schlüssel übernehmen', async () => {
  // Browser des alten Kiosks wird per QR-Code gekoppelt
  assert.ok(await pairDisplay('Spieltisch', LEGACY));
  const takeover = await req('POST', '/api/kiosks/heartbeat', { body: { id: LEGACY, rev: -1 }, headers: { 'x-kiosk-key': 'A'.repeat(40) } });
  assert.equal(takeover.status, 200);
  assert.equal(takeover.json.pairing, true);
  assert.equal(takeover.json.desired, null);
  assert.equal(takeover.json.browserToken, undefined);
  assert.doesNotMatch(takeover.text, /GeheimesWlanPasswort/);
  // Der fremde Schlüssel wurde nicht übernommen: ein anderer bekommt dasselbe (kein 401)
  const second = await req('POST', '/api/kiosks/heartbeat', { body: { id: LEGACY, rev: -1 }, headers: { 'x-kiosk-key': 'B'.repeat(40) } });
  assert.equal(second.status, 200);
  assert.equal(second.json.browserToken, undefined);
  // Variante: QR-Kopplung, bevor sich der Agent je gemeldet hat
  const FRESH = 'pi-frisch001';
  assert.ok(await pairDisplay('Neu', FRESH));
  const first = await req('POST', '/api/kiosks/heartbeat', { body: { id: FRESH }, headers: { 'x-kiosk-key': 'C'.repeat(40) } });
  assert.equal(first.json.browserToken, undefined);
  assert.equal(first.json.pairing, true);
});

test('Admin-Sperre gilt auch mit Schrägstrich am Ende', async () => {
  for (const [m, p] of [
    ['GET', '/api/ai/config/'],
    ['PUT', '/api/ai/config/'],
    ['POST', '/api/ai/test/'],
    ['GET', '/api/basalt/config/'],
    ['PUT', '/api/basalt/config/'],
    ['POST', '/api/basalt/test/'],
  ]) {
    assert.equal((await req(m, p, { cookie: dm, body: m === 'GET' ? undefined : {} })).status, 403, `${m} ${p}`);
  }
  assert.equal((await req('GET', '/api/ai/config/', { cookie: admin })).status, 200);
});

test('gespeicherte Schlüssel gehen nur an ihre eigene Adresse', async () => {
  const a = await catcher();
  const b = await catcher();
  const put = await req('PUT', '/api/ai/config', { cookie: admin, body: { text: { enabled: true, url: `${a.url}/v1`, model: 'm', apiKey: 'sk-GEHEIM' }, image: { enabled: true, url: a.url, apiKey: 'ig-GEHEIM' } } });
  assert.equal(put.status, 200);
  // Test gegen eine fremde Adresse: ohne Schlüssel
  await req('POST', '/api/ai/test', { cookie: admin, body: { kind: 'text', url: `${b.url}/v1` } });
  await req('POST', '/api/ai/test', { cookie: admin, body: { kind: 'image', url: b.url } });
  await req('POST', '/api/ai/test', { cookie: admin, body: { kind: 'image', provider: 'openai', url: b.url } });
  assert.equal(b.seen.length, 3);
  assert.ok(b.seen.every((x) => !x.auth.includes('GEHEIM')), JSON.stringify(b.seen));
  // Gegen die gespeicherte Adresse: mit Schlüssel
  await req('POST', '/api/ai/test', { cookie: admin, body: { kind: 'text' } });
  assert.equal(a.seen.at(-1).auth, 'Bearer sk-GEHEIM');
  // Neue Adresse ohne neuen Schlüssel: der alte wird verworfen
  await req('PUT', '/api/ai/config', { cookie: admin, body: { text: { enabled: true, url: `${b.url}/v1`, model: 'm' }, image: { enabled: true, url: a.url } } });
  const cfg = (await req('GET', '/api/ai/config', { cookie: admin })).json;
  assert.equal(cfg.text.hasKey, false);
  assert.equal(cfg.image.hasKey, true, 'gleiche Adresse: Schlüssel bleibt');
  // BasaltNotes ebenso
  await req('PUT', '/api/basalt/config', { cookie: admin, body: { enabled: true, url: a.url, token: 'bn-GEHEIM', vault: 'dnd' } });
  const n = b.seen.length;
  await req('POST', '/api/basalt/test', { cookie: admin, body: { url: b.url } });
  assert.ok(b.seen.length > n);
  assert.ok(b.seen.slice(n).every((x) => !x.auth.includes('GEHEIM')));
  await req('POST', '/api/basalt/test', { cookie: admin, body: {} });
  assert.equal(a.seen.at(-1).auth, 'Bearer bn-GEHEIM');
  await req('PUT', '/api/basalt/config', { cookie: admin, body: { enabled: true, url: b.url, vault: 'dnd' } });
  assert.equal((await req('GET', '/api/basalt/config', { cookie: admin })).json.hasToken, false);
  await req('PUT', '/api/ai/config', { cookie: admin, body: {} });
  await req('PUT', '/api/basalt/config', { cookie: admin, body: {} });
});

test('viele Anmeldeversuche halten den Server nicht an', async () => {
  const logins = Array.from({ length: 48 }, (_, i) => req('POST', '/api/auth/login', { body: { name: `x${i}`, password: 'falsch-falsch' } }));
  await sleep(20);
  const t0 = Date.now();
  assert.equal((await req('GET', '/api/version')).status, 200);
  const ms = Date.now() - t0;
  const statuses = new Set((await Promise.all(logins)).map((r) => r.status));
  assert.ok(ms < 800, `Antwortzeit während der Anmeldeversuche: ${ms} ms`);
  assert.ok([...statuses].every((s) => s === 401 || s === 429), [...statuses].join(','));
});

test('Kopplung: angefangene Kopplungen verdrängen keine echten und blockieren keine neuen', async () => {
  const legit = await req('POST', '/api/auth/pair/start', { body: {}, headers: { 'x-forwarded-for': '10.0.0.5' } });
  for (let i = 0; i < 30; i++) assert.equal((await req('POST', '/api/auth/pair/start', { body: {}, headers: { 'x-forwarded-for': '10.0.0.66' } })).status, 200);
  assert.equal((await req('POST', '/api/auth/pair/poll', { body: { pairId: legit.json.pairId } })).json.state, 'waiting', 'ein Absender verdrängt nur seine eigenen');
  const flood = [];
  for (let i = 0; i < 520; i++) flood.push(req('POST', '/api/auth/pair/start', { body: {}, headers: { 'x-forwarded-for': `10.1.${i >> 8}.${i & 255}` } }));
  const res = await Promise.all(flood);
  assert.ok(res.every((r) => r.status === 200));
  const fresh = await req('POST', '/api/auth/pair/start', { body: {} });
  assert.equal(fresh.status, 200);
  assert.equal((await req('POST', '/api/auth/pair/approve', { cookie: admin, body: { code: fresh.json.code, name: 'TV' } })).status, 200);
});

test('nicht freigegebene Kiosks: Einstellungen erst nach Freigabe, große Meldungen abgelehnt', async () => {
  const big = await req('POST', '/api/kiosks/heartbeat', { raw: JSON.stringify({ id: 'pi-gross001', x: 'y'.repeat(100_000) }), headers: { 'x-kiosk-key': 'D'.repeat(40) } });
  assert.equal(big.status, 413);
  assert.equal(big.json?.error, 'Anfrage zu groß');
  const wifi = Array.from({ length: 5 }, (_, i) => ({ ssid: `${'s'.repeat(1000)}${i}` }));
  const r = await req('POST', '/api/kiosks/heartbeat', { body: { id: 'pi-fremd001', rev: 0, localChange: true, config: { serverUrl: 'http://x', wifi } }, headers: { 'x-kiosk-key': 'E'.repeat(40) } });
  assert.equal(r.json.pairing, true);
  assert.equal(r.json.ack, null, 'nicht übernommen');
  const k = (await req('GET', '/api/kiosks', { cookie: admin })).json.find((x) => x.id === 'pi-fremd001');
  assert.deepEqual(k.desired.wifi, []);
});

// --- Anzeigegeräte und Socket-Ops ---------------------------------------------------------------------------------------

let dmSock;
let devSock;

test('Anzeigegerät bekommt nur, was es zeigt – keine Notizen, Encounter oder fremde Lore', async () => {
  dmSock = await sio({ cookie: dm });
  assert.ok((await dmSock.call('join', { campaignId: cid, role: 'dm' })).state);
  dmSock.emit('ops', [
    { t: 'set', p: ['notepad'], v: 'GEHEIM: Der Wirt ist der Drache' },
    { t: 'set', p: ['encounters', 'e1'], v: { id: 'e1', name: 'Hinterhalt' } },
    { t: 'set', p: ['creatures', 'c1'], v: { id: 'c1', name: 'Drache' } },
    { t: 'set', p: ['lore', 'l1'], v: { id: 'l1', title: 'Aushang', content: 'Sichtbar', secret: 'nur DM' } },
    { t: 'set', p: ['lore', 'l2'], v: { id: 'l2', title: 'Verrat', content: 'Noch nicht zeigen' } },
    { t: 'set', p: ['sessions', 's1'], v: { id: 's1', name: 'Session 1', notes: 'DM-Notiz', mapIds: ['m1'], assetIds: ['a1'] } },
    { t: 'set', p: ['display', 'sessionId'], v: 's1' },
    { t: 'set', p: ['display', 'player', 'loreId'], v: 'l1' },
  ]);
  await sleep(200);
  devSock = await sio({ cookie: device });
  assert.match((await devSock.call('join', { campaignId: cid, role: 'dm' })).error, /nur als Anzeige/);
  const { state } = await devSock.call('join', { campaignId: cid, role: 'player' });
  assert.equal(state.name, 'Geheime Kampagne');
  assert.equal(state.notepad, '');
  assert.deepEqual(state.encounters, {});
  assert.deepEqual(state.creatures, {});
  assert.deepEqual(state.lore, { l1: { id: 'l1', title: 'Aushang', content: 'Sichtbar' } });
  assert.deepEqual(state.sessions, { s1: { id: 's1', mapIds: ['m1'], assetIds: ['a1'], currentSceneId: null } });
  assert.deepEqual(state.party, { members: [] });
  assert.ok(state.display && state.maps && state.assets && state.initiative);
  assert.doesNotMatch(JSON.stringify(state), /GEHEIM|Drache|DM-Notiz|Noch nicht zeigen|nur DM/);

  // Spielleitung zeigt einen anderen Lore-Eintrag: das Gerät bekommt genau diesen; Notizen erreichen es nie
  dmSock.emit('ops', [{ t: 'set', p: ['notepad'], v: 'GEHEIM 2' }]);
  dmSock.emit('ops', [{ t: 'set', p: ['display', 'player', 'loreId'], v: 'l2' }]);
  await sleep(300);
  const got = devSock.got('ops').flat();
  assert.ok(got.some((op) => op.p[0] === 'lore' && op.v?.l2?.content === 'Noch nicht zeigen'));
  assert.ok(got.some((op) => op.p.join('.') === 'display.player.loreId'));
  assert.doesNotMatch(JSON.stringify(got), /GEHEIM 2/);
  // Szenenwechsel: das Gerät erfährt die aktuelle Szene (für Licht und Stimmung der Szene, activeSceneOverlay)
  dmSock.emit('ops', [{ t: 'set', p: ['sessions', 's1', 'currentSceneId'], v: 'c1' }]);
  await sleep(300);
  assert.ok(devSock.got('ops').flat().some((op) => op.p[0] === 'sessions' && op.v?.s1?.currentSceneId === 'c1'));
  // Spieler fehlt heute: das Gerät erfährt nur IDs, Namen und Token-Bilder der Fehlenden – keine Notizen der Gruppe
  dmSock.emit('ops', [
    { t: 'set', p: ['party'], v: { members: [{ id: 'p1', name: 'Arwen', level: 3, notes: 'GEHEIMER Plan', tokenAssetId: 'a1' }, { id: 'p2', name: 'Borin', level: 3, notes: 'Schulden' }] } },
    { t: 'set', p: ['sessions', 's1', 'absentIds'], v: ['p1'] },
  ]);
  await sleep(300);
  const shown = devSock.got('ops').flat();
  const lastOf = (root) => shown.filter((op) => op.p.length === 1 && op.p[0] === root).at(-1)?.v;
  assert.deepEqual(lastOf('party'), { members: [{ id: 'p1', name: 'Arwen', tokenAssetId: 'a1' }] });
  assert.deepEqual(lastOf('sessions').s1.absentIds, ['p1']);
  assert.doesNotMatch(JSON.stringify(shown), /GEHEIMER|Schulden|Borin/);
  dmSock.emit('ops', [{ t: 'del', p: ['sessions', 's1', 'absentIds'] }]);
  await sleep(300);
  const after = devSock.got('ops').flat().filter((op) => op.p.length === 1 && op.p[0] === 'party').at(-1)?.v;
  assert.deepEqual(after, { members: [] });
  // Anwesenheit zählt das Gerät mit
  assert.ok(dmSock.got('presence').some((p) => p.player >= 1));
});

test('Anzeigegerät darf nur seinen eigenen Ausschnitt melden (kein beliebiger Inhalt, keine Binärdaten)', async () => {
  devSock.emit('ops', [{ t: 'set', p: ['display', 'table', 'views'], v: 'kaputt' }]);
  devSock.emit('ops', [{ t: 'set', p: ['display', 'table', 'views', 'fremd'], v: { w: 1, h: 1 } }]);
  devSock.emit('ops', [{ t: 'set', p: ['notepad'], v: 'vom Gerät' }]);
  devSock.emit('ops', [{ t: 'set', p: ['display', 'table', 'views', devSock.id], v: { w: 12.5, h: 7, label: 'TV', extra: 'x'.repeat(1000) } }]);
  devSock.emitBinary('ops', [{ t: 'push', p: ['display', 'table', 'views', devSock.id], v: { _placeholder: true, num: 0 } }], [Buffer.alloc(1_000_000, 7)]);
  await sleep(300);
  const st = (await req('GET', `/api/campaigns/${cid}`, { cookie: dm })).json;
  assert.deepEqual(st.display.table.views, { [devSock.id]: { w: 12.5, h: 7, label: 'TV' } });
  assert.equal(st.notepad, 'GEHEIM 2');
  assert.ok(dmSock.got('ops').flat().some((op) => op.p[3] === devSock.id), 'Spielleitung sieht den Rahmen');
  assert.ok(await alive());
});

test('Ops der Spielleitung: Name/Beschreibung nur als Text, keine Binärdaten', async () => {
  dmSock.emit('ops', [{ t: 'set', p: ['description'], v: { innerHTML: '<img src=x onerror=alert(1)>' } }]);
  dmSock.emit('ops', [{ t: 'push', p: ['name'], v: '<b>x</b>' }]);
  dmSock.emitBinary('ops', [{ t: 'set', p: ['notepadSketch'], v: { _placeholder: true, num: 0 } }], [Buffer.alloc(100_000, 1)]);
  dmSock.emit('ops', [{ t: 'set', p: ['description'], v: 'Eine Beschreibung' }]);
  await sleep(300);
  const st = (await req('GET', `/api/campaigns/${cid}`, { cookie: dm })).json;
  assert.equal(st.description, 'Eine Beschreibung');
  assert.equal(st.name, 'Geheime Kampagne');
  assert.deepEqual(st.notepadSketch, {});
});

test('Effekte (fx): nur bekannte Arten von Personen, in vernünftiger Größe', async () => {
  const n = dmSock.got('fx').length;
  devSock.emit('fx', { type: 'spell', size: 100000 });
  dmSock.emit('fx', { type: 'junk', data: 'x' });
  dmSock.emit('fx', { type: 'ping', x: 1, y: 2, junk: 'x'.repeat(10_000) });
  dmSock.emit('fx', { type: 'ping', mapId: 'm1', x: 1, y: 2, target: 'all' });
  await sleep(300);
  assert.equal(dmSock.got('fx').length, n, 'Gerät sendet keine Effekte');
  assert.deepEqual(devSock.got('fx'), [{ type: 'ping', mapId: 'm1', x: 1, y: 2, target: 'all' }]);
});

// --- Dateien und Anhänge ------------------------------------------------------------------------------------------------

test('hochgeladene HTML/SVG/JS-Dateien führen auf dieser Herkunft keine Skripte aus', async () => {
  const fd = new FormData();
  fd.append('files', new Blob(['<script>alert(1)</script>'], { type: 'text/html' }), 'handout.html');
  fd.append('files', new Blob(['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'], { type: 'image/svg+xml' }), 'karte.svg');
  fd.append('files', new Blob(['alert(1)'], { type: 'text/javascript' }), 'skript.js');
  fd.append('files', new Blob([Buffer.from('89504e470d0a1a0a', 'hex')], { type: 'image/png' }), 'bild.png');
  const up = await fetch(`${BASE}/api/campaigns/${cid}/assets`, { method: 'POST', headers: { cookie: dm }, body: fd });
  assert.equal(up.status, 201);
  const files = Object.fromEntries((await up.json()).map((a) => [path.extname(a.file), a.file]));
  const get = (f) => fetch(`${BASE}/files/${cid}/${f}`, { headers: { cookie: dm } });
  for (const ext of ['.html', '.svg']) {
    const r = await get(files[ext]);
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-security-policy') || '', /sandbox/, ext);
    assert.match(r.headers.get('content-security-policy') || '', /default-src 'none'/, ext);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  }
  const js = await get(files['.js']);
  assert.match(js.headers.get('content-disposition') || '', /attachment/);
  assert.equal(js.headers.get('content-type'), 'application/octet-stream');
  const png = await get(files['.png']);
  assert.equal(png.headers.get('content-security-policy'), null, 'Bilder bleiben unverändert');
  assert.equal(png.headers.get('content-type'), 'image/png');
  assert.equal(png.headers.get('x-content-type-options'), 'nosniff');
});

test('Anhänge aus BasaltNotes: SVG/HTML nur zum Herunterladen, nie mit Skript', async () => {
  const basaltMock = await catcher((rq) => {
    if (rq.url.endsWith('/karte.svg')) return { raw: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', type: 'image/svg+xml' };
    if (rq.url.endsWith('/bild.png')) return { raw: Buffer.from('89504e470d0a1a0a', 'hex'), type: 'image/png' };
    return { data: [] };
  });
  await req('PUT', '/api/basalt/config', { cookie: admin, body: { enabled: true, url: basaltMock.url, token: 'bn', vault: 'dnd' } });
  const svg = await fetch(`${BASE}/api/basalt/attachments/karte.svg?vault=dnd`, { headers: { cookie: dm } });
  assert.equal(svg.status, 200);
  assert.match(svg.headers.get('content-security-policy') || '', /sandbox/);
  assert.match(svg.headers.get('content-disposition') || '', /attachment/);
  assert.equal(svg.headers.get('x-content-type-options'), 'nosniff');
  const png = await fetch(`${BASE}/api/basalt/attachments/bild.png?vault=dnd`, { headers: { cookie: dm } });
  assert.equal(png.headers.get('content-disposition'), null);
  assert.equal(png.headers.get('content-type'), 'image/png');
  await req('PUT', '/api/basalt/config', { cookie: admin, body: {} });
});

test('Ausgangsbild für die Bild-KI: nur aus dem Upload-Ordner, fehlende Datei beendet den Server nicht', async () => {
  const imageApp = await catcher((rq) => {
    if (rq.url.startsWith('/api/v1/workflows')) return [{ file: 'edit.json', title: 'Bearbeiten', mode: 'edit', kind: 'image' }];
    if (rq.url.startsWith('/api/v1/generate')) return { id: 'job1' };
    return { state: 'running' };
  });
  await req('PUT', '/api/ai/config', { cookie: admin, body: { image: { enabled: true, url: imageApp.url } } });
  dmSock.emit('ops', [
    { t: 'set', p: ['assets', 'evilpath01'], v: { id: 'evilpath01', kind: 'image', file: '../../../auth.json' } },
    { t: 'set', p: ['assets', 'missing001'], v: { id: 'missing001', kind: 'image', file: 'gibt-es-nicht.png' } },
  ]);
  await sleep(200);
  for (const sourceAssetId of ['evilpath01', 'missing001']) {
    const r = await req('POST', `/api/campaigns/${cid}/ai/image`, { cookie: dm, body: { workflow: 'edit.json', sourceAssetId, prompt: 'x' } });
    assert.equal(r.status, 400, sourceAssetId);
    assert.equal(r.json.error, 'Ausgangsbild nicht gefunden');
  }
  assert.ok(!imageApp.seen.some((x) => x.url.startsWith('/api/v1/generate')), 'nichts an die Bild-App geschickt');
  assert.ok(await alive());
  await req('PUT', '/api/ai/config', { cookie: admin, body: {} });
});

test('kein Absturz im Protokoll', () => {
  assert.doesNotMatch(logs.join(''), /URIError|RangeError|Unhandled error|Node\.js v\d/);
});

// --- Module einzeln -----------------------------------------------------------------------------------------------------

test('Kiosk-Liste: verwaiste nicht freigegebene Geräte machen Platz, aktive nicht; Längen begrenzt; Datei nur für den Server', async () => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-sec-kiosks-'));
  const kiosks = await import('../server/kiosks.js');
  try {
    const now = Date.now();
    for (let i = 0; i < 20; i++) {
      kiosks.setKeyHash(`pi-flood${String(i).padStart(3, '0')}`, 'h');
      kiosks.heartbeat(`pi-flood${String(i).padStart(3, '0')}`, {});
    }
    kiosks.heartbeat('pi-legacy99', {}); // ohne Schlüssel: zählt nicht und bleibt
    const none = () => false;
    assert.equal(kiosks.makeRoom(none, { now }), false, 'alle 20 aktiv → kein Platz');
    kiosks.get('pi-flood003').lastSeen = now - 11 * 60_000;
    kiosks.get('pi-flood007').lastSeen = now - 30 * 60_000;
    assert.equal(kiosks.makeRoom(none, { now }), true);
    assert.equal(kiosks.get('pi-flood007'), null, 'der am längsten stille weicht');
    assert.ok(kiosks.get('pi-flood003'));
    kiosks.get('pi-flood005').lastSeen = now - 25 * 3600_000;
    assert.equal(kiosks.makeRoom(none, { now }), true);
    assert.equal(kiosks.get('pi-flood005'), null, 'nach 24 h ohne Kontakt entfernt');
    assert.ok(kiosks.get('pi-legacy99'), 'Eintrag ohne Schlüssel bleibt');
    assert.ok(kiosks.makeRoom((id) => id.startsWith('pi-flood'), { now }), 'freigegebene zählen nicht');

    const long = 'x'.repeat(5000);
    kiosks.heartbeat('pi-lang0001', { localChange: true, config: { serverUrl: long, hostname: long, country: long, wifi: Array.from({ length: 50 }, () => ({ ssid: long })) } });
    const d = kiosks.get('pi-lang0001').desired;
    assert.ok(d.serverUrl.length <= 200 && d.hostname.length <= 40 && d.country.length <= 2);
    assert.equal(d.wifi.length, 10);
    assert.ok(d.wifi.every((w) => w.ssid.length <= 64));
    await sleep(400);
    assert.equal(fs.statSync(path.join(process.env.DATA_DIR, 'kiosks.json')).mode & 0o777, 0o600);
  } finally {
    await sleep(300);
    fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test('h(): Objekte aus dem Zustand werden nie zu Markup, Inline-Skripten oder javascript:-Links; ?next= bleibt auf dem Server', async () => {
  const { h, rawHtml, safeNext } = await import('../public/js/util.js');
  // Kleines Ersatz-DOM (erst nach dem Laden setzen – i18n.js prüft beim Laden, ob es ein document gibt)
  class FakeNode {}
  class FakeEl extends FakeNode {
    constructor(tag) {
      super();
      Object.assign(this, { tagName: tag, attrs: {}, listeners: {}, childNodes: [], style: {}, dataset: {}, className: '', innerHTML: '', outerHTML: '', textContent: '', onclick: null, onmouseover: null, href: '', checked: false });
    }
    setAttribute(k, v) {
      this.attrs[k.toLowerCase()] = String(v);
    }
    addEventListener(t, f) {
      (this.listeners[t] ||= []).push(f);
    }
    append(...c) {
      this.childNodes.push(...c);
    }
  }
  const saved = { document: globalThis.document, Node: globalThis.Node, location: globalThis.location };
  globalThis.Node = FakeNode;
  globalThis.document = { createElement: (t) => new FakeEl(t), createTextNode: (s) => Object.assign(new FakeNode(), { text: s }) };
  try {
    // Name/Beschreibung als Objekt (per Op gesetzt) an der Stelle des Attribut-Arguments
    const a = h('h2', { innerHTML: '<img src=x onerror=alert(1)>' });
    assert.equal(a.innerHTML, '');
    const b = h('h2', { onmouseover: "document.title='XSS'", onclick: 'alert(1)', ONCLICK: 'alert(1)' });
    assert.deepEqual(b.attrs, {});
    assert.deepEqual(b.listeners, {});
    assert.equal(b.onclick, null);
    const c = h('div', { outerHTML: ['<img src=x onerror=alert(1)>'], srcDoc: '<script>alert(1)</script>' });
    assert.equal(c.outerHTML, '');
    assert.deepEqual(c.attrs, {});
    for (const href of ['javascript:alert(1)', ' java\tscript:alert(1)', 'JAVASCRIPT:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:x']) {
      assert.equal(h('a', { href }).attrs.href, undefined, href);
    }
    for (const href of ['#party', '/dm.html?c=1', 'https://example.org/x', 'mailto:a@b.c', 'data:image/png;base64,AAAA', 'blob:http://x/1']) {
      assert.equal(h('a', { href }).attrs.href, href, href);
    }
    // Eigenes, markiertes HTML und echte Ereignisse funktionieren weiter
    assert.equal(h('div', { innerHTML: rawHtml('<b>fett</b>') }).innerHTML, '<b>fett</b>');
    const fn = () => {};
    assert.deepEqual(h('button', { onclick: fn }).listeners, { click: [fn] });
    assert.equal(h('input', { checked: true }).checked, true);
    assert.equal(h('p', 'Text').childNodes[0].text, 'Text');

    const next = (n, fallback = '/') => {
      globalThis.location = new URL(`http://127.0.0.1:3000/login.html?next=${encodeURIComponent(n)}`);
      return safeNext(fallback);
    };
    for (const bad of ['/\\evil.example/x', '/\t/evil.example/y', '//evil.example/z', 'https://evil.example/', 'javascript:alert(1)']) assert.equal(next(bad), '/', bad);
    assert.equal(next('/dm.html?c=abc#karte'), '/dm.html?c=abc#karte');
    assert.equal(next('/\\evil.example/x', '/table.html'), '/table.html');
    globalThis.location = new URL('http://127.0.0.1:3000/pair.html');
    assert.equal(safeNext('/table.html'), '/table.html');
  } finally {
    Object.assign(globalThis, saved);
  }
});
