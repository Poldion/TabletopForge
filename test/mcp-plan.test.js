// MCP-Schnittstelle ohne Server: Katalog-Metadaten aktuell zum Katalog des Kartenbauers, Operationen auf dem Bauplan
// (Lage, Drehung, Einrichtung, Grenzen) und die schematische Vorschau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '../public/js/mb-assets.js';
import { THEMES } from '../public/js/mb-themes.js';
import { catalogWith, searchCatalog, applyOps, emptyScene, planView, OP_NAMES, PlanError } from '../server/mcp-plan.js';
import { previewPng } from '../server/mcp-preview.js';

const cat = await catalogWith([]);
const C = 70;

test('Katalog der Schnittstelle = Katalog des Kartenbauers (Kennungen, Kategorie, Licht, Größe)', () => {
  const builtin = Object.keys(CATALOG).filter((t) => !CATALOG[t].imgs).sort();
  assert.deepEqual([...cat.pieces.keys()].sort(), builtin);
  for (const [t, p] of cat.pieces) {
    assert.equal(p.cat, CATALOG[t].cat, t);
    assert.equal(p.light, !!CATALOG[t].light, t);
    assert.ok(p.w > 0 && p.h > 0, `${t} ohne Größe`);
    assert.ok(p.en && p.de, `${t} ohne Namen`);
  }
  // Stichproben gegen die gemessenen Zeichengrößen (test/gen-building.test.js)
  assert.deepEqual(cat.size('bar'), [300, 66]);
  assert.deepEqual(cat.size('tableRound'), [100, 100]);
});

test('Katalog mit Pack-Teilen und Suche', async () => {
  const packs = [{ id: 'huette', name: { de: 'Hütte', en: 'Hut' }, categories: [{ id: 'iron', name: { en: 'Iron' } }], pieces: [{ id: 'ofen', name: { de: 'Ofen', en: 'Furnace' }, category: 'iron', sizePx: [140, 70], variants: [{ image: 'a.svg' }, { image: 'b.svg' }], light: { bright: 5, dim: 5, color: '#f80' }, layer: 'normal', tags: ['hot'] }] }];
  const c2 = await catalogWith(packs);
  assert.ok(c2.known('pack:huette/ofen'));
  assert.deepEqual(c2.size('pack:huette/ofen'), [140, 70]);
  const r = searchCatalog(c2, { query: 'furnace' });
  assert.equal(r.pieces[0].id, 'pack:huette/ofen');
  assert.deepEqual(r.pieces[0].size, [2, 1]);
  assert.equal(r.pieces[0].light, true);
  assert.equal(r.pieces[0].variants, 2);
  assert.ok(searchCatalog(c2, { category: 'pack:huette/iron' }).total === 1);
  assert.deepEqual(searchCatalog(cat, { query: 'Fass' }).pieces[0].id, 'barrel');
});

const base = () => emptyScene(20, 14);

test('Räume, Trennwände, Türen per Seite, Teile an der Wand', () => {
  const { scene, results } = applyOps(
    base(),
    [
      { op: 'add_room', id: 'a', x: 2, y: 2, w: 5, h: 4 },
      { op: 'add_room', id: 'b', x: 7, y: 2, w: 3, h: 4, surface: 'stone' },
      { op: 'add_room', id: 'c', shape: 'circle', cx: 14, cy: 8, r: 2 },
      { op: 'inner_walls', kind: 'stone' },
      { op: 'add_opening', room: 'a', side: 'west', at: 1 },
      { op: 'add_opening', kind: 'gate', room: 'b', side: 'south' },
      { op: 'add_opening', room: 'c', side: 'north' },
      { op: 'place', piece: 'bed', room: 'a', against: 'north', at: 1 },
      { op: 'place', piece: 'bookshelf', room: 'a', against: 'south' },
      { op: 'place', piece: 'wallTorch', room: 'b', against: 'east' },
      { op: 'place', piece: 'altar', room: 'c', at_center: true },
    ],
    cat,
  );
  assert.deepEqual(scene.walls.map((w) => [w.x1, w.y1, w.x2, w.y2, w.kind]), [[7 * C, 2 * C, 7 * C, 6 * C, 'stone']]);
  const [d1, d2, d3] = scene.openings;
  assert.deepEqual([d1.x, d1.y, d1.a, d1.w], [2 * C, 3 * C, 1.571, 70]);
  assert.deepEqual([d2.k, d2.x, d2.y, d2.a, d2.w], ['gate', 8.5 * C, 6 * C, 0, 140]);
  assert.deepEqual([d3.x, d3.y], [14 * C, 6 * C]);
  const bed = scene.objects.find((o) => o.t === 'bed');
  assert.equal(bed.rot, undefined); // Rücken zur Nordwand = 0°
  assert.equal(bed.x, 3 * C);
  assert.ok(bed.y > 2 * C && bed.y < 4 * C);
  assert.equal(scene.objects.find((o) => o.t === 'bookshelf').rot, 180);
  const torch = scene.objects.find((o) => o.t === 'wallTorch');
  assert.equal(torch.rot, 90);
  assert.ok(torch.x < 10 * C && torch.x > 9 * C);
  assert.deepEqual([scene.objects.find((o) => o.t === 'altar').x, scene.objects.find((o) => o.t === 'altar').y], [14 * C, 8 * C]);
  assert.equal(results.length, 11);
});

test('Einrichten: Thema, eigene Liste, Leeren; Raum entfernen nimmt die Einrichtung mit', () => {
  let { scene, results } = applyOps(
    base(),
    [
      { op: 'add_room', id: 'tav', x: 1, y: 1, w: 9, h: 7, theme: 'tavern', seed: 1 },
      { op: 'add_opening', room: 'tav', side: 'south' },
      { op: 'add_room', id: 'lab', x: 11, y: 1, w: 6, h: 5 },
      { op: 'furnish_room', id: 'lab', items: [{ piece: 'desk', count: 1, at: 'wall' }, { piece: 'bookshelf', count: 2 }, { piece: 'cauldron' }], name: 'Alchemy lab', seed: 2 },
    ],
    cat,
  );
  assert.ok(results[0].furnished > 4);
  assert.ok(results[3].furnished >= 3);
  const lab = scene.rooms.find((r) => r.id === 'lab');
  assert.equal(lab.theme, 'custom');
  assert.equal(lab.themeName, 'Alchemy lab');
  // die Tür bleibt frei: kein Möbel näher als ein Feld vor der Tür (Einrichtung lief nach dem Setzen der Tür)
  const door = scene.openings[0];
  assert.ok(!scene.objects.some((o) => o.theme === 'tav' && Math.hypot(o.x - door.x, o.y - door.y) < 40), 'Tür zugestellt');
  ({ scene } = applyOps(scene, [{ op: 'furnish_room', id: 'lab', theme: '' }], cat));
  assert.ok(!scene.objects.some((o) => o.theme === 'lab'));
  ({ scene } = applyOps(scene, [{ op: 'remove', id: 'tav' }], cat));
  assert.equal(scene.objects.length, 0);
  assert.throws(() => applyOps(scene, [{ op: 'furnish_room', id: 'lab', theme: 'disco' }], cat), /theme" must be one of tavern/);
  assert.equal(Object.keys(THEMES).length, 10);
});

test('Gelände, Füllbereiche, Felder, Beschriftung, Kartengröße', () => {
  const { scene, results, warnings } = applyOps(
    base(),
    [
      { op: 'add_terrain', kind: 'water', points: [[0, 7], [20, 7]], width: 2 },
      { op: 'add_terrain', kind: 'ground', ground: 'snow', points: [[3, 3]] },
      { op: 'add_terrain', kind: 'high', level: 2, points: [[5, 5], [6, 6]] },
      { op: 'add_fill', kind: 'trees', shape: 'ellipse', cx: 15, cy: 3, rx: 3, ry: 2 },
      { op: 'add_field', points: [[1, 9], [5, 9], [5, 13], [1, 13]], crop: 'grain', border: 'hedge' },
      { op: 'add_label', text: 'Fluss <b>', x: 10, y: 6, size: 'l', kind: 'area' },
      { op: 'set_map', cols: 24, biome: 'tundra', time: 'night' },
      { op: 'remove_terrain', ref: 'water#0' },
    ],
    cat,
  );
  assert.equal(scene.water.length, 0);
  assert.equal(scene.grounds[0].g, 'snow');
  assert.equal(scene.high[0].lvl, 2);
  assert.ok(scene.high[0].pts.length > 2, 'Strich wird dicht gemacht');
  assert.equal(scene.fills[0].shape.k, 'ellipse');
  assert.equal(scene._populate, true); // leerer Füllbereich: der Kartenbauer füllt ihn
  assert.equal(scene.fields[0].crop, 'grain');
  assert.equal(scene.labels[0].text, 'Fluss b');
  assert.deepEqual([scene.cols, scene.biome, scene.time], [24, 'tundra', 'night']);
  assert.equal(results[0].ref, 'water#0');
  assert.deepEqual(warnings, []);
  assert.throws(() => applyOps(scene, [{ op: 'add_terrain', kind: 'cave', points: [[1, 1]], floor: 1 }], cat), PlanError);
});

test('Original bleibt unverändert, Fehler nennen die Operation', () => {
  const s0 = base();
  const json = JSON.stringify(s0);
  assert.throws(() => applyOps(s0, [{ op: 'add_room', x: 1, y: 1, w: 2, h: 2 }, { op: 'move', id: 'nix', dx: 1 }], cat), (e) => e instanceof PlanError && /^Operation 2 \(move\): No element with id "nix"/.test(e.message));
  assert.equal(JSON.stringify(s0), json);
  assert.ok(OP_NAMES.includes('add_room') && !OP_NAMES.some((o) => /delete/.test(o)));
});

test('Sicht auf den Plan in Feldern und Vorschau als PNG', async () => {
  const { scene } = applyOps(base(), [{ op: 'add_room', id: 'r', x: 2, y: 2, w: 4, h: 3 }, { op: 'add_opening', room: 'r', side: 'east', kind: 'window' }, { op: 'place', piece: 'chest', x: 3, y: 3, rot: 30, flip: true }], cat);
  const v = planView(scene, { id: 'm1', name: 'Test' }, cat);
  assert.deepEqual(v.rooms[0], { id: 'r', shape: 'rect', x: 2, y: 2, w: 4, h: 3, surface: 'wood' });
  assert.deepEqual(v.openings[0], { id: v.openings[0].id, kind: 'window', x: 6, y: 3.5, orientation: 'vertical' });
  assert.equal(v.objects[0].rot, 30);
  assert.equal(v.objects[0].flip, true);
  const p = await previewPng(scene, 0, cat, { scale: 20, title: 'Test' });
  assert.equal(p.png.subarray(1, 4).toString(), 'PNG');
  assert.equal(p.pxPerSquare, 20);
  assert.match(p.legend.pieces[0], /chest/);
});
