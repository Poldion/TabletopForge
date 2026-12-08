// Verzeichnis der Kartengeneratoren: Eckdaten lesen (auch unsaubere Angaben eines Sprachmodells), Kartenart aus
// verwandten Wörtern, und die Beleuchtung, die der Kartenbauer beim Übernehmen von selbst setzt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GENERATORS, genParams, genAlias, genKind, genSchemaText } from '../public/js/gen/index.js';
import { autoLight, LIGHT_START } from '../public/js/mb-geom.js';

test('genParams: Voreinstellungen, Grenzen, Zahlen als Text, unsaubere Werte fallen auf die Voreinstellung', () => {
  for (const k of Object.keys(GENERATORS)) {
    const d = genParams(k, {});
    for (const p of GENERATORS[k].params) assert.deepEqual(d[p.key], p.def, `${k}.${p.key}`);
    assert.deepEqual(genParams(k, undefined), d);
  }
  const s = (v) => genParams('settlement', v);
  assert.equal(s({ wealth: 0 }).wealth, 0);
  assert.equal(s({ wealth: '0.5' }).wealth, 0.5);
  assert.equal(s({ wealth: 7 }).wealth, 1);
  assert.equal(s({ roads: -3 }).roads, 2);
  // keine Zahl: Voreinstellung statt 0
  for (const bad of [[], ' ', '', null, true, false, {}, 'viel']) assert.equal(s({ wealth: bad }).wealth, 0.6, JSON.stringify(bad));
  assert.equal(s({ size: 'LARGE' }).size, 'large');
  assert.equal(s({ size: 'riesig' }).size, 'medium');
  assert.equal(s({ name: 'Burg: Nord' }).name, 'Burg: Nord');
  // Umgebung ist für die KI da (verdeckt im Dialog)
  assert.equal(s({ biome: 'desert' }).biome, 'desert');
  assert.equal(s({ biome: 'mars' }).biome, 'meadow');
  assert.ok(GENERATORS.settlement.params.find((p) => p.key === 'biome').hidden);
  // Glanzstücke: Liste oder einzelner Text, ohne Doppelte und Unbekannte, höchstens drei
  const d = (v) => genParams('dungeon', { set_pieces: v }).set_pieces;
  assert.deepEqual(d('chasm_bridge'), ['chasm_bridge']);
  assert.deepEqual(d(['Chasm_Bridge', 'chasm_bridge', 'nope']), ['chasm_bridge']);
  assert.equal(d(['chasm_bridge', 'pillared_hall', 'cistern', 'forge']).length, 3);
  assert.deepEqual(d(42), []);
});

test('genAlias: Kennung, verwandte Wörter mit Voreinstellungen, Namen einer Art', () => {
  assert.deepEqual(genAlias('Dungeon'), { kind: 'dungeon', preset: {} });
  assert.deepEqual(genAlias('village'), { kind: 'settlement', preset: { size: 'village' } });
  assert.deepEqual(genAlias('camp'), { kind: 'outdoor', preset: { archetype: 'camp' } });
  assert.deepEqual(genAlias('Dock tavern'), { kind: 'building', preset: { archetype: 'dock_tavern' } });
  assert.deepEqual(genAlias('mine'), { kind: 'dungeon', preset: { archetype: 'mine' } });
  assert.deepEqual(genAlias('lava-tube'), { kind: 'cave', preset: { pattern: 'lava_tube' } });
  assert.equal(genAlias('castle').kind, 'castle');
  assert.deepEqual(genAlias('keep'), { kind: 'castle', preset: { plan: 'keep' } });
  assert.deepEqual(genAlias('lighthouse'), { kind: 'tower', preset: { type: 'lighthouse' } });
  assert.equal(genKind('tomb'), 'crypt');
  for (const bad of ['', null, undefined, 'spaceship', 42, {}]) assert.equal(genAlias(bad), null, String(bad));
  // jede Voreinstellung ist ein gültiger Wert ihrer Eckdaten
  for (const w of ['village', 'hamlet', 'city', 'castle', 'church', 'blacksmith', 'farm', 'outpost', 'catacombs', 'grotto', 'forest', 'ambush', 'ford', 'crossing', 'pass']) {
    const a = genAlias(w);
    assert.ok(a, w);
    const p = genParams(a.kind, a.preset);
    for (const [k, v] of Object.entries(a.preset)) assert.equal(p[k], v, `${w}: ${k}`);
  }
  assert.ok(genSchemaText().includes('"settlement"'));
});

test('autoLight: neue Karte wird gesetzt, von Hand gesetzte Beleuchtung bleibt, von selbst gesetzte folgt', () => {
  const night = { enabled: true, ambient: 0.2 };
  const day = { enabled: false };
  // erstes Übernehmen mit Startwert oder ohne Beleuchtung: setzen, mit Signatur
  const a = autoLight({ ...LIGHT_START }, night, true);
  assert.equal(a.enabled, true);
  assert.equal(a.ambient, 0.2);
  assert.ok(a.auto);
  assert.ok(autoLight(undefined, day, true).auto);
  // vor dem ersten Übernehmen von Hand gesetzt: bleibt
  assert.equal(autoLight({ enabled: true, ambient: 0.4 }, day, true), null);
  // später: von selbst gesetzt und unverändert → folgt (Nacht → Tag)
  const b = autoLight(a, day, false);
  assert.equal(b.enabled, false);
  assert.ok(b.auto);
  // nichts zu ändern
  assert.equal(autoLight(a, night, false), null);
  // im Spiel geändert (Signatur passt nicht mehr) → bleibt
  assert.equal(autoLight({ ...a, ambient: 0.35 }, day, false), null);
  // alte Karte ohne Signatur → bleibt
  assert.equal(autoLight({ enabled: false, ambient: 0.15 }, night, false), null);
  assert.equal(autoLight(undefined, night, false), null);
});
