// Generator „ruin“ (public/js/gen/ruin.js): Bestimmtheit, gültige Szenen je Art und Größe, Zugänge, Deckung und die
// Anteile der Mauerklassen nach dem Verfall.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate, build, classShares, CLASSES } from '../public/js/gen/ruin.js';
import { wallV, wallSpec, ringV, ringSpec } from '../public/js/gen/ruin-code.js';

const CELL = 70;
const ARCH = ['temple', 'keep', 'village', 'stone_circle', 'monastery'];
const opts = (seed) => {
  let n = 0;
  return { seed, uid: () => `t${n++}`, size: () => [70, 70], known: () => true, mod: {} };
};
const params = (p = {}) => ({ archetype: 'temple', size: 'M', decay: 0.6, biome: 'meadow', inhabitants: 'none', set_pieces: [], ...p });

const finite = (v) => typeof v === 'number' && Number.isFinite(v);
function assertValid(scene, label) {
  const W = scene.cols * CELL;
  const H = scene.rows * CELL;
  assert.ok(scene.cols <= 80 && scene.rows <= 80 && scene.cols * scene.rows <= 3600, `${label}: Größe`);
  const ids = new Set();
  for (const o of scene.objects) {
    assert.ok(finite(o.x) && finite(o.y) && finite(o.rot) && finite(o.s) && finite(o.v), `${label}: Zahl bei ${o.t}`);
    assert.ok(o.x >= 0 && o.y >= 0 && o.x <= W && o.y <= H, `${label}: ${o.t} außerhalb (${o.x}, ${o.y})`);
    assert.ok(!ids.has(o.id), `${label}: doppelte Kennung ${o.id}`);
    ids.add(o.id);
  }
  for (const r of scene.rooms) {
    for (const k of r.k === 'circle' ? ['cx', 'cy', 'r'] : ['x', 'y', 'w', 'h']) assert.ok(finite(r[k]), `${label}: Raum ${k}`);
    if (r.k !== 'circle') assert.ok(r.w > 0 && r.h > 0, `${label}: leerer Raum`);
  }
  for (const w of scene.walls) for (const k of ['x1', 'y1', 'x2', 'y2']) assert.ok(finite(w[k]), `${label}: Mauer ${k}`);
  for (const list of ['paths', 'roads', 'dirt', 'grounds', 'high', 'water']) {
    for (const s of scene[list]) {
      assert.ok(finite(s.r) && s.r > 0, `${label}: ${list} r`);
      for (const p of s.pts) assert.ok(finite(p[0]) && finite(p[1]), `${label}: ${list} Punkt`);
    }
  }
  for (const f of scene.fields) for (const p of f.pts) assert.ok(finite(p[0]) && finite(p[1]), `${label}: Feld`);
  assert.doesNotThrow(() => JSON.stringify(scene));
}

test('ruin: Verschlüsselung der Mauerstücke ist umkehrbar', () => {
  for (const spec of [{ len: 35, ends: 0, th: 0, ivy: 0, seed: 0 }, { len: 700, ends: 3, th: 3, ivy: 2, seed: 63 }, { len: 245, ends: 1, th: 2, ivy: 1, seed: 17 }]) {
    const back = wallSpec(wallV(spec));
    assert.equal(back.len, spec.len);
    assert.equal(back.ends, spec.ends);
    assert.equal(back.th, spec.th);
    assert.equal(back.ivy, spec.ivy);
    assert.equal(back.seed, spec.seed);
  }
  const r = ringSpec(ringV({ r: 140, gap: 2, seed: 9 }));
  assert.deepEqual([r.r, r.gap, r.seed], [140, 2, 9]);
});

test('ruin: gleicher Startwert ergibt dieselbe Karte', () => {
  for (const archetype of ARCH) {
    const a = generate(params({ archetype, inhabitants: 'bandits', set_pieces: ['well', 'toppled_statue'] }), opts(42)).scene;
    const b = generate(params({ archetype, inhabitants: 'bandits', set_pieces: ['well', 'toppled_statue'] }), opts(42)).scene;
    assert.equal(JSON.stringify(a), JSON.stringify(b), archetype);
    const c = generate(params({ archetype }), opts(43)).scene;
    assert.notEqual(JSON.stringify(a), JSON.stringify(c), `${archetype}: anderer Startwert, andere Karte`);
  }
});

test('ruin: jede Art und Größe ergibt eine gültige Szene', () => {
  const biomes = ['meadow', 'shire', 'desert', 'tundra', 'swamp', 'magic'];
  const who = ['none', 'bandits', 'beasts', 'cult'];
  const sp = [[], ['toppled_statue', 'sinkhole_crypt'], ['fallen_tower', 'altar_offerings', 'well'], ['campfire']];
  let i = 0;
  for (const archetype of ARCH) {
    for (const size of ['S', 'M', 'L']) {
      for (const seed of [1, 7]) {
        const p = params({ archetype, size, decay: [0.2, 0.6, 1][i % 3], biome: biomes[i % 6], inhabitants: who[i % 4], set_pieces: sp[i % 4] });
        i++;
        const { scene } = generate(p, opts(seed));
        assertValid(scene, `${archetype}/${size}/${seed}`);
        assert.ok(scene.objects.length > 40, `${archetype}/${size}: zu leer (${scene.objects.length})`);
        assert.ok(scene.objects.some((o) => o.t.startsWith('rn')), `${archetype}/${size}: keine Ruinenteile`);
        if (archetype !== 'stone_circle') assert.ok(scene.rooms.length > 0, `${archetype}/${size}: keine Böden`);
      }
    }
  }
});

test('ruin: Böden und Mauern bleiben auf der Karte', () => {
  for (const archetype of ARCH) {
    for (const size of ['S', 'M', 'L']) {
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const { scene } = generate(params({ archetype, size, decay: 0.3 + seed * 0.1 }), opts(seed));
        const W = scene.cols * CELL;
        const H = scene.rows * CELL;
        for (const r of scene.rooms) {
          const [x0, y0, x1, y1] = r.k === 'circle' ? [r.cx - r.r, r.cy - r.r, r.cx + r.r, r.cy + r.r] : [r.x, r.y, r.x + r.w, r.y + r.h];
          assert.ok(x0 >= 0 && y0 >= 0 && x1 <= W && y1 <= H, `${archetype}/${size}/${seed}: Boden außerhalb (${x0}, ${y0}, ${x1}, ${y1})`);
        }
        for (const w of scene.walls) for (const [x, y] of [[w.x1, w.y1], [w.x2, w.y2]]) assert.ok(x >= 0 && y >= 0 && x <= W && y <= H, `${archetype}/${size}/${seed}: Mauer außerhalb`);
      }
    }
  }
});

test('ruin: mindestens zwei Zugänge und Deckung in Reichweite', () => {
  for (const archetype of ARCH) {
    for (const seed of [3, 11, 19]) {
      const site = build(params({ archetype, decay: 0.5 + (seed % 3) * 0.2 }), opts(seed), seed);
      assert.ok(site.check.approaches >= 2, `${archetype}/${seed}: nur ${site.check.approaches} Kartenseiten erreichbar`);
      assert.ok(site.check.coverShare >= 0.75, `${archetype}/${seed}: Deckung ${site.check.coverShare.toFixed(2)}`);
      assert.ok(site.check.openShare > 0.25 && site.check.openShare < 0.85, `${archetype}/${seed}: Freifläche ${site.check.openShare.toFixed(2)}`);
    }
  }
});

test('ruin: Mauerklassen folgen ungefähr den Zielanteilen', () => {
  for (const decay of [0.3, 0.6, 0.9]) {
    const sum = [0, 0, 0, 0];
    for (const archetype of ['temple', 'keep', 'monastery']) {
      for (const seed of [2, 5, 8]) {
        const site = build(params({ archetype, decay }), opts(seed), seed);
        for (const p of site.pieces.values()) if (!p.timber) sum[p.cls] += 0.5;
        for (const c of site.chords) sum[c.cls] += c.len;
      }
    }
    const tot = sum.reduce((a, b) => a + b, 0);
    const want = classShares(decay);
    sum.forEach((v, k) => assert.ok(Math.abs(v / tot - want[k]) < 0.1, `Verfall ${decay}: ${CLASSES[k]} ${(v / tot).toFixed(2)} statt ${want[k].toFixed(2)}`));
  }
  // Ecken stehen höher als lange Fluchten
  const site = build(params({ archetype: 'monastery', decay: 0.6 }), opts(4), 4);
  const ps = [...site.pieces.values()].filter((p) => !p.timber);
  const corner = ps.filter((p) => p.cp > 0.6);
  const run = ps.filter((p) => p.cp === 0);
  const avg = (l) => l.reduce((a, p) => a + p.cls, 0) / l.length;
  assert.ok(avg(corner) < avg(run), `Ecken ${avg(corner).toFixed(2)} nicht höher als Fluchten ${avg(run).toFixed(2)}`);
});
