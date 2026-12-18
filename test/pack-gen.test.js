// Asset-Packs Phase 2: Kartengeneratoren in Packs. Schema der Generatoren (gültig/ungültig), Prüfung des Ergebnisses
// (shared/gen-result.js: Grenzen, unbekannte Teile, Unsinn), die Sandbox (/js/pack-sandbox.js: Aufbau, Sperren,
// Schnittstelle – hier in node:vm statt im Worker; der echte Worker wird im Browser geprüft), das Beispiel-Pack
// „Hüttenstadt“ und der Server (Generator-Packs nur für Admins, Skript-Route nur für genannte .js-Dateien).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { freePort } from './free-port.js';

const unitDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-pgen-unit-'));
process.env.DATA_DIR = unitDir;
const S = await import('../shared/pack-schema.js');
const G = await import('../shared/gen-result.js');
const SB = await import('../server/pack-sandbox.js');
const { crc32js } = await import('../server/backup.js');
const en = (await import('../public/i18n/en.js')).default;
const { translate } = await import('../server/i18n.js');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXAMPLE = path.join(ROOT, 'examples/packs/huettenstadt');

after(() => fs.rmSync(unitDir, { recursive: true, force: true }));

const gen = (g = {}) => ({ id: 'quarter', apiVersion: 1, name: { de: 'Viertel', en: 'Quarter' }, script: 'gen/quarter.js', ...g });
const packWith = (gens, extra = {}) => ({ id: 'genpack', name: 'Genpack', version: '1.0.0', author: 'Pold', generators: gens, ...extra });

// --- Schema ---------------------------------------------------------------------------------------------------------------

test('Schema: Generatoren werden normalisiert (Eckdaten mit Vorgaben, uses), reines Generator-Pack ohne Teile', () => {
  const v = S.validatePack(
    packWith([
      gen({
        description: 'Gasse mit Häusern',
        uses: ['anvil', 'pack:huettenstadt/blastFurnace', 'anvil'],
        params: [
          { id: 'size', type: 'select', label: { de: 'Größe', en: 'Size' }, options: [{ value: 'S', label: 'Klein' }, { value: 'M', label: 'Mittel' }], default: 'M' },
          { id: 'forges', type: 'number', label: 'Schmieden', min: 1, max: 4 },
          { id: 'night', type: 'bool', label: 'Nacht' },
          { id: 'name', type: 'text', label: 'Name', default: 'Eisengasse' },
        ],
      }),
    ]),
    { allowGenerators: true },
  );
  assert.equal(v.ok, true, v.errors.join('\n'));
  const g = v.pack.generators[0];
  assert.deepEqual(g.name, { de: 'Viertel', en: 'Quarter' });
  assert.deepEqual(g.description, { de: 'Gasse mit Häusern', en: 'Gasse mit Häusern' });
  assert.deepEqual(g.uses, ['anvil', 'pack:huettenstadt/blastFurnace']);
  assert.deepEqual(g.params.map((p) => p.default), ['M', 1, false, 'Eisengasse']);
  assert.equal(g.params[1].step, 1);
  assert.deepEqual(v.pack.pieces, []);
  assert.deepEqual(v.scripts, [{ gen: 'quarter', file: 'gen/quarter.js' }]);
  // Normalform ist wieder gültig
  const again = S.validatePack(v.pack, { allowGenerators: true });
  assert.equal(again.ok, true, again.errors.join('\n'));
  assert.deepEqual(again.pack, v.pack);
  // Werte für einen Lauf: unbekannt → Vorgabe, Zahlen begrenzt, Text gekürzt
  assert.deepEqual(S.genValues(g.params, { size: 'XL', forges: '9', night: 'true', name: 'x'.repeat(99) }), { size: 'M', forges: 4, night: true, name: 'x'.repeat(60) });
  assert.deepEqual(S.genValues(g.params, { __proto__: { size: 'S' } }), { size: 'M', forges: 1, night: false, name: 'Eisengasse' });
});

test('Schema: ungültige Generatoren liefern genaue Meldungen; ohne Freigabe sind Generatoren verboten', () => {
  const check = (raw, msg) => {
    const v = S.validatePack(raw, { allowGenerators: true });
    assert.equal(v.ok, false);
    assert.ok(v.errors.includes(msg), `erwartet: ${msg}\nbekommen: ${v.errors.join('\n')}`);
  };
  assert.deepEqual(S.validatePack(packWith([gen()])).errors.slice(0, 1), ['Dieses Pack enthält Kartengeneratoren (Programmcode) – nur Admins dürfen es installieren.']);
  check(packWith({}), 'pack.json: generators muss eine Liste sein (höchstens 20).');
  check(packWith([gen({ script: '../evil.js' })]), 'Generator quarter: script fehlt oder ist ungültig – ein .js-Pfad im Pack ohne Sonderzeichen.');
  check(packWith([gen({ script: 'gen/x.mjs' })]), 'Generator quarter: script fehlt oder ist ungültig – ein .js-Pfad im Pack ohne Sonderzeichen.');
  check(packWith([gen({ apiVersion: 2 })]), 'Generator quarter: apiVersion 2 wird nicht unterstützt (diese Version kennt 1) – bitte Tabletop Forge aktualisieren.');
  check(packWith([gen({ apiVersion: undefined })]), 'Generator quarter: apiVersion – wird nicht unterstützt (diese Version kennt 1) – bitte Tabletop Forge aktualisieren.');
  check(packWith([gen(), gen()]), 'Generator quarter: Kennung doppelt.');
  check(packWith([gen({ code: 'x' })]), 'Generator quarter: unbekanntes Feld „code“.');
  check(packWith([gen({ uses: ['<script>'] })]), 'Generator quarter: uses muss eine Liste von Teile-Kennungen sein (höchstens 300).');
  check(packWith([gen({ params: [{ id: '__proto__', type: 'text', label: 'x' }] })]), 'Generator quarter, Eckdate 1: Kennung (id) fehlt oder ist ungültig – Buchstabe zuerst, dann Buchstaben, Ziffern und _, höchstens 30 Zeichen.');
  check(packWith([gen({ params: [{ id: 'a', type: 'color', label: 'x' }] })]), 'Generator quarter, Eckdate a: type muss select, number, bool oder text sein.');
  check(packWith([gen({ params: [{ id: 'a', type: 'select', label: 'x', options: [] }] })]), 'Generator quarter, Eckdate a: options muss eine Liste von 1 bis 30 Einträgen { value, label } sein.');
  check(packWith([gen({ params: [{ id: 'a', type: 'select', label: 'x', options: [{ value: 'b', label: 'B' }], default: 'c' }] })]), 'Generator quarter, Eckdate a: default passt nicht zum Typ bzw. zur Auswahl.');
  check(packWith([gen({ params: [{ id: 'a', type: 'select', label: 'x', options: [{ value: '<b>', label: 'B' }] }] })]), 'Generator quarter, Eckdate a: Auswahl 1 ist ungültig – value (Kennung oder Zahl) und label.');
  check(packWith([gen({ params: [{ id: 'a', type: 'number', label: 'x', min: 5, max: 1 }] })]), 'Generator quarter, Eckdate a: min, max und step müssen Zahlen sein (min < max, step > 0).');
  check(packWith([gen({ params: [{ id: 'a', type: 'number', label: 'x', min: 1, max: 5, default: 9 }] })]), 'Generator quarter, Eckdate a: default passt nicht zum Typ bzw. zur Auswahl.');
  check(packWith([gen({ params: [{ id: 'a', type: 'bool', label: 'x', min: 1 }] })]), 'Generator quarter, Eckdate a: unbekanntes Feld „min/max/step“.');
  check(packWith([gen({ params: [{ id: 'a', type: 'text', label: 'x' }, { id: 'a', type: 'text', label: 'y' }] })]), 'Generator quarter: Eckdate a doppelt.');
  check(packWith([gen({ params: [{ id: 'a', type: 'text' }] })]), 'Generator quarter, Eckdate a: label fehlt oder ist zu lang (höchstens 60 Zeichen).');
  check(packWith([]), 'pack.json: Teile (pieces) fehlen – mindestens ein Teil oder ein Generator.');
  assert.equal(S.isPackScript('gen/a.js'), true);
  for (const bad of ['a.JS.svg', '../a.js', 'gen/../a.js', '/a.js', 'a b.js', '.a.js']) assert.equal(S.isPackScript(bad), false, bad);
});

test('Meldungen: jede Generator- und Ergebnis-Meldung hat eine englische Fassung', () => {
  for (const m of [...Object.values(S.MSG), ...Object.values(G.RESULT_MSG)]) assert.ok(m in en, `fehlt in en.js: ${m}`);
  assert.equal(translate('Generator smithy, Eckdate size: type muss select, number, bool oder text sein.', 'en'), 'Generator smithy, setting size: type must be select, number, bool or text.');
  assert.equal(translate('3 unbekannte Teile ausgelassen (dragon, ufo).', 'en'), '3 unknown pieces left out (dragon, ufo).');
});

test('Ergebnis-Biome und -Böden passen zum Katalog', async () => {
  const { BIOMES } = await import('../public/js/mb-assets.js');
  assert.deepEqual([...G.BIOMES].sort(), Object.keys(BIOMES).filter((k) => !['region', 'parchment', 'regionArt'].includes(k)).sort());
});

// --- Ergebnis prüfen ---------------------------------------------------------------------------------------------------

const known = (t) => ['anvil', 'barrel', 'pack:huettenstadt/blastFurnace'].includes(t);
const base = (scene = {}, extra = {}) => ({ scene: { cols: 20, rows: 14, biome: 'town', objects: [{ id: 'a', t: 'anvil', x: 100, y: 100 }], ...scene }, ...extra });

test('Ergebnis: gültige Szene bleibt erhalten, Verweise und Themen werden zugeordnet', () => {
  const r = G.checkGenResult(
    JSON.stringify(
      base(
        {
          time: 'night',
          rooms: [{ id: 'r1', k: 'rect', x: 70, y: 70, w: 350, h: 280, floor: 'stone', timber: true }, { id: 'r2', k: 'circle', cx: 800, cy: 400, r: 140 }],
          walls: [{ id: 'w1', x1: 0, y1: 0, x2: 700, y2: 0, kind: 'stone', thick: 30 }],
          openings: [{ id: 'd1', k: 'door', x: 210, y: 350, a: 0, w: 70, locked: true }],
          objects: [{ id: 'o1', t: 'anvil', x: 200, y: 200, rot: 450, s: 1.2, v: 3, theme: 'r1' }, { id: 'o2', t: 'pack:huettenstadt/blastFurnace', x: 500, y: 300, fill: 'f1' }],
          fills: [{ id: 'f1', kind: 'trees', shape: { k: 'rect', x: 0, y: 0, w: 300, h: 300 }, density: 9 }],
          roads: [{ k: 'brush', r: 80, pts: [[0, 500], [1400, 500]] }],
          grounds: [{ k: 'brush', g: 'ash', r: 100, pts: [[300, 300]] }],
          labels: [{ id: 'l1', x: 100, y: 100, text: 'Schmiedegasse', size: 'l', kind: 'area', tone: 'ink' }],
          uppers: [{ rooms: [{ id: 'u1', x: 70, y: 70, w: 140, h: 140 }], objects: [{ t: 'barrel', x: 100, y: 100 }] }],
        },
        { rooms: [{ id: 'r1', theme: 'smithy' }, { id: 'nope', theme: 'tavern' }] },
      ),
    ),
    { known },
  );
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.warnings, []);
  const s = r.scene;
  assert.equal(s.cols, 20);
  assert.equal(s.time, 'night');
  assert.equal(s.rooms[0].floor, 'stone');
  assert.equal(s.rooms[0].timber, true);
  assert.equal(s.rooms[1].k, 'circle');
  assert.equal(s.objects[0].rot, 90);
  assert.equal(s.objects[0].theme, 'r1');
  assert.equal(s.objects[1].fill, 'f1');
  assert.equal(s.fills[0].density, 3);
  assert.equal(s.grounds[0].g, 'ash');
  assert.equal(s.uppers.length, 1);
  assert.ok(s.uppers[0].objects[0].id, 'fehlende Kennung wird vergeben');
  assert.deepEqual(r.rooms, [{ id: 'r1', theme: 'smithy' }]);
});

test('Ergebnis: Unsinn, Grenzen, unbekannte Teile und Markup werden abgefangen', () => {
  assert.equal(G.checkGenResult('{kaputt').error, G.RESULT_MSG.badJson);
  assert.equal(G.checkGenResult(null).error, G.RESULT_MSG.notScene);
  assert.equal(G.checkGenResult({ scene: { cols: 'x', rows: 5 } }).error, G.RESULT_MSG.notScene);
  assert.equal(G.checkGenResult({ scene: { cols: 10, rows: 10 } }).error, G.RESULT_MSG.empty);
  assert.equal(G.checkGenResult('x'.repeat(G.RESULT_LIMITS.jsonChars + 1)).error, G.RESULT_MSG.tooBig);
  const many = Array.from({ length: 7000 }, (_, i) => ({ id: 'dup', t: 'barrel', x: i % 1000, y: 10 }));
  const r = G.checkGenResult(
    base({
      cols: 500,
      rows: -0.5 + 300,
      biome: 'lava',
      scale: 'region',
      objects: [
        { t: 'dragon', x: 1, y: 1 },
        { t: 'constructor', x: 1, y: 1 },
        { t: '__proto__', x: 1, y: 1 },
        { t: 'anvil', x: NaN, y: 1 },
        { t: 'anvil', x: 1e12, y: 1 },
        { t: 'anvil', x: 5, y: 5, s: 500, v: -7.5, onclick: 'alert(1)', html: '<b>x</b>' },
        ...many,
      ],
      rooms: [{ id: 'r', x: Infinity, y: 0, w: 1, h: 1 }, { id: 'r', k: 'hull', x: 0, y: 0 }, { id: 'ok', x: 0, y: 0, w: 140, h: 140, floor: 'lava' }],
      walls: [{ x1: 0, y1: 0, x2: 1, y2: 'a' }],
      openings: [{ k: 'portal', x: 1, y: 1 }],
      labels: [{ x: 10, y: 10, text: '<img src=x onerror=alert(1)>Tor‮\u0000' }, { x: 10, y: 10, text: '' }],
      fills: [{ kind: 'lava', shape: { k: 'rect', x: 0, y: 0, w: 10, h: 10 } }],
      grounds: [{ k: 'brush', g: 'lava', pts: [[1, 1]] }],
      uppers: Array.from({ length: 9 }, () => ({ objects: [{ t: 'anvil', x: 1, y: 1 }] })),
      __proto__: { polluted: true },
    }),
    { known },
  );
  assert.equal(r.ok, true, r.error);
  const s = r.scene;
  assert.equal(s.cols, 80);
  assert.ok(s.cols * s.rows <= 3600);
  assert.equal(s.biome, 'meadow');
  assert.equal(s.scale, undefined);
  assert.equal(s.objects.length, G.RESULT_LIMITS.objectsPerFloor - 6 + 1);
  const anvil = s.objects.find((o) => o.t === 'anvil');
  assert.deepEqual(Object.keys(anvil).sort(), ['id', 's', 't', 'v', 'x', 'y']);
  assert.equal(anvil.s, 10);
  assert.equal(new Set(s.objects.map((o) => o.id)).size, s.objects.length, 'Kennungen eindeutig');
  assert.deepEqual(s.rooms.map((x) => [x.id, x.floor]), [['ok', undefined]]);
  assert.equal(s.walls.length, 0);
  assert.equal(s.openings.length, 0);
  assert.deepEqual(s.labels.map((l) => l.text), ['img src=x onerror=alert(1)Tor']);
  assert.equal(s.fills.length, 0);
  assert.equal(s.grounds.length, 0);
  assert.equal(s.uppers.length, 4);
  assert.equal({}.polluted, undefined);
  assert.match(r.warnings[0], /^3 unbekannte Teile ausgelassen \(dragon, constructor, __proto__\)\.$/);
  assert.match(r.warnings[1], /^Zu viele Elemente – \d+ ausgelassen\.$/);
});

// --- Sandbox -----------------------------------------------------------------------------------------------------------

test('Sandbox: Module werden zu Objekten, das Worker-Skript lässt sich bauen', () => {
  assert.throws(() => SB.moduleToIife("import { a } from './x.js';"), /unknown import/);
  assert.throws(() => SB.moduleToIife("import x from './y.js';"), /unsupported/);
  const mod = vm.runInNewContext(`(${SB.moduleToIife("import { a as b } from './x.js';\nexport const c = b + 1;\nexport function d() { return c; }\nconst e = 5;\nexport { e };", { './x.js': 'X' })})`, { X: { a: 1 } });
  assert.equal(mod.c, 2);
  assert.equal(mod.d(), 2);
  assert.equal(mod.e, 5);
  const src = SB.sandboxSource();
  assert.match(src, /const GEOM = /);
  assert.doesNotMatch(src, /^\s*(import|export)\b/m);
  new vm.Script(src); // Syntax gültig
  assert.match(SB.SANDBOX_WORKER_CSP, /default-src 'none'/);
  assert.match(SB.SANDBOX_WORKER_CSP, /script-src blob:/);
  assert.doesNotMatch(SB.SANDBOX_WORKER_CSP, /'self'|'unsafe-eval'/);
});

/**
 * Worker in node:vm nachstellen: self mit Netz-Funktionen auf dem Prototyp (wie WorkerGlobalScope), import(blob:)
 * durch eine Übersetzung „export function generate“ → Rückgabe ersetzt. Liefert { msg, self, proto }.
 */
async function runSandbox(code, input) {
  const src = SB.sandboxSource().replace('const mod = await import(url);', 'const mod = await self.__testImport(url);');
  assert.notEqual(src, SB.sandboxSource());
  const blobs = new Map();
  const posted = [];
  const proto = { fetch: () => 'net', XMLHttpRequest: class {}, WebSocket: class {}, importScripts: () => {}, indexedDB: {}, caches: {}, Worker: class {}, postMessage: (m) => posted.push(m) };
  const self = Object.create(proto);
  self.navigator = Object.create({ storage: {}, locks: {} });
  self.__testImport = async (url) => {
    const text = blobs.get(url).replace(/^export\s+function\s+generate/m, 'function generate');
    return new Function(`${text}\nreturn { generate: typeof generate === 'function' ? generate : undefined };`)();
  };
  class FakeBlob {
    constructor(parts) {
      this.text = parts.join('');
    }
  }
  const ctx = vm.createContext({ self, Blob: FakeBlob, URL: { createObjectURL: (b) => (blobs.set(`blob:t/${blobs.size}`, b.text), `blob:t/${blobs.size - 1}`), revokeObjectURL: () => {} }, console });
  vm.runInContext(src, ctx);
  await self.onmessage({ data: { code, input, name: 'test.js' } });
  return { msg: posted[0], posted, self, proto };
}

const examplePack = () => JSON.parse(fs.readFileSync(path.join(EXAMPLE, 'pack.json'), 'utf8'));

test('Sandbox: Sperren greifen, Fehler werden gemeldet, nur eine Nachricht', async () => {
  const { msg, posted, self, proto } = await runSandbox('export function generate(p, api) { return { scene: api.newScene(10, 10) }; }', { params: {}, seed: 5, catalog: { keys: [], sizes: {} } });
  assert.equal(msg.type, 'done', JSON.stringify(msg));
  for (const k of ['fetch', 'XMLHttpRequest', 'WebSocket', 'importScripts', 'indexedDB', 'caches', 'Worker', 'postMessage']) assert.equal(self[k], undefined, k);
  assert.equal(proto.fetch, undefined);
  assert.equal(self.navigator.storage, undefined);
  assert.equal(self.onmessage, null, 'weitere Nachrichten werden nicht angenommen');
  assert.equal(posted.length, 1);
  assert.equal(JSON.parse(msg.json).scene.cols, 10);
  const bad = await runSandbox('export function generate() { throw new Error("kaputt"); }', { params: {}, seed: 1, catalog: {} });
  assert.deepEqual([bad.msg.type, bad.msg.message], ['error', 'kaputt']);
  const none = await runSandbox('const x = 1;', { params: {}, seed: 1, catalog: {} });
  assert.equal(none.msg.message, 'Das Skript exportiert keine Funktion generate(params, api).');
  const cyc = await runSandbox('export function generate() { const a = { cols: 5, rows: 5 }; a.self = a; return a; }', { params: {}, seed: 1, catalog: {} });
  assert.equal(cyc.msg.type, 'error');
});

test('Beispiel-Pack „Hüttenstadt“: gültig, Generator baut eine prüfbare Szene mit den Pack-Teilen', async () => {
  const pj = examplePack();
  const v = S.validatePack(pj, { allowGenerators: true });
  assert.equal(v.ok, true, v.errors.join('\n'));
  for (const f of [...v.files.map((x) => x.file), ...v.scripts.map((x) => x.file)]) assert.ok(fs.existsSync(path.join(EXAMPLE, f)), f);
  const { CATALOG, BIOMES } = await import('../public/js/mb-assets.js');
  const keys = [...Object.keys(CATALOG), ...pj.pieces.map((p) => `pack:huettenstadt/${p.id}`)];
  const sizes = Object.fromEntries(pj.pieces.map((p) => [`pack:huettenstadt/${p.id}`, p.sizePx]));
  for (const t of pj.generators[0].uses) {
    assert.ok(CATALOG[t], `uses: ${t} fehlt im Katalog`);
    const m = /width="([\d.]+)" height="([\d.]+)"/.exec(CATALOG[t].make(0, BIOMES.town, 100, 0));
    if (m) sizes[t] = [Number(m[1]), Number(m[2])];
  }
  const code = fs.readFileSync(path.join(EXAMPLE, pj.generators[0].script), 'utf8');
  const { THEMES } = await import('../public/js/mb-themes.js');
  for (const [size, forges, time] of [['S', 1, 'day'], ['M', 2, 'night'], ['L', 4, 'evening']]) {
    for (const seed of [1, 77, 4242]) {
      const params = S.genValues(v.pack.generators[0].params, { size, forges, time });
      const { msg } = await runSandbox(code, { params, seed, lang: 'de', packId: 'huettenstadt', catalog: { keys, sizes } });
      assert.equal(msg.type, 'done', JSON.stringify(msg));
      const r = G.checkGenResult(msg.json, { known: (t) => keys.includes(t) });
      assert.equal(r.ok, true, r.error);
      assert.deepEqual(r.warnings, [], `${size}/${seed}`);
      const ts = r.scene.objects.map((o) => o.t);
      for (const p of ['blastFurnace', 'castingBed', 'slagHeap', 'tollBar']) assert.ok(ts.includes(`pack:huettenstadt/${p}`), `${p} fehlt (${size}/${seed})`);
      assert.equal(r.rooms.filter((x) => x.theme === 'smithy').length, forges);
      assert.ok(r.rooms.every((x) => Object.hasOwn(THEMES, x.theme)));
      assert.equal(r.scene.time, time);
      if (time !== 'day') assert.equal(r.scene.objects.find((o) => o.t === 'pack:huettenstadt/castingBed').v % 2, 1, 'abends glüht das Gussbett');
      assert.ok(r.scene.labels.some((l) => l.text === 'Schmiedegasse'));
    }
  }
  // gleicher Startwert → gleiche Karte
  const p0 = S.genValues(v.pack.generators[0].params, {});
  const a = await runSandbox(code, { params: p0, seed: 9, lang: 'en', packId: 'huettenstadt', catalog: { keys, sizes } });
  const b = await runSandbox(code, { params: p0, seed: 9, lang: 'en', packId: 'huettenstadt', catalog: { keys, sizes } });
  assert.equal(a.msg.json, b.msg.json);
  assert.ok(JSON.parse(a.msg.json).scene.labels.some((l) => l.text === "Smiths' Lane"));
});

// --- Server ------------------------------------------------------------------------------------------------------------

/** ZIP ohne Kompression (method 0). items: { name: data } */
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
function exampleZip(extra = {}) {
  const items = {};
  const walk = (rel) => {
    for (const e of fs.readdirSync(path.join(EXAMPLE, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(r);
      else items[r] = fs.readFileSync(path.join(EXAMPLE, r));
    }
  };
  walk('');
  return storedZip({ ...items, ...extra });
}

let BASE;
let server;
let dataDir;
const logs = [];
const CODE = 'PGEN-TEST';
before(async () => {
  const port = await freePort();
  BASE = `http://127.0.0.1:${port}`;
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-pgen-srv-'));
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
const zipForm = (buf) => {
  const fd = new FormData();
  fd.append('file', new Blob([buf]), 'pack.zip');
  return fd;
};

test('Server: Generator-Packs nur für Admins, Skript-Route nur für genannte .js, Sandbox mit strenger CSP', async () => {
  const setup = await req('POST', '/api/auth/setup', { body: { code: CODE, name: 'Admin', password: 'geheim123' } });
  assert.equal(setup.status, 200, setup.buf.toString());
  const admin = setup.cookie;
  assert.equal((await req('POST', '/api/users', { cookie: admin, body: { name: 'Leitung', password: 'passwort1', role: 'dm' } })).status, 201);
  const dm = (await req('POST', '/api/auth/login', { body: { name: 'Leitung', password: 'passwort1' } })).cookie;

  // Spielleitung: Generator-Pack abgelehnt (403, klare Meldung, übersetzt), Bild-Pack geht
  const denied = await req('POST', '/api/packs', { cookie: dm, headers: { 'x-lang': 'en' }, form: zipForm(exampleZip()) });
  assert.equal(denied.status, 403, denied.buf.toString());
  assert.equal(denied.json.code, 'code');
  assert.equal(translate(denied.json.error, 'en'), 'This pack contains map generators (program code) – only admins may install it.');
  const pj = examplePack();
  delete pj.generators;
  const images = pj.pieces.flatMap((p) => p.images || p.variants.map((x) => x.image));
  const imageOnly = storedZip({ 'pack.json': JSON.stringify({ ...pj, id: 'nur-bilder' }), ...Object.fromEntries(images.map((f) => [f, fs.readFileSync(path.join(EXAMPLE, f))])) });
  assert.equal((await req('POST', '/api/packs', { cookie: dm, form: zipForm(imageOnly) })).status, 201);

  // Admin: installiert, Kurzfassung nennt die Generatoren, aktive Packs liefern scriptBase
  const inst = await req('POST', '/api/packs', { cookie: admin, form: zipForm(exampleZip({ 'gen/undeclared.js': 'export function generate() {}' })) });
  assert.equal(inst.status, 201, inst.buf.toString());
  assert.deepEqual(inst.json.pack.generators.map((g) => g.id), ['smithsQuarter']);
  const active = (await req('GET', '/api/packs/active', { cookie: dm })).json.packs.find((p) => p.id === 'huettenstadt');
  assert.equal(active.scriptBase, '/api/packs/huettenstadt/scripts/');
  assert.equal(active.generators[0].script, 'gen/smiths-quarter.js');

  // Skript: nur genannt, nur Spielleitung/Admin, als Text mit nosniff
  const url = `/api/packs/huettenstadt/scripts/gen/smiths-quarter.js?v=${encodeURIComponent(active.rev)}`;
  const js = await req('GET', url, { cookie: dm });
  assert.equal(js.status, 200);
  assert.match(js.headers.get('content-type'), /^text\/plain/);
  assert.equal(js.headers.get('x-content-type-options'), 'nosniff');
  assert.match(js.headers.get('content-security-policy'), /sandbox/);
  assert.match(js.buf.toString(), /export function generate/);
  assert.equal((await req('GET', url)).status, 401);
  for (const evil of ['gen/undeclared.js', 'pack.json', 'images/toll-bar.svg', 'gen/..%2Fpack.json', 'gen/../pack.json', '..%2F..%2Fpacks.json']) assert.equal((await req('GET', `/api/packs/huettenstadt/scripts/${evil}`, { cookie: admin })).status, 404, evil);
  assert.equal((await req('GET', '/api/packs/nur-bilder/scripts/gen/smiths-quarter.js', { cookie: admin })).status, 404);
  // nicht genannte Datei liegt gar nicht erst auf dem Server
  assert.equal(fs.existsSync(path.join(dataDir, 'packs', 'huettenstadt', 'gen', 'undeclared.js')), false);

  // Admin: kaputtes Skript (kein UTF-8) wird abgelehnt
  const badScript = await req('POST', '/api/packs', { cookie: admin, form: zipForm(exampleZip({ 'gen/smiths-quarter.js': Buffer.from([0xff, 0xfe, 0x00, 0x41]) })) });
  assert.equal(badScript.status, 400);
  assert.deepEqual(badScript.json.errors, ['Skript gen/smiths-quarter.js ist keine Textdatei (UTF-8).']);

  // Sandbox-Skript: frei abrufbar, strenge CSP, kein Nachladen
  const sb = await req('GET', '/js/pack-sandbox.js');
  assert.equal(sb.status, 200);
  assert.match(sb.headers.get('content-type'), /javascript/);
  assert.equal(sb.headers.get('content-security-policy'), SB.SANDBOX_WORKER_CSP);
  assert.match(sb.buf.toString(), /const CORE = /);
});
