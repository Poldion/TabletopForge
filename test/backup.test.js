// Sicherung (server/backup.js): ZIP schreiben und lesen (auch ZIP64), Rundreise Export → Import mit denselben Inhalten
// und Dateien, alte JSON-Sicherung, „Als Vorlage duplizieren“, böse ZIPs (Pfade, Links, Bomben, Prüfsummen …),
// Rechte (nur Spielleitungen, nie Anzeigegeräte) und der Speicherverbrauch bei einer großen Kampagne.
import { test, before, after } from 'node:test';
import { freePort } from './free-port.js';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

// Modul-Tests im eigenen Datenordner (store.js legt ihn beim Laden an)
const unitDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-backup-unit-'));
process.env.DATA_DIR = unitDir;
const B = await import('../server/backup.js');
const store = await import('../server/store.js');

const ROOTS = new Set(['name', 'description', 'adventures', 'sessions', 'assets', 'maps', 'lore', 'creatures', 'encounters', 'party', 'notepad', 'notepadSketch', 'initiative', 'display', 'units', 'basalt']);
const LIMITS = B.importLimits(200, {});
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-backup-work-'));
let seq = 0;
const tmpFile = (buf, ext = '.zip') => {
  const f = path.join(work, `t${++seq}${ext}`);
  fs.writeFileSync(f, buf);
  return f;
};
const campaignsNow = () => fs.readdirSync(path.join(unitDir, 'campaigns')).sort();
const stagesLeft = () => (fs.existsSync(path.join(unitDir, 'tmp')) ? fs.readdirSync(path.join(unitDir, 'tmp')).filter((f) => f.startsWith('stage-')) : []);

after(() => {
  fs.rmSync(unitDir, { recursive: true, force: true });
  fs.rmSync(work, { recursive: true, force: true });
});

// Echter Server (Beispielkampagne) für die Tests über HTTP – Haken vor allen Tests anmelden
let PORT;
let BASE;
const CODE = 'BACKUP-TEST';
let server;
let dataDir;
const logs = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

before(async () => {
  PORT = await freePort();
  BASE = `http://127.0.0.1:${PORT}`;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-backup-srv-'));
  server = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, SETUP_CODE: CODE, DEMO_CAMPAIGN: 'de', TRUST_PROXY: '', ALLOWED_HOSTS: '', PUBLIC_URL: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', (d) => logs.push(String(d)));
  server.stderr.on('data', (d) => logs.push(String(d)));
  for (let i = 0; i < 100; i++) {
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

// --- Unabhängiger kleiner ZIP-Bauer für Testarchive (auch absichtlich kaputte) ------------------------------------------
/**
 * items: { name, data, deflate?, method?, flags?, crc?, usize?, csize?, ext?, madeBy?, offset?, centralOnly? }
 */
function rawZip(items) {
  const locals = [];
  const centrals = [];
  let off = 0;
  for (const it of items) {
    const name = Buffer.from(it.name, 'utf8');
    const raw = Buffer.isBuffer(it.data) ? it.data : Buffer.from(it.data ?? '');
    const method = it.method ?? (it.deflate ? 8 : 0);
    const body = it.body ?? (method === 8 ? zlib.deflateRawSync(raw) : raw);
    const crc = it.crc ?? B.crc32js(raw);
    const usize = it.usize ?? raw.length;
    const csize = it.csize ?? body.length;
    const flags = (it.flags ?? 0) | 0x800;
    const offset = it.offset ?? off;
    if (!it.centralOnly) {
      const lh = Buffer.alloc(30);
      lh.writeUInt32LE(0x04034b50, 0);
      lh.writeUInt16LE(20, 4);
      lh.writeUInt16LE(flags, 6);
      lh.writeUInt16LE(method, 8);
      lh.writeUInt32LE(crc, 14);
      lh.writeUInt32LE(csize, 18);
      lh.writeUInt32LE(usize, 22);
      lh.writeUInt16LE(name.length, 26);
      locals.push(lh, name, body);
      off += 30 + name.length + body.length;
    }
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(it.madeBy ?? (3 << 8) | 20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(flags, 8);
    ch.writeUInt16LE(method, 10);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(csize, 20);
    ch.writeUInt32LE(usize, 24);
    ch.writeUInt16LE(name.length, 28);
    ch.writeUInt32LE(it.ext ?? (0o100644 << 16) >>> 0, 38);
    ch.writeUInt32LE(offset, 42);
    centrals.push(ch, name);
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(items.length, 8);
  eocd.writeUInt16LE(items.length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, eocd]);
}

const minimalState = (extra = {}) => JSON.stringify({ name: 'Testkampagne', adventures: {}, sessions: {}, assets: { abc123def456: { id: 'abc123def456', name: 'Karte', file: 'abc123def456.png', kind: 'image' } }, maps: {}, lore: {}, ...extra });
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c636001000000050001a5f645400000000049454e44ae426082', 'hex');

/** In eine Datei schreiben, die writeZip wie eine HTTP-Antwort behandelt. */
async function zipToFile(plan) {
  const f = path.join(work, `z${++seq}.zip`);
  const out = fs.createWriteStream(f);
  await B.writeZip(out, plan);
  await new Promise((r) => out.end(r));
  return f;
}

const python = (() => {
  const r = spawnSync('python3', ['-c', 'import zipfile'], { encoding: 'utf8' });
  return r.status === 0;
})();
/** Unabhängige Prüfung mit Pythons zipfile (falls vorhanden): Liste der Namen und Größen, Prüfsummen ok. */
function pythonCheck(file) {
  const r = spawnSync('python3', ['-I', '-c', 'import zipfile,sys,json\nz=zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\nprint(json.dumps({i.filename: i.file_size for i in z.infolist()}))', file], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

// --- Bausteine -----------------------------------------------------------------------------------------------------------

test('CRC-32 stimmt (Tabelle und zlib)', () => {
  const buf = Buffer.from('123456789');
  assert.equal(B.crc32js(buf), 0xcbf43926);
  assert.equal(B.crc32(buf), 0xcbf43926);
  // in Stücken fortgesetzt
  assert.equal(B.crc32js(buf.subarray(4), B.crc32js(buf.subarray(0, 4))), 0xcbf43926);
  const big = Buffer.alloc(100000, 7);
  assert.equal(B.crc32(big), B.crc32js(big));
});

test('Pfade im Archiv: nur relative, ohne „..“, Laufwerk oder Rückstrich', () => {
  for (const ok of ['campaign.json', 'uploads/abc.png', 'scenes/abcdef.json', 'uploads/']) assert.equal(B.safeEntryName(ok), true, ok);
  for (const bad of ['../x', 'uploads/../../x', '/etc/passwd', 'C:/x', 'c:x', 'uploads\\..\\x', 'uploads/./x', 'a//b', '', 'a\0b', 'uploads/..']) assert.equal(B.safeEntryName(bad), false, bad);
  assert.equal(B.knownUpload('abc123def456.png'), true);
  assert.equal(B.knownUpload('abc123def456.PDF'), true);
  for (const bad of ['x.exe', 'x.html', 'x.js', '.hidden.png', 'a..png', 'with space.png', 'noext']) assert.equal(B.knownUpload(bad), false, bad);
});

test('Kampagnenzustand grob prüfen: unbekannte Bereiche weg, Sammlungen als Objekte, kein __proto__', () => {
  const raw = B.parseJson('{"name":"  X  ","evil":1,"maps":[1,2],"assets":{"a":{"id":"a"},"b":"kaputt"},"party":{"members":[{"id":"m"},5]},"__proto__":{"polluted":true},"lore":{"l":{"constructor":{"prototype":{"x":1}}}}}');
  const st = B.cleanCampaign(raw, ROOTS);
  assert.equal(st.name, 'X');
  assert.equal(st.evil, undefined);
  assert.deepEqual(st.maps, {});
  assert.deepEqual(Object.keys(st.assets), ['a']);
  assert.deepEqual(st.party.members, [{ id: 'm' }]);
  assert.equal(Object.hasOwn(st.lore.l, 'constructor'), false);
  assert.equal({}.polluted, undefined);
  assert.equal(B.cleanCampaign([1, 2], ROOTS), null);
  assert.equal(B.cleanCampaign('x', ROOTS), null);
  // zu tief verschachtelt
  let deep = {};
  const top = deep;
  for (let i = 0; i < 300; i++) deep = deep.x = {};
  assert.equal(B.cleanCampaign({ name: 'tief', notepadSketch: top }, ROOTS), null);
  assert.equal(B.checkScene({ cols: 10, rows: 8 }), true);
  assert.equal(B.checkScene({ cols: '10', rows: 8 }), false);
  assert.equal(B.checkScene([]), false);
});

test('Spielstand entfernen: Sessions ungespielt, Kampf leer, Nebel zu, Gruppe leer – Inhalte bleiben', () => {
  const st = {
    name: 'K',
    sessions: { s1: { id: 's1', status: 'done', endedAt: 5, liveNotes: 'x', recap: 'r', sketch: { a: 1 }, currentSceneId: 'c', absentIds: ['p'], notes: 'Plan', scenes: { c: { id: 'c', status: 'done', playNotes: 'p', notes: 'n' } } } },
    maps: { m: { id: 'm', fog: { enabled: true, ops: [{ m: 'reveal' }] }, tokens: { t: { id: 't' } }, uppers: [{ fog: { ops: [1] } }] } },
    initiative: { round: 4, activeId: 'e', entries: { e: { hp: 3 } }, log: ['x'] },
    display: { sessionId: 's1', lang: 'de', combat: { hp: 'bar' }, table: { mapId: 'm', zoom: 3, pauseText: 'Pause', views: { a: {} } }, player: { mode: 'image', assetId: 'a' }, sceneSetup: { sessionId: 's1', sceneId: 'c', mapId: 'm', lighting: { enabled: true, ambient: 0.2 } } },
    party: { members: [{ id: 'p', portraitAssetId: 'a1', tokenAssetId: 'a2' }] },
    assets: { a1: { id: 'a1' }, a2: { id: 'a2', handout: true } },
    creatures: { c: { id: 'c' } },
    notepad: 'Notiz',
  };
  B.stripPlayState(st);
  const s = st.sessions.s1;
  assert.equal(s.status, 'planned');
  assert.equal(s.liveNotes, '');
  assert.deepEqual(s.sketch, {});
  for (const k of ['endedAt', 'recap', 'currentSceneId', 'absentIds']) assert.equal(s[k], undefined, k);
  assert.equal(s.notes, 'Plan');
  assert.deepEqual(s.scenes.c, { id: 'c', status: 'open', notes: 'n' });
  assert.deepEqual(st.maps.m.fog, { enabled: true, ops: [] });
  assert.deepEqual(st.maps.m.uppers[0].fog.ops, []);
  assert.equal(st.display.sceneSetup, null, 'Überlagerung der letzten Szene weg');
  assert.ok(st.maps.m.tokens.t);
  assert.deepEqual(st.initiative, { round: 1, activeId: null, entries: {} });
  assert.equal(st.display.sessionId, null);
  assert.equal(st.display.lang, 'de');
  assert.deepEqual(st.display.combat, { hp: 'bar' });
  assert.equal(st.display.table.mapId, null);
  assert.equal(st.display.table.pauseText, 'Pause');
  assert.equal(st.display.player.mode, 'blank');
  assert.deepEqual(st.party.members, []);
  // Porträt bleibt als Datei, taucht aber nicht bei den Handouts auf; ausdrückliche Handouts bleiben Handouts
  assert.equal(st.assets.a1.use, 'portrait');
  assert.equal(st.assets.a2.use, undefined);
  assert.equal(st.notepad, 'Notiz');
});

test('Weitergeschobene Szenen: Vorlage ohne Spielstand hat jede Szene genau einmal, ohne Markierungen', () => {
  const sc = (id, extra = {}) => ({ id, title: id, status: 'open', notes: `Plan ${id}`, ...extra });
  const st = {
    name: 'K',
    sessions: {
      s1: { id: 's1', status: 'done', currentSceneId: 'b', scenes: { a: sc('a', { status: 'done', playNotes: 'gespielt' }), b: sc('b', { playNotes: 'Abend 1', carriedTo: 's2' }), c: sc('c', { carriedTo: 's2' }), d: sc('d', { carriedTo: 's2' }) } },
      // b weiter nach s3 geschoben, c in s2 danach gelöscht (dann bleibt c in s1), d in s2 nachträglich geändert
      s2: { id: 's2', status: 'done', scenes: { b: sc('b', { carried: true, carriedFrom: 's1', carriedTo: 's3' }), d: sc('d', { carried: true, carriedFrom: 's1', notes: 'Plan d (neu)' }), e: sc('e') } },
      s3: { id: 's3', status: 'planned', scenes: { b: sc('b', { carried: true, carriedFrom: 's2' }) } },
    },
    maps: {},
    display: { sessionId: 's2' },
  };
  B.stripPlayState(st);
  const ids = (s) => Object.keys(st.sessions[s].scenes).sort();
  assert.deepEqual(ids('s1'), ['a', 'c']);
  assert.deepEqual(ids('s2'), ['d', 'e']);
  assert.deepEqual(ids('s3'), ['b']);
  assert.equal(st.sessions.s2.scenes.d.notes, 'Plan d (neu)', 'die neueste Planung bleibt');
  assert.equal(st.sessions.s1.currentSceneId, undefined);
  for (const s of Object.values(st.sessions)) {
    assert.equal(s.status, 'planned');
    for (const x of Object.values(s.scenes)) {
      assert.equal(x.status, 'open');
      for (const k of ['carriedTo', 'carried', 'carriedFrom', 'playNotes']) assert.equal(x[k], undefined, `${s.id}/${x.id}.${k}`);
    }
  }
});

test('Dichte JSON-Dateien: Zahl der Werte wird vor dem Parsen gezählt, große Dokumente im Worker gelesen', async () => {
  assert.equal(B.countValues(Buffer.from('{"a":[1,2,3],"b":"x,{[y"}')), 6);
  assert.equal(B.countValues(Buffer.from(String.raw`["\\",1]`)), 3, 'Rückstrich am Ende einer Zeichenkette');
  assert.equal(B.countValues(Buffer.from('[{},{},{},{}]'), 3), 4, 'bricht über der Grenze ab');
  // Klein: direkt gelesen
  const small = await B.readJsonDoc(Buffer.from(minimalState()), { kind: 'campaign', roots: ROOTS, name: 'campaign.json' });
  assert.equal(small.ok, true);
  assert.equal(small.name, 'Testkampagne');
  assert.deepEqual(small.assetFiles, ['abc123def456.png']);
  assert.equal(JSON.parse(small.body).name, undefined, 'Name setzt erst der Import');
  // Groß, aber echt (über 256 KB): im Worker gelesen
  const lore = {};
  for (let i = 0; i < 3000; i++) lore[`lore${i}`] = { id: `lore${i}`, title: `Eintrag ${i}`, content: 'Text '.repeat(30) };
  const big = Buffer.from(minimalState({ name: 'Groß', lore }));
  assert.ok(big.length > 256 * 1024);
  const r = await B.readJsonDoc(big, { kind: 'campaign', roots: ROOTS, name: 'campaign.json' });
  assert.equal(r.ok, true);
  assert.equal(Object.keys(JSON.parse(r.body).lore).length, 3000);
  // Dicht gepackt (20 MB „{},“): schnell abgewiesen statt minutenlang geparst
  const dense = Buffer.from(`{"name":"Gross","creatures":{"a":{"l":[${'{},'.repeat(7e6)}{}]}}}`);
  const t0 = Date.now();
  const d = await B.readJsonDoc(dense, { kind: 'campaign', roots: ROOTS, name: 'campaign.json' });
  assert.equal(d.ok, false);
  assert.match(d.error, /zu viele Werte/);
  assert.ok(Date.now() - t0 < 5000, `${Date.now() - t0} ms`);
  const scene = await B.readJsonDoc(Buffer.from(`{"cols":10,"rows":8,"items":[${'[],'.repeat(3e6)}[]]}`), { kind: 'scene', name: 'scenes/abcdef.json' });
  assert.equal(scene.ok, false);
});

test('ZIP schreiben: Länge vorab genau, Python liest es, eigener Leser auch – auch mit ZIP64', async (t) => {
  t.diagnostic(python ? 'Gegenprobe mit Python zipfile' : 'ohne Python – nur eigener Leser');
  const st = store.createCampaign('Zip-Test');
  fs.writeFileSync(path.join(store.uploadsDir(st.id), 'aaaaaa111111.png'), PNG);
  fs.writeFileSync(path.join(store.uploadsDir(st.id), 'bbbbbb222222.pdf'), Buffer.alloc(70000, 1));
  fs.writeFileSync(path.join(store.uploadsDir(st.id), 'leer00000000.txt'), '');
  fs.mkdirSync(path.join(store.campaignDir(st.id), 'scenes'), { recursive: true });
  store.commit(st.id, [{ t: 'set', p: ['maps', 'map123456'], v: { id: 'map123456', name: 'M' } }]);
  fs.writeFileSync(path.join(store.campaignDir(st.id), 'scenes', 'map123456.json'), JSON.stringify({ cols: 12, rows: 9, objects: [{ t: 'x', x: 1, y: 2 }] }));
  for (const zip64At of [undefined, 100]) {
    const plan = await B.exportPlan(st.id, { appVersion: '9.9.9', zip64At });
    assert.equal(plan.zip64, zip64At === 100);
    const file = await zipToFile(plan);
    assert.equal(fs.statSync(file).size, plan.total);
    if (python) {
      const list = pythonCheck(file);
      assert.deepEqual(Object.keys(list).sort(), ['campaign.json', 'manifest.json', 'scenes/map123456.json', 'uploads/aaaaaa111111.png', 'uploads/bbbbbb222222.pdf', 'uploads/leer00000000.txt']);
      assert.equal(list['uploads/bbbbbb222222.pdf'], 70000);
    }
    const before = campaignsNow();
    const r = await B.importBackup(file, { roots: ROOTS, limits: LIMITS });
    assert.equal(r.files, 3);
    assert.equal(r.scenes, 1);
    assert.equal(campaignsNow().length, before.length + 1);
    const dir = store.campaignDir(r.id);
    assert.deepEqual(fs.readFileSync(path.join(dir, 'uploads', 'aaaaaa111111.png')), PNG);
    assert.deepEqual(fs.readFileSync(path.join(dir, 'uploads', 'bbbbbb222222.pdf')), Buffer.alloc(70000, 1));
    assert.equal(fs.readFileSync(path.join(dir, 'scenes', 'map123456.json'), 'utf8'), fs.readFileSync(path.join(store.campaignDir(st.id), 'scenes', 'map123456.json'), 'utf8'));
    assert.equal(store.getCampaign(r.id).maps.map123456.name, 'M');
  }
  assert.deepEqual(stagesLeft(), []);
});

test('Import: Sicherung in einem Unterordner (erneut gepackt) und unbekannte Dateiarten', async () => {
  const zip = rawZip([
    { name: 'Meine Sicherung/', data: '' },
    { name: 'Meine Sicherung/campaign.json', data: minimalState(), deflate: true },
    { name: 'Meine Sicherung/uploads/abc123def456.png', data: PNG },
    { name: 'Meine Sicherung/uploads/abc123def457.exe', data: 'MZ' },
    { name: 'Meine Sicherung/uploads/notiz.html', data: '<script>alert(1)</script>' },
    { name: '__MACOSX/Meine Sicherung/._campaign.json', data: 'x' },
  ]);
  const r = await B.importBackup(tmpFile(zip), { roots: ROOTS, limits: LIMITS });
  assert.equal(r.files, 1);
  assert.equal(r.skippedCount, 2);
  assert.deepEqual(r.skipped.sort(), ['uploads/abc123def457.exe', 'uploads/notiz.html']);
  assert.equal(r.missing, 0);
  assert.deepEqual(fs.readdirSync(path.join(store.campaignDir(r.id), 'uploads')), ['abc123def456.png']);
  assert.equal(store.getCampaign(r.id).name.startsWith('Testkampagne'), true);
});

test('Import: Name gibt es schon → „Name (2)“; neue ID, nie eine bestehende Kampagne überschrieben', async () => {
  const first = await B.importBackup(tmpFile(rawZip([{ name: 'campaign.json', data: minimalState({ name: 'Doppelt', id: 'abcdefabcdef' }) }])), { roots: ROOTS, limits: LIMITS });
  const second = await B.importBackup(tmpFile(rawZip([{ name: 'campaign.json', data: minimalState({ name: 'Doppelt', id: first.id }) }])), { roots: ROOTS, limits: LIMITS });
  assert.equal(first.name, 'Doppelt');
  assert.equal(second.name, 'Doppelt (2)');
  const third = await B.importBackup(tmpFile(rawZip([{ name: 'campaign.json', data: minimalState({ name: 'Doppelt (2)' }) }])), { roots: ROOTS, limits: LIMITS });
  assert.equal(third.name, 'Doppelt (3)');
  assert.notEqual(first.id, second.id);
  assert.notEqual(first.id, 'abcdefabcdef');
  assert.equal(store.getCampaign(first.id).name, 'Doppelt');
});

test('Import: alte JSON-Sicherung ohne Dateien', async () => {
  const r = await B.importBackup(tmpFile('\uFEFF' + minimalState({ name: 'Alt' }), '.json'), { roots: ROOTS, limits: LIMITS });
  assert.equal(r.legacy, true);
  assert.equal(r.missing, 1);
  assert.equal(store.getCampaign(r.id).assets.abc123def456.name, 'Karte');
});

test('Böse ZIPs werden abgewiesen, ohne Spuren zu hinterlassen', async () => {
  const outside = path.join(unitDir, 'evil.png');
  const cases = [
    ['Pfad mit ..', [{ name: 'campaign.json', data: minimalState() }, { name: 'uploads/../../evil.png', data: 'x' }], /unsicheren Pfad/],
    ['Pfad nach oben', [{ name: 'campaign.json', data: minimalState() }, { name: '../evil.png', data: 'x' }], /unsicheren Pfad/],
    ['absoluter Pfad', [{ name: 'campaign.json', data: minimalState() }, { name: '/tmp/evil.png', data: 'x' }], /unsicheren Pfad/],
    ['Laufwerk', [{ name: 'campaign.json', data: minimalState() }, { name: 'C:/evil.png', data: 'x' }], /unsicheren Pfad/],
    ['Rückstrich', [{ name: 'campaign.json', data: minimalState() }, { name: 'uploads\\..\\..\\evil.png', data: 'x' }], /unsicheren Pfad/],
    ['symbolischer Link', [{ name: 'campaign.json', data: minimalState() }, { name: 'uploads/abc123def456.png', data: '/etc/passwd', ext: (0o120777 << 16) >>> 0 }], /symbolischen Link/],
    ['Gerätedatei', [{ name: 'campaign.json', data: minimalState() }, { name: 'uploads/abc123def456.png', data: '', ext: (0o020644 << 16) >>> 0 }], /Sonderdatei/],
    ['verschlüsselt', [{ name: 'campaign.json', data: minimalState() }, { name: 'uploads/abc123def456.png', data: 'x', flags: 1 }], /verschlüsselt/],
    ['unbekanntes Packverfahren', [{ name: 'campaign.json', data: minimalState() }, { name: 'uploads/abc123def456.png', data: 'x', method: 12 }], /Packverfahren/],
    ['doppelter Eintrag', [{ name: 'campaign.json', data: minimalState() }, { name: 'uploads/abc123def456.png', data: 'x' }, { name: 'uploads/ABC123DEF456.png', data: 'y' }], /doppelte/],
    ['Prüfsumme falsch', [{ name: 'campaign.json', data: minimalState() }, { name: 'uploads/abc123def456.png', data: PNG, crc: 1234 }], /Prüfsumme/],
    ['mehr entpackt als angegeben (Bombe)', [{ name: 'campaign.json', data: minimalState() }, { name: 'uploads/abc123def456.png', data: Buffer.alloc(5_000_000), deflate: true, usize: 1000 }], /zu groß/],
    ['campaign.json fehlt', [{ name: 'uploads/abc123def456.png', data: PNG }], /fehlt campaign\.json/],
    ['campaign.json kaputt', [{ name: 'campaign.json', data: '{"name": ' }], /keine gültige Kampagne/],
    ['campaign.json ist eine Liste', [{ name: 'campaign.json', data: '[1,2,3]' }], /keine gültige Kampagne/],
    ['neueres Format', [{ name: 'manifest.json', data: JSON.stringify({ format: B.FORMAT, formatVersion: 99, appVersion: '42.0.0' }) }, { name: 'campaign.json', data: minimalState() }], /neueren Version/],
  ];
  for (const [label, items, re] of cases) {
    const before = campaignsNow();
    await assert.rejects(B.importBackup(tmpFile(rawZip(items)), { roots: ROOTS, limits: LIMITS }), (err) => {
      assert.ok(err instanceof B.BackupError, `${label}: ${err}`);
      assert.match(err.message, re, label);
      return true;
    });
    assert.deepEqual(campaignsNow(), before, label);
  }
  // Überlappende Einträge: der zweite zeigt mitten in die Daten des ersten (ZIP-Bombe nach Fifield)
  const name2 = 'uploads/abc123def457.png';
  const inner = rawZip([{ name: name2, data: PNG }]).subarray(0, 30 + name2.length + PNG.length);
  const overlap = rawZip([
    { name: 'campaign.json', data: minimalState() },
    { name: 'uploads/abc123def456.png', data: inner },
    { name: name2, data: PNG, centralOnly: true, offset: 30 + 'campaign.json'.length + Buffer.byteLength(minimalState()) + 30 + 'uploads/abc123def456.png'.length },
  ]);
  await assert.rejects(B.importBackup(tmpFile(overlap), { roots: ROOTS, limits: LIMITS }), /überlappende/);
  // Zu viele Einträge und zu groß laut Verzeichnis
  const many = rawZip([{ name: 'campaign.json', data: minimalState() }, ...Array.from({ length: 6 }, (_, i) => ({ name: `uploads/abc123def45${i}.png`, data: 'x' }))]);
  await assert.rejects(B.importBackup(tmpFile(many), { roots: ROOTS, limits: { ...LIMITS, maxEntries: 5 } }), /zu viele Dateien/);
  const big = rawZip([{ name: 'campaign.json', data: minimalState() }, { name: 'uploads/abc123def456.png', data: Buffer.alloc(4000) }]);
  await assert.rejects(B.importBackup(tmpFile(big), { roots: ROOTS, limits: { ...LIMITS, unpackedBytes: 2000 } }), /entpackt zu groß/);
  // Keine Sicherung, abgeschnittenes ZIP
  await assert.rejects(B.importBackup(tmpFile('Hallo Welt', '.txt'), { roots: ROOTS, limits: LIMITS }), /keine Sicherung/);
  const good = rawZip([{ name: 'campaign.json', data: minimalState() }]);
  await assert.rejects(B.importBackup(tmpFile(good.subarray(0, good.length - 10)), { roots: ROOTS, limits: LIMITS }), /beschädigt/);
  assert.equal(fs.existsSync(outside), false);
  assert.equal(fs.existsSync(path.join(path.dirname(unitDir), 'evil.png')), false);
  assert.deepEqual(stagesLeft(), []);
  assert.equal({}.polluted, undefined);
});

// --- Über den echten Server ------------------------------------------------------------------------------------------


async function req(method, url, { body, cookie, form, headers = {} } = {}) {
  const res = await fetch(BASE + url, {
    method,
    redirect: 'manual',
    headers: { origin: BASE, ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
    body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  const buf = Buffer.from(await res.arrayBuffer());
  let json = null;
  try {
    json = JSON.parse(buf.toString('utf8'));
  } catch {
    /* kein JSON */
  }
  const set = res.headers.get('set-cookie');
  return { status: res.status, json, buf, headers: res.headers, cookie: set ? set.split(';')[0] : null };
}

const formWith = (buf, name = 'sicherung.zip') => {
  const fd = new FormData();
  fd.append('file', new Blob([buf]), name);
  return fd;
};

/** Zustand ohne das, was sich bei einer neuen Kampagne ändern darf. */
function comparable(st) {
  const c = structuredClone(st);
  for (const k of ['id', 'name', 'updatedAt', 'createdAt']) delete c[k];
  c.display.table.views = {};
  return c;
}

let cid;
let exported;

test('Server: Rundreise Export → Import ergibt dieselben Inhalte und Dateien', async () => {
  cid = (await req('GET', '/api/campaigns')).json[0].id;
  const orig0 = (await req('GET', `/api/campaigns/${cid}`)).json;
  const mapId = Object.keys(orig0.maps)[0];
  // Kartenbauer-Szene, ein Dokument und eine Datei unbekannter Art dazu
  assert.equal((await req('PUT', `/api/campaigns/${cid}/scenes/${mapId}`, { body: { cols: 20, rows: 14, objects: [{ t: 'tableRound', x: 3, y: 4 }], uppers: [{ rooms: [] }] } })).status, 204);
  const fd = new FormData();
  fd.append('files', new Blob([Buffer.alloc(3000, 65)], { type: 'application/pdf' }), 'Handout.pdf');
  fd.append('files', new Blob([Buffer.from('?')]), 'seltsam.xyz');
  assert.equal((await req('POST', `/api/campaigns/${cid}/assets`, { form: fd })).status, 201);
  const orig = (await req('GET', `/api/campaigns/${cid}`)).json;

  const info = await req('GET', `/api/campaigns/${cid}/export/info`);
  assert.equal(info.status, 200);
  assert.equal(info.json.files, Object.keys(orig.assets).length);
  assert.equal(info.json.scenes, 1);
  assert.equal(info.json.unsupported, 1);
  const res = await req('GET', `/api/campaigns/${cid}/export`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'application/zip');
  assert.equal(Number(res.headers.get('content-length')), res.buf.length);
  // Die Vorab-Größe ist auf wenige Bytes genau (Zeitstempel im Manifest packen sich je nach Sekunde anders)
  assert.ok(Math.abs(res.buf.length - info.json.bytes) < 64, `${res.buf.length} vs. ${info.json.bytes}`);
  // Umlaute im Namen: ASCII-Ersatz plus UTF-8-Fassung (sonst verliert der Browser Teile des Namens)
  const cd = res.headers.get('content-disposition');
  assert.match(cd, /^attachment; filename="Beispiel_ Das Flustern im Nebelmoor \d{4}-\d\d-\d\d\.zip"; filename\*=UTF-8''Beispiel_%20Das%20Fl%C3%BCstern%20im%20Nebelmoor%20/);
  exported = res.buf;
  if (python) {
    const list = pythonCheck(tmpFile(exported));
    assert.ok(list['manifest.json'] && list['campaign.json'] && list[`scenes/${mapId}.json`]);
  }

  const imp = await req('POST', '/api/campaigns/import', { form: formWith(exported) });
  assert.equal(imp.status, 201, imp.buf.toString());
  assert.notEqual(imp.json.id, cid);
  assert.equal(imp.json.name, `${orig.name} (2)`);
  assert.equal(imp.json.files, Object.keys(orig.assets).length - 1);
  assert.deepEqual(imp.json.skipped.length, 1);
  assert.match(imp.json.skipped[0], /\.xyz$/);
  const copy = (await req('GET', `/api/campaigns/${imp.json.id}`)).json;
  assert.deepEqual(comparable(copy), comparable(orig));
  assert.equal(copy.createdAt, orig.createdAt);
  for (const a of Object.values(orig.assets)) {
    if (a.file.endsWith('.xyz')) continue;
    const want = await req('GET', `/files/${cid}/${a.file}`);
    const got = await req('GET', `/files/${imp.json.id}/${a.file}`);
    assert.equal(got.status, 200, a.file);
    assert.deepEqual(got.buf, want.buf, a.file);
  }
  assert.deepEqual((await req('GET', `/api/campaigns/${imp.json.id}/scenes/${mapId}`)).json, (await req('GET', `/api/campaigns/${cid}/scenes/${mapId}`)).json);
  // Das Original ist unverändert
  assert.deepEqual(comparable((await req('GET', `/api/campaigns/${cid}`)).json), comparable(orig));
});

test('Server: alte JSON-Sicherung importieren', async () => {
  const json = (await req('GET', `/api/campaigns/${cid}`)).buf;
  const r = await req('POST', '/api/campaigns/import', { form: formWith(json, 'alt.json') });
  assert.equal(r.status, 201, r.buf.toString());
  assert.equal(r.json.legacy, true);
  assert.ok(r.json.missing > 0);
  const orig = (await req('GET', `/api/campaigns/${cid}`)).json;
  assert.deepEqual(comparable((await req('GET', `/api/campaigns/${r.json.id}`)).json), comparable(orig));
});

test('Server: als Vorlage duplizieren (ohne und mit Spielstand)', async () => {
  const orig = (await req('GET', `/api/campaigns/${cid}`)).json;
  assert.ok(orig.party.members.length > 0);
  const tpl = await req('POST', `/api/campaigns/${cid}/duplicate`, { body: { name: 'Vorlage Nebelmoor' } });
  assert.equal(tpl.status, 201, tpl.buf.toString());
  assert.equal(tpl.json.name, 'Vorlage Nebelmoor');
  const t = (await req('GET', `/api/campaigns/${tpl.json.id}`)).json;
  assert.deepEqual(t.party.members, []);
  assert.equal(t.display.sessionId, null);
  assert.ok(Object.values(t.sessions).every((s) => s.status === 'planned'));
  assert.deepEqual(Object.keys(t.adventures), Object.keys(orig.adventures));
  assert.deepEqual(Object.keys(t.creatures), Object.keys(orig.creatures));
  assert.deepEqual(Object.keys(t.assets), Object.keys(orig.assets));
  for (const m of orig.party.members) assert.equal(t.assets[m.portraitAssetId].use, 'portrait');
  for (const a of Object.values(orig.assets)) assert.equal((await req('GET', `/files/${tpl.json.id}/${a.file}`)).status, 200, a.file);
  const mapId = Object.keys(orig.maps)[0];
  assert.equal((await req('GET', `/api/campaigns/${tpl.json.id}/scenes/${mapId}`)).status, 200);

  const full = await req('POST', `/api/campaigns/${cid}/duplicate`, { body: { name: 'Kopie', withState: true } });
  assert.equal(full.status, 201);
  assert.deepEqual(comparable((await req('GET', `/api/campaigns/${full.json.id}`)).json), comparable(orig));
  assert.equal((await req('POST', '/api/campaigns/abcdef123456/duplicate', { body: {} })).status, 404);
});

test('Server: böse Sicherung über HTTP abgewiesen, fremde Seiten dürfen nicht importieren', async () => {
  const before = (await req('GET', '/api/campaigns')).json.length;
  const evil = rawZip([{ name: 'campaign.json', data: minimalState() }, { name: 'uploads/../../../evil.png', data: 'x' }]);
  const r = await req('POST', '/api/campaigns/import', { form: formWith(evil), headers: { 'x-lang': 'en' } });
  assert.equal(r.status, 400);
  assert.match(r.json.error, /^The backup contains an unsafe path/);
  const foreign = await req('POST', '/api/campaigns/import', { form: formWith(rawZip([{ name: 'campaign.json', data: minimalState() }])), headers: { origin: 'http://evil.example' } });
  assert.equal(foreign.status, 403);
  assert.equal((await req('POST', '/api/campaigns/import', { form: new FormData() })).status, 400);
  assert.equal((await req('GET', '/api/campaigns')).json.length, before);
  assert.equal(fs.existsSync(path.join(dataDir, '..', 'evil.png')), false);
  assert.deepEqual(fs.readdirSync(path.join(dataDir, 'tmp')).filter((f) => /^(stage|import)-/.test(f)), []);
});

test('Server: dichtes campaign.json (20 MB „{},“, gepackt wenige KB) wird abgewiesen, der Server antwortet weiter', async () => {
  const before = (await req('GET', '/api/campaigns')).json.length;
  const dense = rawZip([{ name: 'campaign.json', data: `{"name":"Gross","creatures":{"a":{"l":[${'{},'.repeat(7e6)}{}]}}}`, deflate: true }]);
  assert.ok(dense.length < 200 * 1024);
  let slowest = 0;
  let running = true;
  const probe = (async () => {
    while (running) {
      const t0 = Date.now();
      await fetch(`${BASE}/api/version`);
      slowest = Math.max(slowest, Date.now() - t0);
      await sleep(50);
    }
  })();
  const t0 = Date.now();
  const r = await req('POST', '/api/campaigns/import', { form: formWith(dense), headers: { 'x-lang': 'en' } });
  const took = Date.now() - t0;
  running = false;
  await probe;
  assert.equal(r.status, 400, r.buf.toString());
  assert.match(r.json.error, /too many values/);
  assert.ok(took < 15000, `Import dauerte ${took} ms`);
  assert.ok(slowest < 1500, `Server antwortete ${slowest} ms lang nicht`);
  assert.equal((await req('GET', '/api/campaigns')).json.length, before);
});

/** Höchster Arbeitsspeicher des Servers bisher (Linux: VmHWM), in Bytes; null anderswo. */
function peakRss() {
  try {
    const m = /VmHWM:\s+(\d+) kB/.exec(fs.readFileSync(`/proc/${server.pid}/status`, 'utf8'));
    return m ? Number(m[1]) * 1024 : null;
  } catch {
    return null;
  }
}

test('Server: große Kampagne – Export und Import laufen gestreamt (Speicher bleibt klein)', { skip: process.platform !== 'linux' || typeof fs.openAsBlob !== 'function' }, async (t) => {
  const SIZE = 256 * 1024 * 1024;
  // Große Kartendatei direkt in den Upload-Ordner (dünn belegt: schnell angelegt)
  const big = path.join(dataDir, 'campaigns', cid, 'uploads', 'grosskarte01.png');
  fs.closeSync(fs.openSync(big, 'w'));
  fs.truncateSync(big, SIZE);
  const before = peakRss();
  const zip = path.join(work, 'gross.zip');
  const res = await fetch(`${BASE}/api/campaigns/${cid}/export`);
  assert.equal(res.status, 200);
  await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(zip));
  assert.equal(fs.statSync(zip).size, Number(res.headers.get('content-length')));
  const fd = new FormData();
  fd.append('file', await fs.openAsBlob(zip), 'gross.zip');
  const imp = await fetch(`${BASE}/api/campaigns/import`, { method: 'POST', body: fd, headers: { origin: BASE } });
  const json = await imp.json();
  assert.equal(imp.status, 201, JSON.stringify(json));
  assert.equal(fs.statSync(path.join(dataDir, 'campaigns', json.id, 'uploads', 'grosskarte01.png')).size, SIZE);
  const after = peakRss();
  fs.rmSync(zip, { force: true });
  fs.rmSync(big, { force: true });
  if (before !== null && after !== null) t.diagnostic(`Spitzenspeicher des Servers: ${Math.round(before / 1048576)} → ${Math.round(after / 1048576)} MB bei ${SIZE / 1048576} MB Karte`);
  if (before !== null && after !== null) assert.ok(after - before < 128 * 1024 * 1024, `Speicher stieg um ${Math.round((after - before) / 1048576)} MB`);
});

test('Server mit Konten: Spielleitungen dürfen sichern, importieren, duplizieren – Anzeigegeräte und Fremde nicht', async () => {
  const setup = await req('POST', '/api/auth/setup', { body: { code: CODE, name: 'Admin', password: 'geheim123' } });
  assert.equal(setup.status, 200, setup.buf.toString());
  const admin = setup.cookie;
  assert.equal((await req('POST', '/api/users', { cookie: admin, body: { name: 'Leitung', password: 'passwort1', role: 'dm' } })).status, 201);
  const dm = (await req('POST', '/api/auth/login', { body: { name: 'Leitung', password: 'passwort1' } })).cookie;
  assert.ok(dm);
  // Anzeigegerät koppeln
  const start = await req('POST', '/api/auth/pair/start', { body: {} });
  assert.equal((await req('POST', '/api/auth/pair/approve', { cookie: admin, body: { code: start.json.code, name: 'TV' } })).status, 200);
  const device = (await req('POST', '/api/auth/pair/poll', { body: { pairId: start.json.pairId } })).cookie;
  assert.ok(device);
  const small = rawZip([{ name: 'campaign.json', data: minimalState({ name: 'Mit Konto' }) }]);

  for (const who of [null, device]) {
    assert.ok([401, 403].includes((await req('GET', `/api/campaigns/${cid}/export`, { cookie: who })).status));
    assert.ok([401, 403].includes((await req('GET', `/api/campaigns/${cid}/export/info`, { cookie: who })).status));
    assert.ok([401, 403].includes((await req('POST', '/api/campaigns/import', { cookie: who, form: formWith(small) })).status));
    assert.ok([401, 403].includes((await req('POST', `/api/campaigns/${cid}/duplicate`, { cookie: who, body: {} })).status));
  }
  for (const who of [dm, admin]) {
    assert.equal((await req('GET', `/api/campaigns/${cid}/export/info`, { cookie: who })).status, 200);
    const ex = await req('GET', `/api/campaigns/${cid}/export`, { cookie: who });
    assert.equal(ex.status, 200);
    assert.equal((await req('POST', '/api/campaigns/import', { cookie: who, form: formWith(small) })).status, 201);
    assert.equal((await req('POST', `/api/campaigns/${cid}/duplicate`, { cookie: who, body: { name: 'Kopie mit Konto' } })).status, 201);
  }
});
