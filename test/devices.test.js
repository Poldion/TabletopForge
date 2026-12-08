// Etappe 4 – Geräte vereinheitlichen (Runde 3): Darstellung je Gerät (Frage 3) mit Vorrang Adresse › Gerät › Browser ›
// älterer Kampagnenwert › Hardware, EINE Geräteliste aus Kiosks und freigegebenen Anzeigen, Meldungen der Kiosks in der
// Sprache der Ansicht. Dazu Ende-zu-Ende mit echtem Server: Darstellung und Monitordaten am Gerät, Rechte (ändern nur
// Admins, neu laden alle Spielleitungen), was eine Anzeige zeigt, Neuladen per Socket.
import { test, before, after } from 'node:test';
import { freePort } from './free-port.js';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { cleanRender, renderFromQuery, resolveRender, mergeDevices } from '../shared/devices.js';
import { getRender, setRender, RENDER_KEY } from '../public/js/device-prefs.js';
import { legacyTranslator } from '../public/js/i18n.js';
import en from '../public/i18n/en.js';

// --- Darstellung: Werte prüfen und auflösen ------------------------------------------------------------------------

test('Darstellung: nur bekannte Werte in Grenzen, leer = null', () => {
  assert.equal(cleanRender(null), null);
  assert.equal(cleanRender({}), null);
  assert.equal(cleanRender([]), null);
  assert.equal(cleanRender({ perf: 'turbo', anim: 'x', maxFps: 3, scale: 2 }), null);
  assert.deepEqual(cleanRender({ perf: 'low', anim: 'lean', maxFps: '30', scale: '0.755', extra: 1 }), { perf: 'low', anim: 'lean', maxFps: 30, scale: 0.76 });
  assert.deepEqual(cleanRender({ maxFps: 0 }), { maxFps: 0 }, '0 = ohne Grenze');
  assert.deepEqual(cleanRender({ perf: 'high', maxFps: '', scale: null }), { perf: 'high' });
  assert.equal(cleanRender({ maxFps: 500 }), null);
});

test('Darstellung: Adressparameter wie bisher (?perf, ?anim, ?maxfps, ?scale)', () => {
  const q = (s) => {
    const u = new URLSearchParams(s);
    return (k) => u.get(k);
  };
  assert.deepEqual(renderFromQuery(q('')), {});
  assert.deepEqual(renderFromQuery(q('perf=low&anim=lean&maxfps=24&scale=0.5')), { perf: 'low', anim: 'lean', maxFps: 24, scale: 0.5 });
  // bisher: jeder andere anim-Wert = voll, maxfps=0 = ohne Grenze, unsinnige Werte bleiben ohne Wirkung
  assert.deepEqual(renderFromQuery(q('anim=1&maxfps=0&perf=fast&scale=x')), { anim: 'full', maxFps: 0 });
});

test('Darstellung: Vorrang Adresse › Gerät › Browser › Kampagne › Hardware › Vorgabe', () => {
  // Spieltisch ohne alles: flüssig, voll belebt (Browser) bzw. schlank (Kiosk)
  let r = resolveRender({});
  assert.equal(r.perf, 'high');
  assert.equal(r.lean, false);
  assert.equal(r.maxFps, null);
  assert.equal(r.scale, 1);
  assert.equal(resolveRender({ kiosk: true }).lean, true);
  // Hardware des Kiosks (Pi Zero: sparsam) – solange nichts anderes gilt
  assert.equal(resolveRender({ hardware: 'low', kiosk: true }).perf, 'low');
  // Älterer Kampagnenwert bleibt Vorgabe, bis ein Gerät einen eigenen hat (Migration Frage 3)
  r = resolveRender({ campaign: 'high', hardware: 'low' });
  assert.deepEqual([r.perf, r.from.perf], ['high', 'campaign']);
  r = resolveRender({ campaign: 'high', hardware: 'low', browser: { perf: 'low' } });
  assert.deepEqual([r.perf, r.from.perf], ['low', 'browser']);
  r = resolveRender({ campaign: 'low', browser: { perf: 'low' }, device: { perf: 'high' } });
  assert.deepEqual([r.perf, r.from.perf], ['high', 'device'], 'Gerät (Server) vor diesem Browser');
  r = resolveRender({ url: { perf: 'low' }, device: { perf: 'high', maxFps: 30 }, browser: { scale: 0.5 } });
  assert.deepEqual([r.perf, r.from.perf, r.maxFps, r.scale], ['low', 'url', 30, 0.5], 'Adresse geht vor, die übrigen Werte einzeln');
  r = resolveRender({ url: { anim: 'full' }, kiosk: true, device: { anim: 'lean' } });
  assert.equal(r.lean, false);
  // Spieler-Display: bisher immer sparsam und voll belebt – Kampagne und Hardware gelten dort nicht
  r = resolveRender({ page: 'player', campaign: 'high', hardware: 'high', kiosk: true });
  assert.deepEqual([r.perf, r.lean], ['low', false]);
  assert.equal(resolveRender({ page: 'player', device: { perf: 'high' } }).perf, 'high');
});

function fakeStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null };
}

test('Dieses Gerät: Darstellung im Browser (geprüft, Automatisch entfernt den Eintrag)', () => {
  const s = fakeStorage({ [RENDER_KEY]: '{"perf":"low","maxFps":999}' });
  assert.deepEqual(getRender(s), { perf: 'low' });
  assert.deepEqual(setRender({ perf: 'high', scale: 0.75 }, s), { perf: 'high', scale: 0.75 });
  assert.deepEqual(JSON.parse(s.getItem(RENDER_KEY)), { perf: 'high', scale: 0.75 });
  setRender(null, s);
  assert.equal(s.getItem(RENDER_KEY), null);
  assert.equal(getRender(fakeStorage({ [RENDER_KEY]: 'kaputt{' })), null);
  assert.equal(getRender(null), null, 'ohne Speicher: Automatisch');
});

// --- Eine Geräteliste ----------------------------------------------------------------------------------------------

test('Geräteliste: Kiosk mit Freigabe nur einmal, Browser-Anzeigen dazu, nach Name', () => {
  const kiosks = [
    { id: 'pi-tisch01', name: 'Tisch' },
    { id: 'pi-wand002', name: 'Wand' },
  ];
  const devices = [
    { id: 'd1', name: 'Kiosk tisch01', kioskId: 'pi-tisch01' },
    { id: 'd2', name: 'Arbeitszimmer-TV', kioskId: null },
    // ältere Kiosk-Software ohne Agent-Eintrag: als Browser-Anzeige
    { id: 'd3', name: 'Alter Pi', kioskId: 'pi-alt0003' },
  ];
  const list = mergeDevices(kiosks, devices);
  assert.deepEqual(
    list.map((e) => [e.key, e.kind, e.name]),
    [
      ['device:d3', 'browser', 'Alter Pi'],
      ['device:d2', 'browser', 'Arbeitszimmer-TV'],
      ['kiosk:pi-tisch01', 'kiosk', 'Tisch'],
      ['kiosk:pi-wand002', 'kiosk', 'Wand'],
    ],
  );
  const tisch = list.find((e) => e.key === 'kiosk:pi-tisch01');
  assert.equal(tisch.device.id, 'd1');
  assert.equal(list.find((e) => e.key === 'kiosk:pi-wand002').device, null);
  assert.deepEqual(mergeDevices(), []);
  assert.deepEqual(mergeDevices(null, null), []);
});

// --- Meldungen der Kiosks (ota.py, deutsch) in der Sprache der Ansicht ---------------------------------------------

test('Meldungen der Kiosk-Software erscheinen englisch (auch verschachtelt und mit eingesetzten Werten)', () => {
  const t = legacyTranslator(en);
  const src = fs.readFileSync('kiosk/files/rootfs/opt/kiosk/ota.py', 'utf8');
  // Beispielwerte für die Platzhalter in f-Strings
  const sample = (s) => s.replace(/\{[^}]+\}/g, (m) => (/size/.test(m) ? '734003200' : /version/.test(m) ? '3.1.0' : /PUBKEY/.test(m) ? '/etc/kiosk/update.pub' : 'rootfs.img'));
  const status = [...src.matchAll(/_set\("\w+",[^\n]*?,\s*f?"([^"]+)"\)/g)].map((m) => sample(m[1])).filter((s) => !s.startsWith('Update fehlgeschlagen'));
  const errors = [...src.matchAll(/(?:RuntimeError|ConnectionError)\(f?"([^"]+)"\)/g)].map((m) => sample(m[1]));
  errors.push(/UNSIGNED = "([^"]+)"/.exec(src)[1]);
  assert.ok(status.length >= 5 && errors.length >= 12, `Meldungen gefunden: ${status.length} + ${errors.length}`);
  const german = /[äöüß]|\b(nicht|Paket|Gerät|ist|der|das|Update fehlgeschlagen|bitte|läuft)\b/;
  const left = [];
  for (const msg of [...status, ...errors, ...errors.map((e) => `Update fehlgeschlagen: ${e}`)]) {
    const out = t(msg);
    if (out === msg || german.test(out)) left.push(`${msg} → ${out}`);
  }
  assert.deepEqual(left, []);
  assert.equal(t('Update fehlgeschlagen: Prüfsumme von system.img stimmt nicht – Download beschädigt'), 'Update failed: Checksum of system.img does not match – download damaged');
  assert.equal(t('Update auf 3.1.0 installiert'), 'Update to 3.1.0 installed');
  // Unbekanntes (z.B. englische Meldungen aus Python) bleibt, wie es ist
  assert.equal(t('Update fehlgeschlagen: HTTP Error 404: Not Found'), 'Update failed: HTTP Error 404: Not Found');
  assert.equal(t('<urlopen error timed out>'), '<urlopen error timed out>');
});

// --- Gegen einen echten Server ---------------------------------------------------------------------------------------

let PORT;
let BASE;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let server;
let dataDir;
const logs = [];
const KIOSK = 'pi-geraet01';
const KEY = 'kiosk-key-geraete-0123456789';

before(async () => {
  PORT = await freePort();
  BASE = `http://127.0.0.1:${PORT}`;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dnd-devices-'));
  server = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, SETUP_CODE: 'GERAETE-1', DEMO_CAMPAIGN: '0', TRUST_PROXY: '', ALLOWED_HOSTS: '', PUBLIC_URL: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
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

async function req(method, url, { body, cookie, headers = {} } = {}) {
  const res = await fetch(BASE + url, { method, redirect: 'manual', headers: { origin: BASE, ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers }, body: body !== undefined ? JSON.stringify(body) : undefined });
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

// Minimaler Socket.IO-Client (WebSocket, Protokoll v4) – merkt sich empfangene Ereignisse
const sockets = [];
function sio({ cookie } = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/socket.io/?EIO=4&transport=websocket`, { headers: { origin: BASE, ...(cookie ? { cookie } : {}) } });
    let ackId = 1;
    const acks = new Map();
    const s = {
      events: [],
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
      if (m.startsWith('42')) s.events.push(JSON.parse(m.slice(2))[0]);
    });
    ws.on('error', reject);
  });
}
const heartbeat = (extra = {}) => req('POST', '/api/kiosks/heartbeat', { body: { id: KIOSK, hostname: 'tisch', platform: { board: 'raspberrypi,model-zero-2-w', os: 'buildroot', updates: 'zero2w' }, ...extra }, headers: { 'x-kiosk-key': KEY } });

test('Server, offen: Darstellung am Kiosk speichern, prüfen, an die Anzeige geben; Expertenwerte; zurück auf Automatisch', async () => {
  assert.equal((await heartbeat()).status, 200);
  let list = (await req('GET', '/api/kiosks')).json;
  assert.equal(list[0].render, null);
  assert.equal(list[0].performance, 'low', 'Hardware-Profil des Pi Zero in der Liste');
  const put = await req('PUT', `/api/kiosks/${KIOSK}`, { body: { render: { perf: 'high', maxFps: 30, scale: 0.75, anim: 'quatsch', x: 1 } } });
  assert.equal(put.status, 200);
  assert.deepEqual(put.json.render, { perf: 'high', maxFps: 30, scale: 0.75 });
  const info = (await req('GET', `/api/kiosks/${KIOSK}/display`)).json;
  assert.deepEqual(info.render, { perf: 'high', maxFps: 30, scale: 0.75 });
  assert.equal(info.performance, 'low', 'das Hardware-Profil bleibt daneben (für ältere Seiten)');
  // Ein Heartbeat des Agenten ändert die Darstellung nicht (das Gerät kennt sie nicht)
  await heartbeat({ config: { serverUrl: BASE }, rev: 0 });
  assert.deepEqual((await req('GET', `/api/kiosks/${KIOSK}/display`)).json.render, { perf: 'high', maxFps: 30, scale: 0.75 });
  // Unsinn wird verworfen, null = Automatisch
  assert.equal((await req('PUT', `/api/kiosks/${KIOSK}`, { body: { render: 'flüssig' } })).json.render, null);
  assert.equal((await req('PUT', `/api/kiosks/${KIOSK}`, { body: { render: { perf: 'low' } } })).json.render.perf, 'low');
  assert.equal((await req('PUT', `/api/kiosks/${KIOSK}`, { body: { render: null } })).json.render, null);
  list = (await req('GET', '/api/kiosks')).json;
  assert.equal(list[0].render, null);
  // Personen und der offene Betrieb haben kein Gerät auf dem Server
  assert.deepEqual((await req('GET', '/api/devices/me')).json, { id: null });
});

test('Server, offen: Monitordaten des Kiosks über dasselbe Formular (mit HDMI-Modus) – Teiländerung behält das Netz', async () => {
  await req('PUT', `/api/kiosks/${KIOSK}`, { body: { desired: { serverUrl: 'http://tisch.lan:4300', wifi: [{ ssid: 'Heim', psk: 'geheimgeheim' }] } } });
  const put = await req('PUT', `/api/kiosks/${KIOSK}`, { body: { desired: { monitor: { resW: 1920, resH: 1080, aspectW: 16, aspectH: 9, sizeMode: 'diagonal', diagonalIn: 32, widthMm: 700, heightMm: 400, fineTune: 0.9769, rotation: 0, output: '1920x1080@60' } } } });
  assert.equal(put.status, 200);
  assert.equal(put.json.desired.serverUrl, 'http://tisch.lan:4300');
  assert.equal(put.json.desired.wifi[0].hasPsk, true);
  assert.equal(put.json.desired.monitor.output, '1920x1080@60');
  assert.equal((await req('GET', `/api/kiosks/${KIOSK}/display`)).json.calibration.diagonalIn, 32);
});

let admin;
let dm;
let device;
let deviceId;
let campaignId;

test('Server, mit Konten: freigegebene Anzeige liest ihre Einrichtung, Admin richtet ein, Spielleitung nicht', async () => {
  const setup = await req('POST', '/api/auth/setup', { body: { code: 'GERAETE-1', name: 'Admin', password: 'geheim123' } });
  assert.equal(setup.status, 200, setup.text);
  admin = setup.cookie;
  assert.equal((await req('POST', '/api/users', { cookie: admin, body: { name: 'Mia', password: 'geheim456', role: 'dm' } })).status, 201);
  dm = (await req('POST', '/api/auth/login', { body: { name: 'Mia', password: 'geheim456' } })).cookie;
  campaignId = (await req('POST', '/api/campaigns', { cookie: admin, body: { name: 'Nebelmoor' } })).json.id;
  const start = (await req('POST', '/api/auth/pair/start', { body: {} })).json;
  assert.equal((await req('POST', '/api/auth/pair/approve', { cookie: admin, body: { code: start.code, name: 'Wohnzimmer-TV' } })).status, 200);
  device = (await req('POST', '/api/auth/pair/poll', { body: { pairId: start.pairId } })).cookie;
  assert.ok(device);
  const me = await req('GET', '/api/devices/me', { cookie: device });
  assert.equal(me.status, 200, 'die Anzeige darf ihre eigene Einrichtung lesen');
  assert.equal(me.json.name, 'Wohnzimmer-TV');
  assert.equal(me.json.render, null);
  assert.equal(me.json.calibration, null);
  deviceId = me.json.id;
  // Personen haben kein Gerät; ohne Anmeldung gibt es nichts
  assert.deepEqual((await req('GET', '/api/devices/me', { cookie: dm })).json, { id: null });
  assert.equal((await req('GET', '/api/devices/me')).status, 401);
  // Einrichten: nur Admins (Wächter und Route), die Anzeige selbst schon gar nicht
  assert.equal((await req('PUT', `/api/devices/${deviceId}/setup`, { cookie: dm, body: { render: { perf: 'low' } }, headers: { 'x-lang': 'en' } })).json.error, 'Admins only.');
  assert.equal((await req('PUT', `/api/devices/${deviceId}/setup/`, { cookie: dm, body: { render: { perf: 'low' } } })).status, 403, 'auch mit Schrägstrich');
  assert.equal((await req('PUT', `/api/devices/${deviceId}/setup`, { cookie: device, body: { render: { perf: 'low' } } })).status, 401);
  assert.equal((await req('PUT', `/api/kiosks/${KIOSK}`, { cookie: dm, body: { render: { perf: 'low' } } })).status, 403, 'Kiosk-Darstellung ebenso');
  assert.equal((await req('PUT', '/api/devices/gibtsnicht/setup', { cookie: admin, body: { render: { perf: 'low' } } })).status, 404);
  // Admin: Darstellung und Monitordaten (geprüft wie die Spieltisch-Maße)
  const bad = await req('PUT', `/api/devices/${deviceId}/setup`, { cookie: admin, body: { monitor: { resW: 5 } }, headers: { 'x-lang': 'en' } });
  assert.equal(bad.status, 400);
  assert.equal(bad.json.field, 'resW');
  assert.doesNotMatch(bad.json.error, /Auflösung/, 'Meldung in der Sprache der Ansicht');
  const ok = await req('PUT', `/api/devices/${deviceId}/setup`, { cookie: admin, body: { render: { perf: 'low', anim: 'lean' }, monitor: { diagonalIn: 43, sizeMode: 'diagonal' } } });
  assert.equal(ok.status, 200, ok.text);
  const after = (await req('GET', '/api/devices/me', { cookie: device })).json;
  assert.deepEqual(after.render, { perf: 'low', anim: 'lean' });
  assert.equal(after.calibration.diagonalIn, 43);
  assert.equal(after.calibration.resW, 3840, 'fehlende Werte aus den Spieltisch-Maßen');
  const listed = (await req('GET', '/api/devices', { cookie: dm })).json.find((d) => d.id === deviceId);
  assert.deepEqual(listed.render, { perf: 'low', anim: 'lean' });
  assert.equal(listed.monitor.diagonalIn, 43);
  // Nur die Monitordaten entfernen: Darstellung bleibt
  await req('PUT', `/api/devices/${deviceId}/setup`, { cookie: admin, body: { monitor: null } });
  const again = (await req('GET', '/api/devices/me', { cookie: device })).json;
  assert.equal(again.calibration, null);
  assert.deepEqual(again.render, { perf: 'low', anim: 'lean' });
});

test('Server, mit Konten: Liste zeigt, ob eine Anzeige verbunden ist und was sie zeigt; Neu laden und Änderungen erreichen sie', async () => {
  let listed = (await req('GET', '/api/devices', { cookie: admin })).json.find((d) => d.id === deviceId);
  assert.equal(listed.online, false);
  assert.deepEqual(listed.shows, []);
  const staff = await sio({ cookie: admin });
  const tv = await sio({ cookie: device });
  const joined = await tv.call('join', { campaignId, role: 'table' });
  assert.ok(joined.state, JSON.stringify(joined));
  await sleep(500);
  listed = (await req('GET', '/api/devices', { cookie: dm })).json.find((d) => d.id === deviceId);
  assert.equal(listed.online, true);
  assert.deepEqual(listed.shows, [{ page: 'table', campaign: 'Nebelmoor', follow: null }]);
  assert.ok(staff.events.includes('kiosks'), 'offene Geräteliste wird benachrichtigt');
  // Neu laden: alle Spielleitungen; die Anzeige selbst nicht
  const r = await req('POST', `/api/devices/${deviceId}/reload`, { cookie: dm });
  assert.equal(r.status, 200);
  assert.equal(r.json.reached, 1);
  await sleep(200);
  assert.equal(tv.events.filter((e) => e === 'device-reload').length, 1);
  assert.equal((await req('POST', `/api/devices/${deviceId}/reload`, { cookie: device })).status, 401);
  assert.equal((await req('POST', '/api/devices/gibtsnicht/reload', { cookie: dm })).status, 404);
  // Geänderte Darstellung: die Anzeige lädt neu
  await req('PUT', `/api/devices/${deviceId}/setup`, { cookie: admin, body: { render: { perf: 'high' } } });
  await sleep(200);
  assert.equal(tv.events.filter((e) => e === 'device-reload').length, 2);
  tv.close();
  await sleep(600);
  listed = (await req('GET', '/api/devices', { cookie: admin })).json.find((d) => d.id === deviceId);
  assert.equal(listed.online, false);
  staff.close();
});

test('Server, mit Konten: Kiosk mit Freigabe – /api/devices nennt die Kiosk-ID, Freigabe entziehen lässt den Kiosk stehen', async () => {
  // Hat sich in der offenen Zeit gemeldet: der Admin gibt ihn frei
  assert.equal((await req('POST', `/api/kiosks-pending/${KIOSK}`, { cookie: admin })).status, 200);
  const devs = (await req('GET', '/api/devices', { cookie: admin })).json;
  const kd = devs.find((d) => d.kioskId === KIOSK);
  assert.ok(kd);
  const kiosksList = (await req('GET', '/api/kiosks', { cookie: admin })).json;
  const merged = mergeDevices(kiosksList, devs);
  assert.equal(merged.filter((e) => e.kiosk?.id === KIOSK || e.device?.kioskId === KIOSK).length, 1, 'nur einmal in der Liste');
  assert.equal(merged.length, 2);
  assert.equal((await req('DELETE', `/api/devices/${kd.id}`, { cookie: admin })).status, 204);
  const k = (await req('GET', '/api/kiosks', { cookie: admin })).json.find((x) => x.id === KIOSK);
  assert.equal(k.paired, false, 'Kiosk bleibt, braucht aber wieder den QR-Code');
});
