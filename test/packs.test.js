// Asset-Packs (Phase 1: Bild-Packs): Schema-Prüfung mit genauen Meldungen, SVG-Bereinigung, ZIP-Sicherheit,
// Installieren/Aktualisieren/An-Aus/Entfernen über REST mit Rechten (Spielleitung ja, Anzeigegerät nur Bilder lesen),
// eigene Teile und die Katalog-Einträge des Kartenbauers (pack:<Pack>/<Teil>, Platzhalter, Belebung).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { freePort } from './free-port.js';

const unitDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-packs-unit-'));
process.env.DATA_DIR = unitDir;
const S = await import('../shared/pack-schema.js');
const { cleanSvg } = await import('../server/svg-clean.js');
const P = await import('../server/packs.js');
const { crc32js } = await import('../server/backup.js');
const en = (await import('../public/i18n/en.js')).default;
const { translate } = await import('../server/i18n.js');

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-packs-work-'));
let seq = 0;
const tmpFile = (buf) => {
  const f = path.join(work, `p${++seq}.zip`);
  fs.writeFileSync(f, buf);
  return f;
};

/** Kleiner ZIP-Bauer (auch für absichtlich böse Archive). items: { name, data, deflate?, ext? } */
function rawZip(items) {
  const locals = [];
  const centrals = [];
  let off = 0;
  for (const it of items) {
    const name = Buffer.from(it.name, 'utf8');
    const raw = Buffer.isBuffer(it.data) ? it.data : Buffer.from(it.data ?? '');
    const method = it.deflate ? 8 : 0;
    const body = method === 8 ? zlib.deflateRawSync(raw) : raw;
    const crc = crc32js(raw);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x800, 6);
    lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(body.length, 18);
    lh.writeUInt32LE(raw.length, 22);
    lh.writeUInt16LE(name.length, 26);
    locals.push(lh, name, body);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE((3 << 8) | 20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x800, 8);
    ch.writeUInt16LE(method, 10);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(body.length, 20);
    ch.writeUInt32LE(raw.length, 24);
    ch.writeUInt16LE(name.length, 28);
    ch.writeUInt32LE(it.ext ?? (0o100644 << 16) >>> 0, 38);
    ch.writeUInt32LE(off, 42);
    centrals.push(ch, name);
    off += 30 + name.length + body.length;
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

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c636001000000050001a5f645400000000049454e44ae426082', 'hex');
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="70" height="70" viewBox="0 0 70 70"><rect x="5" y="5" width="60" height="60" fill="#a33"/></svg>';
const packJson = (extra = {}) => ({
  id: 'testpack',
  name: { de: 'Testpack', en: 'Test pack' },
  version: '1.0.0',
  author: 'Pold',
  pieces: [
    { id: 'crate', name: { de: 'Kiste', en: 'Crate' }, category: 'goods', size: [1, 1], images: ['img/crate.svg'] },
    { id: 'brazier', name: 'Feuerkorb', category: 'furniture', sizePx: [60, 60], images: ['brazier.png'], light: { bright: 10, dim: 20, color: '#ff9a4a', flicker: true }, animation: { effect: 'glow' } },
  ],
  ...extra,
});
const zipOf = (pj, files = { 'img/crate.svg': SVG, 'brazier.png': PNG }) => rawZip([{ name: 'pack.json', data: JSON.stringify(pj) }, ...Object.entries(files).map(([name, data]) => ({ name, data, deflate: true }))]);

after(() => {
  fs.rmSync(unitDir, { recursive: true, force: true });
  fs.rmSync(work, { recursive: true, force: true });
});

// --- Schema -------------------------------------------------------------------------------------------------------------

test('Schema: gültiges Pack wird normalisiert (Größe in Pixeln, Ausführungen, Vorgaben)', () => {
  const v = S.validatePack(packJson());
  assert.equal(v.ok, true, v.errors.join('\n'));
  const [crate, brazier] = v.pack.pieces;
  assert.deepEqual(crate.sizePx, [70, 70]);
  assert.deepEqual(crate.variants, [{ image: 'img/crate.svg' }]);
  assert.equal(crate.layer, 'normal');
  assert.equal(crate.height, 10);
  assert.deepEqual(brazier.name, { de: 'Feuerkorb', en: 'Feuerkorb' });
  assert.deepEqual(brazier.light, { bright: 10, dim: 20, color: '#ff9a4a', flicker: true });
  assert.deepEqual(brazier.animation, { effect: 'glow' });
  assert.deepEqual(v.files.map((f) => f.file), ['img/crate.svg', 'brazier.png']);
  // Normalform ist wieder gültig
  const again = S.validatePack(v.pack);
  assert.equal(again.ok, true, again.errors.join('\n'));
  assert.deepEqual(again.pack, v.pack);
});

test('Schema: Ausführungen mit eigenem Licht, eigene Kategorie, Animation als Bild, pulse = glow', () => {
  const v = S.validatePack(
    packJson({
      categories: [{ id: 'forge', name: { de: 'Hütte', en: 'Smelter' } }],
      pieces: [
        { id: 'castingBed', name: 'Gussbett', category: 'forge', size: [3, 2], variants: [{ image: 'a.svg', name: 'kalt' }, { image: 'b.svg', name: { de: 'glühend', en: 'glowing' }, light: { bright: 5, dim: 10, color: '#ff6a00', at: [10, -4] } }], animation: { effect: 'pulse', speed: 2 } },
        { id: 'wheel', name: 'Mühlrad', category: 'outdoor', size: [2, 2], images: ['w.svg'], animation: { image: 'w.webp' }, layer: 'roof', noFlip: true, wallMount: true, blocksSight: true, scalable: true, tags: ['mühle', 'mill'] },
      ],
    }),
  );
  assert.equal(v.ok, true, v.errors.join('\n'));
  const [bed, wheel] = v.pack.pieces;
  assert.equal(bed.variants[1].light.at[1], -4);
  assert.deepEqual(bed.animation, { effect: 'glow', speed: 2 });
  assert.deepEqual(wheel.animation, { image: 'w.webp' });
  assert.ok(v.files.some((f) => f.file === 'w.webp' && f.anim));
  assert.equal(wheel.wallMount, true);
});

test('Schema: ungültige Packs liefern genaue Meldungen', () => {
  const check = (raw, ...expect) => {
    const v = S.validatePack(raw, { reserved: ['eigene'] });
    assert.equal(v.ok, false);
    for (const e of expect) assert.ok(v.errors.includes(e), `erwartet: ${e}\nbekommen:\n${v.errors.join('\n')}`);
  };
  check(null, 'pack.json muss ein Objekt sein.');
  check({ ...packJson(), id: 'Böse ID' }, 'pack.json: Kennung (id) fehlt oder ist ungültig – erlaubt sind Kleinbuchstaben, Ziffern und Bindestriche, höchstens 40 Zeichen.');
  check({ ...packJson(), id: 'eigene' }, 'pack.json: Die Kennung „eigene“ ist reserviert.');
  check({ ...packJson(), version: '1.0' }, 'pack.json: Version (version) fehlt oder ist keine Versionsnummer wie 1.0.0.');
  check({ ...packJson(), author: '' }, 'pack.json: Autor (author) fehlt.');
  check({ ...packJson(), extra: 1 }, 'pack.json: unbekanntes Feld „extra“.');
  check({ ...packJson(), generators: [{}] }, 'Dieses Pack enthält Kartengeneratoren (Programmcode) – nur Admins dürfen es installieren.');
  check({ ...packJson(), pieces: [] }, 'pack.json: Teile (pieces) fehlen – mindestens ein Teil oder ein Generator.');
  const piece = (p) => packJson({ pieces: [{ id: 'castingBed', name: 'Gussbett', category: 'goods', size: [1, 1], images: ['gussbett.svg'], ...p }] });
  check(piece({ category: 'kitchen' }), 'Teil castingBed: unbekannte Kategorie „kitchen“.');
  check(piece({ size: undefined }), 'Teil castingBed: Größe fehlt – size (Felder) oder sizePx (Pixel) als [Breite, Höhe].');
  check(piece({ sizePx: [10, 10] }), 'Teil castingBed: entweder size oder sizePx angeben, nicht beides.');
  check(piece({ size: [0, 3] }), 'Teil castingBed: size muss [Breite, Höhe] in Feldern sein (0,1 bis 40).');
  check(piece({ images: ['../etc/passwd.svg'] }), 'Teil castingBed: Bildname „../etc/passwd.svg“ ist ungültig – erlaubt sind .svg, .png und .webp ohne Sonderzeichen.');
  check(piece({ images: ['bild.gif'] }), 'Teil castingBed: Bildname „bild.gif“ ist ungültig – erlaubt sind .svg, .png und .webp ohne Sonderzeichen.');
  check(piece({ variants: [{ image: 'a.svg' }] }), 'Teil castingBed: entweder images oder variants angeben, nicht beides.');
  check(piece({ layer: 'top' }), 'Teil castingBed: Ebene (layer) muss rug, normal oder roof sein.');
  check(piece({ hieght: 3 }), 'Teil castingBed: unbekanntes Feld „hieght“.');
  check(piece({ light: { bright: 500 } }), 'Teil castingBed: Licht: bright und dim müssen Zahlen von 0 bis 200 sein (Fuß).');
  check(piece({ light: { bright: 5, color: 'red' } }), 'Teil castingBed: Licht: color muss eine Farbe wie #ffaa33 sein.');
  check(piece({ animation: { effect: 'explode' } }), 'Teil castingBed: Animation: unbekannter Effekt „explode“ – sway, glow, pulse, spin, bob oder smoke.');
  check(piece({ animation: { effect: 'sway', image: 'x.webp' } }), 'Teil castingBed: Animation: entweder effect oder image angeben.');
  check(piece({ animation: { image: 'x.svg' } }), 'Teil castingBed: Animation: Bild „x.svg“ muss .webp oder .png sein.');
  check(piece({ wallMount: 'ja' }), 'Teil castingBed: wallMount muss true, false oder eine Zahl von 0 bis 140 sein.');
  check(packJson({ pieces: [packJson().pieces[0], packJson().pieces[0]] }), 'Teil crate: Kennung doppelt.');
  check(packJson({ categories: [{ id: 'goods', name: 'x' }] }), 'Kategorie goods: gibt es schon im Katalog oder doppelt.');
});

test('Schema: jede Meldung hat eine englische Fassung, auch fertig eingesetzt', () => {
  for (const m of Object.values(S.MSG)) assert.ok(m in en, `fehlt in en.js: ${m}`);
  assert.equal(translate('Teil castingBed: Bild gussbett-glut.svg fehlt.', 'en'), 'Piece castingBed: image gussbett-glut.svg is missing.');
  // ZIP-Meldungen des Kampagnen-Imports, auf Packs umgeschrieben
  assert.equal(translate('Das Pack enthält einen unsicheren Pfad: ../x.svg', 'en'), 'The pack contains an unsafe path: ../x.svg');
});

test('Schema: Versionen vergleichen', () => {
  assert.ok(S.compareVersions('1.2.0', '1.10.0') < 0);
  assert.ok(S.compareVersions('2.0.0', '1.99.99') > 0);
  assert.ok(S.compareVersions('1.0.0-beta', '1.0.0') < 0);
  assert.equal(S.compareVersions('1.0.0', '1.0.0'), 0);
  assert.equal(S.bumpPatch('1.4.9'), '1.4.10');
});

test('eingebaute Kategorien im Schema = Kategorien des Katalogs', async () => {
  const { CATEGORIES } = await import('../public/js/mb-assets.js');
  assert.deepEqual([...S.BUILTIN_CATEGORIES].sort(), Object.keys(CATEGORIES).filter((k) => !k.startsWith('pack:')).sort());
});

// --- SVG ----------------------------------------------------------------------------------------------------------------

test('SVG: Skripte, Ereignisse, externe Verweise und foreignObject werden entfernt', () => {
  const evil = `<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY x "boom">]><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:inkscape="http://www.inkscape.org" width="10" height="10" onload="alert(1)">
<script>alert(1)</script><script/>
<foreignObject><div xmlns="http://www.w3.org/1999/xhtml">hi</div></foreignObject>
<defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient></defs>
<rect width="10" height="10" fill="url(#g)" onclick="x()" inkscape:label="a"/>
<rect fill="url(http://evil.example/x.svg#a)" style="fill:red;background:url(https://evil.example/t.png)"/>
<image href="https://evil.example/track.png"/><image xlink:href="data:image/png;base64,iVBORw0KGgo="/>
<use href="#g"/><use xlink:href="other.svg#x"/><a href="javascript:alert(1)"><rect/></a>
<image href="&#106;avascript:alert(1)"/><animate attributeName="href" to="javascript:alert(1)"/><set attributeName="onload"/>
<style>@import url(https://evil.example/a.css); rect{fill:#0f0;stroke:url(http://evil.example/s)} @font-face{src:url(https://evil.example/f.woff)}</style>
</svg>`;
  const { svg, removed } = cleanSvg(evil);
  assert.ok(removed >= 12, `nur ${removed} entfernt`);
  for (const bad of ['<script', 'onload', 'onclick', 'foreignObject', 'evil.example', 'javascript', 'inkscape', '<a ', '<animate', '<set', 'DOCTYPE', 'ENTITY', '@import', '@font-face', 'other.svg']) assert.ok(!svg.includes(bad), `enthält noch ${bad}:\n${svg}`);
  for (const good of ['fill="url(#g)"', 'href="#g"', 'xlink:href="data:image/png;base64,iVBORw0KGgo="', 'fill:#0f0', 'stop-color="#fff"', 'xmlns:xlink="http://www.w3.org/1999/xlink"']) assert.ok(svg.includes(good), `fehlt ${good}:\n${svg}`);
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
});

test('SVG: harmlose Zeichnung bleibt erhalten, Nicht-SVG wird abgelehnt', () => {
  const { svg, removed } = cleanSvg(SVG);
  assert.equal(removed, 0);
  assert.equal(svg, SVG);
  assert.throws(() => cleanSvg('<html><script>alert(1)</script></html>'), /notSvg/);
  assert.throws(() => cleanSvg('kein svg'), /notSvg/);
});

// --- ZIP und Installation (Modul) -----------------------------------------------------------------------------------------

test('ZIP: Installieren, Aktualisieren, ältere Version nur erzwungen, Entfernen', async () => {
  const r = await P.installZip(tmpFile(zipOf(packJson())));
  assert.equal(r.updated, false);
  assert.equal(r.pack.pieces, 2);
  assert.equal(r.pack.enabled, true);
  const dir = path.join(unitDir, 'packs', 'testpack');
  assert.ok(fs.existsSync(path.join(dir, 'img', 'crate.svg')));
  assert.ok(fs.existsSync(path.join(dir, 'brazier.png')));
  assert.ok(JSON.parse(fs.readFileSync(path.join(unitDir, 'packs.json'), 'utf8')).packs.testpack.enabled);
  // Aktualisieren
  const up = await P.installZip(tmpFile(zipOf({ ...packJson(), version: '1.1.0' })));
  assert.equal(up.updated, true);
  assert.equal(up.previous, '1.0.0');
  // ältere Version
  await assert.rejects(P.installZip(tmpFile(zipOf(packJson()))), (err) => err.status === 409 && err.extra.code === 'downgrade' && err.extra.installed === '1.1.0');
  // erzwingen nur als Admin
  await assert.rejects(P.installZip(tmpFile(zipOf(packJson())), { force: true }), (err) => err.status === 409 && err.extra.canForce === false);
  assert.equal((await P.installZip(tmpFile(zipOf(packJson())), { force: true, admin: true })).pack.version, '1.0.0');
  // An/Aus wirkt auf den Katalog
  P.setEnabled('testpack', false);
  assert.equal(P.activePacks().length, 0);
  P.setEnabled('testpack', true);
  assert.equal(P.activePacks()[0].pieces.length, 2);
  // Pack im Unterordner des ZIP (ganzer Ordner gepackt)
  const nested = rawZip([{ name: 'mein-pack/pack.json', data: JSON.stringify({ ...packJson(), id: 'nested' }) }, { name: 'mein-pack/img/crate.svg', data: SVG }, { name: 'mein-pack/brazier.png', data: PNG }]);
  assert.equal((await P.installZip(tmpFile(nested))).pack.id, 'nested');
  await P.removePack('nested');
  assert.equal(fs.existsSync(path.join(unitDir, 'packs', 'nested')), false);
  assert.deepEqual(fs.readdirSync(path.join(unitDir, 'packs')).filter((f) => f.startsWith('.')), []);
});

test('ZIP: fehlende Bilder, falsche Bilder und SVG-Bereinigung mit genauer Meldung', async () => {
  const pj = { ...packJson(), id: 'kaputt', pieces: [{ id: 'castingBed', name: 'Gussbett', category: 'goods', size: [2, 1], images: ['gussbett-glut.svg'] }, { id: 'fake', name: 'Fake', category: 'goods', size: [1, 1], images: ['fake.png'] }] };
  await assert.rejects(P.installZip(tmpFile(zipOf(pj, { 'fake.png': 'kein png' }))), (err) => {
    assert.deepEqual(err.extra.errors, ['Teil castingBed: Bild gussbett-glut.svg fehlt.', 'Bild fake.png ist kein gültiges PNG-Bild.']);
    return true;
  });
  const ok = { ...pj, pieces: [pj.pieces[0]] };
  const r = await P.installZip(tmpFile(zipOf(ok, { 'gussbett-glut.svg': '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>x</script><rect/></svg>' })));
  assert.deepEqual(r.warnings, ['Bild gussbett-glut.svg: 2 unerlaubte Bestandteile entfernt (Skripte, Ereignisse oder externe Verweise).']);
  const stored = fs.readFileSync(path.join(unitDir, 'packs', 'kaputt', 'gussbett-glut.svg'), 'utf8');
  assert.ok(!stored.includes('script') && !stored.includes('onload'));
  await P.removePack('kaputt');
});

test('ZIP: Pfad-Traversal, Links, zu groß, keine ZIP-Datei, kaputtes JSON', async () => {
  const outside = path.join(unitDir, 'evil.svg');
  await assert.rejects(P.installZip(tmpFile(rawZip([{ name: 'pack.json', data: JSON.stringify(packJson()) }, { name: '../evil.svg', data: SVG }]))), /Das Pack enthält einen unsicheren Pfad: \.\.\/evil\.svg/);
  await assert.rejects(P.installZip(tmpFile(rawZip([{ name: 'pack.json', data: '{}' }, { name: '/abs.svg', data: SVG }]))), /unsicheren Pfad/);
  await assert.rejects(P.installZip(tmpFile(rawZip([{ name: 'pack.json', data: '{}' }, { name: 'link.svg', data: '/etc/passwd', ext: (0o120777 << 16) >>> 0 }]))), /symbolischen Link/);
  assert.equal(fs.existsSync(outside), false);
  // Grenzen: Archiv, entpackt, Anzahl
  const big = zipOf(packJson());
  await assert.rejects(P.installZip(tmpFile(big), { limits: { ...P.PACK_LIMITS, archiveBytes: 100 } }), (err) => err.status === 413 && /zu groß/.test(err.message));
  await assert.rejects(P.installZip(tmpFile(big), { limits: { ...P.PACK_LIMITS, unpackedBytes: 300 } }), /entpackt zu groß/);
  await assert.rejects(P.installZip(tmpFile(big), { limits: { ...P.PACK_LIMITS, maxEntries: 2 } }), /zu viele Dateien/);
  // ZIP-Bombe im Kleinen: ein Bild über der Einzelgrenze
  const huge = zipOf(packJson(), { 'img/crate.svg': `<svg xmlns="http://www.w3.org/2000/svg">${' '.repeat(3 * 1024 * 1024)}</svg>`, 'brazier.png': PNG });
  await assert.rejects(P.installZip(tmpFile(huge)), (err) => err.extra.errors?.[0] === 'Bild img/crate.svg ist zu groß (höchstens 2 MB).');
  await assert.rejects(P.installZip(tmpFile(Buffer.from('Hallo Welt'))), /keine ZIP-Datei/);
  await assert.rejects(P.installZip(tmpFile(rawZip([{ name: 'bild.svg', data: SVG }]))), /pack\.json fehlt/);
  await assert.rejects(P.installZip(tmpFile(rawZip([{ name: 'pack.json', data: '{kaputt' }]))), /pack\.json ist kein gültiges JSON/);
});

test('Eigene Teile: anlegen, Version steigt, entfernen', async () => {
  const a = await P.addOwnPiece({ buf: Buffer.from(SVG), fileName: 'Mein Fass.svg', fields: { name: 'Mein Fass', category: 'goods', w: '1', h: '2', bright: '10', dim: '20', color: '#ff0000', flicker: 'true' }, author: 'Pold' });
  assert.equal(a.pack.id, 'eigene');
  assert.equal(a.pack.version, '1.0.0');
  const b = await P.addOwnPiece({ buf: PNG, fileName: 'x.png', fields: { name: 'Zweites', category: 'nix', w: '99' } });
  assert.equal(b.pack.version, '1.0.1');
  assert.equal(b.pack.pieces, 2);
  const own = P.activePacks().find((p) => p.id === 'eigene');
  const first = own.pieces.find((p) => p.id === a.piece);
  assert.deepEqual(first.sizePx, [70, 140]);
  assert.deepEqual(first.light, { bright: 10, dim: 20, color: '#ff0000', flicker: true });
  assert.equal(own.pieces.find((p) => p.id === b.piece).category, 'furniture'); // unbekannte Kategorie → Möbel
  await assert.rejects(P.addOwnPiece({ buf: Buffer.from('x'), fileName: 'x.gif' }), /Bitte ein Bild auswählen/);
  assert.equal((await P.removeOwnPiece(a.piece)).pack.pieces, 1);
  assert.equal((await P.removeOwnPiece(b.piece)).pack, null);
  assert.ok(!P.listPacks().some((p) => p.id === 'eigene'));
});

// --- Katalog des Kartenbauers (ohne Browser) ----------------------------------------------------------------------------

test('Katalog: Pack-Teile als pack:<Pack>/<Teil>, eigene Kategorie, Licht je Ausführung, Platzhalter', async () => {
  globalThis.Image ??= class {
    set src(v) {
      this._src = v;
    }
  };
  const { CATALOG, CATEGORIES, sprite, BIOMES } = await import('../public/js/mb-assets.js');
  const M = await import('../public/js/mb-packs.js');
  const v = S.validatePack(
    packJson({
      categories: [{ id: 'forge', name: { de: 'Hütte', en: 'Smelter' } }],
      pieces: [
        { id: 'castingBed', name: { de: 'Gussbett', en: 'Casting bed' }, category: 'forge', size: [3, 2], tags: ['guss'], variants: [{ image: 'a.svg' }, { image: 'b.svg', light: { bright: 5, dim: 10, color: '#ff6a00', at: [10, -4] } }], animation: { effect: 'smoke', at: [0, -20] } },
        { id: 'banner', name: 'Banner', category: 'outdoor', size: [1, 1], images: ['ban.svg'], noFlip: true, wallMount: true, blocksSight: true, layer: 'roof', animation: { effect: 'sway' } },
      ],
    }),
  );
  const pack = { ...v.pack, rev: '1.0.0-abc', base: '/api/packs/testpack/files/' };
  assert.equal(M.registerPacks([pack]), 2);
  const bed = CATALOG['pack:testpack/castingBed'];
  assert.ok(bed);
  assert.equal(bed.cat, 'pack:testpack/forge');
  assert.ok(CATEGORIES['pack:testpack/forge']);
  assert.deepEqual(bed.imgs, ['/api/packs/testpack/files/a.svg?v=1.0.0-abc', '/api/packs/testpack/files/b.svg?v=1.0.0-abc']);
  assert.equal(bed.light(0), null);
  assert.deepEqual(bed.light(1), { bright: 5, dim: 10, color: '#ff6a00', flicker: false });
  assert.deepEqual(bed.lightAt, [10, -4]);
  assert.match(bed.tags, /guss/);
  const ban = CATALOG['pack:testpack/banner'];
  assert.equal(ban.layer, 'top');
  assert.equal(ban.lit, true);
  assert.equal(ban.block, true);
  assert.equal(ban.wallMount, 30);
  // Bildgröße folgt size und Skalierung
  const sp = sprite({ t: 'pack:testpack/castingBed', v: 1, s: 2 }, BIOMES.meadow, 1);
  assert.equal(sp.w, 420);
  assert.equal(sp.h, 280);
  // Belebung beim Übernehmen
  const { packAnim } = await import('../public/js/mb-render.js');
  const anim = packAnim({ objects: [{ id: 'a', t: 'pack:testpack/castingBed', x: 100, y: 100, v: 0, rot: 90 }, { id: 'b', t: 'pack:testpack/banner', x: 300, y: 50, flip: true }, { id: 'c', t: 'crate', x: 1, y: 1 }] }, BIOMES.meadow);
  assert.equal(anim.length, 2);
  assert.deepEqual(anim[0].at, [120, 100]);
  assert.equal(anim[0].fx, 'smoke');
  assert.equal(anim[1].fx, 'sway');
  assert.equal(anim[1].f, 1);
  assert.equal(anim[1].src, '/api/packs/testpack/files/ban.svg?v=1.0.0-abc');
  // Pack aus: Platzhalter statt Absturz
  M.registerPacks([]);
  assert.equal(CATALOG['pack:testpack/castingBed'], undefined);
  const scene = { objects: [{ id: 'a', t: 'pack:testpack/castingBed', x: 1, y: 1 }], uppers: [{ objects: [{ id: 'u', t: 'pack:weg/teil', x: 0, y: 0 }] }] };
  assert.equal(M.ensurePieces(scene), 2);
  assert.equal(CATALOG['pack:testpack/castingBed'].missing, true);
  assert.match(CATALOG['pack:weg/teil'].make(), /stroke-dasharray/);
  assert.equal(M.missingIn(scene.objects), 1);
  assert.deepEqual(packAnim(scene, BIOMES.meadow), []);
});

// --- Über den echten Server ---------------------------------------------------------------------------------------------

let BASE;
let server;
let dataDir;
const logs = [];
const CODE = 'PACKS-TEST';
before(async () => {
  const port = await freePort();
  BASE = `http://127.0.0.1:${port}`;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-packs-srv-'));
  server = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, SETUP_CODE: CODE, DEMO_CAMPAIGN: '0', TRUST_PROXY: '', ALLOWED_HOSTS: '', PUBLIC_URL: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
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

async function req(method, url, { body, cookie, form, headers = {} } = {}) {
  const res = await fetch(BASE + url, { method, redirect: 'manual', headers: { origin: BASE, ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers }, body: form ?? (body !== undefined ? JSON.stringify(body) : undefined) });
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
const zipForm = (buf, force = false) => {
  const fd = new FormData();
  if (force) fd.append('force', '1');
  fd.append('file', new Blob([buf]), 'pack.zip');
  return fd;
};

test('Server: Installieren, An/Aus, Bilder mit sicheren Kopfzeilen, Entfernen – Rechte für Spielleitung, Admin und Anzeige', async () => {
  const setup = await req('POST', '/api/auth/setup', { body: { code: CODE, name: 'Admin', password: 'geheim123' } });
  assert.equal(setup.status, 200, setup.buf.toString());
  const admin = setup.cookie;
  assert.equal((await req('POST', '/api/users', { cookie: admin, body: { name: 'Leitung', password: 'passwort1', role: 'dm' } })).status, 201);
  const dm = (await req('POST', '/api/auth/login', { body: { name: 'Leitung', password: 'passwort1' } })).cookie;
  const start = await req('POST', '/api/auth/pair/start', { body: {} });
  assert.equal((await req('POST', '/api/auth/pair/approve', { cookie: admin, body: { code: start.json.code, name: 'TV' } })).status, 200);
  const device = (await req('POST', '/api/auth/pair/poll', { body: { pairId: start.json.pairId } })).cookie;
  assert.ok(dm && device);

  // Fremde und Anzeigegeräte dürfen weder installieren noch verwalten noch die Liste lesen
  for (const who of [null, device]) {
    assert.ok([401, 403].includes((await req('POST', '/api/packs', { cookie: who, form: zipForm(zipOf(packJson())) })).status));
    assert.ok([401, 403].includes((await req('GET', '/api/packs', { cookie: who })).status));
    assert.ok([401, 403].includes((await req('GET', '/api/packs/active', { cookie: who })).status));
  }
  // Spielleitung installiert
  const inst = await req('POST', '/api/packs', { cookie: dm, form: zipForm(zipOf(packJson())) });
  assert.equal(inst.status, 201, inst.buf.toString());
  assert.equal(inst.json.pack.version, '1.0.0');
  // Fehlerliste, übersetzt
  const bad = await req('POST', '/api/packs', { cookie: dm, headers: { 'x-lang': 'en' }, form: zipForm(zipOf({ ...packJson(), id: 'bad' }, { 'brazier.png': PNG })) });
  assert.equal(bad.status, 400);
  assert.deepEqual(bad.json.errors, ['Piece crate: image img/crate.svg is missing.']);
  // Spielleitung aktualisiert ihr Pack; ältere Version: nachfragen, erzwingen darf nur ein Admin
  assert.equal((await req('POST', '/api/packs', { cookie: dm, form: zipForm(zipOf({ ...packJson(), version: '1.2.0' })) })).json.previous, '1.0.0');
  const down = await req('POST', '/api/packs', { cookie: dm, form: zipForm(zipOf(packJson())) });
  assert.equal(down.status, 409);
  assert.equal(down.json.code, 'downgrade');
  const forced = await req('POST', '/api/packs', { cookie: dm, form: zipForm(zipOf(packJson()), true) });
  assert.equal(forced.status, 409);
  assert.equal(forced.json.canForce, false);
  assert.equal((await req('POST', '/api/packs', { cookie: admin, form: zipForm(zipOf(packJson()), true) })).status, 200);
  // jetzt ein Admin-Pack: Spielleitung darf es weder ersetzen noch schalten noch löschen
  const take = await req('POST', '/api/packs', { cookie: dm, form: zipForm(zipOf({ ...packJson(), version: '9.0.0' })) });
  assert.equal(take.status, 403);
  assert.equal(take.json.code, 'admin');
  assert.equal((await req('PUT', '/api/packs/testpack', { cookie: dm, body: { enabled: false } })).status, 403);
  assert.equal((await req('DELETE', '/api/packs/testpack', { cookie: dm })).status, 403);
  assert.equal((await req('GET', '/api/packs', { cookie: dm })).json.packs.find((x) => x.id === 'testpack').adminOnly, true);

  const list = await req('GET', '/api/packs', { cookie: dm });
  const p = list.json.packs.find((x) => x.id === 'testpack');
  assert.equal(p.pieces, 2);
  const url = p.preview[0].url;
  assert.match(url, /^\/api\/packs\/testpack\/files\/img\/crate\.svg\?v=1\.0\.0-[0-9a-f]+$/);
  // Bilder: Anzeigegerät darf lesen; SVG nur in der Sandbox, nosniff, Zwischenspeichern mit Stand
  for (const who of [dm, device]) {
    const img = await req('GET', url, { cookie: who });
    assert.equal(img.status, 200);
    assert.equal(img.headers.get('content-type'), 'image/svg+xml');
    assert.equal(img.headers.get('x-content-type-options'), 'nosniff');
    assert.match(img.headers.get('content-security-policy'), /sandbox/);
    assert.match(img.headers.get('cache-control'), /immutable/);
  }
  assert.equal((await req('GET', '/api/packs/testpack/files/img/crate.svg', { cookie: dm })).headers.get('cache-control'), 'no-cache');
  assert.equal((await req('GET', '/api/packs/testpack/files/brazier.png', { cookie: device })).headers.get('content-type'), 'image/png');
  for (const evil of ['/api/packs/testpack/files/..%2Fpack.json', '/api/packs/testpack/files/pack.json', '/api/packs/testpack/files/x/../../packs.json', '/api/packs/nope/files/a.svg']) assert.equal((await req('GET', evil, { cookie: dm })).status, 404, evil);
  assert.equal((await req('GET', url)).status, 401);
  // Anzeigegerät darf nicht schalten oder löschen
  assert.ok([401, 403].includes((await req('PUT', '/api/packs/testpack', { cookie: device, body: { enabled: false } })).status));
  assert.ok([401, 403].includes((await req('DELETE', '/api/packs/testpack', { cookie: device })).status));
  // An/Aus (Admin-Pack: Admin)
  assert.equal((await req('PUT', '/api/packs/testpack', { cookie: admin, body: { enabled: false } })).json.enabled, false);
  assert.equal((await req('GET', '/api/packs/active', { cookie: dm })).json.packs.length, 0);
  assert.equal((await req('PUT', '/api/packs/testpack', { cookie: admin, body: { enabled: true } })).json.enabled, true);
  assert.equal((await req('GET', '/api/packs/active', { cookie: admin })).json.packs[0].pieces.length, 2);
  // eigenes Teil
  const fd = new FormData();
  fd.append('name', 'Mein Teil');
  fd.append('category', 'goods');
  fd.append('image', new Blob([SVG]), 'teil.svg');
  const own = await req('POST', '/api/packs/eigene/pieces', { cookie: dm, form: fd });
  assert.equal(own.status, 201, own.buf.toString());
  assert.equal(own.json.pack.id, 'eigene');
  const fd2 = new FormData();
  fd2.append('image', new Blob([SVG]), 'teil.svg');
  assert.ok([401, 403].includes((await req('POST', '/api/packs/eigene/pieces', { cookie: device, form: fd2 })).status));
  // Entfernen
  assert.equal((await req('DELETE', '/api/packs/testpack', { cookie: admin })).status, 204);
  assert.equal((await req('GET', url, { cookie: dm })).status, 404);
  assert.equal((await req('DELETE', '/api/packs/testpack', { cookie: dm })).status, 404);
});
