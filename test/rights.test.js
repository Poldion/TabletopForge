// Rechte und Netz-Schutz Ende-zu-Ende: Hostnamen im offenen Betrieb (DNS-Rebinding), X-Forwarded-For nur von einem
// eingetragenen Proxy (TRUST_PROXY), Kiosks aus der offenen Phase nach dem ersten Konto erst nach Bestätigung,
// Technik ändern nur Admins (Spielleitungen bedienen) – mit einem simulierten Kiosk-Agenten.
import { test, before, after } from 'node:test';
import { freePort } from './free-port.js';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { hostName, createHostCheck, parseTrustProxy, hostRejectedText, plainAddress, hostEntry, trustProxyWarning } from '../server/network.js';

const CODE = 'RIGHTS-TEST';
// Eine Adresse dieses Rechners außer loopback: Anfragen darüber kommen wie von einem anderen Gerät im Heimnetz
const LAN = Object.values(os.networkInterfaces())
  .flat()
  .find((i) => i && i.family === 'IPv4' && !i.internal)?.address;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const servers = [];
const sockets = [];

/** Server mit eigenem Datenordner starten. */
async function startServer(env = {}) {
  const port = await freePort();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-rights-'));
  const logs = [];
  const proc = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, SETUP_CODE: CODE, DEMO_CAMPAIGN: '0', TRUST_PROXY: '', ALLOWED_HOSTS: '', PUBLIC_URL: '', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  proc.stdout.on('data', (d) => logs.push(String(d)));
  proc.stderr.on('data', (d) => logs.push(String(d)));
  const srv = { port, dataDir, logs, proc };
  servers.push(srv);
  for (let i = 0; i < 80; i++) {
    try {
      await request(srv, 'GET', '/api/version');
      return srv;
    } catch {
      await sleep(100);
    }
  }
  throw new Error('Server startet nicht');
}

/** HTTP-Anfrage mit frei wählbarer Host-Kopfzeile und Absenderadresse (addr: über welche Adresse verbinden). */
function request(srv, method, url, { body, cookie, headers = {}, addr = '127.0.0.1' } = {}) {
  return new Promise((resolve, reject) => {
    const raw = Buffer.isBuffer(body) ? body : body !== undefined ? Buffer.from(JSON.stringify(body)) : null;
    const h = { ...(raw && !Buffer.isBuffer(body) ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers };
    if (raw) h['content-length'] = raw.length;
    const r = http.request({ host: addr, port: srv.port, method, path: url, headers: h }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try {
          json = JSON.parse(text);
        } catch {
          /* kein JSON */
        }
        const set = res.headers['set-cookie']?.[0] || null;
        resolve({ status: res.statusCode, json, text, headers: res.headers, setCookie: set, cookie: set ? set.split(';')[0] : null });
      });
    });
    r.on('error', reject);
    if (raw) r.write(raw);
    r.end();
  });
}

/** Minimaler Socket.IO-Client (WebSocket, Protokoll v4) mit eigener Host- und Origin-Kopfzeile. */
function sio(srv, { cookie, host, origin } = {}) {
  return new Promise((resolve, reject) => {
    const headers = { ...(cookie ? { cookie } : {}), ...(host ? { host } : {}) };
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/socket.io/?EIO=4&transport=websocket`, { headers, ...(origin ? { origin } : {}) });
    let ackId = 1;
    const acks = new Map();
    const s = {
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
    ws.on('unexpected-response', (_, res) => reject(new Error(`HTTP ${res.statusCode}`)));
  });
}

/** Ein Eintrag eines tar-Archivs (ustar), für ein selbst gebautes Kiosk-Update-Paket. */
function tarEntry(name, data) {
  const head = Buffer.alloc(512);
  head.write(name, 0, 'utf8');
  head.write('0000644\0', 100);
  head.write('0000000\0', 108);
  head.write('0000000\0', 116);
  head.write(`${data.length.toString(8).padStart(11, '0')}\0`, 124);
  head.write('00000000000\0', 136);
  head.write('        ', 148);
  head.write('0', 156);
  head.write('ustar\0', 257);
  head.write('00', 263);
  let sum = 0;
  for (const b of head) sum += b;
  head.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
  return Buffer.concat([head, data, Buffer.alloc((512 - (data.length % 512)) % 512)]);
}
function kupPackage(version) {
  const manifest = Buffer.from(JSON.stringify({ format: 1, version, board: 'zero2w', boot: { sha256: 'a'.repeat(64) }, rootfs: { sha256: 'b'.repeat(64) } }));
  return Buffer.concat([tarEntry('manifest.json', manifest), tarEntry('boot.tar', Buffer.alloc(10)), tarEntry('rootfs.squashfs', Buffer.alloc(10)), Buffer.alloc(1024)]);
}
function multipart(field, filename, buf) {
  const b = `----tf${Math.random().toString(16).slice(2)}`;
  const body = Buffer.concat([Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${field}"; filename="${filename}"\r\nContent-Type: application/octet-stream\r\n\r\n`), buf, Buffer.from(`\r\n--${b}--\r\n`)]);
  return { body, headers: { 'content-type': `multipart/form-data; boundary=${b}` } };
}

after(async () => {
  for (const s of sockets) s.close();
  for (const srv of servers) {
    if (srv.proc.exitCode === null && srv.proc.signalCode === null) {
      const exited = new Promise((r) => srv.proc.once('exit', r));
      srv.proc.kill();
      await exited;
    }
    fs.rmSync(srv.dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

// --- Bausteine ohne Server ------------------------------------------------------------------------------------------

test('Hostnamen: lokale Namen, IP-Adressen, PUBLIC_URL und ALLOWED_HOSTS gelten, fremde Domains nicht', () => {
  assert.equal(hostName('Nas.LAN:4300'), 'nas.lan');
  assert.equal(hostName('[::1]:3000'), '::1');
  assert.equal(hostName('fe80::1'), 'fe80::1');
  assert.equal(hostName('dnd.example.org.'), 'dnd.example.org');
  const ok = createHostCheck({ allowed: 'dnd.example.org, *.forgehome.test', publicUrl: 'https://forge.example.net/' });
  for (const h of ['127.0.0.1:3000', '10.0.0.10:4300', '[::1]:3000', '[fe80::1]', 'localhost:3000', 'nas', 'devhost:4411', 'nas.lan', 'tisch.local', 'nas.home.arpa', 'x.internal', 'pi.localdomain', 'app.localhost', 'dnd.example.org', 'DND.example.org:443', 'forgehome.test', 'a.b.forgehome.test', 'forge.example.net', undefined, '']) {
    assert.equal(ok(h), true, String(h));
  }
  for (const h of ['evil.example', 'rebind.attacker.example:4300', 'example.org', 'xforgehome.test', 'nas.lan.evil.example', 'lan.example', '0x7f.1', 'forge.example.net.evil.example', '[', ':']) {
    assert.equal(ok(h), false, h);
  }
  // „*“ schaltet die Prüfung ab
  assert.equal(createHostCheck({ allowed: '*', publicUrl: '' })('evil.example'), true);
  assert.equal(createHostCheck({ allowed: '', publicUrl: 'kaputt' })('evil.example'), false);
  // Erklärung zweisprachig, ohne Steuerzeichen aus der Kopfzeile
  const [en, de] = hostRejectedText('evil.example:80<script>');
  assert.match(en, /ALLOWED_HOSTS=evil\.example/);
  assert.match(de, /ALLOWED_HOSTS/);
  assert.doesNotMatch(en + de, /<script>/);
});

test('TRUST_PROXY: Zahlen, true/false und Adresslisten wie Express; ohne Eintrag nur loopback', () => {
  assert.equal(parseTrustProxy(undefined), 'loopback');
  assert.equal(parseTrustProxy(''), 'loopback');
  assert.equal(parseTrustProxy('1'), 1);
  assert.equal(parseTrustProxy(' 2 '), 2);
  assert.equal(parseTrustProxy('true'), true);
  assert.equal(parseTrustProxy('FALSE'), false);
  assert.equal(parseTrustProxy('10.0.0.2, loopback'), '10.0.0.2, loopback');
  assert.equal(plainAddress('::ffff:10.0.0.14'), '10.0.0.14');
  assert.equal(plainAddress('::1'), '::1');
});

// --- Offener Betrieb ------------------------------------------------------------------------------------------------

let A; // Server ohne TRUST_PROXY (Standard)
const K1 = 'pi-rechte001';
const K3 = 'pi-rechte003';
const KEY1 = 'r'.repeat(43);
const KEY3 = 's'.repeat(43);
const beat = (srv, id, key, extra = {}, headers = {}) => request(srv, 'POST', '/api/kiosks/heartbeat', { body: { id, hostname: `host-${id}`, ip: '10.0.0.77', ...extra }, headers: { ...(key ? { 'x-kiosk-key': key } : {}), ...headers } });

before(async () => {
  A = await startServer({ ALLOWED_HOSTS: 'dnd.example.org, *.forgehome.test', PUBLIC_URL: 'https://forge.example.net' });
});

test('offener Betrieb: unbekannte Hostnamen bekommen 403 mit zweisprachiger Erklärung, lokale Namen gehen', async () => {
  for (const host of [`127.0.0.1:${A.port}`, `nas.lan:${A.port}`, `devhost:${A.port}`, `localhost:${A.port}`, 'dnd.example.org', 'tisch.forgehome.test', 'forge.example.net']) {
    assert.equal((await request(A, 'GET', '/api/campaigns', { headers: { host } })).status, 200, host);
  }
  const api = await request(A, 'GET', '/api/campaigns', { headers: { host: `rebind.attacker.example:${A.port}` } });
  assert.equal(api.status, 403);
  assert.match(api.json.error, /ALLOWED_HOSTS=rebind\.attacker\.example/);
  assert.match(api.json.error, /Hostnamen/);
  // Auch ändernde Anfragen mit passender Herkunft (so sieht DNS-Rebinding aus) und Seiten
  const write = await request(A, 'POST', '/api/campaigns', { body: { name: 'X' }, headers: { host: 'evil.example', origin: 'http://evil.example' } });
  assert.equal(write.status, 403);
  const page = await request(A, 'GET', '/', { headers: { host: 'evil.example' } });
  assert.equal(page.status, 403);
  assert.match(page.headers['content-type'], /text\/plain/);
  assert.match(page.text, /This server does not accept the host name "evil\.example"/);
  assert.match(page.text, /Dieser Server nimmt den Hostnamen „evil\.example“ nicht an/);
  assert.equal((await request(A, 'GET', '/', { headers: { host: 'nas.lan' } })).status, 200);
  // Im Protokoll ein Hinweis je Name
  await sleep(100);
  assert.match(A.logs.join(''), /Rejected a request for the host name "evil\.example"/);
});

test('offener Betrieb: Socket.IO nur mit bekanntem Hostnamen', async () => {
  await assert.rejects(sio(A, { host: `rebind.attacker.example:${A.port}`, origin: `http://rebind.attacker.example:${A.port}` }), /connect_error/);
  const own = await sio(A, { host: `nas.lan:${A.port}`, origin: `http://nas.lan:${A.port}` });
  own.close();
});

test('offener Betrieb: Kiosk-Agent kommt unter jedem Namen durch (Lebenszeichen, Update-Download), Browser nicht', async () => {
  const hb = await beat(A, K1, KEY1, {}, { host: 'kiosk.example.com' });
  assert.equal(hb.status, 200);
  assert.equal(hb.json.pairing, undefined);
  assert.equal((await beat(A, K3, KEY3)).status, 200);
  assert.equal((await beat(A, 'pi-rechtealt', null)).status, 200); // ältere Software ohne Schlüssel
  const dl = await request(A, 'GET', '/api/kiosk-updates/1.0.0/download', { headers: { host: 'kiosk.example.com' } });
  assert.equal(dl.status, 404, 'erlaubt, nur kein Paket vorhanden');
  // Mit Origin ist es ein Browser – dann gilt die Prüfung
  assert.equal((await beat(A, K1, KEY1, {}, { host: 'evil.example', origin: 'http://evil.example' })).status, 403);
});

test('offener Betrieb: jeder darf Technik ändern (wie bisher)', async () => {
  const settings = (await request(A, 'GET', '/api/settings')).json;
  assert.equal((await request(A, 'PUT', '/api/settings', { body: settings })).status, 200);
  assert.equal((await request(A, 'PUT', '/api/wled', { body: { devices: [] } })).status, 200);
  assert.equal((await request(A, 'PUT', '/api/rules-access', { body: { rotation: 'weekly' } })).json.rotation, 'weekly');
  assert.equal((await request(A, 'PUT', `/api/kiosks/${K1}`, { body: { name: 'Tisch', desired: { wifi: [{ ssid: 'Heim', psk: 'geheimgeheim' }] } } })).status, 200);
  assert.deepEqual((await request(A, 'GET', '/api/kiosks-pending')).json, [], 'ohne Konten gibt es nichts zu bestätigen');
});

test('X-Forwarded-For von einer nicht eingetragenen Adresse zählt nicht: die Bremse greift trotzdem', { skip: !LAN && 'keine Netzadresse außer loopback' }, async () => {
  const fails = [];
  for (let i = 0; i < 6; i++) fails.push(await request(A, 'POST', '/api/auth/login', { addr: LAN, body: { name: 'niemand', password: 'falsch-falsch' }, headers: { 'x-forwarded-for': `198.18.0.${i + 1}`, 'x-lang': 'de' } }));
  assert.ok(fails.every((r) => r.status === 401));
  assert.match(fails[5].json.error, /Fehlversuche/, 'der 6. Versuch ist gesperrt, obwohl jedes Mal eine andere Adresse behauptet wurde');
  // Gastcode der Regelseite ebenso
  const cfg = (await request(A, 'GET', '/api/rules-access')).json;
  const wrong = String((Number(cfg.code) + 1) % 10000).padStart(4, '0');
  let last;
  for (let i = 0; i < 6; i++) last = await request(A, 'POST', '/api/guest/login', { addr: LAN, body: { code: wrong }, headers: { 'x-forwarded-for': `198.18.1.${i + 1}` } });
  assert.equal(last.status, 429);
  // Genau ein klarer Hinweis im Protokoll
  await sleep(100);
  const warnings = A.logs.join('').match(/Ignoring X-Forwarded-For\/-Proto headers from [^:]+: .*Set TRUST_PROXY=/g) || [];
  assert.equal(warnings.length, 1, A.logs.join(''));
  assert.match(warnings[0], new RegExp(`from ${LAN.replace(/\./g, '\\.')}`));
  // loopback gilt weiter als Proxy (z.B. Caddy auf demselben Rechner): kein weiterer Hinweis, XFF wird genutzt
  const viaLoopback = await request(A, 'POST', '/api/auth/login', { body: { name: 'niemand', password: 'falsch-falsch' }, headers: { 'x-forwarded-for': '198.18.9.9' } });
  assert.equal(viaLoopback.status, 401);
  assert.match(viaLoopback.json.error, /stimmt nicht/);
});

// --- Erstes Konto ---------------------------------------------------------------------------------------------------

let admin;
let dm;

test('erstes Konto: Kiosks aus der offenen Phase werden nicht still freigegeben, sondern einmal nachgefragt', async () => {
  const setup = await request(A, 'POST', '/api/auth/setup', { body: { code: CODE, name: 'Admin', password: 'geheim123' } });
  assert.equal(setup.status, 200);
  admin = setup.cookie;
  // Der Kiosk bekommt nichts und zeigt seinen QR-Code
  const hb = await beat(A, K1, KEY1);
  assert.equal(hb.status, 200);
  assert.equal(hb.json.pairing, true);
  assert.equal(hb.json.desired, null);
  assert.equal(hb.json.browserToken, undefined);
  assert.doesNotMatch(hb.text, /geheimgeheim/);
  // Der Admin sieht die Liste mit Name, Adresse und „zuletzt gesehen“
  const pending = (await request(A, 'GET', '/api/kiosks-pending', { cookie: admin })).json;
  assert.deepEqual(pending.map((k) => k.id).sort(), [K1, K3]);
  const k1 = pending.find((k) => k.id === K1);
  assert.equal(k1.name, 'Tisch');
  assert.equal(k1.ip, '10.0.0.77');
  assert.equal(k1.hostname, `host-${K1}`);
  assert.ok(k1.lastSeen > Date.now() - 60_000);
  assert.ok(!JSON.stringify(pending).includes('keyHash'));
  const listed = (await request(A, 'GET', '/api/kiosks', { cookie: admin })).json;
  assert.equal(listed.find((k) => k.id === K1).pendingApproval, true);
  assert.equal(listed.find((k) => k.id === K1).paired, false);
  // Mit Konto prüft der Server den Hostnamen nicht mehr (fremde Domains haben kein Anmelde-Cookie)
  assert.equal((await request(A, 'GET', '/api/campaigns', { cookie: admin, headers: { host: 'forge.example.com' } })).status, 200);
  assert.equal((await request(A, 'GET', '/api/campaigns', { headers: { host: 'forge.example.com' } })).status, 401);
});

test('Rechte: Spielleitung bedient Anzeigen, ändert aber keine Technik', async () => {
  assert.equal((await request(A, 'POST', '/api/users', { cookie: admin, body: { name: 'Spielleitung', password: 'passwort1', role: 'dm' } })).status, 201);
  dm = (await request(A, 'POST', '/api/auth/login', { body: { name: 'Spielleitung', password: 'passwort1' } })).cookie;
  assert.ok(dm);
  const cid = (await request(A, 'POST', '/api/campaigns', { cookie: dm, body: { name: 'Runde' } })).json.id;
  const devices = (await request(A, 'GET', '/api/devices', { cookie: admin })).json;
  const settings = (await request(A, 'GET', '/api/settings', { cookie: dm })).json;
  const pkg = multipart('file', 'x.kup', kupPackage('9.9.1'));
  const denied = [
    ['PUT', '/api/settings', { body: settings }],
    ['PUT', '/api/settings/', { body: settings }],
    ['PUT', '/api/wled', { body: { devices: [{ name: 'X', host: '127.0.0.1:1' }] } }],
    ['GET', '/api/wled/test?host=127.0.0.1:1', {}],
    ['POST', '/api/kiosk-updates', { body: pkg.body, headers: pkg.headers }],
    ['DELETE', '/api/kiosk-updates/9.9.1', {}],
    ['DELETE', `/api/kiosks/${K3}`, {}],
    ['PUT', `/api/kiosks/${K3}`, { body: { desired: { serverUrl: 'http://attacker.example' } } }],
    ['PUT', `/api/kiosks/${K3}`, { body: { name: 'Umbenannt' } }],
    ['PUT', `/api/kiosks/${K3}`, { body: { display: { mode: 'table' }, desired: { wifi: [] } } }],
    ['POST', `/api/kiosks/${K3}/command`, { body: { cmd: 'update', version: '9.9.1' } }],
    ['PUT', '/api/rules-access', { body: { enabled: false } }],
    ['PUT', `/api/devices/${devices[0]?.id || 'x'}`, { body: { name: 'X' } }],
    ['DELETE', `/api/devices/${devices[0]?.id || 'x'}`, {}],
    ['GET', '/api/kiosks-pending', {}],
    ['POST', `/api/kiosks-pending/${K1}`, {}],
    ['DELETE', '/api/kiosks-pending', {}],
    ['GET', '/api/ai/config', {}],
  ];
  for (const [m, url, o] of denied) {
    const r = await request(A, m, url, { cookie: dm, ...o });
    assert.equal(r.status, 403, `${m} ${url}: ${r.text}`);
  }
  // Englische Meldung, wenn der Browser englisch ist
  assert.equal((await request(A, 'PUT', `/api/kiosks/${K3}`, { cookie: dm, body: { name: 'X' }, headers: { 'x-lang': 'en' } })).json.error, 'Only admins may set up kiosk devices.');
  // Anzeigen freigeben: nur Admins
  const start = await request(A, 'POST', '/api/auth/pair/start', { body: {} });
  const ap = await request(A, 'POST', '/api/auth/pair/approve', { cookie: dm, body: { code: start.json.code, name: 'TV' } });
  assert.equal(ap.status, 403);
  assert.match(ap.json.error, /Nur Admins/);
  assert.equal((await request(A, 'POST', '/api/auth/pair/poll', { body: { pairId: start.json.pairId } })).json.state, 'waiting');
  // Nichts davon ist passiert
  assert.equal((await request(A, 'GET', '/api/rules-access', { cookie: dm })).json.enabled, true);
  assert.ok((await request(A, 'GET', '/api/kiosks', { cookie: dm })).json.some((k) => k.id === K3 && k.name !== 'Umbenannt'));
  assert.equal((await request(A, 'GET', '/api/kiosks-pending', { cookie: admin })).json.length, 2);

  // Bedienen ist erlaubt
  const allowed = [
    ['GET', '/api/settings', {}],
    ['GET', '/api/wled', {}],
    ['POST', '/api/wled/mood', { body: { mood: 'warm' } }],
    ['POST', '/api/wled/mood', { body: { mood: null } }],
    ['GET', '/api/kiosks', {}],
    ['GET', '/api/kiosk-updates', {}],
    ['PUT', `/api/kiosks/${K3}`, { body: { display: { campaignId: cid, mode: 'calibrate' } } }],
    ['PUT', `/api/kiosks/${K3}`, { body: { display: { campaignId: cid, mode: 'player' } } }],
    ['POST', `/api/kiosks/${K3}/command`, { body: { cmd: 'reload' } }],
    ['POST', `/api/kiosks/${K3}/command`, { body: { cmd: 'restart-browser' } }],
    ['POST', `/api/kiosks/${K3}/command`, { body: { cmd: 'reboot' } }],
    ['GET', '/api/rules-access', {}],
    ['GET', '/api/rules-access/qr.svg', {}],
    ['POST', '/api/rules-access/new', {}],
    ['GET', '/api/devices', {}],
    ['GET', `/api/auth/pair/info?code=${start.json.code}`, {}],
  ];
  for (const [m, url, o] of allowed) {
    const r = await request(A, m, url, { cookie: dm, ...o });
    assert.equal(r.status, 200, `${m} ${url}: ${r.text}`);
  }
  const k3 = (await request(A, 'GET', '/api/kiosks', { cookie: dm })).json.find((k) => k.id === K3);
  assert.deepEqual(k3.display, { campaignId: cid, mode: 'player', follow: null });
  assert.deepEqual(k3.pendingCommands, ['restart-browser', 'reboot']);
});

test('Rechte: Admin gibt einen Kiosk aus der offenen Phase frei und spielt ein Update ein; der simulierte Kiosk holt es', async () => {
  assert.equal((await request(A, 'POST', `/api/kiosks-pending/${K1}`, { cookie: admin })).status, 200);
  assert.equal((await request(A, 'GET', '/api/devices', { cookie: admin })).json.find((d) => d.kioskId === K1).approvedBy, 'Admin');
  // Lebenszeichen: jetzt mit Einstellungen (WLAN aus der offenen Phase) und Einmal-Anmeldung für den Browser
  const hb = await beat(A, K1, KEY1, { rev: 0, agent: '1.9.0', platform: { board: 'raspberrypi,model-zero-2-w', os: 'buildroot', updates: 'zero2w' }, system: '1.0.0', slot: 'a' });
  assert.equal(hb.status, 200);
  assert.ok(hb.json.browserToken);
  assert.equal(hb.json.desired.wifi[0].psk, 'geheimgeheim');
  const login = await request(A, 'GET', `/auth/kiosk?id=${K1}&token=${encodeURIComponent(hb.json.browserToken)}`);
  assert.equal(login.status, 302);
  assert.ok(login.cookie);
  assert.equal((await request(A, 'GET', `/api/kiosks/${K1}/display`, { cookie: login.cookie })).status, 200);
  assert.equal((await request(A, 'GET', '/api/settings', { cookie: login.cookie })).status, 200);
  // Das Gerät selbst darf keine Technik ändern
  assert.equal((await request(A, 'PUT', '/api/settings', { cookie: login.cookie, body: {} })).status, 401);
  // Update: hochladen (Admin), Spielleitung darf es nicht installieren, Admin schon
  const pkg = multipart('file', 'x.kup', kupPackage('9.9.1'));
  const up = await request(A, 'POST', '/api/kiosk-updates', { cookie: admin, body: pkg.body, headers: pkg.headers });
  assert.equal(up.status, 201, up.text);
  assert.equal((await request(A, 'POST', `/api/kiosks/${K1}/command`, { cookie: dm, body: { cmd: 'update', version: '9.9.1' } })).status, 403);
  const cmd = await request(A, 'POST', `/api/kiosks/${K1}/command`, { cookie: admin, body: { cmd: 'update', version: '9.9.1' } });
  assert.equal(cmd.status, 200, cmd.text);
  const next = await beat(A, K1, KEY1, { rev: hb.json.desired.rev, agent: '1.9.0', platform: { board: 'raspberrypi,model-zero-2-w', os: 'buildroot', updates: 'zero2w' }, system: '1.0.0', slot: 'a' });
  assert.deepEqual(next.json.commands, ['update:9.9.1']);
  const dl = await request(A, 'GET', '/api/kiosk-updates/9.9.1/download', { headers: { 'x-kiosk-id': K1, 'x-kiosk-key': KEY1 } });
  assert.equal(dl.status, 200);
  assert.equal((await request(A, 'GET', '/api/kiosk-updates/9.9.1/download', { headers: { 'x-kiosk-id': K3, 'x-kiosk-key': KEY3 } })).status, 401, 'nicht freigegebener Kiosk lädt nichts');
  // Admin räumt auf
  assert.equal((await request(A, 'DELETE', '/api/kiosk-updates/9.9.1', { cookie: admin })).status, 204);
  assert.equal((await request(A, 'PUT', '/api/rules-access', { cookie: admin, body: { rotation: 'daily' } })).status, 200);
  assert.equal((await request(A, 'PUT', `/api/kiosks/${K1}`, { cookie: admin, body: { name: 'Spieltisch' } })).json.name, 'Spieltisch');
});

test('„Übrige nicht freigeben“ verwirft die Liste; der übrige Kiosk bleibt gesperrt und zeigt seinen QR-Code', async () => {
  assert.equal((await request(A, 'DELETE', '/api/kiosks-pending', { cookie: admin })).status, 204);
  assert.deepEqual((await request(A, 'GET', '/api/kiosks-pending', { cookie: admin })).json, []);
  assert.equal((await request(A, 'POST', `/api/kiosks-pending/${K3}`, { cookie: admin })).status, 404);
  const k3 = (await request(A, 'GET', '/api/kiosks', { cookie: admin })).json.find((k) => k.id === K3);
  assert.equal(k3.paired, false);
  assert.equal(k3.pendingApproval, false);
  const hb = await beat(A, K3, KEY3);
  assert.equal(hb.json.pairing, true);
  assert.equal(hb.json.browserToken, undefined);
  // Ältere Kiosk-Software ohne Schlüssel: wie bisher kein Fehler, nichts preisgegeben
  const old = await beat(A, 'pi-rechtealt', null);
  assert.equal(old.status, 200);
  assert.equal(old.json.pairing, true);
  // Liste ist dauerhaft erledigt (auch nach einem Neustart)
  await sleep(500);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(A.dataDir, 'auth.json'), 'utf8')).pendingKiosks, []);
});

test('ohne eingetragenen Proxy: kein Secure-Cookie aus X-Forwarded-Proto eines fremden Absenders', { skip: !LAN && 'keine Netzadresse außer loopback' }, async () => {
  const r = await request(A, 'POST', '/api/auth/login', { addr: LAN, body: { name: 'Admin', password: 'geheim123' }, headers: { 'x-forwarded-proto': 'https' } });
  assert.equal(r.status, 200, r.text);
  assert.doesNotMatch(r.setCookie, /Secure/);
});

test('TRUST_PROXY=<Adresse des Proxys>: dessen X-Forwarded-For und -Proto gelten (Absender, Secure-Cookie)', { skip: !LAN && 'keine Netzadresse außer loopback' }, async () => {
  const B = await startServer({ TRUST_PROXY: LAN });
  const setup = await request(B, 'POST', '/api/auth/setup', { addr: LAN, body: { code: CODE, name: 'Admin', password: 'geheim123' }, headers: { 'x-forwarded-proto': 'https', 'x-forwarded-for': '203.0.113.7' } });
  assert.equal(setup.status, 200, setup.text);
  assert.match(setup.setCookie, /Secure/);
  // Jeder Absender hinter dem Proxy hat seine eigene Bremse
  for (let i = 0; i < 6; i++) {
    const r = await request(B, 'POST', '/api/auth/login', { addr: LAN, body: { name: 'Admin', password: 'falsch-falsch' }, headers: { 'x-forwarded-for': `203.0.113.${20 + i}` } });
    assert.match(r.json.error, /stimmt nicht/);
  }
  // … und derselbe Absender wird gesperrt
  let last;
  for (let i = 0; i < 6; i++) last = await request(B, 'POST', '/api/auth/login', { addr: LAN, body: { name: 'Admin', password: 'falsch-falsch' }, headers: { 'x-forwarded-for': '203.0.113.99' } });
  assert.match(last.json.error, /Fehlversuche/);
  // QR-Adresse hinter dem Proxy mit HTTPS
  const pair = await request(B, 'POST', '/api/auth/pair/start', { addr: LAN, body: {}, headers: { 'x-forwarded-proto': 'https', host: 'forge.example.org' } });
  assert.match(pair.json.approveUrl, /^https:\/\/forge\.example\.org\/approve\.html/);
  await sleep(100);
  assert.doesNotMatch(B.logs.join(''), /Ignoring X-Forwarded/);
});

// --- Liste „Diese Geräte freigeben?“: gilt nur für Gerät und Schlüssel aus der offenen Phase ----------------------------

/** Server mit demselben Datenordner neu starten (z.B. nach einer Änderung an kiosks.json). */
async function restart(srv) {
  const exited = new Promise((r) => srv.proc.once('exit', r));
  srv.proc.kill();
  await exited;
  const proc = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(srv.port), DATA_DIR: srv.dataDir, SETUP_CODE: CODE, DEMO_CAMPAIGN: '0', TRUST_PROXY: '', ALLOWED_HOSTS: '', PUBLIC_URL: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  proc.stdout.on('data', (d) => srv.logs.push(String(d)));
  proc.stderr.on('data', (d) => srv.logs.push(String(d)));
  srv.proc = proc;
  for (let i = 0; i < 80; i++) {
    try {
      await request(srv, 'GET', '/api/version');
      return srv;
    } catch {
      await sleep(100);
    }
  }
  throw new Error('Server startet nicht');
}

test('Freigabeliste: Eintrag gilt nur mit dem Schlüssel von damals, wird nicht verdrängt, zeigt die echte Absenderadresse', async () => {
  const C = await startServer();
  const P1 = 'pi-schrank01';
  const KEYA = 'a'.repeat(43);
  const KEYC = 'c'.repeat(43);
  const from = LAN || '127.0.0.1';
  const hb = (id, key, body = {}) => request(C, 'POST', '/api/kiosks/heartbeat', { addr: from, body: { id, ...body }, headers: { 'x-kiosk-key': key } });
  assert.equal((await hb(P1, KEYA, { ip: '10.0.0.60', hostname: 'tisch-keller' })).status, 200);
  const setup = await request(C, 'POST', '/api/auth/setup', { body: { code: CODE, name: 'Admin', password: 'geheim123' } });
  const adm = setup.cookie;
  const listed = (await request(C, 'GET', '/api/kiosks-pending', { cookie: adm })).json;
  assert.equal(listed.length, 1);
  assert.equal(listed[0].ip, '10.0.0.60', 'vom Gerät gemeldet');
  assert.equal(listed[0].from, from, 'tatsächliche Absenderadresse');

  // Gerät seit über 24 h still: Ein neues Gerät verdrängt den Listeneintrag nicht (früher löschte makeRoom ihn)
  await sleep(500);
  const file = path.join(C.dataDir, 'kiosks.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const entry = data[P1] || data.kiosks?.[P1];
  assert.ok(entry, 'Kiosk in kiosks.json');
  entry.lastSeen = Date.now() - 25 * 3600_000;
  fs.writeFileSync(file, JSON.stringify(data));
  await restart(C);
  assert.equal((await hb('pi-angreif01', KEYC)).status, 200);
  assert.ok((await request(C, 'GET', '/api/kiosks', { cookie: adm })).json.some((k) => k.id === P1), 'Eintrag steht noch');
  assert.equal((await hb(P1, KEYC, { ip: '10.0.0.60', hostname: 'tisch-keller' })).status, 401, 'fremder Schlüssel unter derselben ID');

  // Verschwindet der Eintrag doch (z.B. aus einer älteren Version gelöscht) und meldet sich unter der ID ein Gerät mit
  // anderem Schlüssel: nicht mehr auf der Liste, Freigabe ohne QR-Code unmöglich
  await sleep(500);
  const d2 = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (d2.kiosks) delete d2.kiosks[P1];
  else delete d2[P1];
  fs.writeFileSync(file, JSON.stringify(d2));
  await restart(C);
  const fake = await hb(P1, KEYC, { ip: '10.0.0.60', hostname: 'tisch-keller' });
  assert.equal(fake.json.pairing, true);
  assert.deepEqual((await request(C, 'GET', '/api/kiosks-pending', { cookie: adm })).json, []);
  assert.equal((await request(C, 'GET', '/api/kiosks', { cookie: adm })).json.find((k) => k.id === P1).pendingApproval, false);
  assert.equal((await request(C, 'POST', `/api/kiosks-pending/${P1}`, { cookie: adm })).status, 404);
  const again = await hb(P1, KEYC);
  assert.equal(again.json.browserToken, undefined);
  assert.equal(again.json.desired, null);
});

test('Freigabeliste: per QR-Code gekoppelter und danach entzogener Kiosk erscheint nicht wieder', async () => {
  const D = await startServer();
  const Q = 'pi-qrpair01';
  const KEYQ = 'q'.repeat(43);
  const hb = () => request(D, 'POST', '/api/kiosks/heartbeat', { body: { id: Q, ip: '10.0.0.70' }, headers: { 'x-kiosk-key': KEYQ } });
  await hb();
  const adm = (await request(D, 'POST', '/api/auth/setup', { body: { code: CODE, name: 'Admin', password: 'geheim123' } })).cookie;
  assert.deepEqual((await request(D, 'GET', '/api/kiosks-pending', { cookie: adm })).json.map((k) => k.id), [Q]);
  const st = await request(D, 'POST', '/api/auth/pair/start', { body: { kiosk: Q } });
  assert.equal((await request(D, 'POST', '/api/auth/pair/approve', { cookie: adm, body: { code: st.json.code, name: 'Tisch' } })).status, 200);
  assert.deepEqual((await request(D, 'GET', '/api/kiosks-pending', { cookie: adm })).json, []);
  const dev = (await request(D, 'GET', '/api/devices', { cookie: adm })).json.find((x) => x.kioskId === Q);
  assert.equal((await request(D, 'DELETE', `/api/devices/${dev.id}`, { cookie: adm })).status, 204);
  assert.deepEqual((await request(D, 'GET', '/api/kiosks-pending', { cookie: adm })).json, []);
  assert.equal((await request(D, 'GET', '/api/kiosks', { cookie: adm })).json.find((k) => k.id === Q).pendingApproval, false);
  assert.equal((await request(D, 'POST', `/api/kiosks-pending/${Q}`, { cookie: adm })).status, 404);
  const after = await hb();
  assert.equal(after.json.pairing, true);
  assert.equal(after.json.browserToken, undefined);
  await sleep(500);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(D.dataDir, 'auth.json'), 'utf8')).pendingKiosks, []);
});

test('Hostnamen: kopierte Adressen in ALLOWED_HOSTS und PUBLIC_URL ohne Schema gelten; TRUST_PROXY als Zahl warnt', () => {
  const check = createHostCheck({ allowed: 'https://dnd.example.org/, example.net/pfad, http://*.forgehome.test:8443, user@x.example.com, kaputt name', publicUrl: 'forge.example.net' });
  for (const h of ['dnd.example.org', 'example.net', 'a.forgehome.test', 'x.example.com', 'forge.example.net:443']) assert.equal(check(h), true, h);
  for (const h of ['evil.example', 'example.org', 'pfad.example.net']) assert.equal(check(h), false, h);
  assert.equal(hostEntry('HTTPS://Dnd.Example.org:8443/x?y'), 'dnd.example.org');
  assert.equal(hostEntry('*.example.org/'), '*.example.org');
  assert.equal(hostEntry('*'), '*');
  assert.equal(hostEntry('a b'), '');
  for (const v of ['1', '2', 'true', ' TRUE ']) assert.match(trustProxyWarning(v), /counts proxy hops/, v);
  for (const v of ['', undefined, '0', 'false', 'loopback', '10.0.0.15', '10.0.0.0/24, loopback']) assert.equal(trustProxyWarning(v), null, String(v));
});

test('Hostnamen: Browser bekommen eine kleine HTML-Seite (Handy, Sprache des Browsers), Werkzeuge Text, die API JSON', async () => {
  const E = await startServer(); // offener Betrieb (A hat inzwischen ein Konto)
  const de = await request(E, 'GET', '/dm.html', { headers: { host: 'evil.example', accept: 'text/html,application/xhtml+xml', 'accept-language': 'de-DE,de;q=0.9' } });
  assert.equal(de.status, 403);
  assert.match(de.headers['content-type'], /text\/html/);
  assert.match(de.text, /<meta name="viewport" content="width=device-width/);
  assert.match(de.text, /Hostname nicht erlaubt/);
  assert.match(de.text, /ALLOWED_HOSTS=evil\.example/);
  const en = await request(E, 'GET', '/', { headers: { host: 'evil.example', accept: 'text/html' } });
  assert.match(en.text, /<html lang="en">/);
  assert.match(en.text, /Host name not accepted/);
  const esc = await request(E, 'GET', '/', { headers: { host: 'evil.example"><script>x', accept: 'text/html' } });
  assert.doesNotMatch(esc.text, /<script>x/);
  const css = await request(E, 'GET', '/css/style.css', { headers: { host: 'evil.example', accept: 'text/css,*/*;q=0.1' } });
  assert.match(css.headers['content-type'], /text\/plain/);
});

test('kein Absturz im Protokoll', () => {
  assert.doesNotMatch(servers.map((s) => s.logs.join('')).join(''), /TypeError|ReferenceError|Unhandled error|Node\.js v\d/);
});
