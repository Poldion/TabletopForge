// Signierte Kiosk-Updates: Server liest manifest.sig, zeigt „signiert/nicht signiert“, prüft mit KIOSK_UPDATE_PUBKEY
// schon beim Hochladen und bietet Geräten mit Update-Schlüssel nur dazu passende Pakete an.
import test, { after, before } from 'node:test';
import { freePort } from './free-port.js';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'forge-kup-'));
delete process.env.KIOSK_UPDATE_PUBKEY;
const kup = await import('../server/kiosk-updates.js');
const kiosks = await import('../server/kiosks.js');

// --- Hilfen: tar und Pakete wie aus kiosk/buildroot/board/*/post-image.sh -------------------------------------

function tarEntry(name, data) {
  const h = Buffer.alloc(512);
  h.write(name, 0, 100, 'utf8');
  h.write('0000644\0', 100);
  h.write('0000000\0', 108);
  h.write('0000000\0', 116);
  h.write(`${data.length.toString(8).padStart(11, '0')}\0`, 124);
  h.write('00000000000\0', 136);
  h.write('        ', 148);
  h.write('0', 156);
  h.write('ustar\0', 257);
  h.write('00', 263);
  let sum = 0;
  for (const b of h) sum += b;
  h.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
  return Buffer.concat([h, data, Buffer.alloc((512 - (data.length % 512)) % 512)]);
}
const tar = (items) => Buffer.concat([...items.map(([n, d]) => tarEntry(n, d)), Buffer.alloc(1024)]);
const sha256 = (d) => crypto.createHash('sha256').update(d).digest('hex');
const rawKey = (pub) => pub.export({ format: 'der', type: 'spki' }).subarray(12);
const keyPair = () => crypto.generateKeyPairSync('ed25519');

function sigFile({ publicKey, privateKey }, data, keyId = kup.keyIdOf(rawKey(publicKey))) {
  return Buffer.from(`${JSON.stringify({ format: 1, alg: 'ed25519', key: keyId, sig: crypto.sign(null, data, privateKey).toString('base64') })}\n`);
}

/** .kup bauen; sign: Schlüsselpaar, signData: andere Bytes signieren (Fälschung), sigLast: Signatur ans Ende. */
function makeKup({ version = '1.0.0', board = 'zero2w', sign = null, signData = null, sig = null, sigLast = false } = {}) {
  const boot = Buffer.from(`boot-${version}`);
  const rootfs = crypto.randomBytes(3000);
  const entry = (file, d) => ({ file, size: d.length, sha256: sha256(d) });
  const manifest = Buffer.from(`${JSON.stringify({ format: 1, board, version, created: '2026-12-08T00:00:00Z', boot: entry('boot.tar', boot), rootfs: entry('rootfs.squashfs', rootfs) }, null, 2)}\n`);
  const sigEntry = sig ?? (sign ? sigFile(sign, signData ?? manifest) : null);
  const items = [['manifest.json', manifest]];
  if (sigEntry && !sigLast) items.push(['manifest.sig', sigEntry]);
  items.push(['boot.tar', boot], ['rootfs.squashfs', rootfs]);
  if (sigEntry && sigLast) items.push(['manifest.sig', sigEntry]);
  return tar(items);
}

let n = 0;
/** Paket wie beim Hochladen (multer legt es im Ordner der Pakete ab) und an add() geben. */
function upload(buf) {
  fs.mkdirSync(kup.DIR, { recursive: true });
  const file = path.join(kup.DIR, `.upload-test${n++}`);
  fs.writeFileSync(file, buf);
  return kup.add(file);
}
const withKey = (value, fn) => {
  const old = process.env.KIOSK_UPDATE_PUBKEY;
  if (value === undefined) delete process.env.KIOSK_UPDATE_PUBKEY;
  else process.env.KIOSK_UPDATE_PUBKEY = value;
  try {
    return fn();
  } finally {
    if (old === undefined) delete process.env.KIOSK_UPDATE_PUBKEY;
    else process.env.KIOSK_UPDATE_PUBKEY = old;
  }
};
const clearPackages = () => fs.rmSync(kup.DIR, { recursive: true, force: true });

const main = keyPair();
const other = keyPair();
const mainPem = main.publicKey.export({ format: 'pem', type: 'spki' });
const mainId = kup.keyIdOf(rawKey(main.publicKey));

after(async () => {
  await new Promise((r) => setTimeout(r, 400)); // verzögertes Speichern der Kiosk-Liste abwarten
  fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
});

// --- Schlüssel lesen --------------------------------------------------------------------------------------

test('Kennung des Schlüssels wie auf dem Kiosk (RFC 8032, TEST 1)', () => {
  const pk = 'd75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a';
  assert.equal(kup.keyIdOf(Buffer.from(pk, 'hex')), '21fe31dfa154a261'); // gleicher Wert wie ota.key_id() in Python
  const { key, id } = kup.parsePublicKey(pk);
  assert.equal(id, '21fe31dfa154a261');
  const sig = Buffer.from('e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b', 'hex');
  assert.equal(crypto.verify(null, Buffer.alloc(0), key, sig), true);
});

test('KIOSK_UPDATE_PUBKEY: PEM, PEM mit \\n, Dateipfad, Base64 (roh oder Zeile aus der PEM-Datei), Hex', () => {
  const file = path.join(process.env.DATA_DIR, 'update.pub');
  fs.writeFileSync(file, mainPem);
  const line = mainPem.split('\n')[1];
  const raw = rawKey(main.publicKey);
  for (const value of [mainPem, mainPem.replace(/\n/g, '\\n'), file, line, raw.toString('base64'), raw.toString('hex'), `  ${line}  `]) {
    assert.equal(kup.parsePublicKey(value).id, mainId, value);
  }
  const rsa = crypto.generateKeyPairSync('rsa', { modulusLength: 1024 }).publicKey.export({ format: 'pem', type: 'spki' });
  for (const bad of ['', 'kein schlüssel', 'AAAA', rsa, mainPem.replace('PUBLIC KEY', 'PRIVATE KEY'), '/gibt/es/nicht.pub']) {
    assert.throws(() => kup.parsePublicKey(bad), bad);
  }
});

// --- Ohne Schlüssel am Server: alles wie bisher, nur mit Anzeige ------------------------------------------

test('ohne KIOSK_UPDATE_PUBKEY: signierte und unsignierte Pakete werden angenommen und gekennzeichnet', () => {
  clearPackages();
  withKey(undefined, () => {
    const a = upload(makeKup({ version: '1.0.0' }));
    assert.equal(a.version, '1.0.0');
    assert.deepEqual([a.signed, a.keyId, a.verified], [false, null, null]);
    const b = upload(makeKup({ version: '1.1.0', sign: main }));
    assert.deepEqual([b.signed, b.keyId, b.verified], [true, mainId, null]);
    // Signatur am Ende (falsche Reihenfolge) zählt nicht – die Geräte würden sie auch nicht finden
    const c = upload(makeKup({ version: '1.2.0', sign: main, sigLast: true }));
    assert.equal(c.signed, false);
    // Kaputte Signaturdatei: „nicht signiert“, kein Absturz
    const d = upload(makeKup({ version: '1.3.0', sig: Buffer.from('kaputt') }));
    assert.equal(d.signed, false);
    assert.deepEqual(kup.list().map((u) => u.version), ['1.3.0', '1.2.0', '1.1.0']); // nur die drei neuesten bleiben
  });
});

// --- Mit Schlüssel am Server: nur gültig signierte Pakete --------------------------------------------------

test('mit KIOSK_UPDATE_PUBKEY: nur gültig signierte Pakete, Fehler sagen warum', () => {
  clearPackages();
  withKey(undefined, () => upload(makeKup({ version: '0.9.0' }))); // schon vorher hochgeladen, unsigniert
  withKey(mainPem, () => {
    assert.match(upload(makeKup({ version: '1.0.0' })).error, /nicht signiert/);
    assert.match(upload(makeKup({ version: '1.0.1', sign: other })).error, /anderen Schlüssel/);
    // Signatur über andere Bytes, aber mit der Kennung des richtigen Schlüssels
    const forged = sigFile(other, Buffer.from('x'), mainId);
    assert.match(upload(makeKup({ version: '1.0.2', sig: forged })).error, /ungültig/);
    assert.match(upload(makeKup({ version: '1.0.3', sign: main, signData: Buffer.from('{"format":1}') })).error, /ungültig/);
    assert.match(upload(makeKup({ version: '1.0.4', sign: main, sigLast: true })).error, /nicht signiert/);
    const okPkg = upload(makeKup({ version: '1.1.0', sign: main }));
    assert.deepEqual([okPkg.version, okPkg.signed, okPkg.keyId, okPkg.verified], ['1.1.0', true, mainId, true]);
    // Abgelehnte Pakete bleiben nicht liegen; das alte unsignierte ist als nicht bestätigt markiert
    assert.deepEqual(kup.list().map((u) => [u.version, u.verified]), [['1.1.0', true], ['0.9.0', false]]);
    assert.deepEqual(fs.readdirSync(kup.DIR).filter((f) => f.startsWith('.upload')), []);
  });
});

test('ungültiger KIOSK_UPDATE_PUBKEY: Server nimmt nichts an (lieber kein Paket als ein ungeprüftes)', () => {
  clearPackages();
  const errors = [];
  const orig = console.error;
  console.error = (...a) => errors.push(a.join(' '));
  try {
    withKey('kein-schluessel', () => {
      assert.ok(kup.serverKey().error);
      assert.match(upload(makeKup({ version: '2.0.0', sign: main })).error, /KIOSK_UPDATE_PUBKEY/);
    });
  } finally {
    console.error = orig;
  }
  assert.ok(errors.some((e) => e.includes('KIOSK_UPDATE_PUBKEY')), 'Fehler im Protokoll');
});

// --- Passt die Signatur zum Gerät? ------------------------------------------------------------------------

test('Geräte mit Update-Schlüssel: nur Pakete mit passender Signatur', () => {
  kiosks.heartbeat('pi-sig00001', { slot: 'a', platform: { board: 'raspberrypi,model-zero-2-w', os: 'buildroot', updates: 'zero2w', updateKey: mainId } });
  kiosks.heartbeat('pi-sig00002', { slot: 'a', platform: { board: 'raspberrypi,model-zero-2-w', os: 'buildroot', updates: 'zero2w', updateKey: null } });
  kiosks.heartbeat('pi-sig00003', { slot: 'a', platform: { board: 'raspberrypi,model-zero-2-w', os: 'buildroot', updates: 'zero2w', updateKey: '../etc' } });
  const signedDev = kiosks.get('pi-sig00001');
  const plain = kiosks.get('pi-sig00002');
  assert.equal(signedDev.info.platform.updateKey, mainId);
  assert.equal('updateKey' in plain.info.platform, false); // ältere Form bleibt unverändert
  assert.equal('updateKey' in kiosks.get('pi-sig00003').info.platform, false); // ungültige Kennung verworfen

  const unsigned = { board: 'zero2w', signed: false, keyId: null, verified: null };
  const good = { board: 'zero2w', signed: true, keyId: mainId, verified: null };
  const foreign = { board: 'zero2w', signed: true, keyId: '0123456789abcdef', verified: null };
  assert.match(kiosks.updateSignatureProblem(signedDev, unsigned), /nur signierte/);
  assert.match(kiosks.updateSignatureProblem(signedDev, foreign), /anderen Schlüssel/);
  assert.equal(kiosks.updateSignatureProblem(signedDev, good), null);
  // Gerät ohne Schlüssel (ältere Images): wie bisher alles
  assert.equal(kiosks.updateSignatureProblem(plain, unsigned), null);
  assert.equal(kiosks.updateSignatureProblem(plain, foreign), null);
  // Server mit Schlüssel hat das Paket nicht bestätigt: für kein Gerät
  assert.match(kiosks.updateSignatureProblem(plain, { ...unsigned, verified: false }), /nicht signiert/);
  assert.match(kiosks.updateSignatureProblem(plain, { ...good, verified: false }), /ungültig/);
});

// --- Über HTTP: Hochladen, Liste, Update-Befehl -----------------------------------------------------------

let PORT;
let BASE;
let server;
let httpDir;
const logs = [];

before(async () => {
  PORT = await freePort();
  BASE = `http://127.0.0.1:${PORT}`;
  httpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'forge-kup-http-'));
  server = spawn(process.execPath, ['server/index.js'], {
    env: { ...process.env, PORT: String(PORT), DATA_DIR: httpDir, SETUP_CODE: 'KUP-TEST', DEMO_CAMPAIGN: '0', KIOSK_UPDATE_PUBKEY: mainPem.split('\n')[1] },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', (d) => logs.push(String(d)));
  server.stderr.on('data', (d) => logs.push(String(d)));
  for (let i = 0; i < 80; i++) {
    try {
      await fetch(`${BASE}/api/version`);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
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
  fs.rmSync(httpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

const post = (url, body, headers = {}) => fetch(BASE + url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
async function uploadHttp(buf, lang = 'de') {
  const form = new FormData();
  form.append('file', new Blob([buf]), 'paket.kup');
  const res = await fetch(`${BASE}/api/kiosk-updates`, { method: 'POST', body: form, headers: { 'x-lang': lang } });
  return { status: res.status, body: await res.json() };
}

test('HTTP: Hochladen mit KIOSK_UPDATE_PUBKEY, Liste zeigt die Signatur, Update nur auf passende Geräte', async () => {
  const unsigned = await uploadHttp(makeKup({ version: '3.0.0' }));
  assert.equal(unsigned.status, 400);
  assert.match(unsigned.body.error, /nicht signiert/);
  const english = await uploadHttp(makeKup({ version: '3.0.0' }), 'en');
  assert.match(english.body.error, /not signed/); // Fehlermeldung in der Sprache des Browsers
  const ok = await uploadHttp(makeKup({ version: '3.1.0', sign: main }));
  assert.equal(ok.status, 201);
  const list = await (await fetch(`${BASE}/api/kiosk-updates`)).json();
  assert.deepEqual(list.map((u) => [u.version, u.signed, u.keyId, u.verified]), [['3.1.0', true, mainId, true]]);

  // Zwei Geräte (offener Betrieb): eines mit passendem Update-Schlüssel, eines mit fremdem
  const hb = (id, updateKey) => post('/api/kiosks/heartbeat', { id, slot: 'a', system: '3.0.0', platform: { board: 'raspberrypi,model-zero-2-w', os: 'buildroot', updates: 'zero2w', updateKey } }, { 'x-kiosk-key': `k-${id}-0123456789abcdef0123` });
  assert.equal((await hb('pi-kup00001', mainId)).status, 200);
  assert.equal((await hb('pi-kup00002', '0123456789abcdef')).status, 200);
  const mine = await post('/api/kiosks/pi-kup00001/command', { cmd: 'update', version: '3.1.0' });
  assert.equal(mine.status, 200);
  const foreign = await post('/api/kiosks/pi-kup00002/command', { cmd: 'update', version: '3.1.0' });
  assert.equal(foreign.status, 400);
  assert.match((await foreign.json()).error, /anderen Schlüssel/);
});

// --- Älteres Paket als Rückweg, Pakete, die auch das Gerät ablehnen würde -----------------------------------

test('älteres Paket hochladen, während drei neuere da sind: es bleibt, das älteste andere wird aufgeräumt', () => {
  clearPackages();
  withKey(undefined, () => {
    for (const v of ['5.0.0', '5.0.1', '5.0.2']) assert.equal(upload(makeKup({ version: v })).version, v);
    const old = upload(makeKup({ version: '4.0.0' }));
    assert.equal(old.version, '4.0.0', 'Rückgabe ist der Eintrag des hochgeladenen Pakets');
    assert.deepEqual(kup.list().map((u) => u.version), ['5.0.2', '5.0.1', '4.0.0']);
    // Dasselbe noch einmal (gleiche Version ersetzt sich selbst)
    assert.equal(upload(makeKup({ version: '4.0.0' })).version, '4.0.0');
    assert.deepEqual(kup.list().map((u) => u.version), ['5.0.2', '5.0.1', '4.0.0']);
  });
});

/** tar-Eintrag mit ustar-Präfix (Name = präfix/name) – so sieht Pythons tarfile auf dem Kiosk ihn auch. */
function tarEntryWithPrefix(prefix, name, data) {
  const e = tarEntry(name, data);
  e.write(prefix, 345, 155, 'utf8');
  e.write('        ', 148);
  let sum = 0;
  for (let i = 0; i < 512; i++) sum += e[i];
  e.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
  return e;
}

test('Pakete, die das Gerät ablehnt, lehnt auch der Server ab (doppelte Einträge, Präfix, fehlende Teile)', () => {
  clearPackages();
  withKey(mainPem, () => {
    const good = makeKup({ version: '6.0.0', sign: main });
    assert.equal(upload(good).verified, true);
    // (a) nach der geprüften Signatur ein zweites, anderes manifest.json
    const evil = Buffer.from(JSON.stringify({ format: 1, board: 'zero2w', version: '6.0.1', boot: { sha256: 'a'.repeat(64) }, rootfs: { sha256: 'b'.repeat(64) } }));
    const dup = Buffer.concat([good.subarray(0, good.length - 1024), tarEntry('manifest.json', evil), Buffer.alloc(1024)]);
    assert.match(upload(dup).error, /Kein gültiges Kiosk-Update-Paket/);
    // (b) manifest.json mit ustar-Präfix „x“ (heißt dann x/manifest.json)
    const manifest = good.subarray(512, 512 + parseInt(good.toString('ascii', 124, 135), 8));
    const rest = good.subarray(512 + Math.ceil(manifest.length / 512) * 512);
    const prefixed = Buffer.concat([tarEntryWithPrefix('x', 'manifest.json', manifest), rest]);
    assert.match(upload(prefixed).error, /Kein gültiges Kiosk-Update-Paket/);
    // (c) ohne rootfs.squashfs
    const m2 = Buffer.from(JSON.stringify({ format: 1, board: 'zero2w', version: '6.0.2', boot: { sha256: 'a'.repeat(64) }, rootfs: { sha256: 'b'.repeat(64) } }));
    assert.match(upload(tar([['manifest.json', m2], ['boot.tar', Buffer.alloc(10)]])).error, /Kein gültiges/);
    // (d) Teil kleiner als im Manifest angegeben (abgeschnitten)
    const m3 = Buffer.from(JSON.stringify({ format: 1, board: 'zero2w', version: '6.0.3', boot: { size: 99, sha256: 'a'.repeat(64) }, rootfs: { sha256: 'b'.repeat(64) } }));
    assert.match(upload(tar([['manifest.json', m3], ['boot.tar', Buffer.alloc(10)], ['rootfs.squashfs', Buffer.alloc(10)]])).error, /Kein gültiges/);
    // „./“ vor den Namen (wie tar -C dir .) ist in Ordnung
    assert.equal(kup.list().length, 1);
  });
  withKey(undefined, () => {
    const m = Buffer.from(JSON.stringify({ format: 1, board: 'zero2w', version: '6.1.0', boot: { sha256: 'a'.repeat(64) }, rootfs: { sha256: 'b'.repeat(64) } }));
    assert.equal(upload(tar([['./manifest.json', m], ['./boot.tar', Buffer.alloc(10)], ['./rootfs.squashfs', Buffer.alloc(10)]])).version, '6.1.0');
  });
});

test('HTTP: älteres Paket hochladen bringt den Server nicht zum Absturz', async () => {
  for (const v of ['7.0.0', '7.0.1', '7.0.2']) assert.equal((await uploadHttp(makeKup({ version: v, sign: main }))).status, 201);
  const old = await uploadHttp(makeKup({ version: '6.9.0', sign: main }));
  assert.equal(old.status, 201);
  assert.equal(old.body.version, '6.9.0');
  const list = await (await fetch(`${BASE}/api/kiosk-updates`)).json();
  assert.ok(list.some((u) => u.version === '6.9.0'));
  assert.equal(server.exitCode, null, 'Server läuft weiter');
  assert.doesNotMatch(logs.join(''), /TypeError/);
});
