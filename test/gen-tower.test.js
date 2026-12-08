// Generator „tower“: gleicher Startwert ergibt denselben Turm, Größen in den Grenzen, jede Etage erreichbar, Treppen
// und Löcher mit Gegenstück, Wendeltreppe auf jeder Etage an derselben Stelle, zweiter Weg, Dach nach Art, schnell.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../public/js/gen/tower.js';
import { reach, inMasonry } from '../public/js/gen/castle-check.js';
import { cleanScene } from '../public/js/mb-geom.js';
import { genParams } from '../public/js/gen/index.js';

const TYPES = ['wizard', 'watch', 'lighthouse', 'bell', 'mill'];
const run = (params, seed = 1) => {
  let n = 0;
  return generate(genParams('tower', params), { seed, uid: () => `t${(n++).toString(36)}`, size: () => [70, 70], known: () => true }).scene;
};

test('Turm: gleicher Startwert ergibt dieselbe Szene, anderer eine andere', () => {
  for (const type of TYPES) {
    const a = JSON.stringify(run({ type }, 3));
    assert.equal(a, JSON.stringify(run({ type }, 3)), type);
    assert.notEqual(a, JSON.stringify(run({ type }, 4)), type);
  }
});

test('Turm: jede Art, Form, Größe und jeder Zustand ergibt eine gültige, spielbare Karte', () => {
  let slowest = 0;
  for (const type of TYPES) {
    for (const size of ['S', 'M', 'L']) {
      for (const state of ['intact', 'inhabited', 'abandoned', 'ruined']) {
        for (const seed of [1, 2]) {
          const params = { type, size, state, shape: ['auto', 'round', 'square'][seed % 3], floors: 3 + ((seed + size.length) % 3), below: ['none', 'cellar', 'dungeon'][(seed + state.length) % 3], site: ['auto', 'open', 'yard', 'coast'][(seed * 3 + type.length) % 4] };
          const tag = `${type}/${size}/${state}/${seed}`;
          const t0 = performance.now();
          const scene = run(params, seed);
          slowest = Math.max(slowest, performance.now() - t0);
          assert.ok(scene.cols <= 30 && scene.rows <= 30, `${tag}: ${scene.cols}×${scene.rows}`);
          const clean = cleanScene(scene);
          assert.equal((clean.uppers || []).length, (scene.uppers || []).length, `${tag}: leeres Stockwerk`);
          assert.ok((scene.uppers || []).length >= 1 && (scene.uppers || []).length <= 4, tag);
          const r = reach(scene);
          assert.deepEqual(r.missing.map((m) => `${m.f}:${m.room.id}`), [], `${tag}: Räume ohne Zugang`);
          assert.deepEqual(r.orphans.map((q) => `${q.f}:${q.o.t}`), [], `${tag}: Treppe ohne Gegenstück`);
          assert.deepEqual(inMasonry(scene).map((q) => `${q.f}:${q.o.t}`), [], `${tag}: Gegenstand im Mauerwerk`);
          // Turm mit massiver Mauer
          assert.ok(scene.rooms.some((q) => q.thick > 0), tag);
        }
      }
    }
  }
  assert.ok(slowest < 1000, `zu langsam: ${Math.round(slowest)} ms`);
});

test('Turm: Wendeltreppe an derselben Stelle, zweiter Weg, Dach nach Art', () => {
  for (const type of TYPES) {
    const scene = run({ type, size: 'M', floors: 5, below: 'cellar' }, 6);
    const floors = [scene, ...scene.uppers, ...(scene.lowers || [])];
    if (type === 'wizard' || type === 'watch') {
      const sp = floors.map((f) => f.objects.find((o) => o.t === 'spiral'));
      assert.ok(sp.every(Boolean), `${type}: Wendeltreppe auf jeder Etage`);
      assert.ok(sp.every((o) => o.x === sp[0].x && o.y === sp[0].y), `${type}: Wendeltreppe an derselben Stelle`);
    }
    // zweiter Weg: Luken, Leiter oder (Wachturm) die Außentreppe, (Zauberturm) Teleportkreise
    const second = { wizard: 'glyph', watch: 'ladder', lighthouse: 'trapdoor', bell: 'hatch', mill: 'trapdoor' }[type];
    assert.ok(scene.uppers.some((f) => f.objects.some((o) => o.t === second)), `${type}: zweiter Weg`);
    const top = scene.uppers.at(-1);
    if (type === 'lighthouse') assert.ok(top.objects.some((o) => o.t === 'lighthouseLamp'), 'Laterne');
    if (type === 'watch') assert.ok(top.rooms.some((q) => q.wall === 'rail' && q.cren) && top.objects.some((o) => o.t === 'beacon'), 'Plattform mit Leuchtfeuer');
    if (type === 'mill') assert.ok(top.objects.some((o) => o.t === 'millSails'), 'Flügel');
    if (type === 'bell') assert.ok(scene.uppers.some((f) => f.objects.some((o) => o.t === 'bellFrame')), 'Glockenstuhl');
    // Höhen in den Beschriftungen
    assert.ok(scene.uppers[0].labels.some((l) => /ft/.test(l.text)), type);
  }
  // Wachturm: Eingang im ersten Stock über eine Außentreppe, unten keine Tür nach draußen
  const watch = run({ type: 'watch', size: 'M' }, 2);
  assert.ok(!watch.openings.some((o) => o.k === 'door'), 'Wachturm ohne Tür im Erdgeschoss');
  assert.ok(watch.objects.some((o) => o.t === 'stairsWood') && watch.uppers[0].openings.some((o) => o.k === 'door'));
  // verfallen: weniger Etagen, eingebrochene Böden mit Schutt darunter
  const ruin = run({ type: 'wizard', size: 'L', floors: 5, state: 'ruined' }, 9);
  assert.ok(ruin.uppers.length < 4);
  const holes = ruin.uppers.flatMap((f) => f.objects.filter((o) => o.t === 'floorHole'));
  assert.ok(holes.length >= 1);
});
