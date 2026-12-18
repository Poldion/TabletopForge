// Asset-Packs: Nachbesserungen der Sicherheitsprüfung. Prototyp-Verschmutzung über Pack-Kennungen (__proto__,
// constructor, prototype), SVG-„Render-Bomben“ (verschachtelte <use>, zu viele Elemente), CSS-Escapes, die die
// url()/@import-Prüfung umgehen, Rechte (Admin-Packs verwalten nur Admins, alte Einträge ohne installedBy) und
// Gesamtgrenzen für alle Packs.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { freePort } from './free-port.js';

const unitDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-psec-unit-'));
process.env.DATA_DIR = unitDir;
const P = await import('../server/packs.js');
const { cleanSvg, USE_MAX, MAX_ELEMENTS } = await import('../server/svg-clean.js');
const { crc32js } = await import('../server/backup.js');
const en = (await import('../public/i18n/en.js')).default;
const S = await import('../shared/pack-schema.js');

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-psec-work-'));
let seq = 0;
after(() => {
  fs.rmSync(unitDir, { recursive: true, force: true });
  fs.rmSync(work, { recursive: true, force: true });
});

/** ZIP ohne Kompression. items: { name: data } */
function storedZip(items) {
  const locals = [];
  const centrals = [];
  let off = 0;
  for (const [n, data] of Object.entries(items)) {
    const name = Buffer.from(n, 'utf8');
    const raw = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const crc = crc32js(raw);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x800, 6);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(raw.length, 18);
    lh.writeUInt32LE(raw.length, 22);
    lh.writeUInt16LE(name.length, 26);
    locals.push(lh, name, raw);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE((3 << 8) | 20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x800, 8);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(raw.length, 20);
    ch.writeUInt32LE(raw.length, 24);
    ch.writeUInt16LE(name.length, 28);
    ch.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    ch.writeUInt32LE(off, 42);
    centrals.push(ch, name);
    off += 30 + name.length + raw.length;
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(Object.keys(items).length, 8);
  eocd.writeUInt16LE(Object.keys(items).length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, eocd]);
}
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="70" height="70" viewBox="0 0 70 70"><rect x="5" y="5" width="60" height="60" fill="#a33"/></svg>';
const pj = (id, extra = {}) => ({ id, name: id, version: '1.0.0', author: 'Pold', pieces: [{ id: 'crate', name: 'Kiste', category: 'goods', size: [1, 1], images: ['crate.svg'] }], ...extra });
const zip = (p, files = { 'crate.svg': SVG }) => {
  const f = path.join(work, `z${++seq}.zip`);
  fs.writeFileSync(f, storedZip({ 'pack.json': JSON.stringify(p), ...files }));
  return f;
};

// --- 1. Prototyp-Verschmutzung ---------------------------------------------------------------------------------------

test('Prototyp: Kennungen wie __proto__/constructor/prototype treffen nie Object.prototype', async () => {
  for (const id of ['__proto__', 'constructor', 'prototype', 'toString', 'hasOwnProperty']) {
    assert.throws(() => P.setEnabled(id, true), (e) => e.status === 404, id);
    await assert.rejects(P.removePack(id), (e) => e.status === 404, id);
  }
  assert.equal({}.enabled, undefined);
  assert.equal(Object.prototype.enabled, undefined);
  // packs.json mit bösem Schlüssel wird gefahrlos gelesen
  fs.writeFileSync(path.join(unitDir, 'packs.json'), '{"packs":{"__proto__":{"enabled":true},"constructor":{"enabled":true}}}');
  P._reset();
  assert.deepEqual(P.listPacks(), []);
  assert.equal({}.enabled, undefined);
  assert.throws(() => P.setEnabled('constructor', true), (e) => e.status === 404);
  // Kennung „constructor“ ist als Pack-Kennung erlaubt – und dann ein ganz normales eigenes Pack
  await P.installZip(zip(pj('constructor')));
  assert.equal(P.setEnabled('constructor', false).enabled, false);
  assert.equal({}.enabled, undefined);
  await P.removePack('constructor');
});

// --- 2. SVG-Render-Bombe ----------------------------------------------------------------------------------------------

test('SVG: verschachtelte <use> werden entfernt, einfache bleiben; Elementzahl begrenzt', () => {
  // klassische Bombe: jede Ebene verdoppelt die vorige
  let defs = '<rect id="a0" width="1" height="1"/>';
  for (let i = 1; i <= 20; i++) defs += `<g id="a${i}"><use href="#a${i - 1}"/><use href="#a${i - 1}"/></g>`;
  const bomb = `<svg xmlns="http://www.w3.org/2000/svg" width="70" height="70"><defs>${defs}</defs><use href="#a20"/></svg>`;
  const r = cleanSvg(bomb);
  // nur die beiden <use> auf das einfache Rechteck a0 bleiben
  assert.equal((r.svg.match(/<use /g) || []).length, 2);
  assert.ok(/<use href="#a0"\/><use href="#a0"\/>/.test(r.svg));
  assert.equal(r.useRemoved, 39);
  // <use> auf ein <use> (Kette) und <use> mit Kindern
  const chain = cleanSvg('<svg xmlns="http://www.w3.org/2000/svg"><rect id="r"/><use id="u1" href="#r"/><use id="u2" xlink:href="#u1"></use><use href="#later"/><g id="later"><use href="#r"/></g></svg>');
  assert.equal((chain.svg.match(/<use /g) || []).length, 2);
  assert.doesNotMatch(chain.svg, /#u1|#later/);
  // höchstens USE_MAX
  const many = cleanSvg(`<svg xmlns="http://www.w3.org/2000/svg"><rect id="r"/>${'<use href="#r"/>'.repeat(USE_MAX + 30)}</svg>`);
  assert.equal((many.svg.match(/<use /g) || []).length, USE_MAX);
  assert.equal(many.useRemoved, 30);
  // zu viele Elemente
  assert.throws(() => cleanSvg(`<svg xmlns="http://www.w3.org/2000/svg">${'<rect/>'.repeat(MAX_ELEMENTS + 1)}</svg>`), /tooComplex/);
});

test('SVG: Bombe beim Installieren → Hinweis; zu viele Elemente → Fehler', async () => {
  let defs = '<rect id="a0" width="1" height="1"/>';
  for (let i = 1; i <= 20; i++) defs += `<g id="a${i}"><use href="#a${i - 1}"/><use href="#a${i - 1}"/></g>`;
  const bomb = `<svg xmlns="http://www.w3.org/2000/svg" width="70" height="70"><defs>${defs}</defs><use href="#a20"/></svg>`;
  const r = await P.installZip(zip(pj('bombe'), { 'crate.svg': bomb }));
  assert.deepEqual(r.warnings, ['Bild crate.svg: 39 <use>-Verweise entfernt (verschachtelt oder mehr als 100) – die Darstellung wäre zu aufwendig.']);
  const stored = fs.readFileSync(path.join(unitDir, 'packs', 'bombe', 'crate.svg'), 'utf8');
  assert.equal((stored.match(/<use /g) || []).length, 2);
  await P.removePack('bombe');
  const big = `<svg xmlns="http://www.w3.org/2000/svg">${'<rect/>'.repeat(MAX_ELEMENTS + 1)}</svg>`;
  await assert.rejects(P.installZip(zip(pj('gross'), { 'crate.svg': big })), (e) => e.extra.errors?.[0] === `Bild crate.svg ist zu aufwendig (mehr als ${MAX_ELEMENTS} Elemente).`);
});

// --- 4. CSS-Escapes ---------------------------------------------------------------------------------------------------

test('SVG: CSS mit Backslash-Escapes (u\\72l, @\\69mport) wird entfernt', () => {
  const r = cleanSvg('<svg xmlns="http://www.w3.org/2000/svg"><style>@\\69mport "https://x/a.css"; rect { fill: u\\72l(https://x/p.svg); stroke: #000 } .b{fill:red}</style><rect style="fill: u\\72 l(https://x/q); opacity:.5" class="b"/></svg>');
  assert.doesNotMatch(r.svg, /\\/);
  assert.doesNotMatch(r.svg, /https:\/\/x/);
  assert.match(r.svg, /stroke: #000/);
  assert.match(r.svg, /fill:red/);
  assert.match(r.svg, /opacity:\.5/);
  assert.ok(r.removed >= 3);
});

// --- 3. Rechte (Unit) und 5. Gesamtgrenzen -----------------------------------------------------------------------------

test('Rechte: Admin-Packs und Packs mit Code verwalten nur Admins; alte Einträge ohne installedBy', async () => {
  await P.installZip(zip(pj('vom-admin')), { admin: true });
  await P.installZip(zip(pj('von-dm')));
  assert.equal(P.listPacks().find((p) => p.id === 'vom-admin').adminOnly, true);
  assert.equal(P.listPacks().find((p) => p.id === 'von-dm').adminOnly, false);
  assert.throws(() => P.setEnabled('vom-admin', false, { admin: false }), (e) => e.status === 403 && e.extra.code === 'admin');
  await assert.rejects(P.removePack('vom-admin', { admin: false }), (e) => e.status === 403);
  await assert.rejects(P.installZip(zip({ ...pj('vom-admin'), version: '2.0.0' })), (e) => e.status === 403);
  assert.equal(P.setEnabled('von-dm', false, { admin: false }).enabled, false);
  // Admin übernimmt das Pack einer Spielleitung → danach Admin-Pack
  await P.installZip(zip({ ...pj('von-dm'), version: '1.1.0' }), { admin: true });
  assert.equal(P.listPacks().find((p) => p.id === 'von-dm').adminOnly, true);
  // alter Eintrag ohne installedBy: mit Generatoren → Admin, ohne → Spielleitung
  const gen = { ...pj('alt-code'), generators: [{ id: 'g', apiVersion: 1, name: 'G', script: 'g.js' }] };
  await P.installZip(zip(gen, { 'crate.svg': SVG, 'g.js': 'export function generate() {}' }), { allowCode: true });
  const idxFile = path.join(unitDir, 'packs.json');
  const idx = JSON.parse(fs.readFileSync(idxFile, 'utf8'));
  delete idx.packs['alt-code'].installedBy;
  delete idx.packs['vom-admin'].installedBy;
  fs.writeFileSync(idxFile, JSON.stringify(idx));
  P._reset();
  assert.equal(P.listPacks().find((p) => p.id === 'alt-code').adminOnly, true);
  assert.equal(P.listPacks().find((p) => p.id === 'vom-admin').adminOnly, false);
  for (const id of ['vom-admin', 'von-dm', 'alt-code']) await P.removePack(id);
});

test('Gesamtgrenzen: Zahl der Packs und Speicher aller Packs zusammen', async () => {
  const limits = { ...P.PACK_LIMITS, maxPacks: 2 };
  await P.installZip(zip(pj('eins')), { limits });
  await P.installZip(zip(pj('zwei')), { limits });
  await assert.rejects(P.installZip(zip(pj('drei')), { limits }), (e) => e.status === 413 && e.message === 'Es sind schon 2 Packs installiert – bitte erst ein Pack entfernen.');
  // Aktualisieren eines vorhandenen Packs zählt nicht als neues
  await P.installZip(zip({ ...pj('zwei'), version: '1.0.1' }), { limits });
  const tight = { ...P.PACK_LIMITS, totalBytes: 2000 };
  await assert.rejects(P.installZip(zip(pj('drei'), { 'crate.svg': SVG.replace('</svg>', `${'<rect/>'.repeat(300)}</svg>`) }), { limits: tight }), (e) => e.status === 413 && /höchstens 0 MB/.test(e.message));
  for (const m of [S.MSG.tooManyPacks, S.MSG.storageFull, S.MSG.adminPack, S.MSG.svgUse, S.MSG.svgComplex]) assert.ok(m in en, m);
  await P.removePack('eins');
  await P.removePack('zwei');
});

// --- Server: Routen mit bösen Kennungen --------------------------------------------------------------------------------

let BASE;
let server;
let dataDir;
const logs = [];
before(async () => {
  const port = await freePort();
  BASE = `http://127.0.0.1:${port}`;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-psec-srv-'));
  server = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, DEMO_CAMPAIGN: '0', TRUST_PROXY: '', ALLOWED_HOSTS: '', PUBLIC_URL: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', (d) => logs.push(String(d)));
  server.stderr.on('data', (d) => logs.push(String(d)));
  for (let i = 0; i < 100; i++) {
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
  if (server && server.exitCode === null) {
    const exited = new Promise((r) => server.once('exit', r));
    server.kill();
    await exited;
  }
  fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

test('Server: PUT/DELETE/Dateien mit __proto__, constructor, prototype → 404, Object.prototype bleibt sauber', async () => {
  const call = (method, url, body) => fetch(BASE + url, { method, headers: { origin: BASE, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const before = await (await call('GET', '/api/guest/state')).json();
  for (const id of ['__proto__', 'constructor', 'prototype', '%5F%5Fproto%5F%5F']) {
    for (const [m, url, body] of [
      ['PUT', `/api/packs/${id}`, { enabled: true }],
      ['PUT', `/api/packs/${id}`, { enabled: false }],
      ['DELETE', `/api/packs/${id}`],
      ['GET', `/api/packs/${id}/files/a.svg`],
      ['GET', `/api/packs/${id}/scripts/a.js`],
      ['DELETE', `/api/packs/eigene/pieces/${id}`],
    ]) {
      const r = await call(m, url, body);
      assert.ok([400, 404].includes(r.status), `${m} ${url}: ${r.status}`);
    }
  }
  const afterState = await (await call('GET', '/api/guest/state')).json();
  assert.equal(afterState.enabled, before.enabled);
});
